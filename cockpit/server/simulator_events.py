"""The Simulator's event log (docs/simulator.md, How it is built: every action is an event, written once and never edited).

One append only file a game: <root>/<game id>/events.jsonl, one JSON event a line, in the trader's data folder (never in
git). An event holds its number in the game (n, from 1), its id, its type, its schema version (v), the moment in UTC ms (at)
and in Berlin time (berlin), the idempotency key of the request that wrote it (key) and its data. What a screen shows is read
from the events in order. A correction is a new event.

Only the server writes the log (as only the history keeper writes the history). Its locks and its memory of each file are
kept per file for the whole process, so any number of EventLog objects on one folder write in turn (2026-11-20, a fresh
review: two objects with locks of their own lost and doubled events). Another process may read it at any time.

Rules (tests/test_simulator_events.py):
  * written once: an event is never changed or removed, a write only adds a line at the end, flushed to the disk before it
    counts
  * one request, one event: a write repeated with its key answers the first event and writes nothing (a double click, a
    retry). The same key for another request is refused (KeyConflict).
  * a crash loses nothing whole: a last line cut short is left as it is and reported, every whole line still reads, and the
    next event starts on a line of its own
  * versions: an event of an older version is read through UPGRADES as the current one (its line stays as written). One
    newer than this code knows is reported, never guessed.
"""

import contextlib
import json
import os
import re
import secrets
import threading
import time

import reviews_clock

GAME_ID = r"^g_[a-z0-9]{6,24}$"
TYPE = r"^[a-z]+(\.[a-z_]+)+$"
# the event types the log writes, each at its current schema version
VERSIONS = {
    "game.created": 1,
    "game.configured": 1,
    "game.locked": 1,
    "game.archived": 1,
    "game.graduated": 1,  # a locked game that passed its graduation: a system (docs/simulator-plan.md step 6)
    "round.dealt": 1,  # a day dealt to a locked game (docs/simulator-level1-plan.md step 1)
    "round.moved": 1,  # a round's moment moved forward (step 2)
    "round.read": 1,  # a mark on a tool's reading at a checkpoint (level 1, step 4)
    "round.predicted": 1,  # the mirror's read at a stop, written before his (level 2, step 2)
    "round.closed": 1,  # a position's result, written once the day has passed its exit (level 3, step 2)
    "round.placed": 2,  # a position at the price of the moment: side, entry, stop, target (level 3, step 1)
    "round.skipped": 2,  # a skip at a stop, in his words (level 3, step 1)
    "lesson.said": 1,  # his words or Claude's reply in the lesson talk of a decision (level 4, step 3)
    "lesson.versioned": 1,  # a new version of a lesson, with his reason, the old one kept (level 4, step 3)
    "round.drawn": 1,  # his drawings on a day, the whole list as it stands (the teach plan, phase 1)
    "round.answered": 1,  # his answers to the questions after a decision, before its result (level 4, step 2)
    "round.leaned": 1,  # his read at 07:00 or a checkpoint: the side, how sure, his words (level 2, step 1)
    "round.viewed": 1,  # a stretch of the chart on his screen on 1H or lower: its dates are seen (level 1, step 5)
}
# (type, version) -> a function that turns that version's data into the next version's
UPGRADES = {
    # version 2 adds his why (level 4 step 1). A version 1 decision was written before it existed: marked so, the fold keeps
    # it without one, even on a level 4 day (level 4 could open before the why: a review of step 1, B1)
    ("round.placed", 1): lambda d: {**d, "before_why": True},
    ("round.skipped", 1): lambda d: {**d, "before_why": True},
}


class KeyConflict(ValueError):
    """An idempotency key already used by another request."""


# per file, for the whole process: one lock and what is known of the file (its size and time, its last number, its keys)
_GUARD = threading.Lock()
_LOCKS = {}
_STATE = {}


def _lock_of(path):
    """The file's lock, re-entrant: a caller holding it (EventLog.hold) can read, check and append in one turn."""
    with _GUARD:
        return _LOCKS.setdefault(path, threading.RLock())


def new_game_id():
    """A short random id: g_ and 10 letters or digits."""
    abc = "abcdefghijklmnopqrstuvwxyz0123456789"
    return "g_" + "".join(secrets.choice(abc) for _ in range(10))


