"""Block I: the icon beside the clock shows the server's own headline and decides nothing. Its texts and their lengths are
read from tools/tray.ps1 and checked on every system. Its keeper (server/tray.py) starts a dead icon again within a
minute, unless Nabil closed it from its menu. On Windows the script itself runs against a fake server: it starts, it
shows each level, and a second copy ends at once. Run with: npm run test:server"""

import test_server  # noqa: F401  (first: the tests never touch the real cockpit/data)

import json
import os
import re
import subprocess
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

import desk_status
import settings_store
import tray

SCRIPT = tray.TRAY_SCRIPT
DAY = 86400000


def script():
    with open(SCRIPT, encoding="utf-8") as f:
        return f.read()


def texts():
    """The $Text table of tray.ps1: every text the icon shows."""
    s = script()
    block = s[s.index("$Text = @{") : s.index("\n}\n", s.index("$Text = @{"))]
    return dict(re.findall(r'^\s*(\w+)\s*=\s*"([^"]*)"\s*$', block, re.M))


def tip_max():
    return int(re.search(r"^\$TIP_MAX = (\d+)", script(), re.M).group(1))


def every_short():
    """The short form of every headline desk_status can choose, with the longest times and counts it can write."""
    now = 1_765_000_000_000  # a Wednesday
    long_ago = now - 30 * DAY  # "3 Dec 18:02"
    week = now - 3 * DAY  # "Sun 18:02"
    facts = [
        {
            "stopped": "the history file cannot be read. Move it back or start the first load again"
        },
        {"line": "offline", "lineSince": long_ago},
        {"line": "offline", "lineSince": week},
        {"line": "kraken", "lineSince": long_ago},
        {"history": {"state": "loading", "done": 999, "total": 999}},
        {"history": {"state": "behind", "behind": 999}, "markets": 999},
        {"map": {"building": True, "done": 999, "total": 999}},
        {"detector": {"lastFailed": True, "lastCheck": now, "nextCheck": now}},
        {"detector": {"paused": True, "everResumed": False}},
        {"detector": {"paused": True, "everResumed": True, "pausedSince": long_ago}},
        {"detector": {"lastCheck": now}},
        {},
    ]
    return [desk_status.headline(f, now)["short"] for f in facts]


