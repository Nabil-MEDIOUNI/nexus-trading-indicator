"""The server's terminal and log file (2026-11-06, the trader: "it's really horrible the way it looks ... logs that are showing
errors all the time"): the level read from a job's words, a repeated message said once with its count, the line's columns,
colours only on a terminal, the JSON file, the detector's summary, the alerts' note line, and the background task's script.
    python -m unittest cockpit/tests/test_console_log.py"""

import io
import json
import logging
import os
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from unittest import mock

import test_server  # noqa: F401  (first: the server reads the test's data folder, never cockpit/data)
import console_log
import notify
import server
import tray  # noqa: E402

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools")
)
import background  # noqa: E402


def record(msg, level=logging.INFO, name="nexus.keeper", exc=None):
    r = logging.LogRecord(name, level, __file__, 1, msg, (), exc)
    r.created = datetime(
        2026, 11, 6, 20, 35, 2, tzinfo=timezone.utc
    ).timestamp()  # 21:35:02 Berlin
    return r


class Levels(unittest.TestCase):
    def test_news_is_info_and_faults_are_errors(self):
        self.assertEqual(
            console_log.level_of(
                "Kraken answers again: the history keeper is back to once a minute"
            ),
            logging.INFO,
        )
        self.assertEqual(
            console_log.level_of("BTC: history update failed: timed out"), logging.ERROR
        )
        self.assertEqual(
            console_log.level_of("market map update failed: exit 1"), logging.ERROR
        )
        self.assertEqual(
            console_log.level_of(
                "Kraken's rate limit: the history keeper is slowing down until Kraken answers again"
            ),
            logging.WARNING,
        )
        self.assertEqual(
            console_log.level_of("live detection skipped a coin: ADA: no candles"),
            logging.WARNING,
        )

    def test_a_job_logs_under_its_name_at_the_level_its_words_mean(self):
        say = console_log.job("history")
        with self.assertLogs("nexus.history", level="DEBUG") as got:
            say("BTC: history update failed: %s", "timed out")
            say("fine news")
            say("a tick", level=logging.DEBUG)
        self.assertEqual(
            [r.levelno for r in got.records],
            [logging.ERROR, logging.INFO, logging.DEBUG],
        )
        self.assertEqual(
            got.records[0].getMessage(), "BTC: history update failed: timed out"
        )


class Lines(unittest.TestCase):
    def test_columns_time_level_job_message(self):
        line = console_log.LineFormatter().format(record("BTC history up to date"))
        self.assertEqual(line, "21:35:02  info   keeper    BTC history up to date")
        note = console_log.LineFormatter().format(
            record("BTC long forming", console_log.NOTE, "nexus.alerts")
        )
        self.assertEqual(note, "21:35:02  note   alerts    BTC long forming")
        srv = console_log.LineFormatter().format(record("stopped", name="nexus"))
        self.assertIn("  server    stopped", srv)

    def test_colours_only_when_asked_and_never_dashes_or_semicolons(self):
        plain = console_log.LineFormatter(color=False).format(
            record("x failed", logging.ERROR)
        )
        self.assertNotIn("\x1b", plain)
        painted = console_log.LineFormatter(color=True).format(
            record("x failed", logging.ERROR)
        )
        self.assertIn("\x1b[31;1m", painted)
        self.assertNotRegex(plain, "[\u2013\u2014;]")

    def test_an_exception_is_one_line_on_the_terminal_and_whole_in_the_file(self):
        try:
            raise ValueError("bad price")
        except ValueError:
            exc = sys.exc_info()
        r = record("GET /api/x failed", logging.ERROR, "nexus", exc)
        short = console_log.LineFormatter(tracebacks=False).format(r)
        self.assertEqual(short.count("\n"), 0)
        self.assertIn("ValueError: bad price (the traceback is in the log file)", short)
        whole = json.loads(console_log.JsonFormatter().format(r))
        self.assertEqual(whole["level"], "error")
        self.assertEqual(whole["job"], "server")
        self.assertIn("Traceback", whole["exc"])
        self.assertTrue(whole["ts"].startswith("2026-11-06T21:35:02.000+01:00"))


class Repeats(unittest.TestCase):
    def test_a_repeated_message_is_said_once_then_with_its_count(self):
        now = [1000.0]
        f = console_log.RepeatFilter(window=600, clock=lambda: now[0])
        self.assertTrue(
            f.filter(record("BTC: history update failed: timed out", logging.ERROR))
        )
        for _ in range(9):
            now[0] += 60
            self.assertFalse(
                f.filter(record("BTC: history update failed: timed out", logging.ERROR))
            )
        self.assertTrue(
            f.filter(record("ETH: history update failed: timed out", logging.ERROR)),
            "another message is said",
        )
        now[0] += 120
        r = record("BTC: history update failed: timed out", logging.ERROR)
        self.assertTrue(f.filter(r))
        self.assertIn("(again, 9 more times in 11 min)", r.getMessage())

    def test_debug_ticks_are_never_held_back(self):
        f = console_log.RepeatFilter(window=600, clock=lambda: 0.0)
        self.assertTrue(all(f.filter(record("tick", logging.DEBUG)) for _ in range(3)))


