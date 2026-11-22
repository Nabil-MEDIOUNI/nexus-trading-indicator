"""The Simulator's games (docs/simulator.md, A game; docs/simulator-plan.md step 3): /api/v1/games.

A game is created with the first game's settings, set part by part while it is a draft, locked once, archived, never
deleted. Everything about a game is read from its events (simulator_events.py): created (with its whole configuration, so a
later change of the defaults never changes a game), configured (one part), locked, archived.

The API (tests/test_simulator_games.py):
  GET  /api/v1/games                         the list, light: id, name, status, level, version, times
  POST /api/v1/games                         a new draft: {name, style}. Its id comes from the Idempotency-Key, so a double
                                             click or a retry can only ever make one game.
  GET  /api/v1/games/{id}                    one game with its configuration. ETag: its version (its last event's number).
  PUT  /api/v1/games/{id}/config/{part}      one part of a draft, every value checked
  POST /api/v1/games/{id}/lock               the lock, only with If-Match: the version the trader saw
  POST /api/v1/games/{id}/archive            archived, still read, never changed again
Every write carries an Idempotency-Key, kept per game: a key is unique within the game it writes to, as a key is per
resource in most APIs. If-Match with an old version is a 412. Every refusal is RFC 9457 problem details
(application/problem+json) with a JSON pointer (RFC 6901) to each value refused.
"""

import contextlib
import datetime
import hashlib
import json
import logging
import os
import re
import threading
import unicodedata

import markets
import shared
import simulator_rounds as S
import simulator_events as E

log = logging.getLogger("nexus")

GAME_ID = E.GAME_ID
ROOT = os.path.join(shared.JOURNAL_DIR, "simulator")
LOG = E.EventLog(ROOT)
PROBLEM_BASE = "/api/v1/problems/"

COINS = list(markets.COINS)
LEARNING = ["BTC", "ETH", "SOL", "XRP", "LTC", "DOGE", "ADA", "XLM", "SUI", "LINK"]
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

# the eleven parts set before the lock, each field with what it may hold (docs/simulator.md, A game)
PARTS = {
    "goal": {"name": ("name",), "style": ("choice", ["day", "scalp", "swing"])},
    "markets": {"learning": ("set", COINS, 1), "test": ("set", COINS, 0)},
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
        "repeat_pct": ("int", 0, 30),
    },
    "account": {
        "size": ("choice", [5000, 10000, 25000, 50000, 100000]),
        "pass_pct": ("num", 1, 20),
        "floor_pct": ("num", 1, 20),
        "day_loss_pct": ("num", 0.5, 10),
        "risk_pct": ("num", 0.1, 5),
    },
    "orders": {
        "entry": ("choice", ["at_placement"]),
        "positions_at_once": ("choice", [1]),
    },
    "claude": {
        "questions_before_reveal": ("int", 0, 3),
        "talk": ("choice", ["short", "full"]),
        "proposals_from_level": ("int", 1, 9),
    },
    "mastery": {
        "facts_pct": ("int", 90, 100),
        "lesson_evidence_days": ("int", 10, 50),
        "setup_min_trades": ("int", 20, 100),
        "confidence_steps": ("choice", [2, 3, 5]),
    },
    "graduation": {"pass_within_days": ("int", 7, 60)},
}


