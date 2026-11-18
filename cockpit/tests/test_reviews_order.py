"""When the order was set (the trader, 2026-10-13: "back to entry ... goes back to where i opened the chart initialy but
that's not accurate ... make the system/claude smart and aware and i can adjust it"): the order moment is what the line of
moments and Claude's facts read to. The trade itself starts at its position and fills where the position fills.
Run with: npm run test:server"""

import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

import reviews_claude
import reviews_replies
import reviews_eyes as E
import reviews_clock
import reviews_moments
from test_reviews_eyes import MIN, flat, utc, with_bar

server = base.server


class Reading(unittest.TestCase):
    """A London sell on Monday 5 Oct 2026, 09:35 Berlin: Asia made its high at 121.27 (05:40), London traded 0.08 above it
    at 09:05, the 5m change of character down closed at 09:20, the sell at 121.2 filled at 09:36."""

    def setUp(self):
        self.at = at = utc(2026, 10, 5, 7, 35)
        rows = flat(utc(2026, 10, 4, 15), at + 200 * MIN, 121.0)
        rows = with_bar(rows, utc(2026, 10, 5, 3, 40), 121.0, 121.27, 121.0, 121.1)
        rows = with_bar(rows, at - 35 * MIN, 121.0, 121.1, 121.0, 121.1)  # 09:00
        rows = with_bar(rows, at - 31 * MIN, 121.1, 121.22, 121.1, 121.2)  # 09:04
        rows = with_bar(rows, at - 30 * MIN, 121.2, 121.35, 121.2, 121.3)  # 09:05
        rows = with_bar(rows, at + MIN, 121.2, 121.21, 121.19, 121.2)  # 09:36: the fill
        self.rows = rows
        self.trade = {
            "id": "x",
            "coin": "SOL",
            "tf": "5m",
            "side": -1,
            "entryTime": at,
            "entry": 121.2,
            "stop": 121.4,
            "target": 120.85,
            "source": "mine",
        }
        self.market = {
            "state": {
                "at": at,
                "rows": [
                    {"tf": "1d", "swing": 1, "internal": 1, "ema": 1},
                    {"tf": "4h", "swing": -1, "internal": -1, "ema": -1},
                    {"tf": "1h", "swing": -1, "internal": -1, "ema": -1},
                    {"tf": "15m", "swing": -1, "internal": -1, "ema": 0},
                    {"tf": "5m", "swing": -1, "internal": -1, "ema": -1},
                ],
            },
            "1d": {
                "events": [
                    {
                        "id": "period|1d|x",
                        "layer": "period",
                        "kind": "period",
                        "drawnAt": utc(2026, 10, 4),
                        "knownAt": utc(2026, 10, 5),
                        "high": 121.27,
                        "low": 120.5,
                    }
                ]
            },
            "5m": {
                "events": [
                    {
                        "id": "internal|5m|a|-1",
                        "layer": "internal",
                        "kind": "choch",
                        "drawnAt": at - 20 * MIN,
                        "knownAt": at - 15 * MIN,
                        "dir": -1,
                        "level": 121.05,
                    },
                    {
                        "id": "fvg|5m|b|-1",
                        "layer": "fvg",
                        "kind": "fvg",
                        "drawnAt": at - 25 * MIN,
                        "knownAt": at - 10 * MIN,
                        "dir": -1,
                        "lo": 121.15,
                        "hi": 121.25,
                    },
                ]
            },
        }

    def test_unset_it_is_the_positions_start(self):
        self.assertEqual(reviews_clock.order_at(self.trade), self.at)
        self.assertEqual(
            reviews_clock.order_at(dict(self.trade, orderAt=None)), self.at
        )
        self.assertEqual(
            reviews_clock.order_at(dict(self.trade, orderAt=True)), self.at
        )  # never a flag taken for a minute
        self.assertEqual(
            reviews_clock.order_at(dict(self.trade, orderAt=self.at - 10 * MIN)),
            self.at - 10 * MIN,
        )

    def test_the_fill_is_the_first_touch_from_the_order(self):
        self.assertEqual(
            E.fill_at(self.trade, self.rows), self.at + MIN
        )  # 09:36, the bar at 121.21
        self.assertEqual(
            E.fill_at(self.trade, self.rows, self.at + 5 * MIN), None
        )  # flat at 121 after it: never again
        far = dict(self.trade, entry=130.0)
        self.assertIsNone(E.fill_at(far, self.rows))

    def test_the_line_says_when_the_order_was_set_and_keeps_the_trade_at_its_position(
        self,
    ):
        trade = dict(self.trade, orderAt=self.at - 10 * MIN)
        line = reviews_moments.moments(trade, {}, self.rows, {}, self.market)
        mine = [
            (m["clock"], m["text"])
            for m in line
            if m["kind"] == "trade" and m["part"] == "entry"
        ]
        self.assertIn(("09:25", "You set the order"), mine)
        self.assertIn(("09:35", "You sold"), mine)
        # unset: no line of its own
        self.assertNotIn(
            "You set the order",
            [
                m["text"]
                for m in reviews_moments.moments(
                    self.trade, {}, self.rows, {}, self.market
                )
            ],
        )
        # the facts for Claude name both
        facts = E.surroundings(trade, {}, self.rows, {}, self.market)
        self.assertEqual(
            (facts["entry"], facts["orderSet"]), ("Mon 5 Oct 09:35", "Mon 5 Oct 09:25")
        )

    def test_what_came_while_the_order_waited_is_never_before_it(self):
        # the stress run of 2026-10-13 (CRV): "Volume 17.1 times the usual" was said before the trade, 16 minutes after the order
        order = self.at - 30 * MIN
        rows = [list(r) for r in self.rows]
        for r in rows:
            if (
                r[0] == self.at - 15 * MIN
            ):  # 09:20, between the order and the position's start
                r[5] = 500
        line = reviews_moments.moments(
            dict(self.trade, orderAt=order), {}, rows, {}, self.market
        )
        loud = [m for m in line if m["kind"] == "volume"]
        self.assertTrue(loud)  # the candle is said
        self.assertTrue(
            all(m["part"] != "before" or m["t"] <= order for m in loud), loud
        )

    def test_claude_offers_the_order_moment_and_the_trade_head_carries_it(self):
        got = reviews_replies.parse_reply(
            "Your fib runs to the 08:31 low.\nDO: order | 08:32 | after the 08:31 low",
            self.at,
        )
        self.assertEqual(
            got["actions"],
            [
                {
                    "do": "order",
                    "label": "after the 08:31 low",
                    "time": reviews_clock.moment_of("08:32", self.at),
                }
            ],
        )
        self.assertEqual(
            reviews_replies.parse_reply("DO: order | soon | x", self.at)["actions"], []
        )  # no minute, no offer
        head = reviews_claude._head(
            dict(self.trade, orderAt=self.at - 10 * MIN, name="x")
        )
        self.assertEqual(head["orderSet"], "2026-10-05 07:25 UTC")
        self.assertNotIn("orderSet", reviews_claude._head(dict(self.trade, name="x")))


