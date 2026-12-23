"""Claude's hands and eyes on the day playground (server/day_playground.py). He watches a day on the chart and talks with
Claude outside the platform. Every day is blind: nothing here prints a market or a date (server/blind_days.py).

  python cockpit/tools/playground.py ...
  deal [random|prev|next]       a new day, his open page goes to it. The market stays unnamed
  where                         the chart he copied last, then the day, the moment and the timeframe on his screen, and every
                                drawing on it in numbers
  read [--tf 4h ...]            what the code sees at the moment: structure, breaks, zones, gaps, liquidity, levels, sessions
  open                          he is done with the day: Claude may read its candles, and it is never blind again
  candles TF [N]                the last N candles in numbers (12 when not said), of an open day only
  go [TIME | +N | -N] [--tf TF] [--show N]   his chart moves: to a time, N candles of the timeframe on or back, the last N in view
  zone TF demand|supply TIME [TIME]          the zone his way that holds a candle, its whole pause (two TIMEs: those
                                candles from the highest to the lowest wick)
  near TF                       the closest demand and the closest supply to price now, found and drawn by the code in place of
                                the zones before
  yes [N ...], no N WORDS       his word on the zones of Claude's, N as where counts them (yes alone: every one still open)
  zones                         every zone he judged: how many were right the first time, by timeframe
  pos long|short ENTRY STOP TARGET           a position at the moment
  line PRICE [WORDS], note TIME PRICE WORDS, select TF TIME TIME [LETTER]
  play [DAYS]                   the last position played to its end, minute by minute, his chart follows (30 days when not said)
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
Each drawing wears a small C on his chart, and he can keep one as his own.
"""

import argparse
import datetime
import json
import os
import re
import secrets
import sqlite3
import string
import subprocess
import sys
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "server"))

import blind_days  # noqa: E402
import clock as desk_clock  # noqa: E402
import data_home  # noqa: E402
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
    """minutes(a, b): a blind day's 1 minute candles from a to b, b left out, in its shown times and prices."""

    def minutes(a, b):
        out, step = [], 4000 * MIN
        while a < b:
            z = min(b, a + step)
            out += blind_days.candles(day_id, "1m", a, z - 1)["candles"]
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
    if is_open(w["id"]):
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
        if d.get("zone") and not is_open(w["id"]):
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
    if play and not is_open(play["id"]):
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
    P.save_skill(w["id"], out)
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
    his = [d for d in P.drawings(w["id"])["skill"] if d.get("was")]
    P.save_skill(w["id"], his)
    print(
        "The skill's drawings of this day are taken away."
        + (f" {len(his)} that he corrected stay." if his else "")
    )


# ---- moving, reading and drawing by a command


def add(w, d):
    P.save_skill(w["id"], P.drawings(w["id"])["skill"] + [d])
    if d.get("zone") and not is_open(w["id"]):
        print(f"Drawn: {d['style']['text']}")  # its edges are for his eyes
    else:
        print("Drawn: " + say_drawing(d, w["start"], w))


def cmd_deal(a):
    if a.go == "random":
        got = P.day("random")
    else:
        got = P.day(a.go, here()["id"])
    start = blind_days.start(blind_days.one(got["id"]))
    w = P.send_to(got["id"], start + 60 * MIN, "5m")
    print(f"Day {got['id']}, a {got['weekday']}, at {clock(w['moment'], start)}.")
    print(f"His page: http://localhost:1111{got['href']}")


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
    if not blind_days.candles(w["id"], "1m", to - 1440 * MIN, to - 1)["candles"]:
        raise SystemExit("No candles there. A day has 52 weeks before it, 26 after.")
    if to < w["start"] - 7 * 1440 * MIN:
        raise SystemExit("Claude goes no further back than a week before the day.")
    w = P.send_to(w["id"], to, tf, a.show * step if a.show else None)
    print(f"{tf}, at {clock(to, w['start'])}.")
    if not is_open(w["id"]):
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
        "quiet": not is_open(w["id"]),
    }
    print(ask_node(ask).rstrip())


