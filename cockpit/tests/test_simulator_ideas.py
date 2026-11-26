"""A simulation's ideas (PLAN.md Chapter 3, step 1): his window and words, the card Claude writes back, its questions and his
answers, the card's file in his data. Claude is the browser tests' stand-in (e2e/fake-claude.py). Run: npm run test:server"""

import os
import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_conditions as TC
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


SWEPT = {"tf": "5m", "fact": "taken", "where": {"key": "Asia", "side": "low"}}


class IdeaExamples(TC.ConditionsBase):
    """On the made up history of planted London sweeps: the idea's condition written as the read writes it, then its
    examples from the search."""

    def idea_read(self):
        cid = self.c["id"]
        card = {
            "name": "London takes the Asia low",
            "condition": [{"part": "context", "words": "London takes the Asia low"}],
            "why": "",
            "expect": "",
            "drop_if": "",
            "window": {"opens": "", "expires": ""},
            "questions": [],
        }
        C._write(
            cid,
            "said",
            "idea.said",
            {"idea": "i1", "window": "london", "words": "London takes the Asia low"},
        )
        C._write(cid, "card", "idea.carded", {"idea": "i1", "card": card})
        cond = {
            "steps": [
                {
                    "checks": [
                        {"ref": {"fact": "session"}, "is": "London"},
                        {"ref": SWEPT, "exists": True},
                    ]
                }
            ]
        }
        setup = {
            "bind": {"windows": ["London"], "weekdays": [1, 2, 3, 4, 5, 6, 7]},
            "steps": cond["steps"],
        }
        C._write(
            cid,
            "cond",
            "idea.conditioned",
            {
                "idea": "i1",
                "card": 1,
                "parts": [
                    {
                        "part": "context",
                        "words": "x",
                        "condition": cond,
                        "said": "x",
                        "gap": None,
                    }
                ],
                "setup": setup,
                "problems": [],
                "words": "x",
            },
        )
        return cid

    def test_examples_come_after_the_condition_from_planted_days_and_are_marked_seen(
        self,
    ):
        self.day("taken")  # the simulation, its one dealt day seen already
        cid = self.c["id"]
        C._write(
            cid, "said0", "idea.said", {"idea": "i9", "window": "london", "words": "w"}
        )
        st, _, got = self.act("/ideas/i9/examples", {}, "x0")
        self.assertEqual((st, self.kind(got)), (409, "condition-first"))
        self.idea_read()
        st, _, got = self.act("/ideas/i1/examples", {}, "x1")
        self.assertEqual(st, 200, got)
        cases = C.course(cid)["ideas"]["i1"]["examples"]["cases"]
        clear = [x for x in cases if x["kind"] in ("clear", "edge")]
        self.assertTrue(clear, "the planted sweeps give windows")
        taken = {
            TC.TH.TD.TP.date_of(d) for d in self.known["days"] if d["kind"] == "taken"
        }
        for x in clear:
            self.assertIn(
                x["date"], taken, "a window of the idea is a planted sweep day"
            )
        seen = C.course(cid)["seen"]
        for x in cases:
            self.assertIn(x["date"], seen, "a day shown as an example is seen")
        # a fresh set never shows a day already seen
        st, _, got = self.act("/ideas/i1/examples", {}, "x2")
        self.assertEqual(st, 200, got)
        again = C.course(cid)["ideas"]["i1"]["examples"]["cases"]
        self.assertFalse({x["date"] for x in again} & {x["date"] for x in cases})


