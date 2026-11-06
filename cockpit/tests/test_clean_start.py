"""The clean start: no setup, no found trade, no research yet. The repo's setups file holds an empty list, and every page's API
answers with an empty list and a plain sentence, never an error. Run with: npm run test:server"""

import json
import os
import tempfile

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server
backtest_refresh = server.backtest_refresh
HERE = os.path.dirname(os.path.abspath(__file__))
COCKPIT = os.path.normpath(os.path.join(HERE, ".."))


class TheDetectorStartsPaused(base.ServerCase):
    """CLAUDE.md: the detector starts paused and the trader starts it. A fresh settings file says paused."""

    def test_a_fresh_start_is_paused(self):
        self.assertTrue(server.SETTINGS_DEFAULTS["paused"])


class TheSetupsHome(base.ServerCase):
    def test_the_repo_holds_one_empty_setups_file_where_the_server_and_the_detector_look(
        self,
    ):
        path = os.path.join(COCKPIT, "setups", "setups.json")
        with open(path, encoding="utf-8") as f:
            self.assertEqual(json.load(f), {"setups": []})
        self.assertEqual(
            os.path.normpath(server.SETUPS_DIR), os.path.join(COCKPIT, "setups")
        )
        with open(
            os.path.join(COCKPIT, "tools", "detect-live.js"), encoding="utf-8"
        ) as f:
            self.assertIn(
                'path.join(__dirname, "..", "setups", "setups.json")', f.read()
            )
        for rel in ("server/server.py", "tools/detect-live.js"):
            with open(os.path.join(COCKPIT, rel), encoding="utf-8") as f:
                self.assertNotIn("04_setups", f.read(), rel)

    def test_no_setups_is_an_empty_list_and_a_sentence(self):
        with open(server.SETUPS_FILE, "w", encoding="utf-8") as f:
            json.dump({"setups": []}, f)
        code, got = self.api.call("GET", "/api/backtest/setups")
        self.assertEqual((code, got["setups"]), (200, []))
        self.assertEqual(got["say"], backtest_refresh.NO_SETUPS)
        self.assertNotIn(";", got["say"])
        code, got = self.api.call("GET", "/api/edge/families")
        self.assertEqual(code, 200)
        self.assertEqual((got["families"], got["setups"]), ([], []))

    def test_no_setups_file_at_all_is_the_same(self):
        if os.path.exists(server.SETUPS_FILE):
            os.remove(server.SETUPS_FILE)
        code, got = self.api.call("GET", "/api/backtest/setups")
        self.assertEqual((code, got["setups"]), (200, []))

    def test_the_pages_that_list_trades_answer_with_empty_lists(self):
        for path in (
            "/api/lab/findings",
            "/api/live/status",
            "/api/improve",
            "/api/backtest/refresh",
            "/api/research/list",
        ):
            code, _ = self.api.call("GET", path)
            self.assertEqual(code, 200, path)

    def test_a_change_or_a_proposal_before_the_research_is_a_sentence(self):
        saved = (server.MAKE_VERSION, server.IMPORT_FOUND)
        d = tempfile.mkdtemp(prefix="nexus-clean-")
        server.MAKE_VERSION, server.IMPORT_FOUND = (
            os.path.join(d, "make_version.py"),
            os.path.join(d, "import_found.js"),
        )
        try:
            for path, body in (
                ("/api/setups/test", {"key": "F1", "change": "x"}),
                ("/api/setups/apply", {"key": "F1", "change": "x"}),
                ("/api/improve/proposal", {"key": "F1", "index": 0}),
            ):
                code, got = self.api.call("POST", path, body)
                self.assertEqual(code, 409, path)
                self.assertIn("No setup runs yet", json.dumps(got), path)
        finally:
            server.MAKE_VERSION, server.IMPORT_FOUND = saved

    def test_the_improve_jobs_refuse_in_a_sentence_while_no_setup_runs(self):
        was, backtest_refresh.LOCAL = (
            backtest_refresh.LOCAL,
            tempfile.mkdtemp(prefix="nexus-clean-"),
        )
        saved = server.REFRESHER
        empty = os.path.join(backtest_refresh.LOCAL, "setups.json")
        with open(empty, "w", encoding="utf-8") as f:
            json.dump({"setups": []}, f)
        try:
            server.REFRESHER = backtest_refresh.Refresher(
                COCKPIT,
                8999,
                fresh=lambda: True,
                log=lambda *a: None,
                setups_file=empty,
            )
            server.REFRESHER.history_path = os.path.join(
                backtest_refresh.LOCAL, "h.jsonl"
            )
            for job in ("backtest", "check", "losses"):
                code, got = self.api.call("POST", "/api/improve/run", {"job": job})
                self.assertEqual(code, 409, job)
                self.assertIn("No setup runs yet", json.dumps(got), job)
            code, got = self.api.call("POST", "/api/backtest/refresh", {})
            self.assertEqual(code, 409)
            self.assertFalse(server.REFRESHER.running)
            self.assertEqual(
                server.REFRESHER.missing("backtest"), backtest_refresh.NO_SETUPS
            )
            with open(empty, "w", encoding="utf-8") as f:
                json.dump({"setups": [{"key": "F1"}]}, f)
            self.assertIsNone(server.REFRESHER.missing("backtest"))
        finally:
            server.REFRESHER, backtest_refresh.LOCAL = saved, was
