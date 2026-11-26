"""The leak test of PLAN.md Chapter 1, point 1: during a blind window, no request returns anything from after the cursor.

It is a test by change, not by reading: every answer is taken once, then every minute of the history after the day's
moment is replaced by wild prices, and every answer is taken again. An answer that changed read something after the
cursor. It covers every GET route a blind day answers, every timeframe of the chart, and what the talk sends Claude. The routes
of a locked setup (its check, variants and state) read the history before the exam by design and are not blind.
Run with: npm run test:server"""

import json
import os
import re
import shutil
import sqlite3
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_day as TD

import simulator_blind as B
import simulator_courses as C


class Leak(TD.DayBase):
    candles = (
        TD.TheTalks.candles
    )  # the candles of the made up history, built from its minutes below

    def setUp(self):
        super().setUp()
        self.real_fetch, B.fetch = B.fetch, self.candles
        self.cut = None  # when set, every minute after it is replaced: the future changes, the past does not

    def tearDown(self):
        B.fetch = self.real_fetch
        super().tearDown()

    def minutes(self, coin, frm, to):
        rows = super().minutes(coin, frm, to)
        if self.cut is None:
            return rows
        return [
            r if r[0] + B.M <= self.cut else [r[0], 1e6, 2e6, 1.0, 5e5, 9e9]
            for r in rows
        ]

    def answers(self):
        """Every GET of the simulation and of its day, each timeframe's candles, and the talk's prompt to Claude."""
        cid, rid = self.c["id"], self.r["id"]
        base = f"/api/v1/courses/{cid}"
        paths = [
            base,
            f"{base}/rounds",
            f"{base}/rounds/{rid}",
            f"{base}/how",
            f"{base}/account",
            f"{base}/ideas",  # his ideas: their examples and counts are of Study days, never of this one
            "/api/v1/courses",
        ]
        # the candles asked from ten days before the moment to two days after it: the server must stop at the moment
        shown = self.req("GET", f"{base}/rounds/{rid}")[2]["moment"]
        frm, to = shown - 10 * B.DAY, shown + 2 * B.DAY
        tfs = C.course(cid)["config"]["chart"]["timeframes"]
        paths += [
            f"{base}/rounds/{rid}/candles?tf={tf}&from={frm}&to={to}" for tf in tfs
        ]
        out = {}
        for p in paths:
            st, _, body = self.req("GET", p)
            self.assertEqual(st, 200, f"{p}: {body}")
            out[p] = (st, json.dumps(body, sort_keys=True, default=str))
        import simulator_talk as T

        course = C.course(cid)
        out["talk prompt"] = (
            200,
            T.prompt(course, course["rounds"][rid], None, start=True),
        )
        return out

    def test_no_answer_changes_when_the_minutes_after_the_moment_change(self):
        c, r, d = self.day("taken")
        self.to(420, "m1")  # 08:00 Berlin: the day is open, most of it still to come
        moment = self.true_round()["moment"]
        before = self.answers()
        candles = [p for p in before if "/candles?" in p]
        self.assertTrue(candles, "the candles are among the answers")
        for p in candles:
            self.assertGreater(len(json.loads(before[p][1])["candles"]), 0, p)
        self.cut = moment
        after = self.answers()
        changed = sorted(p for p in before if before[p] != after[p])
        self.assertEqual(changed, [], "these answers read past the cursor")

    def test_a_window_of_his_idea_answers_nothing_past_its_cursor(self):
        """PLAN.md Chapter 4, c4-001: a window round, dealt at its window's open inside the day, the same check."""
        c, r, d = self.day("taken")
        cid = self.c["id"]
        self.req(
            "POST",
            f"/api/v1/courses/{cid}/rounds/{r['id']}/end",
            {"why": "the test"},
            key="leak-end",
        )
        day = C.course(cid)["rounds"][r["id"]]
        # a window round on the same market and day, its cursor at 08:00 Berlin, written as the deal writes it
        opens = day["start"] + 8 * 3600000
        C._write(
            cid,
            "leak-window",
            "round.dealt",
            {
                "kind": "window",
                "coin": day["coin"],
                "date": day["date"],
                "moment": opens,
                "idea": "i1",
            },
        )
        rid = f"r{C.LOG.event_of(cid, 'leak-window')['n']}"
        self.assertEqual(
            C.course(cid)["rounds"][rid]["moment"],
            opens,
            "the cursor at the window's open",
        )
        self.r = {"id": rid}
        before = self.answers()
        self.cut = opens
        after = self.answers()
        changed = sorted(p for p in before if before[p] != after[p])
        self.assertEqual(changed, [], "these answers read past the window's cursor")

    def test_claude_s_context_in_a_window_holds_no_name_no_date_and_nothing_past_its_cursor(
        self,
    ):
        """PLAN.md Chapter 5, c5-001: what Claude is given in a blind window, the day's talk and a position's talk after a
        take at the window's cursor, names no market and no date, and reads the same when the future changes."""
        import datetime

        import simulator_talk as T

        c, r, d = self.day("taken")
        cid = self.c["id"]
        self.req(
            "POST",
            f"/api/v1/courses/{cid}/rounds/{r['id']}/end",
            {"why": "the test"},
            key="ctx-end",
        )
        day = C.course(cid)["rounds"][r["id"]]
        opens = day["start"] + 8 * 3600000
        C._write(
            cid,
            "ctx-window",
            "round.dealt",
            {
                "kind": "window",
                "coin": day["coin"],
                "date": day["date"],
                "moment": opens,
                "idea": "i1",
            },
        )
        rid = f"r{C.LOG.event_of(cid, 'ctx-window')['n']}"
        shown = self.req("GET", f"/api/v1/courses/{cid}/rounds/{rid}")[2]["moment"]
        now = self.minutes(day["coin"], opens - 5 * B.M, opens - B.M)[-1][4]
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{cid}/rounds/{rid}/positions",
            {
                "side": "long",
                "stop": self.price(now * 0.99),
                "target": self.price(now * 1.02),
                "at": shown,
                "grade": "A",
            },
            key="ctx-take",
        )
        self.assertEqual(st, 201, got)

        def prompts():
            course = C.course(cid)
            rd = course["rounds"][rid]
            return {
                "the day's talk": T.prompt(course, rd, None, start=True),
                "the position's talk": T.prompt(
                    course, rd, rd["positions"][0], start=True
                ),
            }

        before = prompts()
        when = datetime.date.fromisoformat(day["date"])
        hidden = [
            day["coin"],
            day["date"],
            str(when.year),
            when.strftime("%B"),
            when.strftime("%b "),
        ]
        for name, text in before.items():
            for word in hidden:
                self.assertNotRegex(
                    text,
                    rf"(?i)(?<![A-Za-z0-9]){re.escape(word.strip())}(?![A-Za-z0-9])",
                    f"{name} names {word!r}",
                )
        self.cut = opens
        self.assertEqual(
            prompts(), before, "Claude's context reads past the window's cursor"
        )

    def test_the_test_catches_a_leak(self):
        """Proof that the test can fail: a cut one hour before the moment changes what the day has already shown."""
        c, r, d = self.day("taken")
        self.to(420, "m1")
        before = self.answers()
        self.cut = self.true_round()["moment"] - 60 * B.M
        after = self.answers()
        self.assertTrue(any(before[p] != after[p] for p in before))


