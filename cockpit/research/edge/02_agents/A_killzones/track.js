// Track A, the killzone behaviour (D142, stage 3): how each window behaves given what price did before it opened, during the
// killzone before, and right after it closed. The second round's study already measured the killzones against the session before
// them with the random baseline (`research/session-edge2/v2/i3/behaviour.csv`, D139); this track reads the master dataset for
// what the second round did not have: the window's own direction and range against the killzone before it and its label, by
// window, the hour after a killzone, weekdays and weekends. Description with counts, no trades; the trade hypotheses of these
// scenarios are track E's.
//   node cockpit/research/edge/02_agents/A_killzones/track.js [COIN ...]
"use strict";
const fs = require("fs"), path = require("path");
const L = require("../../lib/edge-lib.js");
const dir = __dirname, coins = process.argv.slice(2);
const WIN = L.WINDOW, DID = { 0: "nothing", 1: "reversal", 2: "continuation", 3: "both" };
// per window: the candles of one window, its open, close, high, low, the killzone before and what it did, the weekday
const cells = {};
const add = (key, f) => { const c = (cells[key] ||= { n: 0 }); c.n++; f(c); };
for (const coin of coins.length ? coins : L.coins()) {
  const t = L.read(coin, "5m"), nC = t.cols.length, CI = t.CI, g = (r, c) => t.rows[r * nC + CI[c]];
  let cur = null;
  const flush = () => {
    if (!cur || cur.n < 6) return;
    const dir = Math.sign(cur.close - cur.open), range = (cur.high - cur.low) / cur.open * 100, we = cur.weekday === 0 || cur.weekday === 6;
    const prevDir = cur.prevClose != null ? Math.sign(cur.open - cur.prevOpen) : 0; // the window before, by its own open and close
    const keyBase = `${WIN[cur.window]}|${cur.kzBefore ? WIN[cur.kzBefore] : "none"}|${cur.kzBefore ? DID[cur.did] : "-"}`;
    add(keyBase, (c) => { c.up = (c.up || 0) + (dir > 0 ? 1 : 0); c.range = (c.range || 0) + range; c.sameAsBefore = (c.sameAsBefore || 0) + (prevDir && dir === prevDir ? 1 : 0); c.withPrev = (c.withPrev || 0) + (prevDir ? 1 : 0); c.weekend = (c.weekend || 0) + (we ? 1 : 0); c.tookPrevHigh = (c.tookPrevHigh || 0) + (cur.prevHigh != null && cur.high > cur.prevHigh ? 1 : 0); c.tookPrevLow = (c.tookPrevLow || 0) + (cur.prevLow != null && cur.low < cur.prevLow ? 1 : 0); c.tookBoth = (c.tookBoth || 0) + (cur.prevHigh != null && cur.high > cur.prevHigh && cur.low < cur.prevLow ? 1 : 0); c.year = c.year || {}; const y = cur.year; c.year[y] = (c.year[y] || 0) + 1; });
  };
  let prev = null;
  for (let r = 0; r < t.n; r++) {
    const w = g(r, "window"), into = g(r, "minIntoWindow");
    if (!cur || w !== cur.window || into < cur.lastInto) { flush(); prev = cur && cur.n >= 6 ? cur : prev; cur = { window: w, n: 0, open: g(r, "open"), high: -Infinity, low: Infinity, kzBefore: g(r, "kzBefore"), did: g(r, "kzBeforeDid"), weekday: g(r, "weekday"), year: new Date(t.time(r)).getUTCFullYear(), prevOpen: prev ? prev.open : null, prevClose: prev ? prev.close : null, prevHigh: prev ? prev.high : null, prevLow: prev ? prev.low : null, lastInto: -1 }; }
    cur.n++; cur.high = Math.max(cur.high, g(r, "high")); cur.low = Math.min(cur.low, g(r, "low")); cur.close = g(r, "close"); cur.lastInto = into;
  }
  flush();
  process.stderr.write(coin + " ");
}
process.stderr.write("\n");
const rows = Object.entries(cells).map(([k, c]) => { const [window, kzBefore, did] = k.split("|"); return { window, kzBefore, did, n: c.n, upPct: (100 * c.up) / c.n, sameDirectionAsWindowBefore: c.withPrev ? (100 * c.sameAsBefore) / c.withPrev : null, tookPrevHighPct: (100 * c.tookPrevHigh) / c.n, tookPrevLowPct: (100 * c.tookPrevLow) / c.n, tookBothPct: (100 * c.tookBoth) / c.n, meanRangePct: c.range / c.n, weekendShare: (100 * c.weekend) / c.n, lowConfidence: c.n < 30, years: Object.keys(c.year).length }; }).sort((a, z) => a.window.localeCompare(z.window) || z.n - a.n);
const csv = [Object.keys(rows[0]).join(",")].concat(rows.map((r) => Object.values(r).map((v) => (v == null ? "" : typeof v === "number" ? (Number.isInteger(v) ? v : v.toFixed(2)) : v)).join(","))).join("\n");
fs.writeFileSync(path.join(dir, "windows.csv"), csv + "\n");
const md = ["# Track A, the killzone behaviour: results", "", "Written by `track.js` from the master dataset, 2017 to 2026, 15 coins. Each row: a window, the last killzone before it and what that killzone did against the session before it (the second round's labels). `upPct` the share of windows closing above their open, `sameDirectionAsWindowBefore` the share whose direction equals the window before, `tookPrevHigh/Low` the share that traded beyond the window before's high or low, the mean range in percent. Under 30 cases is low confidence. The killzones against the sessions before them, with the random baseline, are in `research/session-edge2/v2/i3/behaviour.csv` (D139).", "", "| Window | Killzone before | It did | n | Up % | Same direction as the window before % | Took its high % | Took its low % | Both % | Range % |", "|---|---|---|---|---|---|---|---|---|---|"];
for (const r of rows.filter((r) => r.n >= 30)) md.push(`| ${r.window} | ${r.kzBefore} | ${r.did} | ${r.n} | ${r.upPct.toFixed(0)} | ${r.sameDirectionAsWindowBefore == null ? "-" : r.sameDirectionAsWindowBefore.toFixed(0)} | ${r.tookPrevHighPct.toFixed(0)} | ${r.tookPrevLowPct.toFixed(0)} | ${r.tookBothPct.toFixed(0)} | ${r.meanRangePct.toFixed(2)} |`);
md.push("", "## What it says", "", "(Filled by hand after the run: the rows that differ from 50 percent by more than 5 points with at least 300 cases are the scenarios worth a trade hypothesis in track E.)", "");
fs.writeFileSync(path.join(dir, "results.md"), md.join("\n"));
console.log("track A done", rows.length, "cells");
