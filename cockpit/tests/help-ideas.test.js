// An idea's own Help page (web/help-ideas.js): empty since the fresh start of 2026-11-16, its picture drawing kept for the
// next finished idea. Run: node --test cockpit/tests/help-ideas.test.js
const test = require("node:test");
const assert = require("node:assert");
require("../web/help-ideas.js");
const H = globalThis.HelpIdeas;


test("no idea has its own page after the fresh start, every family keeps the generic page", () => {
  assert.ok(!H.has("Idea 1"), "idea 1 is gone (the trader, 2026-11-16: a fresh start)");
  assert.ok(!H.has("London: Asia high reversal"));
  assert.strictEqual(H.html("Idea 1"), "");
});

test("a picture's risk sits on the stop's side of the entry and its reward on the target's", () => {
  for (const o of [{ entry: [244, 72], stop: 106, target: 31 }, { entry: [278, 96], stop: 64, target: 134 }]) {
    const svg = H.picture({ label: "a test picture with entry stop and target", price: [[200, 100]], targetWord: "1.2R", ...o });
    const risk = /class="ix-risk" x="\d+" y="(\d+)" width="\d+" height="(\d+)"/.exec(svg), gain = /class="ix-reward" x="\d+" y="(\d+)" width="\d+" height="(\d+)"/.exec(svg);
    assert.deepStrictEqual([+risk[1], +risk[1] + +risk[2]].sort((a, b) => a - b), [o.entry[1], o.stop].sort((a, b) => a - b));
    assert.deepStrictEqual([+gain[1], +gain[1] + +gain[2]].sort((a, b) => a - b), [o.entry[1], o.target].sort((a, b) => a - b));
  }
});
