// Every page of a fresh clone while its first load runs (2026-12-09, the trader: a platform that works on a fresh clone, with
// reliable loaders, no blank chart, no page that cannot be reached and no console error). A probe server of the test's own
// (status-helpers.js): half the markets have their candles, the others none, and the first load runs (it holds its lock) in
// its trades step. Each page is opened at its own address. Nothing may throw, log an error or answer an error, the page shows
// its content or its empty state, and the footer says what loads. A chart of a market with no candle at all (no stored
// minute, and Kraken's answer empty too) shows the chart's own empty line and the note of its history, never a blank page.
// The candles are answered in the page with none: nothing reaches Kraken.
const { test, expect } = require("./fixtures");
const S = require("./status-helpers");

const AT = Date.UTC(2026, 11, 13, 20, 10); // Sunday 21:10 in Berlin
const N = S.COINS.length;
const HALF = S.COINS.slice(0, Math.floor(N / 2));
const MISSING = S.COINS.find((c) => !HALF.includes(c));

const PAGES = [
  ["/live", "#liveTab"],
  ["/chart/BTC/1h", "#chartTab"],
  [`/chart/${MISSING}/1h`, "#chartTab"],
  ["/reviews", "#reviewsTab"],
  ["/backtest", "#reviewsTab"],
  ["/forward", "#reviewsTab"],
  ["/accounts", "#accountsTab"],
  ["/statistics", "#statisticsTab"],
  ["/improve", "#improveTab"],
  ["/help", "#helpTab"],
  ["/settings", "#settingsTab"],
];

test("every page while the first load runs: no error, its content or its empty state, and the footer says what loads", async ({ page }) => {
  test.setTimeout(180000);
  const w = S.makeWorld();
  S.writeHistory(w, Object.fromEntries(HALF.map((c) => [c, AT - 2 * 86400000])));
  S.writeSettings(w, { paused: true });
  S.writeFacts(w, {});
  S.writeJob(w, { state: "running", step: "trades", done: HALF.length, current: MISSING, updatedAt: AT, markets: Object.fromEntries(S.COINS.map((c) => [c, { step: "trades", reach: null, done: HALF.includes(c) }])) });
  const release = await S.holdLoadLock(w);
  const probe = await S.startProbe(w, AT);
  const problems = [];
  page.on("pageerror", (e) => problems.push(`throws: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("response", (r) => { if (r.url().startsWith(probe.url) && r.status() >= 400) problems.push(`answer ${r.status()}: ${r.url().slice(probe.url.length)}`); });
  // no candle anywhere: neither stored nor Kraken's
  await page.route(/\/api\/candles\?/, (route) => {
    const u = new URL(route.request().url());
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: u.searchParams.get("coin"), tf: u.searchParams.get("tf"), candles: [], forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
  });
  try {
    for (const [url, main] of PAGES) {
      await test.step(url, async () => {
        const before = problems.length;
        await page.goto(probe.url + url);
        await expect(page.locator(main)).toBeVisible();
        await expect.poll(async () => ((await page.locator(main).innerText()) || "").trim().length, { message: `${url} shows its content` }).toBeGreaterThan(40);
        await expect(page.locator("#deskStatusText")).toHaveText(`Loading the history for the first time: the last weeks, ${HALF.length} of ${N} markets.`, { timeout: 20000 });
        if (url.startsWith("/chart/")) {
          const coin = url.split("/")[2];
          await page.waitForFunction((c) => ChartView.chart.state.ready === `${c}|1h`, coin, { timeout: 15000 });
          await expect(page.locator("#cvStatus")).toHaveText(`No 1h candles for ${coin}.`);
          // never a blank chart: the shared empty state says why
          await expect(page.locator("#cvEmpty .empty-state-title")).toHaveText(`No 1h candles for ${coin} yet`);
          await expect(page.locator("#cvEmpty")).toBeVisible();
          await expect(page.locator("#cvReach")).toHaveText(coin === MISSING ? "No history yet. It is loading." : /^History to .+\. The rest is loading\.$/);
          await expect(page.locator("#cvReach")).toBeVisible();
          // whole, never under the drawing tools on the left
          const reach = await page.locator("#cvReach").boundingBox(), tools = await page.locator("#dtBar").boundingBox();
          if (tools && tools.width) expect(reach.x).toBeGreaterThanOrEqual(tools.x + tools.width);
        }
        await page.waitForTimeout(500);
        expect(problems.slice(before), url).toEqual([]);
      });
    }
  } finally {
    await release();
    await probe.stop();
    S.removeWorld(w);
  }
});
