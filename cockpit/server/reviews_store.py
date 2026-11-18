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

import hashlib
import json
import logging
import os
import random
import threading
import time

import position_result
import markets

GRADES = (None, "A+", "A", "Skip")
COINS = set(markets.COINS)  # every market of engine/markets.js
TFS = ("1m", "5m", "15m", "1h", "4h", "1d", "1w", "1M")
_lock = threading.Lock()


class StoreError(ValueError):
    """A request the store refuses; the message is for the trader."""


class StoreUnavailable(StoreError):
    """A file of the store that cannot be read or written now (another program holds it): the server's trouble, not a
    wrong request, said without its path."""


def _now():
    return int(time.time() * 1000)


def _paths(reviews_dir):
    return os.path.join(reviews_dir, "trades.json"), os.path.join(
        reviews_dir, "trades-log.jsonl"
    )


def _read(reviews_dir):
    path, _ = _paths(reviews_dir)
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return None
    except (OSError, ValueError):
        raise StoreUnavailable(
            "Your reviews could not be read just now. Try again in a moment."
        ) from None


def replace_file(tmp, path, tries=20, wait=0.025):
    """os.replace that waits out a file another program holds for a moment. On Windows the rename is refused ("Access is
    denied") while a virus scanner, the indexer or OneDrive has the target open; a few milliseconds later it goes through
    (seen on 2026-10-05: one save in about 1,300 failed). Held for longer than half a second, the error is raised.
    the new file is on the disk before it takes the old one's place (a power cut never leaves an empty file)."""
    try:
        with open(tmp, "rb+") as f:
            os.fsync(f.fileno())
    except OSError:
        pass  # a file system without fsync: the rename still replaces the file whole
    for k in range(tries):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if k == tries - 1:
                raise
            time.sleep(wait)


# ---- the names of before. Until 2026-11-18 the reviews lived in data/lab and the backtest trades in findings.json. The
# server moves both once, at its start, and says so in its log. A move never deletes and never writes over a file.
FOLDER = "reviews"
OLD_FOLDER = "lab"
BACKTEST_FILE = "backtest-trades.json"
OLD_FILES = {"findings.json": BACKTEST_FILE}
_file_now = {}  # a file still under its name of before, because its move failed: read there until the next start


def _move(src, dst, tries=40, wait=0.05):
    """os.rename that waits out a file or folder another program holds for a moment (two seconds at most). It never
    replaces: the caller has checked that dst does not exist."""
    for k in range(tries):
        try:
            os.rename(src, dst)
            return
        except PermissionError:
            if k == tries - 1:
                raise
            time.sleep(wait)


def move_old_data(data_dir, say=lambda text, level="info": None):
    """The data folder of before brought to its names of today, once: data/lab becomes data/reviews when data/reviews
    does not exist yet, and inside it findings.json becomes backtest-trades.json when that file does not exist yet.
    Returns the folder to use. A move that fails changes nothing: the data is read where it is for this run and the
    next start tries again."""
    old, new = os.path.join(data_dir, OLD_FOLDER), os.path.join(data_dir, FOLDER)
    use = new
    if os.path.isdir(old):
        if os.path.exists(new):
            say(
                f"{old} is still there beside {new}: nothing was moved, {new} is the one in use",
                "warning",
            )
        else:
            try:
                _move(old, new)
                say(f"the reviews folder moved once: {old} is now {new}")
            except OSError as e:
                use = old
                say(
                    f"{old} could not be moved to {new} ({e}): it is read where it is, the next start moves it",
                    "warning",
                )
    _file_now.clear()
    for was, now in OLD_FILES.items():
        a, b = os.path.join(use, was), os.path.join(use, now)
        if not os.path.isfile(a):
            continue
        if os.path.exists(b):
            say(
                f"{a} is still there beside {b}: nothing was moved, {b} is the one in use",
                "warning",
            )
            continue
        try:
            _move(a, b)
            say(f"the backtest trades moved once: {a} is now {b}")
        except OSError as e:
            _file_now[now] = was
            say(
                f"{a} could not be moved to {b} ({e}): it is read where it is, the next start moves it",
                "warning",
            )
    return use


def _write(reviews_dir, trades, change):
    """Saves every trade and appends the change to the log (one JSON line: when, what, which trade, the trade after)."""
    os.makedirs(reviews_dir, exist_ok=True)
    path, log = _paths(reviews_dir)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(trades, f, indent=1)
    replace_file(tmp, path)
    with open(log, "a", encoding="utf-8") as f:
        f.write(json.dumps(dict(change, at=_now()), separators=(",", ":")) + "\n")


def _from_rules(setup, label):
    """One of the review sample's setups (tools/review-sample.js), with the trader's label if there is one."""
    label = label or {}
    t = _now()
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
        sample = _read_json(
            os.path.join(reviews_dir, "review-sample.json"), {"setups": []}
        )
        labels = _read_json(os.path.join(reviews_dir, "labels.json"), {})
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


def _read_json(path, default):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def read_strict(path, default):
    """The read before a write. A missing file is the default; one that cannot be read now (OneDrive or a scanner holds
    it, a write half done) is tried again and then refused, so the write that follows never saves the default over it."""
    for k in range(10):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except FileNotFoundError:
            return default
        except (OSError, ValueError) as e:
            if k == 9:
                raise StoreUnavailable(
                    f"{os.path.basename(path)} could not be read just now, so nothing was changed. Try again in a moment."
                ) from e
            time.sleep(0.05)


def _num(v):
    return (
        isinstance(v, (int, float))
        and not isinstance(v, bool)
        and v == v
        and abs(v) != float("inf")
    )


def _text(v, n):
    if not isinstance(v, str) or len(v) > n:
        raise StoreError(f"a text is longer than {n} characters or not text")
    return v


def _bare(t):
    """A trade of the trader's own that stands with no position at all (2026-11-07, the trader: "clear the buy/sell, I would
    handle the position myself"): a coin and a moment, the position off, no side and no prices until the trader draws one."""
    return bool(t.get("positionOff")) and all(
        t.get(k) is None for k in ("side", "entry", "stop", "target")
    )


