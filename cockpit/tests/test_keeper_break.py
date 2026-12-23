"""The keeper after a break (server/history_keeper.py, PLATFORM-READY.md block G), piece by piece, against a made-up Kraken
on a local port that lives on the movable clock (fake_kraken_clock.py), into temporary files. Never the real Kraken, never
the real history: each test refuses to run unless Kraken's addresses are the fake one."""

import os
import shutil
import socket
import tempfile
import time
import unittest
import urllib.error

import test_server  # noqa: F401  (first: the temporary data folder)
import clock
import fake_kraken_clock as F
import history_keeper
import kraken_history as K

MIN = 60000
T = 1_796_126_400_000  # 2026-12-01 12:00 UTC
ROUND_AFTER = history_keeper.ROUND_AFTER_MS


class Case(unittest.TestCase):
    def setUp(self):
        self.fake = F.FakeKraken()
        self.saved = (K.API, K.FUTURES_API, K.ARCHIVE_BASE)
        self.fake.point()
        self.addCleanup(self.restore)
        # never the real Kraken
        for url in (K.API, K.FUTURES_API, K.ARCHIVE_BASE):
            self.assertTrue(url.startswith("http://127.0.0.1:"), url)
        self.dir = tempfile.mkdtemp(prefix="nexus-keeper-break-")
        self.h = K.History(os.path.join(self.dir, "history.sqlite"))
        self.said = []

    def restore(self):
        K.API, K.FUTURES_API, K.ARCHIVE_BASE = self.saved
        clock.reset()
        self.fake.close()
        self.h.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def covered(self, coin, to, frm=None):
        """A market whose candles reach `to`, from `frm` (a day before by default), as Kraken's trades made them."""
        frm = to - 1440 * MIN if frm is None else frm
        rows = F.truth(K.PAIRS[coin], frm, to)
        self.h.insert_m1(coin, rows)
        self.h.add_span(coin, "trades", frm, to)
        self.h.rebuild_agg(coin, frm=frm)

    def keeper(self, coins, **kw):
        kw.setdefault("pause", 0)
        kw.setdefault("pause_between", 0)
        kw.setdefault("audit", lambda *a, **k: [])
        return history_keeper.Keeper(self.h, coins=coins, log=self.said.append, **kw)


class RoundsFollowTheMinute(Case):
    """A round starts a moment after each minute closes on Kraken's clock (2026-12-15: a fixed minute after each round drifted
    across the minute, and a 5m candle that closed just after its market was read came 44 to 70 s late)."""

    def test_the_next_round_starts_two_seconds_after_the_next_minute(self):
        k = self.keeper(["BTC"])
        # a round that started at 12:00:02 and ended at 12:00:12 waits to 12:01:02
        self.assertEqual(k.round_wait(T + 2000, T + 12000), 50.0)
        # one that started at 12:00:58 and ended at 12:01:09: minute 12:00 closed meanwhile, the next round at once
        self.assertEqual(k.round_wait(T + 58000, T + MIN + 9000), 0.0)
        # one that ended at 12:01:01, before 12:01:02: it waits a second
        self.assertEqual(k.round_wait(T + 50000, T + MIN + 1000), 1.0)

    def test_a_candle_that_closes_is_read_within_seconds_whatever_the_rounds_take(self):
        k = self.keeper(["BTC"])
        for took in (3000, 9000, 17000, 31000, 52000):
            started = T + 2000
            for _ in range(30):  # rounds of the same length, back to back
                ended = started + took
                started = ended + int(k.round_wait(started, ended) * 1000)
                # every round starts within the round's length plus 2 s of a minute's close
                self.assertLessEqual(
                    (started - ROUND_AFTER) % MIN, 0 if took < MIN - 2000 else took
                )


