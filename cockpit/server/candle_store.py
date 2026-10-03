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
    own archive plus its trades, back to each market's first trade), exact Kraken candles. Without that database the old
    Binance fallback can still be passed as `history` (the coin against USDT, marked "approx").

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

from http_utils import HttpError

KRAKEN_BASE = "https://api.kraken.com/0/public"
PAIRS = {
    "BTC": "XBTUSD",
    "ETH": "ETHUSD",
    "SOL": "SOLUSD",
    "XRP": "XRPUSD",
    "DOGE": "DOGEUSD",
    "LTC": "LTCUSD",
    "ADA": "ADAUSD",
    "ALGO": "ALGOUSD",
    "BNB": "BNBUSD",
    "DOT": "DOTUSD",
    "JUP": "JUPUSD",
    "ATOM": "ATOMUSD",
    "CRV": "CRVUSD",
    "LINK": "LINKUSD",
    "JTO": "JTOUSD",
}
TF_MIN = {"1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440}
TF_MS = {k: v * 60000 for k, v in TF_MIN.items()}
BINANCE_BASE = "https://api.binance.com/api/v3/klines"
TF_BINANCE = {"1m": "1m", "5m": "5m", "15m": "15m", "1h": "1h", "4h": "4h", "1d": "1d"}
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
    """The rows of Kraken's OHLC endpoint: [time s, open, high, low, close, vwap, volume, count]."""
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


def fetch_history(coin, tf, start_ms, end_ms, timeout=10.0):
    """Closed candles from Binance (the coin against USDT) as [t ms, o, h, l, c, v], at most 1000 from start_ms."""
    url = (
        f"{BINANCE_BASE}?symbol={coin}USDT&interval={TF_BINANCE[tf]}"
        f"&startTime={int(start_ms)}&endTime={int(end_ms)}&limit=1000"
    )
    try:
        with urllib.request.urlopen(url, timeout=timeout) as res:
            rows = json.loads(res.read())
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
        raise UpstreamError(f"Binance could not be reached: {str(e)[:120]}")
    if not isinstance(rows, list):
        raise UpstreamError("Binance: unexpected answer")
    return [
        [int(r[0]), float(r[1]), float(r[2]), float(r[3]), float(r[4]), float(r[5])]
        for r in rows
    ]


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
        history=None,
        local=None,
    ):
        self.path = path
        self.fetch = fetch
        # fetch_history in the server, None in tests unless a test passes a fake one
        self.history = history
        # the local Kraken history (kraken_history.History) or None; it wins over `history` for gone ranges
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
            self._db.execute(
                "CREATE TABLE IF NOT EXISTS history (pair TEXT NOT NULL, tf TEXT NOT NULL, t INTEGER NOT NULL,"
                " o REAL NOT NULL, h REAL NOT NULL, l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL,"
                " PRIMARY KEY (pair, tf, t)) WITHOUT ROWID"
            )
            self._db.execute(
                "CREATE TABLE IF NOT EXISTS hcoverage (pair TEXT NOT NULL, tf TEXT NOT NULL, t0 INTEGER NOT NULL,"
                " t1 INTEGER NOT NULL)"
            )

    def close(self):
        with self._db_lock:
            self._db.close()

    # ---- small helpers

    def now_ms(self):
        return int(self.clock() * 1000)

    def _key_lock(self, key):
        with self._guard:
            return self._locks.setdefault(key, threading.Lock())

    def _wait_turn(self):
        with self._guard:
            wait = self._last_call + self.min_gap - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            self._last_call = time.monotonic()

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

    # ---- history fallback (ranges Kraken no longer has)

    def _gone_ranges(self, pair, tf, frm, end):
        return _merge(
            [
                [max(a, frm), min(b, end)]
                for a, b, g in self._coverage(pair, tf)
                if g and not (b < frm or a > end)
            ]
        )

    def _history_missing(self, pair, tf, a, b):
        ms = TF_MS[tf]
        with self._db_lock:
            got = self._db.execute(
                "SELECT t0, t1 FROM hcoverage WHERE pair=? AND tf=?", (pair, tf)
            ).fetchall()
        out, cur = [], a
        for x, y in _merge([list(r) for r in got]):
            if y < cur:
                continue
            if x > b:
                break
            if x > cur:
                out.append([cur, min(x - ms, b)])
            cur = max(cur, y + ms)
            if cur > b:
                break
        if cur <= b:
            out.append([cur, b])
        return [r for r in out if r[0] <= r[1]]

    def _fill_history(self, pair, tf, a, b):
        """Fill [a, b] from the history source. Returns False when it could not be reached."""
        ms = TF_MS[tf]
        cursor, calls = a, 0
        while cursor <= b and calls < 8:
            try:
                rows = self.history(pair, tf, cursor, b)
            except UpstreamError:
                return False
            calls += 1
            with self._db_lock:
                self._db.execute("BEGIN")
                for r in rows:
                    if a <= r[0] <= b:
                        self._db.execute(
                            "INSERT OR IGNORE INTO history VALUES (?,?,?,?,?,?,?,?)",
                            (pair, tf, *r),
                        )
                self._db.execute("COMMIT")
            last = rows[-1][0] if rows else b
            with self._db_lock:
                self._db.execute(
                    "INSERT INTO hcoverage VALUES (?,?,?,?)",
                    (pair, tf, cursor, b if len(rows) < 1000 else last),
                )
            if len(rows) < 1000:
                break
            cursor = last + ms
        return True

    def _history_rows(self, pair, tf, frm, end):
        """History candles for the gone parts of [frm, end], asked once. None without a history source."""
        if not self.history:
            return None
        ranges = self._gone_ranges(pair, tf, frm, end)
        if not ranges:
            return []
        with self._key_lock(("history", pair, tf)):
            for a, b in ranges:
                for x, y in self._history_missing(pair, tf, a, b):
                    self._fill_history(pair, tf, x, y)
        with self._db_lock:
            return self._db.execute(
                "SELECT t, o, h, l, c, v FROM history WHERE pair=? AND tf=? AND t>=? AND t<=? ORDER BY t",
                (pair, tf, frm, end),
            ).fetchall()

    def _history_complete(self, coin, tf, frm, end):
        return all(
            not self._history_missing(coin, tf, a, b)
            for a, b in self._gone_ranges(coin, tf, frm, end)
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
        allow_history=True,
        allow_fetch=True,
    ):
        """Closed candles with open time in [frm, to] as [t, o, h, l, c, v], plus the forming one when the range reaches now.
        allow_history=False answers Kraken candles only (Forward Testing): gone ranges stay gone, never filled from Binance.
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
        # The local Kraken history (verified equal to Kraken's own candles, plan 0.8 phase 1) answers every candle it covers
        # without a call to Kraken; Kraken's API is asked only for the newest candles the history has not reached yet.
        pre = []
        if self.local is not None and tf in LOCAL_TFS and end >= frm_a:
            covered = self.local.covered_until(coin) or 0
            last_local = min(
                end, ((covered // ms) * ms) - ms
            )  # the newest candle whose minutes are all covered
            if last_local >= frm_a and not self.local.gaps(
                coin, frm_a, last_local + ms
            ):
                pre = [tuple(r) for r in self.local.rows(coin, tf, frm_a, last_local)]
                frm_a = last_local + ms
        if end >= frm_a:
            if allow_fetch:
                self.ensure(coin, tf, frm_a, end, now)
        rows = self._select(coin, tf, frm_a, end) if end >= frm_a else []
        forming = None
        if with_forming and to >= (now // ms) * ms:
            forming = self.forming(coin, tf, now)
        missing = bool(self._missing(coin, tf, frm_a, end)) if end >= frm_a else False
        gone = end >= frm_a and self.gone_in(coin, tf, frm_a, end)
        approx = False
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
            gone = any(self.local.gaps(coin, a, b + ms) for a, b in ranges)
        elif gone and allow_history:
            hist = self._history_rows(coin, tf, frm_a, end)
            if hist is not None:
                have = {r[0] for r in rows}
                extra = [r for r in hist if r[0] not in have]
                rows = sorted(list(rows) + extra, key=lambda r: r[0])
                approx = bool(extra)
                gone = not self._history_complete(coin, tf, frm_a, end)
        if pre:
            have = {r[0] for r in pre}
            rows = pre + [r for r in rows if r[0] not in have]
        return {
            "coin": coin,
            "tf": tf,
            "source": "kraken" if not approx else "kraken+binance-approx",
            # some candles came from Binance (the coin against USDT) because Kraken no longer had them
            "approx": approx,
            "candles": [list(r) for r in rows],
            "forming": forming,
            "complete": not missing and not gone,
            "gone": gone,  # part of the range is older than Kraken's window and was never stored
            "missing": missing,  # part of the range could not be asked yet (Kraken unreachable), retried later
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

    def warm_one(self, coin, tf, now=None):
        """Bring one series up to date, from the start of Kraken's window (first run) or from where it stopped."""
        now = self.now_ms() if now is None else now
        window = PAGE * TF_MS[tf]
        return self.ensure(coin, tf, now - window, now, now)


class Warmer(threading.Thread):
    """Keeps 5m, 15m and 1h candles of every watchlist coin current, one request at a time, at least one second apart."""

    def __init__(self, store, coins=None, tfs=WARM_TFS, cycle=60.0, on_cycle=None):
        super().__init__(daemon=True, name="candle-warmer")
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
                for tf in self.tfs:
                    if self._halt.is_set():
                        return
                    try:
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
    """A file name for a journal id (ids hold | and other characters), unique through a short hash."""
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
    "fetch_history",
    "safe_name",
]
