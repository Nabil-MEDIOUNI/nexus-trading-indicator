// The Reports' numbers (engine/reports.js, D92): the evaluation meter in R, the equity curve and its drawdown, the spread of
// results, the setups' records; every one says how many trades it rests on. Run: node --test cockpit/tests/reports.test.js
const test = require("node:test");
const assert = require("node:assert");
const R = require("../engine/reports.js");

const H = 3600000, DAY = 24 * H;
const t0 = Date.UTC(2026, 9, 5, 8); // Mon 5 Oct 2026 10:00 Berlin
const trade = (k, r, name, at) => ({ id: "t" + k, R: r, name, exitAt: at == null ? t0 + k * H : at });

test("the equity curve in R by trade, with the drawdown from its peak", () => {
  const e = R.equity([trade(1, 1.5), trade(2, -1), trade(3, -1), trade(4, 2)]);
  assert.deepStrictEqual(e.map((x) => [x.n, x.cum, x.dd]), [[1, 1.5, 0], [2, 0.5, -1], [3, -0.5, -2], [4, 1.5, 0]]);
  assert.strictEqual(R.maxDrawdown(e), -2);
  assert.deepStrictEqual(R.equity([]), []);
  // in the order the trades closed, whatever order they came in
  assert.deepStrictEqual(R.equity([trade(2, -1), trade(1, 1.5)]).map((x) => x.id), ["t1", "t2"]);
});

test("the spread of results in 0.5R steps from -1.5R to +5R, the ends taking what lies beyond", () => {
  const h = R.histogram([trade(1, -1), trade(2, -1), trade(3, 1.5), trade(4, 1.6), trade(5, 7), trade(6, -2.2), trade(7, 0)]);
  const at = (lo) => h.find((b) => b.lo === lo).n;
  assert.strictEqual(h.length, 13);
  assert.strictEqual(at(-1), 2); // -1R: from -1 to -0.5
  assert.strictEqual(at(1.5), 2);
  assert.strictEqual(at(4.5), 1); // 7R in the last bin, its label says so
  assert.strictEqual(at(-1.5), 1); // -2.2R in the first: an execution break
  assert.strictEqual(h[0].label, "-1.5R or less");
  assert.strictEqual(h[h.length - 1].label, "4.5R or more");
  assert.strictEqual(at(0), 1);
});

test("each setup's record: trades, win rate, average R, total R, most trades first; no name is its own row", () => {
  const s = R.bySetup([trade(1, 1.5, "A"), trade(2, -1, "A"), trade(3, 2, "B"), trade(4, -1, "")]);
  assert.deepStrictEqual(s.map((x) => [x.name, x.n, x.winRate, x.avgR, x.totalR]), [["A", 2, 0.5, 0.25, 0.5], ["B", 1, 1, 2, 2], ["No name", 1, 0, -1, -1]]);
});

test("the evaluation meter: +10R to pass, the static -6R floor, today against the 1R stop", () => {
  const now = t0 + 10 * H;
  const m = R.evaluation([trade(1, 1.5, "A", t0 - DAY), trade(2, -1, "A", t0 + H), trade(3, 0.5, "A", t0 + 2 * H)], now);
  assert.strictEqual(m.totalR, 1);
  assert.strictEqual(m.toPass, 9);
  assert.strictEqual(m.aboveFloor, 7);
  assert.strictEqual(m.progress, 0.1);
  assert.strictEqual(m.todayR, -0.5); // the two closed today, Berlin time
  assert.strictEqual(m.todayLeft, 0.5); // what is left of the day's 1R
  assert.strictEqual(m.dayStopped, false);
  assert.strictEqual(R.evaluation([trade(1, -1, "A", t0 + H)], now).dayStopped, true);
  assert.strictEqual(R.evaluation([trade(1, -7, "A", t0 - DAY)], now).failed, true); // below the floor
});

test("every summary says how many trades it rests on, and under 30 that it is too few", () => {
  const few = R.summary([trade(1, 1.5), trade(2, -1)]);
  assert.deepStrictEqual([few.n, few.winRate, few.expectancy, few.enough], [2, 0.5, 0.25, false]);
  const many = R.summary(Array.from({ length: 30 }, (_, k) => trade(k, k % 2 ? 1.5 : -1)));
  assert.strictEqual(many.enough, true);
  assert.strictEqual(R.SAMPLE_MIN, 30);
  assert.deepStrictEqual(R.summary([]), { n: 0, wins: 0, winRate: null, expectancy: null, totalR: 0, enough: false });
});

