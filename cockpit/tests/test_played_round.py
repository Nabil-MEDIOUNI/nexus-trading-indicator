"""The played round of the training (lab/played.py): when it stops, what it refuses, how it judges."""

import os
import sys
import unittest

import test_server  # noqa: F401  the test data, never the trader's

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab")
)
import played  # noqa: E402

SAID = {"did": [], "up": 101.0, "down": 99.0, "internal": "up", "swing": "up", "last": "19 04:00"}  # fmt: skip


class Played(unittest.TestCase):
    def test_an_answer_that_did_not_read_the_newest_candle_is_refused(self):
        # 24 Dec 2026: the old levels were sent again, a break in the five new candles unread
        self.assertIsNone(played.unread(SAID, "19 04:00"))
        self.assertIn("newest candle", played.unread(SAID, "19 09:00"))
        self.assertIn("down", played.unread({k: v for k, v in SAID.items() if k != "down"}, "19 04:00"))  # fmt: skip

    def test_it_stops_at_a_wick_past_a_price_the_reader_named_and_never_later_than_six(
        self,
    ):
        c = lambda h, l: [0, 100, h, l, 100]  # noqa: E731, E741
        calm = c(100.5, 99.5)
        self.assertEqual(played.stop_at([calm, c(101.01, 99.5), calm], 101.0, 99.0), 2)
        self.assertEqual(played.stop_at([calm, c(101.0, 99.0), calm], 101.0, 99.0), 3)  # fmt: skip
        self.assertEqual(played.stop_at([calm] * 9, 101.0, None), 6)
        self.assertEqual(played.stop_at([c(105, 95)] * 9, None, None), 6)

    def test_a_missed_break_a_wrong_candle_and_a_wrong_way_are_each_wrong(self):
        want = {**SAID, "did": [["BOS up", 100.5, "19 03:00"]]}
        self.assertEqual(played.judge(want, want, 0.01), [])
        for did in ([], [["BOS up", 100.5, "19 04:00"]], [["CHoCH up", 100.5, "19 03:00"]], [["BOS up", 100.6, "19 03:00"]]):  # fmt: skip
            self.assertEqual(played.judge(want, {**want, "did": did}, 0.01), ["did"])
        self.assertEqual(played.judge({**SAID, "up": None}, SAID, 0.01), ["up"])
        self.assertEqual(played.judge(SAID, {**SAID, "up": None}, 0.01), ["up"])

    def test_what_was_missed_is_said_in_trading_words(self):
        want = {**SAID, "down": None, "did": [["BOS down", 99.0, "19 09:00"]]}
        self.assertEqual(played.misread(["did", "down"], SAID, want), "the BOS down at 99.00 and the low to break")  # fmt: skip

    def test_a_word_goes_to_the_side_no_level_of_nexus_runs_through(self):
        self.assertEqual(played.free_side(100, "up", [110], 0.02), "above")
        self.assertEqual(played.free_side(100, "up", [100.2], 0.02), "below")
        self.assertEqual(played.free_side(100, "down", [99.8], 0.02), "above")
        self.assertIsNone(played.free_side(100, "down", [99.8, 100.2], 0.02))
        self.assertEqual(played.free_side(100, "up", [100.0], 0.02), "above")


if __name__ == "__main__":
    unittest.main()
