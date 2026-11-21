"""Level 2, reading (docs/simulator-level2-plan.md). Step 1: the server's checkpoints and his read at each of them."""

import json
import os
import subprocess
import unittest

import test_server  # noqa: F401  (first: it points the server at a temporary data folder)
import test_simulator_rounds as TR

import simulator_games as G
import simulator_rounds as S

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# winter, summer, the US ahead of Europe in March and Europe ahead of the US in October, and both change days
DATES = [
    "2026-01-15",
    "2026-07-15",
    "2026-03-10",
    "2026-03-08",
    "2026-03-29",
    "2026-10-28",
    "2026-10-25",
    "2026-11-01",
]
KEYS = ["london", "after_london", "ny_am", "ny_midday", "ny_pm"]
SESS = {
    "london": "London",
    "after_london": "Out1",
    "ny_am": "NYAM",
    "ny_midday": "Out2",
    "ny_pm": "NYPM",
}


def page_checkpoints():
    """The page's checkpoints (web/killzones.js, loaded after engine/market.js as the page loads it), from node."""
    script = (
        "globalThis.NexusMarket=require('./engine/market.js');require('./web/killzones.js');"
        f"const D={json.dumps(DATES)};const out={{}};"
        "for(const d of D){const [y,m,dd]=d.split('-').map(Number);"
        "const day=globalThis.NexusKillzones.day(Date.UTC(y,m-1,dd,11));"
        "out[d]=Object.fromEntries(day.map(w=>[w.sess,w.start]));}"
        "console.log(JSON.stringify(out));"
    )
    r = subprocess.run(
        ["node", "-e", script],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=60,
        stdin=subprocess.DEVNULL,
    )
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


class Checkpoints(unittest.TestCase):
    def test_the_servers_checkpoints_equal_the_pages_on_every_clock_date(self):
        page = page_checkpoints()
        for date in DATES:
            got = S.checkpoints(date, KEYS)
            self.assertEqual([k for k, _ in got], KEYS, date)
            for key, at in got:
                self.assertEqual(at, page[date][SESS[key]], (date, key))

    def test_only_the_games_checkpoints_in_its_order(self):
        got = S.checkpoints("2026-01-15", ["ny_am", "london"])
        self.assertEqual(
            [k for k, _ in got], ["london", "ny_am"]
        )  # the day's order, whatever the config's
        self.assertEqual(S.checkpoints("2026-01-15", []), [])

    def test_london_opens_at_eight_berlin_in_winter(self):
        (key, at), *_ = S.checkpoints("2026-01-15", ["london"])
        self.assertEqual(
            at, S.day_bounds("2026-01-15")[0] + 3600000
        )  # 07:00 is the day's start, London one hour later


UNITS = list(S.UNITS)
H = 3600000


class LeansBase(TR.RoundsBase):
    """The helpers: a game on level 2 (five days of right marks written through the server's own writer), a day dealt on it.
    No test of its own."""

    def setUp(self):
        super().setUp()
        self.days("BTC", ["2024-01-15", "2024-01-16", "2024-01-17"])
        import simulator_blind as B

        # every day has a price at 07:00 unless a test says otherwise: one minute before the asked end (the server's own
        # minutes would open the candle store, which a test never fills)
        self.B, self.saved_minutes = B, B.minutes
        G._PRICES.clear()  # prices read from one test's made-up history are never another test's
        B.minutes = lambda coin, frm, to: [[to - 120000, 1.0, 1.0, 1.0, 1.0, 1.0]]

    def tearDown(self):
        self.B.minutes = self.saved_minutes
        super().tearDown()

    def level2(self, name="Reading"):
        g = self.locked(name)
        gid = g["id"]
        for i, date in enumerate(
            ["2023-06-05", "2023-06-06", "2023-06-07", "2023-06-08", "2023-06-09"]
        ):
            G._write(
                gid,
                f"l2-deal-{i}",
                "round.dealt",
                {"kind": "blind", "coin": "BTC", "date": date},
            )
            rid = (
                f"r{G.LOG.last_n(gid)}"
                if hasattr(G.LOG, "last_n")
                else max(G.game(gid)["rounds"], key=lambda r: int(r[1:]))
            )
            for unit in UNITS:
                for tf in ("5m", "15m", "1h", "4h"):
                    G._write(
                        gid,
                        f"l2-{i}-{unit}-{tf}",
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
        self.assertEqual(G.game(gid)["level"], 2)
        return g

    def deal_one(self, g, key="d1"):
        st, _, r = self.deal(g["id"], key)
        self.assertEqual(st, 201, r)
        return r

    def lean(self, g, r, key, **body):
        data = {
            "side": "up",
            "sure": 2,
            "words": "The weekly is up, the daily pulled back into its gap.",
            "at": r["moment"],
        }
        data.update(body)
        return self.req(
            "POST", f"/api/v1/games/{g['id']}/rounds/{r['id']}/leans", data, key=key
        )

    def move(self, g, r, to, key):
        return self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{r['id']}/moves",
            {"to": to},
            key=key,
        )

    def stops(self, r):
        cps = [
            at
            for _, at in S.checkpoints(
                G.game(self.gid)["rounds"][r["id"]]["date"],
                ["london", "after_london", "ny_am", "ny_midday", "ny_pm"],
            )
        ]
        return [r["moment"]] + cps


