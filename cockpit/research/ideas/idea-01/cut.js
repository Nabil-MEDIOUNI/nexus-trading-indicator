// The cut test of idea 1's event table (docs/ideas/idea-01/rules.md, 2026-11-07 18:00, step 1): a seeded sample of events
// of a set rebuilt from candles cut at the touch minute (the earlier study's cut.js rebuild, known and diff, unchanged) and compared
// with the stored line on every field known at the touch. A difference is a leak and fails the step.
//
// Run: node cockpit/research/ideas/idea-01/cut.js <learning|check> [--n 1000] [--seed 20261107]
//   Writes <data home>/idea-01/<set>/cut.json and cut-differences.jsonl. Never the sealed set.
"use strict";
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const F = require("../lib/find.js");
const E = require("../lib/levels.js");
const CUT = require("./event/cut.js");
const C = require("./common.js");

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const readLines = (p) => fs.readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));

function main() {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
  const n = Number(opt("--n", 1000)), seed = Number(opt("--seed", 20261107)), set = args[0];
  if (!C.SETS[set] || set === "sealed") { console.error("usage: node cockpit/research/ideas/idea-01/cut.js <learning|check> [--n 1000] [--seed 20261107]"); process.exit(2); }
  const dir = C.dataRoot(set), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z");
  const others = JSON.parse(fs.readFileSync(C.path.join(dir, "cores.json"), "utf8")), silences = JSON.parse(fs.readFileSync(C.path.join(dir, "silences.json"), "utf8"));
  const events = [];
  for (const f of fs.readdirSync(dir)) if (/^days-[A-Z]+\.jsonl$/.test(f)) for (const x of readLines(C.path.join(dir, f))) if (x.state === "event") events.push(x);
  events.sort((a, b) => a.touchAt - b.touchAt || (a.coin < b.coin ? -1 : 1));
  const r = rng(seed), picked = events.length <= n ? events : (() => { const idx = new Set(); while (idx.size < n) idx.add(Math.floor(r() * events.length)); return Array.from(idx).sort((a, b) => a - b).map((i) => events[i]); })();
  const byCoin = {};
  for (const x of picked) (byCoin[x.coin] = byCoin[x.coin] || []).push(x);
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const t0 = Date.now(), out = { idea: 3, set, n: picked.length, seed, events: events.length, differences: [], perCoin: {} }, dfile = C.path.join(dir, "cut-differences.jsonl");
  let done = 0;
  fs.writeFileSync(dfile, "");
  try {
    for (const coin of Object.keys(byCoin).sort()) {
      const c = F.load(db, coin, from, to), refC = F.load(db, E.refCoinOf(coin), from, to);
      let same = 0;
      for (const x of byCoin[coin]) {
        const line = CUT.rebuild(c, refC, others, silences, x, from, to), d = CUT.diff(CUT.known(x), line ? CUT.known(line) : null);
        if (d) { const rec = { coin, day: x.day, side: x.side, touchAt: x.touchAt, diff: d }; out.differences.push(rec); fs.appendFileSync(dfile, JSON.stringify(rec) + "\n"); } else same++;
        if (++done % 100 === 0) console.log(`${done}/${picked.length}, ${out.differences.length} differences, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      }
      out.perCoin[coin] = { n: byCoin[coin].length, same };
    }
  } finally { db.close(); }
  out.seconds = Math.round((Date.now() - t0) / 100) / 10;
  fs.writeFileSync(C.path.join(dir, "cut.json"), JSON.stringify(out, null, 1));
  console.log(`idea 1 ${set}: ${picked.length} events rebuilt from cut candles, ${out.differences.length} differences, ${out.seconds}s`);
  if (out.differences.length) console.log(JSON.stringify(out.differences.slice(0, 5), null, 1));
}

if (require.main === module) main();
