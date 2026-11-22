"""What the Simulator knows of his reading (server/simulator_knowledge.py, docs/simulator-levels-proposal.md, level 1).

His drawings are read from the chart's facts at the moment he first saved them and proposed to him. A yes confirms the
reading, an other keeps his words as a concept of his own. The map counts facets, coverage, gaps and guesses made before a
session and scored after it. The next day is the one that holds the most open gaps. The facts are replaced here, on the
module that owns them (simulator_facts). Run with: npm run test:server"""

import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_positions as TP
import test_simulator_talk as TT

import simulator_courses as C
import simulator_facts as F
import simulator_knowledge as K
import simulator_rounds as S

M, H = 60000, 3600000


def frame(
    last=(),
    brk=None,
    fvg=None,
    above=None,
    ema=(0.5, 0.4),
    bias="up",
    vol=1.0,
):
    """One timeframe of the facts, in market prices (the test's minutes close at 1.0, so 100 on the chart is 1.0)."""
    return {
        "swing": {"bias": bias, "last": [{"label": "HH", "price": p} for p in last]},
        "internal": {
            "state": "up",
            "lastBreak": {"kind": "CHoCH", "dir": "up", "level": brk} if brk else None,
        },
        "ema": {"state": "up", "fast": ema[0], "slow": ema[1]},
        "fvg": {
            "inside": None,
            "above": {"dir": "bearish", "lo": fvg[0], "hi": fvg[1]} if fvg else None,
            "below": None,
        },
        "liquidity": {
            "above": {"price": above, "side": "high"} if above else None,
            "below": None,
            "swept": [],
        },
        "volume": {"lastVsAverage": vol, "legs": None},
    }


def facts(htf="down"):
    """Every tool on the 15m, the 4H swing as given."""
    return {
        "15m": frame(
            last=(1.010,), brk=1.020, fvg=(1.030, 1.035), above=1.040, ema=(0.97, 0.96)
        ),
        "4h": frame(bias={"range": "mixed"}.get(htf, htf)),
    }


def ray(i, p, at, tf="15m", tool="horzray", more=()):
    """A ray at p. A mark inside the facts' gap (103 to 103.5 on the chart) is drawn as a box over the gap: a ray is never
    read as a gap (the playthrough, B4)."""
    if tool == "horzray" and 103.0 < p < 103.5 and not more:
        tool, p, more = "rect", 103.0, (103.5,)
    return {
        "id": i,
        "tool": tool,
        "points": [{"t": at, "p": p}, *({"t": at, "p": q} for q in more)],
        "style": {},
        "tf": tf,
        "at": at,
    }


class KnowledgeBase(TP.DayBase):
    """The helpers: facts by moment, a day moved, drawings saved and answered. No test of its own."""

    def setUp(self):
        super().setUp()
        self.htf = lambda at: "down"
        self.calls = []

        def fake(coin, at, price=None):
            self.calls.append((coin, at))
            if self.facts_fail:
                raise F.FactsFailed("down")
            return facts(self.htf(at))

        self.facts_fail = False
        F.facts_at = fake  # tearDown of CoursesBase puts the one of the module back

    def full(self, c):
        return C.course(c["id"])

    def win(self, c, r):
        """{key: (start, end)} of the round's sessions."""
        full = self.full(c)
        rr = full["rounds"][r["id"]]
        return {k: (s, e) for k, s, e in K.windows(full, rr["date"])}

    def draw(self, c, r, drawings, key):
        st, _, body = self.req(
            "PUT",
            f"/api/v1/courses/{c['id']}/rounds/{r['id']}/drawings",
            {"drawings": drawings},
            key=key,
        )
        self.assertEqual(st, 200, body)
        return body

    def answer(self, c, r, key, **body):
        return self.req(
            "POST", f"/api/v1/courses/{c['id']}/rounds/{r['id']}/answers", body, key=key
        )

    def round(self, c, r):
        return self.req("GET", f"/api/v1/courses/{c['id']}/rounds/{r['id']}")[2]

    def known(self, c):
        st, _, body = self.req("GET", f"/api/v1/courses/{c['id']}/knowledge")
        self.assertEqual(st, 200, body)
        return body

    def item(self, c, key):
        return next(x for x in self.known(c)["items"] if x["key"] == key)

    def to(self, c, r, at, key):
        st, _, body = self.move(c, r, at, key)
        self.assertEqual(st, 200, body)
        return body


