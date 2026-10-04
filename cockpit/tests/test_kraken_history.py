"""The Kraken candle history (cockpit/server/kraken_history.py): boundaries, coverage, trades into 1m, the higher timeframes and
the remote archive reader. Offline: fake trades, a fake file server, a temporary database.
Run with: npm run test:server"""

import calendar
import io
import os
import shutil
import tempfile
import time
import unittest
import zipfile

import test_server as base  # noqa: F401 - imported first so no test ever touches the real cockpit/data

import kraken_history as K

MIN = 60000


def utc(*a):
    return calendar.timegm(a + (0,) * (6 - len(a))) * 1000


class Boundaries(unittest.TestCase):
    def test_minutes_hours_and_days_are_utc_multiples(self):
        t = utc(2026, 9, 28, 13, 47) + 12345
        self.assertEqual(K.bucket_start("5m", t), utc(2026, 9, 28, 13, 45))
        self.assertEqual(K.bucket_start("4h", t), utc(2026, 9, 28, 12, 0))
        self.assertEqual(K.bucket_start("1d", t), utc(2026, 9, 28))

    def test_weeks_start_monday_and_months_on_the_first(self):
        self.assertEqual(
            K.bucket_start("1w", utc(2026, 9, 28, 13)), utc(2026, 9, 28)
        )  # a Monday
        self.assertEqual(
            K.bucket_start("1w", utc(2026, 10, 4, 23, 59)), utc(2026, 9, 28)
        )  # the Sunday after
        self.assertEqual(K.bucket_start("1w", utc(2026, 10, 5)), utc(2026, 10, 5))
        self.assertEqual(
            K.bucket_start("1M", utc(2026, 2, 28, 23, 59)), utc(2026, 2, 1)
        )


