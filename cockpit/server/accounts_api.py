"""The Accounts page: the trader's book played from the forward trades (trader_book.py is the player), every
account it played, and a fresh start."""

import logging
import os
import pickle
import shutil
import time

import clock

import live_guard
import trader_book
import live_choices
import live_shown
import reviews_store
import backtest_store
import shared
import settings_store
import reviews_api
import reviews_replies
import setup_trades
import statistics_api
from http_utils import HttpError

log = logging.getLogger("nexus")


def book_config():
    """The account's numbers from the settings: the risk a trade, the firm's target, floor and daily loss limit."""
    st = settings_store.load_settings()
    a = st.get("account") or {}
    return {
        "riskPct": float(st.get("riskPct") or trader_book.DEFAULTS["riskPct"]),
        "floorPct": -float(a.get("floorPct") or 6),
        "targetPct": float(a.get("passPct") or 10),
        "dayLossPct": float(a.get("dayLossPct") or 3),
    }


def book_slots():
    """How many accounts he runs at once, from his settings (1 when not set)."""
    a = settings_store.load_settings().get("account") or {}
    v = a.get("count")
    return int(v) if shared._is_number(v) and 1 <= v <= 20 else 1


def book_start(now_ms):
    """The evaluation's first minute: the trader's day, else the book's first day (written then, so the path never resets)."""
    a = settings_store.load_settings().get("account") or {}
    if isinstance(a.get("startAt"), (int, float)):
        return int(a["startAt"])
    day = trader_book.day_start(now_ms)  # the day starts at midnight Berlin time
    try:
        settings_store.set_settings({"account": {"startAt": int(day)}})
    except HttpError:
        pass
    return int(day)


def book_of(items, now_ms=None, confirmed=None, shown=None):
    """The account over the live trades: the marks, the state and every account.

    The bodyguard (his `guard` setting, live_guard.py) chooses what it proposes. The trader, 20 Dec 2026: "a trade only
    counted when confirmed manually so we can track real trades i took". His accounts, their passes and their fails play
    only the trades he confirmed (live_choices.py), and the bodyguard judges each proposal against them. A trade it
    proposed and he did not confirm is marked "proposed" (entered) or "next" (forming), shown and never counted. A trade
    Live never showed him as "next" is never proposed after the fact (live_shown.py), so a replay after a restart counts
    nothing he was never shown. It only reads the detector's rows and never writes to them.

    Several accounts at once (his rule 13, `account.count` in his settings): each proposal names the account it goes to,
    and a trade he confirmed plays on the account he confirmed it for.

    confirmed, shown: the ids (or {id: account}), else his files'. With neither given and no now_ms (the present), the
    trades marked "next" now are written to the shown file."""
    present = now_ms is None and shown is None
    now_ms = now_ms or clock.now_ms()
    live = [f for f in items if f.get("source") == "live" and not f.get("archived")]
    key = _book_key(live, now_ms) if present and confirmed is None else None
    hit = _book_kept.get("book")
    if key is not None and hit and hit[0] == key:
        return pickle.loads(hit[1])
    out = _book_of(live, now_ms, confirmed, shown, present)
    if key is not None:
        # kept only when its files stood still while it was played. The shown file it wrote itself is read again
        after = _book_key(live, now_ms)
        if after[:2] + after[3:] == key[:2] + key[3:]:
            _book_kept["book"] = (after, pickle.dumps(out, pickle.HIGHEST_PROTOCOL))
    return out


# The present book is played by every Live and Accounts read and by each take: it is kept until one of its files changes
# (the rows, his choices, the trades Live showed, his settings) or the minute turns. Every caller gets its own copy.
_book_kept = {}


def _stamp(path):
    try:
        st = os.stat(path)
    except OSError:
        return None
    return (st.st_mtime_ns, st.st_size, st.st_ino)


def _book_key(live, now_ms):
    """What the present book is built on: its files' stamps, the minute and the rows it was given (their id and state)."""
    return (
        _stamp(backtest_store._backtest_trades_path(shared.REVIEWS_DIR)),
        _stamp(live_choices._path()),
        _stamp(live_shown._path()),
        _stamp(settings_store.SETTINGS_FILE),
        int(now_ms) // 60000,
        hash(
            tuple(
                (
                    f.get("id"),
                    (f.get("live") or {}).get("state"),
                    f.get("entry"),
                    (f.get("result") or {}).get("R"),
                    str(f.get("plan")),
                )
                for f in live
            )
        ),
    )


