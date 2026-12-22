"""The Simulator's simulations (docs/simulator-design.md), a course in the code: /api/v1/courses.

A course is his path of days. It is made ready to play in one request, with his style and his sessions, archived, never
deleted. Everything about a course is read from its events (simulator_events.py): created (with its whole configuration, so a
later change of the defaults never changes a course), archived, graduated, and the events of its days.

The API (tests/test_simulator_courses.py):
  GET  /api/v1/courses                         the list, light: id, name, status, version, times
  POST /api/v1/courses                         a new course: {name, style, sessions}. Its id comes from the Idempotency-Key,
                                               so a double click or a retry can only ever make one course.
  GET  /api/v1/courses/{id}                    one course with its configuration. ETag: its version (its last event's number).
  POST /api/v1/courses/{id}/archive            archived: read only until he takes it out again (unarchive)
  POST /api/v1/courses/{id}/unarchive|delete|restore|rename   a delete keeps its events, Settings restores it
  POST /api/v1/courses/{id}/rounds             a day dealt: {"kind": "blind"}
  GET  /api/v1/courses/{id}/rounds[/{round}]   its days, or one
  POST .../rounds/{round}/moves                the day's moment moved forward: {"to"}
  GET  .../rounds/{round}/candles              the day's candles of one timeframe up to its moment, blinded
  PUT  .../rounds/{round}/drawings             his drawings on the day: {"put", "drop", "ages", "back"} or {"drawings"}
  POST .../rounds/{round}/positions            a position at the moment's price: {"side", "stop", "target", "at"}
  POST .../rounds/{round}/talk                 the talk of a position ({"at"}) or of the day: {"words"} or {"start": true}
  GET  /api/v1/systems[/{id}]                  the simulations he made a system, read only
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

import drawing_changes
import node_path
import shared
import simulator_events as E
import simulator_rounds as S

log = logging.getLogger("nexus")

COURSE_ID = E.COURSE_ID
ROOT = os.path.join(shared.JOURNAL_DIR, "simulator")
LOG = E.EventLog(ROOT)
PROBLEM_BASE = "/api/v1/problems/"

WINDOWS = [
    "asia",
    "london",
    "after_london",
    "ny_am",
    "ny_midday",
    "ny_pm",
    "after_ny_pm",
]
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
        "day_from": ("int", 0, 23),  # the Berlin hour a day starts at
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


GRADES = ("A", "B", "C")  # his grade of a trade, before its result
WORDS_MAX = 2000  # a reason of his: what broke a plan, why he passed, a note
DAY_FROM = 0  # a day is the whole Berlin day, 00:00 to 23:59 (docs/simulator-design.md, decision 39)


# the gate numbers of PLAN.md, its defaults until he writes his own: a simulation keeps the copy it was made with
GATES = {
    "batch": 40,
    "session_windows": 20,
    "gate3": {"agreement": 0.8, "batches_in_a_row": 2},
    "gate4": {"r_a_trade": 0.2, "trades": 300, "days": 150},
    "gate5": {"passed_to_failed": 2},
    "gate6": {"trades": 50, "weeks": 8},
}


def markets_all():
    import markets

    return list(markets.COINS)


def _his_markets():
    """His market list in Settings (empty: every market of his Kraken list)."""
    import markets
    import settings_store

    mine = [
        x
        for x in settings_store.load_settings().get("coins") or []
        if x in markets.COINS
    ]
    return mine or list(markets.COINS)


def _his_rules():
    """A copy of his account's rules as Settings hold them now: a later change of Settings never rewrites a result."""
    import settings_store

    got = settings_store.load_settings()
    a = got.get("account") or {}
    return {k: a.get(k) for k in ("size", "passPct", "floorPct", "dayLossPct")} | {
        "riskPct": got.get("riskPct"),
        "guard": got.get(
            "guard"
        ),  # the bodyguard's rules (live_guard.py), None for none
    }


