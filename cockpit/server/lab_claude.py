"""What the Lab's Claude reads about a trade (docs/cockpit.md D45): the entry read, worked out here from the chart at the entry
so Claude does not have to, and the prompt. Pure: no files, no HTTP, no Claude call (server.py asks Claude with the prompt).

The chart at the entry is the page's NexusChart.snapshot() plus the Nexus table, taken in the replay at the entry moment:
swingPoints, breaks, levels, equalHighsLows, fvgs, liquidityLevels, rsi14, volume, lastCandles, nexusTable, drawings."""

import json
import re

from lab_checks import checklist_text
from datetime import datetime, timezone

RULES = """How the lab's rules find a setup (docs/cockpit.md 0.10): killzones London 02:00 to 05:00, New York AM 09:30 to 11:00,
New York PM 13:30 to 16:00 (New York time). Sweep then CHoCH: a candle wicks beyond a liquidity level and closes back inside,
then within 12 trigger candles (5m or 15m) an internal change of character the other way; entry at its close. Break and
continue: a candle closes beyond a level; entry at that close. Stop beyond the sweep's extreme (or the break candle) plus 0.1
ATR. Target: the nearest Nexus level at least 1.5R away within one Daily ATR. The trader trades a prop account: 1% risk a
trade, at least 1.5R, the trade runs to the stop or the target; grades A+ and A are the setups the edge is built from."""


def _iso(ms):
    return datetime.fromtimestamp(ms / 1000, timezone.utc).strftime(
        "%Y-%m-%d %H:%M UTC"
    )


def _pct(a, b):
    return round(abs(a - b) / b * 100, 2)


def drawing_levels(drawings):
    """The trader's own drawings as named price levels: each fib level, a box's top and bottom, a horizontal line (D51)."""
    out = []
    for d in drawings or []:
        tool, pts = (
            str(d.get("tool") or ""),
            [p.get("price") for p in d.get("points") or [] if isinstance(p, dict)],
        )
        who = (
            "Claude's" if d.get("by") == "claude" else "your"
        )  # D116: Claude's own drawing is never the trader's
        if tool == "fib" and len(pts) >= 2:
            for c in d.get("levels") or [0, 0.5, 1, -0.236, -0.618]:
                out.append((round(pts[1] + (pts[0] - pts[1]) * c, 8), f"{who} fib {c}"))
        elif tool == "rect" and len(pts) >= 2:
            box = _own(d, "box").replace("your ", f"{who} ", 1)
            out.append((max(pts[0], pts[1]), f"{box} top"))
            out.append((min(pts[0], pts[1]), f"{box} bottom"))
        elif tool == "horzray" and pts:
            out.append((pts[0], _own(d, "line").replace("your ", f"{who} ", 1)))
    return out