def cmd_candles(a):
    w = here()
    if a.tf not in TF_MIN or not 1 <= a.n <= 200:
        raise SystemExit(f"candles TF N: {', '.join(TF_MIN)}, and 1 to 200 of them.")
    if not is_open(w["id"]):
        raise SystemExit(
            "The day is blind, so Claude gets no candles. Once he is done with it: open."
        )
    rows = bars_at(w, a.tf, a.n)
    if not rows:
        raise SystemExit("No candles at this moment.")
    print("open time, open, high, low, close")
    # two decimals are a hundredth of a percent. Every figure would let a market's own price step be read off
    px = lambda p: f"{p:.2f}" if p >= 10 else f"{p:.4g}"  # noqa: E731
    for c in rows:
        print(f"{clock(c[0], w['start'])}  {' '.join(map(px, c[1:5]))}")


ZONE_FILL = {"demand": "rgba(8, 153, 129, 0.2)", "supply": "rgba(247, 82, 95, 0.2)"}


def ask_node(ask):
    """One question to the chart's own code (tools/read-chart.js), its answer as text."""
    no_window.install()
    r = subprocess.run(
        [node_path.node(), os.path.join(HERE, "read-chart.js")],
        input=json.dumps(ask),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
    )
    if r.returncode:
        raise SystemExit(f"The chart could not be read: {r.stderr.strip()[-300:]}")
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


def draw_zone(w, tf, side, t, lo, hi):
    now = w["moment"]
    name = {"15m": "15m", "5m": "5m", "1w": "Weekly", "1d": "Daily"}.get(tf, tf.upper())
    points = [{"t": t, "p": hi}, {"t": now, "p": lo}]
    # its number on the chart, so he can say "2 is wrong"
    used = [
        int((x["style"].get("text") or "0").split(".")[0])
        for x in P.drawings(w["id"])["skill"]
        if x.get("zone")
        and re.match(r"\d+\. ", (x.get("style") or {}).get("text") or "")
    ]
    n_ = 1 + max(used, default=0)
    d = made("rect", points, now, f"{n_}. {name} {side}")
    d["style"]["fill"] = ZONE_FILL[side]
    d["zone"] = {"tf": tf, "side": side}
    add(w, d)


def cmd_near(a):
    """The closest demand and the closest supply to price now on one timeframe, found and drawn by the code alone, in place of
    the zones Claude drew before (23 Dec 2026: "don't have me zones stacked"). One he corrected stays."""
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
    kept = P.drawings(w["id"])["skill"]
    P.save_skill(w["id"], [d for d in kept if not d.get("zone") or d.get("was")])
    for side in ("supply", "demand"):
        z = got[side]
        if not z:
            print(f"{tf}: no {side} still standing.")
            continue
        draw_zone(w, tf, side, z["t"], z["lo"], z["hi"])
        gap = max(z["lo"] - price, price - z["hi"]) / price * 100
        far = f"{gap:.1f}% away" if gap < 10 or is_open(w["id"]) else "far away"
        print(
            f"  {z['n']} candles, {far}, price came back "
            f"{z['tested']} time{'' if z['tested'] == 1 else 's'}."
        )


# ---- his word on Claude's zones: the answer key the code is held against (23 Dec 2026: "draw and i shall confirm")


def zones_path():
    return os.path.join(P._dir(), "zones.jsonl")


def judged():
    """Every zone he judged, the newest word on each."""
    try:
        with open(zones_path(), encoding="utf-8") as f:
            rows = [json.loads(line) for line in f if line.strip()]
    except OSError:
        return []
    return list({r["id"]: r for r in rows}.values())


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
    done = {r["id"]: r for r in judged()}
    got = zones_here(w, a.n)
    if not a.n:
        got = {n: d for n, d in got.items() if d["id"] not in done}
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
    w = here()
    side = 1 if a.side == "long" else -1
    if not side * (a.entry - a.stop) > 0 or not side * (a.target - a.entry) > 0:
        raise SystemExit("A long has its stop under and its target over the entry.")
    t = w["moment"]
    pts = [{"t": t, "p": a.entry}, {"t": t, "p": a.stop}, {"t": t, "p": a.target}]
    order, p = order_of(w, side, t, a.entry, a.stop)
    blind = w.get("far", t) <= t and not is_open(w["id"])
    add(w, made(a.side, pts, t, set=t, blind=blind))
    print(f"  {order}, {abs(a.entry / p - 1) * 100:.1f}% away.")
    if not blind:
        say_far(w)


