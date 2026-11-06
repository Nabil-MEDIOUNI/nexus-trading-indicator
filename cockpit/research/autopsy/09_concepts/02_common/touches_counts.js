// The counts of the touch outcomes (item s2.3): reads the 45 summaries touches-<coin>.json of the three sets that touches.js
// wrote and adds them up per set: the rows, the plays with a trade and without by reason per target, the outcomes, and the raw
// win rate at 1.5R of N1 with P1 at the next 1m open per side and per window (every trade of the side, the side as the first
// side only, and the subset the program's pre-check counted). It reads only the small .json files, never the tables.
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/touches_counts.js
// Writes %LOCALAPPDATA%/nexus-research/research/concepts/touches-counts.json and prints a short table.
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("./events.js");

const out = { built: new Date().toISOString(), sets: {} };
for (const set of Object.keys(E.SETS)) {
  const S = { coinsBuilt: 0, coinsWithRows: 0, missing: [], rows: 0, outcomes: { 0: 0, 1: 0, 2: 0, 3: 0 }, yoursRows: 0, perTarget: {}, raw: {}, runtimeSec: 0, maxRuntimeSec: 0, bytes: 0 };
  for (const coin of E.COINS) {
    const f = path.join(E.OUT_ROOT, set, `touches-${coin}.json`), t = path.join(E.OUT_ROOT, set, `touches-${coin}.f32`);
    if (!fs.existsSync(f) || !fs.existsSync(t)) { S.missing.push(coin); continue; }
    const j = JSON.parse(fs.readFileSync(f, "utf8"));
    if (fs.statSync(t).size !== j.n * j.cols.length * 4) { S.missing.push(`${coin} (size)`); continue; }
    S.coinsBuilt++;
    if (j.n) S.coinsWithRows++;
    S.rows += j.n; S.yoursRows += j.yoursRows; S.runtimeSec += j.runtimeSec; S.maxRuntimeSec = Math.max(S.maxRuntimeSec, j.runtimeSec); S.bytes += fs.statSync(t).size;
    for (const k of Object.keys(S.outcomes)) S.outcomes[k] += j.outcomes[k] || 0;
    for (const [tg, o] of Object.entries(j.perTarget)) {
      const p = S.perTarget[tg] || (S.perTarget[tg] = { plays: 0, trades: 0, won: 0, why: {} });
      p.plays += o.plays; p.trades += o.trades; p.won += o.won;
      for (const [k, v] of Object.entries(o.why)) p.why[k] = (p.why[k] || 0) + v;
    }
    for (const [k, o] of Object.entries(j.rawN1P1G1)) {
      const r = S.raw[k] || (S.raw[k] = { n: 0, won: 0, touch: 0, tie: 0, days: 0 });
      r.n += o.n; r.won += o.won; r.touch += o.touch; r.tie += o.tie; r.days += o.days;
    }
  }
  for (const r of Object.values(S.raw)) r.winPct = r.n ? +((100 * r.won) / r.n).toFixed(1) : null;
  S.runtimeSec = +S.runtimeSec.toFixed(1);
  out.sets[set] = S;
}
fs.writeFileSync(path.join(E.OUT_ROOT, "touches-counts.json"), JSON.stringify(out, null, 1));
for (const [set, S] of Object.entries(out.sets)) {
  const g1 = S.perTarget.G1 || { plays: 0, trades: 0 };
  console.log(`${set}: ${S.coinsBuilt} coins built (${S.coinsWithRows} with rows, missing ${S.missing.join(" ") || "none"}), ${S.rows} rows, G1 plays ${g1.plays}, trades ${g1.trades}, ${S.runtimeSec}s (max ${S.maxRuntimeSec}s), ${(S.bytes / 1e9).toFixed(2)} GB`);
  for (const k of ["cont|all|all", "rev|all|all", "cont|first|all", "rev|first|all", "cont|precheck|all", "rev|precheck|all", "cont|precheckFirst|all", "rev|precheckFirst|all"]) {
    const r = S.raw[k];
    if (r) console.log(`  ${k}: ${r.winPct}% of ${r.n}`);
  }
}
