// The swing, read by the engine and by the plain rule written apart from it (lab/swing.js). Made up candles, each move one candle long.
"use strict";
const { test } = require("node:test"), assert = require("node:assert"), { script, judge } = require("../swing.js"), Y = require("../swing-years.js");
const HOUR = 3600000, build = (l) => l.map(([high, low], i) => ({ time: i * HOUR, open: low, high, low, close: (high + low) / 2, volume: 1 }));
const run = (from, to, n) => Array.from({ length: n }, (_, i) => { const p = from + ((to - from) * (i + 1)) / n; return [p + 0.5, p - 0.5]; });
const both = (l) => { const b = build(l), a = script(b), z = judge(b).at(-1); assert.equal(Y.key(a), Y.key(z)); return a; };
const start = [...run(100, 110, 12), ...run(110, 104, 12), ...run(104, 114, 12)]; // a high at 110.5, a low at 103.5, a high running to 114.5

test("a leg runs until the lowest low of ten, the same price is enough, and then its point stands", () => {
  const a = both(start); assert.equal(a.leg, "up"); assert.equal(a.live.p, 114.5);
  const near = both([...start, [114, a.turn + 0.01]]); assert.equal(near.leg, "up");
  const on = both([...start, [114, a.turn]]); assert.equal(on.leg, "down"); assert.equal(on.turns.at(-1).p, 114.5);
});
test("a wick past the point before it turns the way at once, the same price does not", () => {
  const down = [...start, ...run(114, 100, 14), ...run(100, 108, 12)], a = both(down); assert.equal(a.swing, "down"); assert.equal(a.live.name, "LH"); assert.equal(a.past, 114.5);
  assert.equal(both([...down, [114.5, 108]]).swing, "down");
  const over = both([...down, [114.6, 107.6]]); assert.equal(over.swing, "up"); assert.equal(over.live.name, "High"); assert.equal(over.past, null);
});
test("the candle that ends the leg does not count for its point", () => {
  const a = script(build(start)), z = both([...start, [120, a.turn - 1]]); assert.equal(z.turns.at(-1).p, 114.5); assert.equal(z.leg, "down");
});
test("over years of real candles nothing differs, and each planted mistake is noticed", { skip: !require("node:fs").existsSync(require("../../tools/history-candles.js").HISTORY) }, () => {
  const r = Y.run(3, 11); assert.deepEqual(r.bad.slice(0, 2), []); assert.equal(r.count["upside down it reads differently"], undefined);
  for (const [k, v] of Object.entries(r.noticed)) assert.ok(v > 0, k);
});
