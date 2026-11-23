"""The Simulator's courses (docs/simulator.md, docs/simulator.md): /api/v1/courses.

A course is his path of days. It is made ready to play in one request, with his style and his sessions, archived, never
deleted. Everything about a course is read from its events (simulator_events.py): created (with its whole configuration, so a
later change of the defaults never changes a course), archived, graduated, and the events of its days.

The API (tests/test_simulator_courses.py):
  GET  /api/v1/courses                         the list, light: id, name, status, version, times
  POST /api/v1/courses                         a new course: {name, style, sessions}. Its id comes from the Idempotency-Key,
                                               so a double click or a retry can only ever make one course.
  GET  /api/v1/courses/{id}                    one course with its configuration. ETag: its version (its last event's number).
  POST /api/v1/courses/{id}/archive            archived, still read, never changed again
  POST /api/v1/courses/{id}/rounds             a day dealt: {"kind": "blind"}
  GET  /api/v1/courses/{id}/rounds[/{round}]   its days, or one
  POST .../rounds/{round}/moves                the day's moment moved forward: {"to"}
  GET  .../rounds/{round}/candles              the day's candles of one timeframe up to its moment, blinded
  PUT  .../rounds/{round}/drawings             his drawings on the day: {"drawings"}
  POST .../rounds/{round}/positions            a position at the moment's price: {"side", "stop", "target", "at"}
  POST .../rounds/{round}/talk                 the talk of a position ({"at"}) or of the day: {"words"} or {"start": true}
  POST .../rounds/{round}/reasons/read        Claude's reading of his reasons for a trade, from his talk: {"at"}. A draft,
                                               never kept
  POST .../rounds/{round}/reasons              his reasons for a trade, confirmed: {"at", "reasons": [{"id"?, "words"}]}
  POST .../rounds/{round}/checks               a trade checked against one of his setups: {"at", "setup"} (Claude reads
                                               it) or {"at", "setup", "follows"} (his own word). setup null: none
  GET  /api/v1/courses/{id}/path               the levels and what fills them (simulator_path.py)
  POST /api/v1/courses/{id}/setups             a setup in his words: {"id"?, "name", "parts", "trades"}
  POST /api/v1/courses/{id}/setups/draft       Claude's draft of his setups from his trades and reasons, never kept
  POST .../setups/{setup}/retire               a setup he no longer keeps
  POST /api/v1/courses/{id}/graduate           the course becomes a system, once level 4 has passed
  GET  /api/v1/systems[/{id}]                  the courses that graduated, read only
Every write carries an Idempotency-Key, kept per course: a key is unique within the course it writes to, as a key is per
resource in most APIs. If-Match with an old version is a 412. Every refusal is RFC 9457 problem details
(application/problem+json) with a JSON pointer (RFC 6901) to each value refused.
"""

import datetime
import hashlib
import json
import logging
import os
import re
import threading
import unicodedata

import shared
import simulator_events as E
import simulator_path as P
import simulator_rounds as S

log = logging.getLogger("nexus")

COURSE_ID = E.COURSE_ID
ROOT = os.path.join(shared.JOURNAL_DIR, "simulator")
LOG = E.EventLog(ROOT)
PROBLEM_BASE = "/api/v1/problems/"

WINDOWS = ["london", "after_london", "ny_am", "ny_midday", "ny_pm"]
TIMEFRAMES = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"]
INDICATORS = [
    "structure",
    "choch_bos",
    "ema",
    "sessions",
    "previous_levels",
    "equal_levels",
    "direction_table",
    "fvg",
    "liquidity_swings",
    "volume",
    "sr_channels",
    "rsi",
]
DRAWING = ["ray", "path", "rectangle", "fib", "position", "measure"]
NAME_MAX = 28  # the picker never cuts a name on a 320px phone (simulator.spec.js)

# a course's parts, each field with what it may hold (docs/simulator.md)
PARTS = {
    "goal": {"name": ("name",), "style": ("choice", ["day", "scalp", "swing"])},
    "days": {
        "readable_pct": ("int", 50, 100),
        "sealed_months": ("int", 6, 24),
        "watched_live_from": ("date",),
        "weekends": ("bool",),
    },
    "windows": {"checkpoints": ("set", WINDOWS, 1), "context": ("set", ["asia"], 0)},
    "chart": {
        "timeframes": ("set", TIMEFRAMES, 1),
        "indicators": ("set", INDICATORS, 0),
        "drawing": ("set", DRAWING, 0),
    },
    "blindness": {
        "coin_hidden": ("bool",),
        "date_hidden": ("bool",),
        "prices_as_percent": ("bool",),
    },
}


def first_course(name, style="day"):
    """A new course: the settings of the design."""
    return {
        "config": {
            "goal": {"name": name, "style": style},
            "days": {
                "readable_pct": 80,
                "sealed_months": 12,
                "watched_live_from": None,
                "weekends": False,
            },
            "windows": {"checkpoints": list(WINDOWS), "context": ["asia"]},
            "chart": {
                "timeframes": list(TIMEFRAMES),
                "indicators": [
                    i for i in INDICATORS if i not in ("sr_channels", "rsi")
                ],
                "drawing": list(DRAWING),
            },
            "blindness": {
                "coin_hidden": True,
                "date_hidden": True,
                "prices_as_percent": True,
            },
        }
    }


class Problem(Exception):
    """A refusal, answered as RFC 9457 problem details."""

    def __init__(self, status, kind, title, detail, errors=None, headers=None):
        super().__init__(detail)
        self.status, self.kind, self.title, self.detail = status, kind, title, detail
        self.errors, self.headers = errors or [], headers or {}

    def body(self):
        out = {
            "type": PROBLEM_BASE + self.kind,
            "title": self.title,
            "status": self.status,
            "detail": self.detail,
        }
        if self.errors:
            out["errors"] = self.errors
        return out


def _invalid(errors):
    return Problem(
        422,
        "invalid",
        "A value is not allowed",
        ". ".join(e["detail"] for e in errors)[:300],
    )


def _ptr(field):
    """A field's JSON pointer, escaped as RFC 6901 asks (a / is ~1, a ~ is ~0)."""
    return "/" + str(field).replace("~", "~0").replace("/", "~1")


def _not_found():
    return Problem(
        404,
        "course-not-found",
        "No such simulation",
        "There is no simulation with this id.",
    )


def _not_playing(what):
    return Problem(
        409,
        "course-not-locked",
        "This simulation is read only now",
        "A graduated simulation keeps its days and setups as they are, and an archived one is kept as it was.",
    )


