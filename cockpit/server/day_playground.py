"""The day playground (the trader, 21 Dec 2026): random days thrown at him on a full screen chart. The day is where the replay
starts, at 01:00 Berlin. From there he moves back and forward as far as he wants, past the day (a position can be a swing
trade). Start over takes him back to 01:00 of the day, and Previous and Next go to the same market's neighbouring days.

Only his 7 markets, only readable weekdays (80 percent of their 5 minute candles there), only days wholly inside the Study
weeks: the Check weeks and the exam year stay sealed for the years test. Every day dealt is logged as seen, so a later test
can leave it out.

  GET  /play                                     a random day: the chart's address of it (302)
  GET  /api/playground/day?go=random|prev|next&coin=&from=   {coin, date, weekday, href} of the day asked
  GET  /api/playground/marks?coin=&from=         his marks of that day
  POST /api/playground/marks {coin, from, moment, tf}  one mark saved: the moment he flagged
  POST /api/playground/where {coin, from, moment, tf}  where he is: the page says it as he plays (the skill reads it)
  GET  /api/playground/where                     where he is now
  GET  /api/playground/drawings?coin=&from=      the day's drawings: the skill's ({skill}) and his own ({mine})
  POST /api/playground/drawings {coin, from, drawings}   his own drawings of the day, kept beside the day, never in the
                                                 coin's saved drawings
  POST /api/playground/skill {coin, from, put, drop}   Claude's drawings he keeps as his own or clears leave the day, an
                                                 undo brings them back

He talks with Claude outside the platform (the trader, 21 Dec 2026: "i don't expect to talk within the platform"). The
platform shows what the skill draws, on the day's chart: tools/playground.py writes it, the page shows each drawing once the
replay reaches its moment.
"""

import bisect
import datetime
import json
import os
import random
import threading

import chart_drawings
import drawing_changes
import clock
import history_split
import readable_days
import shared
import simulator_rounds
from http_utils import HttpError

MARKETS = (
    "BTC",
    "ETH",
    "SOL",
    "XRP",
    "DOGE",
    "ADA",
    "LTC",
)  # his 7 markets with no gaps
READABLE_PCT = 80
_lock = threading.Lock()
_cache = {"key": None, "pool": None}


def _dir():
    d = os.path.join(shared.JOURNAL_DIR, "playground")
    os.makedirs(d, exist_ok=True)
    return d


def _iso(ms):
    return datetime.datetime.fromtimestamp(ms / 1000, datetime.timezone.utc).strftime(
        "%Y-%m-%dT%H:%MZ"
    )


def pool():
    """{coin: [dates]}: the days each market can deal, sorted. Read again when the index changes."""
    path = simulator_rounds.INDEX()
    try:
        st = os.stat(path)
        key = (path, st.st_mtime_ns, st.st_size)
    except OSError:
        return {}
    with _lock:
        if _cache["key"] == key:
            return _cache["pool"]
        before = readable_days.date_of(history_split._ready()["exam_from"])
        got = readable_days.pool(path, MARKETS, READABLE_PCT, before, False)
        out = {
            c: [d for d in got.get(c, []) if simulator_rounds.in_study(d)]
            for c in MARKETS
        }
        _cache["key"], _cache["pool"] = key, out
        return out


def href(coin, date):
    """The chart's address of a day: the replay at 01:00 of that day (`day` names the day). The replay has no edge: back
    and forward as far as he wants (the trader, 21 Dec 2026: a position can run past the day, a swing trade)."""
    start = readable_days.midnight(date)
    return f"/chart/{coin}/5m?play=1&d={_base36(start // 60000)}&t=60"


def _base36(n):
    """The day in the address: its Berlin 00:00 in minutes, base 36, so the address bar shows no readable date."""
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    s = ""
    while n:
        n, r = divmod(n, 36)
        s = digits[r] + s
    return s or "0"


def _answer(coin, date, how):
    with open(os.path.join(_dir(), "days.jsonl"), "a", encoding="utf-8") as f:
        f.write(
            json.dumps({"at": clock.now_ms(), "coin": coin, "date": date, "how": how})
            + "\n"
        )
    wd = datetime.date.fromisoformat(date).strftime("%A")
    return {"coin": coin, "date": date, "weekday": wd, "href": href(coin, date)}