def _berlin_iso(ms):
    off = reviews_clock.berlin_offset_hours(ms)
    t = time.gmtime(ms / 1000 + off * 3600)
    return time.strftime("%Y-%m-%dT%H:%M:%S", t) + f"+{off:02d}:00"


def _int(v):
    return isinstance(v, int) and not isinstance(v, bool)


def _body(data):
    """The data as the file holds it: through a JSON round trip first, so number keys become text before they are sorted
    (2026-11-20, a fresh review: {2: .., 10: ..} sorted one way written, another way read back, and a retry was refused)."""
    return json.dumps(
        json.loads(json.dumps(data, allow_nan=False)),
        ensure_ascii=False,
        allow_nan=False,
        sort_keys=True,
    )


class EventLog:
    def __init__(self, root, clock=None):
        self.root = os.path.abspath(root)
        self.clock = clock or (lambda: int(time.time() * 1000))

    # ---- the paths, checked: a game id never reaches outside its folder
    def _dir(self, game):
        if not isinstance(game, str) or not re.fullmatch(GAME_ID, game):
            raise ValueError(f"not a game id: {game!r}")
        return os.path.join(self.root, game)

    def _file(self, game):
        return os.path.normcase(os.path.join(self._dir(game), "events.jsonl"))

    def games(self):
        if not os.path.isdir(self.root):
            return []
        return sorted(
            g
            for g in os.listdir(self.root)
            if re.fullmatch(GAME_ID, g)
            and os.path.isfile(os.path.join(self.root, g, "events.jsonl"))
        )

    # ---- reading
    def _parse(self, path):
        """(events, problems, last, keys): the whole events in order, upgraded, a line for each that is not, and from every
        line that parses as an event, read or skipped, the highest number and each key with its request (type, data)."""
        events, problems, last, keys = [], [], 0, {}
        if not os.path.isfile(path):
            return events, problems, last, keys
        with open(path, "rb") as f:
            raw = f.read()
        for i, line in enumerate(raw.split(b"\n"), 1):
            if not line.strip():
                continue
            try:
                e = json.loads(line.decode("utf-8"))
                if (
                    not isinstance(e, dict)
                    or not _int(e.get("n"))
                    or not isinstance(e.get("type"), str)
                    or not isinstance(e.get("data"), dict)
                ):
                    raise ValueError("not an event")
                if e.get("key") is not None and not isinstance(e["key"], str):
                    raise ValueError("a key that is not text")
            except (ValueError, UnicodeDecodeError):
                problems.append(f"line {i}: cut short or broken, left as it is")
                continue
            # it counts for the numbers and the keys whatever follows (2026-11-20, a fresh review: a skipped line was numbered again)
            last = max(last, e["n"])
            key = e.get("key")
            if key:
                keys.setdefault(
                    key, (e["type"], e["data"], e)
                )  # encoded only when a retry is compared (_key_of)
            t, v = e["type"], e.get("v", 1)
            if t not in VERSIONS:
                problems.append(f"line {i}: an event type this code does not know: {t}")
                continue
            if not _int(v) or v > VERSIONS[t]:
                problems.append(
                    f"line {i}: version {v} of {t} is newer than this code knows"
                )
                continue
            try:
                while v < VERSIONS[t]:
                    up = UPGRADES.get((t, v))
                    if not up:
                        raise LookupError(f"no upgrade of {t} from version {v}")
                    e = {**e, "data": up(e["data"]), "v": v + 1}
                    v += 1
            except Exception as err:  # noqa: BLE001 - one line's upgrade never locks the trader out of the game
                problems.append(
                    f"line {i}: its upgrade failed, left as it is: {str(err)[:100]}"
                )
                continue
            if key:
                keys[key] = (
                    e["type"],
                    e["data"],
                    e,
                )  # a retry is compared with the event as it reads now
            events.append(e)
        return events, problems, last, keys

    def read(self, game):
        """{"events": every whole event in order, upgraded to its current version, "problems": a line for each that is not}"""
        path = self._file(game)
        with _lock_of(path):  # never half a line being written by this process
            st = os.stat(path) if os.path.isfile(path) else None
            events, problems, last, keys = self._parse(path)
            # what the read learned is kept for the next write: it never parses the file again (20,000 events took a
            # second to read twice under load, 2026-11-20)
            _STATE[path] = {
                "stat": (st.st_size, st.st_mtime_ns) if st else None,
                "n": last,
                "keys": keys,
            }
        return {"events": events, "problems": problems}

    @contextlib.contextmanager
    def hold(self, game):
        """Hold the game's lock across a read, a check and an append, so nothing slips in between (the games API)."""
        with _lock_of(self._file(game)):
            yield

    def key_used(self, game, key):
        """The request a key wrote, as (type, data as JSON text), or None."""
        path = self._file(game)
        with _lock_of(path):
            got = self._fresh(path)["keys"].get(key)
        return (got[0], _body(got[1])) if got else None

    def event_of(self, game, key):
        """The event a key wrote, a copy, or None."""
        path = self._file(game)
        with _lock_of(path):
            got = self._fresh(path)["keys"].get(key)
        return json.loads(json.dumps(got[2])) if got else None

    def same_request(self, game, key, type_, data):
        """True when the key wrote this very request (a retry), False when it wrote another, None when it is unused."""
        got = self.key_used(game, key)
        return None if got is None else (got[0] == type_ and got[1] == _body(data))

    # ---- writing
    def _fresh(self, path):
        """What is known of the file, read again only when its size or time changed (another process, a hand edit)."""
        st = os.stat(path) if os.path.isfile(path) else None
        stat = (st.st_size, st.st_mtime_ns) if st else None
        s = _STATE.get(path)
        if s and s["stat"] == stat:
            return s
        _, _, last, keys = self._parse(path)
        s = {"stat": stat, "n": last, "keys": keys}
        _STATE[path] = s
        return s

    def append(self, game, type_, data, key=None):
        """Write one event and return a copy of it. With a key already used by the same request: the first event (replayed),
        nothing written. With a key already used by another request: KeyConflict."""
        path = self._file(game)
        if (
            not isinstance(type_, str)
            or len(type_) > 48
            or not re.fullmatch(TYPE, type_)
            or type_ not in VERSIONS
        ):
            raise ValueError(f"not an event type the log writes: {type_!r}")
        if not isinstance(data, dict):
            raise ValueError("an event's data is an object")
        if key is not None and (not isinstance(key, str) or not 1 <= len(key) <= 200):
            raise ValueError("an idempotency key is a text of 1 to 200 characters")
        try:
            body = _body(data)
            body.encode("utf-8")  # a lone surrogate passes json.dumps and fails here
        except (TypeError, ValueError, UnicodeEncodeError) as err:
            raise ValueError(f"an event's data must be plain JSON: {err}") from err
        with _lock_of(path):
            os.makedirs(self._dir(game), exist_ok=True)
            s = self._fresh(path)
            if key is not None and key in s["keys"]:
                t, d, ev = s["keys"][key]
                if t == type_ and _body(d) == body:
                    return {
                        **json.loads(json.dumps(ev)),
                        "replayed": True,
                    }  # a new copy each time: no caller changes what is kept
                raise KeyConflict(f"the key {key!r} was used by another request")
            at = int(self.clock())
            n = s["n"] + 1
            event = {
                "n": n,
                "id": f"e{n}_{secrets.token_hex(4)}",
                "type": type_,
                "v": VERSIONS[type_],
                "at": at,
                "berlin": _berlin_iso(at),
                "key": key,
                "data": json.loads(body),
            }
            text = json.dumps(event, ensure_ascii=False, allow_nan=False)
            line = (text + "\n").encode("utf-8")
            with open(path, "ab") as f:
                if f.tell() > 0:
                    with open(path, "rb") as r:
                        r.seek(-1, os.SEEK_END)
                        if r.read(1) != b"\n":
                            line = (
                                b"\n" + line
                            )  # a line cut by a crash stays as it is, the new event starts its own
                f.write(line)
                f.flush()
                os.fsync(f.fileno())
            st = os.stat(path)
            if s["stat"] and st.st_size != s["stat"][0] + len(line):
                _STATE.pop(
                    path, None
                )  # something else wrote in between: what is known is read again next time
                return json.loads(text)
            s["stat"] = (st.st_size, st.st_mtime_ns)
            s["n"] = n
            if key is not None:
                s["keys"][key] = (type_, json.loads(body), json.loads(text))
            return json.loads(text)
