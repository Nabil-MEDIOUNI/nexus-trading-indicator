"""The played round of the swing (lab/swings.py) and how the rounds deal and count (lab/deal.py)."""

import contextlib
import io
import os
import random
import sys
import unittest
import unittest.mock

import test_server  # noqa: F401  its paths, never the trader's data

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lab"))  # fmt: skip
import deal  # noqa: E402
import levels  # noqa: E402
import swings  # noqa: E402

MIN = 60000


def read(leg="up", live=("LH", 105.0), turn=100.0, past=110.0, swing="down", turns=()):
    return {"leg": leg, "live": {"name": live[0], "p": live[1], "t": 0}, "turn": turn, "past": past, "then": "High", "swing": swing, "turns": list(turns)}  # fmt: skip


class Judging(unittest.TestCase):
    TRUTH = {"stood": [["LH", 105.0, "02 04:00"]], "leg": "down", "live": ["HL", 98.0], "turn": 104.0, "past": [95.0, "LL"], "swing": "down"}  # fmt: skip

    def test_each_part_said_wrong_is_found(self):
        self.assertEqual(swings.judge(self.TRUTH, dict(self.TRUTH), 0), [])
        for k, wrong in (("stood", []), ("stood", [["HH", 105.0, "02 04:00"]]), ("stood", [["LH", 105.0, "02 08:00"]]), ("leg", "up"), ("live", ["LL", 98.0]), ("turn", 104.3), ("past", None), ("past", [95.0, "Low"]), ("swing", "up")):  # fmt: skip
            self.assertEqual(swings.judge(self.TRUTH, {**self.TRUTH, k: wrong}, 0.1), [k], wrong)  # fmt: skip


class Stopping(unittest.TestCase):
    def test_at_the_first_price_the_reader_named_the_same_price_counts_for_the_end_alone(self):  # fmt: skip
        cs = [[0, 102, 103, 101, 102], [1, 102, 110, 101, 102], [2, 102, 103, 100, 101]]
        self.assertEqual(swings.stop_at(cs, "up", 100.0, [110.0, "High"]), 3)
        self.assertEqual(swings.stop_at(cs, "up", 100.0, [109.9, "High"]), 2)
        self.assertEqual(swings.stop_at(cs, "up", 101.0, None), 1)
        self.assertEqual(swings.stop_at(cs * 9, "up", 1.0, None), swings.MOST)


class Happening(unittest.TestCase):
    def test_a_turn_by_a_wick_is_told_from_one_by_a_close_and_a_near_miss_is_counted(self):  # fmt: skip
        a, up = read(), read(live=("High", 111.0), past=None, swing="up")
        wick = swings.happened([a, up], [[0, 109, 111, 108, 109]], 0, 1)
        self.assertEqual(wick, ["way up", "way up, no internal break", "way turns by a wick only", "LH becomes High"])  # fmt: skip
        with_break = swings.happened([a, {**up, "broke": {(0, "up")}}], [[0, 109, 111, 108, 109]], 0, 1)  # fmt: skip
        self.assertNotIn("way up, no internal break", with_break)
        self.assertNotIn("way turns by a wick only", swings.happened([a, up], [[0, 109, 111, 108, 110.5]], 0, 1))  # fmt: skip
        near = swings.happened([a, a], [[0, 104, 104, 100.5, 102]], 0, 1)
        self.assertEqual(near, ["close to ending the leg, and not"])
        self.assertEqual(swings.happened([a, a], [[0, 104, 104, 102, 103]], 0, 1), [])

    def test_the_look_alikes_decided_by_a_hair_are_counted_on_both_sides(self):
        up, down = read(), read(leg="down", live=("HL", 95.0), turn=100.0, past=90.0)
        got = lambda a, b, h, lo: swings.happened([a, b], [[0, 97, h, lo, 97]], 0, 1)  # noqa: E731
        tick, same, both = "the end of the leg reached to the tick", "the last point reached to the tick, not past it", "one candle past the point that ends its leg"  # fmt: skip
        self.assertIn(tick, got(up, down, 104, 100))
        self.assertIn(same, got(up, up, 110, 104))
        self.assertIn(both, got(up, down, 106, 99))
        self.assertNotIn(both, got(up, down, 105, 99))
        self.assertIn(tick, got(down, up, 100, 96))
        self.assertIn(same, got(down, down, 96, 90))
        self.assertIn(both, got(down, up, 101, 94))
        for k in (tick, same, both):
            self.assertNotIn(k, got(up, up, 104, 102))
            self.assertNotIn(k, got(down, down, 98, 96))


