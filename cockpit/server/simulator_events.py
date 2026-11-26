"""The Simulator's event log (docs/simulator.md, How it is built: every action is an event, written once and never edited).

One append only file a course: <root>/<course id>/events.jsonl, one JSON event a line, in the trader's data folder (never in
git). An event holds its number in the course (n, from 1), its id, its type, its schema version (v), the moment in UTC ms (at)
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


import clock as day_clock  # named apart: a parameter called clock would hide the module
import reviews_clock

COURSE_ID = r"^c_[a-z0-9]{6,24}$"
TYPE = r"^[a-z]+(\.[a-z_]+)+$"
# the event types the log writes, each at its current schema version (docs/simulator.md)
VERSIONS = {
    "course.created": 1,  # a course made with its whole configuration, ready to play
    "course.configured": 1,  # its windows, style or markets changed before its first window was served
    "course.markets_added": 1,  # markets added after the freeze, their windows marked added later
    "course.paused": 1,  # he paused it: no new day is dealt
    "course.resumed": 1,  # he resumed it
    "course.archived": 1,
    "course.unarchived": 1,  # taken out of the archive: back to what it was
    "course.deleted": 1,  # out of the list, its events kept: Settings restores it
    "course.restored": 1,  # a deleted simulation back in the list
    "course.renamed": 1,  # his new name for it
    "course.graduated": 1,  # a simulation he made a system
    "round.dealt": 1,  # a day dealt to a course
    "round.moved": 1,  # a round's moment moved forward
    "round.placed": 1,  # a position: side, entry, stop, target, at the price of the moment or as a plan that waits
    "round.replanned": 1,  # a plan changed before it filled: its new entry, stop and target, from the day's moment
    "round.filled": 1,  # where a position filled (the open of its first minute), written once that minute has closed
    "round.state": 1,  # the engine's entry state at a take's minute, frozen once beside it
    "round.closed": 1,  # a position's result, written once the day has passed its exit
    "round.cancelled": 1,  # a plan he withdrew before it filled, with what broke it
    "round.submitted": 1,  # a trade finished: it has its outcome and he submitted it
    "round.why": 1,  # his why at the cursor, as claims checked against the engine there (PLAN.md Chapter 5)
    "round.claim_outcome": 1,  # a disagreement settled: misread, the engine wrong, or a different meaning
    "round.noted": 1,  # a trade he noticed afterwards: seen in hindsight, not counted
    "round.looked": 1,  # a timeframe he opened, in the order he opened them: never a reason
    "round.ended": 1,  # the day ended by him. With no plan made it is a pass, with its reason
    "round.edited": 1,  # a saved day changed by him: the earlier one is kept
    "round.known": 1,  # a day he recognised: set aside, another is dealt
    # how you trade, setups and families (simulator_how.py)
    "trade.read": 1,
    "trade.kept": 1,
    "trade.pointed": 1,
    "how.read": 1,
    "line.proposed": 1,
    "line.rested": 1,  # a line's evidence grown by a later reading, its words unchanged
    "line.kept": 1,
    "line.dropped": 1,
    "line.corrected": 1,
    "setup.proposed": 1,
    "setup.named": 1,
    "setup.declined": 1,
    "setup.renamed": 1,
    "setup.merged": 1,
    "setup.settled": 1,
    "setup.moved": 1,
    "family.proposed": 1,
    "family.named": 1,
    "family.declined": 1,
    # conditions, bars, counts and locks (simulator_conditions.py)
    "condition.proposed": 1,
    "condition.kept": 1,
    "condition.corrected": 1,
    "family.condition.proposed": 1,
    "family.condition.kept": 1,
    "setup.filled": 1,
    "bar.set": 1,
    "count.asked": 1,
    "count.run": 1,
    "setup.locked": 1,
    # the check against his days (simulator_check.py)
    "round.sealed": 1,
    "check.asked": 1,
    "check.rerun": 1,
    "check.right": 1,
    "check.bar": 1,
    # the scout on history (simulator_scout.py)
    "scout.bar": 1,
    "scout.asked": 1,
    "exam.asked": 1,  # his request for a version's exam (simulator_exam.py)
    "mine.marked": 1,  # a backtest trade of the sample marked mine or not mine, for good (simulator_mine.py)
    "setup.state": 1,  # his word on a setup: learning, on watch or earned (simulator_guard.py)
    "idea.said": 1,  # his window and his words for a new idea (simulator_ideas.py)
    "idea.carded": 1,  # the idea card Claude wrote back, a version each
    "idea.answered": 1,  # his answers to the card's questions
    "search.shown": 1,  # the days a shape search showed him: seen
    "idea.imported": 1,  # an idea carried from the Search page, with every example he judged there
    "idea.reworded": 1,  # his words changed after a disagreement: a new card
    "idea.missed": 1,  # a case he says it missed, and why it did
    "idea.count_asked": 1,
    "idea.count_failed": 1,  # the count stopped: why  # he asked for its windows counted
    "idea.counted": 1,  # its windows counted by part, and the weeks an account takes on them
    "idea.judged": 1,  # his yes or no and why on each example, and whether they agree 8 of 8
    "idea.examples": 1,  # its examples from Study, each day marked seen
    "idea.conditioned": 1,  # the card's parts read into one condition, each said back or its gap
    "idea.differed": 1,  # where two readings of his words disagree: days one opens and the other does not
    "idea.read_back": 1,  # he read a condition from his words back and says it is what he means
    "variants.asked": 1,  # each number of a locked setup moved a step, backtested (simulator_variants.py)
    "round.drawn": 1,  # his drawings on a day, the whole list as it stands
    "lesson.said": 1,  # his words or Claude's reply in the talk of a position or of the day
}
# (type, version) -> a function that turns that version's data into the next version's
UPGRADES = {}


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


def new_course_id():
    """A short random id: c_ and 10 letters or digits."""
    abc = "abcdefghijklmnopqrstuvwxyz0123456789"
    return "c_" + "".join(secrets.choice(abc) for _ in range(10))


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
        self.clock = (
            clock or day_clock.now_ms
        )  # the server's one clock (clock.py), unless a test gives its own

    # ---- the paths, checked: a course id never reaches outside its folder
    def _dir(self, course):
        if not isinstance(course, str) or not re.fullmatch(COURSE_ID, course):
            raise ValueError(f"not a course id: {course!r}")
        return os.path.join(self.root, course)

    def _file(self, course):
        return os.path.normcase(os.path.join(self._dir(course), "events.jsonl"))

    def courses(self):
        if not os.path.isdir(self.root):
            return []
        return sorted(
            c
            for c in os.listdir(self.root)
            if re.fullmatch(COURSE_ID, c)
            and os.path.isfile(os.path.join(self.root, c, "events.jsonl"))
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
            except Exception as err:  # noqa: BLE001 - one line's upgrade never locks the trader out of the course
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

    def read(self, course):
        """{"events": every whole event in order, upgraded to its current version, "problems": a line for each that is not}"""
        path = self._file(course)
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
        # the event types this code does not know, each once: what an earlier build wrote (simulator_courses.course)
        mark = ": an event type this code does not know: "
        unknown = sorted(
            {
                p.split(mark, 1)[1]
                for p in problems
                if re.fullmatch(r"line \d+" + re.escape(mark) + r".*", p, re.S)
            }
        )
        return {"events": events, "problems": problems, "unknown": unknown}

    @contextlib.contextmanager
    def hold(self, course):
        """Hold the course's lock across a read, a check and an append, so nothing slips in between (the courses API)."""
        with _lock_of(self._file(course)):
            yield

    def key_used(self, course, key):
        """The request a key wrote, as (type, data as JSON text), or None."""
        path = self._file(course)
        with _lock_of(path):
            got = self._fresh(path)["keys"].get(key)
        return (got[0], _body(got[1])) if got else None

    def event_of(self, course, key):
        """The event a key wrote, a copy, or None."""
        path = self._file(course)
        with _lock_of(path):
            got = self._fresh(path)["keys"].get(key)
        return json.loads(json.dumps(got[2])) if got else None

    def same_request(self, course, key, type_, data):
        """True when the key wrote this very request (a retry), False when it wrote another, None when it is unused."""
        got = self.key_used(course, key)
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

    def append(self, course, type_, data, key=None):
        """Write one event and return a copy of it. With a key already used by the same request: the first event (replayed),
        nothing written. With a key already used by another request: KeyConflict."""
        path = self._file(course)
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
            os.makedirs(self._dir(course), exist_ok=True)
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
