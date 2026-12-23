"""His own ideas held against the reader's trades, each one named here before its numbers were seen (23 Dec 2026): does the fact
make a trade better than the trades without it? Read on the "learn" half of the Study weeks, then once on the "confirm" half.

  python cockpit/lab/reader_facts.py FILE     FILE: the trades of reader_count.py

A fact holds when it is worth t 2.5 or more by days on "learn" and points the same way at t 1.6 or more on "confirm". Several
facts are tried at once, so one of twenty reaches t 2 by luck alone."""

import collections
import json
import math
import statistics
import sys

FACTS = {
    "weekly internal with it": lambda x: x["bias"]["1w"] == x["dir"],
    "daily internal with it": lambda x: x["bias"]["1d"] == x["dir"],
    "4H internal with it": lambda x: x["bias"]["4h"] == x["dir"],
    "daily and 4H with it": lambda x: x["bias"]["1d"] == x["dir"] == x["bias"]["4h"],
    "1H internal with it": lambda x: x["facts"]["internal1h"] == x["dir"],
    "4H EMAs with it": lambda x: x["facts"]["ema"]["h4"] == x["dir"],
    "daily EMAs with it": lambda x: x["facts"]["ema"]["d"] == x["dir"],
    # a lesson of the school's first training class (23 Dec 2026)
    "15m internal and 15m EMAs with it": lambda x: (
        x["facts"]["m15"]["ema"] == x["dir"] == x["facts"]["m15"]["internal"]
    ),  # fmt: skip
    "London, NY AM or NY PM": lambda x: (
        x["facts"]["session"] in ("London", "NYAM", "NYPM")
    ),  # fmt: skip
    "zone never touched before": lambda x: x["facts"]["tested"] == 0,
    "zone of the daily or weekly": lambda x: x["facts"]["place"] in ("1d", "1w"),
    "price in the zone 4 hours or less": lambda x: (
        x["facts"]["inside"] is not None and x["facts"]["inside"] <= 4
    ),  # fmt: skip
    "target 2R or more": lambda x: x["r"] >= 2,
}


def by_day(rows, fact):
    """The trades' gain over random with the fact and without it, a day one sample each."""
    out = ([], [])
    days = collections.defaultdict(lambda: ([], []))
    for x in rows:
        if x["random"] is not None:
            days[x["t"] // 86400000][0 if fact(x) else 1].append(x["R"] - x["random"])
    for a, b in days.values():
        for side, l_ in zip(out, (a, b)):
            if l_:
                side.append(statistics.fmean(l_))
    return out


def held(rows, fact):
    a, b = by_day(rows, fact)
    if len(a) < 20 or len(b) < 20:
        return None
    m, n = statistics.fmean(a), statistics.fmean(b)
    err = math.sqrt(statistics.variance(a) / len(a) + statistics.variance(b) / len(b))
    return m, n, (m - n) / err, sum(fact(x) for x in rows)


def main():
    with open(sys.argv[1], encoding="utf-8") as f:
        rows = [json.loads(x) for x in f]
    for way in ("all", "hold", "break", "turn"):
        some = [x for x in rows if way in ("all", x["way"])]
        print(f"\n{way.upper()}: gain over random, with the fact and without it")
        for name, fact in FACTS.items():
            got = [held([x for x in some if x["half"] == h], fact) for h in ("learn", "confirm")]  # fmt: skip
            words = ["too few" if g is None else f"{g[0]:+.2f} / {g[1]:+.2f} (t {g[2]:+.1f}, {g[3]})" for g in got]  # fmt: skip
            good = all(got) and abs(got[0][2]) >= 2.5 and got[1][2] * got[0][2] > 0 and abs(got[1][2]) >= 1.6  # fmt: skip
            print(f"  {name:<36} learn {words[0]:<30} confirm {words[1]:<30} {'HOLDS' if good else ''}")  # fmt: skip


if __name__ == "__main__":
    main()
