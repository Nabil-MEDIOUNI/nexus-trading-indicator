// The deep research, stage 4 (00_rules.md, "The deep research", stage 4): base R, the retracement entry as the trigger. The
// signal: a 1H internal change of character (engine/market.js internalStructureSeries, the master dataset's own rule). The
// leg: from its origin (the extreme against the trade between the broken pivot and the breaking candle) to the breaking
// candle's far end. Clear when the leg left a 1H FVG known at the breaking candle's close (engine/fvg.js, the trader's
// definition) and no 1H wick came back into the origin area (the leg's order block, engine/order-blocks.js) before that close.
// The orders, placed at the breaking candle's close: a limit at the leg's 0.5, at the FVG's near edge, at the order block's
// near edge, at the 0.5 inside the FVG, at the 0.5 inside the order block, at the overlap of the FVG and the order block, and
// at the 0.5 inside that overlap. Filled on the 1m candles, cancelled when price reaches the 1.5R target first, when a 1m
// close goes past the stop before the fill, when the 1H closes an internal event against the trade before the fill, or 48
// hours after the order. The stop past the leg's origin, the targets 1R, 1.5R, 2R and the next level (the master dataset's
// nearest level ahead at the fill). One row per signal and order, the 1H master row at the signal (known when the order is
// placed) and the fill's window. No decision is made here.
//   EDGE_OUT=<master tables v2> node cockpit/research/autopsy/08_deep/retrace.js COIN [from] [to]
//     -> %LOCALAPPDATA%/nexus-cockpit/research/deep/baseR-<coin>.f32 + .json
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { DatabaseSync } = require("node:sqlite");
const B = require("../../edge/00_master_dataset/build.js");
const Fe = require("../../../engine/features.js");
const K = require("../../../engine/killzone-setups.js");
const M = require("../../../engine/market.js");
const F = require("../../../engine/fvg.js");
const OB = require("../../../engine/order-blocks.js");
const A = require("../../../engine/autopsy-rules.js");
const T = require("../../../tools/find-setups.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY, YEAR = 365.25 * DAY, BUF = 0.0001, LIVE = 48 * HOUR, MAX1 = 43200;
const Y0 = process.argv[3] ? Date.parse(process.argv[3]) : Date.UTC(2022, 3, 25), Y4 = process.argv[4] ? Date.parse(process.argv[4]) : Date.UTC(2026, 3, 25);
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit");
const OUT = process.env.DEEP_OUT || path.join(LOCAL, "nexus-cockpit", "research", "deep");
const COINS = T.COINS;
const VARIANTS = ["the leg's 0.5", "the FVG", "the order block", "the 0.5 inside the FVG", "the 0.5 inside the order block", "the FVG and the order block together", "all three together"];
const CANCEL = { filled: 0, target: 1, stop: 2, structure: 3, time: 4, none: 5 };
const WINDOWS = [{ code: 1, from: 1200, to: 1440 }, { code: 2, from: 120, to: 300 }, { code: 3, from: 300, to: 570 }, { code: 4, from: 570, to: 660 }, { code: 5, from: 660, to: 810 }, { code: 6, from: 810, to: 960 }, { code: 7, from: 960, to: 1200 }, { code: 0, from: 0, to: 120 }];
const TGS = ["R1", "R15", "R2", "lvl"];

function cols(master1h) {
  const c = master1h.map((x) => (x === "window" ? "window1h" : x));
  c.push("coin", "year", "week", "holdout", "side", "kind", "pair", "first", "variant", "clear", "hasFvg", "hasOb", "wickBack", "legAtr", "legPct", "entryPos", "signalTmin", "orderTmin",
    "fillTmin", "cancel", "fillMin", "window", "minInto", "wStart", "wEnd", "riskPct", "riskAtr", "lvlR", "best",
    "relVol_5m", "rsi_5m", "swLegPos_5m", "todayPos_5m", "dayPos_5m", "inZoneKind_5m", "rsi_15m", "relVol_15m", "atrPct_15m", "rsi_4h", "relVol_4h", "atrPct_4h", "openPosPD", "confMin", "touchMin", "riskPctSweep", "stopAtrSweep", "pathNSweep", "pathNearestRSweep", "againstNearestRSweep", "confChoch",
    "f2_trendWith", "f2_trendAgainst", "f2_h1With", "f2_m15With", "f2_weekend", "f2_choch", "f2_clearPath");
  for (const t of TGS) c.push(`R_${t}`, `end_${t}`);
  c.push("R_sweep_R1", "R_sweep_R15", "R_sweep_R2", "R_sweep_level", "min_sweep_R1", "min_sweep_R15", "min_sweep_R2", "min_sweep_level", "confAt");
  return c;
}
function rowAt(tab, t) { const nC = tab.cols.length, tmin = (t - Fe.EPOCH) / MIN; let lo = 0, hi = tab.n; while (lo < hi) { const m = (lo + hi) >> 1; if (tab.rows[m * nC] <= tmin) lo = m + 1; else hi = m; } return lo - 1; }
function lowerBound(arr, v) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; } return lo; }
function windowOf(t) { const m = K.nyMin(t), w = WINDOWS.find((x) => m >= x.from && m < x.to); const start = t - (m - w.from) * MIN; return { code: w.code, minInto: m - w.from, start, end: start + (w.to - w.from) * MIN }; }
// a position from minute j0 on: the stop first when a minute reaches both; the targets one by one; the best excursion
function play(H, L, n, j0, side, entry, stop, targets, max) {
  const risk = side * (entry - stop), R = targets.map(() => NaN), end = targets.map(() => NaN);
  let best = -Infinity, open = targets.filter((p) => Number.isFinite(p)).length;
  for (let j = j0; j < n && j < j0 + max && open > 0; j++) {
    const hi = H[j], lo = L[j], fav = side === 1 ? (hi - entry) / risk : (entry - lo) / risk;
    if (fav > best) best = fav;
    if (side === 1 ? lo <= stop : hi >= stop) { for (let k = 0; k < targets.length; k++) if (Number.isFinite(targets[k]) && Number.isNaN(R[k])) { R[k] = -1; end[k] = j; } break; }
    for (let k = 0; k < targets.length; k++) { if (!Number.isFinite(targets[k]) || !Number.isNaN(R[k])) continue; if (side === 1 ? hi >= targets[k] : lo <= targets[k]) { R[k] = side * (targets[k] - entry) / risk; end[k] = j; open--; } }
  }
  return { R, end, best: Math.min(best, 20) };
}