def _check_position(t):
    """A position the trader drew or moved: buy with the stop below and the target above, sell the other way."""
    for k in ("entryTime", "entry", "stop", "target"):
        if not _num(t.get(k)):
            raise StoreError(f"{k} must be a number")
    if t.get("side") not in (1, -1):
        raise StoreError("side must be 1 (buy) or -1 (sell)")
    s = t["side"]
    if not ((t["stop"] - t["entry"]) * s < 0 < (t["target"] - t["entry"]) * s):
        raise StoreError(
            "the stop and the target must sit on the two sides of the entry"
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
                "id": _text(m.get("id") or f"m{_now()}{random.randint(0, 9999)}", 40),
                "from": m["from"],
                "text": _text(m.get("text", ""), 8000),
                "at": m.get("at") if _num(m.get("at")) else _now(),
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
                "at": _now(),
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
            log.append({"at": _now(), "before": {k: trade.get(k) for k in pos_keys}})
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
        t["submittedAt"] = _now()
    if not t.get("submitted"):
        t["submittedAt"] = None
    t["updatedAt"] = _now()
    return t


def create(reviews_dir, body):
    """A trade the trader drew: coin, timeframe, side, entry time and the three prices; the rest starts empty."""
    if not isinstance(body, dict):
        raise StoreError("a trade must be an object")
    if body.get("coin") not in COINS:
        raise StoreError("unknown coin")
    if body.get("tf") not in TFS:
        raise StoreError("unknown timeframe")
    t = _now()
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
        items = ground(reviews_dir) if _reviewed(before) else None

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
            withdraw_system_notes(
                reviews_dir,
                trade_id,
                [m["id"] for m in gone],
                [x.get("text") for m in gone for x in m["system"]],
            )
        if back:
            withdraw_system_notes(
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
            "at": _now(),
            "why": why,
            "review": {k: t.get(k) for k in REVIEW_FIELDS},
            "script": script,
        }
    )
    return dict(t, versions=versions[-MAX_VERSIONS:])


def add_version(reviews_dir, trade_id, why):
    items = ground(reviews_dir)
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
        "at": _now(),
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
        lambda t: dict(t, redo=clean, updatedAt=_now()),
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
        lambda t: dict(t, redo=None, updatedAt=_now()),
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
    items = ground(reviews_dir)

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
            t["proposal"]["at"] = _now()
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
        t["submitted"], t["submittedAt"], t["updatedAt"] = False, None, _now()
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
                ground_add(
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
    items = ground(reviews_dir)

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
    t.update(submitted=False, submittedAt=None, updatedAt=_now())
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


def system_notes(reviews_dir, status=("open", "still there")):
    """The system notes as kept: the open ones by default (with those a fix did not close), newest last."""
    items = _read_json(os.path.join(reviews_dir, "system-notes.json"), [])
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
        items = _read_json(path, [])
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
                    x["status"], x["withdrawnAt"] = "withdrawn", _now()
                n += 1
        if n:
            tmp = path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(items[-500:], f, indent=1)
            replace_file(tmp, path)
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
    items = _read_json(os.path.join(reviews_dir, "system-notes.json"), [])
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
        items = _read_json(path, [])
        items = items if isinstance(items, list) else []
        changed = []
        for x in items:
            if _note_id(x) in ids:
                x["status"] = status
                x[f"{status.replace(' ', '')}At"] = _now()
                for k, v in fields.items():
                    if v is not None:
                        x[k] = _text(v, 400) if isinstance(v, str) else v
                changed.append(x)
        if not changed:
            raise StoreError("no such flag")
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(items[-500:], f, indent=1)
        replace_file(tmp, path)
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
        items = _read_json(path, [])
        items = items if isinstance(items, list) else []
        for x in notes:
            items.append(
                {
                    "at": _now(),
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
        replace_file(tmp, path)
        return items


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
        items = _read_json(_ground_path(reviews_dir), [])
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
        lambda t: dict(t, deletedAt=_now(), updatedAt=_now()),
        "deleted",
    )


def restore(reviews_dir, trade_id):
    return _change(
        reviews_dir,
        trade_id,
        lambda t: dict(t, deletedAt=None, updatedAt=_now()),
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
            updatedAt=_now(),
        )

    return _change(reviews_dir, trade_id, fn, "locked" if locked else "unlocked")


def set_ran(reviews_dir, trade_id, result):
    """A rules setup's result under the trader's rule (run to the stop or the target, no time exit), worked out by the server
    on the 1m history. What the study did stays in rules.outcome."""

    def fn(t):
        if t["source"] != "rules":
            raise StoreError("only a rules setup gets this result")
        return dict(t, result=dict(result, noFees=True), updatedAt=_now())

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
            updatedAt=_now(),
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


def lesson_position(lesson, f):
    """The position a lesson proposes, the system's own prices where it keeps them; None when it moves nothing or it does
    not stand (the stop on the wrong side, under 1R of room)."""
    if (
        not lesson
        or not f
        or not any(lesson.get(k) for k in ("entry", "stop", "target"))
    ):
        return None
    side = f.get("side")
    e, s, t = (lesson.get(k) or f.get(k) for k in ("entry", "stop", "target"))
    if (
        not (e and s and t)
        or side not in (1, -1)
        or (e - s) * side <= 0
        or (t - e) * side <= 0
    ):
        return None
    return {
        "side": side,
        "entry": e,
        "stop": s,
        "target": t,
        "rr": round((t - e) * side / ((e - s) * side), 2),
    }


def check_lesson(lesson, f, rows, now, tick=None):
    """How the lesson's position would have gone from the same order, on the same minutes as the system's own check: an
    entry the lesson moves waits for its first touch. {exit, R, at, filledAt, rr} or None."""
    pos = lesson_position(lesson, f)
    if not pos:
        return None
    moved = (
        lesson.get("entry") is not None
        and abs(lesson["entry"] - (f.get("entry") or 0)) > 1e-12
    )
    g = dict(
        f,
        entry=pos["entry"],
        stop=pos["stop"],
        target=pos["target"],
        live=dict(f.get("live") or {}, state="entry" if moved else "active"),
    )
    got = outcome_from_minutes(g, rows, now, tick)
    if got is None:
        return {"exit": "not filled", "R": 0, "rr": pos["rr"], "holds": False}
    # the second reader: a lesson whose own position also loses does not explain the loss
    return dict(got, rr=pos["rr"], holds=got.get("exit") == "target")


def set_lesson_result(reviews_dir, trade_id, result):
    """The lesson's check kept with it."""

    def go(t):
        p = dict(t.get("proposal") or {})
        if not p.get("lesson"):
            return t
        p["lesson"] = dict(p["lesson"], result=result)
        return dict(t, proposal=p, updatedAt=_now())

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
        "at": _now(),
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
            updatedAt=_now(),
        ),
        "Claude's proposal for the verdict",
    )


# ---- the common ground: what the trader taught Claude, kept for every trade; a rule belongs to a setup's name
def _ground_path(reviews_dir):
    return os.path.join(reviews_dir, "common-ground.json")


KINDS = ("step", "valid", "invalid")


def _whole(x):
    """A kept sentence with every field: one from before the script is a step that must hold."""
    return dict(
        x,
        kind=x.get("kind") if x.get("kind") in KINDS else "step",
        must=x.get("must") is not False,
        on=x.get("on") or "",
    )