class Hiding(unittest.TestCase):
    def test_a_newest_candle_under_something_is_a_fault_found_by_the_script(self):
        import train

        for under, want in (([], []), (["the Nexus table"], ["the newest candle lies under the Nexus table"])):  # fmt: skip
            with unittest.mock.patch.object(train.G, "light", return_value=[{"on": "candle", "newest": {"at": 70, "under": under}}]):  # fmt: skip
                train.seen({}, [{"on": "candle"}], "x")
                self.assertEqual(train.hidden(), want)
                self.assertEqual(train.hidden(), [])
        # the wide view asked for was lost: the newest candle at the right edge (26 Dec 2026)
        with unittest.mock.patch.object(train.G, "light", return_value=[{"on": "candle", "newest": {"at": 98, "under": []}}]):  # fmt: skip
            train.seen({}, [{"on": "candle"}], "x")
            self.assertEqual(train.hidden(), ["the newest candle stands at 98 percent, not at 70"])  # fmt: skip
        with unittest.mock.patch.object(train.G, "light", return_value=[{"on": "candle"}]):  # fmt: skip
            train.seen({}, [{"on": "candle"}], "x")
            self.assertEqual(train.hidden(), ["the page could not find the newest candle"])  # fmt: skip


class Dealing(unittest.TestCase):
    def test_a_day_gives_two_charts_and_the_timeframes_go_round(self):
        got, days = [], []
        for n in range(20):
            tf, same = deal.next_tf(got, ("5m", "15m", "1h", "4h", "1d"))
            days.append(days[-1] if same else n)
            got.append({"id": days[-1], "tf": tf})
        self.assertEqual(len(set(days)), 10)
        self.assertEqual([x["tf"] for x in got[:6]], ["5m", "15m", "1h", "4h", "1d", "5m"])  # fmt: skip

    def test_the_rare_is_dealt_two_times_of_three_and_never_a_moment_that_is_not_free(self):  # fmt: skip
        rnd, free = random.Random(1), list(range(50))
        held = [["rare"] if m == 7 else ["often"] for m in free]
        got = [deal.pick(free, held, {"rare"}, rnd) for _ in range(3000)]
        self.assertAlmostEqual(got.count(7) / 3000, 2 / 3 + 1 / 150, delta=0.04)
        self.assertEqual(set(got), set(free))

    def test_a_reader_who_repeats_is_seen(self):
        stop = lambda e, h: {"eye_wrong": e, "happened": h}  # noqa: E731
        x = {"id": "a", "tf": "5m", "eye": False, "script": True, "chart": True, "stops": [stop([], []), stop(["leg"], ["way up"]), stop([], [])]}  # fmt: skip
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            deal.show([x], {"way up": 2, "way down": 1})
        self.assertIn("Something happened at 1, read right at 0. Nothing at 2, read right at 2.", out.getvalue())  # fmt: skip
        self.assertIn("Still too rare: way up, way down.", out.getvalue())


class LevelsHappening(unittest.TestCase):
    def test_a_session_line_taken_and_midnight_are_counted(self):
        day = 1689026400000  # Berlin's midnight, 11 July 2023 00:00
        r = lambda ses, lst: {"over": {"p": 101.0, "names": ["London high"]}, "under": None, "session": ses, "list": lst}  # noqa: E731  # fmt: skip
        lst = [["London high", 101.0]]
        took = levels.happened("5m", [r(None, lst), r(None, [])], [[day - 60 * MIN, 100, 101.5, 100, 100.5]], day - 90 * MIN)  # fmt: skip
        for k in ("session wick over", "a session line taken over", "London taken", "nothing under price"):  # fmt: skip
            self.assertIn(k, took)
        night = levels.happened("5m", [r(None, lst), r(None, [])], [[day - 5 * MIN, 100, 100.5, 100, 100.2]], day - 90 * MIN)  # fmt: skip
        self.assertIn("midnight ends a kill zone's line", night)
        self.assertIn("New York PM ends", levels.happened("5m", [r("New York PM", []), r(None, [])], [[day - 125 * MIN, 100, 100.5, 100, 100.2]], day - 200 * MIN))  # fmt: skip

    def test_no_stop_stands_where_a_period_a_session_or_a_day_changes(self):
        four, midnight, london = 1689062400000, 1689026400000, 1689055200000
        for t in (four, midnight, london):  # 08:00 UTC, 22:00 UTC, 06:00 UTC
            self.assertTrue(levels.edge("5m", t), t)
        self.assertFalse(levels.edge("5m", london + 5 * MIN))
        self.assertFalse(levels.edge("1h", london), "no kill zones are drawn there")
        self.assertTrue(levels.edge("1d", 1688947200000))  # Monday 00:00 UTC
        self.assertFalse(levels.edge("1d", 1688947200000 + 1440 * MIN))


if __name__ == "__main__":
    unittest.main()
