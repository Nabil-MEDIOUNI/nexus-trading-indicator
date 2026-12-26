"""The played round of the training (lab/played.py): when it stops, what it refuses, how it judges."""

import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from unittest import mock

import test_server  # noqa: F401  the test data, never the trader's

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab")
)
import played  # noqa: E402

SAID = {"did": [], "up": 101.0, "down": 99.0, "internal": "up", "swing": "up", "last": "19 04:00"}  # fmt: skip


class Played(unittest.TestCase):
    def test_an_answer_that_did_not_read_the_newest_candle_is_refused(self):
        # 24 Dec 2026: the old levels were sent again, a break in the five new candles unread
        self.assertIsNone(played.unread(SAID, "19 04:00"))
        self.assertIn("newest candle", played.unread(SAID, "19 09:00"))
        self.assertIn("down", played.unread({k: v for k, v in SAID.items() if k != "down"}, "19 04:00"))  # fmt: skip

    def test_it_stops_at_a_wick_past_a_price_the_reader_named_and_never_later_than_six(
        self,
    ):
        c = lambda h, l: [0, 100, h, l, 100]  # noqa: E731, E741
        calm = c(100.5, 99.5)
        self.assertEqual(played.stop_at([calm, c(101.01, 99.5), calm], 101.0, 99.0), 2)
        self.assertEqual(played.stop_at([calm, c(101.0, 99.0), calm], 101.0, 99.0), 3)  # fmt: skip
        self.assertEqual(played.stop_at([calm] * 9, 101.0, None), 6)
        self.assertEqual(played.stop_at([c(105, 95)] * 9, None, None), 6)

    def test_a_missed_break_a_wrong_candle_and_a_wrong_way_are_each_wrong(self):
        want = {**SAID, "did": [["BOS up", 100.5, "19 03:00"]]}
        self.assertEqual(played.judge(want, want, 0.01), [])
        for did in ([], [["BOS up", 100.5, "19 04:00"]], [["CHoCH up", 100.5, "19 03:00"]], [["BOS up", 100.6, "19 03:00"]]):  # fmt: skip
            self.assertEqual(played.judge(want, {**want, "did": did}, 0.01), ["did"])
        self.assertEqual(played.judge({**SAID, "up": None}, SAID, 0.01), ["up"])
        self.assertEqual(played.judge(SAID, {**SAID, "up": None}, 0.01), ["up"])

    def test_the_turn_before_the_newest_one_is_wrong_however_close_it_lies(self):
        # chart 55, 25 Dec 2026: 101.987 named, the newer low was 102.037, and a quarter of a candle was allowed
        want = {"did": [["CHoCH down", 102.037, "06 06:15"]], "up": 102.4941, "down": None, "internal": "down", "swing": "up"}  # fmt: skip
        room = played.T.DIGITS * 101.904
        self.assertEqual(played.judge(want, {**want, "did": [["CHoCH down", 101.987, "06 06:15"]]}, room), ["did"])  # fmt: skip
        self.assertEqual(
            played.judge(want, {**want, "up": 102.494}, room), []
        )  # the last digit is not shown

    def test_what_was_missed_is_said_in_trading_words(self):
        want = {**SAID, "down": None, "did": [["BOS down", 99.0, "19 09:00"]]}
        self.assertEqual(played.misread(["did", "down"], SAID, want), "the BOS down at 99.00 and the low to break")  # fmt: skip

    def test_a_word_goes_to_the_side_no_level_of_nexus_runs_through(self):
        self.assertEqual(played.free_side(100, "up", [110], 0.02), "above")
        self.assertEqual(played.free_side(100, "up", [100.2], 0.02), "below")
        self.assertEqual(played.free_side(100, "down", [99.8], 0.02), "above")
        self.assertIsNone(played.free_side(100, "down", [99.8, 100.2], 0.02))
        self.assertEqual(played.free_side(100, "up", [100.0], 0.02), "above")

    def test_a_break_nexus_no_longer_draws_is_shown_at_its_own_close(self):
        # 24 Dec 2026: three breaks in six candles. Nexus keeps two, so the play broke off at the first
        hour = 3600000
        cs = [[n * hour, 100, 101, 99, 100] for n in range(3)]
        did = [[w, 100.0, played.stamp(c[0])] for w, c in zip(["CHoCH down", "BOS down", "CHoCH up"], cs, strict=True)]  # fmt: skip
        seen, sent = [], []
        light = lambda w, spots, line: seen.append(w["moment"]) or [{"word": "x"}]  # noqa: E731
        with mock.patch.multiple(played.P, save_skill=mock.DEFAULT, send_to=lambda i, t, tf: sent.append(t)), mock.patch.object(played.T, "seen", light), mock.patch.object(played.G, "shown"), mock.patch.object(played.T, "move"):  # fmt: skip
            played.tell({"id": "x", "moment": 3 * hour}, {"tf": "1h"}, {}, {}, cs, did, "")  # fmt: skip
        self.assertEqual(seen, [hour, 3 * hour, 3 * hour])
        self.assertEqual(sent, [hour, 3 * hour])

    def test_a_break_of_a_month_ago_at_the_same_day_and_hour_is_not_a_new_one(self):
        # the critic, 24 Dec 2026: the daily shows 40 days, so "05 00:00" stood there twice
        feb, mar = 1012867200000, 1015286400000  # 5 February and 5 March 2002
        self.assertEqual(played.stamp(feb), played.stamp(mar))
        read = {"break 1": "BOS up", "level 1": 100.0, "shut 1": "05 00:00", "time 1": feb}  # fmt: skip
        self.assertEqual(played.fresh([read], [[mar, 1, 1, 1, 1]]), [])
        self.assertEqual(played.fresh([read], [[feb, 1, 1, 1, 1]]), [["BOS up", 100.0, "05 00:00"]])  # fmt: skip

    def test_a_candle_that_opened_past_the_level_is_never_called_a_wick(self):
        # 24 Dec 2026, chart 21: after a gap it opened at its high, over the level, and closed back. It had no wick to light
        on, words = played.no_break([0, 99.38, 99.38, 99.28, 99.31], 99.36, "up", "upper wick")  # fmt: skip
        self.assertEqual((on, words), ({}, "It opened over 99.36 and closed back. No break."))  # fmt: skip
        on, words = played.no_break([0, 99.30, 99.38, 99.28, 99.31], 99.36, "up", "upper wick")  # fmt: skip
        self.assertEqual(on, {"part": "upper wick"})
        on, words = played.no_break([0, 98.90, 99.10, 98.90, 99.05], 99.00, "down", "lower wick")  # fmt: skip
        self.assertEqual((on, words), ({}, "It opened under 99.00 and closed back. No break."))  # fmt: skip

    def test_a_break_too_rare_on_one_timeframe_is_never_hidden_by_the_others(self):
        # the critic, 25 Dec 2026: 17 BOS up in play, and only one of them on the 5m
        did = [["BOS up", 1.0, "x"]]
        got = [{"tf": tf, "stops": [{"truth": {"did": did}}] * (1 if tf == "5m" else played.EACH)} for tf in played.TFS]  # fmt: skip
        self.assertEqual({k for k in played.rare(got) if k[1] == "BOS up"}, {("5m", "BOS up")})  # fmt: skip

    def test_nobody_answers_the_same_stop_twice(self):
        # the critic, 24 Dec 2026: the verdict was printed, the page broke off, and a second answer was kept as right
        hour, kept = 3600000, {}
        kept["r"] = {"id": "x", "tf": "1h", "moment": 5 * hour, "stops": []}
        cs = [[n * hour, 100, 101, 99, 100] for n in range(5)]
        read = {"next up": 101.0, "next down": 99.0, "internal": "up", "swing": "up"}
        wrong = {**SAID, "up": 105.0, "last": played.stamp(cs[-1][0])}
        store = lambda name, new=None: kept.update(r=json.loads(json.dumps(new))) if new is not None else json.loads(json.dumps(kept["r"]))  # fmt: skip  # noqa: E731
        with tempfile.TemporaryDirectory() as d, mock.patch.object(played.T, "kept", store), mock.patch.object(played, "rows", lambda *a: cs if len(a) == 4 and a[3] == 5 * hour else [[5 * hour, 100, 100.5, 99.5, 100]]), \
                mock.patch.object(played, "readings", lambda d, tf, m: [[read] * len(m)] * 2), mock.patch.object(played.T, "average", lambda *a: 1.0), mock.patch.object(played.B, "one"), mock.patch.object(played.B, "start", return_value=0), \
                mock.patch.object(played, "seen_lines", return_value=[]), mock.patch.object(played, "tell", side_effect=SystemExit("the page did not answer")):  # fmt: skip
            f = os.path.join(d, "a.json")
            for said in (wrong, {**wrong, "up": 101.0}):
                with open(f, "w", encoding="utf-8") as out:
                    json.dump(said, out)
                with self.assertRaises(SystemExit), contextlib.redirect_stdout(io.StringIO()):  # fmt: skip
                    played.say(f)
        self.assertEqual([x["said"]["up"] for x in kept["r"]["stops"]], [105.0])
        self.assertEqual(kept["r"]["stops"][0]["eye_wrong"], ["up"])


if __name__ == "__main__":
    unittest.main()