class KrakensClockDecides(Case):
    """A laptop clock 20 s ahead of Kraken's stores no open minute: Kraken's Time says which minute is closed."""

    def test_a_laptop_clock_twenty_seconds_ahead_stores_no_open_minute(self):
        pair = K.PAIRS["BTC"]
        # a minute with three trades: at 12:00:45 Kraken's time, its third trade (at 51 s) has not happened yet
        m = next(
            T + i * MIN
            for i in range(1000)
            if len(F.minute_trades(pair, T + i * MIN)) == 3
        )
        kraken = m + 45000
        laptop = kraken + 20000  # the laptop's clock: in the next minute already
        self.covered("BTC", m - 30 * MIN)
        real = time.time
        time.time = lambda: (
            laptop / 1000
        )  # the laptop's clock, as the keeper read it before
        try:
            clock.set(
                at=kraken, speed=0
            )  # Kraken's own time (the fake answers from it)
            k = self.keeper(["BTC"])
            k.wall = lambda: int(time.time() * 1000)
            k.read_clock()
            self.assertEqual(k.step("BTC"), "topped-up")
        finally:
            time.time = real
        self.assertEqual(
            self.h.covered_until("BTC"), m, "the open minute is not covered"
        )
        self.assertEqual(self.h.rows("BTC", "1m", m, m + MIN), [], "nor stored")
        self.assertTrue(
            any("20 s ahead of Kraken's" in s for s in self.said), self.said
        )
        # once Kraken's time has passed its end, the minute is stored whole
        clock.set(at=m + MIN + 2000, speed=0)
        k.wall = lambda: clock.now_ms() + 20000
        self.assertEqual(k.step("BTC"), "topped-up")
        want = F.truth(pair, m, m + MIN)[0]
        got = self.h.rows("BTC", "1m", m, m)[0]
        self.assertEqual(got, [want[0], *want[1:6]])

    def test_the_offset_is_read_on_the_early_side(self):
        clock.set(at=T + 999, speed=0)
        k = self.keeper(["BTC"], wall=lambda: T + 999)
        self.assertEqual(
            k.read_clock(), -999
        )  # Kraken said 12:00:00: never ahead of it
        self.assertLessEqual(k.now_ms(), T + 999)


class DoNotAskWhatCannotAnswer(Case):
    """A market whose candles end more than 12 hours back is not asked for Kraken's candles, and no pause follows a market
    that asked nothing."""

    def test_a_market_far_behind_is_never_asked_for_candles_and_waits_without_a_pause(
        self,
    ):
        clock.set(at=T, speed=0)
        near, far = ["BTC", "ETH"], ["ADA", "ALGO", "ATOM", "AVAX"]
        for c in near:
            self.covered(c, T - 30 * MIN)
        for c in far:
            self.covered(c, T - 2 * 1440 * MIN)
        k = self.keeper(near + far, workers=1, pause_between=0.25, slice_calls=1)
        k.wall = clock.now_ms
        t0 = time.monotonic()
        out = dict(k.one_round())
        took = time.monotonic() - t0
        for c in far:
            self.assertEqual(
                self.fake.calls.get(("/0/public/OHLC", K.PAIRS[c]), 0), 0, c
            )
        filled = [c for c in far if out[c] == "filled"]
        self.assertEqual(len(filled), 1, out)  # one worker: one slice this round
        self.assertEqual([out[c] for c in far if c not in filled], ["waiting"] * 3, out)
        # three markets asked (two top-ups, one slice), each followed by a pause of 0.25 s: the three that asked nothing
        # had none
        self.assertLess(took, 5 * 0.25, out)


