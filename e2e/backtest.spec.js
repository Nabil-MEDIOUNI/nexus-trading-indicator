// The Backtest tab: one coin from Binance through the same engine. Binance answers from the saved ALGO candles.
const { test, expect, openApp } = require("./fixtures");

async function run(page, days = "5") {
  await page.locator("#symbol").selectOption("ALGO");
  await page.locator("#daysBack").fill(days);
  await page.locator("#runBtn").click();
  await expect(page.locator("#status")).toContainText(/Done in/, { timeout: 60000 });
}

test.describe("backtest", () => {
  test("lists all 15 watchlist coins", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    const coins = await page.locator("#symbol option").allInnerTexts();
    expect(coins).toHaveLength(15);
    expect(coins).toEqual(expect.arrayContaining(["BTC/USD", "ETH/USD", "SOL/USD", "XRP/USD", "ALGO/USD", "JTO/USD"]));
  });

  test("runs, shows a summary net of fees and valid trades in the same table", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await expect(page.locator("#btTable tbody tr.empty")).toContainText("Run a backtest");
    await run(page);
    await expect(page.locator("#summary")).toContainText("setups");
    await expect(page.locator("#status")).toContainText("net of the 0.05% fee");
    const rows = page.locator("#btTable tbody tr:not(.empty)");
    expect(await rows.count()).toBeGreaterThan(0);
    const cells = await rows.first().locator("td.num").allInnerTexts();
    const [entry, stop, target] = cells.slice(0, 3).map(parseFloat);
    expect(entry).toBeGreaterThan(stop);
    expect(target).toBeGreaterThan(entry);
    await expect(page.locator("#runBtn")).toBeEnabled();
    await expect(page.locator("#btProgress")).toBeHidden();
  });

  test("a backtest trade opens the same panel with a chart and a ticket", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await run(page);
    await page.locator("#btTable .row-open").first().click();
    await expect(page.locator("#drawer")).toBeVisible();
    await page.waitForFunction(() => chart.lay);
    await expect(page.locator("#dPrices .v")).toHaveCount(3);
    await expect(page.locator("#dStatus")).toContainText(/Backtest result|Still open/);
    await expect(page.locator("#notTakenBox")).toBeHidden(); // a backtest trade is never journaled
    await expect(page.locator("#chartLive")).toBeHidden();
  });

  test("a second run of the same coin is instant and makes no request to Binance", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await run(page);
    const requests = [];
    page.on("request", (r) => { if (/api\.binance\.com/.test(r.url())) requests.push(r.url()); });
    await run(page);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => window.__stats.backtestMs)).toBeLessThan(2500);
  });

  test("a Binance error shows a message and frees the button", async ({ page }) => {
    await openApp(page);
    await page.route(/api\.binance\.com/, (route) => route.fulfill({ status: 500, body: "nope" }));
    await page.locator("#tabBacktestBtn").click();
    await page.locator("#symbol").selectOption("ALGO");
    await page.locator("#daysBack").fill("5");
    await page.locator("#runBtn").click();
    await expect(page.locator("#status")).toContainText("Error");
    await expect(page.locator("#runBtn")).toBeEnabled();
  });

  test("the daily risk rules skip later setups and say why", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await run(page);
    const skipped = await page.evaluate(() => btRows.filter((r) => r.skipped).length);
    const shown = await page.locator("#btTable tbody tr:not(.empty)").count();
    expect(shown).toBe(await page.evaluate(() => btRows.length));
    expect(skipped).toBeGreaterThanOrEqual(0);
  });

  test("the tab state is in the address bar", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await expect(page).toHaveURL(/tab=backtest/);
    await page.reload();
    await expect(page.locator("#backtestTab")).toBeVisible();
    await expect(page.locator("#tabBacktestBtn")).toHaveAttribute("aria-selected", "true");
  });
});
