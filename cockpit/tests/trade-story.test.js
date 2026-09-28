// The journal in words (engine/trade-story.js) and the rules of the improvement loop (engine/evidence.js).
// Run: node --test cockpit/tests/trade-story.test.js
const test = require("node:test");
const assert = require("node:assert");
const T = require("../engine/trade-story.js");
const V = require("../engine/evidence.js");

const HOUR = 3600000, t0 = Date.UTC(2026, 8, 23, 18, 0);
const struct = (bias, internal, ema) => ({ bias, trend: bias, internal, ema, swings: [] });
const entry = {
  id: "X", coin: "XRP", dir: -1, pattern: "Broken level retest", grade: "A", sess: "NYPM", status: "closed", outcome: "loss", exitKind: "stop",
  rMultiple: -1.11, resolvedTime: t0 + 4 * HOUR, closedAt: (t0 + 4 * HOUR) / 1000,
  snapshot: { sweptLabel: "broke the NY AM low 1.5 and held", scenario: "broke low, holding", confluences: ["1H swing agrees"] },
  context: {
    at: t0, structure: { d: struct(1, null, null), h4: struct(1, -1, 0), h1: struct(-1, -1, -1), m15: struct(-1, -1, -1), m5: struct(-1, -1, -1) },
    facts: { dSw: 1, h4Sw: 1, h1Sw: -1, h4Int: 1, er4h: 0.2, volRank: 0.9 }, trust: "skip", expR: -0.13,
    placement: { stopSide: [{ kind: "NY PM high", r: 0.95, protectedByStop: true }, { kind: "previous 4H high", r: 1.1, protectedByStop: false }],
      targetSide: [{ kind: "previous Daily low", r: 0.19, beforeTarget: true }, { kind: "4H swing low", r: 0.8, beforeTarget: true }] },
  },
  exitContext: { changed: [{ tf: "m15", field: "internal", name: "internal structure", from: -1, to: 1 }] },
  afterExit: { verdict: "stop-was-right", text: "The stop was right: price ran 1R further against the trade 50 minutes after the stop." },
};

test("the story says why the Cockpit took the trade, what changed and what to learn", () => {
  const s = T.storyOf(entry);
  const all = s.entry.join(" ");
  assert.match(all, /Broken level retest, grade A, NY PM\. Price broke the NY AM low 1\.5 and held\./);
  assert.match(all, /Swing structure: Daily up, 4H up, 1H down, 15m down \(the trade is short\)\./);
  assert.match(all, /Higher timeframes with the trade: 1H \(1 of 3\)\./);
  assert.match(all, /4H internal structure was against the trade\./);
  assert.match(all, /Market: 4H trend mixed, volatility wild\./);
  assert.match(all, /Trust at the entry: Skip \(similar trades averaged -0\.13R\)\./);
  assert.match(all, /Stop beyond the NY PM high \(0\.95R from the entry\)\./);
  assert.match(all, /just before the previous 4H high/);
  assert.match(all, /The entry sat right at the previous Daily low/);
  assert.match(s.exit.join(" "), /Closed at the stop loss -1\.11R\. Held 4h 0m\. Changed while the trade ran: 15m internal structure down to up\./);
  assert.ok(s.learn.some((l) => /The stop did its job/.test(l)));
  for (const tag of ["4h-against", "4h-internal-against", "trend4h-mixed", "vol-wild", "trust-skip", "entry-at-level", "level-before-target", "stop-before-level", "exit-stop", "structure-turned", "stop-was-right", "grade-A", "kz-NYPM"]) assert.ok(s.tags.includes(tag), tag);
});

test("entry tags are the ones known at the entry", () => {
  const tags = T.storyOf(entry).tags.filter(T.isEntryTag);
  assert.ok(tags.includes("stop-before-level") && tags.includes("trend4h-mixed"));
  assert.ok(!tags.some((t) => ["exit-stop", "stop-was-right", "structure-turned", "fast-stop"].includes(t)));
});

test("a trade without a saved context still gets a short story, and an open trade has no exit part", () => {
  const s = T.storyOf({ dir: 1, pattern: "Killzone sweep + CHoCH", grade: "A+", sess: "London", status: "open", snapshot: {} });
  assert.deepStrictEqual(s.entry, ["Killzone sweep + CHoCH, grade A+, London."]);
  assert.deepStrictEqual([s.exit, s.learn], [[], []]);
});

test("the exit context lists what turned between the entry and the exit", () => {
  const X = { contextAt: () => ({ killzone: "Asia", structure: { m15: struct(-1, 1, -1), h1: struct(-1, -1, -1) }, levels: {}, atr: {} }) };
  const xc = T.exitContextAt(X, null, t0, null, entry.context);
  assert.deepStrictEqual(xc.changed, [{ tf: "m15", field: "internal", name: "internal structure", from: -1, to: 1 }]);
  assert.strictEqual(xc.killzone, "Asia");
});

// ---- evidence ladder
const DAY = 86400000, start = Date.UTC(2024, 0, 1);
const trades = (n, days, r) => Array.from({ length: n }, (_, i) => ({ time: start + Math.floor((i * days * DAY) / n), rMultiple: typeof r === "function" ? r(i) : r }));

test("a candidate better in every block, recently and on the holdout is ready", () => {
  const ctl = trades(800, 400, (i) => (i % 5 < 2 ? 1.5 : -1)); // 40 percent wins
  const cand = ctl.filter((t, i) => i % 5 !== 4); // drops a loser from every group of five
  const j = V.judge(ctl, cand, { holdout: { control: ctl, candidate: cand } });
  assert.strictEqual(j.verdict, "ready");
  assert.strictEqual(j.blocksWon, 4);
  assert.ok(j.gain > 0.2);
});

test("the holdout vetoes a candidate that only worked on the study window", () => {
  const ctl = trades(800, 400, (i) => (i % 5 < 2 ? 1.5 : -1)), cand = ctl.filter((t, i) => i % 5 !== 4);
  const holdCtl = trades(400, 400, (i) => (i % 2 ? 1.5 : -1));
  const worse = holdCtl.filter((t, i) => !(i % 2) || i % 4 === 1); // on the holdout it drops half of the winners
  const j = V.judge(ctl, cand, { holdout: { control: holdCtl, candidate: worse } });
  assert.strictEqual(j.verdict, "reject");
  assert.ok(j.holdoutGain < 0);
});

test("a filter that keeps too few trades and makes less R in total is not ready", () => {
  const ctl = trades(800, 400, (i) => (i % 5 < 2 ? 1.5 : -1));
  const tiny = ctl.filter((t, i) => i % 10 === 0); // 10 percent of the trades, all winners
  const j = V.judge(ctl, tiny);
  assert.ok(j.keepShare < 0.4);
  assert.notStrictEqual(j.verdict, "ready");
});

test("tag table and forward check", () => {
  const list = trades(400, 400, (i) => (i % 2 ? 1 : -1)).map((t, i) => Object.assign(t, { tags: i % 2 ? ["good"] : ["bad"] }));
  const tb = V.tagTable(list, (t) => t.tags);
  const bad = tb.find((r) => r.tag === "bad");
  assert.strictEqual(bad.with.all.exp, -1);
  assert.strictEqual(bad.worseBlocks, 4);
  assert.strictEqual(V.forwardCheck(trades(5, 10, 1), 0).status, "collecting");
  assert.strictEqual(V.forwardCheck(trades(40, 40, (i) => (i % 4 ? -1 : 0.5)), 0.2).status, "below");
  assert.strictEqual(V.forwardCheck(trades(40, 40, (i) => (i % 2 ? -1 : 1.5)), 0.2).status, "in-line");
});
