#!/usr/bin/env node
// The killzone lab, every feature as a filter (docs/cockpit.md 0.9, D36, plan 8.4): the base trades of strategies A to C (the same
// run as cockpit/tools/backtest.js) with every condition of engine/conditions.js recorded at the trade's moment, then each variant
// compared with and without each condition on the same trades.
//   node cockpit/research/findings/2026-10-03-kraken/killzone-lab-conditions.js
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//   F1 A condition helps a variant when the trades where it holds have an average R at least 0.10R above the variant's own
//      average, positive in all 4 yearly windows and in both coin groups, with at least 30 trades in each window.
//   F2 A condition hurts a variant when the trades where it holds are at least 0.10R below the variant's average in at least 3
//      of the 4 windows.
//   F3 Every comparison is counted (variants x conditions). With that many comparisons some pass by chance: a condition that
//      helps (F1) is a hypothesis to be confirmed on the hold-out, never a rule on its own.
"use strict";
const path = require("path"), fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const H = require(path.join(__dirname, "..", "..", "lib", "harness.js"));
const B = require(path.join(__dirname, "..", "..", "..", "tools", "backtest.js"));
const K = require(path.join(__dirname, "..", "..", "..", "engine", "conditions.js"));

H.register("killzone-lab-conditions", __filename, { source: "kraken", period: "2022-07-01..2026-07-01", conditions: Object.keys(K.CONDITIONS) });
const db = new DatabaseSync(H.HISTORY, { readOnly: true }), rnd = H.rng(2031);
let all = [];
for (const coin of H.COINS) { const t0 = Date.now(), r = B.runCoin(db, coin, rnd, true); all = all.concat(r.trades); console.log(`${coin}: ${r.trades.length} trades (${((Date.now() - t0) / 1000).toFixed(0)} s)`); }

const f = (x) => (x === null || x === undefined ? "  -  " : (x >= 0 ? "+" : "") + x.toFixed(2));
const lines = ["Killzone lab, each feature as a filter on strategies A to C, Kraken 15 coins, 2022-07-01 to 2026-07-01. Average R after fees of the trades where the condition holds, against the variant's own average.", ""];
const results = {};
let comparisons = 0;
for (const v of B.VARIANTS) {
  const base = B.account(all.filter((t) => t.variant === v.key)), baseR = B.avg(base.map((t) => t.R));
  lines.push(`${v.key}: ${base.length} trades, average ${f(baseR)}R`);
  results[v.key] = { n: base.length, avgR: baseR, conditions: {} };
  for (const [name, d] of Object.entries(K.CONDITIONS)) {
    const yes = base.filter((t) => t.cond && t.cond[name] === true), no = base.filter((t) => t.cond && t.cond[name] === false);
    if (yes.length < 20) continue;
    comparisons++;
    const win = [0, 1, 2, 3].map((w) => { const l = yes.filter((t) => t.window === w); return { n: l.length, avgR: B.avg(l.map((t) => t.R)) }; });
    const grp = ["A", "B"].map((g) => B.avg(yes.filter((t) => t.group === g).map((t) => t.R)));
    const yesR = B.avg(yes.map((t) => t.R)), noR = B.avg(no.map((t) => t.R));
    const baseWin = [0, 1, 2, 3].map((w) => B.avg(base.filter((t) => t.window === w).map((t) => t.R)));
    const helps = yesR - baseR >= 0.1 && win.every((w) => w.n >= 30 && w.avgR > 0) && grp.every((x) => x > 0);
    const hurts = win.filter((w, i) => w.avgR !== null && baseWin[i] !== null && w.avgR <= baseWin[i] - 0.1).length >= 3;
    results[v.key].conditions[name] = { n: yes.length, avgR: yesR, notR: noR, windows: win, groups: grp, helps, hurts };
    lines.push(`  ${name.padEnd(17)} with n ${String(yes.length).padStart(5)} ${f(yesR)}R | without ${String(no.length).padStart(5)} ${f(noR)}R | years ${win.map((w) => f(w.avgR)).join(" ")} | groups ${grp.map(f).join(" ")}${helps ? "  HELPS (F1)" : ""}${hurts ? "  HURTS (F2)" : ""}`);
  }
}
lines.push("", `Comparisons counted (F3): ${comparisons}.`);
const text = lines.join("\n");
console.log("\n" + text);
fs.writeFileSync(path.join(__dirname, "killzone-lab-conditions.output.txt"), text + "\n");
fs.writeFileSync(path.join(__dirname, "killzone-lab-conditions.json"), JSON.stringify(results, null, 1));
H.record("killzone-lab-conditions", { comparisons, helps: Object.fromEntries(Object.entries(results).map(([k, r]) => [k, Object.entries(r.conditions).filter(([, c]) => c.helps).map(([n]) => n)])) });