class HisMarketsFirst(Case):
    """The markets with an open trade, then BTC, ETH and SOL, then the rest in turn, side by side."""

    def test_the_fills_go_to_his_markets_first_then_the_rest_in_turn(self):
        clock.set(at=T, speed=0)
        coins = ["AAVE", "ADA", "ALGO", "ATOM", "BTC", "ETH", "SOL", "AVAX"]
        for c in coins:
            self.covered(c, T - 2 * 1440 * MIN, frm=T - 3 * 1440 * MIN)
        k = self.keeper(
            coins, workers=2, slice_calls=1000, first=lambda: ["ATOM", "BTC"]
        )
        k.wall = clock.now_ms
        rounds = []
        for _ in range(4):
            out = k.one_round()
            rounds.append(sorted(c for c, did in out if did == "filled"))
        self.assertEqual(
            rounds,
            [["ATOM", "BTC"], ["ETH", "SOL"], ["AAVE", "ADA"], ["ALGO", "AVAX"]],
        )
        k.one_round()  # and the next round tops up the last two
        self.assertEqual(k.behind, set())

    def test_up_to_eight_markets_fill_side_by_side_one_call_a_second_each(self):
        clock.set(at=T, speed=0)
        coins = ["AAVE", "ADA", "ALGO", "ATOM", "AVAX", "BCH", "BNB", "BONK"]
        for c in coins:
            self.covered(c, T - 2 * 1440 * MIN, frm=T - 3 * 1440 * MIN)
        times = {}
        real = K.fetch_trades

        def trades(pair, since_ns, **kw):
            times.setdefault(pair, []).append(time.monotonic())
            return real(pair, since_ns, **kw)

        K.fetch_trades = trades
        try:
            k = self.keeper(coins, slice_calls=3, pause=0.3, pause_between=0.3)
            k.wall = clock.now_ms
            t0 = time.monotonic()
            out = dict(k.one_round())
            took = time.monotonic() - t0
        finally:
            K.fetch_trades = real
        self.assertEqual(set(out.values()), {"filled"}, out)
        self.assertEqual(len(times), 8)
        # one call a second each (here 0.3 s): never two calls of one market closer than its pause
        for pair, ts in times.items():
            self.assertEqual(len(ts), 3, pair)
            # Windows counts time in steps of about 16 ms, so a pause of 0.3 s can read 0.284 s
            self.assertTrue(all(b - a >= 0.27 for a, b in zip(ts, ts[1:])), (pair, ts))
        # side by side: eight slices of three calls in about the time of one (one after the other: 8 x 0.9 s)
        self.assertLess(took, 3.0, took)


