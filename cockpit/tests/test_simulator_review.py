"""The review, the book on the path (server/simulator_review.py, docs/simulator-levels-proposal.md), and what a round
expects him to mark next (simulator_knowledge.expect).

A review is due after REVIEW_EVERY drawings answered since the last one. Claude, played here by a small script, is given
only what he confirmed and his words. Its answer is read as one block per item, written once per key, and his correction
of an item is kept as his words for it, on the map and in every later prompt. Run with: npm run test:server"""

import json
import os
import unittest
import urllib.error
import urllib.request

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_knowledge as TK
import test_simulator_talk as TT

import claude_runner
import simulator_courses as C
import simulator_facts as F
import simulator_knowledge as K
import simulator_review as RV
import simulator_talk as T

M, H = 60000, 3600000

ANSWER = """Here is what I understood.

ITEM: fvg
SAYS: You mark fair value gaps in London with the 4H going down.
ASKS: Do you mark them on the 15m only?

**Item:** Liquidity (liquidity)
Says: You mark the level above the price.
It is where you aim.
ASKS: Is it always the level above?

ITEM: a thing the map does not know
SAYS: Nothing.

ITEM: fvg
SAYS: A second block of the same item.
"""

FAKE = r"""import sys, os, json
prompt = sys.stdin.read()
here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(here, "prompts.jsonl"), "a", encoding="utf-8") as f:
    f.write(json.dumps(prompt) + "\n")
with open(os.path.join(here, "answer.txt"), encoding="utf-8") as f:
    print(f.read())
"""

# five drawings at one moment, each near one fact (test_simulator_knowledge.facts: on the chart 101 is a swing high, 102
# the last break, 103 to 103.5 a fair value gap, 104 liquidity), and one far from any
DRAWN = [
    ("g", 103.05, "yes"),
    ("l", 104.0, "yes"),
    ("s", 101.0, "yes"),
    ("b", 102.0, "yes"),
    ("o", 110.0, "other"),
    ("g2", 103.1, "yes"),
]


class ReviewBase(TT.TalkBase):
    """A day in London with drawings to answer, and Claude answering in blocks. No test of its own."""

    def setUp(self):
        super().setUp()
        F.facts_at = lambda coin, at, price=None: TK.facts("down")
        self.use(FAKE)
        self.answer_with(ANSWER)

    def answer_with(self, text):
        with open(
            os.path.join(self.fake_dir, "answer.txt"), "w", encoding="utf-8"
        ) as f:
            f.write(text)

    def day(self):
        c = self.course()
        r = self.deal_one(c)
        full = C.course(c["id"])
        london = K.windows(full, full["rounds"][r["id"]]["date"])[0][1]
        self.at = london + 30 * M
        self.assertEqual(self.move(c, r, self.at, "m1")[0], 200)
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}"
        st, _, body = self.req(
            "PUT",
            url + "/drawings",
            {"drawings": [TK.ray(i, p, self.at) for i, p, _ in DRAWN]},
            key="dr1",
        )
        self.assertEqual(st, 200, body)
        return c, r

    def answer(self, c, r, n):
        """Answer the next n drawings of DRAWN not answered yet."""
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/answers"
        done = set(C.course(c["id"])["rounds"][r["id"]].get("answers") or {})
        todo = [x for x in DRAWN if x[0] not in done][:n]
        for i, _, a in todo:
            body = {"drawing": i, "answer": a}
            if a == "other":
                body["words"] = "Order block"
            st, _, b = self.req("POST", url, body, key=f"a-{i}")
            self.assertEqual(st, 201, b)

    def status(self, c):
        st, _, body = self.req("GET", f"/api/v1/courses/{c['id']}/knowledge")
        self.assertEqual(st, 200, body)
        return body

    def ask(self, c, key, call=None):
        h = {"Content-Type": "application/json", "Idempotency-Key": key}
        if call:
            h["X-Claude-Call"] = call
        rq = urllib.request.Request(
            self.api.base + f"/api/v1/courses/{c['id']}/reviews",
            data=b"{}",
            method="POST",
            headers=h,
        )
        try:
            with urllib.request.urlopen(rq) as res:
                return res.status, dict(res.headers), json.loads(res.read())
        except urllib.error.HTTPError as e:
            with e:
                return e.code, dict(e.headers), json.loads(e.read())

    def reviews(self, c):
        st, _, body = self.req("GET", f"/api/v1/courses/{c['id']}/reviews")
        self.assertEqual(st, 200, body)
        return body["reviews"]

    def written(self, c):
        return [
            e for e in C.LOG.read(c["id"])["events"] if e["type"] == "review.written"
        ]

    def copy_answer(self, c, r, drawing):
        """An answer written as the server writes it, of a drawing id of its own (more answers for a second review)."""
        ev = next(
            e for e in C.LOG.read(c["id"])["events"] if e["type"] == "drawing.answered"
        )
        return {**ev["data"], "drawing": drawing}


