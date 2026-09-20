#!/usr/bin/env node
// Regime switching. The sweep trade earns about +0.1R gross in one direction for a few months, then the other direction. Can a rule that looks
// only at the recent past pick the right direction? Each day it looks at the trailing W days of results (only trades already finished) of
// "follow the CHoCH" and "continue the sweep", and trades the better one if its trailing net result is above zero, otherwise it stands aside.
// Tested on the full 1500 day history (13 coins). A small family: 3 configs x 5 windows = 15 tests, Bonferroni x 15.
//   node research/switching.js
const L = require("./lib.js");
const X = require("./common.js");
const D = X.open("candidates_long");
const { C, n } = D;
const fmt = X.fmt;
const follow = (i) => C.counter[i] === 0 && C.pierceOpp[i] === 1 && C.closeBack[i] === 1 && C.bos[i] === 0;
const against = (i) => C.counter[i] === 1 && C.pierceSame[i] === 1 && C.holdSame[i] === 0 && C.bos[i] === 0;
const CFG_IDS = ["atr15@2R", "leg@3R", "atr2@2R"], WINDOWS = [30, 60, 90, 120, 180];
const nDays = D.dMax - D.dMin + 1;
const recentStart = D.dMax - 700; // the 700 day window used everywhere else

function modeSeries(pred, cf) {
  const idx = X.pick(D, pred, cf, 0.0005), byDay = Array.from({ length: nDays }, () => []);
  for (const i of idx) byDay[C.day[i] - D.dMin].push(i);
  return byDay;
}
function evalSwitch(cf, W) {
  const F = modeSeries(follow, cf), A = modeSeries(against, cf);
  const sum = (byDay, d0, d1, fee) => { let s = 0, c = 0; for (let d = Math.max(0, d0); d < d1; d++) for (const i of byDay[d]) { s += cf.net[fee][i]; c++; } return [s, c]; };
  const out = { taken: [], days: [], gross: [], modes: { follow: 0, against: 0, aside: 0 } };
  const always = { follow: [], against: [] };
  for (let d = W; d < nDays; d++) {
    const [fs, fc] = sum(F, d - W, d, 0.0005), [as, ac] = sum(A, d - W, d, 0.0005);
    const fm = fc >= 100 ? fs / fc : -9, am = ac >= 100 ? as / ac : -9;
    let pick = null;
    if (fm >= am && fm > 0) pick = ["follow", F]; else if (am > fm && am > 0) pick = ["against", A];
    out.modes[pick ? pick[0] : "aside"]++;
    for (const i of F[d]) always.follow.push([i, d]);
    for (const i of A[d]) always.against.push([i, d]);
    if (pick) for (const i of pick[1][d]) { out.taken.push(i); out.days.push(d); }
  }
  return { out, always };
}
function line(label, idx, days, cf) {
  const r = (fee) => idx.map((i) => cf.net[fee][i]);
  const g = idx.map((i) => cf.gross[i]);
  const s = L.clusterStats(r(0.0005), days), m = L.clusterStats(r(0.0002), days);
  return { text: `${label.padEnd(30)} n=${String(idx.length).padStart(6)} gross ${fmt(L.mean(g))}  net.05% ${fmt(s.mean)} (t ${s.t.toFixed(1)})  net.02% ${fmt(m.mean)} (t ${m.t.toFixed(1)})`, p: s.p, t: s.t, mean: s.mean, meanMaker: m.mean };
}
console.log("Regime switching over 1500 days. A trade is taken only when its mode has a positive trailing net result at 0.05 percent fee.\n");
const results = [];
for (const id of CFG_IDS) {
  const cf = D.cfgs.find((c) => c.id === id);
  for (const W of WINDOWS) {
    const { out, always } = evalSwitch(cf, W);
    const all = line(`${id} W=${W} switching`, out.taken, out.days, cf);
    // the same rule split into the older years and the recent 700 days
    const split = (from, to) => { const ix = [], dy = []; out.taken.forEach((i, k) => { if (out.days[k] >= from && out.days[k] < to) { ix.push(i); dy.push(out.days[k]); } }); return line("", ix, dy, cf); };
    const older = split(0, recentStart - D.dMin), recent = split(recentStart - D.dMin, nDays);
    results.push({ id, W, all, older, recent, modes: out.modes });
    console.log(all.text + `   modes ${JSON.stringify(out.modes)}`);
    console.log(`${"".padEnd(30)} older years: n=${older.text.match(/n= *(\d+)/)[1]} net.05% ${fmt(older.mean)} maker ${fmt(older.meanMaker)}   recent 700 days: n=${recent.text.match(/n= *(\d+)/)[1]} net.05% ${fmt(recent.mean)} maker ${fmt(recent.meanMaker)}`);
    if (W === 90) {
      const a = line(`${id} always follow (W>=90)`, always.follow.map((x) => x[0]), always.follow.map((x) => x[1]), cf);
      const b = line(`${id} always against`, always.against.map((x) => x[0]), always.against.map((x) => x[1]), cf);
      console.log("   " + a.text + "\n   " + b.text);
    }
  }
}
const best = results.slice().sort((a, b) => b.all.t - a.all.t)[0];
console.log(`\nBest of ${results.length} switching variants by t-statistic: ${best.id} W=${best.W}, t ${best.all.t.toFixed(2)}, one-sided p ${best.all.p.toFixed(3)}, Bonferroni p ${Math.min(1, best.all.p * results.length).toFixed(3)}`);
console.log(`Variants with positive net at 0.05 percent: ${results.filter((r) => r.all.mean > 0).length} of ${results.length}; at 0.02 percent: ${results.filter((r) => r.all.meanMaker > 0).length} of ${results.length}.`);
