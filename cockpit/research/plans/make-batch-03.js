#!/usr/bin/env node
// Writes the frozen plan of research batch 03 (cockpit/research/plans/batch-03.json). Frozen before any batch-03 result exists.
// The matrix: every session (London, NY AM, NY PM) x four stop references (the break leg, the 15m swing, the 1H swing, the 4H swing,
// the swing stops answering the trader's 2026-09-26 correction) x families made from the Nexus features that describe what happened
// before the kill zone (the previous kill zone, the one before it, Asia and the previous NY PM, the previous day and the previous 4H),
// inside it, and the higher-timeframe picture in MIXED states (never a fully green or red table). Target: the first structural
// reference at least 1.5R away (the trader's minimum). Placebo controls measure how often a meaningless filter looks good.
const fs = require("fs");
const path = require("path");
const T = require("../spec-template.js");
const C = require("../../engine/canonical.js");

const SESS = ["London", "NYAM", "NYPM"];
const c = (feature, op, value, text) => ({ feature, op, value, text });
const PULL = c("pullback.M15", "truthy", null, "the 15m internal structure was against the trade before the trigger (a pullback)");
const FAM = {
  base: { family: "baseline", conditions: [], hypothesis: "Every closed CHoCH / BOS after the first 30 minutes of the kill zone, with this stop." },
  "prev-fits": { family: "previous kill zone agrees", conditions: [c("kz.prevFits", "eq", true, "the previous kill zone's behaviour points the trade's way")], hypothesis: "Continuation of what the previous kill zone did (Asia before London, London before NY AM, NY AM before NY PM)." },
  "prev-against": { family: "previous kill zone disagrees", conditions: [c("kz.prevFits", "eq", false, "the previous kill zone's behaviour points against the trade")], hypothesis: "A reversal of the previous kill zone's move." },
  "sofar-fits": { family: "this kill zone so far agrees", conditions: [c("kz.soFarFits", "eq", true, "the kill zone so far (sweep and reclaim, or break and hold) points the trade's way")], hypothesis: "The kill zone's own story so far supports the trade." },
  "sweep-reclaim": { family: "sweep and reclaim", conditions: [c("kz.move", "eq", "sweep-reclaim", "a Nexus level was swept and price came back inside")], hypothesis: "A swept level that price took back precedes the move." },
  "break-hold": { family: "break and hold", conditions: [c("kz.move", "eq", "break-hold", "a Nexus level broke and held")], hypothesis: "A broken level that held precedes the move." },
  "pd-swept": { family: "previous day extreme swept", conditions: [c("swept.pd", "truthy", null, "the previous day's extreme against the trade was swept and taken back")], hypothesis: "A sweep of the previous day's high or low." },
  "p4h-swept": { family: "previous 4H extreme swept", conditions: [c("swept.p4h", "truthy", null, "the previous 4H extreme against the trade was swept and taken back")], hypothesis: "A sweep of the previous 4H high or low." },
  "asia-swept": { family: "Asia extreme swept", conditions: [c("swept.asia", "truthy", null, "the Asia extreme against the trade was swept and taken back")], hypothesis: "A sweep of the Asia range (a London and NY idea)." },
  "held-with": { family: "a level held in the trade direction", conditions: [c("held.pd", "truthy", null, "the previous day's extreme in the trade direction was broken and held")], hypothesis: "A previous-day level broken and held." },
  "mixed-2of4": { family: "at least 2 of Weekly, Daily, 4H, 1H swings with the trade, mixed allowed", conditions: [c("align.htf", "gte", 2, "at least 2 of the Weekly, Daily, 4H and 1H swings point the trade's way")], hypothesis: "Partial higher-timeframe agreement, the state where the table is mixed and the entry is not late." },
  "mixed-pullback": { family: "swing with the trade on 4H, a 15m pullback, mixed elsewhere", conditions: [c("sw.H4", "eq", 1, "the 4H swing points the trade's way"), PULL], triggerKinds: ["CHoCH"], hypothesis: "A pullback inside a 4H swing, no other agreement needed." },
  "ema-pullback": { family: "EMA pullback", conditions: [c("ema.M15", "eq", -1, "the 15m EMA channel is against the trade (price pulled back through it)"), c("ema.H1", "ne", -1, "the 1H EMA channel is not against the trade")], hypothesis: "The trade resumes after the 15m EMA channel was against it, with the 1H EMA not against it." },
  "sw1h-with": { family: "1H swing with the trade, mixed elsewhere", conditions: [c("sw.H1", "eq", 1, "the 1H swing points the trade's way")], hypothesis: "The trade follows the 1H swing." },
  "placebo-0": { family: "placebo control", conditions: [c("placebo.bit", "eq", 0, "placebo: half of the signals, chosen by the id (no market meaning)")], hypothesis: "Control: a meaningless half of the baseline." },
  "placebo-1": { family: "placebo control", conditions: [c("placebo.bit", "eq", 1, "placebo: the other half")], hypothesis: "Control: the other meaningless half." },
};
const STOPS = { "break-leg-extreme": "leg", "swing-15m": "s15", "swing-1h": "s1h", "swing-4h": "s4h" };

