"""The trader's reversal trade of idea 1 on the one strict player (docs/ideas/idea-01/rules.md, 2026-11-08 01:50, step 4).

Every path record of paths.jsonl (the 5m path and the 15m path of each event) is played by lib/candles.py Candles.play,
which is server/lab_result.py play_strict with the coin's tick and the exchange's holes: the entry at the line (a limit
from the trigger's close to the window's end) or at the close (a market), the stop at the sweep extreme at 0.75, 1 and
1.25 times its distance, the target at the nearest live map level of 1R or more (else 1.5R) or a fixed 1R, 1.5R, 2R, 3R,
in the windows W0 and W1. Beside each trade, ten random minutes after the touch, each a market at its own open with the
trade's risk in price and the trade's target R. The latest moment is a filter of the report, not a replay.

Run: python cockpit/research/ideas/idea-01/strict.py learning [--coins A,B] [--paths F --out P]
  Writes <data home>/idea-01/learning/strict-<coin>.jsonl, one line per path record. Step 6 plays the continuation
  moments with --paths cont-paths.jsonl --out cont (rules.md 2026-11-08 02:22), writing cont-<coin>.jsonl."""

import json
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(HERE, "..", "lib")))
import candles  # noqa: E402

MIN = 60000
DAY = 86400000
SEED = 20261108
DRAWS = 10
ENTRIES = ["line", "close"]
WINDOWS = ["W0", "W1"]
STOPS = [0.75, 1.0, 1.25]
TARGETS = ["level", 1.0, 1.5, 2.0, 3.0]
SETS = {
    "learning": ("2022-01-01", "2025-11-07"),
    "sealed": ("2025-11-07", "2026-11-08"),  # step 7 only (rules.md 2026-11-08 02:42)
}


def data_root(*parts):
    base = os.path.join(
        os.environ["LOCALAPPDATA"], "nexus-trading-indicator", "idea-01"
    )
    return os.path.join(base, *parts)


def ms(day):
    import datetime

    return int(
        datetime.datetime.fromisoformat(day + "T00:00:00+00:00").timestamp() * 1000
    )


def window(rec, w, start):
    """The order's first moment and its end in window w."""
    if w == "W1":
        return max(start, rec["londonStart"] + 30 * MIN), rec["londonEnd"] - 10 * MIN
    return start, rec["londonEnd"]


def target_of(rec, side, price, risk, rule):
    """The level rule: the nearest level in front of the price at 1R or more, else 1.5R (a price or an R)."""
    if rule != "level":
        return None, float(rule)
    best = None
    for lv in rec["levels"]:
        r = side * (lv["price"] - price) / risk
        if r >= 1 and (best is None or r < best[1]):
            best = (lv["price"], r)
    if best is None:
        return None, 1.5
    return best[0], best[1]


def play_one(cd, side, at, stop, target_price, target_r, entry, expires):
    tick = cd.tick(at)
    if target_price is not None:
        return cd.play(side, at, stop, target_price, tick, entry=entry, expires=expires)
    return cd.play(
        side, at, stop, None, tick, entry=entry, expires=expires, target_r=target_r
    )


def main():
    args = sys.argv[1:]
    coins = None
    opts = {"--paths": "paths.jsonl", "--out": "strict"}
    for k in opts:
        if k in args:
            i = args.index(k)
            opts[k] = args[i + 1]
            del args[i : i + 2]
    if "--coins" in args:
        i = args.index("--coins")
        coins = args[i + 1].split(",")
        del args[i : i + 2]
    if not args or args[0] not in SETS:
        print(
            "usage: python cockpit/research/ideas/idea-01/strict.py learning"
            " [--coins A,B] [--paths F --out P]"
        )
        sys.exit(2)
    frm, to = (ms(d) for d in SETS[args[0]])
    root = data_root(args[0])
    recs = [
        json.loads(x)
        for x in open(os.path.join(root, opts["--paths"]), encoding="utf-8")
        if x.strip()
    ]
    if coins:
        recs = [r for r in recs if r["coin"] in coins]
    by_coin = {}
    for r in recs:
        by_coin.setdefault(r["coin"], []).append(r)
    db = candles.open_history()
    holes = candles.holes_of(db, frm - 2 * DAY, to + 32 * DAY)
    for coin, rows in by_coin.items():
        cd = candles.Candles(db, coin, frm - 2 * DAY, to + 32 * DAY, holes)
        out = open(
            os.path.join(root, f"{opts['--out']}-{coin}.jsonl"), "w", encoding="utf-8"
        )
        for rec in rows:
            side = rec["side"]
            rnd = random.Random(f"{coin}|{rec['day']}|{rec['path']}|{SEED}")
            draws = {}
            for w in WINDOWS:
                a, e = window(
                    rec, w, rec["closeAt"]
                )  # from the trade's own moment (rules.md 2026-11-08 01:57)
                draws[w] = (
                    [
                        a + rnd.randrange(max(1, (e - a) // MIN)) * MIN
                        for _ in range(DRAWS)
                    ]
                    if e > a
                    else []
                )
            res = {}
            for entry in ENTRIES:
                for w in WINDOWS:
                    a, e = window(rec, w, rec["closeAt"])
                    if a >= e:
                        continue
                    if entry == "line":
                        price = rec["line"]
                    else:
                        t0, price = cd.open_at(a)
                        if t0 is None or t0 >= e:
                            continue
                    d = side * (price - rec["extreme"])
                    if not d > 0:
                        res[f"{entry}|{w}"] = "no room"
                        continue
                    for s in STOPS:
                        stop = price - side * s * d
                        risk = s * d
                        for tg in TARGETS:
                            tp, tr = target_of(rec, side, price, risk, tg)
                            r = play_one(
                                cd,
                                side,
                                a,
                                stop,
                                tp,
                                tr,
                                rec["line"] if entry == "line" else None,
                                e,
                            )
                            base = []
                            for t in draws[w]:
                                t1, o = cd.open_at(t)
                                if t1 is None or t1 >= e:
                                    continue
                                b = play_one(
                                    cd, side, t, o - side * risk, None, tr, None, None
                                )
                                base.append(
                                    b.get("R")
                                    if b.get("exit") in ("target", "stop")
                                    else b.get("exit")
                                )
                            res[f"{entry}|{w}|{s}|{tg}"] = {
                                "exit": r.get("exit"),
                                "R": r.get("R"),
                                "tR": round(tr, 3),
                                "base": base,
                            }
            keep = {
                k: rec[k]
                for k in (
                    "coin",
                    "day",
                    "year",
                    "group",
                    "path",
                    "minutes",
                    "side",
                    "touchAt",
                )
            }
            if "kind" in rec:  # the kind of day of a continuation moment (step 6)
                keep["kind"] = rec["kind"]
            out.write(json.dumps({**keep, "res": res}) + "\n")
        out.close()
        print(f"{coin}: {len(rows)} paths played", flush=True)
    db.close()


if __name__ == "__main__":
    main()
