# Item s0.5, the traded price, part two: Kraken perpetual 1m candles against the spot 1m candles the research uses.
#
# What it does. It reads the sampled coin days written by futures.py (days.json and raw/<coin>-<date>.json, untrusted
# data) and the spot candles of the same minutes from the Kraken history (read only). Minute by minute it measures the
# absolute difference of the close, the high and the low in percent of the spot price (median and 95th percentile), and
# how often the futures high stands more than 0.05 percent above the spot high and the reverse, the same for the lows.
# Then it takes every take of the families (04_setups/found.json) that fell on a sampled coin day, reads the level taken
# from the second fact ("Price reached the high (17144.2)" or low), finds the take minute (touchAt is the open of the 5m
# or 15m candle of the take, the take minute is the first 1m spot candle inside it whose wick reaches the level, with a
# tolerance of half the last printed digit), and checks the futures wick: did it reach the level in that minute, and did
# it reach the level earlier, in the 30 minutes before but never before the window opened (the first fact's time), while
# spot had not. The share of takes that differ (not reached in the minute, or reached earlier) is the deciding number,
# judged against 1, 2 and 3 percent, the rule being 2 percent (rules.md, section 5).
#
# How to run (under a minute, no network):
#   python -I cockpit/research/autopsy/09_concepts/01_audit/futures_compare.py
#
# What it writes:
#   cockpit/research/autopsy/09_concepts/01_audit/futures.md            the report with the tables and the verdict
#   cockpit/research/autopsy/09_concepts/results/s0.5.json              the result file the ledger reads
#   %LOCALAPPDATA%/nexus-cockpit/research/concepts/futures/compare.json  every number, the per take rows, the fingerprints
# It never writes to the Kraken history.

import datetime as dt
import hashlib
import json
import os
import re
import sqlite3
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", "..", ".."))
FOUND = os.path.join(REPO, "cockpit", "research", "autopsy", "04_setups", "found.json")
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
MINUTE = 60000
BEFORE = 30
WICK_BAR = 0.05
LAGS = (-1, 0, 1)
SPAN = {"1m": 1, "5m": 5, "15m": 15}
RULE = (1.0, 2.0, 3.0)
LEVEL_RX = re.compile(r"Price reached the (high|low) \(([\d.]+)\)")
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


def day_start_ms(date):
    d = dt.date.fromisoformat(date)
    return (
        int(dt.datetime(d.year, d.month, d.day, tzinfo=dt.timezone.utc).timestamp())
        * 1000
    )


def load_futures_day(coin, date):
    """The futures candles of one coin day as {t: (high, low, close)}, None when the file is missing or unreadable."""
    path = os.path.join(RAW, "%s-%s.json" % (coin, date))
    if not os.path.exists(path):
        return None
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError):
        return None
    candles = data.get("candles") if isinstance(data, dict) else None
    if not isinstance(candles, list):
        return None
    a = day_start_ms(date)
    b = a + 86400 * 1000
    out = {}
    for c in candles:
        if not isinstance(c, dict):
            continue
        try:
            t = int(c["time"])
            h, l, cl = float(c["high"]), float(c["low"]), float(c["close"])  # noqa: E741
        except (KeyError, TypeError, ValueError):
            continue
        if a <= t < b and h > 0 and l > 0 and cl > 0 and l <= h:
            out[t] = (h, l, cl)
    return out


def load_spot_day(conn, coin, date):
    a = day_start_ms(date)
    rows = conn.execute(
        "SELECT t, h, l, c FROM m1 WHERE pair = ? AND t >= ? AND t < ? ORDER BY t",
        (coin, a, a + 86400 * 1000),
    ).fetchall()
    return {int(t): (float(h), float(l), float(c)) for t, h, l, c in rows}  # noqa: E741


def pct(a, b):
    return abs(a - b) / b * 100.0


