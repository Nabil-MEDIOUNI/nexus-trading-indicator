"""The entry checklist of a trade (docs/cockpit.md D83): the ten checks of docs/trading-rules.md in their order, each a fact
with its minute, read from the market map and the 1m candles, never from Claude. Each check says ok (True: with the rule,
False: against it, None: not read) and the fact. Which checks a setup must pass is the setup's script (D69), not this list.

checklist(trade, chart, m1, by_tf=None, market=None) has the signature of lab_eyes.moments, so the server reads it the same way
(server.trade_surroundings). market: {tf: {"events", "series"}, "state": {"rows": [{tf, swing, internal, ema}]}} (D82)."""

import math
import lab_eyes as E

MIN, HOUR = E.MIN, E.HOUR
TRADE_IN = ("London", "New York AM", "New York PM")
WAY = {1: "up", -1: "down", 0: "mixed"}
ORDINAL = {2: "second", 3: "third", 4: "fourth"}
MAX_BACK = 3  # D89: a sweep closes back within 3 candles of the trade's timeframe of the one that reached the level
DAY = 24 * 60 * MIN
MAX_TRIGGER = 6  # D89: a trigger closed within 6 candles of the trade's timeframe before the order
FROM_TABLE = {
    "Daily": "1d",
    "4H": "4h",
    "1H": "1h",
    "15m": "15m",
    "5m": "5m",
    "1m": "1m",
    "Weekly": "1w",
}
WORD = {"up": 1, "down": -1, "mixed": 0}
TFS = (
    "1m",
    "5m",
    "15m",
    "1h",
)  # the timeframes an entry zone's FVG is read on: the trade's up to 1H
TITLES = (
    ("direction", "Direction", "Daily, 4H and 1H swing: 2 or 3 with the trade"),
    ("range", "Range", "A sell from the 4H range's premium, a buy from its discount"),
    ("structure", "Structure", "The trade's timeframe swing with the trade"),
    ("timing", "Timing", "London, New York AM or New York PM, 30 minutes in or more"),
    (
        "sweep",
        "Sweep",
        "A named level taken or touched, then closed back, in the 3 hours before",
    ),
    (
        "level",
        "Level behind it",
        "The swept level is also a previous 4H, day or week level, equal highs or lows, or liquidity, or the sweep reached into an S/R zone",
    ),
    (
        "trigger",
        "Trigger",
        "A closed change of character or break of structure of the trade's timeframe after the sweep",
    ),
    (
        "zone",
        "Entry zone",
        "Past the 0.5 of the leg, in an FVG of the trade's direction, or in the order block",
    ),
    ("ema", "EMA", "The 1H EMA channel not against the trade (confluence only)"),
    ("stop", "Stop", "Beyond the sweep's extreme"),
    ("target", "Target", "At least 1.5R"),
)


def _rows(market, chart):
    """The swing, internal and EMA state of each timeframe at the entry: the map's (closed candles), else the chart's table."""
    got = ((market or {}).get("state") or {}).get("rows")
    if got:
        return {r["tf"]: r for r in got}, ""
    out = {}
    for r in ((chart or {}).get("nexusTable") or {}).get("rows") or []:
        tf = FROM_TABLE.get(str(r.get("tf")))
        if tf:
            out[tf] = {k: WORD.get(r.get(k)) for k in ("swing", "internal", "ema")}
    return out, " (the chart's table)" if out else ""


def _named(names):
    """A level as the line says it, with "the" unless it is yesterday's (D89: "the yesterday's" was said)."""
    said = E._said(" / ".join(names))
    return f"{E._the(said)}{said}"


def _cap(s):
    return s[:1].upper() + s[1:]


def _clock(t, at):
    return E.berlin(t, day=E.berlin(t)[:-6] != E.berlin(at)[:-6])


