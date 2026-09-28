// Setups that are FORMING: the trigger candle has not closed yet, but if it closed at its current price the setup would be confirmed.
// Pure, no network. The watcher runs it every few seconds during a killzone; the page shows the result as marked rows in Enter now with a
// countdown to the close. A forming setup is never alerted and never journaled: only the closed candle confirms it. If the candle closes
// without the break, the row simply goes away.
//   breakInProgress(bars, forming)          cheap check: would this forming candle, as it is now, be a CHoCH / BOS on its timeframe?
//   previewSetups(S, data, forming, ...)    the setups the detector would output if the forming candles closed now, whose trigger IS one
//                                           of those forming candles
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"));
  else root.NexusForming = factory(root.NexusMarket);
})(typeof self !== "undefined" ? self : this, function (E) {
  const MS = { m5: 300000, m15: 900000 };
  const TF_NAME = { m5: "5m", m15: "15m" };

  // forming: { m5: { time, open, high, low, close }, m15: { ... } }, each the candle open right now.
  const isNewer = (bars, f) => f && (!bars.length || f.time > bars[bars.length - 1].time);

  // Would the forming candle, as it stands, break the last unbroken internal pivot (a CHoCH or a BOS)? Cheap: one pass over the recent bars.
  function breakInProgress(bars, f, cbLength = 1) {
    if (!isNewer(bars, f)) return null;
    const arr = bars.slice(-400).concat([f]), st = E.internalStructureSeries(arr, cbLength), last = st[st.length - 1];
    return last && last.event ? { dir: last.dir, isChoch: !!last.isChoch, level: last.level } : null;
  }

  // The data set with the forming candles appended as if they had just closed.
  function withForming(data, forming) {
    const out = Object.assign({}, data);
    for (const tf of ["m5", "m15"]) if (forming && isNewer(data[tf] || [], forming[tf])) out[tf] = data[tf].concat([Object.assign({ volume: 0 }, forming[tf])]);
    return out;
  }

  // Which timeframes have a break in progress right now.
  function breaking(data, forming) {
    const out = [];
    for (const tf of ["m5", "m15"]) { const b = forming && data[tf] ? breakInProgress(data[tf], forming[tf]) : null; if (b) out.push(Object.assign({ tf }, b)); }
    return out;
  }

  // The setups of the detector styles that would exist if the forming candles closed now, keeping only those whose trigger is a forming
  // candle. Each gets forming: true, confirmsAt (the close of its trigger candle) and the trigger timeframe.
  function previewSetups(S, data, forming, styles, opts) {
    const tfs = breaking(data, forming);
    if (!tfs.length) return [];
    const c = S.prepare(withForming(data, forming), Object.assign({ fee: 0.0005 }, opts && opts.prepare));
    const m15 = c.data.m15, from = m15.length ? m15[Math.max(0, m15.length - 480)].time : 0;
    const res = S.scan(c, styles, Object.assign({ fromTime: from }, opts && opts.scan));
    const out = [];
    for (const s of res.setups) {
      const f = forming[s.execTf];
      if (!f || s.entryTime !== f.time) continue;
      out.push(Object.assign({}, s, { forming: true, formingTf: TF_NAME[s.execTf], confirmsAt: f.time + MS[s.execTf] }));
    }
    return out;
  }

  // The live provisional candidates (research/frozen-candidates.json) that would fire if the forming candles closed now, using the
  // same code as the forward recorder (engine/candidate-runner.js run/observe/toSetup). CA and CR are passed in, like S is for
  // previewSetups above, so this file needs no direct dependency on the candidate research modules. Only trigger-close candidates
  // are previewed here (a limit-order candidate's own waiting order already has its own preview, in Enter now once it is placed):
  // a retrace or retest entry has no result yet the instant its trigger candle closes, so there is nothing forming to show for it.
  function previewCandidates(CA, CR, cands, data, forming, opts) {
    const tfs = breaking(data, forming);
    const live = cands.filter((c) => c.live && !c.spec.entryRule.retraceFraction && !c.spec.entryRule.retestLevel);
    if (!tfs.length || !live.length) return [];
    const merged = withForming(data, forming);
    const symbol = (opts && opts.symbol) || null, now = (opts && opts.now) || Date.now();
    const obs = CR.run(CA, live, merged, Object.assign({ symbol, fromTime: now - 6 * 3600000 }, opts));
    const out = [];
    for (const o of obs) {
      const tf = o.triggerTf === "5m" ? "m5" : "m15", f = forming[tf];
      if (!f || o.confirmedAt !== f.time + MS[tf]) continue; // only observations whose trigger is the candle forming right now
      const cand = live.find((c) => c.specId === o.specId);
      const row = cand && CR.toSetup(cand, o, symbol);
      // Shaped like the waiting-candidate row (web/candidate-rows.js NexusCandidateRows.rows), so Enter now renders a forming
      // candidate the same way it renders one already waiting: the P badge, "Provisional" evidence chip and the tf label all
      // read strategyStatus, candidateRule / candidateEvidence and tf, none of which toSetup (a backtest row) sets on its own.
      if (row) out.push(Object.assign(row, {
        forming: true, formingTf: TF_NAME[tf], confirmsAt: o.confirmedAt, tf: TF_NAME[tf],
        strategyStatus: "provisional", grossRR: row.rewardR, candidateRule: cand.rule || null, candidateEvidence: cand.evidence || null,
      }));
    }
    return out;
  }

  return { MS, breakInProgress, breaking, withForming, previewSetups, previewCandidates };
});