def _markets_of(value, pointer="/markets"):
    """The markets a simulation trades: a list of his Kraken markets, at least one, each once."""
    import markets

    if (
        not isinstance(value, list)
        or not value
        or any(x not in markets.COINS for x in value)
        or len(set(value)) != len(value)
    ):
        e = [
            {
                "pointer": pointer,
                "detail": "one or more markets of your list, each once",
            }
        ]
        raise Problem(422, "invalid", "A value is not allowed", e[0]["detail"], e)
    return sorted(value)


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
                "day_from": DAY_FROM,
            },
            "windows": {"checkpoints": list(WINDOWS), "context": ["asia"]},
            "chart": {
                "timeframes": list(TIMEFRAMES),
                "indicators": [
                    i for i in INDICATORS if i not in ("sr_channels", "rsi", "volume")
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

    def __init__(
        self, status, kind, title, detail, errors=None, headers=None, more=None
    ):
        super().__init__(detail)
        self.status, self.kind, self.title, self.detail = status, kind, title, detail
        self.errors, self.headers, self.more = errors or [], headers or {}, more or {}

    def body(self):
        out = {
            "type": PROBLEM_BASE + self.kind,
            "title": self.title,
            "status": self.status,
            "detail": self.detail,
        }
        if self.errors:
            out["errors"] = self.errors
        out.update(self.more)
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
        "A system keeps its days as they are. An archived simulation, and one from an earlier build, is kept as it was.",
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


_OTHER_FOLDS = {}


def _other_folds():
    """Each event type of the modules built on the course, to the fold that takes it: built once, a lookup an event."""
    if not _OTHER_FOLDS:
        import simulator_conditions as K
        import simulator_how as H

        _OTHER_FOLDS.update({t: H.fold for t in H.EVENTS})
        _OTHER_FOLDS.update({t: K.fold for t in K.EVENTS})
        import simulator_check as X

        _OTHER_FOLDS.update({t: X.fold for t in X.EVENTS})
        import simulator_scout as B

        _OTHER_FOLDS.update({t: B.fold for t in B.EVENTS})
        import simulator_exam as E

        _OTHER_FOLDS.update(
            {t: (lambda c, e: c) for t in E.EVENTS}
        )  # the ledger holds the exam: the event says he asked
        import simulator_mine as M

        _OTHER_FOLDS.update({t: M.fold for t in M.EVENTS})
        import simulator_variants as V

        _OTHER_FOLDS.update({t: V.fold for t in V.EVENTS})
        import simulator_guard as G

        _OTHER_FOLDS.update({t: G.fold for t in G.EVENTS})
        import simulator_ideas as I

        _OTHER_FOLDS.update({t: I.fold for t in I.EVENTS})
    return _OTHER_FOLDS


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
        config = json.loads(json.dumps(d["config"]))
        if isinstance(config.get("days"), dict):
            # a simulation made before the day started at 00:00 has no hour in its settings: it keeps 07:00, so its
            # saved moments and prices stay where they were
            config["days"].setdefault("day_from", 7)
        for part, value in config.items():
            check_part(part, value)
        return {
            "id": cid,
            "status": "locked",  # made ready to play: its settings never change
            "config": config,  # its own copy: the log's cache of keys keeps the event as read (a review, 2026-11-21: a later change wrote into it and a retried create was refused)
            "created_at": e["berlin"],
            "created_ms": e["at"],
            "archived_at": None,
            "graduated_at": None,
            "rounds": {},  # r<n> -> the round as dealt (the market and the date: never in an answer while hidden)
            # the markets it trades (None: one made before, every market), and its copy of his rules and the gates
            "markets": d.get("markets")
            if isinstance(d.get("markets"), list) and d.get("markets")
            else None,
            "rules": d.get("rules") if isinstance(d.get("rules"), dict) else None,
            "gates": d.get("gates") if isinstance(d.get("gates"), dict) else None,
            "kind": "search"
            if d.get("kind") == "search"
            else None,  # the Search page's space (A9)
            "copied_from": d.get("copied_from")
            if isinstance(d.get("copied_from"), str)
            else None,
            "paused": False,  # he paused it: no new day is dealt until he resumes it
            "seen": {},  # the Berlin dates seen, on every market at once
            "version": e["n"],
        }
    if c is None:
        return c
    other = _other_folds().get(t)
    if other:
        return other(
            c, e
        )  # how you trade (simulator_how.py), conditions and locks (simulator_conditions.py)
    if t == "course.configured":
        if c["rounds"]:
            return c  # frozen once a window was served: the route refuses it, a hand edit is not taken either
        if isinstance(d.get("windows"), dict):
            c["config"]["windows"] = d["windows"]
        if isinstance(d.get("style"), str):
            c["config"]["goal"]["style"] = d["style"]
        if isinstance(d.get("markets"), list) and d["markets"]:
            c["markets"] = d["markets"]
        return c
    if t == "course.markets_added":
        new = [x for x in d.get("markets") or [] if isinstance(x, str)]
        if (
            c["rounds"] and new
        ):  # only once frozen: before, the settings change the list itself
            have = c.get("markets") or markets_all()
            c["markets"] = sorted(set(have) | set(new))
            later = c.setdefault("added_later", {})
            for x in new:
                if x not in have:
                    later[x] = str(e["berlin"])[:10]
        return c
    if t == "course.archived":
        c["was"] = c[
            "status"
        ]  # what it goes back to when he takes it out of the archive
        c["status"], c["archived_at"] = "archived", e["berlin"]
    elif t == "course.unarchived":
        if c["status"] == "archived":
            c["status"], c["archived_at"] = c.pop("was", "locked"), None
    elif t == "course.deleted":
        if c["status"] != "deleted":
            c["was_deleted"] = c["status"]
            c["status"], c["deleted_at"] = "deleted", e["berlin"]
    elif t == "course.restored":
        if c["status"] == "deleted":
            c["status"], c["deleted_at"] = c.pop("was_deleted", "locked"), None
    elif t == "course.paused":
        c["paused"] = True
    elif t == "course.resumed":
        c["paused"] = False
    elif t == "course.renamed":
        c["renamed"] = (
            str(d.get("name") or "") or None
        )  # his settings never change, the name is not one of them
    elif t == "course.graduated":
        if c["status"] != "locked":
            return c  # only a playing course graduates: an event out of order is passed over
        c["status"], c["graduated_at"] = "graduated", e["berlin"]
        c["release"] = (
            d.get("release") or []
        )  # what Live trades: each earned setup's locked version
    elif t == "round.dealt":
        if c["status"] != "locked" or d.get("kind") not in ("blind", "window"):
            return c  # a round of a course that is not playing, or of a kind this code does not know, is passed over
        start, end = S.day_bounds(str(d["date"]), S.day_from(c))
        c["rounds"][f"r{e['n']}"] = {
            "kind": d.get("kind"),
            "idea": d.get("idea") if d.get("kind") == "window" else None,
            "coin": str(d["coin"]),
            "date": str(d["date"]),
            "at": e["berlin"],
            "start": start,
            # the day's number: a day set aside gives its number back to the next one dealt
            "n": 1
            + max(
                (
                    x.get("n") or 0
                    for x in c["rounds"].values()
                    if x.get("status") != "set aside"
                ),
                default=0,
            ),
            # a window opens at its window's close (PLAN.md Chapter 4), a blind day at the day's start
            "moment": d["moment"]
            if d.get("kind") == "window"
            and isinstance(d.get("moment"), int)
            and start <= d["moment"] < end
            else start,
            "end": end,
            # PLAN.md Chapter 2: a market added after the freeze, its windows marked
            **(
                {"added_later": True}
                if str(d["coin"]) in (c.get("added_later") or {})
                else {}
            ),
        }
        c["seen"][str(d["date"])] = 1
    elif t == "round.moved":
        r = c["rounds"].get(d.get("round"))
        to = d.get("to")
        if (
            not r
            or S.closed_day(r)
            or not _is_int(to)
            or not r["moment"] < to <= r["end"]
        ):
            return c  # a move back, past the day, on a day he ended or of no round is passed over
        r["moment"] = to
        r.setdefault("moved", []).append(
            [e["n"], to]
        )  # when the day reached each moment
    elif t == "round.placed":
        r = c["rounds"].get(d.get("round"))
        if (
            c["status"] != "locked"
            or not r
            or S.closed_day(r)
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
            | {
                "placed": e["berlin"],
                "n": e["n"],
                "id": f"p{e['n']}",
                "plan": d.get("plan") is True,
                "grade": d.get("grade") if d.get("grade") in GRADES else None,
            }
        )
    elif t == "round.state":
        pos = S.position_of(c["rounds"].get(d.get("round")) or {}, d)
        if pos and "state" not in pos and isinstance(d.get("state"), dict):
            pos["state"] = d[
                "state"
            ]  # the engine's entry state at its minute, frozen once
    elif t == "round.cancelled":
        r = c["rounds"].get(d.get("round"))
        pos = S.position_of(r or {}, d)
        why = d.get("why")
        if (
            c["status"] != "locked"
            or not pos
            or not pos.get("plan")
            or "fill" in pos
            or pos.get("closed")
            or S.closed_day(r)
            or d.get("from") != r["moment"]
            or not isinstance(why, str)
            or not why.strip()
        ):
            return c  # a withdrawal the API would refuse: passed over
        pos["closed"] = {
            "exit": "cancelled",  # his own doing, with what broke it. The market's is "void"
            "R": None,
            "closed_at": r["moment"],
            "mins": None,
            "gap": False,
            "why": why.strip(),
            "ran_to": r["moment"],
        }
    elif t == "round.submitted":
        r = c["rounds"].get(d.get("round"))
        pos = S.position_of(r or {}, d)
        if (
            c["status"] != "locked"
            or not pos
            or not pos.get("closed")
            or pos.get("submitted")
        ):
            return c  # a trade with no outcome yet, or submitted before: passed over
        pos["submitted"] = e["berlin"]
    elif t == "round.why":
        r = c["rounds"].get(d.get("round"))
        if r and not S.closed_day(r) and isinstance(d.get("claims"), list):
            r.setdefault("whys", []).append(
                {
                    "at": d.get("at"),
                    "words": d.get("words"),
                    "claims": d["claims"],
                    "candidates": d.get("candidates") or [],
                    "outcomes": {},
                }
            )
    elif t == "round.claim_outcome":
        r = c["rounds"].get(d.get("round"))
        whys = (r or {}).get("whys") or []
        w, i = d.get("why"), d.get("claim")
        if (
            _is_int(w)
            and 0 <= w < len(whys)
            and _is_int(i)
            and 0 <= i < len(whys[w]["claims"])
        ):
            whys[w]["outcomes"][str(i)] = {
                "outcome": d.get("outcome"),
                "words": d.get("words"),
                "at": e["berlin"],
            }
            if d.get("outcome") == "meaning" and d.get("words"):
                # we mean different things: a new field, in the simulation's glossary (PLAN.md Chapter 5)
                entry = {"term": whys[w]["claims"][i]["words"], "means": d["words"]}
                if entry not in c.setdefault(
                    "glossary", []
                ):  # one entry a word and meaning (the review of Chapter 5, L1)
                    c["glossary"].append(entry)
            if d.get("outcome") == "engine":
                # the engine is wrong: its snapshot kept as a bug, to check against the TradingView indicator
                c.setdefault("bugs", []).append(
                    {
                        "round": d.get("round"),
                        "claim": whys[w]["claims"][i],
                        "at": e["berlin"],
                    }
                )
    elif t == "round.noted":
        r = c["rounds"].get(d.get("round"))
        words = d.get("words")
        if (
            c["status"] != "locked"
            or not r
            or S.closed_day(r)
            or d.get("at") != r["moment"]
            or not isinstance(words, str)
            or not words.strip()
        ):
            return c
        r.setdefault("notes", []).append(
            {
                "kind": "hindsight",
                "words": words.strip(),
                "at": r["moment"],
                "said": e["berlin"],
            }
        )
    elif t == "round.looked":
        r = c["rounds"].get(d.get("round"))
        if (
            c["status"] != "locked"
            or not r
            or S.closed_day(r)
            or d.get("tf") not in TIMEFRAMES
            or d.get("at") != r["moment"]
        ):
            return c
        r.setdefault("looked", []).append({"tf": d["tf"], "at": r["moment"]})
    elif t == "round.ended":
        r = c["rounds"].get(d.get("round"))
        ps = (r or {}).get("positions") or []
        why = d.get("why")
        if (
            c["status"] != "locked"
            or not r
            or S.closed_day(r)
            or any(not p.get("closed") or not p.get("submitted") for p in ps)
            or (not ps and (not isinstance(why, str) or not why.strip()))
        ):
            return c
        r["status"], r["pass"] = "done", not ps
        r["why"] = why.strip() if isinstance(why, str) and why.strip() else None
        r["ended"] = e["berlin"]
    elif t == "round.edited":
        r = c["rounds"].get(d.get("round"))
        why = d.get("why")
        if (
            c["status"] != "locked"
            or not r
            or r.get("status") != "done"
            or not isinstance(why, str)
            or not why.strip()
            or why.strip() == r.get("why")
        ):
            return c
        # the day as it was saved is kept under the new one, never written over
        r.setdefault("earlier", []).append({"why": r.get("why"), "until": e["berlin"]})
        r["why"] = why.strip()
    elif t == "round.known":
        r = c["rounds"].get(d.get("round"))
        if c["status"] != "locked" or not r or S.closed_day(r) or r.get("positions"):
            return c
        r["status"] = "set aside"
    elif t == "round.replanned":
        r = c["rounds"].get(d.get("round"))
        pos = S.position_of(r or {}, d)
        if (
            c["status"] != "locked"
            or not pos
            or not pos.get("plan")
            or "fill" in pos
            or pos.get("closed")
            or d.get("from") != r["moment"]
            or r["moment"] >= r["end"]
            or S.position_problems(
                pos["side"], d.get("entry"), d.get("stop"), d.get("target"), pos["tick"]
            )
        ):
            return c  # a change the API would refuse (filled, over, another moment, a value): passed over
        pos.setdefault("earlier", []).append(
            {
                "entry": pos["entry"],
                "stop": pos["stop"],
                "target": pos["target"],
                "from": pos.get("from", pos["at"]),
            }
        )
        pos["entry"], pos["stop"], pos["target"] = d["entry"], d["stop"], d["target"]
        pos["from"] = d["from"]
    elif t == "round.filled":
        r = c["rounds"].get(d.get("round"))
        pos = S.position_of(r or {}, d)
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
        pos["fill"], pos["filled_at"] = fill, filled_at
    elif t == "round.drawn":
        r = c["rounds"].get(d.get("round"))
        if c["status"] != "locked" or not r or S.closed_day(r):
            return c  # drawings the API would refuse
        # only a round's last drawings that pass count: they are checked once the fold is done, from the last back (a
        # course of 20,000 events read too slowly when every list was checked)
        r.setdefault("_drawn", []).append((e["n"], d.get("drawings"), d.get("dropped")))
        return c
    elif t == "lesson.said":
        r = c["rounds"].get(d.get("round"))
        if c["status"] != "locked" or not r:
            return c
        if d.get("at") is None:  # the day's own talk
            holder, field = r, "talk"
        else:
            holder, field = S.position_of(r, d), "lesson"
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
            {"by": d["by"], "words": words.strip(), "at": e["berlin"], "n": e["n"]}
        )
        if d.get("about") is not None and d["by"] == "him" and field == "lesson":
            # said in a later trade's talk about an earlier one: review of the earlier trade, after its entry
            ps = r.get("positions") or []
            earlier = next(
                (p for p in ps[: ps.index(holder)] if p["id"] == d["about"]), None
            )
            if earlier:
                earlier.setdefault("review", []).append(
                    {
                        "words": words.strip(),
                        "from": holder["id"],
                        "at": e["berlin"],
                        "n": e["n"],
                    }
                )
    elif t == "round.closed":
        r = c["rounds"].get(d.get("round"))
        pos = S.position_of(r or {}, d)
        closed_at, R = d.get("closed_at"), d.get("R")
        if (
            not pos
            or pos.get("closed")
            or d.get("exit")
            not in ("stop", "target", "no trade", "open", "not triggered", "void")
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
        for k in (
            "worst_R",
            "best_R",
            "stop_pct",
        ):  # saved with the result (PLAN.md Chapter 4)
            if S._num(d.get(k)):
                pos["closed"][k] = d[k]
        if d["exit"] == "not triggered":
            # the price came to the entry and did not trade through it: said, never counted as a trade
            pos["closed"]["touched"] = d.get("touched") is True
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
        c["name"] = c.get("renamed") or c["config"]["goal"]["name"]
        for r in c["rounds"].values():
            for n, raw, dropped in reversed(r.pop("_drawn", [])):
                kept, bad = S.drawings_of(raw)
                if not bad:  # drawings the API would refuse are passed over
                    r["drawings"], r["drawings_dropped"] = kept, dropped or {}
                    c["version"] = max(c["version"], n)
                    break
    return c


def course(cid):
    """The course as its events tell it, or None. Kept until its file changes."""
    got = _course_and_stat(cid)
    return got[1] if got else None


def _course_and_stat(cid):
    """(the events file's stat, the course as those events tell it), the one pair a read made, or None. The list's
    summary takes this pair: never a newer pair another request stored meanwhile (the review of 2026-11-25)."""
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
            return stat, json.loads(json.dumps(hit[1]))
    got = LOG.read(cid)
    c = _fold(cid, got["events"])
    # a log that holds events this code no longer knows was written by an earlier build: the simulation is kept as it
    # was and read only (the old plan (git 118643b9^), phase 1). Its days were dealt and judged by other rules than today's.
    # A system of that build too: its rules no longer run, and what it did after those events cannot be read
    if c and c["status"] not in ("archived", "deleted") and got["unknown"]:
        c["status"] = "before"
    with _FOLD_LOCK:
        _FOLD[path] = (stat, c)
    return stat, (json.loads(json.dumps(c)) if c else None)


# ---- the list's summary: each simulation's line on the first page, all in one file beside the simulations
# (list-summary.json), so the first list after a start opens one file instead of reading every event of every simulation.
# Each line names its events file's size and time and the code that made it: any other file or code and it is not used,
# and that simulation's events are read again. The events stay the only truth: the summary is only ever added beside
# them. One file, not one a simulation: a file just written is slow to open the first time on this machine (measured
# 2026-11-25: 20 ms an open, then 0.5 ms), and one file pays that once.
def _summary_code():
    """The hash of the whole code a summary line comes from: every simulator module and the readable days, read as
    files. A fold reaches into several of them, so a change to any one is a change of the summary (the review of
    2026-11-25 found a hash of a few functions missed _fold_one and the days' rules)."""
    here = os.path.dirname(os.path.abspath(__file__))
    h = hashlib.sha256()
    for f in sorted(os.listdir(here)):
        if f.endswith(".py") and (
            f.startswith("simulator_") or f == "readable_days.py"
        ):
            with open(os.path.join(here, f), "rb") as fh:
                h.update(f.encode() + bytes([0]) + fh.read())
    return h.hexdigest()[:16]


_SUMMARY_CODE = None
_SUMMARY_LOCK = threading.Lock()


def _summary_path():
    return os.path.join(ROOT, "list-summary.json")


def _read_summaries():
    try:
        with open(_summary_path(), encoding="utf-8") as f:
            got = json.load(f)
        return got if isinstance(got, dict) else {}
    except (OSError, ValueError):
        return {}  # none yet, or broken: every line is read from the events


def _light_of(cid, saved, code):
    """(light, status, created_ms, a new line or None) of one simulation: from memory when its events did not change
    since they were read, else from the summary's line when it matches its events and this code, else from its events.
    None when it is not a simulation."""
    path = os.path.join(ROOT, cid, "events.jsonl")
    try:
        st = os.stat(path)
    except OSError:
        return None
    stat = [st.st_size, st.st_mtime_ns]
    line = saved.get(cid)
    with _FOLD_LOCK:
        hit = _FOLD.get(path)
    if hit and list(hit[0]) == stat and hit[1]:
        c = hit[1]
        fresh = not (
            isinstance(line, dict)
            and line.get("stat") == stat
            and line.get("code") == code
        )
        light = _light(c)
        return (
            light,
            c["status"],
            c["created_ms"],
            (
                {
                    "stat": stat,
                    "code": code,
                    "light": light,
                    "status": c["status"],
                    "created_ms": c["created_ms"],
                }
                if fresh
                else None
            ),
        )
    try:
        if line.get("stat") == stat and line.get("code") == code:
            return line["light"], line["status"], line["created_ms"], None
    except (AttributeError, KeyError, TypeError):
        pass  # no line, a broken one or an old one: the events are read
    got = _course_and_stat(
        cid
    )  # the one pair this read made: its stat and the content it read
    if not got or not got[1]:
        return None
    read_stat, c = got
    light = _light(c)
    return (
        light,
        c["status"],
        c["created_ms"],
        {
            "stat": list(read_stat),
            "code": code,
            "light": light,
            "status": c["status"],
            "created_ms": c["created_ms"],
        },
    )


def light_list(deleted=False):
    """The first page's list: each simulation's line in the order made, a deleted one only when asked (Settings). The
    summary is written again when a line changed, never by a change to a simulation itself."""
    global _SUMMARY_CODE
    _SUMMARY_CODE = _SUMMARY_CODE or _summary_code()
    saved = _read_summaries()
    got = {cid: _light_of(cid, saved, _SUMMARY_CODE) for cid in LOG.courses()}
    got = {cid: x for cid, x in got.items() if x}
    if any(x[3] for x in got.values()) or set(saved) - set(got):
        lines = {cid: (x[3] or saved[cid]) for cid, x in got.items()}
        with _SUMMARY_LOCK:
            tmp = _summary_path() + ".tmp"
            try:
                with open(tmp, "w", encoding="utf-8") as f:
                    json.dump(lines, f)
                os.replace(tmp, _summary_path())
            except OSError:
                pass  # a summary that cannot be written is only a slower first list
    rows = [
        x
        for x in got.values()
        if (x[1] == "deleted") == deleted and x[0].get("kind") != "search"
    ]  # the Search page's space is no simulation of his (A9)
    return [x[0] for x in sorted(rows, key=lambda x: (x[2], x[0]["id"]))]


def courses(deleted=False):
    """His simulations in the order made. A deleted one is kept on disk, listed only when asked (Settings restores it)."""
    out = [
        c
        for c in (course(cid) for cid in LOG.courses())
        if c and (c["status"] == "deleted") == deleted
    ]
    return sorted(
        out, key=lambda c: (c["created_ms"], c["id"])
    )  # in the order made, to the millisecond


def _counts(c):
    """What the first page says of a simulation: its style, the days he ended, the trades and the passes on them, their
    result in R, the day left open (its number, and whether a position is placed on it) and the next day's number. A
    plan that never filled is not a trade. A day set aside is counted nowhere and gives its number back."""
    rounds = c.get("rounds") or {}
    aside = sum(1 for r in rounds.values() if r.get("status") == "set aside")
    done = [r for r in rounds.values() if r.get("status") == "done"]
    trades = [
        p
        for r in done
        for p in r.get("positions") or []
        if (p.get("closed") or {}).get("exit") in ("stop", "target", "open")
    ]
    rs = [p["closed"]["R"] for p in trades if S._num(p["closed"].get("R"))]
    still = next(((rid, r) for rid, r in rounds.items() if not S.closed_day(r)), None)
    return {
        "style": ((c.get("config") or {}).get("goal") or {}).get("style"),
        "set_aside": aside,
        "rounds": len(rounds) - aside,  # counted, never listed
        "days": len(done),
        "trades": len(trades),
        "passes": sum(1 for r in done if r.get("pass")),
        "R": round(sum(rs), 2) if rs else None,
        "open": {
            "id": still[0],
            "n": still[1].get("n"),
            "placed": bool(still[1].get("positions")),
        }
        if still
        else None,
        "next": len(rounds) - aside + 1,
    }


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
            "deleted_at",
            "paused",
            "kind",
        )
    }
    out.update(_counts(c))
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


