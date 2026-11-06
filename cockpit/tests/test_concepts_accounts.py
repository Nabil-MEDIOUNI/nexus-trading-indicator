"""The account simulation on hand made sequences (research/autopsy/09_concepts, item s1.5). Every trade list here is written
by hand, the record it must give is written beside it, and research/autopsy/06_picks/accounts.py simulate(trades) is held
to it: the pass at exactly +10, the floor at exactly 6 under the start, the day stop from midnight Berlin in winter and in
summer time, one trade at a time, a trade past midnight counting to the day it was ordered, days per pass and fail, an
account still open at the end, the record by year. The longest losing streak and the deepest drop in R, computed by hand
in the test, are checked against research/autopsy/09_concepts/01_audit/accounts_extra.py.
Run with:  python -m unittest discover -s cockpit/tests -p "test_concepts_accounts.py"   (or npm run test:server)
Imports test_server first like every server test, so nothing here ever touches cockpit/data."""

import test_server  # noqa: F401  the convention of this folder, it points the server at a temporary journal

import datetime as dt
import importlib.util
import os
import unittest
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
AUTOPSY = os.path.join(HERE, "..", "research", "autopsy")
BERLIN = ZoneInfo("Europe/Berlin")
UTC = dt.timezone.utc
MIN = 60_000
DAY = 86_400_000


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


accounts = _load("picks_accounts", os.path.join(AUTOPSY, "06_picks", "accounts.py"))
extra = _load(
    "concepts_accounts_extra",
    os.path.join(AUTOPSY, "09_concepts", "01_audit", "accounts_extra.py"),
)


def berlin(y, m, d, hh=0, mm=0):
    """A Berlin clock time as ms UTC."""
    return int(dt.datetime(y, m, d, hh, mm, tzinfo=BERLIN).timestamp() * 1000)


def utc(y, m, d, hh=0, mm=0):
    return int(dt.datetime(y, m, d, hh, mm, tzinfo=UTC).timestamp() * 1000)


def trade(order_at, r, close_at=None, coin="BTC"):
    """One trade: ordered at order_at, closed at close_at (10 minutes later by default) with r."""
    return {
        "coin": coin,
        "orderAt": order_at,
        "result": {"R": r, "at": order_at + 10 * MIN if close_at is None else close_at},
    }


def run(start, rs, step=15 * MIN):
    """A run of trades with the given R values, one every step from start, each 10 minutes long."""
    return [trade(start + i * step, r) for i, r in enumerate(rs)]


class PassAndFloor(unittest.TestCase):
    def test_twenty_wins_of_half_an_r_pass_at_exactly_ten(self):
        # 2 March 2026 from 10:00 Berlin (04:00 New York), a win every 15 minutes, 10 minutes long
        start = berlin(2026, 3, 2, 10, 0)
        trades = run(start, [0.5] * 21)
        rec = accounts.simulate(trades)
        self.assertEqual(
            (rec["accounts"], rec["passed"], rec["failed"], rec["open"]), (2, 1, 0, 1)
        )
        self.assertEqual((rec["trades"], rec["won"], rec["winRate"]), (21, 21, 1.0))
        first, second = rec["list"]
        self.assertEqual(first["equity"], 10.0)
        self.assertEqual((first["trades"], first["won"]), (20, 20))
        self.assertIs(first["passed"], True)
        self.assertEqual(first["startAt"], trades[0]["orderAt"])
        self.assertEqual(first["endAt"], trades[19]["result"]["at"])
        self.assertEqual((first["peak"], first["low"]), (10.0, 0.0))
        # the next account starts on the next trade, the twenty first
        self.assertEqual(second["startAt"], trades[20]["orderAt"])
        self.assertEqual((second["equity"], second["trades"]), (0.5, 1))
        self.assertIsNone(second["endAt"])
        self.assertIsNone(second["passed"])

    def test_nineteen_wins_of_half_an_r_do_not_pass(self):
        rec = accounts.simulate(run(berlin(2026, 3, 2, 10, 0), [0.5] * 19))
        self.assertEqual((rec["passed"], rec["open"]), (0, 1))
        self.assertEqual(rec["list"][0]["equity"], 9.5)

    def test_six_losses_of_one_r_in_six_days_reach_the_floor(self):
        # 2 to 7 February 2026, one loss a day at 10:00 Berlin (04:00 New York), the sixth closes at 22:00
        trades = [trade(berlin(2026, 2, 2 + i, 10, 0), -1.0) for i in range(6)]
        trades[5]["result"]["at"] = berlin(2026, 2, 7, 22, 0)
        rec = accounts.simulate(trades)
        self.assertEqual(
            (rec["accounts"], rec["passed"], rec["failed"], rec["open"]), (1, 0, 1, 0)
        )
        acc = rec["list"][0]
        self.assertEqual(acc["equity"], -6.0)
        self.assertEqual((acc["trades"], acc["won"], acc["low"]), (6, 0, -6.0))
        self.assertIs(acc["passed"], False)
        self.assertEqual(acc["endAt"], trades[5]["result"]["at"])
        self.assertEqual(acc["days"], 5.5)
        self.assertEqual(rec["daysPerFail"], 5.5)
        self.assertIsNone(rec["daysPerPass"])
        self.assertEqual(rec["byYear"], {"2026": {"passed": 0, "failed": 1}})

    def test_five_losses_of_one_r_do_not_reach_the_floor(self):
        trades = [trade(berlin(2026, 2, 2 + i, 10, 0), -1.0) for i in range(5)]
        rec = accounts.simulate(trades)
        self.assertEqual((rec["failed"], rec["open"]), (0, 1))
        self.assertEqual(rec["list"][0]["equity"], -5.0)


