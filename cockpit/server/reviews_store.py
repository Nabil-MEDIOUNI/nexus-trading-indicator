"""Reviews' trades (): every trade the trader reviews, the rules' setups and the trader's own, as one kind
of record in trades.json, every change also appended to trades-log.jsonl so nothing is ever lost. Deleting moves a trade to the
bin (deletedAt), from where it can be restored. Pure file storage, no HTTP: server.py maps the routes onto these functions.

A trade:
  id            "rules|sweep|SOL|15m|<ms>" for a rules setup, "mine|<ms>|<random>" for one the trader drew
  source        "rules" or "mine"
  name          the setup's name, the trader's words ("" until named)
  coin, tf      the coin and the timeframe the trade was found or drawn on
  side          1 buy, -1 sell
  entryTime     ms, the entry (the close of the trigger candle)
  entry, stop, target   prices
  grade         None, "A+", "A" or "Skip"
  tags          the quick answers picked, a list of short strings
  dialog        the conversation: [{id, from: "trader" or "claude", text, at, edited?}]; the trader's first message is the why
  submitted, submittedAt   the review is done only when submitted
  drawings      the trader's drawings on this trade (lines, boxes, fibs), kept with it
  entryChart    the chart at the entry (NexusChart.snapshot plus the table), stored once, what Claude reads
  rules         for a rules setup: what the rules saw (set, killzone, level, target name, planned R, outcome); read only
  createdAt, updatedAt, deletedAt
"""

import json
import os
import pickle
import random

import reviews_flags
import reviews_files
from reviews_files import (
    COINS,
    StoreError,
    StoreUnavailable,
    TFS,
    _check_position,
    _lock,
    _num,
    _text,
)
import reviews_ground
from reviews_ground import _ground_path, _ground_write

GRADES = (None, "A+", "A", "Skip")


def _paths(reviews_dir):
    return os.path.join(reviews_dir, "trades.json"), os.path.join(
        reviews_dir, "trades-log.jsonl"
    )


# trades.json is read by every call of the Reviews page (the list, a trade, the flags, a save reads it three times): it is
# parsed once and read again only when the file changes (its time and size). The parsed trades are kept as one pickle and
# every caller gets its own copy, so nothing a caller changes reaches the next one. A save drops it.
_trades_cache = {}
# bumped on every save by this server: a save inside one tick of the file clock (Windows can give two quick saves the
# same time) with the same size still changes the version, so nothing built on the trades serves the list before it
_saves = [0]


def trades_key(reviews_dir):
    """The file's version: its path, time and size (None when it does not exist), for what is built on the trades."""
    path, _ = _paths(reviews_dir)
    try:
        st = os.stat(path)
    except OSError:
        return None
    return (path, st.st_mtime_ns, st.st_size, _saves[0])


def _read(reviews_dir):
    path, _ = _paths(reviews_dir)
    key = trades_key(reviews_dir)
    hit = _trades_cache.get(path)
    if key is not None and hit and hit[0] == key:
        return pickle.loads(hit[1])
    try:
        with open(path, "r", encoding="utf-8") as f:
            trades = json.load(f)
    except FileNotFoundError:
        return None
    except (OSError, ValueError):
        raise StoreUnavailable(
            "Your reviews could not be read just now. Try again in a moment."
        ) from None
    # kept only when the file stood still while it was read
    if key is not None and trades_key(reviews_dir) == key:
        _trades_cache[path] = (key, pickle.dumps(trades, pickle.HIGHEST_PROTOCOL))
    return trades


def _write(reviews_dir, trades, change):
    """Saves every trade and appends the change to the log (one JSON line: when, what, which trade, the trade after)."""
    os.makedirs(reviews_dir, exist_ok=True)
    path, log = _paths(reviews_dir)
    _trades_cache.pop(path, None)
    _saves[0] += 1
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        # the text made in one piece, then one write: json.dump writes it in pieces, three times slower on 1 MB
        f.write(json.dumps(trades, indent=1))
    reviews_files.replace_file(tmp, path)
    with open(log, "a", encoding="utf-8") as f:
        f.write(
            json.dumps(dict(change, at=reviews_files._now()), separators=(",", ":"))
            + "\n"
        )


def _from_rules(setup, label):
    """One of the review sample's setups (tools/review-sample.js), with the trader's label if there is one."""
    label = label or {}
    t = reviews_files._now()
    dialog = [
        dict(m, id=f"m{i}")
        for i, m in enumerate(label.get("dialog") or [])
        if isinstance(m, dict) and m.get("text")
    ]
    if label.get("notes") and not any(m["from"] == "trader" for m in dialog):
        dialog.insert(
            0,
            {
                "id": "m-notes",
                "from": "trader",
                "text": label["notes"],
                "at": label.get("at") or t,
            },
        )
    decision = label.get("decision")
    return _without_fees(
        {
            "id": "rules|" + setup["id"],
            "source": "rules",
            "name": "",  # the trader names each setup (Claude suggests); the rules' set title stays in rules
            "coin": setup["coin"],
            "tf": setup.get("trigTf") or "15m",
            "side": setup["side"],
            "entryTime": setup["t"],
            "entry": setup["entry"],
            "stop": setup["stop"],
            "target": setup["target"],
            "grade": "Skip" if decision == "skip" else None,
            "tags": [x for x in (label.get("reason") or "").split(" · ") if x],
            "dialog": dialog,
            "submitted": bool(label.get("submitted")),
            "submittedAt": label.get("at") if label.get("submitted") else None,
            "entryChart": None,
            "drawings": [],
            "rules": {
                k: setup.get(k)
                for k in (
                    "set",
                    "setTitle",
                    "kz",
                    "level",
                    "levelKind",
                    "sweepAt",
                    "targetName",
                    "plannedR",
                    "outcome",
                    "ctx",
                )
            },
            "createdAt": t,
            "updatedAt": t,
            "deletedAt": None,
        }
    )  # an outcome stored after fees is read without them: Reviews speaks R only


