"""What Claude is given to see a trade as the trader does (docs/cockpit.md D63). Pure: no files, no HTTP (server.py gives it the
candles).

Found on the trader's SOL sell of 2026-10-04: Claude was told the price 121.27 as "P4HH" and as an S/R channel's top, never as
the Asia high (the chart's snapshot holds no sessions), so it answered "the Asian high is not among the levels I have". It spoke
UTC ("07:25") where the trader thinks in Berlin time ("9:25"), had five 5m candles of a trade entered on the 1m chart, and
nothing of what the trade did after its entry.

So, from the candles and exact:
  sessions(rows1m, upto)        the session boxes before the entry (Asia, London, New York AM, lunch, PM) with their highs and lows
  level_names(chart, sessions)  every name a price carries (121.27: Asia high, previous 4H high, S/R (15min) top, your fib 1)
  at_levels(rows, names)        what a timeframe's candles last did at those levels (touched to the tick, swept, closed through)
  course(trade, rows1m, names)  how the trade went: the fill, the worst and the best moment, the exit, what came after
  surroundings(...)             all of it, as one picture for the prompt
Every clock time is Berlin time, as the trader reads the chart. Standard library only (no time zone database on Windows)."""

import calendar
import re
import datetime

MIN = 60000
HOUR = 3600000
# the Nexus sessions, New York clock, in minutes of the day (indicator/nexus.pine, engine/market.js SESSION_WINDOWS)
SESSIONS = (
    ("Asia", 20 * 60, 24 * 60),
    ("London", 2 * 60, 5 * 60),
    ("New York AM", 9 * 60 + 30, 11 * 60),
    ("New York lunch", 12 * 60, 13 * 60),
    ("New York PM", 13 * 60 + 30, 16 * 60),
)
# the chart's short labels, said as the trader says them
LONG = {
    "P4HH": "previous 4H high (P4HH)",
    "P4HL": "previous 4H low (P4HL)",
    "PDH": "previous day's high (PDH)",
    "PDL": "previous day's low (PDL)",
    "PWH": "previous week's high (PWH)",
    "PWL": "previous week's low (PWL)",
    "EQH": "equal highs (EQH)",
    "EQL": "equal lows (EQL)",
}
DAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")  # fmt: skip


def _gm(ms):
    """The UTC calendar fields of a moment (also before 1970, where Windows' own clock refuses)."""
    return (
        datetime.datetime(1970, 1, 1) + datetime.timedelta(milliseconds=ms)
    ).timetuple()


def _utc(year, month, day, hour=0):
    return calendar.timegm((year, month, day, hour, 0, 0)) * 1000


def _sunday(year, month, nth):
    """The nth Sunday of a month (nth -1: the last), as a day of the month."""
    days = [
        d
        for d in range(1, calendar.monthrange(year, month)[1] + 1)
        if calendar.weekday(year, month, d) == 6
    ]
    return days[nth]


def ny_offset_hours(ms):
    """Hours New York is behind UTC: 4 from the second Sunday of March 07:00 UTC to the first Sunday of November 06:00 UTC."""
    y = _gm(ms).tm_year
    return (
        4
        if _utc(y, 3, _sunday(y, 3, 1), 7) <= ms < _utc(y, 11, _sunday(y, 11, 0), 6)
        else 5
    )


def berlin_offset_hours(ms):
    """Hours Berlin is ahead of UTC: 2 from the last Sunday of March 01:00 UTC to the last Sunday of October 01:00 UTC."""
    y = _gm(ms).tm_year
    return (
        2
        if _utc(y, 3, _sunday(y, 3, -1), 1) <= ms < _utc(y, 10, _sunday(y, 10, -1), 1)
        else 1
    )


def berlin(ms, day=True):
    """A moment as the trader's clock shows it: "Sun 4 Oct 09:25", or "09:25"."""
    t = _gm(ms + berlin_offset_hours(ms) * HOUR)
    clock = f"{t.tm_hour:02d}:{t.tm_min:02d}"
    return (
        f"{DAYS[t.tm_wday]} {t.tm_mday} {MONTHS[t.tm_mon - 1]} {clock}"
        if day
        else clock
    )


def order_at(trade):
    """When the order was set (D130): the moment of what the trader could know, the one the checklist, the line of moments, the
    facts and the chart at the entry read to. The trader sets it on the chart, or Claude offers it; unset, the position's start."""
    o = trade.get("orderAt")
    if isinstance(o, (int, float)) and not isinstance(o, bool):
        return int(o)
    return int(trade["entryTime"])


def fill_at(trade, m1, frm=None):
    """The first minute price reached the entry from a moment on (D127, D130): where an order set then filled. None: never,
    within a day."""
    t0 = order_at(trade) if frm is None else frm
    e, side = trade["entry"], trade["side"]
    for r in m1 or []:
        if r[0] < t0:
            continue
        if r[0] >= t0 + 24 * HOUR:
            break
        if (
            (r[2] >= e or _same(r[2], e))
            if side == -1
            else (r[3] <= e or _same(r[3], e))
        ):
            return r[0]
    return None


def moment_of(clock, near):
    """The moment a Berlin clock time ("09:25") names, on the day that puts it closest to `near` (the trade's entry): Claude
    points at moments by the clock the trader reads."""
    m = re.fullmatch(r"\s*(\d{1,2})[:.](\d{2})\s*", str(clock or ""))
    if not m or int(m.group(1)) > 23 or int(m.group(2)) > 59:
        return None
    want = int(m.group(1)) * 60 + int(m.group(2))
    best = None
    for shift in (-1, 0, 1):
        day = near + shift * 24 * HOUR
        t = _gm(day + berlin_offset_hours(day) * HOUR)
        local_midnight = (
            day
            + berlin_offset_hours(day) * HOUR
            - (t.tm_hour * 60 + t.tm_min) * MIN
            - t.tm_sec * 1000
        )
        utc_ms = local_midnight + want * MIN
        utc_ms -= berlin_offset_hours(utc_ms - 2 * HOUR) * HOUR
        if best is None or abs(utc_ms - near) < abs(best - near):
            best = utc_ms
    return best


