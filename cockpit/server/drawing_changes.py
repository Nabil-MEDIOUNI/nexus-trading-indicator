"""What one page changed of a set of drawings, merged into what is kept: every store of drawings goes through here (a coin's,
chart_drawings.py, a playground day's, day_playground.py, a review's, reviews_store.py, a Simulator day's,
simulator_courses.py).

A page sends put (added or changed, by id), drop (the ids taken away) and ages (the milliseconds since he made each change, by
id). Ages and never clock times, so two computers whose clocks differ still agree on what came first.

Each id taken away is remembered with its time. A page that was away sends what it kept later, and a drawing deleted elsewhere
meanwhile came back with it (22 Dec 2026). A change older than the delete changes nothing now, and a change of a drawing deleted
elsewhere never brings it back either: a second tab still showed it, he moved the ghost, and it was there for good. Only the
undo of a delete does. The page names those (back, a list of ids), and one older than a later delete changes nothing.
A page of before sends no ages and no back: its changes count as made now, and one made after the delete puts it back."""

import math

# Every drawing tool of the chart (web/draw-tools.js, web/draw-shapes.js): the one list each store reads. The second line is
# the chart as a canvas (22 Dec 2026)
DRAWING_TOOLS = frozenset(
    "horzray path rect fib long short measure "
    "trend arrow hline vline cross ellipse brush highlight text note number prange drange select".split()
)

KEEP_MS = 180 * 86400000  # a delete is remembered this long
KEEP_MOST = 5000  # and at most this many of them in one set, the newest


class BadChange(ValueError):
    """Changes that cannot be read, said in words the page can show."""


def own_ids(drawings):
    """Each drawing has an id of its own: one without, or one that repeats another's, gets the next free one."""
    seen = set()
    for i, d in enumerate(drawings):
        if not isinstance(d, dict):
            continue
        name = d.get("id")
        if not isinstance(name, str) or not name:
            name = f"{d.get('tool')}-{i}"
        base, k = name, 2
        while name in seen:
            name, k = f"{base}~{k}", k + 1
        d["id"] = name
        seen.add(name)
    return drawings


def _number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def read(body):
    """(put, drop, ages, back) of a page's request, or BadChange."""
    put, drop, ages = body.get("put"), body.get("drop"), body.get("ages")
    back = body.get("back")
    put, drop = [] if put is None else put, [] if drop is None else drop
    ages = {} if ages is None else ages
    if not isinstance(put, list) or not isinstance(drop, list):
        raise BadChange("put and drop must be lists.")
    if not all(
        isinstance(d, dict) and isinstance(d.get("id"), str) and d["id"] for d in put
    ):
        raise BadChange("A drawing needs its id.")
    if not all(isinstance(x, str) and x for x in drop):
        raise BadChange("drop must be a list of ids.")
    if not isinstance(ages, dict) or not all(
        _number(v) and v >= 0 for v in ages.values()
    ):
        raise BadChange("ages must be the milliseconds since each change, by id.")
    if back is not None and (
        not isinstance(back, list) or not all(isinstance(x, str) and x for x in back)
    ):
        raise BadChange("back must be a list of ids.")
    return put, drop, ages, back


def pruned(dropped, now):
    """The deletes still remembered: {id: when, ms}."""
    if not isinstance(dropped, dict):
        return {}
    left = {k: v for k, v in dropped.items() if _number(v) and v > now - KEEP_MS}
    if len(left) > KEEP_MOST:
        left = dict(sorted(left.items(), key=lambda x: x[1])[-KEEP_MOST:])
    return left


def merge(kept, dropped, put, drop, ages, now, back=None):
    """(the drawings after the change, the deletes remembered, stale). kept stays in its order, new ones go last. stale: what
    the page sent and the store did not take, {id: the drawing as it is kept, or None when it is gone}."""
    when = {k: int(now - ages.get(k, 0)) for k in [d["id"] for d in put] + list(drop)}
    gone, by = pruned(dropped, now), {}
    here = {d.get("id") for d in kept}  # one an undo brought back moves like any other
    for d in put:
        i = d["id"]
        may = back is None or i in back or i in here
        if i not in gone or (may and when[i] > gone[i]):
            by[i] = d
    stale = {d["id"]: None for d in put if d["id"] not in by}
    out = set(drop) - set(by)
    for i in out:
        gone[i] = max(gone.get(i, 0), when[i])
    items = []
    for d in kept:
        i = d.get("id")
        if i in out:
            continue
        if i in stale:
            stale[i] = d
        items.append(by.pop(i, d))
    return items + list(by.values()), pruned(gone, now), stale


def replaced(kept, dropped, drawings, now):
    """The deletes remembered once a whole list takes the place of what is kept."""
    left = {d.get("id") for d in drawings if isinstance(d, dict)}
    gone = {k: v for k, v in pruned(dropped, now).items() if k not in left}
    for d in kept:
        if isinstance(d, dict) and isinstance(d.get("id"), str) and d["id"] not in left:
            gone[d["id"]] = now
    return pruned(gone, now)
