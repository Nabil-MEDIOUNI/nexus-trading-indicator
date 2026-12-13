#!/usr/bin/env node
// Builds the market map from the Kraken history: every event of engine/map-events.js with
// its drawn time and its known time, and the EMA series, per coin and timeframe.
//   node cockpit/tools/build-map.js                 every coin, every timeframe, continuing from where each one stopped
//   node cockpit/tools/build-map.js --coins BTC,ETH --tfs 1h,4h --full   rebuild from the start
// Reads NEXUS_KRAKEN_DB (default %LOCALAPPDATA%\nexus-cockpit\kraken-history.sqlite), writes NEXUS_MAP_DB (default
// %LOCALAPPDATA%\nexus-trading-indicator\market-map.sqlite). Only closed candles are used: a candle whose minutes are not all covered by
// the history (kraken_history.py span) is never read.
"use strict";
require("./clock.js"); // the time of day from the test world's clock when the server runs one (PLAN.md Chapter 15)
const path = require("path");
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const C = require("../engine/map-events.js");
const { flag, run } = require("./cli-flags.js");

const VERSION = "map-2026-12-13-a"; // + a touch at the price takes a session line // change it when a layer changes: the map is then rebuilt from the start
// The same events under the name of before: a map built then is renamed in place by openMap, never rebuilt
const SAME_AS = "%-2026-12-13-a";
const COINS = require("../engine/markets.js").COINS; // every market of engine/markets.js
const TFS = ["1m", "5m", "15m", "1h", "4h", "1d", "1w"];
const ONE_M_DAYS = 400; // 1m is kept for the last 400 days only (the store size)
const HOME = require("./data-home.js");
const HIST = HOME.HISTORY_DB;
const MAP = process.env.NEXUS_MAP_DB || HOME.dataHome("market-map.sqlite");

