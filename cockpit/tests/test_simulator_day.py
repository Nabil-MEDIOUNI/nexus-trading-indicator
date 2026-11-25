"""The whole day (docs/simulator-design.md, A day. the old plan (git 118643b9^), phase 3).

A day holds everything he does in one: several trades, each finished before the next, a plan he cancels with what broke
it, a note of a trade seen in hindsight, his grade before the result, the day ended or passed with its reason, and a day
he knows set aside. On the made up history of tests/fixtures/known-history.js. Run with: npm run test:server"""

import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_plan as TP

import simulator_courses as C


class DayBase(TP.KnownDays):
    """A planted day and the day's own requests. No test of its own."""

    def url(self, tail=""):
        return f"/api/v1/courses/{self.c['id']}/rounds/{self.r['id']}{tail}"

    def post(self, tail, body, key):
        return self.req("POST", self.url(tail), body, key=key)

    def pid(self, got, i=-1):
        return got["positions"][i]["id"]

    def submit(self, pid, key):
        return self.post(f"/positions/{pid}/submit", {}, key)

    def cancel(self, pid, why, minute, key):
        return self.post(
            f"/positions/{pid}/cancel", {"why": why, "at": self.at(minute)}, key
        )

    def true_round(self):
        return C.course(self.c["id"])["rounds"][self.r["id"]]


class TheWholeDay(DayBase):
    def test_a_day_with_a_filled_trade_a_cancelled_plan_a_plan_never_reached_and_a_hindsight_note(
        self,
    ):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        # 1. a plan he withdraws before it fills, with what broke it
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.9, 420)
        self.assertEqual(st, 201, got)
        first = self.pid(got)
        self.to(430, "m2")
        st, _, got = self.cancel(
            first, "The 15m closed under the level I wanted to hold.", 430, "x1"
        )
        self.assertEqual(st, 200, got)
        res = got["positions"][0]["result"]
        self.assertEqual(
            (res["exit"], res["R"], res["closed_at"]), ("cancelled", None, self.at(430))
        )
        self.assertEqual(res["why"], "The 15m closed under the level I wanted to hold.")
        # 2. the next trade waits until the one before is submitted
        st, _, got = self.plan("p2", "long", base - 0.35, base - 0.6, base + 0.25, 430)
        self.assertEqual((st, self.kind(got)), (409, "trade-not-submitted"))
        st, _, got = self.submit(first, "s1")
        self.assertEqual(st, 200, got)
        self.assertTrue(got["positions"][0]["submitted"])
        # 3. a trade that fills and closes, with his grade given before its result
        body = {
            "side": "long",
            "entry": self.price(base - 0.35),
            "stop": self.price(base - 0.6),
            "target": self.price(base + 0.25),
            "at": self.at(430),
            "grade": "A",
        }
        st, _, got = self.post("/positions", body, "p2")
        self.assertEqual(st, 201, got)
        second = self.pid(got)
        self.assertEqual(got["positions"][1]["grade"], "A")
        st, _, got = self.submit(second, "s2-early")
        self.assertEqual(
            (st, self.kind(got)),
            (409, "trade-open"),
            "a trade is submitted once it has its outcome",
        )
        got = self.to(720, "m3")
        self.assertEqual(got["positions"][1]["result"]["exit"], "target")
        self.assertEqual(self.submit(second, "s2")[0], 200)
        # 4. a trade he notices afterwards: kept, never counted
        st, _, got = self.post(
            "/notes",
            {"words": "There was a short from the high at noon.", "at": self.at(720)},
            "n1",
        )
        self.assertEqual(st, 201, got)
        self.assertEqual(
            [(n["kind"], n["words"]) for n in got["notes"]],
            [("hindsight", "There was a short from the high at noon.")],
        )
        self.assertEqual(len(got["positions"]), 2, "a note is not a trade")
        # 5. a plan the price never comes to: the day's end ends it
        st, _, got = self.plan("p3", "long", base - 2.0, base - 2.5, base + 1.0, 720)
        self.assertEqual(st, 201, got)
        third = self.pid(got)
        got = self.to(1380 - 1, "m4")
        self.assertEqual(got["positions"][2]["result"]["exit"], "not triggered")
        self.assertEqual(self.submit(third, "s3")[0], 200)
        st, _, got = self.post("/end", {}, "e1")
        self.assertEqual(st, 200, got)
        self.assertEqual((got["status"], got["pass"]), ("done", False))
        self.assertEqual(
            [p["result"]["exit"] for p in got["positions"]],
            ["cancelled", "target", "not triggered"],
        )

    def test_a_day_passed_needs_its_reason(self):
        c, r, d = self.day("near")
        self.to(900, "m1")
        st, _, got = self.post("/end", {}, "e1")
        self.assertEqual(
            (st, self.kind(got)),
            (422, "invalid"),
            "a day with no plan is a pass, and a pass has a reason",
        )
        st, _, got = self.post(
            "/end", {"why": "Nothing came back to a level I trust."}, "e2"
        )
        self.assertEqual(st, 200, got)
        self.assertEqual(
            (got["status"], got["pass"], got["why"]),
            ("done", True, "Nothing came back to a level I trust."),
        )
        st, _, got = self.plan(
            "p1", "long", d["asiaLow"], d["asiaLow"] - 0.5, d["asiaLow"] + 2.0, 900
        )
        self.assertEqual((st, self.kind(got)), (409, "day-over"))
        st, _, got = self.req(
            "POST", self.url("/moves"), {"to": self.at(901)}, key="m2"
        )
        self.assertEqual(
            (st, self.kind(got)), (409, "day-over"), "a day that is done does not move"
        )

    def test_a_day_he_knows_is_set_aside_and_another_is_dealt(self):
        c, r, d = self.day("taken")
        nxt = [
            x for x in self.known["days"] if x["coin"] == "BTC" and x["kind"] == "taken"
        ][2]
        self.days("BTC", [TP.date_of(nxt)])
        st, _, got = self.post("/known", {}, "k1")
        self.assertEqual(st, 200, got)
        self.assertEqual(got["status"], "set aside")
        st, _, got = self.plan(
            "p1", "long", d["asiaLow"], d["asiaLow"] - 0.5, d["asiaLow"] + 2.0, -60
        )
        self.assertEqual((st, self.kind(got)), (409, "day-over"))
        st, _, other = self.deal(c["id"], "d2")
        self.assertEqual(st, 201, other)
        self.assertEqual(
            self.dealt(c["id"]),
            ("BTC", TP.date_of(nxt)),
            "another day, never the one set aside",
        )
        # it is not one of his days: it counts nowhere
        light = [
            x
            for x in self.req("GET", "/api/v1/courses")[2]["courses"]
            if x["id"] == c["id"]
        ][0]
        self.assertEqual((light["rounds"], light["set_aside"]), (1, 1))


