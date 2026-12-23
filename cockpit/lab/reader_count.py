"""The reader (lab/reader.js) counted on the Study weeks of the trader's 7 markets: the same script he watches on a blind day,
nothing chosen. The trader, 23 Dec 2026: "seemed like staged ... this should work for any chart at any time".

One trade at a time on a market, played by the strict player to its stop or its target, however many days later (the trader, 23 Dec
2026: "closing is only when hits TP/SL"). It runs on through the weeks after it as long as they belong to the same part. One still
open where another part begins has no known result: it is left out and counted, never closed by hand. Beside each trade stand random ones: the same side, the same distances, at random moments of OTHER weeks of the same
year on that market, the distances sized to that week's own movement. Never the same week: a moment of the days before the trade
would hold the very move that made its bias, so it knows the future (the first version did that, 23 Dec 2026).

  python cockpit/lab/reader_count.py [FILE] [--flip]     the trades go to FILE as JSON lines, the count to the screen
  --return the way a Claude read its first 40 charts, as a rule (reader.js, "return"), counted alone
  --now    each trade entered at the price of its moment instead of its limit, when that still pays 1R
  --only=break    one way in alone, so the other ways take none of its places
  --against       every trade on the other side: a direction that is worth something loses there
  --card='{}'     the confirmation card (lab/card.js) in place of the reader, with its switches, on the half "learn" alone: the
           other half is kept for the one rule that is chosen at the end
  --flip   the check of the count itself: a coin says each trade's side. Every line must then be as good as random."""

import bisect
import collections
import concurrent.futures
import datetime
import hashlib
import json
import math
import os
import random
import sqlite3
import statistics
import subprocess
import sys
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "server"))
import data_home  # noqa: E402
import no_window  # noqa: E402
import node_path  # noqa: E402
import position_result  # noqa: E402

COINS = ("BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC")
MIN, Q, WEEK = 60000, 900000, 7 * 86400000
SILENT = (
    60 * MIN
)  # so long without a candle while a trade is open: its result is not known
BERLIN, RANDOM = ZoneInfo("Europe/Berlin"), 20
OPEN = "open"


def study_weeks():
    with open(os.path.join(HERE, "..", "..", "docs", "build", "split.json")) as f:
        return json.load(f)["weeks"]["study"]


def ms_of(day):
    at = datetime.datetime.fromisoformat(day).replace(tzinfo=datetime.timezone.utc)
    return int(at.timestamp() * 1000)


def awake(t):
    return 8 <= datetime.datetime.fromtimestamp(t / 1000, BERLIN).hour < 22


def played(rows, times, t, side, price, order, tick, until=None):
    """One order from its moment on: (R, when it is over), or (None, when) without a trade, or (OPEN, when) still open at the end."""
    i = bisect.bisect_left(times, t)
    left = rows[i:]
    if not left:
        return None, t
    e, s, g = order["entry"], order["stop"], order["target"]
    info = {}
    stop_entry = side * (e - price) > 0
    res = position_result.play_strict(
        left,
        side,
        t,
        e,
        s,
        g,
        False,
        (),
        tick,
        None,
        cancel_on_target=True,
        stop_entry=stop_entry,
        info=info,
    )
    filled = info.get("filled_at")
    end = res["at"] if res["at"] else times[-1]
    if until and (filled is None or filled >= until):
        return None, min(end, until)  # an order of his hours ends at 22:00
    if filled is None or res["exit"] == "cancelled":
        # price reached the target before the order filled: the move went without us, the order is taken away then
        gone = (x[0] for x in left if (x[2] >= g if side == 1 else x[3] <= g))
        return None, next(gone, end)
    if res["exit"] == "no trade":
        return None, filled
    j, k = bisect.bisect_left(times, filled), bisect.bisect_right(times, end)
    if any(b - a > SILENT for a, b in zip(times[j : k - 1], times[j + 1 : k])):
        return None, end
    r = res["R"]
    return (OPEN if res["exit"] not in ("stop", "target") or r is None else r), end


