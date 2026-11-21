"""Level 1, the tools (docs/simulator-level1-plan.md step 4, server side).

At a round's checkpoint the trader marks each unit's reading right or wrong. A mark is kept with the reading as it was shown,
at the round's moment the server keeps (never one the page sends). A unit passes on its last 20 readings at the game's
facts_pct, and level 2 opens once every unit of level 1 has passed. Run with: npm run test:server"""

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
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