def first_game(name, style="day"):
    """A new game: the first game's settings of the design."""
    return {
        "config": {
            "goal": {"name": name, "style": style},
            "markets": {
                "learning": list(LEARNING),
                "test": [c for c in COINS if c not in LEARNING],
            },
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
                "repeat_pct": 10,
            },
            "account": {
                "size": 5000,
                "pass_pct": 10,
                "floor_pct": 6,
                "day_loss_pct": 3,
                "risk_pct": 1,
            },
            "orders": {"entry": "at_placement", "positions_at_once": 1},
            "claude": {
                "questions_before_reveal": 2,
                "talk": "full",
                "proposals_from_level": 1,
            },
            "mastery": {
                "facts_pct": 100,
                "lesson_evidence_days": 20,
                "setup_min_trades": 30,
                "confidence_steps": 3,
            },
            "graduation": {"pass_within_days": 21},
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
    elif kind == "num":
        if (
            isinstance(v, bool)
            or not isinstance(v, (int, float))
            or v != v
            or not spec[1] <= v <= spec[2]
        ):
            bad(f"a number from {spec[1]} to {spec[2]}")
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
    if part == "markets" and not errors:
        learn = set(value["learning"])
        for i, c in enumerate(value["test"]):
            if c in learn:
                errors.append(
                    {
                        "pointer": f"/test/{i}",
                        "detail": f"{c} is a learning market, and a test market stays untouched",
                    }
                )
    if part == "account" and not errors and value["day_loss_pct"] >= value["floor_pct"]:
        errors.append(
            {
                "pointer": "/day_loss_pct",
                "detail": "a day's loss limit below the account's floor",
            }
        )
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


# ---- a game, read from its events
_FOLD = {}  # events file -> (its size and time, the game)
_FOLD_LOCK = threading.Lock()
_CREATE = (
    threading.RLock()
)  # names: a new game or a rename at a time, the name check and the write in one turn


def _count_day(g, rid, r):
    """Level 2's measures from a day once it has ended, never from a day still open: counted at each read, the home would
    show his counts grow on a blind day and not on a repeat, and tell him the open day came back (a review of step 4, B1).
    The mirror against him at his blind stops with facts, him against himself at each stop of a repeat. The exit is
    checked here: level 3 opens at the move that ends the day that completes it, once, and never closes."""
    for x in r.get("leans") or []:
        if r["kind"] == "blind":
            pred = next(
                (y for y in r.get("predictions") or [] if y["at"] == x["at"]), None
            )
            if pred and pred["basis"] != "no facts":
                g.setdefault("agree", []).append([pred["side"], x["side"], rid])
        elif r["kind"] == "repeat":
            then = next(
                (
                    y
                    for y in g["rounds"][r["of"]].get("leans") or []
                    if y["at"] == x["at"]
                ),
                None,
            )
            if then:  # a stop the first play has no read at is left out
                g.setdefault("selfp", []).append([then["side"], x["side"], rid])
    if (
        g["level"] == 2
        and S.reading_measures(g.get("agree") or [], g.get("selfp") or [])["opens"]
    ):
        g["level"] = 3


def _fold_one(gid, g, e, seen=None):
    """One event on the game. A value that would not pass the API today is not taken (a hand edit, an older version)."""
    t, d = e["type"], e["data"]
    if t == "game.created":
        if g is not None:
            return g  # a game is created once: a second created event never starts it over (a locked game stays locked)
        if (
            not _is_int(e["at"])
            or not isinstance(d["config"], dict)
            or set(d["config"]) != set(PARTS)
        ):
            raise TypeError("a created event without its configuration")
        for part, value in d["config"].items():
            check_part(part, value)
        return {
            "id": gid,
            "status": "draft",
            "level": 1,
            "config": json.loads(
                json.dumps(d["config"])
            ),  # its own copy: the log's cache of keys keeps the event as read (a review, 2026-11-21: a later change wrote into it and a retried create was refused)
            "created_at": e["berlin"],
            "created_ms": e["at"],
            "mode": "teach" if d.get("mode") == "teach" else "levels",
            "locked_at": None,
            "archived_at": None,
            "graduated_at": None,
            "weak": 0,  # the units of the level that come back (level 1, step 5)
            "rounds": {},  # r<n> -> the round as dealt (the market and the date: never in an answer while hidden)
            "seen": {},  # the Berlin dates seen, on every market at once
            "version": e["n"],
        }
    if g is None:
        return g
    if t == "game.configured":
        if d["part"] not in PARTS:
            raise KeyError(d["part"])
        # a value already checked in this replay is not checked again: a long game repeats its values (2026-11-21, the speed
        # budget: 20,000 events took 975 ms, mostly checks). The outcome is kept, a refusal too.
        k = (d["part"], repr(d["value"])) if seen is not None else None
        if k is not None and k in seen:
            ok, out = seen[k]
            if not ok:
                raise out.with_traceback(
                    None
                )  # the same refusal, never a trace grown by every event that repeats it
            g["config"][d["part"]] = out
        else:
            try:
                out = check_part(d["part"], d["value"])
            except (KeyError, TypeError, AttributeError, Problem) as err:
                if k is not None:
                    seen[k] = (False, err)
                raise
            if k is not None:
                seen[k] = (True, out)
            g["config"][d["part"]] = out
    elif t == "game.locked":
        g["status"], g["locked_at"] = "locked", e["berlin"]
    elif t == "game.archived":
        g["status"], g["archived_at"] = "archived", e["berlin"]
    elif t == "round.dealt":
        if g["status"] != "locked" or d.get("kind") not in ("blind", "repeat"):
            return g  # a round of a game that is not playing, or of a kind this code does not know, is passed over
        rounds, seen = g.setdefault("rounds", {}), g.setdefault("seen", {})
        first = rounds.get(d.get("of")) if d["kind"] == "repeat" else None
        if d["kind"] == "repeat" and (
            not first
            or first["kind"] != "blind"
            or (first["coin"], first["date"]) != (str(d["coin"]), str(d["date"]))
        ):
            return g  # a repeat of no day he played, or of another day than the one it names: passed over
        start, end = S.day_bounds(str(d["date"]))
        rounds[f"r{e['n']}"] = {
            "kind": d["kind"],
            "coin": str(d["coin"]),
            "date": str(d["date"]),
            "at": e["berlin"],
            "moment": start,
            "end": end,
            "level": g.get(
                "level", 1
            ),  # the level the day is played on, kept for the day
            "teach": g.get("mode")
            == "teach",  # a teach game's day: free of the level rules
        }
        if first:  # a day he played, dealt again unannounced: its date was seen with the first play (level 2 step 3)
            rounds[f"r{e['n']}"]["of"] = d["of"]
            return g
        seen[str(d["date"])] = 1
    elif t == "round.moved":
        r = (g.get("rounds") or {}).get(d.get("round"))
        to = d.get("to")
        if not r or not _is_int(to) or not r["moment"] < to <= r["end"]:
            return g  # a move back, past the day or of no round is passed over: a moment only goes forward
        r["moment"] = to
        if to == r["end"] and r.get("level", 1) >= 2:
            _count_day(g, d["round"], r)
        if to == r["end"] and r.get("level", 1) >= 3:
            _level3_exit(g)
    elif t == "round.leaned":
        r = (g.get("rounds") or {}).get(d.get("round"))
        words = "" if d.get("words") is None else d.get("words")
        if (
            g["status"] != "locked"
            or not r
            or r.get("level", 1) < 2
            or d.get("at") != r["moment"]
            or d.get("at") not in S.stops(g, r)
            or any(x["at"] == d.get("at") for x in r.get("leans") or [])
            or S.lean_problems(
                g["config"]["mastery"]["confidence_steps"],
                d.get("at") == S.stops(g, r)[0],
                d.get("side"),
                d.get("sure"),
                words,
            )
        ):
            return g  # a read the API would refuse (no level 2 day, off a stop, a second one, a value): passed over (B1)
        r.setdefault("leans", []).append(
            {
                "at": d["at"],
                "side": d["side"],
                "sure": d["sure"],
                "words": words.strip(),
                "given": e["berlin"],
            }
        )
        # the mirror learns from this read: the facts its prediction saw here, and his side (a stop with no facts teaches
        # nothing). Only reads already given are ever in this list when a later stop is predicted
        pred = next((x for x in r.get("predictions") or [] if x["at"] == d["at"]), None)
        if pred and pred["basis"] != "no facts":
            # every read he gave with the chart's facts, on any kind of day: the one count both kinds report, so no day
            # tells by its count what came before it (the recheck of level 2, B3)
            g["given"] = g.get("given", 0) + 1
        if (
            pred and pred["basis"] != "no facts" and r["kind"] != "repeat"
        ):  # a repeat's read would teach it an answer it has seen
            g.setdefault("mirror", []).append(
                [pred["facts"], d["side"], d["round"], d["at"]]
            )
    elif t == "round.placed":
        r = (g.get("rounds") or {}).get(d.get("round"))
        if (
            g["status"] != "locked"
            or not r
            or (r.get("level", 1) < 3 and not r.get("teach"))
            or d.get("at") != r["moment"]
            or r["moment"] >= r["end"]
            or S.open_position(g)
            or not S._num(d.get("base"))
            or d.get("base") <= 0
            or not S._num(
                d.get("entry")
            )  # never None: the check below reads None as "the values only" (B2)
            or d.get("entry") <= 0
            or any(x["at"] == d.get("at") for x in r.get("skips") or [])
            or S.position_problems(
                d.get("side"),
                d.get("entry"),
                d.get("stop"),
                d.get("target"),
                d.get("tick"),
            )
        ):
            return g  # a position the API would refuse (no level 3 day, another moment, one still open, a value): passed over
        why = _why_in(r, d)
        if why is False:
            return g  # a level 4 decision with no why, or a why that is not a fact: the API refuses it too
        r.setdefault("positions", []).append(
            {k: d[k] for k in ("at", "side", "entry", "stop", "target", "base", "tick")}
            | {"placed": e["berlin"], "why": why}
        )
    elif t == "round.skipped":
        r = (g.get("rounds") or {}).get(d.get("round"))
        words = d.get("words")
        if (
            g["status"] != "locked"
            or not r
            or r.get("level", 1) < 3
            or d.get("at") != r["moment"]
            or d.get("at") not in S.stops(g, r)
            or any(x["at"] == d.get("at") for x in r.get("skips") or [])
            or any(x["at"] == d.get("at") for x in r.get("positions") or [])
            or S.open_position(g)
            or not isinstance(words, str)
            or not 1 <= len(words.strip()) <= (2000 if d.get("why") else 1000)
            or (
                isinstance(d.get("why"), dict)
                and words.strip() != str(d["why"].get("words", "")).strip()
            )
        ):
            return g  # a skip the API would refuse: passed over
        why = _why_in(r, d)
        if why is False:
            return g  # a level 4 skip with no why: the API refuses it too
        r.setdefault("skips", []).append(
            {"at": d["at"], "words": words.strip(), "given": e["berlin"]}
            | ({"why": why} if why else {})
        )
    elif t == "round.drawn":
        r = (g.get("rounds") or {}).get(d.get("round"))
        kept, bad = S.drawings_of(d.get("drawings"))
        if g["status"] != "locked" or not r or bad:
            return g  # drawings the API would refuse
        r["drawings"] = kept
    elif t in ("lesson.said", "lesson.versioned"):
        r = (g.get("rounds") or {}).get(d.get("round"))
        if g["status"] != "locked" or not r:
            return g
        if d.get("at") is None:  # the day's own talk
            if not r.get("teach") or t != "lesson.said":
                return g
            holder = r
        else:
            kind, dec = S.decision_at(r, d.get("at"))
            if not dec or not S.talk_open(r, kind, dec):
                return g  # a lesson before the result, or of no decision: the API refuses it too
            holder = dec
        lesson = holder.setdefault(
            "lesson" if holder is not r else "talk",
            {"version": 1, "versions": [], "said": []},
        )
        if t == "lesson.said":
            words = d.get("words")
            if (
                d.get("by") not in ("him", "claude")
                or not isinstance(words, str)
                or not 1 <= len(words.strip()) <= 8000
            ):
                return g
            lesson["said"].append(
                {
                    "by": d["by"],
                    "words": words.strip(),
                    "version": lesson["version"],
                    "at": e["berlin"],
                }
            )
        else:
            reason = d.get("reason")
            if not isinstance(reason, str) or not 1 <= len(reason.strip()) <= 1000:
                return g
            lesson["versions"].append(
                {
                    "n": lesson["version"] + 1,
                    "reason": reason.strip(),
                    "replaces": lesson["version"],
                }
            )
            lesson["version"] += 1
    elif t == "round.answered":
        r = (g.get("rounds") or {}).get(d.get("round"))
        kind, dec = S.decision_at(r or {}, d.get("at"))
        if (
            g["status"] != "locked"
            or not r
            or r.get("level", 1) < 4
            or not dec
            or dec.get("answers") is not None
        ):
            return g  # answers the API would refuse: no level 4 decision there, or answered already
        kept, bad = S.answers_of(
            d.get("answers"), len(S.questions(g["id"], d["round"], d["at"], kind))
        )
        if bad:
            return g
        dec["answers"] = kept
    elif t == "round.closed":
        r = (g.get("rounds") or {}).get(d.get("round"))
        pos = next(
            (x for x in (r or {}).get("positions") or [] if x["at"] == d.get("at")),
            None,
        )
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
            return g  # a result the day has not reached, a second one, or of no position: passed over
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
        pos["closed"]["ran_to"] = (
            ran_to  # how far he has seen: the random entry reads no further (a review, N5)
        )
        if max(closed_at, ran_to) > r["end"]:
            day = S.readable_days.next_date(r["date"])
            last = S.readable_days.date_of(max(closed_at, ran_to))
            while day <= last:
                g.setdefault("seen", {})[day] = 1
                day = S.readable_days.next_date(day)
        if r["moment"] >= r["end"]:
            _level3_exit(
                g
            )  # the move to 23:59 is written before the day's last result: the exit is checked at it too
    elif t == "round.predicted":
        r = (g.get("rounds") or {}).get(d.get("round"))
        p = d.get("p")
        if (
            g["status"] != "locked"
            or not r
            or r.get("level", 1) < 2
            or d.get("at") != r["moment"]
            or d.get("at") not in S.stops(g, r)
            or any(x["at"] == d.get("at") for x in r.get("predictions") or [])
            or any(x["at"] == d.get("at") for x in r.get("leans") or [])
            or d.get("side") not in S.SIDES
            or not isinstance(p, dict)
            or set(p) != set(S.SIDES)
            or not all(
                isinstance(v, (int, float)) and not isinstance(v, bool)
                for v in p.values()
            )
            or d.get("basis") not in ("neighbours", "shares", "no facts")
            or not isinstance(d.get("facts"), dict)
        ):
            return g  # a prediction after his read, a second one, off a stop or malformed: never kept
        r.setdefault("predictions", []).append(
            {
                "at": d["at"],
                "side": d["side"],
                "p": dict(p),
                "basis": d["basis"],
                "near": list(d.get("near") or []),
                "reads": d.get(
                    "reads"
                ),  # how many earlier reads it had (the page says so)
                "facts": dict(d["facts"]),
            }
        )
    elif t == "round.read":
        r = (g.get("rounds") or {}).get(d.get("round"))
        if (
            not r
            or r["kind"] not in ("blind", "repeat")
            or d.get("unit") not in S.UNITS
        ):
            return g  # a mark on no round, or of a unit this code does not know, is passed over
        here = f"{d['unit']}@{d.get('tf', '')}@{r['moment']}"
        done = r.setdefault(
            "marked_at", {}
        )  # unit@tf@moment of every mark: a second one found at once, not by a scan
        if here in done:
            return g  # one mark a unit, timeframe and moment: a second one (a hand edit) is passed over
        done[here] = 1
        r.setdefault("reads", []).append(
            {
                "unit": d["unit"],
                "tf": str(d.get("tf", "")),
                "shown": str(d.get("shown", "")),
                "verdict": "right" if d.get("verdict") == "right" else "wrong",
                "note": str(d.get("note", "")),
                "at": r[
                    "moment"
                ],  # the moment the server kept, never one the page sends
            }
        )
        if r["kind"] == "repeat":
            return g  # kept with the day, never an exam mark: its date is seen (a review of step 3, N2)
        marks = g.setdefault("marks", {}).setdefault(d["unit"], [])
        marks.append([r["reads"][-1]["verdict"], d["round"], r["reads"][-1]["tf"]])
        passed, pct = g.setdefault("passed", {}), g["config"]["mastery"]["facts_pct"]
        # only the unit just marked can change: the others keep what they held (a review, 2026-11-21, C1: all six every mark
        # made a write grow with the square of the marks)
        holds = g.setdefault("holds", {})
        holds[d["unit"]] = S.day_tally_holds(
            S.tally(g.setdefault("tally", {}).setdefault(d["unit"], []), marks[-1]), pct
        )
        holds = {u: holds.get(u, False) for u in S.UNITS}
        if not passed.get(d["unit"]) and holds[d["unit"]]:
            passed[d["unit"]] = e[
                "berlin"
            ]  # a unit passes once: when its marks miss later, it comes back (weak)
        g["weak"] = sum(1 for u in S.UNITS if passed.get(u) and not holds[u])
        if g["level"] == 1 and all(holds.values()):
            g["level"] = (
                2  # every unit holds at once: level 2 opens, once, from the events, and never closes (a review, 2026-11-21)
            )
    elif t == "round.viewed":
        r = (g.get("rounds") or {}).get(d.get("round"))
        frm, to = d.get("from"), d.get("to")
        if (
            not r
            or not _is_int(frm)
            or not _is_int(to)
            or not frm <= to <= r["moment"]
            or to - frm > S.VIEW_MAX_MS
        ):
            return g  # a view of no round, past its moment or wider than any screen is passed over
        seen, day = g.setdefault("seen", {}), S.readable_days.date_of(frm)
        last = S.readable_days.date_of(to)
        while (
            day <= last
        ):  # every Berlin date the stretch touches: seen on every market (docs/simulator.md, Seen)
            seen[day] = 1
            day = S.readable_days.next_date(day)
    elif t == "game.graduated":
        if g["status"] != "locked":
            return (
                g  # only a locked game graduates: an event out of order is passed over
            )
        g["status"], g["graduated_at"] = "graduated", e["berlin"]
    g["version"] = e["n"]
    return g


def _fold(gid, events):
    """The game from its events. An event that does not fit (from an older version, edited by hand) is passed over, never
    breaking the game or the list (2026-11-20, a fresh review: one configured event with no part made every list a 500)."""
    g, seen = None, {}  # the values checked in this replay only
    for e in events:
        try:
            g = _fold_one(gid, g, e, seen)
        except (KeyError, TypeError, AttributeError, Problem):
            continue
    if g is not None:
        g["name"] = g["config"]["goal"]["name"]
    return g


def game(gid):
    """The game as its events tell it, or None. Kept until its file changes."""
    if not isinstance(gid, str) or not re.fullmatch(GAME_ID, gid):
        return None
    path = os.path.join(ROOT, gid, "events.jsonl")
    try:
        st = os.stat(path)
    except OSError:
        return None
    stat = (st.st_size, st.st_mtime_ns)
    with _FOLD_LOCK:
        hit = _FOLD.get(path)
        if hit and hit[0] == stat:
            return json.loads(json.dumps(hit[1]))
    g = _fold(gid, LOG.read(gid)["events"])
    with _FOLD_LOCK:
        _FOLD[path] = (stat, g)
    return json.loads(json.dumps(g)) if g else None


def games():
    out = [g for g in (game(gid) for gid in LOG.games()) if g]
    return sorted(
        out, key=lambda g: (g["created_ms"], g["id"])
    )  # in the order made, to the millisecond


def _light(g):
    out = {
        k: g.get(
            k
        )  # a field a game of an older version lacks reads as None, never a failed list
        for k in (
            "id",
            "name",
            "status",
            "level",
            "version",
            "created_at",
            "locked_at",
            "archived_at",
            "graduated_at",
            "weak",
        )
    }
    out["mode"] = (
        g.get("mode") or "levels"
    )  # the home draws a teach game's days, a levels game's path
    out["rounds"] = len(g.get("rounds") or {})  # counted, never listed
    return out


def _id_of(key):
    """A game's id from the key of the request that made it: the same key, the same game."""
    h = int(hashlib.sha256(key.encode("utf-8")).hexdigest(), 16)
    abc, out = "abcdefghijklmnopqrstuvwxyz0123456789", ""
    for _ in range(10):
        h, r = divmod(h, 36)
        out += abc[r]
    return "g_" + out


# ---- the requests
SERVER_KEY = "server:"  # the keys of what the server writes by itself (a prediction): never a client's (a review, N3)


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


def _etag(g):
    return f'"{g["version"]}"'


def _match(headers, g, required):
    """If-Match: a list of versions matches when one of them is the game's (RFC 9110). The lock needs a real version: * never
    stands for one the trader saw."""
    m = (headers.get("If-Match") or "").strip()
    tags = [t.strip() for t in m.split(",") if t.strip()]
    if required and (not tags or tags == ["*"]):
        raise Problem(
            428,
            "version-required",
            "The version you saw is missing",
            "Send the game's version in If-Match, so a change made in another tab is never locked unseen.",
        )
    if not tags or (not required and "*" in tags):
        return
    if _etag(g) not in tags:
        raise Problem(
            412,
            "version-changed",
            "The game changed since you saw it",
            f"The game is at version {g['version']}. Read it again before this change.",
        )


def _state_allows_change(g):
    if g["status"] == "locked":
        raise Problem(
            409,
            "game-locked",
            "The game is locked",
            "A locked game's settings never change. Start a new game to play with other settings.",
        )
    if g["status"] == "archived":
        raise Problem(
            409,
            "game-archived",
            "The game is archived",
            "An archived game is kept as it was and never changed.",
        )
    if g["status"] == "graduated":
        raise Problem(
            409,
            "game-graduated",
            "The game is a system",
            "A graduated game's settings never change. Start a new game to play with other settings.",
        )


def _name_free(name, but=None):
    low = name.strip().lower()
    for g in games():
        if g["status"] != "archived" and g["id"] != but and g["name"].lower() == low:
            raise Problem(
                409,
                "name-taken",
                "Another game has this name",
                f"{g['name']} is the name of a game you have. Pick another name.",
                [{"pointer": "/name", "detail": "the name of another game"}],
            )


def _public(g):
    """A game as an answer: its rounds counted, never listed (each round is read on its own, blinded), its seen dates left
    out (they would name what a blind round hides)."""
    out = {
        k: v
        for k, v in g.items()
        if k
        not in (
            "rounds",
            "seen",
            "marks",
            "passed",
            "holds",
            "tally",
            "marked_at",
            "mirror",
            "agree",
            "selfp",
            "given",
        )
    }
    out["weak"] = g.get("weak", 0)
    out["rounds"] = len(g.get("rounds") or {})
    return out


def _answer(status, g, replayed=False, extra=None):
    h = {"ETag": _etag(g)}
    g = _public(g)
    if replayed:
        h["Idempotent-Replayed"] = "true"
    h.update(extra or {})
    return status, h, g


def _key_reused():
    return Problem(
        422,
        "idempotency-key-reused",
        "The Idempotency-Key was used by another request",
        "Make a new key for a new request.",
    )


def _write(gid, key, type_, data):
    try:
        ev = LOG.append(gid, type_, data, key=key)
    except E.KeyConflict as err:
        raise _key_reused() from err
    return ev.get("replayed", False)


def _create(headers, read_body):
    key = _need_key(headers)
    body = _body(read_body)
    unknown = [k for k in body if k not in ("name", "style", "mode", "sessions")]
    if (
        unknown
    ):  # never a field passed over without a word ({"Style": "scalp"} made a day game)
        e = [
            {"pointer": _ptr(k), "detail": f"{k} is not a field of a new game"}
            for k in unknown[:20]
        ]
        raise Problem(422, "invalid", "A value is not allowed", e[0]["detail"], e)
    goal = check_part(
        "goal", {"name": body.get("name"), "style": body.get("style", "day")}
    )
    mode = body.get("mode", "levels")
    if mode not in ("teach", "levels"):
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "mode is teach or levels",
            [{"pointer": "/mode", "detail": "teach or levels"}],
        )
    gid = _id_of(key)
    data = first_game(goal["name"], goal["style"])
    if (
        mode == "teach"
    ):  # he teaches freely: the level rules never apply to its days (the trader, 2026-11-22)
        data["mode"] = "teach"
        if (
            "sessions" in body
        ):  # the sessions he trades, picked when the game is made: a day stops at each
            data["config"]["windows"] = check_part(
                "windows", {"checkpoints": body["sessions"], "context": ["asia"]}
            )
    elif "sessions" in body:
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "sessions is a field of a teach game",
            [{"pointer": "/sessions", "detail": "a field of a teach game"}],
        )
    with _CREATE, LOG.hold(gid):
        same = LOG.same_request(gid, key, "game.created", data)
        if same is False:
            raise _key_reused()
        if same is None:
            _name_free(goal["name"])
        replayed = _write(gid, key, "game.created", data)
        lock_key = f"{SERVER_KEY}lock|{key}"
        if mode == "teach" and not LOG.event_of(gid, lock_key):
            _write(
                gid, lock_key, "game.locked", {}
            )  # a teach game needs no setup: it plays at once
    return _answer(201, game(gid), replayed, {"Location": f"/api/v1/games/{gid}"})


