"""What if through the real server: the alternatives Nexus had at a closed trade's entry (built by Nexus, with or without the
AI review), and the backtest of a change (the fake test tool here), queued once a day, never a live change. The AI review's
suggestion is backtested by itself. The trade is the ALGO long of 2026-09-19 from the saved Kraken candles (tests/fixtures).
Run with: npm run test:server"""

import os
import time
import unittest
import urllib.parse

import test_server as base  # noqa: I001  (sets the temporary data folder before server.py loads)

from test_ai_post_review import FAKE, FIXTURE, NOW, SETUP  # noqa: E402

server = base.server
HERE = os.path.dirname(os.path.abspath(__file__))
FAKE_TOOL = os.path.join(HERE, "fixtures", "fake-test-change.js")
ENV = {
    "NEXUS_AI_REVIEW": "",
    "CLAUDE_BIN": FAKE,
    "NEXUS_AI_TIMEOUT": "30",
    "NEXUS_POST_REVIEW_FIXTURE": FIXTURE,
    "NEXUS_POST_REVIEW_NOW": str(NOW),
    "NEXUS_TEST_CHANGE_TOOL": FAKE_TOOL,
    "FAKE_TEST_CHANGE_FAIL": "",
    "FAKE_CLAUDE_POST_MODE": "correction",
}
TID = "ALGO|" + SETUP["key"]


