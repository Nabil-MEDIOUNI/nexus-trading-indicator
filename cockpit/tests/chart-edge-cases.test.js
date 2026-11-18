// What the chart computes for its layers and the Nexus table, under the inputs that break indicators (2026-11-18, the trader:
// "stress test the indicators, and consider their edge cases"). For each case the chart's layers (the Nexus overlay, the fair
// value gaps, Liquidity Swings, the S/R channels, the RSI) and the Nexus table's row (engine/map-events.js, as chart-view.js
// reads it) must not throw, must hold no NaN or Infinity, must draw nothing after the last candle they were given (a replay
// moment), and must draw no price outside the candles they were given (never a value from another coin). Synthetic candles,
// no network, no history.
//   node --test cockpit/tests/chart-edge-cases.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const M = require("../engine/market.js");
const O = require("../engine/nexus-overlay.js");
const ME = require("../engine/map-events.js");
const FVG = require("../engine/fvg.js");
const LQ = require("../engine/liquidity-swings.js");
const SR = require("../engine/sr-channels.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const TF_MS = ME.TF_MS;
const TF_MIN = { "1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440, "1w": 10080 };

// a seeded random walk (mulberry32) of n candles of tf from t0, around price p0
function walk(n, tf, { seed = 11, t0 = Date.UTC(2026, 0, 5), p0 = 100, skip = null } = {}) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = [], ms = TF_MS[tf];
  let p = p0;
  for (let i = 0; i < n; i++) {
    const time = t0 + i * ms;
    const o = p, c = o * (1 + (rnd() - 0.5) * 0.02), h = Math.max(o, c) * (1 + rnd() * 0.004), l = Math.min(o, c) * (1 - rnd() * 0.004);
    p = c;
    if (skip && skip(time)) continue; // an exchange hole or a market closed: no candle
    out.push({ time, open: o, high: h, low: l, close: c, volume: 1 + rnd() * 10 });
  }
  return out;
}
const flat = (n, tf, price = 100, t0 = Date.UTC(2026, 0, 5)) => Array.from({ length: n }, (_, i) => ({ time: t0 + i * TF_MS[tf], open: price, high: price, low: price, close: price, volume: 0 }));
// the higher timeframe candles built from the chart's own candles (as the page builds a replay's: nexus-chart.js cutCtx)
function up(bars, tf) {
  const ms = TF_MS[tf], out = [];
  for (const b of bars) {
    const t = tf === "1w" ? Math.floor((b.time - 4 * DAY) / ms) * ms + 4 * DAY : Math.floor(b.time / ms) * ms, last = out[out.length - 1];
    if (last && last.time === t) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; last.volume += b.volume; }
    else out.push({ time: t, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume });
  }
  return out;
}

