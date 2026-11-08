// The hand sample of idea 3 (docs/ideas/idea-03/rules.md, 2026-11-07 18:35, step 2): a seeded sample of the learning set's
// case lines, 60 whose trigger came and whose path then reached the London open, 60 whose trigger came and whose path
// then went back beyond the sweep extreme, 60 with no trigger inside London. The groups are read from the case lines'
// part 8, which is why the sample is drawn after the case files and before any count.
//
// Run: node cockpit/research/ideas/idea-03/sample.js [--seed 20261107] [--n 60]
//   Writes <data home>/idea-03/learning/sample.json and prints the list.
"use strict";
const fs = require("fs");
const C = require("./common.js");

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (xs, n, r) => { const out = [], idx = new Set(); if (xs.length <= n) return xs; while (idx.size < n) idx.add(Math.floor(r() * xs.length)); for (const i of [...idx].sort((a, b) => a - b)) out.push(xs[i]); return out; };

function main() {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
  const seed = Number(opt("--seed", 20261107)), n = Number(opt("--n", 60)), dir = C.dataRoot("learning"), all = [];
  for (const f of fs.readdirSync(dir)) if (/^cases-[A-Z]+\.jsonl$/.test(f)) for (const l of fs.readFileSync(C.path.join(dir, f), "utf8").split("\n")) if (l.trim()) all.push(JSON.parse(l));
  all.sort((a, b) => a.touchAt - b.touchAt || (a.coin < b.coin ? -1 : 1));
  const r = rng(seed);
  // the groups are judged by London's close (rules.md 2026-11-07 18:48): the stop is the sweep extreme
  const toClose = (c) => Math.round((c.londonEnd - c.trigger.choch_at) / C.MIN);
  const stoppedByClose = (c) => c.happened.stoppedAfterMin != null && c.happened.stoppedAfterMin <= toClose(c);
  const openByClose = (c) => c.happened.reached.londonOpen && c.happened.reached.londonOpen.byLondonClose && (c.happened.stoppedAfterMin == null || c.happened.reached.londonOpen.minutes < c.happened.stoppedAfterMin);
  const groups = {
    reversalReachedOpen: all.filter((c) => !c.trigger.noTrigger && openByClose(c)),
    reversalTrap: all.filter((c) => !c.trigger.noTrigger && stoppedByClose(c) && (c.happened.timeToR["1"] == null || c.happened.timeToR["1"] > c.happened.stoppedAfterMin)),
    noTrigger: all.filter((c) => c.trigger.noTrigger),
  };
  const out = { idea: 3, seed, n, counts: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])), sample: {} };
  for (const [k, v] of Object.entries(groups)) out.sample[k] = pick(v, n, r).map((c) => ({ coin: c.coin, day: c.day, side: c.side, touchAt: c.touchAt, moment: c.trigger.noTrigger ? null : c.trigger.choch_at }));
  fs.writeFileSync(C.path.join(dir, "sample.json"), JSON.stringify(out, null, 1));
  console.log(`idea 3 hand sample, seed ${seed}: ${JSON.stringify(out.counts)} in the learning set, ${Object.values(out.sample).map((v) => v.length).join(" + ")} drawn`);
  for (const [k, v] of Object.entries(out.sample)) console.log(`${k}: ` + v.map((x) => `${x.coin} ${x.day}`).join(", "));
}

main();
