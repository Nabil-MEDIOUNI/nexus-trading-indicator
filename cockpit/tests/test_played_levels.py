"""The played round of levels and sessions (lab/levels.py): what is said is judged, the chart never stops for what the code knows."""

import os
import sys
import unittest
import unittest.mock

import test_server  # noqa: F401  its paths, never the trader's data

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab"))  # fmt: skip
import levels  # noqa: E402

NEAR = {"over": {"p": 101.0, "names": ["Asia high", "PDH"]}, "under": {"p": 99.0, "names": ["London low"]}, "list": [["Asia high", 101.0], ["London low", 99.0], ["PDH", 101.0]]}  # fmt: skip


def c(o, h, l, x, t=0):  # noqa: E741
    return [t, o, h, l, x]


FAR = {"over": {"p": 101.0, "names": ["PDH"]}, "under": None, "list": [["PDH", 101.0]]}  # fmt: skip


class Judging(unittest.TestCase):
    TRUTH = {"over": [101.0, ["Asia high", "PDH"]], "under": None, "session": "London", "did": [["PDH", "wick"]]}  # fmt: skip

    def test_a_right_answer_in_any_order_of_names(self):
        said = {**self.TRUTH, "over": [101.0, ["PDH", "Asia high"]]}
        self.assertEqual(levels.judge(self.TRUTH, said, 0), [])

    def test_capitals_are_no_mistake(self):
        said = {**self.TRUTH, "over": [101.0, ["asia High", "pdh"]], "session": "london", "did": [["pdh", "wick"]]}  # fmt: skip
        self.assertEqual(levels.judge(self.TRUTH, said, 0), [])

    def test_ny_is_new_york(self):
        """25 Dec 2026, chart 7 of liquidity: "NY Lunch low" was called wrong, and it is the same line."""
        self.assertEqual(levels.plain(["NY Lunch low", "Ny am high"]), levels.plain(["New York AM high", "New York Lunch low"]))  # fmt: skip
        self.assertNotEqual(levels.plain(["NY AM high"]), levels.plain(["NY PM high"]))
        self.assertEqual(levels.plain(["any"]), ["any"])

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


class Reading(unittest.TestCase):
    def test_the_judge_gets_its_days_before_the_first_moment_however_many_follow(self):
        # 25 Dec 2026: chart 22, the first daily one, broke: 60 days back from the last of 99 moments began after the first
        day, asked = 86400000, []
        moments = [day * (1000 + n) for n in range(99)]
        with unittest.mock.patch.object(levels, "bars", lambda *a: {}), unittest.mock.patch.object(levels.T, "minutes", lambda d, a, b: asked.append((a, b)) or []), unittest.mock.patch.object(levels.G, "ask_node", lambda *a: '{"script": [], "judge": []}'):  # fmt: skip
            levels.readings("x", "1d", moments)
        self.assertEqual(asked, [(moments[0] - 60 * day, moments[-1])])


