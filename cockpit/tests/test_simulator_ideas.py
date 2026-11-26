"""A simulation's ideas (PLAN.md Chapter 3, step 1): his window and words, the card Claude writes back, its questions and his
answers, the card's file in his data. Claude is the browser tests' stand-in (e2e/fake-claude.py). Run: npm run test:server"""

import json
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
        # c16-s09: named as missing on the list of missing concepts, with the idea that waits, and no near substitute runs
        self.assertEqual(
            [(m["words"], len(m["ideas"])) for m in got["missing"]],
            [(["at a well tested level"], 1)],
        )
        self.assertIn("well tested", got["missing"][0]["missing"])
        st, _, ex = self.req(
            "POST", f"/api/v1/courses/{c['id']}/ideas/i1/examples", {}, key="k3"
        )
        self.assertEqual((st, ex["type"]), (409, "/api/v1/problems/condition-first"))


SWEPT = {"tf": "5m", "fact": "taken", "where": {"key": "Asia", "side": "low"}}


class Hindsight(TR.RoundsBase):
    """UPDATE-1.md Chapter 16, stress test Hindsight (c16-s07): words known only later are never a condition. Each
    sentence is split into a condition and an outcome, or refused when nothing is known at the moment, whatever Claude
    wrote back."""

    ideas = Ideas.ideas

    def setUp(self):
        super().setUp()
        self.saved_cmd, claude_runner.CLAUDE_CMD = claude_runner.CLAUDE_CMD, FAKE

    def tearDown(self):
        claude_runner.CLAUDE_CMD = self.saved_cmd
        super().tearDown()

    def answer(self, parts, outcomes=None):
        body = {
            "name": "Hindsight",
            "condition": [{"part": "context", "words": w} for w in parts],
            "questions": [],
        }
        if outcomes is not None:
            body["outcomes"] = outcomes
        saved = claude_runner.ask_claude
        claude_runner.ask_claude = lambda *a, **k: json.dumps(body)
        self.addCleanup(setattr, claude_runner, "ask_claude", saved)

    def test_reverses_fails_and_the_high_of_the_day_are_split_or_refused(self):
        c = self.made()
        cases = [
            (
                "The sweep of the Asia low that reverses",
                ["London takes the Asia low", "the sweep reverses"],
                "reverses",
            ),
            (
                "A failed break of the Asia high",
                ["London breaks the Asia high", "the break fails"],
                "fails",
            ),
            (
                "London makes the high of the day",
                ["London takes the Asia high", "London makes the high of the day"],
                "high of the day",
            ),
        ]
        for n, (said, parts, word) in enumerate(cases):
            self.answer(
                parts
            )  # Claude kept the hindsight in the condition: the code moves it out
            st, _, got = self.ideas(
                c["id"], {"window": "london", "words": said}, f"h{n}"
            )
            self.assertEqual(st, 201, got)
            card = next(x for x in got["ideas"] if x["id"] == f"i{n + 1}")["card"]
            self.assertEqual([x["words"] for x in card["condition"]], parts[:1], said)
            self.assertIn(
                parts[1], card["outcomes"], "the part known later is an outcome"
            )
            self.assertEqual(
                card["hindsight"][0]["word"].lower(),
                word.split()[-1] if word == "fails" else word,
            )
        # every part known only later: refused, with the word said
        self.answer(["the sweep reverses"])
        st, _, got = self.ideas(
            c["id"], {"window": "london", "words": "The sweep that reverses"}, "h9"
        )
        self.assertEqual((st, got["type"]), (422, "/api/v1/problems/hindsight-only"))
        self.assertIn('"reverses"', got["detail"])
        # known at the moment stays: today's high so far is the day fact, not the high of the day
        self.answer(["price is above the day's high so far"])
        st, _, got = self.ideas(
            c["id"], {"window": "london", "words": "Above today's high so far"}, "h10"
        )
        self.assertEqual(st, 201, got)


class IdeaFromTheForm(TR.RoundsBase):
    """POST /ideas/form (Update 1, c16-002, and PLAN.md Chapter 5 c5-003): with Claude off, an idea is built from the
    form, each part's line checked and said back by the reader, its card written by code, its condition assembled as one
    told in words. A line the engine cannot check refuses the form whole."""

    LONDON = {"steps": [{"checks": [{"ref": {"fact": "session"}, "is": "London"}]}]}

    def setUp(self):
        super().setUp()
        import settings_store

        settings_store.set_settings({"claude": False})
        self.addCleanup(settings_store.set_settings, {"claude": True})

    def form(self, cid, body, key):
        return self.req("POST", f"/api/v1/courses/{cid}/ideas/form", body, key=key)

    def test_an_idea_from_the_form_with_claude_off(self):
        c = self.made()
        body = {
            "window": "london",
            "name": "In London",
            "parts": [{"part": "context", "condition": self.LONDON}],
        }
        st, _, got = self.form(c["id"], body, "f1")
        self.assertEqual(st, 201, got)
        idea = C.course(c["id"])["ideas"]["i1"]
        self.assertEqual(idea["cards"][-1]["name"], "In London")
        self.assertEqual(
            idea["cards"][-1]["questions"], [], "the form leaves no choice open"
        )
        self.assertTrue(
            idea["cards"][-1]["condition"][0]["words"], "the reader's words, said back"
        )
        self.assertEqual(idea["condition"]["problems"], [])
        self.assertIsNotNone(
            idea["condition"]["setup"], "a condition the reader can run, with no AI"
        )
        self.assertEqual(
            self.form(c["id"], body, "f1")[0], 201, "a retry is the same idea"
        )
        self.assertEqual(len(C.course(c["id"])["ideas"]), 1)

    def test_a_line_the_engine_cannot_check_refuses_the_form(self):
        c = self.made()
        bad = {"steps": [{"checks": [{"ref": {"fact": "moonPhase"}, "is": "full"}]}]}
        st, _, got = self.form(
            c["id"],
            {
                "window": "london",
                "name": "Moon",
                "parts": [{"part": "context", "condition": bad}],
            },
            "f2",
        )
        self.assertEqual((st, got["type"]), (422, "/api/v1/problems/invalid"))
        self.assertEqual(C.course(c["id"]).get("ideas") or {}, {}, "nothing written")
        st, _, got = self.form(
            c["id"], {"window": "nowhere", "name": "", "parts": []}, "f3"
        )
        self.assertEqual(st, 422)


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


