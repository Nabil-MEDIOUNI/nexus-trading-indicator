"""The dealer of the Simulator's days (docs/simulator.md "The days", docs/simulator-teach-plan.md).

A course deals a round: a readable date of one of the markets (readable_days.py), before its sealed months, a weekday unless
it deals weekends, never a date seen (on any market: the same date tells the same story everywhere), never from its watched
live date on. The draw is seeded by the course and the request's key, so a retry deals the same day. What the course hides
(the market, the date) never leaves the server while the round is blind."""

import calendar
import hashlib
import math
import os
import re
import time

import data_home
import markets
import readable_days

H = 3600000
M = 60000


def day_bounds(date):
    """A dealt day's first moment (07:00 Berlin) and last (23:59 Berlin). 07:00 takes the offset in force at that hour: the
    clocks change at 01:00 UTC, so on the change days the night is 23 or 25 hours long (a fresh review, 2026-11-21)."""
    y, m, d = (int(x) for x in date.split("-"))
    seven = calendar.timegm((y, m, d, 7, 0, 0)) * 1000
    start = seven - readable_days.reviews_clock.berlin_offset_hours(seven) * H
    return start, readable_days.midnight(readable_days.next_date(date)) - M


# the checkpoints on the New York clock the sessions are anchored to, in the day's order (web/killzones.js, the twin)
CHECKPOINTS = (
    ("london", (2, 0)),
    ("after_london", (5, 0)),
    ("ny_am", (9, 30)),
    ("ny_midday", (11, 0)),
    ("ny_pm", (13, 30)),
)


def checkpoints(date, keys):
    """[(key, ms)] of the course's checkpoints on a Berlin date, in the day's order. As the page's killzones.js: the New York
    offset at noon UTC of the date, and on a day New York changes its clock, the offset at the edge itself decides."""
    clock = readable_days.reviews_clock
    y, m, d = (int(x) for x in date.split("-"))
    off = clock.ny_offset_hours(calendar.timegm((y, m, d, 12, 0, 0)) * 1000)
    out = []
    for key, (h, mi) in CHECKPOINTS:
        if key not in keys:
            continue
        guess = calendar.timegm((y, m, d, h + off, mi, 0)) * 1000
        at = clock.ny_offset_hours(guess)
        out.append(
            (
                key,
                guess
                if at == off
                else calendar.timegm((y, m, d, h + at, mi, 0)) * 1000,
            )
        )
    return out


POSITION_SIDES = ("long", "short")


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def position_at(r, at):
    """The day's position placed at a moment, or None."""
    for p in r.get("positions") or []:
        if p["at"] == at:
            return p
    return None


DRAWING_TOOLS = ("horzray", "path", "rect", "fib", "long", "short", "measure")
DRAWING_TFS = (
    "1m",
    "5m",
    "15m",
    "1h",
    "4h",
    "1d",
    "1w",
)  # the timeframes a drawing is made on (the course's chart)