# ---- checking a part's value, every field, each refusal with its JSON pointer
def _is_int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def _check_field(field, spec, v, errors):
    kind, ptr = spec[0], _ptr(field)
    bad = lambda d, p=ptr: errors.append({"pointer": p, "detail": d})  # noqa: E731
    if kind == "name":
        try:
            ok = (
                isinstance(v, str)
                and 1 <= len(v.strip()) <= NAME_MAX
                and bool(v.encode("utf-8"))
            )
            ok = ok and not any(
                unicodedata.category(c) in ("Cc", "Cf") for c in v
            )  # no NUL, new line, zero width or right to left mark
        except UnicodeEncodeError:  # a lone surrogate: not text a file can hold
            ok = False
        if not ok:
            bad(f"a name of 1 to {NAME_MAX} characters")
    elif kind == "choice":
        if not any(
            type(v) is type(c) and v == c for c in spec[1]
        ):  # 5000.0 is not the choice 5000
            bad(f"one of {', '.join(map(str, spec[1]))}")
    elif kind == "bool":
        if not isinstance(v, bool):
            bad("true or false")
    elif kind == "int":
        if not _is_int(v) or not spec[1] <= v <= spec[2]:
            bad(f"a whole number from {spec[1]} to {spec[2]}")
    elif kind == "date":
        ok = v is None
        if isinstance(v, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
            try:
                datetime.date.fromisoformat(v)
                ok = True
            except ValueError:
                ok = False
        if not ok:
            bad("a date as YYYY-MM-DD, or none")
    elif kind == "set":
        allowed, least = spec[1], spec[2]
        if not isinstance(v, list):
            bad("a list")
            return
        if len(v) < least:
            bad(f"at least {least}")
            return
        seen = set()
        for i, x in enumerate(v):
            if not isinstance(x, str) or x not in allowed:
                bad(f"{str(x)[:40]!r} is not one of the choices", f"{ptr}/{i}")
            elif x in seen:
                bad(f"{x} is in the list twice", f"{ptr}/{i}")
            seen.add(x) if isinstance(x, str) else None


def check_part(part, value):
    """The part's value as stored, or a 422 with every value refused."""
    spec = PARTS[part]
    if not isinstance(value, dict):
        e = [{"pointer": "", "detail": "an object of the part's fields"}]
        raise Problem(422, "invalid", "A value is not allowed", e[0]["detail"], e)
    errors = []
    for field in value:
        if field not in spec:
            errors.append(
                {"pointer": _ptr(field), "detail": f"{field} is not a field of {part}"}
            )
    for field, s in spec.items():
        if field not in value:
            errors.append({"pointer": _ptr(field), "detail": f"{field} is missing"})
        else:
            _check_field(field, s, value[field], errors)
    if errors:
        errors = errors[
            :20
        ]  # a list of a million bad values is refused with its first twenty
        p = _invalid(errors)
        p.errors = errors
        raise p
    out = json.loads(json.dumps(value))
    if part == "goal":
        out["name"] = out["name"].strip()
    return out


# ---- a course, read from its events
_FOLD = {}  # events file -> (its size and time, the course)
_FOLD_LOCK = threading.Lock()
_CREATE = (
    threading.RLock()
)  # names: one new course at a time, the name check and the write in one turn


def _fold_one(cid, c, e):
    """One event on the course. A value that would not pass the API today is not taken (a hand edit, an older version)."""
    t, d = e["type"], e["data"]
    if t == "course.created":
        if c is not None:
            return c  # a course is created once: a second created event never starts it over
        if (
            not _is_int(e["at"])
            or not isinstance(d["config"], dict)
            or set(d["config"]) != set(PARTS)
        ):
            raise TypeError("a created event without its configuration")
        for part, value in d["config"].items():
            check_part(part, value)
        return {
            "id": cid,
            "status": "locked",  # made ready to play: its settings never change
            "config": json.loads(
                json.dumps(d["config"])
            ),  # its own copy: the log's cache of keys keeps the event as read (a review, 2026-11-21: a later change wrote into it and a retried create was refused)
            "created_at": e["berlin"],
            "created_ms": e["at"],
            "archived_at": None,
            "graduated_at": None,
            "rounds": {},  # r<n> -> the round as dealt (the market and the date: never in an answer while hidden)
            "seen": {},  # the Berlin dates seen, on every market at once
            "reasons": {},  # his reasons by id: {words, n}, each kept once he confirmed it (simulator_path.py)
            "setups": {},  # his setups by id, in his words
            "version": e["n"],
        }
    if c is None:
        return c
    if t == "course.archived":
        c["status"], c["archived_at"] = "archived", e["berlin"]
    elif t == "course.graduated":
        if c["status"] != "locked":
            return c  # only a playing course graduates: an event out of order is passed over
        c["status"], c["graduated_at"] = "graduated", e["berlin"]
    elif t == "course.reopened":
        # a system taken back to the Simulator to rework a setup that faded (docs/simulator.md, After graduation, 4)
        if c["status"] != "graduated" or d.get("setup") not in c["setups"]:
            return c
        c["status"] = "locked"
        c.setdefault("reworks", []).append(
            {"setup": d["setup"], "at": e["berlin"], "n": e["n"]}
        )
    elif t == "round.dealt":
        if c["status"] != "locked" or d.get("kind") != "blind":
            return c  # a round of a course that is not playing, or of a kind this code does not know, is passed over
        start, end = S.day_bounds(str(d["date"]))
        c["rounds"][f"r{e['n']}"] = {
            "kind": "blind",
            "coin": str(d["coin"]),
            "date": str(d["date"]),
            "at": e["berlin"],
            "moment": start,
            "end": end,
        }
        c["seen"][str(d["date"])] = 1
    elif t == "round.moved":
        r = c["rounds"].get(d.get("round"))
        to = d.get("to")
        if not r or not _is_int(to) or not r["moment"] < to <= r["end"]:
            return c  # a move back, past the day or of no round is passed over: a moment only goes forward
        r["moment"] = to
        r.setdefault("moved", []).append(
            [e["n"], to]
        )  # when the day reached each moment
    elif t == "round.placed":
        r = c["rounds"].get(d.get("round"))
        if (
            c["status"] != "locked"
            or not r
            or d.get("at") != r["moment"]
            or r["moment"] >= r["end"]
            or S.open_position(c)
            or not S._num(d.get("base"))
            or d.get("base") <= 0
            or not S._num(
                d.get("entry")
            )  # never None: the check below reads None as "the values only" (B2)
            or d.get("entry") <= 0
            or S.position_problems(
                d.get("side"),
                d.get("entry"),
                d.get("stop"),
                d.get("target"),
                d.get("tick"),
            )
        ):
            return c  # a position the API would refuse (another moment, one still open, a value): passed over
        r.setdefault("positions", []).append(
            {k: d[k] for k in ("at", "side", "entry", "stop", "target", "base", "tick")}
            | {"placed": e["berlin"], "n": e["n"]}
        )
    elif t == "round.filled":
        r = c["rounds"].get(d.get("round"))
        pos = S.position_at(r or {}, d.get("at"))
        fill, filled_at = d.get("fill"), d.get("filled_at")
        if (
            not pos
            or "fill" in pos
            or not S._num(fill)
            or fill <= 0
            or not _is_int(filled_at)
            or filled_at < pos["at"]
            or not (filled_at + S.M <= r["moment"] or r["moment"] >= r["end"])
        ):
            return c  # a fill the day has not reached, a second one, or of no position: passed over
        pos["fill"] = fill
    elif t == "round.drawn":
        r = c["rounds"].get(d.get("round"))
        if c["status"] != "locked" or not r:
            return c  # drawings the API would refuse
        # only a round's last drawings that pass count: they are checked once the fold is done, from the last back (a
        # course of 20,000 events read too slowly when every list was checked)
        r.setdefault("_drawn", []).append((e["n"], d.get("drawings")))
        return c
    elif t == "lesson.said":
        r = c["rounds"].get(d.get("round"))
        if c["status"] != "locked" or not r:
            return c
        if d.get("at") is None:  # the day's own talk
            holder, field = r, "talk"
        else:
            holder, field = S.position_at(r, d.get("at")), "lesson"
            if not holder:
                return c  # a talk of no position: the API refuses it too
        words = d.get("words")
        if (
            d.get("by") not in ("him", "claude")
            or not isinstance(words, str)
            or not 1 <= len(words.strip()) <= 8000
        ):
            return c
        holder.setdefault(field, {"said": []})["said"].append(
            {"by": d["by"], "words": words.strip(), "at": e["berlin"]}
        )
    elif t == "trade.explained":
        r = c["rounds"].get(d.get("round"))
        pos = S.position_at(r or {}, d.get("at"))
        rs = d.get("reasons")
        if (
            c["status"] != "locked"
            or not pos
            or not pos.get("closed")  # reasons only once the trade has its result
            or not isinstance(rs, list)
            or not 1 <= len(rs) <= 12
            or not all(
                isinstance(x, dict)
                and isinstance(x.get("id"), str)
                and isinstance(x.get("words"), str)
                and 1 <= len(x["words"].strip()) <= P.WORDS_MAX
                and (x["id"] == P.reason_id(x["words"]) or x["id"] in c["reasons"])
                for x in rs
            )
        ):
            return c  # reasons the API would refuse
        for x in rs:
            c["reasons"].setdefault(x["id"], {"words": x["words"].strip(), "n": e["n"]})
        pos["reasons"] = list(
            dict.fromkeys(x["id"] for x in rs)
        )  # a later confirmation replaces the trade's reasons
    elif t == "setup.written":
        sid = d.get("id")
        if (
            c["status"] != "locked"
            or not isinstance(sid, str)
            or not P.SETUP_ID.match(sid)
        ):
            return c
        setup, bad = P.check_setup(d, P.trade_keys(c))
        if bad:
            return c  # a setup the API would refuse
        before = c["setups"].get(sid)
        c["setups"][sid] = {
            "id": sid,
            **setup,
            "n": e["n"],
            # its first write: an edit never moves the point level 2 reads from (simulator_path.py)
            "first_n": before.get("first_n", before["n"]) if before else e["n"],
            # when its words last changed: a reworked setup is measured afresh from there (a new name changes nothing)
            "parts_n": before.get("parts_n", before["n"])
            if before and before["parts"] == setup["parts"]
            else e["n"],
            "retired": False,
        }
    elif t == "setup.retired":
        found = c["setups"].get(d.get("id"))
        if c["status"] != "locked" or not found:
            return c
        found["retired"] = True
    elif t == "trade.checked":
        r = c["rounds"].get(d.get("round"))
        pos = S.position_at(r or {}, d.get("at"))
        if (
            c["status"] != "locked"
            or not pos
            or not (isinstance(d.get("follows"), bool) or d.get("follows") is None)
            or (
                d.get("setup") is not None
                and (
                    d.get("setup") not in c["setups"]
                    or c["setups"][d["setup"]].get("retired")
                )
            )
            or d.get("by") not in ("him", "claude")
            or not isinstance(d.get("note", ""), str)
            # a setup named once is fixed, and none is named after the result: only whether it follows may change
            or (pos.get("check") and pos["check"]["setup"] != d.get("setup"))
            or (pos.get("closed") and not pos.get("check"))
        ):
            return c  # a check the API would refuse
        pos["check"] = {
            "setup": d.get("setup"),
            "follows": d["follows"],
            "note": (d.get("note") or "")[:500],
            "by": d["by"],
        }
    elif t == "round.closed":
        r = c["rounds"].get(d.get("round"))
        pos = S.position_at(r or {}, d.get("at"))
        closed_at, R = d.get("closed_at"), d.get("R")
        if (
            not pos
            or pos.get("closed")
            or d.get("exit") not in ("stop", "target", "no trade", "open")
            or not _is_int(closed_at)
            or closed_at < pos["at"]
            or not (
                closed_at + S.M <= r["moment"] or r["moment"] >= r["end"]
            )  # never before the day reaches it
            or (d["exit"] in ("stop", "target") and not S._num(R))
        ):
            return c  # a result the day has not reached, a second one, or of no position: passed over
        pos["closed"] = {
            "exit": d["exit"],
            "R": R if d["exit"] in ("stop", "target") else None,
            "closed_at": closed_at,
            "mins": d.get("mins"),
            "gap": bool(d.get("gap")),
            "why": d.get("why"),
        }
        # a position that ran past the day's end ran into the days after it: they are seen (docs/simulator.md, Seen)
        ran_to = d.get("ran_to") if _is_int(d.get("ran_to")) else closed_at
        pos["closed"]["ran_to"] = ran_to  # how far he has seen
        if max(closed_at, ran_to) > r["end"]:
            day = S.readable_days.next_date(r["date"])
            last = S.readable_days.date_of(max(closed_at, ran_to))
            while day <= last:
                c["seen"][day] = 1
                day = S.readable_days.next_date(day)
    c["version"] = e["n"]
    return c


def _fold(cid, events):
    """The course from its events. An event that does not fit (from an older version, edited by hand, of a type this code
    no longer writes) is passed over, never breaking the course or the list (2026-11-20, a fresh review)."""
    c = None
    for e in events:
        try:
            c = _fold_one(cid, c, e)
        except (KeyError, TypeError, AttributeError, Problem):
            continue
    if c is not None:
        c["name"] = c["config"]["goal"]["name"]
        for r in c["rounds"].values():
            for n, raw in reversed(r.pop("_drawn", [])):
                kept, bad = S.drawings_of(raw)
                if not bad:  # drawings the API would refuse are passed over
                    r["drawings"] = kept
                    c["version"] = max(c["version"], n)
                    break
    return c


def course(cid):
    """The course as its events tell it, or None. Kept until its file changes."""
    if not isinstance(cid, str) or not re.fullmatch(COURSE_ID, cid):
        return None
    path = os.path.join(ROOT, cid, "events.jsonl")
    try:
        st = os.stat(path)
    except OSError:
        return None
    stat = (st.st_size, st.st_mtime_ns)
    with _FOLD_LOCK:
        hit = _FOLD.get(path)
        if hit and hit[0] == stat:
            return json.loads(json.dumps(hit[1]))
    c = _fold(cid, LOG.read(cid)["events"])
    with _FOLD_LOCK:
        _FOLD[path] = (stat, c)
    return json.loads(json.dumps(c)) if c else None


def courses():
    out = [c for c in (course(cid) for cid in LOG.courses()) if c]
    return sorted(
        out, key=lambda c: (c["created_ms"], c["id"])
    )  # in the order made, to the millisecond


def _light(c):
    out = {
        k: c.get(
            k
        )  # a field a course of an older version lacks reads as None, never a failed list
        for k in (
            "id",
            "name",
            "status",
            "version",
            "created_at",
            "archived_at",
            "graduated_at",
        )
    }
    out["rounds"] = len(c.get("rounds") or {})  # counted, never listed
    out["path"] = P.summary(
        c
    )  # its level and counts, so the list needs no second request
    return out


def _id_of(key):
    """A course's id from the key of the request that made it: the same key, the same course."""
    h = int(hashlib.sha256(key.encode("utf-8")).hexdigest(), 16)
    abc, out = "abcdefghijklmnopqrstuvwxyz0123456789", ""
    for _ in range(10):
        h, r = divmod(h, 36)
        out += abc[r]
    return "c_" + out


# ---- the requests
SERVER_KEY = "server:"  # the keys of what the server writes by itself (a result): never a client's (a review, N3)


def _need_key(headers):
    key = (headers.get("Idempotency-Key") or "").strip()
    if not key:
        raise Problem(
            400,
            "idempotency-key-missing",
            "The request has no Idempotency-Key",
            "Every write carries an Idempotency-Key header, so a retry is never done twice.",
        )
    if len(key) > 200:
        raise Problem(
            400,
            "idempotency-key-too-long",
            "The Idempotency-Key is too long",
            "An Idempotency-Key has 200 characters at most.",
        )
    if key.startswith(SERVER_KEY):
        raise Problem(
            400,
            "idempotency-key-reserved",
            "The Idempotency-Key is reserved",
            f"An Idempotency-Key never starts with {SERVER_KEY}: the server writes those itself.",
        )
    try:
        key.encode("utf-8")
    except UnicodeEncodeError as err:
        raise Problem(
            400,
            "idempotency-key-not-text",
            "The Idempotency-Key is not text",
            "Make the key of letters and digits.",
        ) from err
    return key


def _body(read_body):
    b = read_body()
    if not isinstance(b, dict):
        raise Problem(
            400,
            "body-not-json",
            "The body is not a JSON object",
            "Send the request's values as a JSON object.",
        )
    return b


def _etag(c):
    return f'"{c["version"]}"'


def _match(headers, c):
    """If-Match: a list of versions matches when one of them is the course's (RFC 9110). * or none matches any."""
    m = (headers.get("If-Match") or "").strip()
    tags = [t.strip() for t in m.split(",") if t.strip()]
    if not tags or "*" in tags:
        return
    if _etag(c) not in tags:
        raise Problem(
            412,
            "version-changed",
            "The simulation changed since you saw it",
            "It changed in another tab. Reload the page, then try again.",
        )


def _name_free(name):
    low = name.strip().lower()
    for c in courses():
        if c["status"] != "archived" and c["name"].lower() == low:
            raise Problem(
                409,
                "name-taken",
                "Another simulation has this name",
                f"{c['name']} is the name of a course you have. Pick another name.",
                [{"pointer": "/name", "detail": "the name of another simulation"}],
            )


def _public(c):
    """A course as an answer: its rounds counted, never listed (each round is read on its own, blinded), its seen dates left
    out (they would name what a blind round hides)."""
    out = {k: v for k, v in c.items() if k not in ("rounds", "seen", "reviews")}
    out["rounds"] = len(c.get("rounds") or {})
    return out


def _answer(status, c, replayed=False, extra=None):
    h = {"ETag": _etag(c)}
    c = _public(c)
    if replayed:
        h["Idempotent-Replayed"] = "true"
    h.update(extra or {})
    return status, h, c


def _key_reused():
    return Problem(
        422,
        "idempotency-key-reused",
        "The Idempotency-Key was used by another request",
        "Make a new key for a new request.",
    )


def _write(cid, key, type_, data):
    try:
        ev = LOG.append(cid, type_, data, key=key)
    except E.KeyConflict as err:
        raise _key_reused() from err
    return ev.get("replayed", False)


def _create(headers, read_body):
    """A course made ready to play in one request: {name, style, sessions}. The sessions he trades are where a day stops."""
    key = _need_key(headers)
    body = _body(read_body)
    unknown = [k for k in body if k not in ("name", "style", "sessions")]
    if unknown:  # never a field passed over without a word ({"Style": "scalp"} made a day course)
        e = [
            {"pointer": _ptr(k), "detail": f"{k} is not a field of a new course"}
            for k in unknown[:20]
        ]
        raise Problem(422, "invalid", "A value is not allowed", e[0]["detail"], e)
    goal = check_part(
        "goal", {"name": body.get("name"), "style": body.get("style", "day")}
    )
    cid = _id_of(key)
    data = first_course(goal["name"], goal["style"])
    if "sessions" in body:
        data["config"]["windows"] = check_part(
            "windows", {"checkpoints": body["sessions"], "context": ["asia"]}
        )
    with _CREATE, LOG.hold(cid):
        same = LOG.same_request(cid, key, "course.created", data)
        if same is False:
            raise _key_reused()
        if same is None:
            _name_free(goal["name"])
        replayed = _write(cid, key, "course.created", data)
    return _answer(201, course(cid), replayed, {"Location": f"/api/v1/courses/{cid}"})


def _archive(cid, headers, read_body):
    key = _need_key(headers)
    read_body()  # read whatever came with it, so it never spoils the next request on the connection
    if not course(cid):
        raise _not_found()
    with LOG.hold(cid):  # the read, the checks and the write in one turn
        c = course(cid)
        same = LOG.same_request(cid, key, "course.archived", {})
        if same:  # a retry of a change already made answers it, whatever happened to the course since
            import system_rules

            system_rules.setups_file(
                c
            )  # a retry still stops the archived system's rules
            return _answer(200, c, True)
        if same is False:
            raise _key_reused()
        _match(headers, c)
        if c["status"] == "archived":
            raise Problem(
                409,
                "course-archived",
                "The simulation is archived",
                "It is archived already.",
            )
        _write(cid, key, "course.archived", {})
    import system_rules

    system_rules.setups_file(
        course(cid)
    )  # an archived system's rules stop running live
    return _answer(200, course(cid))


def _rounds(method, cid, rest, headers, read_body, query=""):
    """A course's rounds: POST deals one (a playing course, an Idempotency-Key, {"kind": "blind"}), GET lists them, GET <id>
    reads one. Every answer is blinded as the course's settings say (simulator_rounds.view)."""
    c = course(cid)
    if not c:
        read_body()
        raise _not_found()
    if len(rest) == 2 and rest[0] not in c["rounds"]:
        read_body()
        raise Problem(
            404,
            "round-not-found",
            "No such round",
            "This simulation has no day with this id.",
        )
    if len(rest) == 2:
        if rest[1] == "moves" and method == "POST":
            return _move(c, rest[0], headers, read_body)
        if rest[1] == "candles" and method == "GET":
            return _round_candles(c, rest[0], query)
        if rest[1] == "positions" and method == "POST":
            return _position(c, rest[0], headers, read_body)
        if rest[1] == "drawings" and method == "PUT":
            return _drawn(c, rest[0], headers, read_body)
        if rest[1] == "talk" and method == "POST":
            return _talk(c, rest[0], headers, read_body)
        if rest[1] == "reasons" and method == "POST":
            return _his_reasons(c, rest[0], headers, read_body)
        if rest[1] == "checks" and method == "POST":
            return _checked(c, rest[0], headers, read_body)
    if len(rest) == 3 and rest[1:] == ["reasons", "read"] and method == "POST":
        return _read_reasons(c, rest[0], read_body)
    if method == "GET":
        rounds = c["rounds"]
        if not rest:
            return 200, {}, {"rounds": [S.view(c, rid, r) for rid, r in rounds.items()]}
        if len(rest) == 1 and rest[0] in rounds:
            return 200, {}, _one(c, rest[0])
        raise Problem(
            404,
            "round-not-found",
            "No such round",
            "This simulation has no day with this id.",
        )
    if method != "POST" or rest:
        read_body()
        raise Problem(
            405,
            "method-not-allowed",
            "Not allowed",
            "A round is dealt or read.",
            headers={"Allow": "GET, POST"},
        )
    key = _need_key(headers)
    body = _body(read_body)
    kind = body.get("kind", "blind")
    if kind not in S.KINDS or set(body) - {"kind"}:
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "A round is blind, the only kind.",
            [{"pointer": "/kind", "detail": "blind"}],
        )
    with LOG.hold(cid):
        c = _settle_ended(
            cid
        )  # a day left with its position unplayed is played first (a review, B2)
        used = LOG.key_used(cid, key)
        if (
            used and used[0] == "round.dealt"
        ):  # a retry: the round this key dealt, whatever was dealt since
            ev = LOG.event_of(cid, key)  # read once, not once a round
            rid = f"r{ev['n']}" if ev else ""
            if rid in c["rounds"]:
                return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
        if used:
            raise _key_reused()
        if c["status"] != "locked":
            raise Problem(
                409,
                "course-not-locked",
                "The simulation is not playing",
                "This simulation graduated or is archived. Its days are read only.",
            )
        try:
            choices, seed = S.candidates(c, key, _seen_everywhere())
            got = (
                choices[seed % len(choices)] if choices else None
            )  # a random unseen day
        except S.NotReady as err:
            raise Problem(
                503,
                "days-not-ready",
                "The days are being counted",
                "The past days are still being counted. Try again in a minute. A Cockpit without the Kraken history on this computer has no days to show.",
            ) from err
        if not got:
            raise Problem(
                409,
                "no-day-left",
                "No day left",
                "You have seen every past day there is. The newest 12 months are kept back.",
            )
        _write(cid, key, "round.dealt", {"kind": kind, "coin": got[0], "date": got[1]})
        rid = f"r{LOG.event_of(cid, key)['n']}"  # the event this deal wrote, never the newest of the list
        c = course(cid)
    return 201, {"Location": f"/api/v1/courses/{cid}/rounds/{rid}"}, _one(c, rid)


