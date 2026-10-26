// The deep research, stage 1 and 3 (00_rules.md, "The deep research", "The words of the map"): base T, every take of an
// indicator level in the four years, read from the master dataset (engine/features.js, the ledger's levels: a touched level has
// no distance there). A take: the nearest alive level of a kind at a 5m close, reached by the next 5m candle, the minute from
// the 1m candles. For each take and each kind of trade (the reversal against the take, the break with it): the turns (the 5m
// close back, the 5m internal event, the 15m close back, the 15m internal event, the 1m close back), each with the entry at
// its close, the stop past the extreme from the take to the turn, the targets 1R, 1.5R, 2R and the next level, played on the
// 5m candles (the 1m turn on the 1m candles), the stop first when a candle reaches both, no time exit. The row carries the
// master dataset's 5m row at the last close before the take (known at every turn) and the excursions the map reads.
// No decision is made here.
//   EDGE_OUT=<master tables v2> node cockpit/research/autopsy/08_deep/level_takes.js COIN [from] [to]
//     -> %LOCALAPPDATA%/nexus-cockpit/research/deep/baseT-<coin>.f32 + .json
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { DatabaseSync } = require("node:sqlite");
const B = require("../../edge/00_master_dataset/build.js");
const Fe = require("../../../engine/features.js");
const K = require("../../../engine/killzone-setups.js");
const A = require("../../../engine/autopsy-rules.js");
const T = require("../../../tools/find-setups.js");

const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY, YEAR = 365.25 * DAY, BUF = 0.0001, TOL = 1e-7;
const Y0 = process.argv[3] ? Date.parse(process.argv[3]) : Date.UTC(2022, 3, 25), Y4 = process.argv[4] ? Date.parse(process.argv[4]) : Date.UTC(2026, 3, 25);
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit");
const OUT = process.env.DEEP_OUT || path.join(LOCAL, "nexus-cockpit", "research", "deep");
const MAX5 = 8640, MAX1 = 43200; // 30 days of candles: a trade unresolved by then is no result
const COINS = T.COINS;
// the level kinds: the master dataset's column of the level above (or the high) and below (or the low)
const KINDS = [
  ["previous day", "pdhDist", "pdlDist"], ["previous 4H", "p4hDist", "p4lDist"], ["previous week", "pwhDist", "pwlDist"],
  ["equal highs and lows 5m", "eqhDist_own", "eqlDist_own"], ["equal highs and lows 15m", "eqhDist_15m", "eqlDist_15m"], ["equal highs and lows 1H", "eqhDist_1h", "eqlDist_1h"],
  ["Liquidity Swings 15m", "liqAbove_15m", "liqBelow_15m"], ["Liquidity Swings 1H", "liqAbove_1h", "liqBelow_1h"],
  ["S/R channel 15m", "srAbove_15m", "srBelow_15m"], ["S/R channel 1H", "srAbove_1h", "srBelow_1h"], ["S/R channel 4H", "srAbove_4h", "srBelow_4h"],
  ["FVG 5m", "fvgAbove_own", "fvgBelow_own"], ["FVG 1H", "fvgAbove_1h", "fvgBelow_1h"], ["FVG 4H", "fvgAbove_4h", "fvgBelow_4h"],
  ["order block 5m", "obAbove_own", "obBelow_own"], ["order block 1H", "obAbove_1h", "obBelow_1h"], ["order block 4H", "obAbove_4h", "obBelow_4h"],
  ["Asia session", "asiaHighDist", "asiaLowDist"], ["London session", "londonHighDist", "londonLowDist"], ["New York AM session", "nyamHighDist", "nyamLowDist"], ["New York PM session", "nypmHighDist", "nypmLowDist"],
];
// the windows on the New York clock (engine/features.js WINDOWS), 0 for the two hours between Asia's end and London
const WINDOWS = [{ code: 1, from: 1200, to: 1440 }, { code: 2, from: 120, to: 300 }, { code: 3, from: 300, to: 570 }, { code: 4, from: 570, to: 660 }, { code: 5, from: 660, to: 810 }, { code: 6, from: 810, to: 960 }, { code: 7, from: 960, to: 1200 }, { code: 0, from: 0, to: 120 }];
const TRIGS = ["c5", "i5", "c15", "i15", "m1"], TGS = ["R1", "R15", "R2", "lvl"], TGR = { R1: 1, R15: 1.5, R2: 2 };

