#!/usr/bin/env node
// Writes the frozen plan of research batch 02 (cockpit/research/plans/batch-02.json). Frozen before any batch-02 result exists.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYAM", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const p = (field, op, value, text) => ({ field, op, value, text });
const CONT = c("regime.H4", "eq", "continuation", "4H regime is continuation");
const PULL = c("pullback.M15", "truthy", null, "the 15m internal structure was against the trade before the trigger (a pullback)");
const FAM = {
  "near-target": { family: "near structure", plan: [p("plannedR", "lte", 2.5, "the first structural target is at most 2.5R away")], hypothesis: "Close opposing structure is reached more often than the distance-weighted break-even; far targets were the weakest bucket in batch 01." },
  "cont4h-near-target": { family: "continuation@4H, near structure", conditions: [CONT], plan: [p("plannedR", "lte", 2.5, "the first structural target is at most 2.5R away")], hypothesis: "A trending 4H plus close opposing structure." },
  "cont4h-discount": { family: "continuation@4H from the cheap half of the previous day", conditions: [CONT, c("loc.dayPos", "lte", 0.5, "the entry is in the stop-side half of the previous day's range (discount for a long, premium for a short)")], hypothesis: "Continuation entries taken from the better half of the previous day's range." },
  "pullback4h-discount": { family: "pullback-resumption@4H from the cheap half of the previous day", conditions: [CONT, PULL, c("loc.dayPos", "lte", 0.5, "the entry is in the stop-side half of the previous day's range")], triggerKinds: ["CHoCH"], hypothesis: "Pullback resumption in a 4H trend, entered from the better half of the previous day." },
  "first-break": { family: "first break of the kill zone", conditions: [c("kz.eventIndex", "eq", 0, "the first CHoCH / BOS in the trade direction on this timeframe in this kill zone")], hypothesis: "The first structure break of a kill zone in a direction carries more than later ones." },
  "cont4h-first-break": { family: "continuation@4H, first break", conditions: [CONT, c("kz.eventIndex", "eq", 0, "the first CHoCH / BOS in the trade direction in this kill zone")], hypothesis: "The first break of a kill zone in the 4H trend direction." },
  "kz-extreme-reclaim": { family: "reversal from the kill-zone extreme", conditions: [c("loc.kzPos", "lte", 0.25, "the entry is within the stop-side quarter of the kill zone's range so far")], triggerKinds: ["CHoCH"], hypothesis: "A CHoCH taken near the kill zone's own extreme (a failed push) turns the local move." },
  "cont4h-kz-extreme": { family: "continuation@4H from the kill-zone extreme", conditions: [CONT, c("loc.kzPos", "lte", 0.25, "the entry is within the stop-side quarter of the kill zone's range so far")], triggerKinds: ["CHoCH"], hypothesis: "In a 4H trend, a CHoCH near the kill zone's counter-trend extreme resumes the trend." },
  "aligned-pullback": { family: "full alignment pullback", conditions: [c("sw.W", "eq", 1, "Weekly swing with the trade"), c("sw.D", "eq", 1, "Daily swing with the trade"), c("sw.H4", "eq", 1, "4H swing with the trade"), PULL], triggerKinds: ["CHoCH"], hypothesis: "Weekly, Daily and 4H swings all with the trade and a 15m pullback that ends with a CHoCH." },
  "h1-pullback": { family: "1H pullback resumption", conditions: [c("sw.D", "eq", 1, "Daily swing with the trade"), c("sw.H4", "eq", 1, "4H swing with the trade"), c("int.H1", "eq", -1, "the 1H internal structure is against the trade (a 1H pullback)")], triggerKinds: ["CHoCH"], hypothesis: "A 5m / 15m CHoCH that turns a 1H pullback inside a Daily and 4H trend." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of the baseline. Shows how a random filter scores under this protocol." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
const STOP_VARIANTS = ["cont4h-discount", "first-break", "h1-pullback"];

const specs = [];
const add = (o) => specs.push(T.make(Object.assign({ semanticVersion: "0.1.0", createdAt: "2026-09-26T13:00:00Z" }, o)));
for (const s of SESS) {
  const S = s.toLowerCase();
  for (const [k, f] of Object.entries(FAM)) {
    add({ specId: `b02-${S}-${k}`, sessions: [s], family: f.family, conditions: f.conditions || [], planConditions: f.plan, triggerKinds: f.triggerKinds, hypothesis: f.hypothesis, extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: `b01-${S}-baseline` } });
    if (STOP_VARIANTS.includes(k)) add({ specId: `b02-${S}-${k}-stop-killzone-extreme`, sessions: [s], family: f.family, conditions: f.conditions || [], planConditions: f.plan, triggerKinds: f.triggerKinds, stopKind: "killzone-extreme", hypothesis: `${f.hypothesis} Stop beyond the kill zone's extreme so far.`, extra: { role: "stop-variant", parent: `b02-${S}-${k}` } });
  }
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-02", frozenAt: "2026-09-26T13:00:00Z", parentBatch: "batch-01",
  motivation: "Batch 01 (144 specs): baselines -0.04R (London), -0.01R (NY AM, NY PM); in every planned-R, stop-size, timeframe and direction bucket the win rate sat on the no-information break-even 1 / (1 + planned R). Two specs passed development and both failed the untouched holdout (London -0.118R, NY AM -0.054R); walk-forward selection gave no positive out-of-sample result in NY AM or NY PM. Batch 02 tests location (the previous day's range, the kill zone's own extreme), the order of the break inside the kill zone, near structure, and deeper alignment, plus two placebo controls that measure how often a meaningless filter passes this protocol.",
  priorPeeks: ["Batch-01 development and holdout results were seen before this plan (they are its motivation)."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "read once in batch 01 for two specs; each further read is counted in a cumulative Bonferroni budget" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "untouched", note: "coins never used by any Nexus study; the same calendar period as development, so market-wide effects are shared (a limitation), but no rule was ever fitted on these symbols" },
  },
  coinGroups: { A: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"], B: ["BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"] },
  successCriterion: {
    development: "as batch 01: settled >= 150; mean R > 0; 90% lower bound > 0; at least 4 of 6 folds positive; both coin groups positive",
    finalists: "per session at most 2 passing specs with the highest 90% lower bounds; placebo specs can never be finalists (they measure the false-positive rate)",
    newCoinHoldout: "each finalist read once on the new coins: settled >= 150, mean R > 0 and cluster-bootstrap p(mean <= 0) below 0.10 / (finalists of this batch)",
    timeHoldout: "only finalists that pass the new-coin holdout are read on the 2020-09 to 2022-08 window, once, with p below 0.10 / (all time-holdout reads so far including batch 01's two)",
    unit: "gross mechanical R per settled observation",
  },
  specs,
};
const out = path.join(__dirname, "batch-02.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-02.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-02: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
