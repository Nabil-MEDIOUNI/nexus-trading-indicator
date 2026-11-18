"""What the server does when a file cannot be read, a script fails or a body is not what it says. A file another program
holds is never saved over (the forward record, the settings), the page gets plain words and a code (never a traceback or a
path), and only real images are kept. Run with: npm run test:server"""

import json
import os
import unittest
from unittest import mock

import test_server as base  # the shared server setup first, never the real cockpit/data

import backtest_store
import reviews_files
import server

HttpError = server.HttpError


class TheStoreNeverSavesOverWhatItCouldNotRead(unittest.TestCase):
    def setUp(self):
        os.makedirs(server.shared.REVIEWS_DIR, exist_ok=True)
        self.path = os.path.join(server.shared.REVIEWS_DIR, "backtest-trades.json")
        rows = [
            {"id": f"live|BTC|a|{i}|1", "source": "live", "orderAt": i, "coin": "BTC"}
            for i in range(50)
        ]
        with open(self.path, "w", encoding="utf-8") as f:
            json.dump(rows, f)
        backtest_store._backtest_trades_cache.clear()
        backtest_store._backtest_trades_bad.clear()

    def tearDown(self):
        backtest_store._backtest_trades_bad.clear()
        backtest_store._backtest_trades_cache.clear()
        if os.path.exists(self.path):
            os.remove(self.path)

    def test_an_unreadable_backtest_trades_file_answers_empty_and_refuses_the_write_until_it_reads_again(
        self,
    ):
        real = reviews_files._read_json
        with mock.patch.object(
            reviews_files,
            "_read_json",
            lambda p, d: None if p == self.path else real(p, d),
        ):
            self.assertEqual(
                backtest_store.backtest_trades(server.shared.REVIEWS_DIR), []
            )
            with self.assertRaises(reviews_files.StoreUnavailable):
                backtest_store._write_backtest_trades(
                    server.shared.REVIEWS_DIR, [{"id": "only-the-run"}]
                )
        with open(self.path, encoding="utf-8") as f:
            self.assertEqual(len(json.load(f)), 50, "the forward record is whole")
        self.assertEqual(
            len(backtest_store.backtest_trades(server.shared.REVIEWS_DIR)), 50
        )  # read again: writes are allowed again
        backtest_store._write_backtest_trades(
            server.shared.REVIEWS_DIR,
            backtest_store.backtest_trades(server.shared.REVIEWS_DIR),
        )

    def test_unreadable_settings_are_never_replaced_by_the_defaults(self):
        os.makedirs(os.path.dirname(server.settings_store.SETTINGS_FILE), exist_ok=True)
        with open(server.settings_store.SETTINGS_FILE, "w", encoding="utf-8") as f:
            f.write('{"paused": true, "retired": ["A: x"], ')  # half written
        try:
            with self.assertRaises(reviews_files.StoreUnavailable):
                server.settings_store.set_settings({"sounds": False})
            with open(server.settings_store.SETTINGS_FILE, encoding="utf-8") as f:
                self.assertIn('"paused": true', f.read())
        finally:
            os.remove(server.settings_store.SETTINGS_FILE)


class PlainErrors(base.ServerCase):
    def test_a_store_refusal_outside_the_store_is_a_503_in_words_with_its_code(self):
        with mock.patch.object(
            server.settings_store,
            "set_settings",
            side_effect=reviews_files.StoreUnavailable(
                "settings.json could not be read just now, so nothing was changed. Try again in a moment."
            ),
        ):
            code, body = self.api.call("POST", "/api/settings", {"sounds": False})
        self.assertEqual(code, 503)
        self.assertEqual(body["code"], "store_unavailable")
        self.assertNotIn(":\\", body["error"])


class OnlyRealImages(unittest.TestCase):
    def test_a_screenshot_is_kept_only_when_its_bytes_are_a_png_or_a_jpeg(self):
        import base64

        h = server.AppHandler.__new__(server.AppHandler)
        png = (
            "data:image/png;base64,"
            + base64.b64encode(b"\x89PNG\r\n\x1a\nrest").decode()
        )
        jpg = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xffrest").decode()
        html = (
            "data:image/png;base64,"
            + base64.b64encode(b"<script>alert(1)</script>").decode()
        )
        self.assertEqual(
            h._save_screenshot("t1", "entry", png), "screenshots/t1-entry.png"
        )
        self.assertEqual(
            h._save_screenshot("t1", "exit", jpg), "screenshots/t1-exit.jpg"
        )
        with self.assertRaises(HttpError):
            h._save_screenshot("t1", "entry", html)
        for name in ("t1-entry.png", "t1-exit.jpg"):
            os.remove(os.path.join(server.shared.SCREENSHOT_DIR, name))


if __name__ == "__main__":
    unittest.main()
