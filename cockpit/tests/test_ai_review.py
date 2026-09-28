"""The optional AI opinion on the server (cockpit/server/ai_review.py): validation, the local Claude executable (a fake one
here, tests/fixtures/fake-claude), timeouts, a missing executable, one review per setup, outcomes, and the switch that keeps it
off by default. Run with: npm run test:server"""

import json
import os
import shutil
import tempfile
import time
import unittest

# The shared setup points the server at a temporary data folder BEFORE it is imported. Importing server.py any other way
# would make it use the real cockpit/data, and the other server tests would then write into the trader's journal.
import test_server as base  # noqa: I001  (must come before ai_review and http_utils)

import ai_review  # noqa: E402
from http_utils import HttpError  # noqa: E402

server = base.server
HERE = os.path.dirname(os.path.abspath(__file__))
REAL_DATA = os.path.normcase(os.path.realpath(os.path.join(HERE, "..", "data")))
assert os.path.normcase(os.path.realpath(server.JOURNAL_DIR)) != REAL_DATA, (
    "the tests must never use the real data folder"
)

FAKE = os.path.join(
    HERE,
    "fixtures",
    "fake-claude",
    "fake_claude.cmd" if os.name == "nt" else "fake_claude",
)
ENV_KEYS = (
    "NEXUS_AI_REVIEW",
    "NEXUS_AI_TIMEOUT",
    "NEXUS_AI_THRESHOLD",
    "CLAUDE_BIN",
    "FAKE_CLAUDE_MODE",
    "FAKE_CLAUDE_COUNT",
    "FAKE_CLAUDE_ARGS",
    "FAKE_CLAUDE_DELAY",
    "FAKE_CLAUDE_CONFIDENCE",
)


def snapshot(sid="ALGO|x|1", age_ms=60_000):
    now = int(time.time() * 1000)
    return {
        "version": "ai-snap-1",
        "setupId": sid,
        "confirmedAt": now - age_ms,
        "coin": "ALGO",
        "entry": 0.1,
        "stop": 0.098,
        "target": 0.105,
    }


def wait_done(rv, sid, seconds=20):
    end = time.time() + seconds
    while time.time() < end:
        rec = rv.reviews.get(sid)
        if rec and rec["status"] != "pending":
            return rec
        time.sleep(0.05)
    raise AssertionError("the review did not finish")


class Base(unittest.TestCase):
    def setUp(self):
        self.saved = {k: os.environ.get(k) for k in ENV_KEYS}
        self.dir = tempfile.mkdtemp(prefix="nexus-ai-")
        os.environ["CLAUDE_BIN"] = FAKE
        os.environ["FAKE_CLAUDE_COUNT"] = os.path.join(self.dir, "count.txt")
        os.environ["FAKE_CLAUDE_ARGS"] = os.path.join(self.dir, "args.json")
        os.environ["FAKE_CLAUDE_MODE"] = "take"
        os.environ["NEXUS_AI_TIMEOUT"] = "20"

    def tearDown(self):
        for k, v in self.saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        shutil.rmtree(self.dir, ignore_errors=True)

    def calls(self):
        try:
            with open(os.environ["FAKE_CLAUDE_COUNT"], encoding="utf-8") as f:
                return len(f.read())
        except OSError:
            return 0


class Validation(unittest.TestCase):
    def test_a_valid_answer_is_kept_short_and_clean(self):
        v = ai_review.validate(
            '{"decision":"watch","confidence":0.6,"reason":"  Wait for NY. ","risks":["a","b","c","d"," "]}'
        )
        self.assertEqual(
            v,
            {
                "decision": "watch",
                "confidence": 0.6,
                "reason": "Wait for NY.",
                "risks": ["a", "b", "c"],
            },
        )

    def test_text_around_the_json_object_is_ignored(self):
        self.assertEqual(
            ai_review.validate(
                'Sure:\n{"decision":"take","confidence":1,"reason":"ok","risks":[]}\nDone'
            )["decision"],
            "take",
        )

    def test_malformed_answers_are_rejected(self):
        for bad in (
            "take it",
            "{not json}",
            '{"decision":"buy","confidence":0.9,"reason":"x"}',
            '{"decision":"take","confidence":1.5,"reason":"x"}',
            '{"decision":"take","confidence":true,"reason":"x"}',
            '{"decision":"take","confidence":"high","reason":"x"}',
            '{"decision":"take","confidence":0.9,"reason":""}',
            '{"decision":"take","confidence":0.9,"reason":"x","risks":"many"}',
            "",
        ):
            with self.assertRaises(ValueError, msg=bad):
                ai_review.validate(bad)