import test_simulator_check as TK  # noqa: E402 - the locked setup and the sealed day


class LeakOfAFullDay(TK.CheckBase):
    """The same blind day built twice: once on the true history, once with every minute after the cursor already wild
    before the day is dealt. The day holds what a played day holds: a locked setup (so the deal writes a seal), a market
    position (one at a time), drawings and talk. Any answer that differs read the future, at the deal or
    later."""

    def setUp(self):
        super().setUp()
        self.cut = None

    def minutes(self, coin, frm, to):
        rows = super().minutes(coin, frm, to)
        if self.cut is None:
            return rows
        return [
            r if r[0] + B.M <= self.cut else [r[0], 1e6, 2e6, 1.0, 5e5, 9e9]
            for r in rows
        ]

    def played_day(self):
        """A locked setup, then a new blind day dealt and played to 08:00: every answer of it, and the true moment."""
        sid, _ = self.locked()
        self.deal_day("taken", "deal2")
        moved = self.to(420, "lk-m")
        st, _, got = self.plan(
            "lk-p1", "long", None, self.base - 0.1, self.base + 0.15, 420
        )
        self.assertEqual(st, 201, got)
        placed, pos = got, got["positions"][-1]["id"]
        # the day moves on an hour, so the position fills, and closes when its stop or target is reached: its fill, its
        # time and its result are among the answers compared
        moved = self.to(480, "lk-m2")
        self.assertIn(
            "fill", moved["positions"][-1], "the position filled before the cursor"
        )
        self.assertIsNotNone(
            moved["positions"][-1].get("result"), "and closed before it, with its R"
        )
        self.assertEqual(
            self.req(
                "PUT",
                self.url("/drawings"),
                {
                    "drawings": [
                        {
                            "id": "d1",
                            "tool": "horzray",
                            "points": [{"t": self.at(400), "p": 100.0}],
                        }
                    ]
                },
                key="lk-d",
            )[0],
            200,
        )
        self.assertIn(
            self.req(
                "POST",
                self.url("/talk"),
                {"id": pos, "words": "London took the Asia low."},
                key="lk-t",
            )[0],
            (200, 201),
        )
        cid, rid = self.c["id"], self.r["id"]
        base = f"/api/v1/courses/{cid}"
        shown = self.req("GET", f"{base}/rounds/{rid}")[2]["moment"]
        paths = [
            base,
            f"{base}/rounds",
            f"{base}/rounds/{rid}",
            f"{base}/how",
            f"{base}/account",
            "/api/v1/courses",
            "/api/v1/systems",
        ] + [
            f"{base}/rounds/{rid}/candles?tf={tf}&from={shown - 10 * B.DAY}&to={shown + 2 * B.DAY}"
            for tf in C.course(cid)["config"]["chart"]["timeframes"]
        ]
        out = {
            "the move's answer": self.without_clock(moved, cid),
            "the position's answer": self.without_clock(placed, cid),
        }
        for p in paths:
            st, _, body = self.req("GET", p)
            self.assertIn(st, (200, 404), f"{p}: {body}")
            out[p.replace(cid, "<course>")] = (st, self.without_clock(body, cid))
        import simulator_talk as T

        course = C.course(cid)
        r = course["rounds"][rid]
        out["talk of the day"] = self.without_clock(
            T.prompt(course, r, None, start=True), cid
        )
        position = next(x for x in r["positions"] if x["id"] == pos)
        out["talk of the position"] = self.without_clock(
            T.prompt(course, r, position), cid
        )
        return out, self.true_round()["moment"]

    @staticmethod
    def without_clock(body, cid):
        """The answer with what differs between two builds by nature taken out: the course's id (made fresh each time)
        and the wall clock's times (when each event was written). Times of the market stay: they are numbers."""
        wall = re.compile(
            r"20\d\d-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?([+-]\d\d:\d\d|Z)?"
        )
        text = (
            json.dumps(body, sort_keys=True, default=str)
            if not isinstance(body, str)
            else body
        )
        text = re.sub(r'"created_ms": \d+', '"created_ms": "<clock>"', text)
        return wall.sub("<clock>", text.replace(cid, "<course>"))

    def test_a_day_built_on_a_wild_future_answers_the_same_as_on_the_true_one(self):
        clean, moment = self.played_day()
        self.tearDown()
        self.setUp()
        # the future is wild before the setup is locked and before the day is dealt: in this process (minutes) and in
        # a copy of the made up history that the reader's own process opens (NEXUS_KRAKEN_DB)
        self.cut = moment
        copy = os.path.join(self.dir, "wild-history.sqlite")
        shutil.copyfile(self.known["file"], copy)
        db = sqlite3.connect(copy)
        db.execute(
            "UPDATE m1 SET o=1e6, h=2e6, l=1.0, c=5e5, v=9e9 WHERE t + ? > ?",
            (B.M, moment),
        )
        # the candles of every timeframe the reader loads (history-candles.js, the agg table): each not closed by the
        # cursor turns wild too
        for tf in {r[0] for r in db.execute("SELECT DISTINCT tf FROM agg")}:
            db.execute(
                "UPDATE agg SET o=1e6, h=2e6, l=1.0, c=5e5, v=9e9 WHERE tf=? AND t + ? > ?",
                (tf, B.TF_MS[tf], moment),
            )
        db.commit()
        db.close()
        os.environ["NEXUS_KRAKEN_DB"] = copy
        wild, moment2 = self.played_day()
        self.assertEqual(moment, moment2)
        changed = sorted(k for k in clean if clean[k] != wild.get(k))
        self.assertEqual(changed, [], "these answers read past the cursor")


if __name__ == "__main__":
    unittest.main()
