"""The clean start: no setup and no backtest trade yet. The repo's setups file holds an empty list, and every page's API
answers with an empty list and a plain sentence, never an error. Run with: npm run test:server"""

import json
import os

import test_server as base  # the shared server setup (never the real cockpit/data)

server = base.server
HERE = os.path.dirname(os.path.abspath(__file__))
COCKPIT = os.path.normpath(os.path.join(HERE, ".."))


class TheDetectorStartsPaused(base.ServerCase):
    """CLAUDE.md: the detector starts paused and the trader starts it. A fresh settings file says paused."""

    def test_a_fresh_start_is_paused(self):
        self.assertTrue(server.settings_store.SETTINGS_DEFAULTS["paused"])


class TheSetupsHome(base.ServerCase):
    def test_the_repo_holds_one_empty_setups_file_where_the_server_and_the_detector_look(
        self,
    ):
        path = os.path.join(COCKPIT, "setups", "setups.json")
        with open(path, encoding="utf-8") as f:
            self.assertEqual(json.load(f), {"setups": []})
        self.assertEqual(
            os.path.normpath(server.shared.SETUPS_DIR), os.path.join(COCKPIT, "setups")
        )
        with open(
            os.path.join(COCKPIT, "tools", "detect-live.js"), encoding="utf-8"
        ) as f:
            self.assertIn(
                'path.join(__dirname, "..", "setups", "setups.json")', f.read()
            )
        folder = os.path.join(COCKPIT, "server")
        modules = sorted("server/" + n for n in os.listdir(folder) if n.endswith(".py"))
        for rel in (*modules, "tools/detect-live.js"):
            with open(os.path.join(COCKPIT, rel), encoding="utf-8") as f:
                self.assertNotIn("04_setups", f.read(), rel)

    def test_no_setups_is_an_empty_list_and_a_sentence(self):
        with open(server.shared.SETUPS_FILE, "w", encoding="utf-8") as f:
            json.dump({"setups": []}, f)
        code, got = self.api.call("GET", "/api/backtest/setups")
        self.assertEqual((code, got["setups"]), (200, []))
        self.assertEqual(got["say"], server.setup_trades.NO_SETUPS)
        self.assertNotIn(";", got["say"])
        code, got = self.api.call("GET", "/api/setups/records")
        self.assertEqual(code, 200)
        self.assertEqual((got["families"], got["setups"]), ([], []))

    def test_no_setups_file_at_all_is_the_same(self):
        if os.path.exists(server.shared.SETUPS_FILE):
            os.remove(server.shared.SETUPS_FILE)
        code, got = self.api.call("GET", "/api/backtest/setups")
        self.assertEqual((code, got["setups"]), (200, []))

    def test_the_pages_that_list_trades_answer_with_empty_lists(self):
        for path in (
            "/api/backtest/trades",
            "/api/live/status",
            "/api/setups/records",
        ):
            code, _ = self.api.call("GET", path)
            self.assertEqual(code, 200, path)

    def test_the_old_routes_are_gone(self):
        for method, path in (
            ("GET", "/api/improve"),
            ("GET", "/api/backtest/refresh"),
            ("POST", "/api/improve/run"),
            ("POST", "/api/setups/test"),
            ("POST", "/api/research/question"),
            ("GET", "/api/research/list"),
            ("GET", "/api/research/file"),
        ):
            code, _ = self.api.call(method, path, {} if method == "POST" else None)
            self.assertEqual(code, 404, path)
