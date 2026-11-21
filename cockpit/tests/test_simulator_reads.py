"""Level 1, the tools (docs/simulator-level1-plan.md step 4, server side).

At a round's checkpoint the trader marks each unit's reading right or wrong. A mark is kept with the reading as it was shown,
at the round's moment the server keeps (never one the page sends). A unit passes on its last 20 readings at the game's
facts_pct, and level 2 opens once every unit of level 1 has passed. Run with: npm run test:server"""

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_games as T
import test_simulator_rounds as TR

import simulator_games as G

UNITS = ["structure", "choch_bos", "ema", "fvg", "liquidity", "volume"]


class Reads(TR.RoundsBase):
    def round(self, date="2024-01-09", key="t1", name="Tools"):
        self.days("BTC", [date])
        g = self.game or self.locked(name)
        self.game = g
        st, _, r = self.deal(g["id"], key)
        self.assertEqual(st, 201, r)
        return g, r

    def setUp(self):
        super().setUp()
        self.game = None

    def read(self, g, r, key, **body):
        data = {
            "unit": "structure",
            "tf": "15m",
            "shown": "15m structure is up.",
            "verdict": "right",
            "at": r["moment"],
        }
        data.update(body)
        if data["verdict"] == "wrong" and "note" not in body:
            data["note"] = "I read it otherwise"
        return self.req(
            "POST", f"/api/v1/games/{g['id']}/rounds/{r['id']}/reads", data, key=key
        )

    def test_a_mark_is_kept_with_the_reading_as_shown_at_the_moment_it_was_read(self):
        g, r = self.round()
        st, _, out = self.read(
            g, r, "a1", verdict="wrong", note="I see a lower high on the 15m"
        )
        self.assertEqual(st, 201, out)
        reads = G.game(g["id"])["rounds"][r["id"]]["reads"]
        self.assertEqual(len(reads), 1)
        self.assertEqual(reads[0]["at"], r["moment"])
        self.assertEqual(reads[0]["shown"], "15m structure is up.")
        self.assertEqual(
            (reads[0]["verdict"], reads[0]["note"]),
            ("wrong", "I see a lower high on the 15m"),
        )
        st, h, _ = self.read(
            g, r, "a1", verdict="wrong", note="I see a lower high on the 15m"
        )  # a retry
        self.assertEqual(h.get("Idempotent-Replayed"), "true")
        self.assertEqual(len(G.game(g["id"])["rounds"][r["id"]]["reads"]), 1)

    def test_one_mark_a_unit_timeframe_and_moment_and_never_for_a_moment_it_was_not_read_at(
        self,
    ):
        # a fresh review, 2026-11-21: a double click gave two marks, both counted, and a move landing first kept a mark at the
        # new moment beside the old words
        g, r = self.round()
        self.assertEqual(self.read(g, r, "d1")[0], 201)
        self.problem(
            self.read(g, r, "d2"), 409, "already-marked"
        )  # the same unit, timeframe and moment, another key
        self.assertEqual(
            self.read(g, r, "d3", tf="1h")[0], 201
        )  # another timeframe is another reading
        self.problem(
            self.read(g, r, "d4", unit="ema", at=r["moment"] - 60000),
            409,
            "moment-moved",
        )
        self.problem(self.read(g, r, "d5", unit="ema", at=None), 422, "invalid")

    def test_a_wrong_mark_holds_his_line_and_a_mark_that_is_not_one_is_refused(self):
        g, r = self.round()
        for body in (
            {"unit": "astrology"},
            {"verdict": "maybe"},
            {"tf": "2h"},
            {"shown": ""},
            {"note": "x" * 281},
            {"shown": "y" * 401},
            {"verdict": "wrong", "note": "  "},
        ):
            self.problem(
                self.read(g, r, f"bad-{list(body)[0]}-{len(str(body))}", **body),
                422,
                "invalid",
            )

    def test_a_unit_passes_on_its_last_20_marks_from_five_days_and_level_2_opens_once(
        self,
    ):
        tfs = ["5m", "15m", "1h", "4h"]
        days = ["2024-01-08", "2024-01-09", "2024-01-10", "2024-01-11", "2024-01-12"]
        rounds = []
        for i, d in enumerate(days):
            g, r = self.round(date=d, key=f"day{i}")
            rounds.append(r)
        n = 0
        for unit in UNITS:
            for r in rounds[:4]:  # four days: 16 marks, too few days
                for tf in tfs:
                    n += 1
                    self.assertEqual(self.read(g, r, f"k{n}", unit=unit, tf=tf)[0], 201)
        self.assertEqual(self.req("GET", f"/api/v1/games/{g['id']}")[2]["level"], 1)
        for unit in UNITS:
            for tf in tfs:  # a fifth day: 20 marks from 5 days
                n += 1
                self.read(g, rounds[4], f"k{n}", unit=unit, tf=tf)
        self.assertEqual(self.req("GET", f"/api/v1/games/{g['id']}")[2]["level"], 2)
        units = self.req("GET", f"/api/v1/games/{g['id']}/units")[2]["units"]
        self.assertEqual([u["unit"] for u in units], UNITS)
        self.assertTrue(all(u["passed"] and u["days"] == 5 for u in units))

    def test_twenty_marks_from_too_few_days_or_one_wrong_at_100_do_not_pass(self):
        g, r = self.round(date="2024-01-09", key="one")
        n = 0
        for tf in ["5m", "15m", "1h", "4h", "1d"]:
            n += 1
            self.read(g, r, f"w{n}", unit="volume", tf=tf)
        u = [
            x
            for x in self.req("GET", f"/api/v1/games/{g['id']}/units")[2]["units"]
            if x["unit"] == "volume"
        ][0]
        self.assertEqual((u["readings"], u["days"], u["passed"]), (5, 1, False))

    # 2026-11-21, the reviewer's second look: a day that reached 23:59 takes no more marks
    def test_a_day_over_takes_no_mark(self):
        g, r = self.round()
        end = r["end"]
        self.assertEqual(
            self.req(
                "POST",
                f"/api/v1/games/{g['id']}/rounds/{r['id']}/moves",
                {"to": end},
                key="to-end",
            )[0],
            200,
        )
        self.problem(self.read(g, r, "late", at=end), 409, "day-over")


