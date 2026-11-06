// The counts of item s2.2b (the stage 2 data made to follow rules.md, 2026-10-27 03:15 Berlin): for each set the old build
// (concepts/v35-build/<set>) and the new one (concepts/<set>), the trades and the win rate at 1.5R of every play the change
// moved, read from the touch tables through touches.js playOf (the market at the next 1m open, the limit placed at the
// signal):
//   N1 with P1 to P5        the stops (P3 and P4 the chart's swing points, P5 the protective end of the 1H leg)
//   N5, N6, N8 with P1, P2  the entries (N5 the middle of the cut candle, N6 the gap the chart draws, N8 the 1H leg)
//   G6a, G6b with N1 P1     the extensions of the 1H leg
//   bad prints              the minutes cut in the events and touch builds
// Run:  node cockpit/research/autopsy/09_concepts/02_common/s22b_counts.js [set ...]
// Writes %LOCALAPPDATA%/nexus-research/research/concepts/s22b-counts.json. Read only on the tables.
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("./events.js");
const X = require("./touches.js");

const PLAYS = [];
for (const side of ["cont", "rev"]) {
  for (const st of ["P1", "P2", "P3", "P4", "P5"]) PLAYS.push({ key: `${side} N1 ${st} G1`, side, en: "N1", st, d: 0, target: "G1" });
  for (const en of ["N5", "N6", "N8"]) for (const st of ["P1", "P2"]) PLAYS.push({ key: `${side} ${en} ${st} G1`, side, en, st, d: 0, target: "G1" });
  for (const target of ["G6a", "G6b"]) PLAYS.push({ key: `${side} N1 P1 ${target}`, side, en: "N1", st: "P1", d: 0, target });
}

function countSet(dir) {
  const acc = {}, why = {};
  let rows = 0, coins = 0, badPrints = 0;
  for (const p of PLAYS) { acc[p.key] = { trades: 0, won: 0 }; why[p.key] = {}; }
  for (const coin of E.COINS) {
    if (!fs.existsSync(path.join(dir, `touches-${coin}.json`))) continue;
    const tab = X.readTable(null, coin, dir);
    if (!tab.n) continue;
    coins++; rows += tab.n; badPrints += tab.meta.badPrints || 0;
    for (let r = 0; r < tab.n; r++) {
      for (const p of PLAYS) {
        const res = X.playOf(tab, r, p.side, p.en, p.st, p.d, p.target);
        if (res.why) { why[p.key][res.why] = (why[p.key][res.why] || 0) + 1; continue; }
        acc[p.key].trades++; acc[p.key].won += res.won;
      }
    }
  }
  const plays = {};
  for (const p of PLAYS) { const a = acc[p.key]; plays[p.key] = { trades: a.trades, winPct: a.trades ? +((100 * a.won) / a.trades).toFixed(1) : null, why: why[p.key] }; }
  let evBad = 0;
  for (const coin of E.COINS) { const f = path.join(dir, `events-${coin}.json`); if (fs.existsSync(f)) evBad += JSON.parse(fs.readFileSync(f, "utf8")).badPrints || 0; }
  return { dir, coins, rows, badPrintsTouches: badPrints, badPrintsEvents: evBad, plays };
}

function main() {
  const sets = process.argv.slice(2).length ? process.argv.slice(2) : ["learning", "validation", "exam"];
  const out = { item: "s2.2b", built: new Date().toISOString(), sets: {} };
  for (const set of sets) {
    out.sets[set] = { before: countSet(path.join(E.OUT_ROOT, "v35-build", set)), after: countSet(path.join(E.OUT_ROOT, set)) };
    console.log(`${set}: before ${out.sets[set].before.rows} rows, after ${out.sets[set].after.rows} rows`);
  }
  fs.writeFileSync(path.join(E.OUT_ROOT, "s22b-counts.json"), JSON.stringify(out, null, 1));
}

if (require.main === module) main();
module.exports = { PLAYS, countSet };
