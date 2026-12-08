"""Three breaks and a kill, walked with a made-up Kraken on a local port (fake_kraken_clock.py) and the movable clock
(server/clock.py), into temporary files (PLATFORM-READY.md block G, "Done when"). Never the real Kraken, never the real
history: each test refuses to run unless Kraken's addresses are the fake one.

  * The keeper runs on a clock 60 times faster than real time, and the laptop's lid closes for 2 hours, 2 days and 20 days
    (the clock jumps). After each break the candles equal a run with no break (the same minutes read in one go from
    Kraken's trades), and a trade that was open when the lid closed ends on its true minute.
  * The server is killed inside a slice of the 20-day break, and the map is built while the keeper is dead. After the
    next start the minutes, the higher candles and the map equal a run with no stop.
  * The calls and the time each break takes are printed (the counts of the old keeper are in the report of the lane)."""

import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest

import test_server  # noqa: F401  (first: the temporary data folder)
import backtest_store
import clock
import fake_kraken_clock as F
import history_keeper
import kraken_history as K

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.normpath(os.path.join(HERE, "..", "server"))
MAP_TOOL = os.path.normpath(os.path.join(HERE, "..", "tools", "build-map.js"))
MIN = 60000
DAY = 1440 * MIN
T0 = 1_796_126_400_000  # 2026-12-01 12:00 UTC
SPEED = 60  # the movable clock: an hour a minute
COINS = ["BTC", "ETH", "SOL", "ADA", "ALGO", "GOLD"]
TFS = ("5m", "15m", "1h", "4h", "1d", "1w", "1M")


def seed(h, coins, to, days=1):
    """Each market's days before `to`, read from the fake as the commands would: the trades, or the futures candles (from
    the fake's listing)."""
    for c in coins:
        if K.markets.is_futures_pair(K.PAIRS[c]):
            h.fill_trades(c, now_ms=to, pause=0, log=lambda m: None)
        else:
            h.insert_m1(c, F.truth(K.PAIRS[c], to - days * DAY, to))
            h.add_span(c, "trades", to - days * DAY, to)
        h.rebuild_agg(c)


def straight(h, coins, to):
    """A run with no break: each market read in one go from where it ends to `to`, its higher candles built after."""
    for c in coins:
        before = h.covered_until(c)
        h.fill_trades(c, now_ms=to, pause=0, log=lambda m: None)
        h.rebuild_agg(c, frm=before)


def closed(h, coins, to):
    """Every stored minute before `to`, every higher candle whose bucket ended by `to`, and each market's coverage."""
    out = {}
    for c in coins:
        m1 = [tuple(r) for r in h.rows(c, "1m", 0, to - 1)]
        agg = {}
        for tf in TFS:
            end = K.bucket_start(tf, to)
            agg[tf] = [tuple(r) for r in h.rows(c, tf, 0, end - 1)]
        spans = [[a, min(b, to)] for a, b in h.spans(c) if a < to]
        out[c] = (m1, agg, spans)
    return out


def the_map(path):
    db = sqlite3.connect(path)
    try:
        return (
            db.execute(
                "SELECT coin, tf, id, layer, kind, drawn_at, known_at, data FROM events ORDER BY coin, tf, id"
            ).fetchall(),
            db.execute("SELECT * FROM series ORDER BY coin, tf, t").fetchall(),
            db.execute("SELECT coin, tf, to_t FROM built ORDER BY coin, tf").fetchall(),
        )
    finally:
        db.close()