def _change(gid, headers, read_body, type_, part=None, match_required=False):
    key = _need_key(headers)
    if not game(gid):
        read_body()
        raise Problem(
            404, "game-not-found", "No such game", "There is no game with this id."
        )
    if part is not None and part not in PARTS:
        read_body()
        raise Problem(
            404,
            "part-not-found",
            "No such part",
            f"A game's parts are {', '.join(PARTS)}.",
        )
    if part is not None:
        data = {"part": part, "value": check_part(part, _body(read_body))}
    else:
        read_body()  # read whatever came with it, so it never spoils the next request on the connection
        data = {}
    # a rename takes the names' lock first, in the order a new game takes it: no two games ever get one name at once
    outer = _CREATE if part == "goal" else contextlib.nullcontext()
    with outer, LOG.hold(gid):  # the read, the checks and the write in one turn
        g = game(gid)
        same = LOG.same_request(gid, key, type_, data)
        if same:  # a retry of a change already made answers it, whatever happened to the game since
            return _answer(200, g, True)
        if same is False:
            raise _key_reused()
        _match(headers, g, match_required)
        if type_ == "game.archived":
            if g["status"] == "archived":
                raise Problem(
                    409,
                    "game-archived",
                    "The game is archived",
                    "It is archived already.",
                )
        else:
            _state_allows_change(g)
        if part == "goal":
            _name_free(data["value"]["name"], but=gid)
        _write(gid, key, type_, data)
    return _answer(200, game(gid))


def _rounds(method, gid, rest, headers, read_body, query=""):
    """A game's rounds: POST deals one (a locked game, an Idempotency-Key, {"kind": "blind"}), GET lists them, GET <id> reads
    one. Every answer is blinded as the game's settings say (simulator_rounds.view)."""
    g = game(gid)
    if not g:
        read_body()
        raise Problem(
            404, "game-not-found", "No such game", "There is no game with this id."
        )
    if len(rest) == 2 and rest[0] not in (g.get("rounds") or {}):
        read_body()
        raise Problem(
            404,
            "round-not-found",
            "No such round",
            "This game dealt no round with this id.",
        )
    if (
        rest[1:] == ["talk", "versions"] and method == "POST"
    ):  # three parts: before the two part routes below
        return _talk_version(g, rest[0], headers, read_body)
    if len(rest) == 2:
        if rest[1] == "moves" and method == "POST":
            return _move(g, rest[0], headers, read_body)
        if rest[1] == "candles" and method == "GET":
            return _round_candles(g, rest[0], query)
        if rest[1] == "reads" and method == "POST":
            return _read(g, rest[0], headers, read_body)
        if rest[1] == "views" and method == "POST":
            return _view(g, rest[0], headers, read_body)
        if rest[1] == "positions" and method == "POST":
            return _position(g, rest[0], headers, read_body)
        if rest[1] == "skips" and method == "POST":
            return _skip(g, rest[0], headers, read_body)
        if rest[1] == "drawings" and method == "PUT":
            return _drawn(g, rest[0], headers, read_body)
        if rest[1] == "talk" and len(rest) == 2 and method == "POST":
            return _talk(g, rest[0], headers, read_body)
        if rest[1] == "answers" and method == "POST":
            return _give_answers(g, rest[0], headers, read_body)
        if rest[1] == "leans" and method == "POST":
            return _lean(g, rest[0], headers, read_body)
    if method == "GET":
        rounds = g.get("rounds") or {}
        if not rest:
            return 200, {}, {"rounds": [S.view(g, rid, r) for rid, r in rounds.items()]}
        if len(rest) == 1 and rest[0] in rounds:
            # one round as the page loads it: with whether its day lost the daily limit, so a reload says why there is no
            # form (the review of the whole level 3, N2). Only here: it plays the book
            return (
                200,
                {},
                _one(g, rest[0]),
            )
        raise Problem(
            404,
            "round-not-found",
            "No such round",
            "This game dealt no round with this id.",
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
            "A round is blind, the only kind of this level.",
            [{"pointer": "/kind", "detail": "blind"}],
        )
    with LOG.hold(gid):
        g = _settle_ended(
            gid
        )  # a day left with its position unplayed is played first (a review, B2)
        used = LOG.key_used(gid, key)
        if (
            used and used[0] == "round.dealt"
        ):  # a retry: the round this key dealt, whatever was dealt since
            ev = LOG.event_of(gid, key)  # read once, not once a round
            rid = f"r{ev['n']}" if ev else ""
            if rid in g["rounds"]:
                return (
                    200,
                    {"Idempotent-Replayed": "true"},
                    _one(g, rid),
                )
        if used:
            raise _key_reused()
        if g["status"] != "locked":
            raise Problem(
                409,
                "game-not-locked",
                "The game is not playing",
                "A game deals its days once it is locked, and until it is archived or graduates.",
            )
        if any(
            x["kind"] in ("blind", "repeat")
            and x.get("level", 1) >= 2
            and x["moment"] < x["end"]
            for x in (g.get("rounds") or {}).values()
        ):  # a day left open is never scored: leaving the ones the mirror read wrong would raise it (a review, N6)
            raise Problem(
                409,
                "day-open",
                "A day is open",
                "Finish the day you are on first. Each day counts once it reaches 23:59.",
            )
        # every deal draws a new day first, a repeat too: the same answers (503 while the days are counted, 409 with none
        # left) and about the same time, so nothing tells a repeat (a review of step 3, N5)
        try:
            got = S.draw(g, key, _seen_everywhere())
        except S.NotReady as err:
            raise Problem(
                503,
                "days-not-ready",
                "The days are being counted",
                "The readable days of each market are still being counted from the Kraken history. Try again soon. A Cockpit without the history on this computer has no days to deal.",
            ) from err
        if not got:
            raise Problem(
                409,
                "no-day-left",
                "No day left",
                "Every readable day of this game's learning markets before its sealed months has been seen. A new game, or more learning markets, deals more.",
            )
        rep = S.repeat_pick(g, key, S.TODAY())
        if rep:  # a day he played comes back, unannounced: the page asked for a blind day and gets one (level 2 step 3)
            first = g["rounds"][rep]
            data = {
                "kind": "repeat",
                "coin": first["coin"],
                "date": first["date"],
                "of": rep,
            }
        else:
            data = {"kind": kind, "coin": got[0], "date": got[1]}
        _write(gid, key, "round.dealt", data)
        rid = f"r{LOG.event_of(gid, key)['n']}"  # the event this deal wrote, never the newest of the list
        # a level 2 day starts at its 07:00 stop: the mirror's read of it, first. Should this fail after the deal is written,
        # a retry answers the round without it, and the read writes it before itself (a review, N7)
        g = _predict(gid, rid)
    return (
        201,
        {"Location": f"/api/v1/games/{gid}/rounds/{rid}"},
        _one(g, rid),
    )


