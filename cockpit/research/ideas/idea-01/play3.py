"""The one runner of idea 1's phase 3 (docs/ideas/idea-01/rules.md, 2026-11-08 10:15 and the round sections): every
setup played on the Cockpit's strict player (lib/candles.py, server/lab_result.py play_strict) on the sets unseen,
learning and sealed, one row per trade with the alert (the touch), the order, the fill and the exit, the prices and the R.

A setup: the moment its order is placed (a path record of paths.jsonl or cont-paths.jsonl), a market at the moment or a
limit at the record's line until London's close, the stop at a share of the distance from the entry to the sweep's
extreme (or beyond it by a share of the 15m average range), the target a fixed R or the nearest live level of 1R or more.

Run: python cockpit/research/ideas/idea-01/play3.py <setup> [<set> ...]
  Writes <data home>/idea-01/<set>/play3-<setup>.jsonl."""

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(HERE, "..", "lib")))
sys.path.insert(0, HERE)
import candles  # noqa: E402
import strict  # noqa: E402

SETS = {
    **strict.SETS,
    "unseen": ("2019-01-01", "2022-01-01"),
}
MIN = strict.MIN
COINS = "ADA ALGO ATOM BNB BTC CRV DOGE DOT ETH JTO JUP LINK LTC SOL XRP".split()


def fake_first(c, r):
    return c["london"].get("path_to_touch") == "fake first"


# the setups (rules.md names each before it is played)
SETUPS = {
    # the baseline (rules.md 2026-11-08 10:15)
    "B0": {
        "src": "paths.jsonl",
        "moment": "5m",
        "kind": "limit",
        "k": 1.0,
        "target": "level",
    },
    "G1": {
        "src": "paths.jsonl",
        "moment": "15m",
        "kind": "market",
        "k": 0.5,
        "target": 2.0,
        "cond": lambda c, r: r["minutes"] <= 60,
    },
    # phase 3 round 3 (rules.md 2026-11-08 10:33): C1's event, the stop 1 or 0.5 ATR of the 15m past the far side
    "C4a": {
        "src": "cont-paths.jsonl",
        "moment": "first close",
        "kind": "market",
        "atr": 1.0,
        "target": 2.0,
        "cond": fake_first,
    },
    "C4b": {
        "src": "cont-paths.jsonl",
        "moment": "first close",
        "kind": "market",
        "atr": 0.5,
        "target": 1.5,
        "cond": fake_first,
    },
    # phase 3 round 4 (rules.md 2026-11-08 10:41): C4a skipping 4 or more other coins at the same side, Asia's range over
    # 1.25 times its median and a risk over 1 percent of the price, the skips chosen walk-forward
    "C5": {
        "src": "cont-paths.jsonl",
        "moment": "first close",
        "kind": "market",
        "atr": 1.0,
        "target": 2.0,
        "maxRiskPct": 1.0,
        "cond": lambda c, r: (
            fake_first(c, r)
            and (c["london"].get("same_side_by_now") or 0) < 4
            and not ((c["night"].get("asia_range_rel") or 0) > 1.25)
        ),
    },
    # the story of the trader's undrawn days (2026-11-08): the push's way at the first 5m close, every event, 1.5R and 2R
    "CX15": {
        "src": "cont-paths.jsonl",
        "moment": "first close",
        "kind": "market",
        "atr": 1.0,
        "target": 1.5,
    },
    "CX2": {
        "src": "cont-paths.jsonl",
        "moment": "first close",
        "kind": "market",
        "atr": 1.0,
        "target": 2.0,
    },
    # phase 3 round 5 (rules.md 2026-11-08 11:11): the push's way at the first 5m break with the push
    "CB15": {
        "src": "cont-paths.jsonl",
        "moment": "break",
        "kind": "market",
        "atr": 1.0,
        "target": 1.5,
    },
    "CB2": {
        "src": "cont-paths.jsonl",
        "moment": "break",
        "kind": "market",
        "atr": 1.0,
        "target": 2.0,
    },
    # phase 4 (rules.md 2026-11-08 11:44): the 15m reversal on every trigger, G1 without its 60 minute condition
    "R15": {
        "src": "paths.jsonl",
        "moment": "15m",
        "kind": "market",
        "k": 0.5,
        "target": 2.0,
    },
    # phase 6 step 2 (rules.md 2026-11-08 12:19): the 5m reversal, the stop 0.25 ATR past the sweep extreme
    "RVL": {
        "src": "paths.jsonl",
        "moment": "5m",
        "kind": "limit",
        "atr": 0.25,
        "target": "level",
    },
    "RVM": {
        "src": "paths.jsonl",
        "moment": "5m",
        "kind": "market",
        "atr": 0.25,
        "target": "level",
    },
    # phase 6 step 2b (rules.md 2026-11-08 12:30): RVM with a fixed 1R and 1.2R
    "RVM10": {
        "src": "paths.jsonl",
        "moment": "5m",
        "kind": "market",
        "atr": 0.25,
        "target": 1.0,
    },
    "RVM12": {
        "src": "paths.jsonl",
        "moment": "5m",
        "kind": "market",
        "atr": 0.25,
        "target": 1.2,
    },
    # phase 6 step 5 (rules.md 2026-11-08 12:44): G1 with the stop 0.25 ATR past the sweep extreme
    "G1A2": {
        "src": "paths.jsonl",
        "moment": "15m",
        "kind": "market",
        "atr": 0.25,
        "target": 2.0,
        "cond": lambda c, r: r["minutes"] <= 60,
    },
    "G1A15": {
        "src": "paths.jsonl",
        "moment": "15m",
        "kind": "market",
        "atr": 0.25,
        "target": 1.5,
        "cond": lambda c, r: r["minutes"] <= 60,
    },
    "G1AL": {
        "src": "paths.jsonl",
        "moment": "15m",
        "kind": "market",
        "atr": 0.25,
        "target": "level",
        "cond": lambda c, r: r["minutes"] <= 60,
    },
    "C1": {
        "src": "cont-paths.jsonl",
        "moment": "first close",
        "kind": "market",
        "k": 1.25,
        "target": 2.0,
        "cond": fake_first,
    },
}


