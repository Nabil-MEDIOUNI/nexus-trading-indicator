# Candle quality per coin and calendar year (UTC), item s0.4 of the killzone research (09_concepts/00_program.md, stage 0).
# Second count (s0.4b, 2026-10-26): the outage rule as rules.md section 5 reads it since 2026-10-26 19:20 Berlin (14:20 New York).
#
# What it does: reads the Kraken 1m history READ ONLY (table m1) and, for every coin and every calendar year 2019 to 2026,
# counts the minutes the year has, the minutes the coin traded (present in m1), the first and last minute of the coin in the
# year (its span), the minutes with n = 0 or v = 0, and the span table's sources covering the year. Then two readings of the
# missing minutes:
#   1. The exchange's outages (the rule): a run of at least 10 consecutive minutes with no BTC candle (5 and 20 beside it).
#      The exchange was down, so every coin shares it. For a coin year the outage minutes are the minutes of those BTC runs
#      that fall inside the coin's span. A coin year with more than 1 percent of its span minutes in outages leaves the set
#      (0.5, 1 and 2 percent reported, the share of the calendar year beside it).
#   2. The quiet runs (the first count, kept for the record): runs of at least 10 consecutive minutes missing on the coin
#      itself. Under the rule these are a quiet market while BTC traded, not an outage.
# A coin year with under 50 percent of its span minutes traded is thin and reported apart (40, 50 and 60 reported, the share
# of the calendar year beside it). Thin does not take a coin year out of the set, it marks it.
# It also checks the 5m aggregate (table agg) against the 1m candles on 3 random days per coin and year 2019 to 2022, seed
# 20261026: where all 5 minutes of a 5m candle exist, its high must equal the max 1m high and its low the min 1m low.
#
# How to run (about 3 minutes, detached through the queue):
#   python -I cockpit/research/autopsy/09_concepts/01_audit/candles.py
# Options: NEXUS_HISTORY (the sqlite path), CANDLES_JSON (the json output), CANDLES_MD (the markdown report).
#
# What it writes:
#   %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/candles.json   every number per coin and year, every outage
#   cockpit/research/autopsy/09_concepts/01_audit/candles.md             the report

import datetime as dt
import json
import os
import random
import sqlite3
import time

import numpy as np

COINS = [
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
]
REFERENCE = "BTC"
YEARS = list(range(2019, 2027))
AGG_YEARS = [2019, 2020, 2021, 2022]
RUNS = [5, 10, 20]
RULE_RUN = 10
SHARES = [0.5, 1.0, 2.0]
RULE_SHARE = 1.0
THINS = [40, 50, 60]
RULE_THIN = 50
SEED = 20261026
MINUTE = 60_000

SETS = {
    "exam": ("2019-01-01", "2020-06-30"),
    "validation": ("2020-07-01", "2022-04-24"),
    "learning": ("2022-04-25", "2026-04-25"),
}

HERE = os.path.dirname(os.path.abspath(__file__))
LOCAL = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
HISTORY = os.environ.get("NEXUS_HISTORY") or os.path.join(
    LOCAL, "nexus-cockpit", "kraken-history.sqlite"
)
OUT_JSON = os.environ.get("CANDLES_JSON") or os.path.join(
    LOCAL, "nexus-cockpit", "research", "concepts", "audit", "candles.json"
)
OUT_MD = os.environ.get("CANDLES_MD") or os.path.join(HERE, "candles.md")


def ms(day, end=False):
    d = dt.datetime.strptime(day, "%Y-%m-%d").replace(tzinfo=dt.timezone.utc)
    if end:
        d = d + dt.timedelta(days=1)
    return int(d.timestamp() * 1000)


def iso(t):
    return dt.datetime.fromtimestamp(t / 1000, dt.timezone.utc).strftime(
        "%Y-%m-%d %H:%M"
    )


def year_bounds(y):
    return ms(f"{y}-01-01"), ms(f"{y + 1}-01-01")


def connect():
    return sqlite3.connect("file:" + HISTORY + "?mode=ro", uri=True)


