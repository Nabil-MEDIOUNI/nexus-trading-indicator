"""The check (docs/simulator-design.md, The measures, 1. Agreement. the old plan (git 118643b9^), phase 7).

A new day's calls are sealed with the locked version before the day is served. Once the day reaches its end his plans and
the calls are matched one to one. The agreement shows his trades found, his passes left alone and the forming, each with
its range, only after his bar. A run again is shown apart. He can say the system is right on a day. On the made up history
of tests/fixtures/known-history.js, Claude a script. Run with: npm run test:server"""

import time
import unittest

import test_server  # noqa: F401 - every server test imports it first: nothing touches cockpit/data
import test_simulator_conditions as TC

import simulator_check as X
import simulator_conditions as K
import simulator_courses as C

M = 60000
LONDON = "London took the Asia low and closed back above it, so I wanted the 15m gap."


class CheckBase(TC.ConditionsBase):
    def settle(self, sid, key="first"):
        later = [
            self.trade("long", LONDON, 420, f"{key}b1"),
            self.trade("long", LONDON, 420, f"{key}b2"),
        ]
        for i, pid in enumerate(later):
            self.post(f"/positions/{pid}/point", {"to": sid}, f"{key}pt{i}")
        self.ids += later
        self.read_all(f"{key}rd")
        self.assertEqual(self.act(f"/setups/{sid}/settle", {}, f"{key}st")[0], 200)

    def locked(self):
        """The London longs, their conditions kept, settled and locked: version 1. The first day ended at its end."""
        sid, ids = self.setup_ready()
        self.settle(sid)
        st, _, got = self.act(f"/setups/{sid}/lock", {}, "lock1")
        self.assertEqual(st, 200, got)
        self.end_day("e1")
        return sid, ids

    def end_day(self, key, why=None):
        self.to(1379, f"{key}-m")  # 23:59 Berlin: the day's last minute
        st, _, got = self.post("/end", {"why": why} if why else {}, key)
        self.assertEqual(st, 200, got)

    def deal_day(self, kind, key, nth=2):
        """A planted day of that kind made readable, then dealt: it becomes the day the helpers act on."""
        row = [
            d for d in self.known["days"] if d["coin"] == "BTC" and d["kind"] == kind
        ][nth]
        self.days("BTC", [TC.TH.TD.TP.date_of(row)])
        st, _, got = self.req(
            "POST", f"/api/v1/courses/{self.c['id']}/rounds", {"kind": "blind"}, key=key
        )
        self.assertEqual(st, 201, got)
        self.r, self.row, self.base = got, row, row["asiaLow"] + 0.3
        self.shown = got["moment"]  # the day's first moment as the page is told it
        last = self.db.execute(
            "SELECT c FROM m1 WHERE pair=? AND t=?", ("BTC", row["berlinStart"] - M)
        ).fetchone()[0]
        self.k = last / 100.0  # the page's prices: the day's first price reads 100
        return row

    def agreement(self, sid):
        return next(s for s in self.how()["setups"] if s["id"] == sid)["agreement"]