def _move(g, rid, headers, read_body):
    """A round's moment, moved forward: {"to": ms}, after the moment and at the latest at 23:59 Berlin of its day."""
    key = _need_key(headers)
    to = _body(read_body).get("to")
    gid = g["id"]
    with LOG.hold(gid):
        g = game(gid)
        r = g["rounds"][rid]
        used = LOG.key_used(gid, key)
        if used:
            if not LOG.same_request(gid, key, "round.moved", {"round": rid, "to": to}):
                raise _key_reused()  # another kind of request, another round or another moment: never answered as this one
            g = _settle(
                gid, rid
            )  # a retry after a crash: the result the first try never wrote (a review, B2)
            return (
                200,
                {"Idempotent-Replayed": "true"},
                _one(g, rid),
            )  # a retry: the round as it is now
        if g["status"] != "locked":
            raise Problem(
                409,
                "game-not-locked",
                "The game is not playing",
                "Only a playing game's days move on.",
            )
        if not _is_int(to) or not r["moment"] < to <= r["end"]:
            raise Problem(
                422,
                "invalid",
                "A value is not allowed",
                "A day only moves forward, at the latest to 23:59.",
                [{"pointer": "/to", "detail": "after the moment, at the latest 23:59"}],
            )
        if r.get("level", 1) >= 2:
            read = {x["at"] for x in r.get("leans") or []}
            if (
                any(r["moment"] <= s < to and s not in read for s in S.stops(g, r))
                and not (to == r["end"] and _no_price_at_open(r))
            ):  # a day that cannot be shown ends without reads, never a step into it (a fresh review, B2)
                raise Problem(
                    409,
                    "read-first",
                    "Your read first",
                    "The day waits at each checkpoint for your read before it moves on.",
                )
        if S.unanswered(
            g, r
        ):  # the questions are about his moment: answered before the day shows more (level 4 step 2)
            raise Problem(
                409,
                "answer-first",
                "Your answers first",
                "The day waits for your answers to the questions about your decision before it moves on.",
            )
        _write(gid, key, "round.moved", {"round": rid, "to": to})
        _settle(
            gid, rid
        )  # a position whose exit the day has now passed gets its result, before anything else
        g = _predict(
            gid, rid
        )  # landed on a stop: the mirror's read is written before the answer leaves
    return 200, {}, _one(g, rid)


WEEK = 7 * 86400000


def _level3_days(g):
    """His level 3 blind days played to their end, in the order he played them, and the R of each trade on them (a stop
    or a target: "open" and "no trade" never count, nor a repeat)."""
    days, each = [], []
    for rid in sorted(g.get("rounds") or {}, key=lambda x: int(x[1:])):
        r = g["rounds"][rid]
        if r["kind"] != "blind" or r.get("level", 1) != 3 or r["moment"] < r["end"]:
            continue  # level 3's days only: a day of level 4 is the next level's (a review, N4)
        days.append(rid)
        for p in r.get("positions") or []:
            c = p.get("closed")
            if (
                c
                and c["exit"] in ("stop", "target")
                and S._num(c.get("R"))
                and not c.get("gap")
            ):
                each.append(
                    c["R"]
                )  # never one played over a gap, as the accounts (a review, B1)
    return days, each


def _level3_exit(g):
    """In the fold: level 4 opens once, when 40 level 3 blind days have ended with the game's setup_min_trades trades with
    an R. It never closes."""
    if g.get("level") != 3:
        return
    days, each = _level3_days(g)
    if S.deciding_measures(each, len(days), g["config"]["mastery"]["setup_min_trades"])[
        "opens"
    ]:
        g["level"] = 4


def _settle_ended(gid):
    """Inside the game's hold: every day already at 23:59 that still has an open position gets its result. A crash between
    the move to 23:59 and its result left one open for good, and one position at a time blocked every later day (a review
    of step 2, B2). Returns the game as it is after."""
    g = game(gid)
    for rid, r in list((g.get("rounds") or {}).items()):
        if r["moment"] >= r["end"] and any(
            not p.get("closed") for p in r.get("positions") or []
        ):
            g = _settle(gid, rid)
    return g


