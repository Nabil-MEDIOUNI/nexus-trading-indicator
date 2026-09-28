// The no overnight rule in the backtest: a trade that neither hits its stop nor its target is closed at 16:00 New York the same day.

const test = require("node:test");
const assert = require("node:assert");
const S = require("../engine/detector.js");

// 15 minute candles from 12:00 UTC on 2026-06-15 (09:00 New York, summer time) for 30 hours. Price sits at 100 unless a test moves it.
const START = Date.UTC(2026, 5, 15, 12, 0);
function bars(mutate) {
  const out = [];
  for (let k = 0; k < 120; k++) out.push({ time: START + k * 900000, open: 100, high: 100.05, low: 99.95, close: 100, volume: 1 });
  if (mutate) mutate(out);
  return out;
}
const cfg = (mode, data) => ({ data: { m15: data }, o: { holdMode: mode, maxHoldHours: 48 } });
const at = (h, m = 0) => Math.round((Date.UTC(2026, 5, 15, h, m) - START) / 900000);

test("the day ends at 16:00 New York (20:00 UTC in summer)", () => {
  assert.strictEqual(new Date(S.dayEndUtc(START)).toISOString(), "2026-06-15T20:00:00.000Z");
  assert.strictEqual(new Date(S.dayEndUtc(Date.UTC(2026, 0, 15, 12, 0))).toISOString(), "2026-01-15T21:00:00.000Z", "winter time is one hour later in UTC");
});

test("a target hit before the day end wins at its full reward", () => {
  const d = bars((b) => { b[at(14)].high = 103; });
  const r = S.simulate(cfg("same-day", d), "m15", at(13), 1, 99, 102, 3);
  assert.strictEqual(r.outcome, "win");
  assert.strictEqual(r.rGross, 3);
  assert.strictEqual(r.exit, "target");
});

test("a stop hit loses one R", () => {
  const d = bars((b) => { b[at(14)].low = 98.5; });
  const r = S.simulate(cfg("same-day", d), "m15", at(13), 1, 99, 102, 3);
  assert.strictEqual(r.outcome, "loss");
  assert.strictEqual(r.rGross, -1);
});

test("the stop is checked first when one candle touches both", () => {
  const d = bars((b) => { b[at(14)].low = 98.5; b[at(14)].high = 103; });
  assert.strictEqual(S.simulate(cfg("same-day", d), "m15", at(13), 1, 99, 102, 3).outcome, "loss");
});

test("no hit by 16:00 New York closes the trade at the last close, with the fractional R", () => {
  const d = bars((b) => { for (let k = at(19, 45); k < at(20, 0); k++) b[k].close = 100.5; });
  const r = S.simulate(cfg("same-day", d), "m15", at(13), 1, 99, 103, 3);
  assert.strictEqual(r.exit, "day end");
  assert.ok(Math.abs(r.rGross - 0.5) < 1e-9, "closed 0.5 above the entry with a stop 1 below: +0.5R, got " + r.rGross);
  assert.strictEqual(r.outcome, "win");
  assert.strictEqual(new Date(d[r.resolvedIdx].time).toISOString(), "2026-06-15T19:45:00.000Z");
});

test("a losing close at the day end is a loss of less than one R", () => {
  const d = bars((b) => { for (let k = at(19, 45); k < at(20, 0); k++) b[k].close = 99.5; });
  const r = S.simulate(cfg("same-day", d), "m15", at(13), 1, 99, 103, 3);
  assert.strictEqual(r.outcome, "loss");
  assert.ok(Math.abs(r.rGross + 0.5) < 1e-9);
});

test("when the data ends before the day ends and nothing was hit, the trade is still open", () => {
  const d = bars().slice(0, at(16));
  assert.strictEqual(S.simulate(cfg("same-day", d), "m15", at(13), 1, 99, 103, 3).outcome, "open");
});

test("a target that would be hit the next day does not count in same-day mode, but does in hours mode", () => {
  const d = bars((b) => { b[at(23) + 16].high = 104; }); // 03:00 UTC the next day, which is 23:00 New York the evening before: well after the day end
  assert.strictEqual(S.simulate(cfg("same-day", d), "m15", at(13), 1, 99, 103, 3).exit, "day end");
  const h = S.simulate(cfg("hours", d), "m15", at(13), 1, 99, 103, 3);
  assert.strictEqual(h.outcome, "win");
  assert.strictEqual(h.exit, "target");
});