function run(coin) {
  const t0 = Date.now();
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  const b1h = T.load(db, coin, "1h", Y0 - 150 * DAY, Y4 + 3 * DAY);
  const tab = B.read(coin, "5m"), nC = tab.cols.length, CI = tab.CI, X = tab.rows;
  const t1h = B.read(coin, "1h"), n1 = t1h.cols.length, C1 = t1h.CI, X1 = t1h.rows;
  const htf = { "15m": B.read(coin, "15m"), "4h": B.read(coin, "4h") };
  const a = Y0 - DAY, z = Y4 + 33 * DAY;
  const cnt = db.prepare("SELECT COUNT(*) AS n FROM m1 WHERE pair=? AND t>=? AND t<?").get(coin, a, z).n;
  const Mm = { t: new Float64Array(cnt), h: new Float64Array(cnt), l: new Float64Array(cnt), c: new Float64Array(cnt), n: cnt };
  let q = 0;
  for (const r of db.prepare("SELECT t, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").iterate(coin, a, z)) { Mm.t[q] = r.t; Mm.h[q] = r.h; Mm.l[q] = r.l; Mm.c[q] = r.c; q++; }
  db.close();
  const m1At = (t) => lowerBound(Mm.t, t);
  const internal = M.internalStructureSeries(b1h, 1), fvgs = F.fvgs(b1h, HOUR), obs = OB.findOrderBlocks(b1h, HOUR);
  const COLS = cols(t1h.cols), nO = COLS.length, O = Object.fromEntries(COLS.map((c, i) => [c, i]));
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `baseR-${coin}.f32`), fd = fs.openSync(file, "w");
  let rows = 0, signals = 0, chunk = [];
  const flush = () => { if (!chunk.length) return; const all = new Float32Array(chunk.length * nO); chunk.forEach((r, i) => all.set(r, i * nO)); fs.writeSync(fd, Buffer.from(all.buffer, all.byteOffset, all.byteLength)); rows += chunk.length; chunk = []; };
  const coinIdx = COINS.indexOf(coin);
  const LV = A.LEVELS.map((c) => CI[c]);
  const ladderAt = (r, side, from, risk) => {
    const close = X[r * nC + CI.close]; let near = Infinity, nearP = NaN, pathN = 0, against = Infinity;
    for (const c of LV) { const d = X[r * nC + c]; if (Number.isNaN(d) || d === 0) continue; const p = close * (1 + d / 100), dist = side * (p - from); if (dist > 0) { if (risk > 0 && dist < 1.5 * risk) pathN++; if (dist < near) { near = dist; nearP = p; } } else if (dist < 0 && -dist < against) against = -dist; }
    return { nearP, nearR: risk > 0 && Number.isFinite(near) ? near / risk : NaN, pathN: risk > 0 ? pathN : NaN, againstR: risk > 0 && Number.isFinite(against) ? against / risk : NaN };
  };
  for (let k = 1; k < b1h.length; k++) {
    const ev = internal[k];
    if (!ev || !ev.event || !ev.isChoch || ev.pivotIdx == null || ev.pivotIdx < 0) continue;
    const Tk = b1h[k].time + HOUR; // the signal: the breaking candle's close
    if (Tk < Y0 || Tk >= Y4) continue;
    const d = ev.dir, side = d;
    // the leg's origin: the extreme against the trade between the broken pivot and the breaking candle
    let origin = d === 1 ? Infinity : -Infinity, oIdx = ev.pivotIdx;
    for (let i = ev.pivotIdx; i <= k; i++) { const v = d === 1 ? b1h[i].low : b1h[i].high; if (d === 1 ? v < origin : v > origin) { origin = v; oIdx = i; } }
    const legEnd = d === 1 ? b1h[k].high : b1h[k].low, legLen = Math.abs(legEnd - origin);
    if (!(legLen > 0) || oIdx >= k) continue;
    signals++;
    const tO = b1h[oIdx].time, half = (origin + legEnd) / 2;
    // the FVG the leg left, known at the signal (the latest one in the leg), and the leg's order block (the first impulse off the origin)
    const legF = fvgs.filter((zz) => zz.dir === d && zz.tImpulse >= tO && zz.tImpulse <= b1h[k].time && zz.knownAt <= Tk);
    const fvg = legF.length ? legF.reduce((p, c) => (c.knownAt > p.knownAt ? c : p)) : null;
    const legO = obs.filter((zz) => zz.dir === d && zz.impulseIdx >= oIdx && zz.impulseIdx <= k && zz.formedTime <= Tk);
    const ob = legO.length ? legO.reduce((p, c) => (c.impulseIdx < p.impulseIdx ? c : p)) : null;
    let wickBack = 0;
    if (ob) for (let i = ob.impulseIdx + 1; i <= k; i++) if (d === 1 ? b1h[i].low <= ob.hi : b1h[i].high >= ob.lo) { wickBack = 1; break; }
    const clear = fvg && ob && !wickBack ? 1 : 0;
    const r1 = rowAt(t1h, b1h[k].time), atr1 = r1 >= 0 ? (X1[r1 * n1 + C1.atrPct] / 100) * b1h[k].close : NaN;
    // the structure against the trade after the signal: the first 1H internal event the other way (cancels a standing order)
    let againstAt = Infinity;
    for (let i = k + 1; i < b1h.length; i++) { const e2 = internal[i]; if (e2 && e2.event && e2.dir === -d) { againstAt = b1h[i].time + HOUR; break; } }
    const stop = origin - d * origin * BUF;
    const week = Math.floor((Tk - Y0) / WEEK), year = 1 + Math.floor((Tk - Y0) / YEAR);
    // the orders
    const near = (zz) => (zz ? (d === 1 ? zz.hi : zz.lo) : NaN), inside = (p, zz) => zz && zz.lo <= p && p <= zz.hi;
    const overlap = fvg && ob ? { lo: Math.max(fvg.lo, ob.lo), hi: Math.min(fvg.hi, ob.hi) } : null, hasOverlap = overlap && overlap.lo <= overlap.hi;
    const entries = [half, near(fvg), near(ob), inside(half, fvg) ? half : NaN, inside(half, ob) ? half : NaN, hasOverlap ? (d === 1 ? overlap.hi : overlap.lo) : NaN, hasOverlap && inside(half, overlap) ? half : NaN];
    for (let v = 0; v < entries.length; v++) {
      const entry = entries[v];
      if (!Number.isFinite(entry)) continue;
      const risk = d * (entry - stop);
      if (!(risk > 0)) continue;
      if (d * (b1h[k].close - entry) < 0) continue; // the price is already past the order: it would be a market order, not a retracement
      const row = new Float32Array(nO).fill(NaN);
      if (r1 >= 0) for (let c = 0; c < n1; c++) row[c] = X1[r1 * n1 + c];
      const put = (nm, val) => { row[O[nm]] = val == null || Number.isNaN(val) ? NaN : val; };
      put("coin", coinIdx); put("year", year); put("week", week); put("holdout", week % 4 === 3 ? 1 : 0); put("side", side); put("kind", 1); put("pair", v); put("first", -d);
      put("variant", v); put("clear", clear); put("hasFvg", fvg ? 1 : 0); put("hasOb", ob ? 1 : 0); put("wickBack", wickBack); put("legAtr", atr1 > 0 ? legLen / atr1 : NaN); put("legPct", (100 * legLen) / b1h[k].close);
      put("entryPos", (d === 1 ? legEnd - entry : entry - legEnd) / legLen); put("signalTmin", (Tk - Fe.EPOCH) / MIN); put("orderTmin", (Tk - Fe.EPOCH) / MIN);
      put("riskPct", (100 * risk) / entry); put("riskAtr", atr1 > 0 ? risk / atr1 : NaN); put("confChoch", 1); put("f2_choch", 1);
      const sw1d = X1[r1 * n1 + C1.sw_1d], sw4h = X1[r1 * n1 + C1.sw_4h], sw1h = X1[r1 * n1 + C1.swBias], in15 = X1[r1 * n1 + C1.in_15m];
      put("f2_trendWith", sw1d === side && sw4h === side ? 1 : 0); put("f2_trendAgainst", sw1d === -side && sw4h === -side ? 1 : 0); put("f2_h1With", sw1h === side ? 1 : 0); put("f2_m15With", in15 === side ? 1 : 0);
      put("f2_weekend", [0, 6].includes(X1[r1 * n1 + C1.weekday]) ? 1 : 0);
      for (const h of ["15m", "4h"]) { const t = htf[h], rr = rowAt(t, Tk - Fe.TF_MS[h]); for (const c of ["rsi", "relVol", "atrPct"]) put(`${c}_${h}`, rr >= 0 ? t.rows[rr * t.cols.length + t.CI[c]] : NaN); }
      put("openPosPD", X1[r1 * n1 + C1.dayPos]);
      // the fill on the 1m candles: live from the signal, cancelled by the target, a close past the stop, the structure or time
      const target15 = entry + d * 1.5 * risk;
      let fillAt = -1, cancel = CANCEL.none;
      for (let m = m1At(Tk); m < Mm.n; m++) {
        const tm = Mm.t[m];
        if (tm >= Tk + LIVE) { cancel = CANCEL.time; break; }
        if (tm >= againstAt) { cancel = CANCEL.structure; break; }
        const tHit = d === 1 ? Mm.h[m] >= target15 : Mm.l[m] <= target15, eHit = d === 1 ? Mm.l[m] <= entry : Mm.h[m] >= entry;
        if (tHit && !eHit) { cancel = CANCEL.target; break; }
        if (eHit) { fillAt = m; cancel = CANCEL.filled; break; }
        if (d === 1 ? Mm.c[m] < stop : Mm.c[m] > stop) { cancel = CANCEL.stop; break; }
      }
      put("cancel", cancel);
      if (fillAt >= 0) {
        const fillMs = Mm.t[fillAt], w = windowOf(fillMs);
        put("fillTmin", (fillMs - Fe.EPOCH) / MIN); put("fillMin", (fillMs - Tk) / MIN); put("window", w.code); put("minInto", w.minInto); put("wStart", (w.start - Fe.EPOCH) / MIN); put("wEnd", (w.end - Fe.EPOCH) / MIN);
        put("confMin", w.minInto); put("touchMin", w.minInto); put("confAt", (fillMs - Fe.EPOCH) / MIN);
        const r5 = rowAt(tab, fillMs - 5 * MIN);
        if (r5 >= 0) {
          put("relVol_5m", X[r5 * nC + CI.relVol]); put("rsi_5m", X[r5 * nC + CI.rsi]); put("swLegPos_5m", X[r5 * nC + CI.swLegPos]); put("todayPos_5m", X[r5 * nC + CI.todayPos]); put("dayPos_5m", X[r5 * nC + CI.dayPos]); put("inZoneKind_5m", X[r5 * nC + CI.inZoneKind]);
          const lad = ladderAt(r5, side, entry, risk);
          put("pathNSweep", lad.pathN); put("pathNearestRSweep", lad.nearR); put("againstNearestRSweep", lad.againstR); put("f2_clearPath", !(lad.nearR < 1.5) ? 1 : 0);
          put("riskPctSweep", (100 * risk) / entry); put("stopAtrSweep", X[r5 * nC + CI.atr] > 0 ? risk / X[r5 * nC + CI.atr] : NaN);
          const lvlT = Number.isFinite(lad.nearP) ? lad.nearP - d * lad.nearP * BUF : NaN, lvlOk = Number.isFinite(lvlT) && d * (lvlT - entry) >= 1.5 * risk;
          put("lvlR", lvlOk ? d * (lvlT - entry) / risk : NaN);
          const targets = [entry + d * risk, target15, entry + d * 2 * risk, lvlOk ? lvlT : NaN];
          const o = play(Mm.h, Mm.l, Mm.n, fillAt, side, entry, stop, targets, MAX1);
          put("best", o.best);
          for (let kk = 0; kk < TGS.length; kk++) { put(`R_${TGS[kk]}`, o.R[kk]); put(`end_${TGS[kk]}`, Number.isNaN(o.end[kk]) ? NaN : (Mm.t[o.end[kk]] - Fe.EPOCH) / MIN); }
          put("R_sweep_R1", o.R[0]); put("R_sweep_R15", o.R[1]); put("R_sweep_R2", o.R[2]); put("R_sweep_level", o.R[3]);
          for (let kk = 0; kk < TGS.length; kk++) put(["min_sweep_R1", "min_sweep_R15", "min_sweep_R2", "min_sweep_level"][kk], Number.isNaN(o.end[kk]) ? NaN : (Mm.t[o.end[kk]] - w.start) / MIN);
        }
      }
      chunk.push(row);
      if (chunk.length >= 20000) flush();
    }
  }
  flush();
  fs.closeSync(fd);
  fs.writeFileSync(path.join(OUT, `baseR-${coin}.json`), JSON.stringify({ coin, n: rows, signals, cols: COLS, variants: VARIANTS, cancel: CANCEL, coins: COINS, from: Y0, to: Y4, builtAt: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000) }));
  return { signals, rows, seconds: Math.round((Date.now() - t0) / 1000) };
}

if (require.main === module) {
  const coin = process.argv[2];
  if (!coin) { console.error("usage: retrace.js COIN [from] [to]"); process.exit(2); }
  console.log(coin, JSON.stringify(run(coin)));
}
module.exports = { run, VARIANTS, CANCEL, cols };
