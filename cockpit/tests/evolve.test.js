// The strategy evolution (tools/evolve.js): genomes stay inside the trader's system, the weakest are deleted, the best are
// copied with small changes, and fitness only comes from R after fees on the training months. No network, synthetic trades.
// Run: node --test cockpit/tests/evolve.test.js
const test = require("node:test");
const assert = require("node:assert");
const V = require("../tools/evolve.js");

const vocab = ["d-with", "d-against", "h4-with", "trend4h-clean", "trend4h-choppy", "kzreact-with", "volume-high"];

test("every genome stays inside the system: the four setups, a target of 1.5R to 3R, at most three rule features and two skips", () => {
  const R = V.rng(7);
  let g = V.randomGenome(R, vocab);
  for (let i = 0; i < 2000; i++) {
    g = V.mutate(g, R, vocab);
    assert.ok(g.styles.length >= 1 && g.styles.every((s) => V.STYLES.includes(s)));
    assert.ok(V.TARGETS.includes(g.rr) && g.rr >= 1.5);
    assert.ok(g.rule.length <= 3 && g.skip.length <= 2);
    assert.ok(!g.skip.some((x) => g.rule.includes(x)), "a feature is never both required and skipped");
  }
});

test("a genome becomes a setting the backtest and the Progress page understand, and a plain sentence", () => {
  const g = { styles: ["killzone-sweep", "poi-reversal"], rr: 2.5, rule: ["trend4h-choppy", "d-against"], skip: ["volume-low"] };
  assert.strictEqual(V.settingOf(g), "styles=killzone-sweep+poi-reversal,fixedRR=2.5,onlyWhen=d-against&trend4h-choppy,skipWhen=volume-low");
  assert.match(V.describe(g), /target 2\.5R; only when Daily bias against the trade, 4H trend choppy; skip when low volume on the trigger candle/);
});

test("evolution finds the pattern that wins in the training months and keeps improving", () => {
  // trades win only when the Daily bias is with the trade and the 4H trend is clean; everything else loses
  const R = V.rng(3), pools = {};
  for (const rr of V.TARGETS) {
    pools[rr] = [];
    for (let i = 0; i < 3000; i++) {
      const names = new Set([R() < 0.5 ? "d-with" : "d-against", R() < 0.33 ? "trend4h-clean" : R() < 0.5 ? "trend4h-choppy" : "trend4h-mixed", R() < 0.3 ? "volume-high" : "volume-low"]);
      const good = names.has("d-with") && names.has("trend4h-clean");
      const win = R() < (good ? 0.6 : 0.3);
      pools[rr].push({ time: i, part: "train", half: i % 2 ? "train1" : "train2", styleId: V.STYLES[i % 4], names, rMultiple: win ? rr : -1.05 });
    }
  }
  const { final, history } = V.evolve(pools, { generations: 25, population: 40, seed: 5 });
  const best = final[0];
  assert.ok(best.rule.includes("d-with") && best.rule.includes("trend4h-clean"), "found: " + best.rule.join("&"));
  assert.ok(best.train.mean > 0.3);
  assert.ok(history[history.length - 1].best >= history[0].best, "the best never gets worse: the elite survives");
});
