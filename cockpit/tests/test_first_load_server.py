"""The server and the first load of the history (PLATFORM-READY.md block D): a running server sees the history when it
appears, with no restart, and starts the keeper and the detector then. While the job runs, the keeper never fills a market
the job has not finished, the candle warmer stays quiet for it, and the map refresher waits: the first build of the map is
the job's, with no cut. The refresher keeps its cut for the small steps after."""

import os
import sys
import time
import unittest

import test_server  # noqa: F401  (first: the temporary data folder)
import clock
import first_load_state as S
import history_keeper
import kraken_history as K
import market_map
from test_first_load import FL, Case


class TheServerWhileTheJobRuns(Case):
    def test_the_keeper_leaves_a_market_the_job_has_not_finished(self):
        class Hist:
            def __init__(self):
                self.asked = []

            def covered_until(self, coin):
                return (
                    clock.now_ms() // 60000 * 60000
                )  # current: one call of Kraken's candles

            def top_up(self, coin, fetch=None, **kw):
                self.asked.append(coin)
                return 0

            def heal_agg(self, coin, *a, **k):
                self.asked.append("heal " + coin)
                return []

        h = Hist()
        k = history_keeper.Keeper(
            h,
            coins=["BTC", "ETH"],
            skip=lambda c: c == "ETH",
            audit=lambda *a, **k: [],
            pause_between=0,
        )
        out = k.one_round()
        self.assertEqual(out, [("BTC", "topped-up"), ("ETH", "left")])
        self.assertEqual(h.asked, ["BTC", "heal BTC"])

    def test_the_warmer_stays_quiet_for_a_market_not_loaded_yet(self):
        import candle_store

        class Store:
            def __init__(self):
                self.warmed = []

            def local_current(self, coin, tf):
                return False

            def warm_one(self, coin, tf):
                self.warmed.append(coin)
                return False

        s = Store()
        w = candle_store.Warmer(
            s, coins=["BTC", "ETH"], tfs=("5m",), cycle=0, quiet=lambda c: c == "ETH"
        )
        w.on_cycle = w.stop
        w.run()
        self.assertEqual(s.warmed, ["BTC"])

    def test_the_map_refresher_waits_while_the_job_runs_and_keeps_its_cut(self):
        d = self.folder()
        slow = [sys.executable, "-c", "import time; time.sleep(3)"]
        said = []
        r = market_map.Refresher(d, log=said.append, hold=lambda: True, cmd=slow)
        self.assertFalse(r.run_once(), "held while the first load runs")
        real = market_map.CUT_S
        market_map.CUT_S = 1
        try:
            r = market_map.Refresher(d, log=said.append, cmd=slow)
            self.assertTrue(r.run_once())
        finally:
            market_map.CUT_S = real
        self.assertTrue(
            any("market map update failed" in s for s in said),
            "the refresher's run is cut",
        )

    def test_the_jobs_first_map_build_is_never_cut(self):
        d = self.folder()
        real = market_map.CUT_S
        market_map.CUT_S = 1  # what would cut the refresher
        self.addCleanup(setattr, market_map, "CUT_S", real)
        with self.world(d):
            said = []
            job = FL.Job(
                ["BTC", "GOLD"],
                log=lambda m, level=None: said.append(m),
                map_cmd=lambda c, full=True: [
                    sys.executable,
                    "-c",
                    "import time; time.sleep(2)",
                ],
            )
            t = time.time()
            job.maps()
        self.assertGreaterEqual(time.time() - t, 4)
        self.assertEqual(job.mapped, ["BTC", "GOLD"])
        self.assertTrue(any(s.startswith("BTC: map built in 2") for s in said), said)

    def test_a_running_server_sees_the_history_when_it_appears(self):
        import market_candles

        d = self.folder()
        path = os.path.join(d, "history.sqlite")
        saved = (
            market_candles._candles["store"],
            os.environ.pop("NEXUS_HISTORY"),
            os.environ.get("NEXUS_KRAKEN_DB"),
        )
        os.environ["NEXUS_KRAKEN_DB"] = path
        import candle_store

        store = candle_store.CandleStore(os.path.join(d, "candles.sqlite"))
        market_candles._candles.update(store=store, looked=-1e18)
        try:
            self.assertIs(market_candles.candles(), store)
            self.assertIsNone(store.local, "no history yet")
            K.History(path).close()  # the first load makes it
            market_candles._candles["looked"] = -1e18  # the next look is due
            self.assertIs(market_candles.candles(), store, "the same store")
            self.assertIsNotNone(
                store.local, "it reads the history now, with no restart"
            )
        finally:
            if store.local is not None:
                store.local.close()
            store.close()
            market_candles._candles["store"] = saved[0]
            os.environ["NEXUS_HISTORY"] = saved[1]
            if saved[2] is None:
                os.environ.pop("NEXUS_KRAKEN_DB", None)
            else:
                os.environ["NEXUS_KRAKEN_DB"] = saved[2]

    def test_the_keeper_and_the_detector_start_when_the_history_appears(self):
        import live_runner
        import market_candles

        started = []

        class Keeper:
            def __init__(self, local, log=None, skip=None, **kw):
                self.skip = skip

            def start(self):
                started.append("keeper")

        class Store:
            local = None

        store = Store()
        saved = (
            market_candles.candles,
            live_runner.history_keeper.Keeper,
            os.environ.get("NEXUS_LIVE_DETECT"),
        )
        market_candles.candles = lambda: store
        live_runner.history_keeper.Keeper = Keeper
        os.environ["NEXUS_LIVE_DETECT"] = "0"
        try:
            w = live_runner.HistoryWork()
            w.first_load = lambda: None
            w.days = (
                lambda: None
            )  # the count of the days has its own test below, and never counts this computer's history
            w.once()
            self.assertEqual(started, [])
            store.local = object()  # the history appears
            w.once()
            w.once()
            self.assertEqual(started, ["keeper"], "started once")
            self.assertIs(
                w.keeper.skip, S.not_loaded, "it leaves the first load's markets"
            )
        finally:
            market_candles.candles, live_runner.history_keeper.Keeper = (
                saved[0],
                saved[1],
            )
            if saved[2] is None:
                os.environ.pop("NEXUS_LIVE_DETECT", None)
            else:
                os.environ["NEXUS_LIVE_DETECT"] = saved[2]

    def test_the_first_count_of_the_days_starts_once_the_history_is_in_and_no_first_load_runs(
        self,
    ):
        # PLATFORM-READY.md Part 9: the first count of the readable days runs when the history is in, never over half a
        # history while the first load still loads it
        import live_runner
        import market_candles

        started = []

        class Counter:
            def __init__(self, history, index, coins, log=None):
                self.args = (history, index, coins)

            def start(self):
                started.append(self.args)

        class Store:
            local = None

        store, loading = Store(), [True]
        saved = (
            market_candles.candles,
            live_runner.readable_days.Counter,
            live_runner.first_load_state.in_progress,
        )
        market_candles.candles = lambda: store
        live_runner.readable_days.Counter = Counter
        live_runner.first_load_state.in_progress = lambda state=None: loading[0]
        try:
            w = live_runner.HistoryWork()
            self.assertIsNone(w.days(), "no history: nothing to count")
            store.local = object()  # the first load made the history, and still runs
            self.assertIsNone(w.days(), "never while the first load runs")
            loading[0] = False  # the first load is done
            w.days()
            w.days()
            self.assertEqual(len(started), 1, "started once")
            self.assertEqual(started[0][1], live_runner.simulator_rounds.INDEX())
            self.assertEqual(len(started[0][2]), len(K.PAIRS), "every market")
        finally:
            (
                market_candles.candles,
                live_runner.readable_days.Counter,
                live_runner.first_load_state.in_progress,
            ) = saved

    def test_the_server_looks_for_the_first_load_every_ten_minutes(self):
        import live_runner
        import market_candles

        calls = []

        class Store:
            local = None

        real = (S.ensure_started, market_candles.candles)
        S.ensure_started = lambda local, log=None: calls.append(local)
        market_candles.candles = lambda: Store()
        try:
            w = live_runner.HistoryWork(load_every=600)
            w.first_load()
            w.first_load()
            self.assertEqual(calls, [None])
            w.loaded_at -= 601
            w.first_load()
            self.assertEqual(calls, [None, None])
        finally:
            S.ensure_started, market_candles.candles = real


if __name__ == "__main__":
    unittest.main()
