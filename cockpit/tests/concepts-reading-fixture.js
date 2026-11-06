// The hand made touch of tests/concepts-reading.test.js, shared with tests/concepts-lturn-reading.test.js: London on
// 2024-01-10 (07:00 to 10:00 UTC), the Asia high at 1010 taken at 08:07 UTC, hand made master rows, candles, earlier touches
// and levels. Not a test file itself.
"use strict";
const R = require("../research/autopsy/09_concepts/02_common/reading.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");

const MIN = 60000, M5 = 5 * MIN, M15 = 15 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
const T = (s) => Date.parse(s + ":00Z");
const tmin = (t) => (t - R.EPOCH) / MIN;
const dnum = (day) => (Date.parse(day + "T00:00:00Z") - R.EPOCH) / DAY;
const pct = (p, close) => ((p - close) / close) * 100;

const DAY0 = "2024-01-10", TT = T("2024-01-10T08:07"), L = 1010;
const ASIA_CLOSE = T("2024-01-10T05:00"), NYPM_Y_CLOSE = T("2024-01-09T21:00");
function table(times, rowAt) {
  const rows = times.map((t) => rowAt(t) || {});
  return { n: times.length, rows, times, time: (r) => times[r], get: (r, name) => (rows[r][name] == null ? NaN : rows[r][name]) };
}
function scenario() {
  const from = T("2023-12-01T00:00"), until = T("2024-01-12T00:00");
  const b5 = [];
  for (let t = from; t < until; t += M5) b5.push({ time: t, open: 1000, high: 1000.5, low: 999.5, close: 1000, volume: 1 });
  const bar = (s) => b5.find((b) => b.time === T(s));
  Object.assign(bar("2024-01-10T02:00"), { low: 990 }); // today's Asia low
  Object.assign(bar("2024-01-10T04:55"), { high: 1010, close: 1005 }); // today's Asia high, Asia closes at 1005
  Object.assign(bar("2024-01-10T07:40"), { high: 1002.5, close: 1002 }); // the first close above London's opening range
  const t5 = b5.map((b) => b.time);
  const r5At = T("2024-01-10T08:00"), touchCandle = T("2024-01-10T08:05");
  const tab5 = table(t5, (t) => {
    if (t === r5At) return { close: 1008, sw_1w: 1, sw_1d: 1, sw_4h: -1, sw_1h: 1, sw_15m: 1, in_1w: 1, in_1d: -1, in_4h: -1, in_1h: -1, in_15m: 1, ema_1w: 0, ema_1d: 1, ema_4h: -1, ema_1h: 1, ema_15m: 0,
      dayPos: 0.7, todayPos: 1.0, weekday: 3, relVol: 2.0,
      pdhDist: pct(1014, 1008), pdhTaken: 0, pwhDist: pct(1010.2, 1008), pwhTaken: 1,
      fvgAbove_1h: pct(1013, 1008), fvgAboveSize_1h: pct(1013.5, 1013), fvgBelow_4h: pct(1006, 1008), fvgBelowSize_4h: pct(1006, 1005),
      srInside_15m: 1, srAbove_1h: pct(1020, 1008), srInside_1h: 0, srAbove_4h: pct(1009.5, 1008), srBelow_4h: pct(1005.6, 1008), srInside_4h: 0,
      liqAbove_15m: pct(1012.6, 1008), eqhDist_15m: pct(1011, 1008) };
    if (t === touchCandle) return { close: 1011, sw_1w: -1, relVol: 1.0, srInside_1h: 1 };
    return { close: 1000, relVol: 1, weekday: 3 };
  });
  const t15 = [];
  for (let t = from; t < until; t += M15) t15.push(t);
  const tab15 = table(t15, (t) => (t === T("2024-01-10T07:45") ? { close: 1008, rsi: 75, fvgAbove_own: pct(1010.5, 1008) } : { close: 1000, rsi: 50 }));
  const tab1d = table([T("2024-01-08T00:00"), T("2024-01-09T00:00"), T("2024-01-10T00:00")], () => ({ close: 1000 }));
  const windows = new Map();
  for (const w of E.windowsBetween(from, until)) windows.set(`${w.w}|${w.day}`, w);
  // the touches in the events file's order, and their touch table rows
  const touches = [], tt = [];
  const add = (e, row) => { touches.push(e); tt.push(Object.assign({ day: dnum(e.day), wPlay: e.w, tick: 0.1, levelPrice: e.price, whipsaw: 0, firstSide: 1, rev_N1_P1_f0_why: 1 }, row)); };
  for (let d = 1; d <= 9; d++) {
    const day = `2024-01-0${d}`;
    add({ level: `P4HH|${T(day + "T04:00")}`, name: "P4HH", levelKind: "daily", side: 1, price: 1000, w: 3, day, tTouch: T(day + "T08:00") }, { levelPrice: 1000, rev_N1_P1_f0_why: 0, rev_N1_P1_f0_fill: tmin(T(day + "T08:06")), rev_N1_P1_f0_fillT: 0, rev_N1_P1_f0_stopT: 30, tSignal5: tmin(T(day + "T08:05")) });
  }
  add({ level: `NYPM high|${NYPM_Y_CLOSE}`, name: "NYPM high", levelKind: "kz", side: 1, price: 1000.5, w: 1, day: DAY0, tTouch: T("2024-01-10T02:30") }, { firstSide: 2, tSignal5: tmin(T("2024-01-10T02:35")) });
  add({ level: `PDL|${T("2024-01-10T00:00")}`, name: "PDL", levelKind: "daily", side: -1, price: 995, w: 2, day: DAY0, tTouch: T("2024-01-10T06:30") }, { whipsaw: 1, firstSide: 1, tSignal5: tmin(T("2024-01-10T06:35")), sig_rev_N1: tmin(T("2024-01-10T06:50")) });
  add({ level: `P4HH|${T("2024-01-10T04:00")}`, name: "P4HH", levelKind: "daily", side: 1, price: 1003, w: 3, day: DAY0, tTouch: T("2024-01-10T08:00") }, { whipsaw: 1, firstSide: 1, tSignal5: tmin(T("2024-01-10T08:10")), sig_rev_N1: tmin(T("2024-01-10T08:30")) });
  add({ level: `Asia high|${ASIA_CLOSE}`, name: "Asia high", levelKind: "kz", side: 1, price: L, w: 3, day: DAY0, tTouch: TT }, { sig_cont_N1: tmin(T("2024-01-10T08:10")) });
  add({ level: `P4HL|${T("2024-01-10T08:00")}`, name: "P4HL", levelKind: "daily", side: -1, price: 1001, w: 3, day: DAY0, tTouch: T("2024-01-10T08:20") }, { whipsaw: 1, firstSide: 2, tSignal5: tmin(T("2024-01-10T08:25")), sig_cont_N1: tmin(T("2024-01-10T08:40")) });
  const levels = [
    { id: `Asia high|${ASIA_CLOSE}`, price: 1010, born: ASIA_CLOSE, expire: until, touch: TT },
    { id: `Asia low|${ASIA_CLOSE}`, price: 990, born: ASIA_CLOSE, expire: until, touch: null },
    { id: `P4HL|${T("2024-01-10T04:00")}`, price: 1009, born: T("2024-01-10T04:00"), expire: T("2024-01-10T08:00"), touch: null }, // expired before the touch: dead
    { id: `P4HL|${T("2024-01-10T08:00")}`, price: 1007.4, born: T("2024-01-10T08:00"), expire: T("2024-01-10T12:00"), touch: T("2024-01-10T08:20") }, // touched after the touch: alive
    { id: `PDH|${T("2024-01-10T00:00")}`, price: 1014, born: T("2024-01-10T00:00"), expire: T("2024-01-11T00:00"), touch: null }, // with the bias, 0.40 percent away
    { id: `X|1`, price: 1010.8, born: T("2024-01-10T03:00"), expire: until, touch: T("2024-01-10T07:00") }, // touched before: dead
    { id: `X|2`, price: 1011, born: T("2024-01-10T03:00"), expire: T("2024-01-10T08:07"), touch: null }, // expired at the touch: dead
  ];
  const fvg5 = [{ dir: -1, knownAt: T("2024-01-10T08:05") }, { dir: 1, knownAt: T("2024-01-10T07:45") }];
  const ttTab = { n: tt.length, get: (r, name) => (tt[r][name] == null ? NaN : tt[r][name]) };
  // the 1H candles: a bullish gap 990 to 995 known at 08:00 (the 05:00 high 990, the strong 06:00 candle, the 07:00 low 995),
  // under every 5m low after it, so the 5m chart draws it at the touch (rules.md 2026-10-27 03:15, rule 2)
  const b1h = [];
  for (let t = from; t < until; t += HOUR) b1h.push({ time: t, open: 1000, high: 1000.5, low: 999.5, close: 1000, volume: 1 });
  const gapAt = (h0) => {
    const h = (k) => b1h.find((b) => b.time === h0 + k * HOUR);
    Object.assign(h(0), { open: 985, high: 990, low: 984, close: 989 });
    Object.assign(h(1), { open: 989, high: 999.5, low: 989, close: 999 });
    Object.assign(h(2), { open: 999, high: 1000, low: 995, close: 999.5 });
  };
  gapAt(T("2024-01-10T05:00"));
  return { coin: "TEST", set: "learning", from, to: until, touches, levels, fvg5, tt: ttTab, ttRows: tt, b5, b15: [], b1h, b4h: [], b1d: [], b1w: [], windows, tab5, tab15, tab1d, gapAt };
}
// 340 Daily candles swinging around 995 with peaks near 1007.4 and 1008.4: the Daily chart draws a channel 1007.434 to
// 1008.429 around the 08:00 close of 1008
function dailyWave() {
  const end = T("2024-01-10T00:00"), N = 340, wave = (j) => 995 + (Math.floor(j / 30) % 2 ? 13 : 12) * Math.sin((j * 2 * Math.PI) / 30), b1d = [];
  for (let i = 0; i < N; i++) { const c = wave(i), o = wave(i - 1); b1d.push({ time: end - (N - i) * DAY, open: o, high: Math.max(o, c) + 0.5, low: Math.min(o, c) - 0.5, close: c, volume: 1 }); }
  return b1d;
}

module.exports = { MIN, M5, M15, HOUR, DAY, T, tmin, dnum, pct, DAY0, TT, L, ASIA_CLOSE, NYPM_Y_CLOSE, table, scenario, dailyWave };
