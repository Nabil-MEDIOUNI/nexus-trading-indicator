import os
import tempfile
import time
import unittest

import test_server as base  # noqa: F401 - imported first so no test ever touches the real cockpit/data

import candle_store


class KrakenSilent(unittest.TestCase):
    """Kraken failed a moment ago: the store answers at once from what it holds, never waits out the timeout again
    (10 December 2026: with Kraken silent each of the chart's answers waited 20 s, one after the other)."""

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.calls = []
        self.down = True

        def fetch(pair, interval_min, since_sec):
            self.calls.append(pair)
            if self.down:
                time.sleep(0.2)  # a timeout, made short
                raise candle_store.UpstreamError(
                    "Kraken could not be reached: timed out"
                )
            return []

        self.store = candle_store.CandleStore(
            os.path.join(self.dir, "c.sqlite"), fetch=fetch, min_gap=0
        )

    def tearDown(self):
        self.store.close()

    def test_a_failure_is_remembered_and_the_next_calls_fail_at_once(self):
        with self.assertRaises(candle_store.UpstreamError):
            self.store.fetch("XBTUSD", 15, 0)
        t0 = time.monotonic()
        for _ in range(5):
            with self.assertRaises(candle_store.UpstreamError):
                self.store.fetch("XBTUSD", 60, 0)
        self.assertLess(time.monotonic() - t0, 0.1)
        self.assertEqual(len(self.calls), 1)

    def test_kraken_is_asked_again_once_the_failure_is_old_enough(self):
        self.store.down_for = 0.3
        with self.assertRaises(candle_store.UpstreamError):
            self.store.fetch("XBTUSD", 15, 0)
        time.sleep(0.35)
        self.down = False
        self.assertEqual(self.store.fetch("XBTUSD", 15, 0), [])
        self.assertEqual(len(self.calls), 2)

    def test_the_forming_candle_comes_back_at_once_while_kraken_is_down(self):
        now = self.store.now_ms()
        self.assertIsNone(self.store.forming("BTC", "1h", now))
        t0 = time.monotonic()
        for tf in ("15m", "4h", "1d"):
            self.assertIsNone(self.store.forming("BTC", tf, now))
        self.assertLess(time.monotonic() - t0, 0.1)


if __name__ == "__main__":
    unittest.main()
