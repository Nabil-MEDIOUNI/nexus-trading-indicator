"""What the Lab's Claude reads about a trade (docs/cockpit.md D45): the entry read, worked out here from the chart at the entry
so Claude does not have to, and the prompt. Pure: no files, no HTTP, no Claude call (server.py asks Claude with the prompt).

The chart at the entry is the page's NexusChart.snapshot() plus the Nexus table, taken in the replay at the entry moment:
swingPoints, breaks, levels, equalHighsLows, fvgs, liquidityLevels, rsi14, volume, lastCandles, nexusTable, drawings."""

import json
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
        if tool == "fib" and len(pts) >= 2:
            for c in d.get("levels") or [0, 0.5, 1, -0.236, -0.618]:
                out.append((round(pts[1] + (pts[0] - pts[1]) * c, 8), f"your fib {c}"))
        elif tool == "rect" and len(pts) >= 2:
            out.append((max(pts[0], pts[1]), "your box top"))
            out.append((min(pts[0], pts[1]), "your box bottom"))
        elif tool == "horzray" and pts:
            out.append(
                (pts[0], f"your line{(' ' + d['text']) if d.get('text') else ''}")
            )
    return out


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
    # every price level the chart had at the entry, with a name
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


def prompt(trade, chart_now, first):
    """The prompt for one answer. first: the first answer reviews the trade objectively and suggests how to review it; later
    answers are a conversation that checks the trader's words against the chart."""
    head = {
        "coin": trade["coin"],
        "timeframe": trade["tf"],
        "entryTime": _iso(trade["entryTime"]),
        "source": "the rules' setup"
        if trade["source"] == "rules"
        else "the trader's own trade",
        "name": trade.get("name") or None,
        "grade": trade.get("grade"),
        "quickAnswers": trade.get("tags") or [],
    }
    if trade.get("rules"):
        r = trade["rules"]
        head["rules"] = {
            k: r.get(k)
            for k in ("set", "kz", "level", "targetName", "plannedR")
            if r.get(k) is not None
        }
    read = entry_read(trade, trade.get("entryChart"))
    history = (
        "\n".join(
            f"{m['from'].upper()}: {m['text']}"
            for m in (trade.get("dialog") or [])[-16:]
        )
        or "(none yet)"
    )
    now = compact_chart(chart_now)
    at_entry = compact_chart(trade.get("entryChart"))
    dump = lambda x: json.dumps(x, separators=(",", ":"))  # noqa: E731
    how = (
        """Answer for the trader in plain English, at most 200 words, no em dashes, no tables, with these short parts:
What I see: the facts of this entry (the stop, the target, what is in the way, the timeframes) that matter, objectively.
How to review it: two or three questions the trader should answer on the chart to decide.
Quick answers: three to five short labels (two to five words each) for this trade, separated by semicolons."""
        if first
        else """This is a conversation. Answer what the trader just said or asked, plain English, at most 160 words, no em dashes, no
tables. Check every claim against the chart at the entry (and the chart now, if given): when the trader is right say so; when
the chart says otherwise, correct them with the numbers. Suggest the next thing to look at when it helps. If new short labels
fit, end with one line "Quick answers:" and up to three labels separated by semicolons."""
    )
    return f"""You are the research partner of a day trader in the Nexus Cockpit's Lab. Together you review trades, one at a time,
to find what makes an A+ or A setup and to build the edge from those observations. Be objective and precise.

{RULES}

THE TRADE
{dump(head)}

THE ENTRY READ (worked out from the chart at the entry; prices, no judgement)
{dump(read)}

THE CHART AT THE ENTRY (Nexus and the other indicators; times UTC; nothing after the entry)
{dump(at_entry) if at_entry else "(not stored yet)"}

THE CHART NOW (the trader's replay moment and drawings, when different from the entry)
{dump(now) if now and (not at_entry or now.get("moment") != at_entry.get("moment") or now.get("drawings") != at_entry.get("drawings")) else "(the same as at the entry)"}

THE CONVERSATION SO FAR (as the trader left it: messages they deleted or edited are gone or changed)
{history}

{how}"""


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
