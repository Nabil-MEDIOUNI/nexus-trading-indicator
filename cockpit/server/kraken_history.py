"""Kraken candle history: every 1m candle of the watchlist coins back to each market's first trade, Kraken only.

Sources, oldest first:
  1. Kraken's published OHLCVT archives: the full one (one ZIP split into ~2 GB parts, from each market's start to 30 June
     2026) and the quarterly ones after it (July to September 2026). Only our coins' 1m files are read, straight from the
     remote files with HTTP range requests, so no archive is ever downloaded whole.
  2. Kraken's public trades API for the gap from the last archive's end to now, aggregated into 1m candles.
  3. Kraken's OHLC API (the last 720 candles) keeps it current once the gap is closed.
  A futures market (PF_..., gold, oil, the Nasdaq 100) is in no archive: its 1m candles come from Kraken's futures candles,
  from the day Kraken listed it, and stay current from them. A futures minute with no trade comes with volume 0 and is not
  stored, as a spot minute without a trade is not. Kraken gives no trade count for futures: a stored minute counts 1.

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
import pathlib
import re
import sqlite3
import threading
import time
import urllib.request

import data_home
import markets
import tls  # noqa: F401  (the company proxy's CA: the tool's commands run without the server, see tls.py)

ARCHIVE_BASE = "https://assets.kraken.com/marketing/institutions"
ARCHIVE_FULL = "Kraken_OHLCVT_Full_2026Q2.zip"
ARCHIVE_PARTS = 5
# the quarterly archives after the full one, oldest first: (file, first ms, end ms), one file each (no parts)
QUARTERS = (
    (
        "Kraken_OHLCVT_2026Q3.zip",
        calendar.timegm((2026, 7, 1, 0, 0, 0)) * 1000,
        calendar.timegm((2026, 10, 1, 0, 0, 0)) * 1000,
    ),
)
FUTURES_API = "https://futures.kraken.com/api/charts/v1/trade"
FUTURES_PAGE = (
    2000  # Kraken's futures candles answer at most this many candles a request
)
FUTURES_RES = {1: "1m", 5: "5m", 15: "15m", 60: "1h", 240: "4h", 1440: "1d"}
ARCHIVE_END_MS = (
    calendar.timegm((2026, 7, 1, 0, 0, 0)) * 1000
)  # the full archive holds everything before 1 July 2026 UTC
API = "https://api.kraken.com/0/public"
PAIRS = dict(markets.PAIRS)  # coin -> Kraken's name, every market of engine/markets.js
PAIRS_REV = {v: k for k, v in PAIRS.items()}  # Kraken's name -> coin
MIN = 60000
AGG_TFS = ("5m", "15m", "1h", "4h", "1d", "1w", "1M")
PENDING = "agg_pending:"  # meta key of a market's higher candles still to build
TF_MIN = {"1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440}
# Kraken's file server refuses the default Python user agent.
HEADERS = {"User-Agent": "Mozilla/5.0 (nexus-cockpit history import)"}


def default_db():
    return data_home.history_db()  # shared with the first Cockpit, raw candles only


def default_backups():
    return os.path.join(os.path.dirname(os.path.abspath(default_db())), "backups")


def _check_copy(path):
    """SQLite's quick check of a finished copy: "ok", or what is broken."""
    # as_uri escapes the path: a "#" or a "%" in a folder name would otherwise change what is opened (the second review)
    c = sqlite3.connect(
        pathlib.Path(os.path.abspath(path)).as_uri() + "?mode=ro", uri=True
    )
    try:
        return c.execute("PRAGMA quick_check").fetchone()[0]
    finally:
        c.close()


BACKUP_NAME = re.compile(
    r"^kraken-history-\d{8}-\d{4}\.sqlite$"
)  # only these are ever let go, never a file of the trader's


