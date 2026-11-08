// Phase 8 round 5 (docs/ideas/idea-01/rules.md): the pullback entries of the map (rows E9 to E12, S7), the trader's own fib
// tool among them. For every moment of every path (the 5m and 15m change of character, the first 5m and 15m close beyond, the
// first 5m and 15m break), the leg is drawn from the extreme behind it (the sweep for a reversal, the far side for a
// continuation) to the furthest price of the trade's way up to the moment's close, on the moment's own timeframe:
//   - the trader's fib (1 at the leg's start, 0 at its end): limits at 0.5, 0.618, 0.705 and 0.79, targets at -0.236 and -0.618
//   - the fair value gap the leg left (engine/order-blocks.js legFvg), a limit at its near edge
//   - the order block of the leg (findOrderBlocks, the trade's way, formed inside the leg, not closed through), a limit at
//     its near edge, its far edge kept for the stop
// Each is written as a path record for search.js, the limit armed at the moment's close until London's close.
//
// Run: node cockpit/research/ideas/idea-01/pullmoments.js <unseen|learning|sealed>
//   Writes <data home>/idea-01/<set>/pull-paths.jsonl
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const OB = require("../../../engine/order-blocks.js");
const C = require("./common.js");

const MIN = 60000, DAY = 86400000, FIBS = [0.5, 0.618, 0.705, 0.79], EXT = [-0.236, -0.618];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

// the leg and its pullback entries for one moment, on bars of tfMs (only candles closed by the moment's close)
function pullbacks(p, bars, tfMs, obs, fvgs) {
  const side = p.side, i0 = Math.max(0, at(bars, p.touchAt - tfMs + 1)), ic = at(bars, p.closeAt - tfMs);
  if (ic >= bars.length || bars[ic].time + tfMs !== p.closeAt || ic < i0) return [];
  const start = p.extreme;
  let end = null;
  for (let i = i0; i <= ic; i++) { const v = side === 1 ? bars[i].high : bars[i].low; if (end === null || side * (v - end) > 0) end = v; }
  if (end === null || !(side * (end - start) > 0)) return [];
  const close = bars[ic].close, fib = (c) => end + c * (start - end), ext = EXT.map((c) => ({ kind: `fib ${c}`, price: fib(c) }));
  const out = [];
  const add = (name, line, extraLevels = []) => { if (side * (close - line) > 0 && side * (line - start) > 0) out.push({ ...p, path: `${p.path} ${name}`, line, legEnd: end, levels: [...p.levels, ...ext, ...extraLevels] }); };
  for (const c of FIBS) add(`fib ${c}`, fib(c));
  // the latest gap of the trade's way formed inside the leg, as engine/order-blocks.js legFvg reads it (found once per coin)
  const gap = fvgs.filter((z) => z.dir === side && z.impulseIdx >= i0 && z.formedIdx <= ic).pop();
  if (gap) add("gap", side === 1 ? gap.hi : gap.lo);
  const ob = obs.filter((z) => z.dir === side && z.impulseIdx >= i0 && z.formedIdx <= ic && OB.validAt(z, p.closeAt)).pop();
  if (ob) add("order block", side === 1 ? ob.hi : ob.lo, [{ kind: "OB far", price: side === 1 ? ob.lo : ob.hi }]);
  return out;
}

function main() {
  const set = process.argv[2];
  if (!["unseen", "learning", "sealed"].includes(set)) { console.error("usage: node cockpit/research/ideas/idea-01/pullmoments.js <unseen|learning|sealed>"); process.exit(2); }
  const dir = C.dataRoot(set), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z"), t0 = Date.now();
  const moments = [...lines(path.join(dir, "paths.jsonl")), ...lines(path.join(dir, "cont-paths.jsonl"))];
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const out = [];
  try {
    for (const coin of C.COINS) {
      const mine = moments.filter((p) => p.coin === coin);
      if (!mine.length) continue;
      const frames = {};
      for (const [tf, ms] of [["5m", 5 * MIN], ["15m", 15 * MIN]]) {
        const bars = db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from - 20 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
        frames[tf] = { bars, ms, obs: OB.annotate(OB.findOrderBlocks(bars, ms), bars, ms), fvgs: OB.findFVGs(bars, ms) };
      }
      for (const p of mine) { const F = /15m/.test(p.path) ? frames["15m"] : frames["5m"]; out.push(...pullbacks(p, F.bars, F.ms, F.obs, F.fvgs)); }
      console.log(`${coin}: ${out.length} pullback moments so far, ${Math.round((Date.now() - t0) / 1000)}s`);
    }
  } finally { db.close(); }
  fs.writeFileSync(path.join(dir, "pull-paths.jsonl"), out.map((x) => JSON.stringify(x)).join("\n") + "\n");
  console.log(`${set}: ${out.length} pullback moments from ${moments.length} moments in ${Math.round((Date.now() - t0) / 1000)}s`);
}

module.exports = { pullbacks };
if (require.main === module) main();
