// The scout on history (docs/simulator-design.md, The backtest, step by step. the old plan (git 118643b9^), phase 8). One market
// of a locked setup: the reader of its conditions (tools/condition-reader.js) finds every plan, its fill and its cancel,
// and each filled plan is played to its end by the engine's strict player (engine/position-play.js playStrict, the twin of
// server/position_result.py play_strict). Everything in R. Then against chance: for each trade, random 5m closes of the
// same market, year, window and side, entered at the price then with that trade's own stop and target distance in percent,
// played by the same player. The random draws come from a seed, so the same run gives the same answer.
//
//   const S = require("./scout.js");
//   S.market(db, coin, setup, { from, to, sets, seed, budget }) -> { coin, trades, formings, days, sets: { done, sums, counts } }
//     trades  [{ formed, filled, side, entry, stop, target, exit, R, at, mins, year, window, nearAt }], their minutes read only up to `to`
//     sets    the baseline's sums of R a set, and how many trades each holds, for as many sets as the budget allowed
//   S.rng(seed)   the seeded random numbers (mulberry32)
"use strict";
require("./clock.js"); // the time of day from the test world's clock when the server runs one (PLAN.md Chapter 15)
const R = require("./condition-reader.js");
const K = require("./rule-kit.js");
const T = require("./history-candles.js");
const P = require("../engine/position-play.js");
const H = require("./history-split.js");
const TS = require("./trader-settings.js");

const MIN = 60000, M5 = 5 * MIN, DAY = 86400000;

// the history's minutes of [from, to), as columns
function minutesOf(db, coin, from, to) {
  const rows = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from, to);
  const n = rows.length, M = { n, t: new Float64Array(n), o: new Float64Array(n), h: new Float64Array(n), l: new Float64Array(n), c: new Float64Array(n) };
  rows.forEach((r, i) => { M.t[i] = r.t; M.o[i] = r.o; M.h[i] = r.h; M.l[i] = r.l; M.c[i] = r.c; });
  return M;
}
function indexAt(M, t) { // the first minute at or after t
  let lo = 0, hi = M.n;
  while (lo < hi) { const m = (lo + hi) >> 1; if (M.t[m] < t) lo = m + 1; else hi = m; }
  return lo;
}
// a coin's tick from the minutes a trade is played on: the smallest positive step between their prices (the server's
// tick_of_rows)
function tickOf(bars) {
  const v = [...new Set(bars.flatMap((b) => [b.open, b.high, b.low, b.close]))].sort((a, b) => a - b);
  let best = Infinity;
  for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] > 0 && v[i] - v[i - 1] < best) best = v[i] - v[i - 1];
  return Number.isFinite(best) ? Number(best.toPrecision(6)) : 0;
}
// the coin's tick as the server reads it (server/backtest_store.py coin_tick): the smallest step of the minutes of the 30
// days before the order, kept for the coin once a full month was read. Never a minute after the order
const TICK_DAYS = 30;
function tickBefore(M, t, kept) {
  if (kept.tick) return kept.tick;
  const a = indexAt(M, t - TICK_DAYS * DAY), z = indexAt(M, t), bars = [];
  for (let i = a; i < z; i++) bars.push({ open: M.o[i], high: M.h[i], low: M.l[i], close: M.c[i] });
  const tick = tickOf(bars);
  if (tick && bars.length >= (TICK_DAYS * 1440) / 2) kept.tick = tick;
  return tick;
}
// one trade played from its entry moment, on its minutes in windows of growing length, never past the end of the minutes
function play(M, trade, kept = {}) {
  const start = indexAt(M, trade.entryTime);
  const tick = tickBefore(M, trade.entryTime, kept);
  if (!(tick > 0)) return { exit: "open", R: null, at: null, mins: null };
  for (let span = 1440; ; span *= 4) {
    const z = Math.min(M.n, start + span), bars = [];
    for (let i = start; i < z; i++) bars.push({ time: M.t[i], open: M.o[i], high: M.h[i], low: M.l[i], close: M.c[i] });
    const got = P.play(bars, trade, [], { strict: true, tick }); // the strict player, as the server plays
    if (got.exit !== "open" || z >= M.n) return got;
  }
}

// seeded random numbers: the same seed, the same draws
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const yearOf = (t) => new Date(t + 3600000).getUTCFullYear(); // the Berlin year, near enough for a whole year's bucket

function candlesOf(db, coin, from, to) {
  const load = (tf, back) => T.load(db, coin, tf, from - back, to);
  const ask = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  return {
    b5: load("5m", 10 * DAY), b15: load("15m", 20 * DAY), b1h: load("1h", 60 * DAY),
    htf: { "4h": load("4h", 240 * DAY), "1d": load("1d", 700 * DAY), "1w": load("1w", 1400 * DAY) },
    minutes: (a, z) => ask.all(coin, a, Math.min(z, to)),
  };
}

// part: the part of the history the backtest reads (PLAN.md Chapter 2, Check for a frozen setup): only trades that form
// in it and close inside it count, a trade whose hold would cross into another part is dropped. split: his, or a test
// world's own
// a window is clean when 95 percent of the minutes from 24 hours before it to its expiry have a trade, and no exchange
// silence falls inside it (PLAN.md Chapter 2). Other windows are thin: shown, and left out of every gate
const CLEAN = 0.95;
function thinOf(pre, M, silences, a, z) {
  const count = (T, x, y) => { const lo = (t) => { let l = 0, h = T.length; while (l < h) { const m = (l + h) >> 1; if (T[m] < t) l = m + 1; else h = m; } return l; }; return lo(y) - lo(x); };
  const have = count(pre, a, z) + count(M.t, a, z), want = Math.max(1, Math.round((z - a) / 60000));
  if (have / want < CLEAN) return true;
  return (silences || []).some(([sa, sb]) => sa < z && sb >= a);
}

