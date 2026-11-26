"""The talks of a day (docs/simulator.md): one per position, opened from its placement, and the day's own. His
words and Claude's replies are kept, never changed. Claude is given what he has seen only, the day up to its moment, in R,
never money. When Claude cannot run, his words stay and the answer says why."""

import json
import os

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_positions as TP

import claude_runner
import simulator_courses as C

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


class TalkBase(TP.DayBase):
    """The helpers: Claude played by a small script that keeps every prompt. No test of its own."""

    walk = TP.Playing.walk

    def setUp(self):
        super().setUp()
        # the prompt's 15 minute candles from the test's own minutes, never the store (its file would stay open)
        self.real_fetch = self.B.fetch
        self.B.fetch = lambda coin, tf, frm, to: [
            list(x) for x in self.B.minutes(coin, frm, to)
        ][::15]
        self.fake_dir = os.path.join(C.shared.JOURNAL_DIR, "fake-claude")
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

    def url(self, c, r):
        return f"/api/v1/courses/{c['id']}/rounds/{r['id']}/talk"

    def talk(self, c, r, at, words, key):
        return self.req("POST", self.url(c, r), {"at": at, "words": words}, key=key)

    def placed(self):
        c = self.course()
        r = self.deal_one(c)
        start = r["moment"]
        rise = lambda t: 1.0 + (t - start) / H * 0.01  # noqa: E731 - the target about 09:00
        self.B.minutes = TP.path(rise)
        st, _, body = self.place(c, r, "p")
        self.assertEqual(st, 201, body)
        return c, r, start