def drawings_of(drawings):
    """His drawings on a day as kept: (the list, problems). At most 500, each a known tool with 1 to 50 points of a time and
    a price above zero, an id no other drawing of the list has and a style of at most 4000 characters as JSON, and when the
    page sends them the timeframe it was drawn on (tf) and the day's moment it was first saved at (at, ms). Facts only:
    never what he drew."""
    import json

    if not isinstance(drawings, list) or len(drawings) > 500:
        return None, [
            {"pointer": "/drawings", "detail": "a list of at most 500 drawings"}
        ]
    kept, ids = [], set()
    for i, d in enumerate(drawings):
        pts = d.get("points") if isinstance(d, dict) else None
        ok = (
            isinstance(d, dict)
            and isinstance(d.get("id"), str)
            and 1 <= len(d["id"]) <= 64
            and d.get("tool") in DRAWING_TOOLS
            and isinstance(pts, list)
            and 1 <= len(pts) <= 50
            and all(
                isinstance(p, dict)
                and isinstance(p.get("t"), (int, float))
                and not isinstance(p.get("t"), bool)
                and _num(p.get("p"))
                and p["p"] > 0
                for p in pts
            )
            and isinstance(d.get("style", {}), dict)
            and len(json.dumps(d.get("style", {}))) <= 4000
            and d.get("tf", "1m") in DRAWING_TFS
            and (
                "at" not in d
                or (
                    isinstance(d["at"], int)
                    and not isinstance(d["at"], bool)
                    and 0 < d["at"] < 10**14
                )
            )
        )
        if not ok:
            return None, [
                {
                    "pointer": f"/drawings/{i}",
                    "detail": "a drawing of a known tool with its points, each price above zero",
                }
            ]
        if d["id"] in ids:
            return None, [
                {
                    "pointer": f"/drawings/{i}/id",
                    "detail": "an id no other drawing of the day has",
                }
            ]
        ids.add(d["id"])
        kept.append(
            {
                "id": d["id"],
                "tool": d["tool"],
                "points": [{"t": p["t"], "p": p["p"]} for p in pts],
                "style": d.get("style", {}),
                **(
                    {"template": d["template"]}
                    if isinstance(d.get("template"), str)
                    else {}
                ),
                **({"locked": True} if d.get("locked") is True else {}),
                **({"tf": d["tf"]} if "tf" in d else {}),
                **({"at": d["at"]} if "at" in d else {}),
            }
        )
    return kept, []


def position_problems(side, entry, stop, target, tick=None):
    """What is wrong with a position, as [{"pointer", "detail"}], in the market's prices: one check for the API and the fold
    With no entry, only the side and the two values. With the entry and the market's
    tick (read from its minutes), the whole check. Facts only, never a limit of his own: prices above zero, the stop on the
    losing side and the target on the winning side, each at least a tick from the entry (a fresh review, B1: a stop given at
    the entry came back off by a hair for one base in ten)."""
    bad = []
    if side not in POSITION_SIDES:
        bad.append({"pointer": "/side", "detail": "long or short"})
    if not _num(stop) or stop <= 0:
        bad.append({"pointer": "/stop", "detail": "the stop, a price above zero"})
    if not _num(target) or target <= 0:
        bad.append({"pointer": "/target", "detail": "the target, a price above zero"})
    if bad or entry is None:
        return bad
    if not _num(entry) or entry <= 0 or not _num(tick) or tick <= 0:
        return [
            {"pointer": "/entry", "detail": "no price to enter at"}
        ]  # never from the API: a hand edit (B2)
    least = tick * 0.98  # a tick, less the float noise position_result allows (EPS)
    down, up = (stop, target) if side == "long" else (target, stop)
    if not entry - down >= least:
        bad.append(
            {
                "pointer": "/stop" if side == "long" else "/target",
                "detail": f"a {side}'s {'stop' if side == 'long' else 'target'} is at least a tick under the entry",
            }
        )
    if not up - entry >= least:
        bad.append(
            {
                "pointer": "/target" if side == "long" else "/stop",
                "detail": f"a {side}'s {'target' if side == 'long' else 'stop'} is at least a tick above the entry",
            }
        )
    return bad


def open_position(c):
    """(round id, position) of the course's position still open, or None: one at a time, over every day."""
    for rid, r in (c.get("rounds") or {}).items():
        for p in r.get("positions") or []:
            if not p.get("closed"):
                return rid, p
    return None


def filled_r(p):
    """The target's R from the fill, or None before the fill or when the fill is beyond the stop or the target."""
    if "fill" not in p:
        return None
    side = 1 if p["side"] == "long" else -1
    risk, reward = side * (p["fill"] - p["stop"]), side * (p["target"] - p["fill"])
    return round(reward / risk, 2) if risk > 0 and reward > 0 else None


def shown_price(c, p, v):
    """A price as the page shows it: on the day's scale (its open reads 100) when the course hides prices."""
    return (
        round(v * 100 / p["base"], 8)
        if c["config"]["blindness"]["prices_as_percent"]
        else v
    )


KINDS = ("blind",)


def INDEX():
    """Where the readable days' index is kept (built from the history by the history keeper). NEXUS_READABLE_INDEX moves it:
    each test server keeps its own, never the machine's."""
    return os.environ.get("NEXUS_READABLE_INDEX") or data_home.data_home(
        "readable-days.sqlite"
    )


