"""A forward trade's exit (the trader, 2026-10-19: "if the trade is open, still running, never close it. It will close
itself ... a wick is enough for the entry, stop loss, or take profit ... it's important to know the timing and to know the
price"). No time exit: a trade runs until a minute's wick reaches its stop or its target. The detector stamps an exit with
the open of the 5m candle it fell in: the server puts it on its 1m minute, and the detector's next run does not take it back.
Run with: npm run test:server"""

import json
import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

backtest_store = base.server.backtest_store
position_result = base.server.position_result
AT = 1791099300000
M = 60000
SHORT = {
    "id": "live|SOL|L1|1|-1",
    "coin": "SOL",
    "tf": "5m",
    "side": -1,
    "kz": "London",
    "setup": "After London: London high or low reversal, 5m entry",
    "orderAt": AT,
    "touchAt": AT - 30 * M,
    "entry": 100.0,
    "stop": 101.0,
    "target": 98.5,
    "facts": [],
}


def flat(i, lo=99.6, hi=100.4):
    return [AT + i * M, 100, hi, lo, 100, 1]


HERE = os.path.dirname(os.path.abspath(__file__))


class TheForwardSettleIsTheStrictPlayer(unittest.TestCase):
    """Task 2.10: the forward test settles a trade with the same strict player as the backtest (position_result.play_strict), held to
    every case of tests/fixtures/position-play-strict-cases.json that a forward order can be: a market entry at its order (live
    state "active") or a limit that waits (live state "entry"), with a target price."""

    def test_every_strict_case_a_forward_order_can_be(self):
        with open(
            os.path.join(HERE, "fixtures", "position-play-strict-cases.json"),
            encoding="utf-8",
        ) as f:
            data = json.load(f)
        base_ms, seen = data["base"], 0
        for case in data["cases"]:
            tr = case["trade"]
            if {"targetR", "expiresAt", "cancelOnTarget"} & set(tr):
                continue  # order rules no forward trade has
            seen += 1
            with self.subTest(case["name"]):
                rows = [
                    [base_ms + int(r[0]) * M, r[1], r[2], r[3], r[4], 1.0]
                    for r in case["rows"]
                ]
                holes = [[base_ms + a * M, base_ms + b * M] for a, b in case["holes"]]
                f = {
                    "side": tr["side"],
                    "entry": tr["entry"],
                    "stop": tr["stop"],
                    "target": tr["target"],
                    "orderAt": base_ms + int(round(tr["entryTime"] * M)),
                    "live": {"state": "active" if tr.get("market") else "entry"},
                }
                got = backtest_store.outcome_from_minutes(
                    f, rows, rows[-1][0], data["tick"], holes
                )
                want = case["expect"]
                if want["exit"] in ("stop", "target"):
                    self.assertEqual(
                        (got["exit"], got["at"], got["R"]),
                        (want["exit"], base_ms + want["at"] * M, want["R"]),
                    )
                elif want["exit"] == "no trade":
                    self.assertEqual(got["exit"], "no trade")
                elif want["exit"] == "open":
                    self.assertEqual(got["exit"], None)  # filled, still running
                else:  # not triggered, or a hole before it was decided: nothing is said
                    self.assertTrue(got is None or got["exit"] is None, got)
        self.assertGreaterEqual(seen, 15)

    def test_the_tick_is_the_smallest_step_of_the_prices(self):
        tick_of_rows = base.server.position_result.tick_of_rows
        self.assertEqual(
            tick_of_rows(
                [[0, 100, 100.4, 99.6, 100.1], [1, 100.1, 100.3, 100.05, 100.2]]
            ),
            0.05,
        )
        self.assertEqual(tick_of_rows([]), 0)

    def test_a_wick_that_only_touches_the_target_does_not_end_it(self):
        rows = [
            flat(0),
            [AT + M, 100, 100.2, 98.5, 100.1, 1],
        ]  # touches 98.5, never trades through
        self.assertEqual(
            backtest_store.outcome_from_minutes(SHORT, rows, AT + 2 * M, 0.01)["exit"],
            None,
        )


