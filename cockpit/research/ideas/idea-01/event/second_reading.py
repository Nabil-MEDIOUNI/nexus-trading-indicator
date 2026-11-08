"""The second reading of the earlier study's event from the words alone (written for an earlier study on 2026-11-06, now the event code of idea 1, rules.md 2026-11-06 12:00 points 1
and 2, lesson 3). No engine code: the raw 1m candles, Python's own clock, the rule's words.

The words: a trading day on the New York clock. Asia is 20:00 to 24:00 of the evening before, London 02:00 to 05:00. Asia's
high is the highest 1m high of its minutes, its low the lowest 1m low. A level's first touch is the first 1m candle at or
after Asia's end whose high reaches the high (or whose low reaches the low). If either level is touched before London opens,
the day is set aside (which one). If the exchange was silent between Asia's close and London's open (15 minutes or more
with no BTC candle, or 3 minutes or more with neither a BTC nor an ETH candle), the day is set aside. If London's first
touch of both levels is the same minute, the day is set aside. If neither is reached by London's close, not reached. Else
the event: the level London reaches first, at that minute.

For a seeded sample of stored day lines of a set it reads the same days from the history and compares the state, the
reason, the side, the touch minute, the Asia high and low. Every difference is printed. Never the held out set.

    python cockpit/research/ideas/idea-01/event/second_reading.py discovery [--n 1000] [--seed 20261106] [--state event]
"""

import argparse
import datetime as dt
import json
import os
import random
import sqlite3
import sys
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.normpath(os.path.join(HERE, "..", "..", "..", "..", "server"))
if SERVER not in sys.path:
    sys.path.insert(0, SERVER)
import data_home  # noqa: E402

NY = ZoneInfo("America/New_York")
MIN = 60000
SETS = ("discovery", "checkEth", "checkAtom")


def ms(d):
    return int(d.timestamp() * 1000)


def windows(day):
    """The New York date's Asia and London windows in UTC ms."""
    y, m, d = (int(x) for x in day.split("-"))
    prev = dt.date(y, m, d) - dt.timedelta(days=1)
    return (
        ms(dt.datetime(prev.year, prev.month, prev.day, 20, 0, tzinfo=NY)),
        ms(dt.datetime(y, m, d, 0, 0, tzinfo=NY)),
        ms(dt.datetime(y, m, d, 2, 0, tzinfo=NY)),
        ms(dt.datetime(y, m, d, 5, 0, tzinfo=NY)),
    )


def silent(db, a, b):
    """Whether the exchange was silent in the minutes [a, b): a run of 15 missing BTC minutes, or of 3 minutes missing on
    both BTC and ETH, that has a minute inside [a, b). Runs are read on a wider stretch so one crossing an end is whole."""
    lo, hi = a - 30 * MIN, b + 30 * MIN

    def times(pair):
        q = "SELECT t FROM m1 WHERE pair = ? AND t >= ? AND t < ?"
        return {r[0] for r in db.execute(q, (pair, lo, hi))}

    btc, eth = times("BTC"), times("ETH")

    def runs(missing):
        out, start, prev = [], None, None
        t = lo
        while t < hi:
            if missing(t):
                if start is None:
                    start = t
                prev = t
            elif start is not None:
                out.append((start, prev))
                start = None
            t += MIN
        if start is not None:
            out.append((start, prev))
        return out

    for s, e in runs(lambda t: t not in btc):
        if (e - s) // MIN + 1 >= 15 and s < b and e >= a:
            return True
    for s, e in runs(lambda t: t not in btc and t not in eth):
        if (e - s) // MIN + 1 >= 3 and s < b and e >= a:
            return True
    return False


def read_day(db, coin, day):
    a0, a1, l0, l1 = windows(day)
    rows = db.execute(
        "SELECT t, h, l FROM m1 WHERE pair = ? AND t >= ? AND t < ? ORDER BY t",
        (coin, a0, l1),
    ).fetchall()
    asia = [r for r in rows if a0 <= r[0] < a1]
    if not asia:
        return {"state": "no Asia box"}
    high, low = max(r[1] for r in asia), min(r[2] for r in asia)
    after = [r for r in rows if r[0] >= a1]
    th = next((r[0] for r in after if r[1] >= high), None)
    tl = next((r[0] for r in after if r[2] <= low), None)
    out = {"high": high, "low": low}
    hb, lb = th is not None and th < l0, tl is not None and tl < l0
    if hb or lb:
        which = "both" if hb and lb else "high" if hb else "low"
        return dict(out, state="set aside", why="before London", which=which)
    if silent(db, a1, l0):
        return dict(out, state="set aside", why="silence before London")
    if th is None and tl is None:
        return dict(out, state="not reached")
    if th is not None and th == tl:
        return dict(out, state="set aside", why="both in one minute")
    side = "high" if tl is None or (th is not None and th < tl) else "low"
    return dict(out, state="event", side=side, touchAt=th if side == "high" else tl)


def stored(x):
    y = {"state": x["state"]}
    if x.get("asia"):
        y["high"], y["low"] = x["asia"]["high"], x["asia"]["low"]
    for k in ("why", "which", "side", "touchAt"):
        if k in x:
            y[k] = x[k]
    return y


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("set", choices=SETS)
    ap.add_argument("--n", type=int, default=1000)
    ap.add_argument("--seed", type=int, default=20261106)
    ap.add_argument("--state", default=None)
    a = ap.parse_args()
    folder = data_home.data_home("idea-01", a.set)
    if os.path.exists(os.path.join(folder, "SEALED")):
        raise SystemExit(f"{folder} is sealed")
    lines = []
    for f in sorted(os.listdir(folder)):
        if f.startswith("days-") and f.endswith(".jsonl"):
            with open(os.path.join(folder, f), encoding="utf-8") as fh:
                lines += [json.loads(line) for line in fh if line.strip()]
    if a.state:
        lines = [x for x in lines if x["state"] == a.state]
    rng = random.Random(a.seed)
    sample = lines if len(lines) <= a.n else rng.sample(lines, a.n)
    sample.sort(key=lambda x: (x["coin"], x["day"]))
    uri = "file:" + data_home.history_db().replace(os.sep, "/") + "?mode=ro"
    db = sqlite3.connect(uri, uri=True)
    diffs, counts = [], {}
    try:
        for x in sample:
            counts[x["state"]] = counts.get(x["state"], 0) + 1
            s, m = stored(x), read_day(db, x["coin"], x["day"])
            bad = {
                k: (s.get(k), m.get(k)) for k in set(s) | set(m) if s.get(k) != m.get(k)
            }
            if bad:
                diffs.append({"coin": x["coin"], "day": x["day"], "differences": bad})
    finally:
        db.close()
    out = {
        "set": a.set,
        "n": len(sample),
        "seed": a.seed,
        "states": counts,
        "agree": len(sample) - len(diffs),
        "differences": diffs,
    }
    name = (
        "second-reading"
        + (f"-{a.state.replace(' ', '-')}" if a.state else "")
        + ".json"
    )
    with open(os.path.join(folder, name), "w", encoding="utf-8", newline="\n") as f:
        json.dump(out, f, indent=1)
    print(json.dumps({k: v for k, v in out.items() if k != "differences"}))
    for d in diffs[:10]:
        print(json.dumps(d))


if __name__ == "__main__":
    main()
