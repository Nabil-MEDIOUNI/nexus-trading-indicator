// A window is clean when 95 percent of the minutes from 24 hours before it to its expiry have a trade, and no exchange
// silence falls inside it (PLAN.md Chapter 2). tools/scout.js thinOf. Run: node --test cockpit/tests/thin-windows.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { thinOf, CLEAN } = require("../tools/scout.js");

const MIN = 60000, DAY = 86400000, A = Date.UTC(2024, 0, 9);
// the minutes of [a, z) with a trade, every one but those `missing` says
const minutes = (a, z, missing = () => false) => { const t = []; for (let x = a; x < z; x += MIN) if (!missing(x)) t.push(x); return t; };

test("a window with every minute is clean", () => {
  const M = { t: Float64Array.from(minutes(A, A + 2 * DAY)) };
  assert.strictEqual(thinOf([], M, [], A, A + DAY), false);
  assert.strictEqual(CLEAN, 0.95);
});

test("a window that misses more than 5 percent of its minutes is thin, at 5 percent it is clean", () => {
  const span = DAY, gap = (share) => (x) => x >= A && x < A + Math.round(span * share / MIN) * MIN;
  assert.strictEqual(thinOf([], { t: Float64Array.from(minutes(A, A + span, gap(0.05))) }, [], A, A + span), false);
  assert.strictEqual(thinOf([], { t: Float64Array.from(minutes(A, A + span, gap(0.06))) }, [], A, A + span), true);
});

test("the minutes of the day before the span count: a window that forms on the span's first day is read whole", () => {
  const pre = minutes(A - DAY, A), M = { t: Float64Array.from(minutes(A, A + DAY)) };
  assert.strictEqual(thinOf(pre, M, [], A - DAY / 2, A + DAY / 2), false);
  assert.strictEqual(thinOf([], M, [], A - DAY / 2, A + DAY / 2), true, "without them half its minutes are missing");
});

test("an exchange silence inside the window makes it thin, one outside does not", () => {
  const M = { t: Float64Array.from(minutes(A, A + 2 * DAY)) };
  assert.strictEqual(thinOf([], M, [[A + 3600000, A + 3600000 + 4 * MIN]], A, A + DAY), true);
  assert.strictEqual(thinOf([], M, [[A + DAY + 3600000, A + DAY + 3600000 + 4 * MIN]], A, A + DAY), false);
});