def file_fingerprint(path):
    st = os.stat(path)
    return f"size {st.st_size} mtime {dt.datetime.fromtimestamp(st.st_mtime, dt.timezone.utc).strftime('%Y-%m-%d %H:%M')} UTC"


def git_commit():
    try:
        root = os.path.abspath(os.path.join(HERE, "..", "..", "..", "..", ".."))
        head = (
            open(os.path.join(root, ".git"), "r", encoding="utf-8").read().strip()
            if os.path.isfile(os.path.join(root, ".git"))
            else None
        )
        gitdir = (
            head.split(": ", 1)[1]
            if head and head.startswith("gitdir:")
            else os.path.join(root, ".git")
        )
        if not os.path.isabs(gitdir):
            gitdir = os.path.join(root, gitdir)
        ref = open(os.path.join(gitdir, "HEAD"), "r", encoding="utf-8").read().strip()
        if ref.startswith("ref:"):
            p = os.path.join(gitdir, ref.split(" ", 1)[1])
            if os.path.isfile(p):
                return open(p, "r", encoding="utf-8").read().strip()[:12]
            return "unknown"
        return ref[:12]
    except Exception:
        return "unknown"


def minutes_of(con, pair, t0, t1):
    rows = con.execute(
        "SELECT t FROM m1 WHERE pair = ? AND t >= ? AND t < ? ORDER BY t",
        (pair, t0, t1),
    ).fetchall()
    return np.fromiter((r[0] for r in rows), dtype=np.int64, count=len(rows))


def missing_runs(t):
    """Every run of missing minutes between consecutive present minutes: (start ms, minutes)."""
    if t.size < 2:
        return []
    gaps = np.diff(t) // MINUTE - 1
    idx = np.nonzero(gaps > 0)[0]
    return [(int(t[i]) + MINUTE, int(gaps[i])) for i in idx]


