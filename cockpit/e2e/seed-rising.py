"""A test server's own candle store filled with a made up market around one date: flat before the day's 07:00 Berlin,
then rising 0.1 percent a minute, so a long with a stop and a target a little away reaches its target within minutes.
The deciding test of the path (simulator-path.spec.js) plays some 70 trades through every level on it, which real
candles cannot promise. Every timeframe is built from the same minute prices, so the chart and the player agree.

    python cockpit/e2e/seed-rising.py <data folder> <market> <YYYY-MM-DD>"""

import datetime
import math
import os
import sys

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)

import candle_store  # noqa: E402

folder, coin, date = sys.argv[1], sys.argv[2], sys.argv[3]
if not folder or os.path.abspath(folder) == os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "data")
):
    sys.exit("a test's own data folder only, never the trader's")
M, DAY = 60000, 86400000
day = int(
    datetime.datetime.fromisoformat(date)
    .replace(tzinfo=datetime.timezone.utc)
    .timestamp()
    * 1000
)
start = day + 6 * 3600000  # 07:00 Berlin in winter


def price(t):
    """The price at minute t: 100, a small wave before the day, then 0.1 percent more each minute."""
    if t < start:
        return 100 * (1 + 0.002 * math.sin(t / (90 * M)))
    return 100 * math.exp(0.001 * (t - start) / M)


SPANS = {
    "1m": (2, 4, M),
    "5m": (30, 4, 5 * M),
    "15m": (30, 4, 15 * M),
    "1h": (60, 4, 60 * M),
    "4h": (200, 4, 240 * M),
    "1d": (400, 4, DAY),
}
store = candle_store.CandleStore(os.path.join(folder, "candles.sqlite"), local=None)
for tf, (before, after, ms) in SPANS.items():
    t0, t1 = day - before * DAY, day + after * DAY - ms
    rows = []
    for t in range(t0, t1 + 1, ms):
        step = (
            M if ms <= 60 * M else ms // 60
        )  # a coarse candle samples 60 points, never every minute
        ps = [price(x) for x in range(t, t + ms + 1, step)]
        o, c = ps[0], ps[-1]
        rows.append([t // 1000, o, max(ps) * 1.0002, min(ps) * 0.9998, c, c, 10.0, 1])
    store._insert(coin, tf, rows, t1)
    store._add_coverage(coin, tf, t0, t1, False)
    print(tf, len(rows))
store.close()
