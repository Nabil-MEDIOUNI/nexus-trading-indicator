"""What Reviews' Claude reads about a trade's entry: the entry read, worked out here from the chart at the entry so Claude
does not have to. Pure: no files, no HTTP, no Claude call.

The chart at the entry is the page's NexusChart.snapshot() plus the Nexus table, taken in the replay at the entry moment:
swingPoints, breaks, levels, equalHighsLows, fvgs, liquidityLevels, volume, lastCandles, nexusTable, drawings. The RSI pane and
the S/R channels are chart layers only: Claude never reads them.

  named_levels(chart, drawings)    every price level the chart had at the entry, with a name, and the trader's drawings
  story(trade, chart, rows)        what the price did before the entry
  entry_read(trade, chart)         where the entry, the stop and the target sit against all of it
  facts(read, story_)              what the system understood, in plain lines
  fresh_chart, with_trade_position, compact_chart    the snapshot as each reader takes it"""

from datetime import datetime, timezone


def _pct(a, b):
    return round(abs(a - b) / b * 100, 2)


def drawing_levels(drawings):
    """The trader's own drawings as named price levels: each fib level, a box's top and bottom, a horizontal line."""
    out = []
    for d in drawings or []:
        tool, pts = (
            str(d.get("tool") or ""),
            [p.get("price") for p in d.get("points") or [] if isinstance(p, dict)],
        )
        who = (
            "Claude's" if d.get("by") == "claude" else "your"
        )  # Claude's own drawing is never the trader's
        if tool == "fib" and len(pts) >= 2:
            for c in d.get("levels") or [0, 0.5, 1, -0.236, -0.618]:
                out.append((round(pts[1] + (pts[0] - pts[1]) * c, 8), f"{who} fib {c}"))
        elif tool == "rect" and len(pts) >= 2:
            box = _own(d, "box").replace("your ", f"{who} ", 1)
            out.append((max(pts[0], pts[1]), f"{box} top"))
            out.append((min(pts[0], pts[1]), f"{box} bottom"))
        elif tool in ("horzray", "hline") and pts:
            out.append((pts[0], _own(d, "line").replace("your ", f"{who} ", 1)))
    return out


def _own(d, kind):
    """A drawing by the name the trader gave it: its text, else its template ("your FVG (1H)", "your Demand Zone", "your
    Available Liquidity"), else "your box" or "your line". The system reads a drawing as what the trader says it is."""
    name = str(d.get("text") or "").strip() or str(d.get("template") or "").strip()
    if name in ("$",):  # the trader's liquidity line carries a dollar sign for a text
        name = str(d.get("template") or "liquidity").strip()
    return f"your {name}" if name else f"your {kind}"


def named_levels(chart, drawings=None):
    """Every price level the chart had at the entry, with a name, and the trader's own drawings: [(price, name)]."""
    levels = []
    for x in chart.get("swingPoints") or []:
        levels.append((x["price"], f"swing {x['label']}"))
    for x in chart.get("levels") or []:
        levels.append((x["price"], x["label"]))
    for x in chart.get("equalHighsLows") or []:
        levels.append((x["price"], x["label"]))
    for x in chart.get("liquidityLevels") or []:
        levels.append(
            (
                x["price"],
                (x.get("name") or "liquidity")
                + (" (closed through)" if x.get("closedThrough") else ""),
            )
        )
    for x in chart.get("breaks") or []:
        levels.append((x["price"], f"{x['label']} {x.get('direction', '')}".strip()))
    levels += drawing_levels(
        drawings if drawings is not None else chart.get("drawings")
    )
    return levels


def _ms(iso):
    try:
        return int(
            datetime.strptime(iso, "%Y-%m-%dT%H:%MZ")
            .replace(tzinfo=timezone.utc)
            .timestamp()
            * 1000
        )
    except (TypeError, ValueError):
        return None


