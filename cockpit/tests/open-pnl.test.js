const test = require("node:test");
const assert = require("node:assert");
const { openPnl } = require("../engine/trade-state.js");

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
const long = { dir: 1, entry: 100, stop: 99, target: 101.5, riskUsd: 50 };
const short = { dir: -1, entry: 100, stop: 101, target: 98.5, riskUsd: 50 };
const feeR = (2 * 0.0005 * 100) / 1; // round trip fee in R for a 1 point risk at 100

test("open pnl: a long at its entry is only the fee, a loss of the round trip fee", () => {
  const p = openPnl(long, 100);
  near(p.r, -feeR);
  near(p.usd, -feeR * 50);
  near(p.pct, 0);
  near(p.progress, 1 / 2.5);
  near(p.entryProgress, 1 / 2.5);
  assert.strictEqual(p.beyond, null);
});

test("open pnl: a long in profit counts the move in R minus the fee", () => {
  const p = openPnl(long, 100.62);
  near(p.r, 0.62 - feeR);
  near(p.usd, (0.62 - feeR) * 50);
  near(p.pct, 0.62);
  assert.ok(p.distToStop > 0 && p.distToTarget > 0);
});

test("open pnl: a short mirrors a long", () => {
  const l = openPnl(long, 100.4), s = openPnl(short, 99.6);
  near(l.r, s.r);
  near(l.progress, s.progress);
  near(l.entryProgress, s.entryProgress);
  const sl = openPnl(short, 100.5);
  near(sl.r, -0.5 - feeR);
  near(sl.pct, -0.5);
});

test("open pnl: exactly at the stop is minus one R and says the stop was reached", () => {
  const p = openPnl(long, 99);
  near(p.r, -1 - feeR);
  assert.strictEqual(p.beyond, "stop");
  near(p.progress, 0);
});

test("open pnl: beyond the stop keeps the raw value and clamps the gauge", () => {
  const p = openPnl(long, 98.5);
  assert.strictEqual(p.beyond, "stop");
  assert.strictEqual(p.progress, 0);
  assert.ok(p.progressRaw < 0);
  assert.ok(p.distToStop < 0);
  near(p.r, -1.5 - feeR);
});

test("open pnl: at and beyond the target", () => {
  const at = openPnl(long, 101.5), over = openPnl(long, 102);
  near(at.r, 1.5 - feeR);
  assert.strictEqual(at.beyond, "target");
  assert.strictEqual(over.beyond, "target");
  assert.strictEqual(over.progress, 1);
  assert.ok(over.progressRaw > 1);
  const s = openPnl(short, 98);
  assert.strictEqual(s.beyond, "target");
});

test("open pnl: the fee is the same one the closed result uses", () => {
  const { resolveTrade } = require("../engine/trade-state.js");
  const MS5 = 300000, t0 = Date.UTC(2026, 8, 21, 8, 0);
  const res = resolveTrade({ dir: 1, entry: 100, stop: 99, target: 101.5, entryAt: t0 }, [{ time: t0, open: 100, high: 101.6, low: 100, close: 101 }], t0 + 2 * MS5);
  near(openPnl(long, 101.5).r, res.rMultiple);
});

test("open pnl: without riskUsd there are no dollars, only R", () => {
  const p = openPnl({ dir: 1, entry: 100, stop: 99, target: 101.5, riskUsd: null }, 100.5);
  assert.strictEqual(p.usd, null);
  assert.ok(Number.isFinite(p.r));
});

test("open pnl: bad input gives null, never NaN", () => {
  assert.strictEqual(openPnl(long, NaN), null);
  assert.strictEqual(openPnl(long, undefined), null);
  assert.strictEqual(openPnl(long, 0), null);
  assert.strictEqual(openPnl(null, 100), null);
  assert.strictEqual(openPnl({ ...long, stop: 100 }, 100.5), null); // zero risk
  assert.strictEqual(openPnl({ ...long, stop: NaN }, 100.5), null);
  assert.strictEqual(openPnl({ ...long, dir: 0 }, 100.5), null);
  assert.strictEqual(openPnl({ ...long, target: 99.5 }, 100.5), null); // target on the wrong side
});

test("open pnl: a tiny risk still gives finite numbers", () => {
  const p = openPnl({ dir: 1, entry: 0.0968, stop: 0.09679, target: 0.09695, riskUsd: 25 }, 0.09685);
  assert.ok(Number.isFinite(p.r) && Number.isFinite(p.usd) && Number.isFinite(p.progress));
});
