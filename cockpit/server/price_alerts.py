"""Price alerts: one file, set by the trader on the chart or in the list, checked against the newest minutes."""

import json
import os
import threading

import clock

import candle_store
import reviews_replies
import reviews_files
import notify
import shared
import market_candles
from http_utils import HttpError


# ---- price alerts: one file, every coin, set by the trader on the chart or in the list
ALERTS_FILE = os.path.join(shared.JOURNAL_DIR, "alerts.json")
MAX_ALERTS = 200
_alerts_lock = threading.Lock()


def load_alerts(strict=False):
    items = (
        reviews_files.read_strict(ALERTS_FILE, [])
        if strict
        else shared.read_json_file(ALERTS_FILE, [])
    )
    return items if isinstance(items, list) else []


def _write_alerts(items):
    os.makedirs(os.path.dirname(ALERTS_FILE), exist_ok=True)
    tmp = ALERTS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(items, f)
    reviews_files.replace_file(tmp, ALERTS_FILE)


def set_alert(body):
    """A new alert, or an edit of one by its id: the coin, the price, a short plain name."""
    if not isinstance(body, dict):
        raise HttpError(400, "bad_request", "An alert is an object.")
    coin, price = body.get("coin"), body.get("price")
    if coin not in candle_store.PAIRS:
        raise HttpError(400, "bad_request", "Unknown coin.")
    if not shared._is_number(price) or not price > 0:
        raise HttpError(400, "bad_request", "An alert needs a price above zero.")
    name = reviews_replies.plain_text(
        reviews_files._text(body.get("name") or "", 60)
    ).strip()
    with _alerts_lock:
        items = load_alerts(strict=True)
        aid = body.get("id") if isinstance(body.get("id"), str) else None
        old = next((a for a in items if a.get("id") == aid), None) if aid else None
        if old is None and len(items) >= MAX_ALERTS:
            raise HttpError(400, "bad_request", f"At most {MAX_ALERTS} alerts.")
        now = clock.now_ms()
        alert = {
            "id": old["id"] if old else f"alert|{now}|{len(items)}",
            "coin": coin,
            "price": float(price),
            "name": name,
            "createdAt": old["createdAt"] if old else now,
            "firedAt": None,
            "firedPrice": None,
        }
        items = [a for a in items if a.get("id") != alert["id"]]
        items.insert(0, alert)
        _write_alerts(items)
    return alert


def alert_fired(body):
    if not isinstance(body, dict):
        raise HttpError(400, "bad_request", "An alert is an object.")
    with _alerts_lock:
        items = load_alerts(strict=True)
        a = next((x for x in items if x.get("id") == body.get("id")), None)
        if a is None:
            raise HttpError(404, "not_found", "Unknown alert.")
        first = not a.get("firedAt")
        a["firedAt"] = (
            body.get("at") if shared._is_number(body.get("at")) else clock.now_ms()
        )
        a["firedPrice"] = (
            float(body["price"]) if shared._is_number(body.get("price")) else None
        )
        _write_alerts(items)
    if first:
        # block J: a page fired it from the live price. The phone gets it too, and the computer when no visible page
        # rang it (a hidden tab's ticker still fires)
        ring(a, a["firedAt"])
    return a


def ring(a, at, toast=None, now=None):
    """A fired price alert on its ways: the phone always, the computer unless a visible page rings it."""
    computer = not notify.page_open(now)
    (toast or notify.deliver)(
        f"{a['coin']} reached {a['price']:g}",
        a.get("name") or "Price alert",
        kind="price",
        due=int(at),
        computer=computer,
        quiet_why=None if computer else notify.QUIET_WHY,
    )


def delete_alert(body):
    with _alerts_lock:
        items = load_alerts(strict=True)
        if not isinstance(body, dict) or not any(
            a.get("id") == body.get("id") for a in items
        ):
            raise HttpError(404, "not_found", "Unknown alert.")
        _write_alerts([a for a in items if a.get("id") != body["id"]])
    return {"ok": True}


def check_alerts(minutes=None, now=None, toast=None):
    """The trader: "the application should be able to function fully without the browser": the price alerts are checked
    by the server too, every 10 seconds on each coin's newest minutes (the one forming included): the first minute after the
    alert was set whose range reaches its price fires it (a wick touch, as a trade's close). The phone hears it, and the
    computer unless a visible page rings it; the page reads it fired and never fires it again. Returns the alerts fired."""
    now = clock.now_ms() if now is None else now
    armed = [
        a
        for a in load_alerts()
        if not a.get("firedAt") and shared._is_number(a.get("price")) and a.get("coin")
    ]
    if not armed:
        return []
    minutes = minutes or market_candles.tail_minutes(
        {a["coin"] for a in armed}, now=now
    )
    hits = {}
    for a in armed:
        start = int(a.get("createdAt") or now)
        start = (
            start - (start % 60000) + 60000
        )  # the minutes after the one it was set in
        for r in minutes(a["coin"], start, now + 60000):
            if int(r[0]) >= start and float(r[3]) <= float(a["price"]) <= float(r[2]):
                hits[a["id"]] = int(r[0])
                break
    if not hits:
        return []
    fired = []
    with _alerts_lock:
        items = load_alerts(strict=True)
        for a in items:
            if a.get("id") in hits and not a.get("firedAt"):
                a["firedAt"], a["firedPrice"], a["firedBy"] = (
                    hits[a["id"]],
                    float(a["price"]),
                    "server",
                )
                fired.append(a)
        if fired:
            _write_alerts(items)
    last_wake = notify.wake_state().get("lastWake")
    for a in fired:
        t = a["firedAt"]
        if last_wake and t < last_wake:
            why = "It was touched during a break. The summary names it."
        elif now - t > notify.STEP_OLD_MS:
            why = "It was touched more than 15 minutes ago."
        else:
            ring(a, t, toast=toast, now=now)
            continue
        notify.not_rung(
            f"{a['coin']} reached {a['price']:g}",
            a.get("name") or "Price alert",
            kind="price",
            due=t,
            why=why,
        )
    return fired
