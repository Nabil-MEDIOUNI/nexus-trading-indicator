"""An answer of the training is read for its form before anything is shown (lab/train.py `unclear`)."""

import os
import sys
import tempfile
import unittest
from unittest import mock

import test_server  # noqa: F401  the trader's own data is never touched

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "lab"))
import train  # noqa: E402

WHOLE = {
    "break 1": "BOS down", "level 1": 99.15, "turn 1": "24 00:00", "shut 1": "27 00:00",
    "newest": "closed", "internal": "up", "swing": "down", "swing turn": "Low", "swing price": 84.09,
    "next up": 103.56, "next down": None,
}  # fmt: skip


class Answers(unittest.TestCase):
    def test_a_whole_answer_goes_through(self):
        self.assertEqual(train.unclear("structure", WHOLE), [])

    def test_a_break_without_its_way_is_sent_back(self):
        # 24 Dec 2026: "BOS" for "BOS down" on 15 breaks, all other parts right, and the round was lost
        out = train.unclear("structure", {**WHOLE, "break 1": "BOS"})
        self.assertEqual(len(out), 1)
        self.assertIn("break 1: BOS, it is one of BOS down", out[0])

    def test_a_part_left_out_is_sent_back(self):
        said = {k: v for k, v in WHOLE.items() if k != "swing"}
        self.assertEqual(train.unclear("structure", said), ["swing: not said"])
        self.assertTrue(train.unclear("structure", None))

    def test_candles_have_their_own_words(self):
        said = {"side": "up", "kind": "strength", "past": "inside", "word 1": "HH", "price 1": 101.5, "dash 1": "LL"}  # fmt: skip
        self.assertEqual(train.unclear("candles", said), [])
        self.assertEqual(len(train.unclear("candles", {**said, "word 1": "H"})), 1)

    def test_no_chart_is_dealt_before_the_plan_is_written(self):
        # 24 Dec 2026: 20 charts were read before anybody asked what they should show
        with tempfile.TemporaryDirectory() as root:
            with self.assertRaises(SystemExit) as e:
                train.planned("levels", root)
            self.assertIn("No plan for levels yet", str(e.exception))
            open(os.path.join(root, "levels.md"), "w").close()
            self.assertIsNone(train.planned("levels", root))
        self.assertIsNone(train.planned("structure"))
        with mock.patch.object(train, "planned", side_effect=SystemExit("asked")):
            with self.assertRaisesRegex(SystemExit, "asked"):
                train.deal("structure", 1)


if __name__ == "__main__":
    unittest.main()