def read_back(t, cid, iid="i1", key="rb"):
    """He reads a condition from his words back and says it is what he means (UPDATE-1.md Chapter 16): the reading he sees."""
    reading = C.course(cid)["ideas"][iid]["condition"]["reading"]
    st, _, got = t.req(
        "POST",
        f"/api/v1/courses/{cid}/ideas/{iid}/readback",
        {"reading": reading},
        key=f"{key}-{reading}",
    )
    t.assertEqual(st, 200, got)
    return got


class ConfirmationHeld(IdeaVerdicts):
    """The review of Chapter 3, H2: a confirmation belongs to the reading it confirmed."""

    def ny_reading(self, key):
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
            got = self.act("/ideas/i1/condition", {}, key)
        finally:
            K.ask, K.proposal = saved
        if got[0] == 200:
            read_back(self, self.c["id"], key=f"{key}-rb")
        return got

    def test_a_set_is_judged_once_and_a_new_reading_needs_its_own_confirmation(self):
        self.day("taken")
        cid = self.idea_read()
        self.act("/ideas/i1/examples", {}, "x1")
        cases = C.course(cid)["ideas"]["i1"]["examples"]["cases"]
        agree = [{"yes": x["kind"] in ("clear", "edge"), "why": "it is"} for x in cases]
        self.assertEqual(self.judged(cid, agree, "v1")[0], 200)
        self.problem(self.judged(cid, agree, "v2"), 409, "judged-already")
        # one fixture an example, however often it is judged
        self.assertEqual(len(C.course(cid)["ideas"]["i1"]["fixtures"]), len(cases))
        # a confirmation stands for the reading it confirmed: here written as confirmed, then the condition read again
        C._write(
            cid,
            "conf",
            "idea.judged",
            {
                "idea": "i1",
                "condition": 1,
                "reading": 1,
                "verdicts": [],
                "agreed": 8,
                "of": 8,
                "confirmed": True,
            },
        )
        st, _, got = self.ny_reading("c2")
        self.assertEqual(st, 200, got)
        self.problem(self.act("/ideas/i1/count", {}, "n1"), 409, "loses-examples")
        # its old examples are of the reading before
        C._write(
            cid,
            "un",
            "idea.conditioned",
            {
                "idea": "i1",
                "card": 1,
                "parts": [],
                "setup": {
                    "bind": {"windows": ["London"], "weekdays": [1]},
                    "steps": [
                        {"checks": [{"ref": {"fact": "session"}, "is": "London"}]}
                    ],
                },
                "problems": [],
                "words": "x",
                "broken": [],
            },
        )
        self.problem(self.judged(cid, agree, "v3"), 409, "examples-out-of-date")
        self.problem(self.act("/ideas/i1/count", {}, "n2"), 409, "confirm-first")

    def test_his_changed_words_write_a_new_card_and_the_reading_is_out_of_date(self):
        self.day("taken")
        self.idea_read()
        saved, claude_runner.CLAUDE_CMD = claude_runner.CLAUDE_CMD, FAKE
        try:
            st, _, got = self.act(
                "/ideas/i1/words",
                {"words": "London takes the Asia high or low, untouched since Asia"},
                "w1",
            )
        finally:
            claude_runner.CLAUDE_CMD = saved
        self.assertEqual(st, 200, got)
        idea = got["ideas"][0]
        self.assertEqual(
            (idea["version"], idea["words"]),
            (2, "London takes the Asia high or low, untouched since Asia"),
        )
        self.assertTrue(idea["condition"]["out_of_date"])
        self.problem(self.act("/ideas/i1/words", {"words": " "}, "w2"), 422, "invalid")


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
                "reading": 1,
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
        self.assertEqual(
            sum(x["windows"] for x in n["study"]["by_market"].values()),
            n["study"]["windows"],
        )
        # Paths (Update 1, Chapter 16 Part 2): on the facts' half, in the Asia range, beside two comparisons, kept small
        paths = n["paths"]
        self.assertEqual((paths["half"], paths["yardstick"]), (True, "Asia range"))
        self.assertEqual(
            paths["cases"] + paths["unclean"] <= n["study"]["windows"], True
        )
        self.assertTrue(
            all(x["i"] % 5 == 0 for x in paths["fan"]), "the fan every 5 minutes"
        )
        self.assertEqual(len(paths["cells"]), 16)
        self.assertNotIn("_cases", json.dumps(paths), "never a case as it is")
        self.assertIn("normal", paths)
        self.assertIn("move", paths)
        # the plain version: the windows and the normal moments traded the simplest way, in R, with luck from days
        plain = paths["plain"]
        self.assertGreater(plain["trades"], 0)
        self.assertTrue(
            plain["mean"]["low"] <= plain["mean"]["value"] <= plain["mean"]["high"]
        )
        self.assertIn("trades", plain["normal"])
        self.assertEqual(
            sum(x["windows"] for x in n["study"]["by_weekday"].values()),
            n["study"]["windows"],
        )
        for x in list(n["study"]["by_year"].values()) + list(
            n["study"]["by_market"].values()
        ):
            self.assertTrue(0 < x["days"] <= x["windows"], "every figure with its days")
        e = idea["count"]["enough"]
        rules = C.course(cid).get("rules") or {"passPct": 10, "riskPct": 1}
        self.assertEqual(
            e["trades_needed"], round(rules["passPct"] / rules["riskPct"] / 0.2)
        )
        if e["a_week"]:
            self.assertEqual(
                e["weeks_every"], round(e["trades_needed"] / e["a_week"], 1)
            )


