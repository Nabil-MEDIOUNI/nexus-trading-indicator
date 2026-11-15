#!/usr/bin/env python3
"""
Local server for the Nexus Cockpit.

Four jobs:
  1. Serve the page (cockpit/web) and the engine scripts it loads (cockpit/engine, under /engine/).
  2. Proxy Kraken's public REST API (Kraken sends no CORS headers, so the
     page can't call it directly, a same-origin call to this server can).
  3. Keep the journal of trades the trader logs by hand: cockpit/data/journal.json,
     with optional screenshots in cockpit/data/screenshots/.
  4. Draw a trade as a position on the TradingView chart, through cockpit/tools/tradingview.js.

Run with:  python cockpit/server/server.py [port] [--prod]
Then open: http://localhost:1111

--prod serves the minified bundle in cockpit/dist/ (made by npm run build) and turns hot reload off.
Without dist/ it falls back to the source files.

Environment:
  NEXUS_JOURNAL_DIR      where the journal and screenshots live (default cockpit/data, tests use a temp folder)
  NEXUS_TV_MCP_DIR       the TradingView MCP folder (read by tradingview.js)
  NEXUS_TV_BRIDGE_MOCK   1 = pretend to draw, "notrunning" or "chart" = pretend an error (tests only)
  NEXUS_PROD             1 = same as --prod
  NEXUS_DEV_RELOAD       0 = hot reload off
"""

import argparse
import atexit
import base64
import datetime
import gzip
import json
import logging
import math
import os
import queue
import re
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
import zoneinfo
import datetime as dt
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import candle_store
import kraken_history
import lab_checks
import lab_claude
import lab_eyes
import lab_result
import edge_stats
import trader_book
import lab_store
import styles
import live_detect
import notify
import console_log
import lab_reviewer
import backtest_refresh
import market_map
import trade_watch
import http_utils
from http_utils import HttpError

log = logging.getLogger("nexus")
SECURITY_HEADERS = {
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
}
STARTED = time.time()
KRAKEN = http_utils.KrakenProxy()
JOURNAL_LOCK = threading.RLock()  # one journal write at a time
SERVER_DIR = os.path.dirname(os.path.abspath(__file__))
COCKPIT_DIR = os.path.dirname(SERVER_DIR)
WEB_DIR = os.path.join(COCKPIT_DIR, "web")
ENGINE_DIR = os.path.join(COCKPIT_DIR, "engine")
DIST_DIR = os.path.join(COCKPIT_DIR, "dist")
# The setups the detector runs and the research's files beside them (their trades, their records, the scripts that change a
# setup). The clean start holds {"setups": []} only: every page and API says so in a sentence, never an error.
SETUPS_DIR = os.path.join(COCKPIT_DIR, "setups")
JOURNAL_DIR = os.path.abspath(
    os.environ.get("NEXUS_JOURNAL_DIR") or os.path.join(COCKPIT_DIR, "data")
)
SCREENSHOT_DIR = os.path.join(JOURNAL_DIR, "screenshots")
JOURNAL_FILE = os.path.join(JOURNAL_DIR, "journal.json")
TV_DRAWINGS_FILE = os.path.join(JOURNAL_DIR, "tv-drawings.json")
MAP = market_map.MarketMap()  # read only; tools/build-map.js writes it
TV_BRIDGE = os.environ.get("NEXUS_TV_BRIDGE_SCRIPT") or os.path.join(
    COCKPIT_DIR, "tools", "tradingview.js"
)

# Hot reload: the browser listens on /api/dev/reload and is told when a page or engine file changes.
# Set NEXUS_DEV_RELOAD=0 to turn it off (the test servers do). WATCH_DIRS can be changed by tests.
WATCH_DIRS = [WEB_DIR, ENGINE_DIR]
WATCH_EXT = (".html", ".css", ".js")
WATCH_SKIP = {"fonts", "node_modules"}


def prod_enabled():
    return os.environ.get("NEXUS_PROD") == "1"


# Every closed Kraken candle is kept in cockpit/data/candles.sqlite (see candle_store.py), so a trade's chart never depends on
# Kraken's short window, and a chart only ever asks for the range it needs. Created on first use; tests replace it.
_candles = {"store": None}
_candles_lock = threading.Lock()


def _unchanged(old, new):
    """True when an edited value equals the saved one (numbers compared as numbers, empty and None alike)."""
    if old in (None, "") and new in (None, ""):
        return True
    if isinstance(old, (int, float)) and not isinstance(old, bool):
        try:
            return abs(float(new) - float(old)) <= 1e-9 * max(1.0, abs(float(old)))
        except (TypeError, ValueError):
            return False
    return old == new


def candles():
    with _candles_lock:
        if _candles["store"] is None:
            # Older ranges Kraken's API no longer has come from the local Kraken history (tools/kraken_history.py builds it),
            # when it exists. NEXUS_HISTORY=0 turns it off (the tests do). Kraken only: no Binance candles (decision D6).
            local = None
            if os.environ.get("NEXUS_HISTORY") != "0" and os.path.exists(
                kraken_history.default_db()
            ):
                local = kraken_history.History()
            _candles["store"] = candle_store.CandleStore(
                os.path.join(JOURNAL_DIR, "candles.sqlite"), local=local
            )
        return _candles["store"]


DRAWINGS_DIR = os.path.join(JOURNAL_DIR, "drawings")
MAX_DRAWINGS = 2000
DRAWING_TOOLS = {"horzray", "path", "rect", "fib", "long", "short", "measure"}


def _drawings_file(coin):
    if coin not in candle_store.PAIRS:
        raise HttpError(400, "bad_request", "Unknown coin.")
    return os.path.join(DRAWINGS_DIR, f"{coin}.json")


def load_drawings(coin):
    """The trader's own drawings on one coin (they belong to the coin, not the timeframe, like on TradingView)."""
    return read_json_file(_drawings_file(coin), [])


def save_drawings(coin, drawings):
    path = _drawings_file(coin)
    if not isinstance(drawings, list) or len(drawings) > MAX_DRAWINGS:
        raise HttpError(
            400, "bad_request", f"drawings must be a list of at most {MAX_DRAWINGS}."
        )
    for d in drawings:
        pts = d.get("points") if isinstance(d, dict) else None
        if (
            not isinstance(d, dict)
            or d.get("tool") not in DRAWING_TOOLS
            or not isinstance(pts, list)
            or not 1 <= len(pts) <= 200
            or not all(
                isinstance(p, dict)
                and _is_number(p.get("t"))
                and _is_number(p.get("p"))
                for p in pts
            )
        ):
            raise HttpError(
                400,
                "bad_request",
                "A drawing needs a known tool and its points (time and price).",
            )
    if len(json.dumps(drawings)) > 2_000_000:
        raise HttpError(400, "bad_request", "The drawings are too large.")
    os.makedirs(DRAWINGS_DIR, exist_ok=True)
    with _drawings_lock:  # D180: two saves of one coin at once (the debounce and the page's leave) never mix in one temp file
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(drawings, f)
        lab_store.replace_file(tmp, path)
    return len(drawings)


_drawings_lock = threading.Lock()


# ---- the research folder for the Research and Playbook pages (D143, 10.10): the markdown and small csv files under
# cockpit/research and docs, read only, by a path inside them; a question the trader asks is appended to one file
RESEARCH_ROOTS = {
    "research": os.path.join(COCKPIT_DIR, "research"),
    "setups": SETUPS_DIR,  # the families' own notes (setups.md), written with the first setup
    "docs": os.path.normpath(os.path.join(COCKPIT_DIR, "..", "docs")),
}
QUESTIONS_FILE = os.environ.get("NEXUS_QUESTIONS_FILE") or os.path.join(
    COCKPIT_DIR, "research", "edge", "questions.md"
)  # a test server writes its questions elsewhere


def _research_path(rel):
    """The file of a path like research/edge/summary.md or docs/trading-rules.md, inside its root, markdown or csv only."""
    if not isinstance(rel, str) or ".." in rel.replace("\\", "/").split("/"):
        raise HttpError(400, "bad_request", "A path inside the research folder.")
    parts = rel.replace("\\", "/").split("/", 1)
    root = RESEARCH_ROOTS.get(parts[0]) if len(parts) == 2 else None
    if not root or not re.search(r"\.(md|csv)$", parts[1]):
        raise HttpError(
            400, "bad_request", "A markdown or csv file under research or docs."
        )
    full = os.path.normpath(os.path.join(root, parts[1]))
    if not full.startswith(os.path.normpath(root) + os.sep) or not os.path.isfile(
        full
    ):  # D180: inside the folder, never a sibling with the same start
        raise HttpError(404, "not_found", "No such file.")
    return full


def research_list():
    out = []
    for name, root in RESEARCH_ROOTS.items():
        if not os.path.isdir(root):
            continue
        for dirpath, dirs, files in os.walk(root):
            dirs[:] = sorted(
                d for d in dirs if not d.startswith(".") and d != "node_modules"
            )
            for f in sorted(files):
                if not re.search(r"\.(md|csv)$", f):
                    continue
                full = os.path.join(dirpath, f)
                size = os.path.getsize(full)
                if size > 2_000_000:
                    continue
                rel = name + "/" + os.path.relpath(full, root).replace("\\", "/")
                out.append(
                    {
                        "path": rel,
                        "size": size,
                        "mtime": int(os.path.getmtime(full) * 1000),
                    }
                )
    return out


def research_file(rel, section=None):
    if rel == "research/edge/questions.md":
        # the questions live where this server writes them (a test server: elsewhere)
        full = QUESTIONS_FILE
        if not os.path.isfile(full):
            raise HttpError(404, "not_found", "No question asked yet.")
    else:
        full = _research_path(rel)
    with open(full, "r", encoding="utf-8", errors="replace") as f:
        text = f.read()
    if section:
        # one section of a long file: from its heading to the next heading of the same depth
        m = re.search(r"(?m)^(#{1,4})\s+" + re.escape(section) + r"(?![\w.]).*$", text)
        if m:
            depth = len(m.group(1))
            rest = text[m.end() :]
            n = re.search(r"(?m)^#{1," + str(depth) + r"}\s", rest)
            text = text[m.start() : m.end()] + (rest[: n.start()] if n else rest)
    return {"path": rel, "text": text}


def research_question(body):
    text = lab_claude.plain_text(
        lab_store._text((body or {}).get("text") or "", 2000)
    ).strip()
    if len(text) < 8:
        raise HttpError(400, "bad_request", "A question in a sentence or two.")
    os.makedirs(os.path.dirname(QUESTIONS_FILE), exist_ok=True)
    new = not os.path.exists(QUESTIONS_FILE)
    with open(QUESTIONS_FILE, "a", encoding="utf-8") as f:
        if new:
            f.write(
                "# Research questions\n\nAsked from the Research page. The next research session takes the first open one, "
                "writes its rules before the run and answers it in a file of its own, then marks it answered here.\n\n"
            )
        f.write(
            f"- [ ] {time.strftime('%Y-%m-%d %H:%M', time.localtime())} Berlin: {text}\n"
        )
    return research_file("research/edge/questions.md")


# ---- the trader's settings (D143, 10.10d): one file, read by the pages (sounds, the coins watched, the setups active) and
# shown in Settings. The account numbers are kept for the record: the pages speak R (D52).
SETTINGS_FILE = os.path.join(JOURNAL_DIR, "settings.json")
SETTINGS_DEFAULTS = {
    "sounds": True,
    # D173 (19.5): the risk gate's caps beside the day stop: trades open on one side at once, trades a prop day
    "account": {
        "size": 5000,
        "passPct": 10,
        "floorPct": 6,
        "dayStopR": 1,
        "sameSideMax": 3,
        "perDayMax": 5,
        # D177, the trader's book: the most a day may lose with the open trades at their stops, the brake (a trade risks
        # half from this far down), the evaluation's first day (its first minute, set by the trader or the book's first day)
        "dayBudgetPct": 1,  # D177: the trader's own rule, 1R a day at 1 percent a trade
        "brakePct": 3,
        "maxOpen": 1,  # D177: one trade at a time
        "startAt": None,
    },
    "riskPct": 1,
    "coins": [],  # empty: every coin
    "setups": [],  # empty: every validated setup
    "retired": [],  # D157: the setup families the trader retired: no new trade, no alert, their record kept
    "paused": True,  # CLAUDE.md: a fresh start is paused, the trader starts it. D179: the trader paused the system: the detector looks for nothing new until resumed
}
_settings_lock = threading.Lock()

# D148: the notes of the day on the Journal (one text per Berlin day, saved as the trader types)
NOTES_FILE = os.path.join(JOURNAL_DIR, "notes.json")
_notes_lock = threading.Lock()


def load_notes(strict=False):
    got = (
        lab_store.read_strict(NOTES_FILE, {})
        if strict
        else read_json_file(NOTES_FILE, {})
    )
    return got if isinstance(got, dict) else {}


