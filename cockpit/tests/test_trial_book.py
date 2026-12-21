"""The Blind Trial's accounts (tools/trial_book.py): hand-made lists of trades give the passes and the fails a hand count
gives, under his rules (server/live_guard.py) and Kraken's three limits (server/trader_book.py). Each rule in its own
list: one trade at a time, his day stop of 1R, 5 trades a day, 3 a side, the risk halved after -3 percent, his hours on
the days the US and Europe change clocks on different dates, and his Berlin day against Kraken's firm day at 00:30 UTC.
Two trades of the same minute: a fixed order picks one, the same every time. Run with: npm run test:server"""

import datetime as dt
import os
import sys
import unittest
from zoneinfo import ZoneInfo

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools")
)
import trial_book  # noqa: E402

BERLIN = ZoneInfo("Europe/Berlin")
MIN = 60000
ACCOUNT = {"riskPct": 1.0, "targetPct": 10.0, "floorPct": -6.0, "dayLossPct": 3.0}


def at(y, m, d, hh, mm=0):
    """A Berlin wall clock time, in ms."""
    return int(dt.datetime(y, m, d, hh, mm, tzinfo=BERLIN).timestamp() * 1000)


def trade(t, r, coin="BTC", side=1, held=30, rank=None):
    """A trade entered at t that ends `held` minutes later at r R. The id starts with the market's rank in his list."""
    k = (
        ["BTC", "ETH", "SOL", "XRP", "DOGE", "ADA", "LTC"].index(coin)
        if rank is None
        else rank
    )
    return {
        "id": f"{k:02d}|{coin}|{t}|s",
        "coin": coin,
        "side": side,
        "orderAt": t,
        "entry": 100.0,
        "stop": 99.0 if side == 1 else 101.0,
        "target": 102.0 if side == 1 else 98.0,
        "result": {"R": r, "at": t + held * MIN},
    }


def play(trades, rules, account=ACCOUNT):
    return trial_book.real(trades, account, rules, draw=0)


