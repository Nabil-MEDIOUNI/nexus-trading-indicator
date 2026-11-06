// The chart reading of the killzone research (09_concepts/02_common/SPEC.md, section 3). For one set and one coin it reads
// the touch events of events.js, the touch table of touches.js, the master table rows (research/edge/v2 through edge-lib's
// read: the 5m, 15m and Daily rows) and the 5m, 15m, 4H, Daily and Weekly candles (tools/find-setups.js load, read only), and
// writes one row per touch, joined by the touch's index (row i is touch event i of events-<coin>.jsonl and row i of
// touches-<coin>.f32), holding the 28 factors of program 5.5 as coded states. Every state is read from what was known at the
// touch minute: the master rows are the last 5m, 15m and Daily rows closed at or before the touch minute (the touch candle
// itself is still forming, so the row before it), the events and the touch rows of earlier touches only from the minute they
// became known. Two kinds of columns are known only later and are named in the summary's `atSignal`: the touch candle's
// own volume (known at its close, the first deciding 5m close) and the S/R channel reached by the signal.
// The factors, their columns and their states are FACTORS below. The RSI divergence comes from engine/rsi-divergence.js on the
// 15m candles (a divergence known in the 3 hours before the touch, the engine's own conditions.js span).
// The definitions made to match the Cockpit chart (rules.md and SPEC.md, 2026-10-27 03:15 Berlin):
//   factor 12  a 1H, 4H or Daily S/R channel reached: the Daily chart's own channels (engine/drawn.js srShown on the Daily
//              candles closed by the touch, as features.js reads the 1H and 4H ones from the last 330), a channel above or below
//              counting while untouched (engine/level-ledger.js channelTouch), the one price is in always (rule 8)
//   factor 13  the Liquidity Swings levels of 15m and 1H only, the zone volume column removed (rule 8)
//   factor 24  the move into the level left a gap the 5m chart draws (rule 2): a 15m, 1H, 4H or Daily gap drawn at the last 5m
//              close before the touch (touches.js drawnFvgIndex), in the move's direction, known in the 30 minutes before it
// Run:
//   node cockpit/research/autopsy/09_concepts/02_common/reading.js <set> <coin>      set: learning, validation or exam
// Writes %LOCALAPPDATA%/nexus-trading-indicator/research/concepts/<set>/reading-<coin>.f32 (Float32, n rows times the columns) and
// reading-<coin>.json (the columns, the factors with their states, the counts of every state, the runtime, the fingerprint).
// The history is opened read only. The test is tests/concepts-reading.test.js.
"use strict";
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const E = require("./events.js");
const X = require("./touches.js");
const M = require("../../../../engine/market.js");
const DV = require("../../../../engine/rsi-divergence.js");
const DR = require("../../../../engine/drawn.js");
const LG = require("../../../../engine/level-ledger.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, H4 = 4 * HOUR, DAY = 24 * HOUR, WEEK = 7 * DAY;
const EPOCH = X.EPOCH;
const NEAR = [0.25, 0.5, 1.0]; // percent of price, rules.md section 7: band 3 within 0.25, 2 within 0.5, 1 within 1.0
const AT_LEVEL = 0.25; // percent: "at the level"
const VOL_HIGH = 1.5; // rules.md section 7
const DIV_SPAN = 3 * HOUR; // a divergence counts for 3 hours after it is known (engine/conditions.js rsiDivergence)
const BOX_CODE = { Asia: 1, London: 3, NYAM: 5, Lunch: 7, NYPM: 9 };
// the sequence: each killzone against the box before it (program 5.6), yesterday's New York PM first
const SEQ = [
  { col: "seq_pNYPM", w: 9, ref: "Lunch", yesterday: true },
  { col: "seq_Asia", w: 1, ref: "NYPM", refYesterday: true },
  { col: "seq_London", w: 3, ref: "Asia" },
  { col: "seq_NYAM", w: 5, ref: "London" },
  { col: "seq_Lunch", w: 7, ref: "NYAM" },
  { col: "seq_NYPM", w: 9, ref: "Lunch" },
];
const TF5 = ["1w", "1d", "4h", "1h", "15m"];
const SIDES = ["cont", "rev"];
const UPDOWN = { 1: "up", "-1": "down", 0: "mixed" };
const ZONE = { 0: "none", 1: "at the level (within 0.25 percent)", 2: "between the level and 1.5R" };
const BAND = { 0: "far or none", 1: "within 1.0 percent", 2: "within 0.5 percent", 3: "within 0.25 percent" };
const SEQ_STATES = { 0: "neither side of its reference taken", 1: "took the high and reversed", 2: "took the high and continued", "-1": "took the low and reversed", "-2": "took the low and continued", 3: "took both" };

// the factors of program 5.5 in its order, with their columns and their coded states
const FACTORS = [
  { n: 1, step: "Bias", factor: "swing structure 1W, 1D, 4H, 1H, 15m", cols: TF5.map((t) => `sw_${t}`), states: UPDOWN },
  { n: 2, step: "Bias", factor: "internal structure on the same", cols: TF5.map((t) => `in_${t}`), states: UPDOWN },
  { n: 3, step: "Bias", factor: "EMA channel on the same", cols: TF5.map((t) => `ema_${t}`), states: UPDOWN },
  { n: 4, step: "Bias", factor: "alignment of the 1D, 4H, 1H and 15m swing", cols: ["align", "alignDir"], states: { align: "0 to 4 agree with the majority sign", alignDir: "1 up, -1 down, 0 tie or all mixed" } },
  { n: 5, step: "Bias", factor: "swing against internal on 4H and 1H", cols: ["agree_4h", "agree_1h"], states: { 1: "agree", 0: "disagree" } },
  { n: 6, step: "Location", factor: "price in yesterday's range", cols: ["dayPos"], states: { 0: "below", 1: "lower half", 2: "upper half", 3: "above" } },
  { n: 7, step: "Location", factor: "price in today's range so far", cols: ["todayPos"], states: { 0: "below", 1: "lower half", 2: "upper half", 3: "above" } },
  { n: 8, step: "Location", factor: "price against the box's middle, with the bias", cols: ["boxPD", "boxPDBias"], states: { boxPD: "1 discount (below the middle), 2 premium", boxPDBias: "1 with the 1H swing (discount and up, premium and down), 0 against, NaN when the 1H swing is mixed" } },
  { n: 9, step: "Location", factor: "previous Daily, 4H, Weekly level near", cols: ["dailyNear"], states: BAND },
  { n: 10, step: "Location", factor: "FVG of 15m, 1H, 4H, Daily", cols: ["15m", "1h", "4h", "1d"].flatMap((t) => SIDES.map((s) => `fvg${t}_${s}`)), states: ZONE },
  { n: 11, step: "Location", factor: "S/R channel of 15m, 1H, 4H", cols: ["15m", "1h", "4h"].flatMap((t) => SIDES.map((s) => `sr${t}_${s}`)), states: ZONE },
  { n: 12, step: "Location", factor: "a 1H, 4H or Daily S/R channel reached", cols: ["srReached", "srReachedSig_cont", "srReachedSig_rev"], states: { 1: "reached", 0: "not reached" } },
  { n: 13, step: "Location", factor: "Liquidity Swings level of 15m, 1H", cols: ["15m", "1h"].flatMap((t) => SIDES.map((s) => `liq${t}_${s}`)), states: ZONE },
  { n: 14, step: "Location", factor: "equal highs or lows", cols: ["eq"], states: { 1: "at the level (within 0.25 percent)", 0: "none" } },
  { n: 15, step: "Location", factor: "the nearest untouched level with the bias and against it", cols: ["levelWith", "levelAgainst"], states: BAND },
  { n: 16, step: "Location", factor: "the level's age", cols: ["age"], states: { 1: "under 15 minutes", 2: "15 to 60 minutes", 3: "over 60 minutes", 4: "born yesterday" } },
  { n: 17, step: "Time", factor: "the window and the minute into it", cols: ["w", "minBand"], states: { w: "the window code of SPEC section 1", minBand: "1 first 30 minutes, 2 middle, 3 last 10 minutes" } },
  { n: 18, step: "Time", factor: "the sequence", cols: SEQ.map((s) => s.col), states: SEQ_STATES },
  { n: 19, step: "Time", factor: "a level taken in the window just before", cols: ["prevWin"], states: { 0: "none", 1: "with the bias", 2: "against the bias" } },
  { n: 20, step: "Time", factor: "whipsaws today so far", cols: ["whipsaws"], states: { 0: "0", 1: "1", 2: "2 or more" } },
  { n: 21, step: "Time", factor: "the day of the week", cols: ["weekday"], states: { 0: "weekday", 1: "Saturday", 2: "Sunday" } },
  { n: 22, step: "Time", factor: "the last take today before this one", cols: ["lastTake"], states: { 0: "none", 1: "continuation", 2: "reversal" } },
  { n: 23, step: "Approach", factor: "levels taken on the way to the touch", cols: ["onTheWay"], states: { 0: "0", 1: "1", 2: "2 or more" } },
  { n: 24, step: "Approach", factor: "the move into the level left an FVG the 5m chart draws", cols: ["moveFvg"], states: { 1: "yes", 0: "no" } },
  { n: 25, step: "Approach", factor: "the box's range against its own last 20", cols: ["boxRange"], states: { 1: "tight", 2: "normal", 3: "wide" } },
  { n: 26, step: "Approach", factor: "the window's opening range so far", cols: ["openRange"], states: { 0: "inside", 1: "broken up", 2: "broken down" } },
  { n: 27, step: "Approach", factor: "the touch candle's volume against its average", cols: ["vol", "volTouch"], states: { 1: "high (over 1.5)", 0: "normal" } },
  { n: 28, step: "Approach", factor: "RSI 15m and its divergence", cols: ["rsi15", "rsiDiv"], states: { rsi15: "1 above 70, -1 below 30, 0 between", rsiDiv: "1 with the move into the level, -1 against it, 0 none" } },
];
const HELPERS = ["tTouch", "row5", "rTyp"];
const COLS = HELPERS.concat(FACTORS.flatMap((f) => f.cols));
const CI = Object.fromEntries(COLS.map((c, i) => [c, i]));
const NC = COLS.length;
const AT_SIGNAL = ["volTouch", "srReachedSig_cont", "srReachedSig_rev"];

// ---- the state coders (pure)
// a distance in percent of price to its band: 3 within 0.25, 2 within 0.5, 1 within 1.0, 0 far or none (NaN)
function band(d) {
  if (Number.isNaN(d)) return 0;
  const a = Math.abs(d);
  return a <= NEAR[0] ? 3 : a <= NEAR[1] ? 2 : a <= NEAR[2] ? 1 : 0;
}
// a position in a range (0 at its low, 1 at its high) to 0 below, 1 lower half, 2 upper half, 3 above
const posState = (p) => (Number.isNaN(p) ? NaN : p < 0 ? 0 : p < 0.5 ? 1 : p <= 1 ? 2 : 3);
// the alignment of four swing states: { count: how many equal the majority sign, dir: that sign, 0 on a tie }
function alignOf(vals) {
  if (vals.some((v) => Number.isNaN(v))) return { count: NaN, dir: NaN };
  const up = vals.filter((v) => v === 1).length, dn = vals.filter((v) => v === -1).length;
  return up > dn ? { count: up, dir: 1 } : dn > up ? { count: dn, dir: -1 } : { count: up, dir: 0 };
}
const agreeOf = (a, b) => (Number.isNaN(a) || Number.isNaN(b) ? NaN : a === b ? 1 : 0);
// the minute into a window of len minutes: 1 first 30, 3 last 10, 2 between (the first 30 come first in a short window)
const minBandOf = (m, len) => (Number.isNaN(m) || Number.isNaN(len) ? NaN : m < 30 ? 1 : m >= len - 10 ? 3 : 2);
const weekdayOf = (wd) => (Number.isNaN(wd) ? NaN : wd === 6 ? 1 : wd === 0 ? 2 : 0);
const rsiState = (v) => (Number.isNaN(v) ? NaN : v > 70 ? 1 : v < 30 ? -1 : 0);
const volState = (v) => (Number.isNaN(v) ? NaN : v > VOL_HIGH ? 1 : 0);
const cap2 = (k) => (k >= 2 ? 2 : k);
// the age of a level at the touch: 4 when born at or before the open of the touch's Nexus day, else by minutes
function ageOf(born, tTouch, dayOpen) {
  if (Number.isNaN(born)) return NaN;
  if (!Number.isNaN(dayOpen) && born <= dayOpen) return 4;
  const a = (tTouch - born) / MIN;
  return a < 15 ? 1 : a <= 60 ? 2 : 3;
}
// a range against the 20 before it: 1 tight under the 33rd percentile, 3 wide over the 67th, 2 between, NaN without 20
function percentile(sorted, q) {
  const h = (sorted.length - 1) * q, lo = Math.floor(h), hi = Math.ceil(h);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (h - lo);
}
function rangeState(x, prev) {
  if (Number.isNaN(x) || prev.length < 20) return NaN;
  const s = prev.slice(-20).sort((a, b) => a - b), p33 = percentile(s, 0.33), p67 = percentile(s, 0.67);
  return x < p33 ? 1 : x > p67 ? 3 : 2;
}
// one zone [lo, hi] against the level L for a trade in the direction dir with the reach (a price distance, 1.5R):
// 1 at the level (within 0.25 percent of L), 2 between the level and L + dir * reach, 0 neither, NaN when the reach is
// unknown and the zone is not at the level
function zoneState(lo, hi, L, dir, reach) {
  if (Number.isNaN(lo) || Number.isNaN(hi)) return 0;
  const dist = L < lo ? lo - L : L > hi ? L - hi : 0;
  if ((dist / L) * 100 <= AT_LEVEL + 1e-9) return 1;
  if (Number.isNaN(reach)) return NaN;
  const a = dir === 1 ? L : L - reach, z = dir === 1 ? L + reach : L;
  return hi > a && lo < z ? 2 : 0;
}
// several zones: 1 when any is at the level, else 2 when any is between, else NaN when any is unknown, else 0
function combine(states) {
  if (states.includes(1)) return 1;
  if (states.includes(2)) return 2;
  return states.some((s) => Number.isNaN(s)) ? NaN : 0;
}
// a killzone against its reference box: took the high, the low, both or neither, and closed beyond the taken side
function seqState(tookHigh, tookLow, close, refHigh, refLow) {
  if (tookHigh && tookLow) return 3;
  if (tookHigh) return Number.isNaN(close) ? NaN : close > refHigh ? 2 : 1;
  if (tookLow) return Number.isNaN(close) ? NaN : close < refLow ? -2 : -1;
  return 0;
}

// ---- helpers
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const bsearch = (arr, x) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return lo; };
const lastRow = X.lastRow; // the last master row closed at or before T
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const prevDay = (day) => isoDay(Date.parse(day + "T00:00:00Z") - DAY);
const median = (a) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };

