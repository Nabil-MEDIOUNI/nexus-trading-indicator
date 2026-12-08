"""A made-up Kraken on a local port that lives on the movable clock (server/clock.py), for the keeper's tests
(PLATFORM-READY.md block G): its public trades, its 1m candles (the last 720, the open one with the trades so far), its
futures candles, its Time and its SystemStatus. Every minute of every market is made from the minute itself, so any
reader at any moment sees the same past, and a minute still open has only the trades before Kraken's now.

Kraken's now is clock.now_ms(): the laptop's own clock may run ahead of it (the keeper's `wall`). It can be down (every
call answers 503), in maintenance (SystemStatus says so, the other calls answer EService:Unavailable), and it counts
every call by path and market. No call ever leaves this computer."""

import json
import threading
import time
import urllib.parse
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import clock
import kraken_history as K

MIN = 60000
PAGE = 200  # trades a page (Kraken gives 1000): more calls from fewer trades
WINDOW = 720  # Kraken's 1m candles reach this many minutes back, the open one included


def minute_trades(pair, m):
    """The trades of one minute (start m, ms): 0 to 3 of them, at 17, 34 and 51 seconds and some milliseconds. The price
    climbs and falls back every 97 minutes, so a trade with a stop and a target ends within the hour or two."""
    h = zlib.crc32(f"{pair}:{m}".encode())
    base = 50 + zlib.crc32(pair.encode()) % 100
    out = []
    for i in range(h % 4):
        hh = zlib.crc32(f"{pair}:{m}:{i}".encode())
        price = round(base + ((m // MIN) % 97) * 0.1 + (hh % 1000) / 1000, 3)
        vol = (
            (hh >> 10) % 1000 + 1
        ) / 64  # a binary fraction: every sum of them is exact, in any order
        out.append((price, vol, m + (i + 1) * 17000 + hh % 997, (m // MIN) * 4 + i))
    return out


def candle(pair, m, now):
    """[t s, o, h, l, c, vwap, volume, count] of the minute m, from its trades before now (Kraken's open candle)."""
    tr = [t for t in minute_trades(pair, m) if t[2] < now]
    if not tr:
        return [m // 1000, "0", "0", "0", "0", "0", "0", 0]
    ps = [t[0] for t in tr]
    v = sum(t[1] for t in tr)
    return [
        m // 1000,
        f"{ps[0]}",
        f"{max(ps)}",
        f"{min(ps)}",
        f"{ps[-1]}",
        f"{sum(t[0] * t[1] for t in tr) / v}",
        f"{v}",
        len(tr),
    ]


class FakeKraken:
    def __init__(self, listed=None):
        self.listed = listed  # a futures market's first minute (ms), None: every minute
        self.mode = "up"  # "up", "down" (every call answers 503) or "maintenance"
        self.calls = {}
        self.first_at = {}  # (path, market) -> Kraken's time of its first call
        self.lock = threading.Lock()
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def send(self, code, data):
                body = json.dumps(data).encode()
                self.send_response(code)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def do_GET(self):
                u = urllib.parse.urlparse(self.path)
                q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
                pair = q.get("pair") or (
                    u.path.split("/")[2] if u.path.startswith("/futures/") else None
                )
                fake.count(u.path, pair)
                now = clock.now_ms()
                if fake.mode == "down":
                    return self.send(503, {"error": ["the fake is down"]})
                if u.path == "/0/public/SystemStatus":
                    status = "maintenance" if fake.mode == "maintenance" else "online"
                    return self.send(200, {"error": [], "result": {"status": status}})
                if fake.mode == "maintenance":
                    if u.path.startswith("/futures/"):
                        return self.send(503, {"error": "maintenance"})
                    return self.send(200, {"error": ["EService:Unavailable"]})
                if u.path == "/0/public/Time":
                    return self.send(
                        200, {"error": [], "result": {"unixtime": now // 1000}}
                    )
                if u.path == "/0/public/Trades":
                    return self.send(200, fake.trades(pair, int(q["since"]), now))
                if u.path == "/0/public/OHLC":
                    return self.send(200, fake.ohlc(pair, int(q.get("since", 0)), now))
                if u.path.startswith("/futures/"):
                    return self.send(
                        200,
                        fake.futures(pair, int(q["from"]), int(q.get("to") or 0), now),
                    )
                self.send(404, {"error": ["no such path"]})

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.httpd.daemon_threads = True
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def count(self, path, pair):
        with self.lock:
            self.calls[path] = self.calls.get(path, 0) + 1
            if pair:
                self.calls[(path, pair)] = self.calls.get((path, pair), 0) + 1
                self.first_at.setdefault((path, pair), clock.now_ms())

    def asked(self, path=None):
        """Calls so far, of one path or of every path but Time and SystemStatus."""
        with self.lock:
            if path:
                return self.calls.get(path, 0)
            return sum(
                n
                for k, n in self.calls.items()
                if isinstance(k, str)
                and k not in ("/0/public/Time", "/0/public/SystemStatus")
            )

    def trades(self, pair, since_ns, now):
        """Kraken's cursor is inclusive: a page starts with the last trade of the page before."""
        m = since_ns // 1_000_000 // MIN * MIN
        got = []
        while m <= now and len(got) < PAGE:
            for t in minute_trades(pair, m):
                if t[2] * 1_000_000 >= since_ns and t[2] < now and len(got) < PAGE:
                    got.append(t)
            m += MIN
        last = got[-1][2] * 1_000_000 if got else since_ns
        return {
            "error": [],
            "result": {
                pair: [
                    [f"{p}", f"{v}", ts / 1000, "b", "l", "", tid]
                    for p, v, ts, tid in got
                ],
                "last": str(last),
            },
        }

    def ohlc(self, pair, since_s, now):
        """The last WINDOW minutes, the open one last, each one after `since`."""
        top = now // MIN * MIN
        first = max(top - (WINDOW - 1) * MIN, (since_s * 1000 // MIN + 1) * MIN)
        rows = [candle(pair, m, now) for m in range(first, top + MIN, MIN)]
        return {"error": [], "result": {pair: rows, "last": top // 1000 - 60}}

    def futures(self, sym, frm_s, to_s, now):
        """Every minute from the listing to now, a quiet one with volume 0, at most FUTURES_PAGE a call."""
        a = -(-max(frm_s * 1000, self.listed or 0) // MIN) * MIN
        b = min(to_s * 1000 if to_s else now, now)
        out = []
        for m in range(a, b + 1, MIN):
            if len(out) >= K.FUTURES_PAGE:
                break
            c = candle(sym, m, now)
            o = float(c[1]) or 100.0
            out.append(
                {
                    "time": m,
                    "open": o,
                    "high": float(c[2]) or o,
                    "low": float(c[3]) or o,
                    "close": float(c[4]) or o,
                    "volume": float(c[6]),
                }
            )
        return {"candles": out}

    def point(self, module=K):
        """The history module's addresses turned to this fake Kraken."""
        module.API = self.base + "/0/public"
        module.FUTURES_API = self.base + "/futures"
        module.ARCHIVE_BASE = self.base + "/archive"

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


def truth(pair, frm, to, now=None):
    """The closed minutes of [frm, to) as the history stores them: (t, o, h, l, c, v, n)."""
    out = []
    for m in range(frm, to, MIN):
        tr = minute_trades(pair, m)
        if tr:
            ps = [t[0] for t in tr]
            out.append(
                (m, ps[0], max(ps), min(ps), ps[-1], sum(t[1] for t in tr), len(tr))
            )
    return out


def wait_for(cond, timeout=60.0, every=0.02):
    """Real seconds: until cond() holds. Returns whether it did."""
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if cond():
            return True
        time.sleep(every)
    return bool(cond())
