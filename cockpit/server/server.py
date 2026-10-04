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
Then open: http://localhost:8000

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
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import candle_store
import kraken_history
import lab_store
import market_map
import http_utils
from http_utils import HttpError

log = logging.getLogger("nexus")
STARTED = time.time()
KRAKEN = http_utils.KrakenProxy()
JOURNAL_LOCK = threading.RLock()  # one journal write at a time
SERVER_DIR = os.path.dirname(os.path.abspath(__file__))
COCKPIT_DIR = os.path.dirname(SERVER_DIR)
WEB_DIR = os.path.join(COCKPIT_DIR, "web")
ENGINE_DIR = os.path.join(COCKPIT_DIR, "engine")
DIST_DIR = os.path.join(COCKPIT_DIR, "dist")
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
DRAWING_TOOLS = {"horzray", "path", "rect", "fib", "long", "short"}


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
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(drawings, f)
    os.replace(tmp, path)
    return len(drawings)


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
            got = candles().get(
                coin,
                "1d",
                max(frm, cut),
                min(to + 31 * 86400000, now),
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
    os.replace(tmp, JOURNAL_FILE)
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


def save_journal(entries):
    os.makedirs(JOURNAL_DIR, exist_ok=True)
    tmp = JOURNAL_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(entries, f, indent=2)
    if os.path.exists(JOURNAL_FILE):
        shutil.copyfile(
            JOURNAL_FILE, JOURNAL_FILE + ".bak"
        )  # one step back if an edit or delete was a mistake
    os.replace(tmp, JOURNAL_FILE)


# ---- the temporary review page (web/review.html, docs/cockpit.md 0.10): the trader checks the backtested setups on the chart
# and teaches the rules: is this my setup, and would I take it. The sample comes from tools/review-sample.js; the labels are the
# trader's own and are kept beside it.
LAB_DIR = os.path.join(JOURNAL_DIR, "lab")
LABELS_FILE = os.path.join(LAB_DIR, "labels.json")
LABEL_FIELDS = {
    "mine": (bool, type(None)),
    "decision": (str, type(None)),
    "reason": str,
    "notes": str,
    # the trader submitted the review: only then is the setup done (2026-10-04)
    "submitted": (bool, type(None)),
    # what the trader and Claude agreed on in the conversation (2026-10-04)
    "conclusion": str,
}


CLAUDE_CMD = os.environ.get("NEXUS_CLAUDE_CMD", "claude")  # tests set a stand-in
CLAUDE_MODEL = "claude-opus-5-5"  # the review's Claude: Opus 5.5, named, never the CLI's default (the trader, 2026-10-04)
TEACH_RULES = """The setups come from the Nexus Cockpit's killzone lab (docs/cockpit.md 0.10). How the code finds a setup today:
- Killzones London 02:00 to 05:00, New York AM 09:30 to 11:00, New York PM 13:30 to 16:00 (New York time).
- Sweep then change of character: a candle wicks beyond a liquidity level (Asia, a previous killzone or session high or low,
  the previous day or 4H candle high or low, equal highs or lows, a 1H or 4H swing point) and closes back inside; within 12
  candles of the trigger timeframe (5m or 15m) an internal change of character (CHoCH, pivot length 1) the other way. Entry at
  its close.
- Break and continue: a candle opens on one side of such a level and closes beyond it; entry at that close, the break's way.
- Stop: beyond the sweep's extreme (or beyond the break candle) plus 0.1 ATR of the trigger timeframe.
- Target: the nearest Nexus level in the trade's direction at least 1.5R away and within one Daily ATR; none means no trade.
- Exit: the stop or the target touched (the stop first when one candle touches both), or the end of the New York day.
- Fees: 0.05% each side, in R. The trader trades a prop account: 1% risk a trade, at least 1.5R, day trades only."""


def ask_claude(prompt):
    """One answer from the local Claude (Claude Code's print mode). Returns the text, or raises HttpError."""
    try:
        r = subprocess.run(
            (
                [sys.executable, CLAUDE_CMD]
                if CLAUDE_CMD.endswith(".py")
                else [
                    shutil.which(CLAUDE_CMD) or CLAUDE_CMD
                ]  # on Windows claude is an npm .cmd shim: the full path
            )
            + ["-p", "--model", CLAUDE_MODEL, "--output-format", "text"],
            input=prompt,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=240,
            cwd=LAB_DIR,
        )
    except (OSError, subprocess.SubprocessError) as e:
        raise HttpError(
            502, "claude_unavailable", f"Claude could not be asked: {str(e)[:160]}"
        ) from None
    text = (r.stdout or "").strip()
    if r.returncode != 0 or not text:
        raise HttpError(
            502,
            "claude_unavailable",
            f"Claude did not answer: {(r.stderr or '').strip()[:160]}",
        )
    return text


def position_result(setup_id):
    """The trader's own position of one setup on the Kraken history (tools/review-positions.js --id), or None."""
    tool = os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "tools", "review-positions.js"
    )
    try:
        r = subprocess.run(
            ["node", "--no-warnings", tool, "--id", setup_id],
            env=dict(os.environ, NEXUS_LAB_DIR=LAB_DIR),
            capture_output=True,
            text=True,
            timeout=120,
        )
        return (
            json.loads(r.stdout)
            if r.returncode == 0 and r.stdout.strip() not in ("", "null")
            else None
        )
    except (OSError, subprocess.SubprocessError, ValueError):
        return None


