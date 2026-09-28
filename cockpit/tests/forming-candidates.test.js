// Provisional candidates previewed while their trigger candle is still open (engine/forming.js previewCandidates), on a real
// labelled Binance BTC slice (the same fixture candidates.test.js uses). A trigger-close candidate (the live London and NY AM
// ones) shows the plan it will confirm with if the forming candle closes as it stands; a limit-entry candidate (NY PM) is left
// to its own waiting-order preview, since it has no result the instant its trigger closes.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const CA = require("../engine/candidates.js");
const CR = require("../engine/candidate-runner.js");
const F = require("../engine/forming.js");
const FX = require("./fixtures/binance-btc-2024-02.json");

const load = () => Object.fromEntries(Object.entries(FX.data).map(([k, v]) => [k, v.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }))]));
const b07 = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "research", "plans", "batch-07.json"), "utf8"));
const specOf = (id) => b07.specs.find((s) => s.specId === id);
const LONDON = { specId: "b07-london-h4-choch-h1-c-pd-s", spec: specOf("b07-london-h4-choch-h1-c-pd-s"), live: true };
const NYPM_LIMIT = { specId: "b04-nypm-ema-pullback-f50-leg", spec: JSON.parse(fs.readFileSync(path.join(__dirname, "..", "research", "plans", "batch-04.json"), "utf8")).specs.find((s) => s.specId === "b04-nypm-ema-pullback-f50-leg"), live: true };
const M5 = 300000;

// The real event this fixture is known to produce (found once by scanning the fixture; frozen here as a fact about the data).
const KNOWN = { symbol: "BTC", confirmedAt: 1708499100000, triggerTf: "m5" };

function stateAt(data, now) {
  const closed = {}, open = {};
  for (const k of Object.keys(data)) {
    closed[k] = data[k].filter((b) => b.time + (k === "m15" ? 900000 : k === "h1" ? 3600000 : k === "h4" ? 14400000 : k === "d" ? 86400000 : k === "w" ? 604800000 : M5) <= now);
    if (k === "m5" || k === "m15") { const ms = k === "m5" ? M5 : 900000; open[k] = data[k].find((b) => b.time <= now && b.time + ms > now) || null; }
  }
  return { closed, open };
}

test("a trigger-close candidate is previewed forming, with the plan it will confirm with", () => {
  const data = load();
  const { closed, open } = stateAt(data, KNOWN.confirmedAt - 60000); // one minute before the trigger candle closes
  assert.strictEqual(open.m5.time, KNOWN.confirmedAt - M5);
  const rows = F.previewCandidates(CA, CR, [LONDON], closed, open, { symbol: KNOWN.symbol, now: KNOWN.confirmedAt - 60000 });
  const r = rows.find((x) => x.styleId === LONDON.specId);
  assert.ok(r, "the London candidate is not previewed forming");
  assert.strictEqual(r.forming, true);
  assert.strictEqual(r.formingTf, "5m");
  assert.strictEqual(r.confirmsAt, KNOWN.confirmedAt);
  assert.strictEqual(r.coin, "BTC");
  assert.ok(Number.isFinite(r.entry) && Number.isFinite(r.stop) && Number.isFinite(r.target));
  // Shaped like a waiting candidate row (candidate-rows.js), so Enter now renders it the same way once it is offered there.
  assert.strictEqual(r.tf, "5m");
  assert.strictEqual(r.strategyStatus, "provisional");
  assert.strictEqual(r.grossRR, r.rewardR);
  assert.strictEqual(r.key, r.styleId + "|BTC|" + KNOWN.confirmedAt + "|" + r.dir); // matches obs.id, so it dedupes with the same trade once confirmed
});

test("a limit-entry candidate (NY PM) is never previewed forming: it has no result the instant its trigger closes", () => {
  const data = load();
  const { closed, open } = stateAt(data, KNOWN.confirmedAt - 60000);
  const rows = F.previewCandidates(CA, CR, [LONDON, NYPM_LIMIT], closed, open, { symbol: KNOWN.symbol, now: KNOWN.confirmedAt - 60000 });
  assert.ok(rows.every((r) => r.styleId !== NYPM_LIMIT.specId));
});

test("a candidate that is not live is never previewed", () => {
  const data = load();
  const { closed, open } = stateAt(data, KNOWN.confirmedAt - 60000);
  const rows = F.previewCandidates(CA, CR, [Object.assign({}, LONDON, { live: false })], closed, open, { symbol: KNOWN.symbol, now: KNOWN.confirmedAt - 60000 });
  assert.deepStrictEqual(rows, []);
});

test("a candle that closes without the break leaves nothing previewed", () => {
  const data = load();
  const { closed, open } = stateAt(data, KNOWN.confirmedAt - 60000);
  const calm = Object.assign({}, open.m5, { high: open.m5.open, low: open.m5.open, close: open.m5.open });
  const rows = F.previewCandidates(CA, CR, [LONDON], closed, { m5: calm, m15: open.m15 }, { symbol: KNOWN.symbol, now: KNOWN.confirmedAt - 60000 });
  assert.strictEqual(rows.some((r) => r.styleId === LONDON.specId), false);
});

test("nothing forms with no forming candle", () => {
  const data = load();
  const { closed } = stateAt(data, KNOWN.confirmedAt - 60000);
  assert.deepStrictEqual(F.previewCandidates(CA, CR, [LONDON], closed, {}, { symbol: KNOWN.symbol, now: KNOWN.confirmedAt - 60000 }), []);
});
