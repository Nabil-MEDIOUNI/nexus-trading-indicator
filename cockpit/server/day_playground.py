"""The day playground (the trader, 21 Dec 2026): random days thrown at him on a full screen chart. The day is where the replay
starts, at 01:00 Berlin. From there he moves back and forward as far as he wants, past the day (a position can be a swing
trade). Start over takes him back to 01:00 of the day, and Previous and Next go to the same market's neighbouring days.

Every day is blind, for him and for Claude (23 Dec 2026): an id in place of its market and date, shown times and prices
(blind_days.py). Nothing here says or keeps a market or a date but the sealed record.

Only his 7 markets, only readable weekdays (80 percent of their 5 minute candles there), only days wholly inside the Study
weeks: the Check weeks and the exam year stay sealed for the years test. Every day dealt is known to the record, so it is
never dealt again as a random one, nor a day of the same market two weeks around it, nor any day whose date was once shown.

  GET  /play                                     a random day: the chart's address of it (302)
  GET  /api/playground/day?go=random|prev|next&id=   {id, weekday, href} of the day asked
  GET  /api/playground/candles?id=&tf=&from=&to= the day's candles, in its shown times and prices
  POST /api/playground/where {id, moment, tf}    where he is: the page says it as he plays (the skill reads it)
  GET  /api/playground/where                     where he is now
  GET  /api/playground/drawings?id=              the day's drawings: the skill's ({skill}), his own ({mine}), and where Claude
                                                 asked the page to go ({go})
  POST /api/playground/drawings {id, drawings}   his own drawings of the day, kept beside the day, never in the coin's
  POST /api/playground/skill {id, put, drop}     Claude's drawings he keeps as his own or clears leave the day, an undo
                                                 brings them back

He talks with Claude outside the platform (the trader, 21 Dec 2026: "i don't expect to talk within the platform"). The
platform shows what the skill draws, on the day's chart: tools/playground.py writes it, the page shows each drawing once the
replay reaches its moment.
"""

import bisect
import datetime
import json
import os
import random
import re
import threading
import time
import urllib.parse

import blind_days
import chart_drawings
import drawing_changes
import clock
import history_split
import readable_days
from reviews_files import read_json, read_strict, replace_file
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


