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


if __name__ == "__main__":
    TL.unittest.main()
