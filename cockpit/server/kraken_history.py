"""Kraken candle history: every 1m candle of the watchlist coins back to each market's first trade, Kraken only.

Sources, oldest first:
  1. Kraken's published OHLCVT archive (one ZIP split into ~2 GB parts, from each market's start to the end of the last full
     quarter). Only our coins' 1m files are read, straight from the remote parts with HTTP range requests, so the 10 GB
     archive is never downloaded whole.
  2. Kraken's public trades API for the gap from the archive's end to now, aggregated into 1m candles.
  3. Kraken's OHLC API (the last 720 candles) keeps it current once the gap is closed.

Rules
  * Kraken writes a candle only for a minute that had a trade. A minute without trades inside a covered range is real (no
    candle), a minute outside every covered range is a gap (unknown). `span` records the covered ranges per coin.
  * Only closed minutes are stored: the minute that is still open is never written.
  * The higher timeframes are built from the 1m candles with UTC boundaries (days at 00:00, weeks from Monday, calendar
    months) and stored in `agg`; a higher-timeframe candle exists when at least one of its minutes had a trade.
  * The database lives outside OneDrive by default (it holds tens of millions of rows): NEXUS_KRAKEN_DB, else
    %LOCALAPPDATA%\\nexus-cockpit\\kraken-history.sqlite (or ~/.nexus-cockpit on other systems).
"""

import calendar
import csv
import io
import json
import os
import sqlite3
import threading
import time
import urllib.error
import urllib.request

try:
    from . import tls  # noqa: F401  (one HTTPS context: the company proxy's CA, see tls.py)
except ImportError:
    import tls  # noqa: F401

