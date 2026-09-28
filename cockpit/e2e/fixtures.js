// Shared helpers for the end-to-end tests.
//  - app: a fresh Python server per test with its own temporary journal folder (the real journal is never touched)
//  - the page answers /api/kraken from saved candles (cockpit/tests/fixtures) and never reaches the real Kraken
//  - a quiet fake Kraken WebSocket is installed on every page, tests can drive it with the socket fixture
//  - openApp() replays 2026-09-19 08:31 UTC, one minute after the ALGO London setup confirmed
const { test: base, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");
const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");

const COCKPIT = path.resolve(__dirname, "..");
const ROOT = path.dirname(COCKPIT);
const ALGO = JSON.parse(fs.readFileSync(path.join(COCKPIT, "tests", "fixtures", "kraken-algo-2026-09-19.json"), "utf8"));
const INTERVAL_KEY = { 5: "m5", 15: "m15", 60: "h1", 240: "h4", 1440: "d" };

// The moment the tests replay, and the trade the ALGO fixture produces at that moment.
const ASOF = Date.UTC(2026, 8, 19, 8, 31);
const ALGO_TRADE = { coin: "ALGO", entry: 0.09711, stop: 0.09557, target: 0.101052, key: "ALGO|" }; // 2.5R after the round-trip fee (engine 2026-09-24-b)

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
  // The interface tests run on the saved ALGO day, which holds a killzone sweep setup (the live style until engine 2026-09-25-a).
  // They test the lists, the panel, the chart and the dialogs, not the rule, so their server approves the sweep style, the same way
  // the trader's approval file works. Tests of the killzone system itself pass NEXUS_E2E_SYSTEM: "1" and run the live default.
  if (!(env && env.NEXUS_E2E_SYSTEM === "1")) fs.writeFileSync(path.join(dir, "approved-settings.json"), JSON.stringify({ options: {}, styles: ["killzone-sweep"], at: "2026-09-25T00:00:00Z", from: "e2e: the interface tests run the sweep fixture day" }));
  const proc = spawn(process.env.PYTHON || "python", [path.join(COCKPIT, "server", "server.py"), String(port)], {
    // No candle warmer: a test server never reaches the real Kraken and never holds a database file open in its temp folder.
    cwd: COCKPIT, env: { ...process.env, NEXUS_JOURNAL_DIR: dir, NEXUS_DEV_RELOAD: "0", NEXUS_WARM: "0", NEXUS_HISTORY: "0", NEXUS_BACKTEST_SERVER: "0", NEXUS_AI_REVIEW: "0", ...env }, stdio: "ignore", windowsHide: true,
  });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(url + "/api/journal")).ok) break; } catch (e) { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  const stop = async () => {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
    else proc.kill();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); // Windows releases the files a moment after the process ends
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
  // The server's candle store (/api/candles) answers from the same saved candles, for ALGO only.
  const TF_KEY = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" };
  await page.route(/\/api\/candles\?/, async (route) => {
    const u = new URL(route.request().url()), key = TF_KEY[u.searchParams.get("tf")];
    const from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to"));
    if (u.searchParams.get("coin") !== "ALGO" || !key) return route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: "bad_request", message: "Unknown coin." }) });
    // Like the real store: only candles that closed by the end of the range. The saved file holds the final value of every candle, so
    // the one forming at the replayed moment is never sent (it would show the future).
    const ms = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 }[key];
    const candles = ALGO[key].filter((b) => b.time >= from && b.time + ms <= to).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume || 0]);
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "ALGO", tf: u.searchParams.get("tf"), candles, forming: null, complete: true, gone: false, missing: false, closedOnly: true }) });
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

