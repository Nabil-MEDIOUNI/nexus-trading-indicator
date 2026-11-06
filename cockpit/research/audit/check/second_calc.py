"""Second calculation of the levels, written from the rules alone.

python second_calc.py COIN YYYY-MM-DD [--days-after N]

Trading day D (a New York date): Asia is D-1 20:00 to 24:00 New York,
London D 02:00 to 05:00, NY AM D 09:30 to 11:00, NY PM D 13:30 to 16:00.
A candle belongs to a session when its New York wall time is in [start, end).
Every level is born at the end of its window. touched_at is the open time of
the first 1m candle with t >= born_at whose high >= a high level (or low <=
a low level), searched up to UTC midnight after D plus N days.
"""

import argparse
import json
import sqlite3
import sys
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

NY = ZoneInfo("America/New_York")
UTC = timezone.utc
MIN = 60_000
DB_PATH = r"C:\Users\n.mediouni\AppData\Local\nexus-cockpit\kraken-history.sqlite"

# name, start wall time, end wall time, day offset of the start (Asia starts the evening before)
SESSIONS = [
    ("asia", time(20, 0), None, -1),  # end None means 24:00, the trading day's midnight
    ("london", time(2, 0), time(5, 0), 0),
    ("nyam", time(9, 30), time(11, 0), 0),
    ("nypm", time(13, 30), time(16, 0), 0),
]


def open_db(path=DB_PATH):
    return sqlite3.connect("file:" + path.replace("\\", "/") + "?mode=ro", uri=True)


def ms(dt):
    return int(dt.timestamp() * 1000)


def iso(t):
    if t is None:
        return None
    return datetime.fromtimestamp(t / 1000, UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def ny_ms(d, wall):
    """UTC ms of a New York wall time. A wall time inside the spring gap maps
    (fold=0) to the instant the clock jumps, which is the first time that exists."""
    return ms(datetime.combine(d, wall, tzinfo=NY))


def utc_midnight(d):
    return ms(datetime.combine(d, time(0), tzinfo=UTC))


def rows(db, coin, t0, t1):
    return db.execute(
        "SELECT t, h, l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t",
        (coin, t0, t1),
    ).fetchall()


def extremes(candles):
    """(high, minute of first candle reaching it, low, minute of first candle reaching it)."""
    if not candles:
        return None
    hi = max(c[1] for c in candles)
    lo = min(c[2] for c in candles)
    hi_t = next(c[0] for c in candles if c[1] == hi)
    lo_t = next(c[0] for c in candles if c[2] == lo)
    return hi, hi_t, lo, lo_t


def first_touch(db, coin, side, price, born, until):
    if side == "high":
        q = "SELECT MIN(t) FROM m1 WHERE pair=? AND t>=? AND t<? AND h>=?"
    else:
        q = "SELECT MIN(t) FROM m1 WHERE pair=? AND t>=? AND t<? AND l<=?"
    return db.execute(q, (coin, born, until, price)).fetchone()[0]


def session_window(day, name):
    for n, start, end, off in SESSIONS:
        if n == name:
            sd = day + timedelta(days=off)
            t0 = ny_ms(sd, start)
            t1 = ny_ms(day, time(0)) if end is None else ny_ms(day, end)
            return sd, start, end, t0, t1
    raise KeyError(name)


def in_wall(t, sd, start, end):
    w = datetime.fromtimestamp(t / 1000, NY)
    if w.date() != sd:
        return False
    wt = w.time()
    return wt >= start and (end is None or wt < end)


def make(db, coin, kind_base, owner, candles, born, until):
    ex = extremes(candles)
    if ex is None:
        return []
    hi, hi_t, lo, lo_t = ex
    out = []
    for side, price, made in (("high", hi, hi_t), ("low", lo, lo_t)):
        touched = first_touch(db, coin, side, price, born, until)
        out.append(
            {
                "coin": coin,
                "kind": f"{kind_base}_{side}",
                "owner": owner,
                "price": price,
                "made_at": made,
                "made_at_iso": iso(made),
                "born_at": born,
                "born_at_iso": iso(born),
                "touched_at": touched,
                "touched_at_iso": iso(touched),
            }
        )
    return out


def levels(db, coin, day, days_after=10):
    if isinstance(day, str):
        day = date.fromisoformat(day)
    until = utc_midnight(day + timedelta(days=1 + days_after))
    out = []

    # the day's four sessions
    for name, *_ in SESSIONS:
        sd, start, end, t0, t1 = session_window(day, name)
        cs = [
            c
            for c in rows(db, coin, t0 - 2 * 3600_000, t1 + 2 * 3600_000)
            if in_wall(c[0], sd, start, end)
        ]
        out += make(db, coin, name, day.isoformat(), cs, t1, until)

    # yesterday's whole range: previous trading day's Asia start to its NY PM end
    prev = day - timedelta(days=1)
    t0 = ny_ms(prev - timedelta(days=1), time(20, 0))
    t1 = ny_ms(prev, time(16, 0))
    out += make(db, coin, "pday", prev.isoformat(), rows(db, coin, t0, t1), t1, until)

    # previous UTC day
    t0, t1 = utc_midnight(prev), utc_midnight(day)
    out += make(db, coin, "utcday", prev.isoformat(), rows(db, coin, t0, t1), t1, until)

    # the 4H candles of the UTC day
    base = utc_midnight(day)
    for k in range(6):
        t0 = base + k * 4 * 3600_000
        t1 = t0 + 4 * 3600_000
        out += make(db, coin, "h4", iso(t0), rows(db, coin, t0, t1), t1, until)

    # previous week (Monday 00:00 UTC)
    monday = day - timedelta(days=day.weekday())
    t0, t1 = utc_midnight(monday - timedelta(days=7)), utc_midnight(monday)
    out += make(
        db,
        coin,
        "week",
        (monday - timedelta(days=7)).isoformat(),
        rows(db, coin, t0, t1),
        t1,
        until,
    )
    return out


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("coin")
    ap.add_argument("day")
    ap.add_argument("--days-after", type=int, default=10)
    ap.add_argument("--db", default=DB_PATH)
    a = ap.parse_args(argv)
    db = open_db(a.db)
    try:
        json.dump(levels(db, a.coin, a.day, a.days_after), sys.stdout, indent=1)
        print()
    finally:
        db.close()


if __name__ == "__main__":
    main()
