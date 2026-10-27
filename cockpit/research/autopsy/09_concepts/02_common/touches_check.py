"""The second independent script of item s3.4: the touch outcomes of N1, P1 recomputed from the words alone.

Written from SPEC.md section 2 and its section of 2026-10-27 03:15, rules.md sections 2 and 4, the delegation table (the bad
print) and the sections of 2026-10-27. It never reads touches.js, events.js or touches.md. It reads the touch rows of
learning/touches-<coin>.f32 (the facts only: coin, side, level price, touch minute, the signal minute of N1) and the Kraken
1m history read only, recomputes for each play the fill (fill 0 and fill 2), the P1 stop, and the result of the targets
1.2R, 1.5R and 2R, and compares them with the table's columns.

    python -I cockpit/research/autopsy/09_concepts/02_common/touches_check.py [n_rows]
      -> %LOCALAPPDATA%/nexus-cockpit/research/concepts/audit/touches_check.json (every play, both readings)
"""

import json
import math
import os
import sqlite3
import sys
import time

import numpy as np

SET = "learning"
SEED = 20261027
N_ROWS = 1000
EPOCH_MS = 1483228800000  # 2017-01-01 00:00 UTC, the table's minute zero
MIN_MS = 60000
HORIZON_MIN = 43200  # 30 days of 1m candles
BAD = 0.10  # a wick more than 10 percent beyond both neighbours
TARGETS = (1.2, 1.5, 2.0)
FILLS = (("f0", 0), ("f2", 2))

LOCAL = os.environ.get("LOCALAPPDATA", "")
HIST = os.path.join(LOCAL, "nexus-cockpit", "kraken-history.sqlite")
TDIR = os.path.join(LOCAL, "nexus-cockpit", "research", "concepts", SET)
OUT = os.path.join(
    LOCAL, "nexus-cockpit", "research", "concepts", "audit", "touches_check.json"
)


def utc_ms(y, m, d):
    import calendar

    return calendar.timegm((y, m, d, 0, 0, 0, 0, 0, 0)) * 1000


def load_candles(con, coin, t0, t1):
    rows = con.execute(
        "SELECT t, o, h, l, c FROM m1 WHERE pair = ? AND t >= ? AND t < ? ORDER BY t",
        (coin, t0, t1),
    ).fetchall()
    a = np.array(rows, dtype=np.float64)
    return (
        a[:, 0].astype(np.int64),
        a[:, 1].copy(),
        a[:, 2].copy(),
        a[:, 3].copy(),
        a[:, 4].copy(),
    )


def cut_bad_prints(o, h, lw, c, frac=BAD):
    """A 1m wick more than frac beyond both its neighbours' prices is cut to the larger range of the minute before and after.

    The neighbours are the stored candles before and after. A high is a bad print when it lies more than frac above the
    highest price of each neighbour, a low when more than frac below the lowest price of each. The cut wick goes to the edge
    of the two neighbours' range taken together, never inside the candle's own body."""
    h2, l2 = h.copy(), lw.copy()
    nh = np.maximum(
        h[:-2], h[2:]
    )  # the larger range of the minute before and after: its top
    nl = np.minimum(lw[:-2], lw[2:])  # and its bottom
    hi_bad = (h[1:-1] > h[:-2] * (1 + frac)) & (h[1:-1] > h[2:] * (1 + frac))
    lo_bad = (lw[1:-1] < lw[:-2] * (1 - frac)) & (lw[1:-1] < lw[2:] * (1 - frac))
    body_top = np.maximum(o[1:-1], c[1:-1])
    body_bot = np.minimum(o[1:-1], c[1:-1])
    idx_h = np.nonzero(hi_bad)[0] + 1
    idx_l = np.nonzero(lo_bad)[0] + 1
    h2[idx_h] = np.maximum(nh[idx_h - 1], body_top[idx_h - 1])
    l2[idx_l] = np.minimum(nl[idx_l - 1], body_bot[idx_l - 1])
    return h2, l2, idx_h, idx_l


def tick_of(con, coin):
    """The coin's price step: the smallest positive difference of prices in the set's first month.

    A coin that starts trading inside the set reads its own first 30 days in the set."""
    t0 = utc_ms(2022, 4, 25)
    first = con.execute(
        "SELECT MIN(t) FROM m1 WHERE pair = ? AND t >= ?", (coin, t0)
    ).fetchone()[0]
    t0 = max(t0, int(first))
    t1 = t0 + 30 * 1440 * MIN_MS
    rows = con.execute(
        "SELECT o, h, l, c FROM m1 WHERE pair = ? AND t >= ? AND t < ?", (coin, t0, t1)
    ).fetchall()
    p = np.unique(np.array(rows, dtype=np.float64).ravel())
    d = np.diff(p)
    d = d[d > 1e-12]
    m = float(d.min())
    # the step is a power of ten printed by the exchange, the float difference carries a rounding error
    e = math.floor(math.log10(m) + 1e-9)
    return float(f"{round(m / 10**e) * 10**e:.12g}"), m