class Colours(unittest.TestCase):
    def test_no_color_wins_force_color_forces_and_a_file_never_gets_them(self):
        with tempfile.TemporaryFile("w") as fh:
            with mock.patch.dict(
                os.environ, {"MSYSTEM": "MINGW64", "TERM": "xterm"}, clear=False
            ):
                os.environ.pop("NO_COLOR", None)
                os.environ.pop("FORCE_COLOR", None)
                self.assertFalse(console_log.wants_color(fh), "a file")
            with mock.patch.dict(os.environ, {"NO_COLOR": "1", "FORCE_COLOR": "1"}):
                self.assertFalse(console_log.wants_color(io.StringIO()))
            with mock.patch.dict(os.environ, {"FORCE_COLOR": "1"}):
                os.environ.pop("NO_COLOR", None)
                self.assertTrue(console_log.wants_color(io.StringIO()))
            with mock.patch.dict(os.environ, {"TERM": "dumb"}):
                os.environ.pop("NO_COLOR", None)
                os.environ.pop("FORCE_COLOR", None)
                self.assertFalse(console_log.wants_color(io.StringIO()))

    def test_the_banner_lines_up_its_rows(self):
        out = io.StringIO()
        console_log.banner(
            [("Local", "http://localhost:1111"), ("Log file", "x.log")],
            took=0.42,
            stream=out,
            color=False,
        )
        text = out.getvalue()
        self.assertIn("  Nexus Cockpit  ready in 420 ms", text)
        self.assertIn("  Local:     http://localhost:1111", text)
        self.assertIn("  Log file:  x.log", text)

    def test_no_console_no_banner(self):
        with mock.patch.object(sys, "stdout", None):
            console_log.banner(
                [("Local", "x")]
            )  # pythonw: nothing to write to, and no error


class Detector(unittest.TestCase):
    def setUp(self):
        server.live_runner._tally.update(runs=0, since=None, states={}, first=True)

    def test_the_first_run_is_said_then_once_every_15_minutes(self):
        with (
            mock.patch.object(server.setup_trades, "setups_count", return_value=0),
            mock.patch.object(server.shared, "NOTIFIER", None),
        ):
            with self.assertLogs("nexus.detector", level="DEBUG") as got:
                server.live_runner.after_detection([])
                server.live_runner.after_detection([])
        infos = [r.getMessage() for r in got.records if r.levelno == logging.INFO]
        self.assertEqual(len(infos), 1, infos)
        self.assertIn("first run: no setup to run", infos[0])
        self.assertEqual(
            sum(r.levelno == logging.DEBUG for r in got.records),
            2,
            "every run is in the file",
        )

    def test_the_summary_counts_what_the_runs_found(self):
        rows = [
            {"live": {"state": "forming"}},
            {"live": {"state": "forming"}},
            {"live": {"state": "active"}},
        ]
        with (
            mock.patch.object(server.setup_trades, "setups_count", return_value=3),
            mock.patch.object(server.shared, "NOTIFIER", None),
        ):
            with self.assertLogs("nexus.detector", level="INFO") as got:
                server.live_runner.after_detection(rows)
        self.assertIn(
            "3 setups on 73 markets: 2 forming, 0 waiting for their entry, 1 in trade",
            got.records[0].getMessage(),
        )


class Heartbeat(unittest.TestCase):
    def test_the_hourly_line_says_the_history_and_the_detector(self):
        end = int(datetime(2026, 11, 6, 20, 35, tzinfo=timezone.utc).timestamp() * 1000)
        with (
            mock.patch.object(
                server.market_candles, "history_progress", return_value=end
            ),
            mock.patch.object(server.shared, "DETECTOR", object()),
            mock.patch.object(
                server.settings_store, "load_settings", return_value={"paused": True}
            ),
        ):
            self.assertEqual(
                server.live_runner.heartbeat_line(end + 60000),
                "history to 21:35 on all 73 markets, detector paused",
            )
            self.assertIn(
                "(10 min behind)", server.live_runner.heartbeat_line(end + 600000)
            )
        with (
            mock.patch.object(
                server.market_candles, "history_progress", return_value=None
            ),
            mock.patch.object(server.shared, "DETECTOR", None),
        ):
            self.assertEqual(
                server.live_runner.heartbeat_line(), "no history, detector off"
            )


