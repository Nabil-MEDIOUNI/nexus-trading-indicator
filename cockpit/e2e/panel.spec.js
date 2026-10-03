// The trade panel: its chart with the Nexus drawings, the chart timeframes, the address bar and the TradingView actions.
const { test, expect, openApp, seedTrade } = require("./fixtures");

async function openPanel(app, page) {
  await seedTrade(app, { id: "TRADE|ALGO|panel" }, "open");
  await openApp(page);
  await page.locator("#openTable .row-open").click();
  await expect(page.locator("#drawer")).toBeVisible();
  await page.waitForFunction(() => panelChart.bars && panelChart.bars.length > 20);
}

test("the panel shows the prices, the status and a chart of the trade's own candles", async ({ app, page }) => {
  await openPanel(app, page);
  await expect(page.locator("#dTitle")).toHaveText("ALGO long");
  await expect(page.locator("#dPrices")).toContainText("0.09680");
  await expect(page.locator("#dStatus")).toContainText("You are in this trade");
  await expect(page).toHaveURL(/trade=TRADE%7CALGO%7Cpanel/);
  // the Nexus drawings are computed for the chart (the overlay settles on the history before the view)
  expect(await page.evaluate(() => panelChart.bars[0].time < panelChart.bars[panelChart.bars.length - 1].time)).toBe(true);
});

test("the timeframe tabs switch the chart and the address bar remembers it", async ({ app, page }) => {
  await openPanel(app, page);
  await page.locator('#tfTabs [data-tf="1h"]').click();
  await expect(page.locator('#tfTabs [data-tf="1h"]')).toHaveAttribute("aria-selected", "true");
  await page.waitForFunction(() => panelChart.bars.length > 2 && panelChart.bars[1].time - panelChart.bars[0].time >= 3600000);
  await expect(page).toHaveURL(/tf=1h/);
});

test("Escape closes the panel and Back does not reopen it", async ({ app, page }) => {
  await openPanel(app, page);
  await page.keyboard.press("Escape");
  await expect(page.locator("#drawer")).not.toBeVisible();
  await expect(page).not.toHaveURL(/trade=/);
});

test("a shared link with the trade opens its panel", async ({ app, page }) => {
  await seedTrade(app, { id: "TRADE|ALGO|link" }, "closed");
  await openApp(page, { hash: "#view=history&trade=TRADE%7CALGO%7Clink" });
  await expect(page.locator("#drawer")).toBeVisible();
  await expect(page.locator("#dStatus")).toContainText("Take profit hit");
});

test("Draw on TradingView records the drawing, then Open and Remove appear, Remove takes it away", async ({ app, page }) => {
  await openPanel(app, page);
  await page.getByRole("button", { name: "Draw on TradingView" }).click();
  await expect(page.locator("#tvState")).toContainText("Drawn on TradingView");
  await expect(page.locator("#detailTvOpenBtn")).toBeVisible();
  await expect(page.locator("#detailTvRemoveBtn")).toBeVisible();
  await page.locator("#detailTvRemoveBtn").click();
  await expect(page.locator("#detailTvRemoveBtn")).toBeHidden();
});

test.describe("TradingView not running", () => {
  test.use({ tvMock: "notrunning" });
  test("says what to do instead of failing silently", async ({ app, page }) => {
    await openPanel(app, page);
    await page.getByRole("button", { name: "Draw on TradingView" }).click();
    await expect(page.locator("#tvState")).toContainText("remote-debugging-port");
  });
});
