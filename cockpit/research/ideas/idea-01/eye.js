// Phase 8 round 8 (docs/ideas/idea-01/rules.md, 2026-11-08 16:40): the trader's eye as a hypothesis. T1: the 5m reversal
// where the move did not take the previous day's level, a 5m candle closed back inside within 3 candles, BTC not at its own
// same Asia level by the moment. T2: T1 and a sweep under 1 ATR. Judged on 2019-01-01 to 2026-10-16 (the trader's weeks left
// out), every stop and target of the 5m entries of grids m1 and m4, with and without the slop rule, against the same cell on
// every 5m reversal.
//
// Run: node cockpit/research/ideas/idea-01/eye.js
//   Writes docs/ideas/idea-01/round-p8-8.md
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], YEARS = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"];
const LAST = "2026-10-16"; // the trader's locked trades start on 2026-10-17
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const T1 = (f) => !!f && f["took the previous day level too"] !== "yes" && f["5m close back inside within 3 candles"] === "yes" && f["BTC took its same Asia level"] !== "yes";
const T2 = (f) => T1(f) && f["sweep depth"] !== "1 ATR or more";

function main() {
  const seq = new Map(), cells = new Map();
  for (const s of SETS) for (const x of lines(path.join(C.dataRoot(s), "seqfacts.jsonl"))) if (x.path === "5m") seq.set(`${x.coin}|${x.day}`, x.f);
  let tries = 0;
  for (const s of SETS) for (const [grid, entries] of [["m1", ["5m close", "5m line"]], ["m4", ["5m close"]]]) for (const coin of C.COINS) for (const r of lines(path.join(C.dataRoot(s), `search-${grid}-${coin}.jsonl`))) {
    if (r.day > LAST) continue;
    const f = seq.get(`${r.coin}|${r.day}`), y = YEARS.indexOf(r.year);
    if (y < 0) continue;
    for (const eid of entries) {
      const pl = r.plays[eid];
      if (!pl || !pl.res) continue;
      const riskAtr = (pct) => (pl.atr > 0 ? (pct / 100) * pl.p / pl.atr : 0);
      for (const [st, v] of Object.entries(pl.res)) {
        if (v[0] !== "w" && v[0] !== "l") continue;
        for (const slop of [0, 1]) {
          if (slop && riskAtr(v[6]) < slop) continue;
          for (const [g, keep] of [["every 5m reversal", () => true], ["T1", T1], ["T2", T2]]) {
            if (!keep(f)) continue;
            const k = `${grid} ${eid}|${st}|${slop}|${g}`;
            let c = cells.get(k);
            if (!c) { c = { n: 0, w: 0, R: 0, ys: YEARS.map(() => [0, 0]) }; cells.set(k, c); }
            c.n++; c.w += v[0] === "w" ? 1 : 0; c.R += v[7]; c.ys[y][0]++; c.ys[y][1] += v[7];
          }
        }
      }
    }
  }
  const rows = [];
  for (const [k, c] of cells) {
    const [cell, st, slop, g] = k.split("|").reduce((a, x, i, all) => (i === 1 ? [all[0], `${all[1]}|${all[2]}`, all[3], all[4]] : a), []);
    if (g === "every 5m reversal" || c.n < 60) continue;
    tries++;
    const base = cells.get(`${cell}|${st}|${slop}|every 5m reversal`);
    const up = c.ys.filter((y) => y[0] >= 8 && y[1] > 0).length, of = c.ys.filter((y) => y[0] >= 8).length;
    rows.push({ g, cell, st, slop, n: c.n, win: c.w / c.n, r: c.R / c.n, base: base.R / base.n, baseWin: base.w / base.n, up, of, holds: of >= 7 && up >= of - 1 && c.R / c.n > base.R / base.n, ys: c.ys.map((y) => (y[0] ? (y[1] / y[0]).toFixed(2) : "")) });
  }
  rows.sort((a, b) => b.r - a.r);
  const L = ["# Idea 1, round 8: the trader's eye as a hypothesis", "", `Written by \`node cockpit/research/ideas/idea-01/eye.js\` (rules.md 2026-11-08 16:40). T1: the 5m reversal where the move did not take the previous day's level, a 5m close back inside within 3 candles, BTC not at its own same Asia level. T2: T1 and a sweep under 1 ATR. Judged on 2019-01-01 to ${LAST}, the trader's weeks left out. ${tries} cells looked at (60 trades or more). A cell holds when above 0R in all years but one (7 years or more with 8 trades) and above the same cell on every 5m reversal.`, "", `Cells that hold: ${rows.filter((r) => r.holds).length}.`, "", "| Group | Entry | Stop and target | Slop rule | Trades | A year | Win rate | R a trade | Every reversal, same cell | Years above 0R | Holds | " + YEARS.join(" | ") + " |", "|---|---|---|---|---|---|---|---|---|---|---|" + YEARS.map(() => "---|").join("")];
  for (const r of rows.slice(0, 40)) L.push(`| ${r.g} | ${r.cell} | ${r.st.replace("|", ", ")} | ${Number(r.slop) ? "1 ATR or more" : "any"} | ${r.n} | ${Math.round(r.n / 7.8)} | ${(100 * r.win).toFixed(1)} | ${r.r >= 0 ? "+" : ""}${r.r.toFixed(3)} | ${(100 * r.baseWin).toFixed(1)} percent, ${r.base >= 0 ? "+" : ""}${r.base.toFixed(3)} | ${r.up} of ${r.of} | ${r.holds ? "yes" : "no"} | ${r.ys.join(" | ")} |`);
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-8.md"), L.join("\n") + "\n");
  console.log(L.slice(4, 30).join("\n"));
}

if (require.main === module) main();
