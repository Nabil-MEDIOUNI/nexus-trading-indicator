#!/usr/bin/env node
// Compares the candles TradingView shows right now with the candles the Cockpit's server gives for the same coin and timeframe,
// candle by candle (open, high, low, close; volume separately). It reads the chart as it is and never switches it.
//   node cockpit/tools/tv-candle-diff.js [--port 8142]
// Needs TradingView Desktop with --remote-debugging-port=9222 and the Cockpit server running.
const path = require("path");
const { pathToFileURL } = require("url");
const { flag, run } = require("./cli-flags.js");

const MCP_DIR = process.env.NEXUS_TV_MCP_DIR || "C:\\mcps\\tradingview-mcp";
const load = (file) => import(pathToFileURL(path.join(MCP_DIR, "src", file)).href);
const TF = { 1: "1m", 5: "5m", 15: "15m", 60: "1h", 240: "4h", D: "1d", "1D": "1d", W: "1w", "1W": "1w" };

run(async () => {
  const argv = process.argv.slice(2);
  const port = flag(argv, "port", 8142, { type: "int" });
  const conn = await load("connection.js");
  const raw = await conn.evaluate(`(() => { const c = window.TradingViewApi.activeChart(), b = c._chartWidget.model().model().mainSeries().bars(), o = [];
    const f = b.first().index, n = b.size(); for (let i = f; i < f + n; i++) { const v = b.valueAt(i); if (v) o.push([v[0] * 1000, v[1], v[2], v[3], v[4], v[5] || 0]); }
    return JSON.stringify({ symbol: c.symbol(), resolution: c.resolution(), bars: o }); })()`);
  const tv = JSON.parse(typeof raw === "string" ? raw : raw.result || raw);
  const coin = tv.symbol.split(":")[1].replace(/USD$/, "").replace(/^XBT$/, "BTC"), tf = TF[tv.resolution];
  if (!tf) throw new Error("unsupported timeframe " + tv.resolution);
  const from = tv.bars[0][0], to = tv.bars[tv.bars.length - 1][0];
  const res = await fetch(`http://127.0.0.1:${port}/api/candles?coin=${coin}&tf=${tf}&from=${from}&to=${to + 1}&forming=1`);
  const ours = await res.json();
  if (ours.error) throw new Error("server: " + ours.error);
  const mine = new Map(ours.candles.concat(ours.forming ? [ours.forming] : []).map((c) => [c[0], c]));
  let same = 0, missing = 0, price = [], vol = 0;
  const lastT = tv.bars[tv.bars.length - 1][0];
  for (const b of tv.bars) {
    const m = mine.get(b[0]);
    if (!m) { missing++; if (missing <= 5) console.log(`missing in ours: ${new Date(b[0]).toISOString()}`); continue; }
    const d = [1, 2, 3, 4].filter((k) => Math.abs(m[k] - b[k]) > 1e-9);
    if (d.length) price.push({ t: b[0], tv: b.slice(1, 5), ours: m.slice(1, 5), forming: b[0] === lastT });
    else same++;
    if (Math.abs((m[5] || 0) - b[5]) > Math.max(1e-6, b[5] * 1e-6)) { vol++; if (vol <= 5) console.log(`  volume ${new Date(b[0]).toISOString()} tv ${b[5]} ours ${m[5]} (${(((m[5] - b[5]) / b[5]) * 100).toFixed(3)}%)`); }
  }
  const extra = ours.candles.filter((c) => !tv.bars.some((b) => b[0] === c[0])).length;
  console.log(`${tv.symbol} ${tv.resolution}: TradingView ${tv.bars.length} candles ${new Date(from).toISOString()} to ${new Date(to).toISOString()}`);
  console.log(`  equal ${same}, price differences ${price.length} (forming candle included), missing in ours ${missing}, only in ours ${extra}, volume differences ${vol}`);
  for (const p of price.slice(0, 15)) console.log(`  ${new Date(p.t).toISOString()}${p.forming ? " (forming)" : ""} tv ${p.tv.join(" ")} | ours ${p.ours.join(" ")}`);
  await conn.disconnect();
  process.exit(0); // the TradingView connection would keep the process alive
}, { name: "tv_candle_diff" });
