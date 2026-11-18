"""The TradingView bridge: one node process (cockpit/tools/tradingview.js) that draws a trade on the trader's chart,
the drawings it made, and the handler's TradingView answers."""

import atexit
import json
import os
import queue
import re
import subprocess
import threading
import time

import reviews_files
import shared


_DRAWINGS_LOCK = threading.RLock()  # one write of the drawings file at a time
TV_DRAWINGS_FILE = os.path.join(shared.JOURNAL_DIR, "tv-drawings.json")
TV_BRIDGE = os.environ.get("NEXUS_TV_BRIDGE_SCRIPT") or os.path.join(
    shared.COCKPIT_DIR, "tools", "tradingview.js"
)


def load_tv_drawings():
    try:
        with open(TV_DRAWINGS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def save_tv_drawings(data):
    os.makedirs(shared.JOURNAL_DIR, exist_ok=True)
    tmp = TV_DRAWINGS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    reviews_files.replace_file(tmp, TV_DRAWINGS_FILE)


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
            cwd=shared.COCKPIT_DIR,
        )
        threading.Thread(target=self._reader, args=(self.proc,), daemon=True).start()

    def stop(self):
        proc, self.proc = self.proc, None
        self._drop(proc)

    @staticmethod
    def _drop(proc):
        """A bridge process ended for good: killed, waited for and its pipes closed (each restart left them open)."""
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


class TvRoutes:
    """The handler's TradingView answers: a trade drawn, opened or removed on the chart.
    server.AppHandler inherits it."""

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
                _DRAWINGS_LOCK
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
            with _DRAWINGS_LOCK:
                drawings = load_tv_drawings()
                drawings.pop(key, None)
                save_tv_drawings(drawings)
            self._json(200, {"ok": True, "removed": bool(result.get("removed", True))})
        else:
            self._json(502, result)
