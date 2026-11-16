// The trader's Fibonacci on a higher timeframe CHoCH (docs/concepts/fibonacci/rules.md, the sections of 2026-11-16 12:00 to
// 12:31 Berlin). For one market it finds every closed CHoCH on the 1H, 4H, daily and weekly (internal, sensitivity 1, and
// swing, pivot 10), draws the trader's fib (1 where the breaking leg starts, 0 its extreme, the 0 following the leg until the
// 0.5 is reached, levels 0.5, -0.236, -0.618), and reads:
//   Q1   the come back to the 0.5 before the 1 breaks         Q2  from the 0.5, a new extreme beyond the 0 before the 1 breaks
//   A    the continuation from the 0.5 to -0.236 and -0.618, by entry method: E1 the limit at the 0.5, E4 the limit at the
//        near edge of the leg's FVG that holds the 0.5, and on each lower timeframe E2 the CHoCH the leg's way (market) and
//        E3 the come back into that CHoCH's FVG, each with the stop beyond the 1 and beyond the retracement's extreme
//   B    the retracement from the 0 back to the 0.5, on each lower timeframe: the CHoCH against the leg (market), the stop
//        beyond the 0, with the flag of the liquidity the 0 took
// with the context at each entry and 5 random twins read the same way. Every value is read on candles closed by its moment.
// Year 5 (from 2025-11-16) is sealed: its events are not written.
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

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY;
const START = Date.UTC(2021, 10, 16), SEALED = Date.UTC(2025, 10, 16);
// the leg's timeframes, their time limit, the confirmation window and the two lower timeframes (rules.md 12:31)
const TFS = {
  "1h": { ms: HOUR, limit: 3 * DAY, ltf: 24 * HOUR, lts: ["5m", "15m"] },
  "4h": { ms: 4 * HOUR, limit: 10 * DAY, ltf: 72 * HOUR, lts: ["15m", "1h"] },
  "1d": { ms: DAY, limit: 30 * DAY, ltf: 5 * DAY, lts: ["1h", "4h"] },
  "1w": { ms: WEEK, limit: 90 * DAY, ltf: 14 * DAY, lts: ["4h", "1h"] },
};
const SEEDS = 5, OUT = H.dataHome("concepts", "fib");
const draw = (t) => { let h = 2166136261; for (const ch of t) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const r6 = (x) => (x == null ? null : Math.round(x * 1e6) / 1e6);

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

// the weeks from the daily candles, a week from Monday 00:00 UTC (rules.md 12:31)
function weeksOf(days) {
  const out = [];
  for (const d of days) {
    const dow = new Date(d.time).getUTCDay(), t = d.time - ((dow + 6) % 7) * DAY, w = out[out.length - 1];
    if (!w || w.time !== t) out.push({ time: t, open: d.open, high: d.high, low: d.low, close: d.close });
    else { w.high = Math.max(w.high, d.high); w.low = Math.min(w.low, d.low); w.close = d.close; }
  }
  return out;
}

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
  const at = (t) => { let lo = 0, hi = n1; while (lo < hi) { const mid = (lo + hi) >> 1; if (m1[mid].time < t) lo = mid + 1; else hi = mid; } return lo; };
  const closedIdx = (bars, ms, T) => { let lo = 0, hi = bars.length - 1, r = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (bars[mid].time + ms <= T) { r = mid; lo = mid + 1; } else hi = mid - 1; } return r; };
  // every timeframe's candles with its structure, EMA and gaps
  const TF = {};
  for (const [tf, bars, ms] of [["5m", c.b5, 5 * MIN], ["15m", c.b15, 15 * MIN], ["1h", c.b1h, HOUR], ["4h", c.b4h, 4 * HOUR], ["1d", c.b1d, DAY], ["1w", weeksOf(c.b1d), WEEK]]) {
    if (!bars || !bars.length) continue;
    TF[tf] = { bars, ms, int: M.internalStructureSeries(bars, 1), sw: M.swingStructureSeries(bars, 10), ema: M.emaChannelSeries(bars, 14, 8), gaps: F.fvgs(bars, ms, {}) };
  }
  const days = K.dayLevels(c.b5), dayOf = new Map(days.map((d) => [d.day, d]));
  const stateAt = (tf, T, dir, what) => { const s = TF[tf]; if (!s) return null; const i = closedIdx(s.bars, s.ms, T); if (i < 0) return null; const v = what === "ema" ? s.ema[i].state : s.sw[i].bias; return v === dir ? "with" : v === -dir ? "against" : "flat"; };
  const ctxAt = (T, dir, tf) => ({ w: stateAt("1w", T, dir, "bias"), d: stateAt("1d", T, dir, "bias"), h4: stateAt("4h", T, dir, "bias"), ema: stateAt(tf, T, dir, "ema"), kz: killzone(T) });

  // one trade: 1R to 10R at the order or skipped (rules.md 12:15, 12:18, 12:21), the strict player, 36 hours at most
  function one(side, entryTime, entry, stop, target, market, alive) {
    const risk = side * (entry - stop), reward = side * (target - entry);
    if (!(risk > 0) || !(reward > 0)) return "no room";
    const rr = reward / risk;
    if (rr < 1) return "under 1R";
    if (rr > 10) return "over 10R";
    const rows = m1.slice(at(entryTime), at(entryTime + (alive || 0) + 36 * HOUR));
    const p = PP.play(rows, { side, entryTime, entry, stop, target, market, cancelOnTarget: !market, expiresAt: market ? null : entryTime + (alive || MIN) }, [], { strict: true, tick });
    return { exit: p.exit, rr: r6(rr), chance: r6(risk / (risk + reward)), mins: p.mins };
  }
  const twoTargets = (side, t, entry, stop, TG, market, alive) => ({ t236: one(side, t, entry, stop, TG.t236, market, alive), t618: one(side, t, entry, stop, TG.t618, market, alive) });
  const lvlOf = (origin, end, cf) => end + cf * (origin - end);

  // the leg's own FVGs that may hold the 0.5: the leg's way, made inside the leg, known by T0 (rules.md 12:31, E4)
  const legGaps = (tf, dir, originTime, T0) => TF[tf].gaps.filter((g) => g.dir === dir && g.t1 >= originTime && g.knownAt <= T0);

  // Q1, Q2, A for one leg
  function readLeg(dir, origin, end0, originTime, T0, tf) {
    const lim = T0 + TFS[tf].limit, gaps = legGaps(tf, dir, originTime, T0), touched = new Set();
    let end = end0, k = at(T0), fill = null, fillAt = null, e4 = null;
    for (; k < n1 && m1[k].time < lim; k++) {
      const b = m1[k], half = origin + (end - origin) / 2;
      if ((dir > 0 && b.low < origin) || (dir < 0 && b.high > origin)) return { q1: "origin broke", e4: e4 && e4.trade ? e4 : null };
      // E4: the first touch of the near edge of a leg's gap that holds the 0.5 at that minute
      if (!e4) for (const g of gaps) {
        if (touched.has(g)) continue;
        const near = dir > 0 ? g.hi : g.lo;
        if (dir > 0 ? b.low <= near : b.high >= near) {
          touched.add(g);
          if (g.lo <= half && half <= g.hi) {
            const TG = { t236: lvlOf(origin, end, -0.236), t618: lvlOf(origin, end, -0.618) };
            e4 = { at: b.time, ctx: ctxAt(b.time, dir, tf), trade: twoTargets(dir, b.time, near, origin - dir * tick, TG, false, MIN) };
          }
        }
      }
      if ((dir > 0 && b.low <= half) || (dir < 0 && b.high >= half)) { fill = half; fillAt = b.time; break; }
      if (dir > 0 ? b.high > end : b.low < end) end = dir > 0 ? b.high : b.low;
    }
    if (fill == null) return { q1: "none", e4 };
    const out = { q1: "filled", fillAt, minsToFill: Math.round((fillAt - T0) / MIN), e4 };
    out.fvgAtHalf = gaps.some((g) => g.lo <= fill && fill <= g.hi);
    let q2 = "none";
    for (let j = k; j < n1 && m1[j].time < lim; j++) {
      const b = m1[j];
      if (dir > 0 ? b.low < origin : b.high > origin) { q2 = "failed"; break; }
      if (j > k && (dir > 0 ? b.high > end : b.low < end)) { q2 = "continued"; break; }
    }
    out.q2 = q2;
    const TG = { t236: lvlOf(origin, end, -0.236), t618: lvlOf(origin, end, -0.618) };
    out.ctx = ctxAt(fillAt, dir, tf);
    out.E1 = twoTargets(dir, fillAt, fill, origin - dir * tick, TG, false, MIN);
    // E6 (rules.md 13:13, H1): the 0.5 held, price back at the 0.382 before the 0.618, entry at the next minute's open
    const l382 = lvlOf(origin, end, 0.382), l618 = lvlOf(origin, end, 0.618);
    out.E6 = "none";
    for (let j = k + 1; j < n1 - 1 && m1[j].time < lim; j++) {
      const b = m1[j];
      if (dir > 0 ? b.low <= l618 : b.high >= l618) { out.E6 = "0.618 first"; break; }
      if (dir > 0 ? b.high >= l382 : b.low <= l382) { out.E6 = { at: m1[j + 1].time, ctx: ctxAt(m1[j + 1].time, dir, tf), trade: twoTargets(dir, m1[j + 1].time, m1[j + 1].open, origin - dir * tick, TG, true) }; break; }
    }
    out.lt = {};
    for (const lt of TFS[tf].lts) out.lt[lt] = confirm(dir, origin, fillAt, fillAt + TFS[tf].ltf, lt, TG, k, l618);
    return out;
  }

  // E2 and E3 on one lower timeframe: its first closed internal CHoCH the leg's way after the fill, the 1 holding until then
  function confirm(dir, origin, from, until, lt, TG, k0, l618) {
    const s = TF[lt]; if (!s) return "no candles";
    const lb = s.bars, lms = s.ms;
    let j = closedIdx(lb, lms, from) + 1, kk = k0, low = Infinity, high = -Infinity;
    for (; j < lb.length && lb[j].time + lms <= until; j++) {
      const close = lb[j].time + lms;
      for (; kk < n1 && m1[kk].time < close; kk++) { low = Math.min(low, m1[kk].low); high = Math.max(high, m1[kk].high); }
      if (dir > 0 ? low < origin : high > origin) return "origin broke first";
      const e = s.int[j];
      if (!(e.isChoch && e.dir === dir && e.pivotIdx != null)) continue;
      // the retracement's extreme: the lower timeframe leg's start
      let ext = dir > 0 ? Infinity : -Infinity, ei = e.pivotIdx;
      for (let q = e.pivotIdx; q <= j; q++) { const v = dir > 0 ? lb[q].low : lb[q].high; if (dir > 0 ? v <= ext : v >= ext) { ext = v; ei = q; } }
      const k1 = at(close); if (k1 >= n1) return "no candles";
      // H4 (rules.md 13:13): did price reach the 0.618 between the fill and the CHoCH's close
      const entry = m1[k1].open, res = { at: close, ctx: ctxAt(close, dir, lt), deep618: dir > 0 ? low <= l618 : high >= l618 };
      res.E2 = { beyond1: twoTargets(dir, close, entry, origin - dir * tick, TG, true), beyondExtreme: twoTargets(dir, close, entry, ext - dir * tick, TG, true) };
      // E3: the come back into the gap the CHoCH's leg left, the one nearest to price, known at the close, alive 4 hours
      const g = s.gaps.filter((z) => z.dir === dir && z.t1 >= lb[ei].time && z.knownAt <= close).sort((a, b) => (dir > 0 ? b.hi - a.hi : a.lo - b.lo))[0];
      if (g) { const near = dir > 0 ? g.hi : g.lo; res.E3 = { beyond1: twoTargets(dir, close, near, origin - dir * tick, TG, false, 4 * HOUR), beyondExtreme: twoTargets(dir, close, near, ext - dir * tick, TG, false, 4 * HOUR) }; }
      else res.E3 = "no gap";
      return res;
    }
    return "no CHoCH";
  }

  // B, the retracement from the 0 back to the 0.5 on one lower timeframe: its first closed CHoCH against the leg, before the
  // 0.5 is reached, the 1 holding, the stop beyond the 0, the target the 0.5 of the fib at the entry
  function tradeB(dir, origin, end0, T0, tf, lt) {
    const s = TF[lt]; if (!s) return "no candles";
    const lb = s.bars, lms = s.ms, lim = T0 + TFS[tf].limit;
    let end = end0, endAt = T0, k = at(T0), j = closedIdx(lb, lms, T0) + 1;
    for (; j < lb.length && lb[j].time + lms <= lim; j++) {
      const close = lb[j].time + lms;
      for (; k < n1 && m1[k].time < close; k++) {
        const b = m1[k], half = origin + (end - origin) / 2;
        if ((dir > 0 && b.low < origin) || (dir < 0 && b.high > origin)) return "origin broke";
        if ((dir > 0 && b.low <= half) || (dir < 0 && b.high >= half)) return "0.5 reached first";
        if (dir > 0 ? b.high > end : b.low < end) { end = dir > 0 ? b.high : b.low; endAt = b.time; }
      }
      const e = s.int[j];
      if (!(e.isChoch && e.dir === -dir)) continue;
      const k1 = at(close); if (k1 >= n1) return "no candles";
      const entry = m1[k1].open, half = origin + (end - origin) / 2;
      let liq = null;
      const untouched = (lv, from) => { for (let q = at(from); q < n1 && m1[q].time < endAt; q++) if (dir > 0 ? m1[q].high > lv : m1[q].low < lv) return false; return true; };
      const ed = new Date(endAt).toISOString().slice(0, 10), pd = dayOf.get(new Date(Date.parse(ed) - DAY).toISOString().slice(0, 10));
      if (pd && (dir > 0 ? end > pd.high : end < pd.low) && untouched(dir > 0 ? pd.high : pd.low, Date.parse(ed))) liq = "previous day";
      if (!liq) { const j4 = closedIdx(c.b4h, 4 * HOUR, endAt); if (j4 >= 0) { const lv = dir > 0 ? c.b4h[j4].high : c.b4h[j4].low; if ((dir > 0 ? end > lv : end < lv) && untouched(lv, c.b4h[j4].time + 4 * HOUR)) liq = "previous 4H"; } }
      return { at: close, liqAt0: liq, ctx: ctxAt(close, -dir, lt), B1: one(-dir, close, entry, end + dir * tick, half, true) };
    }
    return "no CHoCH";
  }

  const lines = [];
  for (const tf of Object.keys(TFS)) {
    const s = TF[tf]; if (!s || s.bars.length < 30) continue;
    const { bars, ms, int: ints, sw: sws } = s;
    const lower = { "1w": ["1w", "1d", "4h"], "1d": ["1d", "4h", "1h"], "4h": ["4h", "1h"], "1h": ["1h"] }[tf];
    const flipsBetween = (t, t0, t1, dir) => { const z = TF[t]; if (!z) return false; const i0 = Math.max(1, closedIdx(z.bars, z.ms, t0) + 1); for (let q = i0; q < z.bars.length && z.bars[q].time + z.ms <= t1; q++) if (z.sw[q].bias === dir && z.sw[q - 1].bias !== dir) return true; return false; };
    let lastFlip = 0;
    for (let i = 2; i < bars.length; i++) {
      const T0 = bars[i].time + ms;
      const swFlip = sws[i] && sws[i - 1] && sws[i].bias !== sws[i - 1].bias;
      const kinds = [];
      if (ints[i].isChoch) kinds.push(["internal", ints[i].dir]);
      if (swFlip) kinds.push(["swing", sws[i].bias]);
      const flipFrom = lastFlip;
      if (swFlip) lastFlip = i;
      if (T0 < START || T0 >= SEALED) continue;
      for (const [kind, dir] of kinds) {
        let oi, origin, end;
        if (kind === "internal") { const lg = internalLeg(bars, i, dir); if (!lg) continue; ({ oi, origin, end } = lg); }
        else {
          oi = flipFrom; origin = dir > 0 ? Infinity : -Infinity;
          for (let q = flipFrom; q <= i; q++) { const v = dir > 0 ? bars[q].low : bars[q].high; if (dir > 0 ? v <= origin : v >= origin) { origin = v; oi = q; } }
          end = dir > 0 ? -Infinity : Infinity;
          for (let q = oi; q <= i; q++) end = dir > 0 ? Math.max(end, bars[q].high) : Math.min(end, bars[q].low);
        }
        if (!isFinite(origin) || !isFinite(end) || end === origin) continue;
        const originTime = bars[oi].time;
        const disp = s.gaps.some((g) => g.dir === dir && g.t1 >= originTime && g.knownAt <= T0);
        // the liquidity the 1 took: beyond an earlier pivot of this timeframe (within 50 candles, unbroken until the 1), or
        // beyond the previous UTC day's or the previous 4H candle's low (high), untouched from its making until the 1
        let liq = null;
        for (let p = oi - 1; p >= Math.max(1, oi - 50) && !liq; p--) {
          const isPiv = dir > 0 ? bars[p].low <= bars[p - 1].low && bars[p].low < bars[p + 1].low : bars[p].high >= bars[p - 1].high && bars[p].high > bars[p + 1].high;
          if (!isPiv) continue;
          const lv = dir > 0 ? bars[p].low : bars[p].high;
          if (dir > 0 ? origin >= lv : origin <= lv) continue;
          let clean = true; for (let q = p + 1; q < oi; q++) if (dir > 0 ? bars[q].low < lv : bars[q].high > lv) { clean = false; break; }
          if (clean) liq = "pivot";
        }
        if (!liq) {
          const od = new Date(originTime).toISOString().slice(0, 10), pd = dayOf.get(new Date(Date.parse(od) - DAY).toISOString().slice(0, 10));
          if (pd) { const lv = dir > 0 ? pd.low : pd.high; if (dir > 0 ? origin < lv : origin > lv) { let ok = true; for (let q = at(Date.parse(od)); q < n1 && m1[q].time < originTime; q++) if (dir > 0 ? m1[q].low < lv : m1[q].high > lv) { ok = false; break; } if (ok) liq = "previous day"; } }
        }
        if (!liq) { const j4 = closedIdx(c.b4h, 4 * HOUR, originTime); if (j4 >= 0) { const lv = dir > 0 ? c.b4h[j4].low : c.b4h[j4].high; if (dir > 0 ? origin < lv : origin > lv) liq = "previous 4H"; } }
        const swingToo = kind === "internal" ? lower.filter((t) => flipsBetween(t, originTime, T0, dir)) : null;
        const leg = readLeg(dir, origin, end, originTime, T0, tf);
        const B = {}; for (const lt of TFS[tf].lts) B[lt] = tradeB(dir, origin, end, T0, tf, lt);
        lines.push({ coin, tf, kind, dir, at: T0, originTime, year: 1 + Math.floor((T0 - START) / (365.25 * DAY)), origin, end, disp, liq, swingToo, ...leg, B, twins: twinsOf(tf, kind, dir, i, oi, bars, ms, T0) });
      }
    }
  }
  // the twins: a random closed candle in the 30 days before (the weekly: 30 weeks), the same number of candles back, its
  // extremes the 1 and the 0, read the same way
  function twinsOf(tf, kind, dir, i, oi, bars, ms, T0) {
    const out = [], L = i - oi, span = Math.max(2, Math.round((tf === "1w" ? 30 * WEEK : 30 * DAY) / ms));
    for (let s = 0; s < SEEDS; s++) {
      const r = i - 1 - Math.floor(draw(`${coin}|${tf}|${kind}|${T0}|${s}`) * span);
      if (r - L < 0 || L < 1) { out.push(null); continue; }
      let to = dir > 0 ? Infinity : -Infinity, toi = r - L;
      for (let q = r - L; q <= r; q++) { const v = dir > 0 ? bars[q].low : bars[q].high; if (dir > 0 ? v <= to : v >= to) { to = v; toi = q; } }
      let te = dir > 0 ? -Infinity : Infinity;
      for (let q = toi; q <= r; q++) te = dir > 0 ? Math.max(te, bars[q].high) : Math.min(te, bars[q].low);
      if (te === to) { out.push(null); continue; }
      const t0 = bars[r].time + ms, tl = readLeg(dir, to, te, bars[toi].time, t0, tf), B = {};
      for (const lt of TFS[tf].lts) B[lt] = tradeB(dir, to, te, t0, tf, lt);
      out.push({ q1: tl.q1, q2: tl.q2 || null, fvgAtHalf: tl.fvgAtHalf || null, e4: tl.e4 || null, E1: tl.E1 || null, E6: tl.E6 || null, lt: tl.lt || null, B });
    }
    return out;
  }
  return lines;
}

async function main() {
  const arg = process.argv[2];
  fs.mkdirSync(OUT, { recursive: true });
  if (arg === "all") {
    const { run: pool } = require("../../ideas/lib/pool.js");
    const logDir = path.join(OUT, "logs"); fs.mkdirSync(logDir, { recursive: true });
    const res = await pool(M.WATCHLIST.map((m) => ({ name: `fib-${m}`, cmd: process.execPath, args: ["--max-old-space-size=6144", __filename, m] })), { logDir });
    console.log(JSON.stringify(res));
    return;
  }
  const t0 = Date.now(), lines = run(arg);
  fs.writeFileSync(path.join(OUT, `${arg}.jsonl`), lines.map((l) => JSON.stringify(l)).join("\n") + (lines.length ? "\n" : ""));
  console.log(`${arg}: ${lines.length} legs in ${Math.round((Date.now() - t0) / 1000)}s`);
}
module.exports = { internalLeg, weeksOf };
if (require.main === module) main();
