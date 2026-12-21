"""The Accounts page: the trader's book played from the forward trades (trader_book.py is the player), every
account it played, and a fresh start."""

import logging
import os
import shutil
import time

import clock

import live_guard
import trader_book
import reviews_store
import backtest_store
import shared
import settings_store
import reviews_api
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


def book_of(items, now_ms=None):
    """The account over the live trades: the marks, the state and every account. The bodyguard's rules (his `guard`
    setting, live_guard.py) choose what it proposes and takes. It only reads the detector's rows and never writes to them."""
    now_ms = now_ms or clock.now_ms()
    return live_guard.play(
        [f for f in items if f.get("source") == "live" and not f.get("archived")],
        book_config(),
        settings_store.load_settings().get("guard"),
        now=now_ms,
        start=book_start(now_ms),
    )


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
    return {"accounts": out[::-1], "state": bk["state"]}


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
