#!/usr/bin/env node
// Does a fresh RSI divergence at the trigger say anything about a killzone-system trade's result? Research only: this never
// changes the live detector, killzone-system has no onlyWhen / skipWhen hook to filter by (engine/detector.js scanSystem does
// not call skipBy), so this reads facts.rsiDiv on a real backtest dump after the fact, split into two full years so a real
// read never rests on one window alone (docs/cockpit.md: "judge an idea only when it holds in months... it was not chosen on").
//   node cockpit/tools/backtest.js --days 730 --dump trades.json     (one dump, two years, no holdout: this script splits it)
//   node cockpit/tools/rsi-divergence-study.js trades.json
const fs = require("fs");
const C = require("../engine/conditions.js");

const file = process.argv[2];
if (!file) { console.error("usage: node cockpit/tools/rsi-divergence-study.js <backtest --dump file>"); process.exit(1); }
const all = JSON.parse(fs.readFileSync(file, "utf8"));
const closed = all.filter((t) => (t.outcome === "win" || t.outcome === "loss") && t.styleId === "killzone-system" && Number.isFinite(t.rMultiple));
if (!closed.length) { console.error("no closed killzone-system trades in this dump"); process.exit(1); }

// The two named buckets: "with" (a fresh divergence, regular or hidden, agreeing with the trade's own direction) and
// "against" (agreeing with neither, or actively opposing it). "none" is not printed as its own row: it is what "all trades"
// minus "with" minus "against" already is, and it dominates every window (a fresh divergence at the exact trigger is rare).
function bucket(t) {
  const names = C.featuresOf(t);
  if (names.includes("rsidiv-regular-with") || names.includes("rsidiv-hidden-with")) return "with";
  if (names.includes("rsidiv-regular-against") || names.includes("rsidiv-hidden-against")) return "against";
  return "none";
}
const stat = (l) => {
  const n = l.length, sum = l.reduce((a, t) => a + t.rMultiple, 0);
  return { n, exp: n ? sum / n : null, sum, winRate: n ? l.filter((t) => t.rMultiple > 0).length / n : null };
};
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
const line = (label, l) => { const s = stat(l); console.log(`${label.padEnd(28)} n=${String(s.n).padStart(4)}  win=${s.winRate == null ? " -" : Math.round(s.winRate * 100) + "%"}  exp=${s.exp == null ? " -" : (s.exp >= 0 ? "+" : "") + r3(s.exp) + "R"}  sum=${s.sum >= 0 ? "+" : ""}${r3(s.sum)}R`); };

const t1 = Math.max(...closed.map((t) => t.time)), oneYear = 365 * 86400000, cut = t1 - oneYear;
const windows = [["last year", closed.filter((t) => t.time >= cut)], ["year before (holdout)", closed.filter((t) => t.time < cut)]];
for (const [label, trades] of windows) {
  console.log(`\n== ${label}, n=${trades.length} closed killzone-system trades ==`);
  line("all", trades);
  for (const b of ["with", "against"]) line(`  rsidiv ${b} the trade`, trades.filter((t) => bucket(t) === b));
  line("  no fresh divergence (\"none\")", trades.filter((t) => bucket(t) === "none"));
}
console.log("\nRead, never applied: killzone-system has no onlyWhen hook, so nothing here changes what is live. A real edge would show the same sign in both windows on a sample that is not tiny; anything smaller than a few dozen trades in a bucket is not a read, it is noise.");
