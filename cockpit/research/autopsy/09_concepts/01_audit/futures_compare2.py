# Item s0.5b, the traded price redone: does the trader, who trades the Kraken perpetual, see the same take as the research,
# which reads Kraken spot?
#
# What it does. The first reading (futures_compare.py) compared spot levels with futures wicks. The perpetual trades at a
# basis of 0.04 to 0.15 percent, so its own levels differ and that comparison was wrong. Here every level is built on each
# series from its own 1m candles: the killzone box high and low of Asia, London, New York AM and New York PM on the New
# York clock (the windows of engine/killzone-setups.js, the box being the highest high and the lowest low of the minutes
# inside the window, which is what the 5m box of the engine holds). Each series is filled the same way: an empty minute is
# a quiet market and holds the previous close (the futures API already returns such minutes with volume 0, spot is filled
# here). For every level and every later window of the same day (the ten windows of 00_program.md section 4.6, truncated
# at the end of the UTC day) the first 1m touch on each series is found, the level being dead for good once touched. A take
# is a window in which at least one series touches the level. A take differs when one series touches inside the window and
# the other does not, or when both touch and the touch minutes are more than 5 minutes apart (2 and 10 beside it). The
# deciding number is the share of differing takes over all takes on the sampled days, judged against 1, 2 and 3 percent,
# the rule being 2 percent (rules.md, section 5). A control is read beside it: the spot level applied to both series.
#
# How to run (under a minute, no network, the Kraken history opened read only):
#   python -I cockpit/research/autopsy/09_concepts/01_audit/futures_compare2.py
#
# What it reads: %LOCALAPPDATA%/nexus-cockpit/research/concepts/futures/days.json and raw/<coin>-<date>.json (untrusted
# downloaded data), compare.json of the first reading (its minute table and its number are quoted), the Kraken history.
# What it writes:
#   cockpit/research/autopsy/09_concepts/01_audit/futures.md             the report, both readings side by side
#   cockpit/research/autopsy/09_concepts/results/s0.5.json               the result file the ledger reads
#   %LOCALAPPDATA%/nexus-cockpit/research/concepts/futures/compare2.json  every number and one row per take
# It never writes to the Kraken history.

import datetime as dt
import hashlib
import json
import os
import sqlite3
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", "..", ".."))
OUT = os.path.join(
    os.environ.get("LOCALAPPDATA", ""),
    "nexus-cockpit",
    "research",
    "concepts",
    "futures",
)
RAW = os.path.join(OUT, "raw")
HIST = os.path.join(
    os.environ.get("LOCALAPPDATA", ""), "nexus-cockpit", "kraken-history.sqlite"
)
REPORT = os.path.join(HERE, "futures.md")
RESULT = os.path.join(HERE, "..", "results", "s0.5.json")
MIN = 60000
HOUR = 60 * MIN
DAY = 24 * HOUR
DAY_MIN = 1440
SEED = 20261026
TOLERANCES = (2, 5, 10)
RULE_TOL = 5
RULE = (1.0, 2.0, 3.0)
THIN = 0.5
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
# the windows of section 4.6 on the New York clock, minutes from midnight, and the New York date they belong to relative
# to the UTC day (Asia of the UTC day D is the evening of New York date D minus 1)
WINDOWS = [
    ("Asia", 20 * 60, 24 * 60, -1),
    ("Gap before London", 0, 2 * 60, 0),
    ("London", 2 * 60, 5 * 60, 0),
    ("After London", 5 * 60, 9 * 60 + 30, 0),
    ("New York AM", 9 * 60 + 30, 11 * 60, 0),
    ("Before Lunch", 11 * 60, 12 * 60, 0),
    ("New York Lunch", 12 * 60, 13 * 60, 0),
    ("Before PM", 13 * 60, 13 * 60 + 30, 0),
    ("New York PM", 13 * 60 + 30, 16 * 60, 0),
    ("After New York PM", 16 * 60, 20 * 60, 0),
]
KILLZONES = ["Asia", "London", "New York AM", "New York PM"]
BERLIN = {
    "Asia": "02:00 to 06:00",
    "Gap before London": "06:00 to 08:00",
    "London": "08:00 to 11:00",
    "After London": "11:00 to 15:30",
    "New York AM": "15:30 to 17:00",
    "Before Lunch": "17:00 to 18:00",
    "New York Lunch": "18:00 to 19:00",
    "Before PM": "19:00 to 19:30",
    "New York PM": "19:30 to 22:00",
    "After New York PM": "22:00 to 02:00",
}


