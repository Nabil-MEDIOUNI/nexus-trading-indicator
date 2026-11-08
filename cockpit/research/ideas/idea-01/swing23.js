// Phase 8 round 23 (docs/ideas/idea-01/rules.md, 2026-11-08 19:55): the 5m reversal with the 5m and 15m swing as its stop and
// target (grid m4, the 5m change of character at its close), every day and straight days apart. A cell holds when above 0R
// in each period with 50 trades or more. Each cell with the trader's locked winners it finds.
//
// Run: node cockpit/research/ideas/idea-01/swing23.js
//   Writes docs/ideas/idea-01/round-p8-23.md
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], MIN = 60000, FLOOR = 0.1;
const PERIOD = (d) => (d < "2022-01-01" ? 0 : d < "2025-11-07" ? 1 : 2);
const NEW_STOPS = ["beyond the 5m swing point", "beyond the 15m swing point"], SWING_TARGETS = ["fib 5m swing 0", "fib 15m swing 0"];
const OLD_STOPS = ["the extreme", "0.1 ATR past the extreme", "0.25 ATR past the extreme", "0.5 ATR past the extreme"];
const CELLS = [...NEW_STOPS.flatMap((s) => ["1", "1.2", "1.5", ...SWING_TARGETS].map((t) => `${s}|${t}`)), ...OLD_STOPS.flatMap((s) => SWING_TARGETS.map((t) => `${s}|${t}`))];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });

function main() {
  const cells = new Map();
  for (const s of SETS) {
    const cases = new Map(); for (const coin of C.COINS) for (const c of lines(path.join(C.dataRoot(s), `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
    for (const coin of C.COINS) for (const r of lines(path.join(C.dataRoot(s), `search-m4-${coin}.jsonl`))) {
      const pl = r.plays["5m close"], c = cases.get(`${coin}|${r.day}`);
      if (!pl || !pl.res || !c) continue;
      for (const cell of CELLS) {
        const v = pl.res[cell];
        if (!v || (v[0] !== "w" && v[0] !== "l") || !(v[6] >= FLOOR)) continue;
        for (const d of ["every day", c.london.path_to_touch === "straight" ? "straight days" : null]) {
          if (!d) continue;
          const k = `${cell}|${d}`;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push({ coin, day: r.day, side: pl.side || r.side, p: PERIOD(r.day), fillAt: pl.fillAt, w: v[0] === "w" ? 1 : 0, R: v[7], tR: v[1] });
        }
      }
    }
  }
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../data/lab/trades.json"), "utf8")), all = Array.isArray(raw) ? raw : Object.values(raw.trades || raw);
  const locked = all.filter((t) => t.locked && !t.deletedAt && t.result && t.result.exit === "target" && t.entryTime && !(t.tags || []).includes("drawn by Claude"));
  const L = ["# Idea 1, round 23: the 5m reversal with the 5m and 15m swing as its stop and target", "", `Written by \`node cockpit/research/ideas/idea-01/swing23.js\` (rules.md 2026-11-08 19:55). Grid m4, the 5m change of character at its close, the trader's floor. ${cells.size} cells. A cell holds when above 0R in each period with 50 trades or more.`, "", "| Stop, target, days | 2019 to 2021 | 2022 to Nov 2025 | The last year | A year, target in R | Holds | Locked winners found |", "|---|---|---|---|---|---|---|"];
  let held = 0;
  for (const [k, tr] of [...cells.entries()].sort()) {
    const per = [0, 1, 2].map((p) => { const x = tr.filter((t) => t.p === p); return { n: x.length, w: x.length ? x.reduce((s, t) => s + t.w, 0) / x.length : 0, r: x.length ? x.reduce((s, t) => s + t.R, 0) / x.length : 0 }; });
    const holds = per.every((p) => p.n >= 50 && p.r > 0); if (holds) held++;
    const found = locked.filter((l) => tr.some((t) => t.coin === l.coin && t.day === berlinDay(l.entryTime) && t.side === l.side && t.w && Math.abs(t.fillAt - l.entryTime) <= 30 * MIN)).length;
    L.push(`| ${k.replace(/\|/g, ", ")} | ${per.map((p) => `${p.n}, ${(100 * p.w).toFixed(1)} percent, ${p.r >= 0 ? "+" : ""}${p.r.toFixed(3)}R`).join(" | ")} | ${Math.round(tr.length / 7.85)}, ${(tr.reduce((s, t) => s + t.tR, 0) / tr.length).toFixed(2)}R | ${holds ? "yes" : "no"} | ${found} of ${locked.length} |`);
  }
  L.splice(3, 0, `Cells that hold: ${held}.`, "");
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-23.md"), L.join("\n") + "\n");
  console.log(L.slice(3).join("\n"));
}

if (require.main === module) main();