class DayStop(unittest.TestCase):
    """Two losses of 0.5R on one Berlin day stop the day. The third trade that day is skipped, a trade after midnight
    Europe/Berlin is taken. Winter: midnight Berlin is 23:00 UTC (18:00 New York). Summer: 22:00 UTC (18:00 New York)."""

    def _day(self, y, m, d):
        trades = [
            trade(berlin(y, m, d, 23, 10), -0.5),
            trade(berlin(y, m, d, 23, 30), -0.5),
            trade(berlin(y, m, d, 23, 50), 1.5),  # skipped, the day is stopped
            trade(berlin(y, m, d + 1, 0, 10), 1.5),  # the next Berlin day, taken
        ]
        rec = accounts.simulate(trades)
        self.assertEqual(rec["trades"], 3)
        self.assertEqual(rec["list"][0]["equity"], 0.5)
        return trades

    def test_winter_time(self):
        trades = self._day(2026, 1, 15)
        self.assertEqual(trades[2]["orderAt"], utc(2026, 1, 15, 22, 50))
        self.assertEqual(trades[3]["orderAt"], utc(2026, 1, 15, 23, 10))

    def test_summer_time(self):
        trades = self._day(2026, 7, 15)
        self.assertEqual(trades[2]["orderAt"], utc(2026, 7, 15, 21, 50))
        self.assertEqual(trades[3]["orderAt"], utc(2026, 7, 15, 22, 10))

    def test_one_full_loss_stops_the_day_alone(self):
        start = berlin(2026, 5, 4, 10, 0)
        rec = accounts.simulate(run(start, [-1.0, 1.5, 1.5]))
        self.assertEqual(rec["trades"], 1)
        self.assertEqual(rec["list"][0]["equity"], -1.0)

    def test_half_a_loss_does_not_stop_the_day(self):
        start = berlin(2026, 5, 4, 10, 0)
        rec = accounts.simulate(run(start, [-0.5, 1.5, 1.5]))
        self.assertEqual(rec["trades"], 3)
        self.assertEqual(rec["list"][0]["equity"], 2.5)

    def test_a_win_between_two_half_losses_does_not_reset_the_day(self):
        # the day's loss sums the losses only, so 0.5R lost, 1.5R won and 0.5R lost again is 1R lost and the day stops
        start = berlin(2026, 5, 4, 10, 0)
        rec = accounts.simulate(run(start, [-0.5, 1.5, -0.5, 1.5]))
        self.assertEqual(rec["trades"], 3)
        self.assertEqual(rec["list"][0]["equity"], 0.5)


class OneTradeAtATime(unittest.TestCase):
    def test_a_trade_ordered_while_another_is_open_is_skipped(self):
        start = berlin(2026, 6, 1, 10, 0)
        trades = [
            trade(start, 1.5, start + 30 * MIN),  # open 10:00 to 10:30
            trade(start + 15 * MIN, -1.0),  # ordered at 10:15, skipped
            trade(start + 29 * MIN, -1.0),  # ordered at 10:29, skipped
            trade(start + 30 * MIN, 1.5),  # ordered at 10:30, the exact minute, taken
        ]
        rec = accounts.simulate(trades)
        self.assertEqual((rec["trades"], rec["won"]), (2, 2))
        self.assertEqual(rec["list"][0]["equity"], 3.0)

    def test_a_trade_past_midnight_counts_to_the_day_it_was_ordered(self):
        # 10 March 2026: a loss ordered 23:50 Berlin (18:50 New York) closes 00:10 on 11 March. It stops 10 March, not
        # 11 March, so a loss ordered 00:15 is taken and only then is 11 March stopped.
        trades = [
            trade(berlin(2026, 3, 10, 23, 50), -1.0, berlin(2026, 3, 11, 0, 10)),
            trade(berlin(2026, 3, 11, 0, 15), -1.0),  # taken, the new day
            trade(berlin(2026, 3, 11, 0, 40), 1.5),  # skipped, 11 March is stopped
        ]
        rec = accounts.simulate(trades)
        self.assertEqual(rec["trades"], 2)
        self.assertEqual(rec["list"][0]["equity"], -2.0)


