// Phase 8 round 6a (docs/ideas/idea-01/rules.md, 2026-11-08 16:12): the higher timeframe swing of every moment, the trader's
// fib on it, its stop and its target. The leg of a timeframe is its last two swing points at the moment's close (the
// Cockpit's entry state). For a long its high is the fib's 0 and its low the 1, for a short the mirror.
//   - facts (htffib.jsonl): where the moment's extreme sits in the leg of 15m, 1h, 4h and 1d, the leg's way, discount
//   - levels (htf-paths.jsonl, the moments again with more levels for search.js grid m4): "fib 1h 0", "fib 1h -0.236",
//     "fib 1h -0.618" and the same on 4h as targets, "stop 1h swing" and "stop 4h swing" (the swing point behind the
//     extreme), "stop PD" (the untaken previous day's high or low behind the extreme) as stops
//
// Run: node cockpit/research/ideas/idea-01/htffib.js <unseen|learning|sealed>
"use strict";
const fs = require("fs");
const path = require("path");
const ES = require("../../../tools/entry-state.js");
const C = require("./common.js");

const TFS = ["15m", "1h", "4h", "1d"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

// the depth of the extreme x in the leg (0 at the trade's far end, 1 at its near end, past 1 beyond it)
function depthOf(leg, side, x) {
  const hi = Math.max(leg[0].price, leg[1].price), lo = Math.min(leg[0].price, leg[1].price);
  if (!(hi > lo)) return null;
  return side === 1 ? (hi - x) / (hi - lo) : (x - lo) / (hi - lo);
}
const bucketOf = (d) => (d == null ? null : d < 0.382 ? "under 0.382" : d < 0.5 ? "0.382 to 0.5" : d < 0.618 ? "0.5 to 0.618" : d < 0.79 ? "0.618 to 0.79" : d <= 1 ? "0.79 to 1" : "beyond 1");

function readMoment(p, st) {
  const side = p.side, facts = {}, levels = [];
  for (const tf of TFS) {
    const s = st && st[tf] && st[tf].swing;
    if (!s || !s.last || s.last.length < 2) continue;
    const leg = s.last, d = depthOf(leg, side, p.extreme);
    const up = leg[1].price > leg[0].price;
    facts[tf] = { depth: bucketOf(d), way: up === (side === 1) ? "with" : "against", discount: d == null ? null : d > 0.5 ? "yes" : "no" };
    if (tf === "1h" || tf === "4h") {
      const hi = Math.max(leg[0].price, leg[1].price), lo = Math.min(leg[0].price, leg[1].price), far = side === 1 ? hi : lo, span = hi - lo;
      for (const c of [0, -0.236, -0.618]) levels.push({ kind: `fib ${tf} ${c}`, price: far + side * -c * span });
      // the swing point behind the extreme: the leg's point on the stop's side, only when the extreme has not passed it
      const behind = side === 1 ? lo : hi;
      if (side * (p.extreme - behind) > 0) levels.push({ kind: `stop ${tf} swing`, price: behind });
    }
  }
  const pd = p.levels.find((l) => (side === 1 ? l.kind === "PDL" : l.kind === "PDH") && side * (p.extreme - l.price) > 0);
  if (pd) levels.push({ kind: "stop PD", price: pd.price });
  return { facts, levels };
}

function main() {
  const set = process.argv[2];
  if (!["unseen", "learning", "sealed"].includes(set)) { console.error("usage: node cockpit/research/ideas/idea-01/htffib.js <unseen|learning|sealed>"); process.exit(2); }
  const dir = C.dataRoot(set), t0 = Date.now();
  const moments = [...lines(path.join(dir, "paths.jsonl")), ...lines(path.join(dir, "cont-paths.jsonl"))];
  const facts = fs.createWriteStream(path.join(dir, "htffib.jsonl")), paths = fs.createWriteStream(path.join(dir, "htf-paths.jsonl"));
  let n = 0;
  for (const p of moments) {
    let st = null;
    try { st = ES.entryState(p.coin, p.closeAt, p.line); } catch (e) { st = null; }
    const r = readMoment(p, st);
    facts.write(JSON.stringify({ coin: p.coin, day: p.day, path: p.path, f: r.facts }) + "\n");
    paths.write(JSON.stringify({ ...p, levels: [...p.levels, ...r.levels] }) + "\n");
    if (++n % 3000 === 0) console.log(`${set}: ${n} of ${moments.length}, ${Math.round((Date.now() - t0) / 1000)}s`);
  }
  facts.end(); paths.end();
  console.log(`${set}: ${n} moments in ${Math.round((Date.now() - t0) / 1000)}s`);
}

module.exports = { depthOf, bucketOf, readMoment };
if (require.main === module) main();
