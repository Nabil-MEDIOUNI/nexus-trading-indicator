"""Stress test of the position players (2026-10-31): the server's (server/lab_result.py) and the chart's
(engine/position-play.js), on random positions over the real Kraken 1m history (read only).

Three checks, each must hold on every position:
  1. agree      the two players give the same result, field for field
  2. holes      with random minutes cut out (and given as holes), the result is either the full result (decided before the
                first hole) or "unknown" from the first hole, never another result and never "not triggered"
  3. coarse     when a 15m candle built from the same minutes reaches the entry after the entry time, the 1m player fills
                inside that 15m candle (or earlier)

    python cockpit/tools/position-play-stress.py [--n 3000] [--seed 20261031] [--coins BTC,ETH] [--out file.json]
Prints the counts and the first failures of each check. Exit code 1 when any check fails.
"""

import argparse
import json
import os
import random
import sqlite3
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "server"))
import data_home  # noqa: E402
import lab_result  # noqa: E402

MIN = 60000
DB = data_home.history_db()  # NEXUS_KRAKEN_DB moves it
COINS = [
    "BTC",
    "ETH",
    "SOL",
    "XRP",
    "DOGE",
    "LTC",
    "ADA",
    "ALGO",
    "BNB",
    "DOT",
    "JUP",
    "ATOM",
    "CRV",
    "LINK",
    "JTO",
]
NODE = r"""
const P = require(process.argv[1]);
let raw = ""; process.stdin.on("data", (d) => (raw += d)).on("end", () => {
  const cases = JSON.parse(raw), out = cases.map((c) => P.play(c.rows, c.trade, c.holes));
  process.stdout.write(JSON.stringify(out));
});
"""


