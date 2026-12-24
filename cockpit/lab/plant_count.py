"""An edge of known size planted into past trades: how often does the count (reader_count.py, `say`) see it?

It takes the rows reader_count.py wrote. Losers are taken out by a coin until the rest is better than random by the edge, then as many
days are drawn from them again and again, each drawn day a day of its own: the count adds up the trades of one day. A count that cannot see a planted edge cannot say there is none.

  python cockpit/lab/plant_count.py ROWS.jsonl [BAR]     BAR: the t asked, 2.5 without one"""

import collections
import json
import os
import random
import re
import statistics
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import reader_count  # noqa: E402

DAY, DRAWS = 86400000, 400


def kept(rows, edge):
    """(the winners, the losers, the share of losers that stays) for a mean of random plus the edge."""
    won = [x for x in rows if x["R"] > 0]
    lost = [x for x in rows if x["R"] <= 0]
    want = statistics.fmean(x["random"] for x in rows) + edge
    loss = statistics.fmean(x["R"] for x in lost)
    share = (sum(x["R"] for x in won) - want * len(won)) / ((want - loss) * len(lost))
    return won, lost, min(1, max(0, share))


def days_drawn(rows, rnd):
    by = collections.defaultdict(list)
    for x in rows:
        by[x["t"] // DAY].append(x)
    drawn = rnd.choices(list(by.values()), k=len(by))
    return [{**x, "t": i * DAY} for i, day in enumerate(drawn) for x in day]


def seen(rows, edge, bar, draws=DRAWS):
    """(trades, the edge found, the middle t, the share of draws that pass the bar)"""
    won, lost, share = kept(rows, edge)
    ts, found = [], []
    for seed in range(draws):
        rnd = random.Random(seed)
        got = days_drawn(won + [x for x in lost if rnd.random() < share], rnd)
        ts.append(float(re.search(r"\(t (-?[\d.]+)\)", reader_count.say("", got))[1]))
        found.append(statistics.fmean(x["R"] - x["random"] for x in got))
    return len(got), statistics.fmean(found), statistics.median(ts), sum(t >= bar for t in ts) / draws  # fmt: skip


def main():
    bar = float(sys.argv[2]) if len(sys.argv) > 2 else 2.5
    with open(sys.argv[1], encoding="utf-8") as f:
        rows = [x for x in map(json.loads, f) if x["random"] is not None]
    for edge in (0, 0.05, 0.1, 0.15, 0.2, 0.3):
        n, found, t, passed = seen(rows, edge, bar)
        print(f"planted {edge:+.2f}R  {n:>5} trades  found {found:+.3f}R  middle t {t:.1f}  t {bar} or more in {passed * 100:.0f} of 100")  # fmt: skip


if __name__ == "__main__":
    main()
