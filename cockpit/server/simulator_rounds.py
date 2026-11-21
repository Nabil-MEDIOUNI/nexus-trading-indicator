"""The dealer of the Simulator's days (docs/simulator-level1-plan.md step 1, docs/simulator.md "The days").

A locked game deals a round: a readable date of one of its learning markets (readable_days.py), before its sealed months, a
weekday unless it deals weekends, never a date it has seen (on any market: the same date tells the same story everywhere),
never from its watched live date on. The draw is seeded by the game and the request's key, so a retry deals the same day.
What the game hides (the market, the date) never leaves the server while the round is blind."""

import calendar
import hashlib
import os
import re
import time

import data_home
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


# level 1's units: one tool each, as the entry read (engine/entry-state.js) states it (docs/simulator-level1-plan.md step 4)
UNITS = ("structure", "choch_bos", "ema", "fvg", "liquidity", "volume")
EXAM_READS = 20  # a unit is judged on its last 20 readings on blind days


EXAM_DAYS = 5  # from at least five dealt days: the tools are learned on unseen days, never on one or two


def unit_passes(marks, facts_pct):
    """True when the last EXAM_READS marks ([verdict, round]) hold at least facts_pct percent right and come from at least
    EXAM_DAYS rounds (a fresh review, 2026-11-21: twenty marks could come from one checkpoint's timeframes)."""
    last = marks[-EXAM_READS:]
    return (
        len(last) >= EXAM_READS
        and len({m[1] for m in last}) >= EXAM_DAYS
        and sum(1 for m in last if m[0] == "right") * 100 >= facts_pct * len(last)
    )


KINDS = ("blind",)  # practice, repeat and exam come with the levels that use them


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


def draw(g, key, seen=()):
    """The (market, date) a deal with this key gives the game, or None when no day is left. `seen`: the dates seen in every
    game (the trader is one person)."""
    path = INDEX()
    c = g["config"]
    if not readable_days.ready(path, c["markets"]["learning"]):
        raise NotReady(
            path
        )  # the first count still runs: a deal now would draw from a part, or find nothing
    seen = set(seen) | set(g.get("seen") or {})
    live = c["days"].get("watched_live_from")
    before = sealed_from(TODAY(), c["days"]["sealed_months"])
    if live and live < before:
        before = live  # from the date he watched live on, nothing is dealt blind
    by_coin = readable_days.pool(
        path,
        sorted(c["markets"]["learning"]),
        pct=c["days"]["readable_pct"],
        before=before,
        weekends=c["days"]["weekends"],
        seen=seen,
    )
    choices = [(coin, d) for coin in sorted(by_coin) for d in by_coin[coin]]
    if not choices:
        return None
    seed = int(hashlib.sha256(f"{g['id']}|{key}".encode("utf-8")).hexdigest(), 16)
    return choices[seed % len(choices)]


def view(g, rid, r):
    """A round as the page may see it: never the market or the date while the game hides them."""
    blind = g["config"]["blindness"]
    out = {
        "id": rid,
        "kind": r["kind"],
        "status": r.get("status", "open"),
        "dealt_at": r["at"],
        "moment": r[
            "moment"
        ],  # true times: the page never shows their date (the plan, step 2)
        "end": r["end"],
        # the units marked at this moment, by timeframe: a reload shows them done (the reading's words stay on the server)
        "marked": sorted(
            {
                f"{x['unit']}@{x['tf']}"
                for x in r.get("reads") or []
                if x["at"] == r["moment"]
            }
        ),
    }
    if not blind["coin_hidden"]:
        out["coin"] = r["coin"]
    if not blind["date_hidden"]:
        out["date"] = r["date"]
    return out
