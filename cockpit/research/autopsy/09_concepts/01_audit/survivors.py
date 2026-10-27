"""The survivorship control (item s0.6 of 00_program.md): coins traded on Kraken in 2019 that faded or were delisted since.

What it does
  1. Opens Kraken's published OHLCVT archive remotely through the archive reader of cockpit/server/kraken_history.py
     (RemoteParts joins the split ZIP as one seekable file, read with HTTP range requests). Only the reader classes are
     built. The trader's history database is never opened: importing kraken_history has no side effect beyond installing
     the company proxy's TLS context for urllib (server/tls.py).
  2. Streams the 1m file <PAIR>USD_1.csv of every candidate from its start to 2020-06-30 23:59 UTC. The candles of the exam
     window (2019-01-01 to 2020-06-30 UTC) go into the staging database survivors-candidates.sqlite, and the 2019 dollar
     volume (sum of volume times close) is measured on the way.
  3. Asks Kraken's public API for each candidate's status and for its daily candles, and measures the dollar volume of the
     last 90 closed days. A pair the API no longer knows is delisted.
  4. Applies the choice rule, written here before the run: a candidate is eligible when it is delisted or when its recent
     daily dollar volume is under half of its 2019 daily dollar volume. Of the eligible, the three with the highest 2019
     dollar volume are chosen, delisted ones ranked first. The chosen coins' candles are copied into survivors.sqlite with
     the same m1 schema as the trader's history (pair, t, o, h, l, c, v, n, t in ms UTC, pair the coin's short name).
  5. Measures the candle quality of the chosen coins per month: candles, missing minutes, outages (a run of at least 10
     missing minutes, the definition of rules.md section 5), the longest outage, the share of minutes in outages.

How to run (detached through the queue, about ten minutes of network reads)
  powershell -NoProfile -File cockpit/research/autopsy/09_concepts/run_detached.ps1 -Name survivors-fetch
    -Cmd "python -I cockpit/research/autopsy/09_concepts/01_audit/survivors.py"
  Options: --out <folder> (default %LOCALAPPDATA%/nexus-cockpit/research/concepts/survivors), --skip-fetch to reuse the
  staging database and only choose and measure again.

What it writes (under the out folder, never in OneDrive)
  survivors-candidates.sqlite   every candidate's exam window candles (table m1) and the table cand (the measurements)
  survivors.sqlite              the chosen coins' candles, table m1, same schema as kraken-history.sqlite
  survivors-summary.json        the candidates, the choice, the candles per coin and month, the outages
"""

import argparse
import calendar
import csv
import datetime as dt
import io
import json
import os
import sqlite3
import sys
import time
import urllib.error
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.abspath(os.path.join(HERE, "..", "..", "..", "..", "server"))
sys.path.insert(0, SERVER)
import kraken_history as kh  # noqa: E402  (the archive reader, no database is opened by the import)

CANDIDATES = [
    "EOS",
    "XLM",
    "XMR",
    "DASH",
    "ZEC",
    "ETC",
    "BCH",
    "GNO",
    "REP",
    "QTUM",
    "MLN",
]
MIN = 60000
EXAM_START = calendar.timegm((2019, 1, 1, 0, 0, 0)) * 1000
EXAM_END = calendar.timegm((2020, 7, 1, 0, 0, 0)) * 1000  # exclusive
Y2019_END = calendar.timegm((2020, 1, 1, 0, 0, 0)) * 1000
RECENT_DAYS = 90
FADE_RATIO = 0.5
PICK = 3
OUTAGE_RUN = 10


def log(*a):
    print(dt.datetime.now(dt.UTC).strftime("%H:%M:%S"), *a, flush=True)


def default_out():
    base = os.environ.get("CONCEPTS_OUT") or os.path.join(
        os.environ["LOCALAPPDATA"], "nexus-cockpit", "research", "concepts"
    )
    return os.path.join(base, "survivors")


def open_db(path):
    db = sqlite3.connect(path, isolation_level=None)
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA synchronous=NORMAL")
    db.execute(
        "CREATE TABLE IF NOT EXISTS m1 (pair TEXT NOT NULL, t INTEGER NOT NULL, o REAL NOT NULL, h REAL NOT NULL,"
        " l REAL NOT NULL, c REAL NOT NULL, v REAL NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (pair, t)) WITHOUT ROWID"
    )
    return db