class Store(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-hist-")
        self.h = K.History(os.path.join(self.dir, "h.sqlite"))

    def tearDown(self):
        self.h.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def test_gaps_are_what_no_span_covers(self):
        self.h.add_span("BTC", "archive", 0, 100 * MIN)
        self.h.add_span("BTC", "trades", 100 * MIN, 150 * MIN)
        self.h.add_span("BTC", "trades", 200 * MIN, 250 * MIN)
        self.assertEqual(self.h.covered_until("BTC"), 250 * MIN)
        self.assertEqual(
            self.h.gaps("BTC", 50 * MIN, 300 * MIN),
            [[150 * MIN, 200 * MIN], [250 * MIN, 300 * MIN]],
        )

    def test_a_stored_candle_is_never_changed(self):
        self.h.insert_m1("BTC", [(0, 1, 2, 0.5, 1.5, 10, 3)])
        self.h.insert_m1("BTC", [(0, 9, 9, 9, 9, 9, 9)])
        self.assertEqual(self.h.rows("BTC", "1m", 0, 0), [[0, 1, 2, 0.5, 1.5, 10]])

    def test_trades_become_1m_candles_and_the_open_minute_is_never_written(self):
        start = utc(2026, 7, 1)
        self.h.add_span("ETH", "archive", start - 10 * MIN, start)
        trades = [
            (100.0, 1.0, (start + 5000) / 1000),
            (102.0, 2.0, (start + 20000) / 1000),
            (99.0, 1.0, (start + 50000) / 1000),
            (101.0, 1.0, (start + MIN + 1000) / 1000),
            (105.0, 1.0, (start + 3 * MIN + 1000) / 1000),
        ]
        now = start + 3 * MIN + 30000  # the minute of the last trade is still open
        pages = [
            (trades, str((start + 3 * MIN + 1000) * 1_000_000)),
            ([], str((start + 3 * MIN + 1000) * 1_000_000)),
        ]
        calls = []

        def fake(pair, since_ns):
            calls.append(since_ns)
            return pages[min(len(calls) - 1, 1)]

        self.h.fill_trades("ETH", now_ms=now, fetch=fake, pause=0, log=lambda m: None)
        rows = self.h.rows("ETH", "1m", start, now)
        self.assertEqual(
            rows,
            [
                [start, 100.0, 102.0, 99.0, 99.0, 4.0],
                [start + MIN, 101.0, 101.0, 101.0, 101.0, 1.0],
            ],
        )
        self.assertEqual(
            self.h.covered_until("ETH"), start + 3 * MIN
        )  # up to the open minute, never into it
        self.assertEqual(calls[0], start * 1_000_000)

    def test_higher_timeframes_are_built_from_1m(self):
        t0 = utc(2026, 9, 28, 0, 0)
        self.h.insert_m1(
            "SOL",
            [(t0 + i * MIN, 10 + i, 11 + i, 9 + i, 10.5 + i, 1, 1) for i in range(10)],
        )
        self.h.rebuild_agg("SOL")
        self.assertEqual(
            self.h.rows("SOL", "5m", t0, t0 + 5 * MIN),
            [[t0, 10, 15, 9, 14.5, 5], [t0 + 5 * MIN, 15, 20, 14, 19.5, 5]],
        )
        self.assertEqual(self.h.rows("SOL", "1w", t0, t0), [[t0, 10, 20, 9, 19.5, 10]])


class FakeServer:
    """Serves one byte string split into parts, with HEAD and Range, like Kraken's file server."""

    class Resp(io.BytesIO):
        def __init__(self, data, headers):
            super().__init__(data)
            self.headers = headers

        def __enter__(self):
            return self

        def __exit__(self, *a):
            self.close()

    def __init__(self, blob, parts):
        n = -(-len(blob) // parts)
        self.parts = [blob[i * n : (i + 1) * n] for i in range(parts)]
        self.requests = 0

    def __call__(self, req, timeout=None):
        self.requests += 1
        data = self.parts[int(req.full_url[-2:])]
        if req.get_method() == "HEAD":
            return self.Resp(b"", {"Content-Length": str(len(data))})
        a, b = req.headers["Range"].split("=")[1].split("-")
        return self.Resp(data[int(a) : int(b) + 1], {})


class RemoteArchive(unittest.TestCase):
    def test_a_zip_split_into_parts_is_read_by_ranges_across_part_boundaries(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("MANIFEST.json", "{}")
            z.writestr(
                "XBTUSD_1.csv",
                "".join(
                    f"{1700000000 + 60 * i},1,2,0.5,1.5,3,4\n" for i in range(5000)
                ),
            )
            z.writestr("ETHUSD_1.csv", "1700000000,5,6,4,5.5,1,1\n")
        server = FakeServer(buf.getvalue(), 3)
        r = K.RemoteParts(base="https://x", name="a.zip", parts=3, opener=server)
        r.BLOCK = 4096  # small blocks, so reads cross part boundaries
        z = zipfile.ZipFile(r)
        members = K.archive_members(z)
        self.assertEqual(sorted(members), ["BTC", "ETH"])
        text = z.read(members["BTC"]).decode()
        self.assertEqual(len(text.splitlines()), 5000)


if __name__ == "__main__":
    unittest.main()


class ServedByTheCandleStore(unittest.TestCase):
    """A range older than Kraken's API window comes from the local Kraken history: exact, not approx, complete when covered."""

    def test_a_gone_range_is_filled_from_the_local_history(self):
        import candle_store

        d = tempfile.mkdtemp(prefix="nexus-cs-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            ms = 5 * MIN
            base_t = (
                1789800000  # seconds, a 5m boundary: Kraken's API window starts here
            )
            old = base_t * 1000 - 20 * ms
            h.insert_m1(
                "ALGO",
                [(old + i * MIN, 1.0, 1.1, 0.9, 1.05, 2.0, 1) for i in range(100)],
            )
            h.add_span("ALGO", "archive", old, base_t * 1000)
            h.rebuild_agg("ALGO")

            def fake(
                pair, interval, since
            ):  # a full page: everything before base_t is older than the API keeps
                return [
                    [base_t + i * 300, "1", "1.2", "0.9", "1.1", "1.1", "5", 3]
                    for i in range(720)
                ]

            store = candle_store.CandleStore(
                os.path.join(d, "c.sqlite"),
                fetch=fake,
                clock=lambda: base_t + 720 * 300,
                min_gap=0,
                local=h,
            )
            got = store.get(
                "ALGO", "5m", old, base_t * 1000 + 2 * ms, with_forming=False
            )
            self.assertEqual(
                [c[0] for c in got["candles"]][:3], [old, old + ms, old + 2 * ms]
            )
            self.assertEqual(len(got["candles"]), 23)
            self.assertFalse(got["approx"])
            self.assertFalse(got["gone"])
            self.assertEqual(got["source"], "kraken")
            store.close()
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_candles_the_history_covers_are_served_without_asking_kraken(self):
        import candle_store

        d = tempfile.mkdtemp(prefix="nexus-local-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            ms = 5 * MIN
            start = 1789800000 * 1000
            h.insert_m1(
                "ALGO",
                [(start + i * MIN, 1.0, 1.1, 0.9, 1.05, 2.0, 1) for i in range(100)],
            )
            h.add_span("ALGO", "trades", start, start + 100 * MIN)
            h.rebuild_agg("ALGO")
            calls = []

            def fake(pair, interval, since):
                calls.append(since)
                return [
                    [int(since) + i * 300, "1", "1.2", "0.9", "1.1", "1.1", "5", 3]
                    for i in range(3)
                ]

            now = (
                start + 100 * MIN
            )  # the history reaches now: every closed 5m candle is local
            store = candle_store.CandleStore(
                os.path.join(d, "c.sqlite"),
                fetch=fake,
                clock=lambda: now // 1000,
                min_gap=0,
                local=h,
            )
            got = store.get("ALGO", "5m", start, now - ms, with_forming=False)
            self.assertEqual(calls, [])
            self.assertEqual(len(got["candles"]), 20)
            self.assertTrue(got["complete"])
            self.assertEqual(got["candles"][0][:5], [start, 1.0, 1.1, 0.9, 1.05])
            store.close()
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_the_forming_candles_of_every_timeframe_come_from_one_call_and_the_local_minutes(
        self,
    ):
        import candle_store

        d = tempfile.mkdtemp(prefix="nexus-form-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            day = utc(2026, 10, 3, 0, 0)
            now = (
                day + 15 * 60 * MIN + 30 * 1000
            )  # 15:00:30 UTC: the day opened 900 minutes ago, more than Kraken's 720
            # the local history holds the day up to 12:00 (its keeper is a little behind), Kraken's recent minutes the rest
            h.insert_m1(
                "ALGO",
                [
                    (day + i * MIN, 1.0, 2.0 if i == 5 else 1.5, 0.5, 1.2, 1.0, 1)
                    for i in range(720)
                ],
            )
            h.add_span("ALGO", "trades", day - 60 * MIN, day + 720 * MIN)
            calls = []

            def fake(pair, interval, since):
                calls.append(interval)
                t0 = (now - 720 * MIN) // 1000 // 60 * 60
                return [
                    [
                        t0 + 60 * i,
                        "1.2",
                        "1.3" if i != 700 else "3.0",
                        "0.9",
                        "1.25",
                        "1.25",
                        "2",
                        1,
                    ]
                    for i in range(721)
                ]

            store = candle_store.CandleStore(
                os.path.join(d, "c.sqlite"),
                fetch=fake,
                clock=lambda: now // 1000,
                min_gap=0,
                local=h,
            )
            got = {
                tf: store.forming("ALGO", tf, now)
                for tf in ("1m", "5m", "15m", "1h", "4h", "1d")
            }
            self.assertEqual(calls, [1])  # one call for every timeframe
            self.assertEqual(got["1d"][0], day)
            self.assertEqual(got["1d"][1], 1.0)  # the day's first minute is local
            self.assertEqual(
                got["1d"][2], 3.0
            )  # the high came in Kraken's recent minutes
            self.assertEqual(got["1d"][4], 1.25)
            self.assertEqual(got["1h"][0], day + 15 * 60 * MIN)
            self.assertEqual(got["1m"][0], day + 15 * 60 * MIN)
            store.close()
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_stored_only_answers_at_once_without_asking_kraken(self):
        import candle_store

        d = tempfile.mkdtemp(prefix="nexus-stored-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            start = 1789800000 * 1000
            h.insert_m1(
                "ALGO",
                [(start + i * MIN, 1.0, 1.1, 0.9, 1.05, 2.0, 1) for i in range(60)],
            )
            h.add_span("ALGO", "trades", start, start + 60 * MIN)
            h.rebuild_agg("ALGO")
            calls = []

            def fake(pair, interval, since):
                calls.append(since)
                return []

            now = (
                start + 200 * MIN
            )  # the history ends 140 minutes before now: a full answer would ask Kraken
            store = candle_store.CandleStore(
                os.path.join(d, "c.sqlite"),
                fetch=fake,
                clock=lambda: now // 1000,
                min_gap=0,
                local=h,
            )
            got = store.get(
                "ALGO", "5m", start, now, with_forming=False, allow_fetch=False
            )
            self.assertEqual(calls, [])
            self.assertEqual(len(got["candles"]), 12)  # what the history holds
            store.close()
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_an_unreachable_kraken_still_answers_the_stored_candles_marked_missing(
        self,
    ):
        """2026-10-04: the company proxy's certificate made every Kraken call fail; the whole request failed with a 502 and the
        chart and the Nexus table lost every candle the history already held. Now the stored candles come back, marked missing,
        with the reason, so the page can say the newest candles are not there."""
        import candle_store

        d = tempfile.mkdtemp(prefix="nexus-down-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            start = 1789800000 * 1000
            h.insert_m1(
                "ALGO",
                [(start + i * MIN, 1.0, 1.1, 0.9, 1.05, 2.0, 1) for i in range(60)],
            )
            h.add_span("ALGO", "trades", start, start + 60 * MIN)
            h.rebuild_agg("ALGO")

            def down(pair, interval, since):
                raise candle_store.UpstreamError(
                    "Kraken could not be reached: certificate verify failed"
                )

            now = start + 200 * MIN
            store = candle_store.CandleStore(
                os.path.join(d, "c.sqlite"),
                fetch=down,
                clock=lambda: now // 1000,
                min_gap=0,
                local=h,
            )
            got = store.get("ALGO", "5m", start, now, with_forming=True)
            self.assertEqual(len(got["candles"]), 12)  # what the history holds
            self.assertTrue(got["missing"])
            self.assertFalse(got["complete"])
            self.assertIn("certificate", got["upstreamError"])
            store.close()
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_weekly_and_monthly_past_the_history_come_from_daily_candles(self):
        import candle_store
        import server

        d = tempfile.mkdtemp(prefix="nexus-long-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            mon = utc(2026, 9, 7, 0, 0)  # a Monday
            # the history covers Monday 7 to Wednesday 9 (3 days of minutes), the week is not complete from it
            h.insert_m1(
                "ALGO",
                [(mon + i * MIN, 1.0, 1.1, 0.9, 1.0, 1.0, 1) for i in range(3 * 1440)],
            )
            h.add_span("ALGO", "trades", mon, mon + 3 * 1440 * MIN)
            h.rebuild_agg("ALGO")
            now = mon + 9 * 86400000 + 3600000  # Wednesday 16 Sept, 01:00
            day = 86400000

            def fake(
                pair, interval, since
            ):  # Kraken's daily candles from Monday 7 to Wednesday 16 (open)
                return [
                    [
                        (mon + k * day) // 1000,
                        "1",
                        str(2 + k),
                        "0.5",
                        str(1 + k / 10),
                        "1",
                        "10",
                        1,
                    ]
                    for k in range(10)
                ]

            store = candle_store.CandleStore(
                os.path.join(d, "c.sqlite"),
                fetch=fake,
                clock=lambda: now // 1000,
                min_gap=0,
                local=h,
            )
            old = server._candles["store"]
            server._candles["store"] = store
            try:
                got = server.long_candles("ALGO", "1w", mon - 7 * day, now, now=now)
            finally:
                server._candles["store"] = old
            # the week of 7 Sept, complete: from the daily candles (the history held only 3 of its days)
            self.assertEqual([c[0] for c in got["candles"]], [mon])
            self.assertEqual(
                got["candles"][0][2], 2 + 6
            )  # the highest daily high of the week (Sunday 13)
            self.assertEqual(got["candles"][0][4], 1 + 6 / 10)  # Sunday's close
            self.assertEqual(
                got["forming"][0], mon + 7 * day
            )  # the week of now is the forming one
            store.close()
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)


class TopUp(unittest.TestCase):
    def test_new_minutes_come_from_the_ohlc_api_and_a_minute_without_trades_is_not_a_candle(
        self,
    ):
        d = tempfile.mkdtemp(prefix="nexus-top-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            start = utc(2026, 9, 28, 10, 0)
            h.add_span("BTC", "trades", start - 60 * MIN, start)
            api = [
                [
                    start // 1000 + 60 * i,
                    "1",
                    "2",
                    "0.5",
                    "1.5",
                    "1.2",
                    "3",
                    0 if i == 1 else 4,
                ]
                for i in range(4)
            ]
            got = h.top_up(
                "BTC", now_ms=start + 3 * MIN + 5000, fetch=lambda pair, iv, since: api
            )
            self.assertEqual(got, 2)  # minute 1 had no trades, minute 3 is still open
            self.assertEqual(
                [r[0] for r in h.rows("BTC", "1m", start, start + 10 * MIN)],
                [start, start + 2 * MIN],
            )
            self.assertEqual(h.covered_until("BTC"), start + 3 * MIN)
            self.assertEqual(h.rows("BTC", "5m", start, start)[0][5], 6.0)
            # coverage that ends before the API's window cannot be topped up
            h.add_span("ETH", "trades", start - 2000 * MIN, start - 1000 * MIN)
            self.assertIsNone(
                h.top_up("ETH", now_ms=start, fetch=lambda pair, iv, since: api)
            )
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)


class TradePages(unittest.TestCase):
    def test_the_trade_a_page_repeats_from_the_page_before_is_counted_once(self):
        d = tempfile.mkdtemp(prefix="nexus-pages-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            start = utc(2026, 7, 1)
            h.add_span("JTO", "archive", start - MIN, start)
            t = lambda s: (start + s * 1000) / 1000  # noqa: E731
            pages = [
                (
                    [(1.0, 1.0, t(1), 10), (2.0, 1.0, t(2), 11)],
                    str((start + 2000) * 1_000_000),
                ),
                (
                    [(2.0, 1.0, t(2), 11), (3.0, 1.0, t(3), 12)],
                    str((start + 3000) * 1_000_000),
                ),  # starts with trade 11 again
                ([], str((start + 3000) * 1_000_000)),
            ]
            it = iter(pages)
            h.fill_trades(
                "JTO",
                now_ms=start + 2 * MIN,
                fetch=lambda pair, since: next(it),
                pause=0,
                log=lambda m: None,
            )
            self.assertEqual(
                h.rows("JTO", "1m", start, start), [[start, 1.0, 3.0, 1.0, 3.0, 3.0]]
            )  # 3 trades, not 4
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)


class KeeperFillsTheGap(unittest.TestCase):
    def test_a_coin_far_behind_is_filled_in_slices_until_the_api_reaches_it(self):
        d = tempfile.mkdtemp(prefix="nexus-keeper-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            start = utc(2026, 7, 1)
            h.add_span("JTO", "archive", start - 60 * MIN, start)
            now = start + 6 * 3600000  # six hours later, as far as the clock goes
            pages = []

            def trades(
                pair, since_ns
            ):  # one trade a minute, 100 per page, from the cursor on
                first = max(int(since_ns // 1_000_000), start)
                rows = [
                    (
                        1.0 + i,
                        1.0,
                        (first + i * MIN) / 1000,
                        1000 + (first - start) // MIN + i,
                    )
                    for i in range(100)
                    if first + i * MIN < now
                ]
                pages.append(len(rows))
                return rows, str((first + 99 * MIN) * 1_000_000) if rows else str(
                    since_ns
                )

            # the OHLC API of the test only reaches back half an hour, so the gap of six hours needs the trades
            def ohlc(pair, iv, since):
                return [
                    [(now - 30 * MIN) // 1000 + 60 * i, "1", "1", "1", "1", "1", "1", 1]
                    for i in range(30)
                ]

            k = K.Keeper(
                h, coins=["JTO"], slice_calls=2, fill=trades, pause=0, ohlc=ohlc
            )
            real_now = time.time
            time.time = lambda: now / 1000  # the keeper and the fill read the clock
            try:
                did = [k.step("JTO") for _ in range(6)]
            finally:
                time.time = real_now
            self.assertEqual(did[0], "filled")
            self.assertGreater(did.count("filled"), 1)  # it needed more than one slice
            self.assertEqual(
                did[-1], "topped-up"
            )  # and the API took over once the gap was closed
            self.assertEqual(h.covered_until("JTO"), now // MIN * MIN)
            self.assertEqual(k.behind, set())
            self.assertEqual(
                len(h.rows("JTO", "1m", start, now)), 360
            )  # one trade a minute, none missing, none doubled
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)
