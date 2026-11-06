"""A coin's 1m candles for the Cockpit's strict player, for every idea: the rows over a span (read only), the exchange's holes,
the coin's tick from its 1m prices of the 30 days before, and play(), the one player (server/lab_result.py play_strict).
Rebuilt from the first study's Candles, 2026-11-06."""

import bisect
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.normpath(os.path.join(HERE, "..", "..", "..", "server"))
if SERVER not in sys.path:
    sys.path.insert(0, SERVER)
import data_home  # noqa: E402
import lab_result  # noqa: E402
import silences  # noqa: E402

MIN = 60000
DAY = 86400000
REACH = 31 * DAY  # a trade is read for a month from its order at most
TICK_DAYS = 30


def open_history():
    import sqlite3

    return sqlite3.connect(
        "file:" + data_home.history_db().replace(os.sep, "/") + "?mode=ro", uri=True
    )


def holes_of(db, frm, to):
    return silences.load(db, frm, to)


class Candles:
    def __init__(self, db, coin, frm, to, holes):
        self.rows = db.execute(
            "SELECT t, o, h, l, c, v FROM m1 WHERE pair = ? AND t >= ? AND t < ? ORDER BY t",
            (coin, int(frm), int(to)),
        ).fetchall()
        self.times = [r[0] for r in self.rows]
        self.holes = holes
        self.hole_ends = [b for _a, b in holes]
        self.ticks = {}

    def after(self, t):
        k = bisect.bisect_left(self.times, t)
        z = bisect.bisect_left(self.times, t + REACH)
        return (self.rows[i] for i in range(k, z))

    def holes_from(self, t):
        m = t - t % MIN
        k = bisect.bisect_left(self.hole_ends, m)
        if k < len(self.holes) and self.holes[k][0] < t + REACH:
            return [self.holes[k]]
        return []

    def tick(self, t):
        day = t - t % DAY
        if day not in self.ticks:
            a = bisect.bisect_left(self.times, t - TICK_DAYS * DAY)
            z = bisect.bisect_left(self.times, t)
            self.ticks[day] = lab_result.tick_of_rows(self.rows[a:z])
        return self.ticks[day]

    def open_at(self, t):
        k = bisect.bisect_left(self.times, t)
        return (
            (self.rows[k][0], self.rows[k][1]) if k < len(self.rows) else (None, None)
        )

    def play(
        self, side, at, stop, target, tick, entry=None, expires=None, target_r=None
    ):
        """A market at the open of the first minute at or after `at` (entry None), or a limit at `entry` expiring at
        `expires`, the stop and the target as prices (or target_r in R), by the one strict player."""
        market = entry is None
        return lab_result.play_strict(
            self.after(at),
            side,
            at,
            0.0 if market else entry,
            stop,
            target,
            market,
            self.holes_from(at),
            tick,
            target_r,
            expires_at=None if market else expires,
        )
