"""A finished chart told as a story (lab/story.py): each line at its candle, nothing of later candles, an opening and an ending."""

import unittest

import test_server  # noqa: F401  its paths, never the trader's data
from test_played_taken import TURN, c, read, wick

import story  # noqa: E402  test_played_taken puts the lab on the path


class Story(unittest.TestCase):
    def test_a_short_name_is_said_whole_once(self):
        known = set()
        self.assertEqual(story.in_full("PDH swept. PDL not.", known), "Yesterday's high (PDH) swept. Yesterday's low (PDL) not.")  # fmt: skip
        self.assertEqual(story.in_full("PDH and the older P4HH (102.56) swept", known), "PDH and the older P4HH (102.56) swept")  # fmt: skip
        self.assertIn("under the last 4H low (P4HL) and", story.in_full("went under P4HL and closed back", known))  # fmt: skip

    def test_the_opening_asks_and_says_nothing_of_the_answer(self):
        self.assertIn("Stops rest behind PDH and Asia low.\nWill price take one", story.opening(read((103, ["PDH"]), (99, ["Asia low"]))))  # fmt: skip
        self.assertIn("take it", story.opening(read((103, ["PDH"]))))
        self.assertEqual(story.opening(read()), "")

    def test_nothing_is_told_before_its_candle(self):
        """The same beats up to a candle whether the later ones are known or not."""
        cs = [c(0, 102, 98.5, 101), c(1, 101, 100, 100.5), c(2, 100.5, 97, 97.5)]
        reads = [read(), read(did=[("PDL", "swept", 99)], vees=[wick(0)]), read(turn={**TURN, "first": None}), {**read(), "undone": [["PDL", "swept", 99]]}]  # fmt: skip
        whole, _ = story.beats("5m", reads, cs)
        for n in range(1, 4):
            part, _ = story.beats("5m", reads[: n + 1], cs[:n])
            self.assertEqual(part, [x for x in whole if x[0] < n])
        self.assertEqual([(i, k) for i, k, _ in whole], [(0, "candle"), (0, "wick"), (1, "turn"), (2, "lost"), (2, "candle")])  # fmt: skip

    def test_a_turn_without_a_sweep_is_told_only_after_one_that_could_mislead(self):
        t = {**TURN, "v": "no level", "swept": [], "dir": -1, "first": None}
        kinds = lambda reads: [k for _, k, _ in story.beats("5m", reads, [c(i, 102, 99, 101) for i in range(len(reads) - 1)])[0]]  # noqa: E731  # fmt: skip
        self.assertEqual(kinds([read(), read(turn=t)]), [])
        self.assertEqual(kinds([read(), read(did=[("PDL", "swept", 99.5)]), read(turn=t), read(turn=t)]), ["candle", "turn"])  # fmt: skip

    def test_the_last_line_lights_the_low_itself(self):
        """Seen on chart 30, 26 Dec 2026: the light stood on the price scale."""
        self.assertEqual(story.point_of(wick(1, candles=2)), {"on": "candle", "t": c(1, 0, 0, 0)[0], "part": "low"})  # fmt: skip

    def test_the_end_says_what_became_of_the_v(self):
        v = wick(0)
        calm, past = [c(n, 102, 99, 101) for n in range(1, 20)], c(3, 101, 98, 99)
        self.assertEqual(story.last_words([], calm, "5m"), (0, ""))
        self.assertEqual(story.last_words([v], calm, "5m"), (12, "1 hour later the low still stands. The V held so far."))  # fmt: skip
        self.assertEqual(story.last_words([v], [*calm[:2], past], "5m"), (3, "Price went past the low again. The V did not hold."))  # fmt: skip
        self.assertEqual(story.last_words([v], [], "5m"), (0, ""))


if __name__ == "__main__":
    unittest.main()
