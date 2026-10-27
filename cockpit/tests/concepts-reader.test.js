// The chart reader's eyes (research/autopsy/09_concepts/03_reader/shoot.js, item s0.14), the pure parts: the Cockpit address
// built from a moment, the candle a moment closes on every timeframe, the check that refuses a chart showing a later candle,
// and the moments file. The browser part is checked by its smoke run (03_reader/reader.md).
//   node --test cockpit/tests/concepts-reader.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const vm = require("node:vm");
const { address, closedCandle, checkBars, readMoments, judge, TF_MS, SETTINGS_KEY, readerSettings, initScript } = require("../research/autopsy/09_concepts/03_reader/shoot.js");

const MIN = 60000;
const at = Date.UTC(2024, 2, 12, 15, 45); // BTC 2024-03-12 15:45 UTC, 16:45 Berlin, 11:45 New York
const run = (tf, last, n) => Array.from({ length: n }, (_, i) => last - (n - 1 - i) * TF_MS[tf]);

test("the address is the Cockpit's replay link of chart-view.js", () => {
  assert.strictEqual(address("btc", "1h", at), "/chart/BTC/1h?at=2024-03-12T15:45Z");
  assert.strictEqual(address("SOL", "15m", Date.UTC(2025, 0, 20, 19, 15)), "/chart/SOL/15m?at=2025-01-20T19:15Z");
  assert.throws(() => address("BTC", "2h", at), /timeframe/);
  assert.throws(() => address("BTC", "1h", at + 1000), /whole UTC minute/);
});

test("the candle a moment closes, on each timeframe", () => {
  const h = (y, mo, d, hh, mm) => Date.UTC(y, mo, d, hh, mm);
  // 15:45 closes the 15:30 15m candle exactly, nothing forms
  assert.deepStrictEqual(closedCandle("15m", at), { closedOpen: h(2024, 2, 12, 15, 30), closedAt: at, formingOpen: null });
  assert.deepStrictEqual(closedCandle("5m", at), { closedOpen: h(2024, 2, 12, 15, 40), closedAt: at, formingOpen: null });
  // inside a candle: the one before it is the last closed, the one holding the moment forms
  assert.deepStrictEqual(closedCandle("1h", at), { closedOpen: h(2024, 2, 12, 14, 0), closedAt: h(2024, 2, 12, 15, 0), formingOpen: h(2024, 2, 12, 15, 0) });
  assert.deepStrictEqual(closedCandle("4h", at), { closedOpen: h(2024, 2, 12, 8, 0), closedAt: h(2024, 2, 12, 12, 0), formingOpen: h(2024, 2, 12, 12, 0) });
  assert.deepStrictEqual(closedCandle("1d", at), { closedOpen: h(2024, 2, 11, 0, 0), closedAt: h(2024, 2, 12, 0, 0), formingOpen: h(2024, 2, 12, 0, 0) });
  // midnight UTC closes the day exactly
  assert.deepStrictEqual(closedCandle("1d", h(2024, 2, 12, 0, 0)), { closedOpen: h(2024, 2, 11, 0, 0), closedAt: h(2024, 2, 12, 0, 0), formingOpen: null });
});

