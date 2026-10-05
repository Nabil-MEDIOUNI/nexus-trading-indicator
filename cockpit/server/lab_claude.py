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
            box = _own(d, "box")
            out.append((max(pts[0], pts[1]), f"{box} top"))
            out.append((min(pts[0], pts[1]), f"{box} bottom"))
        elif tool == "horzray" and pts:
            out.append((pts[0], _own(d, "line")))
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
    e, s, t, side, at = (
        trade["entry"],
        trade["stop"],
        trade["target"],
        trade["side"],
        trade["entryTime"],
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
    """What the system understood about the trade, in plain lines the trader can agree with or dispute (D57): [{key, text}].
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


def disputed(trade, facts_):
    """The lines of facts the trader marked as not what they see (their keys are kept on the trade)."""
    keys = set(trade.get("disputes") or [])
    return [f["text"] for f in facts_ or [] if f["key"] in keys]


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


def _head(trade):
    head = {
        "coin": trade["coin"],
        "timeframe": trade["tf"],
        "entryTime": _iso(trade["entryTime"]),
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


DISPUTE_NOTE = """WHAT THE TRADER SEES DIFFERENTLY (lines of the facts above, shown to them, which they marked as not what they see; do not
repeat such a line as a fact: take their view into account, and in a conversation ask what they see instead)"""


def _disputes(trade, story_):
    lines = disputed(trade, facts(entry_read(trade, trade.get("entryChart")), story_))
    return "\n".join("- " + x for x in lines) or "(nothing)"


def suggest_prompt(trade, what, story_, names):
    """The prompt for Claude's three names of a setup, or three lines of why for its grade (D54): precise, from the facts."""
    dump = lambda x: json.dumps(x, separators=(",", ":"))  # noqa: E731
    talk = (
        "\n".join(
            f"{m['from'].upper()}: {m['text']}"
            for m in (trade.get("dialog") or [])[-8:]
        )
        or "(none yet)"
    )
    grade = trade.get("grade")
    if what == "names":
        ask = """Suggest three short names (two to six words, plain English, no em dashes) for this trade's setup, so each kind of
setup can be found, graded and tested as its own strategy. Name what actually happened, from the facts below: the level and its
timeframe and what the price did there just before the entry (swept, closed through, retested), the trigger, the killzone, and
the timeframes it trades with. Reuse a name already in use only when the setup is the same kind. Answer with the three names
only, one per line, no numbering."""
    else:
        ask = f"""The trader graded this trade {grade}. Suggest three different one-line reasons (at most 20 words each)
why it is {grade}, in the plain words a trader would write in a journal, no em dashes. Each is built on the facts below: what the level did
just before the entry, the trigger, where the stop sits (beyond the leg's extreme or inside it) and where the target sits (at
which level, inside or beyond the range, what is in the way), and the timeframes with or against it. Name the levels by their
names. At most one price or number in a line, and no ATR figures: say "tight", "just inside the high" or "with room" for them.
A Skip names what breaks the setup. Use what the trader already said where it fits. Answer with the three lines only, one per line, no numbering."""
    return f"""A day trader reviews trades in the Nexus Cockpit's Playbook to find what makes an A+ or A setup. Be precise and
objective: every word must be true of this chart.

{RULES}

{ask}

NAMES IN USE: {dump(names)}
THE TRADE: {dump(_head(trade))}
THE ENTRY READ (where the entry, the stop and the target sit against the chart at the entry): {dump(entry_read(trade, trade.get("entryChart")))}
{STORY_NOTE}
{dump(story_) if story_ else "(no candles)"}
{DISPUTE_NOTE}
{_disputes(trade, story_)}
THE CONVERSATION:
{talk}"""


def prompt(trade, chart_now, first, story_=None):
    """The prompt for one answer. first: the first answer reviews the trade objectively and suggests how to review it; later
    answers are a conversation that checks the trader's words against the chart. story_: what the price did before the entry."""
    head = _head(trade)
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

{STORY_NOTE}
{dump(story_) if story_ else "(no candles)"}

{DISPUTE_NOTE}
{_disputes(trade, story_)}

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
