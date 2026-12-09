"""What Claude is shown of a trade: its story in candles, the market around it, its chart read, the entry's state,
and the picture kept beside the review."""

import base64
import json
import logging
import os
import re
import subprocess

import clock

import candle_store
import reviews_entry
import reviews_eyes
import reviews_clock
import reviews_moments
import reviews_store
import market_map
import node_path
import shared
import market_candles
from http_utils import HttpError

log = logging.getLogger("nexus")


def trade_story(trade):
    """What the price did before the entry (reviews_entry.story), from the 60 candles of the trade's timeframe closed before it."""
    tf = str(trade.get("tf") or "15m").lower()
    ms = candle_store.TF_MS.get(tf)
    if not ms:
        return None
    at = int(trade["entryTime"])
    try:
        got = market_candles.candles().get(
            trade["coin"], tf, at - 61 * ms, at, with_forming=False
        )
    except Exception as e:  # noqa: BLE001 (no candles: Claude works from the chart alone)
        log.warning("no story before the entry of %s: %s", trade.get("id"), e)
        return None
    rows = got.get("candles", []) if isinstance(got, dict) else got
    st = reviews_entry.story(trade, trade.get("entryChart"), rows)
    if st is None:
        log.warning(
            "no story before the entry of %s: %d candles",
            trade.get("id"),
            len(rows or []),
        )
    return st


# how far back the Review reads each timeframe of the map: the day before for the small ones, the weeks before for the
# 4H, the months before for the day, and more than the previous week for the week
MAP_BACK = {
    "1m": 30 * 3600000,
    "5m": 30 * 3600000,
    "15m": 30 * 3600000,
    "1h": 5 * 24 * 3600000,
    "4h": 14 * 24 * 3600000,
    "1d": 60 * 24 * 3600000,
    "1w": 400 * 24 * 3600000,
}


def market_around(trade, at, end):
    """The market map around a trade: the trade's timeframe, 15m, 1H, 4H, Daily and Weekly, each with its structure,
    session levels, equal highs and lows, previous-period levels and FVGs, known by `end`; and the swing bias of every
    timeframe as known at the entry (`state`). None when there is no map."""
    if not shared.MAP.available() or not shared.MAP.built(trade["coin"]):
        return None  # no map, or this market's still building: read from the candles and the chart alone, never an empty map
    tfs = {str(trade.get("tf") or "5m").lower(), "15m", "1h", "4h", "1d", "1w"} & set(
        market_map.TFS
    )
    asked = list(market_map.LAYERS + market_map.ASKED_ONLY)
    out = {
        k: shared.MAP.query(
            trade["coin"], k, at - MAP_BACK[k], end, at=end, layers=asked
        )
        for k in tfs
    }
    out["state"] = shared.MAP.state(trade["coin"], at)
    # the 1H candles of the 30 days before the entry, for a level taken before the minutes read (reviews_eyes.level_names)
    try:
        if (
            market_candles.has_history()
        ):  # a test server has none: the minutes read alone say what was taken
            got = market_candles.candles().get(
                trade["coin"], "1h", at - 30 * 24 * 3600000, at, with_forming=False
            )
            out["older1h"] = got.get("candles", []) if isinstance(got, dict) else got
    except Exception as e:  # noqa: BLE001 (no candles: the minutes read alone say what was taken)
        log.warning("no older candles for %s: %s", trade.get("id"), e)
    return out


def trade_chart(trade):
    """The chart at the trade's entry as every reader takes it: the snapshot kept at Go with the trade's own position and
    its FVG, liquidity and S/R lists worked out fresh from every timeframe at the entry; the snapshot as it is without a history."""
    return reviews_entry.fresh_chart(
        reviews_entry.with_trade_position(trade.get("entryChart"), trade),
        entry_state(trade),
    )


def trade_surroundings(trade, see=None):
    """Everything around the trade for Claude (reviews_eyes.surroundings): 1m candles from 30 hours before the entry to 2 days
    after it, and the 5m, 15m and 1h candles before it."""
    if not market_candles.has_history():
        return (
            None  # a test server, or no history yet: Claude works from the chart alone
        )
    at = int(trade["entryTime"])
    reviews_eyes.CANDLES = (
        market_candles._store_candles  # a take older than the minutes read, on its minute
    )
    get = lambda tf, frm, to: (  # noqa: E731
        lambda got: got.get("candles", []) if isinstance(got, dict) else got
    )(market_candles.candles().get(trade["coin"], tf, frm, to, with_forming=False))
    try:
        end = min(at + 48 * 3600000, clock.now_ms())
        m1 = get("1m", at - 30 * 3600000, end)
        by = {
            tf: get(tf, at - n * candle_store.TF_MS[tf], at)
            for tf, n in (("5m", 60), ("15m", 60), ("1h", 48))
        }
    except Exception as e:  # noqa: BLE001 (no candles: Claude works from the chart alone)
        log.warning("no surroundings for %s: %s", trade.get("id"), e)
        return None
    if len(m1) < 3:
        return None
    # the market map around the trade (what the chart is drawn from): structure, session levels taken, the EMA, on the
    # trade's timeframe, 15m and 1H, as known by the end of the candles read
    market = None
    try:
        market = market_around(trade, at, end)
    except Exception as e:  # noqa: BLE001 (no map: the line is read from the candles and the chart alone)
        log.warning("no market map for %s: %s", trade.get("id"), e)
    # see: another view of the same candles (reviews_moments.moments, the line of moments the page shows)
    # the line of moments and the facts read the fresh chart, never the frozen snapshot
    return (see or reviews_eyes.surroundings)(trade, trade_chart(trade), m1, by, market)


