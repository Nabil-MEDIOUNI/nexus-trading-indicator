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
import history_keeper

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

    def test_higher_timeframes_short_of_their_minutes_are_built_again(self):
        # 2026-10-16: BTC's 5m candles of 14 Oct 13:55 to 18:10 UTC were missing while every minute was there (the keeper
        # had filled two days from Kraken's trades); the chart showed the hole and called the range complete
        t0 = utc(2026, 10, 14, 12)
        self.h.insert_m1(
            "BTC", [(t0 + k * MIN, 100, 101, 99, 100, 1, 1) for k in range(6 * 60)]
        )
        self.h.rebuild_agg("BTC", frm=t0)
        with self.h.lock:  # the hole: the 5m and 15m candles of two hours gone
            self.h.db.execute(
                "DELETE FROM agg WHERE pair='BTC' AND tf IN ('5m', '15m') AND t>=? AND t<?",
                (t0 + 2 * 60 * MIN, t0 + 4 * 60 * MIN),
            )
        self.assertEqual(len(self.h.rows("BTC", "5m", t0, t0 + 6 * 60 * MIN)), 48)
        healed = self.h.heal_agg("BTC", t0 - 60 * MIN, t0 + 6 * 60 * MIN)
        self.assertEqual(healed, ["5m", "15m"])
        self.assertEqual(len(self.h.rows("BTC", "5m", t0, t0 + 6 * 60 * MIN)), 72)
        self.assertEqual(
            self.h.heal_agg("BTC", t0, t0 + 6 * 60 * MIN), []
        )  # whole: nothing to do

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