def ground(reviews_dir):
    """What the trader and Claude agreed, and each setup's script. A sentence with no setup holds for every trade.
    One with a setup's name is a line of that setup's script: kind "step" (in the file's order, must or nice to have, on: what
    it rests on), "valid" (a case where the setup still counts) or "invalid" (what makes it not count)."""
    with _lock:
        got = _read_json(_ground_path(reviews_dir), [])
        return (
            [_whole(x) for x in got if isinstance(x, dict)]
            if isinstance(got, list)
            else []
        )


def _ground_write(reviews_dir, items):
    os.makedirs(reviews_dir, exist_ok=True)
    tmp = _ground_path(reviews_dir) + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(items, f, indent=1)
    replace_file(tmp, _ground_path(reviews_dir))


def ground_add(reviews_dir, text, setup="", trade=None, kind="step", must=True, on=""):
    text = _text(text if isinstance(text, str) else "", 400).strip()
    setup = _text(setup if isinstance(setup, str) else "", 120).strip()
    kind = "step" if kind is None else kind
    if not text:
        raise StoreError("write what you two agree on")
    if kind not in KINDS:
        raise StoreError(
            "a line of a script is a step, a case where it still counts, or one where it does not"
        )
    if kind != "step" and not setup:
        raise StoreError("name the setup first: this belongs to a setup's script")
    with _lock:
        items = read_strict(_ground_path(reviews_dir), [])
        if not any(
            x["text"].lower() == text.lower()
            and (x.get("setup") or "").lower() == setup.lower()
            for x in items
        ):
            items.append(
                {
                    "id": f"g{_now()}{random.randint(0, 999)}",
                    "text": text,
                    "setup": setup,
                    "trade": trade if isinstance(trade, str) else None,
                    "at": _now(),
                    "kind": kind,
                    "must": must is not False,
                    "on": _text(on if isinstance(on, str) else "", 40).strip(),
                }
            )
            # the cap is a setup's (60 lines, more is noise), not the whole file's (200 stopped Claude's reviews at the 24th
            # family's first script); the file itself holds 2000 at most
            mine = sum(
                1
                for x in items
                if (x.get("setup") or "").strip().lower() == setup.lower()
            )
            if mine > 60:
                raise StoreError(
                    "60 sentences a setup are kept at most: remove one first"
                )
            if len(items) > 2000:
                raise StoreError("2000 sentences are kept at most: remove one first")
            _ground_write(reviews_dir, items)
        return [_whole(x) for x in items]


def ground_update(reviews_dir, ground_id, changes):
    """One line changed in place: its words, must or nice to have, what it rests on, or its place (move: -1 up, 1 down, among
    the lines of the same setup and kind)."""
    changes = changes if isinstance(changes, dict) else {}
    with _lock:
        items = [_whole(x) for x in read_strict(_ground_path(reviews_dir), [])]
        i = next((k for k, x in enumerate(items) if x.get("id") == ground_id), None)
        if i is None:
            raise StoreError("that sentence is not there any more")
        x = items[i]
        if "text" in changes:
            text = _text(
                changes["text"] if isinstance(changes["text"], str) else "", 400
            ).strip()
            if not text:
                raise StoreError("a line needs words: remove it instead")
            x["text"] = text
        if "must" in changes:
            x["must"] = changes["must"] is not False
        if "on" in changes:
            x["on"] = _text(
                changes["on"] if isinstance(changes["on"], str) else "", 40
            ).strip()
        if changes.get("move") in (-1, 1):
            same = [
                k
                for k, y in enumerate(items)
                if (y.get("setup") or "").lower() == (x.get("setup") or "").lower()
                and y["kind"] == x["kind"]
            ]
            at = same.index(i) + changes["move"]
            if 0 <= at < len(same):
                j = same[at]
                items[i], items[j] = items[j], items[i]
        _ground_write(reviews_dir, items)
        return items


def ground_remove(reviews_dir, ground_id):
    with _lock:
        items = read_strict(_ground_path(reviews_dir), [])
        left = [x for x in items if x.get("id") != ground_id]
        if len(left) == len(items):
            raise StoreError("that sentence is not there any more")
        _ground_write(reviews_dir, left)
        return [_whole(x) for x in left]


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


# the killzones and the windows outside them: after London, between New York AM and PM, after New York PM
KILLZONES = (
    "London",
    "NYAM",
    "NYPM",
    "Out1",
    "Out2",
    "Out3",
    "Asia",
)


def _backtest_trades_path(reviews_dir):
    return os.path.join(reviews_dir, _file_now.get(BACKTEST_FILE, BACKTEST_FILE))


# the backtest trades file is 12 MB and read on every poll (Live, the alerts, the lists): parsed once, read again only when the
# file changes (its time and size); callers get their own list, the rows are never changed in place (writers copy them)
_backtest_trades_cache = {}


def backtest_trades_key(reviews_dir):
    """The file's version: its path, time and size (None when it does not exist), for caches built on the backtest trades."""
    path = _backtest_trades_path(reviews_dir)
    try:
        st = os.stat(path)
    except OSError:
        return None
    return (path, st.st_mtime_ns, st.st_size)


def backtest_trades(reviews_dir):
    """Every backtest trade, newest order first."""
    key = backtest_trades_key(reviews_dir)
    hit = _backtest_trades_cache.get(_backtest_trades_path(reviews_dir))
    if key is not None and hit and hit[0] == key:
        return list(hit[1])
    # a read that fails (the file replaced under it, 2026-10-19: every list came back empty until the next write) is
    # never cached: it is tried again, and an empty answer for a file that is not empty is not kept
    items = None
    if not os.path.exists(_backtest_trades_path(reviews_dir)):
        return []  # no file yet is no trade yet, at once (a missing file was retried as a failed read)
    # half a second at most, the time another thread needs to swap the file in
    for _ in range(10):
        items = _read_json(_backtest_trades_path(reviews_dir), None)
        if isinstance(items, list):
            break
        time.sleep(0.05)
    path = _backtest_trades_path(reviews_dir)
    if not isinstance(items, list):
        # a file that holds rows but cannot be read now (OneDrive or a scanner has it) answers empty to the readers, and
        # no writer may save over it until a read succeeds again: an empty read once replaced the whole forward record with a
        # run's two days
        try:
            if os.path.getsize(path) > 2:
                _backtest_trades_bad.add(path)
        except OSError:
            pass
        return []
    _backtest_trades_bad.discard(path)
    items = sorted(items, key=lambda x: -(x.get("orderAt") or 0))
    if not items and key is not None and key[2] > 2:
        return []  # the file holds rows the read did not give: the next call reads again
    for x in items:  # older rows said "Mine: " before the setup's name
        if isinstance(x.get("setup"), str) and x["setup"].startswith("Mine: "):
            x["setup"] = x["setup"][6:]
    if key is not None:
        _backtest_trades_cache[_backtest_trades_path(reviews_dir)] = (key, items)
    return list(items)


_backtest_trades_bad = set()  # the backtest trades files whose last read failed


