"""Level 3, deciding (docs/simulator-level3-plan.md). Step 1: take or skip. A position is placed at the price of the moment,
from the server's own minutes, its stop and target given on the chart's scale and kept in market prices. It is locked once
placed, one at a time, only on a day dealt on level 3. A skip at a checkpoint keeps his words. Run with: npm run test:server
"""

import datetime
import os

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_leans as TL

import simulator_events as E
import simulator_games as G
import simulator_rounds as S

HIS = ["up", "down", "up", "down", "up", "down"]
MIRROR = [
    "up",
    "down",
    "up",
    "down",
    "up",
    "neither",
]  # 5 of 6: within 5 points of his own 83 on repeats
AGAIN = ["up", "down", "up", "down", "neither", "down"]


def play_day(gid, date, sides, mirror, of=None):
    """A level 2 day written to the log as the server writes it: at each stop the prediction, then his read, then its end."""
    kind = {"kind": "repeat", "of": of} if of else {"kind": "blind"}
    key = f"d-{date}-{of}"
    G._write(gid, key, "round.dealt", {**kind, "coin": "BTC", "date": date})
    rid = f"r{G.LOG.event_of(gid, key)['n']}"
    g = G.game(gid)
    for i, at in enumerate(S.stops(g, g["rounds"][rid])):
        if i:
            G._write(gid, f"m-{rid}-{i}", "round.moved", {"round": rid, "to": at})
        p = {"up": 0.2, "down": 0.2, "neither": 0.2, mirror[i]: 0.6}
        G._write(
            gid,
            f"p-{rid}-{i}",
            "round.predicted",
            {
                "round": rid,
                "at": at,
                "facts": {"1h ema": "up"},
                "p": p,
                "side": mirror[i],
                "basis": "neighbours",
                "near": [],
                "reads": 0,
            },
        )
        G._write(
            gid,
            f"l-{rid}-{i}",
            "round.leaned",
            {
                "round": rid,
                "at": at,
                "side": sides[i],
                "sure": 2,
                "words": "plan" if not i else "",
            },
        )
    G._write(
        gid,
        f"e-{rid}",
        "round.moved",
        {"round": rid, "to": G.game(gid)["rounds"][rid]["end"]},
    )
    return rid


class Level3Base(TL.LeansBase):
    """A game on level 3: its log is built once a class (20 days and 8 that come back, about 560 events) and copied into
    each test's own game. The log holds no game id: the folder is the game. No test of its own."""

    TEMPLATE = None

    def setUp(self):
        super().setUp()
        self.B.minutes = self.flat(1.0)

    @staticmethod
    def flat(price, step=0.0005):
        """Every minute of the window that ended by its end, closing at `price`, its high a step above."""

        def rows(coin, frm, to):
            first = frm - frm % 60000
            return [
                [t, price, price + step, price, price, 1.0]
                for t in range(first, to - 60000 + 1, 60000)
            ]

        return rows

    def level3(self, name="Deciding"):
        g = self.level2(name)
        gid = g["id"]
        path = os.path.join(G.ROOT, gid, "events.jsonl")
        if Level3Base.TEMPLATE is None:
            first = {}
            for n in range(20):
                date = (
                    datetime.date(2023, 2, 6) + datetime.timedelta(days=n)
                ).isoformat()
                first[date] = play_day(gid, date, HIS, MIRROR)
            for date in sorted(first)[:8]:
                play_day(gid, date, AGAIN, MIRROR, of=first[date])
            with open(path, encoding="utf-8") as f:
                Level3Base.TEMPLATE = f.read()
        else:
            with open(path, "w", encoding="utf-8") as f:
                f.write(Level3Base.TEMPLATE)
            E._STATE.clear()
            G._FOLD.clear()
        self.assertEqual(G.game(gid)["level"], 3)
        return g

    def place(self, g, r, key, **body):
        data = {
            "side": "long",
            "stop": 99,
            "target": 102,
            "at": r["moment"],
        }  # on the chart's scale: the open reads 100
        data.update(body)
        return self.req(
            "POST", f"/api/v1/games/{g['id']}/rounds/{r['id']}/positions", data, key=key
        )

    def skip(self, g, r, key, **body):
        data = {"words": "No sweep of the Asia low yet.", "at": r["moment"]}
        data.update(body)
        return self.req(
            "POST", f"/api/v1/games/{g['id']}/rounds/{r['id']}/skips", data, key=key
        )

    def kind(self, body):
        return body["type"].rsplit("/", 1)[-1]


