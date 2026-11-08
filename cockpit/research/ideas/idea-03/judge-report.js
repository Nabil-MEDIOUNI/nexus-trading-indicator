// The report of idea 3's phase 2 judge (docs/ideas/idea-03/rules.md, 2026-11-08 08:42): the four reversal finalists from
// judge.py on each set read so far, with the trades, the trades a year, the win rate, the R a trade on play_strict, the
// random entry, the years, the coins and the share of prop accounts passed (engine/prop-math.js, the rules of step 4).
//
// Run: node cockpit/research/ideas/idea-03/judge-report.js
//   Writes docs/ideas/idea-03/judge.md.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");
const PM = require("../../../engine/prop-math.js");

const SEED = 20261108, BREAK_EVEN = 1 / 2.2;
const ACCOUNT = { targetPct: 10, maxDrawdownPct: 6, dailyLossPct: 1, riskPct: 1, drawdownType: "static" };
const NAMES = { F1: "the 15m within 60 minutes, at most 1 other coin", F2: "the 15m within 60 minutes, no other coin", F3: "F1 and the touch in London's first hour", F4: "the 15m within 45 minutes, at most 1 other coin" };
const SETS = { learning: "the search years, 2022 to 6 Nov 2025", sealed: "the year read in step 7, 7 Nov 2025 to 7 Nov 2026", unseen: "the unseen years, 2019 to 2021" };
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const pc = (x) => (x == null ? "" : `${Math.round(x * 1000) / 10}`);
const r3 = (x) => (x == null ? "" : `${Math.round(x * 1000) / 1000}`);

// The accounts in real order (the trader asked for a count, 2026-11-08): the trades in time order, one account at a time.
// Each trade moves the account by its R times 1 percent. After a day's losses reach 1 percent the rest of that Berlin day
// is not traded. An account passes at +10 percent and fails at -6 percent of its start, and the next account starts with
// the next trade. The last account is still open at the end.
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
function accountsInOrder(trades) {
  let eq = 0, day = null, dayLoss = 0, passed = 0, failed = 0, n = 0;
  const toPass = [];
  for (const t of trades) {
    const d = berlinDay(t.closeAt);
    if (d !== day) { day = d; dayLoss = 0; }
    if (dayLoss <= -ACCOUNT.dailyLossPct) continue;
    const r = t.R * ACCOUNT.riskPct;
    eq += r; dayLoss += Math.min(0, r); n++;
    if (eq >= ACCOUNT.targetPct) { passed++; toPass.push(n); eq = 0; n = 0; }
    else if (eq <= -ACCOUNT.maxDrawdownPct) { failed++; eq = 0; n = 0; }
  }
  return { passed, failed, openAt: Math.round(eq * 10) / 10, tradesToPass: toPass.length ? Math.round(toPass.reduce((s, x) => s + x, 0) / toPass.length) : null };
}

function main() {
  const L = ["# Idea 3, phase 2: the judge of the reversal finalists", "", "Written by `node cockpit/research/ideas/idea-03/judge-report.js` on the trades of `python cockpit/research/ideas/idea-03/judge.py <set>`, the Cockpit's strict player. Each finalist: a market at the 15m close, the stop at half the distance to the sweep's extreme, 1.2R (break even 45.5 percent). The rules are in `rules.md` 2026-11-08 08:42.", ""];
  const all = {};
  for (const [set, label] of Object.entries(SETS)) {
    const f = path.join(C.dataRoot(set), "judge-trades.jsonl");
    if (!fs.existsSync(f)) continue;
    const span = (Date.parse(C.SETS[set].to) - Date.parse(C.SETS[set].from)) / (365.25 * 86400000);
    const trades = fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((t) => t.exit === "target" || t.exit === "stop");
    L.push(`## ${label}`, "", "| Finalist | Trades | A year | Win rate | R a trade | Random entry | Accounts in real order | Pass chance (2,000 shuffles) | By year (win rate) |", "|---|---|---|---|---|---|---|---|---|");
    all[set] = {};
    for (const F of Object.keys(NAMES)) {
      const s = trades.filter((t) => t.finalists.includes(F)).sort((a, b) => a.closeAt - b.closeAt);
      if (!s.length) continue;
      const win = mean(s.map((t) => (t.exit === "target" ? 1 : 0))), R = mean(s.map((t) => t.R)), rnd = mean(s.filter((t) => t.base != null).map((t) => t.base));
      const acc = PM.simulate({ sample: s.map((t) => t.R), rules: ACCOUNT, runs: 2000, seed: SEED, order: "bootstrap" });
      const years = {}; for (const t of s) (years[t.year] = years[t.year] || []).push(t.exit === "target" ? 1 : 0);
      const holds = win > BREAK_EVEN && R > 0 && R > rnd && Object.values(years).filter((y) => mean(y) > BREAK_EVEN).length >= Math.min(2, Object.keys(years).length) && s.length >= 30;
      const seq = accountsInOrder(s);
      all[set][F] = { n: s.length, win, R, rnd, pass: acc.passRate, holds, accounts: seq };
      L.push(`| ${F}: ${NAMES[F]} | ${s.length} | ${Math.round(s.length / span)} | ${pc(win)} | ${r3(R)} | ${r3(rnd)} | ${seq.passed} passed, ${seq.failed} failed, the last at ${seq.openAt} percent${seq.tradesToPass ? `, ${seq.tradesToPass} trades to a pass` : ""} | ${pc(acc.passRate)} percent | ${Object.keys(years).sort().map((y) => `${y} ${pc(mean(years[y]))} (${years[y].length})`).join(", ")} |`);
    }
    L.push("");
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-03/judge.md"), L.join("\n") + "\n");
  console.log(JSON.stringify(all, (k, v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v)));
}

if (require.main === module) main();
