// Phase 8 (docs/ideas/idea-01/rules.md 15:57): the plain cells of a grid round, no fact, every entry, stop, target and slop
// rule, read over 2019 to 2026 year by year. Only a reading: a cell picked from this table is picked on every year, so it is
// never a result. The screen (screen.js) chooses on the years before.
//
// Run: node cockpit/research/ideas/idea-01/plain.js <round> [--top 40]
//   Writes docs/ideas/idea-01/plain-<round>.md
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], YEARS = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

function main() {
  const round = process.argv[2], i = process.argv.indexOf("--top"), top = i > 0 ? Number(process.argv[i + 1]) : 40;
  const cells = new Map();
  for (const s of SETS) for (const coin of C.COINS) for (const r of lines(path.join(C.dataRoot(s), `search-${round}-${coin}.jsonl`))) {
    const y = YEARS.indexOf(r.year); if (y < 0) continue;
    for (const [eid, pl] of Object.entries(r.plays)) {
      if (!pl.res) continue;
      const riskAtr = pl.atr > 0 ? pl.p / pl.atr / 100 : null;
      for (const [st, v] of Object.entries(pl.res)) {
        const [res, , , , base, , riskPct, R] = v;
        if (res !== "w" && res !== "l") continue;
        for (const slop of [0, 0.5, 1]) {
          if (slop && !(riskAtr != null && riskPct * riskAtr >= slop)) continue;
          const k = `${eid}|${st}|${slop}`;
          let c = cells.get(k);
          if (!c) { c = { n: 0, w: 0, R: 0, B: 0, ys: YEARS.map(() => [0, 0, 0]) }; cells.set(k, c); }
          c.n++; c.w += res === "w" ? 1 : 0; c.R += R; c.B += base || 0; c.ys[y][0]++; c.ys[y][1] += res === "w" ? 1 : 0; c.ys[y][2] += R;
        }
      }
    }
  }
  const rows = [...cells.entries()].filter(([, c]) => c.n >= 200).map(([k, c]) => ({ k, ...c, r: c.R / c.n, win: c.w / c.n, up: c.ys.filter((y) => y[0] >= 10 && y[2] > 0).length, yrs: c.ys.filter((y) => y[0] >= 10).length })).sort((a, b) => b.r - a.r);
  const L = [`# Idea 1, the plain cells of grid ${round}`, "", `Written by \`node cockpit/research/ideas/idea-01/plain.js ${round}\`. Every cell with 200 trades or more over 2019 to 2026, no fact, sorted by R a trade. Picked on every year, so a reading, never a result. ${cells.size} cells.`, "", "| Entry | Stop | Target | Slop rule | Trades | A year | Win rate | R a trade | Random entry R | Years above 0R | " + YEARS.join(" | ") + " |", "|---|---|---|---|---|---|---|---|---|---|" + YEARS.map(() => "---|").join("")];
  for (const c of rows.slice(0, top)) { const [e, s, t, sl] = c.k.split("|"); L.push(`| ${e} | ${s} | ${t} | ${Number(sl) ? `${sl} ATR or more` : "any"} | ${c.n} | ${Math.round(c.n / 7.85)} | ${(100 * c.win).toFixed(1)} | ${c.r >= 0 ? "+" : ""}${c.r.toFixed(3)} | ${(c.B / c.n).toFixed(3)} | ${c.up} of ${c.yrs} | ${c.ys.map((y) => (y[0] ? (y[2] / y[0]).toFixed(2) : "")).join(" | ")} |`); }
  L.push("", `Cells above 0R in every year with 10 trades or more: ${rows.filter((c) => c.yrs >= 6 && c.up === c.yrs).length} of ${rows.length}.`);
  fs.writeFileSync(path.join(__dirname, `../../../../docs/ideas/idea-01/plain-${round}.md`), L.join("\n") + "\n");
  console.log(L.slice(4, 4 + Math.min(top, 25) + 2).join("\n"));
  console.log(L[L.length - 1]);
}

if (require.main === module) main();
