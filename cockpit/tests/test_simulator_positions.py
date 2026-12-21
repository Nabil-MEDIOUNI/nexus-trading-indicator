"""A position on a day of a course (docs/simulator.md). It is placed at the price of the moment, from the
server's own minutes, its stop and target given on the chart's scale and kept in market prices. It is locked once placed,
one at a time, and played by position_result.play_strict, its result written only once the day has passed its exit. Run
with: npm run test:server
"""

import datetime
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_rounds as TR

import simulator_courses as C
import simulator_rounds as S


class DayBase(TR.RoundsBase):
    """The helpers: a course with readable days, a day dealt on it, a position placed, the day moved. Every minute closes
    at 1.0 unless a test says otherwise. No test of its own."""

    def setUp(self):
        super().setUp()
        self.days("BTC", ["2024-01-15", "2024-01-16", "2024-01-17"])
        import simulator_blind as B

        # the server's own minutes would open the candle store, which a test never fills
        self.B, self.saved_minutes = B, B.minutes
        B.minutes = self.flat(1.0)

    def tearDown(self):
        self.B.minutes = self.saved_minutes
        super().tearDown()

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

    def course(self, name="Teaching"):
        c, _ = self.create(name)
        return c

    def deal_one(self, c, key="d1"):
        st, _, r = self.deal(c["id"], key)
        self.assertEqual(st, 201, r)
        return r

    def move(self, c, r, to, key):
        return self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/rounds/{r['id']}/moves",
            {"to": to},
            key=key,
        )

    def place(self, c, r, key, **body):
        data = {
            "side": "long",
            "stop": 99,
            "target": 102,
            "at": r["moment"],
        }  # on the chart's scale: the open reads 100
        data.update(body)
        return self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/rounds/{r['id']}/positions",
            data,
            key=key,
        )

    def kind(self, body):
        return body["type"].rsplit("/", 1)[-1]


