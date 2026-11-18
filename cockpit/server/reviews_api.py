"""The Reviews page's trades: a call of the reviews store with its refusals as HTTP errors, a position played on the
stored minutes, a trade read and locked, its flags, its order and its ground."""

import logging
import threading
import time

import http_utils
import reviews_entry
import reviews_eyes
import reviews_clock
import reviews_moments
import position_result
import reviews_store
import backtest_store
import reviews_files
import reviews_flags
import reviews_ground
import shared
import market_candles
import trade_picture
from http_utils import HttpError

log = logging.getLogger("nexus")


# ---- Reviews (): every trade the trader reviews, the rules' setups and the trader's own (server/reviews_store.py),
# and the conversation with Claude about each one (server/reviews_claude.py builds what Claude reads).
def reviews_call(fn, *args):
    """A Reviews store call; its refusals become 400 (404 for a trade that does not exist), in the trader's words."""
    try:
        return fn(shared.REVIEWS_DIR, *args)
    except (
        reviews_files.StoreUnavailable
    ) as e:  # the server's trouble, not the request's
        raise HttpError(503, "store_unavailable", str(e)) from None
    except reviews_files.StoreError as e:
        raise HttpError(
            404 if str(e) == "unknown trade" else 400, "bad_request", str(e)
        ) from None


def play_position(coin, p, market=False):
    """How a position did on the Kraken history: 1m candles from its entry, up to 7 days (position_result.py). market: a rules
    setup, in at its entry moment."""
    rows, start, end = (
        [],
        int(p["entryTime"]) - 60000,
        int(p["entryTime"]) + 7 * 86400000,
    )
    end = min(end, int(time.time() * 1000))
    args = (p["side"], p["entryTime"], p["entry"], p["stop"], p["target"])
    holes = []  # 2026-10-31: the minutes the store has no candle for: never read as a quiet market
    while start < end:
        stop = min(end, start + 4900 * 60000)
        got = market_candles.candles().get(coin, "1m", start, stop, with_forming=False)
        rows += got.get("candles", []) if isinstance(got, dict) else got
        holes += got.get("holes", []) if isinstance(got, dict) else []
        res = position_result.play(rows, *args, market=market, holes=holes)
        if res["exit"] in ("stop", "target", "unknown"):
            return res
        start = stop + 60000
    return position_result.play(rows, *args, market=market, holes=holes)


def reviews_trades():
    """Every trade of the Review tab. A rules setup gets its result under the trader's rule once: in at its entry moment
    and run to its stop or its target on the 1m history, no time exit (the study closed some at the day's end; what it did
    stays in rules.outcome). Only with the Kraken history at hand."""
    with _results_lock:  # the server starts on it (main); a page that asks meanwhile waits for the same pass, not a second one
        return _reviews_trades()


_results_lock = threading.Lock()
_list_answer = {}  # the list as the page takes it: (the file's version, the JSON, the JSON compressed)


def reviews_trades_answer():
    """The Reviews list as its answer's bytes, plain and gzipped (http_utils.json_bytes). The same bytes go out again
    until trades.json changes: the list is 1.2 MB, read, written as JSON and compressed on every call before. It is not
    kept while a rules setup still waits for its result (the next call tries that again), nor when the call itself wrote
    the file."""
    key = reviews_store.trades_key(shared.REVIEWS_DIR)
    hit = _list_answer.get("trades")
    if key is not None and hit and hit[0] == key:
        return hit[1], hit[2]
    trades = reviews_trades()
    body, packed = http_utils.json_bytes({"trades": trades})
    waiting = market_candles.has_history() and any(
        t["source"] == "rules" and "result" not in t and not t.get("deletedAt")
        for t in trades
    )
    if (
        key is not None
        and not waiting
        and reviews_store.trades_key(shared.REVIEWS_DIR) == key
    ):
        _list_answer["trades"] = (key, body, packed)
    return body, packed


def _reviews_trades():
    trades = reviews_call(reviews_store.load)
    todo = [
        t
        for t in trades
        if t["source"] == "rules" and "result" not in t and not t.get("deletedAt")
    ]
    if not todo or not market_candles.has_history():
        return trades
    for t in todo:
        try:
            res = play_position(t["coin"], t, market=True)
        except Exception as e:  # noqa: BLE001 - one setup without candles never stops the list
            log.warning("no result for %s: %s", t["id"], e)
            continue
        reviews_call(reviews_store.set_ran, t["id"], res)
    return reviews_call(reviews_store.load)


