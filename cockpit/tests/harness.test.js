// The study harness (cockpit/research/lib/harness.js): the shared measures behave as the studies describe them, the splits are
// right, and the ledger refuses a study whose decision rules changed after it had results.
// Run: node --test cockpit/tests/harness.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const H = require("../research/lib/harness.js");

const c = (t, o, h, l, cl) => ({ time: t * 300000, open: o, high: h, low: l, close: cl });

test("continuation: the first of 1 unit with or 1 unit against; one candle touching both counts against", () => {
  assert.strictEqual(H.cont([c(0, 100, 100.5, 99.8, 100.2), c(1, 100.2, 101.1, 100, 101)], 0, 1, 1), true);
  assert.strictEqual(H.cont([c(0, 100, 100.5, 98.9, 99)], 0, 1, 1), false);
  assert.strictEqual(H.cont([c(0, 100, 101.2, 98.8, 100)], 0, 1, 1), false); // both in one candle
  assert.strictEqual(H.cont([c(0, 100, 100.4, 99.6, 100)], 0, 1, 1), null); // the data ends first
});

test("rejection: on the first touch, away before beyond the far edge; untouched within the horizon is reported as such", () => {
  const zone = [99, 99.5]; // a bullish zone below price
  const holds = [c(0, 100, 100.2, 99.8, 100), c(1, 100, 100, 99.4, 99.6), c(2, 99.6, 100.1, 99.5, 100)];
  assert.deepStrictEqual(H.rej(holds, 0, zone[0], zone[1], 1, 0.5, 3 * 300000), { touched: true, ok: true });
  const breaks = [c(0, 100, 100.2, 99.8, 100), c(1, 100, 100, 99.4, 99.6), c(2, 99.6, 99.6, 98.4, 98.5)];
  assert.deepStrictEqual(H.rej(breaks, 0, zone[0], zone[1], 1, 0.5, 3 * 300000), { touched: true, ok: false });
  assert.deepStrictEqual(H.rej([c(0, 100, 100.2, 99.8, 100)], 0, zone[0], zone[1], 1, 0.5, 300000), { touched: false });
});

test("splits: four yearly windows from 2022-07-01, two coin groups", () => {
  assert.strictEqual(H.windowOf(Date.UTC(2022, 6, 1)), 0);
  assert.strictEqual(H.windowOf(Date.UTC(2024, 0, 1)), 1);
  assert.strictEqual(H.windowOf(Date.UTC(2026, 5, 30)), 3);
  assert.strictEqual(H.groupOf("BTC"), "A");
  assert.strictEqual(H.groupOf("JTO"), "B");
});

test("the generator is the same every run, aggregation keeps UTC boundaries", () => {
  const a = H.rng(7), b = H.rng(7);
  assert.deepStrictEqual([a(), a(), a()], [b(), b(), b()]);
  const b5 = [c(11, 1, 2, 0.5, 1.5), c(12, 1.5, 3, 1, 2), c(13, 2, 2.5, 1.8, 2.2)]; // 00:55, 01:00, 01:05
  assert.deepStrictEqual(H.aggregate(b5, 60).map((x) => [x.time, x.open, x.high, x.low, x.close]), [[0, 1, 2, 0.5, 1.5], [3600000, 1.5, 3, 1, 2.2]]);
});

test("the ledger: rules fingerprinted before the run; changed rules after results refuse to run", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-ledger-")), led = path.join(dir, "ledger.json"), script = path.join(dir, "study.js");
  fs.writeFileSync(script, "// DECISION RULES, written before the first run:\n//  R1  a rule\nconst x = 1;\n");
  const r = H.register("demo", script, { source: "test" }, led);
  assert.strictEqual(r.rules, "// DECISION RULES, written before the first run:\n//  R1  a rule");
  H.record("demo", { verdict: "R1 passes" }, led);
  assert.ok(H.register("demo", script, {}, led)); // the same rules may run again
  H.record("demo", { verdict: "again" }, led);
  fs.writeFileSync(script, "// DECISION RULES, written before the first run:\n//  R1  a better rule\nconst x = 1;\n");
  assert.throws(() => H.register("demo", script, {}, led), /changed after results exist/);
  fs.writeFileSync(script, "const x = 1;\n");
  assert.throws(() => H.register("other", script, {}, led), /no DECISION RULES block/);
  fs.rmSync(dir, { recursive: true, force: true });
});