// D152: the System Quality Number, checked against a hand computed case
test("the System Quality Number is the mean R over its spread times the square root of the count, capped at 100", () => {
  // 1.5, -1, 1.5, -1: mean 0.25, sample sd sqrt(((1.25^2)*2 + (1.25^2)*2)/3) = 1.4434, sqrt(4) = 2: 0.25 / 1.4434 * 2 = 0.3464
  const q = R.sqn([1.5, -1, 1.5, -1]);
  assert.strictEqual(q.value, 0.35);
  assert.strictEqual(q.n, 4);
  assert.strictEqual(q.band, "poor");
  assert.strictEqual(R.sqn([{ R: 1 }]), null); // one trade: no spread
  assert.strictEqual(R.sqn([1, 1, 1]), null); // no spread
  // the count is capped at 100: 400 trades of the same mix score as 100 of them
  const mix = (n) => Array.from({ length: n }, (_, k) => (k % 5 < 3 ? 1.5 : -1));
  assert.ok(Math.abs(R.sqn(mix(400)).value - R.sqn(mix(100)).value) < 0.05); // the same up to the sample spread's n minus one (uncapped: twice as high)
  assert.ok(R.sqn(mix(100)).value > 3 && R.sqn(mix(100)).band === "excellent"); // 60 percent at 1.5R, a hundred trades
});

test("the profit factor, the longest run of losses and the record of each year (D154)", () => {
  const T = (R, at) => ({ R, exitAt: at, entryTime: at });
  const y25 = Date.UTC(2025, 5, 1), y26 = Date.UTC(2026, 5, 1);
  const list = [T(1.5, y25), T(-1, y25 + 1), T(-1, y25 + 2), T(-1, y25 + 3), T(1.5, y26), T(-1, y26 + 1)];
  assert.strictEqual(R.profitFactor(list), 0.75); // 3 won over 4 lost
  assert.strictEqual(R.profitFactor([T(1.5, 1)]), null);
  assert.strictEqual(R.longestLosingRun(list), 3);
  assert.strictEqual(R.longestLosingRun([]), 0);
  assert.deepStrictEqual(R.byYear(list).map((x) => [x.name, x.n, x.totalR]), [["2025", 4, -1.5], ["2026", 2, 0.5]]);
});

// D157: Statistics took 2.6 seconds on the 9,000 backtest trades (a date formatter made for every trade): the breakdowns of
// 9,000 trades stay well under a quarter of a second
test("the breakdowns of 9,000 trades take under 250 ms", () => {
  const t0 = Date.UTC(2022, 0, 1);
  const trades = Array.from({ length: 9000 }, (_, i) => ({ id: "t" + i, R: i % 3 ? 1.5 : -1, exitAt: t0 + i * 3600000, entryAt: t0 + i * 3600000 - 60000, coin: "BTC", kz: "London", tf: "5m", name: "S" + (i % 9) }));
  // the best of three runs: the suite runs its files in parallel, one slow run is the machine, not the code (D160)
  let best = Infinity;
  for (let k = 0; k < 3; k++) {
    const a = performance.now();
    R.byYear(trades); R.byWeekday(trades); R.byKillzone(trades); R.byCoin(trades); R.byTimeframe(trades); R.afterLoss(trades);
    best = Math.min(best, performance.now() - a);
  }
  assert.ok(best < 250, `${Math.round(best)} ms`);
});

test("by weekday reads Monday first, in week order, whatever day has the most trades", () => {
  // t0 is a Monday 10:00 Berlin: three on Friday, one on Monday, two on Wednesday
  const at = (d) => t0 + d * DAY;
  const list = R.byWeekday([trade(1, 1, "", at(4)), trade(2, 1, "", at(4)), trade(3, -1, "", at(4)), trade(4, 1, "", at(0)), trade(5, 1, "", at(2)), trade(6, -1, "", at(2))]);
  assert.deepStrictEqual(list.map((x) => x.name), ["Monday", "Wednesday", "Friday"]);
  assert.deepStrictEqual(list.map((x) => x.n), [1, 2, 3]);
});
