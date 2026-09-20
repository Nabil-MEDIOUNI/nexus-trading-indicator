#!/usr/bin/env node
// Does the direction of the sweep trade hold over time? Half-year table over the full 1500 day history (13 coins).
// "follow" trades with the CHoCH after a sweep (the engine's sweep style). "against" trades the other way (continues the sweep).
// Gross R, before fees. A stable edge would keep the same sign in every period.
//   node research/regimes.js
const L = require("./lib.js");
const X = require("./common.js");
const D = X.open("candidates_long");
const { C, n } = D;
const fmt = X.fmt;
const follow = (i) => C.counter[i] === 0 && C.pierceOpp[i] === 1 && C.closeBack[i] === 1 && C.bos[i] === 0;
const against = (i) => C.counter[i] === 1 && C.pierceSame[i] === 1 && C.holdSame[i] === 0 && C.bos[i] === 0;
const brk = (i) => C.counter[i] === 0 && C.pierceSame[i] === 1 && C.holdSame[i] === 1;
const cfgs = ["atr15@2R", "leg@3R"].map((id) => D.cfgs.find((c) => c.id === id));
const HALF = 182.6;
console.log("Half-year table, all 13 coins, gross R per trade before fees (one trade per killzone and direction).");
console.log("period starts".padEnd(14) + cfgs.map((c) => `| ${c.id}: follow    against   break-and-hold `).join(""));
const rows = [];
for (let s = D.dMin; s < D.dMax; s += HALF) {
  const e = s + HALF, line = [new Date(s * 86400000).toISOString().slice(0, 10).padEnd(14)];
  for (const cf of cfgs) {
    const cell = [follow, against, brk].map((p) => {
      const idx = X.pick(D, (i) => C.day[i] >= s && C.day[i] < e && p(i), cf, 0.0005);
      if (idx.length < 50) return "   n/a (" + idx.length + ")   ";
      const st = X.summarize(D, idx, cf, 0.0005);
      return `${fmt(st.gross)} (${String(st.n).padStart(4)})`;
    });
    line.push("| " + cell.join("  "));
  }
  console.log(line.join(" "));
}
console.log("\nIf the sign of follow and against flips from period to period, no fixed direction rule is safe to trade.");
