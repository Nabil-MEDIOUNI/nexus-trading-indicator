# The price (rules.md, section 5, item perp): the fetch of every Kraken perpetual 1m candle the research needs.
#
# What it does. For each of the 15 coins it fetches every whole UTC day from the later of 2022-04-25 and the perpetual's
# first full day to 2026-10-25 from the public futures charts API
#   https://futures.kraken.com/api/charts/v1/trade/<symbol>/1m?from=<s>&to=<s>
# one request a day (a second page only when the API says more_candles), at most one request a second, a 10 second pause
# and a retry on 429, three retries on any other error. The answer is read as untrusted data: it is parsed in memory and
# never kept, every candle must sit on a whole minute inside its day, every price must be a finite number above 0, the
# volume finite and not below 0, the high at least the low. A candle that fails is left out and counted. A day already
# stored is skipped, so a stopped run resumes where it stopped. The 360 sampled coin days of item s0.5 (the raw folder
# of 01_audit/futures.py) are read the same way and stored first, so they are not asked for again.
#
# The m1 rows follow the schema of the Kraken history (pair, t, o, h, l, c, v, n), pair being the coin (BTC, ETH, ...).
# Like the spot history, a row is a minute that traded: a minute the API fills itself (volume 0, open, high, low and close
# all at the previous close) is left out, the reader fills it the way it fills spot. The API gives no trade count, so n is
# 1 for a minute with volume and 0 for the rare kept minute without.
#
# How to run (detached through the queue, it takes hours):
#   powershell -NoProfile -File cockpit/research/autopsy/09_concepts/run_detached.ps1 -Name perp-fetch
#       -Cmd "python -I cockpit/research/autopsy/09_concepts/02_common/perp_fetch.py"
#   python -I cockpit/research/autopsy/09_concepts/02_common/perp_fetch.py --plan     the plan only, nothing fetched
#
# What it writes, under %LOCALAPPDATA%/nexus-trading-indicator/research/concepts/perp:
#   perp.sqlite      m1 (pair, t, o, h, l, c, v, n), day (pair, d, rows, candles, bad, source, at) one row per stored
#                    coin day, meta (k, v)
#   progress.json    after every coin day: coins done, days stored, days left, errors, the rate and the expected finish
# It never writes to the Kraken history and never to OneDrive.

import datetime as dt
import json
import math
import os
import sqlite3
import subprocess
import sys
import time
from zoneinfo import ZoneInfo

FROM = dt.date(2022, 4, 25)
TO = dt.date(2026, 10, 25)
SYMBOLS = {
    "BTC": "PF_XBTUSD",
    "ETH": "PF_ETHUSD",
    "SOL": "PF_SOLUSD",
    "XRP": "PF_XRPUSD",
    "DOGE": "PF_DOGEUSD",
    "LTC": "PF_LTCUSD",
    "ADA": "PF_ADAUSD",
    "ALGO": "PF_ALGOUSD",
    "BNB": "PF_BNBUSD",
    "DOT": "PF_DOTUSD",
    "JUP": "PF_JUPUSD",
    "ATOM": "PF_ATOMUSD",
    "CRV": "PF_CRVUSD",
    "LINK": "PF_LINKUSD",
    "JTO": "PF_JTOUSD",
}
# the first full day of each perpetual, the opening date of the instruments list plus one day (01_audit/futures.md)
FIRST_FULL = {
    "BTC": "2022-03-23",
    "ETH": "2022-03-23",
    "SOL": "2022-03-23",
    "XRP": "2022-03-23",
    "DOGE": "2022-06-21",
    "LTC": "2022-03-23",
    "ADA": "2022-03-23",
    "ALGO": "2022-07-07",
    "BNB": "2023-11-23",
    "DOT": "2022-03-23",
    "JUP": "2024-02-02",
    "ATOM": "2022-03-23",
    "CRV": "2022-06-28",
    "LINK": "2022-03-23",
    "JTO": "2023-12-22",
}
URL = "https://futures.kraken.com/api/charts/v1/trade/{symbol}/1m?from={a}&to={b}"
USER_AGENT = "nexus-trading-indicator/1.0 (perpetual 1m history)"
MIN_MS = 60_000
DAY_MS = 86_400_000
ERROR_RETRIES = 3
MAX_429 = 60
MAX_PAGES = 5
BERLIN = ZoneInfo("Europe/Berlin")
NEW_YORK = ZoneInfo("America/New_York")

