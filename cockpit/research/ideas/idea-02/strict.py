"""The setups of idea 2 on the Cockpit's strict player (rules.md 2026-11-06 17:11): setup A, the later reversal, and setup B,
the continuation with the picture, from the trades of round2.js and round3.js, played again by server/lab_result.py
play_strict in both records (the order at the signal, and 2 minutes later from 06:00 Berlin, each filling inside London),
beside the random entry after the touch with the same stop percent and R, by year and group, the account, the time to exit.

    python cockpit/research/ideas/idea-02/strict.py <discovery|heldout>
"""

import argparse
import datetime as dt
import importlib.util
import json
import os
import sys
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "lib"))
import candles as CD  # noqa: E402

_spec = importlib.util.spec_from_file_location(
    "accounts", os.path.join(HERE, "..", "..", "autopsy", "06_picks", "accounts.py")
)
accounts = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(accounts)

with open(os.path.join(HERE, "thresholds.json"), encoding="utf-8") as _f:
    TH = json.load(_f)
GROUP_A = set(TH["groupA"])
BERLIN = ZoneInfo("Europe/Berlin")
MIN, DAY = 60000, 86400000
DELAY = 2 * MIN


def setup_b(pic):
    m, v = pic.get("1h.move20"), pic.get("vol.asia")
    return m is not None and v is not None and m <= 0 and v < 0.75


def setup_c(t):
    """Setup C (rules.md 17:44): the 1H swing with the break, the 5m RSI at the touch under 60 the break's way."""
    rsi = t.get("rsi5")
    return t["pic"].get("1h.swing") == "with" and rsi is not None and rsi < 60


SETUPS = {
    "A": (
        "r3",
        "rev.after60|extreme|2R",
        lambda pic: True,
        "the later reversal: 60 minutes after the touch, price still beyond, fade it, stop beyond the extreme, 2R",
    ),
    "B": (
        "r2",
        "cont.break|asia|2R",
        setup_b,
        "the continuation with the picture: quiet Asia, the 1H not stretched, the first 15m close beyond, stop 0.1 Asia range inside, 2R",
    ),
    "C": (
        "r2",
        "cont.break|asia|2R",
        None,
        "the continuation with the 1H: the 1H swing with the break, the 5m RSI under 60, the first 15m close beyond, stop 0.1 Asia range inside, 2R",
    ),
}