test("a chart is right when its last closed candle is the moment's and nothing opened later", () => {
  // 1h at 15:45: closed up to 14:00, the forming 15:00 candle allowed
  const closed = run("1h", Date.UTC(2024, 2, 12, 14), 50);
  assert.deepStrictEqual(checkBars("1h", at, closed), { ok: true, lastClosed: Date.UTC(2024, 2, 12, 14), forming: null });
  assert.deepStrictEqual(checkBars("1h", at, [...closed, Date.UTC(2024, 2, 12, 15)]), { ok: true, lastClosed: Date.UTC(2024, 2, 12, 14), forming: Date.UTC(2024, 2, 12, 15) });
  // the 16:00 candle (opens after the moment) is a failure
  const late = checkBars("1h", at, [...closed, Date.UTC(2024, 2, 12, 15), Date.UTC(2024, 2, 12, 16)]);
  assert.strictEqual(late.ok, false); assert.match(late.reason, /later candle.*2024-03-12T16:00Z/);
  // 15m at 15:45: the candle opening at 15:45 holds nothing of the moment, it is a later candle
  const q = run("15m", Date.UTC(2024, 2, 12, 15, 30), 50);
  assert.strictEqual(checkBars("15m", at, q).ok, true);
  assert.strictEqual(checkBars("15m", at, [...q, at]).ok, false);
  // a chart that stops early (the replay placed at the start of the live chart's candles) is a failure too
  const early = checkBars("15m", at, q.slice(0, 10));
  assert.strictEqual(early.ok, false); assert.match(early.reason, /last closed candle is .* the moment closes 2024-03-12T15:30Z/);
  // the live chart of today on a moment of 2024: candles after the moment
  assert.strictEqual(checkBars("1h", at, run("1h", Date.UTC(2026, 9, 26, 20), 50)).ok, false);
  assert.deepStrictEqual(checkBars("1h", at, []), { ok: false, reason: "no candles" });
  // the higher timeframes are checked for later candles only
  assert.strictEqual(checkBars("1d", at, run("1d", Date.UTC(2024, 2, 9), 20), true).ok, true);
  assert.strictEqual(checkBars("1d", at, run("1d", Date.UTC(2024, 2, 13), 20), true).ok, false);
});

test("the page state is judged: done only with the drawings on the cut candles", () => {
  const times = [...run("1h", Date.UTC(2024, 2, 12, 14), 60), Date.UTC(2024, 2, 12, 15)];
  const ctxTimes = { h4: run("4h", Date.UTC(2024, 2, 12, 12), 40), d: run("1d", Date.UTC(2024, 2, 12), 20) };
  const st = { ready: "BTC|1h", replay: { on: true, moment: at }, times, ctxTimes, drawn: { swingLabels: 4, sessionBoxes: 0, emaLast: times[times.length - 1] }, shown: ["swings", "table"], table: 120, covered: false };
  assert.deepStrictEqual(judge(st, "BTC", "1h", at), { done: true, ok: true, lastClosed: Date.UTC(2024, 2, 12, 14), forming: Date.UTC(2024, 2, 12, 15) });
  assert.strictEqual(judge({ ...st, replay: { on: false, moment: null } }, "BTC", "1h", at).done, false);
  assert.strictEqual(judge({ ...st, drawn: { ...st.drawn, emaLast: times[0] } }, "BTC", "1h", at).done, false);
  assert.strictEqual(judge({ ...st, table: 0 }, "BTC", "1h", at).done, false);
  assert.strictEqual(judge({ ...st, ctxTimes: { h4: ctxTimes.h4 } }, "BTC", "1h", at).done, false);
  const leak = judge({ ...st, ctxTimes: { ...ctxTimes, d: run("1d", Date.UTC(2024, 2, 14), 20) } }, "BTC", "1h", at);
  assert.strictEqual(leak.ok, false); assert.match(leak.why, /^1d: a later candle/);
  // a 15m chart needs its session boxes
  const q = run("15m", Date.UTC(2024, 2, 12, 15, 30), 60);
  const sq = { ...st, ready: "BTC|15m", times: q, ctxTimes: { ...ctxTimes, h1: run("1h", Date.UTC(2024, 2, 12, 15), 60) }, drawn: { swingLabels: 3, sessionBoxes: 0, emaLast: q[q.length - 1] }, shown: ["swings", "sessions", "table"] };
  assert.strictEqual(judge(sq, "BTC", "15m", at).done, false);
  assert.strictEqual(judge({ ...sq, drawn: { ...sq.drawn, sessionBoxes: 5 } }, "BTC", "15m", at).ok, true);
});

