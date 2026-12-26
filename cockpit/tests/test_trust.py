"""Trust as numbers: what a row of right answers proves, and when the list of situations is full (lab/trust.py)."""

import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab"))  # fmt: skip
import trust


def chart(tf, *happened, **more):
    return {"tf": tf, "stops": [{"happened": list(happened)}], "eye": True, "script": True, "chart": True, **more}  # fmt: skip


class Trust(unittest.TestCase):
    def test_a_row_of_right_answers_proves_less_than_it_looks(self):
        # the exact bound for no miss: the 1/n th power of 0.05
        for n in (20, 59, 299):
            self.assertAlmostEqual(trust.least(n, n), 0.05 ** (1 / n), 6)
        self.assertAlmostEqual(trust.least(19, 20), 0.784, 3)
        self.assertEqual(trust.least(0, 5), 0.0)

    def test_a_known_situation_is_new_on_another_timeframe(self):
        rows = [chart("5m", "sweep"), chart("5m", "sweep"), chart("1h", "sweep"), chart("1h")]  # fmt: skip
        self.assertEqual(trust.news(rows), [["sweep, 5m"], [], ["sweep, 1h"], []])
        self.assertIn("2 seen", trust.sheet(rows)[-1])
        self.assertIn(" 1 of 20 charts in a row", trust.sheet(rows)[-1])

    def test_the_sheet_counts_the_exam_alone(self):
        rows = [chart("5m", eye=False), chart("5m", eye=False), chart("5m", fault=["a word"]), chart("5m")]  # fmt: skip
        got = trust.sheet(rows, 2)
        self.assertTrue(got[0].startswith("Claude's eye: 2 of 3 "))
        self.assertTrue(got[1].startswith("The scripts alone: 3 of 3 "))
        self.assertTrue(got[2].startswith("The drawing: 2 of 3 "))
        self.assertEqual(trust.sheet(rows, 9), ["No chart of the exam is finished yet."])  # fmt: skip


if __name__ == "__main__":
    unittest.main()
