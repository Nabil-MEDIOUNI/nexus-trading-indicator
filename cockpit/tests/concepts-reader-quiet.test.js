// The chart reader's eyes on a thin coin (research/autopsy/09_concepts/03_reader/shoot.js, item s3.2, 2026-10-27): a coin that
// traded no 1m candle for an hour has no 15m or 5m candle in that hour, so the chart's last closed candle is an earlier one.
// That chart is right and passes when the history holds no 1m candle between it and the close of the candle the moment
// closes. A chart that stops early while candles traded in between still fails.
//   node --test cockpit/tests/concepts-reader-quiet.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { checkBars, judge, TF_MS } = require("../research/autopsy/09_concepts/03_reader/shoot.js");

const MIN = 60000;
// CRV 2022-10-12: 1m candles at 15:39, then none until the touch at 16:33 UTC (the Kraken history)
const at = Date.UTC(2022, 9, 12, 16, 33);
const traded = [Date.UTC(2022, 9, 12, 15, 39)];
const quietAt = (minutes) => (from, to) => !minutes.some((t) => t >= from && t < to);
const run = (tf, last, n) => Array.from({ length: n }, (_, i) => last - (n - 1 - i) * TF_MS[tf]);

test("a chart ending before a quiet stretch passes, with the start of the stretch", () => {
  const q = run("15m", Date.UTC(2022, 9, 12, 15, 30), 40);
  assert.deepStrictEqual(checkBars("15m", at, q, false, quietAt(traded)), { ok: true, lastClosed: Date.UTC(2022, 9, 12, 15, 30), forming: null, quietFrom: Date.UTC(2022, 9, 12, 15, 45) });
  const f = run("5m", Date.UTC(2022, 9, 12, 15, 35), 40);
  assert.strictEqual(checkBars("5m", at, f, false, quietAt(traded)).ok, true);
});

test("without the history, or with a candle traded in between, the early chart still fails", () => {
  const q = run("15m", Date.UTC(2022, 9, 12, 15, 30), 40);
  assert.strictEqual(checkBars("15m", at, q).ok, false);
  const busy = checkBars("15m", at, q, false, quietAt([...traded, Date.UTC(2022, 9, 12, 16, 5)]));
  assert.strictEqual(busy.ok, false); assert.match(busy.reason, /the moment closes 2022-10-12T16:15Z/);
  // a 1m candle inside the candle the moment closes (16:15 to 16:30) is enough to refuse
  assert.strictEqual(checkBars("15m", at, q, false, quietAt([Date.UTC(2022, 9, 12, 16, 29)])).ok, false);
  // a later candle is refused whatever the history says
  assert.strictEqual(checkBars("15m", at, [...q, Date.UTC(2022, 9, 12, 16, 45)], false, () => true).ok, false);
  assert.strictEqual(MIN, 60000);
});

test("the page state is judged with the history", () => {
  const times = run("5m", Date.UTC(2022, 9, 12, 15, 35), 60);
  const ctxTimes = { m15: run("15m", Date.UTC(2022, 9, 12, 15, 30), 40), h1: run("1h", Date.UTC(2022, 9, 12, 15), 40), h4: run("4h", Date.UTC(2022, 9, 12, 12), 40), d: run("1d", Date.UTC(2022, 9, 11), 20) };
  const st = { ready: "CRV|5m", replay: { on: true, moment: at }, times, ctxTimes, drawn: { swingLabels: 4, sessionBoxes: 3, emaLast: times[times.length - 1] }, shown: ["swings", "sessions", "table"], table: 120, covered: false };
  assert.strictEqual(judge(st, "CRV", "5m", at).ok, false);
  assert.deepStrictEqual(judge(st, "CRV", "5m", at, quietAt(traded)), { done: true, ok: true, lastClosed: Date.UTC(2022, 9, 12, 15, 35), forming: null, quietFrom: Date.UTC(2022, 9, 12, 15, 40) });
});

test("a Daily chart of a coin's first days needs no structure label", () => {
  // BNB on Kraken from 2025-04-22: at 2025-04-24 15:10 UTC the Daily chart holds two closed candles and the forming one
  const t = Date.UTC(2025, 3, 24, 15, 10), times = [Date.UTC(2025, 3, 22), Date.UTC(2025, 3, 23), Date.UTC(2025, 3, 24)];
  const st = { ready: "BNB|1d", replay: { on: true, moment: t }, times, ctxTimes: {}, drawn: { swingLabels: 0, sessionBoxes: 0, emaLast: times[2] }, shown: ["swings", "table"], table: 120, covered: false };
  assert.deepStrictEqual(judge(st, "BNB", "1d", t), { done: true, ok: true, lastClosed: Date.UTC(2025, 3, 23), forming: Date.UTC(2025, 3, 24) });
  // with a full history the labels are still waited for
  const long = run("1d", Date.UTC(2025, 3, 24), 40);
  assert.strictEqual(judge({ ...st, times: long, drawn: { ...st.drawn, emaLast: long[39] } }, "BNB", "1d", t).done, false);
});
