"""The second, independent count of the random entry baseline (SPEC section 5, item s2.6, program section 8).

It reads only the closes random.js drew (learning/random-<coin>.json, the field draws) and the Kraken 1m candles (read only),
and works every play out again from the definition alone, with numpy and none of random.js or touches.js: the tick is the
smallest positive difference of prices in the first 30 days of the set, the fill the open of the first minute at or after the
5m close, the stop one tick past the low (a long) or the high (a short) of the minutes in the 15 minutes before the close (never
put on the tick grid, rules.md 2026-10-27 05:05), no trade when the fill is not beyond the stop, then the first minute from the
fill whose low (a long) reaches the stop. A target of T R wins with touch fills when the best price before that minute reaches it, with real fills when it passes it by one tick.
The price step of the set's last 30 days is written beside the tick.
It compares, per coin, side and target, the plays with a result, the real wins and the touch wins with the coin's tallies.

Run from the repo root:
    python -I cockpit/research/autopsy/09_concepts/02_common/random_check.py [coin ...]
Writes %LOCALAPPDATA%/nexus-research/research/concepts/learning/random-check.json (the counts compared and the differences).
"""

import json
import os
import sqlite3
import sys

sys.path.insert(
    0,
    os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "..", "server"
    ),
)
import data_home  # noqa: E402  (the one home, NEXUS_BUILD sends the outputs to their build)
from datetime import datetime, timezone

import numpy as np

# the bad print cut and the exchange's silences as the second reading of the touches reads them (touches_check.py, written from
# the rules' words, never from random.js or touches.js), so this count plays the minutes the build plays
import touches_check as TC  # noqa: E402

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
TARGETS = [1.2, 1.5, 2, 2.5, 3]
MIN = 60000
DAY = 86400000
EPOCH = 1483228800000  # 2017-01-01 UTC
CAP = 43200  # 30 days of 1m candles
EPS = 0.02  # in ticks
LOCAL = os.environ.get("LOCALAPPDATA", os.path.expanduser("~"))
HISTORY = os.environ.get(
    "NEXUS_KRAKEN_DB", os.path.join(LOCAL, "nexus-cockpit", "kraken-history.sqlite")
)
SET = os.environ.get("NEXUS_SET", "discovery")  # the set checked
SET_DATES = {
    "discovery": ((2022, 4, 25), (2024, 4, 25)),
    "confirmation": ((2024, 4, 25), (2026, 4, 25)),
    "learning": ((2022, 4, 25), (2026, 4, 25)),
}
OUT = data_home.data_home("research", "concepts", SET)
FROM = int(datetime(*SET_DATES[SET][0], tzinfo=timezone.utc).timestamp() * 1000)
TO = int(datetime(*SET_DATES[SET][1], tzinfo=timezone.utc).timestamp() * 1000)


def minutes(coin):
    """The coin's 1m minutes with the bad prints cut (rules.md, a bad print), and the exchange's silences (rules.md
    2026-10-31 13:30) over the same span."""
    con = sqlite3.connect("file:" + HISTORY + "?mode=ro", uri=True)
    try:
        rows = con.execute(
            "SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t",
            (coin, FROM - 8 * DAY, TO + 32 * DAY),
        ).fetchall()
        sil = TC.silences(con, FROM - 8 * DAY, TO + 32 * DAY)
    finally:
        con.close()
    a = np.array(rows, dtype=np.float64)
    h, lo, _ih, _il = TC.cut_bad_prints(a[:, 1], a[:, 2], a[:, 3], a[:, 4], a[:, 0])
    return a[:, 0].astype(np.int64), a[:, 1], h, lo, sil


def tick_of(t, o, h, lo, start=FROM):
    a = np.searchsorted(t, start)
    z = np.searchsorted(t, t[a] + 30 * DAY)
    v = np.unique(np.concatenate([o[a:z], h[a:z], lo[a:z]]))
    d = np.diff(v)
    d = d[d > 0]
    return float(f"{d.min():.6g}")