def TODAY():
    """Today's Berlin date: the sealed months count back from it. NEXUS_TODAY sets it for a test server (as the page's ?asof)."""
    fake = os.environ.get("NEXUS_TODAY", "")
    # only a test server (its own data folder) may set it, and only as a date: the trader's server never freezes its sealed months
    if (
        fake
        and os.environ.get("NEXUS_JOURNAL_DIR")
        and re.fullmatch(r"\d{4}-\d{2}-\d{2}", fake)
    ):
        return fake
    return readable_days.date_of(int(time.time() * 1000))


def sealed_from(today, months):
    """The first sealed Berlin date: the same day of the month, `months` before today (the end of a shorter month when it
    has no such day)."""
    y, m, d = (int(x) for x in today.split("-"))
    m -= months
    while m < 1:
        m, y = m + 12, y - 1
    d = min(d, calendar.monthrange(y, m)[1])
    return f"{y:04d}-{m:02d}-{d:02d}"


class NotReady(Exception):
    """The readable days' index is not there yet."""


def draw(c, key, seen=()):
    """The (market, date) a deal with this key gives the course, or None when no day is left. A day is dealt from every
    market of the list. `seen`: the dates seen in every course (the trader is one person)."""
    choices, seed = candidates(c, key, seen)
    return choices[seed % len(choices)] if choices else None


def candidates(c, key, seen=()):
    """(every (market, date) a deal may give, the deal's seed): the seed picks the plain draw, choices[seed % len]."""
    path = INDEX()
    cfg = c["config"]
    coins = list(markets.COINS)
    if not readable_days.ready(path, coins):
        raise NotReady(
            path
        )  # the first count still runs: a deal now would draw from a part, or find nothing
    seen = set(seen) | set(c.get("seen") or {})
    live = cfg["days"].get("watched_live_from")
    before = sealed_from(TODAY(), cfg["days"]["sealed_months"])
    if live and live < before:
        before = live  # from the date he watched live on, nothing is dealt blind
    by_coin = readable_days.pool(
        path,
        sorted(coins),
        pct=cfg["days"]["readable_pct"],
        before=before,
        weekends=cfg["days"]["weekends"],
        seen=seen,
    )
    choices = [(coin, d) for coin in sorted(by_coin) for d in by_coin[coin]]
    seed = int(hashlib.sha256(f"{c['id']}|{key}".encode("utf-8")).hexdigest(), 16)
    return choices, seed


def view(c, rid, r):
    """A round as the page may see it: never the market or the date while the course hides them."""
    blind = c["config"]["blindness"]
    out = {
        "id": rid,
        "kind": r["kind"],
        "status": r.get("status", "open"),
        "dealt_at": r["at"],
        "moment": r["moment"],  # true times: the page never shows their date
        "end": r["end"],
        # his positions, on the chart's scale: the day's open price never leaves the server
        "positions": [
            {
                "at": p["at"],
                "side": p["side"],
                "entry": shown_price(c, p, p["entry"]),
                "stop": shown_price(c, p, p["stop"]),
                "target": shown_price(c, p, p["target"]),
                "target_r": round(
                    abs(p["target"] - p["entry"]) / abs(p["entry"] - p["stop"]), 2
                ),
                # what it filled at (the open of the minute after it was placed, as the strict player fills) and the
                # target's R from that fill, once that minute has closed. The result's R is measured from the fill
                "fill": shown_price(c, p, p["fill"]) if "fill" in p else None,
                "filled_r": filled_r(p),
                "lesson": p.get("lesson"),  # the talk of the position with Claude
                # its result once the day has passed its exit, never before. How far it was played stays on the server
                "result": {k: v for k, v in p["closed"].items() if k != "ran_to"}
                if p.get("closed")
                else None,
            }
            for p in r.get("positions") or []
        ],
        "drawings": r.get("drawings") or [],  # his drawings on the day, as he left them
        "talk": r.get("talk"),  # the day's own talk with Claude
    }
    if not blind["coin_hidden"]:
        out["coin"] = r["coin"]
    if not blind["date_hidden"]:
        out["date"] = r["date"]
    return out