def _date_of_from(q):
    try:
        return readable_days.date_of(
            int(
                datetime.datetime.strptime(q, "%Y-%m-%dT%H:%MZ")
                .replace(tzinfo=datetime.timezone.utc)
                .timestamp()
                * 1000
            )
        )
    except (TypeError, ValueError):
        raise HttpError(
            400,
            "bad_request",
            "The day: its first minute, as the chart's address gives it.",
        ) from None


def day(go="random", coin=None, frm=None):
    """The day asked: a random one of every market, or the same market's previous or next day."""
    p = pool()
    if go == "random":
        pairs = [(c, d) for c in MARKETS for d in p.get(c, [])]
        if not pairs:
            raise HttpError(
                409,
                "no_day",
                "No day can be dealt yet. The days are counted once the history is in.",
            )
        c, d = random.SystemRandom().choice(pairs)
        return _answer(c, d, "random")
    if go not in ("prev", "next"):
        raise HttpError(400, "bad_request", "Go: random, prev or next.")
    if coin not in MARKETS:
        raise HttpError(
            400, "bad_request", "The market: one of " + ", ".join(MARKETS) + "."
        )
    date, days = _date_of_from(frm), p.get(coin, [])
    i = (
        bisect.bisect_left(days, date) - 1
        if go == "prev"
        else bisect.bisect_right(days, date)
    )
    if not 0 <= i < len(days):
        raise HttpError(
            409,
            "no_day",
            f"No {'earlier' if go == 'prev' else 'later'} day of {coin} in the Study weeks.",
        )
    return _answer(coin, days[i], go)


def marks(coin, frm):
    date = _date_of_from(frm)
    path = os.path.join(_dir(), "marks.jsonl")
    if not os.path.exists(path):
        return {"marks": []}
    with open(path, encoding="utf-8") as f:
        rows = [json.loads(x) for x in f if x.strip()]
    return {
        "marks": [m for m in rows if m.get("coin") == coin and m.get("date") == date]
    }


