#!/usr/bin/env node
// Writes the frozen plan of research batch 15 (cockpit/research/plans/batch-15.json). Frozen before any batch-15 result exists.
// NY AM's sweep-and-reversal family (batch 11: kz.soFarKind == "reversal") mixed with the AMD read (batch 12: kz.prevKind ==
// "reversal", the killzone before this one was itself a clean reversal): b12-nyam-after-reversal-ble-l passed development on
// its own (mean +0.096R, n=9,599, lower bound +0.007, 5/6 folds) but was not one of batch 12's own two auto-selected finalists
// (after-continuation had a higher lower bound), and a batch's holdout can only be read once for the finalists it declared. This
// batch reads it fresh, on its own, so it gets its own honest holdout read rather than staying an untested near miss.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAM = {
  "after-reversal": { family: "the previous killzone was itself a clean sweep-and-reversal", conditions: [c("kz.prevKind", "eq", "reversal", "the killzone right before this one swept the one before that and reversed, in a direction this trade continues")], hypothesis: "Batch 12's own near miss (passed development, not one of the two auto-selected finalists), read fresh for its own honest holdout." },
  "after-reversal-z": { family: "the same, with the wider target (levels, swings and zones) instead of levels alone", conditions: [c("kz.prevKind", "eq", "reversal", "the killzone right before this one swept the one before that and reversed, in a direction this trade continues")], hypothesis: "A fair comparison: does the narrower levels-only target (the one that passed) do better than the wider one on the same condition." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of this window's baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
const TARGETS = { l: ["levels"], z: ["levels", "swings", "zones"] };

const specs = [];
for (const [k, f] of Object.entries(FAM)) {
  const tl = k === "after-reversal-z" ? "z" : "l";
  const spec = T.make({ specId: `b15-nyam-${k}`, sessions: ["NYAM"], family: f.family, conditions: f.conditions, stopKind: "break-leg-extreme", targetGroups: TARGETS[tl], hypothesis: f.hypothesis, createdAt: "2026-09-28T01:00:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: "b12-nyam-after-reversal-ble-l" } });
  spec.targetRule = Object.assign({}, spec.targetRule, { firstAtLeastMinimum: true });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-15", frozenAt: "2026-09-28T01:00:00Z", parentBatch: "batch-12",
  motivation: "NY AM's after-reversal family (kz.prevKind == reversal, the AMD idea applied to the trader's own sweep-and-reversal picture) passed development in batch 12 on its own (mean +0.096R, n 9,599, lower bound +0.007) but was not one of batch 12's own two declared finalists, and a batch's holdout window can only be read once for the finalists it names. This batch reads it fresh, alone, so it is not left as an untested near miss.",
  priorPeeks: ["Batches 01 to 14 and the direction study were seen before this plan. Batch 12 already read this exact spec's development result; this batch does not repeat that read, it exists only to give it its own holdout, which batch 12's own finalist list could not."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 to 14", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 14", note: "each further read counts in the significance bar" },
  },
  coinGroups: { A: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"], B: ["BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"] },
  successCriterion: {
    development: "settled (filled) >= 150; mean R > 0; 90% lower bound > 0; at least 4 of 6 folds positive; both coin groups positive",
    finalists: "per session at most 2 passing specs with the highest 90% lower bounds; placebo specs can never be finalists",
    holdouts: "each finalist is read once on the old years and once on the new coins (then, if both pass, once on 2020-09 to 2022-08): settled >= 100 or 150, mean R > 0 and cluster-bootstrap p(mean <= 0) below 0.10 / (all reads of that window so far). Validated only when every read passes.",
    unit: "gross mechanical R per settled observation; median hours to resolve and percent resolved within 24 hours are also reported for every finalist, measured, never gated",
  },
  specs,
};
const out = path.join(__dirname, "batch-15.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-15.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-15: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
