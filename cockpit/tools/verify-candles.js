#!/usr/bin/env node
// Checks the candles the app draws and scans against Kraken's own answer.
//   node cockpit/tools/verify-candles.js                      3 coins, 3 timeframes
//   node cockpit/tools/verify-candles.js --coins BTC,ALGO --tfs 5m,1h --days 2
// For each coin and timeframe it fetches the OHLC rows straight from Kraken and the series the app's loader (market.js fetchSeries) builds,
// then checks: time alignment, order, duplicates, gaps, sane open/high/low/close, every candle equal to Kraken's, and how the forming candle is handled.
const E = require("../engine/market.js");
const { flag, run } = require("./cli-flags.js");

const INTERVAL_MIN = { "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 };
const realFetch = globalThis.fetch;
// The page reads Kraken through the server's proxy at /api/kraken. Here that path goes straight to Kraken.
globalThis.fetch = (url, opts) => {
  if (typeof url === "string" && url.startsWith("/api/kraken")) {
    const u = new URL(url, "http://local"), endpoint = u.searchParams.get("endpoint") || "OHLC";
    u.searchParams.delete("endpoint");
    return realFetch(`https://api.kraken.com/0/public/${endpoint}?${u.searchParams.toString()}`, opts);
  }
  return realFetch(url, opts);
};

async function rawRows(coin, tf, sinceSec) {
  const url = `https://api.kraken.com/0/public/OHLC?pair=${E.KRAKEN_PAIRS[coin]}&interval=${INTERVAL_MIN[tf]}&since=${sinceSec}`;
  const data = await (await realFetch(url, { signal: AbortSignal.timeout(20000) })).json();
  if (data.error && data.error.length) throw new Error("Kraken: " + data.error.join(", "));
  const key = Object.keys(data.result).find((k) => k !== "last");
  return data.result[key].map((r) => ({ time: r[0] * 1000, open: +r[1], high: +r[2], low: +r[3], close: +r[4] }));
}

function check(coin, tf, days, loader, raw, now) {
  const ms = INTERVAL_MIN[tf] * 60000, problems = [];
  const misaligned = loader.filter((b) => b.time % ms !== 0).length;
  let unordered = 0, gaps = 0, dupes = 0, insane = 0;
  for (let i = 0; i < loader.length; i++) {
    const b = loader[i];
    if (!(b.high >= Math.max(b.open, b.close) - 1e-12 && b.low <= Math.min(b.open, b.close) + 1e-12 && b.low > 0)) insane++;
    if (i) {
      const d = b.time - loader[i - 1].time;
      if (d < 0) unordered++; else if (d === 0) dupes++; else if (d !== ms) gaps++;
    }
  }
  const rawByTime = new Map(raw.map((b) => [b.time, b]));
  let compared = 0, different = 0;
  for (const b of loader) {
    const r = rawByTime.get(b.time);
    if (!r) continue;
    compared++;
    // The newest candle is still forming, so its values may have moved between the two requests.
    if (b.time + ms > now) continue;
    if (Math.abs(r.open - b.open) + Math.abs(r.high - b.high) + Math.abs(r.low - b.low) + Math.abs(r.close - b.close) > 1e-12) different++;
  }
  const last = loader[loader.length - 1], formingInLoader = !!last && last.time + ms > now;
  const closedOnly = loader.filter((b) => b.time + ms <= now);
  if (misaligned) problems.push(`${misaligned} candles not on a ${tf} boundary`);
  if (unordered) problems.push(`${unordered} out of order`);
  if (dupes) problems.push(`${dupes} duplicate times`);
  if (insane) problems.push(`${insane} candles with a high below or a low above the body`);
  if (different) problems.push(`${different} of ${compared} closed candles differ from Kraken`);
  return { coin, tf, n: loader.length, first: new Date(loader[0].time).toISOString(), last: new Date(last.time).toISOString(), gaps, formingInLoader, closedOnlyLast: closedOnly.length ? new Date(closedOnly[closedOnly.length - 1].time).toISOString() : null, compared, problems };
}

async function main() {
  const argv = process.argv.slice(2);
  const coins = flag(argv, "coins", ["BTC", "ETH", "ALGO"], { type: "list", allowed: E.WATCHLIST });
  const tfs = flag(argv, "tfs", ["5m", "15m", "1h"], { type: "list", allowed: Object.keys(INTERVAL_MIN) });
  const days = flag(argv, "days", 3, { type: "number", min: 0.2, max: 30 });
  let bad = 0;
  for (const coin of coins) {
    for (const tf of tfs) {
      const now = Date.now(), since = Math.floor((now - days * 86400000) / 1000);
      const [loader, raw] = await Promise.all([E.fetchSeries("kraken", coin, tf, days), rawRows(coin, tf, since)]);
      if (!loader.length) { console.log(`${coin} ${tf}: the loader returned no candles`); bad++; continue; }
      const r = check(coin, tf, days, loader, raw, now);
      const flags = r.problems.length ? "PROBLEMS: " + r.problems.join("; ") : "ok";
      console.log(`${coin.padEnd(5)} ${tf.padEnd(4)} ${String(r.n).padStart(4)} candles, ${r.compared} compared with Kraken, gaps ${r.gaps}, newest ${r.last}${r.formingInLoader ? " (forming, the app draws it but never decides from it)" : ""} -> ${flags}`);
      if (r.problems.length) bad++;
    }
  }
  console.log(bad ? `\n${bad} series with problems.` : "\nAll series match Kraken.");
  process.exitCode = bad ? 1 : 0;
}

if (require.main === module) run(main, { name: "verify_candles" });

module.exports = { check };