MINE = {
    "source": "mine",
    "coin": "ALGO",
    "tf": "5m",
    "side": 1,
    "entry": 0.2,
    "stop": 0.19,
    "target": 0.22,
    "entryTime": 1791145200000,
}


class Store(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        for f in os.listdir(server.shared.REVIEWS_DIR):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(server.shared.REVIEWS_DIR, f))
        self.t = self.api.call("POST", "/api/reviews/trades", MINE)[1]["trade"]

    def update(self, **changes):
        return self.api.call(
            "POST",
            "/api/reviews/trades/update",
            {"id": self.t["id"], "changes": changes},
        )

    def test_the_order_is_a_minute_within_a_day_and_none_takes_it_back(self):
        at = MINE["entryTime"]
        status, got = self.update(orderAt=at - 30 * MIN)
        self.assertEqual(status, 200, got)
        self.assertEqual(got["trade"]["orderAt"], at - 30 * MIN)
        for bad in (at + 1234, at + 25 * 60 * MIN, "09:30", True):
            self.assertEqual(self.update(orderAt=bad)[0], 400, bad)
        status, got = self.update(orderAt=None)
        self.assertNotIn("orderAt", got["trade"])
        # a position moved by more than a day leaves its order behind
        self.update(orderAt=at - 30 * MIN)
        got = self.update(entryTime=at + 2 * 24 * 60 * MIN)[1]["trade"]
        self.assertNotIn("orderAt", got)
        # moved a little, it keeps it
        self.update(orderAt=at + 2 * 24 * 60 * MIN - 5 * MIN)
        got = self.update(entryTime=at + 2 * 24 * 60 * MIN + 5 * MIN)[1]["trade"]
        self.assertEqual(got["orderAt"], at + 2 * 24 * 60 * MIN - 5 * MIN)

    def test_the_order_must_fill_where_the_position_fills(self):
        at = MINE["entryTime"]
        # the minutes: flat at 0.21, a dip to the entry 0.2 at the position's start plus 3, and an earlier one 20 before it
        rows = [
            [t, 0.21, 0.21, 0.21, 0.21, 1]
            for t in range(at - 60 * MIN, at + 60 * MIN, MIN)
        ]
        rows = with_bar(rows, at + 3 * MIN, 0.205, 0.205, 0.2, 0.205)
        rows = with_bar(rows, at - 20 * MIN, 0.205, 0.205, 0.199, 0.205)

        class Fake:
            def get(self, *a, **k):
                return {"candles": rows}

        keep = server.market_candles.has_history, server.market_candles.candles
        server.market_candles.has_history, server.market_candles.candles = (
            (lambda: True),
            (lambda: Fake()),
        )
        try:
            self.assertEqual(
                self.update(orderAt=at - 10 * MIN)[0], 200
            )  # 10 before: the next touch is the position's
            self.assertEqual(
                self.update(orderAt=at + 2 * MIN)[0], 200
            )  # in the candle, before the fill
            status, got = self.update(orderAt=at + 5 * MIN)
            self.assertEqual(status, 400)
            self.assertIn("The position filled at", got["error"])
            status, got = self.update(
                orderAt=at - 30 * MIN
            )  # it would have filled at the earlier dip
            self.assertEqual(status, 400)
            self.assertIn("before the position starts", got["error"])
        finally:
            server.market_candles.has_history, server.market_candles.candles = keep

    def test_a_rules_setup_keeps_its_own_moment(self):
        rules = reviews_claude  # noqa: F841 (the store refuses before any reading)
        import reviews_store
        import reviews_files

        with self.assertRaises(reviews_files.StoreError):
            reviews_store._apply(
                dict(self.t, source="rules"), {"orderAt": MINE["entryTime"]}
            )


if __name__ == "__main__":
    unittest.main()
