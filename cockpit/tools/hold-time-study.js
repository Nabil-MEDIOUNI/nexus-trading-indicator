#!/usr/bin/env node
// How long a setup takes to resolve, from a real backtest dump. Research only: never changes the live detector, and this
// project's significance bar is only ever about R, never about speed, so this is read, not gated. Motivated by the trader:
// London's provisional candidate waits far too long to resolve for everyday trading; this is the tool that first measured it
// (median 56 hours, only 27% within a day, against the live killzone-system's median 1.2 hours, 99% within a day) and is the
// same tool batch 10's finalists are read with.
//   node cockpit/tools/backtest.js --days 365 --styles killzone-system,<spec-id> --dump trades.json
//   node cockpit/tools/hold-time-study.js trades.json [styleId ...]
const fs = require("fs");

const [file, ...ids] = process.argv.slice(2);
if (!file) { console.error("usage: node cockpit/tools/hold-time-study.js <backtest --dump file> [styleId ...]"); process.exit(1); }
const all = JSON.parse(fs.readFileSync(file, "utf8"));
const styleIds = ids.length ? ids : [...new Set(all.map((t) => t.styleId).filter(Boolean))];

const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);
function studyOne(styleId) {
  const closed = all.filter((t) => t.styleId === styleId && (t.outcome === "win" || t.outcome === "loss") && Number.isFinite(t.resolvedTime) && Number.isFinite(t.time));
  if (!closed.length) { console.log(`${styleId}: no closed trades in this dump`); return; }
  const hrs = closed.map((t) => (t.resolvedTime - t.time) / 3600000).sort((a, b) => a - b);
  const n = hrs.length, pct = (p) => hrs[Math.min(n - 1, Math.floor(n * p))];
  const within = (h) => Math.round((100 * hrs.filter((x) => x <= h).length) / n);
  console.log(`${styleId}: n=${n}  median ${r1(pct(0.5))}h  p75 ${r1(pct(0.75))}h  p90 ${r1(pct(0.9))}h  max ${r1(hrs[n - 1])}h  within 24h ${within(24)}%  within 72h ${within(72)}%  within 168h (1wk) ${within(168)}%`);
}
for (const id of styleIds) studyOne(id);
