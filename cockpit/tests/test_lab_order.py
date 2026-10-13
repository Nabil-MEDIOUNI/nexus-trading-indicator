"""When the order was set (D130; the trader, 2026-10-13: "back to entry ... goes back to where i opened the chart initialy but
that's not accurate ... make the system/claude smart and aware and i can adjust it"): the order moment is what the checklist,
the line of moments and Claude's facts read to; the trade itself starts at its position and fills where the position fills.
Run with: npm run test:server"""

import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

import lab_checks as C
import lab_claude
import lab_eyes as E
import test_lab_checks as TC
from test_lab_eyes import MIN, with_bar

server = base.server


class Reading(unittest.TestCase):
    """The London sell of test_lab_checks (09:35, the 5m change of character down closed at 09:20, filled at 09:36)."""

    def setUp(self):
        c = TC.Checklist("test_ten_checks_in_the_order_of_the_rules")
        c.setUp()
        self.at, self.rows, self.trade, self.market = c.at, c.rows, c.trade, c.market

    def checks(self, **trade):
        return TC.by_key(
            C.checklist(dict(self.trade, **trade), {}, self.rows, {}, self.market)
        )

    def test_unset_it_is_the_positions_start_and_nothing_changes(self):
        self.assertEqual(E.order_at(self.trade), self.at)
        self.assertEqual(self.checks(), self.checks(orderAt=self.at))
        self.assertEqual(E.order_at(dict(self.trade, orderAt=None)), self.at)
        self.assertEqual(
            E.order_at(dict(self.trade, orderAt=True)), self.at
        )  # never a flag taken for a minute

    def test_the_fill_is_the_first_touch_from_the_order(self):
        self.assertEqual(
            E.fill_at(self.trade, self.rows), self.at + MIN
        )  # 09:36, the bar at 121.21
        self.assertEqual(
            E.fill_at(self.trade, self.rows, self.at + 5 * MIN), None
        )  # flat at 121 after it: never again
        far = dict(self.trade, entry=130.0)
        self.assertIsNone(E.fill_at(far, self.rows))

    def test_an_order_set_before_the_change_of_character_sees_no_trigger(self):
        # the knowledge stops at the order: the change of character closed at 09:20, an order at 09:15 never saw it
        c = self.checks(orderAt=self.at - 20 * MIN)
        self.assertFalse(c["trigger"]["ok"])
        self.assertEqual(
            c["trigger"]["fact"],
            "No 5m change of character or break of structure down after the sweep",
        )
        self.assertEqual(
            c["timing"]["fact"], "London, 75 minutes in"
        )  # its minute in the killzone
        # an order in the entry candle, two minutes after its open (JTO 10 Oct: "the fib runs to the 08:31 low")
        c = self.checks(orderAt=self.at + 2 * MIN)
        self.assertEqual(
            c["trigger"]["fact"],
            "5m change of character down, closed at 09:20, 17 minutes before the entry",
        )

    def test_the_line_says_when_the_order_was_set_and_keeps_the_trade_at_its_position(
        self,
    ):
        trade = dict(self.trade, orderAt=self.at - 10 * MIN)
        line = E.moments(trade, {}, self.rows, {}, self.market)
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
            [m["text"] for m in E.moments(self.trade, {}, self.rows, {}, self.market)],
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
        line = E.moments(dict(self.trade, orderAt=order), {}, rows, {}, self.market)
        loud = [m for m in line if m["kind"] == "volume"]
        self.assertTrue(loud)  # the candle is said
        self.assertTrue(
            all(m["part"] != "before" or m["t"] <= order for m in loud), loud
        )

    def test_claude_offers_the_order_moment_and_the_trade_head_carries_it(self):
        got = lab_claude.parse_reply(
            "Your fib runs to the 08:31 low.\nDO: order | 08:32 | after the 08:31 low",
            self.at,
        )
        self.assertEqual(
            got["actions"],
            [
                {
                    "do": "order",
                    "label": "after the 08:31 low",
                    "time": E.moment_of("08:32", self.at),
                }
            ],
        )
        self.assertEqual(
            lab_claude.parse_reply("DO: order | soon | x", self.at)["actions"], []
        )  # no minute, no offer
        head = lab_claude._head(dict(self.trade, orderAt=self.at - 10 * MIN, name="x"))
        self.assertEqual(head["orderSet"], "2026-10-05 07:25 UTC")
        self.assertNotIn("orderSet", lab_claude._head(dict(self.trade, name="x")))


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
        os.makedirs(server.LAB_DIR, exist_ok=True)
        for f in os.listdir(server.LAB_DIR):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(server.LAB_DIR, f))
        self.t = self.api.call("POST", "/api/lab/trades", MINE)[1]["trade"]

    def update(self, **changes):
        return self.api.call(
            "POST", "/api/lab/trades/update", {"id": self.t["id"], "changes": changes}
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

        keep = server.has_history, server.candles
        server.has_history, server.candles = (lambda: True), (lambda: Fake())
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
            server.has_history, server.candles = keep

    def test_a_rules_setup_keeps_its_own_moment(self):
        rules = lab_claude  # noqa: F841 (the store refuses before any reading)
        import lab_store

        with self.assertRaises(lab_store.StoreError):
            lab_store._apply(
                dict(self.t, source="rules"), {"orderAt": MINE["entryTime"]}
            )


if __name__ == "__main__":
    unittest.main()