def off_grid_share(t, o, h, lw, c, tick, t0, t1):
    """The share of the set's 1m candles holding a price off the tick grid: a finer price step than the first month's."""
    w = (t >= t0) & (t < t1)
    p = np.stack([o[w], h[w], lw[w], c[w]])
    q = p / tick
    off = np.any(np.abs(q - np.round(q)) > 1e-6, axis=0)
    return float(off.mean()) if off.size else None


def outcome(t, o, h, lw, d, fi, fill_px, stop, tick):
    """Plays one trade on the cut 1m candles from the fill candle on, 30 days at most.

    The stop counts on a touch and fills at the worse of its price and the open past it. A target counts on a trade through
    by one tick. A candle that reaches both is the stop. Returns the stop minute and fill, and per target the exit and R."""
    risk = d * (fill_px - stop)
    j1 = int(np.searchsorted(t, int(t[fi]) + HORIZON_MIN * MIN_MS, side="left"))
    hh, ll, oo = h[fi:j1], lw[fi:j1], o[fi:j1]
    eps = tick * 1e-6
    st = (ll <= stop + eps) if d > 0 else (hh >= stop - eps)
    s = int(np.argmax(st)) if st.any() else -1
    out = {"stopPx": stop, "stopMin": None, "stopFillPx": None}
    loss_r = None
    if s >= 0:
        sfp = min(stop, float(oo[s])) if d > 0 else max(stop, float(oo[s]))
        out["stopMin"] = (int(t[fi + s]) - EPOCH_MS) // MIN_MS
        out["stopFillPx"] = sfp
        loss_r = d * (sfp - fill_px) / risk
    res = {}
    for kx in TARGETS:
        tp = fill_px + d * kx * risk
        hit = (hh >= tp + tick - eps) if d > 0 else (ll <= tp - tick + eps)
        g = int(np.argmax(hit)) if hit.any() else -1
        if g >= 0 and (s < 0 or g < s):
            res[str(kx)] = {
                "exit": (int(t[fi + g]) - EPOCH_MS) // MIN_MS,
                "R": kx,
                "tp": tp,
            }
        elif s >= 0:
            res[str(kx)] = {"exit": out["stopMin"], "R": loss_r, "tp": tp}
        else:
            res[str(kx)] = {"exit": None, "R": None, "tp": tp}
    out["targets"] = res
    return out


def on_grid(x, tick):
    """The price rounded to the nearest whole multiple of the tick in double arithmetic, as a Math.round of price / tick
    rounds it (the second reading of the finding): a half is decided by the float error of the extreme plus or minus a tick."""
    return float(f"{math.floor(x / tick + 0.5) * tick:.12g}")


def table_outcome(tb, d, k, tick_rel=1.0):
    """What the table's columns say for the target k (in R): the exit minute (None when the table holds none), the R."""
    if tb["fillT"] is None or tb["stopT"] is None:
        return "none", None, None
    risk = d * (tb["fillT"] - tb["stopT"])
    tp = tb["fillT"] + d * k * risk
    if k == 1.5:
        won = tb["g1At"] is not None
        won_min = tb["g1At"]
    else:
        won = tb["favT"] is not None and d * (tb["favT"] - tp) >= tick_rel - 1e-9
        won_min = None
    if won:
        return "won", won_min, k
    if tb["stopAt"] is not None:
        return "lost", tb["stopAt"], d * (tb["stopFillT"] - tb["fillT"]) / risk
    return "open", None, None


def agree_play(p, m, tick):
    """Compares one play (mine or a second reading) with the table. Returns the list of (column, agrees, text)."""
    tb = p["tab"]
    lvl = p["level"]
    # the level is stored as a 32 bit float: a price rebuilt from it carries up to 1.2e-7 of the level as error
    tol = max(tick * 0.01, abs(lvl) * 1.2e-7)
    out = []
    tf = lvl + tb["fillT"] * tick
    ts = lvl + tb["stopT"] * tick
    out.append(
        (
            "fill minute",
            tb["fill"] == m["fillMin"],
            f"fill minute: table {tb['fill']:.0f}, mine {m['fillMin']}",
        )
    )
    out.append(
        (
            "fill price",
            abs(tf - m["fillPx"]) <= tol,
            f"fill price: table {tf:.10g}, mine {m['fillPx']:.10g}",
        )
    )
    out.append(
        (
            "stop price",
            abs(ts - m["stopPx"]) <= tol,
            f"stop price: table {ts:.10g}, mine {m['stopPx']:.10g}",
        )
    )
    for k in TARGETS:
        st, ex, r = table_outcome(tb, p["dir"], k)
        mt = m["targets"][str(k)]
        if ex is not None:
            out.append(
                (
                    f"exit minute {k}R",
                    ex == mt["exit"],
                    f"exit {k}R: table {ex:.0f} ({st}), mine {mt['exit']}",
                )
            )
        ok_r = (r is None and mt["R"] is None) or (
            r is not None and mt["R"] is not None and abs(r - mt["R"]) < 1e-3
        )
        out.append(
            (
                f"R {k}R",
                ok_r,
                f"R {k}R: table {r} ({st}), mine {mt['R']} at {mt['exit']}",
            )
        )
    return out