class WaitForTheLine(Case):
    """After a start or a wake the first round waits until Kraken answers once. While it does not, the keeper says whose
    problem it is, once, and a round where every call failed is one event in the log."""

    def run_keeper(self, k):
        k.start()
        self.addCleanup(k.join, 5)
        self.addCleanup(k.stop)

    def test_no_market_is_asked_until_kraken_answers_once_and_it_is_said_once(self):
        clock.set(at=T, speed=60)
        coins = ["BTC", "ETH", "SOL", "ADA"]
        for c in coins:
            self.covered(c, T - 30 * MIN)
        self.fake.mode = "down"
        k = self.keeper(coins, scale=60, cycle=60)
        self.run_keeper(k)
        self.assertTrue(F.wait_for(lambda: self.fake.asked("/0/public/Time") >= 3, 10))
        self.assertEqual(
            self.fake.asked(), 0, "no candles asked while Kraken is silent"
        )
        facts = k.facts()
        self.assertEqual(facts["line"], "kraken")
        self.assertIsNotNone(facts["lineSince"])
        self.assertIsNone(
            facts["kraken"]["status"]
        )  # its status call does not answer either
        self.assertEqual(
            sum("Kraken does not answer since" in s for s in self.said), 1, self.said
        )
        self.fake.mode = "up"
        self.assertTrue(
            F.wait_for(lambda: k.facts()["history"]["state"] == "current", 20),
            k.facts(),
        )
        self.assertEqual(k.facts()["line"], "ok")
        self.assertTrue(any("Kraken answers again" in s for s in self.said))

    def test_a_maintenance_is_told_from_an_error(self):
        clock.set(at=T, speed=60)
        self.covered("BTC", T - 30 * MIN)
        self.fake.mode = "maintenance"
        k = self.keeper(["BTC"], scale=60)
        self.run_keeper(k)
        self.assertTrue(
            F.wait_for(lambda: k.facts()["kraken"]["status"] == "maintenance", 10)
        )
        self.assertEqual(k.facts()["line"], "kraken")
        self.assertTrue(any("Kraken is in maintenance since" in s for s in self.said))

    def test_no_internet_on_this_laptop_is_its_own_problem(self):
        clock.set(at=T, speed=60)
        self.covered("BTC", T - 30 * MIN)

        def no_line():
            raise urllib.error.URLError(socket.gaierror(11001, "getaddrinfo failed"))

        k = self.keeper(["BTC"], scale=60, kraken_time=no_line)
        self.run_keeper(k)
        self.assertTrue(F.wait_for(lambda: k.facts()["line"] == "offline", 10))
        self.assertTrue(
            any("this laptop has no internet since" in s for s in self.said), self.said
        )
        self.assertEqual(self.fake.asked("/0/public/SystemStatus"), 0)

    def test_whose_problem_a_failure_is(self):
        P = history_keeper.line_problem
        self.assertEqual(
            P(urllib.error.URLError(socket.gaierror(11001, "x"))), "offline"
        )
        self.assertEqual(P(OSError(10051, "unreachable")), "offline")
        self.assertEqual(P(urllib.error.URLError(ConnectionRefusedError())), "kraken")
        self.assertEqual(P(TimeoutError("timed out")), "kraken")
        self.assertEqual(P(RuntimeError("Kraken: EService:Unavailable")), "kraken")
        self.assertIsNone(P(RuntimeError("Kraken: EQuery:Unknown asset pair")))
        self.assertIsNone(P(K.RateLimited("Kraken: EGeneral:Too many requests")))
        try:
            try:
                raise urllib.error.URLError(socket.gaierror(11001, "x"))
            except OSError as e:
                raise RuntimeError(
                    "Kraken trades could not be read after 3 tries"
                ) from e
        except RuntimeError as e:
            self.assertEqual(P(e), "offline")

    def test_a_rate_limit_to_the_end_of_a_trades_read_slows_the_keeper_and_is_no_dead_line(
        self,
    ):
        import io
        import json

        class Answer(io.BytesIO):
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

        real = K.urllib.request.urlopen
        K.urllib.request.urlopen = lambda req, timeout=None: Answer(
            json.dumps({"error": ["EGeneral:Too many requests"]}).encode()
        )
        try:
            with self.assertRaises(K.RateLimited) as got:
                K.fetch_trades("XBTUSD", 0, tries=2, sleep=lambda s: None)
        finally:
            K.urllib.request.urlopen = real
        self.assertIsNone(history_keeper.line_problem(got.exception))
        k = self.keeper(["BTC"])
        self.assertEqual(k.failed("BTC", got.exception), 30)

    def test_a_round_where_every_call_failed_is_one_event(self):
        clock.set(at=T, speed=0)
        coins = [
            "BTC",
            "ETH",
            "SOL",
            "ADA",
            "ALGO",
            "ATOM",
            "AVAX",
            "BCH",
            "BNB",
            "BONK",
        ]
        for c in coins:
            self.covered(c, T - 30 * MIN)
        self.fake.mode = "down"
        k = self.keeper(coins, workers=2)
        k.wall = clock.now_ms
        k.one_round()
        failed = [s for s in self.said if "failed" in s or "does not answer" in s]
        self.assertEqual(len(failed), 1, self.said)
        self.assertLessEqual(self.fake.asked("/0/public/OHLC"), 2)  # the round stopped
        self.assertEqual(k.line_down[0], "kraken")

    def test_after_a_wake_the_first_round_waits_for_the_line(self):
        clock.set(at=T, speed=60)
        coins = ["BTC", "ETH"]
        for c in coins:
            self.covered(c, T - 30 * MIN)
        k = self.keeper(coins, scale=60, cycle=60)
        self.run_keeper(k)
        self.assertTrue(
            F.wait_for(lambda: k.facts()["history"]["state"] == "current", 10)
        )
        self.fake.mode = (
            "down"  # the lid closes, and the laptop wakes with no answer from Kraken
        )
        asked = self.fake.asked()
        clock.set(at=clock.now_ms() + 2 * 3600000)
        self.assertTrue(F.wait_for(lambda: k.woke is not None, 10))
        self.assertTrue(F.wait_for(lambda: k.facts()["line"] == "kraken", 10))
        time.sleep(0.5)
        self.assertLessEqual(self.fake.asked() - asked, 1, "nothing asked but the line")
        self.fake.mode = "up"
        self.assertTrue(
            F.wait_for(lambda: k.facts()["history"]["state"] == "current", 20),
            k.facts(),
        )


