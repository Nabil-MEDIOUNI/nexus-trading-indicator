// The labelling run of the session edge program (D137): every killzone of every day of the four years, all five pairs, on one
// coin, from the Kraken history (read-only), with the engine of the study and the finder (engine/session-edge.js). No decision is
// made here: the phases read what this writes.
//   node cockpit/research/session-edge/label.js BTC [outDir]
// Writes <outDir>/rows-<coin>.jsonl (one row per killzone and pair, with its trades) and days-<coin>.jsonl (one per day: which
// session made its high and low). The default outDir is outside OneDrive (D22): %LOCALAPPDATA%/nexus-cockpit/research/session-edge/v1.
"use strict";
const path = require("path"), fs = require("fs"), os = require("os");
const { DatabaseSync } = require("node:sqlite");
const T = require("../../tools/find-setups.js");
const E = require("../../engine/session-edge.js");
const K = require("../../engine/killzone-setups.js");
const H = require("../lib/harness.js");

const DAY = 864e5;
const FROM = Date.UTC(2022, 9, 17), TO = Date.UTC(2026, 9, 17);
const OUT = process.argv[3] || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "research", "session-edge", "v1");

function run(coin) {
  fs.mkdirSync(OUT, { recursive: true });
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  const m1 = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const minutes = (a, z) => m1.all(coin, a, z).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
  const rowsOut = fs.openSync(path.join(OUT, `rows-${coin}.jsonl`), "w"), daysOut = fs.openSync(path.join(OUT, `days-${coin}.jsonl`), "w");
  const rand = H.rng([...coin].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7));
  let n = 0;
  // a year at a time, with the warm-up each timeframe needs, and ten days after for the trades to end
  for (let a = FROM; a < TO; a += 365 * DAY) {
    const z = Math.min(TO, a + 365 * DAY);
    const bars = {
      b5: T.load(db, coin, "5m", a - 20 * DAY, z + 10 * DAY), b15: T.load(db, coin, "15m", a - 40 * DAY, z + 10 * DAY), b1h: T.load(db, coin, "1h", a - 60 * DAY, z + 10 * DAY),
      b4h: T.load(db, coin, "4h", a - 200 * DAY, z + 10 * DAY), b1d: T.load(db, coin, "1d", a - 600 * DAY, z + 10 * DAY),
    };
    if (bars.b5.length < 2000) continue;
    const ctx = E.prepare(bars, minutes), rows = [];
    for (const d of E.days(ctx)) {
      let any = false;
      for (const p of E.PAIRS) {
        const kz = d[p.kz];
        if (!kz || kz.start < a || kz.start >= z) continue;
        const r = E.label(ctx, d, p);
        if (r) { rows.push(r); any = true; }
      }
      if (any) { const x = E.dayExtremes(ctx, d); if (x) fs.writeSync(daysOut, JSON.stringify({ coin, day: d.day, ...x }) + "\n"); }
    }
    // the shadow of each row: the distances of another day of the same pair and the same state before the open, drawn at random
    // (seeded): distance-matched (D17), a level taken before the open sits much nearer than an untaken one
    const byPair = {};
    for (const r of rows) (byPair[r.pair + "|" + r.before] ||= []).push(r);
    for (const list of Object.values(byPair)) {
      for (const r of list) {
        const o = list[Math.floor(rand() * list.length)];
        const up = Math.max(0, o.H / o.open - 1), down = Math.max(0, 1 - o.L / o.open);
        const s = K.SESSIONS.find((q) => q.key === r.kz), kz = { start: r.start, end: r.start + (s.to - s.from) * 60000 };
        Object.assign(r, E.shadowOf(ctx, kz, up, down));
      }
    }
    for (const r of rows) fs.writeSync(rowsOut, JSON.stringify({ coin, ...r }) + "\n");
    n += rows.length;
  }
  fs.closeSync(rowsOut); fs.closeSync(daysOut); db.close();
  return n;
}

if (require.main === module) {
  const coin = process.argv[2];
  const t0 = Date.now(), n = run(coin);
  console.log(`${coin} ${n} rows in ${Math.round((Date.now() - t0) / 1000)} s -> ${OUT}`);
}
module.exports = { run, FROM, TO, OUT };
