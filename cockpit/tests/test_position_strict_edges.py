"""TEST-AUDIT-1: the strict player's edges no test reached. Machine-made mutants of server/position_result.py
(autolab/tools/mutate.js) survived the server tests in three places: the holes around the entry's minute (blind_from),
a minute that opens exactly at the order's price, and the best price a waiting order saw over more than one minute
(cancel_on_target). Each case fails on those mutants and passes on the real file (autolab/notes/test-audit-1.md)."""

import test_server as base  # noqa: F401  (the shared server setup: never the real cockpit/data)

import unittest

import position_result as P

MIN = 60000
T0 = 1_700_000_040_000  # a whole minute
TICK = 0.5


def row(i, o, h, lo, c):
    return [T0 + i * MIN, o, h, lo, c, 1]


def strict(rows, side, entry, stop, target, **kw):
    kw.setdefault("cancel_on_target", False)
    return P.play_strict(
        rows, side, T0, entry, stop, target, False, (), TICK, None, **kw
    )


class BlindFrom(unittest.TestCase):
    def test_a_hole_that_ends_the_minute_before_the_entry_is_wholly_before_it(self):
        self.assertIsNone(P.blind_from([[T0 - 3 * MIN, T0 - MIN]], T0))
        self.assertEqual(
            P.blind_from([[T0 - 3 * MIN, T0]], T0),
            T0,
            "a hole that holds the entry's minute is blind from it",
        )

    def test_an_entry_inside_a_minute_reads_the_hole_of_its_own_minute(self):
        self.assertEqual(P.blind_from([[T0, T0]], T0 + 30000), T0)

    def test_of_several_holes_the_first_after_the_entry_counts_in_any_order(self):
        later, sooner = [T0 + 10 * MIN, T0 + 11 * MIN], [T0 + 3 * MIN, T0 + 4 * MIN]
        self.assertEqual(P.blind_from([later, sooner], T0), T0 + 3 * MIN)
        self.assertEqual(P.blind_from([sooner, later], T0), T0 + 3 * MIN)

    def test_the_player_says_unknown_from_the_first_hole_not_a_later_one(self):
        rows = [
            row(0, 100, 100.2, 99, 100),
            row(1, 100, 100.2, 99.8, 100),
            row(5, 100, 111, 99.8, 110),
        ]
        got = P.play_strict(
            rows,
            1,
            T0,
            99.5,
            95,
            110,
            False,
            [[T0 + 4 * MIN, T0 + 4 * MIN], [T0 + 2 * MIN, T0 + 3 * MIN]],
            TICK,
            None,
        )
        self.assertEqual(got["exit"], "unknown")
        self.assertEqual(got["from"], T0 + 2 * MIN)


class OpenAtThePrice(unittest.TestCase):
    """A minute that opens exactly at a limit's price and trades through it fills at the price, not on a gap: its
    target counts from the next minute only."""

    def test_a_buy_limit(self):
        rows = [row(0, 100, 110.6, 99.5, 100), row(1, 100, 100.2, 94, 95)]
        got = strict(rows, 1, 100, 95, 110)
        self.assertEqual((got["exit"], got["R"]), ("stop", -1.0))

    def test_a_sell_limit(self):
        rows = [row(0, 100, 100.5, 89.4, 100), row(1, 100, 106, 99.8, 105)]
        got = strict(rows, -1, 100, 105, 90)
        self.assertEqual((got["exit"], got["R"]), ("stop", -1.0))

    def test_a_sell_stop_entry(self):
        rows = [row(0, 100, 100.2, 89.4, 99), row(1, 99, 106, 98.8, 105)]
        got = strict(rows, -1, 100, 105, 90, stop_entry=True)
        self.assertEqual((got["exit"], got["R"]), ("stop", -1.0))


class TargetFromTheFillMinute(unittest.TestCase):
    def test_a_limit_filled_on_a_gap_counts_its_target_in_the_fill_minute(self):
        # a buy limit at 100: the minute opens at 99 (a gap through it) and fills there, then trades 110.6 (the target
        # 110 by more than a tick) in the same minute. The next minute would stop it. R on the typed risk: 11 over 5
        rows = [row(0, 99, 110.6, 98.5, 110), row(1, 110, 110.2, 94, 95)]
        got = strict(rows, 1, 100, 95, 110)
        self.assertEqual((got["exit"], got["R"], got["mins"]), ("target", 2.2, 0))


class CancelOnTarget(unittest.TestCase):
    """The best price from the order to the minute before the fill is the best of every waiting minute, not the last."""

    def test_a_buy_limit_whose_target_traded_two_minutes_before_the_fill(self):
        rows = [
            row(0, 105, 111, 104, 106),
            row(1, 106, 105.5, 101, 104),
            row(2, 104, 104.5, 99, 100),
            row(3, 100, 111, 99.8, 110),
        ]
        got = strict(rows, 1, 100, 95, 110, cancel_on_target=True)
        self.assertEqual(got["exit"], "cancelled")

    def test_a_sell_limit_whose_target_traded_two_minutes_before_the_fill(self):
        rows = [
            row(0, 95, 96, 89, 94),
            row(1, 94, 99, 94.5, 96),
            row(2, 96, 101, 95.5, 100),
            row(3, 100, 100.2, 89, 90),
        ]
        got = strict(rows, -1, 100, 105, 90, cancel_on_target=True)
        self.assertEqual(got["exit"], "cancelled")

    def test_without_the_rule_asked_the_same_order_is_played(self):
        rows = [
            row(0, 105, 111, 104, 106),
            row(1, 106, 105.5, 101, 104),
            row(2, 104, 104.5, 99, 100),
            row(3, 100, 111, 99.8, 110),
        ]
        got = P.play_strict(rows, 1, T0, 100, 95, 110, False, (), TICK, None)
        self.assertEqual(got["exit"], "target")


if __name__ == "__main__":
    unittest.main()