function cols(master) {
  // the master row's own window code (the candle before the take, where the two hours after Asia count as Asia) keeps its
  // place under another name: "window" is the take's window below, 0 for the two hours no window trades
  const c = master.map((x) => (x === "window" ? "window5" : x));
  c.push("coin", "year", "week", "holdout", "side", "kind", "pair", "first", "lvKind", "lvCol", "takeDir", "lvPrice", "takeTmin", "window", "minInto", "wStart", "wEnd", "touchMin",
    "favWinR", "favWinAtr", "fav24R", "fav24Atr", "advWinAtr", "depthAtr", "depthAtrM1", "pathNSweep", "pathNearestRSweep", "againstNearestRSweep", "riskPctSweep", "stopAtrSweep", "confMin", "confChoch", "m5Before", "turnRelVol", "turnMin15",
    "rsi_15m", "relVol_15m", "atrPct_15m", "rsi_1h", "relVol_1h", "atrPct_1h", "rsi_4h", "relVol_4h", "atrPct_4h", "openPosPD",
    "f2_trendWith", "f2_trendAgainst", "f2_h1With", "f2_m15With", "f2_shallow", "f2_quick", "f2_lateTake", "f2_firstHalf", "f2_weekend", "f2_choch", "f2_clearPath", "f2_volTake", "f2_volConf");
  for (const g of TRIGS) { c.push(`T_${g}`, `fill_${g}`, `risk_${g}`, `ok_${g}`, `best_${g}`, `lvlR_${g}`); for (const t of TGS) c.push(`R_${g}_${t}`, `end_${g}_${t}`); }
  // grow.py reads these names for the sweep stop (the 5m close back is the system's own trigger here)
  c.push("R_sweep_R1", "R_sweep_R15", "R_sweep_R2", "R_sweep_level", "min_sweep_R1", "min_sweep_R15", "min_sweep_R2", "min_sweep_level", "confAt");
  return c;
}

function rowAt(tab, t) { // the last row whose candle opened at or before t
  const nC = tab.cols.length, tmin = (t - Fe.EPOCH) / MIN;
  let lo = 0, hi = tab.n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (tab.rows[m * nC] <= tmin) lo = m + 1; else hi = m; }
  return lo - 1;
}
function lowerBound(arr, v) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; } return lo; }
function windowOf(t) {
  const m = K.nyMin(t), w = WINDOWS.find((x) => m >= x.from && m < x.to);
  const start = t - (m - w.from) * MIN;
  return { code: w.code, minInto: m - w.from, start, end: start + (w.to - w.from) * MIN };
}

// a position from candle j0 on: the stop first when a candle reaches both; targets resolved one by one; the best excursion
function play(H, L, n, j0, side, entry, stop, targets, max) {
  const risk = side * (entry - stop), R = targets.map(() => NaN), end = targets.map(() => NaN), left = targets.filter((p) => Number.isFinite(p)).length;
  let best = -Infinity, open = left;
  for (let j = j0; j < n && j < j0 + max && open > 0; j++) {
    const hi = H[j], lo = L[j];
    const fav = side === 1 ? (hi - entry) / risk : (entry - lo) / risk;
    if (fav > best) best = fav;
    if (side === 1 ? lo <= stop : hi >= stop) { for (let k = 0; k < targets.length; k++) if (Number.isFinite(targets[k]) && Number.isNaN(R[k])) { R[k] = -1; end[k] = j; } break; }
    for (let k = 0; k < targets.length; k++) {
      if (!Number.isFinite(targets[k]) || !Number.isNaN(R[k])) continue;
      if (side === 1 ? hi >= targets[k] : lo <= targets[k]) { R[k] = side * (targets[k] - entry) / risk; end[k] = j; open--; }
    }
  }
  return { R, end, best: Math.min(best, 20) };
}

