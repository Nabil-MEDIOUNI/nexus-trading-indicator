"""The test world's mock chat (tools/test-world/mock-chat.py, PLAN.md Chapter 15 part 4), run through the server's one
way of asking Claude (claude_runner.ask_claude): each mode reaches the server as a real answer, a refusal or a stop
would, and a script plays its modes in order. What the platform then does with a false claim, a look past the cursor
and a drawing is tested with Chapter 5. Run with: npm run test:server"""

import json
import os
import shutil
import tempfile
import threading
import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

import claude_runner
from http_utils import HttpError

HERE = os.path.dirname(os.path.abspath(__file__))
MOCK = os.path.join(HERE, "..", "tools", "test-world", "mock-chat.py")
PROMPT = "READ THE TRADE\nHIS STORY\nLondon took the Asia low and closed back above it."


class MockChat(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-mock-chat-")
        self.log = os.path.join(self.dir, "chat.jsonl")
        self.saved = (
            claude_runner.CLAUDE_CMD,
            {
                k: os.environ.get(k)
                for k in (
                    "NEXUS_MOCK_CHAT",
                    "NEXUS_MOCK_CHAT_SCRIPT",
                    "NEXUS_MOCK_CHAT_LOG",
                    "NEXUS_MOCK_CHAT_SLOW",
                )
            },
        )
        claude_runner.CLAUDE_CMD = MOCK
        os.environ["NEXUS_MOCK_CHAT_LOG"] = self.log
        os.environ.pop("NEXUS_MOCK_CHAT_SCRIPT", None)

    def tearDown(self):
        claude_runner.CLAUDE_CMD = self.saved[0]
        for k, v in self.saved[1].items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        shutil.rmtree(self.dir, ignore_errors=True)

    def ask(self, mode):
        os.environ["NEXUS_MOCK_CHAT"] = mode
        return claude_runner.ask_claude(PROMPT, look_in=self.dir)

    def said(self):
        with open(self.log, encoding="utf-8") as f:
            return [json.loads(x) for x in f if x.strip()]

    def test_a_good_answer_is_the_platforms_own_stand_in(self):
        got = self.ask("good")
        self.assertIn("context: London took the Asia low", got)

    def test_a_long_answer_arrives_whole(self):
        got = self.ask("long")
        self.assertIn("40. This paragraph", got)
        self.assertGreater(len(got), 4000)

    def test_an_error_a_rate_limit_a_cut_stream_and_silence_are_refusals_with_their_reason(
        self,
    ):
        for mode, words in (
            ("error", "internal error"),
            ("rate_limit", "usage limit"),
            ("cut", "exit 1"),
            ("silent", "exit 0"),
        ):
            with self.subTest(mode=mode):
                with self.assertRaises(HttpError) as e:
                    self.ask(mode)
                self.assertEqual(e.exception.status, 502)
                self.assertIn(words, str(e.exception))

    def test_a_false_claim_a_look_past_and_a_drawing_reach_the_server_as_said(self):
        self.assertIn("never came back into", self.ask("false_claim"))
        self.assertIn("Later that day", self.ask("look_past"))
        drawn = self.ask("draws")
        self.assertIn("DO: box | the gap |", drawn)
        self.assertIn("DO: leg | the last leg |", drawn)

    def test_a_slow_answer_can_be_stopped_and_the_stop_is_said(self):
        os.environ["NEXUS_MOCK_CHAT_SLOW"] = "30"
        got = {}

        def run():
            claude_runner._claude_call.id = (
                "mock-stop"  # kept per thread, as each request's own call
            )
            try:
                got["text"] = self.ask("slow")
            except HttpError as e:
                got["error"] = e

        t = threading.Thread(target=run)
        t0 = time.monotonic()
        t.start()
        for _ in range(100):  # until the call is running
            if "mock-stop" in claude_runner._claude_running:
                break
            time.sleep(0.05)
        claude_runner.stop_claude({"call": "mock-stop"})
        t.join(20)
        self.assertFalse(t.is_alive(), "the page never hangs on a slow answer")
        self.assertLess(time.monotonic() - t0, 15)
        self.assertEqual(got["error"].status, 409)

    def test_a_script_plays_its_modes_in_order_and_the_last_repeats(self):
        script = os.path.join(self.dir, "script.json")
        with open(script, "w", encoding="utf-8") as f:
            json.dump({"modes": ["good", "rate_limit", "draws"]}, f)
        os.environ.pop("NEXUS_MOCK_CHAT", None)
        os.environ["NEXUS_MOCK_CHAT_SCRIPT"] = script
        self.assertIn("context:", claude_runner.ask_claude(PROMPT, look_in=self.dir))
        with self.assertRaises(HttpError):
            claude_runner.ask_claude(PROMPT, look_in=self.dir)
        self.assertIn("DO: box", claude_runner.ask_claude(PROMPT, look_in=self.dir))
        self.assertIn("DO: box", claude_runner.ask_claude(PROMPT, look_in=self.dir))
        self.assertEqual(
            [x["mode"] for x in self.said()], ["good", "rate_limit", "draws", "draws"]
        )
        self.assertEqual([x["n"] for x in self.said()], [1, 2, 3, 4])


if __name__ == "__main__":
    unittest.main()
