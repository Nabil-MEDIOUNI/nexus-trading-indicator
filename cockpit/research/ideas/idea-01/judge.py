"""The judge of idea 1's phase 2 (docs/ideas/idea-01/rules.md, 2026-11-08 08:42 for the F finalists, 09:10 for the G
finalists): each finalist played on the Cockpit's strict player (lib/candles.py, server/lab_result.py play_strict), each
trade beside a random entry (five random minutes from the 15m close to London's close, a market with the same stop
distance and target R). The unseen years were read once by the F finalists, the old years are read once by the G
finalists: a READ file is written in the set's folder before any number and a second read refuses.

Every finalist: the 15m change of character against the sweep closed inside London, a market at its close, the stop at a
share of the distance from the entry to the sweep's extreme, a target in R.

Run: python cockpit/research/ideas/idea-01/judge.py <learning|sealed|unseen|old> [F|G]
  Writes <data home>/idea-01/<set>/judge-trades.jsonl (F) or judge-G-trades.jsonl (G), one line per trade."""

import json
import os
import random
import sys
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(HERE, "..", "lib")))
sys.path.insert(0, HERE)
import candles  # noqa: E402
import strict  # noqa: E402

SEED = 20261108
DRAWS = 5
SETS = {
    **strict.SETS,
    "unseen": ("2019-01-01", "2022-01-01"),
    "old": ("2013-10-01", "2019-01-01"),
}
# each finalist: (the condition on the 15m minutes m, the other coins n, the touch minutes into London mi), stop share, R
GROUPS = {
    "F": {
        "F1": (lambda m, n, mi, *_: m <= 60 and n <= 1, 0.5, 1.2),
        "F2": (lambda m, n, mi, *_: m <= 60 and n == 0, 0.5, 1.2),
        "F3": (lambda m, n, mi, *_: m <= 60 and n <= 1 and mi <= 60, 0.5, 1.2),
        "F4": (lambda m, n, mi, *_: m <= 45 and n <= 1, 0.5, 1.2),
    },
    "G": {
        "G1": (lambda m, n, mi, *_: m <= 60, 0.5, 2.0),
        "G2": (lambda m, n, mi, *_: m <= 60, 0.6, 1.5),
        "G3": (lambda m, n, mi, *_: m <= 60 and n <= 2, 0.5, 1.2),
        "G4": (lambda m, n, mi, *_: m <= 60 and n <= 1, 0.5, 2.0),
    },
}


def rsi_ok(c, side):
    """The 15m RSI at the touch under 60 on the push's side (round 5)."""
    v = c["sweep"].get("m15_rsi")
    if v is None:
        return False
    return (v if side == -1 else 100 - v) < 60


GROUPS["H"] = {
    "H1": (lambda m, n, mi, c, side: m <= 60 and rsi_ok(c, side), 0.5, 2.0),
    "H2": (lambda m, n, mi, *_: m <= 60, 0.5, 2.5),
}
GROUPS["C"] = {
    "C1": (
        lambda m, n, mi, c, side: c["london"].get("path_to_touch") == "fake first",
        1.25,
        2.0,
    ),
    "C2": (
        lambda m, n, mi, c, side: c["london"].get("path_to_touch") == "fake first",
        1.25,
        1.5,
    ),
}
# a group read from another paths file and moment (continuation: the push's way, the first 5m close beyond the level)
SOURCE = {"C": ("cont-paths.jsonl", "first close")}
READ_ONCE = {"unseen": "F", "old": "G"}
COINS = "ADA ALGO ATOM BNB BTC CRV DOGE DOT ETH JTO JUP LINK LTC SOL XRP".split()


def lines(p):
    with open(p, encoding="utf-8") as f:
        return [json.loads(x) for x in f if x.strip()]


def main():
    args = sys.argv[1:]
    if not args or args[0] not in SETS:
        print("usage: python cockpit/research/ideas/idea-01/judge.py <set> [F|G]")
        sys.exit(2)
    set_, group = args[0], (args[1] if len(args) > 1 else "F")
    finalists = GROUPS[group]
    root = strict.data_root(set_)
    if READ_ONCE.get(set_) == group:
        mark = os.path.join(root, "READ")
        if os.path.exists(mark):
            raise SystemExit(f"the set {set_} was read already, it is read once")
        with open(mark, "w", encoding="utf-8") as f:
            f.write(
                f"read {datetime.now(timezone.utc).isoformat()} by judge.py {group}\n"
            )
    frm, to = (strict.ms(d) for d in SETS[set_])
    src, moment = SOURCE.get(group, ("paths.jsonl", "15m"))
    paths = [r for r in lines(os.path.join(root, src)) if r["path"] == moment]
    db = candles.open_history()
    holes = candles.holes_of(db, frm - 2 * strict.DAY, to + 32 * strict.DAY)
    name = "judge-trades.jsonl" if group == "F" else f"judge-{group}-trades.jsonl"
    out = open(os.path.join(root, name), "w", encoding="utf-8")
    for coin in COINS:
        mine = [r for r in paths if r["coin"] == coin]
        cf = os.path.join(root, f"cases-{coin}.jsonl")
        if not mine or not os.path.exists(cf):
            continue
        cases = {c["day"]: c for c in lines(cf)}
        cd = candles.Candles(
            db, coin, frm - 2 * strict.DAY, to + 32 * strict.DAY, holes
        )
        n_out = 0
        for r in mine:
            c = cases.get(r["day"])
            if c is None:
                continue
            same = c["london"].get("same_side_by_now")
            mins_in = c["london"].get("minutes_in")
            if same is None or mins_in is None:
                continue
            side, end = r["side"], r["londonEnd"]
            t0, price = cd.open_at(r["closeAt"])
            if t0 is None or t0 >= end:
                continue
            d = side * (price - r["extreme"])
            if not d > 0:
                continue
            tick = cd.tick(r["closeAt"])
            span = max(1, (end - r["closeAt"]) // strict.MIN)
            for fname, (cond, share, target_r) in finalists.items():
                if not cond(r["minutes"], same, mins_in, c, side):
                    continue
                risk = share * d
                got = cd.play(
                    side,
                    r["closeAt"],
                    price - side * risk,
                    None,
                    tick,
                    target_r=target_r,
                )
                rnd = random.Random(f"{coin}|{r['day']}|judge|{fname}|{SEED}")
                base = []
                for _ in range(DRAWS):
                    t = r["closeAt"] + rnd.randrange(span) * strict.MIN
                    t1, o = cd.open_at(t)
                    if t1 is None or t1 >= end:
                        continue
                    b = cd.play(side, t, o - side * risk, None, tick, target_r=target_r)
                    if b.get("exit") in ("target", "stop"):
                        base.append(b["R"])
                out.write(
                    json.dumps(
                        {
                            "coin": coin,
                            "day": r["day"],
                            "year": r["day"][:4],
                            "side": side,
                            "closeAt": r["closeAt"],
                            "minutes": r["minutes"],
                            "same": same,
                            "minutesIn": mins_in,
                            "finalists": [fname],
                            "targetR": target_r,
                            "entry": price,
                            "stop": price - side * risk,
                            "target": price + side * target_r * risk,
                            "exit": got.get("exit"),
                            "R": got.get("R"),
                            "at": got.get("at"),
                            "base": sum(base) / len(base) if base else None,
                        }
                    )
                    + "\n"
                )
                n_out += 1
        print(f"{set_} {group} {coin}: {n_out} trades played", flush=True)
    out.close()
    db.close()


if __name__ == "__main__":
    main()
