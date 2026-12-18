"""Candle store: closed candles from Kraken, kept on disk forever.

Why: Kraken only keeps the last 720 candles per timeframe (5m about 2.5 days, 15m 7.5 days, 1h 30 days), so an old trade
would lose its chart, and every chart open used to pull days of history from Kraken. Here every closed candle is
stored once (sqlite, stdlib only), served locally, and never changed.

Rules
  * Only CLOSED candles are stored: a candle whose open time plus its timeframe is later than now is never saved.
    The forming candle is returned separately, straight from Kraken, and is never stored.
  * A stored candle is immutable (INSERT OR IGNORE).
  * `coverage` remembers which ranges were already asked from Kraken, so a real gap in trading (no candle) is not
    asked again and again. Ranges older than Kraken's window are marked "gone": they are reported, not retried.
  * One lock per (pair, timeframe), so parallel requests for the same series make one upstream call.
  * History: a range Kraken's API no longer has ("gone") comes from the local Kraken history (kraken_history.py: Kraken's
    own archive plus its trades, back to each market's first trade), exact Kraken candles.

The upstream fetch is a plain function (pair code, interval in minutes, since in seconds) -> Kraken rows, so tests
pass a fake one.
"""

import json
import os
import re
import sqlite3
import threading
import time
import urllib.error
import urllib.request

try:
    from . import tls  # noqa: F401  (one HTTPS context: the company proxy's CA, see tls.py)
except ImportError:
    import tls  # noqa: F401

from http_utils import HttpError
import silences
import markets

