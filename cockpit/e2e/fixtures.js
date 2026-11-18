// Shared helpers for the end-to-end tests.
//  - app: a fresh Python server per test with its own temporary journal folder (the real journal is never touched). The
//    server of a worker's next test is started while the test before it runs (serverPool)
//  - the page answers /api/kraken from saved candles (cockpit/tests/fixtures) and never reaches the real Kraken
//  - a quiet fake Kraken WebSocket is installed on every page, tests can drive it with the socket fixture
//  - openApp() replays 2026-09-19 08:31 UTC on the saved ALGO candles
const { test: base, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");
const { spawn } = require("child_process");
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

// One test server: a Python server on a free port with its own temporary journal folder. It is returned at once, `ready`
// resolves when it answers. `stop` ends the process and resolves when it is gone, the folder is removed after that in the
// background (`gone` resolves when it is).
function launchServer(env) {
  const s = { env, key: JSON.stringify(Object.entries(env).sort()), url: null, dir: null, gone: Promise.resolve() };
  let proc = null, stopping = null;
  s.ready = (async () => {
    const port = await freePort();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-e2e-"));
    // Live's Closes today reads the backtest's holds (server/trade_watch.py): 60 trades of 10 minutes to 10 hours, so the column
    // has a value without found-system.json, which is not in git
    const holds = Array.from({ length: 60 }, (_, i) => ({ setup: "Holds fixture, 5m entry", entry: 1, stop: 0.99, orderAt: ASOF, result: { at: ASOF + (i + 1) * 10 * 60000 } }));
    fs.writeFileSync(path.join(dir, "holds.json"), JSON.stringify(holds));
    proc = spawn(process.env.PYTHON || "python", [path.join(COCKPIT, "server", "server.py"), String(port)], {
      // No candle warmer: a test server never reaches the real Kraken and never holds a database file open in its temp folder.
      cwd: COCKPIT, env: { ...process.env, NEXUS_JOURNAL_DIR: dir, NEXUS_DEV_RELOAD: "0", NEXUS_WARM: "0", NEXUS_HISTORY: "0", NEXUS_SETUPS_FILE: path.join(dir, "setups.json"), NEXUS_HOLDS: path.join(dir, "holds.json"), ...env }, stdio: "ignore", windowsHide: true,
    });
    // written down, so the next run stops it if this run is stopped before its clean up (global-setup.js)
    try { fs.mkdirSync(path.join(__dirname, ".tmp"), { recursive: true }); fs.appendFileSync(path.join(__dirname, ".tmp", "servers.txt"), `${proc.pid} ${port}\n`); } catch (e) { /* the list is a help, never a failure */ }
    s.url = `http://127.0.0.1:${port}`; s.dir = dir;
    for (let i = 0; i < 600 && !stopping; i++) {
      try { if ((await fetch(s.url + "/api/journal")).ok) break; } catch (e) { /* not up yet */ }
      await new Promise((r) => setTimeout(r, 25));
    }
    return s;
  })();
  s.stop = () => {
    if (stopping) return stopping;
    let started; const launched = new Promise((r) => { started = r; });
    stopping = launched.then(async () => {
      if (!proc) return;
      // the whole tree, without holding the worker: the next test goes on while Windows ends the process
      if (process.platform === "win32") await new Promise((r) => { const k = spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }); k.on("exit", r); k.on("error", r); });
      else proc.kill();
    });
    // Windows releases the files a moment after the process ends; a folder it still holds is left in the temp folder (a test
    // never fails on its own clean-up: 2026-10-05, EPERM once in a full run)
    s.gone = stopping.then(() => (s.dir ? fs.promises.rm(s.dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }) : null)).catch((e) => { if (e.code !== "EPERM" && e.code !== "EBUSY" && e.code !== "ENOTEMPTY") throw e; });
    s.ready.then(started, started); // a server stopped while it starts is ended once its process is there
    return stopping;
  };
  return s;
}

