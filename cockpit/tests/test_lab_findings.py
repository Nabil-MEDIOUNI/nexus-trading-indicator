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


if __name__ == "__main__":
    unittest.main()