def _levels(chart, m1, at, market):
    """The named levels of the trade, each from when it exists (as the line reads them, lab_eyes.moments)."""
    boxes = E.sessions([r for r in m1 if r[0] < at], at, raw=True)
    out = []
    for lv in E.level_names(
        chart,
        boxes,
        today=E.berlin(at)[:-6],
        market=market,
        at=at,
        rows=[r for r in m1 if r[0] < at],
    ):
        keep = [
            n for n in lv["names"] if " so far" not in n and E._weight(n) is not None
        ]
        if not keep:
            continue
        known = [t for n, t in (lv.get("sinceOf") or {}).items() if n in keep]
        keep.sort(key=lambda n: E._weight(n))
        out.append(dict(lv, names=keep, since=min(known) if known else None))
    return out


def _sweep(trade, m1, lines, step):
    """The sweep before the entry (D83, rule 4): the best ranked named level on the far side of the trade that price reached in
    the 3 hours before the entry, coming from the trade's side, and that a candle of the trade's timeframe then closed back on
    the trade's side of, before the entry. The level, the minute it was reached, the candle that closed back, and the extreme
    of the move from the reach to the entry."""
    at, e, side = E.order_at(trade), trade["entry"], trade["side"]
    risk = abs(e - trade["stop"])
    rows = [r for r in m1 if at - 3 * HOUR <= r[0] < at]
    best, found = None, []
    for lv in lines:
        p = lv["price"]
        if not risk or abs(p - e) > 3 * risk:
            continue
        # D131: a sell sweeps a high, a buy a low (the stops sit above highs and under lows); a level with only the other
        # side's names is one price already took, a retest of it is no sweep. A zone's edge or a line has no side.
        kinds = {k for n in lv["names"] if (k := E.level_side(n))}
        if kinds == {"low" if side == -1 else "high"}:
            continue
        if (
            E.ends_when_taken(lv)
            and lv.get("takenAt") is not None
            and lv["takenAt"] < at - 3 * HOUR
        ):
            continue  # D114, D133: a session level or a liquidity level taken before the window is gone, no level to sweep
        # every move beyond the level: from the first minute that reached it, coming from the trade's side, to the first
        # candle of the trade's timeframe that closed back; the last whole move before the entry counts
        reach, back, cur, moves = None, None, None, []
        for k, r in enumerate(rows):
            if lv.get("since") is not None and r[0] < lv["since"]:
                continue
            prev = rows[k - 1][4] if k else r[1]
            came = prev < p if side == -1 else prev > p
            got = (
                (r[2] >= p or E._same(r[2], p))
                if side == -1
                else (r[3] <= p or E._same(r[3], p))
            )
            if cur is None and came and got:
                cur = r
            closes = (
                r[0] + MIN
            ) % step == 0  # the last minute of a candle of the trade's timeframe
            if cur is not None and closes and (r[4] < p if side == -1 else r[4] > p):
                reach, back, cur = cur, r[0] + MIN - step, None
                moves.append(reach[0])
        if reach is None:
            continue
        # D124: the extreme of every move beyond it, from the first: a shallower touch after the trigger is the retrace, it
        # neither moves the sweep's extreme nor hides the trigger
        after = [r for r in rows if r[0] >= moves[0]]
        ext = (
            max(after, key=lambda r: r[2])
            if side == -1
            else min(after, key=lambda r: r[3])
        )
        rank = min(E._weight(n) for n in lv["names"])
        late = (
            back - (reach[0] - reach[0] % step) >= MAX_BACK * step
        )  # held beyond it first: acceptance, then a reclaim
        key = (late, rank, -reach[0])
        got = {
            "key": key,
            "level": lv,
            "reach": reach[0],
            "back": back,
            "late": late,
            "candles": (back - (reach[0] - reach[0] % step)) // step,
            "moves": moves,
            "ext": ext[2] if side == -1 else ext[3],
            "extAt": ext[0],
        }
        found.append(got)
        if best is None or key < best["key"]:
            best = got
    if best is not None and not best["late"]:
        # D132: a better ranked level price took and held beyond, the sweep coming inside that move (BTC 30 Sep: the Asia low
        # taken at 08:14, held under to the 5m candle of 09:15, yesterday's New York PM low swept at 09:00 inside it; the
        # trader: "the 08:10 touch counts, the change of character can come later"). Said with the sweep, the check as D89.
        held = [
            x
            for x in found
            if x["late"]
            and x["key"][1] < best["key"][1]
            and x["reach"] < best["reach"] < x["back"] + step
        ]
        if held:
            best["held"] = min(held, key=lambda x: (x["key"][1], -x["reach"]))
    brk = _break(trade, rows, lines, step, at)
    if best is None or brk is None:
        return best or brk
    # D135: both a reversal and a continuation in the 3 hours: the stop says which the trade is, the one whose extreme it
    # protects (between the entry and the stop), the nearer to the stop when it protects both; neither, the reversal
    stop = trade["stop"]

    def protects(x):
        return (stop < x["ext"] < e) if side == 1 else (e < x["ext"] < stop)

    both = [x for x in (best, brk) if protects(x)]
    return min(both, key=lambda x: abs(stop - x["ext"])) if both else best


