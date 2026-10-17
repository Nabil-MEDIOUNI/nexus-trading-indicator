// The accepted setups of an iteration together, 2019-01-01 to 2026-10-17: each one's trades (one per coin at a time), by window and
// year, the trade lengths, the longest losing run, the deepest fall, and all of them traded together (one trade per coin at a time
// across the setups, the first order wins). Description only: nothing is chosen here.
//   node cockpit/research/session-edge2/portfolio.js <iteration name>
"use strict";
const fs = require("fs"), path = require("path");
const Q = require("./search.js");
const S = require("../session-edge/lib.js");

const name = process.argv[2] || "i2", dir = path.join(__dirname, process.env.SE2_V || "v2", name);
const acc = JSON.parse(fs.readFileSync(path.join(dir, "accepted.json"), "utf8"));
const rows = Q.load(() => true);
const E = require("../../engine/session-edge2.js");
const nameOf = (c) => `${c.pair} ${c.before} ${c.first === 1 ? "high" : "low"} ${c.kind} [${c.filters.join(" + ")}] ${c.key}`;
function tradesOf(c) {
  const out = [];
  for (const r of rows) {
    if (r.pair !== c.pair || r.first !== c.first || (c.before !== "any" && r.before !== c.before)) continue;
    const x = r.k && r.k[c.kind];
    if (!x || !c.filters.every((f) => E.feature(x, f, c.key))) continue;
    const v = x.res[c.key];
    if (!v || v[0] == null) continue;
    out.push({ setup: nameOf(c), coin: r.coin, w: r.w, R: v[0], filledAt: r.start + v[1] * 60000, exitAt: v[2] == null ? null : r.start + v[2] * 60000, hours: v[2] == null ? null : (v[2] - v[1]) / 60 });
  }
  return S.oneAtATime(out);
}
function stats(list) {
  list = list.slice().sort((a, z) => (a.exitAt || a.filledAt) - (z.exitAt || z.filledAt));
  let eq = 0, peak = 0, dd = 0, run = 0, worst = 0;
  for (const t of list) { eq += t.R; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); if (t.R <= 0) worst = Math.max(worst, ++run); else run = 0; }
  const m = S.measure(list.map((t) => t.R)), h = list.map((t) => t.hours).filter((x) => x != null).sort((a, z) => a - z);
  const years = {};
  for (const t of list) { const y = new Date(t.filledAt).getUTCFullYear(); (years[y] ||= []).push(t.R); }
  return { n: m.n, win: m.win, avgR: m.avgR, sumR: eq, maxDrawdownR: dd, longestLosing: worst, medianHours: h[Math.floor(h.length / 2)], over24h: h.filter((x) => x > 24).length / (h.length || 1), years: Object.fromEntries(Object.entries(years).map(([y, rs]) => [y, { n: rs.length, win: rs.filter((r) => r > 0).length / rs.length, R: rs.reduce((a, b) => a + b, 0) }])) };
}
const per = acc.map((c) => ({ setup: nameOf(c), ...stats(tradesOf(c)) }));
const all = S.oneAtATime(acc.flatMap(tradesOf));
const together = stats(all);
const shared = acc.flatMap(tradesOf).length - all.length;
fs.writeFileSync(path.join(dir, "portfolio.json"), JSON.stringify({ per, together, sharedTrades: shared }, null, 1));
for (const p of per) console.log(`${p.setup}\n   ${p.n} trades, ${(100 * p.win).toFixed(0)}% won, ${p.avgR.toFixed(3)}R a trade, ${p.sumR.toFixed(0)}R, deepest fall ${p.maxDrawdownR.toFixed(1)}R, longest losing run ${p.longestLosing}, median ${p.medianHours.toFixed(1)} h, over 24h ${(100 * p.over24h).toFixed(0)}%`);
console.log(`\nTOGETHER (one trade per coin at a time): ${together.n} trades, ${(100 * together.win).toFixed(1)}% won, ${together.avgR.toFixed(3)}R a trade, ${together.sumR.toFixed(0)}R, deepest fall ${together.maxDrawdownR.toFixed(1)}R, longest losing run ${together.longestLosing}, ${shared} trades left out as the same coin was busy`);
for (const [y, v] of Object.entries(together.years)) console.log(`   ${y}: ${v.n} trades, ${(100 * v.win).toFixed(0)}% won, ${v.R.toFixed(1)}R`);