def href(r):
    """The chart's address of a day: its id, its shown 00:00 (d) and the replay's minute from it. It names nothing."""
    d = _base36(blind_days.start(r) // 60000)
    return f"/chart/{blind_days.COIN}/5m?play=1&b={r['id']}&d={d}&t=60"


def _base36(n):
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    s = ""
    while n:
        n, r = divmod(n, 36)
        s = digits[r] + s
    return s or "0"


def _answer(r):
    wd = datetime.date.fromisoformat(r["date"]).strftime("%A")
    return {"id": r["id"], "weekday": wd, "href": href(r)}


NEAR = 14  # days: a random day of the same market this close to one he has played would show him what he knows
SCHOOL_NEAR = 7  # days: once no calm day that far from every other is left, one this close to another school day, the other way up


def _dates_named():
    """The dates of the days dealt before they were blind: he and Claude saw them, so no market is dealt on them."""
    out = set()
    for name in ("days.jsonl", "marks.jsonl"):
        try:
            with open(os.path.join(_dir(), name), encoding="utf-8") as f:
                for line in f:
                    try:
                        out.add(json.loads(line).get("date"))
                    except (ValueError, AttributeError):
                        continue
        except OSError:
            continue
    return out


def _fresh(coin, dates, named, near=NEAR):
    """The days of a market that nothing dealt before comes near, each with the way up it must have: None for either. near: how close
    a school day may come to another school day. Inside NEAR it stands the other way up than every one around it."""
    ord_of = lambda d: datetime.date.fromisoformat(d).toordinal()  # noqa: E731
    seen = [(ord_of(r["date"]), r.get("stretch")) for r in blind_days.rows().values() if r["coin"] == coin]  # fmt: skip
    out = []
    for d in dates:
        around = [(abs(ord_of(d) - x), k) for x, k in seen if abs(ord_of(d) - x) <= NEAR]  # fmt: skip
        ways = {k and (1 if k > 0 else -1) for _, k in around}
        if d in named or any(gap <= near for gap, _ in around) or None in ways or len(ways) > 1:  # fmt: skip
            continue
        out.append((d, -ways.pop() if ways else None))
    return out


def _dealable(coin, dates):
    first = blind_days.first_date(coin) if dates else None
    last = blind_days.last_date()
    return [d for d in dates if first <= d <= last] if first else []


def _away(r, rows, near):
    """No row of the same market stands within so many days of this one."""
    ord_of = lambda x: datetime.date.fromisoformat(x["date"]).toordinal()  # noqa: E731
    return not any(x["coin"] == r["coin"] and abs(ord_of(x) - ord_of(r)) <= near for x in rows)  # fmt: skip


def unopened(played=()):
    """The ids of the calm days dealt that no page ever showed (it would hold their drawings). A round that looks for a rare weekday deals
    more than it opens, and the days it passed over were lost: 30 of 422 (25 Dec 2026)."""
    rows = blind_days.rows()
    had = [rows[x] for x in played if x in rows]
    return [
        k
        for k, r in rows.items()
        if r.get("stretch")
        and not os.path.exists(_file(k, "skill"))
        and not os.path.exists(_file(k, "mine"))
        and _away(r, had, SCHOOL_NEAR)
    ]


def _again(p, named, played):
    """A calm day shown before, for a round that has not had it: under a new id and the other way up, the one shown least first. The calm days
    ran out on 25 Dec 2026 with seven concepts to train, and a wilder day is one Claude may name. played: the ids of the round's own days,
    none of them or of the days around them comes back to it. A day near one he played himself never does."""
    rows, had = list(blind_days.rows().values()), {}
    mine = [r for r in rows if r.get("id") in set(played) or not r.get("stretch")]
    for r in rows:
        if r.get("stretch"):
            had.setdefault((r["coin"], r["date"]), []).append(r)
    free = [
        k
        for k, of in had.items()
        if k[1] not in named
        and k[1] in _dealable(k[0], p.get(k[0], []))
        and _away(of[0], mine, NEAR)
    ]
    random.SystemRandom().shuffle(free)
    for c, d in sorted(free, key=lambda k: len(had[k])):
        r = blind_days.make(c, d, "school", school=True, way=-1 if had[(c, d)][-1]["stretch"] > 0 else 1)  # fmt: skip
        if r:
            return r
    return None


def day(go="random", day_id=None, school=False, played=()):
    """The day asked: a random one of every market, or the same unnamed market's previous or next day. played: the days a training round
    has had (_again)."""
    p, rnd = pool(), random.SystemRandom()
    if go == "random":
        named = _dates_named()
        # the market first, each as likely as the other: a market with more days would be the better guess
        for near in (NEAR, SCHOOL_NEAR) if school else (NEAR,):
            for c in rnd.sample(MARKETS, len(MARKETS)):
                ds = _fresh(c, _dealable(c, p.get(c, [])), named, near)
                # most days are not calm: a school day is looked for among all of them (24 Dec 2026: 38 were left, 20 tries found none)
                for d, way in rnd.sample(ds, len(ds) if school else min(5, len(ds))):
                    r = blind_days.make(c, d, "school" if school else "random", school=school, way=way)  # fmt: skip
                    if r:
                        return _answer(r)
        r = _again(p, named, played) if school else None
        if r:
            return {**_answer(r), "again": True}
        if school and p:
            raise HttpError(409, "no_day", "No calm training day is left. Every one was shown.")  # fmt: skip
        raise HttpError(
            409,
            "no_day",
            "No day can be dealt yet. The days are counted once the history is in.",
        )
    if go not in ("prev", "next"):
        raise HttpError(400, "bad_request", "Go: random, prev or next.")
    now = blind_days.one(day_id)
    days = _dealable(now["coin"], p.get(now["coin"], []))
    i = (
        bisect.bisect_left(days, now["date"]) - 1
        if go == "prev"
        else bisect.bisect_right(days, now["date"])
    )
    while 0 <= i < len(days):
        r = _neighbour(now, days[i], go)
        if r:
            return _answer(r)
        i += -1 if go == "prev" else 1
    raise HttpError(
        409,
        "no_day",
        f"No {'earlier' if go == 'prev' else 'later'} day of this market can be dealt.",
    )


def dealt(day_id):
    """A day dealt before, by its id (a training round goes back to its charts)."""
    return _answer(blind_days.one(day_id))


def _neighbour(now, date, how):
    """The neighbouring day under one id for as long as he goes to and fro: its drawings come back with it."""
    root = now.get("root") or now["id"]
    for r in blind_days.rows().values():
        if root in (r["id"], r.get("root")) and r["date"] == date:
            return r
    return blind_days.make(now["coin"], date, how, root=root)


def old_day(coin, code):
    """The address a day had before it was blind (its market and its true 00:00): the same day under an id, with the
    drawings he made on it. None when that is no day of his markets."""
    try:
        date = readable_days.date_of(int(code, 36) * 60000)
    except (TypeError, ValueError, OverflowError, OSError):
        return None
    if coin not in MARKETS:
        return None
    r = blind_days.make(coin, date, "old", key=f"old:{coin}:{date}")
    if r is None:
        return None
    with _LOCK:
        for who in ("mine", "skill"):
            was = os.path.join(_dir(), "drawings", f"{coin}-{date}.{who}.json")
            to = _file(r["id"], who)
            if os.path.exists(was) and not os.path.exists(to):
                got = _read(was, {})
                got["drawings"] = [
                    blind_days.drawing(r, d) for d in got.get("drawings", [])
                ]
                _write(to, got)
    return r


_LOCK = threading.Lock()  # one write of a day's drawings at a time

# the chart's drawing tools and limits, the ones the Chart page saves with. The ruler was missing here, and one ruler on a
# day stopped every later save of that day (22 Dec 2026)
TOOLS = chart_drawings.DRAWING_TOOLS


OLD = re.compile(r"^/chart/([A-Za-z0-9]+)/([0-9]+[A-Za-z])/?$")


def is_old(path, query):
    q = urllib.parse.parse_qs(query)
    m = OLD.match(path)
    return bool(m) and q.get("play") == ["1"] and m[1].upper() != blind_days.COIN


def old_address(path, query):
    """Where an address of before leads: the day under its id at the same minute, timeframe and drawing, or the Trials."""
    m, q = OLD.match(path), urllib.parse.parse_qs(query)
    one = lambda k: (q.get(k) or [""])[0]  # noqa: E731
    r = old_day(m[1].upper(), one("d"))
    if r is None:
        return "/trials"
    t = one("t") if re.fullmatch(r"-?\d{1,8}", one("t")) else "60"
    draw = one("draw") if re.fullmatch(r"[\w-]{1,80}", one("draw")) else ""
    tf = m[2] if m[2] in ("1m", "5m", "15m", "1h", "4h", "1d", "1w") else "5m"
    to = href(r).replace("/5m?", f"/{tf}?").replace("&t=60", f"&t={t}")
    return to + (f"&draw={draw}" if draw else "")


def right_address(path, query):
    """Where a wrong address of a blind day leads, None when it is right: an unknown day to the Trials, a wrong shown day or a
    moment outside its candles to the day's own start (23 Dec 2026: they left an empty page with no way out)."""
    m = OLD.match(path)
    if not m or m[1].upper() != blind_days.COIN:
        return None
    q = {k: v[0] for k, v in urllib.parse.parse_qs(query).items()}
    try:
        r = blind_days.one(q.get("b"))
    except HttpError:
        return "/trials"
    if q.get("trial"):
        return None
    good = urllib.parse.parse_qs(href(r).split("?")[1])["d"][0]
    t = q.get("t", "")
    inside = (
        re.fullmatch(r"-?\d{1,7}", t)
        and -blind_days.LEFT < int(t) * 60000 <= blind_days.RIGHT
    )
    return None if q.get("play") == "1" and q.get("d") == good and inside else href(r)


ID = re.compile(r"^[0-9a-f]{10}$")


def _file(day_id, who):
    d = os.path.join(_dir(), "drawings")
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, f"{day_id}.{who}.json")