class Positions(Level3Base):
    def test_a_position_is_placed_at_the_moments_price_and_shown_on_the_charts_scale(
        self,
    ):
        g = self.level3()
        r = self.deal_one(g)
        self.assertEqual(r["level"], 3)
        self.assertEqual(
            self.lean(g, r, "a1")[0], 201
        )  # his plan at 07:00 first, as on level 2
        st, _, body = self.place(g, r, "p1")
        self.assertEqual(st, 201, body)
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        self.assertEqual(
            [(x["side"], x["entry"], x["stop"], x["target"]) for x in got["positions"]],
            [("long", 100.0, 99.0, 102.0)],
        )
        kept = G.game(g["id"])["rounds"][r["id"]]["positions"][
            0
        ]  # the base's minute closed at 1.0: the market's prices
        self.assertEqual(
            (kept["entry"], kept["stop"], kept["target"]), (1.0, 0.99, 1.02)
        )
        self.assertNotIn(
            "base", got["positions"][0]
        )  # the day's open price never leaves the server

    def test_a_decision_at_a_checkpoint_waits_for_his_read_there(self):
        # the page kept this order, the API did not (the review of the whole level 3, N7): his read first, then the
        # position or the skip, so the mirror's prediction and his read are never led by his own trade
        g = self.level3()
        r = self.deal_one(g)
        st, _, body = self.place(g, r, "p-early")
        self.assertEqual((st, self.kind(body)), (409, "read-first"), body)
        st, _, body = self.skip(g, r, "s-early")
        self.assertEqual((st, self.kind(body)), (409, "read-first"), body)
        self.assertEqual(G.game(g["id"])["rounds"][r["id"]].get("positions") or [], [])
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        st, _, body = self.place(g, r, "p-after")
        self.assertEqual(st, 201, body)

    def test_the_risk_and_the_target_are_said_in_r(self):
        g = self.level3()
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        self.place(g, r, "p1", side="short", stop=101, target=97)
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2][
            "positions"
        ][0]
        self.assertEqual((got["side"], got["target_r"]), ("short", 3.0))

    def test_a_position_that_cannot_be_is_refused_with_its_reason(self):
        g = self.level3()
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        for i, bad in enumerate(
            (
                {"side": "buy"},
                {"stop": 101},  # a long's stop above the entry
                {"target": 98},  # a long's target below it
                {"stop": 100},  # no risk
                {"side": "short"},  # the long's values for a short
                {"stop": "99"},
                {"target": True},
                {"stop": None},
                {"stop": -5},  # a price under zero
                {"side": "short", "stop": 101, "target": 0},
            )
        ):
            st, _, body = self.place(g, r, f"b{i}", **bad)
            self.assertEqual(st, 422, (bad, body))

    def test_one_position_at_a_time_and_none_at_another_moment(self):
        g = self.level3()
        self.gid = g["id"]
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        st, _, body = self.place(g, r, "p1", at=r["moment"] - 60000)
        self.assertEqual((st, self.kind(body)), (409, "moment-moved"))
        self.assertEqual(self.place(g, r, "p2")[0], 201)
        st, _, body = self.place(g, r, "p3", side="short", stop=101, target=98)
        self.assertEqual((st, self.kind(body)), (409, "position-open"))
        st, h, _ = self.place(
            g, r, "p2"
        )  # the same key: answered again, never a second position
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        self.assertEqual(len(G.game(g["id"])["rounds"][r["id"]]["positions"]), 1)

    def test_no_position_on_a_day_of_an_earlier_level_nor_with_no_price_now(self):
        g = self.level3()
        level2_day = next(
            rid for rid, x in G.game(g["id"])["rounds"].items() if x.get("level") == 2
        )
        st, _, body = self.req(
            "POST",
            f"/api/v1/games/{g['id']}/rounds/{level2_day}/positions",
            {
                "side": "long",
                "stop": 99,
                "target": 102,
                "at": G.game(g["id"])["rounds"][level2_day]["moment"],
            },
            key="early",
        )
        self.assertEqual(
            (st, self.kind(body)), (409, "not-level-3"), body
        )  # a level 2 day, before it is an ended one
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        self.B.minutes = (
            lambda coin, frm, to: []
        )  # no minute before the moment: no price to enter at
        st, _, body = self.place(g, r, "p1")
        self.assertEqual((st, self.kind(body)), (409, "no-price"))

    def test_the_fold_passes_over_a_position_the_api_would_refuse(self):
        g = self.level3()
        r = self.deal_one(g)
        at = r["moment"]
        for i, bad in enumerate(
            (
                {"side": "long", "entry": 1.0, "stop": 1.01, "target": 1.02},
                {"side": "short", "entry": 1.0, "stop": 0.99, "target": 0.98},
                {"side": "long", "entry": 1.0, "stop": 1.0, "target": 1.02},
                {"side": "sideways", "entry": 1.0, "stop": 0.99, "target": 1.02},
                {
                    "side": "long",
                    "entry": 1.0,
                    "stop": 0.99,
                    "target": 1.02,
                    "at": at + 60000,
                },
            )
        ):
            G._write(
                g["id"],
                f"bad-{i}",
                "round.placed",
                {"round": r["id"], "at": at, "base": 1.0, **bad},
            )
        self.assertEqual(G.game(g["id"])["rounds"][r["id"]].get("positions") or [], [])

    # ---- a fresh review of step 1, 2026-11-21
    def test_a_stop_at_the_entry_is_refused_whatever_the_base(self):
        """B1: 100 on the chart's scale turned into a price is off by a hair for one base in ten, so a stop at the entry got
        through. The risk is now at least the market's tick, read from its minutes."""
        self.B.minutes = self.flat(13436.4244978, step=0.0001)
        g = self.level3()
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        for i, bad in enumerate(
            (
                {"side": "short", "stop": 100, "target": 97},
                {"side": "long", "stop": 100, "target": 103},
                {"target": 100},
            )
        ):
            st, _, body = self.place(g, r, f"b{i}", **bad)
            self.assertEqual(st, 422, (bad, body))

    def test_the_entry_is_the_close_of_the_last_minute_that_ended_by_the_moment(self):
        """N5: with every minute at one price the entry could not show a later minute's price. Here each minute closes at its
        own price: the minute that starts at the moment must never be read."""
        g = self.level3()
        r = self.deal_one(g)

        def rising(coin, frm, to):
            first = frm - frm % 60000
            return [
                [
                    t,
                    1 + t / 6e10,
                    1 + t / 6e10 + 0.0005,
                    1 + t / 6e10,
                    1 + t / 6e10,
                    1.0,
                ]
                for t in range(first, to + 60000, 60000)
            ]

        self.B.minutes = (
            rising  # one minute past the moment too: the reader must leave it out
        )
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        self.assertEqual(self.place(g, r, "p1", stop=95, target=110)[0], 201)
        kept = G.game(g["id"])["rounds"][r["id"]]["positions"][0]
        self.assertAlmostEqual(
            kept["entry"], 1 + (r["moment"] - 60000) / 6e10, places=12
        )

    def test_the_fold_passes_over_a_position_with_no_entry_and_the_round_still_answers(
        self,
    ):
        """B2: the fold kept an entry of null, the view then failed and the position stayed open for good."""
        g = self.level3()
        r = self.deal_one(g)
        for i, entry in enumerate((None, 0, -1, "1.0")):
            G._write(
                g["id"],
                f"no-entry-{i}",
                "round.placed",
                {
                    "round": r["id"],
                    "at": r["moment"],
                    "side": "long",
                    "entry": entry,
                    "stop": 0.99,
                    "target": 1.02,
                    "base": 1.0,
                    "tick": 0.0005,
                },
            )
        st, _, got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")
        self.assertEqual((st, got["positions"]), (200, []))
        self.assertEqual(self.req("GET", f"/api/v1/games/{g['id']}/rounds")[0], 200)

    def test_a_key_used_again_with_another_stop_is_refused(self):
        """N1: the retry compared only the day, the moment and the side."""
        g = self.level3()
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        self.assertEqual(self.place(g, r, "p1")[0], 201)
        st, _, body = self.place(g, r, "p1", stop=98.5)
        self.assertEqual((st, self.kind(body)), (422, "idempotency-key-reused"), body)

    def test_a_skip_and_a_position_are_never_given_at_the_same_moment(self):
        """N3: both were taken at 07:00, so the count of takes and skips at a checkpoint was not one decision."""
        g = self.level3()
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        self.assertEqual(self.skip(g, r, "s1")[0], 201)
        st, _, body = self.place(g, r, "p1")
        self.assertEqual((st, self.kind(body)), (409, "skipped-here"))