def compare(plays, coin_info):
    cols = {}

    def count(name, ok):
        c = cols.setdefault(name, {"n": 0, "agree": 0})
        c["n"] += 1
        c["agree"] += int(bool(ok))

    diffs = []
    n_plays = n_trades = 0
    for p in plays:
        tb, m = p["tab"], p["mine"]
        tick = coin_info[p["coin"]]["tickMine"]
        tab_trade = tb["fill"] is not None
        my_trade = m.get("why") == "a trade"
        if p["sig"] is None and not tab_trade:
            continue
        n_plays += 1
        key = f"{p['side']} {p['fill']}"
        count(f"trade or none ({key})", tab_trade == my_trade)
        bad = []
        if tab_trade != my_trade:
            bad.append(f"trade or none: table why {tb['why']}, mine {m.get('why')}")
        if tab_trade and my_trade:
            n_trades += 1
            for name, ok, text in agree_play(p, m, tick):
                count(f"{name} ({key})", ok)
                if not ok:
                    bad.append(text)
        if bad:
            cause = "unexplained"
            if "altGrid" in m:
                alt = dict(m, **m["altGrid"])
                if all(ok for _, ok, _ in agree_play(p, alt, tick)):
                    cause = "stop on the tick grid"
            diffs.append(
                {
                    "coin": p["coin"],
                    "row": p["row"],
                    "side": p["side"],
                    "fill": p["fill"],
                    "sig": p["sig"],
                    "cause": cause,
                    "what": bad,
                }
            )
    for c in cols.values():
        c["share"] = c["agree"] / c["n"] if c["n"] else None
    low = min(
        (c["share"] for c in cols.values() if c["share"] is not None), default=None
    )
    causes = {}
    for x in diffs:
        causes[x["cause"]] = causes.get(x["cause"], 0) + 1
    return {
        "plays": n_plays,
        "tradesBoth": n_trades,
        "columns": cols,
        "lowest": low,
        "diffs": diffs,
        "causes": causes,
    }


