#!/usr/bin/env node
// Forward-trade review (research, read only): what the closed journal trades say about stops, targets and setups.
//   node cockpit/research/forward-review.js [--journal cockpit/data/journal.json]
// For every closed trade it reads the result in R, the stop distance in ATRs and in percent, and the after-exit verdict, then
// groups them by setup, killzone and stop size. Small samples are marked: a group under 20 trades is a pointer, not evidence.
const fs = require("fs");
const path = require("path");
const { flag, run } = require("../tools/cli-flags.js");

const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);

function load(file) {
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  const items = Array.isArray(j) ? j : Object.values(j.entries || j);
  return items.filter((e) => e && e.status === "closed" && Number.isFinite(e.rMultiple));
}

function summarize(list) {
  const r = list.map((e) => e.rMultiple), n = r.length;
  return { n, avgR: r2(mean(r)), winRate: n ? r2(r.filter((x) => x > 0).length / n) : null, sample: n < 20 ? "pointer only (under 20)" : "ok" };
}

function group(list, keyFn) {
  const g = {};
  for (const e of list) { const k = keyFn(e); (g[k] = g[k] || []).push(e); }
  return Object.fromEntries(Object.entries(g).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => [k, summarize(v)]));
}

function review(trades) {
  const stopPct = (e) => Math.abs(e.entry - e.stop) / e.entry;
  const stopAtr = (e) => (e.atrAtEntry > 0 ? Math.abs(e.entry - e.stop) / e.atrAtEntry : null);
  const losses = trades.filter((e) => e.rMultiple < 0), wins = trades.filter((e) => e.rMultiple > 0);
  const verdicts = (l) => { const c = {}; for (const e of l) { const v = (e.afterExit && e.afterExit.verdict) || "none"; c[v] = (c[v] || 0) + 1; } return c; };
  const band = (x) => (x == null ? "unknown" : x < 1 ? "under 1 ATR" : x < 2 ? "1 to 2 ATR" : x < 3 ? "2 to 3 ATR" : "over 3 ATR");
  // the losses the after-exit follow-up marked as a stop that was too tight: they would have won with a wider stop
  const tight = losses.filter((e) => e.afterExit && e.afterExit.verdict === "stop-too-tight");
  return {
    trades: summarize(trades), autoOnly: summarize(trades.filter((e) => e.source === "auto")),
    byPattern: group(trades, (e) => e.pattern || "unknown"), bySession: group(trades, (e) => e.sess), bySide: group(trades, (e) => (e.dir === 1 ? "long" : "short")),
    byStopSizeInAtr: group(trades, (e) => band(stopAtr(e))),
    stopPercent: { winsMean: r2(mean(wins.map(stopPct)) * 100), lossesMean: r2(mean(losses.map(stopPct)) * 100), note: "means, in percent of price" },
    afterExit: { losses: verdicts(losses), wins: verdicts(wins) },
    stopTooTightLosses: { n: tight.length, shareOfLosses: losses.length ? r2(tight.length / losses.length) : null },
  };
}

if (require.main === module) run(async () => {
  const argv = process.argv.slice(2);
  const file = flag(argv, "journal", path.join(__dirname, "..", "data", "journal.json"));
  console.log(JSON.stringify(review(load(file)), null, 2));
}, { name: "forward-review" });
module.exports = { review, load, summarize };
