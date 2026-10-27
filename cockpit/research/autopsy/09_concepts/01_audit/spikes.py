"""Spike scan of the Kraken 1m history (item s0.4, added 2026-10-26 22:10 Berlin, 17:10 New York).

The candle check against TradingView found 1m wicks in the archive years that TradingView does not show (BTC 2019-09-13,
a Daily high of 12000 and a low of 8000 against 10455 and 10150). A wick like that touches every level, so the exam years
need a count of such prints. A spike is a 1m candle whose high stands more than 5 percent above the larger of the previous
close and the next open, or whose low stands more than 5 percent below the smaller of them (2, 5 and 10 percent reported
beside it). Reads the history read only, writes %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/spikes.json and
09_concepts/01_audit/spikes.md: per coin and year the candles, the spikes at 2, 5 and 10 percent, the largest spike with its
minute, and the share of days with a spike.

    python -I cockpit/research/autopsy/09_concepts/01_audit/spikes.py
"""

import datetime as dt
import json
import os
import sqlite3

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
LOCAL = os.environ.get("LOCALAPPDATA", os.path.expanduser("~"))
DB = os.path.join(LOCAL, "nexus-cockpit", "kraken-history.sqlite")
OUT = os.path.join(LOCAL, "nexus-cockpit", "research", "concepts", "audit")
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
YEARS = range(2019, 2027)
BANDS = (0.02, 0.05, 0.10)


def scan(con, coin, year):
    a = int(dt.datetime(year, 1, 1, tzinfo=dt.timezone.utc).timestamp() * 1000)
    z = int(dt.datetime(year + 1, 1, 1, tzinfo=dt.timezone.utc).timestamp() * 1000)
    rows = con.execute(
        "SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t",
        (coin, a, z),
    ).fetchall()
    if len(rows) < 3:
        return None
    arr = np.array(rows, dtype=np.float64)
    t, o, h, lo, c = arr.T
    prev_close = np.concatenate(([o[0]], c[:-1]))
    next_open = np.concatenate((o[1:], [c[-1]]))
    ref_hi = np.maximum(prev_close, next_open)
    ref_lo = np.minimum(prev_close, next_open)
    up = h / ref_hi - 1
    dn = 1 - lo / ref_lo
    worst = np.maximum(up, dn)
    out = {"candles": int(len(rows))}
    for b in BANDS:
        mask = worst > b
        out[f"spikes_{int(b * 100)}"] = int(mask.sum())
        days = {
            dt.datetime.fromtimestamp(x / 1000, dt.timezone.utc).date().isoformat()
            for x in t[mask]
        }
        out[f"days_{int(b * 100)}"] = len(days)
    i = int(np.argmax(worst))
    out["largest_pct"] = round(float(worst[i]) * 100, 2)
    out["largest_at"] = dt.datetime.fromtimestamp(
        t[i] / 1000, dt.timezone.utc
    ).strftime("%Y-%m-%d %H:%M")
    out["largest_candle"] = [float(o[i]), float(h[i]), float(lo[i]), float(c[i])]
    return out


def main():
    con = sqlite3.connect("file:" + DB.replace("\\", "/") + "?mode=ro", uri=True)
    res = {}
    for coin in COINS:
        for year in YEARS:
            r = scan(con, coin, year)
            if r:
                res[f"{coin} {year}"] = r
                print(
                    coin,
                    year,
                    r["spikes_5"],
                    r["largest_pct"],
                    r["largest_at"],
                    flush=True,
                )
    os.makedirs(OUT, exist_ok=True)
    json.dump(
        {
            "written": dt.datetime.now().isoformat(timespec="minutes"),
            "bands": BANDS,
            "result": res,
        },
        open(os.path.join(OUT, "spikes.json"), "w"),
        indent=1,
    )
    lines = [
        "# Spikes in the 1m history (s0.4, added 2026-10-26)",
        "",
        "A spike is a 1m candle whose high stands more than 5 percent above the larger of the previous close and the next open,",
        "or whose low more than 5 percent below the smaller of them. 2 and 10 percent beside it. Found because the candle check",
        "against TradingView (`tv_candles.md`) showed a BTC Daily high of 12000 and low of 8000 on 2019-09-13 in the Kraken",
        "history where TradingView shows 10455 and 10150. A wick like that touches every level of its day, so the exam and",
        "validation years must be read with the count below, and a spike minute is a candidate for the outage list of rules.md",
        "section 5 (a dated change with the trader's word).",
        "",
        "| Coin | Year | Candles | Spikes at 2 percent | At 5 | At 10 | Days with a 5 percent spike | Largest spike | When | The candle |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for k, r in res.items():
        coin, year = k.split()
        lines.append(
            f"| {coin} | {year} | {r['candles']} | {r['spikes_2']} | {r['spikes_5']} | {r['spikes_10']} | {r['days_5']} | {r['largest_pct']} percent | {r['largest_at']} | {r['largest_candle']} |"
        )
    by_year = {}
    for k, r in res.items():
        y = k.split()[1]
        q = by_year.setdefault(y, [0, 0, 0])
        q[0] += r["spikes_5"]
        q[1] += r["days_5"]
        q[2] += r["candles"]
    lines += [
        "",
        "| Year | Spikes at 5 percent | Coin days with one | Candles |",
        "|---|---|---|---|",
    ]
    for y in sorted(by_year):
        s, d, n = by_year[y]
        lines.append(f"| {y} | {s} | {d} | {n} |")
    open(os.path.join(HERE, "spikes.md"), "w", encoding="utf-8", newline="\n").write(
        "\n".join(lines) + "\n"
    )
    print("written", os.path.join(HERE, "spikes.md"))


if __name__ == "__main__":
    main()
