"""The line of moments of a trade: what happened, in order, each with its Berlin clock time, as the page shows it beside
the chart and as Claude reads it. Built from what reviews_eyes reads of the chart (the levels, the zones, the course of the
trade). Pure: no files, no HTTP."""

import re

from reviews_clock import HOUR, MIN, SESSIONS, berlin, order_at, sessions
from reviews_eyes import (
    BREAKS,
    SESSION_SAY,
    TF_MS,
    TF_SAY,
    WAY,
    _bars,
    _iso_ms,
    _known,
    _plain,
    _said,
    _same,
    _the,
    _weight,
    at_levels,
    course,
    level_names,
    live,
    map_gaps,
    zones_at,
)

SPANS = {
    "1min": MIN,
    "5min": 5 * MIN,
    "15min": 15 * MIN,
    "1H": HOUR,
    "4H": 4 * HOUR,
    "D": 24 * HOUR,
    "W": 7 * 24 * HOUR,
}


def _gap_known(z):
    """From when an FVG of the chart's snapshot is complete: the close of its third candle. The page says it (knownAt); an
    older snapshot has only the first candle's time (since), so three candles of the gap's timeframe (in its name) later."""
    known = _iso_ms(z.get("knownAt"))
    if known is not None:
        return known
    m = re.search(r"\((.+)\)", z.get("name") or "")
    since = _iso_ms(z.get("since"))
    span = SPANS.get(m.group(1)) if m else None
    return since + 3 * span if since is not None and span else None


def _wick_minute(m1, t, step, what):
    """For a wick or a touch read on a candle longer than a minute: the minute of that candle's high or low, when it is not the
    candle's own open (the trader, 2026-10-06: a sweep timed 09:00 by its 15m candle had its high at 09:08)."""
    # by how it starts, "wicked below it ... and closed back above" is a low (it once read "above" and said the high)
    side = (
        "high"
        if what.startswith(("wicked above", "touched it to the tick and turned down"))
        else "low"
        if what.startswith(("wicked below", "touched it to the tick and turned up"))
        else None
    )
    if step <= MIN or side is None or "closed through" in what or "came back" in what:
        return ""
    rows = [r for r in m1 or [] if t <= r[0] < t + step]
    if not rows:
        return ""
    r = (
        max(rows, key=lambda r: r[2])
        if side == "high"
        else min(rows, key=lambda r: r[3])
    )
    return "" if r[0] == t else f", the {side} at {berlin(r[0], day=False)}"


def _taken_minute(m1, x, step):
    """The minute price took a session level, the first minute beyond its price from the session's end to the candle the
    map names (the trader, 2026-10-13: "it says that touch happened at 08:10 ... if you check with 1min, is that accurate?" The
    Asia low went under at 08:14, inside the 5m candle of 08:10). From the session's end, not the map's candle: Nexus ends a
    session's line only on candles outside a session of its name, so yesterday's Asia high was "taken" at 06:20 on the map
    though today's Asia went over it at 05:40 (SOL 23 Sep); the chart keeps the map's, the words say what price did. The
    map's candle when the minutes are not there."""
    p, t = x.get("price"), x["drawnAt"]
    if not isinstance(p, (int, float)):
        return t
    name = SESSION_SAY.get(x.get("key"), x.get("key"))
    span = next(((b - a) * MIN for n, a, b in SESSIONS if n == name), 0)
    frm = x["sessionStart"] + span if x.get("sessionStart") else t
    high = x.get("side") == "high"
    return next(
        (
            r[0]
            for r in m1 or []
            if frm <= r[0] < t + step
            and (r[2] > p if high else r[3] < p)
            and not _same(r[2] if high else r[3], p)
        ),
        t,
    )


def _gap_said(z, at):
    """An FVG as the line says it: its direction when known, its timeframe and the candle it started on, so two gaps of
    one timeframe are told apart on the chart ("bearish 1H FVG of Fri 2 Oct 15:00")."""
    d = {1: "bullish ", -1: "bearish "}.get(z.get("dir"), "")
    t = _iso_ms(z.get("since"))
    when = (
        f" of {berlin(t, day=berlin(t)[:-6] != berlin(at)[:-6])}"
        if t is not None
        else ""
    )
    return f"{d}{_zone(z.get('name'))}{when}"


