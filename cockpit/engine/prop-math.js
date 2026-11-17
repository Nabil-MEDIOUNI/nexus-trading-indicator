// The math of passing a prop evaluation. Pure, no market data, no network: an edge (win rate and reward:risk, or a real sample
// of R multiples) plus an account's own pass and fail rules become an expectancy and a pass probability.
//
// A backtest reports one thing: does this system make money over many trades. A prop evaluation asks a different question:
// does it reach the profit target before the daily loss cap or the max drawdown, on THIS one attempt, in whatever order the
// wins and losses happen to arrive. Two systems with the same expectancy can have very different pass rates, because the order
// of trades decides whether a losing streak lands before or after the account has a cushion (the trader's own source video,
// "the math of prop firms": same wins and losses, different order, one account passes and the other fails).
//
//   expectancyR({ winRate, avgWinR, avgLossR })           R per trade, win_rate * avg_win - loss_rate * avg_loss
//   breakEvenWinRate(rewardRisk)                          the win rate a reward:risk ratio needs to break even, 1 / (1 + rr)
//   consecutiveLossChance(winRate, n)                      the chance of n losses in a row: (1 - win_rate) ^ n
//   simulate({ sample, riskPct, rules, runs, seed })       Monte Carlo: pass rate, fail rate, and how many trades a decision took
//
// KRAKEN_DEFAULTS below has only the numbers this project has actually confirmed (the account numbers in cockpit/data/settings.json): 1R is 1
// percent, the daily loss cap is 1R. The profit target and the max drawdown (and whether it is static or trailing) are an open
// item (CLAUDE.md "Open items"): nobody has looked up Kraken's published evaluation terms yet, so this module never invents
// them. Pass rules must always be given explicitly; simulate() throws rather than default them.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusPropMath = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const KRAKEN_DEFAULTS = { riskPct: 1, dailyLossPct: 1 }; // percent of the account; confirmed. targetPct and maxDrawdownPct are not: supply them yourself.

  function expectancyR({ winRate, avgWinR, avgLossR }) {
    if (![winRate, avgWinR, avgLossR].every(Number.isFinite)) return null;
    return winRate * avgWinR - (1 - winRate) * avgLossR;
  }
  const breakEvenWinRate = (rewardRisk) => (Number.isFinite(rewardRisk) && rewardRisk > -1 ? 1 / (1 + rewardRisk) : null);
  const consecutiveLossChance = (winRate, n) => (Number.isFinite(winRate) ? Math.pow(1 - winRate, n) : null);

  // A small seedable RNG (mulberry32), so a simulation is exactly reproducible from its seed: the same seed, the same pass rate.
  function rngOf(seed) {
    let a = seed >>> 0 || 1;
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shuffled(arr, rand) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // One run: a sequence of R multiples (already in "R", i.e. +1.5 for a 1.5R win, -1 for a full loss), each trade risking
  // riskPct of the account. Applies the daily loss cap (stop the day once today's loss reaches dailyLossPct) and the drawdown
  // rule (static: from the starting balance; trailing: from the highest balance reached, intraday i.e. per trade) before the
  // profit target. tradesPerDay caps how many of the sequence can land on one simulated day (a plain round-robin, since this
  // module has no real dates; good enough for the order-sensitivity question it exists to answer).
  function runOnce(sequence, o) {
    let equity = 0, peak = 0, dayLoss = 0, dayIdx = 0, inDay = 0, worstDayLoss = 0;
    for (let i = 0; i < sequence.length; i++) {
      if (inDay >= o.tradesPerDay) { worstDayLoss = Math.min(worstDayLoss, dayLoss); inDay = 0; dayLoss = 0; dayIdx++; }
      const r = sequence[i] * o.riskPct;
      if (dayLoss <= -o.dailyLossPct) { inDay = o.tradesPerDay; i--; continue; } // the day is done: skip to the next one without spending a trade
      equity += r; dayLoss += r; inDay++;
      peak = Math.max(peak, equity);
      const floor = o.drawdownType === "trailing" ? peak - o.maxDrawdownPct : -o.maxDrawdownPct;
      if (equity <= floor) return { outcome: "fail", trades: i + 1, days: dayIdx + 1, equity, worstDayLoss: Math.min(worstDayLoss, dayLoss) };
      if (equity >= o.targetPct) return { outcome: "pass", trades: i + 1, days: dayIdx + 1, equity, worstDayLoss: Math.min(worstDayLoss, dayLoss) };
    }
    return { outcome: "undecided", trades: sequence.length, days: dayIdx + 1, equity, worstDayLoss: Math.min(worstDayLoss, dayLoss) };
  }

  // sample: an array of R multiples (a real, closed-trade track record) or omit it and pass { winRate, avgWinR, avgLossR } to
  // draw synthetic trades instead. rules: { targetPct, maxDrawdownPct, drawdownType: "static" | "trailing", dailyLossPct,
  // riskPct, tradesPerDay }, all required except tradesPerDay (default 3) and drawdownType (default "static"). order: "shuffle"
  // (every run is a random order of the same sample, the video's exact experiment) or "bootstrap" (every run draws len(sample)
  // trades from the sample with replacement, for when the sample is small and you want to see beyond its one fixed multiset).
  function simulate({ sample, model, rules, runs = 2000, seed = 1, order = "shuffle" }) {
    for (const k of ["targetPct", "maxDrawdownPct", "dailyLossPct", "riskPct"]) if (!Number.isFinite(rules && rules[k])) throw new Error(`prop-math.simulate: rules.${k} must be a number (this project has not confirmed a default; see KRAKEN_DEFAULTS)`);
    const o = Object.assign({ drawdownType: "static", tradesPerDay: 3 }, rules);
    const rand = rngOf(seed);
    let base = sample;
    if (!base) {
      if (!model || !Number.isFinite(model.winRate)) throw new Error("prop-math.simulate: give sample (R multiples) or model { winRate, avgWinR, avgLossR }");
      const n = model.n || 200, wins = Math.round(n * model.winRate);
      base = Array.from({ length: n }, (_, i) => (i < wins ? model.avgWinR : -model.avgLossR));
    }
    if (!base.length) throw new Error("prop-math.simulate: sample is empty");
    const results = [];
    for (let k = 0; k < runs; k++) {
      const seq = order === "bootstrap" ? Array.from({ length: base.length }, () => base[Math.floor(rand() * base.length)]) : shuffled(base, rand);
      results.push(runOnce(seq, o));
    }
    const n = results.length, of = (kind) => results.filter((r) => r.outcome === kind);
    const passes = of("pass"), fails = of("fail"), undecided = of("undecided");
    const median = (l) => { if (!l.length) return null; const s = l.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
    return {
      runs: n, passRate: passes.length / n, failRate: fails.length / n, undecidedRate: undecided.length / n,
      medianTradesToPass: median(passes.map((r) => r.trades)), medianTradesToFail: median(fails.map((r) => r.trades)),
      medianDaysToPass: median(passes.map((r) => r.days)), medianDaysToFail: median(fails.map((r) => r.days)),
    };
  }

  return { KRAKEN_DEFAULTS, expectancyR, breakEvenWinRate, consecutiveLossChance, simulate, runOnce, rngOf };
});