class IdeaFromDrawing(IdeaExamples):
    def setUp(self):
        super().setUp()
        self.saved_cmd, claude_runner.CLAUDE_CMD = claude_runner.CLAUDE_CMD, FAKE
        # no drawing of another test: the drawings are kept in the test's data folder, shared by its tests
        self.req("POST", "/api/drawings", {"coin": "BTC", "drawings": []})

    def tearDown(self):
        claude_runner.CLAUDE_CMD = self.saved_cmd
        super().tearDown()

    def test_his_drawing_read_with_the_facts_the_readings_asked_his_pick_the_card(self):
        self.day("taken")
        cid, at = self.c["id"], 1704790800000  # 9 January 2024, 10:00 Berlin
        body = {"coin": "BTC", "at": at}
        st, _, got = self.act("/ideas/drawing", body, "draw0")
        self.assertEqual(
            (st, self.kind(got)), (409, "no-drawing"), "nothing drawn there"
        )
        line = {
            "id": "l1",
            "tool": "horzray",
            "points": [{"t": at - 3600000, "p": 100.0}],
            "style": {},
        }
        st, _, got = self.req(
            "POST", "/api/drawings", {"coin": "BTC", "drawings": [line]}
        )
        self.assertEqual(st, 200, got)
        st, _, got = self.act("/ideas/drawing", body, "draw1")
        self.assertEqual(st, 201, got)
        idea = got["ideas"][0]
        self.assertTrue(
            idea["words"].startswith("From your drawing on BTC"), "no sentence typed"
        )
        self.assertEqual(idea["drawing"], {"coin": "BTC", "t": at})
        card = idea["card"]
        self.assertEqual(card["why"], "", "the drawing and the facts reached Claude")
        self.assertEqual(card["questions"], ["Which reading is yours?"])
        self.assertEqual(len(card["readings"]), 2)
        self.assertIn("2024-01-09", C.course(cid)["seen"], "the day he drew on is seen")
        # his pick: the card takes that reading, no question left
        self.problem(
            self.act("/ideas/i1/answers", {"answers": ["3"]}, "pick0"), 422, "invalid"
        )
        st, _, got = self.act("/ideas/i1/answers", {"answers": ["2"]}, "pick1")
        self.assertEqual(st, 200, got)
        card = got["ideas"][0]["card"]
        self.assertEqual(card["name"], "London takes the Asia low, the swing down")
        self.assertEqual(
            [x["words"] for x in card["condition"]][1], "the 4H swing is down"
        )
        self.assertEqual((card["questions"], "readings" in card), ([], False))


class AfterTheReview(IdeaExamples):
    """The review of Chapter 3: M7 (the drawing up to his moment) and M8 (a count that fails says why)."""

    def tearDown(self):
        self.req(
            "POST", "/api/drawings", {"coin": "BTC", "drawings": []}
        )  # left as it found them
        super().tearDown()

    def test_only_the_points_up_to_his_moment_reach_claude_and_each_of_their_days_is_seen(
        self,
    ):
        import simulator_ideas as I2

        self.day("taken")
        cid, at = self.c["id"], 1704790800000
        before, after = at - 2 * 86400000, at + 3600000
        line = {
            "id": "l1",
            "tool": "path",
            "points": [{"t": before, "p": 100.0}, {"t": after, "p": 101.0}],
            "style": {},
        }
        self.req("POST", "/api/drawings", {"coin": "BTC", "drawings": [line]})
        asked = []
        real = I2.claude_runner.ask_claude
        I2.claude_runner.ask_claude = lambda prompt, *a, **k: (
            asked.append(prompt) or real(prompt, *a, **k)
        )
        saved, claude_runner.CLAUDE_CMD = claude_runner.CLAUDE_CMD, FAKE
        try:
            st, _, got = self.act("/ideas/drawing", {"coin": "BTC", "at": at}, "dm1")
        finally:
            I2.claude_runner.ask_claude, claude_runner.CLAUDE_CMD = real, saved
        self.assertEqual(st, 201, got)
        self.assertIn(str(before), asked[0])
        self.assertNotIn(str(after), asked[0], "a point after his moment is never sent")
        self.assertIn(
            "2024-01-07", C.course(cid)["seen"], "the day of a point he sent is seen"
        )

    def test_a_count_that_fails_says_why(self):
        import simulator_conditions as K

        self.day("taken")
        cid = self.idea_read()
        C._write(
            cid,
            "conf",
            "idea.judged",
            {
                "idea": "i1",
                "condition": 1,
                "reading": 1,
                "verdicts": [],
                "agreed": 8,
                "of": 8,
                "confirmed": True,
            },
        )
        real = K.reader

        def failing(q, timeout=60):
            if q.get("do") == "ideaCount":
                raise C.Problem(502, "x", "x", "the history could not be read")
            return real(q, timeout)

        K.reader = failing
        try:
            st, _, got = self.act("/ideas/i1/count", {}, "cf1")
            self.assertEqual(st, 202, got)
            t0 = time.time()
            while time.time() - t0 < 30:
                idea = self.act("/ideas", None, None, "GET")[2]["ideas"][0]
                if idea["count_failed"] and not idea["counting"]:
                    break
                time.sleep(0.2)
        finally:
            K.reader = real
        self.assertEqual(idea["count_failed"]["why"], "the history could not be read")
        self.assertIsNone(idea["count"])


