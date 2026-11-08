// Phase 8 round 13 (docs/ideas/idea-01/rules.md, 2026-11-08 17:49): the continuation stories that hold (F the fake move
// first, A the absorption at the touch), their stop 1 15m ATR past the far side and the book's skips, grown on grid m2's
// entries and the targets 1.2, 1.5 and 2R. 15 tries. Every year and the honest years apart.
//
// Run: node cockpit/research/ideas/idea-01/cont13.js
//   Writes docs/ideas/idea-01/round-p8-13.md
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], MIN = 60000, FLOOR = 0.1;
const ENTRIES = ["the first 5m close beyond", "the first 15m close beyond", "the first 5m break with the push", "the first 15m break with the push"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const honest = (day) => day < "2022-01-01" || day >= "2025-11-07";

function accounts(tr) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of tr.slice().sort((a, b) => a.fillAt - b.fillAt)) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; eq += t.R; dl += Math.min(0, t.R); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return `${p} passed, ${f} failed`;
}

function main() {
  const disc = new Map(), abs = new Map(), cats = new Map();
  for (const s of SETS) {
    for (const d of lines(path.join(C.dataRoot(s), "discover.jsonl"))) disc.set(`${d.coin}|${d.day}`, d);
    for (const x of lines(path.join(C.dataRoot(s), "context-CX2.jsonl"))) abs.set(`${x.coin}|${x.day}`, x.absorption);
  }
  for (const s of SETS) for (const coin of C.COINS) for (const r of lines(path.join(C.dataRoot(s), `search-m2-${coin}.jsonl`))) {
    const d = disc.get(`${r.coin}|${r.day}`);
    if (!d) continue;
    // the book's skips: 4 or more coins at the same side, a wide Asia
    if (d.london && d.london.coins >= 4) continue;
    if (d.day1 && d.day1.asiaRangeRel > 1.25) continue;
    const stories = [];
    if (d.london && d.london.path === "fake first") stories.push("F");
    if (abs.get(`${r.coin}|${r.day}`) === "yes") stories.push("A");
    for (const st of stories) for (const eid of st === "A" ? ["the first 5m close beyond"] : ENTRIES) {
      const pl = r.plays[eid];
      if (!pl || !pl.res) continue;
      for (const tg of ["1.2", "1.5", "2"]) {
        const v = pl.res[`1 ATR past the far side|${tg}`];
        if (!v || (v[0] !== "w" && v[0] !== "l") || v[6] < FLOOR || v[6] > 1) continue;
        const k = `${st}|${eid}|${tg}`;
        if (!cats.has(k)) cats.set(k, []);
        cats.get(k).push({ coin: r.coin, day: r.day, fillAt: pl.fillAt, w: v[0] === "w" ? 1 : 0, R: v[7], mins: v[2] });
      }
    }
  }
  const row = (k, tr, yrs) => { const n = tr.length, w = tr.reduce((s, t) => s + t.w, 0), R = tr.reduce((s, t) => s + t.R, 0); return `| ${k} | ${n} | ${Math.round(n / yrs)} | ${n ? ((100 * w) / n).toFixed(1) : ""} | ${n ? (R / n >= 0 ? "+" : "") + (R / n).toFixed(3) : ""} | ${accounts(tr)} | ${n ? ((100 * tr.filter((t) => t.mins != null && t.mins <= 5).length) / n).toFixed(0) : ""} percent |`; };
  const head = "| Story, entry, target | Trades | A year | Win rate | R a trade | Accounts at 1 percent | Closed within 5 min |\n|---|---|---|---|---|---|---|";
  const L = ["# Idea 1, round 13: the continuation stories that hold, grown", "", "Written by `node cockpit/research/ideas/idea-01/cont13.js` (rules.md 2026-11-08 17:49). F: London moved the other way first. A: absorption at the touch. The stop 1 15m ATR past the far side, the book's skips, the trader's floor. 15 tries.", ""];
  for (const [lab, keep, yrs] of [["The honest years (2019 to 2021, Nov 2025 to Nov 2026)", (t) => honest(t.day), 4], ["2022 to Nov 2025", (t) => !honest(t.day), 3.85], ["Every year", () => true, 7.85]]) {
    L.push(`## ${lab}`, "", head);
    for (const [k, tr] of [...cats.entries()].sort()) L.push(row(k.replace(/\|/g, ", ") + "R", tr.filter(keep), yrs));
    L.push("");
  }
  // the stories as one book per target: every entry of F and A, one trade per coin and day, the first to fill
  L.push("## The book of the stories, one trade per coin and day", "", "| Book, period | Trades | A year | Win rate | R a trade | Accounts at 1 percent | Closed within 5 min |", "|---|---|---|---|---|---|---|");
  for (const tg of ["1.2", "1.5", "2"]) {
    const one = new Map();
    for (const [k, tr] of cats) if (k.endsWith(`|${tg}`)) for (const t of tr) { const key = `${t.coin}|${t.day}`; if (!one.has(key) || t.fillAt < one.get(key).fillAt) one.set(key, t); }
    const book = [...one.values()];
    for (const [lab, keep, yrs] of [["honest years", (t) => honest(t.day), 4], ["2022 to Nov 2025", (t) => !honest(t.day), 3.85], ["every year", () => true, 7.85]]) L.push(row(`F and A at ${tg}R, ${lab}`, book.filter(keep), yrs));
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-13.md"), L.join("\n") + "\n");
  console.log(L.join("\n"));
}

if (require.main === module) main();
