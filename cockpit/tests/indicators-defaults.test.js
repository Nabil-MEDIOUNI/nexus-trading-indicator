// The chart's indicators start with Nexus and Volume, the fair value gaps on, the RSI pane and the S/R channels off. A setting saved while Volume was off gets it back
// once, the trader's other choices stay. Volume removed by the trader after that stays removed.
// Run: node --test cockpit/tests/indicators-defaults.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const SRC = fs.readFileSync(path.join(__dirname, "../web/indicators.js"), "utf8") + "\nthis.Indicators = Indicators;";
function load(saved) {
  const store = new Map(saved === undefined ? [] : [["nexusIndicators", JSON.stringify(saved)]]);
  const ctx = { localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) } };
  vm.runInNewContext(SRC, ctx);
  return ctx.Indicators;
}

test("a fresh chart has Nexus and Volume, the fair value gaps on, the RSI pane and the S/R channels off", () => {
  const I = load();
  assert.deepStrictEqual([...I.added()], ["nexus", "volume"]);
  assert.strictEqual(I.shows("fvg"), true);
  assert.strictEqual(I.shows("rsi"), false);
  assert.strictEqual(I.shows("srchannel"), false);
});

test("a setting saved with the gaps hidden shows them again, once", () => {
  const I = load({ added: ["nexus", "volume"], values: { nexus: { fvg: false } }, v: 8 });
  assert.strictEqual(I.shows("fvg"), true);
});

test("a setting saved while Volume was off gets it back once, the other choices stay", () => {
  const I = load({ added: ["nexus"], values: { nexus: { ema: false } }, v: 7 });
  assert.deepStrictEqual([...I.added()], ["nexus", "volume"]);
  assert.strictEqual(I.shows("ema"), false);
});

test("Volume removed by the trader after that stays removed", () => {
  const I = load({ added: ["nexus"], values: {}, v: 9 });
  assert.deepStrictEqual([...I.added()], ["nexus"]);
});
