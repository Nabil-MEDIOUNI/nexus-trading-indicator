"""The judge of idea 3's phase 2 (docs/ideas/idea-03/rules.md, 2026-11-08 08:42): the four reversal finalists played on
the Cockpit's strict player (lib/candles.py, server/lab_result.py play_strict) on the search years, the year read in
step 7 and the unseen years 2019 to 2021, each trade beside a random entry. The unseen years are read once: a READ file is
written in their folder before any number and a second run refuses them.

Each finalist: the 15m change of character against the sweep closed inside London, a market at its close, the stop at 50
percent of the distance from the entry to the sweep's extreme, the target 1.2R.

Run: python cockpit/research/ideas/idea-03/judge.py <learning|sealed|unseen>
  Writes <data home>/idea-03/<set>/judge-trades.jsonl (one line per finalist trade)."""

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
STOP_SHARE = 0.5
TARGET_R = 1.2
SETS = {**strict.SETS, "unseen": ("2019-01-01", "2022-01-01")}
FINALISTS = {
    "F1": lambda m, n, mi: m <= 60 and n <= 1,
    "F2": lambda m, n, mi: m <= 60 and n == 0,
    "F3": lambda m, n, mi: m <= 60 and n <= 1 and mi <= 60,
    "F4": lambda m, n, mi: m <= 45 and n <= 1,
}
COINS = [
    "ADA",
    "ALGO",
    "ATOM",
    "BNB",
    "BTC",
    "CRV",
    "DOGE",
    "DOT",
    "ETH",
    "JTO",
    "JUP",
    "LINK",
    "LTC",
    "SOL",
    "XRP",
]


def lines(p):
    with open(p, encoding="utf-8") as f:
        return [json.loads(x) for x in f if x.strip()]


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in SETS:
        print(
            "usage: python cockpit/research/ideas/idea-03/judge.py <learning|sealed|unseen>"
        )
        sys.exit(2)
    set_ = sys.argv[1]
    root = strict.data_root(set_)
    if set_ == "unseen":
        mark = os.path.join(root, "READ")
        if os.path.exists(mark):
            raise SystemExit("the unseen years were read already, they are read once")
        with open(mark, "w", encoding="utf-8") as f:
            f.write(f"read {datetime.now(timezone.utc).isoformat()} by judge.py\n")
    frm, to = (strict.ms(d) for d in SETS[set_])
    paths = [r for r in lines(os.path.join(root, "paths.jsonl")) if r["path"] == "15m"]
    db = candles.open_history()
    holes = candles.holes_of(db, frm - 2 * strict.DAY, to + 32 * strict.DAY)
    out = open(os.path.join(root, "judge-trades.jsonl"), "w", encoding="utf-8")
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
            names = [k for k, f in FINALISTS.items() if f(r["minutes"], same, mins_in)]
            if not names:
                continue
            side, end = r["side"], r["londonEnd"]
            t0, price = cd.open_at(r["closeAt"])
            if t0 is None or t0 >= end:
                continue
            d = side * (price - r["extreme"])
            if not d > 0:
                continue
            risk = STOP_SHARE * d
            tick = cd.tick(r["closeAt"])
            got = cd.play(
                side, r["closeAt"], price - side * risk, None, tick, target_r=TARGET_R
            )
            rnd = random.Random(f"{coin}|{r['day']}|judge|{SEED}")
            base = []
            span = max(1, (end - r["closeAt"]) // strict.MIN)
            for _ in range(DRAWS):
                t = r["closeAt"] + rnd.randrange(span) * strict.MIN
                t1, o = cd.open_at(t)
                if t1 is None or t1 >= end:
                    continue
                b = cd.play(side, t, o - side * risk, None, tick, target_r=TARGET_R)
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
                        "finalists": names,
                        "entry": price,
                        "stop": price - side * risk,
                        "target": price + side * TARGET_R * risk,
                        "exit": got.get("exit"),
                        "R": got.get("R"),
                        "at": got.get("at"),
                        "base": sum(base) / len(base) if base else None,
                    }
                )
                + "\n"
            )
            n_out += 1
        print(f"{set_} {coin}: {n_out} trades played", flush=True)
    out.close()
    db.close()


if __name__ == "__main__":
    main()