def save_mark(body):
    body = body if isinstance(body, dict) else {}
    coin, note, tf = (
        body.get("coin"),
        str(body.get("note") or "").strip(),
        str(body.get("tf") or ""),
    )
    if coin not in MARKETS:
        raise HttpError(
            400, "bad_request", "The market: one of " + ", ".join(MARKETS) + "."
        )
    date = _date_of_from(body.get("from"))
    moment = body.get("moment")
    start = readable_days.midnight(date)
    if not isinstance(moment, int) or not start <= moment < readable_days.midnight(
        readable_days.next_date(date)
    ):
        raise HttpError(
            400, "bad_request", "The moment: a minute of the day on the chart."
        )
    if len(note) > 2000:
        raise HttpError(400, "bad_request", "The note: 2,000 characters at most.")
    m = {
        "at": clock.now_ms(),
        "coin": coin,
        "date": date,
        "moment": moment,
        "tf": tf[:4],
        "note": note,
    }
    with open(os.path.join(_dir(), "marks.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps(m) + "\n")
    return {"mark": m}


_LOCK = threading.Lock()  # one write of a day's drawings at a time

# the chart's drawing tools and limits, the ones the Chart page saves with. The ruler was missing here, and one ruler on a
# day stopped every later save of that day (22 Dec 2026)
TOOLS = chart_drawings.DRAWING_TOOLS


def _file(coin, date, who):
    d = os.path.join(_dir(), "drawings")
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, f"{coin}-{date}.{who}.json")


def _day_of(coin, frm):
    if coin not in MARKETS:
        raise HttpError(
            400, "bad_request", "The market: one of " + ", ".join(MARKETS) + "."
        )
    return _date_of_from(frm)


def check_drawings(items):
    """A list of the chart's drawings, each {tool, points: [{t, p}]}, refused with its reason when it is not one."""
    if not isinstance(items, list) or len(items) > chart_drawings.MAX_DRAWINGS:
        raise HttpError(400, "bad_request", "The drawings: a list of 2,000 at most.")
    for d in items:
        ok = (
            isinstance(d, dict)
            and d.get("tool") in TOOLS
            and isinstance(d.get("points"), list)
            and 1 <= len(d["points"]) <= 200
            and all(
                isinstance(pt, dict)
                and isinstance(pt.get("t"), (int, float))
                and isinstance(pt.get("p"), (int, float))
                for pt in d["points"]
            )
        )
        if not ok:
            raise HttpError(
                400,
                "bad_request",
                "A drawing: one of the chart's tools, with its points as a time and a price.",
            )
    return items


def _read(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def _write(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f)
    os.replace(tmp, path)


def drawings(coin, frm):
    date = _day_of(coin, frm)
    return {
        "skill": _read(_file(coin, date, "skill"), {}).get("drawings", []),
        "mine": drawing_changes.own_ids(
            _read(_file(coin, date, "mine"), {}).get("drawings", [])
        ),
    }


def save_mine(body):
    body = body if isinstance(body, dict) else {}
    coin = body.get("coin")
    date = _day_of(coin, body.get("from"))
    path = _file(coin, date, "mine")
    whole = "drawings" in body
    if whole:  # the whole list
        items = check_drawings(body.get("drawings"))
    else:
        # what one page changed, merged into what is kept (drawing_changes.py), so two pages on one day never write over
        # each other's drawings (the stress of 21 Dec 2026) and a deleted one never comes back
        try:
            put, drop, ages, back = drawing_changes.read(body)
        except drawing_changes.BadChange as e:
            raise HttpError(400, "bad_request", str(e)) from None
        check_drawings(put)
    with _LOCK:
        now, had = clock.now_ms(), _read(path, {})
        kept = drawing_changes.own_ids(had.get("drawings", []))
        if whole:
            dropped = drawing_changes.replaced(kept, had.get("dropped"), items, now)
        else:
            items, dropped, _ = drawing_changes.merge(
                kept, had.get("dropped"), put, drop, ages, now, back
            )
            check_drawings(items)
        _write(path, {"at": now, "drawings": items, "dropped": dropped})
    return {"saved": len(items), "drawings": items}


def save_skill(coin, date, items):
    """The skill's drawings of a day (tools/playground.py), each with the moment it shows from (`at`)."""
    _write(
        _file(coin, date, "skill"),
        {"at": clock.now_ms(), "drawings": check_drawings(items)},
    )


def change_skill(body):
    """What he does with Claude's drawings: ids that leave (drop), and drawings an undo puts back (put). A drawing Claude has
    drawn since under the same id stays as it is."""
    body = body if isinstance(body, dict) else {}
    coin = body.get("coin")
    date = _day_of(coin, body.get("from"))
    put, drop = body.get("put") or [], body.get("drop") or []
    if not isinstance(drop, list) or not all(isinstance(x, str) for x in drop):
        raise HttpError(400, "bad_request", "The drawings that leave: a list of ids.")
    check_drawings(put)
    if not all(str(d.get("id", "")).startswith("skill-") for d in put):
        raise HttpError(400, "bad_request", "Only Claude's own drawings come back.")
    path = _file(coin, date, "skill")
    with _LOCK:
        kept = [d for d in _read(path, {}).get("drawings", []) if d["id"] not in drop]
        ids = {d["id"] for d in kept}
        kept += [d for d in put if d["id"] not in ids]
        _write(path, {"at": clock.now_ms(), "drawings": kept})
    return {"skill": kept}


def set_where(body):
    body = body if isinstance(body, dict) else {}
    coin = body.get("coin")
    date = _day_of(coin, body.get("from"))
    moment = body.get("moment")
    if not isinstance(moment, int):
        raise HttpError(
            400, "bad_request", "The moment: a minute of the day on the chart."
        )
    w = {
        "at": clock.now_ms(),
        "coin": coin,
        "date": date,
        "from": body.get("from"),
        "moment": moment,
        "tf": str(body.get("tf") or "")[:4],
    }
    _write(os.path.join(_dir(), "where.json"), w)
    return w


def where():
    return _read(os.path.join(_dir(), "where.json"), {})
