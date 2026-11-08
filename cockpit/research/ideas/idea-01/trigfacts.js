// Phase 8 round 4 (docs/ideas/idea-01/rules.md, 2026-11-08 15:48): the facts at the trade's own moment. For every moment of
// every path (paths.jsonl: the 5m and 15m change of character, cont-paths.jsonl: the first 5m and 15m close beyond, the
// first 5m and 15m break), the Cockpit's entry state at its close, on 1m, 5m, 15m and 1h, each read with or against the
// trade's side. Raw numbers are kept: screen.js cuts them at the terciles of 2019 to 2021.
//
// Run: node cockpit/research/ideas/idea-01/trigfacts.js <unseen|learning|sealed>
//   Writes <data home>/idea-01/<set>/trigfacts.jsonl, one line per coin, day and moment.
"use strict";
const fs = require("fs");
const path = require("path");
const ES = require("../../../tools/entry-state.js");
const C = require("./common.js");

const TFS = ["1m", "5m", "15m", "1h"];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
// "up" or "bullish" is with a long, "down" or "bearish" with a short
const rel = (v, side) => (v == null ? null : /up|bull/.test(v) ? (side === 1 ? "with" : "against") : /down|bear/.test(v) ? (side === -1 ? "with" : "against") : String(v));

function factsAt(st, side) {
  const out = {};
  for (const tf of TFS) {
    const s = st && st[tf];
    if (!s) continue;
    const lb = s.internal && s.internal.lastBreak;
    out[tf] = {
      swing: rel(s.swing && s.swing.bias, side),
      internal: rel(s.internal && s.internal.state, side),
      lastBreak: lb ? `${lb.kind} ${rel(lb.dir, side)}` : "none",
      ema: rel(s.ema && s.ema.state, side),
      rsi: s.rsi && s.rsi.value != null ? (side === 1 ? s.rsi.value : 100 - s.rsi.value) : null,
      div: s.rsi && s.rsi.divergence ? rel(s.rsi.divergence.kind, side) : "none",
      inGap: s.fvg && s.fvg.inside ? rel(s.fvg.inside.dir, side) : "no",
      inSR: s.sr && s.sr.inside ? "yes" : "no",
      swept: s.liquidity && s.liquidity.swept ? (s.liquidity.swept.length ? "yes" : "no") : null,
      vol: s.volume ? s.volume.lastVsAverage : null,
      leg: s.volume && s.volume.legs ? rel(s.volume.legs.last, side) : null,
      legRatio: s.volume && s.volume.legs ? s.volume.legs.ratio : null,
    };
  }
  return out;
}

function main() {
  const set = process.argv[2];
  if (!["unseen", "learning", "sealed"].includes(set)) { console.error("usage: node cockpit/research/ideas/idea-01/trigfacts.js <unseen|learning|sealed>"); process.exit(2); }
  const dir = C.dataRoot(set), t0 = Date.now();
  const moments = [...lines(path.join(dir, "paths.jsonl")), ...lines(path.join(dir, "cont-paths.jsonl"))];
  const out = fs.createWriteStream(path.join(dir, "trigfacts.jsonl"));
  let n = 0;
  for (const p of moments) {
    let st = null;
    try { st = ES.entryState(p.coin, p.closeAt, p.line); } catch (e) { st = null; }
    out.write(JSON.stringify({ coin: p.coin, day: p.day, path: p.path, side: p.side, f: factsAt(st, p.side) }) + "\n");
    if (++n % 2000 === 0) console.log(`${set}: ${n} of ${moments.length}, ${Math.round((Date.now() - t0) / 1000)}s`);
  }
  out.end();
  console.log(`${set}: ${n} moments in ${Math.round((Date.now() - t0) / 1000)}s`);
}

module.exports = { factsAt, rel };
if (require.main === module) main();
