"""A run at a setup's own minute (NEAR7-PORT): the detector prints the moments a setup asks a run at (tools/detect-live.js
wake, NEAR7's order minute, 180 seconds after its range close). The server runs it once more 20 seconds after each, once the
keeper stored that minute, so a stop order due at 09:18 is on Live within seconds and not at the 09:20 run.
Run with: npm run test:server"""

import test_server  # noqa: F401 (first: the tests never touch the real cockpit/data)

import os
import shutil
import tempfile
import unittest

import live_detect

MIN = 60  # seconds
CLOSE = 1797687300  # a 5m close (seconds)


class TheWake(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)

    def detector(self, runs, wake):
        def run(*a):
            runs.append(1)
            return {"trades": [], "errors": [], "wake": wake}

        return live_detect.Detector(
            os.path.join(os.path.dirname(__file__), ".."),
            self.dir,
            run=run,
            near_run=lambda coins: {"trades": [], "errors": []},
        )

    def test_a_run_prints_its_wakes_and_the_due_one_is_20_seconds_after_its_minute(
        self,
    ):
        runs = []
        order = (CLOSE + 3 * MIN) * 1000
        d = self.detector(runs, [order, order + 6 * 3600 * 1000, "x", True])
        d.once()
        self.assertEqual(d.wakes, [order, order + 6 * 3600 * 1000])
        self.assertIsNone(d.wake_due(CLOSE + 3 * MIN + 19))
        self.assertEqual(d.wake_due(CLOSE + 3 * MIN + 20), order)
        # one past by more than a 5m cycle is dropped: the 5m run read it
        self.assertIsNone(d.wake_due(CLOSE + 3 * MIN + 301))
        self.assertEqual(d.wakes, [order + 6 * 3600 * 1000])

    def test_the_loop_runs_at_the_wake_between_two_5m_runs(self):
        runs = []
        order = (CLOSE + 3 * MIN) * 1000
        t = [
            CLOSE + 50.0
        ]  # after the 5m run of this close: the next one is 4 minutes away
        d = self.detector(runs, [])
        d.wakes = [order]
        d.clock, d.tick = (lambda: t[0]), 0.002
        d.woke_at, d.last_ok = None, int(t[0] * 1000)  # no gap to catch up
        d.near_wanted = lambda: False
        d.start()
        self.addCleanup(d.stop)
        d._halt.wait(0.05)
        self.assertEqual(runs, [], "nothing before the order minute")
        t[0] = CLOSE + 3 * MIN + 21
        for _ in range(500):
            if runs:
                break
            d._halt.wait(0.01)
        d.stop()
        d.join(2)
        self.assertEqual(runs, [1], "one run at the order minute, none more")
        self.assertEqual(d.wakes, [], "the wake is spent")

    def test_paused_runs_no_wake(self):
        runs = []
        d = self.detector(runs, [])
        d.wakes = [(CLOSE + 3 * MIN) * 1000]
        t = [CLOSE + 3 * MIN + 30.0]
        d.clock, d.tick = (lambda: t[0]), 0.002
        d.woke_at, d.last_ok = None, int(t[0] * 1000)
        d.paused = lambda: True
        d.start()
        self.addCleanup(d.stop)
        d._halt.wait(0.1)
        d.stop()
        d.join(2)
        self.assertEqual(runs, [], "Live starts paused: no run")


if __name__ == "__main__":
    unittest.main()
