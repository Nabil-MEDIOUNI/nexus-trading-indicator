"""The played round of liquidity and the V (lab/taken.py): every part of an answer is judged, and what happened live is counted from the judge."""

import calendar
import os
import sys
import tempfile
import unittest
from unittest import mock

import test_server  # noqa: F401  its paths, never the trader's data

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab"))  # fmt: skip
import levels  # noqa: E402
import played  # noqa: E402
import swings  # noqa: E402
import taken  # noqa: E402

T0, STEP = 1786860000000, 300000


def c(n, h, l, x):  # noqa: E741
    return [T0 + n * STEP, x, h, l, x]


def read(over=None, under=None, did=(), open_=(), turn=None, vees=()):
    near = lambda x: {"p": x[0], "names": x[1]} if x else None  # noqa: E731
    return {"over": near(over), "under": near(under), "rest": [], "did": [list(x) for x in did], "open": [list(x) for x in open_], "turn": turn, "vees": list(vees)}  # fmt: skip


def wick(n, word="V", side="under", candles=1, **more):
    """A level taken and closed back by candle n of the 5m chart, read on 1m."""
    back = T0 + (n + 1) * STEP
    turned = {} if word in taken.OPEN else {"kind": "choch", "line": 100.5, "broke": back - 60000, "start": back - 240000, "height": 100.6, "done": back - 60000, "in": 2, "out": 1}  # fmt: skip
    return {"side": side, "low": "1m", "step": STEP, "from": back - candles * STEP, "back": back, "levels": ["PDL"], "point": 98.5, "at": back - 120000, "word": word, **turned, **more}  # fmt: skip


TURN = {"dir": 1, "level": 101.0, "point": 98.0, "at": T0 - STEP, "swept": ["Asia low", "PDL"], "v": "yes", "word": "V"}  # fmt: skip


class Judging(unittest.TestCase):
    CS = [c(0, 100, 98, 99.5), c(1, 102, 99, 101.5)]
    READS = [
        read((103, ["PDH"]), (99, ["PDL", "Asia low"])),
        read(
            (103, ["PDH"]),
            None,
            [("PDL", "swept", 99), ("Asia low", "swept", 99)],
            vees=[wick(0, "waiting")],
        ),
        read(
            (103, ["PDH"]),
            None,
            [("EQL", "late", 99.2)],
            [("P4HL", 98.5)],
            TURN,
            [wick(0)],
        ),
    ]

    def setUp(self):
        self.truth = taken.want(self.READS, self.CS)

    def test_the_whole_answer_is_the_stop_and_each_candle_since(self):
        a, b = (taken.R.stamp(x[0]) for x in self.CS)
        self.assertEqual(self.truth["over"], [103, ["PDH"]])
        self.assertIsNone(self.truth["under"])
        self.assertEqual(self.truth["did"], [[a, "PDL", "swept"], [a, "Asia low", "swept"], [b, "EQL", "late"]])  # fmt: skip
        self.assertEqual(self.truth["turns"], [[b, "up", 101.0, 98.0, ["Asia low", "PDL"]]])  # fmt: skip
        self.assertEqual(
            self.truth["vees"], [[a, "under", "V", 100.5]]
        )  # the newest word of the wick

    def test_a_right_answer_in_any_order_and_any_capitals(self):
        t = self.truth
        said = {**t, "did": [[x[0], x[1].upper(), x[2]] for x in reversed(t["did"])], "turns": [[*t["turns"][0][:4], ["pdl", "asia low"]]]}  # fmt: skip
        self.assertEqual(taken.judge(t, said, 0), [])

    def test_each_part_said_wrong_is_found_and_nothing_else(self):
        t, turn = self.truth, self.truth["turns"][0]
        wrong = [
            ("over", None),
            ("over", [103.1, ["PDH"]]),
            ("over", [103, ["PDH", "EQH"]]),
            ("under", [97, ["PDL"]]),
            ("did", t["did"][:2]),
            ("did", [[t["did"][0][0], "PDL", "touched"], *t["did"][1:]]),
            ("did", [[t["did"][2][0], "PDL", "swept"], *t["did"][1:]]),
            ("did", [*t["did"], t["did"][0]]),
            ("open", []),
            ("open", [["P4HL", 98.6]]),
            ("open", [["PDL", 98.5]]),
            ("turns", []),
            ("turns", [[t["did"][0][0], *turn[1:]]]),
            ("turns", [[turn[0], "down", *turn[2:]]]),
            ("turns", [[*turn[:2], 101.1, *turn[3:]]]),
            ("turns", [[*turn[:3], 98.1, *turn[4:]]]),
            ("turns", [[*turn[:4], ["PDL"]]]),
            ("vees", []),
            ("vees", [[*t["vees"][0][:2], "no V", 100.5]]),
            ("vees", [[*t["vees"][0][:3], 100.6]]),
            ("vees", [[*t["vees"][0][:3], None]]),
            ("vees", [[t["vees"][0][0], "over", *t["vees"][0][2:]]]),
            ("vees", [[t["did"][2][0], *t["vees"][0][1:]]]),
        ]
        for k, x in wrong:
            self.assertEqual(taken.judge(t, {**t, k: x}, 1e-6), [k], x)


