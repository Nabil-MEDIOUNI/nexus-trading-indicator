"""What the Simulator knows of his reading (server/simulator_knowledge.py, docs/simulator-levels-proposal.md, level 1).

His drawings are read from the chart's facts at the moment he first saved them and proposed to him. A yes confirms the
reading, an other keeps his words as a concept of his own. The map counts facets, coverage, gaps and guesses made before a
session and scored after it. The next day is the one that holds the most open gaps. The facts are replaced here, on the
module that owns them (simulator_facts). Run with: npm run test:server"""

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
                ray("late", 101.0, at + H),  # a moment the day has not reached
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
                "b": ("london", "5m", "range"),
                "c": ("after_london", "4h", "range"),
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
            keys[:7], list(K.TOOLS)
        )  # the seven tools first, his concept after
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
        before = self.known(c)
        self.assertEqual(before["items"][3]["gaps"], [])  # no day reached yet: no gap
        self.assertEqual((before["level"], before["bar"]), (1, 0.8))
        a1 = w["london"][0] + 10 * M
        self.to(c, r, a1, "m1")
        self.draw(c, r, [ray("g1", 103.05, a1)], "dr1")
        self.answer(c, r, "a1", drawing="g1", answer="yes")
        fvg = self.item(c, "fvg")
        self.assertEqual(
            (fvg["facets"], fvg["coverage"], fvg["gaps"]),
            (
                {"seen": 1, "covered": 0},
                0.0,
                [],
            ),  # one observation: not covered yet, not a gap
        )
        a2 = a1 + 10 * M
        self.to(c, r, a2, "m2")
        self.draw(c, r, [ray("g1", 103.05, a1), ray("g2", 103.1, a2)], "dr2")
        self.answer(c, r, "a2", drawing="g2", answer="yes")
        fvg = self.item(c, "fvg")
        self.assertEqual(
            (fvg["facets"], fvg["coverage"]), ({"seen": 1, "covered": 1}, 1.0)
        )
        liq = self.item(c, "liquidity")
        self.assertEqual(
            (liq["coverage"], liq["gaps"]),
            (0.0, ["Liquidity: never shown in London with the 4H going down."]),
        )
        # after London is a gap only once the day has reached it
        self.to(c, r, w["after_london"][0] + M, "m3")
        self.assertEqual(
            self.item(c, "liquidity")["gaps"],
            [
                "Liquidity: never shown in London with the 4H going down.",
                "Liquidity: never shown after London with the 4H going down.",
            ],
        )
        fvg = self.item(c, "fvg")
        self.assertEqual(
            (fvg["facets"], fvg["coverage"]), ({"seen": 2, "covered": 1}, 0.5)
        )


class Guesses(KnowledgeBase):
    def test_a_guess_is_made_before_a_session_and_scored_after_with_no_lookahead(self):
        c = self.course()
        r = self.deal_one(c)
        w = self.win(c, r)
        # a gap marked before London, answered only once the day had reached London: London's guess never knew it
        early = w["london"][0] - 10 * M
        self.to(c, r, early, "m0")
        self.draw(c, r, [ray("g", 103.05, early)], "dr1")
        self.to(c, r, w["london"][0] + 30 * M, "m1")
        self.assertEqual(self.answer(c, r, "a1", drawing="g", answer="yes")[0], 201)
        self.to(
            c, r, w["after_london"][0] + 10 * M, "m2"
        )  # London passed, after London reached
        self.assertEqual(self.item(c, "fvg")["guesses"], {"n": 0, "hits": 0})
        # after London's guess was made when it was reached (he had used it): scored only once it has passed
        self.to(c, r, w["ny_am"][0] + 10 * M, "m3")
        self.assertEqual(
            self.item(c, "fvg")["guesses"], {"n": 1, "hits": 0}
        )  # guessed yes, he marked none
        self.assertEqual(self.item(c, "liquidity")["guesses"], {"n": 0, "hits": 0})

    def test_a_drawing_saved_after_the_session_start_never_feeds_the_guess(self):
        """Read straight from the map's parts: an answer written before the day reached the session, of a drawing saved
        after its start (a page that stamped a later moment), is not what was known."""
        inst = [
            {
                "round": "r1",
                "key": "london",
                "s": 100,
                "e": 200,
                "g": 10,
                "p": 20,
                "htf": "down",
                "present": None,
            }
        ]
        late = [{"item": "fvg", "round": "r1", "at": 150, "n": 5}]
        self.assertEqual(K._guesses(late, inst), (0, 0))
        early = [{"item": "fvg", "round": "r1", "at": 50, "n": 5}]
        self.assertEqual(K._guesses(early, inst), (1, 0))

    def test_the_wilson_bound(self):
        self.assertEqual(K.wilson(0, 0), 0.0)
        self.assertAlmostEqual(K.wilson(10, 10), 0.7225, places=4)
        self.assertAlmostEqual(K.wilson(5, 10), 0.2366, places=4)
        self.assertLess(K.wilson(3, 3), 0.5)  # a few lucky guesses never count as known
        self.assertGreaterEqual(K.wilson(16, 16), 0.8)

    def course_of(self, days):
        """A course dict (no file) that played London on `days` days, marking a fair value gap twice in each."""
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
                    "answer": "yes",
                    "item": "fvg",
                    "parts": None,
                    "at": s + (k + 1) * M,
                    "n": n + 2 + k,
                    "session": "london",
                    "htf": "down",
                    "tf": "15m",
                }
                for k in range(2)
            }
            r["moved"].append([n + 4, e])
            c["rounds"][rid] = r
            n += 5
        return c

    def test_a_map_reads_at_most_its_budget_and_the_rest_on_the_next_read(self):
        c = self.course_of(17)
        first = next(x for x in K.knowledge(c)["items"] if x["key"] == "fvg")
        self.assertEqual(len(self.calls), K.READS_PER_MAP)
        self.assertLess(first["guesses"]["n"], 16)
        again = next(x for x in K.knowledge(c)["items"] if x["key"] == "fvg")
        self.assertEqual(
            len(self.calls), 17
        )  # every session start read once, kept after
        self.assertEqual(again["guesses"], {"n": 16, "hits": 16})

    def test_the_next_level_opens_when_every_item_used_is_known(self):
        self.assertFalse(
            K.knowledge({"config": self.course_of(0)["config"], "rounds": {}})[
                "next_open"
            ]
        )
        got = K.knowledge(self.course_of(17), reads=100)
        fvg = next(x for x in got["items"] if x["key"] == "fvg")
        self.assertEqual(fvg["guesses"], {"n": 16, "hits": 16})
        self.assertEqual(fvg["coverage"], 1.0)
        self.assertTrue(fvg["known"])
        self.assertTrue(got["next_open"])  # the tools he never used do not hold it back
        less = K.knowledge(self.course_of(12), reads=100)
        self.assertFalse(next(x for x in less["items"] if x["key"] == "fvg")["known"])
        self.assertFalse(less["next_open"])


