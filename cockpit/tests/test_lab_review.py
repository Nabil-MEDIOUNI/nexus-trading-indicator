"""The temporary review page's API: the setup sample and the trader's labels (docs/cockpit.md 0.10).
Run with: npm run test:server"""

import json
import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server


class Review(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.LAB_DIR, exist_ok=True)
        with open(
            os.path.join(server.LAB_DIR, "review-sample.json"), "w", encoding="utf-8"
        ) as f:
            json.dump(
                {"madeAt": "x", "setups": [{"id": "sweep|SOL|15m|1", "coin": "SOL"}]}, f
            )
        if os.path.exists(server.LABELS_FILE):
            os.remove(server.LABELS_FILE)

    def test_the_sample_and_no_labels_yet(self):
        status, body = self.api.call("GET", "/api/lab/review")
        self.assertEqual(status, 200)
        self.assertEqual(body["setups"][0]["coin"], "SOL")
        self.assertEqual(body["labels"], {})

    def test_a_label_is_kept_and_replaced(self):
        first = {
            "id": "sweep|SOL|15m|1",
            "mine": False,
            "decision": "skip",
            "reason": "the sweep is a minor swing",
            "notes": "",
        }
        self.assertEqual(self.api.call("POST", "/api/lab/label", first)[0], 200)
        second = dict(first, mine=True, decision="take", reason="")
        self.assertEqual(self.api.call("POST", "/api/lab/label", second)[0], 200)
        labels = self.api.call("GET", "/api/lab/review")[1]["labels"]
        self.assertEqual(labels["sweep|SOL|15m|1"]["decision"], "take")
        self.assertTrue(labels["sweep|SOL|15m|1"]["mine"])

    def test_the_traders_own_position_is_kept(self):
        pos = {
            "side": -1,
            "entryTime": 1789800000000,
            "entry": 100.0,
            "stop": 101.0,
            "target": 98.0,
        }
        body = {
            "id": "sweep|SOL|15m|1",
            "mine": False,
            "decision": "take",
            "reason": "",
            "notes": "",
            "position": pos,
        }
        self.assertEqual(self.api.call("POST", "/api/lab/label", body)[0], 200)
        got = self.api.call("GET", "/api/lab/review")[1]["labels"]["sweep|SOL|15m|1"][
            "position"
        ]
        self.assertEqual(got, pos)

    def test_a_position_that_makes_no_sense_is_refused(self):
        for pos in (
            {
                "side": 1,
                "entryTime": 1,
                "entry": 100,
                "stop": 101,
                "target": 102,
            },  # a buy with its stop above the entry
            {
                "side": -1,
                "entryTime": 1,
                "entry": 100,
                "stop": 101,
                "target": 102,
            },  # a sell with its target above
            {"side": 2, "entryTime": 1, "entry": 100, "stop": 99, "target": 102},
            {"side": 1, "entryTime": "x", "entry": 100, "stop": 99, "target": 102},
        ):
            body = {"id": "a", "position": pos}
            self.assertEqual(self.api.call("POST", "/api/lab/label", body)[0], 400, pos)

    def test_teaching_asks_claude_with_the_setup_and_keeps_the_conversation(self):
        fake = os.path.join(server.LAB_DIR, "fake_claude.py")
        with open(fake, "w", encoding="utf-8") as f:
            f.write(
                "import sys\n"
                "prompt = sys.stdin.read()\n"
                "print('What I understood: ' + ('saw the setup' if 'sweep|SOL|15m|1' in prompt else 'no setup'))\n"
                "print('The rule I would change: ' + ('saw the words' if 'the sweep was a minor swing' in prompt else 'no words'))\n"
            )
        server.CLAUDE_CMD = fake
        try:
            body = {
                "id": "sweep|SOL|15m|1",
                "mine": False,
                "decision": "skip",
                "reason": "",
                "notes": "",
                "message": "the sweep was a minor swing",
            }
            status, got = self.api.call("POST", "/api/lab/teach", body)
            self.assertEqual(status, 200, got)
            self.assertIn("saw the setup", got["reply"])
            self.assertIn("saw the words", got["reply"])
            self.assertEqual([m["from"] for m in got["dialog"]], ["trader", "claude"])
            # a later answer to the same setup keeps the conversation
            self.api.call("POST", "/api/lab/label", dict(body, decision="take"))
            labels = self.api.call("GET", "/api/lab/review")[1]["labels"]
            self.assertEqual(len(labels["sweep|SOL|15m|1"]["dialog"]), 2)
            self.assertEqual(
                self.api.call("POST", "/api/lab/teach", dict(body, message=""))[0], 400
            )
        finally:
            server.CLAUDE_CMD = "claude"

    def test_phrasing_asks_claude_opus_with_the_notes_and_saves_nothing(self):
        fake = os.path.join(server.LAB_DIR, "fake_claude.py")
        with open(fake, "w", encoding="utf-8") as f:
            f.write(
                "import sys\n"
                "prompt = sys.stdin.read()\n"
                "print('model ' + sys.argv[sys.argv.index('--model') + 1])\n"
                "print('notes seen' if 'sweep looks small' in prompt else 'no notes')\n"
            )
        server.CLAUDE_CMD = fake
        try:
            body = {
                "id": "sweep|SOL|15m|1",
                "decision": "skip",
                "notes": "sweep looks small, no story",
            }
            status, got = self.api.call("POST", "/api/lab/phrase", body)
            self.assertEqual(status, 200, got)
            self.assertIn("model claude-opus-5-5", got["text"])
            self.assertIn("notes seen", got["text"])
            self.assertFalse(
                os.path.exists(server.LABELS_FILE)
            )  # phrasing saves nothing
            self.assertEqual(
                self.api.call("POST", "/api/lab/phrase", dict(body, notes=" "))[0], 400
            )
        finally:
            server.CLAUDE_CMD = "claude"

    def test_the_conversation_sends_the_chart_and_follow_ups_are_a_conversation(self):
        fake = os.path.join(server.LAB_DIR, "fake_claude.py")
        with open(fake, "w", encoding="utf-8") as f:
            f.write(
                "import sys\n"
                "prompt = sys.stdin.read()\n"
                "print('chart seen' if 'FVG (1H)' in prompt and 'my line' in prompt else 'no chart')\n"
                "print('follow-up' if 'This is a conversation' in prompt else 'first')\n"
            )
        server.CLAUDE_CMD = fake
        try:
            chart = {
                "fvgs": [{"name": "FVG (1H)", "top": 2, "bottom": 1}],
                "drawings": [{"tool": "hline", "text": "my line"}],
            }
            body = {
                "id": "sweep|SOL|15m|1",
                "decision": "skip",
                "message": "is there an FVG under the entry?",
                "chart": chart,
            }
            got = self.api.call("POST", "/api/lab/teach", body)[1]
            self.assertIn("chart seen", got["reply"])
            self.assertIn("first", got["reply"])
            got = self.api.call(
                "POST", "/api/lab/teach", dict(body, message="and the RSI?")
            )[1]
            self.assertIn("follow-up", got["reply"])
            self.assertEqual(len(got["dialog"]), 4)
            self.assertEqual(
                self.api.call("POST", "/api/lab/teach", dict(body, chart="x"))[0], 400
            )
            # the agreed conclusion is kept with the setup
            self.api.call(
                "POST",
                "/api/lab/label",
                {
                    "id": "sweep|SOL|15m|1",
                    "decision": "skip",
                    "conclusion": "skip when the 1H swept a level against",
                },
            )
            labels = self.api.call("GET", "/api/lab/review")[1]["labels"]
            self.assertEqual(
                labels["sweep|SOL|15m|1"]["conclusion"],
                "skip when the 1H swept a level against",
            )
            self.assertEqual(len(labels["sweep|SOL|15m|1"]["dialog"]), 4)
        finally:
            server.CLAUDE_CMD = "claude"

    def test_bad_labels_are_refused(self):
        for bad in (
            {},
            {"id": ""},
            {"id": "a", "mine": "yes"},
            {"id": "a", "decision": "maybe"},
            {"id": "a", "reason": "x" * 3000},
            {"id": "a", "submitted": "yes"},
            {"id": "a", "submitted": True},  # a submitted review needs take or skip
        ):
            self.assertEqual(self.api.call("POST", "/api/lab/label", bad)[0], 400, bad)
        self.assertFalse(os.path.exists(server.LABELS_FILE))


if __name__ == "__main__":
    unittest.main()
