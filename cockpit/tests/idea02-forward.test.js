// The forward reading of idea 2 (research/ideas/idea-02/forward.js, docs/ideas/idea-02/rules.md 2026-11-06 12:00 point 6):
// the race at k Asia ranges, the reversal on the touch, the random minute after the touch, on made up candles, and the
// ETH check day read end to end from its fixture.
//   node --test cockpit/tests/idea02-forward.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const FW2 = require("../research/ideas/idea-02/forward.js");
const E = require("../research/ideas/lib/levels.js");
const E2 = require("../research/ideas/idea-02/events.js");

const MIN = 60000, T0 = Date.parse("2026-01-05T08:00:00Z");
// minutes from T0, each [high, low]
const bars = (hl) => hl.map(([h, l], i) => ({ time: T0 + i * MIN, open: (h + l) / 2, high: h, low: l, close: (h + l) / 2 }));
const fill = (n, h, l) => Array.from({ length: n }, () => [h, l]);

test("the race at a high: continuation when k ranges beyond comes first, reversal when k inside does", () => {
  // level 100, range 10: 0.5 range is 5
  const m1 = bars([[100, 99], [103, 99], [106, 101], [101, 94], ...fill(1500, 100, 99)]);
  const r = FW2.race(m1, [], T0, 100, true, 10, [0.25, 0.5, 1.0]);
  assert.strictEqual(r.race[0.25].label, "continuation"); // 102.5 reached at minute 1
  assert.strictEqual(r.race[0.25].minutes, 1);
  assert.strictEqual(r.race[0.5].label, "continuation"); // 105 at minute 2 before 95 at minute 3
  assert.strictEqual(r.race[1.0].label, "open"); // neither 110 nor 90 in 24 hours
  const low = FW2.race(m1, [], T0, 100, false, 10, [0.5]); // the same candles at a low of 100: beyond is down
  assert.strictEqual(low.race[0.5].label, "reversal"); // for a low, 105 is inside: reached at minute 2, before 95 at minute 3
  assert.strictEqual(low.race[0.5].minutes, 2);
  assert.strictEqual(FW2.race(m1, [], T0, 104, false, 10, [0.5]).race[0.5].label, "continuation"); // 99 is 5 beyond a low of 104, at minute 0
});

test("both in one minute is 'both', a silence before the decision is unknown, the candles' end is unknown", () => {
  const m1 = bars([[100, 99], [106, 94], ...fill(1500, 100, 99)]);
  assert.strictEqual(FW2.race(m1, [], T0, 100, true, 10, [0.5]).race[0.5].label, "both");
  const quiet = bars([[100, 99], ...fill(1500, 100, 99)]);
  const s = FW2.race(quiet, [[T0 + 30 * MIN, T0 + 50 * MIN]], T0, 100, true, 10, [0.5]);
  assert.strictEqual(s.race[0.5], null);
  assert.ok(s.unknown[0.5].silence);
  const short = FW2.race(bars([[100, 99], [100, 99]]), [], T0, 100, true, 10, [0.5]);
  assert.strictEqual(short.unknown[0.5], "candles end before the horizon");
});

test("the reversal on the touch: a reversal with price never more than s ranges beyond before it", () => {
  const m1 = bars([[100.4, 99], [101.5, 99], [100, 94], ...fill(1500, 100, 99)]); // 0.15 range beyond, then 0.6 inside
  const r = FW2.race(m1, [], T0, 100, true, 10, [0.5]);
  assert.strictEqual(r.race[0.5].label, "reversal");
  assert.deepStrictEqual(FW2.onTouch(r.race, [0.05, 0.1, 0.2]), { 0.05: false, 0.1: false, 0.2: true });
});

test("the random minute lies after the touch minute and before London's close, the same for the same day", () => {
  const ctx = { m1: bars(fill(300, 100, 99)) };
  const ev = { coin: "X", day: "2026-01-05", side: "high", touchAt: T0 + 10 * MIN, london: { start: T0, end: T0 + 180 * MIN } };
  const a = FW2.randomAfter(ctx, ev), b = FW2.randomAfter(ctx, ev);
  assert.strictEqual(a.time, b.time);
  assert.ok(a.time >= T0 + 11 * MIN && a.time < T0 + 180 * MIN);
  assert.strictEqual(FW2.randomAfter(ctx, Object.assign({}, ev, { touchAt: T0 + 179 * MIN })), null);
});

test("the ETH check day read end to end: the race, the closes, a random minute after the touch", () => {
  const FX = require(path.join(__dirname, "fixtures", "idea02-eth-2026-11-01.json"));
  const c = { coin: "ETH" };
  for (const k of ["m1", "b5", "b15", "b1h", "b4h", "b1d"]) c[k] = FX[k].map(([time, open, high, low, close]) => ({ time, open, high, low, close }));
  const from = Date.parse("2026-11-01T00:00:00Z"), to = Date.parse("2026-11-02T00:00:00Z");
  const ctx = E.prepare(c, from, to), ev = E2.lines(ctx, { ETH: ctx.cores }, null, [])[0];
  const line = FW2.lineOf(FW2.prepare(c, []), ev);
  assert.strictEqual(line.touchAt, Date.parse("2026-11-01T08:33:00Z"));
  // the fixture ends at the day's close, so a 24 hour race not decided by then is unknown, never open
  for (const k of ["0.25", "0.5", "1"]) assert.ok(line.race[k] === null || ["continuation", "reversal", "both"].includes(line.race[k].label));
  assert.ok(line.random && line.random.at > line.touchAt && line.random.at < ev.london.end);
  assert.ok(line.fwd.at.londonClose);
});

test("the race from the price at a moment (rules.md 13:35): measured from the last close before it, no head start", () => {
  // the touch at minute 0, price already 0.6 range beyond at the 5m close (minute 4 closes at 106), then back to 101
  const m1 = bars([[100, 99], [103, 100], [105, 102], [106, 104], [106.5, 105.5], [106, 101], ...fill(1500, 101, 100)]);
  m1[4].close = 106;
  const ctx = { m1, silences: [] };
  const x = FW2.fromPrice(ctx, T0 + 5 * MIN, true, 10);
  assert.strictEqual(x.price, 106);
  assert.strictEqual(x.label, "reversal"); // 101 is 0.5 range under 106, before 111
  assert.strictEqual(x.minutes, 0);
  // measured from the level instead, the same path counts as continuation (the head start rules.md 13:35 removes)
  assert.strictEqual(FW2.race(m1, [], T0, 100, true, 10, [0.5]).race[0.5].label, "continuation");
});