def sessions(rows, upto, keep=6, raw=False):
    """The session boxes the 1m candles before `upto` give, oldest first, the last `keep`: name, the Berlin day and hours, the
    high and the low with their minutes, and whether the session was still running at `upto`. rows: [t, o, h, l, c, v]."""
    boxes = {}
    for r in rows or []:
        t = r[0]
        if t >= upto:
            break
        m = ((t - ny_offset_hours(t) * HOUR) // MIN) % 1440
        for name, a, b in SESSIONS:
            if a <= m < b:
                start = t - (m - a) * MIN
                box = boxes.setdefault(
                    (start, name),
                    {
                        "name": name,
                        "start": start,
                        "end": start + (b - a) * MIN,
                        "hi": r[2],
                        "hiAt": t,
                        "lo": r[3],
                        "loAt": t,
                    },
                )
                if r[2] > box["hi"]:
                    box["hi"], box["hiAt"] = r[2], t
                if r[3] < box["lo"]:
                    box["lo"], box["loAt"] = r[3], t
    out = []
    for (_, _), b in sorted(boxes.items()):
        out.append(
            {
                "name": b["name"],
                "day": berlin(b["start"])[:-6],
                "from": berlin(b["start"], day=False),
                "to": berlin(b["end"], day=False),
                "high": b["hi"],
                "highAt": berlin(b["hiAt"], day=False),
                "low": b["lo"],
                "lowAt": berlin(b["loAt"], day=False),
                "running": upto < b["end"],
            }
        )
        if raw:  # the same moments in milliseconds (never shown): when the session ends and when it made its high and low
            out[-1].update(
                _start=b["start"], _end=b["end"], _hiAt=b["hiAt"], _loAt=b["loAt"]
            )
    return out[-keep:]


def _same(a, b):
    return abs(a - b) <= max(abs(a), abs(b)) * 1e-9


PERIODS = (("4h", "P4HH", "P4HL"), ("1d", "PDH", "PDL"), ("1w", "PWH", "PWL"))


def map_periods(market, at):
    """The previous 4H, day and week high and low from the market map (D82), each from the close of its period: [(price, name,
    ms)], and the short labels the map gave (the snapshot's own give way to them)."""
    out, labels = [], set()
    for tf, hi, lo in PERIODS:
        got = [
            x
            for x in ((market or {}).get(tf) or {}).get("events") or []
            if x.get("concept") == "period"
            and x.get("knownAt") is not None
            and x["knownAt"] <= at
        ]
        if not got:
            continue
        x = max(got, key=lambda x: x["knownAt"])
        out += [(x["high"], LONG[hi], x["knownAt"]), (x["low"], LONG[lo], x["knownAt"])]
        labels |= {hi, lo}
    return out, labels


# the timeframes whose gaps the map reader gives Claude, named as the chart names them (D101: the Daily and Weekly too; the
# reader stopped at 4H and Claude never saw a Daily gap unless the chart happened to draw it)
SNAP_TF = {
    "1m": "1min",
    "5m": "5min",
    "15m": "15min",
    "1h": "1H",
    "4h": "4H",
    "1d": "D",
    "1w": "W",
}


def _iso(ms):
    return (
        datetime.datetime(1970, 1, 1) + datetime.timedelta(milliseconds=ms)
    ).strftime("%Y-%m-%dT%H:%MZ")


def map_gaps(market, at, entry, chart_gaps=(), drawn=False):
    """The FVGs open at the entry, from the market map where it has the timeframe (D82): complete by the entry (the close of the
    third candle) and not closed through by then, the two nearest the entry on each side per timeframe, in the snapshot's shape
    ({name, top, bottom, since, knownAt, forming, dir}). The snapshot's gaps of a timeframe the map has give way to them; a gap
    still forming at the entry is not taken from the map (its third candle had not closed: it was no gap yet).
    drawn (D111): the chart's gaps are the entry read's, by the chart's own rule (engine/drawn.js), so they are the answer: the
    map holds no touch and would bring back gaps price had come back into, which the chart no longer draws."""
    if drawn:
        return list(chart_gaps or [])
    have, out = set(), []
    for tf, said in SNAP_TF.items():
        evs = ((market or {}).get(tf) or {}).get("events")
        if evs is None:
            continue
        have.add(said)
        ends = {
            x["id"][: -len("|end")]: x["knownAt"]
            for x in evs
            if x.get("concept") == "fvg" and x.get("kind") == "fvg-end"
        }
        open_ = [
            x
            for x in evs
            if x.get("concept") == "fvg"
            and x.get("kind") == "fvg"
            and x["knownAt"] <= at
            and not (x["id"] in ends and ends[x["id"]] <= at)
        ]
        for up in (True, False):
            side = [x for x in open_ if ((x["lo"] + x["hi"]) / 2 > entry) == up]
            side.sort(key=lambda x: min(abs(x["lo"] - entry), abs(x["hi"] - entry)))
            for x in side[:2]:
                out.append(
                    {
                        "name": f"FVG ({said})",
                        "top": x["hi"],
                        "bottom": x["lo"],
                        "since": _iso(x["drawnAt"]),
                        "knownAt": _iso(x["knownAt"]),
                        "forming": False,
                        "dir": x.get("dir"),
                    }
                )
    for z in chart_gaps or []:
        m = re.search(r"\((.+)\)", z.get("name") or "")
        if not (m and m.group(1) in have):
            out.append(z)
    return out


def level_names(chart, boxes, today=None, market=None, at=None, rows=None):
    """Every price level the trader can see at the entry, each with every name it carries, the sessions' names first (they are
    the trader's words): [{price, names}], highest first. A session older than the newest of its name is "the Asia before".
    With the market map, the previous 4H, day and week come from it, from the close of their period (D82).
    rows (D114): the 1m candles before the entry; a high or a low price traded through after it existed and before the entry
    gets takenAt, the minute of the first candle beyond it (the Nexus rule, "Until Mitigated": a high is taken by a high above
    it, a low by a low under it). The chart ends such a session level there: a taken level is in no target's way."""
    import lab_claude  # the chart's own levels and the trader's drawings (named there)

    periods, labels = (
        map_periods(market, at) if market and at is not None else ([], set())
    )
    if labels:
        chart = dict(
            chart or {},
            levels=[
                x
                for x in (chart or {}).get("levels") or []
                if x.get("label") not in labels
            ],
        )

    done, running, seen = [], [], set()
    for b in reversed(boxes or []):  # the newest of each name
        if b["name"] in seen:
            continue
        seen.add(b["name"])
        to = running if b["running"] else done
        so_far = " so far" if b["running"] else ""
        # a session of another day than the entry's says so: yesterday's New York is far behind today's Asia (D80)
        old = "yesterday's " if today and b.get("day") and b["day"] != today else ""
        to.append((b["high"], f"{old}{b['name']} high{so_far}"))
        to.append((b["low"], f"{old}{b['name']} low{so_far}"))
    pairs = (
        done + running
    )  # a finished session's level before the one still being made: "the Asia high", then "London's so far"
    for p, n in lab_claude.named_levels(chart or {}):
        pairs.append((p, LONG.get(n, n)))
    pairs += [(p, n) for p, n, _ in periods]
    since = _since(chart or {}, boxes or []) + periods
    out = []
    for p, n in pairs:
        if not isinstance(p, (int, float)):
            continue
        hit = next((x for x in out if _same(x["price"], p)), None)
        if hit is None:
            hit = {"price": p, "names": [n]}
            out.append(hit)
        elif n not in hit["names"]:
            hit["names"].append(n)
        # sinceOf: from when the level exists under each of its names, in milliseconds; since: the earliest of them. The
        # trader, 2026-10-06: a level was read on candles from before it was there, the candle that made it included.
        when = next((t for q, m, t in since if m == n and _same(q, p)), None)
        if when is not None:
            hit.setdefault("sinceOf", {}).setdefault(n, when)
            hit["since"] = min(hit["sinceOf"].values())
    # D133: equal highs and lows count from when the map knew them (the chart's list has no time: never taken before)
    tfk = str((chart or {}).get("timeframe") or "").lower()
    eqs = [
        x
        for x in ((market or {}).get(tfk) or {}).get("events") or []
        if x.get("concept") == "equal"
        and x.get("knownAt") is not None
        and (at is None or x["knownAt"] <= at)
    ]
    for x in out:
        for n, kind, pick in (
            ("equal highs (EQH)", "eqh", max),
            ("equal lows (EQL)", "eql", min),
        ):
            if n in x["names"] and n not in (x.get("sinceOf") or {}):
                when = [
                    e["knownAt"]
                    for e in eqs
                    if e.get("kind") == kind
                    and _same(pick(e["level1"], e["level2"]), x["price"])
                ]
                if when:
                    x.setdefault("sinceOf", {})[n] = max(when)
                    x["since"] = min(x["sinceOf"].values())
    # D133: a liquidity level's side and its sweep, as the entry read gives them (Liquidity Swings: of a swing high or low)
    liq = [
        y
        for y in (chart or {}).get("liquidityLevels") or []
        if isinstance(y.get("price"), (int, float))
    ]
    if at is not None:
        # D133: the 1H candles of the 30 days before the minutes read: a level taken before them is taken too (by the hour)
        start = rows[0][0] if rows else at
        older = [r for r in (market or {}).get("older1h") or [] if r[0] + HOUR <= start]
        for x in out:
            mine = [y for y in liq if _same(y["price"], x["price"])]
            liq_side = next(
                (y["side"] for y in mine if y.get("side") in ("high", "low")), None
            )
            swept = [
                y["sweptAt"]
                for y in mine
                if isinstance(y.get("sweptAt"), (int, float)) and y["sweptAt"] < at
            ]
            p = x["price"]
            # each name from its own time (D133: a price can carry an old level and a new one, today's Asia high made where
            # Saturday's liquidity was taken on Sunday): the price is taken once every name with a side is, at the last take
            takes, open_ = [], False
            for n in x["names"]:
                kind = level_side(n) or (
                    liq_side if str(n).startswith("Liq (") else None
                )
                since = (x.get("sinceOf") or {}).get(n)
                if kind is None or since is None or " so far" in n:
                    continue  # a session still running has no level yet (D70)

                def beyond(r, kind=kind):
                    return (r[2] > p if kind == "high" else r[3] < p) and not _same(
                        r[2] if kind == "high" else r[3], p
                    )

                hit = next((r[0] for r in older if r[0] >= since and beyond(r)), None)
                if (
                    hit is not None
                ):  # the hour candle: its minute (CRV 21 Sep: 15:00 was the take of 15:11)
                    hit = _to_minute((chart or {}).get("coin"), hit, HOUR, p, kind)
                if hit is None:
                    hit = next(
                        (r[0] for r in rows or [] if since <= r[0] < at and beyond(r)),
                        None,
                    )
                if str(n).startswith("Liq (") and swept and hit is None:
                    # the entry read's sweep when the candles here have none, put on its minute (LINK: a weekly level swept
                    # on Fri 5 Jun at 18:11 was said at the week's open)
                    hit = _to_minute(
                        (chart or {}).get("coin"), min(swept), 7 * 24 * HOUR, p, kind
                    )
                if hit is None:
                    open_ = True
                else:
                    takes.append(hit)
            if not open_ and not takes and swept:
                takes = [  # a liquidity level with no time of its own: the entry read's sweep, on its minute
                    _to_minute(
                        (chart or {}).get("coin"),
                        min(swept),
                        7 * 24 * HOUR,
                        p,
                        liq_side or "low",
                    )
                ]
            if takes and not open_:
                x["takenAt"] = max(takes)
    return sorted(out, key=lambda x: -x["price"])


# D133: the candle store, set by the server when it has a history (a test server has none): candles(coin, tf, frm, to) -> rows.
# A take older than the minutes read (the 1H candles of 30 days, a sweep of the entry read) is put on its minute with it.
CANDLES = None


def _to_minute(coin, t, span, p, kind):
    """The first minute beyond a price in [t, t + span): the hour candles, then the minutes of the first hour beyond. t when the
    store has none."""
    if CANDLES is None or not coin:
        return t
    try:
        hours = CANDLES(coin, "1h", t - t % HOUR, t + span)

        def beyond(r):
            return (r[2] > p if kind == "high" else r[3] < p) and not _same(
                r[2] if kind == "high" else r[3], p
            )

        h = next((r for r in hours if r[0] + HOUR > t and beyond(r)), None)
        if h is None:
            return t
        m = next(
            (r[0] for r in CANDLES(coin, "1m", max(h[0], t), h[0] + HOUR) if beyond(r)),
            None,
        )
        return m if m is not None else max(h[0], t)
    except Exception:  # noqa: BLE001 (the hour is still right)
        return t


def level_side(name):
    """Whether a level's name makes it a high or a low (D114): "Asia high", "previous day's high (PDH)", "equal highs", "swing
    LH" are highs; the mirror words lows. None for a zone, a line or a drawing."""
    n = (name or "").lower()
    if re.search(r"\bhighs?\b|\b(hh|lh)\b", n):
        return "high"
    if re.search(r"\blows?\b|\b(ll|hl)\b", n):
        return "low"
    return None


def ends_when_taken(level):
    """D133: a level whose line the chart ends where price trades through it: a session's high or low (D114), and on a lower
    chart a higher timeframe's liquidity (the sweep takes it)."""
    return session_only(level) or all(
        str(n).startswith("Liq (") for n in level.get("names") or [None]
    )


def session_only(level):
    """A level whose every name is a session's high or low: the chart ends its line where price trades through it (D114)."""
    return all(
        any(
            n.split(" so far")[0].endswith(f"{s} {k}")
            for s, _, _ in SESSIONS
            for k in ("high", "low")
        )
        for n in level.get("names") or []
    )


def away_from_top(x):
    return -x["price"]


def nearest_both_sides(levels, entry, reach, n=14):
    """The levels Claude is told (D114): within reach of the entry, the nearest above and the nearest below, half each (the rest
    from the other side when one side has fewer), highest first. The 14 highest alone left a sell without a level toward its
    target."""

    def away(x):
        return abs(x["price"] - entry)

    def above(x):
        return x["price"] >= entry

    near = [x for x in levels or [] if away(x) <= reach]
    up = sorted((x for x in near if above(x)), key=away)
    down = sorted((x for x in near if not above(x)), key=away)
    k_up = min(len(up), max(n // 2, n - len(down)))
    return sorted(up[:k_up] + down[: n - k_up], key=away_from_top)


def live(levels):
    """The levels price had not traded through by the entry (D114): the ones the chart still draws as levels."""
    return [x for x in levels or [] if not x.get("takenAt")]


TF_MS = {
    "1m": MIN,
    "5m": 5 * MIN,
    "15m": 15 * MIN,
    "1h": HOUR,
    "4h": 4 * HOUR,
    "1d": 24 * HOUR,
}


def _iso_ms(text):
    try:
        return (
            calendar.timegm(
                datetime.datetime.strptime(text, "%Y-%m-%dT%H:%MZ").timetuple()
            )
            * 1000
        )
    except (TypeError, ValueError):
        return None


def _since(chart, boxes):
    """From when each named level exists: [(price, name, ms)]. A finished session's high and low count from the session's
    end, a running one's from the minute after it was made; a swing point and a liquidity level from their own time; the
    previous 4H, day and week from the start of the candle running at the entry."""
    out = []
    for b in boxes:
        if "_end" not in b:
            continue
        for old in ("", "yesterday's "):  # under either name (level_names says the day)
            if b["running"]:
                out.append(
                    (b["high"], f"{old}{b['name']} high so far", b["_hiAt"] + MIN)
                )
                out.append((b["low"], f"{old}{b['name']} low so far", b["_loAt"] + MIN))
            else:
                out.append((b["high"], f"{old}{b['name']} high", b["_end"]))
                out.append((b["low"], f"{old}{b['name']} low", b["_end"]))
    step = TF_MS.get(str(chart.get("timeframe") or "").lower(), MIN)
    for x in chart.get("swingPoints") or []:
        t = _iso_ms(x.get("time"))
        if t is not None:
            out.append((x["price"], f"swing {x['label']}", t + step))
    for x in chart.get("liquidityLevels") or []:
        t = _iso_ms(x.get("since"))
        if t is not None:
            name = (x.get("name") or "liquidity") + (
                " (closed through)" if x.get("closedThrough") else ""
            )
            out.append((x["price"], name, t))
    at = _iso_ms(chart.get("moment"))
    if at is not None:
        for x in chart.get("levels") or []:
            label = str(x.get("label") or "")
            span = (
                4 * HOUR
                if label.startswith("P4H")
                else 24 * HOUR
                if label.startswith("PD")
                else None
            )
            if span:
                out.append((x["price"], LONG.get(label, label), at - at % span))
    return out


def at_levels(rows, names, n=40, keep=6, raw=False):
    """What these candles last did at each named level, the most recent first: touched it to the tick and turned, wicked
    beyond and closed back (a sweep, with how far), closed through it, or came back to it and held. rows end before the entry."""
    rows = (rows or [])[-n:]
    out = []
    for lv in names or []:
        p, last, broke = lv["price"], None, 0
        for k, r in enumerate(rows):
            o, h, lo, c = r[1], r[2], r[3], r[4]
            prev = rows[k - 1][4] if k else o
            was = 1 if prev > p else -1 if prev < p else 0
            if not (lo <= p <= h) or was == 0:
                continue
            if lv.get("since") is not None and r[0] < lv["since"]:
                continue  # the level was not there yet
            now = 1 if c > p else -1 if c < p else 0
            ext = lo if was == 1 else h
            if now == -was:
                what, broke = (
                    f"closed through it {'upward' if now == 1 else 'downward'}",
                    now,
                )
            elif now != was:
                continue
            elif broke == now:
                what = (
                    f"came back to it from {'above' if now == 1 else 'below'} and held"
                )
            elif _same(ext, p):
                what = (
                    f"touched it to the tick and turned {'up' if was == 1 else 'down'}"
                )
            else:
                what = f"wicked {'below' if was == 1 else 'above'} it by {abs(ext - p):.6g} and closed back {'above' if was == 1 else 'below'} (a sweep)"
            last = (r[0], what)
        if last:
            out.append(
                {
                    "level": " / ".join(lv["names"][:3]),
                    "price": p,
                    "what": last[1],
                    "at": berlin(last[0], day=False),
                    "_t": last[0],
                }
            )
    out.sort(key=lambda x: -x["_t"])

    # by rank (D80: today's sessions and the previous period first, yesterday's sessions last), then the most recent
    def rank(x):
        return min(
            (_weight(n) for n in x["level"].split(" / ") if _weight(n) is not None),
            default=3,
        )

    picked = sorted(
        sorted(out, key=lambda x: (rank(x), -x["_t"]))[:keep], key=lambda x: -x["_t"]
    )
    # raw: with "_t", the candle of each event in milliseconds (moments, below)
    return (
        picked if raw else [{k: v for k, v in x.items() if k != "_t"} for x in picked]
    )


def course(trade, rows, names, ms=None):
    """How the trade went on the 1m candles from its entry: when it was in (a rules setup at its entry moment, the trader's own
    position at the first minute through its price), the worst moment (how close to the stop), the best one, the levels it
    touched on the way, the exit, and what the next hour did. Hindsight: for teaching, never for the grade."""
    e, s, g, side, at = (
        trade["entry"],
        trade["stop"],
        trade["target"],
        trade["side"],
        trade["entryTime"],
    )
    risk = abs(e - s)
    if not risk:
        return None
    market = trade.get("source") == "rules"
    r_of = lambda p: round((p - e) * side / risk, 2)  # noqa: E731
    opened = worst = best = exit_ = None
    touched, after, marks = [], [], []
    import lab_result  # D135: the same opening as the trade's result (a minute that jumps over the entry)

    prev = None
    for r in rows or []:
        t, h, lo = r[0], r[2], r[3]
        if t + MIN <= at:
            prev = r[4]
            continue
        if exit_ is not None:
            if t < exit_[0] + 60 * MIN:
                after.append(r)
            continue
        if opened is None:
            if market or lab_result.crossed(prev, h, lo, e):
                opened = max(t, at)
            else:
                prev = r[4]
                continue
        against, with_ = (lo, h) if side == 1 else (h, lo)
        if worst is None or (against - worst[1]) * side < 0:
            worst = (t, against)
        if best is None or (with_ - best[1]) * side > 0:
            best = (t, with_)
        for lv in names or []:
            if (
                lo <= lv["price"] <= h
                and min(s, g) <= lv["price"] <= max(s, g)
                and not _same(lv["price"], e)
            ):
                label = " / ".join(lv["names"][:2])
                if all(x["level"] != label for x in touched):
                    touched.append({"level": label, "at": berlin(t, day=False)})
                    marks.append((t, label, lv["price"]))
        hit_stop = lo <= s if side == 1 else h >= s
        hit_target = h >= g if side == 1 else lo <= g
        if hit_stop or hit_target:
            exit_ = (t, "stop" if hit_stop else "target")
    if ms is not None:  # the same course in milliseconds, for the line of moments
        ms.update(
            opened=opened,
            worst=worst,
            best=best,
            exit=exit_,
            touched=marks,
            after=after,
        )
    if opened is None:
        return {
            "filled": "never",
            "note": "the price never traded at the entry after the entry moment",
        }
    out = {"filled": berlin(opened, day=False)}
    if worst:
        wr = max(-1.0, r_of(worst[1]))
        out["worst"] = {
            "at": berlin(worst[0], day=False),
            "R": wr,
            "fromTheStop": f"{round(1 + wr, 2):g}R",
        }
    if best:
        out["best"] = {"at": berlin(best[0], day=False), "R": r_of(best[1])}
    out["touchedOnTheWay"] = touched[:6]
    if exit_ is None:
        out["exit"] = {"what": "still open at the end of the candles read"}
        return out
    out["exit"] = {
        "what": exit_[1],
        "at": berlin(exit_[0], day=False),
        "afterMins": round((exit_[0] - opened) / MIN),
    }
    if after:
        edge = g if exit_[1] == "target" else s
        far = max((x[2] if side == 1 else -x[3]) for x in after) * (
            1 if side == 1 else -1
        )
        back = min((x[3] if side == 1 else -x[2]) for x in after) * (
            1 if side == 1 else -1
        )
        on = round((far - edge) * side / risk, 1)
        ret = round((back - edge) * side / risk, 1)
        out["afterTheExit"] = {
            "ranOn": f"{max(0.0, on):g}R further in the trade's direction within the next hour",
            "cameBack": f"{max(0.0, -ret):g}R back against it within the next hour",
        }
    return out


def _is_break(level):
    """A level whose only names are the chart's break lines ("BOS up", "ChoCH down")."""
    return all(n.lower().startswith(("bos", "choch")) for n in level["names"])


def surroundings(trade, chart, m1, by_tf, market=None):
    """Everything around the trade, as one picture for Claude. m1: 1m candles from about 30 hours before the entry to after the
    exit. by_tf: {"5m": rows, "15m": rows, "1h": rows} closed before the entry. Every clock time is Berlin time."""
    at = order_at(trade)  # D130: what was known when the order was set
    before = [r for r in m1 or [] if r[0] < at]
    boxes = sessions(before, at, raw=True)
    names = level_names(
        chart, boxes, today=berlin(at)[:-6], market=market, at=at, rows=before
    )
    boxes = [{k: v for k, v in b.items() if not k.startswith("_")} for b in boxes]
    table = {
        str(x.get("tf", "")).lower(): x
        for x in ((chart or {}).get("nexusTable") or {}).get("rows") or []
    }
    frames = {}
    when = lambda ms: berlin(ms, day=berlin(ms)[:-6] != berlin(at)[:-6])  # noqa: E731 (the day, when it is not the entry's)
    for tf, rows in [("1m", before)] + list((by_tf or {}).items()):
        rows = rows or []
        step = rows[1][0] - rows[0][0] if len(rows) > 1 else MIN
        rows = [
            r for r in rows if r[0] + step <= at
        ]  # closed before the entry: a candle still forming holds minutes after it
        if not rows:
            continue
        last = rows[-1]
        arrows = table.get(tf) or {}
        rng = rows[-24:]
        hi, lo = max(rng, key=lambda r: r[2]), min(rng, key=lambda r: r[3])
        frames[tf] = {
            "swing": arrows.get("swing"),
            "internal": arrows.get("internal"),
            "lastCandle": {
                "closedAt": berlin(last[0] + step, day=False),
                "went": "up"
                if last[4] > last[1]
                else "down"
                if last[4] < last[1]
                else "flat",
            },
            "lastRange": {
                "high": hi[2],
                "highAt": when(hi[0]),
                "low": lo[3],
                "lowAt": when(lo[0]),
                "candles": len(rng),
            },
            "atTheLevels": at_levels(rows, [x for x in names if not _is_break(x)]),
        }
    for tf in ("4h", "daily", "weekly"):
        if tf in table:
            frames[tf] = {
                "swing": table[tf].get("swing"),
                "internal": table[tf].get("internal"),
            }
    return {
        "clock": f"Berlin time (UTC+{berlin_offset_hours(at)} on this day). The chart blocks further down are in UTC",
        "entry": berlin(trade["entryTime"]),
        **({"orderSet": berlin(at)} if at != trade["entryTime"] else {}),
        "killzone": ((chart or {}).get("nexusTable") or {}).get("killzone"),
        "sessions": boxes,
        # D114: a level price traded through before the entry says so, and from when: it was liquidity taken, not a level ahead
        "levels": [
            {
                "price": x["price"],
                "names": x["names"],
                **(
                    {
                        "takenBeforeTheEntryAt": berlin(
                            x["takenAt"],
                            day=berlin(x["takenAt"])[:-6] != berlin(at)[:-6],
                        )
                    }
                    if x.get("takenAt")
                    else {}
                ),
            }
            for x in nearest_both_sides(
                names, trade["entry"], 12 * abs(trade["entry"] - trade["stop"])
            )
        ],
        "timeframes": frames,
        "theTradeAfterItsEntry": course(trade, m1, live(names)),
        # the EMA channel and the RSI of each timeframe at the entry, from the market map the chart is drawn from
        "emaAndRsiAtTheEntry": _state(market, at) or "(no market map)",
    }


def _weight(name):
    """The rank of a level in the line of moments and in what Claude is told, lowest first (D80, top down): today's session
    highs and lows, the previous day's, 4H and week's levels and swing points (0); liquidity, equal highs and lows and the
    edges of S/R zones (1); yesterday's sessions (2). The trader's own lines and the break lines are left out: the first are
    the trader's tools, the breaks have their own moments."""
    low = name.lower()
    if low.startswith(("your ", "bos", "choch")):
        return None
    if low.startswith("yesterday"):
        return 2
    if any(n.lower() in low for n, _, _ in SESSIONS) or low.startswith(
        ("previous", "swing")
    ):
        return 0
    return 1


def _said_one(name):
    """One name as the trader says it."""
    name = name.replace(" so far", "")
    name = re.sub(
        r"^Liq \((\w+)\)$",
        lambda m: f"{m.group(1).replace('min', 'm')} liquidity",
        name,
    )
    name = re.sub(
        r"^S/R \((\w+)\) (top|bottom)$",
        lambda m: f"{m.group(1).replace('min', 'm')} S/R zone {m.group(2)}",
        name,
    )
    name = re.sub(
        r"^previous (day's|4H|week's) (high|low) \((\w+)\)$", r"previous \1 \2", name
    )
    name = re.sub(r"^equal (highs|lows) \(\w+\)$", r"equal \1", name)
    return name


def _said(label, most=2):
    """A level with every name it carries, as the line says it: "the Asia high (also the previous day's high and 15m
    liquidity)". The names stand by rank (D80): yesterday's sessions are said only when the level has no other name; the
    trader's own lines and the break lines are not among the names."""
    names = [
        (_weight(n.replace(" so far", "")), k, _said_one(n))
        for k, n in enumerate(label.split(" / "))
    ]
    names = [x for x in names if x[0] is not None]
    if not names:
        return _said_one(label.split(" / ")[0])
    names.sort()
    if names[0][0] < 2:
        names = [x for x in names if x[0] < 2]
    rest = [n for _, _, n in names[1 : 1 + most]]
    return names[0][2] + (f" (also {' and '.join(rest)})" if rest else "")


def _the(said):
    """The article before a level's name: none before "yesterday's"."""
    return "" if said.startswith("yesterday's") else "the "


def _plain(label):
    """A level's first name as the line says it: a running session's "so far" is left out."""
    return _said_one(label.split(" / ")[0])


def _made(rows, price):
    """The first candle whose high or low is this price: when the level was made."""
    for r in rows:
        if _same(r[2], price) or _same(r[3], price):
            return r[0]
    return None


TF_SAY = {"1m": "1m", "5m": "5m", "15m": "15m", "1h": "1H", "4h": "4H", "1d": "Daily"}
SESSION_SAY = {
    "Asia": "Asia",
    "London": "London",
    "NYAM": "New York AM",
    "NYLunch": "New York lunch",
    "NYPM": "New York PM",
}
WAY = {
    1: "up",
    -1: "down",
    0: "mixed",
}  # the EMA channel: stacked and the close beyond both, or neither
BREAKS = {"bos": "break of structure", "choch": "change of character"}


def _known(market, tf, at):
    """The newest EMA and RSI of a timeframe known at a moment (the market map's series)."""
    for x in reversed(((market or {}).get(tf) or {}).get("series") or []):
        if x.get("knownAt") is not None and x["knownAt"] <= at:
            return x
    return None


def _state(market, at):
    out = {}
    for tf in ("4h", "1h", "15m", "5m", "1m"):
        x = _known(market, tf, at)
        if x:
            out[TF_SAY[tf]] = {
                "emaChannel": WAY.get(x.get("state"), "mixed"),
                "rsi": None if x.get("rsi") is None else round(x["rsi"], 1),
            }
    return out


def _bars(m1, step):
    """The minutes as candles of a timeframe, with their volume: [t, o, h, l, c, v]."""
    out = []
    for r in m1 or []:
        t = r[0] - r[0] % step
        v = r[5] if len(r) > 5 and r[5] else 0
        if out and out[-1][0] == t:
            c = out[-1]
            c[2], c[3], c[4], c[5] = max(c[2], r[2]), min(c[3], r[3]), r[4], c[5] + v
        else:
            out.append([t, r[1], r[2], r[3], r[4], v])
    return out


def order_blocks(bars, step, strong=1.3, lookback=20, max_run=4):
    """The trader's order blocks, as engine/order-blocks.js finds them (findOrderBlocks, annotate; D127, checked against it by
    tests/test_lab_eyes_zones.py): a strong candle (its body 1.3 times the average of the 20 before) that closes beyond the
    run of at most 4 opposite candles right before it; the zone is that run, wick to wick, known when the strong candle closes,
    valid until a candle closes through its far edge. bars: [t, o, h, l, c, ...] closed candles. Each: dir (1 demand, -1
    supply), lo, hi, start (the run's first candle), last (its last), known, closedAt (None while it holds)."""
    body = lambda b: abs(b[4] - b[1])  # noqa: E731
    out = []
    for i in range(1, len(bars)):
        b = bars[i]
        prev = bars[max(0, i - lookback) : i]
        avg = sum(body(x) for x in prev) / len(prev) if prev else 0
        if body(b) < strong * avg:
            continue
        d = 1 if b[4] > b[1] else -1 if b[4] < b[1] else 0
        if not d:
            continue
        run, k = [], i - 1
        while k >= 0 and (bars[k][4] - bars[k][1]) * d < 0 and len(run) < max_run:
            run.insert(0, k)
            k -= 1
        if not run:
            continue
        lo, hi = min(bars[x][3] for x in run), max(bars[x][2] for x in run)
        if (b[4] <= hi) if d == 1 else (b[4] >= lo):
            continue
        z = {
            "dir": d,
            "lo": lo,
            "hi": hi,
            "start": bars[run[0]][0],
            "last": bars[run[-1]][0],
            "known": b[0] + step,
            "closedAt": None,
        }
        for x in bars[i + 1 :]:
            if (x[4] < lo) if d == 1 else (x[4] > hi):
                z["closedAt"] = x[0] + step
                break
        out.append(z)
    return out


def zones_at(trade, chart, m1, market=None, price=None, near=0.25):
    """The zones a price sits in or just before (D127): the demand and supply zones (the order blocks of the trade's timeframe
    and the 15m, valid at the entry) and the FVGs open at the entry, a forming one said as forming; within `near` R of the
    price on its far side from the entry. Each: {said, lo, hi}, the trade's timeframe first."""
    at, e, side = order_at(trade), trade["entry"], trade["side"]
    risk = abs(e - trade["stop"])
    p = trade["target"] if price is None else price
    if not risk:
        return []
    away = (
        1 if p > e else -1
    )  # the zone's side of the price: inside it, or a little further from the entry

    def hits(lo, hi):
        return lo <= p <= hi or (
            0 <= ((lo if away == 1 else -hi) - (p if away == 1 else -p)) <= near * risk
        )

    tf = str(trade.get("tf") or "5m").lower()
    before = [r for r in m1 or [] if r[0] < at]
    out = []
    for k in dict.fromkeys((tf, "15m")):
        step = TF_MS.get(k)
        if not step:
            continue
        bars = [b for b in _bars(before, step) if b[0] + step <= at]
        for z in reversed(order_blocks(bars, step)):
            if (
                z["dir"] != -side  # a sell aims at demand below, a buy at supply above
                or z["known"] > at
                or (z["closedAt"] is not None and z["closedAt"] <= at)
                or not hits(z["lo"], z["hi"])
            ):
                continue
            when = berlin(z["start"], day=False) + (
                f" to {berlin(z['last'], day=False)}" if z["last"] != z["start"] else ""
            )
            out.append(
                {
                    "said": f"the {TF_SAY.get(k, k)} {'demand' if z['dir'] == 1 else 'supply'} zone of {when} ({z['lo']:g} to {z['hi']:g})",
                    "lo": z["lo"],
                    "hi": z["hi"],
                }
            )
    gaps = list(
        map_gaps(market, at, e, chart.get("fvgs"), chart.get("fvgsFrom") == "state")
    )
    have = {(g.get("name"), g.get("bottom"), g.get("top")) for g in gaps}
    gaps += [
        g
        for g in (chart.get("fvgs") or []) + (chart.get("formingFvgs") or [])
        if g.get("forming")
        and (g.get("name"), g.get("bottom"), g.get("top")) not in have
    ]
    for g in gaps:
        lo, hi = g.get("bottom"), g.get("top")
        if (
            not isinstance(lo, (int, float))
            or not isinstance(hi, (int, float))
            or not hits(lo, hi)
        ):
            continue
        kind = {1: "bullish ", -1: "bearish "}.get(g.get("dir"), "")
        tfs = (g.get("name") or "FVG").replace("FVG", "").strip(" ()") or "chart"
        say_tf = {v: TF_SAY.get(k, k) for k, v in SNAP_TF.items()}.get(tfs, tfs)
        out.append(
            {
                "said": f"the {'forming ' if g.get('forming') else ''}{kind}{say_tf} FVG ({lo:g} to {hi:g})",
                "lo": lo,
                "hi": hi,
            }
        )
    # what the price sits inside first, then the nearest past it (each list above keeps the trade's timeframe first); three
    # at most (D127: SOL 5 Oct's 1H FVG, the target inside it, was cut for a 15m zone below it)
    return sorted(
        out,
        key=lambda z: (
            not z["lo"] <= p <= z["hi"],
            0 if z["lo"] <= p <= z["hi"] else min(abs(z["lo"] - p), abs(z["hi"] - p)),
        ),
    )[:3]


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
    # D131: by how it starts, "wicked below it ... and closed back above" is a low (it once read "above" and said the high)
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
    """D131: the minute price took a session level, the first minute beyond its price from the session's end to the candle the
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
    """An FVG as the line says it (D82): its direction when known, its timeframe and the candle it started on, so two gaps of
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
    """ "FVG (4H)" said as "4H FVG", "S/R (15min)" as "15m S/R zone", "FVG (D)" as "Daily FVG"."""
    m = re.match(r"^(.*?)\s*\((.+)\)$", name or "")
    tf = m.group(2).replace("min", "m") if m else ""
    tf = {"D": "Daily", "W": "Weekly", "M": "Monthly"}.get(tf, tf)
    said = f"{tf} {m.group(1)}" if m else (name or "zone")
    return f"{said} {word}".strip()


def candles_text(trade, chart, m1, by_tf=None, market=None):
    """The candles around a trade as plain rows for Claude (D77), so a story's times can be read off them: the trade's own
    timeframe from four hours before the entry to an hour after the exit (two days at most), and every minute from forty
    minutes before the entry to twenty after."""
    at = trade["entryTime"]
    tf = str(trade.get("tf") or "5m").lower()
    step = TF_MS.get(tf, 5 * MIN)
    ms = {}
    if abs(trade["entry"] - trade["stop"]):
        course(trade, m1, [], ms)
    end = (ms["exit"][0] if ms.get("exit") else at + 4 * HOUR) + HOUR

    def row(r):
        return f"{berlin(r[0], day=False)} {r[1]:g} {r[2]:g} {r[3]:g} {r[4]:g} {round(r[5]) if len(r) > 5 and r[5] else 0}"

    big = [row(b) for b in _bars(m1, step) if at - 4 * HOUR <= b[0] <= end][-160:]
    fine = [row(r) for r in m1 or [] if at - 40 * MIN <= r[0] <= at + 20 * MIN]
    return (
        f"{TF_SAY.get(tf, tf)} candles:\n"
        + "\n".join(big)
        + "\n1m candles around the entry:\n"
        + "\n".join(fine)
    )


def moments(trade, chart, m1, by_tf=None, market=None):
    """The trade as a line of moments the trader walks through on the chart (D68, made exact in D70). Every moment is read
    from what the chart itself is drawn from, and only from when it was known:
      the market map (market: {tf: {"events", "series"}}, server/market_map.py): structure breaks at the candle that broke,
        swing bias changes, session levels taken, equal highs and lows, the EMA channel and the RSI
      the 1m candles (m1, with volume): what price did at each named level from the moment that level existed, when a
        session made its high and low, volume against the 20 candles before, the trade itself
      the chart at the entry (chart): the names of the levels, the FVGs and the S/R zones
    Each: t (where the replay goes: the close of that candle), clock (Berlin time, of the candle itself), part (context,
    before, entry, during, exit, after), kind (structure, level, ema, rsi, volume, fvg, trade) and text, in plain words with no
    prices. A session still running has no level yet; the trader's own lines, break lines and S/R edges are left out."""
    chart = chart or {}
    m1 = m1 or []
    at = order_at(
        trade
    )  # D130: everything before the trade is read to when the order was set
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

    def add(t, part, kind, text, shown=None):
        shown = t if shown is None else shown
        out.append(
            {
                "t": int(t),
                "clock": berlin(shown, day=berlin(shown)[:-6] != day),
                "part": part,
                "kind": kind,
                "text": text,
                "_at": shown,
                "_n": len(out),
            }
        )

    def events(tfk, concept, kinds):
        return [
            x
            for x in ((market or {}).get(tfk) or {}).get("events") or []
            if x.get("concept") == concept and x.get("kind") in kinds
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

    # the levels around the entry, nearest first (D80): what the price is working, with the stop and the target marked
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
        # D127: the zone the target aims at, as the checklist says it ("the small demand zone of the red candle")
        zones = zones_at(trade, chart, m1, market) if word_ == "target" else []
        own = f"your {word_}" + (
            f", by {' and '.join(z['said'] for z in zones)}" if zones else ""
        )
        said = []
        for lv in near_:
            mark = f" ({own})" if lv is at_edge else ""
            # D133: a level price traded through before the entry says so (the 4H liquidity of BTC 30 Sep was swept two days before)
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
        rsi = [
            f"{TF_SAY[k]} {x['rsi']:.0f}" for k, x in state if x.get("rsi") is not None
        ]
        if rsi:
            add(at, "context", "rsi", "RSI: " + ", ".join(rsi))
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
        # D131: each at the minute price went beyond it (_taken_minute)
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
            )
        # the EMA channel's last turn and the RSI's last extreme, on the trade's timeframe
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
        recent = [
            x for x in ser if x["t"] >= at - 3 * HOUR and x.get("rsi") is not None
        ]
        for edge, word, beyond in (
            (70, "above 70", lambda v: v >= 70),
            (30, "below 30", lambda v: v <= 30),
        ):
            hits = [
                b
                for a, b in zip([None] + recent, recent)
                if beyond(b["rsi"]) and (a is None or not beyond(a["rsi"]))
            ]
            if hits:
                add(
                    hits[-1]["knownAt"],
                    "before",
                    "rsi",
                    f"{say} RSI went {word}",
                    shown=hits[-1]["t"],
                )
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
                )
    # ---- the entry, and what it sits in
    who = "The rules" if trade.get("source") == "rules" else "You"
    if at != pos:  # D130: the order set at another minute than the position's start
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
    for z in chart.get("srChannels") or []:
        if (
            isinstance(z.get("top"), (int, float))
            and isinstance(z.get("bottom"), (int, float))
            and z["bottom"] <= e <= z["top"]
        ):
            add(
                pos,
                "entry",
                "level",
                f"Entry inside the {_zone(z.get('name'), 'zone')}",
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
        # D130: before the order is before; a candle closed while the order waited for the position is the entry's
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
        "rsi": 4,
        "volume": 5,
    }  # rows of one candle: one order

    def place(
        x,
    ):  # the entry and what it sits in first, as written; then by the minute, rows of one minute in one order
        first = (
            x["part"] == "entry" and x["_at"] == pos
        )  # the order's own rows; the fill and the rest by their minute (D89)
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