def _known(day_id):
    if not isinstance(day_id, str) or not ID.match(day_id):
        raise HttpError(400, "bad_request", "The day: its id, from its address.")
    return blind_days.one(day_id)["id"]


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


_read = read_json  # a save begins from read_strict: a file held for a moment never counts as no drawings


def _write(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f)
    replace_file(tmp, path)  # a command may be reading the file at this moment


def drawings(day_id, see=False):
    """see: a page on his screen asks. The commands wait for such a page to show what they did (await_page)."""
    day_id = _known(day_id)
    if see:
        seen_page(day_id)
    return {
        "stamp": stamp(day_id),
        "say": _read(os.path.join(_dir(), "say.json"), {}),
        "light": _read(os.path.join(_dir(), "light.json"), {}),
        "skill": _read(_file(day_id, "skill"), {}).get("drawings", []),
        "mine": drawing_changes.own_ids(
            _read(_file(day_id, "mine"), {}).get("drawings", [])
        ),
        "go": _read(os.path.join(_dir(), "go.json"), {}),
    }


def save_mine(body):
    body = body if isinstance(body, dict) else {}
    path = _file(_known(body.get("id")), "mine")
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
        now, had = clock.now_ms(), read_strict(path, {})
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


def save_skill(day_id, items):
    """The skill's drawings of a day (tools/playground.py), each with the moment it shows from (`at`)."""
    _write(
        _file(_known(day_id), "skill"),
        {"at": clock.now_ms(), "drawings": check_drawings(items)},
    )


