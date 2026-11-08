// Phase 8 round 19 (docs/ideas/idea-01/rules.md, 2026-11-08 19:31): the trader's straight day trades. The 5m change of
// character at its close and at its line on straight days (racer grids m1 and m4), every stop and target, split by the
// daily's way. A cell holds when on each of 2019 to 2021, 2022 to Nov 2025 and the last year it has 50 trades or more and
// +0.05R or more. For each cell that holds: the trader's straight day locked trades it takes and wins.
//
// Run: node cockpit/research/ideas/idea-01/straight19.js
//   Writes docs/ideas/idea-01/round-p8-19.md
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], MIN = 60000, FLOOR = 0.1, MIN_N = 50, MIN_R = process.argv.includes("--any") ? -9 : 0.05; // --any: the best cells with no bar, a reading only
const PERIOD = (d) => (d < "2022-01-01" ? 0 : d < "2025-11-07" ? 1 : 2);
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const rel = (v, side) => (v === "up" ? (side === 1 ? "with" : "against") : v === "down" ? (side === -1 ? "with" : "against") : null);

function main() {
  const cells = new Map();
  for (const s of SETS) {
    const cases = new Map();
    for (const coin of C.COINS) for (const c of lines(path.join(C.dataRoot(s), `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
    for (const [grid, entries] of [["m1", ["5m close", "5m line"]], ["m4", ["5m close"]]]) for (const coin of C.COINS) for (const r of lines(path.join(C.dataRoot(s), `search-${grid}-${coin}.jsonl`))) {
      const c = cases.get(`${coin}|${r.day}`);
      if (!c || c.london.path_to_touch !== "straight") continue;
      for (const eid of entries) {
        const pl = r.plays[eid];
        if (!pl || !pl.res) continue;
        const side = pl.side || r.side, daily = rel(c.week.d_swing, side);
        for (const [st, v] of Object.entries(pl.res)) {
          if ((v[0] !== "w" && v[0] !== "l") || !(v[6] >= FLOOR)) continue;
          for (const d of ["either", daily]) {
            if (!d) continue;
            const k = `${grid} ${eid}|${st}|${d}`;
            if (!cells.has(k)) cells.set(k, []);
            cells.get(k).push({ coin, day: r.day, side, p: PERIOD(r.day), fillAt: pl.fillAt, w: v[0] === "w" ? 1 : 0, R: v[7] });
          }
        }
      }
    }
  }
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/lab/trades.json"), "utf8")), all = Array.isArray(raw) ? raw : Object.values(raw.trades || raw);
  const straightDays = new Set();
  for (const coin of C.COINS) for (const c of lines(path.join(C.dataRoot("sealed"), `cases-${coin}.jsonl`))) if (c.london.path_to_touch === "straight") straightDays.add(`${coin}|${c.day}`);
  const locked = all.filter((t) => t.locked && !t.deletedAt && t.result && t.entryTime && !(t.tags || []).includes("drawn by Claude") && straightDays.has(`${t.coin}|${berlinDay(t.entryTime)}`));
  const held = [];
  for (const [k, tr] of cells) {
    const per = [0, 1, 2].map((p) => { const x = tr.filter((t) => t.p === p); return { n: x.length, w: x.length ? x.reduce((s, t) => s + t.w, 0) / x.length : 0, r: x.length ? x.reduce((s, t) => s + t.R, 0) / x.length : 0 }; });
    if (!per.every((p) => p.n >= MIN_N && p.r >= MIN_R)) continue;
    const takes = locked.filter((l) => tr.some((t) => t.coin === l.coin && t.day === berlinDay(l.entryTime) && t.side === l.side && Math.abs(t.fillAt - l.entryTime) <= 30 * MIN));
    const wins = takes.filter((l) => tr.some((t) => t.coin === l.coin && t.day === berlinDay(l.entryTime) && t.side === l.side && t.w && Math.abs(t.fillAt - l.entryTime) <= 30 * MIN));
    held.push({ k, per, takes: takes.length, wins: wins.length, n: tr.length });
  }
  held.sort((a, b) => Math.min(...b.per.map((p) => p.r)) - Math.min(...a.per.map((p) => p.r)));
  const L = ["# Idea 1, round 19: the trader's straight day trades, the same trigger with a stop and target that fit", "", `Written by \`node cockpit/research/ideas/idea-01/straight19.js\` (rules.md 2026-11-08 19:31). The 5m change of character on straight days, the racer. ${cells.size} cells tried. A cell holds when each period has 50 trades or more and +0.05R or more. The trader's straight day locked trades: ${locked.length}.`, "", `Cells that hold: ${held.length}.`, "", "| Cell | 2019 to 2021 | 2022 to Nov 2025 | The last year | A year | The trader's trades taken, won |", "|---|---|---|---|---|---|"];
  for (const h of held.slice(0, 40)) L.push(`| ${h.k.replace(/\|/g, ", ")} | ${h.per.map((p) => `${p.n}, ${(100 * p.w).toFixed(1)} percent, ${p.r >= 0 ? "+" : ""}${p.r.toFixed(3)}R`).join(" | ")} | ${Math.round(h.n / 7.85)} | ${h.takes} of ${locked.length}, ${h.wins} won |`);
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-19.md"), L.join("\n") + "\n");
  console.log(L.join("\n"));
}

if (require.main === module) main();
