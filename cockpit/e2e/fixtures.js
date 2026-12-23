// Shared helpers for the end-to-end tests.
//  - app: a fresh Python server per test with its own temporary data folder (the trader's data is never touched). The
//    server of a worker's next test is started while the test before it runs (serverPool)
//  - the page answers /api/candles from saved candles (cockpit/tests/fixtures) and never reaches the real Kraken
//  - a quiet fake Kraken WebSocket is installed on every page, tests can drive it with the socket fixture
//  - openApp() replays 2026-09-19 08:31 UTC on the saved ALGO candles
const { test: base, expect } = require("@playwright/test");
const { AxeBuilder } = require("@axe-core/playwright");
const { spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");

const COCKPIT = path.resolve(__dirname, "..");
const ROOT = path.dirname(COCKPIT);
const ALGO = JSON.parse(fs.readFileSync(path.join(COCKPIT, "tests", "fixtures", "kraken-algo-2026-09-19.json"), "utf8"));

// The moment the tests replay, and the trade the ALGO fixture produces at that moment.
const ASOF = Date.UTC(2026, 8, 19, 8, 31);
const ALGO_TRADE = { coin: "ALGO", entry: 0.09711, stop: 0.09557, target: 0.101052, key: "ALGO|" }; // a long on the saved ALGO candles

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

// One test server: a Python server on a free port with its own temporary data folder. It is returned at once, `ready`
// resolves when it answers. `stop` ends the process and resolves when it is gone, the folder is removed after that in the
// background (`gone` resolves when it is).
function launchServer(env) {
  const s = { env, key: JSON.stringify(Object.entries(env).sort()), url: null, dir: null, gone: Promise.resolve() };
  let proc = null, stopping = null;
  s.ready = (async () => {
    const port = await freePort();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-e2e-"));
    proc = spawn(process.env.PYTHON || "python", [path.join(COCKPIT, "server", "server.py"), String(port)], {
      // No candle warmer: a test server never reaches the real Kraken and never holds a database file open in its temp folder.
      // No alert leaves it: no Windows notification and no phone push (NEXUS_NOTIFY=0, no topic). No first load starts.
      cwd: COCKPIT, env: { ...process.env, NEXUS_JOURNAL_DIR: dir, NEXUS_DEV_RELOAD: "0", NEXUS_WARM: "0", NEXUS_HISTORY: "0", NEXUS_FIRST_LOAD: "0", NEXUS_JOBS_DIR: path.join(dir, "jobs"), NEXUS_KRAKEN_DB: path.join(dir, "history", "kraken-history.sqlite"), NEXUS_MAP_DB: path.join(dir, "history", "market-map.sqlite"), NEXUS_SETUPS_FILE: path.join(dir, "setups.json"), NEXUS_NOTIFY: "0", NEXUS_NTFY_TOPIC: "", NEXUS_READABLE_INDEX: path.join(dir, "readable-days.sqlite"), NEXUS_SPLIT_FILE: path.join(COCKPIT, "tests", "fixtures", "split-all-study.json"), NEXUS_BACKTEST_PART: "", NEXUS_SIMULATOR: "1", ...env }, stdio: "ignore", windowsHide: true,
    });
    // written down, so the next run stops it if this run is stopped before its clean up (global-setup.js)
    try { fs.mkdirSync(path.join(__dirname, ".tmp"), { recursive: true }); fs.appendFileSync(path.join(__dirname, ".tmp", "servers.txt"), `${proc.pid} ${port}\n`); } catch (e) { /* the list is a help, never a failure */ }
    s.url = `http://127.0.0.1:${port}`; s.dir = dir;
    for (let i = 0; i < 600 && !stopping; i++) {
      try { if ((await fetch(s.url + "/api/version")).ok) break; } catch (e) { /* not up yet */ }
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
      // elsewhere the signal, then its end: a stop that returned at the signal let the next page still reach the server
      // (CI on Linux, 10 December 2026: the offline page test found the app still answering)
      else if (proc.exitCode === null && proc.signalCode === null) await new Promise((r) => { const hard = setTimeout(() => proc.kill("SIGKILL"), 5000); proc.once("exit", () => { clearTimeout(hard); r(); }); proc.kill(); });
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

// The server's candles from the saved ones. Only ALGO has data.
async function installKraken(page) {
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

// docs/simulator.md: a system's pages (Live, Reviews, Backtest, Forward, Accounts, Statistics, Improve) answer only
// under /systems/<id>/. Each test server holds one graduated test system, its id fixed by the key that makes it (the server's
// _id_of), so a test writes a system page's address as `${SYS}/live`. A test of the Simulator's own home opts out
// (test.use({ system: false })).
const SYSTEM_KEY = "e2e-test-system";
function idOfKey(key) {
  let h = BigInt("0x" + crypto.createHash("sha256").update(key, "utf8").digest("hex"));
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 10; i++) { out += abc[Number(h % 36n)]; h /= 36n; }
  return "c_" + out;
}
const SYSTEM_ID = idOfKey(SYSTEM_KEY), SYS = `/systems/${SYSTEM_ID}`;
// a page's address as the tests of before wrote it, in the frame of now: a system page (and "/", which was Live) under the test
// system, any other address as it is
const SYSTEM_PAGE = /^\/(live|forward|backtest|reviews|statistics|improve|accounts|trade|stats|review)(\/|$)/;
function sysUrl(u) {
  const m = String(u).match(/^([^?#]*)(.*)$/), p = m[1], rest = m[2];
  if (p === "/" && !/#tab=/.test(rest)) return `${SYS}/live${rest}`;
  return SYSTEM_PAGE.test(p) ? SYS + p + rest : u;
}
// the test system: made through the API (ready to play at once), then its graduation written into its log the way the course
// will graduate (no route writes it)
async function seedSystem(app) {
  const post = async (p, body, h) => { const r = await fetch(app.url + p, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(`${p}: ${r.status} ${JSON.stringify(j)}`); return j; };
  const c = await post("/api/v1/courses", { name: "Test system", style: "day" }, { "Idempotency-Key": SYSTEM_KEY });
  if (c.id !== SYSTEM_ID) throw new Error(`the test system's id ${c.id} is not ${SYSTEM_ID}`);
  const n = c.version + 1;
  fs.appendFileSync(path.join(app.dir, "simulator", c.id, "events.jsonl"), JSON.stringify({ n, id: `e${n}_seed0000`, type: "course.graduated", v: 1, at: Date.now(), berlin: "2026-11-21T12:00:00+01:00", key: `${SYSTEM_KEY}-graduated`, data: {} }) + String.fromCharCode(10));
}

// The Simulator's readable days for a test server (server/readable_days.py's index, its own file, never the machine's): each
// market given is counted, each date given is a whole readable day.
function seedReadable(app, days) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(path.join(app.dir, "readable-days.sqlite"));
  db.exec("CREATE TABLE IF NOT EXISTS days (coin TEXT NOT NULL, date TEXT NOT NULL, n INTEGER NOT NULL, full INTEGER NOT NULL, wd INTEGER NOT NULL, PRIMARY KEY (coin, date)) WITHOUT ROWID");
  db.exec("CREATE TABLE IF NOT EXISTS upto (coin TEXT PRIMARY KEY, hour INTEGER NOT NULL)");
  db.exec("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
  const day = db.prepare("INSERT OR REPLACE INTO days VALUES (?, ?, 288, 288, ?)"), upto = db.prepare("INSERT OR REPLACE INTO upto VALUES (?, 1)");
  for (const [coin, dates] of Object.entries(days)) {
    upto.run(coin);
    for (const d of dates) day.run(coin, d, (new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7);
  }
  db.close();
}

// A blind day (server/blind_days.py), sealed as the desk seals one. With no shift and a base of 100 its shown times and prices
// are the true ones, so a test can say them. 5 Mar 2024 when not said. blindUrl: its address on the chart
const BLIND_ID = "aaaaaaaaaa";
function seedBlind(app, o = {}) {
  const row = { id: BLIND_ID, coin: "BTC", date: "2024-03-05", shift: 0, base: 100, vol: 100, how: "random", at: 1, ...o };
  fs.mkdirSync(path.join(app.dir, "playground"), { recursive: true });
  fs.appendFileSync(path.join(app.dir, "playground", "sealed.txt"), require("node:zlib").deflateSync(JSON.stringify(row)).toString("base64") + "\n");
  return row.id;
}
const blindUrl = (t = 60, tf = "5m", { id = BLIND_ID, d = "gypic" } = {}) => `/chart/BLIND/${tf}?play=1&b=${id}&d=${d}&t=${t}`;

// A trade of the trader's own in Reviews, Go already said (ready), written as trades.json of the test's server.
function reviewTrade(o) {
  const at = o.entryTime;
  return Object.assign({ source: "mine", name: "", tf: "15m", grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], ready: true, createdAt: at, updatedAt: at, deletedAt: null }, o);
}
function seedReviewTrades(app, trades) {
  fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
  fs.writeFileSync(path.join(app.dir, "reviews", "trades.json"), JSON.stringify(trades.map(reviewTrade)));
}

const test = base.extend({
  serverEnv: [{}, { option: true }], // extra server settings for one test
  servers: [async ({}, use) => { const pool = serverPool(); await use(pool); await pool.close(); }, { scope: "worker" }], // eslint-disable-line no-empty-pattern
  system: [true, { option: true }], // the graduated test system on the server (SYS), false for the Simulator's empty home
  app: async ({ serverEnv, servers, system }, use) => { const s = await servers.take({ ...serverEnv }); if (system) await seedSystem(s); await use(s); servers.release(s); },
  baseURL: async ({ app }, use) => { await use(app.url); },
  // Every page gets the fake Kraken REST and WebSocket, so a test never reaches the real Kraken.
  // Live's Forming section is shut by default; the tests that work its rows open it (one test checks the default)
  page: async ({ page }, use) => { await page.addInitScript(() => { try { if (!sessionStorage.getItem("nx-default-forming")) localStorage.setItem("nexus-day-forming", "open"); } catch (e) { /* storage blocked */ } }); await installKraken(page); page.socketCtl = await installSocket(page); await use(page); },
  socket: async ({ page }, use) => { await use(page.socketCtl); },
});

// Open the app at the replayed moment, on the test system's Live unless the hash names a tab. hash is for example "#tab=chart".
async function openApp(page, { hash = "", asof = ASOF } = {}) {
  await page.goto(hash ? `/?asof=${asof}${hash}` : `${SYS}/live?asof=${asof}`);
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

module.exports = { seedBlind, blindUrl, BLIND_ID, SYS, SYSTEM_ID, seedSystem, sysUrl, seedReadable, test, expect, installKraken, openApp, reviewTrade, seedReviewTrades, expectNoViolations, hasHorizontalOverflow, installSocket, ASOF, ALGO_TRADE, ALGO, ROOT, COCKPIT };