class Positions(DayBase):
    def test_a_position_is_placed_at_the_moments_price_and_shown_on_the_charts_scale(
        self,
    ):
        course = self.course()
        r = self.deal_one(course)
        st, _, body = self.place(course, r, "p1")
        self.assertEqual(st, 201, body)
        got = self.req("GET", f"/api/v1/courses/{course['id']}/rounds/{r['id']}")[2]
        self.assertEqual(
            [(x["side"], x["entry"], x["stop"], x["target"]) for x in got["positions"]],
            [("long", 100.0, 99.0, 102.0)],
        )
        kept = C.course(course["id"])["rounds"][r["id"]]["positions"][
            0
        ]  # the base's minute closed at 1.0: the market's prices
        self.assertEqual(
            (kept["entry"], kept["stop"], kept["target"]), (1.0, 0.99, 1.02)
        )
        self.assertNotIn(
            "base", got["positions"][0]
        )  # the day's open price never leaves the server

    def test_the_risk_and_the_target_are_said_in_r(self):
        course = self.course()
        r = self.deal_one(course)
        self.place(course, r, "p1", side="short", stop=101, target=97)
        got = self.req("GET", f"/api/v1/courses/{course['id']}/rounds/{r['id']}")[2][
            "positions"
        ][0]
        self.assertEqual((got["side"], got["target_r"]), ("short", 3.0))

    def test_a_position_that_cannot_be_is_refused_with_its_reason(self):
        course = self.course()
        r = self.deal_one(course)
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
            st, _, body = self.place(course, r, f"b{i}", **bad)
            self.assertEqual(st, 422, (bad, body))

    def test_one_position_at_a_time_and_none_at_another_moment(self):
        course = self.course()
        r = self.deal_one(course)
        st, _, body = self.place(course, r, "p1", at=r["moment"] - 60000)
        self.assertEqual((st, self.kind(body)), (409, "moment-moved"))
        self.assertEqual(self.place(course, r, "p2")[0], 201)
        st, _, body = self.place(course, r, "p3", side="short", stop=101, target=98)
        self.assertEqual((st, self.kind(body)), (409, "position-open"))
        st, h, _ = self.place(
            course, r, "p2"
        )  # the same key: answered again, never a second position
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        self.assertEqual(len(C.course(course["id"])["rounds"][r["id"]]["positions"]), 1)

    def test_no_position_with_no_price_now_nor_on_a_day_that_is_over(self):
        course = self.course()
        r = self.deal_one(course)
        self.B.minutes = (
            lambda coin, frm, to: []
        )  # no minute before the moment: no price to enter at
        st, _, body = self.place(course, r, "p1")
        self.assertEqual((st, self.kind(body)), (409, "no-price"))
        self.assertEqual(self.move(course, r, r["end"], "m-end")[0], 200)
        st, _, body = self.place(course, r, "p2", at=r["end"])
        self.assertEqual((st, self.kind(body)), (409, "day-over"))

    def test_the_fold_passes_over_a_position_the_api_would_refuse(self):
        course = self.course()
        r = self.deal_one(course)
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
            C._write(
                course["id"],
                f"bad-{i}",
                "round.placed",
                {"round": r["id"], "at": at, "base": 1.0, **bad},
            )
        self.assertEqual(
            C.course(course["id"])["rounds"][r["id"]].get("positions") or [], []
        )

    # ---- a fresh review of step 1, 2026-11-21
    def test_a_stop_at_the_entry_is_refused_whatever_the_base(self):
        """B1: 100 on the chart's scale turned into a price is off by a hair for one base in ten, so a stop at the entry got
        through. The risk is now at least the market's tick, read from its minutes."""
        self.B.minutes = self.flat(13436.4244978, step=0.0001)
        course = self.course()
        r = self.deal_one(course)
        for i, bad in enumerate(
            (
                {"side": "short", "stop": 100, "target": 97},
                {"side": "long", "stop": 100, "target": 103},
                {"target": 100},
            )
        ):
            st, _, body = self.place(course, r, f"b{i}", **bad)
            self.assertEqual(st, 422, (bad, body))

    def test_the_entry_is_the_close_of_the_last_minute_that_ended_by_the_moment(self):
        """N5: with every minute at one price the entry could not show a later minute's price. Here each minute closes at its
        own price: the minute that starts at the moment must never be read."""
        course = self.course()
        r = self.deal_one(course)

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
        self.assertEqual(self.place(course, r, "p1", stop=95, target=110)[0], 201)
        kept = C.course(course["id"])["rounds"][r["id"]]["positions"][0]
        self.assertAlmostEqual(
            kept["entry"], 1 + (r["moment"] - 60000) / 6e10, places=12
        )

    def test_the_fold_passes_over_a_position_with_no_entry_and_the_round_still_answers(
        self,
    ):
        """B2: the fold kept an entry of null, the view then failed and the position stayed open for good."""
        course = self.course()
        r = self.deal_one(course)
        for i, entry in enumerate((None, 0, -1, "1.0")):
            C._write(
                course["id"],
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
        st, _, got = self.req("GET", f"/api/v1/courses/{course['id']}/rounds/{r['id']}")
        self.assertEqual((st, got["positions"]), (200, []))
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{course['id']}/rounds")[0], 200
        )

    def test_a_key_used_again_with_another_stop_is_refused(self):
        """N1: the retry compared only the day, the moment and the side."""
        course = self.course()
        r = self.deal_one(course)
        self.assertEqual(self.place(course, r, "p1")[0], 201)
        st, _, body = self.place(course, r, "p1", stop=98.5)
        self.assertEqual((st, self.kind(body)), (422, "idempotency-key-reused"), body)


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