def _settle(gid, rid):
    """Inside the game's hold: the day's open position played by position_result.play_strict (the one player of the
    backtest, the forward test and Live) on the minutes from its placement to the moment, with the tick kept at its
    placement. Its result is written only once the minute it ended in has closed by the moment: the page never learns it
    sooner. At 23:59 an open position plays on, a week of minutes at a time, to its stop or its target (docs/simulator.md,
    A position). A gap in the minutes is played over and marked."""
    import position_result as PR
    import simulator_blind as B

    g = game(gid)
    r = g["rounds"][rid]
    pos = next((p for p in r.get("positions") or [] if not p.get("closed")), None)
    if not pos:
        return g
    over = r["moment"] >= r["end"]
    side = 1 if pos["side"] == "long" else -1
    if not over:
        ends = [r["moment"]]
    else:
        # past 23:59 a week at a time, at most 8, and never into the sealed months (a review of step 2, N3)
        sealed = S.readable_days.midnight(
            S.sealed_from(S.TODAY(), g["config"]["days"]["sealed_months"])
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
    if res is None:
        return g
    if res["exit"] in ("stop", "target"):
        closed_at = ran_to = res["at"]
    elif res["exit"] == "no trade":
        # known at the minute it would have filled in: the first minute read from the placement on, after a hole too (the
        # review of the whole level 3, N6: it was dated by the placement)
        closed_at = ran_to = next((x[0] for x in rows if x[0] >= pos["at"]), pos["at"])
    else:
        if not over:
            return g  # still open: nothing is said
        # no stop and no target in the weeks played: kept as open, no R. It ran to the last minute read, and every day to
        # it is seen: its range tells him about them (a review of step 2, B1)
        closed_at, ran_to = r["end"], read_to
        res = {"exit": "open", "R": None, "mins": None}
    if closed_at + B.M > r["moment"] and not over:
        return g  # its minute has not closed by the moment: the day has not reached it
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
    _write(gid, f"{SERVER_KEY}close|{rid}|{pos['at']}", "round.closed", data)
    return game(gid)


def _predict(gid, rid, before_read=False):
    """Inside the game's hold: when the round is at a level 2 stop with no prediction and no read yet, the mirror reads the
    facts there and writes its prediction, from his reads given before (docs/simulator-level2-plan.md step 2). Returns the
    game as it is after."""
    import simulator_mirror as MR

    g = game(gid)
    r = g["rounds"][rid]
    at = r["moment"]
    if (
        r.get("level", 1) < 2
        or at not in S.stops(g, r)
        or any(x["at"] == at for x in r.get("predictions") or [])
        or any(x["at"] == at for x in r.get("leans") or [])
    ):
        return g
    import simulator_blind as B

    # above and below are read from the price at the moment: the close of the last minute that ended by it (a review, N1)
    try:
        price = B.day_base(B.minutes(r["coin"], at - B.DAY, at), at)
    except Exception as err:  # a broken candle store never stops the day: the tool reads each frame's own close (N8)
        log.warning("no price for %s %s at %s: %s", gid, rid, at, err)
        price = None
    try:
        state = MR.facts_at(r["coin"], at, price)
    except MR.FactsFailed as err:
        # the tool did not answer: nothing is written now, the next request tries again. Before his read something must
        # be written, so it is "no facts" then (a review, N2: a failure kept for good lost his read from the mirror)
        log.warning("no facts for %s %s at %s: %s", gid, rid, at, err)
        if not before_read:
            return g
        state = None
    facts = MR.words(state, g["config"]["chart"]["timeframes"]) if state else {}
    rows = g.get("mirror") or []
    if r["kind"] == "repeat":
        # a repeat votes like any day (a review of all of level 2, B1): never with its first play's reads (the answer it
        # would know, at distance 0), and with its own reads of today, so its count and its names move as a blind day's.
        # Its reads still join no lasting row and no score
        own = [
            [p["facts"], x["side"], rid, x["at"]]
            for x in r.get("leans") or []
            for p in r.get("predictions") or []
            if p["at"] == x["at"] and p["basis"] != "no facts"
        ]
        rows = [x for x in rows if x[2] != r["of"]] + sorted(own, key=lambda x: x[3])
    got = MR.predict(rows, facts)
    # the count is the reads he has given, on every kind of day: a repeat's vote leaves the first play out and its reads
    # join no lasting row, but the count does not tell (the recheck of level 2, B2 and B3)
    got["reads"] = g.get("given", 0)
    _write(
        gid,
        f"{SERVER_KEY}predict|{rid}|{at}",
        "round.predicted",
        {"round": rid, "at": at, "facts": facts, **got},
    )
    return game(gid)


def _no_price_at_open(r):
    """True when the day has no price at 07:00: its chart cannot be shown (the candle route refuses it), so nothing can be
    read on it. The history decides, never the page's word."""
    import simulator_blind as B

    start = S.day_bounds(r["date"])[0]
    return B.day_base(B.minutes(r["coin"], start - B.DAY, start), start) is None


def _level3_day(g, rid, at, what):
    """The checks a decision shares: a playing game, a day dealt on level 3, not over, at the moment the day is at."""
    if g["status"] != "locked":
        raise Problem(
            409,
            "game-not-locked",
            "The game is not playing",
            f"Only a playing game takes {what}.",
        )
    r = g["rounds"][rid]
    if r.get("level", 1) < 3 and not r.get("teach"):
        raise Problem(
            409,
            "not-level-3",
            "A day of an earlier level",
            f"This day was dealt before level 3: it takes no {what}.",
        )
    if r["moment"] >= r["end"]:
        raise Problem(
            409,
            "day-over",
            "The day is over",
            f"A day that has reached 23:59 takes no more {what}.",
        )
    if at != r["moment"]:
        raise Problem(
            409,
            "moment-moved",
            "The day has moved on",
            "This was decided at another moment. Decide where the day is now.",
        )
    # his read at a checkpoint comes before his decision there, as on the page (the review of the whole level 3, N7). The
    # request's own check, like the day loss: a log written before it replays as it was
    if (
        not r.get("teach")
        and r["moment"] in S.stops(g, r)
        and not any(x["at"] == r["moment"] for x in r.get("leans") or [])
    ):  # a teach day forces no read
        raise Problem(
            409,
            "read-first",
            "Your read first",
            "At a checkpoint your read comes first, then your position or your skip.",
        )
    return r


def _why_in(r, d):
    """The fold's side of his why: the why as kept, None when there is none to keep, False when the API would refuse: no why
    on a level 4 day, a why on a level 3 day, a why that is not a fact. A decision written before the why existed (marked
    by its upgrade) is kept without one."""
    level = r.get("level", 1)
    if r.get("teach"):  # optional on a teach day, checked as facts when given
        if d.get("why") is None:
            return None
        why, wrong = S.why_of(d["why"])
        return False if wrong else why
    if d.get("why") is None:
        return None if level < 4 or d.get("before_why") else False
    if level < 4:
        return False  # level 3's decisions keep their shape (a review of step 1, N4)
    why, wrong = S.why_of(d["why"])
    return False if wrong else why


def _drawn(g, rid, headers, read_body):
    """His drawings on a day, the whole list as it stands: {"drawings": [...]}. Kept with the day, read back on a reload."""
    key = _need_key(headers)
    body = _body(read_body)
    kept, bad = S.drawings_of(body.get("drawings"))
    if bad:
        raise Problem(422, "invalid", "A value is not allowed", bad[0]["detail"], bad)
    gid = g["id"]
    data = {"round": rid, "drawings": kept}
    with LOG.hold(gid):
        g = game(gid)
        if g["status"] != "locked":
            raise Problem(
                409,
                "game-not-locked",
                "The game is not playing",
                "Only a playing game keeps drawings.",
            )
        same = LOG.same_request(gid, key, "round.drawn", data)
        if same is False:
            raise _key_reused()
        if not same:
            _write(gid, key, "round.drawn", data)
        g = game(gid)
    return 200, {}, _one(g, rid)


def _lesson_of(gid, rid, at):
    """Inside the game's hold: the round, the decision's kind and the decision, its talk open, or a Problem."""
    g = game(gid)
    if g["status"] != "locked":
        raise Problem(
            409,
            "game-not-locked",
            "The game is not playing",
            "Only a playing game takes a lesson talk.",
        )
    r = g["rounds"][rid]
    if at is None:  # the day's own talk, on a teach day
        if not r.get("teach"):
            raise Problem(
                409,
                "no-decision",
                "No decision then",
                "Name the position or the skip to talk about.",
            )
        return g, r, "day", None
    kind, dec = S.decision_at(r, at)
    if not dec:
        raise Problem(
            409,
            "no-decision",
            "No decision then",
            "There is no position or skip at this moment to talk about.",
        )
    if not S.talk_open(r, kind, dec):
        raise Problem(
            409,
            "after-the-result",
            "After the result",
            "The talk about a decision opens once your answers are in and its result is shown: a position at its exit, a skip at the day's end.",
        )
    return g, r, kind, dec


_STARTING = set()  # the talks Claude is opening now: a second start waits for the first


def _talk(g, rid, headers, read_body):
    """His words in the lesson talk of a decision, then Claude's reply (level 4 step 3): {"at", "words"}. Both are kept, never
    changed. Claude is asked outside the game's hold (a reply can take minutes). When Claude cannot answer, his words stay
    and the answer says why. A retry of the same request never asks Claude twice."""
    import claude_runner
    import simulator_talk as T
    from http_utils import HttpError

    key = _need_key(headers)
    body = _body(read_body)
    at, words = body.get("at"), body.get("words")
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
            "the decision's moment and your words, 1 to 8000 characters",
            [{"pointer": "/words", "detail": "your words, 1 to 8000 characters"}],
        )
    gid = g["id"]
    # a start is one per talk, whatever key asks for it: keyed by the talk itself
    reply_key = (
        f"{SERVER_KEY}lesson-start|{rid}|{at}" if start else f"{SERVER_KEY}lesson|{key}"
    )
    data = {"round": rid, "at": at, "by": "him", "words": (words or "").strip()}
    with LOG.hold(gid):
        g, r, kind, dec = _lesson_of(gid, rid, at)
        if start:  # once per talk, and only while nothing is said yet
            holder = r.get("talk") if at is None else (dec or {}).get("lesson")
            if LOG.event_of(gid, reply_key) or (holder or {}).get("said"):
                return 200, {"Idempotent-Replayed": "true"}, _one(g, rid)
            if reply_key in _STARTING:
                raise Problem(
                    409,
                    "talk-busy",
                    "Claude is already answering",
                    "Its answer shows here when it comes.",
                )
            same = True
        else:
            same = LOG.same_request(gid, key, "lesson.said", data)
        if same is False:
            raise _key_reused()
        if same and LOG.event_of(gid, reply_key):
            return (
                200,
                {"Idempotent-Replayed": "true"},
                _one(g, rid),
            )  # asked and answered: never asked again
        if not same:
            _write(gid, key, "lesson.said", data)
        g = game(gid)
        r = g["rounds"][rid]
        kind, dec = S.decision_at(r, at) if at is not None else ("day", None)
        ask = T.prompt(g, rid, r, kind, dec, start=start)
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
    with LOG.hold(gid):
        g = game(gid)
        if not LOG.event_of(gid, reply_key):
            _write(
                gid,
                reply_key,
                "lesson.said",
                {"round": rid, "at": at, "by": "claude", "words": reply[:8000]},
            )
        g = game(gid)
    return 201, {}, _one(g, rid)


def _talk_version(g, rid, headers, read_body):
    """A new version of a decision's lesson, with his reason: {"at", "reason"}. The old version stays, marked replaced."""
    key = _need_key(headers)
    body = _body(read_body)
    at, reason = body.get("at"), body.get("reason")
    if (
        not _is_int(at)
        or not isinstance(reason, str)
        or not 1 <= len(reason.strip()) <= 1000
    ):
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "the decision's moment and your reason, 1 to 1000 characters",
            [{"pointer": "/reason", "detail": "your reason, 1 to 1000 characters"}],
        )
    gid = g["id"]
    data = {"round": rid, "at": at, "reason": reason.strip()}
    with LOG.hold(gid):
        g, r, kind, dec = _lesson_of(gid, rid, at)
        same = LOG.same_request(gid, key, "lesson.versioned", data)
        if same:
            return 200, {"Idempotent-Replayed": "true"}, _one(g, rid)
        if same is False:
            raise _key_reused()
        _write(gid, key, "lesson.versioned", data)
        g = game(gid)
    return 201, {}, _one(g, rid)


def _give_answers(g, rid, headers, read_body):
    """His answers to the questions after a decision of a level 4 day: {"at": the decision's moment, "answers": one for each
    question}. Kept once, never changed."""
    key = _need_key(headers)
    body = _body(read_body)
    at, answers = body.get("at"), body.get("answers")
    if not _is_int(at):
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "the moment of the decision",
            [{"pointer": "/at", "detail": "the moment of the decision"}],
        )
    gid = g["id"]
    with LOG.hold(gid):
        g = game(gid)
        if (
            g["status"] != "locked"
        ):  # as every decision: the fold keeps answers of a playing game only (a review, B1)
            raise Problem(
                409,
                "game-not-locked",
                "The game is not playing",
                "Only a playing game takes answers.",
            )
        r = g["rounds"][rid]
        if r.get("level", 1) < 4:
            raise Problem(
                409,
                "not-level-4",
                "No questions on this day",
                "The questions come with the decisions of a level 4 day.",
            )
        kind, dec = S.decision_at(r, at)
        if not dec:
            raise Problem(
                409,
                "no-decision",
                "No decision then",
                "There is no position or skip at this moment to answer for.",
            )
        kept, bad = S.answers_of(answers, len(S.questions(gid, rid, at, kind)))
        if bad:
            raise Problem(
                422, "invalid", "A value is not allowed", bad[0]["detail"], bad
            )
        data = {"round": rid, "at": at, "answers": kept}
        same = LOG.same_request(gid, key, "round.answered", data)
        if same:
            return 200, {"Idempotent-Replayed": "true"}, _one(g, rid)
        if same is False:
            raise _key_reused()
        if dec.get("answers") is not None:
            raise Problem(
                409,
                "already-answered",
                "Already answered",
                "Your answers to these questions are kept as given.",
            )
        _write(gid, key, "round.answered", data)
        g = game(gid)
    return 201, {}, _one(g, rid)


def _need_why(r, why):
    """A decision on a day dealt on level 4 or later carries his why, a day of level 3 none (level 4 step 1). On a teach day
    it is his to give or not: the game detects what he used."""
    if r.get("teach"):
        return
    if r.get("level", 1) < 4 and why:
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "a day of level 3 takes no why",
            [{"pointer": "/why", "detail": "a day of level 3 takes no why"}],
        )
    if r.get("level", 1) >= 4 and not why:
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "your why: the tools you used, your words, how sure you are",
            [
                {
                    "pointer": "/why",
                    "detail": "your why: the tools you used, your words, how sure you are",
                }
            ],
        )