def edited(d, new):
    """One of Claude's drawings as he left it, with the points it had before his first move. Moved back, it is as it was."""
    took = ("points", "style", "template", "locked", "hidden")
    out = {k: v for k, v in d.items() if k not in took and k != "was"}
    out.update({k: new[k] for k in took if k in new})
    was = d.get("was") or d["points"]
    return out if out["points"] == was else {**out, "was": was}


def change_skill(body):
    """What he does with Claude's drawings: ids that leave (drop), drawings an undo puts back (put), and ones he moved or
    restyled (edit). An edited one keeps its id, so its link still leads to it, and `was` holds the points Claude drew: his
    correction, read by `where` (23 Dec 2026: a zone he corrected was lost at the next load). A drawing Claude has drawn since
    under the same id stays as it is."""
    body = body if isinstance(body, dict) else {}
    day_id = _known(body.get("id"))
    put, drop = body.get("put") or [], body.get("drop") or []
    if not isinstance(drop, list) or not all(isinstance(x, str) for x in drop):
        raise HttpError(400, "bad_request", "The drawings that leave: a list of ids.")
    edit = body.get("edit") or []
    check_drawings(put)
    check_drawings(edit)
    if not all(str(d.get("id", "")).startswith("skill-") for d in put + edit):
        raise HttpError(400, "bad_request", "Only Claude's own drawings come back.")
    path = _file(day_id, "skill")
    with _LOCK:
        kept = [
            d for d in read_strict(path, {}).get("drawings", []) if d["id"] not in drop
        ]
        ids = {d["id"] for d in kept}
        kept += [d for d in put if d["id"] not in ids]
        now = {d["id"]: d for d in edit}
        kept = [edited(d, now[d["id"]]) if d["id"] in now else d for d in kept]
        _write(path, {"at": clock.now_ms(), "drawings": kept})
    return {"skill": kept}