// the Nexus table's row as chart-view.js liveRow() reads it (asked at Infinity: every event known, the time it was asked left out)
function tableRow(candles, tf) { const m = ME.mapAt(ME.events(candles, tf, ["swing", "internal"]), ME.series(candles, tf), Infinity); return { internal: m.internal, swingBias: m.swingBias, ema: m.ema }; }
// everything the chart computes from one coin's candles (what nexus-chart.js render() and chart-view.js liveRow() call)
function layersOf(tf, candles, ctx = {}) {
  const ms = TF_MS[tf];
  return {
    overlay: O.overlay({ tfMin: TF_MIN[tf], candles, h1: ctx.h1 || [], h4: ctx.h4 || [], d: ctx.d || [], w: ctx.w || [] }),
    fvg: FVG.fvgs(candles, ms),
    liquidity: LQ.liquiditySwings(candles),
    sr: SR.srChannels(candles),
    rsi: Array.from(M.rsiSeries(candles, 14)),
    table: candles.length < 3 ? null : tableRow(candles, tf),
  };
}
// every number in a value, with the key it sits under
function numbers(v, key = "", out = []) {
  if (typeof v === "number") out.push([key, v]);
  else if (Array.isArray(v)) v.forEach((x) => numbers(x, key, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) numbers(x, k, out);
  return out;
}
const TIME_KEYS = /^(t|t1|t2|tLabel|time|from|to|drawnAt|knownAt|start|end|born|bornAt|at|until|left|right)$/;
const PRICE_KEYS = /^(y|y1|y2|top|bottom|price|level|high|low|open|close|mid|fast|slow|hi|lo|upper|lower)$/;
// the checks every case runs
function holds(name, tf, candles, ctx = {}) {
  let out;
  assert.doesNotThrow(() => { out = layersOf(tf, candles, ctx); }, name);
  const nums = numbers(out);
  for (const [k, v] of nums) assert.ok(Number.isFinite(v), `${name}: ${k} is ${v}`);
  if (!candles.length) return out;
  const last = candles[candles.length - 1].time, ms = TF_MS[tf];
  const lows = [candles, ...Object.values(ctx)].flat().map((b) => b.low), highs = [candles, ...Object.values(ctx)].flat().map((b) => b.high);
  const lo = Math.min(...lows), hi = Math.max(...highs), pad = (hi - lo) * 1e-9 + Math.abs(hi) * 1e-12;
  for (const [k, v] of nums) {
    // a line drawn into the future reaches at most the indicator's 20 bars of extension past the last candle
    if (TIME_KEYS.test(k) && v > 1e11) assert.ok(v <= last + 21 * ms, `${name}: ${k} ${new Date(v).toISOString()} is after the last candle ${new Date(last).toISOString()}`);
    if (PRICE_KEYS.test(k) && Math.abs(v) > 0) assert.ok(v >= lo - pad && v <= hi + pad, `${name}: ${k} ${v} is outside the candles' range ${lo} to ${hi}`);
  }
  if (out.table) for (const k of ["internal", "swingBias", "ema"]) assert.ok([1, -1, 0, null, undefined].includes(out.table[k]), `${name}: table ${k} is ${out.table[k]}`);
  for (const r of out.rsi) assert.ok(r === null || (r >= 0 && r <= 100), `${name}: RSI ${r}`);
  return out;
}

test("no candles: nothing is drawn and the table row is empty, on every timeframe", () => {
  for (const tf of Object.keys(TF_MS)) {
    const out = holds(`empty ${tf}`, tf, []);
    assert.strictEqual(out.overlay, null);
    assert.deepStrictEqual(out.fvg, []);
    assert.strictEqual(out.table, null);
  }
});

test("one and two candles: no drawing, no throw, the table needs three", () => {
  for (const tf of ["1m", "1h", "1w"]) for (const n of [1, 2]) {
    const out = holds(`${n} candles ${tf}`, tf, walk(n, tf));
    assert.strictEqual(out.overlay, null);
    assert.strictEqual(out.table, null);
  }
});

test("fewer candles than a pivot length (10): no swing is confirmed, the table says so with null, nothing invented", () => {
  for (const n of [3, 5, 9, 10, 11, 20]) {
    const out = holds(`${n} candles`, "15m", walk(n, "15m"));
    assert.ok(out.overlay, `${n}: an overlay from three candles`);
    if (n < 21) assert.deepStrictEqual(out.overlay.swings.labels, [], `${n}: a pivot of 10 needs 10 candles on each side`);
    if (n < 21) assert.strictEqual(out.table.swingBias == null || out.table.swingBias === 0, true, `${n}: no swing bias without a confirmed swing`);
  }
});

test("exchange holes: missing candles in the middle never bridge with a made up price, nothing after the last candle", () => {
  const holes = (t) => (t >= Date.UTC(2026, 0, 6, 3) && t < Date.UTC(2026, 0, 6, 7)) || (t >= Date.UTC(2026, 0, 7, 12) && t < Date.UTC(2026, 0, 7, 12, 45));
  for (const tf of ["1m", "5m", "15m", "1h"]) {
    const c = walk(tf === "1m" ? 4000 : 1500, tf, { skip: holes });
    holds(`holes ${tf}`, tf, c, { h1: up(c, "1h"), h4: up(c, "4h"), d: up(c, "1d"), w: up(c, "1w") });
  }
});

test("a market listed recently: a long chart timeframe history, almost nothing on the higher timeframes", () => {
  const t0 = Date.UTC(2026, 10, 10, 14); // listed on a Tuesday afternoon
  const c = walk(300, "5m", { t0, p0: 0.42 });
  const out = holds("listed recently 5m", "5m", c, { h1: up(c, "1h"), h4: up(c, "4h"), d: up(c, "1d"), w: up(c, "1w") });
  assert.ok(out.overlay);
  // the 1w and 1d rows of the table, from the one or two candles there are
  holds("listed recently 1w", "1w", up(c, "1w"));
  holds("listed recently 1d", "1d", up(c, "1d"));
});

test("futures with gaps: a market closed every weekend and an hour each day draws on its own candles only", () => {
  // gold on Kraken's futures: closed from Friday 22:00 to Sunday 23:00 UTC, and 22:00 to 23:00 each day
  const closed = (t) => { const d = new Date(t), wd = d.getUTCDay(), h = d.getUTCHours(); return h === 22 || wd === 6 || (wd === 5 && h >= 22) || (wd === 0 && h < 23); };
  for (const tf of ["5m", "15m", "1h", "4h"]) {
    const c = walk(2500, tf, { skip: closed, p0: 4000 });
    holds(`futures ${tf}`, tf, c, { h1: up(c, "1h"), h4: up(c, "4h"), d: up(c, "1d"), w: up(c, "1w") });
  }
});

test("tiny prices (1e-5 and 1e-8): no zero width gap, no NaN from a rounding, every price in the coin's own range", () => {
  for (const p0 of [1e-5, 2.3e-8]) for (const tf of ["1m", "15m", "1h", "1d"]) {
    const c = walk(1200, tf, { p0, seed: 5 });
    const out = holds(`tiny ${p0} ${tf}`, tf, c, { h1: up(c, "1h"), h4: up(c, "4h"), d: up(c, "1d"), w: up(c, "1w") });
    for (const g of out.fvg) assert.ok(g.hi > g.lo, `tiny ${p0} ${tf}: a gap of no height`);
  }
});

test("flat candles: no gap, no swing, the table flat or empty, no NaN", () => {
  for (const tf of ["1m", "15m", "1h", "1w"]) {
    const c = flat(600, tf);
    const out = holds(`flat ${tf}`, tf, c, { h1: up(c, "1h"), h4: up(c, "4h"), d: up(c, "1d"), w: up(c, "1w") });
    assert.deepStrictEqual(out.fvg, []);
    assert.ok(out.table.ema === 0 || out.table.ema == null, `flat ${tf}: EMA state ${out.table.ema}`);
  }
});

test("the clock change days of 2026 (US 8 March and 1 November, Europe 29 March and 25 October): sessions stay one box a day", () => {
  for (const day of [Date.UTC(2026, 2, 8), Date.UTC(2026, 2, 29), Date.UTC(2026, 9, 25), Date.UTC(2026, 10, 1)]) {
    const c = walk(4 * 96, "15m", { t0: day - 2 * DAY });
    const out = holds(`clock change ${new Date(day).toISOString().slice(0, 10)}`, "15m", c, { h1: up(c, "1h"), h4: up(c, "4h"), d: up(c, "1d") });
    const byKind = {};
    for (const b of out.overlay.sessions.boxes) { assert.ok(b.t2 > b.t1, "a box has a length"); const k = b.key + " " + new Date(b.t1 - 5 * HOUR).toISOString().slice(0, 10); byKind[k] = (byKind[k] || 0) + 1; }
    for (const [k, n] of Object.entries(byKind)) assert.ok(n <= 1, `two boxes of one session on one day: ${k}`);
  }
});

test("a replay at the first and at the last candle: drawings and the table from the candles up to the moment only", () => {
  const tf = "15m", all = walk(1500, tf), ms = TF_MS[tf];
  const upTo = (k) => { const c = all.slice(0, k + 1); return { c, ctx: { h1: up(c, "1h"), h4: up(c, "4h"), d: up(c, "1d") } }; };
  for (const k of [0, 1, 2, 3, all.length - 1]) {
    const { c, ctx } = upTo(k);
    holds(`replay at candle ${k}`, tf, c, ctx);
  }
  // the table at a moment never changes when later candles arrive: the row read from the candles up to k equals the row the
  // whole history gives at k's close (map-events knownAt), for moments from the first candles to the last
  const ev = ME.events(all, tf, ["swing", "internal"]), ser = ME.series(all, tf);
  for (const k of [2, 3, 50, 700, all.length - 1]) {
    const t = all[k].time + ms, cut = all.slice(0, k + 1);
    const own = ME.mapAt(ME.events(cut, tf, ["swing", "internal"]), ME.series(cut, tf), Infinity), full = ME.mapAt(ev, ser, t);
    for (const key of ["internal", "swingBias", "ema"]) assert.strictEqual(own[key], full[key], `the table's ${key} at candle ${k}`);
  }
});

test("weekly with few bars: 1 to 12 weekly candles, nothing thrown, nothing after the last week", () => {
  for (const n of [1, 2, 3, 5, 8, 12]) holds(`${n} weeks`, "1w", walk(n, "1w", { t0: Date.UTC(2026, 0, 5) }));
});

test("a timeframe higher than the history: a coin of 3 days on the daily and the weekly chart", () => {
  const minutes = walk(3 * 24 * 60, "1m", { t0: Date.UTC(2026, 10, 2) });
  for (const tf of ["4h", "1d", "1w"]) holds(`3 days on ${tf}`, tf, up(minutes, tf), { d: up(minutes, "1d"), w: up(minutes, "1w") });
});

test("two coins far apart in price: each coin's layers hold only its own prices", () => {
  const a = walk(800, "15m", { p0: 60000, seed: 3 }), b = walk(800, "15m", { p0: 0.00002, seed: 4 });
  const la = holds("coin A", "15m", a, { h1: up(a, "1h"), h4: up(a, "4h"), d: up(a, "1d") });
  const lb = holds("coin B", "15m", b, { h1: up(b, "1h"), h4: up(b, "4h"), d: up(b, "1d") });
  for (const [name, l] of [["coin A", la], ["coin B", lb]]) for (const k of ["internal", "swingBias", "ema"]) assert.ok(l.table && k in l.table, `${name}: the table has ${k}`);
});