class Alerts(unittest.TestCase):
    def test_an_alert_is_a_note_line_a_toast_and_the_phone(self):
        with (
            mock.patch.object(
                notify, "windows_toast", return_value=(True, None)
            ) as toast,
            mock.patch.object(
                notify, "phone_push", return_value={"way": "phone", "state": "off"}
            ) as phone,
        ):
            with self.assertLogs("nexus.alerts", level="INFO") as got:
                notify.deliver(
                    "BTC long forming",
                    "London, Asia high taken",
                    "http://localhost:1111/",
                    due=1792000000000,
                    wait=True,
                )
        self.assertEqual(got.records[0].levelno, console_log.NOTE)
        self.assertEqual(
            got.records[0].getMessage(),
            "19:46 BTC long forming: London, Asia high taken",
        )
        toast.assert_called_once_with(
            "19:46 BTC long forming",
            "London, Asia high taken",
            "http://localhost:1111/",
        )
        phone.assert_called_once()

    def test_no_topic_no_phone_push(self):
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("NEXUS_NTFY_TOPIC", None)
            self.assertEqual(notify.phone_push("t", "b")["state"], "off")

    def test_the_toast_opens_the_cockpit_when_clicked(self):
        self.assertIn("activationType='protocol' launch='$u'", notify._PS)
        self.assertIn("<action content='Open the Cockpit'", notify._PS)
        self.assertIn(
            "$e::Escape($env:NEXUS_TOAST_TITLE)", notify._PS
        )  # the text is escaped for the XML
        self.assertIn("CreateToastNotifier($env:NEXUS_TOAST_APP)", notify._PS)
        self.assertIn("\\WindowsPowerShell\\v1.0\\powershell.exe", notify.PS_APP_ID)
        with mock.patch.dict(os.environ, {"NEXUS_PORT": "8123"}):
            self.assertEqual(
                notify.cockpit_url("/chart"), "http://localhost:8123/chart"
            )


class LogFile(unittest.TestCase):
    def test_a_server_with_its_own_data_folder_never_writes_the_trader_s_log(self):
        with mock.patch.dict(
            os.environ, {"NEXUS_JOURNAL_DIR": os.path.join("T", "probe")}
        ):
            os.environ.pop("NEXUS_LOG_DIR", None)
            self.assertEqual(
                console_log.log_file(), os.path.join("T", "probe", "logs", "server.log")
            )
        with mock.patch.dict(os.environ, {"NEXUS_LOG_DIR": "L"}):
            self.assertEqual(console_log.log_file(), os.path.join("L", "server.log"))


class Tray(unittest.TestCase):
    def test_the_icon_starts_outside_the_server_s_process_tree(self):
        cmd = tray.tray_command(port=1111, python="C:/py/python.exe")
        # 2026-12-09: no Start-Process (Windows Terminal shows its "hidden" window): a Python starts it with no console
        self.assertEqual(cmd[:2], ["C:/py/python.exe", "-c"])
        self.assertIn(
            "creationflags=134218240", cmd[2]
        )  # CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
        self.assertNotIn("Start-Process", " ".join(cmd))
        icon = cmd[3:]
        self.assertEqual(icon[0], "powershell.exe")
        self.assertIn("-STA", icon)
        self.assertEqual(icon[icon.index("-File") + 1], tray.TRAY_SCRIPT)
        self.assertEqual(icon[icon.index("-Port") + 1], "1111")
        self.assertEqual(icon[icon.index("-Python") + 1], "C:/py/python.exe")

    def test_no_icon_when_switched_off(self):
        with (
            mock.patch.dict(os.environ, {"NEXUS_TRAY": "0"}),
            mock.patch.object(server.subprocess, "Popen") as popen,
        ):
            self.assertFalse(tray.start_tray())
        popen.assert_not_called()

    @unittest.skipUnless(os.name == "nt", "Windows PowerShell")
    def test_the_icon_script_parses(self):
        script = (
            "$e = $null; [System.Management.Automation.Language.Parser]::ParseFile($env:NEXUS_TRAY_FILE, [ref]$null, [ref]$e)"
            " | Out-Null; $e.Count"
        )
        r = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
            capture_output=True,
            text=True,
            timeout=60,
            env=dict(os.environ, NEXUS_TRAY_FILE=tray.TRAY_SCRIPT),
        )
        self.assertEqual(r.stdout.strip(), "0", r.stderr)


class Background(unittest.TestCase):
    def test_the_task_starts_at_logon_again_every_minute_and_never_twice(self):
        s = background.register_script(
            exe="C:/py/pythonw.exe",
            server="C:/it's here/server.py",
            port=1111,
            repo="C:/repo",
        )
        self.assertIn("-AtLogOn", s)
        self.assertIn("-RepetitionInterval (New-TimeSpan -Minutes 1)", s)
        self.assertNotIn(
            "$t.Repetition", s
        )  # counted from now, never only from the next logon (22 Dec 2026)
        self.assertIn("-MultipleInstances IgnoreNew", s)
        self.assertIn("-AllowStartIfOnBatteries", s)
        self.assertIn("-ExecutionTimeLimit (New-TimeSpan -Seconds 0)", s)
        self.assertIn(
            "'\"C:/it''s here/server.py\" 1111 --background'",
            s,
            "a quote in the path is doubled",
        )

    def test_the_log_s_json_lines_read_back_as_terminal_lines(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "server.log")
            with open(p, "w", encoding="utf-8") as f:
                f.write(
                    json.dumps(
                        {
                            "ts": "2026-11-06T21:35:02.000+01:00",
                            "level": "note",
                            "job": "alerts",
                            "msg": "BTC",
                        }
                    )
                    + "\n"
                )
            with mock.patch.object(background, "LOG", p):
                self.assertEqual(
                    background.last_lines(), ["21:35:02  note   alerts    BTC"]
                )


if __name__ == "__main__":
    unittest.main()