class DaysAndYears(unittest.TestCase):
    def _pass(self, start, days):
        trades = run(start, [0.5] * 20, step=10 * MIN)
        trades[19]["result"]["at"] = start + int(days * DAY)
        return trades

    def test_days_per_pass_and_days_per_fail(self):
        # April 2026: a pass of exactly 2 days, a pass of exactly 4 days, a fail of exactly 5.5 days
        trades = self._pass(berlin(2026, 4, 6, 10, 0), 2) + self._pass(
            berlin(2026, 4, 10, 10, 0), 4
        )
        fail = [trade(berlin(2026, 4, 20 + i, 10, 0), -1.0) for i in range(6)]
        fail[5]["result"]["at"] = berlin(2026, 4, 25, 22, 0)
        rec = accounts.simulate(trades + fail)
        self.assertEqual((rec["passed"], rec["failed"], rec["open"]), (2, 1, 0))
        self.assertEqual([a["days"] for a in rec["list"]], [2.0, 4.0, 5.5])
        self.assertEqual(rec["daysPerPass"], 3.0)
        self.assertEqual(rec["daysPerFail"], 5.5)

    def test_a_pass_inside_one_day_counts_as_one_day(self):
        rec = accounts.simulate(run(berlin(2026, 4, 6, 10, 0), [0.5] * 20))
        self.assertEqual(rec["list"][0]["days"], 1)
        self.assertEqual(rec["daysPerPass"], 1.0)

    def test_an_account_open_at_the_end_is_neither_a_pass_nor_a_fail(self):
        rec = accounts.simulate(run(berlin(2026, 4, 6, 10, 0), [1.5, -0.5, 1.5]))
        self.assertEqual(
            (rec["accounts"], rec["passed"], rec["failed"], rec["open"]), (1, 0, 0, 1)
        )
        self.assertEqual((rec["trades"], rec["won"]), (3, 2))
        self.assertEqual(rec["list"][0]["equity"], 2.5)
        self.assertIsNone(rec["daysPerPass"])
        self.assertIsNone(rec["daysPerFail"])
        self.assertEqual(rec["byYear"], {})
        self.assertIsNone(rec["list"][0]["endAt"])

    def test_by_year_reads_the_berlin_year_of_the_close(self):
        # a fail in June 2025 and a pass whose last trade closes at 23:30 UTC on 31 December 2025, which is already
        # 00:30 on 1 January 2026 in Berlin (18:30 New York on 31 December), so it counts to 2026
        fail = [trade(berlin(2025, 6, 2 + i, 10, 0), -1.0) for i in range(6)]
        win = run(berlin(2025, 12, 31, 20, 0), [0.5] * 20, step=10 * MIN)
        win[19]["result"]["at"] = utc(2025, 12, 31, 23, 30)
        rec = accounts.simulate(fail + win)
        self.assertEqual((rec["passed"], rec["failed"]), (1, 1))
        self.assertEqual(
            rec["byYear"],
            {"2025": {"passed": 0, "failed": 1}, "2026": {"passed": 1, "failed": 0}},
        )

    def test_an_empty_list_and_trades_without_a_result(self):
        rec = accounts.simulate([])
        self.assertEqual((rec["accounts"], rec["trades"], rec["winRate"]), (0, 0, None))
        start = berlin(2026, 4, 6, 10, 0)
        no_result = [
            {"coin": "BTC", "orderAt": start, "result": None},
            {"coin": "BTC", "orderAt": start + MIN, "result": {"R": None, "at": start}},
            trade(start + 2 * MIN, 1.5),
        ]
        rec = accounts.simulate(no_result)
        self.assertEqual((rec["accounts"], rec["trades"]), (1, 1))
        self.assertEqual(rec["list"][0]["startAt"], start + 2 * MIN)


def streak_by_hand(rs):
    best, run_ = 0, 0
    for r in rs:
        if r < 0:
            run_ += 1
            if run_ > best:
                best = run_
        else:
            run_ = 0
    return best


def drop_by_hand(rs):
    total, high, worst = 0.0, 0.0, 0.0
    for r in rs:
        total += r
        if total > high:
            high = total
        if high - total > worst:
            worst = high - total
    return worst


class StreakAndDrop(unittest.TestCase):
    CASES = [
        # (sequence, longest losing streak, deepest drop in R)
        ([1.5, -1, -1, 1.5, -1, -1, -1, 1.5, 1.5], 3, 3.5),
        ([-1, -1], 2, 2.0),
        ([], 0, 0.0),
        ([1.5, 1.5], 0, 0.0),
        ([-1, 1.5, -1], 1, 1.0),
        ([1.5, 1.5, -1, -1, -1, -1, 1.5, -1, -1, -1, -1, -1, 1.5], 5, 7.5),
    ]

    def test_against_the_hand_computation(self):
        for rs, streak, drop in self.CASES:
            with self.subTest(rs=rs):
                self.assertEqual(streak_by_hand(rs), streak)
                self.assertEqual(drop_by_hand(rs), drop)
                self.assertEqual(extra.losing_streak(rs), streak)
                self.assertEqual(extra.deepest_drop(rs), drop)
                self.assertEqual(extra.streak_and_drop(rs), (streak, drop))

    def test_the_card_keys(self):
        self.assertEqual(
            extra.card_extras([1.5, -1, -1, 1.5, -1, -1, -1, 1.5, 1.5]),
            {"longestLosingStreak": 3, "deepestDropR": 3.5},
        )


if __name__ == "__main__":
    unittest.main()
