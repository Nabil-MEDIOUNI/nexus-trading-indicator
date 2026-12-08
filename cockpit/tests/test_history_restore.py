"""A way back from the backup (PLATFORM-READY.md block M): `python cockpit/tools/kraken_history.py restore FILE` puts a checked
backup in the history's place, moves the old files aside and never deletes one. Every path is temporary, Kraken is never asked.
Run with: npm run test:server"""

import calendar
import contextlib
import importlib.util
import io
import json
import os
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.request
from unittest import mock

import test_server as base  # noqa: F401 - imported first so no test ever touches the real cockpit/data

import kraken_history as K
import history_keeper

MIN = 60000
HERE = os.path.dirname(os.path.abspath(__file__))
TOOL_PATH = os.path.join(HERE, "..", "tools", "kraken_history.py")
SERVER_PATH = os.path.join(HERE, "..", "server", "server.py")


def utc(*a):
    return calendar.timegm(a + (0,) * (6 - len(a))) * 1000


def load_tool():
    spec = importlib.util.spec_from_file_location("kraken_history_tool", TOOL_PATH)
    tool = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tool)
    return tool


tool = load_tool()
T0 = utc(2026, 11, 19, 8)  # 09:00 in Berlin


def make_history(path, coin="BTC", n=500, t0=T0, price=1.0):
    h = K.History(path)
    h.insert_m1(
        coin,
        [
            (t0 + i * MIN, price, price + 1, price - 0.5, price + 0.5, 3, 4)
            for i in range(n)
        ],
    )
    h.add_span(coin, "trades", t0, t0 + n * MIN)
    h.close()
    return path


def m1_count(path):
    c = sqlite3.connect(path)
    try:
        return c.execute("SELECT count(*) FROM m1").fetchone()[0]
    finally:
        c.close()