class Skips(Level3Base):
    def test_a_skip_at_a_checkpoint_keeps_his_words_once(self):
        g = self.level3()
        self.gid = g["id"]
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        st, _, body = self.skip(g, r, "s0")
        self.assertEqual(
            st, 201, body
        )  # 07:00 is a stop too: a skip there is a decision
        stops = self.stops(r)
        self.assertEqual(self.move(g, r, stops[1], "m1")[0], 200)
        r1 = {**r, "moment": stops[1]}
        self.assertEqual(self.lean(g, r1, "a2", words="")[0], 201)
        self.assertEqual(self.skip(g, r1, "s1")[0], 201)
        st, _, body = self.skip(g, r1, "s2")
        self.assertEqual((st, self.kind(body)), (409, "already-skipped"))
        got = self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2]
        self.assertEqual(
            [x["words"] for x in got["skips"]], ["No sweep of the Asia low yet."] * 2
        )

    def test_a_skip_needs_his_words_a_stop_and_no_open_position(self):
        g = self.level3()
        self.gid = g["id"]
        r = self.deal_one(g)
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        st, _, body = self.skip(g, r, "s1", words="  ")
        self.assertEqual(st, 422, body)
        self.assertEqual(self.place(g, r, "p1")[0], 201)
        st, _, body = self.skip(g, r, "s2")
        self.assertEqual(
            (st, self.kind(body)), (409, "position-open")
        )  # he is in a trade: nothing to skip


