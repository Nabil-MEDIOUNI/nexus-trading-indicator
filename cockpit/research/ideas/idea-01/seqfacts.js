// Phase 8 round 6b (docs/ideas/idea-01/rules.md): the tools read as a sequence, the research of 2026-11-08 (the skill's
// references/context-and-funnel.md section 6). For every moment of every path, facts known at the moment's close only:
//   - stopping volume at the sweep (Q5): the sweep's 5m candle on 2 times the median volume of the 20 before, a range of 1.5
//     times the 5m ATR or more, closing back inside the level in its outer half
//   - effort against result (Q7): the trigger candle's volume above the sweep candle's, absorption at the sweep (2 times the
//     median volume, a body under 30 percent of the range)
//   - displacement (Q9): the turning leg's largest body against the ATR, strong when 1.5 ATR or more, 70 percent body and a gap
//   - the sweep (Q10): its depth past the level in 15m ATR, a 5m close back inside within 3 candles, a 15m body close beyond
//   - a double sweep (Q11): the move also took the previous day's level on that side
//   - SMT (Q12): BTC took its own Asia level on the same side by the moment
//   - power of three (Q13): the sweep on the trade's side of the New York midnight open
//   - the RSI range regime (Q4) on 1H and 4H: bull when RSI 14 stayed at 40 or above over the last 50 candles and touched 80,
//     bear when it stayed at 60 or below and touched 20, read with or against the trade
//   - the sweep fills a 1H or 4H gap of the trade's way (H5)
// Candles that close after the moment are never read.
//
// Run: node cockpit/research/ideas/idea-01/seqfacts.js <unseen|learning|sealed>
//   Writes <data home>/idea-01/<set>/seqfacts.jsonl
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const M = require("../../../engine/market.js");
const OB = require("../../../engine/order-blocks.js");
const C = require("./common.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, H1 = 60 * MIN, H4 = 4 * H1, DAY = 24 * H1;
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const median = (a) => { const v = a.slice().sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };
function atr(bars, i, n) { if (i < n + 1) return null; let s = 0; for (let k = i - n + 1; k <= i; k++) s += Math.max(bars[k].high - bars[k].low, Math.abs(bars[k].high - bars[k - 1].close), Math.abs(bars[k].low - bars[k - 1].close)); return s / n; }
// New York midnight of a Berlin trading day: engine/market.js gives New York's hours behind UTC (5 in winter, 4 in summer)
function nyMidnight(day) { const noon = Date.parse(`${day}T12:00:00Z`), off = Math.abs(M.nyOffsetHours(noon)); return Date.parse(`${day}T00:00:00Z`) + off * H1; }

// the RSI range regime of a timeframe at index i (the candle closed by the moment), with or against the trade
function regime(rsi, i, side) {
  if (i < 50) return null;
  const w = rsi.slice(i - 49, i + 1).filter((x) => x != null);
  if (w.length < 40) return null;
  const lo = Math.min(...w), hi = Math.max(...w);
  const r = lo >= 40 && hi >= 80 ? 1 : hi <= 60 && lo <= 20 ? -1 : 0;
  return r === 0 ? "none" : r === side ? "with" : "against";
}

function factsOf(p, c, btc, F) {
  const side = p.side, out = {}, b5 = F["5m"].bars, end = p.closeAt;
  // the touch candle, the last 5m candle closed by the moment (a missing candle never lets a later one in)
  const iT = at(b5, p.touchAt - M5 + 1);
  let iC = at(b5, end - M5);
  if (iC < b5.length && b5[iC].time + M5 > end) iC--;
  if (iT >= b5.length || iC < 0 || iC >= b5.length || iC < iT) return out;
  // the sweep candle: the 5m candle with the extreme between the touch and the moment, on the side away from the trade
  let iS = iT;
  for (let i = iT; i <= iC; i++) if (side === 1 ? b5[i].low < b5[iS].low : b5[i].high > b5[iS].high) iS = i;
  const s = b5[iS], vols = b5.slice(Math.max(0, iS - 20), iS).map((b) => b.volume), med = median(vols), a5 = atr(b5, iS - 1, 14);
  const level = c.level, inside = (b) => (c.side === "high" ? b.close < level : b.close > level);
  const range = s.high - s.low, body = Math.abs(s.close - s.open), outerHalf = side === 1 ? s.close > (s.high + s.low) / 2 : s.close < (s.high + s.low) / 2;
  if (med > 0 && a5 > 0) {
    out["stopping volume at the sweep"] = s.volume >= 2 * med && range >= 1.5 * a5 && inside(s) && outerHalf ? "yes" : "no";
    out["absorption at the sweep"] = s.volume >= 2 * med && range > 0 && body / range < 0.3 ? "yes" : "no";
  }
  const b15all = F["15m"].bars, j15 = at(b15all, end - M15), trig = /15m/.test(p.path) ? (b15all[j15] && b15all[j15].time + M15 <= end ? b15all[j15] : null) : b5[iC];
  if (trig && s.volume > 0) out["trigger volume above the sweep's"] = trig.volume > s.volume ? "yes" : "no";
  // displacement of the leg from the sweep candle to the moment
  if (a5 > 0 && iC > iS) {
    let best = null;
    for (let i = iS + 1; i <= iC; i++) { const b = b5[i], bd = Math.abs(b.close - b.open); if ((b.close - b.open) * side > 0 && (!best || bd > best.bd)) best = { bd, full: b.high - b.low }; }
    const gap = F["5m"].fvgs.some((z) => z.dir === side && z.impulseIdx > iS && z.formedIdx <= iC);
    out.displacement = !best ? "none" : best.bd >= 1.5 * a5 && best.full > 0 && best.bd / best.full >= 0.7 && gap ? "strong" : best.bd >= a5 ? "some" : "weak";
  }
  // the sweep itself
  const b15 = F["15m"].bars, i15 = at(b15, p.touchAt - M15 + 1), a15 = atr(b15, i15 - 1, 14);
  if (a15 > 0) { const d = Math.abs(p.extreme - level) / a15; out["sweep depth"] = d < 0.25 ? "under 0.25 ATR" : d < 0.5 ? "0.25 to 0.5 ATR" : d < 1 ? "0.5 to 1 ATR" : "1 ATR or more"; }
  const back = b5.slice(iT, Math.min(iT + 3, iC + 1));
  out["5m close back inside within 3 candles"] = back.length < 3 && !back.some(inside) ? "not yet" : back.some(inside) ? "yes" : "no";
  const t15 = b15[i15];
  out["15m touch candle closed beyond"] = !t15 || t15.time + M15 > end ? "not yet" : inside(t15) ? "no" : "yes";
  // a double sweep: the move took the previous day's level on the touched side too
  const pd = c.side === "high" ? c.dayBefore && c.dayBefore.pd_high : c.dayBefore && c.dayBefore.pd_low;
  if (pd && pd.price != null && pd.taken === false) out["took the previous day level too"] = (c.side === "high" ? p.extreme > pd.price : p.extreme < pd.price) ? "yes" : "no";
  // SMT: BTC took its own Asia level on the same side by the moment
  if (p.coin !== "BTC") out["BTC took its same Asia level"] = btc && btc.side === c.side && btc.touchAt <= end ? "yes" : "no";
  // power of three: the sweep on the trade's side of the New York midnight open
  const iN = at(b5, nyMidnight(p.day));
  if (iN < b5.length && b5[iN].time < end) out["sweep beyond the New York midnight open"] = side * (b5[iN].open - p.extreme) > 0 ? "yes" : "no";
  // the RSI range regime and the gap the sweep fills, on 1H and 4H
  for (const tf of ["1h", "4h"]) {
    const G = F[tf], i = at(G.bars, end - G.ms + 1) - 1;
    if (i < 0) continue;
    out[`${tf} RSI regime`] = regime(G.rsi, i, side);
    const gap = G.fvgs.find((z) => z.dir === side && z.formedTime <= p.touchAt && (z.closedThroughTime == null || z.closedThroughTime > p.touchAt) && p.extreme <= z.hi && p.extreme >= z.lo);
    out[`sweep in a ${tf} gap of the trade's way`] = gap ? "yes" : "no";
  }
  return out;
}

function main() {
  const set = process.argv[2];
  if (!["unseen", "learning", "sealed"].includes(set)) { console.error("usage: node cockpit/research/ideas/idea-01/seqfacts.js <unseen|learning|sealed>"); process.exit(2); }
  const dir = C.dataRoot(set), t0 = Date.now(), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z");
  const moments = [...lines(path.join(dir, "paths.jsonl")), ...lines(path.join(dir, "cont-paths.jsonl"))];
  const btcCases = new Map(lines(path.join(dir, "cases-BTC.jsonl")).map((c) => [c.day, c]));
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const out = fs.createWriteStream(path.join(dir, "seqfacts.jsonl"));
  let n = 0;
  try {
    for (const coin of C.COINS) {
      const mine = moments.filter((p) => p.coin === coin);
      const cf = path.join(dir, `cases-${coin}.jsonl`);
      if (!mine.length || !fs.existsSync(cf)) continue;
      const cases = new Map(lines(cf).map((c) => [c.day, c])), F = {};
      for (const [tf, ms, back] of [["5m", M5, 10], ["15m", M15, 20], ["1h", H1, 120], ["4h", H4, 400]]) {
        const bars = db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, from - back * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
        const fvgs = OB.annotate(OB.findFVGs(bars, ms), bars, ms);
        F[tf] = { bars, ms, fvgs, rsi: tf === "1h" || tf === "4h" ? M.rsiSeries(bars, 14) : null };
      }
      for (const p of mine) {
        const c = cases.get(p.day);
        if (!c) continue;
        out.write(JSON.stringify({ coin, day: p.day, path: p.path, f: factsOf(p, c, btcCases.get(p.day), F) }) + "\n");
        n++;
      }
      console.log(`${set} ${coin}: ${n} moments so far, ${Math.round((Date.now() - t0) / 1000)}s`);
    }
  } finally { db.close(); }
  out.end();
  console.log(`${set}: ${n} moments in ${Math.round((Date.now() - t0) / 1000)}s`);
}

module.exports = { factsOf, regime, nyMidnight };
if (require.main === module) main();