def phrase(body):
    """The trader's own notes on a setup, phrased clearly by Claude for the trader to use or not. Nothing is saved."""
    notes = body.get("notes") if isinstance(body, dict) else None
    if not isinstance(notes, str) or not notes.strip() or len(notes) > 4000:
        raise HttpError(
            400, "bad_request", "Write your notes first (at most 4000 characters)."
        )
    setup = {s["id"]: s for s in load_review()["setups"]}.get(body.get("id"))
    if not setup:
        raise HttpError(400, "bad_request", "Unknown setup.")
    decision = (
        body.get("decision")
        if body.get("decision") in ("take", "skip")
        else "not decided yet"
    )
    kind = (
        "message to their research assistant"
        if body.get("kind") == "message"
        else "notes on what they see and how it feels"
    )
    prompt = f"""A day trader is reviewing a setup on a chart and wrote quick {kind}. Rewrite it clearly in the trader's own voice
(first person), plain English, short sentences, no em dashes, at most 120 words; a question stays a question.
Keep every point the trader made and its meaning; add no new observation, no advice, no judgement; keep their trading terms
(CHoCH, BOS, FVG, sweep, liquidity, killzone, HH, HL, LH, LL). Answer with the rewritten text only.

THE SETUP (for the terms; times in UTC milliseconds)
{json.dumps(setup)}
THE TRADER'S CALL: {decision}

THE TRADER'S TEXT
{notes.strip()}"""
    return {"text": ask_claude(prompt)}


