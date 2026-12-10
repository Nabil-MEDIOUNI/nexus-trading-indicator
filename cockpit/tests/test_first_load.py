"""The first load of the history as one job (tools/first_load.py, PLATFORM-READY.md blocks D and F), against a made-up
Kraken on a local port (fake_kraken.py), into temporary files. Never the real Kraken, never the real history.

The proof of block D: the job loads three markets from zero. It is killed for real (the process ends at once, nothing is
committed after) at each of the four points of the load, and once inside the map, then run again. Each time the minutes,
the higher candles and the map equal a run with no stop. The proof of block F: the job and the commands of today
(`kraken_history.py import` then `fill`) store the same candles, and the job's time and the old time are printed."""

import contextlib
import importlib.util
import io
import json
import logging
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from unittest import mock
from concurrent.futures import ThreadPoolExecutor

import test_server  # noqa: F401  (first: the temporary data folder)
import desk_status
import fake_kraken
import first_load_state as S
import history_keeper
import kraken_history as K

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.normpath(os.path.join(HERE, "..", "server"))
TOOLS = os.path.normpath(os.path.join(HERE, "..", "tools"))
COINS = ",".join(fake_kraken.COINS)


def load_tool(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(TOOLS, file))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


FL = load_tool("first_load_tool", "first_load.py")

# The job in a process of its own, turned to the fake Kraken. DIE_AT names where the process ends at once (os._exit: no
# finally, no commit, as a closed lid or a killed process).
RUNNER = r"""
import os, sys
sys.path.insert(0, os.environ["SERVER_DIR"])
import importlib.util
spec = importlib.util.spec_from_file_location("first_load_job", os.environ["TOOL"])
fl = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fl)
import kraken_history as K
base = os.environ["FAKE_KRAKEN"]
K.ARCHIVE_BASE, K.API, K.FUTURES_API = base + "/archive", base + "/0/public", base + "/futures"
fl.PAUSE, fl.SLICE_CALLS = 0, 2
fl.WHOLE_BYTES = 0  # the free space has tests of its own
die = os.environ.get("DIE_AT", "")

def dead():
    os._exit(9)

if die == "after-minutes":  # ETH's minutes from the full archive are stored and covered, its higher candles are not
    orig = K.History.import_archive_member
    def f(self, coin, *a, **k):
        r = orig(self, coin, *a, **k)
        if coin == "ETH":
            dead()
        return r
    K.History.import_archive_member = f
elif die == "inside-higher":  # ETH's 5m, 15m and 1h are built, its 4h to 1M are not
    orig = K.History.rebuild_agg
    def f(self, coin, frm=None, tfs=K.AGG_TFS):
        if coin == "ETH" and frm is None and tuple(tfs) == K.AGG_TFS:
            orig(self, coin, frm=frm, tfs=tfs[:3])
            dead()
        return orig(self, coin, frm=frm, tfs=tfs)
    K.History.rebuild_agg = f
elif die == "after-quarter":  # BTC's quarter is stored, its higher candles are not
    orig = K.History.import_archive_member
    def f(self, coin, *a, **k):
        r = orig(self, coin, *a, **k)
        if coin == "BTC" and k.get("start_ms"):
            dead()
        return r
    K.History.import_archive_member = f
elif die == "inside-slice":  # ETH's second slice: one page stored, the slice's higher candles not built
    orig = K.fetch_trades
    n = [0]
    def f(pair, since_ns, timeout=30):
        r = orig(pair, since_ns, timeout)
        if pair == "ETHUSD":
            n[0] += 1
            if n[0] == 4:
                dead()
        return r
    K.fetch_trades = f
elif die == "inside-repair":  # ETH's short day: its minutes repaired and stored, its higher candles not built
    import calendar
    day = calendar.timegm((2026, 6, 30, 0, 0, 0)) * 1000
    orig = K.History.rebuild_agg
    def f(self, coin, frm=None, tfs=K.AGG_TFS):
        if coin == "ETH" and frm == day:
            dead()
        return orig(self, coin, frm=frm, tfs=tfs)
    K.History.rebuild_agg = f
elif die == "pause-in-trades":  # the trader pauses while ETH's trades come in
    orig = K.fetch_trades
    n = [0]
    def f(pair, since_ns, timeout=30):
        r = orig(pair, since_ns, timeout)
        if pair == "ETHUSD":
            n[0] += 1
            if n[0] == 2:
                import first_load_state, time
                open(first_load_state.pause_path(), "w").close()
                time.sleep(2.5)  # the job reads the pause within a second
        return r
    K.fetch_trades = f
elif die == "pause-in-map":  # the trader pauses while ETH's map is built, a build that would take a minute
    orig = fl.map_command
    def f(coin, full=True):
        if coin == "ETH":
            import first_load_state
            open(first_load_state.pause_path(), "w").close()
            return [sys.executable, "-c", "import time; time.sleep(60)"]
        return orig(coin, full)
    fl.map_command = f
elif die == "inside-map":  # BTC's map is built, ETH's build is under way
    orig = fl.map_command
    def f(coin, full=True):
        if coin == "ETH":
            dead()
        return orig(coin, full)
    fl.map_command = f
sys.exit(fl.main(["run", os.environ["COINS"]]))
"""


