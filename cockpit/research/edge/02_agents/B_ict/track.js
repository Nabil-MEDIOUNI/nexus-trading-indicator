// Track B, the ICT concepts (D142, stage 3): sweeps of PDH and PDL and the 4H levels, CHoCH and BOS, FVGs, order blocks, the Silver
// Bullet window, the Judas swing, CRT on 4H and Daily. Every hypothesis below was written before the run; the runner plays each
// at the candle's close with the stop named and the targets 1.5R, 2R, 3R and the opposite level where one is named.
//   node cockpit/research/edge/02_agents/B_ict/track.js [COIN ...]
"use strict";
const R = require("../../lib/runner.js");
const dir = __dirname;
const coins = process.argv.slice(2);
const opts = coins.length ? { coins } : {};
const fs = require("fs"), path = require("path");
if (require.main === module) fs.writeFileSync(path.join(dir, "results.md"), "# Track B, the ICT concepts: results\n\nWritten by `track.js` from the master dataset. Hypotheses first, each result in the shared format (`lib/edge-lib.js`), the random baseline beside it, the walk forward table in the JSON.\n\n");

const H = [];
// B1 the previous day's level swept and rejected: a 5m candle takes the PDH (or PDL) and the next 5m change of character against the
// sweep, within six candles, enters against it; stop past the sweep's extreme
const sweptThen = (col, side, within) => (ctx, r) => {
  if (R.chochOn(ctx, r) !== side) return 0;
  for (let q = r - 1; q >= Math.max(1, r - within); q--) if (R.tookNow(ctx, q, col)) return side;
  return 0;
};
H.push({ name: "B1a PDH swept then 5m CHoCH down", hypothesis: "A sweep of the previous day's high that a 5m change of character rejects within six candles reverses more often than random.", rule: "The PDH taken on a 5m candle, a 5m CHoCH down within the next six candles: sell at its close, stop past the highest high of those candles.", when: sweptThen("pdhTaken", -1, 6), stop: R.STOPS.extreme(7), targets: ["R1.5", "R2", "R3", "pdlDist"] });
H.push({ name: "B1b PDL swept then 5m CHoCH up", hypothesis: "The mirror of B1a at the previous day's low.", rule: "The PDL taken on a 5m candle, a 5m CHoCH up within six candles: buy at its close, stop past the lowest low of those candles.", when: sweptThen("pdlTaken", 1, 6), stop: R.STOPS.extreme(7), targets: ["R1.5", "R2", "R3", "pdhDist"] });
// B2 the same at the previous 4H high and low
H.push({ name: "B2a P4H swept then 5m CHoCH down", hypothesis: "The previous 4H high swept and rejected reverses more often than random.", rule: "As B1a on the previous 4H high.", when: sweptThen("p4hTaken", -1, 6), stop: R.STOPS.extreme(7), targets: ["R1.5", "R2", "R3", "p4lDist"] });
H.push({ name: "B2b P4L swept then 5m CHoCH up", hypothesis: "The mirror of B2a.", rule: "As B1b on the previous 4H low.", when: sweptThen("p4lTaken", 1, 6), stop: R.STOPS.extreme(7), targets: ["R1.5", "R2", "R3", "p4hDist"] });
// B3 a 5m CHoCH with the 1H swing bias (the structure break as the trigger of the trading rules), in a killzone, stop past the leg
H.push({ name: "B3 5m CHoCH with the 1H swing in a killzone", hypothesis: "A 5m change of character in the direction of the 1H swing bias, inside a killzone, pays more than random.", rule: "A 5m CHoCH whose direction is the 1H swing bias, in London, New York AM or New York PM: enter at its close, stop past the live swing leg's start.", when: (ctx, r) => { const s = R.chochOn(ctx, r); return s && R.killzone(ctx, r) && ctx.get(r, "sw_1h") === s ? s : 0; }, stop: R.STOPS.swingLeg, targets: ["R1.5", "R2", "R3"] });
// B4 the FVG retest: the close inside a 5m FVG with the 4H swing bias pointing out of it (the gap below with the bias up)
H.push({ name: "B4 inside a 5m FVG with the 4H bias", hypothesis: "Price returning into a 5m fair value gap in the direction of the 4H swing continues out of it more often than random.", rule: "The close inside a standing 5m FVG (the zone kind 1 of this timeframe) and the 4H swing bias set: enter with the bias at the close, stop past the gap's far edge.", when: (ctx, r) => { if (ctx.get(r, "inZoneKind") !== 1 || ctx.get(r, "inZoneTf") !== 1) return 0; const b = ctx.get(r, "sw_4h"); return b === 1 || b === -1 ? b : 0; }, stop: R.STOPS.zoneFar, targets: ["R1.5", "R2", "R3"] });
// B5 the 1H FVG retest with the Daily bias (the higher timeframe point of interest)
H.push({ name: "B5 inside a 1H FVG with the Daily bias", hypothesis: "A 1H fair value gap holds price in the Daily direction.", rule: "The close inside a standing 1H FVG, the Daily swing bias set, a 5m change of character in its direction on this candle: enter at the close, stop past the extreme of the last six candles.", when: (ctx, r) => { const b = ctx.get(r, "sw_1d"); if (!(b === 1 || b === -1) || R.chochOn(ctx, r) !== b) return 0; const d = b === 1 ? ctx.get(r, "fvgBelow_1h") : ctx.get(r, "fvgAbove_1h"), sz = b === 1 ? ctx.get(r, "fvgBelowSize_1h") : ctx.get(r, "fvgAboveSize_1h"); return !Number.isNaN(d) && Math.abs(d) <= sz + 0.05 ? b : 0; }, stop: R.STOPS.extreme(6), targets: ["R1.5", "R2", "R3"] });
// B6 the Silver Bullet window, 10:00 to 11:00 New York: a 5m CHoCH with the 15m internal
H.push({ name: "B6 Silver Bullet 10 to 11 New York", hypothesis: "The 10:00 to 11:00 New York hour gives cleaner continuation after a 5m change of character with the 15m internal.", rule: "Hour 10 on the New York clock, a 5m CHoCH in the direction of the 15m internal state: enter at the close, stop past the live swing leg's start.", when: (ctx, r) => { const h = ctx.get(r, "hourNY"); if (h < 10 || h >= 11) return 0; const s = R.chochOn(ctx, r); return s && ctx.get(r, "in_15m") === s ? s : 0; }, stop: R.STOPS.swingLeg, targets: ["R1.5", "R2", "R3"] });
// B7 the Judas swing: in a killzone's first 30 minutes the previous session's level is taken and the candle closes back inside (the
// fake move of the trading rules, step 4); the entry is the first 5m change of character against the take after minute 30 (the
// rules allow no entry in the first 30 minutes: the first run of this track had the entry on the take itself and found 0 trades)
const judas = (win, col, distCol, side) => (ctx, r) => {
  if (ctx.get(r, "window") !== win || ctx.get(r, "minIntoWindow") < 30 || R.chochOn(ctx, r) !== side) return 0;
  for (let q = r - 1; q >= 1 && ctx.get(q, "window") === win; q--) {
    if (ctx.get(q, "minIntoWindow") >= 30) continue;
    if (R.tookNow(ctx, q, col)) { const d = ctx.get(q, distCol); return side === -1 ? (d > 0 ? -1 : 0) : d < 0 ? 1 : 0; } // the take candle closed back inside
  }
  return 0;
};
H.push({ name: "B7a Judas swing over the Asia high in London", hypothesis: "A take of the Asia high in London's first 30 minutes that closes back under it is the fake move; the first 5m change of character down after minute 30 is the entry.", rule: "London: the Asia high taken on a 5m candle in the first 30 minutes with its close back under it, then the first 5m CHoCH down after minute 30: sell at its close, stop past the highest high since the take.", when: judas(2, "asiaHighTaken", "asiaHighDist", -1), stop: R.STOPS.extreme(8), targets: ["R1.5", "R2", "R3", "asiaLowDist"] });
H.push({ name: "B7b Judas swing under the Asia low in London", hypothesis: "A take of the Asia low in London's first 30 minutes that closes back above it is the fake move; the first 5m change of character up after minute 30 is the entry.", rule: "London: the Asia low taken in the first 30 minutes with the close back above it, then the first 5m CHoCH up after minute 30: buy, stop past the lowest low since the take.", when: judas(2, "asiaLowTaken", "asiaLowDist", 1), stop: R.STOPS.extreme(8), targets: ["R1.5", "R2", "R3", "asiaHighDist"] });
H.push({ name: "B7c Judas swing over the London high in New York AM", hypothesis: "A take of the London high in New York AM's first 30 minutes that closes back under it is the fake move; the first 5m change of character down after minute 30 is the entry.", rule: "New York AM: the London high taken in the first 30 minutes with the close back under it, then the first 5m CHoCH down after minute 30: sell, stop past the highest high since the take.", when: judas(4, "londonHighTaken", "londonHighDist", -1), stop: R.STOPS.extreme(8), targets: ["R1.5", "R2", "R3", "londonLowDist"] });
H.push({ name: "B7d Judas swing under the London low in New York AM", hypothesis: "A take of the London low in New York AM's first 30 minutes that closes back above it is the fake move; the first 5m change of character up after minute 30 is the entry.", rule: "New York AM: the London low taken in the first 30 minutes with the close back above it, then the first 5m CHoCH up after minute 30: buy, stop past the lowest low since the take.", when: judas(4, "londonLowTaken", "londonLowDist", 1), stop: R.STOPS.extreme(8), targets: ["R1.5", "R2", "R3", "londonHighDist"] });
// B8 CRT on 4H: an inside 4H candle, the next one sweeps one side and closes back within the inside candle's range
const crt = (tf) => ({ name: `B8 CRT on ${tf}`, tf, hypothesis: `A ${tf} candle that sweeps one side of the inside candle before it and closes back within it reverses toward the other side.`, rule: `${tf}: candle A, candle B inside A, candle C beyond one side of B and closing back inside B: enter at C's close against the sweep, stop past C's extreme, the target the other side of B when it pays 1.5R, or 1.5R and 2R.`, when: (ctx, r) => { if (r < 2) return 0; const hA = ctx.get(r - 2, "high"), lA = ctx.get(r - 2, "low"), hB = ctx.get(r - 1, "high"), lB = ctx.get(r - 1, "low"), h = ctx.get(r, "high"), l = ctx.get(r, "low"), c = ctx.get(r, "close"); if (!(hB <= hA && lB >= lA)) return 0; if (h > hB && c < hB && c > lB) return -1; if (l < lB && c > lB && c < hB) return 1; return 0; }, stop: R.STOPS.extreme(0), targets: ["R1.5", "R2", Object.assign((ctx, r, side) => { const p = side === 1 ? ctx.get(r - 1, "high") : ctx.get(r - 1, "low"), c = ctx.get(r, "close"), stop = R.STOPS.extreme(0)(ctx, r, side); return side * (p - c) >= 1.5 * side * (c - stop) ? p - side * p * R.BUF : null; }, { label: "other side of the inside candle" })] });
H.push(crt("4h")); H.push(crt("1d"));

if (require.main === module) for (const h of H) { console.log(h.name); R.run(dir, h, opts); }
if (require.main === module) console.log("track B done", H.length, "hypotheses");
module.exports = { H };