class Detection(KnowledgeBase):
    def test_each_drawing_is_read_as_the_tool_it_marks(self):
        c = self.course()
        r = self.deal_one(c)
        london = self.win(c, r)["london"][0]
        at = london + H
        self.to(c, r, at, "m1")
        body = self.draw(
            c,
            r,
            [
                ray("s", 101.0, at),  # a swing high
                ray("b", 102.0, at),  # the last break
                ray("g", 103.6, at, tool="rect", more=(103.5,)),  # an FVG's edge
                ray("l", 104.0, at),  # a liquidity level
                ray(
                    "x", 100.05, at
                ),  # London's high so far (the minutes' high is 1.0005)
                ray("e", 97.0, at),  # the EMA channel
                ray("o", 110.0, at),  # nothing near
                ray("f", 101.0, at, tool="fib", more=(104.0,)),
                ray("p", 102.0, at, tool="path", more=(103.0,)),
                ray("L", 104.0, at, tool="long", more=(101.0, 103.0)),
                ray("m", 101.0, at, tool="measure", more=(102.0,)),  # never read
                {
                    k: v for k, v in ray("n", 101.0, at).items() if k != "at"
                },  # no moment: not read
            ],
            "dr1",
        )
        got = {p["drawing"]: p["item"] for p in body["proposals"]}
        self.assertEqual(
            got,
            {
                "s": "structure",
                "b": "choch_bos",
                "g": "fvg",
                "l": "liquidity",
                "x": "sessions",
                "e": "ema",
                "o": "own_level",
                "f": "fib",
                "p": "own_line",
                "L": "position",
            },
        )
        words = {p["drawing"]: p["words"] for p in body["proposals"]}
        self.assertEqual(
            words["g"], "A 15m fair value gap in London, the 4H going down."
        )
        self.assertEqual(
            words["L"],
            "A 15m long in London, the 4H going down: entry at liquidity, stop at market structure, target at a fair value gap.",
        )
        g = next(p for p in body["proposals"] if p["drawing"] == "g")
        self.assertEqual(
            g,
            {
                "drawing": "g",
                "item": "fvg",
                "name": "Fair value gaps",
                "tf": "15m",
                "session": "london",
                "htf": "down",
                "words": words["g"],
            },
        )
        self.assertEqual(
            len(set(self.calls)), 1
        )  # one read for the moment, kept for every drawing of it

    def test_the_facets_session_timeframe_and_4h(self):
        c = self.course()
        r = self.deal_one(c)
        w = self.win(c, r)
        self.htf = lambda at: "up" if at < w["london"][0] else "range"
        early = r["moment"] + 30 * M  # 07:30, before London
        self.to(c, r, w["after_london"][0] + 10 * M, "m1")
        body = self.draw(
            c,
            r,
            [
                ray("a", 103.05, early, tf="1h"),
                ray("b", 103.05, w["london"][0] + 5 * M, tf="5m"),
                ray("c", 103.05, w["after_london"][0] + 5 * M, tf="4h"),
            ],
            "dr1",
        )
        got = {
            p["drawing"]: (p["session"], p["tf"], p["htf"]) for p in body["proposals"]
        }
        self.assertEqual(
            got,
            {
                "a": (None, "1h", "up"),
                # a 4H swing with no break yet (mixed) is no 4H: a ranging 4H is never met (the playthrough, B12)
                "b": ("london", "5m", None),
                "c": ("after_london", "4h", None),
            },
        )
        words = {p["drawing"]: p["words"] for p in body["proposals"]}
        self.assertEqual(
            words["a"], "A 1H fair value gap outside your sessions, the 4H going up."
        )
        # a course that trades NY AM only: London is not one of his sessions
        c2, _ = self.create("NY only", sessions=["ny_am"])
        self.days("BTC", ["2024-01-18"])
        r2 = self.deal_one(c2, key="d2")
        w2 = self.win(c2, r2)
        self.assertEqual(list(w2), ["ny_am"])
        at = r2["moment"] + 2 * H  # 09:00 Berlin: London's hours
        self.to(c2, r2, at, "m2")
        body = self.draw(c2, r2, [ray("a", 103.05, at)], "dr2")
        self.assertIsNone(body["proposals"][0]["session"])

    def test_tf_and_at_are_kept_and_checked(self):
        c = self.course()
        r = self.deal_one(c)
        body = self.draw(c, r, [ray("a", 103.05, r["moment"], tf="4h")], "dr1")
        self.assertEqual(
            (body["drawings"][0]["tf"], body["drawings"][0]["at"]), ("4h", r["moment"])
        )
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/drawings"
        for i, bad in enumerate(
            (
                {"tf": "2h"},
                {"tf": None},
                {"at": "now"},
                {"at": True},
                {"at": 1.5},
                {"at": -1},
            )
        ):
            st, _, b = self.req(
                "PUT", url, {"drawings": [{**ray("a", 1, 1), **bad}]}, key=f"b{i}"
            )
            self.assertEqual(st, 422, (bad, b))
        plain = {k: v for k, v in ray("a", 1, 1).items() if k not in ("tf", "at")}
        self.assertEqual(self.draw(c, r, [plain], "dr2")["drawings"], [plain])

    def test_a_facts_failure_leaves_the_drawing_unread_never_an_error(self):
        c = self.course()
        r = self.deal_one(c)
        london = self.win(c, r)["london"][0]
        self.to(c, r, london + H, "m1")
        self.facts_fail = True
        body = self.draw(c, r, [ray("g", 103.05, london + H)], "dr1")
        self.assertEqual(body["proposals"], [])
        st, _, b = self.answer(c, r, "a1", drawing="g", answer="yes")
        self.assertEqual((st, self.kind(b)), (409, "drawing-not-read"))
        self.assertEqual(
            self.item(c, "fvg")["gaps"], []
        )  # the map is read, with nothing known
        n = len(self.calls)
        self.round(c, r)
        self.assertEqual(len(self.calls), n)  # a failure is not tried again at once
        self.facts_fail = False
        K._FAILED.clear()  # the minute has passed
        self.assertEqual(
            [p["item"] for p in self.round(c, r)["proposals"]], ["fvg"]
        )  # it answers later


