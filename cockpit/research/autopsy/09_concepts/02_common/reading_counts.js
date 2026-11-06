// The counts of the chart reading (SPEC section 3): reads the 45 summaries reading-<coin>.json that reading.js wrote for the
// three sets, sums the count of every state of every factor column per set, checks every coin's rows against its touch table
// and its file size, and prints the learning set's table of states and shares (the table of 02_common/reading.md).
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/reading_counts.js
// Writes %LOCALAPPDATA%/nexus-research/research/concepts/reading-counts.json and prints the table in Markdown.
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("./events.js");
const R = require("./reading.js");

const out = { sets: {} };
for (const set of Object.keys(E.SETS)) {
  const o = { coins: 0, coinsWithRows: 0, rows: 0, touchRows: 0, row5Differ: 0, sizeMismatch: [], runtimeSec: 0, counts: {} };
  for (const coin of E.COINS) {
    const dir = path.join(E.OUT_ROOT, set), f = path.join(dir, `reading-${coin}.json`);
    if (!fs.existsSync(f)) continue;
    const j = JSON.parse(fs.readFileSync(f, "utf8"));
    o.coins++; if (j.n) o.coinsWithRows++;
    o.rows += j.n; o.touchRows += j.touchRows; o.row5Differ += j.row5Differ; o.runtimeSec += j.runtimeSec;
    const size = fs.statSync(path.join(dir, `reading-${coin}.f32`)).size;
    if (size !== j.n * j.cols.length * 4 || j.cols.length !== R.NC) o.sizeMismatch.push(coin);
    for (const [c, m] of Object.entries(j.counts)) { const t = (o.counts[c] ||= {}); for (const [k, v] of Object.entries(m)) t[k] = (t[k] || 0) + v; }
  }
  o.runtimeSec = +o.runtimeSec.toFixed(1);
  out.sets[set] = o;
}
fs.writeFileSync(path.join(E.OUT_ROOT, "reading-counts.json"), JSON.stringify(out, null, 1));

// the learning set's table: each factor, its columns, their states with their shares (NaN is no data)
const L = out.sets.learning, fmt = (x) => (100 * x).toFixed(1);
const order = (keys) => keys.sort((a, b) => (a === "NaN" ? 1 : b === "NaN" ? -1 : Number(a) - Number(b)));
const lines = ["| # | Step | Factor | Column | States and their shares in percent of the rows |", "|---|---|---|---|---|"];
let withData = 0;
for (const f of R.FACTORS) {
  let any = false;
  for (const c of f.cols) {
    const m = L.counts[c] || {}, n = Object.values(m).reduce((a, b) => a + b, 0);
    const cells = order(Object.keys(m)).map((k) => `${k === "NaN" ? "no data" : k} ${fmt(m[k] / n)}`);
    if (Object.keys(m).some((k) => k !== "NaN")) any = true;
    lines.push(`| ${f.n} | ${f.step} | ${f.factor} | \`${c}\` | ${cells.join(", ")} |`);
  }
  if (any) withData++;
}
console.log(JSON.stringify(Object.fromEntries(Object.entries(out.sets).map(([k, v]) => [k, { coins: v.coins, coinsWithRows: v.coinsWithRows, rows: v.rows, touchRows: v.touchRows, row5Differ: v.row5Differ, sizeMismatch: v.sizeMismatch, runtimeSec: v.runtimeSec }]))));
console.log(`factors with data on the learning set: ${withData} of ${R.FACTORS.length}`);
console.log(lines.join("\n"));