class Due(ReviewBase):
    def test_a_review_is_due_after_five_answers_and_not_before(self):
        c, r = self.day()
        self.answer(c, r, 4)
        got = self.status(c)["review"]
        self.assertEqual(
            got, {"due": False, "answered_since": 4, "every": 5, "last": None}
        )
        st, _, body = self.ask(c, "rv1")
        self.assertEqual((st, self.kind(body)), (409, "review-not-due"), body)
        self.assertEqual(self.prompts(), [])  # Claude never asked
        self.answer(c, r, 1)
        self.assertTrue(self.status(c)["review"]["due"])
        st, _, body = self.ask(c, "rv1")
        self.assertEqual(st, 201, body)
        after = self.status(c)["review"]
        self.assertEqual(
            (after["due"], after["answered_since"], after["last"]["id"]),
            (False, 0, body["id"]),
        )
        self.answer(c, r, 1)  # one more answer: counted from the review on
        self.assertEqual(self.status(c)["review"]["answered_since"], 1)
        st, _, b = self.ask(c, "rv2")
        self.assertEqual((st, self.kind(b)), (409, "review-not-due"), b)


class Written(ReviewBase):
    def test_a_review_is_written_once_per_key_and_never_asked_twice(self):
        c, r = self.day()
        self.answer(c, r, 5)
        st, h, body = self.ask(c, "rv1")
        self.assertEqual(st, 201, body)
        self.assertEqual(
            [
                (x["item"], x["name"], x["says"], x["asks"], x["correction"])
                for x in body["items"]
            ],
            [
                (
                    "fvg",
                    "Fair value gaps",
                    "You mark fair value gaps in London with the 4H going down.",
                    "Do you mark them on the 15m only?",
                    None,
                ),
                (
                    "liquidity",
                    "Liquidity",
                    "You mark the level above the price. It is where you aim.",
                    "Is it always the level above?",
                    None,
                ),
            ],
        )
        st, h, again = self.ask(c, "rv1")
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        self.assertEqual(again, body)
        self.assertEqual(len(self.prompts()), 1)
        self.assertEqual(len(self.written(c)), 1)
        self.assertEqual(self.reviews(c), [body])
        # what Claude was given: each item summed up with his words, never a candle, in R only
        p = self.prompts()[0]
        self.assertIn("ITEM fvg (Fair value gaps)", p)
        self.assertIn("By session and 4H: in London with the 4H going down 1.", p)
        self.assertIn('His words: "Order block" once.', p)
        self.assertIn("ITEM order block (Order block)", p)
        # the playthrough, B5: a review said items were counted together while the map kept them apart
        self.assertIn("counted as the knowledge map counts them", " ".join(p.split()))
        self.assertIn("no dash and no semicolon", p)
        self.assertNotIn("CANDLES", p)
        self.assertNotIn(" open ", p)
        for word in ("USD", "$", "fee", "money"):
            self.assertNotIn(word, p)

    def test_the_review_prompt_sums_each_item_up_however_many_answers(self):
        """The playthrough, B9: the prompt held every confirmed line, and a review took 26 to 80 s as answers grew."""
        c, r = self.day()
        self.answer(c, r, 5)
        self.assertEqual(self.ask(c, "rv1")[0], 201)
        for i in range(40):
            C._write(
                c["id"],
                f"more-{i}",
                "drawing.answered",
                self.copy_answer(c, r, f"x{i}"),
            )
        rr = C.course(c["id"])["rounds"][r["id"]]
        drawn = rr["drawings"] + [
            {**TK.ray(f"x{i}", 103.05, self.at), "id": f"x{i}"} for i in range(40)
        ]
        self.req(
            "PUT",
            f"/api/v1/courses/{c['id']}/rounds/{r['id']}/drawings",
            {"drawings": drawn},
            key="dr-more",
        )
        self.assertEqual(self.ask(c, "rv2")[0], 201)
        first, second = self.prompts()[-2:]
        self.assertEqual(len(second.splitlines()), len(first.splitlines()))
        self.assertIn("41 confirmed: 41 by his yes", second)

    def test_a_stopped_review_writes_nothing_and_can_be_asked_again(self):
        c, r = self.day()
        self.answer(c, r, 5)
        claude_runner.stop_claude(
            {"call": "rv-call"}
        )  # the trader's Stop, before the call starts
        st, _, body = self.ask(c, "rv1", call="rv-call")
        self.assertEqual((st, self.kind(body)), (409, "stopped"), body)
        self.assertEqual(self.written(c), [])
        self.assertTrue(self.status(c)["review"]["due"])
        st, _, body = self.ask(c, "rv1", call="rv-call-2")
        self.assertEqual(st, 201, body)

    def test_an_answer_with_no_item_of_the_map_writes_nothing(self):
        c, r = self.day()
        self.answer(c, r, 5)
        self.answer_with("I am not sure what to say.")
        st, _, body = self.ask(c, "rv1")
        self.assertEqual((st, self.kind(body)), (502, "claude-unreadable"), body)
        self.assertEqual(self.written(c), [])