class Answers(KnowledgeBase):
    def day(self):
        c = self.course()
        r = self.deal_one(c)
        london = self.win(c, r)["london"][0]
        at = london + H
        self.to(c, r, at, "m1")
        self.draw(
            c,
            r,
            [ray("g", 103.05, at), ray("o", 110.0, at), ray("h", 104.0, at)],
            "dr1",
        )
        return c, r

    def test_a_yes_confirms_the_reading_once_and_a_retry_answers_the_first(self):
        c, r = self.day()
        st, _, body = self.answer(c, r, "a1", drawing="g", answer="yes")
        self.assertEqual(st, 201, body)
        self.assertNotIn("g", [p["drawing"] for p in body["proposals"]])
        ev = [
            e for e in C.LOG.read(c["id"])["events"] if e["type"] == "drawing.answered"
        ]
        self.assertEqual(len(ev), 1)
        self.assertEqual(
            {k: ev[0]["data"][k] for k in ("item", "read", "tf", "session", "htf")},
            {
                "item": "fvg",
                "read": "fvg",
                "tf": "15m",
                "session": "london",
                "htf": "down",
            },
        )
        st, h, _ = self.answer(c, r, "a1", drawing="g", answer="yes")
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        st, _, b = self.answer(c, r, "a1", drawing="h", answer="yes")
        self.assertEqual((st, self.kind(b)), (422, "idempotency-key-reused"))
        st, _, b = self.answer(c, r, "a2", drawing="g", answer="other", words="x")
        self.assertEqual((st, self.kind(b)), (409, "drawing-answered"))
        self.assertEqual(
            len(
                [
                    e
                    for e in C.LOG.read(c["id"])["events"]
                    if e["type"] == "drawing.answered"
                ]
            ),
            1,
        )
        fvg = self.item(c, "fvg")
        self.assertEqual((fvg["name"], fvg["observations"]), ("Fair value gaps", 1))

    def test_the_fold_keeps_the_first_answer_of_a_drawing(self):
        c, r = self.day()
        self.assertEqual(self.answer(c, r, "a1", drawing="g", answer="yes")[0], 201)
        ev = next(
            e for e in C.LOG.read(c["id"])["events"] if e["type"] == "drawing.answered"
        )
        # a second answer the API would refuse, written by hand
        C._write(
            c["id"], "hand", "drawing.answered", {**ev["data"], "item": "liquidity"}
        )
        kept = C.course(c["id"])["rounds"][r["id"]]["answers"]["g"]
        self.assertEqual((kept["item"], kept["n"]), ("fvg", ev["n"]))

    def test_an_other_keeps_his_words_as_a_concept_of_his_own(self):
        c, r = self.day()
        st, _, body = self.answer(
            c, r, "a1", drawing="o", answer="other", words="  Order   Block "
        )
        self.assertEqual(st, 201, body)
        got = self.item(c, "order block")
        self.assertEqual((got["name"], got["observations"]), ("Order Block", 1))
        keys = [x["key"] for x in self.known(c)["items"]]
        self.assertEqual(
            keys[: len(K.TOOLS)], list(K.TOOLS)
        )  # the tools first, his concept after
        self.assertIn("order block", keys)

    def test_a_wrong_answer_is_refused(self):
        c, r = self.day()
        for i, (bad, status) in enumerate(
            (
                ({"drawing": "g", "answer": "other"}, 422),  # other needs his words
                ({"drawing": "g", "answer": "maybe"}, 422),
                ({"drawing": "g", "answer": "yes", "words": ""}, 422),
                ({"drawing": "g", "answer": "other", "words": "x" * 501}, 422),
                ({"drawing": "g", "answer": "yes", "extra": 1}, 422),
                ({"drawing": "nope", "answer": "yes"}, 404),
            )
        ):
            st, _, b = self.answer(c, r, f"b{i}", **bad)
            self.assertEqual(st, status, (bad, b))
        st, _, b = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/rounds/{r['id']}/answers",
            {"drawing": "g", "answer": "yes"},
        )
        self.assertEqual((st, self.kind(b)), (400, "idempotency-key-missing"))