def _name_key(name):
    """What two names are compared by: the ends trimmed, then the Unicode canonical caseless match (NFD, casefold, NFD),
    so "STRASSE" is "Straße" and an accent written as one letter or as two is one name (DECISIONS.md, 2026-11-25)."""
    nfd = lambda s: unicodedata.normalize("NFD", s)  # noqa: E731
    return nfd(nfd(name.strip()).casefold())


def _name_free(name, but=None, back=False):
    """A name is taken by a simulation in the list. An archived or a deleted one leaves its name free (DECISIONS.md,
    2026-11-25), so one that comes back (restored or taken out of the archive) asks for its name again. back: "restore" or
    "unarchive". A deleted one cannot be renamed, so its way out is to rename the other one. An archived one can be."""
    low = _name_key(name)
    for c in courses():
        if c["id"] != but and c["status"] != "archived" and _name_key(c["name"]) == low:
            raise Problem(
                409,
                "name-taken",
                "Another simulation has this name",
                {
                    "restore": f"{c['name']} is the name of another simulation now. Rename that one first.",
                    "unarchive": f"{c['name']} is the name of another simulation now. Rename this one or that one first.",
                }.get(
                    back,
                    f"{c['name']} is the name of another simulation. Pick another name.",
                ),
                [{"pointer": "/name", "detail": "the name of another simulation"}],
            )


def _public(c):
    """A course as an answer: its rounds counted, never listed (each round is read on its own, blinded), its seen dates left
    out (they would name what a blind round hides)."""
    out = {
        k: v
        for k, v in c.items()
        if k
        not in (
            "rounds",
            "seen",
            "reviews",
            "lines",
            "setups",
            "families",
            "read_at",
            "bars",
            "counts",
            "locks",
            "reruns",
            "right",
            "check_bars",
            "scout_bars",
            "scout_runs",
            "mine",
            "variants",
            "states",
            "ideas",
        )
    }  # how you trade is read on its own (GET /how)
    out.update(_counts(c))
    out["spread"] = S.spread(c)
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
    unknown = [
        k
        for k in body
        if k not in ("name", "style", "sessions", "indicators", "markets")
    ]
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
    if "indicators" in body:
        data["config"]["chart"] = check_part(
            "chart", {**data["config"]["chart"], "indicators": body["indicators"]}
        )
    # beside the configuration, so a simulation made before still opens: its markets (his list in Settings unless he
    # chose), and a copy of his account's rules and the gate numbers as they are today (PLAN.md Chapter 2)
    data["markets"] = (
        _markets_of(body["markets"]) if "markets" in body else _his_markets()
    )
    data["rules"] = _his_rules()
    data["gates"] = json.loads(json.dumps(GATES))
    with _CREATE, LOG.hold(cid):
        same = LOG.same_request(cid, key, "course.created", data)
        if same is False:
            raise _key_reused()
        if same is None:
            _name_free(goal["name"])
        replayed = _write(cid, key, "course.created", data)
    return _answer(201, course(cid), replayed, {"Location": f"/api/v1/courses/{cid}"})


SEARCH_KEY = "search-space"  # the one search space: its id comes from this key, the same every time


def _search(method, read_body):
    """POST /api/v1/search: the Search page's space (plan-additions A9), made the first time, and how much of Study he has
    seen. Its ideas take every idea route of a simulation: Study only, every day shown is seen everywhere."""
    read_body()
    if method != "POST":
        raise Problem(
            405,
            "method-not-allowed",
            "Not allowed",
            "The search space is asked for.",
            headers={"Allow": "POST"},
        )
    import history_split

    cid = _id_of(SEARCH_KEY)
    with _CREATE, LOG.hold(cid):
        if not course(cid):
            data = first_course("Search")
            data["markets"] = markets_all()
            data["rules"] = _his_rules()
            data["gates"] = json.loads(json.dumps(GATES))
            data["kind"] = "search"
            _write(cid, SEARCH_KEY, "course.created", data)
    split = history_split._ready()
    study = sum(1 for p in split["weeks"].values() if p == "study") * 7
    seen = len(
        [d for d in _seen_everywhere() if history_split.part_of(_ms_of(d)) == "study"]
    )
    return 200, {}, {"id": cid, "study_days": study, "seen_days": seen}


def _shapes(method, headers, read_body):
    """POST /api/v1/search/shapes {coin, at}: charts of Study shaped like the candles closed before his cursor (A10).
    Proposals only. The days each match stands on are seen, in the search space."""
    import datetime
    from zoneinfo import ZoneInfo

    import history_split
    import readable_days
    import simulator_conditions as K

    if method != "POST":
        read_body()
        raise Problem(
            405,
            "method-not-allowed",
            "Not allowed",
            "A shape is asked for.",
            headers={"Allow": "POST"},
        )
    body = _body(read_body)
    coin, at = body.get("coin"), body.get("at")
    errors = []
    if coin not in markets_all():
        errors.append({"pointer": "/coin", "detail": "a market of his list"})
    if not isinstance(at, int) or isinstance(at, bool):
        errors.append({"pointer": "/at", "detail": "a moment, in milliseconds"})
    elif history_split.part_of(at) != "study":
        errors.append(
            {
                "pointer": "/at",
                "detail": "a moment of Study: other days are kept from you",
            }
        )
    if errors:
        raise _invalid(errors)
    cid = _id_of(SEARCH_KEY)
    if not course(cid):
        _search("POST", lambda: b"")
    c = course(cid)
    sp = K.span(c)
    got = K.reader(
        {
            "do": "shapes",
            "coin": coin,
            "at": at,
            "markets": sorted(sp),
            "from": readable_days.midnight(min(a for a, _ in sp.values()))
            if sp
            else at,
            "to": readable_days.midnight(max(z for _, z in sp.values())) if sp else at,
        },
        timeout=300,
    )

    def berlin(t):  # the Berlin date of a moment
        return (
            datetime.datetime.fromtimestamp(t / 1000, datetime.timezone.utc)
            .astimezone(ZoneInfo("Europe/Berlin"))
            .date()
            .isoformat()
        )

    dates = sorted(
        {berlin(m["from"]) for m in got["matches"]}
        | {berlin(m["to"] - 1) for m in got["matches"]}
    )
    with LOG.hold(cid):
        _write(cid, None, "search.shown", {"dates": dates})
    return 200, {}, got