def make_case(rng, con, coins):
    """A random position on a random stretch of minutes that are all stored (a day and a half from the entry)."""
    for _ in range(50):
        coin = rng.choice(coins)
        lo, hi = con.execute(
            "SELECT MIN(t), MAX(t) FROM m1 WHERE pair=?", (coin,)
        ).fetchone()
        if not lo:
            continue
        lo = max(lo, 1650844800000)  # the learning years on
        t0 = lo + rng.randrange(0, max(1, (hi - lo - 2 * 86400000) // MIN)) * MIN
        rows = con.execute(
            "SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t",
            (coin, t0 - 30 * MIN, t0 + 36 * 3600000),
        ).fetchall()
        if len(rows) < 600:
            continue
        price = rows[30][4] if len(rows) > 30 else rows[0][4]
        side = rng.choice((1, -1))
        # the entry a little away from price (a limit), sometimes at it, stop 0.2 to 1.5 percent, target 1.2 to 3R
        off = rng.choice((0.0, rng.uniform(0.0005, 0.006)))
        entry = (
            price * (1 - side * off) if rng.random() < 0.7 else price * (1 + side * off)
        )
        risk = price * rng.uniform(0.002, 0.015)
        stop = entry - side * risk
        target = entry + side * risk * rng.choice((1.2, 1.5, 2.0, 3.0))
        entry_time = t0 + rng.choice((0, 0, 30000))  # sometimes inside a minute
        return {
            "coin": coin,
            "rows": [list(r) for r in rows],
            "trade": {
                "side": side,
                "entryTime": entry_time,
                "entry": entry,
                "stop": stop,
                "target": target,
                "market": rng.random() < 0.1,
            },
        }
    raise RuntimeError("no stored stretch found")


def py_play(c, rows, holes):
    tr = c["trade"]
    return lab_result.play(
        [r + [1.0] for r in rows],
        tr["side"],
        tr["entryTime"],
        tr["entry"],
        tr["stop"],
        tr["target"],
        market=tr["market"],
        holes=holes,
    )


def cut_holes(rng, c):
    """Random minute ranges taken out of the rows, returned as the holes the store would report."""
    rows = c["rows"]
    holes, keep = [], set(range(len(rows)))
    for _ in range(rng.randint(1, 3)):
        a = rng.randrange(0, len(rows))
        b = min(len(rows) - 1, a + rng.randint(1, 600))
        holes.append([rows[a][0], rows[b][0]])
        keep -= set(range(a, b + 1))
    holes.sort()
    return [rows[i] for i in sorted(keep)], holes


def coarse_check(c, full):
    """A 15m candle that reaches the entry after the entry time: the 1m player must have filled by its end."""
    tr = c["trade"]
    if tr["market"]:
        return None
    by = {}
    for t, o, h, lo, cl in c["rows"]:
        k = t - t % (15 * MIN)
        b = by.setdefault(k, [h, lo])
        b[0], b[1] = max(b[0], h), min(b[1], lo)
    start = (
        tr["entryTime"] - tr["entryTime"] % (15 * MIN) + 15 * MIN
    )  # the first 15m candle wholly after the entry time
    for k in sorted(by):
        if k < start:
            continue
        h, lo = by[k]
        if lo <= tr["entry"] <= h:
            filled = full["exit"] in ("stop", "target", "open")
            if not filled:
                return f"15m {k} holds the entry but the 1m play says {full['exit']}"
            return None
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=3000)
    ap.add_argument("--seed", type=int, default=20261031)
    ap.add_argument("--coins", default=",".join(COINS))
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    rng = random.Random(a.seed)
    con = sqlite3.connect("file:" + DB.replace("\\", "/") + "?mode=ro", uri=True)
    coins = a.coins.split(",")
    cases, full, cut = [], [], []
    for _ in range(a.n):
        c = make_case(rng, con, coins)
        cases.append(c)
        full.append(py_play(c, c["rows"], []))
        rows, holes = cut_holes(rng, c)
        cut.append((rows, holes, py_play(c, rows, holes)))
    # the chart's player on the same positions, with and without the holes
    js = os.path.join(HERE, "..", "engine", "position-play.js")
    payload = [{"rows": c["rows"], "trade": c["trade"], "holes": []} for c in cases] + [
        {"rows": r, "trade": c["trade"], "holes": h} for c, (r, h, _) in zip(cases, cut)
    ]
    got = json.loads(
        subprocess.run(
            ["node", "-e", NODE, js],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            check=True,
        ).stdout
    )
    js_full, js_cut = got[: len(cases)], got[len(cases) :]

    fails = {"agree": [], "holes": [], "coarse": []}
    exits = {}
    for i, c in enumerate(cases):
        exits[full[i]["exit"]] = exits.get(full[i]["exit"], 0) + 1
        if full[i] != js_full[i] or cut[i][2] != js_cut[i]:
            fails["agree"].append(
                {
                    "i": i,
                    "py": full[i],
                    "js": js_full[i],
                    "py_cut": cut[i][2],
                    "js_cut": js_cut[i],
                }
            )
        res, holes = cut[i][2], cut[i][1]
        blind = lab_result.blind_from(holes, c["trade"]["entryTime"])
        decided_before = full[i]["exit"] in ("stop", "target") and (
            blind is None or full[i]["at"] < blind
        )
        ok = (
            res == full[i]
            if decided_before
            else (
                res == full[i]
                if blind is None
                else res
                == {
                    "exit": "unknown",
                    "R": None,
                    "at": None,
                    "mins": None,
                    "from": blind,
                }
            )
        )
        if not ok:
            fails["holes"].append({"i": i, "full": full[i], "cut": res, "blind": blind})
        msg = coarse_check(c, full[i])
        if msg:
            fails["coarse"].append({"i": i, "why": msg})
    report = {
        "positions": len(cases),
        "exits": exits,
        "failed": {k: len(v) for k, v in fails.items()},
        "first": {k: v[:3] for k, v in fails.items()},
    }
    print(
        json.dumps({k: report[k] for k in ("positions", "exits", "failed")}, indent=1)
    )
    for k, v in fails.items():
        for f in v[:3]:
            print("FAIL", k, json.dumps(f)[:600])
    if a.out:
        json.dump(report, open(a.out, "w", encoding="utf-8"), indent=1)
    sys.exit(1 if any(fails.values()) else 0)


if __name__ == "__main__":
    main()