def story(trade, chart, rows):
    """What the price did before the entry (the trader, 2026-10-05: "the ai has to be smarted by knowing what that level was
    doing exactly and it did right before the entry and where it's heading"), from the trade's timeframe candles closed before
    the entry (rows: [t, o, h, l, c, v]) and the levels the chart had at the entry. Facts in minutes before the entry, no
    judgement: the structure leading in, what happened at each level (a sweep, a close through, a retest), the trigger
    candle, the recent range, where the stop and the target sit against it, and the timeframes with or against the trade."""
    import reviews_clock

    e, s, t, side, at = (
        trade["entry"],
        trade["stop"],
        trade["target"],
        trade["side"],
        reviews_clock.order_at(trade),  # to when the order was set
    )
    rows = [r for r in rows or [] if r[0] < at][-60:]
    if len(rows) < 3 or e == s:
        return None
    chart = chart or {}
    before = lambda ms: round((at - ms) / 60000)  # noqa: E731
    pct = lambda a, b: round((a - b) / b * 100, 3)  # noqa: E731
    trs = [
        max(r[2] - r[3], abs(r[2] - q[4]), abs(r[3] - q[4]))
        for q, r in zip(rows, rows[1:])
    ][-14:]
    atr = sum(trs) / len(trs)
    in_atr = lambda d: round(d / atr, 2) if atr else None  # noqa: E731
    out = {
        "candlesRead": len(rows),
        "candleMins": round((rows[-1][0] - rows[-2][0]) / 60000),
        "atr14": round(atr, 8),
    }

    # the structure leading in: the last swing points and breaks before the entry
    sw = [
        (x["label"], x["price"], _ms(x.get("time")))
        for x in chart.get("swingPoints") or []
    ]
    sw = sorted([x for x in sw if x[2] is not None and x[2] < at], key=lambda x: x[2])
    out["structureLeadingIn"] = [
        {"swing": lb, "price": p, "minsBefore": before(ms), "entryVsItPct": pct(e, p)}
        for lb, p, ms in sw[-4:]
    ]
    out["breaksBefore"] = [
        {
            "break": x["label"],
            "direction": x.get("direction"),
            "price": x["price"],
            "minsBefore": before(_ms(x.get("time"))),
        }
        for x in chart.get("breaks") or []
        if _ms(x.get("time")) is not None and _ms(x.get("time")) < at
    ][-3:]

    # the recent range (the last 24 candles) and where the entry sits in it
    win = rows[-24:]
    hi, lo = max(win, key=lambda r: r[2]), min(win, key=lambda r: r[3])
    out["range24"] = {
        "high": hi[2],
        "highMinsBefore": before(hi[0]),
        "low": lo[3],
        "lowMinsBefore": before(lo[0]),
        "entryAtPctOfRange": round((e - lo[3]) / (hi[2] - lo[3]) * 100)
        if hi[2] > lo[3]
        else None,
    }
    # the leg into the entry: from the extreme against the trade
    ext = lo if side == 1 else hi
    ext_p = ext[3] if side == 1 else ext[2]
    out["legIntoEntry"] = {
        "from": ext_p,
        "minsBefore": before(ext[0]),
        "movePct": pct(e, ext_p),
        "moveAtr": in_atr(abs(e - ext_p)),
    }

    # what happened at each level the price traded at: a sweep (a wick through, the close back), a close through, a retest
    # (back to a level closed through, the close holding the new side); the last thing it did and how often
    names = {}
    for p, n in named_levels(chart):
        names.setdefault(round(p, 10), []).append(n)
    # one line a level (a level the price chopped through counts its crossings instead of listing each)
    at_levels = []
    for p, ns in names.items():
        broke, seen = 0, []
        for k, r in enumerate(rows):
            o, h, lw, c = r[1], r[2], r[3], r[4]
            prev = rows[k - 1][4] if k else o
            was = 1 if prev > p else -1 if prev < p else 0
            if not (lw <= p <= h) or was == 0:
                continue
            now = 1 if c > p else -1 if c < p else 0
            if now == -was:
                kind, broke = "close through", now
                what = f"closed through it {'upward' if now == 1 else 'downward'}"
            elif now == was and broke == now:
                kind = "retest"
                what = f"retested it from {'above' if now == 1 else 'below'}, the close held"
            elif now == was and (lw if was == 1 else h) == p:
                kind = "touch"  # the wick ended on the level: no trade through it
                what = f"touched it from {'above' if was == 1 else 'below'} and turned back"
            elif now == was:
                kind = "sweep"
                what = (
                    f"wicked {'below' if was == 1 else 'above'} it to {lw if was == 1 else h} and closed back "
                    f"{'above' if was == 1 else 'below'} (a sweep)"
                )
            else:
                continue
            seen.append((kind, what, before(r[0])))
        if not seen:
            continue
        line = {
            "level": " / ".join(ns[:3]),
            "price": p,
            "last": seen[-1][1],
            "lastKind": seen[-1][0],
            "lastMinsBefore": seen[-1][2],
            "firstMinsBefore": seen[0][2],
        }
        for kind in ("sweep", "touch", "close through", "retest"):
            n = sum(1 for x in seen if x[0] == kind)
            if n:
                line[
                    {
                        "sweep": "sweeps",
                        "touch": "touches",
                        "close through": "closesThrough",
                        "retest": "retests",
                    }[kind]
                ] = n
        at_levels.append(line)
    at_levels.sort(key=lambda x: x["lastMinsBefore"])
    out["atTheLevels"] = at_levels[:10]

    # the trigger candle: the last one closed before the entry
    o, h, lw, c = rows[-1][1:5]
    rng = h - lw
    out["triggerCandle"] = {
        "open": o,
        "high": h,
        "low": lw,
        "close": c,
        "direction": "flat"
        if c == o
        else ("with the trade" if (c - o) * side > 0 else "against the trade"),
        "bodyPctOfRange": round(abs(c - o) / rng * 100) if rng else 0,
        "rangeAtr": in_atr(rng),
        "closedThrough": [
            " / ".join(ns[:2]) for p, ns in names.items() if min(o, c) < p < max(o, c)
        ][:4],
    }
    # the stop against the leg's extreme (beyond it or inside the leg), the target against the range
    out["stopVsLegExtreme"] = {
        "extreme": ext_p,
        "stopBeyondIt": (s - ext_p) * -side > 0,
        "gapPct": round(abs(s - ext_p) / ext_p * 100, 3),
        "gapAtr": in_atr(abs(s - ext_p)),
        "stopAtr": in_atr(abs(e - s)),
    }
    far = hi[2] if side == 1 else lo[3]
    out["targetVsRange"] = {
        "rangeEdge": far,
        "targetBeyondTheRange": (t - far) * side > 0,
        "targetAtr": in_atr(abs(t - e)),
    }
    # where it is heading: each timeframe of the Nexus table at the entry, with or against the trade
    want = "up" if side == 1 else "down"
    out["timeframes"] = {
        x["tf"]: {
            "swing": x.get("swing"),
            "internal": x.get("internal"),
            "swingWithTrade": x.get("swing") == want,
        }
        for x in (chart.get("nexusTable") or {}).get("rows") or []
        if x.get("tf")
    }
    return out


