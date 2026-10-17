// The hold outs of the second round (D139): each candidate of an iteration judged once on the years 2019-01-01 to 2022-10-17 (never
// read by the program) and on the check year 2025-10-17 to 2026-10-17, one trade per coin at a time.
//   node cockpit/research/session-edge2/holdout.js <iteration name>
// Writes v1/<iteration>/holdout.csv and accepted.json.
//
// Iteration 1 was judged on 2019 to 2022 and the check year (ledger `session-edge2-holdout`, its rules recorded there). From
// iteration 2 (the ledger `session-edge2-holdout-<iteration>`):
// DECISION RULES, written before the first run of iteration 2 (do not edit after seeing results):
//  S2  A candidate is accepted when it holds on 2017-01-01 to 2018-12-31, never read before (at least 30 trades, a win rate of at
//      least 50 percent, an expectancy above 0), and also on 2019-01-01 to 2022-10-17 and on the check year (each at least 40
//      trades, 47 percent, above 0: both read once for iteration 1, the second guard). S3 each candidate is judged once; every
//      candidate's numbers are written, accepted or not.
//  Iteration 3 (written before its hold outs were read; iteration 1's setups re-read on 2017 to 2018 had 6 to 44 trades each, the
//      years are thin: four coins): 2017 to 2018 is required as above when the candidate has at least 30 trades there, and read and
//      reported when it has fewer; 2019 to 2022 and the check year are required as above.
"use strict";
const fs = require("fs"), path = require("path");
const H = require("../lib/harness.js");
const Q = require("./search.js");
const E = require("../../engine/session-edge2.js");
const S = require("../session-edge/lib.js");

const name = process.argv[2] || "i2", dir = path.join(__dirname, "v2", name);
const cands = JSON.parse(fs.readFileSync(path.join(dir, "candidates.json"), "utf8"));
const done = fs.existsSync(path.join(dir, "holdout.csv"));
if (done && !process.env.SE2_AGAIN) throw new Error(`${name}: its hold outs were read already (S3: once)`);
H.register("session-edge2-holdout-" + name, __filename, { iteration: name, holdouts: "2017-01-01..2018-12-31, 2019-01-01..2022-10-17, 2025-10-17..2026-10-17" });
const rows = Q.load((r) => r.w === "early1" || r.w === "early" || r.w === "check");
// the trades of a candidate on a set of rows, one per coin at a time
function tradesOf(c, list) {
  const out = [];
  for (const r of list) {
    if (r.pair !== c.pair || r.first !== c.first || (c.before !== "any" && r.before !== c.before)) continue;
    const x = r.k && r.k[c.kind];
    if (!x || !c.filters.every((f) => E.feature(x, f, c.key))) continue;
    const v = x.res[c.key];
    if (!v || v[0] == null) continue;
    out.push({ coin: r.coin, R: v[0], filledAt: r.start + v[1] * 60000, exitAt: v[2] == null ? null : r.start + v[2] * 60000, group: r.group });
  }
  return S.oneAtATime(out);
}
const early1 = rows.filter((r) => r.w === "early1"), early = rows.filter((r) => r.w === "early"), check = rows.filter((r) => r.w === "check");
const out = [], accepted = [];
for (const c of cands) {
  const a0 = S.measure(tradesOf(c, early1).map((t) => t.R)), a = S.measure(tradesOf(c, early).map((t) => t.R)), b = S.measure(tradesOf(c, check).map((t) => t.R));
  const ok = (m) => m.n >= 40 && m.win >= 0.47 && m.avgR > 0;
  const gate1718 = name === "i3" ? a0.n < 30 || (a0.win >= 0.5 && a0.avgR > 0) : a0.n >= 30 && a0.win >= 0.5 && a0.avgR > 0;
  const acc = gate1718 && ok(a) && ok(b);
  const row = { pair: c.pair, before: c.before, first: c.first === 1 ? "high" : "low", kind: c.kind, filters: c.filters.join(" + "), key: c.key, trainN: c.n, trainWin: c.win, trainR: c.avgR, y1718N: a0.n, y1718Win: a0.win, y1718R: a0.avgR, earlyN: a.n, earlyWin: a.win, earlyR: a.avgR, checkN: b.n, checkWin: b.win, checkR: b.avgR, accepted: acc };
  out.push(row);
  if (acc) accepted.push({ ...c, early1: a0, early: a, check: b });
}
S.csv(path.join(dir, "holdout.csv"), out);
fs.writeFileSync(path.join(dir, "accepted.json"), JSON.stringify(accepted, null, 1));
const res = { iteration: name, candidates: cands.length, accepted: accepted.length, list: accepted.map((c) => `${c.pair} ${c.before} ${c.first === 1 ? "high" : "low"} ${c.kind} [${c.filters.join(" + ")}] ${c.key}: train ${(100 * c.win).toFixed(0)}% ${c.avgR.toFixed(2)}R on ${c.n}, 2017-2018 ${(100 * c.early1.win).toFixed(0)}% ${c.early1.avgR.toFixed(2)}R on ${c.early1.n}, 2019-2022 ${(100 * c.early.win).toFixed(0)}% ${c.early.avgR.toFixed(2)}R on ${c.early.n}, check ${(100 * c.check.win).toFixed(0)}% ${c.check.avgR.toFixed(2)}R on ${c.check.n}`) };
H.record("session-edge2-holdout-" + name, res);
console.log(JSON.stringify(res, null, 1));