def load(reviews_dir):
    """Every trade (the bin included). The first time, the review sample and the trader's labels are moved in."""
    with _lock:
        trades = _read(reviews_dir)
        if trades is not None:
            fixed = [_without_fees(t) for t in trades]
            if fixed != trades:
                _write(reviews_dir, fixed, {"what": "results without fees"})
            told = _story_talk(reviews_dir, fixed)
            if told != fixed:
                _write(reviews_dir, told, {"what": "the talk each story followed"})
            return told
        sample = reviews_files._read_json(
            os.path.join(reviews_dir, "review-sample.json"), {"setups": []}
        )
        labels = reviews_files._read_json(os.path.join(reviews_dir, "labels.json"), {})
        trades = [
            _from_rules(s, labels.get(s["id"]))
            for s in sample.get("setups", [])
            if s.get("id")
        ]
        if trades:
            _write(reviews_dir, trades, {"what": "moved in", "count": len(trades)})
        return trades


def _story_talk(reviews_dir, trades):
    """A story written before then has no storyTalk (how many messages of the talk it followed), and the page took it for 0: a
    story Claude wrote after the whole talk read as out of date. The log has the minute each story was written: the messages
    sent by then are the talk it followed. A story the log does not have stays as it is."""
    need = {t["id"] for t in trades if t.get("story") and "storyTalk" not in t}
    if not need:
        return trades
    _, log_path = _paths(reviews_dir)
    when = {}
    try:
        with open(log_path, "r", encoding="utf-8") as f:
            for raw in f:
                if "told by Claude" not in raw:
                    continue
                try:
                    r = json.loads(raw)
                except ValueError:
                    continue
                if r.get("id") in need and _num(r.get("at")):
                    when[r["id"]] = r["at"]  # the last one: the story the trade has
    except FileNotFoundError:
        return trades
    out = []
    for t in trades:
        at = when.get(t["id"])
        if at is None or "storyTalk" in t:
            out.append(t)
            continue
        n = sum(
            1 for m in t.get("dialog") or [] if not _num(m.get("at")) or m["at"] <= at
        )
        out.append(dict(t, storyTalk=n))
    return out


FEE = 0.0005  # what an older record took off each side, only to give it back


def _gross(R, exit, side, entry, stop, target):
    """R as the price moved, from an R stored after fees: the stop is -1, the target its R:R, a close at the day's end solved back
    (net = gross - fee * (entry + exit) / risk, with exit = entry + gross * risk * side)."""
    risk = abs(entry - stop)
    if exit == "stop":
        return -1.0
    if exit == "target":
        return round((target - entry) * side / risk, 3)
    return round((R + 2 * FEE * entry / risk) / (1 - FEE * side), 3)


def _without_fees(t):
    """Reviews speaks R only. A rules outcome or a locked result stored after fees is read without them, once; the
    stored figure stays as afterFees, for the record."""
    if not _num(t.get("entry")) or not _num(t.get("stop")) or t["entry"] == t["stop"]:
        return t
    args = (t["side"], t["entry"], t["stop"], t["target"])
    rules, o = t.get("rules"), (t.get("rules") or {}).get("outcome")
    if isinstance(o, dict) and _num(o.get("R")) and not o.get("noFees"):
        o = dict(
            o, R=_gross(o["R"], o.get("exit"), *args), afterFees=o["R"], noFees=True
        )
        t = dict(t, rules=dict(rules, outcome=o))
    r = t.get("result")
    if isinstance(r, dict) and _num(r.get("R")) and not r.get("noFees"):
        r = dict(
            r, R=_gross(r["R"], r.get("exit"), *args), afterFees=r["R"], noFees=True
        )
        t = dict(t, result=r)
    return t


def _bare(t):
    """A trade of the trader's own that stands with no position at all (2026-11-07, the trader: "clear the buy/sell, I would
    handle the position myself"): a coin and a moment, the position off, no side and no prices until the trader draws one."""
    return bool(t.get("positionOff")) and all(
        t.get(k) is None for k in ("side", "entry", "stop", "target")
    )


def _plain(items, most):
    """A short list of flat records of text and numbers (a message's actions and checks)."""
    out = []
    for x in items[:most]:
        if not isinstance(x, dict) or len(x) > 8:
            raise StoreError("a message's actions and checks are short records")
        rec = {}
        for k, v in x.items():
            if isinstance(v, str):
                rec[_text(k, 20)] = _text(v, 400)
            elif v is None or _num(v):
                rec[_text(k, 20)] = v
            else:
                raise StoreError("a message's actions and checks hold text and numbers")
        out.append(rec)
    return out