def half(week):
    """The Study weeks in two halves by a fixed draw: an idea is found on "learn" and must hold on "confirm"."""
    return ("learn", "confirm")[hashlib.sha256(week.encode()).digest()[0] % 2]


def flipped(o, rnd=None):
    """The same order with a coin for its side, or always turned without one: its prices turned over around the price then."""
    if rnd and rnd.random() < 0.5:
        return o
    turned = {k: 2 * o["price"] - o["order"][k] for k in ("entry", "stop", "target")}
    return {**o, "dir": -o["dir"], "order": {**o["order"], **turned}}


def at_once(o):
    """The same trade entered at the price now, with its stop and target: a limit misses the moves that never come back."""
    e, order = o["price"], o["order"]
    gain, risk = o["dir"] * (order["target"] - e), o["dir"] * (e - order["stop"])
    r = gain / risk if gain > 0 and risk > 0 else 0
    return {**o, "order": {**order, "entry": e, "r": r}}


class Week:
    """One market's week of minutes, with what the random entries need of it."""

    def __init__(self, db, coin, week, part):
        """part: the weeks that may be read, as the ms of their Mondays."""
        a = end = ms_of(week)
        while end in part or end == a:
            end += WEEK
        self.rows = db.execute(
            "SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t",
            (coin, a, end),
        ).fetchall()
        first = self.rows[: bisect.bisect_left(self.rows, (a + WEEK,))]
        self.times = [r[0] for r in self.rows]
        self.tick = position_result.tick_of_rows(self.rows[:1440])
        self.closes = {}
        for r in first:
            self.closes[r[0] - r[0] % Q + Q] = r[4]
        last = a + WEEK - 86400000
        self.moments = sorted(t for t in self.closes if awake(t) and t < last)
        c = list(self.closes.values())
        moves = [abs(y / x - 1) for x, y in zip(c, c[1:])]
        self.move = statistics.fmean(moves) if moves else 0


def market(coin, flip="", also="", now=False, only=""):
    weeks = study_weeks()
    if also.startswith("{"):
        weeks = [w for w in weeks if half(w) == "learn"]
    run = subprocess.run(
        [
            node_path.node(),
            os.path.join(HERE, "reader-orders.js"),
            coin,
            *([also] if also else []),
        ],  # fmt: skip
        input=json.dumps(weeks),
        capture_output=True,
        text=True,
        check=True,
        creationflags=no_window.flags(0),
    )
    by, read = collections.defaultdict(list), []
    for line in run.stdout.splitlines():
        o = json.loads(line)
        if o.get("read"):
            read.append(o["week"])
        else:
            by[o["week"]].append(o)
    db = sqlite3.connect(f"file:{data_home.history_db()}?mode=ro", uri=True, timeout=60)
    rnd, left_out, out, move = random.Random(f"reader {coin} {flip}"), 0, [], {}
    part, free, still = {ms_of(w) for w in weeks}, 0, 0
    asked = collections.defaultdict(list)  # week -> the random entries it plays
    for week in read:
        w = Week(db, coin, week, part)
        move[week] = w.move
        others = [x for x in read if x[:4] == week[:4] and x != week] or read
        for o in by[week]:
            if o["t"] < free:
                left_out += 1
                continue
            o = flipped(o, rnd if flip == "coin" else None) if flip else o
            o = at_once(o) if now else o
            if o["order"]["r"] < 1 or (only and o["way"] != only):
                continue
            side, price, order = o["dir"], o["price"], o["order"]
            r, free = played(w.rows, w.times, o["t"], side, price, order, w.tick, o.get("until"))  # fmt: skip
            still += r == OPEN
            if r is None or r == OPEN:
                continue
            row = {
                x: o[x] for x in ("coin", "week", "t", "way", "dir", "bias", "facts")
            }
            row.update(r=round(order["r"], 2), R=round(r, 3), hours=(free - o["t"]) / 3600000)  # fmt: skip
            row["half"], row["random"] = half(week), []
            far = {k: order[k] / price - 1 for k in ("entry", "stop", "target")}
            for _ in range(RANDOM):
                lasts = o["until"] - o["t"] if o.get("until") else 0
                asked[rnd.choice(others)].append((row, side, far, rnd.random(), lasts))
            out.append(row)
    for week, entries in asked.items():
        w = Week(db, coin, week, part)
        if not w.moments:
            continue
        for row, side, far, u, lasts in entries:
            t = w.moments[int(u * len(w.moments))]
            p, k = w.closes[t], w.move / move[row["week"]]
            order = {x: p * (1 + v * k) for x, v in far.items()}
            r, _ = played(w.rows, w.times, t, side, p, order, w.tick, t + lasts if lasts else None)  # fmt: skip
            if r is not None and r != OPEN:
                row["random"].append(r)
    for row in out:
        got = row["random"]
        row["random"] = round(statistics.fmean(got), 3) if got else None
    return coin, len(read), left_out, still, out


