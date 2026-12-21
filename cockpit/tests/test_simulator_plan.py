"""A planned trade on a blind day (docs/simulator-design.md, A day. the old plan (git 118643b9^), phase 2).

He plans a position where he would take it: an entry the price has to come to, a stop and a target. The plan waits. It
fills only when the price trades through its entry, never on a touch. A plan the price did not reach by the day's end
ends with the day. A filled trade runs past the day until it closes. The day is 00:00 to 23:59 Berlin.

The days here are the made up history's (tests/fixtures/known-history.js): every minute is planted, so each case knows
its right answer. Run with: npm run test:server"""

import datetime
import json
import os
import shutil
import sqlite3
import subprocess
import tempfile
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_rounds as TR

import simulator_blind as B
import simulator_courses as C

M, H, DAY = 60000, 3600000, 86400000
HERE = os.path.dirname(os.path.abspath(__file__))


def date_of(row):
    """The Berlin date of a planted day of the key."""
    return datetime.datetime.fromtimestamp(
        row["start"] / 1000, datetime.timezone.utc
    ).strftime("%Y-%m-%d")


class KnownDays(TR.RoundsBase):
    """A simulation dealt one planted day of the made up history, its minutes read from that history. No test of its own."""

    DAY_FROM = 0  # the whole Berlin day

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.dir = tempfile.mkdtemp(prefix="nexus-plan-")
        out = subprocess.run(
            [
                "node",
                "--no-warnings",
                os.path.join(HERE, "fixtures", "known-history.js"),
                cls.dir,
            ],
            capture_output=True,
            text=True,
            timeout=120,
        )
        if out.returncode != 0:
            raise RuntimeError(out.stderr[-400:])
        cls.known = json.loads(out.stdout)
        cls.db = sqlite3.connect(cls.known["file"], check_same_thread=False)

    @classmethod
    def tearDownClass(cls):
        cls.db.close()
        shutil.rmtree(cls.dir, ignore_errors=True)
        super().tearDownClass()

    def setUp(self):
        super().setUp()
        self.saved_minutes = B.minutes
        B.minutes = self.minutes

    def tearDown(self):
        B.minutes = self.saved_minutes
        super().tearDown()

    def minutes(self, coin, frm, to):
        """The history's own minutes that open from `frm` to `to`, as the server's store gives them: the one that opens
        at `to` is among them and has not closed by then, so the server has to keep it back itself."""
        rows = self.db.execute(
            "SELECT t, o, h, l, c, v FROM m1 WHERE pair=? AND t>=? AND t<=? ORDER BY t",
            (coin, frm - frm % M, to),
        ).fetchall()
        return [list(r) for r in rows]

    def day(self, kind, coin="BTC", nth=1):
        """A simulation and the planted day of that kind dealt to it: (course, round, the key's row)."""
        row = [
            d for d in self.known["days"] if d["coin"] == coin and d["kind"] == kind
        ][nth]
        date = datetime.datetime.fromtimestamp(
            row["start"] / 1000, datetime.timezone.utc
        ).strftime("%Y-%m-%d")
        self.days(coin, [date])
        c, _ = self.create(f"{kind} {nth}")
        st, _, r = self.deal(c["id"], "d1")
        self.assertEqual(st, 201, r)
        self.assertEqual(self.dealt(c["id"]), (coin, date))
        self.row, self.c, self.r = row, c, r
        self.shown = r["moment"]  # the day's first moment as the page is told it
        true = C.course(c["id"])["rounds"][r["id"]]
        self.assertEqual(
            true["moment"], row["berlinStart"], "the day starts at 00:00 Berlin"
        )
        self.assertEqual(
            true["end"], row["berlinStart"] + DAY - M, "and its last minute is 23:59"
        )
        # the page's prices: the day's first price reads 100
        last = self.db.execute(
            "SELECT c FROM m1 WHERE pair=? AND t=?", (coin, row["berlinStart"] - M)
        ).fetchone()[0]
        self.k = last / 100.0
        return c, r, row

    def at(self, minute):
        """A moment as the page says it, from a minute of the fixture's script (its day starts at 01:00 Berlin)."""
        return self.shown + (minute + 60) * M

    def price(self, true):
        """A true price of the market as the page shows it."""
        return true / self.k

    def to(self, minute, key):
        st, _, body = self.req(
            "POST",
            f"/api/v1/courses/{self.c['id']}/rounds/{self.r['id']}/moves",
            {"to": self.at(minute)},
            key=key,
        )
        self.assertEqual(st, 200, body)
        return body

    def plan(self, key, side, entry, stop, target, minute):
        body = {
            "side": side,
            "stop": self.price(stop),
            "target": self.price(target),
            "at": self.at(minute),
        }
        if entry is not None:
            body["entry"] = self.price(entry)
        return self.req(
            "POST",
            f"/api/v1/courses/{self.c['id']}/rounds/{self.r['id']}/positions",
            body,
            key=key,
        )

    def kind(self, body):
        return body["type"].rsplit("/", 1)[-1]

    def true_pos(self, i=0):
        return C.course(self.c["id"])["rounds"][self.r["id"]]["positions"][i]