def _check_dialog(dialog):
    if not isinstance(dialog, list) or len(dialog) > 200:
        raise StoreError("the conversation must be a list of at most 200 messages")
    out = []
    for m in dialog:
        if not isinstance(m, dict) or m.get("from") not in ("trader", "claude"):
            raise StoreError("each message needs from: trader or claude")
        out.append(
            {
                "id": _text(
                    m.get("id") or f"m{reviews_files._now()}{random.randint(0, 9999)}",
                    40,
                ),
                "from": m["from"],
                "text": _text(m.get("text", ""), 8000),
                "at": m.get("at") if _num(m.get("at")) else reviews_files._now(),
                **({"edited": True} if m.get("edited") else {}),
                **(
                    {"quick": [_text(x, 80) for x in m["quick"][:6]]}
                    if isinstance(m.get("quick"), list)
                    else {}
                ),
                **(
                    {"replies": [_text(x, 200) for x in m["replies"][:4]]}
                    if isinstance(m.get("replies"), list)
                    else {}
                ),
                # what Claude offered to do and its check of the setup's rules: kept as the server wrote them
                **(
                    {"actions": _plain(m["actions"], 8)}
                    if isinstance(m.get("actions"), list)
                    else {}
                ),
                **(
                    {"checks": _plain(m["checks"], 30)}
                    if isinstance(m.get("checks"), list)
                    else {}
                ),
                # Claude's running list of what the review settled, what it calls open and its word that it is done
                **(
                    {"settled": _plain(m["settled"], 30)}
                    if isinstance(m.get("settled"), list)
                    else {}
                ),
                **(
                    {
                        "open": [
                            _text(x, 120) for x in m["open"][:8] if isinstance(x, str)
                        ]
                    }
                    if isinstance(m.get("open"), list)
                    else {}
                ),
                **(
                    {"done": _text(m["done"], 300)}
                    if isinstance(m.get("done"), str) and m["done"]
                    else {}
                ),
                # the trader wrapped the talk up on this answer (Claude's DONE alone is a proposal)
                **({"wrapped": True} if m.get("wrapped") and m.get("done") else {}),
                # what the system's own reading missed, as Claude flagged it in this answer
                **(
                    {"system": _plain(m["system"], 8)}
                    if isinstance(m.get("system"), list) and m["system"]
                    else {}
                ),
            }
        )
    return out


EDITABLE = (
    "gradeWhy",
    "drawings",
    "name",
    "grade",
    "tags",
    "dialog",
    "submitted",
    "entryChart",
    "entryTime",
    "entry",
    "stop",
    "target",
    "side",
    "tf",
    "positionOff",
    "ready",
    "settledHidden",
    "orderAt",  # when the trader set the order (None: the position's start)
    "filledAt",  # when Claude filled the review from the talk; the page then shows only what is in it
    "journalId",  # the journal trade this review belongs to (one trade, two records linked)
    "outcome",  # how the review of a system trade ends: keep, improve (with what to change) or retire
    "reviewedBy",  # "claude" when Claude reviewed and submitted it by itself (the trader may work on it again)
)
OUTCOMES = ("keep", "improve", "retire")


