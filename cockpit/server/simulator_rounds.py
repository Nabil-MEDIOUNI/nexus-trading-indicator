"""The dealer of the Simulator's days (docs/simulator.md "The days", docs/simulator.md).

A course deals a round: a readable date of one of the markets (readable_days.py), before its sealed months, a weekday unless
it deals weekends, never a date seen (on any market: the same date tells the same story everywhere), never from its watched
live date on. The draw is seeded by the course and the request's key, so a retry deals the same day. What the course hides
(the market, the date) never leaves the server while the round is blind."""

import calendar
import functools
import hashlib
import math
import os
import re

import clock

import data_home
import drawing_changes
import markets
import readable_days

H = 3600000
M = 60000


def day_from(c):
    """The Berlin hour a simulation's days start at: 0 since the day is the whole Berlin day (docs/simulator-design.md,
    decision 39), 7 for a simulation made before that, whose settings hold no hour."""
    return c["config"]["days"].get("day_from", 7)


@functools.lru_cache(maxsize=65536)
def whole_day(date):
    """True when the Berlin day has 24 hours: false on the two Sundays a year the clock changes."""
    return (
        readable_days.midnight(readable_days.next_date(date))
        - readable_days.midnight(date)
        == 24 * H
    )


def day_bounds(date, hour):
    """A dealt day's first moment (`hour`:00 Berlin) and last (23:59 Berlin). The hour takes the offset in force then: the
    clocks change at 01:00 UTC, so on the change days the night is 23 or 25 hours long (a fresh review, 2026-11-21)."""
    y, m, d = (int(x) for x in date.split("-"))
    seven = calendar.timegm((y, m, d, hour, 0, 0)) * 1000
    start = seven - readable_days.reviews_clock.berlin_offset_hours(seven) * H
    return start, readable_days.midnight(readable_days.next_date(date)) - M


# ---- blind times (docs/simulator.md, Blind times)
# Every time of a round leaves the server moved by its shift, a whole number of weeks back into the shown years, and comes in
# with the shift taken off. The events, the facts, the minutes and the player keep the true times: the shift moves the labels,
# never which candle closed by the moment. The shown years are in the past: the chart never reads a time after the real now
# (web/nexus-chart.js). From 1996 on Berlin keeps the EU rule the browser's own clock applies, and New York is read by the
# rule (reviews_clock, engine/market.js) in every year, so the page works out the same sessions on a shown day as on its
# true day.
DAY = 24 * H
WEEK = 7 * DAY
SHOWN_FROM, SHOWN_TO = (1996, 1, 1), (2005, 12, 31)  # never a year the history holds
SHOWN_BEFORE, SHOWN_AFTER = (
    120,
    57,
)  # the days around a round whose clocks must match: the chart's history before, a position's 8 weeks after


@functools.lru_cache(maxsize=32768)
def _clocks(day):
    """(Berlin's offset, New York's offset) at noon UTC of a UTC day (days since 1970). Both clocks change on a Sunday at
    a fixed UTC hour, so two days with the same offsets at noon have them at every hour."""
    noon = day * DAY + 12 * H
    clock = readable_days.reviews_clock
    return clock.berlin_offset_hours(noon), clock.ny_offset_hours(noon)


def _day_of(ymd):
    return calendar.timegm((*ymd, 0, 0, 0)) // 86400


@functools.lru_cache(maxsize=1)
def _shown_clocks():
    """(the first shown UTC day, the clocks of every shown day in order)."""
    lo, hi = _day_of(SHOWN_FROM), _day_of(SHOWN_TO)
    return lo, [_clocks(d) for d in range(lo, hi + 1)]


