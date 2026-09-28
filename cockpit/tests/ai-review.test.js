// The optional AI opinion (engine/ai-review.js): badges, the compact snapshot, and the AI take alert that needs Nexus and
// Claude to agree. The server side (running Claude, validation, timeouts, duplicates) is in test_ai_review.py.
// Run: node --test cockpit/tests/ai-review.test.js
const test = require("node:test");
const assert = require("node:assert");
const AI = require("../engine/ai-review.js");
const J = require("../engine/journal-rules.js");

const NOW = Date.UTC(2026, 8, 24, 9, 0);
const row = (o) => Object.assign({ key: "ALGO|x|1", coin: "ALGO", sess: "London", dir: 1, grade: "A+", trust: "take", expR: 0.3, rank: 1, evidence: { state: "supported" }, styleId: "killzone-sweep", tf: "15m", entry: 0.1, stop: 0.098, target: 0.105,
  facts: { dSw: 1, h4Sw: -1, h1Sw: 1, h4Int: 1, h1Int: 1, int15: 1, int5: 1, ema4h: 0, ema15: 1, ema5: 1, er4h: 0.4, volRank: 0.5, rsi: 52, rsiPrev: 48, volRatio: 1.6, volBackLong: 1.8 } }, o);
const done = (o) => Object.assign({ setupId: "ALGO|x|1", status: "done", decision: "take", confidence: 0.8, reason: "Clean sweep with volume.", risks: ["NY open"], levels: { entry: 0.1, stop: 0.098, target: 0.105 } }, o);
const ledger = () => { const m = new Map(); return { has: (k) => m.has(k), add: (k, t) => m.set(k, t), isFirstRun: () => m.size === 0 }; };

test("ai: a setup without a review, or with one still running, is Pending", () => {
  assert.strictEqual(AI.badgeOf(undefined).state, "pending");
  assert.strictEqual(AI.badgeOf({ status: "pending" }).label, "Pending");
});

test("ai: every valid decision gets its own badge, with the reason and the risks in the tooltip", () => {
  for (const d of ["take", "watch", "skip", "review"]) {
    const b = AI.badgeOf(done({ decision: d }));
    assert.strictEqual(b.state, d);
    assert.match(b.tip, /Clean sweep with volume\. Risks: NY open/);
  }
  assert.strictEqual(AI.badgeOf(done({ decision: "take" })).confidence, 0.8);
});

test("ai: a malformed, failed or timed out review is Unavailable, never a decision", () => {
  assert.strictEqual(AI.badgeOf(done({ decision: "buy" })).state, "unavailable");
  assert.strictEqual(AI.badgeOf({ status: "unavailable", error: "Claude took longer than the time limit" }).state, "unavailable");
  assert.match(AI.badgeOf({ status: "unavailable", error: "Claude Code was not found" }).tip, /not found/);
  assert.strictEqual(AI.badgeOf({ status: "weird" }).state, "unavailable");
});

test("ai: the AI take alert needs Nexus to allow it, Claude to say take, enough confidence and no safety rule broken", () => {
  const ok = { enabled: true, nexusAllowed: true, threshold: 0.7 };
  assert.strictEqual(AI.aiAlertAllowed(row(), done(), ok), true);
  assert.strictEqual(AI.aiAlertAllowed(row(), done(), { ...ok, nexusAllowed: false }), false, "Nexus does not allow it");
  assert.strictEqual(AI.aiAlertAllowed(row(), done(), { ...ok, enabled: false }), false, "the feature is off");
  for (const d of ["watch", "skip", "review"]) assert.strictEqual(AI.aiAlertAllowed(row(), done({ decision: d }), ok), false, d);
  assert.strictEqual(AI.aiAlertAllowed(row(), done({ confidence: 0.69 }), ok), false, "below the threshold");
  assert.strictEqual(AI.aiAlertAllowed(row(), done({ confidence: 0.9 }), { ...ok, threshold: 0.95 }), false, "the threshold is a setting");
  assert.strictEqual(AI.aiAlertAllowed(row(), done(), { ...ok, safetyBlock: true }), false, "the day's risk is used up");
  assert.strictEqual(AI.aiAlertAllowed(row({ evidence: { state: "negative" } }), done(), ok), false, "the evidence policy fails");
  assert.strictEqual(AI.aiAlertAllowed(row({ evidence: { state: "insufficient" } }), done(), ok), false, "insufficient evidence fails by default");
  assert.strictEqual(AI.aiAlertAllowed(row({ evidence: { state: "insufficient" } }), done(), { ...ok, evidencePolicy: ["insufficient"] }), true, "the policy is a setting");
  assert.strictEqual(AI.aiAlertAllowed(row({ evidence: undefined }), done(), ok), false, "no evidence, no AI alert");
  assert.strictEqual(AI.aiAlertAllowed(row({ evidence: { state: "mixed" } }), done(), ok), true);
  assert.strictEqual(AI.aiAlertAllowed(row(), { status: "pending" }, ok), false, "still pending");
  assert.strictEqual(AI.aiAlertAllowed(row(), { status: "unavailable" }, ok), false, "unavailable");
  assert.strictEqual(AI.aiAlertAllowed(row(), undefined, ok), false, "no review");
  assert.strictEqual(AI.aiAlertAllowed(row(), done({ setupId: "other" }), ok), false, "a review of another setup");
  assert.strictEqual(AI.aiAlertAllowed(row({ stop: 0.097 }), done(), ok), false, "the levels changed since the review");
});