def _book_of(live, now_ms, confirmed, shown, present):
    if confirmed is None:
        ids = live_choices.confirmed_accounts()
    elif isinstance(confirmed, dict):
        ids = dict(confirmed)
    else:
        ids = set(confirmed)
    seen = live_shown.ids() if shown is None else set(shown)
    bk = live_guard.play_confirmed(
        live,
        book_config(),
        settings_store.load_settings().get("guard"),
        confirmed=ids,
        shown=seen,
        now=now_ms,
        start=book_start(now_ms),
        slots=book_slots(),
    )
    marks = bk["marks"]
    for k in ids:
        if k in marks:
            marks[k]["confirmed"] = True
    for v in marks.values():
        if v.get("book") == "left" and v.get("why") in live_guard.WHY:
            # why the bodyguard leaves it out, in words the page shows as they are
            v["whyText"] = reviews_replies.plain_text(live_guard.WHY[v["why"]])
    # the proposals he skipped, with his own reason from his calls: shown as his skip, never as the bodyguard's reason
    for c in live_choices.load():
        v = marks.get(c.get("id"))
        if (
            c.get("choice") != "skip"
            or not v
            or v.get("book") not in ("next", "proposed")
        ):
            continue
        reason, note = str(c.get("reason") or ""), str(c.get("note") or "").strip()
        v["skipped"] = {"reason": reason, "note": note, "at": c.get("at")}
        v["skipText"] = reviews_replies.plain_text(
            f"Your skip: {reason}." + (f" {note}" if note else "")
        )
    if present:
        live_shown.add([k for k, v in marks.items() if v.get("book") == "next"], now_ms)
    unconfirmed = [k for k, v in marks.items() if v.get("book") == "proposed"]
    state = dict(bk["state"], proposed=len(unconfirmed))
    return {"marks": marks, "state": state, "accounts": bk["accounts"]}


def proposals_of(items, now_ms=None):
    """The bodyguard's proposals now: the ids it would have him take (forming "next", entered "proposed", or already his)."""
    bk = book_of(items, now_ms)
    return {
        k for k, v in bk["marks"].items() if v.get("book") in (True, "next", "proposed")
    }


def proposal_accounts(items, now_ms=None):
    """{id: the account it is proposed to, "k.n"} for the bodyguard's proposals now (as proposals_of)."""
    bk = book_of(items, now_ms)
    return {
        k: v.get("accountId")
        for k, v in bk["marks"].items()
        if v.get("book") in (True, "next", "proposed")
    }


def book_now():
    """The live trades as the page reads them, each with the book's verdict, and the book's state."""
    items = [
        f for f in setup_trades.visible_backtest_trades() if f.get("source") == "live"
    ]
    bk = book_of(items)
    return [
        dict(f, book=bk["marks"][f["id"]]) if f.get("id") in bk["marks"] else f
        for f in items
    ], bk


def accounts_api():
    """The Accounts page: every account the book played, from its first minute, each with its trades as they went."""
    items, bk = book_now()
    by_id = {f.get("id"): f for f in items}
    out = []
    for a in bk["accounts"]:
        trades = []
        for t in a["trades"]:
            f = by_id.get(t["id"]) or {}
            trades.append(
                dict(
                    t,
                    tf=f.get("tf"),
                    kz=f.get("kz"),
                    family=setup_trades.setup_family(f.get("setup")),
                    entry=f.get("entry"),
                    stop=f.get("stop"),
                    target=f.get("target"),
                    touchAt=f.get("touchAt"),
                    state=(f.get("live") or {}).get("state"),
                )
            )
        out.append(dict(a, trades=trades))
    # each parked trade with its market and its reason in words, as the page shows it
    parked = []
    for p in bk["state"].get("parked") or []:
        f = by_id.get(p["id"]) or {}
        why = (
            "Every account had a trade open."
            if p.get("why") == "open"
            else live_guard.WHY.get(p.get("why"))
        )
        parked.append(
            dict(
                p,
                coin=f.get("coin"),
                side=f.get("side"),
                tf=f.get("tf"),
                family=setup_trades.setup_family(f.get("setup")),
                whyText=reviews_replies.plain_text(why) if why else None,
            )
        )
    return {"accounts": out[::-1], "state": dict(bk["state"], parked=parked)}


def start_fresh(body):
    """The trader: "a reset button in settings ... so it starts new forward trades and we start clean with the
    account": every file it touches copied into data/backups/fresh-<when>/ first, then the forward test, the reviews, the
    bin, the logs and the accounts go. The setups, the families and the backtest stay."""
    if (
        not isinstance(body, dict)
        or str(body.get("confirm") or "").strip().upper() != "START FRESH"
    ):
        raise HttpError(400, "bad_request", "Type START FRESH to start fresh.")
    stamp = time.strftime("%Y%m%d-%H%M%S")
    backup = os.path.join(shared.JOURNAL_DIR, "backups", f"fresh-{stamp}")
    os.makedirs(backup, exist_ok=True)
    if os.path.exists(settings_store.SETTINGS_FILE):
        shutil.copy2(
            settings_store.SETTINGS_FILE, os.path.join(backup, "settings.json")
        )
    try:
        reviews = len(reviews_store.load(shared.REVIEWS_DIR))
    except Exception:  # noqa: BLE001 (a file that cannot be read is still backed up and cleared)
        reviews = 0
    got = reviews_api.reviews_call(backtest_store.start_fresh, backup)
    now_ms = clock.now_ms()
    settings_store.set_settings({"account": {"startAt": now_ms}})
    statistics_api._MEMO.clear()
    log.warning(
        "the trader started fresh: %s forward rows and %s reviews moved to %s",
        got["forward"],
        reviews,
        backup,
    )
    return {
        "ok": True,
        "forward": got["forward"],
        "reviews": reviews,
        "backup": backup,
        "startAt": now_ms,
    }
