"""The skill's side of the day playground (server/day_playground.py). He watches a day on the chart and talks with Claude
outside the platform. This tool lets Claude see where he is and what he drew, and show its own reading on that day's chart.

  python cockpit/tools/playground.py where                 the chart he showed last ("Show Claude", on any chart): the picture's
                                                          own path, open it with the file tool, and every drawing on it with
                                                          the number the picture gives it. Then the day, the moment and the
                                                          timeframe on his screen, and his drawings of the day (a position
                                                          read as entry, stop, target, a selection as its candles)
  python cockpit/tools/playground.py draw FILE [--shown | --coin C --date YYYY-MM-DD]
                                                          the skill's drawings, on the chart he showed or moved last: a coin's
                                                          chart, a review, a trial's example, or his day of the playground.
                                                          --shown takes the chart he showed last, --coin and --date a day.
                                                          FILE is {"drawings": [{tool, points: [{t, p}], text, at}]}, t and at
                                                          as "HH:MM" Berlin on that day, as "YYYY-MM-DD HH:MM" or a minute in
                                                          ms. On a day each drawing shows once the replay reaches its `at`
                                                          (its last point when not given)
  python cockpit/tools/playground.py clear [--shown | --coin C --date YYYY-MM-DD]   the skill's drawings there taken away

In a replay nothing after its moment is said: a drawing that reaches past it is read up to the moment, one that lies after it
is only counted.

Tools: horzray, hline, vline, cross, text, number (1 point), path (2 or more), rect and ellipse (2 corners), fib, trend,
arrow, measure, prange, drange (2), note (the candle it points at, then its box), brush and highlight (2 to 200), long and
short (entry, stop, target), and select, a run of candles: {"tool": "select", "from": "08:00", "to": "08:55", "tf": "5m",
"text": "A"}, both candles by their open. Its highest and lowest wick come from the stored minutes. The page shows the
drawings within seconds, without a reload. Each wears a small C on his chart, and he can keep one as his own.
"""

import argparse
import datetime
import json
import os
import sqlite3
import sys
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "server"))

import data_home  # noqa: E402
import day_playground as P  # noqa: E402
import readable_days  # noqa: E402
import shown_charts  # noqa: E402
from http_utils import HttpError  # noqa: E402

