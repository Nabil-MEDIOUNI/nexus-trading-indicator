#!/usr/bin/env node
// The trader's own positions from the review page (web/review.html, cockpit/data/lab/labels.json), backtested: each position the
// trader dragged on the chart (where the trade should have been) runs on the Kraken 5m history with the same rules as the lab (a
// trade closes when price touches its stop or target, the stop first when one candle touches both, the 0.05% taker fee each side
// in R, and out after one day at the latest: day trading). Compared with the rules' trade of the same setup.
//   node cockpit/tools/review-positions.js        -> prints the comparison, writes cockpit/data/lab/review-positions.json
"use strict";
const path = require("path"), fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const H = require("../research/lib/harness.js");
const T = require("../engine/trade-state.js");

const DIR = process.env.NEXUS_LAB_DIR || path.join(__dirname, "..", "data", "lab"), MIN = 60000, DAY = 1440 * MIN, FEE = 0.0005;
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch (e) { return d; } };

// only: one setup's id (the review page's teaching loop asks for the one position the trader just made)
function run(only) {
  const labels = read("labels.json", {}), sample = read("review-sample.json", { setups: [] });
  const byId = new Map(sample.setups.map((s) => [s.id, s]));
  const db = new DatabaseSync(H.HISTORY, { readOnly: true });
  const rows = [];
  for (const [id, l] of Object.entries(labels)) {
    if (only && id !== only) continue;
    const s = byId.get(id), p = l.position;
    if (!s || !p) continue;
    const bars = db.prepare("SELECT t, o, h, l, c FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t<? ORDER BY t").all(s.coin, p.entryTime - 5 * MIN, p.entryTime + DAY)
      .map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
    const risk = Math.abs(p.entry - p.stop), feeR = (2 * FEE * p.entry) / risk;
    const res = T.resolveTrade({ dir: p.side, entry: p.entry, stop: p.stop, target: p.target, entryAt: p.entryTime, gross: true }, bars, Infinity);
    // the entry price must have traded at or after the entry moment, else the order would not have filled
    const filled = bars.some((b) => b.time + 5 * MIN > p.entryTime && b.low <= p.entry && b.high >= p.entry);
    let mine;
    if (!filled) mine = { R: 0, exit: "not filled", mins: 0 };
    else if (res) mine = { R: res.rMultiple - feeR, exit: res.exit, mins: (res.resolvedTime - p.entryTime) / MIN };
    else { const last = bars.filter((b) => b.time >= p.entryTime).pop(); mine = { R: last ? ((last.close - p.entry) * p.side) / risk - feeR : 0, exit: "one day", mins: DAY / MIN }; }
    rows.push({
      id, coin: s.coin, kz: s.kz, set: s.set, mineSetup: l.mine, decision: l.decision,
      rules: { side: s.side, entry: s.entry, stop: s.stop, target: s.target, R: s.outcome.R, exit: s.outcome.exit },
      mine: Object.assign({ side: p.side, entry: p.entry, stop: p.stop, target: p.target, plannedR: Math.abs(p.target - p.entry) / risk }, mine),
      changes: {
        sideFlipped: p.side !== s.side,
        entryMinutes: Math.round((p.entryTime - s.t) / MIN),
        stopPct: { rules: (Math.abs(s.entry - s.stop) / s.entry) * 100, mine: (risk / p.entry) * 100 },
        targetR: { rules: s.plannedR, mine: Math.abs(p.target - p.entry) / risk },
      },
    });
  }
  const avg = (l) => (l.length ? l.reduce((a, x) => a + x, 0) / l.length : null);
  const summary = {
    positions: rows.length,
    avgR: { rules: avg(rows.map((r) => r.rules.R)), mine: avg(rows.filter((r) => r.mine.exit !== "not filled").map((r) => r.mine.R)) },
    wins: { rules: rows.filter((r) => r.rules.R > 0).length, mine: rows.filter((r) => r.mine.R > 0).length },
    notFilled: rows.filter((r) => r.mine.exit === "not filled").length,
    sideFlipped: rows.filter((r) => r.changes.sideFlipped).length,
    avgEntryMinutes: avg(rows.map((r) => r.changes.entryMinutes)),
    avgStopPct: { rules: avg(rows.map((r) => r.changes.stopPct.rules)), mine: avg(rows.map((r) => r.changes.stopPct.mine)) },
    avgTargetR: { rules: avg(rows.map((r) => r.changes.targetR.rules)), mine: avg(rows.map((r) => r.changes.targetR.mine)) },
  };
  const out = { ranAt: new Date().toISOString(), summary, rows };
  if (!only) fs.writeFileSync(path.join(DIR, "review-positions.json"), JSON.stringify(out, null, 1));
  return out;
}

if (require.main === module && process.argv[2] === "--id") {
  process.stdout.write(JSON.stringify(run(process.argv[3]).rows[0] || null));
} else if (require.main === module) {
  const { summary } = run(), f = (x, d = 2) => (x === null ? "-" : x.toFixed(d));
  console.log(`${summary.positions} positions of yours. Average R: the rules ${f(summary.avgR.rules)}, yours ${f(summary.avgR.mine)} (wins ${summary.wins.rules} against ${summary.wins.mine}; ${summary.notFilled} of yours not filled; ${summary.sideFlipped} the other way). Entry moved ${f(summary.avgEntryMinutes, 0)} minutes on average; stop ${f(summary.avgStopPct.rules)}% against yours ${f(summary.avgStopPct.mine)}%; target ${f(summary.avgTargetR.rules, 1)}R against ${f(summary.avgTargetR.mine, 1)}R.`);
}
module.exports = { run };
