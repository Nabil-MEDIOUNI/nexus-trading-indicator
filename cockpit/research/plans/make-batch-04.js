#!/usr/bin/env node
// Writes the frozen plan of research batch 04 (cockpit/research/plans/batch-04.json). Frozen before any batch-04 result exists.
// Motivation, from the direction study on the development window (research/direction-study.js): after ANY closed CHoCH / BOS
// price gives back 0.04 to 0.10 of a 4H range within 1 to 4 hours, in all three kill zones, for longs and shorts, and the worst
// entries are those already at the kill zone's extreme with the 5m and EMA agreeing. No feature slice has a positive drift.
// So a stop and a target set from the trigger close start from a losing price. Batch 04 enters where the trader's own rules say
// to: from a retracement (a limit order at 38, 50 or 62 percent of the break leg back from the trigger close, filled only if price
// comes back within 3 hours), with the stop beyond the break leg, the 15m swing or the 1H swing, and the first structural target
// at least 1.5R from the limit price. Fill rule: engine/settlement.js fillLimit (limit-fill/1). Placebos as before.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYAM", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAM = {
  base: { family: "baseline retrace", conditions: [], hypothesis: "Every closed CHoCH / BOS after the first 30 minutes, entered on the retracement." },
  "not-extreme": { family: "retrace, trigger not at the kill zone extreme", conditions: [c("loc.kzPos", "lte", 0.5, "the trigger close is in the stop-side half of the kill zone's range so far")], hypothesis: "The direction study's worst entries sit at the extreme; leave them out." },
  pullback: { family: "retrace after a 15m pullback", conditions: [c("pullback.M15", "truthy", null, "the 15m internal structure was against the trade before the trigger (a pullback)")], hypothesis: "A resumption after a pullback, entered on a further retracement." },
  "mixed-2of4": { family: "retrace, at least 2 of Weekly, Daily, 4H, 1H swings with the trade", conditions: [c("align.htf", "gte", 2, "at least 2 of the Weekly, Daily, 4H and 1H swings point the trade's way")], hypothesis: "Mixed higher-timeframe agreement is enough." },
  "ema-pullback": { family: "retrace, 15m EMA against, 1H EMA not against", conditions: [c("ema.M15", "eq", -1, "the 15m EMA channel is against the trade"), c("ema.H1", "ne", -1, "the 1H EMA channel is not against the trade")], hypothesis: "Resumption after price crossed the 15m EMA channel, with the 1H EMA not against." },
  "sofar-fits": { family: "retrace, the kill zone so far agrees", conditions: [c("kz.soFarFits", "eq", true, "the kill zone so far (sweep and reclaim, or break and hold) points the trade's way")], hypothesis: "The kill zone's own story supports the trade." },
  "sweep-reclaim": { family: "retrace after a sweep and reclaim", conditions: [c("kz.move", "eq", "sweep-reclaim", "a Nexus level was swept and price came back inside")], hypothesis: "A swept level taken back, entered on the retracement." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of the baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
const FRACS = [[0.382, "f38"], [0.5, "f50"], [0.618, "f62"]];
const STOPS = { "break-leg-extreme": "leg", "swing-15m": "s15", "swing-1h": "s1h" };

const specs = [];
for (const s of SESS) for (const [k, f] of Object.entries(FAM)) for (const [frac, fl] of FRACS) for (const [stop, sl] of Object.entries(STOPS)) {
  const spec = T.make({ specId: `b04-${s.toLowerCase()}-${k}-${fl}-${sl}`, sessions: [s], family: f.family, conditions: f.conditions, stopKind: stop, hypothesis: f.hypothesis, createdAt: "2026-09-26T21:00:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: `b04-${s.toLowerCase()}-base-${fl}-${sl}` } });
  spec.entryRule = Object.assign({}, spec.entryRule, { kind: "retrace-limit", retraceFraction: frac, expiryMinutes: 180, fillRule: "limit-fill/1: fills on the first closed 5m candle that trades through the level; cancelled at the first structural target or after 3 hours" });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-04", frozenAt: "2026-09-26T21:00:00Z", parentBatch: "batch-03",
  motivation: "Batches 01 to 03 (381 specs) entered at the trigger close and found nothing that survived an untouched window. The direction study shows price gives back 0.04 to 0.10 of a 4H range after any CHoCH / BOS in every kill zone (t around -12). This batch enters on the retracement, as the trader's rules say, and asks whether that changes the outcome.",
  priorPeeks: ["Batch-01 to batch-03 development results and the direction study on the development window were seen before this plan (they are its motivation). The old-years and new-coin windows were read in batches 02 and 03 for their finalists only."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "read in batches 01 and 02 for three specs; each further read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read once in batch 03 for four finalists", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 and 03", note: "coins never used to choose any rule; each further read counts in the significance bar" },
  },
  coinGroups: { A: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"], B: ["BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"] },
  successCriterion: {
    development: "settled (filled) >= 150; mean R > 0; 90% lower bound > 0; at least 4 of 6 folds positive; both coin groups positive",
    finalists: "per session at most 2 passing specs with the highest 90% lower bounds; placebo specs can never be finalists",
    holdouts: "each finalist is read once on the old years and once on the new coins (then, if both pass, once on 2020-09 to 2022-08): settled >= 100 or 150, mean R > 0 and cluster-bootstrap p(mean <= 0) below 0.10 / (all reads of that window so far). A rule is validated only when every read passes.",
    unit: "gross mechanical R per filled order",
    fillRate: "reported per spec (no fill: cancelled at the first target, expired after 3 hours)",
  },
  specs,
};
const out = path.join(__dirname, "batch-04.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-04.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-04: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
