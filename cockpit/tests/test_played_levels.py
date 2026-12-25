"""The played round of levels and sessions (lab/levels.py): what is said is judged, the chart never stops for what the code knows."""

import os
import sys
import unittest

import test_server  # noqa: F401  its paths, never the trader's data

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab"))  # fmt: skip
import levels  # noqa: E402

NEAR = {"over": {"p": 101.0, "names": ["Asia high", "PDH"]}, "under": {"p": 99.0, "names": ["London low"]}, "list": [["Asia high", 101.0], ["London low", 99.0], ["PDH", 101.0]]}  # fmt: skip


def c(o, h, l, x, t=0):  # noqa: E741
    return [t, o, h, l, x]


class Judging(unittest.TestCase):
    TRUTH = {"over": [101.0, ["Asia high", "PDH"]], "under": None, "session": "London", "did": [["PDH", "wick"]]}  # fmt: skip

    def test_a_right_answer_in_any_order_of_names(self):
        said = {**self.TRUTH, "over": [101.0, ["PDH", "Asia high"]]}
        self.assertEqual(levels.judge(self.TRUTH, said, 0), [])

    def test_capitals_are_no_mistake(self):
        said = {**self.TRUTH, "over": [101.0, ["asia High", "pdh"]], "session": "london", "did": [["pdh", "wick"]]}  # fmt: skip
        self.assertEqual(levels.judge(self.TRUTH, said, 0), [])

    def test_each_part_said_wrong_is_found(self):
        for k, wrong in (("over", [101.2, ["Asia high", "PDH"]]), ("over", [101.0, ["PDH"]]), ("over", None), ("under", [98, ["PDL"]]), ("session", None), ("did", [["PDH", "touched"]]), ("did", [])):  # fmt: skip
            self.assertEqual(levels.judge(self.TRUTH, {**self.TRUTH, k: wrong}, 0.05), [k], wrong)  # fmt: skip


class Clock(unittest.TestCase):
    """What the clock changed is asked too. The critic, 25 Dec 2026: a session that opened and ended between two stops was ticked unasked."""

    def test_a_session_that_opens_and_ends_between_two_stops_is_named_whole(self):
        shut, on = {**NEAR, "session": None}, {**NEAR, "session": "London"}
        t = 1786860000000  # a summer day, 08:00 in Berlin
        cs = [c(1, 1, 1, 1, t + n * 300000) for n in range(3)]
        got = levels.clock("5m", [shut, on, on, shut], cs, t)
        self.assertEqual(got, ["London opens", "London ends"])
        truth = {**Judging.TRUTH, "clock": got}
        self.assertEqual(levels.judge(truth, {**truth, "clock": ["London ends"]}, 0), ["clock"])  # fmt: skip

    def test_midnight_is_berlins_and_only_where_sessions_show(self):
        t, a = 1786831200000, {**NEAR, "session": None}  # 00:00 in Berlin, summer
        cs = [c(1, 1, 1, 1, t - 600000), c(1, 1, 1, 1, t - 300000)]
        self.assertEqual(levels.clock("5m", [a, a, a], cs, t - 600000), ["midnight"])
        self.assertEqual(levels.clock("1h", [a, a], [c(1, 1, 1, 1, t - 3600000)], t - 3600000), [])  # fmt: skip
        # no candle at midnight itself: the next one says it
        self.assertEqual(levels.clock("5m", [a, a], [c(1, 1, 1, 1, t + 600000)], t - 300000), ["midnight"])  # fmt: skip


