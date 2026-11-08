// Phase 8 round 12 (docs/ideas/idea-01/rules.md, 2026-11-08 17:48): the phase 6 book (BOOKR), its reversal categories
// (G1 on the 15m, RVMK on the 5m) skip a day when at their moment the move took the previous day's level, the sweep went
// 1 ATR or more past the level, or no 5m candle closed back inside within 3 candles. One fixed rule, one try. Read every
// year, the honest years apart, against the book without the rule.
//
// Run: node cockpit/research/ideas/idea-01/book12.js
//   Writes docs/ideas/idea-01/round-p8-12.md and play3-BOOK12.jsonl in each set (the book with the rule)
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], YEARS = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"], MIN = 60000;
const PATH = { G1: "15m", RVMK: "5m" };
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
// the continuation day signs at a reversal moment (round 6b's readings)
const skip = (f) => !!f && (f["took the previous day level too"] === "yes" || f["sweep depth"] === "1 ATR or more" || f["5m close back inside within 3 candles"] === "no");
const honest = (t) => t.year <= "2021" || t.day >= "2025-11-07";

function accounts(tr, risk) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of tr.slice().sort((a, b) => a.fillAt - b.fillAt)) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; const r = t.R * risk; eq += r; dl += Math.min(0, r); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return `${p} passed, ${f} failed`;
}
function line(name, tr, yrs, locked) {
  const n = tr.length, w = tr.filter((t) => t.exit === "target").length, R = tr.reduce((s, t) => s + t.R, 0);
  const found = locked.filter((l) => tr.some((t) => t.coin === l.coin && t.day === berlinDay(l.entryTime) && t.side === l.side && t.exit === "target" && Math.abs(t.fillAt - l.entryTime) <= 30 * MIN)).length;
  return `| ${name} | ${n} | ${Math.round(n / yrs)} | ${n ? ((100 * w) / n).toFixed(1) : ""} | ${n ? (R / n >= 0 ? "+" : "") + (R / n).toFixed(3) : ""} | ${accounts(tr, 1)} | ${accounts(tr, 0.5)} | ${found} of ${locked.length} |`;
}

function main() {
  const seq = new Map(), book = [];
  for (const s of SETS) {
    for (const x of lines(path.join(C.dataRoot(s), "seqfacts.jsonl"))) seq.set(`${x.coin}|${x.day}|${x.path}`, x.f);
    for (const t of lines(path.join(C.dataRoot(s), "play3-BOOKR.jsonl"))) if (t.exit === "target" || t.exit === "stop") book.push({ ...t, set: s });
  }
  const kept = book.filter((t) => !(PATH[t.cat] && skip(seq.get(`${t.coin}|${t.day}|${PATH[t.cat]}`))));
  for (const s of SETS) fs.writeFileSync(path.join(C.dataRoot(s), "play3-BOOK12.jsonl"), kept.filter((t) => t.set === s).map(({ set, ...t }) => JSON.stringify({ ...t, setup: "BOOK12" })).join("\n") + "\n");
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/lab/trades.json"), "utf8")), all = Array.isArray(raw) ? raw : Object.values(raw.trades || raw);
  const locked = all.filter((t) => t.locked && !t.deletedAt && t.result && t.result.exit === "target" && t.entryTime && !(t.tags || []).includes("drawn by Claude"));
  const head = "| Book | Trades | A year | Win rate | R a trade | Accounts at 1 percent | At 0.5 percent | The trader's locked winners found |\n|---|---|---|---|---|---|---|---|";
  const L = ["# Idea 1, round 12: the phase 6 book, its reversal categories skip the continuation days", "", "Written by `node cockpit/research/ideas/idea-01/book12.js` (rules.md 2026-11-08 17:48). One fixed rule, one try: G1 and RVMK skip a day when the move took the previous day's level, the sweep went 1 ATR or more, or no 5m candle closed back inside within 3 candles.", ""];
  for (const [lab, keep, yrs] of [["The honest years (2019 to 2021, Nov 2025 to Nov 2026)", honest, 4], ["The years the categories were found on (2022 to Nov 2025)", (t) => !honest(t), 3.85], ["Every year", () => true, 7.85]]) {
    L.push(`## ${lab}`, "", head, line("Without the rule", book.filter(keep), yrs, locked), line("With the rule", kept.filter(keep), yrs, locked), "");
  }
  L.push("## By category, the honest years", "", "| Category | Without the rule | With the rule |", "|---|---|---|");
  for (const cat of ["G1", "RVMK", "C5", "CX2 absorption"]) { const f = (tr) => { const x = tr.filter((t) => t.cat === cat && honest(t)), n = x.length; return n ? `${n} trades, ${((100 * x.filter((t) => t.exit === "target").length) / n).toFixed(1)} percent, ${(x.reduce((s, t) => s + t.R, 0) / n).toFixed(3)}R` : "none"; }; L.push(`| ${cat} | ${f(book)} | ${f(kept)} |`); }
  L.push("", "## By year, R a trade", "", "| Year | Without | With |", "|---|---|---|");
  for (const y of YEARS) { const f = (tr) => { const x = tr.filter((t) => t.year === y); return x.length ? `${x.length}, ${(x.reduce((s, t) => s + t.R, 0) / x.length).toFixed(3)}R` : ""; }; L.push(`| ${y} | ${f(book)} | ${f(kept)} |`); }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-12.md"), L.join("\n") + "\n");
  console.log(L.join("\n"));
}

if (require.main === module) main();