def _ms_of(date):
    import datetime

    return (
        int(
            datetime.datetime.fromisoformat(date)
            .replace(tzinfo=datetime.timezone.utc)
            .timestamp()
            * 1000
        )
        + 12 * 3600000
    )  # midday: the day's own part


def _pick_window(c, iid, key):
    """A window of his idea for the session (PLAN.md Chapter 4): unseen, Study, spread evenly over years and markets.
    The one of the year and the market served least so far, a seeded draw between equals. (coin, date, t) or None."""
    import simulator_ideas as I

    choices = I.window_choices(c, iid, _seen_everywhere())
    if not choices:
        return None
    served = [r for r in c["rounds"].values() if r.get("kind") == "window"]
    by_year, by_coin = {}, {}
    for r in served:
        by_year[r["date"][:4]] = by_year.get(r["date"][:4], 0) + 1
        by_coin[r["coin"]] = by_coin.get(r["coin"], 0) + 1
    # a draw weighted towards the years and markets served least: spread over them, never the one a count would name
    # (the review of Chapter 4, M7). Seeded by the key: a retry deals the same
    weights = [
        1.0 / ((1 + by_year.get(d[:4], 0)) * (1 + by_coin.get(coin, 0))) ** 2
        for coin, d, _ in choices
    ]
    seed = int(hashlib.sha256(f"{c['id']}|{key}".encode()).hexdigest(), 16)
    pick = (seed % 10**12) / 10**12 * sum(weights)
    for x, w in zip(choices, weights):
        pick -= w
        if pick < 0:
            return x
    return choices[-1]


def _copy(cid, headers, read_body):
    """POST /courses/<id>/copy {name}: a new simulation with its windows, style, markets and chart, nothing it traded. The
    way to change what froze at the first window (PLAN.md Chapter 2). The copy keeps his rules as Settings hold them now."""
    key = _need_key(headers)
    body = _body(read_body)
    unknown = [k for k in body if k != "name"]
    if unknown:
        e = [
            {"pointer": _ptr(k), "detail": f"{k} is not a field of a copy"}
            for k in unknown[:20]
        ]
        raise Problem(422, "invalid", "A value is not allowed", e[0]["detail"], e)
    src = course(cid)
    if src is None or src["status"] == "deleted":
        raise _not_found()
    goal = check_part(
        "goal", {"name": body.get("name"), "style": src["config"]["goal"]["style"]}
    )
    data = {"config": json.loads(json.dumps(src["config"]))}
    data["config"]["goal"]["name"] = goal["name"]
    # its markets as it traded them: one made before traded every market, so its copy does too
    data["markets"] = list(src.get("markets") or markets_all())
    data["rules"] = _his_rules()
    data["gates"] = json.loads(json.dumps(src.get("gates") or GATES))
    data["copied_from"] = cid
    nid = _id_of(key)
    with _CREATE, LOG.hold(nid):
        same = LOG.same_request(nid, key, "course.created", data)
        if same is False:
            raise _key_reused()
        if same is None:
            _name_free(goal["name"])
        replayed = _write(nid, key, "course.created", data)
    return _answer(201, course(nid), replayed, {"Location": f"/api/v1/courses/{nid}"})


def _add_markets(cid, headers, read_body):
    """POST /courses/<id>/markets/add {markets}: markets added to a frozen simulation (PLAN.md Chapter 2: "A market may
    be added later. Its windows are marked added later"). Before day 1 the settings change the list itself. Never one it
    trades already, and never one taken away."""
    key = _need_key(headers)
    body = _body(read_body)
    unknown = [k for k in body if k != "markets"]
    if unknown:
        e = [
            {"pointer": _ptr(k), "detail": f"{k} is not a field here"}
            for k in unknown[:20]
        ]
        raise Problem(422, "invalid", "A value is not allowed", e[0]["detail"], e)
    new = _markets_of(body.get("markets"))
    with LOG.hold(cid):
        if LOG.key_used(cid, key):
            return _answer(200, course(cid), True)
        c = course(cid)
        if c is None or c["status"] == "deleted":
            raise _not_found()
        if c["status"] != "locked":
            raise Problem(
                409,
                "not-open",
                "It is not open",
                "A simulation retired or made a system keeps its markets.",
            )
        if not c["rounds"]:
            raise Problem(
                409,
                "not-frozen",
                "Change its settings instead",
                "Before day 1 its markets change in its settings.",
            )
        have = set(c.get("markets") or markets_all())
        twice = sorted(set(new) & have)
        if twice:
            e = [
                {
                    "pointer": "/markets",
                    "detail": f"it trades {', '.join(twice)} already",
                }
            ]
            raise Problem(422, "invalid", "A value is not allowed", e[0]["detail"], e)
        replayed = _write(cid, key, "course.markets_added", {"markets": new})
    return _answer(200, course(cid), replayed)


def _configure(cid, headers, read_body):
    """POST /courses/<id>/settings: {sessions, style, markets}, any of them, while no window was served. Once one was,
    they are frozen: a 409 that says to copy the simulation (PLAN.md Chapter 2)."""
    key = _need_key(headers)
    body = _body(read_body)
    unknown = [k for k in body if k not in ("sessions", "style", "markets")]
    if unknown or not body:
        e = [
            {"pointer": _ptr(k), "detail": f"{k} is not a setting a simulation changes"}
            for k in unknown[:20]
        ] or [{"pointer": "", "detail": "one of sessions, style and markets"}]
        raise Problem(422, "invalid", "A value is not allowed", e[0]["detail"], e)
    data = {}
    if "sessions" in body:
        data["windows"] = check_part(
            "windows", {"checkpoints": body["sessions"], "context": ["asia"]}
        )
    if "style" in body:
        data["style"] = check_part("goal", {"name": "x", "style": body["style"]})[
            "style"
        ]
    if "markets" in body:
        data["markets"] = _markets_of(body["markets"])
    with LOG.hold(cid):
        if LOG.key_used(cid, key):
            return _answer(200, course(cid), True)
        c = course(cid)
        if c is None:
            raise Problem(404, "not-found", "Not found", "No such simulation.")
        if c["status"] != "locked":
            raise Problem(
                409,
                "not-open",
                "It is not open",
                "A simulation archived, made a system or deleted keeps its settings.",
            )
        if c["rounds"]:
            raise Problem(
                409,
                "frozen",
                "Its settings are frozen",
                "Its windows, style and markets froze when its first window was served. Copy the simulation to change them.",
            )
        replayed = _write(cid, key, "course.configured", data)
    return _answer(200, course(cid), replayed)


def _archive(cid, headers, read_body):
    key = _need_key(headers)
    read_body()  # read whatever came with it, so it never spoils the next request on the connection
    if not course(cid):
        raise _not_found()
    with LOG.hold(cid):  # the read, the checks and the write in one turn
        c = course(cid)
        same = LOG.same_request(cid, key, "course.archived", {})
        if same:  # a retry of a change already made answers it, whatever happened to the course since
            return _answer(200, c, True)
        if same is False:
            raise _key_reused()
        _match(headers, c)
        if c["status"] == "deleted":
            raise _not_found()
        if c["status"] == "archived":
            raise Problem(
                409,
                "course-archived",
                "The simulation is archived",
                "It is archived already.",
            )
        _write(cid, key, "course.archived", {})
    return _answer(200, course(cid))


_LIFE = {  # what he can do to a whole simulation: (the event, the states it may come from, the refusal's words)
    "unarchive": ("course.unarchived", ("archived",), "It is not archived."),
    "delete": (
        "course.deleted",
        ("locked", "before", "archived", "graduated"),
        "It is deleted already.",
    ),
    "restore": ("course.restored", ("deleted",), "It is not deleted."),
    "pause": (
        "course.paused",
        ("locked",),
        "Only a simulation being traded is paused.",
    ),
    "resume": (
        "course.resumed",
        ("locked",),
        "Only a simulation being traded is resumed.",
    ),
    "rename": (
        "course.renamed",
        ("locked", "before", "archived", "graduated"),
        "A deleted simulation is restored before it is renamed.",
    ),
}


def _life(what, cid, headers, read_body):
    """Unarchive, delete, restore or rename a whole simulation. A delete keeps every event on disk: the simulation leaves the
    list and Settings can restore it (nothing he made is ever lost)."""
    key = _need_key(headers)
    if what == "rename":
        body = _body(read_body)
    else:
        read_body()  # read whatever came with it, so it never spoils the next request on the connection
        body = {}
    type_, may, refused = _LIFE[what]
    data = {}
    if what == "rename":
        name, errors = body.get("name"), []
        _check_field("name", ("name",), name, errors)  # the same check as a new name
        if errors:
            raise _invalid(errors)
        data = {"name": name.strip()}
    if not course(cid):
        raise _not_found()
    with (
        _CREATE,
        LOG.hold(cid),
    ):  # a name checked and written in one turn, as a new one is
        c = course(cid)
        same = LOG.same_request(cid, key, type_, data)
        if same:
            return _answer(200, c, True)
        if same is False:
            raise _key_reused()
        _match(headers, c)
        if c["status"] not in may:
            raise Problem(409, "course-" + what, "Not now", refused)
        if what in ("pause", "resume") and bool(c.get("paused")) == (what == "pause"):
            raise Problem(
                409,
                "course-" + what,
                "Not now",
                "It is paused already." if what == "pause" else "It is not paused.",
            )
        if what == "rename":
            _name_free(data["name"], but=cid)
        if what in ("restore", "unarchive"):
            _name_free(c["name"], but=cid, back=what)
        _write(cid, key, type_, data)
    return _answer(200, course(cid))


