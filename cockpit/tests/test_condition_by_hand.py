"""A condition written by him, part by part, and counted, with Claude switched off (docs/simulator/plan-additions.md A5,
a5-003). The reader checks what he writes and says it back. Claude is never asked: a stand-in that fails on any call
and logs it shows no call at all. Run with: npm run test:server"""

import json
import os
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_conditions as TC

import claude_runner

MOCK = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "..",
    "tools",
    "test-world",
    "mock-chat.py",
)


class ByHandWithClaudeOff(TC.ConditionsBase):
    def claude_off(self):
        """Claude is off: every call fails, and is logged so the test sees it was never made."""
        self.log = os.path.join(self.fake_dir, "claude-off.jsonl")
        self.saved_env = {
            k: os.environ.get(k) for k in ("NEXUS_MOCK_CHAT", "NEXUS_MOCK_CHAT_LOG")
        }
        os.environ["NEXUS_MOCK_CHAT"] = "error"
        os.environ["NEXUS_MOCK_CHAT_LOG"] = self.log
        claude_runner.CLAUDE_CMD = MOCK

    def tearDown(self):
        for k, v in getattr(self, "saved_env", {}).items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        super().tearDown()

    def calls(self):
        if not os.path.exists(self.log):
            return []
        with open(self.log, encoding="utf-8") as f:
            return [json.loads(x) for x in f if x.strip()]

    def test_he_writes_a_stop_part_by_part_keeps_it_and_counts_with_claude_off(self):
        sid, ids = (
            self.setup_ready()
        )  # the setup reached with the scripted Claude, as every condition test does
        self.claude_off()
        lid = ids["Your stop"]
        before = next(x for x in self.how()["lines"] if x["id"] == lid)["condition"][
            "condition"
        ]
        # his own stop, written as the reader's grammar takes it: 0.5 percent under the price at the close
        mine = {"level": {"ref": {"fact": "price"}, "pct": -0.5}}
        self.assertNotEqual(mine, before)
        st, _, got = self.act(
            f"/lines/{lid}/condition/write", {"condition": mine}, "w1"
        )
        self.assertEqual(st, 200, got)
        cond = next(x for x in got["lines"] if x["id"] == lid)["condition"]
        self.assertEqual(
            (cond["status"], cond["by"], cond["condition"]), ("proposed", "hand", mine)
        )
        self.assertIn("minus 0.5 percent", cond["words"], "the reader says it back")
        self.assertEqual(self.act(f"/lines/{lid}/condition/keep", {}, "wk1")[0], 200)
        # counted, still with Claude off: the count is the reader's own run
        self.assertEqual(
            self.act(f"/setups/{sid}/bar", {"low": 5, "high": 60}, "bar1")[0], 200
        )
        self.assertEqual(self.act(f"/setups/{sid}/count", {}, "cn1")[0], 202)
        check = self.wait_count(sid, 1)
        self.assertTrue(check["count"])
        self.assertEqual(self.calls(), [], "Claude was never asked")

    def test_what_the_reader_cannot_check_is_refused_with_its_reason(self):
        sid, ids = self.setup_ready()
        self.claude_off()
        lid = ids["Your stop"]
        st, _, got = self.act(
            f"/lines/{lid}/condition/write",
            {"condition": {"level": {"ref": {"fact": "nothing"}}}},
            "w2",
        )
        self.assertEqual((st, self.kind(got)), (422, "condition-refused"))
        self.assertIn("nothing", got["detail"])
        st, _, got = self.act(
            f"/lines/{lid}/condition/write", {"condition": "a stop"}, "w3"
        )
        self.assertEqual(st, 422)
        self.assertEqual(self.calls(), [], "Claude was never asked")


if __name__ == "__main__":
    unittest.main()