# phase 8 round 13 on the strict player (rules.md 2026-11-08 18:08): the fake move family, C5's story, skips and stop on the
# four continuation moments at 1.2 and 1.5R
for _moment, _tag in (
    ("first close", "5c"),
    ("15m first close", "15c"),
    ("break", "5b"),
    ("15m break", "15b"),
):
    for _target in (1.2, 1.5):
        SETUPS[f"K1-{_tag}-{_target}"] = dict(
            SETUPS["C5"], moment=_moment, target=_target
        )


# phase 8 round 18 (rules.md 2026-11-08 19:05): the first 5m close beyond without the wide Asia skip
SETUPS["K1W-5c-1.2"] = dict(
    SETUPS["C5"],
    target=1.2,
    cond=lambda c, r: (
        fake_first(c, r) and (c["london"].get("same_side_by_now") or 0) < 4
    ),
)


# phase 8 round 19b (rules.md 2026-11-08 19:35): the trader's straight day trades, shown apart from the book (break even)
def _against_daily(c, r):
    d = c["week"].get("d_swing")
    return (d == "up" and r["side"] == -1) or (d == "down" and r["side"] == 1)


SETUPS["S1"] = {
    "src": "paths.jsonl",
    "moment": "5m",
    "kind": "market",
    "atr": 0.1,
    "target": 1.5,
    "cond": lambda c, r: (
        c["london"].get("path_to_touch") == "straight" and _against_daily(c, r)
    ),
}


def atr15(b15, at, n=14):
    """The 15m average range (ATR 14) of the candles closed by `at`, as search.js and pierce.js read it."""
    k = 0
    lo, hi = 0, len(b15)
    while lo < hi:
        m = (lo + hi) // 2
        if b15[m][0] < at - 15 * MIN + 1:
            lo = m + 1
        else:
            hi = m
    k = lo
    if k < n + 1:
        return None
    s = 0.0
    for i in range(k - n, k):
        s += max(
            b15[i][1] - b15[i][2],
            abs(b15[i][1] - b15[i - 1][3]),
            abs(b15[i][2] - b15[i - 1][3]),
        )
    return s / n