// ---- the context: everything one coin's reading needs, prepared once
//   tab5, tab15, tab1d   master tables { n, time(r), get(r, name) }
//   tt                   the touch table { n, get(r, name) } (touches.js), row i = touch i
//   touches              the touch events in the events file's order { level, name, levelKind, side, price, w, day, tTouch }
//   levels               the level events { id, price, born, expire, touch } (touch: the minute of its first touch or null)
//   fvg5                 the 5m FVGs born { dir, knownAt } (read by no factor since rule 2, the 5m chart draws no 5m gap)
//   b5, b15, b1h, b4h, b1d, b1w  candles { time, open, high, low, close, volume }
//   windows              Map `${w}|${day}` -> { w, day, open, close } (events.js windowsBetween)
function prepare(ctx) {
  // the windows' ranges and closes from the 5m candles (every window opens and closes on a 5m boundary)
  ctx.winRange = new Map();
  ctx.boxByClose = new Map();
  const perCode = {};
  for (const w of ctx.windows.values()) {
    const i0 = at(ctx.b5, w.open), i1 = at(ctx.b5, w.close);
    if (i1 <= i0) continue;
    let hi = -Infinity, lo = Infinity;
    for (let i = i0; i < i1; i++) { if (ctx.b5[i].high > hi) hi = ctx.b5[i].high; if (ctx.b5[i].low < lo) lo = ctx.b5[i].low; }
    const r = { hi, lo, close: ctx.b5[i1 - 1].close, open: w.open, pct: ((hi - lo) / lo) * 100 };
    ctx.winRange.set(`${w.w}|${w.day}`, r);
    ctx.boxByClose.set(`${w.w}|${w.close}`, r);
    (perCode[w.w] ||= []).push(r);
  }
  ctx.boxList = {};
  for (const [code, list] of Object.entries(perCode)) { list.sort((a, b) => a.open - b.open); ctx.boxList[code] = { open: list.map((r) => r.open), pct: list.map((r) => r.pct) }; }
  // the candles behind the daily levels, by their open
  ctx.cand = { "1d": ctx.b1d || [], "4h": ctx.b4h || [], "1w": ctx.b1w || [] };
  // the levels by birth, the gaps the 5m chart draws (rule 2), the Daily chart's S/R channels (rule 8)
  ctx.levels.sort((a, b) => a.born - b.born);
  ctx.levelBorn = ctx.levels.map((l) => l.born);
  ctx.fvgDrawn = X.drawnFvgIndex({ "15m": ctx.b15, "1h": ctx.b1h, "4h": ctx.b4h, "1d": ctx.b1d }, ctx.b5 || []);
  ctx.srDaily = dailyChannels(ctx.b1d || [], ctx.b5 || []);
  // the RSI divergences of the 15m candles, by the minute they became known
  const b15 = ctx.b15 || [];
  ctx.div15 = b15.length > 20 ? DV.divergences(b15, M.rsiSeries(b15, 14), M15) : [];
  ctx.divKnown = ctx.div15.map((d) => d.knownAt);
  // the touches by window and by Nexus day, each list in the order of the touch minute
  ctx.byWin = new Map(); ctx.byDay = new Map(); ctx.seqTouch = new Map();
  ctx.touches.forEach((e, i) => {
    const kw = `${e.w}|${e.day}`;
    if (!ctx.byWin.has(kw)) ctx.byWin.set(kw, []);
    ctx.byWin.get(kw).push(i);
    if (!ctx.byDay.has(e.day)) ctx.byDay.set(e.day, []);
    ctx.byDay.get(e.day).push(i);
    if (e.levelKind === "kz") { const k = `${e.w}|${e.day}|${e.name}`; if (!ctx.seqTouch.has(k)) ctx.seqTouch.set(k, e); }
  });
  for (const m of [ctx.byWin, ctx.byDay]) for (const list of m.values()) list.sort((a, b) => ctx.touches[a].tTouch - ctx.touches[b].tTouch);
  // the typical stop: the median reversal P1 stop (the sweep stop, N1 at the next 1m open) of the same window over the 20 days
  // before, in percent of the level, read only from the plays filled before the touch minute (item s2.5: a play of the day
  // before can fill after the touch, and the row claims every column known at the touch minute)
  const tt = ctx.tt, groups = {};
  for (let i = 0; i < tt.n; i++) {
    if (tt.get(i, "rev_N1_P1_f0_why") !== 0) continue;
    const r = (Math.abs(tt.get(i, "rev_N1_P1_f0_fillT") - tt.get(i, "rev_N1_P1_f0_stopT")) * tt.get(i, "tick")) / tt.get(i, "levelPrice") * 100;
    if (!Number.isFinite(r)) continue;
    (groups[tt.get(i, "wPlay")] ||= []).push({ day: tt.get(i, "day"), fill: tt.get(i, "rev_N1_P1_f0_fill"), r });
  }
  for (const g of Object.values(groups)) { g.sort((a, b) => a.day - b.day); g.days = g.map((x) => x.day); }
  ctx.rTypGroups = groups;
  ctx.rTyp = new Float64Array(tt.n).fill(NaN);
  for (let i = 0; i < tt.n; i++) ctx.rTyp[i] = rTypOf(ctx, tt.get(i, "wPlay"), tt.get(i, "day"), (ctx.touches[i].tTouch - EPOCH) / MIN);
  return ctx;
}
// the typical stop of the play window wPlay on the day d (days since the epoch) read at the minute touchMin: the median of
// that window's reversal P1 stops over the 20 days before, of the plays filled before touchMin. NaN when there is none
function rTypOf(ctx, wPlay, d, touchMin) {
  const g = ctx.rTypGroups[wPlay];
  if (!g || Number.isNaN(d)) return NaN;
  const vals = [];
  for (let k = bsearch(g.days, d - 20); k < g.length && g[k].day <= d - 1; k++) if (g[k].fill < touchMin) vals.push(g[k].r);
  return median(vals);
}