class TheMap(KnowledgeBase):
    def test_coverage_and_gaps_from_the_days_he_played(self):
        c = self.course()
        r = self.deal_one(c)
        w = self.win(c, r)
        london = w["london"][0]
        self.htf = lambda at: (
            "up" if at == london else "down"
        )  # the 4H up at London's start, down after
        before = self.known(c)
        self.assertEqual(before["items"][3]["gaps"], [])  # no day reached yet: no gap
        self.assertEqual(
            (before["level"], before["bar"], before["min_observations"]), (1, 0.8, 10)
        )
        a1 = london + 10 * M
        self.to(c, r, a1, "m1")
        self.draw(c, r, [ray("g1", 103.05, a1)], "dr1")
        self.answer(c, r, "a1", drawing="g1", answer="yes")
        fvg = self.item(c, "fvg")
        # his mark with the 4H down, and London met with the 4H up where he marked none: a gap
        self.assertEqual(
            (fvg["facets"], fvg["coverage"], fvg["gaps"]),
            (
                {"seen": 2, "covered": 0},
                0.0,
                ["Fair value gaps: never shown in London with the 4H going up."],
            ),
        )
        a2 = a1 + 10 * M
        self.to(c, r, a2, "m2")
        self.draw(c, r, [ray("g1", 103.05, a1), ray("g2", 103.1, a2)], "dr2")
        self.answer(c, r, "a2", drawing="g2", answer="yes")
        fvg = self.item(c, "fvg")
        self.assertEqual(
            (fvg["facets"], fvg["coverage"]), ({"seen": 2, "covered": 1}, 0.5)
        )
        # a tool he never used is no gap, wherever it was shown (the playthrough, B2)
        liq = self.item(c, "liquidity")
        self.assertEqual((liq["facets"]["seen"], liq["gaps"]), (0, []))
        # after London is not a session of his (he never marked anything there): never a gap
        self.to(c, r, w["after_london"][0] + M, "m3")
        self.assertEqual(
            self.item(c, "fvg")["gaps"],
            ["Fair value gaps: never shown in London with the 4H going up."],
        )
        # volume is no item: no drawing can be read as it
        self.assertNotIn("volume", [x["key"] for x in self.known(c)["items"]])

    def test_a_concept_of_his_has_facets_and_coverage_like_a_tool(self):
        """The playthrough, B1: a concept had no facets but its own marks, so its coverage was 1.0 at once."""
        c = self.course()
        r = self.deal_one(c)
        london = self.win(c, r)["london"][0]
        self.htf = lambda at: "up" if at == london else "down"
        at = london + 10 * M
        self.to(c, r, at, "m1")
        self.draw(c, r, [ray("o1", 110.0, at), ray("o2", 110.2, at)], "dr1")
        self.answer(c, r, "a1", drawing="o1", answer="other", words="Order block")
        self.answer(c, r, "a2", drawing="o2", answer="other", words="Order block")
        ob = self.item(c, "order block")
        self.assertEqual(
            (ob["facets"], ob["coverage"], ob["gaps"]),
            (
                {"seen": 2, "covered": 1},
                0.5,
                ["Order block: never shown in London with the 4H going up."],
            ),
        )


