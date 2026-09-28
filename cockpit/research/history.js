#!/usr/bin/env node
// Research candle sets: one contiguous, closed-candle series per coin and timeframe, from one named source, with a manifest.
//   node cockpit/research/history.js build [--from 2020-01-01] [--to 2026-09-20] [--coins BTC,ETH]
//   node cockpit/research/history.js check            gaps, duplicates and hashes of what is on disk
// Source: Binance spot klines (USDT quote). This is a historical PROXY for Kraken (which keeps only ~720 candles per timeframe
// through its API): never blended with Kraken candles, never presented as Kraken prices. The existing backtest cache
// (cockpit/data/cache, also Binance) is reused for the range it covers; everything earlier is downloaded.
// Output: cockpit/data/research/candles/binance/<COIN>_<tf>.json and manifest.json (sha256, span, gaps, duplicates, fetchedAt).
// Research only: writes no settings and schedules nothing.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { flag, run } = require("../tools/cli-flags.js");
const E = require("../engine/market.js");

const DATA = path.join(__dirname, "..", "data");
const CACHE = path.join(DATA, "cache");
// Coins never used by any Nexus study before 2026-09-26: the cross-sectional holdout of batch 02 (own folder, own manifest).
const NEW_COINS = { AVAX: "AVAXUSDT", UNI: "UNIUSDT", AAVE: "AAVEUSDT", NEAR: "NEARUSDT", FIL: "FILUSDT", ETC: "ETCUSDT", BCH: "BCHUSDT", XLM: "XLMUSDT", TRX: "TRXUSDT", INJ: "INJUSDT" };
// The 2018 to 2019 period for the coins that traded then: a second untouched window, never used by any Nexus study.
const OLD_COINS = { BTC: "BTCUSDT", ETH: "ETHUSDT", XRP: "XRPUSDT", LTC: "LTCUSDT", BNB: "BNBUSDT", ADA: "ADAUSDT", LINK: "LINKUSDT", ATOM: "ATOMUSDT" };
const SETS = { binance: { dir: path.join(DATA, "research", "candles", "binance"), pairs: E.BINANCE_PAIRS }, "binance-new-coins": { dir: path.join(DATA, "research", "candles", "binance-new-coins"), pairs: NEW_COINS }, "binance-2018-19": { dir: path.join(DATA, "research", "candles", "binance-2018-19"), pairs: OLD_COINS } };
let OUT = SETS.binance.dir, PAIRS = SETS.binance.pairs;
function useSet(name) { if (!SETS[name]) throw new Error(`unknown candle set ${name}`); OUT = SETS[name].dir; PAIRS = SETS[name].pairs; }
const TFS = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 };
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

