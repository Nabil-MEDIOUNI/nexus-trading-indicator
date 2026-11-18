#!/usr/bin/env node
// Measures the Chart tab on the REAL server and the real Kraken history (no mocks): time from navigation to the first drawn candles,
// and from a click on a timeframe or coin to the new candles on screen. Targets: open under 1 s, switch under 0.3 s.
//   node cockpit/tools/chart-speed.js [--coin JTO] [--port 8131] [--rounds 5]
const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { flag, run } = require("./cli-flags.js");

const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const r0 = (x) => Math.round(x);

async function main() {
  const argv = process.argv.slice(2);
  const coin = flag(argv, "--coin", "JTO"), port = Number(flag(argv, "--port", 8131)), rounds = Number(flag(argv, "--rounds", 5));
  const cockpit = path.resolve(__dirname, "..");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-speed-"));
  // the lists need trades: a copy of the reviews folder's trades and trades (read only here, NEXUS_WARM=0)
  try { fs.mkdirSync(path.join(dir, "reviews")); for (const f of ["backtest-trades.json", "trades.json"]) fs.copyFileSync(path.join(cockpit, "data", "reviews", f), path.join(dir, "reviews", f)); } catch (e) { /* an empty review: the lists stay empty */ }
  const proc = spawn(process.env.PYTHON || "python", [path.join(cockpit, "server", "server.py"), String(port)], {
    cwd: cockpit, env: { ...process.env, NEXUS_JOURNAL_DIR: dir, NEXUS_DEV_RELOAD: "0", NEXUS_WARM: "0" }, stdio: "ignore", windowsHide: true,
  });
  const url = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; i < 100; i++) { try { if ((await fetch(url + "/api/journal")).ok) break; } catch (e) { /* not up */ } await new Promise((r) => setTimeout(r, 100)); }
    const { chromium } = require("@playwright/test");
    const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "msedge" }).catch(() => chromium.launch());
    const page = await (await browser.newContext({ viewport: { width: 1400, height: 800 } })).newPage();
    const ready = (tf, c) => page.waitForFunction(([t, k]) => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.tf === t && ChartView.chart.coin === k && ChartView.chart.bars.length > 50, [tf, c], { timeout: 20000 });
    const opens = [], tfs = {}, coins = [];
    await page.addInitScript((c) => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: c, tf: "15m" })); } catch (e) { /* ignore */ } }, coin);
    for (let i = 0; i < rounds; i++) {
      await page.goto("about:blank"); const t0 = Date.now();
      await page.goto(url + "/#tab=chart", { waitUntil: "commit" });
      await ready("15m", coin);
      opens.push(Date.now() - t0);
    }
    for (const tf of ["5m", "1h", "4h", "1d", "1w", "1m", "15m"]) {
      tfs[tf] = [];
      for (let i = 0; i < rounds; i++) {
        await page.locator(`#cvTfs [data-tf="${tf === "15m" ? "5m" : "15m"}"]`).click(); await ready(tf === "15m" ? "5m" : "15m", coin);
        const t0 = Date.now();
        await page.locator(`#cvTfs [data-tf="${tf}"]`).click(); await ready(tf, coin);
        tfs[tf].push(Date.now() - t0);
      }
    }
    for (const c of ["BTC", "ETH", "SOL", coin]) {
      const t0 = Date.now();
      await page.selectOption("#cvCoin", c); await ready("15m", c);
      coins.push([c, Date.now() - t0]);
    }
    // the trader: "changing coins, changing pages, changing timeframes, opening a trade, the replay, everything
    // should be faster": the desk's pages, a trade opened from each list, and a replay step, measured on the same server
    const pages = {}, pageOf = { Live: "/", Forward: "/forward", Backtest: "/backtest", Reviews: "/reviews", Chart: "/chart", Statistics: "/statistics" };
    const settled = (sel) => page.waitForFunction((q) => { const el = document.querySelector(q); return el && el.offsetParent !== null; }, sel, { timeout: 20000 });
    const marks = { Live: "#dayTable", Forward: "#reviewItems", Backtest: "#reviewItems", Reviews: "#reviewItems", Chart: "#cvChart", Statistics: "#statisticsTab" };
    for (const [name, href] of Object.entries(pageOf)) {
      pages[name] = [];
      for (let i = 0; i < rounds; i++) {
        await page.goto(url + (name === "Chart" ? "/" : "/chart")); await settled(name === "Chart" ? "#dayTable" : "#cvChart");
        const t0 = Date.now();
        await page.goto(url + href); await settled(marks[name]);
        pages[name].push(Date.now() - t0);
      }
    }
    const trades = {};
    for (const name of ["Forward", "Backtest"]) {
      trades[name] = [];
      await page.goto(url + pageOf[name]); await settled("#reviewItems");
      await page.waitForSelector("#reviewItems button[data-trade]", { timeout: 20000 }).catch(() => {}); // the list's first row (an empty review: none)
      const n = await page.locator("#reviewItems button[data-trade]").count();
      for (let i = 0; i < Math.min(rounds, n); i++) {
        const b = page.locator("#reviewItems button[data-trade]").nth(i);
        const id = await b.getAttribute("data-trade");
        const t0 = Date.now();
        await b.click();
        await page.waitForFunction((x) => typeof ChartView !== "undefined" && ChartView.review && ChartView.review.t.id === x && ChartView.chart && ChartView.chart.state.ready, id, { timeout: 30000 });
        trades[name].push(Date.now() - t0);
      }
    }
    const steps = [];
    if (await page.locator("#rpStep").isVisible()) {
      await page.locator("#rpEntry").click(); await page.waitForTimeout(500);
      for (let i = 0; i < rounds * 4; i++) {
        const m0 = await page.evaluate(() => ChartView.chart.replay.state().moment);
        const t0 = Date.now();
        await page.locator("#rpStep").click();
        await page.waitForFunction((m) => ChartView.chart.replay.state().moment !== m, m0, { timeout: 10000 });
        steps.push(Date.now() - t0);
      }
    }
    await browser.close();
    console.log(`open (median of ${rounds}): ${r0(median(opens))} ms  all: ${opens.map(r0).join(", ")}`);
    for (const [name, ms] of Object.entries(pages)) console.log(`page ${name}: median ${r0(median(ms))} ms, worst ${r0(Math.max(...ms))} ms`);
    for (const [name, ms] of Object.entries(trades)) if (ms.length) console.log(`trade opened from ${name}: median ${r0(median(ms))} ms, worst ${r0(Math.max(...ms))} ms`);
    if (steps.length) console.log(`replay step: median ${r0(median(steps))} ms, worst ${r0(Math.max(...steps))} ms`);
    for (const tf of Object.keys(tfs)) console.log(`switch to ${tf}: median ${r0(median(tfs[tf]))} ms, worst ${r0(Math.max(...tfs[tf]))} ms`);
    console.log("coin switch: " + coins.map(([c, ms]) => `${c} ${r0(ms)} ms`).join(", "));
  } finally {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore" }); else proc.kill();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

run(main);
