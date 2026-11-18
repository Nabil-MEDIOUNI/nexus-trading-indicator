"""Tests for server.py: bad requests, the TradingView endpoints and hot reload.
Run with:  npm run test:server   (or python -m unittest discover -s cockpit/tests -p "test_*.py")
The server runs on a free port with a temporary data folder, so the trader's data is never touched."""

import atexit
import base64
import json
import os
import shutil
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

TMP = tempfile.mkdtemp(prefix="nexus-journal-test-")
# the temp folders are removed when the run ends (3,800 of them had piled up in the temp folder, about 3 GB)
atexit.register(shutil.rmtree, TMP, True)
os.environ["NEXUS_JOURNAL_DIR"] = TMP
os.environ.setdefault(
    "NEXUS_SETUPS_FILE", os.path.join(TMP, "setups.json")
)  # a test writes its own, or none
os.environ["NEXUS_HISTORY"] = (
    "0"  # and never the real Kraken history: a test reads only what it made itself
)
sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)
import server  # noqa: E402  (must load after the environment variable is set)

# If another test module imported server.py before this one, it kept the real cockpit/data: stop before any test writes there.
assert os.path.realpath(server.shared.JOURNAL_DIR) == os.path.realpath(TMP), (
    f"server.py points at {server.shared.JOURNAL_DIR}, not the test folder: import test_server before server"
)

PNG = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\nfake").decode()


