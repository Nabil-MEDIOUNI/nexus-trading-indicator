"""The market map, read in process by trade_picture.py (what Claude is shown of a trade): the events and series that
tools/build-map.js wrote. MarketMap.query(coin, tf, from, to, at=None, layers=None) answers
  events  drawn in [from, to] and known at or before `at` (default: now), oldest first by known time
  series  the EMA channel of the candles in [from, to], known at or before `at`
The map at a moment is everything known by then (known_at <= at), so the page and every later study read the same honest past.

The refresher keeps the map current while the server runs: once a minute it runs the builder, which continues each series from
where it stopped. It only starts when the map exists (the first build: npm run map).
"""

import json
import os
import re

import clock
import sqlite3
import subprocess
import threading
import time

import data_home
import markets
import node_path
from http_utils import HttpError

TFS = ("1m", "5m", "15m", "1h", "4h", "1d", "1w")
COINS = markets.COINS  # every market of engine/markets.js
LAYERS = ("swing", "internal", "equal", "session", "period")
ASKED_ONLY = (
    "fvg",
)  # answered only when asked for: the Review reads them, the default answer stays as it was
MAX_EVENTS = 20000
CUT_S = 600  # a run of the refresher is cut after 10 minutes: the first build belongs to the first load, with no cut


def default_db():
    if os.environ.get("NEXUS_MAP_DB"):
        return os.environ["NEXUS_MAP_DB"]
    return data_home.data_home("market-map.sqlite")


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

    def built(self, coin):
        """True when the market's map is built (tools/build-map.js writes its `built` row at the end of a timeframe). A
        market whose map is still building has none: its empty events would read as a market with no structure."""
        if not self.available():
            return False
        with self.lock:
            try:
                row = (
                    self._conn()
                    .execute("SELECT 1 FROM built WHERE coin=? LIMIT 1", (coin,))
                    .fetchone()
                )
            except sqlite3.Error:
                return False
        return row is not None

    def _layer_column(self, db):
        """The name of the events table's fourth column, the layer. A map built before the builder named it so keeps its
        old name until the builder next opens it, so the column is read by its place."""
        name = db.execute("PRAGMA table_info(events)").fetchall()[3][1]
        return '"' + name.replace('"', '""') + '"'

    def query(self, coin, tf, frm, to, at=None, layers=None):
        if coin not in COINS:
            raise HttpError(400, "bad_request", "Unknown coin.")
        if tf not in TFS:
            raise HttpError(400, "bad_request", "Unknown timeframe.")
        if not (isinstance(frm, int) and isinstance(to, int)) or to < frm:
            raise HttpError(
                400, "bad_request", "from and to must be milliseconds, from before to."
            )
        layers = [c for c in (layers or LAYERS) if c in LAYERS + ASKED_ONLY]
        at = clock.now_ms() if at is None else at
        if not self.available():
            return {
                "coin": coin,
                "tf": tf,
                "available": False,
                "events": [],
                "series": [],
            }
        marks = ",".join("?" * len(layers))
        with self.lock:
            db = self._conn()
            col = self._layer_column(db)
            rows = db.execute(
                f"SELECT id, {col}, kind, drawn_at, known_at, data FROM events WHERE coin=? AND tf=? AND drawn_at>=? AND drawn_at<=?"
                f" AND known_at<=? AND {col} IN ({marks}) ORDER BY known_at, id LIMIT ?",
                (coin, tf, frm, to, at, *layers, MAX_EVENTS + 1),
            ).fetchall()
            ser = db.execute(
                "SELECT t, known_at, fast, slow, state FROM series WHERE coin=? AND tf=? AND t>=? AND t<=? AND known_at<=? ORDER BY t",
                (coin, tf, frm, to, at),
            ).fetchall()
            built = db.execute(
                "SELECT version, to_t FROM built WHERE coin=? AND tf=?", (coin, tf)
            ).fetchone()
        events = [
            {
                "id": r[0],
                "layer": r[1],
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
                }
                for r in ser
            ],
        }

    def state(self, coin, at=None):
        """The Nexus table at a moment: per timeframe the swing bias, the internal structure and the EMA state known by then."""
        if coin not in COINS:
            raise HttpError(400, "bad_request", "Unknown coin.")
        at = clock.now_ms() if at is None else at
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