class SearchPage(IdeaExamples):
    """plan-additions A9: the Search page's space, an idea asked and confirmed there, carried into a simulation."""

    def test_an_idea_carried_from_the_search_keeps_its_condition_fingerprint_and_examples(
        self,
    ):
        st, _, sp = self.req("POST", "/api/v1/search", {})
        self.assertEqual(st, 200, sp)
        self.assertEqual(
            self.req("POST", "/api/v1/search", {})[2]["id"],
            sp["id"],
            "one search space",
        )
        self.assertNotIn(
            sp["id"],
            [x["id"] for x in self.req("GET", "/api/v1/courses")[2]["courses"]],
            "never on his list",
        )
        self.assertGreater(sp["study_days"], 0)
        # an idea there, read and judged as anywhere
        self.day("taken")
        target = self.c["id"]
        self.c = C.course(sp["id"])
        self.idea_read()
        self.act("/ideas/i1/examples", {}, "sx1")
        src = C.course(sp["id"])["ideas"]["i1"]
        cases = src["examples"]["cases"]
        self.act(
            "/ideas/i1/verdicts",
            {
                "verdicts": [
                    {"yes": x["kind"] in ("clear", "edge"), "why": "as I mean"}
                    for x in cases
                ]
            },
            "sv1",
        )
        src = C.course(sp["id"])["ideas"]["i1"]
        self.assertTrue(
            set(x["date"] for x in cases) <= set(C.course(sp["id"])["seen"]),
            "the days it showed are seen",
        )
        # carried into his simulation
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{target}/ideas/import",
            {"from": sp["id"], "idea": "i1"},
            key="imp1",
        )
        self.assertEqual(st, 201, got)
        dst = C.course(target)["ideas"]["i1"]
        self.assertEqual(dst["condition"]["setup"], src["condition"]["setup"])
        self.assertEqual(
            dst["condition"]["fingerprint"], src["condition"]["fingerprint"]
        )
        self.assertTrue(dst["condition"]["fingerprint"])
        self.assertEqual(dst["fixtures"], src["fixtures"], "every example he judged")
        self.assertEqual(
            [(x["coin"], x["t"]) for x in dst["examples"]["cases"]],
            [(x["coin"], x["t"]) for x in cases],
        )
        self.assertEqual(dst["judged"]["confirmed"], src["judged"]["confirmed"])
        self.assertEqual(dst["from"], {"course": sp["id"], "idea": "i1"})
        # an idea that is not there, or has no condition, is not carried
        self.problem(
            self.req(
                "POST",
                f"/api/v1/courses/{target}/ideas/import",
                {"from": sp["id"], "idea": "i9"},
                key="imp2",
            ),
            404,
            "not-found",
        )


class ShapeSearch(IdeaExamples):
    """plan-additions A10 on the server: charts like the one before his cursor, Study only, their days seen."""

    def test_charts_like_this_one_their_days_seen_a_check_moment_refused(self):
        import history_split
        import test_split_routes as TS

        self.day("taken")
        at = 1704790800000  # 9 January 2024, 10:00 Berlin
        st, _, got = self.req(
            "POST", "/api/v1/search/shapes", {"coin": "BTC", "at": at}
        )
        self.assertEqual(st, 200, got)
        self.assertTrue(got["matches"], "shapes like it on the made up history")
        self.assertLessEqual(got["query"]["to"], at, "the shape ends by the cursor")
        import datetime
        from zoneinfo import ZoneInfo

        seen = C.course(C._id_of(C.SEARCH_KEY))["seen"]
        for m in got["matches"]:
            day = (
                datetime.datetime.fromtimestamp(m["from"] / 1000, datetime.timezone.utc)
                .astimezone(ZoneInfo("Europe/Berlin"))
                .date()
                .isoformat()
            )
            self.assertIn(day, seen, "the day a match stands on is seen")
        saved = os.environ.get("NEXUS_SPLIT_FILE")
        os.environ["NEXUS_SPLIT_FILE"] = TS.a_split(["2024-01-08"], ["2024-01-15"])
        history_split.reset()
        try:
            st, _, got = self.req(
                "POST", "/api/v1/search/shapes", {"coin": "BTC", "at": 1705395600000}
            )
            self.assertEqual(
                (st, self.kind(got)),
                (422, "invalid"),
                "a moment of Check is kept from him",
            )
        finally:
            os.environ["NEXUS_SPLIT_FILE"] = saved
            history_split.reset()


class WindowRounds(IdeaExamples):
    """PLAN.md Chapter 4, serve: a window of his confirmed idea, dealt as a blind round at the window's open."""

    def counted(self):
        self.day("taken")
        cid = self.c["id"]
        # the day the base dealt is left open: ended, so the next can be dealt
        for rid in list(C.course(cid)["rounds"]):
            self.req(
                "POST",
                f"/api/v1/courses/{cid}/rounds/{rid}/end",
                {"why": "the test"},
                key=f"end-{rid}",
            )
        self.idea_read()
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{cid}/rounds",
            {"kind": "window", "idea": "i1"},
            key="w0",
        )
        self.assertEqual((st, self.kind(got)), (409, "confirm-first"))
        C._write(
            cid,
            "conf",
            "idea.judged",
            {
                "idea": "i1",
                "condition": 1,
                "reading": 1,
                "verdicts": [],
                "agreed": 8,
                "of": 8,
                "confirmed": True,
            },
        )
        self.problem(
            self.req(
                "POST",
                f"/api/v1/courses/{cid}/rounds",
                {"kind": "window", "idea": "i1"},
                key="w1",
            ),
            409,
            "count-first",
        )
        self.act("/ideas/i1/count", {}, "n1")
        t0 = time.time()
        while time.time() - t0 < 120:
            idea = self.act("/ideas", None, None, "GET")[2]["ideas"][0]
            if idea["count"] and not idea["counting"]:
                break
            time.sleep(0.3)
        self.assertNotIn(
            "moments",
            idea["count"]["parts"]["study"],
            "the page never carries the window list",
        )
        return cid

    def test_a_window_is_dealt_at_its_open_unseen_and_another_after_it(self):
        cid = self.counted()
        windows = C.course(cid)["ideas"]["i1"]["count"]["parts"]["study"]["moments"]
        self.assertTrue(windows)
        # their days readable, as the real history's are: a window keeps the simulation's day rules (review 4, M2)
        import datetime
        from zoneinfo import ZoneInfo

        def berlin(t):
            return (
                datetime.datetime.fromtimestamp(t / 1000, ZoneInfo("Europe/Berlin"))
                .date()
                .isoformat()
            )

        self.days("BTC", sorted({berlin(t) for coin, t in windows if coin == "BTC"}))
        st, _, r = self.req(
            "POST",
            f"/api/v1/courses/{cid}/rounds",
            {"kind": "window", "idea": "i1"},
            key="w2",
        )
        self.assertEqual(st, 201, r)
        rd = C.course(cid)["rounds"][r["id"]]
        self.assertEqual(rd["kind"], "window")
        self.assertIn(
            [rd["coin"], rd["moment"]],
            [list(w) for w in windows],
            "one of its windows, the cursor at its open",
        )
        self.assertNotIn("coin", r, "blind: no market while it is open")
        self.req(
            "POST",
            f"/api/v1/courses/{cid}/rounds/{r['id']}/end",
            {"why": "the test"},
            key="end-w2",
        )
        st, _, r2 = self.req(
            "POST",
            f"/api/v1/courses/{cid}/rounds",
            {"kind": "window", "idea": "i1"},
            key="w3",
        )
        if st == 201:
            self.assertNotEqual(
                C.course(cid)["rounds"][r2["id"]]["date"],
                rd["date"],
                "never a day seen",
            )
        else:
            self.assertEqual(self.kind(r2), "no-day-left")
        self.problem(
            self.req(
                "POST", f"/api/v1/courses/{cid}/rounds", {"kind": "window"}, key="w4"
            ),
            422,
            "invalid",
        )


