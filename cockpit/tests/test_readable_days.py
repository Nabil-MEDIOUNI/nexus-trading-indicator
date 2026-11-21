"""The readable days of each market (docs/simulator-level1-plan.md step 1, server/readable_days.py).

A day of a market is readable when enough of its 5 minute candles exist, counted per Berlin date: 288 on a common day, 276 on
the day Europe moves its clocks forward, 300 on the day it moves them back. The index is built from the history's 5 minute
table, read only, and brought up to date without counting everything again. Run with: npm run test:server"""

import os
import sqlite3
import tempfile
import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

import readable_days as R

H = 3600000
M5 = 300000


def utc(y, mo, d, h=0):
    import calendar

    return calendar.timegm((y, mo, d, h, 0, 0)) * 1000


class History:
    """A small history with the real table's shape: agg (pair, tf, t, o, h, l, c, v, n)."""

    def __init__(self):
        fd, self.path = tempfile.mkstemp(suffix=".sqlite")
        os.close(fd)
        self.db = sqlite3.connect(self.path)
        self.db.execute(
            "CREATE TABLE agg (pair TEXT NOT NULL, tf TEXT NOT NULL, t INTEGER NOT NULL, o REAL NOT NULL, h REAL NOT NULL,"
            " l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (pair, tf, t)) WITHOUT ROWID"
        )

    def candles(self, coin, start, count, every=1):
        """count 5 minute candles from start, every n-th one present."""
        rows = [
            (coin, "5m", start + i * M5, 1, 1, 1, 1, 1, 1)
            for i in range(count)
            if i % every == 0
        ]
        self.db.executemany(
            "INSERT OR IGNORE INTO agg VALUES (?,?,?,?,?,?,?,?,?)", rows
        )
        self.db.commit()

    def close(self):
        self.db.close()
        os.remove(self.path)


class ReadableDays(unittest.TestCase):
    def setUp(self):
        self.h = History()
        fd, self.index = tempfile.mkstemp(suffix=".sqlite")
        os.close(fd)
        os.remove(self.index)

    def tearDown(self):
        self.h.close()
        if os.path.exists(self.index):
            os.remove(self.index)

    def build(self, coins=("BTC", "ETH")):
        return R.build(self.h.path, self.index, coins)

    def test_a_full_day_is_readable_a_thin_one_is_not(self):
        # 2025-01-14 in Berlin is 23:00 UTC the 13th to 23:00 UTC the 14th (winter, UTC+1)
        day = utc(2025, 1, 13, 23)
        self.h.candles("BTC", day, 288)  # every candle
        self.h.candles("ETH", day, 288, every=2)  # every second one: 50 percent
        self.build()
        self.assertEqual(R.count(self.index, "BTC", "2025-01-14"), (288, 288))
        self.assertTrue(R.readable(self.index, "BTC", "2025-01-14", 80))
        self.assertEqual(R.count(self.index, "ETH", "2025-01-14"), (144, 288))
        self.assertFalse(R.readable(self.index, "ETH", "2025-01-14", 80))
        self.assertFalse(
            R.readable(self.index, "BTC", "2025-01-15", 80)
        )  # no candle: not readable
        self.assertFalse(
            R.readable(self.index, "SOL", "2025-01-14", 80)
        )  # a market the index does not hold

    def test_the_days_the_clocks_change_count_their_own_length(self):
        spring = utc(
            2025, 3, 29, 23
        )  # 2025-03-30 in Berlin: 23 hours, from 23:00 UTC to 22:00 UTC
        autumn = utc(
            2025, 10, 25, 22
        )  # 2025-10-26 in Berlin: 25 hours, from 22:00 UTC to 23:00 UTC
        self.h.candles("BTC", spring, 276)
        self.h.candles("BTC", autumn, 300)
        self.build(("BTC",))
        self.assertEqual(R.count(self.index, "BTC", "2025-03-30"), (276, 276))
        self.assertEqual(R.count(self.index, "BTC", "2025-10-26"), (300, 300))
        self.assertTrue(R.readable(self.index, "BTC", "2025-03-30", 100))
        self.assertTrue(R.readable(self.index, "BTC", "2025-10-26", 100))
        # the next day starts at its own midnight in Berlin, not the day before's
        self.assertEqual(R.count(self.index, "BTC", "2025-03-31"), (0, 288))

    def test_new_candles_bring_the_index_up_to_date_without_counting_all_again(self):
        d1, d2 = utc(2025, 1, 13, 23), utc(2025, 1, 14, 23)
        self.h.candles("BTC", d1, 288)
        self.h.candles("BTC", d2, 100)  # the day still running
        self.build(("BTC",))
        self.assertEqual(R.count(self.index, "BTC", "2025-01-15")[0], 100)
        self.h.candles("BTC", d2, 288)  # the rest of the day comes in
        got = R.build(self.h.path, self.index, ("BTC",))
        self.assertEqual(R.count(self.index, "BTC", "2025-01-15")[0], 288)
        self.assertEqual(R.count(self.index, "BTC", "2025-01-14")[0], 288)
        self.assertLessEqual(
            got["BTC"], 3 * 24
        )  # only the last days' hours were counted again

    def test_the_pool_holds_readable_weekdays_before_a_date_and_leaves_the_seen_dates_out(
        self,
    ):
        for d in range(13, 20):  # 2025-01-14 (Tuesday) to 2025-01-20 (Monday) in Berlin
            self.h.candles("BTC", utc(2025, 1, d, 23), 288)
        self.build(("BTC",))
        got = R.pool(self.index, ["BTC"], pct=80, before="2025-01-20", weekends=False)
        self.assertEqual(
            got["BTC"],
            ["2025-01-14", "2025-01-15", "2025-01-16", "2025-01-17"],
        )  # Saturday the 18th and Sunday the 19th out, the 20th is the sealed date
        got = R.pool(
            self.index,
            ["BTC"],
            pct=80,
            before="2025-01-20",
            weekends=True,
            seen={"2025-01-15", "2025-01-18"},
        )
        self.assertEqual(
            got["BTC"], ["2025-01-14", "2025-01-16", "2025-01-17", "2025-01-19"]
        )

    def test_the_history_is_only_read(self):
        self.h.candles("BTC", utc(2025, 1, 13, 23), 288)
        before = os.path.getmtime(self.h.path), os.path.getsize(self.h.path)
        self.build(("BTC",))
        self.assertEqual(
            (os.path.getmtime(self.h.path), os.path.getsize(self.h.path)), before
        )


