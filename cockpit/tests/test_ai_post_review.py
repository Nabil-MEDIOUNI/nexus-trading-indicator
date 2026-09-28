"""The post-trade AI review through the real server: a saved loss starts it at once, the after-exit verdict enriches the same
review later, one review per trade, strict answers, the manual rules, the trader's decisions, and nothing live ever changes.
The trade is the ALGO long of 2026-09-19 from the saved Kraken candles (tests/fixtures), Claude is the fake one.
Run with: npm run test:server"""

import json
import os
import subprocess
import time
import unittest

import test_server as base  # noqa: I001  (sets the temporary data folder before server.py loads)

import ai_review  # noqa: E402

server = base.server
HERE = os.path.dirname(os.path.abspath(__file__))
FIXTURE = os.path.join(HERE, "fixtures", "kraken-algo-2026-09-19.json")
FAKE = os.path.join(
    HERE,
    "fixtures",
    "fake-claude",
    "fake_claude.cmd" if os.name == "nt" else "fake_claude",
)
ENV = {
    "NEXUS_AI_REVIEW": "1",
    "CLAUDE_BIN": FAKE,
    "NEXUS_AI_TIMEOUT": "30",
    "NEXUS_POST_REVIEW_FIXTURE": FIXTURE,
    "NEXUS_POST_REVIEW_NOW": "",
    "FAKE_CLAUDE_POST_MODE": "correction",
    "FAKE_CLAUDE_COUNT": "",
    "FAKE_CLAUDE_DELAY": "0",
}

# the trade as the journal saves the detection (made by the detector from the fixture candles)
_JS = """
const S=require('./cockpit/engine/detector.js');const d=require('./cockpit/tests/fixtures/kraken-algo-2026-09-19.json');
// This fixture is intentionally an older research-style trade; keep the AI review test independent of the current live style list.
const s=S.scan(S.prepare(d,{fee:0.0005}),[S.STYLE_SWEEP],{fromTime:Date.UTC(2026,8,19,6,0)}).setups[0];
process.stdout.write(JSON.stringify({s:{key:s.key,time:s.time,entryTime:s.entryTime,sess:s.sess,dir:s.dir,grade:s.grade,pattern:s.pattern,
entry:s.entry,stop:s.stop,target:s.target,rewardR:s.rewardR,styleId:s.styleId,facts:s.facts},now:d.m5[d.m5.length-1].time+300000}));
"""
_OUT = json.loads(
    subprocess.run(
        ["node", "-e", _JS],
        cwd=os.path.join(HERE, "..", ".."),
        capture_output=True,
        text=True,
        check=True,
    ).stdout
)
SETUP, NOW = _OUT["s"], _OUT["now"]
MISSED_AT = 1789805700000  # 2026-09-19 08:15 UTC


