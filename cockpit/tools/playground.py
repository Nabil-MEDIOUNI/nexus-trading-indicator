"""Claude's hands and eyes on the day playground (server/day_playground.py). He watches a day on the chart and talks with
Claude outside the platform. Every day is blind: nothing here prints a market or a date (server/blind_days.py).

  python cockpit/tools/playground.py ...
  deal [random|prev|next]       a new day, his open page goes to it. The market stays unnamed
  deal school                   a calm day in the school's disguise, for Claude to read in his Chrome: it may look at this one
  liquidity [--tf 5m]           what price did at liquidity up to the moment (lab/liquidity.js), drawn step by step: the level taken,
                                the V, the CHoCH, the FVG, what weighs for and against, the order
  day [--to TIME] [--on]        the day on the chart by code alone: top down, A and B, each 15m CHoCH, then the first strong story of
                                liquidity, on the 5m or the 15m, played to its end. It stops there, --on goes on
  script [ID] [--to TIME]       his way of entering as code (lab/his-way.js) on a school day: each turn, taken or not. --show
                                trades the day on the chart like a tutorial: top down, A and B, each turn with its why, the trade
  deal again ID                 a day dealt before, at its 01:00
  where                         the chart he copied last, then the day, the moment and the timeframe on his screen, and every
                                drawing on it in numbers
  read [--tf 4h ...]            what the code sees at the moment: structure, breaks, zones, gaps, liquidity, levels, sessions
  open                          he is done with the day: Claude may read its candles, and it is never blind again
  candles TF [N]                the last N candles in numbers (12 when not said), of an open day only
  go [TIME | +N | -N] [--tf TF] [--show N]   his chart moves: to a time, N candles of the timeframe on or back. A new
                                timeframe opens wide (190 candles), on the same one his own zoom stays. Forward is played, not
                                jumped, and with the page open a command ends once the page has shown it
  say WORDS                     one line under the candles, for who watches. go, step and show take --say WORDS
  step [N]                      candle by candle on the 15m, each in numbers, up to N of them (8 when not said). It stops by itself
                                where a reader must decide: price comes into a drawn place or through it, a close past a bounce, a 4H close, 22:00.
                                On a school day it goes on only once that stop has its decision
  decide CLOSE JSON             a school day: the decision at this candle, written before the next one is seen. CLOSE is the
                                candle's close as step said it, JSON one line or a list of them, each with its "kind". The
                                day and the time are added, into playground/decisions.jsonl
  zone TF demand|supply TIME [TIME]          the zone his way that holds a candle, its whole pause (two TIMEs: those
                                candles from the highest to the lowest wick)
  near TF [supply|demand]       the closest demand and the closest supply to price now, found and drawn by the code in place of
                                the zones before
  map [--tf 15m] [--show 190] [--walk SECONDS]   the picture near price (engine/supply-demand.js near): one box a side, the big zone
                                behind it as an outline (the magnet), and always both ways, A up and B down, each with its step
                                back. Every zone comes once the chart is on its own timeframe. --walk opens every one, top down
  watch [--days 5]              the chart plays on to the next step of A or B: a zone reached, the turn with its order, or the
                                place where the idea is wrong. By code alone (lab/either-or.js), noted in playground/reads.jsonl
  yes [N ...], no N WORDS       his word on the zones of Claude's, N as where counts them (yes alone: every one still open)
  zones                         every zone he judged: how many were right the first time, by timeframe
  pos long|short ENTRY STOP TARGET           a position at the moment
  show JSON [--tf TF]           Claude's own reading by purpose, one clean picture, refused when it would be hard to read:
                                {"places": [["supply", "1h", "01:00", HIGH, LOW], ...],
                                 "ways": [["A", "up first", [10, PRICE], [30, PRICE]], ["B", ...]]   (candles ahead, price)
                                 "entry": [HIGH, LOW, "gap, half, line"], "trade": ["long", ENTRY, STOP, TARGET]}
                                A new layer replaces its own. A and B stay until a trade says which way price took
  line PRICE [WORDS], note TIME PRICE WORDS, select TF TIME TIME [LETTER]
  play [DAYS]                   the last position played to its end, minute by minute, his chart follows (no days said: to its stop or target)
  after                         what price did in the two days after the last position ended. Only once the day is read to its end
                                (22:00 or later), and a position set on this day afterwards is no longer blind. A day
                                without a position: the two days after its 22:00
  score                         every position played so far, the ones set blind apart
  undo, clear [--shown]         the last drawing of Claude's gone, all of them gone
  draw FILE [--shown]           many drawings at once, in place of the ones there

A TIME is "14:00" (the day of the moment), "Thu 14:00" (the last one before the moment) or "d-2 14:00" (two days before the
day dealt, d+0 is the day itself), as every line here prints it, always Berlin. In a replay nothing after the moment is read
or said, and a candle after it cannot be drawn on. A day played further before says so: what is set there is not blind.

FILE is {"drawings": [{tool, points: [{t, p}], text, at}]}. Tools: horzray, hline, vline, cross, text, number (1 point), path
(2 or more), rect and ellipse (2 corners), fib, trend, arrow, measure, prange, drange (2), note (the candle it points at, then
its box), brush and highlight (2 to 200), long and short (entry, stop, target), and select, a run of candles: {"tool":
"select", "from": "08:00", "to": "08:55", "tf": "5m", "text": "A"}. Each shows once the replay reaches its `at` (its last
point when not given). --shown takes the chart he copied last, on any page: there a time may also be "YYYY-MM-DD HH:MM".
He can keep one as his own, or clear them all, from the chart's menu.
"""

import argparse
import contextlib
import datetime
import json
import os
import re
import secrets
import sqlite3
import string
import subprocess
import sys
import time
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "server"))

# last, and the script's own place at the front gone: kraken_history.py is here and in the server's folder
sys.path[:] = [p for p in sys.path if os.path.abspath(p or ".") != HERE] + [HERE]
sys.path.append(os.path.join(HERE, "..", "lab"))
import after_exit  # noqa: E402
import blind_days  # noqa: E402
import clean_drawings as clean  # noqa: E402
import clock as desk_clock  # noqa: E402
import data_home  # noqa: E402
import market_candles  # noqa: E402
import day_playground as P  # noqa: E402
import no_window  # noqa: E402
import node_path  # noqa: E402
import position_result  # noqa: E402
import readable_days  # noqa: E402
import shown_charts  # noqa: E402
from http_utils import HttpError  # noqa: E402

MIN = 60000
BERLIN = ZoneInfo("Europe/Berlin")
TF_MIN = {"1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440, "1w": 10080}
# The wall (23 Dec 2026: "this happened again, we can't have that no more we should solve it now"). Claude knows old charts by
# heart. A year of weekly candles named the market and the month on 21 of 21 days. Two days of exact candles, or the far
# distances, named next to none, but both together still named 15 of 42. So while a day is blind Claude gets no candle and no
# price: what the scripts found, on which side, and how far off. `open` ends the day for him to be learned from, and it is
# never blind again. The code always sees everything, and he judges with his own eyes.
KNOWN = 2 * 1440 * MIN
NO_LOOK = "Claude takes no screenshot of a blind chart. He looks, the scripts draw."
LONG_TEXT = ("text", "note")  # words of up to 500 characters, any other tool's 80


WEEKDAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


def _there(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, BERLIN)


def clock(ms, start):
    """A moment by its day from the day dealt, its weekday and its Berlin hour: "d-2 Tue 21:00"."""
    when = _there(ms)
    n = (when.date() - _there(start).date()).days
    return f"d{n:+d} {when.strftime('%a %H:%M')}"


def said_at(ms, start):
    """The same for his eyes: "07:45", with the weekday when it is another day."""
    day, week, hour = clock(ms, start).split()
    return hour if day == "d+0" else f"{week} {hour}"


def _at(day, hour, minute):
    return int(
        datetime.datetime(
            day.year, day.month, day.day, hour, minute, tzinfo=BERLIN
        ).timestamp()
        * 1000
    )


def moment(v, start, now=None):
    """A time as he or Claude writes it. now: the replay's moment, None on a chart of a real date."""
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return int(v)
    text = v.strip() if isinstance(v, str) else ""
    m = re.fullmatch(
        r"(?:d([+-]\d{1,4})\s+)?(?:([A-Za-z]{3})[a-z]*\s+)?(\d{1,2}):(\d{2})", text
    )
    if m and int(m[3]) < 24 and int(m[4]) < 60:
        hour, minute = int(m[3]), int(m[4])
        wd = m[2].lower() if m[2] else None
        if wd is None or wd in WEEKDAYS:
            if m[1]:
                day = _there(start).date() + datetime.timedelta(days=int(m[1]))
                if wd and day.weekday() != WEEKDAYS.index(wd):
                    raise SystemExit(f"{v}: that day is a {day.strftime('%A')}.")
                return _at(day, hour, minute)
            day = _there(start if now is None else now).date()
            if not wd:
                return _at(day, hour, minute)
            day -= datetime.timedelta(days=(day.weekday() - WEEKDAYS.index(wd)) % 7)
            t = _at(day, hour, minute)
            if now is not None and t > now:
                t = _at(day - datetime.timedelta(days=7), hour, minute)
            return t
    if now is None:
        try:
            when = datetime.datetime.strptime(text, "%Y-%m-%d %H:%M")
            return int(when.replace(tzinfo=BERLIN).timestamp() * 1000)
        except ValueError:
            pass
    raise SystemExit(
        f'A time is "14:00", "Thu 14:00" or "d-2 14:00" Berlin, not {v!r}.'
    )


def day_minutes(day_id):
    """minutes(a, b): a blind day's 1 minute candles from a to b, b left out, in its shown times and prices, and the stretches
    no candle is known for (holes)."""

    def minutes(a, b):
        out, step = market_candles.Minutes(), 4000 * MIN
        while a < b:
            z = min(b, a + step)
            got = blind_days.candles(day_id, "1m", a, z - 1)
            out += got["candles"]
            out.holes += got.get("holes") or []
            a = z
        return out

    return minutes


def coin_minutes(coin):
    return lambda a, b: minutes_of(coin, a, b)


def minutes_of(coin, a, b):
    """The stored minutes of a coin from a to b, b left out: (t, open, high, low, close)."""
    path = data_home.history_db()
    if not os.path.exists(path):
        return []
    db = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=30)
    try:
        return db.execute(
            "SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t",
            (coin, a, b),
        ).fetchall()
    finally:
        db.close()


