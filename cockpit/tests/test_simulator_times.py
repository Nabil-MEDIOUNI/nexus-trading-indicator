"""Blind times (docs/simulator.md, Blind times, server/simulator_rounds.py shift_of).

Every time of a round leaves the server moved by the round's shift and comes in with it taken off, so no answer and no
prompt holds a true time of a blind day. The shift is a whole number of weeks back into the shown years (1996 to 2005), and
the shown day has the same weekday, the same Berlin offset and the same New York offset as the true day on every day of
the stretch around it, so the page works out every session on the same Berlin hour. Berlin is held to the time zone
database (the browser's clock), New York to the rule the page's engine applies in every year (engine/market.js
nyOffsetHours, held to the time zone database from 2007 on by test_session_clock.py). The events keep the true times. Run
with: npm run test:server"""

import datetime as dt
import json
import random
import re
import unittest
from zoneinfo import ZoneInfo

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_path as TPA
import test_simulator_positions as TP

import reviews_clock
import simulator_courses as C
import simulator_rounds as S

M, H, DAY = 60000, 3600000, 86400000
BERLIN = ZoneInfo("Europe/Berlin")
UTC = dt.timezone.utc


def berlin_off(ms):
    """Hours Berlin is ahead of UTC, from the time zone database (what the browser's clock says)."""
    t = dt.datetime.fromtimestamp(ms / 1000, UTC).astimezone(BERLIN)
    return t.utcoffset().total_seconds() / 3600


def berlin_clock(ms):
    """(weekday, HH:MM) in Berlin, from the time zone database."""
    t = dt.datetime.fromtimestamp(ms / 1000, UTC).astimezone(BERLIN)
    return t.weekday(), t.strftime("%H:%M")


def change_weeks(first, last):
    """Every date of the weeks around each clock change of the years: the second and last Sunday of March, the last
    Sunday of October and the first Sunday of November, from 3 days before to 7 days after each."""
    out = set()
    for y in range(first, last + 1):
        for m, nth in ((3, 1), (3, -1), (10, -1), (11, 0)):
            sun = dt.date(y, m, reviews_clock._sunday(y, m, nth))
            for i in range(-3, 8):
                out.add((sun + dt.timedelta(days=i)).isoformat())
    return sorted(out)


def random_dates(n, seed=20261122):
    rng = random.Random(seed)
    lo, hi = dt.date(2013, 1, 1).toordinal(), dt.date(2027, 12, 31).toordinal()
    return sorted(
        {dt.date.fromordinal(rng.randint(lo, hi)).isoformat() for _ in range(n)}
    )


class TheShift(unittest.TestCase):
    """The shift keeps the weekday and both clocks, on 200 random dates and every clock change week from 2018 to 2027."""

    def check(self, date, cid="c_test", rid="r1"):
        s = S.shift_of(cid, rid, date)
        self.assertEqual(s % (7 * DAY), 0, date)  # a whole number of weeks
        start, end = S.day_bounds(date)
        shown_year = dt.datetime.fromtimestamp((start + s) / 1000, UTC).year
        self.assertTrue(1996 <= shown_year <= 2005, (date, shown_year))
        # every 30 minutes of the day and the night before it: the same weekday, Berlin clock and New York offset
        for t in range(start - 7 * H, end + 2 * M, 30 * M):
            self.assertEqual(berlin_clock(t + s), berlin_clock(t), (date, t))
            self.assertEqual(berlin_off(t + s), berlin_off(t), (date, t))
            self.assertEqual(
                reviews_clock.ny_offset_hours(t + s),
                reviews_clock.ny_offset_hours(t),
                (date, t),
            )
        # the stretch around it, each day at 00:30 and 12:00 UTC (both clocks change on a Sunday between them): the chart's
        # history before, a position's 8 weeks after
        noon = start - start % DAY + 12 * H
        for t in [
            x + d * DAY
            for d in range(-S.SHOWN_BEFORE, S.SHOWN_AFTER + 1)
            for x in (noon - 11 * H - 30 * M, noon)
        ]:
            self.assertEqual(
                (berlin_off(t + s), reviews_clock.ny_offset_hours(t + s)),
                (berlin_off(t), reviews_clock.ny_offset_hours(t)),
                (date, t),
            )
        return s

    def test_200_random_dates_keep_the_weekday_and_both_clocks(self):
        for date in random_dates(200):
            self.check(date)

    def test_every_clock_change_week_from_2018_to_2027_keeps_both_clocks(self):
        for date in change_weeks(2018, 2027):
            self.check(date)

    def test_every_date_of_the_history_has_a_shift_over_the_whole_stretch(self):
        d = dt.date(2013, 1, 1)
        while d <= dt.date(2027, 12, 31):
            self.assertTrue(S.shifts(d.isoformat()), d)
            d += dt.timedelta(days=1)

    def test_the_shift_is_kept_per_round_and_differs_between_rounds(self):
        date = "2024-06-12"
        self.assertEqual(S.shift_of("c_a", "r1", date), S.shift_of("c_a", "r1", date))
        got = {S.shift_of("c_a", f"r{i}", date) for i in range(1, 40)}
        self.assertGreater(
            len(got), 3
        )  # a hash of the round, never one shift for every day


