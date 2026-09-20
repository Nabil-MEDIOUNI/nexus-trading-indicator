#!/usr/bin/env node
// Section A and D of the edge research: the trader's own concepts as pre-written rules, tested on the development period only.
//   node research/hypotheses.js                 prints the tables
//   node research/hypotheses.js --holdout       ALSO scores the top rules (frozen by their development rank) on the untouched holdout
// Every rule is a condition on top of a killzone context (sweep, break, or any structure break). One trade per killzone and direction.
// p-values use day-clustered standard errors. Benjamini-Hochberg corrects for the number of rules tested.

const L = require("./lib.js");
const X = require("./common.js");
const D = X.open();
const { C, n, dayCut } = D;
const HOLDOUT = process.argv.includes("--holdout");
const fmt = X.fmt;

let devEnd = 0;
while (devEnd < n && C.day[devEnd] < dayCut) devEnd++;
const cfgById = Object.fromEntries(D.cfgs.map((c) => [c.id, c]));
const { CTX, F, tert } = require("./rules.js").define(C, devEnd);

// ---------------------------------------------------------------- A. all hypotheses on the development period
const results = [];
for (const [cname, cpred] of Object.entries(CTX)) {
  for (const f of F) {
    const pred = (i) => cpred(i) && f.p(i);
    for (const cf of D.cfgs) {
      const idx = X.pick(D, pred, cf, 0.0005, { to: devEnd });
      if (idx.length < 100) continue;
      const s = X.summarize(D, idx, cf, 0.0005);
      results.push({ ctx: cname, filter: f, cf, idx, s });
    }
  }
}
const adj = L.benjaminiHochberg(results.map((r) => r.s.p));
results.forEach((r, k) => { r.adj = adj[k]; });
// baseline for each context and reward config (no filter): what a random pick of the same context earns
const base = {};
for (const r of results) if (r.filter.id === "none") base[r.ctx + "|" + r.cf.id] = r.s;

console.log(`A. Concept rules on the development period (${((dayCut - D.dMin))} days), fee 0.05% per side`);
console.log(`   ${results.length} rules with at least 100 trades were tested (context x concept x stop x reward). Adjusted p is Benjamini-Hochberg.\n`);
const line = (r) => {
  const s = r.s, s2 = (() => { const t = X.summarize(D, r.idx, r.cf, 0.0002); return t; })();
  return `${(r.ctx + " | " + r.filter.id).slice(0, 78).padEnd(78)} ${r.cf.id.padEnd(9)} n=${String(s.n).padStart(5)} win ${(s.win * 100).toFixed(0).padStart(2)}% gross ${fmt(s.gross)} net ${fmt(s.net)} (maker ${fmt(s2.net)}) t ${s.t.toFixed(1).padStart(4)} adjp ${r.adj.toFixed(3)} old ${fmt(s.older, 2)} new ${fmt(s.newer, 2)} coins ${s.coins[0]}/${s.coins[1]} months ${s.months[0]}/${s.months[1]}`;
};
console.log("Top 25 by t-statistic (net of fees at 0.05 percent):");
results.slice().sort((a, b) => b.s.t - a.s.t).slice(0, 25).forEach((r) => console.log(line(r)));
console.log("\nTop 10 by gross expectancy (before fees), at least 300 trades:");
results.filter((r) => r.s.n >= 300).sort((a, b) => b.s.gross - a.s.gross).slice(0, 10).forEach((r) => console.log(line(r)));
const positive = results.filter((r) => r.s.net > 0);
console.log(`\nRules with positive net at 0.05 percent: ${positive.length} of ${results.length}. With BH-adjusted p < 0.10: ${results.filter((r) => r.adj < 0.1 && r.s.net > 0).length}.`);
console.log("Baselines (no filter), stop beyond killzone extreme 1.5R: " + Object.entries(CTX).map(([k]) => { const b = base[k + "|kz@1.5R"]; return b ? `${k} net ${fmt(b.net)} n=${b.n}` : ""; }).join(" | "));

// concept summary: for each filter group the best and the average effect versus the unfiltered baseline (same context and reward)
console.log("\nEffect of each concept versus the same context without it (median change in net R over all stops and rewards, contexts pooled):");
const byFilter = new Map();
for (const r of results) {
  if (r.filter.id === "none") continue;
  const b = base[r.ctx + "|" + r.cf.id]; if (!b) continue;
  (byFilter.get(r.filter.id) || byFilter.set(r.filter.id, []).get(r.filter.id)).push(r.s.net - b.net);
}
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
[...byFilter.entries()].map(([k, v]) => [k, med(v), v.length]).sort((a, b) => b[1] - a[1]).forEach(([k, v, m]) => console.log(`  ${fmt(v, 3)}  ${k}  (${m} runs)`));

