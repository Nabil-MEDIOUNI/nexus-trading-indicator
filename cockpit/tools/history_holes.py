"""The holes of the 1m history, per coin and year (FULL_RUN_PROMPT.md section 2, point 11: the data check of the first phase
measures the holes of every coin and year before any search reads them).

Kraken writes a candle only for a minute that traded (server/kraken_history.py). So a minute is one of three kinds:
  a candle      the minute traded
  quiet         no candle, inside a range the `span` table says is covered: a real minute without a trade
  a hole        outside every covered range: not known, never a quiet market
For each coin and UTC year, from the coin's first covered minute to the end given: the minutes, the candles, the quiet
minutes, the holes, the longest quiet run inside a covered range and the number of quiet runs of an hour or more (a long quiet
run on a liquid coin is a sign the archive covers minutes it does not hold). And the numbers of the exchange's silences
(rules.md 2026-10-31 13:30 and 22:00 points 3 and 5): the count and minutes of the coin's quiet runs of 15 minutes or more
(for BTC the 115 of finding F1), and of the stretches of 3 to 14 minutes with BTC and ETH both silent that the coin is
silent through too.

The history is opened read only. Writes %LOCALAPPDATA%/nexus-trading-indicator/data-check/history-holes.json and prints the table.
Run: python cockpit/tools/history_holes.py [--to 2026-10-26]
"""

import argparse
import calendar
import json
import os
import sqlite3
import sys
import time

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server")
)
import data_home  # noqa: E402
import silences  # noqa: E402

MIN = 60000
HOUR_RUN = 60  # minutes: a quiet run this long or longer is counted
SILENCE_RUN = silences.MIN_RUN  # 15 minutes, rules.md 2026-10-31 13:30


def exchange_short_silences(db, to):
    """The stretches of 3 to 14 minutes in which BTC and ETH both have no candle, inside the ranges both coins cover
    (server/silences.py silences_of_both, the ones it does not give for 15 minutes of BTC alone), as [a, b] open times."""

    def spans(coin):
        return [[a, min(b, to)] for a, b in merged_spans(db, coin) if a < to]

    q = "SELECT t FROM m1 WHERE pair = ? AND t >= ? AND t < ? ORDER BY t"
    out = []
    for a1, b1 in spans("BTC"):
        for a2, b2 in spans("ETH"):
            a, b = max(a1, a2), min(b1, b2)
            if b <= a:
                continue
            btc = [t for (t,) in db.execute(q, ("BTC", a, b))]
            eth = [t for (t,) in db.execute(q, ("ETH", a, b))]
            for s, z in silences.silences_of_both(btc, eth, a, b):
                if (z - s) // MIN + 1 < SILENCE_RUN:
                    out.append([s, z])
    return out


def open_ro(path):
    return sqlite3.connect("file:" + path.replace(os.sep, "/") + "?mode=ro", uri=True)


def merged_spans(db, coin):
    out = []
    for a, b in db.execute(
        "SELECT t0, t1 FROM span WHERE pair = ? ORDER BY t0", (coin,)
    ):
        if out and a <= out[-1][1]:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


def year_start(y):
    return calendar.timegm((y, 1, 1, 0, 0, 0)) * 1000


def clip(a, b, lo, hi):
    return max(0, min(b, hi) - max(a, lo))