def _apply(trade, changes):
    """The fields the page may change. A rules setup keeps its position (it is what the rules did); a change of the review after
    a submit makes it a draft again unless the change is the submit itself."""
    t = dict(trade)
    for k, v in changes.items():
        if k not in EDITABLE:
            raise StoreError(f"{k} cannot be changed")
        if (
            k in ("entryTime", "entry", "stop", "target", "side", "tf")
            and trade["source"] == "rules"
        ):
            raise StoreError(
                "a rules setup keeps its position. Draw your own trade to change it"
            )
        if k in ("entryTime", "entry", "stop", "target", "side") and trade.get(
            "locked"
        ):
            raise StoreError("the position is locked. Unlock it to move it")
        if k == "gradeWhy":
            t[k] = _text(v, 600).strip()
            continue
        if k == "outcome":
            if v is None:
                t.pop(k, None)
                continue
            if not isinstance(v, dict) or v.get("choice") not in OUTCOMES:
                raise StoreError("the outcome is keep, improve or retire")
            t[k] = {
                "choice": v["choice"],
                "why": _text(v.get("why") or "", 600).strip(),
                "at": reviews_files._now(),
            }
            continue
        if k == "name":
            t[k] = _text(v, 120).strip()
        elif k == "grade":
            if v not in GRADES:
                raise StoreError("grade must be A+, A or Skip")
            t[k] = v
        elif k == "tags":
            if not isinstance(v, list) or len(v) > 40:
                raise StoreError("tags must be a list of at most 40")
            t[k] = [_text(x, 80) for x in v]
        elif k == "dialog":
            t[k] = _check_dialog(v)
        elif k == "submitted":
            t[k] = bool(v)
        elif k == "reviewedBy":
            if v not in (None, "claude"):
                raise StoreError("reviewedBy is claude or nothing")
            t[k] = v
        elif k == "positionOff":
            # the trader took the position off their own trade: the trade and its review stay, with no position until
            # a new one is drawn. Never a rules setup's (it is what the rules did), never a locked one.
            if trade["source"] == "rules":
                raise StoreError("a rules setup keeps its position")
            if trade.get("locked") and v:
                raise StoreError("the position is locked. Unlock it to remove it")
            t[k] = bool(v)
        elif k == "ready":
            t[k] = bool(v)  # Go
        elif k == "filledAt":
            t[k] = int(v) if _num(v) else None
        elif k == "orderAt":
            # a minute within a day before or after the position's start; None takes it back to the start
            if trade["source"] == "rules":
                raise StoreError("a rules setup enters at its own moment")
            if v is None:
                t.pop(k, None)
                continue
            if not _num(v) or int(v) % 60000:
                raise StoreError("the order's moment must be a minute")
            if (
                abs(int(v) - int(changes.get("entryTime", trade["entryTime"])))
                > 24 * 3600000
            ):
                raise StoreError(
                    "the order must be within a day of the position's start"
                )
            t[k] = int(v)
        elif k == "drawings":
            if not isinstance(v, list) or len(v) > 100 or len(json.dumps(v)) > 80000:
                raise StoreError("drawings must be a list of at most 100")
            t[k] = v
        elif k == "entryChart":
            if v is not None and (
                not isinstance(v, dict) or len(json.dumps(v)) > 40000
            ):
                raise StoreError("entryChart must be the chart's snapshot")
            t[k] = v
        elif k == "tf":
            if v not in TFS:
                raise StoreError("unknown timeframe")
            t[k] = v
        else:
            t[k] = v
    pos_keys = ("entryTime", "entry", "stop", "target", "side")
    if any(k in changes for k in pos_keys) and _bare(t):
        pass  # the position cleared: the trade stands on its moment alone until a new one is drawn
    elif any(k in changes for k in pos_keys):
        _check_position(t)
        if "positionOff" not in changes:
            t["positionOff"] = False  # a position drawn: the trade has one again
        # the server knows the position moved, not only the page. After Go the read was of the old position: it goes
        # (ready false, the snapshot dropped, Go again before a lock), and the move is logged so the talk knows what was said
        # of which position
        moved = any(t.get(k) != trade.get(k) for k in pos_keys)
        # an order moment more than a day from the position's new start no longer belongs to it
        if (
            "orderAt" not in changes
            and _num(t.get("orderAt"))
            and abs(t["orderAt"] - t["entryTime"]) > 24 * 3600000
        ):
            t.pop("orderAt", None)
        if (
            moved
            and trade.get("source") == "mine"
            and trade.get("ready") is not False
            and "ready" not in changes
        ):
            t["ready"] = False
            t["entryChart"] = None
            log = list(trade.get("positionLog") or [])
            log.append(
                {
                    "at": reviews_files._now(),
                    "before": {k: trade.get(k) for k in pos_keys},
                }
            )
            t["positionLog"] = log[-20:]
    if t.get("submitted") and t.get("positionOff"):
        raise StoreError("Draw the trade's position before you submit.")
    if t.get("submitted") and not t.get("grade"):
        raise StoreError("Grade it A+, A or Skip before you submit.")
    review = {
        "name",
        "grade",
        "gradeWhy",
        "tags",
        "dialog",
        "entryTime",
        "entry",
        "stop",
        "target",
        "side",
    }
    if trade.get("submitted") and "submitted" not in changes and review & set(changes):
        t["submitted"] = False
    if (
        trade.get("reviewedBy")
        and "reviewedBy" not in changes
        and review & set(changes)
    ):
        t["reviewedBy"] = None  # the trader worked on Claude's review: it is theirs now
    if t.get("submitted") and not trade.get("submitted"):
        t["submittedAt"] = reviews_files._now()
    if not t.get("submitted"):
        t["submittedAt"] = None
    t["updatedAt"] = reviews_files._now()
    return t


def create(reviews_dir, body):
    """A trade the trader drew: coin, timeframe, side, entry time and the three prices; the rest starts empty."""
    if not isinstance(body, dict):
        raise StoreError("a trade must be an object")
    if body.get("coin") not in COINS:
        raise StoreError("unknown coin")
    if body.get("tf") not in TFS:
        raise StoreError("unknown timeframe")
    t = reviews_files._now()
    trade = {
        "id": f"mine|{t}|{random.randint(100000, 999999)}",
        "source": "mine",
        "name": "",
        "coin": body["coin"],
        "tf": body["tf"],
        "side": body.get("side"),
        "entryTime": body.get("entryTime"),
        "entry": body.get("entry"),
        "stop": body.get("stop"),
        "target": body.get("target"),
        "grade": None,
        "tags": [],
        "dialog": [],
        "submitted": False,
        "submittedAt": None,
        "entryChart": None,
        "drawings": [],
        "rules": None,
        "ready": False,  # the trader says Go before the system reads the trade
        "createdAt": t,
        "updatedAt": t,
        "deletedAt": None,
    }
    if body.get("positionOff") is True:
        # a trade from a moment with no position: entryTime is the moment, the trader draws the rest
        if not _num(trade.get("entryTime")):
            raise StoreError("entryTime must be a number")
        trade.update(side=None, entry=None, stop=None, target=None, positionOff=True)
    else:
        _check_position(trade)
    extra = {
        k: body[k] for k in ("name", "entryChart", "drawings", "dialog") if k in body
    }
    if extra:
        trade = _apply(trade, extra)
    with _lock:
        trades = _read(reviews_dir) or []
        trades.append(trade)
        _write(
            reviews_dir, trades, {"what": "created", "id": trade["id"], "trade": trade}
        )
    return trade


