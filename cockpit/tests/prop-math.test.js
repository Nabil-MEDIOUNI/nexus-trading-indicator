// The math of prop evaluations: expectancy, the break-even win rate, consecutive-loss odds, and the order-sensitive pass
// probability (engine/prop-math.js). Where the trader's source video worked a number by hand, the test checks that number.
const test = require("node:test");
const assert = require("node:assert");
const M = require("../engine/prop-math.js");

test("expectancy: win rate times the average win minus the loss rate times the average loss", () => {
  assert.strictEqual(M.expectancyR({ winRate: 0.5, avgWinR: 1, avgLossR: 1 }), 0); // 1:1 at 50%: break even
  assert.ok(Math.abs(M.expectancyR({ winRate: 0.6, avgWinR: 3, avgLossR: 1 }) - 1.4) < 1e-9); // the video's 60% / 3:1 example
  assert.ok(M.expectancyR({ winRate: 0.4, avgWinR: 1, avgLossR: 1 }) < 0); // 40% at 1:1 loses
  assert.strictEqual(M.expectancyR({ winRate: NaN, avgWinR: 1, avgLossR: 1 }), null);
});

test("break-even win rate: 1/(1+R), matching the video's worked examples (50% at 1:1, 33% at 2:1, 25% at 3:1)", () => {
  assert.ok(Math.abs(M.breakEvenWinRate(1) - 0.5) < 1e-9);
  assert.ok(Math.abs(M.breakEvenWinRate(2) - 1 / 3) < 1e-9);
  assert.ok(Math.abs(M.breakEvenWinRate(3) - 0.25) < 1e-9);
});

test("chance of n losses in a row: (1 - win rate) ^ n, matching the video's numbers at 4 losses", () => {
  assert.ok(Math.abs(M.consecutiveLossChance(0.45, 4) - 0.0915) < 0.001); // "about 9.2%"
  assert.ok(Math.abs(M.consecutiveLossChance(0.55, 4) - 0.041) < 0.001); // "4.1%"
  assert.ok(Math.abs(M.consecutiveLossChance(0.65, 4) - 0.015) < 0.001); // "1.5%"
});

// The video's own point: the same wins and losses in a different order can pass or fail the same account. Ten trades, six
// wins of 1R and four losses of 1R (break-even expectancy at 1:1), one order front-loads the losses, the other the wins.
test("order changes the outcome even with the exact same trades: the video's ten-trade example", () => {
  const rules = { targetPct: 3, maxDrawdownPct: 2, dailyLossPct: 10, riskPct: 1, tradesPerDay: 10 }; // no daily cap in play: this is about order, not the daily rule
  const wins = Array(6).fill(1), losses = Array(4).fill(-1);
  const lossesFirst = [...losses, ...wins]; // -4 hits the -2 floor before any win arrives
  const winsFirst = [...wins, ...losses]; // +3 hits the target before the losses arrive
  assert.strictEqual(M.runOnce(lossesFirst, rules).outcome, "fail");
  assert.strictEqual(M.runOnce(winsFirst, rules).outcome, "pass");
});

test("the daily loss cap stops the day, it does not end the account", () => {
  // Six half-R losses (-3R total), a 1R daily cap, and a target and drawdown far enough away that only the daily rule decides
  // anything: two losses a day reach the cap, so no single simulated day ever loses more than dailyLossPct, and it takes at
  // least three days to place all six trades (never ending the account outright, just pausing it for the day).
  const rules = { targetPct: 100, maxDrawdownPct: 20, dailyLossPct: 1, riskPct: 1, tradesPerDay: 10 };
  const r = M.runOnce(Array(6).fill(-0.5), rules);
  assert.strictEqual(r.outcome, "undecided"); // never reaches the (unreachable) target or the (distant) drawdown floor
  assert.strictEqual(r.trades, 6);
  assert.ok(r.worstDayLoss >= -1 - 1e-9, `no day should lose more than the 1R cap, worst was ${r.worstDayLoss}`);
  assert.ok(r.days >= 3, `six half-R losses at two a day need at least three days, got ${r.days}`);
});

test("a trailing drawdown floor rises with the peak; a static one never does", () => {
  const base = { targetPct: 10, maxDrawdownPct: 2, dailyLossPct: 10, riskPct: 1, tradesPerDay: 10 };
  const seq = [3, -4]; // +3 then a 4R loss: equity ends at -1
  assert.strictEqual(M.runOnce(seq, Object.assign({}, base, { drawdownType: "static" })).outcome, "undecided"); // floor stays at -2, -1 never breaches it
  assert.strictEqual(M.runOnce(seq, Object.assign({}, base, { drawdownType: "trailing" })).outcome, "fail"); // floor follows the +3 peak to +1, -1 breaches it
});

test("simulate refuses to guess a prop firm's rules: every threshold must be given explicitly", () => {
  assert.throws(() => M.simulate({ sample: [1, -1], rules: { maxDrawdownPct: 2, dailyLossPct: 1, riskPct: 1 } }), /targetPct/);
});

test("simulate: reproducible from its seed, and a positive edge with modest risk passes far more than it fails", () => {
  const rules = { targetPct: 6, maxDrawdownPct: 4, dailyLossPct: 1, riskPct: 0.33 };
  const a = M.simulate({ model: { winRate: 0.35, avgWinR: 2.5, avgLossR: 1, n: 300 }, rules, runs: 500, seed: 7 });
  const b = M.simulate({ model: { winRate: 0.35, avgWinR: 2.5, avgLossR: 1, n: 300 }, rules, runs: 500, seed: 7 });
  assert.deepStrictEqual(a, b, "the same seed must give the exact same result");
  assert.ok(a.passRate > a.failRate, `expected more passes than fails at a real edge and small risk, got pass ${a.passRate} fail ${a.failRate}`);
});

test("simulate: a losing edge fails far more than it passes, at the same risk", () => {
  const rules = { targetPct: 6, maxDrawdownPct: 4, dailyLossPct: 1, riskPct: 0.33 };
  const r = M.simulate({ model: { winRate: 0.3, avgWinR: 1, avgLossR: 1, n: 300 }, rules, runs: 500, seed: 7 });
  assert.ok(r.failRate > r.passRate, `expected more fails than passes at a losing edge, got pass ${r.passRate} fail ${r.failRate}`);
});

test("simulate: a real sample of R multiples works the same way as a synthetic model", () => {
  const sample = Array.from({ length: 60 }, (_, i) => (i % 3 === 0 ? 2.5 : -1)); // 1 in 3 wins at 2.5R: positive expectancy
  const rules = { targetPct: 6, maxDrawdownPct: 4, dailyLossPct: 1, riskPct: 0.33 };
  const r = M.simulate({ sample, rules, runs: 400, seed: 3 });
  assert.ok(r.runs === 400 && r.passRate + r.failRate + r.undecidedRate > 0.999);
});