class Guesses(KnowledgeBase):
    def test_no_guess_with_fewer_than_three_sessions_like_it(self):
        """The playthrough, B10: with no history a guess was 0.5 and 0.5 counted as yes."""
        c = self.course()
        r = self.deal_one(c)
        w = self.win(c, r)
        early = w["london"][0] - 10 * M
        self.to(c, r, early, "m0")
        self.draw(c, r, [ray("g", 103.05, early)], "dr1")
        self.to(c, r, w["london"][0] + 30 * M, "m1")
        self.assertEqual(self.answer(c, r, "a1", drawing="g", answer="yes")[0], 201)
        self.to(c, r, w["ny_am"][0] + 10 * M, "m3")  # London and after London passed
        self.assertEqual(self.item(c, "fvg")["guesses"], {"n": 0, "hits": 0})
        self.assertEqual(self.round(c, r)["expect"], [])

    @staticmethod
    def inst(n_prior, marked=()):
        """Three or more London sessions passed (r1..), then the one guessed (r9, from 1000 to 1100), and his marks in the
        passed ones listed in `marked`."""
        out = [
            {
                "round": f"r{k}",
                "key": "london",
                "s": 100 * k,
                "e": 100 * k + 50,
                "g": 10 * k,
                "p": 10 * k + 5,
                "htf": "down",
                "present": None,
            }
            for k in range(1, n_prior + 1)
        ]
        out.append(
            {
                "round": "r9",
                "key": "london",
                "s": 1000,
                "e": 1100,
                "g": 100,
                "p": 105,
                "htf": "down",
                "present": None,
            }
        )
        marks = [
            {"item": "fvg", "round": f"r{k}", "at": 100 * k + 10, "n": 10 * k + 1}
            for k in marked
        ]
        return out, marks

    def test_a_drawing_saved_after_the_session_start_never_feeds_the_guess(self):
        """Read straight from the map's parts: an answer written before the day reached the session, of a drawing saved
        after its start (a page that stamped a later moment), is not what was known."""
        inst, _ = self.inst(3)
        in_session = {"item": "fvg", "round": "r9", "at": 1050, "n": 50}
        # used only by the drawing saved after the start: not known, no guess
        self.assertEqual(K._guesses([in_session], inst), (0, 0))
        # used before the start: the guess (1 of 5, no) is scored, since he marked it there
        early = {"item": "fvg", "round": "r9", "at": 950, "n": 50}
        self.assertEqual(K._guesses([early, in_session], inst), (1, 0))

    def test_a_right_guess_that_he_marks_nothing_is_never_scored(self):
        """The playthrough, B1: 33 of 34 hits were easy "he does not mark it" guesses."""
        inst, marks = self.inst(3, marked=(1, 2))
        # 2 of 3 marked: the guess says yes, he marks nothing in r9: one miss
        self.assertEqual(K._guesses(marks, inst), (1, 0))
        inst, marks = self.inst(3, marked=(1,))
        # 1 of 3: the guess says no, he marks nothing: never scored
        self.assertEqual(K._guesses(marks, inst), (0, 0))
        self.assertEqual(K._guesses(marks, inst[:2] + inst[3:]), (0, 0))  # 2 passed

    def test_the_wilson_bound(self):
        self.assertEqual(K.wilson(0, 0), 0.0)
        self.assertAlmostEqual(K.wilson(10, 10), 0.7225, places=4)
        self.assertAlmostEqual(K.wilson(5, 10), 0.2366, places=4)
        self.assertLess(K.wilson(3, 3), 0.5)  # a few lucky guesses never count as known
        self.assertGreaterEqual(K.wilson(16, 16), 0.8)

    def course_of(self, days, marks=lambda i: 2, answer="yes"):
        """A course dict (no file) that played London on `days` days, marking a fair value gap marks(i) times on day i."""
        cfg = C.first_course("x")["config"]
        cfg["windows"]["checkpoints"] = ["london"]
        c = {"config": cfg, "rounds": {}}
        n = 1
        for i in range(days):
            date = f"2024-02-{i + 1:02d}"
            (_, s, e) = K.windows(c, date)[0]
            rid = f"r{n}"
            r = {"coin": "BTC", "date": date, "moment": e, "moved": [[n + 1, s + M]]}
            r["answers"] = {
                f"d{k}": {
                    "answer": answer,
                    "item": "fvg" if answer == "yes" else "order block",
                    "words": None if answer == "yes" else "Order block",
                    "parts": None,
                    "at": s + (k + 1) * M,
                    "n": n + 2 + k,
                    "session": "london",
                    "htf": "down",
                    "tf": "15m",
                }
                for k in range(marks(i))
            }
            r["drawings"] = [
                {"id": f"d{k}", "tool": "rect", "points": [], "style": {}}
                for k in range(marks(i))
            ]
            r["moved"].append([n + 4, e])
            c["rounds"][rid] = r
            n += 5
        return c

    def test_a_map_reads_at_most_its_budget_and_the_rest_on_the_next_read(self):
        c = self.course_of(17)
        first = next(x for x in K.knowledge(c)["items"] if x["key"] == "fvg")
        self.assertEqual(len(self.calls), K.READS_PER_MAP)
        self.assertLess(first["guesses"]["n"], 14)
        again = next(x for x in K.knowledge(c)["items"] if x["key"] == "fvg")
        self.assertEqual(
            len(self.calls), 17
        )  # every session start read once, kept after
        self.assertEqual(again["guesses"], {"n": 14, "hits": 14})  # from the 4th day on

    def test_the_next_level_opens_when_every_item_used_is_known(self):
        self.assertFalse(
            K.knowledge({"config": self.course_of(0)["config"], "rounds": {}})[
                "next_open"
            ]
        )
        got = K.knowledge(self.course_of(19), reads=100)
        fvg = next(x for x in got["items"] if x["key"] == "fvg")
        self.assertEqual(fvg["guesses"], {"n": 16, "hits": 16})
        self.assertEqual(fvg["coverage"], 1.0)
        self.assertTrue(fvg["known"])
        self.assertTrue(got["next_open"])  # the tools he never used do not hold it back
        less = K.knowledge(self.course_of(14), reads=100)
        self.assertFalse(next(x for x in less["items"] if x["key"] == "fvg")["known"])
        self.assertFalse(less["next_open"])

    def test_an_item_marked_twice_then_never_is_not_known(self):
        """The playthrough, B1: "1H swing low" was known on 2 observations, its confidence made of easy misses."""
        got = K.knowledge(
            self.course_of(20, marks=lambda i: 1 if i < 2 else 0, answer="other"),
            reads=100,
        )
        ob = next(x for x in got["items"] if x["key"] == "order block")
        self.assertEqual(ob["observations"], 2)
        self.assertEqual((ob["guesses"]["hits"], ob["confidence"]), (0, 0.0))
        self.assertFalse(ob["known"])

    def test_an_item_needs_ten_observations_to_be_known(self):
        saved = K.BAR
        K.BAR = 0.5  # a bar these few guesses pass
        try:
            got = K.knowledge(self.course_of(9, marks=lambda i: 1), reads=100)
        finally:
            K.BAR = saved
        fvg = next(x for x in got["items"] if x["key"] == "fvg")
        self.assertEqual((fvg["observations"], fvg["coverage"]), (9, 1.0))
        self.assertGreaterEqual(fvg["confidence"], 0.5)
        self.assertFalse(fvg["known"])