class OneAtATime(DayBase):
    def placed(self, kind="taken"):
        c, r, d = self.day(kind)
        self.base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan(
            "p1", "long", self.base - 0.35, self.base - 0.6, self.base + 0.25, 420
        )
        self.assertEqual(st, 201, got)
        return self.pid(got)

    def test_a_second_trade_while_the_first_runs_is_refused(self):
        self.placed()
        self.to(450, "m2")  # filled
        st, _, got = self.plan(
            "p2", "long", self.base - 0.45, self.base - 0.8, self.base + 0.9, 450
        )
        self.assertEqual((st, self.kind(got)), (409, "position-open"))

    def test_a_filled_trade_is_never_cancelled(self):
        pid = self.placed()
        self.to(450, "m2")
        st, _, got = self.cancel(pid, "I changed my mind.", 450, "x1")
        self.assertEqual((st, self.kind(got)), (409, "plan-filled"))

    def test_a_cancel_needs_its_reason_and_the_days_moment(self):
        pid = self.placed()
        st, _, got = self.cancel(pid, "  ", 420, "x1")
        self.assertEqual((st, self.kind(got)), (422, "invalid"))
        self.to(425, "m2")
        st, _, got = self.cancel(pid, "The level broke.", 420, "x2")
        self.assertEqual((st, self.kind(got)), (409, "moment-moved"))
        st, _, got = self.cancel(pid, "The level broke.", 425, "x3")
        self.assertEqual(st, 200, got)
        st, h, again = self.cancel(pid, "The level broke.", 425, "x3")
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        st, _, got = self.cancel(pid, "The level broke.", 425, "x4")
        self.assertEqual((st, self.kind(got)), (409, "plan-over"))

    def test_he_plans_cancels_and_plans_again_each_kept_with_its_own_id(self):
        pid = self.placed()
        self.assertEqual(self.cancel(pid, "Too early.", 420, "x1")[0], 200)
        self.assertEqual(self.submit(pid, "s1")[0], 200)
        st, _, got = self.plan(
            "p2", "long", self.base - 0.4, self.base - 0.6, self.base + 0.25, 420
        )
        self.assertEqual(st, 201, got)
        self.assertEqual(len({p["id"] for p in got["positions"]}), 2)
        got = self.to(460, "m2")
        self.assertIsNone(
            got["positions"][0].get("fill"), "the cancelled plan never fills"
        )
        self.assertIsNotNone(got["positions"][1].get("fill"))

    def test_a_submit_is_once_and_a_retry_says_so(self):
        pid = self.placed()
        self.cancel(pid, "Too early.", 420, "x1")
        self.assertEqual(self.submit(pid, "s1")[0], 200)
        st, h, _ = self.submit(pid, "s1")
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        st, _, got = self.submit(pid, "s2")
        self.assertEqual((st, self.kind(got)), (409, "trade-submitted"))

    def test_a_grade_is_a_b_or_c_and_given_only_when_placed(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        body = {
            "side": "long",
            "entry": self.price(base - 0.35),
            "stop": self.price(base - 0.6),
            "target": self.price(base + 0.25),
            "at": self.at(420),
            "grade": "D",
        }
        st, _, got = self.post("/positions", body, "p1")
        self.assertEqual((st, self.kind(got)), (422, "invalid"))
        body["grade"] = "B"
        st, _, got = self.post("/positions", body, "p2")
        self.assertEqual((st, got["positions"][0]["grade"]), (201, "B"))
        self.assertEqual(self.true_round()["positions"][0]["grade"], "B")

    def test_the_day_is_not_ended_while_a_trade_runs_or_waits_before_its_last_minute(
        self,
    ):
        self.placed()
        st, _, got = self.post("/end", {}, "e1")
        self.assertEqual(
            (st, self.kind(got)),
            (409, "position-open"),
            "a waiting plan is cancelled or played first",
        )

    def test_the_day_is_not_ended_with_a_trade_not_submitted(self):
        pid = self.placed()
        self.cancel(pid, "Too early.", 420, "x1")
        st, _, got = self.post("/end", {}, "e1")
        self.assertEqual((st, self.kind(got)), (409, "trade-not-submitted"))

    def test_a_trade_that_runs_past_the_day_ends_the_day(self):
        c, r, d = self.day("none")
        e = d["evening"]
        mid = (e["from"] + e["to"]) / 2
        self.to(1370, "m1")
        st, _, got = self.plan("p1", "long", mid, mid - 5.0, mid + 5.0, 1370)
        got = self.to(1380 - 1, "m2")
        pos = got["positions"][0]
        self.assertEqual(
            pos["filled_at"], self.at(1379), "filled in the day's last minute"
        )
        self.assertEqual(
            pos["result"]["exit"], "open", "played past the day, to the last week read"
        )
        true = self.true_round()["positions"][0]["closed"]
        self.assertGreater(true["ran_to"], d["berlinStart"] + TP.DAY)
        self.assertIn(
            TP.date_of({"start": d["start"] + 2 * TP.DAY}),
            C.course(c["id"])["seen"],
            "the days it ran through are seen",
        )
        self.assertEqual(self.submit(self.pid(got), "s1")[0], 200)
        st, _, got = self.post("/end", {}, "e1")
        self.assertEqual((st, got["status"]), (200, "done"))


class WhatHeOpened(DayBase):
    def test_the_timeframes_he_opened_are_kept_in_order_and_are_never_a_reason(self):
        c, r, d = self.day("taken")
        for i, tf in enumerate(["4h", "1h", "15m", "1h"]):
            st, _, got = self.post("/looks", {"tf": tf, "at": self.at(-60)}, f"l{i}")
            self.assertEqual(st, 201, got)
        self.assertEqual([x["tf"] for x in got["looked"]], ["4h", "1h", "15m", "1h"])
        st, _, got = self.post("/looks", {"tf": "2h", "at": self.at(-60)}, "bad")
        self.assertEqual((st, self.kind(got)), (422, "invalid"))

    def test_a_note_needs_words_and_the_days_moment(self):
        c, r, d = self.day("taken")
        self.to(420, "m1")
        st, _, got = self.post("/notes", {"words": "", "at": self.at(420)}, "n1")
        self.assertEqual((st, self.kind(got)), (422, "invalid"))
        st, _, got = self.post(
            "/notes", {"words": "A long at the low.", "at": self.at(400)}, "n2"
        )
        self.assertEqual((st, self.kind(got)), (409, "moment-moved"))


class TheSpread(DayBase):
    def test_a_simulation_says_how_its_days_are_spread(self):
        c, r, d = self.day("near")
        self.to(900, "m1")
        self.post("/end", {"why": "Nothing to trade."}, "e1")
        st, _, one = self.req("GET", f"/api/v1/courses/{c['id']}")
        self.assertEqual(st, 200)
        self.assertEqual(one["spread"]["years"], {"2024": 1})
        self.assertEqual(sum(one["spread"]["weekdays"].values()), 1)
        self.assertEqual(one["spread"]["markets"], 1)
        self.assertEqual(one["spread"]["passed"], 1)
        self.assertIs(
            one["spread"]["only_passes"],
            True,
            "nothing to learn from yet: every day was a pass",
        )
        self.assertNotIn("BTC", str(one["spread"]), "never the market's name")

    def test_only_the_days_he_ended_are_in_the_spread(self):
        empty = {
            "years": {},
            "weekdays": {},
            "markets": 0,
            "passed": 0,
            "only_passes": False,
        }
        c, _ = self.create("No day yet")
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{c['id']}")[2]["spread"], empty
        )
        c, r, d = self.day("near")
        one = lambda: self.req("GET", f"/api/v1/courses/{c['id']}")[2]["spread"]  # noqa: E731
        self.assertEqual(one(), empty, "a day still open names nothing")
        self.to(1380 - 1, "m1")
        self.assertEqual(
            one(), empty, "a day at its last minute and not ended names nothing"
        )
        self.post("/known", {}, "k1")
        self.assertEqual(one(), empty, "a day set aside is counted nowhere")

    def test_a_day_with_a_trade_is_not_only_passes(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.35, base - 0.6, base + 0.25, 420)
        got = self.to(720, "m2")
        self.submit(self.pid(got), "s1")
        self.to(1380 - 1, "m3")
        self.post("/end", {}, "e1")
        sp = self.req("GET", f"/api/v1/courses/{c['id']}")[2]["spread"]
        self.assertEqual((sp["passed"], sp["only_passes"]), (0, False))


