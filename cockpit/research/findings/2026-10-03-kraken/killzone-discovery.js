#!/usr/bin/env node
// Steps 3 and 4 of the discovery protocol (docs/cockpit.md 0.10): the mixes of Nexus features that make the sweep then CHoCH trade
// of the killzones go our way. Discovery on the first half only, validation once on the second half.
//   node cockpit/research/findings/2026-10-03-kraken/killzone-discovery.js            iteration 1 (sweep then CHoCH)
//   LAB_MODE=break node ...killzone-discovery.js                                       iteration 2 (break and continue; stop "sweep" = the break candle)
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//   X1 The setups: every sweep then CHoCH of cockpit/data/lab/setups.json with a target (Q6). A base cell is a killzone (London,
//      NYAM, NYPM, or any) x a trigger timeframe (5m, 15m) x a stop model (sweep, leg). A mix is a base cell plus one, two or three
//      feature = value conditions from the context of Q2 and the optional features of Q8.
//   X2 Discovery uses only the trades of 2022-07-01 to 2024-07-01. A mix is a candidate when it has at least 60 trades there, an
//      average R after fees of at least +0.15, positive in both discovery years and both coin groups. Candidates are ranked by
//      average R (fewer features first at equal R, rounded to 0.01); the 10 best go to validation. Every mix tried is counted.
//   X3 Validation once on 2024-07-01 to 2026-07-01: a candidate is validated when its average R after fees is at least +0.10 in each
//      of the two validation years and both coin groups, and its pass rate on the Kraken rules (+10% before -6% static, the 1R day
//      stop, 1% risk, whole days resampled) is at least 50% on the validation trades.
//   X4 Validated mixes become A+ (the highest average R) and A (the others), written as plain rules. If none validates, the next
//      iteration is written in 0.10 before it runs.
"use strict";
const path = require("path"), fs = require("fs");
const H = require(path.join(__dirname, "..", "..", "lib", "harness.js"));
const B = require(path.join(__dirname, "..", "..", "..", "tools", "backtest.js"));

const STUDY = process.env.LAB_MODE === "break" ? "killzone-discovery-break" : "killzone-discovery", DATA = process.env.LAB_MODE === "break" ? "setups-break.json" : "setups.json";
H.register(STUDY, __filename, { source: "kraken", data: "cockpit/data/lab/setups.json" });
const setups = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "..", "data", "lab", DATA), "utf8"));
const COND = ["rsiDivergence", "rsiRoom", "volumeSpike", "srClear", "liqSwingTaken", "impulseStronger", "imbalanceFilled", "asiaTaken", "liquidityAtSetup", "pdSide", "firstHour"];
// the feature values of a setup (Q2 at the killzone's open and at the trade, Q8)
function features(s) {
  const f = {};
  for (const [k, v] of Object.entries(s.ctx)) if (k !== "dow") f[k] = String(v);
  f.swept = s.swept;
  for (const k of COND) f[k] = s.cond ? String(s.cond[k]) : "null";
  return f;
}
const rows = [];
for (const s of setups) for (const model of ["sweep", "leg"]) {
  const tr = s[model];
  if (!tr || tr.target === null || tr.R === undefined) continue;
  rows.push({ kz: s.kz, trigTf: s.trigTf, model, R: tr.R, window: s.window, group: s.group, coin: s.coin, knownAt: s.t, resolvedAt: s.t + tr.mins * 60000, exit: tr.exit, f: features(s) });
}
const disc = rows.filter((r) => r.window <= 1), val = rows.filter((r) => r.window >= 2);
const avg = (l) => (l.length ? l.reduce((a, x) => a + x, 0) / l.length : null);
const stat = (l) => ({ n: l.length, avgR: avg(l.map((r) => r.R)), y: [0, 1, 2, 3].map((w) => avg(l.filter((r) => r.window === w).map((r) => r.R))), g: ["A", "B"].map((g) => avg(l.filter((r) => r.group === g).map((r) => r.R))) });

// the base cells and the feature values seen
const cells = [];
for (const kz of ["London", "NYAM", "NYPM", "any"]) for (const trigTf of ["5m", "15m"]) for (const model of ["sweep", "leg"]) cells.push({ kz, trigTf, model });
const inCell = (c) => (r) => (c.kz === "any" || r.kz === c.kz) && r.trigTf === c.trigTf && r.model === c.model;
const values = {};
for (const r of disc) for (const [k, v] of Object.entries(r.f)) (values[k] ||= new Set()).add(v);
const atoms = [];
for (const [k, vs] of Object.entries(values)) for (const v of vs) atoms.push([k, v]);