function run(coin) {
  const t0 = Date.now();
  const tab = B.read(coin, "5m"), nC = tab.cols.length, CI = tab.CI, X = tab.rows;
  const t15 = B.read(coin, "15m"), n15 = t15.cols.length, C15 = t15.CI, X15 = t15.rows;
  const htf = {}; for (const h of ["15m", "1h", "4h"]) htf[h] = B.read(coin, h);
  const H5 = new Float64Array(tab.n), L5 = new Float64Array(tab.n), C5 = new Float64Array(tab.n), T5 = new Float64Array(tab.n);
  for (let r = 0; r < tab.n; r++) { H5[r] = X[r * nC + CI.high]; L5[r] = X[r * nC + CI.low]; C5[r] = X[r * nC + CI.close]; T5[r] = Fe.EPOCH + X[r * nC + CI.tmin] * MIN; }
  // the 1m candles of the span
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  const a = Y0 - DAY, z = Y4 + 31 * DAY;
  const cnt = db.prepare("SELECT COUNT(*) AS n FROM m1 WHERE pair=? AND t>=? AND t<?").get(coin, a, z).n;
  const M = { t: new Float64Array(cnt), h: new Float64Array(cnt), l: new Float64Array(cnt), c: new Float64Array(cnt), n: cnt };
  let q = 0;
  for (const r of db.prepare("SELECT t, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").iterate(coin, a, z)) { M.t[q] = r.t; M.h[q] = r.h; M.l[q] = r.l; M.c[q] = r.c; q++; }
  db.close();
  const m1At = (t) => lowerBound(M.t, t);
  const COLS = cols(tab.cols), nO = COLS.length, O = Object.fromEntries(COLS.map((c, i) => [c, i]));
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `baseT-${coin}.f32`), fd = fs.openSync(file, "w");
  let rows = 0, takes = 0, chunk = [];
  const flush = () => { if (!chunk.length) return; const all = new Float32Array(chunk.length * nO); chunk.forEach((r, i) => all.set(r, i * nO)); fs.writeSync(fd, Buffer.from(all.buffer, all.byteOffset, all.byteLength)); rows += chunk.length; chunk = []; };
  const r0 = Math.max(1, rowAt(tab, Y0) - 1), r1 = rowAt(tab, Y4);
  const LV = A.LEVELS.map((c) => CI[c]);
  const coinIdx = COINS.indexOf(coin);
  // the nearest level ahead of a price from a row's distances (the trade's direction), its price, the count within 1.5R, the nearest behind
  const ladderAt = (r, side, from, risk) => {
    const close = C5[r]; let near = Infinity, nearP = NaN, pathN = 0, against = Infinity;
    for (const c of LV) { const d = X[r * nC + c]; if (Number.isNaN(d) || d === 0) continue; const p = close * (1 + d / 100), dist = side * (p - from); if (dist > 0) { if (risk > 0 && dist < 1.5 * risk) pathN++; if (dist < near) { near = dist; nearP = p; } } else if (dist < 0 && -dist < against) against = -dist; }
    return { nearP, nearR: risk > 0 && Number.isFinite(near) ? near / risk : NaN, pathN: risk > 0 ? pathN : NaN, againstR: risk > 0 && Number.isFinite(against) ? against / risk : NaN };
  };
  for (let i = r0; i < r1 && i + 1 < tab.n; i++) {
    const close = C5[i], Ti = T5[i] + M5, iT = i + 1; // the take candle
    if (T5[iT] - T5[i] > M5) continue; // a gap in the candles: the next candle is not the next five minutes
    for (let kIdx = 0; kIdx < KINDS.length; kIdx++) {
      for (let col = 0; col < 2; col++) {
        const d = X[i * nC + CI[KINDS[kIdx][1 + col]]];
        if (Number.isNaN(d) || d === 0) continue;
        const P = close * (1 + d / 100), takeDir = d > 0 ? 1 : -1;
        if (takeDir === 1 ? !(H5[iT] >= P * (1 - TOL)) : !(L5[iT] <= P * (1 + TOL))) continue;
        // the take: its minute, its window
        let takeMs = T5[iT];
        for (let m = m1At(T5[iT]); m < M.n && M.t[m] < T5[iT] + M5; m++) if (takeDir === 1 ? M.h[m] >= P * (1 - TOL) : M.l[m] <= P * (1 + TOL)) { takeMs = M.t[m]; break; }
        if (takeMs < Y0 || takeMs >= Y4) continue;
        takes++;
        const w = windowOf(takeMs), wEndI = rowAt(tab, w.end - 1) + 1; // the 5m candles of the window end before wEndI
        const week = Math.floor((takeMs - Y0) / WEEK), year = 1 + Math.floor((takeMs - Y0) / YEAR);
        const atr1h = (() => { const t = htf["1h"], rr = rowAt(t, Ti - HOUR); return rr >= 0 ? (t.rows[rr * t.cols.length + t.CI.atrPct] / 100) * close : NaN; })();
        // after the take, before any turn: the sweep to the window's end and the return through the level, in 1H ATRs
        let ext24 = P, favWin = 0, fav24 = 0, extWin = P;
        for (let j = iT; j < tab.n && T5[j] < takeMs + DAY; j++) {
          const beyond = takeDir === 1 ? H5[j] - P : P - L5[j], back = takeDir === 1 ? P - L5[j] : H5[j] - P;
          if (j < wEndI) { if (beyond > extWin - P) extWin = P + beyond; if (back > favWin) favWin = back; }
          if (back > fav24) fav24 = back; if (beyond > ext24 - P) ext24 = P + beyond;
        }
        // the turns, per kind of trade
        for (let kind = 1; kind <= 2; kind++) {
          const side = kind === 1 ? -takeDir : takeDir;
          const row = new Float32Array(nO).fill(NaN);
          for (let c = 0; c < nC; c++) row[c] = X[i * nC + c];
          const put = (nm, v) => { row[O[nm]] = v == null || Number.isNaN(v) ? NaN : v; };
          put("coin", coinIdx); put("year", year); put("week", week); put("holdout", week % 4 === 3 ? 1 : 0); put("side", side); put("kind", kind); put("pair", kIdx); put("first", takeDir);
          put("lvKind", kIdx); put("lvCol", col); put("takeDir", takeDir); put("lvPrice", P); put("takeTmin", (takeMs - Fe.EPOCH) / MIN); put("window", w.code); put("minInto", w.minInto); put("wStart", (w.start - Fe.EPOCH) / MIN); put("wEnd", (w.end - Fe.EPOCH) / MIN); put("touchMin", w.minInto);
          put("favWinAtr", atr1h > 0 ? favWin / atr1h : NaN); put("fav24Atr", atr1h > 0 ? fav24 / atr1h : NaN); put("advWinAtr", atr1h > 0 ? Math.abs(extWin - P) / atr1h : NaN);
          for (const h of ["15m", "1h", "4h"]) { const t = htf[h], rr = rowAt(t, Ti - Fe.TF_MS[h]); for (const c of ["rsi", "relVol", "atrPct"]) put(`${c}_${h}`, rr >= 0 ? t.rows[rr * t.cols.length + t.CI[c]] : NaN); }
          put("openPosPD", X[i * nC + CI.dayPos]);
          const sw1d = X[i * nC + CI.sw_1d], sw4h = X[i * nC + CI.sw_4h], sw1h = X[i * nC + CI.sw_1h], in15 = X[i * nC + CI.in_15m];
          put("f2_trendWith", sw1d === side && sw4h === side ? 1 : 0); put("f2_trendAgainst", sw1d === -side && sw4h === -side ? 1 : 0); put("f2_h1With", sw1h === side ? 1 : 0); put("f2_m15With", in15 === side ? 1 : 0);
          put("f2_lateTake", w.minInto >= 30 ? 1 : 0); put("f2_weekend", [0, 6].includes(X[i * nC + CI.weekday]) ? 1 : 0); put("f2_volTake", X[iT * nC + CI.relVol] >= 1.5 ? 1 : 0);
          // the turns: entry at the close, the stop past the extreme from the take to the turn, the targets
          const turn = (g) => {
            // returns { j: the entry candle's 5m index (the outcome scan starts at j + 1), entry, T (ms, the close), ext, m: for m1 the minute index }
            if (g === "c5" || g === "i5") {
              for (let j = iT; j < wEndI && j < tab.n; j++) {
                const ok = g === "c5" ? (kind === 1 ? (takeDir === 1 ? C5[j] < P : C5[j] > P) : (takeDir === 1 ? C5[j] > P : C5[j] < P)) : X[j * nC + CI.inEvent] === side && (kind === 1 || (takeDir === 1 ? C5[j] > P : C5[j] < P));
                if (!ok) continue;
                let ext = side === 1 ? Infinity : -Infinity; for (let q2 = iT; q2 <= j; q2++) { const v = side === 1 ? L5[q2] : H5[q2]; if (side === 1 ? v < ext : v > ext) ext = v; }
                return { j, entry: C5[j], T: T5[j] + M5, ext, choch: X[j * nC + CI.inChoch], relVol: X[j * nC + CI.relVol] };
              }
              return null;
            }
            if (g === "c15" || g === "i15") {
              let k = rowAt(t15, T5[iT]); if (k < 0) return null;
              for (; k < t15.n; k++) {
                const tk = Fe.EPOCH + X15[k * n15 + C15.tmin] * MIN, Tk = tk + 15 * MIN;
                if (Tk <= takeMs) continue; if (Tk > w.end) return null;
                const ck = X15[k * n15 + C15.close];
                const ok = g === "c15" ? (kind === 1 ? (takeDir === 1 ? ck < P : ck > P) : (takeDir === 1 ? ck > P : ck < P)) : X15[k * n15 + C15.inEvent] === side && (kind === 1 || (takeDir === 1 ? ck > P : ck < P));
                if (!ok) continue;
                const j = rowAt(tab, Tk - M5); if (j < iT) return null;
                let ext = side === 1 ? Infinity : -Infinity; for (let q2 = iT; q2 <= j; q2++) { const v = side === 1 ? L5[q2] : H5[q2]; if (side === 1 ? v < ext : v > ext) ext = v; }
                return { j, entry: ck, T: Tk, ext, choch: X15[k * n15 + C15.inChoch], relVol: X15[k * n15 + C15.relVol] };
              }
              return null;
            }
            // m1: the first 1m close back across the level (a break: beyond it) from the take minute, inside the window
            let ext = side === 1 ? Infinity : -Infinity;
            for (let m = m1At(takeMs); m < M.n && M.t[m] + MIN <= w.end; m++) {
              const v = side === 1 ? M.l[m] : M.h[m]; if (side === 1 ? v < ext : v > ext) ext = v;
              const ok = kind === 1 ? (takeDir === 1 ? M.c[m] < P : M.c[m] > P) : (takeDir === 1 ? M.c[m] > P : M.c[m] < P);
              if (ok) return { m, entry: M.c[m], T: M.t[m] + MIN, ext, j: rowAt(tab, M.t[m]) };
            }
            return null;
          };
          let Tc5 = NaN, Ti5 = NaN, Ti15 = NaN;
          for (const g of TRIGS) {
            const u = turn(g);
            if (!u) continue;
            const Tmin = (u.T - takeMs) / MIN;
            put(`T_${g}`, Tmin); put(`fill_${g}`, (u.T - Fe.EPOCH) / MIN);
            if (g === "c5") Tc5 = Tmin; if (g === "i5") Ti5 = Tmin; if (g === "i15") Ti15 = Tmin;
            const stop = u.ext - side * u.ext * BUF, risk = side * (u.entry - stop), riskPct = (100 * risk) / u.entry;
            put(`risk_${g}`, risk > 0 ? riskPct : NaN);
            put(`ok_${g}`, w.code !== 0 && u.T >= w.start + 30 * MIN && u.T <= w.end - 10 * MIN && risk > 0 && riskPct <= 3 ? 1 : 0);
            if (!(risk > 0)) continue;
            // the next level ahead from the row at the turn (the m1 turn reads the last close before the take)
            const lr = g === "m1" ? i : u.j, lad = ladderAt(lr, side, u.entry, risk);
            const lvlT = Number.isFinite(lad.nearP) ? lad.nearP - side * lad.nearP * BUF : NaN, lvlOk = Number.isFinite(lvlT) && side * (lvlT - u.entry) >= 1.5 * risk;
            put(`lvlR_${g}`, lvlOk ? side * (lvlT - u.entry) / risk : NaN);
            const targets = [u.entry + side * risk, u.entry + side * 1.5 * risk, u.entry + side * 2 * risk, lvlOk ? lvlT : NaN];
            const o = g === "m1" ? play(M.h, M.l, M.n, u.m + 1, side, u.entry, stop, targets, MAX1) : play(H5, L5, tab.n, u.j + 1, side, u.entry, stop, targets, MAX5);
            put(`best_${g}`, o.best);
            for (let k = 0; k < TGS.length; k++) { put(`R_${g}_${TGS[k]}`, o.R[k]); put(`end_${g}_${TGS[k]}`, Number.isNaN(o.end[k]) ? NaN : ((g === "m1" ? M.t[o.end[k]] : T5[o.end[k]]) - Fe.EPOCH) / MIN); }
            if (g === "c5") {
              put("depthAtr", atr1h > 0 ? Math.abs(u.ext - P) / atr1h : NaN); put("riskPctSweep", riskPct); put("stopAtrSweep", X[i * nC + CI.atr] > 0 ? risk / X[i * nC + CI.atr] : NaN);
              put("pathNSweep", lad.pathN); put("pathNearestRSweep", lad.nearR); put("againstNearestRSweep", lad.againstR); put("confMin", w.minInto + Tmin); put("confChoch", u.choch); put("turnRelVol", u.relVol);
              put("favWinR", favWin / risk); put("fav24R", fav24 / risk);
              put("f2_shallow", atr1h > 0 && Math.abs(u.ext - P) < 0.25 * atr1h ? 1 : 0); put("f2_quick", Tmin <= 15 ? 1 : 0); put("f2_firstHalf", u.T <= w.start + (w.end - w.start) / 2 ? 1 : 0); put("f2_choch", u.choch); put("f2_clearPath", !(lad.nearR < 1.5) ? 1 : 0); put("f2_volConf", u.relVol >= 1.5 ? 1 : 0);
              put("confAt", (u.T - Fe.EPOCH) / MIN);
              put("R_sweep_R1", o.R[0]); put("R_sweep_R15", o.R[1]); put("R_sweep_R2", o.R[2]); put("R_sweep_level", o.R[3]);
              for (let k = 0; k < TGS.length; k++) put(["min_sweep_R1", "min_sweep_R15", "min_sweep_R2", "min_sweep_level"][k], Number.isNaN(o.end[k]) ? NaN : (T5[o.end[k]] - w.start) / MIN);
            }
            if (g === "m1") put("depthAtrM1", atr1h > 0 ? Math.abs(u.ext - P) / atr1h : NaN);
            if (g === "c15") put("turnMin15", Tmin);
          }
          put("m5Before", Number.isFinite(Ti15) ? (Number.isFinite(Ti5) && Ti5 <= Ti15 ? 1 : 0) : NaN);
          chunk.push(row);
          if (chunk.length >= 20000) flush();
        }
      }
    }
  }
  flush();
  fs.closeSync(fd);
  fs.writeFileSync(path.join(OUT, `baseT-${coin}.json`), JSON.stringify({ coin, n: rows, takes, cols: COLS, kinds: KINDS.map((k) => k[0]), coins: COINS, from: Y0, to: Y4, builtAt: new Date().toISOString(), seconds: Math.round((Date.now() - t0) / 1000) }));
  return { takes, rows, seconds: Math.round((Date.now() - t0) / 1000) };
}

if (require.main === module) {
  const coin = process.argv[2];
  if (!coin) { console.error("usage: level_takes.js COIN [from] [to]"); process.exit(2); }
  console.log(coin, JSON.stringify(run(coin)));
}
module.exports = { run, KINDS, cols };