def _break(trade, rows, lines, step, at):
    """D135, the continuation (docs/trading-rules.md step 6, "closed beyond the old high or low: a continuation setup, trade in
    the direction of the sweep"): in the 3 hours before the order, the best ranked named level a candle of the trade's
    timeframe closed beyond in the trade's direction, from the other side, with no candle closing back before the order; its
    extreme is the pullback's, the most against the trade after the break. None when no level was broken so."""
    e, side = trade["entry"], trade["side"]
    risk = abs(e - trade["stop"])
    # the candles of the trade's timeframe in the window: [open time, high, low, close]
    bars = []
    for r in rows:
        b = r[0] - r[0] % step
        if bars and bars[-1][0] == b:
            bars[-1][1], bars[-1][2], bars[-1][3] = (
                max(bars[-1][1], r[2]),
                min(bars[-1][2], r[3]),
                r[4],
            )
        else:
            bars.append([b, r[2], r[3], r[4]])
    bars = [x for x in bars if x[0] + step <= at]  # closed by the order
    best = None
    for lv in lines:
        p = lv["price"]
        if not risk or abs(p - e) > 3 * risk:
            continue
        kinds = {k for n in lv["names"] if (k := E.level_side(n))}
        if kinds == {"low" if side == 1 else "high"}:
            continue  # a buy breaks a high (or a zone's edge), a sell a low
        for k in range(1, len(bars)):
            if lv.get("since") is not None and bars[k][0] < lv["since"]:
                continue
            was, now = bars[k - 1][3], bars[k][3]
            if not ((was <= p < now) if side == 1 else (was >= p > now)):
                continue
            after = bars[k + 1 :]
            if any((x[3] < p) if side == 1 else (x[3] > p) for x in after):
                continue  # closed back: no continuation
            mins = [r for r in rows if r[0] >= bars[k][0] + step and r[0] < at]
            reach = next(
                (
                    r[0]
                    for r in rows
                    if bars[k][0] <= r[0] < bars[k][0] + step
                    and ((r[2] > p) if side == 1 else (r[3] < p))
                ),
                bars[k][0],
            )
            ext = (
                (
                    min(mins, key=lambda r: r[3])
                    if side == 1
                    else max(mins, key=lambda r: r[2])
                )
                if mins
                else None
            )
            if ext is None:
                continue
            rank = (
                min(E._weight(n) for n in lv["names"])
                if any(E._weight(n) is not None for n in lv["names"])
                else 3
            )
            key = (rank, -reach)
            if best is None or key < best["key"]:
                best = {
                    "key": key,
                    "kind": "break",
                    "level": lv,
                    "reach": reach,
                    "back": bars[k][0],
                    "late": False,
                    "candles": 0,
                    "moves": [reach],
                    "ext": ext[3] if side == 1 else ext[2],
                    "extAt": ext[0],
                }
            break
    return best


