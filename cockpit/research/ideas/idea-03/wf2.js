// Phase 4 rounds 1 to 4 (docs/ideas/idea-03/rules.md, 2026-11-08 11:44): every bucket of the facts of context.js is a
// candidate skip for a path, chosen for each test year from 2022 only on the years before it (the losers hold the bucket
// at least 5 points more than the winners, on 30 losers or more), applied to the test year. The test years together,
// beside every trade of the same years.
//
// Run: node cockpit/research/ideas/idea-03/wf2.js <setup> [take]
//   take (rules.md 2026-11-08 11:47): the best bucket of each fact on the years before, 5 points above the path with 100
//   trades or more, is a take condition, the test year keeps the trades in any chosen bucket.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], TEST = ["2022", "2023", "2024", "2025", "2026"], GAP = 0.05, MIN_LOSERS = 30;
const FACTS = ["rsi1h", "rsi4h", "rsiVol", "volRel", "absorption", "turnLeg", "regime", "draw", "displacement", "body", "smt", "emas", "gap"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
function accounts(trades) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of trades.slice().sort((a, b) => a.fillAt - b.fillAt)) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; eq += t.R; dl += Math.min(0, t.R); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return `${p} passed, ${f} failed`;
}
const sum = (a) => (a.length ? `${a.length} trades (${Math.round(a.length / 4.85)} a year), ${(100 * mean(a.map((t) => (t.exit === "target" ? 1 : 0)))).toFixed(1)} percent, ${mean(a.map((t) => t.R)).toFixed(3)}R, ${accounts(a)}` : "no trades");

function main() {
  const setup = process.argv[2], mode = process.argv[3] || "skip", all = [];
  for (const s of SETS) {
    const dir = C.dataRoot(s), ctx = new Map(lines(path.join(dir, `context-${setup}.jsonl`)).map((x) => [`${x.coin}|${x.day}`, x]));
    for (const t of lines(path.join(dir, `play3-${setup}.jsonl`))) { const x = ctx.get(`${t.coin}|${t.day}`); if (x && (t.exit === "target" || t.exit === "stop")) all.push({ ...t, f: x }); }
  }
  // the candidate skips: every bucket of every fact
  const cands = [];
  for (const k of FACTS) for (const v of new Set(all.map((t) => t.f[k]).filter((v) => v != null))) cands.push([`${k} ${v}`, (t) => t.f[k] === v]);
  const kept = [], every = [];
  let better = 0;
  for (const Y of TEST) {
    const before = all.filter((t) => t.year < Y), L = before.filter((t) => t.exit === "stop"), W = before.filter((t) => t.exit === "target");
    let chosen, after;
    const test = all.filter((t) => t.year === Y);
    if (mode === "take") {
      const base = W.length / before.length;
      chosen = [];
      for (const k of FACTS) { const best = cands.filter(([n]) => n.startsWith(k + " ")).map(([n, f]) => { const s = before.filter(f); return { n, f, k: s.length, w: s.length ? s.filter((t) => t.exit === "target").length / s.length : 0 }; }).filter((r) => r.k >= 100).sort((a, b) => b.w - a.w)[0]; if (best && best.w - base >= GAP) chosen.push([best.n, best.f]); }
      after = test.filter((t) => chosen.some(([, f]) => f(t)));
    } else {
      chosen = L.length >= MIN_LOSERS ? cands.filter(([, f]) => L.filter(f).length / L.length - W.filter(f).length / W.length >= GAP) : [];
      after = test.filter((t) => !chosen.some(([, f]) => f(t)));
    }
    every.push(...test); kept.push(...after);
    const b = after.length && mean(after.map((t) => t.R)) > mean(test.map((t) => t.R)) && mean(after.map((t) => (t.exit === "target" ? 1 : 0))) > mean(test.map((t) => (t.exit === "target" ? 1 : 0)));
    if (b) better++;
    console.log(`${Y}: ${mode === "take" ? "take" : "skips"} ${chosen.length ? chosen.map(([n]) => n).join("; ") : "none"} | every ${sum(test)} | kept ${sum(after)}`);
  }
  console.log(`${setup} test years, every trade: ${sum(every)}`);
  console.log(`${setup} test years, the skips: ${sum(kept)} | better in ${better} of 5 years`);
  // the facts on their own over every year: the win rate inside each bucket against the rest
  const W = all.filter((t) => t.exit === "target").length / all.length;
  const rows = cands.map(([n, f]) => { const s = all.filter(f); return { n, k: s.length, w: s.length ? s.filter((t) => t.exit === "target").length / s.length : 0, R: mean(s.map((t) => t.R)) }; }).filter((r) => r.k >= 100).sort((a, b) => b.w - a.w);
  console.log(`  every year, ${all.length} trades, ${(100 * W).toFixed(1)} percent: the buckets from the best to the worst win rate`);
  for (const r of rows.slice(0, 5).concat(rows.slice(-4))) console.log(`    ${r.n}: ${r.k} trades, ${(100 * r.w).toFixed(1)} percent, ${r.R.toFixed(3)}R`);
}

if (require.main === module) main();
