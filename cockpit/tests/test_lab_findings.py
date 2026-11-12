"""The Found list (D134; the trader, 2026-10-16: "a new list of automated findings ... only draw the position and don't run or
talk into the conversation of that trade ... once I see the trades and if I see one is valid I will click the go"). A finding
is a position the finder proposes; it stays out of the trader's trades until taken, then it is a trade of their own waiting
for Go; set aside, it keeps the trader's reason; no outcome is ever kept.
Run with: npm run test:server"""

import pathlib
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
        os.environ["NEXUS_AUTO_TAKE"] = (
            "1"  # D165: the optional auto take, off by default
        )
        os.makedirs(server.LAB_DIR, exist_ok=True)
        for f in os.listdir(server.LAB_DIR):
            if f.endswith((".json", ".jsonl")):
                os.remove(os.path.join(server.LAB_DIR, f))

    def post(self, path, body):
        return self.api.call("POST", path, body)

    def listed(self):
        return self.api.call("GET", "/api/lab/findings")[1]["findings"]

    def test_a_trade_keeps_the_indicators_it_used_and_only_known_ones(self):
        used = dict(
            ONE, id="idea-01|K2|unseen|SOL|1", uses=["sessions", "breaks", "made up"]
        )
        plain = dict(ONE, id="idea-01|K2|unseen|SOL|2")
        self.post(
            "/api/lab/findings/import", {"findings": [used, plain], "source": "autopsy"}
        )
        by = {f["id"]: f for f in self.listed()}
        self.assertEqual(by["idea-01|K2|unseen|SOL|1"]["uses"], ["sessions", "breaks"])
        self.assertIsNone(by["idea-01|K2|unseen|SOL|2"]["uses"])

    def test_a_trade_keeps_its_style_and_one_without_is_a_session_trade(self):
        fast = dict(ONE, id="idea-02|S|unseen|SOL|1", style="sprint")
        plain = dict(ONE, id="idea-01|K2|unseen|SOL|2")
        odd = dict(ONE, id="idea-01|K2|unseen|SOL|3", style="made up")
        self.post(
            "/api/lab/findings/import",
            {"findings": [fast, plain, odd], "source": "autopsy"},
        )
        by = {f["id"]: f["style"] for f in self.listed()}
        self.assertEqual(by["idea-02|S|unseen|SOL|1"], "sprint")
        self.assertEqual(by["idea-01|K2|unseen|SOL|2"], "session")
        self.assertEqual(by["idea-01|K2|unseen|SOL|3"], "session")
        code, got = self.api.call("GET", "/api/styles")
        self.assertEqual(code, 200)
        self.assertEqual(list(got["styles"]), ["sprint", "session", "swing"])

    def test_statistics_and_accounts_get_each_trades_style(self):
        # docs/styles/design.md, step 3: the pages filter by style, so every trade they read names its style
        fast = dict(
            ONE,
            id="live|SOL|autopsy|L1|1|-1",
            style="sprint",
            live={"state": "closed", "since": AT},
            result={"exit": "target", "R": 1.5, "at": AT + 3600000},
        )
        plain = dict(
            ONE,
            id="live|SOL|autopsy|L1|2|-1",
            orderAt=AT + 86400000,
            touchAt=AT + 86400000 - 600000,
            live={"state": "closed", "since": AT + 86400000},
            result={"exit": "stop", "R": -1.0, "at": AT + 90000000},
        )
        self.post(
            "/api/lab/findings/import", {"findings": [fast, plain], "source": "live"}
        )
        server.set_settings({"account": {"startAt": AT - 86400000}})
        server._MEMO.clear()
        got = self.api.call("GET", "/api/reports/trades")[1]["trades"]
        self.assertEqual(
            {t["id"]: t["style"] for t in got if t["source"] == "forward"},
            {fast["id"]: "sprint", plain["id"]: "session"},
        )
        taken = [
            t
            for a in self.api.call("GET", "/api/accounts")[1]["accounts"]
            for t in a["trades"]
        ]
        self.assertTrue(taken)
        want = {fast["id"]: "sprint", plain["id"]: "session"}
        for t in taken:
            self.assertEqual(t["style"], want[t["id"]])
        fams = self.api.call("GET", "/api/edge/families")[1]["families"]
        self.assertTrue(fams)
        self.assertTrue(all(x["style"] in ("sprint", "session") for x in fams))

    def test_a_setups_file_with_no_setup_archives_every_forward_trade_a_missing_file_none(
        self,
    ):
        # D183: the setups built on broken levels were archived and the detector runs an empty list until a family passes: every
        # forward trade of the old setups leaves Forward, Live and Statistics; a missing file keeps them (nothing is known)
        import json

        old = dict(
            ONE,
            id="live|SOL|autopsy|L9|3|-1",
            setup="Old setup, 5m entry",
            live={"state": "closed", "since": AT},
            result={"exit": "stop", "R": -1.0, "at": AT + 3600000},
        )
        self.post("/api/lab/findings/import", {"findings": [old], "source": "live"})
        self.assertIn(old["id"], [f["id"] for f in self.listed()])  # no file: kept
        with open(os.environ["NEXUS_AUTOPSY_SETUPS"], "w", encoding="utf-8") as f:
            json.dump({"setups": []}, f)
        try:
            self.assertNotIn(
                old["id"], [f["id"] for f in self.listed()]
            )  # an empty list: every setup left
            everything = self.api.call("GET", "/api/lab/findings?archived=1")[1][
                "findings"
            ]
            self.assertTrue({f["id"]: f for f in everything}[old["id"]].get("archived"))
        finally:
            os.remove(os.environ["NEXUS_AUTOPSY_SETUPS"])
        self.assertIn(
            old["id"], [f["id"] for f in self.listed()]
        )  # the file gone again: kept again

    def test_a_forward_trade_of_a_setup_the_detector_no_longer_runs_is_archived(self):
        # D164, the trader: "once we correct a setup ... the forward and backtesting have to be fresh ... get rid of them from
        # the forward tests as well": out of the lists and the records, kept when asked, no new review
        import json

        with open(os.environ["NEXUS_AUTOPSY_SETUPS"], "w", encoding="utf-8") as f:
            json.dump(
                {"setups": [{"key": "L1", "name": "London Asia Sweep, 5m CHoCH 0.5"}]},
                f,
            )
        try:
            kept = dict(
                ONE,
                id="live|SOL|autopsy|L1|1|-1",
                live={"state": "closed", "since": AT},
                result={"exit": "stop", "R": -1.0, "at": AT + 3600000},
            )
            gone = dict(
                ONE,
                id="live|SOL|autopsy|L9|2|-1",
                setup="Old setup, 5m entry",
                live={"state": "closed", "since": AT},
                result={"exit": "stop", "R": -1.0, "at": AT + 3600000},
            )
            self.post(
                "/api/lab/findings/import", {"findings": [kept, gone], "source": "live"}
            )
            ids = [f["id"] for f in self.listed()]
            self.assertIn(kept["id"], ids)
            self.assertNotIn(gone["id"], ids)
            everything = self.api.call("GET", "/api/lab/findings?archived=1")[1][
                "findings"
            ]
            by = {f["id"]: f for f in everything}
            self.assertTrue(by[gone["id"]].get("archived"))
            self.assertFalse(by[kept["id"]].get("archived"))
            fams = self.api.call("GET", "/api/edge/families")[1]["families"]
            self.assertEqual(
                [f["family"] for f in fams if f["forward"]["n"]], ["London Asia Sweep"]
            )
            self.assertEqual(
                len(server.pending_reviews()), 1
            )  # the archived loss gets no review
        finally:
            os.remove(os.environ["NEXUS_AUTOPSY_SETUPS"])

    def test_by_default_no_loss_goes_to_review_by_itself(self):
        # D165, the trader: "losing trades going directly to review, that should be removed, I will choose what I review"
        os.environ.pop("NEXUS_AUTO_TAKE", None)
        lost = dict(
            ONE,
            id="live|SOL|autopsy|L1|1|-1",
            live={"state": "closed", "since": AT},
            result={"exit": "stop", "R": -1.0, "at": AT + 3600000},
        )
        status, got = self.post(
            "/api/lab/findings/import", {"findings": [lost], "source": "live"}
        )
        self.assertEqual((status, got["toReview"]), (200, 0))
        self.assertEqual(self.api.call("GET", "/api/lab/trades")[1]["trades"], [])
        self.assertEqual(self.listed()[0]["status"], "new")

    def test_a_read_that_fails_is_never_cached(self):
        # D162, 2026-10-19: a read that hit the file as it was replaced cached an empty list until the next write; every list
        # on the page stood empty for minutes
        import time

        import lab_store as LS

        self.post("/api/lab/findings/import", {"findings": [ONE]})
        self.assertEqual(len(LS.findings(server.LAB_DIR)), 1)
        path = LS._findings_path(server.LAB_DIR)  # noqa: SLF001
        good = pathlib.Path(path).read_text(encoding="utf-8")
        time.sleep(0.02)
        with open(path, "w", encoding="utf-8") as f:
            f.write(good[: len(good) // 2])  # half written, as a reader may see it
        self.assertEqual(LS.findings(server.LAB_DIR), [])
        time.sleep(0.02)
        with open(path, "w", encoding="utf-8") as f:
            f.write(good)
        self.assertEqual(
            len(LS.findings(server.LAB_DIR)), 1
        )  # read again, not the cached empty list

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
            ("mine", ONE["setup"].split(", ")[0], "SOL", AT, ONE["entry"], False),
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
        self.assertEqual(
            by[forming["id"]]["plan"], {"level": 121.27}
        )  # the level is kept, never a position (D167)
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
        # (London's rows, archived since D165 unless the London setup is switched on)
        os.environ["NEXUS_LONDON_SETUP"] = "1"
        self.addCleanup(os.environ.pop, "NEXUS_LONDON_SETUP", None)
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
        self.assertTrue(
            d.catch_up()
        )  # the first run is the catch up (a plain run never clears a gap)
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

    def test_a_setup_the_detector_says_ended_without_a_trade_is_imported_with_its_reason(
        self,
    ):
        # D169: from 22:46 on 2026-10-20 every check failed ("entry must be a number"): the import knew no expired state
        ended = dict(
            ONE,
            id="live|SOL|autopsy-forming|5|1|After London: London high or low break",
            setup="After London: London high or low break (forming)",
            entry=None,
            stop=None,
            target=None,
            live={
                "state": "expired",
                "since": AT,
                "expiredAt": AT + 900000,
                "why": "The 15m turn up closed at 13:15 Berlin, but the conditions of its 2 variants did not hold: no trade",
            },
        )
        status, got = self.post(
            "/api/lab/findings/import", {"findings": [ended], "source": "live"}
        )
        self.assertEqual(status, 200, got)
        f = next(x for x in self.listed() if x["id"] == ended["id"])
        self.assertEqual(f["live"]["state"], "expired")
        self.assertEqual(f["live"]["expiredAt"], AT + 900000)
        self.assertTrue(f["live"]["why"].startswith("The 15m turn up closed"))

    def test_a_day_or_a_week_closed_is_looked_back_over_until_every_coins_minutes_are_complete(
        self,
    ):
        # D169, the trader: "imagine if I opened the laptop by the end of the day ... closed for a whole week ... how do I make
        # the system recheck the full day trades": the keeper fills a week of minutes far slower than the two minutes the
        # detector waited, and the later checks look back two days only; the gap stays open until the minutes are complete
        import live_detect

        for days in (1, 7):
            calls, t = [], [3_000_000.0]
            ready = {"at": None}
            d = live_detect.Detector(
                server.COCKPIT_DIR,
                server.LAB_DIR,
                run=lambda since=None: (
                    calls.append(since) or {"findings": [], "errors": []}
                ),
                tick=0.01,
                clock=lambda: t[0],
                fresh=lambda: ready["at"] is not None and t[0] >= ready["at"],
                progress=lambda: int((t[0] - 600) * 1000),
            )
            d.once()  # the last run before the laptop closed
            before = d.last_ok
            t[0] += days * 86400  # closed
            d.woke_at = int(t[0] * 1000)
            ready["at"] = (
                t[0] + 3 * 600
            )  # the keeper needs half an hour for the missed minutes
            d._halt.set()  # no real waiting in the test: the first two minutes pass at once
            self.assertFalse(
                d.catch_up()
            )  # minutes incomplete: a look back, the gap stays open
            self.assertTrue(d.status()["catchingUp"])
            self.assertEqual(d.status()["gapFrom"], before)
            self.assertIsNotNone(d.status()["coveredUntil"])
            t[0] += 600
            self.assertFalse(
                d.catch_up()
            )  # still incomplete: the next look back reaches the gap's start again
            t[0] += 1200  # the minutes are all in
            self.assertTrue(d.catch_up())
            self.assertFalse(d.status()["catchingUp"])
            looks = [c for c in calls if c is not None]
            self.assertEqual(
                looks, [before, before, before], days
            )  # every look back over the whole gap, never only two days
            self.assertIsNone(d.status()["gapFrom"])

    def test_a_run_waits_until_every_coins_last_minute_of_the_5m_close_is_stored(self):
        # D182 (XRP short, 24 Oct 20:10 Berlin): the run on the clock read a 5m candle without its last minute and entered at the
        # minute before's close; the run waits for the keeper, 90 seconds at most
        import live_detect

        t, asked = [999_900.0 + 62], []
        stored = {"to": 999_900_000 - 60000}  # the keeper has reached 20:09 only

        def ready(at):
            asked.append(at)
            t[0] += 5  # the keeper works on while the run waits
            if t[0] > 999_900.0 + 80:
                stored["to"] = 999_900_000  # 20:09 stored
            return stored["to"] >= at

        d = live_detect.Detector(
            server.COCKPIT_DIR,
            server.LAB_DIR,
            run=lambda since=None: {"findings": [], "errors": []},
            tick=0.01,
            clock=lambda: t[0],
            ready=ready,
        )
        self.assertTrue(d.wait_ready(t[0]))
        self.assertEqual(set(asked), {999_900_000}, "the 5m close the run reads")
        self.assertGreater(len(asked), 2, "it waited for the minute")
        stuck = live_detect.Detector(
            server.COCKPIT_DIR,
            server.LAB_DIR,
            run=lambda since=None: {"findings": [], "errors": []},
            tick=0.01,
            clock=lambda: t[0],
            ready=lambda at: t.__setitem__(0, t[0] + 10) or False,
        )
        self.assertFalse(
            stuck.wait_ready(t[0]),
            "a keeper that never gets there holds the run 90 seconds, no more",
        )

    def test_server_history_ready_reads_every_coins_minutes(self):
        # D182: every coin's stored minutes reach the 5m close the run reads, a coin never imported holds nothing back
        class Local:
            def __init__(self, ends):
                self.ends = ends

            def covered_until(self, coin):
                return self.ends.get(coin)

        class Store:
            def __init__(self, ends):
                self.local = Local(ends)

        real = server.candles
        try:
            server.candles = lambda: Store({"BTC": 1000, "ETH": 1000})
            self.assertTrue(server.history_ready(1000))
            server.candles = lambda: Store({"BTC": 1000, "ETH": 940})
            self.assertFalse(server.history_ready(1000), "ETH's last minute is not in")
        finally:
            server.candles = real

    def test_a_restart_that_missed_nothing_is_not_catching_up_and_a_real_gap_is(self):
        # the trader, 2026-10-19: "the catching up is stuck forever unless I refresh": every server restart counted as a gap
        # (the last run was kept in memory only), so Live blocked one to three minutes even when no run was missed
        import live_detect

        t = [2_000_000.0]
        mk = lambda: live_detect.Detector(  # noqa: E731
            server.COCKPIT_DIR,
            server.LAB_DIR,
            run=lambda since=None: {"findings": [], "errors": []},
            tick=0.01,
            clock=lambda: t[0],
        )
        a = mk()
        a.once()  # a run, kept on disk
        t[0] += 120  # restarted two minutes later
        b = mk()
        self.assertFalse(b.status()["catchingUp"])
        self.assertFalse(b.needs_catch_up())
        t[0] += 8 * 3600  # off for eight hours
        c = mk()
        self.assertTrue(c.needs_catch_up())
        # a failure is said, not hidden
        bad = live_detect.Detector(
            server.COCKPIT_DIR,
            server.LAB_DIR,
            run=lambda since=None: (_ for _ in ()).throw(RuntimeError("node broke")),
            tick=0.01,
            clock=lambda: t[0],
        )
        self.assertFalse(bad.catch_up())
        self.assertIn("node broke", bad.status()["lastError"])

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
