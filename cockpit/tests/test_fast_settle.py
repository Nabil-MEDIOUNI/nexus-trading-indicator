"""The trader: "closing a trade should be accurate on time, alerted and updated ... a touch of wick is well enough": the
trader's open trade ends the moment a wick of the minute still forming touches its stop or target (server.live_runner.settle_mine), the
stored minutes stay the record, and the alert says the level, the minute and the account. Run with: npm run test:server"""

import json
import os
import tempfile
import unittest

import test_server as base  # noqa: F401  (the shared server setup first, never the real cockpit/data)

import backtest_store
import notify
import server

M = 60000
T0 = 1792824900000  # an order on a minute


def trade(**kw):
    return dict(
        {
            "id": "live|ETH|N16|1|-1",
            "source": "live",
            "coin": "ETH",
            "side": -1,
            "setup": "London: x high or low break, y",
            "tf": "5m",
            "orderAt": T0,
            "entry": 2374.23,
            "stop": 2414.87,
            "target": 2307.98,
            "live": {"state": "active", "since": T0},
        },
        **kw,
    )


def bar(t, high, low):
    # opens at the order's entry when it lies in the minute's range (task 2.10: a market entry fills at the minute's open)
    return [t, min(max(2374.23, low), high), high, low, low, 1.0]


class FastClose(unittest.TestCase):
    def setUp(self):
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        self.path = os.path.join(server.shared.REVIEWS_DIR, "backtest-trades.json")
        self.saved = (server.market_candles.minutes_of, server.market_candles.candles)
        backtest_store._TICKS["ETH"] = (
            0.01  # the coin's tick (task 2.10), never read from the few minutes here
        )

    def tearDown(self):
        server.market_candles.minutes_of, server.market_candles.candles = self.saved
        backtest_store._TICKS.pop("ETH", None)
        if os.path.exists(self.path):
            os.remove(self.path)

    def stores(self, rows):
        with open(self.path, "w", encoding="utf-8") as f:
            json.dump(rows, f)

    def kraken(self, rows, fail=False):
        class Store:
            def get(self, coin, tf, frm, to, now=None, **kw):
                if fail:
                    raise RuntimeError("Kraken out of reach")
                return {"candles": [r for r in rows if frm <= r[0] <= to]}

        server.market_candles.candles = lambda: Store()

    def test_a_wick_of_the_minute_still_forming_ends_the_trade_at_once(self):
        # the stored minutes reach 10 minutes after the order and never the target; Kraken's minute still forming touched it
        stored = [bar(T0 + i * M, 2380, 2350) for i in range(10)]
        server.market_candles.minutes_of = lambda coin, frm, to: [
            r for r in stored if frm <= r[0] <= to
        ]
        self.kraken([bar(T0 + 10 * M, 2360, 2307.5)])
        self.stores([trade()])
        now = T0 + 10 * M + 20000
        got = backtest_store.settle_live(
            server.shared.REVIEWS_DIR,
            server.market_candles.tail_minutes({"ETH"}, now=now),
            now=now,
        )
        self.assertEqual(got, ["live|ETH|N16|1|-1"])
        f = backtest_store.backtest_trades(server.shared.REVIEWS_DIR)[0]
        self.assertEqual(f["result"]["exit"], "target")
        self.assertEqual(
            f["result"]["at"], T0 + 10 * M
        )  # on the minute the wick touched
        self.assertAlmostEqual(f["result"]["R"], 1.63, places=2)

    def test_without_kraken_the_stored_minutes_decide_as_before(self):
        stored = [bar(T0 + i * M, 2380, 2350) for i in range(10)]
        server.market_candles.minutes_of = lambda coin, frm, to: [
            r for r in stored if frm <= r[0] <= to
        ]
        self.kraken([], fail=True)
        self.stores([trade()])
        now = T0 + 10 * M + 20000
        self.assertEqual(
            backtest_store.settle_live(
                server.shared.REVIEWS_DIR,
                server.market_candles.tail_minutes({"ETH"}, now=now),
                now=now,
            ),
            [],
        )
        self.assertIsNone(
            backtest_store.backtest_trades(server.shared.REVIEWS_DIR)[0].get("result")
        )

    def test_only_the_coins_asked_read_kraken(self):
        stored = [bar(T0, 2380, 2350)]
        server.market_candles.minutes_of = lambda coin, frm, to: stored
        self.kraken([bar(T0 + M, 2360, 2300)])
        rows = server.market_candles.tail_minutes({"BTC"})("ETH", T0, T0 + 2 * M)
        self.assertEqual(rows, stored)

    def test_the_books_open_trades_only(self):
        mine = trade(book={"book": True})
        others = [
            trade(id="a", book={"book": "next"}),
            trade(
                id="b",
                book={"book": True},
                result={"exit": "target", "R": 1.5, "at": T0},
            ),
            trade(id="c", book={"book": False}),
            trade(id="d", book={"book": True}, live={"state": "forming"}),
        ]
        self.assertEqual(
            [f["id"] for f in server.live_runner.mine_open([mine] + others)],
            [mine["id"]],
        )


class AlertWords(unittest.TestCase):
    """The notification of the trader's own trade says what to do or what happened, with its prices and its minute."""

    def setUp(self):
        self.told = []
        self.n = notify.Notifier(
            tempfile.mkdtemp(),
            send=lambda t, b, **k: self.told.append((t, b)),
            clock=lambda: T0 / 1000 + 600,  # ten minutes after the entry: news
        )
        notify.pages_reset()
        self.n.after_book([], {"state": {}})  # the first run marks what is there

    def test_entered_and_closed_say_their_prices_minute_and_account(self):
        f = trade(book={"book": True})
        self.n.after_book([f], {"state": {"equityPct": 7.5}})
        self.assertEqual(self.told[-1][0], "ETH short: entered at 2374.23")
        self.assertIn("Stop 2414.87, target 2307.98", self.told[-1][1])
        won = dict(
            f,
            result={"exit": "target", "R": 1.63, "at": 1792854540000},
            live={"state": "closed"},
        )
        self.n.after_book([won], {"state": {"equityPct": 9.13}})
        self.assertEqual(self.told[-1][0], "ETH short: won +1.63R")
        self.assertEqual(
            self.told[-1][1],
            "The target 2307.98 was touched at 17:09 Berlin. Account +9.13%.",
        )


if __name__ == "__main__":
    unittest.main()
