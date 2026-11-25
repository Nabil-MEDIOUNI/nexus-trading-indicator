"""A simulation's ideas (PLAN.md Chapter 3, step 1): his window and words, the card Claude writes back, its questions and his
answers, the card's file in his data. Claude is the browser tests' stand-in (e2e/fake-claude.py). Run: npm run test:server"""

import os
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_rounds as TR

import claude_runner
import simulator_courses as C
import simulator_ideas as I

FAKE = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "..", "e2e", "fake-claude.py"
)


class Ideas(TR.RoundsBase):
    def setUp(self):
        super().setUp()
        self.saved_cmd, claude_runner.CLAUDE_CMD = claude_runner.CLAUDE_CMD, FAKE

    def tearDown(self):
        claude_runner.CLAUDE_CMD = self.saved_cmd
        super().tearDown()

    def ideas(self, cid, body, key):
        return self.req("POST", f"/api/v1/courses/{cid}/ideas", body, key=key)

    def test_his_words_become_a_card_whose_open_choice_is_asked_never_picked(self):
        c = self.made()
        st, _, got = self.ideas(
            c["id"],
            {
                "window": "london",
                "words": "London takes the Asia high or low, untouched since Asia",
            },
            "i1",
        )
        self.assertEqual(st, 201, got)
        idea = got["ideas"][0]
        self.assertEqual(
            (idea["id"], idea["window"], idea["version"]), ("i1", "london", 1)
        )
        card = idea["card"]
        self.assertEqual(card["name"], "London takes Asia")
        self.assertEqual([x["part"] for x in card["condition"]], ["context", "context"])
        self.assertEqual(
            card["questions"],
            ["Untouched by a wick, or by a close?"],
            "a choice left open is asked",
        )
        # the card is his: in his data beside the simulation, never in the repo
        path = os.path.join(C.ROOT, c["id"], "ideas", "i1", "card.md")
        with open(path, encoding="utf-8") as f:
            md = f.read()
        self.assertIn("# London takes Asia", md)
        self.assertIn("- Context: untouched since Asia closed", md)
        self.assertIn("## Open questions", md)
        # his answer makes the next card: the choice is his, written in, no question left
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/ideas/i1/answers",
            {"answers": ["By a 1m wick"]},
            key="a1",
        )
        self.assertEqual(st, 200, got)
        idea = got["ideas"][0]
        self.assertEqual(idea["version"], 2)
        self.assertIn(
            "untouched by a 1m wick since Asia closed",
            [x["words"] for x in idea["card"]["condition"]],
        )
        self.assertEqual(idea["card"]["questions"], [])
        with open(path, encoding="utf-8") as f:
            self.assertNotIn("## Open questions", f.read())
        self.problem(
            self.req(
                "POST",
                f"/api/v1/courses/{c['id']}/ideas/i1/answers",
                {"answers": ["x"]},
                key="a2",
            ),
            409,
            "no-question",
        )

    def test_a_retry_is_one_idea_and_a_wrong_window_or_no_words_is_refused(self):
        c = self.made()
        body = {"window": "ny_am", "words": "NY takes the London high"}
        self.assertEqual(self.ideas(c["id"], body, "same")[0], 201)
        st, h, got = self.ideas(c["id"], body, "same")
        self.assertEqual(
            (st, h.get("Idempotent-Replayed"), len(got["ideas"])), (201, "true", 1)
        )
        self.problem(
            self.ideas(c["id"], {"window": "tokyo", "words": "x"}, "bad1"),
            422,
            "invalid",
        )
        self.problem(
            self.ideas(c["id"], {"window": "london", "words": " "}, "bad2"),
            422,
            "invalid",
        )

    def test_claude_not_answering_writes_nothing(self):
        c = self.made()
        claude_runner.CLAUDE_CMD = os.path.join(
            os.path.dirname(FAKE), "no-such-claude.py"
        )
        st, _, got = self.ideas(
            c["id"], {"window": "london", "words": "London takes Asia"}, "down"
        )
        self.assertIn(st, (502,), got)
        self.assertEqual(I.view(C.course(c["id"]))["ideas"], [])

    def test_a_card_that_cannot_be_read_is_refused_whole(self):
        self.assertIsNone(I.card_of("no json here"))
        self.assertIsNone(
            I.card_of('{"name": "x", "condition": [{"part": "entry", "words": "buy"}]}')
        )
        got = I.card_of(
            '{"name": "A", "condition": [{"part": "context", "words": "w"}], "questions": [" ", "q?"]}'
        )
        self.assertEqual((got["name"], got["questions"]), ("A", ["q?"]))


class IdeaCondition(Ideas):
    def carded(self, words="London takes the Asia high or low, untouched since Asia"):
        c = self.made()
        self.assertEqual(
            self.ideas(c["id"], {"window": "london", "words": words}, "i1")[0], 201
        )
        return c

    def condition(self, cid, key):
        return self.req(
            "POST", f"/api/v1/courses/{cid}/ideas/i1/condition", {}, key=key
        )

    def test_questions_first_then_each_part_read_and_said_back_as_one_idea(self):
        c = self.carded()
        self.problem(self.condition(c["id"], "k0"), 409, "questions-open")
        self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/ideas/i1/answers",
            {"answers": ["By a 1m wick"]},
            key="a1",
        )
        st, _, got = self.condition(c["id"], "k1")
        self.assertEqual(st, 200, got)
        cond = got["ideas"][0]["condition"]
        self.assertEqual([x["part"] for x in cond["parts"]], ["context", "context"])
        self.assertTrue(
            all(x["condition"] and x["said"] and not x["gap"] for x in cond["parts"]),
            cond["parts"],
        )
        setup = cond["setup"]
        self.assertEqual(setup["bind"]["windows"], ["London"])
        self.assertEqual(len(setup["steps"]), 2, "one step a part, in the card's order")
        self.assertNotIn("side", setup, "an idea has no side")
        self.assertNotIn("entry", setup, "and no entry")
        self.assertEqual((cond["problems"], cond["out_of_date"]), ([], False))
        self.assertTrue(cond["words"])
        # a newer card: the condition was read from the one before
        C._write(
            c["id"],
            "newer",
            "idea.carded",
            {"idea": "i1", "card": C.course(c["id"])["ideas"]["i1"]["cards"][-1]},
        )
        st, _, got = self.req("GET", f"/api/v1/courses/{c['id']}/ideas")
        self.assertTrue(got["ideas"][0]["condition"]["out_of_date"])

    def test_a_part_the_engine_cannot_check_leaves_the_idea_waiting_never_approximated(
        self,
    ):
        c = self.carded()
        self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/ideas/i1/answers",
            {"answers": ["By a 1m wick"]},
            key="a1",
        )
        card = C.course(c["id"])["ideas"]["i1"]["cards"][-1]
        card = {
            **card,
            "condition": card["condition"]
            + [{"part": "context", "words": "at a well tested level"}],
        }
        C._write(c["id"], "tested", "idea.carded", {"idea": "i1", "card": card})
        st, _, got = self.condition(c["id"], "k2")
        self.assertEqual(st, 200, got)
        cond = got["ideas"][0]["condition"]
        self.assertIsNone(cond["setup"], "no idea while a part is missing")
        gap = cond["parts"][-1]
        self.assertEqual(
            (gap["condition"], gap["said"]), (None, "The system cannot check this yet.")
        )
        self.assertIn("well tested", gap["gap"])


if __name__ == "__main__":
    unittest.main()
