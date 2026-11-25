"""What the Simulator's pages are given (docs/simulator-design.md, The three pages. the old plan (git 118643b9^), phase 4).

The first page's row of a simulation, a day's number, the market and the date once a day is done, the windows and the
chart layers a new simulation is made with, and a saved day edited with the earlier one kept. On the made up history
of tests/fixtures/known-history.js. Run with: npm run test:server"""

import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_day as TD
import test_simulator_plan as TP

import simulator_courses as C


class PagesBase(TD.DayBase):
    def listed(self, cid=None):
        cid = cid or self.c["id"]
        return [
            x
            for x in self.req("GET", "/api/v1/courses")[2]["courses"]
            if x["id"] == cid
        ][0]


class TheFirstPagesRow(PagesBase):
    def test_a_new_simulation_has_its_style_and_its_first_day_to_trade(self):
        c, _ = self.create("Fresh", style="scalp")
        row = self.listed(c["id"])
        self.assertEqual(
            (row["style"], row["days"], row["trades"], row["passes"], row["R"]),
            ("scalp", 0, 0, 0, None),
        )
        self.assertEqual((row["open"], row["next"]), (None, 1))

    def test_an_open_day_is_the_one_to_continue_and_says_whether_a_position_is_placed(
        self,
    ):
        c, r, d = self.day("taken")
        row = self.listed()
        self.assertEqual(row["open"], {"id": r["id"], "n": 1, "placed": False})
        self.assertEqual(row["days"], 0, "a day still open is not a day traded")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        self.plan("p1", "long", base - 0.35, base - 0.6, base + 0.25, 420)
        self.assertEqual(self.listed()["open"], {"id": r["id"], "n": 1, "placed": True})

    def test_the_days_the_trades_the_passes_and_the_result_count_what_he_ended(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.9, 420)
        self.cancel(
            self.pid(got), "Too early.", 420, "x1"
        )  # a plan cancelled is not a trade
        self.submit(self.pid(got), "s1")
        st, _, got = self.plan("p2", "long", base - 0.35, base - 0.6, base + 0.25, 420)
        got = self.to(720, "m2")
        self.assertEqual(got["positions"][1]["result"]["exit"], "target")
        self.submit(self.pid(got), "s2")
        self.to(1380 - 1, "m3")
        self.post("/end", {}, "e1")
        row = self.listed()
        self.assertEqual((row["days"], row["trades"], row["passes"]), (1, 1, 0))
        self.assertAlmostEqual(row["R"], got["positions"][1]["result"]["R"], places=2)
        self.assertEqual((row["open"], row["next"]), (None, 2))
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{c['id']}")[2]["R"],
            row["R"],
            "the simulation's own answer says the same",
        )

    def test_a_day_passed_counts_as_a_pass_and_a_day_set_aside_as_nothing(self):
        c, r, d = self.day("near")
        self.to(900, "m1")
        self.post("/end", {"why": "Nothing."}, "e1")
        nxt = [
            x for x in self.known["days"] if x["coin"] == "BTC" and x["kind"] == "near"
        ][2]
        self.days("BTC", [TP.date_of(nxt)])
        st, _, r2 = self.deal(c["id"], "d2")
        self.assertEqual((st, r2["n"]), (201, 2))
        self.req(
            "POST", f"/api/v1/courses/{c['id']}/rounds/{r2['id']}/known", {}, key="k1"
        )
        row = self.listed()
        self.assertEqual(
            (row["days"], row["trades"], row["passes"], row["R"]), (1, 0, 1, None)
        )
        self.assertEqual(
            (row["open"], row["next"]),
            (None, 2),
            "the day set aside gave its number back",
        )

    def test_a_second_day_is_not_dealt_beside_an_open_one(self):
        c, r, d = self.day("taken")
        nxt = [
            x for x in self.known["days"] if x["coin"] == "BTC" and x["kind"] == "taken"
        ][2]
        self.days("BTC", [TP.date_of(nxt)])
        # asked directly: the rounds tests' own deal ends a day they left open before it deals
        st, _, got = self.req(
            "POST", f"/api/v1/courses/{c['id']}/rounds", {"kind": "blind"}, key="d2"
        )
        self.assertEqual(
            (st, self.kind(got)),
            (409, "day-open"),
            "no other day opens beside one left open",
        )
        self.assertEqual(got["day"], r["id"], "and the answer says which one")


class TheDaysNumberAndItsName(PagesBase):
    def test_a_day_has_its_number_and_names_its_market_and_date_only_once_it_is_done(
        self,
    ):
        c, r, d = self.day("near")
        self.assertEqual(r["n"], 1)
        self.assertNotIn("coin", r)
        self.assertNotIn("date", r)
        got = self.to(1380 - 1, "m1")
        self.assertNotIn("coin", got, "at its last minute and not ended: still hidden")
        st, _, got = self.post("/end", {"why": "Nothing."}, "e1")
        self.assertEqual((got["coin"], got["date"]), ("BTC", TP.date_of(d)))

    def test_a_day_set_aside_never_names_its_market(self):
        c, r, d = self.day("near")
        st, _, got = self.post("/known", {}, "k1")
        self.assertNotIn("coin", got)
        self.assertNotIn("date", got)


