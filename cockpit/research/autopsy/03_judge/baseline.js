// A4 of the autopsy program (D145): the random baseline of a list of rules' trades. For every trade a random candle of the same
// coin and window, entered the same way on the same side with the same stop and target distances (edge-lib.baseline, seeded).
//   node cockpit/research/autopsy/03_judge/baseline.js in.json out.json
// in.json: { rules: { "<rule id>": [{ coin, time, side, entry, stop, target, window, weekday, tf }] } }
// out.json: { "<rule id>": { n, win, avgR } }
"use strict";
const fs = require("fs");
const L = require("../../edge/lib/edge-lib.js");
const [inFile, outFile] = process.argv.slice(2);
const input = JSON.parse(fs.readFileSync(inFile, "utf8"));
const out = {};
let k = 0;
for (const [id, trades] of Object.entries(input.rules)) {
  const tf = trades.length && trades[0].tf === "15m" ? "15m" : "5m";
  const base = L.baseline(trades, tf, 11 + k++);
  const m = L.measure(base);
  out[id] = { n: m.n, win: m.win, avgR: m.avgR };
  process.stderr.write(".");
}
process.stderr.write("\n");
fs.writeFileSync(outFile, JSON.stringify(out));
console.log(JSON.stringify({ rules: Object.keys(out).length }));
