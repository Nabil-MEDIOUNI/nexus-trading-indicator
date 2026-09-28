#!/usr/bin/env python3
"""
Local server for the Nexus Cockpit.

Four jobs:
  1. Serve the page (cockpit/web) and the engine scripts it loads (cockpit/engine, under /engine/).
  2. Proxy Kraken's public REST API (Kraken sends no CORS headers, so the
     page can't call it directly, a same-origin call to this server can).
  3. Keep the trade journal: every trade is saved to cockpit/data/journal.json,
     with optional screenshots in cockpit/data/screenshots/. This is the record the
     review and the self-improving loop read.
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

import ai_review
import whatif
import candle_store
import http_utils
from http_utils import HttpError

log = logging.getLogger("nexus")
STARTED = time.time()
KRAKEN = http_utils.KrakenProxy()
JOURNAL_LOCK = (
    threading.RLock()
)  # the page and the watcher both write the journal, one write at a time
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
ALERTS_FILE = os.path.join(JOURNAL_DIR, "alerts.json")
WATCHER_FILE = os.path.join(JOURNAL_DIR, "watcher.json")
FORMING_FILE = os.path.join(
    JOURNAL_DIR, "forming.json"
)  # written by the watcher: setups whose trigger candle is still open
SHADOW_FILE = os.path.join(
    JOURNAL_DIR, "shadow.json"
)  # written by tools/shadow.js (the forward record of the provisional candidates)
WATCHER_MAX_AGE = (
    120  # seconds: the watcher counts as running while its heartbeat is this recent
)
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


def _read_json_list(name):
    """A JSON array from the data folder, or an empty list when it is missing or broken."""
    try:
        with open(os.path.join(JOURNAL_DIR, name), encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, list) else []
    except (OSError, ValueError):
        return []


def _latest_nightly():
    """The newest nightly folder with results: the agent's findings (findings.md) and the improvement study (JSON)."""
    base = os.path.join(JOURNAL_DIR, "nightly")
    if not os.path.isdir(base):
        return {}
    for day in sorted(os.listdir(base), reverse=True):
        d = os.path.join(base, day)
        out = {}
        f = os.path.join(d, "findings.md")
        s = os.path.join(d, "improvement-study.json")
        if os.path.isfile(f):
            with open(f, encoding="utf-8") as fh:
                out["findings"] = {"date": day, "text": fh.read()[:40_000]}
        if os.path.isfile(s):
            try:
                with open(s, encoding="utf-8") as fh:
                    out["study"] = dict(json.load(fh), date=day)
            except (OSError, ValueError):
                pass
        if out:
            return out
    return {}


# ---- the trader's decisions on the nightly ideas, and the settings they approved
# approved-settings.json: { "options": {detector options}, "styles": [style ids] or null, "at": time, "from": the idea }.
# The page, the watcher and the backtest read it, so an approved idea goes live without editing the detector's code.
# decisions.json: every decision, valid or not, with the trader's note. The nightly agent reads both.
SETTING_KEYS = {
    "entryMode": ("close", "level", "half"),
    "skipWhen": None,
    "styles": None,
    "fixedRR": None,
    "structStop": ("extreme", "swing15", "swing1h", "session"),
    "maxStopR": None,
    "targetMode": ("fixed", "level", "capped"),
    "capRR": None,
    "pathCheck": ("none", "htf", "all"),
    "confirmHold": None,
    "contGate": ("story", "strict"),
    "onlyWhen": None,
}
FEATURE = re.compile(
    r"^[A-Za-z0-9+-]{2,40}$"
)  # a Nexus feature name (engine/conditions.js)
CANDIDATES_FILE = os.path.join(COCKPIT_DIR, "research", "frozen-candidates.json")


def live_candidates():
    """The live provisional candidates of research/frozen-candidates.json (the Backtesting page can run them by their spec id)."""
    reg = read_json_file(CANDIDATES_FILE, {"candidates": []})
    keys = ("specId", "label", "livePattern", "session", "status", "rule", "evidence")
    return [
        {k: c.get(k) for k in keys} for c in reg.get("candidates", []) if c.get("live")
    ]


STYLE_IDS = {
    "killzone-system",
    "killzone-sweep",
    "killzone-level-retest",
    "continuation",
    "poi-reversal",
}