// the Daily chart's own S/R channels (rule 8): engine/drawn.js srShown on the Daily candles closed by a moment, the last 330 of
// them as features.js reads the 1H and 4H ones, and each channel's first touch through engine/level-ledger.js channelTouch.
//   at(T)            -> { k, chans [{ lo, hi }] } the channels of the last Daily candle closed at or before T
//   alive(c, k, T)   -> the channel untouched before T
//   reached(T, close, L, s) -> 1 when the close is inside a channel, or the move from the close to the level L on the side s
//                      reaches the near edge of an untouched one
const SR_LOOK = 330, SR_MIN = 40;
function dailyChannels(b1d, b5) {
  const memo = new Map(), touches = new Map();
  const chansAt = (k) => { if (!memo.has(k)) memo.set(k, k < SR_MIN ? [] : DR.srShown(b1d.slice(Math.max(0, k - SR_LOOK), k + 1)).map((c) => ({ lo: c.bottom, hi: c.top }))); return memo.get(k); };
  const touch = b1d.length ? LG.multi({ "1d": b1d }, b5) : null;
  const alive = (c, k, T) => { const key = `${k}|${c.lo}|${c.hi}`; if (!touches.has(key)) touches.set(key, LG.channelTouch(c, k, b1d, DAY, chansAt, touch, "1d", b5)); const x = touches.get(key); return x == null || x >= T; };
  const atT = (T) => { const k = at(b1d, T - DAY + 1) - 1; return { k, chans: k >= 0 ? chansAt(k) : [] }; };
  const inside = (T, close) => { if (Number.isNaN(close)) return 0; const { chans } = atT(T); return chans.some((c) => c.lo <= close && close <= c.hi) ? 1 : 0; };
  const reached = (T, close, L, s) => {
    if (Number.isNaN(close)) return 0;
    const { k, chans } = atT(T);
    for (const c of chans) {
      if (c.lo <= close && close <= c.hi) return 1;
      if (!alive(c, k, T)) continue;
      if (s === 1 ? c.lo > close && c.lo <= L : c.hi < close && c.hi >= L) return 1;
    }
    return 0;
  };
  return { at: atT, alive, inside, reached };
}