const specs = [];
for (const s of SESS) for (const [k, f] of Object.entries(FAM)) for (const [stop, short] of Object.entries(STOPS)) {
  specs.push(T.make({ specId: `b03-${s.toLowerCase()}-${k}-${short}`, sessions: [s], family: f.family, conditions: f.conditions, triggerKinds: f.triggerKinds, stopKind: stop, hypothesis: f.hypothesis,
    createdAt: "2026-09-26T18:00:00Z", extra: { role: k.startsWith("placebo") ? "placebo" : "family", parent: `b03-${s.toLowerCase()}-base-${short}` } }));
}

const plan = {
  schema: "nexus-research-plan/1", batchId: "batch-03", frozenAt: "2026-09-26T18:00:00Z", parentBatch: "batch-02",
  motivation: "Batches 01 and 02 (189 specs) found no validated rule: the break-leg stop with a structural target sits on the no-information break-even. The trader (2026-09-26) asked for stops beyond the swing and for mixed table states. This batch adds the 1H and 4H swing stops and the previous-kill-zone, previous-day, previous-4H and Asia context, for all three kill zones, and reads the untouched 2018 to 2019 window and the coins no study has used.",
  priorPeeks: ["Batch-01 and batch-02 development results were seen before this plan; the stop kinds swing-1h and swing-4h and the families here were not run before."],
  source: { exchange: "Binance", sourceRole: "historical-proxy", note: "USDT pairs; proxy evidence, not Kraken operational proof." },
  windows: {
    warmup: ["2020-01-01", "2020-09-01"],
    development: { from: "2022-08-15", to: "2026-09-19", status: "contaminated by batches 01 and 02" },
    folds: [["2023-08-15", "2024-02-15"], ["2024-02-15", "2024-08-15"], ["2024-08-15", "2025-02-15"], ["2025-02-15", "2025-08-15"], ["2025-08-15", "2026-02-15"], ["2026-02-15", "2026-09-19"]],
    oldYears: { coins: ["BTC", "ETH", "XRP", "LTC", "BNB", "ADA", "LINK", "ATOM"], from: "2018-09-01", to: "2019-12-31", status: "untouched", note: "Binance 2018-2019, never used by any Nexus study; warmup is the data before 2018-09-01" },
    newCoinHoldout: { coins: ["AVAX", "UNI", "AAVE", "NEAR", "FIL", "ETC", "BCH", "XLM", "TRX", "INJ"], from: "2022-08-15", to: "2026-09-19", status: "read once in batch 02 for one spec", note: "coins never used to choose any rule; same calendar period as development, so market-wide luck is shared" },
  },
  coinGroups: { A: ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"], B: ["BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"] },
  successCriterion: {
    development: "settled >= 150; mean R > 0; 90% lower bound > 0; at least 4 of 6 folds positive; both coin groups positive",
    finalists: "per session at most 2 passing specs with the highest 90% lower bounds; placebo specs can never be finalists",
    holdouts: "each finalist is read once on the untouched 2018-2019 window (old-years) and once on the new coins: settled >= 100 (old years) or 150 (new coins), mean R > 0 and cluster-bootstrap p(mean <= 0) below 0.10 / (finalists of this batch). A rule is validated only when BOTH reads pass.",
    unit: "gross mechanical R per settled observation",
  },
  specs,
};
const out = path.join(__dirname, "batch-03.json");
if (fs.existsSync(out) && !process.argv.includes("--force")) throw new Error("batch-03.json exists; plans are frozen");
fs.writeFileSync(out, JSON.stringify(plan, null, 2));
console.log(`batch-03: ${specs.length} specs, plan sha256 ${C.hashOf(plan)}`);
