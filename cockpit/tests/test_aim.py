"""The aim in numbers (cockpit/tools/aim.py): both computations on cases worked out by hand, and agreeing with each other.
Run: python -m unittest discover -s cockpit/tests -p "test_aim.py"
"""

import test_server as base  # noqa: F401  (the shared server setup: never the real cockpit/data)

import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
import aim  # noqa: E402


class Aim(unittest.TestCase):
    def test_every_trade_won(self):
        # three wins a day at 2R: five wins pass an account, 3 x 365 / 5 = 219 passes a year
        self.assertAlmostEqual(aim.exact(1.0, 2.0)["passesPerYear"], 219.0, places=6)
        self.assertAlmostEqual(aim.simulated(1.0, 2.0, years=5)["passesPerYear"], 219.0)

    def test_every_trade_lost(self):
        # one loss a day stops the day, six losses fail an account: 365 / 6 fails a year
        e = aim.exact(0.0, 1.5)
        self.assertAlmostEqual(e["failsPerYear"], 365 / 6, places=6)
        self.assertEqual(e["passesPerYear"], 0.0)
        self.assertAlmostEqual(e["tradesPerDay"], 1.0)
        s = aim.simulated(0.0, 1.5, years=6)
        self.assertEqual(s["passed"], 0)
        self.assertEqual(s["failed"], 365)

    def test_the_two_agree(self):
        for p, r in ((0.6, 1.5), (0.55, 1.2), (0.7, 2.0)):
            a, b = aim.simulated(p, r, years=300), aim.exact(p, r)
            self.assertLess(
                abs(a["passesPerYear"] - b["passesPerYear"]),
                0.05 * b["passesPerYear"] + 0.3,
                (p, r, a, b),
            )


if __name__ == "__main__":
    unittest.main()