def _position(x):
    if (
        not isinstance(x, dict)
        or x.get("side") not in (1, -1)
        or not all(
            isinstance(x.get(k), (int, float)) and not isinstance(x.get(k), bool)
            for k in ("entryTime", "entry", "stop", "target")
        )
    ):
        raise HttpError(
            400,
            "bad_request",
            "A position needs side, entryTime, entry, stop and target.",
        )
    return x


def read_trade(body):
    """The read of a trade's position and of each lesson: what the entry, the stop and the target sit at (the chart at the entry
    and the trader's drawings) and how each did on the Kraken history."""
    if not isinstance(body, dict):
        raise HttpError(400, "bad_request", "Send the trade's id.")
    trade = reviews_call(reviews_store.get, body.get("id"))
    positions = [_position(x) for x in (body.get("positions") or [])][:20]
    drawings = body.get("drawings") if isinstance(body.get("drawings"), list) else None
    out, chart_now_ = [], trade_picture.trade_chart(trade)
    for p in [
        {k: trade[k] for k in ("side", "entryTime", "entry", "stop", "target")}
    ] + positions:
        read = reviews_entry.entry_read(p, chart_now_, drawings)
        # the setup itself is in at its entry moment; a position the trader drew waits for its price
        read["result"] = play_position(
            trade["coin"], p, market=not out and trade["source"] == "rules"
        )
        out.append(read)
    try:  # the line of moments and where the order filled, from one fetch of the candles and the map
        both = (
            trade_picture.trade_surroundings(
                trade,
                lambda *a: {
                    "moments": reviews_moments.moments(*a),
                    "fill": reviews_eyes.fill_at(a[0], a[2]),  # where the order filled
                },
            )
            or {}
        )
    except Exception as e:  # noqa: BLE001 (the line is a help: the read still answers)
        log.warning("no moments for %s: %s", trade.get("id"), e)
        both = {}
    return {
        "trade": out[0],
        "lessons": out[1:],
        "moments": both.get("moments") or [],
        "fill": both.get("fill"),
        "orderAt": reviews_clock.order_at(trade),
    }


def lock_trade(body):
    """The trader's own trade locked: its position fixed and its result worked out; or unlocked again."""
    trade = reviews_call(reviews_store.get, (body or {}).get("id"))
    locked = bool((body or {}).get("locked"))
    if locked and trade.get("ready") is False:  # a trade not read yet is not locked
        raise HttpError(
            400,
            "bad_request",
            "Press Go first: the system reads the trade, then you lock it.",
        )
    if locked and trade.get("positionOff"):
        raise HttpError(
            400,
            "bad_request",
            "Draw the trade's position first: there is nothing to lock.",
        )
    result = play_position(trade["coin"], trade) if locked else None
    if result and result.get("exit") == "unknown":
        # a system trade still on the system's own position: the result the scout measured live stands, the 1m
        # history only catches up with it
        f = backtest_trade_of_review(trade["id"])
        fr = (f or {}).get("result") or {}
        if fr.get("exit") in ("stop", "target") and all(
            abs(float(trade.get(k) or 0) - float(f.get(k) or 0)) < 1e-9
            for k in ("entry", "stop", "target")
        ):
            result = {
                "exit": fr["exit"],
                "R": fr.get("R"),
                "at": fr.get("at"),
                "mins": fr.get("mins"),
            }
    if result and result.get("exit") == "unknown" and market_candles.has_history():
        # 2026-10-31: a locked result is kept for good, so it is never worked out on minutes the history does not hold yet
        raise HttpError(
            409,
            "not_ready",
            "The 1m candles from "
            + reviews_clock.berlin(result["from"])
            + " Berlin"
            + " are not in the history yet, so the result cannot be known. Lock it again once they are in.",
        )
    # without a history at all (a test or probe server, NEXUS_HISTORY=0) nothing can be known: the lock is kept with the result
    # "unknown", which the page says in words, never a result read from no minutes
    return reviews_call(reviews_store.set_result, trade["id"], locked, result)


def flags_api(body=None):
    """The flags of Claude's: each with its trade's coin, side and moment, for the page's System fixes."""
    trades = {t["id"]: t for t in reviews_store.load(shared.REVIEWS_DIR)}
    out = []
    for x in reviews_flags.flags(shared.REVIEWS_DIR):
        t = trades.get(x.get("trade")) or {}
        out.append(
            dict(
                x,
                coin=t.get("coin"),
                side=t.get("side"),
                entryTime=t.get("entryTime"),
                tradeName=t.get("name"),
                gone=not t or bool(t.get("deletedAt")),
            )
        )
    return {"flags": out}


