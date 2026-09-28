// When is a change to the Cockpit an improvement? The rules of the self-improving loop, in one place, so the nightly study, the
// skill and the tests judge the same way. Pure.
//
// The evidence ladder (decided 2026-09-24: the loop improves from what it has now, it does not wait for years of journal):
//   1. Binance history (the backtest over the last year, 15 coins) answers the question. It is split into 4 equal time blocks, and the
//      last 90 days are looked at on their own, so a change must work in most periods and in today's market.
//   2. The journal asks the questions (what went wrong on real trades) and checks the result going forward: every engine
//      version is followed on the journal and compared with what its backtest promised.
//
//   judge(control, candidate, opts)  control and candidate: closed trades { time, rMultiple } of the study window. opts.holdout:
//        { control, candidate } trades of the older history the candidates were never picked on. Returns
//        { verdict: "ready" | "promising" | "reject", reasons: [..], ... numbers }
//        ready      better per trade overall, in at least 3 of 4 blocks, not worse in the last 90 days, at least 30 trades
//                   there, keeps a fair share of the trades or makes more R in total, and not worse on the holdout (the
//                   first study, 2026-09-24, showed why: filters that looked ready on one stretch did nothing on the one before).
//                   The trader decides; the nightly run never edits code.
//        promising  better overall and in the last 90 days, but not in enough blocks yet: watched night after night
//        reject     everything else
//   tagTable(trades, tags)   R per trade with and without each tag (a condition at the entry, trade-story.js), per block
//   forwardCheck(journal, expectedR)  live trades of one engine version against the backtest's promise
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusEvidence = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const DAY = 86400000;
  const RULES = { blocks: 4, blocksToWin: 3, recentDays: 90, minRecent: 30, minGainR: 0.02, minKeepShare: 0.4 };

  function stats(list) {
    const n = list.length, sum = list.reduce((a, t) => a + t.rMultiple, 0), wins = list.filter((t) => t.rMultiple > 0).length;
    return { n, sum, exp: n ? sum / n : 0, winRate: n ? wins / n : 0 };
  }
  // the time frame both lists share, cut into equal blocks, and the recent window
  function frame(lists, opts) {
    const o = Object.assign({}, RULES, opts || {}), times = lists.flat().map((t) => t.time);
    const t0 = Math.min(...times), t1 = Math.max(...times) + 1, w = (t1 - t0) / o.blocks;
    return { o, t0, t1, edges: Array.from({ length: o.blocks + 1 }, (_, i) => t0 + i * w), recentFrom: t1 - o.recentDays * DAY };
  }
  function split(list, fr) {
    const blocks = [];
    for (let i = 0; i < fr.o.blocks; i++) blocks.push(stats(list.filter((t) => t.time >= fr.edges[i] && t.time < fr.edges[i + 1])));
    return { all: stats(list), blocks, recent: stats(list.filter((t) => t.time >= fr.recentFrom)) };
  }

  function judge(control, candidate, opts) {
    const c0 = control.filter((t) => Number.isFinite(t.rMultiple)), c1 = candidate.filter((t) => Number.isFinite(t.rMultiple));
    if (!c0.length || !c1.length) return { verdict: "reject", reasons: ["No trades to compare."] };
    const fr = frame([c0, c1], opts), o = fr.o, a = split(c0, fr), b = split(c1, fr);
    const gain = b.all.exp - a.all.exp, blocksWon = b.blocks.filter((s, i) => s.n > 0 && s.exp > a.blocks[i].exp).length;
    const recentOk = b.recent.exp >= a.recent.exp, recentEnough = b.recent.n >= o.minRecent;
    const keepShare = b.all.n / a.all.n, keepsEnough = keepShare >= o.minKeepShare || b.all.sum > a.all.sum;
    const reasons = [];
    reasons.push(`${gain >= 0 ? "+" : ""}${gain.toFixed(3)}R per trade overall (${a.all.exp.toFixed(3)} to ${b.all.exp.toFixed(3)}, ${a.all.n} to ${b.all.n} trades).`);
    reasons.push(`Better in ${blocksWon} of ${o.blocks} time blocks.`);
    reasons.push(`Last ${o.recentDays} days: ${a.recent.exp.toFixed(3)} to ${b.recent.exp.toFixed(3)}R per trade (${b.recent.n} trades).`);
    reasons.push(`Win rate ${(a.all.winRate * 100).toFixed(1)} to ${(b.all.winRate * 100).toFixed(1)} percent.`);
    if (!keepsEnough) reasons.push(`Keeps only ${(keepShare * 100).toFixed(0)} percent of the trades and makes less R in total.`);
    let holdoutGain = null;
    if (opts && opts.holdout && opts.holdout.control.length && opts.holdout.candidate.length) {
      const h0 = stats(opts.holdout.control), h1 = stats(opts.holdout.candidate);
      holdoutGain = h1.exp - h0.exp;
      reasons.push(`Holdout (older history): ${h0.exp.toFixed(3)} to ${h1.exp.toFixed(3)}R per trade (${h1.n} trades).`);
    }
    const holdoutOk = holdoutGain === null || holdoutGain >= 0;
    let verdict = "reject";
    if (gain >= o.minGainR && blocksWon >= o.blocksToWin && recentOk && recentEnough && keepsEnough && holdoutOk) verdict = "ready";
    else if (gain >= o.minGainR && recentOk && keepsEnough && holdoutOk && blocksWon >= 2) verdict = "promising";
    return { verdict, reasons, gain, blocksWon, holdoutGain, control: a, candidate: b, keepShare };
  }

  // R per trade with and without each tag, overall, per block and recently. tagsOf(trade) gives the trade's tags.
  function tagTable(trades, tagsOf, opts) {
    const list = trades.filter((t) => Number.isFinite(t.rMultiple));
    if (!list.length) return [];
    const fr = frame([list], opts), all = new Set();
    const tagged = list.map((t) => { const g = tagsOf(t) || []; g.forEach((x) => all.add(x)); return { t, g: new Set(g) }; });
    return [...all].sort().map((tag) => {
      const withT = tagged.filter((x) => x.g.has(tag)).map((x) => x.t), without = tagged.filter((x) => !x.g.has(tag)).map((x) => x.t);
      const w = split(withT, fr), wo = split(without, fr);
      const worseBlocks = w.blocks.filter((s, i) => s.n >= 10 && s.exp < wo.blocks[i].exp).length;
      return { tag, with: w, without: wo, worseBlocks, share: withT.length / list.length };
    });
  }

  // Live trades of one engine version against what the backtest promised (expectedR per trade). After 20 trades a result
  // more than two standard errors below the promise is flagged, so a change that only worked in the past is caught.
  function forwardCheck(trades, expectedR, minTrades) {
    const list = trades.filter((t) => Number.isFinite(t.rMultiple)), n = list.length, need = minTrades || 20;
    if (n < need) return { status: "collecting", n, need, text: `${n} of ${need} live trades so far.` };
    const s = stats(list), sd = Math.sqrt(list.reduce((a, t) => a + (t.rMultiple - s.exp) ** 2, 0) / Math.max(1, n - 1)), se = sd / Math.sqrt(n);
    const low = s.exp < expectedR - 2 * se;
    return { status: low ? "below" : "in-line", n, exp: s.exp, se, expectedR, text: `${n} live trades at ${s.exp.toFixed(2)}R per trade, the backtest promised ${expectedR.toFixed(2)}R${low ? ": clearly below, look at this version again" : ": in line"}.` };
  }

  return { RULES, stats, judge, tagTable, forwardCheck };
});
