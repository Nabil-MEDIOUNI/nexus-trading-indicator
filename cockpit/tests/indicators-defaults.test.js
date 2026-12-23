// The chart's indicators start with Nexus and Volume. The fair value gaps, the liquidity swings, the S/R channels and the RSI pane
// are off (the trader, 2026-12-23: "have these disabled by default for our entire platform"). A setting saved while Volume was off gets it back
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

const OFF = ["fvg", "liquidity", "srchannel", "rsi"], ON = ["swings", "breaks", "ema", "sessions", "levels", "equal", "table"];
test("a fresh chart has Nexus and Volume, the gaps, the liquidity swings, the S/R channels and the RSI pane off, the rest on", () => {
  const I = load();
  assert.deepStrictEqual([...I.added()], ["nexus", "volume"]);
  for (const k of OFF) assert.strictEqual(I.shows(k), false, k);
  for (const k of ON) assert.strictEqual(I.shows(k), true, k);
});

test("a setting saved before with the four on hides them, once, and his other choices stay", () => {
  const all = Object.fromEntries(OFF.map((k) => [k, true]));
  for (const v of [undefined, 3, 8, 9]) {
    const I = load({ added: ["nexus", "volume"], values: { nexus: { ...all, ema: false, liq_length: 20 } }, v });
    for (const k of OFF) assert.strictEqual(I.shows(k), false, `${k} from ${v}`);
    assert.strictEqual(I.shows("ema"), false);
    assert.strictEqual(I.values("liquidity").length, 20);
  }
});

test("one he switches on after that stays on, and Defaults puts it off", () => {
  const I = load({ added: ["nexus", "volume"], values: { nexus: { fvg: true } }, v: 10 });
  assert.strictEqual(I.shows("fvg"), true);
  I.reset("nexus");
  for (const k of OFF) assert.strictEqual(I.shows(k), false, k);
});

test("the chart's own starting layers say the same as the settings", () => {
  const src = fs.readFileSync(path.join(__dirname, "../web/nexus-chart.js"), "utf8"), I = load();
  const layers = vm.runInNewContext(`(${/const DEFAULT_LAYERS = (\{[^}]*\})/.exec(src)[1]})`);
  for (const k of OFF.concat(ON)) assert.strictEqual(layers[k], I.shows(k), k);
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
