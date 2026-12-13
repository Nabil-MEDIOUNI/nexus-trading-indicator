"""A chart cut at a moment (Mine or not mine, the old plan (git 118643b9^) phase 10, item 6): the candle route's cut=<ms> answers
the candles as they stood then. None opens at or after the cut, and the candle around it is built from the minutes before
the cut only, so its high, low and close never hold a price from after the order. Run with: npm run test:server"""

import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

import market_candles as M

MIN = 60000


class Cut(unittest.TestCase):
    def setUp(self):
        self.saved = M.minutes_of
        # 15 minutes from 0: the price rises one a minute, then minute 10 spikes to 99
        rows = [[i * MIN, 10 + i, 11 + i, 9 + i, 10.5 + i, 1] for i in range(15)]
        rows[10] = [10 * MIN, 20, 99, 19, 20, 1]
        M.minutes_of = lambda coin, a, z: [r for r in rows if a <= r[0] <= z]

    def tearDown(self):
        M.minutes_of = self.saved

    def test_the_candle_around_the_cut_holds_only_the_minutes_before_it(self):
        candles = [[0, 10, 99, 9, 24.5, 15], [15 * MIN, 25, 26, 24, 25, 15]]
        got = M.cut_candles("X", candles, 8 * MIN)
        self.assertEqual(len(got), 1, "the next candle had not opened")
        self.assertEqual(
            got[0][2], 18, "the high of minutes 0 to 7, never the spike at minute 10"
        )
        self.assertEqual(
            got[0][4], 17.5, "its close is the last minute's before the cut"
        )

    def test_a_candle_with_no_minute_before_the_cut_is_left_out(self):
        self.assertEqual(M.cut_candles("X", [[20 * MIN, 1, 2, 0, 1, 1]], 20 * MIN), [])


class CutRoute(test_server.ServerCase):
    def test_a_window_that_opens_after_the_cut_is_empty_not_refused(self):
        status, body = self.api.call(
            "GET",
            f"/api/candles?coin=BTC&tf=5m&from={100 * MIN}&to={200 * MIN}&cut={50 * MIN}",
        )
        self.assertEqual((status, body["candles"], body["forming"]), (200, [], None))


if __name__ == "__main__":
    unittest.main()