class Exits(unittest.TestCase):
    def setUp(self):
        self.dir = base.server.shared.REVIEWS_DIR
        os.makedirs(self.dir, exist_ok=True)
        for f in os.listdir(self.dir):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(self.dir, f))

    def test_no_time_exit_a_trade_runs_until_a_wick_reaches_its_stop_or_target(self):
        rows = [flat(i) for i in range(0, 60 * 60)]  # 60 hours inside the range
        self.assertEqual(
            backtest_store.outcome_from_minutes(
                SHORT, rows, AT + 60 * 3600 * 1000, 0.01
            )["exit"],
            None,
        )
        rows.append(
            [AT + 3600 * M, 100, 100.2, 98.49, 100.1, 1]
        )  # a wick reaches the target 60 hours in, the close does not
        got = backtest_store.outcome_from_minutes(
            SHORT, rows, AT + 61 * 3600 * 1000, 0.01
        )
        self.assertEqual(
            (got["exit"], got["at"], got["R"]), ("target", AT + 3600 * M, 1.5)
        )

    def test_the_exit_goes_on_its_minute_and_the_next_import_keeps_it(self):
        five = dict(
            SHORT,
            live={"state": "closed", "since": AT},
            result={"exit": "target", "R": 1.5, "at": AT},
        )  # stamped at 16:00
        backtest_store.import_backtest_trades(self.dir, [five], source="live")
        rows = [flat(0), flat(1), [AT + 2 * M, 100, 100.1, 98.4, 98.6, 1]]
        self.assertEqual(
            backtest_store.place_exits(self.dir, lambda c, a, b: rows, now=AT + 10 * M),
            [five["id"]],
        )
        (f,) = [
            x for x in backtest_store.backtest_trades(self.dir) if x["id"] == five["id"]
        ]
        self.assertEqual(
            (f["result"]["at"], f["result"]["at5"], f["result"]["minute"]),
            (AT + 2 * M, AT, True),
        )
        backtest_store.import_backtest_trades(
            self.dir, [five], source="live"
        )  # the detector says 16:00 again
        (f,) = [
            x for x in backtest_store.backtest_trades(self.dir) if x["id"] == five["id"]
        ]
        self.assertEqual(f["result"]["at"], AT + 2 * M)
        self.assertEqual(
            backtest_store.place_exits(self.dir, lambda c, a, b: rows, now=AT + 10 * M),
            [],
        )  # once

    def test_a_time_exit_of_the_detector_ends_nothing(self):
        timed = dict(
            SHORT,
            live={"state": "closed", "since": AT},
            result={"exit": "time", "R": 0.4, "at": AT + 36 * 3600 * 1000},
        )
        backtest_store.import_backtest_trades(self.dir, [timed], source="live")
        (f,) = backtest_store.backtest_trades(self.dir)
        self.assertEqual((f["result"], f["live"]["state"]), (None, "active"))


if __name__ == "__main__":
    unittest.main()


class AStopEntry(unittest.TestCase):
    """position_result.play_strict(stop_entry=True): a sell stop fills when a minute touches its price from above, at the worse of
    its price and the minute's open, and plays as any fill after."""

    def test_a_sell_stop_fills_on_the_touch_at_its_price_or_the_open_below_it(self):
        M = 60000
        rows = [
            (0, 101.0, 101.5, 100.5, 101.0),  # above the order: no fill
            (M, 100.6, 100.8, 99.9, 100.0),  # touches 100.0 from above: filled at 100.0
            (
                2 * M,
                100.0,
                100.1,
                98.9,
                99.0,
            ),  # the target 99.0 (1R) traded through by a tick
        ]
        got = position_result.play_strict(
            rows, -1, 0, 100.0, 101.0, None, False, (), 0.1, 1.0, stop_entry=True
        )
        self.assertEqual((got["exit"], got["R"], got["at"]), ("target", 1.0, 2 * M))
        gap = [
            (0, 99.5, 99.6, 97.8, 98.2)
        ]  # opens below the order: filled at the open, worse for a short
        got = position_result.play_strict(
            gap, -1, 0, 100.0, 101.0, None, False, (), 0.1, 1.0, stop_entry=True
        )
        self.assertEqual(
            got["exit"], "target"
        )  # filled at 99.5, risk 1.5, the target 98.0 reached by a tick in the same minute
        self.assertEqual(got["R"], 1.0)

    def test_without_it_the_same_order_is_a_limit_as_before(self):
        rows = [(0, 101.0, 101.5, 100.5, 101.0)]
        got = position_result.play_strict(
            rows, -1, 0, 100.0, 101.5, None, False, (), 0.1, 1.0
        )
        self.assertNotEqual(
            got["exit"], "not triggered"
        )  # a sell limit at 100.0 fills on a trade above it