// A small, fixed trust model, so Enter now's evidence and expected R never depend on whatever a real `--write-ranking` run last
// left on disk (cockpit/web/ranking-model.json is not checked in: running the backtest locally regenerates it, and it must
// never make a test pass or fail by accident). "all" and killzone-sweep|A+|London cover the classic ALGO fixture; the rest give
// every FACTORS id in ranking.js a bucket so a test can add its own trades and still see a real, non-zero expected R.
const FIXTURE_RANKING_MODEL = {
  version: 2,
  cuts: { er4h: [0.13, 0.31], volRank: [0.33, 0.65] },
  buckets: {
    all: [400, 40],
    "setup=killzone-sweep|A+": [120, 18], "setup=killzone-system|A+": [280, 22],
    "killzone=London": [120, 18], "killzone=NYAM": [140, 12], "killzone=NYPM": [140, 10],
    "coin=ALGO": [40, 6], "coinkz=ALGO|London": [15, 3],
    "h4int=with": [200, 30], "h4int=against": [200, 10],
    "trend4h=clean": [130, 24], "trend4h=mixed": [140, 10], "trend4h=choppy": [130, 6],
    "vol=calm": [130, 10], "vol=normal": [140, 14], "vol=wild": [130, 16],
    "htf=3": [80, 14], "htf=2": [160, 18], "htf=1": [160, 8],
  },
  // killzone-sweep|A+|London (the classic ALGO fixture's setup) is a retired style: a real trust model never keeps building its
  // sample, so a small main count below EVIDENCE_MIN.main (30, ranking.js) reads as "insufficient" here too, same as the real
  // model. That still gives progress.spec.js and ai-post-review.spec.js a real sample and expected R to show (evidenceHtml
  // blanks both only when the sample is exactly 0), while ai-review.spec.js's AI take alert gate (aiAlertAllowed) needs exactly
  // this: "insufficient" is neither "supported" nor "mixed", so it fails closed, as the real model does for a retired style.
  evidence: {
    "killzone-sweep|A+|London": { main: [5, 0.5], hold: [0, 0], recent: [0, 0] },
    "killzone-system|A+|NYAM": { main: [140, 12], hold: [100, 8], recent: [20, 3] },
    "killzone-system|A+|NYPM": { main: [140, 10], hold: [100, 7], recent: [20, 2] },
  },
  evidenceDays: { main: 365, hold: 365, recent: 90 },
  generatedAt: "2026-09-01T00:00:00.000Z", days: 365, engineVersion: "fixture", trades: 400,
};
async function installRankingModel(page) {
  await page.route(/\/ranking-model\.json/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(FIXTURE_RANKING_MODEL) }));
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
  // A closed seed reached its take profit an hour after its entry, like a real settled trade.
  if (status === "closed") await post({ id, status: "closed", outcome: "win", rMultiple: 2.52, dollarResult: 126, exitKind: "target", exitPrice: (over.target || base.target), resolvedTime: (over.time || base.time) + 3600000, exitNote: "seed exit", followedRules: true, exitScreenshot: over.exitScreenshot || null });
  return id;
}
const journalEntries = async (app) => (await (await fetch(app.url + "/api/journal")).json()).entries;

const test = base.extend({
  tvMock: ["1", { option: true }],
  serverEnv: [{}, { option: true }], // extra server settings for one test, for example the AI opinion with the fake Claude
  app: async ({ tvMock, serverEnv }, use) => { const s = await startServer({ NEXUS_TV_BRIDGE_MOCK: tvMock, ...serverEnv }); await use(s); await s.stop(); },
  baseURL: async ({ app }, use) => { await use(app.url); },
  // Every page gets the fake Kraken REST and WebSocket, so a test never reaches the real Kraken.
  page: async ({ page }, use) => { await installKraken(page); await installRankingModel(page); page.socketCtl = await installSocket(page); await use(page); },
  socket: async ({ page }, use) => { await use(page.socketCtl); },
});

// Open the app at the replayed moment, scanning only ALGO. hash is for example "#view=history".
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

module.exports = { test, expect, installKraken, seedTrade, journalEntries, openApp, startScan, expectNoViolations, hasHorizontalOverflow, installSocket, ASOF, ALGO_TRADE, ALGO, ROOT, COCKPIT };