class Telling(unittest.TestCase):
    def test_what_the_clock_did_is_told_midnight_and_a_new_period_too(self):
        self.assertEqual(levels.news("5m", ["midnight", "a new 4H"]), "Midnight in Berlin: the kill zone lines of the day are dead.\nA new 4H candle began: P4HH and P4HL are the last one's now.")  # fmt: skip
        self.assertEqual(levels.news("15m", ["London opens"]), "London opened: its high and low still move.")  # fmt: skip
        self.assertEqual(levels.news("15m", ["London opens", "London ends"]), "London is over: its high and low are levels now.")  # fmt: skip
        self.assertEqual(levels.news("5m", []), "")

    def test_a_chart_without_session_lines_is_told_of_its_periods_only(self):
        self.assertEqual(levels.news("4h", ["Asia opens", "Asia ends", "a new day"]), levels.PAIR["a new day"])  # fmt: skip

    def test_the_longest_news_can_be_read_under_the_chart(self):
        every = ["midnight", "New York AM ends", "New York Lunch ends", *levels.PAIR]
        self.assertLessEqual(len(levels.news("5m", every)), 240)  # fmt: skip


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

    def test_a_session_line_dies_when_the_reading_drops_it(self):
        # at the close of Berlin's midnight the readings themselves drop the day's lines, the period's level goes on
        at = {"over": None, "under": {"p": 99.0, "names": ["London low", "PDL"]}, "list": [["London low", 99.0], ["PDL", 99.0]]}  # fmt: skip
        night = {**at, "list": [["PDL", 99.0]]}
        low = c(100, 101, 98.9, 100)
        self.assertEqual(levels.met([at, night, night], [c(100, 101, 99.5, 100), low])[0], [["PDL", "wick"]])  # fmt: skip
        self.assertEqual(levels.met([at, night], [low])[0], [["London low", "wick"], ["PDL", "wick"]])  # fmt: skip

    def test_a_session_line_is_met_once(self):
        # chart 68: closed over New York AM's high 99.548, then a candle that never came back to it, at a new 4H, so the stop came late
        at = {"over": {"p": 99.548, "names": ["New York AM high"]}, "under": None, "list": [["New York AM high", 99.548]]}  # fmt: skip
        gone = {"over": None, "under": None, "list": []}
        cs = [c(99.4757, 100.262, 99.4581, 99.8127), c(99.8127, 100.048, 99.6045, 99.9806)]  # fmt: skip
        got, lit = levels.met([at, gone, gone], cs)
        self.assertEqual(got, [["New York AM high", "closed"]])
        self.assertEqual([x[0] for x in lit], cs[:1])

    def test_a_period_closed_past_is_met_from_its_other_side(self):
        over = c(100, 102, 100, 101.5)
        for candle, want, side in (
            (c(101.5, 102, 101.2, 101.6), None, None),  # it never came back
            (c(101.5, 102, 100.8, 101.6), "wick", "under"),
            (c(101.5, 102, 101.0, 101.6), "touched", "under"),
            (c(101.5, 102, 100.5, 100.6), "closed", "under"),
        ):
            got, lit = levels.met([FAR, FAR, FAR], [over, candle])
            self.assertEqual(got, [["PDH", "closed"], *([["PDH", want]] if want else [])])  # fmt: skip
            self.assertEqual([x[1] for x in lit], ["over", *([side] if side else [])])
        back = [over, c(101.5, 102, 100.5, 100.6), c(100.6, 101.3, 100.5, 100.9)]
        self.assertEqual([x[1] for x in levels.met([FAR] * 4, back)[1]], ["over", "under", "over"])  # fmt: skip

    def test_the_chart_stops_at_what_the_reader_named_a_touch_is_enough(self):
        cs = [c(100, 100.5, 99.5, 100), c(100, 101.0, 99.5, 100), c(100, 100, 100, 100)]  # fmt: skip
        self.assertEqual(levels.stop_at(cs, 101.0, None), 2)
        self.assertEqual(levels.stop_at(cs, None, None), 3)
        self.assertEqual(levels.stop_at(cs * 9, 105, 90), levels.MOST)