EPOCH = re.compile(r"(?<![\d.])1\d{12}(?![\d])")


def epochs(text):
    """Every number in a text that looks like an epoch time in ms (2001 to 2286 read as ms: 13 digits starting with 1)."""
    return [int(x) for x in EPOCH.findall(text)]


class TheFlow(TPA.PathBase):
    """A whole day in shown times: dealt, moved, drawn, placed, talked about, its reasons kept. No answer holds a true time, and
    the events keep the true ones."""

    SHIFTED = True

    def setUp(self):
        super().setUp()  # the talk's Claude
        self.answer_with("REASON: new: the low swept")
        self.seen = []  # every answer's text

    def req(self, *a, **k):
        st, h, body = super().req(*a, **k)
        self.seen.append(json.dumps(body))
        return st, h, body

    def real_range(self, c, r):
        rr = C.course(c["id"])["rounds"][r["id"]]
        return rr, (rr["moment"] - 400 * DAY, rr["end"] + 60 * DAY)

    def assert_blind(self, text, lo, hi):
        bad = [t for t in epochs(text) if lo <= t <= hi]
        self.assertEqual(bad, [], "a true time of the day left the server")

    def test_a_whole_day_in_shown_times_stores_true_times(self):
        c = self.course()
        r = self.deal_one(c)
        kept, (lo, hi) = self.real_range(c, r)
        s = S.shift(C.course(c["id"]), r["id"])
        self.assertEqual(r["moment"], kept["moment"] + s)
        self.assertEqual(r["end"], kept["end"] + s)
        start = r["moment"]  # shown
        rise = lambda t: 1.0 + (t - (start - s)) / H * 0.01  # noqa: E731 - in true times, as the store answers
        self.B.minutes = TP.path(rise)
        # moved on in shown time
        r = self.to(c, r, start + 30 * M, "m1")
        self.assertEqual(r["moment"], start + 30 * M)
        self.assertEqual(
            C.course(c["id"])["rounds"][r["id"]]["moment"], kept["moment"] + 30 * M
        )
        # drawn in shown time
        ray = TPA.ray("d1", 100.2, start + 30 * M)
        body = self.draw(c, r, [ray], "dr1")
        self.assertEqual(body["drawings"][0]["at"], start + 30 * M)
        self.assertEqual(body["drawings"][0]["points"][0]["t"], start + 30 * M)
        stored = C.course(c["id"])["rounds"][r["id"]]["drawings"][0]
        self.assertEqual(
            (stored["at"], stored["points"][0]["t"]), (kept["moment"] + 30 * M,) * 2
        )
        # placed in shown time, kept in true time
        st, _, body = self.place(c, r, "p1", at=start + 30 * M)
        self.assertEqual(st, 201, body)
        self.assertEqual(body["positions"][0]["at"], start + 30 * M)
        self.assertEqual(
            C.course(c["id"])["rounds"][r["id"]]["positions"][0]["at"],
            kept["moment"] + 30 * M,
        )
        # a position placed at the true moment is another moment: refused
        self.assertEqual(self.place(c, r, "p2", at=kept["moment"] + 30 * M)[0], 409)
        # played to its target, its result shown
        r = self.to(c, r, start + 4 * H, "m2")
        res = r["positions"][0]["result"]
        self.assertEqual(res["exit"], "target")
        true_close = C.course(c["id"])["rounds"][r["id"]]["positions"][0]["closed"][
            "closed_at"
        ]
        self.assertEqual(res["closed_at"], true_close + s)
        # talked about, by the position's shown moment
        st, _, body = self.talk(c, r, start + 30 * M, "Why here?", "t1")
        self.assertEqual(st, 201, body)
        st, _, body = self.req(
            "POST", self.url(c, r), {"words": "The day so far."}, key="t2"
        )
        self.assertEqual(st, 201, body)
        # his reasons read and kept by the position's shown moment
        st, _, body = self.req(
            "POST", self.base(c, r) + "/reasons/read", {"at": start + 30 * M}
        )
        self.assertEqual(st, 200, body)
        st, _, body = self.req(
            "POST",
            self.base(c, r) + "/reasons",
            {"at": start + 30 * M, "reasons": body["reasons"]},
            key="w1",
        )
        self.assertEqual(st, 201, body)
        # the candles, the list and the path
        self.req(
            "GET",
            f"/api/v1/courses/{c['id']}/rounds/{r['id']}/candles?tf=15m&from={start - DAY}&to={start + DAY}",
        )
        self.req("GET", f"/api/v1/courses/{c['id']}/rounds")
        self.req("GET", f"/api/v1/courses/{c['id']}/path")
        self.req("GET", f"/api/v1/courses/{c['id']}")
        everything = "\n".join(self.seen)
        self.assertTrue(epochs(everything))  # the scan finds the shown times
        self.assert_blind(everything, lo, hi)
        # Claude never sees a true time nor a date
        prompts = self.prompts()
        self.assertEqual(len(prompts), 3)
        for p in prompts:
            self.assert_blind(p, lo, hi)
            self.assertEqual(epochs(p), [], "an epoch time in a prompt")
            self.assertIsNone(re.search(r"\b(19|20)\d\d\b", p), "a year in a prompt")
        rr = C.course(c["id"])["rounds"][r["id"]]
        ask = __import__("simulator_talk").setups_prompt(C.course(c["id"]))
        self.assertEqual(epochs(ask), [])
        self.assertNotIn(rr["date"], ask)