def facts(read, story_):
    """What the system understood about the trade, in plain lines: [{key, text}]. Not shown in the panel since (the trader
    talks these through with Claude, which gets the story itself); kept, with its test, for when a short read is wanted again.
    From the entry read and the story before the entry; every number is one the chart gave."""
    out, st = [], story_ or {}
    add = lambda key, text: out.append({"key": key, "text": text})  # noqa: E731

    def ago(m):
        if m <= (st.get("candleMins") or 0):
            return "in the candle before the entry"
        return f"{_span(m)} before the entry"

    if st:
        cm = st.get("candleMins") or 5
        near = [x for x in st.get("atTheLevels") or [] if x["lastMinsBefore"] <= 8 * cm]
        own = lambda x: x["level"].startswith("your ")  # noqa: E731
        rank = {"sweep": 0, "touch": 1, "close through": 2, "retest": 3}
        # the chart's own levels before the trader's drawings and the break lines; a sweep before a touch before a close through
        near.sort(
            key=lambda x: (
                own(x) or x["level"].split(" ")[0] in ("BOS", "ChoCH", "CHoCH"),
                rank.get(x.get("lastKind"), 9),
                x["lastMinsBefore"],
            )
        )
        if near:
            for x in near[:2]:
                add(
                    "level:" + x["level"],
                    # "touched it from below" names the level where "it" stands
                    f"Price {x['last'].replace(' it', ' ' + x['level'] + ' (' + _num(x['price']) + ')', 1)}, {ago(x['lastMinsBefore'])}.",
                )
        else:
            add(
                "level",
                f"Price touched no level in the {8 * cm} minutes before the entry.",
            )
        tc = st.get("triggerCandle") or {}
        if tc:
            thru = (
                f", closing through {', '.join(tc['closedThrough'])}"
                if tc.get("closedThrough")
                else ""
            )
            add(
                "trigger",
                f"The candle before the entry closed {tc['direction']}, its body {tc['bodyPctOfRange']}% of its range ({tc['rangeAtr']} ATR){thru}.",
            )
    if read.get("entryIn") is not None:
        rng = (st.get("range24") or {}).get("entryAtPctOfRange")
        where = (
            f"in {', '.join(read['entryIn'])}"
            if read["entryIn"]
            else "in no gap or channel"
        )
        add(
            "entry",
            f"Entry {where}"
            + (
                f", at {rng}% of the last 24 candles' range (0 the low, 100 the high)."
                if rng is not None
                else "."
            ),
        )
        sv = st.get("stopVsLegExtreme") or {}
        at = read.get("stopNearLevel") or []
        beyond = (read.get("nearestBeyondStop") or [None])[0]
        s = f"Stop {read['stopDistancePct']}% from the entry" + (
            f" ({sv['stopAtr']} ATR)" if sv.get("stopAtr") is not None else ""
        )
        s += (
            f", at {', '.join(at)}"
            if at
            else f", {beyond['pctFromStop']}% before {beyond['name']} ({_num(beyond['price'])})"
            if beyond
            else ", no level near it"
        )
        if sv:
            s += f"; {'beyond' if sv['stopBeyondIt'] else 'inside'} the leg's extreme {_num(sv['extreme'])} by {sv['gapAtr']} ATR"
        add("stop", s + ".")
        way = read.get("inTheWayToTarget") or []
        tv = st.get("targetVsRange") or {}
        t = f"Target {read['reward']}R, " + (
            f"at {', '.join(read['targetAtLevel'])}"
            if read.get("targetAtLevel")
            else f"in {', '.join(read['targetIn'])}"
            if read.get("targetIn")
            else "at no level"
        )
        if tv:
            t += f", {'beyond' if tv['targetBeyondTheRange'] else 'inside'} the recent range"
        if way:
            t += f"; {len(way)} level{'' if len(way) == 1 else 's'} in the way, first {way[0]['name']} ({_num(way[0]['price'])})"
        add("target", t + ".")
    tfs = st.get("timeframes") or {}
    if tfs:
        w = [k for k, v in tfs.items() if v.get("swingWithTrade")]
        a = [
            k for k, v in tfs.items() if not v.get("swingWithTrade") and v.get("swing")
        ]
        add(
            "timeframes",
            (
                "With the swing on " + ", ".join(w)
                if w
                else "With the swing on no timeframe"
            )
            + ("; against it on " + ", ".join(a) if a else "")
            + ".",
        )
    return out


