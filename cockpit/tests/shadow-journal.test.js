// A filled candidate order becomes a normal auto trade in the journal, entered at the close of its fill candle.
const test = require("node:test");
const assert = require("node:assert");
const SH = require("../tools/shadow.js");
const JR = require("../engine/journal-rules.js");

const T0 = Date.UTC(2026, 8, 26, 14, 0);
const cand = { specId: "b04-x", livePattern: "NY PM EMA pullback (provisional)", label: "x", specHash: "abc" };
const obs = (o) => Object.assign({ id: "b04-x|BTC|1|1", specId: "b04-x", coin: "BTC", session: "NYPM", dir: 1, triggerTf: "15m", triggerKind: "CHoCH", confirmedAt: T0, entry: 100, stop: 98, target: 105, plannedR: 2.5, state: "open", filledAt: T0 + 600000, stopKind: "break-leg-extreme", targetKind: "level-pd", checks: [{ id: "a", text: "t", pass: true, value: 1 }] }, o || {});

test("a waiting order is not journaled", () => {
  assert.strictEqual(SH.journalEntryFor(cand, obs({ state: "waiting", filledAt: undefined }), T0), null);
  assert.strictEqual(SH.journalEntryFor(cand, obs({ state: "cancelled", filledAt: undefined }), T0), null);
});

test("a filled limit is entered at the close of its fill candle, on the 5m", () => {
  const e = SH.journalEntryFor(cand, obs(), T0 + 900000);
  assert.strictEqual(e.id, "b04-x|BTC|1|1");
  assert.strictEqual(e.tf, "5m");
  assert.strictEqual(e.status, "open");
  assert.strictEqual(e.source, "auto");
  assert.strictEqual(e.pattern, "NY PM EMA pullback (provisional)");
  assert.strictEqual(JR.entryAt(e), T0 + 600000 + 300000); // the fill candle opened at +10 min, closed at +15
  assert.deepStrictEqual([e.entry, e.stop, e.target], [100, 98, 105]);
  assert.strictEqual(e.riskUsd, null);
});

test("a trigger-close entry is entered at the close of the trigger candle", () => {
  const e = SH.journalEntryFor(cand, obs({ filledAt: T0 }), T0 + 60000);
  assert.strictEqual(e.tf, "15m");
  assert.strictEqual(JR.entryAt(e), T0);
});

test("an order that filled and was stopped on its fill candle is journaled closed, as the backtest counts it", () => {
  const e = SH.journalEntryFor(cand, obs({ state: "closed", outcome: "stop", r: -1, filledAt: T0 + 600000, closedAt: T0 + 900000 }), T0 + 1200000);
  assert.strictEqual(e.status, "closed");
  assert.strictEqual(e.outcome, "loss");
  assert.strictEqual(e.rMultiple, -1);
  assert.strictEqual(e.exitKind, "stop");
});

test("a target hit is journaled as a win at the planned R", () => {
  const e = SH.journalEntryFor(cand, obs({ state: "closed", outcome: "target", r: 2.5, closedAt: T0 + 7200000 }), T0 + 8000000);
  assert.strictEqual(e.outcome, "win");
  assert.strictEqual(e.rMultiple, 2.5);
  assert.strictEqual(e.exitKind, "target");
});

test("the alert says what to place and that the rule is provisional, in R only", () => {
  const a = SH.alertText(cand, obs({ state: "waiting" }), "limit");
  assert.match(a.title, /^LIMIT ORDER: NY PM EMA pullback \(provisional\) Long BTC$/);
  assert.match(a.body, /Place a limit at 100\.00, stop 98\.0000, take profit 105\.00 \(2\.5R\)\. Provisional rule, not validated\./);
  assert.match(SH.alertText(cand, obs(), "enter").title, /^ENTER NOW:/);
  assert.doesNotMatch(a.body, /\$|fee/);
});

test("a candidate trade is settled in gross R, like the backtest, and a normal trade still pays the fee", () => {
  const T = require("../engine/trade-state.js");
  const e = SH.journalEntryFor(cand, obs(), T0 + 900000);
  assert.strictEqual(e.grossR, true);
  const bars = [{ time: JR.entryAt(e), open: 100, high: 100.5, low: 97.9, close: 98.5 }];
  const gross = JR.settlement(e, bars, T0 + 3600000).result;
  assert.strictEqual(gross.exit, "stop");
  assert.strictEqual(gross.rMultiple, -1); // no fee
  const plain = JR.settlement(Object.assign({}, e, { grossR: undefined }), bars, T0 + 3600000).result;
  assert.ok(plain.rMultiple < -1); // the fee makes a normal stop a little worse than -1R
  const win = JR.settlement(e, [{ time: JR.entryAt(e), open: 100, high: 105.2, low: 99.9, close: 105 }], T0 + 3600000).result;
  assert.strictEqual(win.rMultiple, 2.5);
});

test("one trade per coin: a live setup on a coin with an open trade is blocked, another coin and a cancelled order are not", () => {
  const cands = [{ specId: "b04-x", live: true }];
  const o = (id, coin, at, extra) => obs(Object.assign({ id, coin, confirmedAt: at, filledAt: at, state: "open" }, extra || {}));
  const open = [{ id: "sys|BTC", coin: "BTC", status: "open", source: "auto", time: T0 - 3600000, tf: "5m", snapshot: { sweepTime: T0 - 3600000 } }];
  const list = [o("a", "BTC", T0), o("b", "ETH", T0), o("c", "ETH", T0 + 600000), o("d", "SOL", T0, { state: "cancelled" }), o("e", "SOL", T0 + 300000)];
  const b = SH.blockedByOpen(list, open, cands);
  assert.strictEqual(b.get("a"), "sys|BTC", "BTC has an open trade");
  assert.strictEqual(b.has("b"), false, "another coin is free");
  assert.strictEqual(b.get("c"), "b", "the second ETH setup waits for the first to close");
  assert.strictEqual(b.has("e"), false, "a cancelled order never blocked anything");
  // once the earlier one has closed, a later setup is free
  const closed = [o("b", "ETH", T0, { state: "closed", outcome: "stop", r: -1, closedAt: T0 + 300000 }), o("c", "ETH", T0 + 600000)];
  assert.strictEqual(SH.blockedByOpen(closed, [], cands).size, 0);
});
