// Shared helpers for the end-to-end tests.
//  - app: a fresh Python server per test with its own temporary journal folder (the real journal is never touched)
//  - the page answers /api/kraken from saved candles (scanner/test/fixtures) and never reaches the real Kraken
//  - a quiet fake Kraken WebSocket is installed on every page, tests can drive it with the socket fixture
//  - openApp() replays 2026-09-19 08:31 UTC, one minute after the ALGO London setup confirmed
const { test: base, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");
const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SCANNER = path.join(ROOT, "scanner");
const ALGO = JSON.parse(fs.readFileSync(path.join(SCANNER, "test", "fixtures", "kraken-algo-2026-09-19.json"), "utf8"));
const INTERVAL_KEY = { 5: "m5", 15: "m15", 60: "h1", 240: "h4", 1440: "d" };

// The moment the tests replay, and the trade the ALGO fixture produces at that moment.
const ASOF = Date.UTC(2026, 8, 19, 8, 31);
const ALGO_TRADE = { coin: "ALGO", entry: 0.09711, stop: 0.09557, target: 0.09942, key: "ALGO|" };

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

async function startServer(env) {
  const port = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-e2e-"));
  const proc = spawn(process.env.PYTHON || "python", [path.join(SCANNER, "server.py"), String(port)], {
    cwd: SCANNER, env: { ...process.env, NEXUS_JOURNAL_DIR: dir, NEXUS_DEV_RELOAD: "0", ...env }, stdio: "ignore", windowsHide: true,
  });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(url + "/api/journal")).ok) break; } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  const stop = async () => {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
    else proc.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  };
  return { url, dir, stop };
}

// Kraken REST from the saved candles. Only ALGO has data, every other pair answers with an error.
async function installKraken(page) {
  await page.route(/\/api\/kraken/, async (route) => {
    const u = new URL(route.request().url());
    const pair = u.searchParams.get("pair"), key = INTERVAL_KEY[Number(u.searchParams.get("interval"))], since = Number(u.searchParams.get("since") || 0) * 1000;
    if (pair !== "ALGOUSD" || !key) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ error: ["EQuery:Unknown asset pair"], result: {} }) });
    const rows = ALGO[key].filter((b) => b.time >= since).map((b) => [b.time / 1000, String(b.open), String(b.high), String(b.low), String(b.close), String(b.close), String(b.volume), 10]);
    const last = rows.length ? rows[rows.length - 1][0] : 0;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ error: [], result: { ALGOUSD: rows, last } }) });
  });
  // Binance for the backtest tab: the same candles, in Binance's kline format.
  await page.route(/api\.binance\.com/, async (route) => {
    const u = new URL(route.request().url());
    const key = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" }[u.searchParams.get("interval")];
    const from = Number(u.searchParams.get("startTime") || 0), to = Number(u.searchParams.get("endTime") || Infinity), ms = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 }[key];
    if (u.searchParams.get("symbol") !== "ALGOUSDT" || !key) return route.fulfill({ status: 400, contentType: "application/json", body: "{}" });
    const rows = ALGO[key].filter((b) => b.time >= from && b.time <= to).slice(0, 1000).map((b) => [b.time, String(b.open), String(b.high), String(b.low), String(b.close), String(b.volume), b.time + ms - 1]);
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rows) });
  });
  // Fonts come from the local fallback in tests, so they never depend on the network.
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
}

