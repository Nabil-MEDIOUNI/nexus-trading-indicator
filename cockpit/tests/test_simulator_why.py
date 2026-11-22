"""Level 4 step 1 (docs/simulator-level4-plan.md): his why, frozen with the decision. On a day dealt on level 4 a position
and a skip carry the tools he used (level 1's six units), his words and how sure he is (1 to 3). Facts only are checked,
never a judgement of his reason. The API and the fold take the same why, and level 3's days keep their shape."""

import json
import os

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_deciding as TD
import test_simulator_positions as TP

import simulator_events as E
import simulator_games as G

WHY = {
    "tools": ["liquidity", "structure"],
    "words": "  The sweep of the Asia low, then a higher low on the 5m.  ",
    "sure": 2,
}


class Why(TP.Level3Base):
    def level4(self):
        g = self.level3()
        for d in TD.dates(40):
            TD.write_day(g["id"], d, "target", 2.0)
        self.assertEqual(G.game(g["id"])["level"], 4)
        r = self.deal_one(g, "l4-day")
        self.assertEqual(r["level"], 4)
        self.assertEqual(self.lean(g, r, "plan")[0], 201)
        return g, r

    def test_a_position_on_a_level_4_day_needs_his_why_and_keeps_it_as_given(self):
        g, r = self.level4()
        st, _, body = self.place(g, r, "no-why")
        self.assertEqual((st, body["errors"][0]["pointer"]), (422, "/why"), body)
        st, _, body = self.place(g, r, "with-why", why=WHY)
        self.assertEqual(st, 201, body)
        self.assertEqual(
            body["positions"][0]["why"],
            {
                "tools": ["liquidity", "structure"],
                "words": "The sweep of the Asia low, then a higher low on the 5m.",
                "sure": 2,
            },
        )
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        self.assertEqual(got["positions"][0]["why"], body["positions"][0]["why"])

    def test_a_why_that_is_not_a_fact_is_refused_on_its_field(self):
        g, r = self.level4()
        cases = [
            ({**WHY, "tools": []}, "/why/tools"),
            ({**WHY, "tools": ["structure", "a feeling"]}, "/why/tools"),
            ({**WHY, "words": "   "}, "/why/words"),
            ({**WHY, "words": "x" * 2001}, "/why/words"),
            ({**WHY, "sure": 4}, "/why/sure"),
            ({**WHY, "sure": True}, "/why/sure"),
            ("because", "/why"),
        ]
        for i, (why, pointer) in enumerate(cases):
            st, _, body = self.place(g, r, f"bad-{i}", why=why)
            self.assertEqual(st, 422, (why, body))
            self.assertIn(pointer, [x["pointer"] for x in body["errors"]], (why, body))
        self.assertEqual(G.game(g["id"])["rounds"][r["id"]].get("positions") or [], [])

    def test_a_skip_on_a_level_4_day_takes_its_words_from_his_why(self):
        g, r = self.level4()
        st, _, body = self.skip(g, r, "skip-no-why")
        self.assertEqual((st, body["errors"][0]["pointer"]), (422, "/why"), body)
        st, _, body = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{r['id']}/skips",
            {"why": {**WHY, "words": "No sweep yet."}, "at": r["moment"]},
            key="skip-why",
        )
        self.assertEqual(st, 201, body)
        self.assertEqual(body["skips"][0]["words"], "No sweep yet.")
        self.assertEqual(body["skips"][0]["why"]["tools"], ["liquidity", "structure"])

    def test_the_same_key_with_another_why_is_another_request(self):
        g, r = self.level4()
        self.assertEqual(self.place(g, r, "k", why=WHY)[0], 201)
        st, _, body = self.place(g, r, "k", why={**WHY, "sure": 3})
        self.assertEqual(st, 422, body)
        self.assertEqual(
            self.place(g, r, "k", why=WHY)[0], 200
        )  # the same request: answered again

    def test_a_level_3_day_keeps_its_shape(self):
        g = self.level3()
        r = self.deal_one(g, "l3-day")
        self.assertEqual(r["level"], 3)
        self.assertEqual(self.lean(g, r, "plan")[0], 201)
        st, _, body = self.place(g, r, "l3")
        self.assertEqual(st, 201, body)
        self.assertIsNone(body["positions"][0]["why"])

    def test_the_fold_passes_over_a_level_4_decision_with_no_why(self):
        g, r = self.level4()
        G._write(
            g["id"],
            "hand-written",
            "round.placed",
            {
                "round": r["id"],
                "at": r["moment"],
                "side": "long",
                "entry": 1.0,
                "stop": 0.99,
                "target": 1.02,
                "base": 1.0,
                "tick": 0.0005,
                "given": [99, 102],
            },
        )
        self.assertEqual(G.game(g["id"])["rounds"][r["id"]].get("positions") or [], [])

    def test_events_are_written_at_version_2_and_a_version_1_line_still_reads(self):
        g, r = self.level4()
        self.assertEqual(self.place(g, r, "v2", why=WHY)[0], 201)
        path = os.path.join(G.ROOT, g["id"], "events.jsonl")
        lines = [json.loads(x) for x in open(path, encoding="utf-8") if x.strip()]
        placed = [x for x in lines if x["type"] == "round.placed"][-1]
        self.assertEqual(placed["v"], 2)

    def test_a_version_1_decision_on_a_level_4_day_is_kept_on_a_replay(self):
        """A review of step 1, B1: level 4 could open before the why, and its decisions then had none. Upgraded to version
        2 with nothing added, the fold dropped them: a decision lost on a reload. The line is made as an older build wrote
        it (version 1, no why) and the log read again from nothing."""
        g, r = self.level4()
        self.assertEqual(self.place(g, r, "old", why=WHY)[0], 201)
        path = os.path.join(G.ROOT, g["id"], "events.jsonl")
        lines = [json.loads(x) for x in open(path, encoding="utf-8") if x.strip()]
        old = [x for x in lines if x["type"] == "round.placed"][-1]
        old["v"] = 1
        del old["data"]["why"]
        with open(path, "w", encoding="utf-8") as f:
            f.write("".join(json.dumps(x) + "\n" for x in lines))
        E._STATE.clear()
        G._FOLD.clear()
        kept = G.game(g["id"])["rounds"][r["id"]].get("positions") or []
        self.assertEqual(len(kept), 1)
        self.assertIsNone(kept[0]["why"])

    def test_a_level_4_skip_keeps_his_why_words_whole_and_never_a_second_text(self):
        """A review of step 1, N2 and N3: the skip's words were cut to 1000 characters, and other words were kept beside."""
        g, r = self.level4()
        long = (
            "The 4H is still under its EMA, and nothing swept. " * 36
        )  # about 1800 characters
        url = f"/api/v1/games/{g['id']}/rounds/{r['id']}/skips"
        st, _, body = self.req(
            "POST",
            url,
            {"words": "Other words", "why": {**WHY, "words": long}, "at": r["moment"]},
            key="two-texts",
        )
        self.assertEqual((st, body["errors"][0]["pointer"]), (422, "/words"), body)
        st, _, body = self.req(
            "POST",
            url,
            {"words": "", "why": {**WHY, "words": long}, "at": r["moment"]},
            key="whole",
        )
        self.assertEqual(st, 201, body)
        self.assertEqual(body["skips"][0]["words"], long.strip())
        self.assertEqual(body["skips"][0]["why"]["words"], long.strip())

    def test_no_why_on_a_level_3_day(self):
        """A review of step 1, N4: level 3's decisions keep their shape."""
        g = self.level3()
        r = self.deal_one(g, "l3-day")
        self.assertEqual(self.lean(g, r, "plan")[0], 201)
        st, _, body = self.place(g, r, "l3-why", why=WHY)
        self.assertEqual((st, body["errors"][0]["pointer"]), (422, "/why"), body)

    def test_a_sureness_is_a_whole_number(self):
        """A review of step 1, N5: 2.0 was kept as a float."""
        g, r = self.level4()
        st, _, body = self.place(g, r, "float-sure", why={**WHY, "sure": 2.0})
        self.assertEqual((st, body["errors"][0]["pointer"]), (422, "/why/sure"), body)
