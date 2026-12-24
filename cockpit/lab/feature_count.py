"""Which Nexus features tell a good turn from a bad one, and which stop and target pay. The trader, 23 Dec 2026: "find what nexus
features to use to help find the entry and Sl/Tp", "know when to skip the day and when to take the trade".

Every turn of his shape (lab/his-way.js, without its place and reason, so nothing is chosen before it is asked) on his 7 markets,
its order played by the strict player to its stop or its target. The questions are a fixed list written before any count
(lab/features.js LIST). For each: the R a trade when the answer is yes, when it is no, and how sure the difference is, counted by
whole weeks (trades that run for days overlap: by days a coin flip market looked sure, 23 Dec 2026, lab/null_walk.py). With 32 questions one in twenty looks good by luck alone, so a question found on the half "learn" is asked once more on
the half "confirm", and only what holds on both is told to anyone.

  python cockpit/lab/feature_count.py [FILE]             the half learn, the trades go to FILE as JSON lines
  python cockpit/lab/feature_count.py --confirm a,b [FILE]   these questions alone on the half confirm, once
  python cockpit/lab/feature_count.py --look FILE        the count once more from a file"""

import collections
import concurrent.futures
import json
import math
import os
import sqlite3
import statistics
import subprocess
import sys

import reader_count as rc

HERE = os.path.dirname(os.path.abspath(__file__))
RULE = {"rule": "his", "features": True, "place": False, "reason": False}
ROOM = 0.02  # of the risk behind the price that carries a stop, as his own
WEEK = 7 * 86400000
SURE = 3.2  # the t one of 32 questions needs on "learn" alone (5 in 100 for the whole list, two sided)
ENOUGH = 30  # weeks on each side, or nothing is said


def exits(order, turn, side):
    """{ "stop / target": order }: the same entry with each stop and target that is asked about."""
    e, out = order["entry"], {}
    for name, behind in (("low", turn["low"]), ("higher low", turn["higherLow"])):
        stop = behind - ROOM * (e - behind)
        if side * (e - stop) > 0:
            out[name] = stop
    out["his place"] = order["stop"]
    got = {}
    for name, stop in out.items():
        for r in (1, 1.5, 2, 3):
            got[f"{name} / {r}R"] = {"entry": e, "stop": stop, "target": e + r * (e - stop)}  # fmt: skip
        if side * (order["target"] - e) >= abs(e - stop) * 0.999:
            got[f"{name} / 4H zone"] = {**order, "stop": stop}
    return got


def market(coin, half):
    weeks = rc.study_weeks()
    run = subprocess.run(
        [rc.node_path.node(), os.path.join(HERE, "reader-orders.js"), coin, json.dumps(RULE)],  # fmt: skip
        input=json.dumps([w for w in weeks if rc.half(w) == half]),
        capture_output=True, text=True, check=True, creationflags=rc.no_window.flags(0),
    )  # fmt: skip
    by, read = collections.defaultdict(list), 0
    for line in run.stdout.splitlines():
        o = json.loads(line)
        if o.get("read"):
            read += 1
        else:
            by[o["week"]].append(o)
    db = sqlite3.connect(
        f"file:{rc.data_home.history_db()}?mode=ro", uri=True, timeout=60
    )
    part, out = {rc.ms_of(w) for w in weeks}, []
    for week, orders in by.items():
        w = rc.Week(db, coin, week, part)
        for o in orders:
            play = lambda order: valued(rc.played(w.rows, w.times, o["t"], o["dir"], o["price"], order, w.tick, o["until"])[0], order, o["dir"], w.rows[-1][4])  # noqa: E731, B023  # fmt: skip
            row = {k: o[k] for k in ("coin", "week", "t", "dir", "facts")}
            row["order"], row["turn"] = o["order"], o["turn"]
            row["R"] = play(o["order"])
            row["exits"] = {k: play(x) for k, x in exits(o["order"], o["turn"], o["dir"]).items()}  # fmt: skip
            out.append(row)
    return coin, read, out