def parse_setting(text):
    """A candidate's --set text as settings, or raises ValueError when it is not a setting the Cockpit can apply."""
    out = {}
    for part in str(text or "").split(","):
        if "=" not in part:
            raise ValueError(
                "This idea is an estimate, not a setting yet: it has to be built as a detector setting and tested before it can be applied."
            )
        k, v = part.split("=", 1)
        k, v = k.strip(), v.strip()
        if k not in SETTING_KEYS:
            raise ValueError(f"{k} cannot be changed from the page.")
        if k == "onlyWhen":
            rules = [r for r in v.split("|") if r]
            if not rules or any(
                not all(FEATURE.match(x) for x in r.split("&")) for r in rules
            ):
                raise ValueError("onlyWhen has a rule the Cockpit does not know.")
            out[k] = rules
        elif k in ("skipWhen", "styles"):
            vals = (
                [x for x in v.split("+") if x]
                if k == "styles"
                else [x for x in re.split(r"\+(?=[a-z])", v) if x]
            )
            ok = (
                (lambda x: x in STYLE_IDS)
                if k == "styles"
                else (lambda x: bool(FEATURE.match(x)))
            )
            if not vals or not all(ok(x) for x in vals):
                raise ValueError(f"{k} has a value the Cockpit does not know.")
            out[k] = vals
        elif k == "confirmHold":
            out[k] = v == "true"
        elif SETTING_KEYS[k]:
            if v not in SETTING_KEYS[k]:
                raise ValueError(f"{k} must be one of {', '.join(SETTING_KEYS[k])}.")
            out[k] = v
        else:
            n = float(v)
            if k == "fixedRR" and n < 1.5:
                raise ValueError("The target never goes below 1.5R.")
            out[k] = n
    if not out:
        raise ValueError("Nothing to apply.")
    return out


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


def load_approved():
    try:
        with open(
            os.path.join(JOURNAL_DIR, "approved-settings.json"), encoding="utf-8"
        ) as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def save_decision(d):
    """Records a decision; a valid one with a setting also becomes the approved settings. Returns (decision, approved)."""
    verdict = d.get("verdict")
    if verdict not in ("valid", "not-valid"):
        raise HttpError(400, "bad_request", "verdict must be valid or not-valid.")
    note = str(d.get("note") or "")[:2000]
    if verdict == "not-valid" and not note.strip():
        raise HttpError(400, "bad_request", "Say in a few words why it is not valid.")
    name, setting, night = (
        str(d.get("name") or "")[:300],
        str(d.get("set") or "")[:300],
        str(d.get("date") or "")[:10],
    )
    approved = load_approved()
    applied = False
    if verdict == "valid":
        try:
            parsed = parse_setting(setting)
        except ValueError as e:
            raise HttpError(400, "not_applicable", str(e)) from e
        options = dict(approved.get("options") or {})
        styles = approved.get("styles")
        for k, v in parsed.items():
            if k == "styles":
                styles = v
            else:
                options[k] = v
        approved = {
            "options": options,
            "styles": styles,
            "at": int(time.time() * 1000),
            "from": name,
        }
        _write_json("approved-settings.json", approved)
        applied = True
    decision = {
        "at": int(time.time() * 1000),
        "date": night,
        "name": name,
        "set": setting,
        "verdict": verdict,
        "note": note,
        "applied": applied,
    }
    _write_json("decisions.json", _read_json_list("decisions.json") + [decision])
    return decision, approved


_AI = None


def ai_reviewer():
    """The AI opinion service (cockpit/server/ai_review.py), made on first use so the data folder is the one in effect."""
    global _AI
    if _AI is None or _AI.dir != JOURNAL_DIR:
        _AI = ai_review.Reviewer(JOURNAL_DIR)
        _AI.on_post_done = _test_ai_suggestion
    return _AI


_WI = None


def what_if():
    """The What if service (cockpit/server/whatif.py): a trade's alternatives and the backtest of a change. Research only."""
    global _WI
    if _WI is None or _WI.dir != JOURNAL_DIR:
        _WI = whatif.WhatIf(JOURNAL_DIR)
    return _WI


def _test_ai_suggestion(result):
    """A finished post-trade review: its correction (a Nexus condition) or its same-time variant is backtested at once, so the
    panel can say whether the change would have helped. Research only; nothing becomes live."""
    keys = []
    if result.get("condition"):
        keys.append("condition:" + result["condition"])
    if str(result.get("candidateId") or "").startswith("variant:"):
        keys.append(result["candidateId"])
    for k in keys:
        try:
            what_if().test(k)
        except Exception as err:  # noqa: BLE001 - a test that cannot start never spoils the review
            log.warning("no test for %s: %s", k, err)