def late(day_id, moment):
    """Whether the page speaks of before Claude's last command: it follows within a second, a new day takes it longer to open.
    A day just dealt went back to the old one so (23 Dec 2026)."""
    go = _read(os.path.join(_dir(), "go.json"), {})
    ago = clock.now_ms() - go.get("at", 0)
    return (go.get("id") != day_id and 0 <= ago < 8000) or (
        go.get("moment") != moment and 0 <= ago < 1200
    )


def set_where(body, page=False):
    """Where he is, and the furthest this day was ever played (`far`): a trade set before it was not blind any more. page: his
    page says it, not Claude's command."""
    body = body if isinstance(body, dict) else {}
    day_id, moment = _known(body.get("id")), body.get("moment")
    if not isinstance(moment, int) or isinstance(moment, bool):
        raise HttpError(400, "bad_request", "The moment: a minute on the chart.")
    with _LOCK:
        path = _file(day_id, "far")
        far = max(read_strict(path, {}).get("far", moment), moment)
        _write(path, {"far": far})
        w = {
            "at": clock.now_ms(),
            "id": day_id,
            "start": blind_days.start(blind_days.one(day_id)),
            "moment": moment,
            "tf": str(body.get("tf") or "")[:4],
            "far": far,
        }
        if not (page and late(day_id, moment)):
            _write(os.path.join(_dir(), "where.json"), w)
    return w


# ---- the page as the audience's (the trader, 24 Dec 2026: "the audience need to understand what's going on as if we are watching a
# youtube video tutorial"): a command ends once the page has shown it, so nothing on the chart is ever hurried past
FRESH = 6000  # ms: a page on the screen asks every second, one that was closed or lies behind another does not
_PAGE = {"at": 0}


LETTERS = 240  # three lines under the candles


def one_line(text):
    """The words under the candles, whole or refused. They were cut at 160 letters without a word, in the middle of one: "Asia is ope"
    (25 Dec 2026, chart 16 of the levels). A line break stays: one line for what is over price, one for what is under it."""
    text = "\n".join(x for x in (" ".join(y.split()) for y in str(text or "").splitlines()) if x)  # fmt: skip
    if len(text) > LETTERS:
        raise HttpError(400, "bad_request", f"{len(text)} letters are too many to read under the chart. Say it in {LETTERS}: {text}")  # fmt: skip
    return text


def say(day_id, text):
    """The one line under the candles: what happens and why. An empty one takes it away."""
    text = one_line(text)
    _write(
        os.path.join(_dir(), "say.json"),
        {"at": clock.now_ms(), "id": _known(day_id), "text": text},
    )


def light(day_id, on, text=None):
    """The flashlight on the open page (web/chart-light.js): what is talked about, lit, with its words. No target puts it out."""
    if not isinstance(on, list) or len(on) > 6 or not all(isinstance(g, dict) for g in on):  # fmt: skip
        raise HttpError(400, "bad_request", "A light: up to 6 things of the chart.")
    step = {"at": clock.now_ms(), "id": _known(day_id), "on": on}
    if text is not None:
        step["say"] = one_line(text)
    _write(os.path.join(_dir(), "light.json"), step)
    return step


def lit(day_id, light=None, limit=20.0):
    """What the page said stood in the light last, read from its chart: names and prices, or why a thing is not there. light: the time of
    the light asked about. The answer to an older one never counts for it, it is waited for (24 Dec 2026: an old answer read as this one's).
    Longer than the 6 seconds a page gives itself when nothing paints it, as with the screen off (web/chart-light.js)."""
    end = time.monotonic() + limit
    while True:
        p = page()
        if p.get("id") == day_id and (light is None or (p.get("light") or 0) >= light):
            return p.get("lit")
        if light is None or time.monotonic() > end:
            return None
        time.sleep(0.05)


