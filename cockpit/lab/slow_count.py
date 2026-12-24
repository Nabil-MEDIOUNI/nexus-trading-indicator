"""The two slower trades (lab/slow.js) counted. Both Study halves together, once: a trade a week or fewer a market is too few for one half.
The trend enters only in weeks followed by another Study week. A Monday trade has its own week to end, so it takes all. One trade at a time on a market, an open trade at its last price. Beside each stand random
entries: the same market, year, side and distances. The certainty is by whole weeks. Study weeks only.

  python cockpit/lab/slow_count.py trend|weekend --power     only how sure the count could be of a true +0.20R, no result
  python cockpit/lab/slow_count.py trend|weekend [FILE]      the count, its trades to FILE as JSON lines"""

import concurrent.futures
import datetime
import json
import math
import os
import random
import sqlite3
import statistics
import subprocess
import sys

import feature_count as fc
import four_count as four
import reader_count as rc

BESIDE = 8
SINCE = datetime.datetime(2022, 1, 1, tzinfo=datetime.timezone.utc).timestamp() * 1000


def market(ask):
    coin, way = ask
    study = rc.study_weeks()
    weeks, part = (
        study if way == "weekend" else four.followed(study),
        {rc.ms_of(w) for w in study},
    )
    run = subprocess.run([rc.node_path.node(), os.path.join(fc.HERE, "reader-orders.js"), coin, json.dumps({"rule": "slow", "way": way})], input=json.dumps(weeks), capture_output=True, text=True, check=True, creationflags=rc.no_window.flags(0))  # fmt: skip
    db = sqlite3.connect(f"file:{rc.data_home.history_db()}?mode=ro", uri=True)
    lines = [json.loads(x) for x in run.stdout.splitlines()]
    read = [x["week"] for x in lines if x.get("read")]
    kept = {w: rc.Week(db, coin, w, part) for w in read}
    rnd, out, free = random.Random(f"slow {coin}"), [], 0

    def result(week, t, side, price, order, until=None):
        w = kept[week]
        R, end = rc.played(w.rows, w.times, t, side, price, order, w.tick, until)[:2]
        return fc.valued(R, order, side, w.rows[-1][4]), R == rc.OPEN, end

    for o in sorted((x for x in lines if not x.get("read")), key=lambda x: x["t"]):
        if o["t"] < free:
            continue
        R, still, end = result(o["week"], o["t"], o["dir"], o["price"], o["order"], o["until"])  # fmt: skip
        if R is None:
            continue
        free = end
        e, d, by = o["order"]["entry"], o["dir"], []
        far = abs(e - o["order"]["stop"]) / e
        same = [w for w in read if w[:4] == o["week"][:4] and kept[w].moments]
        for _ in range(BESIDE):
            w = rnd.choice(same)
            t = rnd.choice(kept[w].moments)
            p = kept[w].closes[t]
            plan = {"entry": p, "stop": p * (1 - d * far), "target": p * (1 + d * far * o["order"]["r"])}  # fmt: skip
            got = result(w, t, d, p, plan)[0]
            if got is not None:
                by.append(got)
        out.append({"coin": coin, "week": o["week"], "t": o["t"], "dir": d, "end": end, "R": R, "still": still, "random": statistics.fmean(by) if by else None, "half": rc.half(o["week"])})  # fmt: skip
    return out


def power(rows):
    """The t a true +0.20R would show, worked out from the number of trades and their weeks alone, never from a result."""
    weeks, n = {}, len(rows)
    for x in rows:
        weeks[x["t"] // fc.WEEK] = weeks.get(x["t"] // fc.WEEK, 0) + 1
    spread = math.sqrt(
        2 + 0.25
    )  # a 2R trade that wins one time in three: 1.41, and its open ones
    alone, together = spread / math.sqrt(n), spread * math.sqrt(sum(v * v for v in weeks.values())) / n  # fmt: skip
    print(f"{n} trades in {len(weeks)} weeks. A true +0.20R reads t {0.2 / together:.1f} when all of a week move as one, t {0.2 / alone:.1f} when each stands alone.")  # fmt: skip


def main():
    way, rest = sys.argv[1], sys.argv[2:]
    with concurrent.futures.ProcessPoolExecutor(3) as pool:
        rows = [x for got in pool.map(market, [(c, way) for c in rc.COINS]) for x in got]  # fmt: skip
    if "--power" in rest:
        return power(rows)
    if rest:
        with open(rest[0], "w", encoding="utf-8") as f:
            f.writelines(json.dumps(x) + "\n" for x in rows)
    parts = [("all", rows), ("first half", [x for x in rows if x["half"] == "learn"]), ("second half", [x for x in rows if x["half"] == "confirm"]), ("since 2022", [x for x in rows if x["t"] >= SINCE])]  # fmt: skip
    parts += [(c, [x for x in rows if x["coin"] == c]) for c in rc.COINS]
    for name, l in parts:  # noqa: E741
        four.say(name, l)


if __name__ == "__main__":
    main()
