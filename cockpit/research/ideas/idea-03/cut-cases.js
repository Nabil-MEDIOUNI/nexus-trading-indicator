// The cut check of idea 3's case files (docs/ideas/idea-03/rules.md, 2026-11-07 18:35, grilling question 4): a seeded
// sample of case lines rebuilt from candles cut at the case's moment (the trigger's close, or the touch when there is no
// trigger) and compared with the stored line on parts 1 to 7. Part 8 (what happened) is after by definition and left out.
// A difference is a leak and fails the step.
//
// Run: node cockpit/research/ideas/idea-03/cut-cases.js <learning|check> [--n 100] [--seed 20261107]
//   Writes <data home>/idea-03/<set>/cut-cases.json. Never the sealed set.
"use strict";
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const M = require("../../../engine/market.js");
const ST = require("../../../engine/nexus-overlay.js").SETTINGS;
const CASES = require("./cases.js");
const LL = require("../../../engine/level-ledger.js");
const C = require("./common.js");

const DAY = 86400000;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const readLines = (p) => fs.readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
function diff(a, b, p = "") {
  if (a === b) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return { path: p, stored: a, rebuilt: b };
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = diff(a[k], b[k], p ? `${p}.${k}` : k); if (d) return d; }
  return null;
}
const before = (c) => { const x = Object.assign({}, c); delete x.happened; delete x.story; delete x.judgement; return x; };

function main() {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
  const n = Number(opt("--n", 100)), seed = Number(opt("--seed", 20261107)), set = args[0];
  if (!C.SETS[set] || set === "sealed") { console.error("usage: node cockpit/research/ideas/idea-03/cut-cases.js <learning|check> [--n 100] [--seed 20261107]"); process.exit(2); }
  const dir = C.dataRoot(set), from = Date.parse(C.SETS[set].from + "T00:00:00Z");
  const all = [];
  for (const f of fs.readdirSync(dir)) if (/^cases-[A-Z]+\.jsonl$/.test(f)) for (const x of readLines(C.path.join(dir, f))) all.push(x);
  all.sort((a, b) => a.touchAt - b.touchAt || (a.coin < b.coin ? -1 : 1));
  const r = rng(seed), picked = all.length <= n ? all : (() => { const idx = new Set(); while (idx.size < n) idx.add(Math.floor(r() * all.length)); return Array.from(idx).sort((a, b) => a - b).map((i) => all[i]); })();
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const out = { idea: 3, set, n: picked.length, seed, cases: all.length, differences: [] }, t0 = Date.now();
  try {
    for (const x of picked) {
      const ev = Object.assign({}, readLines(C.path.join(dir, `days-${x.coin}.jsonl`)).find((e) => e.day === x.day && e.state === "event"));
      ev.later = {}; // the event line's part that is after the touch by definition: a case field built on it shows as a difference
      const moment = x.trigger.noTrigger ? x.touchAt + C.MIN : x.trigger.choch_at;
      // every series cut at the moment: nothing that closes after it is read
      const m1 = db.prepare("SELECT t,o,h,l,c,v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(x.coin, from - 2 * DAY, moment).map((q) => ({ time: q.t, open: q.o, high: q.h, low: q.l, close: q.c, volume: q.v }));
      const b5 = db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t+300000<=? ORDER BY t").all(x.coin, from - 10 * DAY, moment).map((q) => ({ time: q.t, open: q.o, high: q.h, low: q.l, close: q.c, volume: q.v }));
      const d1 = db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf='1d' AND t>=? AND t+86400000<=? ORDER BY t").all(x.coin, from - 30 * DAY, moment).map((q) => ({ time: q.t, open: q.o, high: q.h, low: q.l, close: q.c, volume: q.v }));
      const it = M.internalStructureSeries(b5, ST.cbLength), chochs = [];
      for (let i = 0; i < b5.length; i++) if (it[i] && it[i].event && it[i].isChoch) chochs.push({ closeAt: b5[i].time + C.M5, dir: it[i].dir, close: b5[i].close, line: it[i].level });
      const rebuilt = CASES.caseOf(db, x.coin, ev, chochs, m1, d1, LL.ledger(m1))  /* the ledger over the cut 1m candles only (rules.md 21:20) */, d = diff(before(x), before(rebuilt));
      if (d) out.differences.push({ coin: x.coin, day: x.day, moment, diff: d });
    }
  } finally { db.close(); }
  out.seconds = Math.round((Date.now() - t0) / 100) / 10;
  fs.writeFileSync(C.path.join(dir, "cut-cases.json"), JSON.stringify(out, null, 1));
  console.log(`idea 3 ${set}: ${picked.length} case lines rebuilt from cut candles, ${out.differences.length} differences, ${out.seconds}s`);
  if (out.differences.length) console.log(JSON.stringify(out.differences.slice(0, 5), null, 1));
}

if (require.main === module) main();