def lines(p):
    with open(p, encoding="utf-8") as f:
        return [json.loads(x) for x in f if x.strip()]


def play_set(name, spec, set_):
    root = strict.data_root(set_)
    frm, to = (strict.ms(d) for d in SETS[set_])
    recs = [
        r for r in lines(os.path.join(root, spec["src"])) if r["path"] == spec["moment"]
    ]
    db = candles.open_history()
    holes = candles.holes_of(db, frm - 2 * strict.DAY, to + 32 * strict.DAY)
    out = open(os.path.join(root, f"play3-{name}.jsonl"), "w", encoding="utf-8")
    n = 0
    for coin in COINS:
        mine = [r for r in recs if r["coin"] == coin]
        cf = os.path.join(root, f"cases-{coin}.jsonl")
        if not mine or not os.path.exists(cf):
            continue
        cases = {c["day"]: c for c in lines(cf)}
        cd = candles.Candles(
            db, coin, frm - 2 * strict.DAY, to + 32 * strict.DAY, holes
        )
        b15 = db.execute(
            "SELECT t, h, l, c FROM agg WHERE pair = ? AND tf = '15m' AND t >= ? AND t < ? ORDER BY t",
            (coin, frm - 10 * strict.DAY, to + 2 * strict.DAY),
        ).fetchall()
        for r in mine:
            c = cases.get(r["day"])
            if c is None or ("cond" in spec and not spec["cond"](c, r)):
                continue
            side, end, at = r["side"], r["londonEnd"], r["closeAt"]
            if spec["kind"] == "market":
                t0, price = cd.open_at(at)
                if t0 is None or t0 >= end:
                    continue
                entry_arg, expires = None, None
            else:
                price, entry_arg, expires = r["line"], r["line"], end
            d = side * (price - r["extreme"])
            if not d > 0:
                continue
            if "atr" in spec:
                a = atr15(b15, at)
                if not a:
                    continue
                stop = r["extreme"] - side * spec["atr"] * a
                if (
                    side * (price - stop) < a
                ):  # the slop rule: no trade with a risk under 1 ATR
                    continue
            else:
                stop = price - side * spec["k"] * d
            risk = side * (price - stop)
            if "maxRiskPct" in spec and 100 * risk / price > spec["maxRiskPct"]:
                continue
            tp, tr = strict.target_of(r, side, price, risk, spec["target"])
            got = strict.play_one(cd, side, at, stop, tp, tr, entry_arg, expires)
            exit_ = got.get("exit")
            fill_at = (
                got["at"] - got["mins"] * MIN
                if got.get("at") is not None and got.get("mins") is not None
                else None
            )
            out.write(
                json.dumps(
                    {
                        "setup": name,
                        "coin": coin,
                        "day": r["day"],
                        "year": r["day"][:4],
                        "side": side,
                        "alertAt": c["touchAt"],
                        "orderAt": at,
                        "fillAt": fill_at,
                        "exitAt": got.get("at"),
                        "entry": price,
                        "stop": stop,
                        "target": tp if tp is not None else price + side * tr * risk,
                        "targetR": round(tr, 3),
                        "exit": exit_,
                        "R": got.get("R"),
                        "riskPct": round(100 * risk / price, 4),
                    }
                )
                + "\n"
            )
            n += 1
    out.close()
    db.close()
    print(f"{name} {set_}: {n} orders", flush=True)


def main():
    args = sys.argv[1:]
    if not args or args[0] not in SETUPS:
        print(
            f"usage: python cockpit/research/ideas/idea-01/play3.py <{'|'.join(SETUPS)}> [set ...]"
        )
        sys.exit(2)
    for set_ in args[1:] or ["unseen", "learning", "sealed"]:
        play_set(args[0], SETUPS[args[0]], set_)


if __name__ == "__main__":
    main()
