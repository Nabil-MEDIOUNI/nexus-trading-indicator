"""The days of planned news (lab/news_count.py): the Berlin day of a trade, on both sides of midnight and of the dates' reach."""

import datetime
import os
import sys
import unittest

import test_server  # noqa: F401  (first, so nothing touches the trader's data)

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab"))  # fmt: skip
import news_count as n  # noqa: E402


def at(text):
    return datetime.datetime.fromisoformat(text).replace(tzinfo=n.BERLIN).timestamp() * 1000  # fmt: skip


class NewsDays(unittest.TestCase):
    def test_the_berlin_day_decides(self):
        # 10 June 2022: US inflation. Written here from the calendar, not read from the file
        self.assertTrue(n.ask(at("2022-06-10 00:00"))["news"])
        self.assertTrue(n.ask(at("2022-06-10 23:59"))["news"])
        self.assertFalse(n.ask(at("2022-06-11 00:00"))["news"])

    def test_the_day_before_the_jobs_report(self):
        # Friday 1 November 2019: the jobs report
        self.assertEqual(n.ask(at("2019-10-31 12:00")), {"news": False, "eve": True})
        self.assertEqual(n.ask(at("2019-11-01 12:00")), {"news": True, "eve": False})

    def test_outside_the_dates_nothing_is_said(self):
        self.assertIsNone(n.ask(at("2017-10-31 23:59")))
        self.assertIsNone(n.ask(at("2025-11-01 00:00")))

    def test_the_dates_are_plausible(self):
        for name, most in (("rates", 9), ("inflation", 13), ("jobs", 13)):
            days = n.DAYS[name]
            self.assertEqual(days, sorted(set(days)))
            for year in range(2018, 2025):
                count = sum(d.startswith(str(year)) for d in days)
                self.assertTrue(7 <= count <= most, f"{name} {year}: {count}")
            self.assertTrue(all(datetime.date.fromisoformat(d).weekday() < 5 for d in days), name)  # fmt: skip


if __name__ == "__main__":
    unittest.main()
