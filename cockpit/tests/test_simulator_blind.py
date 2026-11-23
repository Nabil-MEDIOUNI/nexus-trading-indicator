"""The blind chart's candles (docs/simulator.md, server/simulator_blind.py).

Nothing after the round's moment ever leaves the server: a candle is sent closed only when it closed at or before the moment,
the candle the moment is inside is built from the 1 minute candles that closed before it. Prices are scaled so the day's
07:00 open is 100, a scale and never a shift, so every ratio reads the same. Run with: npm run test:server"""

import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data

import simulator_blind as B

M = 60000
T0 = 1_736_834_400_000  # 2025-01-14 07:00 Berlin (06:00 UTC), on a 15 minute boundary


def minutes(start, n, base=100.0):
    """n 1 minute candles from start: each opens at base + i, its high 0.5 above, its low 0.5 below, closes at base + i + 0.2."""
    return [
        [start + i * M, base + i, base + i + 0.5, base + i - 0.5, base + i + 0.2, 1.0]
        for i in range(n)
    ]


def agg(rows, tf_ms):
    """Candles of tf from 1 minute rows, as the store would hold them."""
    out = {}
    for t, o, h, l_, c, v in rows:
        k = t - t % tf_ms
        if k not in out:
            out[k] = [k, o, h, l_, c, v]
        else:
            x = out[k]
            x[2], x[3], x[4], x[5] = max(x[2], h), min(x[3], l_), c, x[5] + v
    return [out[k] for k in sorted(out)]


class Clip(unittest.TestCase):
    def test_no_candle_after_the_moment_and_the_forming_one_from_the_minutes_before_it(
        self,
    ):
        ones = minutes(T0, 60)  # 07:00 to 07:59
        fifteen = agg(ones, 15 * M)  # 07:00, 07:15, 07:30, 07:45
        moment = (
            T0 + 37 * M
        )  # 07:37: the 07:30 candle is forming, its minutes 07:30 to 07:36 closed
        closed, forming = B.clip(fifteen, ones, "15m", moment)
        self.assertEqual([c[0] for c in closed], [T0, T0 + 15 * M])
        self.assertEqual(forming[0], T0 + 30 * M)
        seven = ones[30:37]
        self.assertEqual(
            forming[1:],
            [
                seven[0][1],
                max(r[2] for r in seven),
                min(r[3] for r in seven),
                seven[-1][4],
                7.0,
            ],
        )
        self.assertTrue(all(c[0] + 15 * M <= moment for c in closed))

    def test_a_moment_on_a_boundary_closes_the_candle_before_it_and_forms_nothing(self):
        ones = minutes(T0, 60)
        closed, forming = B.clip(agg(ones, 15 * M), ones, "15m", T0 + 30 * M)
        self.assertEqual([c[0] for c in closed], [T0, T0 + 15 * M])
        self.assertIsNone(forming)  # no minute of 07:30 has closed yet

    def test_a_store_that_holds_later_candles_still_sends_none_of_them(self):
        ones = minutes(T0, 600)  # the whole morning is stored
        closed, forming = B.clip(agg(ones, 60 * M), ones, "1h", T0 + 125 * M)
        self.assertTrue(all(c[0] + 60 * M <= T0 + 125 * M for c in closed))
        self.assertEqual(forming[0], T0 + 120 * M)
        self.assertEqual(
            forming[5], 5.0
        )  # five minutes of 09:00 closed, not the hour's sixty

    def test_every_timeframe_of_the_course(self):
        ones = minutes(T0 - 3 * 86400000, 3 * 1440 + 90)
        for tf in ("1m", "5m", "15m", "1h", "4h", "1d"):
            moment = T0 + 83 * M
            closed, forming = B.clip(agg(ones, B.TF_MS[tf]), ones, tf, moment)
            self.assertTrue(all(c[0] + B.TF_MS[tf] <= moment for c in closed), tf)
            if forming:
                self.assertLessEqual(forming[0], moment, tf)
                self.assertGreater(forming[0] + B.TF_MS[tf], moment, tf)