MIN = 60000
BERLIN = ZoneInfo("Europe/Berlin")
TF_MIN = {"1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440, "1w": 10080}
LONG_TEXT = ("text", "note")  # words of up to 500 characters, any other tool's 80


def clock(ms, date):
    """HH:MM Berlin of a moment, with its offset from the day's start (the day may not be the date of the moment)."""
    start = readable_days.midnight(date)
    mins = (ms - start) // MIN
    if not -24 * 60 <= mins < 48 * 60:
        # a zone drawn from weeks or years back: its own Berlin date, never "the day before" (22 Dec 2026)
        return datetime.datetime.fromtimestamp(ms / 1000, BERLIN).strftime(
            "%Y-%m-%d %H:%M"
        )
    day = (
        ""
        if 0 <= mins < 24 * 60
        else (" the day before" if mins < 0 else " the day after")
    )
    m = mins % (24 * 60)
    return f"{m // 60:02d}:{m % 60:02d}{day}"


def moment(v, date):
    if isinstance(v, (int, float)):
        return int(v)
    if isinstance(v, str) and len(v) == 5 and v[2] == ":":
        return readable_days.midnight(date) + (int(v[:2]) * 60 + int(v[3:])) * MIN
    if isinstance(v, str) and len(v) == 16 and v[10] == " ":
        try:
            when = datetime.datetime.strptime(v, "%Y-%m-%d %H:%M")
        except ValueError:
            when = None
        if when:
            return int(when.replace(tzinfo=BERLIN).timestamp() * 1000)
    raise SystemExit(
        f"A time is HH:MM or YYYY-MM-DD HH:MM Berlin, or a minute in ms, not {v!r}."
    )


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


def known(d, now, coin):
    """A drawing as it is known at the replay's moment, or None when all of it lies after. The same rule as the page's
    (web/draw-tools.js known): a run is read again from the minutes up to the moment, a later point stands at the moment, at
    the last close, or at his own price when he drew it from there."""
    pts = d.get("points") or []
    if all(p["t"] <= now for p in pts):
        return d
    t, first = d.get("tool"), min(p["t"] for p in pts)
    if t == "select":
        rows = minutes_of(coin, pts[0]["t"], now)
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
    rows = [] if own else minutes_of(coin, now - 1440 * MIN, now)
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


def frm_of(date):
    return datetime.datetime.fromtimestamp(
        readable_days.midnight(date) / 1000, datetime.timezone.utc
    ).strftime("%Y-%m-%dT%H:%MZ")


def day_named(a):
    if a.coin and a.date:
        return a.coin.upper(), a.date
    w = P.where()
    if not w:
        raise SystemExit(
            "He has no day open in the playground yet. Name one with --coin and --date."
        )
    return w["coin"], w["date"]


def berlin(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, BERLIN).strftime(
        "%a %d %b %Y %H:%M"
    )


def price(p):
    """A price without the tail a drag leaves behind."""
    return f"{p:.8g}" if isinstance(p, float) and p != round(p, 6) else str(p)


def say_drawing(d, date):
    """One drawing in words. date: the day its times are read on, or None for whole Berlin dates."""
    at = (lambda ms: clock(ms, date)) if date else berlin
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
    """The chart he showed last, wherever it was: the picture's path and what is on it."""
    f = shown_charts.last()
    if not f:
        print("He has shown no chart yet.")
        return
    day = (f.get("play") or {}).get("date")
    at = (lambda ms: clock(ms, day)) if day else berlin
    what = " ".join(x for x in (f.get("coin"), f.get("tf")) if x)
    when = f", at {at(f['moment'])} Berlin" if f.get("moment") else ", live"
    print(f"The chart he showed last, {berlin(f['at'])} Berlin: {what}{when}")
    print(f"  Picture: {f['png']}")
    if day:
        print(f"  Day: {f['play'].get('coin')} {day}")
    ds = [d for d in f.get("drawings") or [] if isinstance(d, dict)]
    print(f"  Drawings on it, by the numbers of the picture: {len(ds)}")
    for d in ds:
        who = "Claude's " if d.get("by") == "claude" else ""
        mark = ", the one he picked" if d.get("id") == f.get("selected") else ""
        off = "" if d.get("shown", True) else ", not shown now"
        print(f"    #{d.get('n')} {who}{say_drawing(d, day)}{mark}{off}")
    say_later(f.get("later") or 0)


def cmd_where(_a):
    say_shown()
    w = P.where()
    if not w:
        print("He has no day open in the playground yet.")
        return
    coin, date = w["coin"], w["date"]
    print(
        f"{coin}, {date} ({datetime.date.fromisoformat(date).strftime('%A')}), {w.get('tf') or '?'}, at {clock(w['moment'], date)} Berlin"
    )
    got, now = P.drawings(coin, w["from"]), w["moment"]
    mine = [x for x in (known(d, now, coin) for d in got["mine"]) if x]
    skill = [d for d in got["skill"] if d.get("at", 0) <= now]
    skill = [x for x in (known(d, now, coin) for d in skill) if x]
    print(f"His drawings: {len(mine)}")
    for i, d in enumerate(mine):
        print(f"  #{i + 1} " + say_drawing(d, date))
    say_later(len(got["mine"]) - len(mine))
    print(f"The skill's drawings: {len(skill)}")
    for i, d in enumerate(skill):
        print(
            f"  #{len(mine) + i + 1} "
            + say_drawing(d, date)
            + f", shown from {clock(d.get('at', 0), date)}"
        )
    say_later(len(got["skill"]) - len(skill))


def run_of(coin, d, date):
    """A run of candles Claude names by its first and its last candle: its points and what it holds, from the stored minutes."""
    tf = d.get("tf") or "5m"
    if tf not in TF_MIN:
        raise SystemExit(f"A selection's tf: one of {', '.join(TF_MIN)}.")
    step = TF_MIN[tf] * MIN
    if d.get("from") is None or d.get("to") is None:
        raise SystemExit(
            "A selection needs from and to: the open of its first and of its last candle."
        )
    a, b = moment(d["from"], date), moment(d["to"], date)
    if b < a:
        raise SystemExit("A selection ends at or after its first candle.")
    rows = minutes_of(coin, a, b + step)
    if not rows:
        raise SystemExit(f"No stored minutes of {coin} there, so no candles to select.")
    opens = {a + ((r[0] - a) // step) * step for r in rows}
    points = [
        {"t": a, "p": max(r[2] for r in rows)},
        {"t": b + step, "p": min(r[3] for r in rows)},
    ]
    return (
        tf,
        points,
        {"n": len(opens), "last": max(opens), "o": rows[0][1], "c": rows[-1][4]},
    )


def shown_chart(a):
    """The chart he showed last, when Claude is to draw there: asked for, or newer than what he did on the playground. None for
    a day of the playground."""
    if a.coin and a.date:
        return None
    f, w = shown_charts.last(), P.where()
    if f.get("play") or not f.get("chart"):
        if a.shown and not f.get("play"):
            raise SystemExit("He has shown no chart yet.")
        return None
    return f if a.shown or f["at"] >= (w or {}).get("at", 0) else None


def cmd_draw(a):
    chart = shown_chart(a)
    if chart:
        coin = chart.get("coin") or ""
        date = datetime.datetime.fromtimestamp(
            (chart.get("moment") or chart["at"]) / 1000, BERLIN
        ).strftime("%Y-%m-%d")
    elif a.shown:
        play = shown_charts.last()["play"]
        coin, date = play["coin"], play["date"]
    else:
        coin, date = day_named(a)
    with open(a.file, encoding="utf-8") as f:
        raw = json.load(f)
    items = raw.get("drawings") if isinstance(raw, dict) else raw
    out = []
    for i, d in enumerate(items or []):
        more = {}
        if d.get("tool") == "select" and not d.get("points"):
            more["tf"], pts, more["run"] = run_of(coin, d, date)
        else:
            pts = [
                {"t": moment(p["t"], date), "p": float(p["p"])}
                for p in d.get("points", [])
            ]
        style = dict(d.get("style") or {})
        if d.get("text"):
            style["text"] = str(d["text"])[: 500 if d.get("tool") in LONG_TEXT else 80]
        at = (
            moment(d["at"], date)
            if d.get("at") is not None
            else max((p["t"] for p in pts), default=0)
        )
        out.append(
            {
                "id": f"skill-{chart['at']}-{i + 1}" if chart else f"skill-{i + 1}",
                "tool": d.get("tool"),
                "points": pts,
                "style": style,
                "template": None,
                "at": at,
                "locked": True,
                **more,
            }
        )
    try:
        if chart:
            shown_charts.draw_for(chart["chart"], out)
        else:
            P.save_skill(coin, date, out)
    except HttpError as err:
        raise SystemExit(err.message if hasattr(err, "message") else str(err)) from None
    if chart:
        print(
            f"{len(out)} drawings for the chart he showed last ({chart.get('page') or coin}). They come onto it within seconds, or when he opens it."
        )
        return
    print(
        f"{len(out)} drawings on {coin} {date}. They show on his chart once the replay reaches each one."
    )


def cmd_clear(a):
    f = shown_chart(a)
    if f:
        shown_charts.draw_for(f["chart"], [])
        print(
            f"The skill's drawings of the chart he showed last ({f.get('page') or f['chart']}) are taken away."
        )
        return
    if a.shown:
        play = shown_charts.last()["play"]
        a.coin, a.date = play["coin"], play["date"]
    coin, date = day_named(a)
    P.save_skill(coin, date, [])
    print(f"The skill's drawings of {coin} {date} are taken away.")


def main(argv=None):
    ap = argparse.ArgumentParser(
        prog="playground.py",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("where")
    for name in ("draw", "clear"):
        p = sub.add_parser(name)
        if name == "draw":
            p.add_argument("file")
        p.add_argument("--shown", action="store_true")
        p.add_argument("--coin")
        p.add_argument("--date")
    a = ap.parse_args(argv)
    {"where": cmd_where, "draw": cmd_draw, "clear": cmd_clear}[a.cmd](a)


if __name__ == "__main__":
    main()
