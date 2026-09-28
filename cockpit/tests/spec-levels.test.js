// The spec vocabulary of the trader's board: stops on the previous-period levels, the first target of at least 1.5R (nearer references
// skipped), the 0.5 equilibrium as a target group and an entry at a retest of the broken level.
const test = require("node:test");
const assert = require("node:assert");
const SP = require("../engine/specs.js");
const T = require("../research/spec-template.js");

const spec = (o) => T.make(Object.assign({ specId: "t", sessions: ["London"], conditions: [] }, o));
function event(o) {
  return Object.assign({
    session: "London", triggerTimeframe: "15m", triggerKind: "CHoCH", dir: 1, entry: 100, killzone: { minutesIn: 60 }, features: {},
    stopRefs: { "level-pd": { kind: "level-pd", price: 98, knownAt: 0, rationale: "the previous day low" }, "break-leg-extreme": { kind: "break-leg-extreme", price: 99, knownAt: 0, rationale: "leg" } },
    targetRefs: [
      { kind: "swing", price: 101, group: "swings", knownAt: 0, rationale: "near swing" },
      { kind: "eq-daily", price: 104, group: "fib", knownAt: 0, rationale: "0.5 Daily" },
      { kind: "level-pd", price: 108, group: "levels", knownAt: 0, rationale: "far level" },
    ],
  }, o || {});
}

test("a level stop is beyond the entry with the buffer, and the plan is sized from it", () => {
  const r = SP.evaluate(spec({ stopKind: "level-pd", targetGroups: ["levels", "swings", "fib"] }), event({ targetRefs: [{ kind: "eq-daily", price: 104, group: "fib", knownAt: 0, rationale: "x" }] }));
  assert.strictEqual(r.qualified, true);
  assert.ok(Math.abs(r.plan.stop - 98 * (1 - 0.0002)) < 1e-9);
  assert.ok(Math.abs(r.plan.plannedR - 4 / (100 - r.plan.stop)) < 1e-9);
});

// 2026-09-28: the trader asked why the stop and target sit where they do; this is the sentence the trade detail now reads.
test("the plan carries the stop's own reason and the target's, in words, not just a price", () => {
  const s = spec({ stopKind: "level-pd", targetGroups: ["levels", "swings", "fib"] });
  s.targetRule.firstAtLeastMinimum = true; // the nearer swing is 0.5R away and skipped, same as the test above
  const r = SP.evaluate(s, event());
  assert.strictEqual(r.qualified, true);
  assert.strictEqual(r.plan.target, 104);
  assert.strictEqual(r.plan.stopReference.rationale, "the previous day low");
  assert.strictEqual(r.plan.targetRationale, "the nearest opposing structure beyond the entry: 0.5 Daily");
});

test("the nearest reference below 1.5R fails the trade by default and is skipped with firstAtLeastMinimum", () => {
  const groups = ["levels", "swings", "fib"];
  const plain = SP.evaluate(spec({ stopKind: "level-pd", targetGroups: groups }), event());
  assert.strictEqual(plain.qualified, false);
  assert.match(plain.rejectReason, /below 1.5R/);
  const s2 = spec({ stopKind: "level-pd", targetGroups: groups });
  s2.targetRule.firstAtLeastMinimum = true;
  const skip = SP.evaluate(s2, event());
  assert.strictEqual(skip.qualified, true);
  assert.strictEqual(skip.plan.target, 104); // 101 is 0.5R away and skipped, the 0.5 Daily level is about 2R
});

test("the fib group is only used when the spec asks for it", () => {
  const s = spec({ stopKind: "level-pd", targetGroups: ["levels", "swings"] });
  s.targetRule.firstAtLeastMinimum = true;
  assert.strictEqual(SP.evaluate(s, event()).plan.target, 108);
});

test("a retest entry is a limit at the broken level, and only when the trigger closed beyond it", () => {
  const s = spec({}); s.entryRule = Object.assign({}, s.entryRule, { retestLevel: true });
  const ev = event({ brokenLevel: { price: 97, knownAt: 0 } });
  const r = SP.retraceEvent(s, ev);
  assert.strictEqual(r.entry, 97);
  assert.strictEqual(r.triggerEntry, 100);
  assert.strictEqual(SP.retraceEvent(s, event({ brokenLevel: { price: 101, knownAt: 0 } })), null); // the trigger closed below the level: no retest
  assert.strictEqual(SP.retraceEvent(s, event()), null); // no broken level
  assert.strictEqual(SP.retraceEvent(s, event({ dir: -1, entry: 100, brokenLevel: { price: 103, knownAt: 0 } })).entry, 103);
});

// A retrace-to-FVG entry: a limit at the near edge of the gap the break leg itself left behind (the ICT idea), not a fixed
// fraction of the leg. Near edge: the top of a bullish gap, the bottom of a bearish one, since that is the edge price reaches
// first coming back from the breakout.
test("a retrace-to-FVG entry is a limit at the gap's near edge, and only when the leg actually left one", () => {
  const s = spec({}); s.entryRule = Object.assign({}, s.entryRule, { retraceToFvg: true });
  const long = SP.retraceEvent(s, event({ triggerFvg: { dir: 1, lo: 96, hi: 98 } }));
  assert.strictEqual(long.entry, 98, "a long enters at the gap's top, the edge it retraces to first");
  assert.strictEqual(long.triggerEntry, 100);
  const short = SP.retraceEvent(s, event({ dir: -1, entry: 100, triggerFvg: { dir: -1, lo: 102, hi: 104 } }));
  assert.strictEqual(short.entry, 102, "a short enters at the gap's bottom, the edge it retraces to first");
  assert.strictEqual(SP.retraceEvent(s, event({ triggerFvg: null })), null, "the leg left no gap: nothing to retrace to");
  assert.strictEqual(SP.retraceEvent(s, event({ triggerFvg: { dir: 1, lo: 96, hi: 98 }, isFade: true })), null, "a fade trade has no leg of its own to have left a gap");
});

test("the spec vocabulary accepts the new stop kinds and target group", () => {
  const s = spec({ stopKind: "level-p4h", targetGroups: ["fib"] });
  assert.deepStrictEqual(SP.validateSpec(s), []);
  assert.ok(SP.STOP_KINDS.includes("level-asia"));
});

test("the spec vocabulary accepts an order block or fair value gap stop, and the zones target group", () => {
  for (const k of ["ob-1h", "ob-4h", "fvg-1h", "fvg-4h"]) assert.ok(SP.STOP_KINDS.includes(k), k);
  assert.ok(SP.REF_GROUPS.includes("zones"));
  const s = spec({ stopKind: "ob-1h", targetGroups: ["zones"] });
  assert.deepStrictEqual(SP.validateSpec(s), []);
  const r = SP.evaluate(s, event({
    stopRefs: { "ob-1h": { kind: "ob-1h", price: 95, knownAt: 0, rationale: "the near edge of a 1H demand zone" } },
    targetRefs: [{ kind: "fvg-4h", price: 110, group: "zones", knownAt: 0, rationale: "an unmitigated 4H supply gap" }],
  }));
  assert.strictEqual(r.qualified, true);
  assert.strictEqual(r.plan.target, 110);
});
