// The counts, two ways (research/lab/platform-count.js, LAB.md board line 3.3): on every hand-made case of Step 2 the
// platform's session events give the lab's box and minute, a touch exactly at the line included. Cases with a silence
// of the exchange are left out: the platform's engine has no silences, and the count sets those mornings apart.
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { classify } = require("../family-map.js");
const { platformBox } = require("../platform-count.js");
const { CASES, DATE, C, FIRST, day } = require("../hand-cases.js");

const BOXES = ["early", "london", "late", "inside"];

for (const k of CASES) {
  const bars = k.bars(), lab = classify({ bars, date: DATE, tick: 0.1, firstTradeAt: FIRST, ...k.more });
  if (!BOXES.includes(lab.box) || (k.more && k.more.silences)) continue;
  test(`${k.id}. ${k.words}: the platform gives the lab's box and minute`, () => {
    const p = platformBox(bars, C);
    assert.strictEqual(p.box, lab.box);
    assert.strictEqual(p.at ?? null, lab.at ?? null);
  });
}

test("a touch exactly at the Asia high in London is a London Sweep both ways, at the same minute", () => {
  const bars = day({ "08:30": { high: 110 } }), lab = classify({ bars, date: DATE, tick: 0.1, firstTradeAt: FIRST });
  assert.strictEqual(lab.box, "london");
  assert.deepStrictEqual([platformBox(bars, C).box, platformBox(bars, C).at], ["london", lab.at]);
});