if __name__ == "__main__":
    unittest.main()


class TheCounter(unittest.TestCase):
    """The server's background job: it counts at once, then again every cycle, and stops when told."""

    def test_it_counts_at_once_and_stops_when_told(self):
        h = History()
        fd, index = tempfile.mkstemp(suffix=".sqlite")
        os.close(fd)
        os.remove(index)
        try:
            h.candles("BTC", utc(2025, 1, 13, 23), 288)
            said = []
            c = R.Counter(h.path, index, ("BTC",), cycle=3600, log=said.append)
            c.start()
            for _ in range(100):
                if (
                    os.path.exists(index)
                    and R.count(index, "BTC", "2025-01-14")[0] == 288
                ):
                    break
                time.sleep(0.05)
            self.assertEqual(R.count(index, "BTC", "2025-01-14"), (288, 288))
            c.stop()
            c.join(5)
            self.assertFalse(c.is_alive())
            self.assertTrue(any("readable days" in m for m in said))
        finally:
            h.close()
            if os.path.exists(index):
                os.remove(index)


class PoolSpeed(unittest.TestCase):
    """A fresh review, 2026-11-21: the pool loaded every stored date and checked each one in Python, about 120 us a date, so
    a real deal took seconds. The budget, written before the fix: the pool of 10 markets of 4,000 days each, out of an index
    of 73 markets, under 150 ms."""

    def test_the_pool_of_ten_markets_out_of_seventy_three_is_fast(self):
        fd, index = tempfile.mkstemp(suffix=".sqlite")
        os.close(fd)
        os.remove(index)
        try:
            start = utc(2015, 1, 1, 12)
            dates = [R.date_of(start + i * 86400000) for i in range(4000)]
            coins = [f"C{i:02d}" for i in range(73)]
            for c in coins:
                R.write_days(
                    index, c, {d: 288 if i % 7 else 100 for i, d in enumerate(dates)}
                )
            t0 = time.perf_counter()
            got = R.pool(
                index,
                coins[:10],
                pct=80,
                before="2025-11-20",
                weekends=False,
                seen=set(dates[:500]),
            )
            ms = (time.perf_counter() - t0) * 1000
            self.assertLess(ms, 150, f"the pool took {ms:.0f} ms")
            one = got["C00"]
            self.assertTrue(one and all(d not in set(dates[:500]) for d in one))
            self.assertTrue(all(d < "2025-11-20" for d in one))
            import calendar as cal

            self.assertTrue(all(cal.weekday(*map(int, d.split("-"))) < 5 for d in one))
        finally:
            if os.path.exists(index):
                os.remove(index)