def whatif_alternatives(query, self_url):
    """GET /api/whatif?id=: the alternatives Nexus had at the entry of a closed trade, each settled like a real trade."""
    tid = (urllib.parse.parse_qs(query).get("id") or [""])[0]
    if not any(e.get("id") == tid for e in load_journal()):
        raise HttpError(404, "not_found", "no such trade")
    try:
        return what_if().alternatives(tid, self_url)
    except ValueError as err:
        raise HttpError(400, "bad_request", str(err)) from err
    except Exception as err:  # noqa: BLE001 - the snapshot tool could not build it (open trade, too few candles)
        raise HttpError(409, "no_alternatives", str(err)[:200]) from err


def whatif_test(body):
    """POST /api/whatif/test {key}: backtest one change against the live rule, in the background. Research only."""
    try:
        rec, started = what_if().test((body or {}).get("key"))
    except ValueError as err:
        raise HttpError(400, "bad_request", str(err)) from err
    return {"test": rec, "started": started}


def ai_state():
    """GET /api/ai: whether the AI review is on, its alert policy, and every record: the pre-entry reviews (with their trade's
    outcome), the post-trade reviews, the corrections, the trader's decisions and the research results, each on its own."""
    if not ai_review.enabled():
        return {"enabled": False}
    try:
        entries = load_journal()
    except (ValueError, OSError):
        entries = []
    return {
        "enabled": True,
        "threshold": ai_review.threshold(),
        "evidencePolicy": ai_review.evidence_policy(),
        **ai_reviewer().sections(entries),
    }


def _ai_on():
    if not ai_review.enabled():
        raise HttpError(
            409,
            "ai_disabled",
            "The AI review is off (start the server with NEXUS_AI_REVIEW=1).",
        )


def ai_post_request(body, self_url):
    """POST /api/ai/post-review {id, retry}: review a closed loss or a trade added by hand (the Review with AI button and the
    nightly catch-up; a saved trade starts it by itself). retry: true runs an unavailable review again."""
    _ai_on()
    tid = (body or {}).get("id")
    entry = next((e for e in load_journal() if e.get("id") == tid), None)
    if entry is None:
        raise HttpError(404, "not_found", "no such trade")
    if not ai_review.should_review(entry):
        raise HttpError(
            409,
            "not_reviewed",
            "Only a closed losing trade or a closed trade added by hand gets a post-trade review.",
        )
    review, started = ai_reviewer().request_post(
        tid, self_url, retry=(body or {}).get("retry") is True
    )
    if entry.get("afterExit") and not started:
        review = ai_reviewer().enrich_post(entry, self_url)
    return {"review": review, "started": started}


def ai_correction(body):
    """POST /api/ai/correction {id, decision, note}: keep (queue for the nightly test), reject or later. Never live."""
    _ai_on()
    b = body or {}
    try:
        return {
            "decision": ai_reviewer().decide(
                b.get("id"), b.get("decision"), b.get("note")
            )
        }
    except LookupError as err:
        raise HttpError(404, "not_found", str(err)) from None
    except ValueError as err:
        raise HttpError(400, "bad_request", str(err)) from None


def ai_research(body):
    """POST /api/ai/research {items}: the nightly correction test saves what it found. Research only."""
    _ai_on()
    try:
        return {"saved": ai_reviewer().save_research((body or {}).get("items"))}
    except ValueError as err:
        raise HttpError(400, "bad_request", str(err)) from None


def ai_request(body):
    """POST /api/ai/review: review a fresh setup once. Off, stale or malformed requests change nothing."""
    if not ai_review.enabled():
        raise HttpError(
            409,
            "ai_disabled",
            "The AI opinion is off (start the server with NEXUS_AI_REVIEW=1).",
        )
    try:
        review, started = ai_reviewer().request((body or {}).get("snapshot"))
    except LookupError as err:
        raise HttpError(409, "not_fresh", str(err)) from None
    except ValueError as err:
        raise HttpError(400, "bad_request", str(err)) from None
    return {"review": review, "started": started}


def _write_json(name, data):
    path = os.path.join(JOURNAL_DIR, name)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)
    os.replace(tmp, path)


