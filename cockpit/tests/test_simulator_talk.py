"""Level 4 step 3 (docs/simulator-level4-plan.md): the lesson talk. After a decision's result is shown (a position answered
and closed, a skip answered on a day over), he talks it through with Claude. The talk is stored apart from the decision
record, as the lesson, and never changed: a better understanding is a new version naming the one it replaces. Claude is
given what he has seen only, in R, never money. When Claude cannot run, his words stay and the answer says why."""

import json
import os

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_positions as TP
import test_simulator_why as TW

import claude_runner
import simulator_games as G

M, H = 60000, 3600000

FAKE = r"""import sys, os
prompt = sys.stdin.read()
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "prompts.jsonl"), "a", encoding="utf-8") as f:
    f.write(__import__("json").dumps(prompt) + "\n")
print("Your stop sat under the sweep, where the story is wrong. The target was the next high, 2 R away.")
"""
BROKEN = r"""import sys
sys.stdin.read()
print("not logged in", file=sys.stderr)
sys.exit(1)
"""


class Talk(TP.Level3Base):
    level4 = TW.Why.level4
    walk = TP.Playing.walk

    def setUp(self):
        super().setUp()
        # the prompt's 15 minute candles from the test's own minutes, never the store (its file would stay open)
        self.real_fetch = self.B.fetch
        self.B.fetch = lambda coin, tf, frm, to: [
            list(x) for x in self.B.minutes(coin, frm, to)
        ][::15]
        self.fake_dir = os.path.join(G.shared.JOURNAL_DIR, "fake-claude")
        os.makedirs(self.fake_dir, exist_ok=True)
        for f in os.listdir(self.fake_dir):
            os.remove(os.path.join(self.fake_dir, f))
        self.use(FAKE)

    def tearDown(self):
        self.B.fetch = self.real_fetch
        claude_runner.CLAUDE_CMD = "claude"
        super().tearDown()

    def use(self, code):
        path = os.path.join(self.fake_dir, "fake_claude.py")
        with open(path, "w", encoding="utf-8") as f:
            f.write(code)
        claude_runner.CLAUDE_CMD = path

    def prompts(self):
        path = os.path.join(self.fake_dir, "prompts.jsonl")
        if not os.path.exists(path):
            return []
        with open(path, encoding="utf-8") as f:
            return [json.loads(x) for x in f if x.strip()]

    def talk(self, g, r, at, words, key):
        return self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{r['id']}/talk",
            {"at": at, "words": words},
            key=key,
        )

    def answered_position_to_its_result(self):
        g, r = self.level4()
        self.gid = g["id"]  # Playing.walk reads it
        start = r["moment"]
        rise = lambda t: 1.0 + (t - start) / H * 0.01  # noqa: E731 - the target about 09:00
        self.B.minutes = TP.path(rise)
        st, _, body = self.place(g, r, "p", why=TW.WHY)
        self.assertEqual(st, 201, body)
        n = len(body["positions"][0]["questions"])
        st, _, body = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{r['id']}/answers",
            {"at": start, "answers": [f"answer {i}" for i in range(n)]},
            key="ans",
        )
        self.assertEqual(st, 201, body)
        return g, r, start

    def test_the_talk_waits_for_the_result(self):
        g, r, start = self.answered_position_to_its_result()
        st, _, body = self.talk(g, r, start, "Why did it work?", "early")
        self.assertEqual((st, self.kind(body)), (409, "after-the-result"), body)
        self.assertEqual(self.prompts(), [])  # Claude never asked

    def test_his_words_and_claudes_reply_are_kept_as_the_lesson_from_what_he_has_seen(
        self,
    ):
        g, r, start = self.answered_position_to_its_result()
        r = self.walk(g, r, start + 3 * H, "w")
        st, _, body = self.talk(g, r, start, "Why did the target work here?", "t1")
        self.assertEqual(st, 201, body)
        lesson = body["positions"][0]["lesson"]
        self.assertEqual([x["by"] for x in lesson["said"]], ["him", "claude"])
        self.assertEqual(lesson["said"][0]["words"], "Why did the target work here?")
        self.assertIn("where the story is wrong", lesson["said"][1]["words"])
        self.assertEqual(lesson["version"], 1)
        p = self.prompts()[0]
        self.assertIn(TW.WHY["words"].strip(), p)  # his why
        self.assertIn("answer 0", p)  # his answers
        self.assertIn("target", p)
        self.assertIn(" R", p)
        for word in ("USD", "$", "fee", "money"):
            self.assertNotIn(word, p)
        # the decision record is apart: the lesson never touches it
        kept = G.game(g["id"])["rounds"][r["id"]]["positions"][0]
        self.assertEqual(kept["why"]["words"], TW.WHY["words"].strip())

    def test_claude_unavailable_keeps_his_words_and_says_why(self):
        g, r, start = self.answered_position_to_its_result()
        r = self.walk(g, r, start + 3 * H, "w")
        self.use(BROKEN)
        st, _, body = self.talk(g, r, start, "What did I miss?", "t1")
        self.assertEqual((st, self.kind(body)), (502, "claude-unavailable"), body)
        self.assertIn("not logged in", body["detail"])
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        self.assertEqual(
            [x["by"] for x in got["positions"][0]["lesson"]["said"]], ["him"]
        )

    def test_a_retry_never_asks_claude_twice(self):
        g, r, start = self.answered_position_to_its_result()
        r = self.walk(g, r, start + 3 * H, "w")
        self.assertEqual(self.talk(g, r, start, "One question.", "t1")[0], 201)
        st, _, body = self.talk(g, r, start, "One question.", "t1")
        self.assertEqual(st, 200, body)
        self.assertEqual(len(self.prompts()), 1)
        self.assertEqual(len(body["positions"][0]["lesson"]["said"]), 2)

    def test_a_new_version_keeps_the_old_one(self):
        g, r, start = self.answered_position_to_its_result()
        r = self.walk(g, r, start + 3 * H, "w")
        self.assertEqual(self.talk(g, r, start, "First look.", "t1")[0], 201)
        st, _, body = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{r['id']}/talk/versions",
            {"at": start, "reason": "I read the sweep wrong the first time."},
            key="v2",
        )
        self.assertEqual(st, 201, body)
        self.assertEqual(self.talk(g, r, start, "Second look.", "t2")[0], 201)
        lesson = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2][
            "positions"
        ][0]["lesson"]
        self.assertEqual(lesson["version"], 2)
        self.assertEqual([x["version"] for x in lesson["said"]], [1, 1, 2, 2])
        self.assertEqual(
            lesson["versions"],
            [
                {
                    "n": 2,
                    "reason": "I read the sweep wrong the first time.",
                    "replaces": 1,
                }
            ],
        )

    def test_a_skips_talk_waits_for_the_day_to_end(self):
        g, r = self.level4()
        self.gid = g["id"]
        at = r["moment"]
        st, _, body = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{r['id']}/skips",
            {"why": {**TW.WHY, "words": "No sweep yet."}, "at": at},
            key="s",
        )
        self.assertEqual(st, 201, body)
        self.assertEqual(
            self.req(
                "POST",
                f"/api/v1/games/{g['id']}/rounds/{r['id']}/answers",
                {"at": at, "answers": ["a", "b"]},
                key="a",
            )[0],
            201,
        )
        st, _, body = self.talk(g, r, at, "Was it right to wait?", "early")
        self.assertEqual((st, self.kind(body)), (409, "after-the-result"), body)
        r = self.walk(g, r, r["end"], "w")
        st, _, body = self.talk(g, r, at, "Was it right to wait?", "t1")
        self.assertEqual(st, 201, body)
        self.assertEqual(
            [x["by"] for x in body["skips"][0]["lesson"]["said"]], ["him", "claude"]
        )

    def test_the_fold_passes_over_a_lesson_before_the_result(self):
        g, r, start = self.answered_position_to_its_result()
        G._write(
            g["id"],
            "too-soon",
            "lesson.said",
            {"round": r["id"], "at": start, "by": "him", "words": "x", "version": 1},
        )
        kept = G.game(g["id"])["rounds"][r["id"]]["positions"][0]
        self.assertFalse(kept.get("lesson"))
