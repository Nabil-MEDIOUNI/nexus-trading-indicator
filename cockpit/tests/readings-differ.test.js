// Two readings of his words (UPDATE-1.md Chapter 16, stress test Two readings c16-s08): the cases they disagree on. Each
// case is a day of Study on a market where the reading it names opens a window and the other opens none, a few each way,
// never a day he saw. Checked against each reading's own windows.
// Run: node --test cockpit/tests/readings-differ.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const W = require("../tools/test-world/markets.js");
const S = require("../tools/search.js");
const K = require("../tools/rule-kit.js");

const DAY = 86400000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-differ-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir, days: 90, markets: 4 });
const B = { windows: ["London"], weekdays: [1, 2, 3, 4, 5, 6, 7] };
const swept = (side) => ({ bind: B, steps: [{ checks: [{ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side } }, exists: true }] }] });
const dateOf = (t) => new Date(K.berlin(t).day * DAY).toISOString().slice(0, 10);

test("each case is a day one reading opens and the other does not, a few each way, never a seen day", () => {
  const ideas = [swept("low"), swept("high")], from = world.from + 3 * DAY, to = world.to;
  const first = S.readingsDiffer({ history: world.file, ideas, markets: world.markets, from, to, budgetMs: 60000 });
  const seen = [first.cases[0].date];
  const got = S.readingsDiffer({ history: world.file, ideas, markets: world.markets, from, to, budgetMs: 60000, excludeDates: seen });
  assert.ok(got.cases.filter((x) => x.opens === 0).length === 3 && got.cases.filter((x) => x.opens === 1).length === 3, JSON.stringify(got.cases));
  const db = S.openHistory(world.file);
  try {
    for (const x of got.cases) {
      assert.ok(!seen.includes(x.date), "never a day he saw");
      const day = (k) => S.ideaWindows(db, null, x.coin, ideas[k], from, to).filter((w) => dateOf(w.t) === x.date);
      assert.ok(day(x.opens).some((w) => w.t === x.t), `${x.coin} ${x.date}: reading ${x.opens + 1} opens at the case's moment`);
      assert.strictEqual(day(1 - x.opens).length, 0, `${x.coin} ${x.date}: the other reading opens nothing that day`);
    }
  } finally {
    db.close();
  }
});