class TheTalks(DayBase):
    """Claude is played by a small script that keeps every prompt it is given (test_simulator_talk.FAKE)."""

    def setUp(self):
        super().setUp()
        import os

        import claude_runner
        import simulator_blind as B
        import test_simulator_talk as TT

        self.TT, self.runner = TT, claude_runner
        # the prompt's candles built from the history's own minutes, never the store
        self.real_fetch = B.fetch
        B.fetch = self.candles
        self.fake_dir = os.path.join(C.shared.JOURNAL_DIR, "fake-claude")
        os.makedirs(self.fake_dir, exist_ok=True)
        for f in os.listdir(self.fake_dir):
            os.remove(os.path.join(self.fake_dir, f))
        self.use(TT.FAKE)

    def tearDown(self):
        import simulator_blind as B

        B.fetch = self.real_fetch
        self.runner.CLAUDE_CMD = "claude"
        super().tearDown()

    use = __import__("test_simulator_talk").TalkBase.use
    prompts = __import__("test_simulator_talk").TalkBase.prompts

    def candles(self, coin, tf, frm, to):
        import simulator_blind as B

        span, out = B.TF_MS[tf], {}
        for t, o, h, lo, c, v in self.minutes(coin, frm - frm % span, to):
            k = t - t % span
            if k not in out:
                out[k] = [k, o, h, lo, c, v]
            else:
                x = out[k]
                x[2], x[3], x[4] = max(x[2], h), min(x[3], lo), c
        return [out[k] for k in sorted(out)]

    def say(self, key, words, pid=None, **more):
        body = {"words": words, **more}
        if pid:
            body["id"] = pid
        return self.post("/talk", body, key)

    def two_trades(self):
        """A plan cancelled and submitted with his words, then a second plan placed later the same day."""
        c, r, d = self.day("taken")
        self.base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan(
            "p1", "long", self.base - 0.45, self.base - 0.8, self.base + 0.9, 420
        )
        first = self.pid(got)
        self.assertEqual(
            self.say("t1", "The 4h is up and I want the Asia low taken first.", first)[
                0
            ],
            201,
        )
        self.to(430, "m2")
        self.cancel(first, "The 15m closed under my level.", 430, "x1")
        self.submit(first, "s1")
        st, _, got = self.plan(
            "p2", "long", self.base - 0.35, self.base - 0.6, self.base + 0.25, 430
        )
        self.assertEqual(st, 201, got)
        return first, self.pid(got)

    def test_the_talk_of_a_trade_sees_the_chart_to_its_order_and_never_its_result(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")  # 08:00 Berlin
        st, _, got = self.plan("p1", "long", base - 0.35, base - 0.6, base + 0.25, 420)
        pid = self.pid(got)
        got = self.to(720, "m2")  # 13:00: it filled and reached its target
        self.assertEqual(got["positions"][0]["result"]["exit"], "target")
        st, _, got = self.say("t1", "I wanted the low of the night taken first.", pid)
        self.assertEqual(st, 201, got)
        p = self.prompts()[0]
        self.assertNotIn("reached its target", p)
        self.assertNotIn(
            "filled", p.split("HIS POSITION", 1)[1].split("THE TOOLS", 1)[0]
        )
        fifteen = p.split("15 MINUTE CANDLES", 1)[1].split(chr(10) * 2, 1)[0]
        self.assertIn("07:45", fifteen, "the last candle closed by the order")
        for later in ("08:15", "09:00", "12:45"):
            self.assertNotIn(later, fifteen, "never a candle after the order")
        self.assertIn("A plan: it waits for the price to come to its entry.", p)
        self.assertIn("two halves", p)
        for word in ("USD", "$", "fee", "money"):
            self.assertNotIn(word, p)

    def test_a_later_talk_knows_the_days_earlier_trades_and_does_not_ask_again(self):
        first, second = self.two_trades()
        st, _, got = self.say("t2", "Same idea, one step lower.", second)
        self.assertEqual(st, 201, got)
        p = self.prompts()[-1]
        part = p.split("THE DAY'S EARLIER TRADES", 1)[1].split("THE TOOLS", 1)[0]
        self.assertIn("Trade 1", part)
        self.assertIn(
            "He said: The 4h is up and I want the Asia low taken first.", part
        )
        self.assertIn(
            "He cancelled it before the fill: The 15m closed under my level.", part
        )
        self.assertIn("Never ask for it again", part)
        self.assertIn("the system cannot check", part)
        # the first trade's own talk had no earlier trade to know
        self.assertNotIn("THE DAY'S EARLIER TRADES", self.prompts()[0])
        # each trade has its own talk
        self.assertEqual([len(x["lesson"]["said"]) for x in got["positions"]], [2, 2])

    def test_words_about_an_earlier_trade_are_kept_with_it_as_review(self):
        first, second = self.two_trades()
        st, _, got = self.say(
            "t2", "The first one was too early, I see it now.", second, about=first
        )
        self.assertEqual(st, 201, got)
        one, two = got["positions"]
        self.assertEqual(
            [(x["words"], x["from"]) for x in one["review"]],
            [("The first one was too early, I see it now.", second)],
        )
        self.assertEqual(len(one["lesson"]["said"]), 2, "its own talk is as it was")
        self.assertEqual(two["review"], [])
        st, _, got = self.say("t3", "About itself.", second, about=second)
        self.assertEqual((st, self.kind(got)), (422, "invalid"))
        st, _, got = self.say("t4", "About a later one.", first, about=second)
        self.assertEqual((st, self.kind(got)), (422, "invalid"))

    def test_two_plans_placed_at_one_moment_each_keep_their_own_talk(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.9, 420)
        first = self.pid(got)
        self.cancel(first, "Too early.", 420, "x1")
        self.submit(first, "s1")
        st, _, got = self.plan("p2", "long", base - 0.35, base - 0.6, base + 0.25, 420)
        second = self.pid(got)
        self.assertEqual(self.say("t1", "About the first.", first)[0], 201)
        st, _, got = self.say("t2", "About the second.", second)
        self.assertEqual(
            [x["lesson"]["said"][0]["words"] for x in got["positions"]],
            ["About the first.", "About the second."],
        )
        st, _, got = self.post("/talk", {"start": True, "id": first}, "st1")
        self.assertEqual(st, 200, "a talk he already spoke in is not opened again")

    def test_a_talk_claude_could_not_answer_does_not_hold_him(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.9, 420)
        first = self.pid(got)
        self.use(self.TT.BROKEN)
        st, _, got = self.say("t1", "I wanted the low taken first.", first)
        self.assertEqual((st, self.kind(got)), (502, "claude-unavailable"))
        self.to(430, "m2")
        self.assertEqual(self.cancel(first, "The level broke.", 430, "x1")[0], 200)
        st, _, got = self.submit(first, "s1")
        self.assertEqual(st, 200, got)
        self.assertEqual(
            [x["by"] for x in got["positions"][0]["lesson"]["said"]],
            ["him"],
            "his words are kept",
        )
        st, _, got = self.plan("p2", "long", base - 0.35, base - 0.6, base + 0.25, 430)
        self.assertEqual(st, 201, "the next trade opens")

    def test_the_talk_of_a_passed_day_asks_for_the_nearest_miss_and_knows_what_he_opened(
        self,
    ):
        c, r, d = self.day("near")
        self.post("/looks", {"tf": "4h", "at": self.at(-60)}, "l1")
        self.post("/looks", {"tf": "15m", "at": self.at(-60)}, "l2")
        self.to(900, "m1")
        self.post(
            "/notes",
            {"words": "A long at the turn before the Asia low.", "at": self.at(900)},
            "n1",
        )
        self.post("/end", {"why": "It never took the Asia low."}, "e1")
        st, _, got = self.say("t1", "I was waiting for the low to go.")
        self.assertEqual(st, 201, got)
        p = self.prompts()[0]
        self.assertIn("He passed this day. His reason: It never took the Asia low.", p)
        self.assertIn("nearest miss", p)
        self.assertIn("Seen in hindsight, not counted", p)
        self.assertIn("WHAT HE OPENED, IN ORDER", p)
        self.assertIn("4h, 15m", p)

    def test_a_later_talk_is_given_only_what_he_said_before_its_trade_was_placed(self):
        first, second = self.two_trades()
        # said about the first trade after the second was placed: in its own talk, and as review from the second's talk
        self.say(
            "late1", "Looking back, the first was the better entry of the two.", first
        )
        self.say("late2", "The first one was too early.", second, about=first)
        self.say("t9", "Same idea, one step lower.", second)
        part = (
            self.prompts()[-1]
            .split("THE DAY'S EARLIER TRADES", 1)[1]
            .split("THE TOOLS", 1)[0]
        )
        self.assertIn(
            "He said: The 4h is up and I want the Asia low taken first.", part
        )
        self.assertNotIn("the better entry of the two", part)
        self.assertNotIn(
            "He said later",
            part,
            "a review said after this trade's order is not shown to it",
        )

    def test_a_review_is_shown_to_a_third_trade_as_said_later_and_never_in_the_first_trades_own_talk(
        self,
    ):
        first, second = self.two_trades()
        self.say("r1", "The first one was too early.", second, about=first)
        got = self.to(720, "m3")  # the second fills and reaches its target
        self.assertEqual(got["positions"][1]["result"]["exit"], "target")
        self.submit(second, "s2")
        st, _, got = self.plan(
            "p3", "long", self.base - 2.0, self.base - 2.5, self.base + 1.0, 720
        )
        third = self.pid(got)
        self.say("t3", "Waiting for a deeper level now.", third)
        part = (
            self.prompts()[-1]
            .split("THE DAY'S EARLIER TRADES", 1)[1]
            .split("THE TOOLS", 1)[0]
        )
        self.assertIn("  He said later: The first one was too early.", part)
        self.assertRegex(
            part,
            r"Trade 2, .*It reached its target, \+\d+\.\d\d R\.",
            "an earlier trade's result, which he has seen",
        )
        self.say("back", "And why did I cancel it?", first)
        own = self.prompts()[-1]
        self.assertNotIn("He said later", own)
        self.assertIn("He cancelled this plan before it filled", own)
        self.assertNotIn(
            "reached its target",
            own.split("THE TOOLS", 1)[0],
            "nothing of a later trade",
        )

    def test_the_talk_of_a_changed_plan_reads_to_the_change_and_what_he_opened_after_is_left_out(
        self,
    ):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.post("/looks", {"tf": "4h", "at": self.at(-60)}, "l1")
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.9, 420)
        pid = self.pid(got)
        self.to(435, "m2")  # 08:15
        body = {
            "entry": self.price(base - 0.4),
            "stop": self.price(base - 0.8),
            "target": self.price(base + 0.9),
            "at": self.at(435),
        }
        self.assertEqual(
            self.req("PUT", self.url(f"/positions/{pid}"), body, key="c1")[0], 200
        )
        self.to(440, "m3")
        self.post("/looks", {"tf": "1m", "at": self.at(440)}, "l2")
        self.say("t1", "I moved it up a little.", pid)
        p = self.prompts()[0]
        fifteen = p.split("15 MINUTE CANDLES", 1)[1].split(chr(10) * 2, 1)[0]
        self.assertIn(
            "08:00",
            fifteen,
            "the candle closed by the change, the plan's order moment now",
        )
        self.assertNotIn("08:15", fifteen)
        opened = p.split("WHAT HE OPENED, IN ORDER", 1)[1].split(chr(10) * 2, 1)[0]
        self.assertIn("4h", opened)
        self.assertNotIn("1m", opened, "opened after the order: not this trade's")

    def test_a_talk_stopped_mid_answer_keeps_his_words_and_a_second_start_waits(self):
        from http_utils import HttpError

        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.9, 420)
        pid = self.pid(got)
        real = self.runner.ask_claude

        def stopped(prompt):
            raise HttpError(409, "stopped", "Stopped.")

        self.runner.ask_claude = stopped
        try:
            st, _, got = self.say("t1", "I wanted the low taken first.", pid)
        finally:
            self.runner.ask_claude = real
        self.assertEqual((st, self.kind(got)), (409, "stopped"))
        said = self.req("GET", self.url())[2]["positions"][0]["lesson"]["said"]
        self.assertEqual([x["by"] for x in said], ["him"])
        # a start while Claude is opening the same talk waits for it
        C._write(
            c["id"],
            "cancel-by-hand",
            "round.cancelled",
            {
                "round": r["id"],
                "at": self.true_round()["positions"][0]["at"],
                "id": pid,
                "from": self.true_round()["moment"],
                "why": "x",
            },
        )
        self.submit(pid, "s1")
        st, _, got = self.plan("p2", "long", base - 0.4, base - 0.8, base + 0.9, 420)
        second = self.pid(got)
        key = f"{C.SERVER_KEY}lesson-start|{r['id']}|{second}"
        C._STARTING.add(key)
        try:
            st, _, got = self.post("/talk", {"start": True, "id": second}, "st1")
        finally:
            C._STARTING.discard(key)
        self.assertEqual((st, self.kind(got)), (409, "talk-busy"))

    def test_nothing_is_said_on_a_day_set_aside(self):
        c, r, d = self.day("taken")
        self.post("/known", {}, "k1")
        st, _, got = self.say("t1", "I know this one.")
        self.assertEqual((st, self.kind(got)), (409, "day-over"))

    def test_a_talk_of_no_such_trade_is_refused(self):
        c, r, d = self.day("taken")
        st, _, got = self.say("t1", "Hello.", "p999")
        self.assertEqual((st, self.kind(got)), (404, "position-not-found"))


