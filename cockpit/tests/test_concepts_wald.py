"""Tests for the Wald sequential test of the concepts program (research/autopsy/09_concepts/08_loop/wald.py, item s0.10).
Run with:  npm run test:server   (or python -m unittest discover -s cockpit/tests -p "test_concepts_wald.py")
Imports test_server first like every server test, so nothing here ever touches cockpit/data."""

import test_server  # noqa: F401  the convention of this folder, it points the server at a temporary journal

import importlib.util
import math
import os
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
WALD_PATH = os.path.join(
    HERE, "..", "research", "autopsy", "09_concepts", "08_loop", "wald.py"
)


def _load_wald():
    spec = importlib.util.spec_from_file_location("concepts_wald", WALD_PATH)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


wald = _load_wald()

P0 = 0.4
P1 = 0.6


def even_sequence(rate, n):
    """A deterministic sequence of n trades with wins spread evenly at the rate, True for a win."""
    return [math.floor((i + 1) * rate) > math.floor(i * rate) for i in range(n)]


class WaldBounds(unittest.TestCase):
    def test_bounds_and_weights(self):
        upper, lower = wald.bounds(0.05, 0.05)
        self.assertAlmostEqual(upper, math.log(0.95 / 0.05))
        self.assertAlmostEqual(lower, math.log(0.05 / 0.95))
        win, loss = wald.weights(P0, P1)
        self.assertAlmostEqual(win, math.log(1.5))
        self.assertAlmostEqual(loss, math.log(2.0 / 3.0))
        self.assertAlmostEqual(wald.break_even(1.5), 0.4)

    def test_ratio_is_wins_times_log_plus_losses_times_log(self):
        s = wald.sprt(19, 11, P0, P1)
        self.assertAlmostEqual(s["llr"], 19 * math.log(1.5) + 11 * math.log(2.0 / 3.0))
        self.assertEqual(s["n"], 30)


class WaldDecisions(unittest.TestCase):
    def test_pure_sixty_percent_passes(self):
        seq = even_sequence(0.60, 200)
        r = wald.walk_trades(seq, P0, P1)
        self.assertEqual(r["state"], "pass")
        self.assertIsNotNone(r["trade"])
        self.assertGreaterEqual(r["trade"], 30)
        self.assertLess(r["trade"], 120)

    def test_pure_forty_percent_fails(self):
        seq = even_sequence(0.40, 200)
        r = wald.walk_trades(seq, P0, P1)
        self.assertEqual(r["state"], "fail")
        self.assertIsNotNone(r["trade"])
        self.assertGreaterEqual(r["trade"], 30)

    def test_nothing_decided_before_thirty_trades(self):
        for wins in range(0, 30):
            self.assertEqual(wald.sprt(wins, 0, P0, P1)["state"], "continue", wins)
            self.assertEqual(wald.sprt(0, wins, P0, P1)["state"], "continue", wins)
        self.assertEqual(wald.sprt(29, 0, P0, P1)["state"], "continue")
        self.assertEqual(wald.sprt(0, 29, P0, P1)["state"], "continue")
        self.assertEqual(wald.sprt(30, 0, P0, P1)["state"], "pass")
        self.assertEqual(wald.sprt(0, 30, P0, P1)["state"], "fail")
        # Twenty nine straight wins then a loss: the first judged trade is the thirtieth.
        r = wald.walk_trades([True] * 29 + [False], P0, P1)
        self.assertEqual(r["trade"], 30)
        self.assertEqual(r["state"], "pass")

    def test_middle_record_continues(self):
        self.assertEqual(wald.sprt(15, 15, P0, P1)["state"], "continue")
        self.assertEqual(wald.sprt(18, 12, P0, P1)["state"], "continue")
        self.assertEqual(wald.sprt(19, 11, P0, P1)["state"], "pass")
        self.assertEqual(wald.sprt(11, 19, P0, P1)["state"], "fail")

    def test_walk_weeks_returns_first_decided_week(self):
        weeks = [(6, 4), (7, 3), (6, 4), (7, 3), (6, 4)]
        r = wald.walk_weeks(weeks, P0, P1)
        # Week 3 closes at 19 wins and 11 losses, 30 trades, ratio 3.244 over the pass bound of 2.944.
        self.assertEqual(r["week"], 3)
        self.assertEqual(r["state"], "pass")
        self.assertEqual((r["wins"], r["losses"]), (19, 11))
        undecided = wald.walk_weeks([(5, 5), (5, 5), (5, 5), (5, 5)], P0, P1)
        self.assertIsNone(undecided["week"])
        self.assertEqual(undecided["state"], "continue")
        self.assertEqual(undecided["weeks"], 4)


class WaldSampleSize(unittest.TestCase):
    def test_expected_sample_size_at_the_bar_is_under_120(self):
        formula, p_pass = wald.expected_trades(P1, P0, P1)
        self.assertLess(formula, 120)
        self.assertAlmostEqual(p_pass, 0.95)
        sim = wald.simulate(P1, P0, P1, runs=2000, seed=20261026)
        self.assertLess(sim["mean_n"], 120)
        self.assertEqual(sim["undecided"], 0)
        self.assertGreater(sim["passed"] / sim["runs"], 0.90)

    def test_error_rates_stay_under_the_thresholds(self):
        at_h0 = wald.simulate(P0, P0, P1, runs=2000, seed=20261026)
        at_h1 = wald.simulate(P1, P0, P1, runs=2000, seed=20261026)
        self.assertLessEqual(at_h0["passed"] / at_h0["runs"], 0.05)
        self.assertLessEqual(at_h1["failed"] / at_h1["runs"], 0.05)


class WaldNeighbours(unittest.TestCase):
    def test_neighbour_thresholds_decide_the_same_on_a_clear_65_percent(self):
        seq = even_sequence(0.65, 200)
        states = {}
        for a in (0.025, 0.05, 0.10):
            for b in (0.025, 0.05, 0.10):
                r = wald.walk_trades(seq, P0, P1, alpha=a, beta=b)
                states[(a, b)] = r["state"]
                self.assertLess(r["trade"], 120, (a, b))
        self.assertEqual(set(states.values()), {"pass"})
        losing = even_sequence(0.35, 200)
        for a in (0.025, 0.05, 0.10):
            self.assertEqual(
                wald.walk_trades(losing, P0, P1, alpha=a, beta=a)["state"], "fail", a
            )


class WaldGuards(unittest.TestCase):
    def test_bad_inputs_raise(self):
        with self.assertRaises(ValueError):
            wald.sprt(1, 1, 0.6, 0.4)
        with self.assertRaises(ValueError):
            wald.sprt(-1, 1, P0, P1)
        with self.assertRaises(ValueError):
            wald.weights(0.0, 0.5)


if __name__ == "__main__":
    unittest.main()