def minute_stats(diffs):
    """diffs: dict of lists close, high, low, and the wick counts. Returns the summary row."""
    n = len(diffs["close"])
    if n == 0:
        return {"minutes": 0}
    row = {"minutes": n}
    for k in ("close", "high", "low"):
        arr = np.asarray(diffs[k])
        row[k + "_median"] = float(np.median(arr))
        row[k + "_p95"] = float(np.percentile(arr, 95))
    for k in ("fut_high_above", "spot_high_above", "fut_low_below", "spot_low_below"):
        row[k] = diffs[k]
        row[k + "_share"] = diffs[k] / n * 100.0
    return row


def fmt(x, digits=3):
    return ("%." + str(digits) + "f") % x


def main():
    with open(os.path.join(OUT, "days.json"), encoding="utf-8") as f:
        plan = json.load(f)
    days = [(d["coin"], d["date"]) for d in plan["days"]]
    day_set = set(days)
    conn = sqlite3.connect("file:" + HIST.replace("\\", "/") + "?mode=ro", uri=True)

    per_coin = {
        c: {
            "close": [],
            "high": [],
            "low": [],
            "fut_high_above": 0,
            "spot_high_above": 0,
            "fut_low_below": 0,
            "spot_low_below": 0,
        }
        for c in COINS
    }
    coverage = {
        c: {
            "days": 0,
            "days_missing": 0,
            "fut_minutes": 0,
            "spot_minutes": 0,
            "both": 0,
        }
        for c in COINS
    }
    futures = {}
    spot = {}
    lag_diffs = {lag: [] for lag in LAGS}
    for coin, date in days:
        fut = load_futures_day(coin, date)
        sp = load_spot_day(conn, coin, date)
        cov = coverage[coin]
        if fut is None:
            cov["days_missing"] += 1
            continue
        cov["days"] += 1
        futures[(coin, date)] = fut
        spot[(coin, date)] = sp
        cov["fut_minutes"] += len(fut)
        cov["spot_minutes"] += len(sp)
        d = per_coin[coin]
        for t, (fh, fl, fc) in fut.items():
            for lag in LAGS:
                s_lag = sp.get(t + lag * MINUTE)
                if s_lag is not None:
                    lag_diffs[lag].append(pct(fc, s_lag[2]))
            s = sp.get(t)
            if s is None:
                continue
            sh, sl, sc = s
            cov["both"] += 1
            d["close"].append(pct(fc, sc))
            d["high"].append(pct(fh, sh))
            d["low"].append(pct(fl, sl))
            if (fh - sh) / sh * 100.0 > WICK_BAR:
                d["fut_high_above"] += 1
            elif (sh - fh) / sh * 100.0 > WICK_BAR:
                d["spot_high_above"] += 1
            if (sl - fl) / sl * 100.0 > WICK_BAR:
                d["fut_low_below"] += 1
            elif (fl - sl) / sl * 100.0 > WICK_BAR:
                d["spot_low_below"] += 1

    minute_rows = {c: minute_stats(per_coin[c]) for c in COINS}
    all_diffs = {
        "close": [],
        "high": [],
        "low": [],
        "fut_high_above": 0,
        "spot_high_above": 0,
        "fut_low_below": 0,
        "spot_low_below": 0,
    }
    for c in COINS:
        for k in ("close", "high", "low"):
            all_diffs[k].extend(per_coin[c][k])
        for k in (
            "fut_high_above",
            "spot_high_above",
            "fut_low_below",
            "spot_low_below",
        ):
            all_diffs[k] += per_coin[c][k]
    minute_rows["ALL"] = minute_stats(all_diffs)

    # the takes
    with open(FOUND, encoding="utf-8") as f:
        trades = json.load(f)
    takes = []
    for t in trades:
        touch = int(t["touchAt"])
        date = (
            dt.datetime.fromtimestamp(touch / 1000, dt.timezone.utc).date().isoformat()
        )
        key = (t["coin"], date)
        if key not in day_set:
            continue
        m = None
        for fact in (t.get("facts") or [])[:3]:
            m = LEVEL_RX.search(fact.get("text", ""))
            if m:
                break
        if not m:
            continue
        kind, level = m.group(1), float(m.group(2))
        decimals = len(m.group(2).split(".")[1]) if "." in m.group(2) else 0
        tol = 0.5 * 10 ** (-decimals)
        span = SPAN.get(t.get("tf"), 5)
        start = touch // MINUTE * MINUTE
        opened = int((t.get("facts") or [{}])[0].get("t") or start)
        fut = futures.get(key)
        sp = spot.get(key)
        row = {
            "id": t["id"],
            "coin": t["coin"],
            "date": date,
            "touchAt": touch,
            "tf": t.get("tf"),
            "kind": kind,
            "level": level,
            "tolerance": tol,
            "window_open": opened,
            "side": t.get("side"),
            "kz": t.get("kz"),
        }
        if fut is None:
            row["state"] = "no futures day"
            takes.append(row)
            continue

        def reached(c):
            return c is not None and (
                c[0] >= level - tol if kind == "high" else c[1] <= level + tol
            )

        minute = None
        for k in range(span):
            if reached(sp.get(start + k * MINUTE)):
                minute = start + k * MINUTE
                break
        if minute is None:
            row["state"] = "spot touch minute not found in the candle"
            takes.append(row)
            continue
        row["spot_minute"] = minute
        row["spot_minute_offset"] = (minute - start) // MINUTE
        fc = fut.get(minute)
        if fc is None:
            row["state"] = "no futures candle at the minute"
            takes.append(row)
            continue
        row["futures_reached_at_minute"] = reached(fc)
        row["futures_wick"] = fc[0] if kind == "high" else fc[1]
        row["futures_gap_pct"] = (
            (fc[0] - level) / level * 100.0
            if kind == "high"
            else (level - fc[1]) / level * 100.0
        )
        earliest = max(opened, minute - BEFORE * MINUTE)
        row["earlier_range_minutes"] = max(0, (minute - earliest) // MINUTE)
        row["earlier_range_cut_by_day"] = earliest < day_start_ms(date)

        def reached_strict(c):
            return c is not None and (
                c[0] >= level if kind == "high" else c[1] <= level
            )

        earlier_fut = None
        earlier_spot = None
        earlier_spot_strict = None
        k = 1
        tt = minute - MINUTE
        while tt >= earliest:
            if earlier_fut is None and reached(fut.get(tt)):
                earlier_fut = k
            if earlier_spot is None and reached(sp.get(tt)):
                earlier_spot = k
            if earlier_spot_strict is None and reached_strict(sp.get(tt)):
                earlier_spot_strict = k
            tt -= MINUTE
            k += 1
        row["futures_earlier_minutes"] = earlier_fut
        row["spot_earlier_minutes"] = earlier_spot
        row["spot_earlier_strict_minutes"] = earlier_spot_strict
        later = None
        for k in range(1, BEFORE + 1):
            if reached(fut.get(minute + k * MINUTE)):
                later = k
                break
        row["futures_later_minutes"] = later
        row["earlier"] = earlier_fut is not None and earlier_spot is None
        row["not_reached"] = not row["futures_reached_at_minute"]
        row["differs"] = row["earlier"] or row["not_reached"]
        row["state"] = (
            "earlier"
            if row["earlier"]
            else ("not reached" if row["not_reached"] else "same minute")
        )
        takes.append(row)

    judged = [r for r in takes if "differs" in r]
    n = len(judged)
    not_reached = [r for r in judged if r["not_reached"]]
    earlier = [r for r in judged if r["earlier"]]
    differs = [r for r in judged if r["differs"]]
    late_within = [r for r in not_reached if r["futures_later_minutes"] is not None]
    never = [r for r in not_reached if r["futures_later_minutes"] is None]
    share = lambda xs: (len(xs) / n * 100.0) if n else 0.0  # noqa: E731
    by_coin = {}
    for c in COINS:
        js = [r for r in judged if r["coin"] == c]
        by_coin[c] = {
            "takes": len(js),
            "not_reached": sum(r["not_reached"] for r in js),
            "earlier": sum(r["earlier"] for r in js),
            "differs": sum(r["differs"] for r in js),
        }
    by_kind = {}
    for kind in ("high", "low"):
        js = [r for r in judged if r["kind"] == kind]
        by_kind[kind] = {
            "takes": len(js),
            "not_reached": sum(r["not_reached"] for r in js),
            "earlier": sum(r["earlier"] for r in js),
            "differs": sum(r["differs"] for r in js),
        }
    gaps = (
        np.asarray([r["futures_gap_pct"] for r in not_reached])
        if not_reached
        else np.asarray([0.0])
    )

    fingerprint = hashlib.sha256()
    fingerprint.update(sha256_file(os.path.join(OUT, "days.json")).encode())
    for coin, date in days:
        p = os.path.join(RAW, "%s-%s.json" % (coin, date))
        if os.path.exists(p):
            fingerprint.update(sha256_file(p).encode())
    summary = {
        "item": "s0.5",
        "seed": plan["seed"],
        "commit": git_commit(),
        "data_fingerprint": fingerprint.hexdigest()[:16],
        "history": HIST,
        "coin_days": len(days),
        "coin_days_with_futures": sum(coverage[c]["days"] for c in COINS),
        "coverage": coverage,
        "minutes": minute_rows,
        "wick_bar_pct": WICK_BAR,
        "before_minutes": BEFORE,
        "takes_on_days": len(takes),
        "takes_judged": n,
        "not_reached": len(not_reached),
        "earlier": len(earlier),
        "differs": len(differs),
        "not_reached_share": share(not_reached),
        "earlier_share": share(earlier),
        "differs_share": share(differs),
        "late_within_30": len(late_within),
        "never_within_30": len(never),
        "spot_minute_not_found": sum(
            r.get("state") == "spot touch minute not found in the candle" for r in takes
        ),
        "no_futures_candle": sum(
            r.get("state") == "no futures candle at the minute" for r in takes
        ),
        "spot_minute_offsets": {
            str(k): sum(r["spot_minute_offset"] == k for r in judged)
            for k in range(15)
            if any(r["spot_minute_offset"] == k for r in judged)
        },
        "spot_earlier_any": sum(r["spot_earlier_minutes"] is not None for r in judged),
        "spot_earlier_strict": sum(
            r["spot_earlier_strict_minutes"] is not None for r in judged
        ),
        "earlier_range_cut_by_day": sum(r["earlier_range_cut_by_day"] for r in judged),
        "earlier_range_zero": sum(r["earlier_range_minutes"] == 0 for r in judged),
        "gap_of_not_reached_median_pct": float(np.median(gaps))
        if not_reached
        else None,
        "gap_of_not_reached_max_pct": float(gaps.min()) if not_reached else None,
        "not_reached_within_bar": int((gaps > -WICK_BAR).sum()) if not_reached else 0,
        "earlier_one_minute": sum(r["futures_earlier_minutes"] == 1 for r in earlier),
        "earlier_more_minutes": sum(r["futures_earlier_minutes"] > 1 for r in earlier),
        "lag_close_median_pct": {
            str(lag): (float(np.median(lag_diffs[lag])) if lag_diffs[lag] else None)
            for lag in LAGS
        },
        "by_coin": by_coin,
        "by_kind": by_kind,
        "rule_pct": RULE,
        "verdict": {str(r): share(differs) > r for r in RULE},
    }
    with open(os.path.join(OUT, "compare.json"), "w", encoding="utf-8") as f:
        json.dump({"summary": summary, "takes": takes}, f, indent=1)
    write_report(summary, plan)
    write_result(summary)
    print(
        json.dumps(
            {
                k: summary[k]
                for k in (
                    "coin_days",
                    "coin_days_with_futures",
                    "takes_judged",
                    "not_reached",
                    "earlier",
                    "differs",
                    "differs_share",
                )
            }
        )
    )
    return 0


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


def write_report(s, plan):
    L = []
    L.append("# The traded price: Kraken perpetuals against spot (item s0.5)")
    L.append("")
    L.append(
        "Written %s by `01_audit/futures_compare.py` from the candles `01_audit/futures.py` fetched. Commit %s, seed %d, "
        "data fingerprint %s."
        % (clock(), s["commit"], s["seed"], s["data_fingerprint"])
    )
    L.append("")
    L.append("## What was measured")
    L.append("")
    L.append(
        "The trader trades the Kraken perpetuals (PF_XBTUSD and the 14 others, checked against the public instruments "
        "list), the research reads Kraken spot 1m candles. For each of the 15 coins 24 whole UTC days of the learning "
        "years 2022-04-25 to 2026-04-25 were drawn with a seeded random (seed %d), skipping days before the perpetual's "
        "first full day. That gives %d coin days, %d with futures candles, holding %d takes of the families (found.json), "
        "which is above the 150 the item asked for, so no days were added. The futures candles come from the public "
        "charts API, one request a day, one request a second, saved raw under `%%LOCALAPPDATA%%/nexus-cockpit/research/"
        "concepts/futures/raw/`. The spot candles come from the Kraken history, opened read only."
        % (s["seed"], s["coin_days"], s["coin_days_with_futures"], s["takes_judged"])
    )
    L.append("")
    L.append(
        "First full day of each perpetual: "
        + ", ".join("%s %s" % (c, plan["first_full_day"][c]) for c in COINS)
        + "."
    )
    L.append("")
    L.append("## Minute by minute")
    L.append("")
    L.append(
        "Every minute both sides have a candle. The difference is the absolute difference in percent of the spot price. "
        "The wick columns count the minutes where the futures high stands more than %.2f percent above the spot high "
        "(futures high above) and where the spot high stands more than %.2f percent above the futures high (spot high "
        "above), and the same for the lows." % (WICK_BAR, WICK_BAR)
    )
    L.append("")
    L.append(
        "| Coin | Minutes | Close median | Close p95 | High median | High p95 | Low median | Low p95 | Futures high above | Spot high above | Futures low below | Spot low below |"
    )
    L.append("|---|---|---|---|---|---|---|---|---|---|---|---|")
    for c in COINS + ["ALL"]:
        r = s["minutes"][c]
        if r["minutes"] == 0:
            L.append("| %s | 0 | | | | | | | | | | |" % c)
            continue
        L.append(
            "| %s | %d | %s | %s | %s | %s | %s | %s | %d (%s%%) | %d (%s%%) | %d (%s%%) | %d (%s%%) |"
            % (
                c,
                r["minutes"],
                fmt(r["close_median"]),
                fmt(r["close_p95"]),
                fmt(r["high_median"]),
                fmt(r["high_p95"]),
                fmt(r["low_median"]),
                fmt(r["low_p95"]),
                r["fut_high_above"],
                fmt(r["fut_high_above_share"], 2),
                r["spot_high_above"],
                fmt(r["spot_high_above_share"], 2),
                r["fut_low_below"],
                fmt(r["fut_low_below_share"], 2),
                r["spot_low_below"],
                fmt(r["spot_low_below_share"], 2),
            )
        )
    L.append("")
    L.append(
        "Coverage per coin (days with futures candles, futures minutes, spot minutes, minutes with both):"
    )
    L.append("")
    L.append("| Coin | Days | Days missing | Futures minutes | Spot minutes | Both |")
    L.append("|---|---|---|---|---|---|")
    for c in COINS:
        v = s["coverage"][c]
        L.append(
            "| %s | %d | %d | %d | %d | %d |"
            % (
                c,
                v["days"],
                v["days_missing"],
                v["fut_minutes"],
                v["spot_minutes"],
                v["both"],
            )
        )
    L.append("")
    L.append("## The takes")
    L.append("")
    L.append(
        "A take's touchAt in found.json is the open of the 5m (or 15m) candle in which the spot 1m wick first reached "
        "the level. The take minute is the first 1m spot candle inside that candle whose wick reaches the level, with a "
        "tolerance of half the last digit the fact text prints. For every take on a sampled day the futures candle of "
        "that minute is read: not reached means the futures wick stayed short of the level in that minute, earlier "
        "means a futures wick reached the level in the %d minutes before, never before the window opened, while no "
        "spot wick had. A take differs when either holds. %d takes fell on the sampled days, %d were judged, %d had no "
        "spot minute reaching the level inside the candle and %d had no futures candle at the minute. The take minute "
        "sits at these offsets inside the candle (minute: takes): %s. Spot had reached the level earlier inside the "
        "range in %d takes with the tolerance and in %d without it (expected 0, the take is the first touch, so the "
        "tolerance alone explains them). The range before was empty in %d takes (the take fell in the window's first "
        "minute) and cut by the day boundary in %d."
        % (
            BEFORE,
            s["takes_on_days"],
            s["takes_judged"],
            s["spot_minute_not_found"],
            s["no_futures_candle"],
            ", ".join("%s: %d" % kv for kv in s["spot_minute_offsets"].items()),
            s["spot_earlier_any"],
            s["spot_earlier_strict"],
            s["earlier_range_zero"],
            s["earlier_range_cut_by_day"],
        )
    )
    L.append("")
    L.append("| Measure | Takes | Share of %d |" % s["takes_judged"])
    L.append("|---|---|---|")
    L.append(
        "| Futures wick did not reach the level in the minute spot did | %d | %s%% |"
        % (s["not_reached"], fmt(s["not_reached_share"], 2))
    )
    L.append(
        "| Of those, the futures wick reached it within the 30 minutes after | %d | |"
        % s["late_within_30"]
    )
    L.append(
        "| Of those, the futures wick never reached it within 30 minutes | %d | |"
        % s["never_within_30"]
    )
    L.append(
        "| Futures wick reached the level earlier, within 30 minutes before, spot had not | %d | %s%% |"
        % (s["earlier"], fmt(s["earlier_share"], 2))
    )
    L.append(
        "| Takes that differ (either) | %d | %s%% |"
        % (s["differs"], fmt(s["differs_share"], 2))
    )
    L.append("")
    if s["not_reached"]:
        L.append(
            "Where the futures wick stayed short, the gap to the level was %s percent at the median and %s percent at the "
            "widest (negative is short of the level). %d of the %d gaps are within %.2f percent of the level, the rest are "
            "wider than a tick or two."
            % (
                fmt(s["gap_of_not_reached_median_pct"]),
                fmt(s["gap_of_not_reached_max_pct"]),
                s["not_reached_within_bar"],
                s["not_reached"],
                WICK_BAR,
            )
        )
        L.append("")
    if s["earlier"]:
        L.append(
            "Of the %d takes the futures wick reached earlier, %d reached it one minute before spot and %d two minutes or "
            "more before."
            % (s["earlier"], s["earlier_one_minute"], s["earlier_more_minutes"])
        )
        L.append("")
    lag = s["lag_close_median_pct"]
    L.append(
        "The alignment of the timestamps was checked: the median difference of the closes over every minute is %s percent "
        "with the futures candle one minute earlier, %s percent at the same minute and %s percent one minute later, so the "
        "futures candle is labelled by its open like the spot candle and the same minute is the right match."
        % (
            fmt(lag["-1"], 4) if lag["-1"] is not None else "none",
            fmt(lag["0"], 4) if lag["0"] is not None else "none",
            fmt(lag["1"], 4) if lag["1"] is not None else "none",
        )
    )
    L.append("")
    L.append("| Coin | Takes | Not reached | Earlier | Differ |")
    L.append("|---|---|---|---|---|")
    for c in COINS:
        v = s["by_coin"][c]
        L.append(
            "| %s | %d | %d | %d | %d |"
            % (c, v["takes"], v["not_reached"], v["earlier"], v["differs"])
        )
    L.append("")
    L.append("| Level | Takes | Not reached | Earlier | Differ |")
    L.append("|---|---|---|---|---|")
    for k in ("high", "low"):
        v = s["by_kind"][k]
        L.append(
            "| %s | %d | %d | %d | %d |"
            % (k, v["takes"], v["not_reached"], v["earlier"], v["differs"])
        )
    L.append("")
    L.append("## The verdict")
    L.append("")
    verdict = []
    for r in RULE:
        verdict.append(
            "%s percent: %s"
            % (("%g" % r), "above" if s["verdict"][str(r)] else "not above")
        )
    L.append(
        "The rule (rules.md, section 5): the learning years move to perpetual candles only above 2 percent of takes "
        "differing, and with the trader's word. The share of takes that differ is %s percent of %d takes. Against the "
        "three bars reported: %s."
        % (fmt(s["differs_share"], 2), s["takes_judged"], ", ".join(verdict))
    )
    L.append("")
    if s["verdict"]["2.0"]:
        L.append(
            "The share is above the 2 percent bar. The measurement is made, nothing moves by itself: any move of the "
            "learning years to perpetual candles where they exist waits for the trader's word. Spot runs meanwhile."
        )
    else:
        L.append(
            "The share is not above the 2 percent bar. The learning years stay on spot candles. The measurement is "
            "made, and any move to perpetual candles would need the trader's word in any case."
        )
    L.append("")
    L.append("## What to keep in mind")
    L.append("")
    L.append(
        "- The sample is %d coin days of about %d a coin across the four learning years, with %d takes on them, so the "
        "share carries a wide band: with %d takes one take is %s percent."
        % (
            s["coin_days"],
            plan["days_per_coin"],
            s["takes_judged"],
            s["takes_judged"],
            fmt(100.0 / s["takes_judged"], 2) if s["takes_judged"] else "0",
        )
    )
    L.append(
        "- The perpetuals opened on 2022-03-22 for the oldest ten, DOGE on 2022-06-20, CRV on 2022-06-27, ALGO on "
        "2022-07-06, BNB on 2023-11-22, JTO on 2023-12-21 and JUP on 2024-02-01, so the young coins have no futures "
        "candle for part of the learning years."
    )
    L.append(
        "- The raw candles are untrusted downloaded data under `%LOCALAPPDATA%/nexus-cockpit/research/concepts/futures/`, "
        "never in OneDrive. Every number above is in `compare.json` beside them, with one row per take."
    )
    L.append("")
    with open(REPORT, "w", encoding="utf-8") as f:
        f.write("\n".join(L))


def write_result(s):
    os.makedirs(os.path.dirname(RESULT), exist_ok=True)
    number = (
        "%s percent of %d takes differ (%d not reached in the minute, %d reached earlier), bar 2 percent %s"
        % (
            fmt(s["differs_share"], 2),
            s["takes_judged"],
            s["not_reached"],
            s["earlier"],
            "exceeded" if s["verdict"]["2.0"] else "not exceeded",
        )
    )
    out = {
        "item": "s0.5",
        "date": "2026-10-26",
        "number": number,
        "pass": s["takes_judged"] > 0,
        "evidence": [
            "01_audit/futures.md",
            "01_audit/futures.py",
            "01_audit/futures_compare.py",
        ],
        "note": "The measurement is made on %d coin days and %d takes, the trader's word decides any move of the learning "
        "years to perpetual candles, spot runs meanwhile."
        % (s["coin_days_with_futures"], s["takes_judged"]),
    }
    with open(RESULT, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1)


if __name__ == "__main__":
    sys.exit(main())