class Leans(LeansBase):
    def test_a_read_is_kept_as_given_and_a_reload_shows_it(self):
        g = self.level2()
        r = self.deal_one(g)
        st, _, body = self.lean(g, r, "a1", side="down", sure=3)
        self.assertEqual(st, 201, body)
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        self.assertEqual(got["level"], 2)
        self.assertEqual(
            [(x["at"], x["side"], x["sure"]) for x in got["leans"]],
            [(r["moment"], "down", 3)],
        )
        self.assertEqual(
            got["leans"][0]["words"],
            "The weekly is up, the daily pulled back into its gap.",
        )
        self.assertEqual(got["stops"][0], r["moment"])  # 07:00, then the checkpoints
        self.assertEqual(len(got["stops"]), 6)

    def test_one_read_a_stop_and_the_same_key_replays(self):
        g = self.level2()
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        st, h, _ = self.lean(g, r, "a1")
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        st, _, body = self.lean(g, r, "a2", side="down")
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "already-leaned"))

    def test_the_words_are_needed_at_seven_and_the_side_and_sure_must_be_the_games(
        self,
    ):
        g = self.level2()
        r = self.deal_one(g)
        for key, bad in (
            ("b1", {"words": "  "}),
            ("b2", {"side": "long"}),
            ("b3", {"sure": 4}),
            ("b4", {"sure": 0}),
            ("b5", {"sure": "2"}),
            ("b6", {"words": "x" * 1001}),
        ):
            st, _, body = self.lean(g, r, key, **bad)
            self.assertEqual(st, 422, (bad, body))

    def test_the_step_waits_for_his_read_and_stops_at_each_checkpoint(self):
        g = self.level2()
        self.gid = g["id"]
        r = self.deal_one(g)
        stops = self.stops(r)
        st, _, body = self.move(g, r, stops[0] + 5 * 60000, "m1")
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (409, "read-first")
        )  # 07:00 not read yet
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        st, _, body = self.move(g, r, stops[1] + 60000, "m2")
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (409, "read-first")
        )  # past London, not read
        self.assertEqual(self.move(g, r, stops[1], "m3")[0], 200)  # to London itself
        r2 = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        st, _, body = self.lean(
            g, r2, "a2", words=""
        )  # a checkpoint's words may be empty
        self.assertEqual(st, 201, body)
        self.assertEqual(self.move(g, r, stops[1] + 60000, "m4")[0], 200)

    def test_a_read_only_at_a_stop_and_at_the_moment_the_day_is_at(self):
        g = self.level2()
        self.gid = g["id"]
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        self.assertEqual(self.move(g, r, r["moment"] + 30 * 60000, "m1")[0], 200)
        st, _, body = self.lean(g, r, "a2", at=r["moment"] + 30 * 60000)
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (409, "not-a-checkpoint")
        )
        st, _, body = self.lean(g, r, "a3", at=r["moment"])
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "moment-moved"))

    def test_no_read_below_level_2_nor_on_a_day_dealt_on_level_1(self):
        g = self.locked("Tools")
        r = self.deal_one(g, "early")
        st, _, body = self.lean(g, r, "a1")
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "level-1-day"))
        # the game reaches level 2: the day dealt before keeps level 1's screen, its moves free
        for i, date in enumerate(
            ["2023-06-05", "2023-06-06", "2023-06-07", "2023-06-08", "2023-06-09"]
        ):
            G._write(
                g["id"],
                f"x-deal-{i}",
                "round.dealt",
                {"kind": "blind", "coin": "BTC", "date": date},
            )
            rid = max(G.game(g["id"])["rounds"], key=lambda x: int(x[1:]))
            for unit in UNITS:
                for tf in ("5m", "15m", "1h", "4h"):
                    G._write(
                        g["id"],
                        f"x-{i}-{unit}-{tf}",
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
        self.assertEqual(G.game(g["id"])["level"], 2)
        st, _, body = self.lean(g, r, "a2")
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "level-1-day"))
        self.assertEqual(self.move(g, r, r["end"], "m1")[0], 200)
        self.assertEqual(
            self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]["level"], 1
        )

    def test_a_day_over_takes_no_read(self):
        g = self.level2()
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        G._write(
            g["id"], "skip", "round.moved", {"round": r["id"], "to": r["end"]}
        )  # as if every stop was read
        st, _, body = self.lean(g, r, "a2", at=r["end"])
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "day-over"))