def _write_backtest_trades(reviews_dir, items):
    path = _backtest_trades_path(reviews_dir)
    if path in _backtest_trades_bad:
        raise StoreUnavailable(
            "The trades could not be read just now, so nothing was saved. The next run tries again."
        )
    _backtest_trades_cache.pop(path, None)
    os.makedirs(reviews_dir, exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(items, f, indent=1)
    replace_file(tmp, path)


def _log_moments(reviews_dir, old, out, extra=()):
    """The trader: "a couple of them was forming and then they disappeared all of a sudden ... there's no assurance on
    what's going on behind the scenes": each setup that starts forming and each that ends without a trade is written down when
    it happens (the store keeps an ended one two hours only), for Today's log. Entries and exits stay in the store for good."""
    lines = []
    for x in out:
        if x.get("source") != "live":
            continue
        was, st = old.get(x["id"]) or {}, (x.get("live") or {}).get("state")
        was_st = (was.get("live") or {}).get("state")
        base = {
            "id": x["id"],
            "coin": x.get("coin"),
            "side": x.get("side"),
            "family": _family(x.get("setup")),
        }
        if st == "forming" and not was:
            fact = ((x.get("facts") or [{}])[0] or {}).get("text") or ""
            lines.append(
                dict(
                    base,
                    kind="forming",
                    t=x.get("touchAt") or x.get("orderAt"),
                    text=fact.split(": ")[0],
                )
            )
        elif st == "expired" and was_st != "expired":
            why = (x.get("live") or {}).get(
                "why"
            ) or "The window ended before the turn closed: no trade"
            lines.append(
                dict(
                    base,
                    kind="ended",
                    t=(x.get("live") or {}).get("expiredAt") or _now(),
                    text=why,
                )
            )
    # one line a take: the variants of one take shown late (or read otherwise) together say it once
    said = set()
    for e in extra:
        k = (e.get("kind"), e.get("coin"), e.get("family"), e.get("text"), e.get("t"))
        if k not in said:
            said.add(k)
            lines.append(e)
    if not lines:
        return
    path = os.path.join(reviews_dir, "live-moments.jsonl")
    try:
        with open(path, "a", encoding="utf-8") as f:
            for ln in lines:
                f.write(json.dumps(ln) + chr(10))
    except OSError:
        pass


def _plan(p, side):
    """A forming or near row's plan: the level taken and the close each timeframe waits for., the trader: "none of
    them is showing the position drawn, i have no clue what am i waiting for exactly": with the expected position of its best
    waiting variant (the entry at its trigger, the stop and the target by its rules), kept only when it is a real position."""
    if not isinstance(p, dict) or side not in (1, -1):
        return None
    out = {
        k: float(p[k])
        for k in ("level", "need5", "need15")
        if _num(p.get(k)) and p[k] > 0
    }
    # the trader (BNB, 24 Oct): "the drawing is just floating out there": the candle each trigger's swing point was made
    # on, so its line starts there and not at the take
    for k in ("need5At", "need15At"):
        if _num(p.get(k)) and p[k] > 0 and k[:-2] in out:
            out[k] = int(p[k])
    e, st, tg = p.get("entry"), p.get("stop"), p.get("target")
    if (
        p.get("expected")
        and all(_num(v) and v > 0 for v in (e, st, tg))
        and side * (e - st) > 0
        and side * (tg - e) > 0
    ):
        out.update(
            entry=float(e),
            stop=float(st),
            target=float(tg),
            expected=True,
            key=str(p.get("key") or "")[:12],
        )
        if p.get("wide"):
            out["wide"] = (
                True  # its stop is past 3 percent, no trade by the rules, drawn so the trader sees why
            )
    elif isinstance(p.get("noPos"), str) and p["noPos"].strip():
        out["noPos"] = p["noPos"].strip()[:200]  # why no variant gives a position yet
    return out or None


def _backtest_trade(x):
    """One backtest trade from the finder, checked: the coin, the timeframe, the killzone, the position, the facts as words."""
    if not isinstance(x, dict):
        raise StoreError("a backtest trade is an object")
    if x.get("coin") not in COINS or x.get("tf") not in TFS:
        raise StoreError("a backtest trade needs a known coin and timeframe")
    if x.get("kz") not in KILLZONES:
        raise StoreError(
            "a backtest trade is in London, New York AM, New York PM or a window between them"
        )
    pos = {
        "side": x.get("side"),
        "entryTime": x.get("orderAt"),
        "entry": x.get("entry"),
        "stop": x.get("stop"),
        "target": x.get("target"),
    }
    live = x.get("live") if isinstance(x.get("live"), dict) else None
    raw = live
    live = (
        {
            "state": live["state"],
            "since": live.get("since") if _num(live.get("since")) else x.get("orderAt"),
        }
        if live
        and live.get("state")
        in ("near", "forming", "expired", "entry", "active", "closed")
        else None
    )
    if live and live["state"] == "expired":
        # a setup that ended without a trade, said by the detector with its reason and its end
        if _num(raw.get("expiredAt")):
            live["expiredAt"] = raw["expiredAt"]
        if isinstance(raw.get("why"), str) and raw["why"].strip():
            live["why"] = _text(raw["why"][:300], 300)
    if live and live["state"] in (
        "near",
        "forming",
        "expired",
    ):  # near the level, before the take; ended without a trade
        # a forming setup has no position yet: the side and the time are enough
        if x.get("side") not in (1, -1) or not _num(x.get("orderAt")):
            raise StoreError("a forming setup needs its side and its time")
        pos = {
            "side": x["side"],
            "entryTime": x["orderAt"],
            "entry": None,
            "stop": None,
            "target": None,
        }
    else:
        _check_position(pos)
    facts = []
    for f in (x.get("facts") or [])[:12]:
        if isinstance(f, dict) and _num(f.get("t")) and isinstance(f.get("text"), str):
            facts.append({"t": f["t"], "text": _text(f["text"], 300)})
    return {
        "id": _text(x.get("id") or "", 120)
        or f"found|{x['coin']}|{x['orderAt']}|{x['side']}",
        "coin": x["coin"],
        "tf": x["tf"],
        "side": x["side"],
        "kz": x["kz"],
        "setup": _text(
            x.get("setup") or "", 300
        ),  # a setup's name carries its conditions
        "orderAt": x["orderAt"],
        "touchAt": x.get("touchAt") if _num(x.get("touchAt")) else None,
        "entry": pos["entry"],
        "stop": pos["stop"],
        "target": pos["target"],
        "live": live,
        # another trade of this coin is open when this one fires; the trader decides, the system hides nothing
        "busy": (
            {
                "setup": _text(x["busy"].get("setup") or "", 300),
                "since": x["busy"].get("since")
                if _num(x["busy"].get("since"))
                else None,
                "higherWin": x["busy"].get("higherWin")
                if x["busy"].get("higherWin") in (True, False)
                else None,
                "longerBacktest": x["busy"].get("longerBacktest")
                if x["busy"].get("longerBacktest") in (True, False)
                else None,
            }
            if isinstance(x.get("busy"), dict)
            else None
        ),
        "facts": facts,
        # the indicators the trade's rules used (the chart's Nexus parts and Volume): a Backtest trade's chart shows only these,
        # fixed (the trader, 2026-11-12: "only apply the indicators used in that specific trade"). None: not given, the chart
        # shows the trader's own indicators
        "uses": [k for k in x["uses"] if k in INDICATOR_KEYS][: len(INDICATOR_KEYS)]
        if isinstance(x.get("uses"), list)
        else None,
        # the trader: "forming trades don't draw a position, I'm not sure forming where exactly": the level taken, and for a
        # reversal the position if the confirmation closed now (entry at the last close, stop past the sweep, target 1.5R)
        "plan": _plan(x.get("plan"), x.get("side"))
        if live and live["state"] in ("forming", "near")  # a near row carries its level
        else None,
        "study": _text(x.get("study") or "", 400),
        # the second look: Claude's view of the order, as the import gave it
        "claude": (
            {
                "verdict": x["claude"].get("verdict")
                if x["claude"].get("verdict") in ("TAKE", "SKIP")
                else None,
                "why": _text(x["claude"].get("why") or "", 400),
                "against": _text(x["claude"].get("against") or "", 300),
            }
            if isinstance(x.get("claude"), dict)
            else None
        ),
        # how it went (the trader, 2026-10-16: "the found trades should give the same indication if it's won or loss like the my
        # trades list"): the exit, its R and its minute, as the Review's result of a trade
        "result": (
            {
                "exit": x["result"]["exit"],
                "R": float(x["result"]["R"]),
                "at": x["result"].get("at") if _num(x["result"].get("at")) else None,
            }
            if isinstance(x.get("result"), dict)
            and x["result"].get("exit")
            in (
                "target",
                "stop",
                "time",
            )  # a day trade closed 36 hours after its fill
            and _num(x["result"].get("R"))
            else None
        ),
        # a loser shown with the stop that would have held, in hindsight (its facts say what it was)
        "adjusted": bool(x.get("adjusted")),
        # which run found it: a posted book ("backtest") or the detector ("live")
        "source": x.get("source")
        if x.get("source") in BACKTEST_TRADE_SOURCES
        else "backtest",
        "status": "new",
    }


# the chart's indicators a trade may name in "uses" (web/nexus-chart.js NEXUS_PARTS, and Volume)
INDICATOR_KEYS = (
    "swings",
    "breaks",
    "ema",
    "sessions",
    "levels",
    "equal",
    "table",
    "fvg",
    "liquidity",
    "srchannel",
    "rsi",
    "volume",
)

BACKTEST_TRADE_SOURCES = (
    "backtest",  # the backtest's trades, imported in one go
    "live",  # the detector's, forming, entry, active or closed
)


SHOWN_LATE_MS = (
    12 * 60000
)  # two detector runs and some: a trade shown later than this was not seen in time


def import_backtest_trades(reviews_dir, items, source="backtest"):
    """A run of one source (a posted book, the detector): its backtest trades replace the ones of the same source the
    trader has not touched yet; a backtest trade taken or set aside keeps its state, and the other source's backtest trades stay. Returns the
    counts."""
    if source not in BACKTEST_TRADE_SOURCES:
        raise StoreError("unknown source of backtest trades")
    # the system's four years of trades, one per take (13,070 on 2026-10-22), go in as one list
    if not isinstance(items, list) or len(items) > 50000:
        raise StoreError("backtest trades come as a list of at most 50000")
    fresh = [
        _backtest_trade(dict(x, source=source) if isinstance(x, dict) else x)
        for x in items
    ]
    with _lock:
        old = {x["id"]: x for x in backtest_trades(reviews_dir)}
        fresh_ids = {x["id"] for x in fresh}
        kept = [
            x
            for x in old.values()
            if x.get("status") != "new"
            or (x.get("source") or "backtest") != source
            # the forward record: a detected trade with a position stays when it leaves the detector's two day window
            or (
                source == "live"
                and x["id"] not in fresh_ids
                and x.get("entry")
                and (x.get("live") or {}).get("state") != "forming"
            )
        ]
        # a trade taken to review still gets the detector's news (its fill, its result); the trader's state stays
        fresh_by = {x["id"]: x for x in fresh}
        kept = [
            (
                dict(
                    fresh_by[x["id"]],
                    **{k: x[k] for k in _TRADER_KEYS if k in x},
                    foundAt=x.get("foundAt"),
                    # an ended trade stays ended whatever a run on stale candles says
                    **(
                        {"result": x["result"], "live": x.get("live")}
                        if (x.get("result") or {}).get("exit")
                        and not (fresh_by[x["id"]].get("result") or {}).get("exit")
                        else {}
                    ),
                )
                if x["id"] in fresh_by and x.get("status") != "new"
                else x
            )
            for x in kept
        ]
        # the trader: "the forming trades all gone after a refresh ... when the killzones finish". By the setups' rules the
        # turn must close inside the window, so a forming setup whose window ended can no longer trade: it stays two hours as
        # "expired" (Live says the window ended without the turn), then leaves. One that became a trade gives way to the trade.
        if source == "live":
            # the trader: "I need forming trades to form way before ... to take my time to review": when its forming row
            # first showed, kept on the trade, so the forward test says how long each trade could be seen coming
            formed = {}
            for x in old.values():
                if not x.get("entry") and x.get("touchAt") and x.get("foundAt"):
                    k = (x["coin"], x.get("touchAt"), _family(x.get("setup")))
                    formed[k] = min(formed.get(k, x["foundAt"]), x["foundAt"])
            fresh = [
                dict(
                    x,
                    formingSince=formed[
                        (x["coin"], x.get("touchAt"), _family(x.get("setup")))
                    ],
                )
                if x.get("entry")
                and (x["coin"], x.get("touchAt"), _family(x.get("setup"))) in formed
                and not (old.get(x["id"]) or {}).get("formingSince")
                else x
                for x in fresh
            ]
            now, traded = (
                _now(),
                {
                    (x["coin"], x.get("touchAt"), _family(x.get("setup")))
                    for x in fresh
                    if x.get("entry")
                },
            )
            for x in old.values():
                st = (x.get("live") or {}).get("state")
                if (
                    x.get("source") != "live"
                    or x["id"] in fresh_ids
                    or x.get("status") != "new"
                    or st
                    not in (
                        "forming",
                        "expired",
                    )  # a near row leaves with the next run that no longer sees it
                ):
                    continue
                if (x["coin"], x.get("touchAt"), _family(x.get("setup"))) in traded:
                    continue
                since = (x.get("live") or {}).get("expiredAt") or now
                if now - since < EXPIRED_KEEP_MS:
                    kept.append(
                        dict(
                            x,
                            live=dict(
                                x.get("live") or {}, state="expired", expiredAt=since
                            ),
                        )
                    )
        seen = {x["id"] for x in kept}
        out, added, guards = list(kept), 0, []
        for x in fresh:
            if x["id"] in seen:
                continue
            seen.add(x["id"])
            was = old.get(x["id"], {})
            # the trader: "It has to be certain that if it's forming, showing forming, that means it's certain ... If not, then
            # it's no longer forming": a forming row keeps the expected position it was first shown with; when a later run puts the
            # stop beyond it (price went past the expected stop before the turn closed), the row ends with that reason and stays ended
            xp, wp = x.get("plan") or {}, was.get("plan") or {}
            if source == "live" and (x.get("live") or {}).get("state") == "forming":
                wlive = was.get("live") or {}
                if wlive.get("state") == "expired" and str(
                    wlive.get("why") or ""
                ).startswith(
                    (
                        "Price went past the expected stop",
                        "The shown position no longer holds",
                    )
                ):
                    out.append(was)
                    continue
                # the trader: "The positions are gone again": a later run that gives no position ends the row as well
                if wp.get("entry") and not wp.get(
                    "wide"
                ):  # a wide one is no trade: the next run may give the real one
                    side = x.get("side") or 0
                    gone = not xp.get("entry")
                    if gone or (
                        xp.get("stop")
                        and side * (xp["stop"] - wp["stop"]) < -1e-9 * abs(wp["stop"])
                    ):
                        why = (
                            "The shown position no longer holds: its rule gives no stop and target now"
                            if gone
                            else f"Price went past the expected stop ({wp['stop']:g}) before the entry candle. The shown position no longer holds"
                        )[:300]
                        x = dict(
                            x,
                            plan=wp,
                            live=dict(
                                x.get("live") or {},
                                state="expired",
                                expiredAt=_now(),
                                why=why,
                            ),
                        )
                    else:
                        # the trader (2026-10-24, BNB): "the forming trades and drawing are not accurate": the row kept the
                        # position of the swing point it first waited for (717.21) while its trigger line followed the newer one
                        # (719.09, as TradingView's candles have it). The position stays as shown while the trigger stays; when the
                        # turn it waits for moves to a newer swing point, the position is the new trigger's, said on the row.
                        trig = lambda p: p.get("need5") or p.get("need15")  # noqa: E731
                        wt, xt = trig(wp), trig(xp)
                        if (
                            wt
                            and xt
                            and abs(float(xt) - float(wt)) > 1e-9 * abs(float(wt))
                            and xp.get("entry")
                        ):
                            x = dict(
                                x,
                                plan=dict(
                                    xp,
                                    movedFrom=wp.get("entry"),
                                    movedAt=_now(),
                                    triggerFrom=wt,
                                ),
                            )
                        else:
                            x = dict(
                                x,
                                plan=dict(
                                    xp,
                                    **{
                                        k: wp[k]
                                        for k in (
                                            "entry",
                                            "stop",
                                            "target",
                                            "key",
                                            "movedFrom",
                                            "movedAt",
                                            "triggerFrom",
                                        )
                                        if k in wp
                                    },
                                ),
                            )
            # the trader: "forming a trade, it should not be redrawing every time now and then": a trade once shown keeps
            # its entry, stop and target; a run that reads them otherwise is written down as moved, never shown
            if source == "live" and was.get("entry") and x.get("entry"):
                moved = [
                    k
                    for k in ("entry", "stop", "target")
                    if was.get(k) is not None
                    and x.get(k) is not None
                    and abs(float(was[k]) - float(x[k]))
                    > 1e-9 * max(1.0, abs(float(was[k])))
                ]
                if moved:
                    guards.append(
                        {
                            "id": x["id"],
                            "coin": x.get("coin"),
                            "side": x.get("side"),
                            "family": _family(x.get("setup")),
                            "kind": "moved",
                            "t": _now(),
                            "text": "A run read its "
                            + " and ".join(moved)
                            + " otherwise: the trade keeps the ones it was shown with",
                        }
                    )
                    x = dict(x, **{k: was[k] for k in ("entry", "stop", "target")})
            if (
                source == "live" and (x.get("result") or {}).get("exit") == "time"
            ):  # the engine's 36 hours end nothing forward
                x = dict(x, result=None, live=dict(x.get("live") or {}, state="active"))
            # a trade the server already ended stays ended (the detector may have read candles the keeper had not caught
            # up yet, after the computer slept)
            if (was.get("result") or {}).get("exit") and not (
                x.get("result") or {}
            ).get("exit"):
                x = dict(
                    x,
                    result=was["result"],
                    live=was.get("live"),
                    settledBy=was.get("settledBy"),
                )
            if was.get("keptOut"):  # taken out of review by the trader, it stays out
                x = dict(x, keptOut=True)
            # the exit the server put on its 1m minute stays there (the detector stamps the 5m candle's open)
            wr, xr = was.get("result") or {}, x.get("result") or {}
            if wr.get("minute") and wr.get("exit") == xr.get("exit"):
                x = dict(x, result=wr)
            if was.get("formingSince") and not x.get("formingSince"):
                x = dict(x, formingSince=was["formingSince"])
            found_at = was.get("foundAt") or _now()
            # a trade first shown more than one run after its order says so (after the computer slept the detector
            # catches up, and that is honest only when it is said): the minutes late, on the trade and in the day's log
            if (
                source == "live"
                and x.get("entry")
                and not was
                and isinstance(x.get("orderAt"), (int, float))
                and found_at - x["orderAt"] > SHOWN_LATE_MS
            ):
                late = int((found_at - x["orderAt"]) // 60000)
                x = dict(x, shownLate=late)
                guards.append(
                    {
                        "id": x["id"],
                        "coin": x.get("coin"),
                        "side": x.get("side"),
                        "family": _family(x.get("setup")),
                        "kind": "late",
                        "t": found_at,
                        "text": f"Shown {late} minutes after its entry",
                    }
                )
            elif was.get("shownLate") and not x.get("shownLate"):
                x = dict(x, shownLate=was["shownLate"])
            out.append(dict(x, foundAt=found_at))
            added += 0 if x["id"] in old else 1
        _write_backtest_trades(reviews_dir, out)
        if source == "live":
            _log_moments(reviews_dir, old, out, guards)
    # the trader (2026-10-20): "losing trades going directly to review, that should be removed, I will choose what I
    # review": nothing goes to Reviews by itself; NEXUS_AUTO_TAKE=1 brings it back
    auto = 0
    if source == "live" and os.environ.get("NEXUS_AUTO_TAKE") == "1":
        for x in out:
            r = (x.get("result") or {}).get("R")
            if (
                x.get("source")
                == "live"  # the forward test only: a backtest loss waits for the trader's button
                and x.get("status") == "new"
                and not x.get("keptOut")
                and x.get("entry")
                and isinstance(r, (int, float))
                and r < 0
            ):
                if _take_quietly(reviews_dir, x["id"]):
                    auto += 1
    return {"trades": len(out), "added": added, "kept": len(kept), "toReview": auto}


def _set_backtest_trade(reviews_dir, fid, fn):
    with _lock:
        items = backtest_trades(reviews_dir)
        for i, x in enumerate(items):
            if x.get("id") == fid:
                items[i] = fn(dict(x))
                _write_backtest_trades(reviews_dir, items)
                return items[i]
    raise StoreError("unknown backtest trade")


EXPIRED_KEEP_MS = 2 * 3600 * 1000


def _family(setup):
    s = str(setup or "")
    for tail in (" (forming)", " (near)"):
        s = s[: -len(tail)] if s.endswith(tail) else s
    return s.split(", ")[0]


_TRADER_KEYS = (
    "status",
    "tradeId",
    "takenAt",
    "autoTaken",
    "why",
    "dismissedAt",
    "keptOut",
)


_TICKS = {}
TICK_DAYS = 30


def coin_tick(coin, minutes, before):
    """The coin's tick for the strict player: the smallest price step of its 1m candles over the 30 days before `before`
    (position_result.tick_of_rows). Kept per coin once it is read from a full month."""
    if coin in _TICKS:
        return _TICKS[coin]
    rows = minutes(coin, int(before) - TICK_DAYS * 86400000, int(before)) or []
    tick = position_result.tick_of_rows(rows)
    if tick and len(rows) >= TICK_DAYS * 1440 // 2:
        _TICKS[coin] = tick
    return tick


def outcome_from_minutes(f, rows, now, tick=None, holes=None):
    """Task 2.10: how a system trade went, played by the strict player of the backtest (position_result.play_strict), on the 1m
    candles [[t, o, h, l, c, v], ...] from its order. A trade in at its order (live state "active") is a market entry, filled
    at the open of the order's minute. An order that waits (live state "entry") is a limit, filled at the first minute that
    trades through it. The stop counts on a touch and fills at the worse of the stop and the minute's open, the target on a
    trade through by one tick, a minute reaching both counts the stop. A minute the store has no candle for (holes, or
    rows.holes) is never read as a quiet market: the trade waits there. no time exit. tick: the coin's tick, else read
    from the rows. Returns {exit, at, R, filledAt}: exit None while a filled trade runs, "no trade" when the fill is already
    beyond its stop or target, None while the order waits."""
    side, entry, stop, target = (
        f.get("side"),
        f.get("entry"),
        f.get("stop"),
        f.get("target"),
    )
    if not (entry and stop and target) or side not in (1, -1):
        return None
    start = int(f["orderAt"])
    market = (f.get("live") or {}).get("state") != "entry"
    holes = list(getattr(rows, "holes", ()) if holes is None else holes)
    tick = tick or position_result.tick_of_rows(rows)
    if not tick:
        return None
    got = position_result.play_strict(
        rows, side, start, entry, stop, target, market, holes, tick, None
    )
    filled = None
    for r in rows:
        if r[0] < start:
            continue
        if market or ((r[3] < entry) if side == 1 else (r[2] > entry)):
            filled = int(r[0])
            break
    if got["exit"] in ("stop", "target"):
        return {
            "exit": got["exit"],
            "at": int(got["at"]),
            "R": got["R"],
            "filledAt": filled,
        }
    if got["exit"] == "no trade":
        return {
            "exit": "no trade",
            "at": filled,
            "R": None,
            "why": got["why"],
            "filledAt": filled,
        }
    if got["exit"] == "open" or (
        got["exit"] == "unknown" and filled is not None and filled < got["from"]
    ):
        return {"exit": None, "filledAt": filled}
    return None


def place_exits(reviews_dir, minutes, now=None, limit=50):
    """A forward trade the detector ended carries the open of the 5m candle its exit fell in (16:00 for a target touched
    at 16:02): the exit is put on its 1m minute, once, when the minutes agree on the exit. A trade a time exit closed (the
    engine's 36 hours) opens again and runs to its stop or target. Returns the ids changed."""
    now = int(time.time() * 1000) if now is None else now
    todo = [
        x
        for x in backtest_trades(reviews_dir)
        if x.get("source") == "live"
        and x.get("entry")
        and (x.get("result") or {}).get("exit")
        and not (x.get("result") or {}).get("minute")
    ][:limit]
    got = {}
    for x in todo:
        r = x["result"]
        try:
            to = (
                now
                if r["exit"] == "time"
                else min(now, int(r.get("at") or now) + 15 * 60000)
            )
            rows = minutes(x["coin"], int(x["orderAt"]), to)
        except Exception:  # noqa: BLE001
            continue
        live = dict(
            x.get("live") or {}, state="active"
        )  # the setups enter at the confirmation close: filled at the order
        g = outcome_from_minutes(
            dict(x, live=live),
            rows or [],
            now,
            coin_tick(x["coin"], minutes, int(x["orderAt"])),
        )
        if r["exit"] == "time":
            got[x["id"]] = (
                {"reopen": True}
                if not (g and g["exit"])
                else {
                    "result": {
                        "exit": g["exit"],
                        "R": g["R"],
                        "at": g["at"],
                        "minute": True,
                    }
                }
            )
        elif g and g["exit"] == r["exit"]:
            got[x["id"]] = {"result": dict(r, at=g["at"], at5=r.get("at"), minute=True)}
        else:
            got[x["id"]] = {
                "result": dict(r, minute=True, unchecked=True)
            }  # the minutes say otherwise or are missing: kept, said
    if not got:
        return []
    with _lock:
        items = backtest_trades(reviews_dir)
        for i, x in enumerate(items):
            g = got.get(x["id"])
            if not g:
                continue
            if g.get("reopen"):
                items[i] = dict(
                    x, result=None, live=dict(x.get("live") or {}, state="active")
                )
            else:
                items[i] = dict(
                    x,
                    result=g["result"],
                    live=dict(x.get("live") or {}, state="closed"),
                )
        _write_backtest_trades(reviews_dir, items)
    return list(got)


def settle_live(reviews_dir, minutes, now=None):
    """The trader: "it shows trades that already closed as still in trade": the server ends every open forward trade itself
    from the stored 1m candles (minutes(coin, from, to) -> rows), whatever the detector last said and however old the trade
    is (the detector reads only its window). A loss goes to review as at import. Returns the trades ended."""
    now = int(time.time() * 1000) if now is None else now
    opened = [
        x
        for x in backtest_trades(reviews_dir)
        if x.get("source") == "live"
        and x.get("entry")
        and not (x.get("result") or {}).get("exit")
        and (x.get("live") or {}).get("state") in ("entry", "active")
    ]
    ended = {}
    for x in opened:
        try:
            rows = minutes(
                x["coin"], int(x["orderAt"]), now
            )  # no time exit, every minute to now
        except Exception:  # noqa: BLE001 - a coin whose candles cannot be read waits for the next round
            continue
        got = outcome_from_minutes(
            x, rows or [], now, coin_tick(x["coin"], minutes, int(x["orderAt"]))
        )
        waits = (x.get("live") or {}).get("state") == "entry"
        if got and (got["exit"] or waits):  # ended, or a waiting order that filled
            ended[x["id"]] = got
    if not ended:
        return []
    with _lock:
        items = backtest_trades(reviews_dir)
        for i, x in enumerate(items):
            g = ended.get(x["id"])
            if not g or (x.get("result") or {}).get("exit"):
                continue
            if g["exit"]:
                items[i] = dict(
                    x,
                    result={"exit": g["exit"], "R": g["R"], "at": g["at"]},
                    live=dict(x.get("live") or {}, state="closed"),
                    settledBy="server",
                )
            else:  # the order filled: in the trade since its fill
                items[i] = dict(
                    x,
                    live=dict(x.get("live") or {}, state="active", since=g["filledAt"]),
                )
        _write_backtest_trades(reviews_dir, items)
    for fid, g in ended.items():
        x = next((f for f in backtest_trades(reviews_dir) if f["id"] == fid), None)
        if (
            g["exit"]
            and x
            and x.get("status") == "new"
            and not x.get("keptOut")
            and g["R"] is not None
            and g["R"] < 0
            and os.environ.get("NEXUS_AUTO_TAKE") == "1"  # off, the trader chooses
        ):
            _take_quietly(reviews_dir, fid)
    return [fid for fid, g in ended.items() if g["exit"]]


def _review_name(setup, n=120):
    s = str(setup or "").strip()
    if len(s) <= n:
        return s
    cut = s[:n].rsplit(", ", 1)[0]
    return cut if len(cut) >= 20 else s[:n]


def _take_quietly(reviews_dir, fid):
    """A forward loss to review; one that cannot be taken never stops the import or the settling."""
    try:
        take_backtest_trade(reviews_dir, fid, auto=True)
        return True
    except Exception as e:  # noqa: BLE001 - logged by the caller's next run, the trade stays in Forward
        logging.getLogger("nexus").warning(
            f"a forward loss could not go to review: {str(e)[:200]}"
        )
        return False


def untake_backtest_trade(reviews_dir, fid):
    """The trader: "I want to be able to remove it from review as well, and not delete the trade itself": the review copy
    goes to the bin (Restore brings it back), the system's trade stays in Forward or Backtest, ready to be added again, and a
    loss taken out is not sent back to review by itself."""
    x = next((f for f in backtest_trades(reviews_dir) if f.get("id") == fid), None)
    if x is None:
        raise StoreError("unknown backtest trade")
    if x.get("tradeId"):
        try:
            delete(reviews_dir, x["tradeId"])
        except StoreError:
            pass  # the review was gone already
    return _set_backtest_trade(
        reviews_dir,
        fid,
        lambda f: dict(
            {
                k: v
                for k, v in f.items()
                if k not in ("tradeId", "takenAt", "autoTaken")
            },
            status="new",
            keptOut=True,
        ),
    )


def take_backtest_trade(reviews_dir, fid, auto=False):
    """The trader takes a backtest trade to the review: a new trade of their own at its position, named as its setup, waiting for Go. The backtest trade remembers the trade."""
    x = next((f for f in backtest_trades(reviews_dir) if f.get("id") == fid), None)
    if x is None:
        raise StoreError("unknown backtest trade")
    if x.get("status") == "taken" and x.get("tradeId"):
        return x, get(reviews_dir, x["tradeId"])
    trade = create(
        reviews_dir,
        {
            "coin": x["coin"],
            "tf": x["tf"],
            "side": x["side"],
            "entryTime": x["orderAt"],
            "entry": x["entry"],
            "stop": x["stop"],
            "target": x["target"],
            # a review's name holds 120 characters, a setup's name up to 300 (its conditions): the family, then as much of
            # the rest as fits (a long name made every import fail from 2026-10-18 22:06 on)
            "name": _family(x.get("setup") or "")
            or _review_name(
                x.get("setup") or ""
            ),  # the family, one name for every variant
        },
    )
    done = _set_backtest_trade(
        reviews_dir,
        fid,
        lambda f: dict(
            f,
            status="taken",
            tradeId=trade["id"],
            takenAt=_now(),
            **({"autoTaken": True} if auto else {}),
        ),
    )
    return done, trade


def dismiss_backtest_trade(reviews_dir, fid, why):
    """Not the trader's setup, with the reason in their words (what the finder must learn)."""
    why = _text(why or "", 400).strip()
    if not why:
        raise StoreError("say why it is not your setup")
    return _set_backtest_trade(
        reviews_dir,
        fid,
        lambda f: dict(f, status="not mine", why=why, dismissedAt=_now()),
    )


def reopen_backtest_trade(reviews_dir, fid):
    return _set_backtest_trade(
        reviews_dir,
        fid,
        lambda f: {
            k: v
            for k, v in dict(f, status="new").items()
            if k not in ("why", "dismissedAt")
        },
    )


# the trader: "a reset button in settings where it deletes all forward tests and reviews and the deleted trades ... and
# delete accounts ... So it only keeps the system with its setups and families": the forward test (the live rows), every review
# and the bin, the day's logs and what was notified go, each file copied whole into `backup_dir` first. The backtest rows,
# the setups, the families, the common ground and the trader's hand journal stay.
FRESH_FILES = (
    "backtest-trades.json",
    "trades.json",
    "trades-log.jsonl",
    "live-moments.jsonl",
    "detector-runs.jsonl",
    "notified.json",
    "system-notes.json",
)


def start_fresh(reviews_dir, backup_dir):
    import shutil

    with _lock:
        os.makedirs(backup_dir, exist_ok=True)
        for name in FRESH_FILES:
            src = os.path.join(reviews_dir, name)
            if os.path.exists(src):
                shutil.copy2(src, os.path.join(backup_dir, name))
        old = backtest_trades(reviews_dir)
        kept = [x for x in old if x.get("source") != "live"]
        _write_backtest_trades(reviews_dir, kept)
        path, log = _paths(reviews_dir)
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump([], f)
        replace_file(tmp, path)
        for name in FRESH_FILES[2:]:
            try:
                os.remove(os.path.join(reviews_dir, name))
            except FileNotFoundError:
                pass
        return {"forward": len(old) - len(kept), "kept": len(kept)}
