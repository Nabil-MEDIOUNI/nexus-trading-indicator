#!/usr/bin/env node
// Measures the page on a scratch server with a 500 entry journal: first load, tab switches, list render, chart redraw, a scan tick and
// the delay from a live Kraken candle message to the chart being redrawn. Uses the real Kraken feed and Edge or Chrome through Playwright.
//   node cockpit/tools/perf-profile.js [--entries 500] [--seconds 40] [--port 8125]
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { flag, run } = require("./cli-flags.js");

const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const p95 = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.95))] : null; };
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

function seedJournal(dir, n) {
  const coins = ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"];
  const now = Date.now(), list = [];
  for (let i = 0; i < n; i++) {
    const coin = coins[i % coins.length], dir = i % 2 ? 1 : -1, entry = 100 + (i % 17), risk = 1 + (i % 3) * 0.2, t = now - (i + 3) * 3600000 * 1.7;
    list.push({
      id: `${coin}|perf-${i}`, coin, tf: i % 3 ? "5m" : "15m", time: t, sess: ["London", "NYAM", "NYPM"][i % 3], pattern: i % 2 ? "Killzone sweep + CHoCH" : "Broken level retest", dir, grade: i % 4 ? "A" : "A+",
      entry, stop: dir === 1 ? entry - risk : entry + risk, target: dir === 1 ? entry + risk * 1.5 : entry - risk * 1.5, rewardR: 1.5, riskUsd: 25, status: "closed", source: "auto", outcome: i % 5 ? "loss" : "win", rMultiple: i % 5 ? -1.1 : 1.4, dollarResult: i % 5 ? -27 : 34,
      snapshot: { style: "x", sweepTime: t, entryTime: t, confluences: ["1H swing agrees", "4H swing agrees", "Daily swing agrees"], zone: { kind: "sweep", lo: entry - risk, hi: entry - risk / 2, formedTime: t - 600000 } }, openedAt: t / 1000, closedAt: t / 1000 + 3600,
    });
  }
  fs.writeFileSync(path.join(dir, "journal.json"), JSON.stringify(list));
}

