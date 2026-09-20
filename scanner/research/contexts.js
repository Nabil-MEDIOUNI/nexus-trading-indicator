#!/usr/bin/env node
// Section B of the edge research: the unfiltered result of each killzone context for every stop style and reward, on the development period.
// This is a small family (7 contexts x 15 configs = 105 tests), so it is the cleanest place to see whether the direction of the trade matters.
//   node research/contexts.js
//   node research/contexts.js --holdout     also prints the same table on the untouched holdout days

const L = require("./lib.js");
const X = require("./common.js");
const D = X.open();
const { C, n, dayCut } = D;
const HOLDOUT = process.argv.includes("--holdout");
const fmt = X.fmt;
let devEnd = 0;
while (devEnd < n && C.day[devEnd] < dayCut) devEnd++;

const CTX = {
  "follow: sweep + CHoCH": (i) => C.counter[i] === 0 && C.pierceOpp[i] === 1 && C.closeBack[i] === 1 && C.bos[i] === 0,
  "follow: break and hold": (i) => C.counter[i] === 0 && C.pierceSame[i] === 1 && C.holdSame[i] === 1,
  "follow: any structure break": (i) => C.counter[i] === 0,
  "against: continue the sweep after a CHoCH": (i) => C.counter[i] === 1 && C.pierceSame[i] === 1 && C.holdSame[i] === 0 && C.bos[i] === 0,
  "against: continue the break after a pullback break": (i) => C.counter[i] === 1 && C.pierceSame[i] === 1 && C.holdSame[i] === 1,
  "against: any pierced side": (i) => C.counter[i] === 1 && C.pierceSame[i] === 1,
  "against: any structure break": (i) => C.counter[i] === 1,
};

function table(from, to, title) {
  console.log("\n" + title);
  console.log("context".padEnd(50) + "stop / reward".padEnd(23) + "      n  win  gross  net.05%  net.02%    t   old    new  coins months");
  const rows = [];
  for (const [name, pred] of Object.entries(CTX)) {
    for (const cf of D.cfgs) {
      const idx = X.pick(D, pred, cf, 0.0005, { from, to });
      if (idx.length < 100) continue;
      const s = X.summarize(D, idx, cf, 0.0005), s2 = X.summarize(D, idx, cf, 0.0002);
      rows.push({ name, cf, s, s2 });
    }
  }
  const p = rows.map((r) => r.s.p), adj = L.benjaminiHochberg(p);
  rows.forEach((r, k) => { r.adj = adj[k]; });
  for (const r of rows) {
    console.log(`${r.name.padEnd(50)}${(X.STOP_NAME[r.cf.stop] + " " + r.cf.rr + "R").padEnd(23)}${String(r.s.n).padStart(6)} ${(r.s.win * 100).toFixed(0).padStart(3)}% ${fmt(r.s.gross)} ${fmt(r.s.net)}  ${fmt(r.s2.net)} ${r.s.t.toFixed(1).padStart(5)} ${fmt(r.s.older, 2)} ${fmt(r.s.newer, 2)}  ${r.s.coins[0]}/${r.s.coins[1]}   ${r.s.months[0]}/${r.s.months[1]}`);
  }
  const pos = rows.filter((r) => r.s.net > 0);
  console.log(`\n${pos.length} of ${rows.length} unfiltered configs are net positive at 0.05 percent; best BH-adjusted p ${Math.min(...adj).toFixed(3)}.`);
  return rows;
}
table(0, devEnd, `Development period, ${dayCut - D.dMin} days, unfiltered contexts`);
if (HOLDOUT) table(devEnd, n, "HOLDOUT, unfiltered contexts");