def _at_level(lines, p, risk):
    """The named level within a tenth of an R of a price, the nearest."""
    # a tenth of an R to the tick: 121.4 - 121.38 is 0.0200000000000102 in floating point (D127)
    near = [
        lv
        for lv in lines
        if risk and abs(lv["price"] - p) <= 0.1 * risk + 1e-9 * abs(p)
    ]
    return min(near, key=lambda lv: abs(lv["price"] - p), default=None)


def _dist(d, price):
    """A distance as the page says it (D131): the decimals of the price it is measured from (said with :g), and two significant
    digits at least (0.0061 by a SOL price of 121.35, 0.00012 by ALGO's 0.12352, 193.5 by BTC's 82920.1)."""
    d = abs(d)
    if not d:
        return "0"
    s = f"{price:g}"
    own = len(s.split(".")[1]) if "." in s and "e" not in s else 0
    two = max(0, 1 - math.floor(math.log10(d)))
    return (
        f"{round(d, max(own, two)):g}"
        if max(own, two) < 7
        else f"{round(d, max(own, two)):.{max(own, two)}f}".rstrip("0")
    )


def _ord(n):
    return {1: "first", 2: "2nd", 3: "3rd"}.get(n, f"{n}th")


def _range(market, at):
    """The 4H dealing range at the entry (D90): the last 4H swing high and swing low known by then."""
    evs = ((market or {}).get("4h") or {}).get("events") or []
    sw = [
        x
        for x in evs
        if x.get("concept") == "swing"
        and x.get("kind") == "swing"
        and x.get("knownAt") is not None
        and x["knownAt"] <= at
    ]
    hi = max(
        (x for x in sw if x.get("side") == "high"),
        key=lambda x: x["knownAt"],
        default=None,
    )
    lo = max(
        (x for x in sw if x.get("side") == "low"),
        key=lambda x: x["knownAt"],
        default=None,
    )
    if not hi or not lo:
        return None
    return min(hi["price"], lo["price"]), max(hi["price"], lo["price"])


def _day(trade, others):
    """The trader's own trades of the entry's Berlin day before it (D90): which trade this is, the R of those closed before
    it, the last one closed."""
    at = trade["entryTime"]
    day = E.berlin(at)[:-6]
    same = [
        t
        for t in others or []
        if t.get("source") == "mine"
        and not t.get("deletedAt")
        and t.get("id") != trade.get("id")
        and isinstance(t.get("entryTime"), (int, float))
        and t["entryTime"] < at
        and E.berlin(t["entryTime"])[:-6] == day
    ]
    closed = [
        t["result"]
        for t in same
        if isinstance(t.get("result"), dict)
        and isinstance(t["result"].get("R"), (int, float))
        and isinstance(t["result"].get("at"), (int, float))
        and t["result"]["at"] <= at
    ]
    return (
        len(same) + 1,
        round(sum(r["R"] for r in closed), 2),
        max(closed, key=lambda r: r["at"], default=None),
    )


