"""The desk's one status (block H, server/status_api.py, GET /api/status): every headline from the facts the server
knows, the rows, the guard, the short forms for the icon, the line to Kraken, the power and the last break.
Run with: npm run test:server"""

import json
import os
import socket
import unittest
import unittest.mock
import urllib.error
import urllib.request

import test_server as base  # noqa: F401  (first: the temporary data folder)

import clock
import desk_breaks
import desk_status
import history_keeper
import kraken_history
import line_state
import market_candles
import power
import settings_store
import shared
import status_api

from test_history_state import COINS, FRI, MIN, NOW, T1405, answer_of, ends, job  # noqa: E402


class Headlines(base.ServerCase):
    """Block H: the one headline from what the server knows, each in its words, each short form fit for the icon."""

    def setUp(self):
        super().setUp()
        self.saved = (
            market_candles.history_status,
            shared.DETECTOR,
            os.environ.get("NEXUS_STATUS_FACTS"),
            status_api.shutil.disk_usage,
        )
        self.hist = answer_of()
        market_candles.history_status = lambda now_ms=None: self.hist
        shared.DETECTOR = None
        line_state.reset()
        desk_breaks.reset()
        settings_store.set_settings(
            {"paused": False}
        )  # resumed once: no "not started yet"

    def tearDown(self):
        market_candles.history_status, shared.DETECTOR = self.saved[0], self.saved[1]
        if self.saved[2] is None:
            os.environ.pop("NEXUS_STATUS_FACTS", None)
        else:
            os.environ["NEXUS_STATUS_FACTS"] = self.saved[2]
        status_api.shutil.disk_usage = self.saved[3]
        line_state.reset()
        desk_breaks.reset()
        super().tearDown()

    def said(self):
        got = status_api.build(NOW)
        self.assertLessEqual(len(got["short"]), desk_status.SHORT_MAX, got["short"])
        self.assertLessEqual(len("Nexus Cockpit: " + got["short"]), 63)
        self.assertEqual(got["word"], desk_status.WORD[got["level"]])
        self.assertEqual(got["shape"], desk_status.SHAPE[got["level"]])
        return got

    def detector(self, **kw):
        class Det:
            cycle = 300.0
            last_ok = T1405
            last_error = None
            last_error_at = None

            def due(self, now):
                return now - now % 300 + 340

        d = Det()
        for k, v in kw.items():
            setattr(d, k, v)
        shared.DETECTOR = d
        return d

    def test_current(self):
        self.detector()
        got = self.said()
        self.assertEqual(
            (got["level"], got["headline"]),
            ("current", f"Current. {len(COINS)} markets. Last check 14:05."),
        )

    def test_loading_and_absent(self):
        self.hist = answer_of(job=job(), jobRunning=True)
        self.assertEqual(
            self.said()["headline"],
            "Loading the history for the first time: the last weeks, 31 of 73 markets.",
        )
        self.hist = answer_of(ends=ends(None))
        got = self.said()
        self.assertEqual(
            (got["level"], got["headline"]),
            (
                "working",
                f"Loading the history for the first time: 0 of {len(COINS)} markets.",
            ),
        )
        rows = {r["key"]: r["text"] for r in got["rows"]}
        self.assertEqual(
            rows["detector"],
            "Nothing runs yet: the detector starts when the history is here.",
        )

    def test_absent_and_nothing_starts_it_is_stopped(self):
        self.hist = answer_of(ends=ends(None), autoStart=False)
        got = self.said()
        self.assertEqual(got["level"], "stopped")
        self.assertEqual(
            got["headline"],
            "Stopped: the history is not on this computer. Start the first load with npm run first-load.",
        )

    def test_catching_up(self):
        self.detector()
        self.hist = answer_of(ends=ends(NOW - MIN, **{c: FRI for c in COINS[:12]}))
        got = self.said()
        self.assertEqual(
            got["headline"],
            f"Catching up after a break: 12 of {len(COINS)} markets are behind.",
        )
        self.assertEqual(got["since"], FRI)

    def test_no_internet_and_kraken_silent_from_the_keeper(self):
        self.detector()
        e = urllib.error.URLError(socket.gaierror(11001, "getaddrinfo failed"))
        line_state.failed(e, now_ms=T1405)
        got = self.said()
        self.assertEqual(
            got["headline"], "This laptop has no internet since 14:05. Nothing is lost."
        )
        line_state.ok(now_ms=T1405)
        line_state.failed(TimeoutError("timed out"), now_ms=FRI)
        self.assertEqual(
            self.said()["headline"],
            "Kraken does not answer since Fri 18:02. Nothing is lost.",
        )

    def test_kraken_in_maintenance_from_the_keepers_own_word(self):
        import history_keeper

        self.detector()
        saved = history_keeper.facts
        try:
            history_keeper.facts = lambda: {
                "line": "kraken",
                "lineSince": FRI,
                "kraken": {"status": "maintenance", "error": "EService:Unavailable"},
            }
            got = self.said()
            line = [r for r in status_api.build(NOW)["rows"] if r["key"] == "line"][0]
            self.assertEqual(
                got["headline"],
                "Kraken is in maintenance since Fri 18:02. Nothing is lost.",
            )
            self.assertEqual(got["short"], "Kraken is in maintenance since Fri 18:02")
            self.assertEqual(line["text"], "Kraken is in maintenance since Fri 18:02.")
            history_keeper.facts = lambda: {
                "line": "kraken",
                "lineSince": FRI,
                "kraken": {"status": None, "error": "timed out"},
            }
            self.assertEqual(
                self.said()["headline"],
                "Kraken does not answer since Fri 18:02. Nothing is lost.",
            )
            history_keeper.facts = lambda: {
                "line": "ok",
                "lineSince": None,
                "kraken": {},
            }
            self.assertNotIn("Kraken", self.said()["headline"])
        finally:
            history_keeper.facts = saved

    def test_the_map_building_during_the_first_load(self):
        self.detector()
        self.hist = answer_of(job=job(step="map", done=40), jobRunning=True)
        got = self.said()
        self.assertEqual(
            got["headline"],
            "The history is current. The market map is building: 40 of 73 markets.",
        )
        rows = {r["key"]: r["text"] for r in got["rows"]}
        levels = {r["key"]: r["level"] for r in got["rows"]}
        # 2026-12-09: the candles are in, said once: the history current, the map's row with its count (never three rows
        # of "the map, 40 of 73")
        self.assertEqual(
            rows["history"],
            "Current: every market is in and checked against Kraken's own candles. The map is building.",
        )
        self.assertEqual(levels["history"], "current")
        self.assertEqual(rows["map"], "Building: 40 of 73 markets, BTC in work.")

    def test_a_failed_check_says_when_the_next_one_is(self):
        self.detector(last_error="node failed", last_error_at=T1405 + 30000)
        got = self.said()
        self.assertEqual(
            got["headline"], "The last check failed at 14:05. The next one is at 14:10."
        )

    def test_paused_by_you_and_not_started_yet(self):
        self.detector()
        with unittest.mock.patch.object(clock, "now_ms", lambda: FRI):
            settings_store.set_settings({"paused": True})
        got = self.said()
        self.assertEqual(
            got["headline"],
            "Paused by you since Fri 18:02. The candles stay current. No alert is sent.",
        )
        os.remove(settings_store.SETTINGS_FILE)  # a fresh desk: paused, never resumed
        self.assertEqual(
            self.said()["headline"], "Not started yet. Read the settings, then resume."
        )

    def test_stopped_with_its_reason(self):
        self.hist = answer_of(
            job=job(state="stopped", reason="the disk is nearly full")
        )
        got = self.said()
        self.assertEqual(
            (got["level"], got["headline"]),
            ("stopped", "Stopped: the disk is nearly full."),
        )
        self.hist = answer_of()
        status_api.shutil.disk_usage = lambda p: type("U", (), {"free": 10})()
        self.assertEqual(self.said()["headline"], "Stopped: the disk is full.")
        # a reason of two sentences: the icon shows the first, whole
        status_api.shutil.disk_usage = self.saved[3]
        self.hist = answer_of(job=job(), jobRunning=False, autoStart=False)
        self.assertEqual(self.said()["short"], "Stopped: the first load ended early")

    def test_node_not_found_stops_the_desk_with_its_fix(self):
        saved = status_api.node_path.look
        status_api.node_path.look = lambda: None
        try:
            got = self.said()
            tools = [r for r in status_api.build(NOW)["rows"] if r["key"] == "tools"][0]
        finally:
            status_api.node_path.look = saved
        self.assertEqual(got["level"], "stopped")
        self.assertTrue(
            got["short"].startswith("Stopped: node is not found"), got["short"]
        )
        self.assertLessEqual(len(got["short"]), 48)
        self.assertEqual(tools["level"], "stopped")
        self.assertIn("Install Node 22.13 or newer", tools["text"])

    def test_the_test_world_facts_file(self):
        self.detector()
        p = os.path.join(base.TMP, "facts.json")
        with open(p, "w", encoding="utf-8") as f:
            json.dump({"line": "offline", "lineSince": T1405}, f)
        os.environ["NEXUS_STATUS_FACTS"] = p
        self.assertEqual(
            self.said()["headline"],
            "This laptop has no internet since 14:05. Nothing is lost.",
        )

    def test_the_rows_in_their_order_and_the_topic_never_shown(self):
        self.detector()
        os.environ["NEXUS_NTFY_TOPIC"] = "secret-topic-123"
        try:
            got = status_api.build(NOW)
        finally:
            os.environ.pop("NEXUS_NTFY_TOPIC", None)
        keys = [r["key"] for r in got["rows"]]
        self.assertEqual(
            keys,
            [
                "server",
                "power",
                "line",
                "history",
                "map",
                "detector",
                "alerts",
                "backup",
                "tools",
                "break",
            ],
        )
        self.assertNotIn("secret-topic-123", json.dumps(got))
        for r in got["rows"]:
            self.assertIn(r["level"], desk_status.LEVELS)
            self.assertTrue(r["text"].endswith("."), r)

    def test_each_long_job_has_its_row(self):
        os.makedirs(os.environ["NEXUS_JOBS_DIR"], exist_ok=True)
        desk_status.write_job(job(eta=NOW + 30 * MIN))
        try:
            got = status_api.build(NOW)
        finally:
            os.remove(os.path.join(os.environ["NEXUS_JOBS_DIR"], "first-load.json"))
        row = [r for r in got["rows"] if r["key"] == "job:first-load"][0]
        self.assertEqual(
            row["text"],
            "The first load runs: the last weeks, 31 of 73 markets, BTC in work, about 30 minutes left, until 21:40.",
        )
        self.assertEqual(got["rows"][-1]["key"], "break")

    def test_the_power_row(self):
        os.environ["NEXUS_POWER"] = "battery:40"
        try:
            row = [r for r in status_api.build(NOW)["rows"] if r["key"] == "power"][0]
        finally:
            os.environ.pop("NEXUS_POWER")
        self.assertEqual(
            row["text"],
            "On battery at 40 percent. With the lid closed on battery, Windows stops the desk.",
        )