// A fake Kraken v2 WebSocket. It acknowledges subscriptions, and the test decides what candles arrive.
async function installSocket(page) {
  const open = new Set();
  const ctl = { sockets: [], sent: [] };
  // What is subscribed right now: the subscriptions of the sockets that are still open.
  Object.defineProperty(ctl, "subscriptions", { get: () => [...open].flatMap((w) => w._subs) });
  await page.routeWebSocket(/ws\.kraken\.com/, (ws) => {
    ws._subs = []; open.add(ws); ctl.sockets.push(ws);
    ws.onClose(() => open.delete(ws));
    ws.onMessage((raw) => {
      let msg; try { msg = JSON.parse(String(raw)); } catch (e) { return; }
      ctl.sent.push(msg);
      if (msg.method === "subscribe") {
        ws._subs.push(msg.params);
        ws.send(JSON.stringify({ method: "subscribe", success: true, result: { channel: msg.params.channel, symbol: msg.params.symbol[0], interval: msg.params.interval, snapshot: true }, req_id: msg.req_id }));
      }
      if (msg.method === "unsubscribe") ws._subs = ws._subs.filter((s) => !(s.channel === msg.params.channel && s.symbol[0] === msg.params.symbol[0] && s.interval === msg.params.interval));
    });
  });
  ctl.emit = (payload) => [...open].forEach((ws) => { try { ws.send(JSON.stringify(payload)); } catch (e) { /* closed */ } });
  ctl.ohlc = (symbol, interval, c, type) => ctl.emit({ channel: "ohlc", type: type || "update", data: [{
    symbol, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 1, vwap: c.close, trades: 3,
    interval_begin: new Date(c.time).toISOString().replace("Z", "000000Z"), interval, timestamp: new Date(c.time + 1000).toISOString(),
  }] });
  ctl.close = () => [...open].forEach((ws) => { try { ws.close(); } catch (e) { /* already closed */ } });
  return ctl;
}

// A journal trade for the tests, made through the real API of the temporary server. status: "open" (a trade you took, shown in Live) or "closed" (Journaled).
async function seedTrade(app, over = {}, status = "closed") {
  const id = over.id || "ALGO|seed-" + Math.random().toString(36).slice(2, 8);
  const base = { id, status: "open", coin: "ALGO", tf: "15m", time: ASOF - 3 * 3600000, sess: "London", pattern: "Killzone sweep + CHoCH", dir: 1, grade: "A+", entry: 0.0968, stop: 0.09559, target: 0.09985, rewardR: 2.52, riskUsd: 50, entryNote: "seed entry" };
  const post = (body) => fetch(app.url + "/api/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
  // A running seed gets a stop and target price never reaches, so the app cannot settle it behind the test's back.
  const wide = status === "open" ? { stop: 0.05, target: 0.5 } : {};
  await post({ ...base, ...wide, ...over, id });
  if (status === "closed") await post({ id, status: "closed", outcome: "win", rMultiple: 2.52, dollarResult: 126, exitNote: "seed exit", followedRules: true, detectionVerdict: "The setup was right", exitScreenshot: over.exitScreenshot || null });
  return id;
}
const journalEntries = async (app) => (await (await fetch(app.url + "/api/journal")).json()).entries;

const test = base.extend({
  tvMock: ["1", { option: true }],
  app: async ({ tvMock }, use) => { const s = await startServer({ NEXUS_TV_BRIDGE_MOCK: tvMock }); await use(s); await s.stop(); },
  baseURL: async ({ app }, use) => { await use(app.url); },
  // Every page gets the fake Kraken REST and WebSocket, so a test never reaches the real Kraken.
  page: async ({ page }, use) => { await installKraken(page); page.socketCtl = await installSocket(page); await use(page); },
  socket: async ({ page }, use) => { await use(page.socketCtl); },
});

// Open the app at the replayed moment, scanning only ALGO. hash is for example "#view=journaled".
async function openApp(page, { hash = "", asof = ASOF, coins = "ALGO", start = false } = {}) {
  await page.goto(`/?asof=${asof}&coins=${coins}${hash}`);
  await expect(page.locator("h1")).toBeVisible();
  if (start) await startScan(page);
}

async function startScan(page) {
  await page.getByRole("button", { name: /^start/i }).click();
  await expect(page.locator("#liveStatus")).toContainText(/checked/i, { timeout: 30000 });
}

// Zero axe violations, as one readable list when it fails.
async function expectNoViolations(page, label) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  const list = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(list, `axe violations: ${label}`).toEqual([]);
}

// Page level sideways scrolling: true when the page is wider than the window.
const hasHorizontalOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

module.exports = { test, expect, installKraken, seedTrade, journalEntries, openApp, startScan, expectNoViolations, hasHorizontalOverflow, installSocket, ASOF, ALGO_TRADE, ALGO, ROOT, SCANNER };
