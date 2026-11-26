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

// c16-l2, no candle after the trigger is ever shown for an example: a case sends the page its market, its moment, its kind
// and the check a near miss failed, never a price. Its chart opens cut at that moment (simulator-view.js, `cut=1`, held by
// tests/test_candle_cut.py and e2e/simulator-life.spec.js). Each one the idea fired on is found from the data up to it.
test("an example holds no price, and is found again when the data ends at its trigger", () => {
  const idea = IDEAS["London takes the Asia low"];
  const got = S.ideaExamples({ history: world.file, idea, markets: world.markets, from: world.from + 3 * DAY, to: world.to, budgetMs: 60000 });
  const cases = [...got.clear, ...got.near, ...got.edge];
  assert.ok(got.clear.length + got.edge.length >= 3, `${cases.length} examples`);
  const db = S.openHistory(world.file);
  try {
    for (const x of cases) {
      for (const k of Object.keys(x)) assert.ok(["coin", "t", "kind", "date", "failed", "step", "check"].includes(k), `an example says only where and when: ${k}`);
      assert.strictEqual(x.t % 60000, 0, "a whole minute: the chart's cut is the trigger itself");
      if (x.kind === "near") continue;
      const cut = S.ideaWindows(db, null, x.coin, idea, x.t - 10 * DAY, x.t + 1).map((w) => w.t);
      assert.ok(cut.includes(x.t), `${x.coin} at ${new Date(x.t).toISOString()}: found from the data up to it`);
    }
  } finally {
    db.close();
  }
});

// c16-l5, facts never read Check or Exam outcomes: on a split of Study and Check weeks in turn and an Exam at the world's
// end, every minute the count reads (Paths' cases to their last minute, the three comparisons, the plain trades and the
// facts' windows) is a Study minute
test("facts never read Check or Exam: every minute the count reads is Study", () => {
  const H = require("../tools/history-split.js");
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const first = world.from - ((new Date(world.from).getUTCDay() + 6) % 7) * DAY, examFrom = world.to - 28 * DAY - ((new Date(world.to - 28 * DAY).getUTCDay() + 6) % 7) * DAY;
  const weeks = { study: [], check: [] };
  for (let w = first, k = 0; w < examFrom; w += 7 * DAY, k++) weeks[k % 2 ? "check" : "study"].push(iso(w));
  const split = { seed: 1, from: iso(first), exam: { from: iso(examFrom), to: iso(world.to + 7 * DAY) }, buildDay: iso(world.to + 7 * DAY), forwardFrom: iso(world.to + 8 * DAY), weeks };
  const study = (t) => H.partOf(t, split) === "study";
  const idea = { ...IDEAS["London takes the Asia low"], side: "long" };
  const db = S.openHistory(world.file);
  try {
    const windows = Object.fromEntries(world.markets.map((m) => [m, S.ideaWindows(db, null, m, idea, world.from + 3 * DAY, world.to)]));
    assert.ok(Object.values(windows).flat().some((w) => !study(w.t)), "the idea fires in Check and Exam too: the guard has work to do");
    const mine = S.ideaPaths({ db, idea, markets: world.markets, windows, split });
    const comp = S.ideaComparisons({ db, idea, markets: world.markets, windows, split, paths: mine });
    const plain = S.plainTrades({ db, idea, markets: world.markets, windows, split, paths: mine });
    assert.ok(mine._cases.length > 10 && comp._normal.length > 10, `${mine._cases.length} cases, ${comp._normal.length} normal`);
    for (const c of [...mine._cases, ...comp._normal, ...comp._move, ...(comp._level || [])]) {
      assert.ok(study(c.t), `a case at ${new Date(c.t).toISOString()} is Study`);
      assert.ok(study(c.path[c.path.length - 1].t), `its last minute ${new Date(c.path[c.path.length - 1].t).toISOString()} is Study`);
    }
    for (const x of plain.trades) assert.ok(study(x.entry && x.entry.t != null ? x.entry.t : x.t), "a plain trade is entered in Study");
    const facts = S.ideaFacts({ db, idea, markets: world.markets, from: world.from + 3 * DAY, to: world.to, windows, split });
    assert.ok(facts.windows && facts.baseline, "the facts are measured");
  } finally {
    db.close();
  }
});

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