class GapDays(KnowledgeBase):
    def setUp(self):
        super().setUp()
        self.days("BTC", ["2024-01-18", "2024-01-19"])

    def played(self):
        """A course that played London on one day with the 4H down and marked nothing: every tool is a gap there."""
        c = self.course()
        r = self.deal_one(c)
        self.to(c, r, self.win(c, r)["london"][0] + 5 * M, "m1")
        self.assertIn(
            "Liquidity: never shown in London with the 4H going down.",
            self.item(c, "liquidity")["gaps"],
        )
        return c

    def plain(self, c, key):
        choices, seed = S.candidates(self.full(c), key, C._seen_everywhere())
        return choices, choices[seed % len(choices)]

    def test_the_deal_picks_the_day_that_holds_the_most_open_gaps(self):
        c = self.played()
        choices, plain = self.plain(c, "next")
        other = next(x for x in choices if x != plain)
        self.htf = lambda at: (
            "down" if S.readable_days.date_of(at) == other[1] else "up"
        )
        st, _, _ = self.deal(c["id"], "next")
        self.assertEqual(st, 201)
        self.assertEqual(self.dealt(c["id"]), other)

    def test_with_no_gap_matched_or_facts_failing_the_plain_draw(self):
        c = self.played()
        choices, plain = self.plain(c, "next")
        self.htf = lambda at: (
            "up"
        )  # no other day holds a gap of London with the 4H down
        self.assertEqual(self.deal(c["id"], "next")[0], 201)
        self.assertEqual(self.dealt(c["id"]), plain)

    def test_facts_failing_on_the_other_days_is_the_plain_draw(self):
        c = self.played()
        choices, plain = self.plain(c, "next")
        self.facts_fail = True
        self.assertEqual(self.deal(c["id"], "next")[0], 201)
        self.assertEqual(self.dealt(c["id"]), plain)

    def test_nothing_known_is_the_plain_draw(self):
        c = self.course()
        choices, plain = self.plain(c, "first")
        self.assertEqual(self.deal(c["id"], "first")[0], 201)
        self.assertEqual(self.dealt(c["id"]), plain)
        self.assertEqual(self.calls, [])  # nothing known: no facts read


class TheTalk(TT.TalkBase):
    def setUp(self):
        super().setUp()
        F.facts_at = lambda coin, at, price=None: facts("down")

    def test_the_talk_is_told_what_it_knows_and_the_open_gaps(self):
        c = self.course()
        r = self.deal_one(c)
        full = C.course(c["id"])
        london = K.windows(full, full["rounds"][r["id"]]["date"])[0][1]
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
            "He confirmed: A 15m fair value gap in London, the 4H going down.", p
        )
        self.assertIn("Liquidity: never shown in London with the 4H going down.", p)
        self.assertNotIn("Fair value gaps: never shown in London", p)
        for ch in (chr(0x2013), chr(0x2014), chr(0x3B)):
            self.assertNotIn(ch, p.split("WHAT IT KNOWS")[1].split("THE DAY'S")[0])


if __name__ == "__main__":
    unittest.main()