def _own(d, kind):
    """A drawing by the name the trader gave it: its text, else its template ("your FVG (1H)", "your Demand Zone", "your
    Available Liquidity"), else "your box" or "your line". The system reads a drawing as what the trader says it is (D57)."""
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
    for x in chart.get("srChannels") or []:
        levels.append((x["top"], f"{x.get('name') or 'S/R'} top"))
        levels.append((x["bottom"], f"{x.get('name') or 'S/R'} bottom"))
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
    import lab_eyes

    e, s, t, side, at = (
        trade["entry"],
        trade["stop"],
        trade["target"],
        trade["side"],
        lab_eyes.order_at(trade),  # D130: to when the order was set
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
    """What the system understood about the trade, in plain lines: [{key, text}]. Not shown in the panel since D61 (the trader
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
    zones = [(g["name"], g["bottom"], g["top"]) for g in gaps] + [
        (x.get("name") or "S/R", x["bottom"], x["top"])
        for x in chart.get("srChannels") or []
    ]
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
    keep = ("moment", "timeframe", "nexusTable", "rsi14", "volume", "lastCandles", "fvgs", "levels", "breaks", "swingPoints",
            "liquidityLevels", "srChannels", "equalHighsLows", "drawings")  # fmt: skip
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
    """The snapshot kept at Go with its FVG, liquidity and S/R lists worked out fresh from EVERY TIMEFRAME AT THE ENTRY (D103):
    the kept lists are the chart of that day, for the timeframe open then (the SOL review of 4 Oct held a 15m liquidity level
    price had closed through 38 times since). Named as the chart names them, so the entry read and the line read them alike."""
    if not chart or not state:
        return chart
    fvgs, liq, sr = [], [], []
    for tf, f in state.items():
        nm = SNAP_NAME.get(tf)
        # what the chart draws: FVG, Liquidity Swings and S/R from 15m up (below it they are noise the chart never shows; Claude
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
        # D133: each level with the time of its swing, its side and, when price traded beyond it, the sweep (the pine's line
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
        for c in (f.get("sr") or {}).values():
            if c:
                sr.append(
                    {"name": f"S/R ({nm})", "top": c["top"], "bottom": c["bottom"]}
                )
    # fvgsFrom: the gaps are the entry read's, by the chart's rule (D111): the readers take them, never the map's raw ones
    # formingFvgs (D127): the gaps the chart drew still forming at the entry, the snapshot's own: no FVG yet (the entry state
    # has none), but the chart showed them, so the target's zones say them as forming
    forming = [g for g in chart.get("fvgs") or [] if g.get("forming")]
    return dict(
        chart,
        fvgs=fvgs,
        liquidityLevels=liq,
        srChannels=sr,
        fvgsFrom="state",
        formingFvgs=forming,
    )


def with_moves(talk, trade):
    """The talk with the trader's moves of the position between its messages, by time (D104): what was said before a move
    speaks of the old position. The position now is in THE ENTRY READ."""
    moves = []
    for x in trade.get("positionLog") or []:
        b = x.get("before") or {}
        if not b.get("entry"):
            continue
        moves.append(
            {
                "from": "move",
                "at": x.get("at") or 0,
                "text": f"THE TRADER MOVED THE POSITION here (it was entry {b['entry']:g}, stop {b['stop']:g}, target "
                f"{b['target']:g} at {lab_eyes_berlin(b.get('entryTime'))}); what was said before this line speaks of that old "
                "position, not of the one now.",
            }
        )
    if not moves:
        return list(talk)
    return sorted(list(talk) + moves, key=lambda m: m.get("at") or 0)


def lab_eyes_berlin(ms):
    import lab_eyes

    return lab_eyes.berlin(ms) if ms else "an earlier time"


def with_trade_position(chart, trade):
    """The snapshot with the trade's own position (D103): the snapshot is kept when the trader presses Go and the position can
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


def _head(trade):
    head = {
        "coin": trade["coin"],
        "timeframe": trade["tf"],
        "entryTime": _iso(trade["entryTime"]),
        # D130: when the trader set the order, when it is not the position's start
        **(
            {"orderSet": _iso(trade["orderAt"])}
            if isinstance(trade.get("orderAt"), (int, float))
            and trade["orderAt"] != trade["entryTime"]
            else {}
        ),
        "source": "the rules' setup"
        if trade["source"] == "rules"
        else "the trader's own trade",
        "name": trade.get("name") or None,
        "grade": trade.get("grade"),
        "whyOfTheGrade": trade.get("gradeWhy") or None,
        "quickAnswers": trade.get("tags") or [],
    }
    if trade.get("rules"):
        r = trade["rules"]
        head["rules"] = {
            k: r.get(k)
            for k in ("set", "kz", "level", "targetName", "plannedR")
            if r.get(k) is not None
        }
    return head


STORY_NOTE = """THE STORY BEFORE THE ENTRY (worked out from the trade's own timeframe candles closed before the entry and the levels on the
chart at the entry; minutes before the entry; facts, no judgement): the swing structure leading in, what the price did at each
level (a sweep: a wick through and the close back; a close through; a retest: back to a level closed through, the close holding),
the leg into the entry, the trigger candle, the last 24 candles' range and where the entry sits in it (0 the low, 100 the high),
the stop against the leg's extreme and the target against the range in ATR(14) of the timeframe, and every timeframe of the
Nexus table with or against the trade."""


SAID = {
    "must": "must",
    "nice": "nice to have",
    "valid": "still counts when",
    "invalid": "does not count when",
}


def settled_of(trade):
    """Claude's running list of what this review has settled (its newest answer that carries one), and what it called open."""
    for m in reversed(trade.get("dialog") or []):
        if m.get("from") == "claude" and m.get("settled"):
            return m["settled"], m.get("open") or []
    return [], []


def asked(trade):
    """Every question Claude asked in this review with the trader's answer to it: [(question, answer or None)]."""
    import re

    out, talk = [], trade.get("dialog") or []
    for k, m in enumerate(talk):
        if m.get("from") != "claude":
            continue
        found = re.findall(r"[^.?!\n]*\?", m.get("text") or "")
        if found:
            nxt = next((x for x in talk[k + 1 :] if x.get("from") == "trader"), None)
            out.append(
                (
                    found[-1].strip(),
                    (nxt.get("text") or "").strip()[:300] if nxt else None,
                )
            )
    return out


def _reviewed(t):
    return bool(t.get("grade") or (t.get("name") or "").strip() or t.get("dialog"))


def family(name):
    """The family of a setup's name: what stands before " / " (D100: "Asia High Touch, 5min CHoCH 0.5 / 15m trigger" is a
    variant of "Asia High Touch, 5min CHoCH 0.5"). A name without a variant is its own family."""
    return (name or "").strip().lower().split(" / ")[0].strip()


def record_text(trade, others):
    """The record of this trade's setup family across the trader's other reviewed trades (D100): how many, won and lost, the
    average R, and the steps most often broken, so Claude judges this trade against what the setup has done, not alone."""
    fam = family(trade.get("name"))
    if not fam:
        return "THE SETUP'S RECORD: (the trade has no name yet, so no record)"
    mine = [
        t
        for t in others or []
        if (_reviewed(t) or (t.get("result") or {}).get("exit") in ("target", "stop"))
        and not t.get("deletedAt")
        and family(t.get("name")) == fam
    ]
    rs = []
    for t in mine:
        res = t.get("result") or ((t.get("rules") or {}).get("outcome")) or {}
        if res.get("exit") in ("target", "stop") and isinstance(
            res.get("R"), (int, float)
        ):
            rs.append(float(res["R"]))
    broken = {}
    for t in mine:
        checks = next(
            (
                m["checks"]
                for m in reversed(t.get("dialog") or [])
                if m.get("from") == "claude" and m.get("checks")
            ),
            [],
        )
        for c in checks:
            if c.get("ok") == "no":
                broken[c["rule"]] = broken.get(c["rule"], 0) + 1
    if not mine:
        return (
            f'THE SETUP\'S RECORD ("{fam}"): no other reviewed trade of this family yet'
        )
    won, lost = sum(1 for r in rs if r > 0), sum(1 for r in rs if r < 0)
    avg = f", {sum(rs) / len(rs):+.2f}R a trade" if rs else ""
    worst = sorted(broken.items(), key=lambda x: -x[1])[:4]
    return (
        f'THE SETUP\'S RECORD ("{fam}", this trade apart): {len(mine)} reviewed trade{"s" if len(mine) != 1 else ""}, '
        f"{won} won, {lost} lost{avg}"
        + (", {} still open".format(len(mine) - len(rs)) if len(mine) - len(rs) else "")
        + (
            ". Steps broken there: " + "; ".join(f"{r} ({n})" for r, n in worst)
            if worst
            else ". No step broken there"
        )
        + "."
    )


def state_text(state, trade):
    """Every indicator on every timeframe at the entry (D103, cockpit/tools/entry-state.js): computed from the candles that
    closed by the entry with the chart's own ports, whatever the chart showed. One block per timeframe, Berlin time."""
    import lab_eyes

    if not state:
        return "EVERY TIMEFRAME AT THE ENTRY: (not worked out: no candle history here)"
    at = lab_eyes.order_at(trade)  # D130: the state is worked out to the order

    def when(ms):
        return lab_eyes.berlin(
            ms, day=lab_eyes.berlin(ms)[:-6] != lab_eyes.berlin(at)[:-6]
        )

    say = {
        "1m": "1m",
        "5m": "5m",
        "15m": "15m",
        "1h": "1H",
        "4h": "4H",
        "1d": "Daily",
        "1w": "Weekly",
    }
    out = []
    for tf in ("1w", "1d", "4h", "1h", "15m", "5m", "1m"):
        f = state.get(tf)
        if not f:
            continue
        sw, it, em, rsi = f["swing"], f["internal"], f["ema"], f["rsi"]
        piv = ", ".join(
            f"{x['label']} {x['price']:g} ({when(x['at'])})"
            for x in sw.get("last") or []
        )
        br = it.get("lastBreak")
        rows = [
            f"structure: swing {sw['bias']}"
            + (f" (last pivots {piv})" if piv else "")
            + f"; internal {it['state']}"
            + (
                f", last {br['kind']} {br['dir']} through {br['level']:g} on the {say[tf]} candle of {when(br.get('candle', br['at']))}"
                if br
                else ""
            ),
            f"EMA channel {em['state']}; RSI {rsi['value']}"
            + (
                f", last divergence {rsi['divergence']['kind']} (known {when(rsi['divergence']['known'])})"
                if rsi.get("divergence")
                else ""
            ),
        ]
        g = f["fvg"]

        def gap(z):
            seen = ", price came back into it" if z["touched"] else ", untouched"
            return (
                f"{z['dir']} {z['lo']:g} to {z['hi']:g} (from {when(z['from'])}{seen})"
            )

        rows.append(
            "FVG: "
            + "; ".join(
                x
                for x in [
                    f"entry inside {gap(g['inside'])}" if g.get("inside") else "",
                    f"nearest above {gap(g['above'])}" if g.get("above") else "",
                    f"nearest below {gap(g['below'])}" if g.get("below") else "",
                ]
                if x
            )
            if any(g.values())
            else "FVG: none open near"
        )
        lq = f["liquidity"]
        rows.append(
            "Liquidity Swings (untaken): "
            + "; ".join(
                x
                for x in [
                    f"above {lq['above']['price']:g} (since {when(lq['above']['since'])})"
                    if lq.get("above")
                    else "",
                    f"below {lq['below']['price']:g} (since {when(lq['below']['since'])})"
                    if lq.get("below")
                    else "",
                ]
                if x
            )
            if any(lq.values())
            else "Liquidity Swings: none untaken near"
        )
        sr = f["sr"]
        z = lambda c: f"{c['bottom']:g} to {c['top']:g}"  # noqa: E731
        rows.append(
            "S/R channels: "
            + "; ".join(
                x
                for x in [
                    f"entry inside {z(sr['inside'])}" if sr.get("inside") else "",
                    f"above {z(sr['above'])}" if sr.get("above") else "",
                    f"below {z(sr['below'])}" if sr.get("below") else "",
                ]
                if x
            )
            if any(sr.values())
            else "S/R channels: none"
        )
        v = f["volume"]
        legs = v.get("legs")
        rows.append(
            "volume: last candle "
            + (
                f"{v['lastVsAverage']:g} times the 20 before it"
                if v.get("lastVsAverage") is not None
                else "unknown"
            )
            + (
                f"; the last leg ({legs['last']}) {legs['ratio']:g} times the volume per candle of the leg before it"
                if legs and legs.get("ratio") is not None
                else ""
            )
        )
        out.append(f"{say[tf]} (closed to {when(f['closedTo'])}): " + " | ".join(rows))
    return """EVERY TIMEFRAME AT THE ENTRY (each indicator of the chart on each timeframe, worked out from the candles closed by the
entry with the chart's own ports, whatever the chart showed; above and below are from the entry price; nothing after the entry)
""" + "\n".join(out)


def flag_check_prompt(flag, trade, checks, line):
    """Does a flag still hold (D123)? Claude flagged that the system read this trade wrong; the system was fixed since. Claude
    reads the system's reading of the trade as the code reads it now and says whether the flag still holds."""
    side = "buy" if trade.get("side") == 1 else "sell"
    return f"""You flagged a fault in how the Nexus Cockpit reads a trade. The system was changed since. CHECK THE FLAG AGAINST THE
SYSTEM'S READING OF THE SAME TRADE AS IT IS NOW (below), and say whether it still holds.

THE FLAG (Berlin {flag.get("clock") or ""}): {flag.get("text")}
WHAT WAS DONE: {flag.get("fix") or "(not said)"}
THE TRADE: {trade.get("coin")} {side} on the {trade.get("tf")}, entry {trade.get("entry")}, stop {trade.get("stop")}, target {trade.get("target")}

THE ENTRY CHECKLIST, AS THE SYSTEM READS IT NOW:
{checks or "(not read)"}

THE LINE OF MOMENTS, AS THE SYSTEM READS IT NOW:
{line or "(none)"}

Answer with one line only:
GONE: <one sentence: what the reading says now that answers the flag>
or
HOLDS: <one sentence: what is still read wrong, by name and minute>
Judge only the thing the flag names. No em dashes."""


def parse_flag_check(text):
    """Claude's answer to a flag check: ("confirmed" or "still there", its reason), or None when it said neither."""
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        low = line.lower()
        if low.startswith("gone:"):
            return "confirmed", line.split(":", 1)[1].strip()[:300]
        if low.startswith("holds:"):
            return "still there", line.split(":", 1)[1].strip()[:300]
    return None


def notes_text(notes):
    """The open system notes for the prompt (D100): what the system is already known to miss, so Claude flags each thing once."""
    return (
        "\n".join(
            f"- {n.get('clock') or ''} {n.get('text')}".strip()
            for n in notes or []
            if n.get("text")
        )
        or "(none)"
    )


def others_text(trade, others):
    """The trader's other reviewed trades for the prompt, the most alike first (the same setup's name, then side, coin and
    timeframe), each with what its review taught: the grade and the why, the result, the quick answers, what was settled there
    and which steps of the script it kept and broke. A trade can look like another and not be the same: Claude says which one
    it resembles and what differs."""
    import lab_eyes

    low = lambda x: (x or "").strip().lower()  # noqa: E731

    def alike(t):
        same = bool(low(t.get("name"))) and low(t.get("name")) == low(trade.get("name"))
        return (
            4 * same
            + 2
            * (
                not same
                and bool(family(t.get("name")))
                and family(t.get("name")) == family(trade.get("name"))
            )
            + (t.get("side") == trade.get("side"))
            + (t.get("coin") == trade.get("coin"))
            + (t.get("tf") == trade.get("tf"))
        )

    # a trade with a result counts even before its review (D100: the trader's record is the trader's record)
    has_result = lambda t: (t.get("result") or {}).get("exit") in ("target", "stop")  # noqa: E731
    rows = []
    for t in sorted(
        (
            t
            for t in others or []
            if (_reviewed(t) or has_result(t)) and not t.get("deletedAt")
        ),
        key=lambda t: (-alike(t), -(t.get("entryTime") or 0)),
    )[:12]:
        res = t.get("result") or ((t.get("rules") or {}).get("outcome")) or {}
        how = (
            f"{'target' if res.get('exit') == 'target' else 'stop'} hit {res['R']:+.1f}R"
            if res.get("exit") in ("target", "stop")
            and isinstance(res.get("R"), (int, float))
            else "no result yet"
        )
        settled, _ = settled_of(t)
        checks = next(
            (
                m["checks"]
                for m in reversed(t.get("dialog") or [])
                if m.get("from") == "claude" and m.get("checks")
            ),
            [],
        )
        bits = [
            f"- {t['coin']} {'buy' if t.get('side') == 1 else 'sell'} {t.get('tf')}, {lab_eyes.berlin(t['entryTime'])}, "
            + (
                f'"{t["name"].strip()}"'
                if (t.get("name") or "").strip()
                else "no name yet"
            )
            + f", graded {t.get('grade') or 'not yet'}, {how}{'' if _reviewed(t) else ', not reviewed yet'}."
        ]
        if (t.get("gradeWhy") or "").strip():
            bits.append(f"Why: {t['gradeWhy'].strip()[:300]}")
        if t.get("tags"):
            bits.append("Quick answers: " + ", ".join(t["tags"][:8]) + ".")
        if settled:
            bits.append(
                "Settled there: " + "; ".join(x["text"] for x in settled[:12]) + "."
            )
        for word, key in (("Kept", "yes"), ("Broken", "no")):
            got = [c["rule"] for c in checks if c.get("ok") == key]
            if got:
                bits.append(f"{word} there: " + "; ".join(got[:8]) + ".")
        rows.append(" ".join(bits))
    return "\n".join(rows) or "(no other reviewed trade yet)"


def _drew(m):
    """What Claude offered to draw with a message, for the conversation as Claude reads it back: where it put each thing, so
    a drawing the trader moved shows as a correction."""
    said = []
    for a in m.get("actions") or []:
        if a.get("do") == "show" and a.get("price") is not None:
            said.append(f'a line "{a.get("label")}" at {a["price"]}')
        elif a.get("do") == "box":
            said.append(
                f'a zone "{a.get("label")}" from {a.get("bottom")} to {a.get("top")}'
            )
        elif a.get("do") == "leg":
            said.append(
                f'a leg "{a.get("label")}" from {a.get("price")} to {a.get("price2")}'
            )
    return (
        f" [you offered to draw: {'; '.join(said)}]"
        if said and m.get("from") == "claude"
        else ""
    )


def picture_text(
    trade,
    around=None,
    line=None,
    ground=None,
    others=None,
    story_=None,
    chart_now=None,
    checks=None,
    notes=None,
    state=None,
):
    """Everything Claude is given about a trade, the same for every button that asks it (the talk, the names, the why, the
    draft of the script, the phrasing; D72): the trade, what the two agreed and the setup's script, the other reviewed trades,
    what happened, the candles around it, the entry read, the chart at the entry and now, and the whole conversation with what
    it settled and what was already asked."""
    dump = lambda x: json.dumps(x, separators=(",", ":"))  # noqa: E731
    now = compact_chart(chart_now)
    # D103: the snapshot kept at Go with the trade's own position and its FVG, liquidity and S/R lists worked out fresh
    entry_chart = fresh_chart(
        with_trade_position(trade.get("entryChart"), trade), state
    )
    at_entry = compact_chart(entry_chart)
    talk = (trade.get("dialog") or [])[-80:]
    history = (
        "\n".join(
            f"{m['from'].upper()}: {(m.get('text') or '')[:1500]}{_drew(m)}"
            if m.get("from") != "move"
            else m["text"]
            for m in with_moves(talk, trade)
        )
        or "(none yet)"
    )
    settled, still = settled_of(trade)
    was = (
        "\n".join(f"- [{SAID.get(x.get('kind'), 'must')}] {x['text']}" for x in settled)
        or "(nothing yet)"
    )
    qa = (
        "\n".join(
            f"- Q: {q}\n  A: {a if a else '(not answered yet)'}"
            for q, a in asked(trade)
        )
        or "(none yet)"
    )
    return f"""{_agreed(trade, ground, others)}

THE TRADE
{dump(_head(trade))}

{record_text(trade, others)}

THE TRADER'S OTHER REVIEWED TRADES (the most alike first: the same name, then the same family; what was settled for the same
setup's name holds for this trade too)
{others_text(trade, others)}

{checklist_text(checks) or "THE ENTRY CHECKLIST: (not worked out: no candles)"}

KNOWN SYSTEM NOTES (what the system's own reading is already known to miss or read wrong, open until a fix with a test closes
it; never flag one of these again)
{notes_text(notes)}

{state_text(state, trade)}

WHAT HAPPENED, AS THE TRADER SEES IT LISTED BESIDE THE CHART (a line of moments they click to move the replay, each read from
the market map and the candles and only from when it was known; speak of these moments by their clock times, and tell the
story of the trade along this line)
{moments_text(line)}

AROUND THE TRADE (worked out from the candles, exact; every clock time is Berlin time: the sessions with their highs and lows,
every name each price carries, what each timeframe last did at those levels, the EMA channel and the RSI of each timeframe at
the entry, and how the trade went after its entry. The part after the entry is hindsight: use it to teach, never to judge the
entry.)
{dump(around) if around else "(no candles)"}

WHAT HAPPENED, AS YOU TOLD IT (the story the trader reads above the system's line; when the trader corrects it, they are right)
{told_text(trade)}

THE ENTRY READ (where the entry, the stop and the target sit against the chart at the entry)
{dump(entry_read(trade, entry_chart))}

{STORY_NOTE}
{dump(story_) if story_ else "(no candles)"}

THE CHART AT THE ENTRY (Nexus and the other indicators as data: structure, levels, FVGs with whether each was still forming,
liquidity, S/R, EMA, RSI, volume, the trader's drawings; times here are UTC; nothing after the entry. It was kept when the
trader pressed Go, by the chart of that day and for the timeframe open then: where it differs from EVERY TIMEFRAME AT THE
ENTRY, that one holds, it is worked out fresh; the position in it is the trade's own)
{dump(at_entry) if at_entry else "(not stored yet)"}

THE CHART NOW (the trader's replay moment and drawings as data, when different from the entry; times UTC. A drawing marked
"by": "claude" is one you offered and the trader put on the chart: if it stands somewhere else than you said, the trader moved
it to correct you)
{dump(now) if now and (not at_entry or now.get("moment") != at_entry.get("moment") or now.get("drawings") != at_entry.get("drawings")) else "(the same as at the entry)"}

THE CONVERSATION SO FAR, WHOLE (as the trader left it: messages they deleted or edited are gone or changed)
{history}

SETTLED IN THIS REVIEW SO FAR (your own list from your last answer)
{was}
STILL OPEN, AS YOU SAID LAST: {"; ".join(still) or "(nothing listed)"}

QUESTIONS YOU ALREADY ASKED IN THIS REVIEW, WITH THE ANSWERS
{qa}"""


def suggest_prompt(
    trade,
    what,
    story_,
    names,
    around=None,
    line=None,
    ground=None,
    others=None,
    checks=None,
    state=None,
):
    """The prompt for Claude's three names of a setup, or three lines of why for its grade (D54): precise, from the facts, and
    from the same picture the conversation has (D72)."""
    dump = lambda x: json.dumps(x, separators=(",", ":"))  # noqa: E731
    grade = trade.get("grade")
    if what == "names":
        ask = """Suggest three short names (two to six words, plain English, no em dashes) for this trade's setup, so each kind of
setup can be found, graded and tested as its own strategy. Name what actually happened, from the facts below: the level and its
timeframe and what the price did there just before the entry (swept, closed through, retested), the trigger, the killzone, and
the timeframes it trades with. Use the words the trader used in the conversation. Reuse a name already in use (the other
trades' names too) only when the setup is the same kind; when it looks alike but differs, the name says the difference. Answer
with the three names only, one per line, no numbering."""
    else:
        ask = f"""The trader graded this trade {grade}. Suggest three different one-line reasons (at most 20 words each)
why it is {grade}, in the plain words a trader would write in a journal, no em dashes. Each is built on the facts below: what the level did
just before the entry, the trigger, where the stop sits (beyond the leg's extreme or inside it) and where the target sits (at
which level, inside or beyond the range, what is in the way), and the timeframes with or against it. Name the levels by their
names. At most one price or number in a line, and no ATR figures: say "tight", "just inside the high" or "with room" for them.
A Skip names what breaks the setup. Use what the trader already said and what the review settled where it fits. Answer with the three lines only, one per line, no numbering."""
    return f"""A day trader reviews trades in the Nexus Cockpit's Review to find what makes an A+ or A setup. Be precise and
objective: every word must be true of this chart.

{ask}

NAMES IN USE: {dump(names)}

{picture_text(trade, around, line, ground, others, story_, checks=checks, state=state)}

HOW THE RULES' SETUPS ARE FOUND (only for a setup the rules found)
{RULES}"""


def told_text(trade):
    """The story of the trade as Claude wrote it and the trader reads it (D77)."""
    return (
        "\n".join(f"{x['clock']}  {x['text']}" for x in trade.get("story") or [])
        or "(not written yet)"
    )


def story_prompt(
    trade,
    candles,
    around=None,
    line=None,
    ground=None,
    others=None,
    story_=None,
    checks=None,
    picture=None,
    state=None,
):
    """The prompt for what happened, told by Claude (D77): from the system's observations and the candles themselves, a few
    lines the trader reads first, each at its exact moment."""
    return f"""{_eyes(picture)}You and a day trader review trades in the Nexus Cockpit. WRITE WHAT HAPPENED on this trade: the story a good
trader would tell at the chart, from what led in to how it ended. The trader reads it first and clicks a line to see that
moment, so every line must be true of the candles below and stand at the right minute.

Answer with these lines only, nothing before or after:
STORY: <Berlin HH:MM> | <one plain sentence, at most 22 words>
Five to eight lines, in the order of time. Tell it as cause and effect, not as a list of indicators: where the higher
timeframes stood and which level price was working (one line), the move into that level and what price did there (a sweep,
a touch, a close through), the trigger on the trade's timeframe, the entry and what it sat in, the worst moment, the exit,
and what price did after when that teaches something. Say a timeframe when it matters ("the 15m candle of 09:00"). Leave out
what does not belong to this trade's idea, even when the system saw it.
Read the chart top down, as the trader does: the structure of the higher timeframes first (Daily, 4H, 1H swing and
internal), then the levels nearest the price above and below it (today's sessions, the previous day's and 4H levels, the
liquidity and the S/R zones there), then the trade's own timeframe. Today's Asia and London are what count in a London trade;
yesterday's New York sessions are far behind them and are named only when nothing of today is at that price.
THE TALK IS THE TRADER'S OWN ACCOUNT (D84): when the two of you talked the trade through (THE CONVERSATION below), tell
the story along it: what the trader saw and why they took the trade, what you settled, in their words, each at its minute in
the facts. Where the trader corrected you or the system, they are right. Where the facts show something the talk did not
name, it may stand as one line.
Time: a thing that happens inside a candle stands at its own minute (read it from the 1m candles: the minute of the high of
a sweep, the minute price traded at the entry); a candle's close stands at the close. Never a time you cannot point to in the
candles. Names of levels as the trader says them. At most one price in the whole story. No em dashes.

{outcome_text(trade, line)}

THE CANDLES (Berlin time, open time of each candle, then open high low close volume)
{candles}

{picture_text(trade, around, line, ground, others, story_, checks=checks, state=state)}"""


R_SAID = re.compile(r"([-+]?\d+(?:\.\d+)?)\s?R\b")
HIT = r"(?:closes? |runs? |trades? |goes? |breaks? |pushes? )?(?:through|past|beyond|over|above|below|into|to|at|hits?|takes?|took|tags?|tagged|reach(?:es|ed)?|fills?|triggers?)"


def outcome_text(trade, line):
    """The trade's outcome as fixed facts for the story (D81): the trade rows of the line (the fill, the worst point, the exit)
    and what never happened (the stop on a trade that hit its target, the target on a stopped one)."""
    rows = [m for m in (line or []) if m.get("kind") == "trade"]
    if not rows:
        return ""
    res = (trade.get("result") or {}).get("exit")
    never = {
        "target": "The stop was never touched",
        "stop": "The target was never reached",
    }.get(res, "")
    return (
        "THE OUTCOME (fixed facts; every line of the story must agree with them): "
        + "; ".join(f"{m['text']} at {m['clock']}" for m in rows)
        + "."
        + (f" {never}." if never else "")
    )


def check_story(story, trade, line):
    """The lines of a story that contradict the trade's outcome (D81), each with why: the stop hit on a trade that reached its
    target (or the other way round), the exit at another minute than the one the candles gave, a loss deeper than the worst
    point. 2026-10-07: Claude told "through the stop, -1R" at 10:10 on a trade whose worst point was -0.7R and whose target
    was hit at 11:16; the 10:10 candle's high was 122.04 against a stop at 122.26."""
    res = (trade.get("result") or {}).get("exit")
    rows = [m for m in (line or []) if m.get("kind") == "trade"]
    exit_at = next((m["t"] for m in rows if m.get("part") == "exit"), None)
    exit_clock = next((m["clock"] for m in rows if m.get("part") == "exit"), None)
    worst = None
    for m in rows:
        w = re.search(r"Worst point: ([-+]?\d+(?:\.\d+)?)R", m.get("text") or "")
        if w:
            worst = float(w.group(1))
    if res == "stop" and (trade.get("result") or {}).get("R") is not None:
        worst = min(worst if worst is not None else 0, float(trade["result"]["R"]))
    wrong = []
    for x in story or []:
        low = x["text"].lower()
        rs = [float(v) for v in R_SAID.findall(x["text"])]
        stop_hit = "stop" in low and (
            any(v <= -0.95 for v in rs)
            or re.search(HIT + r" (?:the |your |its |his |her )?stop\b", low)
            or re.search(
                r"stop(?:ped)? (?:is |was |gets |got )?(?:hit|taken|triggered|out)", low
            )
        )
        target_hit = "target" in low and (
            re.search(HIT + r" (?:the |your |its |his |her )?target\b", low)
            or re.search(
                r"target (?:is |was |gets |got )?(?:hit|reached|filled|taken)", low
            )
            or any(v >= 0.95 for v in rs)
        )
        if res == "target" and stop_hit:
            wrong.append((x, "the stop was never touched"))
        elif res == "stop" and target_hit:
            wrong.append((x, "the target was never reached"))
        elif (
            exit_at is not None
            and ((res == "target" and target_hit) or (res == "stop" and stop_hit))
            and abs(int(x["t"]) - int(exit_at)) > 10 * 60 * 1000
        ):
            wrong.append((x, f"the {res} was hit at {exit_clock}"))
        elif worst is not None and any(v < worst - 0.05 for v in rs if v < 0):
            wrong.append((x, f"the worst point was {worst:g}R"))
    return wrong


def wrong_text(wrong):
    """What Claude is told when its story had wrong lines (D81): the lines and why, and the ask to tell it again."""
    return (
        "YOUR LAST STORY HAD LINES THAT CONTRADICT THE OUTCOME. Tell the whole story again, with these put right:\n"
        + "\n".join(f"- {x['clock']} | {x['text']}  <- {why}" for x, why in wrong)
    )


def redo_prompt(
    trade,
    candles,
    around=None,
    line=None,
    ground=None,
    others=None,
    story_=None,
    checks=None,
    picture=None,
    state=None,
    setup=None,
):
    """The prompt for Claude's whole new review of a trade (D88): one answer with what happened, the verdict, the setup's script
    lines and what the system's own reading missed, from everything there is about the trade."""
    return f"""{_eyes(picture)}You and a day trader review trades in the Nexus Cockpit to define the trader's setups. REDO THIS REVIEW, WHOLE and
clean, with everything below: the whole conversation (what the trader saw and why they took it, what you two settled; where the
trader corrected you or the system, they are right), the entry checklist and every fact of the line with its minute, the
candles, the chart at the entry with every indicator, the outcome, the trader's other trades and their scripts, and the review
as it stands (what happened, the verdict, the script). Make the parts agree with each other and with the facts. The trader
reads your review beside theirs and takes what is right.

Answer with these lines only, nothing before or after, in this order:
STORY: <Berlin HH:MM> | <one plain sentence, at most 22 words>       five to eight lines, in the order of time: the higher
timeframes and the level price was working, the move into it and what price did there, the trigger, the entry and what it sat
in, the worst moment, the exit, and what price did after when that teaches something. Every line true of the candles at its
minute, and agreeing with THE OUTCOME. At most one price in the whole story.
RIGHT: <a short label, two to five words: one thing that was right about this trade>      three to six lines
BETTER: <a short label: one thing that was wrong, or to do better next time>               none to four lines
GRADE: <A+ or A or Skip> | <one line, at most 20 words, in the trader's words: why that grade>
NAME: <the setup's name, two to six words, in the trader's words>     one to three lines; the trade's own name first when it
has one; a name of the trader's other trades word for word when it is the same setup
STEP: must | <the step, one plain sentence> | <Berlin HH:MM where it happened on this trade, or empty> | <what it rests on, one of: {CONCEPTS}>
STEP: nice | <a step that makes the setup better but that it can do without> | <HH:MM or empty> | <what it rests on>
VALID: <a case where the setup still counts>      INVALID: <what makes it not this setup>      up to four of each
SYSTEM: <Berlin HH:MM> | <what the system's own reading (the entry checklist, the line of moments, the facts) missed or read
wrong at that minute, against the candles and the conversation, in one sentence>      none to five lines; only what is really
wrong or missing and that this trader trades on, never a matter of opinion
Labels, steps and lines say what the chart shows, never a guess, never a price in a label or a step. No em dashes.
{setup_text(setup)}
{outcome_text(trade, line)}

THE CANDLES (Berlin time, open time of each candle, then open high low close volume)
{candles}

{picture_text(trade, around, line, ground, others, story_, checks=checks, state=state)}"""


def setup_text(setup):
    """The trade's setup in the trader's words, for Claude's redo of a whole setup (D119): its name, given, and what makes it."""
    if not setup:
        return ""
    return f"""
THIS TRADE'S SETUP, IN THE TRADER'S WORDS (it holds over anything else below that says otherwise):
The setup is {setup["name"]}. Your first NAME line is exactly that name. {setup["brief"]}
The setup trades both ways: write RIGHT, BETTER and the GRADE line for this trade as it was, and every STEP, VALID and INVALID
line so that it holds for a sell and a buy alike (the Asia high or low, the previous day's high or low, demand or supply).
"""


def setup_script_prompt(name, brief, trades, script=None, agreed=None):
    """The one script of a setup (D119), written by Claude from every trade of it: the steps for both directions, merged, each
    rule once. trades: [{title, talk, settled, story, checks, outcome}] in the trader's words and the system's facts."""

    def block(x):
        settled = (
            "\n".join(f"  {s['kind']} | {s['text']}" for s in x.get("settled") or [])
            or "  (none)"
        )
        return f"""--- {x["title"]}
THE TALK (the trader's words are the truth about what they saw and why):
{x["talk"] or "(no talk)"}
WHAT THE TALK SETTLED:
{settled}
WHAT HAPPENED:
{x["story"] or "(not written)"}
THE ENTRY CHECKLIST:
{x["checks"] or "(not read)"}
{x["outcome"] or ""}"""

    now = (
        "\n".join(
            f"  {g['kind']} | {'must' if g.get('must', True) else 'nice'} | {g['text']}"
            for g in script or []
        )
        or "  (none)"
    )
    common = "\n".join(f"  {g['text']}" for g in agreed or []) or "  (none)"
    return f"""You and a day trader define the trader's setups in the Nexus Cockpit. WRITE THE ONE SCRIPT of the setup {name}: the
steps that make it, in the order they happen, exact enough that a program could later find the same thing on a chart, from
every trade of it below. This is a rewrite: the script as it stands (below) holds the same rule two and three times in other
words and some lines contradict each other. Merge them: each rule once, in its clearest wording, the trader's own words first;
where two lines disagree, the trader's latest words hold.

THE SETUP, IN THE TRADER'S WORDS (it holds over anything else below):
{brief}

BOTH DIRECTIONS: the setup trades both ways. Every line holds for a sell and a buy alike: write "the Asia high or low", "the
previous day's high or low", "demand or supply", "the other way", "toward the sweep", never one side alone. Never a price, never a
date, never a time of a trade (the steps leave the time empty).

Answer with these lines only, nothing before or after:
STEP: must | <the step, one plain sentence> | | <what it rests on, one of: {CONCEPTS}>
STEP: nice | <a step that makes the setup better but that it can do without> | | <what it rests on>
VALID: <a case where the setup still counts>
INVALID: <what makes it not this setup, or cancels the order>
Five to ten steps, each at most 24 words; up to six VALID and six INVALID lines, each at most 22 words, one condition a line.
Mark as must only what the trader treats as needed. Never the trader's state before the entry (which trade of the day, the R
before it, the risk, FOMO, revenge): the script finds setups on the chart, it never judges the trader. No em dashes.

THE SCRIPT AS IT STANDS (to merge, not to repeat):
{now}

AGREED FOR EVERY TRADE (true here too, no need to repeat it unless it is a step of this setup):
{common}

THE TRADES OF {name}:
{chr(10).join(block(x) for x in trades)}"""


def parse_system(text, entry_ms):
    """The SYSTEM lines of Claude's new review (D88): what the system's reading missed, each at its minute. A line whose time
    cannot be read is dropped."""
    import lab_eyes

    out = []
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        if not line.lower().startswith("system:"):
            continue
        parts = [x.strip() for x in line.split(":", 1)[1].split("|", 1)]
        t = lab_eyes.moment_of(parts[0], entry_ms) if len(parts) == 2 else None
        if t is not None and parts[1]:
            out.append(
                {"t": t, "clock": lab_eyes.berlin(t, day=False), "text": parts[1][:300]}
            )
    return out[:8]


def parse_redo(text, entry_ms):
    """Claude's whole new review told apart (D88)."""
    sc = parse_script(text, entry_ms)
    return {
        "story": parse_story(text, entry_ms),
        "verdict": parse_verdict(text),
        "script": {k: sc[k] for k in ("steps", "valid", "invalid")},
        "system": parse_system(text, entry_ms),
    }


def parse_story(text, entry_ms):
    """Claude's story told apart: [{t, clock, text}], each line at its moment (Berlin time near the entry). A line whose time
    cannot be read is dropped."""
    import lab_eyes

    out = []
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        if not line.lower().startswith("story:"):
            continue
        parts = [x.strip() for x in line.split(":", 1)[1].split("|", 1)]
        t = lab_eyes.moment_of(parts[0], entry_ms) if len(parts) == 2 else None
        if t is not None and parts[1]:
            out.append(
                {
                    "t": t,
                    "clock": lab_eyes.berlin(
                        t, day=lab_eyes.berlin(t)[:-6] != lab_eyes.berlin(entry_ms)[:-6]
                    ),
                    "text": parts[1][:300],
                }
            )
    return sorted(out, key=lambda x: x["t"])[:10]


def verdict_prompt(
    trade,
    labels,
    around=None,
    line=None,
    ground=None,
    others=None,
    story_=None,
    checks=None,
    picture=None,
    state=None,
    system=None,
):
    """The prompt for the verdict Claude proposes (D76): the short answers the trader picks from, and the grade it would give,
    from the whole review of this trade and the trader's other trades. A system trade (D160) also gets its lesson asked."""
    return f"""{_eyes(picture)}You and a day trader review trades in the Nexus Cockpit to define the trader's setups. PROPOSE THE VERDICT on this
trade, for the trader to pick from. You know the whole review and the trader's other trades (below): judge this trade by the
trader's own standards as they show there, not by yours, and judge the process before the result (a loss with the rules kept
is a good trade; a win that broke the setup's script is not).

Answer with these lines only, nothing before or after:
RIGHT: <a short label, two to five words: one thing that was right about this trade>      three to six lines
BETTER: <a short label: one thing that was wrong, or to do better next time>               none to four lines; none when nothing was
GRADE: <A+ or A or Skip> | <one line, at most 20 words, in the trader's words: why that grade>
NAME: <the setup's name, two to six words, in the trader's words>                          one to three lines; when the trade
already has a name, that name first; when one of the trader's other trades is the same setup, its name word for word
Each label says one fact of THIS trade that the chart or the conversation shows; never a guess, never a price. Where a label
already in use (below) says the same thing, use it word for word, so one label means one thing on every trade. A broken step
of the setup's script is a BETTER line. No em dashes.

{lesson_ask(system)}LABELS ALREADY IN USE: {", ".join(labels) or "(none yet)"}

{picture_text(trade, around, line, ground, others, story_, checks=checks, state=state)}"""


# D160: why a system trade lost, in one of these words, so the setup's review can count them
CAUSES = {
    "variance": "the setup was read right and its rules kept: the market did not follow",
    "detector": "the detector misread the chart: what it saw is not what the chart shows",
    "entry": "the entry was wrong: too early, too late or at the wrong price",
    "stop": "the stop was wrong: too tight, or not past the level that mattered",
    "target": "the target was wrong: past a level that stopped the move",
    "context": "the timeframes above or the session were against the trade",
    "invalid": "this is not a valid setup at all: it should not have been raised",
}


def lesson_ask(system):
    """The lines a system trade's verdict adds (D160): the cause, its evidence, the lesson position and how sure."""
    if not system:
        return ""
    causes = "\n".join(f"  {k}: {v}" for k, v in CAUSES.items())
    return f"""THIS TRADE WAS RAISED BY THE SYSTEM, NOT BY THE TRADER: setup {system.get("setup") or "(unnamed)"}, {system.get("result") or "result not known"}.
Judge the system, not the trader, by the system's own rules: its setups trade every window of the day on purpose, the
killzones and the windows between them (After London, New York midday, After New York PM), weekends included, so a trade's
window or day is never what makes it invalid; invalid means the setup's own steps did not happen on the chart. Read every
swing as the last leg and the one before it on that timeframe (higher high and higher low is up, lower high and lower low is
down, a live leg past the last extreme overrides), and name a timeframe against the trade only when its two legs say so.
One standard for every trade (the second reader, 2026-10-20): the grade is Skip only when a step of THIS setup's own rule did
not happen on the chart; the higher timeframes against the trade, the trader's own script, a zone or a level the setup never
asked for are the cause context (or target, entry, stop), with the grade A, because the system kept its rule. The detector's
level rule is by design: a reference level taken before the window opened becomes the gap's extreme, so a level that is not
the session's own high or low is not an error. Every clock time is Berlin time.
Add these lines too:
CAUSE: <one word from the list> | <the evidence: one fact of the chart or the line of moments, with its minute in Berlin time>
LESSON: <entry price> | <stop price> | <target price> | <one line: why this position is the better one>      none when the
cause is variance or invalid; a price that stays the system's is written as same
CONFIDENCE: <low or medium or high> | <one line: what would change your mind>
THE CAUSES:
{causes}
The lesson is a position the setup's rule could have given at the same moment, from what was known then: never one read from
what came after. A stop that sits where the move later turned is hindsight, not a lesson. Each price of the LESSON line
sits at a level the chart showed before the order and the why names that level and the minute it was made (the leg's 0.5
from its high and low, a session high or low, a previous period's high or low, a zone's edge); a price within a few ticks
of a high or low made after the order, with no such level there, is hindsight and is not written. The system plays your
LESSON position on the same minutes: name a cause only when changing that part would have changed the result.

"""


def trader_turn_prompt(trade, finding, dialog, line):
    """D162: the trader's next message in the talk, written by Claude from the facts of a system trade (the trader, 2026-10-19:
    "review as if I'm the one reviewing it ... start, talk it through, wait for the Claude that exists in the application"). The
    first turn tells what the trader saw before the entry; later turns answer what the app's Claude asked, from the facts; when
    the app's Claude says it is done, or nothing is open, the answer is the single word FINISH."""
    facts = (
        "\n".join(
            f"  {_iso(x.get('t'))[11:16] if isinstance(x.get('t'), (int, float)) else ''}  {x.get('text')}"
            for x in (finding or {}).get("facts") or []
        )
        or "  (none)"
    )
    talk = (
        "\n".join(
            f"{'CLAUDE' if m.get('from') == 'claude' else 'TRADER'}: {m.get('text')}"
            + (f"\n  (open: {'; '.join(m['open'])})" if m.get("open") else "")
            + ("\n  (Claude says it is done)" if m.get("done") else "")
            for m in dialog or []
        )
        or "(the talk has not started)"
    )
    r = (finding or {}).get("result") or {}
    return f"""You write the trader's side of a trade review in the Nexus Cockpit. The trader is a day trader who speaks plainly, in
short sentences, in the first person, and names levels, sessions and timeframes by their names. The trade was raised by the
trader's own system (the setup below), it ran by the system's rules and it {"lost" if r.get("R", 0) <= 0 else "won"}. The trader
reviews it with the Cockpit's Claude to learn why: they are honest about the loss, never defensive, never inventing a feeling or
a fact that is not below.

THE TRADE: {trade.get("coin")} {"buy" if trade.get("side") == 1 else "sell"} on the {trade.get("tf")}, entry {trade.get("entry")}, stop {trade.get("stop")}, target {trade.get("target")}, the order at {_iso(trade.get("orderAt") or trade.get("entryTime"))[11:16]} Berlin.
THE SETUP: {(finding or {}).get("setup") or trade.get("name") or "(unnamed)"}
THE FACTS THE SYSTEM RECORDED AT THE ORDER (the only facts you may use):
{facts}
THE LINE OF MOMENTS (what the chart showed, in Berlin time):
{moments_text(line)[:3000]}

THE TALK SO FAR:
{talk}

Write the trader's next message only, nothing else: two to four sentences. The first message tells what the trader saw before
the entry and why the system took it, then asks Claude what it sees. A later message answers every open point of Claude's last
message from the facts above (when the facts do not say, say so in one clause and move on), and adds one honest doubt about the
trade when there is one. Never repeat a point already made in the talk: when Claude's open points are ones the trader already
answered, write exactly FINISH. When Claude says it is done, or its last message has nothing open and the trader has answered
twice or more, write exactly FINISH. No em dashes, no semicolons, no lists."""


def parse_lesson(text):
    """A system trade's lesson told apart (D160): {cause, evidence, entry, stop, target, why, confidence, unsure}. None without
    a known cause. A price written as same stays None (the system's own)."""
    out = {}
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        low = line.lower()
        body = line.split(":", 1)[1].strip(" *") if ":" in line else ""
        parts = [x.strip() for x in body.split("|")]
        if low.startswith("cause:") and "cause" not in out:
            word = parts[0].lower().strip(" .")
            if word in CAUSES:
                out["cause"], out["evidence"] = (
                    word,
                    plain_text(parts[1] if len(parts) > 1 else "")[:300],
                )
        elif low.startswith("lesson:") and "why" not in out and len(parts) >= 3:
            for k, v in zip(("entry", "stop", "target"), parts[:3]):
                out[k] = (
                    None if v.lower().strip(" .") in ("same", "none", "") else _price(v)
                )
            out["why"] = plain_text(parts[3] if len(parts) > 3 else "")[:300]
        elif low.startswith("confidence:") and "confidence" not in out:
            word = parts[0].lower().strip(" .")
            if word in ("low", "medium", "high"):
                out["confidence"], out["unsure"] = (
                    word,
                    plain_text(parts[1] if len(parts) > 1 else "")[:300],
                )
    if "cause" not in out:
        return None
    if out["cause"] in (
        "variance",
        "invalid",
    ):  # nothing to move: the rule held, or the setup should not exist
        out.update(entry=None, stop=None, target=None)
    out.setdefault("why", "")
    out.setdefault("confidence", "low")
    out.setdefault("unsure", "")
    for k in ("entry", "stop", "target"):
        out.setdefault(k, None)
    return out


def parse_verdict(text):
    """Claude's proposal told apart: what was right, what to do better, the grade and its reason. A wrong line is dropped."""
    right, better, grade, why, names = [], [], None, "", []
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        low = line.lower()
        body = line.split(":", 1)[1].strip(" .*") if ":" in line else ""
        if low.startswith("right:") and body and body not in right:
            right.append(body[:80])
        elif low.startswith("better:") and body and body not in better:
            better.append(body[:80])
        elif low.startswith("name:") and body and body not in names:
            names.append(body[:60])
        elif low.startswith("grade:") and grade is None:
            parts = [x.strip() for x in body.split("|", 1)]
            if parts[0] in ("A+", "A", "Skip"):
                grade, why = parts[0], (parts[1] if len(parts) > 1 else "")[:300]
    return {
        "right": right[:6],
        "better": [x for x in better if x not in right][:4],
        "grade": grade,
        "why": why,
        "names": names[:3],
        "lesson": parse_lesson(text),
    }


def phrase_prompt(
    trade,
    text,
    around=None,
    line=None,
    ground=None,
    others=None,
    story_=None,
    checks=None,
    state=None,
):
    """The prompt for phrasing what the trader wrote quickly: their own points in clear words, with the chart and the
    conversation at hand so every name of a level and every clock time is the right one (D72)."""
    return f"""A day trader is reviewing a trade in the Nexus Cockpit's Review and wrote this quickly. Rewrite it clearly in the
trader's own voice (first person), plain English, short sentences, no em dashes, at most 120 words; a question stays a question.
Keep every point and its meaning; add nothing, no advice, no judgement; keep their trading terms (CHoCH, BOS, FVG, sweep,
liquidity, killzone, HH, HL, LH, LL, S/R). Use what is below only to get the names of levels, the timeframes and the clock
times right where the trader meant them: never to add a point they did not make. Answer with the rewritten text only.

{picture_text(trade, around, line, ground, others, story_, checks=checks, state=state)}

THE TRADER'S TEXT
{text.strip()}"""


COCKPIT = """THE COCKPIT: what the trader and you have. Read everything by these names, on every timeframe from 1m to Weekly.
- The Nexus indicator: market structure, swing (pivot length 10) and internal (length 1), with HH, HL, LH and LL. CHoCH and BOS
  breaks, on a closed candle only. The EMA channel (fast 8, slow 14), confluence and never the bias. The sessions Asia, London,
  New York AM, New York lunch and New York PM as boxes, their highs and lows extended until price trades through them. The
  previous 4H, previous day and previous week high and low. The equal highs and equal lows. The Market Direction Table: one row per
  timeframe from Weekly to 1m with internal, swing and EMA.
- Also in Nexus: the trader's FVG (a strong middle candle and a gap of at least 0.1 percent, drawn until price comes back into
  it), Liquidity Swings (levels drawn until taken), S/R channels, and the RSI pane (RSI 14 with its divergence). Volume under the
  chart.
- The drawing tools, the trader's and yours: horizontal ray (DO: show), zone (DO: box), leg, a line between two points (DO:
  leg), fib with the trader's levels, 1 at the leg's start, 0 at its end, 0.5 the entry, -0.236 and -0.618 the targets (DO: fib),
  long and short position (the trade's own, DO: try for another stop or target), and measure (price, percent, candles, time and R
  between two points).
- THE ENTRY CHECKLIST, THE LINE OF MOMENTS and EVERY TIMEFRAME AT THE ENTRY below are read from these same modules as the chart
  draws them: a level price traded through before the entry is marked taken, a gap price came back into is not drawn."""


VOICE = """HOW TO ANSWER
You are at the chart with the trader. They know this trade: never describe it back to them.
- At most 70 words, plain words, no tables, no headings, no lists. Never a dash of any kind as punctuation and never a
  semicolon: a comma or a full stop instead.
- Lay it out one point a line: a point with a label leads with it ("The checklist backs it:", "Against it:", "Unlike Sun 4
  Oct,"), each on its own line; the closing question alone on the last line.
- Read top down, as the trader does: higher timeframes' structure, then the levels nearest the price above and below it
  (today's sessions, the previous day's and 4H levels, the liquidity and the S/R zones), then the trade's timeframe.
  Yesterday's New York sessions are far behind today's Asia and London: name them only when nothing of today is there.
- Say things by their names (the Asia high, the 5m change of character, the 0.5 of the leg) and by Berlin clock times, as
  the trader does. At most one price in the whole answer, and only when the price is the point. No ATR, no percentages.
- The trader's words for things are theirs: learn them, never correct their vocabulary. What you two agreed (below) holds.
- When the chart agrees with the trader, say so in a few words and build on it. When it does not, say once what you see and
  where, by name and time.
- End with ONE thing: the question that moves this review on, or one thing to try. Never both, never a list of questions.
  When you are done (below), end with neither.

After the answer, on lines of their own, offer up to three things the trader can click, only ones that help right now and
none you offered before:
DO: show | <label> | <price> | <Berlin HH:MM, or empty>      marks that level (from that moment) on the chart
DO: goto | <Berlin HH:MM> | <label>                            moves the replay to that moment
DO: try | <stop price> | <target price, or empty> | <label>    draws that position beside the trader's, to compare how it did
DO: why | <one line in the trader's own words, to use as the why of the grade>
DO: name | <a name for this setup>
DO: remember | <one sentence you two now agree on, in the trader's words, true for every later trade>
DO: box | <label> | <top price> | <bottom price> | <from Berlin HH:MM> | <to HH:MM, or empty>     draws that zone on the chart
DO: leg | <label> | <from HH:MM> | <price> | <to HH:MM> | <price>     draws that leg (a line between two points) on the chart
DO: fib | <label> | <from HH:MM> | <price, the leg's start, its 1> | <to HH:MM> | <price, the leg's end, its 0>     draws the trader's fib on that leg
DO: order | <Berlin HH:MM> | <why, in a few words>     offers to set when the trader placed the order: the system reads the trade to that minute
Draw what you mean when words are not enough, with the tool the trader would use (THE COCKPIT, above): a fib for a leg you read
the 0.5 or the targets from (DO: fib, never a leg for it), a zone for an entry zone, a leg for a move. The trader moves it where
it belongs, and you see where it stands in THE CHART NOW. A fib the trader drew is on the chart already (your fib 0.5 and the
others below): read it before you draw one of your own. A moved drawing is a correction: take it, and say in a few
words what you now read differently.
WHEN THE ORDER WAS SET (orderSet in the trade, else the entry time) is what the checklist, the line and the facts read to: what
came after it the trader could not see. When the trader's words or the candles put the order at another minute (the fib drawn to
a low that came later, the order set when a candle closed, a fill the trade could not have had then), say so in a few words and
offer DO: order with that minute, once. The trader decides. The order fills where the position fills, so never offer a minute
after the fill.

THE SCRIPT IS THE GOAL. This review ends in the setup's script: what a program needs to find such a trade by itself. It needs
eight things: the level and how it is taken; the trigger; the entry; the stop; the target; the time window; what cancels the
order before it fills; and which higher timeframe states still count. The system finds setups on the chart, it never judges the
trader (D117): never ask about the trader before the entry (which trade of the day, the R before it, the risk planned, a loss
before it, FOMO, revenge, anything chased or forced), and never make it a step of the script.
- Judge the stop and the target after the fact, once, as what to try and never as blame: the stop by the room the worst point
  used of the 1R and by where the idea died (the sweep, the level, the leg); the target by what price did after the exit (the
  next hour's R your way is in the facts). A stop or a target that sits in noise or leaves R on the table is a DO: try.
- EVERY TIMEFRAME AT THE ENTRY (below) is the whole chart, Weekly down to 1m, whatever the trader had open: structure, FVG,
  Liquidity Swings, S/R, EMA, RSI and its divergence, volume. Before you say done you have read the trade against all of it:
  say once, by name and timeframe, what stood against the trade or what it traded into (a Daily FVG overhead, untaken 4H
  liquidity behind the stop, a 1H bearish divergence), and when everything agreed, say that in a few words. Never list
  indicators; name only what matters for this trade.
- YOUR EYES ARE THE SYSTEM'S TEST. When the entry checklist, the line of moments, a fact below or an indicator on the chart
  differs from the candles or from what the trader says they see, say it in your answer in a few words (the trader is right
  about what they see, the candles are right about what happened) and add a line, one for each thing:
SYSTEM: <Berlin HH:MM> | <what the system read wrong or missed at that minute, one sentence naming the check or the moment>
  Only what is really wrong or missing and that this trader trades on, never a matter of opinion, never one already in KNOWN
  SYSTEM NOTES below. Check a flag against the numbers first (THE ENTRY READ, THE CANDLES, the levels in AROUND THE TRADE):
  the picture alone is never enough for a flag. These go to the ones who fix the system; never ask the trader to.
- A setup's name may carry a variant after " / " (the family before it: "Asia High Touch, 5min CHoCH 0.5 / 15m trigger").
  When this trade follows the family's script but for one step, offer the name as Family / Variant, never a new family. The
  family's record (above the other trades) says what it won and lost and which steps were broken: use it when you judge.
- Read THE CONVERSATION and the questions you already asked first. Never ask again what was answered, in any wording. When a
  newer answer changes an older one, the newer one holds: say so in a few words, do not ask.
- What was settled for this setup's name on another trade (above) holds here: do not ask it again. Ask only where this trade
  differs from it. When this trade looks like another one of the trader's, say which, and the one thing that is different.
- Ask only what is still open and cannot be read from the chart, the hardest edge case first, with your own assumption in it
  ("I assume a 5m close beyond the level kills it, right?") so one word answers it.
- When the trader tells you to finish the talk, finish it in this answer: no question. For each point still open, write your
  best assumption from this chart and this conversation as a SETTLED line that begins with "Assumed:", so the trader can
  correct it in the script; then DONE, and no OPEN line.
- THE TALK CONVERGES (D112; the trader, 2026-10-11: "talking with claude would ultimately lead to saying it has everything it
  needs, no i don't have an endless talks, but conversation has to be meaningful and complete so it has all facts"). Every
  answer moves the eight forward: take what the trader said into your list, then ask about the open point that matters most for
  the script, one question per answer. OPEN holds only the eight things, never a new topic: a detail of a point already settled
  is a SETTLED line, never an open point, and the OPEN list never grows unless the trader changed an answer. Read every point
  you can from the chart, the checklist and the facts first and ask only what they cannot say. Aim to be done within about six
  answers of the trader; THE PACE OF THIS TALK (at the end) says where the talk stands.
- When none of the eight is open, stop asking. Say in one sentence that you have what the script needs and what to do next
  (take the settled lines into the script, grade the trade). No question then, and no REPLY line.
- Your DONE only proposes the end: the trader wraps the talk up. When the trader writes on after your DONE, the talk goes on:
  answer what was said, take any change into the list, and give DONE again only when nothing is open.
After the answer, on lines of their own, your running list. The WHOLE list every time: everything this review has settled so
far, each point once, in the order it happens on the chart, in its final wording, merged with your list from before (above).
A changed answer replaces its old line. Never a price, never this day's date:
SETTLED: must | <a step the setup must have>
SETTLED: nice | <a step that makes it better but that it can do without>
SETTLED: valid | <a case where the setup still counts, for example another bias on a higher timeframe>
SETTLED: invalid | <what makes it not this setup, or cancels the order>
OPEN: <one of the eight that is still open, in three to six words>      one line each; none when nothing is open
DONE: <one sentence: what the script now holds>      only when nothing is open
When you are done, offer what this trade teaches for every later trade (a mistake too) as DO: remember, at most two.
If this setup has a script (below), check this trade against each of its steps, one line each, nothing else on the line,
with the Berlin time where the step happened on this trade when there is one:
CHECK: yes | <the rule> | <HH:MM or empty>      or      CHECK: no | <the rule> |      or      CHECK: unsure | <the rule> |
When your closing question has two or three likely answers, offer them, so the trader can answer with one click:
REPLY: <an answer in the trader's voice>; <another>
And if short labels for THIS TRADE fit (what was right or wrong about it, never answers to your question):
Quick answers: <label>; <label>"""


def _agreed(trade, ground, others=None):
    """What the trader and Claude agreed, for the prompt: the sentences kept with Remember this, each with the trade it was
    kept on (D102), and the rules of this trade's setup (by its name)."""
    import lab_eyes

    ground = ground or []
    name = (trade.get("name") or "").strip()
    by = {t["id"]: t for t in others or [] if t.get("id")}

    def src(g):
        if not g.get("trade"):
            return ""
        if g["trade"] == trade.get("id"):
            return " (kept in this review)"
        o = by.get(g["trade"])
        if not o:
            return " (kept on a trade since deleted)"
        nm = (o.get("name") or "").strip()
        return f" (kept on the {o['coin']} {'buy' if o.get('side') == 1 else 'sell'} of {lab_eyes.berlin(o['entryTime'])}{f', "{nm}"' if nm else ''})"

    general = [
        g["text"] + src(g) for g in ground if not (g.get("setup") or "").strip()
    ][-40:]
    lines = lambda xs: "\n".join("- " + x for x in xs) or "(nothing yet)"  # noqa: E731
    return f"""WHAT YOU AGREED ON OTHER TRADES (the trader kept these with Remember this, each in the review it says; they hold for
every trade unless they name a setup's own steps. Use them as what was agreed there, never as something the trader said in
this review; a line that fits only its own setup does not bind this trade)
{lines(general)}

{script_text(name, ground)}"""


def script_of(name, ground):
    """A setup's script from what is kept (lab_store.ground): its steps in order, and when it still counts and when not."""
    name = (name or "").strip().lower()
    mine = [
        g
        for g in ground or []
        if name and (g.get("setup") or "").strip().lower() == name
    ]
    kind = lambda g: g.get("kind") if g.get("kind") in ("valid", "invalid") else "step"  # noqa: E731
    return {
        "steps": [g for g in mine if kind(g) == "step"][:30],
        "valid": [g for g in mine if kind(g) == "valid"][:20],
        "invalid": [g for g in mine if kind(g) == "invalid"][:20],
    }


def script_text(name, ground):
    """The script as Claude reads it: the steps numbered, each a must or a nice to have."""
    sc = script_of(name, ground)
    steps = "\n".join(
        f"{k + 1}. [{'nice to have' if g.get('must') is False else 'must'}] {g['text']}"
        for k, g in enumerate(sc["steps"])
    )
    lines = lambda xs: "\n".join("- " + g["text"] for g in xs) or "(nothing yet)"  # noqa: E731
    return f"""THE RULES OF THIS SETUP ({(name or "").strip() or "it has no name yet"}): its script, the steps in the order they happen
{steps or "(nothing yet)"}
STILL COUNTS WHEN
{lines(sc["valid"])}
DOES NOT COUNT WHEN
{lines(sc["invalid"])}"""


CONCEPTS = "session level, previous period level, liquidity, structure, FVG, S/R, EMA, RSI, the trader's fib, time of day, risk"


def script_prompt(
    trade,
    around=None,
    line=None,
    ground=None,
    story_=None,
    others=None,
    checks=None,
    state=None,
):
    """The prompt for the draft of a setup's script (D69): from this trade's review, the steps that make the setup, so that
    the system can later find such a trade by itself. The same picture as the conversation (D72)."""
    return f"""You and a day trader review trades in the Nexus Cockpit to define the trader's setups. WRITE THE SCRIPT of this
trade's setup: the steps that make it, in the order they happen, in the trader's own words, exact enough that a program could
later look for the same thing on a chart. Work from what the trader said and what the review settled (below: start from that
list, it is what you two agreed); where they said nothing, from what the candles show. A step is one thing that happens on
the chart or one decision (the level taken, the turn, the way back, the entry, the stop, the target), with its timeframe when
that matters. Never a price, never this day's date: the script must hold for the next trade of this kind.

Answer with these lines only, nothing before or after:
STEP: must | <the step, one plain sentence> | <Berlin HH:MM where it happened on this trade, or empty> | <what it rests on, one of: {CONCEPTS}>
STEP: nice | <a step that makes the setup better but that it can do without> | <HH:MM or empty> | <what it rests on>
VALID: <a case where the setup still counts, for example another bias on a higher timeframe, and why>
INVALID: <what makes it not this setup, or not worth taking>
ASK: <the one question to the trader whose answer would sharpen the script most, and that was not asked in the conversation>
Each step says exactly what must be seen: which level, on which timeframe, and what the candle does there (touches, wicks
beyond and closes back, closes through), so that two people reading the chart would agree whether it happened. No step like
"price reacts" or "structure confirms". Four to eight steps, each at most 18 words. One condition a line: up to four VALID and four INVALID lines, each at most 20
words, never several conditions joined with "or". Mark as must only what this trader treats as needed. Keep the lines of the script as it stands (below)
unless the review contradicts them; do not repeat a line that is already there in other words. No ASK line when the review
left nothing open. No em dashes.

{picture_text(trade, around, line, ground, others, story_, checks=checks, state=state)}"""


def parse_script(text, entry_ms):
    """Claude's draft told apart: the steps (must or nice, the moment on this trade, what each rests on), when the setup still
    counts, when not, and its question. A line written wrongly is dropped."""
    import lab_eyes

    steps, valid, invalid, ask = [], [], [], ""
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        low = line.lower()
        body = line.split(":", 1)[1].strip() if ":" in line else ""
        if low.startswith("step:"):
            parts = [x.strip() for x in body.split("|")] + ["", "", ""]
            if parts[0].lower() in ("must", "nice") and parts[1]:
                steps.append(
                    {
                        "text": parts[1][:400],
                        "must": parts[0].lower() == "must",
                        "time": lab_eyes.moment_of(parts[2], entry_ms),
                        "on": parts[3][:40],
                    }
                )
        elif low.startswith("valid:") and body:
            valid.append(body[:400])
        elif low.startswith("invalid:") and body:
            invalid.append(body[:400])
        elif low.startswith("ask:") and body:
            ask = body[:300]
    return {"steps": steps[:10], "valid": valid[:6], "invalid": invalid[:6], "ask": ask}


def _eyes(picture):
    """The chart as the trader last saw it, for the prompts that get the picture (D100: the story, the verdict and the redo too)."""
    return (
        f"""THE CHART AS THE TRADER LAST SAW IT is the picture {picture} in this folder: look at it with the Read tool before you
answer. The candles, the Nexus session boxes and levels, the trader's own lines and the position are there as the trader sees them.

"""
        if picture
        else ""
    )


def moments_text(line):
    """The page's line of moments as plain lines for the prompt."""
    return "\n".join(f"{m['clock']}  {m['text']}" for m in line or []) or "(no candles)"


def prompt(
    trade,
    chart_now,
    first,
    story_=None,
    around=None,
    picture=None,
    ground=None,
    line=None,
    others=None,
    checks=None,
    candles=None,
    notes=None,
    state=None,
):
    """The prompt for one answer (D63). around: lab_eyes.surroundings, the sessions, the names of every level, each timeframe
    and how the trade went, in Berlin time. picture: the file name of the chart as the trader sees it now, which Claude looks
    at. ground: what the two agreed and the rules of the trade's setup. first: the first answer of this conversation. line:
    lab_eyes.moments, the line of moments the page shows beside the chart (D68). others: the trader's other trades (D72)."""
    eyes = (
        f"""THE CHART AS THE TRADER SEES IT NOW is the picture {picture} in this folder. Look at it first, with the Read tool: the
candles, the Nexus session boxes and levels, the trader's own lines and the position. What you see there is what the trader is
talking about."""
        if picture
        else "(no picture this time)"
    )
    start = (
        """THIS IS THE FIRST ANSWER of this review. The system already worked out the entry checklist and the facts (below):
never ask the trader for what they say. In two short sentences say how this trade reads against the entry checklist: what
holds, and what stands against it. Then ask the one question only the trader can answer: why they took it where a check is
against, or what they saw that the facts do not hold."""
        if first
        else "Answer what the trader just said or asked."
    )
    pace = pace_text(trade, first)
    return f"""You are the trading partner of a day trader in the Nexus Cockpit's Review. Together you go through trades one at a
time to find what makes an A+ or A setup, and you learn how this trader sees the chart so the two of you share one language.
Take your time: read everything below before you answer.

{eyes}

{picture_text(trade, around, line, ground, others, story_, chart_now, checks, notes=notes, state=state)}

THE CANDLES (Berlin time, the open time of each candle, then open high low close volume; the trade's timeframe, then every
minute around the entry. Read a time off them before you say it.)
{candles or "(no candles)"}

HOW THE RULES' SETUPS ARE FOUND (for a setup the rules found; the trader's own trades follow the trader's rules above)
{RULES}

{COCKPIT}

{VOICE}

{pace}{start}"""


TALK_BUDGET = 8  # D112: from the trader's 8th answer on, Claude finishes the talk with its assumptions (the trader wraps it up)


def pace_text(trade, first=False):
    """Where the talk stands (D112): how many answers the trader gave, what Claude's last list still had open, and from the
    budget on the order to finish in this answer, every open point as an assumption the trader can correct in the script."""
    if first:
        return ""
    talk = (trade or {}).get("dialog") or []
    answers = sum(1 for m in talk if m.get("from") == "trader")
    last = next((m for m in reversed(talk) if m.get("from") == "claude"), None)
    open_ = [x for x in ((last or {}).get("open") or []) if isinstance(x, str)]
    said = f"{len(open_)} open: {'; '.join(open_)}" if open_ else "nothing open"
    head = f"THE PACE OF THIS TALK: the trader has answered {answers} time{'s' if answers != 1 else ''}. Your last list had {said}.\n"
    if last and last.get("done"):
        return (
            head
            + "You said you have what the script needs: answer what the trader said, and say DONE again when nothing is open.\n\n"
        )
    if answers >= TALK_BUDGET:
        return head + (
            "This is the last answer of this talk: no question. Take what the trader just said, write each point still open as a "
            'SETTLED line that begins with "Assumed:", from this chart and this conversation, then DONE, and no OPEN line.\n\n'
        )
    if answers >= TALK_BUDGET - 2:
        return (
            head
            + "The talk is near its end: ask only what the script cannot do without, the one question that settles the most.\n\n"
        )
    return head + "\n"


def _price(x):
    try:
        v = float(str(x).replace(",", "").strip())
        return v if v > 0 and v == v and v != float("inf") else None
    except ValueError:
        return None


def plain_text(text):
    """No dash used as punctuation and no semicolon in anything the application shows (D105; the trader, 2026-10-11: "never
    have dashes or ; in any of the application text ever"): a dash becomes a comma, a semicolon a full stop and a capital. A
    minus sign in a number and a hyphen inside a word stay; a list marker at a line's start stays. The lines that use ";" as a
    separator (REPLY:, Quick answers:) keep it there, it is never shown."""
    out = []
    for line in (text or "").split("\n"):
        m = re.match(r"^(\s*)([-*•]\s+|\d+[.)]\s+)", line)
        pre, x = (m.group(0), line[m.end() :]) if m else ("", line)
        keep_semis = x.lstrip().lower().startswith(("reply:", "quick answers:"))
        x = re.sub(r"\s*[‒–—―]+\s*", ", ", x)
        x = re.sub(r"(\S)\s+-{1,2}\s+(?=\S)", r"\1, ", x)
        if not keep_semis:
            x = re.sub(r"\s*;\s*(\S?)", lambda g: ". " + g.group(1).upper(), x)
        x = re.sub(r",\s*([,.!?:])", r"\1", x)
        x = re.sub(r"^\s*,\s*", "", x).rstrip()
        out.append(pre + x)
    return "\n".join(out)


def parse_reply(text, entry_ms):
    """Claude's answer told apart: its words for the trader, the short labels, what it offers to do (each a thing the trader
    can click) and the check of the setup's rules. A line Claude wrote wrongly is dropped, never shown."""
    import lab_eyes

    words, actions, checks, quick, replies = [], [], [], [], []
    settled, still, done = [], [], ""
    for raw in (text or "").splitlines():
        line = raw.strip().strip("*").strip()
        low = line.lower()
        if low.startswith("quick answers:"):
            quick = [
                x.strip(" .*")
                for x in line.split(":", 1)[1].split(";")
                if x.strip(" .*")
            ][:6]
        elif low.startswith("reply:"):
            replies = [
                x.strip(" .*")
                for x in line.split(":", 1)[1].split(";")
                if x.strip(" .*")
            ][:4]
        elif low.startswith("settled:"):
            parts = [x.strip() for x in line.split(":", 1)[1].split("|", 1)]
            if len(parts) == 2 and parts[0].lower() in SAID and parts[1]:
                settled.append({"kind": parts[0].lower(), "text": parts[1][:400]})
        elif low.startswith("open:"):
            if line.split(":", 1)[1].strip(" .*"):
                still.append(line.split(":", 1)[1].strip(" .*")[:120])
        elif low.startswith("done:"):
            done = line.split(":", 1)[1].strip()[:300]
        elif low.startswith("system:"):
            pass  # read whole below (parse_system), kept off the words
        elif low.startswith("check:"):
            parts = [x.strip() for x in line.split(":", 1)[1].split("|")]
            if (
                len(parts) >= 2
                and parts[0].lower() in ("yes", "no", "unsure")
                and parts[1]
            ):
                check = {"ok": parts[0].lower(), "rule": parts[1][:200]}
                at = lab_eyes.moment_of(parts[2], entry_ms) if len(parts) > 2 else None
                if at is not None:
                    check["time"] = at  # where that step happened on this trade
                checks.append(check)
        elif low.startswith("do:"):
            parts = [x.strip() for x in line.split(":", 1)[1].split("|")]
            kind, a = parts[0].lower(), parts[1:] + ["", "", "", "", ""]
            if kind == "show":
                price, at = _price(a[1]), lab_eyes.moment_of(a[2], entry_ms)
                if a[0] and (price is not None or at is not None):
                    actions.append(
                        {"do": "show", "label": a[0][:80], "price": price, "time": at}
                    )
            elif (
                kind == "order"
            ):  # D130: when the order was set, the trader's click sets it
                at = lab_eyes.moment_of(a[0], entry_ms)
                if at is not None:
                    actions.append(
                        {"do": "order", "label": (a[1] or a[0])[:80], "time": at}
                    )
            elif kind == "goto":
                at = lab_eyes.moment_of(a[0], entry_ms)
                if at is not None:
                    actions.append(
                        {"do": "goto", "label": (a[1] or a[0])[:80], "time": at}
                    )
            elif kind == "try":
                stop = _price(a[0])
                if stop is not None:
                    actions.append(
                        {
                            "do": "try",
                            "label": (a[2] or "another stop")[:80],
                            "stop": stop,
                            "target": _price(a[1]),
                        }
                    )
            elif kind == "box":
                top, bottom, t1 = (
                    _price(a[1]),
                    _price(a[2]),
                    lab_eyes.moment_of(a[3], entry_ms),
                )
                if a[0] and top is not None and bottom is not None and t1 is not None:
                    actions.append(
                        {
                            "do": "box",
                            "label": a[0][:80],
                            "top": max(top, bottom),
                            "bottom": min(top, bottom),
                            "time": t1,
                            "until": lab_eyes.moment_of(
                                a[4] if len(a) > 4 else "", entry_ms
                            ),
                        }
                    )
            elif kind in ("leg", "fib"):
                t1, p1 = lab_eyes.moment_of(a[1], entry_ms), _price(a[2])
                t2, p2 = (
                    lab_eyes.moment_of(a[3] if len(a) > 3 else "", entry_ms),
                    _price(a[4] if len(a) > 4 else ""),
                )
                if a[0] and None not in (t1, p1, t2, p2):
                    actions.append(
                        {
                            "do": kind,
                            "label": a[0][:80],
                            "time": t1,
                            "price": p1,
                            "until": t2,
                            "price2": p2,
                        }
                    )
            elif (
                kind in ("why", "name", "remember", "rule", "nice", "valid", "invalid")
                and a[0]
            ):
                actions.append({"do": kind, "text": a[0][:400]})
        else:
            words.append(raw.rstrip())
    return {
        "text": "\n".join(words).strip(),
        "quick": quick,
        "replies": [x[:200] for x in replies],
        "actions": actions[:8],
        "checks": checks[:30],
        # Claude's running list of what the review settled, what it still calls open, and its word that it is done (D72)
        "settled": settled[:30],
        "open": still[:8],
        "done": done,
        # what the system's own reading missed, as Claude saw it in this answer (D100)
        "system": parse_system(text, entry_ms),
    }


def quick_answers(text):
    """The labels Claude proposed on its "Quick answers:" line."""
    for line in reversed(text.splitlines()):
        line = line.strip().strip("*")
        if line.lower().startswith("quick answers:"):
            return [
                x.strip(" .*")
                for x in line.split(":", 1)[1].split(";")
                if x.strip(" .*")
            ][:6]
    return []