class GapDays(KnowledgeBase):
    DATES = [
        f"2024-02-{d:02d}"
        for d in (1, 2, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 19, 20, 21, 22, 23, 26, 27)
    ]

    def setUp(self):
        super().setUp()
        self.days("BTC", ["2024-01-18", "2024-01-19", *self.DATES])

    def played(self):
        """A course that played London on one day, the 4H up at its start, and marked liquidity there with the 4H down:
        liquidity in London with the 4H up is a gap."""
        c = self.course()
        r = self.deal_one(c)
        london = self.win(c, r)["london"][0]
        self.htf = lambda at: "up" if at == london else "down"
        at = london + 5 * M
        self.to(c, r, at, "m1")
        self.draw(c, r, [ray("l", 104.0, at)], "dr1")
        self.assertEqual(self.answer(c, r, "a1", drawing="l", answer="yes")[0], 201)
        self.assertEqual(
            self.item(c, "liquidity")["gaps"],
            ["Liquidity: never shown in London with the 4H going up."],
        )
        return c

    def plain(self, c, key):
        choices, seed = S.candidates(self.full(c), key, C._seen_everywhere())
        return choices, choices[seed % len(choices)], seed

    def test_the_deal_picks_the_day_that_holds_the_most_open_gaps(self):
        """The playthrough, B2: the deal read 8 days of its sample of 20, so a day far in the sample was never weighed."""
        c = self.played()
        choices, plain, seed = self.plain(c, "next")
        sample = K.sample_of(choices, seed)
        self.assertEqual(len(sample), K.DEAL_SAMPLE)
        other = sample[-1]
        self.htf = lambda at: (
            "up" if S.readable_days.date_of(at) == other[1] else "down"
        )
        st, _, _ = self.deal(c["id"], "next")
        self.assertEqual(st, 201)
        self.assertEqual(self.dealt(c["id"]), other)

    def test_the_deal_keeps_to_its_time_when_the_facts_are_slow(self):
        c = self.played()
        fast = F.facts_at

        def slow(coin, at, price=None):
            time.sleep(0.4)
            return fast(coin, at, price)

        F.facts_at = slow
        t0 = time.monotonic()
        st, _, _ = self.deal(c["id"], "next")
        took = time.monotonic() - t0
        K.settle()
        self.assertEqual(st, 201)
        self.assertLess(took, 2.0)

    def test_with_no_gap_matched_the_plain_draw(self):
        c = self.played()
        choices, plain, _ = self.plain(c, "next")
        self.htf = lambda at: (
            "down"
        )  # no other day holds a gap of London with the 4H up
        self.assertEqual(self.deal(c["id"], "next")[0], 201)
        self.assertEqual(self.dealt(c["id"]), plain)

    def test_facts_failing_on_the_other_days_is_the_plain_draw(self):
        c = self.played()
        choices, plain, _ = self.plain(c, "next")
        self.facts_fail = True
        self.assertEqual(self.deal(c["id"], "next")[0], 201)
        self.assertEqual(self.dealt(c["id"]), plain)

    def test_nothing_known_is_the_plain_draw(self):
        c = self.course()
        choices, plain, _ = self.plain(c, "first")
        self.assertEqual(self.deal(c["id"], "first")[0], 201)
        self.assertEqual(self.dealt(c["id"]), plain)
        self.assertEqual(self.calls, [])  # nothing known: no facts read


