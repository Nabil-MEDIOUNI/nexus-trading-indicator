"""The lab's watch on live candles, kept by the desk (server/lab_watch.py): started only on the trader's own desk, started
again when it is gone or silent, never twice."""

import json
import os
import tempfile
import unittest
from unittest import mock

import test_server  # noqa: F401  (first: the temporary data folder)
import lab_watch
import shared


class WhoStartsIt(unittest.TestCase):
    def env(self, **kw):
        base = {
            k: v
            for k, v in os.environ.items()
            if k
            not in ("NEXUS_LAB_WATCH", "NEXUS_WARM", "NEXUS_JOURNAL_DIR", "NEXUS_PORT")
        }
        base.update(kw)
        return mock.patch.dict(os.environ, base, clear=True)

    def test_the_traders_desk_starts_it(self):
        with self.env(), mock.patch.object(shared, "PORT", 1111):
            self.assertTrue(lab_watch.enabled())

    def test_a_probe_or_test_server_never_does(self):
        with self.env(NEXUS_JOURNAL_DIR="x"), mock.patch.object(shared, "PORT", 1111):
            self.assertFalse(lab_watch.enabled())
        with self.env(), mock.patch.object(shared, "PORT", 8123):
            self.assertFalse(lab_watch.enabled())
        with self.env(NEXUS_WARM="0"), mock.patch.object(shared, "PORT", 1111):
            self.assertFalse(lab_watch.enabled())
        with self.env(NEXUS_LAB_WATCH="0"), mock.patch.object(shared, "PORT", 1111):
            self.assertFalse(lab_watch.enabled())

    def test_a_checkout_with_no_lab_never_does(self):
        with (
            self.env(),
            mock.patch.object(shared, "PORT", 1111),
            mock.patch.object(lab_watch, "SCRIPT", "nowhere/watch.js"),
        ):
            self.assertFalse(lab_watch.enabled())


class KeptRunning(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.lock = os.path.join(self.dir, "runner.lock")

    def write(self, pid, beat):
        with open(self.lock, "w", encoding="utf-8") as f:
            json.dump({"pid": pid, "beat": beat}, f)

    def test_no_lock_is_not_running(self):
        self.assertFalse(lab_watch.running(1000, self.lock, alive=lambda p: True))

    def test_a_live_runner_that_beat_lately_is_running(self):
        self.write(42, 1000)
        self.assertTrue(
            lab_watch.running(1000 + 60000, self.lock, alive=lambda p: True)
        )

    def test_a_dead_runner_or_a_silent_one_is_not(self):
        self.write(42, 1000)
        self.assertFalse(lab_watch.running(2000, self.lock, alive=lambda p: False))
        self.assertFalse(
            lab_watch.running(
                1000 + lab_watch.STALE_MS, self.lock, alive=lambda p: True
            )
        )

    def test_a_broken_lock_is_not_running(self):
        with open(self.lock, "w", encoding="utf-8") as f:
            f.write('{"pid": 4')
        self.assertFalse(lab_watch.running(1000, self.lock, alive=lambda p: True))

    def test_the_keeper_starts_one_only_when_none_runs(self):
        started = []
        self.assertFalse(
            lab_watch.keep_once(
                0, is_running=lambda n: True, start=lambda: started.append(1) or True
            )
        )
        self.assertTrue(
            lab_watch.keep_once(
                0, is_running=lambda n: False, start=lambda: started.append(1) or True
            )
        )
        self.assertEqual(started, [1])

    def test_this_process_is_alive_and_a_made_up_one_is_not(self):
        self.assertTrue(lab_watch.pid_alive(os.getpid()))
        self.assertFalse(lab_watch.pid_alive(2**30))
        self.assertFalse(lab_watch.pid_alive(None))


if __name__ == "__main__":
    unittest.main()
