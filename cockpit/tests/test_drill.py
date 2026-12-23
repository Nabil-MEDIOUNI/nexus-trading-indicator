"""The backbone drills (lab/drill.py): how an answer is graded. The key itself is tested in lab/tests/drill.test.js."""

import os
import sys
import unittest

import test_server  # noqa: F401  (never the trader's data)

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab"))  # fmt: skip
import drill as D  # noqa: E402


class Grade(unittest.TestCase):
    def ok(self, key, said, unit=1.0, room=0.02):
        return all(D.right(key, said, unit, room)[0].values())

    def test_a_price_may_be_off_by_the_room_and_a_word_by_nothing(self):
        key = {"dir": "up", "line": 100.0}
        self.assertTrue(self.ok(key, {"dir": "up", "line": 100.02}))
        self.assertFalse(self.ok(key, {"dir": "up", "line": 100.04}))
        self.assertTrue(self.ok(key, {"dir": "up", "line": 100.2}, room=D.EYE))
        self.assertFalse(self.ok(key, {"dir": "down", "line": 100.0}))
        self.assertFalse(self.ok(key, {"dir": "up"}))
        self.assertFalse(self.ok(key, {"dir": "up", "line": True}))

    def test_none_is_an_answer_and_a_missing_one_is_wrong(self):
        self.assertTrue(self.ok(None, None))
        self.assertFalse(self.ok(None, {"dir": "up"}))
        self.assertFalse(self.ok({"dir": "up", "high": 1.0, "low": 0.5}, None))
        key = {"demand": None, "supply": {"high": 2.0, "low": 1.0}}
        self.assertTrue(self.ok(key, {"demand": None, "supply": {"high": 2, "low": 1}}))
        self.assertFalse(self.ok(key, {"demand": {"high": 1, "low": 0}, "supply": {"high": 2, "low": 1}}))  # fmt: skip
        self.assertFalse(self.ok(key, {}))

    def test_how_far_a_price_is_off_is_kept_in_average_candles(self):
        self.assertEqual(D.right({"high": 10.0}, {"high": 11}, 2.0, 0.25)[1], {"high": 0.5})  # fmt: skip


if __name__ == "__main__":
    unittest.main()
