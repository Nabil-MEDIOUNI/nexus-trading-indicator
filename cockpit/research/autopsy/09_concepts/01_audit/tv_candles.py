# Kraken against TradingView candles, item s1.4 of the killzone research (09_concepts/00_program.md, stage 1).
#
# What it does: reads every TradingView capture (the JSON files tools/tv-capture.js writes, searched through the folder and
# its subfolders) and compares each candle of the chart series and of the higher timeframe series ("htf": 60, 240, D, W)
# with the Kraken history's candle of the same timeframe and the same open time, READ ONLY. The Kraken candle comes from
# the agg table (tf names 5m, 15m, 1h, 4h, 1d, 1w, 1M) or, when agg has none, it is built from the m1 minutes of the
# candle's span. A 1 minute chart is compared with m1 directly. Open, high, low and close must be equal to the tick.
# The capture's last candle is skipped as forming when its close time lies after the capture time. A candle Kraken does
# not have at all is counted apart as missing, never as a difference.
# Per capture and series it reports the candles compared, the candles agreeing, every differing candle with both values
# and the share, and the UTC days the capture covers.
# It also draws the twenty random days of the item (seed 20261026): 18 UTC days of the learning years 2022-04-25 to
# 2026-04-25, one day in 2019 and one in 2020, each with a coin that existed on that day (BTC or ETH for 2019 and 2020)
# and a timeframe (15m or 1H), with the capture command and the Bar Replay date.
#
# How to run (about 20 seconds on the 13 fixtures, no queue needed):
#   python -I cockpit/research/autopsy/09_concepts/01_audit/tv_candles.py [folder] [--json out.json] [--md out.md]
# The folder defaults to cockpit/tests/fixtures/tv (the captures of 2026-09 and 2026-10). Tonight's captures go to
# %LOCALAPPDATA%/nexus-cockpit/research/concepts/tv/<day>/ and are read with that folder as the argument.
# Options: --history (the sqlite path, default %LOCALAPPDATA%/nexus-cockpit/kraken-history.sqlite).
#
# What it writes:
#   %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/tv_candles.json   every number and every differing candle
#   cockpit/research/autopsy/09_concepts/01_audit/tv_candles.md             the report

import argparse
import datetime as dt
import glob
import json
import os
import random
import sqlite3
import subprocess
import time
from zoneinfo import ZoneInfo

SEED = 20261026
MINUTE = 60_000
DAY = 86_400_000
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", "..", "..", ".."))
LOCAL = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
CONCEPTS = os.path.join(LOCAL, "nexus-cockpit", "research", "concepts")
DEFAULT_HISTORY = os.path.join(LOCAL, "nexus-cockpit", "kraken-history.sqlite")
DEFAULT_FOLDER = os.path.join(REPO, "cockpit", "tests", "fixtures", "tv")
DEFAULT_JSON = os.path.join(CONCEPTS, "audit", "tv_candles.json")
DEFAULT_MD = os.path.join(HERE, "tv_candles.md")
TV_OUT = os.path.join(CONCEPTS, "tv")

# TradingView resolution to the Kraken agg name and the candle's minutes. "1" reads m1 directly.
TF = {
    "1": ("1m", 1),
    "5": ("5m", 5),
    "15": ("15m", 15),
    "60": ("1h", 60),
    "240": ("4h", 240),
    "D": ("1d", 1440),
    "1D": ("1d", 1440),
    "W": ("1w", 10080),
    "1W": ("1w", 10080),
    "M": ("1M", 43200),
    "1M": ("1M", 43200),
}
FIELDS = ["open", "high", "low", "close"]

