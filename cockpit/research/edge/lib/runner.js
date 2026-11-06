// The hypothesis runner of the edge program (D142, stage 3). A hypothesis is a condition read on one candle's row of the master
// dataset (and the rows before it), a side, a stop and a list of targets; the runner enters at that candle's close, plays the
// trade by the trading rules (edge-lib.play), one trade per coin at a time, and writes the shared format with the random
// baseline and the walk forward table. Hypotheses are written before they run and never tuned on the result (a track lists them).
//
//   run(dir, hyp, opts)   hyp = { name, hypothesis, rule, tf, when(ctx, r) -> 1 | -1 | 0, stop(ctx, r, side) -> price, targets }
//        ctx = { get(r, col), row(r), n, coin, table } with the table of hyp.tf; targets: "R1.5" "R2" "R3", or a column name of a
//        level distance (the target just before that level, kept only when it pays at least 1.5R), or a function (ctx, r, side)
//        -> price. opts.coins limits the coins, opts.baseline false skips the baseline.
"use strict";
const L = require("./edge-lib.js");
const BUF = 1e-4;

function run(dir, hyp, opts = {}) {
  const tf = hyp.tf || "5m", ms = L.Fe.TF_MS[tf], targets = hyp.targets || ["R1.5", "R2", "R3"];
  const keyOf = (tg) => (typeof tg === "function" ? tg.label || "level" : String(tg)); // a function target carries its label
  const byTarget = Object.fromEntries(targets.map((t) => [keyOf(t), []]));
  let signals = 0;
  for (const coin of opts.coins || L.coins()) {
    const table = L.read(coin, tf), nC = table.cols.length, CI = table.CI;
    const ctx = { coin, table, n: table.n, get: (r, col) => table.rows[r * nC + CI[col]], row: (r) => table.row(r), time: (r) => table.time(r) };
    const busy = {};
    for (let r = 1; r < table.n; r++) {
      const side = hyp.when(ctx, r);
      if (!side) continue;
      signals++;
      const time = ctx.time(r), close = ctx.get(r, "close"), from = time + ms;
      const stop = hyp.stop(ctx, r, side);
      if (stop == null || !(side * (close - stop) > 0)) continue;
      const risk = side * (close - stop);
      if (risk / close > 0.03) continue; // a stop beyond 3 percent is no day trade
      // the fill: not in a window's first 30 or last 10 minutes (the trading rules), by the row's window minutes
      const into = ctx.get(r, "minIntoWindow"), wcode = ctx.get(r, "window"), wlen = { 1: 240, 2: 180, 3: 270, 4: 90, 5: 150, 6: 150, 7: 240 }[wcode] || 240;
      if (into < 30 || into > wlen - 10) continue;
      for (const tg of targets) {
        const key = keyOf(tg), list = byTarget[key];
        let target;
        if (typeof tg === "function") target = tg(ctx, r, side);
        else if (/^R[\d.]+$/.test(tg)) target = close + side * +tg.slice(1) * risk;
        else { const d = ctx.get(r, tg); if (Number.isNaN(d) || side * d <= 0) continue; const p = close * (1 + d / 100); target = p - side * p * BUF; if (side * (target - close) < 1.5 * risk) continue; }
        if (target == null || !(side * (target - close) > 0)) continue;
        if (busy[key] != null && from < busy[key]) continue; // one trade per coin at a time, per target
        const o = L.play(coin, side, from, close, stop, target);
        if (!o) continue;
        busy[key] = o.exitAt == null ? from + 36 * L.HOUR : o.exitAt;
        list.push({ ...o, coin, side, time, window: wcode, weekday: ctx.get(r, "weekday"), entry: close, stop, target, feeR: L.feeR(close, stop), tf });
      }
    }
    process.stderr.write(coin + " ");
  }
  process.stderr.write("\n");
  const out = {};
  for (const [key, trades] of Object.entries(byTarget)) {
    const base = opts.baseline === false || !trades.length ? null : L.baseline(trades, tf);
    out[key] = opts.collect ? { trades, signals } : L.write(dir, `${hyp.name} target ${key}`, { hypothesis: hyp.hypothesis, rule: hyp.rule + ` Target ${key}.`, trades, extra: { baseline: base, more: { signals, tf } } });
  }
  return out;
}

// ---- stops the hypotheses share (prices from the row)
const STOPS = {
  // past the live swing leg's start (the swing point behind the move)
  swingLeg: (ctx, r, side) => { const p = ctx.get(r, "swLegFrom"); return Number.isNaN(p) ? null : p - side * p * BUF; },
  // past the extreme of the last k candles (the sweep's or the pullback's extreme)
  extreme: (k) => (ctx, r, side) => { let e = side === 1 ? Infinity : -Infinity; for (let q = Math.max(0, r - k); q <= r; q++) e = side === 1 ? Math.min(e, ctx.get(q, "low")) : Math.max(e, ctx.get(q, "high")); return e - side * e * BUF; },
  // past the far edge of the nearest zone the close sits in or just left (an FVG or order block of this timeframe), else the extreme of 6
  zoneFar: (ctx, r, side) => { const close = ctx.get(r, "close"), d = side === 1 ? ctx.get(r, "fvgBelow_own") : ctx.get(r, "fvgAbove_own"), sz = side === 1 ? ctx.get(r, "fvgBelowSize_own") : ctx.get(r, "fvgAboveSize_own"); if (!Number.isNaN(d) && Math.abs(d) < 0.3) { const far = close * (1 + (d - side * sz) / 100); return far - side * far * BUF; } return STOPS.extreme(6)(ctx, r, side); },
  // one ATR of this timeframe
  atr: (ctx, r, side) => { const a = ctx.get(r, "atr"); return Number.isNaN(a) ? null : ctx.get(r, "close") - side * a; },
};
// a level the sweep of which this candle completes: taken now and not the candle before
const tookNow = (ctx, r, col) => ctx.get(r, col) === 1 && ctx.get(r - 1, col) === 0;
// a change of character or break on this candle, by side
const eventOn = (ctx, r) => (ctx.get(r, "inEvent") === 1 ? 1 : ctx.get(r, "inEvent") === -1 ? -1 : 0);
const chochOn = (ctx, r) => (ctx.get(r, "inChoch") === 1 ? eventOn(ctx, r) : 0);
const killzone = (ctx, r) => [2, 4, 6].includes(ctx.get(r, "window"));

module.exports = { run, STOPS, tookNow, eventOn, chochOn, killzone, BUF };