class Corrected(ReviewBase):
    def written_review(self):
        c, r = self.day()
        self.answer(c, r, 5)
        st, _, body = self.ask(c, "rv1")
        self.assertEqual(st, 201, body)
        return c, r, body

    def fix(self, c, rid, key, **body):
        return self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/reviews/{rid}/corrections",
            body,
            key=key,
        )

    def test_a_correction_is_kept_once_shown_on_the_map_and_given_to_claude_after(self):
        c, r, rv = self.written_review()
        words = "Only the gap left by the move that broke the structure."
        st, _, body = self.fix(c, rv["id"], "f1", item="fvg", words="  " + words + " ")
        self.assertEqual(st, 201, body)
        self.assertEqual(body["items"][0]["correction"]["words"], words)
        # the playthrough, B8: his dash and semicolon are shown plain
        st, _, b = self.fix(
            c,
            rv["id"],
            "f9",
            item="liquidity",
            words=f"Above {chr(0x2014)} always{chr(0x3B)} sure",
        )
        self.assertEqual(st, 201, b)
        self.assertEqual(b["items"][1]["correction"]["words"], "Above, always. Sure")
        liq = next(x for x in self.status(c)["items"] if x["key"] == "liquidity")
        self.assertEqual(liq["his_words"][0]["words"], "Above, always. Sure")
        st, h, _ = self.fix(c, rv["id"], "f1", item="fvg", words="  " + words + " ")
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        st, _, b = self.fix(c, rv["id"], "f2", item="fvg", words="Another.")
        self.assertEqual((st, self.kind(b)), (409, "review-item-corrected"), b)
        st, _, b = self.fix(c, rv["id"], "f1", item="liquidity", words="Another.")
        self.assertEqual((st, self.kind(b)), (422, "idempotency-key-reused"), b)
        fvg = next(x for x in self.status(c)["items"] if x["key"] == "fvg")
        self.assertEqual([x["words"] for x in fvg["his_words"]], [words])
        self.assertEqual(fvg["his_words"][0]["review"], rv["id"])
        self.assertEqual(self.reviews(c)[0]["items"][0]["correction"]["words"], words)
        # the next talk is given it
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/talk"
        st, _, b = self.req("POST", url, {"words": "What now?"}, key="t1")
        self.assertEqual(st, 201, b)
        self.assertIn(f"Fair value gaps: {words}", self.prompts()[-1])
        # and the next review
        self.answer(c, r, 1)
        C._write(c["id"], "more-1", "drawing.answered", self.copy_answer(c, r, "x1"))
        for i in range(2, 5):
            C._write(
                c["id"],
                f"more-{i}",
                "drawing.answered",
                self.copy_answer(c, r, f"x{i}"),
            )
        self.assertTrue(self.status(c)["review"]["due"])
        self.assertEqual(self.ask(c, "rv2")[0], 201)
        self.assertIn(f"Fair value gaps: {words}", self.prompts()[-1])
        # a newer correction comes first
        new = self.reviews(c)[0]
        self.assertEqual(
            self.fix(c, new["id"], "f3", item="fvg", words="Newer.")[0], 201
        )
        fvg = next(x for x in self.status(c)["items"] if x["key"] == "fvg")
        self.assertEqual([x["words"] for x in fvg["his_words"]], ["Newer.", words])

    def test_a_wrong_correction_is_refused(self):
        c, r, rv = self.written_review()
        for i, (bad, status, kind) in enumerate(
            (
                ({"item": "fvg"}, 422, "invalid"),
                ({"item": "fvg", "words": " "}, 422, "invalid"),
                ({"item": "fvg", "words": "x" * 501}, 422, "invalid"),
                ({"item": "ema", "words": "x"}, 422, "invalid"),  # not in the review
                ({"item": "fvg", "words": "x", "extra": 1}, 422, "invalid"),
            )
        ):
            st, _, b = self.fix(c, rv["id"], f"b{i}", **bad)
            self.assertEqual((st, self.kind(b)), (status, kind), (bad, b))
        st, _, b = self.fix(c, "rv_nothing", "b9", item="fvg", words="x")
        self.assertEqual((st, self.kind(b)), (404, "review-not-found"), b)


