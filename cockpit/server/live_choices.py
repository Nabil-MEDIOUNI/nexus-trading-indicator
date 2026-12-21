"""The trader's call on each Live alert: take or skip, a named reason and a few words, kept with the alert's facts and the
setup's record as they stood when he chose. Then his calls scored in R against the setup's whole list once the trades play.

The trader, 20 Dec 2026: "When you say no, the no is back tested. When you say yes, it is also back tested." He places every
order himself. The platform keeps his yes and his no and scores them as it scores the system's own trades, so his
discretion and his bias can be told apart (autolab/notes/discretion-1.md, trap 7).

A call only reads the detector's rows (the scout's list). It never changes a row, the account or what the detector does.
The file is his data: data/reviews/live-choices.json, never in git."""

import json
import math
import os
import threading

import clock

import reviews_files
import reviews_replies
import setup_stats
import setup_trades
import shared
from http_utils import HttpError

FILE_NAME = "live-choices.json"
NOTE_MAX = 200
# a row he can still call: near its level, setting up, or its order waiting. Once it is in trade the call is late
OPEN_STATES = ("near", "forming", "entry")
# the named reasons, one short label each. They are his words for his calls, never a rule of the platform
REASONS = {
    "take": ["Clean setup", "Level holds", "With the trend", "Other"],
    "skip": [
        "News ahead",
        "Against the trend",
        "Level in the way",
        "Too late",
        "Already in a trade",
        "Other",
    ],
}
_lock = threading.Lock()


def _path():
    return os.path.join(shared.REVIEWS_DIR, FILE_NAME)


def load():
    items = shared.read_json_file(_path(), [])
    return items if isinstance(items, list) else []


def _write(items):
    path = _path()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(items, f, indent=1)
    reviews_files.replace_file(tmp, path)


def _num(v):
    return v if shared._is_number(v) else None


def _r_of(f):
    r = (f.get("result") or {}).get("R")
    return r if shared._is_number(r) else None


def _family(f):
    return setup_trades.setup_family(f.get("setup"))


def _alert_at(f):
    return f.get("touchAt") or f.get("orderAt") or 0


def _facts(f):
    """What the alert said at the moment: the setup, the coin, the side, its step, the level, the position, the time."""
    plan = f.get("plan") if isinstance(f.get("plan"), dict) else {}
    live = f.get("live") if isinstance(f.get("live"), dict) else {}

    def pos(k):
        v = _num(f.get(k))
        return v if v and v > 0 else (_num(plan.get(k)) or None)

    return {
        "setup": str(f.get("setup") or ""),
        "family": _family(f),
        "coin": f.get("coin"),
        "side": f.get("side"),
        "kz": f.get("kz"),
        "state": live.get("state"),
        "level": _num(plan.get("level")),
        "entry": pos("entry"),
        "stop": pos("stop"),
        "target": pos("target"),
        "alertAt": _alert_at(f) or None,
    }


def record(trades, f):
    """The setup's own backtest record: its trades by the setup's key when the backtest holds them, else its family's. The
    count, how many won, the mean R and the range the mean stands in 90 times in 100 (a normal reading of the spread), and
    the forward test's count and mean beside it. One trade counted once (variants on the same entry folded), a trade shown
    with a stop it did not have left out (setup_stats)."""
    key = setup_trades.backtest_trade_key(f)
    fam = _family(f)
    by_key = [
        x
        for x in trades
        if x.get("source") == "backtest"
        and key
        and setup_stats.setup_key(x) == key
        and setup_stats._closed(x)
    ]
    by = "setup" if by_key else "family"

    def mine(x, part):
        if x.get("source") != part or not setup_stats._closed(x):
            return False
        return setup_stats.setup_key(x) == key if by == "setup" else _family(x) == fam

    def part_of(src):
        seen, rs = set(), []
        for x in trades:
            if not mine(x, src):
                continue
            k = (x.get("coin"), x.get("side"), x.get("orderAt"), x.get("entry"))
            if k in seen:
                continue
            seen.add(k)
            rs.append(float(x["result"]["R"]))
        return rs

    def sums(rs):
        n = len(rs)
        if not n:
            return {"n": 0, "won": 0, "meanR": None, "lowR": None, "highR": None}
        mean = sum(rs) / n
        if n > 1:
            sd = math.sqrt(sum((r - mean) ** 2 for r in rs) / (n - 1))
            half = 1.645 * sd / math.sqrt(n)
            low, high = round(mean - half, 3), round(mean + half, 3)
        else:
            low = high = None  # one trade has no spread
        return {
            "n": n,
            "won": sum(1 for r in rs if r > 0),
            "meanR": round(mean, 3),
            "lowR": low,
            "highR": high,
        }

    return {
        "by": by,
        "name": key if by == "setup" else fam,
        "family": fam,
        "backtest": sums(part_of("backtest")),
        "forward": sums(part_of("live")),
    }