let tried = 0;
const candidates = [], baseLines = [];
for (const c of cells) {
  const base = disc.filter(inCell(c)), bs = stat(base);
  baseLines.push(`${c.kz.padEnd(6)} ${c.trigTf.padEnd(3)} ${c.model.padEnd(5)} n ${String(bs.n).padStart(6)} avg ${bs.avgR === null ? "-" : bs.avgR.toFixed(3)}R`);
  // index the atoms per row for speed
  const idx = atoms.map(([k, v]) => base.filter((r) => r.f[k] === v));
  const ok = (l) => { if (l.length < 60) return null; const s = stat(l); return s.avgR >= 0.15 && s.y[0] > 0 && s.y[1] > 0 && s.g[0] > 0 && s.g[1] > 0 ? s : null; };
  const keep = (conds, l) => { tried++; const s = ok(l); if (s) candidates.push({ cell: c, conds, disc: s }); };
  const big = atoms.map((a, i) => i).filter((i) => idx[i].length >= 60);
  for (const i of big) keep([atoms[i]], idx[i]);
  for (let a = 0; a < big.length; a++) for (let b = a + 1; b < big.length; b++) {
    const [i, j] = [big[a], big[b]];
    if (atoms[i][0] === atoms[j][0]) continue;
    const set = new Set(idx[j]), l2 = idx[i].filter((r) => set.has(r));
    if (l2.length < 60) continue;
    keep([atoms[i], atoms[j]], l2);
    for (let d = b + 1; d < big.length; d++) {
      const k = big[d];
      if (atoms[k][0] === atoms[i][0] || atoms[k][0] === atoms[j][0]) continue;
      const set3 = new Set(idx[k]), l3 = l2.filter((r) => set3.has(r));
      if (l3.length >= 60) keep([atoms[i], atoms[j], atoms[k]], l3);
    }
  }
}
candidates.sort((a, b) => Math.round((b.disc.avgR - a.disc.avgR) * 100) - Math.round((a.disc.avgR - b.disc.avgR) * 100) || a.conds.length - b.conds.length || b.disc.avgR - a.disc.avgR);
// one per distinct trade set: drop a candidate whose trades are the same as a better one's (a redundant condition)
const top = [], seen = new Set();
for (const cd of candidates) {
  const key = disc.filter((r) => inCell(cd.cell)(r) && cd.conds.every(([k, v]) => r.f[k] === v)).map((r) => r.knownAt + r.coin).join("|");
  if (seen.has(key)) continue; seen.add(key); top.push(cd);
  if (top.length === 10) break;
}

const rnd = H.rng(2040), lines = ["Killzone discovery (0.10, rules X1 to X4), Kraken 15 coins. The sweep then CHoCH trade, same-day exit, target a Nexus level at 1.5R or more within 1 Daily ATR, fees in R.", "", "Base cells, discovery half (2022-07 to 2024-07):", ...baseLines, "", `Mixes tried: ${tried}. Candidates (X2): ${candidates.length}. The 10 best, validated once on 2024-07 to 2026-07 (X3):`, ""];
const results = [];
for (const cd of top) {
  const match = (r) => inCell(cd.cell)(r) && cd.conds.every(([k, v]) => r.f[k] === v);
  const vl = val.filter(match), vs = stat(vl), acc = B.account(vl.map((r) => Object.assign({}, r))), pr = B.passRate(acc, rnd);
  const validated = vs.n > 0 && vs.y[2] >= 0.1 && vs.y[3] >= 0.1 && vs.g[0] >= 0.1 && vs.g[1] >= 0.1 && pr && pr.passRate >= 0.5;
  const name = `${cd.cell.kz} ${cd.cell.trigTf} stop ${cd.cell.model} | ${cd.conds.map(([k, v]) => `${k}=${v}`).join(" & ")}`;
  results.push({ name, disc: cd.disc, val: vs, pass: pr, validated });
  const f = (x) => (x === null || x === undefined ? "  -  " : (x >= 0 ? "+" : "") + x.toFixed(2));
  lines.push(`${validated ? "VALIDATED " : "          "}${name}`);
  lines.push(`    discovery n ${cd.disc.n} avg ${f(cd.disc.avgR)} years ${f(cd.disc.y[0])} ${f(cd.disc.y[1])} groups ${f(cd.disc.g[0])} ${f(cd.disc.g[1])} | validation n ${vs.n} avg ${f(vs.avgR)} years ${f(vs.y[2])} ${f(vs.y[3])} groups ${f(vs.g[0])} ${f(vs.g[1])} pass ${pr ? (pr.passRate * 100).toFixed(0) + "%" : "-"}`);
}
const text = lines.join("\n");
console.log(text);
fs.writeFileSync(path.join(__dirname, "killzone-discovery.output.txt"), text + "\n");
fs.writeFileSync(path.join(__dirname, `${STUDY}.json`), JSON.stringify({ tried, candidates: candidates.length, results }, null, 1));
H.record(STUDY, { tried, candidates: candidates.length, validated: results.filter((r) => r.validated).map((r) => r.name) });