class AfterTheLevelReview(Reads):
    """2026-11-21, a fresh review of the whole of level 1: a passed unit comes back when its marks miss, level 2 waits for
    every unit to hold at once, and what was on his screen on 1H or lower is seen."""

    test_a_mark_is_kept_with_the_reading_as_shown_at_the_moment_it_was_read = (
        None  # the parent's tests run in Reads only
    )
    test_one_mark_a_unit_timeframe_and_moment_and_never_for_a_moment_it_was_not_read_at = None
    test_a_wrong_mark_holds_his_line_and_a_mark_that_is_not_one_is_refused = None
    test_a_unit_passes_on_its_last_20_marks_from_five_days_and_level_2_opens_once = None
    test_twenty_marks_from_too_few_days_or_one_wrong_at_100_do_not_pass = None
    test_a_day_over_takes_no_mark = None

    def five_days(self):
        days = ["2024-01-08", "2024-01-09", "2024-01-10", "2024-01-11", "2024-01-12"]
        rounds = []
        for i, d in enumerate(days):
            g, r = self.round(date=d, key=f"day{i}")
            rounds.append(r)
        return g, rounds

    def test_a_passed_unit_whose_marks_miss_comes_back_named_with_its_timeframe(self):
        g, rounds = self.five_days()
        n = 0
        for r in rounds:
            for tf in ["5m", "15m", "1h", "4h"]:
                n += 1
                self.read(g, r, f"p{n}", unit="structure", tf=tf)
        u = [
            x
            for x in self.req("GET", f"/api/v1/games/{g['id']}/units")[2]["units"]
            if x["unit"] == "structure"
        ][0]
        self.assertTrue(u["passed"])
        self.assertFalse(u["weak"])
        for r in rounds[:3]:  # three wrong marks on 1h, one on 1d
            n += 1
            self.read(g, r, f"p{n}", unit="structure", tf="1d", verdict="wrong")
        u = [
            x
            for x in self.req("GET", f"/api/v1/games/{g['id']}/units")[2]["units"]
            if x["unit"] == "structure"
        ][0]
        self.assertTrue(u["passed"])  # it passed once
        self.assertTrue(u["weak"])  # and comes back: its last 20 no longer hold
        self.assertEqual(u["weak_tf"], "1d")
        self.assertEqual(self.req("GET", f"/api/v1/games/{g['id']}")[2]["weak"], 1)

    def test_many_marks_a_day_still_pass_on_his_last_five_days(self):
        # the full browser run, 2026-11-21: a unit marked on every timeframe of a day filled its last 20 marks with one or
        # two days and could never pass. It is judged on every mark of its last five days, 20 at least
        g, rounds = self.five_days()
        n = 0
        for r in rounds:
            for tf in ["1m", "5m", "15m", "1h", "4h", "1d", "1w"]:
                n += 1
                self.assertEqual(self.read(g, r, f"m{n}", unit="ema", tf=tf)[0], 201)
        u = [
            x
            for x in self.req("GET", f"/api/v1/games/{g['id']}/units")[2]["units"]
            if x["unit"] == "ema"
        ][0]
        self.assertEqual((u["readings"], u["days"], u["holds"]), (35, 5, True))

    def test_level_2_waits_for_every_unit_to_hold_at_once(self):
        g, rounds = self.five_days()
        n = 0

        def marks(unit, verdict="right", tfs=("5m", "15m", "1h", "4h")):
            nonlocal n
            for r in rounds:
                for tf in tfs:
                    n += 1
                    self.read(g, r, f"q{n}", unit=unit, tf=tf, verdict=verdict)

        marks("structure")  # structure passes
        for r in rounds[:3]:
            n += 1
            self.read(
                g, r, f"q{n}", unit="structure", tf="1d", verdict="wrong"
            )  # then misses: it no longer holds
        for unit in UNITS[1:]:
            marks(unit)  # the other five pass
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{g['id']}")[2]["level"], 1
        )  # not every unit holds now: no level 2

    def test_the_dates_on_his_screen_on_1h_or_lower_are_seen(self):
        g, r = self.round(date="2024-01-12", key="v1")
        base = f"/api/v1/games/{g['id']}/rounds/{r['id']}/views"
        day = 86400000
        st, _, _ = self.req(
            "POST",
            base,
            {"tf": "1h", "from": r["moment"] - 3 * day, "to": r["moment"]},
            key="w1",
        )
        self.assertEqual(st, 204)
        seen = set(G.game(g["id"])["seen"])
        self.assertTrue(
            {"2024-01-09", "2024-01-10", "2024-01-11", "2024-01-12"} <= seen
        )
        self.assertEqual(
            self.req(
                "POST",
                base,
                {"tf": "4h", "from": r["moment"] - 30 * day, "to": r["moment"]},
                key="w2",
            )[0],
            204,
        )
        self.assertNotIn(
            "2023-12-20", set(G.game(g["id"])["seen"])
        )  # a 4H view marks nothing
        self.problem(
            self.req(
                "POST",
                base,
                {"tf": "1h", "from": r["moment"] - day, "to": r["moment"] + day},
                key="w3",
            ),
            422,
            "invalid",
        )  # past the moment
        self.problem(
            self.req(
                "POST",
                base,
                {"tf": "1h", "from": r["moment"] - 200 * day, "to": r["moment"]},
                key="w4",
            ),
            422,
            "invalid",
        )  # more than any screen holds


