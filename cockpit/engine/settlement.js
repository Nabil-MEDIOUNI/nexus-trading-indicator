// The one settlement contract for historical runs and Forward Testing (settlement rule "gross-r-5m/1"). Pure.
//
//   Resolution    closed 5m candles only. The first candle that counts is the one that OPENS at or after confirmedAt (the close
//                 of the trigger candle, which is always on a 5m boundary for 5m and 15m triggers). Live prices never settle.
//   Stop / target stop = -1R, target = +plannedR (gross, mechanical R: no fees, no money, no size).
//   Same candle   when one candle reaches both the stop and the target the order inside it is unknown: the stop counts
//                 (conservative) and the ambiguity is recorded.
//   No time exit  an observation runs until its stop or target is touched. When the stored candles end first (or have a
//                 gap), the outcome is "unresolved" with a censoring reason; it stays Open and may settle later with more
//                 candles. Unresolved outcomes never enter closed-outcome R metrics.
//   Gaps          a missing 5m candle between the entry and the resolution makes the outcome unresolved ("gap"): a touch
//                 inside missing data cannot be audited.
// Post-exit facts (policy "post-exit/1"): the 12 hours after the exit, maximum favourable and adverse excursion in R from the
// entry, and whether and when the original stop or target level was reached after the exit. Facts only: no verdicts.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusSettlement = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const M5 = 300000, HOUR = 3600000;
  const RULE = { version: "gross-r-5m/1", resolutionTimeframe: "5m", sameBarPolicy: "stop-first", timeExit: "none", gapPolicy: "unresolved" };
  const POST_EXIT = { version: "post-exit/1", horizonMs: 12 * HOUR };
  const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 10000) / 10000 : null);

  function firstAtOrAfter(bars, t) {
    let lo = 0, hi = bars.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; }
    return lo;
  }

  // The path of one plan over closed 5m candles. plan: { dir, entry, stop, confirmedAt }. closedUntil: candles whose close is
  // later than this are ignored (the forming candle). maxR: stop scanning the favourable side once it reaches this many R.
  // Returns the stop touch (if any) and the favourable excursion timeline before it, so any target in R can be resolved.
  function pathOf(plan, bars5, closedUntil, maxR = 50) {
    const { dir, entry, stop, confirmedAt } = plan, risk = Math.abs(entry - stop);
    const out = { risk, fx: [], stopAt: null, stopBarFav: null, lastClosed: null, gapAt: null, first: null, maxR };
    if (!(risk > 0) || (dir !== 1 && dir !== -1)) return Object.assign(out, { invalid: true });
    let k = firstAtOrAfter(bars5, confirmedAt), fav = 0, expect = confirmedAt;
    out.first = k < bars5.length ? bars5[k].time : null;
    for (; k < bars5.length; k++) {
      const b = bars5[k];
      if (b.time + M5 > closedUntil) break;
      if (b.time !== expect) { out.gapAt = expect; break; }
      expect = b.time + M5;
      out.lastClosed = b.time;
      const f = dir === 1 ? b.high - entry : entry - b.low;
      if (dir === 1 ? b.low <= stop : b.high >= stop) { out.stopAt = b.time; out.stopBarFav = f / risk; break; }
      if (f > fav) { fav = f; out.fx.push([b.time, fav / risk]); if (fav / risk >= maxR) break; }
    }
    return out;
  }

  // The outcome of a target of T R on a path: stop, target or unresolved (with the censoring reason).
  function resolve(path, T) {
    if (!path || path.invalid) return { outcome: "unresolved", censoringReason: "invalid-plan" };
    const hit = path.fx.find((x) => x[1] >= T - 1e-12);
    if (hit) return { outcome: "target", rMultiple: T, resolvedAt: hit[0], sameBarAmbiguous: false };
    if (path.stopAt !== null) return { outcome: "stop", rMultiple: -1, resolvedAt: path.stopAt, sameBarAmbiguous: path.stopBarFav >= T - 1e-12 };
    if (path.fx.length && path.fx[path.fx.length - 1][1] >= path.maxR) return { outcome: "unresolved", censoringReason: "scan-limit" };
    return { outcome: "unresolved", censoringReason: path.gapAt !== null ? "gap" : "coverage-ended", coveredUntil: path.lastClosed !== null ? path.lastClosed + M5 : null };
  }

  // A limit order placed at the close of the trigger candle (research entry "retrace", rule limit-fill/1). plan: { dir, level, stop,
  // cancelPrice, confirmedAt, expiryMs }. It fills on the first closed 5m candle that trades through the level; the order is cancelled
  // when a candle reaches cancelPrice (the first structural target) with no fill, or when expiryMs has passed. A candle that fills the
  // order and also reaches the stop counts as filled and stopped (conservative). A candle that fills the order and reaches the target
  // does not count the target: the target can only be met by a later candle. Returns { filled, reason, fillBar, stoppedOnFillBar }.
  function fillLimit(plan, bars5, closedUntil) {
    const { dir, level, stop, cancelPrice, confirmedAt, expiryMs } = plan;
    let k = firstAtOrAfter(bars5, confirmedAt), expect = confirmedAt;
    for (; k < bars5.length; k++) {
      const b = bars5[k];
      if (b.time + M5 > closedUntil) return { filled: false, reason: "coverage-ended" };
      if (b.time !== expect) return { filled: false, reason: "gap" };
      if (b.time >= confirmedAt + expiryMs) return { filled: false, reason: "expired" };
      expect = b.time + M5;
      const touches = dir === 1 ? b.low <= level : b.high >= level;
      if (touches) return { filled: true, fillBar: b.time, stoppedOnFillBar: dir === 1 ? b.low <= stop : b.high >= stop };
      if (dir === 1 ? b.high >= cancelPrice : b.low <= cancelPrice) return { filled: false, reason: "ran-away" };
    }
    return { filled: false, reason: "coverage-ended" };
  }

  // The OutcomeRecord for an observation: { candidateId, entry, stop, target, dir, confirmedAt }.
  function settle(obs, bars5, closedUntil, source) {
    const plannedR = Math.abs(obs.target - obs.entry) / Math.abs(obs.entry - obs.stop);
    const path = pathOf({ dir: obs.dir, entry: obs.entry, stop: obs.stop, confirmedAt: obs.confirmedAt }, bars5, closedUntil, plannedR + 1e-9);
    const r = resolve(path, plannedR);
    const rec = {
      candidateId: obs.candidateId, settlementRuleVersion: RULE.version, outcome: r.outcome, resolutionTimeframe: RULE.resolutionTimeframe, sameBarPolicy: RULE.sameBarPolicy,
      evidenceRange: { from: path.first, to: path.lastClosed !== null ? path.lastClosed + M5 : null, source: source || null },
      dataQuality: { gapAt: path.gapAt, sameBarAmbiguous: !!r.sameBarAmbiguous },
    };
    if (r.outcome === "stop" || r.outcome === "target") Object.assign(rec, { rMultiple: r4(r.rMultiple), resolvedAt: r.resolvedAt, exitPrice: r.outcome === "stop" ? obs.stop : obs.target });
    else rec.censoringReason = r.censoringReason;
    return rec;
  }

  // PostExitFacts for a settled outcome. Deterministic observations of the path after the exit; never a verdict.
  function postExitFacts(obs, outcome, bars5, closedUntil) {
    if (!outcome || (outcome.outcome !== "stop" && outcome.outcome !== "target")) return null;
    const risk = Math.abs(obs.entry - obs.stop), dir = obs.dir, start = outcome.resolvedAt + M5, end = start + POST_EXIT.horizonMs;
    let k = firstAtOrAfter(bars5, start), mfe = null, mae = null, expect = start, gaps = 0, last = null, timeToStop = null, timeToTarget = null;
    for (; k < bars5.length && bars5[k].time < end; k++) {
      const b = bars5[k];
      if (b.time + M5 > closedUntil) break;
      if (b.time !== expect) gaps += Math.round((b.time - expect) / M5);
      expect = b.time + M5; last = b.time + M5;
      const fav = ((dir === 1 ? b.high - obs.entry : obs.entry - b.low)) / risk, adv = ((dir === 1 ? obs.entry - b.low : b.high - obs.entry)) / risk;
      mfe = mfe === null ? fav : Math.max(mfe, fav); mae = mae === null ? adv : Math.max(mae, adv);
      if (timeToTarget === null && (dir === 1 ? b.high >= obs.target : b.low <= obs.target)) timeToTarget = b.time - outcome.resolvedAt;
      if (timeToStop === null && (dir === 1 ? b.low <= obs.stop : b.high >= obs.stop)) timeToStop = b.time - outcome.resolvedAt;
    }
    const coveredMs = last === null ? 0 : last - start;
    return {
      candidateId: obs.candidateId, policyVersion: POST_EXIT.version, horizonStart: start, horizonEnd: end,
      coverage: Math.max(0, Math.min(1, coveredMs / POST_EXIT.horizonMs)), mae: r4(mae), mfe: r4(mfe),
      timeToStop, timeToTarget, levelsReachedAfterExit: { stop: timeToStop !== null, target: timeToTarget !== null },
      sameBarAmbiguities: outcome.dataQuality && outcome.dataQuality.sameBarAmbiguous ? 1 : 0, gaps, censored: last === null || last < end,
    };
  }

  return { RULE, POST_EXIT, pathOf, resolve, settle, postExitFacts, firstAtOrAfter, fillLimit };
});
