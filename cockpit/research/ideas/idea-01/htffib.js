// Phase 8 round 6a (docs/ideas/idea-01/rules.md, 2026-11-08 16:15): the trader's fib in its place. On 1H and 4H the
// internal leg (the last confirmed internal pivot high and pivot low of engine/market.js's internal structure, the
// indicator's length, by the moment's close). On 5m and 15m the swing leg (the entry state's last two swing points). The fib:
// 0 at the trade's far end, 1 at its near end, so a long's sweep deep in an up leg sits near 1.
//   - facts (htffib.jsonl): where the moment's extreme sits in each leg, the leg's way, discount
//   - levels (htf-paths.jsonl, the moments again with more levels for search.js grid m4): "fib 1h 0", "fib 1h -0.236",
//     "fib 1h -0.618" and the same on 4h as targets (the internal leg), "stop 1h internal" and "stop 4h internal" (the leg's
//     point behind the extreme), "stop PD" (the untaken previous day's high or low behind the extreme) as stops
//
// Run: node cockpit/research/ideas/idea-01/htffib.js <unseen|learning|sealed>
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const ES = require("../../../tools/entry-state.js");
const ST = require("../../../engine/nexus-overlay.js").SETTINGS;
const C = require("./common.js");

const HOUR = 3600000, DAY = 24 * HOUR, TF_MS = { "1h": HOUR, "4h": 4 * HOUR };
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

// the depth of the extreme x in a leg of two points (0 at the trade's far end, 1 at its near end, past 1 beyond it)
function depthOf(a, b, side, x) {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (!(hi > lo)) return null;
  return side === 1 ? (hi - x) / (hi - lo) : (x - lo) / (hi - lo);
}
const bucketOf = (d) => (d == null ? null : d < 0.382 ? "under 0.382" : d < 0.5 ? "0.382 to 0.5" : d < 0.618 ? "0.5 to 0.618" : d < 0.79 ? "0.618 to 0.79" : d <= 1 ? "0.79 to 1" : "beyond 1");

// the internal pivots of a timeframe, each known when the candle cbLength after it closed (engine/market.js's pivots)
function internalPivots(bars, tfMs, cb) {
  const out = [];
  for (let i = cb; i + cb < bars.length; i++) {
    let hi = true, lo = true;
    for (let k = i - cb; k < i; k++) { if (bars[k].high > bars[i].high) hi = false; if (bars[k].low < bars[i].low) lo = false; }
    for (let k = i + 1; k <= i + cb; k++) { if (bars[k].high >= bars[i].high) hi = false; if (bars[k].low <= bars[i].low) lo = false; }
    const known = bars[i + cb].time + tfMs;
    if (hi) out.push({ kind: "high", price: bars[i].high, idx: i, known });
    if (lo) out.push({ kind: "low", price: bars[i].low, idx: i, known });
  }
  return out;
}
// the internal leg at time t: the last pivot high and the last pivot low known by t, in the order they formed
function internalLegAt(pivots, t) {
  let h = null, l = null;
  for (const p of pivots) { if (p.known > t) break; if (p.kind === "high") h = p; else l = p; }
  if (!h || !l) return null;
  return h.idx > l.idx ? { from: l.price, to: h.price, up: true } : { from: h.price, to: l.price, up: false };
}

function readMoment(p, legs) {
  const side = p.side, facts = {}, levels = [];
  for (const [tf, leg] of Object.entries(legs)) {
    if (!leg) continue;
    const d = depthOf(leg.from, leg.to, side, p.extreme);
    facts[tf] = { depth: bucketOf(d), way: leg.up === (side === 1) ? "with" : "against", discount: d == null ? null : d > 0.5 ? "yes" : "no" };
    if (tf === "1h internal" || tf === "4h internal") {
      const t = tf.split(" ")[0], hi = Math.max(leg.from, leg.to), lo = Math.min(leg.from, leg.to), far = side === 1 ? hi : lo, span = hi - lo;
      for (const c of [0, -0.236, -0.618]) levels.push({ kind: `fib ${t} ${c}`, price: far + side * -c * span });
      const behind = side === 1 ? lo : hi;
      if (side * (p.extreme - behind) > 0) levels.push({ kind: `stop ${t} internal`, price: behind });
    }
    // round 23 (rules.md 2026-11-08 19:55): the 5m and 15m swing, its point behind the extreme as a stop, its far point as a target
    if (tf === "5m swing" || tf === "15m swing") {
      const hi = Math.max(leg.from, leg.to), lo = Math.min(leg.from, leg.to), behind = side === 1 ? lo : hi;
      levels.push({ kind: `fib ${tf} 0`, price: side === 1 ? hi : lo });
      if (side * (p.extreme - behind) > 0) levels.push({ kind: `stop ${tf}`, price: behind });
    }
  }
  const pd = p.levels.find((l) => (side === 1 ? l.kind === "PDL" : l.kind === "PDH") && side * (p.extreme - l.price) > 0);
  if (pd) levels.push({ kind: "stop PD", price: pd.price });
  return { facts, levels };
}

function main() {
  const set = process.argv[2];
  if (!["unseen", "learning", "sealed"].includes(set)) { console.error("usage: node cockpit/research/ideas/idea-01/htffib.js <unseen|learning|sealed>"); process.exit(2); }
  const dir = C.dataRoot(set), t0 = Date.now(), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z");
  const moments = [...lines(path.join(dir, "paths.jsonl")), ...lines(path.join(dir, "cont-paths.jsonl"))];
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const facts = fs.createWriteStream(path.join(dir, "htffib.jsonl")), paths = fs.createWriteStream(path.join(dir, "htf-paths.jsonl"));
  let n = 0;
  try {
    for (const coin of C.COINS) {
      const mine = moments.filter((p) => p.coin === coin);
      if (!mine.length) continue;
      const piv = {};
      for (const tf of ["1h", "4h"]) {
        const bars = db.prepare("SELECT t,h,l FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from - 120 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, high: r.h, low: r.l }));
        piv[tf] = internalPivots(bars, TF_MS[tf], ST.cbLength);
      }
      for (const p of mine) {
        let st = null;
        try { st = ES.entryState(p.coin, p.closeAt, p.line); } catch (e) { st = null; }
        const swing = (tf) => { const s = st && st[tf] && st[tf].swing; return s && s.last && s.last.length >= 2 ? { from: s.last[0].price, to: s.last[1].price, up: s.last[1].price > s.last[0].price } : null; };
        const legs = { "5m swing": swing("5m"), "15m swing": swing("15m"), "1h internal": internalLegAt(piv["1h"], p.closeAt), "4h internal": internalLegAt(piv["4h"], p.closeAt) };
        const r = readMoment(p, legs);
        facts.write(JSON.stringify({ coin: p.coin, day: p.day, path: p.path, f: r.facts }) + "\n");
        paths.write(JSON.stringify({ ...p, levels: [...p.levels, ...r.levels] }) + "\n");
        if (++n % 3000 === 0) console.log(`${set}: ${n} of ${moments.length}, ${Math.round((Date.now() - t0) / 1000)}s`);
      }
    }
  } finally { db.close(); }
  facts.end(); paths.end();
  console.log(`${set}: ${n} moments in ${Math.round((Date.now() - t0) / 1000)}s`);
}

module.exports = { depthOf, bucketOf, internalPivots, internalLegAt, readMoment };
if (require.main === module) main();