class Counting(unittest.TestCase):
    def test_what_happened_is_told_a_side_and_a_kind(self):
        got = taken.happened(taken.spend([dict(x) for x in Judging.READS]), Judging.CS)
        for k in ("swept under", "a day's level taken", "a session's level taken", "late under", "a wick, a V up", "a CHoCH after a level swept", "nothing stands under"):  # fmt: skip
            self.assertIn(k, got)
        self.assertNotIn("EQL taken", got)  # it was taken before, now it only came back
        self.assertNotIn(
            "one candle at two prices of a side", got
        )  # two names, one price

    def test_two_prices_of_a_side_in_one_candle(self):
        reads = [
            read(),
            read(None, None, [("EQH", "swept", 101), ("PDH", "swept", 100)]),
        ]
        got = taken.happened(taken.spend(reads), [c(0, 102, 98, 99)])
        self.assertIn("one candle at two prices of a side", got)
        self.assertIn("EQH taken", got)

    def test_a_used_level_met_again_is_counted_as_no_news(self):
        reads = taken.spend([read(), read(None, None, [("PDH", "swept", 100)]), read()])
        again = taken.happened(reads, [c(0, 101, 98, 99), c(1, 101, 98, 99)])
        self.assertEqual(again.count("a used level met again, no news"), 1)
        under = taken.happened(reads, [c(0, 101, 98, 99), c(1, 100, 98, 99)])  # only to the price  # fmt: skip
        self.assertNotIn("a used level met again, no news", under)
        beyond = taken.happened(reads, [c(0, 101, 98, 99), c(1, 103, 101, 102)])  # price trades over it, it is no meeting  # fmt: skip
        self.assertNotIn("a used level met again, no news", beyond)

    def test_no_kind_is_asked_of_a_timeframe_that_does_not_draw_it(self):
        self.assertFalse(taken.can("a session's level taken", "1h"))
        self.assertFalse(taken.can("a 4H level taken", "4h"))
        self.assertFalse(taken.can("a week's level taken", "4h"))
        self.assertTrue(taken.can("a day's level taken", "4h"))
        self.assertTrue(taken.can("a week's level taken", "1d"))

    def test_a_wick_is_counted_once_by_its_newest_word(self):
        end = lambda *l: taken.happened(taken.spend([read(vees=l[0]), *(read(vees=x) for x in l[1:])]), [c(n, 100, 99, 99.5) for n in range(len(l) - 1)])  # noqa: E731, E741  # fmt: skip
        self.assertEqual([x for x in end([], [wick(0, "waiting")], [wick(0, "no turn")]) if "wick" in x], ["a wick, none came or failed", "the wick: no turn"])  # fmt: skip
        self.assertIn("a wick, a V down", end([wick(-1, "waiting", "over")], [wick(-1, "V", "over")]))  # it waited over the stop  # fmt: skip
        self.assertIn("a V that did not hold", end([wick(-1)], [wick(-1, lost=T0 + STEP)]))  # fmt: skip
        self.assertFalse([x for x in end([wick(-1, "waiting")], [wick(0, candles=2)]) if "turn" in x])  # taken in by the next  # fmt: skip
        self.assertFalse([x for x in end([wick(-1)], [wick(-1)]) if "wick" in x])  # told at the stop before  # fmt: skip
        two = end([], [wick(0, "slow back", candles=2)])
        self.assertIn("a wick, no V", two)
        self.assertIn("a wick of two candles", two)

    def test_the_chart_ends_after_a_wick_that_turned(self):
        turned = [read(), read(vees=[wick(0)])]
        self.assertFalse(taken.over_now(2, turned))
        self.assertTrue(taken.over_now(3, turned))
        self.assertFalse(taken.over_now(3, [read(), read(vees=[wick(0, "waiting")])]))
        self.assertFalse(
            taken.over_now(3, [read(vees=[wick(0)]), read(vees=[wick(0)])])
        )
        self.assertTrue(taken.over_now(taken.LONG + 1, [read(), read()]))