class TheSeal(CheckBase):
    def test_a_new_days_calls_are_sealed_with_the_locked_version_before_the_day_is_served(
        self,
    ):
        sid, _ = self.locked()
        self.deal_day("taken", "deal2")
        events = C.LOG.read(self.c["id"])["events"]
        dealt = next(
            i
            for i, e in enumerate(events)
            if e["type"] == "round.dealt" and f"r{e['n']}" == self.r["id"]
        )
        self.assertEqual(
            events[dealt + 1]["type"], "round.sealed", "the seal is the very next event"
        )
        sealed = events[dealt + 1]["data"]["calls"]
        self.assertEqual([(x["setup"], x["version"]) for x in sealed], [(sid, 1)])
        kinds = [e["kind"] for e in sealed[0]["events"]]
        self.assertEqual(
            kinds,
            ["forming", "cancel"],
            "London takes the Asia low, the plan is called off once London is over",
        )
        # the calls are never shown on a day still being traded
        self.assertNotIn("check", self.req("GET", self.url(""))[2])

    def test_a_day_dealt_before_the_lock_has_no_seal_and_is_served(self):
        sid, _ = self.setup_ready()
        self.settle(sid)
        self.assertEqual(
            self.act(f"/setups/{sid}/lock", {}, "lock1")[0], 200
        )  # locked while the day is open
        st, _, got = self.req(
            "GET",
            self.url(f"/candles?tf=15m&from={self.shown - 7200000}&to={self.shown}"),
        )
        self.assertEqual(st, 200, got)
        self.assertNotIn("sealed", C.course(self.c["id"])["rounds"][self.r["id"]])

    def test_a_seal_that_fails_at_the_deal_is_written_at_the_first_chart(self):
        sid, _ = self.locked()
        real = K.reader

        def broken(q, **k):
            if q.get("do") == "calls":
                raise C.Problem(502, "reader-failed", "The reader did not answer", "x")
            return real(q, **k)

        K.reader = broken
        try:
            self.deal_day("taken", "deal2")  # the deal answers: the day is dealt
        finally:
            K.reader = real
        self.assertNotIn("sealed", C.course(self.c["id"])["rounds"][self.r["id"]])
        st, _, got = self.req(
            "GET",
            self.url(f"/candles?tf=15m&from={self.shown - 7200000}&to={self.shown}"),
        )
        self.assertEqual(st, 200, got)
        self.assertIn(
            "sealed",
            C.course(self.c["id"])["rounds"][self.r["id"]],
            "sealed before it was served",
        )

    def test_with_no_setup_locked_nothing_is_sealed(self):
        self.setup_ready()
        self.end_day("e1")
        self.deal_day("taken", "deal2")
        self.assertNotIn(
            "round.sealed", [e["type"] for e in C.LOG.read(self.c["id"])["events"]]
        )


