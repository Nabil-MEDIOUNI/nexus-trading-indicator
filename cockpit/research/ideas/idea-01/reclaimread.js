// Phase 8 round 7 (docs/ideas/idea-01/rules.md, 2026-11-08 16:34): the reading of the reclaim, before any choice. Every
// stop and target of grid m5, for all reclaims and for each value of each fact rules.md fixed, year by year. A reading on
// every year, never a result: the walk-forward screen chooses.
//
// Run: node cockpit/research/ideas/idea-01/reclaimread.js
//   node cockpit/research/ideas/idea-01/reclaimread.js --min-risk=0.5
//   Writes docs/ideas/idea-01/reclaimread.md (the slop rule: a risk of 1 15m ATR or more unless given)
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], YEARS = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"];
// --min-pct=0.1: the trader's own floor instead (the risk in percent of the price, the locked trades run from 0.11 percent)
const MIN_PCT = Number((process.argv.find((a) => a.startsWith("--min-pct=")) || "--min-pct=0").split("=")[1]);
const MIN_RISK = MIN_PCT ? 0 : Number((process.argv.find((a) => a.startsWith("--min-risk=")) || "--min-risk=1").split("=")[1]);
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

function main() {
  const facts = new Map(), trades = [];
  for (const s of SETS) {
    for (const x of lines(path.join(C.dataRoot(s), "reclaimfacts.jsonl"))) facts.set(`${x.coin}|${x.day}`, x.f);
    for (const coin of C.COINS) for (const r of lines(path.join(C.dataRoot(s), `search-m5-${coin}.jsonl`))) {
      const pl = r.plays["5m reclaim"];
      if (!pl || !pl.res) continue;
      // the slop rule of phase 6: no trade with a risk under the given 15m ATR (rules.md 16:34 reads 0.5 and 1)
      const riskAtr = (pct) => (pl.atr > 0 ? (pct / 100) * pl.p / pl.atr : 0);
      for (const [cell, v] of Object.entries(pl.res)) if ((v[0] === "w" || v[0] === "l") && riskAtr(v[6]) >= MIN_RISK && v[6] >= MIN_PCT) trades.push({ k: `${r.coin}|${r.day}`, y: YEARS.indexOf(r.year), cell, w: v[0] === "w" ? 1 : 0, R: v[7], tR: v[1], mins: v[2] });
    }
  }
  const cells = [...new Set(trades.map((t) => t.cell))];
  const groups = [["every reclaim", () => true]];
  const names = new Set(); for (const f of facts.values()) for (const k of Object.keys(f)) names.add(k);
  for (const n of names) { const vals = new Set(); for (const f of facts.values()) if (f[n] != null) vals.add(f[n]); for (const v of [...vals].sort()) groups.push([`${n} = ${v}`, (k) => (facts.get(k) || {})[n] === v]); }
  const L = ["# Idea 1, round 7: the reclaim, how it behaves", "", `Written by \`node cockpit/research/ideas/idea-01/reclaimread.js\` (rules.md 2026-11-08 16:34), ${MIN_PCT ? `a risk of ${MIN_PCT} percent of the price or more (the trader's floor)` : `a risk of ${MIN_RISK} 15m ATR or more (the slop rule)`}. ` +"A market at the first 5m close back inside the Asia range, the reversal's way. A reading on every year: the walk-forward screen chooses. Per group: the cells with 60 trades or more, the 4 best by R a trade, and the years above 0R.", ""];
  for (const [g, keep] of groups) {
    const rows = [];
    for (const cell of cells) {
      const tr = trades.filter((t) => t.cell === cell && t.y >= 0 && keep(t.k));
      if (tr.length < 60) continue;
      const ys = YEARS.map((_, i) => tr.filter((t) => t.y === i)), w = tr.reduce((s, t) => s + t.w, 0), R = tr.reduce((s, t) => s + t.R, 0);
      const up = ys.filter((y) => y.length >= 8 && y.reduce((s, t) => s + t.R, 0) > 0).length, of = ys.filter((y) => y.length >= 8).length;
      const fast = tr.filter((t) => t.mins != null && t.mins <= 5).length;
      rows.push({ cell, n: tr.length, win: w / tr.length, r: R / tr.length, up, of, tR: tr.reduce((s, t) => s + t.tR, 0) / tr.length, fast: fast / tr.length, ys: ys.map((y) => (y.length ? (y.reduce((s, t) => s + t.R, 0) / y.length).toFixed(2) : "")) });
    }
    if (!rows.length) continue;
    L.push(`## ${g}`, "", "| Stop and target | Trades | A year | Win rate | Target in R | R a trade | Closed within 5 min | Years above 0R | " + YEARS.join(" | ") + " |", "|---|---|---|---|---|---|---|---|" + YEARS.map(() => "---|").join(""));
    for (const r of rows.sort((a, b) => b.r - a.r).slice(0, 4)) L.push(`| ${r.cell.replace("|", ", ")} | ${r.n} | ${Math.round(r.n / 7.85)} | ${(100 * r.win).toFixed(1)} | ${r.tR.toFixed(2)} | ${r.r >= 0 ? "+" : ""}${r.r.toFixed(3)} | ${(100 * r.fast).toFixed(0)} percent | ${r.up} of ${r.of} | ${r.ys.join(" | ")} |`);
    L.push("");
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/reclaimread.md"), L.join("\n") + "\n");
  console.log(`${trades.length} plays, ${groups.length} groups`);
}

if (require.main === module) main();