def _move(c, rid, headers, read_body):
    """A round's moment, moved forward: {"to": ms}, after the moment and at the latest at 23:59 Berlin of its day."""
    key = _need_key(headers)
    to = _body(read_body).get("to")
    if _is_int(to):
        to -= S.shift(c, rid)  # the page's time, back to the day's true one
    cid = c["id"]
    with LOG.hold(cid):
        c = course(cid)
        r = c["rounds"][rid]
        used = LOG.key_used(cid, key)
        if used:
            if not LOG.same_request(cid, key, "round.moved", {"round": rid, "to": to}):
                raise _key_reused()  # another kind of request, another round or another moment: never answered as this one
            c = _settle(
                cid, rid
            )  # a retry after a crash: the result the first try never wrote (a review, B2)
            return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
        if c["status"] != "locked":
            raise _not_playing("moves its days on")
        if not _is_int(to) or not r["moment"] < to <= r["end"]:
            raise Problem(
                422,
                "invalid",
                "A value is not allowed",
                "A day only moves forward, at the latest to 23:59.",
                [{"pointer": "/to", "detail": "after the moment, at the latest 23:59"}],
            )
        _write(cid, key, "round.moved", {"round": rid, "to": to})
        c = _settle(
            cid, rid
        )  # a position whose exit the day has now passed gets its result, before anything else
    return 200, {}, _one(c, rid)


