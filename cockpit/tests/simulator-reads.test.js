// Level 1's readings in words (web/simulator-reads.js, docs/simulator-level1-plan.md step 4): each unit of the entry read
// (engine/entry-state.js) as one plain sentence, prices as percent from the day's open (the scaled candles read 100 there),
// never a dash or a semicolon. Run: node --test cockpit/tests/simulator-reads.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const R = require(path.join(__dirname, "..", "web", "simulator-reads.js"));

const FRAME = {
  swing: { bias: "up", last: [{ label: "HL", price: 99.6 }, { label: "HH", price: 100.8 }] },
  internal: { state: "down", lastBreak: { kind: "CHoCH", dir: "down", level: 100.35 } },
  ema: { state: "up", fast: 100.2, slow: 100.05 },
  fvg: { inside: null, above: { dir: "bearish", lo: 100.5, hi: 100.62 }, below: { dir: "bullish", lo: 99.7, hi: 99.82 } },
  liquidity: { above: { price: 101.1 }, below: { price: 99.4 }, swept: [{ price: 100.9 }] },
  volume: { lastVsAverage: 1.42 },
};

test("each unit reads as one plain sentence, prices from the open in percent", () => {
  const pct = R.percent;
  assert.strictEqual(R.words("structure", FRAME, "15m", pct), "15m structure is up. Its last pivots: a higher low at -0.40%, then a higher high at +0.80%.");
  assert.strictEqual(R.words("choch_bos", FRAME, "15m", pct), "15m internal structure is down. Its last break: a CHoCH down at +0.35%.");
  assert.strictEqual(R.words("ema", FRAME, "15m", pct, 100.4), "15m EMA channel: the fast line is above the slow one, and price is above both.");
  assert.strictEqual(R.words("fvg", FRAME, "15m", pct), "15m gaps: price is in none. The nearest above is bearish, +0.50% to +0.62%. The nearest below is bullish, -0.30% to -0.18%.");
  assert.strictEqual(R.words("liquidity", FRAME, "15m", pct), "15m liquidity: untaken above at +1.10%, untaken below at -0.60%. Swept so far: 1.");
  assert.strictEqual(R.words("volume", FRAME, "15m", pct), "15m volume: the last candle holds 1.42 times the average of the 20 before it.");
});

test("what is not there is said, never a blank or an undefined", () => {
  const empty = { swing: { bias: "mixed", last: [] }, internal: { state: "mixed", lastBreak: null }, ema: { state: "mixed" }, fvg: { inside: null, above: null, below: null }, liquidity: { above: null, below: null, swept: [] }, volume: { lastVsAverage: null } };
  for (const u of R.UNITS) {
    const w = R.words(u, empty, "1h", R.percent);
    assert.ok(w.length > 10 && !/undefined|null|NaN/.test(w), `${u}: ${w}`);
  }
  assert.strictEqual(R.words("structure", null, "1h", R.percent), "1h holds too few closed candles yet to read.");
});

test("no dash used as punctuation and no semicolon in any reading", () => {
  for (const u of R.UNITS) {
    const w = R.words(u, FRAME, "4h", R.percent);
    assert.ok(!/[‒-―;]|\s-\s/.test(w), `${u}: ${w}`);
  }
  assert.strictEqual(R.percent(100), "0.00%");
  assert.strictEqual(R.percent(99.99), "-0.01%"); // a small move below the open keeps its sign
});

test("the EMA channel says the stack of its lines and where price is, from the lines themselves (a fresh review, 2026-11-21)", () => {
  // the engine's state is up only with the fast line over the slow one AND price over both: its 0 holds every other case
  const f = (fast, slow) => ({ ema: { state: "mixed", fast, slow } });
  assert.strictEqual(R.words("ema", f(100.2, 100.05), "1h", R.percent, 99.9), "1h EMA channel: the fast line is above the slow one, and price is below both.");
  assert.strictEqual(R.words("ema", f(100.2, 100.05), "1h", R.percent, 100.1), "1h EMA channel: the fast line is above the slow one, and price is inside the channel.");
  assert.strictEqual(R.words("ema", f(99.8, 100.0), "1h", R.percent, 99.5), "1h EMA channel: the fast line is below the slow one, and price is below both.");
  assert.strictEqual(R.words("ema", f(100, 100), "1h", R.percent, 100.3), "1h EMA channel: the two lines meet, and price is above both.");
  assert.strictEqual(R.words("ema", { ema: { state: "mixed", fast: null, slow: null } }, "1h", R.percent, 100), "1h EMA channel: too few candles for its lines yet.");
});


test("the page and the server name the same units of level 1, in the same order", () => {
  const fs = require("fs");
  const py = fs.readFileSync(path.join(__dirname, "..", "server", "simulator_rounds.py"), "utf8");
  const m = py.match(/UNITS = \(([^)]*)\)/);
  assert.ok(m, "simulator_rounds.UNITS");
  assert.deepStrictEqual(m[1].split(",").map((x) => x.trim().replace(/"/g, "")).filter(Boolean), R.UNITS);
});
