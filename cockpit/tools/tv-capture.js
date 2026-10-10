#!/usr/bin/env node
// Captures what the Nexus indicator draws on TradingView, for the parity tests (cockpit/tests/nexus-overlay.test.js).
//   node cockpit/tools/tv-capture.js --symbol KRAKEN:BTCUSD --tf 15 [--out cockpit/tests/fixtures/tv]
// It switches the TradingView Desktop chart to the symbol and timeframe, reads the chart candles, the Nexus EMA values on every
// candle and every line, label and box the indicator drew (with their candle times), plus the Kraken candles of the timeframes
// the indicator asks for (1H for the structure below 1H, 4H, Daily and Weekly for the previous levels). One JSON file per capture.
// Needs TradingView Desktop running with --remote-debugging-port=9222 and the Nexus indicator on the chart.
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { flag, run } = require("./cli-flags.js");

const MCP_DIR = process.env.NEXUS_TV_MCP_DIR || "C:\\mcps\\tradingview-mcp";
const MIN_MS = 60000;
const load = (file) => import(pathToFileURL(path.join(MCP_DIR, "src", file)).href);

// Runs inside the TradingView page. Primitive x values are positions in the study's index table, which point at bars of the
// main series; a position past the last bar is a point in the future (a line extended to the right).
// study: a regular expression for the indicator's name (Nexus by default; --study "Liquidity Swings" for another one)
const extractFor = (study) => `(() => {
  const m = window.TradingViewApi.activeChart()._chartWidget.model().model();
  const bars = m.mainSeries().bars(), n = bars.size(), first = bars.first().index;
  const barAt = (i) => { const v = bars.valueAt(i); return v ? [v[0] * 1000, v[1], v[2], v[3], v[4], v[5] || 0] : null; };
  const candles = []; for (let i = first; i < first + n; i++) { const b = barAt(i); if (b) candles.push(b); }
  const step = candles.length > 1 ? candles[1][0] - candles[0][0] : 0, lastIdx = first + n - 1, lastT = candles[candles.length - 1][0];
  const src = m.dataSources().find((s) => s.metaInfo && s.metaInfo() && new RegExp(${JSON.stringify(study)}).test(s.metaInfo().description || ""));
  if (!src) return JSON.stringify({ error: "The indicator " + ${JSON.stringify(study)} + " is not on the chart." });
  const idx = src._graphics._indexes;
  const timeOf = (x) => { const bi = idx[x]; if (bi === undefined || bi < -1e5) return null; return bi <= lastIdx ? (bars.valueAt(bi) || [null])[0] * 1000 : lastT + (bi - lastIdx) * step; };
  const pc = src._graphics._primitivesCollection;
  const all = (k) => { const out = []; for (const inner of pc[k].values()) for (const coll of inner.values()) for (const p of coll._primitivesDataById.values()) out.push(p); return out; };
  const lines = all("dwglines").map((p) => ({ t1: timeOf(p.x1), y1: p.y1, t2: timeOf(p.x2), y2: p.y2, color: p.ci, style: p.st, width: p.w, extend: p.ex }));
  const labels = all("dwglabels").map((p) => ({ t: timeOf(p.x), y: p.y, text: p.t, style: p.st, color: p.tci, size: p.sz }));
  const boxes = all("dwgboxes").map((p) => ({ t1: timeOf(p.x1), t2: timeOf(p.x2), top: p.y1, bottom: p.y2, fill: p.c, border: p.bc, style: p.st }));
  const plots = src.metaInfo().plots.map((p) => p.id), data = src.data(), ema = [];
  for (let i = first; i < first + n; i++) { const v = data.valueAt(i); ema.push(v ? [v[0] * 1000, v[1], v[3]] : null); }
  return JSON.stringify({ symbol: m.mainSeries().symbol(), resolution: m.mainSeries().interval(), candles, emaPlots: plots, ema, lines, labels, boxes });
})()`;
const EXTRACT = extractFor("Nexus");