class Walk(unittest.TestCase):
    LISTED_DAYS = 2

    def setUp(self):
        self.fake = F.FakeKraken(listed=T0 - self.LISTED_DAYS * DAY)
        self.saved = (K.API, K.FUTURES_API, K.ARCHIVE_BASE)
        self.fake.point()
        self.addCleanup(self.restore)
        for url in (K.API, K.FUTURES_API, K.ARCHIVE_BASE):  # never the real Kraken
            self.assertTrue(url.startswith("http://127.0.0.1:"), url)
        self.dir = tempfile.mkdtemp(prefix="nexus-keeper-breaks-")
        self.said = []

    def restore(self):
        K.API, K.FUTURES_API, K.ARCHIVE_BASE = self.saved
        clock.reset()
        self.fake.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def path(self, name):
        return os.path.join(self.dir, name)

    def all_current(self, k):
        f = k.facts()
        return f["line"] == "ok" and all(
            m["state"] == "current" for m in f["markets"].values()
        )

    def trade_near(self, h, coin, at):
        """A long trade ordered at `at` whose stop or target the minutes reach within 2 hours, as the detector writes it."""
        rows = h.rows(coin, "1m", at, at)
        o = rows[0][1] if rows else F.truth(K.PAIRS[coin], at, at + 30 * MIN)[0][1]
        return {
            "id": "lane-break-trade",
            "coin": coin,
            "side": 1,
            "orderAt": at,
            "entry": o,
            "stop": round(o - 4, 3),
            "target": round(o + 4, 3),
            "live": {"state": "active"},
            "source": "live",
        }

    def outcome(self, h, f, now):
        rows = [r for r in h.rows(f["coin"], "1m", f["orderAt"], now)]
        holes = h.gaps(f["coin"], f["orderAt"], now // MIN * MIN)
        return backtest_store.outcome_from_minutes(
            f, rows, now, tick=0.001, holes=[[a, b - MIN] for a, b in holes]
        )


class Breaks(Walk):
    def test_three_breaks_end_with_the_candles_of_a_run_with_no_break(self):
        h = K.History(self.path("history.sqlite"))
        ref = K.History(self.path("reference.sqlite"))
        self.addCleanup(ref.close)
        self.addCleanup(h.close)
        clock.set(at=T0, speed=0)
        seed(h, COINS, T0)
        seed(ref, COINS, T0)
        clock.set(at=T0, speed=SPEED)
        mine = []
        k = history_keeper.Keeper(
            h,
            coins=COINS,
            log=self.said.append,
            audit=lambda *a, **kw: [],
            first=lambda: mine,
            scale=SPEED,
        )
        k.start()
        self.addCleanup(k.join, 10)
        self.addCleanup(k.stop)
        self.assertTrue(F.wait_for(lambda: k.rounds >= 2, 30), k.facts())
        self.assertTrue(self.all_current(k), k.facts())
        report = []
        trade = None
        for name, away in (
            ("2 hours", 2 * 3600000),
            ("2 days", 2 * DAY),
            ("20 days", 20 * DAY),
        ):
            lid = clock.now_ms()
            if (
                trade is None
            ):  # a trade open when the lid closes: it ends while the laptop sleeps
                trade = self.trade_near(h, "ADA", lid // MIN * MIN - 2 * MIN)
                mine.append("ADA")
            asked, t_real = self.fake.asked(), time.monotonic()
            clock.set(at=lid + away)  # the lid closes, and opens again `away` later
            woke = clock.now_ms()
            self.assertTrue(
                F.wait_for(lambda: k.woke and k.woke["to"] >= woke, 30),
                (name, k.woke, woke, self.said[-5:]),
            )
            self.assertTrue(
                F.wait_for(lambda: self.all_current(k), 120), (name, k.facts())
            )
            took = clock.now_ms() - woke
            calls = self.fake.asked() - asked
            report.append(
                f"{name}: {calls} calls, current again {took / 60000:.1f} min after the wake "
                f"({time.monotonic() - t_real:.1f} s real)"
            )
            # the candles equal a run with no break, to the minute every market reached
            to = min(h.covered_until(c) for c in COINS)
            straight(ref, COINS, to)
            got, want = closed(h, COINS, to), closed(ref, COINS, to)
            for c in COINS:
                self.assertEqual(got[c][0], want[c][0], f"{name}: {c} minutes")
                for tf in TFS:
                    self.assertEqual(
                        got[c][1][tf], want[c][1][tf], f"{name}: {c} {tf} candles"
                    )
                self.assertEqual(got[c][2], want[c][2], f"{name}: {c} coverage")
            if name == "2 hours":
                # the open trade ended on its true minute, inside the break, as the minutes read straight say
                mine.clear()
                end, true_end = self.outcome(h, trade, to), self.outcome(ref, trade, to)
                self.assertIsNotNone(true_end["exit"])
                self.assertEqual(end, true_end)
                self.assertTrue(lid < end["at"] < woke, (lid, end, woke))
        self.assertEqual(self.fake.asked("/0/public/Time") >= 4, True)
        print("\n" + "\n".join(report), file=sys.stderr)


RUNNER = r"""
import os, sys
sys.path.insert(0, os.environ["SERVER_DIR"])
import clock, history_keeper
import kraken_history as K
base = os.environ["FAKE_KRAKEN"]
K.API, K.FUTURES_API, K.ARCHIVE_BASE = base + "/0/public", base + "/futures", base + "/archive"
die_after = int(os.environ.get("DIE_AFTER") or 0)
if die_after:  # killed inside a slice: after this many pages of ETH's trades, at once (no finally, no commit)
    orig, n = K.fetch_trades, [0]
    def f(pair, since_ns, **kw):
        r = orig(pair, since_ns, **kw)
        if pair == K.PAIRS["ETH"]:
            n[0] += 1
            if n[0] == die_after:
                os._exit(9)
        return r
    K.fetch_trades = f
coins = os.environ["COINS"].split(",")
h = K.History(os.environ["NEXUS_KRAKEN_DB"])
k = history_keeper.Keeper(h, coins=coins, audit=lambda *a, **kw: [], scale=float(os.environ["SPEED"]),
                          log=lambda m: print(m, flush=True))
k.start()
import time
while True:
    time.sleep(0.05)
    f = k.facts()
    if f["line"] == "ok" and k.rounds and all(m["state"] == "current" for m in f["markets"].values()):
        break
k.stop()
k.join(10)
h.close()
"""


class KilledInsideASlice(Walk):
    """The map continues from where it ended and reads a warm-up of 1200 candles before it (4 days of 1m): the history
    starts 14 days before the break, so the 1m, 5m and 15m maps continued equal one built at once."""

    LISTED_DAYS = 15
    MAP_TFS = "1m,5m,15m"

    def keeper_process(self, die_after=0):
        env = {
            **os.environ,
            "SERVER_DIR": SERVER,
            "FAKE_KRAKEN": self.fake.base,
            "NEXUS_KRAKEN_DB": self.path("history.sqlite"),
            "COINS": ",".join(COINS),
            "SPEED": str(SPEED),
            "DIE_AFTER": str(die_after),
            "NO_PROXY": "127.0.0.1,localhost",
        }  # NEXUS_CLOCK: this process's movable clock, the same time in the keeper's
        return subprocess.run(
            [sys.executable, "-c", RUNNER],
            env=env,
            capture_output=True,
            text=True,
            timeout=300,
        )

    def build_map(self, db, out):
        env = {
            **os.environ,
            "NEXUS_KRAKEN_DB": self.path(db),
            "NEXUS_MAP_DB": self.path(out),
        }
        r = subprocess.run(
            [
                "node",
                "--no-warnings",
                MAP_TOOL,
                "--coins",
                ",".join(COINS),
                "--tfs",
                self.MAP_TFS,
                "--quiet",
            ],
            env=env,
            capture_output=True,
            text=True,
            timeout=300,
        )
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])

    def test_a_kill_inside_a_slice_of_the_20_day_break_leaves_no_hole(self):
        clock.set(at=T0, speed=0)
        for name in ("history.sqlite", "reference.sqlite"):
            h = K.History(self.path(name))
            seed(h, COINS, T0, days=14)
            h.close()
        self.build_map("history.sqlite", "map.sqlite")
        self.build_map("reference.sqlite", "reference-map.sqlite")
        # twenty days away, then the server starts and is killed inside ETH's third slice
        clock.set(at=T0 + 20 * DAY, speed=SPEED)
        r = self.keeper_process(die_after=2 * 50 + 7)
        self.assertEqual(r.returncode, 9, r.stdout[-2000:] + r.stderr[-2000:])
        h = K.History(self.path("history.sqlite"))
        pending = h.pending()
        h.close()
        self.assertIn(
            "ETH", pending, "killed between ETH's minutes and its higher candles"
        )
        self.build_map(
            "history.sqlite", "map.sqlite"
        )  # the map runs while the keeper is dead
        r = self.keeper_process()
        self.assertEqual(r.returncode, 0, r.stdout[-2000:] + r.stderr[-2000:])
        self.assertIn("ETH: the higher candles a stop left out are built", r.stdout)
        # the clock stops: the last top-up and the run with no stop reach the same minute
        clock.set(speed=0)
        r = self.keeper_process()
        self.assertEqual(r.returncode, 0, r.stderr[-2000:])
        h = K.History(self.path("history.sqlite"))
        ref = K.History(self.path("reference.sqlite"))
        try:
            self.assertEqual(h.pending(), {})
            to = min(h.covered_until(c) for c in COINS)
            self.assertEqual(to, clock.now_ms() // MIN * MIN)
            straight(ref, COINS, to)
            self.assertEqual(closed(h, COINS, to), closed(ref, COINS, to))
            for (
                c
            ) in COINS:  # the newest higher candles too: both end on the same minute
                for tf in TFS:
                    self.assertEqual(
                        h.rows(c, tf, 0, to), ref.rows(c, tf, 0, to), f"{c} {tf}"
                    )
        finally:
            h.close()
            ref.close()
        self.build_map("history.sqlite", "map.sqlite")
        self.build_map("reference.sqlite", "reference-map.sqlite")
        got, want = (
            the_map(self.path("map.sqlite")),
            the_map(self.path("reference-map.sqlite")),
        )
        self.assertTrue(want[0], "a map with events")
        self.assertEqual(got[2], want[2], "built to the same candles")
        self.assertEqual(got[1], want[1], "the same series")
        self.assertEqual(got[0], want[0], "the same events")


if __name__ == "__main__":
    unittest.main()


class ADayAway(Walk):
    """Every market of the list a day behind: how long the last market waits for its first slice, on the fake's clock."""

    SPEED = 20  # slower than the walk: the time is measured on this clock

    def test_the_last_market_gets_its_first_slice_within_minutes(self):
        coins = list(K.PAIRS)
        h = K.History(self.path("history.sqlite"))
        self.addCleanup(h.close)
        clock.set(at=T0, speed=0)
        for c in coins:  # two hours each, to T0
            if K.markets.is_futures_pair(K.PAIRS[c]):
                h.add_span(c, "futures", T0 - 2 * 3600000, T0)
            else:
                h.add_span(c, "trades", T0 - 2 * 3600000, T0)
            h.insert_m1(c, F.truth(K.PAIRS[c], T0 - 2 * 3600000, T0))
            h.rebuild_agg(c)
        start = T0 + DAY  # the laptop opens a day later
        clock.set(at=start, speed=self.SPEED)
        k = history_keeper.Keeper(
            h,
            coins=coins,
            log=self.said.append,
            audit=lambda *a, **kw: [],
            scale=self.SPEED,
        )
        k.start()
        self.addCleanup(k.join, 10)
        self.addCleanup(k.stop)

        def first_slice(c):
            p = K.PAIRS[c]
            if K.markets.is_futures_pair(p):
                return self.fake.first_at.get((f"/futures/{p}/1m", p))
            return self.fake.first_at.get(("/0/public/Trades", p))

        self.assertTrue(
            F.wait_for(lambda: all(first_slice(c) for c in coins), 300),
            [c for c in coins if not first_slice(c)],
        )
        waits = {c: first_slice(c) - start for c in coins}
        last = max(waits, key=waits.get)
        self.assertTrue(F.wait_for(lambda: self.all_current(k), 300), k.facts())
        done = clock.now_ms() - start
        # his markets first: BTC, ETH and SOL in the first eight slices, side by side
        first_wave = sorted(waits, key=waits.get)[: history_keeper.WORKERS]
        self.assertLessEqual({"BTC", "ETH", "SOL"}, set(first_wave), waits)
        self.assertLess(waits[last], 30 * MIN, waits)
        print(
            f"\na day away, {len(coins)} markets: the last market ({last}) gets its first slice "
            f"{waits[last] / 60000:.1f} min after the start, every market is current after {done / 60000:.1f} min "
            f"({self.fake.asked()} calls, the clock {self.SPEED} times real time)",
            file=sys.stderr,
        )