WEEK = 7 * 86400000


def _settle_ended(cid):
    """Inside the course's hold: every day already at 23:59 that still has an open position gets its result. A crash
    between the move to 23:59 and its result left one open for good, and one position at a time blocked every later day (a
    review of step 2, B2). Returns the course as it is after."""
    c = course(cid)
    for rid, r in list(c["rounds"].items()):
        if r["moment"] >= r["end"] and any(
            not p.get("closed") for p in r.get("positions") or []
        ):
            c = _settle(cid, rid)
    return c


def _settle(cid, rid):
    """Inside the course's hold: the day's open position played by position_result.play_strict (the one player of the
    backtest, the forward test and Live) on the minutes from its placement to the moment, with the tick kept at its
    placement. Its result is written only once the minute it ended in has closed by the moment: the page never learns it
    sooner. At 23:59 an open position plays on, a week of minutes at a time, to its stop or its target (docs/simulator.md,
    A position). A gap in the minutes is played over and marked."""
    import position_result as PR
    import simulator_blind as B

    c = course(cid)
    r = c["rounds"][rid]
    pos = next((p for p in r.get("positions") or [] if not p.get("closed")), None)
    if not pos:
        return c
    over = r["moment"] >= r["end"]
    side = 1 if pos["side"] == "long" else -1
    if not over:
        ends = [r["moment"]]
    else:
        # past 23:59 a week at a time, at most 8, and never into the sealed months (a review of step 2, N3)
        sealed = S.readable_days.midnight(
            S.sealed_from(S.TODAY(), c["config"]["days"]["sealed_months"])
        )
        last = max(r["end"], min(r["end"] + 8 * WEEK, sealed - B.M))
        ends = sorted({min(r["end"] + (w + 1) * WEEK, last) for w in range(8)})
    res, rows, holes, read_to = None, [], [], pos["at"] - B.M
    for upto in ends:
        if upto <= read_to:
            continue
        got = B.minutes(
            r["coin"], read_to + B.M, upto
        )  # only the stretch not read yet (a review, N1)
        rows.extend(x for x in got if x[0] > read_to)
        holes += [list(h) for h in getattr(got, "holes", None) or []]
        read_to = upto
        res = PR.play_strict(
            rows,
            side,
            pos["at"],
            pos["entry"],
            pos["stop"],
            pos["target"],
            True,
            [],
            pos["tick"],
            None,
        )
        if res["exit"] in ("stop", "target", "no trade"):
            break
    if "fill" not in pos:
        # a position fills at the open of its first minute (play_strict): said once that minute has closed, never sooner
        first = next((x for x in rows if pos["at"] <= x[0] < pos["at"] + B.M), None)
        if first is not None and (first[0] + B.M <= r["moment"] or over):
            _write(
                cid,
                f"{SERVER_KEY}fill|{rid}|{pos['at']}",
                "round.filled",
                {
                    "round": rid,
                    "at": pos["at"],
                    "fill": first[1],
                    "filled_at": first[0],
                },
            )
            c = course(cid)
    if res is None:
        return c
    if res["exit"] in ("stop", "target"):
        closed_at = ran_to = res["at"]
    elif res["exit"] == "no trade":
        # known at the minute it would have filled in: the first minute read from the placement on, after a hole too
        closed_at = ran_to = next((x[0] for x in rows if x[0] >= pos["at"]), pos["at"])
    else:
        if not over:
            return c  # still open: nothing is said
        # no stop and no target in the weeks played: kept as open, no R. It ran to the last minute read, and every day to
        # it is seen: its range tells him about them (a review of step 2, B1)
        closed_at, ran_to = r["end"], read_to
        res = {"exit": "open", "R": None, "mins": None}
    if closed_at + B.M > r["moment"] and not over:
        return c  # its minute has not closed by the moment: the day has not reached it
    gap = any(a <= ran_to and b >= pos["at"] for a, b in holes)
    data = {
        "round": rid,
        "at": pos["at"],
        "exit": res["exit"],
        "R": res.get("R"),
        "closed_at": closed_at,
        "ran_to": ran_to,
        "mins": res.get("mins"),
        "gap": gap,
        "why": res.get("why"),
    }
    _write(cid, f"{SERVER_KEY}close|{rid}|{pos['at']}", "round.closed", data)
    return course(cid)


