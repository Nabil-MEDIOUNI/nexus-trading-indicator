// One condition from the search to Live (docs/simulator/plan-additions.md A8, a8-001): for one condition, the windows the
// search finds on a span, the plans the backtest plays on it, and the windows the live detector finds when that span is
// replayed minute by minute are the same, one for one, with the same entry, stop and target. Live sees each window at
// the minute its candle closes, never sooner. Two conditions: a session sweep, and a short on the 1H swing leg's fib
// levels read through the facts index (the review of 2026-11-25 asked for the new facts and for equality, not inclusion).
// Slow (a detector run a minute of two days, twice): node --test cockpit/tests/slow/one-condition.test.js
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
const R = require("../../tools/condition-reader.js");
const K = require("../../tools/rule-kit.js");
const X = require("../../tools/facts-index.js");
const TS = require("../../tools/trader-settings.js");

const MIN = 60000, DAY = 86400000;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-test-one-condition-"));
test.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch {} });

function oneForOne(world, coin, condition, a, b, index) {
  const warm = a - 2 * DAY; // each reader warm two days before the span, as the live detector reads
  const db = new DatabaseSync(world.file, { readOnly: true });
  try {
    // the search: its count, and its windows read the way it reads them (from the index when one is given)
    const counted = S.count({ history: world.file, index, setup: condition, markets: [coin], from: warm, to: b });
    assert.ok(counted.done);
    const c = X.candles(db, coin, warm, b), q = db.prepare("SELECT t, o, h, l, c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
    c.minutes = (x, z) => q.all(coin, x, Math.min(z, b));
    if (index) c.facts = X.load(index, coin, warm, b);
    const events = R.run(K.handle(c, b), condition, { from: warm, to: b, near: TS.nearOf() }).events;
    const all = events.filter((e) => e.kind === "forming" && !e.again);
    const plans = events.filter((e) => e.kind === "forming"); // a plan read again at a new day's first close too
    assert.strictEqual(counted.markets[coin].windows, all.length, "the count is these windows");
    const searched = all.filter((e) => e.t >= a);
    assert.ok(searched.length >= 2, `enough windows to mean something: ${searched.length}`);

    // the backtest: the scout over the same span forms the same plans, one for one
    const scout = SC.market(db, coin, condition, { from: warm, to: b, sets: 0 });
    assert.strictEqual(scout.formings, all.length, "the backtest forms exactly the search's plans");
    for (const tr of scout.trades) assert.ok(plans.some((e) => e.t === tr.formed && e.entry === tr.entry && e.stop === tr.stop), `the backtest's trade at ${new Date(tr.formed).toISOString()}`);

    // Live: the detector run at every minute, each run reading only what was closed by its minute
    // the system went live at the span's warm start: Live reads the condition from there, as the backtest does
    const setups = [{ setup: { key: "c1", name: "one condition", module: "cockpit/tools/condition-live.js", condition, since: warm }, mod: CL }];
    const firstSeen = new Map(), nearSeen = new Map();
    for (let now = a; now < b; now += MIN) {
      for (const tr of D.scan(coin, D.candlesOf(db, coin, now), now, now - MIN, setups)) {
        assert.ok(tr.orderAt <= now, "nothing from after the minute it is read at");
        if (tr.orderAt >= a && !firstSeen.has(tr.orderAt)) firstSeen.set(tr.orderAt, { now, tr });
        const nAt = tr.plan && tr.plan.nearAt;
        if (nAt && nAt >= a && !nearSeen.has(nAt)) nearSeen.set(nAt, now);
      }
    }
    // the near warning (autolab/questioner/forming.md, change 1): Live first sees each near of the backtest's reading at
    // the minute its candle closed, and sees no other
    const nears = events.filter((e) => e.kind === "near" && e.t >= a);
    assert.deepStrictEqual([...nearSeen.keys()].sort((x, y) => x - y), nears.map((e) => e.t), "Live's near warnings are the reader's");
    for (const [t, now] of nearSeen) assert.strictEqual(now, t, `the near of ${new Date(t).toISOString()} seen at its close`);
    for (const tr of scout.trades) { const n = events.find((e) => e.kind === "near" && e.plan === events.find((f) => f.kind === "forming" && f.t === tr.formed && f.entry === tr.entry)?.plan); assert.strictEqual(tr.nearAt ?? null, n ? n.t : null, "the backtest's trade carries the same near"); }
    assert.deepStrictEqual([...firstSeen.keys()].sort((x, y) => x - y), searched.map((e) => e.t), "Live's windows are the search's, one for one");
    for (const e of searched) {
      const { now, tr } = firstSeen.get(e.t);
      assert.strictEqual(now, e.t, `seen at the minute its candle closed, ${new Date(e.t).toISOString()}`);
      assert.deepStrictEqual([tr.entry, tr.stop, tr.target], [e.entry, e.stop, e.target], `the same levels at ${new Date(e.t).toISOString()}`);
    }
    // every trade of the backtest in the span is a filled trade in Live's last read, with its levels and fill minute
    const last = D.scan(coin, D.candlesOf(db, coin, b), b, b - MIN, setups);
    for (const tr of scout.trades.filter((x) => x.filled >= a)) {
      assert.ok(last.some((x) => x.live.state === "active" && x.live.order === (condition.entry.at === "close" ? undefined : "limit") && x.live.since === tr.filled && x.entry === tr.entry && x.stop === tr.stop), `Live holds the backtest's trade filled at ${new Date(tr.filled).toISOString()}`);
    }
    return searched.length;
  } finally {
    db.close();
  }
}

test("a session sweep: the search, the backtest and Live minute by minute, one for one", () => {
  const world = W.build({ size: "tiny", kind: "edge", seed: 4, dir });
  const condition = {
    side: "long", bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5] },
    steps: [{ checks: [{ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true }] }],
    entry: { at: "close" }, stop: { ref: { fact: "price" }, pct: -0.3 }, target: { r: 2 }, cancel: [],
  };
  oneForOne(world, world.markets[0], condition, Date.UTC(2026, 2, 17), Date.UTC(2026, 2, 19), null);
});

test("a short on the 1H swing leg's fib levels, read through the facts index, one for one", () => {
  const world = W.build({ size: "tiny", kind: "shapes", seed: 5, dir });
  const LEG = { tf: "1h", fact: "leg", kind: "swing", pivot: 10 };
  const condition = {
    side: "short", bind: { windows: ["Asia", "London", "Out1", "NYAM", "Out2", "NYPM", "Out3"], weekdays: [1, 2, 3, 4, 5, 6, 7] },
    steps: [{ checks: [{ ref: { ...LEG, field: "dir" }, is: -1 }] }],
    entry: { ref: LEG, fib: 0.5 }, stop: { ref: LEG, fib: 1.05 }, target: { ref: LEG, fib: -0.236 }, cancel: [],
  };
  // a planted 1H leg of the shapes world and the two days after its low
  const plant = world.shapes.find((p) => p.shape === 2 && p.coin === world.markets[0] && p.lowAt > world.from + 5 * DAY);
  const a = plant.lowAt - (plant.lowAt % DAY), b = a + 2 * DAY;
  const index = path.join(dir, "facts-index.sqlite");
  X.build({ history: world.file, out: index, markets: [plant.coin], from: a - 2 * DAY, to: b });
  oneForOne(world, plant.coin, condition, a, b, index);
});
