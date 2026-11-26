// No lookahead in a search (UPDATE-1.md Chapter 16, stress test "Lookahead" c16-s11 and its law c16-l1): a search finds the
// same cases when the data is cut at each case's trigger. On the test world of Chapter 15: for a sample of an idea's
// windows, the same search on the data that ends at that window's trigger finds the same windows up to it, its own too.
// Run: node --test cockpit/tests/idea-lookahead.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const W = require("../tools/test-world/markets.js");
const S = require("../tools/search.js");

const DAY = 86400000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-lookahead-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });
const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir, days: 90, markets: 4 });
const TAKEN = { ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true };
const UP = { ref: { tf: "1h", fact: "swingBias" }, is: 1 };
const IDEAS = {
  "London takes the Asia low": { bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5, 6, 7] }, steps: [{ checks: [TAKEN] }] },
  "then the 1H swing is up": { bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5, 6, 7] }, steps: [{ checks: [TAKEN] }, { checks: [UP] }] },
};

for (const [name, idea] of Object.entries(IDEAS)) {
  test(`${name}: the same windows when the data ends at each trigger`, () => {
    const db = S.openHistory(world.file);
    try {
      const from = world.from + 3 * DAY, to = world.to;
      const all = world.markets.flatMap((m) => S.ideaWindows(db, null, m, idea, from, to).map((w) => ({ coin: m, t: w.t })));
      assert.ok(all.length >= 12, `${all.length} windows to sample from`);
      const step = Math.floor(all.length / 12);
      for (let k = 0; k < 12; k++) {
        const w = all[k * step], start = w.t - 10 * DAY;
        const full = S.ideaWindows(db, null, w.coin, idea, start, to).filter((x) => x.t <= w.t).map((x) => x.t);
        const cut = S.ideaWindows(db, null, w.coin, idea, start, w.t + 1).map((x) => x.t);
        assert.deepStrictEqual(cut, full, `${w.coin} at ${new Date(w.t).toISOString()}: what the data up to the trigger finds`);
        assert.ok(cut.includes(w.t), "the window itself is found when the data ends at its trigger");
      }
    } finally {
      db.close();
    }
  });
}
