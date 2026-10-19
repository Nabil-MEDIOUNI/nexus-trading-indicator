"""The Found list (D134; the trader, 2026-10-16: "a new list of automated findings ... only draw the position and don't run or
talk into the conversation of that trade ... once I see the trades and if I see one is valid I will click the go"). A finding
is a position the finder proposes; it stays out of the trader's trades until taken, then it is a trade of their own waiting
for Go; set aside, it keeps the trader's reason; no outcome is ever kept.
Run with: npm run test:server"""

import os
import unittest

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server

AT = 1791099300000  # Sun 4 Oct 2026 09:35 Berlin
ONE = {
    "id": "found|SOL|1791099300000|-1",
    "coin": "SOL",
    "tf": "5m",
    "side": -1,
    "kz": "London",
    "setup": "London Asia Sweep, 5m CHoCH 0.5",
    "orderAt": AT,
    "touchAt": AT - 10 * 60000,
    "entry": 121.1171,
    "stop": 121.2821,
    "target": 120.8696,
    "facts": [{"t": AT - 10 * 60000, "text": "Price touched the Asia high (121.27)"}],
    "outcome": {"filled": True, "exit": "target", "R": 1.5},
}


class Found(base.ServerCase):
    def setUp(self):
        super().setUp()
        os.makedirs(server.LAB_DIR, exist_ok=True)
        for f in os.listdir(server.LAB_DIR):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(server.LAB_DIR, f))

    def post(self, path, body):
        return self.api.call("POST", path, body)

    def listed(self):
        return self.api.call("GET", "/api/lab/findings")[1]["findings"]

    def test_a_finding_is_listed_apart_without_its_outcome_and_never_among_the_trades(
        self,
    ):
        status, got = self.post("/api/lab/findings/import", {"findings": [ONE]})
        self.assertEqual((status, got["added"]), (200, 1))
        (f,) = self.listed()
        self.assertEqual(
            (f["setup"], f["status"], f["entry"]), (ONE["setup"], "new", ONE["entry"])
        )
        self.assertNotIn(
            "outcome", f
        )  # the trader judges a setup before knowing how it went
        self.assertEqual(self.api.call("GET", "/api/lab/trades")[1]["trades"], [])

    def test_taken_it_is_a_trade_of_the_traders_waiting_for_go_and_set_aside_it_keeps_the_reason(
        self,
    ):
        self.post("/api/lab/findings/import", {"findings": [ONE]})
        status, got = self.post("/api/lab/findings/take", {"id": ONE["id"]})
        self.assertEqual(status, 200, got)
        t = got["trade"]
        self.assertEqual(
            (t["source"], t["name"], t["coin"], t["entryTime"], t["entry"], t["ready"]),
            ("mine", ONE["setup"], "SOL", AT, ONE["entry"], False),
        )
        self.assertEqual(got["finding"]["status"], "taken")
        self.assertEqual(got["finding"]["tradeId"], t["id"])
        # taken twice: the same trade
        self.assertEqual(
            self.post("/api/lab/findings/take", {"id": ONE["id"]})[1]["trade"]["id"],
            t["id"],
        )
        # another one set aside: the reason is the trader's, and a reason is asked
        two = dict(
            ONE,
            id="found|SOL|2|1",
            side=1,
            entry=100.0,
            stop=99.0,
            target=101.5,
            orderAt=AT + 3600000,
        )
        self.post("/api/lab/findings/import", {"findings": [two]})
        self.assertEqual(
            self.post("/api/lab/findings/dismiss", {"id": two["id"], "why": ""})[0], 400
        )
        got = self.post(
            "/api/lab/findings/dismiss",
            {"id": two["id"], "why": "the sweep came in the first minutes"},
        )[1]
        self.assertEqual(
            (got["finding"]["status"], got["finding"]["why"]),
            ("not mine", "the sweep came in the first minutes"),
        )
        # the next run of the finder keeps both states
        self.post("/api/lab/findings/import", {"findings": [ONE, two]})
        states = {f["id"]: f["status"] for f in self.listed()}
        self.assertEqual(states, {ONE["id"]: "taken", two["id"]: "not mine"})
        self.assertEqual(
            self.post("/api/lab/findings/reopen", {"id": two["id"]})[1]["finding"][
                "status"
            ],
            "new",
        )

    def test_its_result_checklist_and_claudes_view_are_kept_as_the_finder_gave_them(
        self,
    ):
        # the trader, 2026-10-16: "the found trades should give the same indication if it's won or loss like the my trades list"
        one = dict(
            ONE,
            result={"exit": "target", "R": 1.5, "at": AT + 3600000},
            checks=[
                {
                    "key": "sweep",
                    "title": "Sweep",
                    "ok": True,
                    "fact": "Price took the Asia high",
                    "t": AT,
                }
            ],
            claude={
                "verdict": "TAKE",
                "why": "Clean as the trader's",
                "against": "none",
            },
        )
        self.post("/api/lab/findings/import", {"findings": [one]})
        (f,) = self.listed()
        self.assertEqual(f["result"], {"exit": "target", "R": 1.5, "at": AT + 3600000})
        self.assertEqual(
            (f["checks"][0]["key"], f["claude"]["verdict"]), ("sweep", "TAKE")
        )
        self.assertFalse(f["adjusted"])
        # D136: a loser shown with the stop that would have held is marked so, in hindsight
        self.post(
            "/api/lab/findings/import",
            {"findings": [dict(one, id="found|SOL|2|1", adjusted=True)]},
        )
        self.assertTrue(
            [x for x in self.listed() if x["id"] == "found|SOL|2|1"][0]["adjusted"]
        )
        bad = dict(one, id="found|SOL|3|1", result={"exit": "maybe", "R": 2})
        self.post("/api/lab/findings/import", {"findings": [bad]})
        self.assertIsNone(
            [x for x in self.listed() if x["id"] == bad["id"]][0]["result"]
        )

    def test_each_source_replaces_only_its_own_untouched_findings(self):
        # D137: the session edge program's thousands beside the finder's list, neither wiping the other
        edge = [dict(ONE, id=f"found|SOL|{k}|1|se") for k in range(3)]
        self.post("/api/lab/findings/import", {"findings": [ONE]})
        status, got = self.post(
            "/api/lab/findings/import", {"findings": edge, "source": "edge"}
        )
        self.assertEqual((status, got["findings"]), (200, 4))
        self.assertEqual(
            sorted(f["source"] for f in self.listed()),
            ["edge", "edge", "edge", "finder"],
        )
        # the finder's next run leaves the edge findings standing, the edge's next run replaces its own
        self.post("/api/lab/findings/import", {"findings": []})
        self.assertEqual([f["source"] for f in self.listed()], ["edge"] * 3)
        self.post("/api/lab/findings/import", {"findings": edge[:1], "source": "edge"})
        self.assertEqual(len(self.listed()), 1)
        status, _ = self.post(
            "/api/lab/findings/import", {"findings": [], "source": "other"}
        )
        self.assertEqual(status, 400)
        many = [dict(ONE, id=f"found|SOL|{k}|1|se") for k in range(2500)]
        status, got = self.post(
            "/api/lab/findings/import", {"findings": many, "source": "edge"}
        )
        self.assertEqual((status, got["findings"]), (200, 2500))

    def test_a_window_outside_the_killzones_and_a_close_after_36_hours_are_kept(self):
        # D139: the trader, "How can we trade the outside?" and "the trades should not take more than ... one day and a half"
        one = dict(
            ONE,
            id="found|SOL|9|1|e2s1",
            kz="Out2",
            result={"exit": "time", "R": 0.42, "at": AT + 36 * 3600000},
        )
        status, _ = self.post(
            "/api/lab/findings/import", {"findings": [one], "source": "edge"}
        )
        self.assertEqual(status, 200)
        (f,) = self.listed()
        self.assertEqual(
            (f["kz"], f["result"]["exit"], f["result"]["R"]), ("Out2", "time", 0.42)
        )
        status, _ = self.post(
            "/api/lab/findings/import",
            {
                "findings": [dict(one, id="found|SOL|10|1", kz="Asia")],
                "source": "autopsy",
            },
        )
        self.assertEqual(
            status, 200
        )  # D145: the autopsy program's setups trade every window, Asia too
        self.assertEqual(sorted(f["kz"] for f in self.listed()), ["Asia", "Out2"])

    def test_the_forward_record_keeps_a_detected_trade_and_drops_an_old_forming_one(
        self,
    ):
        # D153: the detector sees two days; a trade it entered stays as the forward test, a forming one that left goes
        closed = dict(
            ONE,
            id="live|SOL|autopsy|L1|1|-1",
            live={"state": "closed", "since": AT},
            result={"exit": "target", "R": 1.5, "at": AT + 3600000},
        )
        forming = dict(
            ONE,
            id="live|SOL|autopsy-forming|2|-1",
            entry=None,
            stop=None,
            target=None,
            live={"state": "forming", "since": AT},
        )
        self.post(
            "/api/lab/findings/import",
            {"findings": [closed, forming], "source": "live"},
        )
        newer = dict(
            ONE, id="live|SOL|autopsy|L1|3|-1", live={"state": "entry", "since": AT}
        )
        self.post("/api/lab/findings/import", {"findings": [newer], "source": "live"})
        ids = {f["id"] for f in self.listed()}
        self.assertEqual(ids, {closed["id"], newer["id"]})
        # the forward test's closed trade is in the statistics' trades as the source forward
        status, got = self.api.call("GET", "/api/reports/trades")
        fwd = [t for t in got["trades"] if t["source"] == "forward"]
        self.assertEqual([(t["id"], t["R"]) for t in fwd], [(closed["id"], 1.5)])

    def test_a_forward_loss_goes_to_review_by_itself_and_a_taken_trade_still_gets_its_result(
        self,
    ):
        # D157, the trader: "the losing trades should go to review by default ... the winning ones, my choice"
        lost = dict(
            ONE,
            id="live|SOL|autopsy|L1|1|-1",
            live={"state": "closed", "since": AT},
            result={"exit": "stop", "R": -1.0, "at": AT + 3600000},
        )
        won = dict(
            ONE,
            id="live|SOL|autopsy|L1|2|-1",
            live={"state": "closed", "since": AT},
            result={"exit": "target", "R": 1.5, "at": AT + 3600000},
        )
        running = dict(
            ONE, id="live|SOL|autopsy|L1|3|-1", live={"state": "active", "since": AT}
        )
        backtest_loss = dict(
            ONE,
            id="found|SOL|1|-1",
            result={"exit": "stop", "R": -1.0, "at": AT + 3600000},
        )
        self.post(
            "/api/lab/findings/import",
            {"findings": [backtest_loss], "source": "autopsy"},
        )
        status, got = self.post(
            "/api/lab/findings/import",
            {"findings": [lost, won, running], "source": "live"},
        )
        self.assertEqual((status, got["toReview"]), (200, 1))
        by = {f["id"]: f for f in self.listed()}
        self.assertEqual(
            (by[lost["id"]]["status"], by[lost["id"]].get("autoTaken")),
            ("taken", True),
        )
        self.assertEqual(by[won["id"]]["status"], "new")
        self.assertEqual(
            by[backtest_loss["id"]]["status"], "new"
        )  # a backtest loss waits for the button
        trades = self.api.call("GET", "/api/lab/trades")[1]["trades"]
        self.assertEqual([t["id"] for t in trades], [by[lost["id"]]["tradeId"]])
        # the trader adds the running one; the detector's next run brings its result and it keeps its review
        self.post("/api/lab/findings/take", {"id": running["id"]})
        ended = dict(
            running,
            live={"state": "closed", "since": AT},
            result={"exit": "target", "R": 1.5, "at": AT + 7200000},
        )
        _, got = self.post(
            "/api/lab/findings/import",
            {"findings": [lost, won, ended], "source": "live"},
        )
        self.assertEqual(got["toReview"], 0)  # taken once, never twice
        f = next(x for x in self.listed() if x["id"] == running["id"])
        self.assertEqual((f["status"], f["result"]["R"]), ("taken", 1.5))
        self.assertEqual(len(self.api.call("GET", "/api/lab/trades")[1]["trades"]), 2)

    def test_a_retired_setup_raises_no_new_trade_and_its_open_one_runs_on(self):
        # D157, the trader: "remove the losing setups from detection"
        running = dict(
            ONE, id="live|SOL|autopsy|L1|1|-1", live={"state": "active", "since": AT}
        )
        self.post("/api/lab/findings/import", {"findings": [running], "source": "live"})
        status, got = self.post(
            "/api/settings", {"retired": [ONE["setup"].split(", ")[0]]}
        )
        self.assertEqual(
            (status, got["settings"]["retired"]), (200, ["London Asia Sweep"])
        )
        fresh = dict(
            ONE,
            id="live|SOL|autopsy|L1|2|-1",
            orderAt=AT + 3600000,
            live={"state": "entry", "since": AT + 3600000},
        )
        forming = dict(
            ONE,
            id="live|SOL|autopsy-forming|3|-1",
            setup="London Asia Sweep (forming)",
            entry=None,
            stop=None,
            target=None,
            live={"state": "forming", "since": AT},
        )
        ended = dict(
            running,
            live={"state": "closed", "since": AT},
            result={"exit": "target", "R": 1.5, "at": AT + 60000},
        )
        self.post(
            "/api/lab/findings/import",
            {"findings": [ended, fresh, forming], "source": "live"},
        )
        by = {f["id"]: f for f in self.listed()}
        self.assertEqual(set(by), {running["id"]})
        self.assertEqual(by[running["id"]]["result"]["R"], 1.5)
        self.post("/api/settings", {"retired": []})

    def test_a_forming_setup_whose_window_ended_stays_two_hours_as_expired_and_one_that_traded_gives_way(
        self,
    ):
        # D157, the trader: "the forming trades, all of them gone after a refresh"
        forming = dict(
            ONE,
            id="live|SOL|autopsy-forming|1|-1",
            setup="London Asia Sweep (forming)",
            entry=None,
            stop=None,
            target=None,
            plan={"level": 121.27, "entry": 121.1, "stop": 121.3, "target": 120.8},
            live={"state": "forming", "since": AT},
        )
        other = dict(
            forming,
            id="live|SOL|autopsy-forming|2|-1",
            touchAt=AT + 60000,
            setup="NY AM: London high reversal (forming)",
        )
        self.post(
            "/api/lab/findings/import", {"findings": [forming, other], "source": "live"}
        )
        by = {f["id"]: f for f in self.listed()}
        self.assertEqual(by[forming["id"]]["plan"]["stop"], 121.3)  # the plan is kept
        # the next run: the first became a trade, the second's window ended
        traded = dict(
            ONE,
            id="live|SOL|autopsy|L1|5|-1",
            touchAt=forming["touchAt"],
            setup="London Asia Sweep, 5m entry",
            live={"state": "active", "since": AT},
        )
        self.post("/api/lab/findings/import", {"findings": [traded], "source": "live"})
        by = {f["id"]: f for f in self.listed()}
        self.assertNotIn(forming["id"], by)
        self.assertEqual(by[other["id"]]["live"]["state"], "expired")
        # still there a run later, gone once two hours passed
        self.post("/api/lab/findings/import", {"findings": [traded], "source": "live"})
        self.assertIn(other["id"], {f["id"] for f in self.listed()})
        real = server.lab_store._now
        try:
            server.lab_store._now = lambda: real() + 2 * 3600 * 1000 + 1000
            self.post(
                "/api/lab/findings/import", {"findings": [traded], "source": "live"}
            )
        finally:
            server.lab_store._now = real
        self.assertNotIn(other["id"], {f["id"] for f in self.listed()})

    def test_live_findings_forming_without_a_position_and_the_live_filter(self):
        # D143, 10.9: the detector's findings under the source live; a forming one has a side and a time, no position yet
        forming = dict(
            ONE,
            id="live|SOL|london-forming|1|-1",
            entry=None,
            stop=None,
            target=None,
            live={"state": "forming", "since": AT},
        )
        entry = dict(
            ONE, id="live|SOL|london|2|-1", live={"state": "entry", "since": AT}
        )
        status, got = self.post(
            "/api/lab/findings/import", {"findings": [forming, entry], "source": "live"}
        )
        self.assertEqual((status, got["findings"]), (200, 2))
        states = {f["id"]: f["live"]["state"] for f in self.listed()}
        self.assertEqual(states, {forming["id"]: "forming", entry["id"]: "entry"})
        # a forming one without its side is refused, a live finding without a state is a plain finding
        bad = dict(forming, id="live|SOL|x|3|1", side=None)
        self.assertEqual(
            self.post(
                "/api/lab/findings/import", {"findings": [bad], "source": "live"}
            )[0],
            400,
        )
        # the live filter of the list: the live ones only, beside the finder's
        self.post("/api/lab/findings/import", {"findings": [ONE]})
        status, got = self.api.call("GET", "/api/lab/findings?live=1")
        self.assertEqual(status, 200)
        self.assertEqual(
            sorted(f["id"] for f in got["findings"]),
            sorted([forming["id"], entry["id"]]),
        )
        self.assertEqual(len(self.listed()), 3)
        # the detector's thread imports what the tool printed (a fake run here)
        import live_detect

        d = live_detect.Detector(
            server.COCKPIT_DIR,
            server.LAB_DIR,
            run=lambda: {"findings": [entry], "errors": []},
        )
        counts = d.once()
        self.assertEqual(
            (counts["live"], counts["findings"]), (1, 2)
        )  # the forming one, untouched, was replaced by this run
        self.assertEqual(
            [
                f["id"]
                for f in self.api.call("GET", "/api/lab/findings?live=1")[1]["findings"]
            ],
            [entry["id"]],
        )

    def test_the_server_ends_an_open_trade_from_the_minutes_and_a_stale_run_never_reopens_it(
        self,
    ):
        # D158, the trader: "it shows trades that already closed as still in trade" after the laptop slept
        import lab_store

        sell = dict(
            ONE,
            id="live|SOL|autopsy|L1|9|-1",
            live={"state": "active", "since": AT},
        )
        waiting = dict(
            ONE,
            id="live|SOL|autopsy|L1|10|-1",
            orderAt=AT,
            entry=121.2,
            live={"state": "entry", "since": AT},
        )
        self.post(
            "/api/lab/findings/import",
            {"findings": [sell, waiting], "source": "live"},
        )
        m = 60000
        # a sell from 121.1171: a minute that only fills the waiting order (121.2), then one at the stop (121.2821)
        rows = [
            [AT, 121.1, 121.15, 121.05, 121.1, 1],
            [AT + m, 121.1, 121.21, 121.0, 121.2, 1],
            [AT + 2 * m, 121.2, 121.29, 121.1, 121.25, 1],
        ]
        ended = lab_store.settle_live(
            server.LAB_DIR, lambda coin, a, b: rows, now=AT + 3 * m
        )
        by = {f["id"]: f for f in self.listed()}
        self.assertEqual(set(ended), {sell["id"], waiting["id"]})
        self.assertEqual(
            (by[sell["id"]]["live"]["state"], by[sell["id"]]["result"]),
            ("closed", {"exit": "stop", "R": -1.0, "at": AT + 2 * m}),
        )
        self.assertEqual(
            by[sell["id"]]["status"], "taken"
        )  # a forward loss goes to review
        # the detector's next run read stale candles and still says active: the trade stays ended
        self.post(
            "/api/lab/findings/import",
            {"findings": [sell, waiting], "source": "live"},
        )
        by = {f["id"]: f for f in self.listed()}
        self.assertEqual(by[sell["id"]]["result"]["exit"], "stop")
        self.assertEqual(by[waiting["id"]]["result"]["exit"], "stop")

    def test_the_detector_catches_up_at_once_after_a_wake_and_reads_back_to_its_last_run(
        self,
    ):
        # D158, the trader: "I can't have the system miss the trades it could have detected while the machine was closed"
        import live_detect

        calls, t = [], [1_000_000.0]
        d = live_detect.Detector(
            server.COCKPIT_DIR,
            server.LAB_DIR,
            run=lambda since=None: (
                calls.append(since) or {"findings": [], "errors": []}
            ),
            settle=lambda: calls.append("settle"),
            tick=0.01,
            clock=lambda: t[0],
        )
        self.assertTrue(d.status()["catchingUp"])  # nothing run yet: nothing to trust
        d.once()
        first = d.last_ok
        self.assertFalse(d.status()["catchingUp"])
        # eight hours asleep: the wall clock jumps, the next tick catches up from the last run
        t[0] += 8 * 3600
        d.woke_at = int(t[0] * 1000)
        self.assertTrue(d.status()["catchingUp"])
        self.assertTrue(d.catch_up())
        self.assertEqual([c for c in calls if c != "settle"][-1], first)
        self.assertFalse(d.status()["catchingUp"])
        self.assertIn("settle", calls)

    def test_a_forward_loss_with_a_long_setup_name_goes_to_review_and_the_import_goes_through(
        self,
    ):
        # D158: from 2026-10-18 22:06 every detection failed ("a text is longer than 120 characters"): a review's name holds
        # 120 characters, the setup's name with its conditions up to 300
        name = "After NY PM: NY AM high or low reversal, " + ", ".join(
            f"condition number {k} holds" for k in range(9)
        )
        self.assertGreater(len(name), 200)
        lost = dict(
            ONE,
            id="live|SOL|autopsy|L1|11|-1",
            setup=name,
            live={"state": "closed", "since": AT},
            result={"exit": "stop", "R": -1.0, "at": AT + 3600000},
        )
        status, got = self.post(
            "/api/lab/findings/import", {"findings": [lost], "source": "live"}
        )
        self.assertEqual((status, got["toReview"]), (200, 1))
        (t,) = self.api.call("GET", "/api/lab/trades")[1]["trades"]
        self.assertTrue(t["name"].startswith("After NY PM: NY AM high or low reversal"))
        self.assertLessEqual(len(t["name"]), 120)

    def test_a_trade_taken_out_of_review_stays_in_forward_and_is_not_sent_back(self):
        # D158, the trader: "remove it from review as well, and not delete the trade itself"
        lost = dict(
            ONE,
            id="live|SOL|autopsy|L1|12|-1",
            live={"state": "closed", "since": AT},
            result={"exit": "stop", "R": -1.0, "at": AT + 3600000},
        )
        self.post("/api/lab/findings/import", {"findings": [lost], "source": "live"})
        f = next(x for x in self.listed() if x["id"] == lost["id"])
        self.assertEqual(f["status"], "taken")
        status, got = self.post("/api/lab/findings/untake", {"id": lost["id"]})
        self.assertEqual((status, got["finding"]["status"]), (200, "new"))
        self.assertNotIn("tradeId", got["finding"])
        trades = self.api.call("GET", "/api/lab/trades")[1]["trades"]
        self.assertTrue(
            all(t.get("deletedAt") for t in trades)
        )  # the review copy in the bin
        # the detector's next run: the loss stays out of review, the trade stays in Forward
        _, got = self.post(
            "/api/lab/findings/import", {"findings": [lost], "source": "live"}
        )
        self.assertEqual(got["toReview"], 0)
        f = next(x for x in self.listed() if x["id"] == lost["id"])
        self.assertEqual((f["status"], f["result"]["R"]), ("new", -1.0))

    def test_a_bad_finding_is_refused(self):
        for bad in (
            dict(ONE, coin="XYZ"),
            dict(ONE, kz="Night"),
            dict(ONE, stop=120.0),
            "x",
        ):
            self.assertEqual(
                self.post("/api/lab/findings/import", {"findings": [bad]})[0], 400, bad
            )
        self.assertEqual(self.post("/api/lab/findings/take", {"id": "nope"})[0], 400)

    def test_a_review_of_a_system_trade_ends_with_keep_improve_or_retire(self):
        # D157, the trader: "see how to improve it if it's losing ... and remove the losing from detection"
        lost = dict(
            ONE,
            id="live|SOL|autopsy|L1|1|-1",
            live={"state": "closed", "since": AT},
            result={"exit": "stop", "R": -1.0, "at": AT + 3600000},
        )
        self.post("/api/lab/findings/import", {"findings": [lost], "source": "live"})
        tid = self.listed()[0]["tradeId"]
        status, got = self.post(
            "/api/lab/trades/update",
            {
                "id": tid,
                "changes": {
                    "outcome": {"choice": "improve", "why": "only with the 4H swing"}
                },
            },
        )
        self.assertEqual(status, 200)
        self.assertEqual(
            (got["trade"]["outcome"]["choice"], got["trade"]["outcome"]["why"]),
            ("improve", "only with the 4H swing"),
        )
        status, got = self.post(
            "/api/lab/trades/update",
            {"id": tid, "changes": {"outcome": {"choice": "maybe"}}},
        )
        self.assertEqual(status, 400)


if __name__ == "__main__":
    unittest.main()
