"""The clock Claude's reading of a trade runs on: Berlin time, as the trader reads the chart, and the sessions.

  berlin(ms)                   a moment as Berlin clock time
  moment_of(clock, at)         a Berlin clock time back to its moment, near `at`
  order_at(trade)              when the trade's order was set
  sessions(rows1m, upto)       the session boxes before the entry (Asia, London, New York AM, lunch, PM) with their highs and lows
The sessions stay on the New York clock the Nexus indicator anchors them to. Standard library only (no time zone database
on Windows): the offsets are worked out per date."""

import calendar
import functools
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
DAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")  # fmt: skip


def _gm(ms):
    """The UTC calendar fields of a moment (also before 1970, where Windows' own clock refuses)."""
    return (
        datetime.datetime(1970, 1, 1) + datetime.timedelta(milliseconds=ms)
    ).timetuple()


def _utc(year, month, day, hour=0):
    return calendar.timegm((year, month, day, hour, 0, 0)) * 1000


@functools.lru_cache(maxsize=4096)  # pure: asked for every day of the pool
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
    """When the order was set: the moment of what the trader could know, the one the line of moments, the
    facts and the chart at the entry read to. The trader sets it on the chart, or Claude offers it; unset, the position's start."""
    o = trade.get("orderAt")
    if isinstance(o, (int, float)) and not isinstance(o, bool):
        return int(o)
    return int(trade["entryTime"])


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