# ---------------------------------------------------------------- the archive
def members(zf):
    """{coin: ZipInfo} of the candidates' USD 1m files, the same naming archive_members uses for the watchlist coins."""
    want = {f"{c}USD_1.csv": c for c in CANDIDATES}
    out = {}
    for info in zf.infolist():
        base = info.filename.replace("\\", "/").split("/")[-1]
        if base in want:
            out[want[base]] = info
    return out


def stream_member(coin, zf, info, db, batch=100000):
    """Read one coin's 1m CSV from its start to the exam's end. Returns the measurements of the stream."""
    first_t, last_t, n_all, n_exam, usd2019, buf = None, None, 0, 0, 0.0, []
    with zf.open(info) as raw:
        for rec in csv.reader(io.TextIOWrapper(raw, encoding="utf-8")):
            if not rec or not rec[0].strip().isdigit():
                continue
            t = int(rec[0]) * 1000
            if t >= EXAM_END:
                break
            n_all += 1
            first_t = t if first_t is None else first_t
            last_t = t
            if t < EXAM_START:
                continue
            row = (
                t,
                float(rec[1]),
                float(rec[2]),
                float(rec[3]),
                float(rec[4]),
                float(rec[5]),
                int(float(rec[6])),
            )
            if min(row[1:5]) <= 0:
                continue
            if t < Y2019_END:
                usd2019 += row[5] * row[4]
            buf.append(row)
            if len(buf) >= batch:
                db.executemany(
                    "INSERT OR IGNORE INTO m1 VALUES (?,?,?,?,?,?,?,?)",
                    ((coin, *r) for r in buf),
                )
                n_exam += len(buf)
                buf = []
    if buf:
        db.executemany(
            "INSERT OR IGNORE INTO m1 VALUES (?,?,?,?,?,?,?,?)",
            ((coin, *r) for r in buf),
        )
        n_exam += len(buf)
    return {
        "first_t": first_t,
        "last_t_read": last_t,
        "rows_read": n_all,
        "rows_exam": n_exam,
        "usd_2019": usd2019,
    }


# ---------------------------------------------------------------- the API
def api(path, timeout=30):
    req = urllib.request.Request(kh.API + path, headers=kh.HEADERS)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.load(r)
        except (urllib.error.URLError, OSError, TimeoutError):
            if attempt == 3:
                raise
            time.sleep(3 * (attempt + 1))


def api_status(pairs):
    """{pair altname: status} for the USD pairs the API still lists."""
    data = api("/AssetPairs")["result"]
    return {v.get("altname"): v.get("status") for v in data.values()}