class TheCandles(TPA.PathBase):
    """The candles route takes shown times and gives shown times, and never a candle after the moment."""

    SHIFTED = True

    def test_the_candles_are_asked_and_given_in_shown_times_and_never_after_the_moment(
        self,
    ):
        import simulator_blind as B

        c = self.course()
        r = self.deal_one(c)
        s = S.shift(C.course(c["id"]), r["id"])
        real = C.course(c["id"])["rounds"][r["id"]]["moment"]
        asked = []

        def fetch(coin, tf, frm, to):
            asked.append((frm, to))
            span = B.TF_MS[tf]
            first = frm - frm % span
            return [
                [t, 1.0, 1.001, 0.999, 1.0, 1.0] for t in range(first, to + 1, span)
            ]

        saved, self.B.fetch = self.B.fetch, fetch
        try:
            r = self.to(c, r, r["moment"] + 37 * M, "m1")
            url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/candles?tf=15m"
            st, _, got = self.req(
                "GET", f"{url}&from={r['moment'] - 6 * H}&to={r['moment'] + 6 * H}"
            )
            self.assertEqual(st, 200, got)
            self.assertEqual(got["moment"], r["moment"])
            # the store was asked in true times, up to the true moment only
            self.assertTrue(
                asked and all(to <= real + 37 * M for _, to in asked), asked
            )
            self.assertEqual(asked[0][0], real + 37 * M - 6 * H)
            times = [x[0] for x in got["candles"]]
            self.assertTrue(times)
            self.assertTrue(
                all(t + 15 * M <= r["moment"] for t in times)
            )  # never a candle after the moment
            self.assertEqual(
                times[-1], r["moment"] - 7 * M - 15 * M
            )  # the 07:15 candle, shown
            self.assertEqual(got["forming"][0], r["moment"] - 7 * M)  # 07:30, forming
            self.assertTrue(
                {t - s for t in times}
                <= set(range(real - 7 * H, real + 37 * M, 15 * M))
            )
            # the true times asked are a time far after the shown moment: nothing
            st, _, none = self.req(
                "GET", f"{url}&from={real - 6 * H}&to={real + 6 * H}"
            )
            self.assertEqual((st, none["candles"], none["forming"]), (200, [], None))
        finally:
            self.B.fetch = saved


if __name__ == "__main__":
    unittest.main()
