// The Fibonacci of a clean higher timeframe CHoCH (docs/concepts/fibonacci/rules.md, 2026-11-16 12:00 Berlin). For one market
// it finds every closed CHoCH on the 1H and 4H (internal, sensitivity 1, and swing, pivot 10), draws its leg (origin, end, the
// 0.5 that follows the end until the fill), reads Q1 (the come back to the 0.5 before the origin breaks), Q2 (from the 0.5, a
// new leg extreme before the origin breaks), Q3 (the 5m CHoCH the leg's way after the fill, market and come back entries, the
// stop beyond the 5m leg's origin, the target the leg's end, never under 1R), the context at the fill (Q4) and 5 random twins.
// Every value is read on candles closed by its moment. Year 5 (from 2025-11-16) is sealed: its events are not written.
// Run: node legs.js <MARKET>   writes <data home>/concepts/fib/<MARKET>.jsonl
//      node legs.js all        every market through lib/pool.js
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const M = require("../../../engine/market.js");
const MK = require("../../../engine/markets.js");
const F = require("../../../engine/fvg.js");
const K = require("../../../engine/killzone-setups.js");
const PP = require("../../../engine/position-play.js");
const H = require("../../../tools/data-home.js");
const FIND = require("../../ideas/lib/find.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const START = Date.UTC(2021, 10, 16), SEALED = Date.UTC(2025, 10, 16);
// the higher timeframes and their lower timeframe entry (rules.md 12:23: the daily, its entry on the 15m)
const TFS = { "1h": { key: "b1h", ms: HOUR, limit: 3 * DAY, ltf: 24 * HOUR, lt: "5m" }, "4h": { key: "b4h", ms: 4 * HOUR, limit: 10 * DAY, ltf: 72 * HOUR, lt: "5m" }, "1d": { key: "b1d", ms: DAY, limit: 30 * DAY, ltf: 5 * DAY, lt: "15m" } };

// The leg of an internal CHoCH on candle i, dir 1 bullish (rules.md 12:23, try 4): the 1 is the start of the leg that broke
// structure, the latest confirmed pivot the other way before the CHoCH candle (sensitivity 1: a low under the candle before
// it and the one after, on a bullish leg) with nothing beyond it from there to the CHoCH candle. The 0 is the leg's extreme
// from the 1 to the CHoCH candle. Returns { oi, origin, end } or null. Pure, read on candles closed by the CHoCH's close.
function internalLeg(bars, i, dir, back = 200) {
  let beyond = dir > 0 ? Infinity : -Infinity; // the most extreme price of the candles after p up to i
  for (let p = i - 1; p >= Math.max(1, i - back); p--) {
    const b = bars[p], prev = bars[p - 1], next = bars[p + 1];
    beyond = dir > 0 ? Math.min(beyond, next.low) : Math.max(beyond, next.high);
    const pivot = dir > 0 ? b.low <= prev.low && b.low < next.low : b.high >= prev.high && b.high > next.high;
    if (pivot && (dir > 0 ? b.low <= beyond : b.high >= beyond)) {
      let end = dir > 0 ? -Infinity : Infinity;
      for (let q = p; q <= i; q++) end = dir > 0 ? Math.max(end, bars[q].high) : Math.min(end, bars[q].low);
      return { oi: p, origin: dir > 0 ? b.low : b.high, end };
    }
  }
  return null;
}
const SEEDS = 5, OUT = H.dataHome("concepts", "fib");
const draw = (t) => { let h = 2166136261; for (const ch of t) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const r6 = (x) => (x == null ? null : Math.round(x * 1e6) / 1e6);

// the killzone of a moment, New York time (rules.md Q4)
function killzone(t) {
  const ny = new Date(t + M.nyOffsetHours(t) * HOUR), m = ny.getUTCHours() * 60 + ny.getUTCMinutes();
  return m >= 120 && m < 300 ? "London" : m >= 570 && m < 660 ? "NY AM" : m >= 810 && m < 960 ? "NY PM" : "none";
}

function run(coin) {
  const db = new DatabaseSync(H.HISTORY_DB, { readOnly: true });
  const mk = MK.MARKETS.find((m) => m.coin === coin), tick = Math.pow(10, -(mk ? mk.decimals : 4));
  const c = FIND.load(db, coin, START, SEALED);
  db.close();
  const m1 = c.m1, n1 = m1.length;
  if (n1 < 1000) return [];
  // the index of the first 1m candle opening at or after t
  const at = (t) => { let lo = 0, hi = n1; while (lo < hi) { const mid = (lo + hi) >> 1; if (m1[mid].time < t) lo = mid + 1; else hi = mid; } return lo; };
  const closedIdx = (bars, ms, T) => { let lo = 0, hi = bars.length - 1, r = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (bars[mid].time + ms <= T) { r = mid; lo = mid + 1; } else hi = mid - 1; } return r; };
  const b5 = c.b5, i5 = M.internalStructureSeries(b5, 1), i15 = M.internalStructureSeries(c.b15, 1);
  const LT = { "5m": { bars: b5, ser: i5, ms: 5 * MIN }, "15m": { bars: c.b15, ser: i15, ms: 15 * MIN } };
  const sw1d = M.swingStructureSeries(c.b1d, 10), sw4h = M.swingStructureSeries(c.b4h, 10), sw1h = M.swingStructureSeries(c.b1h, 10);
  // the swing flips the leg's way between t0 and t1 on a timeframe (rules.md 12:25, swingToo)
  const SWS = { "1d": [c.b1d, sw1d, DAY], "4h": [c.b4h, sw4h, 4 * HOUR], "1h": [c.b1h, sw1h, HOUR] };
  const LOWER = { "1d": ["1d", "4h", "1h"], "4h": ["4h", "1h"], "1h": ["1h"] };
  const flipsBetween = (tf, t0, t1, dir) => { const [bs, sw, ms] = SWS[tf]; let i = closedIdx(bs, ms, t0 + ms); for (let k = Math.max(1, i); k < bs.length && bs[k].time + ms <= t1; k++) if (sw[k].bias === dir && sw[k - 1].bias !== dir) return true; return false; };
  const days = K.dayLevels(b5), dayOf = new Map(days.map((d) => [d.day, d]));
  const biasAt = (sw, bars, ms, T, dir) => { const i = closedIdx(bars, ms, T); if (i < 0) return null; const b = sw[i].bias; return b === dir ? "with" : b === -dir ? "against" : "mixed"; };

  // Q1 to Q3 for one leg: dir 1 bullish, origin and end prices, T0 the moment the leg is known, limit and ltf windows
  function readLeg(dir, origin, end0, T0, tf) {
    const lim = T0 + TFS[tf].limit;
    let end = end0, k = at(T0), fill = null, fillAt = null, half = null;
    for (; k < n1 && m1[k].time < lim; k++) {
      const b = m1[k];
      half = origin + (end - origin) / 2;
      if ((dir > 0 && b.low < origin) || (dir < 0 && b.high > origin)) return { q1: "origin broke" };
      if ((dir > 0 && b.low <= half) || (dir < 0 && b.high >= half)) { fill = half; fillAt = b.time; break; }
      if (dir > 0 ? b.high > end : b.low < end) end = dir > 0 ? b.high : b.low;
    }
    if (fill == null) return { q1: "none" };
    const out = { q1: "filled", fillAt, minsToFill: Math.round((fillAt - T0) / MIN), legR: r6(Math.abs(end - origin) / Math.abs(fill - origin)) };
    // Q2 from the fill minute on (the fill minute itself: a break beyond the origin in it counts as failed)
    let q2 = "none";
    for (let j = k; j < n1 && m1[j].time < lim; j++) {
      const b = m1[j], broke = dir > 0 ? b.low < origin : b.high > origin, cont = j > k && (dir > 0 ? b.high > end : b.low < end);
      if (broke) { q2 = "failed"; break; }
      if (cont) { q2 = "continued"; break; }
    }
    out.q2 = q2;
    // try 3 (rules.md 12:21), trade A: the continuation from the 0.5, the fib frozen at the fill, targets -0.236 and -0.618
    const lvl = (cf) => end + cf * (origin - end), TG = { t236: lvl(-0.236), t618: lvl(-0.618) };
    const A = {};
    A.A1 = both(dir, fillAt, fill, origin - dir * tick, TG, false);
    const ltfEnd = fillAt + TFS[tf].ltf;
    const { bars: lb, ser: ls, ms: lms } = LT[TFS[tf].lt];
    let j5 = closedIdx(lb, lms, fillAt) + 1, low = Infinity, high = -Infinity, kk = k;
    for (; j5 < lb.length && lb[j5].time + lms <= ltfEnd; j5++) {
      const close5 = lb[j5].time + lms;
      for (; kk < n1 && m1[kk].time < close5; kk++) { low = Math.min(low, m1[kk].low); high = Math.max(high, m1[kk].high); }
      if (dir > 0 ? low < origin : high > origin) { A.ltf = "origin broke first"; break; }
      const e = ls[j5];
      if (e.isChoch && e.dir === dir && e.pivotIdx != null) {
        let o5 = dir > 0 ? Infinity : -Infinity;
        for (let q = e.pivotIdx; q <= j5; q++) o5 = dir > 0 ? Math.min(o5, lb[q].low) : Math.max(o5, lb[q].high);
        const k1 = at(close5), entry = k1 < n1 ? m1[k1].open : null;
        if (entry == null) { A.ltf = "no candles"; break; }
        A.ltf = { at: close5, minsAfterFill: Math.round((close5 - fillAt) / MIN) };
        A.A2 = both(dir, close5, entry, origin - dir * tick, TG, true);
        A.A3 = both(dir, close5, entry, o5 - dir * tick, TG, true);
        break;
      }
    }
    if (!A.ltf) A.ltf = "no 5m CHoCH";
    out.A = A;
    return out;
  }

  // one trade, its targets: 1R to 10R at the order or skipped (rules.md 12:15 and 12:21), played by the strict player
  function one(side, entryTime, entry, stop, target, market) {
    const risk = side * (entry - stop), reward = side * (target - entry);
    if (!(risk > 0) || !(reward > 0)) return "no room";
    const rr = reward / risk;
    if (rr < 1) return "under 1R";
    if (rr > 10) return "over 10R";
    const rows = m1.slice(at(entryTime), at(entryTime + 36 * HOUR));
    const p = PP.play(rows, { side, entryTime, entry, stop, target, market, cancelOnTarget: !market, expiresAt: market ? null : entryTime + MIN }, [], { strict: true, tick });
    return { exit: p.exit, rr: r6(rr), chance: r6(risk / (risk + reward)), mins: p.mins };
  }
  const both = (side, t, entry, stop, TG, market) => ({ t236: one(side, t, entry, stop, TG.t236, market), t618: one(side, t, entry, stop, TG.t618, market) });

  // try 3, trade B: the retracement from the 0 back to the 0.5, before the fill: the first closed 5m CHoCH against the leg
  function tradeB(dir, origin, end0, T0, tf) {
    const lim = T0 + TFS[tf].limit;
    const { bars: lb, ser: ls, ms: lms } = LT[TFS[tf].lt];
    let end = end0, endAt = T0, k = at(T0), j5 = closedIdx(lb, lms, T0) + 1;
    for (; j5 < lb.length && lb[j5].time + lms <= lim; j5++) {
      const close5 = lb[j5].time + lms;
      for (; k < n1 && m1[k].time < close5; k++) {
        const b = m1[k], half = origin + (end - origin) / 2;
        if ((dir > 0 && b.low < origin) || (dir < 0 && b.high > origin)) return "origin broke";
        if ((dir > 0 && b.low <= half) || (dir < 0 && b.high >= half)) return "0.5 reached first";
        if (dir > 0 ? b.high > end : b.low < end) { end = dir > 0 ? b.high : b.low; endAt = b.time; }
      }
      const e = ls[j5];
      if (e.isChoch && e.dir === -dir) {
        const k1 = at(close5); if (k1 >= n1) return "no candles";
        const entry = m1[k1].open, half = origin + (end - origin) / 2;
        // the 0 took liquidity: beyond the previous UTC day's or the previous 4H candle's high (low), untouched until the 0
        let liq = null;
        const ed = new Date(endAt).toISOString().slice(0, 10), pd = dayOf.get(new Date(Date.parse(ed) - DAY).toISOString().slice(0, 10));
        const untouched = (lv, from) => { for (let q = at(from); q < n1 && m1[q].time < endAt; q++) if (dir > 0 ? m1[q].high > lv : m1[q].low < lv) return false; return true; };
        if (pd && (dir > 0 ? end > pd.high : end < pd.low) && untouched(dir > 0 ? pd.high : pd.low, Date.parse(ed))) liq = "previous day";
        if (!liq) { const j4 = closedIdx(c.b4h, 4 * HOUR, endAt); if (j4 >= 0) { const lv = dir > 0 ? c.b4h[j4].high : c.b4h[j4].low; if ((dir > 0 ? end > lv : end < lv) && untouched(lv, c.b4h[j4].time + 4 * HOUR)) liq = "previous 4H"; } }
        return { at: close5, liqAt0: liq, B1: one(-dir, close5, entry, end + dir * tick, half, true) };
      }
    }
    return "no 5m CHoCH";
  }

  const lines = [];
  for (const tf of Object.keys(TFS)) {
    const { key, ms } = TFS[tf], bars = c[key];
    if (!bars || bars.length < 60) continue;
    const ints = M.internalStructureSeries(bars, 1), sws = M.swingStructureSeries(bars, 10), ema = M.emaChannelSeries(bars, 14, 8);
    const gaps = F.fvgs(bars, ms, {});
    // the internal pivot lows and highs of this timeframe (sensitivity 1), for the liquidity flag
    const pivL = [], pivH = [];
    for (let i = 1; i < bars.length - 1; i++) { if (bars[i].low <= bars[i - 1].low && bars[i].low < bars[i + 1].low) pivL.push(i); if (bars[i].high >= bars[i - 1].high && bars[i].high > bars[i + 1].high) pivH.push(i); }
    let lastFlip = 0;
    const lastBreak = { 1: -1, "-1": -1 }; // the candle of the last internal break each way (rules.md 12:50)
    for (let i = 2; i < bars.length; i++) {
      const T0 = bars[i].time + ms;
      const swFlip = sws[i] && sws[i - 1] && sws[i].bias !== sws[i - 1].bias;
      const kinds = [];
      // the internal origin: from the last internal break the other way (rules.md 12:50)
      if (ints[i].isChoch) kinds.push(["internal", ints[i].dir, null]);
      if (ints[i].event) lastBreak[ints[i].dir] = i;
      if (swFlip) { kinds.push(["swing", sws[i].bias, lastFlip]); }
      if (swFlip) lastFlip = i;
      if (T0 < START || T0 >= SEALED) continue;
      for (const [kind, dir, from] of kinds) {
        let oi, origin, end;
        if (kind === "internal") { const lg = internalLeg(bars, i, dir); if (!lg) continue; ({ oi, origin, end } = lg); }
        else {
          oi = from; origin = dir > 0 ? Infinity : -Infinity;
          for (let q = from; q <= i; q++) { const v = dir > 0 ? bars[q].low : bars[q].high; if (dir > 0 ? v <= origin : v >= origin) { origin = v; oi = q; } }
          end = dir > 0 ? -Infinity : Infinity;
          for (let q = oi; q <= i; q++) end = dir > 0 ? Math.max(end, bars[q].high) : Math.min(end, bars[q].low);
        }
        if (!isFinite(origin) || !isFinite(end) || end === origin) continue;
        const disp = gaps.some((g) => g.dir === dir && g.t1 >= bars[oi].time && g.knownAt <= T0);
        // liquidity: the origin went beyond an earlier pivot of this timeframe (within 50 candles, unbroken until the origin),
        // or beyond the previous UTC day's low (high) or the previous 4H candle's low (high), untouched from its making to the origin
        const piv = dir > 0 ? pivL : pivH;
        let liq = null;
        let p0 = 0, p1 = piv.length; while (p0 < p1) { const mid = (p0 + p1) >> 1; if (piv[mid] < oi - 50) p0 = mid + 1; else p1 = mid; }
        for (let pi = p0; pi < piv.length && piv[pi] < oi; pi++) {
          const p = piv[pi];
          const lv = dir > 0 ? bars[p].low : bars[p].high;
          if (dir > 0 ? origin >= lv : origin <= lv) continue;
          let clean = true; for (let q = p + 1; q < oi; q++) if (dir > 0 ? bars[q].low < lv : bars[q].high > lv) { clean = false; break; }
          if (clean) { liq = "pivot"; break; }
        }
        if (!liq) {
          const od = new Date(bars[oi].time).toISOString().slice(0, 10), prev = dayOf.get(new Date(Date.parse(od) - DAY).toISOString().slice(0, 10));
          if (prev) { const lv = dir > 0 ? prev.low : prev.high; if (dir > 0 ? origin < lv : origin > lv) { let ok = true; for (let q = at(Date.parse(od)); q < n1 && m1[q].time < bars[oi].time; q++) if (dir > 0 ? m1[q].low < lv : m1[q].high > lv) { ok = false; break; } if (ok) liq = "previous day"; } }
        }
        if (!liq) {
          const j4 = closedIdx(c.b4h, 4 * HOUR, bars[oi].time) ;
          if (j4 >= 0) { const lv = dir > 0 ? c.b4h[j4].low : c.b4h[j4].high; if (dir > 0 ? origin < lv : origin > lv) liq = "previous 4H"; }
        }
        const leg = readLeg(dir, origin, end, T0, tf);
        leg.B = tradeB(dir, origin, end, T0, tf);
        const swingToo = kind === "internal" ? LOWER[tf].filter((t) => flipsBetween(t, bars[oi].time, T0, dir)) : null;
        const line = { coin, tf, kind, dir, at: T0, year: 1 + Math.floor((T0 - START) / (365.25 * DAY)), origin, end, disp, liq, swingToo, ...leg };
        if (leg.fillAt) {
          const ie = closedIdx(bars, ms, leg.fillAt);
          line.ctx = { d: biasAt(sw1d, c.b1d, DAY, leg.fillAt, dir), h4: biasAt(sw4h, c.b4h, 4 * HOUR, leg.fillAt, dir), ema: ie >= 0 ? (ema[ie].state === dir ? "with" : ema[ie].state === -dir ? "against" : "flat") : null, kz: killzone(leg.fillAt) };
        }
        // the twins: a random closed candle in the 30 days before, the same number of candles back, read the same way
        line.twins = [];
        const L = i - oi, span = Math.round(30 * DAY / ms);
        for (let s = 0; s < SEEDS; s++) {
          const r = i - 1 - Math.floor(draw(`${coin}|${tf}|${kind}|${T0}|${s}`) * span);
          if (r - L < 0 || L < 1) { line.twins.push(null); continue; }
          let to = dir > 0 ? Infinity : -Infinity, toi = r - L;
          for (let q = r - L; q <= r; q++) { const v = dir > 0 ? bars[q].low : bars[q].high; if (dir > 0 ? v <= to : v >= to) { to = v; toi = q; } }
          let te = dir > 0 ? -Infinity : Infinity;
          for (let q = toi; q <= r; q++) te = dir > 0 ? Math.max(te, bars[q].high) : Math.min(te, bars[q].low);
          if (te === to) { line.twins.push(null); continue; }
          const tl = readLeg(dir, to, te, bars[r].time + ms, tf);
          line.twins.push({ q1: tl.q1, q2: tl.q2 || null, A: tl.A || null, B: tradeB(dir, to, te, bars[r].time + ms, tf) });
        }
        lines.push(line);
      }
    }
  }
  return lines;
}

async function main() {
  const arg = process.argv[2];
  fs.mkdirSync(OUT, { recursive: true });
  if (arg === "all") {
    const { run: pool } = require("../../ideas/lib/pool.js");
    const logDir = path.join(OUT, "logs"); fs.mkdirSync(logDir, { recursive: true });
    const res = await pool(M.WATCHLIST.map((m) => ({ name: `fib-${m}`, cmd: process.execPath, args: [__filename, m] })), { logDir });
    console.log(JSON.stringify(res));
    return;
  }
  const t0 = Date.now(), lines = run(arg);
  fs.writeFileSync(path.join(OUT, `${arg}.jsonl`), lines.map((l) => JSON.stringify(l)).join("\n") + (lines.length ? "\n" : ""));
  console.log(`${arg}: ${lines.length} legs in ${Math.round((Date.now() - t0) / 1000)}s`);
}
module.exports = { internalLeg };
if (require.main === module) main();
