"""The footer says how current the Kraken history is (/api/history/status)."""

import json
import unittest
import urllib.request

import test_server as base


class HistoryStatus(base.ServerCase):
    def setUp(self):
        super().setUp()
        import market_candles as M

        self.M = M
        self.saved = (M.has_history, M.candles, dict(M._status))
        M._status.update(at=0.0, answer=None)

    def tearDown(self):
        self.M.has_history, self.M.candles = self.saved[0], self.saved[1]
        self.M._status.clear()
        self.M._status.update(self.saved[2])
        super().tearDown()

    def fake(self, ends):
        class Local:
            def covered_until(self, coin):
                return ends.get(coin)

        class Store:
            local = Local()

        self.M.has_history = lambda: True
        self.M.candles = lambda: Store()

    def test_without_the_history_it_says_so(self):
        self.M.has_history = lambda: False
        with urllib.request.urlopen(self.api.base + "/api/history/status") as r:
            got = json.loads(r.read())
        # block E: it says so in a sentence of its own, with the fields of before
        self.assertEqual(
            (got["available"], got["until"], got["state"]), (False, None, "off")
        )

    def test_the_slowest_market_bounds_it_and_the_ones_behind_are_named(self):
        import kraken_history

        now = 1_800_000_000_000
        coins = list(kraken_history.PAIRS)
        ends = {c: now - 60000 for c in coins}
        ends[coins[1]] = now - 3 * 3600000  # three hours behind
        ends[coins[2]] = None  # no history yet
        self.fake(ends)
        got = self.M.history_status(now_ms=now)
        self.assertTrue(got["available"])
        self.assertEqual(got["until"], now - 3 * 3600000)
        self.assertEqual(got["behind"], sorted([coins[1], coins[2]]))
        self.assertEqual(got["markets"], len(coins))
        ends[coins[1]] = now  # caught up, but the answer is kept a minute
        self.assertEqual(self.M.history_status(now_ms=now)["until"], now - 3 * 3600000)


if __name__ == "__main__":
    unittest.main()