async function krakenCandles(pair, minutes) {
  const j = await (await fetch(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${minutes}`)).json();
  if (j.error && j.error.length) throw new Error("Kraken: " + j.error.join(", "));
  const rows = j.result[Object.keys(j.result).find((k) => k !== "last")];
  return rows.map((r) => [r[0] * 1000, +r[1], +r[2], +r[3], +r[4]]);
}

async function main() {
  const argv = process.argv.slice(2);
  const symbol = flag(argv, "symbol", "KRAKEN:BTCUSD"), tf = flag(argv, "tf", "15");
  const out = flag(argv, "out", path.join(__dirname, "..", "tests", "fixtures", "tv"));
  const study = flag(argv, "study", "Nexus");
  const conn = await load("connection.js"), chart = await load("core/chart.js");
  await chart.setSymbol({ symbol });
  await chart.setTimeframe({ timeframe: tf });
  await new Promise((r) => setTimeout(r, 5000)); // the indicator recalculates on the new data
  // Show more history, so more of what the indicator drew has candles under it (TradingView loads the range on demand).
  const bars = flag(argv, "bars", 1500, { type: "int", min: 100, max: 20000 });
  const minutes = { D: 1440, "1D": 1440, W: 10080, "1W": 10080, M: 43200, "1M": 43200 }[tf] || +tf;
  const want = Date.now() - bars * minutes * MIN_MS;
  for (let k = 0; k < 8; k++) {
    const first = await conn.evaluate("window.TradingViewApi.activeChart()._chartWidget.model().model().mainSeries().bars().first().value[0] * 1000");
    if (first <= want) break;
    await conn.evaluate("window.TradingViewApi.activeChart()._chartWidget.model().timeScale().scrollToFirstBar()"); // reaching the oldest candle loads older ones
    await new Promise((r) => setTimeout(r, 3500));
  }
  await conn.evaluate("window.TradingViewApi.activeChart()._chartWidget.model().timeScale().scrollToRealtime()");
  await new Promise((r) => setTimeout(r, 3000));
  const raw = await conn.evaluate(extractFor(study));
  const cap = JSON.parse(typeof raw === "string" ? raw : raw.result || raw);
  if (cap.error) throw new Error(cap.error);
  const pair = symbol.split(":")[1];
  // The higher timeframes from TradingView itself (Kraken's public API only returns the last 720 candles), reaching back
  // before the first chart candle, then the chart goes back to where it was.
  cap.htf = {};
  const firstT = cap.candles[0][0];
  const withHtf = flag(argv, "htf", "1") !== "0"; // --htf 0: an indicator that reads the chart's own candles only (faster)
  for (const k of withHtf ? ["60", "240", "D", "W"] : []) {
    await chart.setTimeframe({ timeframe: k });
    await new Promise((r) => setTimeout(r, 3000));
    for (let n = 0; n < 8; n++) {
      const first = await conn.evaluate("window.TradingViewApi.activeChart()._chartWidget.model().model().mainSeries().bars().first().value[0] * 1000");
      if (first <= firstT - 30 * 86400000 || (k !== "60" && first <= firstT)) break;
      await conn.evaluate("window.TradingViewApi.activeChart()._chartWidget.model().timeScale().scrollToFirstBar()");
      await new Promise((r) => setTimeout(r, 3000));
    }
    cap.htf[k] = JSON.parse(await conn.evaluate("(() => { const b = window.TradingViewApi.activeChart()._chartWidget.model().model().mainSeries().bars(), o = []; for (let i = b.firstIndex(); i <= b.lastIndex(); i++) { const v = b.valueAt(i); if (v) o.push([v[0] * 1000, v[1], v[2], v[3], v[4]]); } return JSON.stringify(o); })()"));
    if (!cap.htf[k].length) cap.htf[k] = await krakenCandles(pair, { "60": 60, "240": 240, D: 1440, W: 10080 }[k]);
  }
  await chart.setTimeframe({ timeframe: tf });
  cap.capturedAt = new Date().toISOString();
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, `${pair}-${tf}${study === "Nexus" ? "" : "-" + study.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`);
  cap.study = study;
  fs.writeFileSync(file, JSON.stringify(cap));
  console.log(`${file}: ${cap.candles.length} candles, ${cap.lines.length} lines, ${cap.labels.length} labels, ${cap.boxes.length} boxes`);
  process.exit(0); // the CDP connection keeps node alive
}

if (require.main === module) run(main, { name: "tv_capture" });
module.exports = { EXTRACT, extractFor };