BACKTEST_COINS = {
    "BTC",
    "ETH",
    "SOL",
    "XRP",
    "DOGE",
    "LTC",
    "ADA",
    "ALGO",
    "BNB",
    "DOT",
    "JUP",
    "ATOM",
    "CRV",
    "LINK",
    "JTO",
}
BACKTEST_KEEP = (
    "key",
    "coin",
    "styleId",
    "pattern",
    "execTf",
    "dir",
    "grade",
    "sess",
    "time",
    "entryTime",
    "entry",
    "stop",
    "target",
    "targetKind",
    "rewardR",
    "riskPct",
    "outcome",
    "rGross",
    "rMultiple",
    "feeR",
    "resolvedTime",
    "exitKind",
    "zone",
    "sweptLabel",
    "scenario",
    "confluences",
    "points",
    "groupKey",
    "facts",
    "mode",
    "kzEnd",
    "openR",
    "openAt",
    "preOpen",
    "setupId",
    "setupName",
    "checks",
    "group",
    "state",
    "move",
    "stopKind",
    "labels",
    "grossR",
)


def run_backtest(d):
    """The Backtest page: the same engine as the nightly study (cockpit/tools/backtest.js, Binance candles from the cache,
    fees included, one trade per coin, the approved settings), for one coin or all 15. Returns the trades."""
    if os.environ.get("NEXUS_BACKTEST_SERVER") == "0":
        raise HttpError(503, "unavailable", "Server backtests are off here.")
    coins = d.get("coins")
    coins = (
        sorted(BACKTEST_COINS)
        if coins == "all"
        else [coins]
        if isinstance(coins, str)
        else coins
    )
    if not coins or any(c not in BACKTEST_COINS for c in coins):
        raise HttpError(400, "bad_request", "coins must be all or a watchlist coin.")
    try:
        days = int(d.get("days"))
    except (TypeError, ValueError):
        days = 0
    if not 30 <= days <= 365:
        raise HttpError(
            400, "bad_request", "days must be between 30 and 365 (one year at most)."
        )
    cand_ids = {c["specId"] for c in live_candidates()}
    styles = [s for s in (d.get("styles") or []) if s in STYLE_IDS or s in cand_ids]
    # an idea from a nightly run (its setting, checked like an approval) runs on top of the live settings
    extra = []
    if d.get("set"):
        try:
            parsed = parse_setting(d.get("set"))
        except ValueError as e:
            raise HttpError(400, "not_applicable", str(e)) from e
        for k, v in parsed.items():
            if k == "styles":
                styles = v
            elif k == "onlyWhen":
                extra.append("onlyWhen=" + "|".join(v))
            elif isinstance(v, list):
                extra.append(k + "=" + "+".join(v))
            elif isinstance(v, bool):
                extra.append(f"{k}={str(v).lower()}")
            else:
                extra.append(f"{k}={v}")
    dump = os.path.join(
        JOURNAL_DIR, f"backtest-{os.getpid()}-{int(time.time() * 1000)}.json"
    )
    args = [
        "node",
        os.path.join(COCKPIT_DIR, "tools", "backtest.js"),
        "--days",
        str(days),
        "--coins",
        ",".join(coins),
        "--dump",
        dump,
    ]
    sets = (["styles=" + "+".join(styles)] if styles else []) + extra
    if sets:
        args += ["--set", ",".join(sets)]
    try:
        r = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=600,
            cwd=os.path.dirname(COCKPIT_DIR),
        )
        if r.returncode != 0:
            raise HttpError(
                502,
                "backtest_failed",
                (r.stderr or r.stdout or "the backtest failed")[-400:],
            )
        with open(dump, encoding="utf-8") as fh:
            trades = json.load(fh)
    finally:
        if os.path.exists(dump):
            os.remove(dump)
    return {
        "trades": [{k: t.get(k) for k in BACKTEST_KEEP} for t in trades],
        "days": days,
        "coins": coins,
        "styles": styles,
        "set": extra,
    }