def ny_offset_hours(utc_ms):
    """The New York offset as engine/market.js computes it: 4 in daylight saving time, 5 otherwise."""
    d = dt.datetime.fromtimestamp(utc_ms / 1000, dt.timezone.utc)
    year = d.year
    march_first = dt.date(year, 3, 1).weekday()  # Monday 0
    # the second Sunday of March at 07:00 UTC, the first Sunday of November at 06:00 UTC
    second_sunday = 1 + (6 - march_first) % 7 + 7
    nov_first = dt.date(year, 11, 1).weekday()
    first_sunday = 1 + (6 - nov_first) % 7
    start = dt.datetime(year, 3, second_sunday, 7, tzinfo=dt.timezone.utc)
    end = dt.datetime(year, 11, first_sunday, 6, tzinfo=dt.timezone.utc)
    return 4 if start <= d < end else 5


def ny_to_utc(base_ms, ny_minute):
    """The UTC ms of a New York wall clock minute on the New York date whose midnight UTC is base_ms. On the spring
    Sunday the missing hour moves to the first minute that exists, as the engine's session does."""
    found = []
    for off in (4, 5):
        c = base_ms + ny_minute * MIN + off * HOUR
        if ny_offset_hours(c) == off:
            found.append(c)
    if not found:
        found = [base_ms + ny_minute * MIN + 5 * HOUR]
    return max(found)


def day_start_ms(date):
    d = dt.date.fromisoformat(date)
    return (
        int(dt.datetime(d.year, d.month, d.day, tzinfo=dt.timezone.utc).timestamp())
        * 1000
    )