def save_picture(trade_id, picture):
    """The chart as the trader sees it, sent with the message as a PNG data address: kept as one file a trade (the newest),
    for Claude to look at. Returns its file name."""
    if not isinstance(picture, str) or not picture.startswith("data:image/png;base64,"):
        raise HttpError(400, "bad_request", "The picture must be a PNG of the chart.")
    try:
        raw = base64.b64decode(picture.split(",", 1)[1], validate=True)
    except (ValueError, TypeError):
        raise HttpError(400, "bad_request", "The picture could not be read.") from None
    if not raw.startswith(b"\x89PNG") or len(raw) > 6 * 1024 * 1024:
        raise HttpError(
            400, "bad_request", "The picture must be a PNG of at most 6 MB."
        )
    os.makedirs(shared.EYES_DIR, exist_ok=True)
    name = "eyes-" + re.sub(r"[^A-Za-z0-9]+", "_", str(trade_id))[:80] + ".png"
    with open(os.path.join(shared.EYES_DIR, name), "wb") as f:
        f.write(raw)
    return name


def picture_of(trade_id):
    """The chart picture kept for a trade (the newest the talk sent), when there is one: its file name, for every prompt that
    looks at the chart (the story and the redo see it too)."""
    name = "eyes-" + re.sub(r"[^A-Za-z0-9]+", "_", str(trade_id))[:80] + ".png"
    return name if os.path.exists(os.path.join(shared.EYES_DIR, name)) else None


ENTRY_STATE = os.path.join(shared.COCKPIT_DIR, "tools", "entry-state.js")


def entry_state(trade):
    """Every indicator on every timeframe at the trade's entry, from the history through cockpit/tools/entry-state.js;
    kept beside the trade's picture, read again when the entry moves. None without a history (a test server)."""
    if not market_candles.has_history():
        return None
    # the version first: a state kept by an older engine is worked out again (v7: no RSI and no S/R channel), worked out to
    # when the order was set
    key = f"v7|{trade['coin']}|{reviews_clock.order_at(trade)}|{float(trade['entry']):.10g}"
    path = os.path.join(
        shared.EYES_DIR,
        "state-" + re.sub(r"[^A-Za-z0-9]+", "_", str(trade["id"]))[:80] + ".json",
    )
    got = shared.read_json_file(path, None)
    if isinstance(got, dict) and got.get("key") == key:
        return got.get("state")
    try:
        r = subprocess.run(
            [
                node_path.node(),
                "--no-warnings",
                ENTRY_STATE,
                trade["coin"],
                str(reviews_clock.order_at(trade)),
                str(trade["entry"]),
            ],
            capture_output=True,
            text=True,
            timeout=60,
        )
        state = json.loads(r.stdout) if r.returncode == 0 and r.stdout.strip() else None
    except (OSError, subprocess.SubprocessError, ValueError) as e:
        log.warning("no entry state for %s: %s", trade.get("id"), e)
        return None
    if state:
        # a sweep the entry read could time only by an older candle (the history it reads) is put on its minute from the
        # store (LINK: a weekly level swept on Fri 5 Jun at 18:11 was said at the week's open)
        reviews_eyes.CANDLES = market_candles._store_candles
        for tf, f in state.items():
            span = {"15m": 15, "1h": 60, "4h": 240, "1d": 1440, "1w": 10080}.get(tf)
            for x in ((f or {}).get("liquidity") or {}).get("swept") or []:
                if span and isinstance(x.get("sweptAt"), (int, float)):
                    x["sweptAt"] = reviews_eyes._to_minute(
                        trade["coin"],
                        x["sweptAt"],
                        span * 60000,
                        x["price"],
                        x.get("side") or "low",
                    )
        os.makedirs(shared.EYES_DIR, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"key": key, "state": state}, f)
    return state


def claude_picture(trade):
    """What every question to Claude about a trade is given: the candles around it, the line of moments, the trader's
    other trades, and every indicator on every timeframe at the entry."""
    return {
        "state": entry_state(trade),
        "around": trade_surroundings(trade),
        "line": trade_surroundings(trade, reviews_moments.moments),
        "others": [
            t
            for t in reviews_store.load(shared.REVIEWS_DIR)
            if t["id"] != trade["id"] and not t.get("deletedAt")
        ],
    }