BASE = os.path.join(
    os.environ.get("LOCALAPPDATA", ""),
    "nexus-trading-indicator",
    "research",
    "concepts",
)
OUT = os.path.join(BASE, "perp")
DB = os.path.join(OUT, "perp.sqlite")
PROGRESS = os.path.join(OUT, "progress.json")
RAW_OLD = os.path.join(BASE, "futures", "raw")


class Fail(Exception):
    """A day that could not be fetched or read, with the reason."""


def plan(coins=None):
    """Every (coin, UTC day) to store, coin by coin in the order of SYMBOLS, day by day."""
    out = []
    for coin in coins or list(SYMBOLS):
        d = max(FROM, dt.date.fromisoformat(FIRST_FULL[coin]))
        while d <= TO:
            out.append((coin, d.isoformat()))
            d += dt.timedelta(days=1)
    return out


def day_start_ms(day):
    d = dt.date.fromisoformat(day)
    return (
        int(dt.datetime(d.year, d.month, d.day, tzinfo=dt.timezone.utc).timestamp())
        * 1000
    )


def _num(x):
    """A finite float from an API value, or None. Booleans and anything that is not a number or a numeric string fail."""
    if isinstance(x, bool) or not isinstance(x, (int, float, str)):
        return None
    if isinstance(x, str) and len(x) > 40:
        return None
    try:
        f = float(x)
    except ValueError:
        return None
    return f if math.isfinite(f) else None


def parse(body, day):
    """Read one API answer for one UTC day. Returns (candles, bad, more, last_t): candles a dict t -> (o, h, l, c, v) of
    the candles that pass every check, bad the number left out, more the API's more_candles flag, last_t the last time
    seen. Raises Fail when the answer is not the expected JSON object."""
    try:
        data = json.loads(body)
    except (ValueError, UnicodeDecodeError) as e:
        raise Fail("not JSON: %s" % str(e)[:120])
    if not isinstance(data, dict) or not isinstance(data.get("candles"), list):
        raise Fail("no candles list in the answer")
    t0 = day_start_ms(day)
    candles = {}
    bad = 0
    last_t = None
    for row in data["candles"]:
        if not isinstance(row, dict):
            bad += 1
            continue
        t = row.get("time")
        if isinstance(t, bool) or not isinstance(t, int):
            bad += 1
            continue
        if not (t0 <= t < t0 + DAY_MS) or t % MIN_MS:
            bad += 1
            continue
        last_t = t if last_t is None else max(last_t, t)
        vals = [_num(row.get(k)) for k in ("open", "high", "low", "close", "volume")]
        if any(v is None for v in vals):
            bad += 1
            continue
        o, h, lo, c, v = vals
        if min(o, h, lo, c) <= 0 or v < 0 or h < lo:
            bad += 1
            continue
        if t in candles:
            bad += 1
            continue
        candles[t] = (o, h, lo, c, v)
    return candles, bad, bool(data.get("more_candles")), last_t


def rows_of(coin, candles):
    """The m1 rows of a day: every minute that traded, and a minute without volume only when it is not flat."""
    rows = []
    for t in sorted(candles):
        o, h, lo, c, v = candles[t]
        if v == 0 and o == h == lo == c:
            continue
        rows.append((coin, t, o, h, lo, c, v, 1 if v > 0 else 0))
    return rows


def curl_get(url):
    """One GET through curl.exe (Python's own SSL cannot verify the proxy certificate chain on this machine, curl uses the
    Windows store). Returns (status, body or None, error text). The body is kept in memory only."""
    try:
        r = subprocess.run(
            [
                "curl",
                "-s",
                "-m",
                "60",
                "-A",
                USER_AGENT,
                "-H",
                "Accept: application/json",
                "-w",
                "\n%{http_code}",
                url,
            ],
            capture_output=True,
            timeout=90,
        )
    except (subprocess.TimeoutExpired, OSError) as e:
        return "none", None, "%s: %s" % (type(e).__name__, e)
    out = r.stdout or b""
    cut = out.rfind(b"\n")
    code = out[cut + 1 :].decode("ascii", "replace").strip() if cut >= 0 else ""
    body = out[:cut] if cut >= 0 else b""
    err = (r.stderr or b"").decode("utf-8", "replace").strip()[:200]
    if r.returncode:
        err = ("curl exit %d %s" % (r.returncode, err)).strip()
    return code or "none", body, err