class Scale(unittest.TestCase):
    def test_the_days_open_is_100_and_every_ratio_reads_the_same(self):
        rows = [
            [T0, 40000.0, 40400.0, 39600.0, 40200.0, 3.0],
            [T0 + M, 40200.0, 40300.0, 40100.0, 40250.0, 2.0],
        ]
        out = B.scale(rows, 40000.0)
        self.assertEqual(out[0][1:5], [100.0, 101.0, 99.0, 100.5])
        self.assertEqual(out[0][5], 3.0)  # volume is not a price
        self.assertAlmostEqual(
            out[0][2] / out[0][3], rows[0][2] / rows[0][3]
        )  # a candle's range, as a ratio
        self.assertAlmostEqual(
            (out[1][4] - out[0][4]) / out[0][4], (rows[1][4] - rows[0][4]) / rows[0][4]
        )
        self.assertIsNot(out[0], rows[0])  # the store's rows are never changed


if __name__ == "__main__":
    unittest.main()


import test_simulator_rounds as TR  # noqa: E402 - the dealer's fixture: a small history, its index, a course
import readable_days as R  # noqa: E402

H = 3600000


class TheRoundsChart(TR.RoundsBase):
    """The routes: a round's moment, moved forward only, and its candles up to that moment, scaled, never named."""

    def setUp(self):
        super().setUp()
        self.saved_io = B.fetch, B.minutes
        self.store = {}  # coin -> its 1 minute rows
        B.minutes = lambda coin, frm, to: [
            m for m in self.store.get(coin, []) if frm <= m[0] <= to
        ]
        B.fetch = lambda coin, tf, frm, to: [
            c for c in agg(self.store.get(coin, []), B.TF_MS[tf]) if frm <= c[0] <= to
        ]

    def tearDown(self):
        B.fetch, B.minutes = self.saved_io
        super().tearDown()

    def round(self, **blind):
        self.days("BTC", ["2024-01-09"])
        start = R.midnight("2024-01-09") + 7 * H
        self.store["BTC"] = minutes(
            start - 120 * M, 24 * 60, base=40000.0
        )  # 05:00 to the next morning
        course = self.made(
            "Chart",
            blindness={
                "coin_hidden": True,
                "date_hidden": True,
                "prices_as_percent": True,
                **blind,
            },
        )
        st, _, r = self.deal(course["id"], "c1")
        self.assertEqual(st, 201)
        return course, r, start

    def chart(self, course, r, tf, frm, to):
        return self.req(
            "GET",
            f"/api/v1/courses/{course['id']}/rounds/{r['id']}/candles?tf={tf}&from={frm}&to={to}",
        )

    def test_a_round_starts_at_07_00_and_its_chart_holds_nothing_after_its_moment(self):
        course, r, start = self.round()
        self.assertEqual(r["moment"], start)
        st, _, c = self.chart(
            course, r, "15m", start - 3 * H, start + 10 * H
        )  # asks for the whole day
        self.assertEqual(st, 200, c)
        self.assertTrue(
            c["candles"] and all(x[0] + 15 * M <= start for x in c["candles"])
        )
        self.assertIsNone(c["forming"])  # 07:00 sharp: no minute of 07:00 closed yet
        self.assertNotIn("BTC", str(c))
        st, _, m = self.req(
            "POST",
            f"/api/v1/courses/{course['id']}/rounds/{r['id']}/moves",
            {"to": start + 37 * M},
            key="m1",
        )
        self.assertEqual((st, m["moment"]), (200, start + 37 * M))
        st, _, c = self.chart(course, r, "15m", start - 3 * H, start + 10 * H)
        self.assertTrue(all(x[0] + 15 * M <= start + 37 * M for x in c["candles"]))
        self.assertEqual(c["forming"][0], start + 30 * M)
        self.assertEqual(c["forming"][5], 7.0)

    def test_prices_read_from_100_at_the_days_open(self):
        course, r, start = self.round()
        self.req(
            "POST",
            f"/api/v1/courses/{course['id']}/rounds/{r['id']}/moves",
            {"to": start + 5 * M},
            key="m1",
        )
        st, _, c = self.chart(course, r, "1m", start - M, start + H)
        self.assertEqual(c["candles"][0][0], start - M)
        self.assertEqual(
            c["candles"][0][4], 100.0
        )  # the 06:59 minute closes at 100: the last price known at 07:00 (a fresh review, 2026-11-21)
        self.assertTrue(
            all(x[1] < 1000 for x in c["candles"] + [c["forming"] or [0, 0]])
        )  # never the coin's price
        shown = self.made(
            "Prices", blindness={"prices_as_percent": False, "coin_hidden": False}
        )
        st, _, r2 = self.deal(shown["id"], "p1")
        self.assertEqual(
            st, 409
        )  # the only readable date is seen: one person, every course

    def test_the_moment_moves_forward_only_never_past_23_59_and_a_retry_moves_once(
        self,
    ):
        course, r, start = self.round()
        base = f"/api/v1/courses/{course['id']}/rounds/{r['id']}/moves"
        self.assertEqual(self.req("POST", base, {"to": start + H}, key="f1")[0], 200)
        st, h, again = self.req("POST", base, {"to": start + H}, key="f1")
        self.assertEqual((st, h.get("Idempotent-Replayed")), (200, "true"))
        self.problem(
            self.req("POST", base, {"to": start + 30 * M}, key="f2"), 422, "invalid"
        )  # back
        self.problem(
            self.req("POST", base, {"to": start + H}, key="f3"), 422, "invalid"
        )  # the same moment
        end = R.midnight("2024-01-10") - M  # 23:59
        self.problem(self.req("POST", base, {"to": end + M}, key="f4"), 422, "invalid")
        self.assertEqual(
            self.req("POST", base, {"to": end}, key="f5")[2]["moment"], end
        )
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{course['id']}/rounds/{r['id']}")[2][
                "moment"
            ],
            end,
        )  # a reload

    def test_a_chart_of_a_timeframe_the_course_does_not_allow_is_refused(self):
        course, r, start = self.round()
        self.problem(self.chart(course, r, "2h", start - H, start), 422, "invalid")


