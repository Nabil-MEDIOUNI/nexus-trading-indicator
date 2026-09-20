#!/usr/bin/env node
// Downloads a longer Binance history into the same cache the backtests use, so the research can validate on years it never saw.
//   node research/download.js --days 1500 --coins BTC,ETH,SOL
const fs = require("fs");
const path = require("path");
const E = require("../engine.js");
const L = require("./lib.js");

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const DAYS = +opt("days", 1500);
const COINS = opt("coins", "BTC").split(",");
const today = new Date().toISOString().slice(0, 10);
const HTF = DAYS + 60;

(async () => {
  for (const coin of COINS) {
    for (const [tf, days] of [["d", HTF], ["h4", HTF], ["h1", HTF], ["m15", DAYS], ["m5", DAYS]]) {
      const f = path.join(L.CACHE, `${coin}_${L.INTERVAL[tf]}_${days}_${today}.json`);
      if (fs.existsSync(f)) continue;
      const t0 = Date.now(), now = Date.now();
      const data = await E.fetchBinance(E.BINANCE_PAIRS[coin], L.INTERVAL[tf], now - days * 86400000, now);
      fs.writeFileSync(f, JSON.stringify(data));
      console.log(coin, tf, data.length, "candles", ((Date.now() - t0) / 1000).toFixed(0) + "s");
    }
  }
  console.log("done", COINS.join(","));
})();