class TradeBookByHand(unittest.TestCase):
    def test_five_wins_pass_one_account(self):
        trades = [trade(at(2026, 1, 5 + d, 10), 2.0) for d in range(5)]
        got = play(trades, {"oneAtATime": True})
        self.assertEqual((got["real"]["passed"], got["real"]["failed"]), (1, 0))
        self.assertEqual(got["real"]["accounts"][0]["equityPct"], 10.0)

    def test_six_losses_on_six_days_end_at_the_floor(self):
        trades = [trade(at(2026, 1, 5 + d, 10), -1.0) for d in range(6)]
        got = play(trades, {"oneAtATime": True, "dayStopR": 1, "fitLimits": False})
        self.assertEqual((got["real"]["passed"], got["real"]["failed"]), (0, 1))
        self.assertEqual(got["real"]["accounts"][0]["endedBy"], "floor")
        # with the bodyguard's fit to the firm's limits (on unless set false), the sixth loss is never taken: it would
        # touch the floor. The account stays open at -5 percent, neither passed nor failed
        got = play(trades, {"oneAtATime": True, "dayStopR": 1})
        self.assertEqual(
            (got["real"]["passed"], got["real"]["failed"], got["real"]["unfinished"]),
            (0, 0, 1),
        )
        self.assertEqual(got["proof"]["refused"], {"floor": 1})

    def test_day_stop_of_1r_refuses_the_rest_of_the_berlin_day(self):
        trades = [
            trade(at(2026, 1, 6, 9), -1.0),
            trade(at(2026, 1, 6, 11), 2.0),
            trade(at(2026, 1, 7, 9), 2.0),
        ]
        got = play(trades, {"dayStopR": 1})
        self.assertEqual(got["proof"]["refused"], {"dayStop": 1})
        self.assertEqual(got["proof"]["dayStops"], 1)
        self.assertEqual(got["real"]["taken"], 2)

    def test_five_a_day(self):
        trades = [
            trade(at(2026, 1, 6, 9 + h), 0.5, side=1 if h % 2 else -1) for h in range(6)
        ]
        got = play(trades, {"maxDay": 5})
        self.assertEqual(got["proof"]["refused"], {"maxDay": 1})
        self.assertEqual(got["real"]["taken"], 5)

    def test_three_a_side(self):
        trades = [trade(at(2026, 1, 6, 9 + h), 0.5) for h in range(4)]
        got = play(trades, {"maxSide": 3})
        self.assertEqual(got["proof"]["refused"], {"maxSide": 1})
        self.assertEqual(got["real"]["taken"], 3)

    def test_risk_halved_from_minus_3_percent(self):
        trades = [trade(at(2026, 1, 5 + d, 10), -1.0) for d in range(4)]
        got = play(trades, {"halfAtPct": -3})
        risks = [t["riskPct"] for t in got["real"]["accounts"][0]["trades"]]
        self.assertEqual(risks, [1.0, 1.0, 1.0, 0.5])
        self.assertEqual(got["real"]["accounts"][0]["equityPct"], -3.5)

    def test_one_at_a_time_and_two_markets_in_the_same_minute(self):
        t = at(2026, 1, 6, 10)
        trades = [trade(t, 2.0, coin="ETH"), trade(t, -1.0, coin="BTC")]
        a = play(trades, {"oneAtATime": True})
        b = play(list(reversed(trades)), {"oneAtATime": True})
        # his list's order decides: BTC before ETH, whatever order the list came in
        self.assertEqual(a["real"]["accounts"][0]["trades"][0]["coin"], "BTC")
        self.assertEqual(a["proof"]["refused"], {"open": 1})
        self.assertEqual(a, b)

    def test_his_hours_on_the_weeks_the_clocks_change_apart(self):
        # 9 March 2026: the US changed its clock on the 8th, Europe on the 29th. Berlin is UTC+1, so 08:00 is 07:00 UTC
        utc = lambda *a: int(dt.datetime(*a, tzinfo=dt.timezone.utc).timestamp() * 1000)  # noqa: E731
        trades = [
            trade(utc(2026, 3, 9, 6, 59), 0.5),  # 07:59 Berlin: refused
            trade(utc(2026, 3, 9, 7, 0), 0.5),  # 08:00 Berlin: taken
            trade(utc(2026, 3, 9, 20, 59), 0.5),  # 21:59 Berlin: taken
            trade(utc(2026, 3, 9, 21, 0), 0.5),  # 22:00 Berlin: refused
            # 30 March 2026: Berlin is UTC+2, 08:00 is 06:00 UTC
            trade(utc(2026, 3, 30, 5, 59), 0.5),  # 07:59 Berlin: refused
            trade(utc(2026, 3, 30, 6, 0), 0.5),  # 08:00 Berlin: taken
        ]
        got = play(trades, {"hours": {"from": "08:00", "to": "22:00"}})
        marks = trial_book._book(
            trades, ACCOUNT, {"hours": {"from": "08:00", "to": "22:00"}}, 1
        )["marks"]
        self.assertEqual(
            [marks[t["id"]]["book"] for t in trades],
            ["left", True, True, "left", "left", True],
        )
        self.assertEqual(got["proof"]["refused"], {"hours": 3})

    def test_his_berlin_day_against_the_firms_day(self):
        # a loss at 23:00 Berlin, then a trade at 00:10 Berlin: a new Berlin day for his day stop, while Kraken's day
        # (from 00:30 UTC, 01:30 Berlin in winter) is still the same
        trades = [
            trade(at(2026, 1, 6, 23), -1.0, held=10),
            trade(at(2026, 1, 7, 0, 10), 2.0, held=10),
        ]
        got = play(trades, {"dayStopR": 1})
        self.assertEqual(got["real"]["taken"], 2)
        # Kraken's daily loss: three losses in one firm day (22:00, 23:50 and 00:20 UTC) end the account at -3 percent
        utc = lambda *a: int(dt.datetime(*a, tzinfo=dt.timezone.utc).timestamp() * 1000)  # noqa: E731
        firm = [
            trade(utc(2026, 1, 6, 22, 0), -1.0, held=5),
            trade(utc(2026, 1, 6, 23, 50), -1.0, held=5),
            trade(utc(2026, 1, 7, 0, 20), -1.0, held=5),
        ]
        got = play(firm, {"fitLimits": False})
        self.assertEqual(got["real"]["accounts"][0]["endedBy"], "dayLoss")
        # the same three losses across the firm's turn at 00:30 UTC: two days, the account goes on
        moved = firm[:2] + [trade(utc(2026, 1, 7, 0, 40), -1.0, held=5)]
        got = play(moved, {"fitLimits": False})
        self.assertIsNone(got["real"]["accounts"][0]["endedBy"])

    def test_shuffled_orders_are_seeded_and_count_by_hand(self):
        trades = [trade(at(2026, 1, 5 + d, 10), 2.0) for d in range(5)]
        a = trial_book.shuffled(trades, ACCOUNT, {"oneAtATime": True}, runs=20, seed=3)
        b = trial_book.shuffled(trades, ACCOUNT, {"oneAtATime": True}, runs=20, seed=3)
        self.assertEqual(a, b)
        # every order of five wins passes once, on the fifth day: 4 days from the first entry
        self.assertEqual((a["passed"], a["failed"], a["runs"]), (20, 0, 20))
        self.assertEqual(a["daysToPass"]["p50"], 4.0)

    def test_the_drawn_trades_come_by_seed_never_by_result(self):
        trades = [
            trade(at(2026, 1, 5 + d, 10), 2.0 if d % 2 else -1.0) for d in range(10)
        ]
        a = trial_book.real(trades, ACCOUNT, {"oneAtATime": True}, draw=5, seed=1)[
            "proof"
        ]["drawn"]
        b = trial_book.real(trades, ACCOUNT, {"oneAtATime": True}, draw=5, seed=1)[
            "proof"
        ]["drawn"]
        c = trial_book.real(trades, ACCOUNT, {"oneAtATime": True}, draw=5, seed=2)[
            "proof"
        ]["drawn"]
        self.assertEqual(a, b)
        self.assertNotEqual([x["id"] for x in a], [x["id"] for x in c])
        self.assertEqual([x["orderAt"] for x in a], sorted(x["orderAt"] for x in a))


if __name__ == "__main__":
    unittest.main()
