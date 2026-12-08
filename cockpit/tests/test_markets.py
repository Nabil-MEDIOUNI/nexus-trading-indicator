"""The 73 markets of the Cockpit (2026-11-15): one list everywhere (engine/markets.js), futures markets in the history, the
quarterly archive, the chart cache's futures feed and the warmer that leaves the local history's series alone.
Offline: fake feeds, a fake file server, a temporary database. Run with: npm run test:server"""

import calendar
import io
import json
import os
import shutil
import subprocess
import tempfile
import time
import unittest
import zipfile

import test_server as base  # noqa: F401 - imported first so no test ever touches the real cockpit/data

import candle_store
import kraken_history as K
import history_keeper
import reviews_files
import market_map
import markets

MIN = 60000
HERE = os.path.dirname(os.path.abspath(__file__))


def utc(*a):
    return calendar.timegm(a + (0,) * (6 - len(a))) * 1000


class OneList(unittest.TestCase):
    def test_every_part_of_the_platform_reads_the_same_73_markets(self):
        self.assertEqual(len(markets.MARKETS), 73)
        self.assertEqual(len(set(markets.COINS)), 73)
        self.assertEqual(len(set(markets.PAIRS.values())), 73)
        self.assertNotIn(
            "S&P500", markets.COINS
        )  # skipped by the trader: Kraken has no S&P 500 market
        for key in (
            "BTC",
            "ETH",
            "SOL",
            "XRP",
            "DOGE",
            "LTC",
            "ADA",
            "ALGO",
            "BNB",
            "DOT",
            "JUP",
            "ATOM",
            "CRV",
            "LINK",
            "JTO",
        ):
            self.assertIn(key, markets.COINS)  # the 15 of before are all still there
        self.assertEqual(set(K.PAIRS), set(markets.COINS))
        self.assertEqual(set(candle_store.PAIRS), set(markets.COINS))
        self.assertEqual(set(market_map.COINS), set(markets.COINS))
        self.assertEqual(set(reviews_files.COINS), set(markets.COINS))
        js = subprocess.run(
            [
                "node",
                "-e",
                "const m=require('./engine/market.js');process.stdout.write(JSON.stringify([m.WATCHLIST,m.KRAKEN_PAIRS]))",
            ],
            cwd=os.path.join(HERE, ".."),
            capture_output=True,
            text=True,
            check=True,
            stdin=subprocess.DEVNULL,  # no console (hooks, a background run): no handle to inherit
        )
        watch, pairs = json.loads(js.stdout)
        self.assertEqual(watch, list(markets.COINS))
        self.assertEqual(pairs, markets.PAIRS)

    def test_futures_are_named_pf_and_spot_pairs_use_krakens_short_names(self):
        self.assertEqual(
            sorted(markets.FUTURES),
            ["BRENTOIL", "CL", "COPPER", "GOLD", "NATGAS", "SILVER", "XYZ100"],
        )
        for m in markets.MARKETS:
            self.assertEqual(m["kind"] == "futures", m["kraken"].startswith("PF_"), m)
            self.assertIsInstance(m["decimals"], int)
            self.assertGreaterEqual(m["decimals"], 0)
        # the archive's file names: XBTUSD_1.csv, XDGUSD_1.csv, never Kraken's long keys XXBTZUSD
        self.assertEqual(markets.PAIRS["BTC"], "XBTUSD")
        self.assertEqual(markets.PAIRS["DOGE"], "XDGUSD")
        self.assertEqual(markets.PAIRS["XRP"], "XRPUSD")


def futures_rows(start, n, quiet=()):
    """Kraken futures candles in the OHLC row shape: a quiet minute has volume 0 and count 0 at the close before."""
    return [
        [
            start // 1000 + 60 * i,
            "10",
            "11",
            "9",
            "10.5",
            "10.5",
            "0" if i in quiet else "2",
            0 if i in quiet else 1,
        ]
        for i in range(n)
    ]