class AfterTheReview(unittest.TestCase):
    """2026-11-21, a fresh review of step 2: the scale's base, the weekly candles, the days the clocks change."""

    def test_the_scale_is_from_the_last_close_at_or_before_07_00_never_a_later_price(
        self,
    ):
        ones = minutes(T0 - 30 * M, 25) + minutes(
            T0 + 5 * M, 10
        )  # 06:30 to 06:54, then 07:05 on: 06:55 to 07:04 missing
        self.assertEqual(
            B.day_base(ones, T0), ones[24][4]
        )  # the 06:54 minute's close, known at 07:00
        self.assertIsNone(
            B.day_base(minutes(T0 + M, 30), T0)
        )  # nothing closed by 07:00: no base, never a later one
        self.assertIsNone(
            B.day_base(minutes(T0 - 30 * 60 * M, 5), T0)
        )  # a base older than a day is no base

    def test_weekly_candles_start_on_monday_and_the_forming_week_holds_nothing_after_the_moment(
        self,
    ):
        day = 86400000
        mon = 1_736_726_400_000  # Monday 2025-01-13 00:00 UTC
        days = [
            [mon - 7 * day + i * day, 10.0 + i, 12.0 + i, 9.0 + i, 11.0 + i, 1.0]
            for i in range(10)
        ]  # Mon 6th to Wed 15th
        ones = minutes(
            mon + 2 * day, 9 * 60
        )  # Wednesday the 15th from 00:00 UTC to 09:00
        moment = mon + 2 * day + 9 * 60 * M  # Wednesday 09:00 UTC
        closed, forming = B.weekly(days, ones, moment)
        self.assertEqual(
            [c[0] for c in closed], [mon - 7 * day]
        )  # the week of the 6th closed on Monday the 13th
        self.assertEqual(forming[0], mon)
        this_week = days[7:9]  # Monday and Tuesday closed
        self.assertEqual(forming[1], this_week[0][1])
        self.assertEqual(
            forming[2], max([d[2] for d in this_week] + [m[2] for m in ones])
        )
        self.assertEqual(
            forming[4], ones[-1][4]
        )  # its close is the last minute before the moment, not Wednesday's daily close
        self.assertEqual(forming[5], 2.0 + 9 * 60)

    def test_a_dealt_day_starts_at_07_00_berlin_even_when_the_clocks_change_overnight(
        self,
    ):
        import simulator_rounds as S

        for date, utc_hour in (
            ("2025-03-30", 5),
            ("2025-10-26", 6),
            ("2025-01-14", 6),
            ("2025-07-14", 5),
        ):
            start, end = S.day_bounds(date, 7)
            y, m, d = (int(x) for x in date.split("-"))
            import calendar

            self.assertEqual(
                start, calendar.timegm((y, m, d, utc_hour, 0, 0)) * 1000, date
            )
            self.assertEqual(R.date_of(end), date)
            self.assertEqual(
                R.date_of(end + M), R.next_date(date)
            )  # 23:59 is the day's last minute