def _position(g, rid, headers, read_body):
    """A position at the price of the moment (level 3): {"side": long|short, "stop", "target", "at"}, the stop and the target
    on the chart's scale. The entry is the server's price, never the page's. Locked once placed, one at a time."""
    import simulator_blind as B

    key = _need_key(headers)
    body = _body(read_body)
    side, stop, target, at = (body.get(k) for k in ("side", "stop", "target", "at"))
    bad = S.position_problems(
        side, None, stop, target
    )  # without an entry: the side and the two values alone
    if not _is_int(at):
        bad.append({"pointer": "/at", "detail": "the moment it is placed at"})
    why = None
    if (
        body.get("why") is not None
    ):  # his why (level 4 step 1): needed on a level 4 day, checked as facts on any
        why, wrong = S.why_of(body["why"])
        bad += wrong
    if bad:
        raise Problem(422, "invalid", "A value is not allowed", bad[0]["detail"], bad)
    gid = g["id"]
    with LOG.hold(gid):
        g = _settle_ended(
            gid
        )  # a day left with its position unplayed is played first (a review, B2)
        used = LOG.key_used(gid, key)
        if used:
            if used[0] != "round.placed" or not LOG.event_of(gid, key):
                raise _key_reused()
            ev = LOG.event_of(gid, key)
            if (
                ev["data"].get("round"),
                ev["data"].get("at"),
                ev["data"].get("side"),
                ev["data"].get("given"),
                ev["data"].get("why"),
            ) != (rid, at, side, [stop, target], why):
                raise _key_reused()  # the same key with another stop or target is another request (a review, N1)
            return (
                200,
                {"Idempotent-Replayed": "true"},
                _one(g, rid),
            )
        r = _level3_day(g, rid, at, "positions")
        _need_why(r, why)
        if S.open_position(g):
            raise Problem(
                409,
                "position-open",
                "A position is open",
                "One position at a time: a new one after the open one has closed.",
            )
        if _day_stopped(g, rid):
            raise Problem(
                409,
                "day-loss",
                "The day's loss limit is reached",
                "This day lost the account's daily limit, so the account ended. No new position today.",
            )
        if any(x["at"] == at for x in r.get("skips") or []):
            raise Problem(
                409,
                "skipped-here",
                "Skipped here",
                "You skipped at this moment. Move the day on to take a position.",
            )  # one decision a moment (a review, N3)
        import position_result as PR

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
        k = base / 100 if g["config"]["blindness"]["prices_as_percent"] else 1.0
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
        if why:
            data["why"] = why
        bad = S.position_problems(side, entry, data["stop"], data["target"], tick)
        if bad:
            raise Problem(
                422, "invalid", "A value is not allowed", bad[0]["detail"], bad
            )
        _write(gid, key, "round.placed", data)
        g = game(gid)
    return 201, {}, _one(g, rid)


def _skip(g, rid, headers, read_body):
    """A skip at a stop of a level 3 day: {"words": what was missing, "at"}. It counts as a decision."""
    key = _need_key(headers)
    body = _body(read_body)
    words, at = body.get("words"), body.get("at")
    bad, why = [], None
    if (
        body.get("why") is not None
    ):  # his why (level 4 step 1): its words are the skip's words
        why, wrong = S.why_of(body["why"])
        bad += wrong
        if why:
            # the skip's words are his why's words, whole: never cut, never a second text beside (a review, N2 and N3)
            if (
                isinstance(words, str)
                and words.strip()
                and words.strip() != why["words"]
            ):
                bad.append(
                    {
                        "pointer": "/words",
                        "detail": "with a why, the skip's words are your why's words",
                    }
                )
            words = why["words"]
    if not isinstance(words, str) or not 1 <= len(words.strip()) <= (
        2000 if why else 1000
    ):
        bad.append(
            {"pointer": "/words", "detail": "what was missing, 1 to 1000 characters"}
        )
    if not _is_int(at):
        bad.append({"pointer": "/at", "detail": "the moment it is decided at"})
    if bad:
        raise Problem(422, "invalid", "A value is not allowed", bad[0]["detail"], bad)
    data = {"round": rid, "at": at, "words": words.strip()}
    if why:
        data["why"] = why
    gid = g["id"]
    with LOG.hold(gid):
        g = game(gid)
        same = LOG.same_request(gid, key, "round.skipped", data)
        if same:
            return (
                200,
                {"Idempotent-Replayed": "true"},
                _one(g, rid),
            )
        if same is False:
            raise _key_reused()
        r = _level3_day(g, rid, at, "skips")
        _need_why(r, why)
        if at not in S.stops(g, r):
            raise Problem(
                409,
                "not-a-checkpoint",
                "Not a checkpoint",
                "A skip is decided at 07:00 or at a checkpoint.",
            )
        if S.open_position(g):
            raise Problem(
                409,
                "position-open",
                "A position is open",
                "You are in a position: there is nothing to skip.",
            )
        if any(x["at"] == at for x in r.get("skips") or []):
            raise Problem(
                409,
                "already-skipped",
                "Already skipped",
                "This checkpoint has your skip. It stays as given.",
            )
        _write(gid, key, "round.skipped", data)
        g = game(gid)
    return 201, {}, _one(g, rid)


def _lean(g, rid, headers, read_body):
    """His read at 07:00 or at a checkpoint of a level 2 day: {"side": up|down|neither, "sure": 1 to the game's steps,
    "words", "at"}. The words are needed at 07:00 (the day's plan), and may be empty at a checkpoint."""
    key = _need_key(headers)
    body = _body(read_body)
    side, sure, words, at = (body.get(k) for k in ("side", "sure", "words", "at"))
    words = "" if words is None else words
    r = g["rounds"][rid]
    first = r.get("level", 1) >= 2 and at == S.stops(g, r)[0]
    bad = S.lean_problems(
        g["config"]["mastery"]["confidence_steps"], first, side, sure, words
    )  # the same check the fold makes (B1)
    if not _is_int(at):
        bad.append({"pointer": "/at", "detail": "the moment the read is given at"})
    if bad:
        raise Problem(422, "invalid", "A value is not allowed", bad[0]["detail"], bad)
    data = {"round": rid, "at": at, "side": side, "sure": sure, "words": words.strip()}
    gid = g["id"]
    with LOG.hold(gid):
        g = game(gid)
        same = LOG.same_request(gid, key, "round.leaned", data)
        if same:
            pred = next(
                (
                    x
                    for x in S.view(g, rid, g["rounds"][rid])["predictions"]
                    if x["at"] == at
                ),
                None,
            )
            return (
                200,
                {"Idempotent-Replayed": "true"},
                {"round": rid, "at": at, "side": side, "prediction": pred},
            )
        if same is False:
            raise _key_reused()
        if g["status"] != "locked":
            raise Problem(
                409,
                "game-not-locked",
                "The game is not playing",
                "Only a playing game takes reads.",
            )
        r = g["rounds"][rid]
        if r.get("level", 1) < 2:
            raise Problem(
                409,
                "level-1-day",
                "A day of level 1",
                "This day was dealt on level 1: its tools are marked, no read is given.",
            )
        if r["moment"] >= r["end"]:
            raise Problem(
                409,
                "day-over",
                "The day is over",
                "A day that has reached 23:59 takes no more reads.",
            )
        if at != r["moment"]:
            raise Problem(
                409,
                "moment-moved",
                "The day has moved on",
                "This read was made at another moment. Give it where the day is now.",
            )
        if at not in S.stops(g, r):
            raise Problem(
                409,
                "not-a-checkpoint",
                "Not a checkpoint",
                "A read is given at 07:00 and at each checkpoint.",
            )
        if any(x["at"] == at for x in r.get("leans") or []):
            raise Problem(
                409,
                "already-leaned",
                "Already read",
                "This checkpoint has your read. It stays as given.",
            )
        g = _predict(
            gid, rid, before_read=True
        )  # a stop reached without its prediction (a crash after the move, a tool that failed): written first, never after
        _write(gid, key, "round.leaned", data)
        g = game(gid)
    pred = next(
        (x for x in S.view(g, rid, g["rounds"][rid])["predictions"] if x["at"] == at),
        None,
    )
    return 201, {}, {"round": rid, "at": at, "side": side, "prediction": pred}


def _round_candles(g, rid, query):
    """The round's candles of one timeframe up to its moment, blinded: never a candle after the moment, the market never
    named, prices from 100 at the day's 07:00 open when the game says so."""
    import urllib.parse

    import simulator_blind as B

    q = urllib.parse.parse_qs(query or "")
    one = lambda k: (q.get(k) or [""])[0]  # noqa: E731
    tf = one("tf")
    if tf not in B.TF_MS or tf not in g["config"]["chart"]["timeframes"]:
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "This game's chart has "
            + ", ".join(g["config"]["chart"]["timeframes"])
            + ".",
            [{"pointer": "/tf", "detail": "a timeframe of the game"}],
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
    r = g["rounds"][rid]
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
            {"round": rid, "tf": tf, "moment": moment, "candles": [], "forming": None},
        )
    if (
        tf == "1w"
    ):  # the store keeps no week: weeks from its days, the forming one from the minutes before the moment
        days = B.fetch(r["coin"], "1d", B._week_start(frm), to)
        today = max((c[0] for c in days if c[0] <= moment < c[0] + B.DAY), default=None)
        ones = B.minutes(r["coin"], today, moment) if today is not None else []
        closed, forming = B.weekly(days, ones, moment)
        closed = [c for c in closed if c[0] >= B._week_start(frm)]
    else:
        rows = B.fetch(r["coin"], tf, frm, to)
        start = max((c[0] for c in rows if c[0] <= moment < c[0] + span), default=None)
        ones = B.minutes(r["coin"], start, moment) if start is not None else []
        closed, forming = B.clip(rows, ones, tf, moment)
    if g["config"]["blindness"]["prices_as_percent"]:
        day_start = S.day_bounds(r["date"])[0]
        base = B.day_base(B.minutes(r["coin"], day_start - B.DAY, day_start), day_start)
        if not base:  # never the raw prices: they would name the market
            raise Problem(
                409,
                "no-open-price",
                "This day has no price at 07:00",
                "Its history holds no candle in the day before 07:00, so its prices cannot be shown from the open. Deal another day.",
            )
        closed = B.scale(closed, base)
        forming = B.scale([forming], base)[0] if forming else None
    return (
        200,
        {},
        {
            "round": rid,
            "tf": tf,
            "moment": moment,
            "candles": closed,
            "forming": forming,
        },
    )


