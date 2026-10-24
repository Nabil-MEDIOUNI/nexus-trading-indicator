"""The nightly backtest refresh (D164): once a day at 04:40 Berlin when the history is fresh, never twice a day, never two at
once, its last run readable. The script itself (tools/refresh-backtest.py) is run by hand and by the thread; here the clock
and the guard. Run with: npm run test:server"""

import pathlib
import datetime as dt
import json
import os
import tempfile
import unittest
import zoneinfo

import test_server as base  # noqa: F401  (the shared server setup: never the real cockpit/data)

import backtest_refresh as BR

BERLIN = zoneinfo.ZoneInfo("Europe/Berlin")


class Refresh(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-refresh-")
        self.was = BR.LOCAL
        BR.LOCAL = self.dir
        self.r = BR.Refresher(
            os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
            8999,
            fresh=lambda: True,
            log=lambda *a: None,
        )

    def tearDown(self):
        BR.LOCAL = self.was

    def at(self, h, m, day=20):
        return dt.datetime(2026, 10, day, h, m, tzinfo=BERLIN).timestamp()

    def last(self, started_at):
        with open(
            os.path.join(self.dir, "refresh-last.json"), "w", encoding="utf-8"
        ) as f:
            json.dump(
                {
                    "startedAt": int(started_at * 1000),
                    "endedAt": int(started_at * 1000) + 60000,
                    "end": "2026-10-19",
                    "steps": [],
                },
                f,
            )

    def test_due_once_a_day_after_the_hour(self):
        self.assertFalse(self.r.due(self.at(4, 39)))
        self.assertTrue(self.r.due(self.at(4, 40)))  # no run yet today
        self.last(self.at(4, 41))
        self.assertFalse(self.r.due(self.at(9, 0)))  # ran today
        self.assertTrue(self.r.due(self.at(4, 40, day=21)))  # tomorrow again

    def test_status_reads_the_last_run_and_one_runs_at_a_time(self):
        self.assertEqual(self.r.status()["lastStartedAt"], None)
        self.last(self.at(4, 41))
        st = self.r.status()
        self.assertEqual(
            (st["lastEnd"], st["running"], st["dailyAt"]),
            ("2026-10-19", False, "04:40 Berlin"),
        )
        self.r.running = True
        self.assertFalse(self.r.start_now())
        self.assertFalse(self.r.run_now())


if __name__ == "__main__":
    unittest.main()


class SelfCheck(unittest.TestCase):
    """D166: after every real refresh the system checks itself (tools/self-check.py) and the status carries the verdict."""

    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-selfcheck-")
        self.was = BR.LOCAL
        BR.LOCAL = self.dir
        d = tempfile.mkdtemp(prefix="nexus-scripts-")
        self.calls = os.path.join(d, "calls.txt")
        for name, body in (
            (
                "refresh.py",
                "import sys\nprint('refresh', *sys.argv[1:], file=open(%r, 'a'))\nprint('done')\n"
                % self.calls,
            ),
            (
                "check.py",
                "import json, os, sys\nprint('check', file=open(%r, 'a'))\njson.dump({'ok': False, 'endedAt': 5, 'problems': ['1 trades changed after they were shown']}, open(os.path.join(%r, 'self-check-last.json'), 'w'))\n"
                % (self.calls, self.dir),
            ),
        ):
            with open(os.path.join(d, name), "w", encoding="utf-8") as f:
                f.write(body)
        self.r = BR.Refresher(d, 8999, fresh=lambda: True, log=lambda *a: None)
        self.r.script, self.r.check_script = (
            os.path.join(d, "refresh.py"),
            os.path.join(d, "check.py"),
        )

    def tearDown(self):
        BR.LOCAL = self.was

    def test_a_refresh_never_starts_the_self_check_by_itself(self):
        # D168, the trader: "I don't want stuff to be automatic anymore": the check is its own button
        self.r.run_now()
        with open(self.calls, encoding="utf-8") as f:
            self.assertEqual([ln.split()[0] for ln in f], ["refresh"])
        self.assertIsNone(BR.self_check_last())

    def test_the_servers_refresh_clock_does_not_run_unless_asked(self):
        src = pathlib.Path(
            os.path.join(
                os.path.dirname(os.path.abspath(__file__)), "..", "server", "server.py"
            )
        ).read_text(encoding="utf-8")
        i = src.index("REFRESHER = backtest_refresh.Refresher(")
        self.assertIn('os.environ.get("NEXUS_REFRESH_DAILY") == "1"', src[i : i + 600])

    def test_the_status_the_top_bar_reads_carries_the_verdict(self):
        server = base.server
        with open(
            os.path.join(self.dir, "self-check-last.json"), "w", encoding="utf-8"
        ) as f:
            json.dump(
                {
                    "ok": False,
                    "endedAt": 7,
                    "problems": ["2 forming setups ended without their reason"],
                },
                f,
            )
        got = server.live_status()
        self.assertEqual(
            got["selfCheck"],
            {
                "ok": False,
                "at": 7,
                "problems": ["2 forming setups ended without their reason"],
            },
        )