def recent_usd(pair, now_ms):
    """The dollar volume per day of the last RECENT_DAYS closed days, or None when the API does not know the pair."""
    data = api(f"/OHLC?pair={pair}&interval=1440")
    if data.get("error"):
        return None, data["error"]
    rows = next(v for k, v in data["result"].items() if k != "last")
    today = (now_ms // MIN // 1440) * 1440 * MIN
    closed = [r for r in rows if int(r[0]) * 1000 < today]
    last = closed[-RECENT_DAYS:]
    usd = sum(float(r[6]) * float(r[4]) for r in last)
    return (usd / len(last) if last else 0.0), None


# ---------------------------------------------------------------- the quality
def months_between(a_ms, b_ms):
    out = []
    y, m = (
        dt.datetime.fromtimestamp(a_ms // 1000, dt.UTC).year,
        dt.datetime.fromtimestamp(a_ms // 1000, dt.UTC).month,
    )
    while True:
        start = calendar.timegm((y, m, 1, 0, 0, 0)) * 1000
        if start >= b_ms:
            break
        y2, m2 = (y + 1, 1) if m == 12 else (y, m + 1)
        end = calendar.timegm((y2, m2, 1, 0, 0, 0)) * 1000
        out.append((f"{y}-{m:02d}", max(start, a_ms), min(end, b_ms)))
        y, m = y2, m2
    return out


def quality(db, coin):
    """Per month: minutes expected from the coin's first exam candle, candles, missing, outages of at least OUTAGE_RUN."""
    ts = [
        r[0]
        for r in db.execute(
            "SELECT t FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t",
            (coin, EXAM_START, EXAM_END),
        )
    ]
    if not ts:
        return {"first": None, "months": [], "outages": []}
    start = ts[0]
    # the runs of missing minutes
    runs = []
    prev = start
    for t in ts[1:]:
        gap = (t - prev) // MIN - 1
        if gap >= OUTAGE_RUN:
            runs.append((prev + MIN, gap))
        prev = t
    tail = (EXAM_END - prev) // MIN - 1
    if tail >= OUTAGE_RUN:
        runs.append((prev + MIN, tail))
    months = []
    for name, a, b in months_between(start, EXAM_END):
        expected = (b - a) // MIN
        candles = db.execute(
            "SELECT COUNT(*) FROM m1 WHERE pair=? AND t>=? AND t<?", (coin, a, b)
        ).fetchone()[0]
        out_min = 0
        out_n = 0
        for r0, n in runs:
            r1 = r0 + n * MIN
            lo, hi = max(r0, a), min(r1, b)
            if lo < hi:
                out_min += (hi - lo) // MIN
                out_n += 1
        months.append(
            {
                "month": name,
                "expected": expected,
                "candles": candles,
                "missing": expected - candles,
                "outage_minutes": out_min,
                "outages": out_n,
                "outage_share_pct": round(100 * out_min / expected, 3),
            }
        )
    years = {}
    for mo in months:
        y = mo["month"][:4]
        d = years.setdefault(
            y,
            {
                "expected": 0,
                "candles": 0,
                "missing": 0,
                "outage_minutes": 0,
                "outages": 0,
            },
        )
        for k in d:
            d[k] += mo[k]
    for d in years.values():
        d["outage_share_pct"] = round(100 * d["outage_minutes"] / d["expected"], 3)
        d["missing_share_pct"] = round(100 * d["missing"] / d["expected"], 3)
    longest = max(runs, key=lambda r: r[1]) if runs else None
    return {
        "first": iso(start),
        "months": months,
        "years": years,
        "outage_count": len(runs),
        "outage_minutes": sum(n for _, n in runs),
        "longest_outage": {"start": iso(longest[0]), "minutes": longest[1]}
        if longest
        else None,
        "outages_over_60": [
            {"start": iso(r0), "minutes": n} for r0, n in runs if n >= 60
        ],
    }


def iso(ms):
    return dt.datetime.fromtimestamp(ms // 1000, dt.UTC).strftime("%Y-%m-%d %H:%M")


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=default_out())
    ap.add_argument("--skip-fetch", action="store_true")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    staging = os.path.join(a.out, "survivors-candidates.sqlite")
    final = os.path.join(a.out, "survivors.sqlite")
    t0 = time.time()
    now_ms = int(time.time() * 1000)

    db = open_db(staging)
    db.execute(
        "CREATE TABLE IF NOT EXISTS cand (coin TEXT PRIMARY KEY, json TEXT NOT NULL)"
    )
    cands = {r[0]: json.loads(r[1]) for r in db.execute("SELECT coin, json FROM cand")}

    if not a.skip_fetch:
        parts = kh.RemoteParts()
        log("archive", kh.ARCHIVE_FULL, "parts", parts.sizes, "bytes", parts.length)
        zf = zipfile.ZipFile(io.BufferedReader(parts, 16 * 1024 * 1024))
        mem = members(zf)
        log("members found", sorted(mem))
        for coin in CANDIDATES:
            if coin not in mem:
                cands[coin] = {"archive": "no USD 1m file in the archive"}
                continue
            if coin in cands and cands[coin].get("rows_exam") is not None:
                log(coin, "already staged, skipped")
                continue
            info = mem[coin]
            db.execute("DELETE FROM m1 WHERE pair=?", (coin,))
            db.execute("BEGIN")
            m = stream_member(coin, zf, info, db)
            db.execute("COMMIT")
            m["member"] = info.filename
            m["member_bytes"] = info.file_size
            m["first"] = iso(m["first_t"]) if m["first_t"] else None
            m["days_2019"] = (
                365
                if (m["first_t"] or 0) <= EXAM_START
                else max(1, (Y2019_END - m["first_t"]) // (1440 * MIN))
            )
            m["usd_2019_per_day"] = m["usd_2019"] / m["days_2019"]
            cands[coin] = m
            db.execute(
                "INSERT OR REPLACE INTO cand VALUES (?,?)", (coin, json.dumps(m))
            )
            log(
                coin,
                "rows read",
                m["rows_read"],
                "exam rows",
                m["rows_exam"],
                "first",
                m["first"],
                "usd 2019 per day",
                round(m["usd_2019_per_day"]),
                "fetched MB",
                parts.fetched // 1048576,
                "t",
                round(time.time() - t0),
            )

    # the API: status and recent volume
    status = api_status(CANDIDATES)
    for coin, m in cands.items():
        pair = f"{coin}USD"
        st = status.get(pair)
        m["api_status"] = st or "not listed"
        if st is None:
            m["usd_recent_per_day"] = 0.0
            m["delisted"] = True
        else:
            usd, err = recent_usd(pair, now_ms)
            m["usd_recent_per_day"] = usd or 0.0
            m["delisted"] = usd is None
            if err:
                m["api_error"] = err
            time.sleep(1.2)
        base = m.get("usd_2019_per_day") or 0.0
        m["fade_ratio"] = (m["usd_recent_per_day"] / base) if base else None
        m["eligible"] = bool(m.get("rows_exam")) and (
            m["delisted"]
            or (m["fade_ratio"] is not None and m["fade_ratio"] < FADE_RATIO)
        )
        db.execute("INSERT OR REPLACE INTO cand VALUES (?,?)", (coin, json.dumps(m)))
    btc_recent, _ = recent_usd("XBTUSD", now_ms)

    # the choice
    eligible = [c for c in cands if cands[c]["eligible"]]
    eligible.sort(key=lambda c: (not cands[c]["delisted"], -cands[c]["usd_2019"]))
    chosen = eligible[:PICK]
    log("eligible", eligible, "chosen", chosen)

    # the final database
    if os.path.exists(final):
        os.replace(final, final + ".bak")
    fdb = open_db(final)
    fdb.execute("BEGIN")
    for coin in chosen:
        rows = db.execute(
            "SELECT t,o,h,l,c,v,n FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t",
            (coin, EXAM_START, EXAM_END),
        )
        fdb.executemany(
            "INSERT OR IGNORE INTO m1 VALUES (?,?,?,?,?,?,?,?)",
            ((coin, *r) for r in rows),
        )
    fdb.execute("COMMIT")
    counts = {
        r[0]: r[1] for r in fdb.execute("SELECT pair, COUNT(*) FROM m1 GROUP BY pair")
    }
    qual = {coin: quality(fdb, coin) for coin in chosen}
    fdb.close()

    summary = {
        "date": dt.datetime.now(dt.UTC).strftime("%Y-%m-%d %H:%M UTC"),
        "archive": kh.ARCHIVE_FULL,
        "exam_window": {"start": iso(EXAM_START), "end_exclusive": iso(EXAM_END)},
        "rule": {
            "eligible": f"delisted on the API, or recent daily dollar volume under {FADE_RATIO} of the 2019 daily dollar volume",
            "pick": f"the {PICK} eligible with the highest 2019 dollar volume, delisted ranked first",
            "recent_days": RECENT_DAYS,
            "outage_run_minutes": OUTAGE_RUN,
        },
        "btc_usd_recent_per_day": btc_recent,
        "candidates": cands,
        "chosen": chosen,
        "candles": counts,
        "total_candles": sum(counts.values()),
        "quality": qual,
        "files": {"staging": staging, "final": final},
        "seconds": round(time.time() - t0),
    }
    with open(
        os.path.join(a.out, "survivors-summary.json"), "w", encoding="utf-8"
    ) as f:
        json.dump(summary, f, indent=1)
    log(
        "done",
        "coins",
        len(chosen),
        "candles",
        summary["total_candles"],
        "seconds",
        summary["seconds"],
    )


if __name__ == "__main__":
    main()
