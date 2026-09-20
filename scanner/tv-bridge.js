#!/usr/bin/env node
// Draws a trade on the TradingView chart. It reuses the modules of the TradingView MCP, which talk to
// TradingView Desktop over the Chrome DevTools Protocol (port 9222).
//
//   node tv-bridge.js health              < {}
//   node tv-bridge.js draw                < { coin, tf, direction, entry, stop, target, time }   (time in milliseconds)
//   node tv-bridge.js remove              < { entity_id, symbol }
//
// It prints one JSON line: { ok: true, ... } or { ok: false, code, message, fix }.
// The MCP folder comes from NEXUS_TV_MCP_DIR (default C:\mcps\tradingview-mcp).

const path = require("path");
const { pathToFileURL } = require("url");

const MCP_DIR = process.env.NEXUS_TV_MCP_DIR || "C:\\mcps\\tradingview-mcp";
const CDP_PORT = 9222;
const RESOLUTION = { "5m": "5", "15m": "15", "1h": "60", "4h": "240", "1d": "D" };
const FIX_NOT_RUNNING = "Start TradingView Desktop with --remote-debugging-port=9222 (the tv_launch tool of the TradingView MCP does this), open a chart, then try again.";

const print = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const fail = (code, message, fix) => ({ ok: false, code, message, fix: fix || "" });

async function readStdin() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  const text = Buffer.concat(chunks).toString("utf8").trim();
  return text ? JSON.parse(text) : {};
}

// A quick check first, so a closed TradingView answers in two seconds instead of after the MCP's five slow retries.
async function tradingViewIsUp() {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 2000);
  try {
    const list = await (await fetch(`http://localhost:${CDP_PORT}/json/list`, { signal: ctl.signal })).json();
    return Array.isArray(list) && list.some((t) => t.type === "page" && /tradingview/i.test(t.url));
  } catch (e) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const load = (file) => import(pathToFileURL(path.join(MCP_DIR, "src", file)).href);
const sameSymbol = (a, b) => String(a || "").toUpperCase() === String(b || "").toUpperCase();

async function ensureChart(mods, symbol, tf) {
  const state = await mods.health.healthCheck();
  let switched = false;
  if (symbol && !sameSymbol(state.chart_symbol, symbol)) {
    await mods.chart.setSymbol({ symbol });
    switched = true;
  }
  const want = RESOLUTION[tf];
  if (want && String(state.chart_resolution) !== want) await mods.chart.setTimeframe({ timeframe: want });
  return { switched, before: state };
}

async function draw(mods, req) {
  const coin = String(req.coin || "").toUpperCase();
  if (!/^[A-Z0-9]{2,10}$/.test(coin)) return fail("bad_request", "Unknown coin.");
  const nums = ["entry", "stop", "target", "time"].map((k) => Number(req[k]));
  if (!nums.every(Number.isFinite)) return fail("bad_request", "Entry, stop, target and time must be numbers.");
  const [entry, stop, target, timeMs] = nums;
  const symbol = "KRAKEN:" + coin + "USD";
  const { switched } = await ensureChart(mods, symbol, req.tf);
  const res = await mods.drawing.drawPosition({
    direction: req.direction,
    entry: { time: Math.round(timeMs / 1000), price: entry },
    stop,
    target,
  });
  if (!res.entity_id) return fail("chart_error", "TradingView did not report a new drawing.", "Open a chart tab in TradingView and try again.");
  return { ok: true, entity_id: res.entity_id, symbol, timeframe: req.tf, switched_symbol: switched, risk_reward: res.risk_reward, stop_level: res.stop_level, profit_level: res.profit_level, tick_size: res.tick_size };
}

async function remove(mods, req) {
  if (!req.entity_id) return fail("bad_request", "No drawing id given.");
  if (req.symbol) await ensureChart(mods, req.symbol, null); // drawings belong to one symbol, go back to it first
  try {
    const res = await mods.drawing.removeOne({ entity_id: req.entity_id });
    return { ok: true, removed: !!res.removed };
  } catch (e) {
    if (/Shape not found/i.test(String(e.message))) return { ok: false, code: "gone", message: "That drawing is no longer on the chart." };
    throw e;
  }
}

async function openChart(mods, req) {
  const coin = String(req.coin || "").toUpperCase();
  if (!/^[A-Z0-9]{2,10}$/.test(coin)) return fail("bad_request", "Unknown coin.");
  await ensureChart(mods, "KRAKEN:" + coin + "USD", req.tf);
  if (Number.isFinite(Number(req.time))) {
    const mins = { "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 }[req.tf] || 15, t = Math.round(Number(req.time) / 1000), bar = mins * 60;
    await mods.chart.setVisibleRange({ from: t - 40 * bar, to: t + 60 * bar });
  }
  try { const c = await mods.connection.getClient(); await c.Page.bringToFront(); } catch (e) { /* the window stays where it is */ }
  return { ok: true, symbol: "KRAKEN:" + coin + "USD" };
}

async function main() {
  const action = process.argv[2];
  if (!["health", "draw", "remove", "open"].includes(action)) return print(fail("bad_request", "Use health, draw, remove or open."));
  let req = {};
  try { req = await readStdin(); } catch (e) { return print(fail("bad_request", "The request is not valid JSON.")); }
  if (!(await tradingViewIsUp())) return print(fail("not_running", "TradingView is not running with the debug port open.", FIX_NOT_RUNNING));
  let mods;
  try {
    const [connection, health, chart, drawing] = await Promise.all([load("connection.js"), load("core/health.js"), load("core/chart.js"), load("core/drawing.js")]);
    mods = { connection, health, chart, drawing };
  } catch (e) {
    return print(fail("no_mcp", "The TradingView MCP was not found at " + MCP_DIR + ".", "Set NEXUS_TV_MCP_DIR to the folder of the TradingView MCP and run npm install there."));
  }
  try {
    if (action === "health") {
      const h = await mods.health.healthCheck();
      print({ ok: true, symbol: h.chart_symbol, resolution: h.chart_resolution, api_available: h.api_available });
    } else if (action === "open") print(await openChart(mods, req));
    else if (action === "draw") print(await draw(mods, req));
    else print(await remove(mods, req));
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (/CDP connection failed|No TradingView chart target|ECONNREFUSED/i.test(msg)) print(fail("not_running", "TradingView is not running with the debug port open.", FIX_NOT_RUNNING));
    else print(fail("chart_error", msg.slice(0, 300), "Open a chart tab in TradingView and try again."));
  } finally {
    try { await mods.connection.disconnect(); } catch (e) { /* already closed */ }
  }
}

main().then(() => process.exit(0), (e) => { print(fail("bridge_error", String((e && e.message) || e).slice(0, 300))); process.exit(0); });
