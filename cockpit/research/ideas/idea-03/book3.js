// Phase 7 (docs/ideas/idea-03/rules.md, 2026-11-08 13:24): the 5m reversal after a failed continuation (F1, the flip),
// one trade at a time per coin and day (F2), and every 5m reversal beside the book (F3), against the book BOOKR.
//
// Run: node cockpit/research/ideas/idea-03/book3.js
//   Writes play3-BOOKF1.jsonl, play3-BOOKF2.jsonl and play3-BOOKF3.jsonl in each set for the scoreboard.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const closed = (t) => t.exit === "target" || t.exit === "stop";
function accounts(tr, risk) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of tr.slice().sort((a, b) => a.fillAt - b.fillAt)) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; const r = t.R * risk; eq += r; dl += Math.min(0, r); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return `${p} passed, ${f} failed`;
}
const sum = (s, yrs) => `${s.length} trades (${Math.round(s.length / yrs)} a year), ${(100 * mean(s.map((t) => (t.exit === "target" ? 1 : 0)))).toFixed(1)} percent, ${mean(s.map((t) => t.R)).toFixed(3)}R, at 1 percent ${accounts(s, 1)}, at 0.5 percent ${accounts(s, 0.5)}`;

// every candidate of the book's categories, by coin and day, in fill order
function candidates(set) {
  const dir = C.dataRoot(set), ctx = new Map(lines(path.join(dir, "context-CX2.jsonl")).map((x) => [`${x.coin}|${x.day}`, x]));
  const rows = [];
  for (const t of lines(path.join(dir, "play3-G1.jsonl"))) if (closed(t)) rows.push({ ...t, cat: "G1" });
  for (const t of lines(path.join(dir, "play3-C5.jsonl"))) if (closed(t)) rows.push({ ...t, cat: "C5" });
  for (const t of lines(path.join(dir, "play3-RVMK.jsonl"))) if (closed(t)) rows.push({ ...t, cat: "RVMK" });
  for (const t of lines(path.join(dir, "play3-CX2.jsonl"))) if (closed(t) && (ctx.get(`${t.coin}|${t.day}`) || {}).absorption === "yes") rows.push({ ...t, cat: "CX2 absorption" });
  const rvm = new Map(lines(path.join(dir, "play3-RVM.jsonl")).filter(closed).map((t) => [`${t.coin}|${t.day}`, { ...t, cat: "RVM" }]));
  const by = new Map();
  for (const t of rows.sort((a, b) => a.fillAt - b.fillAt)) { const k = `${t.coin}|${t.day}`; if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
  return { by, rvm };
}

function build(set, rule) {
  const { by, rvm } = candidates(set), out = [];
  const keys = new Set([...by.keys(), ...(rule === "F3" ? rvm.keys() : [])]);
  for (const k of keys) {
    const list = by.get(k) || [], first = list[0], r = rvm.get(k);
    if (rule === "F3") {
      if (!first) { out.push(r); continue; }
      out.push(first);
      if (r && r.cat && r.fillAt >= first.exitAt && !list.some((t) => t !== first && t.fillAt >= first.exitAt && t.fillAt < r.fillAt)) out.push(r);
      continue;
    }
    if (!first) continue;
    out.push(first);
    if (rule === "F1") {
      if ((first.cat === "C5" || first.cat === "CX2 absorption") && first.exit === "stop" && r && r.side === -first.side && r.orderAt >= first.exitAt) out.push({ ...r, cat: "flip" });
    } else if (rule === "F2") {
      const next = list.find((t) => t.fillAt >= first.exitAt);
      if (next) out.push(next);
    }
  }
  return out.filter(Boolean);
}

function main() {
  for (const rule of ["F1", "F2", "F3"]) {
    const all = [];
    for (const set of SETS) {
      const book = build(set, rule);
      fs.writeFileSync(path.join(C.dataRoot(set), `play3-BOOK${rule}.jsonl`), book.map((t) => JSON.stringify({ ...t, setup: `BOOK${rule}` })).join("\n") + "\n");
      all.push(...book);
    }
    console.log(`BOOK${rule} 2019 to 2026: ${sum(all, 7.85)}`);
    console.log(`BOOK${rule} test years 2022 to 2026: ${sum(all.filter((t) => t.year >= "2022"), 4.85)}`);
    const by = {}; for (const t of all) (by[t.cat] = by[t.cat] || []).push(t);
    for (const [k, v] of Object.entries(by)) console.log(`  ${k}: ${v.length} trades, ${(100 * mean(v.map((t) => (t.exit === "target" ? 1 : 0)))).toFixed(1)} percent, ${mean(v.map((t) => t.R)).toFixed(3)}R`);
  }
}

if (require.main === module) main();