@functools.lru_cache(maxsize=4096)
def shifts(date, before=SHOWN_BEFORE, after=SHOWN_AFTER):
    """Every shift (ms, a whole number of weeks back) that shows a true Berlin date inside the shown years with the same
    clocks on each day from `before` days before it to `after` days after it: the same weekday, the same Berlin offset and
    the same New York offset, so every session lands on the same Berlin hour."""
    lo, shown = _shown_clocks()
    real = _day_of(tuple(int(x) for x in date.split("-")))
    before += 1  # the day before the stretch too: its night runs into the stretch's first day until 01:00 UTC
    want = [_clocks(real + i) for i in range(-before, after + 1)]
    out = []
    for k in range((lo + before - real) // 7, (lo + len(shown) - real) // 7 + 1):
        first = (
            real + 7 * k - before - lo
        )  # the stretch's first day, as an index of the shown days
        if (
            0 <= first
            and first + len(want) <= len(shown)
            and shown[first : first + len(want)] == want
        ):
            out.append(k * WEEK)
    return tuple(out)


def shift_of(cid, rid, date):
    """The round's shift in ms: one of its date's shifts, picked from the course and the round's id, so it never changes.
    Kept on the server only. The day alone when no shift fits the whole stretch (no date of the history has none)."""
    choices = shifts(date) or shifts(date, 1, 1)
    seed = int(hashlib.sha256(f"{cid}|{rid}|shift".encode("utf-8")).hexdigest(), 16)
    return choices[seed % len(choices)]


def shift(c, rid):
    """The shift of a course's round."""
    return shift_of(c["id"], rid, c["rounds"][rid]["date"])


def moved_drawing(d, by):
    """A copy of a drawing with its moment and its points' times moved by `by` ms (the shift out, minus the shift in)."""
    out = dict(d)
    out["points"] = [dict(p, t=p["t"] + by) for p in d.get("points") or []]
    if isinstance(d.get("at"), int) and not isinstance(d.get("at"), bool):
        out["at"] = d["at"] + by
    return out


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
    """The day's position placed at a moment, or None. The newest when he cancelled a plan and placed another at the
    same moment: the earlier one is over."""
    for p in reversed(r.get("positions") or []):
        if p["at"] == at:
            return p
    return None


def position_of(r, d):
    """The position an event is about: by its id when the event names it, else by the moment it was placed at (an
    event written before a position had an id of its own)."""
    if d.get("id") is not None:
        return next((p for p in r.get("positions") or [] if p["id"] == d["id"]), None)
    return position_at(r, d.get("at"))


DRAWING_TOOLS = drawing_changes.DRAWING_TOOLS  # the chart's own, all of them
DRAWING_TFS = (
    "1m",
    "5m",
    "15m",
    "1h",
    "4h",
    "1d",
    "1w",
    "1M",
)  # the timeframes a drawing is made on (the course's chart)


def drawings_of(drawings):
    """His drawings on a day as kept: (the list, problems). At most 500, each a known tool with 1 to 200 points of a time and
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
            and 1 <= len(pts) <= 200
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
                # own: a position's width he set himself
                "points": [
                    {
                        "t": p["t"],
                        "p": p["p"],
                        **({"own": True} if p.get("own") else {}),
                    }
                    for p in pts
                ],
                "style": d.get("style", {}),
                **(
                    {"template": d["template"]}
                    if isinstance(d.get("template"), str)
                    else {}
                ),
                **({"locked": True} if d.get("locked") is True else {}),
                # hidden, the pane it was drawn in (the RSI's values are not prices) and the timeframes it shows on
                **({"hidden": True} if d.get("hidden") is True else {}),
                **({"pane": "rsi"} if d.get("pane") == "rsi" else {}),
                **(
                    {"vis": {k: v for k, v in d["vis"].items() if k in DRAWING_TFS}}
                    if isinstance(d.get("vis"), dict)
                    and all(isinstance(v, bool) for v in d["vis"].values())
                    else {}
                ),
                **({"tf": d["tf"]} if "tf" in d else {}),
                **({"at": d["at"]} if "at" in d else {}),
                # drawn in the room ahead of the day's moment (seen), and what a run of selected candles holds (run)
                **({"seen": d["seen"]} if _num(d.get("seen")) else {}),
                **(
                    {"run": {k: d["run"][k] for k in ("n", "last", "o", "c")}}
                    if isinstance(d.get("run"), dict)
                    and all(_num(d["run"].get(k)) for k in ("n", "last", "o", "c"))
                    else {}
                ),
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


def closed_day(r):
    """A day he ended or set aside: nothing on it moves any more."""
    return r.get("status") in ("done", "set aside")


def spread(c):
    """How the days he ended are spread: by year and by weekday, over how many markets, and how many he passed.
    `only_passes` says every one of them was a pass: there is no trade to learn from yet. Never a market's name or a date: a day still open would be named by them."""
    years, weekdays, markets, passed = {}, {}, set(), 0
    names = [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
    ]
    for r in (c.get("rounds") or {}).values():
        if r.get("status") != "done":
            continue  # still being traded, at its last minute and not ended, or set aside
        y, m, d = (int(x) for x in r["date"].split("-"))
        years[str(y)] = years.get(str(y), 0) + 1
        day = names[calendar.weekday(y, m, d)]
        weekdays[day] = weekdays.get(day, 0) + 1
        markets.add(r["coin"])
        passed += 1 if r.get("pass") else 0
    done = sum(years.values())
    return {
        "years": years,
        "weekdays": weekdays,
        "markets": len(markets),
        "passed": passed,
        "only_passes": done > 0 and passed == done,
    }


def open_position(c):
    """(round id, position) of the course's position still open, or None: one at a time, over every day."""
    for rid, r in (c.get("rounds") or {}).items():
        for p in r.get("positions") or []:
            if not p.get("closed"):
                return rid, p
    return None


def filled_r(p):
    """The target's R from the fill, or None before the fill or when the fill is beyond the stop or the target. A plan is
    sized on its typed entry and stop, so its R is on that risk, as play_strict measures the result (a plan that gapped to
    near its stop is not a target of tens of R). A position placed at the price is sized on its fill."""
    if "fill" not in p:
        return None
    side = 1 if p["side"] == "long" else -1
    risk, reward = side * (p["fill"] - p["stop"]), side * (p["target"] - p["fill"])
    sized = side * (p["entry"] - p["stop"]) if p.get("plan") else risk
    return round(reward / sized, 2) if risk > 0 and reward > 0 and sized > 0 else None


def shown_price(c, p, v):
    """A price as the page shows it: on the day's scale (its open reads 100) when the course hides prices."""
    return (
        round(v * 100 / p["base"], 8)
        if c["config"]["blindness"]["prices_as_percent"]
        else v
    )


KINDS = (
    "blind",
    "window",
)  # a random unseen day, or a window of his confirmed idea (PLAN.md Chapter 4)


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
    return readable_days.date_of(clock.now_ms())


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


AFTER_HISTORY = "The days are counted once the history is in."


def days_state(coins=None):
    """Whether a day can be dealt from these markets (every market by default), and when not, why, in one true sentence
    from where the history stands (history_state.py, the status panel's history row):
      ready      every market is counted: a day can be dealt
      absent     the history is not on this computer yet (it says how the first load starts)
      loading    the first load runs: its step, the markets done, the market in work, a time left from a measured pace
      stopped    the first load stopped, with its reason
      counting   the history is in and the first count of the readable days runs: how many markets it counted
      off        a test server that reads no history (NEXUS_HISTORY=0): its days come from the index it was given
    2026-12-08 (PLATFORM-READY.md Part 9): the deal said "Try again in a minute" whatever stood in the way, and with no
    history a minute changes nothing."""
    coins = list(coins or markets.COINS)
    path, total = INDEX(), len(coins)
    if readable_days.ready(path, coins):
        return {
            "ready": True,
            "state": "ready",
            "text": "",
            "counted": total,
            "total": total,
        }
    counted = readable_days.progress(path, coins)
    import market_candles

    h = market_candles.history_status()
    st = h.get("state")
    if st in ("absent", "loading", "stopped"):
        text = f"{h['text']} {AFTER_HISTORY}"
    elif st == "off":
        text = h["text"]
    else:  # behind or current: the candles are in, the count runs (live_runner.HistoryWork.days)
        st = "counting"
        text = f"Counting the past days: {counted} of {total} markets. A day can be dealt when the count ends."
    return {
        "ready": False,
        "state": st,
        "text": text,
        "counted": counted,
        "total": total,
    }


def draw(c, key, seen=()):
    """The (market, date) a deal with this key gives the course, or None when no day is left. A day is dealt from every
    market of the list. `seen`: the dates seen in every course (the trader is one person)."""
    choices, seed = candidates(c, key, seen)
    return choices[seed % len(choices)] if choices else None


def in_study(date):
    """The whole Berlin day of a date inside Study (server/history_split.py)."""
    import history_split

    start = readable_days.midnight(date)
    return history_split.in_part(
        "study", start, readable_days.midnight(readable_days.next_date(date))
    )


def candidates(c, key, seen=()):
    """(every (market, date) a deal may give, the deal's seed): the seed picks the plain draw, choices[seed % len]."""
    path = INDEX()
    cfg = c["config"]
    coins = list(
        c.get("markets") or markets.COINS
    )  # its own markets (one made before: every market)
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
    # a day when the clock changes is never dealt: its 23 or 25 hours would give the date away (a Sunday, so this
    # only bites when weekends are dealt)
    # Study only: a blind day is a day he decides on, and only Study days are shown to him (PLAN.md Chapter 2, the split).
    # The whole Berlin day, from its midnight to the next, inside Study
    choices = [
        (coin, d)
        for coin in sorted(by_coin)
        for d in by_coin[coin]
        if (not cfg["days"]["weekends"] or whole_day(d)) and in_study(d)
    ]
    seed = int(hashlib.sha256(f"{c['id']}|{key}".encode("utf-8")).hexdigest(), 16)
    return choices, seed


def view(c, rid, r):
    """A round as the page may see it: never the market or the date while the course hides them."""
    blind = c["config"]["blindness"]
    s = shift(
        c, rid
    )  # every time of the day as shown: never its true date (Blind times)
    out = {
        "id": rid,
        "v": c.get(
            "version"
        ),  # the simulation's last event: the page keeps the newest answer of two that cross
        "n": r.get("n"),  # Day N
        "kind": r["kind"],
        "idea": r.get(
            "idea"
        ),  # a window round: the idea it is a window of (PLAN.md Chapter 4)
        "status": r.get("status", "open"),
        "dealt_at": r[
            "at"
        ],  # when he dealt it, on his own clock: not a time of the day
        "start": r["start"]
        + s,  # the day's first moment: 00:00 Berlin, or 07:00 on a simulation made before
        "moment": r["moment"] + s,
        "end": r["end"] + s,
        # his positions, on the chart's scale: the day's open price never leaves the server
        "positions": [
            {
                "id": p["id"],
                "grade": p.get(
                    "grade"
                ),  # his grade, given when he placed it, before its result
                "submitted": bool(
                    p.get("submitted")
                ),  # finished: the next trade of the day can open
                "at": p["at"] + s,
                "side": p["side"],
                # a plan waits for the price to trade through its entry. Without one the entry is the price it was placed at
                "plan": bool(p.get("plan")),
                "from": p.get("from", p["at"])
                + s,  # the moment the plan stands from: its placement, or its last change
                "earlier": [
                    {
                        "entry": shown_price(c, p, x["entry"]),
                        "stop": shown_price(c, p, x["stop"]),
                        "target": shown_price(c, p, x["target"]),
                        "from": x["from"] + s,
                    }
                    for x in p.get("earlier") or []
                ],
                "entry": shown_price(c, p, p["entry"]),
                "stop": shown_price(c, p, p["stop"]),
                "target": shown_price(c, p, p["target"]),
                "target_r": round(
                    abs(p["target"] - p["entry"]) / abs(p["entry"] - p["stop"]), 2
                ),
                # what it filled at (the open of the minute after it was placed, as the strict player fills) and the
                # target's R from that fill, once that minute has closed. The result's R is from the fill, on the risk
                # the position was sized on (a plan's typed entry to its stop)
                "fill": shown_price(c, p, p["fill"]) if "fill" in p else None,
                "filled_at": p["filled_at"] + s if "filled_at" in p else None,
                "filled_r": filled_r(p),
                "lesson": p.get("lesson"),  # the talk of the position with Claude
                # what he said about it later, in the talk of a later trade: review, never a reason
                "review": p.get("review") or [],
                # the six parts kept from its story (Kept from this day), with the earlier ones, and the setup it points to
                "kept": {
                    "parts": p["kept"]["parts"],
                    "by": p["kept"]["by"],
                    "at": p["kept"]["at"],
                    "earlier": p.get("kept_earlier") or [],
                }
                if p.get("kept")
                else None,
                "setup": p.get("setup"),
                # its result once the day has passed its exit, never before. How far it was played stays on the server
                "result": {
                    k: v + s if k == "closed_at" else v
                    for k, v in p["closed"].items()
                    if k != "ran_to"
                }
                if p.get("closed")
                else None,
            }
            for p in r.get("positions") or []
        ],
        # his drawings on the day, as he left them, at the shown times
        "drawings": [moved_drawing(d, s) for d in r.get("drawings") or []],
        "talk": r.get("talk"),  # the day's own talk with Claude
        # his whys as claims, each with the engine's value at its minute: directions, percent and R, never a price
        "whys": [{**w, "at": w["at"] + s} for w in r.get("whys") or []],
        # trades he noticed afterwards: kept, never counted
        "notes": [{**n, "at": n["at"] + s} for n in r.get("notes") or []],
        # the timeframes he opened, in order
        "looked": [{**x, "at": x["at"] + s} for x in r.get("looked") or []],
        "pass": r.get("pass"),  # an ended day with no plan made, and why
        "why": r.get("why"),
        "earlier": r.get("earlier")
        or [],  # the day as it was saved before he edited it
    }
    # the market and the date stay hidden until the day is done: he ended it (a day set aside never names them)
    done = r.get("status") == "done"
    if done or not blind["coin_hidden"]:
        out["coin"] = r["coin"]
    if done or not blind["date_hidden"]:
        out["date"] = r["date"]
    # a market added after the freeze: said once the day is done, never while it would hint at its market
    if r.get("added_later") and (done or not blind["coin_hidden"]):
        out["added_later"] = True
    return out
