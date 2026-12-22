"""Tests for server.py: bad requests and hot reload.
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
# the made up history's days are never refused by the trader's split: a test split where every week is Study (a test of
# the split itself names its own)
# with every week Study there is no Check to backtest on: the scout's tests run with no part, as before the split
os.environ["NEXUS_BACKTEST_PART"] = ""
# the Simulator shown by default, as before the desk mode (desk_mode.py). test_desk_mode.py turns it off
os.environ.setdefault("NEXUS_SIMULATOR", "1")
os.environ["NEXUS_SPLIT_FILE"] = os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "fixtures", "split-all-study.json"
)
os.environ.setdefault(
    "NEXUS_SETUPS_FILE", os.path.join(TMP, "setups.json")
)  # a test writes its own, or none
os.environ["NEXUS_HISTORY"] = (
    "0"  # and never the real Kraken history: a test reads only what it made itself
)
# and never the real history's folder: the backup sets beside it are the trader's (2026-12-09: a test server's Delete
# everything reached the real set). A test that needs a history makes its own and names it
os.environ.setdefault(
    "NEXUS_KRAKEN_DB", os.path.join(TMP, "history", "kraken-history.sqlite")
)
os.environ.setdefault("NEXUS_MAP_DB", os.path.join(TMP, "history", "market-map.sqlite"))
# and never the real state files of the long jobs (the first load writes one in the data home)
os.environ.setdefault("NEXUS_JOBS_DIR", os.path.join(TMP, "jobs"))
# and never the computer's own index of the readable days (a test that deals names its own)
os.environ.setdefault("NEXUS_READABLE_INDEX", os.path.join(TMP, "readable-days.sqlite"))
os.environ["NEXUS_FIRST_LOAD"] = (
    "0"  # and a test never starts the first load of the history
)
sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)
import server  # noqa: E402  (must load after the environment variable is set)
import notify  # noqa: E402

# no test shows a real Windows notification or sends a real phone push: a test that needs ntfy's road posts to a fake ntfy
# server on this computer with REAL_NTFY_POST
os.environ.pop("NEXUS_NTFY_TOPIC", None)
REAL_NTFY_POST = notify._ntfy_post
notify._run_toast = lambda env: (True, None)
notify._ntfy_post = lambda *a: None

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

    def test_code_that_cannot_start_never_replaces_the_server_that_runs(self):
        # 22 Dec 2026: a file saved halfway through a change took the trader's desk down, and his drawings were not saved
        import sys

        a = os.path.join(self.watch, "a.py")
        with open(a, "w") as f:
            f.write("x = 1")
        sup = server.Supervisor(
            [sys.executable, "-c", "import time; time.sleep(60)"],
            [self.watch],
            settle=0.01,
            trial=[sys.executable, a],
        )
        sup.start()
        try:
            first = sup.proc.pid
            with open(a, "w") as f:
                f.write("x = not_there.TOOLS")
            os.utime(
                a, (time.time() + 5,) * 2
            )  # two writes within one tick of the disk's clock
            with self.assertLogs("nexus", "ERROR") as said:
                self.assertFalse(sup.check())
            self.assertIn("not_there", said.output[0])
            self.assertEqual(sup.proc.pid, first)
            self.assertIsNone(sup.proc.poll())  # it goes on
            self.assertFalse(sup.check())  # said once
            with open(a, "w") as f:
                f.write("x = 22")
            os.utime(a, (time.time() + 9,) * 2)
            self.assertTrue(sup.check())  # mended: the new code starts
            self.assertNotEqual(sup.proc.pid, first)
        finally:
            sup.stop()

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
