// Phase 8 round 13 on the strict player (docs/ideas/idea-01/rules.md, 2026-11-08 18:08): the fake move family K1-* played by
// play3.py. Each setup and the book of the four entries (one trade per coin and day, the first to fill), the honest years
// apart, accounts in real order at 1 and 0.5 percent, the share closed within 5 minutes.
//
// Run: node cockpit/research/ideas/idea-01/k1strict.js
//   Writes docs/ideas/idea-01/round-p8-13-strict.md and play3-K1BOOK-<target>.jsonl in each set
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], TAGS = ["5c", "15c", "5b", "15b"], MIN = 60000;
const NAMES = { "5c": "the first 5m close beyond", "15c": "the first 15m close beyond", "5b": "the first 5m break", "15b": "the first 15m break" };
const PERIODS = [["the honest years (2019 to 2021, Nov 2025 to Nov 2026)", (t) => t.day < "2022-01-01" || t.day >= "2025-11-07", 4], ["2022 to Nov 2025", (t) => t.day >= "2022-01-01" && t.day < "2025-11-07", 3.85], ["every year", () => true, 7.85]];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });

function accounts(tr, risk) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of tr.slice().sort((a, b) => a.fillAt - b.fillAt)) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; const r = t.R * risk; eq += r; dl += Math.min(0, r); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return `${p} passed, ${f} failed`;
}
const row = (name, tr, yrs) => { const n = tr.length, w = tr.filter((t) => t.exit === "target").length, R = tr.reduce((s, t) => s + t.R, 0), fast = tr.filter((t) => t.exitAt && t.fillAt && t.exitAt - t.fillAt <= 5 * MIN).length; return `| ${name} | ${n} | ${Math.round(n / yrs)} | ${n ? ((100 * w) / n).toFixed(1) : ""} | ${n ? (R / n >= 0 ? "+" : "") + (R / n).toFixed(3) : ""} | ${accounts(tr, 1)} | ${accounts(tr, 0.5)} | ${n ? ((100 * fast) / n).toFixed(0) : ""} percent |`; };

function main() {
  const L = ["# Idea 1, round 13 on the strict player: the fake move family", "", "Written by `node cockpit/research/ideas/idea-01/k1strict.js` (rules.md 2026-11-08 18:08). play3.py (play_strict): C5's story, skips and stop on the four continuation moments.", ""];
  const head = "| Setup | Trades | A year | Win rate | R a trade | Accounts at 1 percent | At 0.5 percent | Closed within 5 min |\n|---|---|---|---|---|---|---|---|";
  for (const tg of ["1.2", "1.5"]) {
    const by = {}, one = new Map();
    for (const s of SETS) for (const tag of TAGS) for (const t of lines(path.join(C.dataRoot(s), `play3-K1-${tag}-${tg}.jsonl`))) {
      if (t.exit !== "target" && t.exit !== "stop") continue;
      (by[tag] = by[tag] || []).push({ ...t, set: s });
      const k = `${t.coin}|${t.day}`;
      if (!one.has(k) || t.fillAt < one.get(k).fillAt) one.set(k, { ...t, set: s, entry_tag: tag });
    }
    const book = [...one.values()];
    for (const s of SETS) fs.writeFileSync(path.join(C.dataRoot(s), `play3-K1BOOK-${tg}.jsonl`), book.filter((t) => t.set === s).map(({ set, ...t }) => JSON.stringify({ ...t, setup: `K1BOOK-${tg}` })).join("\n") + "\n");
    for (const [lab, keep, yrs] of PERIODS) {
      L.push(`## ${tg}R, ${lab}`, "", head);
      for (const tag of TAGS) L.push(row(NAMES[tag], (by[tag] || []).filter(keep), yrs));
      L.push(row("**the book of the four, one trade per coin and day**", book.filter(keep), yrs), "");
    }
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-13-strict.md"), L.join("\n") + "\n");
  console.log(L.join("\n"));
}

if (require.main === module) main();
