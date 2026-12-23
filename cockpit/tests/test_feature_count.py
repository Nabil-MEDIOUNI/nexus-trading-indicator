"""The count of the Nexus features (lab/feature_count.py): it finds a difference that is there, none that is not, and does not take
many trades of one day for many proofs."""

import os
import random
import sys
import unittest

import test_server  # noqa: F401  (never the trader's data)

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab"))  # fmt: skip
import feature_count as fc  # noqa: E402

DAY = 86400000


def rows(n, gain, seed=1, a_day=1):
    rnd, out = random.Random(seed), []
    for i in range(n):
        yes = rnd.random() < 0.5
        r = 1.0 if rnd.random() < 0.5 + (gain if yes else 0) else -1.0
        out += [{"t": i * DAY + k, "R": r, "facts": {"it": yes}} for k in range(a_day)]
    return out


class Count(unittest.TestCase):
    def test_a_real_difference_is_found_and_a_coin_is_not(self):
        self.assertGreater(fc.compare(rows(3000, 0.1), "it")[3], fc.SURE)
        far = [abs(fc.compare(rows(600, 0, seed), "it")[3]) > 2 for seed in range(200)]
        self.assertLess(sum(far), 22)  # about 5 in 100 by luck
        self.assertGreater(sum(far), 1)

    def test_ten_trades_of_one_day_prove_no_more_than_one(self):
        one, ten = (fc.compare(rows(600, 0.1, 3, k), "it") for k in (1, 10))
        self.assertAlmostEqual(one[3], ten[3], places=6)
        self.assertEqual(ten[1][True], 10 * one[1][True])

    def test_a_trade_still_open_counts_at_the_last_price(self):
        order = {"entry": 100, "stop": 98, "target": 110}
        self.assertEqual(fc.valued(fc.rc.OPEN, order, 1, 103), 1.5)
        short = {"entry": 100, "stop": 102, "target": 90}
        self.assertEqual(fc.valued(fc.rc.OPEN, short, -1, 103), -1.5)
        self.assertEqual(fc.valued(-1, order, 1, 103), -1)
        self.assertIsNone(fc.valued(None, order, 1, 103))

    def test_each_exit_keeps_the_entry_and_its_distance_on_both_sides(self):
        order = {"entry": 100, "stop": 97, "target": 106, "r": 2}
        turn = {"low": 98, "higherLow": 99}
        got = fc.exits(order, turn, 1)
        self.assertEqual(len(got), 15)
        self.assertAlmostEqual(got["low / 2R"]["stop"], 97.96)
        self.assertAlmostEqual(got["low / 2R"]["target"], 104.08)
        self.assertEqual(got["his place / 4H zone"]["target"], 106)
        down = fc.exits({k: 200 - v for k, v in order.items()}, {k: 200 - v for k, v in turn.items()}, -1)  # fmt: skip
        for name, x in got.items():
            for k in ("entry", "stop", "target"):
                self.assertAlmostEqual(200 - down[name][k], x[k])


if __name__ == "__main__":
    unittest.main()
