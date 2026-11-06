"""The funnel of idea 2 (research/ideas/idea-02/funnel.py, docs/ideas/idea-02/rules.md 2026-11-06 15:18 and 15:26): the
nearest level of a kind on a side, a branch's trade from its own cases (the stop past the nearest level that 8 of 10
pullbacks did not cross, the target the farthest level 6 of 10 moves reached). The server is imported through test_server
first, so nothing touches cockpit/data."""

import importlib.util
import os
import sys
import unittest

import test_server  # noqa: F401  (the test journal, before anything of the server)

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location(
    "idea02_funnel",
    os.path.join(HERE, "..", "research", "ideas", "idea-02", "funnel.py"),
)
FU = importlib.util.module_from_spec(_spec)
sys.modules["idea02_funnel"] = FU
_spec.loader.exec_module(FU)


def case(pull, end, paid="continuation"):
    """A high event at 100, Asia range 10: levels inside at 97 (fvg15m) and 94 (sr1h), beyond at 112 (pd) and 125 (pw)."""
    levels = [
        ["fvg15m", 97.0, -0.3],
        ["sr1h", 94.0, -0.6],
        ["pd", 112.0, 1.2],
        ["pw", 125.0, 2.5],
    ]
    return {
        "side": "high",
        "level": 100.0,
        "A": 10.0,
        "day": "2023-01-01",
        "levels": levels,
        "after": {
            "paid": paid,
            "pullback": {"depth": (100 - pull) / 10, "price": pull, "heldBy": None},
            "move": {"price": end},
        },
    }


class Funnel(unittest.TestCase):
    def test_the_nearest_level_of_a_kind_on_a_side(self):
        c = case(99, 113)
        self.assertEqual(FU.nearest(c, "fvg15m", -1, 100), 97.0)
        self.assertIsNone(FU.nearest(c, "fvg15m", 1, 100))
        self.assertEqual(FU.nearest(c, "pd", 1, 100), 112.0)

    def test_the_branch_trade_from_its_cases(self):
        # 9 of 10 pullbacks stay above 97, every move reaches 112, 5 of 10 reach 125
        cases = [case(99.5, 126 if i < 5 else 113) for i in range(9)] + [case(96, 113)]
        tr = FU.build_trade(cases)
        self.assertEqual(tr["side"], "continuation")
        self.assertEqual(
            tr["entry"], "market at the touch"
        )  # the median pullback is under 0.1 range
        self.assertEqual(
            tr["stop"][0], "fvg15m"
        )  # the nearest kind 8 of 10 did not cross
        self.assertEqual(tr["target"][0], "pd")  # 125 is reached by only 5 of 10
        ords = FU.orders(cases, tr)
        o = ords[0]
        self.assertEqual(o["stop"], 97.0 - 0.5)  # past the FVG by 0.05 range
        self.assertAlmostEqual(o["R"], 12 / 3.5)

    def test_the_readings_against_the_side(self):
        self.assertEqual(FU.rel(1, 1), "with")
        self.assertEqual(FU.rel(-1, 1), "against")
        self.assertEqual(FU.rel(0, -1), "flat")
        self.assertEqual(FU.band(0.3, [0.25, 0.5, 1], ["a", "b", "c", "d"]), "b")


if __name__ == "__main__":
    unittest.main()