def _day_open(c, rid, at):
    """The checks of a position: a playing course, a day not over, at the moment the day is at."""
    if c["status"] != "locked":
        raise _not_playing("takes positions")
    r = c["rounds"][rid]
    if r["moment"] >= r["end"]:
        raise Problem(
            409,
            "day-over",
            "The day is over",
            "A day that has reached 23:59 takes no more positions.",
        )
    if at != r["moment"]:
        raise Problem(
            409,
            "moment-moved",
            "The day has moved on",
            "The day moved on in another tab. Reload the day.",
        )
    return r


def _drawn(c, rid, headers, read_body):
    """His drawings on a day, the whole list as it stands: {"drawings": [...]}. Kept with the day, read back on a reload."""
    key = _need_key(headers)
    body = _body(read_body)
    kept, bad = S.drawings_of(body.get("drawings"))
    if bad:
        raise Problem(422, "invalid", "A value is not allowed", bad[0]["detail"], bad)
    back = -S.shift(c, rid)
    kept = [S.moved_drawing(d, back) for d in kept]  # kept at the day's true times
    cid = c["id"]
    data = {"round": rid, "drawings": kept}
    with LOG.hold(cid):
        c = course(cid)
        if c["status"] != "locked":
            raise _not_playing("keeps drawings")
        r = c["rounds"][rid]
        first = S.day_bounds(r["date"])[0]
        late = [
            {
                "pointer": f"/drawings/{i}/at",
                "detail": "a moment of the day, from 07:00 to where the day is now",
            }
            for i, d in enumerate(kept)
            if "at" in d and not first <= d["at"] <= r["moment"]
        ]
        if late:  # a drawing is never saved at a moment the day has not reached, nor before it began
            raise Problem(
                422, "invalid", "A value is not allowed", late[0]["detail"], late[:20]
            )
        same = LOG.same_request(cid, key, "round.drawn", data)
        if same is False:
            raise _key_reused()
        if not same:
            _write(cid, key, "round.drawn", data)
        c = course(cid)
    return 200, {}, _one(c, rid)


def _talk_of(cid, rid, at):
    """Inside the course's hold: the course, the round and the position the talk is about (None for the day's own talk),
    or a Problem."""
    c = course(cid)
    if c["status"] != "locked":
        raise _not_playing("takes a talk")
    r = c["rounds"][rid]
    if at is None:
        return c, r, None
    pos = S.position_at(r, at)
    if not pos:
        raise Problem(
            409,
            "no-position",
            "No position then",
            "There is no position at this moment to talk about.",
        )
    return c, r, pos


_STARTING = set()  # the talks Claude is opening now: a second start waits for the first


def _talk(c, rid, headers, read_body):
    """His words in the talk of a position ({"at"}) or of the day (no "at"), then Claude's reply: {"words"}, or
    {"start": true} for Claude to open it. Both are kept, never changed. Claude is asked outside the course's hold (a reply
    can take minutes). When Claude cannot answer, his words stay and the answer says why. A retry of the same request never
    asks Claude twice."""
    import claude_runner
    import simulator_talk as T
    from http_utils import HttpError

    key = _need_key(headers)
    body = _body(read_body)
    at, words = body.get("at"), body.get("words")
    if _is_int(at):
        at -= S.shift(c, rid)  # the position's true moment
    if body.get("start") is True and words is not None:
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "A talk is opened by Claude or answered with your words, never both at once.",
            [{"pointer": "/start", "detail": "start or words, never both"}],
        )
    start = (
        body.get("start") is True and words is None
    )  # Claude opens the talk: nothing of his is written
    if (at is not None and not _is_int(at)) or (
        not start
        and (not isinstance(words, str) or not 1 <= len(words.strip()) <= 8000)
    ):
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "the position's moment and your words, 1 to 8000 characters",
            [{"pointer": "/words", "detail": "your words, 1 to 8000 characters"}],
        )
    cid = c["id"]
    # a start is one per talk, whatever key asks for it: keyed by the talk itself
    reply_key = (
        f"{SERVER_KEY}lesson-start|{rid}|{at}" if start else f"{SERVER_KEY}lesson|{key}"
    )
    data = {"round": rid, "at": at, "by": "him", "words": (words or "").strip()}
    with LOG.hold(cid):
        c, r, pos = _talk_of(cid, rid, at)
        if start:  # once per talk, and only while nothing is said yet
            holder = r.get("talk") if pos is None else pos.get("lesson")
            if LOG.event_of(cid, reply_key) or (holder or {}).get("said"):
                return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
            if reply_key in _STARTING:
                raise Problem(
                    409,
                    "talk-busy",
                    "Claude is already answering",
                    "Its answer shows here when it comes.",
                )
            same = True
        else:
            same = LOG.same_request(cid, key, "lesson.said", data)
        if same is False:
            raise _key_reused()
        if same and LOG.event_of(cid, reply_key):
            return (
                200,
                {"Idempotent-Replayed": "true"},
                _one(c, rid),
            )  # asked and answered: never asked again
        if not same:
            _write(cid, key, "lesson.said", data)
        c = course(cid)
        r = c["rounds"][rid]
        ask = T.prompt(
            c, r, S.position_at(r, at) if at is not None else None, start=start
        )
        if start:  # under the same hold as the check above
            _STARTING.add(reply_key)
    try:
        reply = claude_runner.ask_claude(ask)
    except HttpError as e:
        raise Problem(
            409 if e.code == "stopped" else 502,
            "stopped" if e.code == "stopped" else "claude-unavailable",
            "Claude did not answer",
            f"{e.message} Your words are kept.",
        ) from None
    finally:
        _STARTING.discard(reply_key)
    with LOG.hold(cid):
        if not LOG.event_of(cid, reply_key):
            _write(
                cid,
                reply_key,
                "lesson.said",
                {"round": rid, "at": at, "by": "claude", "words": reply[:8000]},
            )
        c = course(cid)
    return 201, {}, _one(c, rid)