// the master row's zone as a price interval: an FVG above or below the row's close (distance and height in percent)
function fvgZones(tab, r, tag) {
  if (r < 0) return [];
  const close = tab.get(r, "close"), out = [];
  const dA = tab.get(r, `fvgAbove_${tag}`), sA = tab.get(r, `fvgAboveSize_${tag}`), dB = tab.get(r, `fvgBelow_${tag}`), sB = tab.get(r, `fvgBelowSize_${tag}`);
  if (!Number.isNaN(dA)) { const lo = close * (1 + dA / 100); out.push([lo, Number.isNaN(sA) ? lo : lo * (1 + sA / 100)]); }
  if (!Number.isNaN(dB)) { const hi = close * (1 + dB / 100); out.push([Number.isNaN(sB) ? hi : hi / (1 + sB / 100), hi]); }
  return out;
}
// points (a level or a channel's near edge) above and below the row's close as zero height zones
function pointZones(tab, r, names) {
  if (r < 0) return [];
  const close = tab.get(r, "close"), out = [];
  for (const n of names) { const d = tab.get(r, n); if (!Number.isNaN(d)) { const p = close * (1 + d / 100); out.push([p, p]); } }
  return out;
}
const zonesState = (zones, L, dir, reach) => combine(zones.map(([lo, hi]) => zoneState(lo, hi, L, dir, reach)));

// the nearest level alive at T (born by T, not expired, not touched before T, not the touched level itself) beyond L in the
// direction dir, as a distance in percent of L, NaN when none
function nearestAlive(ctx, T, dir, L, selfId) {
  let best = Infinity;
  for (let i = bsearch(ctx.levelBorn, T - 8 * DAY); i < ctx.levels.length && ctx.levels[i].born <= T; i++) {
    const lv = ctx.levels[i];
    if (lv.id === selfId || lv.expire <= T || (lv.touch != null && lv.touch < T)) continue;
    const d = dir * (lv.price - L);
    if (d > 0 && d < best) best = d;
  }
  return best === Infinity ? NaN : (best / L) * 100;
}
// the range of the box a level belongs to (a killzone's window, or the Daily, 4H or Weekly candle before its birth) with the
// 20 boxes of the same kind before it, from the candles
function boxOf(ctx, e) {
  const born = Number(e.level.split("|")[1]);
  if (e.levelKind === "kz") {
    const code = BOX_CODE[e.name.split(" ")[0]], r = ctx.boxByClose.get(`${code}|${born}`);
    if (!r) return null;
    const list = ctx.boxList[code], j = bsearch(list.open, r.open);
    return { hi: r.hi, lo: r.lo, pct: r.pct, prev: list.pct.slice(Math.max(0, j - 20), j) };
  }
  const tf = /^PD/.test(e.name) ? "1d" : /^P4H/.test(e.name) ? "4h" : "1w", ms = tf === "1d" ? DAY : tf === "4h" ? H4 : WEEK;
  const bars = ctx.cand[tf], j = at(bars, born - ms);
  if (!bars[j] || bars[j].time !== born - ms) return null;
  const pctOf = (b) => ((b.high - b.low) / b.low) * 100;
  return { hi: bars[j].high, lo: bars[j].low, pct: pctOf(bars[j]), prev: bars.slice(Math.max(0, j - 20), j).map(pctOf) };
}
const DAILY_COL = { PDH: "pdh", PDL: "pdl", P4HH: "p4h", P4HL: "p4l", PWH: "pwh", PWL: "pwl" };

