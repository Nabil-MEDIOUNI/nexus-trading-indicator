// The killzone contexts and the trader's concepts as filters. Shared by hypotheses.js and walkforward.js.
// define(C, devEnd) returns { CTX, F }. Thresholds for "top third" style filters come from the development rows only.

const L = require("./lib.js");

function define(C, devEnd, fixedTert) {
const q = (col, cuts) => L.quantiles(Array.from(C[col].subarray(0, devEnd)), cuts);
const tert = {};
for (const col of ["pRangeAtr", "kzRangeAtr", "atrPct", "legAtr", "volRatio", "minsIn", "bodyAtr"]) tert[col] = q(col, [1 / 3, 2 / 3]);
  if (fixedTert) Object.assign(tert, fixedTert); // validation tables use the thresholds frozen on the development data

// killzone contexts. "follow" trades in the direction of the structure break, "against" trades the other way (counter 1).
const CTX = {
  "follow: sweep + CHoCH": (i) => C.counter[i] === 0 && C.pierceOpp[i] === 1 && C.closeBack[i] === 1 && C.bos[i] === 0,
  "follow: break and hold": (i) => C.counter[i] === 0 && C.pierceSame[i] === 1 && C.holdSame[i] === 1,
  "follow: any structure break": (i) => C.counter[i] === 0,
  "against: continue the sweep after a CHoCH": (i) => C.counter[i] === 1 && C.pierceSame[i] === 1 && C.holdSame[i] === 0 && C.bos[i] === 0,
  "against: continue the break after a pullback break": (i) => C.counter[i] === 1 && C.pierceSame[i] === 1 && C.holdSame[i] === 1,
  "against: any pierced side": (i) => C.counter[i] === 1 && C.pierceSame[i] === 1,
  "against: any structure break": (i) => C.counter[i] === 1,
};
// the trader's concepts and the engine's own gate, as filters
const F = [];
const add = (id, group, p) => F.push({ id, group, p });
add("none", "base", () => true);
add("engine gate: 1H swing with, no EMA against", "engine", (i) => C.h1Sw[i] === 1 && C.ema15[i] !== -1 && C.ema5[i] !== -1);
// daily bias and structure
add("Daily swing with the trade", "bias", (i) => C.dSw[i] === 1);
add("Daily swing against (fade the Daily)", "bias", (i) => C.dSw[i] === -1);
add("Daily and 4H swing with", "bias", (i) => C.dSw[i] === 1 && C.h4Sw[i] === 1);
add("Daily, 4H and 1H swing with", "bias", (i) => C.dSw[i] === 1 && C.h4Sw[i] === 1 && C.h1Sw[i] === 1);
add("4H swing against (retracement in a Daily trend)", "bias", (i) => C.h4Sw[i] === -1);
add("4H swing not with", "bias", (i) => C.h4Sw[i] !== 1);
add("Daily with, 4H against (Daily retracement)", "bias", (i) => C.dSw[i] === 1 && C.h4Sw[i] === -1);
add("1H swing with", "bias", (i) => C.h1Sw[i] === 1);
add("1H swing against", "bias", (i) => C.h1Sw[i] === -1);
add("1H internal with", "bias", (i) => C.h1Int[i] === 1);
add("4H internal with", "bias", (i) => C.h4Int[i] === 1);
add("previous day candle with the trade", "bias", (i) => C.pdDir[i] === 1);
add("previous day candle against", "bias", (i) => C.pdDir[i] === -1);
add("previous week candle with", "bias", (i) => C.pwDir[i] === 1);
add("previous week candle against", "bias", (i) => C.pwDir[i] === -1);
// EMAs
add("15m EMA with", "ema", (i) => C.ema15[i] === 1);
add("15m EMA against", "ema", (i) => C.ema15[i] === -1);
add("15m and 5m EMA with", "ema", (i) => C.ema15[i] === 1 && C.ema5[i] === 1);
add("no EMA against", "ema", (i) => C.ema15[i] !== -1 && C.ema5[i] !== -1);
add("4H EMA with", "ema", (i) => C.ema4h[i] === 1);
add("15m EMA slope with the trade", "ema", (i) => C.emaSlope[i] > 0);
add("15m EMA spread with the trade", "ema", (i) => C.emaSpread[i] > 0);
// premium and discount (equilibrium)
add("discount of previous day range (>50%)", "equilibrium", (i) => C.pdDisc[i] > 0.5);
add("deep discount of previous day range (>66%)", "equilibrium", (i) => C.pdDisc[i] > 0.66);
add("premium of previous day range (<34%)", "equilibrium", (i) => C.pdDisc[i] < 0.34);
add("discount of previous week range", "equilibrium", (i) => C.pwDisc[i] > 0.5);
add("discount of the last 24 hours range", "equilibrium", (i) => C.dr24Disc[i] > 0.5);
add("deep discount of the last 24 hours", "equilibrium", (i) => C.dr24Disc[i] > 0.66);
add("discount of the 4H range (5 days)", "equilibrium", (i) => C.h4rDisc[i] > 0.5);
add("on the good side of the true day open", "equilibrium", (i) => C.tdoDisc[i] > 0);
add("well on the good side of the true day open (>0.5 ATR)", "equilibrium", (i) => C.tdoDisc[i] > 0.5);
add("on the bad side of the true day open", "equilibrium", (i) => C.tdoDisc[i] < 0);
// liquidity taken earlier
add("previous day extreme swept today", "liquidity", (i) => C.pdSwept[i] === 1);
add("previous day extreme not swept", "liquidity", (i) => C.pdSwept[i] === 0);
add("previous week extreme swept this week", "liquidity", (i) => C.pwSwept[i] === 1);
add("deep sweep (>1 ATR beyond the level)", "liquidity", (i) => C.depthAtr[i] >= 1);
add("shallow sweep (<0.5 ATR)", "liquidity", (i) => C.depthAtr[i] < 0.5);
add("first structure break of the killzone", "liquidity", (i) => C.nPrior[i] === 0);
add("later structure break of the killzone", "liquidity", (i) => C.nPrior[i] >= 1);
// range and volatility
add("small previous killzone range (Asia compression)", "volatility", (i) => C.pRangeAtr[i] <= tert.pRangeAtr[0]);
add("large previous killzone range", "volatility", (i) => C.pRangeAtr[i] >= tert.pRangeAtr[1]);
add("small range so far in this killzone", "volatility", (i) => C.kzRangeAtr[i] <= tert.kzRangeAtr[0]);
add("volatility above its 7 day average", "volatility", (i) => C.volRatio[i] > 1);
add("volatility below its 7 day average", "volatility", (i) => C.volRatio[i] < 0.8);
add("low volatility coin-time (lowest third of ATR%)", "volatility", (i) => C.atrPct[i] <= tert.atrPct[0]);
add("high volatility coin-time (top third of ATR%)", "volatility", (i) => C.atrPct[i] >= tert.atrPct[1]);
add("big move leg (top third)", "volatility", (i) => C.legAtr[i] >= tert.legAtr[1]);
add("small move leg (bottom third)", "volatility", (i) => C.legAtr[i] <= tert.legAtr[0]);
add("volume spike on the break (>1.5x)", "volatility", (i) => C.volRel[i] > 1.5);
// time
add("skip the first 30 minutes of the killzone", "time", (i) => C.minsIn[i] >= 30);
add("only the first 30 minutes", "time", (i) => C.minsIn[i] < 30);
add("skip the first 60 minutes", "time", (i) => C.minsIn[i] >= 60);
add("London only", "time", (i) => C.sess[i] === 0);
add("NY AM only", "time", (i) => C.sess[i] === 1);
add("NY PM only", "time", (i) => C.sess[i] === 2);
add("Tuesday to Thursday", "time", (i) => C.dow[i] >= 2 && C.dow[i] <= 4);
add("Monday or Friday", "time", (i) => C.dow[i] === 1 || C.dow[i] === 5);
add("15m confirmation only", "time", (i) => C.x[i] === 1);
add("5m confirmation only", "time", (i) => C.x[i] === 0);
// room to run
add("room to the next level 2 ATR or more", "room", (i) => C.roomAtr[i] >= 2);
add("room to the next level 3 ATR or more", "room", (i) => C.roomAtr[i] >= 3);
add("less than 2 ATR of room", "room", (i) => C.roomAtr[i] < 2);
// cross asset
add("BTC 15m EMA with the trade", "btc", (i) => C.btcEma15[i] === 1);
add("BTC killzone direction with the trade", "btc", (i) => C.btcKz[i] === 1);
add("BTC 1H swing with the trade", "btc", (i) => C.btcH1[i] === 1);
add("BTC EMA, killzone and 1H all with", "btc", (i) => C.btcEma15[i] === 1 && C.btcKz[i] === 1 && C.btcH1[i] === 1);
add("BTC killzone direction against", "btc", (i) => C.btcKz[i] === -1);
// the trader's whole story, in a few written combinations (fixed before looking at results)
add("story 1: Daily+4H with, discount, no EMA against", "story", (i) => C.dSw[i] === 1 && C.h4Sw[i] === 1 && C.pdDisc[i] > 0.5 && C.ema15[i] !== -1 && C.ema5[i] !== -1);
add("story 2: Daily with, discount 24h, room 2 ATR, no EMA against", "story", (i) => C.dSw[i] === 1 && C.dr24Disc[i] > 0.5 && C.roomAtr[i] >= 2 && C.ema15[i] !== -1 && C.ema5[i] !== -1);
add("story 3: 1H with, skip 30 min, BTC with, no EMA against", "story", (i) => C.h1Sw[i] === 1 && C.minsIn[i] >= 30 && C.btcKz[i] === 1 && C.ema15[i] !== -1 && C.ema5[i] !== -1);
add("story 4: Judas, London swept, good side of true day open, Daily with", "story", (i) => C.sess[i] === 0 && C.tdoDisc[i] > 0 && C.dSw[i] === 1);
add("story 5: Daily against, deep discount, sweep deep (reversal at a POI)", "story", (i) => C.dSw[i] === -1 && C.pdDisc[i] > 0.66 && C.depthAtr[i] >= 1);
add("story 6: swings all with, deep discount 24h, EMA with", "story", (i) => C.dSw[i] === 1 && C.h4Sw[i] === 1 && C.h1Sw[i] === 1 && C.dr24Disc[i] > 0.66 && C.ema15[i] === 1);
  return { CTX, F, tert };
}

module.exports = { define };