class Texts(unittest.TestCase):
    def test_the_tooltip_fits_windows_63_characters(self):
        t = texts()
        self.assertEqual(t["prefix"], "Nexus Cockpit: ")
        self.assertEqual(tip_max(), 63)
        self.assertLessEqual(len(t["prefix"]) + desk_status.SHORT_MAX, tip_max())
        for short in every_short():
            self.assertLessEqual(len(t["prefix"] + short), 63, short)
        # its own case: the server does not answer, since the longest time it writes
        for when in ("23:59", "Wed 23:59", "30 Dec 23:59"):
            own = t["noAnswer"].format(when)
            self.assertLessEqual(len(own), desk_status.SHORT_MAX, own)
        self.assertLessEqual(len(t["prefix"] + t["waiting"]), 63)

    def test_a_fresh_desk_says_not_started_yet(self):
        fresh = settings_store.pause_facts(
            {"paused": True, "everResumed": False, "pausedSince": None}
        )
        said = desk_status.headline({"detector": fresh}, 0)
        self.assertEqual(said["level"], "paused")
        self.assertTrue(said["short"].startswith("Not started yet"), said)
        once = settings_store.pause_facts(
            {"paused": True, "everResumed": True, "pausedSince": DAY}
        )
        self.assertTrue(
            desk_status.headline({"detector": once}, DAY)["short"].startswith(
                "Paused by you since"
            )
        )

    def test_the_server_records_the_first_resume_and_the_pause(self):
        with tempfile.TemporaryDirectory() as d:
            with mock.patch.object(
                settings_store, "SETTINGS_FILE", os.path.join(d, "s.json")
            ):
                f = settings_store.pause_facts()
                self.assertEqual(
                    f, {"paused": True, "pausedSince": None, "everResumed": False}
                )
                settings_store.set_settings({"everResumed": True, "pausedSince": 5})
                self.assertFalse(
                    settings_store.pause_facts()["everResumed"],
                    "a request never sets it",
                )
                settings_store.set_settings({"paused": False})
                self.assertEqual(
                    settings_store.pause_facts(),
                    {"paused": False, "pausedSince": None, "everResumed": True},
                )
                with mock.patch.object(
                    settings_store.clock, "now_ms", return_value=1234
                ):
                    settings_store.set_settings({"paused": True})
                self.assertEqual(
                    settings_store.pause_facts(),
                    {"paused": True, "pausedSince": 1234, "everResumed": True},
                )

    def test_plain_english(self):
        for k, v in texts().items():
            for bad in ("\u2014", "\u2013", ";"):
                self.assertNotIn(bad, v, k)

    def test_the_menu_starts_with_three_lines_that_only_inform(self):
        s = script()
        adds = re.findall(r"\$menu\.Items\.Add\(\(?\$Text\.(\w+)", s)
        self.assertEqual(adds[:3], ["history", "detector", "alerts"])
        self.assertIn(
            "foreach ($i in @($infoHistory, $infoDetector, $infoAlerts)) { $i.Enabled = $false }",
            s,
        )
        for k in (
            "open",
            "missed",
            "pause",
            "test",
            "log",
            "start",
            "restart",
            "stop",
            "close",
        ):
            self.assertIn(k, adds)
        self.assertEqual(texts()["missed"], "What I missed")
        self.assertEqual(texts()["test"], "Send a test alert")
        self.assertIn('"$base/api/alerts/test" -Method Post', s)
        self.assertIn(
            "$missedItem.Visible = (-not $down) -and ($null -ne $script:status.lastBreak)"
            " -and ($null -ne $script:status.lastBreak.strip)",
            s,
        )

    def test_it_reads_the_server_s_status_and_decides_nothing(self):
        s = script()
        self.assertIn('Get-Json "/api/status"', s)
        self.assertIn("Get-Icon ([string]$s.level) ([string]$s.shape)", s)
        self.assertIn("$Text.prefix + $short", s)
        self.assertNotIn("catchingUp", s, "the icon no longer chooses its own words")
        # each level its colour, each shape its drawing
        for level in desk_status.LEVELS:
            self.assertRegex(s, rf"{level} = \"#[0-9a-f]{{6}}\"")
        for shape in desk_status.SHAPE.values():
            if shape != "N":
                self.assertIn(f'"{shape}" {{', s)

    def test_a_left_click_opens_the_menu_and_a_double_click_the_cockpit(self):
        s = script()
        self.assertIn('GetMethod("ShowContextMenu"', s)
        self.assertIn("$tray.add_MouseClick(", s)
        self.assertIn(
            "MouseButtons]::Left) { $clickTimer.Stop(); $clickTimer.Start() }", s
        )
        self.assertIn("MouseButtons]::Left) { $clickTimer.Stop(); & $openCockpit }", s)

    def test_one_balloon_only_for_the_stopped_server_and_no_flashing(self):
        s = script()
        self.assertEqual(s.count("ShowBalloonTip("), 1)
        self.assertIn('$tray.ShowBalloonTip(5000, "Nexus Cockpit", $Text.balloon', s)
        self.assertEqual(s.count("$tray.Visible = $true"), 1)

    def test_a_test_icon_never_shows_the_trader_a_balloon(self):
        # 2026-12-09: every run of the server tests showed "The server stopped" on the trader's screen (this file's icon
        # against a fake server that stops). The test's icon is -Quiet, and every icon the tests start is
        s = script()
        self.assertIn("if (-not $Quiet) { $tray.ShowBalloonTip(", s)
        src = open(__file__, encoding="utf-8").read()
        self.assertEqual(src.count('"-File", SCRIPT'), src.count('"-Quiet"'))

    def test_closed_from_its_menu_it_says_so_to_the_server(self):
        s = script()
        quit_block = s[s.index("$quit.add_Click({") :]
        self.assertIn("WriteAllText($ClosedFlag", quit_block[:400])
        cmd = tray.tray_command(
            port=1234, python="C:/py/python.exe", closed="C:/d/f.flag"
        )
        self.assertEqual(cmd[cmd.index("-ClosedFlag") + 1], "C:/d/f.flag")


