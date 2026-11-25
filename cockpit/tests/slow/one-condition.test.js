// One condition from the search to Live (docs/simulator/plan-additions.md A8, a8-001): for one condition, the windows the
// search finds on a span, the plans the backtest plays on it, and the windows the live detector finds when that span is
// replayed minute by minute are the same, one for one. Live sees each window at the minute its candle closes, never
// sooner. Slow (a detector run a minute of two days): node --test cockpit/tests/slow/one-condition.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const W = require("../../tools/test-world/markets.js");
const S = require("../../tools/search.js");
const SC = require("../../tools/scout.js");
const D = require("../../tools/detect-live.js");
const CL = require("../../tools/condition-live.js");

const MIN = 60000, DAY = 86400000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-one-condition-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });

// London takes the Asia low: a long at the close, its stop 0.3 percent under, its target 2R
const condition = {
  side: "long", bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5] },
  steps: [{ checks: [{ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true }] }],
  entry: { at: "close" }, stop: { ref: { fact: "price" }, pct: -0.3 }, target: { r: 2 }, cancel: [],
};

test("the search, the backtest and Live minute by minute find the same windows, one for one", () => {
  const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir });
  const coin = world.markets[0];
  // two working days in the middle of the world, each reader warm two days before them, as the live detector reads
  const a = Date.UTC(2026, 2, 17), b = Date.UTC(2026, 2, 19), warm = a - 2 * DAY;

  const searched = [];
  const db = new DatabaseSync(world.file, { readOnly: true });
  try {
    // the search's windows: its count is the reader's full run, the windows read the same way it reads them
    const got = S.count({ history: world.file, index: null, setup: condition, markets: [coin], from: warm, to: b });
    assert.ok(got.done);
    const run = require("../../tools/condition-reader.js").run;
    const K = require("../../tools/rule-kit.js"), X = require("../../tools/facts-index.js");
    const c = X.candles(db, coin, warm, b), q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
    c.minutes = (x, z) => q.all(coin, x, Math.min(z, b));
    for (const e of run(K.handle(c, b), condition, { from: warm, to: b }).events) if (e.kind === "forming" && !e.again && e.t >= a) searched.push(e.t);
    assert.ok(searched.length >= 3, `enough windows to mean something: ${searched.length}`);

    // the backtest's plans: the scout over the same span
    const scout = SC.market(db, coin, condition, { from: warm, to: b, sets: 0 });
    const tested = scout.trades.map((x) => x.formed).filter((t) => t >= a);
    for (const t of tested) assert.ok(searched.includes(t), `the backtest's plan at ${new Date(t).toISOString()} is a window of the search`);

    // Live: the detector run at every minute of the span, each run reading only what was closed by its minute
    const setups = [{ setup: { key: "c1", name: "London takes the Asia low", module: "cockpit/tools/condition-live.js", condition }, mod: CL }];
    const firstSeen = new Map();
    for (let now = a; now < b; now += MIN) {
      for (const tr of D.scan(coin, D.candlesOf(db, coin, now), now, now - MIN, setups)) {
        assert.ok(tr.orderAt <= now, "nothing from after the minute it is read at");
        if (tr.orderAt >= a && !firstSeen.has(tr.orderAt)) firstSeen.set(tr.orderAt, now);
      }
    }
    assert.deepStrictEqual([...firstSeen.keys()].sort((x, y) => x - y), searched, "Live's windows are the search's, one for one");
    for (const [t, seenAt] of firstSeen) assert.strictEqual(seenAt, t, `seen at the minute its candle closed, ${new Date(t).toISOString()}`);
  } finally {
    db.close();
  }
});
