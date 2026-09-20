// Tests for the evolutionary tournament. No network, tiny synthetic trades. Run from the submodule root:
//   node --test scanner/test/evolve.test.js
const test = require("node:test");
const assert = require("node:assert");
const V = require("../tools/evolve.js");

const base = V.baselineConfig();
const specOf = (k) => V.MUTABLE.find((m) => m.key === k);

test("the baseline is the current detector settings and is valid", () => {
  assert.deepStrictEqual(Object.keys(base), V.MUTABLE_KEYS);
  assert.deepStrictEqual(V.validateConfig(base), { ok: true, errors: [] });
});

test("locked settings never change over 500 random mutations, and locked or unknown keys are refused", () => {
  const rng = V.makeRng(7);
  let cur = base;
  for (let i = 0; i < 500; i++) {
    cur = V.mutate(cur, rng);
    assert.deepStrictEqual(Object.keys(cur), V.MUTABLE_KEYS, "a mutation adds or drops no key");
    for (const k of V.LOCKED) assert.ok(!(k in cur), `${k} must never appear in a variant`);
    assert.strictEqual(V.validateConfig(cur).ok, true, JSON.stringify(V.validateConfig(cur).errors));
  }
  assert.strictEqual(V.validateConfig({ ...base, fee: 0.001 }).ok, false);
  assert.strictEqual(V.validateConfig({ ...base, minRR: 1.2 }).ok, false);
  assert.strictEqual(V.validateConfig({ ...base, holdMode: "hours" }).ok, false);
  assert.strictEqual(V.validateConfig({ ...base, maxHoldHours: 200 }).ok, false);
  assert.strictEqual(V.validateConfig({ ...base, riskPctAPlus: 0.05 }).ok, false);
  assert.strictEqual(V.validateConfig({ ...base, killzones: ["Asia"] }).ok, false);
  assert.strictEqual(V.validateConfig({ ...base, styles: [] }).ok, false);
});

test("every mutated value stays in bounds: reward never under 1.5R, fee cap never above 0.15R or switched off", () => {
  const rng = V.makeRng(11);
  let cur = base;
  for (let i = 0; i < 500; i++) {
    cur = V.mutate(cur, rng);
    for (const m of V.MUTABLE) {
      if (m.type === "num") assert.ok(cur[m.key] >= m.min - 1e-12 && cur[m.key] <= m.max + 1e-12, `${m.key}=${cur[m.key]}`);
      else assert.ok(m.values.includes(cur[m.key]), `${m.key}=${cur[m.key]}`);
    }
    assert.ok(cur.fixedRR >= 1.5 && cur.capRR >= 1.5);
    assert.ok(cur.maxFeeR > 0 && cur.maxFeeR <= 0.15);
  }
  assert.ok(specOf("fixedRR").min >= 1.5 && specOf("maxFeeR").max <= 0.15);
  assert.strictEqual(V.validateConfig({ ...base, fixedRR: 1.25 }).ok, false);
  assert.strictEqual(V.validateConfig({ ...base, maxFeeR: 0.2 }).ok, false);
  assert.strictEqual(V.validateConfig({ ...base, maxFeeR: 0 }).ok, false);
});

test("a mutation changes exactly one setting and never touches its input", () => {
  const rng = V.makeRng(3);
  const copy = JSON.stringify(base);
  for (let i = 0; i < 100; i++) assert.strictEqual(V.diffFromBaseline(V.mutate(base, rng), base).length, 1);
  assert.strictEqual(JSON.stringify(base), copy);
});

test("a setting the current mode ignores is not mutated (no wasted no-op variants)", () => {
  const rng = V.makeRng(5);
  for (let i = 0; i < 300; i++) assert.notStrictEqual(V.diffFromBaseline(V.mutate(base, rng), base)[0].key, "capRR"); // the target is fixed, so capRR does nothing
});

// ---- synthetic trades: 400 trades spread over time 0..1000, mean r from a function of (config, time)
const T = 1000, N = 400;
const blocks = () => V.splitBlocks(0, T);
const makeTrades = (mean) => Array.from({ length: N }, (_, i) => { const t = (i + 0.5) * (T / N); return { t, r: mean(t) + (i % 2 ? 1 : -1) * 0.5 }; });
const evaluatorOf = (meanFor) => async (configs) => new Map(configs.map((c) => [V.configKey(c), makeTrades((t) => meanFor(c, t))]));
const isBase = (c) => V.configKey(c) === V.configKey(base);
const run = (meanFor, seed = 1) => V.runTournament({ baseline: base, evaluate: evaluatorOf(meanFor), blocks, rng: V.makeRng(seed), populationSize: 8, generations: 3 });