# The twenty days: the coins allowed, the learning years, the timeframes.
COINS = ["BTC", "ETH", "SOL", "XRP", "LTC", "ADA", "DOGE", "LINK", "ATOM"]
OLD_COINS = ["BTC", "ETH"]
LEARNING = ("2022-04-25", "2026-04-25")
OLD_YEARS = [2019, 2020]
# The data sets of rules.md section 5, for the distinct count. The years before 2019 are outside the research.
SETS = [
    ("before 2019", "2013-01-01", "2018-12-31"),
    ("exam", "2019-01-01", "2020-06-30"),
    ("validation", "2020-07-01", "2022-04-24"),
    ("learning", "2022-04-25", "2026-04-25"),
    ("used up", "2026-04-26", "2026-10-25"),
    ("new weeks", "2026-10-26", "2099-12-31"),
]
TFS = ["15", "60"]
MAX_LISTED = 200  # differing candles listed per series in the markdown, the rest counted (all of them in the json)
MAX_DAYS_LISTED = 70

BERLIN = ZoneInfo("Europe/Berlin")
NEW_YORK = ZoneInfo("America/New_York")


def day_of(ms):
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).strftime("%Y-%m-%d")


def stamp(ms):
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).strftime(
        "%Y-%m-%d %H:%M"
    )


def ms_of(day):
    return int(
        dt.datetime.strptime(day, "%Y-%m-%d")
        .replace(tzinfo=dt.timezone.utc)
        .timestamp()
        * 1000
    )


def equal(a, b):
    return abs(a - b) <= 1e-9 * max(1.0, abs(a))


def fmt(x):
    return format(x, ".10g")


def open_history(path):
    return sqlite3.connect("file:" + path + "?mode=ro", uri=True)


def agg_rows(con, coin, tf, t0, t1):
    if tf == "1m":
        sql = "select t, o, h, l, c from m1 where pair = ? and t between ? and ?"
        return {r[0]: r[1:] for r in con.execute(sql, (coin, t0, t1))}
    sql = (
        "select t, o, h, l, c from agg where pair = ? and tf = ? and t between ? and ?"
    )
    return {r[0]: r[1:] for r in con.execute(sql, (coin, tf, t0, t1))}


def from_m1(con, coin, t, minutes):
    sql = "select o, h, l, c from m1 where pair = ? and t >= ? and t < ? order by t"
    rows = con.execute(sql, (coin, t, t + minutes * MINUTE)).fetchall()
    if not rows:
        return None
    return (rows[0][0], max(r[1] for r in rows), min(r[2] for r in rows), rows[-1][3])


def compare_series(con, coin, resolution, candles, captured_ms):
    tf, minutes = TF[str(resolution)]
    out = {
        "resolution": str(resolution),
        "tf": tf,
        "candles": len(candles),
        "compared": 0,
        "agreeing": 0,
        "differing": 0,
        "missing": 0,
        "forming": 0,
        "built_from_m1": 0,
        "share_differing": None,
        "first": None,
        "last": None,
        "days": [],
        "differences": [],
        "missing_times": [],
        "_compared": [],
    }
    if not candles:
        return out
    times = [c[0] for c in candles]
    out["first"], out["last"] = stamp(min(times)), stamp(max(times))
    out["days"] = sorted({day_of(t) for t in times})
    kraken = agg_rows(con, coin, tf, min(times), max(times))
    for c in candles:
        t = c[0]
        if captured_ms is not None and t + minutes * MINUTE > captured_ms:
            out["forming"] += 1
            continue
        row = kraken.get(t)
        if row is None and tf != "1m":
            row = from_m1(con, coin, t, minutes)
            if row is not None:
                out["built_from_m1"] += 1
        if row is None:
            out["missing"] += 1
            out["missing_times"].append(stamp(t))
            continue
        out["compared"] += 1
        out["_compared"].append(t)
        fields = [f for f, a, b in zip(FIELDS, c[1:5], row) if not equal(a, b)]
        if not fields:
            out["agreeing"] += 1
            continue
        out["differing"] += 1
        out["differences"].append(
            {
                "t": t,
                "time": stamp(t),
                "fields": fields,
                "tradingview": [c[1], c[2], c[3], c[4]],
                "kraken": list(row),
            }
        )
    if out["compared"]:
        out["share_differing"] = out["differing"] / out["compared"]
    return out