class AFormIdeaToAWindowWithClaudeOff(IdeaExamples):
    """PLAN.md Chapter 5, c5-003, with Update 1 c16-002: Claude switched off, an idea from the form gets its examples,
    its count and a window, every step plain code. Any call to Claude would refuse and stop it."""

    def test_from_the_form_to_a_window_with_claude_off(self):
        import settings_store

        self.day("taken")
        cid = self.c["id"]
        for rid in list(C.course(cid)["rounds"]):
            self.req(
                "POST",
                f"/api/v1/courses/{cid}/rounds/{rid}/end",
                {"why": "the test"},
                key=f"end-{rid}",
            )
        settings_store.set_settings({"claude": False})
        self.addCleanup(settings_store.set_settings, {"claude": True})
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
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{cid}/ideas/form",
            {
                "window": "london",
                "name": "London takes Asia",
                "parts": [{"part": "context", "condition": cond}],
            },
            key="form",
        )
        self.assertEqual(st, 201, got)
        st, _, got = self.act("/ideas/i1/examples", {}, "x1")
        self.assertEqual(st, 200, got)
        self.assertTrue(
            C.course(cid)["ideas"]["i1"]["examples"]["cases"], "examples, with no AI"
        )
        reading = C.course(cid)["ideas"]["i1"]["condition"]["reading"]
        C._write(
            cid,
            "conf",
            "idea.judged",
            {
                "idea": "i1",
                "condition": 1,
                "reading": reading,
                "verdicts": [],
                "agreed": 8,
                "of": 8,
                "confirmed": True,
            },
        )
        self.act("/ideas/i1/count", {}, "n1")
        t0 = time.time()
        while time.time() - t0 < 120:
            idea = self.act("/ideas", None, None, "GET")[2]["ideas"][0]
            if idea["count"] and not idea["counting"]:
                break
            time.sleep(0.3)
        self.assertTrue(idea["count"], "counted, with no AI")
        windows = C.course(cid)["ideas"]["i1"]["count"]["parts"]["study"]["moments"]
        import datetime
        from zoneinfo import ZoneInfo

        def berlin(t):
            return (
                datetime.datetime.fromtimestamp(t / 1000, ZoneInfo("Europe/Berlin"))
                .date()
                .isoformat()
            )

        self.days("BTC", sorted({berlin(t) for coin, t in windows if coin == "BTC"}))
        st, _, r = self.req(
            "POST",
            f"/api/v1/courses/{cid}/rounds",
            {"kind": "window", "idea": "i1"},
            key="w1",
        )
        self.assertEqual(st, 201, r)
        self.assertEqual(C.course(cid)["rounds"][r["id"]]["kind"], "window")


class MarkedMoments(IdeaExamples):
    """POST /ideas/moments (Update 1, Chapter 16 Part 1, "like this"): three moments he marks on Study charts, the engine's
    facts at each as the form's checks, the ones they share, his ticks into an idea from the form. No AI. Each day seen."""

    def test_three_marked_moments_give_their_shared_checks_and_an_idea(self):
        import datetime

        import settings_store

        self.day("taken")
        cid = self.c["id"]
        settings_store.set_settings({"claude": False})
        self.addCleanup(settings_store.set_settings, {"claude": True})
        taken = [
            d for d in self.known["days"] if d["coin"] == "BTC" and d["kind"] == "taken"
        ][1:4]
        moments = [{"coin": "BTC", "at": d["takenAt"]} for d in taken]
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{cid}/ideas/moments",
            {"moments": moments},
            key="mk",
        )
        self.assertEqual(st, 200, got)
        self.assertEqual(len(got["each"]), 3)
        self.assertIn(
            {"ref": {"fact": "session"}, "is": "London"},
            got["shared"],
            "three London sweeps share London",
        )
        seen = C.course(cid)["seen"]
        for d in taken:
            day = datetime.datetime.fromtimestamp(
                d["berlinStart"] / 1000, datetime.timezone.utc
            ).date()
            self.assertTrue(
                any(
                    k in seen for k in (str(day), str(day + datetime.timedelta(days=1)))
                ),
                "a marked day is seen",
            )
        # his ticks: the shared checks, into an idea from the form
        body = {
            "window": "london",
            "name": "Like these",
            "parts": [
                {"part": "context", "condition": {"steps": [{"checks": got["shared"]}]}}
            ],
        }
        st, _, made = self.req(
            "POST", f"/api/v1/courses/{cid}/ideas/form", body, key="mk-idea"
        )
        self.assertEqual(st, 201, made)
        self.assertIsNotNone(C.course(cid)["ideas"]["i1"]["condition"]["setup"])
        # a moment outside Study, or on a market not of this simulation, is refused
        st, _, bad = self.req(
            "POST",
            f"/api/v1/courses/{cid}/ideas/moments",
            {"moments": [{"coin": "NOPE", "at": moments[0]["at"]}]},
            key="mk-bad",
        )
        self.assertEqual(st, 422)