def load_nightly(day):
    """One night's findings and improvement study, for the Progress window."""
    if not (
        isinstance(day, str)
        and len(day) == 10
        and day[4] == "-"
        and day[7] == "-"
        and day.replace("-", "").isdigit()
    ):
        raise HttpError(400, "bad_request", "date must look like 2026-09-24.")
    d = os.path.join(JOURNAL_DIR, "nightly", day)
    out = {"date": day}
    try:
        with open(os.path.join(d, "findings.md"), encoding="utf-8") as fh:
            out["findings"] = fh.read()[:40_000]
    except OSError:
        pass
    for key, name in (
        ("study", "improvement-study.json"),
        ("patterns", "patterns.json"),
        ("coins", "coins.json"),
        ("corrections", "corrections.json"),
        ("evolve", "evolve.json"),
    ):
        try:
            with open(os.path.join(d, name), encoding="utf-8") as fh:
                out[key] = json.load(fh)
        except (OSError, ValueError):
            pass
    # every other report of the night (older nights have only these)
    reports = {}
    if os.path.isdir(d):
        for name in sorted(os.listdir(d)):
            if name.endswith(".md") and name not in ("findings.md", "agent-prompt.md"):
                try:
                    with open(os.path.join(d, name), encoding="utf-8") as fh:
                        reports[name[:-3]] = fh.read()[:60_000]
                except OSError:
                    pass
    out["reports"] = reports
    return out


def load_progress():
    """The nightly progress snapshots (tools/nightly.js), the improvement log (the trade-improvement-analysis skill), and
    the newest night's findings and improvement study."""
    return dict(
        {
            "progress": _read_json_list("progress.json"),
            "improvements": _read_json_list("improvements.json"),
            "decisions": _read_json_list("decisions.json"),
            "approved": load_approved(),
        },
        **_latest_nightly(),
    )


def candles():
    with _candles_lock:
        if _candles["store"] is None:
            # Older ranges Kraken no longer has come from Binance (NEXUS_HISTORY=0 turns that off, the tests do)
            history = (
                None
                if os.environ.get("NEXUS_HISTORY") == "0"
                else candle_store.fetch_history
            )
            _candles["store"] = candle_store.CandleStore(
                os.path.join(JOURNAL_DIR, "candles.sqlite"), history=history
            )
        return _candles["store"]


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


DISMISSED_FILE = os.path.join(JOURNAL_DIR, "dismissed.json")


def load_dismissed():
    """Ids of detections the trader deleted. The page and the watcher never save them again unless the trader restores them."""
    data = read_json_file(DISMISSED_FILE, [])
    return [x for x in data if isinstance(x, str)] if isinstance(data, list) else []


def save_dismissed(ids):
    os.makedirs(JOURNAL_DIR, exist_ok=True)
    tmp = DISMISSED_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(sorted(set(ids)), f)
    os.replace(tmp, DISMISSED_FILE)


def read_json_file(path, default):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def watcher_state():
    """Whether the background watcher (npm run watch) is running, and the setups it has already alerted."""
    hb = read_json_file(WATCHER_FILE, {})
    updated = hb.get("updatedAt") or 0
    alive = (
        bool(hb.get("alive", True))
        and (time.time() * 1000 - updated) <= WATCHER_MAX_AGE * 1000
    )
    return {
        "alive": alive,
        "updatedAt": updated,
        "keys": list(read_json_file(ALERTS_FILE, {}).keys()),
        # A scan tick can fail without the watcher dying (it logs and tries again next tick); the chip shows this so a real
        # problem is visible without opening the terminal, instead of just looking healthy while quietly failing every 5 minutes.
        "lastError": hb.get("lastError"),
        "lastErrorAt": hb.get("lastErrorAt"),
        "fatal": hb.get("fatal"),
    }