test("the data blocks never overlap and follow each other in time", () => {
  const b = V.splitBlocks(1000, 5000);
  assert.strictEqual(b.train[0], 1000);
  assert.strictEqual(b.train[1], b.select[0]);
  assert.strictEqual(b.select[1], b.holdout[0]);
  assert.ok(b.train[0] < b.train[1] && b.select[0] < b.select[1] && b.holdout[0] < Infinity);
  assert.strictEqual(b.train[1], 3000);
  assert.strictEqual(b.select[1], 4000);
  for (let t = 1000; t < 5200; t += 7) {
    const hits = ["train", "select", "holdout"].filter((k) => V.inBlock(t, b[k]));
    assert.strictEqual(hits.length, 1, `time ${t} lies in exactly one block`);
  }
});

test("fitness is minus infinity below 100 trades and expectancy minus one standard error at 100", () => {
  assert.strictEqual(V.fitness({ n: 99, exp: 5, se: 0 }), -Infinity);
  assert.ok(Math.abs(V.fitness({ n: 100, exp: 0.2, se: 0.05 }) - 0.15) < 1e-12);
  assert.strictEqual(V.fitness(V.summarize([])), -Infinity);
});

test("seeded runs are reproducible", async () => {
  const mean = (c) => (c.gateMode === "h1sw" ? 0.1 : c.execTf === "m15" ? 0.05 : 0);
  const a = await run(mean, 42), b = await run(mean, 42);
  assert.deepStrictEqual(a.rows, b.rows);
  assert.strictEqual(a.tested, b.tested);
  assert.strictEqual(V.configKey(a.finalists[0].config), V.configKey(b.finalists[0].config));
  const r1 = V.makeRng(9), r2 = V.makeRng(9);
  assert.deepStrictEqual([r1(), r1(), r1()], [r2(), r2(), r2()]);
  const r3 = V.makeRng(10);
  assert.notStrictEqual(V.makeRng(9)(), r3());
});

test("the baseline stays in the population in every generation, even when it is the worst", async () => {
  const res = await run((c) => (isBase(c) ? -1 : 0.1));
  assert.strictEqual(res.rows.length, 3);
  assert.ok(res.rows.every((r) => r.hasBaseline));
  assert.ok(res.rows.every((r) => Number.isFinite(r.baselineFitness)), "the baseline is scored in every generation");
  assert.strictEqual(res.baselineTrain.n, N / 2);
});

test("a variant that ties with the baseline is not a finalist, and nobody beating select means no holdout is scored", async () => {
  const res = await run(() => 0.1);
  assert.strictEqual(res.finalists.length, 0);
  assert.strictEqual(res.champion, null);
  assert.strictEqual(res.holdout, null, "the holdout is never scored when nobody reached it");
  assert.strictEqual(res.verdict.pass, false);
});

test("a variant that wins on train and select but loses on the holdout can never pass", async () => {
  const res = await run((c, t) => (isBase(c) ? 0 : t < 750 ? 0.3 : -0.6));
  assert.ok(res.champion, "it beats the control on train and select");
  assert.ok(res.holdout.champion.exp < res.holdout.baseline.exp);
  assert.strictEqual(res.verdict.pass, false);
  assert.match(res.verdict.reasons.join(" "), /does not beat the control on the holdout/);
});

test("a variant that wins on all three blocks by a clear margin passes", async () => {
  const res = await run((c) => (isBase(c) ? 0 : 0.4));
  assert.ok(res.champion);
  assert.strictEqual(res.verdict.pass, true);
  assert.ok(res.verdict.lowerBound > 0);
});

test("the verdict rule: a gain inside one standard error, too few trades, or no gain never passes", () => {
  const ok = { n: 300, exp: 0.3, se: 0.02 }, ctl = { n: 300, exp: 0, se: 0.02 };
  assert.strictEqual(V.decideVerdict(ok, ctl).pass, true);
  assert.strictEqual(V.decideVerdict({ ...ok, exp: 0.02 }, ctl).pass, false);
  assert.strictEqual(V.decideVerdict({ ...ok, exp: -0.1 }, ctl).pass, false);
  assert.strictEqual(V.decideVerdict({ ...ok, n: 99 }, ctl).pass, false);
  assert.strictEqual(V.decideVerdict(ok, { ...ctl, n: 50 }).pass, false);
  assert.strictEqual(V.decideVerdict(null, ctl).pass, false);
});

test("the report names the verdict, lists the guards and has no em dash", async () => {
  const meta = { when: "2026-09-21 09:00", coins: ["BTC"], days: 700, population: 8, generations: 3, seed: 1, baseline: base };
  const md = V.buildReport(await run((c) => (isBase(c) ? 0 : 0.4)), meta);
  assert.match(md, /PASS \(propose to the trader\)/);
  assert.match(md, /Multiple testing note/);
  assert.match(md, /never edits the detector/);
  assert.ok(!md.includes(String.fromCharCode(0x2014)));
  const none = V.buildReport(await run(() => 0.1), meta);
  assert.match(none, /NO CHANGE \(nothing beat the baseline on unseen data\)/);
});
