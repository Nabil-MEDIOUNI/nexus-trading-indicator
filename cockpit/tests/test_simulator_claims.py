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


if __name__ == "__main__":
    unittest.main()
