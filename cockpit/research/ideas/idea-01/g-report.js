// The strict confirm and the old years of the G finalists (docs/ideas/idea-01/rules.md, 2026-11-08 09:10): the trades of
// judge.py <set> G, year by year, the win rate against the break even, the R a trade on play_strict, the random entry,
// and the accounts in real order (1 percent risk, the day stop at 1 percent, +10 percent passes, -6 percent fails).
//
// Run: node cockpit/research/ideas/idea-01/g-report.js
//   Writes docs/ideas/idea-01/judge-g.md.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const GROUP = process.argv[2] || "G";
const ALL_NAMES = { C: { C1: "continuation, a fake move first, the first 5m close, stop 125 percent of the far side, 2R", C2: "the same, 1.5R" }, H: { H1: "stop 50 percent, 2R, the 15m RSI under 60 on the push's side", H2: "stop 50 percent, 2.5R" }, G: { G1: "stop 50 percent, 2R, any coins", G2: "stop 60 percent, 1.5R, any coins", G3: "stop 50 percent, 1.2R, at most 2 other coins", G4: "stop 50 percent, 2R, at most 1 other coin" } };
const NAMES = ALL_NAMES[GROUP];
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const pc = (x) => (x == null ? "" : `${Math.round(x * 1000) / 10}`);
const r3 = (x) => (x == null ? "" : `${Math.round(x * 1000) / 1000}`);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
function accountsInOrder(seq) {
  let eq = 0, day = null, dayLoss = 0, passed = 0, failed = 0;
  for (const t of seq) { const d = berlinDay(t.closeAt); if (d !== day) { day = d; dayLoss = 0; } if (dayLoss <= -1) continue; eq += t.R; dayLoss += Math.min(0, t.R); if (eq >= 10) { passed++; eq = 0; } else if (eq <= -6) { failed++; eq = 0; } }
  return { passed, failed, open: Math.round(eq * 10) / 10 };
}
function read(sets) {
  const out = [];
  for (const s of sets) { const f = path.join(C.dataRoot(s), `judge-${GROUP}-trades.jsonl`); if (fs.existsSync(f)) for (const l of fs.readFileSync(f, "utf8").split("\n")) if (l.trim()) { const t = JSON.parse(l); if (t.exit === "target" || t.exit === "stop") out.push(t); } }
  return out.sort((a, b) => a.closeAt - b.closeAt);
}
function table(L, trades, years, label) {
  L.push(`## ${label}`, "", `| Finalist | Trades | Win rate | Break even | R a trade | Random entry | Years won | Accounts passed, failed | Win rate by year ${years[0]} to ${years[years.length - 1]} |`, "|---|---|---|---|---|---|---|---|---|");
  const res = {};
  for (const F of Object.keys(NAMES)) {
    const s = trades.filter((t) => t.finalists.includes(F)); if (!s.length) continue;
    const be = 1 / (1 + s[0].targetR), win = mean(s.map((t) => (t.exit === "target" ? 1 : 0))), R = mean(s.map((t) => t.R)), rnd = mean(s.filter((t) => t.base != null).map((t) => t.base));
    const by = years.map((y) => { const q = s.filter((t) => t.year === y); return { y, n: q.length, win: q.length ? mean(q.map((t) => (t.exit === "target" ? 1 : 0))) : null }; });
    const won = by.filter((b) => b.n && b.win > be).length, acc = accountsInOrder(s);
    res[F] = { n: s.length, win, be, R, rnd, won, acc };
    L.push(`| ${F}: ${NAMES[F]} | ${s.length} | ${pc(win)} | ${pc(be)} | ${r3(R)} | ${r3(rnd)} | ${won} of ${by.filter((b) => b.n).length} | ${acc.passed}, ${acc.failed} | ${by.map((b) => (b.n ? `${pc(b.win)} (${b.n})` : "")).join(", ")} |`);
  }
  L.push("");
  return res;
}

function main() {
  const L = [`# Idea 1, phase 2: the ${GROUP} finalists on the strict player`, "", "Written by `node cockpit/research/ideas/idea-01/g-report.js` on `python cockpit/research/ideas/idea-01/judge.py <set> ${GROUP}`. Each: the 15m change of character within 60 minutes of the touch, a market at its close. The rules are in `rules.md` 2026-11-08 09:10.", ""];
  const all = table(L, read(["unseen", "learning", "sealed"]), ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"], "2019 to 7 November 2026, the strict confirm");
  const oldPath = path.join(C.dataRoot("old"), `judge-${GROUP}-trades.jsonl`);
  let old = null;
  if (fs.existsSync(oldPath)) old = table(L, read(["old"]), ["2013", "2014", "2015", "2016", "2017", "2018"], "The old years, 2013 to 2018, read once");
  fs.writeFileSync(path.join(__dirname, `../../../../docs/ideas/idea-01/judge-${GROUP.toLowerCase()}.md`), L.join("\n") + "\n");
  console.log(JSON.stringify({ all, old }, (k, v) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v)));
}

if (require.main === module) main();
