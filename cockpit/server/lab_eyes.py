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


def sessions(rows, upto, keep=6):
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
    return out[-keep:]


def _same(a, b):
    return abs(a - b) <= max(abs(a), abs(b)) * 1e-9


def level_names(chart, boxes):
    """Every price level the trader can see at the entry, each with every name it carries, the sessions' names first (they are
    the trader's words): [{price, names}], highest first. A session older than the newest of its name is "the Asia before"."""
    import lab_claude  # the chart's own levels and the trader's drawings (named there)

    done, running, seen = [], [], set()
    for b in reversed(boxes or []):  # the newest of each name
        if b["name"] in seen:
            continue
        seen.add(b["name"])
        to = running if b["running"] else done
        so_far = " so far" if b["running"] else ""
        to.append((b["high"], f"{b['name']} high{so_far}"))
        to.append((b["low"], f"{b['name']} low{so_far}"))
    pairs = (
        done + running
    )  # a finished session's level before the one still being made: "the Asia high", then "London's so far"
    for p, n in lab_claude.named_levels(chart or {}):
        pairs.append((p, LONG.get(n, n)))
    out = []
    for p, n in pairs:
        if not isinstance(p, (int, float)):
            continue
        hit = next((x for x in out if _same(x["price"], p)), None)
        if hit is None:
            out.append({"price": p, "names": [n]})
        elif n not in hit["names"]:
            hit["names"].append(n)
    return sorted(out, key=lambda x: -x["price"])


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
    # a session's level is never crowded out by the break lines and the trader's own lines: the two most recent of those
    # first, then the most recent of all
    session = lambda x: any(n in x["level"] for n, _, _ in SESSIONS)  # noqa: E731
    first = [x for x in out if session(x)][:2]
    rest = [x for x in out if x not in first][: max(0, keep - len(first))]
    picked = sorted(first + rest, key=lambda x: -x["_t"])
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
    for r in rows or []:
        t, h, lo = r[0], r[2], r[3]
        if t + MIN <= at:
            continue
        if exit_ is not None:
            if t < exit_[0] + 60 * MIN:
                after.append(r)
            continue
        if opened is None:
            if market or lo <= e <= h:
                opened = max(t, at)
            else:
                continue
        against, with_ = (lo, h) if side == 1 else (h, lo)
        if worst is None or (against - worst[1]) * side < 0:
            worst = (t, against)
        if best is None or (with_ - best[1]) * side > 0:
            best = (t, with_)
        for lv in names or []:
            if (
                lo <= lv["price"] <= h
                and min(e, s) - risk <= lv["price"] <= max(e, g) + risk
                and not _same(lv["price"], e)
            ):
                label = " / ".join(lv["names"][:2])
                if all(x["level"] != label for x in touched):
                    touched.append({"level": label, "at": berlin(t, day=False)})
                    marks.append((t, label))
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


def surroundings(trade, chart, m1, by_tf):
    """Everything around the trade, as one picture for Claude. m1: 1m candles from about 30 hours before the entry to after the
    exit. by_tf: {"5m": rows, "15m": rows, "1h": rows} closed before the entry. Every clock time is Berlin time."""
    at = trade["entryTime"]
    before = [r for r in m1 or [] if r[0] < at]
    boxes = sessions(before, at)
    names = level_names(chart, boxes)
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
            "atTheLevels": at_levels(rows, names),
        }
    for tf in ("4h", "daily", "weekly"):
        if tf in table:
            frames[tf] = {
                "swing": table[tf].get("swing"),
                "internal": table[tf].get("internal"),
            }
    return {
        "clock": f"Berlin time (UTC+{berlin_offset_hours(at)} on this day); the chart blocks further down are in UTC",
        "entry": berlin(at),
        "killzone": ((chart or {}).get("nexusTable") or {}).get("killzone"),
        "sessions": boxes,
        "levels": [
            {"price": x["price"], "names": x["names"]}
            for x in names
            if abs(x["price"] - trade["entry"])
            <= 12 * abs(trade["entry"] - trade["stop"])
        ][:14],
        "timeframes": frames,
        "theTradeAfterItsEntry": course(trade, m1, names),
    }


def _weight(name):
    """Which levels belong in the line of moments: a session's high or low first (0), then the previous period's, equal
    highs and lows, liquidity and swing points (1). The trader's own lines, break lines and S/R edges are left out: the
    first are the trader's tools, the breaks have their own moments, the edges are too many."""
    low = name.lower()
    if low.startswith(("your ", "bos", "choch", "s/r")):
        return None
    return 0 if any(n.lower() in low for n, _, _ in SESSIONS) else 1


def _plain(label):
    """A level's first name as the line says it: a running session's "so far" is left out."""
    return label.split(" / ")[0].replace(" so far", "")


def _made(rows, price):
    """The first candle whose high or low is this price: when the level was made."""
    for r in rows:
        if _same(r[2], price) or _same(r[3], price):
            return r[0]
    return None