function openMap(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=120000;
    CREATE TABLE IF NOT EXISTS events (coin TEXT NOT NULL, tf TEXT NOT NULL, id TEXT NOT NULL, layer TEXT NOT NULL, kind TEXT NOT NULL,
      drawn_at INTEGER NOT NULL, known_at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (coin, tf, id)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS events_known ON events (coin, tf, known_at);
    CREATE INDEX IF NOT EXISTS events_drawn ON events (coin, tf, drawn_at);
    CREATE TABLE IF NOT EXISTS series (coin TEXT NOT NULL, tf TEXT NOT NULL, t INTEGER NOT NULL, known_at INTEGER NOT NULL,
      fast REAL, slow REAL, state INTEGER, rsi REAL, PRIMARY KEY (coin, tf, t)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS built (coin TEXT NOT NULL, tf TEXT NOT NULL, version TEXT NOT NULL, to_t INTEGER NOT NULL,
      PRIMARY KEY (coin, tf));`);
  // a map built before the layer column had its name: rename the fourth column, the events in it stay as they are
  const col = db.prepare("PRAGMA table_info(events)").all()[3].name;
  if (col !== "layer") {
    db.exec(`ALTER TABLE events RENAME COLUMN "${col}" TO layer`);
    db.prepare("UPDATE built SET version=? WHERE version LIKE ?").run(VERSION, SAME_AS);
  }
  return db;
}

// Closed candles of one coin and timeframe from the history, with open time >= from.
function candles(hist, coin, tf, from) {
  const spans = hist.prepare("SELECT t0, t1 FROM span WHERE pair=? ORDER BY t0").all(coin);
  let covered = null;
  for (const s of spans) covered = covered === null ? s.t1 : Math.max(covered, s.t1); // spans are contiguous from the archive on
  if (covered === null) return [];
  // covered means the higher candles are built (PLATFORM-READY.md blocks D and G): minutes stored by a slice that a stop
  // cut before their higher candles were built (kraken_history.py, the pending mark) are not read yet, so the map never
  // passes a hole. The keeper builds them at its next start, and the next run reads them.
  if (tf !== "1m") {
    let pending = null;
    try {
      const r = hist.prepare("SELECT v FROM meta WHERE k=?").get("agg_pending:" + coin);
      pending = r ? JSON.parse(r.v) : null;
    } catch (e) {
      pending = null; // a history with no meta table: nothing is pending
    }
    if (pending && Number.isFinite(pending[tf])) covered = Math.min(covered, pending[tf]);
  }
  const ms = C.TF_MS[tf];
  const q = tf === "1m"
    ? hist.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t")
    : hist.prepare("SELECT t, o, h, l, c FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t");
  const rows = tf === "1m" ? q.all(coin, from, covered) : q.all(coin, tf, from, covered - ms + 1);
  return rows.filter((r) => r.t + ms <= covered).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
}

// The open time of the candle n candles before `to` (to's own candle counted as 0), or 0 when there are fewer.
function candlesBack(hist, coin, tf, to, n) {
  const r = tf === "1m"
    ? hist.prepare("SELECT t FROM m1 WHERE pair=? AND t<=? ORDER BY t DESC LIMIT 1 OFFSET ?").get(coin, to, n)
    : hist.prepare("SELECT t FROM agg WHERE pair=? AND tf=? AND t<=? ORDER BY t DESC LIMIT 1 OFFSET ?").get(coin, tf, to, n);
  return r ? r.t : 0;
}

function buildOne(hist, map, coin, tf, full, log) {
  const ms = C.TF_MS[tf];
  const prev = map.prepare("SELECT version, to_t FROM built WHERE coin=? AND tf=?").get(coin, tf);
  const fresh = full || !prev || prev.version !== VERSION;
  const floor = tf === "1m" ? Date.now() - ONE_M_DAYS * 86400000 : 0;
  const warm = Math.max(...C.LAYERS.map((c) => C.warmupBars(c, tf)), C.WARMUP.ema);
  // continue: start the run a warm-up before where the last one ended; only what follows the warm-up is written.
  // 2026-12-08 (PLATFORM-READY.md block G): the warm-up counted in time, prev.to_t - (warm + 5) candle lengths, held fewer
  // than `warm` candles where a market had quiet candles (no trade, no candle), so the first written candle fell after
  // where the last run ended and the candles between were never written. It is counted in candles now.
  const from = fresh ? floor : Math.max(floor, candlesBack(hist, coin, tf, prev.to_t, warm + 5));
  const bars = candles(hist, coin, tf, from);
  if (bars.length < 3) return 0;
  const keepFrom = fresh ? -Infinity : Math.min(bars[Math.min(bars.length - 1, warm)].time, prev.to_t - 5 * ms);
  // FVG ends are not taken from the window: a gap can stay open for months, longer than any window. The gaps still open are
  // carried in the map itself (an fvg event without its |end), and each run checks its new candles for a close through them.
  // An event drawn before the window's written part and known inside it (a session box known at the session's end) is
  // written too: a run that ended inside the session could not know it, and the next one left it out.
  const evts = C.events(bars, tf).filter((e) => (e.drawnAt >= keepFrom || e.knownAt > keepFrom) && e.kind !== "fvg-end");
  const ser = C.series(bars, tf);
  map.exec("BEGIN");
  try {
    if (fresh) { map.prepare("DELETE FROM events WHERE coin=? AND tf=?").run(coin, tf); map.prepare("DELETE FROM series WHERE coin=? AND tf=?").run(coin, tf); }
    const ins = map.prepare("INSERT OR IGNORE INTO events VALUES (?,?,?,?,?,?,?,?)");
    for (const e of evts) {
      const { id, layer, kind, drawnAt, knownAt, tf: _t, ...data } = e;
      ins.run(coin, tf, id, layer, kind, drawnAt, knownAt, JSON.stringify(data));
    }
    const open = fresh ? [] : map.prepare("SELECT e.id, e.known_at, e.data FROM events e WHERE e.coin=? AND e.tf=? AND e.kind='fvg' AND NOT EXISTS (SELECT 1 FROM events x WHERE x.coin=e.coin AND x.tf=e.tf AND x.id=e.id || '|end')").all(coin, tf).map((r) => Object.assign({ id: r.id, knownAt: r.known_at }, JSON.parse(r.data)));
    const fresh_fvgs = evts.filter((e) => e.kind === "fvg");
    const seen = new Set(open.map((z) => z.id));
    for (const z of fresh_fvgs) if (!seen.has(z.id)) open.push({ id: z.id, knownAt: z.knownAt, dir: z.dir, lo: z.lo, hi: z.hi, drawnAt: z.drawnAt });
    let ends = 0;
    for (const z of open) {
      for (const b of bars) {
        if (b.time < z.knownAt) continue; // candles after the third one closed
        if (z.dir === 1 ? b.close < z.lo : b.close > z.hi) {
          const drawnAt = z.drawnAt != null ? z.drawnAt : Number(z.id.split("|")[2]);
          ins.run(coin, tf, z.id + "|end", "fvg", "fvg-end", drawnAt, b.time + ms, JSON.stringify({ dir: z.dir, lo: z.lo, hi: z.hi }));
          ends++;
          break;
        }
      }
    }
    const sins = map.prepare("INSERT OR REPLACE INTO series VALUES (?,?,?,?,?,?,?,?)");
    for (const x of ser.ema) if (x.t >= keepFrom) sins.run(coin, tf, x.t, x.knownAt, x.fast, x.slow, x.state, null); // the rsi column of older maps stays empty
    if (tf === "1m") map.prepare("DELETE FROM events WHERE coin=? AND tf='1m' AND drawn_at<?").run(coin, floor);
    map.prepare("INSERT OR REPLACE INTO built VALUES (?,?,?,?)").run(coin, tf, VERSION, bars[bars.length - 1].time);
    map.exec("COMMIT");
  } catch (err) { map.exec("ROLLBACK"); throw err; }
  log(`${coin} ${tf}: ${bars.length} candles, ${evts.length} events ${fresh ? "(full build)" : "(continued)"}`);
  return evts.length;
}

function main() {
  const coins = flag(process.argv, "coins", COINS, { type: "list", allowed: COINS });
  const tfs = flag(process.argv, "tfs", TFS, { type: "list", allowed: TFS });
  const full = process.argv.includes("--full"), quiet = process.argv.includes("--quiet");
  if (!fs.existsSync(HIST)) { console.error(`No Kraken history at ${HIST}. Build it first: python cockpit/tools/kraken_history.py import`); process.exit(1); }
  const hist = new DatabaseSync(HIST, { readOnly: true }), map = openMap(MAP);
  const log = quiet ? () => {} : (m) => console.log(m);
  const t0 = performance.now(); // how long it took: the system's clock
  for (const coin of coins) for (const tf of tfs) buildOne(hist, map, coin, tf, full, log);
  if (!quiet) console.log(`market map ${MAP} built in ${((performance.now() - t0) / 1000).toFixed(0)} s`);
}

if (require.main === module) run(main, { name: "build-map" });
module.exports = { openMap, candles, buildOne, VERSION, MAP, HIST };