def _zone(name, word=""):
    """ "FVG (4H)" said as "4H FVG", "FVG (D)" as "Daily FVG"."""
    m = re.match(r"^(.*?)\s*\((.+)\)$", name or "")
    tf = m.group(2).replace("min", "m") if m else ""
    tf = {"D": "Daily", "W": "Weekly", "M": "Monthly"}.get(tf, tf)
    said = f"{tf} {m.group(1)}" if m else (name or "zone")
    return f"{said} {word}".strip()


def moments(trade, chart, m1, by_tf=None, market=None):
    """The trade as a line of moments the trader walks through on the chart (made exact in). Every moment is read
    from what the chart itself is drawn from, and only from when it was known:
      the market map (market: {tf: {"events", "series"}}, server/market_map.py): structure breaks at the candle that broke,
        swing bias changes, session levels taken, equal highs and lows, the EMA channel
      the 1m candles (m1, with volume): what price did at each named level from the moment that level existed, when a
        session made its high and low, volume against the 20 candles before, the trade itself
      the chart at the entry (chart): the names of the levels and the FVGs
    Each: t (where the replay goes: the close of that candle), clock (Berlin time, of the candle itself), part (context,
    before, entry, during, exit, after), kind (structure, level, ema, volume, fvg, trade) and text, in plain words with no
    prices. Two chart events before the order carry an "event" the replay's moments menu reads: "sweep" (price took a
    session's high or low) and "break" (a structure break closed on the trade's own timeframe). A session still running has no level yet; the trader's own lines and break lines are left out."""
    chart = chart or {}
    m1 = m1 or []
    at = order_at(
        trade
    )  # everything before the trade is read to when the order was set
    pos = int(trade["entryTime"])  # the position: where the trade itself starts
    tf = str(trade.get("tf") or "5m").lower()
    step = TF_MS.get(tf, 5 * MIN)
    say = TF_SAY.get(tf, tf)
    e, s, g, side = trade["entry"], trade["stop"], trade["target"], trade["side"]
    risk = abs(e - s)

    def near(p):
        return bool(risk) and isinstance(p, (int, float)) and abs(p - e) <= 12 * risk

    def by(
        p,
    ):  # a level of this trade: within one and a half times its risk of the entry or of the stop
        return (
            bool(risk)
            and isinstance(p, (int, float))
            and min(abs(p - e), abs(p - s)) <= 1.5 * risk
        )

    before = [r for r in m1 if r[0] < at]
    boxes = sessions(before, at, raw=True)
    lines = []  # the levels of the line: a session still running has none yet
    for lv in level_names(
        chart, boxes, today=berlin(at)[:-6], market=market, at=at, rows=before
    ):
        keep = [n for n in lv["names"] if " so far" not in n]
        if keep:
            known = [t for n, t in (lv.get("sinceOf") or {}).items() if n in keep]
            lines.append(dict(lv, names=keep, since=min(known) if known else None))
    made_at = {}
    for b in boxes:  # oldest first: the newest session of a name wins
        if not b["running"]:
            made_at[f"{b['name']} high"], made_at[f"{b['name']} low"] = (
                b["_hiAt"],
                b["_loAt"],
            )
    day = berlin(at)[:-6]
    out = []

    def add(t, part, kind, text, shown=None, event=None):
        shown = t if shown is None else shown
        out.append(
            {
                **({"event": event} if event else {}),
                "t": int(t),
                "clock": berlin(shown, day=berlin(shown)[:-6] != day),
                "part": part,
                "kind": kind,
                "text": text,
                "_at": shown,
                "_n": len(out),
            }
        )

    def events(tfk, layer, kinds):
        return [
            x
            for x in ((market or {}).get(tfk) or {}).get("events") or []
            if x.get("layer") == layer and x.get("kind") in kinds
        ]

    # ---- where things stood at the entry
    table = [
        x
        for x in (chart.get("nexusTable") or {}).get("rows") or []
        if x.get("swing") in ("up", "down")
    ]
    high = [
        f"{x['tf']} {x['swing']}"
        for x in table
        if str(x.get("tf")) in ("Daily", "4H", "1H")
    ]
    inner = [
        f"{x['tf']} {x['internal']}"
        for x in (chart.get("nexusTable") or {}).get("rows") or []
        if x.get("internal") in ("up", "down")
        and str(x.get("tf")) in ("Daily", "4H", "1H", "15m", "5m")
    ]
    if high or inner:
        add(
            at,
            "context",
            "structure",
            "Swing: "
            + ", ".join(high)
            + (". Internal: " + ", ".join(inner) if inner else ""),
            shown=at,
        )

    # the levels around the entry, nearest first: what the price is working, with the stop and the target marked
    def around_entry(side_up):
        near_ = [
            lv
            for lv in lines
            if (lv["price"] > e) == side_up
            and lv["price"] != e
            and abs(lv["price"] - e) <= 3 * risk
            and any(_weight(n) is not None for n in lv["names"])
        ]
        today_ = [
            lv
            for lv in near_
            if min(_weight(n) for n in lv["names"] if _weight(n) is not None) < 2
        ]
        near_ = sorted(today_ or near_, key=lambda lv: abs(lv["price"] - e))
        edge = s if (s > e) == side_up else g
        word_ = "stop" if edge == s else "target"
        at_edge = min(near_, key=lambda lv: abs(lv["price"] - edge), default=None)
        if at_edge is not None and not (
            risk and abs(at_edge["price"] - edge) <= 0.1 * risk
        ):
            at_edge = None
        # the three nearest, and the level the stop or the target sits on even when it is further
        near_ = [lv for lv in near_ if lv is at_edge or lv in near_[:3]]
        # the zone the target aims at ("the small demand zone of the red candle")
        zones = zones_at(trade, chart, m1, market) if word_ == "target" else []
        own = f"your {word_}" + (
            f", by {' and '.join(z['said'] for z in zones)}" if zones else ""
        )
        said = []
        for lv in near_:
            mark = f" ({own})" if lv is at_edge else ""
            # a level price traded through before the entry says so (the 4H liquidity of BTC 30 Sep was swept two days before)
            gone = (
                f" (taken at {berlin(lv['takenAt'], day=berlin(lv['takenAt'])[:-6] != day)})"
                if lv.get("takenAt")
                else ""
            )
            said_ = _said(" / ".join(lv["names"]))
            said.append(f"{lv['price']:g} {_the(said_)}{said_}{gone}{mark}")
        if risk and at_edge is None:
            said.append(f"{edge:g} ({own})")
        return said

    state = [(k, _known(market, k, at)) for k in ("4h", "1h", "15m", "5m", "1m")]
    state = [(k, x) for k, x in state if x]
    if state:
        add(
            at,
            "context",
            "ema",
            "EMA channel: "
            + ", ".join(
                f"{TF_SAY[k]} {WAY.get(x.get('state'), 'mixed')}" for k, x in state
            ),
        )
    for word, side_up in (("Above", True), ("Below", False)):
        said = around_entry(side_up)
        if said:
            add(
                at,
                "context",
                "level",
                f"{word} the entry: " + ", ".join(said),
                shown=at,
            )

    # ---- before the entry: what price did at the levels, each read only from when it existed
    bars = _bars(m1, step)
    seen = set()
    for k, (label, st, most) in enumerate(((tf, step, 3), ("1h", HOUR, 1))):
        if k and st <= step:
            continue  # the trade's own timeframe was read already, and nothing below it is read
        rows = [b for b in (bars if st == step else _bars(m1, st)) if b[0] + st <= at]
        found = []
        for x in at_levels(rows, lines, keep=40, raw=True):
            name = _plain(x["level"])
            if (
                _weight(name) is None
                or name in seen
                or x["_t"] < at - 12 * HOUR
                or not by(x["price"])
            ):
                continue
            found.append(dict(x, name=name))
        found.sort(key=lambda x: (_weight(x["name"]), -x["_t"]))
        for x in found[:most]:
            seen.add(x["name"])
            made = made_at.get(x["name"])
            if made is not None and made < x["_t"]:
                add(
                    made - made % step + step,
                    "before",
                    "level",
                    f"The {x['name']} was made",
                    shown=made - made % MIN,
                )
            said_ = _said(x["level"])
            what = re.sub(r" by [-+0-9.e]+", "", x["what"]).replace(
                " it", f" {_the(said_)}{said_}", 1
            ) + _wick_minute(m1, x["_t"], st, x["what"])
            add(
                x["_t"] + st,
                "before",
                "level",
                f"Price {what}" + ("" if label == tf else " (1H candle)"),
                shown=x["_t"],
            )

    def broke(x, tfk, part):
        add(
            x["knownAt"],
            part,
            "structure",
            f"{TF_SAY[tfk]} {BREAKS[x['kind']]} {WAY.get(x.get('dir'), '')}".strip(),
            shown=x["drawnAt"],
            event="break" if part == "before" and tfk == tf else None,
        )

    took = []
    if market:
        # structure, at the candle that broke: the trade's timeframe, 15m and 1H
        for k, (tfk, hours, most) in enumerate(
            ((tf, 3, 3), ("15m", 8, 2), ("1h", 30, 1))
        ):
            if k and TF_MS[tfk] <= step:
                continue  # the trade's own timeframe was read already (2026-10-06: every 15m row of a 15m trade stood twice)
            got = [
                x
                for x in events(tfk, "internal", BREAKS)
                if x["knownAt"] <= at and x["drawnAt"] >= at - hours * HOUR
            ]
            for x in sorted(got, key=lambda x: x["knownAt"])[-most:]:
                broke(x, tfk, "before")
            bias = [
                x
                for x in events(tfk, "swing", ("bias",))
                if x["knownAt"] <= at and x["drawnAt"] >= at - 30 * HOUR
            ]
            if bias:
                x = max(bias, key=lambda x: x["knownAt"])
                add(
                    x["knownAt"],
                    "before",
                    "structure",
                    f"{TF_SAY[tfk]} swing bias turned {WAY.get(x.get('dir'), '')}".strip(),
                    shown=x["drawnAt"],
                )
            eq = [
                x
                for x in events(tfk, "equal", ("eqh", "eql"))
                if x["knownAt"] <= at
                and x["drawnAt"] >= at - 6 * HOUR
                and near(x.get("level2", x.get("level1")))
            ]
            if eq and tfk in (tf, "15m"):
                x = max(eq, key=lambda x: x["knownAt"])
                add(
                    x["knownAt"],
                    "before",
                    "level",
                    f"{TF_SAY[tfk]} equal {'highs' if x['kind'] == 'eqh' else 'lows'} formed",
                    shown=x["drawnAt"],
                )
        # the session levels price took (Nexus: traded beyond), near the trade
        # (a session of the last 30 hours: an older one's level is not on the trader's chart any more)
        # each at the minute price went beyond it (_taken_minute)
        took = sorted(
            (
                dict(x, _took=_taken_minute(m1, x, step))
                for x in events(tf, "session", ("taken",))
                if by(x.get("price"))
                and (x.get("sessionStart") or at) >= at - 30 * HOUR
            ),
            key=lambda x: x["_took"],
        )
        for x in [
            x for x in took if x["_took"] + MIN <= at and x["_took"] >= at - 12 * HOUR
        ][-2:]:
            t = x["_took"]
            add(
                min(t + MIN, x["knownAt"]),
                "before",
                "level",
                f"Price took the {SESSION_SAY.get(x.get('key'), x.get('key'))} {x.get('side')}",
                shown=t,
                event="sweep",
            )
        # the EMA channel's last turn, on the trade's timeframe
        ser = [
            x for x in (market.get(tf) or {}).get("series") or [] if x["knownAt"] <= at
        ]
        recent = [x for x in ser if x["t"] >= at - 2 * HOUR]
        for a, b in reversed(list(zip(recent, recent[1:]))):
            if a.get("state") != b.get("state"):
                add(
                    b["knownAt"],
                    "before",
                    "ema",
                    f"{say} EMA channel turned {WAY.get(b.get('state'), 'mixed')}",
                    shown=b["t"],
                )
                break
    else:
        # no market map: the structure breaks the chart showed at the entry, on the chart's own timeframe
        ctf = str(chart.get("timeframe") or tf)
        cstep = TF_MS.get(ctf.lower(), 5 * MIN)
        for br in (chart.get("breaks") or [])[-3:]:
            t = _iso_ms(br.get("time"))
            kind = BREAKS.get(str(br.get("label", "")).lower())
            if t is not None and kind and at - 8 * HOUR <= t < at:
                add(
                    min(t + cstep, at),
                    "before",
                    "structure",
                    f"{ctf} {kind} {br.get('direction') or ''}".strip(),
                    shown=t,
                    event="break",
                )
    # ---- the entry, and what it sits in
    who = "The rules" if trade.get("source") == "rules" else "You"
    if at != pos:  # the order set at another minute than the position's start
        add(at, "entry", "trade", "You set the order")
    add(pos, "entry", "trade", f"{who} {'bought' if side == 1 else 'sold'}")
    gaps = [
        z
        for z in map_gaps(
            market, pos, e, chart.get("fvgs"), chart.get("fvgsFrom") == "state"
        )
        if isinstance(z.get("top"), (int, float))
        and isinstance(z.get("bottom"), (int, float))
    ]
    for z in gaps:
        if z["bottom"] <= e <= z["top"]:
            known = _gap_known(z)
            still = z.get("forming") or (known is not None and known > pos)
            add(
                pos,
                "entry",
                "fvg",
                f"Entry inside a {_gap_said(z, pos)} that is still forming"
                if still
                else f"Entry inside the {_gap_said(z, pos)}",
            )
    ms = {}
    if risk:
        course(trade, m1, live(lines), ms)
    opened, exit_ = ms.get("opened"), ms.get("exit")
    if risk and opened is None:
        add(pos + MIN, "entry", "trade", "Entry never filled")
    ended = exit_[0] if exit_ else (m1[-1][0] if m1 else pos)
    if opened is not None:
        r_of = lambda p: (p - e) * side / risk  # noqa: E731
        if opened >= pos + MIN:
            add(
                opened + MIN,
                "entry",
                "trade",
                "Entry filled",
                shown=opened,
            )
        worst, best = ms.get("worst"), ms.get("best")
        if (
            worst
            and r_of(worst[1]) <= -0.15
            and not (exit_ and exit_[1] == "stop" and worst[0] == exit_[0])
        ):
            add(
                worst[0] + MIN,
                "during",
                "trade",
                f"Worst point: {max(-1.0, r_of(worst[1])):.1f}R",
                shown=worst[0],
            )
        if best and r_of(best[1]) >= 0.2 and not (exit_ and exit_[1] == "target"):
            add(
                best[0] + MIN,
                "during",
                "trade",
                f"Best point: +{r_of(best[1]):.1f}R",
                shown=best[0],
            )
        reached = [  # on the way to the target only: a level on the other side is said by the worst point
            x
            for x in ms.get("touched") or []
            if _weight(_plain(x[1])) is not None and (x[2] - e) * side > 0
        ]
        for t, label, _ in reached[:3]:
            add(
                t + MIN,
                "during",
                "level",
                f"Price reached {_the(_plain(label))}{_plain(label)}",
                shown=t,
            )
        # a complete FVG the trade came into on its way (never one still forming, and never before the entry: the chart shows
        # only gaps price has not come back into)
        for z in gaps:
            known = _gap_known(z)
            if (
                z.get("forming")
                or known is None
                or z["bottom"] <= e <= z["top"]
                or not (near(z["top"]) or near(z["bottom"]))
            ):
                continue
            rows = [r for r in m1 if opened <= r[0] <= ended and r[0] >= known]
            came = next(
                (r for r in rows if r[3] <= z["top"] and r[2] >= z["bottom"]), None
            )
            if came:
                add(
                    came[0] + MIN,
                    "during",
                    "fvg",
                    f"Price came into the {_gap_said(z, pos)}",
                    shown=came[0],
                )
        # structure on the trade's timeframe while the trade ran
        got = [
            x
            for x in events(tf, "internal", BREAKS)
            if pos < x["knownAt"] <= ended + step
            and x["drawnAt"] >= opened - opened % step
        ]
        for x in sorted(got, key=lambda x: x["knownAt"])[:3]:
            broke(x, tf, "during")
        if exit_:
            rr = abs(g - e) / risk
            add(
                exit_[0] + MIN,
                "exit",
                "trade",
                f"Target hit, +{rr:.1f}R" if exit_[1] == "target" else "Stop hit, -1R",
                shown=exit_[0],
            )
            after = ms.get("after") or []
            if after:
                edge = g if exit_[1] == "target" else s
                on = max(
                    ((x[2] if side == 1 else x[3]) - edge) * side / risk for x in after
                )
                back = max(
                    (edge - (x[3] if side == 1 else x[2])) * side / risk for x in after
                )
                if exit_[1] == "target" and on >= 0.3:
                    add(
                        after[-1][0] + MIN,
                        "after",
                        "trade",
                        f"Next hour: another {on:.1f}R your way",
                        shown=exit_[0] + 60 * MIN,
                    )
                if exit_[1] == "stop" and back >= 1.0:
                    add(
                        after[-1][0] + MIN,
                        "after",
                        "trade",
                        "Next hour: price came back through the entry",
                        shown=exit_[0] + 60 * MIN,
                    )
        # session levels taken once the trade was in, and in the hour after it
        said = set()
        for x in took:
            name = f"{SESSION_SAY.get(x.get('key'), x.get('key'))} {x.get('side')}"
            t = x["_took"]
            if t < opened - opened % step or t > ended + HOUR or name in said:
                continue
            said.add(name)
            add(
                min(t + MIN, x["knownAt"]),
                "during" if t <= ended else "after",
                "level",
                f"Price took the {name}",
                shown=t,
            )
    # volume: a candle of the trade's timeframe with at least twice the volume of the 20 before it (the three largest)
    spikes = []
    for k, b in enumerate(bars):
        if k >= 20 and min(at, pos) - 2 * HOUR <= b[0] <= ended + HOUR:
            usual = sum(x[5] for x in bars[k - 20 : k]) / 20
            if usual > 0 and b[5] >= 2 * usual:
                spikes.append((b[5] / usual, b))
    for ratio, b in sorted(spikes, key=lambda x: -x[0])[:3]:
        # before the order is before; a candle closed while the order waited for the position is the entry's
        part = (
            "before"
            if b[0] + step <= at
            else "entry"
            if b[0] + step <= pos
            else "during"
            if b[0] <= ended
            else "after"
        )
        if part != "before" and opened is None:
            continue
        add(
            b[0] + step,
            part,
            "volume",
            f"Volume {ratio:.1f} times the usual",
            shown=b[0],
        )

    # the entry and what happened while the trade ran are one stretch of time on the page ("The trade"): in the order of the
    # clock, so a candle that broke structure at 09:55 stands before the fill at 09:59
    order = {"context": 0, "before": 1, "entry": 2, "during": 2, "exit": 3, "after": 4}
    past = sorted(
        (x for x in out if x["part"] == "before"), key=lambda x: (x["_at"], x["_n"])
    )[-14:]
    out = [x for x in out if x["part"] != "before" or x in past]
    kinds = {
        "trade": 0,
        "level": 1,
        "fvg": 1,
        "structure": 2,
        "ema": 3,
        "volume": 5,
    }  # rows of one candle: one order

    def place(
        x,
    ):  # the entry and what it sits in first, as written; then by the minute, rows of one minute in one order
        first = (
            x["part"] == "entry" and x["_at"] == pos
        )  # the order's own rows; the fill and the rest by their minute
        return (
            order[x["part"]],
            0 if x["part"] == "context" else x["_at"] - x["_at"] % step,
            -1 if first else 0,
            x["_n"] if first else x["_at"],
            0 if x["part"] == "context" else kinds.get(x["kind"], 9),
            x["_n"],
        )

    out.sort(key=place)
    return [{k: v for k, v in x.items() if not k.startswith("_")} for x in out]
