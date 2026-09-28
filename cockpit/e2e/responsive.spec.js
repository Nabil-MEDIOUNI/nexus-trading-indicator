// No page-level sideways scrolling, at any width, on any page or dialog. Tables may scroll inside their own container.
const { test, expect, openApp, startScan, seedTrade, hasHorizontalOverflow } = require("./fixtures");

const WIDTHS = [320, 360, 390, 414, 600, 768, 900, 1024, 1180, 1280, 1440, 1920];

for (const width of WIDTHS) {
  test(`no page-level horizontal scroll at ${width}px`, async ({ page, app }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 800 });
    await seedTrade(app, { id: "ALGO|closed-long-name", pattern: "Killzone sweep + CHoCH with a very long style name that keeps going" }, "closed");
    // on another coin, so the ALGO setup is not blocked (one trade per coin)
    await seedTrade(app, { id: "BTC|open", coin: "BTC", time: 1789806600000, entry: 60000, stop: 30000, target: 120000 }, "open");
    const check = async (label) => expect(await hasHorizontalOverflow(page), `${label} at ${width}px`).toBe(false);

    await openApp(page);
    await check("enter now empty");
    await startScan(page);
    await check("enter now with a setup");
    await page.locator("#tab-open").click();
    await check("open");
    await page.locator("#tab-history").click();
    await check("history");
    await page.locator("#historyTable .row-open").first().click();
    await page.waitForFunction(() => chart.lay);
    await check("trade panel");
    await page.locator("#whyBox summary").click();
    await check("trade panel with the explanation");
    await page.locator("#detailEditBtn").click();
    await check("edit dialog");
    await page.keyboard.press("Escape");
    await page.locator("#detailDeleteBtn").click();
    await check("delete dialog");
    await page.keyboard.press("Escape");
    await page.locator("#detailCloseBtn").click();
    await page.locator("#shortcutsBtn").click();
    await check("shortcuts dialog");
    await page.keyboard.press("Escape");
    await page.locator("#helpBtn").click();
    await check("help dialog");
    await page.keyboard.press("Escape");
    await page.locator("#tabBacktestBtn").click();
    await check("backtest before a run");
    await page.locator("#symbol").selectOption("ALGO");
    await page.locator("#daysBack").fill("5");
    await page.locator("#runBtn").click();
    await expect(page.locator("#status")).toContainText(/Done/, { timeout: 60000 });
    await check("backtest results");
  });
}

test("the trade panel fills the screen on a phone and shows the ticket in rows", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openApp(page, { start: true });
  await page.locator("#enterTable .row-open").first().click();
  const box = await page.locator("#drawer").boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(319);
  const rows = await page.locator("#dPrices .p").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(rows).size).toBe(3); // stacked, not side by side
});

test("the least useful table columns step aside as the screen narrows", async ({ page, app }) => {
  await seedTrade(app, { id: "ALGO|cols" }, "closed");
  const visible = async (w) => { await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(100); return page.locator("#historyTable thead th").evaluateAll((ths) => ths.filter((t) => t.getClientRects().length > 0).map((t) => t.textContent.trim() || "actions")); };
  await openApp(page, { hash: "#view=history" });
  const wide = await visible(1440), mid = await visible(1100), small = await visible(600);
  expect(wide.length).toBeGreaterThan(mid.length);
  expect(mid.length).toBeGreaterThan(small.length);
  for (const cols of [wide, mid, small]) expect(cols).toEqual(expect.arrayContaining(["Coin", "Setup", "Entered", "Exit", "Result"]));
});
