"""Claude's flags (system-notes.json): what Claude said the system read wrong on a trade, each one open, fixed, not a bug
or withdrawn, grouped by what it is about. Pure file storage, no HTTP: server.py maps the routes onto these functions."""

import hashlib
import json
import os

import reviews_files
from reviews_files import StoreError, _lock, _text


def system_notes(reviews_dir, status=("open", "still there")):
    """The system notes as kept: the open ones by default (with those a fix did not close), newest last."""
    items = reviews_files._read_json(os.path.join(reviews_dir, "system-notes.json"), [])
    items = items if isinstance(items, list) else []
    want = (status,) if isinstance(status, str) else status
    return [n for n in items if not status or n.get("status") in want]


def withdraw_system_notes(reviews_dir, trade_id, msg_ids, texts=(), reopen=False):
    """The flags of Claude's messages the trader deleted: withdrawn, so they are no longer fed back as known. Matched by
    the message's id, or by the trade and the text for notes kept before ids were."""
    path = os.path.join(reviews_dir, "system-notes.json")
    msg_ids, texts = set(msg_ids or ()), set(texts or ())
    if not msg_ids and not texts:
        return 0
    with _lock:
        items = reviews_files._read_json(path, [])
        items = items if isinstance(items, list) else []
        n = 0
        for x in items:
            if (
                x.get("status") != ("withdrawn" if reopen else "open")
                or x.get("trade") != trade_id
            ):
                continue
            if (x.get("msg") and x["msg"] in msg_ids) or (
                not x.get("msg") and x.get("text") in texts
            ):
                if reopen:  # the message came back (an undo): its flags are open again
                    x["status"] = "open"
                    x.pop("withdrawnAt", None)
                else:
                    x["status"], x["withdrawnAt"] = "withdrawn", reviews_files._now()
                n += 1
        if n:
            tmp = path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(items[-500:], f, indent=1)
            reviews_files.replace_file(tmp, path)
        return n


# what a flag is about: the check of the system it names first ("The stop check ... the sweep" is about the stop)
FLAG_GROUPS = (
    ("trigger", ("trigger",)),
    ("sweep", ("sweep check", "the sweep", "took the asia", "swept")),
    ("entry zone", ("entry zone", "zone check", "the 0.5", "order block")),
    ("stop", ("stop check", "the stop")),
    ("target", ("target",)),
    (
        "structure",
        ("structure", "swing", "internal", "change of character", "break of"),
    ),
    ("fvg", ("fvg",)),
    ("levels", ("level", "liquidity", "session", "previous day", "pdh", "pdl")),
    ("snapshot", ("chart at the entry", "snapshot")),
)
FLAG_STATES = ("open", "fixed", "confirmed", "still there", "not a bug", "withdrawn")


def flag_group(text):
    low = (text or "").lower()
    found = [
        (low.find(w), k, name)
        for k, (name, words) in enumerate(FLAG_GROUPS)
        for w in words
        if w in low
    ]
    return min(found)[2] if found else "other"


def _note_id(x):
    """A flag's id: its time, trade and minute, the same every time it is read (the file keeps no ids of its own)."""
    key = f"{x.get('trade')}|{x.get('t')}|{x.get('text')}".encode("utf-8")
    return f"f{x.get('at')}-{hashlib.sha1(key).hexdigest()[:8]}"


def flags(reviews_dir):
    """Every flag with its id and group, newest last."""
    items = reviews_files._read_json(os.path.join(reviews_dir, "system-notes.json"), [])
    items = items if isinstance(items, list) else []
    return [dict(x, id=_note_id(x), group=flag_group(x.get("text"))) for x in items]


def set_flags(reviews_dir, ids, status, **fields):
    """A step of a flag's life: fixed with its fix, confirmed or still there with Claude's reason, not a bug with the
    trader's. Returns the flags changed."""
    if status not in FLAG_STATES:
        raise StoreError("a flag is open, fixed, confirmed, still there, or not a bug")
    ids = set(ids or [])
    if not ids:
        raise StoreError("say which flags")
    path = os.path.join(reviews_dir, "system-notes.json")
    with _lock:
        items = reviews_files._read_json(path, [])
        items = items if isinstance(items, list) else []
        changed = []
        for x in items:
            if _note_id(x) in ids:
                x["status"] = status
                x[f"{status.replace(' ', '')}At"] = reviews_files._now()
                for k, v in fields.items():
                    if v is not None:
                        x[k] = _text(v, 400) if isinstance(v, str) else v
                changed.append(x)
        if not changed:
            raise StoreError("no such flag")
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(items[-500:], f, indent=1)
        reviews_files.replace_file(tmp, path)
        return [
            dict(x, id=_note_id(x), group=flag_group(x.get("text"))) for x in changed
        ]


def add_system_notes(reviews_dir, trade_id, notes, msg_id=None):
    """What the system's own reading missed or read wrong, as Claude found it on a trade: the list the detection fixes are
    worked from, each kept open until a fix with a test closes it."""
    if not notes:
        return []
    path = os.path.join(reviews_dir, "system-notes.json")
    with _lock:
        items = reviews_files._read_json(path, [])
        items = items if isinstance(items, list) else []
        for x in notes:
            items.append(
                {
                    "at": reviews_files._now(),
                    "trade": trade_id,
                    "t": x.get("t"),
                    "clock": x.get("clock"),
                    "text": x.get("text"),
                    "status": "open",
                    **({"msg": msg_id} if msg_id else {}),
                }
            )
        os.makedirs(reviews_dir, exist_ok=True)
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(items[-500:], f, indent=1)
        reviews_files.replace_file(tmp, path)
        return items