def _rounds(method, cid, rest, headers, read_body, query=""):
    """A course's rounds: POST deals one (a playing course, an Idempotency-Key, {"kind": "blind"}), GET lists them, GET <id>
    reads one. Every answer is blinded as the course's settings say (simulator_rounds.view)."""
    c = course(cid)
    if not c:
        read_body()
        raise _not_found()
    if len(rest) in (2, 3, 4) and rest[0] not in c["rounds"]:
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
            import simulator_check as X

            if X.needs_seal(
                c, rest[0]
            ):  # the day's calls are sealed before its chart is served: a seal that failed at the deal is written now
                with LOG.hold(c["id"]):
                    if X.needs_seal(course(c["id"]), rest[0]):
                        X.seal(c["id"], rest[0])
                c = course(c["id"])
            return _round_candles(c, rest[0], query)
        if rest[1] == "positions" and method == "POST":
            return _position(c, rest[0], headers, read_body)
        if rest[1] == "drawings" and method == "PUT":
            return _drawn(c, rest[0], headers, read_body)
        if rest[1] == "talk" and method == "POST":
            return _talk(c, rest[0], headers, read_body)
        if rest[1] == "why" and method == "POST":
            return _why(c, rest[0], headers, read_body)
        if rest[1] == "outcome" and method == "POST":
            return _outcome(c, rest[0], headers, read_body)
        if rest[1] in ("notes", "looks", "end", "known", "edit") and method == "POST":
            return _day_write(c, rest[0], rest[1], None, headers, read_body)
    if (
        len(rest) == 4
        and rest[0] in c["rounds"]
        and rest[1] == "positions"
        and rest[3] in ("cancel", "submit")
        and method == "POST"
    ):
        return _day_write(c, rest[0], rest[3], rest[2], headers, read_body)
    if (
        len(rest) == 4
        and rest[0] in c["rounds"]
        and rest[1] == "positions"
        and rest[3] in ("read", "kept", "point")
    ):
        import simulator_how as H

        return H.position(c, rest[0], rest[2], rest[3], method, headers, read_body)
    if len(rest) == 3 and rest[1] == "positions" and method == "PUT":
        return _replan(c, rest[0], rest[2], headers, read_body)
    if len(rest) == 3:
        read_body()
        raise Problem(
            405,
            "method-not-allowed",
            "Not allowed",
            "A plan is changed, with PUT, at its own address.",
            headers={"Allow": "PUT"},
        )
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
    if (
        kind not in S.KINDS
        or set(body) - {"kind", "idea"}
        or (kind == "window") != ("idea" in body)
    ):
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "A round is a blind day, or a window of one of his ideas: {kind: window, idea}.",
            [{"pointer": "/kind", "detail": "blind, or window with its idea"}],
        )
    with LOG.hold(cid):
        c = course(cid)
        if c["status"] == "locked":
            c = _settle_ended(
                cid
            )  # a day left with its position unplayed is played first (a review, B2). Never on a read only one
        used = LOG.key_used(cid, key)
        if (
            used and used[0] == "round.dealt"
        ):  # a retry: the round this key dealt, whatever was dealt since
            ev = LOG.event_of(cid, key)  # read once, not once a round
            rid = f"r{ev['n']}" if ev else ""
            if rid in c["rounds"]:
                import simulator_check as X

                if X.needs_seal(
                    c, rid
                ):  # a deal whose seal failed: sealed now, before the day is served
                    X.seal(cid, rid)
                    c = course(cid)
                return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
        if used:
            raise _key_reused()
        if c.get("paused"):
            raise Problem(
                409,
                "course-paused",
                "The simulation is paused",
                "Resume it to trade its next day. Its days are kept as they were.",
            )
        if c["status"] != "locked":
            raise Problem(
                409,
                "course-not-locked",
                "The simulation is not playing",
                "This simulation is a system, is archived or is from an earlier build. Its days are read only.",
            )
        still = next(
            (rid for rid, r in c["rounds"].items() if not S.closed_day(r)), None
        )
        if still:
            raise Problem(
                409,
                "day-open",
                "A day is open",
                "Continue the day you left open. The next day opens once it is ended.",
                more={"day": still},
            )
        moment = None
        try:
            if kind == "window":
                got = _pick_window(c, body["idea"], key)
                moment = got[2] if got else None
            else:
                choices, seed = S.candidates(c, key, _seen_everywhere())
                got = (
                    choices[seed % len(choices)] if choices else None
                )  # a random unseen day
        except S.NotReady as err:
            # what stands in the way, from the history's state: never "try again in a minute" when a minute changes nothing
            why = S.days_state(c.get("markets") or None)
            raise Problem(
                503,
                "days-not-ready",
                "The days are being counted"
                if why["state"] == "counting"
                else "No day can be dealt yet",
                why["text"] or "The past days are still being counted.",
                more={"state": why["state"]},
            ) from err
        if not got:
            raise Problem(
                409,
                "no-day-left",
                "No day left",
                # a window round: this idea is out of windows, not the history of days (the review of Chapter 4, L5)
                "This idea has no window left on a day you have not seen. Trade a blind day, or count another idea."
                if kind == "window"
                else "You have seen every past day there is. The newest 12 months are kept back.",
            )
        _write(
            cid,
            key,
            "round.dealt",
            {"kind": kind, "coin": got[0], "date": got[1]}
            | ({"moment": moment, "idea": body["idea"]} if kind == "window" else {}),
        )
        rid = f"r{LOG.event_of(cid, key)['n']}"  # the event this deal wrote, never the newest of the list
        import simulator_check as X

        try:  # the system's calls on the day, sealed before the day is served (simulator_check.py)
            X.seal(cid, rid)
        except Problem:
            pass  # the reader failed: the day is sealed at its first chart, before it is served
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
            if c["status"] == "locked":
                c = _settle(
                    cid, rid
                )  # a retry after a crash: the result the first try never wrote (a review, B2)
            return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
        if c["status"] != "locked":
            raise _not_playing("moves its days on")
        if S.closed_day(r):
            raise _day_closed(r)
        if not _is_int(to) or to % 60000 or not r["moment"] < to <= r["end"]:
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
    plan = bool(pos.get("plan"))
    frm = pos.get(
        "from", pos["at"]
    )  # a plan stands from its placement, or from its last change
    if not over:
        ends = [r["moment"]]
    else:
        # past 23:59 a week at a time, at most 8, and never into the sealed months (a review of step 2, N3)
        sealed = S.readable_days.midnight(
            S.sealed_from(S.TODAY(), c["config"]["days"]["sealed_months"])
        )
        last = max(r["end"], min(r["end"] + 8 * WEEK, sealed - B.M))
        ends = sorted({min(r["end"] + (w + 1) * WEEK, last) for w in range(8)})
    res, rows, holes, read_to, info = None, [], [], frm - B.M, {}
    for upto in ends:
        if upto <= read_to:
            continue
        got = B.minutes(
            r["coin"], read_to + B.M, upto
        )  # only the stretch not read yet (a review, N1)
        rows.extend(x for x in got if x[0] > read_to)
        holes += [list(h) for h in getattr(got, "holes", None) or []]
        read_to = upto
        info = {}
        res = PR.play_strict(
            rows,
            side,
            frm,
            pos["entry"],
            pos["stop"],
            pos["target"],
            not plan,
            [],
            pos["tick"],
            None,
            # a plan: void when the price reached its target first, and over with the day (its last minute still fills)
            cancel_on_target=plan,
            expires_at=r["end"] + B.M if plan else None,
            info=info,
        )
        if res["exit"] in ("stop", "target", "no trade", "cancelled") or (
            over and res["exit"] == "not triggered"
        ):
            break
    # a plan is void from the first minute that trades a tick through its target while it waits (the player's own rule,
    # cancel_on_target: the minutes from the order to the one before the fill). Said in that minute, not when the price
    # later comes back to the entry, and never after the day's last minute
    void_at = None
    if plan and "fill" not in pos and res is not None:
        thr = pos["tick"] * (1 - PR.EPS)
        for x in rows:
            if x[0] < frm:
                continue
            if x[0] >= r["end"] + B.M or x[0] >= info.get("filled_at", x[0] + 1):
                break
            if side * ((x[2] if side == 1 else x[3]) - pos["target"]) >= thr:
                void_at = x[0]
                break
        if void_at is None and res["exit"] == "cancelled":
            void_at = info.get(
                "filled_at", frm
            )  # the player says so: never without its minute
    if plan and "fill" not in pos:
        # a plan fills in the minute that trades through its entry: said once that minute has closed, never sooner
        if (
            res is not None
            and void_at is None
            and info.get("fill") is not None
            and res["exit"] not in ("cancelled", "no trade")
            and (info["filled_at"] + B.M <= r["moment"] or over)
        ):
            _write(
                cid,
                f"{SERVER_KEY}fill|{rid}|{pos['id']}",
                "round.filled",
                {
                    "round": rid,
                    "at": pos["at"],
                    "id": pos["id"],
                    "fill": info["fill"],
                    "filled_at": info["filled_at"],
                },
            )
            c = course(cid)
    elif "fill" not in pos:
        # a position fills at the open of its first minute (play_strict): said once that minute has closed, never sooner
        first = next((x for x in rows if pos["at"] <= x[0] < pos["at"] + B.M), None)
        if first is not None and (first[0] + B.M <= r["moment"] or over):
            _write(
                cid,
                f"{SERVER_KEY}fill|{rid}|{pos['id']}",
                "round.filled",
                {
                    "round": rid,
                    "at": pos["at"],
                    "id": pos["id"],
                    "fill": first[1],
                    "filled_at": first[0],
                },
            )
            c = course(cid)
    if res is None:
        return c
    if void_at is not None:
        closed_at = ran_to = void_at
        res = {
            "exit": "void",
            "R": None,
            "mins": None,
            "why": "the target reached before the entry",
        }
    elif res["exit"] in ("stop", "target"):
        closed_at = ran_to = res["at"]
    elif plan and res["exit"] in ("no trade", "cancelled"):
        closed_at = ran_to = info.get(
            "filled_at", frm
        )  # known in the minute that reached its entry
    elif res["exit"] == "no trade":
        # known at the minute it would have filled in: the first minute read from the placement on, after a hole too
        closed_at = ran_to = next((x[0] for x in rows if x[0] >= pos["at"]), pos["at"])
    elif res["exit"] == "not triggered":
        if not over:
            return c  # the plan still waits
        closed_at = ran_to = r[
            "end"
        ]  # the price never traded through it: it ends with the day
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
        "id": pos["id"],
        "exit": res["exit"],
        "R": res.get("R"),
        "closed_at": closed_at,
        "ran_to": ran_to,
        "mins": res.get("mins"),
        "gap": gap,
        "why": res.get("why"),
    }
    if res["exit"] == "not triggered":
        data["touched"] = info.get("touched") is True
    now = S.position_of(course(cid)["rounds"][rid], pos) or pos
    if res["exit"] in ("stop", "target", "open") and S._num(now.get("fill")):
        data |= excursions(
            rows,
            side,
            now["fill"],
            now["filled_at"],
            pos["stop"],
            ran_to,
            res["exit"],
            res.get("R"),
            entry=pos["entry"] if plan else None,
        )
    elif S._num(pos.get("entry")) and pos["entry"]:
        # a plan that never filled keeps its stop distance too, from its entry (the review of Chapter 4, L6)
        data["stop_pct"] = round(
            100 * abs(pos["entry"] - pos["stop"]) / pos["entry"], 3
        )
    _write(cid, f"{SERVER_KEY}close|{rid}|{pos['id']}", "round.closed", data)
    if (
        "state" not in now
    ):  # its state never came (a restart, a failed call): asked once more (review 4, L2)
        threading.Thread(
            target=_freeze_state,
            args=(cid, rid, pos["id"], r["coin"], pos["at"], pos["entry"]),
            daemon=True,
        ).start()
    return course(cid)


