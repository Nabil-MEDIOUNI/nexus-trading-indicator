// The post-trade AI review of a closed losing trade: what Claude sees, built by Nexus. Pure: candles in, snapshot out.
// Used by cockpit/tools/post-review-snapshot.js (the server runs it when a loss is saved) and by the tests.
//
// Two strictly separated parts:
//   entry  the only evidence that may judge whether the setup and the entry were valid: candles that had CLOSED by the entry,
//          the Market Direction Table saved at the entry, RSI and volume then, killzone and levels, the setup, its prices, the
//          rules, the source (auto or manual), and the Nexus candidates at that exact timestamp.
//   after  what happened next: the outcome, the market at the exit, the after-exit verdict and the price path after the exit.
//          It may explain the loss, never rewrite the entry judgment.
// Counterfactuals are generated here, before Claude sees anything: the original setup, no trade, another Nexus setup confirmed
// at the same moment on the same coin, or a research variant the detector already supports (another stop or target rule).
// Each is settled by the same trade-state rules as every real trade. Claude can only pick one of them.
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./detector.js"), require("./journal-rules.js"), require("./conditions.js"), require("./killzone-groups.js"));
  } else root.NexusPostReview = factory(root.NexusDetector, root.NexusJournalRules, root.NexusConditions, root.NexusKillzoneGroups);
})(typeof self !== "undefined" ? self : this, function (S, J, C, KG) {
  const SNAPSHOT_VERSION = "post-snap-2";
  const TF = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 };
  // research variants the detector already supports (docs/cockpit.md section 5): another stop or another target, same setup
  const VARIANTS = [
    { id: "variant:stop-15m-swing", text: "the same setup, stop beyond the last 15m swing", opts: { structStop: "swing15" } },
    { id: "variant:stop-1h-swing", text: "the same setup, stop beyond the last 1H swing", opts: { structStop: "swing1h" } },
    { id: "variant:stop-killzones", text: "the same setup, stop beyond the previous two killzones", opts: { structStop: "session" } },
    { id: "variant:target-1.5R", text: "the same setup, take profit at 1.5R", opts: { fixedRR: 1.5 } },
    { id: "variant:target-level", text: "the same setup, take profit at the nearest level", opts: { targetMode: "level" } },
  ];
  const RULES = [
    "Setups: killzone sweep (live), broken level retest, continuation, 4H POI reversal (research). London, NY AM, NY PM only.",
    "The live rule: A+ sweep, 1H swing with the trade, no EMA against, 4H internal not against, 4H trend not mixed, the CHoCH candle closes RSI 14 across 50, more volume on the move back than on the sweep.",
    "Entry at the CHoCH candle close. One stop beyond the sweep and one take profit (2.5R after fees) set before entry, never moved. The trade runs until one is touched.",
    "Risk: fixed 0.33 percent per taken live-system trade, the day never more than 1 percent. One trade per coin.",
  ];
  const r5 = (x) => (Number.isFinite(x) ? +x.toPrecision(10) : null);
  const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
  const tfOf = (execTf) => (execTf === "m5" ? "5m" : "15m");

  // Only candles that had closed by t: the entry evidence can never contain the future.
  function closedBy(data, t) {
    const out = {};
    for (const k of Object.keys(TF)) out[k] = (data[k] || []).filter((b) => b.time + TF[k] <= t);
    return out;
  }
  const confirmedOf = (s) => J.confirmedAtMs({ time: s.time, entryTime: s.entryTime, tf: tfOf(s.execTf) });

  // The Nexus setups confirmed on the coin at exactly the entry timestamp, found on candles closed by then, every style, no
  // filter; plus the research variants of the trade's own setup. original: the journal id of the trade (auto) or null (manual).
  function sameTimeCandidates(data, entryAt, coin, original) {
    const at = closedBy(data, entryAt), styles = S.STYLES_ALL;
    const scan = (opts) => {
      if (!at.m15.length || !at.h1.length || !at.h4.length || !at.d.length) return [];
      const c = S.prepare(at, Object.assign({ onlyWhen: [], skipWhen: [] }, opts || {}));
      return S.scan(c, styles, { fromTime: entryAt - 6 * 3600000 }).setups.filter((s) => confirmedOf(s) === entryAt);
    };
    const pack = (s, id, kind, text) => ({
      id, kind, text, key: `${coin}|${s.key}`, styleId: s.styleId, grade: s.grade, dir: s.dir, tf: tfOf(s.execTf), time: s.time, entryTime: s.entryTime,
      confirmedAt: confirmedOf(s), entry: r5(s.entry), stop: r5(s.stop), target: r5(s.target), rewardR: r3(s.rewardR), pattern: s.pattern || null,
    });
    const base = scan(), out = [];
    for (const s of base) {
      const key = `${coin}|${s.key}`;
      out.push(pack(s, key === original ? "original" : `setup:${s.styleId}:${s.dir === 1 ? "long" : "short"}`, key === original ? "original" : "setup", `Nexus ${s.pattern || s.styleId}, ${s.grade}, ${s.dir === 1 ? "long" : "short"}`));
    }
    if (original && base.some((s) => `${coin}|${s.key}` === original)) {
      for (const v of VARIANTS) {
        const same = scan(v.opts).find((s) => `${coin}|${s.key}` === original), orig = out.find((c) => c.id === "original");
        // a variant with the very same prices is the original again, not an alternative
        if (same && !(orig && r5(same.stop) === orig.stop && r5(same.target) === orig.target && r5(same.entry) === orig.entry)) out.push(pack(same, v.id, "variant", v.text));
      }
    }
    return out;
  }
  // ---- Why Nexus did not show a trade you added by hand: every live check of the sweep rule at its last trigger in the same
  // killzone and direction up to your entry, on candles closed by then. Each check has a relax id the nightly test understands:
  //   relax:only-<feature>  drop one name from the live onlyWhen rule      relax:skip-<name>  drop one skipWhen entry
  //   relax:gate-<part>     drop one requirement of the gate (h1sw, ema)
  const GATE_TEXT = { h1sw: "1H swing with the trade", h4sw: "4H swing with the trade", dsw: "Daily swing with the trade", h4int: "4H internal with the trade", h1int: "1H internal with the trade", ema: "no 15m or 5m EMA against the trade" };
  const GATE_PASS = { h1sw: (f, d) => f.h1Sw === d, h4sw: (f, d) => f.h4Sw === d, dsw: (f, d) => f.dSw === d, h4int: (f, d) => f.h4Int === d, h1int: (f, d) => f.h1Int === d, ema: (f, d) => f.ema15 !== -d && f.ema5 !== -d };
  const ONLY_TEXT = { "grade-A+": "grade A+ (the 4H swing not already with the trade)", "rsi-cross50": "the trigger candle closes RSI 14 across 50", "volume-back-stronger": "more volume on the move back than on the sweep" };
  function liveChecks(s) {
    const o = S.effectiveOptions(), f = s.facts || {}, dir = s.dir, names = C.featuresOf(s), out = [];
    for (const part of String(o.gateMode || "").split("+").filter((p) => GATE_PASS[p])) out.push({ id: `relax:gate-${part}`, text: GATE_TEXT[part], pass: !!GATE_PASS[part](f, dir) });
    const rule = (o.onlyWhen || [])[0];
    for (const name of rule ? rule.split("&") : []) out.push({ id: `relax:only-${name}`, text: ONLY_TEXT[name] || C.describe(name), pass: names.includes(name) });
    for (const x of o.skipWhen || []) out.push({ id: `relax:skip-${x}`, text: `not: ${C.describeRule(x)}`, pass: !C.matches(names, x) });
    return out;
  }
  // What the live killzone system saw in that killzone up to the entry (engine 2026-09-25-a): its setups, every CHoCH / BOS moment of
  // the trade's side, and at the last one every check of the killzone's setup with pass or fail. The check ids ("check:<setup>:<n>")
  // name a check for the review; they are not loosening corrections (the system is tested as a whole on four years).
  function nexusChecksAt(data, entryAt, dir, sess) {
    const at = closedBy(data, entryAt), from = entryAt - 6 * 3600000;
    if (!at.m15.length || !at.h1.length || !at.h4.length || !at.d.length) return null;
    const c = S.prepare(at, {});
    const live = S.scan(c, S.liveStyles(), { fromTime: from, diagnose: true });
    const shown = live.setups.filter((x) => x.dir === dir && x.sess === sess).map((x) => ({ style: x.setupName || x.styleId, confirmedAt: confirmedOf(x) }));
    const seen = new Set(), rejected = [];
    for (const r of live.rejected) {
      if (r.dir !== dir || r.sess !== sess || seen.has(r.reason + r.time)) continue;
      seen.add(r.reason + r.time); rejected.push({ candle: r.time, reason: r.reason });
    }
    const moments = KG.moments(c, { lastClosedIdx: S.lastClosedIdx, levelsAt: S.levelsAt, factsAt: S.factsAt }, { fromTime: from }).filter((m) => m.dir === dir && m.sess === sess && m.t <= entryAt);
    const last = moments[moments.length - 1] || null, sys = last ? KG.systemOf(last) : null;
    return {
      shown, rejected: rejected.slice(0, 8), triggers: moments.map((m) => m.t),
      trigger: last ? { confirmedAt: last.t, minutesBeforeEntry: Math.round((entryAt - last.t) / 60000), tf: tfOf(last.tf), setup: sys ? sys.setup.name : null, move: last.kind, group: last.group, entry: r5(last.entry), stop: r5(last.stop) } : null,
      checks: sys ? sys.checks.map((x, k) => ({ id: `check:${sys.setup.id}:${k + 1}`, text: x.text, pass: x.pass })) : [],
    };
  }

  // A candidate through the same settlement as every trade: where it would have ended on the candles after the entry.
  function settle(cand, m5, now) {
    const s = J.settlement(J.probeOf(cand), m5, now);
    return s ? { status: "closed", exitKind: s.body.exitKind, rMultiple: r3(s.result.rMultiple), resolvedTime: s.result.resolvedTime } : { status: "open" };
  }

  // The Market Direction Table at the entry, from what the journal saved then (trade-context.js), compact.
  function tableOf(context) {
    const s = (context && context.structure) || {};
    const out = {};
    for (const [tf, v] of Object.entries(s)) {
      if (!v) continue;
      out[tf] = { swing: v.bias ?? null, internal: v.internal ?? null, ema: v.ema ?? null }; // 1 up, -1 down, 0 flat, as Nexus draws it
    }
    return out;
  }
  const ohlc = (bars, n) => bars.slice(-n).map((b) => [b.time, r5(b.open), r5(b.high), r5(b.low), r5(b.close), Math.round(b.volume || 0)]);

  // After the exit: how far price went for and against the trade (in R) within the follow window, from the exit on.
  function pathAfter(trade, m5, from, windowMs) {
    const risk = Math.abs(trade.entry - trade.stop);
    if (!(risk > 0)) return null;
    let best = 0, worst = 0;
    for (const b of m5) {
      if (b.time < from || b.time > from + windowMs) continue;
      const up = ((trade.dir === 1 ? b.high : b.low) - trade.entry) * trade.dir / risk, dn = ((trade.dir === 1 ? b.low : b.high) - trade.entry) * trade.dir / risk;
      best = Math.max(best, up); worst = Math.min(worst, dn);
    }
    return { bestR: r3(best), worstR: r3(worst), hours: Math.round(windowMs / 3600000) };
  }

  // The whole snapshot. trade: the journal entry. data: candles { m5, m15, h1, h4, d } around the trade. now: the clock.
  function buildSnapshot(trade, data, now) {
    const entryAt = J.entryAt(trade), source = trade.source === "auto" ? "auto" : "manual";
    if (!Number.isFinite(entryAt)) throw new Error("the trade has no entry time");
    const at = closedBy(data, entryAt);
    if (at.m15.length < 20) throw new Error("not enough candles before the entry");
    const snap = trade.snapshot || trade.detectionSnapshot || {};
    const facts = snap.facts || (trade.context && trade.context.facts) || null;
    const candidates = sameTimeCandidates(data, entryAt, trade.coin, source === "auto" ? trade.id : null);
    for (const c of candidates) c.result = settle(c, data.m5 || [], now);
    const names = facts ? C.featuresOf({ dir: trade.dir, grade: trade.grade, sess: trade.sess, styleId: snap.styleId, execTf: trade.tf === "5m" ? "m5" : "m15", facts, scenario: snap.scenario, prevCloseLoc: snap.prevCloseLoc }) : [];
    const cx = trade.context || {};
    const entry = {
      at: entryAt, source, origin: trade.origin || null, coin: trade.coin, session: trade.sess || null, direction: trade.dir === 1 ? "long" : "short",
      style: snap.styleId || null, pattern: trade.pattern || null, grade: trade.grade || null, trigger: trade.tf || null,
      entry: r5(trade.entry), stop: r5(trade.stop), target: r5(trade.target), rewardR: r3(trade.rewardR),
      marketDirectionTable: tableOf(cx),
      rsi: facts ? { trigger: r3(facts.rsi), before: r3(facts.rsiPrev) } : null,
      volume: facts ? { triggerVsAverage: r3(facts.volRatio), moveBackVsSweep: r3(trade.dir === 1 ? facts.volBackLong : facts.volBackShort) } : null,
      features: names,
      killzones: cx.sessions || cx.killzones || null, levels: cx.levels || null, placement: cx.placement || null,
      candles15m: ohlc(at.m15, 16), candles1h: ohlc(at.h1, 12),
      nexusCandidates: candidates.filter((c) => c.kind !== "variant").map((c) => ({ id: c.id, pattern: c.pattern, grade: c.grade, direction: c.dir === 1 ? "long" : "short" })),
      // every live check of today's rule at the last Nexus sweep trigger up to the entry: for a trade added by hand, which check
      // blocked it; for an automatic trade, whether today's rule would still show it (a trade found by an older engine may not)
      nexusChecks: nexusChecksAt(data, entryAt, trade.dir, trade.sess),
      matchedSetup: source === "manual" && snap.classified ? { matched: !!snap.classified.matched, style: snap.styleId || null, live: S.liveStyles().some((st) => st.id === snap.styleId), why: (snap.classified.why || []).slice(0, 2) } : null,
    };
    const exitKind = trade.exitKind || (trade.outcome === "win" ? "target" : "stop");
    const ae = trade.afterExit || null;
    const after = {
      outcome: exitKind, rMultiple: r3(trade.rMultiple), resolvedTime: trade.resolvedTime || null,
      exitContext: trade.exitContext ? { at: trade.exitContext.at || null, marketDirectionTable: tableOf(trade.exitContext) } : null,
      afterExit: ae ? { verdict: ae.verdict || null, text: ae.text || null } : null,
      path: Number.isFinite(trade.resolvedTime) ? pathAfter(trade, data.m5 || [], trade.resolvedTime, 12 * 3600000) : null,
    };
    return {
      version: SNAPSHOT_VERSION, tradeId: trade.id, entryAt, source, rules: RULES, entry, after,
      // the engine that found the trade and today's: "rules", the checks and the candidates are today's
      engine: { foundBy: snap.engineVersion || trade.engineVersion || null, today: S.ENGINE_VERSION },
      candidates: [{ id: "no_trade", kind: "no_trade", text: "no trade" }].concat(candidates.map((c) => ({ id: c.id, kind: c.kind, text: c.text, styleId: c.styleId, grade: c.grade, dir: c.dir, tf: c.tf, time: c.time, entryTime: c.entryTime, confirmedAt: c.confirmedAt, entry: c.entry, stop: c.stop, target: c.target, rewardR: c.rewardR, result: c.result }))),
      allowedConditions: names.filter((n) => !/^(kz-|style-|tf-|long$|short$|grade-)/.test(n)),
      // loosening, only for a trade you added by hand: a live check that failed, or the not-live setup it matched
      // loosening only names the old relax vocabulary; the killzone system checks are reviewed, not loosened one by one
      allowedRelax: source === "manual" && entry.nexusChecks ? entry.nexusChecks.checks.filter((c) => !c.pass && c.id.startsWith("relax:")).map((c) => c.id) : [],
      allowedStyles: entry.matchedSetup && entry.matchedSetup.style && !entry.matchedSetup.live ? [`style:${entry.matchedSetup.style}`] : [],
      createdAt: now,
    };
  }

  // The time separation, checked again by the server: nothing in the entry part may come from after the entry.
  function entryIsClean(snap) {
    const t = snap.entryAt;
    const ok = (rows, ms) => (rows || []).every((b) => b[0] + ms <= t);
    return ok(snap.entry.candles15m, TF.m15) && ok(snap.entry.candles1h, TF.h1) && snap.candidates.every((c) => c.kind === "no_trade" || c.confirmedAt === t);
  }

  return { SNAPSHOT_VERSION, VARIANTS, RULES, closedBy, sameTimeCandidates, settle, tableOf, pathAfter, buildSnapshot, entryIsClean, liveChecks, nexusChecksAt };
});