def stamp(day_id):
    """When something for the page changed last: the drawings, the way there, the words."""
    d = _dir()
    files = (_file(day_id, "skill"), *(os.path.join(d, f"{n}.json") for n in ("go", "say", "light")))  # fmt: skip
    return max(_read(f, {}).get("at", 0) for f in files)


def page():
    return _read(os.path.join(_dir(), "page.json"), {})


def seen_page(day_id, shown=None, lit=None, light=None):
    """A page is on the screen, and what it has shown. Written every 2 seconds at the most while nothing new was shown."""
    now = clock.now_ms()
    with _LOCK:
        if shown is None and 0 <= now - _PAGE["at"] < 2000:
            return
        _PAGE["at"] = now
        was = page()
        mine = was.get("id") == day_id
        kept = was.get("shown", 0) if mine else 0
        if lit is None and mine:
            lit, light = was.get("lit"), was.get("light")
        _write(
            os.path.join(_dir(), "page.json"),
            {
                "at": now,
                "id": day_id,
                "shown": max(kept, shown or 0),
                "lit": lit,
                "light": light,
            },
        )


def set_seen(body):
    """The page has shown everything up to this stamp (web/day-playground.js run)."""
    body = body if isinstance(body, dict) else {}
    at = body.get("at")
    if not isinstance(at, int) or isinstance(at, bool):
        raise HttpError(400, "bad_request", "What was shown: its time.")
    lit = body.get("lit")
    if lit is not None and (not isinstance(lit, list) or len(lit) > 6 or len(json.dumps(lit)) > 4000):  # fmt: skip
        raise HttpError(400, "bad_request", "What was lit: a short list.")
    light = body.get("light")
    if light is not None and (not isinstance(light, int) or isinstance(light, bool)):
        raise HttpError(400, "bad_request", "Which light was answered: its time.")
    seen_page(_known(body.get("id")), at, lit, light)
    return {"ok": True}


def watched():
    return 0 <= clock.now_ms() - page().get("at", 0) < FRESH


def await_page(day_id, limit=30.0):
    """Wait until the page on his screen has shown what the commands did. True once it has, or when no page is open."""
    end, want = time.monotonic() + limit, stamp(day_id)
    while watched():
        p = page()
        if p.get("id") == day_id and p.get("shown", 0) >= want:
            return True
        if time.monotonic() > end:
            return False
        time.sleep(0.05)
    return True


def where():
    w = _read(os.path.join(_dir(), "where.json"), {})
    return w if w.get("id") else {}  # one of before the days were blind names a market


def send_to(day_id, moment, tf, fit=None, zones=False):
    """Claude moves the chart (tools/playground.py go, fit): the open page of the playground follows within a second."""
    w = set_where({"id": day_id, "moment": moment, "tf": tf})
    r = blind_days.one(day_id)
    # a stretch the page has not shown yet comes along: it goes to the newest state only, and a page held up by a dark screen opened a daily
    # over 200 candles, the stretch asked before it lost (24 Dec 2026)
    was = _read(os.path.join(_dir(), "go.json"), None) or {}
    on = page()
    if not fit and was.get("fit") and (was.get("id"), was.get("tf")) == (day_id, tf) and watched() and (on.get("id") != day_id or on.get("shown", 0) < was["at"]):  # fmt: skip
        fit, zones = was["fit"], was.get("zones", False)
    go = {"at": w["at"], "id": day_id, "moment": moment, "tf": tf, "href": href(r)}
    if fit:
        go["fit"] = fit
        if zones:  # Claude's zones and paths inside the view too
            go["zones"] = True
    _write(os.path.join(_dir(), "go.json"), go)
    return w