def _change(reviews_dir, trade_id, fn, what):
    with _lock:
        trades = _read(reviews_dir) or []
        for i, t in enumerate(trades):
            if t["id"] == trade_id:
                trades[i] = fn(t)
                _write(
                    reviews_dir,
                    trades,
                    {"what": what, "id": trade_id, "trade": trades[i]},
                )
                return trades[i]
    raise StoreError("unknown trade")


def update(reviews_dir, trade_id, changes):
    if not isinstance(changes, dict) or not changes:
        raise StoreError("nothing to change")
    before = get(reviews_dir, trade_id)
    old = before.get("name") if "name" in changes else None
    if changes.get("positionOff") is True and before.get("source") == "mine":
        # 2026-11-07, the trader: "make sure the trade review reflects when I delete the drawn position and delete
        # everything with it so it is clean for a new review": the side and the prices go, and the review with them (kept
        # as a version when there was one). The name stays, it was there before the position.
        items = reviews_ground.ground(reviews_dir) if _reviewed(before) else None

        def fn(t):
            t = _apply(t, changes)
            t.update(side=None, entry=None, stop=None, target=None)
            return (
                _wiped(t, "review", items, keep_name=True) if items is not None else t
            )

        trade = _change(
            reviews_dir, trade_id, fn, "the position removed with its review"
        )
    else:
        trade = _change(reviews_dir, trade_id, lambda t: _apply(t, changes), "updated")
    if "dialog" in changes:
        # the flags of a Claude message the trader deleted are withdrawn with it; an undo brings them back
        now_ids, was_ids = set(talk_ids(trade)), set(talk_ids(before))

        def claude(d):
            return [m for m in d or [] if m.get("from") == "claude" and m.get("system")]

        gone = [m for m in claude(before.get("dialog")) if m.get("id") not in now_ids]
        back = [m for m in claude(trade.get("dialog")) if m.get("id") not in was_ids]
        if gone:
            reviews_flags.withdraw_system_notes(
                reviews_dir,
                trade_id,
                [m["id"] for m in gone],
                [x.get("text") for m in gone for x in m["system"]],
            )
        if back:
            reviews_flags.withdraw_system_notes(
                reviews_dir,
                trade_id,
                [m["id"] for m in back],
                [x.get("text") for m in back for x in m["system"]],
                reopen=True,
            )
    if "name" in changes:
        _script_follows(reviews_dir, old, trade.get("name"))
    if trade.get("submitted") and not before.get("submitted"):
        trade = add_version(
            reviews_dir, trade_id, "submitted"
        )  # every submitted review is kept
    return trade


# ---- versions of a review: the review as it stood, kept when it is submitted, before Claude's new review is used, and
# when the trader starts over
REVIEW_FIELDS = (
    "name",
    "grade",
    "gradeWhy",
    "tags",
    "dialog",
    "story",
    "storyTalk",
    "proposal",
)
MAX_VERSIONS = 20


def _versioned(t, why, ground_items):
    name = (t.get("name") or "").strip().lower()
    script = [
        {k: x.get(k) for k in ("text", "kind", "must", "on")}
        for x in ground_items
        if name and (x.get("setup") or "").strip().lower() == name
    ]
    versions = list(t.get("versions") or [])
    versions.append(
        {
            "n": (versions[-1]["n"] + 1) if versions else 1,
            "at": reviews_files._now(),
            "why": why,
            "review": {k: t.get(k) for k in REVIEW_FIELDS},
            "script": script,
        }
    )
    return dict(t, versions=versions[-MAX_VERSIONS:])


def add_version(reviews_dir, trade_id, why):
    items = reviews_ground.ground(reviews_dir)
    return _change(
        reviews_dir,
        trade_id,
        lambda t: _versioned(t, why, items),
        f"a version of the review: {why}",
    )


def set_redo(reviews_dir, trade_id, redo):
    """Claude's whole new review, kept beside the trader's as a proposal: what happened, the verdict, the setup's script
    lines and what the system's own reading missed. The trader's review is not touched."""
    r = redo if isinstance(redo, dict) else {}
    v = r.get("verdict") or {}
    sc = r.get("script") or {}
    clean = {
        "at": reviews_files._now(),
        "story": [
            {
                "t": int(x["t"]),
                "clock": _text(str(x.get("clock") or ""), 30),
                "text": _text(x["text"], 300),
            }
            for x in (r.get("story") or [])[:10]
            if isinstance(x, dict)
            and _num(x.get("t"))
            and isinstance(x.get("text"), str)
            and x["text"].strip()
        ],
        "verdict": {
            "right": [
                _text(x, 80) for x in (v.get("right") or [])[:6] if isinstance(x, str)
            ],
            "better": [
                _text(x, 80) for x in (v.get("better") or [])[:4] if isinstance(x, str)
            ],
            "grade": v.get("grade") if v.get("grade") in ("A+", "A", "Skip") else None,
            "why": _text(v.get("why") if isinstance(v.get("why"), str) else "", 300),
            "names": [
                _text(x, 60) for x in (v.get("names") or [])[:3] if isinstance(x, str)
            ],
        },
        "script": {
            "steps": [
                {
                    "text": _text(x["text"], 400),
                    "must": x.get("must") is not False,
                    "on": _text(str(x.get("on") or ""), 40),
                }
                for x in (sc.get("steps") or [])[:10]
                if isinstance(x, dict)
                and isinstance(x.get("text"), str)
                and x["text"].strip()
            ],
            "valid": [
                _text(x, 400) for x in (sc.get("valid") or [])[:6] if isinstance(x, str)
            ],
            "invalid": [
                _text(x, 400)
                for x in (sc.get("invalid") or [])[:6]
                if isinstance(x, str)
            ],
        },
        "system": [
            {
                "t": int(x["t"]),
                "clock": _text(str(x.get("clock") or ""), 30),
                "text": _text(x["text"], 300),
            }
            for x in (r.get("system") or [])[:8]
            if isinstance(x, dict)
            and _num(x.get("t"))
            and isinstance(x.get("text"), str)
            and x["text"].strip()
        ],
    }
    return _change(
        reviews_dir,
        trade_id,
        lambda t: dict(t, redo=clean, updatedAt=reviews_files._now()),
        "Claude's whole new review",
    )


