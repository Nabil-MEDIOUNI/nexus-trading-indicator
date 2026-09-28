// The market at the moment of a trade, saved with every journal entry so the review and the self-improving loop can ask
// "where should the stop and the target have been?" long after Kraken has forgotten the candles. Pure, closed candles only.
//
//   contextAt(c, tc, trade)   c: a prepared market map (detector.prepare), tc: the entry moment, trade: { dir, entry, stop, target }.
//     structure  per timeframe (5m, 15m, 1H, 4H, Daily): swing bias and trend, internal structure, EMA state, the last swing points
//     sessions   the last killzones (Asia, London, NY AM, NY PM) with their high and low, the current one only up to tc
//     levels     previous Daily, 4H and week high and low
//     atr        14 candle ATR on 5m, 15m and 1H
//     placement  every level on the stop side and on the target side, its distance from the entry in R and whether the stop
//                sits beyond it (protected) or the target sits beyond it (the level is in the way)
//   classifyTrade(c, trade, setups)  what a trade added by hand was: the Cockpit's own detection when one confirmed on the same
//     coin and side close to that moment, otherwise the killzone scenario, the style it fits, its grade by the style's rule, and
//     the rules that would have stopped the Cockpit from taking it. A trade that fits none of the setups is a "New pattern": saved
//     with its full market picture, so the nightly study can look for it again.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./detector.js"), require("./killzone-compare.js"));
  else root.NexusTradeContext = factory(root.NexusMarket, root.NexusDetector, root.NexusKillzoneCompare);
})(typeof self !== "undefined" ? self : this, function (E, S, K) {
  const TF = S.TF_MS, TFS = ["m5", "m15", "h1", "h4", "d"], LABEL = { m5: "5m", m15: "15m", h1: "1H", h4: "4H", d: "Daily" };
  const PIV = { m5: 8, m15: 8, h1: 10, h4: 10, d: 10 }; // the project's pivot lengths: 8 below 1H, 10 at 1H and up
  const SESS = { London: "London", NYAM: "NY AM", NYPM: "NY PM", Asia: "Asia" };
  const px = (v) => (Number.isFinite(v) ? +v.toPrecision(8) : null);
  const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

  function swingSeries(c, tf) {
    c._swing = c._swing || {};
    if (!c._swing[tf]) c._swing[tf] = (c.sw && c.sw[tf]) || E.swingStructureSeries(c.data[tf], PIV[tf]);
    return c._swing[tf];
  }
  function atr(bars, i) {
    if (i < 15) return null;
    let s = 0;
    for (let k = i - 13; k <= i; k++) s += Math.max(bars[k].high - bars[k].low, Math.abs(bars[k].high - bars[k - 1].close), Math.abs(bars[k].low - bars[k - 1].close));
    return s / 14;
  }

  // Structure on one timeframe at tc: only swing points whose confirming candle had closed.
  function structureAt(c, tf, tc) {
    const bars = c.data[tf];
    if (!bars || !bars.length) return null;
    const i = S.lastClosedIdx(bars, TF[tf], tc);
    if (i < 0) return null;
    const sw = swingSeries(c, tf);
    const pts = sw.labels.filter((l) => l.confirmedAt <= i).slice(-4).map((l) => ({ label: l.text, price: px(l.price), time: bars[l.idx].time }));
    const HIGHS = ["HH", "LH", "High"], LOWS = ["HL", "LL", "Low"];
    const lastHigh = [...pts].reverse().find((p) => HIGHS.includes(p.label)) || null;
    const lastLow = [...pts].reverse().find((p) => LOWS.includes(p.label)) || null;
    return {
      bias: sw[i].bias, trend: sw[i].trend, internal: c.st && c.st[tf] ? c.st[tf][i].state : null, ema: c.ema && c.ema[tf] ? c.ema[tf][i].state : null,
      swings: pts, lastSwingHigh: lastHigh, lastSwingLow: lastLow, close: px(bars[i].close),
    };
  }

  // The killzones up to tc, newest last. The current one counts only its closed 15m candles and is not complete yet.
  const nyDay = (t) => new Date(t - E.nyOffsetHours(t) * 3600000).toISOString().slice(0, 10);
  function sessionsAt(c, tc, n) {
    const out = [], nowSess = E.sessionOf(tc - 1), nowDay = nyDay(tc - 1);
    for (const g of c.groups) {
      const bars = g.bars.filter((b) => b.time + TF.m15 <= tc);
      if (!bars.length) { if (g.bars[0].time > tc) break; continue; }
      let hi = -Infinity, lo = Infinity;
      for (const b of bars) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); }
      const running = g.sess === nowSess && g.day === nowDay; // decided by the clock, never by candles that came later
      out.push({ sess: g.sess, name: SESS[g.sess] || g.sess, day: g.day, start: g.bars[0].time, high: px(hi), low: px(lo), complete: !running });
    }
    return out.slice(-(n || 6));
  }

  // Previous Daily and 4H from the detector, and the previous calendar week (Monday to Sunday, UTC) from the Daily candles.
  function levelsAt(c, tc) {
    const lv = S.levelsAt(c, tc), d = c.data.d, i = S.lastClosedIdx(d, TF.d, tc);
    let pwh = null, pwl = null;
    if (i >= 0) {
      const monday = (t) => { const x = new Date(t); const dow = (x.getUTCDay() + 6) % 7; return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate() - dow); };
      const thisWeek = monday(tc), lastWeek = thisWeek - 7 * TF.d;
      for (let k = i; k >= 0 && d[k].time >= lastWeek; k--) if (d[k].time < thisWeek) { pwh = pwh === null ? d[k].high : Math.max(pwh, d[k].high); pwl = pwl === null ? d[k].low : Math.min(pwl, d[k].low); }
    }
    return { prevDayHigh: px(lv.pdh), prevDayLow: px(lv.pdl), prev4hHigh: px(lv.p4h), prev4hLow: px(lv.p4l), prevWeekHigh: px(pwh), prevWeekLow: px(pwl) };
  }

  // Every structural level around the trade, in R from the entry.
  function placement(trade, structure, sessions, levels) {
    const { dir, entry, stop, target } = trade, risk = Math.abs(entry - stop);
    if (!(risk > 0) || ![entry, stop, target].every(Number.isFinite)) return null;
    const cands = [];
    for (const tf of TFS) {
      const s = structure[tf];
      if (!s) continue;
      if (s.lastSwingLow) cands.push({ kind: `${LABEL[tf]} swing low (${s.lastSwingLow.label})`, price: s.lastSwingLow.price });
      if (s.lastSwingHigh) cands.push({ kind: `${LABEL[tf]} swing high (${s.lastSwingHigh.label})`, price: s.lastSwingHigh.price });
    }
    for (const g of sessions) { cands.push({ kind: `${g.name} ${g.day} low`, price: g.low }); cands.push({ kind: `${g.name} ${g.day} high`, price: g.high }); }
    const names = { prevDayHigh: "previous Daily high", prevDayLow: "previous Daily low", prev4hHigh: "previous 4H high", prev4hLow: "previous 4H low", prevWeekHigh: "previous week high", prevWeekLow: "previous week low" };
    for (const [k, v] of Object.entries(levels)) if (v !== null) cands.push({ kind: names[k], price: v });
    const stopSide = [], targetSide = [];
    for (const l of cands) {
      if (!Number.isFinite(l.price)) continue;
      const rFromEntry = ((l.price - entry) * dir) / risk; // negative: on the stop side
      if (rFromEntry < 0) stopSide.push({ kind: l.kind, price: l.price, r: r2(-rFromEntry), protectedByStop: (l.price - stop) * dir > 0 });
      else if (rFromEntry > 0) targetSide.push({ kind: l.kind, price: l.price, r: r2(rFromEntry), beforeTarget: (target - l.price) * dir > 0 });
    }
    stopSide.sort((a, b) => a.r - b.r); targetSide.sort((a, b) => a.r - b.r);
    return { riskPct: r2((risk / entry) * 100), rewardR: r2(Math.abs(target - entry) / risk), stopSide: stopSide.slice(0, 10), targetSide: targetSide.slice(0, 10) };
  }

  function contextAt(c, tc, trade) {
    const structure = {};
    for (const tf of TFS) structure[tf] = structureAt(c, tf, tc);
    const sessions = sessionsAt(c, tc, 6), levels = levelsAt(c, tc);
    const at = (tf) => { const i = S.lastClosedIdx(c.data[tf], TF[tf], tc); return i >= 0 ? px(atr(c.data[tf], i)) : null; };
    return {
      version: 1, at: tc, killzone: E.sessionOf(tc - 1), weekdayUtc: new Date(tc).getUTCDay(),
      structure, sessions, levels, atr: { m5: at("m5"), m15: at("m15"), h1: at("h1") },
      placement: trade ? placement(trade, structure, sessions, levels) : null,
    };
  }

  // A trade added by hand, filled in from price and time. setups: the detector's setups on the same data (S.scan(...).setups).
  const STYLE_OF = { sweep: "Killzone sweep + CHoCH", retest: "Broken level retest" };
  function classifyTrade(c, trade, setups) {
    const tc = trade.entryAt, dir = trade.dir;
    const near = (setups || []).filter((s) => s.dir === dir && Math.abs(s.time + TF[s.execTf] - tc) <= 30 * 60000)
      .sort((a, b) => Math.abs(a.time + TF[a.execTf] - tc) - Math.abs(b.time + TF[b.execTf] - tc))[0];
    const sess = E.sessionOf(tc - 1);
    if (near) {
      return { matched: true, styleId: near.styleId, pattern: near.pattern, grade: near.grade, sess: near.sess, execTf: near.execTf, scenario: near.scenario,
        confluences: near.confluences, why: [`The Cockpit found this setup itself: ${near.pattern}, ${near.sweptLabel}.`], blockers: [] };
    }
    const why = [], blockers = [];
    const gi = c.groups.findIndex((g) => g.bars[0].time <= tc - 1 && tc - 1 < g.bars[g.bars.length - 1].time + TF.m15);
    const scen = gi >= 0 ? K.scenarioAt(c.groups, gi, tc, TF.m15) : null;
    if (!K.TRADABLE.has(sess)) blockers.push(`Outside the killzones (${sess ? SESS[sess] || sess : "no session"}): the Cockpit only trades London, NY AM and NY PM.`);
    let style = null;
    if (scen && scen.label) {
      why.push(`Killzone so far: ${scen.label} against the ${SESS[scen.prevSess] || scen.prevSess} range.`);
      if (K.fits(scen.label, dir)) style = /swept/.test(scen.label) ? "sweep" : "retest";
      else blockers.push(`The killzone scenario (${scen.label}) does not fit a ${dir === 1 ? "long" : "short"} in the Cockpit's styles.`);
    }
    const i5 = S.lastClosedIdx(c.data.m5, TF.m5, tc), f = i5 >= 0 ? S.factsAt(c, "m5", i5, tc) : null;
    if (f) {
      const gate = S.gateAt(c, dir, "m5", i5, tc);
      if (!gate.ok) blockers.push(`Gate: ${gate.reason}.`);
      const agree = [["Daily", f.dSw], ["4H", f.h4Sw], ["1H", f.h1Sw]].filter(([, v]) => v === dir).map(([n]) => n);
      why.push(agree.length ? `Swing structure with the trade: ${agree.join(", ")}.` : "No higher timeframe swing agrees with the trade.");
    }
    const rr = Math.abs(trade.target - trade.entry) / Math.abs(trade.entry - trade.stop);
    if (!(rr >= 1.5 - 1e-6)) blockers.push(`Reward to risk is ${r2(rr)}R, below the 1.5R minimum.`);
    const grade = !style || !f ? "-" : style === "sweep" ? (f.h4Sw !== dir ? "A+" : "A") : f.dSw === dir && f.h4Sw === dir && f.h1Sw === dir ? "A+" : "A";
    return { matched: false, styleId: style ? (style === "sweep" ? "killzone-sweep" : "killzone-level-retest") : null, pattern: style ? STYLE_OF[style] : "New pattern",
      grade, sess: K.TRADABLE.has(sess) ? sess : sess || null, scenario: scen ? scen.label : null, why, blockers };
  }

  return { contextAt, classifyTrade, structureAt, sessionsAt, levelsAt, placement };
});
