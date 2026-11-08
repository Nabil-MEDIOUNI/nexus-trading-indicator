// The 5m reversal lead of phase 4 (docs/ideas/idea-03/rules.md, 2026-11-08 11:49, round 5 read): the trader's 5m trade (B0)
// on the days London retraced first before the touch and the daily swing points the trade's way, written as a setup of
// its own (B0RD) so the scoreboard reads it with the locked trades.
//
// Run: node cockpit/research/ideas/idea-03/derive.js
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const rel = (v, s) => (v === "up" ? (s === 1 ? "with" : "against") : v === "down" ? (s === -1 ? "with" : "against") : null);
for (const set of ["unseen", "learning", "sealed"]) {
  const dir = C.dataRoot(set), cases = new Map();
  for (const coin of C.COINS) for (const c of lines(path.join(dir, `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
  const out = lines(path.join(dir, "play3-B0.jsonl")).filter((t) => { const c = cases.get(`${t.coin}|${t.day}`); return c && c.london.path_to_touch === "retrace first" && rel(c.week.d_swing, t.side) === "with"; }).map((t) => ({ ...t, setup: "B0RD" }));
  fs.writeFileSync(path.join(dir, "play3-B0RD.jsonl"), out.map((x) => JSON.stringify(x)).join("\n") + "\n");
  console.log(`B0RD ${set}: ${out.length}`);
}
