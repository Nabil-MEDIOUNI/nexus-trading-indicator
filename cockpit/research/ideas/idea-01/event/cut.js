// The cut test of the earlier study's event table (written for an earlier study on 2026-11-06, now the event code of idea 1, rules.md 2026-11-06 12:00 point 4, lesson 3): for a
// seeded sample of events, the day's line is built again from candles cut at the touch minute (lib/levels.js cutAt:
// the 1m candles up to and including the touch minute, every higher candle closed by its open, the forming one rebuilt from
// the minutes before), the other coins' touches known by then (cutCores) and the silences begun by then, and compared with
// the stored line on every field known at the touch. Left out of the comparison: `later` (after the touch by definition),
// `touch` and `wider` (they hold the other level's later touch). A difference is a leak.
//
// Run: node cockpit/research/ideas/idea-01/event/cut.js <discovery|checkEth> [--n 1000] [--seed 20261106]
//   Writes <root>/<set>/cut.json and cut-differences.jsonl. Never the held out set.
"use strict";
const fs = require("fs");
const path = require("path");
const E = require("../../lib/levels.js");
const F = require("../../lib/find.js");
const E2 = require("./events.js");
const C = require("./common.js");

// the first difference between two values, as a path, or null
function diff(a, b, p = "") {
  if (a === b) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return { path: p, stored: a, rebuilt: b };
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) { const d = diff(a[k], b[k], p ? `${p}.${k}` : k); if (d) return d; }
  return null;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const readLines = (p) => fs.readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const known = (line) => { const x = Object.assign({}, line); delete x.later; delete x.touch; delete x.wider; return x; };

// the line of one event rebuilt from what is known at its touch minute
function rebuild(c, refC, others, silences, x, from, to) {
  const T = x.touchAt, ctx = E.prepare(E.cutAt(c, T), from, to);
  const ref = refC && refC.b5.length ? E.reference(E.cutAt(refC, T)) : null;
  const core = ctx.cores.find((y) => y.day === x.day);
  return core ? E2.dayLine(ctx, core, E.cutCores(others, T), ref, silences.filter((s) => s[0] < T)) : null;
}

function main() {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
  const n = Number(opt("--n", 1000)), seed = Number(opt("--seed", 20261106)), set = args[0];
  if (!C.SETS[set] || C.SEALED.has(set)) { console.error("usage: node cut.js <discovery|checkEth> [--n 1000] [--seed 20261106]"); process.exit(2); }
  const dir = C.dataRoot(set), [fromDay, toDay] = C.SETS[set], from = Date.parse(fromDay + "T00:00:00Z"), to = Date.parse(toDay + "T00:00:00Z");
  const others = JSON.parse(fs.readFileSync(path.join(dir, "cores.json"), "utf8")), silences = JSON.parse(fs.readFileSync(path.join(dir, "silences.json"), "utf8"));
  const events = [];
  for (const f of fs.readdirSync(dir)) if (/^days-[A-Z]+\.jsonl$/.test(f)) for (const x of readLines(path.join(dir, f))) if (x.state === "event") events.push(x);
  events.sort((a, b) => a.touchAt - b.touchAt || (a.coin < b.coin ? -1 : 1));
  const r = rng(seed), picked = events.length <= n ? events : (() => { const idx = new Set(); while (idx.size < n) idx.add(Math.floor(r() * events.length)); return Array.from(idx).sort((a, b) => a - b).map((i) => events[i]); })();
  const byCoin = {};
  for (const x of picked) (byCoin[x.coin] = byCoin[x.coin] || []).push(x);
  const { DatabaseSync } = require("node:sqlite");
  const H = require("../../../../tools/data-home.js");
  const db = new DatabaseSync(H.historyDb(), { readOnly: true });
  const t0 = Date.now(), out = { set, n: picked.length, seed, events: events.length, differences: [], perCoin: {} }, dfile = path.join(dir, "cut-differences.jsonl");
  let done = 0;
  fs.writeFileSync(dfile, "");
  try {
    for (const coin of Object.keys(byCoin).sort()) {
      const c = F.load(db, coin, from, to), refCoin = E.refCoinOf(coin), refC = F.load(db, refCoin, from, to);
      let same = 0;
      for (const x of byCoin[coin]) {
        const line = rebuild(c, refC, others, silences, x, from, to), d = diff(known(x), line ? known(line) : null);
        if (d) { const rec = { coin, day: x.day, side: x.side, touchAt: x.touchAt, diff: d }; out.differences.push(rec); fs.appendFileSync(dfile, JSON.stringify(rec) + "\n"); } else same++;
        if (++done % 50 === 0) console.log(`${done}/${picked.length}, ${out.differences.length} differences, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      }
      out.perCoin[coin] = { n: byCoin[coin].length, same };
    }
  } finally { db.close(); }
  out.seconds = Math.round((Date.now() - t0) / 100) / 10;
  fs.writeFileSync(path.join(dir, "cut.json"), JSON.stringify(out, null, 1));
  console.log(`${set}: ${picked.length} events rebuilt from cut candles, ${out.differences.length} differences, ${out.seconds}s`);
  if (out.differences.length) console.log(JSON.stringify(out.differences.slice(0, 5), null, 1));
}

if (require.main === module) main();
module.exports = { rebuild, known, diff };
