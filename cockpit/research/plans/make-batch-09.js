#!/usr/bin/env node
// Writes the frozen plan of research batch 09 (cockpit/research/plans/batch-09.json). Frozen before any batch-09 result exists.
// What this tests, and only this: does a genuine top-down cascade (Weekly agrees, then Daily, then 4H, then 1H, in that order,
// engine/candidates.js cascadeOf) beat the narrow "4H CHoCH with the 1H swing" picture the live London candidate uses, and does
// isolating that picture's two halves say which one is doing the work? Motivated by batch-08's own finding: London's plain
// baseline (no condition at all) also passed development at +0.039R on 124,125 trades, about half the per-trade edge of the
// h4-choch-h1 family but five times the sample, so the edge is not exclusively that one picture. Stop and target are held fixed
// to each session's current live combo throughout (only this session already reads live: sessions/tests enforce nothing here
// touches stop or target vocabulary), so only the entry condition family changes. NYAM is included as a second read of the same
// cascade idea on a family that already reads a different kind of top-down mix (bias.against); NYPM is not: its only live
// candidate is a retrace entry (b04-nypm-ema-pullback-f50-leg), not the trigger-close entry this whole line of batches (04, 07,
// 08) reads, so a trigger-close cascade spec would not be comparable to anything NYPM actually runs. The baseline and placebo
// reads of batch-08 are not repeated here (they said what they said; repeating them only spends the significance budget this
// batch needs for its own new hypotheses); this batch's own two placebo controls are new reads of the current development
// window, since a control must come from the same window as what it controls for.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const c = (feature, op, value, text) => ({ feature, op, value, text });
// Each session's own live stop and target, held fixed (research/frozen-candidates.json, batch-08.json / batch-07.json).
const LIVE = {
  London: { stopKind: "level-pd", targetGroups: ["levels", "swings", "zones"] },
  NYAM: { stopKind: "level-p4h", targetGroups: ["levels", "swings", "fib"] },
};
const FAM = {
  "cascade-full": { family: "a full top-down cascade: Weekly, Daily, 4H and 1H all with the trade in an unbroken chain", conditions: [c("cascade.full", "eq", true, "Weekly, Daily, 4H and 1H all agree with the trade, Weekly first")], hypothesis: "The genuine top-down read: the higher timeframe actually sets the direction the lower ones confirm, not just an unordered majority." },
  "cascade-3plus": { family: "a top-down cascade of at least 3 (Weekly, Daily, 4H, or Weekly, Daily, 1H is not this: the chain starts at Weekly)", conditions: [c("cascade.htf", "gte", 3, "at least 3 of Weekly, Daily, 4H and 1H agree with the trade in an unbroken chain from Weekly")], hypothesis: "The full cascade may be too rare to trade often; one exception allowed, still ordered." },
  "cascade-any": { family: "Weekly itself agrees with the trade (the cascade at least starts)", conditions: [c("cascade.htf", "gte", 1, "at least Weekly agrees with the trade")], hypothesis: "The weakest genuine top-down read: does the very top of the chain matter at all." },
  "h4-choch-only": { family: "4H CHoCH with the trade, no condition on the 1H swing", conditions: [c("ev.H4", "eq", "CHoCH", "the last 4H break is a CHoCH in the trade's direction")], hypothesis: "Isolates half of the live family: is the 4H CHoCH alone doing the work batch 07/08 credited to it and the 1H swing together." },
  "h1-swing-only": { family: "1H swing with the trade, no condition on the 4H CHoCH", conditions: [c("sw.H1", "eq", 1, "the 1H swing points the trade's way")], hypothesis: "Isolates the other half: is the 1H swing alone doing the work." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of this window's baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};

const specs = [];
for (const [sess, live] of Object.entries(LIVE)) for (const [k, f] of Object.entries(FAM)) {
  const spec = T.make({ specId: `b09-${sess.toLowerCase()}-${k}`, sessions: [sess], family: f.family, conditions: f.conditions,
    stopKind: live.stopKind, targetGroups: live.targetGroups, hypothesis: f.hypothesis, createdAt: "2026-09-27T12:00:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: sess === "London" ? "b08-london-h4-choch-h1-pd-z" : "b07-nyam-asia-held-mixed-c-p4h-s" } });
  spec.targetRule = Object.assign({}, spec.targetRule, { firstAtLeastMinimum: true }); // matches the live specs this compares against
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-09", frozenAt: "2026-09-27T12:00:00Z", parentBatch: "batch-08",
  motivation: "Batch 08's own finding: London's plain baseline also passed development, about half the h4-choch-h1 family's per-trade edge but five times the sample, so the edge is not exclusively that one narrow picture. This batch reads a genuine top-down cascade (engine/candidates.js cascadeOf: Weekly, then Daily, then 4H, then 1H, in that order, not an unordered count) against the live families of London and NY AM, and isolates the two halves of London's own live family (the 4H CHoCH and the 1H swing) to see which is doing the work. Stop and target are held fixed to each session's current live combo throughout, so only the entry condition changes. NY PM is not read here: its only live candidate is a retrace entry, not the trigger-close entry this line of batches reads.",
  priorPeeks: ["Batches 01 to 08 and the direction study were seen before this plan. Batch 08 adopted order-block and fair-value-gap targets for London (b08-london-h4-choch-h1-pd-z) and read but did not adopt an order-block stop for NY AM; this batch does not repeat either read, it holds both stop/target combos fixed and reads new entry-condition families against them."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 to 08", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 08", note: "each further read counts in the significance bar" },
  },
  coinGroups: { A: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"], B: ["BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"] },
  successCriterion: {
    development: "settled (filled) >= 150; mean R > 0; 90% lower bound > 0; at least 4 of 6 folds positive; both coin groups positive",
    finalists: "per session at most 2 passing specs with the highest 90% lower bounds; placebo specs can never be finalists",
    holdouts: "each finalist is read once on the old years and once on the new coins (then, if both pass, once on 2020-09 to 2022-08): settled >= 100 or 150, mean R > 0 and cluster-bootstrap p(mean <= 0) below 0.10 / (all reads of that window so far). Validated only when every read passes.",
    unit: "gross mechanical R per settled observation",
  },
  specs,
};
const out = path.join(__dirname, "batch-09.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-09.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-09: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
