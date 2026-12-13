// The trader's 24 judged examples of Step 3 (LAB.md, board line 3.1, 2026-12-13), kept as tests: a later change of the map
// must still agree with every one. A yes lands in the setup's box, a no outside it. The candles, silences and answers are
// saved by research/lab/examples-fixture.js, each checked against the map's own row when it was saved.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { classify } = require("../family-map.js");
const { examples } = require("./fixtures/3.1-examples.json");

test("24 examples, 8 for each setup, each answered", () => {
  assert.strictEqual(examples.length, 24);
  for (const s of ["london", "early", "late"]) assert.strictEqual(examples.filter((e) => e.setup === s).length, 8);
  for (const e of examples) assert.ok(e.answer === "yes" || e.answer === "no", e.id);
});

for (const e of examples) {
  test(`${e.id}, ${e.coin} on ${e.date}, a ${e.kind}: the trader said ${e.answer}`, () => {
    const bars = e.bars.map(([time, open, high, low, close]) => ({ time, open, high, low, close }));
    const r = classify({ bars, date: e.date, tick: e.tick, firstTradeAt: e.firstTradeAt, silences: e.silences });
    if (e.answer === "yes") {
      assert.strictEqual(r.box, e.setup, `${e.why}`);
      assert.strictEqual(r.side, e.map.side);
      assert.strictEqual(r.at, e.map.at);
    } else assert.notStrictEqual(r.box, e.setup, `${e.why}`);
  });
}