class Reading(KnowledgeBase):
    """The playthrough's reading faults: B4 (a box over a gap read as another tool), B5 (a tool named in his words made
    a second item), B6 (drawings taken as sent), B8 (his dashes and semicolons kept)."""

    def at_london(self):
        c = self.course()
        r = self.deal_one(c)
        at = self.win(c, r)["london"][0] + H
        self.to(c, r, at, "m1")
        return c, r, at

    def test_a_box_over_a_gap_is_a_gap_and_a_ray_never_is(self):
        def fake(coin, at, price=None):
            f = facts("down")
            f["15m"]["ema"]["fast"] = 1.0505  # an EMA line by the second gap's low edge
            if (
                price is not None and 1.050 <= price <= 1.055
            ):  # read from inside it, the gap is there
                f["15m"]["fvg"]["inside"] = {"dir": "bullish", "lo": 1.050, "hi": 1.055}
            return f

        F.facts_at = fake
        c, r, at = self.at_london()
        body = self.draw(
            c,
            r,
            [
                ray("near", 103.0, at, tool="rect", more=(103.5,)),  # the nearest gap
                ray(
                    "far", 105.0, at, tool="rect", more=(105.5,)
                ),  # a gap that is not the nearest
                ray("edge", 103.0, at),  # a ray on a gap's edge
            ],
            "dr1",
        )
        got = {p["drawing"]: p["item"] for p in body["proposals"]}
        self.assertEqual(got, {"near": "fvg", "far": "fvg", "edge": "own_level"})

    def test_his_words_that_name_a_tool_are_that_tool(self):
        c, r, at = self.at_london()
        self.draw(c, r, [ray("o", 110.0, at), ray("p", 110.3, at)], "dr1")
        st, _, b = self.answer(
            c, r, "a1", drawing="o", answer="other", words="15m Fair Value Gaps"
        )
        self.assertEqual(st, 201, b)
        self.answer(c, r, "a2", drawing="p", answer="other", words="Asia high")
        keys = [x["key"] for x in self.known(c)["items"]]
        self.assertEqual(self.item(c, "fvg")["observations"], 1)
        self.assertNotIn("15m fair value gaps", keys)
        self.assertIn("asia high", keys)
        for words, tool in (
            ("FVG", "fvg"),
            ("fvgs", "fvg"),
            ("1H CHoCH", "choch_bos"),
            ("EMAs", "ema"),
            ("Liquidity", "liquidity"),
            ("Sessions", "sessions"),
            ("Market structure", "structure"),
            ("1H swing high", None),
            ("Asia range high, liquidity above it", None),
        ):
            self.assertEqual(K.tool_of(words), tool, words)

    def test_a_drawing_is_refused_when_the_page_claims_what_cannot_be(self):
        c, r, at = self.at_london()
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/drawings"
        start = r["moment"]
        for i, drawings in enumerate(
            (
                [ray("a", 101.0, at + 5 * H)],  # after the day's moment
                [ray("a", 101.0, start - M)],  # before the day began
                [ray("a", 101.0, at), ray("a", 102.0, at)],  # one id twice
                [ray("a", -5.0, at)],  # a price under zero
                [ray("a", 0, at)],
            )
        ):
            st, _, b = self.req("PUT", url, {"drawings": drawings}, key=f"b{i}")
            self.assertEqual(st, 422, (drawings, b))
        self.assertEqual(
            self.draw(c, r, [ray("a", 101.0, start)], "ok")["drawings"][0]["id"], "a"
        )

    def test_a_removed_drawing_leaves_the_map_and_a_moved_one_is_read_again(self):
        c, r, at = self.at_london()
        self.draw(c, r, [ray("e", 101.0, at)], "dr1")
        self.assertEqual(self.answer(c, r, "a1", drawing="e", answer="yes")[0], 201)
        self.assertEqual(self.item(c, "structure")["observations"], 1)
        self.draw(c, r, [], "dr2")  # removed
        self.assertEqual(self.item(c, "structure")["observations"], 0)
        self.draw(c, r, [ray("e", 101.0, at)], "dr3")  # back where it was read
        self.assertEqual(self.item(c, "structure")["observations"], 1)
        self.assertEqual(self.round(c, r)["proposals"], [])
        body = self.draw(c, r, [ray("e", 104.0, at)], "dr4")  # moved onto liquidity
        self.assertEqual(
            [(p["drawing"], p["item"]) for p in body["proposals"]], [("e", "liquidity")]
        )
        self.assertEqual(self.item(c, "structure")["observations"], 0)
        st, _, b = self.answer(c, r, "a2", drawing="e", answer="yes")
        self.assertEqual(st, 201, b)
        self.assertEqual(self.item(c, "liquidity")["observations"], 1)
        st, _, b = self.answer(c, r, "a3", drawing="e", answer="yes")
        self.assertEqual((st, self.kind(b)), (409, "drawing-answered"))

    def test_his_words_lose_their_dashes_and_semicolons_on_the_map(self):
        c, r, at = self.at_london()
        self.draw(c, r, [ray("o", 110.0, at)], "dr1")
        words = f"Previous night high {chr(0x2014)} liquidity{chr(0x3B)} above it"
        self.assertEqual(
            self.answer(c, r, "a1", drawing="o", answer="other", words=words)[0], 201
        )
        name = self.item(c, K.concept_key(words))["name"]
        self.assertEqual(name, "Previous night high, liquidity. Above it")


