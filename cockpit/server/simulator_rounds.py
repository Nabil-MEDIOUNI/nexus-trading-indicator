"""The dealer of the Simulator's days (docs/simulator-level1-plan.md step 1, docs/simulator.md "The days").

A locked game deals a round: a readable date of one of its learning markets (readable_days.py), before its sealed months, a
weekday unless it deals weekends, never a date it has seen (on any market: the same date tells the same story everywhere),
never from its watched live date on. The draw is seeded by the game and the request's key, so a retry deals the same day.
What the game hides (the market, the date) never leaves the server while the round is blind."""

import calendar
import hashlib
import time

import data_home
import readable_days

KINDS = ("blind",)  # practice, repeat and exam come with the levels that use them


def INDEX():
    """Where the readable days' index is kept (built from the history by the history keeper)."""
    return data_home.data_home("readable-days.sqlite")


def TODAY():
    """Today's Berlin date: the sealed months count back from it."""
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
    }
    if not blind["coin_hidden"]:
        out["coin"] = r["coin"]
    if not blind["date_hidden"]:
        out["date"] = r["date"]
    return out