class Api:
    def __init__(self, base):
        self.base = base

    def call(self, method, path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(
            self.base + path,
            data=data,
            method=method,
            headers={"Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=10) as res:
                raw = res.read()
                return res.status, (
                    json.loads(raw)
                    if res.headers.get("Content-Type", "").startswith(
                        "application/json"
                    )
                    else raw
                )
        except urllib.error.HTTPError as err:
            with (
                err
            ):  # the error answer's connection closed, no ResourceWarning in the run
                raw = err.read()
            try:
                return err.code, json.loads(raw)
            except ValueError:
                return err.code, raw


class ServerCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.AppHandler)
        cls.thread = threading.Thread(target=cls.httpd.serve_forever, daemon=True)
        cls.thread.start()
        cls.api = Api("http://127.0.0.1:%d" % cls.httpd.server_address[1])

    @classmethod
    def tearDownClass(cls):
        cls.httpd.shutdown()
        cls.httpd.server_close()  # its socket closed too (a ResourceWarning per test class before)

    def setUp(self):
        for name in os.listdir(TMP):
            path = os.path.join(TMP, name)
            if os.path.isfile(path):
                os.remove(path)
        os.environ.pop("NEXUS_TV_BRIDGE_MOCK", None)


class BadRequestTests(ServerCase):
    def test_bad_json_is_a_400_not_a_crash(self):
        req = urllib.request.Request(
            self.api.base + "/api/settings",
            data=b"{not json",
            method="POST",
            headers={"Content-Type": "application/json"},
        )
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            urllib.request.urlopen(req, timeout=10)
        self.assertEqual(ctx.exception.code, 400)
        ctx.exception.close()  # its connection closed (no ResourceWarning)


class TradingViewTests(ServerCase):
    GOOD = {
        "key": "ALGO|golden",
        "coin": "ALGO",
        "tf": "15m",
        "dir": 1,
        "entry": 0.09711,
        "stop": 0.09557,
        "target": 0.09942,
        "time": 1789806600000,
    }

    def test_draw_records_the_drawing_id(self):
        os.environ["NEXUS_TV_BRIDGE_MOCK"] = "1"
        status, body = self.api.call("POST", "/api/tradingview/position", self.GOOD)
        self.assertEqual(status, 200)
        self.assertTrue(body["ok"])
        self.assertAlmostEqual(body["risk_reward"], 1.5, places=1)
        status, body = self.api.call("GET", "/api/tradingview/drawings")
        self.assertIn("ALGO|golden", body["drawings"])

    def test_bad_requests_are_rejected_before_the_bridge_runs(self):
        os.environ["NEXUS_TV_BRIDGE_MOCK"] = "1"
        wrong_side = dict(self.GOOD, stop=0.1, target=0.05)
        for body in (
            {},
            dict(self.GOOD, coin="../x"),
            dict(self.GOOD, tf="2h"),
            wrong_side,
            dict(self.GOOD, entry="abc"),
        ):
            status, res = self.api.call("POST", "/api/tradingview/position", body)
            self.assertEqual(status, 400, body)
            self.assertFalse(res["ok"])

    def test_short_position_needs_the_stop_above(self):
        os.environ["NEXUS_TV_BRIDGE_MOCK"] = "1"
        short = dict(self.GOOD, dir=-1, entry=1.0, stop=1.1, target=0.85)
        self.assertEqual(
            self.api.call("POST", "/api/tradingview/position", short)[0], 200
        )

    def test_error_states_come_back_with_a_fix(self):
        for mode, code in (("notrunning", "not_running"), ("chart", "chart_error")):
            os.environ["NEXUS_TV_BRIDGE_MOCK"] = mode
            status, body = self.api.call("POST", "/api/tradingview/position", self.GOOD)
            self.assertEqual(status, 502)
            self.assertEqual(body["code"], code)
            self.assertTrue(body["fix"])
        self.assertEqual(
            self.api.call("GET", "/api/tradingview/drawings")[1], {"drawings": {}}
        )

    def test_remove_only_touches_drawings_this_app_made(self):
        os.environ["NEXUS_TV_BRIDGE_MOCK"] = "1"
        status, body = self.api.call(
            "POST", "/api/tradingview/remove", {"key": "not-ours"}
        )
        self.assertEqual(status, 404)
        self.assertEqual(body["code"], "not_ours")
        self.api.call("POST", "/api/tradingview/position", self.GOOD)
        status, body = self.api.call(
            "POST", "/api/tradingview/remove", {"key": "ALGO|golden"}
        )
        self.assertEqual((status, body["ok"]), (200, True))
        self.assertEqual(
            self.api.call("GET", "/api/tradingview/drawings")[1], {"drawings": {}}
        )

    def test_drawing_the_same_trade_twice_replaces_our_record(self):
        os.environ["NEXUS_TV_BRIDGE_MOCK"] = "1"
        self.api.call("POST", "/api/tradingview/position", self.GOOD)
        self.api.call("POST", "/api/tradingview/position", self.GOOD)
        self.assertEqual(
            len(self.api.call("GET", "/api/tradingview/drawings")[1]["drawings"]), 1
        )


class DevReloadTests(ServerCase):
    def setUp(self):
        super().setUp()
        self.watch = tempfile.mkdtemp(prefix="nexus-watch-")
        for name in ("main.js", "style.css"):
            with open(os.path.join(self.watch, name), "w") as f:
                f.write("x")
        self.old_dirs = server.static_files.WATCH_DIRS
        server.static_files.WATCH_DIRS = [self.watch]

    def tearDown(self):
        server.static_files.WATCH_DIRS = self.old_dirs
        os.environ.pop("NEXUS_DEV_RELOAD", None)
        shutil.rmtree(self.watch, ignore_errors=True)

    def touch(self, name):
        path = os.path.join(self.watch, name)
        with open(path, "a") as f:
            f.write("y")
        stamp = (
            time.time() + 5
        )  # a clearly newer time, so a fast filesystem clock cannot hide the change
        os.utime(path, (stamp, stamp))

    def next_event(self, stream):
        while True:
            line = stream.readline().decode().strip()
            if line.startswith("event:"):
                return line.split(":", 1)[1].strip()
            if not line and stream.closed:
                return None

    def open_stream(self):
        stream = urllib.request.urlopen(self.api.base + "/api/dev/reload", timeout=10)
        self.assertEqual(stream.headers.get("Content-Type"), "text/event-stream")
        self.assertIn(b"connected", stream.readline())
        stream.readline()
        return stream

    def test_changed_kind(self):
        self.assertIsNone(server.static_files.changed_kind({"a.js": 1}, {"a.js": 1}))
        self.assertEqual(
            server.static_files.changed_kind({"a.css": 1}, {"a.css": 2}), "css"
        )
        self.assertEqual(
            server.static_files.changed_kind(
                {"a.css": 1, "a.js": 1}, {"a.css": 2, "a.js": 2}
            ),
            "reload",
        )
        self.assertEqual(
            server.static_files.changed_kind({}, {"new.html": 1}), "reload"
        )

    def test_a_changed_script_sends_reload(self):
        stream = self.open_stream()
        try:
            self.touch("main.js")
            self.assertEqual(self.next_event(stream), "reload")
        finally:
            stream.close()

    def test_a_changed_stylesheet_sends_css(self):
        stream = self.open_stream()
        try:
            self.touch("style.css")
            self.assertEqual(self.next_event(stream), "css")
        finally:
            stream.close()

    def test_it_can_be_turned_off(self):
        os.environ["NEXUS_DEV_RELOAD"] = "0"
        status, _ = self.api.call("GET", "/api/dev/reload")
        self.assertEqual(status, 404)

    def test_the_supervisor_restarts_the_server_when_a_server_file_changes_and_not_otherwise(
        self,
    ):
        # (the trader, 2026-10-08: "i want my server to refresh itself when code changes"): the server runs as the child of
        # a supervisor that watches cockpit/server/*.py; a change ends the child and starts it again, nothing else does
        import sys

        with open(os.path.join(self.watch, "a.py"), "w") as f:
            f.write("x = 1")
        sup = server.Supervisor(
            [sys.executable, "-c", "import time; time.sleep(60)"],
            [self.watch],
            settle=0.01,
        )
        sup.start()
        try:
            first = sup.proc.pid
            self.assertFalse(sup.check())  # nothing changed
            self.touch(
                "main.js"
            )  # a page file: the page reloads itself, the server stays
            self.assertFalse(sup.check())
            self.assertEqual(sup.proc.pid, first)
            self.touch("a.py")
            self.assertTrue(sup.check())
            self.assertNotEqual(sup.proc.pid, first)
            self.assertIsNone(sup.proc.poll())  # the new child runs
            self.assertFalse(sup.check())  # and nothing changed since
        finally:
            sup.stop()
        self.assertIsNotNone(sup.proc.poll())  # stopped for good
        self.assertEqual(
            os.environ.get("NEXUS_CHILD"), None
        )  # the child's own mark, never the supervisor's

    def test_a_change_that_arrives_in_pieces_starts_the_server_again_once(self):
        # the trader, 2026-11-12: the page must never sit on "the server is running older code". The background server
        # starts itself again too, and waits until the files are quiet, so a commit of several files is one restart
        import sys
        import threading

        with open(os.path.join(self.watch, "a.py"), "w") as f:
            f.write("x = 1")
        sup = server.Supervisor(
            [sys.executable, "-c", "import time; time.sleep(60)"],
            [self.watch],
            settle=0.25,
        )
        sup.start()
        try:
            first = sup.proc.pid
            self.touch("a.py")

            def more():
                for _ in range(3):
                    time.sleep(0.1)
                    self.touch("a.py")

            t = threading.Thread(target=more)
            t.start()
            self.assertTrue(sup.check())  # it waited for the last piece
            t.join()
            second = sup.proc.pid
            self.assertNotEqual(second, first)
            self.assertFalse(sup.check())  # one restart for the whole change
            self.assertEqual(sup.proc.pid, second)
        finally:
            sup.stop()

    def test_the_supervisor_runs_only_for_a_hand_started_dev_server(self):
        # off in production, in the tests and when asked; and never inside the child it started
        os.environ.pop("NEXUS_SUPERVISE", None)
        os.environ.pop("NEXUS_CHILD", None)
        self.assertTrue(server.supervise_enabled())
        os.environ["NEXUS_CHILD"] = "1"
        self.assertFalse(server.supervise_enabled())
        os.environ.pop("NEXUS_CHILD", None)
        os.environ["NEXUS_SUPERVISE"] = "0"
        self.assertFalse(server.supervise_enabled())
        os.environ.pop("NEXUS_SUPERVISE", None)
        os.environ["NEXUS_DEV_RELOAD"] = "0"
        self.assertFalse(server.supervise_enabled())
        os.environ.pop("NEXUS_DEV_RELOAD", None)
        os.environ["NEXUS_PROD"] = "1"
        try:
            self.assertFalse(server.supervise_enabled())
        finally:
            os.environ.pop("NEXUS_PROD", None)


if __name__ == "__main__":
    unittest.main()