class TheTalk(TT.TalkBase):
    def test_the_talk_is_told_what_it_knows_whose_marks_and_the_open_gaps(self):
        c = self.course()
        r = self.deal_one(c)
        full = C.course(c["id"])
        london = K.windows(full, full["rounds"][r["id"]]["date"])[0][1]
        F.facts_at = lambda coin, at, price=None: facts(
            "up" if at == london else "down"
        )
        at = london + 30 * M
        self.assertEqual(self.move(c, r, at, "m1")[0], 200)
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}"
        self.req(
            "PUT", url + "/drawings", {"drawings": [ray("g", 103.05, at)]}, key="dr1"
        )
        self.req("POST", url + "/answers", {"drawing": "g", "answer": "yes"}, key="a1")
        self.req("GET", f"/api/v1/courses/{c['id']}/knowledge")
        st, _, body = self.req("POST", url + "/talk", {"words": "What now?"}, key="t1")
        self.assertEqual(st, 201, body)
        p = self.prompts()[0]
        self.assertIn("WHAT IT KNOWS", p)
        self.assertIn(
            "The system read: A 15m fair value gap in London, the 4H going down. He confirmed that reading.",
            p,
        )
        # the playthrough, B7: the system's reading was put in his mouth ("you marked the 4H as going down")
        self.assertIn(
            "the session and the 4H direction there are the system's words, never his",
            p,
        )
        self.assertIn("Fair value gaps: never shown in London with the 4H going up.", p)
        for ch in (chr(0x2013), chr(0x2014), chr(0x3B)):
            self.assertNotIn(ch, p.split("WHAT IT KNOWS")[1].split("THE DAY'S")[0])


if __name__ == "__main__":
    unittest.main()
