// The forming stress (tools/stress-forming.js) counts a change of a shown row's entry, stop or target as a repaint. A stop
// entry that fills past its order's price moves its entry and its target to the real fill once, in the step it leaves
// forming: that is its fill, never counted. Any later change still is. Run: node --test cockpit/tests/stress-forming.test.js
const test = require("node:test");
const assert = require("node:assert");
const { posMove } = require("../tools/stress-forming.js");

// a replay of one row: each step's row, its state, the moves counted
function replay(steps) {
  const L = { states: [] }, moved = [];
  for (const f of steps) {
    const st = f.live.state, mv = posMove(L, f, st);
    if (mv) moved.push(mv);
    if (L.states[L.states.length - 1] !== st) L.states.push(st);
  }
  return moved;
}
const order = { side: 1, entry: 100.5, stop: 99, target: 103.5, stopEntry: true, live: { state: "forming" } };
// the fill minute opened at 100.7, past the order: the entry is the fill, the target 2R from it
const filled = { ...order, entry: 100.7, target: 104.1, live: { state: "active" } };

test("a forming stop row that fills past its price counts no move", () => {
  assert.deepStrictEqual(replay([order, order, filled, filled]), []);
});

test("a change after the fill is still a repaint", () => {
  assert.strictEqual(replay([order, filled, { ...filled, target: 104.5 }]).length, 1);
});

test("a row that is no stop entry still counts its change at the fill", () => {
  const plain = { ...order, stopEntry: undefined };
  assert.strictEqual(replay([plain, { ...filled, stopEntry: undefined }]).length, 1);
});
