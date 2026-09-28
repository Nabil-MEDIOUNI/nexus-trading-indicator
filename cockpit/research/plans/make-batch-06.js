#!/usr/bin/env node
// Writes the frozen plan of research batch 06 (cockpit/research/plans/batch-06.json). Frozen before any batch-06 result exists.
// Source: the trader's Miro board (2026-09-26): the strategy frame (Continuation, Killzone Sweeps, Reversals), the pre-trade checklist
// (Daily bias first, the killzone, important levels and liquidity, a clear 5m or 15m reaction, wait for the retracement, EMAs as
// confluence, one SL and one TP of at least 1.5R) and the observations and journaled trades that worked:
//   * "When price already broke the Asia high and the bias is bullish, London carries on the same way."
//   * "London sweeps the Asia low and prints a 5m / 15m CHoCH: reversal, stop beyond that sweep."
//   * "Clean 4H CHoCH, the 1H sweeps liquidity and reverses with the 4H: A+."
//   * "Killzone sweep + continuation: the whole table bearish, Asia high swept before London, a 15m CHoCH and a new swing low."
//   * "Continuation of the 1H swing: price mitigates a demand zone, the 15m prints a CHoCH and the EMA flips."
// Earlier batches tested single conditions. This one tests the trader's setups as the whole rule: the bias gate (Daily, 4H and 1H
// swings with the trade) together with the sweep or the held level, the CHoCH, the EMA, entered at the trigger close or on the
// retracement, with the stop beyond the sweep (the kill zone extreme so far), the break leg or the 15m swing.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYAM", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const BIAS = [c("sw.D", "eq", 1, "the Daily swing points the trade's way"), c("sw.H4", "eq", 1, "the 4H swing points the trade's way"), c("sw.H1", "eq", 1, "the 1H swing points the trade's way")];
const FAM = {
  "bias-only": { family: "bias gate alone", conditions: BIAS, hypothesis: "Daily, 4H and 1H swings with the trade, any trigger." },
  "bias-sweep": { family: "bias, sweep and CHoCH", conditions: [...BIAS, c("kz.move", "eq", "sweep-reclaim", "a Nexus level against the trade was swept and price came back inside")], triggerKinds: ["CHoCH"], hypothesis: "The killzone sweep: bias aligned, a level swept, a CHoCH back the bias way, stop beyond the sweep." },
  "bias-asia-sweep": { family: "bias, Asia swept and CHoCH", conditions: [...BIAS, c("swept.asia", "truthy", null, "the Asia extreme against the trade was swept and taken back")], triggerKinds: ["CHoCH"], hypothesis: "London (and the sessions after it) sweeps the Asia extreme, then a CHoCH the bias way." },
  "bias-asia-held": { family: "bias, Asia broken and held", conditions: [...BIAS, c("held.asia", "truthy", null, "the Asia extreme in the trade direction was broken and held")], hypothesis: "Asia already broken with the bias: the killzone carries on the same way." },
  "h1-ema-continuation": { family: "1H swing continuation, EMA flipped", conditions: [c("sw.H1", "eq", 1, "the 1H swing points the trade's way"), c("sw.H4", "eq", 1, "the 4H swing points the trade's way"), c("ema.M15", "eq", 1, "the 15m EMA channel points the trade's way (flipped)"), c("pullback.M15", "truthy", null, "the 15m internal structure was against the trade before the trigger")], triggerKinds: ["CHoCH"], hypothesis: "Continuation of the 1H swing after a pullback: a 15m CHoCH with the EMA flipping." },
  "h4-choch-aplus": { family: "4H CHoCH with the 1H (A+)", conditions: [c("ev.H4", "eq", "CHoCH", "the last 4H break is a CHoCH in the trade's direction"), c("sw.H1", "eq", 1, "the 1H swing points the trade's way"), c("int.H1", "eq", 1, "the 1H internal structure points the trade's way")], hypothesis: "A clean 4H CHoCH and the 1H aligned with it: the trader's A+ picture." },
  "full-table": { family: "the table aligned", conditions: [...BIAS, c("int.H4", "eq", 1, "the 4H internal structure points the trade's way"), c("int.H1", "eq", 1, "the 1H internal structure points the trade's way"), c("int.M15", "eq", 1, "the 15m internal structure points the trade's way"), c("ema.M15", "eq", 1, "the 15m EMA channel points the trade's way")], hypothesis: "Every row of the Market Direction Table with the trade after the trigger (the trader's continuation trades)." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of the baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
const ENTRIES = [[0, "c"], [0.382, "f38"], [0.5, "f50"], [0.618, "f62"]];
const STOPS = { "killzone-extreme": "kz", "break-leg-extreme": "leg", "swing-15m": "s15" };

const specs = [];
for (const s of SESS) for (const [k, f] of Object.entries(FAM)) for (const [frac, el] of ENTRIES) for (const [stop, sl] of Object.entries(STOPS)) {
  const spec = T.make({ specId: `b06-${s.toLowerCase()}-${k}-${el}-${sl}`, sessions: [s], family: f.family, conditions: f.conditions, triggerKinds: f.triggerKinds, stopKind: stop, hypothesis: f.hypothesis, createdAt: "2026-09-26T23:30:00Z",
    extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: `b06-${s.toLowerCase()}-bias-only-${el}-${sl}` } });
  if (frac) spec.entryRule = Object.assign({}, spec.entryRule, { kind: "retrace-limit", retraceFraction: frac, expiryMinutes: 180, fillRule: "limit-fill/1" });
  specs.push(spec);
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-06", frozenAt: "2026-09-26T23:30:00Z", parentBatch: "batch-05",
  motivation: "Five batches encoded single conditions. The trader's board describes whole setups (bias gate, sweep or held level, CHoCH, EMA flip, retracement entry, stop beyond the sweep, at least 1.5R). This batch tests those setups as written, in every killzone, and in particular the London setups: Asia swept then a CHoCH, and Asia broken and held then a continuation.",
  priorPeeks: ["Batch-01 to batch-05 results and the direction study were seen before this plan. The trader's Miro board (strategies, checklist, observations, trades) is the source of the families."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    holdout: { from: "2020-09-01", to: "2022-08-01", status: "partly used", note: "each read counts in the significance bar" },
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "read in batches 03 to 05", note: "each further read counts in the significance bar" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read in batches 02 to 05", note: "each further read counts in the significance bar" },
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
const out = path.join(__dirname, "batch-06.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-06.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-06: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