class TheRoutes(base.ServerCase):
    def get(self, path, **headers):
        req = urllib.request.Request(self.api.base + path, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.status, json.loads(r.read())
        except urllib.error.HTTPError as e:
            with e:
                return e.code, json.loads(e.read())

    def test_status_answers_with_its_contract(self):
        code, got = self.get("/api/status")
        self.assertEqual(code, 200)
        for k in (
            "level",
            "word",
            "shape",
            "headline",
            "short",
            "at",
            "since",
            "rows",
            "jobs",
            "lastBreak",
            "history",
        ):
            self.assertIn(k, got)

    def test_the_log_answers_its_last_lines(self):
        code, got = self.get("/api/status/log")
        self.assertEqual(code, 200)
        self.assertIsInstance(got["lines"], list)

    def test_another_site_is_refused_on_each_new_route(self):
        for path in ("/api/status", "/api/status/log"):
            for headers in (
                {"Host": "evil.example"},
                {"Origin": "https://evil.example"},
                {"Origin": "http://localhost:1"},  # another port is another site
                {"Sec-Fetch-Site": "cross-site"},
            ):
                code, got = self.get(path, **headers)
                self.assertEqual(code, 403, (path, headers))
            code, _ = self.get(path, **{"Sec-Fetch-Site": "same-origin"})
            self.assertEqual(code, 200)


class TheLine(unittest.TestCase):
    def tearDown(self):
        line_state.reset()

    def test_each_failure_read_from_its_exception(self):
        self.assertEqual(
            line_state.classify(urllib.error.URLError(socket.gaierror(11001, "x"))),
            "offline",
        )
        self.assertEqual(
            line_state.classify(urllib.error.URLError(OSError(10051, "unreachable"))),
            "offline",
        )
        self.assertEqual(
            line_state.classify(urllib.error.URLError(ConnectionRefusedError())),
            "kraken",
        )
        self.assertEqual(line_state.classify(TimeoutError()), "kraken")
        self.assertEqual(
            line_state.classify(RuntimeError("EService:Unavailable")), "kraken"
        )
        self.assertIsNone(
            line_state.classify(
                kraken_history.RateLimited("EGeneral:Too many requests")
            )
        )
        self.assertIsNone(line_state.classify(RuntimeError("database is locked")))

    def test_the_keeper_tells_the_line(self):
        k = history_keeper.Keeper(
            history=type("H", (), {"audit": None})(), coins=["BTC"], log=lambda m: None
        )
        k.failed("BTC", urllib.error.URLError(socket.gaierror(11001, "x")))
        self.assertEqual(line_state.read()["line"], "offline")

    def test_since_is_the_first_failure(self):
        line_state.failed(TimeoutError(), now_ms=FRI)
        line_state.failed(TimeoutError(), now_ms=NOW)
        self.assertEqual(line_state.read()["since"], FRI)


class ThePower(unittest.TestCase):
    def test_faked_and_read(self):
        os.environ["NEXUS_POWER"] = "ac"
        try:
            self.assertEqual(power.power_source(), {"source": "ac", "percent": None})
        finally:
            os.environ.pop("NEXUS_POWER")
        got = (
            power.power_source()
        )  # this computer's own: Windows reads it, elsewhere unknown
        self.assertIn(got["source"], ("ac", "battery", "unknown"))


class TheLastBreak(base.ServerCase):
    def setUp(self):
        super().setUp()
        desk_breaks.reset()

    def tearDown(self):
        desk_breaks.reset()
        super().tearDown()

    def test_no_break_says_the_day_and_time_the_desk_began(self):
        # 2026-12-09, the trader: real dates and times, never "since this desk began" alone
        try:
            os.remove(desk_breaks.path())
        except OSError:
            pass
        desk_breaks.start(now_ms=FRI)  # the first start: Fri 18:02
        self.assertEqual(desk_breaks.since(), FRI)
        self.assertEqual(
            status_api.no_break(desk_breaks.since(), NOW),
            "No break since this desk began, Fri 18:02.",
        )
        desk_breaks.reset()
        desk_breaks.start(now_ms=NOW)  # a later start keeps the first
        self.assertEqual(desk_breaks.since(), FRI)
        # a file of before has no such field, and nothing tells its first start (its own dates are its last write, 19:25
        # on a desk that began at 18:07): no date is made up
        with open(desk_breaks.path(), "w", encoding="utf-8") as f:
            json.dump({"aliveAt": NOW}, f)
        desk_breaks.reset()
        desk_breaks.start(now_ms=NOW)
        self.assertIsNone(desk_breaks.since())
        self.assertEqual(
            status_api.no_break(desk_breaks.since(), NOW), "No break recorded."
        )

    def test_a_start_after_the_last_alive_minute_is_a_break(self):
        with open(desk_breaks.path(), "w", encoding="utf-8") as f:
            json.dump({"aliveAt": FRI}, f)
        desk_breaks.start(now_ms=NOW)
        b = desk_breaks.describe(desk_breaks.last(), NOW, 61, 73)
        self.assertEqual(
            b["strip"],
            "You were away 2 days and 3 hours, from Fri 18:02 to 21:10. 61 of 73 markets are current. "
            "Alerts are back for those. Nothing is sent late.",
        )
        self.assertIsNone(b["notRead"])
        # every market current: the strip closes, one line stays in the panel
        desk_breaks.tick(now_ms=NOW + MIN, current=True)
        b = desk_breaks.describe(desk_breaks.last(), NOW + MIN, 73, 73)
        self.assertIsNone(b["strip"])
        self.assertEqual(
            b["text"],
            "Away 2 days and 3 hours, from Fri 18:02 to 21:10. Current again at 21:11.",
        )
        # a restart still knows it
        desk_breaks.reset()
        self.assertEqual(desk_breaks.last()["currentAt"], NOW + MIN)

    def test_a_restart_is_not_a_break_and_a_short_break_has_no_strip(self):
        with open(desk_breaks.path(), "w", encoding="utf-8") as f:
            json.dump({"aliveAt": NOW - 30000}, f)
        desk_breaks.start(now_ms=NOW)
        self.assertIsNone(desk_breaks.last())
        desk_breaks.tick(now_ms=NOW + 5 * MIN)  # the computer slept 5 minutes
        b = desk_breaks.describe(desk_breaks.last(), NOW + 5 * MIN, 73, 73)
        self.assertEqual(b["away"], "5 minutes")
        self.assertIsNone(b["strip"])

    def test_what_was_not_read_back(self):
        frm = NOW - 20 * 86400000
        b = desk_breaks.describe(
            {"from": frm, "to": NOW, "paused": False, "currentAt": None}, NOW, 0, 73
        )
        self.assertEqual(
            b["notRead"], "The detector did not read 23 Nov 21:10 to 29 Nov 21:10."
        )
        b = desk_breaks.describe(
            {"from": frm, "to": NOW, "paused": True, "currentAt": None}, NOW, 0, 73
        )
        self.assertIsNone(b["notRead"])
        self.assertIn("paused", b["readBack"])

    def test_the_status_carries_it(self):
        with open(desk_breaks.path(), "w", encoding="utf-8") as f:
            json.dump(
                {
                    "lastBreak": {
                        "from": FRI,
                        "to": NOW,
                        "paused": False,
                        "currentAt": None,
                    }
                },
                f,
            )
        got = status_api.build(
            NOW
        )  # a test server has no history: it counts as current, the break closes
        self.assertEqual(
            got["rows"][-1]["text"],
            "Away 2 days and 3 hours, from Fri 18:02 to 21:10. Current again at 21:10.",
        )


class TheSettings(base.ServerCase):
    def test_since_when_paused_and_whether_ever_resumed(self):
        got = settings_store.load_settings()
        self.assertEqual(
            (got["paused"], got["everResumed"], got["pausedSince"]), (True, False, None)
        )
        settings_store.set_settings({"paused": True})  # the same: nothing moves
        self.assertIsNone(settings_store.load_settings()["pausedSince"])
        settings_store.set_settings({"paused": False})
        self.assertTrue(settings_store.load_settings()["everResumed"])
        with unittest.mock.patch.object(clock, "now_ms", lambda: FRI):
            settings_store.set_settings({"paused": True})
        got = settings_store.load_settings()
        self.assertEqual((got["pausedSince"], got["everResumed"]), (FRI, True))


if __name__ == "__main__":
    unittest.main()