// ---- one touch to one row
function readOne(ctx, i, out, off, extra) {
  const tt = ctx.tt;
  readAt(ctx, ctx.touches[i], { self: i, rTyp: ctx.rTyp[i], sig: (side) => tt.get(i, `sig_${side}_N1`), extra }, out, off);
}
// one moment to one row. e: a touch event { level, name, levelKind, side, price, w, day, tTouch } read at e.tTouch (level null
// for a level the events do not hold: no box, no age). o: { self (e's index among ctx.touches, left out of the day's and the
// window's earlier touches, -1 none), rTyp (the typical stop in percent), sig(side) (that side's signal minute, NaN none),
// touchCandle (ms, the moment whose 5m candle volTouch reads: e.tTouch's when left out), knownBy (ms, volTouch only from a
// candle closed by then: any when left out), extra (an object, filled with EXTRA_COLS when given) }
// EXTRA_COLS: the previous Daily, 4H and Weekly level's band each on its own (dailyNear holds the nearest of the three), and the
// 1H, 4H and Daily S/R channel reached each on its own (srReached holds any of the three)
const EXTRA_COLS = ["near_PD", "near_P4H", "near_PW", "srReached_1h", "srReached_4h", "srReached_1d"];
const EXTRA_OF = { PDH: "near_PD", PDL: "near_PD", P4HH: "near_P4H", P4HL: "near_P4H", PWH: "near_PW", PWL: "near_PW" };
function readAt(ctx, e, o, out, off) {
  const tt = ctx.tt, L = e.price, s = e.side, T = e.tTouch, i = o.self, ex = o.extra || null;
  const set = (name, v) => { out[off + CI[name]] = v; };
  for (let k = 0; k < NC; k++) out[off + k] = NaN;
  if (ex) for (const c of EXTRA_COLS) ex[c] = NaN;
  const r5 = lastRow(ctx.tab5, M5, T), r15 = lastRow(ctx.tab15, M15, T), r1d = ctx.tab1d ? lastRow(ctx.tab1d, DAY, T) : -1;
  const g5 = (name) => (r5 >= 0 ? ctx.tab5.get(r5, name) : NaN);
  set("tTouch", (T - EPOCH) / MIN); set("row5", r5); set("rTyp", o.rTyp); set("w", e.w);
  // Bias
  for (const t of TF5) { set(`sw_${t}`, g5(`sw_${t}`)); set(`in_${t}`, g5(`in_${t}`)); set(`ema_${t}`, g5(`ema_${t}`)); }
  const al = alignOf(["1d", "4h", "1h", "15m"].map((t) => g5(`sw_${t}`)));
  set("align", al.count); set("alignDir", al.dir);
  set("agree_4h", agreeOf(g5("sw_4h"), g5("in_4h"))); set("agree_1h", agreeOf(g5("sw_1h"), g5("in_1h")));
  const bias = g5("sw_1h"), biasDir = bias === 1 || bias === -1 ? bias : NaN;
  // Location
  set("dayPos", posState(g5("dayPos"))); set("todayPos", posState(g5("todayPos")));
  const close5 = g5("close"), box = e.level ? boxOf(ctx, e) : null;
  if (box && !Number.isNaN(close5)) {
    const pd = close5 < (box.hi + box.lo) / 2 ? 1 : 2;
    set("boxPD", pd);
    set("boxPDBias", Number.isNaN(biasDir) ? NaN : (pd === 1 && biasDir === 1) || (pd === 2 && biasDir === -1) ? 1 : 0);
  }
  if (r5 >= 0) {
    let best = NaN;
    const each = {};
    for (const [name, col] of Object.entries(DAILY_COL)) {
      if (name === e.name) continue;
      const d = g5(`${col}Dist`), taken = g5(`${col}Taken`);
      if (Number.isNaN(d) || taken !== 0) continue;
      const dist = (Math.abs(close5 * (1 + d / 100) - L) / L) * 100;
      if (Number.isNaN(best) || dist < best) best = dist;
      if (each[EXTRA_OF[name]] == null || dist < each[EXTRA_OF[name]]) each[EXTRA_OF[name]] = dist;
    }
    set("dailyNear", band(best));
    if (ex) for (const k of ["near_PD", "near_P4H", "near_PW"]) ex[k] = band(each[k] == null ? NaN : each[k]);
  }
  const reach = (L * 1.5 * o.rTyp) / 100;
  const zonesOf = {
    "15m": fvgZones(ctx.tab15, r15, "own"), "1h": fvgZones(ctx.tab5, r5, "1h"), "4h": fvgZones(ctx.tab5, r5, "4h"), "1d": r1d >= 0 ? fvgZones(ctx.tab1d, r1d, "own") : [],
  };
  for (const [si, side] of SIDES.entries()) {
    const dir = si === 0 ? s : -s;
    for (const t of ["15m", "1h", "4h"]) if (t === "15m" ? r15 >= 0 : r5 >= 0) set(`fvg${t}_${side}`, zonesState(zonesOf[t], L, dir, reach));
    if (r1d >= 0) set(`fvg1d_${side}`, zonesState(zonesOf["1d"], L, dir, reach));
    if (r5 >= 0) {
      for (const t of ["15m", "1h", "4h"]) {
        const z = pointZones(ctx.tab5, r5, [`srAbove_${t}`, `srBelow_${t}`]);
        if (g5(`srInside_${t}`) === 1) z.push([close5, close5]);
        set(`sr${t}_${side}`, zonesState(z, L, dir, reach));
      }
      for (const t of ["15m", "1h"]) set(`liq${t}_${side}`, zonesState(pointZones(ctx.tab5, r5, [`liqAbove_${t}`, `liqBelow_${t}`]), L, dir, reach));
    }
  }
  if (r5 >= 0) {
    // a 1H, 4H or Daily channel the touch reached: the close inside one, or the near edge on the touch's side at or before the
    // level (the Daily from the Daily chart's own channels, rule 8)
    let reached = 0;
    for (const t of ["1h", "4h"]) {
      let one = 0;
      if (g5(`srInside_${t}`) === 1) one = 1;
      const d = g5(s === 1 ? `srAbove_${t}` : `srBelow_${t}`);
      if (!Number.isNaN(d) && s * (close5 * (1 + d / 100) - L) <= 0) one = 1;
      if (one) reached = 1;
      if (ex) ex[`srReached_${t}`] = one;
    }
    if (ex) ex.srReached_1d = ctx.srDaily ? ctx.srDaily.reached(T, close5, L, s) : 0;
    if (!reached && ctx.srDaily) reached = ctx.srDaily.reached(T, close5, L, s);
    set("srReached", reached);
    for (const side of SIDES) {
      const sig = o.sig(side);
      if (Number.isNaN(sig)) continue;
      const tSig = EPOCH + sig * MIN, rs = lastRow(ctx.tab5, M5, tSig);
      const insideSig = rs >= 0 && (ctx.tab5.get(rs, "srInside_1h") === 1 || ctx.tab5.get(rs, "srInside_4h") === 1 || (ctx.srDaily && ctx.srDaily.inside(tSig, ctx.tab5.get(rs, "close")) === 1));
      set(`srReachedSig_${side}`, reached || insideSig ? 1 : 0);
    }
    let eq = 0;
    for (const n of ["eqhDist_own", "eqlDist_own", "eqhDist_15m", "eqlDist_15m", "eqhDist_1h", "eqlDist_1h"]) {
      const d = g5(n);
      if (!Number.isNaN(d) && (Math.abs(close5 * (1 + d / 100) - L) / L) * 100 <= AT_LEVEL + 1e-9) eq = 1;
    }
    set("eq", eq);
  }
  if (!Number.isNaN(biasDir)) {
    set("levelWith", band(nearestAlive(ctx, T, biasDir, L, e.level)));
    set("levelAgainst", band(nearestAlive(ctx, T, -biasDir, L, e.level)));
  }
  const dayWin = ctx.windows.get(`1|${e.day}`);
  set("age", ageOf(e.level ? Number(e.level.split("|")[1]) : NaN, T, dayWin ? dayWin.open : NaN));
  // Time
  const win = ctx.windows.get(`${e.w}|${e.day}`);
  if (win) set("minBand", minBandOf((T - win.open) / MIN, (win.close - win.open) / MIN));
  const yday = prevDay(e.day);
  for (const q of SEQ) {
    const day = q.yesterday ? yday : e.day, kw = ctx.windows.get(`${q.w}|${day}`);
    if (!kw || kw.close > T || kw.open < ctx.from) continue;
    const refDay = q.yesterday || q.refYesterday ? yday : e.day, refW = ctx.winRange.get(`${BOX_CODE[q.ref]}|${refDay}`), kr = ctx.winRange.get(`${q.w}|${day}`);
    const hiT = ctx.seqTouch.get(`${q.w}|${day}|${q.ref} high`), loT = ctx.seqTouch.get(`${q.w}|${day}|${q.ref} low`);
    if (!kr || (!refW && !hiT && !loT)) continue; // a window without candles: no box, nothing to read
    set(q.col, seqState(!!hiT, !!loT, kr ? kr.close : NaN, hiT ? hiT.price : refW ? refW.hi : NaN, loT ? loT.price : refW ? refW.lo : NaN));
  }
  const pw = e.w > 1 ? `${e.w - 1}|${e.day}` : `10|${yday}`, pwList = ctx.byWin.get(pw), pwOpen = ctx.windows.get(pw);
  if (pwOpen && pwOpen.open >= ctx.from) {
    const before = (pwList || []).filter((k) => k !== i && ctx.touches[k].tTouch < T);
    if (!before.length) set("prevWin", 0);
    else if (!Number.isNaN(biasDir)) set("prevWin", ctx.touches[before[before.length - 1]].side === biasDir ? 1 : 2);
  }
  const dayList = ctx.byDay.get(e.day) || [];
  let whips = 0, last = null;
  for (const k of dayList) {
    const p = ctx.touches[k];
    if (k === i || p.tTouch >= T) continue;
    if (tt.get(k, "whipsaw") === 1) {
      const other = tt.get(k, "firstSide") === 1 ? "rev" : "cont", known = EPOCH + tt.get(k, `sig_${other}_N1`) * MIN;
      if (known <= T) whips++;
    }
    const sig = tt.get(k, "tSignal5"), fs = tt.get(k, "firstSide");
    if (!Number.isNaN(sig) && EPOCH + sig * MIN <= T && (fs === 1 || fs === 2)) last = fs;
  }
  set("whipsaws", cap2(whips)); set("lastTake", last == null ? 0 : last);
  set("weekday", weekdayOf(g5("weekday")));
  // Approach
  set("onTheWay", cap2((ctx.byWin.get(`${e.w}|${e.day}`) || []).filter((k) => k !== i && ctx.touches[k].tTouch < T).length));
  // the move into the level left a gap the 5m chart draws at the last 5m close before the touch, in the move's direction,
  // known in the 30 minutes before the touch (rule 2)
  const S5 = T - (T % M5), drawn = ctx.fvgDrawn ? ctx.fvgDrawn.query(S5, Number.isNaN(close5) ? L : close5) : [];
  set("moveFvg", drawn.some((g) => g.dir === s && g.knownAt > T - 30 * MIN) ? 1 : 0);
  if (box) set("boxRange", rangeState(box.pct, box.prev));
  if (win) {
    const i0 = at(ctx.b5, win.open), i1 = at(ctx.b5, win.open + 30 * MIN);
    if (i1 > i0) {
      if (T < win.open + 30 * MIN) set("openRange", 0);
      else {
        let hi = -Infinity, lo = Infinity, st = 0;
        for (let k = i0; k < i1; k++) { hi = Math.max(hi, ctx.b5[k].high); lo = Math.min(lo, ctx.b5[k].low); }
        for (let k = i1; k < ctx.b5.length && ctx.b5[k].time + M5 <= T; k++) { const c = ctx.b5[k].close; if (c > hi) { st = 1; break; } if (c < lo) { st = 2; break; } }
        set("openRange", st);
      }
    }
  }
  set("vol", volState(g5("relVol")));
  if (o.touchCandle == null) {
    const tc = T - (T % M5);
    if (r5 + 1 < ctx.tab5.n && ctx.tab5.time(r5 + 1) === tc) set("volTouch", volState(ctx.tab5.get(r5 + 1, "relVol")));
  } else {
    const tc = o.touchCandle - (o.touchCandle % M5), rc = lastRow(ctx.tab5, M5, tc + M5);
    if (rc >= 0 && ctx.tab5.time(rc) === tc && (o.knownBy == null || tc + M5 <= o.knownBy)) set("volTouch", volState(ctx.tab5.get(rc, "relVol")));
  }
  if (r15 >= 0) set("rsi15", rsiState(ctx.tab15.get(r15, "rsi")));
  if (ctx.div15) {
    const k = bsearch(ctx.divKnown, T + 1) - 1;
    const d = k >= 0 && ctx.divKnown[k] > T - DIV_SPAN ? ctx.div15[k] : null;
    set("rsiDiv", d ? ((d.kind === "bull" ? 1 : -1) === s ? 1 : -1) : 0);
  }
}

