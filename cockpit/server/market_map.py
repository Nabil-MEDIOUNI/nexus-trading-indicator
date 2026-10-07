"""The market map, read by the page: the concept events and series that tools/build-map.js wrote (docs/cockpit.md 0.4).

GET /api/map?coin=BTC&tf=1h&from=<ms>&to=<ms>[&at=<ms>][&concepts=swing,internal]
  events  drawn in [from, to] and known at or before `at` (default: now), oldest first by known time
  series  the EMA channel and RSI of the candles in [from, to], known at or before `at`
The map at a moment is everything known by then (known_at <= at), so the page and every later study read the same honest past.

The refresher keeps the map current while the server runs: once a minute it runs the builder, which continues each series from
where it stopped. It only starts when the map exists (the first build: npm run map).
"""

import json
import os
import sqlite3
import subprocess
import threading
import time

from http_utils import HttpError

TFS = ("1m", "5m", "15m", "1h", "4h", "1d", "1w")
COINS = (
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
)
CONCEPTS = ("swing", "internal", "equal", "session", "period")
ASKED_ONLY = (
    "fvg",
)  # answered only when asked for (D82): the Review reads them, the default answer stays as it was
MAX_EVENTS = 20000


def default_db():
    if os.environ.get("NEXUS_MAP_DB"):
        return os.environ["NEXUS_MAP_DB"]
    base = os.environ.get("LOCALAPPDATA") or os.path.join(
        os.path.expanduser("~"), ".nexus-cockpit"
    )
    return os.path.join(base, "nexus-cockpit", "market-map.sqlite")


class MarketMap:
    def __init__(self, path=None):
        self.path = path or default_db()
        self.lock = threading.Lock()
        self.db = None

    def available(self):
        return os.path.exists(self.path)

    def _conn(self):
        if self.db is None:
            self.db = sqlite3.connect(
                f"file:{self.path}?mode=ro",
                uri=True,
                check_same_thread=False,
                timeout=30,
            )
        return self.db

    def query(self, coin, tf, frm, to, at=None, concepts=None):
        if coin not in COINS:
            raise HttpError(400, "bad_request", "Unknown coin.")
        if tf not in TFS:
            raise HttpError(400, "bad_request", "Unknown timeframe.")
        if not (isinstance(frm, int) and isinstance(to, int)) or to < frm:
            raise HttpError(
                400, "bad_request", "from and to must be milliseconds, from before to."
            )
        concepts = [c for c in (concepts or CONCEPTS) if c in CONCEPTS + ASKED_ONLY]
        at = int(time.time() * 1000) if at is None else at
        if not self.available():
            return {
                "coin": coin,
                "tf": tf,
                "available": False,
                "events": [],
                "series": [],
            }
        marks = ",".join("?" * len(concepts))
        with self.lock:
            db = self._conn()
            rows = db.execute(
                f"SELECT id, concept, kind, drawn_at, known_at, data FROM events WHERE coin=? AND tf=? AND drawn_at>=? AND drawn_at<=?"
                f" AND known_at<=? AND concept IN ({marks}) ORDER BY known_at, id LIMIT ?",
                (coin, tf, frm, to, at, *concepts, MAX_EVENTS + 1),
            ).fetchall()
            ser = db.execute(
                "SELECT t, known_at, fast, slow, state, rsi FROM series WHERE coin=? AND tf=? AND t>=? AND t<=? AND known_at<=? ORDER BY t",
                (coin, tf, frm, to, at),
            ).fetchall()
            built = db.execute(
                "SELECT version, to_t FROM built WHERE coin=? AND tf=?", (coin, tf)
            ).fetchone()
        events = [
            {
                "id": r[0],
                "concept": r[1],
                "kind": r[2],
                "drawnAt": r[3],
                "knownAt": r[4],
                **json.loads(r[5]),
            }
            for r in rows[:MAX_EVENTS]
        ]
        return {
            "coin": coin,
            "tf": tf,
            "at": at,
            "available": True,
            "version": built[0] if built else None,
            "builtTo": built[1] if built else None,
            "truncated": len(rows) > MAX_EVENTS,
            "events": events,
            "series": [
                {
                    "t": r[0],
                    "knownAt": r[1],
                    "fast": r[2],
                    "slow": r[3],
                    "state": r[4],
                    "rsi": r[5],
                }
                for r in ser
            ],
        }

    def state(self, coin, at=None):
        """The Nexus table at a moment: per timeframe the swing bias, the internal structure and the EMA state known by then."""
        if coin not in COINS:
            raise HttpError(400, "bad_request", "Unknown coin.")
        at = int(time.time() * 1000) if at is None else at
        rows = []
        if not self.available():
            return {"coin": coin, "at": at, "available": False, "rows": rows}
        with self.lock:
            db = self._conn()
            for tf in ("1w", "1d", "4h", "1h", "15m", "5m", "1m"):
                bias = db.execute(
                    "SELECT data FROM events WHERE coin=? AND tf=? AND kind='bias' AND known_at<=? ORDER BY known_at DESC LIMIT 1",
                    (coin, tf, at),
                ).fetchone()
                brk = db.execute(
                    "SELECT data FROM events WHERE coin=? AND tf=? AND kind IN ('choch','bos') AND known_at<=? ORDER BY known_at DESC LIMIT 1",
                    (coin, tf, at),
                ).fetchone()
                ema = db.execute(
                    "SELECT state FROM series WHERE coin=? AND tf=? AND known_at<=? ORDER BY known_at DESC LIMIT 1",
                    (coin, tf, at),
                ).fetchone()
                rows.append(
                    {
                        "tf": tf,
                        "swing": json.loads(bias[0])["dir"] if bias else None,
                        "internal": json.loads(brk[0])["dir"] if brk else None,
                        "ema": ema[0] if ema else None,
                    }
                )
        return {"coin": coin, "at": at, "available": True, "rows": rows}


class Refresher(threading.Thread):
    """Runs the map builder once a minute (it continues from where it stopped), one run at a time."""

    def __init__(self, cockpit_dir, cycle=60.0, log=None):
        super().__init__(daemon=True, name="market-map-refresher")
        self.script = os.path.join(cockpit_dir, "tools", "build-map.js")
        self.cycle = cycle
        self.log = log or (lambda m: None)
        self._halt = threading.Event()

    def stop(self):
        self._halt.set()

    def run(self):
        while not self._halt.is_set():
            started = time.monotonic()
            try:
                r = subprocess.run(
                    ["node", "--no-warnings", self.script, "--quiet"],
                    capture_output=True,
                    text=True,
                    timeout=600,
                )
                if r.returncode != 0:
                    self.log(
                        "market map update failed: "
                        + (r.stderr or r.stdout or "")[-300:]
                    )
            except (OSError, subprocess.SubprocessError) as e:
                self.log(f"market map update failed: {e}")
            self._halt.wait(max(5.0, self.cycle - (time.monotonic() - started)))
