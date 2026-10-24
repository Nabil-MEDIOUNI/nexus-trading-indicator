"""Live's Closes today (D179, server/trade_watch.py): the share of the backtest's trades of a setup and stop size that ran as long
as a trade has and closed before midnight Berlin, and by when half had; a setup not entered yet read as if it entered now.
Run with: npm run test:server"""

import json
import os
import tempfile
import time
import unittest
from datetime import datetime
from zoneinfo import ZoneInfo

import test_server as base  # noqa: F401  (the shared server setup first, never the real cockpit/data)

import trade_watch

M = 60000
BERLIN = ZoneInfo("Europe/Berlin")
NOW = int(
    datetime(2026, 10, 24, 22, 0, tzinfo=BERLIN).timestamp() * 1000
)  # two hours to midnight Berlin


def bt(i, hold_min, setup="A: x high or low break, y", stop=0.995):
    return {
        "id": f"bt{i}",
        "setup": setup,
        "orderAt": 1000 * M,
        "entry": 1.0,
        "stop": stop,
        "result": {"at": (1000 + hold_min) * M},
    }


class ClosesToday(unittest.TestCase):
    def holds(self, rows):
        d = tempfile.mkdtemp()
        p = os.path.join(d, "found-system.json")
        with open(p, "w", encoding="utf-8") as f:
            json.dump(rows, f)
        return trade_watch.Holds(p)

    def test_the_share_closed_within_the_time_left_of_the_trades_that_ran_as_long(self):
        # 40 trades of A with a 0.5 percent stop: 10 closed in 30 minutes, 20 in 90, 10 in 600
        rows = (
            [bt(i, 30) for i in range(10)]
            + [bt(10 + i, 90) for i in range(20)]
            + [bt(30 + i, 600) for i in range(10)]
        )
        h = self.holds(rows)
        live = {
            "id": "t",
            "source": "live",
            "setup": "A: x high or low break, z",
            "entry": 2.0,
            "stop": 1.99,
            "orderAt": NOW - 60 * M,
            "live": {"state": "active", "since": NOW - 60 * M},
        }
        got = trade_watch.close_today([live], h, NOW, wait=True)["t"]
        # ran 60 minutes: the 30 left; 20 of them closed by 60 + 120 minutes
        self.assertEqual(got["n"], 30)
        self.assertAlmostEqual(got["closeToday"], 20 / 30, places=3)
        self.assertEqual(got["basis"], "setup and stop size")
        self.assertTrue(got["entered"])
        self.assertEqual(
            got["closeBy"], NOW + 30 * M
        )  # half of the 30 had closed at 90 minutes, 30 from now

    def test_a_setup_not_entered_is_read_from_now_at_its_planned_stop(self):
        rows = [bt(i, 30) for i in range(20)] + [bt(20 + i, 600) for i in range(20)]
        h = self.holds(rows)
        setup = {
            "id": "s",
            "source": "live",
            "setup": "A: x high or low break, z (forming)",
            "orderAt": NOW,
            "live": {"state": "forming"},
            "plan": {"entry": 2.0, "stop": 1.99},
        }
        got = trade_watch.close_today([setup], h, NOW, wait=True)["s"]
        self.assertFalse(got["entered"])
        self.assertEqual(got["n"], 40)
        self.assertAlmostEqual(got["closeToday"], 0.5, places=3)

    def test_too_few_trades_of_the_stop_size_read_the_setup_then_every_setup(self):
        rows = [bt(i, 30, stop=0.98) for i in range(35)] + [
            bt(40 + i, 30, setup="B: other, y") for i in range(5)
        ]
        h = self.holds(rows)
        live = {
            "id": "t",
            "source": "live",
            "setup": "A: x high or low break, q",
            "entry": 1.0,
            "stop": 0.995,
            "orderAt": NOW,
            "live": {"state": "active", "since": NOW},
        }
        self.assertEqual(
            trade_watch.close_today([live], h, NOW, wait=True)["t"]["basis"], "setup"
        )
        other = dict(live, id="u", setup="B: other")
        self.assertEqual(
            trade_watch.close_today([other], h, NOW, wait=True)["u"]["basis"],
            "every setup",
        )

    def test_a_request_never_waits_for_the_file_it_reads_it_in_the_background(self):
        h = self.holds([bt(i, 30) for i in range(40)])
        live = {
            "id": "t",
            "source": "live",
            "setup": "A: x high or low break, q",
            "entry": 1.0,
            "stop": 0.995,
            "orderAt": NOW,
            "live": {"state": "active", "since": NOW},
        }
        self.assertEqual(
            trade_watch.close_today([live], h, NOW), {}
        )  # not read yet: nothing, at once
        for _ in range(100):
            if h.ready():
                break
            time.sleep(0.02)
        self.assertIn("t", trade_watch.close_today([live], h, NOW))

    def test_a_closed_trade_and_a_row_without_a_position_get_nothing(self):
        h = self.holds([bt(i, 30) for i in range(40)])
        closed = {
            "id": "c",
            "source": "live",
            "setup": "A: x",
            "entry": 1.0,
            "stop": 0.995,
            "orderAt": NOW,
            "result": {"exit": "stop"},
            "live": {"state": "closed"},
        }
        bare = {
            "id": "b",
            "source": "live",
            "setup": "A: x",
            "orderAt": NOW,
            "live": {"state": "forming"},
            "plan": None,
        }
        self.assertEqual(trade_watch.close_today([closed, bare], h, NOW, wait=True), {})


if __name__ == "__main__":
    unittest.main()