class Fetcher:
    """The gentle client: one request a second at most, 10 seconds after a 429, three retries on any other error."""

    def __init__(self, get=curl_get, sleep=time.sleep, clock=time.monotonic):
        self.get, self.sleep, self.clock = get, sleep, clock
        self.last = -1e9
        self.requests = 0
        self.rate_limited = 0

    def request(self, url, day):
        errors = 0
        limited = 0
        while True:
            wait = 1.0 - (self.clock() - self.last)
            if wait > 0:
                self.sleep(wait)
            self.last = self.clock()
            self.requests += 1
            code, body, err = self.get(url)
            if code == "429":
                self.rate_limited += 1
                limited += 1
                if limited > MAX_429:
                    raise Fail("HTTP 429 %d times in a row" % limited)
                self.sleep(10)
                continue
            reason = None
            if code != "200":
                reason = "HTTP %s %s" % (code, err)
            else:
                try:
                    return parse(body or b"", day)
                except Fail as e:
                    reason = str(e)
            errors += 1
            if errors > ERROR_RETRIES:
                raise Fail("%s, after %d retries" % (reason, ERROR_RETRIES))
            self.sleep(5)

    def day(self, coin, day):
        """Every candle of one coin day, following more_candles. Returns (candles, bad)."""
        t0 = day_start_ms(day)
        a = t0 // 1000
        end = (t0 + DAY_MS - MIN_MS) // 1000
        candles, bad = {}, 0
        for _page in range(MAX_PAGES):
            url = URL.format(symbol=SYMBOLS[coin], a=a, b=end)
            got, b, more, last_t = self.request(url, day)
            bad += b
            for t, v in got.items():
                if t in candles:
                    bad += 1
                else:
                    candles[t] = v
            if not more or last_t is None or last_t // 1000 + 60 > end:
                return candles, bad
            a = last_t // 1000 + 60
        raise Fail("more_candles after %d pages" % MAX_PAGES)


def open_db(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    db = sqlite3.connect(path)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute(
        "CREATE TABLE IF NOT EXISTS m1 (pair TEXT NOT NULL, t INTEGER NOT NULL, o REAL NOT NULL, h REAL NOT NULL,"
        " l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (pair, t)) WITHOUT ROWID"
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS day (pair TEXT NOT NULL, d TEXT NOT NULL, rows INTEGER NOT NULL,"
        " candles INTEGER NOT NULL, bad INTEGER NOT NULL, source TEXT NOT NULL, at TEXT NOT NULL,"
        " PRIMARY KEY (pair, d)) WITHOUT ROWID"
    )
    db.execute("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)")
    meta = {
        "source": URL,
        "symbols": json.dumps(SYMBOLS),
        "first_full_day": json.dumps(FIRST_FULL),
        "span": "%s to %s, whole UTC days" % (FROM, TO),
        "rows": "a minute that traded, a minute the API filled flat with volume 0 is left out",
        "n": "1 for a minute with volume, 0 otherwise, the API gives no trade count",
    }
    db.executemany("INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)", meta.items())
    db.commit()
    return db


def store(db, coin, day, candles, bad, source):
    rows = rows_of(coin, candles)
    t0 = day_start_ms(day)
    with db:
        db.execute(
            "DELETE FROM m1 WHERE pair = ? AND t >= ? AND t < ?",
            (coin, t0, t0 + DAY_MS),
        )
        db.executemany(
            "INSERT INTO m1 (pair, t, o, h, l, c, v, n) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            rows,
        )
        db.execute(
            "INSERT OR REPLACE INTO day (pair, d, rows, candles, bad, source, at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                coin,
                day,
                len(rows),
                len(candles),
                bad,
                source,
                dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            ),
        )
    return len(rows)


def _clock(ts):
    u = dt.datetime.fromtimestamp(ts, dt.timezone.utc)
    return {
        "berlin": u.astimezone(BERLIN).strftime("%Y-%m-%d %H:%M"),
        "new_york": u.astimezone(NEW_YORK).strftime("%Y-%m-%d %H:%M"),
    }


def write_json(path, obj, tries=40, wait=0.05):
    """Writes through a .tmp file. On Windows the rename is refused while a reader has the file open (2026-11-01 21:31 a
    check read progress.json and the fetch stopped), so a refused rename waits and tries again for about two seconds, as
    lab_store.replace_file does."""
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=1)
    for k in range(tries):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if k == tries - 1:
                raise
            time.sleep(wait)


