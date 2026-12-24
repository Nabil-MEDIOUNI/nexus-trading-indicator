"""The planted edge (lab/plant_count.py): what is planted is what is found, and without one the bar is passed as rarely as chance says."""

import os
import random
import sys
import unittest

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab")
)
import plant_count  # noqa: E402


class PlantTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        rnd = random.Random(7)
        # three trades a day that win or lose together half of the time
        cls.rows = []
        for day in range(300):
            luck = rnd.random()
            for _ in range(3):
                won = (
                    luck if rnd.random() < 0.5 else rnd.random()
                ) < 0.3  # losers enough to take some out
                cls.rows.append({"t": day * 86400000, "R": 1.5 if won else -1.0, "random": 0.0})  # fmt: skip

    def test_the_edge_found_is_the_one_planted(self):
        for edge in (0, 0.1, 0.3):
            self.assertAlmostEqual(plant_count.seen(self.rows, edge, 2, 200)[1], edge, delta=0.02)  # fmt: skip

    def test_without_an_edge_the_bar_is_passed_as_chance_says(self):
        # the count prints one digit: 1.7 stands for 1.65
        passed = plant_count.seen(self.rows, 0, 1.7, 1000)[3]
        self.assertTrue(0.025 < passed < 0.08, f"{passed} of the draws, 0.05 expected")


if __name__ == "__main__":
    unittest.main()