class IdeaVerdicts(IdeaExamples):
    def judged(self, cid, verdicts, key):
        return self.act("/ideas/i1/verdicts", {"verdicts": verdicts}, key)

    def test_his_yes_or_no_with_why_agreement_counted_and_each_kept_as_a_fixture(self):
        self.day("taken")
        cid = self.idea_read()
        self.act("/ideas/i1/examples", {}, "x1")
        cases = C.course(cid)["ideas"]["i1"]["examples"]["cases"]
        n = len(cases)
        self.assertGreater(n, 0)
        # every one answered with a reason, never fewer
        self.problem(
            self.judged(cid, [{"yes": True, "why": "x"}] * (n + 1), "v0"),
            422,
            "invalid",
        )
        self.problem(
            self.judged(cid, [{"yes": True, "why": " "}] * n, "v1"), 422, "invalid"
        )
        # he says what the platform says on all but the first
        said = [x["kind"] in ("clear", "edge") for x in cases]
        vs = [
            {"yes": (not y) if k == 0 else y, "why": f"reason {k}"}
            for k, y in enumerate(said)
        ]
        st, _, got = self.judged(cid, vs, "v2")
        self.assertEqual(st, 200, got)
        j = got["ideas"][0]["judged"]
        self.assertEqual((j["agreed"], j["of"], j["confirmed"]), (n - 1, n, False))
        self.assertFalse(j["verdicts"][0]["agree"])
        self.assertEqual(got["ideas"][0]["fixtures"], n, "each judged example kept")

    def test_confirmed_only_at_eight_of_eight(self):
        self.day("taken")
        cid = self.idea_read()
        self.act("/ideas/i1/examples", {}, "x1")
        cases = C.course(cid)["ideas"]["i1"]["examples"]["cases"]
        vs = [{"yes": x["kind"] in ("clear", "edge"), "why": "it is"} for x in cases]
        st, _, got = self.judged(cid, vs, "v1")
        j = got["ideas"][0]["judged"]
        self.assertEqual(j["agreed"], len(cases))
        self.assertEqual(
            j["confirmed"], len(cases) >= I.NEED, "all agree, and eight of them"
        )

    def test_a_new_reading_that_loses_a_confirmed_example_names_it(self):
        self.day("taken")
        cid = self.idea_read()
        self.act("/ideas/i1/examples", {}, "x1")
        cases = C.course(cid)["ideas"]["i1"]["examples"]["cases"]
        self.judged(
            cid,
            [{"yes": x["kind"] in ("clear", "edge"), "why": "it is"} for x in cases],
            "v1",
        )
        # the idea read again as NY instead of London: the confirmed London days are lost
        C._write(
            cid,
            "card2",
            "idea.carded",
            {"idea": "i1", "card": C.course(cid)["ideas"]["i1"]["cards"][-1]},
        )
        import simulator_conditions as K

        saved = K.ask, K.proposal
        ny = {
            "steps": [
                {
                    "checks": [
                        {"ref": {"fact": "session"}, "is": "NYAM"},
                        {"ref": SWEPT, "exists": True},
                    ]
                }
            ]
        }
        K.ask = lambda part, words, known: "x"
        K.proposal = lambda part, text, known: (ny, "said", None)
        try:
            st, _, got = self.act("/ideas/i1/condition", {}, "c2")
        finally:
            K.ask, K.proposal = saved
        self.assertEqual(st, 200, got)
        broken = got["ideas"][0]["condition"]["broken"]
        confirmed = [x for x in cases if x["kind"] in ("clear", "edge")]
        self.assertEqual(
            sorted((b["coin"], b["t"]) for b in broken if b["want"] == "in"),
            sorted((x["coin"], x["t"]) for x in confirmed),
        )


class IdeaCount(IdeaExamples):
    def test_counted_once_confirmed_by_part_with_the_weeks_an_account_takes(self):
        self.day("taken")
        cid = self.idea_read()
        st, _, got = self.act("/ideas/i1/count", {}, "n0")
        self.assertEqual((st, self.kind(got)), (409, "confirm-first"))
        C._write(
            cid,
            "judge",
            "idea.judged",
            {
                "idea": "i1",
                "condition": 1,
                "verdicts": [],
                "agreed": 8,
                "of": 8,
                "confirmed": True,
            },
        )
        st, _, got = self.act("/ideas/i1/count", {}, "n1")
        self.assertEqual(st, 202, got)
        t0 = time.time()
        while time.time() - t0 < 120:
            idea = self.act("/ideas", None, None, "GET")[2]["ideas"][0]
            if idea["count"] and not idea["counting"]:
                break
            time.sleep(0.3)
        n = idea["count"]["parts"]
        # the planted sweeps the span reads: each market with readable days, from its first one (the count's own span)
        import simulator_conditions as K

        sp = K.span(C.course(cid))
        taken = [
            d
            for d in self.known["days"]
            if d["kind"] == "taken"
            and d["coin"] in sp
            and TC.TH.TD.TP.date_of(d) >= sp[d["coin"]][0]
        ]
        self.assertGreater(len(taken), 0)
        self.assertEqual(
            n["study"]["windows"],
            len(taken),
            "one window a planted sweep: the test split is all Study",
        )
        self.assertEqual((n["check"]["windows"], n["exam"]["windows"]), (0, 0))
        self.assertEqual(sum(n["study"]["by_market"].values()), n["study"]["windows"])
        self.assertEqual(sum(n["study"]["by_weekday"].values()), n["study"]["windows"])
        e = idea["count"]["enough"]
        rules = C.course(cid).get("rules") or {"passPct": 10, "riskPct": 1}
        self.assertEqual(
            e["trades_needed"], round(rules["passPct"] / rules["riskPct"] / 0.2)
        )
        if e["a_week"]:
            self.assertEqual(
                e["weeks_every"], round(e["trades_needed"] / e["a_week"], 1)
            )


if __name__ == "__main__":
    unittest.main()