class EachMarketHasItsOwnState(Case):
    def test_current_or_behind_with_the_minute_its_candles_reach(self):
        clock.set(at=T, speed=0)
        self.covered("BTC", T - MIN)
        self.covered("ETH", T - 5 * 3600000)
        k = self.keeper(["BTC", "ETH", "SOL"], skip=lambda c: c == "SOL")
        k.wall = clock.now_ms
        f = k.facts()
        self.assertEqual(f["markets"]["BTC"], {"state": "current", "reach": T - MIN})
        self.assertEqual(
            f["markets"]["ETH"], {"state": "behind", "reach": T - 5 * 3600000}
        )
        self.assertEqual(f["markets"]["SOL"]["state"], "loading")
        self.assertEqual(f["history"]["state"], "behind")
        self.assertEqual(f["history"]["behind"], 1)
        self.assertEqual(f["history"]["left"], 5 * 3600000)

    def test_the_pace_of_the_last_ten_minutes_gives_the_time_left(self):
        p = history_keeper.Pace()
        self.assertIsNone(p.eta(0))
        p.add(0, 1000 * MIN)  # left to fetch
        p.add(30, 990 * MIN)
        self.assertIsNone(p.eta(30))  # less than a minute measured
        p.add(120, 960 * MIN)  # 40 minutes of history in 2 minutes
        self.assertEqual(p.eta(120), (120 + 960 * 3) * 1000)
        p.add(900, 0 + 900 * MIN)  # old samples leave the window
        self.assertEqual(p.samples[0][0], 120)

    def test_its_start_leaves_the_pending_candles_of_the_first_loads_markets_to_the_first_load(
        self,
    ):
        # 2026-12-09, the walk of a fresh clone: the keeper's start built BTC's higher candles while the first load
        # imported BTC, a second writer for one market
        clock.set(at=T, speed=0)
        k = self.keeper(["BTC", "ETH"], skip=lambda c: c == "BTC")
        self.h.insert_m1("BTC", [(T - 10 * MIN, 1, 1, 1, 1, 1, 1)])
        self.h.insert_m1("ETH", [(T - 10 * MIN, 1, 1, 1, 1, 1, 1)])
        k._halt.set()
        k.run()  # one start, no round
        self.assertEqual(list(self.h.pending()), ["BTC"])

    def test_the_running_keepers_facts_are_read_by_the_status(self):
        clock.set(at=T, speed=0)
        k = self.keeper(["BTC"])
        seen = []
        k.history.finish_pending = lambda log=None, skip=None: seen.append(
            (history_keeper.KEEPER is k, history_keeper.facts()["line"])
        )  # read while it runs
        k._halt.set()
        k.run()  # one start, no round
        self.assertEqual(seen, [(True, "ok")])
        self.assertIsNone(history_keeper.KEEPER, "a keeper that ended lets go")
        self.assertIsNone(history_keeper.facts())