def backup(dest_dir=None, src=None, keep=2, log=print, pages=-1):
    """A copy of the history made with SQLite's online backup while the server and its keeper keep reading and writing it.
    One step (pages=-1): in WAL mode that is a read of one moment of the file and never blocks the keeper. In steps, SQLite
    starts the copy again at each write of another connection, and the keeper writes about every minute, so a copy of the
    7 GB file would never end. The source is opened read only and must hold candles: a missing or empty file makes no copy
    (else an empty copy would pass its check and push out a real one). The copy is written as .part, removed if anything
    fails, checked, then named kraken-history-<UTC date>-<time>.sqlite. Only the `keep` newest copies of exactly that name
    stay, the new one always. Returns the copy's path."""
    src = os.path.abspath(src or default_db())
    s = sqlite3.connect(pathlib.Path(src).as_uri() + "?mode=ro", uri=True, timeout=120)
    try:
        try:
            has = s.execute("SELECT 1 FROM m1 LIMIT 1").fetchone()
        except sqlite3.DatabaseError as e:
            raise RuntimeError(f"no backup: {src} is not a candle history ({e})") from e
        if not has:
            raise RuntimeError(f"no backup: {src} holds no candles")
        dest_dir = dest_dir or default_backups()
        os.makedirs(dest_dir, exist_ok=True)
        name = time.strftime("kraken-history-%Y%m%d-%H%M.sqlite", time.gmtime())
        final = os.path.join(dest_dir, name)
        part = final + ".part"
        if os.path.exists(part):
            os.remove(part)
        d = sqlite3.connect(part)
        try:

            def progress(status, remaining, total):
                log(f"backup: {total - remaining} of {total} pages")

            log("backup: copying")
            s.backup(d, pages=pages, progress=progress, sleep=0.05)
            # the copy is a plain file: in WAL mode (the source's) every later open would leave -wal and -shm files beside it
            d.execute("PRAGMA journal_mode=DELETE")
        except BaseException:
            d.close()
            os.remove(part)
            raise
        d.close()
    finally:
        s.close()
    try:
        got = _check_copy(part)
        if got != "ok":
            raise RuntimeError(f"the backup failed its check: {got}")
        os.replace(
            part, final
        )  # can fail on Windows while an old copy of the same minute is open
    except BaseException:
        if os.path.exists(part):
            os.remove(part)
        raise
    copies = sorted(
        f for f in os.listdir(dest_dir) if BACKUP_NAME.match(f) and f != name
    )
    for old in copies[: max(0, len(copies) - (keep - 1))] if keep else []:
        os.remove(os.path.join(dest_dir, old))
    log(f"backup: {final}")
    return final