def valued(r, order, side, last):
    """The R of a trade. One still open where its part of the history ends counts at the last price: a stop is hit sooner than a
    far target, so leaving the open ones out would make every far target look bad (docs/lab-facts.md met this once before)."""
    if r != rc.OPEN:
        return r
    return side * (last - order["entry"]) / abs(order["entry"] - order["stop"])


def compare(rows, name):
    """(weeks, trades and mean R of the yes, the same of the no, the t of the difference). Trades of one week move together, over
    all markets, and overlap: the error is counted by whole weeks."""
    sides = {True: [], False: []}
    for x in rows:
        sides[x["facts"][name]].append(x)
    means = {k: statistics.fmean([x["R"] for x in v]) if v else 0 for k, v in sides.items()}  # fmt: skip
    pull, days = (
        collections.defaultdict(float),
        {k: len({x["t"] // WEEK for x in v}) for k, v in sides.items()},
    )
    for k, v in sides.items():
        for x in v:
            pull[x["t"] // WEEK] += (1 if k else -1) * (x["R"] - means[k]) / len(v)
    error = math.sqrt(sum(p * p for p in pull.values()))
    t = (means[True] - means[False]) / error if error else 0
    return days, {k: len(v) for k, v in sides.items()}, means, t


def mean_line(name, rs):
    """rs: [(week, R)]"""
    if not rs:
        return f"{name:<28} none"
    m, by = statistics.fmean([r for _, r in rs]), collections.defaultdict(float)
    for day, r in rs:
        by[day] += (r - m) / len(rs)
    error = math.sqrt(sum(p * p for p in by.values()))
    won = sum(r > 0 for _, r in rs) / len(rs) * 100
    return f"{name:<28}{len(rs):>6} trades {won:>4.0f}% won {m:+.3f}R a trade (t {m / error if error else 0:+.1f})"


def tell(rows, names=None):
    played = [x for x in rows if x["R"] is not None]
    print(f"{len(rows)} orders, {len(rows) - len(played)} never filled or with a hole in the candles")  # fmt: skip
    print(mean_line("every turn", [(x["t"] // WEEK, x["R"]) for x in played]))
    got = []
    for name in names or list(played[0]["facts"]):
        days, n, means, t = compare(played, name)
        got.append((t, name, days, n, means))
    print(f"\n{'question':<14}{'yes':>7}{'R':>9}{'no':>8}{'R':>9}{'yes less no':>13}{'t':>7}")  # fmt: skip
    for t, name, days, n, means in sorted(got, reverse=True):
        few = "   too few weeks" if min(days.values()) < ENOUGH else ""
        mark = "   sure" if abs(t) >= SURE and not few else few
        print(f"{name:<14}{n[True]:>7}{means[True]:>+9.3f}{n[False]:>8}{means[False]:>+9.3f}{means[True] - means[False]:>+13.3f}{t:>+7.1f}{mark}")  # fmt: skip
    print("\nThe same entries with each stop and target")
    for name in sorted({k for x in rows for k in x["exits"]}):
        print(mean_line(name, [(x["t"] // WEEK, x["exits"][name]) for x in rows if x["exits"].get(name) is not None]))  # fmt: skip


def main():
    args = sys.argv[1:]
    if "--look" in args:
        with open(args[-1], encoding="utf-8") as f:
            return tell([json.loads(x) for x in f])
    names = args[args.index("--confirm") + 1].split(",") if "--confirm" in args else None  # fmt: skip
    rows = []
    with concurrent.futures.ProcessPoolExecutor(3) as pool:
        for coin, read, got in pool.map(
            market, rc.COINS, ["confirm" if names else "learn"] * len(rc.COINS)
        ):
            rows += got
            print(f"{coin}: {read} weeks, {len(got)} orders", flush=True)
    if len(args) != 2 * bool(names):
        with open(args[-1] if names else args[0], "w", encoding="utf-8") as f:
            f.writelines(json.dumps(x) + "\n" for x in rows)
    tell(rows, names)


if __name__ == "__main__":
    main()