def _trades():
    return setup_trades.visible_backtest_trades()


def _filled(f):
    """The order filled: the trade runs or ran (a stop or limit order still waiting is not filled)."""
    st = (f.get("live") or {}).get("state")
    return _r_of(f) is not None or st in ("active", "closed")


def proposed_ids(trades=None):
    """The trades the bodyguard proposes to the account now: the ones it plays (entered) and the ones it marks next."""
    import accounts_api  # the account reads this module: imported here, not at the top

    trades = _trades() if trades is None else trades
    live = [x for x in trades if x.get("source") == "live"]
    return accounts_api.proposals_of(live)


def proposed_accounts(trades=None):
    """{id: the account ("k.n")} of each trade the bodyguard proposes now: a take is confirmed for that account."""
    import accounts_api  # the account reads this module: imported here, not at the top

    trades = _trades() if trades is None else trades
    live = [x for x in trades if x.get("source") == "live"]
    return accounts_api.proposal_accounts(live)


def confirmed_accounts(items=None):
    """{id: the account he confirmed it for} of his takes not cancelled. A take from before several accounts names
    none: the book places it as it would any trade."""
    items = load() if items is None else items
    return {
        x.get("id"): x.get("account")
        for x in items
        if x.get("choice") == "take" and not x.get("cancelledAt")
    }


def _slots():
    import accounts_api

    return accounts_api.book_slots()


def confirmed_ids(items=None):
    """The trades he confirmed he took: a take not cancelled. Only these count in his accounts."""
    items = load() if items is None else items
    return {
        x.get("id")
        for x in items
        if x.get("choice") == "take" and not x.get("cancelledAt")
    }


def warning_of(f, now=None):
    """Why an order he confirmed is no longer valid, or None: the setup ended without a trade, or a stop order not filled
    by its cancel time. A filled trade never gets one: it runs to its stop or its target."""
    if f is None or _filled(f):
        return None
    t = clock.now_ms() if now is None else int(now)
    live = f.get("live") or {}
    if live.get("state") == "expired":
        why = str(live.get("why") or "").strip()
        return f"The setup ended without a trade{': ' + why if why else ''}. Cancel your order."
    exp = f.get("expiresAt")
    if f.get("stopEntry") is True and shared._is_number(exp) and exp <= t:
        return "The stop order was not filled by its cancel time. Cancel your order."
    return None