class Coverage(unittest.TestCase):
    """2026-10-19, the trader: "changing timeframes, changing coins, opening a trade, everywhere so slow". 95 percent of a
    candle request went to spans(): the keeper adds a coverage row about every minute per coin (130,000 rows, up to 15,000 a
    coin, no index), and every request read and merged all of a coin's rows twice."""

    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-hist-")
        self.path = os.path.join(self.dir, "h.sqlite")
        self.h = K.History(self.path)

    def tearDown(self):
        self.h.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def test_ten_thousand_rows_answer_at_once_and_stay_true_after_an_add_and_another_process_delete(
        self,
    ):
        import sqlite3
        import time as tm

        m = 60000
        with self.h.lock:
            self.h.db.executemany(
                "INSERT INTO span VALUES (?,?,?,?)",
                [("BTC", "ohlc", k * m, (k + 1) * m) for k in range(10000)],
            )
            self.h.db.commit()
        self.assertEqual(self.h.spans("BTC"), [[0, 10000 * m]])
        t = tm.perf_counter()
        for _ in range(50):
            self.h.spans("BTC")
            self.h.gaps("BTC", 0, 10000 * m)
        self.assertLess((tm.perf_counter() - t) / 50, 0.002)  # was about 30 ms a call
        # the server's own keeper adds a span: seen at once
        self.h.add_span("BTC", "ohlc", 10001 * m, 10002 * m)
        self.assertEqual(self.h.spans("BTC"), [[0, 10000 * m], [10001 * m, 10002 * m]])
        self.assertEqual(self.h.covered_until("BTC"), 10002 * m)
        # another process (tools/kraken_history.py repair) deletes spans: seen on the next read
        other = sqlite3.connect(self.path)
        other.execute("DELETE FROM span WHERE pair='BTC' AND t0 >= ?", (5000 * m,))
        other.commit()
        other.close()
        self.assertEqual(self.h.spans("BTC"), [[0, 5000 * m]])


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
            # a range that starts before the market's first minute is still the history's (the stress test found the
            # daily candles before 2024 missing on four coins because the time before the first trade counted as a gap)
            got = store.get(
                "ALGO", "5m", start - 50 * MIN, now - ms, with_forming=False
            )
            self.assertEqual(calls, [])
            self.assertEqual(len(got["candles"]), 20)
            self.assertEqual(got["candles"][0][0], start)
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

    def test_a_kraken_answer_past_the_callers_clock_never_marks_a_minute_it_did_not_store(
        self,
    ):
        """The review of 2026-11-18: the caller's now is taken before its turn, Kraken answers seconds later and can hold a
        minute that closed after it. That minute is not stored (past the caller's last closed one), so it must not be marked
        covered either: a later answer has its candle or says it is missing, never complete without it."""
        import candle_store

        d = tempfile.mkdtemp(prefix="nexus-late-minute-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            day = utc(2026, 11, 2)
            now = (
                day + 599 * MIN + 58 * 1000
            )  # 09:59:58: the caller's last closed minute is 09:58
            h.insert_m1(
                "ALGO",
                [(day + i * MIN, 1.0, 1.1, 0.9, 1.05, 2.0, 1) for i in range(590)],
            )
            h.add_span("ALGO", "trades", day, day + 590 * MIN)
            h.rebuild_agg("ALGO")
            late = (
                day + 601 * MIN
            )  # Kraken answers at 10:01:03: 09:59 and 10:00 closed, 10:01 forming

            def fake(pair, interval, since):
                t0 = int(since) // 60 * 60 + 60
                return [
                    [t, "1.1", "1.2", "1.0", "1.15", "1.15", "3", 1]
                    for t in range(t0, late // 1000 + 1, 60)
                ]

            clock = [now // 1000]
            store = candle_store.CandleStore(
                os.path.join(d, "c.sqlite"),
                fetch=fake,
                clock=lambda: clock[0],
                min_gap=0,
                local=h,
            )
            store.get(
                "ALGO", "1m", now - 999 * MIN, now + MIN, now=now, with_forming=True
            )
            later = late + 30 * 1000
            clock[0] = later // 1000
            got = store.get(
                "ALGO",
                "1m",
                now - 60 * MIN,
                later,
                now=later,
                with_forming=False,
                allow_fetch=False,
            )
            have = {c[0] for c in got["candles"]}
            for minute in (day + 599 * MIN, day + 600 * MIN):
                self.assertTrue(
                    minute in have or got.get("missing"),
                    f"{minute}: neither stored nor said missing ({got.get('missing')}, holes {got.get('holes')})",
                )
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_a_full_1m_answer_near_now_asks_kraken_once_for_its_newest_minutes_and_its_forming_one(
        self,
    ):
        """2026-11-18: a full 1m answer near now made two Kraken calls one after the other, the minutes past the history
        keeper (ensure) and the coin's last 720 minutes (the forming candle), each 1 to 5 s on the trader's network. The last
        720 minutes hold both: one call, its closed minutes stored as every 1m answer of Kraken is."""
        import candle_store

        d = tempfile.mkdtemp(prefix="nexus-one-call-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            day = utc(2026, 11, 2)
            now = day + 600 * MIN + 30 * 1000  # 10:00:30, the keeper reached 09:50
            h.insert_m1(
                "ALGO",
                [(day + i * MIN, 1.0, 1.1, 0.9, 1.05, 2.0, 1) for i in range(590)],
            )
            h.add_span("ALGO", "trades", day, day + 590 * MIN)
            h.rebuild_agg("ALGO")
            calls = []

            def fake(pair, interval, since):
                calls.append((interval, since))
                t0 = int(since) // 60 * 60 + 60
                # Kraken's minutes since `since`, the last one forming
                return [
                    [t, "1.1", "1.2", "1.0", "1.15", "1.15", "3", 1]
                    for t in range(t0, now // 1000 // 60 * 60 + 1, 60)
                ]

            store = candle_store.CandleStore(
                os.path.join(d, "c.sqlite"),
                fetch=fake,
                clock=lambda: now // 1000,
                min_gap=0,
                local=h,
            )
            got = store.get("ALGO", "1m", now - 999 * MIN, now + MIN, with_forming=True)
            self.assertEqual(len(calls), 1, calls)
            times = [c[0] for c in got["candles"]]
            # every closed minute to the last one, the history's and Kraken's, then the forming one
            self.assertEqual(times[-1], day + 599 * MIN)
            self.assertEqual(times[-11:], [day + (589 + k) * MIN for k in range(11)])
            self.assertEqual(got["forming"][0], day + 600 * MIN)
            self.assertFalse(got["missing"])
            self.assertEqual(got["holes"], [])
            store.close()
            h.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_a_kraken_call_waiting_its_turn_holds_no_other_series(self):
        """2026-11-18: the 0.3 s between two Kraken calls was waited out holding the lock every series takes first, so an
        answer of another coin that needed no call at all waited too (up to 290 ms in the probe's trace). The calls stay 0.3 s
        apart, the wait holds nothing else."""
        import threading

        import candle_store

        d = tempfile.mkdtemp(prefix="nexus-turn-")
        try:
            store = candle_store.CandleStore(
                os.path.join(d, "c.sqlite"), fetch=lambda *a: [], min_gap=0.6
            )
            store._wait_turn()  # a call just went out: the next waits 0.6 s
            t = threading.Thread(target=store._wait_turn)
            t.start()
            time.sleep(0.1)
            t0 = time.monotonic()
            with store._key_lock(("ETH", "5m")):
                took = time.monotonic() - t0
            t.join()
            self.assertLess(took, 0.2)
            # and the calls are still spaced: two more turns take at least 0.6 s each
            t0 = time.monotonic()
            store._wait_turn()
            store._wait_turn()
            self.assertGreaterEqual(time.monotonic() - t0, 1.1)
            store.close()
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

    def test_stored_only_builds_the_forming_candle_from_the_stored_minutes_without_asking_kraken(
        self,
    ):
        """2026-11-18: a coin switch on the trader's desk waited 1.2 to 2.5 s for one Kraken call (the coin's last 720 minutes)
        even on fetch=0, because the forming candle was still asked from Kraken. A stored only answer builds it from the
        minutes the history holds since the candle opened, up to where it reaches: what was known then, never later."""
        import candle_store

        d = tempfile.mkdtemp(prefix="nexus-stored-forming-")
        try:
            h = K.History(os.path.join(d, "h.sqlite"))
            day = utc(2026, 11, 2)  # a 4h boundary
            # minutes of the day before and the first 60 minutes of this 4h candle, then the keeper has not come further
            h.insert_m1(
                "ALGO",
                [
                    (
                        day - 240 * MIN + i * MIN,
                        1.0,
                        1.0 + (i % 7) / 100,
                        0.95,
                        1.01,
                        2.0,
                        1,
                    )
                    for i in range(300)
                ],
            )
            h.add_span("ALGO", "trades", day - 240 * MIN, day + 60 * MIN)
            h.rebuild_agg("ALGO")
            calls = []

            def fake(pair, interval, since):
                calls.append((interval, since))
                return []

            now = day + 90 * MIN
            store = candle_store.CandleStore(
                os.path.join(d, "c.sqlite"),
                fetch=fake,
                clock=lambda: now // 1000,
                min_gap=0,
                local=h,
            )
            got = store.get(
                "ALGO", "4h", day - 240 * MIN, now, with_forming=True, allow_fetch=False
            )
            self.assertEqual(calls, [])
            minutes = h.rows("ALGO", "1m", day, day + 59 * MIN)
            self.assertEqual(len(minutes), 60)
            self.assertEqual(
                got["forming"],
                [
                    day,
                    minutes[0][1],
                    max(r[2] for r in minutes),
                    min(r[3] for r in minutes),
                    minutes[-1][4],
                    sum(r[5] for r in minutes),
                ],
            )
            # the forming 1m candle is a minute the history cannot hold yet: none, and still no call
            got = store.get(
                "ALGO", "1m", now - 30 * MIN, now, with_forming=True, allow_fetch=False
            )
            self.assertIsNone(got["forming"])
            self.assertEqual(calls, [])
            # a week asked stored only reads its newest days without a call too
            import server

            old = server.market_candles._candles["store"]
            server.market_candles._candles["store"] = store
            try:
                server.market_candles.long_candles(
                    "ALGO", "1w", day - 70 * 86400000, now, now=now, allow_fetch=False
                )
            finally:
                server.market_candles._candles["store"] = old
            self.assertEqual(calls, [])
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
            old = server.market_candles._candles["store"]
            server.market_candles._candles["store"] = store
            try:
                got = server.market_candles.long_candles(
                    "ALGO", "1w", mon - 7 * day, now, now=now
                )
            finally:
                server.market_candles._candles["store"] = old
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

            k = history_keeper.Keeper(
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


class OneKeeper(unittest.TestCase):
    """2026-10-05, the trader's server log: "market map update failed: build-map: database is locked" and "history update
    failed: Kraken: EGeneral:Too many requests". Two servers ran on one computer, each with its own keeper, warmer and map
    builder on the same databases and the same Kraken limit."""

    def test_only_one_server_on_a_computer_does_the_background_work(self):
        d = tempfile.mkdtemp(prefix="nexus-lock-")
        try:
            path = os.path.join(d, "kraken-history.sqlite.keeper.lock")
            first = history_keeper.take_lock(path)
            self.assertIsNotNone(first)
            self.assertIsNone(
                history_keeper.take_lock(path)
            )  # a second server: it only reads
            first.close()  # the first server stops (the system frees the lock however it ends)
            again = history_keeper.take_lock(path)
            self.assertIsNotNone(again)  # and the other takes over
            again.close()
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_a_rate_limit_is_waited_out_not_failed(self):
        import json as _json

        calls, waits = [], []

        class Answer:
            def __init__(self, data):
                self.data = data

            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def read(self):
                return _json.dumps(self.data).encode()

        def urlopen(req, timeout=None):
            calls.append(1)
            if len(calls) < 3:
                return Answer({"error": ["EGeneral:Too many requests"]})
            return Answer(
                {
                    "error": [],
                    "result": {
                        "ALGOUSD": [[60, "1", "2", "0.5", "1.5", "1.2", "10", 4]],
                        "last": 60,
                    },
                }
            )

        real = K.urllib.request.urlopen
        K.urllib.request.urlopen = urlopen
        try:
            rows = K.fetch_ohlc("ALGOUSD", 1, 0, sleep=waits.append)
            self.assertEqual((len(calls), rows[0][0]), (3, 60))
            self.assertEqual(waits, [3, 6])  # longer each time
            calls.clear()
            K.urllib.request.urlopen = lambda req, timeout=None: Answer(
                {"error": ["EGeneral:Too many requests"]}
            )
            with self.assertRaises(
                K.RateLimited
            ):  # it never lets up: said so, by its own name
                K.fetch_ohlc("ALGOUSD", 1, 0, sleep=lambda s: None)
        finally:
            K.urllib.request.urlopen = real

    def test_the_keeper_slows_down_when_kraken_says_so_and_says_it_once(self):
        d = tempfile.mkdtemp(prefix="nexus-keep-")
        h = K.History(os.path.join(d, "h.sqlite"))
        try:
            said = []
            k = history_keeper.Keeper(h, coins=["ALGO", "BTC"], log=said.append)
            limited = K.RateLimited("Kraken: EGeneral:Too many requests")
            self.assertEqual(
                k.failed("ALGO", limited), 30
            )  # the rest of this round is left: half a minute first
            self.assertEqual(k.failed("BTC", limited), 60)  # then longer
            self.assertEqual(k.failed("ALGO", limited), 120)
            for _ in range(5):
                k.failed("ALGO", limited)
            self.assertEqual(k.failed("ALGO", limited), 600)  # ten minutes at most
            self.assertEqual(len(said), 1)  # one line, not one a minute
            self.assertIn("slowing down", said[0])
            k.worked()
            self.assertEqual(len(said), 2)  # and one when it is back
            self.assertEqual(k.failed("ALGO", limited), 30)
            # any other failure is a coin's own: said, and the round goes on
            self.assertEqual(k.failed("BTC", RuntimeError("no such pair")), 0)
            self.assertIn("BTC: history update failed: no such pair", said[-1])
        finally:
            h.close()
            shutil.rmtree(d, ignore_errors=True)


class Audit(unittest.TestCase):
    """2026-10-05: one BTC minute (2026-09-10 08:11 UTC) had a wrong open and less volume than Kraken's own candle. Kraken's
    trades endpoint left 23 trades out of the page the fill had asked for and gave them from another starting point. The
    history now checks its hours against Kraken's own hourly candles and repairs the ones that differ."""

    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-audit-")
        self.h = K.History(os.path.join(self.dir, "h.sqlite"))
        self.hour = utc(2026, 9, 10, 8)
        # a trade every 20 s for 2 hours: (price, volume, time s, id); three more at 08:11:01 to 08:11:03, the first at a higher price
        self.trades = [
            (
                100.0 + (i % 7) * 0.1,
                1.0,
                (self.hour - 3600000) / 1000 + i * 20,
                1000 + i * 10,
            )
            for i in range(360)
        ]
        at = self.hour / 1000 + 11 * 60
        self.hidden = [
            (105.0, 0.5, at + 1, 5001),
            (104.0, 0.25, at + 2, 5002),
            (101.0, 0.25, at + 3, 5003),
        ]
        self.calls = []

    def tearDown(self):
        self.h.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def fetch(self, shown):
        """Kraken's trades from a moment on, 1000 a page; the hidden trades only when `shown(since)` says so."""

        def f(pair, since_ns):
            self.calls.append(since_ns)
            every = sorted(
                self.trades + (self.hidden if shown(since_ns) else []),
                key=lambda r: (r[2], r[3]),
            )
            page = [r for r in every if r[2] * 1e9 >= since_ns][:1000]
            return page, int(page[-1][2] * 1e9) if page else since_ns

        return f

    def ohlc(self, hours):
        """Kraken's own hourly candles of the true trades: [t s, o, h, l, c, vwap, volume, count], the open one last."""
        true = sorted(self.trades + self.hidden, key=lambda r: (r[2], r[3]))

        def f(pair, interval, since=0):
            out = []
            for h0 in hours:
                x = [r for r in true if h0 <= r[2] * 1000 < h0 + 3600000]
                if x:
                    out.append(
                        [
                            h0 // 1000,
                            x[0][0],
                            max(r[0] for r in x),
                            min(r[0] for r in x),
                            x[-1][0],
                            0,
                            sum(r[1] for r in x),
                            len(x),
                        ]
                    )
            out.append(
                [hours[-1] // 1000 + 3600, 1, 1, 1, 1, 0, 0, 0]
            )  # the hour still open
            return out

        return f

    def filled(self):
        self.h.add_span("BTC", "archive", self.hour - 2 * 3600000, self.hour - 3600000)
        self.h.fill_trades(
            "BTC",
            now_ms=self.hour + 3600000,
            fetch=self.fetch(lambda s: False),
            pause=0,
            log=lambda m: None,
        )
        self.h.rebuild_agg("BTC")
        return self.h.rows("BTC", "1m", self.hour + 11 * MIN, self.hour + 11 * MIN)[0]

    def test_an_hour_that_differs_from_krakens_own_candle_is_repaired_from_every_trade_seen(
        self,
    ):
        before = self.filled()
        self.assertEqual(
            (before[1], before[5]), (100.0 + (213 % 7) * 0.1, 3.0)
        )  # the fill never saw the three trades

        # Kraken gives them only to a request that starts in the 30 s before them (as on 2026-09-10)
        def seen_from(s):
            return (
                self.hour * 1e6 + 10.5 * 60e9
                <= s
                <= self.hour * 1e6 + 11 * 60e9 + 0.5e9
            )

        self.calls.clear()
        said = []
        res = self.h.audit(
            "BTC",
            fetch_ohlc=self.ohlc([self.hour - 3600000, self.hour]),
            fetch_trades=self.fetch(seen_from),
            now_ms=self.hour + 2 * 3600000,
            pause=0,
            sleep=lambda s: None,
            log=said.append,
        )
        self.assertEqual([(r["hour"], r["fixed"]) for r in res], [(self.hour, True)])
        after = self.h.rows("BTC", "1m", self.hour + 11 * MIN, self.hour + 11 * MIN)[0]
        self.assertEqual(
            after[1:6], [100.3, 105.0, 100.3, 100.5, 4.0]
        )  # the true high, all the volume
        self.assertEqual(
            self.h.rows("BTC", "1h", self.hour, self.hour)[0][5], 181.0
        )  # and the hour built from it
        self.assertLessEqual(
            len(self.calls), 61
        )  # one request a minute of the hour at most
        self.assertIn("repaired", said[0])
        kept = self.h._meta(f"audit:BTC:{self.hour}")[
            "replaced"
        ]  # the minutes as they were, kept with the record
        self.assertEqual([r[5] for r in kept if r[0] == self.hour + 11 * MIN], [3.0])
        # the hour before was right and is left alone; nothing is asked twice
        self.calls.clear()
        again = self.h.audit(
            "BTC",
            fetch_ohlc=self.ohlc([self.hour - 3600000, self.hour]),
            fetch_trades=self.fetch(seen_from),
            now_ms=self.hour + 2 * 3600000,
            pause=0,
            sleep=lambda s: None,
        )
        self.assertEqual((again, self.calls), ([], []))

    def test_an_hour_krakens_trades_never_add_up_to_is_left_as_it_is_and_not_asked_again(
        self,
    ):
        self.filled()
        never = self.fetch(lambda s: False)
        self.calls.clear()
        said = []
        res = self.h.audit(
            "BTC",
            fetch_ohlc=self.ohlc([self.hour]),
            fetch_trades=never,
            now_ms=self.hour + 2 * 3600000,
            pause=0,
            sleep=lambda s: None,
            log=said.append,
        )
        self.assertEqual([(r["hour"], r["fixed"]) for r in res], [(self.hour, False)])
        self.assertEqual(
            self.h.rows("BTC", "1m", self.hour + 11 * MIN, self.hour + 11 * MIN)[0][5],
            3.0,
        )  # unchanged
        self.assertIn("do not add up", said[0])
        self.calls.clear()
        self.assertEqual(
            self.h.audit(
                "BTC",
                fetch_ohlc=self.ohlc([self.hour]),
                fetch_trades=never,
                now_ms=self.hour + 2 * 3600000,
                pause=0,
                sleep=lambda s: None,
            ),
            [],
        )
        self.assertEqual(self.calls, [])  # remembered: not sixty requests every round

    def test_older_than_the_hourly_candles_reach_the_4_hour_candles_are_checked_the_same_way(
        self,
    ):
        # 2026-10-05: six coins differed from Kraken in the 4 hours from 2026-06-23 08:00 UTC, further back than Kraken's 720
        # hourly candles reach; its 4-hour candles reach 120 days
        self.h.add_span("BTC", "archive", self.hour - 2 * 3600000, self.hour - 3600000)
        self.h.fill_trades(
            "BTC",
            now_ms=self.hour + 4 * 3600000 + 10 * MIN,
            fetch=self.fetch(lambda s: False),
            pause=0,
            log=lambda m: None,
        )
        self.h.rebuild_agg("BTC")
        true = sorted(self.trades + self.hidden, key=lambda r: (r[2], r[3]))
        span = [r for r in true if self.hour <= r[2] * 1000 < self.hour + 4 * 3600000]

        def four_hours(pair, interval, since=0):
            assert interval == 240
            return [
                [
                    self.hour // 1000,
                    span[0][0],
                    max(r[0] for r in span),
                    min(r[0] for r in span),
                    span[-1][0],
                    0,
                    sum(r[1] for r in span),
                    len(span),
                ],
                [self.hour // 1000 + 4 * 3600, 1, 1, 1, 1, 0, 0, 0],
            ]

        def seen_from(s):
            return (
                self.hour * 1e6 + 10.5 * 60e9
                <= s
                <= self.hour * 1e6 + 11 * 60e9 + 0.5e9
            )

        said = []
        res = self.h.audit(
            "BTC",
            interval=240,
            fetch_ohlc=four_hours,
            fetch_trades=self.fetch(seen_from),
            now_ms=self.hour + 5 * 3600000,
            pause=0,
            sleep=lambda s: None,
            log=said.append,
        )
        self.assertEqual([(r["hour"], r["fixed"]) for r in res], [(self.hour, True)])
        self.assertEqual(self.h.rows("BTC", "4h", self.hour, self.hour)[0][5], 181.0)
        self.assertEqual(
            self.h.rows("BTC", "1m", self.hour + 11 * MIN, self.hour + 11 * MIN)[0][5],
            4.0,
        )
        self.assertIn("the 4 hours from 2026-09-10 08:00 UTC repaired", said[0])
        self.assertIsNotNone(self.h._meta(f"audit240:BTC:{self.hour}"))

    def test_older_than_the_4_hour_candles_reach_the_daily_candles_are_checked_the_same_way(
        self,
    ):
        # 2026-12-09: on the new laptop the live check found 14 coins whose day of 2026-06-23 had less volume than Kraken's
        # own daily candle (Kraken's archive file short of trades that day), further back than its 4-hour candles reach (120
        # days). Its daily candles reach 720 days: a day that differs is built again from Kraken's trades
        day = utc(2026, 9, 10)
        self.h.add_span("BTC", "archive", day - 2 * 3600000, day - 3600000)
        self.h.fill_trades(
            "BTC",
            now_ms=day + 24 * 3600000 + 10 * MIN,
            fetch=self.fetch(lambda s: False),
            pause=0,
            log=lambda m: None,
        )
        self.h.rebuild_agg("BTC")
        true = sorted(self.trades + self.hidden, key=lambda r: (r[2], r[3]))
        span = [r for r in true if day <= r[2] * 1000 < day + 24 * 3600000]

        def days(pair, interval, since=0):
            assert interval == 1440
            return [
                [
                    day // 1000,
                    span[0][0],
                    max(r[0] for r in span),
                    min(r[0] for r in span),
                    span[-1][0],
                    0,
                    sum(r[1] for r in span),
                    len(span),
                ],
                [day // 1000 + 86400, 1, 1, 1, 1, 0, 0, 0],
            ]

        def seen_from(s):
            return (
                self.hour * 1e6 + 10.5 * 60e9
                <= s
                <= self.hour * 1e6 + 11 * 60e9 + 0.5e9
            )

        said = []
        res = self.h.audit(
            "BTC",
            interval=1440,
            fetch_ohlc=days,
            fetch_trades=self.fetch(seen_from),
            now_ms=day + 25 * 3600000,
            pause=0,
            sleep=lambda s: None,
            log=said.append,
        )
        self.assertEqual([(r["hour"], r["fixed"]) for r in res], [(day, True)])
        self.assertEqual(self.h.rows("BTC", "1d", day, day)[0][5], 361.0)
        self.assertEqual(
            self.h.rows("BTC", "1m", self.hour + 11 * MIN, self.hour + 11 * MIN)[0][5],
            4.0,
        )
        self.assertIn("the day of 2026-09-10 UTC repaired", said[0])
        self.assertIsNotNone(self.h._meta(f"audit1440:BTC:{day}"))

    def test_a_stop_between_a_repaired_day_and_its_higher_candles_is_built_at_the_next_check(
        self,
    ):
        # 2026-12-09: the repair stores the day's minutes, then builds its higher candles. Stopped in between (a closed lid,
        # a killed first load), the minutes are whole and the daily candle is the old one. The next check found the minutes
        # already equal to Kraken's candle, so it said the trades did not add up and left the day as it was, for good
        day = utc(2026, 9, 10)
        self.h.add_span("BTC", "archive", day - 2 * 3600000, day - 3600000)
        self.h.fill_trades(
            "BTC",
            now_ms=day + 24 * 3600000 + 10 * MIN,
            fetch=self.fetch(lambda s: False),
            pause=0,
            log=lambda m: None,
        )
        self.h.rebuild_agg("BTC")
        true = sorted(self.trades + self.hidden, key=lambda r: (r[2], r[3]))
        span = [r for r in true if day <= r[2] * 1000 < day + 24 * 3600000]

        def days(pair, interval, since=0):
            return [
                [day // 1000, 1, 1, 1, 1, 0, sum(r[1] for r in span), len(span)],
                [day // 1000 + 86400, 1, 1, 1, 1, 0, 0, 0],
            ]

        def seen_from(s):
            return (
                self.hour * 1e6 + 10.5 * 60e9
                <= s
                <= self.hour * 1e6 + 11 * 60e9 + 0.5e9
            )

        def check():
            return self.h.audit(
                "BTC",
                interval=1440,
                fetch_ohlc=days,
                fetch_trades=self.fetch(seen_from),
                now_ms=day + 25 * 3600000,
                pause=0,
                sleep=lambda s: None,
                log=said.append,
            )

        class Stopped(Exception):
            pass

        build = self.h.rebuild_agg

        def stops(coin, frm=None, **k):
            if frm == day:
                raise Stopped()
            return build(coin, frm=frm, **k)

        said = []
        self.h.rebuild_agg = stops
        with self.assertRaises(Stopped):
            check()
        del self.h.rebuild_agg
        self.assertEqual(
            self.h.rows("BTC", "1m", self.hour + 11 * MIN, self.hour + 11 * MIN)[0][5],
            4.0,
            "the minutes are stored",
        )
        self.assertNotEqual(self.h.rows("BTC", "1d", day, day)[0][5], 361.0)
        res = check()
        self.assertEqual([(r["hour"], r["fixed"]) for r in res], [(day, True)])
        self.assertEqual(self.h.rows("BTC", "1d", day, day)[0][5], 361.0)
        self.assertEqual(
            res[0]["calls"], 0, "built from the minutes, no call to Kraken"
        )


class KeeperChecks(unittest.TestCase):
    """The keeper checks the history against Kraken's own candles by itself while the server runs: every 4th round one
    coin, each in turn, and never while it is filling a gap or waiting out Kraken's rate limit."""

    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="nexus-kc-")
        self.h = K.History(os.path.join(self.dir, "h.sqlite"))
        self.asked, self.said = [], []
        self.k = history_keeper.Keeper(
            self.h,
            coins=["BTC", "ETH", "SOL"],
            log=self.said.append,
            audit=lambda coin, **kw: self.asked.append(coin) or [],
        )

    def tearDown(self):
        self.h.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def test_every_fourth_round_one_coin_is_checked_each_in_turn(self):
        for _ in range(16):
            self.k.after_round()
        self.assertEqual(
            self.asked, ["ETH", "SOL", "BTC", "ETH"]
        )  # rounds 4, 8, 12, 16

    def test_no_check_while_a_coin_is_behind_or_kraken_limits(self):
        self.k.behind.add("BTC")
        for _ in range(8):
            self.k.after_round()
        self.assertEqual(self.asked, [])
        self.k.behind.clear()
        self.k.cool = 60
        for _ in range(8):
            self.k.after_round()
        self.assertEqual(self.asked, [])

    def test_a_check_that_kraken_limits_slows_the_keeper_and_any_other_failure_waits_for_the_next_turn(
        self,
    ):
        def limited(coin, **kw):
            raise K.RateLimited("Kraken: EGeneral:Too many requests")

        self.k.audit = limited
        for _ in range(4):
            self.k.after_round()
        self.assertEqual(self.k.cool, 30)
        self.assertIn("slowing down", self.said[0])

        def broken(coin, **kw):
            raise RuntimeError("no answer")

        self.k.cool, self.k.audit = 0, broken
        for _ in range(4):
            self.k.after_round()  # nothing raised: the next turn tries again
        self.assertEqual(self.k.cool, 0)


class Backup(unittest.TestCase):
    """A copy of the history made while it is open and written, checked before it counts, the oldest ones let go."""

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.h = K.History(os.path.join(self.dir, "kraken-history.sqlite"))
        t = utc(2026, 11, 19, 8)
        self.h.insert_m1(
            "BTC", [(t + i * MIN, 1, 2, 0.5, 1.5, 3, 4) for i in range(500)]
        )
        self.h.add_span("BTC", "trades", t, t + 500 * MIN)
        self.out = os.path.join(self.dir, "backups")

    def tearDown(self):
        self.h.close()
        shutil.rmtree(self.dir, ignore_errors=True)

    def test_the_copy_holds_every_row_and_passes_its_check(self):
        path = K.backup(self.out, src=self.h.path, log=lambda m: None)
        self.assertTrue(os.path.basename(path).startswith("kraken-history-"))
        b = K.History(path)
        try:
            self.assertEqual(b.db.execute("SELECT count(*) FROM m1").fetchone()[0], 500)
            self.assertEqual(b.spans("BTC"), self.h.spans("BTC"))
        finally:
            b.close()
        # nothing else is left beside the copy (2026-11-19: the check of a copy in WAL mode left .part-wal and .part-shm)
        self.assertEqual(os.listdir(self.out), [os.path.basename(path)])

    def test_a_copy_made_while_the_keeper_writes_is_whole(self):
        # a write on the open connection in the middle of the copy: the copy holds either all of it or none of it
        writes = []

        def step(m):
            if not writes:
                t = utc(2026, 11, 20)
                self.h.insert_m1(
                    "ETH", [(t + i * MIN, 1, 1, 1, 1, 1, 1) for i in range(50)]
                )
                writes.append(1)

        path = K.backup(self.out, src=self.h.path, log=step, pages=1)
        b = K.History(path)
        try:
            self.assertIn(
                b.db.execute("SELECT count(*) FROM m1 WHERE pair='ETH'").fetchone()[0],
                (0, 50),
            )
            self.assertEqual(b.db.execute("PRAGMA quick_check").fetchone()[0], "ok")
        finally:
            b.close()

    def test_a_copy_finishes_while_another_connection_keeps_writing(self):
        # the server's keeper writes from its own connection about every minute: an online backup in steps starts again at
        # each such write, so a copy of the real 7 GB file made in steps would never end. One step is one moment of the file,
        # and in WAL mode the writer is never blocked by it (a thread with its own connection commits while the copy runs).
        import threading

        t = utc(2026, 1, 1)
        self.h.insert_m1(
            "SOL",
            [(t + i * MIN, 1.0 + i, 2.0, 0.5, 1.5, 3.0, 4) for i in range(900000)],
        )
        self.assertGreater(self.h.db.execute("PRAGMA page_count").fetchone()[0], 9000)
        stop, during, done = threading.Event(), [], []

        def keeper():
            c = __import__("sqlite3").connect(
                self.h.path, timeout=30, isolation_level=None
            )
            n = 0
            while not stop.is_set():
                n += 1
                c.execute("INSERT OR REPLACE INTO meta VALUES ('beat', ?)", (str(n),))
                if not done:
                    during.append(n)
            c.close()

        at = {}

        def log(m):  # "copying" just before the one step, the page count right after it
            at.setdefault("start" if m == "backup: copying" else "end", len(during))

        w = threading.Thread(target=keeper)
        w.start()
        try:
            path = K.backup(self.out, src=self.h.path, log=log)
            done.append(1)
        finally:
            stop.set()
            w.join()
        # the other connection committed while the step ran (the second fresh review: counted around the step only)
        self.assertGreater(at["end"], at["start"])
        b = K.History(path)
        try:
            self.assertEqual(
                b.db.execute("SELECT count(*) FROM m1 WHERE pair='SOL'").fetchone()[0],
                900000,
            )
        finally:
            b.close()

    def test_only_the_newest_copies_are_kept(self):
        os.makedirs(self.out)
        for d in ("20261101", "20261108", "20261115"):
            open(os.path.join(self.out, f"kraken-history-{d}-0000.sqlite"), "w").close()
        # the trader's own files and a stranded part are never a backup to let go (the fresh review, 2026-11-19)
        own = [
            "kraken-history-before-repair.sqlite",
            "kraken-history-manual.sqlite",
            "kraken-history-20261101-0000.sqlite.part",
        ]
        for f in own:
            open(os.path.join(self.out, f), "w").close()
        path = K.backup(self.out, src=self.h.path, keep=2, log=lambda m: None)
        left = sorted(os.listdir(self.out))
        self.assertEqual(
            left,
            sorted(
                own + ["kraken-history-20261115-0000.sqlite", os.path.basename(path)]
            ),
        )

    def test_a_missing_source_makes_no_backup(self):
        # run from a shell where the history lives elsewhere: no empty copy may take a backup's place
        missing = os.path.join(self.dir, "nowhere.sqlite")
        with self.assertRaises(Exception):
            K.backup(self.out, src=missing, log=lambda m: None)
        self.assertFalse(os.path.exists(missing))
        self.assertFalse(os.path.isdir(self.out) and os.listdir(self.out))

    def test_an_empty_history_makes_no_backup(self):
        empty = K.History(os.path.join(self.dir, "empty.sqlite"))
        empty.close()
        with self.assertRaises(RuntimeError):
            K.backup(self.out, src=empty.path, log=lambda m: None)
        self.assertFalse(os.path.isdir(self.out) and os.listdir(self.out))

    def test_a_file_that_is_not_a_history_makes_no_backup(self):
        bad = os.path.join(self.dir, "bad.sqlite")
        with open(bad, "wb") as f:
            f.write(b"not a database" * 1000)
        with self.assertRaises(Exception):
            K.backup(self.out, src=bad, log=lambda m: None)
        self.assertFalse(os.path.isdir(self.out) and os.listdir(self.out))

    def test_a_copy_that_fails_midway_leaves_nothing(self):
        def fail(m):
            if "pages" in m:  # inside the copy step: a full disk, a drive pulled out
                raise OSError("the drive is gone")

        with self.assertRaises(OSError):
            K.backup(self.out, src=self.h.path, log=fail)
        self.assertEqual(os.listdir(self.out), [])

    def test_a_check_that_cannot_run_leaves_nothing(self):
        real = K._check_copy

        def gone(p):
            raise K.sqlite3.OperationalError("unable to open database file")

        K._check_copy = gone
        try:
            with self.assertRaises(K.sqlite3.OperationalError):
                K.backup(self.out, src=self.h.path, log=lambda m: None)
        finally:
            K._check_copy = real
        self.assertEqual(os.listdir(self.out), [])

    def test_a_folder_named_with_hash_or_percent_is_checked_for_real(self):
        # the check built its address from the raw path: "#" cut it short (an empty stray file was checked instead and the
        # unchecked copy was named final), "%41" was decoded (the check failed and left the .part behind)
        before = set(os.listdir(self.dir))
        for name in ("Backups #2", "y%41"):
            out = os.path.join(self.dir, name)
            path = K.backup(out, src=self.h.path, log=lambda m: None)
            self.assertEqual(os.listdir(out), [os.path.basename(path)])
        new = set(os.listdir(self.dir)) - before
        self.assertEqual(new, {"Backups #2", "y%41"})  # no stray file beside them

    def test_a_broken_copy_never_counts(self):
        os.makedirs(self.out)
        real = K._check_copy
        K._check_copy = lambda p: "page 3: broken"
        try:
            with self.assertRaises(RuntimeError):
                K.backup(self.out, src=self.h.path, log=lambda m: None)
        finally:
            K._check_copy = real
        self.assertEqual(os.listdir(self.out), [])


class OwnHttpsContext(unittest.TestCase):
    """The tool's commands (import, fill, check-live, repair, backup) run without the server: the history module itself
    installs tls.py's context, or every Kraken call fails behind the company proxy (CERTIFICATE_VERIFY_FAILED)."""

    def test_importing_the_history_alone_installs_the_context(self):
        import subprocess
        import sys

        server = os.path.join(
            os.path.dirname(os.path.abspath(__file__)), "..", "server"
        )
        code = (
            "import sys, ssl, urllib.request; sys.path.insert(0, sys.argv[1]); import kraken_history; "
            "o = urllib.request._opener; "
            "hs = [h for h in (o.handlers if o else []) if isinstance(h, urllib.request.HTTPSHandler)]; "
            "strict = getattr(ssl, 'VERIFY_X509_STRICT', 0); "
            "print(bool(hs) and all(not (h._context.verify_flags & strict) for h in hs))"
        )
        out = subprocess.run(
            [sys.executable, "-I", "-c", code, server],
            capture_output=True,
            text=True,
            timeout=60,
        )
        self.assertEqual(out.stdout.strip(), "True", out.stderr[-500:])


class ImportBuildsTheHigherTimeframes(unittest.TestCase):
    """2026-11-19, a rebuild of ALGO from zero with `import` then `fill` (CLAUDE.md's two steps): its minutes equalled the
    trader's history, but its days before October were missing (579 against Kraken's own 1d candles). The full archive's
    import stored the minutes and never built the 5m to 1M from them, the quarterly import did."""

    def test_a_coin_imported_from_the_full_archive_has_its_days(self):
        import importlib.util
        import contextlib

        spec = importlib.util.spec_from_file_location(
            "kraken_history_tool",
            os.path.join(
                os.path.dirname(os.path.abspath(__file__)),
                "..",
                "tools",
                "kraken_history.py",
            ),
        )
        tool = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(tool)
        t0 = utc(2024, 3, 1) // 1000
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr(
                "XBTUSD_1.csv",
                "".join(f"{t0 + 600 * i},1,2,0.5,1.5,3,4\n" for i in range(3 * 144)),
            )
        server = FakeServer(buf.getvalue(), 2)
        real_parts, real_quarters = K.RemoteParts, K.QUARTERS
        K.RemoteParts = lambda *a, **k: real_parts(
            base="https://x", name="a.zip", parts=2, opener=server
        )
        K.QUARTERS = ()
        d = tempfile.mkdtemp()
        h = K.History(os.path.join(d, "h.sqlite"))
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                tool.cmd_import(h, ["BTC"])
            days = h.rows("BTC", "1d", utc(2024, 3, 1), utc(2024, 3, 3))
            self.assertEqual(
                [r[0] for r in days],
                [utc(2024, 3, 1), utc(2024, 3, 2), utc(2024, 3, 3)],
            )
            self.assertEqual(
                len(h.rows("BTC", "1h", utc(2024, 3, 1), utc(2024, 3, 3, 23))), 72
            )
        finally:
            K.RemoteParts, K.QUARTERS = real_parts, real_quarters
            h.close()
            shutil.rmtree(d, ignore_errors=True)


class CheckLiveSurvivesTheNetwork(unittest.TestCase):
    """2026-11-19: `check-live` over the 73 markets stopped after 24 at one "connection forcibly closed". A read that fails
    is tried again, and one that keeps failing is counted as not read, so the other markets are still checked and the
    result is FAIL with what was not read, never a crash."""

    def _tool(self):
        import importlib.util

        spec = importlib.util.spec_from_file_location(
            "kraken_history_tool2",
            os.path.join(
                os.path.dirname(os.path.abspath(__file__)),
                "..",
                "tools",
                "kraken_history.py",
            ),
        )
        tool = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(tool)
        return tool

    def test_a_dropped_connection_is_tried_again_and_the_check_goes_on(self):
        import contextlib
        import urllib.error

        tool = self._tool()
        d = tempfile.mkdtemp()
        h = K.History(os.path.join(d, "h.sqlite"))
        t0 = utc(2026, 11, 19)
        h.insert_m1("ETH", [(t0 + i * MIN, 1, 1, 1, 1, 1, 1) for i in range(10)])
        h.add_span("ETH", "trades", t0, t0 + 10 * MIN)
        calls = {"n": 0}
        rows = [
            [t0 // 1000 + 60 * i, "1", "1", "1", "1", "1", "1", 1] for i in range(11)
        ]

        def fetch(pair, m, since=0, **k):
            calls["n"] += 1
            if calls["n"] in (1, 2):  # the first read drops twice, then answers
                raise urllib.error.URLError(
                    "[WinError 10054] An existing connection was forcibly closed"
                )
            if pair == K.PAIRS["BTC"]:
                raise urllib.error.URLError("down for good")
            return rows

        real_fetch, real_sleep = K.fetch_ohlc, tool.time.sleep
        K.fetch_ohlc, tool.time.sleep = fetch, lambda s: None
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                bad = tool.cmd_check_live(h, ["ETH", "BTC"])
        finally:
            K.fetch_ohlc, tool.time.sleep = real_fetch, real_sleep
            h.close()
            shutil.rmtree(d, ignore_errors=True)
        text = out.getvalue()
        self.assertIn("ETH 1m: 10 Kraken candles", text)
        self.assertIn("BTC 1m: not read", text)
        self.assertIn("live check: FAIL", text)
        self.assertTrue(bad)