class Restore(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="lane-restore-")
        self.home = os.path.join(self.dir, "home")
        os.makedirs(self.home)
        self.dest = os.path.join(self.home, "kraken-history.sqlite")
        made = make_history(os.path.join(self.dir, "source", "kraken-history.sqlite"))
        # a real backup, as the backup command makes it
        self.backup = K.backup(
            os.path.join(self.dir, "backups"), src=made, log=lambda m: None
        )
        env = mock.patch.dict(os.environ, {"NEXUS_KRAKEN_DB": self.dest})
        env.start()
        self.addCleanup(env.stop)

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def home_files(self):
        """The history's folder, without the writers' lock files (empty, made beside the history by whoever asks for one)."""
        return sorted(f for f in os.listdir(self.home) if not f.endswith(".lock"))

    def run_main(self, args, stdin=""):
        out = io.StringIO()
        with (
            contextlib.redirect_stdout(out),
            mock.patch.object(sys, "stdin", io.StringIO(stdin)),
        ):
            code = tool.main(args)
        return code, out.getvalue()

    def test_a_backup_comes_back_into_an_empty_home_and_names_its_last_minute_in_berlin_time(
        self,
    ):
        code, out = self.run_main(["restore", self.backup])
        self.assertEqual(code, 0, out)
        self.assertEqual(m1_count(self.dest), 500)
        h = K.History(self.dest)
        try:
            self.assertEqual(h.covered_until("BTC"), T0 + 500 * MIN)
        finally:
            h.close()
        # the last covered minute opens at 08:00 + 499 minutes UTC, 17:19 in Berlin (winter, one hour ahead)
        self.assertIn(
            "The backup's last minute is 19 November 2026 17:19 Berlin time", out
        )
        self.assertIn("keeper fills every market from there to now by itself", out)
        # no copy of its own is left behind
        self.assertFalse([f for f in self.home_files() if f.endswith(".part")])

    def test_old_files_with_candles_are_moved_aside_on_yes_never_deleted(self):
        make_history(self.dest, coin="ETH", n=42)
        code, out = self.run_main(["restore", self.backup, "--yes"])
        self.assertEqual(code, 0, out)
        aside = [
            f
            for f in self.home_files()
            if ".before-restore-" in f and f.endswith(".sqlite")
        ]
        self.assertEqual(len(aside), 1, self.home_files())
        self.assertRegex(
            aside[0], r"^kraken-history\.before-restore-\d{8}-\d{6}\.sqlite$"
        )
        self.assertEqual(
            m1_count(os.path.join(self.home, aside[0])), 42
        )  # the old candles, whole
        self.assertEqual(m1_count(self.dest), 500)  # the backup's

    def test_the_aside_name_carries_the_berlin_date_and_time(self):
        make_history(self.dest, coin="ETH", n=1)
        got = tool.restore(
            self.backup,
            ask=lambda q: True,
            log=lambda m: None,
            now_ms=utc(2026, 12, 8, 13, 5, 9),
        )
        self.assertEqual(
            [os.path.basename(p) for p in got["aside"]],
            ["kraken-history.before-restore-20261208-140509.sqlite"],
        )

    def test_old_files_with_candles_stay_on_n_and_without_a_terminal(self):
        make_history(self.dest, coin="ETH", n=42)
        before = self.home_files()
        for stdin in ("n\n", "", "yes please\n"):
            code, out = self.run_main(["restore", self.backup], stdin=stdin)
            self.assertEqual(code, 1, out)
            self.assertIn("the answer was not y. Nothing was moved", out)
            self.assertEqual(self.home_files(), before)
            self.assertEqual(m1_count(self.dest), 42)
        code, out = self.run_main(["restore", self.backup], stdin="y\n")
        self.assertEqual(code, 0, out)
        self.assertEqual(m1_count(self.dest), 500)

    def test_old_files_without_candles_move_aside_without_a_question(self):
        K.History(
            self.dest
        ).close()  # an empty history, as a server that opened it once leaves it
        asked = []
        tool.restore(self.backup, ask=lambda q: asked.append(q), log=lambda m: None)
        self.assertEqual(asked, [])
        self.assertEqual(m1_count(self.dest), 500)
        self.assertEqual(
            len([f for f in self.home_files() if ".before-restore-" in f]), 1
        )

    def test_the_wal_and_shm_files_move_with_the_main_file(self):
        # a history whose last writes are still in its write ahead log: the three files are copied while it is open
        src = os.path.join(self.dir, "open", "kraken-history.sqlite")
        h = K.History(src)
        h.db.execute("PRAGMA wal_autocheckpoint=0")
        h.insert_m1("ETH", [(T0 + i * MIN, 1, 1, 1, 1, 1, 1) for i in range(30)])
        h.add_span("ETH", "trades", T0, T0 + 30 * MIN)
        for s in ("", "-wal", "-shm"):
            shutil.copyfile(src + s, self.dest + s)
        h.close()
        self.assertGreater(os.path.getsize(self.dest + "-wal"), 0)
        got = tool.restore(self.backup, ask=lambda q: True, log=lambda m: None)
        aside = got["aside"]
        self.assertEqual([p[len(aside[0]) :] for p in aside], ["", "-wal", "-shm"])
        for p in aside:
            self.assertTrue(os.path.exists(p), p)
        self.assertFalse(os.path.exists(self.dest + "-wal"))
        self.assertFalse(os.path.exists(self.dest + "-shm"))
        self.assertEqual(
            m1_count(aside[0]), 30
        )  # the moved three open together: the log's candles are there
        self.assertEqual(m1_count(self.dest), 500)

    def assert_refused(self, src, words):
        before = self.home_files()
        sizes = {f: os.path.getsize(os.path.join(self.home, f)) for f in before}
        code, out = self.run_main(["restore", src, "--yes"])
        self.assertEqual(code, 1, out)
        self.assertIn(words, out)
        self.assertEqual(self.home_files(), before)
        self.assertEqual(
            {f: os.path.getsize(os.path.join(self.home, f)) for f in before}, sizes
        )
        return out

    def test_a_broken_backup_is_refused_and_nothing_moves(self):
        make_history(self.dest, coin="ETH", n=42)
        broken = os.path.join(self.dir, "broken.sqlite")
        shutil.copyfile(self.backup, broken)
        with open(
            broken, "r+b"
        ) as f:  # the first page stays, every later one is garbage
            size = os.path.getsize(broken)
            f.seek(4096)
            f.write(b"\x07" * (size - 4096))
        self.assert_refused(broken, "no restore:")
        # a quieter break: its candles and its ranges read, only the table of the higher candles is garbage. Only SQLite's
        # own check finds it.
        quiet = os.path.join(self.dir, "quiet.sqlite")
        shutil.copyfile(self.backup, quiet)
        c = sqlite3.connect(quiet)
        page = c.execute("PRAGMA page_size").fetchone()[0]
        root = c.execute(
            "SELECT rootpage FROM sqlite_master WHERE name='agg'"
        ).fetchone()[0]
        c.close()
        with open(quiet, "r+b") as f:
            f.seek((root - 1) * page)
            f.write(b"\x07" * page)
        self.assertEqual(tool.holds_candles(quiet), True)
        self.assertIn(
            "failed SQLite's check", self.assert_refused(quiet, "no restore:")
        )
        notdb = os.path.join(self.dir, "notes.txt")
        with open(notdb, "wb") as f:
            f.write(b"not a database at all" * 500)
        self.assert_refused(notdb, "no restore:")
        self.assertEqual(m1_count(self.dest), 42)

    def test_an_empty_backup_is_refused(self):
        empty = os.path.join(self.dir, "empty.sqlite")
        K.History(empty).close()
        self.assert_refused(empty, "holds no candles")
        self.assertFalse(os.path.exists(self.dest))

    def test_a_held_lock_refuses_with_one_line_saying_to_stop_the_desk(self):
        make_history(self.dest, coin="ETH", n=42)
        for suffix in (".keeper.lock", ".first-load.lock"):
            held = history_keeper.take_lock(self.dest + suffix)
            try:
                out = self.assert_refused(self.backup, "Stop the desk first")
                self.assertEqual(len(out.strip().splitlines()), 1)
            finally:
                held.close()
        self.assertEqual(m1_count(self.dest), 42)

    def test_a_copy_that_fails_its_second_check_moves_nothing_and_leaves_no_part(self):
        make_history(self.dest, coin="ETH", n=42)
        real = tool.check_history_file
        calls = []

        def check(path):
            calls.append(path)
            return ("it is broken", None) if path.endswith(".part") else real(path)

        before = self.home_files()
        with mock.patch.object(tool, "check_history_file", check):
            with self.assertRaises(tool.Refused):
                tool.restore(self.backup, ask=lambda q: True, log=lambda m: None)
        self.assertEqual([p.endswith(".part") for p in calls], [False, True])
        self.assertEqual(self.home_files(), before)
        self.assertEqual(m1_count(self.dest), 42)

    def test_a_move_that_fails_half_way_puts_the_moved_files_back(self):
        # Windows refuses to move a file another program holds open: the main file moved, its -wal did not
        make_history(self.dest, coin="ETH", n=42)
        for s in ("-wal", "-shm"):
            with open(self.dest + s, "wb"):
                pass
        before = self.home_files()
        real = os.rename

        def rename(a, b):
            if a.endswith("-wal"):
                raise PermissionError("held open by another program")
            return real(a, b)

        with mock.patch.object(tool.os, "rename", rename):
            with self.assertRaises(tool.Refused) as e:
                tool.restore(self.backup, ask=lambda q: True, log=lambda m: None)
        self.assertIn("stop the desk first", str(e.exception))
        self.assertEqual(self.home_files(), before)
        self.assertEqual(m1_count(self.dest), 42)

    def test_a_copy_that_cannot_take_the_place_puts_the_old_files_back(self):
        make_history(self.dest, coin="ETH", n=42)
        before = self.home_files()
        real = os.rename

        def rename(a, b):
            if a.endswith(".part"):
                raise PermissionError("a scanner holds the copy open")
            return real(a, b)

        with mock.patch.object(tool.os, "rename", rename):
            with self.assertRaises(tool.Refused) as e:
                tool.restore(self.backup, ask=lambda q: True, log=lambda m: None)
        self.assertIn("could not take the history's place", str(e.exception))
        self.assertEqual(self.home_files(), before)
        self.assertEqual(m1_count(self.dest), 42)

    def test_the_backup_is_never_its_own_target(self):
        shutil.copyfile(self.backup, self.dest)
        out = self.assert_refused(self.dest, "is the history itself")
        self.assertIn("no restore", out)

    def test_the_keeper_closes_the_gap_from_the_backups_end(self):
        tool.restore(self.backup, ask=lambda q: True, log=lambda m: None)
        h = K.History(self.dest)
        try:
            end = T0 + 500 * MIN
            now = end + 40 * MIN
            asked = []

            def ohlc(
                pair, iv, since
            ):  # Kraken's last minutes, from before the backup's end to now
                asked.append(since * 1000)
                return [
                    [(end - 5 * MIN) // 1000 + 60 * i, "2", "2", "2", "2", "1", "1", 1]
                    for i in range(45)
                ]

            k = history_keeper.Keeper(h, coins=["BTC"], ohlc=ohlc, pause=0)
            with mock.patch.object(k, "now_ms", return_value=now):
                self.assertEqual(k.step("BTC"), "topped-up")
            self.assertEqual(asked, [end - MIN])  # asked from where the backup ends
            self.assertEqual(h.covered_until("BTC"), now)
            self.assertEqual(len(h.rows("BTC", "1m", T0, now)), 540)
        finally:
            h.close()


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


class ARunningServerServesTheRestoredHistory(unittest.TestCase):
    """The probe: a server on a free port with its own data, its own history path and no background work. It serves no stored
    candle before the restore and the backup's candles after it, with no restart."""

    def test_a_probe_server_serves_the_restored_candles_with_no_restart(self):
        d = tempfile.mkdtemp(prefix="lane-restore-probe-")
        proc = None
        try:
            backup = K.backup(
                os.path.join(d, "backups"),
                src=make_history(os.path.join(d, "source", "h.sqlite")),
                log=lambda m: None,
            )
            dest = os.path.join(d, "home", "kraken-history.sqlite")
            env = {k: v for k, v in os.environ.items() if k != "NEXUS_HISTORY"}
            env.update(
                NEXUS_KRAKEN_DB=dest,
                NEXUS_WARM="0",
                NEXUS_TRAY="0",
                NEXUS_FIRST_LOAD="0",
                NEXUS_NOTIFY="0",
                NEXUS_NTFY_TOPIC="",
                NEXUS_KEEP_AWAKE="0",
                NEXUS_DEV_RELOAD="0",
                NEXUS_SUPERVISE="0",
                NEXUS_JOURNAL_DIR=os.path.join(d, "data"),
                NEXUS_MAP_DB=os.path.join(d, "map.sqlite"),
                NEXUS_JOBS_DIR=os.path.join(d, "jobs"),
                NEXUS_SETUPS_FILE=os.path.join(d, "setups.json"),
                # and never Kraken: a call that tried would reach a closed port
                HTTPS_PROXY="http://127.0.0.1:9",
                HTTP_PROXY="http://127.0.0.1:9",
                NO_PROXY="127.0.0.1,localhost",
            )
            port = free_port()
            log = open(os.path.join(d, "server.log"), "wb")
            proc = subprocess.Popen(
                [sys.executable, SERVER_PATH, str(port)],
                env=env,
                stdout=log,
                stderr=subprocess.STDOUT,
            )
            log.close()
            url = f"http://127.0.0.1:{port}/api/candles?coin=BTC&tf=1m&from={T0}&to={T0 + 499 * MIN}&fetch=0&forming=0"

            def ask():
                with urllib.request.urlopen(url, timeout=10) as r:
                    return json.loads(r.read())

            got, until = None, time.time() + 60
            while got is None and time.time() < until:
                try:
                    got = ask()
                except OSError:
                    self.assertIsNone(proc.poll(), "the probe server ended")
                    time.sleep(0.3)
            self.assertIsNotNone(got, "the probe server never answered")
            self.assertEqual(got.get("candles") or [], [])
            self.assertFalse(os.path.exists(dest))

            out = subprocess.run(
                [sys.executable, TOOL_PATH, "restore", backup, "--yes"],
                env=env,
                capture_output=True,
                text=True,
                timeout=120,
            )
            self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
            self.assertIn("restore done", out.stdout)

            n, until = (
                0,
                time.time() + 40,
            )  # the store looks for a history again at most every 10 s
            while n < 500 and time.time() < until:
                n = len(ask().get("candles") or [])
                if n < 500:
                    time.sleep(0.5)
            self.assertEqual(n, 500)
            self.assertIsNone(proc.poll(), "the probe server restarted or ended")
        finally:
            if proc is not None and proc.poll() is None:
                proc.kill()  # stopped by its pid
                proc.wait(timeout=30)
            shutil.rmtree(d, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