H = 3600000
M = 60000


def path(fn, holes=(), opens=None):
    """Minutes from a price path: each minute opens at fn(t) and closes at fn(t + 1 minute), its high and low a little
    beyond. `opens` sets a minute's own open (a jump), `holes` the stretches the store has no candle for."""
    import market_candles

    def rows(coin, frm, to):
        out = market_candles.Minutes()
        out.holes = [list(h) for h in holes]
        first = frm - frm % M
        for t in range(first, to - M + 1, M):
            if any(a <= t <= b for a, b in holes):
                continue
            o = (opens or {}).get(t, fn(t))
            c = fn(t + M)
            out.append([t, o, max(o, c) + 0.0001, min(o, c) - 0.0001, c, 1.0])
        return out

    return rows


class Playing(Level3Base):
    """Step 2: a position played by position_result.play_strict, its result written only once the day has passed it."""

    def begin(self, g):
        self.gid = g["id"]
        return self.deal_one(g)

    def open_long(self, g, r, **body):
        self.assertEqual(self.lean(g, r, "a1")[0], 201)
        st, _, got = self.place(g, r, "p1", **body)
        self.assertEqual(st, 201, got)
        return r

    def walk(self, g, r, to, tag):
        """Move the day to `to`, giving his read at every stop on the way."""
        for i, s in enumerate(self.stops(r)):
            if r["moment"] < s <= to:
                self.assertEqual(self.move(g, r, s, f"{tag}-m{i}")[0], 200)
                r = {**r, "moment": s}
                self.assertEqual(self.lean(g, r, f"{tag}-l{i}", words="")[0], 201)
        if r["moment"] < to:
            st, _, body = self.move(g, r, to, f"{tag}-to")
            self.assertEqual(st, 200, body)
            r = {**r, "moment": to}
        return r

    def result(self, g, r):
        return self.req("GET", f"/api/v1/games/{g['id']}/rounds/{r['id']}")[2][
            "positions"
        ][0].get("result")

    def test_the_result_comes_only_once_the_day_passes_the_exit_and_equals_the_player(
        self,
    ):
        g = self.level3()
        r = self.begin(g)
        start = r["moment"]  # the day the dealer drew: every path starts from it
        rise = lambda t: 1.0 + (t - start) / H * 0.01  # noqa: E731 - 1 percent of the open an hour
        self.B.minutes = path(rise)
        self.open_long(
            g, r
        )  # long at 1.0, stop 0.99, target 1.02: the target about 09:00
        r = self.walk(g, r, start + 1 * H + 50 * M, "a")  # 08:50
        self.assertIsNone(self.result(g, r))
        self.assertFalse(
            any(e["type"] == "round.closed" for e in G.LOG.read(g["id"])["events"])
        )
        r = self.walk(g, r, start + 3 * H, "b")  # 10:00: past the exit
        got = self.result(g, r)
        import position_result as PR

        pos = G.game(g["id"])["rounds"][r["id"]]["positions"][0]
        want = PR.play_strict(
            path(rise)("BTC", pos["at"], start + 3 * H),
            1,
            pos["at"],
            pos["entry"],
            pos["stop"],
            pos["target"],
            True,
            [],
            pos["tick"],
            None,
        )
        self.assertEqual((got["exit"], got["R"]), (want["exit"], want["R"]))
        self.assertEqual(got["exit"], "target")
        self.assertNotIn(
            "ran_to", got
        )  # how far it was played stays on the server (a review of level 4 step 0, F4)
        self.assertEqual(
            self.place(g, r, "p2", side="short", stop=104, target=101)[0], 201
        )  # closed: the next one may come

    def test_a_minute_that_touches_both_counts_the_stop(self):
        g = self.level3()
        r = self.begin(g)
        start = r["moment"]  # the day the dealer drew: every path starts from it
        wild = start + 30 * M
        flat = path(lambda t: 1.0)

        def rows(coin, frm, to):
            out = flat(coin, frm, to)
            for row in out:
                if (
                    row[0] == wild
                ):  # one minute from 0.95 to 1.05: both the stop and the target
                    row[2], row[3] = 1.05, 0.95
            return out

        self.B.minutes = rows
        self.open_long(g, r)
        r = self.walk(g, r, start + 50 * M, "a")
        self.assertEqual(
            (self.result(g, r)["exit"], self.result(g, r)["R"]), ("stop", -1.0)
        )

    def test_a_fill_beyond_the_stop_is_no_trade_with_its_reason(self):
        g = self.level3()
        r = self.begin(g)
        start = r["moment"]  # the day the dealer drew: every path starts from it
        self.B.minutes = path(
            lambda t: 1.0 if t <= start else 0.98, opens={start: 0.98}
        )  # it opens under the stop
        self.open_long(g, r)
        r = self.walk(g, r, start + 10 * M, "a")
        got = self.result(g, r)
        self.assertEqual(
            (got["exit"], got["R"], got["why"]),
            ("no trade", None, "fill beyond the stop"),
        )

    def test_a_no_trade_is_dated_by_the_minute_its_fill_was_read_from(self):
        # placed at 07:00 into two hours with no candle, the first minute after them opens under the stop: the no trade is
        # known at that minute, never at the placement (the review of the whole level 3, N6)
        g = self.level3()
        r = self.begin(g)
        start = r["moment"]
        fill = start + 2 * H
        self.B.minutes = path(
            lambda t: (
                1.0 if t <= start else 0.98
            ),  # the minute before 07:00 closes at 1.0: the base and the entry
            holes=[(start, fill - M)],
            opens={fill: 0.98},
        )
        self.open_long(g, r)
        r = self.walk(g, r, fill, "a")  # the fill minute is still forming
        self.assertIsNone(self.result(g, r))
        r = self.walk(g, r, fill + 10 * M, "b")
        got = self.result(g, r)
        self.assertEqual((got["exit"], got["closed_at"]), ("no trade", fill))
        closed = [
            e for e in G.LOG.read(g["id"])["events"] if e["type"] == "round.closed"
        ]
        self.assertEqual(closed[0]["data"]["ran_to"], fill)

    def test_a_position_open_at_2359_plays_on_and_the_next_day_is_seen(self):
        g = self.level3()
        r = self.begin(g)
        start = r["moment"]  # the day the dealer drew: every path starts from it
        night = start + 21 * H  # 04:00 the next morning
        self.B.minutes = path(lambda t: 1.0 if t < night else 1.03)
        self.open_long(g, r)
        r = self.walk(g, r, r["end"], "a")
        got = self.result(g, r)
        self.assertEqual((got["exit"], got["R"]), ("target", 2.0))
        self.assertGreater(got["closed_at"], r["end"])
        day = G.game(g["id"])["rounds"][r["id"]]["date"]
        self.assertIn(
            S.readable_days.next_date(day), G.game(g["id"])["seen"]
        )  # the day it ran into

    def test_a_gap_while_open_is_marked(self):
        g = self.level3()
        r = self.begin(g)
        start = r["moment"]  # the day the dealer drew: every path starts from it
        rise = lambda t: 1.0 + (t - start) / H * 0.01  # noqa: E731
        self.B.minutes = path(rise, holes=[(start + 30 * M, start + 40 * M)])
        self.open_long(g, r)
        r = self.walk(g, r, start + 3 * H, "a")
        self.assertTrue(self.result(g, r)["gap"])

    def test_the_fold_never_keeps_a_result_before_the_day_reaches_it(self):
        g = self.level3()
        r = self.begin(g)
        start = r["moment"]  # the day the dealer drew: every path starts from it
        self.B.minutes = path(lambda t: 1.0)
        self.open_long(g, r)
        G._write(
            g["id"],
            "early",
            "round.closed",
            {
                "round": r["id"],
                "at": r["moment"],
                "exit": "target",
                "R": 2.0,
                "closed_at": start + 2 * H,
                "mins": 120,
                "gap": False,
            },
        )
        self.assertIsNone(self.result(g, r))  # the day is still at 07:00

    def test_a_minute_still_forming_at_the_moment_never_closes_the_position(self):
        """The store answers [frm, to] with the minute that starts at the moment in it: a target touched in that minute is
        a price after the moment. The day must reach the minute's end first."""
        g = self.level3()
        r = self.begin(g)
        start = r["moment"]
        now = start + 40 * M
        flat = path(lambda t: 1.0)

        def rows(coin, frm, to):
            out = flat(coin, frm, to)
            if (
                frm <= now <= to
            ):  # the minute that starts at the moment, as the store gives it, touching the target
                out[:] = [x for x in out if x[0] != now] + [
                    [now, 1.0, 1.05, 1.0, 1.04, 1.0]
                ]
                out.sort(
                    key=lambda x: x[0]
                )  # in order, never twice: as the store gives it (a review, N7)
            return out

        self.B.minutes = rows
        self.open_long(g, r)
        r = self.walk(g, r, now, "a")
        self.assertIsNone(self.result(g, r))
        r = self.walk(
            g, r, now + 5 * M, "b"
        )  # the minute has closed: now its result comes, once
        got = self.result(g, r)
        self.assertEqual((got["exit"], got["closed_at"]), ("target", now))

    # ---- a fresh review of step 2, 2026-11-21
    def test_a_position_that_never_ends_is_open_and_every_day_it_ran_into_is_seen(self):
        """B1: no stop and no target in the weeks played, and nothing was marked seen, though its range told him about each
        of those days. It plays to the sealed months at most (N3) and never reads them."""
        g = self.level3()
        r = self.begin(g)
        self.B.minutes = path(lambda t: 1.0)  # flat: never the stop, never the target
        self.open_long(g, r, stop=50, target=150)
        r = self.walk(g, r, r["end"], "a")
        got = self.result(g, r)
        self.assertEqual((got["exit"], got["R"]), ("open", None))
        seen = G.game(g["id"])["seen"]
        sealed = S.sealed_from(
            S.TODAY(), G.game(g["id"])["config"]["days"]["sealed_months"]
        )
        day = S.readable_days.next_date(G.game(g["id"])["rounds"][r["id"]]["date"])
        stop = min(
            sealed,
            (
                datetime.date.fromisoformat(day) + datetime.timedelta(days=56)
            ).isoformat(),
        )
        while day < stop:
            self.assertIn(day, seen)
            day = S.readable_days.next_date(day)
        self.assertNotIn(sealed, seen)  # the sealed months are never read, never seen

    def test_a_day_ended_without_its_result_is_settled_before_the_next_deal(self):
        """B2: a crash between the move to 23:59 and the result left the position open for good, and one position at a time
        then blocked every later day."""
        g = self.level3()
        r = self.begin(g)
        start = r["moment"]
        self.B.minutes = path(lambda t: 1.0 if t < start + 2 * H else 1.03)
        self.open_long(g, r)
        G._write(
            g["id"], "crash", "round.moved", {"round": r["id"], "to": r["end"]}
        )  # the move, and no result after it
        self.assertIsNone(self.result(g, r))
        self.assertEqual(self.deal(g["id"], "next")[0], 201)
        self.assertEqual(self.result(g, r)["exit"], "target")

    def test_a_short_is_played_as_a_short(self):
        g = self.level3()
        r = self.begin(g)
        start = r["moment"]
        self.B.minutes = path(
            lambda t: 1.0 - (t - start) / H * 0.01
        )  # falling 1 percent an hour
        self.open_long(g, r, side="short", stop=101, target=98)
        r = self.walk(g, r, start + 3 * H, "a")
        got = self.result(g, r)
        self.assertEqual((got["exit"], got["R"]), ("target", 2.0))


if __name__ == "__main__":
    TL.unittest.main()