class Keeper(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="lane-icon-")
        self.flag = os.path.join(self.dir, "tray-closed-1111.flag")

    def test_a_dead_icon_is_started_again_within_a_minute(self):
        self.assertLessEqual(tray.EVERY_S, 30)
        start = mock.Mock(return_value=True)
        self.assertTrue(
            tray.keep_once(alive=lambda: False, start=start, flag=self.flag)
        )
        start.assert_called_once()

    def test_a_living_icon_is_left_alone(self):
        start = mock.Mock()
        self.assertFalse(
            tray.keep_once(alive=lambda: True, start=start, flag=self.flag)
        )
        start.assert_not_called()

    def test_closed_from_its_menu_it_stays_closed_until_the_server_starts(self):
        open(self.flag, "w").close()
        start = mock.Mock()
        self.assertFalse(
            tray.keep_once(alive=lambda: False, start=start, flag=self.flag)
        )
        start.assert_not_called()
        with (
            mock.patch.object(tray, "enabled", return_value=True),
            mock.patch.object(tray, "closed_flag", return_value=self.flag),
            mock.patch.object(tray, "launch", return_value=True) as launch,
            mock.patch.object(tray, "Keeper") as keeper,
            mock.patch.object(tray, "_keeper", None),
        ):
            self.assertTrue(tray.start_tray())
        self.assertFalse(os.path.exists(self.flag), "a start of the server forgets it")
        launch.assert_called_once()
        keeper.return_value.start.assert_called_once()

    def test_the_keeper_runs_its_checks(self):
        calls = []
        k = tray.Keeper(
            every=0.01, alive=lambda: calls.append(1) or True, flag=self.flag
        )
        k.start()
        time.sleep(0.2)
        k.halt.set()
        k.join(2)
        self.assertGreater(len(calls), 2)


class FakeServer:
    """GET /api/status in the contract's shape, /api/version and /api/live/status. `status` None answers 404."""

    def __init__(self):
        self.status = None
        fake = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                if self.path == "/api/status" and fake.status is not None:
                    body = fake.status
                elif self.path == "/api/version":
                    body = {"background": False}
                elif self.path == "/api/live/status":
                    body = {"paused": (fake.status or {}).get("level") == "paused"}
                else:
                    self.send_response(404)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                data = json.dumps(body).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def set(self, level, short, last_break=None):
        self.status = {
            "level": level,
            "word": desk_status.WORD[level],
            "shape": desk_status.SHAPE[level],
            "headline": short + ".",
            "short": short,
            "since": None,
            "rows": [
                {
                    "key": "history",
                    "level": level,
                    "text": "current, 73 markets",
                    "at": 0,
                },
                {
                    "key": "detector",
                    "level": level,
                    "text": f"{level}, test row",
                    "at": 0,
                },
                {
                    "key": "alerts",
                    "level": level,
                    "text": "the computer and the phone",
                    "at": 0,
                },
            ],
            "lastBreak": last_break,
        }

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