class TheFoldAndTheRefusals(DayBase):
    """What the API refuses the fold passes over, and a log of before still reads."""

    def old(self, type_, data):
        import os

        path = os.path.join(C.ROOT, self.c["id"], "events.jsonl")
        return TP.EdgeCases.old_event(
            self, path, type_, {"round": self.r["id"], **data}
        )

    def test_events_the_api_would_refuse_are_passed_over_by_the_fold(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.35, base - 0.6, base + 0.25, 420)
        pid, at = self.pid(got), self.true_round()["positions"][0]["at"]
        # each written by hand in a state the API refuses
        self.old("round.submitted", {"at": at, "id": pid})  # no outcome yet
        self.old("round.ended", {"why": None})  # a plan still waits
        self.old("round.known", {})  # the day has a trade
        self.old(
            "round.cancelled", {"at": at, "id": pid, "from": at - TP.M, "why": "x"}
        )  # another moment
        self.old(
            "round.cancelled", {"at": at, "id": pid, "from": at, "why": "  "}
        )  # no reason
        self.old("round.noted", {"at": at - TP.M, "words": "x"})  # another moment
        self.old("round.looked", {"at": at, "tf": "2h"})  # no such timeframe
        day = self.true_round()
        pos = day["positions"][0]
        self.assertEqual(
            (day.get("status"), pos.get("closed"), pos.get("submitted")),
            (None, None, None),
        )
        self.assertEqual((day.get("notes"), day.get("looked")), (None, None))
        got = self.to(450, "m2")
        self.assertIsNotNone(got["positions"][0]["fill"], "and the day plays on")
        self.old(
            "round.cancelled",
            {
                "at": at,
                "id": pid,
                "from": self.true_round()["moment"],
                "why": "after the fill",
            },
        )
        self.assertIsNone(
            self.true_round()["positions"][0].get("closed"),
            "a filled trade is never cancelled",
        )

    def test_a_day_is_not_ended_by_the_fold_with_a_trade_not_submitted(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.9, 420)
        self.cancel(self.pid(got), "Too early.", 420, "x1")
        self.old("round.ended", {"why": None})
        self.assertIsNone(self.true_round().get("status"))

    def test_a_log_of_before_with_two_trades_never_submitted_still_reads(self):
        c, r, d = self.day("taken")
        start = self.true_round()["moment"]
        base = self.db.execute(
            "SELECT c FROM m1 WHERE pair='BTC' AND t=?", (start - TP.M,)
        ).fetchone()[0]
        pos = {
            "side": "long",
            "entry": base,
            "stop": base - 5.0,
            "target": base + 0.000004,
            "base": base,
            "tick": 1e-06,
            "given": [95.0, 100.000004],
        }
        self.old("round.placed", {"at": start, **pos})
        self.old("round.moved", {"to": start + 30 * TP.M})
        self.old("round.filled", {"at": start, "fill": base, "filled_at": start})
        self.old(
            "round.closed",
            {
                "at": start,
                "exit": "target",
                "R": 0.01,
                "closed_at": start + 5 * TP.M,
                "ran_to": start + 5 * TP.M,
                "mins": 5,
                "gap": False,
            },
        )
        self.old("round.placed", {"at": start + 30 * TP.M, **pos})
        ps = self.true_round()["positions"]
        self.assertEqual(
            len(ps),
            2,
            "the second trade of the log of before is kept, though the first was never submitted",
        )
        self.assertEqual(ps[0]["closed"]["exit"], "target")
        st, _, got = self.req("GET", self.url())
        self.assertEqual([p["submitted"] for p in got["positions"]], [False, False])

    def test_each_write_of_the_day_is_refused_on_a_read_only_simulation(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.9, 420)
        pid = self.pid(got)
        C._write(c["id"], "made-a-system", "course.graduated", {})
        asks = [
            (f"/positions/{pid}/cancel", {"why": "x", "at": self.at(420)}),
            (f"/positions/{pid}/submit", {}),
            ("/notes", {"words": "x", "at": self.at(420)}),
            ("/looks", {"tf": "1h", "at": self.at(420)}),
            ("/end", {"why": "x"}),
            ("/known", {}),
        ]
        n = len(C.LOG.read(c["id"])["events"])
        for i, (tail, body) in enumerate(asks):
            st, _, got = self.post(tail, body, f"ro{i}")
            self.assertEqual((st, self.kind(got)), (409, "course-not-locked"), tail)
        self.assertEqual(
            len(C.LOG.read(c["id"])["events"]), n, "and nothing was written"
        )
        day = self.true_round()
        self.assertEqual(
            (day.get("status"), day["positions"][0].get("closed")), (None, None)
        )

    def test_the_same_key_with_another_body_and_a_body_that_is_no_object_are_refused(
        self,
    ):
        c, r, d = self.day("near")
        self.to(900, "m1")
        self.assertEqual(
            self.post("/notes", {"words": "One.", "at": self.at(900)}, "n1")[0], 201
        )
        st, _, got = self.post("/notes", {"words": "Two.", "at": self.at(900)}, "n1")
        self.assertEqual((st, self.kind(got)), (422, "idempotency-key-reused"))
        st, _, got = self.req("POST", self.url("/end"), raw=b"[1]", key="e0")
        self.assertEqual((st, self.kind(got)), (400, "body-not-json"))
        st, _, got = self.post("/positions/p999/submit", {}, "s0")
        self.assertEqual((st, self.kind(got)), (404, "position-not-found"))
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/rounds/r999/positions/p1/submit",
            {},
            key="s9",
        )
        self.assertEqual((st, self.kind(got)), (404, "round-not-found"))

    def test_a_day_with_a_trade_is_not_set_aside_and_a_second_tab_cannot_end_it_twice(
        self,
    ):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.9, 420)
        st, _, got = self.post("/known", {}, "k1")
        self.assertEqual((st, self.kind(got)), (409, "day-started"))
        self.cancel(self.pid(self.req("GET", self.url())[2]), "Too early.", 420, "x1")
        self.submit(self.pid(self.req("GET", self.url())[2]), "s1")
        self.assertEqual(self.post("/end", {}, "tab-a")[0], 200)
        st, _, got = self.post("/end", {}, "tab-b")
        self.assertEqual((st, self.kind(got)), (409, "day-over"))
        st, _, got = self.post("/known", {}, "tab-c")
        self.assertEqual((st, self.kind(got)), (409, "day-over"))

    def test_no_drawing_is_taken_on_a_day_he_ended(self):
        c, r, d = self.day("near")
        self.to(900, "m1")
        self.post("/end", {"why": "Nothing."}, "e1")
        line = {
            "id": "d1",
            "tool": "horzray",
            "style": {},
            "points": [{"t": self.at(600), "p": 100.0}],
        }
        st, _, got = self.req(
            "PUT", self.url("/drawings"), {"drawings": [line]}, key="dr1"
        )
        self.assertEqual((st, self.kind(got)), (409, "day-over"))
        self.assertFalse(self.true_round().get("drawings"))

    def test_a_deal_never_asks_for_the_clock_change_when_weekends_are_not_dealt_and_asks_once_a_date(
        self,
    ):
        import time

        import simulator_rounds as S

        c, r, d = self.day("taken")
        real = S.whole_day
        S.whole_day = lambda date: self.fail(
            "asked on a simulation that deals weekdays only"
        )
        try:
            S.candidates(C.course(c["id"]), "any-key")
        finally:
            S.whole_day = real
        dates = [
            f"{y}-{m:02d}-{day:02d}"
            for y in range(2014, 2026)
            for m in range(1, 13)
            for day in range(1, 29)
        ]
        for x in dates:
            S.whole_day(x)
        t0 = time.perf_counter()
        for _ in range(
            73
        ):  # every market's days, as a deal on the whole list asks them
            for x in dates:
                S.whole_day(x)
        ms = (time.perf_counter() - t0) * 1000
        self.assertLess(ms, 400, f"{73 * len(dates)} days asked again in {ms:.0f} ms")


