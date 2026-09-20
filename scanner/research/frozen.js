#!/usr/bin/env node
// Pre-registered rules. This list was written on 2026-09-20 from the development-period tables ONLY, before any of these rules was
// scored on the recent holdout or on the older years. Each rule is scored once on each table. Bonferroni over the list size.
//   node research/frozen.js
const L = require("./lib.js");
const X = require("./common.js");
const E = require("../engine.js");
const FEE = 0.0005;

// [context, concept filter, stop and reward config]
const FROZEN = [
  ["against: continue the sweep after a CHoCH", "large previous killzone range", "atr15@1.5R"],
  ["against: continue the sweep after a CHoCH", "large previous killzone range", "atr2@2R"],
  ["against: continue the sweep after a CHoCH", "volatility above its 7 day average", "atr2@3R"],
  ["against: continue the sweep after a CHoCH", "none", "atr15@3R"],
  ["against: continue the sweep after a CHoCH", "none", "leg@3R"],
  ["follow: sweep + CHoCH", "engine gate: 1H swing with, no EMA against", "kz@1.5R"], // the engine's current rule, for comparison
];

const main = X.open("candidates");
let devEnd = 0;
while (devEnd < main.n && main.C.day[devEnd] < main.dayCut) devEnd++;
const def = require("./rules.js").define(main.C, devEnd);
const tert = def.tert;

function score(D, from, to, label) {
  const d = require("./rules.js").define(D.C, D.n, tert);
  const rows = [];
  for (const [ctx, fid, cid] of FROZEN) {
    const f = d.F.find((x) => x.id === fid), cf = D.cfgs.find((c) => c.id === cid);
    const idx = X.pick(D, (i) => d.CTX[ctx](i) && f.p(i), cf, FEE, { from, to });
    const s = X.summarize(D, idx, cf, FEE), s2 = X.summarize(D, idx, cf, 0.0002);
    rows.push({ ctx, fid, cid, s, s2 });
  }
  console.log("\n" + label);
  console.log("rule".padEnd(96) + "      n  win  gross  net.05%  net.02%    t   p(Bonf)  coins months");
  for (const r of rows) {
    const bon = Math.min(1, r.s.p * (FROZEN.length - 1));
    console.log(`${(r.ctx + " | " + r.fid + " | " + r.cid).slice(0, 96).padEnd(96)}${String(r.s.n).padStart(6)} ${(r.s.win * 100).toFixed(0).padStart(3)}% ${X.fmt(r.s.gross)} ${X.fmt(r.s.net)}  ${X.fmt(r.s2.net)} ${r.s.t.toFixed(1).padStart(5)}   ${bon.toFixed(3)}   ${r.s.coins[0]}/${r.s.coins[1]}   ${r.s.months[0]}/${r.s.months[1]}`);
  }
  return rows;
}
score(main, 0, devEnd, `1. Development period (${main.dayCut - main.dMin} days). The rules were found here, so these numbers are optimistic.`);
score(main, devEnd, main.n, "2. HOLDOUT: the most recent 20 percent of days, never used to pick or tune anything.");
try {
  const LD = X.open("candidates_long");
  let cut = 0;
  while (cut < LD.n && LD.C.day[cut] < main.dMin) cut++;
  const days = main.dMin - LD.dMin;
  score(LD, 0, cut, `3. OLDER YEARS: ${days} days before the 700 day window (13 coins with that much history). No rule was ever looked at on these days.`);
} catch (e) { console.log("\n3. (older years table not built yet: node research/build_dataset.js --days 1500 --coins ... --name candidates_long)"); }