class AfterMonthsAway(Case):
    """A long break is the same job. After months away the map's small steps wait, and once every market is current its
    map is built market by market with no cut (market_map.Refresher.run_full)."""

    def test_months_away_then_the_map_is_built_market_by_market_with_no_cut(self):
        clock.set(at=T, speed=0)
        self.covered("BTC", T - 40 * 86400000)
        clock.set(at=T, speed=600)
        k = self.keeper(["BTC"], scale=600, slice_calls=50)
        k.start()
        self.addCleanup(k.join, 5)
        self.addCleanup(k.stop)
        self.assertTrue(F.wait_for(lambda: k.rounds >= 1, 10))
        self.assertTrue(k.map_waits(), "the small steps wait while the months come in")
        self.assertEqual(k.take_map_full(), [])
        self.assertTrue(
            F.wait_for(lambda: k.facts()["history"]["state"] == "current", 60),
            k.facts(),
        )
        self.assertTrue(F.wait_for(lambda: not k.map_waits(), 10))
        self.assertEqual(k.take_map_full(), ["BTC"])
        self.assertEqual(k.take_map_full(), [], "once")

    def test_a_wake_after_months_is_a_long_break_and_a_short_one_is_not(self):
        clock.set(at=T, speed=60)
        self.covered("BTC", T - 30 * MIN)
        k = self.keeper(["BTC"], scale=60)
        k.start()
        self.addCleanup(k.join, 5)
        self.addCleanup(k.stop)
        self.assertTrue(F.wait_for(lambda: k.rounds >= 1, 10))
        self.assertFalse(k.map_waits())
        clock.set(at=clock.now_ms() + 2 * 86400000)
        self.assertTrue(F.wait_for(lambda: k.woke is not None, 10))
        self.assertFalse(k.map_waits(), "two days: the small steps follow")
        woke = k.woke
        clock.set(at=clock.now_ms() + 60 * 86400000)
        self.assertTrue(F.wait_for(lambda: k.woke is not woke, 10))
        self.assertTrue(k.map_waits(), "sixty days: the build with no cut follows")


class TheMapRefresher(unittest.TestCase):
    def test_the_build_with_no_cut_runs_market_by_market_and_the_small_step_waits(self):
        import market_map

        ran = []
        real = market_map.subprocess.run

        def run(cmd, **kw):
            ran.append((cmd, kw.get("timeout")))

            class R:
                returncode, stdout, stderr = 0, "", ""

            return R()

        full = [["BTC", "ETH"]]
        hold = [False]
        r = market_map.Refresher(
            "x",
            cmd=["build-map"],
            hold=lambda: hold[0],
            full=lambda: full.pop() if full else [],
            log=lambda m: None,
        )
        market_map.subprocess.run = run
        try:
            hold[0] = True
            self.assertFalse(r.run_once())  # a long break is caught up: no small step
            hold[0] = False
            self.assertTrue(r.run_once())
            self.assertEqual(
                ran,
                [
                    (["build-map", "--coins", "BTC"], None),
                    (["build-map", "--coins", "ETH"], None),
                ],
            )
            ran.clear()
            r.run_once()  # then the small steps again, with their cut
            self.assertEqual(ran, [(["build-map"], market_map.CUT_S)])
        finally:
            market_map.subprocess.run = real


