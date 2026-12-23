"""The count's own zero (lab/null_walk.py): the walk has no direction, its candles are its minutes, and a peek would show."""

import os
import sys
import unittest

import test_server  # noqa: F401  (never the trader's data)

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab"))  # fmt: skip
import null_walk as nw  # noqa: E402


class Walk(unittest.TestCase):
    def test_the_candles_are_the_minutes(self):
        rows = nw.walk(3, 3)
        self.assertEqual(len(rows), 3 * 1440)
        four = nw.fold(rows, nw.FOLDS["4h"])
        self.assertEqual(len(four), 18)
        part = rows[240:480]
        self.assertEqual(four[1], [part[0][0], part[0][1], max(r[2] for r in part), min(r[3] for r in part), part[-1][4]])  # fmt: skip

    def test_no_side_wins_and_a_peek_does(self):
        moves = []
        for seed in range(6):
            c = [b[4] for b in nw.fold(nw.walk(seed, 60), nw.FOLDS["1h"])]
            moves.append([(b - a) / abs(b - a) for a, b in zip(c, c[1:]) if a != b])
        n, mean, error = nw.zero(moves)
        self.assertLess(abs(mean), 4 * error)
        peek = [[abs(x) for x in w] for w in moves]
        self.assertGreater(nw.zero(peek)[1], 0.99)

    def test_one_walk_plays_its_orders_to_an_end(self):
        got = nw.one(2, {"rule": "four", "entry": "now", "n": 1}, [1.0])
        self.assertGreater(len(got), 50)
        self.assertTrue(all(-1.2 <= r <= 1.0001 for _, r in got), min(got))


if __name__ == "__main__":
    unittest.main()