def run(days, db_path, progress_path, fetcher, raw_dir=None, now=time.time):
    """Store every planned coin day not stored yet: first from the raw folder of item s0.5, then from the API. Writes the
    progress after every coin day. Returns the progress."""
    db = open_db(db_path)
    have = {(p, d) for p, d in db.execute("SELECT pair, d FROM day")}
    started = now()
    prog = {
        "started": _clock(started),
        "span": [FROM.isoformat(), TO.isoformat()],
        "days_planned": len(days),
        "errors": {},
        "imported_this_run": 0,
        "fetched_this_run": 0,
        "bad_candles_this_run": 0,
        "empty_days": [],
    }
    by_coin = {}
    for coin, day in days:
        by_coin.setdefault(coin, []).append(day)

    def write(current):
        stored = len(have)
        left = len(days) - len([1 for k in days if k in have])
        prog["days_stored"] = stored
        prog["days_left"] = left
        prog["coins_done"] = [
            c for c, ds in by_coin.items() if all((c, d) in have for d in ds)
        ]
        prog["coins_total"] = len(by_coin)
        prog["error_count"] = len(prog["errors"])
        prog["requests"] = fetcher.requests
        prog["rate_limited"] = fetcher.rate_limited
        prog["current"] = current
        spent = now() - started
        prog["seconds"] = round(spent)
        n = prog["fetched_this_run"]
        if n:
            per = spent / n
            prog["seconds_per_day"] = round(per, 2)
            prog["expected_finish"] = _clock(now() + per * left)
        prog["updated"] = _clock(now())
        write_json(progress_path, prog)

    if raw_dir and os.path.isdir(raw_dir):
        for coin, day in days:
            if (coin, day) in have:
                continue
            path = os.path.join(raw_dir, "%s-%s.json" % (coin, day))
            if not os.path.isfile(path) or os.path.getsize(path) > 5_000_000:
                continue
            try:
                with open(path, "rb") as f:
                    candles, bad, more, _ = parse(f.read(), day)
            except (OSError, Fail):
                continue
            if more or not candles:
                continue
            store(db, coin, day, candles, bad, "s0.5 raw")
            have.add((coin, day))
            prog["imported_this_run"] += 1
            prog["bad_candles_this_run"] += bad
        write("the raw days of s0.5 read")

    for coin, day in days:
        if (coin, day) in have:
            continue
        key = "%s %s" % (coin, day)
        try:
            candles, bad = fetcher.day(coin, day)
        except Fail as e:
            prog["errors"][key] = str(e)
            write(key)
            continue
        store(db, coin, day, candles, bad, "api")
        have.add((coin, day))
        prog["errors"].pop(key, None)
        prog["fetched_this_run"] += 1
        prog["bad_candles_this_run"] += bad
        if not candles:
            prog["empty_days"].append(key)
        write(key)
    prog["finished"] = _clock(now())
    write(None)
    db.close()
    return prog


def main():
    days = plan()
    print(
        "plan: %d coin days of %d coins, %s to %s"
        % (len(days), len(SYMBOLS), FROM, TO),
        flush=True,
    )
    if "--plan" in sys.argv:
        return 0
    os.makedirs(OUT, exist_ok=True)
    prog = run(days, DB, PROGRESS, Fetcher(), raw_dir=RAW_OLD)
    print(
        "stored %d of %d, %d fetched, %d imported, %d errors"
        % (
            prog["days_stored"],
            prog["days_planned"],
            prog["fetched_this_run"],
            prog["imported_this_run"],
            prog["error_count"],
        ),
        flush=True,
    )
    return 1 if prog["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