class TheAgreement(CheckBase):
    def test_his_trade_found_his_pass_left_alone_the_forming_each_with_its_range_after_his_bar(
        self,
    ):
        sid, _ = self.locked()
        self.deal_day("taken", "deal2")
        shown2 = self.shown
        self.to(445, "m445")  # 08:25 Berlin: the close the system's call forms at
        pid = self.trade("long", LONDON, 445, "his")
        self.post(f"/positions/{pid}/point", {"to": sid}, "hispt")
        self.end_day("e2")
        self.deal_day("near", "deal3")
        self.end_day("e3", why="London never took the Asia low.")
        a = self.agreement(sid)
        self.assertIsNone(a["sealed"], "no number before his bar")
        st, _, got = self.act(
            f"/setups/{sid}/agreement", {"trades": 70, "passes": 70}, "bar"
        )
        self.assertEqual(st, 200, got)
        a = self.agreement(sid)
        one = a["sealed"]["1"]
        self.assertEqual((one["trades"]["found"], one["trades"]["of"]), (1, 1))
        self.assertEqual((one["passes"]["alone"], one["passes"]["of"]), (1, 1))
        self.assertEqual(
            (one["forming"]["same"], one["forming"]["of"]), (1, 1), "both called off"
        )
        self.assertEqual(one["trades"]["range"], X.wilson(1, 1))
        self.assertEqual(one["beyond_chance"], 1.0)
        self.assertEqual((one["days"], one["gaps"]["median"]), (2, 0))
        self.assertIsNone(a["rerun"], "nothing run again yet")
        # the finished day shows its sealed calls at its shown times
        day2 = next(
            r
            for r in self.req("GET", f"/api/v1/courses/{self.c['id']}/rounds")[2][
                "rounds"
            ]
            if r["n"] == 2
        )
        got = self.req("GET", f"/api/v1/courses/{self.c['id']}/rounds/{day2['id']}")[2]
        self.assertEqual(got["check"][0]["events"][0]["t"], shown2 + (445 + 60) * M)
        self.assertFalse(
            any(
                k in e
                for e in got["check"][0]["events"]
                for k in ("entry", "stop", "target", "price")
            ),
            "no price",
        )
        # run again: the conditions of now on the same days, shown apart
        st, _, got = self.act(f"/setups/{sid}/rerun", {}, "rr")
        self.assertEqual(st, 202, got)
        t0 = time.time()
        while not self.agreement(sid)["rerun"]:
            self.assertLess(time.time() - t0, 120)
            time.sleep(0.3)
        rr = self.agreement(sid)["rerun"]
        self.assertEqual(
            # every finished day, the first one he learned on too: its five London longs, one found within the gap
            (
                rr["version"],
                rr["days"],
                rr["trades"]["found"],
                rr["trades"]["of"],
                rr["passes"]["alone"],
            ),
            (1, 3, 2, 6, 1),
        )
        # where they agree there is nothing to say
        st, _, got = self.act(f"/setups/{sid}/right", {"round": day2["id"]}, "right0")
        self.assertEqual((st, self.kind(got)), (409, "they-agree"))
        # a day where they differ: the system calls on a taken day he passes (the index is built forward: a later day)
        self.deal_day("taken", "deal4", nth=5)
        self.end_day("e4", why="Not for me today.")
        day4 = self.r["id"]
        self.assertEqual(self.agreement(sid)["sealed"]["1"]["passes"]["of"], 2)
        self.assertEqual(self.agreement(sid)["sealed"]["1"]["passes"]["alone"], 1)
        st, _, got = self.act(f"/setups/{sid}/right", {"round": day4}, "right")
        self.assertEqual(st, 200, got)
        self.assertEqual(
            self.agreement(sid)["sealed"]["1"]["passes"]["of"],
            1,
            "the day stops counting toward the setup",
        )

    def test_a_seal_written_before_a_change_counts_for_its_own_version(self):
        sid, ids = self.locked()
        self.deal_day("taken", "deal2")
        self.act(
            f"/lines/{ids['Your stop']}/condition/correct",
            {"words": "Two percent under it."},
            "fix",
        )
        self.act(f"/lines/{ids['Your stop']}/condition/keep", {}, "fixk")
        self.assertEqual(self.act(f"/setups/{sid}/lock", {}, "lock2")[0], 200)
        self.end_day("e2", why="Nothing of mine.")
        self.act(f"/setups/{sid}/agreement", {"trades": 50, "passes": 50}, "bar")
        a = self.agreement(sid)
        self.assertEqual(
            (sorted(a["sealed"]), a["latest"]),
            (["1"], 2),
            "the day dealt under version 1 counts for it",
        )

    def test_the_gap_allowed_is_written_with_his_bar_and_a_new_bar_keeps_the_old_one(
        self,
    ):
        sid, _ = self.locked()
        st, _, got = self.act(
            f"/setups/{sid}/agreement", {"trades": 60, "passes": 60, "gap": 45}, "bar1"
        )
        self.assertEqual(st, 200, got)
        self.act(
            f"/setups/{sid}/agreement", {"trades": 60, "passes": 60, "gap": 20}, "bar2"
        )
        a = self.agreement(sid)
        self.assertEqual((a["bar"]["gap"], a["bars_earlier"][0]["gap"]), (20, 45))
        st, _, got = self.act(
            f"/setups/{sid}/agreement", {"trades": 60, "passes": 60, "gap": 0}, "bar3"
        )
        self.assertEqual((st, self.kind(got)), (422, "invalid"))

    def test_an_address_of_nothing_under_the_check_is_not_found(self):
        sid, _ = self.locked()
        for tail in ("/check", "/check/gap", "/check/a/b", "/setups/s999/agreement"):
            st, _, got = self.req(
                "POST", f"/api/v1/courses/{self.c['id']}{tail}", {}, key=f"x{tail}"
            )
            self.assertEqual(st, 404, (tail, got))


