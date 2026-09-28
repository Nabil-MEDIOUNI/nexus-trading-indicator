// Builds complete CandidateSpecs from a few fields, so every research plan and every frozen spec shares one template.
const ST = require("../engine/settlement.js");

const BASE = {
  status: "candidate",
  universe: { symbols: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"], exchange: "Kraken (live) / Binance USDT (historical proxy)" },
  dataPolicy: { closedCandlesOnly: true, liveSource: "Kraken", historicalSource: "Binance USDT proxy when Kraken coverage is insufficient, never blended", gaps: "unresolved, never settled through a gap" },
  context: { higherTimeframes: ["Weekly", "Daily", "4H", "1H"], executionTimeframes: ["15m", "5m"], includedFeatures: ["swing structure", "internal structure", "EMA state", "CHoCH/BOS", "killzone behaviour", "prior session, Daily, 4H and Weekly levels"], excludedFeatures: ["RSI", "volume", "EQH/EQL", "fees", "money", "account", "AI opinions", "approvals"] },
  dedupeRule: { logicalSignal: "symbol + trigger timeframe + confirmation time + direction", candidateId: "spec key + logical signal" },
  overlapRule: { overlapCluster: "symbol + killzone day + session + direction", marketCluster: "killzone day + session + direction", suppression: "none: every distinct qualifying candidate is kept" },
  settlementRule: ST.RULE,
  postExitPolicy: { version: ST.POST_EXIT.version, horizonHours: ST.POST_EXIT.horizonMs / 3600000, verdicts: "none" },
};

// make({ specId, semanticVersion, sessions, family, conditions, stopKind, targetGroups, triggerTfs, triggerKinds, minMinutes, hypothesis, ... })
function make(o) {
  return Object.assign({}, BASE, {
    specId: o.specId, semanticVersion: o.semanticVersion || "0.1.0", createdAt: o.createdAt || "2026-09-26T00:00:00Z", sourceCommit: o.sourceCommit || null,
    status: o.status || BASE.status, family: o.family || "baseline", sessions: o.sessions,
    trigger: { allowedTimeframes: o.triggerTfs || ["5m", "15m"], confirmation: { event: "closed internal-structure break (CHoCH or BOS, sensitivity 1)", kinds: o.triggerKinds || ["CHoCH", "BOS"], minMinutesIntoKillzone: o.minMinutes || 0 } },
    entryRule: Object.assign({ kind: "trigger-close", conditions: o.conditions || [] }, o.planConditions ? { planConditions: o.planConditions } : {}),
    stopRule: { kind: o.stopKind || "break-leg-extreme", invalidationReferencePolicy: { minRiskPct: 0.0015, knownAt: "at or before confirmedAt" }, bufferPolicy: { kind: "pct", value: 0.0002 } },
    targetRule: { firstRealisticStructuralTarget: true, minimumR: 1.5, referencePolicy: { groups: o.targetGroups || ["levels", "swings"], price: "the reference itself, no front-running" } },
    hypothesis: o.hypothesis || "", successCriterion: o.successCriterion || "see the plan", alternativesExamined: o.alternativesExamined || [],
  }, o.extra || {});
}
module.exports = { make, BASE };