def _span(m):
    return f"{m} min" if m < 120 else f"{round(m / 60, 1)} h"


def _num(p):
    return f"{p:.8g}"


def entry_read(trade, chart, drawings=None):
    """Where the entry, the stop and the target sit against what the chart showed at the entry and the trader's own drawings, in
    plain facts (no judgement)."""
    e, s, t, side = trade["entry"], trade["stop"], trade["target"], trade["side"]
    risk = abs(e - s)
    out = {
        "side": "buy" if side == 1 else "sell",
        "entry": e,
        "stop": s,
        "target": t,
        "stopDistancePct": _pct(s, e),
        "reward": round(abs(t - e) / risk, 2) if risk else None,
    }
    if not chart:
        return out
    levels = named_levels(chart, drawings)
    gaps = chart.get("fvgs") or []
    zones = [(g["name"], g["bottom"], g["top"]) for g in gaps]
    out["entryIn"] = [n for n, lo, hi in zones if lo <= e <= hi][:4]
    out["targetIn"] = [n for n, lo, hi in zones if lo <= t <= hi][:4]
    out["stopIn"] = [n for n, lo, hi in zones if lo <= s <= hi][:4]
    toward_target = lambda p: (p - e) * side > 0  # noqa: E731

    # beyond the stop: the nearest levels just past it (does the stop hide behind structure, or sit in front of it?)
    past_stop = sorted(
        [(abs(p - s), n, p) for p, n in levels if (p - s) * -side > 0],
        key=lambda x: x[0],
    )[:3]
    out["nearestBeyondStop"] = [
        {"name": n, "price": p, "pctFromStop": _pct(p, s)} for _, n, p in past_stop
    ]
    # between the entry and the stop: structure the price must break to stop the trade out
    out["betweenEntryAndStop"] = [
        {"name": n, "price": p} for p, n in levels if min(e, s) < p < max(e, s)
    ][:6]
    # between the entry and the target: what stands in the way
    out["inTheWayToTarget"] = sorted(
        [{"name": n, "price": p} for p, n in levels if min(e, t) < p < max(e, t)],
        key=lambda x: abs(x["price"] - e),
    )[:8]
    out["fvgsInTheWay"] = [
        {"name": g["name"], "top": g["top"], "bottom": g["bottom"]}
        for g in gaps
        if min(e, t) < (g["top"] + g["bottom"]) / 2 < max(e, t)
    ][:6]
    out["fvgsAroundEntry"] = [
        {"name": g["name"], "top": g["top"], "bottom": g["bottom"]}
        for g in gaps
        if g["bottom"] - risk <= e <= g["top"] + risk
    ][:4]
    out["targetAtLevel"] = [n for p, n in levels if abs(p - t) <= risk * 0.15][:3]
    out["stopNearLevel"] = [n for p, n in levels if abs(p - s) <= risk * 0.15][:3]
    out["levelsAboveEntry"] = (
        sum(1 for p, _ in levels if toward_target(p)) if side == 1 else None
    )
    return out