def stale_markets(path, script):
    """The markets with a timeframe built by another version of the builder than tools/build-map.js has now (its VERSION
    changes when a layer changes). Read only. None when the map or the version cannot be read."""
    try:
        with open(script, encoding="utf-8") as f:
            m = re.search(r'const VERSION = "([^"]+)"', f.read())
        if not m or not os.path.exists(path):
            return []
        db = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=30)
        try:
            rows = db.execute(
                "SELECT DISTINCT coin FROM built WHERE version<>? ORDER BY coin",
                (m.group(1),),
            ).fetchall()
        finally:
            db.close()
        return [r[0] for r in rows]
    except (OSError, sqlite3.Error):
        return []


class Refresher(threading.Thread):
    """Runs the map builder once a minute (it continues from where it stopped), one run at a time."""

    def __init__(
        self,
        cockpit_dir,
        cycle=60.0,
        log=None,
        hold=None,
        cmd=None,
        full=None,
        stale=None,
    ):
        super().__init__(daemon=True, name="market-map-refresher")
        # while the first load runs (first_load_state.in_progress) its map step builds the map: no run of this one
        self.hold = hold or (lambda: False)
        # after a break of months (history_keeper.Keeper.take_map_full): the markets whose map is built market by market
        # with no cut, as the first load's map step does it, instead of the small steps cut after CUT_S
        self.full = full or (lambda: [])
        self.cmd = cmd
        self.script = os.path.join(cockpit_dir, "tools", "build-map.js")
        # 2026-12-13: after the builder's version changed, the markets it built before are built with no cut too. The small
        # steps, cut after CUT_S, lost the timeframe they were in and rebuilt 8 of 511 in 25 minutes
        self.stale = stale or (lambda: stale_markets(default_db(), self.script))
        self.cycle = cycle
        self.log = log or (lambda m: None)
        self._halt = threading.Event()

    def stop(self):
        self._halt.set()

    def run(self):
        while not self._halt.is_set():
            started = time.monotonic()
            self.run_once()
            self._halt.wait(max(5.0, self.cycle - (time.monotonic() - started)))

    def run_once(self):
        """One run of the builder, cut after CUT_S. Returns whether it ran."""
        try:
            if self.hold():
                return False
        except Exception:  # noqa: BLE001 - a state that cannot be read: the refresher runs as before
            pass
        try:
            coins = list(self.full() or []) or list(self.stale() or [])
        except Exception:  # noqa: BLE001 - the small step runs as before
            coins = []
        if coins:
            self.run_full(coins)
            return True
        try:
            r = subprocess.run(
                self.cmd or [node_path.node(), "--no-warnings", self.script, "--quiet"],
                capture_output=True,
                text=True,
                timeout=CUT_S,
            )
            if r.returncode != 0:
                self.log(
                    "market map update failed: " + (r.stderr or r.stdout or "")[-300:]
                )
        except (OSError, subprocess.SubprocessError) as e:
            self.log(f"market map update failed: {e}")
        return True

    def run_full(self, coins):
        """After a break of months: each market's map continued to now in one run with no cut, market by market and timed.
        A cut run saves nothing of its market, so the small steps would start the same market again and again."""
        base = self.cmd or [node_path.node(), "--no-warnings", self.script, "--quiet"]
        for coin in coins:
            if self._halt.is_set():
                return
            t0 = time.monotonic()
            try:
                r = subprocess.run(
                    base + ["--coins", coin], capture_output=True, text=True
                )  # no timeout: never cut
                if r.returncode != 0:
                    self.log(
                        f"{coin}: the map built with no cut failed: "
                        + (r.stderr or r.stdout or "")[-300:]
                    )
                    continue
            except (OSError, subprocess.SubprocessError) as e:
                self.log(f"{coin}: the map built with no cut failed: {e}")
                continue
            self.log(
                f"{coin}: the map is built to now with no cut, {time.monotonic() - t0:.0f} s"
            )