class FoldSpeed(T.GamesBase):
    """A fresh review, 2026-11-21 (C1): the exam worked out over a unit's whole list for all six units on every mark, so a
    write cost time that grew with the square of the marks. The budget, written before the fix was measured: a cold read of
    a game of 100 days, 35 marks a unit a day on its six units, under 2,000 ms."""

    def test_a_game_of_a_hundred_days_of_marks_reads_within_its_budget(self):
        import json
        import os
        import time

        import simulator_events as E

        g, _ = self.create("Long played")
        path = os.path.join(G.ROOT, g["id"], "events.jsonl")
        n, lines = 1, []

        def ev(type_, data):
            nonlocal n
            n += 1
            lines.append(
                json.dumps(
                    {
                        "n": n,
                        "id": f"e{n}_long",
                        "type": type_,
                        "v": 1,
                        "at": 1_800_000_000_000 + n,
                        "berlin": "2027-01-15T09:00:00+01:00",
                        "key": f"long-{n}",
                        "data": data,
                    }
                )
            )

        ev("game.locked", {})
        import simulator_rounds as S

        tfs = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"]
        for day in range(
            100
        ):  # a real day's 35 marks a unit: 5 checkpoints, 7 timeframes each, every mark its own
            date = time.strftime("%Y-%m-%d", time.gmtime(1_600_000_000 + day * 86400))
            ev("round.dealt", {"kind": "blind", "coin": "BTC", "date": date})
            rid = f"r{n}"
            start = S.day_bounds(date)[0]
            for c in range(5):
                if c:
                    ev("round.moved", {"round": rid, "to": start + c * 3600000})
                for unit in UNITS:
                    for tf in tfs:
                        ev(
                            "round.read",
                            {
                                "round": rid,
                                "unit": unit,
                                "tf": tf,
                                "shown": "a reading",
                                "verdict": "right",
                                "note": "",
                            },
                        )
        with open(path, "a", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
        E._STATE.clear()
        G._FOLD.clear()
        t0 = time.perf_counter()
        got = G.game(g["id"])
        ms = (time.perf_counter() - t0) * 1000
        self.assertEqual(got["level"], 2)
        self.assertEqual(
            len(got["marks"]["ema"]), 3500
        )  # every mark counted: 100 days of 35
        self.assertLess(ms, 2000, f"a cold read of 100 days of marks: {ms:.0f} ms")

    def test_the_folds_tally_and_the_exam_window_always_agree(self):
        import random

        import simulator_rounds as S

        rng = random.Random(7)
        for case in range(3000):
            marks, days = [], []
            rounds = [f"r{i}" for i in range(rng.randint(1, 9))]
            for _ in range(rng.randint(0, 60)):
                rid = rounds[
                    min(len(rounds) - 1, int(rng.random() ** 0.4 * len(rounds)))
                ]  # mostly the newest, now and then an older one
                m = ["right" if rng.random() < 0.93 else "wrong", rid, "1h"]
                marks.append(m)
                S.tally(days, m)
                for pct in (90, 100):
                    self.assertEqual(
                        S.day_tally_holds(days, pct),
                        S.unit_passes(marks, pct),
                        (case, pct, marks),
                    )