async function main() {
  const argv = process.argv.slice(2);
  const entries = flag(argv, "entries", 500, { type: "int", min: 1, max: 5000 }), seconds = flag(argv, "seconds", 40, { type: "int", min: 10, max: 300 }), port = flag(argv, "port", 8125, { type: "int", min: 1024, max: 65000 });
  const { chromium } = require(path.join(__dirname, "..", "..", "node_modules", "@playwright", "test"));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-perf-"));
  seedJournal(dir, entries);
  const server = spawn("python", [path.join(__dirname, "..", "server", "server.py"), String(port)], { env: { ...process.env, NEXUS_JOURNAL_DIR: dir, NEXUS_DEV_RELOAD: "0", NEXUS_WARM: "0" }, stdio: "ignore" });
  const stop = () => { try { server.kill(); } catch (e) { /* gone */ } };
  process.on("exit", stop);
  await new Promise((r) => setTimeout(r, 2500));
  const browser = await chromium.launch({ channel: "msedge" });
  const out = {};
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(() => {
      window.__long = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push({ t: Math.round(e.startTime), d: Math.round(e.duration) }); }).observe({ type: "longtask", buffered: true }); } catch (e) { /* not supported */ }
      window.__wsAt = []; const RealWS = window.WebSocket;
      window.WebSocket = class extends RealWS { constructor(u, p) { super(u, p); this.addEventListener("message", (ev) => { if (typeof ev.data === "string" && ev.data.includes("\"channel\":\"ohlc\"")) window.__wsAt.push(performance.now()); }); } };
    });
    await page.goto(`http://localhost:${port}/?r=${Date.now()}#view=history`);
    await page.waitForFunction(() => typeof journalById !== "undefined" && Object.keys(journalById).length > 0 && document.querySelector("#historyTable tbody tr[data-k]"), null, { timeout: 30000 });
    await page.waitForTimeout(1500);
    out.load = await page.evaluate(() => {
      const n = performance.getEntriesByType("navigation")[0], long = window.__long;
      return { dcl: Math.round(n.domContentLoadedEventEnd), fcp: Math.round((performance.getEntriesByName("first-contentful-paint")[0] || {}).startTime || 0), longTasks: long.length, longTaskMs: long.reduce((a, b) => a + b.d, 0), journal: Object.keys(journalById).length, rows: document.querySelectorAll("#historyTable tbody tr[data-k]").length };
    });

    // interaction cost: click to the next painted frame, and the synchronous cost of one list render
    const switches = [], byId = {};
    for (let i = 0; i < 4; i++) {
      for (const id of ["#tab-enter", "#tab-open", "#tab-history", "#tabBacktestBtn", "#tabLiveBtn"]) {
        // the click happens inside the page, so the time is the page's own (Playwright's click adds its own waiting)
        const ms = await page.evaluate((sel) => new Promise((resolve) => { const a = performance.now(); document.querySelector(sel).click(); requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - a))); }), id);
        switches.push(ms); (byId[id] = byId[id] || []).push(ms);
      }
    }
    out.tabSwitchMs = { median: r1(median(switches)), p95: r1(p95(switches)), byTarget: Object.fromEntries(Object.entries(byId).map(([k, v]) => [k, r1(median(v))])) };
    await page.click("#tab-history");
    out.renderListMs = await page.evaluate(() => { const t = []; for (let i = 0; i < 25; i++) { const a = performance.now(); renderList(); t.push(performance.now() - a); } t.sort((x, y) => x - y); return { median: Math.round(t[12] * 10) / 10, max: Math.round(t[24] * 10) / 10 }; });
    out.renderBreakdownMs = await page.evaluate(() => {
      const time = (fn) => { const t = []; for (let i = 0; i < 15; i++) { const a = performance.now(); fn(); t.push(performance.now() - a); } t.sort((x, y) => x - y); return Math.round(t[7] * 10) / 10; };
      const now = Date.now(); let rows = [];
      let C = null;
      return { classify: time(() => { classified = null; C = classify(now); rows = historyRows(C.history); }), tradeTags: time(() => refreshTradeTags(C)), totals: time(() => totalsHtml(liveView, rows, now)), sort: time(() => sortRowsFor(rows, sortByView[liveView])), table: time(() => tables[liveView].render(sortRowsFor(rows, sortByView[liveView]).slice(0, 50), { view: liveView, sort: sortByView[liveView], now })), statusOnly: time(() => rows.forEach((r) => statusOf(r, journalById[r.key], now))) };
    });
    out.sortMs = await page.evaluate(() => { const t = []; for (let i = 0; i < 10; i++) { const a = performance.now(); sortBy("coin"); t.push(performance.now() - a); } return Math.round((t.reduce((x, y) => x + y, 0) / t.length) * 10) / 10; });

    // the chart: open a trade, redraw it, and wait for live candle messages
    await page.locator("#historyTable .row-open").first().click();
    await page.waitForFunction(() => chart.view && chart.lay, null, { timeout: 30000 });
    await page.locator('#tfTabs [data-tf="5m"]').click();
    await page.waitForFunction(() => chart.tf === "5m" && chart.lay, null, { timeout: 30000 });
    out.chartDrawMs = await page.evaluate(() => { const t = []; for (let i = 0; i < 30; i++) { const a = performance.now(); chart.draw(); t.push(performance.now() - a); } t.sort((x, y) => x - y); return { median: Math.round(t[15] * 10) / 10, max: Math.round(t[29] * 10) / 10, bars: chart.bars.length }; });
    await page.evaluate(() => {
      window.__lat = []; const draw = chart.draw.bind(chart);
      chart.draw = function () { draw(); if (window.__wsAt.length) { const at = window.__wsAt.pop(); window.__wsAt.length = 0; window.__lat.push(performance.now() - at); } };
    });
    await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await page.waitForTimeout(seconds * 1000 / 2);
    out.wsToCanvasMs = await page.evaluate(() => { const l = window.__lat.slice().sort((a, b) => a - b); return { messages: l.length, median: l.length ? Math.round(l[Math.floor(l.length / 2)] * 10) / 10 : null, max: l.length ? Math.round(l[l.length - 1] * 10) / 10 : null }; });
    await page.keyboard.press("Escape");

    // a scan tick: start the scan and watch the main thread
    const before = await page.evaluate(() => window.__long.length);
    await page.evaluate(() => { window.__ticks0 = window.__stats.ticks; });
    await page.click("#liveToggleBtn");
    await page.waitForFunction(() => window.__stats.ticks > window.__ticks0, null, { timeout: 90000 });
    await page.waitForTimeout(seconds * 1000 / 2);
    out.scan = await page.evaluate((b) => { const long = window.__long.slice(b); return { ticks: window.__stats.ticks - window.__ticks0, firstScanMs: window.__stats.firstScanMs, lastTickMs: window.__stats.lastTickMs, longTasks: long.length, longestMs: long.reduce((m, x) => Math.max(m, x.d), 0), totalLongMs: long.reduce((a, x) => a + x.d, 0) }; }, before);
  } finally {
    await browser.close();
    stop();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* temp folder */ }
  }
  console.log(JSON.stringify(out, null, 2));
}

if (require.main === module) run(main, { name: "perf_profile" });