def _position(c, rid, headers, read_body):
    """A position at the price of the moment: {"side": long|short, "stop", "target", "at"}, the stop and the target on the
    chart's scale. The entry is the server's price, never the page's. Locked once placed, one at a time."""
    import position_result as PR
    import simulator_blind as B

    key = _need_key(headers)
    body = _body(read_body)
    side, stop, target, at = (body.get(k) for k in ("side", "stop", "target", "at"))
    named, setup_id = "setup" in body, body.get("setup")
    if _is_int(at):
        at -= S.shift(c, rid)  # the day's true moment
    bad = S.position_problems(
        side, None, stop, target
    )  # without an entry: the side and the two values alone
    if not _is_int(at):
        bad.append({"pointer": "/at", "detail": "the moment it is placed at"})
    if bad:
        raise Problem(422, "invalid", "A value is not allowed", bad[0]["detail"], bad)
    cid = c["id"]
    with LOG.hold(cid):
        c = _settle_ended(
            cid
        )  # a day left with its position unplayed is played first (a review, B2)
        used = LOG.key_used(cid, key)
        if used:
            if used[0] != "round.placed" or not LOG.event_of(cid, key):
                raise _key_reused()
            ev = LOG.event_of(cid, key)
            if (
                ev["data"].get("round"),
                ev["data"].get("at"),
                ev["data"].get("side"),
                ev["data"].get("given"),
            ) != (rid, at, side, [stop, target]):
                raise _key_reused()  # the same key with another stop or target is another request (a review, N1)
            if named:
                nk = f"{SERVER_KEY}named|{key}"
                if not LOG.key_used(cid, nk) and not c["rounds"][rid]["moment"] > at:
                    # a crash between the two writes: the name is written now, never once the day moved past the trade
                    _write(
                        cid,
                        nk,
                        "trade.checked",
                        {
                            "round": rid,
                            "at": at,
                            "setup": setup_id,
                            "follows": False if setup_id is None else None,
                            "note": "",
                            "by": "him",
                        },
                    )
                    c = course(cid)
                elif (LOG.event_of(cid, nk) or {}).get("data", {}).get(
                    "setup"
                ) != setup_id:
                    raise _key_reused()
            return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
        r = _day_open(c, rid, at)
        # from level 3 on the setup is named with the trade, before any result can be seen: a loser can never be left
        # out by naming it later (the final review, 2026-11-23)
        kept = {k for k, s in (c.get("setups") or {}).items() if not s.get("retired")}
        if kept and P.path(c, account=False)["done"][0]:
            if not named or (setup_id is not None and setup_id not in kept):
                raise Problem(
                    422,
                    "setup-needed",
                    "Name its setup first",
                    "Say which of your setups this trade is, or none of them, before you place it.",
                    [
                        {
                            "pointer": "/setup",
                            "detail": "one of the setups you keep, or null",
                        }
                    ],
                )
        if S.open_position(c):
            raise Problem(
                409,
                "position-open",
                "A position is open",
                "One position at a time: a new one after the open one has closed.",
            )
        start = S.day_bounds(r["date"])[0]
        base = B.day_base(B.minutes(r["coin"], start - B.DAY, start), start)
        ones = [
            m for m in B.minutes(r["coin"], at - B.DAY, at) if m[0] + B.M <= at
        ]  # ended by the moment
        entry = B.day_base(ones, at)
        tick = PR.tick_of_rows(
            ones
        )  # the market's step, from the same minutes (a review, B1)
        if not base or not entry or not tick:
            raise Problem(
                409,
                "no-price",
                "No price now",
                "The market has no price at this moment. Move the day on and place it then.",
            )
        k = base / 100 if c["config"]["blindness"]["prices_as_percent"] else 1.0
        data = {
            "round": rid,
            "at": at,
            "side": side,
            "entry": entry,
            "stop": stop * k,
            "target": target * k,
            "base": base,
            "tick": tick,
            "given": [
                stop,
                target,
            ],  # his values on the chart's scale: a retry is compared on them
        }
        bad = S.position_problems(side, entry, data["stop"], data["target"], tick)
        if bad:
            raise Problem(
                422, "invalid", "A value is not allowed", bad[0]["detail"], bad
            )
        _write(cid, key, "round.placed", data)
        if named:
            _write(
                cid,
                f"{SERVER_KEY}named|{key}",
                "trade.checked",
                {
                    "round": rid,
                    "at": at,
                    "setup": setup_id,
                    "follows": False if setup_id is None else None,
                    "note": "",
                    "by": "him",
                },
            )
        c = course(cid)
    return 201, {}, _one(c, rid)


def _round_candles(c, rid, query):
    """The round's candles of one timeframe up to its moment, blinded: never a candle after the moment, the market never
    named, prices from 100 at the day's 07:00 open when the course says so."""
    import urllib.parse

    import simulator_blind as B

    q = urllib.parse.parse_qs(query or "")
    one = lambda k: (q.get(k) or [""])[0]  # noqa: E731
    tf = one("tf")
    if tf not in B.TF_MS or tf not in c["config"]["chart"]["timeframes"]:
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "This simulation's chart has "
            + ", ".join(c["config"]["chart"]["timeframes"])
            + ".",
            [{"pointer": "/tf", "detail": "a timeframe of the course"}],
        )
    try:
        frm, to = int(one("from")), int(one("to"))
    except ValueError as err:
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "from and to are times in milliseconds.",
            [{"pointer": "/from", "detail": "a time"}],
        ) from err
    r = c["rounds"][rid]
    s = S.shift(
        c, rid
    )  # the page asks and reads in shown times, the store answers in true ones
    frm, to = frm - s, to - s
    moment = r["moment"]
    span = B.TF_MS[tf]
    # never more than the store answers at once, nothing after the moment: an odd range is an empty answer, not an error
    frm, to = (
        max(frm, moment - (700 * 7 * B.DAY if tf == "1w" else 4000 * span)),
        min(to, moment),
    )  # 1w: 4,900 days of 1d, under the store's 5,000
    if frm > to:
        return (
            200,
            {},
            {
                "round": rid,
                "tf": tf,
                "moment": moment + s,
                "candles": [],
                "forming": None,
            },
        )
    if (
        tf == "1w"
    ):  # the store keeps no week: weeks from its days, the forming one from the minutes before the moment
        days = B.fetch(r["coin"], "1d", B._week_start(frm), to)
        today = max((x[0] for x in days if x[0] <= moment < x[0] + B.DAY), default=None)
        ones = B.minutes(r["coin"], today, moment) if today is not None else []
        closed, forming = B.weekly(days, ones, moment)
        closed = [x for x in closed if x[0] >= B._week_start(frm)]
    else:
        rows = B.fetch(r["coin"], tf, frm, to)
        start = max((x[0] for x in rows if x[0] <= moment < x[0] + span), default=None)
        ones = B.minutes(r["coin"], start, moment) if start is not None else []
        closed, forming = B.clip(rows, ones, tf, moment)
    if c["config"]["blindness"]["prices_as_percent"]:
        day_start = S.day_bounds(r["date"])[0]
        base = B.day_base(B.minutes(r["coin"], day_start - B.DAY, day_start), day_start)
        if not base:  # never the raw prices: they would name the market
            raise Problem(
                409,
                "no-open-price",
                "This day has no price at 07:00",
                "This day has no price at 07:00, so it cannot be shown. Open a new day.",
            )
        closed = B.scale(closed, base)
        forming = B.scale([forming], base)[0] if forming else None
    return (
        200,
        {},
        {
            "round": rid,
            "tf": tf,
            "moment": moment + s,
            "candles": [[x[0] + s, *x[1:]] for x in closed],
            "forming": [forming[0] + s, *forming[1:]] if forming else None,
        },
    )


def _one(c, rid):
    """One round as every answer about it gives it."""
    return S.view(c, rid, c["rounds"][rid])


def _ask(ask):
    """One call of Claude, or a Problem that says why it did not answer."""
    import claude_runner
    from http_utils import HttpError

    try:
        return claude_runner.ask_claude(ask)
    except HttpError as e:
        raise Problem(
            409 if e.code == "stopped" else 502,
            "stopped" if e.code == "stopped" else "claude-unavailable",
            "Claude did not answer",
            e.message,
        ) from None