def _read(g, rid, headers, read_body):
    """A mark on a unit's reading at the round's moment: {"unit", "tf", "shown", "verdict": right|wrong, "note"}."""
    key = _need_key(headers)
    body = _body(read_body)
    unit, tf, shown, verdict, note = (
        body.get(k) for k in ("unit", "tf", "shown", "verdict", "note")
    )
    note = "" if note is None else note
    bad = []
    if unit not in S.UNITS:
        bad.append(
            {"pointer": "/unit", "detail": "a unit of level 1: " + ", ".join(S.UNITS)}
        )
    if tf not in g["config"]["chart"]["timeframes"]:
        bad.append({"pointer": "/tf", "detail": "a timeframe of the game"})
    if not isinstance(shown, str) or not 1 <= len(shown.strip()) <= 400:
        bad.append(
            {"pointer": "/shown", "detail": "the reading as shown, 1 to 400 characters"}
        )
    if verdict not in ("right", "wrong"):
        bad.append({"pointer": "/verdict", "detail": "right or wrong"})
    if (
        not isinstance(note, str)
        or len(note) > 280
        or (verdict == "wrong" and not note.strip())
    ):
        bad.append(
            {
                "pointer": "/note",
                "detail": "his line, 1 to 280 characters for a wrong mark",
            }
        )
    at = body.get("at")
    if not _is_int(at):
        bad.append({"pointer": "/at", "detail": "the moment the reading was made at"})
    if bad:
        raise Problem(422, "invalid", "A value is not allowed", bad[0]["detail"], bad)
    data = {
        "round": rid,
        "unit": unit,
        "tf": tf,
        "shown": shown.strip(),
        "verdict": verdict,
        "note": note.strip(),
    }
    gid = g["id"]
    with LOG.hold(gid):
        g = game(gid)
        same = LOG.same_request(gid, key, "round.read", data)
        if same:
            return (
                200,
                {"Idempotent-Replayed": "true"},
                {"round": rid, "unit": unit, "verdict": verdict},
            )
        if same is False:
            raise _key_reused()
        if g["status"] != "locked":
            raise Problem(
                409,
                "game-not-locked",
                "The game is not playing",
                "Only a playing game takes marks.",
            )
        r = g["rounds"][rid]
        if r["moment"] >= r["end"]:
            raise Problem(
                409,
                "day-over",
                "The day is over",
                "A day that has reached 23:59 takes no more marks.",
            )
        if (
            r.get("level", 1) >= 2
            and r["moment"] in S.stops(g, r)
            and not any(x["at"] == r["moment"] for x in r.get("leans") or [])
        ):  # the tools never lead his read (a fresh review, N1)
            raise Problem(
                409,
                "read-first",
                "Your read first",
                "The tools are marked after your read at this checkpoint.",
            )
        if (
            at != r["moment"]
        ):  # the day moved on between the reading and the mark: never kept at a moment it was not read at
            raise Problem(
                409,
                "moment-moved",
                "The day has moved on",
                "This reading was made at another moment. Read the tools again.",
            )
        if any(
            x["unit"] == unit and x["tf"] == tf and x["at"] == at
            for x in r.get("reads") or []
        ):
            raise Problem(
                409,
                "already-marked",
                "Already marked",
                "This tool is marked on this timeframe at this moment.",
            )
        _write(gid, key, "round.read", data)
    return 201, {}, {"round": rid, "unit": unit, "verdict": verdict}


def _view(g, rid, headers, read_body):
    """A stretch of the round's chart on his screen on 1H or lower: {"tf", "from", "to"} (ms). Its dates become seen."""
    key = _need_key(headers)
    body = _body(read_body)
    tf, frm, to = body.get("tf"), body.get("from"), body.get("to")
    r = g["rounds"][rid]
    if tf in g["config"]["chart"]["timeframes"] and tf not in S.VIEW_TFS:
        return (
            204,
            {},
            None,
        )  # a view on 4H or higher shows no day's detail: nothing is seen
    if (
        tf not in S.VIEW_TFS
        or not _is_int(frm)
        or not _is_int(to)
        or not frm <= to <= r["moment"]
        or to - frm > S.VIEW_MAX_MS
    ):
        raise Problem(
            422,
            "invalid",
            "A value is not allowed",
            "A view is a stretch of 1H or lower, at most 60 days, ending at or before the round's moment.",
            [{"pointer": "/from", "detail": "a stretch at or before the moment"}],
        )
    gid = g["id"]
    with LOG.hold(gid):
        if LOG.key_used(gid, key):
            return 204, {"Idempotent-Replayed": "true"}, None
        _write(
            gid, key, "round.viewed", {"round": rid, "tf": tf, "from": frm, "to": to}
        )
    return 204, {}, None


def _units(gid):
    """Each unit of level 1: its last marks, how many right, passed or not (the exam, from the events)."""
    g = game(gid)
    if not g:
        raise Problem(
            404, "game-not-found", "No such game", "There is no game with this id."
        )
    marks, passed = g.get("marks") or {}, g.get("passed") or {}
    out = []
    for u in S.UNITS:
        last = S.exam_window(marks.get(u) or [])  # the marks of its last five days
        days = len({m[1] for m in last})
        holds = S.unit_passes(marks.get(u) or [], g["config"]["mastery"]["facts_pct"])
        missed = {}
        for m in last:
            if m[0] != "right" and len(m) > 2:
                missed[m[2]] = missed.get(m[2], 0) + 1
        out.append(
            {
                "unit": u,
                "readings": len(last),
                "right": sum(1 for m in last if m[0] == "right"),
                "days": days,
                "days_needed": S.EXAM_DAYS,
                "bar": g["config"]["mastery"][
                    "facts_pct"
                ],  # the share of right marks it passes at
                "needed": S.EXAM_READS,
                "passed": bool(passed.get(u)),
                "holds": holds,
                "weak": bool(passed.get(u))
                and not holds,  # passed once, its last marks miss: it comes back on his path
                "weak_tf": max(missed, key=missed.get) if missed else None,
            }
        )
    return 200, {}, {"level": g["level"], "units": out}


CLOCK_START = "2001-01-01"  # the game's clock: his level 3 days laid end to end from this Berlin date


def _clock(g, extra=None, ended_only=False, level=3):
    """[(round id, round, shift)]: his level 3 blind days in the order he played them, each moved by `shift` ms onto the
    game's own calendar, one Berlin day after the other. The shift lines up the days' 07:00 starts, never their midnights:
    the clocks change before 07:00, so a played day (07:00 to 23:59) stays on its clock day whatever the length of either
    day (a review, B1: on a 23 hour clock day, 23:00 fell on the next date). A day starts the day after the last exit
    before it, so a position held past midnight keeps its nights and nothing overlaps. The days are dealt from many years:
    the book orders by time. A repeat is left out (he may remember how it went), except `extra`, a repeat played for the
    day loss of its own day on a copy that is never kept. `ended_only`: the days that have reached 23:59. `level`: the days
    dealt on that level only, so level 3's accounts stay as they were once level 4 opens (the review of the whole level 3,
    N3: they kept moving with level 4's trades)."""
    out, day = [], CLOCK_START
    for rid in sorted(g.get("rounds") or {}, key=lambda x: int(x[1:])):
        r = g["rounds"][rid]
        if r.get("level", 1) != level or not (r["kind"] == "blind" or rid == extra):
            continue
        if ended_only and r["moment"] < r["end"]:
            continue
        shift = S.day_bounds(day)[0] - S.day_bounds(r["date"])[0]
        out.append((rid, r, shift))
        last = day
        for p in r.get("positions") or []:
            c = p.get("closed")
            if c:
                last = max(last, S.readable_days.date_of(c["closed_at"] + shift))
        day = S.readable_days.next_date(last)
    return out


def _account_settings(g):
    a = g["config"]["account"]
    return {
        "riskPct": float(a["risk_pct"]),
        "targetPct": float(a["pass_pct"]),
        "floorPct": -float(a["floor_pct"]),
        "dayLossPct": float(a["day_loss_pct"]),
    }


def _book(g, extra=None, ended_only=False, level=3):
    """The game's accounts: his closed positions with an R (a stop or a target, never "open" or "no trade", never one
    played over a gap) played by trader_book.book, the firm's three limits and nothing else, on the game's clock. The book
    settles a trade only when asked past its exit, so it is asked at the last exit."""
    import trader_book

    items = []
    for rid, r, shift in _clock(g, extra, ended_only, level):
        for p in r.get("positions") or []:
            c = p.get("closed")
            if c and c["exit"] in ("stop", "target") and not c.get("gap"):
                items.append(
                    {
                        "id": f"{rid}|{p['at']}",
                        "entry": p["entry"],
                        "orderAt": p["at"] + shift,
                        "result": {"R": c["R"], "at": c["closed_at"] + shift},
                    }
                )
    cfg = _account_settings(g)
    now = max((x["result"]["at"] for x in items), default=None)
    got = trader_book.book(
        items, cfg, now=now, start=S.readable_days.midnight(CLOCK_START)
    )
    return cfg, got["accounts"]


def _one(g, rid):
    """One round as every answer about it gives it: its view, with whether its day lost the daily limit, so a reload, a
    move or a deal says why there is no form, and every answer about one round has the same fields (a repeat is never told
    apart by them). Level 1 and 2 days answer False at once."""
    return {**S.view(g, rid, g["rounds"][rid]), "day_stopped": _day_stopped(g, rid)}


def _day_stopped(g, rid):
    """True when this round's day has lost the account's daily limit, on the game's clock: an account ended that day by
    its day loss, or by its floor on a day that also lost the limit (a review, N2: the day's loss decides, not the label).
    A repeat is decided on a copy of the book with its own trades after the blind days, never kept or shown (a review, B2:
    a repeat was never stopped, so a fourth position told him the day came back)."""
    import trader_book

    r = (g.get("rounds") or {}).get(rid)
    if not r or r.get("level", 1) < 3:
        return False
    own = r.get("level", 1)  # judged on the accounts of the level its day was dealt on
    clock = {
        x[0]: x
        for x in _clock(g, extra=rid if r["kind"] == "repeat" else None, level=own)
    }
    if rid not in clock:
        return False
    _, _, shift = clock[rid]
    today = trader_book._day(r["moment"] + shift)
    cfg, accounts = _book(g, extra=rid if r["kind"] == "repeat" else None, level=own)
    for a in accounts:
        if a.get("end") is None or trader_book._day(a["end"]) != today:
            continue
        if a.get("endedBy") == "dayLoss":
            return True
        if a.get("endedBy") == "floor":
            lost = sum(
                t.get("pnlPct") or 0
                for t in a["trades"]
                if t.get("exitAt") and trader_book._day(t["exitAt"]) == today
            )
            began = (
                a["equityPct"] - lost
            )  # the balance the day started with, over the account's start
            if -lost * 100 / (100 + began) >= cfg["dayLossPct"] - 1e-9:
                return True
    return False


def _accounts_answer(gid):
    """The game's accounts (level 3 step 3): the days that have ended only, so a day still open shows nothing, blind or a
    repeat alike (a review, B2), and whether his open day is stopped by its day loss."""
    g = game(gid)
    if not g:
        raise Problem(
            404, "game-not-found", "No such game", "There is no game with this id."
        )
    cfg, accounts = _book(g, ended_only=True)
    open_day = next(
        (
            rid
            for rid, r in (g.get("rounds") or {}).items()
            if r.get("level", 1) == 3 and r["moment"] < r["end"]
        ),
        None,
    )
    return (
        200,
        {},
        {
            "settings": cfg,
            "accounts": accounts,
            "day_stopped": _day_stopped(g, open_day) if open_day else False,
        },
    )


_RANDOM = {}  # (game, day, stop, target R) -> the random entry's R: a day's minutes never change


