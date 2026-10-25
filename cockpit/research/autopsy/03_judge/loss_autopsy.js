// The loss autopsy (00_rules.md, "The loss autopsy loop", 2026-10-25): every take of a base L folder with a 1.5R trade (the
// entry at the turn's close, the stop past the sweep) replayed on the 5m candles of the master dataset, exact OHLC. For each:
// the best excursion in R before the exit, how the stop was hit (closed through or wicked, price back at the entry within 3, 6
// or 12 candles, how far past the stop in R), whether the target came within 48 candles after the stop (an early entry),
// whether the turn was never a turn, and the alternatives a lesson needs: the entry at the second close beyond the turn, the
// stop past the sweep plus a quarter, a half and one 1H ATR. Writes autopsyL-<coin>.f32 and .json beside the base.
//   EDGE_OUT=<master tables> node cockpit/research/autopsy/03_judge/loss_autopsy.js <base folder> [COIN ...]
"use strict";
const fs = require("fs"), path = require("path");
const B = require("../../edge/00_master_dataset/build.js");
const Fe = require("../../../engine/features.js");

const MIN = 60000, BUF = 0.0001, MAX = 6000, AFTER = 48, BACK = [3, 6, 12], WIDEN = [0.25, 0.5, 1.0];
const COLS = ["row", "bestR", "exitCandles", "closeThrough", "back3", "back6", "back12", "pastStopR", "early48", "neverTurn", "fast3", "R2nd", "min2nd", "Rw025", "Rw05", "Rw10", "minW025", "minW05", "minW10"];
const folder = process.argv[2];
if (!folder) { console.error("usage: loss_autopsy.js <base folder> [COIN ...]"); process.exit(2); }

function rowAt(tab, t) {
  const nC = tab.cols.length, tmin = (t - Fe.EPOCH) / MIN;
  let lo = 0, hi = tab.n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (tab.rows[m * nC] <= tmin) lo = m + 1; else hi = m; }
  return lo - 1;
}

// a position from candle j on: the stop first when a candle reaches both; returns { R, exitJ, bestR, through }
function play(tab, j0, side, entry, stop, target) {
  const nC = tab.cols.length, CI = tab.CI, risk = side * (entry - stop);
  let best = -Infinity;
  for (let j = j0; j < tab.n && j < j0 + MAX; j++) {
    const lo = tab.rows[j * nC + CI.low], hi = tab.rows[j * nC + CI.high], cl = tab.rows[j * nC + CI.close];
    const fav = side === 1 ? (hi - entry) / risk : (entry - lo) / risk;
    if (fav > best) best = fav;
    if (side === 1 ? lo <= stop : hi >= stop) return { R: -1, exitJ: j, bestR: best, through: side * (cl - stop) < 0 ? 1 : 0 };
    if (side === 1 ? hi >= target : lo <= target) return { R: side * (target - entry) / risk, exitJ: j, bestR: best, through: 0 };
  }
  return null;
}

function run(coin) {
  const meta = JSON.parse(fs.readFileSync(path.join(folder, `baseL-${coin}.json`), "utf8"));
  const buf = fs.readFileSync(path.join(folder, `baseL-${coin}.f32`));
  const X = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4), nC = meta.cols.length, ci = Object.fromEntries(meta.cols.map((c, i) => [c, i]));
  const tab = B.read(coin, "5m"), tC = tab.cols.length, CI = tab.CI;
  const out = [];
  for (let r = 0; r < meta.n; r++) {
    const g = (c) => X[r * nC + ci[c]];
    const R15 = g("R_sweep_R15"), riskPct = g("riskPctSweep");
    if (!Number.isFinite(R15) || !(riskPct > 0)) continue;
    const side = g("side"), entry = g("close"), T = Fe.EPOCH + g("confAt") * MIN, j0 = rowAt(tab, T - 5 * MIN) + 1;
    if (j0 < 1 || j0 >= tab.n) continue;
    const risk = (riskPct / 100) * entry, stop = entry - side * risk, target = entry + side * 1.5 * risk;
    const o = play(tab, j0, side, entry, stop, target);
    if (!o) continue;
    const row = new Float32Array(COLS.length).fill(NaN);
    row[0] = r; row[1] = Math.min(o.bestR, 20); row[2] = o.exitJ - j0 + 1; // the excursion clipped at 20R (a stop a few ticks away makes any move a hundred R)
    if (o.R < 0) {
      row[3] = o.through;
      // after the stop: price back at the entry within N candles, how far past the stop it went, the target within 48 candles
      let back = [0, 0, 0], past = 0, early = 0;
      for (let k = 1; k <= AFTER && o.exitJ + k < tab.n; k++) {
        const j = o.exitJ + k, lo = tab.rows[j * tC + CI.low], hi = tab.rows[j * tC + CI.high];
        const fav = side === 1 ? hi : lo, adv = side === 1 ? lo : hi;
        if (k <= 12) { const p = side * (stop - adv) / risk; if (p > past) past = p; BACK.forEach((n, i) => { if (k <= n && side * (fav - entry) >= 0) back[i] = 1; }); }
        if (side * (fav - target) >= 0) { early = 1; break; }
      }
      row[4] = back[0]; row[5] = back[1]; row[6] = back[2]; row[7] = Math.min(past, 20); row[8] = early;
      const c1 = tab.rows[j0 * tC + CI.close];
      row[9] = side * (c1 - entry) < 0 && o.bestR < 0.3 ? 1 : 0;
    } else row[10] = o.exitJ - j0 + 1 <= 3 ? 1 : 0;
    // the second close beyond the turn: the next candle closes further the trade's way, enter at its close, the same stop
    const c1 = tab.rows[j0 * tC + CI.close];
    if (side * (c1 - entry) > 0) {
      const risk2 = side * (c1 - stop);
      if (risk2 > 0) { const o2 = play(tab, j0 + 1, side, c1, stop, c1 + side * 1.5 * risk2); if (o2) { row[11] = o2.R; row[12] = o2.exitJ - j0 + 1; } }
    }
    // the stop widened by a share of the 1H ATR, the target 1.5 of the new risk
    const atr1 = (g("atrPct_1h") / 100) * entry;
    if (atr1 > 0) WIDEN.forEach((w, i) => { const s2 = stop - side * w * atr1, r2 = side * (entry - s2); const o2 = play(tab, j0, side, entry, s2, entry + side * 1.5 * r2); if (o2) { row[13 + i] = o2.R; row[16 + i] = o2.exitJ - j0 + 1; } });
    out.push(row);
  }
  const all = new Float32Array(out.length * COLS.length);
  out.forEach((x, i) => all.set(x, i * COLS.length));
  fs.writeFileSync(path.join(folder, `autopsyL-${coin}.f32`), Buffer.from(all.buffer, all.byteOffset, all.byteLength));
  fs.writeFileSync(path.join(folder, `autopsyL-${coin}.json`), JSON.stringify({ coin, n: out.length, cols: COLS, builtAt: new Date().toISOString() }));
  return out.length;
}

const want = process.argv.slice(3).length ? process.argv.slice(3) : JSON.parse(fs.readFileSync(path.join(folder, "baseL-BTC.json"), "utf8")).coins;
for (const coin of want) { const t0 = Date.now(); const n = run(coin); console.log(coin, n, "trades", Math.round((Date.now() - t0) / 1000) + " s"); }
