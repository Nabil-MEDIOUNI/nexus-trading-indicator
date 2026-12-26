// The scripts alone, as a backtest and Live ask them: at a session's end, on a list that grows, with a running hour, on a market's first candles.
// All four were found by the critic, 26 Dec 2026 (references/plans/critic/2026-12-26-scripts-alone.md), none of them by the years.
"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const L = require("../levels.js"), K = require("../levels-check.js"), S = require("../sweeps.js"), C = require("../concepts.js"), F = require("../first.js");
const MIN = 60000, HOUR = 60 * MIN, D = Date.UTC(2023, 0, 11); // winter: London 07:00 to 10:00 UTC, Berlin's midnight 23:00
const calm = (a, b) => { const o = []; for (let t = a; t < b; t += MIN) o.push([t, 100, 100.2, 99.8, 100]); return o; };
const barsOf = (m) => Object.fromEntries(Object.entries({ "1m": MIN, ...L.TF }).map(([k, s]) => [k, K.group(m, s, K.RULE.start).map((b) => ({ time: b.t, open: b.o, high: b.h, low: b.l, close: b.c, volume: 1 }))]));

test("at a session's last close its levels stand for the next candle, at midnight they are gone, traded or not", () => {
  const bars = barsOf([...calm(D - 24 * HOUR, D + 7 * HOUR), [D + 7 * HOUR, 100, 103, 97, 100], ...calm(D + 7 * HOUR + MIN, D + 10 * HOUR)]);
  const london = (l) => l.filter((x) => /^London/.test(x.name)).map((x) => x.p).sort();
  for (const [moment, want] of [[D + 9.5 * HOUR, []], [D + 10 * HOUR, [103, 97]], [D + 10 * HOUR + 35 * MIN, [103, 97]], [D + 23 * HOUR, []], [D + 23.5 * HOUR, []]]) {
    const cut = { ...bars, "5m": bars["5m"].filter((c) => c.time + 5 * MIN <= moment) }, say = new Date(moment).toISOString();
    assert.deepEqual(london(S.read({ tf: "5m", moment, bars: cut, marks: [] }).rest), want, `sweeps ${say}`);
    assert.deepEqual(london(L.next({ tf: "5m", moment, bars: cut })), want, `next ${say}`);
  }
});
test("a list that grows, as Live keeps one, is read anew", () => {
  const p = [100, 99, 98, 97, 98, 99, 98, 97, 96, 95, 96, 97, 98, 99, 100, 101, 100, 99, 98, 97, 96, 95, 94], live = []; let told = 0;
  p.forEach((c, i) => {
    const o = i ? p[i - 1] : c, t = D + i * MIN; live.push({ time: t, open: o, high: Math.max(c, o) + 0.1, low: Math.min(c, o) - 0.1, close: c });
    if (i > 2) for (const dir of [1, -1]) { const ask = (l) => F.first(l, "1m", t + MIN, dir, { t: D, step: HOUR }), x = ask(live); assert.deepEqual(x, ask(live.slice())); if (x) told++; }
  });
  assert.ok(told > 0);
});
test("under 1H the running hour is what the chart's candles made of it, whatever the kept hour says", () => {
  const m = Array.from({ length: 3600 }, (_, i) => { const c = 100 + 5 * Math.sin(i / 500); return [D + i * MIN, c, c + 0.1, c - 0.1, c]; }), open = D + 59 * HOUR;
  const row = (l) => l.map((c) => [c.time, c.open, c.high, c.low, c.close]), b = barsOf(m);
  for (const min of [15, 60]) {
    const moment = open + min * MIN, five = b["5m"].filter((c) => c.time < moment), read = (hours) => C.read({ concept: "candles", tf: "5m", moment, bars: { "5m": row(five), "1h": row(hours) } });
    const right = read(barsOf(m.filter((x) => x[0] < moment))["1h"]); assert.ok(right.points.length);
    if (min < 60) assert.deepEqual(read(b["1h"].map((c) => (c.time === open ? { ...c, high: 130, low: 70 } : c))), right);
    assert.deepEqual(read(b["1h"].filter((c) => c.time < open)), right);
  }
});
test("a market's first candles are read as nothing, never thrown", () => {
  for (const n of [0, 1, 2, 3]) {
    const moment = D + n * 5 * MIN, bars = barsOf(calm(D, moment)), rows = Object.fromEntries(Object.entries(bars).filter(([k]) => k !== "1m" && k !== "1w").map(([k, l]) => [k, l.map((c) => [c.time, c.open, c.high, c.low, c.close])]));
    assert.deepEqual(L.next({ tf: "5m", moment, bars }), []); assert.equal(L.read({ tf: "5m", moment, bars }).over, null);
    for (const concept of ["candles", "structure"]) assert.doesNotThrow(() => C.read({ concept, tf: "5m", moment, bars: rows }));
    assert.doesNotThrow(() => S.read({ tf: "5m", moment, bars, marks: [] }));
  }
});
