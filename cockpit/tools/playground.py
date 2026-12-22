"""The skill's side of the day playground (server/day_playground.py). He watches a day on the chart and talks with Claude
outside the platform. This tool lets Claude see where he is and what he drew, and show its own reading on that day's chart.

  python cockpit/tools/playground.py where                 the day, the moment and the timeframe on his screen,
                                                          and his drawings of the day (a position read as entry, stop, target)
  python cockpit/tools/playground.py draw FILE [--coin C --date YYYY-MM-DD]
                                                          the skill's drawings of a day (his day on screen when not named):
                                                          FILE is {"drawings": [{tool, points: [{t, p}], text, at}]}, t and at
                                                          as "HH:MM" Berlin on that day or a minute in ms. Each drawing shows
                                                          once the replay reaches its `at` (its last point when not given)
  python cockpit/tools/playground.py clear [--coin C --date YYYY-MM-DD]   the skill's drawings of the day taken away

Tools: horzray (1 point), path (2 or more), rect (2 corners), fib (2), long and short (entry, stop, target). The page shows
the drawings within seconds, without a reload.
"""

import argparse
import datetime
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "server"))

import day_playground as P  # noqa: E402
import readable_days  # noqa: E402
from http_utils import HttpError  # noqa: E402

MIN = 60000


def clock(ms, date):
    """HH:MM Berlin of a moment, with its offset from the day's start (the day may not be the date of the moment)."""
    start = readable_days.midnight(date)
    mins = (ms - start) // MIN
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
    raise SystemExit(f"A time is HH:MM Berlin or a minute in ms, not {v!r}.")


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


def say_drawing(d, date):
    pts = d.get("points", [])
    t = d.get("tool")
    if t in ("long", "short") and len(pts) >= 3:
        e, s, g = pts[0]["p"], pts[1]["p"], pts[2]["p"]
        risk = abs(e - s)
        r = abs(g - e) / risk if risk else 0
        return f"{t} at {clock(pts[0]['t'], date)}: entry {e}, stop {s}, target {g} ({r:.2f}R)"
    where = ", ".join(f"{clock(p['t'], date)} at {p['p']}" for p in pts)
    text = (d.get("style") or {}).get("text") or d.get("text") or ""
    return f"{t}{' ' + repr(text) if text else ''}: {where}"


def cmd_where(_a):
    w = P.where()
    if not w:
        print("He has no day open in the playground yet.")
        return
    coin, date = w["coin"], w["date"]
    print(
        f"{coin}, {date} ({datetime.date.fromisoformat(date).strftime('%A')}), {w.get('tf') or '?'}, at {clock(w['moment'], date)} Berlin"
    )
    got = P.drawings(coin, w["from"])
    print(f"His drawings: {len(got['mine'])}")
    for d in got["mine"]:
        print("  " + say_drawing(d, date))
    print(f"The skill's drawings: {len(got['skill'])}")
    for d in got["skill"]:
        print(
            "  " + say_drawing(d, date) + f", shown from {clock(d.get('at', 0), date)}"
        )


def cmd_draw(a):
    coin, date = day_named(a)
    with open(a.file, encoding="utf-8") as f:
        raw = json.load(f)
    items = raw.get("drawings") if isinstance(raw, dict) else raw
    out = []
    for i, d in enumerate(items or []):
        pts = [
            {"t": moment(p["t"], date), "p": float(p["p"])} for p in d.get("points", [])
        ]
        style = dict(d.get("style") or {})
        if d.get("text"):
            style["text"] = str(d["text"])[:80]
        at = (
            moment(d["at"], date)
            if d.get("at") is not None
            else max((p["t"] for p in pts), default=0)
        )
        out.append(
            {
                "id": f"skill-{i + 1}",
                "tool": d.get("tool"),
                "points": pts,
                "style": style,
                "template": None,
                "at": at,
                "locked": True,
            }
        )
    try:
        P.save_skill(coin, date, out)
    except HttpError as err:
        raise SystemExit(err.message if hasattr(err, "message") else str(err)) from None
    print(
        f"{len(out)} drawings on {coin} {date}. They show on his chart once the replay reaches each one."
    )


def cmd_clear(a):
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
        p.add_argument("--coin")
        p.add_argument("--date")
    a = ap.parse_args(argv)
    {"where": cmd_where, "draw": cmd_draw, "clear": cmd_clear}[a.cmd](a)


if __name__ == "__main__":
    main()