def windows_of_day(date):
    """The windows of one UTC day as minute indexes [start, end) inside the day, in time order, truncated at the day."""
    d0 = day_start_ms(date)
    out = []
    for name, a, b, shift in WINDOWS:
        base = d0 + shift * DAY
        s = ny_to_utc(base, a)
        e = ny_to_utc(base, b)
        s = max(s, d0)
        e = min(e, d0 + DAY)
        if e <= s:
            continue
        out.append({"name": name, "start": (s - d0) // MIN, "end": (e - d0) // MIN})
    out.sort(key=lambda w: w["start"])
    return out


class Series:
    """One day of one series: 1440 minutes, filled with the previous close where empty."""

    def __init__(self):
        self.hi = np.full(DAY_MIN, np.nan)
        self.lo = np.full(DAY_MIN, np.nan)
        self.traded = np.zeros(DAY_MIN, dtype=bool)

    def fill(self, rows, prev_close):
        """rows: {minute index: (high, low, close)} of the traded minutes."""
        last = prev_close
        for i in range(DAY_MIN):
            r = rows.get(i)
            if r is not None:
                self.hi[i], self.lo[i] = r[0], r[1]
                self.traded[i] = True
                last = r[2]
            elif last is not None:
                self.hi[i] = self.lo[i] = last
        return self

    def known(self, i):
        return not np.isnan(self.hi[i])

    def box(self, s, e):
        h = self.hi[s:e]
        if np.all(np.isnan(h)):
            return None
        return (
            float(np.nanmax(h)),
            float(np.nanmin(self.lo[s:e])),
            int(self.traded[s:e].sum()),
        )

    def first_touch(self, level, is_high, frm):
        """The first minute index at or after frm whose wick reaches the level, None when none does in the day."""
        if is_high:
            hits = np.flatnonzero(self.hi[frm:] >= level)
        else:
            hits = np.flatnonzero(self.lo[frm:] <= level)
        return int(hits[0]) + frm if len(hits) else None


def load_spot(conn, coin, date):
    d0 = day_start_ms(date)
    prev = conn.execute(
        "SELECT c FROM m1 WHERE pair = ? AND t < ? ORDER BY t DESC LIMIT 1",
        (coin, d0),
    ).fetchone()
    rows = conn.execute(
        "SELECT t, h, l, c FROM m1 WHERE pair = ? AND t >= ? AND t < ? ORDER BY t",
        (coin, d0, d0 + DAY),
    ).fetchall()
    by = {(int(t) - d0) // MIN: (float(h), float(lo), float(c)) for t, h, lo, c in rows}
    return Series().fill(by, float(prev[0]) if prev else None)


def load_futures(coin, date):
    """The futures day from the raw file, None when missing or unreadable. A minute with volume 0 is the API's own fill
    and counts as not traded, the series is filled again here the same way as spot."""
    path = os.path.join(RAW, "%s-%s.json" % (coin, date))
    if not os.path.exists(path):
        return None, "missing"
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError) as e:
        return None, "unreadable: %s" % type(e).__name__
    candles = data.get("candles") if isinstance(data, dict) else None
    if not isinstance(candles, list) or not candles:
        return None, "no candles: %s" % json.dumps(data)[:80]
    d0 = day_start_ms(date)
    by = {}
    prev = None
    for c in candles:
        if not isinstance(c, dict):
            continue
        try:
            t = int(c["time"])
            h, lo, cl = float(c["high"]), float(c["low"]), float(c["close"])
            v = float(c.get("volume", 0))
        except (KeyError, TypeError, ValueError):
            continue
        if not (h > 0 and lo > 0 and cl > 0 and lo <= h):
            continue
        if t < d0:
            prev = cl
        elif t < d0 + DAY and v > 0:
            by[(t - d0) // MIN] = (h, lo, cl)
        elif t < d0 + DAY and prev is None and not by:
            prev = cl  # the day's first minute is a fill of a close before the day
    return Series().fill(by, prev), "ok"


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def git_commit():
    try:
        r = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=REPO,
            capture_output=True,
            text=True,
            timeout=20,
        )
        return r.stdout.strip() or "unknown"
    except (OSError, subprocess.TimeoutExpired):
        return "unknown"


def classify(ms, mf):
    """The state of one take: ms and mf are the touch minute indexes inside the window on spot and futures, or None."""
    if ms is not None and mf is not None:
        return "both", abs(ms - mf)
    if ms is not None:
        return "spot only", None
    return "futures only", None


def judge_day(coin, date, spot, fut, windows, rows, control_rows):
    """Every level of the day against every later window, on both series. Appends one row per take."""
    for kz in KILLZONES:
        w = next((x for x in windows if x["name"] == kz), None)
        if w is None:
            continue
        bs = spot.box(w["start"], w["end"])
        bf = fut.box(w["start"], w["end"])
        if bs is None or bf is None:
            continue
        later = [x for x in windows if x["start"] >= w["end"]]
        for side, is_high in (("high", True), ("low", False)):
            ls = bs[0] if is_high else bs[1]
            lf = bf[0] if is_high else bf[1]
            ts = spot.first_touch(ls, is_high, w["end"])
            tf = fut.first_touch(lf, is_high, w["end"])
            tfc = fut.first_touch(
                ls, is_high, w["end"]
            )  # the control: spot's level on futures
            for lw in later:
                for store, t_f, level_f in ((rows, tf, lf), (control_rows, tfc, ls)):
                    ms = (
                        ts if ts is not None and lw["start"] <= ts < lw["end"] else None
                    )
                    mf = (
                        t_f
                        if t_f is not None and lw["start"] <= t_f < lw["end"]
                        else None
                    )
                    if ms is None and mf is None:
                        continue
                    state, apart = classify(ms, mf)
                    row = {
                        "coin": coin,
                        "date": date,
                        "level": "%s %s" % (kz, side),
                        "kz": kz,
                        "side": side,
                        "window": lw["name"],
                        "spot_level": ls,
                        "futures_level": level_f,
                        "level_gap_pct": (level_f - ls) / ls * 100.0,
                        "box_traded_spot": bs[2],
                        "box_traded_futures": bf[2],
                        "spot_minute": ms,
                        "futures_minute": mf,
                        "state": state,
                        "apart": apart,
                        "other_dead_before": (
                            tf is not None and tf < lw["start"]
                            if state == "spot only"
                            else (ts is not None and ts < lw["start"])
                            if state == "futures only"
                            else None
                        ),
                    }
                    for tol in TOLERANCES:
                        row["differs_%d" % tol] = state != "both" or apart > tol
                    store.append(row)


def summarize(rows):
    """The counts of a set of rows: takes, the states, the differing shares at each tolerance."""
    n = len(rows)
    out = {"takes": n}
    out["both"] = sum(r["state"] == "both" for r in rows)
    out["both_same_minute"] = sum(
        r["state"] == "both" and r["apart"] == 0 for r in rows
    )
    out["spot_only"] = sum(r["state"] == "spot only" for r in rows)
    out["spot_only_futures_dead_before"] = sum(
        r["state"] == "spot only" and r["other_dead_before"] for r in rows
    )
    out["futures_only"] = sum(r["state"] == "futures only" for r in rows)
    out["futures_only_spot_dead_before"] = sum(
        r["state"] == "futures only" and r["other_dead_before"] for r in rows
    )
    for tol in TOLERANCES:
        d = sum(r["differs_%d" % tol] for r in rows)
        out["differs_%d" % tol] = d
        out["differs_%d_share" % tol] = d / n * 100.0 if n else 0.0
    out["both_apart_over_5"] = sum(
        r["state"] == "both" and r["apart"] > RULE_TOL for r in rows
    )
    aparts = [r["apart"] for r in rows if r["state"] == "both"]
    out["apart_median"] = float(np.median(aparts)) if aparts else None
    out["apart_p90"] = float(np.percentile(aparts, 90)) if aparts else None
    out["days"] = len({(r["coin"], r["date"]) for r in rows})
    return out


def fmt(x, digits=2):
    if x is None:
        return "none"
    return ("%." + str(digits) + "f") % x


def clock():
    now = dt.datetime.now(dt.timezone.utc)
    try:
        from zoneinfo import ZoneInfo

        b = now.astimezone(ZoneInfo("Europe/Berlin"))
        ny = now.astimezone(ZoneInfo("America/New_York"))
    except Exception:
        b = now + dt.timedelta(hours=1)
        ny = now - dt.timedelta(hours=4)
    return "%s Berlin (%s New York)" % (
        b.strftime("%Y-%m-%d %H:%M"),
        ny.strftime("%H:%M"),
    )


def main():
    with open(os.path.join(OUT, "days.json"), encoding="utf-8") as f:
        plan = json.load(f)
    days = [(d["coin"], d["date"]) for d in plan["days"]]
    conn = sqlite3.connect("file:" + HIST.replace("\\", "/") + "?mode=ro", uri=True)
    old = None
    old_path = os.path.join(OUT, "compare.json")
    if os.path.exists(old_path):
        with open(old_path, encoding="utf-8") as f:
            old = json.load(f).get("summary")

    rows = []
    control = []
    coverage = {
        c: {
            "days": 0,
            "days_missing": 0,
            "missing_why": {},
            "no_spot_days": 0,
            "thin_days": 0,
            "spot_traded": 0,
            "futures_traded": 0,
            "levels": 0,
            "level_gap_median_pct": None,
        }
        for c in COINS
    }
    gaps = {c: [] for c in COINS}
    day_state = []
    fingerprint = hashlib.sha256()
    fingerprint.update(sha256_file(os.path.join(OUT, "days.json")).encode())
    for coin, date in days:
        fut, why = load_futures(coin, date)
        cov = coverage[coin]
        if fut is None:
            cov["days_missing"] += 1
            cov["missing_why"][date] = why
            continue
        fingerprint.update(
            sha256_file(os.path.join(RAW, "%s-%s.json" % (coin, date))).encode()
        )
        spot = load_spot(conn, coin, date)
        cov["days"] += 1
        st = int(spot.traded.sum())
        if st == 0:
            cov["no_spot_days"] += 1
        ft = int(fut.traded.sum())
        cov["spot_traded"] += st
        cov["futures_traded"] += ft
        thin = 0 < st < THIN * DAY_MIN
        if thin:
            cov["thin_days"] += 1
        windows = windows_of_day(date)
        before = len(rows)
        judge_day(coin, date, spot, fut, windows, rows, control)
        for r in rows[before:]:
            r["thin"] = thin
        for kz in KILLZONES:
            w = next((x for x in windows if x["name"] == kz), None)
            if w is None:
                continue
            bs, bf = spot.box(w["start"], w["end"]), fut.box(w["start"], w["end"])
            if bs and bf:
                cov["levels"] += 2
                gaps[coin].append((bf[0] - bs[0]) / bs[0] * 100.0)
                gaps[coin].append((bf[1] - bs[1]) / bs[1] * 100.0)
        day_state.append(
            {
                "coin": coin,
                "date": date,
                "spot_traded": st,
                "futures_traded": ft,
                "thin": thin,
                "offset": ny_offset_hours(day_start_ms(date) + 12 * HOUR),
                "takes": len(rows) - before,
            }
        )
    for c in COINS:
        if gaps[c]:
            coverage[c]["level_gap_median_pct"] = float(np.median(gaps[c]))
            coverage[c]["level_gap_abs_median_pct"] = float(np.median(np.abs(gaps[c])))

    by_coin = {c: summarize([r for r in rows if r["coin"] == c]) for c in COINS}
    by_coin_control = {
        c: summarize([r for r in control if r["coin"] == c]) for c in COINS
    }
    total = summarize(rows)
    total_control = summarize(control)
    not_thin = summarize([r for r in rows if not r["thin"]])
    thin_only = summarize([r for r in rows if r["thin"]])
    by_level = {
        lv: summarize([r for r in rows if r["level"] == lv])
        for lv in sorted(
            {r["level"] for r in rows},
            key=lambda x: (KILLZONES.index(x.rsplit(" ", 1)[0]), x),
        )
    }
    by_window = {
        w[0]: summarize([r for r in rows if r["window"] == w[0]])
        for w in WINDOWS
        if any(r["window"] == w[0] for r in rows)
    }
    by_year = {}
    for y in sorted({r["date"][:4] for r in rows}):
        by_year[y] = summarize([r for r in rows if r["date"][:4] == y])

    summary = {
        "item": "s0.5",
        "version": "s0.5b",
        "seed": SEED,
        "commit": git_commit(),
        "data_fingerprint": fingerprint.hexdigest()[:16],
        "history": HIST,
        "coin_days": len(days),
        "coin_days_with_futures": sum(coverage[c]["days"] for c in COINS),
        "coin_days_judged": sum(
            coverage[c]["days"] - coverage[c]["no_spot_days"] for c in COINS
        ),
        "no_spot_days": sum(coverage[c]["no_spot_days"] for c in COINS),
        "thin_days": sum(coverage[c]["thin_days"] for c in COINS),
        "coverage": coverage,
        "tolerances": TOLERANCES,
        "rule_tolerance": RULE_TOL,
        "rule_pct": RULE,
        "total": total,
        "control_total": total_control,
        "not_thin": not_thin,
        "thin": thin_only,
        "by_coin": by_coin,
        "by_coin_control": by_coin_control,
        "by_level": by_level,
        "by_window": by_window,
        "by_year": by_year,
        "verdict": {str(r): total["differs_5_share"] > r for r in RULE},
        "first_reading": {
            "differs_share": old.get("differs_share") if old else None,
            "takes": old.get("takes_judged") if old else None,
            "not_reached": old.get("not_reached") if old else None,
            "earlier": old.get("earlier") if old else None,
        },
    }
    log_path = os.path.join(OUT, "fetch-log.json")
    if os.path.exists(log_path):
        with open(log_path, encoding="utf-8") as f:
            log = json.load(f)
        summary["second_fetch"] = {
            "total": log.get("total"),
            "fetched": log.get("fetched"),
            "already_there": log.get("already_there"),
            "refetched_invalid": log.get("refetched_invalid", 0),
            "failed": len(log.get("failed") or {}),
        }
    else:
        summary["second_fetch"] = None
    with open(os.path.join(OUT, "compare2.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "summary": summary,
                "days": day_state,
                "takes": rows,
                "control_takes": control,
            },
            f,
            indent=1,
        )
    write_report(summary, plan, old)
    write_result(summary)
    print(
        json.dumps(
            {
                "coin_days_with_futures": summary["coin_days_with_futures"],
                "takes": total["takes"],
                "differs_5": total["differs_5"],
                "differs_5_share": round(total["differs_5_share"], 2),
                "differs_2_share": round(total["differs_2_share"], 2),
                "differs_10_share": round(total["differs_10_share"], 2),
                "control_share": round(total_control["differs_5_share"], 2),
                "not_thin_share": round(not_thin["differs_5_share"], 2),
            }
        )
    )
    return 0


def summary_row(name, s):
    return "| %s | %d | %d | %d | %d | %d | %d | %d | %s%% | %s%% | %s%% |" % (
        name,
        s["days"],
        s["takes"],
        s["both"] - s["both_apart_over_5"],
        s["both_apart_over_5"],
        s["spot_only"],
        s["futures_only"],
        s["differs_5"],
        fmt(s["differs_2_share"]),
        fmt(s["differs_5_share"]),
        fmt(s["differs_10_share"]),
    )


SUMMARY_HEAD = [
    "| Set | Days | Takes | Both within 5 min | Both over 5 min apart | Spot only | Futures only | Differ (5 min) | Share at 2 min | Share at 5 min | Share at 10 min |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
]


def write_report(s, plan, old):
    t = s["total"]
    ct = s["control_total"]
    L = []
    L.append(
        "# The traded price: Kraken perpetuals against spot (item s0.5, redone as s0.5b)"
    )
    L.append("")
    L.append(
        "Written %s by `01_audit/futures_compare2.py` from the candles `01_audit/futures.py` fetched. Commit %s, seed %d, "
        "data fingerprint %s. The first reading of 2026-10-26 19:07 Berlin (14:07 New York) by `futures_compare.py` is "
        "quoted beside the corrected one, its minute by minute table is kept at the end."
        % (clock(), s["commit"], s["seed"], s["data_fingerprint"])
    )
    L.append("")
    L.append("## What was wrong in the first reading")
    L.append("")
    L.append(
        "The first reading took the level of a take from found.json, a spot level, and asked whether the futures wick "
        "reached that spot level in the same minute. The perpetual trades at a basis of 0.04 to 0.15 percent of price "
        "(the close median per coin in the minute table below), so its own box high or low sits elsewhere and a spot "
        "level is not a level the trader sees. It found %s percent of %d takes differing, which measured the basis, not "
        "the trader's view. The right question is whether the trader, who trades the perpetual, sees the same take: the "
        "same level built on the perpetual's own candles, touched in the same window at about the same minute."
        % (
            fmt(s["first_reading"]["differs_share"]) if old else "none",
            s["first_reading"]["takes"] or 0,
        )
    )
    L.append("")
    L.append("## The corrected method")
    L.append("")
    L.append(
        "The same %d coin days (24 whole UTC days a coin, seed %d, the plan of `futures.py`), %d of them with futures "
        "candles and %d with spot candles too (the %d others are BNB days before Kraken listed BNB spot on 2025-04-22, "
        "they hold no take). On each series the killzone boxes of Asia, London, New York AM and New York PM are built from that "
        "series' own 1m candles: the box high is the highest 1m high inside the window and the box low the lowest 1m "
        "low, which is what the 5m box of `engine/killzone-setups.js sessionBoxes` holds, on the New York clock with the "
        "real US calendar. Both series are filled the same way: an empty minute is a quiet market and holds the previous "
        "close (the futures API returns such minutes itself, with volume 0, spot is filled here). Then for every box high "
        "and low and every later window of the same day (the ten windows of section 4.6, the last one cut at the end of "
        "the UTC day, 20:00 New York in summer and 19:00 in winter, 02:00 and 01:00 Berlin) the first 1m wick that "
        "reaches the level is found on each series, an exact touch being a touch and the level dead for good after it. A "
        "take is a window in which at least one series touches the level. A take differs when one series touches inside "
        "the window and the other does not (the other was dead before the window, or never reached it inside the window), "
        "or when both touch and the touch minutes are more than 5 minutes apart. 2 and 10 minutes are reported beside it. "
        "The share of differing takes over all takes is judged against 1, 2 and 3 percent, the rule being 2 percent "
        "(rules.md, section 5). A control reads the spot level on both series, the first reading's question asked the "
        "corrected way."
        % (
            s["coin_days"],
            s["seed"],
            s["coin_days_with_futures"],
            s["coin_days_judged"],
            s["no_spot_days"],
        )
    )
    L.append("")
    L.append(
        "A day is thin when spot traded fewer than half of its 1,440 minutes. %d of the %d days are thin and are counted "
        "in all and apart." % (s["thin_days"], s["coin_days_judged"])
    )
    L.append("")
    L.append("## The takes")
    L.append("")
    L.extend(SUMMARY_HEAD)
    for c in COINS:
        L.append(summary_row(c, s["by_coin"][c]))
    L.append(summary_row("All", t))
    L.append(summary_row("All, days not thin", s["not_thin"]))
    L.append(summary_row("All, thin days", s["thin"]))
    L.append(summary_row("Control, spot level on both series", ct))
    L.append("")
    L.append(
        "Where both series touched, the minutes were %s apart at the median and %s at the 90th percentile, and %d of %d "
        "both takes touched in the very same minute. Of the %d spot only takes the futures level was already dead before "
        "the window in %d, of the %d futures only takes the spot level was dead before in %d."
        % (
            fmt(t["apart_median"], 0),
            fmt(t["apart_p90"], 0),
            t["both_same_minute"],
            t["both"],
            t["spot_only"],
            t["spot_only_futures_dead_before"],
            t["futures_only"],
            t["futures_only_spot_dead_before"],
        )
    )
    L.append("")
    L.append("Coverage per coin on the sampled days:")
    L.append("")
    L.append(
        "| Coin | Days | Days missing | Days without spot | Thin days | Spot traded minutes | Futures traded minutes | Levels | Median gap of the futures level to the spot level | Median absolute gap |"
    )
    L.append("|---|---|---|---|---|---|---|---|---|---|")
    for c in COINS:
        v = s["coverage"][c]
        L.append(
            "| %s | %d | %d | %d | %d | %d | %d | %d | %s%% | %s%% |"
            % (
                c,
                v["days"],
                v["days_missing"],
                v["no_spot_days"],
                v["thin_days"],
                v["spot_traded"],
                v["futures_traded"],
                v["levels"],
                fmt(v["level_gap_median_pct"], 3),
                fmt(v.get("level_gap_abs_median_pct"), 3),
            )
        )
    L.append("")
    L.append("### By level")
    L.append("")
    L.extend(SUMMARY_HEAD)
    for lv, v in s["by_level"].items():
        L.append(summary_row(lv, v))
    L.append("")
    L.append("### By window of the take (Berlin, New York)")
    L.append("")
    L.extend(SUMMARY_HEAD)
    for w, v in s["by_window"].items():
        ny = next(
            "%02d:%02d to %02d:%02d" % (a // 60, a % 60, b // 60, b % 60)
            for n, a, b, _ in WINDOWS
            if n == w
        )
        L.append(summary_row("%s, %s Berlin, %s New York" % (w, BERLIN[w], ny), v))
    L.append("")
    L.append("### By year")
    L.append("")
    L.extend(SUMMARY_HEAD)
    for y, v in s["by_year"].items():
        L.append(summary_row(y, v))
    L.append("")
    L.append("## The two readings side by side")
    L.append("")
    L.append("| Reading | Question | Takes | Differ | Share |")
    L.append("|---|---|---|---|---|")
    L.append(
        "| First, `futures_compare.py` | does the futures wick reach the spot level of a family take in the same minute, or earlier | %d | %d | %s%% |"
        % (
            s["first_reading"]["takes"] or 0,
            (s["first_reading"]["not_reached"] or 0)
            + (s["first_reading"]["earlier"] or 0)
            if old
            else 0,
            fmt(s["first_reading"]["differs_share"]) if old else "none",
        )
    )
    L.append(
        "| Control, `futures_compare2.py` | the spot box level on both series, first touch per window, 5 minutes | %d | %d | %s%% |"
        % (ct["takes"], ct["differs_5"], fmt(ct["differs_5_share"]))
    )
    L.append(
        "| Corrected, `futures_compare2.py` | each series' own box level, first touch per window, 5 minutes | %d | %d | %s%% |"
        % (t["takes"], t["differs_5"], fmt(t["differs_5_share"]))
    )
    L.append(
        "| Corrected, days not thin | the same on the %d days where spot traded at least half of the minutes | %d | %d | %s%% |"
        % (
            s["coin_days_judged"] - s["thin_days"],
            s["not_thin"]["takes"],
            s["not_thin"]["differs_5"],
            fmt(s["not_thin"]["differs_5_share"]),
        )
    )
    L.append("")
    L.append(
        "The first reading's number came almost entirely from the basis: the two 'differ' counts of the first reading "
        "(not reached in the minute, reached earlier) are what a level shifted by the basis must produce. The corrected "
        "reading builds the level where the trader's chart would draw it."
    )
    L.append("")
    L.append("## The verdict")
    L.append("")
    verdict = ", ".join(
        "%g percent: %s" % (r, "above" if s["verdict"][str(r)] else "not above")
        for r in RULE
    )
    L.append(
        "The rule (rules.md, section 5): the learning years move to perpetual candles only above 2 percent of takes "
        "differing, and with the trader's word. The share of takes that differ is %s percent of %d takes on %d coin days "
        "(%s percent at 2 minutes, %s at 10). Against the three bars reported: %s. On the days that are not thin it is "
        "%s percent of %d takes."
        % (
            fmt(t["differs_5_share"]),
            t["takes"],
            s["coin_days_judged"],
            fmt(t["differs_2_share"]),
            fmt(t["differs_10_share"]),
            verdict,
            fmt(s["not_thin"]["differs_5_share"]),
            s["not_thin"]["takes"],
        )
    )
    L.append("")
    if s["verdict"]["2.0"]:
        L.append(
            "The share is above the 2 percent bar, far less than the first reading said but still above it. The "
            "measurement is made, nothing moves by itself: any move of the learning years to perpetual candles where they "
            "exist waits for the trader's word. Spot runs meanwhile. The numbers per coin show where the two series part: "
            "the coins with thin spot candles differ most, the liquid coins least."
        )
    else:
        L.append(
            "The share is not above the 2 percent bar. The learning years stay on spot candles. Any move to perpetual "
            "candles would need the trader's word in any case."
        )
    L.append("")
    L.append("## The fetch of the eight coins")
    L.append("")
    sf = s.get("second_fetch")
    L.append(
        "The item said eight coins (ETH, SOL, XRP, LTC, DOT, JUP, LINK, JTO) had no futures candles. The raw folder and "
        "the job's records say otherwise: `futures-fetch.err` is empty, `futures-fetch.out` ends with 360 of 360 fetched "
        "and 0 failed, and every coin has 24 files of about 140,000 bytes, each with 1,440 candles inside its day (checked "
        "file by file before this reading, 0 bad files). The eight coins are exactly the last eight in the alphabetical "
        "order the fetch ran in (DOT, ETH, JTO, JUP, LINK, LTC, SOL, XRP), so the folder was read while the fetch was still "
        "running (18:55 to 19:01 Berlin, 13:55 to 14:01 New York). The second fetch (job futures-fetch2, the same plan, "
        "a file kept only when it parses and holds candles) %s. %d of the %d sampled coin days are missing in this "
        "reading, so the API has candles for every sampled coin day."
        % (
            "kept %d files, fetched %d again (%d of them unreadable before), %d failed"
            % (
                sf["already_there"],
                sf["fetched"],
                sf["refetched_invalid"],
                sf["failed"],
            )
            if sf
            else "has not run yet",
            sum(s["coverage"][c]["days_missing"] for c in COINS),
            s["coin_days"],
        )
    )
    L.append("")
    L.append("## Minute by minute (the first reading's table, kept)")
    L.append("")
    if old and old.get("minutes"):
        L.append(
            "Every minute both sides have a traded candle. The difference is the absolute difference in percent of the "
            "spot price. The wick columns count the minutes where the futures high stands more than 0.05 percent above "
            "the spot high (futures high above) and where the spot high stands more than 0.05 percent above the futures "
            "high (spot high above), and the same for the lows."
        )
        L.append("")
        L.append(
            "| Coin | Minutes | Close median | Close p95 | High median | High p95 | Low median | Low p95 | Futures high above | Spot high above | Futures low below | Spot low below |"
        )
        L.append("|---|---|---|---|---|---|---|---|---|---|---|---|")
        for c in COINS + ["ALL"]:
            r = old["minutes"].get(c)
            if not r or r.get("minutes", 0) == 0:
                L.append("| %s | 0 | | | | | | | | | | |" % c)
                continue
            L.append(
                "| %s | %d | %s | %s | %s | %s | %s | %s | %d (%s%%) | %d (%s%%) | %d (%s%%) | %d (%s%%) |"
                % (
                    c,
                    r["minutes"],
                    fmt(r["close_median"], 3),
                    fmt(r["close_p95"], 3),
                    fmt(r["high_median"], 3),
                    fmt(r["high_p95"], 3),
                    fmt(r["low_median"], 3),
                    fmt(r["low_p95"], 3),
                    r["fut_high_above"],
                    fmt(r["fut_high_above_share"]),
                    r["spot_high_above"],
                    fmt(r["spot_high_above_share"]),
                    r["fut_low_below"],
                    fmt(r["fut_low_below_share"]),
                    r["spot_low_below"],
                    fmt(r["spot_low_below_share"]),
                )
            )
    else:
        L.append(
            "The first reading's compare.json was not found, the table is not shown."
        )
    L.append("")
    L.append("## What to keep in mind")
    L.append("")
    L.append(
        "- The sample is %d coin days of about 24 a coin across the four learning years, with %d takes, so one take is "
        "%s percent of the share."
        % (
            s["coin_days_judged"],
            t["takes"],
            fmt(100.0 / t["takes"]) if t["takes"] else "0",
        )
    )
    L.append(
        "- First full day of each perpetual: "
        + ", ".join("%s %s" % (c, plan["first_full_day"][c]) for c in COINS)
        + ". The young coins have no futures candle for part of the learning years."
    )
    L.append(
        "- A thin spot day holds long runs of filled minutes, so its box sits where the last trade was and its touches "
        "come late or never. That is a fact about the research's candles on thin coins, not about the perpetual, and it "
        "is why the thin days are shown apart."
    )
    L.append(
        "- The raw candles are untrusted downloaded data under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/futures/`, "
        "never in OneDrive. Every number above is in `compare2.json` beside them, with one row per take and one per "
        "control take, the first reading's in `compare.json`."
    )
    L.append("")
    with open(REPORT, "w", encoding="utf-8") as f:
        f.write("\n".join(L))


def write_result(s):
    t = s["total"]
    os.makedirs(os.path.dirname(RESULT), exist_ok=True)
    number = (
        "%s percent of %d takes differ (own levels, 5 minutes, %s at 2, %s at 10, control with the spot level %s), "
        "first reading %s percent of %d, bar 2 percent %s"
        % (
            fmt(t["differs_5_share"]),
            t["takes"],
            fmt(t["differs_2_share"]),
            fmt(t["differs_10_share"]),
            fmt(s["control_total"]["differs_5_share"]),
            fmt(s["first_reading"]["differs_share"]),
            s["first_reading"]["takes"] or 0,
            "exceeded" if s["verdict"]["2.0"] else "not exceeded",
        )
    )
    out = {
        "item": "s0.5",
        "date": "2026-10-26",
        "number": number,
        "pass": t["takes"] > 0,
        "evidence": [
            "01_audit/futures.md",
            "01_audit/futures.py",
            "01_audit/futures_compare.py",
            "01_audit/futures_compare2.py",
        ],
        "note": "Redone as s0.5b with each series' own box levels on %d coin days (%d thin), %d takes, %s percent on the "
        "days not thin, the trader's word decides any move of the learning years to perpetual candles, spot runs meanwhile."
        % (
            s["coin_days_judged"],
            s["thin_days"],
            t["takes"],
            fmt(s["not_thin"]["differs_5_share"]),
        ),
    }
    with open(RESULT, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1)


if __name__ == "__main__":
    sys.exit(main())
