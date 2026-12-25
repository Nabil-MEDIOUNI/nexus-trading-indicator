// Where a turn came first (lab/first.js), by the script and by its judge. The numbers of each market are written by hand.
"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs");
const F = require("../first.js"), Y = require("../ladder-years.js"), { HISTORY } = require("../../tools/history-candles.js");
const T0 = Date.UTC(2023, 0, 11), MIN = 60000;
const market = (closes) => closes.map((c, i) => { const o = i ? closes[i - 1] : c; return [T0 + i * MIN, o, Math.max(o, c) + 0.1, Math.min(o, c) - 0.1, c]; });
const flip = (m) => m.map(([t, o, h, l, c]) => [t, 200 - o, 200 - l, 200 - h, 200 - c]);
const bars = (m) => m.map(([time, open, high, low, close]) => ({ time, open, high, low, close, volume: 1 }));
// a break down first (else a turn up is a BOS), a small turn at 97.1, a low, and then up through that turn at minute 14
const CLOSES = [102, 101, 102, 103, 100, 99, 98, 97, 96, 97, 95, 94, 95, 96, 98, 99];
function both(m, minute, dir) { const now = T0 + minute * MIN, from = { t: T0 + 11 * MIN, step: MIN }, a = F.first(bars(m), "1m", now, dir, from), b = F.judge(m, "1m", now, dir, from); assert.deepEqual(a, b); return a; }

test("the turn is told from the close that made it, never a minute before", () => {
  for (const [m, d, line] of [[market(CLOSES), 1, 97.1], [flip(market(CLOSES)), -1, 102.9]]) {
    assert.equal(both(m, 14, d), null); // the minute that turns is still open
    const x = both(m, 15, d); assert.equal(x.at, T0 + 15 * MIN); assert.ok(Math.abs(x.level - line) < 1e-9); assert.equal(both(m, 15, -d), null);
  }
});

test("once it turned back, it no longer points the way asked", () => {
  const m = market([...CLOSES, 98, 99, 97, 95, 93]); assert.ok(both(m, 16, 1)); assert.equal(both(m, 21, 1), null);
});

test("of two turns since the point the first is told, and that it turned back once", () => { // 26 Dec 2026: the last one was told, minute 29
  const m = market([...CLOSES, 98, 97, 98, 99, 98, 97, 96, 95, 96, 97, 98, 99, 100, 101]);
  for (const [x, d] of [[m, 1], [flip(m), -1]]) { const got = both(x, m.length, d); assert.equal(got.at, T0 + 15 * MIN); assert.equal(got.again, 1); }
});

test("a turn from before the point does not count", () => {
  const m = market([...CLOSES, 98, 97, 98, 99, 98, 97, 96, 93, 96, 97, 98, 99, 100, 101]), now = T0 + m.length * MIN, from = { t: T0 + 20 * MIN, step: 5 * MIN };
  const a = F.first(bars(m), "1m", now, 1, from); assert.deepEqual(a, F.judge(m, "1m", now, 1, from)); assert.ok(a.at > T0 + 23 * MIN); assert.equal(a.again, 0);
});

test("every timeframe but the 1m has the one below it", () => {
  assert.deepEqual(F.DOWN, { "5m": "1m", "15m": "5m", "1h": "15m", "4h": "1h", "1d": "4h" });
});

test("on real years script and judge say the same, and price is past the line on the low one whenever it is on the high one", { skip: !fs.existsSync(HISTORY) }, () => {
  const rows = Object.values(Y.run(1, 9)), judged = rows.flatMap((r) => r.judged), turns = rows.flatMap((r) => r.turns);
  assert.ok(judged.length > 100); assert.ok(judged.every(Boolean)); assert.ok(turns.every((t) => t.past && t.early >= 0));
});
