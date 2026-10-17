// Track D, the indicators (D142, stage 3): RSI, volume and the EMA 8 and 14 together with structure. Hypotheses written before
// the run. The shared trigger is the 5m change of character with the 1H swing in a killzone (B3), each indicator a condition on it.
//   node cockpit/research/edge/02_agents/D_indicators/track.js [COIN ...]
"use strict";
const R = require("../../lib/runner.js");
const fs = require("fs"), path = require("path");
const dir = __dirname, coins = process.argv.slice(2), opts = coins.length ? { coins } : {};
if (require.main === module) fs.writeFileSync(path.join(dir, "results.md"), "# Track D, the indicators: results\n\nWritten by `track.js` from the master dataset. Hypotheses first, each result in the shared format, the random baseline beside it.\n\n");
const trigger = (ctx, r) => { const s = R.chochOn(ctx, r); return s && R.killzone(ctx, r) && ctx.get(r, "sw_1h") === s ? s : 0; };
const H = [
  { name: "D1 the trigger on high volume", hypothesis: "A change of character on at least 1.5 times the usual volume pays more than one on quiet volume.", rule: "B3's trigger with the candle's relative volume at least 1.5.", when: (ctx, r) => (trigger(ctx, r) && ctx.get(r, "relVol") >= 1.5 ? trigger(ctx, r) : 0), stop: R.STOPS.swingLeg, targets: ["R1.5", "R2"] },
  { name: "D1b the trigger on quiet volume", hypothesis: "The complement of D1.", rule: "B3's trigger with the candle's relative volume under 1.", when: (ctx, r) => (trigger(ctx, r) && ctx.get(r, "relVol") < 1 ? trigger(ctx, r) : 0), stop: R.STOPS.swingLeg, targets: ["R1.5", "R2"] },
  { name: "D2 the trigger with the EMA 8 and 14 aligned", hypothesis: "The trigger pays more when the close is on the right side of both EMAs with the fast over the slow.", rule: "B3's trigger with the 5m EMA state equal to the direction.", when: (ctx, r) => (trigger(ctx, r) && ctx.get(r, "emaState") === trigger(ctx, r) ? trigger(ctx, r) : 0), stop: R.STOPS.swingLeg, targets: ["R1.5", "R2"] },
  { name: "D2b the trigger against the EMA 8 and 14", hypothesis: "The complement of D2: the trigger that fires while the EMAs still point the other way (an early turn).", rule: "B3's trigger with the 5m EMA state opposite to the direction.", when: (ctx, r) => (trigger(ctx, r) && ctx.get(r, "emaState") === -trigger(ctx, r) ? trigger(ctx, r) : 0), stop: R.STOPS.swingLeg, targets: ["R1.5", "R2"] },
  { name: "D3 the trigger from an RSI extreme", hypothesis: "A buy after the 5m RSI was under 30 in the last twelve candles, a sell after it was over 70, pays more.", rule: "B3's trigger with the 5m RSI having been under 30 (a buy) or over 70 (a sell) within the last twelve candles.", when: (ctx, r) => { const s = trigger(ctx, r); if (!s) return 0; for (let q = Math.max(0, r - 12); q <= r; q++) { const v = ctx.get(q, "rsi"); if (s === 1 ? v < 30 : v > 70) return s; } return 0; }, stop: R.STOPS.swingLeg, targets: ["R1.5", "R2"] },
  { name: "D4 the trigger with the 15m RSI on the right side of 50", hypothesis: "The trigger with the 15m RSI above 50 for a buy and under 50 for a sell pays more.", rule: "B3's trigger with the 15m RSI on the direction's side of 50 (read from the 15m table at the last 15m candle closed).", tf: "15m", when: (ctx, r) => { const s = R.chochOn(ctx, r); if (!s || !R.killzone(ctx, r) || ctx.get(r, "sw_1h") !== s) return 0; const v = ctx.get(r, "rsi"); return s === 1 ? (v > 50 ? 1 : 0) : v < 50 ? -1 : 0; }, stop: R.STOPS.swingLeg, targets: ["R1.5", "R2"] },
  { name: "D5 the 15m trigger with the 1H EMA aligned", hypothesis: "A 15m change of character with the 1H EMA state in its direction pays.", rule: "A 15m CHoCH in a killzone with the 1H swing and the 1H EMA state both in its direction: enter at the close, stop past the 15m leg's start.", tf: "15m", when: (ctx, r) => { const s = R.chochOn(ctx, r); return s && R.killzone(ctx, r) && ctx.get(r, "sw_1h") === s && ctx.get(r, "ema_1h") === s ? s : 0; }, stop: R.STOPS.swingLeg, targets: ["R1.5", "R2", "R3"] },
];
if (require.main === module) for (const h of H) { console.log(h.name); R.run(dir, h, opts); }
if (require.main === module) console.log("track D done", H.length, "hypotheses");
module.exports = { H };
