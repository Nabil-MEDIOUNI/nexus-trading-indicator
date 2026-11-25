// Every route of the tools refuses what lies outside the part it was given (PLAN.md Chapter 2): the search's count keeps
// only windows of its part, its examples come from Study only, the backtest keeps only trades that form and close in its
// part, and a span given to a route that leaves its part is refused with the first day outside it. On a test world with a
// split of its own (the trader's split is for his history).
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const W = require("../tools/test-world/markets.js");
const H = require("../tools/history-split.js");
const S = require("../tools/search.js");
const SC = require("../tools/scout.js");

const DAY = 86400000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-split-routes-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir, days: 90, markets: 2 });
// the world's own split: its weeks from 2 March, its Exam May, its Forward after 25 May
const split = H.build({ seed: 7, from: Date.UTC(2026, 2, 2), examFrom: Date.UTC(2026, 4, 1), examTo: Date.UTC(2026, 4, 24), buildDay: Date.UTC(2026, 4, 24) });
const setup = {
  side: "long", bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5] },
  steps: [{ checks: [{ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true }] }],
  entry: { at: "close" }, stop: { ref: { fact: "price" }, pct: -0.3 }, target: { r: 2 }, cancel: [],
};
const ask = { history: world.file, index: null, setup, markets: world.markets, from: Date.UTC(2026, 2, 2), to: world.to, split };

test("the count keeps only the windows of its part, and the parts add up to the whole", () => {
  const all = S.count(ask).windows;
  const by = Object.fromEntries(["study", "check", "exam", "forward"].map((part) => [part, S.count({ ...ask, part }).windows]));
  assert.ok(by.study > 0 && by.check > 0 && by.exam > 0, JSON.stringify(by));
  assert.ok(by.study + by.check + by.exam + by.forward <= all, "no window is in two parts");
  const held = S.count({ ...ask, part: "check", hold: 3 * DAY }).windows;
  assert.ok(held < by.check, `a hold of three days drops the windows that would cross into another part: ${held} of ${by.check}`);
  assert.throws(() => S.count({ ...ask, part: "nowhere" }), /not a part/);
});

test("examples come from Study only", () => {
  assert.throws(() => S.examples({ ...ask, part: "check" }), /Study only/);
  assert.throws(() => S.examples({ ...ask, part: "exam" }), /Study only/);
  const ex = S.examples({ ...ask, part: "study", n: 4, seed: 3 });
  assert.ok(ex.length > 0);
  for (const e of ex) assert.strictEqual(H.partOf(e.t, split), "study", new Date(e.t).toISOString());
});

test("the backtest keeps only trades that form and close in its part", () => {
  const db = new DatabaseSync(world.file, { readOnly: true });
  try {
    for (const coin of world.markets) {
      const got = SC.market(db, coin, setup, { from: ask.from, to: world.to, sets: 0, part: "check", split });
      assert.ok(got.trades.length > 0, coin);
      for (const tr of got.trades) {
        assert.strictEqual(H.partOf(tr.formed, split), "check");
        assert.strictEqual(H.partOf(tr.at || tr.filled, split), "check", "closed in Check too");
      }
    }
  } finally {
    db.close();
  }
});

test("a span given to a route that leaves its part is refused, with the first day outside it", () => {
  const exam = Date.UTC(2026, 4, 4);
  assert.throws(() => H.refuseOutside("study", exam, exam + DAY, split), /2026-05-04 is not in study \(it is exam\)/);
  assert.throws(() => H.refuseOutside("exam", Date.UTC(2026, 4, 30), Date.UTC(2026, 4, 31), split), /not in exam \(it is forward\)/);
  H.refuseOutside("exam", exam, exam + 3 * DAY, split);
});