def main():
    n_rows = int(sys.argv[1]) if len(sys.argv) > 1 else N_ROWS
    t_start = time.time()
    coins = sorted(
        f[len("touches-") : -len(".json")]
        for f in os.listdir(TDIR)
        if f.startswith("touches-") and f.endswith(".json")
    )
    metas, counts = {}, []
    for coin in coins:
        with open(os.path.join(TDIR, f"touches-{coin}.json"), encoding="utf-8") as fh:
            m = json.load(fh)
        metas[coin] = m
        counts.append(m["n"])
    total = int(sum(counts))
    rng = np.random.default_rng(SEED)
    pick = np.sort(rng.choice(total, size=n_rows, replace=False))
    offs = np.cumsum([0] + counts)
    con = sqlite3.connect("file:" + HIST.replace("\\", "/") + "?mode=ro", uri=True)

    plays = []
    coin_info = {}
    for ci, coin in enumerate(coins):
        sel = pick[(pick >= offs[ci]) & (pick < offs[ci + 1])] - offs[ci]
        if len(sel) == 0:
            continue
        m = metas[coin]
        cols = m["cols"]
        ix = {k: i for i, k in enumerate(cols)}
        arr = np.memmap(
            os.path.join(TDIR, f"touches-{coin}.f32"),
            dtype="<f4",
            mode="r",
            shape=(m["n"], len(cols)),
        )
        sub = np.array(arr[sel, :], dtype=np.float64)
        del arr
        my_tick, raw_diff = tick_of(con, coin)
        t, o, h0, l0, c = load_candles(
            con, coin, utc_ms(2022, 3, 1), utc_ms(2026, 7, 1)
        )
        h, lw, ih, il = cut_bad_prints(o, h0, l0, c)
        s_from, s_to = utc_ms(2022, 4, 25), utc_ms(2026, 4, 25)
        in_set = lambda idx: int(np.sum((t[idx] >= s_from) & (t[idx] < s_to)))  # noqa: E731
        coin_info[coin] = {
            "rows": int(len(sel)),
            "tickTable": m["tick"],
            "tickMine": my_tick,
            "smallestDiff": raw_diff,
            "badHighs": int(len(ih)),
            "badLows": int(len(il)),
            "badInSet": in_set(ih) + in_set(il),
            "badPrintsTable": m.get("badPrints"),
            "offGridShare": off_grid_share(t, o, h0, l0, c, my_tick, s_from, s_to),
        }
        tick = my_tick
        for k, r in enumerate(sel):
            row = sub[k]
            lvl = row[ix["levelPrice"]]
            lside = int(row[ix["side"]])
            t_touch = int(row[ix["tTouch"]])
            for sname in ("cont", "rev"):
                sig = row[ix[f"sig_{sname}_N1"]]
                d = lside if sname == "cont" else -lside
                for fname, delay in FILLS:
                    pre = f"{sname}_N1_P1_{fname}_"
                    tab = {
                        x: row[ix[pre + x]]
                        for x in (
                            "why",
                            "fill",
                            "fillT",
                            "stopT",
                            "stopFillT",
                            "stopAt",
                            "favT",
                            "stopMinFavT",
                            "g1At",
                            "advG1T",
                        )
                    }
                    rec = {
                        "coin": coin,
                        "row": int(r),
                        "side": sname,
                        "fill": fname,
                        "dir": d,
                        "level": float(lvl),
                        "tTouch": t_touch,
                        "sig": None if math.isnan(sig) else int(sig),
                    }
                    rec["tab"] = {
                        x: (None if math.isnan(v) else float(v)) for x, v in tab.items()
                    }
                    mine = {}
                    if math.isnan(sig):
                        mine["why"] = "no signal"
                        rec["mine"] = mine
                        plays.append(rec)
                        continue
                    sig = int(sig)
                    sig_ms = EPOCH_MS + sig * MIN_MS
                    # the fill: the next 1m open after the deciding close, or `delay` minutes later, an empty minute
                    # fills at the next traded minute's open
                    fi = int(np.searchsorted(t, sig_ms + delay * MIN_MS, side="left"))
                    if fi >= len(t):
                        mine["why"] = "no candle after the signal"
                        rec["mine"] = mine
                        plays.append(rec)
                        continue
                    fill_ms = int(t[fi])
                    fill_px = float(o[fi])
                    # the P1 stop, on the cut candles
                    if sname == "rev":
                        a0 = int(
                            np.searchsorted(t, EPOCH_MS + t_touch * MIN_MS, side="left")
                        )
                    else:
                        a0 = int(np.searchsorted(t, sig_ms - 5 * MIN_MS, side="left"))
                    a1 = int(np.searchsorted(t, sig_ms, side="left"))
                    if a1 <= a0:
                        mine["why"] = "no candle for the stop"
                        rec["mine"] = mine
                        plays.append(rec)
                        continue
                    if d > 0:
                        raw_stop = float(np.min(lw[a0:a1])) - tick
                    else:
                        raw_stop = float(np.max(h[a0:a1])) + tick
                    stop = float(f"{raw_stop:.12g}")
                    mine.update(
                        {
                            "fillMin": (fill_ms - EPOCH_MS) // MIN_MS,
                            "fillPx": fill_px,
                            "stopPx": stop,
                        }
                    )
                    risk = d * (fill_px - stop)
                    if risk <= tick * 1e-6:
                        mine["why"] = "stop on the wrong side of the entry"
                        rec["mine"] = mine
                        plays.append(rec)
                        continue
                    mine["why"] = "a trade"
                    mine.update(outcome(t, o, h, lw, d, fi, fill_px, stop, tick))
                    alt = on_grid(raw_stop, tick)
                    if (
                        abs(alt - stop) > tick * 1e-6
                        and d * (fill_px - alt) > tick * 1e-6
                    ):
                        mine["altGrid"] = outcome(
                            t, o, h, lw, d, fi, fill_px, alt, tick
                        )
                    rec["mine"] = mine
                    plays.append(rec)
        print(
            f"{coin}: {len(sel)} rows, tick {my_tick} (table {m['tick']}), {time.time() - t_start:.0f} s",
            flush=True,
        )

    summary = compare(plays, coin_info)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(
            {
                "seed": SEED,
                "rows": n_rows,
                "coins": coin_info,
                "summary": summary,
                "plays": plays,
                "sec": time.time() - t_start,
            },
            fh,
        )
    print(json.dumps(summary["columns"], indent=1))
    print(
        "differences:",
        len(summary["diffs"]),
        summary["causes"],
        "lowest",
        summary["lowest"],
    )
    print("written", OUT, f"{time.time() - t_start:.0f} s")


if __name__ == "__main__":
    main()
