"""His why as claims (PLAN.md Chapter 5, c5-004): on 40 whys written the way he talks (tests/fixtures/claims-whys.json),
at least 90 percent of the sentences map to a claim, the rest come back as candidates for a new type, and each sentence
maps to the claim types it should. Run with: npm run test:server"""

import json
import os
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

import simulator_claims as K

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
            {"tf": "5m", "event": "CHoCH", "dir": "down", "level": None},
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
                ("level", "Asia low 1.00% below, swept", True),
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
        self.assertEqual(got["previous day high"], {"price": 100.5, "swept": True})
        self.assertEqual(got["previous day low"]["price"], 99.9)


if __name__ == "__main__":
    unittest.main()
