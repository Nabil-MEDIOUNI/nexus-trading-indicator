// The ranking: expected R from the track record of trades with the same conditions, shrunk when a condition holds few
// trades, and a trust level (take or maybe). Run: node --test cockpit/tests/ranking.test.js
const test = require("node:test");
const assert = require("node:assert");
const R = require("../engine/ranking.js");

const model = (trades) => trades.reduce((m, t) => R.addTrade(m, t), R.emptyModel());
const many = (n, t) => Array.from({ length: n }, () => ({ ...t }));
const facts = (o) => Object.assign({ dSw: 1, h4Sw: 1, h1Sw: 1, h4Int: 1, er4h: 0.5, volRank: 0.5 }, o);
const T = (o) => Object.assign({ styleId: "killzone-sweep", grade: "A", sess: "London", coin: "BTC", dir: 1, facts: facts({}) }, o);

test("ranking: with no history the expected R is zero and the reason says so", () => {
  const [r] = R.rankSetups([T({ key: "a" })], R.emptyModel());
  assert.strictEqual(r.expR, 0);
  assert.strictEqual(r.rankWhy, "No history yet.");
  assert.strictEqual(r.trust, "maybe");
});

test("ranking: a condition that did better lifts the expected R, one that did worse lowers it", () => {
  const m = model([...many(2000, T({ rMultiple: 0.2 })), ...many(2000, T({ facts: facts({ h4Int: -1 }), rMultiple: -0.3 }))]);
  const withH4 = R.expectedR(m, T({})), against = R.expectedR(m, T({ facts: facts({ h4Int: -1 }) }));
  assert.ok(withH4.expR > 0.1, withH4.expR);
  assert.ok(against.expR < -0.1, against.expR);
  assert.strictEqual(withH4.parts.find((p) => p.id === "h4int").text, "4H with you");
});

test("ranking: three lucky trades on a coin cannot move the score much (shrinkage)", () => {
  const m = model([...many(3000, T({ rMultiple: -0.05 })), ...many(3, T({ coin: "JTO", rMultiple: 1.4 }))]);
  const e = R.expectedR(m, T({ coin: "JTO" }));
  assert.ok(e.expR < 0.0, "three wins barely count, got " + e.expR);
});

test("ranking: unknown conditions (a journal trade without facts) are simply left out", () => {
  const m = model(many(500, T({ rMultiple: 0.1 })));
  const e = R.expectedR(m, { styleId: "killzone-sweep", grade: "A", sess: "London", coin: "BTC", dir: 1 });
  assert.ok(Math.abs(e.expR - 0.1) < 0.05, e.expR);
  assert.ok(!e.parts.some((p) => p.id === "h4int"));
});

test("ranking: trust tiers follow the expected R (no Skip since engine 2026-09-24-b), take first, then by expected R, reward, time left", () => {
  const m = model([...many(3000, T({ rMultiple: 0.3 })), ...many(3000, T({ styleId: "killzone-level-retest", facts: facts({ h4Int: -1 }), rMultiple: -0.3 }))]);
  const rows = [
    { key: "bad", ...T({ styleId: "killzone-level-retest", facts: facts({ h4Int: -1 }) }), rewardR: 1.6 },
    { key: "good", ...T({}), rewardR: 1.6 },
    { key: "good2", ...T({}), rewardR: 2.0 },
  ];
  const out = R.rankSetups(rows, m, () => 0);
  assert.deepStrictEqual(out.map((r) => [r.key, r.rank, r.trust]), [["good2", 1, "take"], ["good", 2, "take"], ["bad", 3, "maybe"]]);
  assert.match(out[0].rankWhy, /^Expected about \+0\.\d\dR per trade from 6000 similar trades, evidence insufficient\. Helps: /);
  assert.ok(!/(Take|Maybe|Skip)/.test(out[0].rankWhy), "no one-word verdict in the words the trader reads");
  assert.ok(out[2].rankBad.length > 0);
});

test("ranking: the journal adds to the backtest", () => {
  const bt = model(many(1000, T({ rMultiple: 0 })));
  const j = model(many(400, T({ rMultiple: 0.5 })));
  assert.ok(R.expectedR(R.merge(bt, j), T({})).expR > R.expectedR(bt, T({})).expR);
});

test("ranking: the cut points are the detector's, so a mixed 4H trend means the same in the filter and in the ranking", () => {
  const S = require("../engine/detector.js");
  assert.deepStrictEqual(R.DEFAULT_CUTS, { er4h: S.DEFAULTS.trendCuts, volRank: S.DEFAULTS.volCuts });
  const m = R.emptyModel();
  R.addTrade(m, T({ facts: facts({ er4h: 0.35 }), rMultiple: 1 }));
  assert.ok(m.buckets["trend4h=clean"]);
});

test("evidence: supported, mixed, negative and insufficient from the last year, the year before and the last 90 days", () => {
  const T0 = { styleId: "killzone-sweep", grade: "A+", sess: "London" };
  const build = (main, hold, recent) => {
    const m = R.emptyModel();
    for (const [part, [n, r]] of Object.entries({ main, hold, recent })) for (let i = 0; i < n; i++) R.addEvidence(m, Object.assign({ rMultiple: r }, T0), part);
    return m;
  };
  assert.strictEqual(R.evidenceOf(build([40, 0.3], [30, 0.2], [10, 0.1]), T0).state, "supported");
  assert.strictEqual(R.evidenceOf(build([40, 0.3], [30, -0.2], [10, 0.1]), T0).state, "mixed");
  assert.strictEqual(R.evidenceOf(build([40, 0.3], [30, 0.2], [10, -0.4]), T0).state, "mixed", "a bad recent period is not supported");
  assert.strictEqual(R.evidenceOf(build([40, -0.3], [30, -0.2], [10, 0.5]), T0).state, "negative");
  assert.strictEqual(R.evidenceOf(build([40, 0.3], [30, 0.2], [3, 0.1]), T0).state, "insufficient", "too few recent trades");
  assert.strictEqual(R.evidenceOf(build([10, 0.9], [30, 0.2], [10, 0.1]), T0).state, "insufficient", "too few in the main sample");
  const ev = R.evidenceOf(build([40, 0.3], [30, 0.2], [10, 0.1]), T0);
  assert.deepStrictEqual([ev.n, ev.holdN, ev.recentN], [40, 30, 10]);
  assert.ok(Math.abs(ev.mean - 0.3) < 1e-9 && Math.abs(ev.hold - 0.2) < 1e-9 && Math.abs(ev.recent - 0.1) < 1e-9);
  assert.deepStrictEqual(ev.required, { main: 30, hold: 10, recent: 10 });
  assert.strictEqual(ev.comparableTrades, 40);
  assert.strictEqual(R.evidenceOf(R.emptyModel(), T0).state, "insufficient", "no evidence at all");
});

test("evidence: every ranked setup carries its evidence, expected result and sample", () => {
  const m = R.emptyModel();
  for (let i = 0; i < 30; i++) { const t = T({ rMultiple: 0.2 }); R.addTrade(m, t); R.addEvidence(m, t, "main"); R.addEvidence(m, t, "hold"); R.addEvidence(m, t, "recent"); }
  const [r] = R.rankSetups([{ key: "a", ...T({}) }], m, () => 0);
  assert.strictEqual(r.evidence.state, "supported");
  assert.strictEqual(r.evidence.n, 30);
  assert.ok(Number.isFinite(r.expR));
});
