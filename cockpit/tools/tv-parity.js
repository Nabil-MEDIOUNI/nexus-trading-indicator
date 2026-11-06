#!/usr/bin/env node
// Compares what the Cockpit draws (engine/nexus-overlay.js) with a capture of the real Nexus indicator (tools/tv-capture.js).
//   node cockpit/tools/tv-parity.js cockpit/tests/fixtures/tv/BTCUSD-15.json [--verbose]
// Only objects inside the captured chart range are compared (TradingView runs the indicator on a longer history than the
// candles it shows, so older drawings have no candle time). Exit code 1 when anything differs.
const fs = require("fs");
const O = require("../engine/nexus-overlay.js");

const TF = { "1": 1, "5": 5, "15": 15, "30": 30, "60": 60, "240": 240, "1D": 1440, "D": 1440, "1W": 10080, "W": 10080, "1M": 43200, "M": 43200 };
const toBars = (rows) => rows.map((r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] }));
const argb = (v) => { const x = v >>> 0; const a = (x >>> 24) & 255, b = (x >>> 16) & 255, g = (x >>> 8) & 255, r = x & 255; return { hex: "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join(""), alpha: a / 255 }; };
const near = (a, b) => Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 1e-9);

function chartOf(cap) {
  return { tfMin: TF[String(cap.resolution)] || +cap.resolution, candles: toBars(cap.candles), h1: toBars(cap.htf["60"]), h4: toBars(cap.htf["240"]), d: toBars(cap.htf.D), w: toBars(cap.htf.W) };
}

// A report per kind of object: how many TradingView drew, how many the Cockpit drew, and the ones only one side has.
function compare(cap, opts = {}) {
  const chart = chartOf(cap), ov = O.overlay(chart), c = chart.candles, t0 = c[0].time, tN = c[c.length - 1].time;
  const tLast = tN; // the forming candle: what was drawn on it can change between two reads
  const inRange = (t) => t !== null && t >= t0 && t < tLast;
  // the first candles are a warm-up for our side (TradingView ran the indicator on a longer history)
  const warm = c[Math.min(c.length - 1, opts.warmup || 100)].time, settled = (t) => t !== null && t >= warm && t < tN;
  const out = [];
  // TradingView keeps at most 500 lines per indicator and deletes the oldest: a line category is compared from its oldest
  // surviving TradingView line on.
  const capped = cap.lines.length >= 500;
  const fromOldest = (tv, ours) => { if (!capped || !tv.length) return ours; const t = Math.min(...tv.map((l) => l.t1)); return ours.filter((l) => l.t1 >= t); };
  const diff = (name, tv, ours, key, subset) => {
    const a = new Map(tv.map((x) => [key(x), x])), b = new Map(ours.map((x) => [key(x), x]));
    if (subset) { const onlyTv = [...a.keys()].filter((k) => !b.has(k)); out.push({ name, tv: a.size, ours: b.size, onlyTv, onlyUs: [], ok: !onlyTv.length }); return; }
    const onlyTv = [...a.keys()].filter((k) => !b.has(k)), onlyUs = [...b.keys()].filter((k) => !a.has(k));
    out.push({ name, tv: a.size, ours: b.size, onlyTv, onlyUs, ok: !onlyTv.length && !onlyUs.length });
  };
  const SW = ["HH", "HL", "LH", "LL", "High", "Low"];
  // swing labels (the live one included) inside the chart range
  const tvSw = cap.labels.filter((l) => SW.includes(l.text) && settled(l.t));
  // D181: labels are capped at 500 too (BNB 1H, 2026-10-24: 505 on TradingView, the oldest from 8 Jan, the chart from 1 Jan):
  // compared from TradingView's oldest surviving swing label on
  const labelsCapped = cap.labels.length >= 500, oldestSw = tvSw.length ? Math.min(...tvSw.map((l) => l.t)) : -Infinity;
  const usSw = ov.swings.labels.concat(ov.swings.live ? [{ t: ov.swings.live.t2, y: ov.swings.live.y2, text: ov.swings.live.text }] : []).filter((l) => settled(l.t) && (!labelsCapped || l.t >= oldestSw));
  diff("swing labels", tvSw, usSw, (l) => `${l.text}@${new Date(l.t).toISOString()} ${l.y}`);
  // the chart timeframe overlay below 1H (dashed), fully inside the range
  const tvOv = cap.lines.filter((l) => l.style === "dsh" && settled(l.t1) && inRange(l.t2));
  diff("overlay lines", tvOv, fromOldest(tvOv, ov.overlay.filter((l) => settled(l.t1) && inRange(l.t2))), (l) => `${l.t1}-${l.t2} ${l.y1}-${l.y2}`);
  // the solid swing lines (black), the live leg included
  const black = (l) => argb(l.color).hex === "#000000" && argb(l.color).alpha > 0.99 && l.style === "sol";
  const usSwLines = ov.swings.lines.concat(ov.swings.live ? [ov.swings.live] : []);
  const tvSwL = cap.lines.filter((l) => black(l) && settled(l.t1) && inRange(l.t2) && l.t1 !== l.t2 && l.y1 !== l.y2);
  diff("swing lines", tvSwL, fromOldest(tvSwL, usSwLines.filter((l) => settled(l.t1) && inRange(l.t2))), (l) => `${l.t1}-${l.t2} ${l.y1}-${l.y2}`);
  // session high and low lines (dotted, in the session colours)
  const sesCol = new Set(O.SETTINGS.sessions.map((s) => s.color));
  diff("session high / low lines", cap.lines.filter((l) => l.style === "dot" && sesCol.has(argb(l.color).hex) && settled(l.t1) && l.t2 < tLast), ov.sessions.lines.filter((l) => settled(l.t1) && l.t2 < tLast), (l) => `${l.t1}-${l.t2} ${l.y1 !== undefined ? l.y1 : l.y}`);
  // CHoCH / BOS: lines in the break colours and their labels
  const breakCol = new Set([O.SETTINGS.colors.bull, O.SETTINGS.colors.bear]);
  // TradingView draws a break on the forming candle intrabar; the Cockpit only counts it once the candle closed. Every break
  // TradingView shows on a closed candle must be among the Cockpit's latest breaks.
  const tPrev = c[c.length - 2].time; // the candle that closed as the capture ran may not be recalculated yet on TradingView
  const tvBr = cap.lines.filter((l) => l.style === "sol" && breakCol.has(argb(l.color).hex) && inRange(l.t1) && l.t2 < tPrev);
  const usBr = O.overlay(Object.assign({}, chart, { candles: c.slice(0, -1) }), { cbMax: 6 }).breaks;
  diff("CHoCH / BOS lines", tvBr, usBr.map((b) => ({ t1: b.t1, t2: b.t2, y1: b.y })), (l) => `${l.t1}-${l.t2} ${l.y1}`, true);
  const tvBrL = cap.labels.filter((l) => (l.text === "ChoCH" || l.text === "BOS") && tvBr.some((b) => b.y1 === l.y));
  diff("CHoCH / BOS labels", tvBrL, usBr, (l) => `${l.text} ${l.y}`, true);
  // previous levels
  const LV = ["P4HH", "P4HL", "PDH", "PDL", "PWH", "PWL"];
  diff("previous levels", cap.labels.filter((l) => LV.includes(l.text)), ov.levels, (l) => `${l.text} ${l.y}`);
  // equal highs and lows
  // an equal level older than the candles shown has no time on TradingView's side
  diff("equal highs / lows", cap.labels.filter((l) => (l.text === "EQH" || l.text === "EQL") && settled(l.t)), ov.equal.filter((e) => settled(e.tLabel)), (l) => `${l.text} ${l.y !== undefined ? l.y : l.y2}`);
  // session boxes inside the range
  diff("session boxes", cap.boxes.filter((b) => inRange(b.t1) && b.t1 > t0 && b.t2 < tLast), ov.sessions.boxes.filter((b) => inRange(b.t1) && b.t1 > t0 && b.t2 < tLast), (b) => `${b.t1}-${b.t2} ${b.top}/${b.bottom}`);
  // EMAs on every candle after a warm-up of 100 candles
  let emaBad = 0, emaN = 0, worst = 0;
  for (let i = 100; i < c.length - 1; i++) { // the last candle was still forming while the capture ran
    const tv = cap.ema[i], us = ov.ema[i];
    if (!tv) continue;
    emaN++;
    const d = Math.max(Math.abs(tv[1] - us.slow) / tv[1], Math.abs(tv[2] - us.fast) / tv[2]);
    worst = Math.max(worst, d);
    if (d > 1e-6) emaBad++;
  }
  out.push({ name: "EMA 14 and 8 (relative difference over 1e-6)", tv: emaN, ours: emaN, onlyTv: emaBad ? [`${emaBad} candles differ, worst ${worst.toExponential(2)}`] : [], onlyUs: [], ok: !emaBad });
  return { chart, overlay: ov, report: out, ok: out.every((r) => r.ok) };
}

function main() {
  const file = process.argv[2], verbose = process.argv.includes("--verbose");
  const cap = JSON.parse(fs.readFileSync(file, "utf8"));
  const { report, ok } = compare(cap);
  console.log(`${cap.symbol} ${cap.resolution}, ${cap.candles.length} candles, captured ${cap.capturedAt}`);
  for (const r of report) {
    console.log(`${r.ok ? "ok  " : "DIFF"} ${r.name}: TradingView ${r.tv}, Cockpit ${r.ours}`);
    if (!r.ok || verbose) { for (const k of r.onlyTv.slice(0, 6)) console.log("       only TradingView: " + k); for (const k of r.onlyUs.slice(0, 6)) console.log("       only Cockpit:     " + k); }
  }
  process.exitCode = ok ? 0 : 1;
}

if (require.main === module) main();
module.exports = { compare, chartOf, argb };