// opts.extra: also the EXTRA_COLS of every row (rules.md 2026-11-04 01:01 point 1), as their own rows (n times 6). opts.chart:
// { touches, tt } the rows of the 26 other chart levels (chart_touches.js events, the touchesc table) read in this context,
// which stays the events' (their touches and levels are what the counts of a day read), each row no touch of it (self -1,
// no box, no age), its signal minutes and typical stop from its own touchesc row (rules.md 01:01 point 4)
function build(ctx, opts = {}) {
  prepare(ctx);
  const list = opts.chart ? opts.chart.touches : ctx.touches, n = list.length, rows = new Float32Array(n * NC);
  const NE = EXTRA_COLS.length, extra = opts.extra ? new Float32Array(n * NE) : null;
  for (let i = 0; i < n; i++) {
    const ex = extra ? {} : undefined;
    if (opts.chart) {
      const tc = opts.chart.tt, e = list[i];
      const rTyp = rTypOf(ctx, tc.get(i, "wPlay"), tc.get(i, "day"), (e.tTouch - EPOCH) / MIN);
      readAt(ctx, e, { self: -1, rTyp, sig: (side) => tc.get(i, `sig_${side}_N1`), extra: ex }, rows, i * NC);
    } else readOne(ctx, i, rows, i * NC, ex);
    if (ex) for (let k = 0; k < NE; k++) extra[i * NE + k] = ex[EXTRA_COLS[k]];
  }
  return { rows, n, cols: COLS, extra };
}
// the counts of every state of every factor column
function countStates(rows, n) {
  const counts = {};
  for (const f of FACTORS) for (const c of f.cols) {
    const o = {}, k = CI[c];
    for (let r = 0; r < n; r++) { const v = rows[r * NC + k], key = Number.isNaN(v) ? "NaN" : String(v); o[key] = (o[key] || 0) + 1; }
    counts[c] = o;
  }
  return counts;
}

