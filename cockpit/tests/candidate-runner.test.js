// The candidate runner: one measurement for the forward recorder, the Backtesting page and the nightly backtest.
const test = require("node:test");
const assert = require("node:assert");
const CR = require("../engine/candidate-runner.js");
const CA = require("../engine/candidates.js");
const J = require("../engine/journal-rules.js");
const S = require("../engine/detector.js");
const SH = require("../tools/shadow.js");

const T0 = Date.UTC(2026, 8, 26, 14, 0), M5 = 300000;
const cand = { specId: "b04-x", livePattern: "NY PM EMA pullback (provisional)", label: "x" };
const obs = (o) => {
  const x = Object.assign({ specId: "b04-x", coin: "BTC", session: "NYPM", dir: 1, triggerTf: "15m", confirmedAt: T0, entry: 100, stop: 98, target: 105, plannedR: 2.5, stopKind: "swing-1h", targetKind: "level", checks: [], state: "closed", outcome: "target", r: 2.5, filledAt: T0 + 2 * M5, closedAt: T0 + 6 * M5 }, o);
  return Object.assign({ id: `${x.specId}|${x.coin}|${x.confirmedAt}|${x.dir}` }, x); // matches observe()'s own id, since toSetup's key is obs.id
};

test("the recorder and the backtest share one observe()", () => {
  assert.strictEqual(SH.observe, CR.observe);
});

test("a filled limit order is a row entered at the close of its fill candle, in gross R", () => {
  const row = CR.toSetup(cand, obs(), "BTC");
  assert.strictEqual(row.execTf, "m5");
  assert.strictEqual(row.time, T0 + 2 * M5); // the fill candle opened at +10 min
  assert.strictEqual(row.outcome, "win");
  assert.strictEqual(row.rMultiple, 2.5);
  assert.strictEqual(row.grossR, true);
  assert.strictEqual(row.exitKind, "target");
  assert.strictEqual(row.resolvedTime, T0 + 5 * M5); // the candle that touched the target opened at +25 min
  assert.strictEqual(row.setupName, "NY PM EMA pullback (provisional)");
  assert.strictEqual(row.sess, "NYPM");
});

test("a trigger-close entry is a row on its trigger timeframe, a stop is a loss of exactly one R", () => {
  const row = CR.toSetup(cand, obs({ filledAt: T0, outcome: "stop", r: -1 }), "BTC");
  assert.strictEqual(row.execTf, "m15");
  assert.strictEqual(row.time, T0 - 900000); // entered at the close of the 15m trigger candle
  assert.strictEqual(row.outcome, "loss");
  assert.strictEqual(row.rMultiple, -1);
});

test("an order that never filled is not a trade", () => {
  assert.strictEqual(CR.toSetup(cand, obs({ state: "cancelled", filledAt: undefined }), "BTC"), null);
  assert.strictEqual(CR.toSetup(cand, obs({ state: "waiting", filledAt: undefined }), "BTC"), null);
});

test("a row that is still running is open with no result yet", () => {
  const row = CR.toSetup(cand, obs({ state: "open", outcome: undefined, r: undefined, closedAt: undefined }), "BTC");
  assert.strictEqual(row.outcome, "open");
  assert.strictEqual(row.rMultiple, null);
  assert.strictEqual(row.resolvedTime, null);
});

test("a row carries why its stop and target sit where they do, not just the bare kind", () => {
  const row = CR.toSetup(cand, obs({ stopRationale: "the previous day low", targetRationale: "the nearest opposing structure beyond the entry: 0.5 Daily" }), "BTC");
  assert.strictEqual(row.stopRationale, "the previous day low");
  assert.strictEqual(row.targetRationale, "the nearest opposing structure beyond the entry: 0.5 Daily");
});

test("candidate rows go through one trade per coin like every other setup", () => {
  const a = CR.toSetup(cand, obs(), "BTC"), b = CR.toSetup(cand, obs({ confirmedAt: T0 + 3 * M5, filledAt: T0 + 4 * M5, closedAt: T0 + 9 * M5 }), "BTC"), c = CR.toSetup(cand, obs({ confirmedAt: T0 + 3 * M5, filledAt: T0 + 4 * M5 }), "ETH");
  const { kept, blocked } = J.keepOnePerCoin([a, b, c], S.TF_MS);
  assert.strictEqual(blocked.length, 1, "the second BTC row starts while the first still runs");
  assert.strictEqual(kept.filter((x) => x.coin === "BTC").length, 1);
  assert.strictEqual(kept.filter((x) => x.coin === "ETH").length, 1);
});

test("too little history gives no rows and no crash", () => {
  const bars = (n, ms) => Array.from({ length: n }, (_, i) => ({ time: T0 + i * ms, open: 100, high: 101, low: 99, close: 100, volume: 1 }));
  const data = { m5: bars(500, 300000), m15: bars(160, 900000), h1: bars(40, 3600000), h4: bars(10, 14400000), d: bars(3, 86400000) };
  const cands = SH.loadCandidates().filter((c) => c.live);
  assert.deepStrictEqual(CR.run(CA, cands, data, { symbol: "BTC", fromTime: T0 }), []);
});
