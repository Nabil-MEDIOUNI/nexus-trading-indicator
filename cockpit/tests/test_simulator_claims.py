"""His why as claims (PLAN.md Chapter 5, c5-004): on 40 whys written the way he talks (tests/fixtures/claims-whys.json),
at least 90 percent of the sentences map to a claim, the rest come back as candidates for a new type, and each sentence
maps to the claim types it should. Run with: npm run test:server"""

import json
import os
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

import simulator_claims as K
import simulator_courses as C
import test_simulator_day as TD

HERE = os.path.dirname(os.path.abspath(__file__))


class TheWhys(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(
            os.path.join(HERE, "fixtures", "claims-whys.json"), encoding="utf-8"
        ) as f:
            cls.whys = json.load(f)["whys"]

    def test_forty_whys(self):
        self.assertEqual(len(self.whys), 40)

    def test_at_least_90_percent_of_the_sentences_map_to_a_claim_and_the_rest_are_candidates(
        self,
    ):
        n = mapped = 0
        for w in self.whys:
            got = K.parse(w["why"])
            self.assertEqual(got["sentences"], len(w["want"]), w["why"])
            n += got["sentences"]
            mapped += got["sentences"] - len(got["candidates"])
            for s in got["candidates"]:
                self.assertFalse(K.types_of(s), s)
        self.assertGreaterEqual(mapped / n, 0.9, f"{mapped} of {n}")

    def test_each_sentence_maps_to_the_types_it_should(self):
        wrong = []
        for w in self.whys:
            for s, want in zip(K.sentences(w["why"]), w["want"]):
                got = K.types_of(s)
                if got != want:
                    wrong.append(f"{s!r}: {got} where {want}")
        self.assertEqual(wrong, [])


class ThePicker(unittest.TestCase):
    """With Claude off he picks his claims from lists (web/simulator-day.js PICK): every sentence a pick writes reads
    back as the claim it was picked as (c5-003). The templates here are the picker's, option by option."""

    TFS = ["5m", "15m", "1H", "4H", "Daily"]
    LEVELS = [
        "previous day high",
        "previous day low",
        "Asia high",
        "Asia low",
        "London high",
        "London low",
        "previous week high",
        "previous week low",
    ]

    def test_every_pick_reads_back_as_its_claim(self):
        cases = []
        for tf in self.TFS:
            for kind in ("swing", "internal", "EMA"):
                for d in ("bullish", "bearish"):
                    cases.append((f"{tf} {kind} is {d}.", ["bias"]))
            for ev in ("CHoCH", "BOS"):
                for d in ("up", "down"):
                    cases.append((f"{tf} {ev} {d}.", ["trigger"]))
            for z in ("fair value gap", "order block", "supply zone", "demand zone"):
                cases.append((f"Into the {tf} {z}.", ["zone"]))
        for lv in self.LEVELS:
            cases.append((f"{lv[0].upper()}{lv[1:]} swept.", ["trigger", "level"]))
            cases.append((f"{lv[0].upper()}{lv[1:]} is close.", ["level"]))
            for side in ("above", "below"):
                cases.append((f"Stop {side} the {lv}.", ["stop"]))
        cases += [
            (f"Entry at the {r}.", ["tool"]) for r in ("0.5", "0.62", "0.705", "0.79")
        ]
        cases += [(f"Target {r}.", ["target"]) for r in ("1R", "1.5R", "2R", "3R")]
        wrong = [f"{s}: {K.types_of(s)}" for s, want in cases if K.types_of(s) != want]
        self.assertEqual(wrong, [])


class LooseSentences(unittest.TestCase):
    """The review of Chapter 5, M1: sentences he would really write, each with what it must give."""

    def claims(self, text):
        return [(x["type"], x["params"]) for x in K.parse(text)["claims"]]

    def test_a_small_letter_still_starts_a_sentence(self):
        got = K.parse("asia low got swept. 5m choch up. target 2r")
        self.assertEqual(got["sentences"], 3)
        self.assertEqual(
            [x["type"] for x in got["claims"]],
            ["trigger", "level", "trigger", "target"],
        )

    def test_not_and_no_longer_turn_the_direction(self):
        self.assertEqual(
            self.claims("1H is not bullish."),
            [("bias", {"tf": "1h", "kind": None, "dir": "not up"})],
        )
        self.assertEqual(
            self.claims("4H swing is no longer bearish.")[0][1]["dir"], "not down"
        )

    def test_the_direction_is_the_one_its_structure_names(self):
        self.assertEqual(
            self.claims("Short because the 1H swing is bullish.")[0][1],
            {"tf": "1h", "kind": "swing", "dir": "up"},
        )

    def test_a_timeframe_spelled_out(self):
        self.assertEqual(self.claims("The 5 minute CHoCH was up.")[0][1]["tf"], "5m")
        self.assertEqual(self.claims("Into the 15 minute FVG.")[0][1]["tf"], "15m")
        self.assertEqual(self.claims("The 4 hour swing is bearish.")[0][1]["tf"], "4h")

    def test_no_false_skip_sweep_or_ratio(self):
        self.assertEqual(K.types_of("Price passed through the London high."), ["level"])
        self.assertEqual(K.types_of("The news was bullish."), [])
        self.assertEqual(K.types_of("I took profit at the Asia high."), ["target"])
        self.assertEqual(self.claims("Stop 0.5% above entry.")[0][1]["tool"], None)

    def test_names_he_uses_for_levels_targets_and_ratios(self):
        self.assertEqual(
            K.types_of("Asia session high was taken."), ["trigger", "level"]
        )
        self.assertEqual(K.types_of("Asian range low swept."), ["trigger", "level"])
        self.assertEqual(
            self.claims("RR is 1:3.")[0],
            ("target", {"R": 3.0, "level": None, "tf": None}),
        )
        self.assertEqual(self.claims("Entry on the 50% retrace.")[0][1]["ratio"], 0.5)


class TheParameters(unittest.TestCase):
    def one(self, text, kind):
        got = [x for x in K.parse(text)["claims"] if x["type"] == kind]
        self.assertEqual(len(got), 1, got)
        return got[0]["params"]

    def test_a_bias_names_its_timeframe_kind_and_direction(self):
        self.assertEqual(
            self.one("1H swing is bearish.", "bias"),
            {"tf": "1h", "kind": "swing", "dir": "down"},
        )
        self.assertEqual(
            self.one("Daily is bullish.", "bias"),
            {"tf": "1d", "kind": None, "dir": "up"},
        )

    def test_a_trigger_names_its_event_and_a_sweep_its_level(self):
        self.assertEqual(
            self.one("5m CHoCH down.", "trigger"),
            {"tf": "5m", "event": "CHoCH", "dir": "down", "level": None, "kind": None},
        )
        self.assertEqual(
            self.one("Asia low got swept.", "trigger")["level"], "Asia low"
        )

    def test_a_stop_names_its_side_and_level_and_a_target_its_r(self):
        self.assertEqual(
            self.one("Stop above the previous day high.", "stop"),
            {"side": "above", "level": "previous day high", "tool": None},
        )
        self.assertEqual(
            self.one("Target the Asia high, about 2R.", "target")["R"], 2.0
        )
        self.assertEqual(
            self.one("Entry at the 0.62 of this leg.", "tool")["ratio"], 0.62
        )

    def test_two_claims_of_one_type_in_a_sentence_stay_two_when_they_differ(self):
        """The review of Chapter 5, H2: the plan's own example. Clauses merge only when they do not disagree."""
        got = [
            x["params"]
            for x in K.parse("1H swing is bearish, 1H internal is bullish.")["claims"]
        ]
        self.assertEqual(
            got,
            [
                {"tf": "1h", "kind": "swing", "dir": "down"},
                {"tf": "1h", "kind": "internal", "dir": "up"},
            ],
        )
        self.assertEqual(
            len(K.parse("Target the Asia high, about 2R.")["claims"]),
            1,
            "these fill each other",
        )

    def test_a_price_s_dot_never_cuts_a_sentence(self):
        self.assertEqual(
            K.sentences("Swept 121.27 then flipped. Target 2R."),
            ["Swept 121.27 then flipped.", "Target 2R."],
        )


def state(swing="down", internal="up", ema="down", brk=("CHoCH", "down"), inside=None):
    f = {
        "swing": {"bias": swing},
        "internal": {
            "state": internal,
            "lastBreak": {"kind": brk[0], "dir": brk[1], "at": 0} if brk else None,
        },
        "ema": {"state": ema},
        "fvg": {
            "inside": inside,
            "above": {"dir": "bearish", "lo": 101, "hi": 102},
            "below": None,
        },
    }
    return {tf: f for tf in ("5m", "15m", "1h", "4h", "1d")}


LEVELS = {
    "previous day high": {"price": 101.0, "swept": False},
    "Asia low": {"price": 99.0, "swept": True},
}


class TheLevelsSpan(unittest.TestCase):
    """The review of Chapter 5, M2: the minutes read for his levels reach back over the whole previous week from any
    cursor, Sunday 23:59 too, and the routes read that span."""

    def test_the_span_holds_the_previous_week_from_a_sunday_night(self):
        H = 3600000
        sunday = (
            1705272000000 + 23 * H + 59 * 60000
        )  # Sun 14 Jan 2024 23:59 Berlin is 22:59 UTC
        prev_monday = 1704668400000 - 7 * 24 * H  # Mon 1 Jan 2024 00:00 Berlin
        self.assertLessEqual(sunday - K.LEVELS_SPAN, prev_monday)

    def test_the_routes_read_that_span(self):
        import inspect

        import simulator_asks
        import simulator_courses

        for mod in (simulator_asks, simulator_courses):
            self.assertNotIn("8 * B.DAY", inspect.getsource(mod), mod.__name__)
            self.assertIn("K.LEVELS_SPAN", inspect.getsource(mod), mod.__name__)


class TheCheck(unittest.TestCase):
    """Each claim against the engine (PLAN.md Chapter 5): its value beside it, agree or not, or no answer."""

    def checked(self, why, st=None, pos=None):
        return [
            (x["type"], x["engine"], x["agree"])
            for x in K.check(K.parse(why)["claims"], st or state(), LEVELS, 100.0, pos)
        ]

    def test_a_bias_agrees_with_the_state_of_its_timeframe_and_kind(self):
        self.assertEqual(
            self.checked("1H swing is bearish."), [("bias", "1H swing down", True)]
        )
        self.assertEqual(
            self.checked("1H internal is bearish."), [("bias", "1H internal up", False)]
        )
        self.assertEqual(
            self.checked("Daily is bullish."), [("bias", "Daily swing down", False)]
        )

    def test_a_break_agrees_with_the_last_break_and_a_sweep_with_its_level(self):
        self.assertEqual(
            self.checked("5m CHoCH down.")[0],
            ("trigger", "last break CHoCH down", True),
        )
        self.assertEqual(self.checked("5m BOS down.")[0][2], False)
        got = self.checked("Asia low got swept.")
        self.assertEqual(
            got,
            [
                ("trigger", "Asia low swept", True),
                ("level", "Asia low 1.00% below, swept", None),
            ],
        )

    def test_a_gap_agrees_when_the_price_is_inside_one(self):
        self.assertEqual(
            self.checked("Into the 15m FVG.")[0],
            ("zone", "a bearish gap 1.50% above", False),
        )
        st = state(inside={"dir": "bullish", "lo": 99, "hi": 101})
        self.assertEqual(
            self.checked("Into the 15m FVG.", st)[0],
            ("zone", "inside a bullish gap", True),
        )

    def test_a_stop_beyond_its_level_and_a_target_at_its_r(self):
        short = {"side": "short", "entry": 100.0, "stop": 101.2, "target": 97.6}
        got = self.checked("Stop above the previous day high, target 2R.", pos=short)
        self.assertEqual(
            got,
            [
                ("stop", "stop 0.20% beyond the previous day high", True),
                ("target", "target 2.0R", True),
            ],
        )
        inside = {"side": "short", "entry": 100.0, "stop": 100.8, "target": 98.4}
        self.assertEqual(
            self.checked("Stop above the previous day high.", pos=inside)[0][2], False
        )

    def test_what_the_engine_cannot_check_says_so(self):
        self.assertEqual(
            self.checked("Bearish order block on the 1H above."), [("zone", None, None)]
        )
        self.assertEqual(self.checked("Skipped it."), [("skip", None, None)])
        self.assertEqual(
            self.checked("Weekly high is the target."), [("target", None, None)]
        )  # no position yet


class AfterTheReview(unittest.TestCase):
    """The review of Chapter 5: M3, M4, M5, L6."""

    def test_a_level_knows_when_it_was_made_and_crossed_looks_after_it(self):
        H, M = 3600000, 60000
        day = 1704668400000  # Mon 8 Jan 2024 00:00 Berlin
        # 03:00 trades at 101, London (08:00 to 11:00) makes its high of 100.5 at 09:30: crossing it at 03:00 is not one
        rows = [[day + 3 * H, 100, 101, 99.9, 100, 1]] + [
            [day + 8 * H + i * M, 100, 100.5 if i == 90 else 100.2, 99.9, 100, 1]
            for i in range(180)
        ]
        rows += [[day + 12 * H, 100, 100.8, 100, 100.6, 1]]
        lv = K.levels_at(rows, day + 13 * H)["London high"]
        self.assertEqual((lv["price"], lv["made"]), (100.5, day + 8 * H + 90 * M))
        self.assertEqual(K.first_cross(rows, lv, True), day + 12 * H)

    def test_a_break_is_checked_with_its_time_and_a_swing_break_has_no_answer(self):
        old = state(brk=("CHoCH", "down"))
        for f in old.values():
            f["internal"]["lastBreak"]["at"] = 0
            f["closedTo"] = (
                100 * 3600000
            )  # the break is 100 hours old: not the trigger he means
        got = K.check(K.parse("5m CHoCH down.")["claims"], old, LEVELS, 100.0)[0]
        self.assertFalse(got["agree"])
        self.assertIn("ago", got["engine"])
        swing = K.check(K.parse("1H swing CHoCH up.")["claims"], state(), LEVELS, 100.0)
        self.assertEqual(
            [(x["type"], x["agree"]) for x in swing if x["type"] == "trigger"],
            [("trigger", None)],
        )

    def test_a_level_said_close_or_far_is_checked_in_asia_ranges(self):
        lv = {
            "Asia low": {"price": 95.0, "swept": False},
            "Asia high": {"price": 96.0, "swept": False},
        }
        far = K.check(K.parse("Asia low is close.")["claims"], state(), lv, 100.0)[0]
        self.assertEqual(
            (far["agree"], far["engine"]),
            (False, "Asia low 5.00% below, 5.0 Asia ranges, not swept"),
        )
        near = K.check(
            K.parse("Asia high is close.")["claims"],
            state(),
            {
                "Asia high": {"price": 99.5, "swept": False},
                "Asia low": {"price": 98.5, "swept": False},
            },
            100.0,
        )[0]
        self.assertTrue(near["agree"])

    def test_a_stop_on_the_wrong_side_of_its_level_differs(self):
        short = {"side": "short", "entry": 100.0, "stop": 101.2, "target": 97.6}
        got = K.check(
            K.parse("Stop below the previous day high.")["claims"],
            state(),
            LEVELS,
            100.0,
            short,
        )[0]
        self.assertFalse(got["agree"])


class TheLevels(unittest.TestCase):
    def test_the_previous_day_and_its_sweep_from_the_minutes(self):
        H, M = 3600000, 60000
        day = 1704668400000  # Mon 8 Jan 2024 00:00 Berlin
        rows = [
            [day - 20 * H + i * M, 100, 100.5 if i == 30 else 100.1, 99.9, 100, 1]
            for i in range(60)
        ]
        rows += [
            [day + 2 * H + i * M, 100, 100.6 if i == 10 else 100.2, 99.95, 100, 1]
            for i in range(30)
        ]
        got = K.levels_at(rows, day + 3 * H)
        self.assertEqual(
            got["previous day high"],
            {"price": 100.5, "swept": True, "made": day - 20 * H + 30 * M},
        )
        self.assertEqual(got["previous day low"]["price"], 99.9)


class TheWhyOnADay(TD.DayBase):
    """POST /rounds/<id>/why and /outcome (PLAN.md Chapter 5): his why at the cursor as claims checked against the
    engine, each disagreement settled one of three ways, once. The engine's state is a stand in here (its tool is tested
    in test_simulator_batch.TheRealEntryState)."""

    def setUp(self):
        super().setUp()
        self.saved_state = C.ENTRY_STATE
        C.ENTRY_STATE = lambda coin, at, price: state(swing="down")

    def tearDown(self):
        C.ENTRY_STATE = self.saved_state
        super().tearDown()

    def test_a_why_is_checked_at_the_cursor_and_each_disagreement_settled_once(self):
        c, r, d = self.day("taken")
        self.to(420, "m1")
        draft = {
            "side": "long",
            "stop": 99.0,
            "target": 102.0,
        }  # the page's prices: 100 is the day's base
        st, _, got = self.post(
            "/why",
            {"words": "1H swing is bullish. 5m CHoCH down. Target 2R.", "draft": draft},
            "w1",
        )
        self.assertEqual(st, 201, got)
        why = got["whys"][0]
        self.assertEqual(
            [(x["type"], x["agree"]) for x in why["claims"]],
            [("bias", False), ("trigger", True), ("target", True)],
        )
        self.assertEqual(why["claims"][0]["engine"], "1H swing down")
        self.assertEqual(why["at"], got["moment"], "at the cursor")
        self.assertNotIn(
            '"price"', __import__("json").dumps(got["whys"]), "never a price"
        )
        # the bias he got wrong: one of three outcomes, once
        st, _, got = self.post(
            "/outcome", {"why": 0, "claim": 0, "outcome": "misread"}, "o1"
        )
        self.assertEqual(st, 200, got)
        self.assertEqual(got["whys"][0]["outcomes"]["0"]["outcome"], "misread")
        self.assertEqual(
            self.post("/outcome", {"why": 0, "claim": 0, "outcome": "engine"}, "o2")[0],
            409,
        )
        self.assertEqual(
            self.post("/outcome", {"why": 0, "claim": 0, "outcome": "misread"}, "o1")[
                0
            ],
            200,
            "a retry",
        )
        # the day ends only once every disagreement has its outcome
        self.to(1379, "m-end")
        st, _, got = self.post("/end", {"why": "Nothing taken."}, "e1")
        self.assertEqual(st, 200, got)
        # a claim the engine agrees with has nothing to settle, and a meaning needs its words
        self.assertEqual(
            self.post("/outcome", {"why": 0, "claim": 1, "outcome": "misread"}, "o3")[
                0
            ],
            409,
        )
        self.assertEqual(
            self.post("/outcome", {"why": 0, "claim": 0, "outcome": "meaning"}, "o4")[
                0
            ],
            422,
        )

    def test_a_different_meaning_goes_to_the_glossary_and_an_engine_fault_is_kept_as_a_bug(
        self,
    ):
        c, r, d = self.day("taken")
        self.to(420, "m1")
        self.post("/why", {"words": "1H swing is bullish. Daily is bullish."}, "w1")
        self.to(1379, "m-end")
        st, _, got = self.post("/end", {"why": "Nothing taken."}, "e0")
        self.assertEqual((st, self.kind(got)), (409, "claims-open"))
        self.assertEqual(
            got["claims"], [{"why": 0, "claim": 0}, {"why": 0, "claim": 1}]
        )
        st, _, got = self.post(
            "/outcome",
            {
                "why": 0,
                "claim": 0,
                "outcome": "meaning",
                "words": "the last leg up, not the swing label",
            },
            "o1",
        )
        self.assertEqual(st, 200, got)
        self.assertEqual(
            self.post("/outcome", {"why": 0, "claim": 1, "outcome": "engine"}, "o2")[0],
            200,
        )
        course = C.course(self.c["id"])
        self.assertEqual(
            course["glossary"],
            [
                {
                    "term": "1H swing is bullish.",
                    "means": "the last leg up, not the swing label",
                }
            ],
        )
        self.assertEqual(course["bugs"][0]["claim"]["engine"], "Daily swing down")


if __name__ == "__main__":
    unittest.main()