def _ledger():
    return os.path.join(P._dir(), "played.jsonl")


def cmd_play(a):
    w = here()
    ds = [d for d in P.drawings(w["id"])["skill"] if d["tool"] in ("long", "short")]
    if not ds:
        raise SystemExit("Claude has no position on this day. Set one: pos.")
    if a.days < 1:
        raise SystemExit("play DAYS: 1 or more.")
    d = ds[-1]
    e, s, g = (p["p"] for p in d["points"][:3])
    side, t = (1 if d["tool"] == "long" else -1), d.get("set", d["points"][0]["t"])
    rows = day_minutes(w["id"])(t, t + a.days * 1440 * MIN)
    if not rows:
        raise SystemExit("No candles after this moment.")
    last = rows[-1][0] + MIN
    order, _ = order_of(w, side, t, e, s)
    at_market = order == "at the market"
    info = {}
    res = position_result.play_strict(
        rows,
        side,
        t,
        e,
        s,
        g,
        at_market,
        [],
        blind_days.tick(w["id"]),
        None,
        stop_entry=order == "stop order",
        info=info,
    )
    start = w["start"]
    filled = info.get("filled_at")
    if filled:
        print(f"{d['tool']}, {order}: filled {clock(filled, start)}.")
    if res["exit"] in ("stop", "target"):
        end = res["at"] + MIN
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
        if row["drawing"] not in {x["drawing"] for x in _played()}:
            with open(_ledger(), "a", encoding="utf-8") as f:
                f.write(json.dumps(row) + "\n")
    else:
        end = last
        why = "Not filled" if not filled else "Still open"
        print(
            f"{why} after {a.days} day{'' if a.days == 1 else 's'}."
            if res["exit"] != "no trade"
            else "No trade: " + res.get("why", "")
        )
    tf = w.get("tf") or "5m"
    step = TF_MIN.get(tf, 5) * MIN
    P.send_to(w["id"], min(-(-end // step) * step, max(last, end)), tf)


def _played():
    try:
        with open(_ledger(), encoding="utf-8") as f:
            return [json.loads(x) for x in f if x.strip()]
    except OSError:
        return []


def cmd_score(_a):
    every = _played()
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
    got = P.drawings(w["id"])["skill"]
    last = next((d for d in reversed(got) if not d.get("was")), None)
    if not last:
        raise SystemExit("Nothing of Claude's is on this day.")
    P.save_skill(w["id"], [d for d in got if d is not last])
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
        "go", nargs="?", default="random", choices=("random", "prev", "next")
    )
    p = sub.add_parser("read")
    p.add_argument("--tf", nargs="+")
    p = sub.add_parser("candles")
    p.add_argument("tf")
    p.add_argument("n", nargs="?", type=int, default=12)
    p = sub.add_parser("go")
    p.add_argument("time", nargs="?")
    p.add_argument("--tf")
    p.add_argument("--show", type=int)
    p = sub.add_parser("zone")
    p.add_argument("tf")
    p.add_argument("side", choices=("demand", "supply"))
    p.add_argument("first")
    p.add_argument("last", nargs="?")
    p = sub.add_parser("near")
    p.add_argument("tf")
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
    p = sub.add_parser("play")
    p.add_argument("days", nargs="?", type=int, default=30)
    a = ap.parse_args(argv)
    try:
        globals()[f"cmd_{a.cmd}"](a)
    except HttpError as err:
        raise SystemExit(getattr(err, "message", None) or str(err)) from None


if __name__ == "__main__":
    main()