class Talk(TalkBase):
    def test_a_positions_talk_opens_at_its_placement_and_claude_never_sees_its_result_early(
        self,
    ):
        c, r, start = self.placed()
        st, _, body = self.talk(c, r, start, "Is my stop well placed?", "t1")
        self.assertEqual(st, 201, body)
        self.assertEqual(
            [x["by"] for x in body["positions"][0]["lesson"]["said"]], ["him", "claude"]
        )
        self.assertNotIn("The result:", self.prompts()[0])
        self.assertIsNone(body["positions"][0]["result"])

    def test_his_words_and_claudes_reply_are_kept_and_claude_is_never_told_the_result(
        self,
    ):
        c, r, start = self.placed()
        r = self.walk(c, r, start + 3 * H, "w")
        st, _, body = self.talk(c, r, start, "Why did the target work here?", "t1")
        self.assertEqual(st, 201, body)
        lesson = body["positions"][0]["lesson"]
        self.assertEqual([x["by"] for x in lesson["said"]], ["him", "claude"])
        self.assertEqual(lesson["said"][0]["words"], "Why did the target work here?")
        self.assertIn("where the story is wrong", lesson["said"][1]["words"])
        p = self.prompts()[0]
        self.assertIn("how this trader finds his trades", p)
        self.assertIn(
            "THE 5 MINUTE CANDLES OF THE LAST THREE HOURS", p
        )  # the entry's timeframe in view
        five = (
            p.split("THE 5 MINUTE CANDLES OF THE LAST THREE HOURS" + chr(10), 1)[1]
            .split(chr(10) * 2, 1)[0]
            .splitlines()
        )
        self.assertTrue(
            five and all(x.startswith(("today ", "the day before ")) for x in five),
            five[:3],
        )
        # what came after the entry is not a reason: the talk of a trade never holds its result (decision 13)
        self.assertNotIn("reached its target", p)
        self.assertNotIn("The result:", p)
        self.assertIn(" R", p)
        for word in ("USD", "$", "fee", "money"):
            self.assertNotIn(word, p)
        # the position is apart: the talk never touches it
        kept = C.course(c["id"])["rounds"][r["id"]]["positions"][0]
        self.assertEqual(kept["side"], "long")

    def test_a_talk_for_the_day_itself(self):
        c = self.course()
        r = self.deal_one(c)
        st, _, body = self.req(
            "POST",
            self.url(c, r),
            {"words": "The weekly is down, the daily pulled back."},
            key="day-talk",
        )
        self.assertEqual(st, 201, body)
        self.assertEqual([x["by"] for x in body["talk"]["said"]], ["him", "claude"])
        self.assertIn("The weekly is down", self.prompts()[0])
        self.assertIn("None yet.", self.prompts()[0])

    def test_claude_s_lookups_are_answered_and_its_reply_gives_their_numbers(self):
        """PLAN.md Chapter 5, c5-002: a reply that asks (ASK sessions {}) gets the engine's answer and is asked again. What
        he reads gives the number the lookup gave, and never an ASK line."""
        import simulator_asks as A

        self.use(
            r"""import sys, json
p = sys.stdin.read()
if "YOUR LOOKUPS AND THEIR ANSWERS" not in p:
    print("ASK sessions {}")
else:
    ans = json.loads(p.split("ASK sessions {}\n", 1)[1].split("\n", 1)[0])
    asia = [x for x in ans["sessions"] if x["name"] == "Asia"]
    print("The Asia low was %s." % (asia[-1]["low"] if asia else "not there"))
"""
        )
        c = self.course()
        r = self.deal_one(c)
        st, _, body = self.req(
            "POST", self.url(c, r), {"words": "Where was the Asia low?"}, key="ask-talk"
        )
        self.assertEqual(st, 201, body)
        reply = body["talk"]["said"][-1]["words"]
        course = C.course(c["id"])
        asia = [
            x
            for x in A.run(course, r["id"], "sessions", {})["sessions"]
            if x["name"] == "Asia"
        ]
        self.assertTrue(asia, "the day has its Asia session")
        self.assertEqual(reply, f"The Asia low was {asia[-1]['low']}.")
        self.assertNotIn("ASK", reply)

    def test_a_lookup_in_a_trade_s_talk_stops_at_its_order_never_at_the_day_s_later_moment(
        self,
    ):
        """The review of Chapter 5, H1: a trade's talk sees the day up to its order, its lookups too. The day moved on 4
        hours after the order, the price rising all the while: the range Claude is told ends at the order."""
        self.use(
            r"""import sys, json
p = sys.stdin.read()
if "YOUR LOOKUPS AND THEIR ANSWERS" not in p:
    print("ASK range {}")
else:
    ans = json.loads(p.split("ASK range {}\n", 1)[1].split("\n", 1)[0])
    print("high_at " + str(ans.get("high_at")))
"""
        )
        c, r, start = self.placed()
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/rounds/{r['id']}/moves",
            {"to": start + 4 * H},
            key="later",
        )
        self.assertEqual(st, 200, got)
        st, _, body = self.talk(c, r, start, "Was my entry early?", "t-later")
        self.assertEqual(st, 201, body)
        reply = body["positions"][0]["lesson"]["said"][-1]["words"]
        # the order stands at the day's first minute: at it, the day has no minute yet, and nothing after it is told
        self.assertEqual(
            reply, "high_at None", "the day's high after the order is never told"
        )

    def test_every_prompt_forbids_an_opinion_on_direction_quality_or_outcome(self):
        """The review of Chapter 5, H3 (PLAN.md Chapter 5, Before commit in a blind window: You may not)."""
        c = self.course()
        r = self.deal_one(c)
        self.assertEqual(
            self.req("POST", self.url(c, r), {"words": "Long here?"}, key="op")[0], 201
        )
        p = self.prompts()[0]
        self.assertIn("Never give an opinion on direction, quality or outcome", p)
        self.assertIn("never suggest a level, an entry, a stop or a target", p)

    def test_claude_opens_the_talk_of_a_position_he_just_placed(self):
        c, r, start = self.placed()
        st, _, body = self.req(
            "POST", self.url(c, r), {"at": start, "start": True}, key="open"
        )
        self.assertEqual(st, 201, body)
        self.assertEqual(
            [x["by"] for x in body["positions"][0]["lesson"]["said"]], ["claude"]
        )
        self.assertIn("He has not written yet", self.prompts()[0])
        self.assertEqual(
            self.req("POST", self.url(c, r), {"at": start, "start": True}, key="open")[
                0
            ],
            200,
        )
        self.assertEqual(len(self.prompts()), 1)  # asked once

    def test_a_start_is_once_per_talk_whatever_the_key_and_never_after_he_spoke(self):
        c = self.course()
        r = self.deal_one(c)
        url = self.url(c, r)
        self.assertEqual(self.req("POST", url, {"start": True}, key="s1")[0], 201)
        st, _, body = self.req(
            "POST", url, {"start": True}, key="s2"
        )  # a reload, a new key
        self.assertEqual(st, 200, body)
        self.assertEqual([x["by"] for x in body["talk"]["said"]], ["claude"])
        self.assertEqual(self.place(c, r, "p")[0], 201)
        st, _, body = self.req(
            "POST", url, {"at": r["moment"], "words": "Mine first."}, key="w1"
        )
        self.assertEqual(st, 201, body)
        st, _, body = self.req(
            "POST", url, {"at": r["moment"], "start": True}, key="s3"
        )
        self.assertEqual(st, 200, body)
        self.assertEqual(
            [x["by"] for x in body["positions"][0]["lesson"]["said"]], ["him", "claude"]
        )
        self.assertEqual(
            len(self.prompts()), 2
        )  # the day's start and his words, nothing more

    def test_claude_unavailable_keeps_his_words_and_says_why(self):
        c, r, start = self.placed()
        self.use(BROKEN)
        st, _, body = self.talk(c, r, start, "What did I miss?", "t1")
        self.assertEqual((st, self.kind(body)), (502, "claude-unavailable"), body)
        self.assertIn("not logged in", body["detail"])
        got = self.req("GET", f"/api/v1/courses/{c['id']}/rounds/{r['id']}")[2]
        self.assertEqual(
            [x["by"] for x in got["positions"][0]["lesson"]["said"]], ["him"]
        )

    def test_a_retry_never_asks_claude_twice(self):
        c, r, start = self.placed()
        self.assertEqual(self.talk(c, r, start, "One question.", "t1")[0], 201)
        st, _, body = self.talk(c, r, start, "One question.", "t1")
        self.assertEqual(st, 200, body)
        self.assertEqual(len(self.prompts()), 1)
        self.assertEqual(len(body["positions"][0]["lesson"]["said"]), 2)

    def test_a_talk_of_no_position_or_empty_words_is_refused(self):
        c, r, start = self.placed()
        st, _, body = self.talk(c, r, start + M, "Here?", "t1")
        self.assertEqual((st, self.kind(body)), (409, "no-position"), body)
        st, _, body = self.talk(c, r, start, "   ", "t2")
        self.assertEqual((st, self.kind(body)), (422, "invalid"), body)
        self.assertEqual(self.prompts(), [])  # Claude never asked

    def test_a_talk_with_both_start_and_words_is_refused(self):
        """The playthrough, B11: start and words at once were taken as his words."""
        c, r, start = self.placed()
        st, _, body = self.req(
            "POST", self.url(c, r), {"at": start, "start": True, "words": "x"}, key="t1"
        )
        self.assertEqual((st, self.kind(body)), (422, "invalid"), body)
        self.assertEqual(self.prompts(), [])

    def test_the_talk_sees_the_1h_candles_from_the_day_before(self):
        """The playthrough, B7: the talk saw only today's 15m candles, so a level of the day before was not there."""
        c, r, start = self.placed()
        st, _, body = self.talk(c, r, start, "Why this target?", "t1")
        self.assertEqual(st, 201, body)
        p = self.prompts()[0]
        self.assertIn("THE 1H CANDLES FROM THE DAY BEFORE TO NOW", p)
        part = p.split("THE 1H CANDLES FROM THE DAY BEFORE TO NOW")[1].split(
            "THE DAY'S"
        )[0]
        self.assertIn("the day before 07:00 open", part)
        self.assertNotRegex(
            part, r"\b(19|20)\d\d\b|Jan|Feb|Mon|Tue|Wed|Thu|Fri"
        )  # never a date: the day is blind

    def test_the_fold_passes_over_words_of_no_position(self):
        c, r, start = self.placed()
        C._write(
            c["id"],
            "odd",
            "lesson.said",
            {"round": r["id"], "at": start + M, "by": "him", "words": "Lost words."},
        )
        got = self.req("GET", f"/api/v1/courses/{c['id']}/rounds/{r['id']}")[2]
        self.assertIsNone(got["positions"][0]["lesson"])
        self.assertIsNone(got["talk"])