async function klines(symbol, interval, startMs, endMs) {
  const bars = [];
  let cursor = startMs;
  while (cursor < endMs) {
    const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&startTime=${cursor}&endTime=${endMs - 1}&limit=1000`;
    let rows = null;
    for (let attempt = 0; attempt < 5 && rows === null; attempt++) {
      try {
        const res = await E.fetchWithTimeout(url, 30000, 0);
        if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
        if (!res.ok) throw new Error(`Binance ${res.status}: ${(await res.text()).slice(0, 120)}`);
        rows = await res.json();
      } catch (e) {
        if (attempt === 4) throw e;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt + Math.random() * 300));
      }
    }
    if (!rows.length) break;
    for (const r of rows) bars.push({ time: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] });
    cursor = rows[rows.length - 1][0] + TFS[interval];
    if (rows.length < 1000) break;
    await new Promise((r) => setTimeout(r, 60));
  }
  return bars;
}

function newestCache(coin, tf) {
  const re = new RegExp(`^${coin}_${tf}_(\\d+)_(\\d{4}-\\d{2}-\\d{2})\\.json$`);
  const files = fs.readdirSync(CACHE).map((f) => [f, re.exec(f)]).filter(([, m]) => m).sort((a, b) => +b[1][1] - +a[1][1] || (a[1][2] < b[1][2] ? 1 : -1));
  return files.length ? files[0][0] : null;
}

function quality(bars, tfMs) {
  const gaps = [];
  let dup = 0, disorder = 0;
  for (let i = 1; i < bars.length; i++) {
    const d = bars[i].time - bars[i - 1].time;
    if (d === 0) dup++;
    else if (d < 0) disorder++;
    else if (d > tfMs) gaps.push({ from: bars[i - 1].time + tfMs, to: bars[i].time, missing: d / tfMs - 1 });
  }
  return { gaps, duplicates: dup, disorder, missingBars: gaps.reduce((s, g) => s + g.missing, 0) };
}

function readManifest() {
  const m = { schema: "nexus-candle-set/1", exchange: "Binance", sourceRole: "historical-proxy", quote: "USDT", series: {} };
  const old = path.join(OUT, "manifest.json");
  if (fs.existsSync(old)) Object.assign(m.series, JSON.parse(fs.readFileSync(old, "utf8")).series);
  if (fs.existsSync(OUT)) for (const f of fs.readdirSync(OUT).filter((x) => x.endsWith(".meta.json"))) m.series[f.replace(".meta.json", "")] = JSON.parse(fs.readFileSync(path.join(OUT, f), "utf8"));
  return m;
}

async function build(argv) {
  const fromAll = Date.parse(flag(argv, "from", "2020-01-01") + "T00:00:00Z");
  const fromIntraday = Date.parse(flag(argv, "from-intraday", flag(argv, "from", "2020-01-01")) + "T00:00:00Z"); // 5m and 15m may start later than the warmup of the longer frames
  const to = Date.parse(flag(argv, "to", "2026-09-20") + "T00:00:00Z");
  useSet(flag(argv, "set", "binance"));
  const coins = flag(argv, "coins", Object.keys(PAIRS), { type: "list", allowed: Object.keys(PAIRS) });
  fs.mkdirSync(OUT, { recursive: true });
  const manPath = path.join(OUT, "manifest.json");
  // each series also writes <COIN>_<tf>.meta.json, so several downloads can run side by side; the manifest is rebuilt from them
  const manifest = readManifest();
  for (const coin of coins) {
    for (const [tf, ms] of Object.entries(TFS)) {
      const key = `${coin}_${tf}`, file = path.join(OUT, `${key}.json`);
      const from = tf === "5m" || tf === "15m" ? fromIntraday : fromAll;
      if (manifest.series[key] && manifest.series[key].requestedFrom <= from && manifest.series[key].requestedTo >= to && fs.existsSync(file)) { console.error(`${key}: present`); continue; }
      const cf = PAIRS === E.BINANCE_PAIRS ? newestCache(coin, tf) : null;
      const cached = cf ? JSON.parse(fs.readFileSync(path.join(CACHE, cf), "utf8")) : [];
      const cStart = cached.length ? cached[0].time : to;
      const early = cStart > from ? await klines(PAIRS[coin], tf, from, cStart) : [];
      const byTime = new Map();
      for (const b of early) byTime.set(b.time, b);
      for (const b of cached) byTime.set(b.time, b); // same exchange; the cache wins where both exist
      const bars = [...byTime.values()].filter((b) => b.time >= from && b.time + ms <= to).sort((a, b) => a.time - b.time);
      const body = JSON.stringify(bars);
      fs.writeFileSync(file, body);
      const q = quality(bars, ms);
      manifest.series[key] = {
        coin, tf, symbol: PAIRS[coin], requestedFrom: from, requestedTo: to, first: bars.length ? bars[0].time : null, last: bars.length ? bars[bars.length - 1].time : null,
        bars: bars.length, downloaded: early.length, fromCacheFile: cf, fetchedAt: new Date().toISOString(), sha256: sha(body),
        gaps: q.gaps.length, missingBars: q.missingBars, duplicates: q.duplicates, largestGaps: q.gaps.sort((a, b) => b.missing - a.missing).slice(0, 5),
      };
      fs.writeFileSync(path.join(OUT, `${key}.meta.json`), JSON.stringify(manifest.series[key], null, 2));
      fs.writeFileSync(manPath, JSON.stringify(readManifest(), null, 2));
      console.error(`${key}: ${bars.length} bars from ${bars.length ? new Date(bars[0].time).toISOString().slice(0, 10) : "-"} (${early.length} downloaded), ${q.gaps.length} gaps`);
    }
  }
}

function load(coin, tf, set) {
  if (set) useSet(set); else if (!E.BINANCE_PAIRS[coin] && NEW_COINS[coin]) useSet("binance-new-coins"); else useSet("binance");
  const file = path.join(OUT, `${coin}_${tf}.json`);
  if (!fs.existsSync(file)) throw new Error(`no research candles for ${coin} ${tf}; run: node cockpit/research/history.js build`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
const manifest = (set) => { if (set) useSet(set); return readManifest(); };

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === "check") { const m = manifest(); for (const [k, s] of Object.entries(m.series)) console.log(k, s.bars, new Date(s.first).toISOString().slice(0, 10), s.gaps, s.missingBars); return; }
  if (argv[0] !== "build") throw new Error("usage: history.js build|check");
  await build(argv.slice(1));
}

if (require.main === module) run(main, { name: "history" });
module.exports = { load, manifest, quality, TFS, NEW_COINS, OLD_COINS, SETS };