class Reviews(Base):
    def test_a_fresh_setup_is_pending_then_decided_with_every_field_saved(self):
        rv = ai_review.Reviewer(self.dir)
        rec, started = rv.request(snapshot())
        self.assertTrue(started)
        self.assertEqual(rec["status"], "pending")
        done = wait_done(rv, "ALGO|x|1")
        self.assertEqual(done["status"], "done")
        self.assertEqual(done["decision"], "take")
        self.assertEqual(done["confidence"], 0.82)
        self.assertEqual(done["reason"], "Fake take answer.")
        self.assertEqual(done["promptVersion"], ai_review.PROMPT_VERSION)
        self.assertEqual(done["snapshotVersion"], "ai-snap-1")
        self.assertEqual(done["levels"], {"entry": 0.1, "stop": 0.098, "target": 0.105})
        self.assertIn("requestedAt", done)
        self.assertIn("decidedAt", done)
        with open(os.path.join(self.dir, "ai-reviews.json"), encoding="utf-8") as f:
            saved = json.load(f)
        self.assertEqual(saved["version"], 2)
        self.assertEqual(saved["preEntry"]["ALGO|x|1"]["decision"], "take")
        self.assertEqual(
            saved["postTrade"], {}, "pre-entry and post-trade records stay apart"
        )

    def test_the_first_file_format_is_read_as_pre_entry_reviews(self):
        with open(
            os.path.join(self.dir, "ai-reviews.json"), "w", encoding="utf-8"
        ) as f:
            json.dump(
                {"OLD|1": {"setupId": "OLD|1", "status": "done", "decision": "skip"}}, f
            )
        rv = ai_review.Reviewer(self.dir)
        self.assertEqual(rv.reviews["OLD|1"]["decision"], "skip")
        self.assertEqual(rv.data["corrections"], {})
        self.assertFalse(
            rv.request(snapshot("OLD|1"))[1],
            "an old review is still one review per setup",
        )

    def test_claude_runs_without_tools_in_an_empty_folder_and_gets_only_the_snapshot(
        self,
    ):
        rv = ai_review.Reviewer(self.dir)
        rv.request(snapshot())
        wait_done(rv, "ALGO|x|1")
        with open(os.environ["FAKE_CLAUDE_ARGS"], encoding="utf-8") as f:
            a = json.load(f)
        self.assertIn("-p", a["args"])
        self.assertEqual(a["args"][a["args"].index("--tools") + 1], "")
        self.assertEqual(
            os.path.normcase(os.path.realpath(a["cwd"])),
            os.path.normcase(os.path.realpath(os.path.join(self.dir, "ai-work"))),
        )
        self.assertEqual(os.listdir(os.path.join(self.dir, "ai-work")), [])
        self.assertLess(a["promptChars"], 4000)

    def test_one_review_per_setup_ever(self):
        rv = ai_review.Reviewer(self.dir)
        rv.request(snapshot())
        wait_done(rv, "ALGO|x|1")
        rec, started = rv.request(snapshot())
        self.assertFalse(started)
        self.assertEqual(rec["status"], "done")
        again = ai_review.Reviewer(self.dir)  # a restarted server remembers it too
        self.assertFalse(again.request(snapshot())[1])
        time.sleep(0.3)
        self.assertEqual(self.calls(), 1)

    def test_the_snapshot_is_saved_once_and_never_overwritten(self):
        rv = ai_review.Reviewer(self.dir)
        rv.request(snapshot())
        wait_done(rv, "ALGO|x|1")
        path = rv._snapshot_path("ALGO|x|1")
        with open(path, encoding="utf-8") as f:
            first = f.read()
        changed = dict(snapshot(), entry=999)
        rv.request(changed)
        with open(path, encoding="utf-8") as f:
            self.assertEqual(f.read(), first)

    def test_malformed_output_is_unavailable_never_an_approval(self):
        for mode in ("garbage", "bad"):
            os.environ["FAKE_CLAUDE_MODE"] = mode
            rv = ai_review.Reviewer(self.dir)
            rv.request(snapshot("S|" + mode))
            rec = wait_done(rv, "S|" + mode)
            self.assertEqual(rec["status"], "unavailable")
            self.assertNotIn("decision", rec)
            self.assertIn("invalid answer", rec["error"])

    def test_a_timeout_is_unavailable(self):
        os.environ["FAKE_CLAUDE_MODE"] = "sleep"
        os.environ["NEXUS_AI_TIMEOUT"] = "1"
        rv = ai_review.Reviewer(self.dir)
        t0 = time.time()
        rv.request(snapshot())
        rec = wait_done(rv, "ALGO|x|1", seconds=30)
        self.assertEqual(rec["status"], "unavailable")
        self.assertIn("time limit", rec["error"])
        self.assertLess(time.time() - t0, 25)

    def test_a_missing_executable_is_unavailable(self):
        os.environ["CLAUDE_BIN"] = os.path.join(self.dir, "no-such-claude")
        rv = ai_review.Reviewer(self.dir)
        rv.request(snapshot())
        rec = wait_done(rv, "ALGO|x|1")
        self.assertEqual(rec["status"], "unavailable")
        self.assertIn("not found", rec["error"])

    def test_a_crash_is_unavailable(self):
        os.environ["FAKE_CLAUDE_MODE"] = "fail"
        rv = ai_review.Reviewer(self.dir)
        rv.request(snapshot())
        self.assertEqual(wait_done(rv, "ALGO|x|1")["status"], "unavailable")

    def test_only_a_fresh_setup_is_reviewed_and_bad_snapshots_are_refused(self):
        rv = ai_review.Reviewer(self.dir)
        with self.assertRaises(LookupError):
            rv.request(snapshot(age_ms=2 * 3600_000))
        for bad in (
            None,
            {},
            dict(snapshot(), setupId=""),
            dict(snapshot(), entry="0.1"),
        ):
            with self.assertRaises(ValueError):
                rv.request(bad)
        self.assertEqual(rv.reviews, {})
        self.assertEqual(self.calls(), 0)

    def test_fresh_is_judged_at_the_moment_the_snapshot_was_made_never_later_than_the_server_clock(
        self,
    ):
        rv = ai_review.Reviewer(self.dir)
        now = int(time.time() * 1000)
        replay = dict(
            snapshot("replay"),
            createdAt=now - 5 * 86400_000,
            confirmedAt=now - 5 * 86400_000 - 60_000,
        )
        self.assertTrue(
            rv.request(replay)[1],
            "a replayed day on the page is judged at its own time",
        )
        future = dict(
            snapshot("future"), createdAt=now + 3600_000, confirmedAt=now - 2 * 3600_000
        )
        with self.assertRaises(LookupError):
            rv.request(future)

    def test_the_outcome_is_added_once_the_trade_closes(self):
        rv = ai_review.Reviewer(self.dir)
        rv.request(snapshot())
        wait_done(rv, "ALGO|x|1")
        self.assertNotIn(
            "outcome", rv.all([{"id": "ALGO|x|1", "status": "open"}])["ALGO|x|1"]
        )
        out = rv.all(
            [
                {
                    "id": "ALGO|x|1",
                    "status": "closed",
                    "rMultiple": -1.04,
                    "exitKind": "stop",
                    "resolvedTime": 5,
                }
            ]
        )
        self.assertEqual(
            out["ALGO|x|1"]["outcome"],
            {"exitKind": "stop", "rMultiple": -1.04, "resolvedTime": 5},
        )
        self.assertIn(
            "outcome",
            ai_review.Reviewer(self.dir).reviews["ALGO|x|1"],
            "saved to the file",
        )


