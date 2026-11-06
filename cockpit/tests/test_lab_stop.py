"""Stop Claude (D107; the trader, 2026-10-11: "i need to be able to stop claude from doing its thing ... in all claude
interactions") and the talk wrapped up at the trader's word (D108: "what if i want to continue? i want to be able to wrap up
myself"). A slow stand-in for Claude: a stop ends its process at once and nothing of its answer is kept.
Run with: npm run test:server"""

import os
import threading
import time
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server

SLOW = r"""import sys, time
sys.stdin.read()
time.sleep(30)
print("too late")
"""


class Stop(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.LAB_DIR, exist_ok=True)
        self.fake = os.path.join(server.LAB_DIR, "slow_claude.py")
        with open(self.fake, "w", encoding="utf-8") as f:
            f.write(SLOW)
        server.CLAUDE_CMD = self.fake

    def tearDown(self):
        server.CLAUDE_CMD = "claude"
        server._claude_call.id = None
        super().tearDown()

    def ask(self, call, out):
        server._claude_call.id = call
        try:
            out["text"] = server.ask_claude("a prompt")
        except server.HttpError as e:
            out["err"] = e
        out["at"] = time.monotonic()

    def test_a_stop_ends_the_running_call_and_keeps_nothing(self):
        out = {}
        th = threading.Thread(target=self.ask, args=("k1", out))
        th.start()
        for _ in range(100):  # the process is running
            if "k1" in server._claude_running:
                break
            time.sleep(0.05)
        self.assertIn("k1", server._claude_running)
        t0 = time.monotonic()
        self.assertEqual(server.stop_claude({"call": "k1"}), {"stopped": True})
        th.join(10)
        self.assertFalse(th.is_alive())
        self.assertLess(out["at"] - t0, 5)  # at once, not after the 30 seconds
        self.assertNotIn("text", out)
        self.assertEqual(out["err"].status, 409)
        self.assertEqual(out["err"].code, "stopped")
        self.assertNotIn("k1", server._claude_running)
        self.assertNotIn("k1", server._claude_stopped)

    def test_a_stop_before_the_call_starts_stops_it_too(self):
        server.stop_claude({"call": "k2"})
        out = {}
        t0 = time.monotonic()
        self.ask("k2", out)
        self.assertLess(out["at"] - t0, 2)
        self.assertEqual(out["err"].code, "stopped")

    def test_the_stop_route_needs_a_call(self):
        status, body = self.api.call("POST", "/api/lab/stop", {})
        self.assertEqual(status, 400)
        status, body = self.api.call("POST", "/api/lab/stop", {"call": "nothing-runs"})
        self.assertEqual((status, body), (200, {"stopped": False}))
        server._claude_stopped.discard("nothing-runs")


class Wrapped(unittest.TestCase):
    def test_wrapped_is_kept_only_on_a_done_answer(self):
        got = server.lab_store._check_dialog(
            [
                {
                    "id": "c1",
                    "from": "claude",
                    "text": "x",
                    "done": "All there.",
                    "wrapped": True,
                },
                {"id": "c2", "from": "claude", "text": "y", "wrapped": True},
            ]
        )
        self.assertTrue(got[0].get("wrapped"))
        self.assertNotIn("wrapped", got[1])


class FixedFlags(base.ServerCase):
    def test_a_fixed_flag_is_no_longer_open(self):
        os.makedirs(server.LAB_DIR, exist_ok=True)
        p = os.path.join(server.LAB_DIR, "system-notes.json")
        if os.path.exists(p):
            os.remove(p)
        server.lab_store.add_system_notes(
            server.LAB_DIR,
            "t1",
            [
                {
                    "t": 1,
                    "clock": "09:30",
                    "text": "The entry read counts a bearish Daily FVG as overhead",
                },
                {"t": 2, "clock": "09:31", "text": "Another miss"},
            ],
        )
        self.assertEqual(
            server.lab_store.fix_system_notes(
                server.LAB_DIR, "daily fvg", "D111, tests/drawn.test.js"
            ),
            1,
        )
        self.assertEqual(
            [x["text"] for x in server.lab_store.system_notes(server.LAB_DIR)],
            ["Another miss"],
        )
        fixed = server.lab_store.system_notes(server.LAB_DIR, "fixed")
        self.assertEqual(fixed[0]["fix"], "D111, tests/drawn.test.js")


if __name__ == "__main__":
    unittest.main()