def set_flags_api(body, status):
    b = body if isinstance(body, dict) else {}
    ids = (
        b.get("ids")
        if isinstance(b.get("ids"), list)
        else [b.get("id")]
        if b.get("id")
        else []
    )
    if status == "fixed" and not (b.get("fix") or "").strip():
        raise HttpError(400, "bad_request", "Say the fix: the decision and its test.")
    if status == "not a bug" and not (b.get("reason") or "").strip():
        raise HttpError(400, "bad_request", "Say why it is not a bug.")
    return {
        "flags": reviews_call(
            lambda d: reviews_flags.set_flags(
                d, ids, status, fix=b.get("fix"), reason=b.get("reason")
            )
        )
    }


def check_order(trade_id, changes):
    """An order moment must fill where the position fills: the first touch of the entry price from the order is the first
    from the position's start, so the result, the fill and the reading agree. Refused in the trader's words otherwise."""
    if not isinstance(changes, dict) or changes.get("orderAt") is None:
        return
    trade = reviews_call(reviews_store.get, trade_id)
    if trade.get("source") == "rules" or not isinstance(
        changes["orderAt"], (int, float)
    ):
        return
    t = dict(
        trade,
        **{k: v for k, v in changes.items() if k in ("entryTime", "entry", "side")},
    )
    order, start = int(changes["orderAt"]), int(t["entryTime"])
    got = (
        market_candles.candles().get(
            t["coin"],
            "1m",
            min(order, start) - 60000,
            max(order, start) + 24 * 3600000,
            with_forming=False,
        )
        if market_candles.has_history()
        else None
    )
    m1 = (got.get("candles", []) if isinstance(got, dict) else got) or []
    if not m1:
        return
    a, b = reviews_eyes.fill_at(t, m1, order), reviews_eyes.fill_at(t, m1, start)
    if a != b:
        clock = lambda ms: reviews_clock.berlin(ms, day=False)  # noqa: E731
        if a is not None and a < start:
            msg = f"An order set at {clock(order)} fills at {clock(a)}, before the position starts. Move the position's start to it first."
        else:
            msg = (
                f"The position filled at {clock(b)}. An order set after it cannot have filled there. Move the position's start first."
                if b is not None
                else "An order set then never fills."
            )
        raise HttpError(400, "bad_request", msg)


def ground_api(method, body, query):
    """What the trader and Claude agreed: the list, one more sentence (a rule when it names a setup), one removed."""
    if method == "GET":
        return {"ground": reviews_ground.ground(shared.REVIEWS_DIR)}
    if method == "DELETE":
        return {
            "ground": reviews_call(
                reviews_ground.ground_remove, (query.get("id") or [""])[0]
            )
        }
    body = body if isinstance(body, dict) else {}
    if method == "UPDATE":
        return {
            "ground": reviews_call(
                reviews_ground.ground_update, body.get("id"), body.get("changes")
            )
        }
    return {
        "ground": reviews_call(
            reviews_ground.ground_add,
            body.get("text"),
            body.get("setup") or "",
            body.get("trade"),
            body.get("kind"),
            body.get("must"),
            body.get("on") or "",
        )
    }


def backtest_trade_of_review(trade_id):
    """The system trade a review was made from (a forward or a backtest trade), or None for the trader's own."""
    for f in backtest_store.backtest_trades(shared.REVIEWS_DIR):
        if f.get("tradeId") == trade_id and f.get("source") in ("live", "backtest"):
            return f
    return None


def check_trade_lesson(trade, f):
    """The lesson's position read on the 1m candles from the system's order, the same rule as the system's own check."""
    lesson = (trade.get("proposal") or {}).get("lesson")
    if not lesson or not backtest_store.lesson_position(lesson, f):
        return None
    frm = int(f.get("orderAt") or 0)
    rows = market_candles.minutes_of(f["coin"], frm, int(time.time() * 1000))
    res = backtest_store.check_lesson(
        lesson,
        f,
        rows,
        int(time.time() * 1000),
        backtest_store.coin_tick(f["coin"], market_candles.minutes_of, frm),
    )
    return (
        reviews_call(reviews_store.set_lesson_result, trade["id"], res) if res else None
    )