def known(d, now, minutes):
    """A drawing as it is known at the replay's moment, or None when all of it lies after. The same rule as the page's
    (web/draw-tools.js known): a run is read again from the minutes up to the moment, a later point stands at the moment, at
    the last close, or at his own price when he drew it from there."""
    pts = d.get("points") or []
    if all(p["t"] <= now for p in pts):
        return d
    t, first = d.get("tool"), min(p["t"] for p in pts)
    if t == "select":
        rows = minutes(pts[0]["t"], now)
        if not rows:
            return None
        tf = d.get("tf") if d.get("tf") in TF_MIN else "5m"
        step = TF_MIN[tf] * MIN
        opens = {pts[0]["t"] + ((r[0] - pts[0]["t"]) // step) * step for r in rows}
        return {
            **d,
            "points": [
                {"t": pts[0]["t"], "p": max(r[2] for r in rows)},
                {"t": now, "p": min(r[3] for r in rows)},
            ],
            "run": {
                "n": len(opens),
                "last": max(opens),
                "o": rows[0][1],
                "c": rows[-1][4],
            },
        }
    his = isinstance(d.get("seen"), (int, float)) and d["seen"] <= now
    if not his and (pts[0]["t"] if t == "note" else first) > now:
        return None
    if not his and t in ("path", "brush", "highlight"):
        return {**d, "points": [p for p in pts if p["t"] <= now]}
    own = his or t in ("long", "short", "note")
    rows = [] if own else minutes(now - 1440 * MIN, now)
    if not own and not rows:
        return {**d, "points": [p for p in pts if p["t"] <= now]}
    return {
        **d,
        "points": [
            p if p["t"] <= now else {"t": now, "p": p["p"] if own else rows[-1][4]}
            for p in pts
        ],
    }


def say_later(n, pad="  "):
    if n:
        print(
            f"{pad}{n} {'drawing lies' if n == 1 else 'drawings lie'} after this moment."
        )


def here():
    """The day on his screen."""
    w = P.where()
    if not w:
        raise SystemExit("No day is open in the playground. Deal one: deal.")
    return w


def berlin(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, BERLIN).strftime(
        "%a %d %b %Y %H:%M"
    )


def whole(p):
    """A price without the tail a drag leaves behind."""
    return f"{p:.8g}" if isinstance(p, float) and p != round(p, 6) else str(p)


def _opened():
    return os.path.join(P._dir(), "opened.txt")


def is_open(day_id):
    """Whether he is done with the day and Claude may look at it."""
    try:
        with open(_opened(), encoding="ascii") as f:
            return day_id in f.read().split()
    except OSError:
        return False


def may_look(day_id):
    """Whether Claude may see the chart: the day is open, or wears the school's disguise."""
    return is_open(day_id) or "stretch" in (blind_days.rows().get(day_id) or {})


def cmd_open(_a):
    w = here()
    if not is_open(w["id"]):
        os.makedirs(P._dir(), exist_ok=True)
        with open(_opened(), "a", encoding="ascii") as f:
            f.write(w["id"] + "\n")
    print(
        "Open: Claude may read its candles now. Nothing set on it from here on is blind."
    )


def walled(w):
    """(a time in words, a price in words) of the day on his screen: exact once it is open, before that the side and the
    distance only."""
    now = w["moment"]
    if may_look(w["id"]):
        return (lambda ms: clock(ms, w["start"])), (lambda p: f"{p:.2f}")
    rows = bars_at(w, "5m", 1)
    p0 = rows[-1][4] if rows else None

    def at(ms):
        return clock(ms, w["start"]) if ms > now - KNOWN else "an earlier candle"

    def px(p):
        if not p0:
            return "a price"
        off = abs(p / p0 - 1) * 100
        far = f"{off:.0f}%" if off >= 10 else f"{off:.1f}%"
        return f"{far} {'over' if p > p0 else 'under'} price"

    return at, px


def say_drawing(d, start, w=None):
    """One drawing in words. start: the shown 00:00 of a blind day, or None for whole Berlin dates. w: the day on his
    screen, for Claude behind the wall."""
    at = (lambda ms: clock(ms, start)) if start is not None else berlin
    price = whole
    if w:
        at, price = walled(w)
        if d.get("zone") and not may_look(w["id"]):
            return f"rect {(d.get('style') or {}).get('text')!r}"  # its edges are for his eyes
    pts = d.get("points") or []
    t = d.get("tool")
    text = (d.get("style") or {}).get("text") or d.get("text") or ""
    name = f"{t}{' ' + repr(text) if text else ''}"
    if t in ("long", "short") and len(pts) >= 3:
        e, s, g = pts[0]["p"], pts[1]["p"], pts[2]["p"]
        risk = abs(e - s)
        r = abs(g - e) / risk if risk else 0
        return f"{t} at {at(pts[0]['t'])}: entry {price(e)}, stop {price(s)}, target {price(g)} ({r:.2f}R)"
    if t == "select" and len(pts) >= 2:
        # what the page read when he marked it (run), or as it stood in his replay when he showed it (from, to, n)
        r = d.get("run") or {}
        n, first, end = r.get("n"), r.get("from", pts[0]["t"]), r.get("to", pts[1]["t"])
        last, o, c = (
            r.get("last"),
            r.get("open", r.get("o")),
            r.get("close", r.get("c")),
        )
        high, low = r.get("high", pts[0]["p"]), r.get("low", pts[1]["p"])
        out = f"selected candles {text or '?'} on {r.get('tf') or d.get('tf') or '?'}: "
        out += f"{n} candle{'' if n == 1 else 's'}, " if n else ""
        out += f"first {at(first)}, " + (f"last {at(last)}, " if last else "")
        out += f"ends {at(end)}, highest wick {price(high)}, lowest wick {price(low)}"
        return (
            out
            + (f", open {price(o)}" if o is not None else "")
            + (f", close {price(c)}" if c is not None else "")
        )
    if t in ("brush", "highlight") and pts:
        ts, ps = [p["t"] for p in pts], [p["p"] for p in pts]
        return f"{name} stroke from {at(min(ts))} to {at(max(ts))}, between {price(min(ps))} and {price(max(ps))}"
    if t == "note" and pts:
        return f"{name} pointing at {at(pts[0]['t'])} at {price(pts[0]['p'])}"
    if t == "hline" and pts:
        return f"{name} at {price(pts[0]['p'])}"
    if t == "vline" and pts:
        return f"{name} at {at(pts[0]['t'])}"
    where = ", ".join(f"{at(p['t'])} at {price(p['p'])}" for p in pts)
    return f"{name}: {where}"


def say_shown():
    """The chart he copied last, wherever it was: the picture's path and what is on it."""
    f = shown_charts.last()
    if not f:
        print("He has copied no picture yet.")
        return
    play = f.get("play") or {}
    if play and not play.get("id"):
        print("The chart he copied last is of a day from before the days were blind.")
        return
    day = play.get("start")
    w = {**play, "moment": f.get("moment") or day} if play else None
    at = (lambda ms: clock(ms, day)) if play else berlin
    what = " ".join(x for x in (f.get("coin"), f.get("tf")) if x)
    when = f", at {at(f['moment'])} Berlin" if f.get("moment") else ", live"
    print(f"The chart he copied last, {berlin(f['at'])} Berlin: {what}{when}")
    if play and not may_look(play["id"]):
        print(f"  Its picture is not for Claude. {NO_LOOK}")
    else:
        print(f"  Picture: {f['png']}")
    if play:
        print(f"  Day: {play['id']}")
    ds = [d for d in f.get("drawings") or [] if isinstance(d, dict)]
    print(f"  Drawings on it: {len(ds)}")
    for d in ds:
        who = "Claude's " if d.get("by") == "claude" else ""
        mark = ", the one he picked" if d.get("id") == f.get("selected") else ""
        off = "" if d.get("shown", True) else ", not shown now"
        print(f"    #{d.get('n')} {who}{say_drawing(d, day, w)}{mark}{off}")
    say_later(f.get("later") or 0)


def cmd_where(_a):
    w = P.where()
    if not w:
        print("He has no day open in the playground yet.")
        say_shown()
        return
    start, now = w["start"], w["moment"]
    print(f"Day {w['id']}, {w.get('tf') or '?'}, at {clock(now, start)} Berlin")
    say_far(w)
    got, minutes = P.drawings(w["id"]), day_minutes(w["id"])
    mine = [x for x in (known(d, now, minutes) for d in got["mine"]) if x]
    skill = [d for d in got["skill"] if d.get("at", 0) <= now]
    skill = [x for x in (known(d, now, minutes) for d in skill) if x]
    print(f"His drawings: {len(mine)}")
    for i, d in enumerate(mine):
        print(f"  #{i + 1} " + say_drawing(d, start, w))
    say_later(len(got["mine"]) - len(mine))
    print(f"The skill's drawings: {len(skill)}")
    for i, d in enumerate(skill):
        print(
            f"  #{len(mine) + i + 1} "
            + say_drawing(d, start, w)
            + f", shown from {walled(w)[0](d.get('at', 0))}"
            + (
                f", HE CHANGED IT, Claude drew {points_of(d, w)}"
                if d.get("was")
                else ""
            )
        )
    say_later(len(got["skill"]) - len(skill))
    say_shown()


def points_of(d, w):
    at, px = walled(w)
    return " to ".join(f"{px(q['p'])} at {at(q['t'])}" for q in d["was"])


# how much of the chart he wants to see, on every timeframe: two days of 15m, a month of 4H, the newest candle at about 70
# percent of the width (the trader, 23 Dec 2026: "i like seeing things the bigger picture, i like to know what's on the left").
# The page shows fewer when they would stand closer than 7 px (nexus-chart.js lastView, the trader, 26 Dec 2026: "breath more sideways")
WIDE = 190


def wide(w, tf):
    """The candles a view holds when nobody says. A school day's daily stays short: a long one names the market to a model."""
    school = may_look(w["id"]) and not is_open(w["id"])
    return {"1w": 20, "1d": 40}.get(tf, WIDE) if school else WIDE


def say_far(w):
    if is_open(w["id"]):
        print("NOT BLIND: Claude opened this day to learn from it.")
    if w.get("far", 0) > w["moment"]:
        print(
            f"NOT BLIND: this day was already seen up to {clock(w['far'], w['start'])}."
        )


def opened(t, step):
    """The open of the candle a time lies in. A week opens on Monday."""
    first = 4 * 1440 * MIN if step == 10080 * MIN else 0
    return (t - first) // step * step + first


def run_of(minutes, d, start, now=None):
    """A run of candles Claude names by its first and its last candle: its points and what it holds, from the stored
    minutes. now: the replay's moment, no candle after it can be named, the open one counts up to it."""
    tf = d.get("tf") or "5m"
    if tf not in TF_MIN:
        raise SystemExit(f"A selection's tf: one of {', '.join(TF_MIN)}.")
    step = TF_MIN[tf] * MIN
    if d.get("from") is None or d.get("to") is None:
        raise SystemExit(
            "A selection needs from and to: the open of its first and of its last candle."
        )
    a, b = (opened(moment(d[k], start, now), step) for k in ("from", "to"))
    if b < a:
        raise SystemExit("A selection ends at or after its first candle.")
    if now is not None and b >= now:
        raise SystemExit("That candle has not opened yet at the replay's moment.")
    end = b + step if now is None else min(b + step, now)
    rows = minutes(a, end)
    if not rows:
        raise SystemExit("No stored minutes there, so no candles to select.")
    opens = {a + ((r[0] - a) // step) * step for r in rows}
    points = [
        {"t": a, "p": max(r[2] for r in rows)},
        {"t": end, "p": min(r[3] for r in rows)},
    ]
    return (
        tf,
        points,
        {"n": len(opens), "last": max(opens), "o": rows[0][1], "c": rows[-1][4]},
    )


def shown_chart(a):
    """The chart he copied last, when Claude is to draw there: asked for, or newer than what he did on the playground. None
    for a day of the playground."""
    f, w = shown_charts.last(), P.where()
    if f.get("play") or not f.get("chart"):
        if a.shown and not f.get("play"):
            raise SystemExit("He has copied no picture yet.")
        return None
    return f if a.shown or f["at"] >= (w or {}).get("at", 0) else None


def made(tool, points, at, text=None, id_=None, **more):
    style = {"text": str(text)[: 500 if tool in LONG_TEXT else 80]} if text else {}
    return {
        "id": id_ or f"skill-{secrets.token_hex(4)}",
        "tool": tool,
        "points": points,
        "style": style,
        "template": None,
        "at": at,
        "locked": True,
        **more,
    }


def cmd_draw(a):
    chart, now = shown_chart(a), None
    if chart:
        minutes = coin_minutes(chart.get("coin") or "")
        when = _there(chart.get("moment") or chart["at"])
        start = readable_days.midnight(when.strftime("%Y-%m-%d"))
    else:
        w = here()
        minutes, start, now = day_minutes(w["id"]), w["start"], w["moment"]
    try:
        with open(a.file, encoding="utf-8") as f:
            raw = json.load(f)
    except OSError:
        raise SystemExit(f"No file {a.file}.") from None
    except ValueError:
        raise SystemExit(
            'That file is no JSON. It needs {"drawings": [...]}, see -h.'
        ) from None
    items = raw.get("drawings") if isinstance(raw, dict) else raw
    out = []
    for i, d in enumerate(items or []):
        more = {}
        if d.get("tool") == "select" and not d.get("points"):
            more["tf"], pts, more["run"] = run_of(minutes, d, start, now)
        else:
            pts = [
                {"t": moment(p["t"], start, now), "p": float(p["p"])}
                for p in d.get("points", [])
            ]
        at = (
            moment(d["at"], start, now)
            if d.get("at") is not None
            else max((p["t"] for p in pts), default=0)
        )
        text = d.get("text") or (d.get("style") or {}).get("text")
        x = made(
            d.get("tool"),
            pts,
            at,
            text,
            f"skill-{chart['at']}-{i + 1}" if chart else f"skill-{i + 1}",
            **more,
        )
        x["style"] = {**(d.get("style") or {}), **x["style"]}
        out.append(x)
    if chart:
        shown_charts.draw_for(chart["chart"], out)
        print(
            f"{len(out)} drawings for the chart he copied last ({chart.get('page') or 'a chart'}). They come onto it within seconds, or when he opens it."
        )
        return
    keep(w, out)
    print(f"{len(out)} drawings. Each shows once the replay reaches it.")


def cmd_clear(a):
    f = shown_chart(a)
    if f:
        shown_charts.draw_for(f["chart"], [])
        print(
            f"The skill's drawings of the chart he copied last ({f.get('page') or f['chart']}) are taken away."
        )
        return
    w = here()
    had = on_day(w)
    his = [d for d in had if d.get("was")]
    keep(w, his)
    if any(d["tool"] in ("long", "short") and not d.get("was") for d in had):
        print("The position went too: play and after no longer know it. undo takes back only the last drawing.")  # fmt: skip
    print(
        "The skill's drawings of this day are taken away."
        + (f" {len(his)} that he corrected stay." if his else "")
    )


# ---- moving, reading and drawing by a command


_PICTURE = {}  # the drawings of a day while one picture of it is made (one_picture)


def on_day(w):
    """Claude's drawings on the day, as the next command would find them."""
    if w["id"] in _PICTURE:
        return _PICTURE[w["id"]]
    return P.drawings(w["id"])["skill"]


def keep(w, items):
    if w["id"] in _PICTURE:
        _PICTURE[w["id"]] = list(items)
    else:
        P.save_skill(w["id"], items)


@contextlib.contextmanager
def one_picture(w):
    """All that is drawn in here comes onto the chart at once, whole. Saved one by one, the page met the day with its zones wiped
    and not yet drawn again, and the chart flashed (24 Dec 2026)."""
    if w["id"] in _PICTURE:  # part of a bigger one
        yield
        return
    was = _PICTURE[w["id"]] = on_day(w)
    try:
        yield
        if _PICTURE[w["id"]] != was:
            P.save_skill(w["id"], _PICTURE[w["id"]])
    finally:
        del _PICTURE[w["id"]]


def tell(w, text, read=True):
    """The line under the candles, and the time to read it when somebody watches: about 3 words a second."""
    P.say(w["id"], text)
    if read:
        shown(w)
        if P.watched():
            time.sleep(min(6, 0.8 + len(str(text).split()) * 0.3))


def shown(w):
    """The commands wait until the page has played, moved and drawn what they did. No page open: nothing to wait for."""
    if not P.await_page(w["id"]):
        print("The page did not show this within 30 seconds.")


def taken_way(w, side):
    """The way price took is known: it stays, the other one goes. Until then A and B both stand (the trader, 24 Dec 2026: "you can keep
    them until confirmation no?"). side: 1 up, -1 down."""
    up = lambda d: d["points"][-1]["p"] > d["points"][0]["p"]  # noqa: E731
    keep(w, [d for d in on_day(w) if not d.get("way") or d.get("was") or up(d) == (side == 1)])  # fmt: skip


def add(w, d):
    keep(w, on_day(w) + [d])
    if d.get("zone") and not may_look(w["id"]):
        print(f"Drawn: {d['style']['text']}")  # its edges are for his eyes
    else:
        print("Drawn: " + say_drawing(d, w["start"], w))


def cmd_show(a):
    """Claude's reading on his chart by purpose, one clean picture (tools/clean_drawings.py): places, then ways, then the
    entry, then the trade. Nothing changes when the picture would be hard to read."""
    w = here()
    if not may_look(w["id"]):
        raise SystemExit("Claude draws by sight only on a school day. Here: map, near.")
    try:
        ask = json.loads(a.what)
    except ValueError:
        raise SystemExit("No JSON. See -h, show.") from None
    if not isinstance(ask, dict) or not ask or set(ask) - set(clean.LAYERS):
        raise SystemExit(f"The layers: {', '.join(clean.LAYERS)}.")
    now, tf = w["moment"], w.get("tf") or "15m"
    if "ways" in ask or "entry" in ask:
        tf = a.tf or tf
    if tf not in TF_MIN:
        raise SystemExit(f"A timeframe: one of {', '.join(TF_MIN)}.")
    step, fresh = TF_MIN[tf] * MIN, []

    def put(tool, points, layer, of, text=None, **more):
        d = made(tool, points, now, text, layer=layer, tf=of, seen=now, **more)
        d["vis"] = clean.higher(of)
        fresh.append(d)
        return d

    try:
        for side, of, first, hi, lo in ask.get("places") or []:
            t = moment(first, w["start"], now)
            pts = [
                {"t": t, "p": float(hi)},
                {"t": now + 150 * TF_MIN[of] * MIN, "p": float(lo)},
            ]
            zone = {"tf": of, "side": side}
            d = put(
                "rect",
                pts,
                "places",
                of,
                f"{NAMES.get(of, of.upper())} {side}",
                zone=zone,
            )
            d["style"]["fill"] = ZONE_FILL[side]
        ways = ask.get("ways") or []
        if len(ways) > 2:
            raise SystemExit("Two ways at the most: A and B.")
        for name, words, *legs in ways:
            if any(not 0 < n <= clean.ROOM for n, _ in legs) or not legs:
                raise SystemExit(f"A way goes 1 to {clean.ROOM} candles ahead.")
            pts = [{"t": now, "p": price_now(w)}]
            pts += [{"t": now + int(n) * step, "p": float(p)} for n, p in legs]
            d = put("path", pts, "ways", tf, f"{name}. {words}", way=name)
            d["style"].update(color=WAY, width=2, dash=0)
            # its room ahead is counted in candles of this timeframe: on a lower one it runs out of the view
            d["vis"] = {x: False for x in clean.TFS if x != tf}
        if ask.get("entry"):
            hi, lo, words = ask["entry"]
            pts = [
                {"t": now, "p": float(hi)},
                {"t": now + clean.ROOM * step, "p": float(lo)},
            ]
            d = put("rect", pts, "entry", tf, words)
            d["style"]["fill"] = "rgba(41, 98, 255, 0.25)"
        if ask.get("trade"):
            side, entry, stop, target = ask["trade"]
            put_pos(w, side, float(entry), float(stop), float(target), fresh)
    except (KeyError, TypeError, ValueError):
        raise SystemExit("That does not read as the lines of -h, show.") from None
    gone = set().union(*(clean.leave(x) for x in ask))
    old = on_day(w)
    # what is of no layer was drawn by an older command: it goes too, one he corrected himself stays
    kept = [
        d for d in old if d.get("was") or (d.get("layer") and d["layer"] not in gone)
    ]
    views, bars = {}, {}
    for of in clean.TFS[1:]:
        ms = TF_MIN[of] * MIN
        rows = blind_days.candles(w["id"], of, now - wide(w, of) * ms, now, until=now)[
            "candles"
        ]
        if rows:
            views[of] = (min(c[3] for c in rows), max(c[2] for c in rows))
            bars[of] = (rows, ms)
    # ways of before are a picture of that moment, price has moved on: they are held against nothing new
    kept_ways = [d for d in kept if d.get("layer") == "ways"]
    kept = [d for d in kept if d not in kept_ways]
    bad = clean.faults(kept + fresh, views, bars)
    ways_ = [d for d in fresh if d["layer"] == "ways"]
    if bad and ways_ and len(fresh) > len(ways_):
        # the places stay when only a way does not fit: without them step has nowhere to stop (rounds 4 and 5)
        rest = [d for d in fresh if d["layer"] != "ways"]
        if not clean.faults(kept + rest, views, bars):
            print("The ways are not drawn, the rest is:\n  " + "\n  ".join(dict.fromkeys(bad)))  # fmt: skip
            fresh, bad = rest, []
    if bad:
        raise SystemExit(
            "Not drawn, the chart would be hard to read:\n  "
            + "\n  ".join(dict.fromkeys(bad))
        )
    # each place comes once his chart is on its own timeframe, from the top down
    order = [
        x for x in clean.TFS if x in {d["tf"] for d in fresh if d["layer"] == "places"}
    ]
    if P.watched() and order:
        with one_picture(w):
            keep(w, kept + kept_ways)
        for of in order:
            on_tf(w, of)
            mine = [d for d in fresh if d["layer"] == "places" and d["tf"] == of]
            with one_picture(w):
                keep(w, on_day(w) + mine)
            tell(w, words_of({"places": [[d["zone"]["side"], of] for d in mine]}))
        on_tf(w, tf)
    with one_picture(w):
        keep(w, kept + kept_ways + fresh)
        if ask.get("trade"):
            taken_way(w, 1 if ask["trade"][0] == "long" else -1)
    P.say(w["id"], a.say or words_of(ask))
    for d in fresh:
        print("Drawn: " + say_drawing(d, w["start"], w))
    # ways are seen on their own timeframe only: four readers drew them and looked at another one
    if a.tf and a.tf != w.get("tf"):
        cmd_go(argparse.Namespace(time=None, tf=a.tf, show=None, say=None))


def words_of(ask):
    """What a new picture says when Claude gave no words of its own."""
    if ask.get("trade"):
        side, entry, stop, target = ask["trade"]
        r = abs(float(target) - float(entry)) / abs(float(entry) - float(stop))
        return f"{side.capitalize()}: the stop behind the place, the target before the next one, {r:.1f}R."
    if ask.get("entry"):
        return "Here price is awaited. No order before it comes back."
    if ask.get("ways"):
        names = " or ".join(x[0] for x in ask["ways"])
        return f"{names}? Price decides, we wait for the confirmation."
    return "The places that still stand, supply over price and demand under it."


def price_now(w):
    rows = blind_days.candles(w["id"], "1m", w["moment"] - 1440 * MIN, w["moment"] - 1)[
        "candles"
    ]
    if not rows:
        raise SystemExit("No candles at this moment.")
    return rows[-1][4]


def cmd_deal(a):
    if a.go == "again":
        got = P.dealt(a.id or "")
    elif a.go in ("random", "school"):
        got = P.day("random", school=a.go == "school")
    else:
        got = P.day(a.go, here()["id"])
    start = blind_days.start(blind_days.one(got["id"]))
    w = P.send_to(got["id"], start + 60 * MIN, "5m")
    if a.go == "again" and in_school(
        w
    ):  # a new reading: nothing of the one before is owed or over
        _write_down([{"day": w["id"], "at": "01:00", "kind": "again", "moment": w["moment"]}])  # fmt: skip
    print(f"Day {got['id']}, a {got['weekday']}, at {clock(w['moment'], start)}.")
    print(
        f"His page: http://localhost:1111{got['href']} (on another desk its own port)"
    )


def cmd_go(a):
    w = here()
    tf = a.tf or w.get("tf") or "5m"
    if tf not in TF_MIN:
        raise SystemExit(f"A timeframe: one of {', '.join(TF_MIN)}.")
    step, now = TF_MIN[tf] * MIN, w["moment"]
    if a.time and re.fullmatch(r"[+-]\d{1,5}", a.time):
        to = now + int(a.time) * step
        if step <= 1440 * MIN:
            to = to // step * step  # a step ends on a candle's close, as on the chart
        if int(a.time) < 0 and now % step:
            to += step
    elif a.time:
        to = moment(a.time, w["start"], None)
        if not re.match(r"d[+-]", a.time.strip()):
            to = moment(a.time, w["start"], now)
    else:
        to = now
    if a.show is not None and not 1 <= a.show <= 1000:
        raise SystemExit("--show: how many candles, 1 to 1000.")
    if may_look(w["id"]) and not is_open(w["id"]):
        # a year of weeks, or of days, names a market to a model, stretched or not: read says them in words
        if tf == "1w":
            raise SystemExit("The weekly of a school day is read in words: read --tf 1w.")  # fmt: skip
        if tf == "1d":
            a.show = min(a.show or 40, 40)
        eight, shut, far = (moment(f"d+0 {x}", w["start"], None) if x else w.get("far", now) for x in ("08:00", "22:00", None))  # fmt: skip
        if to > max(far, eight):
            first_decide(w)
            if far < shut and not day_over(w):
                raise SystemExit("Between 08:00 and 22:00 a school day goes on candle by candle: step.")  # fmt: skip
    # a new timeframe opens wide. On the same one his own zoom stays, step after step
    # a jump back or far on opens wide too: the newest candle stood in the middle of the old stretch (23 Dec 2026)
    jump = a.time and a.time[0] not in "+-" and not 0 <= to - now <= 40 * step
    if a.show is None and (tf != w.get("tf") or jump):
        a.show = wide(w, tf)
    if not blind_days.candles(w["id"], "1m", to - 1440 * MIN, to - 1)["candles"]:
        raise SystemExit("No candles there. A day has 52 weeks before it, 26 after.")
    if to < w["start"] - 7 * 1440 * MIN:
        raise SystemExit("Claude goes no further back than a week before the day.")
    if a.say:
        P.say(w["id"], a.say)
    w = P.send_to(w["id"], to, tf, a.show * step if a.show else None)
    print(f"{tf}, at {clock(to, w['start'])}.")
    if not may_look(w["id"]):
        print(NO_LOOK)
    say_far(w)


def bars_at(w, tf, n):
    """The last n candles of a timeframe at the moment, the open one as it stands."""
    step, now = TF_MIN[tf] * MIN, w["moment"]
    # five minutes with no trade have no candle: a quiet hour is looked past, up to a day (23 Dec 2026: "no candles")
    back = (n + 1) * step + 1440 * MIN
    got = blind_days.candles(w["id"], tf, now - back, now, until=now)
    return got["candles"][-n:]


def cmd_read(a):
    w = here()
    tfs = a.tf or ["1w", "1d", "4h", "1h", "15m"]
    for tf in tfs:
        if tf not in TF_MIN or tf == "1m":
            raise SystemExit("read --tf: 5m, 15m, 1h, 4h, 1d or 1w.")
    # the levels of a timeframe need the ones above it, so every one is read and the asked ones are printed
    every = ("1w", "1d", "4h", "1h", "15m", "5m")
    ask = {
        "moment": w["moment"],
        "start": w["start"],
        "bars": {tf: bars_at(w, tf, 1000) for tf in every},
        "show": tfs,
        "quiet": not may_look(w["id"]) or (not is_open(w["id"]) and "1w" in tfs),
    }
    print(ask_node(ask).rstrip())


def averages(rows):
    """The average candle at each candle's close, as the script and the chart take it (lab/card.js atrs, Wilder's ATR of 14). Readers
    took a plain mean of the last 14 and got 0.53 where the script had less, so one turn was two candles for one of them only (24 Dec 2026)."""
    out, last = [], None
    for c in rows:
        true = c[2] - c[3] if last is None else max(c[2], last) - min(c[3], last)
        out.append(true if not out else (out[-1] * 13 + true) / 14)
        last = c[4]
    return out


def cmd_candles(a):
    w = here()
    if a.tf not in TF_MIN or not 1 <= a.n <= 200:
        raise SystemExit(f"candles TF N: {', '.join(TF_MIN)}, and 1 to 200 of them.")
    if not may_look(w["id"]):
        raise SystemExit(
            "The day is blind, so Claude gets no candles. Once he is done with it: open."
        )
    ms, before = (
        TF_MIN[a.tf] * MIN,
        250,
    )  # so many candles on, the first one's size no longer shows
    rows = bars_at(w, a.tf, a.n + before)
    if not rows:
        raise SystemExit("No candles at this moment.")
    size = averages(rows)[-a.n :]
    rows = rows[-a.n :]
    print("open time, open, high, low, close, the average candle at its close")
    # two decimals are a hundredth of a percent. Every figure would let a market's own price step be read off
    px = lambda p: f"{p:.2f}" if p >= 10 else f"{p:.4g}"  # noqa: E731
    for c, x in zip(rows, size):
        last = f"{x:.3f}" if c[0] + ms <= w["moment"] else "open"
        print(f"{clock(c[0], w['start'])}  {' '.join(map(px, c[1:5]))}  {last}")
    for c, b, word, way in ties([c for c in rows if c[0] + ms <= w["moment"]], px):
        print(
            f"Printed the same: the close of {clock(c[0], w['start'])} is {way} the {word} of {clock(b[0], w['start'])}, {px(c[4])}."
        )
    # a market without a trade repeats its last candle here, and a reader took it for a new one (23 Dec 2026)
    late = w["moment"] - rows[-1][0] - TF_MIN[a.tf] * MIN
    if late >= TF_MIN[a.tf] * MIN:
        print(
            f"No candles since {clock(rows[-1][0] + TF_MIN[a.tf] * MIN, w['start'])}: nothing traded, or the exchange was silent."
        )


def ties(rows, px):
    """The closes that print the same as a high or low before them that no close went past yet: [(close's row, row, "high" or "low",
    over, under or equal)]. Two decimals hide which side it is, and a zone or a turn can rest on it (round 27, 24 Dec 2026)."""
    out = []
    for i, c in enumerate(rows):
        most, least = float("-inf"), float("inf")  # the closes between the two
        for b in reversed(rows[max(0, i - 48) : i]):
            for word, p, first in (("high", b[2], most <= b[2]), ("low", b[3], least >= b[3])):  # fmt: skip
                if first and px(p) == px(c[4]):
                    way = "over" if c[4] > p else "under" if c[4] < p else "equal to"
                    out.append((c, b, word, way))
            most, least = max(most, b[4]), min(least, b[4])
    return out


def bounces_passed(rows, c):
    """The bounces a candle closes past for the first time: (their highs it closed over, their lows it closed under), the newest
    first. A bounce is a candle the next one did not pass and price went away from again, by more than half an average candle (his smallest way back is 0.62).
    Every turn starts with one, but it is no turn by itself: the reader judges."""
    size = sum(x[2] - x[3] for x in rows[-14:]) / max(1, len(rows[-14:]))
    out = []
    for up in (True, False):
        s = 1 if up else -1
        top = lambda x: s * (x[2] if up else x[3])  # noqa: E731, B023
        end = lambda x: s * (x[3] if up else x[2])  # noqa: E731, B023
        got, shut, away = [], float("-inf"), float("inf")
        for i in range(len(rows) - 2, -1, -1):
            after = rows[i + 1]
            shut, away = max(shut, s * after[4]), min(away, end(after))
            line = top(rows[i])
            if shut >= s * c[4]:
                break  # an older one was closed past before
            if line > top(after) and shut <= line < s * c[4] and line - away > 0.5 * size:  # fmt: skip
                got.append(s * line)
        # the way back and the close past it in one candle (round 5: 3 turns were passed by)
        new = len(rows) > 1 and top(rows[-1]) > top(rows[-2])
        if new and (line := top(rows[-1])) < s * c[4] and line - end(c) > 0.5 * size:  # fmt: skip
            got.insert(0, s * line)
        out.append(got)
    return tuple(out)


def _decisions():
    return os.path.join(P._dir(), "decisions.jsonl")


def decided(day):
    """The stops and decisions of the day's newest reading as they were written, oldest first."""
    try:
        with open(_decisions(), encoding="utf-8") as f:
            rows = [r for r in map(json.loads, f) if r["day"] == day]
    except FileNotFoundError:
        return []
    last = max((i for i, r in enumerate(rows) if r["kind"] == "again"), default=-1)
    return rows[last + 1 :]


def _write_down(rows):
    with open(_decisions(), "a", encoding="utf-8") as f:
        f.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in rows)


def in_school(w):
    return may_look(w["id"]) and not is_open(w["id"])


def first_decide(w):
    """A school day goes on only once its last stop has a decision. A reader of round 5 ran five steps in one go and wrote what it
    thought of each afterwards, with the later candles seen (23 Dec 2026): the brief forbade it, and that was not enough."""
    rows = decided(w["id"]) if in_school(w) else []
    if rows and rows[-1]["kind"] == "stop":
        raise SystemExit(f"First the decision at {rows[-1]['at']}, before any later candle: decide CLOSE JSON.")  # fmt: skip


def day_over(w):
    """A stop hit, or the day closed with a skip or a look back: nothing is left to decide."""
    return any(
        r["kind"] in ("skip", "after")
        or (r["kind"] == "end" and str(r.get("result")).startswith("-"))
        for r in decided(w["id"])
    )


def cmd_decide(a):
    w = here()
    if not in_school(w):
        raise SystemExit("Decisions are kept on a school day only.")
    try:
        rows = json.loads(a.what)
    except ValueError:
        raise SystemExit("No JSON. See -h, decide.") from None
    rows = rows if isinstance(rows, list) else [rows]
    if not rows or not all(isinstance(r, dict) and r.get("kind") for r in rows):
        raise SystemExit('Each decision needs its "kind".')
    if any(
        r["kind"] in ("stop", "again") or {"day", "at", "moment"} & set(r) for r in rows
    ):
        raise SystemExit("The day and the time are added here. A turn that closed earlier: \"closed\": \"10:15\".")  # fmt: skip
    last = bars_at({**w, "moment": w["moment"] // (15 * MIN) * 15 * MIN}, "15m", 1)
    # the look back has moved the chart two days on, mid candle: nothing is left to be blind to
    back = day_over(w) or w.get("far", 0) > moment("d+0 22:00", w["start"], None)
    if not back and (not last or abs(last[-1][4] - a.close) > 0.0051):
        raise SystemExit("That is not the close of the last 15m candle. Look at it first, then decide.")  # fmt: skip
    at = clock(w["moment"], w["start"]).split()[-1]
    head = {"day": w["id"], "at": at, "moment": w["moment"]}
    _write_down([{**head, **r} for r in rows])
    print(f"Written at {at}: {', '.join(r['kind'] for r in rows)}.")


def events_of(w):
    """What becomes of the position on the day, each with its minute, so that step stops there. It is said only once it is past."""
    if not any(d["tool"] in ("long", "short") for d in on_day(w)):
        return []
    _, side, t, e, s, g, order = last_position(w)
    if t > w["moment"]:
        return []
    out = played_to_its_end(w["id"], side, t, e, s, g, order)
    say = {
        "stop": "the trade ended at its stop",
        "target": "the trade ended at its target",
        "gone": "price reached the target before the order filled, so the order is over",
    }
    got = [(out["filled"] + MIN, "the order is filled")] if out["filled"] else []
    if out["kind"] in say:
        got.append((out["end"], say[out["kind"]]))
    return [x for x in got if x[0] > w["moment"]]


def cmd_say(a):
    """The one line under the candles, for whoever watches: what happens and why. Without words it goes."""
    P.say(here()["id"], " ".join(a.words))


LIT = {"candle": "to back part", "volume": "to back", "ema": "which to", "break": "how", "swing": "text how", "leg": "text", "inner": "how", "level": "name", "session": "name side", "equal": "name", "table": "tf col", "sweep": "name p", "drawing": "id", "price": "p", "box": "to hi lo", "path": "points"}  # fmt: skip


def light(w, on, text=None, read=True):
    """What is talked about, in the light, with its words, and the time to read them. Back comes what the chart says stands there. A thing the
    chart does not show stops here: Claude never says something of a thing that is not on the chart he looks at."""
    for g in on:
        if g.get("on") not in LIT:
            raise SystemExit(f"A light goes on: {', '.join(LIT)}.")
        far = max([g.get("t") or 0, g.get("to") or 0] + [p["t"] for p in g.get("points", [])])  # fmt: skip
        if g["on"] not in ("box", "path") and far >= w["moment"]:
            raise SystemExit("That is after the replay's moment.")
    asked = P.light(w["id"], on, text)["at"]
    if not P.watched():
        return None
    shown(w)
    got = P.lit(w["id"], asked)
    if got is None:
        raise SystemExit("Not in the light: the page did not answer.")
    # before the time to read: a thing that is gone showed no words, and nobody waits in front of an empty chart (the critic, 26 Dec 2026)
    gone = [g["missing"] for g in got if g.get("missing")]
    if gone or len(got) != len(on):
        raise SystemExit("Not in the light: " + (" ".join(gone) or "the page did not answer."))  # fmt: skip
    if read and text:
        time.sleep(min(7, max(3, 0.8 + len(str(text).split()) * 0.3)))
    return got


def target(words, w):
    """One thing to light, as words: "ema fast", "level PDH", "candle 14:00 part=body", "table tf=4H col=Swing"."""
    kind, *rest = words.split()
    g, first = {"on": kind}, (LIT.get(kind) or "t").split()[0]
    free = []
    for x in rest:
        k, _, v = x.partition("=")
        if v and k in ("t", "to"):
            g[k] = moment(v.replace("_", " "), w["start"], w["moment"])
        elif v and k in ("p", "hi", "lo"):
            g[k] = float(v)
        elif v and k == "back":
            g[k] = int(v)
        elif v:
            g[k] = v.replace("_", " ")
        else:
            free.append(x)
    text = " ".join(free)
    when = re.search(r"(?:d[+-]\d+ )?(?:[A-Z][a-z]{2} )?\d{1,2}:\d{2}$", text)
    if when:
        g["t"], text = moment(when[0], w["start"], w["moment"]), text[: when.start()].strip()  # fmt: skip
    if text:
        g["part" if kind == "candle" else first] = float(text) if first == "p" else text
    return g


def cmd_light(a):
    """The flashlight: light "level PDH" "candle 14:00" --say "...". Without a thing it goes out."""
    w = here()
    for g in light(w, [target(x, w) for x in a.things], a.say) or []:
        print(json.dumps(g))


def cmd_step(a):
    """The replay one 15m candle after the other. It decides nothing: it stops where the reader has to look."""
    w = here()
    if not may_look(w["id"]):
        raise SystemExit("The day is blind, so Claude gets no candles.")
    if not 1 <= a.n <= 16:
        raise SystemExit("step N: 1 to 16 candles.")
    first_decide(w)
    step = 15 * MIN
    at = w["moment"] // step * step
    shut = _at(_there(at).date(), 22, 0)
    places = [
        (d["tf"], d["zone"]["side"], *sorted(p["p"] for p in d["points"]))
        for d in on_day(w)
        if d.get("layer") == "places" and d["tool"] == "rect" and not d.get("was")
    ]
    rows = blind_days.candles(w["id"], "15m", at - 96 * step, at - 1, until=at)["candles"]  # fmt: skip
    ways = [d for d in on_day(w) if d.get("way") and d["at"] <= at]
    stop = []
    events = events_of(w)
    print("open time, open, high, low, close")
    for _ in range(a.n):
        at += step
        new = blind_days.candles(w["id"], "15m", at - step, at - 1, until=at)["candles"]
        stop = []
        if new:
            c, before = new[-1], rows[-1] if rows else None
            print(f"{clock(c[0], w['start'])}  {' '.join(f'{p:.2f}' for p in c[1:5])}")
            inside = lambda x, lo, hi: x[3] <= hi and x[2] >= lo  # noqa: E731
            stop += [
                f"price came into the {tf} place {hi:.2f} to {lo:.2f}"
                for tf, _, lo, hi in places
                if inside(c, lo, hi) and not (before and inside(before, lo, hi))
            ]
            # a wick through the far edge uses a place up, in his way
            spent = lambda x, side, lo, hi: x[3] < lo if side == "demand" else x[2] > hi  # noqa: E731
            stop += [
                f"price went through the {tf} {side} {hi:.2f} to {lo:.2f}"
                for tf, side, lo, hi in places
                if spent(c, side, lo, hi)
                and not (before and spent(before, side, lo, hi))  # fmt: skip
            ]
            for d in ways:
                goal, up = d["points"][-1]["p"], d["points"][-1]["p"] > d["points"][0]["p"]  # fmt: skip
                if (c[2] >= goal) if up else (c[3] <= goal):
                    stop.append(f"price reached the end of way {d['way']}")
                    taken_way(w, 1 if up else -1)
                    ways = []
                    break
            over, under = bounces_passed(rows[-48:], c)
            if over:
                stop.append(f"a close over the bounce high {over[0]:.2f}")
            if under:
                stop.append(f"a close under the bounce low {under[0]:.2f}")
            rows.append(c)
        else:
            print(f"{clock(at - step, w['start'])}  no trade")
        stop += [words for t, words in events if at - step < t <= at]
        if new and at % (4 * 60 * MIN) == 0:
            stop.append("a 4H candle closed: new 4H places, a 4H turn")
        if at == shut:
            stop.append("22:00, no entry after this")
        if stop:
            print("Stopped: " + ". ".join(stop) + ".")
            if in_school(w) and not day_over(w):
                _write_down([{"day": w["id"], "at": clock(at, w["start"]).split()[-1], "kind": "stop", "moment": at, "why": stop}])  # fmt: skip
            break
    P.say(w["id"], a.say or (stop[0][0].upper() + stop[0][1:] + "." if stop else ""))
    w = P.send_to(w["id"], at, w.get("tf") or "15m")
    print(f"At {clock(at, w['start'])}.")
    say_far(w)


ZONE_FILL = {"demand": "rgba(8, 153, 129, 0.2)", "supply": "rgba(247, 82, 95, 0.2)"}


def ask_node(ask, script="read-chart.js"):
    """One question to the chart's own code (tools/read-chart.js), its answer as text."""
    no_window.install()
    r = subprocess.run(
        [node_path.node(), os.path.join(HERE, script)],
        input=json.dumps(ask),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
    )
    if r.returncode:
        why = re.search(r"^\w*Error: .*$", r.stderr, re.M)
        raise SystemExit(f"The chart could not be read: {why.group() if why else r.stderr.strip()[-300:]}")  # fmt: skip
    return r.stdout


def turn_of(w, tf, side, first):
    """The zone that holds a candle, his way: the whole pause, whatever its length, by the code that finds zones on its own
    (engine/supply-demand.js around). Only closed candles count."""
    step, now = TF_MIN[tf] * MIN, w["moment"]
    at = opened(moment(first, w["start"], now), step)
    if at >= now:
        raise SystemExit("That candle has not opened yet at the replay's moment.")
    got = blind_days.candles(w["id"], tf, at - 60 * step, now, until=now)
    rows = [c for c in got["candles"] if c[0] + step <= now]
    ask = {"zone": {"dir": 1 if side == "demand" else -1, "t": at}, "bars": rows}
    z = json.loads(ask_node(ask))
    if not z:
        raise SystemExit(
            f"No {side} by his rule there: price came in with no force, went on through, or has not closed out of its pause "
            "yet. Two TIMEs draw the range as it is."
        )
    return z["t"], z["lo"], z["hi"], z["n"]


def cmd_zone(a):
    w = here()
    now = w["moment"]
    if a.tf not in TF_MIN:
        raise SystemExit(f"A timeframe: one of {', '.join(TF_MIN)}.")
    if a.last:
        d = {"tf": a.tf, "from": a.first, "to": a.last}
        _, pts, run = run_of(day_minutes(w["id"]), d, w["start"], now)
        t, hi, lo, n = pts[0]["t"], pts[0]["p"], pts[1]["p"], run["n"]
    else:
        t, lo, hi, n = turn_of(w, a.tf, a.side, a.first)
    draw_zone(w, a.tf, a.side, t, lo, hi)
    print(f"  {n} candle{'' if n == 1 else 's'}.")


NAMES = {"15m": "15m", "5m": "5m", "1w": "Weekly", "1d": "Daily"}


def key_of_zone(d):
    """What makes a drawn zone the same one: (timeframe, side, magnet or not, edges)."""
    z = d.get("zone") or d.get("magnet")
    return z and (z["tf"], z["side"], bool(d.get("magnet")), sorted(p["p"] for p in d["points"]))  # fmt: skip


def draw_zone(
    w, tf, side, t, lo, hi, place=None, until=None, magnet="", inside=None, what=None
):
    """A zone on the chart. One that stands there already is the same drawing, only longer: nothing comes and goes for it.
    magnet: a bigger one behind, where price is drawn to, or the one it stands in, by its words. An outline, never a second box to act on, and only
    down to the timeframe its box comes in on: on the 15m its two lines cut through the candles (24 Dec 2026). inside: that box."""
    now, name = w["moment"], NAMES.get(tf, tf.upper())
    called = f"{name} {what or side}"
    if place and place != tf:
        called += f" in the {PLACE.get(place, place.upper())}"
    if magnet:
        called = f"{name} {side}, {magnet}"
        if magnet == "origin":
            called = f"{name} {side}, the break came from here"
        elif inside and inside["tf"] == tf:
            called = ""  # both come on the same timeframe, the box has the name
    seen_on = clean.higher(tf)
    if magnet and magnet != "origin":
        low = clean.TFS.index(inside["tf"] if inside and inside["tf"] != tf else "15m")
        seen_on |= {x: False for x in clean.TFS[low:]}
    for d in on_day(w):
        if key_of_zone(d) == (tf, side, bool(magnet), [lo, hi]) and not d.get("was"):
            longer = {**d["points"][1], "t": max(d["points"][1]["t"], until or now)}
            # its number stays, what it is called follows the picture of now
            number = re.match(r"\d+\. ", d["style"].get("text") or "")
            text = called if magnet or not number else number[0] + called
            new = {**d, "points": [d["points"][0], longer], "style": {**d["style"], "text": text}, "vis": seen_on}  # fmt: skip
            keep(w, [new if x is d else x for x in on_day(w)])
            print(f"Stands: {text or f'{name} {side}'}")
            return d["id"]
    points = [{"t": t, "p": hi}, {"t": until or now, "p": lo}]
    # its number on the chart, so he can say "2 is wrong"
    used = [
        int((x["style"].get("text") or "0").split(".")[0])
        for x in on_day(w)
        if x.get("zone")
        and re.match(r"\d+\. ", (x.get("style") or {}).get("text") or "")
    ]
    n_ = next(n for n in range(1, len(used) + 2) if n not in used)
    said = f"{n_}. {called}"
    # seen: drawn from this moment, the room ahead holds no candle of later
    d = made("rect", points, now, said, **({"seen": now} if until else {}))
    d["style"]["fill"] = ZONE_FILL[side]
    if magnet:
        d["style"].update(text=called, fill="rgba(0, 0, 0, 0)", border=ZONE_FILL[side].replace("0.2)", "0.7)"), width=1, dash=2)  # fmt: skip
    d["magnet" if magnet else "zone"] = {"tf": tf, "side": side}
    # a zone of 1H is a sliver on the daily
    d["vis"] = seen_on
    add(w, d)
    return d["id"]


def cmd_near(a):
    """The closest demand and the closest supply to price now on one timeframe, found and drawn by the code alone, in place of
    the zones Claude drew before (23 Dec 2026: "don't have me zones stacked"). One he corrected stays. With a side only
    that side changes and the other stays ("let's keep the 1h supply?")."""
    w, tf = here(), a.tf
    now = w["moment"]
    if tf not in TF_MIN:
        raise SystemExit(f"A timeframe: one of {', '.join(TF_MIN)}.")
    rows, step = bars_at(w, tf, 400), TF_MIN[tf] * MIN
    if not rows:
        raise SystemExit("No candles at this moment.")
    price = rows[-1][4]
    shut = [c for c in rows if c[0] + step <= now]
    got = json.loads(ask_node({"zone": {"price": price}, "bars": shut}))
    kept = on_day(w)
    sides = [a.side] if a.side else ["supply", "demand"]
    if a.side and not got[a.side]:
        raise SystemExit(
            f"{tf}: no {a.side} still standing. The zones stay as they were."
        )
    goes = lambda d: d.get("zone") and not d.get("was") and d["zone"]["side"] in sides  # noqa: E731
    place = next((i for i, d in enumerate(kept) if goes(d)), len(kept))
    keep(w, [d for d in kept if not goes(d)])
    for side in sides:
        z = got[side]
        if not z:
            print(f"{tf}: no {side} still standing.")
            continue
        draw_zone(w, tf, side, z["t"], z["lo"], z["hi"])
        gap = max(z["lo"] - price, price - z["hi"]) / price * 100
        far = f"{gap:.1f}% away" if gap < 10 or may_look(w["id"]) else "far away"
        print(
            f"  {z['n']} candles, {far}, price came back "
            f"{z['tested']} time{'' if z['tested'] == 1 else 's'}."
        )
    if (
        a.side
    ):  # in the place of the one it took over, so its number stays the one where gives
        now_ = on_day(w)
        keep(w, now_[:-1][:place] + now_[-1:] + now_[:-1][place:])


PLACE = {"1w": "weekly", "1d": "daily"}


def picture_of(near):
    """The zones worth a place on the chart (engine/supply-demand.js near): the box of each side, the magnet behind it, and the big zone
    price stands in. [(side, zone, magnet or not)], the higher timeframe first."""
    big = {s: (near[s]["magnet"], "magnet") for s in ("supply", "demand")}
    if near[
        "here"
    ]:  # one outline a side: the one price stands in counts more than the next one behind it
        big[near["here"]["side"]] = (near["here"], "price is in it")
    # the zone the break came from goes before a magnet: one outline a side, and the way ends at it
    big.update({s: (near[s]["origin"], "origin") for s in big if near[s].get("origin")})
    # where he drew the zone himself it is his, nothing of the script's comes on it (24 Dec 2026)
    big = {s: got for s, got in big.items() if not (near[s]["box"] or {}).get("his")}
    # a weekly zone with nothing smaller inside is an outline: filled it lies over weeks of candles like a wall (24 Dec 2026)
    boxes = [(s, near[s]["box"], "magnet" if near[s]["box"]["tf"] == "1w" else "") for s in ("supply", "demand") if near[s]["box"] and not near[s]["box"].get("his")]  # fmt: skip
    if near.get(
        "held"
    ):  # the zone price came to stays: the question is whether it holds
        if not near["held"].get("his"):
            boxes.insert(0, (near["held"]["side"], near["held"], ""))
    same = lambda x: any((x["lo"], x["hi"]) == (z["lo"], z["hi"]) for _, z, _ in boxes)  # noqa: E731
    # an outline holds the box of its side. One that only cuts across it lies on top of it and goes
    of = {s: [z for t, z, _ in boxes if t == s] + [z for z in (near[s]["box"], near.get("held")) if z and z.get("his") and z.get("side", s) == s] for s in big}  # fmt: skip
    cuts = lambda s, z: any(z["lo"] <= b["hi"] and b["lo"] <= z["hi"] and not (z["lo"] <= b["lo"] and b["hi"] <= z["hi"]) for b in of[s])  # noqa: E731  # fmt: skip
    return [(s, z, m) for s, (z, m) in big.items() if z and not same(z) and not cuts(s, z)] + boxes  # fmt: skip


def draw_near(w, near, price, only=None, say=True):
    """The zones of the picture on the chart. only: the timeframes whose own zones they are."""
    until = w["moment"] + 14 * 240 * MIN
    for side, z, magnet in picture_of(near):
        if only and z["tf"] not in only:
            continue
        # its box inside says "in the 4H" already: one name for the two
        boxes = [near[side]["box"], near.get("held")] if magnet else []
        inside = next((b for b in boxes if b and (b["lo"], b["hi"]) != (z["lo"], z["hi"]) and z["lo"] <= b["lo"] and b["hi"] <= z["hi"]), None)  # fmt: skip
        draw_zone(w, z["tf"], side, z["t"], z["lo"], z["hi"], z["from"], until, magnet, inside)  # fmt: skip
        if say and z.get("far", 0) > 0:
            far = z["far"] / price * 100
            words = f"{far:.1f}% away" if far < 10 or may_look(w["id"]) else "far away"
            times = "time" if z["tested"] == 1 else "times"
            print(f"  {words}, price came back {z['tested']} {times}.")


def on_tf(w, tf):
    """The page goes to this timeframe at the same moment and is there before anything of it is drawn ("drawn only when you moved to
    that specific timeframe ... we need to tell a story", the trader, 24 Dec 2026). Without a page nobody watches, nothing moves."""
    if P.watched() and here().get("tf") != tf:
        P.send_to(
            w["id"], w["moment"], tf, wide(w, tf) * TF_MIN[tf] * MIN, zones=tf == "15m"
        )
        shown(w)


def tell_zones(w, near, price, pause=0, full=False):
    """The picture told from the top down: each timeframe is opened first, then its own zones come. A zone that stands already is only
    made longer. full: every timeframe is opened, one with nothing new too."""
    have = {str(key_of_zone(d)) for d in on_day(w) if not d.get("was")}
    new = [(s, z) for s, z, m in picture_of(near) if str((z["tf"], s, bool(m), [z["lo"], z["hi"]])) not in have]  # fmt: skip
    with one_picture(w):
        still(w, near)
        old = {z["tf"] for _, z, _ in picture_of(near)} - {z["tf"] for _, z in new}
        if old:
            draw_near(w, near, price, old, say=False)
    # a year of weeks names a market to a model that watches: a school day begins on the daily, the weekly's zones come with it
    school = in_school(w)
    for tf in ("1d", "4h", "1h") if school else ("1w", "1d", "4h", "1h"):
        of = {"1w", "1d"} if school and tf == "1d" else {tf}
        got = [(s, z) for s, z in new if z["tf"] in of]
        if not got and not full:
            continue
        on_tf(w, tf)
        with one_picture(w):
            draw_near(w, near, price, of)
        name, sides = NAMES.get(tf, tf.upper()), list(dict.fromkeys(s for s, _ in got))
        what = f"the {' and the '.join(sides)} near price" if sides else "nothing new near price"  # fmt: skip
        # his own zones have no box of the script's on them: they are named, or the eye finds nothing new where one stands
        own = [side for side, z in [("supply", near["supply"]["box"]), ("demand", near["demand"]["box"]), ((near.get("held") or {}).get("side"), near.get("held"))] if z and z.get("his") and z["tf"] in of]  # fmt: skip
        if own:
            yours = "your " + " and your ".join(dict.fromkeys(own))
            what = f"{what}, and {yours}" if got else yours
        if (
            near["here"]
            and near["here"]["tf"] in of
            and any(z is near["here"] for _, z in got)
        ):
            z = near[
                "here"
            ]  # by its whole name and edges: a weekly one is told on a school day's daily, where its box is not seen
            what += f", and price stands in a big {NAMES.get(z['tf'], z['tf'].upper()).lower() if z['tf'] != '4h' else '4H'} {z['side']}, {z['lo']:.2f} to {z['hi']:.2f}"  # fmt: skip
        tell(w, f"{name}: {what}.")
        time.sleep(pause if P.watched() else 0)


def touched(rows, zone, room):
    """Whether price came to the zone: a candle in it since the last close further than room away. Near is not at (the trader,
    24 Dec 2026, of "Price is at the 4H demand" with price above the box: "candle didn't touch 4h demand")."""
    for c in reversed(rows):
        if c[3] <= zone["hi"] and c[2] >= zone["lo"]:
            return True
        if max(c[4] - zone["hi"], zone["lo"] - c[4]) > room:
            return False
    return False


def way_legs(price, goal, held=None):
    """The corners of a way, [(share of its time, price)], the same on every chart (lab/ways.py asks it on random ones). Price comes to
    the zone first when it is only near it. A zone that holds: a leg away from it, half of it back, never into the zone again. A zone
    that breaks: right through it, back to the edge it broke, the retest, and on (24 Dec 2026: B stepped back into the middle)."""
    up = goal > price
    s = 1 if up else -1
    if not held:
        return [(0, price), (0.4, price + 0.62 * (goal - price)), (0.62, price + 0.31 * (goal - price)), (1, goal)]  # fmt: skip
    demand = held["side"] == "demand"
    near_edge, far_edge = (held["hi"], held["lo"]) if demand else (held["lo"], held["hi"])  # fmt: skip
    first = [] if held.get("touched", True) else [(0.1, near_edge)]
    if up != demand and s * (goal - far_edge) > 0:  # through it
        turn, back = far_edge + 0.55 * (goal - far_edge), far_edge
    else:
        base = near_edge if s * (near_edge - price) > 0 or first else price
        turn, back = base + 0.62 * (goal - base), base + 0.31 * (goal - base)
    return [(0, price), *first, (0.4, turn), (0.62, back), (1, goal)]


def both_ways(w, near, price, tf, names=None):
    """A and B, always both (the trader, 24 Dec 2026: "is there a bug now you only draw A without B?"): a leg out, a step back, the leg
    on to the zone's near edge (way_legs), as long as price needs for it at the pace of the last candles. Where no zone stands in reach it
    says so. names: { way: (the goal it goes to, its words) } at a zone price came into."""
    keep(w, [d for d in on_day(w) if not d.get("way") or d.get("was")])
    goals = near["goals"]
    held = near.get("held")
    if not names:
        up, down = ("up", "down") if not held else ("up if it holds", "down if it breaks") if held["side"] == "demand" else ("up if it breaks", "down if it holds")  # fmt: skip
        names = {"A": ("A", up), "B": ("B", down)}
    step = TF_MIN[tf] * MIN
    for name, (goal, words) in names.items():
        g = goals[goal]
        # called as the box it goes to: one zone, one name on the chart
        side = "supply" if goal == "A" else "demand"
        box = None if g["open"] else near[side]["box"]
        to = f"{NAMES.get(box['tf'], box['tf'].upper())} {side}" if box else "open air"
        far = g["p"] - price
        if abs(far) < near["h4"]:
            to += ", little room"
        # past the names Nexus writes at its lines (PDH, PDL), 25 candles after the last one: two names never on each other
        n = min(40, max(26, round(abs(far) / (0.45 * near["m15"]) * 15 / TF_MIN[tf])))
        legs = way_legs(price, g["p"], held)
        pts = [{"t": w["moment"] + round(k * n) * step, "p": p} for k, p in legs]
        d = made("path", pts, w["moment"], f"{name}. {words}, {to}", seen=w["moment"], way=name, h4=near["h4"], held=held, goal=box and {**box, "side": side})  # fmt: skip
        d["style"].update(color=WAY, width=2, dash=0)
        # its room ahead is counted in candles of this timeframe: on another one it is a needle or runs out of the view
        d["vis"] = {x: False for x in clean.TFS if x != tf}
        add(w, d)


def his_zones(w, near, price):
    """A zone he drew over the script's own is the one that counts: the script's goes, and the way ends at his edge."""
    mine, held = P.drawings(w["id"])["mine"], near.get("held")
    for d in mine if held else ():
        if d.get("tool") == "rect" and len(d.get("points") or []) == 2:
            lo, hi = sorted(p["p"] for p in d["points"])
            meets = min(hi, held["hi"]) - max(lo, held["lo"])
            if meets >= 0.5 * max(hi - lo, held["hi"] - held["lo"]):
                near["held"] = {**held, "lo": lo, "hi": hi, "his": True}
    for side, way in (("supply", "A"), ("demand", "B")):
        box = near[side]["box"]
        if not box:
            continue
        for d in mine:
            if d.get("tool") != "rect" or len(d.get("points") or []) != 2:
                continue
            lo, hi = sorted(p["p"] for p in d["points"])
            meets = min(hi, box["hi"]) - max(lo, box["lo"])
            if meets < 0.5 * (box["hi"] - box["lo"]) or not (hi < price if side == "demand" else lo > price):  # fmt: skip
                continue
            near[side] = {
                "box": {**box, "lo": lo, "hi": hi, "his": True},
                "magnet": None,
            }
            near["goals"][way] = {**near["goals"][way], "p": hi if side == "demand" else lo, "open": False}  # fmt: skip
    return near


def cmd_map(a):
    """The chart read from the top down: every timeframe's zones, none on another, and the two ways price can go between them
    (23 Dec 2026: "have all supply and demand, but we can expect zones collapse", "use path tool for either or situation of
    price"). The higher timeframe gives the place, the lower one inside it the edges (engine/supply-demand.js near). His
    chart opens a timeframe first, then its zones come. With --walk it starts clean and opens every one."""
    w = here()
    now = w["moment"]
    first = read_steps(w, now, now, getattr(a, "held", None))[0]
    price = first["price"]
    near = his_zones(w, first["near"], price)
    if a.walk:
        with one_picture(w):
            wipe(w)
    tell_zones(w, near, price, a.walk, full=bool(a.walk))
    on_tf(w, a.tf)
    if near.get("held"):
        rows = blind_days.candles(w["id"], "15m", now - 48 * 60 * MIN, now - 1, until=now)["candles"]  # fmt: skip
        near["held"] = {**near["held"], "touched": touched(rows, near["held"], near["h4"] / 2)}  # fmt: skip
    with one_picture(w):
        both_ways(w, near, price, a.tf)
    held = near.get("held")
    if held and not held["touched"]:
        zone, beside = f"{NAMES.get(held['tf'], held['tf'].upper())} {held['side']}", "above" if held["side"] == "demand" else "under"  # fmt: skip
        at = f"Price is just {beside} the {zone}, not in it yet. First the touch, then it holds or breaks."
    else:
        at = held and f"Price is at the {NAMES.get(held['tf'], held['tf'].upper())} {held['side']}. Does it hold, or break?"  # fmt: skip
    P.say(w["id"], at or "A or B? Price decides. The step back on each way is where an entry could wait.")  # fmt: skip
    reading({"day": w["id"], "from": now, "said": now, "at": now, "order": False})
    a.show = a.show or wide(w, a.tf)
    P.send_to(w["id"], now, a.tf, a.show * TF_MIN[a.tf] * MIN, zones=True)
    print(f"His chart: {a.tf}, the last {a.show} candles.")


def reading_path():
    """Where the read of the day began: the last map's day and moment."""
    return os.path.join(P._dir(), "reading.json")


def reading(new=None):
    """The read of the day: from where, up to which step it is said, where the chart stood then, and if its order still waits."""
    if new is not None:
        with open(reading_path(), "w", encoding="utf-8") as f:
            json.dump(new, f)
        return new
    try:
        with open(reading_path(), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def wipe(w):
    """Claude's zones, ways and marks go, the zones he corrected and every position stay."""
    kept = on_day(w)
    goes = lambda d: d.get("zone") or d.get("magnet") or d.get("way") or d.get("mark")  # noqa: E731  # fmt: skip
    keep(w, [d for d in kept if not goes(d) or d.get("was")])


def read_steps(w, start, end, held=None):
    """What the reader (lab/reader.js) says of the day from start to end. held: the zone price came to."""
    bars = {}
    for tf in ("1w", "1d", "4h", "1h", "15m"):
        ms = TF_MIN[tf] * MIN
        rows = blind_days.candles(w["id"], tf, start - 1000 * ms, end)["candles"]
        bars[tf] = [c[:5] for c in rows if c[0] + ms <= end]
    if not bars["15m"]:
        raise SystemExit("No candles at this moment.")
    if end > start and bars["15m"][-1][0] + 15 * MIN <= w["moment"]:
        raise SystemExit("No candles after this moment.")
    ask = {"bars": bars, "from": start, "near": {"held": held}}
    got = json.loads(ask_node(ask, os.path.join("..", "lab", "reader.js")))
    if not got:
        raise SystemExit("No candles at this moment.")
    return got


def his_turns(day, end, use=None):
    """What his way as code (lab/his-way.js) says of a day from 08:00 on: every turn, taken or not. The code gets the candles closed
    by the end asked and nothing after them."""
    start = blind_days.start(blind_days.one(day))
    bars = {}
    for tf in ("1w", "1d", "4h", "1h", "15m"):
        ms = TF_MIN[tf] * MIN
        rows = blind_days.candles(day, tf, start - 1000 * ms, end)["candles"]
        bars[tf] = [c[:5] for c in rows if c[0] + ms <= end]
    ask = {"bars": bars, "from": start, "use": {"all": True, **(use or {})}}
    got = json.loads(ask_node(ask, os.path.join("..", "lab", "his-way.js")))
    return [e for e in got if e["t"] >= moment("d+0 08:00", start, None)]


def cmd_script(a):
    """His way as code on a day it may be held against a reader on. The replay and its drawings stay as they are, or with --show it
    trades the day in front of him."""
    if a.show:
        return script_show(a)
    w = here()
    day = a.id or w["id"]
    row = blind_days.one(day)
    if not may_look(day):
        raise SystemExit("A school day, or one that is open.")
    start = blind_days.start(row)
    end = moment(a.to, start, None)
    if day == w["id"]:
        end = min(end, w.get("far", w["moment"]))
    for e in his_turns(day, end, json.loads(a.use)):
        order = e["order"] or {}
        said = {"day": day, "at": clock(e["t"], start), "side": "long" if e["dir"] == 1 else "short"}  # fmt: skip
        said.update(kind=e["kind"], why=e["why"], line=e["line"], low=e["low"], higher_low=e["higherLow"])  # fmt: skip
        said.update(place=e["place"], taken=e["taken"], bias=e["bias"], **order)
        rounded = {k: round(v, 5) if isinstance(v, float) else v for k, v in said.items()}  # fmt: skip
        print(json.dumps(rounded))


# ---- the script in front of him, no AI: the same chart, the same words (24 Dec 2026: "it should apply same for the scripts without AI
# as well")
NO_TRADE = {
    "no place": "it did not start at a zone or a gap",
    "against the 4H, yesterday's level not taken": "it goes against the 4H, and yesterday's {level} was not taken first",
    "under 1R": "the target is less than 1R away",
    "inside an opposite 4H zone": "the entry stands inside a {other}",
    "nothing to aim at": "no 4H zone or swing to aim at",
    "no clean turn": "no clean turn before it, a {level}, a bounce and a {other_low}",
    "no way back": "price is past the line already",
    "came back while it waited": "price came back before it was confirmed",
    "hours": "it closed outside 08:00 to 22:00",
}


def turn_name(e):
    """What Nexus wrote at the turn's close: "15m CHoCH", "15m BOS". Where it wrote nothing the script gives it neither name."""
    tf = NAMES.get(e["tf"], e["tf"].upper())
    n = e.get("nexus")
    return f"{tf} {'CHoCH' if n['kind'] == 'choch' else 'BOS'}" if n else f"{tf} close over the bounce" if e["dir"] == 1 else f"{tf} close under the bounce"  # fmt: skip


def turn_words(e):
    """A turn of his way as code, told."""
    up = e["dir"] == 1
    tf, n = NAMES.get(e["tf"], e["tf"].upper()), e.get("nexus")
    way = "up" if up else "down"
    words = f"The {tf} closed {'over' if up else 'under'} the last bounce."
    if n:
        words = f"{tf} CHoCH: it changed {way}." if n["kind"] == "choch" else f"{tf} BOS: it goes on {way}."  # fmt: skip
    if e.get("night"):
        words = f"At {clock(e['turnAt'], e['turnAt']).split()[-1]}, before the session. {words}"
    elif e["turnAt"] != e["t"]:  # it waited for the hour: only what is new is said
        words = (
            f"Confirmed: the hour closed back {'over' if up else 'under'} yesterday's {'low' if up else 'high'}."
            if "day" in e["taken"]
            else f"The 4H points {way} now."
        )
    if n and n["kind"] == "bos":
        return f"{words} No new trade: the change came before."
    if e["kind"] == "wait":
        return f"{words} We wait: the hour must close back {'over' if up else 'under'} yesterday's {'low' if up else 'high'}."
    if e["kind"] == "skip":
        why = NO_TRADE.get(e["why"], e["why"]).format(level="low" if up else "high", other="supply" if up else "demand", other_low="higher low" if up else "lower high")  # fmt: skip
        return f"{words} No trade: {why}."
    return words


def place_name(e):
    """What the turn came from, by its own name: a gap is never called a demand."""
    p = e["place"]
    side = "demand" if e["dir"] == 1 else "supply"
    return (
        f"{NAMES.get(p['tf'], p['tf'].upper())} {'gap' if p['what'] == 'gap' else side}"
    )


def order_words(e):
    """The order, told by where it really stands."""
    entry = e["order"]["entry"]
    where = "at the line that broke" if entry == e["line"] else "at the gap the move left" if entry == e.get("gapAt") else "halfway back into the move"  # fmt: skip
    behind = place_name(e) if e["place"] and e["place"]["entered"] else "low" if e["dir"] == 1 else "high"  # fmt: skip
    return f"{'Long' if e['dir'] == 1 else 'Short'}, a limit {where}. The stop behind the {behind}, the target just before the next level: {e['order']['r']:.1f}R."


def draw_turn(w, e):
    """The line that broke, from the turn's low or high on. The one of the turn before goes."""
    n = e.get("nexus") or {"level": e["line"], "from": e["lowAt"]}
    line = [{"t": n["from"], "p": n["level"]}, {"t": e["turnAt"], "p": n["level"]}]
    same = lambda d: d["points"] == line  # noqa: E731
    stands = any(d.get("mark") and same(d) for d in on_day(w))
    keep(w, [d for d in on_day(w) if not d.get("mark") or d.get("was") or same(d)])
    if not stands:  # Nexus writes its name on it, a second one would lie on the candles: it is only made strong
        d = made("path", line, w["moment"], "", mark=True, seen=w["moment"])
        d["style"].update(width=2, color=WAY)
        add(w, d)
    z = e.get("against")
    drawn = [sorted(p["p"] for p in x["points"]) for x in on_day(w) if x.get("zone") or (x.get("magnet") and x["vis"].get("15m", True))]  # fmt: skip
    if (
        z and [z["lo"], z["hi"]] not in drawn
    ):  # what "no trade" speaks of is on the chart while it is said
        side = "supply" if e["dir"] == 1 else "demand"
        pts = [{"t": z["t"], "p": z["hi"]}, {"t": w["moment"] + 40 * 15 * MIN, "p": z["lo"]}]  # fmt: skip
        d = made("rect", pts, w["moment"], f"{NAMES.get(z['tf'], z['tf'].upper())} {side}, in the way", mark=True, seen=w["moment"])  # fmt: skip
        d["style"].update(fill="rgba(0, 0, 0, 0)", border=ZONE_FILL[side].replace("0.2)", "0.9)"), width=1, dash=1)  # fmt: skip
        add(w, d)


def draw_place(w, e):
    """The place the turn came from, in the script's own prices. A zone of the map under it goes: none on another."""
    p, side = e["place"], "demand" if e["dir"] == 1 else "supply"
    q = (
        p.get("part") or p
    )  # of a tall 4H zone the part the stop stands behind, never the whole of it
    lies = lambda d: (d.get("zone") or d.get("magnet")) and not d.get("was") and min(q["hi"], max(x["p"] for x in d["points"])) > max(q["lo"], min(x["p"] for x in d["points"]))  # noqa: E731  # fmt: skip
    keep(w, [d for d in on_day(w) if not lies(d)])
    draw_zone(w, q["tf"], side, q["t"], q["lo"], q["hi"], p["tf"], w["moment"] + 60 * 15 * MIN, what="gap" if p["what"] == "gap" else None)  # fmt: skip


def draw_order(w, e):
    """The way price took and the order, in the script's own prices."""
    o = e["order"]
    taken_way(w, e["dir"])
    # the way taken stays strong, its name gives room to the position
    keep(w, [{**d, "style": {**d["style"], "color": WAY, "text": ""}} if d.get("way") and not d.get("was") else d for d in on_day(w)])  # fmt: skip
    got = []
    put_pos(w, "long" if e["dir"] == 1 else "short", o["entry"], o["stop"], o["target"], got)  # fmt: skip
    add(w, {**got[0], "by": "script"})


def script_map(w, walk, held=None):
    cmd_map(argparse.Namespace(tf="15m", show=None, walk=walk, held=held))


def next_event(w, until):
    """The first 15m candle by then that says something of A and B: (when it closed, what, the way). "end": price came to the end of a
    way. At a zone also "breaks" and "holds", by a close, as long as that is news. None: nothing by then."""
    ways = [d for d in on_day(w) if d.get("way") and not d.get("was") and d["at"] <= w["moment"]]  # fmt: skip
    if not ways:
        return None
    held, leans = ways[0].get("held"), ways[0].get("leans")
    rows = blind_days.candles(w["id"], "15m", ways[0]["at"], until - 1, until=until)["candles"]  # fmt: skip
    came = bool(held) and held.get("touched", True)
    for c in rows:
        t = c[0] + 15 * MIN
        came = came or bool(held) and c[3] <= held["hi"] and c[2] >= held["lo"]
        if t <= w["moment"]:
            continue
        for d in ways:
            goal = d["points"][-1]["p"]
            if (c[2] >= goal) if goes_up(d) else (c[3] <= goal):
                return t, "end", d
        if not held:
            continue
        demand, room = held["side"] == "demand", ways[0]["h4"] / 2
        out = held["lo"] - c[4] if demand else c[4] - held["hi"]
        back = c[4] - held["hi"] if demand else held["lo"] - c[4]
        said = "breaks" if out > 0 else "holds" if came and back > room else None
        if said and said != leans:
            way = next((d for d in ways if goes_up(d) == ((said == "holds") == demand)), None)  # fmt: skip
            if way:
                return t, said, way
    return None


def goes_up(d):
    return d["points"][-1]["p"] > d["points"][0]["p"]


def lean(w, way, said):
    """Price leans to one way: it stays strong and the other one goes faint. Both stand until one is at its end."""
    faint = WAY.replace(", 1)", ", 0.35)")
    new = lambda d: {**d, "leans": said, "style": {**d["style"], "color": WAY if d["id"] == way["id"] else faint}}  # noqa: E731  # fmt: skip
    keep(w, [new(d) if d.get("way") and not d.get("was") else d for d in on_day(w)])


def play_on(w, until):
    """The page plays there. Where price comes to the end of A or B the replay stops, says it, and the picture is read anew from the
    zone it came to: a way that is done never stands on (24 Dec 2026). A zone that holds or breaks is said on the way."""
    while w["moment"] < until:
        got = next_event(w, until)
        if not got or got[0] >= until:
            break
        t, what, d = got
        play_to(w, t)
        at, zone = clock(t, w["start"]), d.get("goal")
        if what != "end":
            held = d["held"]
            name = f"{NAMES.get(held['tf'], held['tf'].upper())} {held['side']}"
            beyond = "under" if held["side"] == "demand" else "over"
            print(f"{at}: the {name} {what}.")
            with one_picture(w):
                lean(w, d, what)
            tell(w, f"It broke: a 15m candle closed {beyond} the {name}. {d['way']} leads now." if what == "breaks" else f"The {name} holds so far. {d['way']} leads now.")  # fmt: skip
            w = here()
            continue
        with one_picture(w):
            taken_way(w, 1 if goes_up(d) else -1)
        print(f"{at}: price came to the end of {d['way']}.")
        to = d["style"]["text"].split(", ")[1]
        tell(w, f"{d['way']} it was: price came to the {to}." if zone else f"{d['way']} it was, as far as it was drawn. Where can it go from here?")  # fmt: skip
        script_map(w, 0, zone)
        shown(w)
        w = here()
    play_to(w, until)
    return here()


def script_show(a):
    """The day as the script trades it, from 08:00 to its last turn: top down, A and B, each turn with its why, the order, the trade to
    its end. One trade at a time. Every step is drawn only when the replay stands there. It stops where a trade ended, won or lost, and
    leaves the chart so, until he says go on: --on (24 Dec 2026, "don't move past a trade until i say so")."""
    w = here()
    if a.id and a.id != w["id"]:
        raise SystemExit("Only the day on the chart: deal again ID.")
    start = w["start"]
    eight, end = moment("d+0 08:00", start, None), moment(a.to, start, None)
    if a.on and w["moment"] > eight:
        script_map(w, 0)
    else:
        if w["moment"] != eight:
            w = P.send_to(w["id"], eight, "15m", WIDE * 15 * MIN)
        with one_picture(w):
            wipe(w)
            keep(w, [d for d in on_day(w) if d.get("by") != "script"])
        tell(w, "08:00. First the big picture, from the top down.")
        script_map(w, a.walk)
    shown(w)
    for e in his_turns(w["id"], end, json.loads(a.use)):
        w = here()
        if e["t"] < w["moment"]:
            continue  # a trade was open: one at a time
        w = play_on(w, e["t"])
        on_tf(w, e["tf"])
        # a BOS is told, not drawn: Nexus has it on the chart already, and it is no turn
        if not (e.get("nexus") and e["nexus"]["kind"] == "bos"):
            with one_picture(w):
                draw_turn(w, e)
        said = turn_words(e)
        print(f"{clock(e['t'], start)}: {said}")
        tell(w, said)
        if not e["order"]:
            on_tf(w, "15m")
            # the 15m changed: the ways of before are a picture of a market that is gone (24 Dec 2026, B led all day after it turned up)
            if e.get("nexus") and e["nexus"]["kind"] == "choch":
                script_map(here(), 0)
            continue
        if e["place"]:
            on_tf(w, e["place"]["tf"])
            with one_picture(w):
                draw_place(w, e)
            tell(w, f"The {place_name(e)} the turn came from.")
        on_tf(w, "15m")
        with one_picture(w):
            draw_order(w, e)
        # the stop and the target stand in the view before a word is said about them
        P.send_to(w["id"], w["moment"], "15m", WIDE * 15 * MIN, zones=True)
        tell(w, order_words(e))
        cmd_play(argparse.Namespace(days=None, script=True))
        shown(w)
        print("Stopped at the end of this trade. On his word: script --show --on")
        return
    w = play_on(here(), end)
    tell(w, "22:00. No entry after this.")


WAY = "rgba(41, 98, 255, 1)"


# ---- price at liquidity, step by step (24 Dec 2026: "you can also highlight other cockpit features in the chart showing us what you see")

LEVELS = ("week", "yesterday", "Asia", "London", "New York", "4H", "equal", "swing")
MARK = "rgba(103, 58, 183, 1)"  # what price did. No session, candle, EMA or zone has this violet, and the blue is what price may do
GLOW = (
    "rgba(103, 58, 183, 0.18)"  # a marker pen over the candles, which stay to be read
)


def best_levels(taken):
    """The two levels worth a line, the bigger ones first. Several names of one price are one line."""
    rank = lambda x: next((i for i, k in enumerate(LEVELS) if k in x["name"]), 9)  # noqa: E731
    out = []
    for x in sorted(taken, key=lambda x: (rank(x), -x["at"])):
        if all(x["p"] != y["p"] for y in out):
            out.append(x)
    return out[:2]


def stand(p):
    """The place a turn stands in, by name: "4H zone", "1H gap"."""
    return f"{NAMES.get(p['tf'], p['tf'].upper())} {'FVG' if p.get('what') == 'gap' else 'zone'}"


SHAPE = {
    "V": "A clean V: as fast back as it came",
    "slow back": "In fast, back slowly: no clean V",
    "slow in": "In slowly, back fast: no clean V",
    "wide": "A wide turn, no sharp V",
    "U": "Price rested at the bottom: a U, no V",
    "small": "A small turn, no clean V",
}


def weighs(e):
    """What Nexus says for and against the trade, in words. It only weighs: nothing here forbids an entry."""
    f = e["facts"]
    tf = NAMES.get(e["tf"], e["tf"])
    says = [(f"{tf} EMAs", f["ema"]), (f"{tf} swing", f["swing"])]
    says += [(n, f[k]) for n, k in (("1H", "1h"), ("4H", "4h"), ("daily", "1d"))]
    yes = ([f"the {stand(f['place'])}"] if f["place"] else []) + [
        n for n, v in says if v == 1
    ]
    yes += [f"{kz} session"] if (kz := KILLZONES.get(f["killzone"])) else []
    no = [n for n, v in says if v == -1]
    return " ".join(f"{a}: {', '.join(b)}." for a, b in (("For it", yes), ("Against", no)) if b)  # fmt: skip


KILLZONES = {"London": "London", "NYAM": "New York AM", "NYPM": "New York PM"}
LACKS = {"held": "the turn did not hold", "taken": "no level and no zone was swept before it, so it is no V", "back": "price has not closed back past the level"}  # fmt: skip


def cmd_liquidity(a):
    """What price did at liquidity up to the moment, drawn one step at a time: the level taken, the V, the CHoCH, the FVG, the order."""
    w = here()
    if not may_look(w["id"]):
        raise SystemExit("A school day, or one that is open.")
    got, bars = liquidity_of(w, w["moment"], [a.tf])
    if not got:
        raise SystemExit(f"No CHoCH on the {a.tf} today yet.")
    if a.lesson:  # one concept, no position: the picture with A and B first, then the sweep and its V
        script_map(w, 2)
    draw_story(w, got[-1], bars, trade=not a.lesson)


def liquidity_of(w, until, tfs):
    """The stories of the day by a moment, and the candles they were read from: closed ones alone."""
    start, bars = w["start"], {}
    for tf in ("1w", "1d", "4h", "1h", "15m", "5m"):
        ms = TF_MIN[tf] * MIN
        rows = blind_days.candles(w["id"], tf, start - 1000 * ms, until, until=until)["candles"]  # fmt: skip
        bars[tf] = [c[:5] for c in rows if c[0] + ms <= until]
    ask = {"bars": bars, "from": min(start, until - 1440 * MIN), "tfs": tfs}
    return json.loads(ask_node(ask, os.path.join("..", "lab", "liquidity.js"))), bars


def no_order(e):
    """Why there is no order, with the zone that stands in the way."""
    side, z = "supply" if e["dir"] == 1 else "demand", e.get("goal")
    if e["why"] == "under 1R" and z:
        return f"the 4H {side} at {z['lo' if e['dir'] == 1 else 'hi']:.2f} is too close, under 1R"  # fmt: skip
    if e["why"] == "inside an opposite 4H zone" and z:
        return f"the way back lies inside the 4H {side} {z['lo']:.2f} to {z['hi']:.2f}"  # fmt: skip
    return e["why"]


BACK = {"gap": "the FVG", "line": "the CHoCH line", "half": "half of the leg"}


def at_place(o):
    """Where the order waits, with the other places that lie there too."""
    return BACK[o["at"]] + (f", where {' and '.join(BACK[x] for x in o['with'])} lie{'' if len(o['with']) > 1 else 's'} too" if o["with"] else "")  # fmt: skip


def draw_story(w, e, bars, trade=True):
    """One story on the chart, a step at a time, as it stands at the moment. True when its order is on the chart. A and B stay beside
    it: they were taken off here once, and he missed them (24 Dec 2026). trade False: the reading alone, no gap, no order."""
    now, start, tf = w["moment"], w["start"], e["tf"]
    side, down = "short" if e["dir"] == -1 else "long", e["dir"] == -1
    on_tf(w, tf)
    with one_picture(w):
        keep(w, [d for d in on_day(w) if not d.get("mark") and d.get("by") != "liquidity"])  # fmt: skip

    def line(points, words="", color=MARK, width=2, dash=0):
        d = made("path", points, now, words, mark=True, seen=now)
        d["style"].update(width=width, color=color, dash=dash)
        add(w, d)

    ms = TF_MIN[tf] * MIN
    levels = best_levels(e["taken"])
    named = []
    for x in levels:
        # its name goes on the leg before it was taken: no candle stood past it there. The chart keeps it in sight. One with no
        # room for a name is only told: a line nobody can name is noise
        if x["takenAt"] - max(x["at"], now - 125 * ms) < 24 * ms:
            continue
        # two levels a name's height apart: the bigger one is drawn, both are told
        seen = bars[tf][-190:]
        room = max(c[2] for c in seen) - min(c[3] for c in seen)
        if any(abs(x["p"] - p) < 0.06 * room for p in named):
            continue
        named.append(x["p"])
        words = x["name"].removeprefix("the ").removeprefix("a ")
        d = made("path", [{"t": t, "p": x["p"]} for t in (x["at"], x["takenAt"], now)], now, f"{words[0].upper()}{words[1:]}, taken", mark=True, seen=now)  # fmt: skip
        d["style"].update(
            width=1, dash=1, color=MARK, along="above" if down else "below"
        )
        add(w, d)
    if levels:
        tell(w, f"Liquidity: price ran {'over' if down else 'under'} {' and '.join(x['name'] for x in levels)}, then closed back.")  # fmt: skip
    at = e["facts"]["place"]
    if at and at["what"] == "zone":
        tell(w, f"Price came into the {stand(at)} {at['lo']:.2f} to {at['hi']:.2f}.")
    if (
        "taken" in e["missing"]
    ):  # no level, no zone: no V, whatever its shape (the trader, 24 Dec 2026)
        print(f"No V: {LACKS['taken']}.")
        tell(w, f"A turn, but {LACKS['taken']}.")
        return
    # both arms between the same two prices, so a V looks like a V and never like a checkmark (the trader, 24 Dec 2026)
    v = e["v"]
    line([{"t": min(v["from"], e["point"]["t"] - TF_MIN[tf] * MIN), "p": v["level"]}, e["point"], {"t": v["to"], "p": v["level"]}], color=GLOW, width=10)  # fmt: skip
    tell(w, f"{SHAPE[v['word']]}. Its {'top' if down else 'low'} is {e['point']['p']:.2f}.")  # fmt: skip
    line([{"t": e["choch"]["from"], "p": e["choch"]["level"]}, {"t": e["choch"]["t"], "p": e["choch"]["level"]}], color=GLOW, width=10)  # fmt: skip
    tell(w, f"{tf} CHoCH {'down' if down else 'up'} at {said_at(e['choch']['t'], start)}: a warning, not yet an entry.")  # fmt: skip
    if not trade:
        return
    if e["missing"]:
        print(f"Not ready: {', '.join(LACKS[x] for x in e['missing'])}.")
        tell(w, f"No {side} yet: {', '.join(LACKS[x] for x in e['missing'])}.")
        return
    if e["gap"]:
        lo, hi = e["gap"]["lo"], e["gap"]["hi"]
        his = [sorted(p["p"] for p in d["points"]) for d in P.drawings(w["id"])["mine"] if d.get("tool") == "rect" and len(d.get("points") or []) == 2]  # fmt: skip
        if not any(
            min(hi, b) - max(lo, x) >= 0.5 * max(hi - lo, b - x) for x, b in his
        ):
            pts = [{"t": e["gap"]["t"], "p": hi}, {"t": now + 24 * ms, "p": lo}]
            d = made("rect", pts, now, f"{tf} FVG", mark=True, seen=now)
            d["style"].update(fill="rgba(103, 58, 183, 0.12)", border=MARK, width=1)
            add(w, d)
        tell(w, f"The strong candle left an FVG, {lo:.2f} to {hi:.2f}.")
    words = weighs(e)
    print(words)
    tell(w, words)
    o = e["order"]
    if not o:
        print(f"No {side}: {no_order(e)}.")
        tell(w, f"No {side}: {no_order(e)}.")
    elif e["t"] != now:
        print(f"It was ready at {clock(e['t'], start)}: entry {o['entry']:.2f}, stop {o['stop']:.2f}, target {o['target']:.2f}, {o['r']:.2f}R.")  # fmt: skip
        tell(w, f"The {side} was ready at {said_at(e['t'], start)}, {o['r']:.1f}R.")
    else:
        got = []
        put_pos(w, side, o["entry"], o["stop"], o["target"], got)
        add(w, {**got[0], "by": "liquidity"})
        P.send_to(w["id"], now, tf, WIDE * ms, zones=True)
        if e.get("used"):  # the target lies past a zone on the chart: why must be told
            edge = e["used"]["hi" if down else "lo"]
            said = f"Price came into the 4H {'demand' if down else 'supply'} at {edge:.2f} twice in the day before, so the target is the next zone."
            print(said)
            tell(w, said)
        tell(w, f"{side.capitalize()}: a limit at {at_place(o)}, the stop behind the {'top' if down else 'low'}{' and its ' + stand(e['facts']['place']) if e['facts']['place'] else ''}, {o['r']:.1f}R.")  # fmt: skip
        return True
    return False


# ---- a day told by code: top down, A and B, and the entries of liquidity on the 5m and the 15m (24 Dec 2026)
GOOD = {
    "level": "a big level",
    "place": "a zone",
    "killzone": "a kill zone",
    "force": "a strong way back",
    "bias": "the 4H with it",
}
STRONG = 3  # of the five: every trade the trader showed has three or more (lab/shown.py, 24 Dec 2026). Under it the trade is told and left, for a better one


def cmd_day(a):
    """The day on the chart from 08:00 by code alone: the picture top down with A and B, each 15m CHoCH as a warning, and the first
    strong story of liquidity with its order, played to its end. It stops there until he says go on: --on."""
    w = here()
    if not may_look(w["id"]):
        raise SystemExit("A school day, or one that is open.")
    start = w["start"]
    eight, end = moment("d+0 08:00", start, None), moment(a.to, start, None)
    if a.on and w["moment"] > eight:
        no_story(w)
    else:
        if w["moment"] != eight:
            w = P.send_to(w["id"], eight, "15m", WIDE * 15 * MIN)
        with one_picture(w):
            wipe(w)
            keep(w, [d for d in on_day(w) if d.get("by") not in ("script", "liquidity")])  # fmt: skip
        tell(w, "08:00. First the big picture, from the top down.")
        script_map(w, a.walk)
    shown(w)
    got, _ = liquidity_of(w, end, ["15m", "5m"])
    # a 15m CHoCH is told as it closes, whatever comes of it: what became of it later is not known there
    steps = [
        (e["choch"]["t"], 0, e) for e in got if e["tf"] == "15m" and not e.get("moved")
    ]
    steps += [(e["t"], 1, e) for e in got if not e["missing"]]
    for t, ready, e in sorted(steps, key=lambda x: x[:2]):
        w = here()
        if t < max(eight, w["moment"]):
            continue
        w = play_on(w, t)
        if not ready:
            said = f"{NAMES.get(e['tf'], e['tf'])} CHoCH {'down' if e['dir'] == -1 else 'up'}: a warning, not yet an entry."  # fmt: skip
            print(f"{clock(t, start)}: {said}")
            tell(w, said)
            script_map(
                here(), 0
            )  # A and B from here: the ones of before are a picture of a market that is gone
            continue
        side, o = "short" if e["dir"] == -1 else "long", e["order"]
        good = [GOOD[x] for x in e["good"]]
        if not o or len(good) < STRONG:
            why = no_order(e) if not o else f"{' and '.join(good) or 'nothing strong'} behind it, we wait for more"  # fmt: skip
            print(f"{clock(t, start)}: {e['tf']} {side}, no trade: {why}.")
            if e.get(
                "since"
            ):  # it stood before he sat down: it is shown, with what speaks against it
                _, bars = liquidity_of(w, t, [e["tf"]])
                draw_story(w, {**e, "order": None, "why": why, "goal": None}, bars)
                script_map(here(), 0)
            else:
                tell(w, f"{NAMES.get(e['tf'], e['tf'])} {side}, no trade: {why}.")
            continue
        print(f"{clock(t, start)}: {e['tf']} {side} with {', '.join(good)}.")
        _, bars = liquidity_of(w, t, [e["tf"]])
        draw_story(w, e, bars)
        # not filled when a gap comes: the one order moves there (24 Dec 2026, "where a FVG was shown")
        late = next((x for x in got if x.get("moved") and (x["tf"], x["dir"], x["choch"]) == (e["tf"], e["dir"], e["choch"]) and x["t"] > t), None)  # fmt: skip
        if late:
            w = play_on(here(), late["t"])
            print(f"{clock(late['t'], start)}: an FVG was left, the order moves to it.")
            tell(w, "Price is not back yet and left an FVG: the order moves to it.")
            _, bars = liquidity_of(w, late["t"], [e["tf"]])
            draw_story(w, late, bars)
        cmd_play(argparse.Namespace(days=None, script=True))
        shown(w)
        print("Stopped at the end of this trade. On his word: day --on")
        return
    w = play_on(here(), end)
    if end >= moment("d+0 22:00", start, None):
        tell(w, "22:00. No entry after this.")


def no_story(w):
    """The trade before goes from the chart and the picture is read anew."""
    with one_picture(w):
        keep(w, [d for d in on_day(w) if d.get("by") != "liquidity" and not d.get("mark")])  # fmt: skip
    script_map(w, 0)


# ---- his word on Claude's zones: the answer key the code is held against (23 Dec 2026: "draw and i shall confirm")


def zones_path():
    return os.path.join(P._dir(), "zones.jsonl")


def judged():
    """Every zone he judged, the newest word on each. The same zone drawn again is still one zone."""
    try:
        with open(zones_path(), encoding="utf-8") as f:
            rows = [json.loads(line) for line in f if line.strip()]
    except OSError:
        return []
    return list({key_of(r): r for r in rows}.values())


def key_of(r):
    """What makes a judged zone itself. The first ones he judged, before the days were blind, have their id alone."""
    return (
        same_zone(r["day"], r, r["claude"])
        if r.get("day") and r.get("claude")
        else r["id"]
    )


def same_zone(day, zone, edges):
    return day, zone["tf"], zone["side"], *edges


def edges_of(d):
    ps = [q["p"] for q in d.get("was") or d["points"]]
    return [min(ps), max(ps)]


def judge(w, d, word, why=""):
    edges = lambda pts: [min(q["p"] for q in pts), max(q["p"] for q in pts)]  # noqa: E731
    tf, step = d["zone"]["tf"], TF_MIN[d["zone"]["tf"]] * MIN
    t = min(q["t"] for q in d["points"])
    got = blind_days.candles(
        w["id"], tf, t - 30 * step, min(w["moment"], t + 12 * step), until=w["moment"]
    )
    row = {
        "id": d["id"],
        "day": w["id"],
        "at": desk_clock.now_ms(),
        **d["zone"],
        "word": word,
        "why": why,
        "claude": edges(d.get("was") or d["points"]),
        "his": edges(d["points"]) if word != "wrong" else None,
        "candles": got["candles"],
    }
    with open(zones_path(), "a", encoding="utf-8") as f:
        f.write(json.dumps(row) + "\n")


def zones_here(w, wanted=None):
    """Claude's zones on the day by the number where gives them."""
    got, minutes = P.drawings(w["id"]), day_minutes(w["id"])
    now = w["moment"]
    mine = [x for x in (known(d, now, minutes) for d in got["mine"]) if x]
    skill = [d for d in got["skill"] if d.get("at", 0) <= now]
    skill = [d for d in skill if known(d, now, minutes)]
    out = {len(mine) + i + 1: d for i, d in enumerate(skill) if d.get("zone")}
    for n in wanted or []:
        if n not in out:
            raise SystemExit(f"#{n} is no zone of Claude's. where gives the numbers.")
    return {n: out[n] for n in wanted} if wanted else out


def cmd_yes(a):
    w = here()
    done = {key_of(r) for r in judged()}
    got = zones_here(w, a.n)
    if not a.n:
        got = {
            n: d
            for n, d in got.items()
            if same_zone(w["id"], d["zone"], edges_of(d)) not in done
        }
    if not got:
        raise SystemExit("No zone of Claude's waits for his word.")
    for n, d in got.items():
        word = "corrected" if d.get("was") else "right"
        judge(w, d, word)
        print(f"#{n} {d['zone']['tf']} {d['zone']['side']}: {word}.")
    cmd_zones(a)


def cmd_no(a):
    w = here()
    judge(w, zones_here(w, [a.n])[a.n], "wrong", " ".join(a.words))
    print(f"#{a.n} is wrong: {' '.join(a.words)}")


def cmd_zones(_a):
    rows = judged()
    if not rows:
        print("He has judged no zone yet.")
        return
    say = lambda l: (  # noqa: E731, E741
        f"{sum(r['word'] == 'right' for r in l)} right the first time, "
        f"{sum(r['word'] == 'corrected' for r in l)} corrected, "
        f"{sum(r['word'] == 'wrong' for r in l)} wrong"
    )
    print(f"{len(rows)} zones judged: {say(rows)}.")
    for tf in TF_MIN:
        l = [r for r in rows if r["tf"] == tf]  # noqa: E741
        if l:
            print(f"  {tf}: {say(l)}")


def cmd_line(a):
    w = here()
    pt = [{"t": w["moment"], "p": a.price}]
    add(w, made("hline", pt, w["moment"], " ".join(a.words)))


def cmd_note(a):
    w = here()
    t = moment(a.time, w["start"], w["moment"])
    if t > w["moment"]:
        raise SystemExit("That candle has not opened yet at the replay's moment.")
    box = {"t": t, "p": a.price * 1.01}
    pts = [{"t": t, "p": a.price}, box]
    add(w, made("note", pts, w["moment"], " ".join(a.words)))


def cmd_select(a):
    w = here()
    d = {"tf": a.tf, "from": a.first, "to": a.last}
    tf, pts, run = run_of(day_minutes(w["id"]), d, w["start"], w["moment"])
    got = P.drawings(w["id"])
    used = {
        (x.get("style") or {}).get("text") or x.get("text")
        for x in got["mine"] + got["skill"]
        if x["tool"] == "select"
    }
    free = next((c for c in string.ascii_uppercase if c not in used), "A")
    add(w, made("select", pts, w["moment"], a.letter or free, tf=tf, run=run))


def order_of(w, side, t, entry, stop):
    """How a position is entered: at the market when its entry is the price now, else a limit or a stop order, by the side the
    price stands on. (the order, the price now)"""
    before = day_minutes(w["id"])(t - 1440 * MIN, t)
    if not before:
        raise SystemExit("No candles at this moment.")
    p = before[-1][4]
    if abs(p - entry) <= 0.02 * abs(entry - stop):
        return "at the market", p
    return ("stop order" if side * (entry - p) > 0 else "limit"), p


def cmd_pos(a):
    w, got = here(), []
    put_pos(w, a.side, a.entry, a.stop, a.target, got)
    add(w, got[0])


def put_pos(w, name, entry, stop, target, out):
    """A position at the moment, into the list it is saved with."""
    side = {"long": 1, "short": -1}[name]
    if not side * (entry - stop) > 0 or not side * (target - entry) > 0:
        raise SystemExit("A long has its stop under and its target over the entry.")
    t = w["moment"]
    pts = [{"t": t, "p": entry}, {"t": t, "p": stop}, {"t": t, "p": target}]
    order, p = order_of(w, side, t, entry, stop)
    blind = w.get("far", t) <= t and not is_open(w["id"])
    out.append(made(name, pts, t, set=t, blind=blind, layer="trade"))
    print(f"  {order}, {abs(entry / p - 1) * 100:.1f}% away.")
    if not blind:
        say_far(w)


# ---- the reader (23 Dec 2026: "draw the A/B scenarios and wait for confirmation to see which to take", "a professional
# trader react to what the price is acctually doing")

SAID = {
    "reach": "price came into the {zone}",
    "turn": "the 4H turned {dir} (CHoCH)",
    "hold": "A: the 15m turned {dir} at the {zone} (CHoCH), the zone holds",
    "break": "B: a 15m candle closed beyond the {zone}, the zone broke",
}
WHY = {
    "hours": "it closed outside 08:00 to 22:00 Berlin",
    "under 1R": "the target is less than 1R away",
    "no clean zone": "no clean zone of the 4H or higher to target",
}


def reads_path():
    return os.path.join(P._dir(), "reads.jsonl")


def noted(row):
    """The notes of the days the code read, one line a step, never one twice: what was seen, what was decided and why. In
    percent of the price at the map and in R, never a price: Claude reads them back. What the trade made is in played.jsonl
    under the same drawing."""
    try:
        with open(reads_path(), encoding="utf-8") as f:
            old = [json.loads(x) for x in f if x.strip()]
    except OSError:
        old = []
    same = ("day", "map", "t", "kind", "way")
    if any(all(x.get(k) == row[k] for k in same) for x in old):
        return
    with open(reads_path(), "a", encoding="utf-8") as f:
        f.write(json.dumps({"at": desk_clock.now_ms(), **row}) + "\n")


def cmd_watch(a):
    """The chart plays on by itself to the next step of the reader, in front of him, says it and draws it. With --order it goes
    on until an order is set. Nothing is judged here: the same candles always give the same step (lab/reader.js)."""
    w = here()
    now, step = w["moment"], 15 * MIN
    read = reading()
    if read.get("day") != w["id"] or read["from"] > now:
        raise SystemExit("The read starts from a map: map.")
    start = read["from"]
    # where Claude left the chart the read goes on after its last step, else from the moment on his screen
    said = read["said"] if read["at"] == now else now
    if read["order"] and read["at"] == now:
        raise SystemExit("The order comes first: play.")
    end = max(now, start) + a.days * 1440 * MIN
    steps = read_steps(w, start, end)
    price = steps[0]["price"]
    blind = w.get("far", now) <= now and not is_open(w["id"])
    left = [e for e in steps if e["t"] > said and e["kind"] != "map"]
    if not left:
        play_to(w, end, a.pace)
        print(f"{clock(w['moment'], w['start'])}: nothing to do by then.")
        return
    until = left[0]["t"]
    if a.order:
        first = next((e for e in left if e["kind"] == "order"), left[-1])
        until = first["t"]
    # one candle can reach a zone and answer it too: each step is said, drawn and noted
    for e in (x for x in left if x["t"] <= until):
        play_to(w, e["t"], a.pace)
        if e["kind"] in ("reach", "order"):
            tell_zones(w, e["near"], e["price"] if "price" in e else price)
            on_tf(w, "15m")
        with one_picture(w):
            words = show_step(w, e, start, price, blind)
        order = e["kind"] == "order"
        P.send_to(w["id"], w["moment"], "15m", WIDE * step, zones=True)
        tell(w, words)
        reading({**read, "said": e["t"], "at": w["moment"], "order": order})
        if order:
            return


def play_to(w, to, pace=0):
    """He watches: the page plays there candle by candle. Without a page nobody waits."""
    if w["moment"] < to:
        P.say(w["id"], "")  # what was said is of the moment before (24 Dec 2026)
        # 30 hours of 15m candles, the zones near price with them: he sees candles, not lines
        w.update(P.send_to(w["id"], to, "15m", WIDE * 15 * MIN, zones=True))
        shown(w)
        if P.watched():
            time.sleep(pace)


def show_step(w, e, start, price, blind):
    """One step of the reader drawn and noted. The words it is told with come back."""
    pct = lambda p: round((p / price - 1) * 100, 2)  # noqa: E731
    t, way = e["t"], e.get("way") or "reach"
    side = e.get("side") or (
        "supply" if (e["dir"] < 0) == (way == "hold") else "demand"
    )
    turned = "up" if e.get("dir") == 1 else "down"
    words = SAID[way].format(zone=side, dir=turned)
    print(f"{clock(t, w['start'])}: {words}.")
    words = words[0].upper() + words[1:] + "."
    row = {"day": w["id"], "map": start, "t": t, "way": way, "kind": e["kind"]}
    row["blind"] = blind
    row["zones"] = [
        {"tf": z["tf"], "side": s, "lo": pct(z["lo"]), "hi": pct(z["hi"])}
        for s, zs in e["zones"].items()
        for z in zs
    ]
    if e["kind"] == "skip":
        row.update(why=e["why"], r=round(e["r"], 2) if e.get("r") else None)
        print(f"  No order: {WHY[e['why']]}. The read goes on.")
        words += f" No order: {WHY[e['why']]}."
    if e["kind"] == "reach":
        ways_at(w, e)
        words += " A or B? Price decides."
    if e["kind"] == "order":
        taken_way(w, e["dir"])
        o, trade = e["order"], "long" if e["dir"] == 1 else "short"
        z = e["behind"]
        if z and not any(
            z["lo"] <= x["hi"] and z["hi"] >= x["lo"]
            for _, x, _ in picture_of(e["near"])
        ):
            until = t + 14 * 240 * MIN
            draw_zone(w, z["tf"], z["side"], z["t"], z["lo"], z["hi"], None, until)
        # the level that broke, from the swing that made it
        name = {"turn": "4H CHoCH", "hold": "15m CHoCH", "break": "broken zone"}[way]
        line = [{"t": e["from"], "p": e["level"]}, {"t": t, "p": e["level"]}]
        d = made("path", line, t, name, mark=True)
        d["style"].update(width=1, dash=2)
        add(w, d)
        pts = [{"t": t, "p": o[k]} for k in ("entry", "stop", "target")]
        # the same day read again gives the same order: it is one trade, not two
        same = lambda d: (d["tool"], d["points"][:3]) == (trade, pts)  # noqa: E731
        old = next((d for d in on_day(w) if same(d)), None)
        d = old or made(trade, pts, t, set=t, blind=blind)
        if not old:
            add(w, d)
        row.update({k: pct(o[k]) for k in ("entry", "stop", "target")})
        row.update(r=round(o["r"], 2), drawing=d["id"])
        print(f"  A {trade} limit at the level that broke, {o['r']:.1f}R. play.")
        words += f" A {trade} limit at the level that broke, {o['r']:.1f}R."
    noted(row)
    return words


def still(w, near):
    """The marks and the zones that do not stand any more go, the others stay as they are."""
    now = [(z["tf"], s, bool(m), [z["lo"], z["hi"]]) for s, z, m in picture_of(near)]
    stands = lambda d: key_of_zone(d) in now  # noqa: E731
    goes = lambda d: d.get("zone") or d.get("magnet") or d.get("mark")  # noqa: E731
    keep(w, [d for d in on_day(w) if not goes(d) or d.get("was") or stands(d)])


def ways_at(w, e):
    """A and B at the zone price came into: back from it, or through it."""
    up = e["side"] == "supply"
    hold, through = ("B", "A") if up else ("A", "B")
    names = {"A": (hold, "it holds"), "B": (through, "it breaks")}
    both_ways(w, e["near"], e["price"], "15m", names)
    print("  A: the 15m turns there, we go back with it.\n  B: a 15m candle closes beyond it, we go on with price.")  # fmt: skip


def _ledger():
    return os.path.join(P._dir(), "played.jsonl")


def played_to_its_end(day, side, t, e, s, g, order):
    """An order played until its stop or target, however many days later (the trader, 23 Dec 2026: "closing is only when hits
    TP/SL"). A few days first, more only when it still runs. The replay itself ends 26 weeks after the day."""
    for days in (5, 30, 7 * 26):
        out = played_out(day, side, t, e, s, g, order, days)
        if out["kind"] != "open":
            break
    return out


def played_out(day, side, t, e, s, g, order, days):
    """One order played on a day's minutes, strictly: what became of it and when it was over. An order set in his hours is taken
    off at 22:00, and one whose target price reached first is over too."""
    rows = day_minutes(day)(t, t + days * 1440 * MIN)
    if not rows:
        raise SystemExit("No candles after this moment.")
    info = {}
    res = position_result.play_strict(
        rows,
        side,
        t,
        e,
        s,
        g,
        order == "at the market",
        [],
        blind_days.tick(day),
        None,
        cancel_on_target=True,
        stop_entry=order == "stop order",
        info=info,
    )
    # a fill after the order ended is no fill, and saying it told a reader what price did later (a reader of the school, 23 Dec 2026)
    filled = info.get("filled_at") if res["exit"] != "cancelled" else None
    # the player names a target reached first only once the limit would have filled, so the minute is looked up here
    past = lambda r: r[2] >= g if side == 1 else r[3] <= g  # noqa: E731
    gone = None if filled else next((r[0] for r in rows if past(r)), None)
    last, berlin_day = rows[-1][0] + MIN, _there(t).date()
    shut = _at(berlin_day, 22, 0)
    ended = filled or gone
    off = _at(berlin_day, 8, 0) <= t < shut <= last and (ended is None or ended >= shut)
    if off:
        kind, end = "off", shut
    elif res["exit"] in ("stop", "target"):
        kind, end = res["exit"], res["at"] + MIN
    elif gone and res["exit"] != "no trade":
        kind, end = "gone", gone + MIN
    else:
        kind, end = ("refused" if res["exit"] == "no trade" else "open"), last
    return {"kind": kind, "end": end, "last": last, "filled": None if off else filled, "res": res, "rows": rows}  # fmt: skip


def last_position(w):
    """Claude's newest position on the day: (the drawing, its side, when it was set, entry, stop, target, how it enters)."""
    ds = [d for d in on_day(w) if d["tool"] in ("long", "short")]
    if not ds:
        raise SystemExit("Claude has no position on this day. Set one: pos.")
    d = ds[-1]
    e, s, g = (p["p"] for p in d["points"][:3])
    side, t = (1 if d["tool"] == "long" else -1), d.get("set", d["points"][0]["t"])
    return d, side, t, e, s, g, order_of(w, side, t, e, s)[0]


def written_order(w):
    """The day's last order as the decisions hold it, for a trade whose drawing is gone: new ways take the old trade away."""
    keys = ("entry", "stop", "target")
    for r in reversed(decided(w["id"])):
        if r["kind"] == "order" and all(
            isinstance(r.get(k), (int, float)) for k in keys
        ):
            side, t, (e, s, g) = (1 if r.get("side") == "long" else -1), r["moment"], (r[k] for k in keys)  # fmt: skip
            return r, side, t, e, s, g, order_of(w, side, t, e, s)[0]
    return None


def after(day, side, t, e, s, g, out):
    """What price did after an order that played_to_its_end ended, or None when it is still open or was refused."""
    if out["kind"] not in ("stop", "target", "gone", "off"):
        return None
    rows = day_minutes(day)(t, out["end"] + after_exit.AFTER)
    return after_exit.look(rows, side, e, s, g, out["kind"], out["filled"], out["end"])


def after_no_trade(w):
    """The look back of a day left out: how far price went both ways in the two days after its 22:00."""
    shut = moment("d+0 22:00", w["start"], None)
    if max(w["moment"], w.get("far", 0)) < shut:
        raise SystemExit("First the day to 22:00. This shows what came later.")
    rows = day_minutes(w["id"])(shut - 60 * MIN, shut + after_exit.AFTER)
    then = [r for r in rows if r[0] >= shut]
    if not then or then is rows:
        raise SystemExit("No candles after 22:00.")
    was = next((r[4] for r in reversed(rows) if r[0] < shut), then[0][1])
    top, low = max(then, key=lambda r: r[2]), min(then, key=lambda r: r[3])
    print(f"No position on this day. At 22:00 price stood at {was:.2f}. In the two days after: up to {top[2]:.2f} ({clock(top[0], w['start'])}), down to {low[3]:.2f} ({clock(low[0], w['start'])}).")  # fmt: skip
    P.send_to(w["id"], max(w["moment"], shut + after_exit.AFTER), w.get("tf") or "15m")


def cmd_after(_a):
    """The look back. It shows what came later, so it waits until nothing is left to decide on the day."""
    w = here()
    drawn = any(d["tool"] in ("long", "short") for d in on_day(w))
    found = last_position(w) if drawn else written_order(w)
    if not found:
        return after_no_trade(w)
    _, side, t, e, s, g, order = found
    out, start = played_to_its_end(w["id"], side, t, e, s, g, order), w["start"]
    done = max(out["end"], moment("d+0 22:00", start, None))
    if w["moment"] < done and w.get("far", 0) < done:
        raise SystemExit("First the trade to its end (play) and the day to 22:00. This shows what came later.")  # fmt: skip
    if out["kind"] not in ("stop", "target", "gone", "off"):
        raise SystemExit("The position never ended, so nothing came after it.")
    print(after_exit.say(after(w["id"], side, t, e, s, g, out)))
    tf = w.get("tf") or "15m"
    P.send_to(w["id"], max(w["moment"], out["end"] + after_exit.AFTER), tf)


def cmd_play(a):
    w, script = here(), getattr(a, "script", False)
    if a.days is not None and a.days < 1:
        raise SystemExit("play DAYS: 1 or more.")
    if not script:
        first_decide(w)
    start = w["start"]
    d, side, t, e, s, g, order = last_position(w)
    ask = (w["id"], side, t, e, s, g, order)
    out = played_out(*ask, a.days) if a.days else played_to_its_end(*ask)
    kind, end, filled, res = out["kind"], out["end"], out["filled"], out["res"]
    tf = w.get("tf") or "5m"
    step = TF_MIN.get(tf, 5) * MIN
    if filled:
        print(f"{d['tool']}, {order}: filled {clock(filled, start)}.")
        at = -(-(filled + 1) // step) * step
        if w["moment"] < at < end and P.watched():
            P.send_to(w["id"], at, tf)
            tell(w, "Filled. Now it is the stop or the target, nothing is moved.")
        if res["R"] is not None and abs(res["R"] + 1) > 0.005 and res["exit"] == "stop":
            print(
                "  A full stop: the fill was not exactly at the entry, so it is not -1.00R."
            )
    if kind == "off":
        print(f"No trade: not filled by 22:00, taken off {clock(end, start)}.")
    elif kind in ("stop", "target"):
        print(
            f"Ended at the {res['exit']}, {clock(res['at'], start)}: {res['R']:+.2f}R."
        )
        row = {
            "at": desk_clock.now_ms(),
            "day": w["id"],
            "drawing": d["id"],
            "side": d["tool"],
            "exit": res["exit"],
            "R": res["R"],
            "blind": bool(d.get("blind")),
        }
        if script:  # the script's own trade, never counted with Claude's
            row["by"] = "script"
        # strict, as the backtest: a trade still open when the exchange fell silent has no known result, so it never counts
        gap = position_result.blind_from(out["rows"].holes, t)
        if gap is not None and gap <= res["at"]:
            row["gap"] = gap - t
            print(
                f"  Not counted: no candles from {clock(gap, start)}, with the trade open."
            )
        if row["drawing"] not in {x["drawing"] for x in _played()}:
            with open(_ledger(), "a", encoding="utf-8") as f:
                f.write(json.dumps(row) + "\n")
    elif kind == "gone":
        print(
            f"No trade: price reached the target before the order filled, {clock(end, start)}."
        )
    else:
        why = "Not filled" if not filled else "Still open"
        print(
            f"{why} after {a.days} day{'' if a.days == 1 else 's'}."
            if a.days and res["exit"] != "no trade"
            else f"{why} where the replay of this day ends."
            if res["exit"] != "no trade"
            else "No trade: " + res.get("why", "")
        )
    to = min(-(-end // step) * step, max(out["last"], end))
    if script:  # the end told on the 15m, wide, the whole trade and its zones in it
        many = max(wide(w, "15m"), (to - t) // (15 * MIN) + 60)
        P.send_to(w["id"], to, "15m", many * 15 * MIN, zones=True)
    else:
        P.send_to(w["id"], to, tf)
    shown(w)
    ended = {"off": "Not filled by 22:00: the order is taken off.", "gone": "Price reached the target without us: no trade."}  # fmt: skip
    if kind in ("stop", "target"):
        ended[kind] = f"{'The target' if kind == 'target' else 'The stop'} is reached: {res['R']:+.2f}R."  # fmt: skip
    P.say(w["id"], ended.get(kind, ""))
    read = reading()
    if (
        read.get("day") == w["id"]
    ):  # one trade at a time: the read goes on where it ended
        reading({**read, "said": end, "at": to, "order": False})


def _played():
    try:
        with open(_ledger(), encoding="utf-8") as f:
            return [json.loads(x) for x in f if x.strip()]
    except OSError:
        return []


def cmd_score(_a):
    mine = [x for x in _played() if x.get("by") != "script"]
    every = [x for x in mine if "gap" not in x]
    left = len(mine) - len(every)
    if left:
        print(f"Left out, the exchange was silent meanwhile: {left}.")
    for name, rows in (
        ("Set blind", [x for x in every if x["blind"]]),
        ("Set after the day was seen", [x for x in every if not x["blind"]]),
    ):
        won = sum(1 for x in rows if x["R"] > 0)
        print(
            f"{name}: {len(rows)} played, {won} won, {sum(x['R'] for x in rows):+.2f}R in all."
        )


def cmd_undo(_a):
    w = here()
    got = on_day(w)
    last = next((d for d in reversed(got) if not d.get("was")), None)
    if not last:
        raise SystemExit("Nothing of Claude's is on this day.")
    keep(w, [d for d in got if d is not last])
    print("Taken away: " + say_drawing(last, w["start"], w))


def main(argv=None):
    ap = argparse.ArgumentParser(
        prog="playground.py",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name in ("where", "score", "undo", "zones", "open"):
        sub.add_parser(name)
    for name in ("draw", "clear"):
        p = sub.add_parser(name)
        if name == "draw":
            p.add_argument("file")
        p.add_argument("--shown", action="store_true")
    p = sub.add_parser("deal")
    p.add_argument(
        "go",
        nargs="?",
        default="random",
        choices=("random", "school", "prev", "next", "again"),
    )
    p.add_argument("id", nargs="?")
    p = sub.add_parser("read")
    p.add_argument("--tf", nargs="+")
    p = sub.add_parser("candles")
    p.add_argument("tf")
    p.add_argument("n", nargs="?", type=int, default=12)
    p = sub.add_parser("go")
    p.add_argument("time", nargs="?")
    p.add_argument("--tf")
    p.add_argument("--show", type=int)
    p.add_argument("--say")
    p = sub.add_parser("say")
    p.add_argument("words", nargs="*")
    p = sub.add_parser("light")
    p.add_argument("things", nargs="*")
    p.add_argument("--say")
    p = sub.add_parser("step")
    p.add_argument("n", nargs="?", type=int, default=8)
    p.add_argument("--say")
    p = sub.add_parser("decide")
    p.add_argument("close", type=float)
    p.add_argument("what")
    p = sub.add_parser("show")
    p.add_argument("what")
    p.add_argument("--tf")
    p.add_argument("--say")
    p = sub.add_parser("zone")
    p.add_argument("tf")
    p.add_argument("side", choices=("demand", "supply"))
    p.add_argument("first")
    p.add_argument("last", nargs="?")
    p = sub.add_parser("near")
    p.add_argument("tf")
    p.add_argument("side", nargs="?", choices=["supply", "demand"])
    p = sub.add_parser("map")
    p.add_argument("--tf", default="15m", choices=["15m", "1h", "4h", "1d"])
    p.add_argument("--show", type=int)
    p.add_argument("--walk", type=float, default=0, metavar="SECONDS")
    p = sub.add_parser("script")
    p.add_argument("id", nargs="?")
    p.add_argument("--to", default="d+0 22:00")
    p.add_argument("--use", default="{}")
    p.add_argument("--show", action="store_true")
    p.add_argument("--on", action="store_true")
    p.add_argument("--walk", type=float, default=1.5, metavar="SECONDS")
    p = sub.add_parser("day")
    p.add_argument("--to", default="d+0 22:00")
    p.add_argument("--on", action="store_true")
    p.add_argument("--walk", type=float, default=1.5, metavar="SECONDS")
    p = sub.add_parser("liquidity")
    p.add_argument("--tf", choices=("5m", "15m"), default="15m")
    p.add_argument("--lesson", action="store_true")
    p = sub.add_parser("watch")
    p.add_argument("--order", action="store_true")
    p.add_argument("--days", type=int, default=5)
    p.add_argument("--pace", type=float, default=1.0)
    p = sub.add_parser("yes")
    p.add_argument("n", nargs="*", type=int)
    p = sub.add_parser("no")
    p.add_argument("n", type=int)
    p.add_argument("words", nargs="+")
    p = sub.add_parser("pos")
    p.add_argument("side", choices=("long", "short"))
    for name in ("entry", "stop", "target"):
        p.add_argument(name, type=float)
    p = sub.add_parser("line")
    p.add_argument("price", type=float)
    p.add_argument("words", nargs="*")
    p = sub.add_parser("note")
    p.add_argument("time")
    p.add_argument("price", type=float)
    p.add_argument("words", nargs="+")
    p = sub.add_parser("select")
    p.add_argument("tf")
    p.add_argument("first")
    p.add_argument("last")
    p.add_argument("letter", nargs="?", default=None)
    sub.add_parser("after")
    p = sub.add_parser("play")
    p.add_argument("days", nargs="?", type=int)  # none: to its stop or target
    a = ap.parse_args(argv)
    try:
        day = P.where().get("id")
        was = P.stamp(day) if day else 0
        globals()[f"cmd_{a.cmd}"](a)
        day = P.where().get("id")
        if day and P.stamp(day) != was:
            shown({"id": day})
    except HttpError as err:
        raise SystemExit(getattr(err, "message", None) or str(err)) from None


if __name__ == "__main__":
    main()