def clip(runs, lo_ms, hi_ms):
    """The part of each run (start_ms, minutes) inside [lo_ms, hi_ms), hi_ms exclusive. A run is one outage even when cut."""
    out = []
    for s, m in runs:
        e = s + m * MINUTE
        lo, hi = max(s, lo_ms), min(e, hi_ms)
        if hi > lo:
            out.append((lo, (hi - lo) // MINUTE))
    return out


def exchange_runs(con):
    """Every run of missing BTC minutes over the whole range 2019 to 2026, found once so a run across a year boundary stays one run."""
    t0, _ = year_bounds(YEARS[0])
    _, t1 = year_bounds(YEARS[-1])
    t = minutes_of(con, REFERENCE, t0, t1)
    return missing_runs(t), t


def exchange_outages(y, all_runs, all_t):
    """The exchange's outages of the year: the BTC runs of at least k minutes (k in RUNS) clipped to the calendar year."""
    t0, t1 = year_bounds(y)
    present = int(np.count_nonzero((all_t >= t0) & (all_t < t1)))
    out = {"year": y, "btc_present": present, "runs": {}}
    for k in RUNS:
        sel = clip([r for r in all_runs if r[1] >= k], t0, t1)
        out["runs"][str(k)] = {
            "outages": len(sel),
            "minutes": sum(m for _, m in sel),
            "list": [{"start": iso(s), "minutes": m, "start_ms": s} for s, m in sel],
        }
    return out


def clip_runs(runs, first, last):
    """The minutes of each run that fall inside [first, last] (both present minutes of the coin)."""
    return [
        {"start": iso(s), "minutes": m}
        for s, m in clip(
            [(r["start_ms"], r["minutes"]) for r in runs], first, last + MINUTE
        )
    ]


def coin_year(con, pair, y, outages):
    t0, t1 = year_bounds(y)
    t = minutes_of(con, pair, t0, t1)
    year_minutes = (t1 - t0) // MINUTE
    out = {
        "coin": pair,
        "year": y,
        "year_minutes": year_minutes,
        "present": int(t.size),
    }
    if not t.size:
        out.update({"has_data": False})
        return out
    first, last = int(t[0]), int(t[-1])
    span_minutes = (last - first) // MINUTE + 1
    runs = missing_runs(t)
    missing = sum(r[1] for r in runs)
    quiet = {}
    for k in RUNS:
        sel = [r for r in runs if r[1] >= k]
        quiet[str(k)] = {"runs": len(sel), "minutes": sum(r[1] for r in sel)}
    quiet_rule = quiet[str(RULE_RUN)]
    outage = {}
    for k in RUNS:
        clipped = clip_runs(outages["runs"][str(k)]["list"], first, last)
        outage[str(k)] = {
            "outages": len(clipped),
            "minutes": sum(c["minutes"] for c in clipped),
        }
    rule_clipped = clip_runs(outages["runs"][str(RULE_RUN)]["list"], first, last)
    outage_minutes = sum(c["minutes"] for c in rule_clipped)
    share_span = 100.0 * outage_minutes / span_minutes
    share_year = 100.0 * outage_minutes / year_minutes
    longest = max(rule_clipped, key=lambda c: c["minutes"]) if rule_clipped else None
    traded_span = 100.0 * t.size / span_minutes
    traded_year = 100.0 * t.size / year_minutes
    n0 = con.execute(
        "SELECT COUNT(*) FROM m1 WHERE pair = ? AND t >= ? AND t < ? AND n = 0",
        (pair, t0, t1),
    ).fetchone()[0]
    v0 = con.execute(
        "SELECT COUNT(*) FROM m1 WHERE pair = ? AND t >= ? AND t < ? AND v = 0",
        (pair, t0, t1),
    ).fetchone()[0]
    either = con.execute(
        "SELECT COUNT(*) FROM m1 WHERE pair = ? AND t >= ? AND t < ? AND (n = 0 OR v = 0)",
        (pair, t0, t1),
    ).fetchone()[0]
    sources = con.execute(
        "SELECT source, COUNT(*), MIN(t0), MAX(t1) FROM span WHERE pair = ? AND t0 < ? AND t1 > ? GROUP BY source",
        (pair, t1, t0),
    ).fetchall()
    cover = span_minutes / year_minutes
    out.update(
        {
            "has_data": True,
            "first": iso(first),
            "last": iso(last),
            "span_minutes": int(span_minutes),
            "cover_of_year_pct": round(100.0 * cover, 2),
            "traded_share_span_pct": round(traded_span, 2),
            "traded_share_year_pct": round(traded_year, 2),
            "thin_at": {str(s): traded_span < s for s in THINS},
            "thin": traded_span < RULE_THIN,
            "missing": int(missing),
            "missing_pct_of_span": round(100.0 * missing / span_minutes, 3),
            "quiet_runs": quiet,
            "quiet_runs_rule": quiet_rule["runs"],
            "quiet_minutes_rule": quiet_rule["minutes"],
            "quiet_share_span_pct": round(
                100.0 * quiet_rule["minutes"] / span_minutes, 3
            ),
            "exchange_outages": outage,
            "rule_run": RULE_RUN,
            "outage_minutes": int(outage_minutes),
            "outage_share_span_pct": round(share_span, 3),
            "outage_share_year_pct": round(share_year, 3),
            "longest_outage": longest,
            "outages_in_span": rule_clipped,
            "n0": int(n0),
            "v0": int(v0),
            "n0_or_v0": int(either),
            "sources": [
                {"source": s, "spans": int(c), "from": iso(a), "to": iso(b)}
                for s, c, a, b in sources
            ],
            "leaves_at": {str(s): share_span > s for s in SHARES},
            "in_set": share_span <= RULE_SHARE,
        }
    )
    return out


def agg_check(con, pair, y, rng):
    t0, t1 = year_bounds(y)
    r = con.execute(
        "SELECT MIN(t), MAX(t) FROM m1 WHERE pair = ? AND t >= ? AND t < ?",
        (pair, t0, t1),
    ).fetchone()
    if r[0] is None:
        return {
            "coin": pair,
            "year": y,
            "days": [],
            "checked": 0,
            "high_wrong": 0,
            "low_wrong": 0,
            "missing_5m": 0,
            "note": "no data",
        }
    d0 = r[0] // 86_400_000
    d1 = r[1] // 86_400_000
    days = sorted(rng.sample(range(d0, d1 + 1), min(3, d1 - d0 + 1)))
    checked = high_wrong = low_wrong = missing_5m = incomplete = 0
    examples = []
    day_list = []
    for d in days:
        a, b = d * 86_400_000, (d + 1) * 86_400_000
        m1 = con.execute(
            "SELECT t, h, l FROM m1 WHERE pair = ? AND t >= ? AND t < ?", (pair, a, b)
        ).fetchall()
        a5 = {
            row[0]: row
            for row in con.execute(
                "SELECT t, h, l FROM agg WHERE pair = ? AND tf = '5m' AND t >= ? AND t < ?",
                (pair, a, b),
            )
        }
        buckets = {}
        for t, h, lo1 in m1:
            buckets.setdefault(t - t % (5 * MINUTE), []).append((h, lo1))
        day_checked = 0
        for bt, mins in buckets.items():
            if len(mins) < 5:
                incomplete += 1
                continue
            if bt not in a5:
                missing_5m += 1
                continue
            checked += 1
            day_checked += 1
            hi = max(m[0] for m in mins)
            lo = min(m[1] for m in mins)
            if a5[bt][1] != hi:
                high_wrong += 1
                if len(examples) < 5:
                    examples.append(
                        {"t": iso(bt), "agg_high": a5[bt][1], "m1_high": hi}
                    )
            if a5[bt][2] != lo:
                low_wrong += 1
                if len(examples) < 5:
                    examples.append({"t": iso(bt), "agg_low": a5[bt][2], "m1_low": lo})
        day_list.append(
            {"day": iso(a)[:10], "m1_minutes": len(m1), "checked_5m": day_checked}
        )
    return {
        "coin": pair,
        "year": y,
        "days": day_list,
        "checked": checked,
        "high_wrong": high_wrong,
        "low_wrong": low_wrong,
        "missing_5m": missing_5m,
        "incomplete_5m": incomplete,
        "examples": examples,
    }


def set_membership(results):
    """Which coin years count for each data set: the coin has data inside the set's dates in that year and the year is in the set."""
    out = {}
    for name, (a, b) in SETS.items():
        ya, yb = int(a[:4]), int(b[:4])
        rows = []
        for r in results:
            if not r.get("has_data") or r["year"] < ya or r["year"] > yb:
                continue
            first = dt.datetime.strptime(r["first"], "%Y-%m-%d %H:%M").date()
            last = dt.datetime.strptime(r["last"], "%Y-%m-%d %H:%M").date()
            if last < dt.date.fromisoformat(a) or first > dt.date.fromisoformat(b):
                continue
            rows.append(
                {
                    "coin": r["coin"],
                    "year": r["year"],
                    "in_set": r["in_set"],
                    "thin": r["thin"],
                    "share": r["outage_share_span_pct"],
                    "traded": r["traded_share_span_pct"],
                }
            )
        out[name] = {
            "with_data": len(rows),
            "in_set": sum(1 for x in rows if x["in_set"]),
            "thin": sum(1 for x in rows if x["thin"]),
            "in_set_not_thin": sum(1 for x in rows if x["in_set"] and not x["thin"]),
            "leave": [f"{x['coin']} {x['year']}" for x in rows if not x["in_set"]],
            "thin_list": [f"{x['coin']} {x['year']}" for x in rows if x["thin"]],
            "rows": rows,
        }
    return out


def fmt_pct(x):
    return f"{x:.2f}"


def yes(b):
    return "yes" if b else "no"


def write_md(data):
    L = []
    L.append("# Candle quality per coin and year (s0.4, second count s0.4b)")
    L.append("")
    L.append(
        f"Written {data['written']} from `{data['history']}` ({data['history_fingerprint']}), read only. Commit {data['commit']}, seed {SEED}. "
        f"Every year is a calendar year in UTC. The rule of rules.md section 5 as changed 2026-10-26 19:20 Berlin (14:20 New York): "
        f"an outage is a run of at least {RULE_RUN} consecutive minutes with no {REFERENCE} candle in m1 (5 and 20 beside it), the exchange was "
        f"down and every coin shares it. A coin year's outage minutes are the minutes of those runs inside the coin's span (its first to "
        f"its last minute of the year). A coin year with more than {RULE_SHARE:.0f} percent of its span minutes in outages leaves the set "
        f"(0.5 and 2 reported, the share of the calendar year beside it). Missing minutes on a coin while {REFERENCE} traded are a quiet "
        f"market, not an outage. The first count's reading (runs of at least 10 minutes missing on the coin itself) is kept as the quiet "
        f"runs columns for the record. A coin year with under {RULE_THIN} percent of its span minutes traded is thin and reported apart "
        f"(40 and 60 beside it). Thin marks a coin year, it does not take it out of the set."
    )
    L.append("")
    L.append("## The sets")
    L.append("")
    L.append(
        "| Set | Dates (UTC) | Coin years with data | In the set at 1 percent | Thin at 50 percent | In the set and not thin | Leave the set | Thin |"
    )
    L.append("|---|---|---|---|---|---|---|---|")
    for name, (a, b) in SETS.items():
        m = data["sets"][name]
        L.append(
            f"| {name} | {a} to {b} | {m['with_data']} | {m['in_set']} | {m['thin']} | {m['in_set_not_thin']} "
            f"| {', '.join(m['leave']) or 'none'} | {', '.join(m['thin_list']) or 'none'} |"
        )
    L.append("")
    L.append("## From which date each coin exists")
    L.append("")
    L.append(
        "| Coin | First minute in m1 | Years with data 2019 to 2026 | In the exam years | In the validation years |"
    )
    L.append("|---|---|---|---|---|")
    for c in data["coins"]:
        L.append(
            f"| {c['coin']} | {c['first']} | {c['years']} | {'yes' if c['exam'] else 'no data'} | {'yes' if c['validation'] else 'no data'} |"
        )
    L.append("")
    no_exam = [c["coin"] for c in data["coins"] if not c["exam"]]
    no_val = [c["coin"] for c in data["coins"] if not c["validation"]]
    L.append(
        f"Coins with no data in the exam years (2019-01-01 to 2020-06-30): {', '.join(no_exam) or 'none'} ({len(no_exam)})."
    )
    L.append("")
    L.append(
        f"Coins with no data in the validation years (2020-07-01 to 2022-04-24): {', '.join(no_val) or 'none'} ({len(no_val)})."
    )
    L.append("")
    L.append(f"## The exchange's outages (no {REFERENCE} candle)")
    L.append("")
    L.append(
        f"| Year | {REFERENCE} minutes traded | Runs of 5 and more | Minutes in them | Runs of 10 and more (the rule) | Minutes in them | Runs of 20 and more | Minutes in them |"
    )
    L.append("|---|---|---|---|---|---|---|---|")
    for o in data["exchange_outages"]:
        r = o["runs"]
        L.append(
            f"| {o['year']} | {o['btc_present']} | {r['5']['outages']} | {r['5']['minutes']} | {r['10']['outages']} | {r['10']['minutes']} "
            f"| {r['20']['outages']} | {r['20']['minutes']} |"
        )
    L.append("")
    L.append(
        f"The outages of at least {RULE_RUN} minutes, per year, as start (UTC) and length in minutes:"
    )
    L.append("")
    for o in data["exchange_outages"]:
        lst = o["runs"][str(RULE_RUN)]["list"]
        items = ", ".join(f"{x['start']} ({x['minutes']})" for x in lst)
        L.append(f"- {o['year']}: {len(lst)} outages. {items or 'None.'}")
    L.append("")
    L.append("## The coin years that leave the set")
    L.append("")
    for s in SHARES:
        key = str(s)
        rows = [r for r in data["years"] if r.get("has_data") and r["leaves_at"][key]]
        names = ", ".join(
            f"{r['coin']} {r['year']} ({fmt_pct(r['outage_share_span_pct'])} percent)"
            for r in rows
        )
        L.append(
            f"- At {s} percent of the span in outages: {len(rows)} coin years. {names or 'None.'}"
        )
    L.append("")
    L.append("## The thin coin years, reported apart")
    L.append("")
    for s in THINS:
        key = str(s)
        rows = [r for r in data["years"] if r.get("has_data") and r["thin_at"][key]]
        names = ", ".join(
            f"{r['coin']} {r['year']} ({fmt_pct(r['traded_share_span_pct'])} percent traded, span from {r['first']})"
            for r in rows
        )
        L.append(
            f"- Under {s} percent of the span traded: {len(rows)} coin years. {names or 'None.'}"
        )
    L.append("")
    short = [
        r for r in data["years"] if r.get("has_data") and r["cover_of_year_pct"] < 90
    ]
    L.append(
        f"Coin years whose span covers under 90 percent of the calendar year (the coin started mid year or the year is not over), "
        f"for the record: {len(short)}. "
        + (
            ", ".join(
                f"{r['coin']} {r['year']} ({fmt_pct(r['cover_of_year_pct'])} percent, from {r['first']})"
                for r in short
            )
            or "None."
        )
    )
    L.append("")
    L.append("## Per coin and year")
    L.append("")
    L.append(
        "| Coin | Year | Year minutes | Minutes traded | Share of span traded | Share of year traded | Span cover of year | Missing in span "
        "| Quiet runs (10) | Quiet minutes (10) | Quiet share of span | Exchange outages in span (10) | Outage minutes | Outage share of span "
        "| Outage share of year | Longest outage in span | n = 0 | v = 0 | First | Last | Sources | Thin | In the set |"
    )
    L.append(
        "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|"
    )
    for r in data["years"]:
        if not r.get("has_data"):
            L.append(
                f"| {r['coin']} | {r['year']} | {r['year_minutes']} | 0 | | | | | | | | | | | | | | | | | | no data | no data |"
            )
            continue
        lo = r["longest_outage"]
        longest = f"{lo['minutes']} min from {lo['start']}" if lo else "none"
        src = ", ".join(f"{s['source']} ({s['spans']})" for s in r["sources"]) or "none"
        L.append(
            f"| {r['coin']} | {r['year']} | {r['year_minutes']} | {r['present']} | {fmt_pct(r['traded_share_span_pct'])} "
            f"| {fmt_pct(r['traded_share_year_pct'])} | {fmt_pct(r['cover_of_year_pct'])} | {r['missing']} "
            f"| {r['quiet_runs_rule']} | {r['quiet_minutes_rule']} | {fmt_pct(r['quiet_share_span_pct'])} "
            f"| {r['exchange_outages']['10']['outages']} | {r['outage_minutes']} | {fmt_pct(r['outage_share_span_pct'])} "
            f"| {fmt_pct(r['outage_share_year_pct'])} | {longest} | {r['n0']} | {r['v0']} | {r['first']} | {r['last']} | {src} "
            f"| {yes(r['thin'])} | {yes(r['in_set'])} |"
        )
    L.append("")
    L.append(
        f"Quiet runs (10) and quiet minutes (10) are the first count's reading: runs of at least 10 minutes missing on the coin itself, "
        f"and the minutes in them. Exchange outages in span (10) are the {REFERENCE} runs of at least 10 missing minutes that fall inside the "
        f"coin's span, outage minutes the minutes of them inside the span. The outage share of span decides the set, the share of year stands beside it. "
        f"Thin is the share of span traded under {RULE_THIN} percent."
    )
    L.append("")
    L.append("## The 5m aggregate against the 1m candles")
    L.append("")
    L.append(
        f"Three random days per coin and year 2019 to 2022, seed {SEED}. For every 5m candle whose 5 minutes all exist in m1, "
        "the 5m high must equal the max 1m high and the 5m low the min 1m low."
    )
    L.append("")
    L.append(
        "| Coin | Year | Days | 5m candles checked | High wrong | Low wrong | 5m missing in agg | 5m with a missing minute |"
    )
    L.append("|---|---|---|---|---|---|---|---|")
    tot_checked = tot_wrong = tot_missing = 0
    for a in data["agg_check"]:
        days = ", ".join(d["day"] for d in a["days"]) or a.get("note", "")
        L.append(
            f"| {a['coin']} | {a['year']} | {days} | {a['checked']} | {a['high_wrong']} | {a['low_wrong']} | {a['missing_5m']} | {a.get('incomplete_5m', 0)} |"
        )
        tot_checked += a["checked"]
        tot_wrong += a["high_wrong"] + a["low_wrong"]
        tot_missing += a["missing_5m"]
    L.append("")
    L.append(
        f"In all: {tot_checked} 5m candles checked, {tot_wrong} wrong (high or low), {tot_missing} missing in agg."
    )
    L.append("")
    L.append(
        f"Run time {data['seconds']} seconds. The numbers live in `{data['json']}`."
    )
    L.append("")
    with open(OUT_MD, "w", encoding="utf-8") as f:
        f.write("\n".join(L))


def main():
    t_start = time.time()
    con = connect()
    rng = random.Random(SEED)
    all_runs, all_t = exchange_runs(con)
    outages = {}
    for y in YEARS:
        outages[y] = exchange_outages(y, all_runs, all_t)
        r = outages[y]["runs"][str(RULE_RUN)]
        print(
            f"{REFERENCE} {y}: {r['outages']} outages of {RULE_RUN} and more, {r['minutes']} minutes",
            flush=True,
        )
    years = []
    for pair in COINS:
        for y in YEARS:
            r = coin_year(con, pair, y, outages[y])
            years.append(r)
            print(
                f"{pair} {y}: traded {r['present']}"
                + (
                    f", traded share {r['traded_share_span_pct']} percent, outage share {r['outage_share_span_pct']} percent"
                    if r.get("has_data")
                    else ", no data"
                ),
                flush=True,
            )
    aggs = []
    for pair in COINS:
        for y in AGG_YEARS:
            a = agg_check(con, pair, y, rng)
            aggs.append(a)
            print(
                f"agg {pair} {y}: checked {a['checked']}, wrong {a['high_wrong'] + a['low_wrong']}",
                flush=True,
            )
    coins = []
    exam_a, exam_b = ms(SETS["exam"][0]), ms(SETS["exam"][1], True)
    val_a, val_b = ms(SETS["validation"][0]), ms(SETS["validation"][1], True)
    for pair in COINS:
        first = con.execute("SELECT MIN(t) FROM m1 WHERE pair = ?", (pair,)).fetchone()[
            0
        ]
        ex = con.execute(
            "SELECT COUNT(*) FROM m1 WHERE pair = ? AND t >= ? AND t < ?",
            (pair, exam_a, exam_b),
        ).fetchone()[0]
        va = con.execute(
            "SELECT COUNT(*) FROM m1 WHERE pair = ? AND t >= ? AND t < ?",
            (pair, val_a, val_b),
        ).fetchone()[0]
        ys = [str(r["year"]) for r in years if r["coin"] == pair and r.get("has_data")]
        coins.append(
            {
                "coin": pair,
                "first": iso(first) if first else "none",
                "years": ", ".join(ys),
                "exam": ex > 0,
                "exam_minutes": ex,
                "validation": va > 0,
                "validation_minutes": va,
            }
        )
    con.close()
    data = {
        "item": "s0.4",
        "count": "s0.4b",
        "written": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "history": HISTORY,
        "history_fingerprint": file_fingerprint(HISTORY),
        "commit": git_commit(),
        "seed": SEED,
        "rule": {
            "reference": REFERENCE,
            "run": RULE_RUN,
            "share_pct": RULE_SHARE,
            "runs": RUNS,
            "shares": SHARES,
            "thin_traded_pct": RULE_THIN,
            "thins": THINS,
        },
        "sets": set_membership(years),
        "coins": coins,
        "exchange_outages": [outages[y] for y in YEARS],
        "years": years,
        "agg_check": aggs,
        "json": OUT_JSON,
    }
    data["seconds"] = round(time.time() - t_start, 1)
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)
    write_md(data)
    print(f"wrote {OUT_JSON} and {OUT_MD} in {data['seconds']} s")


if __name__ == "__main__":
    main()