def _trade_of(c, rid, at):
    """The position of a round at a moment, or a Problem."""
    pos = S.position_at(c["rounds"][rid], at) if _is_int(at) else None
    if not pos:
        raise Problem(
            409,
            "no-position",
            "No position then",
            "There is no position at this moment.",
        )
    return pos


def _at_of(c, rid, body):
    at = body.get("at")
    if not _is_int(at):
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "the position's moment",
            [{"pointer": "/at", "detail": "the position's moment"}],
        )
    return at - S.shift(c, rid)  # the position's true moment


def _closed(pos):
    if not pos.get("closed"):
        raise Problem(
            409,
            "trade-open",
            "The trade is still open",
            "Your reasons are kept once the trade has its result.",
        )


def _read_reasons(c, rid, read_body):
    """Claude's reading of his reasons for one trade, from his own words in its talk: a draft he edits, never kept."""
    import simulator_talk as T

    body = _body(read_body)
    at = _at_of(c, rid, body)
    pos = _trade_of(c, rid, at)
    _closed(pos)
    said = [x for x in (pos.get("lesson") or {}).get("said") or [] if x["by"] == "him"]
    if not said:
        raise Problem(
            409,
            "no-words",
            "Nothing said yet",
            "Tell Claude why you took this trade first. Your reasons are read from your words.",
        )
    reply = _ask(T.reasons_prompt(c, c["rounds"][rid], pos))
    return 200, {}, {"reasons": T.parse_reasons(reply, c)}


def _his_reasons(c, rid, headers, read_body):
    """His reasons for a trade, confirmed: {"at", "reasons": [{"id"?, "words"}]}. Only his word keeps them. A later
    confirmation replaces the trade's reasons."""
    key = _need_key(headers)
    body = _body(read_body)
    bad = (
        [{"pointer": "", "detail": "Only the trade's time and its reasons."}]
        if set(body) - {"at", "reasons"}
        else []
    )
    at = _at_of(c, rid, body)
    reasons, errors = P.check_reasons(body.get("reasons"))
    bad += errors
    if bad:
        raise Problem(422, "invalid", "A value is not allowed", bad[0]["detail"], bad)
    data = {"round": rid, "at": at, "reasons": reasons}
    cid = c["id"]
    with LOG.hold(cid):
        c = course(cid)
        if c["status"] != "locked":
            raise _not_playing("takes reasons")
        _closed(_trade_of(c, rid, at))
        # an id is one of his earlier reasons, or his words' own: never one made up
        data["reasons"] = list(
            {
                (x["id"] if x["id"] in c["reasons"] else P.reason_id(x["words"])): x[
                    "words"
                ]
                for x in reasons
            }.items()
        )
        data["reasons"] = [{"id": k, "words": w} for k, w in data["reasons"]]
        same = LOG.same_request(cid, key, "trade.explained", data)
        if same is False:
            raise _key_reused()
        if same:
            return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
        _write(cid, key, "trade.explained", data)
        c = course(cid)
    return 201, {}, _one(c, rid)


def _checked(c, rid, headers, read_body):
    """A trade's setup: {"at", "setup"} for Claude to read whether it follows the setup's parts, {"at", "setup",
    "follows"} for his own word, {"at", "setup": null} when it is none of his setups. The setup is named while the trade
    is open. Once it has its result the setup is locked, and only whether it follows may change (a review, 2026-11-22: a
    setup named after the result let a loser be left out of the measure)."""
    import simulator_talk as T

    key = _need_key(headers)
    body = _body(read_body)
    at = _at_of(c, rid, body)
    sid, follows = body.get("setup"), body.get("follows")
    if set(body) - {"at", "setup", "follows"} or (
        follows is not None and not isinstance(follows, bool)
    ):
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "The trade's time, its setup, and whether it follows it.",
            [{"pointer": "/follows", "detail": "true or false"}],
        )
    cid = c["id"]
    ask = {"round": rid, "at": at, "setup": sid, "follows": follows}

    def allowed(c):
        """The trade and the setup, or a Problem: a setup he keeps, never another one once the trade has its result."""
        if c["status"] != "locked":
            raise _not_playing("takes checks")
        pos = _trade_of(c, rid, at)
        setup = (c.get("setups") or {}).get(sid) if sid is not None else None
        if sid is not None and (not setup or setup.get("retired")):
            raise Problem(
                422,
                "invalid",
                "A value is not allowed",
                "Pick one of the setups you keep, or none of them.",
                [{"pointer": "/setup", "detail": "one of the setups you keep"}],
            )
        moved = c["rounds"][rid]["moment"] > pos["at"]
        if (pos.get("check") and pos["check"]["setup"] != sid) or (
            (pos.get("closed") or moved) and not pos.get("check")
        ):
            raise Problem(
                409,
                "setup-locked",
                "Its setup is fixed",
                "A trade's setup is named when it is placed. Now only whether it follows can change.",
            )
        return pos, setup

    with LOG.hold(cid):
        c = course(cid)
        ev = LOG.event_of(cid, key)
        if ev:
            if (
                ev["type"] != "trade.checked"
                or (ev.get("data") or {}).get("ask") != ask
            ):
                raise _key_reused()
            return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
        if LOG.key_used(cid, key):
            raise _key_reused()
        pos, setup = allowed(c)
        r = c["rounds"][rid]
    if sid is None:
        data = {"follows": False, "note": "None of your setups.", "by": "him"}
    elif follows is not None:
        data = {"follows": follows, "note": "", "by": "him"}
    else:
        data = {**T.parse_check(_ask(T.check_prompt(c, r, pos, setup))), "by": "claude"}
    with LOG.hold(cid):
        c = course(cid)
        if LOG.event_of(cid, key):
            return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
        allowed(c)  # again: a retire or the result may have come while Claude read it
        _write(
            cid,
            key,
            "trade.checked",
            {"round": rid, "at": at, "setup": sid, **data, "ask": ask},
        )
        c = course(cid)
    return 201, {}, _one(c, rid)


def _setups(method, cid, rest, headers, read_body):
    """His setups: POST writes one in his words, POST draft asks Claude for a draft, POST <id>/retire stops keeping one."""
    import simulator_talk as T

    c = course(cid)
    if not c:
        read_body()
        raise _not_found()
    if method != "POST" or len(rest) > 2:
        read_body()
        raise Problem(
            405,
            "method-not-allowed",
            "Not allowed",
            "A setup is written, drafted or retired. The path reads them.",
            headers={"Allow": "POST"},
        )
    if rest == ["draft"]:
        read_body()
        if not any(
            p.get("reasons")
            for r in c["rounds"].values()
            for p in r.get("positions") or []
        ):
            raise Problem(
                409,
                "no-reasons",
                "No reasons yet",
                "Your setups are drafted from the reasons you kept.",
            )
        return 200, {}, {"setups": T.parse_setups(_ask(T.setups_prompt(c)), c)}
    key = _need_key(headers)
    body = _body(read_body)
    if len(rest) == 2 and rest[1] == "retire":
        with LOG.hold(cid):
            c = course(cid)
            if c["status"] != "locked":
                raise _not_playing("takes setups")
            if rest[0] not in c["setups"]:
                raise Problem(
                    404,
                    "setup-not-found",
                    "No such setup",
                    "This simulation has no setup with this id.",
                )
            same = LOG.same_request(cid, key, "setup.retired", {"id": rest[0]})
            if same is False:
                raise _key_reused()
            if not same:
                _write(cid, key, "setup.retired", {"id": rest[0]})
            c = course(cid)
        return 200, {}, P.path(c)
    if rest:
        raise Problem(404, "not-found", "Not found", "No such address in the API.")
    with LOG.hold(cid):
        c = course(cid)
        if c["status"] != "locked":
            raise _not_playing("takes setups")
        sid = (
            body.get("id") or "s" + hashlib.sha256(key.encode("utf-8")).hexdigest()[:10]
        )
        if body.get("id") is not None and body["id"] not in c["setups"]:
            raise Problem(
                404,
                "setup-not-found",
                "No such setup",
                "This simulation has no setup with this id.",
            )
        keys = P.trade_keys(c)
        setup, bad = P.check_setup(body, keys)
        if bad:
            raise Problem(
                422, "invalid", "A value is not allowed", bad[0]["detail"], bad
            )
        data = {"id": sid, **setup}
        same = LOG.same_request(cid, key, "setup.written", data)
        if same is False:
            raise _key_reused()
        if not same:
            _write(cid, key, "setup.written", data)
        c = course(cid)
    return 201, {}, P.path(c)


