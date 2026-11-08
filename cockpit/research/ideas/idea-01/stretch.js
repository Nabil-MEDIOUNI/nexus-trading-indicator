// Phase 8 round 22 (docs/ideas/idea-01/rules.md, 2026-11-08 19:53): the 5m reversal works in stretches. The stretch is read
// only from 5m reversal trades of any coin that closed before the trade's fill: R1 the last 20 closed sum above 0R, R2 the
// last 50, D1 a 5m reversal of the same London session already reached its target. On the strict RVM12, RVM10 and RVM, every
// day and straight days apart. A rule holds when its kept trades are above 0R in each period with 30 trades or more.
//
// Run: node cockpit/research/ideas/idea-01/stretch.js
//   Writes docs/ideas/idea-01/round-p8-22.md
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], SETUPS = { RVM12: "1.2R", RVM10: "1R", RVM: "the nearest level" }, MIN = 60000;
const PERIODS = [["2019 to 2021", (d) => d < "2022-01-01"], ["2022 to Nov 2025", (d) => d >= "2022-01-01" && d < "2025-11-07"], ["the last year", (d) => d >= "2025-11-07"]];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });

// the stretch of each trade, from the trades that closed before its fill (exitAt before fillAt)
function stretch(trades) {
  const byExit = trades.slice().sort((a, b) => a.exitAt - b.exitAt), out = new Map();
  let j = 0; const closed = [];
  for (const t of trades.slice().sort((a, b) => a.fillAt - b.fillAt)) {
    while (j < byExit.length && byExit[j].exitAt < t.fillAt) closed.push(byExit[j++]);
    const sum = (n) => closed.slice(-n).reduce((s, x) => s + x.R, 0);
    const today = closed.some((x) => x.day === t.day && x.exit === "target");
    out.set(t, { R1: closed.length >= 20 && sum(20) > 0, R2: closed.length >= 50 && sum(50) > 0, D1: today });
  }
  return out;
}

function accounts(tr) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of tr.slice().sort((a, b) => a.fillAt - b.fillAt)) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; eq += t.R; dl += Math.min(0, t.R); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return `${p} passed, ${f} failed`;
}

function main() {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/lab/trades.json"), "utf8")), all = Array.isArray(raw) ? raw : Object.values(raw.trades || raw);
  const locked = all.filter((t) => t.locked && !t.deletedAt && t.result && t.result.exit === "target" && t.entryTime && !(t.tags || []).includes("drawn by Claude"));
  const L = ["# Idea 1, round 22: the 5m reversal works in stretches", "", "Written by `node cockpit/research/ideas/idea-01/stretch.js` (rules.md 2026-11-08 19:53). The stretch read only from 5m reversal trades that closed before the fill. R1: the last 20 closed sum above 0R. R2: the last 50. D1: one of the same session already won. 18 tries.", "", "| Setup, days, rule | 2019 to 2021 | 2022 to Nov 2025 | The last year | Every year: a year, win rate, R, accounts | Holds | Locked winners found |", "|---|---|---|---|---|---|---|"];
  for (const [setup, name] of Object.entries(SETUPS)) {
    const trades = [];
    for (const s of SETS) {
      const cases = new Map(); for (const coin of C.COINS) for (const c of lines(path.join(C.dataRoot(s), `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
      for (const t of lines(path.join(C.dataRoot(s), `play3-${setup}.jsonl`))) if ((t.exit === "target" || t.exit === "stop") && t.exitAt && t.fillAt) { const c = cases.get(`${t.coin}|${t.day}`); trades.push({ ...t, straight: !!c && c.london.path_to_touch === "straight" }); }
    }
    const st = stretch(trades);
    for (const [dname, dkeep] of [["every day", () => true], ["straight days", (t) => t.straight]]) for (const rule of ["all", "R1", "R2", "D1"]) {
      const kept = trades.filter((t) => dkeep(t) && (rule === "all" || st.get(t)[rule]));
      const per = PERIODS.map(([, f]) => { const x = kept.filter((t) => f(t.day)); return { n: x.length, w: x.length ? x.filter((t) => t.exit === "target").length / x.length : 0, r: x.length ? x.reduce((s, t) => s + t.R, 0) / x.length : 0 }; });
      const holds = rule !== "all" && per.every((p) => p.n >= 30 && p.r > 0), n = kept.length;
      const found = locked.filter((l) => kept.some((t) => t.coin === l.coin && t.day === berlinDay(l.entryTime) && t.side === l.side && t.exit === "target" && Math.abs(t.fillAt - l.entryTime) <= 30 * MIN)).length;
      L.push(`| ${setup} (${name}), ${dname}, ${rule === "all" ? "every trade" : rule} | ${per.map((p) => `${p.n}, ${(100 * p.w).toFixed(1)} percent, ${p.r >= 0 ? "+" : ""}${p.r.toFixed(3)}R`).join(" | ")} | ${Math.round(n / 7.85)}, ${n ? ((100 * kept.filter((t) => t.exit === "target").length) / n).toFixed(1) : ""}, ${n ? (kept.reduce((s, t) => s + t.R, 0) / n).toFixed(3) : ""}, ${accounts(kept)} | ${rule === "all" ? "" : holds ? "yes" : "no"} | ${found} of ${locked.length} |`);
    }
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-22.md"), L.join("\n") + "\n");
  console.log(L.slice(4).join("\n"));
}

module.exports = { stretch };
if (require.main === module) main();
