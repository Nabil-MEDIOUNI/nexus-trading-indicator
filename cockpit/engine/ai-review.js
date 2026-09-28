// The optional AI opinion on a fresh setup (off unless the server runs with NEXUS_AI_REVIEW=1). Pure: no network, no clock.
// The page and the watcher build the candidate snapshot here and send it to the server, which runs the local Claude Code
// executable once per setup, validates its short answer and saves it (cockpit/server/ai_review.py). The opinion never hides a
// setup, never changes a stop, a target or the risk, and the Nexus grade and trust stay as they are. It can only add a separate
// "AI take" alert, and only when Nexus allows the setup too (aiAlertAllowed).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusAiReview = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const SNAPSHOT_VERSION = "ai-snap-1";
  const DECISIONS = ["take", "watch", "skip", "review"];
  const STATES = {
    pending: { label: "Pending", tip: "Claude is reviewing this setup." },
    take: { label: "Take", tip: "Claude would take it." },
    watch: { label: "Watch", tip: "Claude would watch it, not take it yet." },
    skip: { label: "Skip", tip: "Claude would skip it. The setup stays: Nexus found it by your rules." },
    review: { label: "Review", tip: "Claude wants you to look at it yourself." },
    unavailable: { label: "Unavailable", tip: "No AI opinion: Claude was not reachable, took too long or answered in the wrong format." },
  };
  const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
  const px = (x) => (Number.isFinite(x) ? +x.toPrecision(12) : null); // prices keep their precision: the alert compares them with the setup
  const rel = (v, dir) => (v === dir ? "with" : v === -dir ? "against" : v === 0 ? "flat" : null);

  // Recent journal statistics for the setup's coin and killzone, and a few comparable closed trades (same coin or same
  // killzone and side), newest first. Compact on purpose: numbers only, never the whole journal.
  function journalFacts(row, journal, now, max) {
    const closed = (journal || []).filter((e) => e && e.status === "closed" && Number.isFinite(e.rMultiple) && !e.blockedBy);
    const since = now - 90 * 86400000, recent = closed.filter((e) => (e.time || 0) >= since);
    const stat = (l) => ({ n: l.length, winRate: l.length ? r3(l.filter((e) => e.rMultiple > 0).length / l.length) : null, avgR: l.length ? r3(l.reduce((a, e) => a + e.rMultiple, 0) / l.length) : null });
    const similar = closed.filter((e) => e.id !== row.key && (e.coin === row.coin || (e.sess === row.sess && e.dir === row.dir)))
      .sort((a, b) => (b.time || 0) - (a.time || 0)).slice(0, max)
      .map((e) => ({ coin: e.coin, sess: e.sess, dir: e.dir === 1 ? "long" : "short", grade: e.grade || null, r: r3(e.rMultiple), exit: e.exitKind || null }));
    return {
      last90Days: stat(recent), sameCoin90Days: stat(recent.filter((e) => e.coin === row.coin)),
      sameKillzone90Days: stat(recent.filter((e) => e.sess === row.sess)), comparable: similar,
    };
  }

  // The immutable candidate: only what a reviewer needs to judge this one setup.
  function buildSnapshot(row, opts) {
    const o = opts || {}, f = row.facts || {}, dir = row.dir, now = o.now;
    const risk = Math.abs(row.entry - row.stop), fee = Number.isFinite(o.feePerSide) ? o.feePerSide : 0.0005;
    return {
      version: SNAPSHOT_VERSION,
      setupId: row.key,
      createdAt: now,
      confirmedAt: o.confirmedAt,
      coin: row.coin, session: row.sess, direction: dir === 1 ? "long" : "short", style: row.styleId || null, trigger: row.tf || null,
      entry: px(row.entry), stop: px(row.stop), target: px(row.target),
      rewardRisk: r3(Math.abs(row.target - row.entry) / (risk || 1)), feePerSide: fee, feeInR: r3((2 * fee * row.entry) / (risk || 1)),
      nexus: { grade: row.grade || null, trust: row.trust || null, expectedR: r3(row.expR), rank: row.rank || null },
      structure: {
        swing: { daily: rel(f.dSw, dir), h4: rel(f.h4Sw, dir), h1: rel(f.h1Sw, dir) },
        internal: { h4: rel(f.h4Int, dir), h1: rel(f.h1Int, dir), m15: rel(f.int15, dir), m5: rel(f.int5, dir) },
        ema: { h4: rel(f.ema4h, dir), m15: rel(f.ema15, dir), m5: rel(f.ema5, dir) },
        trend4hEfficiency: r3(f.er4h), volatilityRank: r3(f.volRank),
      },
      rsi: { trigger: r3(f.rsi), before: r3(f.rsiPrev) },
      volume: { triggerVsAverage: r3(f.volRatio), moveBackVsSweep: r3(dir === 1 ? f.volBackLong : f.volBackShort) },
      journal: journalFacts(row, o.journal, now || 0, o.comparable || 5),
    };
  }

  // The badge of a setup. Without a review yet the setup is pending; the setup itself is always shown.
  function badgeOf(review) {
    if (!review || review.status === "pending") return Object.assign({ state: "pending" }, STATES.pending);
    if (review.status !== "done" || !DECISIONS.includes(review.decision)) return Object.assign({ state: "unavailable" }, STATES.unavailable, review.error ? { tip: STATES.unavailable.tip + " (" + review.error + ")" } : {});
    const s = STATES[review.decision];
    const why = [review.reason, (review.risks || []).length ? "Risks: " + review.risks.join("; ") : ""].filter(Boolean).join(" ");
    return { state: review.decision, label: s.label, tip: why || s.tip, confidence: review.confidence };
  }

  // The AI take alert: fails closed. Nexus rules pass (nexusAllowed: it is in the list you can enter, not blocked by another
  // trade on the coin), the evidence policy passes (the setup's evidence state is one of evidencePolicy, by default supported or
  // mixed), the review is about this exact setup (same id, entry, stop and target), the decision is take, the confidence reaches
  // the threshold, and no risk or timing rule is broken (safetyBlock).
  function aiAlertAllowed(row, review, o) {
    const opts = o || {};
    if (!opts.enabled || !opts.nexusAllowed || !row || !review) return false;
    if (review.status !== "done" || review.decision !== "take") return false;
    if (review.setupId !== row.key) return false;
    const same = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.abs(b) * 1e-7 + 1e-12;
    if (!review.levels || !same(review.levels.entry, row.entry) || !same(review.levels.stop, row.stop) || !same(review.levels.target, row.target)) return false;
    const policy = Array.isArray(opts.evidencePolicy) ? opts.evidencePolicy : ["supported", "mixed"];
    const ev = row.evidence && row.evidence.state;
    if (!ev || !policy.includes(ev)) return false;
    const th = Number.isFinite(opts.threshold) ? opts.threshold : 0.7;
    if (!(Number.isFinite(review.confidence) && review.confidence >= th)) return false;
    return !opts.safetyBlock;
  }

  // The AI take alerts of one pass, once per setup (ledger key "ai|<setup key>", shared by the page and the watcher).
  // valid: the setups Nexus allows you to enter right now (the same list its own alerts use).
  function planAiAlerts({ valid, reviews, ledger, enabled, threshold, dayFull, now, evidencePolicy }) {
    const out = [];
    for (const r of valid || []) {
      const k = "ai|" + r.key;
      if (ledger.has(k)) continue;
      if (!aiAlertAllowed(r, reviews && reviews[r.key], { enabled, nexusAllowed: true, threshold, safetyBlock: dayFull, evidencePolicy })) continue;
      ledger.add(k, now);
      out.push(r);
    }
    return out;
  }

  // ---- AI quality: each measure on its own, never one trade as proof. state: GET /api/ai (reviews, postTrade, corrections,
  // decisions, research).
  function qualityOf(state) {
    const st = state || {}, pre = Object.values(st.reviews || {}), post = Object.values(st.postTrade || {});
    const corr = Object.values(st.corrections || {}), dec = st.decisions || {}, res = Object.values(st.research || {});
    const rate = (a, b) => (b ? a / b : null), mean = (l) => (l.length ? l.reduce((x, y) => x + y, 0) / l.length : null);
    // pre-entry: each decision against the trade's outcome, and for its losses what the post-trade review found
    const byDecision = {};
    for (const d of DECISIONS) {
      const l = pre.filter((r) => r.status === "done" && r.decision === d && r.outcome && Number.isFinite(r.outcome.rMultiple));
      const losses = l.filter((r) => r.outcome.rMultiple < 0), why = {};
      for (const r of losses) { const p = st.postTrade && st.postTrade[r.setupId]; const k = (p && p.status === "done" && p.lossType) || "not reviewed"; why[k] = (why[k] || 0) + 1; }
      byDecision[d] = { n: l.length, wins: l.length - losses.length, avgR: mean(l.map((r) => r.outcome.rMultiple)), lossesBy: why };
    }
    const confBuckets = [[0, 0.5], [0.5, 0.7], [0.7, 1.01]].map(([lo, hi]) => {
      const l = pre.filter((r) => r.status === "done" && r.decision === "take" && r.confidence >= lo && r.confidence < hi && r.outcome && Number.isFinite(r.outcome.rMultiple));
      return { from: lo, to: Math.min(1, hi), n: l.length, avgR: mean(l.map((r) => r.outcome.rMultiple)) };
    });
    const decided = corr.map((c) => dec[c.id]).filter(Boolean), kept = decided.filter((d) => d.decision === "keep").length, rejected = decided.filter((d) => d.decision === "reject").length;
    const tested = res.filter((r) => r.test), good = tested.filter((r) => /eligible|promising|passed/.test(r.status || ""));
    return {
      preEntry: { reviewed: pre.length, unavailableRate: rate(pre.filter((r) => r.status === "unavailable").length, pre.length), byDecision, confidence: confBuckets },
      postLoss: { reviewed: post.length, unavailableRate: rate(post.filter((r) => r.status === "unavailable").length, post.length), agreement: rate(kept, kept + rejected) },
      corrections: { proposed: corr.length, decided: decided.length, keptRate: rate(kept, decided.length), rejectedRate: rate(rejected, decided.length), tested: tested.length, keptSuccess: rate(good.length, tested.length) },
    };
  }

  return { SNAPSHOT_VERSION, DECISIONS, STATES, buildSnapshot, badgeOf, aiAlertAllowed, planAiAlerts, journalFacts, qualityOf };
});
