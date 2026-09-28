// The Nexus features of a setup (engine/conditions.js): the names the detector's filters, the backtest and the edge search share.
// Run: node --test cockpit/tests/conditions.test.js
const test = require("node:test");
const assert = require("node:assert");
const C = require("../engine/conditions.js");

const setup = (over) => Object.assign({ dir: 1, grade: "A+", sess: "London", styleId: "killzone-sweep", execTf: "m5",
  facts: { dSw: 1, h4Sw: -1, h1Sw: 1, h4Int: -1, h1Int: 1, int15: 1, int5: 0, ema15: 1, ema5: -1, ema4h: 0, er4h: 0.4, er1h: 0.05, volRank: 0.5, impulse: 2 },
  confluences: ["sweep reached a previous Daily or 4H level"] }, over);

test("every name reads against the trade", () => {
  const n = C.featuresOf(setup());
  for (const x of ["d-with", "h4-against", "h1-with", "h4int-against", "h1int-with", "int15-with", "int5-flat", "ema15-with", "ema5-against", "ema4h-flat", "htf-2",
    "trend4h-clean", "trend1h-choppy", "vol-normal", "impulse-strong", "grade-A+", "kz-London", "style-killzone-sweep", "long", "tf-5m", "sweep-at-level"]) assert.ok(n.includes(x), x);
  // a short sees the same market the other way round
  const s = C.featuresOf(setup({ dir: -1 }));
  for (const x of ["d-against", "h4-with", "h1-against", "htf-1", "short"]) assert.ok(s.includes(x), x);
});

test("the filter: skipWhen names block, onlyWhen needs one whole rule", () => {
  const n = C.featuresOf(setup());
  assert.strictEqual(C.passes(n, {}), true);
  assert.strictEqual(C.passes(n, { skipWhen: ["vol-wild"] }), true);
  assert.strictEqual(C.passes(n, { skipWhen: ["h4-against"] }), false);
  assert.strictEqual(C.passes(n, { onlyWhen: ["h4-with&ema15-with"] }), false);
  assert.strictEqual(C.passes(n, { onlyWhen: ["h4-with&ema15-with", "d-with&trend4h-clean"] }), true);
  assert.strictEqual(C.matches(n, "d-with&kz-London&grade-A+"), true);
});

test("missing facts give fewer names, never wrong ones", () => {
  const n = C.featuresOf({ dir: 1, facts: {} });
  assert.deepStrictEqual(n, ["long"]);
});

test("names and rules read in plain words", () => {
  assert.strictEqual(C.describeRule("htf-0&trend4h-choppy&tf-15m"), "Daily, 4H and 1H swing all against the trade, 4H trend choppy, confirmed on 15m");
  assert.strictEqual(C.describe("ema15-with"), "15m EMA with the trade");
  assert.strictEqual(C.describe("unknown-name"), "unknown-name");
});