def _graduate(cid, headers, read_body):
    """The course becomes a system, on his word, once level 4 has passed: its setups measured and the account passed."""
    key = _need_key(headers)
    read_body()
    with LOG.hold(cid):
        c = course(cid)
        if not c:
            raise _not_found()
        same = LOG.same_request(cid, key, "course.graduated", {})
        if same is False:
            raise _key_reused()
        if same:
            import system_rules

            system_rules.setups_file(
                c
            )  # a retry still lists the rules a crash left out
            return 200, {"Idempotent-Replayed": "true"}, _answer(200, c)[2]
        c = _settle_ended(cid)
        if S.open_position(c):
            raise Problem(
                409,
                "trade-open",
                "A trade is still open",
                "Let the day reach that trade's end first, then graduate.",
            )
        if not P.path(c)["can_graduate"]:
            raise Problem(
                409,
                "not-ready",
                "Not ready to graduate",
                "A simulation graduates once level 4 has passed: every setup you keep measured on enough trades, and the account passed.",
            )
        _write(cid, key, "course.graduated", {})
        import system_rules

        system_rules.setups_file(
            course(cid)
        )  # a system again: its kept rules run live again
        c = course(cid)
    return _answer(200, c)


def _seen_everywhere():
    """The dates seen in every course: the trader is one person, what he saw in one course he has seen."""
    out = set()
    for c in courses():
        out |= set(c.get("seen") or {})
    return out


def _rules(method, rest, read_body):
    """A system's rules (system_rules.py): GET lists them, POST <setup>/draft has Claude write one, POST <setup>/keep
    keeps the draft on his word."""
    import system_rules as R
    from http_utils import HttpError

    c = course(rest[0]) if re.fullmatch(COURSE_ID, rest[0]) else None
    if not c or c["status"] != "graduated":
        read_body()
        raise Problem(
            404,
            "system-not-found",
            "No such system",
            "No simulation with this id graduated.",
        )
    if (
        rest[1] == "backtest"
    ):  # the system's backtest: GET reads where it stands, POST starts it
        read_body()
        if len(rest) != 2 or method not in ("GET", "POST"):
            raise Problem(
                405,
                "method-not-allowed",
                "Not allowed",
                "The backtest is read or started.",
                headers={"Allow": "GET, POST"},
            )
        if method == "GET":
            return 200, {}, R.backtest_state(c["id"])
        got = R.start_backtest(c)
        if got.get("refused"):
            raise Problem(409, "no-rule", "No rule kept", got["refused"])
        return 202, {}, got
    if len(rest) == 2:
        if method != "GET":
            read_body()
            raise Problem(
                405,
                "method-not-allowed",
                "Not allowed",
                "The rules are read here.",
                headers={"Allow": "GET"},
            )
        return 200, {}, {"rules": R.rules(c)}
    sid = rest[2]
    s = (c.get("setups") or {}).get(sid)
    if (
        len(rest) != 4
        or method != "POST"
        or rest[3] not in ("draft", "keep", "rework", "discard")
    ):
        read_body()
        raise Problem(404, "not-found", "Not found", "No such address in the API.")
    if not s or s.get("retired"):
        read_body()
        raise Problem(
            404,
            "setup-not-found",
            "No such setup",
            "This system keeps no setup with this id.",
        )
    if (
        rest[3] == "rework"
    ):  # back to the Simulator: the rule stops, the simulation reopens for his words
        read_body()
        with LOG.hold(c["id"]):
            c = course(c["id"])
            if c["status"] != "graduated":
                raise Problem(
                    409,
                    "not-a-system",
                    "Not a system now",
                    "This simulation is already back in the Simulator.",
                )
            got = R.rework(c, sid)
            if got.get("refused"):
                raise Problem(
                    409, "backtest-running", "The backtest is running", got["refused"]
                )
            _write(
                c["id"],
                f"{SERVER_KEY}rework|{sid}|{c['version']}",
                "course.reopened",
                {"setup": sid},
            )
            c = course(c["id"])
        return 200, {}, _answer(200, c)[2]
    if rest[3] == "discard":  # the draft dropped, the kept rule as it was
        read_body()
        R.discard(c, sid)
        return 200, {}, {"rules": R.rules(c)}
    if rest[3] == "keep":
        read_body()
        got = R.keep(c, sid)
        if got.get("refused"):
            raise Problem(409, "rule-not-kept", "The rule was not kept", got["refused"])
        return 200, {}, {"rules": R.rules(c)}
    body = _body(read_body)
    note = body.get("note")
    if note is not None and (
        not isinstance(note, str) or not 1 <= len(note.strip()) <= 2000
    ):
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "Your words on the draft, 1 to 2000 characters.",
            [{"pointer": "/note", "detail": "1 to 2000 characters"}],
        )
    try:
        got = R.draft(c, sid, note.strip() if note else None)
    except HttpError as e:
        raise Problem(
            409 if e.code == "stopped" else 502,
            "stopped" if e.code == "stopped" else "claude-unavailable",
            "Claude did not answer",
            e.message,
        ) from None
    if got.get("refused"):
        raise Problem(
            422,
            "rule-refused",
            "The rule was not written",
            f"{got['refused']} Let Claude write it again.",
        )
    return 200, {}, {"rules": R.rules(c)}


def _systems(method, rest, read_body=lambda: b""):
    """The systems: the courses that graduated, read only (a course graduates on his word once level 4 passed), and
    their rules."""
    if len(rest) >= 2 and rest[1] in ("rules", "backtest"):
        return _rules(method, rest, read_body)
    if len(rest) > 1:
        raise Problem(404, "not-found", "Not found", "No such address in the API.")
    if method != "GET":
        raise Problem(
            405,
            "method-not-allowed",
            "Not allowed",
            "A system is read. It comes from a simulation that graduated.",
            headers={"Allow": "GET"},
        )
    if not rest:
        return (
            200,
            {},
            {"systems": [_light(c) for c in courses() if c["status"] == "graduated"]},
        )
    c = course(rest[0]) if re.fullmatch(COURSE_ID, rest[0]) else None
    if not c or c["status"] != "graduated":
        raise Problem(
            404,
            "system-not-found",
            "No such system",
            "No simulation with this id graduated.",
        )
    return _answer(200, c)


def handle(method, path, headers, read_body, query=""):
    """One /api/v1/ request: (status, headers, payload). A refusal is a Problem raised inside, answered here."""
    try:
        if method == "HEAD":
            method = "GET"  # the same headers, the server sends no body
        parts = [p for p in path.split("/") if p][2:]  # after /api/v1
        if parts[:1] == ["systems"]:
            return _systems(method, parts[1:], read_body)
        if parts[:1] != ["courses"]:
            raise Problem(404, "not-found", "Not found", "No such address in the API.")
        rest = parts[1:]
        if not rest:
            if method == "GET":
                return 200, {}, {"courses": [_light(c) for c in courses()]}
            if method == "POST":
                return _create(headers, read_body)
            raise Problem(
                405,
                "method-not-allowed",
                "Not allowed",
                "The list of simulations is read or added to.",
                headers={"Allow": "GET, POST"},
            )
        cid = rest[0]
        if len(rest) == 1:
            if method == "GET":
                c = course(cid)
                if not c:
                    raise _not_found()
                return _answer(200, c)
            raise Problem(
                405,
                "method-not-allowed",
                "Not allowed",
                "A simulation is never deleted. Archive it instead.",
                headers={"Allow": "GET"},
            )
        if rest[1:2] == ["rounds"]:
            return _rounds(method, cid, rest[2:], headers, read_body, query)
        if rest[1:] == ["path"]:
            if method != "GET":
                read_body()
                raise Problem(
                    405,
                    "method-not-allowed",
                    "Not allowed",
                    "The path is read. It fills from his trades.",
                    headers={"Allow": "GET"},
                )
            c = course(cid)
            if not c:
                raise _not_found()
            return 200, {}, P.path(c)
        if rest[1:2] == ["setups"]:
            return _setups(method, cid, rest[2:], headers, read_body)
        if rest[1:] == ["graduate"] and method == "POST":
            return _graduate(cid, headers, read_body)
        if rest[1:] == ["archive"] and method == "POST":
            return _archive(cid, headers, read_body)
        raise Problem(404, "not-found", "Not found", "No such address in the API.")
    except Problem as p:
        return p.status, p.headers, p
