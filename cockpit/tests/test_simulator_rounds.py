"""The dealer of the Simulator's days (docs/simulator.md "The days", server/simulator_rounds.py).

A course deals a round: a readable date of one of the markets, before its sealed months, a weekday unless it deals weekends,
never a date seen, never from its watched live date on. The same key deals the same round, the answer never names what the
course hides, and a course with no day left says so. Run with: npm run test:server"""

import json
import os
import subprocess
import tempfile
import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_courses as T  # the courses API's helpers (CoursesBase) and its test server
from test_readable_days import History, utc

import markets
import readable_days as R
import simulator_courses as C
import simulator_rounds as S


class RoundsBase(T.CoursesBase):
    """The helpers: a small history, its index, a course, a deal. No test of its own."""

    def setUp(self):
        super().setUp()
        self.h = History()
        fd, self.index = tempfile.mkstemp(suffix=".sqlite")
        os.close(fd)
        os.remove(self.index)
        self.saved = S.INDEX, S.TODAY
        S.INDEX = lambda: self.index
        S.TODAY = lambda: (
            "2025-03-01"
        )  # the sealed months count back from this Berlin date

    def tearDown(self):
        S.INDEX, S.TODAY = self.saved
        self.h.close()
        if os.path.exists(self.index):
            os.remove(self.index)
        super().tearDown()

    def days(self, coin, dates, every=1):
        """Whole Berlin days of 5 minute candles (winter: from 23:00 UTC the day before)."""
        for d in dates:
            y, m, dd = (int(x) for x in d.split("-"))
            self.h.candles(coin, utc(y, m, dd, 0) - 3600000, 288, every)
        R.build(
            self.h.path,
            self.index,
            tuple(
                markets.COINS
            ),  # every market counted: a course deals from all of them
        )

    def dealt(self, cid):
        """The market and date of the course's newest round, as the server keeps them (the answers never show them)."""
        rounds = C.course(cid)["rounds"]
        last = rounds[max(rounds, key=lambda r: int(r[1:]))]
        return (last["coin"], last["date"])

    def deal(self, cid, key, kind="blind"):
        """A day dealt. A simulation deals no day beside one left open (test_simulator_pages.py holds that rule), so a
        day these tests left open with nothing placed on it is ended first, as a pass: they are about the dealing."""
        c = C.course(cid) or {}
        for rid, r in (c.get("rounds") or {}).items():
            if (
                c.get("status") == "locked"
                and not r.get("status")
                and not r.get("positions")
            ):
                self.req(
                    "POST",
                    f"/api/v1/courses/{cid}/rounds/{rid}/end",
                    {"why": "Ended by the test: the next day is what it deals."},
                    key=f"end-{rid}-{key}",
                )
        return self.req(
            "POST", f"/api/v1/courses/{cid}/rounds", {"kind": kind}, key=key
        )