def first_at_or_beyond(arr, start, end, x, below):
    """The first index in [start, end) with arr <= x (below) or arr >= x, -1 when none, scanned in growing chunks."""
    i, step = start, 256
    while i < end:
        j = min(end, i + step)
        seg = arr[i:j]
        hit = np.flatnonzero(seg <= x if below else seg >= x)
        if hit.size:
            return i + int(hit[0])
        i, step = j, step * 4
    return -1


def check(coin):
    with open(os.path.join(OUT, f"random-{coin}.json"), encoding="utf8") as f:
        mine = json.load(f)
    t, o, h, lo, sil = minutes(coin)
    tick = tick_of(t, o, h, lo)
    n = len(t)
    got = {
        s: [{"trades": 0, "real": 0, "touch": 0} for _ in TARGETS]
        for s in ("long", "short")
    }
    for m in mine["draws"]:
        sig = EPOCH + int(round(m)) * MIN
        ia, iz = np.searchsorted(t, sig - 15 * MIN), np.searchsorted(t, sig)
        if iz <= ia or iz >= n:
            continue
        fill = o[iz]
        # a silence the order falls in makes the play unknown, one after it ends what the play can read
        blind = TC.first_silence(sil, sig)
        if blind is not None and blind[0] <= int(t[iz]):
            continue
        b_end = int(np.searchsorted(t, blind[0])) if blind else n
        for side, d in (("long", 1), ("short", -1)):
            ext = lo[ia:iz].min() if d == 1 else h[ia:iz].max()
            # one tick past the extreme, never rounded to the grid
            stop = ext - d * tick
            if d * (fill - stop) <= 1e-9 * tick:
                continue
            risk = d * (fill - stop)
            cap = min(n, iz + CAP, b_end)
            js = first_at_or_beyond(
                lo if d == 1 else h, iz, cap, stop + d * 1e-6 * tick, d == 1
            )
            end = js if js >= 0 else cap
            best = (
                (h[iz:end].max() if d == 1 else lo[iz:end].min()) if end > iz else fill
            )
            for k, tg in enumerate(TARGETS):
                run = d * (best - (fill + d * tg * risk)) / tick
                real, touch = run >= 1 - EPS, run >= -EPS
                if js < 0 and not real:
                    continue
                c = got[side][k]
                c["trades"] += 1
                c["real"] += int(real)
                c["touch"] += int(touch)
    diffs, compared = [], 0
    for side in ("long", "short"):
        for k, tg in enumerate(TARGETS):
            want = {"trades": 0, "real": 0, "touch": 0}
            for w in mine["tally"]["byWin"].values():
                for f in want:
                    want[f] += w[side][k][f]
            for f in want:
                compared += 1
                if want[f] != got[side][k][f]:
                    diffs.append(
                        {
                            "side": side,
                            "target": tg,
                            "field": f,
                            "random_js": want[f],
                            "check": got[side][k][f],
                        }
                    )
    last = tick_of(t, o, h, lo, TO - 30 * DAY)
    return {
        "coin": coin,
        "tick": tick,
        "tickLast": last,
        "tickRandomJs": mine["tick"],
        "draws": len(mine["draws"]),
        "compared": compared,
        "differ": len(diffs),
        "diffs": diffs,
        "counts": got,
    }


def main():
    # the coins the set holds: random.js wrote a file for each coin with candles in the set (its summary refuses a missing
    # one), so a coin with no file (BNB before 2025-04) has no draws to check
    coins = sys.argv[1:] or [
        c for c in COINS if os.path.exists(os.path.join(OUT, f"random-{c}.json"))
    ]
    res = [check(c) for c in coins]
    out = {
        "item": "s2.6",
        "built": datetime.now(timezone.utc).isoformat(),
        "coins": coins,
        "compared": sum(r["compared"] for r in res),
        "differ": sum(r["differ"] for r in res),
        "tickDiffer": sum(1 for r in res if abs(r["tick"] - r["tickRandomJs"]) > 1e-12),
        "perCoin": res,
    }
    with open(os.path.join(OUT, "random-check.json"), "w", encoding="utf8") as f:
        json.dump(out, f, indent=1)
    print(
        f"random check: {len(coins)} coins, {out['compared']} counts compared, {out['differ']} differ, {out['tickDiffer']} ticks differ"
    )


if __name__ == "__main__":
    main()