class ANewSimulation(PagesBase):
    def test_it_starts_with_every_window_on_and_rsi_sr_channels_and_volume_off(self):
        c, _ = self.create("Defaults")
        cfg = C.course(c["id"])["config"]
        self.assertEqual(
            cfg["windows"]["checkpoints"],
            [
                "asia",
                "london",
                "after_london",
                "ny_am",
                "ny_midday",
                "ny_pm",
                "after_ny_pm",
            ],
        )
        for off in ("rsi", "sr_channels", "volume"):
            self.assertNotIn(off, cfg["chart"]["indicators"])
        self.assertIn("fvg", cfg["chart"]["indicators"])

    def test_the_windows_and_the_chart_layers_he_picks_are_kept(self):
        body = {
            "name": "Picked",
            "style": "day",
            "sessions": ["london", "ny_am"],
            "indicators": ["structure", "fvg", "rsi"],
        }
        st, _, c = self.req("POST", "/api/v1/courses", body, key="new-1")
        self.assertEqual(st, 201, c)
        cfg = C.course(c["id"])["config"]
        self.assertEqual(
            (cfg["windows"]["checkpoints"], cfg["chart"]["indicators"]),
            (["london", "ny_am"], ["structure", "fvg", "rsi"]),
        )
        body["indicators"] = ["macd"]
        st, _, got = self.req(
            "POST", "/api/v1/courses", {**body, "name": "Bad layer"}, key="new-2"
        )
        self.assertEqual((st, self.kind(got)), (422, "invalid"))
        st, _, got = self.req(
            "POST",
            "/api/v1/courses",
            {"name": "No window", "sessions": []},
            key="new-3",
        )
        self.assertEqual((st, self.kind(got)), (422, "invalid"))

    def test_a_simulation_made_before_keeps_the_five_windows_it_was_made_with(self):
        import json
        import os

        c, _ = self.create("Older windows")
        path = os.path.join(C.ROOT, c["id"], "events.jsonl")
        with open(path, encoding="utf-8") as f:
            first = json.loads(f.read().splitlines()[0])
        first["data"]["config"]["windows"]["checkpoints"] = [
            "london",
            "after_london",
            "ny_am",
            "ny_midday",
            "ny_pm",
        ]
        with open(path, "w", encoding="utf-8", newline=chr(10)) as f:
            f.write(json.dumps(first) + chr(10))
        self.assertEqual(len(C.course(c["id"])["config"]["windows"]["checkpoints"]), 5)


class ASavedDayEdited(PagesBase):
    def test_the_reason_of_a_saved_day_is_changed_and_the_earlier_one_is_kept(self):
        c, r, d = self.day("near")
        self.to(900, "m1")
        self.post("/end", {"why": "Nothing came back to a level."}, "e1")
        st, _, got = self.post(
            "/edit",
            {
                "why": "It never took the Asia low, so there was nothing to trade against."
            },
            "ed1",
        )
        self.assertEqual(st, 200, got)
        self.assertEqual(
            got["why"],
            "It never took the Asia low, so there was nothing to trade against.",
        )
        self.assertEqual(
            [x["why"] for x in got["earlier"]],
            ["Nothing came back to a level."],
            "the first version is kept",
        )
        st, h, _ = self.post(
            "/edit",
            {
                "why": "It never took the Asia low, so there was nothing to trade against."
            },
            "ed1",
        )
        self.assertEqual(h.get("Idempotent-Replayed"), "true")
        st, _, got = self.post("/edit", {"why": "  "}, "ed2")
        self.assertEqual((st, self.kind(got)), (422, "invalid"))
        st, _, got = self.post(
            "/edit",
            {
                "why": "It never took the Asia low, so there was nothing to trade against."
            },
            "ed3",
        )
        self.assertEqual((st, self.kind(got)), (409, "nothing-changed"))

    def test_only_a_day_he_ended_is_edited(self):
        c, r, d = self.day("near")
        st, _, got = self.post("/edit", {"why": "Too soon."}, "ed1")
        self.assertEqual((st, self.kind(got)), (409, "day-open"))
        self.post("/known", {}, "k1")
        st, _, got = self.post("/edit", {"why": "Set aside."}, "ed2")
        self.assertEqual((st, self.kind(got)), (409, "day-over"))


class Speed(PagesBase):
    def test_the_first_page_with_a_simulation_of_500_days_stays_inside_its_budget(self):
        import time

        import simulator_blind as B
        import simulator_rounds as S
        import test_simulator_positions as TPos

        B.minutes = TPos.DayBase.flat(1.0)
        S.TODAY = lambda: "2026-06-01"
        dates, t = [], TP.TR.utc(2022, 1, 3, 0)
        while len(dates) < 500:
            day = time.gmtime(t / 1000)
            if day.tm_wday < 5:
                dates.append(time.strftime("%Y-%m-%d", day))
            t += 86400000
        self.days("BTC", dates)
        c, _ = self.create("Five hundred")
        # the days written straight into its log, as the server writes them: only the reading is timed here
        for i in range(500):
            C._write(
                c["id"],
                f"d{i}",
                "round.dealt",
                {"kind": "blind", "coin": "BTC", "date": dates[i]},
            )
            C._write(
                c["id"],
                f"e{i}",
                "round.ended",
                {"round": f"r{2 + 2 * i}", "why": "Nothing."},
            )
        C._FOLD.clear()
        t0 = time.perf_counter()
        st, _, got = self.req("GET", "/api/v1/courses")
        cold = (time.perf_counter() - t0) * 1000
        t0 = time.perf_counter()
        self.req("GET", "/api/v1/courses")
        warm = (time.perf_counter() - t0) * 1000
        row = got["courses"][0]
        self.assertEqual((row["days"], row["passes"], row["next"]), (500, 500, 501))
        self.assertLess(cold, 400, f"the first page read cold in {cold:.0f} ms")
        self.assertLess(warm, 60, f"and again in {warm:.0f} ms")


if __name__ == "__main__":
    unittest.main()