class TheClockChange(DayBase):
    def test_the_two_sundays_the_clock_changes_have_23_and_25_hours_and_are_never_dealt(
        self,
    ):
        import simulator_rounds as S

        self.assertEqual(
            [
                S.whole_day(d)
                for d in (
                    "2024-03-30",
                    "2024-03-31",
                    "2024-04-01",
                    "2024-10-27",
                    "2024-10-28",
                )
            ],
            [True, False, True, False, True],
        )
        a, b = S.day_bounds("2024-03-31", 0)
        self.assertEqual((b + TP.M - a) / TP.H, 23)
        a, b = S.day_bounds("2024-10-27", 0)
        self.assertEqual((b + TP.M - a) / TP.H, 25)
        # the Monday after starts at its own midnight: 22:00 UTC the evening before, in summer time
        a, _ = S.day_bounds("2024-04-01", 0)
        self.assertEqual(a % TP.DAY, 22 * TP.H)
        # a simulation that deals weekends, with that Sunday the only readable day: nothing to deal
        S.TODAY = lambda: "2026-01-01"
        self.days("BTC", ["2024-03-31"])
        c = self.made("Weekends too", days={"weekends": True})
        st, _, got = self.deal(c["id"], "d1")
        self.assertEqual((st, self.kind(got)), (409, "no-day-left"))
        self.days("BTC", ["2024-03-31", "2024-03-30"])
        st, _, got = self.deal(c["id"], "d2")
        self.assertEqual(st, 201, got)
        self.assertEqual(
            self.dealt(c["id"]),
            ("BTC", "2024-03-30"),
            "the Saturday before, never the Sunday",
        )


