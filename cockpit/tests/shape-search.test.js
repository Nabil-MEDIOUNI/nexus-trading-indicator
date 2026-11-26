// Charts that look like this one (plan-additions A10, a10-001): the shape search returns charts from Study only, never
// uses a candle after the cursor, and gives the same list twice. Run: node --test cockpit/tests/shape-search.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const W = require("../tools/test-world/markets.js");
const H = require("../tools/history-split.js");
const SS = require("../tools/shape-search.js");

const DAY = 86400000, WEEK = 7 * DAY;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-shapes-search-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir, days: 90, markets: 3 });
// a split of its own: whole weeks Study and Check by turns, from the world's first Monday
const monday = world.from - ((new Date(world.from).getUTCDay() + 6) % 7) * DAY;
const weeks = []; for (let w = monday; w < world.to + WEEK; w += WEEK) weeks.push(new Date(w).toISOString().slice(0, 10));
const split = { seed: 1, from: weeks[0], exam: { from: "2030-01-07", to: "2030-07-01" }, buildDay: "2030-07-01", forwardFrom: "2030-07-02", weeks: { study: weeks.filter((_, i) => i % 2 === 0), check: weeks.filter((_, i) => i % 2 === 1) } };
const at = world.from + 45 * DAY + 10 * 3600000; // a cursor in the middle of the world
const ask = (db) => SS.shapes({ db, coin: world.markets[0], at, markets: world.markets, from: world.from, to: world.to, k: 12, split });

test("the shape search: the same list twice, Study only, never the shape itself", () => {
  const db = new DatabaseSync(world.file, { readOnly: true });
  try {
    const a = ask(db), b = ask(db);
    assert.deepStrictEqual(a, b, "the same list twice");
    assert.strictEqual(a.matches.length, 12);
    for (const m of a.matches) {
      assert.ok(H.inPart("study", m.from, m.to - m.from, split), `${m.coin} ${new Date(m.from).toISOString()}: a window of Study`);
      if (m.coin === a.query.coin) assert.ok(m.to <= a.query.from || m.from >= a.query.to, "never the shape itself");
    }
    for (let i = 1; i < a.matches.length; i++) assert.ok(a.matches[i - 1].distance <= a.matches[i].distance, "the closest first");
    assert.ok(a.query.to <= at, "the shape ends at or before the cursor");
  } finally {
    db.close();
  }
});

test("the shape search never uses a candle after the cursor: those candles changed, the shape is the same", () => {
  // a copy of the history whose candles after the cursor are all moved: the shape, read before the cursor, cannot change
  const copy = path.join(dir, "moved.sqlite");
  fs.copyFileSync(world.file, copy);
  const db = new DatabaseSync(copy);
  db.prepare("UPDATE agg SET o = o * 3, h = h * 3, l = l * 3, c = c * 3 WHERE pair = ? AND t >= ?").run(world.markets[0], at); // every candle that opens at or after the cursor
  db.prepare("UPDATE m1 SET o = o * 3, h = h * 3, l = l * 3, c = c * 3 WHERE pair = ? AND t >= ?").run(world.markets[0], at);
  const orig = new DatabaseSync(world.file, { readOnly: true });
  try {
    const before = ask(orig), after = SS.shapes({ db, coin: world.markets[0], at, markets: [world.markets[1], world.markets[2]], from: world.from, to: world.to, k: 12, split });
    const same = SS.shapes({ db: orig, coin: world.markets[0], at, markets: [world.markets[1], world.markets[2]], from: world.from, to: world.to, k: 12, split });
    assert.deepStrictEqual(after, same, "the shape and its matches on the other markets are the same: nothing after the cursor was read");
    assert.ok(before.matches.length > 0);
  } finally {
    db.close(); orig.close();
  }
});
