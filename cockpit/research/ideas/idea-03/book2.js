// Phase 7 items 5 and 6 (docs/ideas/idea-03/rules.md, 2026-11-08 13:21) on the book BOOKR: each coin on its own (the
// categories that hold on each coin, chosen walk-forward: a coin kept for a test year when on the years before it the
// book's trades on that coin had an R a trade above 0 on 20 trades or more), and the risk per category (1 percent on the
// categories whose R a trade on the years before is above the book's, 0.5 percent on the others) against 1 percent on all.
//
// Run: node cockpit/research/ideas/idea-03/book2.js
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], TEST = ["2022", "2023", "2024", "2025", "2026"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
function accounts(tr, riskOf) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of tr.slice().sort((a, b) => a.fillAt - b.fillAt)) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; const r = t.R * riskOf(t); eq += r; dl += Math.min(0, r); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return `${p} passed, ${f} failed`;
}
const sum = (a) => `${a.length} trades (${Math.round(a.length / 4.85)} a year), ${(100 * mean(a.map((t) => (t.exit === "target" ? 1 : 0)))).toFixed(1)} percent, ${mean(a.map((t) => t.R)).toFixed(3)}R, at 1 percent ${accounts(a, () => 1)}`;

function main() {
  const all = []; for (const s of SETS) all.push(...lines(path.join(C.dataRoot(s), "play3-BOOKR.jsonl")));
  const test = all.filter((t) => t.year >= "2022");
  console.log(`the book, test years: ${sum(test)}`);
  // 5. each coin on its own
  const byCoin = {}; for (const t of all) (byCoin[t.coin] = byCoin[t.coin] || []).push(t);
  for (const [c, v] of Object.entries(byCoin).sort()) console.log(`  ${c}: ${v.length} trades, ${(100 * mean(v.map((t) => (t.exit === "target" ? 1 : 0)))).toFixed(1)} percent, ${mean(v.map((t) => t.R)).toFixed(3)}R`);
  const kept = [];
  for (const Y of TEST) {
    const before = all.filter((t) => t.year < Y), coins = Object.keys(byCoin).filter((c) => { const s = before.filter((t) => t.coin === c); return s.length >= 20 && mean(s.map((t) => t.R)) > 0; });
    const take = all.filter((t) => t.year === Y && coins.includes(t.coin)); kept.push(...take);
    console.log(`  ${Y}: coins kept ${coins.join(" ")} | ${take.length} trades`);
  }
  console.log(`5. the coins chosen walk-forward, test years: ${sum(kept)}`);
  // 6. the risk per category, chosen walk-forward
  const riskBy = {};
  for (const Y of TEST) { const before = all.filter((t) => t.year < Y), base = mean(before.map((t) => t.R)); riskBy[Y] = {}; for (const cat of new Set(all.map((t) => t.cat))) { const s = before.filter((t) => t.cat === cat); riskBy[Y][cat] = s.length >= 30 && mean(s.map((t) => t.R)) > base ? 1 : 0.5; } }
  console.log(`6. the risk per category, test years: at 1 percent on all ${accounts(test, () => 1)}, by category ${accounts(test, (t) => riskBy[t.year][t.cat])} | ${JSON.stringify(riskBy["2026"])}`);
}

if (require.main === module) main();