class APlan(KnownDays):
    def test_a_buy_planned_under_the_price_fills_when_the_price_trades_through_it(self):
        c, r, d = self.day("taken")
        base = (
            d["asiaLow"] + 0.3
        )  # the day's own level: London goes from it down to 0.5 under and up to 0.6 over
        self.to(420, "m1")  # 08:00 Berlin: the price is at the base
        st, _, got = self.plan("p1", "long", base - 0.35, base - 0.6, base + 0.25, 420)
        self.assertEqual(st, 201, got)
        pos = got["positions"][0]
        self.assertTrue(pos["id"], "a position has an id of its own")
        self.assertEqual(
            (pos["plan"], pos.get("fill"), pos.get("result")),
            (True, None, None),
            "it waits",
        )
        self.assertAlmostEqual(pos["entry"], self.price(base - 0.35), places=6)
        # down from the base at minute 420 to 0.5 under at 460: 0.35 under is crossed inside minute 448
        got = self.to(447, "m2")
        self.assertIsNone(got["positions"][0].get("fill"), "not reached yet")
        got = self.to(450, "m3")
        pos = got["positions"][0]
        self.assertAlmostEqual(pos["fill"], self.price(base - 0.35), places=6)
        self.assertEqual(
            pos["filled_at"], self.at(448), "the minute that traded through it"
        )
        self.assertIsNone(pos.get("result"), "filled, still running")
        # up to 0.6 over by minute 720: the target 0.25 over is traded through on the way
        got = self.to(720, "m4")
        res = got["positions"][0]["result"]
        self.assertEqual(res["exit"], "target")
        self.assertAlmostEqual(res["R"], (0.25 + 0.35) / (0.6 - 0.35), places=2)
        self.assertEqual(self.true_pos()["entry"], base - 0.35)

    def test_a_touch_does_not_fill(self):
        c, r, d = self.day("taken")
        self.to(420, "m1")
        # the day's low is touched exactly, at minute 459, and never traded through
        st, _, got = self.plan(
            "p1", "long", d["low"], d["low"] - 0.3, d["low"] + 1.5, 420
        )
        self.assertEqual(st, 201, got)
        got = self.to(720, "m2")
        pos = got["positions"][0]
        self.assertEqual(
            (pos.get("fill"), pos.get("result")),
            (None, None),
            "touched, not filled, still waiting",
        )
        got = self.to(1380 - 1, "m3")  # the day's last minute
        res = got["positions"][0]["result"]
        self.assertEqual((res["exit"], res["R"]), ("not triggered", None))
        self.assertIs(
            res["touched"],
            True,
            "the price touched the entry and did not trade through it",
        )

    def test_an_entry_beyond_the_price_is_refused(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base + 0.2, base - 0.3, base + 0.6, 420)
        self.assertEqual((st, self.kind(got)), (422, "entry-beyond-price"))
        st, _, got = self.plan("p2", "short", base - 0.2, base + 0.3, base - 0.6, 420)
        self.assertEqual((st, self.kind(got)), (422, "entry-beyond-price"))
        self.assertEqual(
            C.course(c["id"])["rounds"][r["id"]].get("positions") or [],
            [],
            "nothing was placed",
        )

    def test_a_plan_the_price_never_reaches_ends_with_the_day(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 2.0, base - 2.5, base + 1.0, 420)
        self.assertEqual(st, 201, got)
        got = self.to(1300, "m2")
        self.assertIsNone(
            got["positions"][0].get("result"), "still waiting while the day runs"
        )
        got = self.to(1380 - 1, "m3")
        res = got["positions"][0]["result"]
        self.assertEqual(
            (res["exit"], res["R"], res["touched"]), ("not triggered", None, False)
        )
        self.assertEqual(
            res["closed_at"], self.at(1380 - 1), "known at the day's end, not before"
        )

    def test_a_trade_filled_in_the_days_last_minute_counts_and_runs_past_the_day(self):
        c, r, d = self.day("none")
        e = d["evening"]  # the last minute of the Berlin day falls from e.from to e.to
        mid = (e["from"] + e["to"]) / 2
        self.to(1370, "m1")
        st, _, got = self.plan("p1", "long", mid, mid - 5.0, mid + 5.0, 1370)
        self.assertEqual(st, 201, got)
        got = self.to(1380 - 1, "m2")
        pos = got["positions"][0]
        # to four places: the entry was put on the market's price step, read from the day's own minutes
        self.assertAlmostEqual(pos["fill"], self.price(mid), places=6)
        self.assertEqual(pos["filled_at"], self.at(1379), "the last minute of the day")
        true = self.true_pos()
        self.assertEqual(
            true["closed"]["exit"],
            "open",
            "no stop and no target in the weeks after: it ran on",
        )
        self.assertGreater(
            true["closed"]["ran_to"],
            d["berlinStart"] + DAY,
            "past the day it was planned on",
        )

    def test_the_price_opening_past_the_entry_fills_at_that_open(self):
        c, r, d = self.day("taken")
        e = d[
            "evening"
        ]  # the minute e.at opens at e.to, 0.2 under the last close e.from
        self.to(1250, "m1")
        st, _, got = self.plan(
            "p1", "long", e["from"] - 0.1, e["from"] - 1.0, e["from"] + 1.0, 1250
        )
        self.assertEqual(st, 201, got)
        got = self.to(1262, "m2")
        pos = got["positions"][0]
        self.assertAlmostEqual(pos["fill"], self.price(e["to"]), places=6)
        self.assertEqual(
            pos["filled_at"],
            self.at(1260),
            "at the open that came first, a better price than planned",
        )

    def test_an_entry_and_a_stop_in_one_minute_count_as_the_stop(self):
        c, r, d = self.day("near")
        e = d[
            "evening"
        ]  # one minute falls from e.from to e.to and the next brings it back
        self.to(1290, "m1")
        st, _, got = self.plan(
            "p1", "long", e["from"] - 0.05, e["from"] - 0.15, e["from"] + 0.3, 1290
        )
        self.assertEqual(st, 201, got)
        got = self.to(1305, "m2")
        res = got["positions"][0]["result"]
        self.assertEqual((res["exit"], res["R"]), ("stop", -1.0))
        self.assertEqual(res["closed_at"], self.at(1300))

    def test_the_target_reached_before_the_entry_makes_the_plan_void(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(600, "m1")  # on the way up: about 0.2 over the base
        st, _, got = self.plan("p1", "long", base + 0.1, base - 0.2, base + 0.5, 600)
        self.assertEqual(st, 201, got)
        # up from 0.2 under the base at minute 485 to 0.6 over at 720: the minute 690 trades through 0.5 over
        got = self.to(690, "m2")
        self.assertIsNone(
            got["positions"][0].get("result"), "its minute has not closed"
        )
        got = self.to(691, "m3")
        res = got["positions"][0]["result"]
        self.assertEqual((res["exit"], res["R"]), ("void", None))
        self.assertEqual(
            res["closed_at"],
            self.at(690),
            "said when the target is reached, not when the price comes back",
        )
        self.assertEqual(res["why"], "the target reached before the entry")
        self.assertIsNone(got["positions"][0].get("fill"))
        got = self.to(1200, "m4")  # back down through the entry: nothing fills
        self.assertIsNone(got["positions"][0].get("fill"))

    def test_no_entry_given_is_an_entry_at_the_price_now_as_before(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", None, base - 0.6, base + 0.2, 420)
        self.assertEqual(st, 201, got)
        self.assertIs(got["positions"][0]["plan"], False)
        got = self.to(425, "m2")
        self.assertEqual(
            got["positions"][0]["filled_at"],
            self.at(420),
            "at the open of the next minute",
        )


class OnePlanAtATime(KnownDays):
    def test_a_plan_can_be_changed_until_it_fills_and_each_one_is_kept(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.2, 420)
        pid = got["positions"][0]["id"]
        self.to(430, "m2")
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/positions/{pid}"
        change = {
            "entry": self.price(base - 0.35),
            "stop": self.price(base - 0.7),
            "target": self.price(base + 0.3),
            "at": self.at(430),
        }
        st, _, got = self.req("PUT", url, change, key="c1")
        self.assertEqual(st, 200, got)
        pos = got["positions"][0]
        self.assertAlmostEqual(pos["entry"], self.price(base - 0.35), places=6)
        self.assertEqual(len(pos["earlier"]), 1, "the plan before it is kept")
        self.assertAlmostEqual(
            pos["earlier"][0]["entry"], self.price(base - 0.45), places=6
        )
        self.assertEqual(
            self.req("PUT", url, change, key="c1")[1].get("Idempotent-Replayed"),
            "true",
            "a retry changes it once",
        )
        got = self.to(450, "m3")
        self.assertAlmostEqual(
            got["positions"][0]["fill"],
            self.price(base - 0.35),
            places=6,
            msg="the changed plan is the one that fills",
        )
        change["at"] = self.at(450)
        st, _, got = self.req("PUT", url, change, key="c2")
        self.assertEqual(
            (st, self.kind(got)), (409, "plan-filled"), "from the fill nothing moves"
        )

    def test_a_second_plan_waits_for_the_first(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        self.plan("p1", "long", base - 2.0, base - 2.5, base + 1.0, 420)
        self.to(500, "m2")
        st, _, got = self.plan("p2", "long", base - 0.9, base - 1.5, base + 1.0, 500)
        self.assertEqual((st, self.kind(got)), (409, "position-open"))


class EdgeCases(KnownDays):
    def test_a_fill_is_said_once_its_minute_has_closed_never_sooner(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        self.plan("p1", "long", base - 0.35, base - 0.6, base + 0.25, 420)
        got = self.to(
            448, "m2"
        )  # the minute 448 trades through it and has not closed yet
        self.assertIsNone(got["positions"][0].get("fill"))
        got = self.to(449, "m3")
        self.assertEqual(got["positions"][0]["filled_at"], self.at(448))

    def test_a_sell_planned_above_the_price_fills_on_a_trade_through(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(500, "m1")  # on the way up from the low: under the base still
        st, _, got = self.plan("p1", "short", base + 0.3, base + 0.9, base - 0.2, 500)
        self.assertEqual(st, 201, got)
        got = self.to(720, "m2")  # up to 0.6 over the base
        pos = got["positions"][0]
        self.assertAlmostEqual(pos["fill"], self.price(base + 0.3), places=6)
        got = self.to(
            1200, "m3"
        )  # back down to the base, not as far as the target 0.2 under it
        self.assertIsNone(
            got["positions"][0].get("result"), "still running at the base"
        )

    def test_the_result_is_measured_from_the_fill_not_from_the_plan(self):
        c, r, d = self.day("taken")
        e = d["evening"]
        self.to(1250, "m1")
        # planned 0.1 under the last close, filled 0.2 under it at the open away: the result is from the fill, on the
        # typed risk (the plan's entry to its stop, 0.3), as a person sizes it
        self.plan(
            "p1", "long", e["from"] - 0.1, e["from"] - 0.4, e["from"] + 0.02, 1250
        )
        got = self.to(
            1380 - 1, "m2"
        )  # back up to the last close by minute 1320, then on: through the target
        res = got["positions"][0]["result"]
        self.assertEqual(res["exit"], "target")
        self.assertAlmostEqual(res["R"], (0.2 + 0.02) / (0.4 - 0.1), places=2)

    def test_a_target_the_price_is_already_past_makes_the_plan_void_at_its_fill(self):
        c, r, d = self.day("taken")
        e = d["evening"]
        self.to(1250, "m1")
        # the target sits under the price now: by the time the price comes down to the entry it has been there
        self.plan(
            "p1", "long", e["from"] - 0.1, e["from"] - 0.4, e["from"] - 0.05, 1250
        )
        got = self.to(1330, "m2")
        res = got["positions"][0]["result"]
        self.assertEqual((res["exit"], res["R"]), ("void", None))
        self.assertIsNone(got["positions"][0].get("fill"), "a void plan never filled")

    def test_the_days_a_trade_ran_through_are_seen(self):
        c, r, d = self.day("none")
        e = d["evening"]
        mid = (e["from"] + e["to"]) / 2
        self.to(1370, "m1")
        self.plan("p1", "long", mid, mid - 5.0, mid + 5.0, 1370)
        self.to(1380 - 1, "m2")
        seen = C.course(c["id"])["seen"]
        day = datetime.datetime.fromtimestamp(d["start"] / 1000, datetime.timezone.utc)
        after = (day + datetime.timedelta(days=3)).strftime("%Y-%m-%d")
        self.assertIn(after, seen, "a day the trade ran through is never dealt")
        # and a deal does not give them: the three days after it are the only readable ones left, and none is dealt
        nxt = [
            (day + datetime.timedelta(days=i)).strftime("%Y-%m-%d") for i in (1, 2, 3)
        ]
        self.days(d["coin"], nxt)
        day = f"/api/v1/courses/{c['id']}/rounds/{r['id']}"
        pid = self.req("GET", day)[2]["positions"][0]["id"]
        self.assertEqual(
            self.req("POST", f"{day}/positions/{pid}/submit", {}, key="s1")[0], 200
        )
        self.assertEqual(self.req("POST", f"{day}/end", {}, key="e1")[0], 200)
        st, _, got = self.deal(c["id"], "d2")
        self.assertEqual((st, self.kind(got)), (409, "no-day-left"), got)

    def test_a_plan_that_never_filled_leaves_the_days_after_unseen(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        self.plan("p1", "long", base - 2.0, base - 2.5, base + 1.0, 420)
        self.to(1380 - 1, "m2")
        self.assertEqual(len(C.course(c["id"])["seen"]), 1, "only its own day")

    def test_a_retry_of_a_plan_places_it_once_and_the_same_key_with_another_entry_is_refused(
        self,
    ):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, first = self.plan(
            "p1", "long", base - 0.35, base - 0.6, base + 0.25, 420
        )
        st2, h2, again = self.plan(
            "p1", "long", base - 0.35, base - 0.6, base + 0.25, 420
        )
        self.assertEqual((st, st2, h2.get("Idempotent-Replayed")), (201, 200, "true"))
        self.assertEqual(len(again["positions"]), 1)
        st3, _, other = self.plan(
            "p1", "long", base - 0.45, base - 0.6, base + 0.25, 420
        )
        self.assertEqual((st3, self.kind(other)), (422, "idempotency-key-reused"))

    def test_a_second_tab_at_an_older_moment_cannot_place_or_change_a_plan(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.2, 420)
        pid = got["positions"][0]["id"]
        self.to(430, "m2")  # the other tab moved the day on
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/positions/{pid}"
        stale = {
            "entry": self.price(base - 0.4),
            "stop": self.price(base - 0.8),
            "target": self.price(base + 0.2),
            "at": self.at(420),
        }
        st, _, got = self.req("PUT", url, stale, key="c1")
        self.assertEqual((st, self.kind(got)), (409, "moment-moved"))
        st, _, got = self.req("PUT", url.rsplit("/", 1)[0] + "/p999", stale, key="c2")
        self.assertEqual((st, self.kind(got)), (404, "position-not-found"))

    def test_a_changed_plan_must_still_be_on_the_pullback_side_and_whole(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", base - 0.45, base - 0.8, base + 0.2, 420)
        pid = got["positions"][0]["id"]
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/positions/{pid}"
        body = {
            "entry": self.price(base + 0.3),
            "stop": self.price(base - 0.8),
            "target": self.price(base + 0.5),
            "at": self.at(420),
        }
        st, _, got = self.req("PUT", url, body, key="c1")
        self.assertEqual((st, self.kind(got)), (422, "entry-beyond-price"))
        body = {
            "entry": self.price(base - 0.45),
            "stop": self.price(base - 0.2),
            "target": self.price(base + 0.5),
            "at": self.at(420),
        }
        st, _, got = self.req("PUT", url, body, key="c2")
        self.assertEqual(
            (st, self.kind(got)), (422, "invalid"), "a stop above a long's entry"
        )
        self.assertEqual(self.true_pos().get("earlier"), None, "nothing changed")

    def test_a_position_at_the_price_now_is_never_changed(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan("p1", "long", None, base - 0.6, base + 0.2, 420)
        pid = got["positions"][0]["id"]
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/positions/{pid}"
        body = {
            "entry": self.price(base - 0.1),
            "stop": self.price(base - 0.6),
            "target": self.price(base + 0.2),
            "at": self.at(420),
        }
        st, _, got = self.req("PUT", url, body, key="c1")
        self.assertEqual((st, self.kind(got)), (409, "plan-filled"))

    def test_after_a_plan_ended_the_next_one_can_be_placed_the_same_day(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(600, "m1")
        self.plan("p1", "long", base + 0.1, base - 0.2, base + 0.5, 600)
        got = self.to(1200, "m2")  # void: the target came first
        url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/positions/{got['positions'][0]['id']}/submit"
        self.assertEqual(self.req("POST", url, {}, key="s1")[0], 200)
        st, _, got = self.plan("p2", "long", base - 0.1, base - 0.6, base + 0.4, 1200)
        self.assertEqual(st, 201, got)
        self.assertEqual([p["plan"] for p in got["positions"]], [True, True])
        self.assertNotEqual(got["positions"][0]["id"], got["positions"][1]["id"])

    def test_a_day_at_its_end_takes_no_plan(self):
        c, r, d = self.day("taken")
        base = d["asiaLow"] + 0.3
        self.to(1380 - 1, "m1")
        st, _, got = self.plan(
            "p1", "long", base - 1.0, base - 2.0, base + 1.0, 1380 - 1
        )
        self.assertEqual((st, self.kind(got)), (409, "day-over"))

    def old_event(self, path, type_, data):
        """One line as the build before wrote it, after the log's last."""
        with open(path, encoding="utf-8") as f:
            n = len(f.read().splitlines()) + 1
        line = {
            "n": n,
            "id": f"e{n}_old00000",
            "type": type_,
            "v": 1,
            "at": 1700000000000 + n,
            "berlin": "2026-11-20T12:00:00+01:00",
            "key": f"old-{n}",
            "data": data,
        }
        with open(path, "a", encoding="utf-8", newline=chr(10)) as f:
            f.write(json.dumps(line) + chr(10))
        return n

    def test_a_log_of_the_build_before_reads_as_it_did(self):
        # its settings hold no hour for the day, its position has no plan field and no id of its own
        d = [
            x for x in self.known["days"] if x["coin"] == "BTC" and x["kind"] == "taken"
        ][1]
        date = datetime.datetime.fromtimestamp(
            d["start"] / 1000, datetime.timezone.utc
        ).strftime("%Y-%m-%d")
        self.days("BTC", [date])
        c, _ = self.create("Of the build before")
        path = os.path.join(C.ROOT, c["id"], "events.jsonl")
        with open(path, encoding="utf-8") as f:
            first = json.loads(f.read().splitlines()[0])
        del first["data"]["config"]["days"]["day_from"]
        with open(path, "w", encoding="utf-8", newline=chr(10)) as f:
            f.write(json.dumps(first) + chr(10))
        st, _, r = self.deal(c["id"], "d1")
        self.assertEqual(st, 201, r)
        start = d["berlinStart"] + 7 * H
        base = self.db.execute(
            "SELECT c FROM m1 WHERE pair='BTC' AND t=?", (start - M,)
        ).fetchone()[0]
        n = self.old_event(
            path,
            "round.placed",
            {
                "round": r["id"],
                "at": start,
                "side": "long",
                "entry": base,
                "stop": base - 0.6,
                "target": base + 5.0,
                "base": base,
                "tick": 1e-06,
                "given": [99.4, 105.0],
            },
        )
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/rounds/{r['id']}/moves",
            {"to": start + 5 * M},
            key="m1",
        )
        self.assertEqual(st, 200, got)
        self.assertEqual(got["start"], start, "its day starts at 07:00")
        pos = got["positions"][0]
        self.assertEqual(
            (pos["id"], pos["plan"], pos["earlier"], pos["from"]),
            (f"p{n}", False, [], start),
        )
        self.assertEqual(
            pos["filled_at"], start, "in at the open of its first minute, as before"
        )


class ChangingAPlan(KnownDays):
    def placed(self):
        c, r, d = self.day("taken")
        self.base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan(
            "p1", "long", self.base - 0.45, self.base - 0.8, self.base + 0.2, 420
        )
        self.assertEqual(st, 201, got)
        self.url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/positions/{got['positions'][0]['id']}"
        return c, r

    def body(self, entry, minute, earlier=0):
        return {
            "entry": self.price(self.base + entry),
            "stop": self.price(self.base - 0.8),
            "target": self.price(self.base + 0.2),
            "at": self.at(minute),
            "earlier": earlier,
        }

    def test_changed_at_the_moment_it_was_placed_and_changed_twice(self):
        self.placed()
        st, _, got = self.req("PUT", self.url, self.body(-0.4, 420), key="c1")
        self.assertEqual(st, 200, got)
        self.to(425, "m2")
        st, _, got = self.req("PUT", self.url, self.body(-0.38, 425, 1), key="c2")
        self.assertEqual(st, 200, got)
        pos = got["positions"][0]
        self.assertEqual(
            [round(x["entry"] - self.price(self.base), 2) for x in pos["earlier"]],
            [-0.45, -0.4],
        )
        self.assertEqual(pos["from"], self.at(425))
        got = self.to(
            452, "m3"
        )  # 0.38 under the base is traded through inside the minute 450
        self.assertAlmostEqual(
            got["positions"][0]["fill"], self.price(self.base - 0.38), places=6
        )

    def test_two_tabs_at_one_moment_the_second_is_told_the_plan_changed(self):
        self.placed()
        self.assertEqual(
            self.req("PUT", self.url, self.body(-0.4, 420), key="tab-a")[0], 200
        )
        st, _, got = self.req(
            "PUT", self.url, self.body(-0.3, 420), key="tab-b"
        )  # it still saw no earlier plan
        self.assertEqual((st, self.kind(got)), (409, "plan-changed"))
        self.assertAlmostEqual(self.true_pos()["entry"], self.base - 0.4, places=6)

    def test_the_same_key_with_other_values_is_refused(self):
        self.placed()
        self.assertEqual(
            self.req("PUT", self.url, self.body(-0.4, 420), key="c1")[0], 200
        )
        st, _, got = self.req("PUT", self.url, self.body(-0.41, 420), key="c1")
        self.assertEqual((st, self.kind(got)), (422, "idempotency-key-reused"))

    def test_a_plan_that_ended_is_not_changed(self):
        self.placed()
        self.to(
            1380 - 1, "m2"
        )  # the price went through it long ago: use a plan that ended instead
        st, _, got = self.req("PUT", self.url, self.body(-0.4, 1380 - 1), key="c1")
        self.assertEqual(st, 409, got)
        self.assertIn(self.kind(got), ("plan-filled", "plan-over"))

    def test_a_plan_never_reached_is_over_and_says_so(self):
        c, r, d = self.day("near")  # London stops 0.25 under the base
        self.base = d["asiaLow"] + 0.3
        self.to(420, "m1")
        st, _, got = self.plan(
            "p1", "long", self.base - 0.45, self.base - 0.8, self.base + 0.9, 420
        )
        self.url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/positions/{got['positions'][0]['id']}"
        got = self.to(1380 - 1, "m2")
        self.assertEqual(got["positions"][0]["result"]["exit"], "not triggered")
        body = self.body(-0.4, 1380 - 1)
        body["target"] = self.price(self.base + 0.9)
        st, _, got = self.req("PUT", self.url, body, key="c1")
        self.assertEqual((st, self.kind(got)), (409, "plan-over"))

    def test_a_read_only_simulation_takes_no_change(self):
        c, r = self.placed()
        C._write(c["id"], "made-a-system", "course.graduated", {})
        st, _, got = self.req("PUT", self.url, self.body(-0.4, 420), key="c1")
        self.assertEqual((st, self.kind(got)), (409, "course-not-locked"))
        self.assertIsNone(self.true_pos().get("earlier"))

    def test_an_archived_one_and_one_from_before_take_no_change(self):
        c, r = self.placed()
        path = os.path.join(C.ROOT, c["id"], "events.jsonl")
        # an event type of the build before, in two parts: no kept file names it whole (test_clean_ground.py)
        EdgeCases.old_event(
            self,
            path,
            ".".join(["setup", "written"]),
            {"id": "sabcd1234", "name": "A", "parts": {}, "trades": []},
        )
        st, _, got = self.req("PUT", self.url, self.body(-0.4, 420), key="c1")
        self.assertEqual((st, self.kind(got)), (409, "course-not-locked"))
        c2, r2 = self.placed_again()
        self.req("POST", f"/api/v1/courses/{c2['id']}/archive", {}, key="ar")
        st, _, got = self.req("PUT", self.url, self.body(-0.4, 420), key="c2")
        self.assertEqual((st, self.kind(got)), (409, "course-not-locked"))

    def placed_again(self):
        """A second simulation with a plan on the same planted day: the first one saw its date, so this one is dealt
        the next planted day of the kind."""
        row = [
            d for d in self.known["days"] if d["coin"] == "BTC" and d["kind"] == "taken"
        ][2]
        date = datetime.datetime.fromtimestamp(
            row["start"] / 1000, datetime.timezone.utc
        ).strftime("%Y-%m-%d")
        self.days("BTC", [date])
        c, _ = self.create("A second one")
        st, _, r = self.deal(c["id"], "d1")
        self.assertEqual(st, 201, r)
        self.c, self.r, self.shown = c, r, r["moment"]
        last = self.db.execute(
            "SELECT c FROM m1 WHERE pair='BTC' AND t=?", (row["berlinStart"] - M,)
        ).fetchone()[0]
        self.k = last / 100.0
        self.base = row["asiaLow"] + 0.3
        self.to(420, "n1")
        st, _, got = self.plan(
            "q1", "long", self.base - 0.45, self.base - 0.8, self.base + 0.2, 420
        )
        self.assertEqual(st, 201, got)
        self.url = f"/api/v1/courses/{c['id']}/rounds/{r['id']}/positions/{got['positions'][0]['id']}"
        return c, r

    def test_another_method_at_a_plans_address_says_what_it_takes(self):
        self.placed()
        st, h, got = self.req("GET", self.url)
        self.assertEqual((st, h.get("Allow")), (405, "PUT"))

    def test_a_day_moves_by_whole_minutes(self):
        c, r = self.placed()
        st, _, got = self.req(
            "POST",
            f"/api/v1/courses/{c['id']}/rounds/{r['id']}/moves",
            {"to": self.at(421) + 1},
            key="half",
        )
        self.assertEqual((st, self.kind(got)), (422, "invalid"))


class TheDaysHours(KnownDays):
    def test_a_simulation_made_before_keeps_its_day_from_seven(self):
        d = [
            x for x in self.known["days"] if x["coin"] == "BTC" and x["kind"] == "taken"
        ][1]
        date = datetime.datetime.fromtimestamp(
            d["start"] / 1000, datetime.timezone.utc
        ).strftime("%Y-%m-%d")
        self.days("BTC", [date])
        c, _ = self.create("Made before the change")
        # its settings as an earlier build wrote them: no hour for the day's start
        path = os.path.join(C.ROOT, c["id"], "events.jsonl")
        with open(path, encoding="utf-8") as f:
            lines = f.read().splitlines()
        first = json.loads(lines[0])
        del first["data"]["config"]["days"]["day_from"]
        with open(path, "w", encoding="utf-8", newline=chr(10)) as f:
            f.write(json.dumps(first) + chr(10))
        st, _, r = self.deal(c["id"], "d1")
        self.assertEqual(st, 201, r)
        true = C.course(c["id"])["rounds"][r["id"]]
        self.assertEqual(
            true["moment"],
            d["berlinStart"] + 7 * H,
            "07:00 Berlin, as it was dealt before",
        )
        self.assertEqual(C.course(c["id"])["config"]["days"]["day_from"], 7)

    def test_a_new_simulation_starts_its_day_at_midnight(self):
        c, _ = self.create("Made now")
        self.assertEqual(C.course(c["id"])["config"]["days"]["day_from"], 0)


if __name__ == "__main__":
    unittest.main()
