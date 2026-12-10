"""A test server's own candle store filled with one market's real candles around one date, for a browser test that plays
that day for real (a position's entry, its stop and target, its result). The Kraken history is opened read only, as every
part but the history keeper opens it, and nothing is written there. The candles go into the test server's candles.sqlite
through the store's own methods, with the stretches they cover, so a minute with no trade reads as quiet, never as a hole.

    python cockpit/e2e/seed-candles.py <data folder> <market> <YYYY-MM-DD> [<last YYYY-MM-DD>]

With a last date, every day from the first to the last is filled (the deciding test plays weeks of days through the API)."""

import datetime
import os
import sqlite3
import sys

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)

import candle_store  # noqa: E402
import kraken_history  # noqa: E402

folder, coin, date = sys.argv[1], sys.argv[2], sys.argv[3]
last = sys.argv[4] if len(sys.argv) > 4 else date
if not folder or os.path.abspath(folder) == os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "data")
):
    sys.exit("a test's own data folder only, never the trader's")
DAY = 86400000
day = int(
    datetime.datetime.fromisoformat(date)
    .replace(tzinfo=datetime.timezone.utc)
    .timestamp()
    * 1000
)
until = int(
    datetime.datetime.fromisoformat(last)
    .replace(tzinfo=datetime.timezone.utc)
    .timestamp()
    * 1000
)
# the days around the date each timeframe needs: the minutes for the day and its result, more of the slower ones for the chart
SPANS = {
    "1m": (2, 4),
    "5m": (30, 4),
    "15m": (30, 4),
    "1h": (60, 4),
    "4h": (200, 4),
    "1d": (400, 4),
}
MS = {
    "1m": 60000,
    "5m": 300000,
    "15m": 900000,
    "1h": 3600000,
    "4h": 14400000,
    "1d": DAY,
}

import pathlib  # noqa: E402

# a computer with no history (CI) reads the real candles the browser tests play from a fixture: ALGO from 8 to 15 January
# 2024, with the days around each date that SPANS asks, read once from the Kraken history (tests/fixtures)
FIXTURE = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "..",
    "tests",
    "fixtures",
    "algo-2024-01.json.gz",
)


def from_fixture():
    import gzip
    import json

    with gzip.open(FIXTURE, "rt", encoding="utf-8") as f:
        fx = json.load(f)
    spans = fx["tf"]
    for tf, (before, after) in SPANS.items():
        t0, t1 = day - before * DAY, until + after * DAY - MS[tf]
        if coin != fx["market"] or t0 < spans[tf]["from"] or t1 > spans[tf]["to"]:
            sys.exit(
                f"no Kraken history on this computer, and the fixture holds {fx['market']} from {fx['first']} to "
                f"{fx['last']} only: this browser test plays a real day and needs it"
            )
    return {
        tf: [r for r in spans[tf]["rows"] if t0 <= r[0] <= t1]
        for tf, (t0, t1) in ranges().items()
    }


def ranges():
    return {
        tf: (day - before * DAY, until + after * DAY - MS[tf])
        for tf, (before, after) in SPANS.items()
    }


store = candle_store.CandleStore(os.path.join(folder, "candles.sqlite"), local=None)
if not os.path.exists(kraken_history.default_db()):
    for tf, rows in from_fixture().items():
        t0, t1 = ranges()[tf]
        n = store._insert(
            coin,
            tf,
            [[t // 1000, o, h, lo, c, c, v, 1] for t, o, h, lo, c, v in rows],
            t1,
        )
        store._add_coverage(coin, tf, t0, t1, False)
        print(tf, n, "(fixture)")
    store.close()
    sys.exit(0)
# opened read only, by a file URI built safely (a '#' or a '%' in the path never changes what is opened)
history = sqlite3.connect(
    pathlib.Path(kraken_history.default_db()).as_uri() + "?mode=ro", uri=True
)
for tf, (before, after) in SPANS.items():
    t0, t1 = day - before * DAY, until + after * DAY - MS[tf]
    if tf == "1m":
        rows = history.execute(
            "SELECT t, o, h, l, c, v FROM m1 WHERE pair=? AND t>=? AND t<=? ORDER BY t",
            (coin, t0, t1),
        ).fetchall()
    else:
        rows = history.execute(
            "SELECT t, o, h, l, c, v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<=? ORDER BY t",
            (coin, tf, t0, t1),
        ).fetchall()
    # the store takes Kraken's own rows: the open time in seconds, open, high, low, close, vwap, volume, count
    n = store._insert(
        coin, tf, [[t // 1000, o, h, lo, c, c, v, 1] for t, o, h, lo, c, v in rows], t1
    )
    store._add_coverage(coin, tf, t0, t1, False)
    print(tf, n)
store.close()
history.close()
