"""A made-up Kraken on a local port, for the first load's tests: its archive files (the full one in five parts and one
quarterly one, read with HEAD and Range like Kraken's file server), its public trades and its futures candles. Three
markets of made-up candles: BTC (the full archive, the quarter, then trades), ETH (the full archive only, then trades from
1 July) and GOLD (a futures market, from Kraken's futures candles). No call ever leaves this computer.

ETH's day of 30 June in the archive differs from Kraken's own daily candle (its OHLC) and its trades of that day, as Kraken's
archive file is short of trades on 2026-06-23 (found on 9 December). The repair step of the first load builds it again from
the trades."""

import calendar
import io
import json
import random
import threading
import time
import urllib.parse
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import kraken_history as K

MIN = 60000
COINS = ("BTC", "ETH", "GOLD")
PAGE = 100  # trades a page (Kraken gives 1000): more calls from fewer trades


def utc(*a):
    return calendar.timegm(a + (0,) * (6 - len(a))) * 1000


def archive_rows(start, n, seed):
    """n minutes from start, about one in five without a trade, as Kraken's CSV lines."""
    rnd, p, out = random.Random(seed), 100.0 + seed, []
    for i in range(n):
        if rnd.random() < 0.2:
            continue
        o = p
        p = max(1.0, p + rnd.uniform(-1, 1))
        out.append(
            f"{(start + i * MIN) // 1000},{o:.4f},{max(o, p) + 0.5:.4f},{min(o, p) - 0.5:.4f},{p:.4f},"
            f"{rnd.uniform(1, 9):.6f},{rnd.randint(1, 5)}\n"
        )
    return "".join(out)


def zipped(files):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("MANIFEST.json", "{}")
        for name, text in files.items():
            z.writestr(name, text)
    return buf.getvalue()


def trades(start, n, step_s, seed, first_id=1):
    rnd = random.Random(seed)
    return [
        (
            100.0 + rnd.uniform(-3, 3),
            rnd.uniform(0.01, 2),
            start / 1000 + i * step_s,
            first_id + i,
        )
        for i in range(n)
    ]