# ---------------------------------------------------------------- the archive, read remotely
class RemoteParts(io.RawIOBase):
    """The split ZIP as one seekable file: reads become HTTP range requests on the right part, cached in blocks."""

    BLOCK = 4 * 1024 * 1024

    def __init__(
        self, base=ARCHIVE_BASE, name=ARCHIVE_FULL, parts=ARCHIVE_PARTS, opener=None
    ):
        # parts=0: one file with no parts (a quarterly archive)
        self.urls = (
            [f"{base}/{name}.part{i:02d}" for i in range(parts)]
            if parts
            else [f"{base}/{name}"]
        )
        parts = len(self.urls)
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
            # 2026-10-19: one coin's rows are read by its index, not by a pass over every coin's (130,000 rows)
            self.db.execute("CREATE INDEX IF NOT EXISTS span_pair ON span (pair, t0)")
            self.db.execute(
                "CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)"
            )

    def close(self):
        with self.lock:
            self.db.close()

    # ---- coverage
    # 2026-10-19 (the trader: "changing timeframes, changing coins, opening a trade, everywhere so slow"): the keeper adds a row
    # about every minute per coin, so a coin has thousands of rows; reading and merging them took 95 percent of a candle request
    # (about 30 ms, twice a request). The merged ranges are kept per coin: this connection's own adds update them, and SQLite's
    # data_version says when another connection (tools/kraken_history.py repair) changed the file, which empties them.
    def _coverage(self, coin):
        dv = self.db.execute("PRAGMA data_version").fetchone()[0]
        cache = self.__dict__.setdefault("_spans", {})
        if self.__dict__.get("_dv") != dv:
            cache.clear()
            self._dv = dv
        if coin not in cache:
            rows = self.db.execute(
                "SELECT t0, t1 FROM span WHERE pair=? ORDER BY t0", (coin,)
            ).fetchall()
            out = []
            for a, b in rows:
                if out and a <= out[-1][1]:
                    out[-1][1] = max(out[-1][1], b)
                else:
                    out.append([a, b])
            cache[coin] = out
        return cache[coin]

    def spans(self, coin):
        with self.lock:
            return [list(x) for x in self._coverage(coin)]

    def add_span(self, coin, source, t0, t1):
        if t1 > t0:
            with self.lock:
                self.db.execute(
                    "INSERT INTO span VALUES (?,?,?,?)",
                    (coin, source, int(t0), int(t1)),
                )
                cache = self.__dict__.get("_spans")
                if (
                    cache is not None and coin in cache
                ):  # the merged ranges take the new one in
                    merged, a, b = [], int(t0), int(t1)
                    for x, y in sorted(cache[coin] + [[a, b]]):
                        if merged and x <= merged[-1][1]:
                            merged[-1][1] = max(merged[-1][1], y)
                        else:
                            merged.append([x, y])
                    cache[coin] = merged

    def covered_until(self, coin):
        """The end of the covered range that reaches furthest, or None."""
        s = self.spans(coin)
        return s[-1][1] if s else None

    def traded_in(self, runs, skip=()):
        """For each run [a, b] of minutes, the first minute any market but those in skip has a candle, if one has: one look up
        a market on its index (pair, t), never a pass over the table. silences.unheard reads it."""
        out = []
        with self.lock:
            for a, b in runs:
                for coin in PAIRS:
                    if coin in skip or markets.is_futures_pair(PAIRS[coin]):
                        continue  # Kraken Futures is another venue: its trades say nothing of the spot exchange
                    r = self.db.execute(
                        "SELECT t FROM m1 WHERE pair=? AND t>=? AND t<=? LIMIT 1",
                        (coin, a, b),
                    ).fetchone()
                    if r:
                        out.append(r[0])
                        break
        return sorted(out)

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
        """rows: (t ms, o, h, l, c, v, n). Existing minutes are kept (a candle is never changed once stored). The same
        transaction records that the higher timeframes from the first of them are still to build (pending)."""
        rows = list(rows)
        with self.lock:
            self.db.execute("BEGIN")
            try:
                self.db.executemany(
                    "INSERT OR IGNORE INTO m1 VALUES (?,?,?,?,?,?,?,?)",
                    ((coin, *r) for r in rows),
                )
                if rows:
                    self._mark_pending(coin, min(r[0] for r in rows))
                self.db.execute("COMMIT")
            except Exception:
                self.db.execute("ROLLBACK")
                raise

    def import_archive_member(
        self, coin, zf, info, batch=200000, start_ms=None, end_ms=ARCHIVE_END_MS
    ):
        """Read one coin's 1m CSV from an archive into m1 and record its span. Returns (rows, first ms, last ms).
        The full archive (start_ms None) covers from the coin's first trade. A quarterly archive covers from its own first
        day when the coin was covered up to it, else (the coin is new in that quarter) from its first trade, to end_ms."""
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
                if t >= end_ms or min(row[1:5]) <= 0 or (start_ms and t < start_ms):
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
            joined = start_ms and (self.covered_until(coin) or 0) >= start_ms
            self.add_span(coin, "archive", start_ms if joined else first, end_ms)
        return n, first, last

    # ---- the gap from the archive to now, from the trades API
    def fill_trades(
        self,
        coin,
        now_ms=None,
        fetch=None,
        pause=1.1,
        log=print,
        max_calls=None,
        start_ms=None,
        sleep=None,
    ):
        """Aggregate Kraken's public trades into 1m candles from the end of coverage up to the last closed minute. A futures
        market fills from Kraken's futures candles instead (fill_futures). start_ms: where a coin that is in no archive starts
        (its first trade)."""
        if markets.is_futures_pair(PAIRS[coin]):
            return self.fill_futures(
                coin,
                now_ms=now_ms,
                fetch=fetch,
                pause=pause,
                log=log,
                max_calls=max_calls,
                sleep=sleep,
            )
        fetch = fetch or fetch_trades
        sleep = sleep or time.sleep
        start = self.covered_until(coin)
        if start is None:
            start = start_ms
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
            sleep(pause)
        return calls

    def fill_futures(
        self,
        coin,
        now_ms=None,
        fetch=None,
        pause=1.1,
        log=print,
        max_calls=None,
        sleep=None,
    ):
        """A futures market's 1m candles from Kraken's futures candles, from the end of coverage (or the day Kraken listed it)
        up to the last closed minute, FUTURES_PAGE minutes a call. A minute with no trade (volume 0) is covered and not stored.
        Returns the number of calls."""
        fetch = fetch or fetch_futures
        sleep = sleep or time.sleep
        now_ms = now_ms or int(time.time() * 1000)
        stop = (now_ms // MIN) * MIN  # the open minute is never written
        start = self.covered_until(coin)
        cursor, calls = (start if start is not None else 0), 0
        while cursor < stop:
            to = min(stop, cursor + FUTURES_PAGE * MIN) if cursor else stop
            rows = fetch(PAIRS[coin], 1, cursor // 1000, to_s=to // 1000)
            calls += 1
            rows = [r for r in rows if cursor <= int(r[0]) * 1000 < stop]
            if not rows:
                # Kraken's futures candles hold every minute, a quiet or a closed one with volume 0 (checked 2026-11-15 on a
                # Saturday): no candle at all is a failed read or a market not listed yet, never minutes to cover. The next
                # fill asks again from here.
                break
            else:
                first = int(rows[0][0]) * 1000
                last = int(rows[-1][0]) * 1000
                self.insert_m1(
                    coin,
                    [
                        (
                            int(r[0]) * 1000,
                            float(r[1]),
                            float(r[2]),
                            float(r[3]),
                            float(r[4]),
                            float(r[6]),
                            1,
                        )
                        for r in rows
                        if float(r[6]) > 0
                    ],
                )
                begin = cursor if start is not None else first
                start = begin
                self.add_span(coin, "futures", begin, last + MIN)
                cursor = last + MIN
            if calls % 20 == 0:
                log(
                    f"{coin}: {calls} calls, at {time.strftime('%Y-%m-%d %H:%M', time.gmtime(cursor / 1000))} UTC"
                )
            if max_calls and calls >= max_calls:
                break
            sleep(pause)
        return calls

    # ---- the higher timeframes
    # 2026-12-08 (PLATFORM-READY.md, blocks D and G): a stop between a market's minutes and their higher timeframes left
    # minutes stored and covered with no 5m to 1M candles above them, and no later run saw it. Now the transaction that
    # stores minutes records, per timeframe, the first minute whose higher candles are still to build. A rebuild that covers
    # it clears it, in its own transaction. Whatever stops in between, finish_pending builds the rest from the minutes.
    def _pending_row(self, coin):
        r = self.db.execute(
            "SELECT v FROM meta WHERE k=?", (PENDING + coin,)
        ).fetchone()
        return json.loads(r[0]) if r else {}

    def _put_pending(self, coin, cur):
        if cur:
            self.db.execute(
                "INSERT OR REPLACE INTO meta VALUES (?,?)",
                (PENDING + coin, json.dumps(cur)),
            )
        else:
            self.db.execute("DELETE FROM meta WHERE k=?", (PENDING + coin,))

    def _mark_pending(self, coin, t):
        """Inside the caller's transaction: the higher candles from minute t on are still to build, in every timeframe."""
        cur = self._pending_row(coin)
        new = {tf: min(cur.get(tf, t), int(t)) for tf in AGG_TFS}
        if new != cur:
            self._put_pending(coin, new)

    def pending(self, coin=None):
        """{coin: {tf: first minute ms}} of the higher candles still to build (a stop came between the minutes and them)."""
        with self.lock:
            rows = self.db.execute(
                "SELECT k, v FROM meta WHERE k LIKE ?", (PENDING + "%",)
            ).fetchall()
        out = {k[len(PENDING) :]: json.loads(v) for k, v in rows}
        return {coin: out[coin]} if coin and coin in out else ({} if coin else out)

    def finish_pending(self, log=None, skip=None):
        """Build the higher candles a stop left out, from the minutes, market by market. Returns the markets built. skip: a
        market another writer has in hand (the keeper leaves the first load's markets: its pending mark is the job's)."""
        done = []
        for coin, tfs in sorted(self.pending().items()):
            if skip and skip(coin):
                continue
            t0 = time.time()
            for tf, frm in sorted(tfs.items(), key=lambda x: AGG_TFS.index(x[0])):
                self.rebuild_agg(coin, frm=frm, tfs=(tf,))
            done.append(coin)
            if log:
                log(
                    f"{coin}: the higher candles a stop left out are built, from "
                    f"{time.strftime('%Y-%m-%d %H:%M', time.gmtime(min(tfs.values()) / 1000))} UTC, "
                    f"{time.time() - t0:.0f} s"
                )
        return done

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
                    cur = self._pending_row(coin)
                    if (
                        tf in cur and cur[tf] >= start
                    ):  # every pending minute of this timeframe is built now
                        del cur[tf]
                        self._put_pending(coin, cur)
                    self.db.execute("COMMIT")
                except Exception:
                    self.db.execute("ROLLBACK")
                    raise

    def heal_agg(self, coin, frm, to, tfs=("5m", "15m", "1h", "4h", "1d")):
        """The higher timeframes of [frm, to) built again where they differ from the minutes under them: a candle missing
        (2026-10-16: BTC's 5m candles of 14 Oct 13:55 to 18:10 UTC were missing while every minute was there) or a candle whose
        volume is not the sum of its minutes' (2026-11-15: minutes stored after their candle was built, BTC's hour of 10 Nov
        22:00 UTC and weeks of every coin). Returns the timeframes built again."""
        healed = []
        for tf in tfs:
            a, b = bucket_start(tf, frm), bucket_start(tf, to)
            with self.lock:
                if tf in TF_MIN:  # fixed lengths: summed by SQLite, one row a candle
                    ms = TF_MIN[tf] * MIN
                    mins = self.db.execute(
                        "SELECT (t / ?) * ?, SUM(v) FROM m1 WHERE pair=? AND t>=? AND t<? GROUP BY t / ?",
                        (ms, ms, coin, a, b, ms),
                    ).fetchall()
                else:  # the week and the month: their minutes, put in their candle below
                    mins = self.db.execute(
                        "SELECT t, v FROM m1 WHERE pair=? AND t>=? AND t<?",
                        (coin, a, b),
                    ).fetchall()
                built = dict(
                    self.db.execute(
                        "SELECT t, v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<?",
                        (coin, tf, a, b),
                    ).fetchall()
                )
            want = {}
            for t, v in mins:
                k = bucket_start(tf, t)
                want[k] = want.get(k, 0.0) + v
            same = set(want) == set(built) and all(
                abs(built[k] - v) <= 1e-9 * max(1.0, abs(v)) for k, v in want.items()
            )
            if not same:
                self.rebuild_agg(coin, frm=a, tfs=(tf,))
                healed.append(tf)
        return healed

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
        if start is None and markets.is_futures_pair(PAIRS[coin]):
            return None  # a futures market with no history yet: the fill reads it from its listing (fill_futures)
        if start is None or start >= stop:
            return 0
        rows = fetch(PAIRS[coin], 1, start // 1000 - 60)
        if not rows or int(rows[0][0]) * 1000 > start:
            return None  # the API window no longer reaches the end of coverage
        if (
            markets.is_futures_pair(PAIRS[coin])
            and len(rows) >= FUTURES_PAGE
            and int(rows[-1][0]) * 1000 < stop - MIN
        ):
            return None  # a futures page ends before now: the fill closes the gap first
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
        reach = stop
        if markets.is_futures_pair(PAIRS[coin]):
            # its feed sends every minute up to the open one: covered to its last candle only, so a feed that lags or
            # stops short never marks minutes covered that it did not send
            reach = min(stop, int(rows[-1][0]) * 1000 + MIN)
        if reach <= start:
            return 0
        self.add_span(coin, "ohlc", start, reach)
        fast = tuple(tf for tf in AGG_TFS if tf not in ("1w", "1M"))
        self.rebuild_agg(coin, frm=start, tfs=fast)
        # the week and the month are built every few minutes only, from the earliest minute added since they were last built
        # (2026-11-15: built from the newest one, a week's last minutes added just before Monday never reached that week)
        slow_at = self.__dict__.setdefault("_slow_at", {})
        slow_from = self.__dict__.setdefault("_slow_from", {})
        slow_from[coin] = min(slow_from.get(coin, start), start)
        if time.monotonic() - slow_at.get(coin, -1e18) >= slow_tfs_every:
            self.rebuild_agg(coin, frm=slow_from.pop(coin), tfs=("1w", "1M"))
            slow_at[coin] = time.monotonic()
        return len(new)

    # ---- checked against Kraken's own candles, and repaired
    def _meta(self, k, v=None):
        with self.lock:
            if v is None:
                r = self.db.execute("SELECT v FROM meta WHERE k=?", (k,)).fetchone()
                return json.loads(r[0]) if r else None
            self.db.execute(
                "INSERT OR REPLACE INTO meta VALUES (?,?)", (k, json.dumps(v))
            )
            self.db.commit()
            return v

    def repair_hour(
        self, coin, hour, want, fetch=None, pause=1.1, sleep=time.sleep, minutes=60
    ):
        """One hour's 1m candles (or `minutes` of them from `hour`: a 4-hour candle's) built again from every trade Kraken gives for it, asked from the start of each of its
        minutes: Kraken's trades endpoint can leave trades out of one page and give them from another starting point
        (2026-09-10 08:11 UTC, 23 BTC trades). The hour is rewritten only when the trades now add up to `want`, the volume of
        Kraken's own hourly candle: then it is the complete hour. Returns {hour, before, after, want, calls, fixed}."""
        fetch = fetch or fetch_trades
        end, have, calls = hour + minutes * MIN, {}, 0
        same = lambda a: abs(a - want) <= 1e-6 * max(1.0, abs(want))  # noqa: E731
        total = lambda: sum(x[2] for x in have.values())  # noqa: E731
        before = sum(r[5] for r in self.rows(coin, "1m", hour, end - MIN))
        if same(before):
            # the minutes are whole and only their higher candles differ: a stop came between the repair's minutes and
            # its higher candles (2026-12-09). They are built again from the minutes, with no call to Kraken
            self.rebuild_agg(coin, frm=hour)
            return {
                "hour": hour,
                "before": before,
                "after": before,
                "want": want,
                "calls": 0,
                "fixed": True,
                "replaced": None,
            }
        for k in range(minutes):
            if same(total()):
                break
            since, upto = (
                (hour + k * MIN) * 1_000_000 - 300_000_000,
                hour + (k + 1) * MIN,
            )
            while True:
                if calls:
                    sleep(pause)
                trades, last_ns = fetch(PAIRS[coin], since)
                calls += 1
                for tr in trades:
                    tid, ms = (tr[3] if len(tr) > 3 else None), int(tr[2] * 1000)
                    if tid is not None and hour <= ms < end:
                        have[tid] = (tr[2], tr[0], tr[1])
                # this minute is read once a page reaches past it (or Kraken has no more)
                if (
                    not trades
                    or int(trades[-1][2] * 1000) >= upto
                    or int(last_ns) <= since
                ):
                    break
                since = int(last_ns)
        after, fixed, replaced = total(), False, None
        if same(after) and not same(before):
            rows, cur = [], None
            for tid in sorted(have, key=lambda i: (have[i][0], i)):
                ts, price, vol = have[tid]
                t = int(ts * 1000) // MIN * MIN
                if cur and t != cur[0]:
                    rows.append(tuple(cur))
                    cur = None
                if cur is None:
                    cur = [t, price, price, price, price, vol, 1]
                else:
                    cur[2], cur[3], cur[4] = (
                        max(cur[2], price),
                        min(cur[3], price),
                        price,
                    )
                    cur[5] += vol
                    cur[6] += 1
            if cur:
                rows.append(tuple(cur))
            with self.lock:
                # the minutes as they were, kept with the record of the repair (meta): nothing is lost for good
                replaced = [
                    list(r)
                    for r in self.db.execute(
                        "SELECT t, o, h, l, c, v, n FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t",
                        (coin, hour, end),
                    )
                ]
                self.db.execute("BEGIN")
                try:
                    self.db.execute(
                        "DELETE FROM m1 WHERE pair=? AND t>=? AND t<?",
                        (coin, hour, end),
                    )
                    self.db.executemany(
                        "INSERT INTO m1 VALUES (?,?,?,?,?,?,?,?)",
                        ((coin, *r) for r in rows),
                    )
                    self.db.execute("COMMIT")
                except Exception:
                    self.db.execute("ROLLBACK")
                    raise
            self.rebuild_agg(coin, frm=hour)
            fixed = True
        return {
            "hour": hour,
            "before": before,
            "after": after,
            "want": want,
            "calls": calls,
            "fixed": fixed,
            "replaced": replaced,
        }

    def audit(
        self,
        coin,
        hours=72,
        fetch_ohlc=None,
        fetch_trades=None,
        now_ms=None,
        max_repairs=2,
        pause=1.1,
        sleep=time.sleep,
        log=None,
        interval=60,
    ):
        """Interval 240: the same with Kraken's 4-hour candles, which reach 120 days back where the hourly ones reach 30
        (`hours` then counts 4-hour candles). Interval 1440: its daily candles, which reach 720 days (2026-12-09: Kraken's
        archive file is short of trades on 2026-06-23, a day only the daily candles still reach).
        The last `hours` closed hours against Kraken's own hourly candles (one request). An hour whose volume differs is
        repaired from Kraken's trades (repair_hour), at most `max_repairs` a call; each hour is tried once and remembered,
        fixed or not (Kraken's candle can hold volume its trades never show). Returns what was tried."""
        log = log or (lambda m: None)
        if markets.is_futures_pair(PAIRS[coin]):
            return []  # its 1m candles are Kraken's own futures candles: there is no trades list to check them against
        now_ms = now_ms or int(time.time() * 1000)
        covered = self.covered_until(coin) or 0
        tf, span = {60: "1h", 240: "4h", 1440: "1d"}[interval], interval * MIN
        rows = (fetch_ohlc or globals()["fetch_ohlc"])(PAIRS[coin], interval)[
            :-1
        ]  # the last one is still open
        ours = (
            {
                r[0]: r
                for r in self.rows(
                    coin, tf, int(rows[0][0]) * 1000, int(rows[-1][0]) * 1000
                )
            }
            if rows
            else {}
        )
        out = []
        for r in rows[-hours:]:
            hour, want = int(r[0]) * 1000, float(r[6])
            if int(r[7]) <= 0 or hour + span > min(covered, now_ms - 10 * MIN):
                continue  # no trades, or not all of its minutes stored yet
            mine = ours.get(hour)
            if mine and abs(mine[5] - want) <= 1e-6 * max(1.0, abs(want)):
                continue
            key = f"audit{'' if interval == 60 else interval}:{coin}:{hour}"
            if self._meta(key) is not None:
                continue  # tried before
            if max_repairs is not None and len(out) >= max_repairs:
                break
            res = self.repair_hour(
                coin,
                hour,
                want,
                fetch=fetch_trades,
                pause=pause,
                sleep=sleep,
                minutes=interval,
            )
            self._meta(key, dict(res, at=now_ms))
            when = time.strftime(
                "%Y-%m-%d" if interval == 1440 else "%Y-%m-%d %H:%M",
                time.gmtime(hour / 1000),
            )
            what = (
                "the hour of"
                if interval == 60
                else "the day of"
                if interval == 1440
                else f"the {interval // 60} hours from"
            )
            if res["fixed"]:
                log(
                    f"{coin}: {what} {when} UTC repaired from Kraken's trades: volume {res['before']:.8g} is now "
                    f"{res['after']:.8g}, Kraken's own candle"
                )
            else:
                log(
                    f"{coin}: {what} {when} UTC differs from Kraken's own candle (volume {res['before']:.8g}, Kraken "
                    f"{want:.8g}) and Kraken's trades do not add up to it ({res['after']:.8g}): left as it is"
                )
            out.append(res)
        return out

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
            "pending": self.pending(coin).get(coin),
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


def fetch_trades(pair, since_ns, timeout=30, tries=8, sleep=None):
    """One page of Kraken's public trades: ([(price, volume, time s, trade id)], last ns). Waits and retries on the rate limit.
    A page starts with the last trade of the page before (the cursor is inclusive), so the caller skips ids it has seen.
    After `tries` failed reads the last failure stays the cause, so the keeper can tell a dead line from a silent Kraken."""
    sleep = sleep or time.sleep
    url = f"{API}/Trades?pair={pair}&since={int(since_ns)}&count=1000"
    last, limited = None, False
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(
                urllib.request.Request(url, headers=HEADERS), timeout=timeout
            ) as r:
                data = json.loads(r.read())
        except (urllib.error.URLError, OSError, TimeoutError, ValueError) as e:
            last, limited = e, False
            sleep(3 * (attempt + 1))
            continue
        if data.get("error"):
            if any(
                "Too many requests" in e or "Rate limit" in e for e in data["error"]
            ):
                limited = True
                sleep(5 * (attempt + 1))
                continue
            raise RuntimeError("Kraken: " + ", ".join(data["error"]))
        res = data["result"]
        key = next(k for k in res if k != "last")
        return [
            (float(x[0]), float(x[1]), float(x[2]), int(x[6]) if len(x) > 6 else None)
            for x in res[key]
        ], res["last"]
    if limited:  # Kraken's rate limit to the end: the keeper slows down (Keeper.failed), it is no dead line
        raise RateLimited(
            f"Kraken trades could not be read after {tries} tries: Too many requests"
        )
    raise RuntimeError(f"Kraken trades could not be read after {tries} tries") from last


def _public(name, timeout):
    """One answer of Kraken's public REST API (the same host as the candles and the trades), its result or an error."""
    with urllib.request.urlopen(
        urllib.request.Request(f"{API}/{name}", headers=HEADERS), timeout=timeout
    ) as r:
        data = json.loads(r.read())
    if data.get("error"):
        raise RuntimeError("Kraken: " + ", ".join(data["error"]))
    return data["result"]


def fetch_time(timeout=10):
    """Kraken's clock in ms (its public Time call), in whole seconds as Kraken gives them: never ahead of Kraken's."""
    return int(_public("Time", timeout)["unixtime"]) * 1000


def fetch_status(timeout=10):
    """Kraken's own word on its state (its public SystemStatus call): "online", "maintenance", "cancel_only" or
    "post_only". It tells a maintenance from an error."""
    return str(_public("SystemStatus", timeout)["status"])


class RateLimited(RuntimeError):
    """Kraken said "Too many requests" and kept saying it: the caller slows down (Keeper.failed)."""


def _limited(errors):
    return any("Too many requests" in e or "Rate limit" in e for e in errors)


def fetch_ohlc(pair, interval_min, since_s=0, timeout=20, sleep=time.sleep, tries=3):
    """Kraken's OHLC rows: [t s, o, h, l, c, vwap, volume, count]; the last row is the open candle. A rate limit is waited
    out (3 s, then 6 s) like the trades do; one that does not let up is a RateLimited."""
    if markets.is_futures_pair(pair):
        return fetch_futures(
            pair, interval_min, since_s, timeout=timeout, sleep=sleep, tries=tries
        )
    url = f"{API}/OHLC?pair={pair}&interval={interval_min}&since={int(since_s)}"
    for attempt in range(tries):
        with urllib.request.urlopen(
            urllib.request.Request(url, headers=HEADERS), timeout=timeout
        ) as r:
            data = json.loads(r.read())
        if not data.get("error"):
            res = data["result"]
            return res[next(k for k in res if k != "last")]
        if not _limited(data["error"]):
            raise RuntimeError("Kraken: " + ", ".join(data["error"]))
        if attempt < tries - 1:
            sleep(3 * 2**attempt)
    raise RateLimited("Kraken: " + ", ".join(data["error"]))


def fetch_futures(
    symbol, interval_min, since_s=0, to_s=None, timeout=20, sleep=time.sleep, tries=3
):
    """Kraken's futures trade candles in the shape of the OHLC rows: [t s, o, h, l, c, vwap, volume, count], at most
    FUTURES_PAGE from since_s (from the day Kraken listed the contract when since_s is before it). Kraken gives no vwap and no
    trade count: vwap is the close, count is 1 when the minute traded and 0 when it did not. The last row may be the open
    candle. A rate limit is waited out (3 s, then 6 s); one that does not let up is a RateLimited."""
    url = f"{FUTURES_API}/{symbol}/{FUTURES_RES[interval_min]}?from={int(since_s)}"
    if to_s:
        url += f"&to={int(to_s)}"
    last = None
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(
                urllib.request.Request(url, headers=HEADERS), timeout=timeout
            ) as r:
                data = json.loads(r.read())
            candles = data["candles"]
            return [
                [
                    int(c["time"]) // 1000,
                    c["open"],
                    c["high"],
                    c["low"],
                    c["close"],
                    c["close"],
                    c["volume"],
                    1 if float(c["volume"]) > 0 else 0,
                ]
                for c in candles
            ]
        except urllib.error.HTTPError as e:
            last = e
            if e.code != 429 and e.code < 500:
                raise RuntimeError(f"Kraken futures: HTTP {e.code} for {symbol}")
        except (
            urllib.error.URLError,
            OSError,
            TimeoutError,
            ValueError,
            KeyError,
        ) as e:
            last = e
        if attempt < tries - 1:
            sleep(3 * 2**attempt)
    if isinstance(last, urllib.error.HTTPError) and last.code == 429:
        raise RateLimited("Kraken futures: too many requests")
    raise RuntimeError(f"Kraken futures could not be read: {str(last)[:120]}") from last