KRAKEN_BASE = "https://api.kraken.com/0/public"
PAIRS = dict(markets.PAIRS)  # coin -> Kraken's name, every market of engine/markets.js
TF_MIN = {"1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440}
TF_MS = {k: v * 60000 for k, v in TF_MIN.items()}
PAGE = 720  # Kraken answers at most this many candles
MAX_ROWS = 5000  # the most candles one request may ask for
# 1m is genuine Kraken 1m (Kraken keeps about 12 hours of it); the store keeps every closed one from now on
WARM_TFS = ("1m", "5m", "15m", "1h")
LOCAL_TFS = (
    "1m",
    "5m",
    "15m",
    "1h",
    "4h",
    "1d",
)  # the timeframes the local Kraken history serves
FULL_PAGE = 700  # a page this long means Kraken sent its whole window


class UpstreamError(Exception):
    pass


def fetch_upstream(pair, interval_min, since_sec, timeout=10.0, retries=1):
    """The rows of Kraken's OHLC endpoint: [time s, open, high, low, close, vwap, volume, count]. A futures contract (PF_...)
    reads Kraken's futures candles in the same shape (kraken_history.fetch_futures)."""
    if markets.is_futures_pair(pair):
        import kraken_history

        try:
            return kraken_history.fetch_futures(
                pair, interval_min, since_sec, timeout=timeout, tries=retries + 1
            )
        except Exception as e:  # noqa: BLE001 - every failure of the feed is the upstream's
            raise UpstreamError(f"Kraken futures could not be reached: {str(e)[:120]}")
    url = (
        f"{KRAKEN_BASE}/OHLC?pair={pair}&interval={interval_min}&since={int(since_sec)}"
    )
    last = None
    for attempt in range(retries + 1):
        try:
            with urllib.request.urlopen(url, timeout=timeout) as res:
                data = json.loads(res.read())
            if data.get("error"):
                raise UpstreamError("Kraken: " + ", ".join(map(str, data["error"])))
            key = next(k for k in data["result"] if k != "last")
            return data["result"][key]
        except (
            urllib.error.URLError,
            TimeoutError,
            OSError,
            ValueError,
            StopIteration,
        ) as e:
            last = e
            if attempt < retries:
                time.sleep(0.4 * (attempt + 1))
    raise UpstreamError(f"Kraken could not be reached: {str(last)[:120]}")


def _merge(intervals):
    out = []
    for a, b in sorted(intervals):
        if out and a <= out[-1][1] + 1:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


class CandleStore:
    def __init__(
        self,
        path,
        fetch=fetch_upstream,
        clock=time.time,
        min_gap=0.3,
        tail_ttl=5.0,
        local=None,
    ):
        self.path = path
        self._upstream = fetch
        # Kraken just failed: until this moment (monotonic) every call fails at once instead of waiting out its timeout
        # again (10 December 2026: with Kraken silent, each of the chart's answers waited 20 s, one after the other)
        self._down_until = 0.0
        self.down_for = 30.0
        # the local Kraken history (kraken_history.History) or None: it answers the ranges Kraken's API no longer has
        self.local = local
        self.clock = clock
        self.min_gap = min_gap
        self.tail_ttl = tail_ttl
        self._db_lock = threading.RLock()
        self._locks = {}
        self._guard = threading.Lock()
        self._last_call = 0.0
        self._checked = {}
        self._forming_cache = {}
        d = os.path.dirname(os.path.abspath(path))
        os.makedirs(d, exist_ok=True)
        self._db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        with self._db_lock:
            self._db.execute("PRAGMA journal_mode=WAL")
            self._db.execute(
                "CREATE TABLE IF NOT EXISTS candles (pair TEXT NOT NULL, tf TEXT NOT NULL, t INTEGER NOT NULL,"
                " o REAL NOT NULL, h REAL NOT NULL, l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL,"
                " PRIMARY KEY (pair, tf, t)) WITHOUT ROWID"
            )
            self._db.execute(
                "CREATE TABLE IF NOT EXISTS coverage (pair TEXT NOT NULL, tf TEXT NOT NULL, t0 INTEGER NOT NULL,"
                " t1 INTEGER NOT NULL, gone INTEGER NOT NULL DEFAULT 0)"
            )

    def close(self):
        with self._db_lock:
            self._db.close()

    def fetch(self, pair, interval_min, since_sec):
        """Kraken's rows, or UpstreamError at once while a failure is under down_for seconds old."""
        if time.monotonic() < self._down_until:
            raise UpstreamError("Kraken could not be reached a moment ago")
        try:
            return self._upstream(pair, interval_min, since_sec)
        except UpstreamError:
            self._down_until = time.monotonic() + self.down_for
            raise

    # ---- small helpers

    def now_ms(self):
        return int(self.clock() * 1000)

    def _key_lock(self, key):
        with self._guard:
            return self._locks.setdefault(key, threading.Lock())

    def _wait_turn(self):
        """Kraken's calls go min_gap apart. The turn is booked under the guard and waited out after it, so a series that needs
        no call never waits behind one that does (2026-11-18: up to 290 ms in the probe's trace)."""
        with self._guard:
            turn = max(time.monotonic(), self._last_call + self.min_gap)
            self._last_call = turn
        wait = turn - time.monotonic()
        if wait > 0:
            time.sleep(wait)

    def last_closed_open(self, tf, now=None):
        """Open time of the newest candle that has closed."""
        ms = TF_MS[tf]
        now = self.now_ms() if now is None else now
        return (now // ms) * ms - ms

    @staticmethod
    def validate(coin, tf):
        if coin not in PAIRS:
            raise HttpError(400, "bad_request", "Unknown coin.")
        if tf not in TF_MS:
            raise HttpError(400, "bad_request", "Unknown timeframe.")

    # ---- coverage

    def _coverage(self, pair, tf):
        with self._db_lock:
            rows = self._db.execute(
                "SELECT t0, t1, gone FROM coverage WHERE pair=? AND tf=?", (pair, tf)
            ).fetchall()
        return rows

    def _add_coverage(self, pair, tf, t0, t1, gone):
        if t1 < t0:
            return
        with self._db_lock:
            self._db.execute(
                "INSERT INTO coverage VALUES (?,?,?,?,?)",
                (pair, tf, t0, t1, 1 if gone else 0),
            )

    def _missing(self, pair, tf, frm, end):
        """Parts of [frm, end] (open times) that were never asked from Kraken, as a list of [a, b]."""
        ms = TF_MS[tf]
        resolved = _merge([[a, b] for a, b, _ in self._coverage(pair, tf)])
        out, cur = [], frm
        for a, b in resolved:
            if b < cur:
                continue
            if a > end:
                break
            if a > cur:
                out.append([cur, min(a - ms, end)])
            cur = max(cur, b + ms)
            if cur > end:
                break
        if cur <= end:
            out.append([cur, end])
        return [x for x in out if x[0] <= x[1]]

    def gone_in(self, pair, tf, frm, end):
        return any(
            g and not (b < frm or a > end) for a, b, g in self._coverage(pair, tf)
        )

    # ---- filling

    def _insert(self, pair, tf, rows, limit_open):
        n = 0
        with self._db_lock:
            self._db.execute("BEGIN")
            try:
                for r in rows:
                    t = int(r[0]) * 1000
                    if t > limit_open:
                        continue  # the forming candle is never stored
                    if (
                        t <= 0
                        or min(float(r[1]), float(r[2]), float(r[3]), float(r[4])) <= 0
                    ):
                        continue  # a malformed row (zero time or price) is never stored
                    cur = self._db.execute(
                        "INSERT OR IGNORE INTO candles VALUES (?,?,?,?,?,?,?,?)",
                        (
                            pair,
                            tf,
                            t,
                            float(r[1]),
                            float(r[2]),
                            float(r[3]),
                            float(r[4]),
                            float(r[6]),
                        ),
                    )
                    n += cur.rowcount
                self._db.execute("COMMIT")
            except Exception:
                self._db.execute("ROLLBACK")
                raise
        return n

    def _fill(self, pair, tf, a, b, now):
        """Ask Kraken for the missing range [a, b] and store what it has. Returns the number of upstream calls."""
        ms = TF_MS[tf]
        limit_open = self.last_closed_open(tf, now)
        b = min(b, limit_open)
        cursor, calls = a, 0
        while cursor <= b and calls < 6:
            self._wait_turn()
            try:
                rows = self.fetch(PAIRS[pair], TF_MIN[tf], cursor / 1000 - 1)
            except UpstreamError as e:
                raise HttpError(502, "upstream_error", str(e))
            calls += 1
            if not rows:
                self._add_coverage(pair, tf, cursor, b, False)
                break
            first = int(rows[0][0]) * 1000
            last = int(rows[-1][0]) * 1000
            self._insert(pair, tf, rows, limit_open)
            if len(rows) >= FULL_PAGE and first > cursor + ms:
                self._add_coverage(
                    pair, tf, cursor, first - ms, True
                )  # older than Kraken's window
                cursor = first
            # the last row may be the forming candle: coverage only reaches the newest closed candle it holds
            newest_closed = last if last <= limit_open else last - ms
            end_cov = min(b, newest_closed)
            self._add_coverage(pair, tf, cursor, end_cov, False)
            if len(rows) < FULL_PAGE or last >= limit_open:
                break
            cursor = last + ms
        return calls

    def ensure(self, pair, tf, frm, end, now=None):
        """Make sure [frm, end] is covered. Returns True when this call had to ask Kraken."""
        now = self.now_ms() if now is None else now
        ms = TF_MS[tf]
        frm = (frm // ms) * ms
        end = min((end // ms) * ms, self.last_closed_open(tf, now))
        if end < frm:
            return False
        asked = False
        with self._key_lock((pair, tf)):
            for a, b in self._missing(pair, tf, frm, end):
                tail = b >= end and end >= self.last_closed_open(tf, now) - ms
                if (
                    tail
                    and time.monotonic() - self._checked.get((pair, tf), -1e9)
                    < self.tail_ttl
                ):
                    continue  # the newest range was asked a moment ago, Kraken has nothing new yet
                self._fill(pair, tf, a, b, now)
                asked = True
                if tail:
                    self._checked[(pair, tf)] = time.monotonic()
        return asked

    # ---- ranges Kraken no longer has (answered by the local history)

    def _gone_ranges(self, pair, tf, frm, end):
        return _merge(
            [
                [max(a, frm), min(b, end)]
                for a, b, g in self._coverage(pair, tf)
                if g and not (b < frm or a > end)
            ]
        )

    # ---- reading

    def _select(self, pair, tf, frm, end):
        with self._db_lock:
            return self._db.execute(
                "SELECT t, o, h, l, c, v FROM candles WHERE pair=? AND tf=? AND t>=? AND t<=? AND t>0 AND l>0 ORDER BY t",
                (pair, tf, frm, end),
            ).fetchall()

    def _recent_minutes(self, coin, now):
        """Kraken's last 720 1m candles of a coin (the newest one forming), one call per coin, cached for 3 seconds."""
        key = (coin, "recent-1m")
        hit = self._forming_cache.get(key)
        if hit and time.monotonic() - hit[0] < 3.0:
            return hit[1]
        with self._key_lock(("recent", coin)):
            hit = self._forming_cache.get(key)
            if hit and time.monotonic() - hit[0] < 3.0:
                return hit[1]
            self._wait_turn()
            try:
                rows = self.fetch(PAIRS[coin], 1, (now - 720 * 60000) / 1000)
            except UpstreamError:
                return None
            out = [
                [
                    int(r[0]) * 1000,
                    float(r[1]),
                    float(r[2]),
                    float(r[3]),
                    float(r[4]),
                    float(r[6]),
                ]
                for r in rows
            ]
            # its closed minutes are stored as every 1m answer of Kraken is, so a full 1m answer near now needs no second call
            # for the minutes past the history (2026-11-18: two calls one after the other, 1 to 5 s each on the trader's network)
            if out:
                limit_open = self.last_closed_open("1m", now)
                self._insert(coin, "1m", rows, limit_open)
                newest = out[-1][0] if out[-1][0] <= limit_open else out[-1][0] - 60000
                # never past what was stored: Kraken answers seconds after the caller's now, and a minute closed meanwhile
                # is not inserted, so it must not be marked covered (the review of 2026-11-18)
                newest = min(newest, limit_open)
                self._add_coverage(coin, "1m", out[0][0], newest, False)
            self._forming_cache[key] = (time.monotonic(), out)
            return out

    def _forming_from_minutes(self, coin, tf, now):
        """The open candle of tf built from its minutes: the local history up to where it is covered, then Kraken's recent 1m
        candles (one call per coin for every timeframe). None when the minutes since the candle opened are not all at hand."""
        ms = TF_MS[tf]
        start = (now // ms) * ms
        recent = self._recent_minutes(coin, now)
        if not recent:
            return None
        first_recent = recent[0][0]
        mins = []
        if start < first_recent:
            if self.local is None:
                return None
            covered = self.local.covered_until(coin) or 0
            if covered < first_recent or self.local.gaps(coin, start, first_recent):
                return None
            mins = [
                list(r) for r in self.local.rows(coin, "1m", start, first_recent - 1)
            ]
        mins += [r for r in recent if r[0] >= max(start, first_recent)]
        if not mins:
            return None
        return [
            start,
            mins[0][1],
            max(r[2] for r in mins),
            min(r[3] for r in mins),
            mins[-1][4],
            sum(r[5] for r in mins),
        ]

    def forming_stored(self, coin, tf, now=None):
        """The open candle of tf from what is stored only, never asking Kraken: the minutes the local history holds since the
        candle opened, up to where the history reaches (the candle as it was then, never later). None when the history holds
        none of its minutes or has a gap in them. The full answer brings the newest minutes (2026-11-18)."""
        if self.local is None:
            return None
        now = self.now_ms() if now is None else now
        ms = TF_MS[tf]
        start = (now // ms) * ms
        reach = min(self.local.covered_until(coin) or 0, now)
        if reach <= start or self.local.gaps(coin, start, reach):
            return None
        mins = self.local.rows(coin, "1m", start, reach - 1)
        if not mins:
            return None
        return [
            start,
            mins[0][1],
            max(r[2] for r in mins),
            min(r[3] for r in mins),
            mins[-1][4],
            sum(r[5] for r in mins),
        ]

    def forming(self, coin, tf, now=None):
        """The candle that is open right now, never stored: built from Kraken's recent 1m candles (one call per coin, shared by
        every timeframe) and the local history; a call for this timeframe alone only when those minutes are not at hand."""
        now = self.now_ms() if now is None else now
        if self.local is not None:
            got = self._forming_from_minutes(coin, tf, now)
            if got is not None:
                return got
        ms = TF_MS[tf]
        key = (coin, tf)
        hit = self._forming_cache.get(key)
        if hit and time.monotonic() - hit[0] < 2.0:
            return hit[1]
        with self._key_lock(("forming", coin, tf)):
            hit = self._forming_cache.get(key)
            if hit and time.monotonic() - hit[0] < 2.0:
                return hit[1]
            self._wait_turn()
            try:
                rows = self.fetch(PAIRS[coin], TF_MIN[tf], (now - 2 * ms) / 1000)
            except UpstreamError:
                return None
            cand = None
            for r in rows:
                t = int(r[0]) * 1000
                if t <= now < t + ms:
                    cand = [
                        t,
                        float(r[1]),
                        float(r[2]),
                        float(r[3]),
                        float(r[4]),
                        float(r[6]),
                    ]
            self._forming_cache[key] = (time.monotonic(), cand)
            return cand

    def get(
        self,
        coin,
        tf,
        frm,
        to,
        now=None,
        with_forming=True,
        allow_fetch=True,
    ):
        """Closed candles with open time in [frm, to] as [t, o, h, l, c, v], plus the forming one when the range reaches now.
        allow_fetch=False answers at once from what is stored (the local history and the store), never asking Kraken: the chart
        paints with it, then the socket and a full request add the newest candles."""
        self.validate(coin, tf)
        now = self.now_ms() if now is None else now
        ms = TF_MS[tf]
        if not (isinstance(frm, int) and isinstance(to, int)) or to < frm:
            raise HttpError(
                400, "bad_request", "from and to must be milliseconds, from before to."
            )
        if (to - frm) / ms > MAX_ROWS:
            raise HttpError(
                400, "bad_request", f"That range holds more than {MAX_ROWS} candles."
            )
        end = min((to // ms) * ms, self.last_closed_open(tf, now))
        frm_a = (frm // ms) * ms
        asked_from = frm_a
        # The local Kraken history (verified equal to Kraken's own candles) answers every candle it covers
        # without a call to Kraken; Kraken's API is asked only for the newest candles the history has not reached yet.
        pre = []
        if self.local is not None and tf in LOCAL_TFS and end >= frm_a:
            spans = self.local.spans(coin)
            covered = spans[-1][1] if spans else 0
            first = (
                spans[0][0] if spans else 0
            )  # the market's first minute: before it there is nothing to cover
            last_local = min(
                end, ((covered // ms) * ms) - ms
            )  # the newest candle whose minutes are all covered
            if last_local >= frm_a and not self.local.gaps(
                coin, max(frm_a, first), last_local + ms
            ):
                pre = [tuple(r) for r in self.local.rows(coin, tf, frm_a, last_local)]
                frm_a = last_local + ms
        # Kraken unreachable (2026-10-04: a company proxy's certificate) must never cost the candles already stored: they are
        # answered, marked missing, with the reason, and the page says the newest candles are not there
        upstream_error = None
        if (
            allow_fetch
            and tf == "1m"
            and with_forming
            and end >= frm_a >= now - 700 * 60000
            and self._missing(coin, tf, frm_a, end)
        ):
            self._recent_minutes(
                coin, now
            )  # the newest minutes and the forming one in one call
        if end >= frm_a:
            if allow_fetch:
                try:
                    self.ensure(coin, tf, frm_a, end, now)
                except HttpError as e:
                    if e.code != "upstream_error":
                        raise
                    upstream_error = e.message
        rows = self._select(coin, tf, frm_a, end) if end >= frm_a else []
        forming = None
        if with_forming and to >= (now // ms) * ms and not allow_fetch:
            forming = self.forming_stored(coin, tf, now)
        elif with_forming and to >= (now // ms) * ms:
            try:
                forming = self.forming(coin, tf, now)
            except (HttpError, UpstreamError) as e:
                if isinstance(e, HttpError) and e.code != "upstream_error":
                    raise
                upstream_error = upstream_error or str(getattr(e, "message", e))
        missing = (
            bool(self._missing(coin, tf, frm_a, end)) if end >= frm_a else False
        ) or upstream_error is not None
        gone = end >= frm_a and self.gone_in(coin, tf, frm_a, end)
        # 2026-10-31: the open times this answer has no candles for, so a reader never takes missing minutes for a quiet
        # market (a BTC short read "not triggered" on minutes the history had not caught up yet)
        holes = []
        if gone and self.local is not None and tf in LOCAL_TFS:
            ranges = self._gone_ranges(coin, tf, frm_a, end)
            have = {r[0] for r in rows}
            extra = []
            for a, b in ranges:
                extra += [
                    r for r in self.local.rows(coin, tf, a, b) if r[0] not in have
                ]
            rows = sorted(list(rows) + [tuple(r) for r in extra], key=lambda r: r[0])
            # still gone only where the local history does not cover the minutes either
            for a, b in ranges:
                for ga, gb in self.local.gaps(coin, a, b + ms):
                    holes.append([(ga // ms) * ms, ((gb - 1) // ms) * ms])
            gone = bool(holes)
        elif gone:
            holes += self._gone_ranges(coin, tf, frm_a, end)
        if end >= frm_a:
            holes += self._missing(coin, tf, frm_a, end)
            if upstream_error is not None and not holes:
                holes.append([frm_a, end])
        if pre:
            have = {r[0] for r in pre}
            rows = pre + [r for r in rows if r[0] not in have]
        # the exchange's silences (15 minutes or more without a BTC candle in the
        # local history, or 3 or more without a BTC and an ETH candle) are holes of every coin, so a player never decides a
        # trade across a stop of the exchange. The rule of both coins is read where the history covers ETH too. A run in which
        # any other market traded is no stop (silences.unheard, 2026-12-18: a 2019 short's drawing ended at two quiet minutes)
        if tf == "1m" and self.local is not None and end >= asked_from:
            btc_spans = self.local.spans("BTC")
            last = min(end + ms, btc_spans[-1][1] if btc_spans else 0)
            if last > asked_from:
                btc = [
                    r[0] for r in self.local.rows("BTC", "1m", asked_from, last - ms)
                ]
                quiet = silences.silences_of(btc, asked_from, last)
                eth_spans = self.local.spans("ETH")
                last_eth = min(last, eth_spans[-1][1] if eth_spans else 0)
                if last_eth > asked_from and not self.local.gaps(
                    "ETH", asked_from, last_eth
                ):
                    eth = [
                        r[0]
                        for r in self.local.rows("ETH", "1m", asked_from, last_eth - ms)
                    ]
                    quiet = [
                        q for q in quiet if q[1] >= last_eth
                    ] + silences.silences_of_both(btc, eth, asked_from, last_eth)
                if quiet:
                    holes += silences.unheard(
                        quiet, self.local.traded_in(quiet, ("BTC", "ETH"))
                    )
        return {
            "coin": coin,
            "tf": tf,
            "source": "kraken",
            "approx": False,  # kept for older readers: every candle is Kraken's
            "candles": [list(r) for r in rows],
            "forming": forming,
            "complete": not missing and not gone,
            "holes": _merge(
                [list(h) for h in holes if h[0] <= h[1]]
            ),  # [a, b] open times with no candle in this answer
            "gone": gone,  # part of the range is older than Kraken's window and was never stored
            "missing": missing,  # part of the range could not be asked yet (Kraken unreachable), retried later
            "upstreamError": upstream_error,  # why, when Kraken could not be reached
            "closedOnly": to <= end + ms - 1 and forming is None,
        }

    def count(self, coin, tf):
        with self._db_lock:
            return self._db.execute(
                "SELECT COUNT(*) FROM candles WHERE pair=? AND tf=?", (coin, tf)
            ).fetchone()[0]

    def newest(self, coin, tf):
        with self._db_lock:
            r = self._db.execute(
                "SELECT MAX(t) FROM candles WHERE pair=? AND tf=?", (coin, tf)
            ).fetchone()[0]
        return r

    # ---- warming

    def local_current(self, coin, tf, now=None, slack_ms=3 * 60000):
        """True when the local history holds the candles of tf up to the newest closed one (within a few minutes, the keeper's
        round): the chart reads them from there, so warming them from Kraken would only repeat the keeper's work."""
        if self.local is None or tf not in LOCAL_TFS:
            return False
        now = self.now_ms() if now is None else now
        covered = self.local.covered_until(coin) or 0
        return covered + slack_ms >= self.last_closed_open(tf, now) + TF_MS[tf]

    def warm_one(self, coin, tf, now=None):
        """Bring one series up to date, from the start of Kraken's window (first run) or from where it stopped."""
        now = self.now_ms() if now is None else now
        window = PAGE * TF_MS[tf]
        return self.ensure(coin, tf, now - window, now, now)


class Warmer(threading.Thread):
    """Keeps 5m, 15m and 1h candles of every watchlist coin current, one request at a time, at least one second apart. A series the
    local history already holds to now is left alone (2026-11-15, 73 markets: warming every series asked Kraken about 95 times a
    minute, over its public limit, for candles the chart reads from the local history anyway)."""

    def __init__(
        self, store, coins=None, tfs=WARM_TFS, cycle=60.0, on_cycle=None, quiet=None
    ):
        super().__init__(daemon=True, name="candle-warmer")
        # a market the first load has not loaded yet (first_load_state.not_loaded): no call for it until it has
        self.quiet = quiet or (lambda coin: False)
        self.store = store
        self.coins = list(coins or PAIRS)
        self.tfs = tfs
        self.cycle = cycle
        self.on_cycle = on_cycle
        self._halt = threading.Event()

    def stop(self):
        self._halt.set()

    def run(self):
        while not self._halt.is_set():
            started = time.monotonic()
            for coin in self.coins:
                try:
                    if self.quiet(coin):
                        continue
                except Exception:  # noqa: BLE001 - a state that cannot be read never stops the warmer
                    pass
                for tf in self.tfs:
                    if self._halt.is_set():
                        return
                    try:
                        if self.store.local_current(coin, tf):
                            continue
                        if self.store.warm_one(coin, tf):
                            self._halt.wait(1.0)
                    except Exception:  # noqa: BLE001 - one bad series never stops the others
                        self._halt.wait(1.0)
            if self.on_cycle:
                try:
                    self.on_cycle()
                except Exception:  # noqa: BLE001
                    pass
            self._halt.wait(max(1.0, self.cycle - (time.monotonic() - started)))


SAFE_ID = re.compile(r"[^A-Za-z0-9._-]+")


def safe_name(entry_id):
    """A file name for a trade id (ids hold | and other characters), unique through a short hash."""
    import hashlib

    h = hashlib.sha1(str(entry_id).encode()).hexdigest()[:8]
    return SAFE_ID.sub("_", str(entry_id))[:100].strip("_") + "-" + h


__all__ = [
    "CandleStore",
    "Warmer",
    "PAIRS",
    "TF_MS",
    "TF_MIN",
    "UpstreamError",
    "fetch_upstream",
    "safe_name",
]