def _random_entry(g, rid, r, stop_pct, target_r):
    """The random entry beside his results (the design's guard rail): on one of his days, a moment from 07:00 to two
    hours before its end and a side, both drawn from the game and the day (the same every time), the stop distance and the
    target R of his own trade that day, played by position_result.play_strict on the same minutes. None when it ends
    with no R."""
    import position_result as PR
    import simulator_blind as B

    start, end = S.day_bounds(r["date"])
    sealed = S.readable_days.midnight(
        S.sealed_from(S.TODAY(), g["config"]["days"]["sealed_months"])
    )
    # never past what he has seen of the days after: the furthest his own position that day ran (a review, N5)
    seen_to = max(
        [end]
        + [
            (p.get("closed") or {}).get("ran_to") or end
            for p in r.get("positions") or []
            if p.get("closed")
        ]
    )
    last = max(end, min(end + 8 * WEEK, sealed - B.M, seen_to))
    # the last minute it may read is in the key: an "open" or a "no trade" is fixed for it (a review, N9)
    key = (g["id"], rid, round(stop_pct, 10), round(target_r, 6), last)
    if key in _RANDOM:
        return _RANDOM[key]
    seed = int(
        hashlib.sha256(f"{g['id']}|{rid}|random".encode("utf-8")).hexdigest(), 16
    )
    at = start + (seed % max(1, (end - start) // B.M - 120)) * B.M
    side = 1 if (seed // 7919) % 2 == 0 else -1
    before = [m for m in B.minutes(r["coin"], at - B.DAY, at) if m[0] + B.M <= at]
    entry = B.day_base(before, at)
    if not entry:
        return None  # no price at its moment: nothing kept, the history may fill it later (a review, N2)
    stop = entry * (1 - side * stop_pct)
    target = entry * (1 + side * stop_pct * target_r)
    tick = PR.tick_of_rows(before) or entry * 1e-6
    # played as his own are: past 23:59 a week at a time, at most 8, never into the sealed months (a review, N1)
    rows, read_to, res, holes = [], at - B.M, None, []
    for upto in sorted(
        {min(end, last)} | {min(end + (w + 1) * WEEK, last) for w in range(8)}
    ):
        if upto <= read_to:
            continue
        got = B.minutes(r["coin"], read_to + B.M, upto)
        rows.extend(x for x in got if x[0] > read_to)
        holes += [list(h) for h in getattr(got, "holes", None) or []]
        read_to = upto
        res = PR.play_strict(rows, side, at, entry, stop, target, True, [], tick, None)
        if res["exit"] in ("stop", "target", "no trade"):
            break
    ended = res["at"] if res and res["exit"] in ("stop", "target") else read_to
    gap = any(
        a <= ended and b >= at for a, b in holes
    )  # played over a gap: left out, as his own (a review, N4)
    R = res["R"] if res and res["exit"] in ("stop", "target") and not gap else None
    if res is not None:
        _RANDOM[key] = (
            R  # played to its end within `last`: fixed (only a day with no entry price is read again)
        )
    return R


def _took(r, stops, i):
    """Whether he took a position from stop i to the next. Not taking is one decision, skip or no word: he is never made
    to skip (a review, B2)."""
    a, b = stops[i], stops[i + 1] if i + 1 < len(stops) else r["end"] + 1
    return any(a <= p["at"] < b for p in r.get("positions") or [])


def _in_position(r, t):
    """Whether a position placed before moment t was still open at it: then he could neither take nor skip there."""
    return any(
        p["at"] < t and (not p.get("closed") or p["closed"]["closed_at"] >= t)
        for p in r.get("positions") or []
    )


def _deciding(gid):
    """Level 3's measures (docs/simulator-level3-plan.md step 4): his results in R on his blind days played to their end,
    a random entry beside them, his take or skip on the days that came back, and what the exit still misses."""
    import statistics

    g = game(gid)
    if not g:
        raise Problem(
            404, "game-not-found", "No such game", "There is no game with this id."
        )
    rounds = g.get("rounds") or {}
    days, each = _level3_days(g)
    out = S.deciding_measures(
        each, len(days), g["config"]["mastery"]["setup_min_trades"]
    )
    out["level"] = g["level"]
    # the random entry: his own stop and target R on each day, his median ones on a day he took nothing
    shapes = {}
    for rid in days:
        for p in rounds[rid].get("positions") or []:
            risk = abs(p["entry"] - p["stop"])
            shapes.setdefault(
                rid, (risk / p["entry"], abs(p["target"] - p["entry"]) / risk)
            )
    if shapes:
        usual = (
            statistics.median(x[0] for x in shapes.values()),
            statistics.median(x[1] for x in shapes.values()),
        )
        rand = [
            _random_entry(g, rid, rounds[rid], *shapes.get(rid, usual)) for rid in days
        ]
    else:
        rand = []
    got = [x for x in rand if x is not None]
    out["random"] = {
        "days": len(rand),
        "trades": len(got),
        "each": rand,
        "total_r": round(sum(got), 3),
        "expectancy": round(sum(got) / len(got), 3) if got else None,
    }
    # consistency: on each day that came back and has ended, his decision at each stop against the first play's
    stops_n = same = 0
    for r in rounds.values():
        # level 3's days only: a repeat dealt on level 4 is level 4's (the review of step 0 of level 4, F3)
        if r["kind"] != "repeat" or r.get("level", 1) != 3 or r["moment"] < r["end"]:
            continue
        first = rounds.get(r["of"])
        stops = S.stops(g, r)
        for i, t in enumerate(stops):
            if first.get("level", 1) != 3:
                break  # first played on level 2, where he could place nothing: no decision to compare (a review, B3)
            if _in_position(first, t) or _in_position(r, t):
                continue  # one play could not act here: nothing to compare (a review, B2)
            stops_n += 1
            same += _took(first, stops, i) == _took(r, stops, i)
    out["consistency"] = {
        "stops": stops_n,
        "same": same,
        "pct": round(100 * same / stops_n, 1) if stops_n else None,
    }
    _, accounts = _book(g, ended_only=True)
    out["accounts"] = [
        {
            "n": a["n"],
            "result": a["result"],
            "endedBy": a["endedBy"],
            "trades": len(a["trades"]),
        }
        for a in accounts
    ]
    return 200, {}, out


def _reading(gid):
    """Level 2's one unit, reading: the measures and the parts of the exit that still miss (docs/simulator-level2-plan.md
    step 4)."""
    g = game(gid)
    if not g:
        raise Problem(
            404, "game-not-found", "No such game", "There is no game with this id."
        )
    out = S.reading_measures(g.get("agree") or [], g.get("selfp") or [])
    out["held"] = _held(g)
    # a game that can never deal a repeat can never measure his own agreement, so level 2 cannot end (a review, B2)
    out["repeats_possible"] = S.repeats_possible(g)
    return 200, {}, {"level": g["level"], **out}


_PRICES = {}  # (market, moment) -> the price then: a past price never changes, so it is read from the history once


def _price_at(coin, at):
    import simulator_blind as B

    if (coin, at) not in _PRICES:
        try:
            p = B.day_base(
                B.minutes(coin, at - 3600000, at), at
            )  # the close of the last minute that ended by the moment
        except Exception:  # a store that cannot be read: no price, never a failed page
            return None
        if p is None:
            return None  # not kept: the history may fill the gap later
        _PRICES[(coin, at)] = p
    return _PRICES[(coin, at)]


def _held(g):
    """His reads on blind level 2 days scored by "how sure": did the market go his side's way to the next stop (to 23:59 for
    the last). Only stops the day has already passed: a later price is never shown before the day reaches it."""
    by = {}
    for r in (g.get("rounds") or {}).values():
        if (
            r["kind"] != "blind"
            or r.get("level", 1) < 2
            or not r.get("leans")
            or r["moment"] < r["end"]
        ):
            continue  # a day still open is never scored: it would tell a repeat (no score) from a blind day (a review, B1)
        stops = S.stops(g, r)
        base = _price_at(r["coin"], stops[0])
        for x in r["leans"]:
            if x["at"] not in stops:
                continue
            i = stops.index(x["at"])
            nxt = stops[i + 1] if i + 1 < len(stops) else r["end"]
            if nxt > r["moment"]:
                continue  # the day has not reached it yet
            went = S.held_side(
                _price_at(r["coin"], x["at"]), _price_at(r["coin"], nxt), base
            )
            if went is None:
                continue
            e = by.setdefault(x["sure"], [0, 0])
            e[0] += 1
            e[1] += went == x["side"]
    return [{"sure": k, "reads": v[0], "held": v[1]} for k, v in sorted(by.items())]


def _seen_everywhere():
    """The dates seen in every game: the trader is one person, what he saw in one game he has seen."""
    out = set()
    for g in games():
        out |= set(g.get("seen") or {})
    return out


def _systems(method, rest):
    """The systems: the games that graduated, read only (a game graduates by playing, never by a request)."""
    if len(rest) > 1:
        raise Problem(404, "not-found", "Not found", "No such address in the API.")
    if method != "GET":
        raise Problem(
            405,
            "method-not-allowed",
            "Not allowed",
            "A system is read. It comes from a game that graduated.",
            headers={"Allow": "GET"},
        )
    if not rest:
        return (
            200,
            {},
            {"systems": [_light(g) for g in games() if g["status"] == "graduated"]},
        )
    g = game(rest[0]) if re.fullmatch(E.GAME_ID, rest[0]) else None
    if not g or g["status"] != "graduated":
        raise Problem(
            404, "system-not-found", "No such system", "No game with this id graduated."
        )
    return _answer(200, g)


def handle(method, path, headers, read_body, query=""):
    """One /api/v1/ request: (status, headers, payload). A refusal is a Problem raised inside, answered here."""
    try:
        if method == "HEAD":
            method = "GET"  # the same headers, the server sends no body
        parts = [p for p in path.split("/") if p][2:]  # after /api/v1
        if parts[:1] == ["systems"]:
            return _systems(method, parts[1:])
        if parts[:1] != ["games"]:
            raise Problem(404, "not-found", "Not found", "No such address in the API.")
        rest = parts[1:]
        if not rest:
            if method == "GET":
                return 200, {}, {"games": [_light(g) for g in games()]}
            if method == "POST":
                return _create(headers, read_body)
            raise Problem(
                405,
                "method-not-allowed",
                "Not allowed",
                "The list of games is read or added to.",
                headers={"Allow": "GET, POST"},
            )
        gid = rest[0]
        if len(rest) == 1:
            if method == "GET":
                g = game(gid)
                if not g:
                    raise Problem(
                        404,
                        "game-not-found",
                        "No such game",
                        "There is no game with this id.",
                    )
                return _answer(200, g)
            raise Problem(
                405,
                "method-not-allowed",
                "Not allowed",
                "A game is never deleted. Archive it instead.",
                headers={"Allow": "GET"},
            )
        if rest[1:2] == ["config"] and len(rest) == 3 and method == "PUT":
            return _change(gid, headers, read_body, "game.configured", part=rest[2])
        if rest[1:] == ["lock"] and method == "POST":
            return _change(gid, headers, read_body, "game.locked", match_required=True)
        if rest[1:] == ["units"] and method == "GET":
            return _units(gid)
        if rest[1:] == ["deciding"] and method == "GET":
            return _deciding(gid)
        if rest[1:] == ["accounts"] and method == "GET":
            return _accounts_answer(gid)
        if rest[1:] == ["reading"] and method == "GET":
            return _reading(gid)
        if rest[1:2] == ["rounds"]:
            return _rounds(method, gid, rest[2:], headers, read_body, query)
        if rest[1:] == ["archive"] and method == "POST":
            return _change(gid, headers, read_body, "game.archived")
        raise Problem(404, "not-found", "Not found", "No such address in the API.")
    except Problem as p:
        return p.status, p.headers, p
