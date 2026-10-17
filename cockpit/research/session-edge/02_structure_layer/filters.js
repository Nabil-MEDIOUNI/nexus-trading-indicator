// The structure filters of phase 2 (D137), shared with phases 3 to 5. Each is known when the order is set.
"use strict";
const T = (r) => r.trades && r.trades.rev;
const FILTERS = [
  { name: "Daily and 4H swing with the trade", test: (r, d) => r.d1Swing === d && r.h4Swing === d },
  { name: "Daily and 4H swing against the trade", test: (r, d) => r.d1Swing === -d && r.h4Swing === -d },
  { name: "1H and 15m internal with the trade", test: (r, d) => r.h1Int === d && r.m15Int === d },
  { name: "1H and 15m internal against the trade", test: (r, d) => r.h1Int === -d && r.m15Int === -d },
  { name: "5m CHoCH confirms", test: (r) => T(r) && T(r).choch },
  { name: "5m BOS confirms", test: (r) => T(r) && !T(r).choch },
  { name: "Confirmed within 3 candles", test: (r) => T(r) && T(r).bars <= 3 },
  { name: "Confirmed within 6 candles", test: (r) => T(r) && T(r).bars <= 6 },
  { name: "Confirmed after 6 candles", test: (r) => T(r) && T(r).bars > 6 },
  // known at the order: the break or the turn closed by the confirming candle's close (v1 read them to the killzone's end, a
  // look into the future: "5m swing turned in the killzone" rose by 0.4R; corrected in v2 before anything else was read)
  { name: "15m internal break by the order", test: (r) => !!(T(r) && r.c15int && r.touchAt + r.c15int.min * 60000 <= T(r).confirmAt) },
  { name: "5m swing turned by the order", test: (r) => !!(T(r) && r.c5swing && r.touchAt + r.c5swing.min * 60000 <= T(r).confirmAt) },
  { name: "15m EMA with the trade", test: (r, d) => r.ema15 === d },
  { name: "15m EMA against the trade", test: (r, d) => r.ema15 === -d },
  { name: "5m EMA with the trade", test: (r, d) => r.ema5 === d },
  { name: "5m EMA against the trade", test: (r, d) => r.ema5 === -d },
];
module.exports = FILTERS;
