"""The one split of the history (PLAN.md Chapter 2), read from docs/simulator/split.json: the part a moment belongs to.
tools/history-split.js writes the file and reads it the same way (tests/history-split.test.js holds the two equal).

    part_of(ms) -> "study" | "check" | "exam" | "forward" | None
    refuse_outside(part, frm, to)   raises ValueError when [frm, to) leaves the part (the routes call it)"""

import datetime
import json
import os

DAY = 86400000
# the trader's split, or another one a test server names (NEXUS_SPLIT_FILE: every week Study, for the made up history)
FILE = os.environ.get("NEXUS_SPLIT_FILE") or os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "..",
    "..",
    "docs",
    "simulator",
    "split.json",
)
PARTS = ("study", "check", "exam", "forward")
_SPLIT = None


def _ms(day):
    return int(
        datetime.datetime.fromisoformat(day)
        .replace(tzinfo=datetime.timezone.utc)
        .timestamp()
        * 1000
    )


def _ready():
    global _SPLIT
    if _SPLIT is None:
        with open(FILE, encoding="utf-8") as f:
            s = json.load(f)
        weeks = {_ms(w): "study" for w in s["weeks"]["study"]}
        weeks.update({_ms(w): "check" for w in s["weeks"]["check"]})
        _SPLIT = {
            "weeks": weeks,
            "from": _ms(s["from"]),
            "exam_from": _ms(s["exam"]["from"]),
            "exam_to": _ms(s["exam"]["to"]),
            "forward_from": _ms(s["forwardFrom"]),
        }
    return _SPLIT


def reset():
    """Read the file again on the next call (a test that names another split)."""
    global _SPLIT, FILE
    _SPLIT = None
    FILE = os.environ.get("NEXUS_SPLIT_FILE") or os.path.join(
        os.path.dirname(os.path.abspath(__file__)),
        "..",
        "..",
        "docs",
        "simulator",
        "split.json",
    )


def file_hash():
    """The split file's content hash: a run made on another split (or before there was one) is another run."""
    import hashlib

    with open(FILE, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()[:16]


def exam_dates():
    """The Exam's first date and the date after its last, as the split's file writes them ("YYYY-MM-DD")."""
    with open(FILE, encoding="utf-8") as f:
        s = json.load(f)
    return s["exam"]["from"], s["exam"]["to"]


def in_part(part, frm, to):
    """Every day of [frm, to) in the part: the same as refuse_outside, as a yes or no."""
    try:
        refuse_outside(part, frm, to)
        return True
    except ValueError:
        return False


def part_of(ms):
    s = _ready()
    if ms < s["from"]:
        return None
    if ms >= s["forward_from"]:
        return "forward"
    if ms >= s["exam_from"]:
        return "exam" if ms < s["exam_to"] else None
    day = ms - ms % DAY
    monday = (
        day
        - datetime.datetime.fromtimestamp(day / 1000, datetime.timezone.utc).weekday()
        * DAY
    )
    return s["weeks"].get(monday)


def refuse_outside(part, frm, to):
    """Every day of [frm, to) in `part`, or a ValueError that says the first day outside it. A route that serves a part
    calls this before it reads anything (PLAN.md Chapter 2: the server enforces the split)."""
    if part not in PARTS:
        raise ValueError(f"{part!r} is not a part of the history")
    if not (isinstance(frm, int) and isinstance(to, int)) or frm >= to:
        raise ValueError(
            "a span is two moments in milliseconds, the first before the second"
        )
    t = frm
    while t < to:
        got = part_of(t)
        if got != part:
            day = (
                datetime.datetime.fromtimestamp(t / 1000, datetime.timezone.utc)
                .date()
                .isoformat()
            )
            raise ValueError(
                f"{day} is not in {part}"
                + (f" (it is {got})" if got else " (it is in no part)")
            )
        t = t - t % DAY + DAY
    last = to - 1
    if part_of(last) != part:
        raise ValueError(f"the span's end is not in {part}")