def compare_capture(con, path):
    cap = json.load(open(path, encoding="utf-8"))
    symbol = cap.get("symbol", "")
    coin = symbol.split(":")[-1].replace("USD", "")
    captured = cap.get("capturedAt")
    captured_ms = None
    if captured:
        captured_ms = int(
            dt.datetime.fromisoformat(captured.replace("Z", "+00:00")).timestamp()
            * 1000
        )
    series = {
        "chart": compare_series(
            con, coin, cap.get("resolution"), cap.get("candles", []), captured_ms
        )
    }
    for k, candles in (cap.get("htf") or {}).items():
        if str(k) in TF:
            series["htf " + str(k)] = compare_series(con, coin, k, candles, captured_ms)
    return {
        "file": os.path.relpath(path, REPO).replace("\\", "/")
        if path.startswith(REPO)
        else path,
        "symbol": symbol,
        "coin": coin,
        "resolution": str(cap.get("resolution")),
        "capturedAt": captured,
        "series": series,
    }


def first_minutes(con):
    return {
        r[0]: r[1] for r in con.execute("select pair, min(t) from m1 group by pair")
    }


def twenty_days(first):
    # The draws in a fixed order: the 18 learning days, the 2019 day, the 2020 day, then coin and timeframe per row.
    rng = random.Random(SEED)
    start, end = ms_of(LEARNING[0]), ms_of(LEARNING[1])
    span = (end - start) // DAY + 1
    days = sorted(start + i * DAY for i in rng.sample(range(span), 18))
    for year in OLD_YEARS:
        y0, y1 = ms_of(f"{year}-01-01"), ms_of(f"{year}-12-31")
        days.append(y0 + rng.randrange((y1 - y0) // DAY + 1) * DAY)
    days.sort()
    rows = []
    for t in days:
        day = day_of(t)
        old = int(day[:4]) in OLD_YEARS
        allowed = [
            c
            for c in (OLD_COINS if old else COINS)
            if first.get(c) is not None and first[c] <= t
        ]
        coin = rng.choice(allowed)
        tf = rng.choice(TFS)
        replay = t + DAY
        rows.append(
            {
                "day": day,
                "set": "exam" if old else "learning",
                "coin": coin,
                "pair": coin + "USD",
                "tf": tf,
                "tf_name": TF[tf][0],
                "out": os.path.join(TV_OUT, day),
                "command": f"node cockpit/tools/tv-capture.js --symbol KRAKEN:{coin}USD --tf {tf} --out {os.path.join(TV_OUT, day)}",
                "replay_utc": stamp(replay),
                "replay_berlin": dt.datetime.fromtimestamp(
                    replay / 1000, BERLIN
                ).strftime("%Y-%m-%d %H:%M"),
                "replay_new_york": dt.datetime.fromtimestamp(
                    replay / 1000, NEW_YORK
                ).strftime("%Y-%m-%d %H:%M"),
            }
        )
    return rows


def set_of(t):
    for name, a, b in SETS:
        if ms_of(a) <= t <= ms_of(b) + DAY - 1:
            return name
    return "outside"


def distinct(caps):
    # The same candle sits in several captures (the 1H series travels with every chart, the chart of one capture is the
    # htf series of another). Here every coin, timeframe and open time counts once, split by data set and timeframe,
    # and the open times where more than one coin differs are listed (a shared event, not a coin's own candle).
    seen = {}
    detail = {}
    for cap in caps:
        for s in cap["series"].values():
            for t in s["_compared"]:
                seen.setdefault((cap["coin"], s["tf"], t), False)
            for d in s["differences"]:
                seen[(cap["coin"], s["tf"], d["t"])] = True
                detail[(cap["coin"], s["tf"], d["t"])] = d
    by_set = {}
    by_tf = {}
    for (coin, tf, t), diff in seen.items():
        for table, key in ((by_set, set_of(t)), (by_tf, tf)):
            row = table.setdefault(key, {"compared": 0, "differing": 0})
            row["compared"] += 1
            row["differing"] += int(diff)
    for table in (by_set, by_tf):
        for row in table.values():
            row["share_differing"] = (
                row["differing"] / row["compared"] if row["compared"] else None
            )
    shared = {}
    for coin, tf, t in detail:
        shared.setdefault((tf, t), []).append(coin)
    shared_rows = [
        {"tf": tf, "time": stamp(t), "coins": sorted(coins)}
        for (tf, t), coins in sorted(shared.items())
        if len(coins) > 1
    ]
    n = len(seen)
    d = sum(seen.values())
    return {
        "compared": n,
        "agreeing": n - d,
        "differing": d,
        "share_agreeing": (n - d) / n if n else None,
        "share_differing": d / n if n else None,
        "by_set": {k: by_set[k] for k, _a, _b in SETS if k in by_set},
        "by_tf": by_tf,
        "shared_times": shared_rows,
    }


def git_commit():
    try:
        return subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=REPO,
            capture_output=True,
            text=True,
            timeout=20,
        ).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return "unknown"


def pct(x):
    return "none" if x is None else f"{100 * x:.2f} percent"


def write_md(path, result):
    caps = result["captures"]
    tot = result["totals"]
    lines = [
        "# Kraken against TradingView candles (s1.4)",
        "",
        f"Written {result['written']} from the captures under `{result['folder']}` against "
        f"`{result['history']}` (size {result['history_size']}, mtime {result['history_mtime']}), read only. "
        f"Commit {result['commit']}, seed {SEED}. Every candle of a capture's chart series and of its higher timeframe "
        "series is compared with the Kraken candle of the same timeframe and open time: open, high, low and close "
        "equal to the tick. The capture's forming candle (its close time after the capture time) is skipped. A candle "
        "Kraken has no row for in agg is built from its m1 minutes. A candle Kraken does not have at all is missing, "
        "counted apart. Times are UTC.",
        "",
        "## The result",
        "",
        f"{tot['captures']} captures, {tot['series']} series, {tot['compared']} candles compared, "
        f"{tot['agreeing']} agreeing ({pct(tot['share_agreeing'])}), {tot['differing']} differing "
        f"({pct(tot['share_differing'])}), {tot['missing']} missing in Kraken, {tot['forming']} forming skipped, "
        f"{tot['built_from_m1']} built from m1.",
        "",
        "| Capture | Series | Timeframe | Candles | Compared | Agreeing | Differing | Share differing | Missing | Forming | Days | From | To |",
        "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for cap in caps:
        for name, s in cap["series"].items():
            lines.append(
                f"| {os.path.basename(cap['file'])} | {name} | {s['tf']} | {s['candles']} | {s['compared']} | "
                f"{s['agreeing']} | {s['differing']} | {pct(s['share_differing'])} | {s['missing']} | {s['forming']} | "
                f"{len(s['days'])} | {s['first']} | {s['last']} |"
            )
    dis = result["distinct"]
    lines += [
        "",
        "## The distinct candles",
        "",
        "The same candle sits in several captures (the 1H series travels with every chart of a coin, and the chart of "
        "one capture is a higher timeframe series of another), so here every coin, timeframe and open time counts once. "
        f"{dis['compared']} distinct candles, {dis['agreeing']} agreeing ({pct(dis['share_agreeing'])}), "
        f"{dis['differing']} differing ({pct(dis['share_differing'])}).",
        "",
        "| Data set | Distinct candles | Differing | Share |",
        "|---|---|---|---|",
    ]
    for k, r in dis["by_set"].items():
        lines.append(
            f"| {k} | {r['compared']} | {r['differing']} | {pct(r['share_differing'])} |"
        )
    lines += [
        "",
        "| Timeframe | Distinct candles | Differing | Share |",
        "|---|---|---|---|",
    ]
    for k in ["1m", "5m", "15m", "1h", "4h", "1d", "1w", "1M"]:
        if k in dis["by_tf"]:
            r = dis["by_tf"][k]
            lines.append(
                f"| {k} | {r['compared']} | {r['differing']} | {pct(r['share_differing'])} |"
            )
    if dis["shared_times"]:
        lines += [
            "",
            f"Open times where more than one coin differs ({len(dis['shared_times'])}), a shared event rather than one "
            "coin's candle: "
            + ", ".join(
                f"{r['tf']} {r['time']} ({', '.join(r['coins'])})"
                for r in dis["shared_times"]
            )
            + ".",
        ]
    if os.path.normcase(os.path.abspath(result["folder"])) == os.path.normcase(
        DEFAULT_FOLDER
    ):
        lines += [
            "",
            "## The reading of the 2026 captures (2026-10-26)",
            "",
            "The chart series of the 15m and 5m captures of 2026-08 to 2026-10 agree candle for candle (15m 0 differing, "
            "5m 3 of 12,201 distinct, 1m 9 of 8,245 on 2026-09-24 and 2026-09-25). The differences sit on the higher "
            "timeframes and in the old years: before 2019 the Kraken archive holds decimal slips (a Weekly high of 4000 "
            "against TradingView's 400 on 2013-11-04, a Daily high of 3484 against 348 on 2013-11-07), outside every "
            "set of the research. In the learning years 30 of 35,898 distinct candles differ, none of them on the 15m or "
            "the 1H, 17 of them 4H and Daily candles of 2024-01 and 2024-02 (BTC 2024-01-22 Daily low 39414.8 against "
            "39410.9), a wick TradingView and the Kraken history read differently. The shared hours of 2026-05 and 2026-06 (ALGO, ATOM, BTC and JTO "
            "at the same open times) are in the used up months. The memory of the project holds the same finding: rare "
            "minutes differ and Kraken's API is the truth, checked live before any change to the history. The twenty "
            "random days below are the honest test on the 15m and 1H the setups trade.",
        ]
    lines += ["", "## The days each capture covers", ""]
    for cap in caps:
        s = cap["series"]["chart"]
        n = len(s["days"])
        if n == 0:
            lines.append(f"- {os.path.basename(cap['file'])}: no candles")
        elif n <= MAX_DAYS_LISTED:
            lines.append(
                f"- {os.path.basename(cap['file'])} (chart series, {n} days): {', '.join(s['days'])}"
            )
        else:
            lines.append(
                f"- {os.path.basename(cap['file'])} (chart series, {n} days): from {s['days'][0]} to {s['days'][-1]}, "
                "the full list in the json"
            )
        for name, h in cap["series"].items():
            if name != "chart" and h["days"]:
                lines.append(
                    f"  - {name}: {len(h['days'])} days from {h['days'][0]} to {h['days'][-1]}"
                )
    lines += ["", "## Every differing candle", ""]
    any_diff = False
    for cap in caps:
        for name, s in cap["series"].items():
            if not s["differences"]:
                continue
            any_diff = True
            lines += [
                f"### {os.path.basename(cap['file'])}, {name} ({s['tf']}): {s['differing']} of {s['compared']} "
                f"({pct(s['share_differing'])})",
                "",
                "| Open time | Fields | TradingView open, high, low, close | Kraken open, high, low, close |",
                "|---|---|---|---|",
            ]
            for d in s["differences"][:MAX_LISTED]:
                lines.append(
                    f"| {d['time']} | {', '.join(d['fields'])} | {', '.join(fmt(x) for x in d['tradingview'])} | "
                    f"{', '.join(fmt(x) for x in d['kraken'])} |"
                )
            if len(s["differences"]) > MAX_LISTED:
                lines.append(
                    f"| and {len(s['differences']) - MAX_LISTED} more, all of them in the json | | | |"
                )
            lines.append("")
    if not any_diff:
        lines += ["No candle differs.", ""]
    missing = [
        (cap, name, s)
        for cap in caps
        for name, s in cap["series"].items()
        if s["missing_times"]
    ]
    if missing:
        lines += ["## The candles Kraken does not have", ""]
        for cap, name, s in missing:
            shown = ", ".join(s["missing_times"][:20])
            more = (
                f" and {len(s['missing_times']) - 20} more"
                if len(s["missing_times"]) > 20
                else ""
            )
            lines.append(
                f"- {os.path.basename(cap['file'])}, {name}: {s['missing']} missing ({shown}{more})"
            )
        lines.append("")
    rows = result["twenty_days"]
    lines += [
        "## The twenty random days",
        "",
        f"Seed {SEED}. 18 UTC days drawn from the learning years {LEARNING[0]} to {LEARNING[1]} and one day each in "
        "2019 and 2020. The coin is drawn among BTC, ETH, SOL, XRP, LTC, ADA, DOGE, LINK and ATOM that had traded on "
        "Kraken before that day, BTC or ETH only for 2019 and 2020. The timeframe is 15m or 1H. Every day lies before "
        "what the live chart shows, so each capture goes through Bar Replay: set the replay to the Bar Replay date "
        "(the first candle after the day, so the day's candles are complete), then run the command in a TradingView "
        "tab of its own. Each day has its own folder, since tv-capture names the file <PAIR>-<tf>.json. Then run "
        f"`python -I cockpit/research/autopsy/09_concepts/01_audit/tv_candles.py {TV_OUT}` to compare them.",
        "",
        "| Number | Day (UTC) | Set | Coin | Timeframe | Command | Bar Replay (UTC) | Berlin | New York |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for i, r in enumerate(rows, 1):
        lines.append(
            f"| {i} | {r['day']} | {r['set']} | {r['coin']} | {r['tf_name']} | `{r['command']}` | {r['replay_utc']} | "
            f"{r['replay_berlin']} | {r['replay_new_york']} |"
        )
    lines += [
        "",
        "The captures of these days are not taken yet. The item passes only when every candle both sources have agrees "
        "to the tick on all twenty days, every difference traced.",
        "",
    ]
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines))


def main():
    ap = argparse.ArgumentParser(description="Kraken against TradingView candles.")
    ap.add_argument("folder", nargs="?", default=DEFAULT_FOLDER)
    ap.add_argument("--history", default=DEFAULT_HISTORY)
    ap.add_argument("--json", default=DEFAULT_JSON)
    ap.add_argument("--md", default=DEFAULT_MD)
    args = ap.parse_args()
    t0 = time.time()
    files = sorted(glob.glob(os.path.join(args.folder, "**", "*.json"), recursive=True))
    con = open_history(args.history)
    caps = [compare_capture(con, f) for f in files]
    first = first_minutes(con)
    rows = twenty_days(first)
    con.close()
    tot = {
        k: 0
        for k in [
            "captures",
            "series",
            "compared",
            "agreeing",
            "differing",
            "missing",
            "forming",
            "built_from_m1",
        ]
    }
    tot["captures"] = len(caps)
    for cap in caps:
        for s in cap["series"].values():
            tot["series"] += 1
            for k in [
                "compared",
                "agreeing",
                "differing",
                "missing",
                "forming",
                "built_from_m1",
            ]:
                tot[k] += s[k]
    tot["share_agreeing"] = (
        tot["agreeing"] / tot["compared"] if tot["compared"] else None
    )
    tot["share_differing"] = (
        tot["differing"] / tot["compared"] if tot["compared"] else None
    )
    dis = distinct(caps)
    for cap in caps:
        for s in cap["series"].values():
            del s["_compared"]
    st = os.stat(args.history)
    result = {
        "written": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "folder": args.folder,
        "history": args.history,
        "history_size": st.st_size,
        "history_mtime": dt.datetime.fromtimestamp(
            st.st_mtime, dt.timezone.utc
        ).strftime("%Y-%m-%d %H:%M UTC"),
        "commit": git_commit(),
        "seed": SEED,
        "totals": tot,
        "distinct": dis,
        "captures": caps,
        "twenty_days": rows,
        "seconds": round(time.time() - t0, 1),
    }
    os.makedirs(os.path.dirname(args.json), exist_ok=True)
    with open(args.json, "w", encoding="utf-8") as f:
        json.dump(result, f, indent=1)
    write_md(args.md, result)
    print(
        f"{tot['captures']} captures, {tot['series']} series, {tot['compared']} compared, {tot['agreeing']} agreeing, "
        f"{tot['differing']} differing, {tot['missing']} missing, {tot['forming']} forming, "
        f"{result['seconds']} s. Wrote {args.json} and {args.md}"
    )


if __name__ == "__main__":
    main()