// ---- loading a coin
// the columns of a table copied out, so the big buffer is freed
function slim(tab, names) {
  const n = tab.n, cols = {};
  for (const name of names) { const a = new Float64Array(n); for (let r = 0; r < n; r++) a[r] = tab.get(r, name); cols[name] = a; }
  const time = new Float64Array(n);
  if (tab.time) for (let r = 0; r < n; r++) time[r] = tab.time(r);
  return { n, time: (r) => time[r], get: (r, name) => (cols[name] ? cols[name][r] : NaN) };
}
const M5_COLS = ["close", "relVol", "dayPos", "todayPos", "weekday", ...TF5.flatMap((t) => [`sw_${t}`, `in_${t}`, `ema_${t}`]),
  ...Object.values(DAILY_COL).flatMap((c) => [`${c}Dist`, `${c}Taken`]), "fvgAbove_1h", "fvgAboveSize_1h", "fvgBelow_1h", "fvgBelowSize_1h", "fvgAbove_4h", "fvgAboveSize_4h", "fvgBelow_4h", "fvgBelowSize_4h",
  ...["15m", "1h", "4h"].flatMap((t) => [`srAbove_${t}`, `srBelow_${t}`, `srInside_${t}`]), "liqAbove_15m", "liqBelow_15m", "liqAbove_1h", "liqBelow_1h",
  "eqhDist_own", "eqlDist_own", "eqhDist_15m", "eqlDist_15m", "eqhDist_1h", "eqlDist_1h"];
const OWN_FVG = ["close", "rsi", "fvgAbove_own", "fvgAboveSize_own", "fvgBelow_own", "fvgBelowSize_own"];
const TT_COLS = ["day", "wPlay", "tick", "levelPrice", "whipsaw", "firstSide", "tSignal5", "sig_cont_N1", "sig_rev_N1", "rev_N1_P1_f0_why", "rev_N1_P1_f0_fill", "rev_N1_P1_f0_fillT", "rev_N1_P1_f0_stopT", "row5"];

