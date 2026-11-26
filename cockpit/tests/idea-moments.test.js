// Marking moments (tools/search.js momentChecks and sharedChecks, UPDATE-1.md Chapter 16 Part 1): the engine's facts at a
// moment as the form's checks, and the checks three moments share. Run: node --test cockpit/tests/idea-moments.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const S = require("../tools/search.js");

const tf = (swingBias, internal, ema, kind) => ({ swingBias, internal, ema, lastBreak: kind ? { kind, dir: 1 } : null });
const chart = (session, h1, h4) => ({ session, tf: { "1h": h1, "4h": h4 } });

test("a moment's facts as the form's checks, each with its value then", () => {
  const got = S.momentChecks(chart("London", tf(1, -1, 1, "choch"), tf(-1, -1, 0, null)));
  assert.deepStrictEqual(got, [
    { ref: { fact: "session" }, is: "London" },
    { ref: { tf: "1h", fact: "swingBias" }, is: 1 },
    { ref: { tf: "1h", fact: "internal" }, is: -1 },
    { ref: { tf: "1h", fact: "ema" }, is: 1 },
    { ref: { tf: "1h", fact: "lastBreak", field: "kind" }, is: "choch" },
    { ref: { tf: "4h", fact: "swingBias" }, is: -1 },
    { ref: { tf: "4h", fact: "internal" }, is: -1 },
    { ref: { tf: "4h", fact: "ema" }, is: 0 },
  ]);
});

test("three moments give the checks they share, same fact and same value", () => {
  const a = S.momentChecks(chart("London", tf(1, -1, 1, "choch"), tf(-1, -1, 0)));
  const b = S.momentChecks(chart("London", tf(1, 1, 1, "bos"), tf(-1, -1, 1)));
  const c = S.momentChecks(chart("London", tf(1, -1, 1, "choch"), tf(-1, 1, 0)));
  assert.deepStrictEqual(S.sharedChecks([a, b, c]), [
    { ref: { fact: "session" }, is: "London" },
    { ref: { tf: "1h", fact: "swingBias" }, is: 1 },
    { ref: { tf: "1h", fact: "ema" }, is: 1 },
    { ref: { tf: "4h", fact: "swingBias" }, is: -1 },
  ]);
  assert.deepStrictEqual(S.sharedChecks([]), []);
});