class Switch(Base):
    def test_off_by_default_the_endpoints_change_nothing_and_never_run_claude(self):
        os.environ.pop("NEXUS_AI_REVIEW", None)
        self.assertEqual(server.ai_state(), {"enabled": False})
        with self.assertRaises(HttpError) as cm:
            server.ai_request({"snapshot": snapshot()})
        self.assertEqual(cm.exception.code, "ai_disabled")
        time.sleep(0.2)
        self.assertEqual(self.calls(), 0)

    def test_on_the_state_has_the_threshold_and_the_reviews(self):
        os.environ["NEXUS_AI_REVIEW"] = "1"
        os.environ["NEXUS_AI_THRESHOLD"] = "0.8"
        old = server.JOURNAL_DIR
        server.JOURNAL_DIR = self.dir
        try:
            res = server.ai_request({"snapshot": snapshot()})
            self.assertTrue(res["started"])
            with self.assertRaises(HttpError) as cm:
                server.ai_request({"snapshot": snapshot("old", age_ms=3 * 3600_000)})
            self.assertEqual(cm.exception.code, "not_fresh")
            wait_done(server.ai_reviewer(), "ALGO|x|1")
            st = server.ai_state()
            self.assertEqual(st["threshold"], 0.8)
            self.assertEqual(st["reviews"]["ALGO|x|1"]["decision"], "take")
        finally:
            server.JOURNAL_DIR = old


if __name__ == "__main__":
    unittest.main()