def teach(body):
    """The trader corrects one setup and says what is wrong; Claude answers what it understood and which rule it would change."""
    message = body.get("message") if isinstance(body, dict) else None
    if not isinstance(message, str) or not message.strip() or len(message) > 4000:
        raise HttpError(
            400, "bad_request", "Write what is wrong (at most 4000 characters)."
        )
    setup = {s["id"]: s for s in load_review()["setups"]}.get(body.get("id"))
    if not setup:
        raise HttpError(400, "bad_request", "Unknown setup.")
    chart = body.get("chart")
    if chart is not None and (
        not isinstance(chart, dict) or len(json.dumps(chart)) > 40000
    ):
        raise HttpError(400, "bad_request", "chart must be the chart's snapshot.")
    label = save_label(body)
    mine = position_result(body["id"]) if label.get("position") else None
    dialog = (read_json_file(LABELS_FILE, {}).get(body["id"]) or {}).get("dialog", [])
    history = (
        "\n".join(f"{m['from'].upper()}: {m['text']}" for m in dialog[-16:])
        or "(none yet)"
    )
    first = not dialog
    how = (
        """Answer in plain English for the trader, at most 170 words, no em dashes, no tables, three short parts with these headings:
What I understood:
The rule I would change: (one concrete rule the code can test, naming the definition it replaces)
My question: (one question if something is unclear, else "None")."""
        if first
        else """This is a conversation. Answer what the trader just said or asked, in plain English, at most 150 words, no em dashes, no
tables, no fixed headings. Check every claim about the chart against THE CHART below (the drawings, the Nexus table, swings,
breaks, levels, FVGs, liquidity levels, RSI, volume, candles): when the trader is right say so; when the chart says otherwise,
correct them with the numbers. When you and the trader agree, end with one line starting "Conclusion:" that states the agreed
point as a testable rule or observation."""
    )
    prompt = f"""You are the research assistant of a day trader's Nexus Cockpit. The trader is teaching you how they really trade by
reviewing setups the backtest took. Together you look for what makes a setup good or bad, to find the edge.

{TEACH_RULES}

THE SETUP (times in UTC milliseconds, prices in USD)
{json.dumps(setup)}

THE TRADER'S ANSWERS
Would I take it: {label.get("decision") or "not decided yet"}. Reasons ticked: {label.get("reason") or "-"}.
Notes: {label.get("notes") or "-"}
The trader's own position (dragged on the chart): {json.dumps(label.get("position"))}
How the trader's position would have done on the Kraken history: {json.dumps(mine)}

THE CHART AS THE TRADER SEES IT NOW (the replay moment; nothing after it is shown; times UTC; the trader's drawings included)
{json.dumps(chart) if chart else "(not sent)"}

THE CONVERSATION ON THIS SETUP SO FAR
{history}

THE TRADER NOW SAYS
{message.strip()}

{how}"""
    reply = ask_claude(prompt)
    now = int(time.time() * 1000)
    labels = read_json_file(LABELS_FILE, {})
    entry = labels.setdefault(body["id"], label)
    entry["dialog"] = entry.get("dialog", []) + [
        {"from": "trader", "text": message.strip(), "at": now},
        {"from": "claude", "text": reply, "at": now},
    ]
    tmp = LABELS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(labels, f, indent=1)
    os.replace(tmp, LABELS_FILE)
    return {"reply": reply, "dialog": entry["dialog"], "mine": mine}


def backtest_positions():
    """Run cockpit/tools/review-positions.js: the trader's dragged positions on the Kraken history, against the rules' trades."""
    tool = os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "tools", "review-positions.js"
    )
    env = dict(os.environ, NEXUS_LAB_DIR=LAB_DIR)
    try:
        subprocess.run(
            ["node", "--no-warnings", tool],
            env=env,
            timeout=180,
            check=True,
            capture_output=True,
        )
    except (OSError, subprocess.SubprocessError) as e:
        raise HttpError(
            500,
            "backtest_failed",
            f"The backtest of your positions did not run: {str(e)[:160]}",
        ) from None
    return read_json_file(
        os.path.join(LAB_DIR, "review-positions.json"), {"summary": {}, "rows": []}
    )


def lab_call(fn, *args):
    """A Lab store call; its refusals become 400 (404 for a trade that does not exist), in the trader's words."""
    try:
        return fn(LAB_DIR, *args)
    except lab_store.StoreError as e:
        raise HttpError(
            404 if str(e) == "unknown trade" else 400, "bad_request", str(e)
        ) from None


def load_review():
    sample = read_json_file(os.path.join(LAB_DIR, "review-sample.json"), {"setups": []})
    return {
        "setups": sample.get("setups", []),
        "madeAt": sample.get("madeAt"),
        "labels": read_json_file(LABELS_FILE, {}),
    }