class ThreeIdeasToTheirFacts(TC.ConditionsBase):
    """Update 1, c16-001: three different ideas in the test world, one from a sentence (Claude's stand-in), one from the
    form and one from marked moments, each taken on its own routes to confirmed examples, a count, Paths and its plain
    version. Nothing written by hand. On the test world of Chapter 15 (tools/test-world/markets.js, planted edges, 90 days
    on 4 markets): the planted history of the other tests is too small for 8 examples."""

    @classmethod
    def setUpClass(cls):
        import shutil
        import sqlite3
        import subprocess
        import tempfile

        super(
            TC.TH.TD.TP.KnownDays, cls
        ).setUpClass()  # not the planted history: the world below
        cls.dir = tempfile.mkdtemp(prefix="nexus-world-")
        js = "const W=require(process.argv[1]+'/tools/test-world/markets.js');const w=W.build({size:'tiny',kind:'edge',seed:4,dir:process.argv[2],days:90,markets:4,names:['BTC','ETH','SOL','XRP']});console.log(JSON.stringify({file:w.file,markets:w.markets,from:w.from,to:w.to}))"
        out = subprocess.run(
            [
                "node",
                "--no-warnings",
                "-e",
                js,
                os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."),
                cls.dir,
            ],
            capture_output=True,
            text=True,
            timeout=300,
        )
        if out.returncode:
            shutil.rmtree(cls.dir, ignore_errors=True)
            raise RuntimeError(out.stderr[-400:])
        cls.known = {**json.loads(out.stdout.strip().splitlines()[-1]), "days": []}
        cls.db = sqlite3.connect(cls.known["file"], check_same_thread=False)

    def setUp(self):
        super().setUp()
        import simulator_rounds as S

        S.TODAY = lambda: (
            "2027-06-01"
        )  # the world (March to May 2026) is past and out of the sealed months
        self.saved_cmd, claude_runner.CLAUDE_CMD = (
            claude_runner.CLAUDE_CMD,
            FAKE,
        )  # Claude's stand-in

    def tearDown(self):
        claude_runner.CLAUDE_CMD = self.saved_cmd
        super().tearDown()

    def walk(self, cid, iid, tag):
        st, _, got = self.act(f"/ideas/{iid}/examples", {}, f"{tag}-x")
        self.assertEqual(st, 200, got)
        cases = C.course(cid)["ideas"][iid]["examples"]["cases"]
        verdicts = [
            {"yes": x["kind"] in ("clear", "edge"), "why": "as I read it"}
            for x in cases
        ]
        st, _, got = self.act(
            f"/ideas/{iid}/verdicts", {"verdicts": verdicts}, f"{tag}-v"
        )
        self.assertEqual(st, 200, got)
        self.assertTrue(
            C.course(cid)["ideas"][iid]["judged"]["confirmed"],
            f"{tag}: confirmed at {len(cases)} of 8",
        )
        st, _, got = self.act(f"/ideas/{iid}/count", {}, f"{tag}-n")
        self.assertEqual(st, 202, got)
        t0 = time.time()
        while time.time() - t0 < 180:
            idea = next(
                x
                for x in self.act("/ideas", None, None, "GET")[2]["ideas"]
                if x["id"] == iid
            )
            if idea["count"] and not idea["counting"]:
                break
            time.sleep(0.3)
        paths = idea["count"]["parts"]["paths"]
        self.assertGreater(paths["cases"], 0, f"{tag}: its paths")
        self.assertEqual(len(paths["cells"]), 16, f"{tag}: which came first")
        self.assertGreater(paths["plain"]["trades"], 0, f"{tag}: its plain version")

    def test_from_a_sentence_from_the_form_and_from_marked_moments_to_paths_and_a_plain_backtest(
        self,
    ):
        import datetime

        # every day of the world readable on its four markets, as a real history's are
        first = datetime.date.fromtimestamp(
            self.known["from"] / 1000
        ) + datetime.timedelta(days=4)
        dates = [(first + datetime.timedelta(days=k)).isoformat() for k in range(80)]
        for coin in self.known["markets"]:
            self.days(coin, dates)
        self.c, _ = self.create("Three ideas", markets=self.known["markets"])
        cid = self.c["id"]
        # 1. from a sentence: Claude's stand-in writes the card, asks once, reads the condition
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{cid}/ideas",
            {"window": "london", "words": "London takes the Asia low"},
            key="s1",
        )
        self.assertEqual(st, 201, got)
        self.assertEqual(
            self.act("/ideas/i1/answers", {"answers": ["By a wick"]}, "s1-a")[0], 200
        )
        self.assertEqual(self.act("/ideas/i1/condition", {}, "s1-c")[0], 200)
        # nothing runs before he reads it back (UPDATE-1.md Chapter 16, Part 1)
        st, _, got = self.act("/ideas/i1/examples", {}, "s1-early")
        self.assertEqual((st, got["type"]), (409, "/api/v1/problems/read-back-first"))
        st, _, got = self.act("/ideas/i1/readback", {"reading": 0}, "s1-old")
        self.assertEqual((st, got["type"]), (409, "/api/v1/problems/read-back-stale"))
        read_back(self, cid)
        self.walk(cid, "i1", "sentence")
        # 2. from the form: the same London sweep, built from the engine's facts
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
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{cid}/ideas/form",
            {
                "window": "london",
                "name": "From the form",
                "parts": [{"part": "context", "condition": cond}],
            },
            key="f2",
        )
        self.assertEqual(st, 201, got)
        self.walk(cid, "i2", "form")
        # 3. from marked moments: three sweeps he saw (clear examples of the form idea), the facts they share, his ticks
        seen = [
            x
            for x in C.course(cid)["ideas"]["i2"]["examples"]["cases"]
            if x["kind"] == "clear"
        ][:3]
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{cid}/ideas/moments",
            {"moments": [{"coin": x["coin"], "at": x["t"]} for x in seen]},
            key="m3",
        )
        self.assertEqual(st, 200, got)
        ticked = [x for x in got["shared"] if x["ref"] == {"fact": "session"}] + [
            {"ref": SWEPT, "exists": True}
        ]
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{cid}/ideas/form",
            {
                "window": "london",
                "name": "Like these",
                "parts": [
                    {"part": "context", "condition": {"steps": [{"checks": ticked}]}}
                ],
            },
            key="m3-f",
        )
        self.assertEqual(st, 201, got)
        self.walk(cid, "i3", "moments")

    def test_two_readings_show_the_days_they_disagree_on_and_those_days_are_seen(self):
        """c16-s08: an ambiguous sentence gets two readings, and the days of Study where one opens a window and the other
        opens none, a few each way. A reading with a part the engine cannot check is refused, named."""
        import datetime

        import simulator_conditions as K

        first = datetime.date.fromtimestamp(
            self.known["from"] / 1000
        ) + datetime.timedelta(days=4)
        dates = [(first + datetime.timedelta(days=k)).isoformat() for k in range(80)]
        for coin in self.known["markets"]:
            self.days(coin, dates)
        self.c, _ = self.create("Readings", markets=self.known["markets"])
        cid = self.c["id"]

        def swept(side):
            asia = {**SWEPT, "where": {"key": "Asia", "side": side}}
            return {
                "steps": [
                    {
                        "checks": [
                            {"ref": {"fact": "session"}, "is": "London"},
                            {"ref": asia, "exists": True},
                        ]
                    }
                ]
            }

        readings = [
            {
                "name": "The Asia low",
                "condition": [
                    {"part": "context", "words": "London takes the Asia low"}
                ],
            },
            {
                "name": "The Asia high",
                "condition": [
                    {"part": "context", "words": "London takes the Asia high"}
                ],
            },
        ]
        saved = claude_runner.ask_claude, K.ask, K.proposal
        self.addCleanup(
            lambda: (
                setattr(claude_runner, "ask_claude", saved[0]),
                setattr(K, "ask", saved[1]),
                setattr(K, "proposal", saved[2]),
            )
        )
        claude_runner.ask_claude = lambda *a, **k: json.dumps(
            {
                "name": "London takes Asia",
                "condition": [],
                "readings": readings,
                "questions": [],
            }
        )
        K.ask = lambda part, words, known: words
        K.proposal = lambda part, text, known: (
            swept("high" if "high" in text else "low"),
            "said",
            None,
        )
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{cid}/ideas",
            {"window": "london", "words": "London takes Asia"},
            key="r1",
        )
        self.assertEqual(st, 201, got)
        self.assertEqual(
            got["ideas"][0]["card"]["questions"],
            [I.READING_Q],
            "he chooses, nothing is picked for him",
        )
        st, _, got = self.act("/ideas/i1/differ", {}, "r2")
        self.assertEqual(st, 200, got)
        cases = got["ideas"][0]["differ"]
        self.assertEqual(sorted(x["opens"] for x in cases), [0, 0, 0, 1, 1, 1], cases)
        seen = C._seen_everywhere()
        self.assertTrue(all(x["date"] in seen for x in cases), "each day shown is seen")
        # a reading the engine cannot check: refused, named, nothing compared
        K.proposal = lambda part, text, known: (
            (None, "", "a well tested level is not a fact the engine gives")
            if "high" in text
            else (swept("low"), "said", None)
        )
        st, _, got = self.act("/ideas/i1/differ", {}, "r3")
        self.assertEqual((st, got["type"]), (409, "/api/v1/problems/reading-missing"))
        self.assertIn("Reading 2", got["detail"])

    def test_with_ai_off_the_same_works_from_the_form(self):
        """Update 1, c16-002: Claude switched off, an idea from the form reaches the same confirmed examples, count, Paths
        and plain version. Any call to Claude would refuse and stop the walk."""
        import datetime

        import settings_store

        settings_store.set_settings({"claude": False})
        self.addCleanup(settings_store.set_settings, {"claude": True})
        first = datetime.date.fromtimestamp(
            self.known["from"] / 1000
        ) + datetime.timedelta(days=4)
        dates = [(first + datetime.timedelta(days=k)).isoformat() for k in range(80)]
        for coin in self.known["markets"]:
            self.days(coin, dates)
        self.c, _ = self.create("No AI", markets=self.known["markets"])
        cid = self.c["id"]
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
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{cid}/ideas/form",
            {
                "window": "london",
                "name": "No AI",
                "parts": [{"part": "context", "condition": cond}],
            },
            key="na",
        )
        self.assertEqual(st, 201, got)
        self.walk(cid, "i1", "form, AI off")