class Dealing(unittest.TestCase):
    """25 Dec 2026: a chart was dealt for what lay 40 candles ahead, and was over before it had come."""

    def flat(self, n):
        t = 1029362100000 - 3600000 * 6  # 14 August 2002, 17:55 in Berlin
        return [c(100, 100.1, 99.9, 100, t + 300000 * k) for k in range(n)]

    def held(self, cs):
        with unittest.mock.patch.object(levels, "happened", lambda tf, read, part, since: [x[2] for x in part]):  # fmt: skip
            return levels.played("5m", cs, [FAR] * len(cs), 0, [False] * len(cs))

    def test_a_chart_where_nothing_is_met_lasts_five_stretches(self):
        self.assertEqual(len(self.held(self.flat(99))), levels.LONG * levels.MOST)

    def test_it_ends_at_the_second_stop_where_a_level_was_met(self):
        cs = self.flat(99)
        for k in (2, 5, 9):
            cs[k][2] = 101.5
        self.assertEqual(len(self.held(cs)), 5)

    def test_a_stop_never_stands_where_a_period_turns(self):
        cs, seen = self.flat(20), []
        turns = [k == 12 for k in range(20)]
        with unittest.mock.patch.object(levels, "happened", lambda tf, read, part, since: seen.append(len(part)) or []):  # fmt: skip
            levels.played("5m", cs, [FAR] * 20, 0, turns)
        self.assertEqual(seen[0], 13)

    def test_a_timeframe_is_dealt_only_for_what_it_can_show(self):
        self.assertEqual([x for x in levels.TFS if levels.can("a new week", x)], ["1d"])
        self.assertEqual([x for x in levels.TFS if levels.can("New York PM taken", x)], ["5m", "15m"])  # fmt: skip
        self.assertEqual([x for x in levels.TFS if levels.can("PD wick over", x)], ["5m", "15m", "1h", "4h"])  # fmt: skip

    def test_a_timeframe_the_last_twenty_hardly_hold_comes_first(self):
        # the critic, 25 Dec 2026: the last 20 charts held no 1H and no 4H
        got = [{"id": str(k // 2), "tf": x} for k, x in enumerate(["1h", "4h"] * 2 + ["5m", "15m", "1d"] * 7)]  # fmt: skip
        self.assertEqual(levels.D.thin(got, levels.TFS), ["1h", "4h"])
        self.assertEqual(levels.D.thin(got + [{"id": "z", "tf": "1h"}] * 2, levels.TFS), ["4h"])  # fmt: skip

    def test_a_weekday_hardly_seen_is_dealt(self):
        monday, day = 1029103200000, 86400000  # 12 August 2002, midnight in Berlin
        deals = iter([3, 4, 0, 1])
        got = levels.D.rare_day([monday + k * day for k in (1, 1, 2, 2, 3, 4)], lambda: next(deals), lambda k: monday + k * day)  # fmt: skip
        self.assertEqual(got, 3)
        deals = iter([2, 1, 0, 3])
        self.assertEqual(levels.D.rare_day([monday + k * day for k in (1, 1, 2, 2, 3, 3, 4, 4)], lambda: next(deals), lambda k: monday + k * day), 2)  # fmt: skip
        deals = iter([2, 1, 0, 3])
        self.assertEqual(levels.D.rare_day([monday + k * day for k in (1, 1, 2, 2, 3, 3, 4)], lambda: next(deals), lambda k: monday + k * day), 0)  # fmt: skip
        # a day dealt before and never opened comes first, and nothing new is dealt for it (25 Dec 2026: the calm days ran out)
        never = lambda: self.fail("a new day was dealt")  # noqa: E731
        held = [monday + k * day for k in (1, 1, 2, 2, 3, 3, 4)]
        self.assertEqual(levels.D.rare_day(held, never, lambda k: monday + k * day, spare=[1, 0, 2]), 0)  # fmt: skip
        self.assertIn(levels.D.rare_day(held, never, lambda k: monday + k * day, spare=[1, 2]), (1, 2))  # fmt: skip

    def test_the_turns_are_asked_at_once_and_are_the_same_one_by_one(self):
        ts = [1029362100000 + 300000 * k for k in range(-60, 60)]
        many = levels.edges("5m", ts)
        self.assertEqual([levels.edge("5m", t) for t in ts[55:70]], many[55:70])
        self.assertTrue(many[ts.index(1029362400000)])  # midnight in Berlin
        self.assertIn(False, many)


class Words(unittest.TestCase):
    def test_a_period_stays_and_a_session_ends_at_a_touch(self):
        self.assertEqual(levels.say_near(NEAR, "under"), "Under price: London low 99.00, until a touch or midnight.")  # fmt: skip
        self.assertIn("until the next day", levels.ends("PDH"))
        self.assertIn("until the next 4H candle", levels.ends("P4HL"))
        self.assertIn("until the next week", levels.ends("PWL"))

    def test_two_names_at_one_price_each_with_its_own_end(self):
        both = {"over": None, "under": {"p": 99.01, "names": ["P4HL", "Asia low"]}}
        self.assertEqual(levels.say_near(both, "under"), "Under price, 99.01: Asia low until a touch, P4HL until the next 4H.")  # fmt: skip
        self.assertEqual(levels.after(both["under"]), "Asia low ends here. P4HL stays.")  # fmt: skip
        self.assertEqual(levels.after({"p": 99.01, "names": ["P4HL", "PDL"]}), "P4HL and PDL stay.")  # fmt: skip
        self.assertEqual(levels.after({"p": 99.01, "names": ["Asia low"]}), "Its line ends here.")  # fmt: skip

    def test_a_line_a_side_and_one_for_the_open_session(self):
        # chart 44: "New York Lunch is open." stood behind the lower level and broke before its last word
        read = {"over": None, "under": {"p": 96.4, "names": ["New York AM low"]}, "session": "New York Lunch"}  # fmt: skip
        self.assertEqual(levels.words(read).split("\n"), ["No level over price.", "Under price: New York AM low 96.40, until a touch or midnight.", "New York Lunch is open."])  # fmt: skip
        self.assertEqual(len(levels.words({**read, "session": None}).split("\n")), 2)

    def test_the_light_finds_a_level_by_its_name(self):
        self.assertEqual(levels.light_of("PDH"), {"on": "level", "name": "PDH"})
        self.assertEqual(levels.light_of("New York PM low"), {"on": "session", "name": "New York PM", "side": "low"})  # fmt: skip


if __name__ == "__main__":
    unittest.main()
