"""The 4H break (lab/four-hour.js) counted so that a week's end does not flatter or hurt it (the critic of 24 Dec 2026: Study weeks are
scattered, more than half have none after them, and a trade that runs for days was cut there).

  python cockpit/lab/four_count.py [--n=1] [--r=1,2,3] [--out=FILE]     n: candles on each side of the swing. r: the targets.
  The trades go to FILE as JSON lines, as lab/agree.js reads them

Only weeks followed by another Study week give entries, so every trade has at least a week to end. One still open then counts at its last
price, and the share is printed. Beside each stand four random entries: the same market, side and distances, at random hours of
other such weeks, valued the same way. The certainty is by whole weeks. Study weeks only: it opens nothing."""

import collections
import concurrent.futures
import json
import os
import random
import sqlite3
import statistics
import subprocess
import sys

import feature_count as fc
import reader_count as rc

BESIDE = 4


def followed(weeks):
    """The weeks with another one right after them."""
    part = {rc.ms_of(w) for w in weeks}
    return [w for w in weeks if rc.ms_of(w) + rc.WEEK in part]


def market(ask):
    coin, use, targets = ask
    study = rc.study_weeks()
    weeks, part = followed(study), {rc.ms_of(w) for w in study}
    run = subprocess.run([rc.node_path.node(), os.path.join(fc.HERE, "reader-orders.js"), coin, json.dumps({"rule": "four", **use})], input=json.dumps(weeks), capture_output=True, text=True, check=True, creationflags=rc.no_window.flags(0))  # fmt: skip
    db = sqlite3.connect(f"file:{rc.data_home.history_db()}?mode=ro", uri=True)
    rnd, kept, out = random.Random(f"four {coin}"), {}, []

    def week(w):
        if w not in kept:
            kept[w] = rc.Week(db, coin, w, part)
        return kept[w]

    usable = [w for w in weeks if week(w).moments]

    def result(w, t, side, price, order, until=None):
        x = week(w)
        R, end = rc.played(x.rows, x.times, t, side, price, order, x.tick, until)[:2]
        return fc.valued(R, order, side, x.rows[-1][4]), R == rc.OPEN, end

    for line in run.stdout.splitlines():
        o = json.loads(line)
        if o.get("read") or o["week"] not in usable:
            continue
        d, e = o["dir"], o["order"]["entry"]
        far = abs(e - o["order"]["stop"]) / e
        for r in targets:
            plan = {**o["order"], "target": e + r * (e - o["order"]["stop"]), "r": r}
            R, still, end = result(o["week"], o["t"], d, o["price"], plan, o["until"])
            if R is None:
                continue
            by = []
            for _ in range(BESIDE):
                w = rnd.choice(usable)
                t = rnd.choice(week(w).moments)
                p = week(w).closes[t]
                stop = p * (1 - d * far)
                got = result(w, t, d, p, {"entry": p, "stop": stop, "target": p + r * (p - stop), "r": r})  # fmt: skip
                if got[0] is not None:
                    by.append(got[0])
            out.append({"r": r, "coin": coin, "t": o["t"], "dir": d, "end": end, "R": R, "still": still, "random": statistics.fmean(by) if by else None, "daily": o["facts"]["daily"], "half": rc.half(o["week"])})  # fmt: skip
    return out


def one_at_a_time(rows):
    """As one account takes them: a new one only once the one before it ended, over all markets."""
    free, got = 0, []
    for x in sorted(rows, key=lambda x: x["t"]):
        if x["t"] >= free:
            got.append(x)
            free = x["end"]
    return got


def say(name, rows):
    if not rows:
        return
    weeks = collections.defaultdict(list)
    for x in rows:
        if x["random"] is not None:
            weeks[x["t"] // fc.WEEK].append(x["R"] - x["random"])
    n = sum(map(len, weeks.values()))
    diff = sum(map(sum, weeks.values())) / n
    error = sum((sum(v) - diff * len(v)) ** 2 for v in weeks.values()) ** 0.5 / n
    raw = fc.mean_line(name, [(x["t"] // fc.WEEK, x["R"]) for x in rows])
    beside = statistics.fmean(x["random"] for x in rows if x["random"] is not None)
    print(f"{raw} | random {beside:+.3f}R, better by {diff:+.3f}R (t {diff / error:+.1f}) | still open {sum(x['still'] for x in rows) * 100 / len(rows):.0f}%")  # fmt: skip


def main():
    flags = dict(x[2:].split("=", 1) for x in sys.argv[1:] if x.startswith("--"))
    use = {"entry": "now", "n": int(flags.get("n", 1))}
    targets = [float(x) for x in flags.get("r", "1,2,3").split(",")]
    study = rc.study_weeks()
    print(f"{len(followed(study))} of {len(study)} Study weeks have another right after them.")  # fmt: skip
    with concurrent.futures.ProcessPoolExecutor(3) as pool:
        rows = [x for got in pool.map(market, [(c, use, targets) for c in rc.COINS]) for x in got]  # fmt: skip
    if "out" in flags:
        with open(flags["out"], "w", encoding="utf-8") as f:
            f.writelines(json.dumps(x) + "\n" for x in rows)
    for r in targets:
        at = [x for x in rows if x["r"] == r]
        daily = [x for x in at if x["daily"]]
        late = [x for x in daily if x["t"] >= 1640995200000]
        for name, l in (("all", at), ("daily with it", daily), ("daily, since 2022", late), ("daily, one at a time", one_at_a_time(daily))):  # fmt: skip # noqa: E741
            say(f"{r:g}R {name}", l)


if __name__ == "__main__":
    main()