def checklist(trade, chart, m1, by_tf=None, market=None, others=None):
    chart, m1 = chart or {}, m1 or []
    at, tf = (
        E.order_at(trade),
        str(trade.get("tf") or "5m").lower(),
    )  # D130: read to the order
    step, say = E.TF_MS.get(tf, 5 * MIN), E.TF_SAY.get(tf, tf)
    e, s, g, side = trade["entry"], trade["stop"], trade["target"], trade["side"]
    risk = abs(e - s)
    word = "sell" if side == -1 else "buy"
    state, src = _rows(market, chart)
    lines = _levels(chart, m1, at, market)
    out = {}

    def put(key, ok, fact, t=None):
        out[key] = {"ok": ok, "fact": fact, "t": int(at if t is None else t)}

    # 1 direction: the Daily, 4H and 1H swing
    parts = [
        (E.TF_SAY[k], state[k]["swing"])
        for k in ("1d", "4h", "1h")
        if (state.get(k) or {}).get("swing") is not None
    ]
    if parts:
        n = sum(1 for _, v in parts if v == side)
        put(
            "direction",
            n >= 2,
            ", ".join(f"{k} {WAY[v]}" for k, v in parts)
            + f": {n} of {len(parts)} with the {word}{src}",
        )
    else:
        put("direction", None, "Not read: no market map")

    # 2 structure: the trade's timeframe swing
    v = (state.get(tf) or {}).get("swing")
    iv = (state.get(tf) or {}).get("internal")
    if v is None:
        put("structure", None, f"Not read: no {say} swing at the entry")
    else:
        put(
            "structure",
            v == side,
            f"{say} swing {WAY[v]}"
            + ("" if v == side else f": against the {word}")
            # D127: the internal said when it differs (the trader's 5m CHoCH setup reads the 5m internal)
            + (f" ({say} internal {WAY[iv]})" if iv is not None and iv != v else ""),
        )

    # 1b the range: a sell from the 4H premium, a buy from its discount (D90)
    rg = _range(market, at)
    if rg is None:
        put("range", None, "Not read: no 4H swing high and low known at the entry")
    else:
        bot, top = rg
        mid = round((bot + top) / 2, 6)
        if e > top:
            prem, fact = (
                True,
                f"Above the 4H range ({bot:g} to {top:g}): beyond its premium",
            )
        elif e < bot:
            prem, fact = (
                False,
                f"Below the 4H range ({bot:g} to {top:g}): beyond its discount",
            )
        else:
            prem = e > mid
            fact = f"In the 4H {'premium' if prem else 'discount'}: the entry {'above' if prem else 'below'} the 0.5 ({mid:g}) of the range {bot:g} to {top:g}"
        put("range", prem if side == -1 else not prem, fact)

    # 3 timing: the killzone, past its first 30 minutes
    m = ((at - E.ny_offset_hours(at) * HOUR) // MIN) % 1440
    zone = next(((n, a) for n, a, b in E.SESSIONS if a <= m < b), None)
    if zone and zone[0] in TRADE_IN:
        mins = m - zone[1]
        put(
            "timing",
            mins >= 30,
            f"{zone[0]}, {mins} minutes in"
            + ("" if mins >= 30 else ": the first 30 minutes are the fake move"),
        )
    elif zone and zone[0] == "New York lunch":
        put("timing", False, "New York lunch: no new trade there")
    elif zone:
        put("timing", False, f"{zone[0]}: reference only, no trade there")
    else:
        put("timing", False, "Outside the killzones")

    # 4 the sweep, and 5 the level behind it
    sw = _sweep(trade, m1, lines, step)
    side_word = "above" if side == -1 else "below"
    back_word = "under" if side == -1 else "above"
    if sw:
        names = sw["level"]["names"]
        named = _named(names)
        verb = (
            f"touched {named} to the tick"
            if E._same(sw["ext"], sw["level"]["price"])
            else f"took {named}"
        )
        nth = (
            f", the {ORDINAL.get(len(sw['moves']), str(len(sw['moves'])) + 'th')} time (the first at {_clock(sw['moves'][0], at)})"
            if len(sw["moves"]) > 1
            else ""
        )
        brk = sw.get("kind") == "break"
        put(
            "sweep",
            not sw["late"],
            f"Price broke {named} at {_clock(sw['reach'], at)} and the {say} candle of {_clock(sw['back'], at)} closed beyond it: a"
            f" continuation, the pullback's {'low' if side == 1 else 'high'} ({sw['ext']:g}) at {_clock(sw['extAt'], at)}"
            if brk
            else f"Price {verb} at {_clock(sw['reach'], at)}{nth}, but the {say} closed back {back_word} it only with the candle of"
            f" {_clock(sw['back'], at)}, {sw['candles']} candles later: price held beyond it first"
            if sw["late"]
            else (
                f"Price took {_named(sw['held']['level']['names'])} at {_clock(sw['held']['reach'], at)} and held"
                f" {'above' if side == -1 else 'under'} it until the {say} candle of {_clock(sw['held']['back'], at)} closed back"
                f" {back_word} it. Inside that move price"
                if sw.get("held")
                else "Price"
            )
            + f" {verb} at {_clock(sw['reach'], at)}{nth}, and the {say} candle of {_clock(sw['back'], at)} closed back {back_word} it",
            sw["extAt"],
        )
        behind = [
            n for n in names if n.lower().startswith(("previous", "equal", "liq"))
        ]
        rest = names[1:]
        # D128: the S/R zone the sweep's extreme reached into is a level behind it too (BTC 6 Oct: "price touched the S/R
        # (1H) demand zone at 08:14. That is another confluence"), with the minute price entered it
        hl = "high" if side == -1 else "low"
        zones_in = []
        for z in chart.get("srChannels") or []:
            lo, hi = z.get("bottom"), z.get("top")
            if not isinstance(lo, (int, float)) or not isinstance(hi, (int, float)):
                continue
            if lo <= sw["ext"] <= hi:
                into = next(
                    (
                        r[0]
                        for r in m1
                        if sw["moves"][0] <= r[0] <= sw["extAt"]
                        and ((r[2] >= lo) if side == -1 else (r[3] <= hi))
                    ),
                    sw["extAt"],
                )
                # D131: price may have been inside the zone before the sweep began (BTC 30 Sep: from 08:13, the sweep at
                # 08:49): the stay is said from its first minute, every minute from it to the extreme inside the zone
                stay = sw["extAt"]
                for r in reversed(
                    [r for r in m1 if at - 3 * HOUR <= r[0] < sw["extAt"]]
                ):
                    if r[3] > hi or r[2] < lo:
                        break
                    stay = r[0]
                tf_ = (z.get("name") or "").replace("S/R", "").strip(" ()")
                said_z = f"the {E.TF_SAY.get({v: k for k, v in E.SNAP_TF.items()}.get(tf_, tf_), tf_)} S/R zone ({lo:g} to {hi:g})"
                zones_in.append(
                    f"price was inside {said_z} from {_clock(stay, at)}, the sweep's {hl} ({sw['ext']:g}) at {_clock(sw['extAt'], at)} inside it"
                    if stay < sw["moves"][0]
                    else f"the sweep's {hl} ({sw['ext']:g}) reached into {said_z} at {_clock(into, at)}"
                    if into == sw["extAt"]
                    else f"the sweep reached into {said_z} at {_clock(into, at)}, its {hl} ({sw['ext']:g}) at {_clock(sw['extAt'], at)} inside it"
                )
        base = (
            f"{_cap(_named([names[0]]))} is also {' and '.join(_named([n]) for n in names[1:])}"
            if rest
            else f"The {'broken' if sw.get('kind') == 'break' else 'swept'} level is {_named([names[0]])}"
            if behind
            else f"{_cap(_named([names[0]]))} has no other name"
        )
        put(
            "level",
            bool(behind) or bool(zones_in),
            base
            + (
                (", but " if not (behind or rest) else ", and ") + zones_in[0]
                if zones_in
                else ""
            ),
            sw["reach"],
        )
    else:
        put(
            "sweep",
            False,
            f"No named level {side_word} was reached and closed back {back_word} in the 3 hours before",
        )
        put("level", None, "Not read: no sweep")

    # 6 the trigger: a closed CHoCH or BOS of the trade's timeframe, the trade's way, after the sweep's extreme
    after = sw["extAt"] if sw else at - 3 * HOUR
    way = "down" if side == -1 else "up"
    evs = ((market or {}).get(tf) or {}).get("events")
    if evs is not None:
        got = [
            (x["knownAt"], x["kind"])
            for x in evs
            if x.get("concept") == "internal"
            and x.get("kind") in E.BREAKS
            and x.get("dir") == side
            and after < x["knownAt"] <= at
        ]
    else:  # no map: the chart's own break lines, each known at the close of its candle
        got = []
        for x in chart.get("breaks") or []:
            t = E._iso_ms(x.get("time"))
            kind = (
                "choch"
                if str(x.get("label", "")).lower().startswith("choch")
                else "bos"
            )
            if t is not None and x.get("direction") == way and after < t + step <= at:
                got.append((t + step, kind))
    trig = (
        max(got)[0] if got else None
    )  # the close of the trigger's candle, for the leg (D127)
    if got:
        t, kind = max(got)
        late = at - t > MAX_TRIGGER * step  # D89: chasing
        put(
            "trigger",
            not late,
            f"{say} {E.BREAKS[kind]} {way}, closed at {_clock(t, at)}, "
            + (
                "at the entry"
                if t == at
                else f"{(at - t) // MIN} minutes before the entry"
            )
            + (f": too long before it ({MAX_TRIGGER} candles at most)" if late else ""),
            t,
        )
    else:
        put(
            "trigger",
            False,
            f"No {say} change of character or break of structure {way} "
            + ("after the sweep" if sw else "in the 3 hours before"),
        )

    # 7 the entry zone: the 0.5 of the leg, an FVG of the trade's direction, the order block
    if sw:
        # D127: the leg runs to its extreme before the order filled: the trader draws the fib to where the leg ended, inside
        # the entry candle too (JTO 10 Oct: "the fib runs to the 08:31 low", filled 08:33, the candle of 08:30)
        fill = E.fill_at(trade, m1, at) or at
        legs = [r for r in m1 if sw["extAt"] <= r[0] < max(fill, at)] or [
            r for r in m1 if sw["extAt"] <= r[0] <= sw["extAt"]
        ]

        def half(rows_):
            far_ = min(r[3] for r in rows_) if side == -1 else max(r[2] for r in rows_)
            q = round((sw["ext"] + far_) / 2, 6)
            return q, (e >= q if side == -1 else e <= q)

        eq, past = half(legs)
        # the leg to the change of character candle: where the trader's fib ends when the order is set at its close (SOL 4
        # Oct: "the low of the candle that closes the change of character"); said too when it differs, either one counts
        candle = [r for r in m1 if sw["extAt"] <= r[0] < trig] if trig else []
        if candle and half(candle)[0] != eq:
            eq1, past1 = half(candle)
            ends = "low" if side == -1 else "high"
            parts = [
                f"{'past' if past1 else 'not past'} the 0.5 of the leg to the change of character candle ({eq1:g}),"
                f" {'past' if past else 'not past'} the 0.5 to the {ends} before the fill ({eq:g})"
            ]
            past = past or past1
        else:
            parts = [f"{'past' if past else 'not past'} the 0.5 of the leg ({eq:g})"]
        allowed = {E.SNAP_TF[k] for k in TFS[TFS.index(tf) :]} if tf in TFS else set()
        gaps = [
            z
            for z in E.map_gaps(
                market, at, e, chart.get("fvgs"), chart.get("fvgsFrom") == "state"
            )
            if z.get("dir") == side
            and z["bottom"] <= e <= z["top"]
            and (z.get("name") or "").strip("FVG ()") in allowed
        ]
        gaps.sort(
            key=lambda z: [E.SNAP_TF[k] for k in TFS].index(z["name"].strip("FVG ()"))
        )
        parts.append(
            f"inside the {E._gap_said(gaps[0], at)}"
            if gaps
            else f"in no FVG of the {word}"
        )
        start = sw["extAt"] - sw["extAt"] % step
        bars = [b for b in E._bars(m1, step) if at - 3 * HOUR <= b[0] <= start]
        ob = next(
            (b for b in reversed(bars) if (b[4] > b[1] if side == -1 else b[4] < b[1])),
            None,
        )
        inside_ob = bool(ob) and ob[3] <= e <= ob[2]
        if ob:
            parts.append(
                f"{'inside' if inside_ob else 'not in'} the order block ({ob[3]:g} to {ob[2]:g})"
            )
        else:
            parts.append("no order block before the move")
        n = sum((past, bool(gaps), inside_ob))
        put("zone", n >= 1, f"{n} of 3: " + ", ".join(parts))
    else:
        put("zone", None, "Not read: no sweep, so no leg")

    # 8 EMA: the 1H channel not against the trade, the 15m said too
    h1, m15 = (state.get("1h") or {}).get("ema"), (state.get("15m") or {}).get("ema")
    if h1 is None:
        put("ema", None, "Not read: no 1H EMA at the entry")
    else:
        against = h1 == -side
        put(
            "ema",
            not against,
            f"1H {WAY[h1]}"
            + (f", 15m {WAY[m15]}" if m15 is not None else "")
            + (f": against the {word}" if against else ""),
        )

    # 9 the stop: beyond the sweep's extreme (D135: the pullback's in a continuation)
    if sw:
        whose = "pullback's" if sw.get("kind") == "break" else "sweep's"
        d = _dist(s - sw["ext"], sw["ext"])
        hl = "high" if side == -1 else "low"
        beyond = (s - sw["ext"]) * -side > 0
        # D127: the level the stop sits by (the PD level stop: "the PDH became a high confluence level for my stop loss")
        by = _at_level(
            [x for x in E.live(lines) if (x["price"] - sw["ext"]) * -side > 0], s, risk
        )
        by_said = (
            ""
            if not by
            else f", at {_named(by['names'])} ({by['price']:g})"
            if E._same(by["price"], s)
            else f", just past {_named(by['names'])} ({by['price']:g})"
            if (s - by["price"]) * -side > 0
            else f", just short of {_named(by['names'])} ({by['price']:g}): a wick to it takes the stop"
        )
        put(
            "stop",
            beyond,
            f"{d} beyond the {whose} {hl} ({sw['ext']:g}){by_said}"
            if beyond
            else (f"{d} inside" if d != "0" else "At")
            + f" the {whose} {hl} ({sw['ext']:g}): a wick back to it takes the stop",
        )
    else:
        put("stop", None, "Not read: no sweep")

    if E.berlin(at)[:3] in (
        "Sat",
        "Sun",
    ):  # D90: crypto is thin on a weekend; a fact, not a fail
        out["timing"]["fact"] += ", on a weekend (thin market)"

    # 10 the target: at least 1.5R, and the level it sits at
    if risk:
        r = abs(g - e) / risk
        # D114: only levels price had not traded through by the entry: a taken one is liquidity gone, in no target's way
        ahead = E.live(lines)
        lv = _at_level(ahead, g, risk)
        # the target's path (D90): up to two named levels between the entry and the target, nearest first
        path = sorted(
            (x for x in ahead if x is not lv and min(e, g) < x["price"] < max(e, g)),
            key=lambda x: abs(x["price"] - e),
        )[:2]
        path_said = ", ".join(f"{_named(x['names'])} ({x['price']:g})" for x in path)
        ok = (
            round(r, 2) >= 1.5
        )  # judged as the page shows it (1.498R is the 1.5R on the page)
        zones = E.zones_at(
            trade, chart, m1, market
        )  # D127: the demand or supply zone and the FVG it aims at
        put(
            "target",
            ok,
            f"{round(r, 2):g}R"
            + (f", at {_named(lv['names'])}" if lv else "")
            + (f", by {' and '.join(z['said'] for z in zones)}" if zones else "")
            + (f", in the way: {path_said}" if path else "")
            + ("" if ok else ": under the 1.5R minimum"),
        )
    else:
        put("target", None, "Not read: no stop")

    # D117: no check of the trader's day: the checklist reads the setup on the chart, never the trader

    return [dict(out[k], key=k, title=t, rule=rule) for k, t, rule in TITLES]


def checklist_text(checks):
    """The checklist as Claude reads it (D83): fixed facts, one line each."""
    if not checks:
        return ""
    mark = {True: "with", False: "against", None: "not read"}
    return (
        "THE ENTRY CHECKLIST (worked out by the system from the market map and the candles; fixed facts, never contradict them; which checks this setup must pass is its script):\n"
        + "\n".join(f"- {c['title']} ({mark[c['ok']]}): {c['fact']}" for c in checks)
    )