class AMapOfAnotherVersion(unittest.TestCase):
    """2026-12-13: the map's version changed (a touch at the price takes a session line). Cut after 10 minutes, the small
    steps rebuilt 8 of 511 timeframes in 25 minutes, a cut run losing its unfinished timeframe. The markets built by another
    version are built market by market with no cut, as after a long break."""

    def test_the_markets_of_another_version_are_built_with_no_cut(self):
        import market_map
        import sqlite3
        import tempfile

        d = tempfile.mkdtemp()
        self.addCleanup(lambda: __import__("shutil").rmtree(d, ignore_errors=True))
        script = os.path.join(d, "build-map.js")
        with open(script, "w", encoding="utf-8") as f:
            f.write('const VERSION = "map-new"; // a layer changed\n')
        db = os.path.join(d, "map.sqlite")
        c = sqlite3.connect(db)
        c.execute("CREATE TABLE built (coin TEXT, tf TEXT, version TEXT, to_t INTEGER)")
        c.executemany(
            "INSERT INTO built VALUES (?,?,?,0)",
            [
                ("BTC", "1m", "map-new"),
                ("BTC", "5m", "map-old"),
                ("ETH", "1m", "map-new"),
                ("SOL", "1h", "map-old"),
            ],
        )
        c.commit()
        c.close()
        self.assertEqual(market_map.stale_markets(db, script), ["BTC", "SOL"])
        self.assertEqual(
            market_map.stale_markets(os.path.join(d, "none.sqlite"), script), []
        )

        ran = []
        real = market_map.subprocess.run

        def run(cmd, **kw):
            ran.append((cmd, kw.get("timeout")))

            class R:
                returncode, stdout, stderr = 0, "", ""

            return R()

        r = market_map.Refresher(
            "x",
            cmd=["build-map"],
            full=lambda: [],
            stale=lambda: ["BTC", "SOL"],
            log=lambda m: None,
        )
        market_map.subprocess.run = run
        try:
            self.assertTrue(r.run_once())
        finally:
            market_map.subprocess.run = real
        self.assertEqual(
            ran,
            [
                (["build-map", "--coins", "BTC"], None),
                (["build-map", "--coins", "SOL"], None),
            ],
        )


class OpenTradesComeFirst(unittest.TestCase):
    def test_the_markets_with_an_open_trade_oldest_first(self):
        import backtest_store

        d = tempfile.mkdtemp(prefix="nexus-open-coins-")
        self.addCleanup(shutil.rmtree, d, True)

        def trade(i, coin, state, exit=None, at=0, source="live"):
            return {
                "id": f"t{i}",
                "coin": coin,
                "source": source,
                "entry": 1.0,
                "stop": 0.9,
                "target": 1.2,
                "side": 1,
                "orderAt": at,
                "live": {"state": state},
                "result": {"exit": exit, "R": 1} if exit else None,
            }

        backtest_store._write_backtest_trades(
            d,
            [
                trade(1, "SOL", "active", at=300),
                trade(2, "ADA", "entry", at=100),
                trade(3, "ETH", "closed", exit="target", at=50),
                trade(4, "XRP", "active", at=10, source="backtest"),
                trade(5, "SOL", "active", at=200),
                trade(6, "DOT", "forming", at=5),
            ],
        )
        self.assertEqual(backtest_store.open_coins(d), ["ADA", "SOL"])

    def test_the_server_hands_them_to_the_keeper_and_the_map_waits_on_it(self):
        import live_runner

        w = live_runner.HistoryWork()

        class K:
            def map_waits(self):
                return True

            def take_map_full(self):
                return ["BTC"]

        self.assertEqual(w.map_full(), [])
        # the keeper it starts reads the open trades of the server's own store
        import backtest_store
        import market_candles
        import shared

        made = {}

        class Started:
            def __init__(self, local, **kw):
                made.update(kw, local=local)

            def start(self):
                pass

        saved = (
            live_runner.history_keeper.Keeper,
            market_candles.candles,
            backtest_store.open_coins,
        )
        live_runner.history_keeper.Keeper = Started
        market_candles.candles = lambda: type("C", (), {"local": "history"})()
        backtest_store.open_coins = lambda d: ["ADA"] if d == shared.REVIEWS_DIR else []
        try:
            w.history()
            mine = made["first"]()
        finally:
            (
                live_runner.history_keeper.Keeper,
                market_candles.candles,
                backtest_store.open_coins,
            ) = saved
        self.assertEqual(made["local"], "history")
        self.assertEqual(mine, ["ADA"])
        w.keeper = K()
        self.assertTrue(w.map_holds())
        self.assertEqual(w.map_full(), ["BTC"])


if __name__ == "__main__":
    unittest.main()