class Telling(unittest.TestCase):
    def test_a_v_that_took_a_level_is_told_though_a_small_turn_came_after_it(self):
        small, down = {**TURN, "v": "no level", "swept": []}, {**TURN, "dir": -1}
        self.assertEqual(
            taken.told_turns([("a", down), ("b", small)]), [("a", down), ("b", small)]
        )
        self.assertEqual(taken.told_turns([("a", small), ("b", small)]), [("b", small)])
        self.assertEqual(taken.told_turns([]), [])

    def test_the_wick_is_told_by_its_shape(self):
        up, down = taken.wick_words(wick(0)), taken.wick_words(wick(0, side="over"))
        self.assertEqual(up, "Under PDL, on 1m: a V.\nDown in 2 minutes, back up in 1 minute, with the CHoCH up.")  # fmt: skip
        self.assertIn(
            "Over PDL, on 1m: an upside down V.\nUp in 2 minutes, back down in 1 minute",
            down,
        )
        self.assertIn("no V", taken.wick_words(wick(0, "slow back")))
        for word in taken.OPEN:
            self.assertIn("turn", taken.wick_words(wick(0, word)))
        self.assertIn("did not hold", taken.wick_words(wick(0, lost=T0 + 2 * STEP)))
        self.assertEqual(taken.lasted(9, "15m"), "2 hours and 15 minutes")
        self.assertEqual([taken.lasted(n, "1h") for n in (1, 24, 48, 176)], ["1 hour", "24 hours", "2 days", "7 days"])  # fmt: skip
        # as the buttons over the chart say them (25 Dec 2026, chart 8: "The 1h CHoCH")
        self.assertEqual([taken.tf_name(x) for x in ("1m", "5m", "15m", "1h", "4h", "1d")], ["1m", "5m", "15m", "1H", "4H", "daily"])  # fmt: skip
        self.assertEqual(taken.lasted(3, "1h"), "3 hours")

    def test_a_break_the_chart_no_longer_draws_is_never_named(self):
        for word in ("V", "slow back", "slow in", "wide", "U", "short"):
            for side in ("over", "under"):
                said = taken.wick_words(wick(0, word, side), False)
                self.assertNotRegex(said, "CHoCH|BOS")

    def test_the_very_next_candle_is_one_candle_later(self):
        """25 Dec 2026, chart 7: the next candle closed back, and the words said "a few candles later"."""
        back = c(0, 102, 99, 100)

        def say(ago):
            return taken.one_candle(back, [], [["PDH", "late", 101]], ago, "15m")[1]

        self.assertEqual(say([1]), "Swept: price is back under PDH, one candle later.")
        self.assertEqual(
            say([3]), "Swept late: price is back under PDH, 3 candles later."
        )
        # 26 Dec 2026, chart 16: 38 candles were called a few
        # and hours past a level are no sweep at all (the critic, 26 Dec 2026)
        self.assertEqual(say([38]), "Back under PDH. Price had stood over it for 9 hours and 30 minutes.")  # fmt: skip
        self.assertTrue(say([4]).startswith("Swept late"))
        self.assertEqual(say([5]), "Back under PDH. Price had stood over it for 75 minutes.")  # fmt: skip
        self.assertEqual(say([3, 38]), "Swept late: price is back under PDH.")

    def test_how_late_comes_from_the_reader_for_its_own_side(self):
        said = []
        r = {**read(did=[("PDL", "late", 99), ("PDH", "late", 101), ("EQH", "late", 101)]), "ago": [1, 4, 4]}  # fmt: skip
        with mock.patch.object(taken.T, "move", lambda *a: None), mock.patch.object(taken.T, "seen", lambda w, on, line: said.append(line) or [{}]):  # fmt: skip
            taken.tell({}, "5m", [read(), r], [c(0, 102, 98, 100)], "")
        self.assertEqual(said, ["Swept late: price is back under PDH and EQH, 4 candles later.", "Swept: price is back over PDL, one candle later."])  # fmt: skip

    def told(self, reads, cs, before=()):
        said, brk = [], {"word": "CHoCH", "dir": "up", "price": 101.0}
        with (
            mock.patch.object(
                taken.T, "seen", lambda w, on, line: said.append(line) or [brk]
            ),  # fmt: skip
            mock.patch.object(taken.G, "tell", lambda w, line: said.append(line)),
            mock.patch.object(taken.T, "move", lambda *a: None),
            mock.patch.object(taken, "READ", 0),
        ):
            taken.tell(
                {"id": "x", "moment": T0 + 9 * STEP}, "15m", reads, cs, "", before
            )
        return said

    def test_a_candle_that_did_two_things_is_told_with_both(self):
        """26 Dec 2026, chart 15: "PDH swept, closed back", while the same candle had closed over P4HH."""
        one = self.told([read(), read(did=[("London low", "swept", 100.526), ("P4HL", "past", 100.66)])], [c(0, 100.9, 100.51, 100.587)])  # fmt: skip
        self.assertEqual(one, ["Swept: this candle went under London low and closed back.", "This candle closed under P4HL. Past it, not back yet."])  # fmt: skip
        two = self.told([read(), {**read(did=[("P4HL", "swept", 99), ("London low", "late", 100), ("PDL", "late", 100.2)]), "ago": [1, 9]}], [c(0, 101, 98, 100.5)])  # fmt: skip
        self.assertEqual(len(two), 3)
        self.assertIn("back over London low, one candle later", two[1])
        self.assertIn("stood under it for 2 hours and 15 minutes", two[2])

    def test_two_levels_of_one_name_on_one_candle_are_told_by_price(self):
        """Chart 27: "Swept P4HH", then "back under P4HH, 4 candles later", the same words for 108.79 and 108.24."""
        r = {**read(did=[("P4HH", "swept", 108.794), ("P4HH", "late", 108.244)]), "ago": [4]}  # fmt: skip
        one, two = self.told([read(), r], [c(0, 108.825, 108.057, 108.057)])
        self.assertIn("went over P4HH (108.79) and closed back", one)
        self.assertIn("back under P4HH (108.24)", two)

    def test_a_sweep_that_did_not_hold_is_told(self):
        """Three of four sweeps of yesterday's level on 15m were closed past the same day, and nothing said so."""
        gone = {**read(), "undone": [["London low", "swept", 100], ["PDH", "touched", 103]]}  # fmt: skip
        self.assertEqual(self.told([read(), gone], [c(0, 104, 98, 99)]), ["Closed over PDH after all. It was only touched before.", "Closed under London low after all. The sweep did not hold."])  # fmt: skip

    def test_a_level_price_had_stood_past_for_hours_was_no_sweep(self):
        """Chart 28: "Price had stood over them for 9 hours.", then "after all. The sweep did not hold."."""
        gone = {**read(), "undone": [["PDH", "stood", 103]]}
        self.assertEqual(self.told([read(), gone], [c(0, 104, 98, 103.5)]), ["Closed over PDH again."])  # fmt: skip

    def test_the_story_goes_by_the_clock(self):
        """Chart 16: the page told of 20:00, then jumped back to the turn of 18:15."""
        turn = {**TURN, "first": None}
        cs = [c(0, 102, 99, 101.5), c(1, 102, 99, 101.5)]
        said = self.told([read(), read(turn=turn), read(did=[("PDH", "past", 101)])], cs)  # fmt: skip
        self.assertIn("CHoCH", said[0])
        self.assertIn("PDH", said[1])
        both = self.told([read(), read(turn=turn, did=[("PDH", "past", 101)])], cs[:1])
        self.assertIn("PDH", both[0])

    def test_no_candle_is_left_out_in_silence(self):
        reads = [read(did=[(f"P4H{'HL'[i % 2]}", how, 101 + i)]) for i, how in enumerate(["past", "swept", "past", "past", "past"])]  # fmt: skip
        said = self.told([read(), *reads], [c(i, 102, 99, 101.5) for i in range(5)])
        self.assertEqual(said[0], "Earlier on the way: P4HL swept, P4HH closed past.")
        self.assertEqual(len(said), 4)

    def test_the_words_and_the_turn_know_one_limit_of_a_sweep(self):
        here = os.path.dirname(os.path.abspath(__file__))
        with open(os.path.join(here, "..", "lab", "sweeps.js"), encoding="utf-8") as f:
            self.assertIn(f"const HOLD = {taken.HOLD};", f.read())

    def test_a_sweep_that_did_not_hold_is_not_called_swept_at_the_turn(self):
        """Chart 25: "The sweep did not hold.", and then "New York AM low swept, then the CHoCH"."""
        t = {**TURN, "v": "V", "swept": ["PDL"], "took": [["PDL", 100]]}
        self.assertEqual(taken.turn_words(t, True, {}, {("PDL", 100)}), "Price came back over PDL, then the CHoCH.")  # fmt: skip
        both = {
            **t,
            "swept": ["PDL", "P4HL"],
        }  # one of two is enough: it is true of both
        self.assertEqual(taken.turn_words(both, True, {}, {("PDL", 100)}), "Price came back over PDL and P4HL, then the CHoCH.")  # fmt: skip
        self.assertEqual(taken.turn_words(t, True, {}, {("PDH", 100)}), "PDL swept, then the CHoCH.")  # fmt: skip

    def test_a_v_price_has_gone_past_since_is_no_good_v(self):
        """The critic, 26 Dec 2026: "The sweep did not hold", 16 seconds later "an upside down V", price over that top in the same picture."""
        cs = [c(0, 102, 98.5, 101), c(1, 101, 100, 100.5), c(2, 100.5, 97, 97.5)]
        reads = [read(), read(vees=[wick(0)]), read(), read()]
        self.assertIn("a V that did not hold", " ".join(self.told(reads, cs)))
        self.assertNotIn("did not hold", " ".join(self.told(reads[:3], cs[:2])))

    def test_the_newest_turn_is_never_left_out(self):
        up = {**TURN, "first": None}
        down = {**up, "dir": -1, "v": "no level", "swept": []}
        said = self.told([read(), read(turn=up), read(turn=down)], [c(0, 102, 99, 101.5), c(1, 102, 96, 96.5)])  # fmt: skip
        self.assertIn("this CHoCH down", said[-1])

    def test_a_sweep_undone_is_told_though_a_later_candle_has_news(self):
        gone = {**read(), "undone": [["London low", "swept", 100]]}
        said = self.told([read(), gone, read(did=[("PDH", "past", 103)])], [c(0, 101, 99, 99.5), c(1, 104, 99, 103.5)])  # fmt: skip
        self.assertIn("London low after all", said[0])

    def test_the_way_back_is_told_of_the_level_that_failed(self):
        """Two of one name: the one that held is still swept, also when the other failed a stop before."""
        t = {**TURN, "swept": ["PDL"], "took": [["PDL", 97.0]], "first": None}
        cs = [c(0, 101, 98, 98.5), c(1, 102, 98, 101.5)]
        gone = lambda p: {**read(), "undone": [["PDL", "swept", p]]}  # noqa: E731
        self.assertNotIn("Price came back", " ".join(self.told([read(), gone(99.0), read(turn=t)], cs)))  # fmt: skip
        self.assertIn("Price came back", " ".join(self.told([read(), gone(97.0), read(turn=t)], cs)))  # fmt: skip
        self.assertIn("Price came back", " ".join(self.told([read(), read(turn=t)], cs[1:], [["PDL", 97.0]])))  # fmt: skip

    def test_two_of_one_height_are_marked_in_the_list(self):
        """Overlooked on four charts: two equal lows are one small turn, the second of them."""
        cs = [c(0, 102, 99, 101), c(1, 102, 98, 100), c(2, 103, 98, 100)]
        with (
            mock.patch.object(taken.R, "rows", lambda *a: cs),
            mock.patch.object(taken.G, "averages", lambda x: [1.0] * len(x)),
        ):
            said = taken.table("x", "5m", cs[1][0], cs[2][0] + STEP)
        self.assertIn("102= 98 100 ~1 | ", said)
        self.assertTrue(said.endswith("103 98= 100 ~1"), said)

    def test_a_day_of_the_month_before_is_never_read(self):
        """Chart 33: "02 00:00" was asked before the replay reached it, and the second of the month before came."""
        day = 1440 * 60000
        asked = []
        rows = lambda i, tf, a, b: asked.append((b - a) // day) or []  # noqa: E731
        for tf in ("1d", "4h"):
            with (
                mock.patch.object(
                    taken.T,
                    "kept",
                    lambda *a, tf=tf: {"id": "x", "tf": tf, "moment": T0},
                ),
                mock.patch.object(taken.R, "rows", rows),
                self.assertRaises(SystemExit),
            ):
                taken.within("02 00:00")
        self.assertEqual(asked, [27, 10])

    def test_a_turn_without_a_sweep_names_its_own_side(self):
        """Chart 23: "Swept: this candle went under P4HL", then a CHoCH down with "No level was swept on the way"."""
        t = {**TURN, "v": "no level", "swept": []}
        self.assertEqual(taken.turn_words({**t, "dir": -1}), "No high was swept before this CHoCH down.")  # fmt: skip
        self.assertEqual(taken.turn_words(t, False), "No low was swept before this turn up.")  # fmt: skip

    def test_the_script_starts_as_far_back_as_the_page(self):
        """Chart 20: a pair of equal highs was one for the script and none for the page: their averages began at other candles."""
        here = os.path.dirname(os.path.abspath(__file__))
        with open(os.path.join(here, "..", "web", "nexus-chart.js"), encoding="utf-8") as f:  # fmt: skip
            warm = int(f.read().split("REPLAY_WARM = ")[1].split(";")[0])
        for tf in ("5m", "15m", "1h", "4h"):
            self.assertGreaterEqual(taken.BACK[tf] * 1440 / taken.G.TF_MIN[tf], warm, tf)  # fmt: skip

    def test_a_turn_is_shown_where_it_came_first(self):
        """His 236: one timeframe down, only for a turn that took a level, only when that one had turned too."""
        said, moved, was = [], [], (taken.T.move, taken.T.seen, taken.READ)
        taken.T.move, taken.READ = lambda w, to, *a: moved.append(to["tf"]), 0
        price, at = [101.0], T0 + STEP
        taken.T.seen = lambda w, on, words: said.append(words) or [{"word": "CHoCH", "dir": "up", "price": price[0]}]  # fmt: skip
        first = {"tf": "1m", "t": at - 4 * 60000, "level": 101.0, "at": at - 3 * 60000}
        turn = {**TURN, "dir": 1, "v": "yes", "first": first}
        w = {"id": "x", "moment": at}
        try:
            on = [(c(0, 102, 99, 100), turn)]
            self.assertEqual(taken.below(w, "5m", [], on), [])
            self.assertIn("On 1m it turned up first, 3 minutes earlier.\nThe 5m CHoCH grew out of this one.", said[-1])  # fmt: skip
            self.assertIn("It turned back once before the 5m turn came.", taken.first_words({**turn, "first": {**first, "again": 1}}, "5m", at, False))  # fmt: skip
            together = taken.first_words(
                {**turn, "first": {**first, "at": at}}, "5m", at
            )
            self.assertNotIn("first", together)
            self.assertIn(
                "at the same close.\nBoth timeframes turned together.", together
            )
            self.assertIn("The 1H turn grew", taken.first_words({**turn, "first": {**first, "tf": "15m"}}, "1h", at + 3600000, False))  # fmt: skip
            self.assertEqual(moved, ["1m", "5m"])
            # one trip down and one up, whatever is looked at down there (the critic, 26 Dec 2026)
            moved.clear()
            taken.below({"id": "x", "moment": at}, "5m", [wick(0)], on)
            self.assertEqual(moved, ["1m", "5m"])
            moved.clear()
            high = {**turn, "first": {**first, "tf": "5m"}}
            taken.below({"id": "x", "moment": at}, "15m", [wick(0)], [(c(0, 102, 99, 100), high)])  # fmt: skip
            self.assertEqual(moved, ["5m", "1m", "15m"])
            price[0] = 100.0
            self.assertEqual(len(taken.below(w, "5m", [], on)), 1)
            moved.clear()
            for t in ({**turn, "v": "no level"}, {**turn, "first": None}):
                self.assertEqual(taken.below(w, "5m", [], [(c(0, 102, 99, 100), t)]), [])  # fmt: skip
            self.assertEqual(moved, [])
        finally:
            taken.T.move, taken.T.seen, taken.READ = was

    def test_one_level_is_it_and_two_are_both(self):
        one = taken.one_candle(c(0, 102, 99, 101.5), [["Asia high", "past", 101]], [])[
            1
        ]
        two = taken.one_candle(c(0, 102, 99, 101.5), [["PDH", "past", 101.2], ["Asia high", "past", 101]], [])[1]  # fmt: skip
        self.assertIn("Past it, not back yet", one)
        self.assertIn("Past both, not back yet", two)
        three = [
            ["P4HL", "past", 99.27],
            ["PDL", "past", 99.18],
            ["EQL", "past", 99.18],
        ]
        said = taken.one_candle(c(0, 99.6, 99.1, 99.12), three, [])[1]
        self.assertEqual(said, "This candle closed under P4HL, PDL and EQL. Past all of them, not back yet.")  # fmt: skip
        self.assertEqual(taken.named(["P4HL", "P4HL", "PDL"]), "P4HL and PDL")

    def test_the_level_in_the_words_is_in_the_light(self):
        """The critic, 26 Dec 2026: only the candle was lit, and the level had no line left on the chart."""
        for how, part in (("past", "candle"), ("swept", "sweep"), ("touched", "candle"), ("late", "candle")):  # fmt: skip
            x = [["PDH", how, 101], ["Asia high", how, 101], ["EQH", how, 100.5]]
            on = taken.one_candle(c(0, 102, 99, 101.5), [] if how == "late" else x, x if how == "late" else [], tf="15m")[0]  # fmt: skip
            self.assertEqual([g["on"] for g in on], [part, "path", "path"])
            self.assertEqual([g["tag"] for g in on[1:]], ["PDH and Asia high 101.00", "EQH 100.50"])  # fmt: skip
            self.assertEqual({p["p"] for p in on[1]["points"]}, {101})

    def test_a_level_replaced_since_is_told_with_its_price(self):
        t = {**TURN, "swept": ["PWL"], "took": [["PWL", 97.39]]}
        now = taken.spoken([read(None, (95.81, ["PWL"]))])
        # chart 12: the stretch itself had just swept another one of that name
        self.assertEqual(taken.spoken([read(), read(did=[("PWL", "swept", 96.2)])]), {"PWL": {96.2}})  # fmt: skip
        both = {"PWL": {96.2, 97.39}}
        self.assertIn("The older PWL (97.39) swept", taken.turn_words(t, True, both))
        self.assertEqual(taken.turn_words(t, True, now), "The older PWL (97.39) swept, then the CHoCH.")  # fmt: skip
        for same in ({}, {"PWL": {97.39}}):
            self.assertEqual(taken.turn_words(t, True, same), "PWL swept, then the CHoCH.")  # fmt: skip

    def test_of_several_levels_of_one_name_the_last_one_before_the_turn_is_told(self):
        """26 Dec 2026, chart 20: price swept three P4HL on its way down, and the words named the highest."""
        for way, last in ((1, "104.61"), (-1, "107.22")):
            t = {**TURN, "dir": way, "swept": ["P4HL"] * 3, "took": [["P4HL", 104.611], ["P4HL", 105.92], ["P4HL", 107.225]]}  # fmt: skip
            self.assertIn(last, taken.turn_words(t, True, {"P4HL": {105.09}}))


class Wide(unittest.TestCase):
    """26 Dec 2026, liquidity chart 53: a hand had moved the chart between two steps, and the newest candle stood at 97 percent for a whole show."""

    def test_every_round_begins_its_show_with_the_wide_view(self):
        class Moved(Exception):
            pass

        def move(w, to, many=None):
            self.assertEqual((to["id"], to["moment"], to["tf"], many), ("x", T0, "5m", None))  # fmt: skip
            raise Moved

        w, no = {"id": "x", "moment": T0, "start": T0}, mock.Mock(side_effect=AssertionError("the show began before the view was wide"))  # fmt: skip
        begin = {
            "taken": lambda: taken.tell(
                w, "5m", [read(), read()], [c(0, 1, 1, 1)], "x"
            ),
            "levels": lambda: levels.tell(w, "5m", [read()], [], "x", T0),
            "swings": lambda: swings.tell(
                w, "5m", [], None, {"swing": "up"}, None, "x"
            ),
            "played": lambda: played.tell(w, {"tf": "5m"}, {}, {}, [], [], "x"),
        }
        with mock.patch.object(taken.T, "move", move), mock.patch.object(taken.T, "seen", no), mock.patch.object(taken.G, "tell", no), mock.patch.object(taken.G, "light", no), mock.patch.object(taken.P, "send_to", no), mock.patch.object(taken.P, "save_skill", no):  # fmt: skip
            for name, one in begin.items():
                with self.subTest(name), self.assertRaises(Moved):
                    one()


class Lighting(unittest.TestCase):
    """The show goes on when Nexus no longer draws a break, and stops for every other thing the chart does not show."""

    def lit(self, error):
        seen = []

        def one(w, on, words):
            seen.append([x["on"] for x in on])
            if error and on[0]["on"] == "break":
                raise SystemExit(error)
            return [{"word": "CHoCH"} for _ in on]

        was, taken.T.seen = taken.T.seen, one
        try:
            return taken.broken({}, T0, [{"on": "path"}], [{"on": "path"}], "words", "unlit"), seen  # fmt: skip
        finally:
            taken.T.seen = was

    def test_a_break_nexus_no_longer_draws_leaves_its_two_arms(self):
        self.assertEqual(self.lit(""), ({"word": "CHoCH"}, [["break", "path"]]))
        self.assertEqual(self.lit("Not in the light: Nexus shows no break there."), (None, [["break", "path"], ["path"]]))  # fmt: skip
        with self.assertRaises(SystemExit):
            self.lit("Not in the light: the page did not answer.")

    def test_a_break_that_is_gone_costs_no_silence(self):
        """The critic, 26 Dec 2026: the time to read was waited for before the answer was looked at, 6 to 8 seconds of an empty chart."""
        G, slept = taken.G, []
        gone = [{"on": "break", "missing": "Nexus shows no break there."}]
        with mock.patch.object(G.P, "light", lambda *a: {"at": 1}), mock.patch.object(G.P, "watched", lambda: True), mock.patch.object(G, "shown", lambda w: None), mock.patch.object(G.P, "lit", lambda *a: gone), mock.patch.object(G.time, "sleep", slept.append), self.assertRaises(SystemExit):  # fmt: skip
            G.light({"id": "x", "moment": T0 + STEP}, [{"on": "break", "t": T0}], "eight words that nobody ever gets to see")  # fmt: skip
        self.assertEqual(slept, [])

    def test_two_wicks_take_the_chart_down_once_and_up_once(self):
        way, was = [], (taken.T.move, taken.T.seen, taken.READ)
        taken.T.move, taken.READ = lambda w, s, many=None: way.append(s["tf"]), 0
        taken.T.seen = lambda w, on, words: way.append("lit") or [{"word": "CHoCH", "dir": "up", "price": 100.5}]  # fmt: skip
        try:
            w = {"id": "x", "moment": T0 + 3 * STEP}
            self.assertEqual(taken.below(w, "5m", [wick(0), wick(1)], []), [])
            self.assertEqual(taken.below(w, "5m", [], []), [])
        finally:
            taken.T.move, taken.T.seen, taken.READ = was
        self.assertEqual(way, ["1m", "lit", "lit", "5m"])

    def test_a_whole_stretch_is_told_to_its_end_whatever_happened_in_it(self):
        """25 Dec 2026, chart 5: the step of the turn broke off in front of the reader, and no test had ever played it."""
        said, was = [], (taken.T.move, taken.T.seen, taken.READ, taken.G.tell)
        gone = [False]

        def seen(w, on, words):
            if gone[0] and on[0]["on"] == "break":
                raise SystemExit("Not in the light: Nexus shows no break there.")
            said.append(words)
            return [{"word": "CHoCH", "dir": way, "price": line} for _ in on]

        taken.T.move, taken.T.seen, taken.READ = lambda *a, **k: None, seen, 0
        taken.G.tell = lambda w, words: said.append(words)
        w, cs = {"id": "x", "moment": T0 + 3 * STEP}, [c(0, 102, 99, 100)]
        did = [["PDL", "swept", 99.5], ["PDH", "past", 101.5], ["EQH", "late", 101], ["P4HL", "touched", 99]]  # fmt: skip
        try:
            for gone[0] in (False, True):
                for d in (1, -1):
                    for v in ("yes", "no level"):
                        way, line = ("up" if d == 1 else "down"), 101.0
                        turn = {**TURN, "dir": d, "v": v, "first": {"tf": "1m", "t": T0, "level": line, "at": T0 + 60000}}  # fmt: skip
                        self.assertEqual(taken.tell(w, "5m", [read(), read(did=did, turn=turn)], cs, "I missed."), [])  # fmt: skip
                for word in ("V", "slow back", "slow in", "wide", "U", *taken.OPEN):
                    for side in ("over", "under"):
                        way, line = ("down" if side == "over" else "up"), 100.5
                        self.assertEqual(taken.tell(w, "5m", [read(), read(vees=[wick(0, word, side)])], cs, ""), [])  # fmt: skip
                self.assertEqual(any("CHoCH" in x for x in said), not gone[0])
                said.clear()
        finally:
            taken.T.move, taken.T.seen, taken.READ, taken.G.tell = was


class Reading(unittest.TestCase):
    def test_the_judges_fifteen_minutes_give_the_same_candles_as_its_minutes(self):
        raw = [[T0 + n * 60000, 100 + n % 7, 101 + n % 11, 99 - n % 5, 100 + n % 3] for n in range(180)]  # fmt: skip

        def whole(rows):
            return [rows[0][1], max(x[2] for x in rows), min(x[3] for x in rows), rows[-1][4]]  # fmt: skip

        got = taken.squeeze(raw, "4h")
        self.assertEqual(len(got), 12)
        for n in range(3):
            self.assertEqual(whole(got[n * 4 : n * 4 + 4]), whole(raw[n * 60 : n * 60 + 60]))  # fmt: skip
        self.assertEqual(taken.squeeze(raw, "5m"), raw)
        self.assertEqual(
            len(taken.squeeze(raw, "1h")), 36
        )  # the 1H looks into its 5m candles

    def test_a_level_out_of_the_view_is_said_so_by_the_light(self):
        # chart 104, 26 Dec 2026: the light went to equal highs 20 percent over price and pressed every candle flat
        read = {
            "over": {"p": 119.085, "names": ["P4HH", "EQH"]},
            "under": {"p": 96.58, "names": ["PDL"]},
        }
        self.assertEqual(
            taken.words(read, True),
            "Over price, untouched: EQH and P4HH 119.08{1.away}.\nUnder price, untouched: PDL 96.58{3.away}.",
        )
        self.assertNotIn("{", taken.words(read))

    def test_the_light_asks_for_a_pair_by_its_name(self):
        # chart 90, 26 Dec 2026: EQL ended inside the time of EQH, and the light took the highs while the words said EQL
        marks = [["EQL", 4, 99.93, 5, 99.92, 9], ["EQH", 3, 100.4, 6, 100.38, 9]]
        self.assertEqual(taken.light_of("EQL", 99.92, marks, 9), {"on": "equal", "name": "EQL", "t": 5, "near": True})  # fmt: skip
        self.assertEqual(taken.light_of("EQH", 100.4, marks, 9), {"on": "equal", "name": "EQH", "t": 6, "near": True})  # fmt: skip

    def test_an_old_pair_tells_whether_price_closed_past_it_and_came_back(self):
        never = taken.since_then([c(0, 99, 98, 98.5)], 100, 1)
        self.assertTrue(never.endswith("went to 99"))
        wick = taken.since_then([c(0, 101, 98, 99.5)], 100, 1)
        self.assertTrue(wick.endswith("closed at 99.5"))
        rows = [c(0, 98, 97, 97.5), c(1, 103, 98, 102), c(2, 104, 100, 101)]
        self.assertTrue(taken.since_then(rows, 100, 1).endswith("closed at 102 at the furthest and then back to 101"))  # fmt: skip
        under = [c(0, 100, 97, 97.5), c(1, 100, 98, 99.5)]
        self.assertTrue(taken.since_then(under, 99, -1).endswith("closed at 97.5 at the furthest and then back to 99.5"))  # fmt: skip
        # the next pair came before price reached this one: gone. Reached first: its story is told
        self.assertEqual(taken.since_then(rows, 100, 1, rows[1][0]), ", replaced untouched by the next pair")  # fmt: skip
        self.assertTrue(taken.since_then(rows, 100, 1, rows[2][0]).endswith("back to 101"))  # fmt: skip
        # chart 86, 26 Dec 2026: two old lows were met by a wick first, days before price closed past them. Used up then, and nothing said so
        met = taken.since_then(
            [c(0, 101, 98, 99.5), c(1, 99, 98, 98.5), c(2, 103, 99, 102)], 100, 1
        )
        self.assertIn(
            f"first reached at {taken.R.stamp(c(0, 0, 0, 0)[0])} by a candle that closed at 99.5",
            met,
        )
        self.assertIn(f"first reached at {taken.R.stamp(rows[0][0])} by a candle that closed at", taken.since_then(rows, rows[0][2], 1))  # fmt: skip
        self.assertNotIn("first reached", never)

    def test_both_readings_start_on_a_monday(self):
        for tf in taken.TFS:
            at = taken.begins(tf, T0)
            self.assertEqual(taken.D.weekday(at - 7200000), 0)
            self.assertLessEqual(at, T0 - taken.BACK[tf] * taken.DAY)


class Numbers(unittest.TestCase):
    def test_two_highs_that_print_the_same_say_which_is_the_higher_one(self):
        import taken

        was = (0, 1, 103.8981, 100.0, 101.0)
        for high, mark in ((103.8981, "="), (103.89812, "+"), (103.89808, "-"), (103.95, "")):  # fmt: skip
            got = taken.in_numbers((1, 1, high, 100.0, 101.0), 0.5, was)
            self.assertEqual(got, f"{high:.6g}{mark} 100= 101 ~0.5")
        self.assertEqual(taken.in_numbers(was, 0.5, None), "103.898 100 101 ~0.5")


class RoundSix(unittest.TestCase):
    """The critic, 26 December 2026: a run was never asked apart from a sweep, nothing looked one timeframe up, and a situation was counted once for all."""

    def test_the_level_a_v_took_is_in_the_light_on_the_lower_chart(self):
        for word in ("V", "waiting"):
            lit = []
            with mock.patch.object(taken.T, "seen", lambda w, on, line, lit=lit: lit.extend(on) or [{"word": "CHoCH", "dir": "up", "price": 100.5}]):  # fmt: skip
                taken.inside({"id": "x", "moment": T0 + 9 * STEP}, {**wick(0, word), "took": [["PDL", 99]]})  # fmt: skip
            self.assertIn("PDL 99.00", [x.get("tag") for x in lit])
            for x in lit:
                for q in x.get("points", []):
                    self.assertLess(q["t"], T0 + 9 * STEP)

    def test_an_older_level_of_a_name_that_stands_again_is_told_with_its_price(self):
        r = {
            **read(did=[("PWH", "late", 169.77)]),
            "ago": [9],
            "rest": [["PWH", 198.7]],
        }
        self.assertIn("PWH (169.77)", taken.candle_lines(c(0, 183, 161, 168.9), r, "1d")[0][1])  # fmt: skip
        self.assertNotIn("(", taken.candle_lines(c(0, 183, 161, 168.9), {**r, "rest": []}, "1d")[0][1])  # fmt: skip

    def test_hours_past_a_level_and_a_sweep_are_two_answers(self):
        r = [read()]
        for n in (27, 5, 4, 1):
            r.append({**read(did=[("P4HL", "swept", 97), ("PDL", "late", 99)]), "ago": [n]})  # fmt: skip
        cs = [c(k, 1, 1, 1) for k in range(4)]
        got = [x[2] for x in taken.want(r, cs)["did"] if x[1] == "PDL"]
        self.assertEqual(got, ["back", "back", "late", "late"])
        held = taken.happened(taken.spend(r), cs)
        self.assertEqual((held.count("back under"), held.count("late under")), (2, 2))
        self.assertEqual(held.count("a day's level taken"), 0)  # it was taken before

    def test_the_bigger_candle_is_asked_at_its_close_for_every_level_first_taken_inside_it(
        self,
    ):
        reads = [
            read(did=[("PDL", "swept", 90)]),  # of before: never asked
            read(did=[("PDH", "swept", 101), ("EQH", "touched", 102)]),
            read(did=[("EQL", "past", 99), ("P4HL", "late", 98)]),
            read(did=[("PDH", "swept", 103)]),
        ]
        q = 3 * STEP
        a = T0 // q * q
        moments = [a + STEP, a + 2 * STEP, a + 3 * STEP, a + 4 * STEP]
        taken.bigger(reads, moments, STEP, q, {a: 100})
        self.assertEqual([r["bigger"] for r in reads], [[], [], [[a, "PDH", "back", "swept", 101], [a, "EQL", "back", "past", 99]], []])  # fmt: skip
        for close, words in ((101.5, ["past", "back"]), (98.9, ["back", "past"]), (101, ["back", "back"])):  # fmt: skip
            taken.bigger(reads, moments, STEP, q, {a: close})
            self.assertEqual([x[2] for x in reads[2]["bigger"]], words)
        truth = taken.want(reads, [c(k, 1, 1, 1) for k in range(3)])
        self.assertEqual(truth["bigger"], [[taken.R.stamp(a), "PDH", "back"], [taken.R.stamp(a), "EQL", "back"]])  # fmt: skip
        self.assertEqual(taken.judge(truth, {**truth, "bigger": truth["bigger"][::-1]}, 0), [])  # fmt: skip
        for wrong in ([], truth["bigger"][:1], [[*truth["bigger"][0][:2], "past"], truth["bigger"][1]]):  # fmt: skip
            self.assertEqual(taken.judge(truth, {**truth, "bigger": wrong}, 0), ["bigger"])  # fmt: skip

    def test_a_candle_missing_at_the_bigger_ones_close_hides_no_answer(self):
        q, reads = 3 * STEP, [read(), read(did=[("PDH", "past", 101)]), read()]
        a = T0 // q * q
        taken.bigger(reads, [a, a + STEP, a + 5 * STEP], STEP, q, {a: 102})
        self.assertEqual(reads[2]["bigger"], [[a, "PDH", "past", "past", 101]])

    def test_the_bigger_candle_is_told_only_where_it_says_another_word(self):
        q = 3 * STEP
        a = T0 // q * q
        cs = [[a + k * STEP, 1, 1, 1, 1] for k in range(3)]
        said = lambda word, how: taken.upstairs("5m", [read(), read(), read(), {**read(), "bigger": [[a, "PDH", word, how, 101]]}], cs)  # noqa: E731  # fmt: skip
        self.assertIn("The 15m candle closed over PDH.", said("past", "swept")[0][1])
        self.assertIn("went over PDH and closed back", said("back", "past")[0][1])
        self.assertEqual((said("back", "swept"), said("past", "past")), ([], []))

    def test_a_v_of_a_level_that_broke_later_says_so(self):
        self.assertIn("a V, before the level broke.", taken.wick_words({**wick(0), "broke_later": True}))  # fmt: skip
        self.assertNotIn("broke", taken.wick_words(wick(0)))

    def test_a_situation_is_counted_on_its_own_timeframe_too(self):
        stop = {"happened": ["a day's level taken"], "truth": {"did": [["d", "London low", "swept"], ["d", "EQH", "late"]]}}  # fmt: skip
        got = taken.counted([{"tf": "4h", "moment": 0, "stops": [stop, stop]}, {"tf": "5m", "moment": 0, "stops": [stop]}])  # fmt: skip
        self.assertEqual((got["a day's level taken"], got["a day's level taken, 4h"], got["a day's level taken, 5m"]), (3, 2, 1))  # fmt: skip
        self.assertEqual(got["London's level taken, 5m"], 1)
        self.assertNotIn("equal highs or lows taken", got)  # it only came back
        self.assertTrue(taken.can("a day's level taken, 5m", "5m"))
        self.assertFalse(taken.can("a day's level taken, 5m", "15m"))
        self.assertFalse(taken.can("the bigger candle came back", "1d"))
        for k in taken.NEED:
            self.assertTrue(any(taken.can(k, tf) for tf in taken.TFS), k)

    def test_the_weeks_when_one_clock_has_changed(self):
        at = lambda *d: calendar.timegm((*d, 12, 0, 0)) * 1000  # noqa: E731
        for d, odd in (((2024, 3, 9), 0), ((2024, 3, 11), 1), ((2024, 3, 30), 1), ((2024, 4, 1), 0), ((2024, 10, 26), 0), ((2024, 10, 28), 1), ((2024, 11, 4), 0), ((2001, 3, 20), 1), ((2001, 7, 1), 0)):  # fmt: skip
            self.assertEqual(taken.clock_week(at(*d)), bool(odd), d)

    def test_the_small_candles_of_a_bigger_one_still_open_are_read_again(self):
        q = 3 * STEP
        a = T0 // q * q

        def rows(day, tf, x, y):
            return [[t, 1, 1, 1, 1] for t in range(-(-x // STEP) * STEP, y, STEP)]

        with mock.patch.object(taken.R, "rows", rows):
            r = {"moment": a + 8 * STEP, "begun": a + 5 * STEP, "stops": [{"moment": a}]}  # fmt: skip
            got, front = taken.moments_of("x", "5m", r)
            self.assertEqual([(m - a) // STEP for m in got], [3, 4, 5, 6, 7, 8])
            self.assertEqual(front, 2)
            r["stops"][0]["moment"] = a + 4 * STEP  # the chart began inside it: what was before is never asked  # fmt: skip
            self.assertEqual([(m - a) // STEP for m in taken.moments_of("x", "5m", r)[0]], [4, 5, 6, 7, 8])  # fmt: skip

    def test_two_shows_never_run_at_once(self):
        with tempfile.TemporaryDirectory() as d, mock.patch.object(taken.T, "path", lambda n: os.path.join(d, n)):  # fmt: skip
            taken.alone()
            first = taken.LOCK
            with self.assertRaises(SystemExit):
                taken.alone()
            taken.LOCK.close()
            first.close()
            taken.alone()
            taken.LOCK.close()


if __name__ == "__main__":
    unittest.main()