class IdeaMissed(IdeaExamples):
    def test_a_missed_case_needs_its_condition_a_market_of_it_and_a_moment_of_study(
        self,
    ):
        import history_split
        import test_split_routes as TS

        self.day("taken")
        cid = self.c["id"]
        C._write(
            cid, "said0", "idea.said", {"idea": "i9", "window": "london", "words": "w"}
        )
        st, _, got = self.act(
            "/ideas/i9/missed", {"coin": "BTC", "at": 1704790800000}, "m0"
        )
        self.assertEqual((st, self.kind(got)), (409, "condition-first"))
        self.idea_read()
        st, _, got = self.act(
            "/ideas/i1/missed", {"coin": "NOTACOIN", "at": 1704790800000}, "m1"
        )
        self.assertEqual((st, self.kind(got)), (422, "invalid"))
        # a split of its own: the week of 15 January 2024 is Check, kept from him
        saved = os.environ.get("NEXUS_SPLIT_FILE")
        os.environ["NEXUS_SPLIT_FILE"] = TS.a_split(["2024-01-08"], ["2024-01-15"])
        history_split.reset()
        try:
            st, _, got = self.act(
                "/ideas/i1/missed", {"coin": "BTC", "at": 1705395600000}, "m2"
            )
            self.assertEqual((st, self.kind(got)), (422, "invalid"))
            self.assertIn("Study", got["detail"])
            st, _, got = self.act(
                "/ideas/i1/missed", {"coin": "BTC", "at": 1704790800000}, "m3"
            )
            self.assertEqual(st, 200, got)
            self.assertIn("answer", got["ideas"][0]["missed"])
            self.assertIn(
                "2024-01-09", C.course(cid)["seen"], "the day he opened is seen"
            )
        finally:
            os.environ["NEXUS_SPLIT_FILE"] = saved
            history_split.reset()