test("ai: each AI take alerts once, shared through the ledger, and a Skip never alerts", () => {
  const L = ledger(), valid = [row(), row({ key: "BTC|y|1", coin: "BTC" })];
  const reviews = { "ALGO|x|1": done(), "BTC|y|1": done({ setupId: "BTC|y|1", decision: "skip" }) };
  const first = AI.planAiAlerts({ valid, reviews, ledger: L, enabled: true, threshold: 0.7, now: NOW });
  assert.deepStrictEqual(first.map((r) => r.key), ["ALGO|x|1"]);
  assert.strictEqual(AI.planAiAlerts({ valid, reviews, ledger: L, enabled: true, threshold: 0.7, now: NOW }).length, 0, "no second alert");
  assert.ok(L.has("ai|ALGO|x|1") && !L.has("ai|BTC|y|1"));
});

test("ai: a Skip never removes a setup, the list Nexus allows is the same with or without reviews", () => {
  const rows = [row({ time: NOW - 10 * 60000, entryTime: NOW - 10 * 60000, execTf: "m15", outcome: "open", rewardR: 2.6 })];
  const plan = J.planWatch({ rows, journalIds: new Set(), ledger: ledger(), now: NOW, freshMs: 3600000 });
  const reviews = { "ALGO|x|1": done({ decision: "skip", confidence: 0.99 }) };
  AI.planAiAlerts({ valid: plan.valid, reviews, ledger: ledger(), enabled: true, threshold: 0.7, now: NOW });
  assert.strictEqual(plan.valid.length, 1);
  assert.strictEqual(AI.badgeOf(reviews["ALGO|x|1"]).state, "skip");
});

test("ai: the snapshot is compact: the setup, its facts, a few numbers from the journal, never the journal itself", () => {
  const journal = Array.from({ length: 800 }, (_, i) => ({ id: "j" + i, coin: i % 2 ? "ALGO" : "BTC", sess: "London", dir: 1, status: "closed", rMultiple: i % 3 ? -1 : 2.5, time: NOW - i * 3600000, notes: "private note ".repeat(20), exitKind: "stop" }));
  const s = AI.buildSnapshot(row(), { now: NOW, confirmedAt: NOW - 60000, journal, feePerSide: 0.0005 });
  assert.strictEqual(s.version, AI.SNAPSHOT_VERSION);
  assert.strictEqual(s.setupId, "ALGO|x|1");
  assert.strictEqual(s.direction, "long");
  assert.deepStrictEqual([s.entry, s.stop, s.target], [0.1, 0.098, 0.105]);
  assert.strictEqual(s.nexus.grade, "A+");
  assert.strictEqual(s.structure.swing.h4, "against");
  assert.deepStrictEqual(s.rsi, { trigger: 52, before: 48 });
  assert.strictEqual(s.volume.moveBackVsSweep, 1.8);
  assert.strictEqual(s.rewardRisk, 2.5);
  assert.ok(s.journal.comparable.length <= 5);
  const text = JSON.stringify(s);
  assert.ok(text.length < 3000, "small enough for a short prompt: " + text.length);
  assert.ok(!/private note/.test(text), "no journal notes");
});
