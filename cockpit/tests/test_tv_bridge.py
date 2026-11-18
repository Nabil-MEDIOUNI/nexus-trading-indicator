"""The server's long-lived TradingView bridge: one process for many calls, replaced when it dies or hangs.
Run with: npm run test:server"""

import os
import unittest

import test_server as base  # sets the temporary data folder before server.py loads

server = base.server
FAKE = os.path.join(os.path.dirname(__file__), "fixtures", "fake-tv-bridge.js")


class TvBridgeTests(unittest.TestCase):
    def setUp(self):
        self.saved = server.tv_bridge.TV_BRIDGE
        server.tv_bridge.TV_BRIDGE = FAKE
        self.bridge = server.tv_bridge.TvBridge()

    def tearDown(self):
        self.bridge.stop()
        server.tv_bridge.TV_BRIDGE = self.saved

    def test_many_calls_share_one_process(self):
        a = self.bridge.call("echo", {"n": 1})
        b = self.bridge.call("echo", {"n": 2})
        self.assertTrue(a["ok"] and b["ok"])
        self.assertEqual(a["pid"], b["pid"])
        self.assertEqual(b["payload"], {"n": 2})
        self.assertNotIn("id", b)

    def test_a_process_that_dies_is_replaced_and_the_call_answered(self):
        first = self.bridge.call("echo", {})
        crashed = self.bridge.call("crash", {})
        # the crash call asks a second time with a new process, which crashes again: an error, not a hang
        self.assertFalse(crashed["ok"])
        self.assertEqual(crashed["code"], "bridge_error")
        again = self.bridge.call("echo", {})
        self.assertTrue(again["ok"])
        self.assertNotEqual(first["pid"], again["pid"])

    def test_a_hanging_process_times_out_and_is_replaced(self):
        first = self.bridge.call("echo", {})
        hung = self.bridge.call("hang", {}, timeout=1)
        self.assertEqual(hung["code"], "timeout")
        again = self.bridge.call("echo", {})
        self.assertTrue(again["ok"])
        self.assertNotEqual(first["pid"], again["pid"])

    def test_a_late_answer_to_an_earlier_call_is_ignored(self):
        answer = self.bridge.call("late", {})
        self.assertTrue(answer["ok"])
        self.assertNotIn("stale", answer)

    def test_a_missing_node_script_answers_with_an_error(self):
        server.tv_bridge.TV_BRIDGE = os.path.join(
            os.path.dirname(__file__), "fixtures", "nope.js"
        )
        answer = server.tv_bridge.TvBridge().call("echo", {}, timeout=3)
        self.assertFalse(answer["ok"])


if __name__ == "__main__":
    unittest.main()