def save_label(body):
    if (
        not isinstance(body, dict)
        or not isinstance(body.get("id"), str)
        or not body["id"]
        or len(body["id"]) > 120
    ):
        raise HttpError(400, "bad_request", "id must be the setup's id.")
    label = {}
    for k, kinds in LABEL_FIELDS.items():
        v = body.get(k, "" if kinds is str else None)
        if not isinstance(v, kinds):
            raise HttpError(400, "bad_request", f"{k} has the wrong type.")
        if isinstance(v, str) and len(v) > 2000:
            raise HttpError(400, "bad_request", f"{k} is too long.")
        label[k] = v
    if label["decision"] not in (None, "take", "skip"):
        raise HttpError(400, "bad_request", "decision must be take or skip.")
    if label["submitted"] and not label["decision"]:
        raise HttpError(400, "bad_request", "Say take it or skip it before you submit.")
    # the trader's own position, dragged on the chart: where the trade should have been
    pos = body.get("position")
    if pos is not None:
        nums = ("entryTime", "entry", "stop", "target")
        if (
            not isinstance(pos, dict)
            or pos.get("side") not in (1, -1)
            or not all(
                isinstance(pos.get(k), (int, float))
                and not isinstance(pos.get(k), bool)
                for k in nums
            )
        ):
            raise HttpError(
                400,
                "bad_request",
                "position needs side 1 or -1, entryTime, entry, stop and target.",
            )
        s, e = pos["side"], pos["entry"]
        if not ((pos["stop"] - e) * s < 0 < (pos["target"] - e) * s):
            raise HttpError(
                400,
                "bad_request",
                "the stop must be on the loss side and the target on the profit side.",
            )
        label["position"] = {"side": s, **{k: pos[k] for k in nums}}
    label["at"] = int(time.time() * 1000)
    os.makedirs(LAB_DIR, exist_ok=True)
    labels = read_json_file(LABELS_FILE, {})
    if "dialog" in (labels.get(body["id"]) or {}):
        label["dialog"] = labels[body["id"]][
            "dialog"
        ]  # the conversation with Claude stays
    labels[body["id"]] = label
    tmp = LABELS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(labels, f, indent=1)
    os.replace(tmp, LABELS_FILE)
    return label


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
    os.replace(tmp, TV_DRAWINGS_FILE)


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
        for line in proc.stdout:
            self.lines.put((proc, line))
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
        if proc is not None:
            try:
                proc.kill()
            except OSError:
                pass

    def call(self, action, payload, timeout=60):
        with self.lock:
            for attempt in (0, 1):
                if self.proc is None or self.proc.poll() is not None:
                    self.proc = None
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
        if "Content-Length" not in headers and status != 304:
            self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body and self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, status, payload):
        self._send(
            status,
            {"Content-Type": "application/json", "Cache-Control": "no-store"},
            json.dumps(payload).encode(),
        )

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

    def read_json_body(self):
        """The JSON object of the request, or None when it is not valid JSON. Too large is a 413."""
        try:
            return http_utils.read_json(self.headers, self.rfile)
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
            self._error(err)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            self.close_connection = True  # the browser left, nothing to answer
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
        elif parsed.path == "/api/lab/review":
            self._json(200, load_review())
        elif parsed.path == "/api/lab/trades":
            self._json(200, {"trades": lab_call(lab_store.load)})
        elif parsed.path == "/api/tradingview/drawings":
            self._json(200, {"drawings": load_tv_drawings()})
        elif parsed.path == "/api/dev/reload":
            self.serve_dev_reload()
        elif parsed.path == "/api/tradingview/health":
            self._json(200, run_tv_bridge("health", {}))
        elif parsed.path.startswith("/screenshots/"):
            self.serve_screenshot(parsed.path)
        elif parsed.path.startswith("/api/"):
            self._json(404, {"error": "not found", "code": "not_found"})
        else:
            self.serve_static(parsed.path)

    def _post(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/journal":
            try:
                self.handle_journal_write()
            except HttpError:
                raise
            except Exception as e:  # noqa: BLE001 - keep the old message the page shows
                log.exception("journal save failed")
                self._json(500, {"error": f"could not save: {e}"})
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
        elif parsed.path in ("/api/lab/trades/update", "/api/lab/trades/restore"):
            b = self.read_json_body() or {}
            if parsed.path.endswith("update"):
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
        elif parsed.path == "/api/lab/teach":
            self._json(200, teach(self.read_json_body()))
        elif parsed.path == "/api/lab/backtest-positions":
            self._json(200, backtest_positions())
        elif parsed.path == "/api/lab/label":
            self._json(200, {"ok": True, "label": save_label(self.read_json_body())})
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
            self._json(404, {"error": "no such screenshot"})
            return
        self._send_file(full, "no-cache")

    def serve_dev_reload(self):
        """Server-sent events: one 'reload' or 'css' event whenever an app file changes. Ends when the browser leaves."""
        if not dev_reload_enabled():
            self._json(404, {"error": "hot reload is off"})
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
                self._json(404, {"error": "no such trade"})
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
        ext = "png" if "png" in header else "jpg"
        safe_id = re.sub(r"[^A-Za-z0-9._-]", "_", str(entry_id))
        filename = f"{safe_id}-{tag}.{ext}"
        filepath = os.path.join(SCREENSHOT_DIR, filename)
        try:
            raw = base64.b64decode(b64data, validate=False)
        except ValueError:
            raise HttpError(
                400, "bad_request", "The screenshot is not a valid image."
            ) from None
        with open(filepath, "wb") as f:
            f.write(raw)
        return f"screenshots/{filename}"

    def handle_journal_edit(self, data):
        """Change any field of a saved trade. The reward to risk is recomputed here so it can never disagree with the prices."""
        entry_id = data.get("id")
        entries = load_journal()
        entry = next((e for e in entries if e.get("id") == entry_id), None)
        if entry is None:
            self._json(404, {"error": "no such trade"})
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
            self._json(400, {"error": str(err)})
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
            self._json(400, {"error": "missing id"})
            return
        entries = load_journal()
        gone = next((e for e in entries if e.get("id") == entry_id), None)
        if gone is None:
            self._json(404, {"error": "no such trade"})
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


def main(argv=None):
    parser = argparse.ArgumentParser(description="Local server for the Nexus Cockpit.")
    parser.add_argument(
        "port",
        nargs="?",
        type=int,
        default=8000,
        help="port to listen on (default 8000)",
    )
    parser.add_argument(
        "--prod",
        action="store_true",
        help="serve the minified bundle in dist/ (npm run build)",
    )
    args = parser.parse_args(argv)
    if not 1 <= args.port <= 65535:
        parser.error("port must be between 1 and 65535")
    if args.prod:
        os.environ["NEXUS_PROD"] = "1"
    logging.basicConfig(
        level=logging.WARNING, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
    )
    os.makedirs(JOURNAL_DIR, exist_ok=True)
    try:
        httpd = NexusServer(("127.0.0.1", args.port), AppHandler)
    except OSError as err:
        print(
            f"Cannot start on port {args.port}: {err}. Is another copy of the server already running?",
            file=sys.stderr,
        )
        return 1
    mode = "production bundle" if static_root() == DIST_DIR else "source files"
    if prod_enabled() and static_root() != DIST_DIR:
        print(
            "dist/ is missing, so the source files are served. Run npm run build first.",
            file=sys.stderr,
        )
    print(f"Nexus Cockpit running at http://localhost:{args.port} ({mode})")
    print(f"Trade journal: {JOURNAL_FILE}")
    if os.environ.get("NEXUS_WARM", "1") != "0":
        # Keeps the 5m, 15m and 1H candles of every watchlist coin in the store, so no candle ever slips out of Kraken's window.
        candle_store.Warmer(candles()).start()
        # Keeps the Kraken history (every 1m candle since each market started) current, once its gap is filled.
        if candles().local is not None:
            kraken_history.Keeper(candles().local, log=log.warning).start()
        # Keeps the market map current (once it exists: npm run map builds it the first time).
        if MAP.available():
            market_map.Refresher(COCKPIT_DIR, log=log.warning).start()
    print("Press Ctrl+C to stop.")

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
    print("Stopped.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