def excursions(rows, side, fill, filled_at, stop, until, exit_, R=None, entry=None):
    """What PLAN.md Chapter 4 saves with a result beside its R: the worst point against him and the best point for him, in R,
    and the stop's distance in percent of the fill. From the fill's minute to the minute it ended in, never a point that
    may not have been his (the review of Chapter 4, M3, M4, L1):
      the fill's minute adds no best when the fill was not its open (a limit filled inside it: its high may have come first)
      the last minute of a stop or a target adds no best past the exit: the best of a target is its own R at least
      a stop's worst is its own R: at the stop, or past it through a gap
    entry: a plan's typed entry. Its R is on the typed risk, entry to stop, as play_strict measures the result, so a plan
    that gapped to near its stop has no worst point of tens of R. Left out, the risk is from the fill
    """
    risk = abs(fill - stop)
    if not risk:
        return {}
    sized = abs(entry - stop) if entry is not None else risk
    if not sized:
        return {}
    worst = best = 0.0
    for x in rows:
        if x[0] < filled_at or x[0] > until:
            continue
        hi, lo = (x[2], x[3]) if side == 1 else (-x[3], -x[2])
        inside = x[0] == filled_at and abs(x[1] - fill) > 1e-12
        ended = x[0] == until and exit_ in ("stop", "target")
        worst = min(worst, (lo - side * fill) / sized)
        if not (inside or ended):
            best = max(best, (hi - side * fill) / sized)
    if exit_ == "stop" and isinstance(R, (int, float)):
        worst = R
    if exit_ == "target" and isinstance(R, (int, float)):
        best = max(best, R)
        worst = max(worst, -1.0)  # a target reached: the stop was never touched
    return {
        "worst_R": round(worst, 2),
        "best_R": round(best, 2),
        "stop_pct": round(100 * risk / fill, 3),
    }


def _day_closed(r):
    return Problem(
        409,
        "day-over",
        "The day is over",
        "You set this day aside. Trade the next day to open another."
        if r.get("status") == "set aside"
        else "You ended this day. It is kept as it is.",
    )


def _day_open(c, rid, at):
    """The checks of a position: a playing course, a day not over, at the moment the day is at."""
    if c["status"] != "locked":
        raise _not_playing("takes positions")
    r = c["rounds"][rid]
    if S.closed_day(r):
        raise _day_closed(r)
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
    """His drawings on a day: what the page changed of them, by id (put, drop, ages, back: drawing_changes.py), or the
    whole list as it stands ({"drawings": [...]}). Kept with the day as the whole list, read back on a reload."""
    key = _need_key(headers)
    body = _body(read_body)
    by_id = "drawings" not in body and ("put" in body or "drop" in body)
    drop, ages, back = [], {}, None
    if by_id:
        try:
            put, drop, ages, back = drawing_changes.read(body)
        except drawing_changes.BadChange as e:
            raise Problem(422, "invalid", "A value is not allowed", str(e)) from None
    kept, bad = S.drawings_of(put if by_id else body.get("drawings"))
    if bad:
        raise Problem(422, "invalid", "A value is not allowed", bad[0]["detail"], bad)
    true_by = -S.shift(c, rid)
    kept = [S.moved_drawing(d, true_by) for d in kept]  # kept at the day's true times
    cid = c["id"]
    asked = hashlib.sha256(
        json.dumps([by_id, kept, sorted(drop)], sort_keys=True).encode("utf-8")
    ).hexdigest()
    with LOG.hold(cid):
        c = course(cid)
        if c["status"] != "locked":
            raise _not_playing("keeps drawings")
        r = c["rounds"][rid]
        before = LOG.event_of(cid, key)
        if before:  # a retry answers what the first try kept. Another request under its key is refused
            if before["data"].get("asked") != asked or before["data"]["round"] != rid:
                raise _key_reused()
            return 200, {}, _one(c, rid)
        if S.closed_day(r):
            raise _day_closed(
                r
            )  # what he draws after the day is done is never read as a reason
        had, gone, now = r.get("drawings") or [], r.get("drawings_dropped"), LOG.clock()
        if by_id:
            kept, gone, _ = drawing_changes.merge(
                had, gone, kept, drop, ages, now, back
            )
            _, bad = S.drawings_of(kept)  # too many of them, all together
            if bad:
                raise Problem(
                    422, "invalid", "A value is not allowed", bad[0]["detail"], bad
                )
        else:
            gone = drawing_changes.replaced(had, gone, kept, now)
        data = {"round": rid, "drawings": kept, "asked": asked}
        if gone:
            data["dropped"] = gone
        first = r["start"]
        late = [
            {
                "pointer": f"/drawings/{i}/at",
                "detail": "a moment of the day, from its start to where the day is now",
            }
            for i, d in enumerate(kept)
            if "at" in d and not first <= d["at"] <= r["moment"]
        ]
        if late:  # a drawing is never saved at a moment the day has not reached, nor before it began
            raise Problem(
                422, "invalid", "A value is not allowed", late[0]["detail"], late[:20]
            )
        _write(cid, key, "round.drawn", data)
        c = course(cid)
    return 200, {}, _one(c, rid)


def _talk_of(cid, rid, at, pid=None):
    """Inside the course's hold: the course, the round and the position the talk is about (None for the day's own talk),
    or a Problem."""
    c = course(cid)
    if c["status"] != "locked":
        raise _not_playing("takes a talk")
    r = c["rounds"][rid]
    if at is None and pid is None:
        return c, r, None
    pos = S.position_of(r, {"id": pid, "at": at})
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
    import settings_store
    import simulator_talk as T
    from http_utils import HttpError

    key = _need_key(headers)
    body = _body(read_body)
    if not settings_store.load_settings().get(
        "claude", True
    ):  # switched off: said at once, nothing built or read
        raise Problem(
            409, "claude-off", "Claude is off", "Claude is switched off in Settings."
        )
    at, words = body.get("at"), body.get("words")
    pid, about = (
        body.get("id"),
        body.get("about"),
    )  # the trade by its id, and an earlier trade his words are about
    if _is_int(at):
        at -= S.shift(c, rid)  # the position's true moment
    if pid is not None:
        named = next(
            (p for p in c["rounds"][rid].get("positions") or [] if p["id"] == pid), None
        )
        if not named:
            raise Problem(
                404,
                "position-not-found",
                "No such position",
                "This day has no position with this id.",
            )
        at = named["at"]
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
        f"{SERVER_KEY}lesson-start|{rid}|{pid if pid is not None else at}"
        if start
        else f"{SERVER_KEY}lesson|{key}"
    )
    data = {"round": rid, "at": at, "by": "him", "words": (words or "").strip()}
    said_by_claude = {"round": rid, "at": at, "by": "claude"}
    if pid is not None:
        data["id"] = said_by_claude["id"] = pid
    if about is not None:
        data["about"] = about
    with LOG.hold(cid):
        c, r, pos = _talk_of(cid, rid, at, pid)
        if pos is not None and pid is None:
            # asked by its moment: the events name the position found all the same, so a reply on its way never
            # lands on a position placed at that moment in the meantime
            pid = pos["id"]
            data["id"] = said_by_claude["id"] = pid
        if start and pos is not None:
            reply_key = f"{SERVER_KEY}lesson-start|{rid}|{pos['id']}"
        if S.closed_day(r) and r.get("status") == "set aside":
            raise _day_closed(
                r
            )  # a day set aside is not one of his days: nothing is said on it
        if about is not None:
            # words about an earlier trade of the day: kept with that trade too, as review, never as a reason
            ps = r.get("positions") or []
            mine = ps.index(pos) if pos in ps else -1
            if start or mine < 0 or not any(p["id"] == about for p in ps[:mine]):
                d = "an earlier trade of this day"
                raise Problem(
                    422,
                    "invalid",
                    "A value is not allowed",
                    d,
                    [{"pointer": "/about", "detail": d}],
                )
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
        about = S.position_of(r, {"id": pid, "at": at}) if at is not None else None
        ask = T.prompt(c, r, about, start=start)
        # the lookups stop where the prompt does: a trade's order moment, or the day's moment
        upto = about.get("from", about["at"]) if about else None
        if start:  # under the same hold as the check above
            _STARTING.add(reply_key)
    try:
        reply = _with_lookups(ask, cid, rid, upto)
    except HttpError as e:
        raise Problem(
            409 if e.code in ("stopped", "claude-off") else 502,
            e.code if e.code in ("stopped", "claude-off") else "claude-unavailable",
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
                {**said_by_claude, "words": reply[:8000]},
            )
        c = course(cid)
    return 201, {}, _one(c, rid)


def _with_lookups(ask, cid, rid, upto=None):
    """Claude's reply, its lookups answered (PLAN.md Chapter 5, What you can ask for): a reply that asks (ASK <name> <json>)
    gets the engine's answers, up to the cursor, and is asked again, at most simulator_asks.ASK_ROUNDS times. The answer
    he sees never holds an ASK line."""
    import re

    import claude_runner
    import simulator_asks as A

    reply = claude_runner.ask_claude(ask)
    for _ in range(A.ASK_ROUNDS):
        wanted = A.asks_in(reply)[:4]
        if not wanted:
            break
        c = course(cid)
        said = []
        for name, args in wanted:
            try:
                got = A.run(c, rid, name, args, upto)
            except Problem as e:
                got = {"ok": False, "why": e.detail}
            said.append(f"ASK {name} {json.dumps(args)}\n{json.dumps(got)}")
        ask = (
            ask
            + "\n\nYOUR LOOKUPS AND THEIR ANSWERS\n"
            + "\n".join(said)
            + "\n\nNow answer him. Every number you give comes from these answers or from the candles above."
        )
        reply = claude_runner.ask_claude(ask)
    return (
        re.sub(r"(?m)^\s*ASK\s+[a-z]+.*$\n?", "", reply).strip()
        or "The chart does not say."
    )