class FuturesHistory(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-fut-")
        self.h = K.History(os.path.join(self.dir, "h.sqlite"))

    def tearDown(self):
        self.h.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def test_a_futures_market_fills_from_its_listing_in_pages_and_a_quiet_minute_is_covered_not_stored(
        self,
    ):
        listed = utc(2026, 8, 5, 14, 53)
        now = listed + 4500 * MIN + 30000  # 4,500 closed minutes and one open
        asked = []

        def fetch(symbol, iv, since_s, to_s=None):
            asked.append((symbol, since_s, to_s))
            a = max(since_s * 1000, listed)
            b = min(to_s * 1000 if to_s else now, now + MIN)
            n = min(K.FUTURES_PAGE, (b - a) // MIN + (0 if to_s else 1))
            first = (a - listed) // MIN
            return futures_rows(
                a, max(0, n), quiet={i for i in range(n) if (first + i) % 3 == 0}
            )

        calls = self.h.fill_trades(
            "GOLD", now_ms=now, fetch=fetch, pause=0, log=lambda m: None
        )
        self.assertEqual(asked[0][0], "PF_XAUUSD")
        self.assertGreaterEqual(calls, 3)  # 4,500 minutes take three pages of 2,000
        self.assertEqual(
            self.h.spans("GOLD"), [[listed, listed + 4500 * MIN]]
        )  # covered from the listing to the open minute
        rows = self.h.rows("GOLD", "1m", listed, now)
        self.assertEqual(
            len(rows), 3000
        )  # every third minute had no trade: covered, not a candle
        self.assertTrue(all(r[5] > 0 for r in rows))
        self.assertLess(
            rows[-1][0], (now // MIN) * MIN
        )  # the open minute is never written

    def test_a_futures_page_that_ends_before_now_is_behind_and_the_fill_closes_it(self):
        start = utc(2026, 11, 1)
        self.h.add_span("SILVER", "futures", start - 60 * MIN, start)
        page = futures_rows(start - 60 * MIN, K.FUTURES_PAGE)
        self.assertIsNone(
            self.h.top_up(
                "SILVER", now_ms=start + 5000 * MIN, fetch=lambda p, iv, since: page
            )
        )
        # close to now the same feed tops it up
        near = futures_rows(start - MIN, 4)
        self.assertEqual(
            self.h.top_up(
                "SILVER", now_ms=start + 3 * MIN + 1000, fetch=lambda p, iv, since: near
            ),
            3,
        )

    def test_a_futures_market_has_no_trades_list_to_audit_against(self):
        self.assertEqual(
            self.h.audit("GOLD", fetch_ohlc=lambda *a: self.fail("asked")), []
        )

    def test_the_spot_ohlc_reader_sends_a_futures_contract_to_the_futures_feed(self):
        seen = []
        orig = K.fetch_futures
        K.fetch_futures = lambda *a, **k: seen.append(a) or []
        try:
            K.fetch_ohlc("PF_WTIOILUSD", 60, 123)
        finally:
            K.fetch_futures = orig
        self.assertEqual(seen, [("PF_WTIOILUSD", 60, 123)])


class QuarterlyArchive(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-q-")
        self.h = K.History(os.path.join(self.dir, "h.sqlite"))
        self.q0, self.q1 = utc(2026, 7, 1), utc(2026, 10, 1)

    def tearDown(self):
        self.h.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def zip_of(self, rows):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr(
                "XPLUSD_1.csv", "".join(f"{t // 1000},1,2,0.5,1.5,3,4\n" for t in rows)
            )
        return zipfile.ZipFile(buf)

    def test_a_coin_covered_to_the_quarter_joins_it_without_a_gap_and_rows_outside_it_are_left_out(
        self,
    ):
        self.h.add_span("XPL", "archive", utc(2025, 9, 25), self.q0)
        z = self.zip_of([self.q0 - MIN, self.q0 + 7 * MIN, self.q1 - MIN, self.q1])
        n, a, b = self.h.import_archive_member(
            "XPL", z, z.infolist()[0], start_ms=self.q0, end_ms=self.q1
        )
        self.assertEqual(n, 2)
        self.assertEqual(
            self.h.spans("XPL"), [[utc(2025, 9, 25), self.q1]]
        )  # the quiet first minutes of July are covered too
        self.assertEqual(self.h.gaps("XPL", utc(2025, 9, 25), self.q1), [])

    def test_a_coin_new_in_the_quarter_starts_at_its_first_trade(self):
        listed = utc(2026, 8, 17, 17, 54)
        z = self.zip_of([listed, listed + MIN])
        self.h.import_archive_member(
            "XPL", z, z.infolist()[0], start_ms=self.q0, end_ms=self.q1
        )
        self.assertEqual(self.h.spans("XPL"), [[listed, self.q1]])

    def test_a_quarterly_archive_is_one_file_with_no_parts(self):
        blob = io.BytesIO()
        with zipfile.ZipFile(blob, "w") as z:
            z.writestr("XPLUSD_1.csv", "1782864000,1,2,0.5,1.5,3,4\n")
        data, urls = blob.getvalue(), []

        def opener(req, timeout=None):
            urls.append(req.full_url)
            if req.get_method() == "HEAD":
                return FakeResp(b"", {"Content-Length": str(len(data))})
            a, b = req.headers["Range"].split("=")[1].split("-")
            return FakeResp(data[int(a) : int(b) + 1], {})

        r = K.RemoteParts(
            base="https://x", name="Kraken_OHLCVT_2026Q3.zip", parts=0, opener=opener
        )
        self.assertEqual(r.urls, ["https://x/Kraken_OHLCVT_2026Q3.zip"])
        self.assertEqual(sorted(K.archive_members(zipfile.ZipFile(r))), ["XPL"])
        self.assertTrue(all(u == "https://x/Kraken_OHLCVT_2026Q3.zip" for u in urls))


class FakeResp(io.BytesIO):
    def __init__(self, data, headers):
        super().__init__(data)
        self.headers = headers

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()


class ChartCache(unittest.TestCase):
    def test_the_chart_cache_reads_a_futures_contract_from_the_futures_feed(self):
        seen = []
        orig = K.fetch_futures
        K.fetch_futures = lambda *a, **k: (
            seen.append(a) or [[1, "1", "1", "1", "1", "1", "1", 1]]
        )
        try:
            rows = candle_store.fetch_upstream("PF_XAGUSD", 15, 1000)
        finally:
            K.fetch_futures = orig
        self.assertEqual(seen, [("PF_XAGUSD", 15, 1000)])
        self.assertEqual(len(rows), 1)

    def test_a_futures_feed_that_fails_is_an_upstream_error_like_krakens_spot_api(self):
        orig = K.fetch_futures

        def boom(*a, **k):
            raise RuntimeError("down")

        K.fetch_futures = boom
        try:
            with self.assertRaises(candle_store.UpstreamError):
                candle_store.fetch_upstream("PF_XAGUSD", 15, 1000)
        finally:
            K.fetch_futures = orig

    def test_the_warmer_leaves_a_series_the_local_history_holds_to_now_alone(self):
        class Local:
            def __init__(self, cov):
                self.cov = cov

            def covered_until(self, coin):
                return self.cov

        now = utc(2026, 11, 15, 12, 0, 30)
        store = candle_store.CandleStore.__new__(candle_store.CandleStore)
        store.local = Local((now // MIN) * MIN)
        store.now_ms = lambda: now
        self.assertTrue(store.local_current("BTC", "1m", now))
        self.assertTrue(store.local_current("BTC", "1h", now))
        store.local = Local(
            (now // MIN) * MIN - 30 * MIN
        )  # half an hour behind: the warmer works for it
        self.assertFalse(store.local_current("BTC", "1m", now))
        store.local = None
        self.assertFalse(store.local_current("BTC", "1m", now))


class KeeperRounds(unittest.TestCase):
    def test_a_round_keeps_current_markets_current_and_gives_one_fill_slice_to_the_lagging_ones_in_turn(
        self,
    ):
        d = tempfile.mkdtemp(prefix="nexus-round-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            now = utc(2026, 11, 15, 12, 0)
            h.add_span(
                "BTC", "trades", now - 60 * MIN, now - 2 * MIN
            )  # current: the API reaches it
            for c in ("ADA", "AAVE", "APT"):
                h.add_span(
                    c, "archive", now - 90 * 86400000, now - 45 * 86400000
                )  # 45 days behind

            def ohlc(pair, iv, since):  # the API's window: the last 720 minutes
                return [
                    [
                        (now - 720 * MIN) // 1000 + 60 * i,
                        "1",
                        "1",
                        "1",
                        "1",
                        "1",
                        "1",
                        1,
                    ]
                    for i in range(720)
                ]

            filled = []

            def trades(pair, since_ns):
                filled.append(pair)
                return [], str(since_ns)  # nothing to read: the slice ends at once

            k = history_keeper.Keeper(
                h,
                coins=["BTC", "ADA", "AAVE", "APT"],
                fill=trades,
                ohlc=ohlc,
                pause=0,
                pause_between=0,
                workers=1,  # one slice a worker and a round (block G): eight side by side on the server
            )
            k.audit = None
            real = time.time
            time.time = lambda: now / 1000
            try:
                first = dict(k.one_round())
                second = dict(k.one_round())
            finally:
                time.time = real
            self.assertEqual(first["BTC"], "topped-up")
            self.assertEqual(
                sorted(first.values()).count("filled"), 1
            )  # one slice, not one per lagging market
            self.assertEqual(sorted(first.values()).count("waiting"), 2)
            self.assertEqual(second["BTC"], "topped-up")
            self.assertEqual(len(filled), 2)
            self.assertNotEqual(filled[0], filled[1])  # the lagging markets take turns
            never = {"ADA", "AAVE", "APT"} - {K.PAIRS_REV[p] for p in filled}
            self.assertTrue(
                never and never <= k.behind
            )  # a market not filled yet stays behind, its turn comes
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)


class WeeksOfANewMarket(unittest.TestCase):
    def test_a_market_with_no_history_yet_still_gets_its_weeks_for_the_charts_1000_week_window(
        self,
    ):
        import server

        d = tempfile.mkdtemp(prefix="nexus-weeks-")
        try:
            h = K.History(
                os.path.join(d, "h.sqlite")
            )  # GOLD: listed, no minute stored yet
            day, now = 86400000, utc(2026, 11, 15, 12)
            listed = utc(2026, 8, 5)

            def fake(
                pair, interval, since
            ):  # Kraken's daily candles from the listing to today
                return [
                    [(listed + k * day) // 1000, "1", "2", "0.5", "1.5", "1", "10", 1]
                    for k in range((now - listed) // day + 1)
                    if listed + k * day >= since * 1000
                ]

            store = candle_store.CandleStore(
                os.path.join(d, "c.sqlite"),
                fetch=fake,
                clock=lambda: now // 1000,
                min_gap=0,
                local=h,
            )
            old = server.market_candles._candles["store"]
            server.market_candles._candles["store"] = store
            try:
                got = server.market_candles.long_candles(
                    "GOLD", "1w", now - 1000 * 7 * day, now, now=now
                )
            finally:
                server.market_candles._candles["store"] = old
            self.assertGreaterEqual(
                len(got["candles"]), 14
            )  # every week since the listing, not none
            store.close()
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)


class KeeperNeverDiesSilently(unittest.TestCase):
    def test_a_keeper_built_with_its_defaults_runs_a_round(self):
        # 2026-11-15: a setting the constructor never set crashed every round and killed the thread without a word
        d = tempfile.mkdtemp(prefix="nexus-keeper-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            now = utc(2026, 11, 15, 12)
            h.add_span("BTC", "trades", now - 60 * MIN, now - 2 * MIN)

            def ohlc(pair, iv, since):
                return [
                    [(now - 3 * MIN) // 1000 + 60 * i, "1", "1", "1", "1", "1", "1", 1]
                    for i in range(4)
                ]

            k = history_keeper.Keeper(h, coins=["BTC"], ohlc=ohlc)
            k.audit = None
            k._halt.wait = lambda s=None: None  # no real pauses in a test
            real = time.time
            time.time = lambda: now / 1000
            try:
                self.assertEqual(dict(k.one_round()), {"BTC": "topped-up"})
            finally:
                time.time = real
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_a_round_that_fails_is_logged_and_the_keeper_goes_on(self):
        said, calls = [], []
        k = history_keeper.Keeper(
            K.History.__new__(K.History), coins=["BTC"], log=said.append
        )

        def boom():
            calls.append(1)
            if len(calls) == 1:
                raise RuntimeError("broken")
            k.stop()
            return []

        k.one_round = boom
        k._halt.wait = lambda s=None: None
        k.behind = {"BTC"}  # no cycle pause
        k.run()
        self.assertEqual(len(calls), 2)  # it went on after the failure
        self.assertTrue(any("history keeper round failed: broken" in m for m in said))


class NewFuturesMarket(unittest.TestCase):
    def test_the_keeper_brings_in_a_futures_market_that_has_no_history_yet(self):
        d = tempfile.mkdtemp(prefix="nexus-newfut-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            listed, now = utc(2026, 11, 10), utc(2026, 11, 15, 12)
            asked = []

            def fetch(symbol, iv, since_s, to_s=None):
                asked.append(symbol)
                a = max(since_s * 1000, listed)
                b = to_s * 1000 if to_s else now
                return futures_rows(a, max(0, min(K.FUTURES_PAGE, (b - a) // MIN)))

            k = history_keeper.Keeper(
                h, coins=["XYZ100"], fill=fetch, pause=0, pause_between=0
            )
            self.assertIsNone(
                h.top_up("XYZ100", now_ms=now, fetch=lambda *a: self.fail("asked"))
            )
            real = time.time
            time.time = lambda: now / 1000
            try:
                self.assertEqual(k.step("XYZ100"), "filled")
            finally:
                time.time = real
            self.assertEqual(asked[0], "PF_US100USD")
            self.assertEqual(h.spans("XYZ100")[0][0], listed)  # from its listing
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)


class CandlesFollowTheirMinutes(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-heal-")
        self.h = K.History(os.path.join(self.dir, "h.sqlite"))

    def tearDown(self):
        self.h.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def test_a_weeks_last_minutes_reach_its_candle_when_the_slow_rebuild_runs_after_monday(
        self,
    ):
        mon = utc(2026, 11, 9)  # a Monday
        sun_end = mon - 10 * MIN  # Sunday 23:50, the week before
        self.h.add_span("BTC", "trades", sun_end - 60 * MIN, sun_end)
        week = K.bucket_start("1w", sun_end)

        def api(start, n):
            return lambda pair, iv, since: [
                [start // 1000 + 60 * i, "1", "2", "1", "1.5", "1", "3", 4]
                for i in range(n)
            ]

        # the first top-up builds the week (the slow timeframes run), the next one adds the week's last minutes within the
        # slow pause, the third one comes after Monday and after the pause
        self.h.top_up("BTC", now_ms=sun_end, fetch=api(sun_end, 1))
        self.h.top_up("BTC", now_ms=mon, fetch=api(sun_end, 10), slow_tfs_every=600)
        self.h._slow_at["BTC"] = -1e18  # the pause is over
        self.h.top_up(
            "BTC", now_ms=mon + 5 * MIN, fetch=api(mon, 5), slow_tfs_every=600
        )
        stored = self.h.rows("BTC", "1w", week, week)[0]
        self.assertAlmostEqual(
            stored[5], 30.0
        )  # all ten of Sunday's last minutes, 3 each

    def test_the_check_rebuilds_a_candle_whose_volume_is_not_the_sum_of_its_minutes(
        self,
    ):
        t = utc(2026, 11, 10, 22)
        self.h.insert_m1(
            "BTC", [(t + i * MIN, 1.0, 2.0, 0.5, 1.5, 1.0, 1) for i in range(30)]
        )
        self.h.add_span("BTC", "trades", t, t + 60 * MIN)
        self.h.rebuild_agg("BTC")
        self.h.insert_m1(
            "BTC", [(t + 45 * MIN, 1.5, 3.0, 1.4, 2.5, 7.0, 1)]
        )  # a minute stored after its hour was built
        self.assertEqual(self.h.rows("BTC", "1h", t, t)[0][5], 30.0)
        got = self.h.heal_agg("BTC", t, t + 120 * MIN)
        self.assertIn("1h", got)
        self.assertEqual(self.h.rows("BTC", "1h", t, t)[0][5], 37.0)
        self.assertEqual(
            self.h.rows("BTC", "1h", t, t)[0][4], 2.5
        )  # its close is the late minute's
        self.assertEqual(
            self.h.heal_agg("BTC", t, t + 120 * MIN), []
        )  # equal now: nothing to do


class FuturesFeedEdges(unittest.TestCase):
    """The review of 2026-11-15: a futures feed that lags or answers nothing never marks minutes covered it did not send."""

    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-fedge-")
        self.h = K.History(os.path.join(self.dir, "h.sqlite"))

    def tearDown(self):
        self.h.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def test_a_feed_that_lags_covers_only_to_its_last_candle(self):
        start = utc(2026, 11, 15, 12)
        self.h.add_span("GOLD", "futures", start - 60 * MIN, start)
        rows = futures_rows(start - MIN, 5)  # its last candle is 12:03, now is 12:10
        got = self.h.top_up(
            "GOLD", now_ms=start + 10 * MIN, fetch=lambda p, iv, since: rows
        )
        self.assertEqual(self.h.covered_until("GOLD"), start + 4 * MIN)
        self.assertEqual(got, 4)

    def test_an_empty_answer_is_a_failed_read_and_never_covered(self):
        listed, now = utc(2026, 11, 10), utc(2026, 11, 15)
        calls = []

        def fetch(symbol, iv, since_s, to_s=None):
            calls.append(since_s)
            if len(calls) == 2:
                return []  # the feed failed once
            a = max(since_s * 1000, listed)
            b = to_s * 1000 if to_s else now
            return futures_rows(a, max(0, min(K.FUTURES_PAGE, (b - a) // MIN)))

        self.h.fill_futures(
            "GOLD", now_ms=now, fetch=fetch, pause=0, log=lambda m: None
        )
        reached = self.h.covered_until("GOLD")
        self.assertEqual(
            reached, listed + K.FUTURES_PAGE * MIN
        )  # covered to the last candle read, not past the empty answer
        self.h.fill_futures(
            "GOLD", now_ms=now, fetch=fetch, pause=0, log=lambda m: None
        )
        self.assertEqual(
            self.h.covered_until("GOLD"), now
        )  # the next fill went on from there
        self.assertEqual(self.h.gaps("GOLD", listed, now), [])

    def test_the_keeper_says_once_that_a_spot_market_has_no_history(self):
        said = []
        k = history_keeper.Keeper(
            self.h,
            coins=["HYPE"],
            log=said.append,
            ohlc=lambda *a: self.fail("asked Kraken"),
        )
        self.assertEqual(k.step("HYPE"), "waiting")
        self.assertEqual(k.step("HYPE"), "waiting")
        self.assertEqual(len([m for m in said if "HYPE: no history yet" in m]), 1)


if __name__ == "__main__":
    unittest.main()