def read_jsonl(p):
    with open(p, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def summary(rows, key):
    rs, mins, days, yr, gr, not_ended = [], [], set(), {}, {}, 0
    for t, res in rows:
        x = res.get(key)
        if not x:
            continue
        if x["exit"] in ("open", "unknown"):
            not_ended += 1
            continue
        if x["exit"] not in ("target", "stop"):
            continue
        rs.append(x["R"])
        mins.append(x.get("mins") or 0)
        days.add(t["day"])
        yr.setdefault(t["day"][:4], []).append(x["R"])
        gr.setdefault("A" if t["coin"] in GROUP_A else "B", []).append(x["R"])

    def m(v):
        return round(sum(v) / len(v), 4) if v else None

    return {
        "trades": len(rs),
        "days": len(days),
        "win": round(sum(1 for r in rs if r > 0) / len(rs), 4) if rs else None,
        "R": m(rs),
        "notEnded": not_ended,
        "within36h": round(
            sum(1 for x in mins if x <= 36 * 60) / (len(mins) + not_ended), 4
        )
        if mins
        else None,
        "byYear": {k: {"n": len(v), "R": m(v)} for k, v in sorted(yr.items())},
        "byGroup": {k: {"n": len(v), "R": m(v)} for k, v in sorted(gr.items())},
    }


def account(rows, key, delay):
    trades = []
    for t, res in rows:
        x = res.get(key)
        if not x or x["R"] is None or x["exit"] not in ("target", "stop"):
            continue
        trades.append(
            {
                "coin": t["coin"],
                "orderAt": t["fillAt"] + delay,
                "result": {"R": x["R"], "at": x["at"]},
            }
        )
    sim = accounts.simulate(trades)
    return {k: v for k, v in sim.items() if k != "list"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("set", choices=["discovery", "heldout", "early", "late"])
    a = ap.parse_args()
    if a.set == "heldout" and os.environ.get("IDEA02_OPEN_HELDOUT") != "once":
        raise SystemExit("the sealed year is read once, with IDEA02_OPEN_HELDOUT=once")
    folder = CD.data_home.data_home("idea-02", a.set)
    frm, to = TH["sets"][a.set]
    f0 = int(
        dt.datetime.fromisoformat(frm).replace(tzinfo=dt.timezone.utc).timestamp()
        * 1000
    )
    t0 = int(
        dt.datetime.fromisoformat(to).replace(tzinfo=dt.timezone.utc).timestamp() * 1000
    )
    span = (f0 - 31 * DAY, t0 + CD.REACH + DAY)
    fwd = {}
    for f in os.listdir(folder):
        if f.startswith("forward-") and f.endswith(".jsonl"):
            for x in read_jsonl(os.path.join(folder, f)):
                fwd[(x["coin"], x["day"])] = x
    rsi5 = {}
    for f in os.listdir(folder):
        if f.startswith("cases-") and f.endswith(".jsonl"):
            for x in read_jsonl(os.path.join(folder, f)):
                rsi5[(x["coin"], x["day"])] = (
                    (x.get("at") or {}).get("rsi") or {}
                ).get("5m")
    db = CD.open_history()
    out = {"set": a.set, "rule": "rules.md 2026-11-06 17:11 and 17:44", "setups": {}}
    try:
        holes = CD.holes_of(db, *span)
        for name, (prefix, key, keep, words) in SETUPS.items():
            trades = []
            for f in sorted(os.listdir(folder)):
                if f.startswith(f"{prefix}-trades-") and f.endswith(".jsonl"):
                    for t in read_jsonl(os.path.join(folder, f)):
                        if t["key"] != key:
                            continue
                        if keep is None:  # setup C reads the 5m RSI of the case file
                            v = rsi5.get((t["coin"], t["day"]))
                            t["rsi5"] = (
                                None
                                if v is None
                                else (v if t["side"] == "high" else 100 - v)
                            )
                            if setup_c(t):
                                trades.append(t)
                        elif keep(t["pic"]):
                            trades.append(t)
            by = {}
            for t in trades:
                by.setdefault(t["coin"], []).append(t)
            rows = []
            for coin, ts in sorted(by.items()):
                cd = CD.Candles(db, coin, span[0], span[1], holes)
                for t in ts:
                    tick = cd.tick(t["touchAt"])
                    res = {
                        "sys": cd.play(
                            t["dir"], t["fillAt"], t["stop"], t["target"], tick
                        )
                    }
                    at2 = t["fillAt"] + DELAY
                    if (
                        at2 < t["londonEnd"]
                        and dt.datetime.fromtimestamp(at2 / 1000, BERLIN).hour >= 6
                    ):
                        res["trader"] = cd.play(
                            t["dir"], at2, t["stop"], t["target"], tick
                        )
                    fw = fwd.get((coin, t["day"]))
                    if fw and fw.get("random"):
                        m = fw["random"]["at"] + MIN
                        ot, op = cd.open_at(m)
                        if ot is not None and ot < t["londonEnd"]:
                            pct = abs(t["fill"] - t["stop"]) / t["fill"]
                            res["random"] = cd.play(
                                t["dir"],
                                m,
                                op * (1 - t["dir"] * pct),
                                None,
                                tick,
                                target_r=t["R"],
                            )
                    rows.append((t, res))
            out["setups"][name] = {
                "key": key,
                "words": words,
                "system": summary(rows, "sys"),
                "trader": summary(rows, "trader"),
                "random": summary(rows, "random"),
                "accountSystem": account(rows, "sys", 0),
                "accountTrader": account(rows, "trader", DELAY),
            }
            with open(
                os.path.join(folder, f"setup-{name}-trades.jsonl"),
                "w",
                encoding="utf-8",
                newline="\n",
            ) as f:
                for t, res in rows:
                    f.write(
                        json.dumps(
                            {k: v for k, v in t.items() if k != "pic"} | {"strict": res}
                        )
                        + "\n"
                    )
    finally:
        db.close()
    with open(
        os.path.join(folder, "setups.json"), "w", encoding="utf-8", newline="\n"
    ) as f:
        json.dump(out, f, indent=1, default=str)
    for name, s in out["setups"].items():
        print(f"\nsetup {name}: {s['words']}")
        for k in ("system", "trader", "random"):
            x = s[k]
            print(
                f"  {k:7} n={x['trades']} d={x['days']} win={x['win']} R={x['R']} 36h={x['within36h']} years={ {y: v['R'] for y, v in x['byYear'].items()} } groups={ {g: v['R'] for g, v in x['byGroup'].items()} }"
            )
        for k in ("accountSystem", "accountTrader"):
            x = s[k]
            print(
                f"  {k}: passed {x.get('passed')} failed {x.get('failed')} byYear {x.get('byYear')}"
            )


if __name__ == "__main__":
    main()