def say(name, rows):
    if not rows:
        return f"{name:<26} no trade"
    rs, n = [x["R"] for x in rows], len(rows)
    diff = [x["R"] - x["random"] for x in rows if x["random"] is not None]
    # trades of one day move together: the t is counted by days
    days = collections.defaultdict(list)
    for x in rows:
        if x["random"] is not None:
            days[x["t"] // 86400000].append(x["R"] - x["random"])
    d = [sum(v) for v in days.values()]
    t = statistics.fmean(d) / (statistics.stdev(d) / math.sqrt(len(d))) if len(d) > 2 else 0  # fmt: skip
    won = sum(r > 0 for r in rs) / n * 100
    return (
        f"{name:<26}{n:>6} trades {won:>5.0f}% won  {sum(rs) / n:+.3f}R a trade   random "
        f"{(sum(rs) / n - statistics.fmean(diff)) if diff else 0:+.3f}R   better by {statistics.fmean(diff) if diff else 0:+.3f}R (t {t:.1f})"
    )


def bias_of(x):
    d, h = x["bias"]["1d"] * x["dir"], x["bias"]["4h"] * x["dir"]
    return ("daily and 4H with it" if d == h == 1 else "daily and 4H against it" if d == h == -1 else "daily and 4H apart")  # fmt: skip


def main():
    args = [
        x for x in sys.argv[1:] if x not in ("--flip", "--against", "--return", "--now")
    ]
    rows, flip = (
        [],
        "against"
        if "--against" in sys.argv
        else "coin"
        if "--flip" in sys.argv
        else "",
    )
    only = next((x[7:] for x in sys.argv if x.startswith("--only=")), "")
    card = next((x[7:] for x in sys.argv if x.startswith("--card=")), "")
    args = [x for x in args if not x.startswith(("--only=", "--card="))]
    also = card or ("return" if "--return" in sys.argv else "")
    with concurrent.futures.ProcessPoolExecutor(3) as pool:
        for coin, weeks, left_out, still, got in pool.map(
            market, *zip(*[(c, flip, also, "--now" in sys.argv, only) for c in COINS])
        ):
            rows += got
            print(f"{coin}: {weeks} weeks read, {len(got)} trades, {left_out} left out while one was open, {still} still open where another part begins", flush=True)  # fmt: skip
    if args:
        with open(args[0], "w", encoding="utf-8") as f:
            f.writelines(json.dumps(x) + "\n" for x in rows)
    print(say("All", rows))
    cuts = (
        lambda x: x["half"],
        lambda x: x["way"],
        lambda x: x["coin"],
        lambda x: "long" if x["dir"] == 1 else "short",
        bias_of,
        lambda x: x["week"][:4],
    )
    for key in cuts:
        for v in sorted({key(x) for x in rows}):
            print(say(f" {v}", [x for x in rows if key(x) == v]))


if __name__ == "__main__":
    main()