def drop_version(reviews_dir, trade_id, n):
    """One version out of the trade's history, for good. The review as it stands is not touched."""
    if not _num(n):
        raise StoreError("send the version's number")

    def drop(t):
        vs = list(t.get("versions") or [])
        if not any(v.get("n") == n for v in vs):
            raise StoreError(f"there is no version {n}")
        return dict(t, versions=[v for v in vs if v.get("n") != n])

    return _change(reviews_dir, trade_id, drop, f"version {n} deleted")


def drop_redo(reviews_dir, trade_id):
    return _change(
        reviews_dir,
        trade_id,
        lambda t: dict(t, redo=None, updatedAt=reviews_files._now()),
        "Claude's new review dismissed",
    )


PARTS = ("story", "verdict", "script")


def use_redo(reviews_dir, trade_id, parts):
    """Claude's new review used, whole or in parts: the review before it becomes a version first. The verdict's labels
    become the quick answers, its grade and why the trader's, its first name the setup's name when the trade has none; the
    script's lines go into that setup's script; the review is a draft again until it is submitted."""
    parts = [p for p in (parts or []) if p in PARTS]
    if not parts:
        raise StoreError("say which part of Claude's review to use")
    t0 = get(reviews_dir, trade_id)
    r = t0.get("redo")
    if not r:
        raise StoreError("Claude has no new review for this trade: ask for one first")
    items = reviews_ground.ground(reviews_dir)

    used = list(r.get("used") or [])

    def fn(t):
        if not used:  # the first part used of this proposal: the review before it becomes a version
            t = _versioned(t, "before Claude's new review was used", items)
        else:
            t = dict(t)
        if "story" in parts and r.get("story"):
            t["story"], t["storyTalk"] = r["story"], len(t.get("dialog") or [])
        if "verdict" in parts:
            v = r.get("verdict") or {}
            t["proposal"] = {
                k: v.get(k) for k in ("right", "better", "grade", "why", "names")
            }
            t["proposal"]["at"] = reviews_files._now()
            t["tags"] = list(
                dict.fromkeys((v.get("right") or []) + (v.get("better") or []))
            )
            if v.get("grade"):
                t["grade"], t["gradeWhy"] = (
                    v["grade"],
                    v.get("why") or t.get("gradeWhy") or "",
                )
            if v.get("names") and not (t.get("name") or "").strip():
                t["name"] = v["names"][0]
        done = sorted(
            set(used) | set(parts)
        )  # the parts used: the proposal stays until each is used or it is dismissed
        t["redo"] = None if set(done) >= set(PARTS) else dict(r, used=done)
        t["submitted"], t["submittedAt"], t["updatedAt"] = (
            False,
            None,
            reviews_files._now(),
        )
        return t

    trade = _change(
        reviews_dir, trade_id, fn, f"Claude's new review used: {', '.join(parts)}"
    )
    name = (trade.get("name") or "").strip()
    if "script" in parts and name:
        sc = r.get("script") or {}
        lines = [
            (x["text"], "step", x.get("must") is not False, x.get("on") or "")
            for x in sc.get("steps") or []
        ]
        lines += [(x, "valid", True, "") for x in sc.get("valid") or []] + [
            (x, "invalid", True, "") for x in sc.get("invalid") or []
        ]
        for text, kind, must, on in lines:
            try:
                reviews_ground.ground_add(
                    reviews_dir,
                    text,
                    setup=name,
                    trade=trade_id,
                    kind=kind,
                    must=must,
                    on=on,
                )
            except StoreError:
                pass  # the 200 lines kept at most: the rest is in the version and in Claude's answer
    return trade


def restart(reviews_dir, trade_id, kind="review"):
    """Start over, the review so far kept as a version first. kind "talk": the talk and everything written from it
    (what happened, Claude's proposal, its new review) start empty; the trader's own verdict, name and the position stay.
    kind "review": the trade as if just opened to look at a position: the talk, what happened, the verdict, the name, the lock,
    the result and the system's read all go (Go again); only the position and the trade itself stay."""
    if kind not in ("talk", "review"):
        raise StoreError("start over the talk or the review")
    items = reviews_ground.ground(reviews_dir)

    return _change(
        reviews_dir,
        trade_id,
        lambda t: _wiped(t, kind, items),
        "the talk started over" if kind == "talk" else "the review cleaned",
    )