def note_of(day):
    if not isinstance(day, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
        raise HttpError(400, "bad_request", "A day is written YYYY-MM-DD.")
    return {"day": day, "text": str(load_notes().get(day) or "")}


def set_note(body):
    if not isinstance(body, dict):
        raise HttpError(400, "bad_request", "A note is an object.")
    day, text = body.get("day"), body.get("text")
    if not isinstance(day, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
        raise HttpError(400, "bad_request", "A day is written YYYY-MM-DD.")
    if not isinstance(text, str) or len(text) > 2000:
        raise HttpError(
            400, "bad_request", "A note is text of at most 2000 characters."
        )
    with _notes_lock:
        notes = load_notes(strict=True)
        if text.strip():
            notes[day] = text
        else:
            notes.pop(day, None)
        os.makedirs(os.path.dirname(NOTES_FILE), exist_ok=True)
        tmp = NOTES_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(notes, f, indent=1)
        lab_store.replace_file(tmp, NOTES_FILE)
    return {"day": day, "text": text}


def load_settings(strict=False):
    got = (
        lab_store.read_strict(SETTINGS_FILE, {})
        if strict
        else read_json_file(SETTINGS_FILE, {})
    )
    out = json.loads(json.dumps(SETTINGS_DEFAULTS))
    if isinstance(got, dict):
        for k, v in got.items():
            if k == "account" and isinstance(v, dict):
                out["account"].update(
                    {a: b for a, b in v.items() if a in out["account"]}
                )
            elif k in out and k != "account":
                out[k] = v
    return out


def set_settings(body):
    """The fields given change, the others stay. Each is checked: a wrong one is refused with its reason."""
    if not isinstance(body, dict):
        raise HttpError(400, "bad_request", "Settings are an object.")
    with _settings_lock:
        cur = load_settings(
            strict=True
        )  # D180: never the defaults saved over settings that could not be read
        if "sounds" in body:
            cur["sounds"] = bool(body["sounds"])
        if "paused" in body:
            cur["paused"] = bool(body["paused"])
        if "riskPct" in body:
            r = body["riskPct"]
            if not _is_number(r) or not 0.1 <= float(r) <= 5:
                raise HttpError(400, "bad_request", "Risk per trade: 0.1 to 5 percent.")
            cur["riskPct"] = float(r)
        if "account" in body:
            a = body["account"] if isinstance(body["account"], dict) else {}
            lim = {
                "size": (100, 10000000),
                "passPct": (1, 100),
                "floorPct": (1, 100),
                "dayStopR": (0.1, 10),
                "sameSideMax": (1, len(candle_store.PAIRS)),
                "perDayMax": (1, 50),
                "dayBudgetPct": (
                    0.1,
                    3,
                ),  # D177: never more than the prop's own day loss
                "brakePct": (0.5, 50),
                "maxOpen": (1, 10),
            }
            for k, (lo, hi) in lim.items():
                if k in a:
                    if not _is_number(a[k]) or not lo <= float(a[k]) <= hi:
                        raise HttpError(
                            400, "bad_request", f"Account {k}: {lo} to {hi}."
                        )
                    cur["account"][k] = float(a[k])
            if (
                "startAt" in a
            ):  # D177: the evaluation's first day, YYYY-MM-DD (D179: from midnight Berlin time) or a minute
                v = a["startAt"]
                if isinstance(v, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
                    v = int(
                        dt.datetime.fromisoformat(v)
                        .replace(tzinfo=trader_book.BERLIN)
                        .timestamp()
                        * 1000
                    )
                if not _is_number(v) or not 1.5e12 <= float(v) <= 4e12:
                    raise HttpError(
                        400, "bad_request", "Account startAt: a day written YYYY-MM-DD."
                    )
                cur["account"]["startAt"] = int(v)
        if "coins" in body:
            coins = body["coins"] if isinstance(body["coins"], list) else None
            if coins is None or any(c not in candle_store.PAIRS for c in coins):
                raise HttpError(
                    400, "bad_request", "Coins: a list of the Cockpit's coins."
                )
            cur["coins"] = sorted(set(coins))
        if "setups" in body:
            s = body["setups"] if isinstance(body["setups"], list) else None
            if s is None or len(s) > 50 or any(not isinstance(x, str) for x in s):
                raise HttpError(400, "bad_request", "Setups: a list of names.")
            cur["setups"] = sorted(
                {lab_claude.plain_text(lab_store._text(x, 120)).strip() for x in s}
                - {""}
            )
        if "retired" in body:
            s = body["retired"] if isinstance(body["retired"], list) else None
            if s is None or len(s) > 200 or any(not isinstance(x, str) for x in s):
                raise HttpError(400, "bad_request", "Retired: a list of setup names.")
            cur["retired"] = sorted(
                {lab_claude.plain_text(lab_store._text(x, 120)).strip() for x in s}
                - {""}
            )
        os.makedirs(os.path.dirname(SETTINGS_FILE), exist_ok=True)
        tmp = SETTINGS_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(cur, f, indent=1)
        lab_store.replace_file(tmp, SETTINGS_FILE)
    return cur


# ---- D158: the open forward trades ended by the server itself, from the stored minutes
DETECTOR = None  # the live detector of the server that keeps the data (None in the tests and on a second server)
REVIEWER = None  # D160: Claude's reviews of the forward losses, on the server that keeps the data
REFRESHER = (
    None  # D164: the nightly backtest refresh, on the server that keeps the data
)
PORT = 1111  # this server's port (main sets it): the refresh posts its list here
_settled = {"at": 0}
_settle_lock = threading.Lock()


def minutes_of(coin, frm, to):
    """The stored 1m candles of a coin in [frm, to], at once (never waits on Kraken). D160: read in pieces of 4000 minutes (the
    store answers 5000 at most), so a trade that runs for days is read to its end."""
    out, step = Minutes(), 4000 * 60000
    a = int(frm)
    while a <= to:
        b = min(int(to), a + step - 60000)
        got = candles().get(coin, "1m", a, b, with_forming=False, allow_fetch=False)
        out.extend(got.get("candles") or [])
        out.holes += got.get("holes") or []
        a = b + 60000
    return out


class Minutes(list):
    """Task 2.10: 1m candles with the minutes the store has no candle for (holes, [a, b] open times), which the strict player
    never reads as a quiet market."""

    def __init__(self, *rows):
        super().__init__(*rows)
        self.holes = []


# D179, the trader: "keep ... closes today (improved)": one of Live's columns, read only (server/trade_watch.py)
HOLDS = trade_watch.Holds(
    os.environ.get("NEXUS_HOLDS") or os.path.join(SETUPS_DIR, "found-system.json")
)  # the browser tests point it at a small file of their own (found-system.json is not in git)


def watch_items(items):
    """Every open live row with Closes today (the backtest's holds, server/trade_watch.py)."""
    try:
        odds = trade_watch.close_today(items, HOLDS)
    except Exception:  # noqa: BLE001 - a column is a read, never a reason the list fails
        odds = {}
    return [dict(f, closes=odds[f["id"]]) if f.get("id") in odds else f for f in items]


def settle_live():
    """Ends every open forward trade the stored minutes have ended (lab_store.settle_live). One at a time."""
    if not _settle_lock.acquire(blocking=False):
        return []
    try:
        _settled["at"] = time.time()
        lab_store.place_exits(
            LAB_DIR, minutes_of
        )  # D160: every exit on its minute, no time exit
        got = lab_store.settle_live(LAB_DIR, minutes_of)
        if got and REVIEWER is not None:
            REVIEWER.poke()  # D160: a loss may have gone to review
        return got
    finally:
        _settle_lock.release()


# D180, the trader: "closing a trade should be accurate on time, alerted and updated in the application and charts and
# everywhere, and a touch of wick is well enough": the stored minutes come once a minute and the page asks every 30 seconds, so a
# close showed 1 to 3 minutes late. While the trader's book holds an open trade, its coin's newest minutes, the one still forming
# included (a wick that touched is a touch), are read from Kraken every 10 seconds and the trade ends at once; the stored minutes
# stay the record and the check (lab_store.place_exits puts every exit on its minute).
FAST_SETTLE_S = 10


def tail_minutes(coins, now=None):
    """minutes(coin, frm, to) for lab_store.settle_live: the stored minutes, and for `coins` the last 10 minutes from Kraken with
    the one still forming."""

    def minutes(coin, frm, to):
        rows = minutes_of(coin, frm, to)
        if coin not in coins:
            return rows
        try:
            tail = (
                candles()
                .get(coin, "1m", max(int(frm), int(to) - 10 * 60000), int(to), now=now)
                .get("candles")
                or []
            )
        except Exception:  # noqa: BLE001 - Kraken out of reach: the stored minutes decide, as before
            return rows
        by = {int(r[0]): r for r in rows}
        by.update({int(r[0]): r for r in tail})
        out = Minutes(by[t] for t in sorted(by))
        # the stored minutes end where the tail begins: what the tail holds is no longer a hole
        first = int(tail[0][0]) if tail else None
        out.holes = [
            [a, b if first is None else min(b, first - 60000)]
            for a, b in getattr(rows, "holes", [])
            if first is None or a < first
        ]
        return out

    return minutes


def mine_open(items):
    """The trader's book's open trades (in it, entered, not ended)."""
    return [
        f
        for f in items
        if (f.get("book") or {}).get("book") is True
        and f.get("entry")
        and not (f.get("result") or {}).get("exit")
        and (f.get("live") or {}).get("state") in ("active", "entry")
    ]


def settle_mine():
    """One fast settle of the trader's open trades; returns the ids ended (the alerts follow at once)."""
    items, _ = book_now()
    coins = {f["coin"] for f in mine_open(items)}
    if not coins or not _settle_lock.acquire(blocking=False):
        return []
    try:
        got = lab_store.settle_live(LAB_DIR, tail_minutes(coins))
    finally:
        _settle_lock.release()
    if got:
        if NOTIFIER is not None:
            NOTIFIER.after_book(*book_now())
        if REVIEWER is not None:
            REVIEWER.poke()
    return got


def check_alerts(minutes=None, now=None, toast=None):
    """D182, the trader: "the application should be able to function fully without the browser": the price alerts are checked
    by the server too, every 10 seconds on each coin's newest minutes (the one forming included): the first minute after the
    alert was set whose range reaches its price fires it (a wick touch, as a trade's close). With no page open, a Windows
    notification says it; the page reads it fired and never fires it again. Returns the alerts fired."""
    now = int(time.time() * 1000) if now is None else now
    armed = [
        a
        for a in load_alerts()
        if not a.get("firedAt") and _is_number(a.get("price")) and a.get("coin")
    ]
    if not armed:
        return []
    minutes = minutes or tail_minutes({a["coin"] for a in armed}, now=now)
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
    if fired and not notify.page_open(now):
        for a in fired:
            (toast or notify.deliver)(
                f"{a['coin']} reached {a['price']:g}", a.get("name") or "Price alert"
            )
    return fired


class FastSettle(threading.Thread):
    def __init__(self, every=FAST_SETTLE_S, log=None):
        super().__init__(daemon=True, name="fast-settle")
        self.every, self.log, self._halt = every, log, threading.Event()

    def stop(self):
        self._halt.set()

    def run(self):
        while not self._halt.wait(self.every):
            try:
                settle_mine()
            except Exception as e:  # noqa: BLE001 - the next round tries again; the detector's settle stays the backstop
                if self.log:
                    self.log("fast settle: %s", e)
            try:
                check_alerts()
            except Exception as e:  # noqa: BLE001 - the next round tries again; an open page checks them too
                if self.log:
                    self.log("price alerts: %s", e)


def history_progress():
    """D169: the least of every coin's minutes (ms), how far the catch up's candles reach; None without the history."""
    local = candles().local
    if local is None:
        return None
    ends = []
    for coin in candle_store.PAIRS:
        try:
            end = local.covered_until(coin)
        except Exception:  # noqa: BLE001 - a coin that cannot be read does not hold the others
            continue
        if end is not None:
            ends.append(end)
    return min(ends) if ends else None


def heartbeat_line(now_ms=None):
    """The hourly sign of life (2026-11-06): how far the history reaches and what the detector does, in one line."""
    now_ms = now_ms or int(time.time() * 1000)
    end = history_progress()
    if end is None:
        hist = "no history"
    else:
        late = (now_ms - end) / 60000
        hist = (
            f"history to {dt.datetime.fromtimestamp(end / 1000, console_log.BERLIN):%H:%M} on all {len(candle_store.PAIRS)} markets"
            + (f" ({round(late)} min behind)" if late > 3 else "")
        )
    if DETECTOR is None:
        det = "detector off"
    elif load_settings().get("paused"):
        det = "detector paused"
    else:
        n = setups_count()
        det = (
            f"detector running, {n} setup{'s' if n != 1 else ''}"
            if n
            else "detector running, no setup yet"
        )
    return f"{hist}, {det}"


class Heartbeat(threading.Thread):
    def __init__(self, every=3600.0):
        super().__init__(daemon=True, name="heartbeat")
        self.every, self.say, self._halt = (
            every,
            console_log.job("server"),
            threading.Event(),
        )

    def run(self):
        while not self._halt.wait(self.every):
            try:
                self.say(heartbeat_line(), level=logging.INFO)
            except Exception as e:  # noqa: BLE001 - a sign of life never stops the server
                self.say(f"the hourly status could not be read: {e}")


def history_ready(at_ms):
    """D182: True when every coin's stored minutes reach `at_ms` (the 5m close a run reads)."""
    local = candles().local
    if local is None:
        return True
    for coin in candle_store.PAIRS:
        try:
            end = local.covered_until(coin)
        except Exception:  # noqa: BLE001 - a coin that cannot be read does not hold the others
            continue
        if end is not None and end < at_ms:
            return False
    return True


def history_fresh():
    """True when every coin's minutes reach the last few minutes (the keeper caught up after a wake)."""
    local = candles().local
    if local is None:
        return True
    now = int(time.time() * 1000)
    for coin in candle_store.PAIRS:
        try:
            end = local.covered_until(coin)
        except Exception:  # noqa: BLE001 - a coin that cannot be read does not hold the others
            continue
        if end is None or now - end > 6 * 60000:
            return False
    return True


def _jsonl(path):
    try:
        with open(path, encoding="utf-8") as f:
            return [json.loads(x) for x in f if x.strip()]
    except (OSError, ValueError):
        return []


def day_log(day=None):
    """D168, the trader: "there's no assurance on what's going on behind the scenes": one Berlin day of the system, each moment
    at its minute: every check of the detector (said once with its count, each failure apart), every setup that started forming
    and how it ended, every entry and every exit. Newest first."""
    berlin = zoneinfo.ZoneInfo("Europe/Berlin")
    d = dt.date.fromisoformat(day) if day else dt.datetime.now(berlin).date()
    t0 = int(dt.datetime(d.year, d.month, d.day, tzinfo=berlin).timestamp() * 1000)
    t1 = t0 + 86400000
    inside = lambda t: isinstance(t, (int, float)) and t0 <= t < t1  # noqa: E731
    runs = [
        r
        for r in _jsonl(os.path.join(LAB_DIR, "detector-runs.jsonl"))
        if inside(r.get("at"))
    ]
    events = []
    for r in runs:
        if not r.get("ok"):
            events.append(
                {
                    "t": r["at"],
                    "kind": "error",
                    "text": f"A check failed: {r.get('error') or 'no answer'}",
                }
            )
        elif r.get("added"):
            events.append(
                {
                    "t": r["at"],
                    "kind": "check",
                    "text": f"A check found {r['added']} new {'row' if r['added'] == 1 else 'rows'}",
                }
            )
    for m in _jsonl(os.path.join(LAB_DIR, "live-moments.jsonl")):
        if inside(m.get("t")):
            events.append(m)
    # D179: which rows were the trader's own (the book took them), so the log can show them apart
    try:
        mine = {
            k
            for k, v in book_now()[1]["marks"].items()
            if (v or {}).get("book") is True
        }
    except Exception:  # noqa: BLE001 (the log never fails on the book)
        mine = set()
    for f in visible_findings():
        if f.get("source") != "live" or not f.get("entry"):
            continue
        base = {
            "id": f["id"],
            "coin": f.get("coin"),
            "side": f.get("side"),
            "tf": f.get("tf"),
            "kz": f.get("kz"),
            "family": setup_family(f.get("setup")),
            "mine": f["id"] in mine,
        }
        if inside(f.get("orderAt")):
            events.append(
                dict(
                    base,
                    t=f["orderAt"],
                    kind="entry",
                    text=f"Entered at {f['entry']:g}, stop {f.get('stop'):g}, target {f.get('target'):g}",
                )
            )
        r = f.get("result") or {}
        if r.get("exit") and inside(r.get("at")):
            R = r.get("R")
            events.append(
                dict(
                    base,
                    t=r["at"],
                    kind="won" if (R or 0) > 0 else "lost",
                    text=f"{'Won' if (R or 0) > 0 else 'Lost'} {R:+.1f}R at its {r['exit']}"
                    if isinstance(R, (int, float))
                    else f"Ended at its {r['exit']}",
                )
            )
    events.sort(key=lambda e: -e["t"])
    ok = [r for r in runs if r.get("ok")]
    return {
        "day": d.isoformat(),
        "checks": {
            "n": len(runs),
            "ok": len(ok),
            "failed": len(runs) - len(ok),
            "first": runs[0]["at"] if runs else None,
            "last": runs[-1]["at"] if runs else None,
        },
        "events": events,
    }


_brief = {"at": 0.0, "v": None}


def account_brief():
    """D179: the account in a few numbers for the top bar (the book's state), computed at most every 15 seconds."""
    if time.time() - _brief["at"] < 15 and _brief["v"] is not None:
        return _brief["v"]
    items, bk = book_now()
    st = bk["state"]
    # the trader, 2026-10-24: today is the trades that STARTED today, wherever they close (their result at the risk each took)
    d0 = st["today"].get("dayStart") or 0
    today_pct = sum(
        (f.get("result") or {}).get("R") * ((f.get("book") or {}).get("risk") or 0)
        for f in items
        if (f.get("book") or {}).get("book") is True
        and (f.get("orderAt") or 0) >= d0
        and isinstance((f.get("result") or {}).get("R"), (int, float))
    )
    v = {
        "n": st["account"],
        "equityPct": st["equityPct"],
        "targetPct": st["targetPct"],
        "floorPct": st["floorPct"],
        "todayPct": round(today_pct, 4),
        "lostPct": st["today"]["lostPct"],
        "budgetPct": st["today"]["budgetPct"],
        "stopped": st["today"]["stopped"],
        "open": st["open"],
    }
    _brief.update(at=time.time(), v=v)
    return v


def live_status():
    """What the page needs to trust what it shows (D158): the detector's state, and (D166) last night's self-check and refresh,
    so the top bar says when the system found a fault in itself."""
    out = (
        {"lastRunAt": None, "catchingUp": False, "detector": False}
        if DETECTOR is None
        else dict(DETECTOR.status(), detector=True)
    )
    out["paused"] = bool(load_settings().get("paused"))  # D179
    try:
        out["account"] = account_brief()
    except Exception as e:  # noqa: BLE001 (the status always answers: the chip must never go blank)
        log.warning("the account summary failed: %s", e)
        out["account"] = None
    v = backtest_refresh.self_check_last()
    out["selfCheck"] = (
        {
            "ok": bool(v.get("ok")),
            "at": v.get("endedAt"),
            "problems": v.get("problems") or [],
        }
        if v
        else None
    )
    if REFRESHER is not None:
        st = REFRESHER.status()
        out["refresh"] = {
            "failed": bool(st.get("failed") or st.get("lastError")),
            "at": st.get("lastEndedAt"),
            "error": (st.get("lastError") or "")[-200:] or None,
        }
    return out


def check_finding(fid):
    """D157, the trader: "review it, make sure it's accurate": a system trade read again on the 1m candles. From the order (a
    market entry at the confirmation's close) the first minute that reaches the stop or the target ends it; a minute that
    reaches both counts the stop (the journal's rule). The answer says what the candles say and whether the record agrees."""
    f = next((x for x in lab_store.findings(LAB_DIR) if x.get("id") == fid), None)
    if f is None:
        raise HttpError(404, "not_found", "No such trade.")
    side, entry, stop, target = (
        f.get("side"),
        f.get("entry"),
        f.get("stop"),
        f.get("target"),
    )
    if not (entry and stop and target) or side not in (1, -1):
        return {"checked": False, "why": "no position"}
    # D161, D165: no time exit: every stored minute from the order to now, read in pieces (the check stopped at 36 hours and
    # called a trade that reached its target at 45 hours "not ended")
    start, now = int(f["orderAt"]), int(time.time() * 1000)
    stored = minutes_of(f["coin"], start, now)
    rows = Minutes(c for c in stored if c[0] >= start)
    rows.holes = getattr(stored, "holes", [])
    if not rows:
        return {"checked": False, "why": "no 1m candles"}
    got = (
        lab_store.outcome_from_minutes(
            f, rows, now, lab_store.coin_tick(f["coin"], minutes_of, start)
        )
        or {}
    )
    exit_, at, r = got.get("exit"), got.get("at"), got.get("R")
    if exit_ == "target":
        r = round(r, 2)
    rec = f.get("result") or {}
    same_exit = exit_ == rec.get("exit") if rec.get("exit") else exit_ is None
    # the record stamps an exit with the 5m candle it fell in, the check with its minute
    same_time = (
        exit_ is None
        or not rec.get("at")
        or exit_ == "time"
        or int(rec["at"]) - 60000 <= at < int(rec["at"]) + 5 * 60000
    )
    return {
        "checked": True,
        "exit": exit_,
        "at": at,
        "R": r,
        "minutes": len(rows),
        "agrees": bool(same_exit and same_time),
        "recorded": {"exit": rec.get("exit"), "at": rec.get("at"), "R": rec.get("R")},
    }


def setup_family(setup):
    """The family of a setup's name: the words before the first comma, without "(forming)" (as the pages group them)."""
    s = str(setup or "")
    for tail in (" (forming)", " (near)"):  # D162
        s = s[: -len(tail)] if s.endswith(tail) else s
    return s.split(", ")[0]


SETUPS_FILE = (
    os.environ.get("NEXUS_AUTOPSY_SETUPS") or os.path.join(SETUPS_DIR, "setups.json")
)  # the detector reads the same (tools/detect-live.js); the tests point it at an empty place
_active = {"key": None, "keys": frozenset()}


def running_setups():
    """The setups the detector runs (setups.json), an empty list when there are none yet or no file."""
    data = read_json_file(SETUPS_FILE, {}) or {}
    got = data.get("setups") if isinstance(data, dict) else data
    return got if isinstance(got, list) else []


NO_SETUPS = backtest_refresh.NO_SETUPS  # one sentence for every page and API


def active_setup_keys():
    """D164: the keys of the setups the detector runs now (setups.json), read again when the file changes."""
    try:
        st = os.stat(SETUPS_FILE)
        key = (st.st_mtime_ns, st.st_size)
    except OSError:
        _active["key"] = None  # no file: no setup is known to have left
        return frozenset()
    if _active["key"] != key:
        data = read_json_file(SETUPS_FILE, {}) or {}
        _active["keys"] = frozenset(
            str(s.get("key") or "").lower() for s in data.get("setups") or []
        )
        _active["key"] = key
    return _active["keys"]


MAKE_VERSION = os.environ.get("NEXUS_MAKE_VERSION") or os.path.join(
    SETUPS_DIR, "make_version.py"
)  # the tests point both at stand-ins (tests/test_cycle.py)
IMPORT_FOUND = os.environ.get("NEXUS_IMPORT_FOUND") or os.path.join(
    SETUPS_DIR, "import_found.js"
)  # neither is in the clean start: the research writes them with its first setup
_version_lock = threading.Lock()


def refresher_ready(job):
    """A job of the Improve page needs a setup to rebuild or check (backtest_refresh.Refresher.missing), else a sentence."""
    missing = getattr(REFRESHER, "missing", None)
    say = missing(job) if missing else None
    if say:
        raise HttpError(409, "no_setups", say)


def need_scripts():
    """A setup's change needs the research's scripts beside the setups. Before they exist, a sentence, never a crash."""
    if not (os.path.isfile(MAKE_VERSION) and os.path.isfile(IMPORT_FOUND)):
        raise HttpError(409, "no_setups", NO_SETUPS)


def improve_log(line):
    """D168: one line of the Improve page's history (the jobs write theirs through backtest_refresh.Refresher.record)."""
    try:
        with open(
            os.path.join(JOURNAL_DIR, "improve-history.jsonl"), "a", encoding="utf-8"
        ) as f:
            f.write(json.dumps(line) + chr(10))
    except OSError:
        pass


def use_proposal(body):
    """D169: Use it on a proposal of Improve from the losses: make_version.py apply-proposal reads the judge and the forward
    rule again, writes the new version or the new setup, then the Backtest list takes its trades. Its line in the history."""
    key, index = str((body or {}).get("key") or ""), (body or {}).get("index")
    if not key or not isinstance(index, int):
        raise HttpError(
            400, "bad_request", "Send the setup's key and the proposal's number."
        )
    need_scripts()
    path = os.path.join(backtest_refresh.LOCAL, "losses-last.json")
    if not os.path.exists(path):
        raise HttpError(409, "no_losses", "Run Improve from the losses first.")
    if not _version_lock.acquire(blocking=False):
        raise HttpError(
            409, "busy", "Another change is being made. Try again in a minute."
        )
    t0 = int(time.time() * 1000)
    try:
        r = run_script(
            [sys.executable, MAKE_VERSION, "apply-proposal", key, path, str(index)],
            "Using the proposal",
            3600,
            env={**os.environ, "NEXUS_URL": f"http://127.0.0.1:{PORT}"},
        )
        got = _last_json(r.stdout)
        if r.returncode != 0 or "error" in got:
            fail = script_failed(r, "Using the proposal")
            err = fail.message
            improve_log(
                {
                    "job": "proposal-use",
                    "startedAt": t0,
                    "endedAt": int(time.time() * 1000),
                    "ok": False,
                    "key": key,
                    "error": err[:300],
                }
            )
            raise fail
        imp = run_script(
            ["node", IMPORT_FOUND, f"http://127.0.0.1:{PORT}", "--keep-edge"],
            "Taking its trades into the Backtest list",
            600,
        )
        if imp.returncode != 0:
            log.warning(
                "import-found failed: %s", (imp.stderr or imp.stdout or "")[-2000:]
            )
            raise HttpError(
                500,
                "import_failed",
                f"{got.get('key')} is made and runs, but the Backtest list could not take its trades. The server log says why.",
            )
        improve_log(
            {
                "job": "proposal-use",
                "startedAt": t0,
                "endedAt": int(time.time() * 1000),
                "ok": True,
                "key": key,
                "result": {
                    k: got.get(k)
                    for k in ("key", "from", "kind", "change", "n", "win", "trades")
                },
            }
        )
        return got
    finally:
        _version_lock.release()


def setup_version(body, what):
    """A change tested or used, and its line in the history, whatever happened (D168)."""
    t0 = int(time.time() * 1000)
    line = {
        "job": "change-" + what,
        "startedAt": t0,
        "key": (body or {}).get("key"),
        "change": (body or {}).get("change"),
    }
    try:
        got = _setup_version(body, what)
    except HttpError as e:
        improve_log(
            dict(
                line,
                endedAt=int(time.time() * 1000),
                ok=False,
                error=str(e.message)[:300],
            )
        )
        raise
    if what == "test":
        res = {
            "usable": any(c.get("usable") for c in got.get("changes") or []),
            "changes": [
                {k: c.get(k) for k in ("change", "n", "win", "usable", "better")}
                | {
                    "forward": {
                        k: (len(v) if isinstance(v, list) else v)
                        for k, v in (c.get("forward") or {}).items()
                    }
                }
                for c in got.get("changes") or []
            ],
            "say": got.get("say"),
        }
    else:
        res = {k: got.get(k) for k in ("key", "from", "n", "win", "trades")}
    improve_log(dict(line, endedAt=int(time.time() * 1000), ok=True, result=res))
    return got


def _setup_version(body, what):
    """D165, the trader: "reviewing a forward test that lost, I can adjust it in a way that creates a fresh backtesting, and if
    it scores great, it becomes a fresh start for that setup": test one change of a setup on the four years, or apply a change
    that passed (a new version, its own Backtest trades, the old version's forward trades archived). No Claude."""
    key, change = (
        str((body or {}).get("key") or ""),
        str((body or {}).get("change") or ""),
    )
    if not key or not change:
        raise HttpError(400, "bad_request", "Send the setup's key and the change.")
    need_scripts()
    if not _version_lock.acquire(blocking=False):
        raise HttpError(409, "busy", "Another test is running. Try again in a minute.")
    try:
        # D168: its forward trades from this server; D166: a refusal is said as JSON on its error stream (SystemExit), read from
        # there too, so the page shows the words, never the raw JSON
        r = run_script(
            [sys.executable, MAKE_VERSION, what, key, change],
            "The test",
            3600,
            env={**os.environ, "NEXUS_URL": f"http://127.0.0.1:{PORT}"},
        )
        got = _last_json(r.stdout)
        if r.returncode != 0 or "error" in got:
            raise script_failed(r, "The test")
        if what == "apply":
            imp = run_script(
                ["node", IMPORT_FOUND, f"http://127.0.0.1:{PORT}", "--keep-edge"],
                "Taking its trades into the Backtest list",
                600,
            )
            # D166: a version whose trades did not reach the Backtest list is said, never left stale without a word
            if imp.returncode != 0:
                log.warning(
                    "import-found failed: %s", (imp.stderr or imp.stdout or "")[-2000:]
                )
                raise HttpError(
                    500,
                    "import_failed",
                    f"Version {got.get('key')} is made and runs, but the Backtest list could not take its trades. The server log says why.",
                )
        return got
    finally:
        _version_lock.release()


def _last_json(text):
    """The last JSON object a script printed on a stream (its answer or its refusal), {} when none."""
    for line in reversed((text or "").strip().splitlines()):
        try:
            v = json.loads(line)
            return v if isinstance(v, dict) else {}
        except ValueError:
            continue
    return {}


def run_script(args, what, timeout, env=None):
    """D180: a script the server runs for a request. A timeout is a 504 in words; the run itself is returned."""
    try:
        return subprocess.run(
            args, env=env, capture_output=True, text=True, timeout=timeout
        )
    except subprocess.TimeoutExpired:
        log.warning("%s ran longer than %s seconds and was stopped", what, timeout)
        raise HttpError(
            504, "script_timeout", f"{what} took too long and was stopped."
        ) from None


def script_failed(r, what):
    """D180: a script that refused says why in its own words (400); one that crashed is a 500 in plain words, its traceback
    in the server's log, never on the page."""
    got = _last_json(r.stdout)
    err = got.get("error") or _last_json(r.stderr).get("error")
    if err:
        return HttpError(400, "bad_request", str(err))
    log.warning("%s failed (exit %s): %s", what, r.returncode, (r.stderr or "")[-2000:])
    return HttpError(500, "script_failed", f"{what} failed. The server log says why.")


def finding_key(f):
    """The setup key a detector row was raised by (live|COIN|autopsy|KEY|...), or None for a forming, near or older row."""
    parts = str(f.get("id") or "").split("|")
    return parts[3].lower() if len(parts) > 4 and parts[2] == "autopsy" else None


def archived(f):
    """D164, the trader: "once we correct a setup, the forward and backtesting have to be fresh": a forward trade of a setup
    the detector no longer runs (it left, or a new version replaced it) is archived: out of Forward, Live and Statistics, kept
    in the file, its review kept in Reviews."""
    if f.get("source") != "live":
        return False
    if str(f.get("id") or "").split("|")[2:3] in (["london"], ["london-forming"]):
        return (
            os.environ.get("NEXUS_LONDON_SETUP") != "1"
        )  # D165: the London setup left the detector
    k = finding_key(f)
    keys = active_setup_keys()
    # D183: a setups file that holds no setup (the archive of the setups built on broken levels) means every setup left; a
    # missing file means nothing is known, and nothing is archived
    if bool(k) and (bool(keys) or _active["key"] is not None) and k not in keys:
        return True
    # D173: a trade ordered before its setup ran live was never a live trade (a setup used during the day filled in the day's
    # earlier trades: ATOM L201 on 2026-10-21): history, out of the forward test
    return (
        bool(k)
        and bool(f.get("entry"))
        and (f.get("orderAt") or 0) < _since_cached().get(k, 0)
    )


def book_config():
    """D177: the book's settings from the trader's: risk a trade, the day's budget, the brake, the target and the floor."""
    st = load_settings()
    a = st.get("account") or {}
    risk = float(st.get("riskPct") or trader_book.DEFAULTS["riskPct"])
    return {
        "riskPct": risk,
        "dayBudgetPct": float(
            a.get("dayBudgetPct") or trader_book.DEFAULTS["dayBudgetPct"]
        ),
        "brakeAtPct": -float(a.get("brakePct") or 3),
        "brakeRiskPct": risk / 2,
        "floorPct": -float(a.get("floorPct") or 6),
        "targetPct": float(a.get("passPct") or 10),
        "maxOpen": int(a.get("maxOpen") or 1),
    }


def book_start(now_ms):
    """The evaluation's first minute: the trader's day, else the book's first day (written then, so the path never resets)."""
    a = load_settings().get("account") or {}
    if isinstance(a.get("startAt"), (int, float)):
        return int(a["startAt"])
    day = trader_book.day_start(now_ms)  # D179: the day starts at midnight Berlin time
    try:
        set_settings({"account": {"startAt": int(day)}})
    except HttpError:
        pass
    return int(day)


def book_of(items, now_ms=None):
    """D177, D179: the trader's book over the live trades (`items` already folded): the marks, the state and every account.
    It only reads the scout's rows (D179: the bodyguard never writes to them)."""
    now_ms = now_ms or int(time.time() * 1000)
    return trader_book.book(
        [f for f in items if f.get("source") == "live" and not f.get("archived")],
        book_config(),
        now=now_ms,
        start=book_start(now_ms),
        rank=_pick_order(),  # D176's order: the family's four year record, then the setup's trades
    )


def book_now():
    """The live trades as the page reads them, each with the book's verdict, and the book's state."""
    items = [f for f in visible_findings() if f.get("source") == "live"]
    folds = forward_folds(items)
    items = [
        dict(f, folded=folds[f["id"]]) if f.get("id") in folds else f for f in items
    ]
    bk = book_of(items)
    return [
        dict(f, book=bk["marks"][f["id"]]) if f.get("id") in bk["marks"] else f
        for f in items
    ], bk


def book_items():
    return book_now()[0]


def accounts_api():
    """D179, the Accounts page: every account the book played, from its first minute, each with its trades as they went."""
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
                    family=setup_family(f.get("setup")),
                    style=styles.style_of(f),  # a trade with no style is a Day one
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
    """D179, the trader: "a reset button in settings ... so it starts new forward trades and we start clean with the
    account": every file it touches copied into data/backups/fresh-<when>/ first, then the forward test, the reviews, the
    bin, the logs and the accounts go. The setups, the families, the backtest and the hand journal stay."""
    if (
        not isinstance(body, dict)
        or str(body.get("confirm") or "").strip().upper() != "START FRESH"
    ):
        raise HttpError(400, "bad_request", "Type START FRESH to start fresh.")
    stamp = time.strftime("%Y%m%d-%H%M%S")
    backup = os.path.join(JOURNAL_DIR, "backups", f"fresh-{stamp}")
    os.makedirs(backup, exist_ok=True)
    if os.path.exists(SETTINGS_FILE):
        shutil.copy2(SETTINGS_FILE, os.path.join(backup, "settings.json"))
    try:
        reviews = len(lab_store.load(LAB_DIR))
    except Exception:  # noqa: BLE001 (a file that cannot be read is still backed up and cleared)
        reviews = 0
    got = lab_call(lab_store.start_fresh, backup)
    now_ms = int(time.time() * 1000)
    set_settings({"account": {"startAt": now_ms}})
    _MEMO.clear()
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


NOTIFIER = None  # D177: set where the detector starts (notify.Notifier on LAB_DIR)


def visible_findings():
    """The findings the pages read: the archived forward trades left out."""
    return [f for f in lab_call(lab_store.findings) if not archived(f)]


def _pick_order():
    """D176: the order a take's readings are picked in, the backtest's own (system_gate.system_of): the family's four year
    record (its lower bound, family-backtest.json), then the setup with more backtest trades. Fixed by the research, never by
    the forward results, so the forward test cannot pick its own winners."""
    fb = (
        read_json_file(
            os.path.join(os.path.dirname(SETUPS_FILE), "family-backtest.json"), {}
        )
        or {}
    ).get("families") or []
    lb = {
        b["family"]: edge_stats.lower_bound(
            (b.get("rank") or b)["won"], (b.get("rank") or b)["n"]
        )
        for b in fb
    }
    n = {
        str(s.get("key") or "").lower(): s.get("n") or 0
        for s in (read_json_file(SETUPS_FILE, {}) or {}).get("setups") or []
    }
    return lambda f: (
        -lb.get(setup_family(f.get("setup")), 0.0),
        -n.get(finding_key(f) or "", 0),
        f.get("orderAt") or 0,
        str(f.get("id")),
    )


def forward_folds(items):
    """D176, the trader: "two forward tests with same coin and almost same time": the forward test as the backtest counts it.
    Per take (one coin, one level taken at one moment) one trade, the best ranked reading; per coin one trade at a time (a take
    while the coin's trade runs is skipped). The others: {id: {"into": the trade kept, "why": "same take" or "busy coin"}}."""
    trades = [
        f
        for f in items
        if f.get("source") == "live" and f.get("entry") and not f.get("archived")
    ]
    order = _pick_order()
    by_take = {}
    for f in trades:
        by_take.setdefault(
            (f.get("coin"), f.get("touchAt") or f.get("orderAt")), []
        ).append(f)
    out, picked = {}, []
    for xs in by_take.values():
        xs.sort(key=order)
        picked.append(xs[0])
        for x in xs[1:]:
            out[x["id"]] = {"into": xs[0]["id"], "why": "same take"}
    picked.sort(key=lambda f: (f.get("orderAt") or 0, str(f.get("id"))))
    busy = {}
    for f in picked:
        held = busy.get(f.get("coin"))
        if held and (f.get("orderAt") or 0) < held[1]:
            out[f["id"]] = {"into": held[0], "why": "busy coin"}
            continue
        r = f.get("result") or {}
        busy[f.get("coin")] = (
            f["id"],
            r.get("at") if isinstance(r.get("at"), (int, float)) else float("inf"),
        )
    return out


def forward_findings():
    """The findings the records read (Statistics, the families, the setups' ranks): the visible ones without the folded
    forward readings (D176)."""
    items = visible_findings()
    folds = forward_folds(items)
    return [f for f in items if f.get("id") not in folds]


# D173, the trader: "it was forming since 11 a.m. Then boom, it was added to a trade ... it entered long time ago": a setup that
# joined the detector during the day (ATOM L201, used at 15:01 on 2026-10-21) brought that day's trades from before it ran, its
# 11:40 order shown at 15:06 as a forward trade already near its stop. The forward test holds what the system took live: each
# setup's first moment live is kept (data/lab/setup-since.json, stamped the first time the server sees its key) and a trade
# ordered before it never enters.
def _since_path():
    return os.path.join(
        LAB_DIR, "setup-since.json"
    )  # LAB_DIR is set further down (and by the tests)


def setup_since(now=None):
    """Each running setup's first moment live, in ms: the keys of setups.json, a new one stamped now. The first time the file is
    made, the setups running then count from the start (0)."""
    keys = active_setup_keys()
    path = _since_path()
    have = read_json_file(path, None)
    first = not isinstance(have, dict)
    have = {} if first else dict(have)
    t = int(time.time() * 1000) if now is None else int(now)
    new = [k for k in keys if k not in have]
    for k in new:
        have[k] = 0 if first else t
    if new:
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(have, fh, indent=1, sort_keys=True)
        lab_store.replace_file(tmp, path)
    return have


_since = {"key": None, "map": {}}


def _since_cached():
    """setup-since.json read again only when the file changes (archived() asks for every finding)."""
    try:
        st = os.stat(_since_path())
        key = (st.st_mtime_ns, st.st_size)
    except OSError:
        return {}
    if _since["key"] != key:
        _since["map"] = read_json_file(_since_path(), {}) or {}
        _since["key"] = key
    return _since["map"]


def drop_before_live(items):
    """D173: a detector trade of a setup ordered before that setup ran live stays out (forming and ended rows carry no setup key
    and pass), unless it is already in the list."""
    since = setup_since()
    have = None
    out = []
    for x in items:
        k = finding_key(x) if isinstance(x, dict) else None
        if k and x.get("entry") and (x.get("orderAt") or 0) < since.get(k, 0):
            if have is None:
                have = {f.get("id") for f in lab_store.findings(LAB_DIR)}
            if x.get("id") not in have:
                continue
        out.append(x)
    return out


def live_keep(items):
    """D173: what the server lets in of the detector's rows: a retired family's new rows out (D157, it was only applied to the
    HTTP import, never to the detector's own run), a setup's trades from before it ran live out."""
    return drop_before_live(drop_retired(items))


def risk_gate(items, account):
    """D173 (19.5), the trader: a gate between a trade and "take it", as a label (the forward test keeps every trade). Each live
    trade, in the order it came, as if every trade the system showed was taken, one per take: BLOCK when the prop day's losses
    already reach the day stop, when as many trades are already open on its side as the cap, or when the day already holds the
    cap of trades. Returns {id: {"ok": bool, "why": [..]}}."""
    day_stop = float(account.get("dayStopR") or 1)
    side_max = int(account.get("sameSideMax") or 3)
    day_max = int(account.get("perDayMax") or 5)
    # D176: the trades the system takes (one per take, one per coin at a time); a folded reading carries no verdict of its own
    folds = forward_folds(items)
    rows = sorted(
        (
            f
            for f in items
            if f.get("source") == "live"
            and f.get("entry")
            and isinstance(f.get("orderAt"), (int, float))
            and f.get("id") not in folds
        ),
        key=lambda f: (f["orderAt"], str(f.get("id"))),
    )
    taken, out = [], {}
    for f in rows:
        t = f["orderAt"]
        day = trader_book._day(t)  # D179: the day starts at midnight Berlin time
        today = [g for g in taken if trader_book._day(g["orderAt"]) == day]
        lost = -sum(
            (g.get("result") or {}).get("R") or 0
            for g in today
            if ((g.get("result") or {}).get("R") or 0) < 0
            and ((g.get("result") or {}).get("at") or 0) <= t
        )
        opened = [
            g
            for g in taken
            if g.get("side") == f.get("side")
            and g["orderAt"] <= t
            and not (((g.get("result") or {}).get("at") or float("inf")) <= t)
        ]
        open_side = len(opened)
        # D176: the trades by name, as they stood when this one entered (one of them may have closed since)
        names = [g.get("coin") for g in opened]
        named = (
            ", ".join(names[:-1]) + " and " + names[-1]
            if len(names) > 1
            else "".join(names)
        )
        why = []
        side = "longs" if f.get("side") == 1 else "shorts"
        if lost >= day_stop:
            why.append(f"today's loss already reached your limit of {day_stop:g}R")
        if open_side >= side_max:
            why.append(
                f"{open_side} {side} were open when it entered ({named}) and your limit is {side_max} at once"
            )
        if len(today) >= day_max:
            why.append(
                f"{len(today)} trades were already taken today and your limit is {day_max} a day"
            )
        out[f["id"]] = {"ok": not why, "why": why}
        if not why:  # D176: a blocked trade is one you skip: it is not open and takes no place in the day
            taken.append(f)
    return out


def drop_retired(items):
    """D157: a retired family raises no new trade: the detector's rows of it stay out, unless the trade is already in the
    list (an open one runs to its end and keeps its record)."""
    retired = set(load_settings().get("retired") or [])
    if not retired:
        return items
    have = {x.get("id") for x in lab_store.findings(LAB_DIR)}
    return [
        x
        for x in items
        if not isinstance(x, dict)
        or setup_family(x.get("setup")) not in retired
        or (x.get("id") in have and x.get("entry"))
    ]


# ---- the setups' numbers (D143, 10.10d): every setup name in Found and in the Review, with its record. The Playbook, the
# Review's Similar trades and Analytics (the backtest beside the live trades) read the same numbers.
def _record(rs):
    done = [r for r in rs if isinstance(r, (int, float))]
    n = len(done)
    return {
        "n": n,
        "won": sum(1 for r in done if r > 0),
        "avgR": round(sum(done) / n, 2) if n else None,
        "totalR": round(sum(done), 2) if n else 0,
    }


def _stem(name):
    return re.sub(r",\s*target.*$", "", (name or "").strip().lower())


def setup_records():
    found, mine = {}, {}
    for f in lab_store.findings(LAB_DIR):
        name = (f.get("setup") or "").replace(" (forming)", "").replace(" (near)", "")
        if not name:
            continue
        r = (f.get("result") or {}).get("R")
        found.setdefault(name, []).append(r if isinstance(r, (int, float)) else None)
    for t in lab_store.load(LAB_DIR):
        if t.get("deletedAt") or t.get("source") != "mine" or not t.get("name"):
            continue
        r = (t.get("result") or {}).get("R")
        mine.setdefault(t["name"], []).append(
            r if isinstance(r, (int, float)) else None
        )
    names = sorted(set(found) | set(mine), key=lambda k: -len(found.get(k, [])))
    return [
        {
            "name": k,
            "found": dict(
                _record(found.get(k, [])),
                open=sum(1 for r in found.get(k, []) if r is None),
            ),
            "mine": _record(mine.get(k, [])),
        }
        for k in names
    ]


def similar_trades(trade_id):
    """The trades that carry the same name as this one: the trader's own (each listed) and Found's record under the name,
    exact or by its stem (the name before ", target")."""
    trades = lab_store.load(LAB_DIR)
    t = next((x for x in trades if x.get("id") == trade_id), None)
    if t is None:
        raise HttpError(404, "not_found", "No such trade.")
    name = (t.get("name") or "").strip()
    if not name:
        return {"name": "", "mine": [], "found": None}
    mine = [
        {
            "id": x["id"],
            "coin": x.get("coin"),
            "side": x.get("side"),
            "entryTime": x.get("entryTime"),
            "R": (x.get("result") or {}).get("R"),
            "grade": x.get("grade"),
            "submitted": bool(x.get("submitted")),
        }
        for x in trades
        if x.get("source") == "mine"
        and not x.get("deletedAt")
        and x.get("id") != trade_id
        and (x.get("name") or "").strip().lower() == name.lower()
    ]
    mine.sort(key=lambda x: -(x.get("entryTime") or 0))
    recs = setup_records()
    hit = next(
        (r for r in recs if r["name"].lower() == name.lower() and r["found"]["n"]),
        None,
    ) or next(
        (r for r in recs if _stem(r["name"]) == _stem(name) and r["found"]["n"]), None
    )
    return {
        "name": name,
        "mine": mine,
        "found": dict(hit["found"], name=hit["name"])
        if hit and hit["found"]["n"]
        else None,
    }


# ---- price alerts (D143, Part 2 of the edge program): one file, every coin, set by the trader on the chart or in the list
ALERTS_FILE = os.path.join(JOURNAL_DIR, "alerts.json")
MAX_ALERTS = 200
_alerts_lock = threading.Lock()


def load_alerts(strict=False):
    items = (
        lab_store.read_strict(ALERTS_FILE, [])
        if strict
        else read_json_file(ALERTS_FILE, [])
    )
    return items if isinstance(items, list) else []


def _write_alerts(items):
    os.makedirs(os.path.dirname(ALERTS_FILE), exist_ok=True)
    tmp = ALERTS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(items, f)
    lab_store.replace_file(tmp, ALERTS_FILE)


def set_alert(body):
    """A new alert, or an edit of one by its id: the coin, the price, a short plain name (D105)."""
    if not isinstance(body, dict):
        raise HttpError(400, "bad_request", "An alert is an object.")
    coin, price = body.get("coin"), body.get("price")
    if coin not in candle_store.PAIRS:
        raise HttpError(400, "bad_request", "Unknown coin.")
    if not _is_number(price) or not price > 0:
        raise HttpError(400, "bad_request", "An alert needs a price above zero.")
    name = lab_claude.plain_text(lab_store._text(body.get("name") or "", 60)).strip()
    with _alerts_lock:
        items = load_alerts(strict=True)
        aid = body.get("id") if isinstance(body.get("id"), str) else None
        old = next((a for a in items if a.get("id") == aid), None) if aid else None
        if old is None and len(items) >= MAX_ALERTS:
            raise HttpError(400, "bad_request", f"At most {MAX_ALERTS} alerts.")
        now = int(time.time() * 1000)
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
        a["firedAt"] = (
            body.get("at") if _is_number(body.get("at")) else int(time.time() * 1000)
        )
        a["firedPrice"] = (
            float(body["price"]) if _is_number(body.get("price")) else None
        )
        _write_alerts(items)
    return a


def delete_alert(body):
    with _alerts_lock:
        items = load_alerts(strict=True)
        if not isinstance(body, dict) or not any(
            a.get("id") == body.get("id") for a in items
        ):
            raise HttpError(404, "not_found", "Unknown alert.")
        _write_alerts([a for a in items if a.get("id") != body["id"]])
    return {"ok": True}


def long_candles(coin, tf, frm, to, now=None):
    """Weekly and monthly candles (Kraken's API has no monthly ones). From the local Kraken history up to where it covers every
    minute; after that, from daily candles of the candle store (Kraken's own, its last 720 days), which add up exactly to weeks
    (Monday 00:00 UTC) and calendar months because days start at 00:00 UTC. The newest candle is the forming one."""
    if coin not in candle_store.PAIRS:
        raise HttpError(400, "bad_request", "Unknown coin.")
    local = candles().local
    if local is None or to < frm:
        return {
            "coin": coin,
            "tf": tf,
            "candles": [],
            "forming": None,
            "complete": False,
            "gone": True,
            "missing": False,
        }
    now = int(time.time() * 1000) if now is None else now
    covered = local.covered_until(coin) or 0
    # the candle that holds the end of coverage is not complete from the history: from its start, daily candles take over
    cut = kraken_history.bucket_start(tf, covered) if covered else frm
    rows = [r for r in local.rows(coin, tf, frm, to) if r[0] < cut]
    days = []
    if cut <= to and cut < now:
        try:
            # 2026-11-15: a market with no history yet (just listed or just added) asked for every day of a 1000 week window,
            # over the most one answer may hold, and got no candle at all: the newest days it may hold are asked
            day_end = min(to + 31 * 86400000, now)
            got = candles().get(
                coin,
                "1d",
                max(frm, cut, day_end - (candle_store.MAX_ROWS - 10) * 86400000),
                day_end,
                with_forming=True,
            )
            days = [list(r) for r in got["candles"]] + (
                [list(got["forming"])] if got.get("forming") else []
            )
        except Exception:  # Kraken unreachable: the history alone
            days = []
    tail = {}
    for d in days:
        if d[0] < cut:
            continue
        b = kraken_history.bucket_start(tf, d[0])
        if b not in tail:
            tail[b] = [b, d[1], d[2], d[3], d[4], d[5] if len(d) > 5 else 0]
        else:
            t = tail[b]
            t[2] = max(t[2], d[2])
            t[3] = min(t[3], d[3])
            t[4] = d[4]
            t[5] += d[5] if len(d) > 5 else 0
    rows += [tail[b] for b in sorted(tail) if frm <= b <= to]
    forming = None
    if rows and kraken_history.bucket_start(tf, now) == rows[-1][0]:
        forming = rows.pop()  # the candle of now is still open
    return {
        "coin": coin,
        "tf": tf,
        "source": "kraken",
        "approx": False,
        "candles": rows,
        "forming": forming,
        "complete": True,
        "gone": False,
        "missing": False,
    }


def static_root():
    """The folder the page is served from: the built bundle in production, the sources otherwise."""
    if prod_enabled() and os.path.isfile(os.path.join(DIST_DIR, "index.html")):
        return DIST_DIR
    return WEB_DIR


def dev_reload_enabled():
    return os.environ.get("NEXUS_DEV_RELOAD", "1") != "0" and not prod_enabled()


_snap_cache = {"dir": None, "at": 0.0, "snap": {}}
_snap_lock = threading.Lock()


def shared_snapshot():
    """watch_snapshot, but at most twice a second however many browser tabs are listening."""
    with _snap_lock:
        now = time.monotonic()
        key = tuple(WATCH_DIRS)
        if _snap_cache["dir"] != key or now - _snap_cache["at"] > 0.4:
            _snap_cache.update(dir=key, at=now, snap=watch_snapshot())
        return _snap_cache["snap"]


def watch_snapshot():
    """Modification time of every page and engine file, keyed by path."""
    snap = {}
    for base in WATCH_DIRS:
        for root, dirs, files in os.walk(base):
            dirs[:] = [d for d in dirs if d not in WATCH_SKIP and not d.startswith(".")]
            for name in files:
                if name.endswith(WATCH_EXT):
                    full = os.path.join(root, name)
                    try:
                        snap[full] = os.stat(full).st_mtime_ns
                    except OSError:
                        pass  # the file was replaced while saving
    return snap


def changed_kind(old, new):
    """'css' when only stylesheets changed, 'reload' when anything else did, None when nothing did."""
    diff = [k for k in set(old) | set(new) if old.get(k) != new.get(k)]
    if not diff:
        return None
    return "css" if all(k.endswith(".css") for k in diff) else "reload"


def _read_journal_file(path):
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, list):
        raise ValueError("the journal must be a list of trades")
    return data


def _set_aside(path, name):
    """Keep a broken file for the trader instead of deleting it."""
    dest = os.path.join(JOURNAL_DIR, f"{name}-{time.time_ns()}")
    os.replace(path, dest)
    log.error("kept the unreadable file as %s", dest)


def _recover_journal():
    """journal.json cannot be read: keep it aside, restore the one step back backup when it is readable, else start empty."""
    _set_aside(JOURNAL_FILE, "journal.corrupt")
    recovered = []
    backup = JOURNAL_FILE + ".bak"
    if os.path.exists(backup):
        try:
            recovered = _read_journal_file(backup)
        except (ValueError, OSError):
            _set_aside(backup, "journal.json.bak.corrupt")
    tmp = JOURNAL_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(recovered, f, indent=2)
    lab_store.replace_file(tmp, JOURNAL_FILE)
    log.warning("journal.json was unreadable, restored %d trades", len(recovered))
    return recovered


def load_journal():
    with JOURNAL_LOCK:
        if not os.path.exists(JOURNAL_FILE):
            return []
        try:
            return _read_journal_file(JOURNAL_FILE)
        except (ValueError, OSError) as err:
            log.error("journal.json cannot be read: %s", err)
            return _recover_journal()


def read_json_file(path, default):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


# ---- the trader's data (D91, Settings): everything personal exported as one file, or deleted for good on a typed word. The
# market data (the candle store, the history, the map) is public and stays.
PERSONAL_LAB_FILES = (
    "trades.json",
    "trades-log.jsonl",
    "common-ground.json",
    "system-notes.json",
    "review-sample.json",
    "labels.json",
)


def export_data():
    lab = {}
    for name in ("trades.json", "common-ground.json", "system-notes.json"):
        lab[name.rsplit(".", 1)[0]] = read_json_file(os.path.join(LAB_DIR, name), [])
    return {
        "exportedAt": int(time.time() * 1000),
        "about": "Everything the Nexus Cockpit keeps about you: the journal, the reviews with their talks and versions, the setups' scripts and what the system missed. The market data is public and not in it.",
        "journal": load_journal(),
        "review": lab,
    }


def delete_data(body):
    """Everything personal deleted for good: the journal, its screenshots, the reviews, the scripts, the notes, the backups."""
    if not isinstance(body, dict) or body.get("confirm") != "DELETE":
        raise HttpError(400, "bad_request", "Type DELETE to delete everything.")
    # D180: each file on its own, so one another program holds (OneDrive, a scanner) never stops the rest; what stayed is said
    gone, kept = [], []

    def remove(path, name):
        try:
            os.remove(path)
            gone.append(name)
        except FileNotFoundError:
            pass
        except OSError as e:
            log.warning("%s could not be deleted: %s", name, e)
            kept.append(name)

    with JOURNAL_LOCK:
        for path in (JOURNAL_FILE, JOURNAL_FILE + ".bak"):
            remove(path, os.path.basename(path))
        for folder in (SCREENSHOT_DIR, os.path.join(JOURNAL_DIR, "backups")):
            if os.path.isdir(folder):
                shutil.rmtree(folder, ignore_errors=True)
                (kept if os.path.isdir(folder) else gone).append(
                    os.path.basename(folder)
                )
        for name in PERSONAL_LAB_FILES:
            remove(os.path.join(LAB_DIR, name), "lab/" + name)
    log.warning(
        "the trader deleted everything personal: %s%s",
        ", ".join(gone) or "nothing was there",
        f" (kept, held by another program: {', '.join(kept)})" if kept else "",
    )
    return {"ok": not kept, "deleted": gone, "kept": kept}


_MEMO = {}


def memo(name, build):
    """D155: an answer computed from the findings, kept until the findings file changes (Live and the pages poll it)."""
    key = lab_store.findings_key(LAB_DIR)
    hit = _MEMO.get(name)
    if key is not None and hit and hit[0] == key:
        return hit[1]
    value = build()
    _MEMO[name] = (key, value)
    return value


def report_trades():
    """The trader's own trades with a result, for the Reports (D92): the reviewed trades whose position is locked (their result
    is in R without fees, D52) and the journal's closed trades (their R after fees, as the Journal shows it)."""
    out = []
    for t in lab_store.load(LAB_DIR):
        r = t.get("result") or {}
        if (
            t.get("source") == "mine"
            and not t.get("deletedAt")
            and r.get("exit") in ("target", "stop")
            and isinstance(r.get("R"), (int, float))
        ):
            out.append(
                {
                    "id": t["id"],
                    "source": "review",
                    "coin": t.get("coin"),
                    "tf": t.get("tf"),
                    "side": t.get("side"),
                    "entryTime": t.get("entryTime"),
                    "exitAt": r.get("at") or t.get("entryTime"),
                    "R": r["R"],
                    "name": t.get("name") or "",
                    "grade": t.get("grade"),
                    "sess": sess_of(t.get("entryTime")),
                    "journalId": t.get("journalId"),
                }
            )
    for e in load_journal():
        if e.get("status") == "closed" and isinstance(e.get("rMultiple"), (int, float)):
            out.append(
                {
                    "id": e.get("id"),
                    "source": "journal",
                    "coin": e.get("coin"),
                    "tf": e.get("tf"),
                    "side": e.get("dir"),
                    "entryTime": e.get("time"),
                    "exitAt": e.get("resolvedTime") or e.get("time"),
                    "R": e["rMultiple"],
                    "name": e.get("setup") or e.get("pattern") or "",
                    "grade": e.get("grade"),
                    "sess": e.get("sess") or sess_of(e.get("time")),
                    "mistakes": e.get("mistakes") or [],
                    "emotions": e.get("emotions") or [],
                    "reviewId": e.get("reviewId"),
                }
            )
    # D153, D154: the forward test (the detector's trades, source live) and the backtest (the program's trades, source autopsy),
    # each with its result; the variants of a family that saw the same entry are one trade (edge_stats.families counts them the
    # same way), a stop moved in hindsight never counts
    out.extend(memo("report_findings", _report_findings))
    return {"trades": out}


def _report_findings():
    # D168, the trader: "statistics show so much more forward tests than the actual forward tests ... things are not connected":
    # the trades Forward, Backtest and the families' records read (visible_findings: a forward trade of a setup the detector no
    # longer runs is archived, D164), never every row ever recorded
    out = []
    seen = set()
    for f in forward_findings():  # D176: one trade per take and per coin at a time
        part = {"live": "forward", "autopsy": "backtest"}.get(f.get("source"))
        if not part:
            continue
        r = f.get("result") or {}
        fam = (
            (f.get("setup") or "")
            .replace(" (forming)", "")
            .replace(" (near)", "")
            .split(", ")[0]
        )
        key = (
            part,
            fam,
            f.get("coin"),
            f.get("side"),
            f.get("orderAt"),
            f.get("entry"),
        )
        if key in seen:
            continue
        if (
            not f.get("adjusted")
            and f.get("entry")
            and r.get("exit") in ("target", "stop", "time")
            and isinstance(r.get("R"), (int, float))
        ):
            out.append(
                {
                    "id": f["id"],
                    "source": part,
                    "coin": f.get("coin"),
                    "tf": f.get("tf"),
                    "side": f.get("side"),
                    "entryTime": f.get("orderAt"),
                    "exitAt": r.get("at") or f.get("orderAt"),
                    "R": r["R"],
                    "name": fam,
                    "grade": None,
                    "sess": sess_of(f.get("orderAt")),
                    "style": styles.style_of(f),
                }
            )
            seen.add(key)
    return out


_NY = zoneinfo.ZoneInfo("America/New_York")
_SESS = (  # the Nexus sessions on the New York clock (engine/market.js sessionOf), minutes of the day
    ("Asia", 20 * 60, 24 * 60),
    ("London", 2 * 60, 5 * 60),
    ("NYAM", 9 * 60 + 30, 11 * 60),
    ("NYLunch", 11 * 60, 13 * 60 + 30),
    ("NYPM", 13 * 60 + 30, 16 * 60),
)


def sess_of(ms):
    """The session of a moment (the Nexus sessions, New York clock), for the Analytics' killzone table. None between them."""
    if not isinstance(ms, (int, float)):
        return None
    d = datetime.datetime.fromtimestamp(ms / 1000, tz=_NY)
    m = d.hour * 60 + d.minute
    return next((n for n, a, b in _SESS if a <= m < b), None)


def save_journal(entries):
    os.makedirs(JOURNAL_DIR, exist_ok=True)
    tmp = JOURNAL_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(entries, f, indent=2)
    if os.path.exists(JOURNAL_FILE):
        shutil.copyfile(
            JOURNAL_FILE, JOURNAL_FILE + ".bak"
        )  # one step back if an edit or delete was a mistake
    lab_store.replace_file(tmp, JOURNAL_FILE)


# ---- the Lab (docs/cockpit.md D45): every trade the trader reviews, the rules' setups and the trader's own (server/lab_store.py),
# and the conversation with Claude about each one (server/lab_claude.py builds what Claude reads).
LAB_DIR = os.path.join(JOURNAL_DIR, "lab")
CLAUDE_CMD = os.environ.get("NEXUS_CLAUDE_CMD", "claude")  # tests set a stand-in
CLAUDE_MODEL = "claude-opus-5-5"  # the Lab's Claude: Opus 5.5, named, never the CLI's default (the trader, 2026-10-04)
CLAUDE_EFFORT = (
    "high"  # it observes and speaks with high effort (the trader, 2026-10-04)
)


# D107: every call of Claude can be stopped. The page names its call (the X-Claude-Call header); a stop ends the process and
# the request answers 409 "stopped", so nothing of the answer is kept.
_claude_lock = threading.Lock()
_claude_running = {}  # call id -> the Popen of Claude
_claude_stopped = (
    set()
)  # call ids the trader stopped (a stop may come before the call starts)
_claude_call = threading.local()  # the call id of the request this thread serves
STOPPED = "Stopped. Claude's answer was not kept."


def _kill_tree(p):
    if p.poll() is not None:
        return
    if os.name == "nt":  # claude is an npm .cmd shim: the whole tree
        subprocess.run(
            ["taskkill", "/pid", str(p.pid), "/T", "/F"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        p.kill()


def stop_claude(body):
    """The trader's Stop (D107): the named call ends, whether it runs now or is about to start."""
    call = (body or {}).get("call") if isinstance(body, dict) else None
    if not isinstance(call, str) or not call or len(call) > 64:
        raise HttpError(400, "bad_request", "Send the call to stop.")
    with _claude_lock:
        if len(_claude_stopped) > 500:
            _claude_stopped.clear()
        _claude_stopped.add(call)
        p = _claude_running.get(call)
    if p is not None:
        _kill_tree(p)
    return {"stopped": p is not None}


def ask_claude(prompt, look_in=None, effort=None):
    """One answer from the local Claude (Claude Code's print mode). Returns the text, or raises HttpError. look_in: a folder
    with the picture of the chart the prompt names; Claude may read files there (and nothing else). The trader can stop it
    (D107): then HttpError 409 "stopped"."""
    call = getattr(_claude_call, "id", None)
    with _claude_lock:
        if call and call in _claude_stopped:
            _claude_stopped.discard(call)
            raise HttpError(409, "stopped", STOPPED)
    try:
        p = subprocess.Popen(
            (
                [sys.executable, CLAUDE_CMD]
                if CLAUDE_CMD.endswith(".py")
                else [
                    shutil.which(CLAUDE_CMD) or CLAUDE_CMD
                ]  # on Windows claude is an npm .cmd shim: the full path
            )
            + [
                "-p",
                "--model",
                CLAUDE_MODEL,
                "--effort",
                effort
                or CLAUDE_EFFORT,  # D162: the trader's side of the reviewer's talk at low effort (its words, not its judgement)
                "--output-format",
                "text",
            ]
            + (["--allowedTools", "Read"] if look_in else []),
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            cwd=look_in or LAB_DIR,
        )
    except (OSError, subprocess.SubprocessError) as e:
        raise HttpError(
            502, "claude_unavailable", f"Claude could not be asked: {str(e)[:160]}"
        ) from None
    if call:
        with _claude_lock:
            _claude_running[call] = p
            late = call in _claude_stopped  # the stop came while the process started
        if late:
            _kill_tree(p)
    try:
        out, err = p.communicate(prompt, timeout=300)
    except subprocess.TimeoutExpired:
        _kill_tree(p)
        p.communicate()
        raise HttpError(
            502, "claude_unavailable", "Claude took longer than five minutes."
        ) from None
    except (
        OSError
    ) as e:  # the pipe broke: the process was stopped while it read the prompt
        p.wait()
        out, err = "", str(e)
    finally:
        if call:
            with _claude_lock:
                _claude_running.pop(call, None)
    if call:
        with _claude_lock:
            stopped = call in _claude_stopped
            _claude_stopped.discard(call)
        if stopped:
            raise HttpError(409, "stopped", STOPPED)
    text = (out or "").strip()
    if p.returncode != 0 or not text:
        # D162: the CLI says a usage limit or a login problem on its standard output, so that is said when the error stream is empty
        why = (err or "").strip() or text
        raise HttpError(
            502,
            "claude_unavailable",
            f"Claude did not answer (exit {p.returncode}): {why[:160]}",
        )
    # D105: no dash and no semicolon in anything the application shows, whichever prompt asked
    return lab_claude.plain_text(text)


def lab_call(fn, *args):
    """A Lab store call; its refusals become 400 (404 for a trade that does not exist), in the trader's words."""
    try:
        return fn(LAB_DIR, *args)
    except (
        lab_store.StoreUnavailable
    ) as e:  # D180: the server's trouble, not the request's
        raise HttpError(503, "store_unavailable", str(e)) from None
    except lab_store.StoreError as e:
        raise HttpError(
            404 if str(e) == "unknown trade" else 400, "bad_request", str(e)
        ) from None


def phrase(body):
    """Any text the trader writes about a trade (the first message, a reply), phrased clearly by Claude for the trader to use or
    not. Nothing is saved."""
    text = body.get("text") if isinstance(body, dict) else None
    if not isinstance(text, str) or not text.strip() or len(text) > 4000:
        raise HttpError(
            400, "bad_request", "Write a few words first (at most 4000 characters)."
        )
    trade = lab_call(lab_store.get, body.get("id"))
    prompt = lab_claude.phrase_prompt(
        trade, text, story_=trade_story(trade), **claude_picture(trade)
    )
    return {"text": ask_claude(prompt)}


def play_position(coin, p, market=False):
    """How a position did on the Kraken history: 1m candles from its entry, up to 7 days (lab_result.py). market: a rules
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
        got = candles().get(coin, "1m", start, stop, with_forming=False)
        rows += got.get("candles", []) if isinstance(got, dict) else got
        holes += got.get("holes", []) if isinstance(got, dict) else []
        res = lab_result.play(rows, *args, market=market, holes=holes)
        if res["exit"] in ("stop", "target", "unknown"):
            return res
        start = stop + 60000
    return lab_result.play(rows, *args, market=market, holes=holes)


def has_history():
    """The Kraken history is there to read (asked without opening the candle store: a test server must hold no file)."""
    return os.environ.get("NEXUS_HISTORY") != "0" and os.path.exists(
        kraken_history.default_db()
    )


def lab_trades():
    """Every trade of the Review tab. A rules setup gets its result under the trader's rule once (D60): in at its entry moment
    and run to its stop or its target on the 1m history, no time exit (the study closed some at the day's end; what it did
    stays in rules.outcome). Only with the Kraken history at hand."""
    with _results_lock:  # the server starts on it (main); a page that asks meanwhile waits for the same pass, not a second one
        return _lab_trades()


_results_lock = threading.Lock()


def _lab_trades():
    trades = lab_call(lab_store.load)
    todo = [
        t
        for t in trades
        if t["source"] == "rules" and "result" not in t and not t.get("deletedAt")
    ]
    if not todo or not has_history():
        return trades
    for t in todo:
        try:
            res = play_position(t["coin"], t, market=True)
        except Exception as e:  # noqa: BLE001 - one setup without candles never stops the list
            log.warning("no result for %s: %s", t["id"], e)
            continue
        lab_call(lab_store.set_ran, t["id"], res)
    return lab_call(lab_store.load)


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
    and the trader's drawings) and how each did on the Kraken history (D51)."""
    if not isinstance(body, dict):
        raise HttpError(400, "bad_request", "Send the trade's id.")
    trade = lab_call(lab_store.get, body.get("id"))
    positions = [_position(x) for x in (body.get("positions") or [])][:20]
    drawings = body.get("drawings") if isinstance(body.get("drawings"), list) else None
    out, chart_now_ = [], trade_chart(trade)
    for p in [
        {k: trade[k] for k in ("side", "entryTime", "entry", "stop", "target")}
    ] + positions:
        read = lab_claude.entry_read(p, chart_now_, drawings)
        # the setup itself is in at its entry moment; a position the trader drew waits for its price
        read["result"] = play_position(
            trade["coin"], p, market=not out and trade["source"] == "rules"
        )
        out.append(read)
    try:  # the line of moments and the entry checklist (D83), from one fetch of the candles and the map
        both = (
            trade_surroundings(
                trade,
                lambda *a: {
                    "moments": lab_eyes.moments(*a),
                    "checks": lab_checks.checklist(*a, others=lab_store.load(LAB_DIR)),
                    "fill": lab_eyes.fill_at(
                        a[0], a[2]
                    ),  # D130: where the order filled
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
        "checks": both.get("checks") or [],
        "fill": both.get("fill"),
        "orderAt": lab_eyes.order_at(trade),
    }


def lock_trade(body):
    """The trader's own trade locked: its position fixed and its result worked out; or unlocked again."""
    trade = lab_call(lab_store.get, (body or {}).get("id"))
    locked = bool((body or {}).get("locked"))
    if (
        locked and trade.get("ready") is False
    ):  # D87: a trade not read yet is not locked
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
        # a system trade still on the system's own position: the result the scout measured live stands (D179), the 1m
        # history only catches up with it
        f = finding_of_trade(trade["id"])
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
    if result and result.get("exit") == "unknown" and has_history():
        # 2026-10-31: a locked result is kept for good, so it is never worked out on minutes the history does not hold yet
        raise HttpError(
            409,
            "not_ready",
            "The 1m candles from "
            + time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime(result["from"] / 1000))
            + " are not in the history yet, so the result cannot be known. Lock it again once they are in.",
        )
    # without a history at all (a test or probe server, NEXUS_HISTORY=0) nothing can be known: the lock is kept with the result
    # "unknown", which the page says in words, never a result read from no minutes
    return lab_call(lab_store.set_result, trade["id"], locked, result)


_work_lock = None  # the open lock file: this server does the computer's background work while it lives


DETECT_SUMMARY_S = 900  # the terminal's line about the detector: after the first run, then once every 15 minutes
_tally = {"runs": 0, "since": None, "states": {}, "first": True}


def setups_count():
    try:
        with open(SETUPS_FILE, encoding="utf-8") as f:
            return len(json.load(f).get("setups") or [])
    except (OSError, ValueError):
        return 0


def after_detection(rows):
    """After each detector run: the alerts (D177), then the log. Each run is a debug line in the file. The terminal hears from
    the detector after its first run and then once every 15 minutes, with what the runs found (2026-11-06: a quiet terminal
    looked dead, a line every five minutes would be noise)."""
    if NOTIFIER is not None:
        NOTIFIER.after_book(*book_now())
    say, rows = console_log.job("detector"), rows or []
    states = {}
    for f in rows:
        k = (f.get("live") or {}).get("state") or "other"
        states[k] = states.get(k, 0) + 1
    say(f"run done: {len(rows)} findings {states}", level=logging.DEBUG)
    t, now = _tally, time.time()
    t["since"] = t["since"] or now
    t["runs"] += 1
    for k, v in states.items():
        t["states"][k] = max(t["states"].get(k, 0), v)
    if not t["first"] and now - t["since"] < DETECT_SUMMARY_S:
        return
    n = setups_count()
    if not n:
        what = (
            "no setup to run (cockpit/setups/setups.json is empty), nothing to detect"
        )
    else:
        st = t["states"]
        what = (
            f"{n} setup{'s' if n != 1 else ''} on {len(candle_store.PAIRS)} markets: {st.get('forming', 0)} forming, {st.get('entry', 0)} waiting "
            f"for their entry, {st.get('active', 0)} in trade"
        )
    runs = (
        "first run"
        if t["first"]
        else f"{t['runs']} runs in {round((now - t['since']) / 60)} min"
    )
    say(f"{runs}: {what}", level=logging.INFO)
    t.update(runs=0, since=now, states={}, first=False)


TRAY_SCRIPT = os.path.join(COCKPIT_DIR, "tools", "tray.ps1")


def tray_command(port=None, python=None):
    """The command that starts the icon beside the Windows clock (tools/tray.ps1). A short lived PowerShell starts it with
    Start-Process, so the icon is not in the server's process tree: it outlives a restart or a stop and turns red then."""
    port = int(port or PORT)
    python = python or sys.executable
    inner = (
        f'-NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File "{TRAY_SCRIPT}" '
        f'-Port {port} -Python "{python}"'
    )
    launch = (
        "Start-Process -FilePath powershell.exe -WindowStyle Hidden -ArgumentList '"
        + inner.replace("'", "''")
        + "'"
    )
    return ["powershell", "-NoProfile", "-NonInteractive", "-Command", launch]


def start_tray():
    """2026-11-06: the server's icon, by the server that does the work. A second icon sees the first one's mutex and ends.
    Windows only, never for a test or probe server (NEXUS_WARM=0), NEXUS_TRAY=0 turns it off."""
    if (
        os.name != "nt"
        or os.environ.get("NEXUS_TRAY") == "0"
        or not os.path.isfile(TRAY_SCRIPT)
    ):
        return False
    try:
        subprocess.Popen(
            tray_command(),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return True
    except OSError as e:
        log.warning("the tray icon could not start: %s", e)
        return False


def background_work(retry=60.0, started=None):
    """The work one server does for the whole computer (D58): the candle warmer, the history keeper and the map builder. A
    second server on the same computer (another port, a test, an assistant's copy) must not do it too: two wrote the same
    databases ("build-map: database is locked") and shared one Kraken limit ("Too many requests"), seen on 2026-10-05. It
    reads what the first one writes, and takes the work over if that one stops."""
    global _work_lock
    path = kraken_history.default_db() + ".keeper.lock"
    said = False
    while True:
        _work_lock = kraken_history.take_lock(path)
        if _work_lock is not None:
            break
        if not said:
            log.info(
                "another Cockpit server on this computer keeps the candles and the market map current: this one reads "
                "what it writes, and takes over if it stops"
            )
            said = True
        time.sleep(retry)
    if said:
        log.info(
            "the other server stopped: this one keeps the candles and the market map current now"
        )
    # Keeps the 5m, 15m and 1H candles of every watchlist coin in the store, so no candle ever slips out of Kraken's window.
    candle_store.Warmer(candles()).start()
    # Keeps the Kraken history (every 1m candle since each market started) current, once its gap is filled.
    if candles().local is not None:
        kraken_history.Keeper(candles().local, log=console_log.job("history")).start()
    # Keeps the market map current (once it exists: npm run map builds it the first time).
    if MAP.available():
        market_map.Refresher(COCKPIT_DIR, log=console_log.job("map")).start()
    HOLDS.ready()  # D179: the backtest's holds read in the background before Live asks
    Heartbeat().start()  # one line an hour in the terminal: the history and the detector
    start_tray()  # the icon beside the Windows clock (tools/tray.ps1)
    # Runs the validated setups on the live candles every five minutes and keeps the Found list's live rows (D143, 10.9).
    if candles().local is not None and os.environ.get("NEXUS_LIVE_DETECT", "1") != "0":
        global DETECTOR, NOTIFIER
        NOTIFIER = notify.Notifier(LAB_DIR)
        DETECTOR = live_detect.Detector(
            COCKPIT_DIR,
            LAB_DIR,
            log=console_log.job("detector"),
            settle=settle_live,
            fresh=history_fresh,
            progress=history_progress,
            keep=live_keep,
            after=after_detection,  # D177: the alerts (only the trader's own trades, with no page open) and the log's summary
            paused=lambda: bool(load_settings().get("paused")),  # D179
            ready=history_ready,  # D182
        )
        DETECTOR.start()
        FastSettle(
            log=console_log.job("settle")
        ).start()  # D180: the trader's own trade ends the moment a wick touches
    # D164: the backtest refreshed once a day at 04:40 Berlin (tools/refresh-backtest.py), when the history exists
    if (
        candles().local is not None
        and os.environ.get("NEXUS_BACKTEST_REFRESH", "1") != "0"
    ):
        global REFRESHER
        REFRESHER = backtest_refresh.Refresher(
            COCKPIT_DIR,
            PORT,
            fresh=history_fresh,
            log=console_log.job("refresh"),
            setups_file=SETUPS_FILE,
        )
        # D168, the trader: "I don't want stuff to be automatic anymore": the refresh runs at the trader's button (the Improve
        # page); its daily clock only with NEXUS_REFRESH_DAILY=1
        REFRESHER.history_path = os.path.join(JOURNAL_DIR, "improve-history.jsonl")
        if os.environ.get("NEXUS_REFRESH_DAILY") == "1":
            REFRESHER.start()
    # D160: every forward loss in review is reviewed by Claude by itself, a few at a time
    # D165, the trader (2026-10-20): "automatic review with Claude, that should be removed": off; NEXUS_AUTO_REVIEW=1 brings it back
    if os.environ.get("NEXUS_AUTO_REVIEW") == "1":
        global REVIEWER
        REVIEWER = lab_reviewer.Reviewer(
            pending_reviews,
            claude_review,
            workers=int(os.environ.get("NEXUS_REVIEW_WORKERS", "2")),
            log=console_log.job("review"),
        ).start()
    if started:
        started()


def trade_story(trade):
    """What the price did before the entry (lab_claude.story), from the 60 candles of the trade's timeframe closed before it."""
    tf = str(trade.get("tf") or "15m").lower()
    ms = candle_store.TF_MS.get(tf)
    if not ms:
        return None
    at = int(trade["entryTime"])
    try:
        got = candles().get(trade["coin"], tf, at - 61 * ms, at, with_forming=False)
    except Exception as e:  # noqa: BLE001 (no candles: Claude works from the chart alone)
        log.warning("no story before the entry of %s: %s", trade.get("id"), e)
        return None
    rows = got.get("candles", []) if isinstance(got, dict) else got
    st = lab_claude.story(trade, trade.get("entryChart"), rows)
    if st is None:
        log.warning(
            "no story before the entry of %s: %d candles",
            trade.get("id"),
            len(rows or []),
        )
    return st


# how far back the Review reads each timeframe of the map (D82): the day before for the small ones, the weeks before for the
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
    """The market map around a trade (D82): the trade's timeframe, 15m, 1H, 4H, Daily and Weekly, each with its structure,
    session levels, equal highs and lows, previous-period levels and FVGs, known by `end`; and the swing bias of every
    timeframe as known at the entry (`state`). None when there is no map."""
    if not MAP.available():
        return None
    tfs = {str(trade.get("tf") or "5m").lower(), "15m", "1h", "4h", "1d", "1w"} & set(
        market_map.TFS
    )
    asked = list(market_map.CONCEPTS + market_map.ASKED_ONLY)
    out = {
        k: MAP.query(trade["coin"], k, at - MAP_BACK[k], end, at=end, concepts=asked)
        for k in tfs
    }
    out["state"] = MAP.state(trade["coin"], at)
    # D133: the 1H candles of the 30 days before the entry, for a level taken before the minutes read (lab_eyes.level_names)
    try:
        if (
            has_history()
        ):  # a test server has none: the minutes read alone say what was taken
            got = candles().get(
                trade["coin"], "1h", at - 30 * 24 * 3600000, at, with_forming=False
            )
            out["older1h"] = got.get("candles", []) if isinstance(got, dict) else got
    except Exception as e:  # noqa: BLE001 (no candles: the minutes read alone say what was taken)
        log.warning("no older candles for %s: %s", trade.get("id"), e)
    return out


def trade_chart(trade):
    """The chart at the trade's entry as every reader takes it (D103): the snapshot kept at Go with the trade's own position and
    its FVG, liquidity and S/R lists worked out fresh from every timeframe at the entry; the snapshot as it is without a history."""
    return lab_claude.fresh_chart(
        lab_claude.with_trade_position(trade.get("entryChart"), trade),
        entry_state(trade),
    )


def _store_candles(coin, tf, frm, to):
    """The candle store's closed candles of a stretch, for lab_eyes (D133: a take put on its minute)."""
    got = candles().get(coin, tf, frm, to, with_forming=False)
    return got.get("candles", []) if isinstance(got, dict) else got


def trade_surroundings(trade, see=None):
    """Everything around the trade for Claude (lab_eyes.surroundings): 1m candles from 30 hours before the entry to 2 days
    after it, and the 5m, 15m and 1h candles before it."""
    if not has_history():
        return (
            None  # a test server, or no history yet: Claude works from the chart alone
        )
    at = int(trade["entryTime"])
    lab_eyes.CANDLES = (
        _store_candles  # D133: a take older than the minutes read, on its minute
    )
    get = lambda tf, frm, to: (  # noqa: E731
        lambda got: got.get("candles", []) if isinstance(got, dict) else got
    )(candles().get(trade["coin"], tf, frm, to, with_forming=False))
    try:
        end = min(at + 48 * 3600000, int(time.time() * 1000))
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
    # the market map around the trade (what the chart is drawn from): structure, session levels taken, EMA and RSI, on the
    # trade's timeframe, 15m and 1H, as known by the end of the candles read
    market = None
    try:
        market = market_around(trade, at, end)
    except Exception as e:  # noqa: BLE001 (no map: the line is read from the candles and the chart alone)
        log.warning("no market map for %s: %s", trade.get("id"), e)
    # see: another view of the same candles (lab_eyes.moments, the line of moments the page shows)
    # the checklist, the line of moments and the facts read the fresh chart, never the frozen snapshot (D103)
    return (see or lab_eyes.surroundings)(trade, trade_chart(trade), m1, by, market)


EYES_DIR = os.path.join(LAB_DIR, "eyes")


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
    os.makedirs(EYES_DIR, exist_ok=True)
    name = "eyes-" + re.sub(r"[^A-Za-z0-9]+", "_", str(trade_id))[:80] + ".png"
    with open(os.path.join(EYES_DIR, name), "wb") as f:
        f.write(raw)
    return name


def picture_of(trade_id):
    """The chart picture kept for a trade (the newest the talk sent), when there is one: its file name, for every prompt that
    looks at the chart (D100: the story, the verdict and the redo see it too)."""
    name = "eyes-" + re.sub(r"[^A-Za-z0-9]+", "_", str(trade_id))[:80] + ".png"
    return name if os.path.exists(os.path.join(EYES_DIR, name)) else None


STARTED = time.time()  # when this server's code was read


def code_version():
    """Whether the server's code on disk is newer than the code running: a change of cockpit/server needs a restart, and the
    page says so instead of quietly showing old behaviour (2026-10-06)."""
    here = os.path.dirname(os.path.abspath(__file__))
    changed = max(
        os.path.getmtime(os.path.join(here, f))
        for f in os.listdir(here)
        if f.endswith(".py")
    )
    return {
        "started": int(STARTED * 1000),
        "changed": int(changed * 1000),
        "stale": changed > STARTED + 1,
        "background": "--background"
        in sys.argv,  # npm run background:status tells the two apart
    }


ENTRY_STATE = os.path.join(COCKPIT_DIR, "tools", "entry-state.js")


def entry_state(trade):
    """Every indicator on every timeframe at the trade's entry (D103), from the history through cockpit/tools/entry-state.js;
    kept beside the trade's picture, read again when the entry moves. None without a history (a test server)."""
    if not has_history():
        return None
    # the version first: a state kept by an older engine is worked out again (v2: a break names its candle's open; v4 to v6: D133, the
    # liquidity swept and the gaps come back into by the minutes; v3: the FVGs
    # as the chart draws them, D111)
    # D130: worked out to when the order was set
    key = f"v6|{trade['coin']}|{lab_eyes.order_at(trade)}|{float(trade['entry']):.10g}"
    path = os.path.join(
        EYES_DIR,
        "state-" + re.sub(r"[^A-Za-z0-9]+", "_", str(trade["id"]))[:80] + ".json",
    )
    got = read_json_file(path, None)
    if isinstance(got, dict) and got.get("key") == key:
        return got.get("state")
    try:
        r = subprocess.run(
            [
                "node",
                "--no-warnings",
                ENTRY_STATE,
                trade["coin"],
                str(lab_eyes.order_at(trade)),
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
        # D133: a sweep the entry read could time only by an older candle (the history it reads) is put on its minute from the
        # store (LINK: a weekly level swept on Fri 5 Jun at 18:11 was said at the week's open)
        lab_eyes.CANDLES = _store_candles
        for tf, f in state.items():
            span = {"15m": 15, "1h": 60, "4h": 240, "1d": 1440, "1w": 10080}.get(tf)
            for x in ((f or {}).get("liquidity") or {}).get("swept") or []:
                if span and isinstance(x.get("sweptAt"), (int, float)):
                    x["sweptAt"] = lab_eyes._to_minute(
                        trade["coin"],
                        x["sweptAt"],
                        span * 60000,
                        x["price"],
                        x.get("side") or "low",
                    )
        os.makedirs(EYES_DIR, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"key": key, "state": state}, f)
    return state


def claude_picture(trade):
    """What every question to Claude about a trade is given (D72): the candles around it, the line of moments, what the two
    agreed with the setups' scripts, the trader's other trades, and every indicator on every timeframe at the entry (D103)."""
    return {
        "state": entry_state(trade),
        "around": trade_surroundings(trade),
        "line": trade_surroundings(trade, lab_eyes.moments),
        "checks": trade_surroundings(
            trade, lambda *a: lab_checks.checklist(*a, others=lab_store.load(LAB_DIR))
        ),
        "ground": lab_store.ground(LAB_DIR),
        "others": [
            t
            for t in lab_store.load(LAB_DIR)
            if t["id"] != trade["id"] and not t.get("deletedAt")
        ],
    }


def suggest(body, what):
    """Claude suggests three names for a trade's setup (D51), or three lines of why for its grade (D54), from the trade, the
    entry read, what the price did before the entry, the conversation and the names in use."""
    trade = lab_call(lab_store.get, (body or {}).get("id"))
    if what == "why" and not trade.get("grade"):
        raise HttpError(
            400,
            "bad_request",
            "Grade the trade first: the why is the why of its grade.",
        )
    names = sorted(
        {
            t.get("name")
            for t in lab_store.load(LAB_DIR)
            if t.get("name") and not t.get("deletedAt")
        }
    )
    text = lab_claude.suggest_prompt(
        trade, what, trade_story(trade), names, **claude_picture(trade)
    )
    # a list marker at the start goes ("1. ", "2) ", "- "), a line's own digits stay ("1H FVG reclaim", "121.27 swept")
    lines = [
        re.sub(r"^\s*(?:[-*]|\d+[.)])\s+", "", x).strip().strip("*").strip()
        for x in ask_claude(text).splitlines()
    ]
    return {"names" if what == "names" else "whys": [x for x in lines if x][:3]}


def ask_about_trade(body):
    """The trader's message (if any) goes into the trade's conversation, then Claude answers from the trade, the entry read, the
    chart at the entry, the chart now and the conversation as it stands (edited and deleted messages as the trader left them)."""
    if not isinstance(body, dict):
        raise HttpError(400, "bad_request", "Send the trade's id.")
    message = body.get("message")
    chart = body.get("chart")
    picture = body.get("picture")
    if message is not None and (not isinstance(message, str) or len(message) > 8000):
        raise HttpError(
            400, "bad_request", "The message is longer than 8000 characters."
        )
    if chart is not None and (
        not isinstance(chart, dict) or len(json.dumps(chart)) > 60000
    ):
        raise HttpError(400, "bad_request", "chart must be the chart's snapshot.")
    trade = lab_call(lab_store.get, body.get("id"))
    dialog = list(trade.get("dialog") or [])
    now = int(time.time() * 1000)
    if message and message.strip():
        dialog.append(
            {"id": f"t{now}", "from": "trader", "text": message.strip(), "at": now}
        )
        trade = lab_call(lab_store.update, trade["id"], {"dialog": dialog})
    if not any(m["from"] == "trader" for m in dialog):
        raise HttpError(400, "bad_request", "Write what you see first.")
    first = not any(m["from"] == "claude" for m in dialog)
    name = save_picture(trade["id"], picture) if picture else picture_of(trade["id"])
    reply = ask_claude(
        lab_claude.prompt(
            trade,
            chart,
            first,
            trade_story(trade),
            picture=name,
            candles=trade_surroundings(trade, lab_eyes.candles_text) or "(no candles)",
            notes=lab_store.system_notes(LAB_DIR),
            **claude_picture(trade),
        ),
        look_in=EYES_DIR if name else None,
    )
    got = lab_claude.parse_reply(reply, int(trade["entryTime"]))
    # D100: the trader's Finish finishes the talk even when Claude forgets its DONE line
    finish = bool(body.get("finish")) or (message or "").strip().lower().startswith(
        "finish the talk now"
    )
    if finish and not got["done"]:
        got["done"] = "Finished at the trader's word."
    answer = {
        "id": f"c{int(time.time() * 1000)}",
        "from": "claude",
        "text": got["text"] or reply,
        "at": int(time.time() * 1000),
    }
    for k in (
        "quick",
        "replies",
        "actions",
        "checks",
        "settled",
        "open",
        "done",
        "system",
    ):
        if got[k]:
            answer[k] = got[k]
    if finish:  # D108: the trader finished it, so the talk is wrapped up (Claude's DONE alone only proposes it)
        answer["wrapped"] = True
    if got["system"]:
        lab_call(lab_store.add_system_notes, trade["id"], got["system"], answer["id"])
    return lab_call(lab_store.update, trade["id"], {"dialog": dialog + [answer]})


def redo_setup(body):
    """Claude redoes a whole setup (D119): {name, ids, brief, retire}. The trades take the name; Claude writes the one script
    of the name from every trade of it, for both directions, and it replaces the lines of the name and of the names it retires;
    then each trade's whole review is redone with the setup in the trader's words and used (the review before it is a version
    of the trade's history), and the trade is filled (D118). Nothing is half done silently: the first refusal stops it."""
    b = body if isinstance(body, dict) else {}
    name, ids, brief = (
        (b.get("name") or "").strip(),
        b.get("ids"),
        (b.get("brief") or "").strip(),
    )
    retire = [
        x.strip() for x in b.get("retire") or [] if isinstance(x, str) and x.strip()
    ]
    if (
        not name
        or len(name) > 120
        or not isinstance(ids, list)
        or not ids
        or len(ids) > 12
        or not brief
        or len(brief) > 4000
    ):
        raise HttpError(
            400,
            "bad_request",
            "Send the setup's name, its trades and what makes it in the trader's words.",
        )
    trades = [lab_call(lab_store.get, i) for i in ids]
    # the script first, from the trades as they were reviewed
    parts = []
    for t in trades:
        line = trade_surroundings(t, lab_eyes.moments)
        checks = trade_surroundings(
            t, lambda *a: lab_checks.checklist(*a, others=lab_store.load(LAB_DIR))
        )
        talk = "\n".join(
            f"{'trader' if m['from'] == 'trader' else 'Claude'}: {m['text'][:1500]}"
            for m in t.get("dialog") or []
        )
        last = next(
            (
                m
                for m in reversed(t.get("dialog") or [])
                if m.get("from") == "claude" and m.get("settled")
            ),
            {},
        )
        parts.append(
            {
                "title": f"{t['coin']} {'sell' if t['side'] == -1 else 'buy'}, {lab_eyes.berlin(int(t['entryTime']))}",
                "talk": talk,
                "settled": last.get("settled") or [],
                "story": "\n".join(
                    f"{x.get('clock')}  {x.get('text')}" for x in t.get("story") or []
                ),
                "checks": lab_checks.checklist_text(checks) if checks else "",
                "outcome": lab_claude.outcome_text(t, line),
            }
        )
    low = {x.lower() for x in [name, *retire]}
    ground = lab_store.ground(LAB_DIR)
    old = [g for g in ground if (g.get("setup") or "").strip().lower() in low]
    agreed = [g for g in ground if not (g.get("setup") or "").strip()]
    sc = lab_claude.parse_script(
        ask_claude(lab_claude.setup_script_prompt(name, brief, parts, old, agreed)),
        int(trades[0]["entryTime"]),
    )
    lines = [
        (x["text"], "step", x.get("must") is not False, x.get("on") or "")
        for x in sc["steps"]
    ]
    lines += [(x, "valid", True, "") for x in sc["valid"]] + [
        (x, "invalid", True, "") for x in sc["invalid"]
    ]
    if len([x for x in lines if x[1] == "step"]) < 3:
        raise HttpError(
            502,
            "claude_unavailable",
            "Claude wrote no script for the setup. Nothing was changed.",
        )
    # the trades take the name, the script replaces the old lines
    for t in trades:
        lab_call(lab_store.update, t["id"], {"name": name})
    for g in lab_store.ground(LAB_DIR):
        if (g.get("setup") or "").strip().lower() in low:
            lab_call(lab_store.ground_remove, g["id"])
    for text, kind, must, on in lines:
        lab_call(lab_store.ground_add, text, name, trades[0]["id"], kind, must, on)
    # each trade's whole review, redone with the setup, used, filled
    done = []
    for t in trades:
        got = redo_review({"id": t["id"]}, setup={"name": name, "brief": brief})[
            "trade"
        ]
        if not got.get("redo"):
            raise HttpError(
                502,
                "claude_unavailable",
                f"Claude's review of {t['coin']} did not come. The script is in, the rest stays as it was.",
            )
        got = lab_call(lab_store.use_redo, t["id"], ["story", "verdict"])
        lab_call(
            lab_store.drop_redo, t["id"]
        )  # its script part is the setup's script now: nothing left over (D118)
        got = lab_call(
            lab_store.update,
            t["id"],
            {"name": name, "filledAt": int(time.time() * 1000)},
        )
        done.append(
            {
                "id": got["id"],
                "grade": got.get("grade"),
                "story": len(got.get("story") or []),
                "tags": len(got.get("tags") or []),
            }
        )
    return {"name": name, "script": len(lines), "trades": done}


def flags_api(body=None):
    """The flags of Claude's (D123): each with its trade's coin, side and moment, for the page's System fixes."""
    trades = {t["id"]: t for t in lab_store.load(LAB_DIR)}
    out = []
    for x in lab_store.flags(LAB_DIR):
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


def check_flag(body):
    """Check a flag again (D123): the trade read with the code of now, and Claude says whether the flag still holds."""
    fid = (body or {}).get("id") if isinstance(body, dict) else None
    flag = next((x for x in lab_store.flags(LAB_DIR) if x["id"] == fid), None)
    if not flag:
        raise HttpError(404, "not_found", "No such flag.")
    trade = lab_call(lab_store.get, flag["trade"])
    checks = trade_surroundings(
        trade, lambda *a: lab_checks.checklist(*a, others=lab_store.load(LAB_DIR))
    )
    line = trade_surroundings(trade, lab_eyes.moments)
    got = lab_claude.parse_flag_check(
        ask_claude(
            lab_claude.flag_check_prompt(
                flag,
                trade,
                lab_checks.checklist_text(checks) if checks else "",
                lab_claude.moments_text(line),
            )
        )
    )
    if not got:
        raise HttpError(
            502,
            "claude_unavailable",
            "Claude did not say whether the flag holds. Nothing was changed.",
        )
    status, why = got
    return {
        "flags": lab_call(lambda d: lab_store.set_flags(d, [fid], status, checked=why))
    }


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
        "flags": lab_call(
            lambda d: lab_store.set_flags(
                d, ids, status, fix=b.get("fix"), reason=b.get("reason")
            )
        )
    }


def check_order(trade_id, changes):
    """An order moment must fill where the position fills (D130): the first touch of the entry price from the order is the first
    from the position's start, so the result, the fill and the reading agree. Refused in the trader's words otherwise."""
    if not isinstance(changes, dict) or changes.get("orderAt") is None:
        return
    trade = lab_call(lab_store.get, trade_id)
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
        candles().get(
            t["coin"],
            "1m",
            min(order, start) - 60000,
            max(order, start) + 24 * 3600000,
            with_forming=False,
        )
        if has_history()
        else None
    )
    m1 = (got.get("candles", []) if isinstance(got, dict) else got) or []
    if not m1:
        return
    a, b = lab_eyes.fill_at(t, m1, order), lab_eyes.fill_at(t, m1, start)
    if a != b:
        clock = lambda ms: lab_eyes.berlin(ms, day=False)  # noqa: E731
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
        return {"ground": lab_store.ground(LAB_DIR)}
    if method == "DELETE":
        return {
            "ground": lab_call(lab_store.ground_remove, (query.get("id") or [""])[0])
        }
    body = body if isinstance(body, dict) else {}
    if method == "UPDATE":
        return {
            "ground": lab_call(
                lab_store.ground_update, body.get("id"), body.get("changes")
            )
        }
    return {
        "ground": lab_call(
            lab_store.ground_add,
            body.get("text"),
            body.get("setup") or "",
            body.get("trade"),
            body.get("kind"),
            body.get("must"),
            body.get("on") or "",
        )
    }


def tell_story(body):
    """What happened on a trade, told by Claude from the system's observations and the candles (D77). Kept with the trade."""
    trade = lab_call(lab_store.get, (body or {}).get("id"))
    candles_ = trade_surroundings(trade, lab_eyes.candles_text) or "(no candles)"
    picture = claude_picture(trade)
    pic = picture_of(trade["id"])
    text = lab_claude.story_prompt(
        trade, candles_, story_=trade_story(trade), picture=pic, **picture
    )
    at = int(trade["entryTime"])
    look = EYES_DIR if pic else None
    story = lab_claude.parse_story(ask_claude(text, look_in=look), at)
    # D81: a line that contradicts the outcome goes back to Claude once, with why; what is still wrong is dropped
    wrong = lab_claude.check_story(story, trade, picture["line"])
    if wrong:
        log.warning(
            "story of %s: %d wrong lines, asking again", trade["id"], len(wrong)
        )
        story = lab_claude.parse_story(
            ask_claude(text + "\n\n" + lab_claude.wrong_text(wrong), look_in=look), at
        )
        bad = [x for x, _ in lab_claude.check_story(story, trade, picture["line"])]
        story = [x for x in story if x not in bad]
    return {"trade": lab_call(lab_store.set_story, trade["id"], story)}


def redo_review(body, setup=None):
    """Claude's whole new review of a trade (D88), from everything there is about it; kept as a proposal beside the trader's.
    What happened is checked against the outcome (D81); what the system missed goes to the list the detection fixes are
    worked from. setup (D119): {name, brief}, the trade's setup in the trader's words, when a whole setup is redone."""
    trade = lab_call(lab_store.get, (body or {}).get("id"))
    candles_ = trade_surroundings(trade, lab_eyes.candles_text) or "(no candles)"
    picture = claude_picture(trade)
    pic = picture_of(trade["id"])
    text = lab_claude.redo_prompt(
        trade, candles_, story_=trade_story(trade), picture=pic, setup=setup, **picture
    )
    at = int(trade["entryTime"])
    look = EYES_DIR if pic else None
    redo = lab_claude.parse_redo(ask_claude(text, look_in=look), at)
    wrong = lab_claude.check_story(redo["story"], trade, picture["line"])
    if wrong:
        log.warning(
            "redo of %s: %d wrong story lines, asking again", trade["id"], len(wrong)
        )
        redo = lab_claude.parse_redo(
            ask_claude(text + "\n\n" + lab_claude.wrong_text(wrong), look_in=look), at
        )
        bad = [
            x for x, _ in lab_claude.check_story(redo["story"], trade, picture["line"])
        ]
        redo["story"] = [x for x in redo["story"] if x not in bad]
    got = lab_call(lab_store.set_redo, trade["id"], redo)
    lab_call(lab_store.add_system_notes, trade["id"], got["redo"]["system"])
    return {"trade": got}


def propose_verdict(body):
    """Claude's proposal for a trade's verdict (D76): short answers to pick from and the grade it would give, from the whole
    review and the trader's other trades. Kept with the trade; the trader's own answers are not touched."""
    trade = lab_call(lab_store.get, (body or {}).get("id"))
    labels = sorted(
        {
            q
            for t in lab_store.load(LAB_DIR)
            if not t.get("deletedAt")
            for q in t.get("tags") or []
        }
    )
    pic = picture_of(trade["id"])
    f = finding_of_trade(trade["id"])
    system = None
    if f:  # D160: a system trade's verdict asks its cause and its lesson
        r = (f.get("result") or {}).get("R")
        system = {
            "setup": f.get("setup"),
            "result": f"{'won' if r > 0 else 'lost'} {r:+.2f}R"
            if isinstance(r, (int, float))
            else None,
        }
    text = lab_claude.verdict_prompt(
        trade,
        labels,
        story_=trade_story(trade),
        picture=pic,
        system=system,
        **claude_picture(trade),
    )
    got = lab_call(
        lab_store.set_proposal,
        trade["id"],
        lab_claude.parse_verdict(ask_claude(text, look_in=EYES_DIR if pic else None)),
    )
    lesson = (got.get("proposal") or {}).get("lesson")
    if f and lesson:
        got = check_trade_lesson(got, f) or got
    return {"trade": got}


def pending_reviews():
    """D160: the forward losses in review Claude has not reviewed yet, the oldest first: not submitted, not deleted."""
    trades = {t["id"]: t for t in lab_store.load(LAB_DIR) if not t.get("deletedAt")}
    out, seen = [], set()
    for f in sorted(lab_store.findings(LAB_DIR), key=lambda x: x.get("orderAt") or 0):
        t = trades.get(f.get("tradeId"))
        r = (f.get("result") or {}).get("R")
        if (
            f.get("source") != "live"
            or not t
            or not isinstance(r, (int, float))
            or r >= 0
        ):
            continue
        if t.get("submitted") or t.get("reviewedBy"):
            continue
        if archived(f):  # D164: a setup that left the detector gets no new reviews
            continue
        # D160, the second reader: variants of one family raise the same position (one coin, order, entry and stop); it is
        # one trade and gets one review, copied to its twins (two reviews of it had said two causes)
        k = position_key(f)
        if k in seen:
            continue
        seen.add(k)
        out.append((f.get("orderAt") or 0, t["id"]))
    return [tid for _, tid in sorted(out)]


def position_key(f):
    return (
        f.get("coin"),
        f.get("orderAt"),
        round(float(f.get("entry") or 0), 10),
        round(float(f.get("stop") or 0), 10),
    )


TALK_TURNS = 5  # the trader's messages at most; the last is the page's Finish line
FINISH_LINE = "Finish the talk now. No more questions: for anything still open, take your best assumption, list everything settled, and say you are done."


def claude_talk(trade_id, finding):
    """D162: the talk as the trader has it, both sides by Claude: the trader's side from the facts (lab_claude.trader_turn_prompt),
    the app's Claude through ask_about_trade, until the app's Claude says it is done, then wrapped up like the page's Finish."""
    line = trade_surroundings(lab_call(lab_store.get, trade_id), lab_eyes.moments) or []
    for turn in range(TALK_TURNS):
        trade = lab_call(lab_store.get, trade_id)
        dialog = trade.get("dialog") or []
        last = next((m for m in reversed(dialog) if m.get("from") == "claude"), None)
        if last and last.get("done"):
            break
        said = ask_claude(
            lab_claude.trader_turn_prompt(trade, finding, dialog, line), effort="low"
        ).strip()
        words = lab_claude.plain_text(said.strip().strip('"').strip())
        finish = (
            turn == TALK_TURNS - 1 or words.upper().startswith("FINISH") or not words
        )
        msg = FINISH_LINE if finish else words[:2000]
        trade = ask_about_trade({"id": trade_id, "message": msg, "finish": finish})
        if finish:
            break
    # wrapped up (the page's Wrap up: the fill starts from a wrapped talk)
    trade = lab_call(lab_store.get, trade_id)
    dialog = list(trade.get("dialog") or [])
    for i in range(len(dialog) - 1, -1, -1):
        if dialog[i].get("from") == "claude":
            if not dialog[i].get("wrapped"):
                dialog[i] = dict(
                    dialog[i],
                    wrapped=True,
                    done=dialog[i].get("done") or "Finished by the reviewer.",
                )
                trade = lab_call(lab_store.update, trade_id, {"dialog": dialog})
            break
    return trade


def claude_fill(trade_id):
    """D162: the fill as the page fills after the talk (lab-view.js afterTalk): the story, the verdict with the lesson, the grade,
    its why and the quick answers where none stand, the settled lines and the drafted script into the family's script, filledAt."""
    tell_story({"id": trade_id})
    got = propose_verdict({"id": trade_id})["trade"]
    pr = got.get("proposal") or {}
    if not pr.get("grade"):
        raise HttpError(502, "no_verdict", "Claude gave no grade.")
    ch = {}
    if not got.get("grade"):
        ch["grade"] = pr["grade"]
    if not (got.get("gradeWhy") or "").strip() and pr.get("why"):
        ch["gradeWhy"] = pr["why"]
    if not got.get("tags"):
        tags = []
        for q in (pr.get("better") or []) + (pr.get("right") or []):
            if q not in tags:
                tags.append(q)
        ch["tags"] = tags[:8]
    if ch:
        got = lab_call(lab_store.update, trade_id, ch)
    name = (got.get("name") or "").strip()
    if name:
        ground = lab_store.ground(LAB_DIR)
        same = lambda a, b: (a or "").strip().lower() == (b or "").strip().lower()  # noqa: E731
        have = {
            g.get("text", "").strip().lower()
            for g in ground
            if same(g.get("setup"), name)
        }
        had_script = bool(have)  # the family had a script before this review
        settled = (
            next(
                (
                    m.get("settled")
                    for m in reversed(got.get("dialog") or [])
                    if m.get("from") == "claude" and m.get("settled")
                ),
                None,
            )
            or []
        )

        def add_line(text, kind, must, on):
            try:  # a full script never fails the review (D162: the store's cap)
                lab_call(lab_store.ground_add, text, name, trade_id, kind, must, on)
            except HttpError as e:
                log.warning("a script line of %s was not kept: %s", name, e)

        for x in settled:
            text = (x.get("text") or "").strip()
            if text and text.lower() not in have:
                kind = (
                    x.get("kind") if x.get("kind") in ("valid", "invalid") else "step"
                )
                add_line(
                    text,
                    kind,
                    x.get("kind") != "nice",
                    "",
                )
                have.add(text.lower())
        # the drafted script only when the family has none yet (D162: every review drafted its own wording and the family's
        # script grew by a dozen lines a review); the talk's settled lines above join it whenever they are new
        draft = None
        if not had_script:
            try:
                draft = draft_script({"id": trade_id})["draft"]
            except HttpError:
                draft = None
        for x in (draft or {}).get("steps") or []:
            if x["text"].strip().lower() not in have:
                add_line(
                    x["text"],
                    "step",
                    bool(x.get("must")),
                    x.get("on") or "",
                )
                have.add(x["text"].strip().lower())
        for kind in ("valid", "invalid"):
            for text in (draft or {}).get(kind) or []:
                if text.strip().lower() not in have:
                    add_line(text, kind, True, "")
                    have.add(text.strip().lower())
    return lab_call(lab_store.update, trade_id, {"filledAt": int(time.time() * 1000)})


def claude_review(trade_id):
    """D162: one forward loss reviewed by Claude as the trader reviews: Go (ready, locked), the talk, the fill, the lesson checked
    on the minutes, submitted and marked as Claude's; the same review copied to the variants that raised the same position."""
    trade = lab_call(lab_store.get, trade_id)
    f = finding_of_trade(trade_id)
    if trade.get("ready") is False:
        trade = lab_call(lab_store.update, trade_id, {"ready": True})
    if not trade.get("locked"):
        lock_trade({"id": trade_id, "locked": True})
    if not any(m.get("from") == "trader" for m in trade.get("dialog") or []) or not any(
        m.get("done") for m in trade.get("dialog") or [] if m.get("from") == "claude"
    ):
        claude_talk(trade_id, f)
    got = claude_fill(trade_id)
    pr = got.get("proposal") or {}
    if f and pr.get("lesson"):
        got = check_trade_lesson(got, f) or got
    out = lab_call(
        lab_store.update, trade_id, {"reviewedBy": "claude", "submitted": True}
    )
    # the same position raised by the family's other variants: the same review, said as such
    if f:
        k = position_key(f)
        for g in lab_store.findings(LAB_DIR):
            tid = g.get("tradeId")
            if (
                not tid
                or tid == trade_id
                or g.get("source") != "live"
                or position_key(g) != k
            ):
                continue
            twin = next((t for t in lab_store.load(LAB_DIR) if t["id"] == tid), None)
            if not twin or twin.get("deletedAt") or twin.get("submitted"):
                continue
            if twin.get("ready") is False:
                lab_call(lab_store.update, tid, {"ready": True})
            if not twin.get("locked"):
                lock_trade({"id": tid, "locked": True})
            lab_call(lab_store.set_story, tid, out.get("story") or [])
            lab_call(lab_store.set_proposal, tid, dict(pr, samePositionAs=trade_id))
            lab_call(
                lab_store.update,
                tid,
                {
                    "dialog": out.get("dialog") or [],
                    "grade": out.get("grade"),
                    "gradeWhy": out.get("gradeWhy") or "",
                    "tags": out.get("tags") or [],
                    "filledAt": int(time.time() * 1000),
                    "reviewedBy": "claude",
                    "submitted": True,
                },
            )
    return out


def reset_claude_reviews():
    """D162, the trader: "manually delete all the review trades and review again": every review copy Claude made or that went
    to Reviews by itself is purged, its finding is new again (not kept out), so the next detector run takes the losses back to
    Reviews and the reviewer reviews them the page's way. The trader's own reviews are not touched."""
    trades = {t["id"]: t for t in lab_store.load(LAB_DIR)}
    gone, reset = 0, 0
    for f in lab_store.findings(LAB_DIR):
        tid = f.get("tradeId")
        t = trades.get(tid) if tid else None
        if not t or not (t.get("reviewedBy") == "claude" or f.get("autoTaken")):
            continue
        if (
            t.get("reviewedBy") != "claude"
            and (t.get("dialog") or t.get("grade"))
            and not f.get("autoTaken")
        ):
            continue  # the trader worked on it
        if not t.get("deletedAt"):
            lab_call(lab_store.delete, tid)
        lab_call(lab_store.purge, tid)
        gone += 1
        lab_store._set_finding(  # noqa: SLF001 - the store's own setter
            LAB_DIR,
            f["id"],
            lambda x: dict(
                {
                    k: v
                    for k, v in x.items()
                    if k not in ("tradeId", "takenAt", "autoTaken", "keptOut")
                },
                status="new",
            ),
        )
        reset += 1
    if REVIEWER is not None:
        REVIEWER.failed.clear()
    return {"purged": gone, "reset": reset}


def reviewer_status():
    """D160: what Claude's reviewer is doing: the trades waiting, the ones it reviews now, the ones that failed."""
    waiting = pending_reviews()
    if REVIEWER is None:
        return {"on": False, "waiting": len(waiting)}
    return dict(REVIEWER.status(), on=True, waiting=len(waiting))


def finding_of_trade(trade_id):
    """D160: the system trade a review was made from (a forward or a backtest trade), or None for the trader's own."""
    for f in lab_store.findings(LAB_DIR):
        if f.get("tradeId") == trade_id and f.get("source") in ("live", "autopsy"):
            return f
    return None


def check_trade_lesson(trade, f):
    """D160: the lesson's position read on the 1m candles from the system's order, the same rule as the system's own check."""
    lesson = (trade.get("proposal") or {}).get("lesson")
    if not lesson or not lab_store.lesson_position(lesson, f):
        return None
    frm = int(f.get("orderAt") or 0)
    rows = minutes_of(f["coin"], frm, int(time.time() * 1000))
    res = lab_store.check_lesson(
        lesson,
        f,
        rows,
        int(time.time() * 1000),
        lab_store.coin_tick(f["coin"], minutes_of, frm),
    )
    return lab_call(lab_store.set_lesson_result, trade["id"], res) if res else None


def draft_script(body):
    """Claude's draft of the script of a trade's setup (D69), from the review of this trade. Nothing is saved: the trader takes
    the lines they agree with."""
    trade = lab_call(lab_store.get, (body or {}).get("id"))
    if not (trade.get("name") or "").strip():
        raise HttpError(
            400,
            "bad_request",
            "Name the setup first: a script belongs to a setup's name.",
        )
    text = lab_claude.script_prompt(
        trade, story_=trade_story(trade), **claude_picture(trade)
    )
    return {"draft": lab_claude.parse_script(ask_claude(text), int(trade["entryTime"]))}


EDITABLE_TEXT = [
    "coin",
    "tf",
    "sess",
    "pattern",
    "grade",
    "entryNote",
    "exitNote",
    "detectionVerdict",
]
EDITABLE_NUMBER = [
    "entry",
    "stop",
    "target",
    "riskUsd",
    "rMultiple",
    "dollarResult",
    "time",
]
EDITABLE_OBJECTS = ["detectionSnapshot", "entryCandles"]
EDITABLE_NUMERIC_FIELDS = [
    "atrAtEntry",
    "prevDailyHigh",
    "prevDailyLow",
    "prevH4High",
    "prevH4Low",
    "prevWeekHigh",
    "prevWeekLow",
]

# What a journal save may carry. Anything else in the body is ignored, wrong types are refused.
JOURNAL_TEXT = [
    "coin",
    "tf",
    "sess",
    "pattern",
    "grade",
    "entryNote",
    "exitNote",
    "detectionVerdict",
]
JOURNAL_NUMBERS = [
    "time",
    "entry",
    "stop",
    "target",
    "rewardR",
    "riskUsd",
    "rMultiple",
    "dollarResult",
    "resolvedTime",
    "exitPrice",
]
# Objects that trades journaled before the 2026-09-28 reset may carry; checked so a restored old record still saves.
JOURNAL_OBJECTS = ["context", "afterExit", "exitContext"]
MAX_OBJECT = 200_000
MAX_TEXT = 5000
MAX_SHOT = 10 * 1024 * 1024


def _is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def check_journal_payload(data):
    """A clear 400 for a save with a wrong type or size. Old clients that send fewer fields keep working."""

    def bad(msg):
        raise HttpError(400, "bad_request", msg)

    eid = data.get("id")
    if eid is not None and not (isinstance(eid, str) and 0 < len(eid) <= 300):
        bad("id must be a text of 1 to 300 characters.")
    if data.get("status") not in (None, "open", "closed"):
        bad("status must be open or closed.")
    if data.get("outcome") not in (None, "win", "loss", "breakeven"):
        bad("outcome must be win, loss or breakeven.")
    for k in JOURNAL_TEXT:
        v = data.get(k)
        if v is not None and not (isinstance(v, str) and len(v) <= MAX_TEXT):
            bad(f"{k} must be text of at most {MAX_TEXT} characters.")
    for k in JOURNAL_NUMBERS:
        v = data.get(k)
        if v is not None and not _is_number(v):
            bad(f"{k} must be a number.")
    if data.get("dir") not in (None, 1, -1):
        bad("dir must be 1 (long) or -1 (short).")
    if data.get("source") not in (None, "manual"):
        bad("source must be manual.")
    if data.get("origin") not in (None, "missed"):
        bad("origin must be missed.")
    coin = data.get("coin")
    if coin is not None and not (
        isinstance(coin, str) and re.fullmatch(r"[A-Z0-9]{2,10}", coin)
    ):
        bad("coin must be 2 to 10 capital letters or digits.")
    for k in ("taken", "followedRules", "autoSettled"):
        if data.get(k) is not None and not isinstance(data[k], bool):
            bad(f"{k} must be true or false.")
    for k in ("snapshot", "detectionSnapshot"):
        if data.get(k) is not None and not isinstance(data[k], dict):
            bad(f"{k} must be an object.")
    if data.get("exitKind") not in (None, "stop", "target"):
        bad("exitKind must be stop or target.")
    for k in JOURNAL_OBJECTS:
        v = data.get(k)
        if v is not None and not (
            isinstance(v, dict) and len(json.dumps(v)) <= MAX_OBJECT
        ):
            bad(f"{k} must be an object of at most {MAX_OBJECT // 1000} KB.")
    candles = data.get("entryCandles")
    if candles is not None and not (isinstance(candles, list) and len(candles) <= 5000):
        bad("entryCandles must be a list of at most 5000 candles.")
    for k in EDITABLE_NUMERIC_FIELDS:
        if data.get(k) is not None and not _is_number(data[k]):
            bad(f"{k} must be a number.")
    for k in ("entryScreenshot", "exitScreenshot"):
        v = data.get(k)
        if v is not None and not (isinstance(v, str) and len(v) <= MAX_SHOT):
            bad(f"{k} must be an image as text of at most 10 MB.")


def remove_screenshot(rel_path):
    """Delete a screenshot file. Only the file name counts, so a crafted path can never leave the screenshots folder."""
    if not rel_path:
        return
    name = os.path.basename(str(rel_path).replace("\\", "/"))
    if not name or name in (".", ".."):
        return
    full = os.path.abspath(os.path.join(SCREENSHOT_DIR, name))
    if full.startswith(os.path.abspath(SCREENSHOT_DIR) + os.sep) and os.path.isfile(
        full
    ):
        os.remove(full)


def load_tv_drawings():
    try:
        with open(TV_DRAWINGS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def save_tv_drawings(data):
    os.makedirs(JOURNAL_DIR, exist_ok=True)
    tmp = TV_DRAWINGS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    lab_store.replace_file(tmp, TV_DRAWINGS_FILE)


class TvBridge:
    """One long-lived `node tradingview.js serve` process for every TradingView request.

    Starting a Node process per call loaded the MCP modules and reconnected to TradingView each time (about half a second, a second and
    a half when cold). The long-lived process keeps the modules and the connection: a call costs a few milliseconds plus the chart work
    itself. One request at a time, in arrival order (the chart is one shared resource). A process that died, hung or answered nonsense
    is replaced on the next call."""

    def __init__(self):
        self.lock = threading.Lock()
        self.proc = None
        self.lines = queue.Queue()
        self.next_id = 1

    def _reader(self, proc):
        try:
            for line in proc.stdout:
                self.lines.put((proc, line))
        except (OSError, ValueError):
            pass  # its pipe closed by stop(): the process is gone
        self.lines.put((proc, None))  # the process ended

    def _start(self):
        self.proc = subprocess.Popen(
            ["node", TV_BRIDGE, "serve"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            text=True,
            bufsize=1,
            cwd=COCKPIT_DIR,
        )
        threading.Thread(target=self._reader, args=(self.proc,), daemon=True).start()

    def stop(self):
        proc, self.proc = self.proc, None
        self._drop(proc)

    @staticmethod
    def _drop(proc):
        """D180: a bridge process ended for good: killed, waited for and its pipes closed (each restart left them open)."""
        if proc is None:
            return
        try:
            proc.kill()
        except OSError:
            pass
        try:
            proc.wait(timeout=2)
        except (OSError, subprocess.TimeoutExpired):
            pass
        for pipe in (proc.stdin, proc.stdout):
            try:
                if pipe:
                    pipe.close()
            except OSError:
                pass

    def call(self, action, payload, timeout=60):
        with self.lock:
            for attempt in (0, 1):
                if self.proc is None or self.proc.poll() is not None:
                    self.stop()  # a process that ended: its pipes closed before the next
                    try:
                        self._start()
                    except FileNotFoundError:
                        return {
                            "ok": False,
                            "code": "no_node",
                            "message": "Node.js was not found.",
                            "fix": "Install Node.js 18 or newer and restart the server.",
                        }
                rid = self.next_id
                self.next_id += 1
                proc = self.proc
                try:
                    proc.stdin.write(
                        json.dumps({"id": rid, "action": action, "payload": payload})
                        + "\n"
                    )
                    proc.stdin.flush()
                except (OSError, ValueError):
                    self.stop()
                    continue  # a dead process: start a new one and ask again
                deadline = time.monotonic() + timeout
                while True:
                    try:
                        who, line = self.lines.get(
                            timeout=max(0.05, deadline - time.monotonic())
                        )
                    except queue.Empty:
                        self.stop()
                        return {
                            "ok": False,
                            "code": "timeout",
                            "message": "TradingView did not answer in time.",
                            "fix": "Check that TradingView is open and not frozen, then try again.",
                        }
                    if who is not proc:
                        continue  # an old process
                    if line is None:
                        self.stop()
                        break  # ended while we waited: try once more with a new one
                    try:
                        answer = json.loads(line)
                    except ValueError:
                        continue
                    if answer.get("id") != rid:
                        continue  # a late answer to an earlier call
                    answer.pop("id", None)
                    return answer
            return {
                "ok": False,
                "code": "bridge_error",
                "message": "The TradingView bridge stopped. Run node cockpit/tools/tradingview.js health in a terminal to see why.",
                "fix": "Run node cockpit/tools/tradingview.js health in a terminal to see the error.",
            }


TV_BRIDGE_PROC = TvBridge()
atexit.register(TV_BRIDGE_PROC.stop)


def run_tv_bridge(action, payload):
    """Call tradingview.js. It prints one JSON line: {ok: true, ...} or {ok: false, code, message, fix}."""
    mock = os.environ.get("NEXUS_TV_BRIDGE_MOCK", "")
    if mock:
        if mock == "notrunning":
            return {
                "ok": False,
                "code": "not_running",
                "message": "TradingView is not running with the debug port open.",
                "fix": "Start TradingView Desktop with --remote-debugging-port=9222, or run the tv_launch tool of the TradingView MCP.",
            }
        if mock == "chart":
            return {
                "ok": False,
                "code": "chart_error",
                "message": "TradingView answered, but the chart did not accept the drawing.",
                "fix": "Open a chart tab in TradingView and try again.",
            }
        if action == "draw":
            risk = abs(payload["entry"] - payload["stop"])
            return {
                "ok": True,
                "entity_id": "MOCK" + str(abs(hash(payload.get("key", ""))) % 100000),
                "symbol": "KRAKEN:" + str(payload.get("coin", "")) + "USD",
                "timeframe": payload.get("tf"),
                "switched_symbol": False,
                "risk_reward": round(
                    abs(payload["target"] - payload["entry"]) / risk, 2
                )
                if risk
                else None,
            }
        if action == "health":
            return {"ok": True, "symbol": "KRAKEN:ALGOUSD", "resolution": "15"}
        if action == "open":
            return {
                "ok": True,
                "symbol": "KRAKEN:" + str(payload.get("coin", "")) + "USD",
            }
        return {"ok": True, "removed": True}
    return TV_BRIDGE_PROC.call(action, payload)


class AppHandler(BaseHTTPRequestHandler):
    # HTTP/1.1 keeps the connection open, so the page's 15 or so files do not each pay for a new one.
    # Every answer therefore carries a Content-Length (the event stream closes its connection on purpose).
    protocol_version = "HTTP/1.1"
    server_version = "Nexus"
    sys_version = ""

    def log_message(self, fmt, *args):
        pass  # keep the console quiet

    # ---- sending

    def _send(self, status, headers, body=b""):
        self.send_response(status)
        for k, v in headers.items():
            self.send_header(k, v)
        # D180: no other site may show the Cockpit in a frame (a click there could press Start fresh), guess a type or
        # learn its address from a link
        for k, v in SECURITY_HEADERS.items():
            if k not in headers:
                self.send_header(k, v)
        if "Content-Length" not in headers and status != 304:
            self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body and self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, status, payload):
        body, head = (
            json.dumps(payload).encode(),
            {"Content-Type": "application/json", "Cache-Control": "no-store"},
        )
        # D179: a large answer goes compressed when the browser takes it (a list of thousands of trades, a tenth of the bytes)
        if len(body) > 256 * 1024 and "gzip" in (
            self.headers.get("Accept-Encoding") or ""
        ):
            body = gzip.compress(body, compresslevel=1, mtime=0)
            head = dict(head, **{"Content-Encoding": "gzip", "Vary": "Accept-Encoding"})
        self._send(status, head, body)

    def _error(self, err):
        # The request body may be unread (a refused host or an oversized body), so the next bytes on this
        # connection would be read as a new request. Close it after any error answer.
        body = json.dumps({"error": err.message, "code": err.code}).encode()
        self._send(
            err.status,
            {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
                "Connection": "close",
            },
            body,
        )

    # ---- reading

    def read_json_body(self, limit=http_utils.MAX_BODY):
        """The JSON object of the request, or None when it is not valid JSON. Too large is a 413."""
        try:
            return http_utils.read_json(self.headers, self.rfile, limit)
        except HttpError as err:
            if err.status == 413:
                self.close_connection = (
                    True  # the unread body would confuse the next request
                )
                raise
            return None

    # ---- one guard for every route: same machine only, structured errors, a crash never kills the thread

    def _dispatch(self, unsafe, route):
        try:
            http_utils.check_local(self.headers, unsafe)
            route()
        except HttpError as err:
            try:
                self._error(err)
            except OSError:  # a stopped call: the page left before the answer (D107)
                self.close_connection = True
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            self.close_connection = True  # the browser left, nothing to answer
        except (
            lab_store.StoreError
        ) as e:  # D180: a store refusal outside lab_call, in the same words and shape
            unavailable = isinstance(e, lab_store.StoreUnavailable)
            try:
                self._error(
                    HttpError(
                        503 if unavailable else 400,
                        "store_unavailable" if unavailable else "bad_request",
                        str(e),
                    )
                )
            except OSError:
                self.close_connection = True
        except Exception:  # noqa: BLE001 - the last line of defence, logged with the request
            log.exception("%s %s failed", self.command, self.path)
            try:
                self._json(500, {"error": "internal error", "code": "internal"})
            except OSError:
                self.close_connection = True

    def do_GET(self):
        self._dispatch(False, self._get)

    def do_HEAD(self):
        self._dispatch(False, self._get)

    def do_POST(self):
        _claude_call.id = (self.headers.get("X-Claude-Call") or "")[:64] or None  # D107
        self._dispatch(True, self._post)

    def do_DELETE(self):
        self._dispatch(True, self._delete)

    # ---- routes

    def _get(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/kraken":
            self.proxy_kraken(parsed)
        elif parsed.path == "/api/candles":
            self.serve_candles(parsed)
        elif parsed.path == "/api/map":
            self.serve_map(parsed)
        elif parsed.path == "/api/alerts":
            self._json(200, {"alerts": load_alerts()})
        elif parsed.path == "/api/settings":
            self._json(200, {"settings": load_settings()})
        elif parsed.path == "/api/accounts":  # D179: every account the book played
            self._json(200, accounts_api())
        elif parsed.path == "/api/live/log":  # D168: Today's log
            q = urllib.parse.parse_qs(parsed.query)
            try:
                self._json(200, day_log((q.get("day") or [None])[0]))
            except ValueError:
                raise HttpError(400, "bad_request", "Send the day as YYYY-MM-DD.")
        elif (
            parsed.path == "/api/live/status"
        ):  # D158: when the detector last ran, whether it is catching up
            self._json(200, live_status())
        elif (
            parsed.path == "/api/lab/reviewer"
        ):  # D160: Claude's reviews of the forward losses
            self._json(200, reviewer_status())
        elif (
            parsed.path == "/api/backtest/refresh"
        ):  # D164: the nightly refresh's last run
            self._json(
                200,
                dict(REFRESHER.status(), on=True)
                if REFRESHER is not None
                else {"on": False, "running": False},
            )
        elif (
            parsed.path == "/api/improve"
        ):  # D168: the Improve page: the job running, the last results, the history
            self._json(
                200,
                dict(REFRESHER.improve_status(), on=True)
                if REFRESHER is not None
                else {"on": False, "running": None, "history": []},
            )
        elif (
            parsed.path == "/api/backtest/setups"
        ):  # D151: the setups the detector runs, for the Backtest's diagrams
            setups = running_setups()
            self._json(
                200,
                {"setups": setups} if setups else {"setups": [], "say": NO_SETUPS},
            )
        elif (
            parsed.path == "/api/edge/families"
        ):  # D153: each family's backtest and forward record, ranked by trust
            setups = running_setups()
            # D174: the families' four year records, written with the system (the rank the gate picked by); the file's time in
            # the cache key, so a system just applied ranks by its own records at once
            fb_path = os.path.join(
                os.path.dirname(SETUPS_FILE), "family-backtest.json"
            )  # beside the setups the detector runs (the tests point both at their own folder)
            fb = (read_json_file(fb_path, {}) or {}).get("families") or None
            fbt = os.path.getmtime(fb_path) if os.path.exists(fb_path) else 0
            fams = memo(
                f"families:{fbt}",
                lambda: edge_stats.families(forward_findings(), setups, fb),
            )
            self._json(
                200,
                {
                    "families": fams,
                    # D173 (19.4): every running setup numbered by the same trust, with its family's number
                    "setups": memo(
                        f"setups-ranked:{fbt}",
                        lambda: edge_stats.setups_ranked(
                            forward_findings(), setups, fams, own=bool(fb)
                        ),
                    ),
                },
            )
        elif parsed.path == "/api/notes":  # D148: the notes of the day on the Journal
            self._json(
                200,
                note_of((urllib.parse.parse_qs(parsed.query).get("day") or [""])[0]),
            )
        elif (
            parsed.path == "/api/lab/setups"
        ):  # D143: every setup's record, Found and the trader's
            self._json(200, {"setups": lab_call(lambda _d: setup_records())})
        elif parsed.path == "/api/lab/similar":
            q = urllib.parse.parse_qs(parsed.query)
            self._json(
                200, lab_call(lambda _d: similar_trades((q.get("id") or [""])[0]))
            )
        elif parsed.path == "/api/research/list":
            self._json(200, {"files": research_list()})
        elif parsed.path == "/api/research/file":
            q = urllib.parse.parse_qs(parsed.query)
            self._json(
                200,
                research_file(
                    (q.get("path") or [""])[0], (q.get("section") or [None])[0]
                ),
            )
        elif parsed.path == "/api/drawings":
            coin = (urllib.parse.parse_qs(parsed.query).get("coin") or [""])[0]
            self._json(200, {"coin": coin, "drawings": load_drawings(coin)})
        elif parsed.path == "/api/map/state":
            q = urllib.parse.parse_qs(parsed.query)
            at = (q.get("at") or [""])[0]
            try:
                at = int(at) if at else None
            except ValueError:
                raise HttpError(
                    400, "bad_request", "at must be milliseconds."
                ) from None
            self._json(200, MAP.state((q.get("coin") or [""])[0], at))
        elif parsed.path == "/api/health":
            self._json(
                200,
                {
                    "ok": True,
                    "uptime": round(time.time() - STARTED, 1),
                    "prod": prod_enabled(),
                },
            )
        elif parsed.path == "/api/journal":
            try:
                entries = load_journal()
            except (ValueError, OSError) as err:
                # Plain text on purpose: the page treats an answer it cannot parse as JSON as "could not load the journal".
                log.error("journal file cannot be read: %s", err)
                self._send(
                    500,
                    {
                        "Content-Type": "text/plain; charset=utf-8",
                        "Cache-Control": "no-store",
                    },
                    b"The journal file cannot be read. Fix or restore cockpit/data/journal.json (journal.json.bak is one step back).",
                )
                return
            self._json(200, {"entries": entries})
        elif parsed.path == "/api/styles":
            # the trading styles and their profiles (cockpit/styles/styles.json), one file for the page and the server
            self._json(200, styles.load())
        elif parsed.path == "/api/version":
            self._json(200, code_version())
        elif parsed.path == "/api/lab/trades":
            self._json(200, {"trades": lab_trades()})
        elif parsed.path == "/api/lab/ground":
            self._json(200, ground_api("GET", None, {}))
        elif parsed.path == "/api/lab/flags":
            self._json(200, flags_api())
        elif (
            parsed.path == "/api/lab/findings/check"
        ):  # D157: a system trade read again on the 1m candles
            fid = (urllib.parse.parse_qs(parsed.query).get("id") or [""])[0]
            self._json(200, check_finding(fid))
        elif (
            parsed.path == "/api/lab/findings/one"
        ):  # D179: one trade's whole record (a lean list's row, when it is opened)
            fid = (urllib.parse.parse_qs(parsed.query).get("id") or [""])[0]
            got = next(
                (f for f in lab_call(lab_store.findings) if f.get("id") == fid), None
            )
            if got is None:
                raise HttpError(404, "not_found", "No such trade.")
            self._json(200, {"finding": got})
        elif parsed.path == "/api/lab/findings":  # D134: the Found list
            live = (urllib.parse.parse_qs(parsed.query).get("live") or [""])[0] == "1"
            if live and "brief=1" in (parsed.query or ""):
                notify.page_seen()  # D173: a page is open, it rings itself (alerts.js), the server stays quiet
            if live and DETECTOR is not None and time.time() - _settled["at"] > 20:
                settle_live()  # D158: what the page reads is ended where the stored minutes ended it
            q = urllib.parse.parse_qs(parsed.query)
            if (
                (q.get("archived") or [""])[0] == "1"
            ):  # D164: the archived forward trades too, each marked (the Reviews page)
                items = [
                    dict(f, archived=True) if archived(f) else f
                    for f in lab_call(lab_store.findings)
                ]
            else:
                items = visible_findings()
            if live:
                # D143: the detector's findings only (the page polls them every 30 seconds)
                items = [f for f in items if f.get("source") == "live"]
            folds = forward_folds(
                items
            )  # D176: one trade per take, one per coin at a time
            if folds:
                items = [
                    dict(f, folded=folds[f["id"]]) if f.get("id") in folds else f
                    for f in items
                ]
            # D173 (19.5): every live trade with the risk gate's verdict, as a label
            gates = risk_gate(
                [f for f in items if not f.get("archived")],
                load_settings().get("account") or {},
            )  # an archived trade was never live: it takes no place in a day
            if gates:
                items = [
                    dict(f, gate=gates[f["id"]]) if f.get("id") in gates else f
                    for f in items
                ]
            # D177: the trader's book, every live trade's verdict and the account's state (Live's Your trades and its path)
            bk = book_of(items)
            if bk["marks"]:
                items = [
                    dict(f, book=bk["marks"][f["id"]])
                    if f.get("id") in bk["marks"]
                    else f
                    for f in items
                ]
            if live:
                items = watch_items(items)  # D179: Closes today
            if (urllib.parse.parse_qs(parsed.query).get("brief") or [""])[0] == "1":
                # D153: the tables need the position and the result, not the facts (a tenth of the bytes)
                keep = (
                    "id",
                    "coin",
                    "tf",
                    "side",
                    "kz",
                    "setup",
                    "orderAt",
                    "touchAt",
                    "entry",
                    "stop",
                    "target",
                    "result",
                    "source",
                    "status",
                    "live",
                    "plan",  # D157: a forming trade's level and planned position
                    "tradeId",
                    "autoTaken",
                    "keptOut",
                    "formingSince",  # D160: when its forming row first showed
                    "archived",  # D164
                    "gate",  # D173
                    "folded",  # D176: the system counts another trade for it (same take, busy coin)
                    "book",  # D177: in the trader's book, next, or not and why
                    "shownLate",  # D173
                    "closes",  # D179: the odds of closing today
                )
                items = [{k: f.get(k) for k in keep} for f in items]
            elif (q.get("lean") or [""])[0] == "1":
                # D179, the trader: "production ready and fast in all aspects changing pages": the lists' load was 21 MB, nine
                # tenths of it the backtest's facts and study text, read only on the trade that is opened: a backtest row comes
                # without them (lean), its whole record from /api/lab/findings/one when it is opened
                items = [
                    f
                    if f.get("source") == "live"
                    else dict(
                        {k: v for k, v in f.items() if k not in ("facts", "study")},
                        lean=True,
                    )
                    for f in items
                ]
            cur = bk["accounts"][-1]
            self._json(
                200,
                {
                    "findings": items,
                    "status": live_status(),
                    "book": dict(
                        bk["state"],
                        # D179: the account's path (its closed trades in order) and how many accounts came before it
                        path=[
                            [t.get("exitAt"), t.get("pnlPct")]
                            for t in cur["trades"]
                            if t.get("exitAt")
                        ],
                        accounts=len(bk["accounts"]),
                        passed=sum(
                            1 for a in bk["accounts"] if a["result"] == "passed"
                        ),
                        failed=sum(
                            1 for a in bk["accounts"] if a["result"] == "failed"
                        ),
                    ),
                },
            )
        elif parsed.path == "/api/tradingview/drawings":
            self._json(200, {"drawings": load_tv_drawings()})
        elif parsed.path == "/api/reports/trades":
            self._json(200, report_trades())
        elif parsed.path == "/api/data/export":
            body = json.dumps(export_data(), indent=1).encode("utf-8")
            self._send(
                200,
                {
                    "Content-Type": "application/json",
                    "Content-Disposition": 'attachment; filename="nexus-cockpit-data.json"',
                    "Cache-Control": "no-store",
                },
                body,
            )
        elif parsed.path == "/api/dev/reload":
            self.serve_dev_reload()
        elif parsed.path == "/api/tradingview/health":
            self._json(200, run_tv_bridge("health", {}))
        elif parsed.path.startswith("/screenshots/"):
            self.serve_screenshot(parsed.path)
        elif parsed.path.startswith("/api/"):
            self._json(404, {"error": "not found", "code": "not_found"})
        elif (
            parsed.path
            in (
                # the desk (D148): the Journal is home, the Chart, the Backtest, Settings
                "/journal",
                "/journal/closed",
                "/forward",
                "/reviews",
                "/stats",
                "/improve",
                "/accounts",  # D179
                "/help",  # D182
                "/journal/stats",
                "/chart",
                "/backtest",
                "/backtest/found",
                "/backtest/research",
                "/settings",
                # the addresses of before, which the app forwards (D91, D93, D146)
                "/trade",
                "/trade/plan",
                "/setups",
                "/setups/found",
                "/setups/live",
                "/journal/reviews",
                "/research",
                "/plan",
                "/playbook",
                "/analytics",
                "/today",
                "/reports",
            )
            or parsed.path.startswith("/settings/")
            or parsed.path.startswith("/help/")
            or parsed.path.startswith("/trade/")
            or parsed.path.startswith("/backtest/")
            or parsed.path.startswith("/forward/")
            or parsed.path == "/live"
            or parsed.path.startswith("/live/")  # D154: a live trade's page
            or parsed.path.startswith(
                "/chart/"
            )  # D159: the Chart at a coin, a timeframe and a replay moment
        ):
            # the desk's pages (D91, D93, D146, D148: the names of before too, which the app writes as the new ones): the app
            self.serve_static("/index.html")
        elif parsed.path == "/review" or parsed.path.startswith("/review/"):
            # Review's own addresses (/review, /review/<trade id>, /review/new): the app, which routes by its path (D45, D59)
            self.serve_static("/index.html")
        elif (
            parsed.path == "/review.html"
            or any(
                parsed.path == old or parsed.path.startswith(old + "/")
                for old in ("/lab", "/playbook")
            )
        ):  # bare /playbook is the Playbook page since D93 (caught above); /playbook/<trade> still forwards
            # the addresses it had before forward here, each with its trade: the first review page, the Lab, the Playbook
            old = next(
                (
                    o
                    for o in ("/lab", "/playbook")
                    if parsed.path == o or parsed.path.startswith(o + "/")
                ),
                None,
            )
            rest = parsed.path[len(old) :] if old else ""
            self._send(
                302,
                {
                    "Location": "/review"
                    + rest
                    + (("?" + parsed.query) if parsed.query else ""),
                    "Content-Length": "0",
                },
            )
        else:
            self.serve_static(parsed.path)

    def _post(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/journal":
            try:
                self.handle_journal_write()
            except HttpError:
                raise
            except Exception:  # noqa: BLE001 - logged in full, the page gets plain words (D180)
                log.exception("journal save failed")
                self._json(
                    500,
                    {
                        "error": "The trade could not be saved. The server log says why.",
                        "code": "save_failed",
                    },
                )
        elif parsed.path == "/api/alerts":
            self._json(200, {"alert": set_alert(self.read_json_body())})
        elif parsed.path == "/api/settings":
            self._json(200, {"settings": set_settings(self.read_json_body())})
        elif parsed.path == "/api/notes":  # D148: the notes of the day
            self._json(200, set_note(self.read_json_body()))
        elif parsed.path == "/api/research/question":
            self._json(200, research_question(self.read_json_body()))
        elif parsed.path == "/api/alerts/fired":
            self._json(200, {"alert": alert_fired(self.read_json_body())})
        elif parsed.path == "/api/alerts/delete":
            self._json(200, delete_alert(self.read_json_body()))
        elif parsed.path == "/api/drawings":
            d = self.read_json_body() or {}
            self._json(
                200,
                {"ok": True, "saved": save_drawings(d.get("coin"), d.get("drawings"))},
            )
        elif parsed.path == "/api/lab/trades":
            self._json(
                200, {"trade": lab_call(lab_store.create, self.read_json_body())}
            )
        elif parsed.path == "/api/lab/ground":
            self._json(200, ground_api("POST", self.read_json_body(), {}))
        elif parsed.path == "/api/lab/ground/update":
            self._json(200, ground_api("UPDATE", self.read_json_body(), {}))
        elif parsed.path == "/api/data/delete":
            self._json(200, delete_data(self.read_json_body()))
        elif parsed.path == "/api/data/fresh":  # D179: Start fresh
            self._json(200, start_fresh(self.read_json_body()))
        elif parsed.path == "/api/lab/trades/story":
            self._json(200, tell_story(self.read_json_body()))
        elif parsed.path == "/api/lab/trades/verdict":
            self._json(200, propose_verdict(self.read_json_body()))
        elif (
            parsed.path == "/api/lab/findings/import"
        ):  # D134: the finder's run (cockpit/tools/find-setups.js --post)
            # D174: the system's four years of trades (about 16 MB), sent from this computer by the research's import
            body = self.read_json_body(64 * 1024 * 1024) or {}
            items = body.get("findings")
            if (body.get("source") or "finder") == "live" and isinstance(items, list):
                items = live_keep(items)
            self._json(
                200,
                lab_call(
                    lab_store.import_findings,
                    items,
                    body.get("source") or "finder",
                ),
            )
        elif parsed.path == "/api/lab/findings/take":
            body = self.read_json_body() or {}
            finding, trade = lab_call(lab_store.take_finding, body.get("id"))
            self._json(200, {"finding": finding, "trade": trade})
        elif parsed.path in (
            "/api/setups/test",
            "/api/setups/apply",
        ):  # D165: a change tested, a version applied
            self._json(
                200, setup_version(self.read_json_body(), parsed.path.rsplit("/", 1)[1])
            )
        elif (
            parsed.path == "/api/lab/reviewer/reset"
        ):  # D162: the reviews deleted and done again
            self._json(200, reset_claude_reviews())
        elif (
            parsed.path == "/api/backtest/refresh"
        ):  # D164: a refresh now, at the trader's word
            body = self.read_json_body() or {}
            if REFRESHER is None:
                raise HttpError(
                    409,
                    "no_refresh",
                    "This server does not keep the data: the refresh runs on the one that does.",
                )
            refresher_ready("backtest")
            self._json(200, {"started": REFRESHER.start_now(dry=bool(body.get("dry")))})
        elif (
            parsed.path == "/api/improve/proposal"
        ):  # D169: Use it on a proposal of Improve from the losses
            self._json(200, use_proposal(self.read_json_body()))
        elif (
            parsed.path == "/api/improve/run"
        ):  # D168: one of the trader's three buttons
            job = str((self.read_json_body() or {}).get("job") or "")
            if REFRESHER is None:
                raise HttpError(
                    409,
                    "no_refresh",
                    "This server does not keep the data: the jobs run on the one that does.",
                )
            if job not in backtest_refresh.JOBS:
                raise HttpError(
                    400, "bad_request", "Say which job: backtest, use or check."
                )
            if job == "use" and not (
                (backtest_refresh.candidate_last() or {}).get("usable")
            ):
                raise HttpError(
                    409,
                    "not_usable",
                    "There is no candidate to use: run the backtest first, or read why it is not usable.",
                )
            refresher_ready(job)
            if not REFRESHER.start_job(job):
                raise HttpError(
                    409,
                    "busy",
                    f"{backtest_refresh.JOBS[REFRESHER.job]['name'] if REFRESHER.job else 'A job'} is running. Wait until it ends.",
                )
            self._json(200, {"started": job})
        elif (
            parsed.path == "/api/lab/findings/untake"
        ):  # D158: out of review, the system's trade stays
            body = self.read_json_body() or {}
            self._json(
                200, {"finding": lab_call(lab_store.untake_finding, body.get("id"))}
            )
        elif parsed.path == "/api/lab/findings/dismiss":
            body = self.read_json_body() or {}
            self._json(
                200,
                {
                    "finding": lab_call(
                        lab_store.dismiss_finding, body.get("id"), body.get("why")
                    )
                },
            )
        elif parsed.path == "/api/lab/findings/reopen":
            body = self.read_json_body() or {}
            self._json(
                200, {"finding": lab_call(lab_store.reopen_finding, body.get("id"))}
            )
        elif parsed.path == "/api/lab/flags/check":
            self._json(200, check_flag(self.read_json_body()))
        elif parsed.path == "/api/lab/flags/fixed":
            self._json(200, set_flags_api(self.read_json_body(), "fixed"))
        elif parsed.path == "/api/lab/flags/not-a-bug":
            self._json(200, set_flags_api(self.read_json_body(), "not a bug"))
        elif parsed.path == "/api/lab/flags/open":
            self._json(200, set_flags_api(self.read_json_body(), "open"))
        elif parsed.path == "/api/lab/setups/redo":
            self._json(200, redo_setup(self.read_json_body()))
        elif parsed.path == "/api/lab/trades/redo":
            self._json(200, redo_review(self.read_json_body()))
        elif parsed.path == "/api/lab/trades/redo/use":
            b = self.read_json_body() or {}
            self._json(
                200,
                {"trade": lab_call(lab_store.use_redo, b.get("id"), b.get("parts"))},
            )
        elif parsed.path == "/api/lab/trades/version/delete":
            b = self.read_json_body() or {}
            self._json(
                200,
                {"trade": lab_call(lab_store.drop_version, b.get("id"), b.get("n"))},
            )
        elif parsed.path == "/api/lab/trades/redo/dismiss":
            self._json(
                200,
                {
                    "trade": lab_call(
                        lab_store.drop_redo, (self.read_json_body() or {}).get("id")
                    )
                },
            )
        elif parsed.path == "/api/lab/trades/restart":
            self._json(
                200,
                {
                    "trade": (
                        lambda b: lab_call(
                            lab_store.restart, b.get("id"), b.get("kind") or "review"
                        )
                    )(self.read_json_body() or {})
                },
            )
        elif parsed.path == "/api/lab/trades/script":
            self._json(200, draft_script(self.read_json_body()))
        elif parsed.path == "/api/lab/trades/read":
            self._json(200, read_trade(self.read_json_body()))
        elif parsed.path == "/api/lab/trades/lock":
            self._json(200, {"trade": lock_trade(self.read_json_body())})
        elif parsed.path == "/api/lab/trades/purge":
            self._json(
                200, lab_call(lab_store.purge, (self.read_json_body() or {}).get("id"))
            )
        elif parsed.path in ("/api/lab/trades/names", "/api/lab/trades/why"):
            what = "names" if parsed.path.endswith("names") else "why"
            self._json(200, suggest(self.read_json_body(), what))
        elif parsed.path in ("/api/lab/trades/update", "/api/lab/trades/restore"):
            b = self.read_json_body() or {}
            if parsed.path.endswith("update"):
                check_order(b.get("id"), b.get("changes"))
                self._json(
                    200,
                    {
                        "trade": lab_call(
                            lab_store.update, b.get("id"), b.get("changes")
                        )
                    },
                )
            else:
                self._json(200, {"trade": lab_call(lab_store.restore, b.get("id"))})
        elif parsed.path == "/api/lab/phrase":
            self._json(200, phrase(self.read_json_body()))
        elif parsed.path == "/api/lab/stop":
            self._json(200, stop_claude(self.read_json_body()))
        elif parsed.path == "/api/lab/trades/ask":
            self._json(200, {"trade": ask_about_trade(self.read_json_body())})
        elif parsed.path == "/api/tradingview/position":
            self.handle_tv_position()
        elif parsed.path == "/api/tradingview/remove":
            self.handle_tv_remove()
        elif parsed.path == "/api/tradingview/open":
            self.handle_tv_open()
        else:
            self._json(404, {"error": "not found", "code": "not_found"})

    def _delete(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/journal":
            self.handle_journal_delete()
        elif parsed.path == "/api/lab/trades":
            q = urllib.parse.parse_qs(parsed.query)
            self._json(
                200, {"trade": lab_call(lab_store.delete, (q.get("id") or [""])[0])}
            )
        elif parsed.path == "/api/lab/ground":
            self._json(
                200, ground_api("DELETE", None, urllib.parse.parse_qs(parsed.query))
            )
        else:
            self._json(404, {"error": "not found", "code": "not_found"})

    # ---- files

    def _send_file(self, full, cache=None):
        status, headers, body = http_utils.file_response(
            full, self.headers, self.command, cache
        )
        self._send(status, headers, body)

    def serve_static(self, url_path):
        root = static_root()
        if root == WEB_DIR and url_path.startswith("/engine/"):
            root, url_path = ENGINE_DIR, url_path[len("/engine") :]
        full = http_utils.resolve_static(root, url_path)
        if full is None:
            self._json(404, {"error": "not found", "code": "not_found"})
            return
        self._send_file(full)

    def serve_map(self, parsed):
        """The market map of one coin and timeframe: the concept events drawn in [from, to] and known by `at` (default now)."""
        q = urllib.parse.parse_qs(parsed.query)
        one = lambda k: (q.get(k) or [""])[0]  # noqa: E731
        try:
            frm, to = int(one("from")), int(one("to"))
            at = int(one("at")) if one("at") else None
        except ValueError:
            raise HttpError(
                400, "bad_request", "from, to and at must be milliseconds."
            ) from None
        concepts = [c for c in one("concepts").split(",") if c] or None
        self._json(200, MAP.query(one("coin"), one("tf"), frm, to, at, concepts))

    def serve_candles(self, parsed):
        """Candles of one coin and timeframe with open time in [from, to] (ms), plus the forming one when the range reaches now.
        Answer: {candles: [[t, o, h, l, c, v]], forming, complete, gone, missing}."""
        q = urllib.parse.parse_qs(parsed.query)
        one = lambda k: (q.get(k) or [""])[0]  # noqa: E731
        try:
            frm, to = int(one("from")), int(one("to"))
        except ValueError:
            raise HttpError(
                400, "bad_request", "from and to must be milliseconds."
            ) from None
        with_forming = one("forming") != "0"
        allow_fetch = one("fetch") != "0"  # fetch=0: what is stored only, at once
        if one("tf") in ("1w", "1M"):
            self._json(200, long_candles(one("coin"), one("tf"), frm, to))
            return
        self._json(
            200,
            candles().get(
                one("coin"),
                one("tf"),
                frm,
                to,
                with_forming=with_forming,
                allow_fetch=allow_fetch,
            ),
        )

    def serve_screenshot(self, url_path):
        """Screenshots live in the journal folder, which can sit outside the app folder (tests use a temp one)."""
        name = os.path.basename(urllib.parse.unquote(url_path))
        full = os.path.abspath(os.path.join(SCREENSHOT_DIR, name))
        if (
            not name
            or not full.startswith(os.path.abspath(SCREENSHOT_DIR) + os.sep)
            or not os.path.isfile(full)
            or os.path.splitext(name)[1].lower() not in (".png", ".jpg", ".jpeg")
        ):
            self._json(404, {"error": "no such screenshot", "code": "not_found"})
            return
        self._send_file(full, "no-cache")

    def serve_dev_reload(self):
        """Server-sent events: one 'reload' or 'css' event whenever an app file changes. Ends when the browser leaves."""
        if not dev_reload_enabled():
            self._json(404, {"error": "hot reload is off", "code": "not_found"})
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        seen, quiet = watch_snapshot(), 0
        try:
            self.wfile.write(b": connected\n\n")
            self.wfile.flush()
            while True:
                time.sleep(0.5)
                now = shared_snapshot()
                kind = changed_kind(seen, now)
                if kind:
                    seen, quiet = now, 0
                    self.wfile.write(
                        f"event: {kind}\ndata: {int(time.time() * 1000)}\n\n".encode()
                    )
                    self.wfile.flush()
                else:
                    quiet += 1
                    if (
                        quiet % 30 == 0
                    ):  # a comment every 15 seconds keeps the connection alive
                        self.wfile.write(b": ping\n\n")
                        self.wfile.flush()
        except OSError:
            pass  # the browser closed the page

    def handle_tv_position(self):
        """Draw a long or short position (entry, stop, target) on the TradingView chart and remember the drawing id."""
        d = self.read_json_body()
        if d is None:
            self._json(
                400,
                {
                    "ok": False,
                    "code": "bad_request",
                    "message": "The request body is not valid JSON.",
                },
            )
            return
        try:
            key, coin, tf = (
                str(d["key"]),
                str(d["coin"]).upper(),
                str(d.get("tf") or "15m"),
            )
            direction = "long" if int(d["dir"]) == 1 else "short"
            entry, stop, target, when = (
                float(d["entry"]),
                float(d["stop"]),
                float(d["target"]),
                float(d["time"]),
            )
        except (KeyError, ValueError, TypeError) as err:
            self._json(
                400,
                {
                    "ok": False,
                    "code": "bad_request",
                    "message": f"Missing or invalid field: {err}",
                },
            )
            return
        if not re.fullmatch(r"[A-Z0-9]{2,10}", coin) or tf not in (
            "5m",
            "15m",
            "1h",
            "4h",
            "1d",
        ):
            self._json(
                400,
                {
                    "ok": False,
                    "code": "bad_request",
                    "message": "Unknown coin or timeframe.",
                },
            )
            return
        ok_sides = (
            (stop < entry < target) if direction == "long" else (target < entry < stop)
        )
        if not ok_sides:
            self._json(
                400,
                {
                    "ok": False,
                    "code": "bad_request",
                    "message": f"For a {direction} the stop and take profit must sit on the correct sides of the entry.",
                },
            )
            return
        drawings = load_tv_drawings()
        old = drawings.get(key)
        payload = {
            "key": key,
            "coin": coin,
            "tf": tf,
            "direction": direction,
            "entry": entry,
            "stop": stop,
            "target": target,
            "time": when,
        }
        result = run_tv_bridge("draw", payload)
        if old and result.get("ok"):
            # Drawing the same trade again replaces our own earlier drawing, never anyone else's.
            run_tv_bridge(
                "remove", {"entity_id": old.get("id"), "symbol": old.get("symbol")}
            )
        if result.get("ok"):
            with (
                JOURNAL_LOCK
            ):  # the bridge took a while, read the record again before changing it
                drawings = load_tv_drawings()
                drawings[key] = {
                    "id": result.get("entity_id"),
                    "symbol": result.get("symbol"),
                    "tf": tf,
                    "drawnAt": time.time(),
                }
                save_tv_drawings(drawings)
        self._json(200 if result.get("ok") else 502, result)

    def handle_tv_open(self):
        """Show the drawn trade in TradingView: right symbol and timeframe, scrolled to the trade, window in front."""
        d = self.read_json_body() or {}
        rec = load_tv_drawings().get(str(d.get("key") or ""))
        if not rec:
            self._json(
                404,
                {
                    "ok": False,
                    "code": "not_ours",
                    "message": "This trade has not been drawn on TradingView yet.",
                },
            )
            return
        symbol = str(rec.get("symbol") or "")
        coin = re.sub(r"^.*:|USD$", "", symbol)
        result = run_tv_bridge(
            "open", {"coin": coin, "tf": rec.get("tf") or "15m", "time": d.get("time")}
        )
        self._json(200 if result.get("ok") else 502, result)

    def handle_tv_remove(self):
        """Remove a drawing this app made. Drawings that are not in our own record are never touched."""
        d = self.read_json_body()
        key = str((d or {}).get("key") or "")
        drawings = load_tv_drawings()
        rec = drawings.get(key)
        if not rec:
            self._json(
                404,
                {
                    "ok": False,
                    "code": "not_ours",
                    "message": "This app has no drawing recorded for that trade.",
                },
            )
            return
        result = run_tv_bridge(
            "remove", {"entity_id": rec.get("id"), "symbol": rec.get("symbol")}
        )
        if result.get("ok") or result.get("code") == "gone":
            with JOURNAL_LOCK:
                drawings = load_tv_drawings()
                drawings.pop(key, None)
                save_tv_drawings(drawings)
            self._json(200, {"ok": True, "removed": bool(result.get("removed", True))})
        else:
            self._json(502, result)

    def proxy_kraken(self, parsed):
        status, body, state = KRAKEN.request(parsed.query)
        self._send(
            status,
            {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
                "X-Cache": state,
            },
            body,
        )

    def handle_journal_write(self):
        try:
            data = http_utils.read_json(self.headers, self.rfile)
        except HttpError as err:
            if err.status == 413:
                self.close_connection = True
                raise
            self._json(
                400, {"error": f"bad request body: {err.message}", "code": err.code}
            )
            return
        check_journal_payload(data)
        with JOURNAL_LOCK:
            self._journal_write_locked(data)

    def _journal_write_locked(self, data):
        if data.get("edit"):
            self.handle_journal_edit(data)
            return

        entry_id = data.get("id") or f"trade-{int(time.time() * 1000)}"
        entries = load_journal()
        existing = next((e for e in entries if e.get("id") == entry_id), None)
        if data.get("autoSettled"):
            if existing is None:
                self._json(404, {"error": "no such trade", "code": "not_found"})
                return
            if existing.get("status") != "open" or existing.get("manualOverride"):
                self._json(200, {"ok": True, "entry": existing})
                return
        if data.get("status") == "open":
            self._check_open_prices(data, existing)
        entry = dict(existing) if existing else {"id": entry_id}

        # Fields present on open (a fresh entry always carries these; a close
        # request only carries the outcome fields and omits them).
        for field in [
            "coin",
            "tf",
            "time",
            "sess",
            "pattern",
            "dir",
            "grade",
            "entry",
            "stop",
            "target",
            "rewardR",
            "riskUsd",
            "snapshot",
            "source",
            "origin",
            "taken",
            "context",
            "setup",  # D143: the ledger's trade knows its setup, its review, how the trader felt and what went wrong
            "emotions",
            "mistakes",
            "reviewId",
        ]:
            if field in data:
                entry[field] = data[field]

        for field in EDITABLE_OBJECTS:
            if field in data:
                entry[field] = data[field]
        for field in EDITABLE_NUMERIC_FIELDS:
            if field in data and data[field] is not None:
                entry[field] = float(data[field])

        status = data.get("status")
        if status == "open":
            for k in (
                "outcome",
                "rMultiple",
                "dollarResult",
                "closedAt",
                "resolvedTime",
                "exitPrice",
                "exitKind",
                "manualOverride",
                "autoSettled",
                "afterExit",
                "exitContext",
            ):
                entry.pop(k, None)
            entry["status"] = "open"
            entry["openedAt"] = time.time()
            entry["entryNote"] = data.get("entryNote", "")
            saved_path = self._save_screenshot(
                entry_id, "entry", data.get("entryScreenshot")
            )
            if saved_path is not None:
                entry["entryScreenshot"] = saved_path
        elif status == "closed":
            entry["status"] = "closed"
            entry["closedAt"] = time.time()
            entry["outcome"] = data.get("outcome")
            entry["rMultiple"] = data.get("rMultiple")
            entry["dollarResult"] = data.get("dollarResult")
            for k in ("resolvedTime", "exitPrice", "exitKind"):
                if data.get(k) is not None:
                    entry[k] = data[k]
                else:
                    entry.pop(k, None)
            if data.get("autoSettled"):
                entry["autoSettled"] = True
                entry.pop("manualOverride", None)
            else:  # a result the trader set by hand is never overwritten by the automatic settling
                entry["manualOverride"] = True
                entry.pop("autoSettled", None)
            entry["exitNote"] = data.get("exitNote", "")
            entry["followedRules"] = data.get("followedRules", True)
            entry["detectionVerdict"] = data.get("detectionVerdict", "")
            saved_path = self._save_screenshot(
                entry_id, "exit", data.get("exitScreenshot")
            )
            if saved_path is not None:
                entry["exitScreenshot"] = saved_path

        entries = [e for e in entries if e.get("id") != entry_id]
        entries.append(entry)
        save_journal(entries)
        self._json(200, {"ok": True, "entry": entry})

    def _check_open_prices(self, data, existing):
        """A trade that opens needs real prices on the right sides, and an entry time that is not in the future."""
        merged = dict(existing or {})
        merged.update({k: v for k, v in data.items() if v is not None})
        touches_prices = any(
            k in data for k in ("entry", "stop", "target", "dir", "time")
        )
        if existing is not None and not touches_prices:
            return
        if existing is None and not touches_prices and data.get("source") != "manual":
            return  # a bare save with no trade data has nothing to check
        try:
            entry, stop, target = (
                float(merged["entry"]),
                float(merged["stop"]),
                float(merged["target"]),
            )
            direction = int(merged["dir"])
        except (KeyError, TypeError, ValueError):
            raise HttpError(
                400,
                "bad_request",
                "A trade needs an entry, a stop loss, a take profit and a side.",
            )
        if not (entry > 0 and stop > 0 and target > 0):
            raise HttpError(
                400,
                "bad_request",
                "Entry, stop loss and take profit must be above zero.",
            )
        ok = (stop < entry < target) if direction == 1 else (target < entry < stop)
        if not ok:
            raise HttpError(
                400,
                "bad_request",
                "The stop loss and the take profit must sit on the correct sides of the entry.",
            )
        t = merged.get("time")
        if _is_number(t) and t > time.time() * 1000 + 5 * 60 * 1000:
            raise HttpError(400, "bad_request", "The entry time is in the future.")

    def _save_screenshot(self, entry_id, tag, image_b64):
        """Decode and save a base64 screenshot, returning its relative path,
        or None if no image was given (leaves any existing one untouched)."""
        if not image_b64:
            return None
        os.makedirs(SCREENSHOT_DIR, exist_ok=True)
        header, _, b64data = image_b64.partition(",")
        if not b64data:
            b64data = header
            header = ""
        try:
            raw = base64.b64decode(b64data, validate=False)
        except ValueError:
            raise HttpError(
                400, "bad_request", "The screenshot is not a valid image."
            ) from None
        # D180: the bytes say what the image is (a PNG or a JPEG, nothing else is kept), and the file is replaced whole
        if raw.startswith(b"\x89PNG\r\n\x1a\n"):
            ext = "png"
        elif raw.startswith(b"\xff\xd8\xff"):
            ext = "jpg"
        else:
            raise HttpError(
                400, "bad_request", "The screenshot is not a PNG or a JPEG image."
            )
        safe_id = re.sub(r"[^A-Za-z0-9._-]", "_", str(entry_id))
        filename = f"{safe_id}-{tag}.{ext}"
        filepath = os.path.join(SCREENSHOT_DIR, filename)
        tmp = filepath + ".tmp"
        with open(tmp, "wb") as f:
            f.write(raw)
        lab_store.replace_file(tmp, filepath)
        return f"screenshots/{filename}"

    def handle_journal_edit(self, data):
        """Change any field of a saved trade. The reward to risk is recomputed here so it can never disagree with the prices."""
        entry_id = data.get("id")
        entries = load_journal()
        entry = next((e for e in entries if e.get("id") == entry_id), None)
        if entry is None:
            self._json(404, {"error": "no such trade", "code": "not_found"})
            return
        fields = data.get("fields") or {}
        # The edit form sends every field. Only a value that really changed counts: saving a note or a screenshot must not
        # turn an automatic exit into a result set by hand and wipe its exit candle and after-exit follow-up (a bug until 2026-09-24).
        fields = {k: v for k, v in fields.items() if not _unchanged(entry.get(k), v)}
        try:
            for k in EDITABLE_TEXT:
                if k in fields:
                    entry[k] = str(fields[k] if fields[k] is not None else "")
            for k in EDITABLE_NUMBER:
                if k in fields:
                    v = fields[k]
                    entry[k] = None if v in (None, "") else float(v)
            for k in EDITABLE_OBJECTS:
                if k in fields:
                    entry[k] = fields[k]
            for k in EDITABLE_NUMERIC_FIELDS:
                if k in fields:
                    v = fields[k]
                    entry[k] = None if v in (None, "") else float(v)
            if "dir" in fields:
                if int(fields["dir"]) not in (1, -1):
                    raise ValueError("direction must be 1 (long) or -1 (short)")
                entry["dir"] = int(fields["dir"])
            if "followedRules" in fields:
                entry["followedRules"] = bool(fields["followedRules"])
            if "outcome" in fields:
                if fields["outcome"] not in ("win", "loss", "breakeven", "", None):
                    raise ValueError("outcome must be win, loss or breakeven")
                entry["outcome"] = fields["outcome"] or None
            if "status" in fields:
                if fields["status"] not in ("open", "closed"):
                    raise ValueError("status must be open or closed")
                if fields["status"] == "open" and entry.get("status") == "closed":
                    for k in [
                        "outcome",
                        "rMultiple",
                        "dollarResult",
                        "closedAt",
                        "resolvedTime",
                        "exitPrice",
                        "exitKind",
                        "autoSettled",
                        "afterExit",
                        "exitContext",
                    ]:
                        entry.pop(k, None)
                if fields["status"] == "closed" and entry.get("status") != "closed":
                    entry["closedAt"] = time.time()
                entry["status"] = fields["status"]
            if "outcome" in fields:
                # a result set by hand: the level the settling found no longer describes it
                entry.pop("exitKind", None)
                entry.pop("afterExit", None)
                entry.pop("exitContext", None)
            if "status" in fields or "outcome" in fields:
                if entry.get("status") == "closed":
                    entry["manualOverride"] = (
                        True  # a result set by hand is never overwritten by the automatic settling
                    )
                    entry.pop("autoSettled", None)
                else:
                    entry.pop("manualOverride", None)
            if entry.get("status") == "closed" and any(
                k in fields for k in ("entry", "stop", "target", "time", "dir")
            ):
                for k in (
                    "resolvedTime",
                    "exitPrice",
                    "exitKind",
                    "afterExit",
                    "exitContext",
                ):
                    entry.pop(
                        k, None
                    )  # the candle that decided the old prices no longer applies
            for k in ["entry", "stop", "target"]:
                if entry.get(k) is not None and float(entry[k]) <= 0:
                    raise ValueError(f"{k} must be above zero")
            e, st, tg = entry.get("entry"), entry.get("stop"), entry.get("target")
            if e is not None and st is not None and tg is not None and e != st:
                entry["rewardR"] = round(abs(tg - e) / abs(e - st), 2)
        except (ValueError, TypeError) as err:
            self._json(400, {"error": str(err), "code": "bad_request"})
            return
        for tag, key in (("entry", "entryScreenshot"), ("exit", "exitScreenshot")):
            if data.get("remove" + tag.capitalize() + "Screenshot"):
                remove_screenshot(entry.pop(key, None))
            if data.get(key):
                saved = self._save_screenshot(entry_id, tag, data[key])
                if saved is not None:
                    entry[key] = saved
        entry["editedAt"] = time.time()
        save_journal([entry if x.get("id") == entry_id else x for x in entries])
        self._json(200, {"ok": True, "entry": entry})

    def handle_journal_delete(self):
        with JOURNAL_LOCK:
            self._journal_delete_locked()

    def _journal_delete_locked(self):
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)
        entry_id = qs.get("id", [None])[0]
        if not entry_id:
            self._json(400, {"error": "missing id", "code": "bad_request"})
            return
        entries = load_journal()
        gone = next((e for e in entries if e.get("id") == entry_id), None)
        if gone is None:
            self._json(404, {"error": "no such trade", "code": "not_found"})
            return
        kept = [e for e in entries if e.get("id") != entry_id]
        save_journal(kept)
        for key in ("entryScreenshot", "exitScreenshot"):
            remove_screenshot(gone.get(key))
        self._json(200, {"ok": True, "deleted": entry_id})


class NexusServer(ThreadingHTTPServer):
    """One server per port. On Windows the default lets a second copy share a port silently and answer some requests
    with old code, so the port is taken exclusively and a second start fails with a clear message."""

    daemon_threads = True
    allow_reuse_address = os.name != "nt"

    def server_bind(self):
        if os.name == "nt" and hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class NexusServer6(NexusServer):
    """D157: the same server on the IPv6 loopback. Windows resolves "localhost" to ::1 first; with the server on 127.0.0.1 only,
    every request from http://localhost:8000 waited about 200 ms for that try to fail before it fell back (measured: 3 ms on
    127.0.0.1 against 205 ms on localhost for the same answer). Loopback only, never every address: the Cockpit stays private."""

    address_family = socket.AF_INET6


def serve_ipv6_loopback(port, handler):
    """Answers on ::1 too, in a thread beside the main server; a machine without IPv6 simply goes on without it."""
    try:
        httpd6 = NexusServer6(("::1", port), handler)
    except OSError:
        return None
    threading.Thread(target=httpd6.serve_forever, daemon=True).start()
    return httpd6


# ---- the server restarts itself when its own code changes (D85): a supervisor runs it as a child and watches cockpit/server
SERVER_DIR = os.path.dirname(os.path.abspath(__file__))


def supervise_enabled():
    """The supervisor runs around a server started by hand in development: not in production, not when hot reload is off (the
    tests), not when asked not to (NEXUS_SUPERVISE=0), and never inside the child it started (NEXUS_CHILD)."""
    return (
        dev_reload_enabled()
        and os.environ.get("NEXUS_SUPERVISE", "1") != "0"
        and not os.environ.get("NEXUS_CHILD")
    )


class Supervisor:
    """Runs a command as a child and starts it again when a watched file changes. A change ends the child with its whole process
    tree (the map builder it spawned too, so no second builder writes the map, D58) and starts the command again."""

    def __init__(self, cmd, watch_dirs, exts=(".py",), settle=0.3):
        self.cmd, self.dirs, self.exts, self.settle = (
            list(cmd),
            list(watch_dirs),
            tuple(exts),
            settle,
        )
        self.proc = None
        self.snap = self._snapshot()

    def _snapshot(self):
        snap = {}
        for base in self.dirs:
            for root, dirs, files in os.walk(base):
                dirs[:] = [d for d in dirs if not d.startswith((".", "__"))]
                for name in files:
                    if name.endswith(self.exts):
                        full = os.path.join(root, name)
                        try:
                            snap[full] = os.stat(full).st_mtime_ns
                        except OSError:
                            pass  # replaced while saving
        return snap

    def start(self):
        env = dict(os.environ, NEXUS_CHILD="1")
        self.proc = subprocess.Popen(self.cmd, env=env)
        return self.proc

    def stop(self):
        p = self.proc
        if p is None or p.poll() is not None:
            return
        if (
            os.name == "nt"
        ):  # the whole tree: terminate() alone would leave a map builder running
            subprocess.run(
                ["taskkill", "/pid", str(p.pid), "/T", "/F"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        else:
            p.terminate()
        try:
            p.wait(timeout=10)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait(timeout=10)

    def check(self):
        """True when a watched file changed and the child was started again."""
        snap = self._snapshot()
        if snap == self.snap:
            return False
        # a save often writes twice, and a change of several files (a commit, a merge) arrives over seconds: wait until the
        # files are quiet for `settle`, so the server starts again once, on the whole change
        old, last = self.snap, snap
        while True:
            time.sleep(self.settle)
            now = self._snapshot()
            if now == last:
                break
            last = now
        self.snap = last
        changed = sorted(
            os.path.basename(f)
            for f in set(old) | set(self.snap)
            if old.get(f) != self.snap.get(f)
        )
        log.info(
            "%s changed: starting the server again",
            ", ".join(changed[:3])
            + (f" and {len(changed) - 3} more" if len(changed) > 3 else ""),
        )
        self.stop()
        self.start()
        return True

    def run(self, poll=1.0):
        """Watch until the child ends on its own (its exit code is returned) or Ctrl+C."""
        self.start()
        try:
            while True:
                code = self.proc.poll()
                if code is not None and not self.check():
                    if code not in (0, 1):
                        log.error("the server ended with exit code %s", code)
                    return code
                time.sleep(poll)
                self.check()
        except KeyboardInterrupt:
            self.stop()
            return 0


def short_path(p):
    """A path as the trader reads it: under the repo from the repo, under the local app data from %LOCALAPPDATA%."""
    p = os.path.normpath(p)
    repo = os.path.normpath(os.path.join(COCKPIT_DIR, ".."))
    local = os.environ.get("LOCALAPPDATA")
    if p.lower().startswith(repo.lower() + os.sep):
        return os.path.relpath(p, repo)
    if local and p.lower().startswith(os.path.normpath(local).lower() + os.sep):
        return "%LOCALAPPDATA%" + p[len(os.path.normpath(local)) :]
    return p


def port_holder(port):
    """Who holds the port, in words: a Cockpit server answers /api/version (its pid and when it started)."""
    import urllib.request

    try:
        with urllib.request.urlopen(
            f"http://127.0.0.1:{port}/api/version", timeout=3
        ) as r:
            v = json.loads(r.read().decode("utf-8"))
    except Exception:  # noqa: BLE001 - another program, or nothing that answers
        return None
    when = (
        dt.datetime.fromtimestamp(v["started"] / 1000, console_log.BERLIN).strftime(
            "%H:%M"
        )
        if isinstance(v.get("started"), (int, float))
        else "earlier"
    )
    return (
        f"a Cockpit server already runs there (started {when} Berlin, in the background or in another terminal). "
        f"Open http://localhost:{port}, or stop it first: npm run background:off"
    )


def keep_awake(on=True):
    """2026-11-06: the detector and the alerts need a computer that is awake. While the server runs, Windows does not go to
    sleep by itself (the screen still turns off, closing the lid or the power button still sleep it). NEXUS_KEEP_AWAKE=0
    turns it off. Returns whether it is on."""
    if (
        os.name != "nt"
        or os.environ.get("NEXUS_KEEP_AWAKE") == "0"
        or os.environ.get("NEXUS_WARM") == "0"
    ):
        return False
    try:
        import ctypes

        flags = 0x80000000 | (
            0x00000001 if on else 0
        )  # ES_CONTINUOUS, ES_SYSTEM_REQUIRED
        return bool(ctypes.windll.kernel32.SetThreadExecutionState(flags)) and on
    except Exception:  # noqa: BLE001 - not on this Windows: the server runs as before
        return False


def start_rows(port, mode, warm, color, awake=False):
    """The banner's rows: where to open it, what runs, where the data and the log are."""
    restarts = (
        "restarts itself when cockpit/server changes"
        if os.environ.get("NEXUS_CHILD")
        else "no restart on change"
    )
    n = setups_count()
    paused = bool(load_settings().get("paused"))
    if not warm:
        detector = "off (NEXUS_WARM=0: no history keeper, no detector)"
    elif os.environ.get("NEXUS_LIVE_DETECT", "1") == "0":
        detector = "off (NEXUS_LIVE_DETECT=0)"
    else:
        detector = (
            "paused, resume it on Live" if paused else "running every 5 minutes"
        ) + (f", {n} setup{'s' if n != 1 else ''}" if n else ", no setup yet")
    history = kraken_history.default_db()
    try:
        size = f", {os.path.getsize(history) / 1e9:.1f} GB"
    except OSError:
        size = ", not found"
    alerts = (
        "off (NEXUS_NOTIFY=0)"
        if os.environ.get("NEXUS_NOTIFY") == "0"
        else "Windows notifications when no page is open"
    )
    if os.environ.get("NEXUS_NTFY_TOPIC"):
        alerts += ", and ntfy to the phone"
    return [
        ("Local", f"http://localhost:{port}"),
        ("Mode", f"{mode}, {restarts}"),
        ("Detector", detector),
        ("Alerts", alerts),
        ("Journal", short_path(JOURNAL_FILE)),
        ("History", short_path(history) + size),
        ("Log file", short_path(console_log.log_file()) + ", one a day, 14 days kept"),
        (
            "Sleep",
            "Windows stays awake while the server runs, NEXUS_KEEP_AWAKE=0 lets it sleep"
            if awake
            else "Windows may sleep as usual (the detector catches up on waking)",
        ),
        (
            "Tray",
            "the N icon beside the Windows clock: its colour is the detector's state, right click for its menu"
            if warm and os.name == "nt" and os.environ.get("NEXUS_TRAY") != "0"
            else "no icon",
        ),
        (
            "Colors",
            ("on" if color else "off")
            + ", NO_COLOR=1 turns them off, FORCE_COLOR=1 on",
        ),
        ("Stop", "Ctrl+C"),
    ]


def main(argv=None):
    parser = argparse.ArgumentParser(description="Local server for the Nexus Cockpit.")
    parser.add_argument(
        "port",
        nargs="?",
        type=int,
        default=1111,
        help="port to listen on (default 1111)",
    )
    parser.add_argument(
        "--prod",
        action="store_true",
        help="serve the minified bundle in dist/ (npm run build)",
    )
    parser.add_argument(
        "--background",
        action="store_true",
        help="run with no console (pythonw, npm run background:on): the log in its file only. It starts itself again when "
        "cockpit/server changes, once the files are quiet for 5 seconds",
    )
    args = parser.parse_args(argv)
    globals()["PORT"] = args.port
    os.environ["NEXUS_PORT"] = str(args.port)  # the alerts open this port's page
    if not 1 <= args.port <= 65535:
        parser.error("port must be between 1 and 65535")
    if args.prod:
        os.environ["NEXUS_PROD"] = "1"
    if supervise_enabled():
        # the watcher only says when it starts the server again: the server's own lines and its file come from the child
        # (in the background there is no console: the watcher's lines go to the file too)
        console_log.setup(to_file=bool(args.background))
        # the trader, 2026-11-12: the page must never sit on "the server is running older code": the background server
        # starts itself again too, once the changed files are quiet for 5 seconds (one restart for a whole commit)
        return Supervisor(
            [sys.executable, os.path.abspath(__file__)]
            + list(sys.argv[1:] if argv is None else argv),
            [SERVER_DIR],
            settle=5.0 if args.background else 0.3,
        ).run()
    color = console_log.setup()
    os.makedirs(JOURNAL_DIR, exist_ok=True)
    try:
        httpd = NexusServer(("127.0.0.1", args.port), AppHandler)
    except OSError as err:
        log.error(
            "cannot start on port %s: %s", args.port, port_holder(args.port) or err
        )
        console_log.flush()
        return 1
    awake = keep_awake()
    serve_ipv6_loopback(args.port, AppHandler)
    mode = "production bundle" if static_root() == DIST_DIR else "source files"
    if prod_enabled() and static_root() != DIST_DIR:
        log.warning(
            "dist/ is missing, so the source files are served. Run npm run build first"
        )
    warm = os.environ.get("NEXUS_WARM", "1") != "0"
    if warm:
        threading.Thread(
            target=background_work, daemon=True, name="background-work"
        ).start()
    # the rules setups' results under the trader's rule, worked out once (about 9 s for 41): now, not at the first page load
    threading.Thread(
        target=lambda: lab_trades(), daemon=True, name="lab-results"
    ).start()
    rows = start_rows(args.port, mode, warm, color, awake)
    log.debug(
        "started: " + ", ".join(f"{k} {v}" for k, v in rows)
    )  # the file's own record of the start
    console_log.banner(
        rows,
        took=time.time() - STARTED,
        color=color,
    )

    def stop(*_):
        threading.Thread(
            target=httpd.shutdown, daemon=True
        ).start()  # shutdown must not run on the serving thread

    signal.signal(signal.SIGINT, stop)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, stop)
    try:
        httpd.serve_forever()
    finally:
        httpd.server_close()
    log.info("stopped")
    if awake:
        keep_awake(False)
    console_log.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main())