class PostReview(base.ServerCase):
    def setUp(self):
        super().setUp()
        self.saved = {k: os.environ.get(k) for k in ENV}
        os.environ.update(ENV)
        os.environ["NEXUS_POST_REVIEW_NOW"] = str(NOW)
        os.environ["FAKE_CLAUDE_COUNT"] = os.path.join(base.TMP, "claude-calls.txt")
        server._AI = None  # a fresh reviewer on the cleared test folder

    def tearDown(self):
        for k, v in self.saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        server._AI = None

    def calls(self):
        try:
            with open(os.environ["FAKE_CLAUDE_COUNT"], encoding="utf-8") as f:
                return len(f.read())
        except OSError:
            return 0

    def save_loss(self, id=None, source="auto", won=False, **over):
        tid = id or "ALGO|" + SETUP["key"]
        snap = {"styleId": SETUP["styleId"], "facts": SETUP["facts"]}
        if source == "auto":
            snap.update(sweepTime=SETUP["time"], entryTime=SETUP["entryTime"])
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
            source=source,
            snapshot=snap,
        )
        body.update(over)
        self.assertEqual(self.api.call("POST", "/api/journal", body)[0], 200)
        close = dict(
            id=tid,
            status="closed",
            outcome="win" if won else "loss",
            rMultiple=1.46 if won else -1.04,
            exitKind="target" if won else "stop",
            exitPrice=SETUP["target"] if won else SETUP["stop"],
            resolvedTime=SETUP["time"] + 7_200_000,
        )
        self.assertEqual(self.api.call("POST", "/api/journal", close)[0], 200)
        return tid

    def state(self):
        return self.api.call("GET", "/api/ai")[1]

    def wait(self, tid, seconds=60):
        end = time.time() + seconds
        while time.time() < end:
            rec = (self.state().get("postTrade") or {}).get(tid)
            if rec and rec["status"] != "pending":
                return rec
            time.sleep(0.2)
        raise AssertionError("the post-trade review did not finish")

    # ---- the flow

    def test_an_automatic_loss_is_reviewed_at_once_with_a_correction_and_the_original_setup(
        self,
    ):
        tid = self.save_loss()
        rec = self.wait(tid)
        self.assertEqual(rec["status"], "done", rec.get("error"))
        self.assertEqual(rec["kind"], "postTrade")
        self.assertEqual(rec["source"], "auto")
        self.assertEqual(rec["lossType"], "stop_placement_issue")
        self.assertIsNone(rec["manualCompliance"])
        self.assertNotIn(
            "postExit", rec, "the review does not wait for the after-exit window"
        )
        st = self.state()
        corr = st["corrections"][tid]
        self.assertEqual(corr["kind"], "aiCorrection")
        self.assertTrue(corr["condition"].startswith("skip:"))
        self.assertEqual(
            st["reviews"], {}, "pre-entry and post-trade reviews stay apart"
        )

    def test_the_after_exit_verdict_enriches_the_same_review_without_a_second_one(self):
        tid = self.save_loss()
        self.wait(tid)
        verdict = {
            "verdict": "stop-too-tight",
            "text": "Price reached the old target after the stop.",
            "endAt": SETUP["time"] + 9 * 3_600_000,
        }
        self.assertEqual(
            self.api.call(
                "POST", "/api/journal/annotate", {"id": tid, "afterExit": verdict}
            )[0],
            200,
        )
        rec = self.state()["postTrade"][tid]
        self.assertEqual(rec["postExit"]["verdict"], "stop-too-tight")
        self.assertTrue(rec["postExit"]["reachedOldTarget"])
        self.assertTrue(rec["postExit"]["stopTooTight"])
        self.assertFalse(rec["postExit"]["continuedAgainst"])
        self.assertEqual(self.calls(), 1, "one Claude call for the trade")

    def test_one_review_per_trade_even_when_the_loss_is_saved_again(self):
        tid = self.save_loss()
        self.wait(tid)
        self.api.call(
            "POST",
            "/api/journal",
            {
                "id": tid,
                "status": "closed",
                "outcome": "loss",
                "rMultiple": -1.04,
                "exitKind": "stop",
            },
        )
        self.assertEqual(
            self.api.call("POST", "/api/ai/post-review", {"id": tid})[1]["started"],
            False,
        )
        time.sleep(0.5)
        self.assertEqual(self.calls(), 1)

    def test_a_manual_loss_gets_the_manual_compliance_and_never_blames_the_detector(
        self,
    ):
        os.environ["FAKE_CLAUDE_POST_MODE"] = "manual"
        tid = self.save_loss(
            "m-1", source="manual", time=1789804800000
        )  # 08:00: no Nexus setup then
        rec = self.wait(tid)
        self.assertEqual(rec["status"], "done", rec.get("error"))
        self.assertEqual(rec["source"], "manual")
        self.assertEqual(rec["manualCompliance"], "outside_strategy")
        self.assertNotEqual(rec["lossType"], "detector_false_positive")

    def test_a_manual_win_nexus_missed_names_the_failed_check(self):
        os.environ["FAKE_CLAUDE_POST_MODE"] = "missed"
        # 08:15 UTC is London. London 1H pullback is not in the live scan (docs/cockpit.md section 11), so Nexus lists its checks,
        # names the one that failed (the 1H EMA was not with the trade) and offers no relax correction: only a live style's
        # relaxable check can be loosened (the correction path is covered below with a relaxable check).
        tid = self.save_loss("m-missed", source="manual", won=True, time=MISSED_AT)
        rec = self.wait(tid)
        self.assertEqual(rec["status"], "done", rec.get("error"))
        self.assertTrue(rec["won"])
        self.assertEqual(rec["lossType"], "not_a_loss")
        self.assertEqual(rec["blockingCheck"], "check:london-pullback:1")
        self.assertEqual(rec["nexusChecks"]["trigger"]["minutesBeforeEntry"], 5)
        self.assertEqual(
            [c["id"] for c in rec["nexusChecks"]["checks"] if not c["pass"]],
            ["check:london-pullback:1"],
        )
        self.assertEqual(rec["nexusChecks"]["shown"], [])
        self.assertEqual(self.state()["corrections"], {})

    def test_a_relax_on_a_check_that_passed_is_refused(self):
        os.environ["FAKE_CLAUDE_POST_MODE"] = "badrelax"
        rec = self.wait(
            self.save_loss("m-bad", source="manual", won=True, time=MISSED_AT)
        )
        self.assertEqual(rec["status"], "unavailable")
        self.assertIn("condition", rec["error"])
        self.assertEqual(self.state()["corrections"], {})

    def test_an_automatic_win_is_not_reviewed(self):
        tid = self.save_loss("ALGO|won", won=True)
        time.sleep(0.5)
        self.assertNotIn(tid, self.state().get("postTrade") or {})
        self.assertEqual(
            self.api.call("POST", "/api/ai/post-review", {"id": tid})[0], 409
        )
        self.assertEqual(self.calls(), 0)

    def test_try_again_reruns_only_an_unavailable_review(self):
        os.environ["CLAUDE_BIN"] = os.path.join(base.TMP, "no-such-claude")
        tid = self.save_loss("ALGO|retry")
        self.assertEqual(self.wait(tid)["status"], "unavailable")
        os.environ["CLAUDE_BIN"] = FAKE
        call = lambda retry: self.api.call(  # noqa: E731
            "POST", "/api/ai/post-review", {"id": tid, "retry": retry}
        )[1]
        self.assertFalse(call(False)["started"], "without retry nothing runs again")
        self.assertTrue(call(True)["started"])
        rec = self.wait(tid)
        self.assertEqual(rec["status"], "done", rec.get("error"))
        self.assertFalse(call(True)["started"], "a finished review is never redone")
        self.assertEqual(self.calls(), 1)

    def test_a_same_time_alternative_becomes_the_shadow_position(self):
        os.environ["FAKE_CLAUDE_POST_MODE"] = "shadow"
        tid = self.save_loss()
        rec = self.wait(tid)
        self.assertEqual(rec["status"], "done", rec.get("error"))
        self.assertEqual(rec["counterfactual"], "same_time_candidate")
        self.assertEqual(rec["shadow"]["confirmedAt"], rec["entryAt"])
        self.assertIn(rec["shadow"]["id"].split(":")[0], ("variant", "setup"))

    def test_a_normal_loss_proposes_no_correction(self):
        os.environ["FAKE_CLAUDE_POST_MODE"] = "normal"
        tid = self.save_loss()
        rec = self.wait(tid)
        self.assertEqual(rec["lossType"], "normal_loss")
        self.assertEqual(self.state()["corrections"], {})

    # ---- failures are unavailable, never a change

    def test_bad_answers_become_unavailable(self):
        for mode, why in (
            ("garbage", "invalid answer"),
            ("badcand", "candidate"),
            ("extra", "unexpected fields"),
        ):
            os.environ["FAKE_CLAUDE_POST_MODE"] = mode
            server._AI = None
            tid = self.save_loss("ALGO|" + SETUP["key"] + "|" + mode)
            rec = self.wait(tid)
            self.assertEqual(rec["status"], "unavailable", mode)
            self.assertIn(why, rec["error"], mode)
            self.assertNotIn("lossType", rec, mode)
            entry = next(
                e
                for e in self.api.call("GET", "/api/journal")[1]["entries"]
                if e["id"] == tid
            )
            self.assertEqual(entry["stop"], SETUP["stop"], "the trade is never changed")

    def test_a_missing_claude_and_a_timeout_are_unavailable(self):
        os.environ["CLAUDE_BIN"] = os.path.join(base.TMP, "no-such-claude")
        rec = self.wait(self.save_loss("ALGO|a"))
        self.assertIn("not found", rec["error"])
        os.environ["CLAUDE_BIN"] = FAKE
        os.environ["FAKE_CLAUDE_DELAY"] = "5"
        os.environ["NEXUS_AI_TIMEOUT"] = "1"
        server._AI = None
        rec = self.wait(self.save_loss("ALGO|b"), seconds=90)
        self.assertEqual(rec["status"], "unavailable")

    # ---- the trader

    def test_keep_reject_and_later_are_recorded_and_never_change_a_live_setting(self):
        approved = os.path.join(base.TMP, "approved-settings.json")
        tid = self.save_loss()
        self.wait(tid)
        for d in ("later", "reject", "keep"):
            status, body = self.api.call(
                "POST", "/api/ai/correction", {"id": tid, "decision": d, "note": "test"}
            )
            self.assertEqual(status, 200)
            self.assertEqual(body["decision"]["decision"], d)
            self.assertEqual(self.state()["decisions"][tid]["decision"], d)
        self.assertFalse(
            os.path.exists(approved), "keep never writes the approved settings"
        )
        self.assertEqual(
            self.api.call(
                "POST", "/api/ai/correction", {"id": tid, "decision": "apply"}
            )[0],
            400,
        )
        self.assertEqual(
            self.api.call(
                "POST", "/api/ai/correction", {"id": "nope", "decision": "keep"}
            )[0],
            404,
        )
        items = [
            {
                "key": "skip:rsi-cross50",
                "condition": "skip:rsi-cross50",
                "status": "promising, not live",
                "cases": {"kept": 1},
            }
        ]
        self.assertEqual(
            self.api.call("POST", "/api/ai/research", {"items": items})[0], 200
        )
        self.assertFalse(self.state()["research"]["skip:rsi-cross50"]["live"])
        self.assertFalse(
            os.path.exists(approved), "research never writes the approved settings"
        )

    def test_a_rejected_correction_is_not_proposed_again(self):
        first = self.save_loss("ALGO|first")
        self.wait(first)
        self.api.call(
            "POST",
            "/api/ai/correction",
            {"id": first, "decision": "reject", "note": "not for me"},
        )
        second = self.save_loss("ALGO|second")
        self.wait(second)
        c = self.state()["corrections"][second]
        self.assertEqual(
            c["condition"], self.state()["corrections"][first]["condition"]
        )
        self.assertEqual(c.get("suppressed"), "rejected before")

    def test_off_by_default_a_loss_starts_nothing(self):
        os.environ.pop("NEXUS_AI_REVIEW", None)
        self.save_loss()
        time.sleep(0.5)
        self.assertEqual(self.api.call("GET", "/api/ai")[1], {"enabled": False})
        self.assertEqual(self.calls(), 0)
        self.assertFalse(os.path.exists(os.path.join(base.TMP, "ai-reviews.json")))