// A worker's servers. Every test still gets its own fresh process on its own fresh folder, so the tests share nothing. The
// server of the next test is started while this test runs (Python needs about 0.6 s to start, 327 times in a full run): a test
// takes the spare one when it was started with the settings the test asks for, else the spare is stopped and its own is
// started. A stopped server's folder is removed in the background, the worker waits for all of them when it ends.
function serverPool() {
  let spare = null;
  const stops = new Set();
  const stop = (s) => { const p = s.stop().then(() => s.gone).catch(() => {}); stops.add(p); p.then(() => stops.delete(p)); return p; };
  return {
    async take(env) {
      let s = spare; spare = null;
      const key = JSON.stringify(Object.entries(env).sort());
      if (s && s.key !== key) { stop(s); s = null; }
      if (!s) s = launchServer(env);
      spare = launchServer(env); // the next test of this worker most often asks for the same settings
      await s.ready;
      return s;
    },
    release: stop,
    async close() { if (spare) stop(spare); spare = null; await Promise.all([...stops]); },
  };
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
    // the saved candles hold no 1m: the store answers 1m as stored and empty, every minute known without a trade (2026-10-31: a
    // failed read is a hole now, never "price was not there", so the fixture says what it holds instead of failing)
    if (u.searchParams.get("coin") === "ALGO" && u.searchParams.get("tf") === "1m") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "ALGO", tf: "1m", candles: [], forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
    if (u.searchParams.get("coin") !== "ALGO" || !key) return route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: "bad_request", message: "Unknown coin." }) });
    // Like the real store: only candles that closed by the end of the range. The saved file holds the final value of every candle, so
    // the one forming at the replayed moment is never sent (it would show the future).
    const ms = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 }[key];
    const candles = ALGO[key].filter((b) => b.time >= from && b.time + ms <= to).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume || 0]);
    // page.upstreamDown (a test sets it): the server could not reach Kraken, the stored candles come back marked missing
    const down = page.upstreamDown && !u.searchParams.has("fetch") ? { missing: true, complete: false, upstreamError: page.upstreamDown } : {};
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(Object.assign({ coin: "ALGO", tf: u.searchParams.get("tf"), candles, forming: null, complete: true, gone: false, missing: false, closedOnly: true }, down)) });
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
      // Kraken takes several symbols in one message and answers each one (2026-11-15: the watchlist asks for 73 at once)
      const each = (msg.params && msg.params.symbol) || [];
      if (msg.method === "subscribe") for (const symbol of each) {
        ws._subs.push(Object.assign({}, msg.params, { symbol: [symbol] }));
        ws.send(JSON.stringify({ method: "subscribe", success: true, result: { channel: msg.params.channel, symbol, interval: msg.params.interval, snapshot: true }, req_id: msg.req_id }));
      }
      if (msg.method === "unsubscribe") ws._subs = ws._subs.filter((s) => !(s.channel === msg.params.channel && each.includes(s.symbol[0]) && s.interval === msg.params.interval));
    });
  });
  // Kraken's futures socket (gold, oil, the Nasdaq 100: web/price-feed.js): acknowledged, never the real network
  ctl.futures = [];
  await page.routeWebSocket(/futures\.kraken\.com/, (ws) => {
    ws.onMessage((raw) => {
      let msg; try { msg = JSON.parse(String(raw)); } catch (e) { return; }
      ctl.futures.push(msg);
      if (msg.event === "subscribe") ws.send(JSON.stringify({ event: "subscribed", feed: msg.feed, product_ids: msg.product_ids }));
    });
    ctl.futuresEmit = (payload) => { try { ws.send(JSON.stringify(payload)); } catch (e) { /* closed */ } };
  });
  ctl.emit = (payload) => [...open].forEach((ws) => { try { ws.send(JSON.stringify(payload)); } catch (e) { /* closed */ } });
  ctl.ohlc = (symbol, interval, c, type) => ctl.emit({ channel: "ohlc", type: type || "update", data: [{
    symbol, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 1, vwap: c.close, trades: 3,
    interval_begin: new Date(c.time).toISOString().replace("Z", "000000Z"), interval, timestamp: new Date(c.time + 1000).toISOString(),
  }] });
  ctl.close = () => [...open].forEach((ws) => { try { ws.close(); } catch (e) { /* already closed */ } });
  return ctl;
}

// A trade logged by hand, made through the real API of the temporary server. status: "open" (in Open) or "closed" (in History).
async function seedTrade(app, over = {}, status = "closed") {
  const id = over.id || "TRADE|ALGO|seed-" + Math.random().toString(36).slice(2, 8);
  const base = { id, status: "open", source: "manual", coin: "ALGO", tf: "5m", time: ASOF - 3 * 3600000, sess: "London", dir: 1, entry: 0.0968, stop: 0.09559, target: 0.09985, rewardR: 2.52, entryNote: "seed entry" };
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
  serverEnv: [{}, { option: true }], // extra server settings for one test
  servers: [async ({}, use) => { const pool = serverPool(); await use(pool); await pool.close(); }, { scope: "worker" }], // eslint-disable-line no-empty-pattern
  app: async ({ tvMock, serverEnv, servers }, use) => { const s = await servers.take({ NEXUS_TV_BRIDGE_MOCK: tvMock, ...serverEnv }); await use(s); servers.release(s); },
  baseURL: async ({ app }, use) => { await use(app.url); },
  // Every page gets the fake Kraken REST and WebSocket, so a test never reaches the real Kraken.
  // Live's Forming section is shut by default; the tests that work its rows open it (one test checks the default)
  page: async ({ page }, use) => { await page.addInitScript(() => { try { if (!sessionStorage.getItem("nx-default-forming")) localStorage.setItem("nexus-day-forming", "open"); } catch (e) { /* storage blocked */ } }); await installKraken(page); page.socketCtl = await installSocket(page); await use(page); },
  socket: async ({ page }, use) => { await use(page.socketCtl); },
});

// Open the app at the replayed moment, on the Journal unless the hash names a tab. hash is for example "#view=history".
async function openApp(page, { hash = "", asof = ASOF } = {}) {
  const h = hash.includes("tab=") ? hash : "#tab=journal" + (hash ? "&" + hash.slice(1) : "");
  await page.goto(`/?asof=${asof}${h}`);
  await expect(page.locator("h1")).toBeVisible();
}

// Zero axe violations, as one readable list when it fails.
async function expectNoViolations(page, label) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  const list = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(list, `axe violations: ${label}`).toEqual([]);
}

// Page level sideways scrolling: true when the page is wider than the window.
const hasHorizontalOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

module.exports = { test, expect, installKraken, seedTrade, journalEntries, openApp, expectNoViolations, hasHorizontalOverflow, installSocket, ASOF, ALGO_TRADE, ALGO, ROOT, COCKPIT };
