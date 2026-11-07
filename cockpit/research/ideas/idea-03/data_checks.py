"""The data checks of idea 3 (docs/ideas/idea-03/rules.md, 2026-11-07 18:00, step 1, point 3), on the raw Kraken 1m history,
read only: for each coin and year the candles, the share of missing minutes, duplicate or out of order minutes, a high
under its low. Then the session clock: the Asia box and London of one day in each of the four daylight states, as the
event table wrote them (the check set and the learning set), beside the clock computed here from New York time alone.

    python cockpit/research/ideas/idea-03/data_checks.py            prints the tables and writes <data home>/idea-03/data-checks.json
"""

import datetime as dt
import json
import os
import sqlite3
import sys
import zoneinfo

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "..", "server"))
import data_home  # noqa: E402

NY = zoneinfo.ZoneInfo("America/New_York")
BERLIN = zoneinfo.ZoneInfo("Europe/Berlin")
COINS = [
    "ADA",
    "ALGO",
    "ATOM",
    "BNB",
    "BTC",
    "CRV",
    "DOGE",
    "DOT",
    "ETH",
    "JTO",
    "JUP",
    "LINK",
    "LTC",
    "SOL",
    "XRP",
]
YEARS = range(2022, 2027)
# one London day in each daylight state: both on summer time, Europe on winter time first (late October), both on winter
# time, America on summer time first (mid March)
CLOCK_DAYS = ["2025-07-15", "2025-10-28", "2024-12-10", "2025-03-12"]


def year_rows(db):
    rows = []
    for coin in COINS:
        for y in YEARS:
            a = int(dt.datetime(y, 1, 1, tzinfo=dt.UTC).timestamp() * 1000)
            b = int(dt.datetime(y + 1, 1, 1, tzinfo=dt.UTC).timestamp() * 1000)
            n, first, last, bad = db.execute(
                "select count(*), min(t), max(t), sum(h < l) from m1 where pair=? and t>=? and t<?",
                (coin, a, b),
            ).fetchone()
            if not n:
                continue
            span = (last - first) // 60000 + 1
            dup = db.execute(
                "select count(*) from (select t, count(*) k from m1 where pair=? and t>=? and t<? group by t having k > 1)",
                (coin, a, b),
            ).fetchone()[0]
            rows.append(
                {
                    "coin": coin,
                    "year": y,
                    "candles": n,
                    "missingShare": round(1 - n / span, 4),
                    "duplicates": dup,
                    "highUnderLow": bad or 0,
                    "first": dt.datetime.fromtimestamp(first / 1000, dt.UTC).strftime(
                        "%Y-%m-%d"
                    ),
                    "last": dt.datetime.fromtimestamp(last / 1000, dt.UTC).strftime(
                        "%Y-%m-%d"
                    ),
                }
            )
    return rows


def clock_rows():
    """The box and London computed from New York time alone, against the event table's line of that day for BTC."""
    out = []
    for day in CLOCK_DAYS:
        d = dt.date.fromisoformat(day)
        asia_start = dt.datetime(d.year, d.month, d.day, 20, tzinfo=NY) - dt.timedelta(
            days=1
        )
        london_start = dt.datetime(d.year, d.month, d.day, 2, tzinfo=NY)
        mine = {
            "asiaStart": asia_start.astimezone(BERLIN).strftime("%H:%M"),
            "londonStart": london_start.astimezone(BERLIN).strftime("%H:%M"),
        }
        table = None
        for s in ("learning", "check", "sealed"):
            f = os.path.join(data_home.data_home("idea-03", s), "days-BTC.jsonl")
            if s == "sealed" or not os.path.exists(f):
                continue  # the sealed set is not read before step 7
            for line in open(f, encoding="utf-8"):
                x = json.loads(line)
                if x.get("day") == day and x.get("asia") and x.get("london"):
                    table = {
                        "asiaStart": dt.datetime.fromtimestamp(
                            x["asia"]["start"] / 1000, BERLIN
                        ).strftime("%H:%M"),
                        "londonStart": dt.datetime.fromtimestamp(
                            x["london"]["start"] / 1000, BERLIN
                        ).strftime("%H:%M"),
                        "set": s,
                    }
        out.append(
            {
                "day": day,
                "fromNewYork": mine,
                "eventTable": table,
                "agree": table is not None
                and table["asiaStart"] == mine["asiaStart"]
                and table["londonStart"] == mine["londonStart"],
            }
        )
    return out


def main():
    uri = "file:" + data_home.history_db().replace(os.sep, "/") + "?mode=ro"
    db = sqlite3.connect(uri, uri=True)
    years = year_rows(db)
    db.close()
    clock = clock_rows()
    print("coin  year  candles   missing  dup  h<l   first       last")
    for r in years:
        print(
            f"{r['coin']:5} {r['year']}  {r['candles']:8} {r['missingShare']:8.2%} {r['duplicates']:4} {r['highUnderLow']:4}   {r['first']}  {r['last']}"
        )
    print()
    for c in clock:
        print(
            c["day"],
            "from New York:",
            c["fromNewYork"],
            "event table:",
            c["eventTable"],
            "agree" if c["agree"] else "DIFFER or missing",
        )
    out = os.path.join(data_home.data_home("idea-03"), "data-checks.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(
            {
                "years": years,
                "clock": clock,
                "at": dt.datetime.now(BERLIN).isoformat(timespec="minutes"),
            },
            f,
            indent=1,
        )
    print("written", out)


if __name__ == "__main__":
    main()
