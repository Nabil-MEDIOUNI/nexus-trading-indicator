// The market at a trade's entry, on real Kraken candles (ALGO, 19 Sep 2026). The context must only use what was known at the
// entry: the same context from all the candles and from the candles cut at the entry must be identical.
const test = require("node:test");
const assert = require("node:assert");
const S = require("../engine/detector.js");
const X = require("../engine/trade-context.js");
const ALGO = require("./fixtures/kraken-algo-2026-09-19.json");

const TF = S.TF_MS;
const cut = (data, t) => Object.fromEntries(Object.entries(data).map(([k, a]) => [k, a.filter((b) => b.time + TF[k] <= t)]));
const full = S.prepare(ALGO, {});
const setups = S.scan(full, [S.STYLE_SWEEP], { fromTime: ALGO.m15[ALGO.m15.length - 480].time }).setups;
const s = setups[setups.length - 1];
const tc = s.time + TF[s.execTf];
const trade = { dir: s.dir, entry: s.entry, stop: s.stop, target: s.target, entryAt: tc };

test("context: the fixture has a detected setup to describe", () => {
  assert.ok(setups.length > 0);
});

test("context: every timeframe, the last killzones, the levels and the ATR are there", () => {
  const ctx = X.contextAt(full, tc, trade);
  for (const tf of ["m5", "m15", "h1", "h4", "d"]) {
    assert.ok(ctx.structure[tf], tf);
    assert.ok([1, -1, 0].includes(ctx.structure[tf].bias), tf);
    assert.ok(ctx.structure[tf].swings.length > 0, tf);
  }
  assert.ok(ctx.sessions.length >= 3);
  assert.ok(ctx.sessions.every((g) => g.start <= tc));
  assert.ok(Number.isFinite(ctx.levels.prevDayHigh) && Number.isFinite(ctx.levels.prevDayLow));
  assert.ok(ctx.atr.m5 > 0 && ctx.atr.m15 > 0 && ctx.atr.h1 > 0);
  assert.strictEqual(ctx.at, tc);
});

test("context: no look ahead, the same answer from all candles and from the candles known at the entry", () => {
  const known = S.prepare(cut(ALGO, tc), {});
  assert.deepStrictEqual(X.contextAt(known, tc, trade), X.contextAt(full, tc, trade));
});

test("context: every swing point was confirmed before the entry", () => {
  const ctx = X.contextAt(full, tc, trade);
  for (const tf of Object.keys(ctx.structure)) for (const p of ctx.structure[tf].swings) assert.ok(p.time < tc, `${tf} ${p.label} at ${p.time}`);
});

test("context: placement lists the levels on each side in R, and says which the stop protects and which stand before the target", () => {
  const p = X.contextAt(full, tc, trade).placement;
  assert.ok(p.stopSide.length > 0 && p.targetSide.length > 0);
  assert.ok(p.stopSide.every((l, i, a) => l.r > 0 && (i === 0 || a[i - 1].r <= l.r)));
  for (const l of p.stopSide) assert.strictEqual(l.protectedByStop, (l.price - trade.stop) * trade.dir > 0);
  for (const l of p.targetSide) assert.strictEqual(l.beforeTarget, (trade.target - l.price) * trade.dir > 0);
  assert.ok(Math.abs(p.rewardR - s.rewardR) < 0.01);
});

test("context: a small, bounded object for the journal", () => {
  assert.ok(JSON.stringify(X.contextAt(full, tc, trade)).length < 12000);
});

test("classify: a trade the Cockpit found itself is matched to its detection", () => {
  const k = X.classifyTrade(full, trade, setups);
  assert.strictEqual(k.matched, true);
  assert.strictEqual(k.pattern, s.pattern);
  assert.strictEqual(k.grade, s.grade);
  assert.strictEqual(k.sess, s.sess);
});

test("classify: a trade the Cockpit did not find gets its killzone, scenario, style, grade and the rules that blocked it", () => {
  const t = ALGO.m15[ALGO.m15.length - 200].time + TF.m15; // an arbitrary moment with no detection near it
  const far = { dir: -s.dir, entry: s.entry, stop: s.entry * (1 + 0.01 * s.dir), target: s.entry * (1 - 0.02 * s.dir), entryAt: t };
  const k = X.classifyTrade(full, far, setups);
  assert.strictEqual(k.matched, false);
  assert.ok(typeof k.pattern === "string" && k.pattern.length > 0);
  assert.ok(["A", "A+", "-"].includes(k.grade));
  assert.ok(Array.isArray(k.why) && Array.isArray(k.blockers));
  assert.ok(k.why.length + k.blockers.length > 0);
});

test("classify: below 1.5R is named as a blocker", () => {
  const t = ALGO.m15[ALGO.m15.length - 200].time + TF.m15;
  const thin = { dir: 1, entry: 0.1, stop: 0.099, target: 0.1005, entryAt: t };
  assert.ok(X.classifyTrade(full, thin, []).blockers.some((b) => /1\.5R/.test(b)));
});
