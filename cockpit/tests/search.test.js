// The search (tools/search.js, docs/simulator/plan-additions.md A5): its count is the reader's own full run, with or
// without the facts index, its examples are windows of that count from as many markets as it can within the budget, and
// a count is kept by its fingerprint, stopped when asked, and never kept half done.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const W = require("../tools/test-world/markets.js");
const X = require("../tools/facts-index.js");
const S = require("../tools/search.js");
const K = require("../tools/rule-kit.js");
const R = require("../tools/condition-reader.js");

const DAY = 86400000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-search-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir, days: 90, markets: 4 });
const from = world.from + 3 * DAY, to = world.to;
const index = path.join(dir, "facts-index.sqlite");
X.build({ history: world.file, out: index, markets: world.markets, from, to });
// London takes the Asia low: a long at the close, its stop 0.3 percent under, its target 2R
const setup = {
  side: "long", bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5] },
  steps: [{ checks: [{ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true }] }],
  entry: { at: "close" }, stop: { ref: { fact: "price" }, pct: -0.3 }, target: { r: 2 }, cancel: [],
};
const ask = { history: world.file, index, setup, markets: world.markets, from, to };

// the reader's own full run of one market, without the index: what the backtest reads
function direct(coin) {
  const db = new DatabaseSync(world.file, { readOnly: true });
  const c = X.candles(db, coin, from, to), q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  c.minutes = (a, z) => q.all(coin, a, Math.min(z, to));
  const got = R.run(K.handle(c, to), setup, { from, to }).events.filter((e) => e.kind === "forming" && !e.again);
  db.close();
  return got;
}
const full = Object.fromEntries(world.markets.map((coin) => [coin, direct(coin)]));

test("the count is the reader's full run of each market, the facts index changing nothing", () => {
  const got = S.count({ ...ask, index: null });
  for (const coin of world.markets) assert.strictEqual(got.markets[coin].windows, full[coin].length, coin);
  assert.ok(got.windows > 20, `enough windows to mean something: ${got.windows}`);
  assert.strictEqual(S.count({ ...ask, index: path.join(dir, "fresh-index.sqlite") }).windows, got.windows, "with an empty index the same");
  const withIndex = S.count(ask);
  assert.deepStrictEqual(withIndex.markets, got.markets, "with the facts index the same");
});

test("examples come soon, from different markets, and each is a window of the full count", () => {
  const t0 = performance.now();
  const ex = S.examples({ ...ask, n: 4, seed: 7 });
  assert.ok(performance.now() - t0 < 5000, "within 5 seconds");
  assert.strictEqual(ex.length, 4);
  assert.strictEqual(new Set(ex.map((e) => e.coin)).size, 4, "four markets");
  for (const e of ex) assert.ok(full[e.coin].some((w) => w.t === e.t && w.entry === e.entry), `${e.coin} ${new Date(e.t).toISOString()} is a window of the full count`);
  assert.deepStrictEqual(S.examples({ ...ask, n: 4, seed: 7 }), ex, "the same seed, the same examples");
});

test("a count is kept by its fingerprint, a stopped one is not kept, and progress comes market by market", () => {
  const steps = [];
  const other = { ...ask, setup: { ...setup, stop: { ref: { fact: "price" }, pct: -0.4 } } };
  const stopped = S.count({ ...other, onProgress: (p) => steps.push(p.done), stopped: () => steps.length >= 2 });
  assert.strictEqual(stopped.done, false, "stopped after two markets");
  assert.deepStrictEqual(steps, [1, 2]);
  const whole = S.count({ ...other, onProgress: (p) => steps.push(p.done) });
  assert.strictEqual(whole.done, true);
  assert.notStrictEqual(whole.kept, true, "the stopped count was not kept, this one was counted");
  const again = S.count({ ...other, onProgress: () => assert.fail("a kept count is not counted again") });
  assert.strictEqual(again.kept, true);
  assert.strictEqual(again.windows, whole.windows);
  assert.notStrictEqual(S.fingerprint(other.setup, world.markets, from, to), S.fingerprint(setup, world.markets, from, to));
});

test("the count's fingerprint names the code it ran: a change in the reader, the kit or the facts is another count", () => {
  const before = S.codeHash();
  for (const f of S.CODE_FILES) {
    const file = path.join(__dirname, "..", "tools", f), keep = fs.readFileSync(file, "utf8");
    try {
      fs.writeFileSync(file, `${keep}\n// a change\n`);
      assert.notStrictEqual(S.codeHash(), before, f);
    } finally {
      fs.writeFileSync(file, keep);
    }
  }
  assert.strictEqual(S.codeHash(), before, "every file back as it was");
});
