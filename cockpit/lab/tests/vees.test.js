// The V over two timeframes (lab/vees.js) and its judge: the trader's own V first, then each word of the plan on made up candles, then real years.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs");
const V = require("../vees.js"), J = require("../vees-check.js"), K = require("../levels-check.js"), Y = require("../vees-years.js"), { shape } = require("../v-shape.js"), { HISTORY } = require("../../tools/history-candles.js");
const MIN = 60000, D = Date.UTC(2023, 0, 11), at = (h, m = 0) => D + (h * 60 + m) * MIN, T = { "1m": MIN, ...K.TF }; // a Wednesday in winter
const barsOf = (m) => Object.fromEntries(Object.entries(T).map(([k, span]) => [k, K.group(m, span, K.RULE.start).map((b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: 1 }))]));
// yesterday's high is 100.6 and its low 90. Then a calm market that swings by half around 100, turn after turn, up to 05:00
const minute = (t, o, c, up = 0.02, down = 0.02) => [t, o, Math.max(o, c) + up, Math.min(o, c) - down, c];
const calm = (a, b) => { const out = []; for (let t = a; t < b; t += MIN) { const k = (t / MIN) % 6, p = [0, 0.1, 0.2, 0.3, 0.2, 0.1]; out.push(minute(t, 99.9 + p[k], 99.9 + p[(k + 1) % 6])); } return out; };
const DAYS = [...calm(at(-48), at(-12)), [at(-12), 100, 100.6, 90, 100], ...calm(at(-12, 1), at(5))];
const path = (from, closes, spikes = {}) => closes.map((c, i) => minute(from + i * MIN, i ? closes[i - 1] : 99.9, c, spikes[i] || 0.02));
const flip = (m) => m.map(([t, o, h, l, c]) => [t, 200 - o, 200 - l, 200 - h, 200 - c]);
// the last closed candle, read by the script and by the judge. Both ways up
function both(m, tf = "5m") {
  const one = (x) => { const bars = barsOf(x), moment = bars[tf].at(-1).time + T[tf], a = V.read({ tf, moment, bars }); assert.equal(Y.said(a), Y.said(J.vees(x, tf).get(moment))); return a; };
  const a = one(m), b = one(flip(m)); assert.deepEqual(b.map((x) => [x.side === "low" ? "high" : "low", x.word]).sort(), a.map((x) => [x.side, x.word]).sort()); return a;
}
const high = (m, tf) => both(m, tf).find((x) => x.side === "high");

test("his own V (25 December 2026): past the level in two candles, back in six, is a V, and a slow way back is still a checkmark", () => {
  const his = [[99.747, 99.747, 99.743, 99.743], [99.743, 99.754, 99.743, 99.743], [99.743, 99.766, 99.743, 99.766], [99.784, 99.784, 99.784, 99.784], [99.796, 100.113, 99.796, 100.002], [100.051, 100.088, 99.945, 99.954], [99.931, 100.055, 99.931, 99.977], [99.973, 99.973, 99.918, 99.926], [99.912, 99.919, 99.796, 99.796], [99.787, 99.855, 99.787, 99.813], [99.79, 99.79, 99.653, 99.653]].map(([open, high, low, close], i) => ({ time: i * MIN, open, high, low, close }));
  const v = shape(his, 4, 10, 99.743, -1, 0.04836); assert.equal(v.word, "V"); assert.deepEqual([v.in, v.out], [2, 6]);
  // the same height, the way back drawn out over sixteen candles: not half an average candle each
  const slow = [...his.slice(0, 5), ...Array.from({ length: 16 }, (_, i) => { const c = 100.09 - (i + 1) * 0.0225; return { time: (5 + i) * MIN, open: c + 0.0225, high: c + 0.03, low: c - 0.005, close: c }; })];
  assert.equal(shape(slow, 4, 20, 99.743, -1, 0.04836).word, "slow back");
});

test("one candle past the level and back: the V is read inside it, one timeframe down, at its close", () => {
  const r = high([...DAYS, ...path(at(5), [100.35, 100.8, 100.3, 99.8, 99.7])]);
  assert.equal(r.word, "V"); assert.equal(r.low, "1m"); assert.deepEqual(r.levels.map((x) => x.name).includes("PDH"), true); assert.ok(r.turn.at <= r.back); assert.equal(r.back, at(5, 5));
});

test("the candle that makes the point and closes past the line too: the way there is counted from before it", () => {
  const r = high([...DAYS, ...path(at(5), [100.15, 100.4, 100.65, 100.68, 99.7])]);
  assert.ok(r.shape.in >= 4, `${r.shape.in} in`); assert.equal(r.shape.out, 1);
});

test("two candles count as the wick, three are a late sweep with none to look into", () => {
  const two = [...DAYS, ...path(at(5), [100, 99.95, 100, 100.4, 100.75, 100.9, 100.4, 99.9, 99.7, 99.6])], r = high(two);
  assert.equal(r.from, at(5)); assert.equal(r.back, at(5, 10)); assert.equal(r.word, "V");
  const three = [...DAYS, ...path(at(5), [100.1, 100.2, 100.5, 100.7, 100.8, 100.9, 100.8, 100.8, 100.8, 100.8, 100.7, 100.5, 100.1, 99.7, 99.6])];
  assert.equal(high(three), undefined);
});

test("no turn yet is waiting, the next candle may bring it, then it is no turn. Past the point first is failed", () => {
  const wick = [...DAYS, ...path(at(5), [100.3, 100.6, 100.75, 100.6, 100.55])]; assert.equal(high(wick).word, "waiting");
  assert.ok(high([...wick, ...path(at(5, 5), [100.3, 100, 99.75, 99.6, 99.6])]).turn);
  const quiet = [...wick, ...path(at(5, 5), [100.55, 100.56, 100.55, 100.56, 100.55])]; assert.equal(high(quiet).word, "no turn");
  assert.equal(high([...quiet, ...path(at(5, 10), [100.5, 100.2, 99.8, 99.6, 99.5])]), undefined); // too late: told no more
  // it closed back under 100.6 and beat the point on the way
  assert.equal(high([...wick, ...path(at(5, 5), [100.55, 100.5, 100.55, 100.5, 100.5], { 2: 0.4 })]).word, "failed");
});

test("a rest at the point is a U, and a turn under no level is nothing to ask about", () => {
  const r = high([...DAYS, ...path(at(5), [100.45, 100.75, 100.74, 100.75, 100.74, 100.75, 100.74, 100.75, 100.2, 99.7])]); assert.equal(r.word, "U");
  assert.deepEqual(both([...DAYS, ...path(at(5), [100.1, 100.15, 100, 99.8, 99.7])]), []);
});

test("the years: the script says what the raw minutes say, and the broken rules are noticed", { skip: !fs.existsSync(HISTORY) && "no history on this computer" }, () => {
  const r = Y.run(1, 5), rare = ["a rest at the point is let through", "any width", "a fast arm is still called slow"]; // a few in 8,000 closes: the made up candles hold them
  assert.deepEqual(r.bad, []); assert.ok(r.closes > 1200, `${r.closes} closes`);
  for (const [k, n] of Object.entries(r.noticed)) if (!rare.includes(k)) assert.ok(n > 0, `not noticed: ${k}`);
});