class Meeting(unittest.TestCase):
    def test_touched_wick_and_closed_on_both_sides(self):
        for candle, want in (
            (c(100, 101.0, 100, 100.5), [["Asia high", "touched"], ["PDH", "touched"]]),
            (c(100, 101.1, 100, 100.5), [["Asia high", "wick"], ["PDH", "wick"]]),
            (c(100, 101.1, 100, 101.05), [["Asia high", "closed"], ["PDH", "closed"]]),
            (c(100, 100.9, 98.9, 99.5), [["London low", "wick"]]),
            (c(100, 100.99, 99.01, 100), []),
        ):
            self.assertEqual(levels.met([NEAR, NEAR], [candle])[0], want)

    def test_one_candle_can_take_both(self):
        got = levels.met([NEAR, NEAR], [c(100, 101.5, 98.5, 100)])[0]
        self.assertEqual([x[0] for x in got], ["Asia high", "PDH", "London low"])

    def test_a_period_replaced_is_dead_from_the_first_candle_of_the_new_one(self):
        # chart 9: Wednesday's low 97.13, met on Friday at 97.07, a day after a new pair had taken its place
        old = {"over": None, "under": {"p": 97.13, "names": ["PDL"]}, "list": [["PDL", 97.13]]}  # fmt: skip
        new = {**old, "list": [["PDL", 99.6696]]}
        low = c(99.35, 99.85, 97.07, 97.4)
        self.assertEqual(levels.met([old, new, new], [c(102, 103, 100, 102), low])[0], [])  # fmt: skip
        self.assertEqual(levels.met([old, new], [low])[0], [])
        self.assertEqual(levels.met([old, old], [low])[0], [["PDL", "wick"]])

    def test_a_session_line_is_dead_from_midnight_in_berlin(self):
        at = {"over": None, "under": {"p": 99.0, "names": ["London low", "PDL"]}, "list": [["PDL", 99.0]]}  # fmt: skip
        # 23:55 and 00:00 in Berlin, in summer: 21:55 and 22:00 UTC of 14 August 2002
        t = 1029362100000
        cs = [c(100, 101, 99.5, 100, t), c(100, 101, 98.9, 100, t + 300000)]
        self.assertEqual(levels.met([at, at, at], cs)[0], [["PDL", "wick"]])
        self.assertEqual(levels.met([at, at], cs[1:], t + 300000)[0], [["PDL", "wick"]])
        self.assertEqual(levels.met([at, at], [c(100, 101, 98.9, 100, t)], t)[0], [["London low", "wick"], ["PDL", "wick"]])  # fmt: skip

    def test_the_chart_stops_at_what_the_reader_named_a_touch_is_enough(self):
        cs = [c(100, 100.5, 99.5, 100), c(100, 101.0, 99.5, 100), c(100, 100, 100, 100)]  # fmt: skip
        self.assertEqual(levels.stop_at(cs, 101.0, None), 2)
        self.assertEqual(levels.stop_at(cs, None, None), 3)
        self.assertEqual(levels.stop_at(cs * 9, 105, 90), levels.MOST)


class Words(unittest.TestCase):
    def test_a_period_stays_and_a_session_ends_at_a_touch(self):
        self.assertEqual(levels.say_near(NEAR, "under"), "Under price: London low 99.00, ends at a touch or at midnight.")  # fmt: skip
        self.assertIn("stays until the next day", levels.ends("PDH"))
        self.assertIn("stays until the next 4H candle", levels.ends("P4HL"))
        self.assertIn("stays until the next week", levels.ends("PWL"))

    def test_two_names_at_one_price_each_with_its_own_end(self):
        both = {"over": None, "under": {"p": 99.01, "names": ["P4HL", "Asia low"]}}
        self.assertEqual(levels.say_near(both, "under"), "Under price, 99.01: Asia low, ends at a touch or at midnight and P4HL, stays until the next 4H candle.")  # fmt: skip
        self.assertEqual(levels.after(both["under"]), "Asia low ends here. P4HL stays.")  # fmt: skip
        self.assertEqual(levels.after({"p": 99.01, "names": ["P4HL", "PDL"]}), "P4HL and PDL stay.")  # fmt: skip
        self.assertEqual(levels.after({"p": 99.01, "names": ["Asia low"]}), "Its line ends here.")  # fmt: skip

    def test_the_light_finds_a_level_by_its_name(self):
        self.assertEqual(levels.light_of("PDH"), {"on": "level", "name": "PDH"})
        self.assertEqual(levels.light_of("New York PM low"), {"on": "session", "name": "New York PM", "side": "low"})  # fmt: skip


if __name__ == "__main__":
    unittest.main()
