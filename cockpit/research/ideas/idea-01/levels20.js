// Phase 8 round 20 (docs/ideas/idea-01/rules.md, 2026-11-08 19:42): levels as targets on the book's categories, read on the
// racer by period. K1: the fake move continuation (London moved the other way first, fewer than 4 coins at the same side),
// the stop 1 ATR past the far side, grid m2. K2: the pullback reversal (London retraced first, the daily swing the trade's
// way), the stop 0.25 ATR past the sweep, grids m1 and m4. A target replaces 1.2R only when its R a trade is above 1.2R's in
// every period and its win rate is no more than 5 points lower.
//
// Run: node cockpit/research/ideas/idea-01/levels20.js
//   Writes docs/ideas/idea-01/round-p8-20.md
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], FLOOR = 0.1;
const PERIOD = (d) => (d < "2022-01-01" ? 0 : d < "2025-11-07" ? 1 : 2);
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const rel = (v, side) => (v === "up" ? (side === 1 ? "with" : "against") : v === "down" ? (side === -1 ? "with" : "against") : null);
const K1 = { grid: "m2", stop: "1 ATR past the far side", targets: ["1.2", "near level", "first level"], entries: ["the first 5m close beyond", "the first 15m close beyond", "the first 5m break with the push", "the first 15m break with the push"] };
const K2 = { stop: "0.25 ATR past the extreme", targets: [["m1", "1.2"], ["m1", "near level"], ["m1", "first level"], ["m4", "fib 1h 0"], ["m4", "fib 1h -0.236"], ["m4", "fib 4h 0"], ["m4", "fib 4h -0.236"]] };

function main() {
  const cells = new Map(), add = (k, t) => { if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); };
  for (const s of SETS) {
    const cases = new Map();
    for (const coin of C.COINS) for (const c of lines(path.join(C.dataRoot(s), `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
    for (const grid of ["m1", "m2", "m4"]) for (const coin of C.COINS) for (const r of lines(path.join(C.dataRoot(s), `search-${grid}-${coin}.jsonl`))) {
      const c = cases.get(`${coin}|${r.day}`);
      if (!c) continue;
      const fake = c.london.path_to_touch === "fake first" && (c.london.same_side_by_now || 0) < 4;
      if (grid === "m2" && fake) for (const eid of K1.entries) { const pl = r.plays[eid]; if (!pl || !pl.res) continue; for (const tg of K1.targets) { const v = pl.res[`${K1.stop}|${tg}`]; if (v && (v[0] === "w" || v[0] === "l") && v[6] >= FLOOR && v[6] <= 1) add(`K1|${eid}|${tg}`, { p: PERIOD(r.day), w: v[0] === "w" ? 1 : 0, R: v[7] }); } }
      const pl = r.plays["5m close"];
      if ((grid === "m1" || grid === "m4") && pl && pl.res && c.london.path_to_touch === "retrace first" && rel(c.week.d_swing, pl.side || r.side) === "with")
        for (const [g, tg] of K2.targets) if (g === grid) { const v = pl.res[`${K2.stop}|${tg}`]; if (v && (v[0] === "w" || v[0] === "l") && v[6] >= FLOOR) add(`K2|5m close|${tg}`, { p: PERIOD(r.day), w: v[0] === "w" ? 1 : 0, R: v[7] }); }
    }
  }
  const per = (tr) => [0, 1, 2].map((p) => { const x = tr.filter((t) => t.p === p); return { n: x.length, w: x.length ? x.reduce((s, t) => s + t.w, 0) / x.length : 0, r: x.length ? x.reduce((s, t) => s + t.R, 0) / x.length : 0 }; });
  const L = ["# Idea 1, round 20: levels as targets on the book's categories", "", "Written by `node cockpit/research/ideas/idea-01/levels20.js` (rules.md 2026-11-08 19:42). The racer, by period. A target replaces 1.2R only when its R a trade beats 1.2R's in every period with a win rate at most 5 points lower. 19 tries.", "", "| Category, entry, target | 2019 to 2021 | 2022 to Nov 2025 | The last year | Replaces 1.2R |", "|---|---|---|---|---|"];
  for (const [k, tr] of [...cells.entries()].sort()) {
    const [cat, eid, tg] = k.split("|"), base = per(cells.get(`${cat}|${eid}|1.2`) || []), mine = per(tr);
    const better = tg !== "1.2" && mine.every((m, i) => m.n >= 10 && m.r > base[i].r && m.w >= base[i].w - 0.05);
    L.push(`| ${cat}, ${eid}, ${tg} | ${mine.map((m) => `${m.n}, ${(100 * m.w).toFixed(1)} percent, ${m.r >= 0 ? "+" : ""}${m.r.toFixed(3)}R`).join(" | ")} | ${tg === "1.2" ? "the baseline" : better ? "yes" : "no"} |`);
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/round-p8-20.md"), L.join("\n") + "\n");
  console.log(L.slice(4).join("\n"));
}

if (require.main === module) main();