class FakeKraken:
    def __init__(self, now_ms=None):
        q_name, q0, q1 = K.QUARTERS[-1]
        self.full = zipped(
            {
                "XBTUSD_1.csv": archive_rows(utc(2026, 6, 28), 3 * 1440, 1),
                "ETHUSD_1.csv": archive_rows(utc(2026, 6, 29), 2 * 1440, 2),
                "XBTUSD_5.csv": "",  # another timeframe's file of the same pair: never read
            }
        )
        n = -(-len(self.full) // K.ARCHIVE_PARTS)
        self.files = {
            f"{K.ARCHIVE_FULL}.part{i:02d}": self.full[i * n : (i + 1) * n]
            for i in range(K.ARCHIVE_PARTS)
        }
        self.files[q_name] = zipped(
            {"XBTUSD_1.csv": archive_rows(q1 - 2 * 1440 * MIN, 2 * 1440, 3)}
        )
        self.short_day = utc(2026, 6, 30)  # ETH's day the archive has wrong
        self.trades = {
            "XBTUSD": trades(q1, 250, 50, 4),
            "ETHUSD": trades(self.short_day, 60, 1440, 7, first_id=10_000)
            + trades(utc(2026, 7, 1), 250, 900, 5),
        }
        now = int(time.time() * 1000) if now_ms is None else now_ms
        self.listed = (
            now // MIN
        ) * MIN - 2 * 1440 * MIN  # GOLD: two days of futures candles
        self.calls = {}
        self.lock = threading.Lock()
        # failures to give, in order: (the start of a path, an HTTP code or "limit" for Kraken's rate limit answer). A
        # call whose path starts so takes the first one that matches, once
        self.failures = []
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def send(self, code, body, ctype="application/octet-stream", length=None):
                self.send_response(code)
                self.send_header("Content-Type", ctype)
                self.send_header(
                    "Content-Length", str(len(body) if length is None else length)
                )
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(body)

            def do_HEAD(self):
                name = self.path.rsplit("/", 1)[-1]
                if name not in fake.files:
                    return self.send(404, b"")
                self.send(200, b"", length=len(fake.files[name]))

            def do_GET(self):
                u = urllib.parse.urlparse(self.path)
                q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
                fake.count(u.path)
                fail = fake.failure(u.path)
                if fail == "limit":
                    return self.send(
                        200,
                        json.dumps({"error": ["EAPI:Rate limit exceeded"]}).encode(),
                        "application/json",
                    )
                if fail:
                    return self.send(fail, b"")
                if u.path.startswith("/archive/"):
                    data = fake.files.get(u.path.rsplit("/", 1)[-1])
                    if data is None:
                        return self.send(404, b"")
                    a, b = self.headers["Range"].split("=")[1].split("-")
                    return self.send(206, data[int(a) : int(b) + 1])
                if u.path == "/0/public/Trades":
                    return self.send(
                        200,
                        json.dumps(
                            fake.trade_page(q["pair"], int(q["since"]))
                        ).encode(),
                        "application/json",
                    )
                if u.path == "/0/public/OHLC":
                    return self.send(
                        200,
                        json.dumps(fake.ohlc(q["pair"], int(q["interval"]))).encode(),
                        "application/json",
                    )
                if u.path.startswith("/futures/"):
                    sym = u.path.split("/")[2]
                    return self.send(
                        200,
                        json.dumps(
                            fake.futures(sym, int(q["from"]), int(q.get("to") or 0))
                        ).encode(),
                        "application/json",
                    )
                self.send(404, b"")

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def count(self, path):
        with self.lock:
            self.calls[path] = self.calls.get(path, 0) + 1

    def failure(self, path):
        with self.lock:
            for i, (start, what) in enumerate(self.failures):
                if path.startswith(start):
                    del self.failures[i]
                    return what
        return None

    def trade_page(self, pair, since_ns):
        """Kraken's cursor is inclusive: a page starts with the last trade of the page before."""
        got = [t for t in self.trades.get(pair, []) if int(t[2] * 1e9) >= since_ns][
            :PAGE
        ]
        last = int(got[-1][2] * 1e9) if got else since_ns
        return {
            "error": [],
            "result": {
                pair: [
                    [f"{p:.4f}", f"{v:.8f}", ts, "b", "l", "", tid]
                    for p, v, ts, tid in got
                ],
                "last": str(last),
            },
        }

    def ohlc(self, pair, interval):
        """Kraken's own candles: ETH's daily candle of its short day, from its trades, then the open day. Nothing else
        (a check finds nothing to compare)."""
        rows = []
        if pair == "ETHUSD" and interval == 1440:
            a = self.short_day
            day = [
                t for t in self.trades["ETHUSD"] if a <= t[2] * 1000 < a + 1440 * MIN
            ]
            vol = 0.0
            for t in day:  # in the trades' order, from the strings Kraken's trades give: the same sum to the last bit
                vol += float(f"{t[1]:.8f}")
            rows = [
                [a // 1000, "1", "1", "1", "1", "1", repr(vol), len(day)],
                [a // 1000 + 86400, "1", "1", "1", "1", "1", "0", 0],
            ]
        return {"error": [], "result": {pair: rows, "last": 0}}

    def futures(self, sym, frm_s, to_s):
        """Every minute from the listing to now, a quiet one with volume 0, at most 2000 a call. Only the first day
        traded: the minutes after it are quiet, so a later run stores the same candles."""
        if sym != K.PAIRS["GOLD"]:
            return {"candles": []}
        now = int(time.time() * 1000)
        a = max(frm_s * 1000, self.listed)
        a = -(-a // MIN) * MIN
        b = min(to_s * 1000 if to_s else now, now)
        out, rnd = [], random.Random(6)
        price = 2000.0
        for t in range(
            self.listed, a, MIN
        ):  # the same prices whatever the first minute asked
            rnd.random()
        for t in range(a, b + 1, MIN):
            if len(out) >= K.FUTURES_PAGE:
                break
            r = rnd.random()
            traded = t < self.listed + 1440 * MIN and r > 0.3
            o = price + (t // MIN) % 7
            out.append(
                {
                    "time": t,
                    "open": o,
                    "high": o + 1,
                    "low": o - 1,
                    "close": o + 0.5,
                    "volume": round(r * 3, 6) if traded else 0,
                }
            )
        return {"candles": out}

    def point(self, module=K):
        """The history module's addresses turned to this fake Kraken."""
        module.ARCHIVE_BASE = self.base + "/archive"
        module.API = self.base + "/0/public"
        module.FUTURES_API = self.base + "/futures"

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()
