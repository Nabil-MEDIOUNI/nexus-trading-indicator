#!/usr/bin/env node
// Writes the frozen plan of research batch 14 (cockpit/research/plans/batch-14.json). Frozen before any batch-14 result exists.
// The one question left open: does stacking London's two real, separately-found gains (the live family's own 4H CHoCH
// condition, and the Silver Bullet middle-third time window that cut its median hold time from about 50 hours to 25, batch
// 12) beat either alone, on the exact stop and target the live candidate already uses. Read on the same window as every batch,
// London only.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAM = {
  "h4-choch-silver-bullet": { family: "4H CHoCH with the trade, and inside the killzone's middle third", conditions: [c("ev.H4", "eq", "CHoCH", "the last 4H break is a CHoCH in the trade's direction"), c("kz.minutesIn", "gte", 45, "at least 45 minutes into the killzone"), c("kz.minutesIn", "lte", 105, "at most 105 minutes into the killzone")], hypothesis: "The live family's own condition, stacked with the Silver Bullet window: does narrowing the time also narrow onto the better CHoCH reads, not just faster ones." },
  "h4-choch": { family: "4H CHoCH with the trade, no condition on time", conditions: [c("ev.H4", "eq", "CHoCH", "the last 4H break is a CHoCH in the trade's direction")], hypothesis: "The live family's own condition alone, read again on this exact window for a fair comparison." },
  "silver-bullet": { family: "the killzone's middle third, no condition on the 4H CHoCH", conditions: [c("kz.minutesIn", "gte", 45, "at least 45 minutes into the killzone"), c("kz.minutesIn", "lte", 105, "at most 105 minutes into the killzone")], hypothesis: "The Silver Bullet window alone, read again on this exact window for a fair comparison." },
  base: { family: "baseline", conditions: [], hypothesis: "Every closed CHoCH / BOS after the first 30 minutes, the reference point." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of this window's baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};

const specs = [];
for (const [k, f] of Object.entries(FAM)) {
  const spec = T.make({ specId: `b14-london-${k}`, sessions: ["London"], family: f.family, conditions: f.conditions, stopKind: "level-pd", targetGroups: ["levels", "swings", "zones"], hypothesis: f.hypothesis, createdAt: "2026-09-27T21:00:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: "b08-london-h4-choch-h1-pd-z" } });
  spec.targetRule = Object.assign({}, spec.targetRule, { firstAtLeastMinimum: true });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-14", frozenAt: "2026-09-27T21:00:00Z", parentBatch: "batch-12",
  motivation: "London's two real, separately-found gains this session: the live family's own 4H CHoCH condition, and the Silver Bullet middle-third time window (batch 12) that cut median hold time from about 50 hours to 25 while staying positive on every window. This batch reads them stacked together, and each alone again for a fair same-window comparison, on the live candidate's exact stop and target, to decide what actually goes live.",
  priorPeeks: ["Batches 01 to 13 and the direction study were seen before this plan. Batch 12 read the 4H CHoCH condition and the Silver Bullet window separately; this is the first read of them stacked together."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 to 13", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 13", note: "each further read counts in the significance bar" },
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
const out = path.join(__dirname, "batch-14.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-14.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-14: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
