// The facts index of the search (docs/simulator/plan-additions.md A5): for each market and timeframe, what the engine says
// of its candles, worked out once and kept, so a search or a count never works it out again. It holds what the rule kit
// would compute (tools/rule-kit.js prep) and is costly to: the events of engine/map-events.js and the Liquidity Swings
// levels, stored compressed. The EMA series is cheap to work out and large to store, so the kit works it out (measured
// on a year of BTC 5m: the events 394 ms and 8 MB, the series 18 ms and 11 MB, the levels 64 ms and 1 MB). The kit reads
// it in place of computing, through the same frameOf, so a search reads the facts the backtest and Live read
// (tests/facts-index.test.js holds them equal at 1,000 random moments).
//
// It is built read only from a history (the trader's, or a test world's) and written under the data home, never into the
// history. It names the engine's code it was made with: any other engine and it is not used, and is built again.
//
//   build({ history, out, markets, from, to, back }) -> { built, markets }   writes the index for those markets and span
//   load(out, coin) -> { "5m": { evts, lq }, ..., "1w": { evts } } or null (none, another engine, another span)
//   candles(db, coin, from, to, back) -> the candles the kit reads, the index's span and Live's alike
//   ENGINE   the hash of the engine's code
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const T = require("./history-candles.js");
const ME = require("../engine/map-events.js");
const LS = require("../engine/liquidity-swings.js");

const DAY = 86400000;
const TFS = ["5m", "15m", "1h", "4h", "1d"];
// the code whose answers the index keeps: a change to any of them is another engine
const ENGINE_FILES = ["map-events.js", "market.js", "fvg.js", "liquidity-swings.js", "nexus-overlay.js"];
const ENGINE = crypto
  .createHash("sha256")
  .update(ENGINE_FILES.map((f) => fs.readFileSync(path.join(__dirname, "..", "engine", f), "utf8")).join("\n"))
  .digest("hex")
  .slice(0, 16);

// the candles behind a span, from far enough back for every layer's warm up (the same reach as the count's)
const BACK = { "5m": 10 * DAY, "15m": 20 * DAY, "1h": 60 * DAY, "4h": 240 * DAY, "1d": 700 * DAY, "1w": 1400 * DAY };
function candles(db, coin, from, to) {
  const load = (tf) => T.load(db, coin, tf, from - BACK[tf], to);
  return { b5: load("5m"), b15: load("15m"), b1h: load("1h"), htf: { "4h": load("4h"), "1d": load("1d"), "1w": load("1w") } };
}
// each timeframe's candles, as tools/rule-kit.js SOURCE takes them
const SOURCE = { "5m": (c) => c.b5, "15m": (c) => c.b15, "1h": (c) => c.b1h, "4h": (c) => (c.htf || {})["4h"], "1d": (c) => (c.htf || {})["1d"] };
const barsOf = (c, tf) => (SOURCE[tf](c) || []).filter((b) => b && Number.isFinite(b.close));

const pack = (x) => zlib.gzipSync(Buffer.from(JSON.stringify(x)));
const unpack = (b) => JSON.parse(zlib.gunzipSync(Buffer.from(b)).toString());

function open(out, write) {
  const { DatabaseSync } = require("node:sqlite");
  if (write) fs.mkdirSync(path.dirname(out), { recursive: true });
  const db = new DatabaseSync(out, write ? {} : { readOnly: true });
  if (write) db.exec("CREATE TABLE IF NOT EXISTS facts (pair TEXT NOT NULL, tf TEXT NOT NULL, engine TEXT NOT NULL, span TEXT NOT NULL, body BLOB NOT NULL, PRIMARY KEY (pair, tf))");
  return db;
}

function build({ history, out, markets, from, to }) {
  const { DatabaseSync } = require("node:sqlite");
  const src = new DatabaseSync(history, { readOnly: true });
  const db = open(out, true), put = db.prepare("INSERT OR REPLACE INTO facts VALUES (?, ?, ?, ?, ?)");
  const span = JSON.stringify([from, to]);
  try {
    for (const coin of markets) {
      const c = candles(src, coin, from, to);
      db.exec("BEGIN");
      for (const tf of TFS) {
        const bars = barsOf(c, tf);
        const body = bars.length ? { evts: ME.events(bars, tf), lq: LS.liquiditySwings(bars, { limit: Infinity }).levels } : null;
        put.run(coin, tf, ENGINE, span, pack(body));
      }
      const week = (c.htf["1w"] || []).filter((b) => b && Number.isFinite(b.close));
      put.run(coin, "1w", ENGINE, span, pack(week.length ? { evts: ME.events(week, "1w") } : null));
      db.exec("COMMIT");
    }
  } finally {
    src.close();
    db.close();
  }
  return { built: markets.length, markets, engine: ENGINE };
}

function load(out, coin, from, to) {
  if (!fs.existsSync(out)) return null;
  const db = open(out, false);
  try {
    const rows = db.prepare("SELECT tf, engine, span, body FROM facts WHERE pair=?").all(coin);
    if (rows.length !== TFS.length + 1) return null;
    if (rows.some((r) => r.engine !== ENGINE)) return null; // made by another engine: built again
    if (from != null && rows.some((r) => r.span !== JSON.stringify([from, to]))) return null; // another span
    return Object.fromEntries(rows.map((r) => [r.tf, unpack(r.body)]));
  } finally {
    db.close();
  }
}

module.exports = { build, load, candles, ENGINE, TFS };