class PostValidation(unittest.TestCase):
    SNAP = {
        "entryAt": 1000,
        "source": "auto",
        "allowedConditions": ["h4int-against", "vol-wild"],
        "candidates": [
            {"id": "no_trade", "kind": "no_trade"},
            {"id": "original", "kind": "original", "confirmedAt": 1000},
            {
                "id": "variant:target-1.5R",
                "kind": "variant",
                "confirmedAt": 1000,
                "entry": 1,
                "stop": 0.9,
                "target": 1.15,
            },
            {"id": "setup:late", "kind": "setup", "confirmedAt": 1900},
        ],
    }
    OK = {
        "entryVerdict": "valid",
        "lossType": "normal_loss",
        "counterfactual": "original_setup",
        "candidateId": None,
        "correction": "",
        "condition": "",
        "reason": "Fine.",
        "nexusEvidence": [],
        "confidence": 0.5,
        "risks": [],
        "manualCompliance": None,
    }

    def check(self, **over):
        return ai_review.validate_post(json.dumps(dict(self.OK, **over)), self.SNAP)

    def test_a_valid_answer(self):
        self.assertEqual(self.check()["lossType"], "normal_loss")

    def test_exact_values_only(self):
        for bad in (
            {"entryVerdict": "bad"},
            {"lossType": "unlucky"},
            {"counterfactual": "later_entry"},
            {"confidence": 2},
            {"condition": "skip:not-a-feature"},
            {"condition": "rewrite:h4int-against"},
            {"reason": "x" * 500},
            {"correction": "x" * 300},
        ):
            with self.assertRaises(ValueError, msg=bad):
                self.check(**bad)

    def test_same_time_candidates_only(self):
        self.assertEqual(
            self.check(
                counterfactual="same_time_candidate", candidateId="variant:target-1.5R"
            )["shadow"]["target"],
            1.15,
        )
        for cid in ("setup:late", "made-up", "original", "no_trade", None):
            with self.assertRaises(ValueError, msg=cid):
                self.check(counterfactual="same_time_candidate", candidateId=cid)
        with self.assertRaises(ValueError):
            self.check(
                candidateId="variant:target-1.5R"
            )  # a candidate without same_time_candidate

    def test_no_field_may_change_prices_or_risk(self):
        for k in ("entry", "stop", "target", "risk", "riskUsd"):
            with self.assertRaises(ValueError, msg=k):
                self.check(**{k: 1})

    def test_manual_rules(self):
        manual = dict(
            self.SNAP,
            source="manual",
            candidates=[{"id": "no_trade", "kind": "no_trade"}],
        )
        with self.assertRaises(ValueError):
            ai_review.validate_post(
                json.dumps(self.OK | {"counterfactual": "no_trade"}), manual
            )  # no compliance
        got = ai_review.validate_post(
            json.dumps(
                self.OK | {"counterfactual": "no_trade", "manualCompliance": "unknown"}
            ),
            manual,
        )
        self.assertEqual(got["manualCompliance"], "unknown")
        with self.assertRaises(ValueError):
            ai_review.validate_post(
                json.dumps(
                    self.OK
                    | {
                        "counterfactual": "no_trade",
                        "manualCompliance": "unknown",
                        "lossType": "detector_false_positive",
                    }
                ),
                manual,
            )
        with self.assertRaises(ValueError):
            self.check(
                manualCompliance="followed_strategy"
            )  # not for an automatic trade

    def test_a_win_and_the_nexus_checks(self):
        checks = [
            {"id": "relax:gate-ema", "text": "EMA", "pass": False},
            {"id": "relax:gate-h1sw", "text": "1H", "pass": True},
        ]
        snap = dict(
            self.SNAP,
            source="manual",
            after={"rMultiple": 1.4},
            entry={"nexusChecks": {"checks": checks}},
            allowedRelax=["relax:gate-ema"],
            allowedStyles=["style:continuation"],
        )
        win = self.OK | {"lossType": "not_a_loss", "manualCompliance": "unknown"}

        def check(**over):
            return ai_review.validate_post(json.dumps(win | over), snap)

        self.assertEqual(
            check(blockingCheck="relax:gate-ema", condition="relax:gate-ema")[
                "blockingCheck"
            ],
            "relax:gate-ema",
        )
        self.assertEqual(
            check(condition="style:continuation")["condition"], "style:continuation"
        )
        for bad in (
            {"lossType": "normal_loss"},  # a win is not a loss
            {"blockingCheck": "relax:gate-h1sw"},  # it passed
            {"condition": "relax:gate-h1sw"},  # only a failed check may be relaxed
            {"condition": "style:broken-level-retest"},  # not the matched setup
        ):
            with self.assertRaises(ValueError, msg=bad):
                check(**bad)
        with self.assertRaises(ValueError):  # not_a_loss on a loss
            self.check(lossType="not_a_loss")

    def test_future_data_in_the_entry_evidence_is_refused(self):
        snap = {
            "entryAt": 3_600_000,
            "entry": {
                "candles15m": [[0, 1, 1, 1, 1, 1]],
                "candles1h": [[0, 1, 1, 1, 1, 1]],
            },
            "candidates": [],
        }
        self.assertTrue(ai_review.entry_is_clean(snap))
        snap["entry"]["candles15m"].append([3_600_000, 1, 1, 1, 1, 1])
        self.assertFalse(ai_review.entry_is_clean(snap))


if __name__ == "__main__":
    unittest.main()