function loadContext(set, coin) {
  const T = require("../../../../tools/find-setups.js");
  const L = require("../../../edge/lib/edge-lib.js");
  const { DatabaseSync } = require("node:sqlite");
  const from = Date.parse(E.SETS[set][0] + "T00:00:00Z"), to = Date.parse(E.SETS[set][1] + "T00:00:00Z");
  const dir = path.join(E.OUT_ROOT, set);
  const touches = [], levels = [], fvg5 = [], touchOf = new Map();
  const text = fs.readFileSync(path.join(dir, `events-${coin}.jsonl`), "utf8");
  for (let a = 0; a < text.length;) {
    let z = text.indexOf("\n", a);
    if (z < 0) z = text.length;
    if (text.startsWith('{"kind":"touch"', a)) { const e = JSON.parse(text.slice(a, z)); touches.push({ level: e.level, name: e.name, levelKind: e.levelKind, side: e.side, price: e.price, w: e.w, day: e.day, tTouch: e.tTouch }); touchOf.set(e.level, e.tTouch); }
    else if (text.startsWith('{"kind":"level"', a)) { const e = JSON.parse(text.slice(a, z)); levels.push({ id: e.id, price: e.price, born: e.born, expire: e.expire, touch: null }); }
    else if (text.startsWith('{"kind":"fvg","event":"born","tf":"5m"', a)) { const e = JSON.parse(text.slice(a, z)); fvg5.push({ dir: e.dir, knownAt: e.knownAt }); }
    a = z + 1;
  }
  for (const lv of levels) if (touchOf.has(lv.id)) lv.touch = touchOf.get(lv.id);
  const ctx = { coin, set, from, to, touches, levels, fvg5 };
  if (!touches.length) return ctx;
  const ttFull = X.readTable(set, coin);
  ctx.tt = slim(ttFull, TT_COLS);
  const db = new DatabaseSync(T.HISTORY, { readOnly: true });
  try {
    ctx.b5 = T.load(db, coin, "5m", from - 40 * DAY, to + 2 * DAY);
    ctx.b15 = T.load(db, coin, "15m", from - 40 * DAY, to + 2 * DAY);
    // the 1H, 4H and Daily candles as far back as touches.js reads them for the drawn gaps (the Daily S/R reads 370 days)
    ctx.b1h = T.load(db, coin, "1h", from - X.FVG_BACK["1h"] * DAY, to + 2 * DAY);
    ctx.b4h = T.load(db, coin, "4h", from - X.FVG_BACK["4h"] * DAY, to + 2 * DAY);
    ctx.b1d = T.load(db, coin, "1d", from - X.FVG_BACK["1d"] * DAY, to + 2 * DAY);
    ctx.b1w = T.load(db, coin, "1w", from - 200 * DAY, to + 14 * DAY);
  } finally { db.close(); }
  ctx.windows = new Map();
  for (const w of E.windowsBetween(from - 40 * DAY, to + 3 * DAY)) ctx.windows.set(`${w.w}|${w.day}`, w);
  ctx.tab5 = slim(L.read(coin, "5m", X.V2), M5_COLS);
  ctx.tab15 = slim(L.read(coin, "15m", X.V2), OWN_FVG);
  ctx.tab1d = slim(L.read(coin, "1d", X.V2), OWN_FVG);
  return ctx;
}

// the touches of the 26 other chart levels (chart_touches.js eventsc-<coin>.jsonl) as reading touches, and their touchesc table
function chartOf(set, coin) {
  const CT = require("./chart_touches.js"), dir = path.join(E.OUT_ROOT, set);
  const touches = CT.readEvents(path.join(dir, `eventsc-${coin}.jsonl`)).map((e) => ({ level: null, name: e.name, levelKind: "chart", side: e.side, price: e.price, w: e.w, day: e.day, tTouch: e.tTouch }));
  return { touches, tt: slim(X.readTable(set, coin, dir, "touchesc"), TT_COLS) };
}

function main() {
  const chart = process.argv.includes("--chart"), [set, coin] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!E.SETS[set] || !E.COINS.includes(coin)) { console.error("usage: node reading.js <learning|validation|exam> <coin> [--chart]"); process.exit(2); }
  const t0 = Date.now();
  const ctx = loadContext(set, coin);
  const ch = chart ? chartOf(set, coin) : null;
  const loaded = Date.now();
  let rows = new Float32Array(0), n = 0, extra = new Float32Array(0);
  if (ctx.touches.length && (!ch || ch.touches.length)) ({ rows, n, extra } = build(ctx, { extra: true, chart: ch }));
  const built = Date.now();
  const dir = path.join(E.OUT_ROOT, set), name = chart ? `reading-touchesc-${coin}` : `reading-${coin}`;
  fs.writeFileSync(path.join(dir, `${name}.f32`), Buffer.from(rows.buffer, rows.byteOffset, rows.byteLength));
  // the six columns of each level and timeframe on their own (rules.md 2026-11-04 01:01 point 1), a table beside it so the
  // reading table keeps its width (cut.js reads it at NC)
  const xname = chart ? `reading-extra-touchesc-${coin}` : `reading-extra-${coin}`;
  fs.writeFileSync(path.join(dir, `${xname}.f32`), Buffer.from(extra.buffer, extra.byteOffset, extra.byteLength));
  fs.writeFileSync(path.join(dir, `${xname}.json`), JSON.stringify({ coin, set, table: name, n, cols: EXTRA_COLS, rule: "rules.md 2026-11-04 01:01 point 1" }));
  let row5Differ = 0, ttN = 0;
  if (ctx.tt && !ch) { ttN = ctx.tt.n; for (let i = 0; i < n; i++) if (rows[i * NC + CI.row5] !== ctx.tt.get(i, "row5")) row5Differ++; }
  if (ch) ttN = ch.tt.n;
  const T = require("../../../../tools/find-setups.js");
  let commit = null, st = null;
  try { commit = execSync("git rev-parse --short HEAD", { cwd: path.join(__dirname, "..", "..", "..", ".."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { commit = null; }
  try { st = fs.statSync(T.HISTORY); } catch (e) { st = null; }
  const summary = { coin, set, from: E.SETS[set][0], to: E.SETS[set][1], built: new Date().toISOString(), commit, seed: "none, deterministic",
    fingerprint: st ? { history: T.HISTORY, size: st.size, mtime: new Date(st.mtimeMs).toISOString(), master: X.V2 } : null,
    n, touchRows: ttN, row5Differ, loadSec: +((loaded - t0) / 1000).toFixed(1), buildSec: +((built - loaded) / 1000).toFixed(1),
    cols: COLS, atSignal: AT_SIGNAL, factors: FACTORS, counts: countStates(rows, n) };
  summary.runtimeSec = +((Date.now() - t0) / 1000).toFixed(1);
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(summary));
  console.log(`${set} ${coin}: ${n} rows (touch table ${ttN}, row5 differing ${row5Differ}), ${summary.runtimeSec}s (load ${summary.loadSec}, build ${summary.buildSec})`);
}

if (require.main === module) main();
module.exports = { chartOf, dailyChannels, build, prepare, loadContext, readOne, readAt, rTypOf, EXTRA_COLS, M5_COLS, OWN_FVG, DAILY_COL, countStates, band, posState, alignOf, agreeOf, minBandOf, weekdayOf, rsiState, volState, ageOf, rangeState, percentile, zoneState, combine, seqState, nearestAlive, boxOf, fvgZones, pointZones, slim, COLS, CI, NC, FACTORS, AT_SIGNAL, SEQ, EPOCH, TT_COLS };