class Stress(DayBase):
    def test_a_day_with_twenty_trades_stays_fast_and_keeps_each_one(self):
        import time

        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        for i in range(20):
            minute = 300 + i  # the quiet hour before London: the price sits at the base
            self.to(minute, f"m{i}")
            st, _, got = self.plan(
                f"p{i}", "long", base - 1.0 - i * 0.01, base - 2.0, base + 1.0, minute
            )
            self.assertEqual(st, 201, got)
            pid = self.pid(got)
            self.assertEqual(
                self.cancel(pid, f"Not this one, number {i + 1}.", minute, f"x{i}")[0],
                200,
            )
            self.assertEqual(self.submit(pid, f"s{i}")[0], 200)
        t0 = time.perf_counter()
        st, _, got = self.req("GET", self.url())
        ms = (time.perf_counter() - t0) * 1000
        self.assertEqual(len(got["positions"]), 20)
        self.assertEqual(len({p["id"] for p in got["positions"]}), 20)
        self.assertEqual(
            [p["result"]["why"] for p in got["positions"]][-1],
            "Not this one, number 20.",
        )
        self.assertLess(ms, 300, f"a day of 20 trades read in {ms:.0f} ms")
        self.to(1380 - 1, "end")
        st, _, got = self.post("/end", {}, "e1")
        self.assertEqual((st, got["status"]), (200, "done"))

    def test_five_hundred_days_in_one_simulation(self):
        import time

        import simulator_blind as B
        import simulator_rounds as S
        import test_simulator_positions as TPos

        B.minutes = TPos.DayBase.flat(
            1.0
        )  # every day flat: only the count matters here
        S.TODAY = lambda: "2026-06-01"
        dates, t = [], TP.TR.utc(2022, 1, 3, 0)
        while len(dates) < 500:
            day = time.gmtime(t / 1000)
            if day.tm_wday < 5:
                dates.append(time.strftime("%Y-%m-%d", day))
            t += 86400000
        self.days("BTC", dates)
        c, _ = self.create("Five hundred")
        for i in range(500):
            st, _, r = self.deal(c["id"], f"d{i}")
            self.assertEqual(st, 201, r)
            st, _, got = self.req(
                "POST",
                f"/api/v1/courses/{c['id']}/rounds/{r['id']}/end",
                {"why": "Nothing."},
                key=f"e{i}",
            )
            self.assertEqual(st, 200, got)
        st, _, got = self.deal(c["id"], "one-more")
        self.assertEqual(
            (st, self.kind(got)), (409, "no-day-left"), "each day is dealt once"
        )
        C._FOLD.clear()
        t0 = time.perf_counter()
        st, _, one = self.req("GET", f"/api/v1/courses/{c['id']}")
        cold = (time.perf_counter() - t0) * 1000
        t0 = time.perf_counter()
        self.deal(c["id"], "again")
        deal = (time.perf_counter() - t0) * 1000
        self.assertEqual((one["rounds"], one["spread"]["passed"]), (500, 500))
        self.assertEqual(sum(one["spread"]["years"].values()), 500)
        self.assertLess(
            cold, 400, f"a simulation of 500 days read cold in {cold:.0f} ms"
        )
        self.assertLess(deal, 500, f"a deal on it in {deal:.0f} ms")


if __name__ == "__main__":
    unittest.main()
