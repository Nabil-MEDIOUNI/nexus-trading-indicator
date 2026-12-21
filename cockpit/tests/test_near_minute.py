"""The near warning at the minute (autolab/questioner/forming.md). The reader finds a near at the close of the first minute
the price comes near (tools/condition-reader.js). Between two 5m runs the detector reads, 20 seconds after each minute,
only the markets of a one-order plan that waits on its near, and the near goes on the stored row at once, so the alert
rings at that minute and not at the next 5m close. The next 5m run reads the same near with the same reader.
Run with: npm run test:server"""

import test_server as base  # first: the tests never touch the real cockpit/data

import os
import shutil
import tempfile
import unittest

import live_detect

backtest_store = base.server.backtest_store
MIN = 60000
FORMED = 1797687300000  # Saturday 19 December 2026, 14:35 Berlin


def row(coin="BTC", **plan):
    p = {
        "key": "limit",
        "expected": True,
        "entry": 100.0,
        "stop": 99.0,
        "target": 102.0,
        "formedAt": FORMED,
        "readAt": FORMED,
        "endsBy": FORMED + 18 * 60 * MIN,
    }
    p.update(plan)
    return {
        "id": f"live|{coin}|c1|{FORMED}",
        "coin": coin,
        "tf": "5m",
        "kz": "London",
        "side": 1,
        "setup": "Pullback limit",
        "orderAt": FORMED,
        "entry": 100.0,
        "stop": 99.0,
        "target": 102.0,
        "live": {"state": "forming", "since": FORMED},
        "plan": p,
    }


NEAR = {"nearAt": FORMED + 7 * MIN, "nearMin": 4.0, "nearAtr": 0.6, "nearPrice": 100.3}


class TheStore(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)

    def stored(self):
        return {x["coin"]: x for x in backtest_store.backtest_trades(self.dir)}

    def test_only_the_markets_of_a_one_order_plan_that_waits_on_its_near(self):
        backtest_store.import_backtest_trades(
            self.dir,
            [
                row("BTC"),
                row("ETH", atMarket=True),
                row("SOL", **NEAR),
                dict(row("XRP"), live={"state": "active", "since": FORMED + MIN}),
                row("ADA", key="L1"),
            ],
            "live",
        )
        self.assertEqual(backtest_store.near_coins(self.dir), ["BTC"])

    def test_a_near_goes_on_its_row_and_nothing_else_changes(self):
        backtest_store.import_backtest_trades(self.dir, [row("BTC")], "live")
        before = self.stored()["BTC"]
        got = backtest_store.set_near(self.dir, [row("BTC", **NEAR)])
        self.assertEqual(got, [before["id"]])
        after = self.stored()["BTC"]
        self.assertEqual({k: after["plan"].get(k) for k in NEAR}, NEAR)
        self.assertEqual(
            {k: v for k, v in after.items() if k != "plan"},
            {k: v for k, v in before.items() if k != "plan"},
        )
        self.assertEqual(backtest_store.near_coins(self.dir), [], "it waits no more")
        self.assertEqual(
            backtest_store.set_near(self.dir, [row("BTC", **dict(NEAR, nearAt=1))]),
            [],
            "once a reading: the first near stays",
        )

    def test_a_plan_read_again_since_takes_no_near_of_its_old_reading(self):
        backtest_store.import_backtest_trades(
            self.dir, [row("BTC", readAt=FORMED + 60 * MIN)], "live"
        )
        self.assertEqual(backtest_store.set_near(self.dir, [row("BTC", **NEAR)]), [])
        self.assertNotIn("nearAt", self.stored()["BTC"]["plan"])


class TheDetector(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)
        self.asked, self.told = [], []

    def detector(self, found, wanted=True):
        def near_run(coins):
            self.asked.append(list(coins))
            return {"trades": found, "errors": []}

        return live_detect.Detector(
            os.path.join(os.path.dirname(__file__), ".."),
            self.dir,
            run=lambda: {"trades": [], "errors": []},
            near_run=near_run,
            told=lambda: self.told.append(1),
            near_wanted=lambda: wanted,
        )

    def test_reads_only_the_waiting_markets_and_tells_the_alerts_once_a_near_is_on(
        self,
    ):
        backtest_store.import_backtest_trades(
            self.dir, [row("BTC"), row("ETH", atMarket=True)], "live"
        )
        d = self.detector([row("BTC", **NEAR)])
        self.assertEqual(len(d.near_once()), 1)
        self.assertEqual(self.asked, [["BTC"]])
        self.assertEqual(len(self.told), 1)
        # nothing waits now: no read, nothing told
        self.assertEqual(d.near_once(), [])
        self.assertEqual((len(self.asked), len(self.told)), (1, 1))

    def test_no_near_found_tells_nothing_and_no_near_wanted_reads_nothing(self):
        backtest_store.import_backtest_trades(self.dir, [row("BTC")], "live")
        self.assertEqual(self.detector([row("BTC")]).near_once(), [])
        self.assertEqual(self.told, [])
        self.assertEqual(self.detector([], wanted=False).near_once(), [])
        self.assertEqual(len(self.asked), 1, "the trader turned the near off")

    def test_the_loop_reads_the_near_between_two_5m_runs(self):
        backtest_store.import_backtest_trades(self.dir, [row("BTC")], "live")
        t = [
            FORMED / 1000 + 50
        ]  # 50 seconds after a 5m close: the next run is 4 minutes away
        d = self.detector([row("BTC", **NEAR)])
        d.clock, d.tick = (lambda: t[0]), 0.002
        d.woke_at, d.last_ok = None, int(t[0] * 1000)  # no gap to catch up
        ran = []
        d._run = lambda *a: ran.append(1) or {"trades": [], "errors": []}
        d.start()
        self.addCleanup(d.stop)
        t[0] += 40  # 30 seconds after the next minute
        for _ in range(500):
            if self.told:
                break
            d._halt.wait(0.01)
        d.stop()
        d.join(2)
        self.assertEqual(self.asked, [["BTC"]])
        self.assertEqual(len(self.told), 1)
        self.assertEqual(ran, [], "no 5m run in between")
        self.assertEqual(
            backtest_store.backtest_trades(self.dir)[0]["plan"]["nearAt"],
            NEAR["nearAt"],
        )

    def test_twenty_seconds_after_each_minute(self):
        d = self.detector([])
        base_s = FORMED / 1000
        self.assertEqual(d.near_due(base_s), base_s + 20)
        self.assertEqual(d.near_due(base_s + 19), base_s + 20)
        self.assertEqual(d.near_due(base_s + 20), base_s + 80)
        self.assertEqual(d.near_due(base_s + 59), base_s + 80)


if __name__ == "__main__":
    unittest.main()