def choose(body, now=None):
    """His choice on one alert: {id, choice: take or skip, reason, note}. A take is his word that he placed the order the
    bodyguard proposed: only a proposed trade can be taken, and from then on it counts in his accounts. It can come late,
    after the fill, never after the trade ended. A skip is made while the alert is still open. The facts and the record
    come from the server's own rows, never from the page. The same choice sent twice is kept once. A changed choice
    replaces the first while the order has not filled, the first kept under "was". After the fill a confirmed take stays."""
    if not isinstance(body, dict):
        raise HttpError(400, "bad_request", "A choice is an object.")
    tid, choice = body.get("id"), body.get("choice")
    if not isinstance(tid, str) or not tid:
        raise HttpError(400, "bad_request", "Say which alert.")
    if choice not in REASONS:
        raise HttpError(400, "bad_request", "A choice is take or skip.")
    reason = body.get("reason")
    if reason not in REASONS[choice]:
        raise HttpError(400, "bad_request", "Pick one of the reasons.")
    note = reviews_replies.plain_text(
        reviews_files._text(body.get("note") or "", NOTE_MAX)
    ).strip()
    trades = _trades()
    f = next(
        (x for x in trades if x.get("id") == tid and x.get("source") == "live"), None
    )
    if f is None:
        raise HttpError(404, "not_found", "No such alert on Live.")
    state = (f.get("live") or {}).get("state")
    if _r_of(f) is not None or state in ("closed", "expired"):
        raise HttpError(
            409,
            "too_late",
            "This trade has ended. A choice is made before it ends.",
        )
    if choice == "skip" and state not in OPEN_STATES:
        raise HttpError(
            409,
            "too_late",
            "This order has filled. A skip is made while the alert sets up or its order waits.",
        )
    acct = None
    if choice == "take":
        props = proposed_accounts(trades)
        if tid not in props:
            raise HttpError(
                409,
                "not_proposed",
                "The bodyguard did not propose this trade, so it cannot be taken.",
            )
        acct = body.get("account")
        if acct is None and _slots() > 1:
            raise HttpError(400, "bad_request", "Say which account you took it on.")
        if acct is None:
            acct = props[tid]
        elif acct != props[tid]:
            raise HttpError(
                409,
                "not_this_account",
                f"The bodyguard proposed this trade to account {props[tid]}, not {acct}.",
            )
    t = clock.now_ms() if now is None else int(now)
    with _lock:
        items = load()
        old = next((x for x in items if x.get("id") == tid), None)
        if (
            old is not None
            and (old["choice"], old["reason"], old.get("note"), old.get("account"))
            == (
                choice,
                reason,
                note,
                acct,
            )
            and not old.get("cancelledAt")
        ):
            return old  # a double click: kept once
        if old is not None and _filled(f):
            raise HttpError(
                409,
                "filled",
                "This order has filled. Your choice on it stays as it was.",
            )
        if old is not None and old.get("cancelledAt"):
            raise HttpError(
                409, "cancelled", "You cancelled this order. Its choice stays."
            )
        item = {
            "id": tid,
            "choice": choice,
            "reason": reason,
            "note": note,
            "at": t,
            "late": choice == "take" and _filled(f),  # confirmed after the fill
            "account": acct,  # the account he took it on (a take), None for a skip
            "facts": _facts(f),
            "record": record(trades, f),
        }
        if old is not None:
            item["was"] = list(old.get("was") or []) + [
                {k: old.get(k) for k in ("choice", "reason", "note", "at")}
            ]
            items = [x for x in items if x.get("id") != tid]
        items.append(item)
        _write(items)
    return item


def cancel(body, now=None):
    """His word that he cancelled an order he had confirmed: {id}. Only after the platform warned him (warning_of), never
    for a filled trade. The take stays in the record with the cancel and its reason, and leaves his accounts."""
    tid = body.get("id") if isinstance(body, dict) else None
    if not isinstance(tid, str) or not tid:
        raise HttpError(400, "bad_request", "Say which order.")
    t = clock.now_ms() if now is None else int(now)
    f = next(
        (x for x in _trades() if x.get("id") == tid and x.get("source") == "live"),
        None,
    )
    with _lock:
        items = load()
        old = next((x for x in items if x.get("id") == tid), None)
        if old is None or old.get("choice") != "take":
            raise HttpError(
                409, "not_taken", "Only an order you confirmed can be cancelled."
            )
        acct = body.get("account")
        if acct is None and _slots() > 1:
            raise HttpError(
                400, "bad_request", "Say which account you cancelled it on."
            )
        if acct is not None and old.get("account") and acct != old["account"]:
            raise HttpError(
                409,
                "not_this_account",
                f"You confirmed this order on account {old['account']}, not {acct}.",
            )
        if old.get("cancelledAt"):
            return old  # a double click: kept once
        if f is not None and _filled(f):
            raise HttpError(
                409,
                "filled",
                "This order has filled. A running trade runs to its stop or its target.",
            )
        why = warning_of(f, t) if f is not None else "The alert left Live."
        if not why:
            raise HttpError(
                409,
                "still_valid",
                "No reason to cancel is known. The order still stands.",
            )
        old = dict(old, cancelledAt=t, cancelWhy=why)
        items = [old if x.get("id") == tid else x for x in items]
        _write(items)
    return old