def read_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def read_text(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def table(path, q):
    c = sqlite3.connect(path)
    try:
        return c.execute(q).fetchall()
    finally:
        c.close()


def candles(path):
    return (
        table(path, "SELECT * FROM m1 ORDER BY pair, t"),
        table(path, "SELECT * FROM agg ORDER BY pair, tf, t"),
    )


def the_map(path):
    return (
        table(
            path,
            "SELECT coin, tf, id, layer, kind, drawn_at, known_at, data FROM events ORDER BY coin, tf, id",
        ),
        table(path, "SELECT * FROM series ORDER BY coin, tf, t"),
        table(path, "SELECT coin, tf, version, to_t FROM built ORDER BY coin, tf"),
    )


class Case(unittest.TestCase):
    def folder(self):
        d = tempfile.mkdtemp(prefix="nexus-first-load-")
        self.addCleanup(shutil.rmtree, d, True)
        return d

    def env(self, d, **more):
        """A process's world: every file in its own temporary folder."""
        return {
            **os.environ,
            "NEXUS_KRAKEN_DB": os.path.join(d, "history.sqlite"),
            "NEXUS_MAP_DB": os.path.join(d, "map.sqlite"),
            "NEXUS_JOBS_DIR": os.path.join(d, "jobs"),
            "NEXUS_LOG_DIR": os.path.join(d, "logs"),
            "NEXUS_KEEP_AWAKE": "0",
            "NO_PROXY": "127.0.0.1,localhost",
            **more,
        }

    @contextlib.contextmanager
    def world(self, d):
        """The same, in this process."""
        keys = (
            "NEXUS_KRAKEN_DB",
            "NEXUS_MAP_DB",
            "NEXUS_JOBS_DIR",
            "NEXUS_LOG_DIR",
            "NEXUS_KEEP_AWAKE",
        )
        old = {k: os.environ.get(k) for k in keys}
        os.environ.update({k: v for k, v in self.env(d).items() if k in keys})
        S._cache.update(at=-1e18)
        try:
            yield
        finally:
            for k, v in old.items():
                if v is None:
                    os.environ.pop(k, None)
                else:
                    os.environ[k] = v
            S._cache.update(at=-1e18)


class StoppedAnywhereEqualsNoStop(Case):
    """Killed at each of the four points of the load, and inside the map, then run again: the same candles and map."""

    @classmethod
    def setUpClass(cls):
        cls.fake = fake_kraken.FakeKraken()

    @classmethod
    def tearDownClass(cls):
        cls.fake.close()

    def run_job(self, d, die=""):
        env = self.env(
            d,
            SERVER_DIR=SERVER,
            TOOL=os.path.join(TOOLS, "first_load.py"),
            FAKE_KRAKEN=self.fake.base,
            COINS=COINS,
            DIE_AT=die,
        )
        r = subprocess.run(
            [sys.executable, "-c", RUNNER],
            env=env,
            capture_output=True,
            text=True,
            timeout=300,
        )
        return r

    def day_volume(self, d, coin, day):
        return table(
            os.path.join(d, "history.sqlite"),
            f"SELECT v FROM agg WHERE pair='{coin}' AND tf='1d' AND t={day}",
        )[0][0]

    def finished(self, d):
        r = self.run_job(d)
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        return d

    def test_each_stop_then_a_run_again_equals_a_run_with_no_stop(self):
        t0 = time.time()
        ref = self.finished(self.folder())
        took_ref = time.time() - t0
        want = candles(os.path.join(ref, "history.sqlite"))
        want_map = the_map(os.path.join(ref, "map.sqlite"))
        self.assertEqual(
            {r[0] for r in want[0]}, set(fake_kraken.COINS), "three markets loaded"
        )
        self.assertEqual(
            {r[0] for r in want[1]}, set(fake_kraken.COINS), "with their higher candles"
        )
        self.assertTrue(want_map[0], "a map with events")
        day = self.fake.short_day
        kraken_day = float(self.fake.ohlc("ETHUSD", 1440)["result"]["ETHUSD"][0][6])
        self.assertAlmostEqual(
            self.day_volume(ref, "ETH", day),
            kraken_day,
            places=6,
            msg="the archive's short day equals Kraken's own daily candle",
        )
        self.assertIn(
            "ETH: checked against Kraken's own candles, 1 differed, 1 repaired",
            read_text(os.path.join(ref, "logs", "first-load.log")),
        )
        self.assertEqual({r[0] for r in want_map[2]}, set(fake_kraken.COINS))
        points = (
            "after-minutes",
            "inside-higher",
            "after-quarter",
            "inside-slice",
            "inside-repair",
            "inside-map",
        )

        def one(point):
            d = self.folder()
            t = time.time()
            killed = self.run_job(d, point)
            again = self.run_job(d)
            return point, d, killed, again, time.time() - t

        with ThreadPoolExecutor(len(points)) as ex:
            results = list(ex.map(one, points))
        for point, d, killed, again, took in results:
            with self.subTest(point=point):
                self.assertEqual(
                    killed.returncode,
                    9,
                    f"{point}: killed there\n{killed.stderr[-1500:]}",
                )
                self.assertEqual(again.returncode, 0, again.stderr[-2000:])
                path = os.path.join(d, "history.sqlite")
                got = candles(path)
                self.assertEqual(len(got[0]), len(want[0]), f"{point}: the minutes")
                self.assertEqual(got[0], want[0], f"{point}: the minutes")
                self.assertEqual(got[1], want[1], f"{point}: the higher candles")
                self.assertEqual(
                    the_map(os.path.join(d, "map.sqlite")),
                    want_map,
                    f"{point}: the map",
                )
                h = K.History(path)
                self.assertEqual(h.pending(), {}, f"{point}: nothing left to build")
                h.close()
                state = read_json(os.path.join(d, "jobs", "first-load.json"))
                self.assertEqual(state["state"], "done")
                self.assertTrue(all(m["done"] for m in state["markets"].values()))
                self.assertTrue(
                    os.path.exists(os.path.join(d, "logs", "first-load.log")),
                    "its own log",
                )
        print(
            f"\nfirst load, three made-up markets: a run with no stop {took_ref:.1f} s, "
            + ", ".join(
                f"{p} {t:.1f} s (killed and run again)" for p, _, _, _, t in results
            ),
            file=sys.stderr,
        )

    def test_a_pause_then_a_resume_equals_a_run_with_no_stop(self):
        ref = self.finished(self.folder())
        want = candles(os.path.join(ref, "history.sqlite"))
        want_map = the_map(os.path.join(ref, "map.sqlite"))
        for point in ("pause-in-trades", "pause-in-map"):
            with self.subTest(point=point):
                d = self.folder()
                t = time.time()
                paused = self.run_job(d, point)
                self.assertEqual(paused.returncode, 3, paused.stderr[-1500:])
                self.assertLess(
                    time.time() - t, 40, "paused at once, never after the map's minute"
                )
                state = read_json(os.path.join(d, "jobs", "first-load.json"))
                self.assertEqual(state["state"], "paused")
                left = (
                    set(fake_kraken.COINS) - set(state["mapped"])
                    if point == "pause-in-map"
                    else {c for c, m in state["markets"].items() if not m["done"]}
                )
                self.assertTrue(left, "paused before its end")
                with self.world(d):
                    self.assertIsNone(S.wanted(None), "nothing starts a paused job")
                    S.set_paused(False, starter=lambda: None)  # the trader resumes it
                again = self.run_job(d)
                self.assertEqual(again.returncode, 0, again.stderr[-2000:])
                got = candles(os.path.join(d, "history.sqlite"))
                self.assertEqual(got, want, f"{point}: the candles")
                self.assertEqual(
                    the_map(os.path.join(d, "map.sqlite")),
                    want_map,
                    f"{point}: the map",
                )

    def test_a_map_stopped_inside_goes_on_with_the_markets_left(self):
        d = self.folder()
        self.assertEqual(self.run_job(d, "inside-map").returncode, 9)
        state = read_json(os.path.join(d, "jobs", "first-load.json"))
        self.assertEqual(
            state["state"], "running", "killed: the file still says running"
        )
        # the state file is written at once and the next run reads it. The log is written by a thread, and a kill may
        # come before its last line (CI on Linux, 10 December 2026: "BTC: map built" was not in the log yet)
        self.assertEqual(state["mapped"], ["BTC"])
        log_before = read_text(os.path.join(d, "logs", "first-load.log"))
        again = self.run_job(d)
        self.assertEqual(again.returncode, 0, again.stderr[-2000:])
        log = read_text(os.path.join(d, "logs", "first-load.log"))[len(log_before) :]
        self.assertNotIn("BTC: map built", log, "a market built stays built")
        self.assertIn("ETH: map built", log)
        self.assertIn("GOLD: map built", log)
        state = read_json(os.path.join(d, "jobs", "first-load.json"))
        self.assertEqual(state["mapped"], ["BTC", "ETH", "GOLD"])


class TheSameCandlesAsTheCommandsOfToday(Case):
    """Block F: the job (markets side by side) and `import`, `fill` then `repair` (one after the other) store the same
    candles."""

    def test_the_job_and_import_then_fill_store_the_same_candles(self):
        fake = fake_kraken.FakeKraken()
        self.addCleanup(fake.close)
        tool = load_tool("kraken_history_tool_f", "kraken_history.py")
        old_base, old_api, old_fut = K.ARCHIVE_BASE, K.API, K.FUTURES_API
        old_defaults = K.RemoteParts.__init__.__defaults__
        fake.point()
        K.RemoteParts.__init__.__defaults__ = (K.ARCHIVE_BASE,) + old_defaults[1:]
        for url in (K.ARCHIVE_BASE, K.API, K.FUTURES_API):
            self.assertTrue(url.startswith("http://127.0.0.1:"), url)
        try:
            old_dir, new_dir = self.folder(), self.folder()
            h = K.History(os.path.join(old_dir, "history.sqlite"))
            t = time.time()
            with contextlib.redirect_stdout(io.StringIO()):
                tool.cmd_import(h, list(fake_kraken.COINS))
                tool.cmd_fill(h, list(fake_kraken.COINS))
                tool.cmd_repair(h, list(fake_kraken.COINS))
            took_old = time.time() - t
            h.close()
            with self.world(new_dir):
                said = []
                t = time.time()
                job = FL.Job(
                    list(fake_kraken.COINS),
                    log=lambda m, level=None: said.append(m),
                    map_cmd=lambda c, full=True: [sys.executable, "-c", ""],
                    disk=lambda p: shutil._ntuple_diskusage(10**12, 0, 10**12),
                )
                self.assertEqual(job.run(), 0, said)
                took_new = time.time() - t
            self.assertEqual(
                candles(os.path.join(new_dir, "history.sqlite")),
                candles(os.path.join(old_dir, "history.sqlite")),
            )
            print(
                f"\nthree made-up markets, one call a second each: import, fill and repair {took_old:.1f} s, "
                f"the job {took_new:.1f} s",
                file=sys.stderr,
            )
        finally:
            K.ARCHIVE_BASE, K.API, K.FUTURES_API = old_base, old_api, old_fut
            K.RemoteParts.__init__.__defaults__ = old_defaults


class KrakenFailsOnTheWay(Case):
    """Kraken's rate limit (its 429 and its own answer), a server error and an archive read that fails, on the way: the
    job waits, goes on from where the data ends and stores the same candles as a load where nothing failed."""

    def test_the_load_ends_with_the_same_candles_when_kraken_fails_on_the_way(self):
        fake = fake_kraken.FakeKraken()
        self.addCleanup(fake.close)
        old_base, old_api, old_fut = K.ARCHIVE_BASE, K.API, K.FUTURES_API
        old_defaults = K.RemoteParts.__init__.__defaults__
        fake.point()
        K.RemoteParts.__init__.__defaults__ = (K.ARCHIVE_BASE,) + old_defaults[1:]
        try:

            def load(d):
                said = []
                with self.world(d):
                    job = FL.Job(
                        list(fake_kraken.COINS),
                        log=lambda m, level=None: said.append(m),
                        map_cmd=lambda c, full=True: [sys.executable, "-c", ""],
                        disk=lambda p: shutil._ntuple_diskusage(10**12, 0, 10**12),
                        sleep=lambda s: None,
                    )
                    self.assertEqual(job.run(), 0, said)
                return candles(os.path.join(d, "history.sqlite")), said

            want, _ = load(self.folder())
            fake.failures = [
                ("/archive/", 503),
                ("/0/public/Trades", 429),
                ("/0/public/Trades", "limit"),
                ("/0/public/Trades", 503),
                ("/0/public/OHLC", "limit"),
                ("/futures/", 503),
            ]
            got, _ = load(self.folder())
            self.assertEqual(fake.failures, [], "every failure was given")
            self.assertEqual(got, want)
        finally:
            K.ARCHIVE_BASE, K.API, K.FUTURES_API = old_base, old_api, old_fut
            K.RemoteParts.__init__.__defaults__ = old_defaults


class Space(Case):
    """The free space before it begins and before each market: it stops with one clear line, and deletes nothing."""

    @classmethod
    def setUpClass(cls):
        cls.fake = fake_kraken.FakeKraken()
        cls.saved = (K.ARCHIVE_BASE, K.API, K.FUTURES_API, FL.PAUSE)
        cls.fake.point()
        FL.PAUSE = 0

    @classmethod
    def tearDownClass(cls):
        K.ARCHIVE_BASE, K.API, K.FUTURES_API, FL.PAUSE = cls.saved
        cls.fake.close()

    def setUp(self):
        # never the real Kraken: the class turned the addresses to the fake one
        for url in (K.ARCHIVE_BASE, K.API, K.FUTURES_API):
            self.assertTrue(url.startswith("http://127.0.0.1:"), url)

    def job(self, disk, said):
        return FL.Job(
            list(fake_kraken.COINS),
            log=lambda m, level=None: said.append(m),
            disk=disk,
            map_cmd=lambda c, full=True: [sys.executable, "-c", ""],
        )

    def test_too_little_room_stops_before_it_begins(self):
        d = self.folder()
        said = []
        with self.world(d):

            def small(p):
                return shutil._ntuple_diskusage(100 * 10**9, 99 * 10**9, 3 * 10**9)

            self.assertEqual(self.job(small, said).run(), 1)
            state = S.read(fresh=True)
        self.assertEqual(state["state"], "stopped")
        self.assertIn("disk", state["reason"])
        self.assertTrue(any("stopped" in s and "disk" in s for s in said), said)
        self.assertEqual(
            table(os.path.join(d, "history.sqlite"), "SELECT COUNT(*) FROM m1"), [(0,)]
        )

    def test_the_disk_filling_stops_it_before_the_next_market(self):
        d = self.folder()
        said, asked = [], [0]

        def disk(p):
            asked[0] += 1  # plenty at the start and for BTC, then nearly full
            free = 50 * 10**9 if asked[0] <= 2 else 1 * 10**9
            return shutil._ntuple_diskusage(100 * 10**9, 100 * 10**9 - free, free)

        with self.world(d):
            self.assertEqual(self.job(disk, said).run(), 1)
            state = S.read(fresh=True)
        self.assertEqual(state["state"], "stopped")
        self.assertIn("before ETH", state["reason"])
        pairs = {
            r[0]
            for r in table(
                os.path.join(d, "history.sqlite"), "SELECT DISTINCT pair FROM m1"
            )
        }
        self.assertEqual(pairs, {"BTC"})


class TheJobItself(Case):
    def test_it_keeps_windows_awake_while_it_runs_and_lets_go_at_the_end(self):
        calls = []
        real = FL.power.keep_awake
        FL.power.keep_awake = lambda on=True: calls.append(on) or on
        self.addCleanup(setattr, FL.power, "keep_awake", real)
        d = self.folder()
        with self.world(d):
            job = FL.Job(
                ["GOLD"],
                log=lambda m, level=None: None,
                disk=lambda p: shutil._ntuple_diskusage(10**12, 0, 10**12),
            )
            job.until_done = lambda step, fn: calls.append(
                step
            )  # no step runs: the wake and its end only
            self.assertEqual(job.run(), 0)
        self.assertEqual(calls[0], True)
        self.assertEqual(calls[-1], False)

    def test_one_job_at_a_time(self):
        d = self.folder()
        with self.world(d):
            held = history_keeper.take_lock(S.lock_path())
            self.addCleanup(held.close)
            self.assertTrue(S.running())
            said = []
            real = FL.LOCK_WAIT_S
            FL.LOCK_WAIT_S = 0.3
            try:
                self.assertEqual(
                    FL.Job(["GOLD"], log=lambda m, level=None: said.append(m)).run(), 2
                )
            finally:
                FL.LOCK_WAIT_S = real
        self.assertTrue(any("already runs" in s for s in said), said)
        held.close()
        with self.world(d):
            self.assertFalse(S.running())

    def test_every_step_of_the_job_has_its_words_on_the_status_line(self):
        # 2026-12-09: the repair step came in after the four of block D; a step with no words showed no step at all
        import history_state

        for step in desk_status.JOB_STEPS:
            with self.subTest(step=step):
                self.assertIn(step, history_state.STEP_NAME)
        self.assertIn("repair", desk_status.JOB_STEPS)

    def test_its_state_file_has_the_shape_of_the_desk_status(self):
        d = self.folder()
        with self.world(d):
            job = FL.Job(["BTC", "GOLD"], log=lambda m, level=None: None)
            job.set_step("trades")
            job.markets["BTC"].update(step="trades", reach=123)
            job.working("BTC")
            job.units["BTC"] = 0.5
            job.write()
            jobs = desk_status.read_jobs(os.path.join(d, "jobs"))
        self.assertEqual(len(jobs), 1)
        j = jobs[0]
        for k in (
            "job",
            "pid",
            "state",
            "step",
            "reason",
            "startedAt",
            "updatedAt",
            "done",
            "total",
            "current",
            "markets",
            "pace",
            "eta",
        ):
            self.assertIn(k, j)
        self.assertEqual(
            (j["job"], j["state"], j["step"], j["current"]),
            ("first-load", "running", "trades", "BTC"),
        )
        self.assertEqual(
            j["markets"]["BTC"], {"step": "trades", "reach": 123, "done": False}
        )
        self.assertEqual((j["done"], j["total"]), (0, 2))
        self.assertIsNone(j["pace"], "no pace before one is measured")
        self.assertIsNone(j["eta"], "no time left without a measured pace")

    def test_every_step_counts_every_market_a_futures_market_has_no_archive(self):
        # 2026-12-09, the walk of a fresh clone: the archives said "0 of 66 markets", then the trades "of 73"
        d = self.folder()
        with self.world(d):
            job = FL.Job(["BTC", "GOLD"], log=lambda m, level=None: None)
            job.h = K.History(os.path.join(d, "history.sqlite"))
            job.halt.set()  # no archive is read: the step only marks what it has nothing to do for
            try:
                job.set_step("archives")
                job.archives()
                j = job.write()
            finally:
                job.h.close()
        self.assertEqual(
            (j["done"], j["total"]), (1, 2), "GOLD, a futures market, is done"
        )

    def test_the_pace_comes_from_the_last_ten_minutes_and_the_time_left_only_from_it(
        self,
    ):
        now = [1_000_000.0]
        d = self.folder()
        with self.world(d):
            job = FL.Job(
                ["BTC", "ETH", "GOLD"],
                log=lambda m, level=None: None,
                clock=lambda: now[0],
            )
            job.set_step("trades")
            self.assertIsNone(job.write()["eta"])
            now[0] += 30 * 60  # half an hour with nothing done: still no pace
            self.assertIsNone(job.write()["pace"])
            job.units["BTC"] = 1
            now[0] += 5 * 60
            snap = job.write()  # one market in the last ten minutes' window
            self.assertIsNotNone(snap["pace"])
            self.assertEqual(snap["pace"]["over"], "the last ten minutes")
            per = snap["pace"]["perHour"]
            self.assertAlmostEqual(per, 1 / (10 * 60) * 3600, delta=1.0)
            left_h = (snap["eta"] / 1000 - now[0]) / 3600
            self.assertAlmostEqual(left_h, 2 / per, places=2)

    def test_the_maps_pace_is_read_over_the_whole_step(self):
        # one market of 11 minutes in a window of ten would swing the time left by hours
        now = [1_000_000.0]
        with self.world(self.folder()):
            job = FL.Job(
                ["A", "B", "C", "D"],
                log=lambda m, level=None: None,
                clock=lambda: now[0],
            )
            job.set_step("map")
            job.write()
            for coin in ("A", "B"):
                now[0] += 30 * 60
                job.units[coin] = 1
                job.write()
            now[0] += 15 * 60  # a quarter of an hour on C, nothing finished
            snap = job.write()
        self.assertEqual(snap["pace"]["over"], "the whole step")
        self.assertAlmostEqual(
            snap["pace"]["perHour"], 2 / 1.25, places=2
        )  # 2 markets in 75 minutes, not 0 in the last ten
        self.assertIsNotNone(snap["eta"])

    def test_a_market_of_years_weighs_more_than_one_of_months_in_the_time_left(self):
        # 2026-12-09: the map counted markets, so 12 of 73 said "a sixth done" while BTC's 12 years were still ahead
        with self.world(self.folder()):
            job = FL.Job(["BTC", "NEW"], log=lambda m, level=None: None)
            job.weights = {"BTC": 9.0, "NEW": 1.0}
            job.units = {"NEW": 1}
            self.assertAlmostEqual(
                job.work_done(), 0.2
            )  # a tenth of the work, of 2 markets
            job.units = {"BTC": 1}
            self.assertAlmostEqual(job.work_done(), 1.8)
            job.weights = {}
            self.assertAlmostEqual(
                job.work_done(), 1.0
            )  # the steps that load: each market the same

    def test_only_a_market_the_check_repaired_has_its_map_built_from_the_start(self):
        # 2026-12-09: a run on a full, checked history built all 73 maps from their first candle again
        calls = []
        with self.world(self.folder()):
            job = FL.Job(
                ["BTC", "ETH"],
                log=lambda m, level=None: None,
                map_cmd=lambda c, full=True: (
                    calls.append((c, full)) or [sys.executable, "-c", ""]
                ),
            )
            job.check_space = lambda coin: None
            job.repaired = ["ETH"]
            job.maps()
        self.assertEqual(calls, [("BTC", False), ("ETH", True)])
        self.assertNotIn("--full", FL.map_command("BTC", full=False))
        self.assertIn("--full", FL.map_command("BTC"))

    def test_a_run_that_kept_no_list_of_repairs_builds_every_map_left_from_the_start(
        self,
    ):
        # 2026-12-09: the trader's job, started on the code before, was resumed on the new one: it had checked every market
        # and kept no list of the repaired, so none of its maps left may be continued
        for prev, want in (
            ({"checked": ["BTC", "ETH"]}, [("BTC", True), ("ETH", True)]),
            (
                {"checked": ["BTC", "ETH"], "repaired": ["ETH"]},
                [("BTC", False), ("ETH", True)],
            ),
            ({}, [("BTC", False), ("ETH", False)]),
            # the run that did not know, restarted: it saved None, never an empty list, so the next one still does not know
            (
                {"checked": ["BTC", "ETH"], "repaired": None},
                [("BTC", True), ("ETH", True)],
            ),
        ):
            calls = []
            with self.world(self.folder()):
                job = FL.Job(
                    ["BTC", "ETH"],
                    log=lambda m, level=None: None,
                    map_cmd=lambda c, full=True, calls=calls: (
                        calls.append((c, full)) or [sys.executable, "-c", ""]
                    ),
                )
                job.check_space = lambda coin: None
                with mock.patch.object(
                    FL.S, "read", lambda fresh=False, p=prev: dict(p, markets={})
                ):
                    job.carry_over(mock.Mock(covered_until=lambda c: None))
                job.maps()
                if "checked" in prev and not isinstance(prev.get("repaired"), list):
                    self.assertIsNone(job.snapshot()["repaired"])
            self.assertEqual(calls, want, prev)

    def test_the_pace_is_logged_once_an_hour(self):
        now = [1_000_000.0]
        said = []
        d = self.folder()
        with self.world(d):
            job = FL.Job(
                ["BTC", "GOLD"],
                log=lambda m, level=None: said.append(m),
                clock=lambda: now[0],
            )
            job.set_step("trades")
            job.tick()
            now[0] += 30 * 60
            job.tick()
            self.assertEqual([s for s in said if s.startswith("pace:")], [])
            now[0] += 31 * 60
            job.tick()
            job.tick()
        lines = [s for s in said if s.startswith("pace:")]
        self.assertEqual(len(lines), 1, said)
        self.assertIn("0 of 2 markets", lines[0])

    def test_a_run_again_keeps_the_markets_and_maps_a_run_before_finished(self):
        d = self.folder()
        with self.world(d):
            h = K.History(os.path.join(d, "history.sqlite"))
            h.add_span("GOLD", "futures", 0, 60000)
            desk_status.write_job(
                {
                    "job": "first-load",
                    "state": "running",
                    "step": "map",
                    "markets": {
                        "GOLD": {"step": "map", "reach": 60000, "done": True},
                        "BTC": {"step": "trades", "reach": None, "done": True},
                    },  # done, but its history is gone
                    "mapped": ["GOLD", "BTC"],
                }
            )
            mdb = sqlite3.connect(os.path.join(d, "map.sqlite"))
            mdb.execute(
                "CREATE TABLE built (coin TEXT, tf TEXT, version TEXT, to_t INTEGER)"
            )
            mdb.execute("INSERT INTO built VALUES ('GOLD','1h','v',60000)")
            mdb.commit()
            mdb.close()
            job = FL.Job(["BTC", "GOLD"], log=lambda m, level=None: None)
            job.carry_over(h)
            # the map lost since (a history restored without it): the record of before is not trusted
            os.rename(
                os.path.join(d, "map.sqlite"), os.path.join(d, "map-aside.sqlite")
            )
            lost = FL.Job(["BTC", "GOLD"], log=lambda m, level=None: None)
            lost.carry_over(h)
            h.close()
        self.assertTrue(job.markets["GOLD"]["done"])
        self.assertFalse(
            job.markets["BTC"]["done"], "a market with no candle is loaded again"
        )
        self.assertEqual(job.mapped, ["GOLD"])
        self.assertEqual(
            lost.mapped, [], "a map that is gone is built again, never skipped for ever"
        )

    def test_npm_run_first_load_says_the_state_and_starts_the_job_when_it_does_not_run(
        self,
    ):
        d = self.folder()
        started = []
        real = S.start
        S.start = lambda *a, **k: started.append(1) or type("P", (), {"pid": 4242})()
        self.addCleanup(setattr, S, "start", real)
        with self.world(d):
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(FL.main([]), 0)
            self.assertIn("has not started", out.getvalue())
            self.assertIn("Started in the background", out.getvalue())
            self.assertEqual(started, [1])
            desk_status.write_job(
                {
                    "job": "first-load",
                    "state": "running",
                    "step": "trades",
                    "done": 3,
                    "total": 73,
                    "inWork": ["BTC"],
                    "markets": {},
                }
            )
            held = history_keeper.take_lock(S.lock_path())
            try:
                out = io.StringIO()
                with contextlib.redirect_stdout(out):
                    FL.main([])
            finally:
                held.close()
        self.assertIn("3 of 73 markets", out.getvalue())
        self.assertIn("runs already", out.getvalue())
        self.assertEqual(started, [1], "never a second job")


class TheServerAndTheJob(Case):
    def test_the_server_wants_the_job_without_a_history_a_market_with_no_candle_or_a_load_not_ended(
        self,
    ):
        d = self.folder()
        with self.world(d):
            self.assertIn("no history", S.wanted(None, state=None))
            h = K.History(os.path.join(d, "history.sqlite"))
            self.addCleanup(h.close)
            for c in K.PAIRS:
                h.add_span(c, "trades", 0, 60000)
            self.assertIsNone(S.wanted(h, state=None), "a whole history: no job")
            self.assertIn(
                "began", S.wanted(h, state={"state": "stopped", "markets": {}})
            )
            self.assertIsNone(
                S.wanted(h, state={"state": "paused"}), "paused by the trader"
            )
            self.assertIsNone(S.wanted(h, state={"state": "done", "markets": {}}))
            h2 = K.History(os.path.join(d, "h2.sqlite"))
            self.addCleanup(h2.close)
            h2.add_span("BTC", "trades", 0, 60000)
            self.assertIn("no candle yet", S.wanted(h2, state=None))
            done_all = {
                "state": "done",
                "markets": {c: {"done": True} for c in K.PAIRS},
            }
            self.assertIsNone(
                S.wanted(h2, state=done_all),
                "a market the job went through stays as it is",
            )

    def test_a_history_without_its_map_wants_the_job_and_the_desk_is_ready_only_when_all_is_in(
        self,
    ):
        # 2026-12-09, the trader: "the platform is only usable when all markets are ready"
        d = self.folder()
        with self.world(d):
            h = K.History(os.path.join(d, "history.sqlite"))
            self.addCleanup(h.close)
            for c in K.PAIRS:
                h.add_span(c, "trades", 0, 60000)
            # a history restored without its map
            self.assertIn("no market map yet", S.wanted(h, state=None, maps=set()))
            self.assertIn(
                "no market map yet",
                S.wanted(h, state=None, maps=set(list(K.PAIRS)[1:])),
            )
            self.assertIsNone(S.wanted(h, state=None, maps=set(K.PAIRS)))
            self.assertIsNone(
                S.wanted(h, state=None, maps=None),
                "a map not readable: nothing counts as missing",
            )
            self.assertEqual(S.built_maps(), set(), "no map file: no market mapped")
            with mock.patch.dict(
                os.environ,
                {"NEXUS_FIRST_LOAD": "1", "NEXUS_WARM": "1", "NEXUS_HISTORY": "1"},
            ):
                self.assertFalse(
                    S.desk_ready(None, state=None, maps=set()), "no history"
                )
                self.assertFalse(S.desk_ready(h, state=None, maps=set()), "no map")
                for st in ("running", "paused", "stopped"):
                    self.assertFalse(
                        S.desk_ready(h, state={"state": st}, maps=set(K.PAIRS)), st
                    )
                self.assertTrue(
                    S.desk_ready(
                        h, state={"state": "done", "markets": {}}, maps=set(K.PAIRS)
                    )
                )
                self.assertTrue(
                    S.desk_ready(h, state=None, maps=set(K.PAIRS)),
                    "a restored desk, whole",
                )
            with mock.patch.dict(os.environ, {"NEXUS_FIRST_LOAD": "0"}):
                self.assertTrue(
                    S.desk_ready(None, state=None, maps=set()), "a test server: ready"
                )
                self.assertFalse(
                    S.desk_ready(None, state={"state": "running"}),
                    "unless a load is under way",
                )

    def test_the_trader_pauses_a_job_that_does_not_run_and_resumes_it(self):
        d = self.folder()
        started = []
        with self.world(d):
            desk_status.write_job(
                {
                    "job": "first-load",
                    "state": "running",
                    "step": "trades",
                    "done": 3,
                    "total": 73,
                }
            )
            got = S.set_paused(True, now_ms=5000)
            self.assertEqual(got, {"paused": True, "running": False})
            state = S.read(fresh=True)
            self.assertEqual((state["state"], state["done"]), ("paused", 3))
            self.assertTrue(S.pause_asked())
            self.assertIsNone(S.wanted(None), "nothing starts a paused job")
            self.assertIsNone(S.ensure_started(None, starter=lambda: started.append(1)))
            old = S.enabled
            S.enabled = lambda: True
            try:
                S.set_paused(False, now_ms=6000, starter=lambda: started.append(1))
            finally:
                S.enabled = old
            self.assertFalse(S.pause_asked())
            self.assertEqual(S.read(fresh=True)["state"], "running")
            self.assertEqual(started, [1], "resumed: the job starts again")

    def test_a_done_load_is_never_paused(self):
        d = self.folder()
        with self.world(d):
            desk_status.write_job({"job": "first-load", "state": "done", "step": "map"})
            self.assertFalse(S.set_paused(True)["paused"])
            self.assertFalse(S.pause_asked())
            self.assertEqual(S.read(fresh=True)["state"], "done")

    def test_it_never_starts_in_a_test_or_on_a_probe(self):
        started = []
        for k in ("NEXUS_FIRST_LOAD", "NEXUS_WARM", "NEXUS_HISTORY"):
            with self.subTest(switch=k):
                old = os.environ.get(k)
                os.environ[k] = "0"
                try:
                    self.assertIsNone(
                        S.ensure_started(None, starter=lambda: started.append(k))
                    )
                finally:
                    if old is None:
                        os.environ.pop(k)
                    else:
                        os.environ[k] = old
        self.assertEqual(started, [])
        self.assertEqual(
            os.environ.get("NEXUS_FIRST_LOAD"),
            "0",
            "test_server.py turns it off for every test",
        )

    def test_it_starts_when_wanted_and_not_running(self):
        d = self.folder()
        said, started = [], []
        old = os.environ.pop("NEXUS_FIRST_LOAD")
        hist = os.environ.pop("NEXUS_HISTORY")
        try:
            with self.world(d):
                self.assertIn(
                    "no history",
                    S.ensure_started(
                        None, log=said.append, starter=lambda: started.append(1)
                    ),
                )
                held = history_keeper.take_lock(S.lock_path())
                try:
                    self.assertIsNone(
                        S.ensure_started(None, starter=lambda: started.append(2))
                    )
                finally:
                    held.close()
        finally:
            os.environ["NEXUS_FIRST_LOAD"], os.environ["NEXUS_HISTORY"] = old, hist
        self.assertEqual(started, [1])
        self.assertTrue(any("starts by itself" in s for s in said))

    def test_it_is_started_detached_and_outlives_what_started_it(self):
        d = self.folder()
        alive = os.path.join(d, "alive.txt")
        child = os.path.join(d, "child.py")
        with open(child, "w", encoding="utf-8") as f:
            f.write(
                "import os, sys, time\n"
                "time.sleep(2)\n"
                f"open({alive!r}, 'w').write(str(os.getpid()))\n"
            )
        parent = (
            "import os, sys\n"
            f"sys.path.insert(0, {SERVER!r})\n"
            "import first_load_state as S\n"
            f"p = S.start(cmd=[sys.executable, {child!r}])\n"
            "print(p.pid)\n"
        )
        t = time.time()
        r = subprocess.run(
            [sys.executable, "-c", parent],
            env=self.env(d),
            capture_output=True,
            text=True,
            timeout=60,
        )
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertLess(time.time() - t, 2, "the starter never waits for the job")
        self.assertFalse(os.path.exists(alive), "the starter ended first")
        for _ in range(100):
            if os.path.exists(alive):
                break
            time.sleep(0.1)
        self.assertTrue(
            os.path.exists(alive), "the job lived on after its starter ended"
        )
        with open(alive, encoding="utf-8") as f:
            self.assertEqual(f.read(), r.stdout.strip())

    def test_on_windows_it_is_detached_from_the_servers_console(self):
        seen = {}

        def popen(cmd, **kw):
            seen.update(kw, cmd=cmd)
            return type("P", (), {"pid": 1})()

        d = self.folder()
        with self.world(d):
            S.start(popen=popen)
        self.assertEqual(seen["cmd"][1:], [S.TOOL, "run"])
        self.assertEqual(seen["stdin"], subprocess.DEVNULL)
        if os.name == "nt":
            self.assertTrue(seen["creationflags"] & subprocess.DETACHED_PROCESS)
            self.assertTrue(seen["creationflags"] & subprocess.CREATE_NEW_PROCESS_GROUP)
        else:
            self.assertTrue(seen["start_new_session"])

    def test_while_the_job_runs_its_markets_not_finished_are_its_own(self):
        d = self.folder()
        with self.world(d):
            self.assertTrue(
                S.loaded("ETH"), "no job: every market is the keeper's, as before"
            )
            desk_status.write_job(
                {
                    "job": "first-load",
                    "state": "running",
                    "step": "trades",
                    "markets": {"BTC": {"done": True}, "ETH": {"done": False}},
                }
            )
            S._cache.update(at=-1e18)
            self.assertTrue(S.loaded("BTC"))
            self.assertFalse(S.loaded("ETH"))
            self.assertFalse(S.loaded("SOL"))
            self.assertTrue(S.in_progress())
            desk_status.write_job(
                {"job": "first-load", "state": "done", "step": "map", "markets": {}}
            )
            S._cache.update(at=-1e18)
            self.assertTrue(S.loaded("ETH"))
            self.assertFalse(S.in_progress())


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    unittest.main()


class AFailedTryIsSaid(Case):
    """2026-12-09: the map step failed again and again, and the page said "Map building: 0 of 73" the whole time. A failed
    try of a step is in the state file, with the time of the next one, and goes once the step goes on."""

    def test_a_failed_try_is_written_with_the_next_one_and_cleared_when_the_step_goes_on(
        self,
    ):
        with self.world(self.folder()):
            seen, tries = [], []
            job = FL.Job(["BTC"], log=lambda m, level=None: None, sleep=lambda s: None)
            job.write = lambda state="running", reason=None: seen.append(
                job.snapshot(state, reason)
            )

            def step():
                tries.append(1)
                if len(tries) == 1:
                    raise RuntimeError("BTC: the map build failed: exit 3")

            job.until_done("map", step)
            failed = [s["retry"] for s in seen if s["retry"]]
            self.assertEqual(len(failed), 1, seen)
            self.assertEqual(failed[0]["step"], "map")
            self.assertIn("exit 3", failed[0]["why"])
            self.assertEqual(failed[0]["next"] - failed[0]["at"], 30000)
            self.assertIsNone(job.snapshot()["retry"])