def ack_alerts(keys):
    """The page alerted these setups itself, so the watcher must not alert them again."""
    if not isinstance(keys, list):
        raise HttpError(400, "bad_request", "keys must be a list.")
    with JOURNAL_LOCK:
        ledger = read_json_file(ALERTS_FILE, {})
        now = int(time.time() * 1000)
        for k in keys[:500]:
            if isinstance(k, str) and 0 < len(k) <= 300:
                ledger.setdefault(k, now)
        os.makedirs(JOURNAL_DIR, exist_ok=True)
        tmp = ALERTS_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(ledger, f)
        os.replace(tmp, ALERTS_FILE)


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
    "autoJournaledAt",
    "resolvedTime",
    "exitPrice",
]
# Objects the Cockpit writes for the review and the self-improving loop:
#   context   the market at the entry (structure, levels, sessions, EMAs, where the stop and target sit), written with the trade
#   afterExit what price did after the exit, until a verdict or 24 hours (after-exit.js followUp), written by /api/journal/annotate
#   exitContext the market when the trade closed (trade-context.js exitContextAt), written with the after-exit verdict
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
    if data.get("source") not in (None, "auto", "manual"):
        bad("source must be auto or manual.")
    if data.get("origin") not in (None, "missed"):
        bad("origin must be missed.")
    coin = data.get("coin")
    if coin is not None and not (
        isinstance(coin, str) and re.fullmatch(r"[A-Z0-9]{2,10}", coin)
    ):
        bad("coin must be 2 to 10 capital letters or digits.")
    for k in ("taken", "followedRules", "autoSettled", "grossR"):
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
    blocked = data.get("blockedBy")
    if blocked is not None and not (
        isinstance(blocked, str) and 0 < len(blocked) <= 300
    ):
        bad("blockedBy must be the id of another trade.")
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
            if urllib.parse.parse_qs(parsed.query).get("open") == ["1"]:
                # only the trades that still run, without their candles: what the watcher's fast lane checks against live prices
                slim = [
                    {
                        k: v
                        for k, v in e.items()
                        if k not in ("entryCandles", "context", "detectionSnapshot")
                    }
                    for e in entries
                    if e.get("status") == "open"
                ]
                self._json(200, {"entries": slim, "dismissed": []})
                return
            self._json(200, {"entries": entries, "dismissed": load_dismissed()})
        elif parsed.path == "/api/progress":
            self._json(200, load_progress())
        elif parsed.path == "/api/settings":
            self._json(200, load_approved())
        elif parsed.path == "/api/nightly":
            self._json(
                200,
                load_nightly(urllib.parse.parse_qs(parsed.query).get("date", [""])[0]),
            )
        elif parsed.path == "/api/tradingview/drawings":
            self._json(200, {"drawings": load_tv_drawings()})
        elif parsed.path == "/api/watcher":
            self._json(200, watcher_state())
        elif parsed.path == "/api/forming":
            self._json(200, read_json_file(FORMING_FILE, {"updatedAt": 0, "rows": []}))
        elif parsed.path == "/api/candidates":
            self._json(200, {"candidates": live_candidates()})
        elif parsed.path == "/api/shadow":
            self._json(
                200,
                read_json_file(
                    SHADOW_FILE, {"candidates": [], "observations": [], "empty": True}
                ),
            )
        elif parsed.path == "/api/ai":
            self._json(200, ai_state())
        elif parsed.path == "/api/whatif":
            self._json(200, whatif_alternatives(parsed.query, self._self_url()))
        elif parsed.path == "/api/whatif/tests":
            self._json(200, {"tests": what_if().all()})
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
        elif parsed.path == "/api/journal/annotate":
            self.handle_journal_annotate()
        elif parsed.path == "/api/backtest":
            self._json(200, run_backtest(self.read_json_body() or {}))
        elif parsed.path == "/api/decision":
            decision, approved = save_decision(self.read_json_body() or {})
            self._json(200, {"ok": True, "decision": decision, "approved": approved})
        elif parsed.path == "/api/journal/restore":
            d = self.read_json_body() or {}
            eid = d.get("id")
            if not (isinstance(eid, str) and 0 < len(eid) <= 300):
                raise HttpError(
                    400, "bad_request", "id must be a text of 1 to 300 characters."
                )
            with JOURNAL_LOCK:
                save_dismissed([x for x in load_dismissed() if x != eid])
            self._json(200, {"ok": True, "restored": eid})
        elif parsed.path == "/api/ai/review":
            self._json(200, ai_request(self.read_json_body()))
        elif parsed.path == "/api/ai/post-review":
            self._json(200, ai_post_request(self.read_json_body(), self._self_url()))
        elif parsed.path == "/api/ai/correction":
            self._json(200, ai_correction(self.read_json_body()))
        elif parsed.path == "/api/ai/research":
            self._json(200, ai_research(self.read_json_body()))
        elif parsed.path == "/api/whatif/test":
            self._json(200, whatif_test(self.read_json_body()))
        elif parsed.path == "/api/watcher/ack":
            d = self.read_json_body() or {}
            ack_alerts(d.get("keys") or [])
            self._json(200, {"ok": True})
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
        self._json(
            200,
            candles().get(one("coin"), one("tf"), frm, to, with_forming=with_forming),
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

    def handle_journal_annotate(self):
        """Add what the Cockpit learned about a saved trade, without touching its prices, status or result:
        afterExit (the follow-up verdict), context (the market at the entry), exitContext (the market at the exit) and
        blockedBy (the trade that was open on the
        same coin). null removes a field. The page and the watcher both call this, so a repeat changes nothing."""
        data = self.read_json_body() or {}
        eid = data.get("id")
        if not (isinstance(eid, str) and 0 < len(eid) <= 300):
            raise HttpError(
                400, "bad_request", "id must be a text of 1 to 300 characters."
            )
        fields = {
            k: data[k]
            for k in ("afterExit", "context", "exitContext", "blockedBy")
            if k in data
        }
        if not fields:
            raise HttpError(
                400,
                "bad_request",
                "Nothing to add: send afterExit, context, exitContext or blockedBy.",
            )
        check_journal_payload(fields)
        with JOURNAL_LOCK:
            entries = load_journal()
            entry = next((e for e in entries if e.get("id") == eid), None)
            if entry is None:
                raise HttpError(404, "not_found", "no such trade")
            if (
                fields.get("afterExit") is not None
                or fields.get("exitContext") is not None
            ) and entry.get("status") != "closed":
                raise HttpError(
                    409,
                    "conflict",
                    "Only a closed trade has an after-exit verdict or an exit context.",
                )
            for k, v in fields.items():
                if v is None:
                    entry.pop(k, None)
                else:
                    entry[k] = v
            save_journal(entries)
        self._ai_after_save(entry)
        self._json(200, {"ok": True, "entry": entry})

    def _self_url(self):
        host, port = self.server.server_address[:2]
        return f"http://{'127.0.0.1' if host in ('0.0.0.0', '') else host}:{port}"

    def _ai_after_save(self, entry):
        """A loss starts its post-trade AI review at once; an after-exit verdict is added to that same review later.
        Only with the AI review on, never an error for the journal save."""
        if not ai_review.enabled() or not isinstance(entry, dict):
            return
        try:
            rv = ai_reviewer()
            if entry.get("afterExit"):
                rv.enrich_post(entry, self._self_url())
            elif ai_review.should_review(entry):
                rv.request_post(entry["id"], self._self_url())
        except Exception:  # noqa: BLE001 - the AI review is advisory: the journal save already happened
            log.exception("AI review hook failed for %s", entry.get("id"))

    def _journal_write_locked(self, data):
        if data.get("edit"):
            self.handle_journal_edit(data)
            return

        entry_id = data.get("id") or f"trade-{int(time.time() * 1000)}"
        entries = load_journal()
        existing = next((e for e in entries if e.get("id") == entry_id), None)
        source = data.get("source")
        # An automatic save is only ever a first save. The page and the watcher both do it, so a repeat, a race, a trade the
        # trader already took or closed, and a detection the trader deleted must all change nothing.
        if source == "auto":
            if entry_id in load_dismissed():
                self._json(200, {"ok": True, "dismissed": True, "entry": None})
                return
            if existing:
                self._json(200, {"ok": True, "entry": existing})
                return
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
            "blockedBy",
            "grossR",  # a research candidate: settled in gross R, like the backtest that chose it (no fee)
        ]:
            if field in data:
                entry[field] = data[field]

        # Auto-journaling fields
        for field in ["autoJournaledAt"]:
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
            if source == "manual" and entry_id in load_dismissed():
                save_dismissed(
                    [x for x in load_dismissed() if x != entry_id]
                )  # taking a setup again is the trader's decision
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
            if data.get("autoSettled") or source == "auto":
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
        self._ai_after_save(entry)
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
        if (
            existing is None
            and not touches_prices
            and data.get("source") not in ("auto", "manual")
        ):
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
        self._ai_after_save(entry)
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
        save_dismissed(
            load_dismissed() + [entry_id]
        )  # the next detection batch must not bring it back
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
    parser.add_argument(
        "--ai-review",
        action="store_true",
        help="turn the local Claude AI review on (npm run dev does); NEXUS_AI_REVIEW=0 still turns it off",
    )
    args = parser.parse_args(argv)
    if args.ai_review and os.environ.get("NEXUS_AI_REVIEW") != "0":
        os.environ["NEXUS_AI_REVIEW"] = "1"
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
    print(
        "AI review: on (local Claude Code, advisory; NEXUS_AI_REVIEW=0 turns it off)"
        if ai_review.enabled()
        else "AI review: off (npm run dev turns it on)"
    )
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