class Parse(unittest.TestCase):
    KNOWN = {
        "fvg": "Fair value gaps",
        "liquidity": "Liquidity",
        "order block": "Order block",
    }

    def test_a_messy_answer_is_read_one_block_per_item(self):
        got = RV.parse(ANSWER, self.KNOWN)
        self.assertEqual([x["item"] for x in got], ["fvg", "liquidity"])
        self.assertEqual(
            got[1]["says"], "You mark the level above the price. It is where you aim."
        )

    def test_names_labels_and_text_in_many_shapes(self):
        text = (
            "## 1. ITEM - Order Block\n"
            "says = You draw it on the 15m"
            + chr(0x2014)
            + "before London"
            + chr(0x3B)
            + " always.\n"
            "### item: FAIR VALUE GAPS\n"
            "* Says: In London.\n"
            "item: liquidity\n"
            "asks: nothing said, so dropped?\n"
        )
        got = RV.parse(text, self.KNOWN)
        self.assertEqual([x["item"] for x in got], ["order block", "fvg"])
        for x in got:
            for ch in (chr(0x2013), chr(0x2014), chr(0x3B)):
                self.assertNotIn(ch, x["says"])
        self.assertEqual(got[1]["asks"], "")
        self.assertEqual(RV.parse("", self.KNOWN), [])
        self.assertEqual(RV.parse(None, self.KNOWN), [])


class Expect(TK.KnowledgeBase):
    def course_dict(
        self, answers, prior=3, prior_n=None, moment_after=30 * M, moved_n=50
    ):
        """A course dict (no file) of one round standing in London (r1) with the answers given, after `prior` days whose
        London passed with a fair value gap marked in it, answered as event prior_n(k) (written before r1 reached
        London by default)."""
        cfg = C.first_course("x")["config"]
        cfg["windows"]["checkpoints"] = ["london", "after_london"]
        c = {"config": cfg, "rounds": {}}

        def answer(at, n):
            return {
                "answer": "yes",
                "item": "fvg",
                "parts": None,
                "at": at,
                "n": n,
                "session": "london",
                "htf": "down",
                "tf": "15m",
            }

        for k in range(prior):
            (_, s, _), (_, al, _) = K.windows(c, f"2024-01-{29 + k}")
            c["rounds"][f"r{100 + k}"] = {
                "coin": "BTC",
                "date": f"2024-01-{29 + k}",
                "moment": al + M,
                "moved": [[10 + 10 * k, s + M], [12 + 10 * k, al + M]],
                "drawings": [{"id": "d", "tool": "rect", "points": []}],
                "answers": {
                    "d": answer(s + 5 * M, (prior_n or (lambda k: 11 + 10 * k))(k))
                },
            }
        date = "2024-02-01"
        (_, s, _), _ = K.windows(c, date)
        r = {
            "coin": "BTC",
            "date": date,
            "moment": s + moment_after,
            "moved": [[moved_n, s + moment_after]],
            "drawings": [],
            "answers": {},
        }
        for k, (at, n) in enumerate(answers):
            r["answers"][f"d{k}"] = answer(s + at, n)
            r["drawings"].append({"id": f"d{k}", "tool": "rect", "points": []})
        c["rounds"]["r1"] = r
        return c

    def test_expect_needs_three_past_sessions_like_it(self):
        self.assertEqual(
            K.expect(self.course_dict([]), "r1"),
            [{"item": "fvg", "name": "Fair value gaps", "session": "london", "p": 0.8}],
        )
        self.assertEqual(K.expect(self.course_dict([], prior=2), "r1"), [])

    def test_expect_uses_only_answers_written_before_the_day_reached_the_session(self):
        late = self.course_dict([], prior_n=lambda k: 60 + k)
        self.assertEqual(K.expect(late, "r1"), [])

    def test_no_history_expects_nothing(self):
        self.assertEqual(K.expect(self.course_dict([], prior=0), "r1"), [])

    def test_a_first_day_expects_nothing_even_once_he_drew(self):
        """The playthrough, B10: with no history the guess was 0.5 and 0.5 counted as yes."""
        c = self.course()
        r = self.deal_one(c)
        w = self.win(c, r)
        self.assertEqual(self.round(c, r)["expect"], [])
        at = w["london"][0] + 10 * M
        self.to(c, r, at, "m1")
        self.draw(c, r, [TK.ray("g", 103.05, at)], "dr1")
        self.assertEqual(self.answer(c, r, "a1", drawing="g", answer="yes")[0], 201)
        self.assertEqual(self.round(c, r)["expect"], [])
        self.to(c, r, w["after_london"][0] + 10 * M, "m2")
        self.assertEqual(self.round(c, r)["expect"], [])


class Prompt(unittest.TestCase):
    def test_the_review_prompt_says_the_rules_of_writing(self):
        for words in (
            "only in R",
            "plain English",
            "short sentences",
            "no dash and no semicolon",
        ):
            self.assertIn(words, " ".join(T.REVIEW.split()))


if __name__ == "__main__":
    unittest.main()
