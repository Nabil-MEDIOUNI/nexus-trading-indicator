#!/usr/bin/env node
// Writes the frozen plan of research batch 05 (cockpit/research/plans/batch-05.json). Frozen before any batch-05 result exists.
// Motivation: the direction study (development window) found that price gives back 0.04 to 0.10 of a 4H range after ANY closed
// CHoCH / BOS in every kill zone, longs and shorts alike, strongest in NY AM and strongest when the trigger already sits at the
// kill zone's extreme with the 5m and EMA agreeing. Batch 04 entered the break on the retracement. Batch 05 asks the other
// question: trade AGAINST the break, at its close. Each event is built for the opposite direction (engine/candidates.js option
// fade), so every feature, stop reference and target reference is read for the fade trade. The stop is beyond the break's own
// extreme (the leg extreme, the 15m swing or the 1H swing), the target the first structural reference at least 1.5R away.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYAM", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const FAM = {
  base: { family: "fade every break", conditions: [], hypothesis: "Trade against every closed CHoCH / BOS after the first 30 minutes." },
  "at-extreme": { family: "fade a break at the kill zone extreme", conditions: [c("loc.kzPos", "lte", 0.25, "the fade entry is within the stop-side quarter of the kill zone's range so far (the break already ran to the extreme)")], hypothesis: "The worst with-break entries sit at the extreme; the fade is the mirror." },
  "mixed-2of4": { family: "fade a break that runs against the higher timeframes", conditions: [c("align.htf", "gte", 2, "at least 2 of the Weekly, Daily, 4H and 1H swings point the fade's way")], hypothesis: "A break against the higher-timeframe swings is more likely to fail." },
  "ema-with": { family: "fade with the 15m EMA channel", conditions: [c("ema.M15", "eq", 1, "the 15m EMA channel points the fade's way")], hypothesis: "The 15m EMA channel already points back." },
  "sweep-reclaim": { family: "fade after a sweep and reclaim of a Nexus level", conditions: [c("kz.move", "eq", "sweep-reclaim", "a Nexus level was swept and price came back inside")], hypothesis: "A break after a sweep is a trap." },
  "prev-fits": { family: "fade the way the previous kill zone went", conditions: [c("kz.prevFits", "eq", true, "the previous kill zone's behaviour points the fade's way")], hypothesis: "The previous kill zone's move continues against this break." },
  "sofar-fits": { family: "fade, the kill zone so far agrees", conditions: [c("kz.soFarFits", "eq", true, "the kill zone so far points the fade's way")], hypothesis: "The kill zone's own story supports the fade." },
  "htf-with-extreme": { family: "fade at the extreme, with the 4H swing", conditions: [c("loc.kzPos", "lte", 0.25, "the fade entry is within the stop-side quarter of the kill zone's range so far"), c("sw.H4", "eq", 1, "the 4H swing points the fade's way")], hypothesis: "Fade at the extreme only when the 4H swing agrees." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of the baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
const STOPS = { "break-leg-extreme": "leg", "swing-15m": "s15", "swing-1h": "s1h" };

const specs = [];
for (const s of SESS) for (const [k, f] of Object.entries(FAM)) for (const [stop, sl] of Object.entries(STOPS)) {
  const spec = T.make({ specId: `b05-${s.toLowerCase()}-${k}-${sl}`, sessions: [s], family: f.family, conditions: f.conditions, stopKind: stop, hypothesis: f.hypothesis, createdAt: "2026-09-26T23:00:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: `b05-${s.toLowerCase()}-base-${sl}` } });
  spec.entryRule = Object.assign({}, spec.entryRule, { kind: "fade-trigger-close", fade: true });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-05", frozenAt: "2026-09-26T23:00:00Z", parentBatch: "batch-04",
  motivation: "The direction study found a strong give-back after every CHoCH / BOS (t about -12, all kill zones). Batch 04 entered the break on the retracement (one provisional candidate: NY PM, EMA pullback, 50 percent retrace). This batch trades against the break at its close.",
  priorPeeks: ["Batch-01 to batch-04 results and the direction study on the development window were seen before this plan. The holdout windows were read in earlier batches for their finalists only; each further read counts in the significance bar."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 and 04", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 04", note: "each further read counts in the significance bar" },
  },
  coinGroups: { A: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"], B: ["BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"] },
  successCriterion: {
    development: "settled >= 150; mean R > 0; 90% lower bound > 0; at least 4 of 6 folds positive; both coin groups positive",
    finalists: "per session at most 2 passing specs with the highest 90% lower bounds; placebo specs can never be finalists",
    holdouts: "each finalist is read once on the old years and once on the new coins (then, if both pass, once on 2020-09 to 2022-08): settled >= 100 or 150, mean R > 0 and cluster-bootstrap p(mean <= 0) below 0.10 / (all reads of that window so far). Validated only when every read passes.",
    unit: "gross mechanical R per settled observation",
  },
  specs,
};
const out = path.join(__dirname, "batch-05.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-05.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-05: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
