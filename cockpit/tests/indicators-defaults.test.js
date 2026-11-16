// The chart's indicators start without Volume (the trader, 2026-11-16: "I don't want to use volume anymore ... have them
// disabled by default"), and a setting saved before keeps the trader's other choices but loses Volume once. RSI stays off.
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

test("a fresh chart has Nexus only, no Volume, and the RSI pane off", () => {
  const I = load();
  assert.deepStrictEqual([...I.added()], ["nexus"]);
  assert.strictEqual(I.shows("rsi"), false);
});

test("a setting saved with Volume on loses it once, the other choices stay", () => {
  const I = load({ added: ["volume", "nexus"], values: { nexus: { ema: false } }, v: 6 });
  assert.deepStrictEqual([...I.added()], ["nexus"]);
  assert.strictEqual(I.shows("ema"), false);
});

test("Volume added again by the trader after the change stays", () => {
  const I = load({ added: ["nexus", "volume"], values: {}, v: 7 });
  assert.deepStrictEqual([...I.added()], ["nexus", "volume"]);
});