class WhatIf(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.saved = {k: os.environ.get(k) for k in ENV}
        os.environ.update(ENV)
        os.environ.pop("NEXUS_AI_REVIEW")
        server._AI = None
        server._WI = None

    def tearDown(self):
        for k, v in self.saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        server._AI = None
        server._WI = None

    def save_loss(self, tid=TID):
        snap = {
            "styleId": SETUP["styleId"],
            "facts": SETUP["facts"],
            "sweepTime": SETUP["time"],
            "entryTime": SETUP["entryTime"],
            "engineVersion": "2026-09-19-old",
        }
        body = dict(
            id=tid,
            status="open",
            coin="ALGO",
            tf="15m",
            time=SETUP["time"],
            sess=SETUP["sess"],
            pattern=SETUP["pattern"],
            dir=SETUP["dir"],
            grade=SETUP["grade"],
            entry=SETUP["entry"],
            stop=SETUP["stop"],
            target=SETUP["target"],
            rewardR=SETUP["rewardR"],
            riskUsd=50,
            source="auto",
            snapshot=snap,
        )
        self.assertEqual(self.api.call("POST", "/api/journal", body)[0], 200)
        close = dict(
            id=tid,
            status="closed",
            outcome="loss",
            rMultiple=-1.04,
            exitKind="stop",
            exitPrice=SETUP["stop"],
            resolvedTime=SETUP["time"] + 7_200_000,
        )
        self.assertEqual(self.api.call("POST", "/api/journal", close)[0], 200)
        return tid

    def alternatives(self, tid=TID):
        return self.api.call("GET", "/api/whatif?id=" + urllib.parse.quote(tid))

    def tests(self):
        return self.api.call("GET", "/api/whatif/tests")[1]["tests"]

    def wait_test(self, key, seconds=30):
        end = time.time() + seconds
        while time.time() < end:
            t = self.tests().get(key)
            if t and t["status"] != "pending":
                return t
            time.sleep(0.2)
        raise AssertionError("the test did not finish")

    # ---- the alternatives

    def test_a_closed_trade_gets_its_alternatives_with_the_ai_review_off(self):
        self.save_loss()
        status, a = self.alternatives()
        self.assertEqual(status, 200, a)
        ids = [c["id"] for c in a["candidates"]]
        self.assertIn("original", ids)
        variants = [c for c in a["candidates"] if c["kind"] == "variant"]
        self.assertTrue(variants, "another stop or target for the same setup")
        for c in variants:
            self.assertEqual(c["testKey"], c["id"], "each variant can be backtested")
            self.assertEqual(c["result"]["status"], "closed")
            self.assertEqual(c["confirmedAt"], a["entryAt"], "confirmed at the entry")
        self.assertEqual(a["engine"]["foundBy"], "2026-09-19-old")
        self.assertTrue(
            a["nexusChecks"]["checks"], "today's live checks at the trigger"
        )
        self.assertNotIn("no_trade", ids)
        self.assertTrue(
            os.listdir(os.path.join(base.TMP, "whatif")),
            "saved once every alternative ended",
        )
        self.assertEqual(self.alternatives()[1], a, "the second time from the file")

    def test_unknown_and_open_trades_have_no_alternatives(self):
        self.assertEqual(self.alternatives("nope")[0], 404)
        body = dict(
            id="ALGO|open",
            status="open",
            coin="ALGO",
            tf="15m",
            time=SETUP["time"],
            sess=SETUP["sess"],
            dir=1,
            grade="A+",
            entry=SETUP["entry"],
            stop=SETUP["stop"],
            target=SETUP["target"],
            riskUsd=50,
            source="auto",
        )
        self.api.call("POST", "/api/journal", body)
        self.assertEqual(self.alternatives("ALGO|open")[0], 409)

    # ---- the backtest of a change

    def test_a_change_is_backtested_once_a_day_in_the_background(self):
        status, body = self.api.call(
            "POST", "/api/whatif/test", {"key": "variant:stop-15m-swing"}
        )
        self.assertEqual(status, 200)
        self.assertTrue(body["started"])
        t = self.wait_test("variant:stop-15m-swing")
        self.assertEqual(t["status"], "done", t.get("error"))
        self.assertEqual(t["result"]["verdict"], "reject")
        self.assertEqual(t["result"]["variant"], "variant:stop-15m-swing")
        again = self.api.call(
            "POST", "/api/whatif/test", {"key": "variant:stop-15m-swing"}
        )[1]
        self.assertFalse(again["started"], "a test of today is not run again")
        self.assertFalse(
            os.path.exists(os.path.join(base.TMP, "approved-settings.json")),
            "a test never writes a setting",
        )

    def test_only_known_kinds_of_change_are_accepted(self):
        for key in (
            "",
            None,
            "rm -rf",
            "variant:",
            "condition:move:stop",
            "condition:skip:x;y",
            "stop=1",
        ):
            self.assertEqual(
                self.api.call("POST", "/api/whatif/test", {"key": key})[0], 400, key
            )
        self.assertTrue(
            self.api.call(
                "POST", "/api/whatif/test", {"key": "condition:relax:gate-ema"}
            )[1]["started"]
        )

    def test_a_failed_test_is_unavailable_and_can_run_again(self):
        os.environ["FAKE_TEST_CHANGE_FAIL"] = "1"
        self.api.call("POST", "/api/whatif/test", {"key": "variant:target-1.5R"})
        t = self.wait_test("variant:target-1.5R")
        self.assertEqual(t["status"], "unavailable")
        self.assertIn("backtest failed", t["error"])
        os.environ["FAKE_TEST_CHANGE_FAIL"] = ""
        self.assertTrue(
            self.api.call("POST", "/api/whatif/test", {"key": "variant:target-1.5R"})[
                1
            ]["started"]
        )
        self.assertEqual(self.wait_test("variant:target-1.5R")["status"], "done")

    def test_the_ai_suggestion_is_backtested_by_itself(self):
        os.environ["NEXUS_AI_REVIEW"] = "1"
        tid = self.save_loss()
        end = time.time() + 60
        while time.time() < end:
            rec = (self.api.call("GET", "/api/ai")[1].get("postTrade") or {}).get(tid)
            if rec and rec["status"] != "pending":
                break
            time.sleep(0.2)
        self.assertEqual(rec["status"], "done", rec.get("error"))
        key = "condition:" + rec["condition"]
        self.assertEqual(self.wait_test(key)["status"], "done")


if __name__ == "__main__":
    unittest.main()
