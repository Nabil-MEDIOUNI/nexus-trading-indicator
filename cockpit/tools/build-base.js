// The common market data every idea reads (studying-trade-ideas, references/market-data.md), version 1: for each coin and
// timeframe every closed candle with what the engine knows at its close, and apart, in columns named after_*, what price did
// in the day and a half after it (an outcome, never a fact). A quality table per coin and day from the 1m candles. Built by
// the engine's own code, read only on the Kraken history, written to a new file beside the old market map.
//
//   node cockpit/tools/build-base.js [--coins BTC,ETH] [--tfs 15m,1h]
// Writes <data home>/market-base/base-v1.sqlite. One coin at a time, its log line when done.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");
const DH = require("./data-home.js");
const M = require("../engine/market.js");
const WK = require("../engine/wickless.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const TF_MS = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR, "1d": DAY };
const COINS = ["ADA", "ALGO", "ATOM", "BNB", "BTC", "CRV", "DOGE", "DOT", "ETH", "JTO", "JUP", "LINK", "LTC", "SOL", "XRP"];
const AFTER = 36 * HOUR; // the longest a trade is held (the trader, 2026-11-11: "a day and a half maximum")
const VERSION = "base-v1";
// the version of the engine code that built the rows: a change to any of these files is a new build
const ENGINE = ["market.js", "wickless.js"].map((f) => fs.readFileSync(path.join(__dirname, "..", "engine", f))).reduce((h, b) => h.update(b), crypto.createHash("sha1")).update(fs.readFileSync(__filename)).digest("hex").slice(0, 12);

function atr14(bars) { const out = new Float64Array(bars.length).fill(NaN); let a = NaN; for (let i = 1; i < bars.length; i++) { const b = bars[i], p = bars[i - 1].close, tr = Math.max(b.high - b.low, Math.abs(b.high - p), Math.abs(b.low - p)); a = i < 14 ? NaN : Number.isNaN(a) ? tr : (a * 13 + tr) / 14; out[i] = a; } return out; }
function rvol20(bars) { const out = new Float64Array(bars.length).fill(NaN); let s = 0; for (let i = 0; i < bars.length; i++) { if (i >= 20) { out[i] = s / 20 > 0 ? bars[i].volume / (s / 20) : NaN; s -= bars[i - 20].volume; } s += bars[i].volume; } return out; }

// the rows of one coin and timeframe, oldest first: the facts at each close, then what came after (the after_* columns)
function rowsFor(bars, ms) {
  const atr = atr14(bars), rv = rvol20(bars), ema = M.emaChannelSeries(bars, 14, 8), rsi = M.rsiSeries(bars, 14);
  const swing = Array.from(M.swingStructureSeries(bars, 10), (x) => (x ? x.bias : 0)), wk = WK.wicklessMarks(bars);
  const n = bars.length, out = new Array(n);
  let k = 0; // the after window: the candles that close within AFTER of this close
  for (let i = 0; i < n; i++) {
    const b = bars[i], known = b.time + ms, a = atr[i];
    let hi = -Infinity, lo = Infinity;
    if (k < i + 1) k = i + 1;
    while (k < n && bars[k].time + ms <= known + AFTER) k++;
    for (let j = i + 1; j < k; j++) { if (bars[j].high > hi) hi = bars[j].high; if (bars[j].low < lo) lo = bars[j].low; }
    out[i] = {
      t: b.time, known_at: known, o: b.open, h: b.high, l: b.low, c: b.close, v: b.volume, trades: b.trades,
      atr: Number.isFinite(a) ? a : null, rvol: Number.isFinite(rv[i]) ? rv[i] : null,
      swing_bias: swing[i] || 0, ema_state: ema[i] ? ema[i].state : 0, rsi: Number.isFinite(rsi[i]) ? rsi[i] : null,
      wick: wk[i].up ? 1 : wk[i].down ? -1 : 0, session: M.sessionOf(known) || null,
      after_up_atr: k > i + 1 && a > 0 ? (hi - b.close) / a : null, after_down_atr: k > i + 1 && a > 0 ? (b.close - lo) / a : null,
      after_candles: k - i - 1,
    };
  }
  return out;
}

// the 1m quality of a coin by day: candles there, flat ones (open = high = low = close), minutes with no trade, trades a minute
function qualityFor(m1) {
  const days = new Map();
  for (const b of m1) {
    const d = Math.floor(b.time / DAY) * DAY, x = days.get(d) || { n: 0, flat: 0, noTrade: 0, trades: 0 };
    x.n++; if (b.open === b.high && b.high === b.low && b.low === b.close) x.flat++; if (!b.trades) x.noTrade++; x.trades += b.trades || 0;
    days.set(d, x);
  }
  return [...days.entries()].map(([day, x]) => ({ day, m1: x.n, flat: x.flat, no_trade: x.noTrade, trades: x.trades }));
}

function open(file) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS candle (coin TEXT NOT NULL, tf TEXT NOT NULL, t INTEGER NOT NULL, known_at INTEGER NOT NULL,
      o REAL, h REAL, l REAL, c REAL, v REAL, trades INTEGER, atr REAL, rvol REAL, swing_bias INTEGER, ema_state INTEGER,
      rsi REAL, wick INTEGER, session TEXT, after_up_atr REAL, after_down_atr REAL, after_candles INTEGER,
      PRIMARY KEY (coin, tf, t)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS quality (coin TEXT NOT NULL, day INTEGER NOT NULL, m1 INTEGER, flat INTEGER, no_trade INTEGER,
      trades INTEGER, PRIMARY KEY (coin, day)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS built (coin TEXT NOT NULL, tf TEXT NOT NULL, version TEXT NOT NULL, engine TEXT NOT NULL,
      rows INTEGER NOT NULL, to_t INTEGER, built_at TEXT NOT NULL, PRIMARY KEY (coin, tf));`);
  return db;
}

function main() {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1].split(",") : null; };
  const coins = arg("--coins") || COINS, tfs = arg("--tfs") || Object.keys(TF_MS);
  const dir = DH.dataHome("market-base");
  fs.mkdirSync(dir, { recursive: true });
  const base = open(path.join(dir, `${VERSION}.sqlite`)), hist = new DatabaseSync(DH.historyDb(), { readOnly: true });
  const bars = (rows) => rows.map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v, trades: r.n }));
  const ins = base.prepare("INSERT OR REPLACE INTO candle VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
  const insQ = base.prepare("INSERT OR REPLACE INTO quality VALUES (?,?,?,?,?,?)");
  const done = base.prepare("INSERT OR REPLACE INTO built VALUES (?,?,?,?,?,?,?)");
  console.log(`build ${VERSION}, engine ${ENGINE}, ${coins.length} coins, ${tfs.join(" ")}`);
  for (const coin of coins) {
    const t0 = Date.now();
    for (const tf of tfs) {
      // closed candles only: the history keeps the forming candle of each timeframe as it grows
      const now = Date.now(), b = bars(hist.prepare("SELECT t, o, h, l, c, v, n FROM agg WHERE pair = ? AND tf = ? ORDER BY t").all(coin, tf)).filter((x) => x.time + TF_MS[tf] <= now);
      if (!b.length) continue;
      const rows = rowsFor(b, TF_MS[tf]);
      base.exec("BEGIN");
      base.prepare("DELETE FROM candle WHERE coin = ? AND tf = ?").run(coin, tf);
      for (const r of rows) ins.run(coin, tf, r.t, r.known_at, r.o, r.h, r.l, r.c, r.v, r.trades, r.atr, r.rvol, r.swing_bias, r.ema_state, r.rsi, r.wick, r.session, r.after_up_atr, r.after_down_atr, r.after_candles);
      done.run(coin, tf, VERSION, ENGINE, rows.length, rows[rows.length - 1].t, new Date().toISOString());
      base.exec("COMMIT");
    }
    // the 1m quality, a year at a time so the memory stays small
    base.exec("BEGIN");
    const span = hist.prepare("SELECT MIN(t) AS a, MAX(t) AS z FROM m1 WHERE pair = ?").get(coin);
    for (let y = new Date(span.a).getUTCFullYear(); y <= new Date(span.z).getUTCFullYear(); y++) {
      const m1 = bars(hist.prepare("SELECT t, o, h, l, c, v, n FROM m1 WHERE pair = ? AND t >= ? AND t < ? ORDER BY t").all(coin, Date.UTC(y, 0, 1), Date.UTC(y + 1, 0, 1)));
      for (const q of qualityFor(m1)) insQ.run(coin, q.day, q.m1, q.flat, q.no_trade, q.trades);
    }
    base.exec("COMMIT");
    console.log(`${coin}: done in ${Math.round((Date.now() - t0) / 1000)} s`);
  }
}

if (require.main === module) main();
module.exports = { rowsFor, qualityFor, atr14, rvol20, VERSION, AFTER, TF_MS };