test("the moments file", () => {
  const m = readMoments([{ id: "btc-a", coin: "btc", at }]);
  assert.deepStrictEqual(m, [{ id: "btc-a", coin: "BTC", at, tfs: ["1d", "4h", "1h", "15m", "5m"] }]);
  assert.throws(() => readMoments([]), /no list/);
  assert.throws(() => readMoments([{ id: "a/b", coin: "BTC", at }]), /id/);
  assert.throws(() => readMoments([{ id: "a", coin: "BTC", at: at + 30000 }]), /whole UTC minute/);
  assert.throws(() => readMoments([{ id: "a", coin: "BTC", at, tfs: ["1w"] }]), /timeframe/);
  assert.strictEqual(MIN, 60000);
});

// round 2 of s3.2 (rules.md 2026-10-27 04:25 point 2): the direction table off in the reader's browser, before the chart loads
function runInit(script, stored) {
  const box = new Map(stored == null ? [] : [[SETTINGS_KEY, stored]]);
  const localStorage = { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, String(v)) };
  vm.runInNewContext(script, { localStorage, JSON });
  return box.has(SETTINGS_KEY) ? JSON.parse(box.get(SETTINGS_KEY)) : null;
}

test("the reader's init script switches the Nexus direction table off in localStorage nexusIndicators", () => {
  assert.strictEqual(SETTINGS_KEY, "nexusIndicators"); // the key web/indicators.js reads
  const s = initScript();
  assert.match(s, /"nexusIndicators"/);
  assert.match(s, /"table":false/);
  assert.doesNotMatch(s, /fetch|XMLHttpRequest|\/api\//); // never the Cockpit's settings API
  // a fresh browser: the chart's own start state with the table off, at the settings version that skips the old migrations
  assert.deepStrictEqual(runInit(s, null), { added: ["nexus", "volume"], values: { nexus: { table: false } }, v: 3 });
  // stored settings are kept, only the table changes
  const stored = JSON.stringify({ added: ["nexus"], values: { nexus: { emaFast: 9, table: true }, volume: { up: "#000000" } }, v: 3 });
  assert.deepStrictEqual(runInit(s, stored), { added: ["nexus"], values: { nexus: { emaFast: 9, table: false }, volume: { up: "#000000" } }, v: 3 });
  // broken storage is replaced by the start state, a blocked storage throws nothing
  assert.deepStrictEqual(runInit(s, "{not json"), { added: ["nexus", "volume"], values: { nexus: { table: false } }, v: 3 });
  assert.doesNotThrow(() => vm.runInNewContext(s, { localStorage: { getItem: () => { throw new Error("blocked"); } }, JSON }));
  // --table keeps it on
  assert.strictEqual(runInit(initScript({ table: true }), null).values.nexus.table, true);
  assert.deepStrictEqual(readerSettings(null), { added: ["nexus", "volume"], values: { nexus: { table: false } }, v: 3 });
});

test("a chart that still shows the table in the reader's browser gets no picture", () => {
  const times = [...run("1h", Date.UTC(2024, 2, 12, 14), 60), Date.UTC(2024, 2, 12, 15)];
  const ctxTimes = { h4: run("4h", Date.UTC(2024, 2, 12, 12), 40), d: run("1d", Date.UTC(2024, 2, 12), 20) };
  const st = { ready: "BTC|1h", replay: { on: true, moment: at }, times, ctxTimes, drawn: { swingLabels: 4, sessionBoxes: 0, emaLast: times[times.length - 1] }, shown: ["swings", "table"], table: 120, covered: false };
  const bad = judge(st, "BTC", "1h", at, null, { table: false });
  assert.strictEqual(bad.ok, false); assert.match(bad.why, /direction table is shown/);
  // the table off: no painted table is waited for
  assert.strictEqual(judge({ ...st, shown: ["swings"], table: 0 }, "BTC", "1h", at, null, { table: false }).ok, true);
});