function market(db, coin, setup, opts) {
  const { from, to, sets = 1000, seed = 1, budget = 60000, part, split, hold, silences } = opts;
  if (part != null && !H.PARTS.includes(part)) throw new Error(`"${part}" is not a part of the history`);
  const c = candlesOf(db, coin, from, to);
  // the near warning as the trader set it (tools/trader-settings.js): Live reads the same, so each trade carries the
  // near Live would have rung for it (nearAt), and its plans and fills are the same with or without it
  const near = opts.near === undefined ? TS.nearOf() : opts.near;
  const run = R.run(K.handle(c, to), setup, { from, to, near });
  const nearAt = new Map(run.events.filter((e) => e.kind === "near").map((e) => [e.plan, e.t]));
  const M = minutesOf(db, coin, from, to);
  // the day before the span, for the clean minutes of a window that forms on its first day
  const pre = db.prepare("SELECT t FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - DAY, from).map((r) => r.t);
  const plans = new Map(run.events.filter((e) => e.kind === "forming").map((e) => [e.plan, e]));
  const dir = setup.side === "long" ? 1 : -1, trades = [], kept = {}, atClose = setup.entry && setup.entry.at === "close";
  for (const e of run.events) {
    if (e.kind !== "entry") continue;
    const p = plans.get(e.plan);
    // an entry at the close is in at the close: a market entry, filled at the open of the minute that follows it
    const got = play(M, { side: dir, entryTime: e.t, entry: p.entry, stop: p.stop, target: p.target, ...(atClose ? { market: true } : {}) }, kept);
    // its expiry: the style's longest hold when the job gives one (known before the outcome), else its own end
    const end = Math.min(to, hold != null ? p.t + hold : (got.at || e.t) + 60000);
    const thin = thinOf(pre, M, silences, p.t - DAY, Math.max(end, p.t + 60000));
    trades.push({ formed: p.t, filled: e.t, side: setup.side, entry: p.entry, stop: p.stop, target: p.target, ...got, year: yearOf(p.t), window: K.kzOf(p.t), ...(thin ? { thin: true } : {}), ...(nearAt.has(e.plan) ? { nearAt: nearAt.get(e.plan) } : {}) });
  }
  const dayList = [...new Set(c.b5.filter((b) => b.time >= from && b.time < to).map((b) => K.berlin(b.time + M5).day))];
  const daysByYear = {};
  for (const d of dayList) { const y = new Date(d * DAY).getUTCFullYear(); daysByYear[y] = (daysByYear[y] || 0) + 1; }
  // a window is counted once: a plan read again at a new day's first close is the same window (as the search and Live
  // count it), though it may fill as a trade of its own
  const formings = run.events.filter((e) => e.kind === "forming" && !e.again && (part == null || H.inPart(part, e.t, 0, split || H.load()))).length;
  let purged = 0;
  if (part != null) {
    // a trade is kept when it forms in the part and the style's longest hold from there stays in it (PLAN.md Chapter 2,
    // the purging step). The hold is known before the outcome: whether a trade is kept never depends on how it ended
    const sp = split || H.load(), within = (tr) => H.inPart(part, tr.formed, hold != null ? hold : Math.max(0, (tr.at || tr.filled) - tr.formed + 1), sp);
    const mine = trades.filter((tr) => H.partOf(tr.formed, sp) === part), kept = mine.filter(within);
    purged = mine.length - kept.length; // dropped by the purging step: formed in the part, its hold would cross into another part
    trades.length = 0;
    trades.push(...kept);
  }
  return { coin, trades, purged, formings, days: dayList.length, daysByYear, sets: baseline(c, M, trades, { sets, seed, budget, dir, from, kept }) };
}

// against chance: each set one random close a trade, of its market, year, window and side, with its own stop and target
// distance in percent of its entry, played by the same player. Sums of R a set over the trades that ended
function baseline(c, M, trades, { sets, seed, budget, dir, from, kept = {} }) {
  const done = trades.filter((t) => t.exit === "stop" || t.exit === "target");
  const pools = new Map(); // year|window -> the 5m closes to draw from
  for (const b of c.b5) {
    const t = b.time + M5;
    if (t < from || t > M.t[M.n - 1]) continue; // inside the span only: the warm up's closes have no minutes
    const k = `${yearOf(t)}|${K.kzOf(t)}`;
    if (!pools.has(k)) pools.set(k, []);
    pools.get(k).push(t);
  }
  const next = rng(seed), sums = [], counts = [], t0 = performance.now(); // its time budget: the system's clock, a stopped test clock never ends it
  for (let s = 0; s < sets && done.length; s++) {
    if (performance.now() - t0 > budget) break; // inside its time budget: as many sets as it allowed, said on the page
    let sum = 0, n = 0;
    for (const tr of done) {
      const pool = pools.get(`${tr.year}|${tr.window}`);
      if (!pool || !pool.length) continue;
      const at = pool[Math.floor(next() * pool.length)], i = indexAt(M, at);
      if (i >= M.n) continue;
      const price = M.o[i], stopPct = Math.abs(tr.entry - tr.stop) / tr.entry, tgtPct = Math.abs(tr.target - tr.entry) / tr.entry;
      const got = play(M, { side: dir, entryTime: at, market: true, entry: price, stop: price * (1 - dir * stopPct), target: price * (1 + dir * tgtPct) }, kept);
      if (got.exit === "stop" || got.exit === "target") { sum += got.R; n++; }
    }
    sums.push(Math.round(sum * 1000) / 1000); counts.push(n);
  }
  return { done: sums.length, sums, counts };
}

module.exports = { market, baseline, rng, play, minutesOf, tickOf, tickBefore, thinOf, CLEAN };