def compact_chart(chart):
    """The chart without what Claude does not need (the drawings stay: they are the trader's notes)."""
    if not chart:
        return None
    keep = ("moment", "timeframe", "nexusTable", "volume", "lastCandles", "fvgs", "levels", "breaks", "swingPoints",
            "liquidityLevels", "equalHighsLows", "drawings")  # fmt: skip
    return {k: chart[k] for k in keep if chart.get(k) not in (None, [], {})}


SNAP_NAME = {
    "1m": "1min",
    "5m": "5min",
    "15m": "15min",
    "1h": "1H",
    "4h": "4H",
    "1d": "D",
    "1w": "W",
}


def fresh_chart(chart, state):
    """The snapshot kept at Go with its FVG and liquidity lists worked out fresh from EVERY TIMEFRAME AT THE ENTRY:
    the kept lists are the chart of that day, for the timeframe open then (the SOL review of 4 Oct held a 15m liquidity level
    price had closed through 38 times since). Named as the chart names them, so the entry read and the line read them alike."""
    if not chart or not state:
        return chart
    fvgs, liq = [], []
    for tf, f in state.items():
        nm = SNAP_NAME.get(tf)
        # what the chart draws: FVG and Liquidity Swings from 15m up (below it they are noise the chart never shows; Claude
        # still reads every timeframe in EVERY TIMEFRAME AT THE ENTRY)
        if not nm or tf in ("1m", "5m"):
            continue
        seen = set()
        for z in (f.get("fvg") or {}).values():
            if z and (z["lo"], z["hi"]) not in seen:
                seen.add((z["lo"], z["hi"]))
                fvgs.append(
                    {
                        "name": f"FVG ({nm})",
                        "top": z["hi"],
                        "bottom": z["lo"],
                        "dir": 1 if z["dir"] == "bullish" else -1,
                        "forming": False,
                    }
                )
        # each level with the time of its swing, its side and, when price traded beyond it, the sweep (the pine's line
        # runs on until a close, the liquidity is taken at the first price beyond it)
        got = f.get("liquidity") or {}
        for x in [got.get("above"), got.get("below")] + list(got.get("swept") or []):
            if x:
                one = {
                    "name": f"Liq ({nm})",
                    "price": x["price"],
                    "closedThrough": False,
                }
                if x.get("since") is not None:
                    one["since"] = datetime.fromtimestamp(
                        x["since"] / 1000, timezone.utc
                    ).strftime("%Y-%m-%dT%H:%MZ")
                if x.get("side") in ("high", "low"):
                    one["side"] = x["side"]
                if x.get("sweptAt") is not None:
                    one["sweptAt"] = x["sweptAt"]
                liq.append(one)
    # fvgsFrom: the gaps are the entry read's, by the chart's rule: the readers take them, never the map's raw ones
    # formingFvgs: the gaps the chart drew still forming at the entry, the snapshot's own: no FVG yet (the entry state
    # has none), but the chart showed them, so the target's zones say them as forming
    forming = [g for g in chart.get("fvgs") or [] if g.get("forming")]
    return dict(
        chart,
        fvgs=fvgs,
        liquidityLevels=liq,
        fvgsFrom="state",
        formingFvgs=forming,
    )


def with_trade_position(chart, trade):
    """The snapshot with the trade's own position: the snapshot is kept when the trader presses Go and the position can
    move after it, so its drawing of the position can be an old one (the SOL review of 4 Oct: the snapshot held a stop of
    121.253, the trade 121.276). The trade's entry, stop and target are the truth; the drawing takes them."""
    if not chart or not chart.get("drawings"):
        return chart
    out, changed = [], False
    for d in chart["drawings"]:
        if (
            str(d.get("tool", "")).startswith("the trade's position")
            and len(d.get("points") or []) >= 3
            and trade.get("entry")
        ):
            pts = [dict(x) for x in d["points"]]
            for i, k in ((0, "entry"), (1, "stop"), (2, "target")):
                pts[i]["price"] = round(float(trade[k]), 8)
            if len(pts) > 3:
                pts[3]["price"] = pts[0]["price"]
            d, changed = dict(d, points=pts), True
        out.append(d)
    return dict(chart, drawings=out) if changed else chart