def _wiped(t, kind, items, keep_name=False):
    """The review wiped, kept as a version first. kind "talk": the talk and what was written from it. kind "review": the
    trade as if just opened. keep_name: the trade's name stays (a position removed, 2026-11-07, the name was there before)."""
    t = _versioned(t, "started the talk over" if kind == "talk" else "cleaned", items)
    t.update(
        dialog=[],
        story=[],
        storyTalk=0,
        storyIds=[],
        storyPos=None,
        proposal=None,
        redo=None,
        filledAt=None,
    )
    if kind == "review":
        t.update(tags=[], grade=None, gradeWhy="")
        if not keep_name:
            t["name"] = ""
    if (
        kind == "review" and t["source"] == "mine"
    ):  # a rules setup has no Go and no lock: its read stays
        t.update(
            locked=False,
            result=None,
            ready=False,
            entryChart=None,
            positionLog=[],
        )
    t.update(submitted=False, submittedAt=None, updatedAt=reviews_files._now())
    return t


def _reviewed(t):
    """Whether anything of a review was written on the trade: the talk, the story, a verdict, a read, a lock."""
    return any(
        t.get(k)
        for k in (
            "dialog",
            "story",
            "grade",
            "gradeWhy",
            "tags",
            "proposal",
            "redo",
            "ready",
            "entryChart",
            "result",
            "locked",
            "submitted",
        )
    )


def _script_follows(reviews_dir, old, new):
    """A setup renamed keeps its script: when the last trade with the old name gets a new one, the old name's lines move
    to the new name, unless that name has a script already."""
    low = lambda x: (x or "").strip().lower()  # noqa: E731
    if not low(old) or not low(new) or low(old) == low(new):
        return
    with _lock:
        if any(
            low(t.get("name")) == low(old) and not t.get("deletedAt")
            for t in _read(reviews_dir) or []
        ):
            return
        items = reviews_files._read_json(_ground_path(reviews_dir), [])
        if not isinstance(items, list) or any(
            low(x.get("setup")) == low(new) for x in items
        ):
            return
        if any(low(x.get("setup")) == low(old) for x in items):
            _ground_write(
                reviews_dir,
                [
                    dict(x, setup=new.strip()) if low(x.get("setup")) == low(old) else x
                    for x in items
                ],
            )


def delete(reviews_dir, trade_id):
    """To the bin: the trade stays in the file with deletedAt, the list hides it, restore brings it back."""
    return _change(
        reviews_dir,
        trade_id,
        lambda t: dict(
            t, deletedAt=reviews_files._now(), updatedAt=reviews_files._now()
        ),
        "deleted",
    )


def restore(reviews_dir, trade_id):
    return _change(
        reviews_dir,
        trade_id,
        lambda t: dict(t, deletedAt=None, updatedAt=reviews_files._now()),
        "restored",
    )


def set_result(reviews_dir, trade_id, locked, result):
    """The trader's own trade locked (its position fixed) with how it did, or unlocked. Only the server sets these."""

    def fn(t):
        if t["source"] != "mine":
            raise StoreError(
                "only your own trades are locked. A setup's result is the rules' own"
            )
        return dict(
            t,
            locked=bool(locked),
            result=dict(result, noFees=True) if locked and result else None,
            updatedAt=reviews_files._now(),
        )

    return _change(reviews_dir, trade_id, fn, "locked" if locked else "unlocked")


def set_ran(reviews_dir, trade_id, result):
    """A rules setup's result under the trader's rule (run to the stop or the target, no time exit), worked out by the server
    on the 1m history. What the study did stays in rules.outcome."""

    def fn(t):
        if t["source"] != "rules":
            raise StoreError("only a rules setup gets this result")
        return dict(t, result=dict(result, noFees=True), updatedAt=reviews_files._now())

    return _change(reviews_dir, trade_id, fn, "result under the trader's rule")


def talk_ids(t):
    """The talk as it stands, by its messages' ids."""
    return [m.get("id") for m in t.get("dialog") or [] if isinstance(m, dict)]


def position_of(t):
    """The position as it stands: what a story or a proposal was written for."""
    return [t.get(k) for k in ("side", "entryTime", "entry", "stop", "target")]


def set_story(reviews_dir, trade_id, story):
    """What happened as Claude told it, kept with the trade: [{t, clock, text}]."""
    clean = [
        {
            "t": int(x["t"]),
            "clock": _text(str(x.get("clock") or ""), 30),
            "text": _text(x["text"], 300),
        }
        for x in (story or [])[:10]
        if isinstance(x, dict)
        and _num(x.get("t"))
        and isinstance(x.get("text"), str)
        and x["text"].strip()
    ]
    return _change(
        reviews_dir,
        trade_id,
        # storyTalk: how many messages of the talk the story was written after: the talk going on makes it out of date
        # storyIds and storyPos: the messages and the position it was written from; a deleted message or a moved
        # position makes it out of date, not only a longer talk
        lambda t: dict(
            t,
            story=clean,
            storyTalk=len(t.get("dialog") or []),
            storyIds=talk_ids(t),
            storyPos=position_of(t),
            updatedAt=reviews_files._now(),
        ),
        "what happened, told by Claude",
    )


LESSON_CAUSES = (
    "variance",
    "detector",
    "entry",
    "stop",
    "target",
    "context",
    "invalid",
)


