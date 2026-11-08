// Phase 6 step 4 (docs/ideas/idea-01/rules.md, 2026-11-08 12:40): the book of idea 1, every category that held, one
// trade per coin and day (the first to fill), on play_strict, 2019 to 2026 and the test years 2022 to 2026, with the
// scoreboard's measures. Two books: one built for R (2R and the level targets), one for the win rate (1R and 1.5R).
//
// Run: node cockpit/research/ideas/idea-01/book.js
//   Writes play3-BOOKR.jsonl and play3-BOOKW.jsonl in each set for the scoreboard.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
function accounts(tr, risk) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of tr) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; const r = t.R * risk; eq += r; dl += Math.min(0, r); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return `${p} passed, ${f} failed`;
}
function read(set, setup, keep) { return lines(path.join(C.dataRoot(set), `play3-${setup}.jsonl`)).filter((t) => (t.exit === "target" || t.exit === "stop") && (!keep || keep(t))).map((t) => ({ ...t, cat: setup })); }

const BOOKS = {
  BOOKR: [["G1"], ["C5"], ["RVMK"], ["CX2", "absorption"]],
  BOOKW: [["G1"], ["CX15K"], ["RVM10K"]],
};

function main() {
  for (const [name, parts] of Object.entries(BOOKS)) {
    const all = [];
    for (const set of SETS) {
      const ctx = new Map(lines(path.join(C.dataRoot(set), "context-CX2.jsonl")).map((x) => [`${x.coin}|${x.day}`, x]));
      const rows = [];
      for (const [setup, only] of parts) rows.push(...read(set, setup, only === "absorption" ? (t) => (ctx.get(`${t.coin}|${t.day}`) || {}).absorption === "yes" : null).map((t) => (only ? { ...t, cat: `${setup} absorption` } : t)));
      const one = new Map();
      for (const t of rows.sort((a, b) => a.fillAt - b.fillAt)) { const k = `${t.coin}|${t.day}`; if (!one.has(k)) one.set(k, t); }
      const book = [...one.values()];
      fs.writeFileSync(path.join(C.dataRoot(set), `play3-${name}.jsonl`), book.map((t) => JSON.stringify({ ...t, setup: name })).join("\n") + "\n");
      all.push(...book);
    }
    all.sort((a, b) => a.fillAt - b.fillAt);
    const sum = (s, yrs) => `${s.length} trades (${Math.round(s.length / yrs)} a year), ${(100 * mean(s.map((t) => (t.exit === "target" ? 1 : 0)))).toFixed(1)} percent, ${mean(s.map((t) => t.R)).toFixed(3)}R, at 1 percent ${accounts(s, 1)}, at 0.5 percent ${accounts(s, 0.5)}`;
    console.log(`${name} 2019 to 2026: ${sum(all, 7.85)}`);
    console.log(`${name} test years 2022 to 2026: ${sum(all.filter((t) => t.year >= "2022"), 4.85)}`);
    const by = {}; for (const t of all) (by[t.cat] = by[t.cat] || []).push(t);
    for (const [k, v] of Object.entries(by)) console.log(`  ${k}: ${v.length} trades, ${(100 * mean(v.map((t) => (t.exit === "target" ? 1 : 0)))).toFixed(1)} percent, ${mean(v.map((t) => t.R)).toFixed(3)}R`);
  }
}

if (require.main === module) main();