def moments(trade, chart, m1, by_tf):
    """The trade as a line of moments the trader can walk through on the chart, oldest first: where the higher timeframes
    stood, what the price last did at each named level before the entry (and when that level was made), the entry, the worst
    and the best moment, the levels reached on the way, the exit and the hour after it. Each: t (where the replay goes, the
    close of that candle), clock (Berlin time), part (before, entry, during, after) and text, in plain words with no prices."""
    at = trade["entryTime"]
    before = [r for r in m1 or [] if r[0] < at]
    names = level_names(chart, sessions(before, at))
    when = lambda t: berlin(t, day=berlin(t)[:-6] != berlin(at)[:-6])  # noqa: E731
    out = []

    def add(t, part, text, shown=None):
        out.append(
            {
                "t": int(t),
                "clock": when(t if shown is None else shown),
                "part": part,
                "text": text,
            }
        )

    table = [
        x
        for x in ((chart or {}).get("nexusTable") or {}).get("rows") or []
        if x.get("swing") in ("up", "down")
    ]
    high = [
        f"{x['tf']} {x['swing']}"
        for x in table
        if str(x.get("tf")) in ("Daily", "4H", "1H")
    ]
    if high:
        add(at, "context", "Swing structure at the entry: " + ", ".join(high), shown=at)
    tf = str(trade.get("tf") or "5m").lower()
    seen = set()
    for label, rows, most in (
        (tf, (by_tf or {}).get(tf) or before, 3),
        ("1h", (by_tf or {}).get("1h"), 1),
    ):
        rows = rows or []
        step = rows[1][0] - rows[0][0] if len(rows) > 1 else MIN
        rows = [r for r in rows if r[0] + step <= at]
        events = [
            dict(ev, name=_plain(ev["level"]))
            for ev in at_levels(rows, names, keep=40, raw=True)
        ]
        events = [
            ev
            for ev in events
            if _weight(ev["name"]) is not None
            and ev["name"] not in seen
            and ev["_t"] >= at - 12 * HOUR
        ]
        events.sort(key=lambda ev: (_weight(ev["name"]), -ev["_t"]))
        for ev in events[:most]:
            seen.add(ev["name"])
            made = _made(before, ev["price"]) if _weight(ev["name"]) == 0 else None
            if made is not None and made + MIN < ev["_t"]:
                add(made + MIN, "before", f"The {ev['name']} was made", shown=made)
            what = re.sub(r" by [-+0-9.e]+", "", ev["what"]).replace(
                " it", f" the {ev['name']}", 1
            )
            add(
                ev["_t"] + step,
                "before",
                f"Price {what}" + ("" if label == tf else " (1H candle)"),
                shown=ev["_t"],
            )
    # the structure breaks the chart showed at the entry, on the chart's own timeframe
    ctf = str((chart or {}).get("timeframe") or tf)
    cstep = {"1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR}.get(
        ctf.lower(), 5 * MIN
    )
    kinds = {"bos": "break of structure", "choch": "change of character"}
    for br in ((chart or {}).get("breaks") or [])[-3:]:
        try:
            t = (
                calendar.timegm(
                    datetime.datetime.strptime(
                        br["time"], "%Y-%m-%dT%H:%MZ"
                    ).timetuple()
                )
                * 1000
            )
        except (KeyError, TypeError, ValueError):
            continue
        kind = kinds.get(str(br.get("label", "")).lower())
        if kind and at - 8 * HOUR <= t < at:
            add(
                min(t + cstep, at),
                "before",
                f"{ctf} {kind} {br.get('direction') or ''}".strip(),
                shown=t,
            )
    e, s, g, side = trade["entry"], trade["stop"], trade["target"], trade["side"]
    risk = abs(e - s)
    who = "The rules" if trade.get("source") == "rules" else "You"
    add(at, "entry", f"{who} {'bought' if side == 1 else 'sold'}")
    ms = {}
    if risk:
        course(trade, m1, names, ms)
    opened = ms.get("opened")
    if risk and opened is None:
        add(at + MIN, "entry", "Price never came back to the entry")
    if opened is not None:
        r_of = lambda p: (p - e) * side / risk  # noqa: E731
        if opened >= at + MIN:
            add(
                opened + MIN,
                "entry",
                "Price came to the entry: the trade is in",
                shown=opened,
            )
        exit_ = ms.get("exit")
        worst, best = ms.get("worst"), ms.get("best")
        if (
            worst
            and r_of(worst[1]) <= -0.15
            and not (exit_ and exit_[1] == "stop" and worst[0] == exit_[0])
        ):
            add(
                worst[0] + MIN,
                "during",
                f"Furthest against the trade: {max(-1.0, r_of(worst[1])):.1f}R",
                shown=worst[0],
            )
        if best and r_of(best[1]) >= 0.2 and not (exit_ and exit_[1] == "target"):
            add(
                best[0] + MIN,
                "during",
                f"Furthest in its favour: +{r_of(best[1]):.1f}R",
                shown=best[0],
            )
        reached = [
            x for x in ms.get("touched") or [] if _weight(_plain(x[1])) is not None
        ]
        for t, label in reached[:3]:
            add(t + MIN, "during", f"Price reached the {_plain(label)}", shown=t)
        if exit_:
            rr = abs(g - e) / risk
            add(
                exit_[0] + MIN,
                "exit",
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
                        f"In the next hour price ran on another {on:.1f}R",
                        shown=exit_[0] + 60 * MIN,
                    )
                if exit_[1] == "stop" and back >= 1.0:
                    add(
                        after[-1][0] + MIN,
                        "after",
                        "In the next hour price came back through the entry",
                        shown=exit_[0] + 60 * MIN,
                    )
    order = {"context": 0, "before": 1, "entry": 2, "during": 3, "exit": 4, "after": 5}
    out.sort(key=lambda x: (order[x["part"]], x["t"]))
    return out
