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
        self.assertEqual(story.last_words([v], calm, "5m"), (12, "1 hour after the V the low still stands. The V held so far."))  # fmt: skip
        self.assertEqual(story.last_words([v], [*calm[:2], past], "5m"), (3, "Price went past the low again. The V did not hold."))  # fmt: skip
        self.assertEqual(story.last_words([v], [], "5m"), (0, ""))

    def lines(self, reads, cs):
        return [x[1] for _, k, x in story.beats("5m", reads, cs)[0] if k == "candle"]

    def test_the_question_is_answered(self):
        r = read((103, ["PDH"]), (99, ["Asia low"]))
        self.assertEqual(story.answer(r, [c(0, 102, 98.5, 101), c(1, 101, 97, 97.5)]), "PDH 103.00: not reached.\nAsia low 99.00: price ran on past it.")  # fmt: skip
        self.assertEqual(story.answer(r, [c(0, 103.5, 99, 101)]), "PDH 103.00: taken, and price came back.\nAsia low 99.00: touched to the tick.")  # fmt: skip

    def test_a_name_that_moved_has_its_price(self):
        reads = [read(None, (99.46, ["P4HL"])), read(did=[("P4HL", "past", 99.55)])]
        self.assertIn("P4HL (99.55)", self.lines(reads, [c(0, 100, 99, 99.4)])[0])

    def test_a_sweep_nobody_saw_is_told_first(self):
        got = self.lines([read(), {**read(), "undone": [["PDL", "swept", 99.0]]}], [c(0, 101, 98, 98.5)])  # fmt: skip
        self.assertEqual(got[0], "PDL had been swept before this chart began.")

    def test_a_lost_v_is_told_once(self):
        v = wick(0)
        out, _ = story.beats("5m", [read(), read(vees=[v]), read(vees=[{**v, "lost": True}])], [c(0, 102, 98.5, 101), c(1, 101, 97, 97.5)])  # fmt: skip
        self.assertEqual([k for i, k, _ in out if i == 1], ["lost"])

    def test_a_v_whose_level_broke_says_so(self):
        v = {**wick(0), "took": [("PDL", 99)]}
        out, _ = story.beats("5m", [read(), {**read(vees=[v]), "undone": [["PDL", "swept", 99]]}], [c(0, 102, 98.5, 98.8)])  # fmt: skip
        self.assertTrue(next(x for _, k, x in out if k == "wick").get("broke_later"))

    def test_the_end_counts_from_the_v(self):
        self.assertIn("100 minutes after the V", story.last_words([wick(0)], [c(n, 102, 99, 101) for n in range(9, 40)], "5m")[1])  # fmt: skip

    def test_the_end_speaks_of_the_newest_v(self):
        old, new = wick(0), {**wick(4), "point": wick(4)["point"] - 5}
        between = c(6, 102, new["point"] + 1, 101)  # past the old one, not the new one
        self.assertTrue(story.broken_v(old, between))
        self.assertIn("held so far", story.last_words([old, new], [between], "5m")[1])
        self.assertFalse(story.broken_v(new, c(1, 102, new["point"] - 1, 101)), "a candle of before it")  # fmt: skip

    def test_a_turn_knows_no_later_level(self):
        t = {**TURN, "swept": ["PDL"], "took": [["PDL", 97.0]], "first": None}
        reads, cs = [read(), read(turn=t), read(did=[("PDL", "past", 95.0)])], [c(0, 102, 98, 101.5), c(1, 96, 94, 94.5)]  # fmt: skip
        self.assertEqual(story.beats("5m", reads[:2], cs[:1])[0], [x for x in story.beats("5m", reads, cs)[0] if x[0] == 0])  # fmt: skip

    def test_a_late_sweep_counts_for_the_turn_after_it(self):
        t = {**TURN, "v": "no level", "swept": [], "dir": -1, "first": None}
        out, _ = story.beats("5m", [read(), {**read(did=[("PDL", "late", 99.5)]), "ago": [2]}, read(turn=t)], [c(i, 102, 99, 101) for i in range(2)])  # fmt: skip
        self.assertEqual([k for _, k, _ in out], ["candle", "turn"])

    def test_a_v_lost_is_not_kept_for_the_end(self):
        reads = [read(), read(vees=[{**wick(0), "lost": True}])]
        self.assertEqual(story.beats("5m", reads, [c(0, 102, 98.5, 101)])[1], [])

    def test_a_first_turn_that_turned_back_often_is_left_out(self):
        for again, kept in ((1, True), (2, False)):
            t = {**TURN, "first": {"t": 0, "again": again}}
            out, _ = story.beats("5m", [read(), read(turn=t)], [c(0, 102, 98, 101.5)])
            self.assertEqual(bool(next(x[0] for _, k, x in out if k == "turn")["first"]), kept)  # fmt: skip

    def test_each_word_that_is_no_v_has_its_reason(self):
        for word in ("failed", "no turn", "short", "U", "slow back", "slow in", "wide"):
            for side in ("over", "under"):
                line = story.no_v({"word": word, "side": side, "low": "1h"})
                self.assertTrue(line.startswith("A sweep, but no V: on 1H ") and len(line) < 96, line)  # fmt: skip


if __name__ == "__main__":
    unittest.main()