def _position(c, rid, headers, read_body):
    """A position: {"side": long|short, "stop", "target", "at"} and, for a plan, {"entry"}, on the chart's scale. Without
    an entry it is in at the price of the moment, the server's price, never the page's. With one it is a plan: it waits
    for the price to trade through its entry, on the side the price has to come back to (a long under the price now, a
    short above it). An entry on the other side is refused. One at a time."""

    key = _need_key(headers)
    body = _body(read_body)
    side, stop, target, at = (body.get(k) for k in ("side", "stop", "target", "at"))
    wanted = body.get("entry")  # his own entry: a plan
    if _is_int(at):
        at -= S.shift(c, rid)  # the day's true moment
    bad = S.position_problems(
        side, None, stop, target
    )  # without an entry: the side and the two values alone
    if wanted is not None and (not S._num(wanted) or wanted <= 0):
        bad.append({"pointer": "/entry", "detail": "the entry, a price above zero"})
    grade = body.get("grade")
    if grade is not None and grade not in GRADES:
        bad.append({"pointer": "/grade", "detail": "A, B or C"})
    given = [stop, target] if wanted is None else [stop, target, wanted]
    if not _is_int(at):
        bad.append({"pointer": "/at", "detail": "the moment it is placed at"})
    if bad:
        raise Problem(422, "invalid", "A value is not allowed", bad[0]["detail"], bad)
    cid = c["id"]
    with LOG.hold(cid):
        c = course(cid)
        if c["status"] == "locked":
            c = _settle_ended(
                cid
            )  # a day left with its position unplayed is played first (a review, B2). Never on a read only one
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
            ) != (rid, at, side, given):
                raise _key_reused()  # the same key with another stop or target is another request (a review, N1)
            return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
        r = _day_open(c, rid, at)
        if S.open_position(c):
            raise Problem(
                409,
                "position-open",
                "A position is open",
                "One position at a time: a new one after the open one has closed.",
            )
        if any(not p.get("submitted") for p in r.get("positions") or []):
            raise Problem(
                409,
                "trade-not-submitted",
                "The trade before is not submitted",
                "A trade is finished before the next one opens. Submit the trade before this one.",
            )
        base, entry, tick, k = _prices_now(c, r, at)
        data = {
            "round": rid,
            "at": at,
            "side": side,
            "entry": entry
            if wanted is None
            else _plan_entry(side, wanted * k, entry, tick),
            "stop": stop * k,
            "target": target * k,
            "base": base,
            "tick": tick,
            "given": given,  # his values on the chart's scale: a retry is compared on them
        }
        if wanted is not None:
            data["plan"] = True
        if grade is not None:
            data["grade"] = grade
        bad = S.position_problems(
            side, data["entry"], data["stop"], data["target"], tick
        )
        if bad:
            raise Problem(
                422, "invalid", "A value is not allowed", bad[0]["detail"], bad
            )
        _write(cid, key, "round.placed", data)
        c = course(cid)
        ev = LOG.event_of(cid, key)
        if ev:  # the engine's entry state at that minute, frozen beside the take (PLAN.md Chapter 4, Commit)
            threading.Thread(
                target=_freeze_state,
                args=(
                    cid,
                    rid,
                    f"p{ev['n']}",
                    c["rounds"][rid]["coin"],
                    at,
                    data["entry"],
                ),
                daemon=True,
            ).start()
    return 201, {}, _one(c, rid)


def _entry_state(coin, at, entry):
    """Every indicator on every timeframe at the minute, from the history (tools/entry-state.js). None without one."""
    import subprocess

    import market_candles

    if not market_candles.has_history():
        return None
    tool = os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "tools", "entry-state.js"
    )
    try:
        r = subprocess.run(
            [
                node_path.node(),
                "--no-warnings",
                tool,
                coin,
                str(int(at)),
                repr(float(entry)),
            ],
            capture_output=True,
            text=True,
            timeout=120,
        )
        return json.loads(r.stdout) if r.returncode == 0 and r.stdout.strip() else None
    except (OSError, subprocess.SubprocessError, ValueError):
        return None


ENTRY_STATE = _entry_state  # a test puts its own here


def _freeze_state(cid, rid, pid, coin, at, entry):
    """Written once, beside the take: the engine of today may read the minute otherwise tomorrow. Kept on the server: it
    holds the true prices, so the page never sees it while the day is blind."""
    state = ENTRY_STATE(coin, at, entry)
    if not state:
        return
    with LOG.hold(cid):
        _write(
            cid,
            f"{SERVER_KEY}state|{rid}|{pid}",
            "round.state",
            {"round": rid, "id": pid, "at": at, "state": state},
        )


def _words(body, name, least=1):
    """His words under a name of the body, trimmed, or a 422. least=0: they may be left out (None)."""
    v = body.get(name)
    if v is None and not least:
        return None
    if not isinstance(v, str) or not least <= len(v.strip()) <= WORDS_MAX:
        d = f"your words, {max(least, 1)} to {WORDS_MAX} characters"
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            d,
            [{"pointer": f"/{name}", "detail": d}],
        )
    return v.strip() or None


def _moment_of(c, rid, body):
    at = body.get("at")
    if not _is_int(at):
        d = "the day's moment"
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            d,
            [{"pointer": "/at", "detail": d}],
        )
    return at - S.shift(c, rid)


def _at_moment(r, at):
    if at != r["moment"]:
        raise Problem(
            409,
            "moment-moved",
            "The day has moved on",
            "The day moved on in another tab. Reload the day.",
        )


def _day_write(c, rid, what, pid, headers, read_body):
    """The day's own writes, each once a key: a plan cancelled with what broke it, a trade submitted, a trade seen in
    hindsight noted, a timeframe he opened, the day ended (a pass when no plan was made, with its reason), a day he knows
    set aside. Each is checked inside the simulation's hold, after what the day has reached is written."""
    key = _need_key(headers)
    body = _body(read_body)
    cid = c["id"]
    # the body's own faults first, before anything is read
    if what == "cancel":
        type_, data = (
            "round.cancelled",
            {"why": _words(body, "why"), "from": _moment_of(c, rid, body)},
        )
    elif what == "submit":
        type_, data = "round.submitted", {}
    elif what == "notes":
        type_, data = (
            "round.noted",
            {"words": _words(body, "words"), "at": _moment_of(c, rid, body)},
        )
    elif what == "looks":
        if body.get("tf") not in TIMEFRAMES:
            d = f"one of {', '.join(TIMEFRAMES)}"
            raise Problem(
                422,
                "invalid",
                "A value is not allowed",
                d,
                [{"pointer": "/tf", "detail": d}],
            )
        type_, data = "round.looked", {"tf": body["tf"], "at": _moment_of(c, rid, body)}
    elif what == "end":
        type_, data = "round.ended", {"why": _words(body, "why", 0)}
    elif what == "edit":
        type_, data = "round.edited", {"why": _words(body, "why")}
    else:
        type_, data = "round.known", {}
    data = {"round": rid, **data}
    with LOG.hold(cid):
        c = course(cid)
        if pid is not None:
            pos = next(
                (p for p in c["rounds"][rid].get("positions") or [] if p["id"] == pid),
                None,
            )
            if not pos:
                raise Problem(
                    404,
                    "position-not-found",
                    "No such position",
                    "This day has no position with this id.",
                )
            data["at"], data["id"] = pos["at"], pid
        same = LOG.same_request(cid, key, type_, data)
        if same:
            return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
        if same is False:
            raise _key_reused()
        if c["status"] != "locked":
            raise _not_playing("changes its days")
        r = c["rounds"][rid]
        if not S.closed_day(r):
            c = _settle(cid, rid)  # what the day has reached is written first
            r = c["rounds"][rid]
        pos = S.position_of(r, data) if pid is not None else None
        ps = r.get("positions") or []
        if what == "edit":
            if r.get("status") == "set aside":
                raise _day_closed(r)
            if r.get("status") != "done":
                raise Problem(
                    409,
                    "day-open",
                    "The day is open",
                    "A day is edited once it is ended.",
                )
            if data["why"] == r.get("why"):
                raise Problem(
                    409,
                    "nothing-changed",
                    "Nothing changed",
                    "These are the words the day already has.",
                )
        elif what == "submit":
            if not pos.get("closed"):
                raise Problem(
                    409,
                    "trade-open",
                    "The trade has no outcome yet",
                    "A trade is submitted once it has closed, was cancelled, or the day ended without its entry.",
                )
            if pos.get("submitted"):
                raise Problem(
                    409,
                    "trade-submitted",
                    "The trade is submitted",
                    "It is submitted already.",
                )
        else:
            if S.closed_day(r):
                raise _day_closed(r)
            if what == "cancel":
                if not pos.get("plan") or "fill" in pos:
                    raise Problem(
                        409,
                        "plan-filled",
                        "The trade is in",
                        "A trade that filled runs to its stop or its target. Only a plan that still waits is cancelled.",
                    )
                if pos.get("closed"):
                    raise Problem(
                        409,
                        "plan-over",
                        "The plan is over",
                        "This plan has ended already.",
                    )
                _at_moment(r, data["from"])
            elif what in ("notes", "looks"):
                _at_moment(r, data["at"])
            elif what == "end":
                if any(not p.get("closed") for p in ps):
                    raise Problem(
                        409,
                        "position-open",
                        "A position is open",
                        "A plan that waits is cancelled first, and a trade that runs is played to its close.",
                    )
                if any(not p.get("submitted") for p in ps):
                    raise Problem(
                        409,
                        "trade-not-submitted",
                        "A trade is not submitted",
                        "Submit each trade of the day, then end the day.",
                    )
                # every disagreement has its outcome before the day ends (PLAN.md Chapter 5)
                open_ = [
                    (n, i)
                    for n, w in enumerate(r.get("whys") or [])
                    for i, x in enumerate(w["claims"])
                    if x.get("agree") is False and str(i) not in w["outcomes"]
                ]
                if open_:
                    raise Problem(
                        409,
                        "claims-open",
                        "A claim is not settled",
                        "The engine disagrees with a claim of yours. Say whether you misread, the engine is wrong, or you mean something else, then end the day.",
                        more={"claims": [{"why": n, "claim": i} for n, i in open_]},
                    )
                if not ps and not data["why"]:
                    d = "Say why you made no plan this day."
                    raise Problem(
                        422,
                        "invalid",
                        "A value is not allowed",
                        d,
                        [{"pointer": "/why", "detail": d}],
                    )
            elif ps:  # known
                raise Problem(
                    409,
                    "day-started",
                    "The day has a trade",
                    "A day is set aside before anything is placed on it.",
                )
        _write(cid, key, type_, data)
        c = course(cid)
    return (201 if what in ("notes", "looks") else 200), {}, _one(c, rid)


OUTCOMES = (
    "misread",
    "engine",
    "meaning",
)  # PLAN.md Chapter 5: I misread, the engine is wrong, we mean different things


def _why(c, rid, headers, read_body):
    """POST /rounds/<id>/why {words, draft?}: his why at the cursor read as claims (simulator_claims, plain code) and each
    checked against the engine there: the state of every timeframe, his named levels from the minutes, and his position
    or the draft he is about to place {side, entry?, stop, target} on the page's prices. Written once a key."""
    import simulator_blind as B
    import simulator_claims as K

    key = _need_key(headers)
    body = _body(read_body)
    words = _words(body, "words")
    draft = body.get("draft")
    cid = c["id"]
    r = c["rounds"].get(rid)
    if not r:
        raise Problem(404, "not-found", "Not found", "This simulation has no such day.")
    if S.closed_day(r):
        raise _day_closed(r)
    at = r["moment"]
    _, now, _, k = _prices_now(c, r, at)
    pos = next((p for p in r.get("positions") or [] if not p.get("closed")), None)
    if pos:
        pos = {x: pos[x] for x in ("side", "entry", "stop", "target")}
    elif (
        isinstance(draft, dict)
        and draft.get("side") in ("long", "short")
        and all(S._num(draft.get(x)) for x in ("stop", "target"))
    ):
        pos = {
            "side": draft["side"],
            "entry": draft["entry"] * k if S._num(draft.get("entry")) else now,
            "stop": draft["stop"] * k,
            "target": draft["target"] * k,
        }
    rows = [x for x in B.minutes(r["coin"], at - K.LEVELS_SPAN, at) if x[0] + B.M <= at]
    state = ENTRY_STATE(
        r["coin"], at, now
    )  # the engine at the cursor: never a minute after it
    got = K.parse(words)
    claims = K.check(got["claims"], state, K.levels_at(rows, at), now, pos)
    with LOG.hold(cid):
        if S.closed_day(course(cid)["rounds"][rid]):
            raise _day_closed(r)
        _write(
            cid,
            key,
            "round.why",
            {
                "round": rid,
                "at": at,
                "words": words,
                "claims": claims,
                "candidates": got["candidates"],
            },
        )
    return 201, {}, _one(course(cid), rid)