class LeansAfterReview(LeansBase):
    """A fresh review of step 1, 2026-11-21: B1 the fold took reads the API refuses, B2 a level 2 day with no price at 07:00
    could not be left, N1 a mark did not wait for the read, N3 N5 cases untested."""

    def test_the_fold_passes_over_every_read_the_api_would_refuse(self):
        g = self.level2()
        r = self.deal_one(g)
        start = r["moment"]
        for i, bad in enumerate(
            (
                {"side": "long", "sure": 2, "words": "a plan"},
                {"side": "up", "sure": 9, "words": "a plan"},
                {"side": "up", "sure": 0, "words": "a plan"},
                {"side": "up", "sure": True, "words": "a plan"},
                {"side": "up", "sure": "2", "words": "a plan"},
                {"side": "up", "sure": 2, "words": {}},
                {"side": "up", "sure": 2, "words": "x" * 1001},
                {"side": "up", "sure": 2, "words": "   "},  # 07:00 needs the plan
                {"side": "up", "sure": 2},
            )
        ):
            G._write(
                g["id"],
                f"bad-{i}",
                "round.leaned",
                {"round": r["id"], "at": start, **bad},
            )
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        self.assertEqual(got["leans"], [])
        st, _, body = self.move(g, r, start + 60000, "m1")
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "read-first"))

    def test_a_day_with_no_price_at_seven_may_end_without_reads_and_another_with_one_may_not(
        self,
    ):
        import simulator_blind as B

        g = self.level2()
        r = self.deal_one(g)
        saved = B.minutes
        try:
            B.minutes = (
                lambda *a, **k: []
            )  # no minute before 07:00: the day cannot be shown
            st, _, body = self.move(g, r, r["moment"] + 60000, "m1")
            self.assertEqual(
                st, 409, body
            )  # only its end, never a step into a day without a read
            self.assertEqual(self.move(g, r, r["end"], "m2")[0], 200)
        finally:
            B.minutes = saved
        r2 = self.deal_one(g, "d2")
        st, _, body = self.move(g, r2, r2["end"], "m3")
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "read-first"))

    def test_a_mark_waits_for_the_read_at_a_level_2_checkpoint(self):
        g = self.level2()
        self.gid = g["id"]
        r = self.deal_one(g)
        stops = self.stops(r)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        self.assertEqual(self.move(g, r, stops[1], "m1")[0], 200)
        mark = {
            "unit": "structure",
            "tf": "15m",
            "shown": "15m structure is up.",
            "verdict": "right",
            "at": stops[1],
        }
        st, _, body = self.req(
            "POST", f"/api/v1/games/{g['id']}/rounds/{r['id']}/reads", mark, key="k1"
        )
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "read-first"))
        self.assertEqual(
            self.lean(g, {**r, "moment": stops[1]}, "a2", words="")[0], 201
        )
        self.assertEqual(
            self.req(
                "POST",
                f"/api/v1/games/{g['id']}/rounds/{r['id']}/reads",
                mark,
                key="k2",
            )[0],
            201,
        )

    def test_a_move_over_two_unread_stops_and_the_last_stop_to_2359(self):
        g = self.level2()
        self.gid = g["id"]
        r = self.deal_one(g)
        stops = self.stops(r)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        st, _, body = self.move(
            g, r, stops[3] + 60000, "m1"
        )  # over London and After London, both unread
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "read-first"))
        st, _, body = self.move(
            g, r, stops[3] + 60000, "m1"
        )  # the same key after a refusal: refused again, nothing kept
        self.assertEqual(st, 409, body)
        for i, s in enumerate(stops[1:], 1):
            self.assertEqual(self.move(g, r, s, f"to{i}")[0], 200)
            if i < len(stops) - 1:
                self.assertEqual(
                    self.lean(g, {**r, "moment": s}, f"r{i}", words="")[0], 201
                )
        st, _, body = self.move(g, r, r["end"], "last")  # NY PM not read yet
        self.assertEqual((st, body["type"].rsplit("/", 1)[-1]), (409, "read-first"))
        self.assertEqual(
            self.lean(g, {**r, "moment": stops[-1]}, "rl", words="")[0], 201
        )
        self.assertEqual(self.move(g, r, r["end"], "last2")[0], 200)

    def test_when_the_clocks_differ_london_opens_at_seven_and_is_the_days_plan(self):
        g = self.level2()
        rnd = {"date": "2026-03-10", "end": S.day_bounds("2026-03-10")[1]}
        got = S.stops(G.game(g["id"]), rnd)
        self.assertEqual(got[0], S.day_bounds("2026-03-10")[0])
        self.assertEqual(
            len(got), 5
        )  # London opens at 07:00 Berlin that week: one read, the plan
        self.assertEqual(
            len(
                S.stops(
                    G.game(g["id"]),
                    {"date": "2026-01-15", "end": S.day_bounds("2026-01-15")[1]},
                )
            ),
            6,
        )