class Matching(unittest.TestCase):
    """The rules of the match on days built by hand: every number is known."""

    def course(
        self, gap=30
    ):  # the gap is his bar's now: kept here only for the call's shape
        return X._blank(
            {
                "status": "locked",
                "setups": {"s1": {"status": "named", "side": "long"}},
                "locks": {"s1": [{"conditions": {"side": "long"}}]},
                "gap": gap,
            }
        )

    def day(self, positions, passed=False, moment=100, end=100):
        return {
            "status": "done",
            "moment": moment,
            "end": end,
            "pass": {"why": "x"} if passed else None,
            "positions": positions,
        }

    def plan(self, at, cancelled=False, filled=None, closed=None):
        closed_ = (
            {"exit": "cancelled"}
            if cancelled
            else ({"exit": "target", "closed_at": closed} if closed else None)
        )
        return {
            "id": f"p{at}",
            "at": at,
            "side": "long",
            "setup": "s1",
            "submitted": True,
            "filled_at": filled,
            "closed": closed_,
        }

    def forming(self, t, plan="a"):
        return {"kind": "forming", "t": t, "plan": plan}

    def test_one_to_one_by_the_nearest_order_moment_within_the_gap(self):
        c = self.course()
        r = self.day([self.plan(10 * M), self.plan(50 * M)])
        events = [
            self.forming(12 * M, "a"),
            self.forming(11 * M, "b"),
            self.forming(200 * M, "c"),
        ]
        plans, pairs, rest, apart, _ = X.day_of(c, "s1", r, events, 30 * M, "long")
        self.assertEqual(
            [(p["at"] // M, e["t"] // M) for p, e, _ in pairs],
            [(10, 11)],
            "the nearest, once each",
        )
        self.assertEqual(
            sorted(e["t"] // M for e in rest), [12, 200], "the calls he did not take"
        )

    def test_a_call_while_his_position_was_open_is_counted_apart(self):
        c = self.course(gap=5)
        r = self.day([self.plan(0, filled=1 * M, closed=60 * M)])
        m = X.measures(c, "s1", [(r, [self.forming(25 * M)])], 5, "long")
        self.assertEqual((m["apart"], m["extra"], m["trades"]["found"]), (1, 0, 0))

    def test_the_order_moment_is_when_he_placed_it_never_a_later_change(self):
        c = self.course()
        p = {**self.plan(10 * M), "from": 60 * M}  # placed at 10:00, changed at 11:00
        plans, pairs, rest, _, _ = X.day_of(
            c, "s1", self.day([p]), [self.forming(12 * M)], 30 * M, "long"
        )
        self.assertEqual((len(pairs), rest), (1, []))

    def test_they_differ_when_a_plan_of_his_is_not_found_even_with_a_call_elsewhere(
        self,
    ):
        c = self.course()
        r = self.day([self.plan(10 * M)])
        self.assertTrue(
            X.differs(c, "s1", r, [self.forming(300 * M)], 30 * M, "long"),
            "his trade at 10:00, its call at 15:00",
        )
        self.assertFalse(X.differs(c, "s1", r, [self.forming(20 * M)], 30 * M, "long"))
        self.assertTrue(
            X.differs(
                c,
                "s1",
                self.day([], passed=True),
                [self.forming(20 * M)],
                30 * M,
                "long",
            )
        )

    def test_each_version_is_matched_with_its_own_side(self):
        c = self.course()
        c["locks"]["s1"] = [
            {"version": 1, "conditions": {"side": "long"}},
            {"version": 2, "conditions": {"side": "short"}},
        ]
        self.assertEqual(
            (X.side_of(c, "s1", 1), X.side_of(c, "s1", 2)), ("long", "short")
        )
        r = self.day([self.plan(10 * M)])
        self.assertEqual(
            len(
                X.day_of(
                    c, "s1", r, [self.forming(10 * M)], 30 * M, X.side_of(c, "s1", 2)
                )[1]
            ),
            0,
        )

    def test_a_day_ended_early_never_counts(self):
        self.assertFalse(X.counted({"status": "done", "moment": 50, "end": 100}))
        self.assertTrue(X.counted({"status": "done", "moment": 100, "end": 100}))

    def test_the_range_and_chance_taken_out(self):
        self.assertEqual(X.wilson(18, 20), [70, 97])
        self.assertIsNone(X.wilson(0, 0))
        self.assertEqual(X.kappa(10, 0, 0, 10), 1.0)
        self.assertEqual(X.kappa(5, 5, 5, 5), 0.0)


if __name__ == "__main__":
    unittest.main()
