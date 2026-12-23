"""The 4H break's count (lab/four_count.py): which weeks give entries, and what one account can take."""

import os
import sys
import unittest

import test_server  # noqa: F401  (never the trader's data)

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab"))  # fmt: skip
import four_count as F  # noqa: E402


class Count(unittest.TestCase):
    def test_a_week_without_another_after_it_gives_no_entry(self):
        weeks = ["2020-01-06", "2020-01-13", "2020-01-27", "2020-02-10", "2020-02-17"]
        self.assertEqual(F.followed(weeks), ["2020-01-06", "2020-02-10"])

    def test_one_account_holds_one_trade_at_a_time(self):
        rows = [{"t": 5, "end": 9}, {"t": 1, "end": 5}, {"t": 2, "end": 3}, {"t": 8, "end": 10}]  # fmt: skip
        self.assertEqual([x["t"] for x in F.one_at_a_time(rows)], [1, 5])


if __name__ == "__main__":
    unittest.main()
