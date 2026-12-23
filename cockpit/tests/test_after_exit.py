"""What price did after a trade ended (lab/after_exit.py): each name from candles whose answer is known beforehand, both sides."""

import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "lab"))
import after_exit as A  # noqa: E402

M = 60000


def rows(*prices):
    """One minute a price pair (low, high)."""
    return [(i * M, lo, hi, lo, hi) for i, (lo, hi) in enumerate(prices)]


class After(unittest.TestCase):
    def both(self, prices, kind, filled, end):
        """A long 100, stop 98, target 104, and the same upside down: both must say the same."""
        up = A.look(rows(*prices), 1, 100, 98, 104, kind, filled, end)
        down = A.look(rows(*[(200 - hi, 200 - lo) for lo, hi in prices]), -1, 100, 102, 96, kind, filled, end)  # fmt: skip
        self.assertEqual(up, down)
        return up

    def test_a_stop_passed_by_a_little_and_then_the_target(self):
        x = self.both([(100, 100), (99, 101), (98, 99), (97.6, 98), (98, 104)], "stop", 0, 3 * M)  # fmt: skip
        self.assertEqual(x["name"], "stop too near")
        self.assertAlmostEqual(x["beyond"], 0.2)
        self.assertEqual((x["best"], x["worst"]), (0.5, -0.5))
        self.assertEqual(x["reached"], 4 * M)

    def test_a_stop_passed_by_far_and_a_stop_that_was_right(self):
        far = [(100, 100), (99, 101), (98, 99), (95, 98), (98, 104)]
        self.assertEqual(self.both(far, "stop", 0, 3 * M)["name"], "right way, too early")  # fmt: skip
        self.assertEqual(self.both(far[:4], "stop", 0, 3 * M)["name"], "wrong way")

    def test_a_target_with_more_behind_it_until_price_is_back_at_the_entry(self):
        on = [(100, 100), (100, 103), (103, 104), (104, 107), (99, 104), (100, 120)]
        x = self.both(on, "target", 0, 3 * M)
        self.assertEqual((x["name"], x["further"], x["back"]), ("target early", 1.5, 4 * M))  # fmt: skip
        x = self.both([*on[:3], (99, 105)], "target", 0, 3 * M)
        self.assertEqual((x["name"], x["further"]), ("target right", 0))

    def test_an_order_price_never_came_back_to(self):
        x = self.both([(100.4, 102), (102, 104), (101, 104)], "gone", None, 2 * M)
        self.assertEqual((x["name"], round(x["missed"], 2)), ("entry too deep", 0.2))
        x = self.both([(101, 102), (102, 104), (101, 104)], "gone", None, 2 * M)
        self.assertEqual(x["name"], "never came back")
        x = self.both([(100.4, 102), (99, 102)], "off", None, M)
        self.assertEqual(x["name"], "not needed")

    def test_only_two_days_after_the_end_are_looked_at(self):
        late = [
            (0, 100, 100, 100, 100),
            (M, 98, 98, 98, 98),
            (2 * M, 98, 98, 98, 98),
            (2 * M + A.AFTER, 104, 104, 104, 104),
        ]
        self.assertEqual(A.look(late, 1, 100, 98, 104, "stop", 0, 2 * M)["name"], "wrong way")  # fmt: skip
        self.assertIsNone(A.look(late[:2], 1, 100, 98, 104, "stop", 0, 2 * M))

    def test_every_name_has_its_words(self):
        for name in A.WORDS:
            self.assertIn(name, A.say({"name": name, "hours": 48}))


if __name__ == "__main__":
    unittest.main()