WORLD_JS = r"""
const W = require(process.argv[1] + "/tools/test-world/markets.js"), MK = require(process.argv[1] + "/engine/market.js");
const { DatabaseSync } = require("node:sqlite");
const w = W.build({ size: "tiny", kind: "shapes", seed: 5, dir: process.argv[2], names: ["BTC", "ETH"] });
const db = new DatabaseSync(w.file, { readOnly: true }), HOUR = 3600000, legs = {};
for (const coin of w.markets) {
  const bars = db.prepare("SELECT t, o, h, l, c FROM agg WHERE pair=? AND tf='1h' ORDER BY t").all(coin).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
  const labels = MK.swingStructureSeries(bars, 10).labels;
  legs[coin] = w.shapes.filter((p) => p.shape === 2 && p.coin === coin && p.endAt).flatMap((p) => [p.low, ...(p.next ? [p.next.low] : [])])
    .map((low) => { const lo = labels.find((x) => x.price === low); return lo ? bars[lo.confirmedAt].time + HOUR : null; }).filter((t) => t != null && t < w.to);
}
db.close();
console.log(JSON.stringify({ file: w.file, from: w.from, to: w.to, legs }));
"""


class ShapeTwo(TR.RoundsBase):
    """plan-additions A1, a1-002: a shape 2 idea from his sentence to a confirmed condition and a count, on the shapes
    world laid under BTC and ETH, its count held to the legs the world planted."""

    def setUp(self):
        super().setUp()
        import json
        import subprocess
        import tempfile

        import readable_days

        self.wdir = tempfile.mkdtemp()
        cockpit = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
        got = subprocess.run(
            ["node", "--no-warnings", "-e", WORLD_JS, cockpit, self.wdir],
            capture_output=True,
            text=True,
            check=True,
        )
        self.world = json.loads(got.stdout.strip().splitlines()[-1])
        self.saved_db = os.environ.get("NEXUS_KRAKEN_DB")
        os.environ["NEXUS_KRAKEN_DB"] = self.world["file"]
        readable_days.build(self.world["file"], self.index, ["BTC", "ETH"])
        self.saved_cmd, claude_runner.CLAUDE_CMD = claude_runner.CLAUDE_CMD, FAKE

    def tearDown(self):
        claude_runner.CLAUDE_CMD = self.saved_cmd
        if self.saved_db is None:
            os.environ.pop("NEXUS_KRAKEN_DB", None)
        else:
            os.environ["NEXUS_KRAKEN_DB"] = self.saved_db
        import shutil

        shutil.rmtree(self.wdir, ignore_errors=True)
        super().tearDown()

    def test_from_his_sentence_to_a_confirmed_condition_and_a_count_of_every_planted_leg(
        self,
    ):
        import simulator_rounds as S

        S.TODAY = lambda: "2027-12-01"
        st, _, c = self.req(
            "POST",
            "/api/v1/courses",
            {"name": "Legs", "style": "swing", "markets": ["BTC", "ETH"]},
            key="legs",
        )
        self.assertEqual(st, 201, c)
        cid, base = c["id"], f"/api/v1/courses/{c['id']}/ideas"
        st, _, got = self.req(
            "POST",
            base,
            {"window": "any", "words": "a 1H swing leg down of 4 percent"},
            key="s1",
        )
        self.assertEqual(st, 201, got)
        card = got["ideas"][0]["card"]
        self.assertEqual((card["how_often"], card["questions"]), ("one a leg", []))
        st, _, got = self.req("POST", f"{base}/i1/condition", {}, key="s2")
        self.assertEqual(st, 200, got)
        setup = got["ideas"][0]["condition"]["setup"]
        self.assertEqual(setup["once"]["fact"], "leg", "one window a leg")
        self.assertEqual(len(setup["bind"]["windows"]), 7, "any time of day")
        read_back(self, cid)
        st, _, got = self.req("POST", f"{base}/i1/examples", {}, key="s3")
        self.assertEqual(st, 200, got)
        cases = C.course(cid)["ideas"]["i1"]["examples"]["cases"]
        self.assertTrue(
            any(x["kind"] in ("clear", "edge") for x in cases),
            "the planted legs give examples",
        )
        # his judgment is his: written as the page writes it, all agreeing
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
                "reading": 1,
            },
        )
        st, _, got = self.req("POST", f"{base}/i1/count", {}, key="s4")
        self.assertEqual(st, 202, got)
        t0 = time.time()
        while time.time() - t0 < 180:
            idea = self.req("GET", base)[2]["ideas"][0]
            if idea["count"] and not idea["counting"]:
                break
            time.sleep(0.3)
        n = idea["count"]["parts"]["study"]
        import simulator_conditions as K
        import readable_days

        sp = K.span(C.course(cid))
        want = 0
        for coin, legs in self.world["legs"].items():
            a = readable_days.midnight(sp[coin][0])
            want += len([t for t in legs if t >= a])
        self.assertGreater(want, 0)
        self.assertEqual(n["windows"], want, "every planted leg in the span, once each")


if __name__ == "__main__":
    unittest.main()
