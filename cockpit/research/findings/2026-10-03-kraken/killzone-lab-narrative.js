#!/usr/bin/env node
// The killzone lab, strategy N: the narrative zone trade of the trader's transcript ("Why most traders stay broke"): Daily bias,
// a 4H demand or supply zone, price back in it, a low-timeframe CHoCH with the bias inside a killzone, the stop beyond the zone,
// the target the opposite 4H swing point. Same engine, account, baselines and pass rate as cockpit/tools/backtest.js; the
// conditions are recorded on every trade for a later, separately registered filter study.
//   node cockpit/research/findings/2026-10-03-kraken/killzone-lab-narrative.js
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//   N1 The same bar as K1 and K2 (D35): average R after fees positive in all 4 yearly windows and both coin groups, at least
//      0.10R above both baselines (random killzone moment, other direction), and a simulated pass rate of at least 50%.
//   N2 Two variants only (5m and 15m trigger), counted with the 6 of the base study and the 122 filter comparisons: a variant that
//      passes N1 is a finalist for the hold-out, nothing more.
//   N3 Any other pattern (per killzone, per coin, per target distance) is a hypothesis, written down and counted, never a rule.
"use strict";
const path = require("path"), fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const H = require(path.join(__dirname, "..", "..", "lib", "harness.js"));
const B = require(path.join(__dirname, "..", "..", "..", "tools", "backtest.js"));

const STUDY = "killzone-lab-narrative", ST = ["N"];
const VARIANTS = []; for (const st of ST) for (const trigTf of ["5m", "15m"]) VARIANTS.push({ key: `${st}-${trigTf}`, st, trigTf });
H.register(STUDY, __filename, { source: "kraken", period: "2022-07-01..2026-07-01", variants: VARIANTS.map((v) => v.key) });
const db = new DatabaseSync(H.HISTORY, { readOnly: true }), rnd = H.rng(2032);
let all = [];
for (const coin of H.COINS) { const t0 = Date.now(), r = B.runCoin(db, coin, rnd, true, VARIANTS); all = all.concat(r.trades); console.log(`${coin}: ${r.trades.length} trades (${((Date.now() - t0) / 1000).toFixed(0)} s)`); }

const f = (x, d = 2) => (x === null || x === undefined ? "  -  " : (x >= 0 ? "+" : "") + x.toFixed(d));
const lines = [`Killzone lab, strategy N (the narrative zone trade), Kraken 15 coins, 2022-07-01 to 2026-07-01. Average R after fees.`, ""], results = {};
for (const v of VARIANTS) {
  const acc = B.account(all.filter((t) => t.variant === v.key)), s = B.summary(acc, rnd), ver = B.verdict(s);
  const fee = acc.map((t) => (0.001 * t.entry) / Math.abs(t.entry - t.stop));
  results[v.key] = Object.assign(s, { verdict: ver, feeR: B.avg(fee), grossR: B.avg(acc.map((t, i) => t.R + fee[i])) });
  lines.push(`${v.key.padEnd(6)} n ${String(s.n).padStart(5)}  win ${((s.winRate || 0) * 100).toFixed(0)}%  avg ${f(s.avgR)}R (before fees ${f(results[v.key].grossR)}, fee ${f(results[v.key].feeR)})  total ${f(s.totalR, 0)}R  maxDD ${f(s.maxDrawdownR, 0)}R  streak ${s.longestLosingStreak} | years ${s.windows.map((w) => f(w.avgR)).join(" ")} | groups A ${f(s.groups.A.avgR)} B ${f(s.groups.B.avgR)} | random ${f(s.baseline.randomMomentR)} other way ${f(s.baseline.otherDirectionR)} | London ${f(s.killzones.London.avgR)} NYAM ${f(s.killzones.NYAM.avgR)} NYPM ${f(s.killzones.NYPM.avgR)} | pass ${s.prop ? (s.prop.passRate * 100).toFixed(0) + "%" : "-"}  => ${ver.finalist ? "FINALIST" : "no"}`);
}
const text = lines.join("\n");
console.log("\n" + text);
fs.writeFileSync(path.join(__dirname, `${STUDY}.output.txt`), text + "\n");
fs.writeFileSync(path.join(__dirname, `${STUDY}.json`), JSON.stringify(results, null, 1));
fs.mkdirSync(path.join(__dirname, "..", "..", "..", "data", "lab"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "..", "..", "..", "data", "lab", `${STUDY}-trades.json`), JSON.stringify(all));
H.record(STUDY, Object.fromEntries(Object.entries(results).map(([k, s]) => [k, { n: s.n, avgR: s.avgR, grossR: s.grossR, verdict: s.verdict, passRate: s.prop && s.prop.passRate }])));
