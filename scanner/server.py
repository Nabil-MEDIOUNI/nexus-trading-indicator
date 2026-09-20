#!/usr/bin/env python3
"""
Local server for the Nexus A+ Scanner.

Four jobs:
  1. Serve the static app files.
  2. Proxy Kraken's public REST API (Kraken sends no CORS headers, so the
     page can't call it directly, a same-origin call to this server can).
  3. Keep the trade journal: every trade marked "taken" is appended to
     trade-journal/journal.json, with an optional screenshot saved to
     trade-journal/screenshots/. This is the record a future review reads
     to see whether the A/A+ rules match what actually happened.
  4. Draw a trade as a position on the TradingView chart, through tv-bridge.js.

Run with:  python server.py [port]
Then open: http://localhost:8000

Environment:
  NEXUS_JOURNAL_DIR      where the journal and screenshots live (tests use a temp folder)
  NEXUS_TV_MCP_DIR       the TradingView MCP folder (read by tv-bridge.js)
  NEXUS_TV_BRIDGE_MOCK   1 = pretend to draw, "notrunning" or "chart" = pretend an error (tests only)
"""

import base64
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.request
import urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

KRAKEN_BASE = "https://api.kraken.com/0/public"
APP_DIR = os.path.dirname(os.path.abspath(__file__))
JOURNAL_DIR = os.path.abspath(
    os.environ.get("NEXUS_JOURNAL_DIR") or os.path.join(APP_DIR, "trade-journal")
)
SCREENSHOT_DIR = os.path.join(JOURNAL_DIR, "screenshots")
JOURNAL_FILE = os.path.join(JOURNAL_DIR, "journal.json")
TV_DRAWINGS_FILE = os.path.join(JOURNAL_DIR, "tv-drawings.json")
ALERTS_FILE = os.path.join(JOURNAL_DIR, "alerts.json")
WATCHER_FILE = os.path.join(JOURNAL_DIR, "watcher.json")
WATCHER_MAX_AGE = (
    120  # seconds: the watcher counts as running while its heartbeat is this recent
)
TV_BRIDGE = os.path.join(APP_DIR, "tv-bridge.js")

# Hot reload: the browser listens on /api/dev/reload and is told when an app file changes.
# Set NEXUS_DEV_RELOAD=0 to turn it off (the test servers do). WATCH_DIR can be changed by tests.
WATCH_DIR = APP_DIR
WATCH_EXT = (".html", ".css", ".js")
WATCH_SKIP = {
    "fonts",
    "trade-journal",
    "test",
    "research",
    "tools",
    "node_modules",
    ".cache",
}


def dev_reload_enabled():
    return os.environ.get("NEXUS_DEV_RELOAD", "1") != "0"


def watch_snapshot():
    """Modification time of every static app file, keyed by relative path."""
    snap = {}
    for root, dirs, files in os.walk(WATCH_DIR):
        dirs[:] = [d for d in dirs if d not in WATCH_SKIP and not d.startswith(".")]
        for name in files:
            if name.endswith(WATCH_EXT):
                full = os.path.join(root, name)
                try:
                    snap[os.path.relpath(full, WATCH_DIR)] = os.stat(full).st_mtime_ns
                except OSError:
                    pass  # the file was replaced while saving
    return snap


def changed_kind(old, new):
    """'css' when only stylesheets changed, 'reload' when anything else did, None when nothing did."""
    diff = [k for k in set(old) | set(new) if old.get(k) != new.get(k)]
    if not diff:
        return None
    return "css" if all(k.endswith(".css") for k in diff) else "reload"


def load_journal():
    if not os.path.exists(JOURNAL_FILE):
        return []
    with open(JOURNAL_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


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
    }


def ack_alerts(keys):
    """The page alerted these setups itself, so the watcher must not alert them again."""
    ledger = read_json_file(ALERTS_FILE, {})
    now = int(time.time() * 1000)
    for k in keys:
        if isinstance(k, str) and k:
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


def run_tv_bridge(action, payload):
    """Call tv-bridge.js. It prints one JSON line: {ok: true, ...} or {ok: false, code, message, fix}."""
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
    try:
        res = subprocess.run(
            ["node", TV_BRIDGE, action],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            timeout=60,
            cwd=APP_DIR,
        )
    except FileNotFoundError:
        return {
            "ok": False,
            "code": "no_node",
            "message": "Node.js was not found.",
            "fix": "Install Node.js 18 or newer and restart the server.",
        }
    except subprocess.TimeoutExpired:
        return {
            "ok": False,
            "code": "timeout",
            "message": "TradingView did not answer in time.",
            "fix": "Check that TradingView is open and not frozen, then try again.",
        }
    lines = (res.stdout or "").strip().splitlines()
    try:
        return (
            json.loads(lines[-1])
            if lines
            else {
                "ok": False,
                "code": "bridge_error",
                "message": (
                    res.stderr or "The TradingView bridge printed nothing."
                ).strip()[:300],
                "fix": "Run node scanner/tv-bridge.js health in a terminal to see the error.",
            }
        )
    except ValueError:
        return {
            "ok": False,
            "code": "bridge_error",
            "message": (res.stderr or res.stdout).strip()[:300],
            "fix": "Run node scanner/tv-bridge.js health in a terminal to see the error.",
        }


class AppHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass  # keep the console quiet

    def _json(self, status, payload):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/kraken":
            self.proxy_kraken(parsed)
        elif parsed.path == "/api/journal":
            self._json(200, {"entries": load_journal()})
        elif parsed.path == "/api/tradingview/drawings":
            self._json(200, {"drawings": load_tv_drawings()})
        elif parsed.path == "/api/watcher":
            self._json(200, watcher_state())
        elif parsed.path == "/api/dev/reload":
            self.serve_dev_reload()
        elif parsed.path == "/api/tradingview/health":
            self._json(200, run_tv_bridge("health", {}))
        elif parsed.path.startswith("/trade-journal/screenshots/"):
            self.serve_screenshot(parsed.path)
        else:
            SimpleHTTPRequestHandler.do_GET(self)

    def end_headers(self):
        # This is a local dev tool under active edit, a stale cached app.js
        # served over a fresh page load is a real, confusing failure mode,
        # not a performance concern worth trading away for it.
        self.send_header("Cache-Control", "no-store")
        SimpleHTTPRequestHandler.end_headers(self)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/journal":
            try:
                self.handle_journal_write()
            except Exception as e:
                self._json(500, {"error": f"could not save: {e}"})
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
            self._json(404, {"error": "not found"})

    def read_json_body(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(length) or b"{}")
            return data if isinstance(data, dict) else None
        except Exception:
            return None

    def serve_screenshot(self, url_path):
        """Screenshots live in the journal folder, which can sit outside the app folder (tests use a temp one)."""
        name = os.path.basename(urllib.parse.unquote(url_path))
        full = os.path.abspath(os.path.join(SCREENSHOT_DIR, name))
        if (
            not name
            or not full.startswith(os.path.abspath(SCREENSHOT_DIR) + os.sep)
            or not os.path.isfile(full)
        ):
            self._json(404, {"error": "no such screenshot"})
            return
        with open(full, "rb") as f:
            body = f.read()
        self.send_response(200)
        self.send_header(
            "Content-Type",
            "image/png" if name.lower().endswith(".png") else "image/jpeg",
        )
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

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
                now = watch_snapshot()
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
            drawings.pop(key, None)
            save_tv_drawings(drawings)
            self._json(200, {"ok": True, "removed": bool(result.get("removed", True))})
        else:
            self._json(502, result)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/journal":
            self.handle_journal_delete()
        else:
            self._json(404, {"error": "not found"})

    def proxy_kraken(self, parsed):
        qs = urllib.parse.parse_qs(parsed.query)
        endpoint = qs.get("endpoint", ["OHLC"])[0]
        forward = {k: v[0] for k, v in qs.items() if k != "endpoint"}
        url = f"{KRAKEN_BASE}/{endpoint}?{urllib.parse.urlencode(forward)}"
        try:
            with urllib.request.urlopen(url, timeout=15) as resp:
                body = resp.read()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(body)
        except Exception as e:
            self._json(502, {"error": [str(e)]})

    def handle_journal_write(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(length) or b"{}")
        except Exception as e:
            self._json(400, {"error": f"bad request body: {e}"})
            return

        if data.get("edit"):
            self.handle_journal_edit(data)
            return

        entry_id = data.get("id") or f"trade-{int(time.time() * 1000)}"
        entries = load_journal()
        existing = next((e for e in entries if e.get("id") == entry_id), None)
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
        if (
            existing
            and existing.get("status") == "closed"
            and status == "open"
            and data.get("source") == "auto"
        ):
            # The page and the watcher both auto-journal. A closed trade is never reopened by a repeat save.
            self._json(200, {"ok": True, "entry": existing})
            return
        if status == "open":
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
        with open(filepath, "wb") as f:
            f.write(base64.b64decode(b64data))
        return f"trade-journal/screenshots/{filename}"

    def handle_journal_edit(self, data):
        """Change any field of a saved trade. The reward to risk is recomputed here so it can never disagree with the prices."""
        entry_id = data.get("id")
        entries = load_journal()
        entry = next((e for e in entries if e.get("id") == entry_id), None)
        if entry is None:
            self._json(404, {"error": "no such trade"})
            return
        fields = data.get("fields") or {}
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
                    for k in ["outcome", "rMultiple", "dollarResult", "closedAt"]:
                        entry.pop(k, None)
                if fields["status"] == "closed" and entry.get("status") != "closed":
                    entry["closedAt"] = time.time()
                entry["status"] = fields["status"]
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


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    os.makedirs(JOURNAL_DIR, exist_ok=True)
    server = ThreadingHTTPServer(("127.0.0.1", port), AppHandler)
    print(f"Nexus A+ Scanner running at http://localhost:{port}")
    print(f"Trade journal: {JOURNAL_FILE}")
    print("Press Ctrl+C to stop.")
    server.serve_forever()