class TheRoutesAfterTheReview(TR.RoundsBase):
    """The routes after the fresh review: the scale's base before 07:00, a refusal and never raw prices, the week from days,
    an odd range, an unknown round, a reused move key."""

    def setUp(self):
        super().setUp()
        self.saved_io = B.fetch, B.minutes
        self.store = {}
        B.minutes = lambda coin, frm, to: [
            m for m in self.store.get(coin, []) if frm <= m[0] <= to
        ]
        B.fetch = lambda coin, tf, frm, to: (
            (_ for _ in ()).throw(AssertionError("no 1w in the store"))
            if tf == "1w"
            else [
                c
                for c in agg(self.store.get(coin, []), B.TF_MS[tf])
                if frm <= c[0] <= to
            ]
        )

    def tearDown(self):
        B.fetch, B.minutes = self.saved_io
        super().tearDown()

    def course_with(self, ones):
        self.days("BTC", ["2024-01-09"])
        self.store["BTC"] = ones
        course = self.made("Routes")
        st, _, r = self.deal(course["id"], "rr")
        self.assertEqual(st, 201)
        return course, r

    def test_the_07_00_hour_missing_scales_from_the_close_before_it(self):
        start = R.midnight("2024-01-09") + 7 * H
        course, r = self.course_with(
            minutes(start - 120 * M, 110, base=40000.0)
            + minutes(start + 61 * M, 600, base=41000.0)
        )
        self.req(
            "POST",
            f"/api/v1/courses/{course['id']}/rounds/{r['id']}/moves",
            {"to": start + 90 * M},
            key="m",
        )
        st, _, c = self.req(
            "GET",
            f"/api/v1/courses/{course['id']}/rounds/{r['id']}/candles?tf=1m&from={start - H}&to={start + 2 * H}",
        )
        self.assertEqual(st, 200, c)
        base = 40000.0 + 109 + 0.2  # the close of 06:49, the last minute before 07:00
        self.assertAlmostEqual(c["candles"][-1][4], (41000.0 + 28 + 0.2) * 100 / base)

    def test_no_price_before_07_00_is_a_refusal_never_raw_prices(self):
        start = R.midnight("2024-01-09") + 7 * H
        course, r = self.course_with(minutes(start + 10 * M, 300, base=40000.0))
        self.req(
            "POST",
            f"/api/v1/courses/{course['id']}/rounds/{r['id']}/moves",
            {"to": start + H},
            key="m",
        )
        self.problem(
            self.req(
                "GET",
                f"/api/v1/courses/{course['id']}/rounds/{r['id']}/candles?tf=5m&from={start}&to={start + H}",
            ),
            409,
            "no-open-price",
        )

    def test_a_week_comes_from_days_and_an_odd_range_is_an_empty_answer(self):
        start = R.midnight("2024-01-09") + 7 * H
        course, r = self.course_with(
            minutes(start - 10 * 1440 * M, 11 * 1440, base=40000.0)
        )
        st, _, c = self.req(
            "GET",
            f"/api/v1/courses/{course['id']}/rounds/{r['id']}/candles?tf=1w&from={start - 20 * 86400000}&to={start}",
        )
        self.assertEqual(st, 200, c)
        self.assertTrue(all(x[0] + 7 * 86400000 <= start for x in c["candles"]))
        self.assertTrue(c["forming"] and c["forming"][0] <= start)
        st, _, c = self.req(
            "GET",
            f"/api/v1/courses/{course['id']}/rounds/{r['id']}/candles?tf=5m&from={start + H}&to={start + 2 * H}",
        )
        self.assertEqual(
            (st, c["candles"], c["forming"]), (200, [], None)
        )  # all after the moment
        st, _, c = self.req(
            "GET",
            f"/api/v1/courses/{course['id']}/rounds/{r['id']}/candles?tf=1m&from=0&to={start}",
        )
        self.assertEqual(st, 200)  # from the start of time: clamped, never an error
        self.assertLessEqual(len(c["candles"]), 4000)

    def test_an_unknown_round_is_not_found_and_a_reused_move_key_is_refused(self):
        start = R.midnight("2024-01-09") + 7 * H
        course, r = self.course_with(minutes(start - 60 * M, 200, base=40000.0))
        self.problem(
            self.req(
                "POST",
                f"/api/v1/courses/{course['id']}/rounds/r999/moves",
                {"to": start + M},
                key="u",
            ),
            404,
            "round-not-found",
        )
        base = f"/api/v1/courses/{course['id']}/rounds/{r['id']}/moves"
        self.assertEqual(
            self.req("POST", base, {"to": start + 10 * M}, key="k")[0], 200
        )
        self.problem(
            self.req("POST", base, {"to": start + 20 * M}, key="k"),
            422,
            "idempotency-key-reused",
        )