// permutation check for the best five by t: draw the same number of killzones at random from the unfiltered pool of the same context and reward
function permutationP(r) {
  const b = results.find((x) => x.ctx === r.ctx && x.filter.id === "none" && x.cf.id === r.cf.id);
  const pool = b.s.nets, m = r.s.n, rnd = L.rng(12345);
  let hit = 0; const R = 2000;
  for (let k = 0; k < R; k++) { let sum = 0; for (let j = 0; j < m; j++) sum += pool[Math.floor(rnd() * pool.length)]; if (sum / m >= r.s.net) hit++; }
  return (hit + 1) / (R + 1);
}
console.log("\nPermutation check for the five best by t (random draws of the same size from the unfiltered pool):");
const top5 = results.filter((r) => r.filter.id !== "none").sort((a, b) => b.s.t - a.s.t).slice(0, 5);
top5.forEach((r) => console.log(`  ${(r.ctx + " | " + r.filter.id).slice(0, 70)} ${r.cf.id}  net ${fmt(r.s.net)}  permutation p ${permutationP(r).toFixed(4)}  (${results.length} rules tested, so p must be below ${(0.05 / results.length).toExponential(1)} to survive Bonferroni)`));

// ---------------------------------------------------------------- D. exits and entries on the engine's own population
console.log("\nD. Stops and rewards on the engine's own population (follow: sweep + CHoCH, 1H swing with, no EMA against), development period");
const eng = (i) => CTX["follow: sweep + CHoCH"](i) && F[1].p(i);
console.log("stop".padEnd(28) + "reward  " + "n".padStart(5) + "   win   gross    net .05%   net .02%   avg stop %");
for (const cf of D.cfgs) {
  const idx = X.pick(D, eng, cf, 0.0005, { to: devEnd }), s = X.summarize(D, idx, cf, 0.0005), s2 = X.summarize(D, idx, cf, 0.0002);
  const avgRisk = L.mean(idx.map((i) => cf.risk[i])) * 100;
  console.log(`${X.STOP_NAME[cf.stop].padEnd(28)}${String(cf.rr + "R").padEnd(8)}${String(s.n).padStart(5)}  ${(s.win * 100).toFixed(0).padStart(3)}%  ${fmt(s.gross)}  ${fmt(s.net)}    ${fmt(s2.net)}     ${avgRisk.toFixed(2)}`);
}
console.log("\nSkipping the first minutes of a killzone (stop beyond the killzone extreme, 1.5R, and leg stop 2R):");
for (const mins of [0, 15, 30, 45, 60, 90]) {
  const p = (i) => eng(i) && C.minsIn[i] >= mins;
  const a = X.summarize(D, X.pick(D, p, cfgById["kz@1.5R"], 0.0005, { to: devEnd }), cfgById["kz@1.5R"], 0.0005);
  const b = X.summarize(D, X.pick(D, p, cfgById["leg@2R"], 0.0005, { to: devEnd }), cfgById["leg@2R"], 0.0005);
  console.log(`  from minute ${String(mins).padStart(2)}: kz@1.5R n=${a.n} gross ${fmt(a.gross)} net ${fmt(a.net)} | leg@2R n=${b.n} gross ${fmt(b.gross)} net ${fmt(b.net)}`);
}

// ---------------------------------------------------------------- E. holdout, only for rules frozen by their development rank
if (HOLDOUT) {
  console.log("\nE. FINAL HOLDOUT (days after the development period). Rules frozen by the development ranking above, evaluated once.");
  const frozen = results.filter((r) => r.filter.id !== "none" && r.s.net > 0).sort((a, b) => a.adj - b.adj || b.s.t - a.s.t).slice(0, 8);
  console.log("dev rank by adjusted p, then t. Holdout trades come from the same rule on days the analysis never saw.");
  for (const r of frozen) {
    const pred = (i) => CTX[r.ctx](i) && r.filter.p(i);
    const idx = X.pick(D, pred, r.cf, 0.0005, { from: devEnd }), s = X.summarize(D, idx, r.cf, 0.0005), s2 = X.summarize(D, idx, r.cf, 0.0002);
    console.log(`${(r.ctx + " | " + r.filter.id).slice(0, 78).padEnd(78)} ${r.cf.id.padEnd(9)} dev net ${fmt(r.s.net)} (n ${r.s.n}, adjp ${r.adj.toFixed(3)}) -> HOLDOUT n=${s.n} gross ${fmt(s.gross)} net ${fmt(s.net)} maker ${fmt(s2.net)} t ${s.t.toFixed(1)} coins ${s.coins[0]}/${s.coins[1]}`);
  }
}