ARCHIVE_BASE = "https://assets.kraken.com/marketing/institutions"
ARCHIVE_FULL = "Kraken_OHLCVT_Full_2026Q2.zip"
ARCHIVE_PARTS = 5
ARCHIVE_END_MS = (
    calendar.timegm((2026, 7, 1, 0, 0, 0)) * 1000
)  # the full archive holds everything before 1 July 2026 UTC
API = "https://api.kraken.com/0/public"
PAIRS = {
    "BTC": "XBTUSD",
    "ETH": "ETHUSD",
    "SOL": "SOLUSD",
    "XRP": "XRPUSD",
    "DOGE": "XDGUSD",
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
MIN = 60000
AGG_TFS = ("5m", "15m", "1h", "4h", "1d", "1w", "1M")
TF_MIN = {"1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440}
# Kraken's file server refuses the default Python user agent.
HEADERS = {"User-Agent": "Mozilla/5.0 (nexus-cockpit history import)"}


def default_db():
    if os.environ.get("NEXUS_KRAKEN_DB"):
        return os.environ["NEXUS_KRAKEN_DB"]
    base = os.environ.get("LOCALAPPDATA") or os.path.join(
        os.path.expanduser("~"), ".nexus-cockpit"
    )
    return os.path.join(base, "nexus-cockpit", "kraken-history.sqlite")


# ---------------------------------------------------------------- the archive, read remotely
class RemoteParts(io.RawIOBase):
    """The split ZIP as one seekable file: reads become HTTP range requests on the right part, cached in blocks."""

    BLOCK = 4 * 1024 * 1024

    def __init__(
        self, base=ARCHIVE_BASE, name=ARCHIVE_FULL, parts=ARCHIVE_PARTS, opener=None
    ):
        self.urls = [f"{base}/{name}.part{i:02d}" for i in range(parts)]
        self.open_url = opener or urllib.request.urlopen
        self.sizes = [self._size(u) for u in self.urls]
        self.starts = [sum(self.sizes[:i]) for i in range(parts)]
        self.length = sum(self.sizes)
        self.pos = 0
        self.cache = {}  # block index -> bytes, at most a few blocks
        self.fetched = 0

    def _size(self, url):
        req = urllib.request.Request(url, method="HEAD", headers=HEADERS)
        with self.open_url(req, timeout=30) as r:
            return int(r.headers["Content-Length"])

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, off, whence=0):
        self.pos = (
            off if whence == 0 else self.pos + off if whence == 1 else self.length + off
        )
        return self.pos

    def _range(self, a, b):
        """Bytes [a, b) of the joined archive, across part boundaries."""
        out = bytearray()
        for i, (s, n) in enumerate(zip(self.starts, self.sizes)):
            lo, hi = max(a, s), min(b, s + n)
            if lo >= hi:
                continue
            req = urllib.request.Request(
                self.urls[i],
                headers={**HEADERS, "Range": f"bytes={lo - s}-{hi - s - 1}"},
            )
            for attempt in range(5):
                try:
                    with self.open_url(req, timeout=120) as r:
                        data = r.read()
                    if len(data) != hi - lo:
                        raise OSError(f"short read {len(data)} of {hi - lo}")
                    break
                except (urllib.error.URLError, OSError, TimeoutError):
                    if attempt == 4:
                        raise
                    time.sleep(2 * (attempt + 1))
            out += data
            self.fetched += len(data)
        return bytes(out)

    def _block(self, k):
        if k not in self.cache:
            if len(self.cache) >= 8:
                self.cache.pop(next(iter(self.cache)))
            a = k * self.BLOCK
            self.cache[k] = self._range(a, min(self.length, a + self.BLOCK))
        return self.cache[k]

    def readinto(self, buf):
        n = min(len(buf), self.length - self.pos)
        if n <= 0:
            return 0
        got = 0
        while got < n:
            k, off = divmod(self.pos, self.BLOCK)
            blk = self._block(k)
            take = min(n - got, len(blk) - off)
            buf[got : got + take] = blk[off : off + take]
            got += take
            self.pos += take
        return got


def archive_members(zf):
    """{coin: ZipInfo} of the 1m files of our coins."""
    want = {f"{pair}_1.csv": coin for coin, pair in PAIRS.items()}
    out = {}
    for info in zf.infolist():
        base = info.filename.replace("\\", "/").split("/")[-1]
        if base in want:
            out[want[base]] = info
    return out


# ---------------------------------------------------------------- the store
class History:
    def __init__(self, path=None):
        self.path = path or default_db()
        os.makedirs(os.path.dirname(os.path.abspath(self.path)), exist_ok=True)
        self.lock = threading.RLock()
        self.db = sqlite3.connect(
            self.path, check_same_thread=False, isolation_level=None, timeout=120
        )
        with self.lock:
            self.db.execute("PRAGMA journal_mode=WAL")
            self.db.execute("PRAGMA synchronous=NORMAL")
            self.db.execute(
                "CREATE TABLE IF NOT EXISTS m1 (pair TEXT NOT NULL, t INTEGER NOT NULL, o REAL NOT NULL, h REAL NOT NULL,"
                " l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (pair, t)) WITHOUT ROWID"
            )
            self.db.execute(
                "CREATE TABLE IF NOT EXISTS agg (pair TEXT NOT NULL, tf TEXT NOT NULL, t INTEGER NOT NULL, o REAL NOT NULL,"
                " h REAL NOT NULL, l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL, n INTEGER NOT NULL,"
                " PRIMARY KEY (pair, tf, t)) WITHOUT ROWID"
            )
            # covered 1m ranges [t0, t1) per coin: inside them a missing minute had no trade, outside them it is unknown
            self.db.execute(
                "CREATE TABLE IF NOT EXISTS span (pair TEXT NOT NULL, source TEXT NOT NULL, t0 INTEGER NOT NULL, t1 INTEGER NOT NULL)"
            )
            self.db.execute(
                "CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)"
            )

    def close(self):
        with self.lock:
            self.db.close()

    # ---- coverage
    def spans(self, coin):
        with self.lock:
            rows = self.db.execute(
                "SELECT t0, t1 FROM span WHERE pair=? ORDER BY t0", (coin,)
            ).fetchall()
        out = []
        for a, b in rows:
            if out and a <= out[-1][1]:
                out[-1][1] = max(out[-1][1], b)
            else:
                out.append([a, b])
        return out

    def add_span(self, coin, source, t0, t1):
        if t1 > t0:
            with self.lock:
                self.db.execute(
                    "INSERT INTO span VALUES (?,?,?,?)",
                    (coin, source, int(t0), int(t1)),
                )

    def covered_until(self, coin):
        """The end of the covered range that reaches furthest, or None."""
        s = self.spans(coin)
        return s[-1][1] if s else None

    def gaps(self, coin, frm, to):
        """Parts of [frm, to) that no span covers, as [[a, b)]."""
        out, cur = [], frm
        for a, b in self.spans(coin):
            if b <= cur:
                continue
            if a >= to:
                break
            if a > cur:
                out.append([cur, min(a, to)])
            cur = max(cur, b)
            if cur >= to:
                break
        if cur < to:
            out.append([cur, to])
        return out

    # ---- writing 1m candles
    def insert_m1(self, coin, rows):
        """rows: (t ms, o, h, l, c, v, n). Existing minutes are kept (a candle is never changed once stored)."""
        with self.lock:
            self.db.execute("BEGIN")
            try:
                self.db.executemany(
                    "INSERT OR IGNORE INTO m1 VALUES (?,?,?,?,?,?,?,?)",
                    ((coin, *r) for r in rows),
                )
                self.db.execute("COMMIT")
            except Exception:
                self.db.execute("ROLLBACK")
                raise

    def import_archive_member(self, coin, zf, info, batch=200000):
        """Read one coin's 1m CSV from the archive into m1 and record its span. Returns (rows, first ms, last ms)."""
        n, first, last, buf = 0, None, None, []
        with zf.open(info) as raw:
            for rec in csv.reader(io.TextIOWrapper(raw, encoding="utf-8")):
                if not rec or not rec[0].strip().isdigit():
                    continue  # a header line, if any
                t = int(rec[0]) * 1000
                row = (
                    t,
                    float(rec[1]),
                    float(rec[2]),
                    float(rec[3]),
                    float(rec[4]),
                    float(rec[5]),
                    int(float(rec[6])),
                )
                if t >= ARCHIVE_END_MS or min(row[1:5]) <= 0:
                    continue
                buf.append(row)
                first = t if first is None else min(first, t)
                last = t if last is None else max(last, t)
                if len(buf) >= batch:
                    self.insert_m1(coin, buf)
                    n += len(buf)
                    buf = []
        if buf:
            self.insert_m1(coin, buf)
            n += len(buf)
        if first is not None:
            self.add_span(coin, "archive", first, ARCHIVE_END_MS)
        return n, first, last

    # ---- the gap from the archive to now, from the trades API
    def fill_trades(
        self, coin, now_ms=None, fetch=None, pause=1.1, log=print, max_calls=None
    ):
        """Aggregate Kraken's public trades into 1m candles from the end of coverage up to the last closed minute."""
        fetch = fetch or fetch_trades
        start = self.covered_until(coin)
        if start is None:
            raise ValueError(f"{coin}: import the archive first")
        now_ms = now_ms or int(time.time() * 1000)
        stop = (now_ms // MIN) * MIN  # the open minute is never written
        since_ns = start * 1_000_000
        cur, calls = None, 0  # cur: the minute being built [t, o, h, l, c, v, n]
        seen_id = None
        span_from = start
        while True:
            trades, last_ns = fetch(PAIRS[coin], since_ns)
            calls += 1
            done_to = None
            rows = []
            for tr in trades:
                price, vol, ts = tr[0], tr[1], tr[2]
                tid = tr[3] if len(tr) > 3 else None
                if tid is not None:
                    if seen_id is not None and tid <= seen_id:
                        continue  # the first trade of a page repeats the last one of the page before
                    seen_id = tid
                t = int(ts * 1000) // MIN * MIN
                if t < start:
                    continue
                if t >= stop:
                    done_to = stop
                    break
                if cur and t != cur[0]:
                    rows.append(tuple(cur))
                    cur = None
                if cur is None:
                    cur = [t, price, price, price, price, vol, 1]
                else:
                    cur[2] = max(cur[2], price)
                    cur[3] = min(cur[3], price)
                    cur[4] = price
                    cur[5] += vol
                    cur[6] += 1
            if rows:
                self.insert_m1(coin, rows)
            # every minute before the one still being built is complete
            complete_to = done_to or (
                cur[0] if cur else min(stop, int(last_ns) // 1_000_000 // MIN * MIN)
            )
            if complete_to > span_from:
                self.add_span(coin, "trades", span_from, complete_to)
                span_from = complete_to
            if done_to or not trades or int(last_ns) <= since_ns:
                # every trade up to now has been read: the minute still being built is complete when it is closed, and
                # the minutes after the last trade up to the last closed one had no trade
                if cur and cur[0] < stop:
                    self.insert_m1(coin, [tuple(cur)])
                if stop > span_from:
                    self.add_span(coin, "trades", span_from, stop)
                break
            since_ns = int(last_ns)
            if calls % 50 == 0:
                log(
                    f"{coin}: {calls} calls, at {time.strftime('%Y-%m-%d %H:%M', time.gmtime(span_from / 1000))} UTC"
                )
            if max_calls and calls >= max_calls:
                break
            time.sleep(pause)
        return calls

    # ---- the higher timeframes
    def rebuild_agg(self, coin, frm=None, tfs=AGG_TFS):
        """(Re)build the higher timeframes from 1m, from the bucket that contains frm (all when None)."""
        with self.lock:
            for tf in tfs:
                start = bucket_start(tf, frm) if frm is not None else -1
                self.db.execute("BEGIN")
                try:
                    self.db.execute(
                        "DELETE FROM agg WHERE pair=? AND tf=? AND t>=?",
                        (coin, tf, start),
                    )
                    cur, out = None, []
                    for t, o, h, lo, c, v, n in self.db.execute(
                        "SELECT t, o, h, l, c, v, n FROM m1 WHERE pair=? AND t>=? ORDER BY t",
                        (coin, max(start, 0)),
                    ):
                        b = bucket_start(tf, t)
                        if cur and cur[0] != b:
                            out.append(cur)
                            cur = None
                        if cur is None:
                            cur = [b, o, h, lo, c, v, n]
                        else:
                            cur[2] = max(cur[2], h)
                            cur[3] = min(cur[3], lo)
                            cur[4] = c
                            cur[5] += v
                            cur[6] += n
                        if len(out) >= 50000:
                            self.db.executemany(
                                "INSERT INTO agg VALUES (?,?,?,?,?,?,?,?,?)",
                                ((coin, tf, *r) for r in out),
                            )
                            out = []
                    if cur:
                        out.append(cur)
                    self.db.executemany(
                        "INSERT INTO agg VALUES (?,?,?,?,?,?,?,?,?)",
                        ((coin, tf, *r) for r in out),
                    )
                    self.db.execute("COMMIT")
                except Exception:
                    self.db.execute("ROLLBACK")
                    raise

    # ---- reading
    def rows(self, coin, tf, frm, to):
        """Candles with open time in [frm, to] as [t, o, h, l, c, v]. The newest higher-timeframe candle may still be open."""
        with self.lock:
            if tf == "1m":
                q = "SELECT t, o, h, l, c, v FROM m1 WHERE pair=? AND t>=? AND t<=? ORDER BY t"
                return [list(r) for r in self.db.execute(q, (coin, frm, to))]
            q = "SELECT t, o, h, l, c, v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<=? ORDER BY t"
            return [list(r) for r in self.db.execute(q, (coin, tf, frm, to))]

    # ---- keeping it current
    def top_up(self, coin, now_ms=None, fetch=None, slow_tfs_every=600):
        """Add the minutes closed since the end of coverage from Kraken's OHLC API (its last 720 minutes) and update the
        higher timeframes they touch. Returns the number of new minutes, or None when coverage ends further back than the API
        reaches (then the trades fill has to close the gap first). A minute the API reports with no trades is not a candle."""
        fetch = fetch or fetch_ohlc
        start = self.covered_until(coin)
        now_ms = now_ms or int(time.time() * 1000)
        stop = (now_ms // MIN) * MIN
        if start is None or start >= stop:
            return 0
        rows = fetch(PAIRS[coin], 1, start // 1000 - 60)
        if not rows or int(rows[0][0]) * 1000 > start:
            return None  # the API window no longer reaches the end of coverage
        new = [
            (
                int(r[0]) * 1000,
                float(r[1]),
                float(r[2]),
                float(r[3]),
                float(r[4]),
                float(r[6]),
                int(r[7]),
            )
            for r in rows
            if start <= int(r[0]) * 1000 < stop and int(r[7]) > 0
        ]
        if new:
            self.insert_m1(coin, new)
        self.add_span(coin, "ohlc", start, stop)
        fast = tuple(tf for tf in AGG_TFS if tf not in ("1w", "1M"))
        self.rebuild_agg(coin, frm=start, tfs=fast)
        last_slow = self._slow_at.get(coin, 0)
        if time.monotonic() - last_slow >= slow_tfs_every:
            self.rebuild_agg(coin, frm=start, tfs=("1w", "1M"))
            self._slow_at[coin] = time.monotonic()
        return len(new)

    _slow_at = {}

    def status(self, coin):
        with self.lock:
            n, a, b = self.db.execute(
                "SELECT COUNT(*), MIN(t), MAX(t) FROM m1 WHERE pair=?", (coin,)
            ).fetchone()
        return {
            "coin": coin,
            "candles": n,
            "first": a,
            "last": b,
            "spans": self.spans(coin),
        }


def bucket_start(tf, t):
    """The open time (ms, UTC) of the candle of timeframe tf that holds the moment t."""
    if tf in TF_MIN:
        ms = TF_MIN[tf] * MIN
        return t // ms * ms
    if tf == "1w":  # weeks start Monday 00:00 UTC; 1970-01-01 was a Thursday
        day = t // 86400000
        return (day - (day + 3) % 7) * 86400000
    if tf == "1M":
        g = time.gmtime(t / 1000)
        return calendar.timegm((g.tm_year, g.tm_mon, 1, 0, 0, 0)) * 1000
    raise ValueError(tf)


def fetch_trades(pair, since_ns, timeout=30):
    """One page of Kraken's public trades: ([(price, volume, time s, trade id)], last ns). Waits and retries on the rate limit.
    A page starts with the last trade of the page before (the cursor is inclusive), so the caller skips ids it has seen."""
    url = f"{API}/Trades?pair={pair}&since={int(since_ns)}&count=1000"
    for attempt in range(8):
        try:
            with urllib.request.urlopen(
                urllib.request.Request(url, headers=HEADERS), timeout=timeout
            ) as r:
                data = json.loads(r.read())
        except (urllib.error.URLError, OSError, TimeoutError, ValueError):
            time.sleep(3 * (attempt + 1))
            continue
        if data.get("error"):
            if any(
                "Too many requests" in e or "Rate limit" in e for e in data["error"]
            ):
                time.sleep(5 * (attempt + 1))
                continue
            raise RuntimeError("Kraken: " + ", ".join(data["error"]))
        res = data["result"]
        key = next(k for k in res if k != "last")
        return [
            (float(x[0]), float(x[1]), float(x[2]), int(x[6]) if len(x) > 6 else None)
            for x in res[key]
        ], res["last"]
    raise RuntimeError("Kraken trades could not be read after 8 tries")


def fetch_ohlc(pair, interval_min, since_s=0, timeout=20):
    """Kraken's OHLC rows: [t s, o, h, l, c, vwap, volume, count]; the last row is the open candle."""
    url = f"{API}/OHLC?pair={pair}&interval={interval_min}&since={int(since_s)}"
    with urllib.request.urlopen(
        urllib.request.Request(url, headers=HEADERS), timeout=timeout
    ) as r:
        data = json.loads(r.read())
    if data.get("error"):
        raise RuntimeError("Kraken: " + ", ".join(data["error"]))
    res = data["result"]
    return res[next(k for k in res if k != "last")]


class Keeper(threading.Thread):
    """Keeps the history current while the server runs. Every cycle each coin gets the minutes closed since its coverage ends
    (Kraken's OHLC API, the last 12 hours). A coin that is further behind is filled from Kraken's trades in slices of
    `slice_calls` calls (about a minute each, one coin per cycle step), so the whole gap closes by itself while the app runs
    and no manual step is needed. A slice stops anywhere: the next one continues from the covered end."""

    def __init__(
        self,
        history,
        coins=None,
        cycle=60.0,
        log=None,
        slice_calls=50,
        fill=None,
        pause=1.1,
        ohlc=None,
    ):
        super().__init__(daemon=True, name="kraken-history-keeper")
        self.history = history
        self.coins = list(coins or PAIRS)
        self.cycle = cycle
        self.log = log or (lambda m: None)
        self.slice_calls = slice_calls
        self.fill = fill  # a fetch function for the trades (tests), else Kraken's
        self.ohlc = ohlc  # and for the OHLC rows
        self.pause = pause
        self.behind = set()
        self._halt = threading.Event()

    def stop(self):
        self._halt.set()

    def step(self, coin):
        """One coin: top it up, or fill one slice when it is further behind than the API reaches. Returns what it did."""
        got = self.history.top_up(coin, fetch=self.ohlc)
        if got is not None:
            self.behind.discard(coin)
            return "topped-up"
        if coin not in self.behind:
            self.log(
                f"{coin}: history ends more than 12 hours ago, filling it from Kraken's trades in the background"
            )
        self.behind.add(coin)
        before = self.history.covered_until(coin)
        self.history.fill_trades(
            coin,
            fetch=self.fill,
            pause=self.pause,
            max_calls=self.slice_calls,
            log=lambda m: None,
        )
        self.history.rebuild_agg(coin, frm=before)
        return "filled"

    def run(self):
        while not self._halt.is_set():
            started = time.monotonic()
            for coin in self.coins:
                if self._halt.is_set():
                    return
                try:
                    did = self.step(coin)
                except Exception as e:  # noqa: BLE001 - one coin never stops the others
                    self.log(f"{coin}: history update failed: {str(e)[:120]}")
                    did = None
                self._halt.wait(0.2 if did == "filled" else 1.1)
            # while any coin is still behind, go straight on: the fill is the work, the cycle pause is for topping up
            if not self.behind:
                self._halt.wait(max(1.0, self.cycle - (time.monotonic() - started)))