def to_cancel(trades=None, items=None, now=None):
    """The orders he confirmed that the platform warns him to cancel, each with why."""
    trades = _trades() if trades is None else trades
    items = load() if items is None else items
    by_id = {x.get("id"): x for x in trades if x.get("source") == "live"}
    out = []
    for c in items:
        if c.get("choice") != "take" or c.get("cancelledAt"):
            continue
        why = warning_of(by_id.get(c["id"]), now)
        if why:
            out.append(
                {
                    "id": c["id"],
                    "account": c.get("account"),
                    "facts": c.get("facts"),
                    "why": why,
                }
            )
    return out


def _list_key(f):
    """One take of a family once: its variants see the same coin, side and moment (as Live shows it once)."""
    return (_family(f), f.get("coin"), f.get("side"), _alert_at(f))


def _group(rows):
    played = [r for r in rows if r["R"] is not None]
    total = sum(r["R"] for r in played)
    return {
        "n": len(rows),
        "entered": sum(1 for r in rows if r["entered"]),
        "played": len(played),
        "won": sum(1 for r in played if r["R"] > 0),
        "R": round(total, 2),
        "meanR": round(total / len(played), 3) if played else None,
    }


def score(trades=None, items=None):
    """His calls against the setup's list, in R. The list is every alert of the families he called, from his first call's
    alert on, each take once. Each alert is taken, skipped or not called. A trade's R is the scout's own (play_strict), read
    once it closed. An alert that never entered has no R and is counted apart."""
    trades = _trades() if trades is None else trades
    items = load() if items is None else items
    by_id = {x.get("id"): x for x in trades if x.get("source") == "live"}
    calls = []
    for c in items:
        f = by_id.get(c.get("id"))
        st = ((f or {}).get("live") or {}).get("state")
        r = _r_of(f) if f else None
        entered = bool(f and _num(f.get("entry")) and f["entry"] > 0)
        calls.append(
            dict(
                c,
                outcome={
                    "R": r,
                    "entered": entered,
                    "state": st,
                    "ended": r is not None or st in ("expired", "closed"),
                    "known": f is not None,
                },
            )
        )
    if not calls:
        return {"calls": [], "groups": None, "since": None}
    fams = {c["facts"].get("family") for c in calls}
    since = min(c["facts"].get("alertAt") or c["at"] for c in calls)
    call_key = {}
    for c in calls:
        f = by_id.get(c["id"])
        if f is not None:
            call_key[_list_key(f)] = "cancel" if c.get("cancelledAt") else c["choice"]
    seen, rows = set(), []
    for f in sorted(by_id.values(), key=lambda x: (_alert_at(x), str(x.get("id")))):
        if _family(f) not in fams or _alert_at(f) < since:
            continue
        k = _list_key(f)
        if k in seen:
            continue
        seen.add(k)
        rows.append(
            {
                "call": call_key.get(k),
                "R": _r_of(f),
                "entered": bool(_num(f.get("entry")) and f["entry"] > 0),
            }
        )
    return {
        "calls": sorted(calls, key=lambda c: -c["at"]),
        "since": since,
        "groups": {
            "taken": _group([r for r in rows if r["call"] == "take"]),
            "skipped": _group([r for r in rows if r["call"] == "skip"]),
            "cancelled": _group([r for r in rows if r["call"] == "cancel"]),
            "unchosen": _group([r for r in rows if r["call"] is None]),
            "all": _group(rows),
        },
    }


def record_of(tid):
    """GET /api/live/choices/record?id=: the record shown on one alert before he calls it."""
    trades = _trades()
    f = next(
        (x for x in trades if x.get("id") == tid and x.get("source") == "live"), None
    )
    if f is None:
        raise HttpError(404, "not_found", "No such alert on Live.")
    props = proposed_accounts(trades)
    return {
        "id": tid,
        "facts": _facts(f),
        "record": record(trades, f),
        # a take is offered only for a trade the bodyguard proposes, a skip only while it is open
        "proposed": tid in props,
        # the account it is proposed to ("k.n"): a take names it
        "account": props.get(tid),
        "filled": _filled(f),
    }


def answer():
    """GET /api/live/choices: the reasons, every call with how it played, and the score."""
    return dict(score(), reasons=REASONS, toCancel=to_cancel())
