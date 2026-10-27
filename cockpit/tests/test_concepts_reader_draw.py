"""The moments of the chart reader (research/autopsy/09_concepts/03_reader/s32_draw.py, item s3.2 round 2).
The two prices 1.5R away from the touched level that the reader is given for the FVG question (rules.md 2026-10-27 04:25
point 3) are held to the reach of reading.js: L * 1.5 * rTyp / 100, beyond the level on the touch's side (above a high,
below a low) and back from it, none when the row has no rTyp.
Run with:  python -m unittest discover -s cockpit/tests -p "test_concepts_reader_draw.py"
Imports test_server first like every server test, so nothing here ever touches cockpit/data."""

import test_server  # noqa: F401  the convention of this folder, it points the server at a temporary journal

import importlib.util
import os
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(
    HERE, "..", "research", "autopsy", "09_concepts", "03_reader", "s32_draw.py"
)
spec = importlib.util.spec_from_file_location("reader_draw", PATH)
D = importlib.util.module_from_spec(spec)
spec.loader.exec_module(D)


class ReachPrices(unittest.TestCase):
    def test_a_high_runs_up_beyond_and_down_back(self):
        # 100 with a typical stop of 1 percent: 1.5R is 1.5 percent of the level
        self.assertEqual(
            D.reach_prices(100.0, 1, 1.0),
            {"beyond15R": 101.5, "back15R": 98.5, "r15Pct": 1.5},
        )

    def test_a_low_runs_down_beyond_and_up_back(self):
        # round 1's r03, XRP Asia low 0.33577 with rTyp 0.73395: 1.5R is 1.10 percent
        r = D.reach_prices(0.33577, -1, 0.73395)
        self.assertAlmostEqual(r["beyond15R"], 0.33577 * (1 - 1.5 * 0.73395 / 100), 6)
        self.assertAlmostEqual(r["back15R"], 0.33577 * (1 + 1.5 * 0.73395 / 100), 6)
        self.assertLess(r["beyond15R"], 0.33577)
        self.assertGreater(r["back15R"], 0.33577)
        self.assertEqual(r["r15Pct"], 1.1009)

    def test_six_significant_digits(self):
        r = D.reach_prices(108700.0, 1, 0.123456)
        self.assertEqual(r["beyond15R"], 108901.0)

    def test_no_typical_stop_no_price(self):
        none = {"beyond15R": None, "back15R": None, "r15Pct": None}
        self.assertEqual(D.reach_prices(100.0, 1, None), none)
        self.assertEqual(D.reach_prices(100.0, 1, float("nan")), none)


if __name__ == "__main__":
    unittest.main()
