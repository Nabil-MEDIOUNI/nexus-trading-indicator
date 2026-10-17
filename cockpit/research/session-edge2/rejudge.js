// Iteration 1's accepted setups read again on the corrected labelling run (D140: the features at the trade's own confirmation, the
// session box never split by a gap), on every window: the training years, 2017 to 2018, 2019 to 2022 and the check year. A
// description of what the fixes changed, not a judgement (iteration 2 judges its own candidates).
//   node cockpit/research/session-edge2/rejudge.js  -> v2/i1-reread.json and the table
"use strict";
const fs = require("fs"), path = require("path");
const Q = require("./search.js");
const E = require("../../engine/session-edge2.js");
const S = require("../session-edge/lib.js");

const acc = JSON.parse(fs.readFileSync(path.join(__dirname, "v1", "i1", "accepted.json"), "utf8"));
const rows = Q.load(() => true);
const nameOf = (c) => `${c.pair} ${c.before} ${c.first === 1 ? "high" : "low"} ${c.kind} [${c.filters.join(" + ")}] ${c.key}`;
function tradesOf(c, keep) {
  const out = [];
  for (const r of rows) {
    if (!keep(r) || r.pair !== c.pair || r.first !== c.first || (c.before !== "any" && r.before !== c.before)) continue;
    const x = r.k && r.k[c.kind];
    if (!x || !c.filters.every((f) => E.feature(x, f, c.key))) continue;
    const v = x.res[c.key];
    if (!v || v[0] == null) continue;
    out.push({ coin: r.coin, R: v[0], filledAt: r.start + v[1] * 60000, exitAt: v[2] == null ? null : r.start + v[2] * 60000 });
  }
  return S.oneAtATime(out);
}
const W = { train: (r) => typeof r.w === "number", y1718: (r) => r.w === "early1", y1922: (r) => r.w === "early", check: (r) => r.w === "check" };
const out = acc.map((c) => {
  const o = { setup: nameOf(c), before: { train: { n: c.n, win: c.win, avgR: c.avgR }, y1922: c.early, check: c.check } };
  for (const [k, keep] of Object.entries(W)) o[k] = S.measure(tradesOf(c, keep).map((t) => t.R));
  return o;
});
fs.writeFileSync(path.join(__dirname, "v2", "i1-reread.json"), JSON.stringify(out, null, 1));
const p = (m) => (m && m.n ? `${m.n} ${Math.round(100 * m.win)}% ${m.avgR >= 0 ? "+" : ""}${m.avgR.toFixed(2)}R` : "-");
for (const o of out) console.log(`${o.setup}\n   before: train ${p(o.before.train)}, 2019-22 ${p(o.before.y1922)}, check ${p(o.before.check)}\n   now:    train ${p(o.train)}, 2017-18 ${p(o.y1718)}, 2019-22 ${p(o.y1922)}, check ${p(o.check)}`);