@unittest.skipUnless(os.name == "nt", "the icon is a Windows program")
class OnWindows(unittest.TestCase):
    def test_the_keeper_sees_the_icon_by_its_mutex(self):
        import ctypes

        port = 59917
        self.assertFalse(tray.tray_alive(port))
        k32 = ctypes.windll.kernel32
        k32.CreateMutexW.restype = ctypes.c_void_p
        h = k32.CreateMutexW(None, True, tray.mutex_name(port))
        try:
            self.assertTrue(tray.tray_alive(port))
        finally:
            k32.CloseHandle(ctypes.c_void_p(h))
        self.assertFalse(tray.tray_alive(port))

    def wait_for(self, path, cond, timeout=40):
        end, last = time.time() + timeout, None
        while time.time() < end:
            try:
                with open(path, encoding="utf-8-sig") as f:
                    last = json.load(f)
                if cond(last):
                    return last
            except (OSError, ValueError):
                pass
            time.sleep(0.1)
        self.fail(f"the icon never showed it, last: {last}")

    def test_the_script_shows_each_level_and_a_second_copy_ends(self):
        fake = FakeServer()
        self.addCleanup(fake.close)
        d = tempfile.mkdtemp(prefix="lane-icon-tray-")
        state = os.path.join(d, "state.json")
        flag = os.path.join(d, "closed.flag")
        fake.set("current", "Current. Last check 14:05")
        args = [
            "powershell", "-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden",
            "-File", SCRIPT, "-Port", str(fake.port), "-ClosedFlag", flag, "-StateFile", state, "-Every", "300", "-Quiet",
        ]  # fmt: skip
        p = subprocess.Popen(
            args, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)
        )

        def stop():
            subprocess.run(
                ["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True
            )
            p.wait(10)

        self.addCleanup(stop)
        s = self.wait_for(state, lambda s: s["shown"] == "current")
        self.assertEqual(s["tooltip"], "Nexus Cockpit: Current. Last check 14:05")
        self.assertTrue(s["leftClickMenu"], "the left click finds the menu's method")
        self.assertEqual(
            s["menu"][:3],
            [
                "History: current, 73 markets",
                "Detector: current, test row",
                "Alerts: the computer and the phone",
            ],
        )
        self.assertNotIn("What I missed", s["menu"])
        self.assertIn("Send a test alert", s["menu"])
        self.assertNotIn("Start the server", s["menu"])

        # a second copy sees the first and ends at once
        t = time.time()
        second = subprocess.run(args, capture_output=True, timeout=60)
        self.assertEqual(second.returncode, 0)
        self.assertLess(time.time() - t, 15)
        self.assertIsNone(p.poll(), "the first one runs on")

        for level, short in (
            ("paused", "Not started yet. Read the settings"),
            ("working", "Catching up: 12 of 73 markets behind"),
            ("stopped", "Stopped: node is not found. Install Node 22.13"),
        ):
            fake.set(
                level,
                short,
                last_break={
                    "from": 1,
                    "to": 2,
                    "readBack": "x",
                    "notRead": None,
                    "strip": "Away 1 day.",
                },
            )
            s = self.wait_for(state, lambda s, lv=level: s["shown"] == lv)
            self.assertEqual(s["tooltip"], "Nexus Cockpit: " + short)
            self.assertIn("What I missed", s["menu"])
        # current again: the break stays in the panel, its strip is gone, and so is "What I missed"
        fake.set(
            "current",
            "Current. 73 markets",
            last_break={
                "from": 1,
                "to": 2,
                "readBack": "x",
                "notRead": None,
                "strip": None,
            },
        )
        s = self.wait_for(state, lambda s: s["shown"] == "current")
        self.assertNotIn("What I missed", s["menu"])

        # no /api/status (404): one missed check is not enough, two say the server does not answer, and since when
        fake.status = None
        s = self.wait_for(state, lambda s: s["shown"] == "down")
        self.assertRegex(
            s["tooltip"], r"^Nexus Cockpit: The server does not answer since \d\d:\d\d$"
        )
        self.assertGreaterEqual(s["missed"], 2)
        self.assertIn("Start the server", s["menu"])
        self.assertEqual(s["menu"][0], "History: not known, the server does not answer")

        # 2026-12-09: a server that does not answer but still holds its port (a restart, a busy server) is red, never a
        # balloon. A minute with nothing on the port is a stop: one balloon, and no second one while it stays stopped
        # past the balloon's six missed checks (a busy computer makes each check slower: the time is generous)
        s = self.wait_for(state, lambda s: s["missed"] >= 8, timeout=120)
        self.assertEqual(s["balloons"], 0, "the port is held: no balloon")
        fake.close()
        s = self.wait_for(state, lambda s: s["balloons"] >= 1, timeout=120)
        s = self.wait_for(
            state, lambda s, m=s["missed"]: s["missed"] >= m + 8, timeout=120
        )
        self.assertEqual(s["balloons"], 1, "one balloon for one stop")


if __name__ == "__main__":
    unittest.main()


class OnlyTheDesk(unittest.TestCase):
    """2026-12-09, the trader saw "The server stopped" again and again: every probe server with its background work on (a
    walk of a fresh clone, a rehearsal, on its own port and a copy of the data) started an icon, and each stop of a probe
    showed the balloon. The icon is the trader's desk's only: its port, its own data."""

    def enabled(self, port, env):
        with (
            mock.patch.object(tray.shared, "PORT", port),
            mock.patch.object(tray.os, "name", "nt"),
            mock.patch.dict(os.environ, env, clear=False),
        ):
            for k in ("NEXUS_TRAY", "NEXUS_JOURNAL_DIR", "NEXUS_PORT"):
                if k not in env:
                    os.environ.pop(k, None)
            return tray.enabled()

    def test_the_desk_on_its_port_has_its_icon(self):
        self.assertTrue(self.enabled(1111, {}))
        self.assertTrue(self.enabled(2222, {"NEXUS_PORT": "2222"}))

    def test_a_probe_server_never_starts_an_icon(self):
        self.assertFalse(self.enabled(1313, {}))
        self.assertFalse(self.enabled(1111, {"NEXUS_JOURNAL_DIR": "C:/somewhere/data"}))
        self.assertFalse(self.enabled(1111, {"NEXUS_TRAY": "0"}))