class Rounds(RoundsBase):
    def test_a_round_is_a_readable_unseen_weekday_of_a_market_before_the_sealed_months(
        self,
    ):
        # Tue 2024-01-09 to Thu 2024-01-11 readable on BTC, Sat 2024-01-13 too, the 12th thin, March 2024 inside 12 sealed months
        self.days(
            "BTC",
            ["2024-01-09", "2024-01-10", "2024-01-11", "2024-01-13", "2024-03-05"],
        )
        self.days("BTC", ["2024-01-12"], every=3)
        self.days("AAVE", ["2024-01-16"])  # every market of the list is dealt
        course = self.made(days={"sealed_months": 12})
        got = set()
        for i in range(4):
            st, _, r = self.deal(course["id"], f"k{i}")
            self.assertEqual(st, 201, r)
            got.add(self.dealt(course["id"]))
        self.assertEqual(
            got,
            {
                ("BTC", "2024-01-09"),
                ("BTC", "2024-01-10"),
                ("BTC", "2024-01-11"),
                ("AAVE", "2024-01-16"),
            },
        )
        self.problem(self.deal(course["id"], "k4"), 409, "no-day-left")

    def test_a_date_dealt_is_seen_on_every_market_and_never_dealt_blind_again(self):
        self.days("BTC", ["2024-01-09", "2024-01-10"])
        self.days("ETH", ["2024-01-09", "2024-01-10"])
        course = self.made()
        dates = []
        for i in range(2):
            st, _, r = self.deal(course["id"], f"s{i}")
            self.assertEqual(st, 201, r)
            dates.append(self.dealt(course["id"])[1])
        self.assertEqual(
            sorted(dates), ["2024-01-09", "2024-01-10"]
        )  # each date once, whatever the market
        self.problem(self.deal(course["id"], "s2"), 409, "no-day-left")

    def test_the_same_key_deals_the_same_round_another_key_another(self):
        self.days("BTC", ["2024-01-09", "2024-01-10", "2024-01-11", "2024-01-12"])
        course = self.made()
        st, h, a = self.deal(course["id"], "same")
        self.assertEqual(st, 201)
        st, h, again = self.deal(course["id"], "same")  # a retry after a dropped answer
        self.assertEqual(h.get("Idempotent-Replayed"), "true")
        self.assertEqual(again["id"], a["id"])
        st, _, b = self.deal(course["id"], "other")
        self.assertNotEqual(b["id"], a["id"])
        self.assertEqual(
            self.req("GET", f"/api/v1/courses/{course['id']}")[2]["rounds"], 2
        )

    def test_what_the_course_hides_is_never_in_the_answer(self):
        self.days("BTC", ["2024-01-09"])
        self.days("ETH", ["2024-01-10"])
        course = self.made("Hidden")
        st, _, r = self.deal(course["id"], "h1")
        self.assertEqual(st, 201)
        self.assertNotIn("coin", r)
        self.assertNotIn("date", r)
        course_answer = self.req("GET", f"/api/v1/courses/{course['id']}")[2]
        text = (
            str(r)
            + str(self.req("GET", f"/api/v1/courses/{course['id']}/rounds")[2])
            + str(
                self.req("GET", f"/api/v1/courses/{course['id']}/rounds/{r['id']}")[2]
            )
            + str(course_answer)
        )
        for word in ("BTC", "ETH", "2024-01-09", "2024-01-10"):
            self.assertNotIn(word, text)
        shown = self.made(
            "Shown", blindness={"coin_hidden": False, "date_hidden": False}
        )
        st, _, r = self.deal(shown["id"], "h2")
        self.assertIn(r["coin"], ("BTC", "ETH"))
        self.assertIn(r["date"], ("2024-01-09", "2024-01-10"))

    def test_from_the_watched_live_date_on_nothing_is_dealt_blind(self):
        self.days("BTC", ["2024-01-09", "2024-01-10", "2024-01-11"])
        course = self.made(days={"watched_live_from": "2024-01-10"})
        st, _, _ = self.deal(course["id"], "w1")
        self.assertEqual(self.dealt(course["id"]), ("BTC", "2024-01-09"))
        self.problem(self.deal(course["id"], "w2"), 409, "no-day-left")

    def test_a_wrong_kind_or_no_key_is_refused(self):
        self.days("BTC", ["2024-01-09"])
        course = self.made()
        self.problem(self.deal(course["id"], "d2", kind="sideways"), 422, "invalid")
        self.problem(
            self.req(
                "POST", f"/api/v1/courses/{course['id']}/rounds", {"kind": "blind"}
            ),
            400,
            "idempotency-key-missing",
        )
        self.problem(self.deal("c_nosuchone", "d3"), 404, "course-not-found")

    def test_without_the_index_the_course_says_the_days_are_not_ready(self):
        course = self.made()
        S.INDEX = lambda: os.path.join(tempfile.gettempdir(), "no-such-index.sqlite")
        self.problem(self.deal(course["id"], "n1"), 503, "days-not-ready")

    def test_while_a_market_is_still_being_counted_the_days_are_not_ready(
        self,
    ):
        # a fresh review, 2026-11-21: during the first count the dealer drew from the markets counted so far, or said no day
        # was left when none was counted yet
        self.h.candles("BTC", utc(2024, 1, 8, 23), 288)
        R.build(
            self.h.path, self.index, ("BTC",)
        )  # ETH, SOL and the others not counted yet
        course = self.made()
        self.problem(self.deal(course["id"], "nr1"), 503, "days-not-ready")

    def history_is(self, state, text):
        """The history's state, as market_candles.history_status says it (history_state.py)."""
        import market_candles

        saved = market_candles.history_status
        market_candles.history_status = lambda now_ms=None: {
            "state": state,
            "text": text,
        }
        self.addCleanup(setattr, market_candles, "history_status", saved)

    def test_with_no_history_the_deal_says_so_and_how_to_load_it_never_try_again_in_a_minute(
        self,
    ):
        # PLATFORM-READY.md Part 9: "try again in a minute" is not true when the history is not on this computer
        course = self.made()
        self.history_is(
            "absent",
            "The history is not on this computer yet. Start the first load with npm run first-load.",
        )
        body = self.problem(self.deal(course["id"], "na1"), 503, "days-not-ready")
        self.assertEqual(
            body["detail"],
            "The history is not on this computer yet. Start the first load with npm run first-load."
            " The days are counted once the history is in.",
        )
        self.assertEqual(body["title"], "No day can be dealt yet")
        self.assertEqual(body["state"], "absent")
        self.assertNotIn("minute", body["detail"])
        got = self.req("GET", "/api/v1/days")
        self.assertEqual(got[0], 200)
        self.assertEqual(
            {k: got[2][k] for k in ("ready", "state", "counted", "total")},
            {
                "ready": False,
                "state": "absent",
                "counted": 0,
                "total": len(markets.COINS),
            },
        )

    def test_while_the_first_load_runs_the_deal_says_where_it_stands(self):
        course = self.made()
        line = "Loading the history: the archives, 12 of 73 markets, BTC in work, about 3 hours left."
        self.history_is("loading", line)
        body = self.problem(self.deal(course["id"], "nl1"), 503, "days-not-ready")
        self.assertEqual(
            body["detail"], line + " The days are counted once the history is in."
        )
        self.history_is("stopped", "Stopped: the disk is nearly full.")
        body = self.problem(self.deal(course["id"], "ns1"), 503, "days-not-ready")
        self.assertEqual(
            body["detail"],
            "Stopped: the disk is nearly full. The days are counted once the history is in.",
        )

    def test_while_the_first_count_runs_the_days_say_how_far_it_is(self):
        # PLATFORM-READY.md Part 9: the first count runs once the history is in, and until it ends the Simulator says so
        self.history_is("current", "Current: every market has its candles to 21:09.")
        self.h.candles("BTC", utc(2024, 1, 8, 23), 288)
        R.build(self.h.path, self.index, ("BTC", "ETH", "SOL"))
        n = len(markets.COINS)
        got = self.req("GET", "/api/v1/days")[2]
        self.assertEqual(
            got,
            {
                "ready": False,
                "state": "counting",
                "text": f"Counting the past days: 3 of {n} markets. A day can be dealt when the count ends.",
                "counted": 3,
                "total": n,
            },
        )
        course = self.made()
        body = self.problem(self.deal(course["id"], "nc1"), 503, "days-not-ready")
        self.assertEqual(body["title"], "The days are being counted")
        self.assertEqual(body["detail"], got["text"])
        # the count ends: the days are ready, a day is dealt
        self.days("BTC", ["2024-01-09"])
        self.assertEqual(
            self.req("GET", "/api/v1/days")[2],
            {"ready": True, "state": "ready", "text": "", "counted": n, "total": n},
        )
        self.assertEqual(self.deal(course["id"], "nc2")[0], 201)
        # the state of the days is only read
        st, h, _ = self.req("POST", "/api/v1/days", {}, key="nd1")
        self.assertEqual(st, 405)
        self.assertEqual(h.get("Allow"), "GET")
        # the server's own guard: only this computer (a read needs no more: no other site can read its answer)
        import urllib.error
        import urllib.request

        r = urllib.request.Request(
            self.api.base + "/api/v1/days", headers={"Host": "evil.example"}
        )
        with self.assertRaises(urllib.error.HTTPError) as got:
            urllib.request.urlopen(r, timeout=15)
        got.exception.close()
        self.assertEqual(got.exception.code, 403)

    def test_a_date_dealt_in_one_course_is_never_dealt_blind_in_another(self):
        # the trader is one person: what he saw in one course he has seen (docs/simulator.md, Seen)
        self.days("BTC", ["2024-01-09", "2024-01-10"])
        a = self.made("First")
        self.assertEqual(self.deal(a["id"], "x1")[0], 201)
        first = self.dealt(a["id"])[1]
        b = self.made("Second")
        self.assertEqual(self.deal(b["id"], "y1")[0], 201)
        self.assertNotEqual(self.dealt(b["id"])[1], first)
        self.problem(self.deal(b["id"], "y2"), 409, "no-day-left")

    def test_a_deal_is_fast_on_a_course_of_many_rounds(self):
        dates = []
        t = utc(2023, 1, 2, 0)
        for i in range(400):
            dates.append(time.strftime("%Y-%m-%d", time.gmtime(t / 1000 + i * 86400)))
        self.days("BTC", dates)
        course = self.made(days={"weekends": True})
        for i in range(200):
            self.assertEqual(self.deal(course["id"], f"m{i}")[0], 201)
        t0 = time.perf_counter()
        self.assertEqual(self.deal(course["id"], "last")[0], 201)
        self.assertLess(time.perf_counter() - t0, 0.5)


# the checkpoints of a day: where the sessions he trades start, the same on the server as on the page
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

    def test_only_the_courses_checkpoints_in_its_order(self):
        got = S.checkpoints("2026-01-15", ["ny_am", "london"])
        self.assertEqual(
            [k for k, _ in got], ["london", "ny_am"]
        )  # the day's order, whatever the config's
        self.assertEqual(S.checkpoints("2026-01-15", []), [])

    def test_london_opens_at_eight_berlin_in_winter(self):
        (key, at), *_ = S.checkpoints("2026-01-15", ["london"])
        self.assertEqual(
            at, S.day_bounds("2026-01-15", 7)[0] + 3600000
        )  # 07:00 is the day's start, London one hour later
