"""The data check of the history (cockpit/tools/history_holes.py): candles, quiet minutes and holes per coin and year, on a
small history built here. Run: python -m unittest discover -s cockpit/tests -p "test_history_holes.py"
"""

import test_server as base  # noqa: F401  (the shared server setup: never the real cockpit/data)

import calendar
import os
import sqlite3
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
import history_holes  # noqa: E402

MIN = 60000
Y2025 = calendar.timegm((2025, 12, 31, 23, 50, 0)) * 1000  # ten minutes before 2026


def make_db(spans, minutes):
    path = os.path.join(tempfile.mkdtemp(prefix="nexus-holes-"), "h.sqlite")
    db = sqlite3.connect(path)
    db.execute(
        "CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL, n INTEGER)"
    )
    db.execute("CREATE TABLE span (pair TEXT, source TEXT, t0 INTEGER, t1 INTEGER)")
    for a, b in spans:
        db.execute(
            "INSERT INTO span VALUES ('BTC', 'archive', ?, ?)",
            (Y2025 + a * MIN, Y2025 + b * MIN),
        )
    for m in minutes:
        db.execute(
            "INSERT INTO m1 VALUES ('BTC', ?, 1, 1, 1, 1, 1, 1)", (Y2025 + m * MIN,)
        )
    db.commit()
    db.close()
    return path


class Holes(unittest.TestCase):
    def test_candles_quiet_minutes_and_holes_per_year(self):
        # covered: minutes 0 to 19 and 100 to 199 (two spans that overlap at 100 to 109), a hole from 20 to 99
        traded = (
            [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19]
            + list(range(100, 130))
            + list(range(195, 200))
        )
        path = make_db([[0, 20], [100, 110], [105, 200]], traded)
        rows = history_holes.measure(path, Y2025 + 200 * MIN)
        y25, y26 = rows
        self.assertEqual(
            (y25["year"], y25["minutes"], y25["candles"], y25["quiet"], y25["holes"]),
            (2025, 10, 10, 0, 0),
        )
        self.assertEqual((y26["year"], y26["minutes"], y26["holes"]), (2026, 190, 80))
        self.assertEqual(y26["candles"], len(traded) - 10)
        self.assertEqual(
            y26["quiet"], 110 - (len(traded) - 10)
        )  # 10 + 100 covered minutes in 2026
        self.assertEqual(y26["longestQuiet"], 65)  # minutes 130 to 194
        self.assertEqual(y26["quietRunsOfAnHour"], 1)

    def test_the_silences_of_each_coin_and_of_btc_and_eth_both(self):
        """rules.md 2026-10-31 22:00 point 5: the numbers of F1 and of the 3 minute rule in the file. Every coin covered from
        minute 0 to 200. BTC silent from 20 to 39 (20 minutes), 50 to 54 (ETH silent too: 5 minutes of both), 60 to 69 (ETH
        trading: none) and 80 to 81 (both, 2 minutes only: none). ETH silent from 50 to 54, 80 to 81 and 100 to 119 (its own 20
        minutes). ALGO silent from 48 to 56, through the 5 minutes of both."""
        path = os.path.join(tempfile.mkdtemp(prefix="nexus-holes-"), "h.sqlite")
        db = sqlite3.connect(path)
        db.execute(
            "CREATE TABLE m1 (pair TEXT, t INTEGER, o REAL, h REAL, l REAL, c REAL, v REAL, n INTEGER)"
        )
        db.execute("CREATE TABLE span (pair TEXT, source TEXT, t0 INTEGER, t1 INTEGER)")
        quiet = {
            "BTC": [(20, 39), (50, 54), (60, 69), (80, 81)],
            "ETH": [(50, 54), (80, 81), (100, 119)],
            "ALGO": [(48, 56)],
        }
        for coin, runs in quiet.items():
            db.execute(
                "INSERT INTO span VALUES (?, 'archive', ?, ?)",
                (coin, Y2025, Y2025 + 200 * MIN),
            )
            for m in range(200):
                if not any(a <= m <= b for a, b in runs):
                    db.execute(
                        "INSERT INTO m1 VALUES (?, ?, 1, 1, 1, 1, 1, 1)",
                        (coin, Y2025 + m * MIN),
                    )
        db.commit()
        db.close()
        rows = history_holes.measure(path, Y2025 + 200 * MIN)
        got = {
            r["coin"]: (
                r["silences15"],
                r["silences15Minutes"],
                r["bothSilent3to14"],
                r["bothSilent3to14Minutes"],
            )
            for r in rows
            if r["year"] == 2026
        }
        self.assertEqual(
            got, {"BTC": (1, 20, 1, 5), "ETH": (1, 20, 1, 5), "ALGO": (0, 0, 1, 5)}
        )

    def test_the_history_is_never_written(self):
        path = make_db([[0, 5]], [0, 1])
        before = os.path.getmtime(path)
        history_holes.measure(path, Y2025 + 5 * MIN)
        self.assertEqual(os.path.getmtime(path), before)
        with self.assertRaises(sqlite3.OperationalError):
            history_holes.open_ro(path).execute(
                "INSERT INTO span VALUES ('X', 'x', 0, 1)"
            )


if __name__ == "__main__":
    unittest.main()
