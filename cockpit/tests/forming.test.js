// Forming setups: seen while the trigger candle is open, with the prices they will have when it closes.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const W = require("../tools/watcher.js");
const F = require("../engine/forming.js");

const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "live-latency-jto-2026-09-26.json"), "utf8"));
const MS = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 };
const toBars = (rows) => rows.map((k) => ({ time: k[0], open: k[1], high: k[2], low: k[3], close: k[4], volume: k[5] }));
const all = Object.fromEntries(Object.entries(fx.data).map(([k, v]) => [k, toBars(v)]));
const { S } = W.loadEngine();

// what is closed at a moment, and the candle that is open then (the fixture's own candle stands in for "its price right now")
function stateAt(now) {
  const closed = {}, open = {};
  for (const k of Object.keys(all)) {
    closed[k] = all[k].filter((b) => b.time + MS[k] <= now);
    if (k === "m5" || k === "m15") open[k] = all[k].find((b) => b.time <= now && b.time + MS[k] > now) || null;
  }
  return { closed, open };
}

test("a break in progress is seen on the forming candle and not before it has broken anything", () => {
  const { closed, open } = stateAt(fx.entryAt - 60000); // one minute before the 5m trigger candle closes
  assert.strictEqual(open.m5.time, fx.entryAt - 300000);
  const seen = F.breaking(closed, open);
  assert.ok(seen.some((b) => b.tf === "m5" && b.dir === fx.setup.dir), "the 5m break is not in progress");
  // a quiet candle earlier in the killzone has no break
  const quiet = stateAt(Date.UTC(2026, 8, 26, 19, 0) + 60000);
  assert.deepStrictEqual(F.breaking(quiet.closed, quiet.open).filter((b) => b.tf === "m5" && b.dir === fx.setup.dir && b.level === seen[0].level), []);
});

test("the setup is previewed as forming, with the same prices it has once confirmed", () => {
  const { closed, open } = stateAt(fx.entryAt - 60000);
  const forming = F.previewSetups(S, closed, open, S.liveStyles());
  const f = forming.find((s) => s.key === fx.key);
  assert.ok(f, "the setup is not previewed");
  assert.strictEqual(f.forming, true);
  assert.strictEqual(f.confirmsAt, fx.entryAt);
  assert.strictEqual(f.formingTf, "5m");
  assert.strictEqual(f.dir, fx.setup.dir);
  // the price so far is the candle's own close here (the fixture candle is final), so the plan is exactly the confirmed one
  assert.ok(Math.abs(f.entry - fx.setup.entry) < 1e-9);
  assert.ok(Math.abs(f.stop - fx.setup.stop) < 1e-9 && Math.abs(f.target - fx.setup.target) < 1e-9);
});

test("a forming setup is not confirmed: a candle that closes without the break leaves nothing", () => {
  const { closed, open } = stateAt(fx.entryAt - 60000);
  const calm = Object.assign({}, open.m5, { high: open.m5.open, low: open.m5.open, close: open.m5.open }); // the same candle, but price stayed at the open
  const forming = F.previewSetups(S, closed, { m5: calm, m15: open.m15 }, S.liveStyles());
  assert.strictEqual(forming.some((s) => s.key === fx.key), false);
});

test("nothing forms when there is no forming candle or it is not newer than the closed ones", () => {
  const { closed } = stateAt(fx.entryAt - 60000);
  assert.deepStrictEqual(F.previewSetups(S, closed, {}, S.liveStyles()), []);
  assert.deepStrictEqual(F.breaking(closed, { m5: closed.m5[closed.m5.length - 1] }), []);
});