def clean_lesson(x):
    """A system trade's lesson as it is kept: the cause, its evidence, the lesson's prices (None is the system's own), why,
    how sure, and its result on the minutes when it was checked."""
    if not isinstance(x, dict) or x.get("cause") not in LESSON_CAUSES:
        return None

    def num(v):
        return (
            float(v)
            if isinstance(v, (int, float)) and not isinstance(v, bool) and v > 0
            else None
        )

    out = {
        "cause": x["cause"],
        "evidence": _text(
            x.get("evidence") if isinstance(x.get("evidence"), str) else "", 300
        ),
        "entry": num(x.get("entry")),
        "stop": num(x.get("stop")),
        "target": num(x.get("target")),
        "why": _text(x.get("why") if isinstance(x.get("why"), str) else "", 300),
        "confidence": x.get("confidence")
        if x.get("confidence") in ("low", "medium", "high")
        else "low",
        "unsure": _text(
            x.get("unsure") if isinstance(x.get("unsure"), str) else "", 300
        ),
    }
    if isinstance(x.get("result"), dict):
        out["result"] = x["result"]
    return out


def set_lesson_result(reviews_dir, trade_id, result):
    """The lesson's check kept with it."""

    def go(t):
        p = dict(t.get("proposal") or {})
        if not p.get("lesson"):
            return t
        p["lesson"] = dict(p["lesson"], result=result)
        return dict(t, proposal=p, updatedAt=reviews_files._now())

    return _change(reviews_dir, trade_id, go, "the lesson checked on the minutes")


def set_proposal(reviews_dir, trade_id, proposal):
    """Claude's proposal for the verdict, kept with the trade for the trader to pick from: what was right, what to do
    better, the grade it would give and why. The trader's own answers (tags, grade, gradeWhy) are not touched."""
    p = proposal if isinstance(proposal, dict) else {}
    clean = {
        "right": [
            _text(x, 80) for x in (p.get("right") or [])[:6] if isinstance(x, str)
        ],
        "better": [
            _text(x, 80) for x in (p.get("better") or [])[:4] if isinstance(x, str)
        ],
        "grade": p.get("grade") if p.get("grade") in ("A+", "A", "Skip") else None,
        "why": _text(p.get("why") if isinstance(p.get("why"), str) else "", 300),
        "names": [
            _text(x, 60) for x in (p.get("names") or [])[:3] if isinstance(x, str)
        ],  # the setup's name, proposed with the verdict
        "lesson": clean_lesson(
            p.get("lesson")
        ),  # a system trade's cause and the position it should have been
        "at": reviews_files._now(),
    }
    if isinstance(p.get("samePositionAs"), str):
        clean["samePositionAs"] = p["samePositionAs"][:80]
    return _change(
        reviews_dir,
        trade_id,
        # the talk and the position it was proposed from
        lambda t: dict(
            t,
            proposal=dict(clean, ids=talk_ids(t), pos=position_of(t)),
            updatedAt=reviews_files._now(),
        ),
        "Claude's proposal for the verdict",
    )


def purge(reviews_dir, trade_id):
    """A trade in the bin deleted for good: gone from trades.json, kept whole in the log."""
    with _lock:
        trades = _read(reviews_dir) or []
        t = next((x for x in trades if x["id"] == trade_id), None)
        if t is None:
            raise StoreError("unknown trade")
        if not t.get("deletedAt"):
            raise StoreError("only a trade in the bin can be deleted for good")
        _write(
            reviews_dir,
            [x for x in trades if x["id"] != trade_id],
            {"what": "deleted for good", "id": trade_id, "trade": t},
        )
        return {"id": trade_id}


def get(reviews_dir, trade_id):
    for t in load(reviews_dir):
        if t["id"] == trade_id:
            return t
    raise StoreError("unknown trade")


def _reviewed(t):
    """A trade the trader has worked on: a grade, a conversation, a lesson or a note, a name of their own, or submitted."""
    named = t.get("name") and t.get("rules") and t["name"] != t["rules"].get("setTitle")
    return bool(
        t.get("grade")
        or t.get("dialog")
        or t.get("drawings")
        or t.get("submitted")
        or named
    )


def import_rules(reviews_dir, setups):
    """A new review sample of rules setups: the rules setups not reviewed yet give way to it, the reviewed
    ones and the trader's own trades stay. Every trade removed is in the log, whole."""
    with _lock:
        trades = _read(reviews_dir) or []
        keep, gone = [], []
        for t in trades:
            (gone if t["source"] == "rules" and not _reviewed(t) else keep).append(t)
        have = {t["id"] for t in keep}
        new = [
            _from_rules(s, None)
            for s in setups
            if s.get("id") and "rules|" + s["id"] not in have
        ]
        _write(
            reviews_dir,
            keep + new,
            {"what": "sample replaced", "removed": gone, "added": len(new)},
        )
        return {"kept": len(keep), "removed": len(gone), "added": len(new)}


if (
    __name__ == "__main__"
):  # python cockpit/server/reviews_store.py import <review-sample.json> [reviews dir]
    import sys

    if len(sys.argv) >= 3 and sys.argv[1] == "import":
        here = os.path.dirname(os.path.abspath(__file__))
        target = (
            sys.argv[3]
            if len(sys.argv) > 3
            else os.path.join(here, "..", "data", "reviews")
        )
        with open(sys.argv[2], encoding="utf-8") as f:
            print(json.dumps(import_rules(target, json.load(f)["setups"])))
    else:
        print(
            "usage: python cockpit/server/reviews_store.py import <review-sample.json> [reviews dir]"
        )