class Playing(DayBase):
    """A position played by position_result.play_strict, its result written only once the day has passed it."""

    def begin(self, course):
        return self.deal_one(course)

    def open_long(self, course, r, **body):
        st, _, got = self.place(course, r, "p1", **body)
        self.assertEqual(st, 201, got)
        return r

    def walk(self, course, r, to, tag):
        """Move the day to `to`."""
        if r["moment"] < to:
            st, _, body = self.move(course, r, to, f"{tag}-to")
            self.assertEqual(st, 200, body)
            r = {**r, "moment": to}
        return r

    def result(self, course, r):
        return self.req("GET", f"/api/v1/courses/{course['id']}/rounds/{r['id']}")[2][
            "positions"
        ][0].get("result")

    def test_the_result_comes_only_once_the_day_passes_the_exit_and_equals_the_player(
        self,
    ):
        course = self.course()
        r = self.begin(course)
        start = r["moment"]  # the day the dealer drew: every path starts from it
        rise = lambda t: 1.0 + (t - start) / H * 0.01  # noqa: E731 - 1 percent of the open an hour
        self.B.minutes = path(rise)
        self.open_long(
            course, r
        )  # long at 1.0, stop 0.99, target 1.02: the target about 09:00
        r = self.walk(course, r, start + 1 * H + 50 * M, "a")  # 08:50
        self.assertIsNone(self.result(course, r))
        self.assertFalse(
            any(e["type"] == "round.closed" for e in C.LOG.read(course["id"])["events"])
        )
        r = self.walk(course, r, start + 3 * H, "b")  # 10:00: past the exit
        got = self.result(course, r)
        import position_result as PR

        pos = C.course(course["id"])["rounds"][r["id"]]["positions"][0]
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
        )  # how far it was played stays on the server (a review, F4)
        day = f"/api/v1/courses/{course['id']}/rounds/{r['id']}"
        first = self.req("GET", day)[2]["positions"][0]["id"]
        self.assertEqual(
            self.kind(
                self.place(course, r, "p2", side="short", stop=104, target=101)[2]
            ),
            "trade-not-submitted",
        )  # closed, and not finished yet
        self.assertEqual(
            self.req("POST", f"{day}/positions/{first}/submit", {}, key="s1")[0], 200
        )
        self.assertEqual(
            self.place(course, r, "p2", side="short", stop=104, target=101)[0], 201
        )  # finished: the next one may come

    def test_the_fill_and_its_r_are_shown_once_the_fill_minute_has_closed(self):
        """The playthrough, B3: a position showed its entry and 3.43 R, and was paid 2.45 R from a fill it never showed."""
        course = self.course()
        r = self.begin(course)
        start = r["moment"]
        self.B.minutes = path(
            lambda t: 1.0, opens={start: 1.002}
        )  # the next minute opens higher
        self.open_long(course, r)  # entry 100, stop 99, target 102: 2 R from the entry
        got = self.req("GET", f"/api/v1/courses/{course['id']}/rounds/{r['id']}")[2]
        p = got["positions"][0]
        self.assertEqual(
            (p["entry"], p["target_r"], p["fill"], p["filled_r"]),
            (100.0, 2.0, None, None),
        )
        r = self.walk(course, r, start + M, "a")
        p = self.req("GET", f"/api/v1/courses/{course['id']}/rounds/{r['id']}")[2][
            "positions"
        ][0]
        self.assertAlmostEqual(p["fill"], 100.2, places=6)
        self.assertEqual(p["filled_r"], 1.5)  # (102 - 100.2) / (100.2 - 99)
        r = self.walk(course, r, start + 2 * M, "b")
        fills = [
            e for e in C.LOG.read(course["id"])["events"] if e["type"] == "round.filled"
        ]
        self.assertEqual(len(fills), 1)
        # the fold never keeps a fill the day has not reached
        C._write(
            course["id"],
            "odd-fill",
            "round.filled",
            {"round": r["id"], "at": start, "fill": 2.0, "filled_at": start},
        )
        self.assertEqual(
            C.course(course["id"])["rounds"][r["id"]]["positions"][0]["fill"], 1.002
        )

    def test_a_minute_that_touches_both_counts_the_stop(self):
        course = self.course()
        r = self.begin(course)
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
        self.open_long(course, r)
        r = self.walk(course, r, start + 50 * M, "a")
        self.assertEqual(
            (self.result(course, r)["exit"], self.result(course, r)["R"]),
            ("stop", -1.0),
        )

    def test_a_fill_beyond_the_stop_is_no_trade_with_its_reason(self):
        course = self.course()
        r = self.begin(course)
        start = r["moment"]  # the day the dealer drew: every path starts from it
        self.B.minutes = path(
            lambda t: 1.0 if t <= start else 0.98, opens={start: 0.98}
        )  # it opens under the stop
        self.open_long(course, r)
        r = self.walk(course, r, start + 10 * M, "a")
        got = self.result(course, r)
        self.assertEqual(
            (got["exit"], got["R"], got["why"]),
            ("no trade", None, "fill beyond the stop"),
        )

    def test_a_no_trade_is_dated_by_the_minute_its_fill_was_read_from(self):
        # placed at 07:00 into two hours with no candle, the first minute after them opens under the stop: the no trade is
        # known at that minute, never at the placement (a review, N6)
        course = self.course()
        r = self.begin(course)
        start = r["moment"]
        fill = start + 2 * H
        self.B.minutes = path(
            lambda t: (
                1.0 if t <= start else 0.98
            ),  # the minute before 07:00 closes at 1.0: the base and the entry
            holes=[(start, fill - M)],
            opens={fill: 0.98},
        )
        self.open_long(course, r)
        r = self.walk(course, r, fill, "a")  # the fill minute is still forming
        self.assertIsNone(self.result(course, r))
        r = self.walk(course, r, fill + 10 * M, "b")
        got = self.result(course, r)
        self.assertEqual((got["exit"], got["closed_at"]), ("no trade", fill))
        closed = [
            e for e in C.LOG.read(course["id"])["events"] if e["type"] == "round.closed"
        ]
        self.assertEqual(closed[0]["data"]["ran_to"], fill)

    def test_a_position_open_at_2359_plays_on_and_the_next_day_is_seen(self):
        course = self.course()
        r = self.begin(course)
        night = (
            r["end"] + 4 * H
        )  # about 04:00 the next morning, wherever the day starts
        self.B.minutes = path(lambda t: 1.0 if t < night else 1.03)
        self.open_long(course, r)
        r = self.walk(course, r, r["end"], "a")
        got = self.result(course, r)
        self.assertEqual((got["exit"], got["R"]), ("target", 2.0))
        self.assertGreater(got["closed_at"], r["end"])
        day = C.course(course["id"])["rounds"][r["id"]]["date"]
        self.assertIn(
            S.readable_days.next_date(day), C.course(course["id"])["seen"]
        )  # the day it ran into

    def test_a_gap_while_open_is_marked(self):
        course = self.course()
        r = self.begin(course)
        start = r["moment"]  # the day the dealer drew: every path starts from it
        rise = lambda t: 1.0 + (t - start) / H * 0.01  # noqa: E731
        self.B.minutes = path(rise, holes=[(start + 30 * M, start + 40 * M)])
        self.open_long(course, r)
        r = self.walk(course, r, start + 3 * H, "a")
        self.assertTrue(self.result(course, r)["gap"])

    def test_the_fold_never_keeps_a_result_before_the_day_reaches_it(self):
        course = self.course()
        r = self.begin(course)
        start = r["moment"]  # the day the dealer drew: every path starts from it
        self.B.minutes = path(lambda t: 1.0)
        self.open_long(course, r)
        C._write(
            course["id"],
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
        self.assertIsNone(self.result(course, r))  # the day is still at 07:00

    def test_a_minute_still_forming_at_the_moment_never_closes_the_position(self):
        """The store answers [frm, to] with the minute that starts at the moment in it: a target touched in that minute is
        a price after the moment. The day must reach the minute's end first."""
        course = self.course()
        r = self.begin(course)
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
        self.open_long(course, r)
        r = self.walk(course, r, now, "a")
        self.assertIsNone(self.result(course, r))
        r = self.walk(
            course, r, now + 5 * M, "b"
        )  # the minute has closed: now its result comes, once
        got = self.result(course, r)
        self.assertEqual((got["exit"], got["closed_at"]), ("target", now))

    # ---- a fresh review of step 2, 2026-11-21
    def test_a_position_that_never_ends_is_open_and_every_day_it_ran_into_is_seen(self):
        """B1: no stop and no target in the weeks played, and nothing was marked seen, though its range told him about each
        of those days. It plays to the sealed months at most (N3) and never reads them."""
        course = self.course()
        r = self.begin(course)
        self.B.minutes = path(lambda t: 1.0)  # flat: never the stop, never the target
        self.open_long(course, r, stop=50, target=150)
        r = self.walk(course, r, r["end"], "a")
        got = self.result(course, r)
        self.assertEqual((got["exit"], got["R"]), ("open", None))
        seen = C.course(course["id"])["seen"]
        sealed = S.sealed_from(
            S.TODAY(), C.course(course["id"])["config"]["days"]["sealed_months"]
        )
        day = S.readable_days.next_date(
            C.course(course["id"])["rounds"][r["id"]]["date"]
        )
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
        course = self.course()
        r = self.begin(course)
        start = r["moment"]
        self.B.minutes = path(lambda t: 1.0 if t < start + 2 * H else 1.03)
        self.open_long(course, r)
        C._write(
            course["id"], "crash", "round.moved", {"round": r["id"], "to": r["end"]}
        )  # the move, and no result after it
        self.assertIsNone(self.result(course, r))
        # the next deal is refused while this day is open, and the day got its result all the same
        st, _, got = self.deal(course["id"], "next")
        self.assertEqual((st, got["day"]), (409, r["id"]))
        self.assertEqual(self.result(course, r)["exit"], "target")

    def test_a_short_is_played_as_a_short(self):
        course = self.course()
        r = self.begin(course)
        start = r["moment"]
        self.B.minutes = path(
            lambda t: 1.0 - (t - start) / H * 0.01
        )  # falling 1 percent an hour
        self.open_long(course, r, side="short", stop=101, target=98)
        r = self.walk(course, r, start + 3 * H, "a")
        got = self.result(course, r)
        self.assertEqual((got["exit"], got["R"]), ("target", 2.0))


class PositionsFromMidnight(Positions):
    """The same positions on a simulation of today: its day starts at 00:00 Berlin."""

    DAY_FROM = 0


class PlayingFromMidnight(Playing):
    """The same play on a simulation of today: its day starts at 00:00 Berlin."""

    DAY_FROM = 0


class RTypedPlan(unittest.TestCase):
    """A plan is sized on its typed entry and stop (fixtures/position-play-r-typed-cases.json, ADA 2020-09-03 in
    autolab/theses/ROADA/run.md). Its target's R and its worst and best points are on that risk, as its result is. A plan
    that gapped to one tick above its stop never shows tens of R."""

    def test_the_target_r_of_a_gapped_plan_is_on_its_typed_risk(self):
        p = {
            "side": "long",
            "plan": True,
            "entry": 100.0,
            "stop": 99.0,
            "target": 102.0,
            "fill": 99.01,
        }
        self.assertEqual(S.filled_r(p), 2.99)  # (102 - 99.01) / (100 - 99), never 299
        placed = dict(p, plan=False, entry=100.0, fill=100.2)
        self.assertEqual(
            S.filled_r(placed), 1.5
        )  # placed at the price: sized on its fill, as before

    def test_the_worst_point_of_a_gapped_plan_is_on_its_typed_risk(self):
        M = 60000
        rows = [
            [0, 99.01, 99.05, 99.01, 99.03, 1.0],
            [M, 98.9, 98.95, 98.8, 98.85, 1.0],
        ]
        got = C.excursions(rows, 1, 99.01, 0, 99.0, M, "stop", -0.11, entry=100.0)
        self.assertEqual((got["worst_R"], got["best_R"]), (-0.11, 0.04))
        self.assertEqual(
            got["stop_pct"], 0.01
        )  # the stop's distance stays in percent of the fill


if __name__ == "__main__":
    unittest.main()