class Predictions(LeansBase):
    """Step 2: the mirror's prediction is written at each stop before his read, never shown before it."""

    def setUp(self):
        super().setUp()
        import simulator_mirror as M

        self.M, self.saved_facts = M, M.facts_at
        # the facts at a stop: the 1H EMA's side flips every hour, the rest stays the same
        M.facts_at = lambda coin, at, price=None: {
            "1h": {
                "ema": {"state": "up" if (at // 3600000) % 2 else "down"},
                "swing": {"bias": "up"},
                "internal": {"state": "up"},
            }
        }

    def tearDown(self):
        self.M.facts_at = self.saved_facts
        super().tearDown()

    def events(self, gid, type_):
        return [e for e in G.LOG.read(gid)["events"] if e["type"] == type_]

    def test_the_prediction_is_written_at_the_deal_and_shown_only_after_his_read(self):
        g = self.level2()
        r = self.deal_one(g)
        pred = self.events(g["id"], "round.predicted")
        self.assertEqual(
            [(e["data"]["round"], e["data"]["at"]) for e in pred],
            [(r["id"], r["moment"])],
        )
        self.assertEqual(r.get("predictions"), [])  # the deal's answer never holds it
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        self.assertEqual(got["predictions"], [])
        self.assertNotIn('"p"', __import__("json").dumps(got))
        st, _, body = self.lean(g, r, "a1")
        self.assertEqual(st, 201, body)
        self.assertEqual(body["prediction"]["at"], r["moment"])
        self.assertIn(body["prediction"]["side"], S.SIDES)
        self.assertEqual(body["prediction"]["basis"], "shares")  # no earlier read yet
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        self.assertEqual([x["at"] for x in got["predictions"]], [r["moment"]])

    def test_a_move_that_lands_on_a_stop_writes_its_prediction_and_others_do_not(self):
        g = self.level2()
        self.gid = g["id"]
        r = self.deal_one(g)
        stops = self.stops(r)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        self.assertEqual(self.move(g, r, stops[1] - 5 * 60000, "m1")[0], 200)
        self.assertEqual(len(self.events(g["id"], "round.predicted")), 1)
        self.assertEqual(self.move(g, r, stops[1], "m2")[0], 200)
        self.assertEqual(
            [e["data"]["at"] for e in self.events(g["id"], "round.predicted")],
            [stops[0], stops[1]],
        )

    def test_every_read_has_its_prediction_written_before_it(self):
        g = self.level2()
        self.gid = g["id"]
        r = self.deal_one(g)
        stops = self.stops(r)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        # a stop reached without its prediction (a crash between the move and the prediction): the read writes it first
        G._write(g["id"], "raw-move", "round.moved", {"round": r["id"], "to": stops[1]})
        self.assertEqual(
            self.lean(g, {**r, "moment": stops[1]}, "a2", words="")[0], 201
        )
        evs = G.LOG.read(g["id"])["events"]
        for e in evs:
            if e["type"] == "round.leaned":
                before = [
                    x
                    for x in evs
                    if x["type"] == "round.predicted"
                    and x["n"] < e["n"]
                    and x["data"]["round"] == e["data"]["round"]
                    and x["data"]["at"] == e["data"]["at"]
                ]
                self.assertEqual(len(before), 1, e)

    def test_a_prediction_after_the_read_is_never_kept(self):
        g = self.level2()
        r = self.deal_one(g)
        G.LOG.read(g["id"])["events"]
        # the deal predicted 07:00. A second one written after the read (a hand edit) is passed over
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        G._write(
            g["id"],
            "late",
            "round.predicted",
            {
                "round": r["id"],
                "at": r["moment"],
                "facts": {},
                "p": {"up": 1, "down": 0, "neither": 0},
                "side": "up",
                "basis": "shares",
                "near": [],
            },
        )
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        self.assertEqual(len(got["predictions"]), 1)

    def test_no_facts_still_predicts_and_says_so(self):
        self.M.facts_at = lambda coin, at, price=None: None
        g = self.level2()
        r = self.deal_one(g)
        st, _, body = self.lean(g, r, "a1")
        self.assertEqual((st, body["prediction"]["basis"]), (201, "no facts"))

    def test_it_learns_his_reads_and_only_from_reads_given_before(self):
        g = self.level2()
        self.gid = g["id"]
        last = None
        for d, key in enumerate(("d1", "d2", "d3")):
            self.days("BTC", [f"2024-02-0{5 + d}"])
            r = self.deal_one(g, key)
            for i, s in enumerate(self.stops(r)):
                if i:
                    self.assertEqual(self.move(g, r, s, f"{key}-m{i}")[0], 200)
                side = "up" if (s // 3600000) % 2 else "down"  # he follows the 1H EMA
                st, _, body = self.lean(
                    g,
                    {**r, "moment": s},
                    f"{key}-a{i}",
                    side=side,
                    words="plan" if not i else "",
                )
                self.assertEqual(st, 201, body)
                last = (body["prediction"], side)
            self.assertEqual(self.move(g, r, r["end"], f"{key}-end")[0], 200)
        pred, side = last
        self.assertEqual(pred["basis"], "neighbours")
        self.assertEqual(pred["side"], side)
        self.assertNotIn(
            "mirror", self.req("GET", f"/api/v1/games/{g['id']}")[2]
        )  # his rows stay on the server


class PredictionsAfterReview(Predictions):
    """A fresh review of step 2, 2026-11-21: B1 nothing guarded that a prediction is made from earlier reads only, N1 the
    price, N2 a failed tool, N3 the server's keys, N4 a replayed read."""

    # the parent's tests run once, in the parent (a subclass would run them again)
    test_the_prediction_is_written_at_the_deal_and_shown_only_after_his_read = None
    test_a_move_that_lands_on_a_stop_writes_its_prediction_and_others_do_not = None
    test_every_read_has_its_prediction_written_before_it = None
    test_a_prediction_after_the_read_is_never_kept = None
    test_no_facts_still_predicts_and_says_so = None
    test_it_learns_his_reads_and_only_from_reads_given_before = None

    def test_every_stored_prediction_is_the_vote_over_the_reads_given_before_it(self):
        import simulator_mirror as M

        g = self.level2()
        self.gid = g["id"]
        for d, key in enumerate(("e1", "e2", "e3")):
            self.days("BTC", [f"2024-02-1{2 + d}"])
            r = self.deal_one(g, key)
            for i, s in enumerate(self.stops(r)):
                if i:
                    self.assertEqual(self.move(g, r, s, f"{key}-m{i}")[0], 200)
                side = ("up", "down", "neither")[(i + d) % 3]
                self.assertEqual(
                    self.lean(
                        g,
                        {**r, "moment": s},
                        f"{key}-a{i}",
                        side=side,
                        words="plan" if not i else "",
                    )[0],
                    201,
                )
            self.assertEqual(self.move(g, r, r["end"], f"{key}-end")[0], 200)
        evs = G.LOG.read(g["id"])["events"]
        preds = {
            (e["data"]["round"], e["data"]["at"]): e
            for e in evs
            if e["type"] == "round.predicted"
        }
        checked = 0
        for e in evs:
            if e["type"] != "round.predicted":
                continue
            rows = []  # the reads given before this prediction, each with the facts its own prediction saw
            for x in evs:
                if x["type"] == "round.leaned" and x["n"] < e["n"]:
                    p = preds[(x["data"]["round"], x["data"]["at"])]
                    if p["data"]["basis"] != "no facts":
                        rows.append(
                            [
                                p["data"]["facts"],
                                x["data"]["side"],
                                x["data"]["round"],
                                x["data"]["at"],
                            ]
                        )
            want = M.predict(rows, e["data"]["facts"])
            self.assertEqual({k: e["data"][k] for k in want}, want, e["data"]["at"])
            checked += 1
        self.assertEqual(checked, 18)

    def test_the_price_at_the_moment_goes_to_the_tool(self):
        seen = []
        self.M.facts_at = lambda coin, at, price=None: seen.append((at, price)) or {}
        g = self.level2()
        r = self.deal_one(g)
        self.assertEqual(
            seen, [(r["moment"], 1.0)]
        )  # the base's minute before the moment closed at 1.0

    def test_a_tool_that_fails_writes_nothing_at_a_move_and_no_facts_before_the_read(
        self,
    ):
        def fail(coin, at, price=None):
            raise self.M.FactsFailed("node is missing")

        self.M.facts_at = fail
        g = self.level2()
        r = self.deal_one(g)
        self.assertEqual(
            self.events(g["id"], "round.predicted"), []
        )  # nothing kept for good at the deal
        st, _, body = self.lean(g, r, "a1")
        self.assertEqual((st, body["prediction"]["basis"]), (201, "no facts"))
        evs = G.LOG.read(g["id"])["events"]
        self.assertLess(
            next(e["n"] for e in evs if e["type"] == "round.predicted"),
            next(e["n"] for e in evs if e["type"] == "round.leaned"),
        )

    def test_a_tool_that_fails_once_is_asked_again_at_the_read(self):
        calls = []

        def once(coin, at, price=None):
            calls.append(at)
            if len(calls) == 1:
                raise self.M.FactsFailed("timeout")
            return {"1h": {"ema": {"state": "up"}}}

        self.M.facts_at = once
        g = self.level2()
        r = self.deal_one(g)
        st, _, body = self.lean(g, r, "a1")
        self.assertEqual(
            (st, body["prediction"]["basis"]), (201, "shares")
        )  # it had facts this time
        self.assertEqual(len(calls), 2)

    def test_a_client_can_never_use_the_servers_keys(self):
        g = self.level2()
        st, _, body = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds",
            {"kind": "blind"},
            key="server:predict|r9|1",
        )
        self.assertEqual(
            (st, body["type"].rsplit("/", 1)[-1]), (400, "idempotency-key-reserved")
        )

    def test_a_replayed_read_carries_its_prediction(self):
        g = self.level2()
        r = self.deal_one(g)
        first = self.lean(g, r, "a1")[2]
        st, h, again = self.lean(g, r, "a1")
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        self.assertEqual(again["prediction"], first["prediction"])

    def test_a_price_that_cannot_be_read_never_stops_the_day(self):
        """The second review, N8: the minutes raising (a broken candle store) failed the move after it was written, and
        every read at the stop after it."""
        g = self.level2()
        self.gid = g["id"]
        r = self.deal_one(g)
        stops = self.stops(r)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)

        def broken(coin, frm, to):
            raise OSError("the candle store is locked")

        self.B.minutes = broken
        seen = []
        self.M.facts_at = lambda coin, at, price=None: seen.append(price) or {}
        self.assertEqual(self.move(g, r, stops[1], "m1")[0], 200)
        self.assertEqual(
            self.lean(g, {**r, "moment": stops[1]}, "a2", words="")[0], 201
        )
        self.assertEqual(
            seen, [None]
        )  # no price: the tool reads each frame's own last close


if __name__ == "__main__":
    unittest.main()
