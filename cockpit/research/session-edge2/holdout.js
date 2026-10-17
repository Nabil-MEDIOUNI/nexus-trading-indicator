// The hold outs of the second round (D139): each candidate of an iteration judged once on the years 2019-01-01 to 2022-10-17 (never
// read by the program) and on the check year 2025-10-17 to 2026-10-17, one trade per coin at a time.
//   node cockpit/research/session-edge2/holdout.js <iteration name>
// Writes v1/<iteration>/holdout.csv and accepted.json.
//
// DECISION RULES, written before the first run (do not edit after seeing results):
//  S2  A candidate is accepted when, on each hold out, it has at least 40 trades, a win rate of at least 47 percent and an
//      expectancy above 0. S3 each candidate is judged once; every candidate's numbers are written, accepted or not.
"use strict";
const fs = require("fs"), path = require("path");
const H = require("../lib/harness.js");
const Q = require("./search.js");
const S = require("../session-edge/lib.js");

const name = process.argv[2] || "i1", dir = path.join(__dirname, "v1", name);
const cands = JSON.parse(fs.readFileSync(path.join(dir, "candidates.json"), "utf8"));
const done = fs.existsSync(path.join(dir, "holdout.csv"));
if (done && !process.env.SE2_AGAIN) throw new Error(`${name}: its hold outs were read already (S3: once)`);
H.register("session-edge2-holdout", __filename, { iteration: name, holdouts: "2019-01-01..2022-10-17, 2025-10-17..2026-10-17" });
const rows = Q.load((r) => r.w === "early" || r.w === "check");
const test = (x, f) => (f[0] === "!" ? !x.f[f.slice(1)] : !!x.f[f]);
// the trades of a candidate on a set of rows, one per coin at a time
function tradesOf(c, list) {
  const out = [];
  for (const r of list) {
    if (r.pair !== c.pair || r.first !== c.first || (c.before !== "any" && r.before !== c.before)) continue;
    const x = r.k && r.k[c.kind];
    if (!x || !c.filters.every((f) => test(x, f))) continue;
    const v = x.res[c.key];
    if (!v || v[0] == null) continue;
    out.push({ coin: r.coin, R: v[0], filledAt: r.start + v[1] * 60000, exitAt: v[2] == null ? null : r.start + v[2] * 60000, group: r.group });
  }
  return S.oneAtATime(out);
}
const early = rows.filter((r) => r.w === "early"), check = rows.filter((r) => r.w === "check");
const out = [], accepted = [];
for (const c of cands) {
  const a = S.measure(tradesOf(c, early).map((t) => t.R)), b = S.measure(tradesOf(c, check).map((t) => t.R));
  const ok = (m) => m.n >= 40 && m.win >= 0.47 && m.avgR > 0;
  const acc = ok(a) && ok(b);
  const row = { pair: c.pair, before: c.before, first: c.first === 1 ? "high" : "low", kind: c.kind, filters: c.filters.join(" + "), key: c.key, trainN: c.n, trainWin: c.win, trainR: c.avgR, earlyN: a.n, earlyWin: a.win, earlyR: a.avgR, checkN: b.n, checkWin: b.win, checkR: b.avgR, accepted: acc };
  out.push(row);
  if (acc) accepted.push({ ...c, early: a, check: b });
}
S.csv(path.join(dir, "holdout.csv"), out);
fs.writeFileSync(path.join(dir, "accepted.json"), JSON.stringify(accepted, null, 1));
const res = { iteration: name, candidates: cands.length, accepted: accepted.length, list: accepted.map((c) => `${c.pair} ${c.before} ${c.first === 1 ? "high" : "low"} ${c.kind} [${c.filters.join(" + ")}] ${c.key}: train ${(100 * c.win).toFixed(0)}% ${c.avgR.toFixed(2)}R on ${c.n}, 2019-2022 ${(100 * c.early.win).toFixed(0)}% ${c.early.avgR.toFixed(2)}R on ${c.early.n}, check ${(100 * c.check.win).toFixed(0)}% ${c.check.avgR.toFixed(2)}R on ${c.check.n}`) };
H.record("session-edge2-holdout", res);
console.log(JSON.stringify(res, null, 1));
