// No day end: a trade keeps running past 16:00 New York and midnight until price touches its stop or its target.
// The fixture is the LINK long of 21 Sep 2026. The old no overnight rule closed it at 21:55 Berlin at +0.60R, and the journal
// showed that as a win, although price had touched neither level. Kraken's candles show the target was touched at 22:15 Berlin.
const test = require("node:test");
const assert = require("node:assert");
const { tradeState, resolveTrade } = require("../engine/trade-state.js");
const J = require("../engine/journal-rules.js");

const MS5 = 300000;
const trade = { dir: 1, entry: 12.9151, stop: 12.746383620000001, target: 13.16817457, riskUsd: 25 };
const at = (h, m) => Date.UTC(2026, 8, 21, h, m); // UTC, Berlin is +2 in September
const bar = (t, o, h, l, c) => ({ time: t, open: o, high: h, low: l, close: c });
const quiet = (t) => bar(t, 13.0, 13.03, 12.98, 13.0);
// 20:50 Berlin (18:50 UTC) to 21:40 Berlin, then the three real Kraken candles up to the old day end.
const candles = [];
for (let t = at(18, 50); t < at(19, 45); t += MS5) candles.push(quiet(t));
candles.push(bar(at(19, 45), 13.00964, 13.02, 13.00564, 13.01782), bar(at(19, 50), 13.02252, 13.02381, 12.99913, 12.99913), bar(at(19, 55), 12.99971, 13.03803, 12.99971, 13.02877));
const entryAt = at(18, 50); // the confirmation candle opened 20:45 Berlin and closed 20:50
const afterOldDayEnd = at(20, 1);
// After the old day end: quiet candles, then the candle that touched the target (values rounded, the high is above the target).
const later = [quiet(at(20, 0)), quiet(at(20, 5)), quiet(at(20, 10)), bar(at(20, 15), 13.1, 13.17, 13.09, 13.16)];

test("overnight: past the old 16:00 New York day end the trade is still running, not a result", () => {
  const st = tradeState({ ...trade, entryAt }, candles, afterOldDayEnd);
  assert.strictEqual(st.state, "running");
  assert.strictEqual(st.outcome, "open");
  assert.strictEqual(st.exitPrice, null);
  assert.ok(Math.max(...candles.map((c) => c.high)) < trade.target);
});

test("overnight: the target touched after the old day end closes it as a real take profit", () => {
  const st = tradeState({ ...trade, entryAt }, candles.concat(later), at(20, 16));
  assert.strictEqual(st.state, "target");
  assert.strictEqual(st.resolvedAt, at(20, 15));
  assert.strictEqual(st.exitPrice, trade.target);
  assert.ok(st.rMultiple > 1.4 && st.rMultiple < 1.5);
});

test("overnight: the close request names the level that was touched", () => {
  const entry = { id: "LINK|x", status: "open", dir: 1, entry: trade.entry, stop: trade.stop, target: trade.target, riskUsd: 25, time: at(18, 45), tf: "5m", source: "auto", snapshot: { entryTime: at(18, 45), sweepTime: at(18, 45) } };
  assert.strictEqual(J.settlement(entry, candles, afterOldDayEnd), null);
  const s = J.settlement(entry, candles.concat(later), at(20, 16));
  assert.strictEqual(s.body.exitKind, "target");
  assert.strictEqual(s.body.exitPrice, trade.target);
  assert.strictEqual(s.body.outcome, "win");
  assert.match(s.body.exitNote, /take profit/);
});

test("exit kind: only a stop or a target, from the saved kind or the outcome", () => {
  const s = resolveTrade({ ...trade, entryAt }, [bar(at(19, 0), 13, 13, 12.7, 12.8)], afterOldDayEnd);
  assert.strictEqual(J.exitKindName(s.exit), "stop");
  const t = resolveTrade({ ...trade, entryAt }, [bar(at(19, 0), 13, 13.2, 12.99, 13.1)], afterOldDayEnd);
  assert.strictEqual(J.exitKindName(t.exit), "target");
  const base = { status: "closed", outcome: "win", stop: trade.stop, target: trade.target };
  assert.strictEqual(J.exitKindOf({ ...base }), "target");
  assert.strictEqual(J.exitKindOf({ ...base, outcome: "loss" }), "stop");
  assert.strictEqual(J.exitKindOf({ ...base, exitKind: "stop" }), "stop"); // the saved kind wins
  assert.strictEqual(J.exitKindOf({ status: "open", outcome: "win" }), null);
});
