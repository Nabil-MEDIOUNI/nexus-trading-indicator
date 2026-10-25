// The labelling run of the second round (D139): every killzone and outside window of 2019-01-01 to 2026-10-17 on one coin, from the
// Kraken history (read-only), with engine/session-edge2.js. No decision is made here.
//   node cockpit/research/session-edge2/label.js BTC [outDir]
// Writes <outDir>/rows-<coin>.jsonl. The default outDir is outside OneDrive (D22): %LOCALAPPDATA%/nexus-cockpit/research/session-edge2/v1.
"use strict";
const path = require("path"), fs = require("fs"), os = require("os");
const { DatabaseSync } = require("node:sqlite");
const T = require("../../tools/find-setups.js");
const E = require("../../engine/session-edge2.js");
const E1 = require("../../engine/session-edge.js");
const H = require("../lib/harness.js");

const DAY = 864e5;
// 2026-10-25: LABEL_PAIRS (keys, comma separated) labels only those pairs (the scenario research adds pairs without relabelling the rest)
const PAIRS = process.env.LABEL_PAIRS ? E.PAIRS.filter((p) => process.env.LABEL_PAIRS.split(",").includes(p.key)) : E.PAIRS;
// D164: LABEL_TO (an ISO day) ends the run on another day than the first run's 2026-10-17: the nightly refresh ends it today
const FROM = process.env.LABEL_FROM ? Date.parse(process.env.LABEL_FROM) : Date.UTC(2017, 0, 1), TO = process.env.LABEL_TO ? Date.parse(process.env.LABEL_TO) : Date.UTC(2026, 9, 17); // 2017 and 2018: the hold out of iteration 2, never read before it
const OUT = process.argv[3] || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "research", "session-edge2", "v2"); // v2: the features per confirmation (the audit of 2026-10-17), the weekly, the new features

// the candles of [a, z) with the warm-up each timeframe needs, and the days after for the trades to end
function candles(db, coin, a, z) {
  return {
    b5: T.load(db, coin, "5m", a - 20 * DAY, z + 3 * DAY), b15: T.load(db, coin, "15m", a - 40 * DAY, z + 3 * DAY), b1h: T.load(db, coin, "1h", a - 130 * DAY, z + 3 * DAY),
    b4h: T.load(db, coin, "4h", a - 420 * DAY, z + 3 * DAY), b1d: T.load(db, coin, "1d", a - 600 * DAY, z + 3 * DAY),
    b1w: T.load(db, coin, "1w", a - 1500 * DAY, z + 3 * DAY),
  };
}

function run(coin) {
  fs.mkdirSync(OUT, { recursive: true });
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  const m1 = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const minutes = (a, z) => m1.all(coin, a, z).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
  const out = fs.openSync(path.join(OUT, `rows-${coin}.jsonl`), "w");
  const rand = H.rng([...coin].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 11));
  let n = 0;
  // half a year at a time (the zones of three timeframes and the minutes are more than a year needs in memory)
  for (let a = FROM; a < TO; a += 183 * DAY) {
    const z = Math.min(TO, a + 183 * DAY), bars = candles(db, coin, a, z);
    if (bars.b5.length < 2000) continue;
    const ctx = E.prepare(bars, minutes), rows = [];
    for (const d of E.days(ctx)) for (const p of PAIRS) {
      const kz = d[p.kz];
      if (!kz || kz.start < a || kz.start >= z) continue;
      const r = E.label(ctx, d, p);
      if (r) { r.end = kz.end; rows.push(r); }
    }
    // the random baseline as the first round (distance-matched: the same coin, pair and state before the open)
    const by = {};
    for (const r of rows) (by[r.pair + "|" + r.before] ||= []).push(r);
    for (const list of Object.values(by)) for (const r of list) {
      const o = list[Math.floor(rand() * list.length)];
      Object.assign(r, E1.shadowOf(ctx, { start: r.start, end: r.end }, Math.max(0, o.H / o.open - 1), Math.max(0, 1 - o.L / o.open)));
    }
    for (const r of rows) fs.writeSync(out, JSON.stringify({ coin, ...r }) + "\n");
    n += rows.length;
  }
  fs.closeSync(out); db.close();
  return n;
}

if (require.main === module) {
  const coin = process.argv[2], t0 = Date.now(), n = run(coin);
  console.log(`${coin} ${n} rows in ${Math.round((Date.now() - t0) / 1000)} s -> ${OUT}`);
}
module.exports = { run, FROM, TO, OUT };