def coin_years(db, coin, to, short=()):
    """The table rows of one coin. Spans are [t0, t1) open times. A quiet run is a stretch of minutes inside one covered
    range with no candle, counted in the year it starts. silences15 and its minutes: the coin's quiet runs of 15 minutes or
    more (for BTC the exchange's silences of F1). bothSilent3to14 and its minutes: the stretches of short (3 to 14 minutes
    with BTC and ETH both silent) the coin is covered and silent through too."""
    spans = [[a, min(b, to)] for a, b in merged_spans(db, coin) if a < to]
    if not spans:
        return []
    first = spans[0][0]
    years = range(
        time.gmtime(first / 1000).tm_year, time.gmtime((to - 1) / 1000).tm_year + 1
    )
    rows = {}
    for y in years:
        lo, hi = max(first, year_start(y)), min(to, year_start(y + 1))
        minutes = (hi - lo) // MIN
        covered = sum(clip(a, b, lo, hi) for a, b in spans) // MIN
        candles = 0
        for a, b in spans:
            a2, b2 = max(a, lo), min(b, hi)
            if b2 > a2:
                candles += db.execute(
                    "SELECT COUNT(*) FROM m1 WHERE pair = ? AND t >= ? AND t < ?",
                    (coin, a2, b2),
                ).fetchone()[0]
        rows[y] = {
            "coin": coin,
            "year": y,
            "minutes": minutes,
            "candles": candles,
            "quiet": covered - candles,
            "holes": minutes - covered,
            "longestQuiet": 0,
            "quietRunsOfAnHour": 0,
            "silences15": 0,
            "silences15Minutes": 0,
            "bothSilent3to14": 0,
            "bothSilent3to14Minutes": 0,
        }

    def count_run(prev, t):
        run = (t - prev) // MIN - 1
        r = rows.get(time.gmtime((prev + MIN) / 1000).tm_year)
        if run > 0 and r:
            r["longestQuiet"] = max(r["longestQuiet"], run)
            if run >= HOUR_RUN:
                r["quietRunsOfAnHour"] += 1
            if run >= SILENCE_RUN:
                r["silences15"] += 1
                r["silences15Minutes"] += run

    for a, b in short:
        r = rows.get(time.gmtime(a / 1000).tm_year)
        covered = any(s <= a and b < e for s, e in spans)
        if not r or not covered:
            continue
        (n,) = db.execute(
            "SELECT COUNT(*) FROM m1 WHERE pair = ? AND t >= ? AND t <= ?", (coin, a, b)
        ).fetchone()
        if n == 0:
            r["bothSilent3to14"] += 1
            r["bothSilent3to14Minutes"] += (b - a) // MIN + 1

    q = "SELECT t FROM m1 WHERE pair = ? AND t >= ? AND t < ? ORDER BY t"
    for a, b in spans:
        prev = (
            a - MIN
        )  # the minute before the range: a run may start at the range's first minute
        for (t,) in db.execute(q, (coin, a, b)):
            count_run(prev, t)
            prev = t
        count_run(prev, b)
    return [rows[y] for y in years]


def measure(db_path, to):
    db = open_ro(db_path)
    coins = [c for (c,) in db.execute("SELECT DISTINCT pair FROM span ORDER BY pair")]
    short = exchange_short_silences(db, to)
    out = []
    for c in coins:
        out.extend(coin_years(db, c, to, short))
    db.close()
    return out


def table(rows):
    head = (
        "| Coin | Year | Minutes | Candles | Quiet | Holes | Holes % | Longest quiet | Quiet runs of 1h+ |"
        " Silences of 15m+ (minutes) | BTC and ETH silent 3 to 14m (minutes) |"
    )
    lines = [head, "|---|---|---|---|---|---|---|---|---|---|---|"]
    for r in rows:
        pct = 100 * r["holes"] / r["minutes"] if r["minutes"] else 0
        lines.append(
            f"| {r['coin']} | {r['year']} | {r['minutes']} | {r['candles']} | {r['quiet']} | {r['holes']} | {pct:.2f} |"
            f" {r['longestQuiet']} | {r['quietRunsOfAnHour']} | {r['silences15']} ({r['silences15Minutes']}) |"
            f" {r['bothSilent3to14']} ({r['bothSilent3to14Minutes']}) |"
        )
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--to", default="2026-10-26", help="the end, a UTC day (exclusive)")
    ap.add_argument("--db", default=data_home.history_db())
    a = ap.parse_args()
    to = calendar.timegm(time.strptime(a.to, "%Y-%m-%d")) * 1000
    started = time.time()
    rows = measure(a.db, to)
    out_dir = data_home.data_home("data-check")
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "history-holes.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "to": a.to,
                "db": a.db,
                "rows": rows,
                "seconds": round(time.time() - started),
            },
            f,
            indent=1,
        )
    print(table(rows))


if __name__ == "__main__":
    main()
