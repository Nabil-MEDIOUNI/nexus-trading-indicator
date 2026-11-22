"""Level 4 step 2 (docs/simulator-level4-plan.md): the questions before the reveal. After a decision on a level 4 day the
game asks two or three questions from the design's list (Klein's Critical Decision Method), the same every time for that
game, day and moment, never written by Claude. His answers are kept once and never changed. The day waits for them before
it moves on, so later candles never colour them, and a position's result is held back from every answer until they are in."""

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_positions as TP
import test_simulator_why as TW

import simulator_games as G
import simulator_rounds as S

M, H = 60000, 3600000


class Questions(TP.Level3Base):
    level4 = (
        TW.Why.level4
    )  # the helper only: subclassing Why would run its tests again here

    def answer(self, g, r, at, answers, key):
        return self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{r['id']}/answers",
            {"at": at, "answers": answers},
            key=key,
        )

    def get(self, g, r):
        return self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]

    def test_a_position_gets_three_questions_the_same_every_time_one_on_what_would_have_made_him_skip(
        self,
    ):
        g, r = self.level4()
        st, _, body = self.place(g, r, "p", why=TW.WHY)
        self.assertEqual(st, 201, body)
        qs = body["positions"][0]["questions"]
        self.assertEqual(len(qs), 3)
        self.assertIn("What would have made you skip this?", qs)
        self.assertTrue(all(q in S.QUESTIONS["position"] for q in qs))
        self.assertEqual(len(set(qs)), 3)
        self.assertEqual(
            self.get(g, r)["positions"][0]["questions"], qs
        )  # the same on every answer
        self.assertEqual(
            S.questions(g["id"], r["id"], r["moment"], "position"), qs
        )  # and worked out again

    def test_a_skip_gets_two_and_the_picks_change_with_the_day(self):
        g, r = self.level4()
        st, _, body = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{r['id']}/skips",
            {"why": {**TW.WHY, "words": "No sweep yet."}, "at": r["moment"]},
            key="s",
        )
        self.assertEqual(st, 201, body)
        qs = body["skips"][0]["questions"]
        self.assertEqual(len(qs), 2)
        self.assertTrue(all(q in S.QUESTIONS["skip"] for q in qs))
        picks = {tuple(S.questions(g["id"], f"r{n}", 0, "position")) for n in range(40)}
        self.assertGreater(
            len(picks), 1
        )  # not one fixed set: drawn by the game, the day and the moment

    def test_the_day_waits_for_his_answers_and_they_are_kept_once(self):
        g, r = self.level4()
        self.assertEqual(self.place(g, r, "p", why=TW.WHY)[0], 201)
        st, _, body = self.move(g, r, r["moment"] + 5 * M, "early")
        self.assertEqual((st, self.kind(body)), (409, "answer-first"), body)
        st, _, body = self.answer(g, r, r["moment"], ["The sweep."], "short")
        self.assertEqual(
            (st, body["errors"][0]["pointer"]), (422, "/answers"), body
        )  # one answer a question
        st, _, body = self.answer(
            g, r, r["moment"], ["The sweep.", "", "A close back under."], "empty"
        )
        self.assertEqual((st, body["errors"][0]["pointer"]), (422, "/answers/1"), body)
        answers = [
            "The sweep of the Asia low.",
            "The 1H for the context, the 5m for the entry.",
            "No higher low.",
        ]
        st, _, body = self.answer(g, r, r["moment"], answers, "a")
        self.assertEqual(st, 201, body)
        self.assertEqual(body["positions"][0]["answers"], answers)
        self.assertEqual(
            self.answer(g, r, r["moment"], answers, "a")[0], 200
        )  # the same request, answered again
        st, _, body = self.answer(g, r, r["moment"], ["x", "y", "z"], "b")
        self.assertEqual((st, self.kind(body)), (409, "already-answered"), body)
        self.assertEqual(self.move(g, r, r["moment"] + 5 * M, "after")[0], 200)

    def test_the_result_waits_for_his_answers_even_past_the_exit(self):
        g, r = self.level4()
        start = r["moment"]
        rise = lambda t: 1.0 + (t - start) / H * 0.01  # noqa: E731 - 1 percent an hour: the target about 09:00
        self.B.minutes = TP.path(rise)
        self.assertEqual(self.place(g, r, "p", why=TW.WHY)[0], 201)
        qs = self.get(g, r)["positions"][0]["questions"]
        # the result is written by the server as the day passes the exit: the request below writes the answers late on
        # purpose, through the log, so the day can pass the exit first
        G._write(
            g["id"], "late-move", "round.moved", {"round": r["id"], "to": start + 3 * H}
        )
        G._settle(g["id"], r["id"])
        kept = G.game(g["id"])["rounds"][r["id"]]["positions"][0]
        self.assertIsNotNone(kept.get("closed"))  # the server knows it
        self.assertIsNone(
            self.get(g, r)["positions"][0]["result"]
        )  # he does not, not yet
        st, _, body = self.answer(g, r, start, ["a"] * len(qs), "late")
        self.assertEqual(st, 201, body)
        self.assertEqual(body["positions"][0]["result"]["exit"], "target")

    def test_a_level_3_day_asks_nothing(self):
        g = self.level3()
        r = self.deal_one(g, "l3")
        self.assertEqual(self.lean(g, r, "plan")[0], 201)
        st, _, body = self.place(g, r, "p")
        self.assertEqual(st, 201, body)
        self.assertEqual(body["positions"][0]["questions"], [])
        self.assertEqual(self.move(g, r, r["moment"] + 5 * M, "m")[0], 200)
        st, _, body = self.answer(g, r, r["moment"], ["x"], "no")
        self.assertEqual((st, self.kind(body)), (409, "not-level-4"), body)

    def test_a_game_not_playing_takes_no_answers(self):
        """A review of step 2, B1: an archived game took answers the fold then dropped, and the form came back empty."""
        g, r = self.level4()
        self.assertEqual(self.place(g, r, "p", why=TW.WHY)[0], 201)
        v = self.req("GET", f"/api/v1/games/{g['id']}")[2]["version"]
        self.assertEqual(
            self.req(
                "POST",
                f"/api/v1/games/{g['id']}/archive",
                {},
                key="arch",
                match=f'"{v}"',
            )[0],
            200,
        )
        before = len(G.LOG.read(g["id"])["events"])
        st, _, body = self.answer(g, r, r["moment"], ["a", "b", "c"], "late")
        self.assertEqual((st, self.kind(body)), (409, "game-not-locked"), body)
        self.assertEqual(len(G.LOG.read(g["id"])["events"]), before)  # nothing written

    def test_a_skip_holds_the_day_until_answered(self):
        g, r = self.level4()
        st, _, body = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{r['id']}/skips",
            {"why": {**TW.WHY, "words": "No sweep yet."}, "at": r["moment"]},
            key="s",
        )
        self.assertEqual(st, 201, body)
        st, _, body = self.move(g, r, r["moment"] + 5 * M, "early")
        self.assertEqual((st, self.kind(body)), (409, "answer-first"), body)
        self.assertEqual(self.answer(g, r, r["moment"], ["a", "b"], "a")[0], 201)
        self.assertEqual(self.move(g, r, r["moment"] + 5 * M, "after")[0], 200)

    def test_the_fold_takes_good_answers_once(self):
        g, r = self.level4()
        self.assertEqual(self.place(g, r, "p", why=TW.WHY)[0], 201)
        G._write(
            g["id"],
            "good",
            "round.answered",
            {"round": r["id"], "at": r["moment"], "answers": [" one ", "two", "three"]},
        )
        G._write(
            g["id"],
            "second",
            "round.answered",
            {"round": r["id"], "at": r["moment"], "answers": ["x", "y", "z"]},
        )
        kept = G.game(g["id"])["rounds"][r["id"]]["positions"][0]
        self.assertEqual(
            kept["answers"], ["one", "two", "three"]
        )  # the first, as given, never the second

    def test_the_fold_passes_over_answers_the_api_would_refuse(self):
        g, r = self.level4()
        self.assertEqual(self.place(g, r, "p", why=TW.WHY)[0], 201)
        G._write(
            g["id"],
            "wrong-count",
            "round.answered",
            {"round": r["id"], "at": r["moment"], "answers": ["one"]},
        )
        G._write(
            g["id"],
            "no-decision",
            "round.answered",
            {"round": r["id"], "at": r["moment"] + M, "answers": ["a", "b", "c"]},
        )
        kept = G.game(g["id"])["rounds"][r["id"]]["positions"][0]
        self.assertIsNone(kept.get("answers"))