def _outcome(c, rid, headers, read_body):
    """POST /rounds/<id>/outcome {why, claim, outcome, words?}: what a claim the engine disagrees with comes to, one of the
    three (PLAN.md Chapter 5): misread, the engine is wrong (kept as a bug with its snapshot), or we mean different things
    (words: the new field, put in the glossary)."""
    key = _need_key(headers)
    body = _body(read_body)
    w, i, outcome = body.get("why"), body.get("claim"), body.get("outcome")
    words = _words(body, "words", 0)
    if outcome not in OUTCOMES or not _is_int(w) or not _is_int(i):
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "outcome: misread, engine or meaning, with why and claim",
            [{"pointer": "/outcome", "detail": " or ".join(OUTCOMES)}],
        )
    if outcome == "meaning" and not words:
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "Say what the word means to you.",
            [{"pointer": "/words", "detail": "what it means"}],
        )
    cid = c["id"]
    with LOG.hold(cid):
        r = course(cid)["rounds"].get(rid) or {}
        whys = r.get("whys") or []
        if not (0 <= w < len(whys) and 0 <= i < len(whys[w]["claims"])):
            raise Problem(404, "not-found", "Not found", "This day has no such claim.")
        if whys[w]["claims"][i].get("agree") is not False:
            raise Problem(
                409,
                "no-disagreement",
                "Nothing to settle",
                "The engine agrees with this claim, or has no answer for it.",
            )
        if not LOG.key_used(cid, key) and str(i) in whys[w]["outcomes"]:
            raise Problem(
                409, "settled", "Settled", "This claim has its outcome already."
            )
        _write(
            cid,
            key,
            "round.claim_outcome",
            {"round": rid, "why": w, "claim": i, "outcome": outcome, "words": words},
        )
    return 200, {}, _one(course(cid), rid)


def _prices_now(c, r, at):
    """(the day's base price, the price now, the market's step, the page's scale) at a moment of a day, or a 409."""
    import position_result as PR
    import simulator_blind as B

    start = r["start"]
    base = B.day_base(B.minutes(r["coin"], start - B.DAY, start), start)
    ones = [
        m for m in B.minutes(r["coin"], at - B.DAY, at) if m[0] + B.M <= at
    ]  # ended by the moment
    now = B.day_base(ones, at)
    tick = PR.tick_of_rows(
        ones
    )  # the market's step, from the same minutes (a review, B1)
    if not base or not now or not tick:
        raise Problem(
            409,
            "no-price",
            "No price now",
            "The market has no price at this moment. Move the day on and place it then.",
        )
    return (
        base,
        now,
        tick,
        (base / 100 if c["config"]["blindness"]["prices_as_percent"] else 1.0),
    )


def _plan_entry(side, entry, now, tick):
    """A plan's entry in the market's prices. One that is a hair from the market's price step is put on it: the page's
    scale brings it back off by a hair, and a price the market only touched must stay a touch. Refused when it is not on the side the price has to
    come back to: that would be an order that fills as the price runs away, which a plan is not (decision 53)."""
    on_step = round(round(entry / tick) * tick, 10)
    if abs(on_step - entry) <= tick * 1e-3:
        entry = on_step  # the scale's hair, nothing more: an entry he set between two steps stays where he set it
    if not (now - entry if side == "long" else entry - now) >= tick * 0.98:
        raise Problem(
            422,
            "entry-beyond-price",
            "The entry is not on the pullback side",
            "A long waits under the price now and a short above it. For an entry at the price now, place it without an entry of your own.",
            [
                {
                    "pointer": "/entry",
                    "detail": "under the price now for a long, above it for a short",
                }
            ],
        )
    return entry


def _replan(c, rid, pid, headers, read_body):
    """A plan changed before it filled: PUT {"entry", "stop", "target", "at"} on the chart's scale. The plan as it stood
    is kept under it. From its fill on nothing of a position moves."""
    key = _need_key(headers)
    body = _body(read_body)
    entry, stop, target, at = (body.get(k) for k in ("entry", "stop", "target", "at"))
    seen = body.get("earlier", 0)  # how many earlier plans the tab that sends this saw
    if _is_int(at):
        at -= S.shift(c, rid)
    bad = [
        {"pointer": f"/{n}", "detail": f"the {n}, a price above zero"}
        for n, v in (("entry", entry), ("stop", stop), ("target", target))
        if not S._num(v) or v <= 0
    ]
    if not _is_int(seen) or seen < 0:
        bad.append({"pointer": "/earlier", "detail": "how many earlier plans you saw"})
    if not _is_int(at):
        bad.append({"pointer": "/at", "detail": "the moment it is changed at"})
    if bad:
        raise Problem(422, "invalid", "A value is not allowed", bad[0]["detail"], bad)
    cid = c["id"]
    given = [stop, target, entry]
    with LOG.hold(cid):
        c = course(cid)
        used = LOG.key_used(cid, key)
        if used:
            ev = LOG.event_of(cid, key)
            if (
                used[0] != "round.replanned"
                or not ev
                or (
                    ev["data"].get("round"),
                    ev["data"].get("id"),
                    ev["data"].get("from"),
                    ev["data"].get("given"),
                )
                != (rid, pid, at, given)
            ):
                raise _key_reused()
            return 200, {"Idempotent-Replayed": "true"}, _one(c, rid)
        if c["status"] != "locked":
            raise _not_playing("changes a plan")
        c = _settle(
            cid, rid
        )  # what the day has reached is written first: a plan that filled is no longer changed
        pos = next(
            (p for p in c["rounds"][rid].get("positions") or [] if p["id"] == pid), None
        )
        if not pos:
            raise Problem(
                404,
                "position-not-found",
                "No such position",
                "This day has no position with this id.",
            )
        if not pos.get("plan") or "fill" in pos:
            raise Problem(
                409,
                "plan-filled",
                "The trade is in",
                "From its fill on, the entry, the stop and the target stay where they are.",
            )
        if pos.get("closed"):
            raise Problem(
                409,
                "plan-over",
                "The plan is over",
                "This plan has ended. A new one is placed at the day's moment.",
            )
        r = _day_open(c, rid, at)
        if len(pos.get("earlier") or []) != seen:
            raise Problem(
                409,
                "plan-changed",
                "The plan changed",
                "The plan changed in another tab. Reload the day.",
            )
        base, now, tick, k = _prices_now(c, r, at)
        data = {
            "round": rid,
            "at": pos["at"],
            "id": pid,
            "from": at,
            "entry": _plan_entry(pos["side"], entry * k, now, pos["tick"]),
            "stop": stop * k,
            "target": target * k,
            "given": given,
        }
        bad = S.position_problems(
            pos["side"], data["entry"], data["stop"], data["target"], pos["tick"]
        )
        if bad:
            raise Problem(
                422, "invalid", "A value is not allowed", bad[0]["detail"], bad
            )
        _write(cid, key, "round.replanned", data)
        c = course(cid)
    return 200, {}, _one(c, rid)


def _round_candles(c, rid, query):
    """The round's candles of one timeframe up to its moment, blinded: never a candle after the moment, the market never
    named, prices from 100 at the day's first price when the course says so."""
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
        day_start = r["start"]
        base = B.day_base(B.minutes(r["coin"], day_start - B.DAY, day_start), day_start)
        if not base:  # never the raw prices: they would name the market
            raise Problem(
                409,
                "no-open-price",
                "This day has no price at its start",
                "This day has no price at its start, so it cannot be shown. Open a new day.",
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
    """One round as every answer about it gives it. A finished day carries the system's sealed calls, at its shown times."""
    import simulator_check as X

    out = S.view(c, rid, c["rounds"][rid])
    calls = X.day(c, rid)
    if calls is not None:
        s = S.shift(c, rid)
        out["check"] = [
            {
                **x,
                "events": [
                    {**e, "t": e["t"] + s, "known": e["known"] + s} for e in x["events"]
                ],
            }
            for x in calls
        ]
    return out


def _seen_everywhere():
    """The dates seen in every course: the trader is one person, what he saw in one course he has seen."""
    out = set()
    for c in courses():
        out |= set(c.get("seen") or {})
    return out


def _systems(method, rest, read_body=lambda: b""):
    """The systems: the simulations he made a system, read only."""
    if len(rest) > 1:
        raise Problem(404, "not-found", "Not found", "No such address in the API.")
    if method != "GET":
        raise Problem(
            405,
            "method-not-allowed",
            "Not allowed",
            "A system is read. It comes from a simulation.",
            headers={"Allow": "GET"},
        )
    import desk_mode  # the desk system while the Simulator is hidden (desk_mode.py)

    desk = [desk_mode.entry()] if desk_mode.on() else []
    if not rest:
        return (
            200,
            {},
            {"systems": desk + [x for x in light_list() if x["status"] == "graduated"]},
        )
    if desk and rest[0] == desk_mode.DESK_ID:
        return 200, {}, desk[0]
    c = course(rest[0]) if re.fullmatch(COURSE_ID, rest[0]) else None
    if not c or c["status"] != "graduated":
        raise Problem(
            404,
            "system-not-found",
            "No such system",
            "No simulation with this id is a system.",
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
        if parts[:2] == ["search", "shapes"]:
            return _shapes(method, headers, read_body)
        if parts[:1] == ["search"]:
            return _search(method, read_body)
        if parts == [
            "days"
        ]:  # whether a day can be dealt, and if not why (simulator_rounds.days_state)
            if method != "GET":
                raise Problem(
                    405,
                    "method-not-allowed",
                    "Not allowed",
                    "The state of the days is only read.",
                    headers={"Allow": "GET"},
                )
            return 200, {}, S.days_state()
        if parts[:1] != ["courses"]:
            raise Problem(404, "not-found", "Not found", "No such address in the API.")
        rest = parts[1:]
        if not rest:
            if method == "GET":
                deleted = "deleted=1" in (query or "")
                return 200, {}, {"courses": light_list(deleted)}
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
        if rest[1:2] == ["check"]:
            import simulator_check as X

            return X.route(method, cid, rest[1:], headers, read_body)
        if rest[1:2] in (["how"], ["lines"], ["setups"], ["families"], ["account"]):
            import simulator_how as H

            return H.route(method, cid, rest[1:], headers, read_body)
        if rest[1:2] == ["ideas"]:
            import simulator_ideas as I

            return I.route(method, cid, rest[1:], headers, read_body)
        if rest[1:] == ["markets", "add"] and method == "POST":
            return _add_markets(cid, headers, read_body)
        if rest[1:] == ["copy"] and method == "POST":
            return _copy(cid, headers, read_body)
        if rest[1:] == ["settings"] and method == "POST":
            return _configure(cid, headers, read_body)
        if rest[1:] == ["archive"] and method == "POST":
            return _archive(cid, headers, read_body)
        if rest[1:] == ["system"] and method == "POST":  # Make it a system
            import simulator_guard as G

            return G.graduate(cid, headers, read_body)
        if len(rest) == 2 and rest[1] in _LIFE and method == "POST":
            return _life(rest[1], cid, headers, read_body)
        raise Problem(404, "not-found", "Not found", "No such address in the API.")
    except Problem as p:
        return p.status, p.headers, p
