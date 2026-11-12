// The common market data, the levels and zones every idea reads (studying-trade-ideas, references/market-data.md): each
// level with the time it is known and the time price first used it, by the level ledger (engine/level-ledger.js, the trader's
// rule: a level is used the moment a wick reaches it, a zone on its first touch). Written into the base beside the candles.
//
//   level  the session highs and lows (Asia, London, New York AM, lunch, PM, known at the session's end), the previous day
//          (UTC, known at the day's end), each 4H candle and each week (Monday to Monday UTC), their highs and lows
//   zone   the fair value gaps (engine/fvg.js) and the order blocks (engine/order-blocks.js) on 15m and 1H, known at their last
//          candle's close, with the first touch and the close through their far edge
// Used times are read on the 5m candles (a 5m high is the highest 1m high of its five minutes): the candle's open time.
//
//   node cockpit/tools/build-base-levels.js [--coins BTC,ETH]
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const DH = require("./data-home.js");
const K = require("../engine/killzone-setups.js");
const LL = require("../engine/level-ledger.js");
const FVG = require("../engine/fvg.js");
const OB = require("../engine/order-blocks.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY;
const COINS = ["ADA", "ALGO", "ATOM", "BNB", "BTC", "CRV", "DOGE", "DOT", "ETH", "JTO", "JUP", "LINK", "LTC", "SOL", "XRP"];
const ZONE_TF = { "15m": 15 * MIN, "1h": HOUR };
const MONDAY = Date.UTC(1970, 0, 5); // a Monday, the start of the weeks

// every level of one coin with its known time: [{ kind, high, price, known_at }]
function levelsOf(b5, b4h) {
  const out = [];
  for (const s of K.sessionBoxes(b5)) {
    if (!Number.isFinite(s.high)) continue;
    out.push({ kind: `session ${s.key}`, high: 1, price: s.high, known_at: s.end }, { kind: `session ${s.key}`, high: 0, price: s.low, known_at: s.end });
  }
  for (const d of K.dayLevels(b5)) out.push({ kind: "day", high: 1, price: d.high, known_at: d.day + DAY }, { kind: "day", high: 0, price: d.low, known_at: d.day + DAY });
  for (const b of b4h) out.push({ kind: "4h", high: 1, price: b.high, known_at: b.time + 4 * HOUR }, { kind: "4h", high: 0, price: b.low, known_at: b.time + 4 * HOUR });
  const weeks = new Map();
  for (const b of b5) { const w = b.time - ((b.time - MONDAY) % WEEK), x = weeks.get(w); if (!x) weeks.set(w, { high: b.high, low: b.low }); else { if (b.high > x.high) x.high = b.high; if (b.low < x.low) x.low = b.low; } }
  for (const [w, x] of weeks) out.push({ kind: "week", high: 1, price: x.high, known_at: w + WEEK }, { kind: "week", high: 0, price: x.low, known_at: w + WEEK });
  return out;
}

// every FVG and order block of one coin and timeframe: [{ kind, dir, lo, hi, known_at, touched_at, closed_at }]
function zonesOf(bars, ms, ledger) {
  const out = [];
  for (const z of FVG.fvgs(bars, ms)) if (!z.forming) out.push({ kind: "fvg", dir: z.dir, lo: z.lo, hi: z.hi, known_at: z.knownAt, touched_at: z.firstTouchAt || null, closed_at: z.closedThroughAt || null });
  for (const z of OB.findOrderBlocks(bars, ms)) {
    const touched = ledger.zoneTouch({ dir: z.dir, lo: z.lo, hi: z.hi, knownAt: z.formedTime });
    let closed = null; // the first close through the far edge after it is known
    for (let i = z.formedIdx + 1; i < bars.length; i++) if (z.dir === 1 ? bars[i].close < z.lo : bars[i].close > z.hi) { closed = bars[i].time + ms; break; }
    out.push({ kind: "ob", dir: z.dir, lo: z.lo, hi: z.hi, known_at: z.formedTime, touched_at: touched, closed_at: closed });
  }
  return out;
}

function main() {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1].split(",") : null; };
  const coins = arg("--coins") || COINS;
  const base = new DatabaseSync(path.join(DH.dataHome("market-base"), "base-v1.sqlite")), hist = new DatabaseSync(DH.historyDb(), { readOnly: true });
  base.exec(`CREATE TABLE IF NOT EXISTS level (coin TEXT NOT NULL, kind TEXT NOT NULL, high INTEGER NOT NULL, price REAL NOT NULL,
      known_at INTEGER NOT NULL, used_at INTEGER, PRIMARY KEY (coin, kind, high, known_at)) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS zone (coin TEXT NOT NULL, tf TEXT NOT NULL, kind TEXT NOT NULL, dir INTEGER NOT NULL, lo REAL NOT NULL,
      hi REAL NOT NULL, known_at INTEGER NOT NULL, touched_at INTEGER, closed_at INTEGER, PRIMARY KEY (coin, tf, kind, dir, known_at, lo)) WITHOUT ROWID;`);
  const bars = (rows) => rows.map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
  const now = Date.now(), closed = (rows, ms) => bars(rows).filter((b) => b.time + ms <= now);
  const get = (coin, tf, ms) => closed(hist.prepare("SELECT t, o, h, l, c FROM agg WHERE pair = ? AND tf = ? ORDER BY t").all(coin, tf), ms);
  const insL = base.prepare("INSERT OR REPLACE INTO level VALUES (?,?,?,?,?,?)"), insZ = base.prepare("INSERT OR REPLACE INTO zone VALUES (?,?,?,?,?,?,?,?,?)");
  for (const coin of coins) {
    const t0 = Date.now(), b5 = get(coin, "5m", 5 * MIN), led = LL.ledger(b5);
    const levels = levelsOf(b5, get(coin, "4h", 4 * HOUR)).filter((l) => l.known_at <= now);
    base.exec("BEGIN");
    base.prepare("DELETE FROM level WHERE coin = ?").run(coin);
    for (const l of levels) insL.run(coin, l.kind, l.high, l.price, l.known_at, led.touch(l.price, !!l.high, l.known_at));
    base.prepare("DELETE FROM zone WHERE coin = ?").run(coin);
    let nz = 0;
    for (const [tf, ms] of Object.entries(ZONE_TF)) for (const z of zonesOf(get(coin, tf, ms), ms, led)) { insZ.run(coin, tf, z.kind, z.dir, z.lo, z.hi, z.known_at, z.touched_at, z.closed_at); nz++; }
    base.prepare("INSERT OR REPLACE INTO built VALUES (?,?,?,?,?,?,?)").run(coin, "levels", "base-v1 levels", "level-ledger", levels.length + nz, b5.length ? b5[b5.length - 1].time : null, new Date().toISOString());
    base.exec("COMMIT");
    console.log(`${coin}: ${levels.length} levels, ${nz} zones, ${Math.round((Date.now() - t0) / 1000)} s`);
  }
}

if (require.main === module) main();
module.exports = { levelsOf, zonesOf };
