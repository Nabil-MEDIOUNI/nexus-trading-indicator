#!/usr/bin/env node
// Iteration 3 (docs/cockpit.md 0.10, written and committed before this ran): the high profile sweep then CHoCH setups, measured on
// every window and coin group against the baseline, and the Playbook's review sample of 20 winners and 20 losers.
//   node --max-old-space-size=4096 cockpit/research/findings/2026-10-04-iteration3/high-profile.js
// Writes results.json and review-sample.json beside this file (the Playbook imports the sample: server/lab_store.py import).
"use strict";
const fs = require("fs"), path = require("path");
const DATA = path.join(__dirname, "..", "..", "..", "data", "lab", "setups.json"), OUT = __dirname;

const REAL = new Set(["Asia", "prevKZ", "session", "PD", "P4H", "PW"]);
const h5 = (x) => x.sweep && x.sweep.target != null && x.sweep.plannedR >= 1.5 && x.ctx.stopPct !== ">1";
const H = {
  H1: (x) => x.ctx.d === "with" && x.ctx.h4 === "with" && x.ctx.h1 === "with",
  H2: (x) => REAL.has(x.swept) || (x.swept === "swing" && /^(1h|4h) /i.test(x.sweptName)),
  H3: (x) => x.ctx.zone4h === "discount",
  H4: (x) => x.ctx.poi === "1h" || x.ctx.poi === "4h",
  H5: h5,
};
const high = (x) => Object.values(H).every((f) => f(x));

function stats(list) {
  const n = list.length, wins = list.filter((x) => x.sweep.R > 0).length, sum = list.reduce((a, x) => a + x.sweep.R, 0);
  return { n, wins, winRate: n ? +(wins / n).toFixed(3) : null, avgR: n ? +(sum / n).toFixed(3) : null, totalR: +sum.toFixed(1) };
}
function split(list) {
  const out = { all: stats(list), windows: {}, groups: {} };
  for (const w of [0, 1, 2, 3]) out.windows[w] = stats(list.filter((x) => x.window === w));
  for (const g of ["A", "B"]) out.groups[g] = stats(list.filter((x) => x.group === g));
  return out;
}

const all = JSON.parse(fs.readFileSync(DATA, "utf8"));
const base = all.filter(h5), hp = all.filter(high);
const res = { ranAt: new Date().toISOString(), rules: "docs/cockpit.md 0.10 iteration 3", setups: all.length, baseline: split(base), highProfile: split(hp), steps: {} };
// how many each rule keeps, one after the other (for the trader's picture, not a search)
let keep = base;
for (const [k, f] of Object.entries(H)) { keep = keep.filter(f); res.steps[k] = keep.length; }
// the decision rule, as written before the run
const w = res.highProfile.windows, b = res.baseline.windows;
const positiveWindows = [0, 1, 2, 3].filter((k) => w[k].n && w[k].avgR > 0).length;
const bothGroups = ["A", "B"].every((g) => res.highProfile.groups[g].n && res.highProfile.groups[g].avgR > 0);
const beatsBase = [0, 1, 2, 3].every((k) => w[k].n && w[k].avgR > b[k].avgR);
res.verdict = { positiveWindows, bothGroups, beatsBaselineEveryWindow: beatsBase, edgeCandidate: positiveWindows >= 3 && bothGroups && beatsBase };

// the review sample: 20 winners and 20 losers, seed 7, at most 4 per coin and 14 per killzone, across the windows
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
function pick(list, n) {
  const pool = list.slice(), out = [], perCoin = {}, perKz = {};
  // round robin over the windows so every year is in the sample
  const byWin = [0, 1, 2, 3].map((k) => pool.filter((x) => x.window === k));
  let guard = 0;
  while (out.length < n && guard++ < 100000) {
    const ws = byWin[out.length % 4];
    if (!ws.length) { if (byWin.every((a) => !a.length)) break; continue; }
    const i = Math.floor(rnd() * ws.length), x = ws.splice(i, 1)[0];
    if ((perCoin[x.coin] || 0) >= 4 || (perKz[x.kz] || 0) >= 14) continue;
    perCoin[x.coin] = (perCoin[x.coin] || 0) + 1; perKz[x.kz] = (perKz[x.kz] || 0) + 1; out.push(x);
  }
  return out;
}
const winners = pick(hp.filter((x) => x.sweep.R > 0), 20), losers = pick(hp.filter((x) => x.sweep.R < 0), 20);
const TITLE = "High profile sweep (iteration 3)";
const sample = [...winners, ...losers].sort((a, b) => a.t - b.t).map((x) => ({
  id: `hp|${x.coin}|${x.trigTf}|${x.t}`, set: "sweep", setTitle: TITLE, coin: x.coin, kz: x.kz, trigTf: x.trigTf, t: x.t, side: x.dir,
  entry: x.entry, stop: x.sweep.stop, target: x.sweep.target, targetName: x.sweep.targetName, plannedR: x.sweep.plannedR,
  outcome: { R: x.sweep.R, exit: x.sweep.exit, mins: x.sweep.mins }, level: x.sweptName, levelKind: x.swept, sweepAt: x.sweepAt, ctx: x.ctx,
}));
res.sample = { winners: winners.length, losers: losers.length, coins: [...new Set(sample.map((x) => x.coin))].length, minPlannedR: Math.min(...sample.map((x) => x.plannedR)) };
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(res, null, 1));
fs.writeFileSync(path.join(OUT, "review-sample.json"), JSON.stringify({ madeAt: res.ranAt, title: TITLE, setups: sample }, null, 1));
console.log(JSON.stringify({ steps: res.steps, baseline: res.baseline.all, highProfile: res.highProfile.all, windows: res.highProfile.windows, groups: res.highProfile.groups, baseWindows: res.baseline.windows, verdict: res.verdict, sample: res.sample }, null, 1));