ANSWERS = r"""import sys, os, json
prompt = sys.stdin.read()
here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(here, "prompts.jsonl"), "a", encoding="utf-8") as f:
    f.write(json.dumps(prompt) + "\n")
with open(os.path.join(here, "answer.txt"), encoding="utf-8") as f:
    print(f.read())
"""


def ray(i, p, at, tf="15m"):
    """A drawn ray, as the page sends one."""
    return {
        "id": i,
        "tool": "horzray",
        "points": [{"t": at, "p": p}],
        "style": {},
        "tf": tf,
        "at": at,
    }


class AnswersBase(TalkBase):
    """A day where Claude answers with what answer.txt holds, and the day can be moved and drawn on. No test of its own."""

    def setUp(self):
        super().setUp()
        self.use(ANSWERS)

    def answer_with(self, text):
        import os

        with open(
            os.path.join(self.fake_dir, "answer.txt"), "w", encoding="utf-8"
        ) as f:
            f.write(text)

    def to(self, c, r, at, key):
        st, _, body = self.move(c, r, at, key)
        self.assertEqual(st, 200, body)
        return body

    def draw(self, c, r, drawings, key):
        st, _, body = self.req(
            "PUT",
            f"/api/v1/courses/{c['id']}/rounds/{r['id']}/drawings",
            {"drawings": drawings},
            key=key,
        )
        self.assertEqual(st, 200, body)
        return body

    def base(self, c, r):
        return f"/api/v1/courses/{c['id']}/rounds/{r['id']}"
