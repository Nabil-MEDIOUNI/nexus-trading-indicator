// The facts index of the search (tools/facts-index.js, docs/simulator/plan-additions.md A5): the kit reads the same facts
// from it as from the live engine, at 1,000 random moments, without working them out again. It is built read only from a
// history, and an index made by another engine is not used.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");
const W = require("../tools/test-world/markets.js");
const X = require("../tools/facts-index.js");
const K = require("../tools/rule-kit.js");
const ME = require("../engine/map-events.js");

const DAY = 86400000, MIN = 60000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-facts-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "edge", seed: 21, dir });
const from = world.from + 10 * DAY, to = world.to;
const out = path.join(dir, "facts-index.sqlite");
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const before = sha(world.file);
X.build({ history: world.file, out, markets: world.markets, from, to });

const live = (coin) => { const db = new DatabaseSync(world.file, { readOnly: true }); const c = X.candles(db, coin, from, to); db.close(); return c; };

test("the kit reads the same chart from the index as from the live engine, at 1,000 random moments", () => {
  let n = 0;
  for (const coin of world.markets) {
    const a = live(coin), b = { ...live(coin), facts: X.load(out, coin, from, to) };
    assert.ok(b.facts, "the index is there");
    for (let k = 0; k < 500; k++) {
      const t = from + Math.floor((((k * 2654435761) >>> 0) % 1e6) / 1e6 * (to - from) / (5 * MIN)) * 5 * MIN;
      assert.deepStrictEqual(K.at(K.handle(b, t), t), K.at(K.handle(a, t), t), `${coin} at ${new Date(t).toISOString()}`);
      n++;
    }
  }
  assert.strictEqual(n, 1000);
});

test("reading from the index never works the facts out again", () => {
  const real = ME.events;
  ME.events = () => { throw new Error("worked out again"); };
  try {
    const coin = world.markets[0], b = { ...live(coin), facts: X.load(out, coin, from, to) };
    const t = to - DAY;
    assert.ok(K.at(K.handle(b, t), t).tf["5m"], "the chart is read");
  } finally {
    ME.events = real;
  }
});

test("an index made by another engine or for another span is not used", () => {
  const copy = path.join(dir, "other-engine.sqlite");
  fs.copyFileSync(out, copy);
  const db = new DatabaseSync(copy);
  db.exec("UPDATE facts SET engine='another'");
  db.close();
  assert.strictEqual(X.load(copy, world.markets[0], from, to), null);
  assert.strictEqual(X.load(out, world.markets[0], from + DAY, to), null, "another span");
  assert.strictEqual(X.load(path.join(dir, "none.sqlite"), world.markets[0], from, to), null, "no index yet");
});

test("the history is read only: building the index leaves it as it was", () => {
  assert.strictEqual(sha(world.file), before);
});
