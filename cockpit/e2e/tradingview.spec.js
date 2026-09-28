// Draw the position on TradingView. The server runs with a mocked bridge here (NEXUS_TV_BRIDGE_MOCK), so no real TradingView is touched.
// The real chart was checked separately, see docs/cockpit.md.
const { test, expect, openApp, seedTrade } = require("./fixtures");

const drawings = async (app) => (await (await fetch(app.url + "/api/tradingview/drawings")).json()).drawings;

async function openTrade(page) {
  await openApp(page, { start: true });
  await page.locator(".row-open").first().click();
  await expect(page.locator("#drawer")).toBeVisible();
}

test.describe("with a working bridge", () => {
  test("the panel button draws the position and remembers it", async ({ page, app }) => {
    await openTrade(page);
    const btn = page.locator("#detailTvBtn");
    await expect(btn).toHaveAttribute("aria-label", "Draw on TradingView");
    await expect(page.locator("#detailTvRemoveBtn")).toBeHidden();
    await btn.click();
    await expect(page.locator("#tvState")).toContainText("Drawn on TradingView as KRAKEN:ALGOUSD. A win pays 2.50R.");
    await expect(page.locator("#announcer")).toContainText("Drawn on TradingView");
    await expect(btn).toHaveAttribute("aria-label", "Redraw on TradingView");
    await expect(page.locator("#detailTvRemoveBtn")).toBeVisible();
    const d = await drawings(app);
    const key = Object.keys(d)[0];
    expect(key).toMatch(/^ALGO\|/);
    expect(d[key]).toMatchObject({ symbol: "KRAKEN:ALGOUSD", tf: "15m" });
  });

  test("it sends the entry, stop, take profit and the confirmation time", async ({ page }) => {
    let body;
    await page.route("**/api/tradingview/position", async (route) => { body = JSON.parse(route.request().postData()); await route.continue(); });
    await openTrade(page);
    await page.locator("#detailTvBtn").click();
    await expect(page.locator("#tvState")).toContainText("Drawn on TradingView");
    expect(body).toMatchObject({ coin: "ALGO", tf: "15m", dir: 1 });
    expect(body.entry).toBeCloseTo(0.09711, 5);
    expect(body.stop).toBeCloseTo(0.09557, 4);
    expect(body.target).toBeCloseTo(0.101052, 5);
    expect(new Date(body.time).toISOString()).toBe("2026-09-19T08:30:00.000Z"); // the candle after the signal, where the trade is entered
  });

  test("Remove takes the drawing away and hides the remove button", async ({ page, app }) => {
    await openTrade(page);
    await page.locator("#detailTvBtn").click();
    await expect(page.locator("#detailTvRemoveBtn")).toBeVisible();
    await page.locator("#detailTvRemoveBtn").click();
    await expect(page.locator("#announcer")).toContainText("Removed from TradingView");
    await expect(page.locator("#detailTvRemoveBtn")).toBeHidden();
    expect(await drawings(app)).toEqual({});
  });

  test("drawing the same trade again keeps one record", async ({ page, app }) => {
    await openTrade(page);
    await page.locator("#detailTvBtn").click();
    await expect(page.locator("#detailTvBtn")).toHaveAttribute("aria-label", "Redraw on TradingView");
    await page.locator("#detailTvBtn").click();
    await expect(page.locator("#tvState")).toContainText("Drawn on TradingView");
    expect(Object.keys(await drawings(app)).length).toBe(1);
  });

  test("the drawn state is still there after a reload", async ({ page }) => {
    await openTrade(page);
    await page.locator("#detailTvBtn").click();
    await expect(page.locator("#detailTvRemoveBtn")).toBeVisible();
    await page.reload();
    // The trade is saved in the journal, so the address bar reopens its panel without waiting for a scan.
    await expect(page.locator("#drawer")).toBeVisible();
    await expect(page.locator("#detailTvOpenBtn")).toBeVisible();
    await expect(page.locator("#detailTvBtn")).toHaveAttribute("aria-label", "Redraw on TradingView");
  });

  test("the row menu draws too, and the D key", async ({ page, app }) => {
    await openApp(page, { start: true });
    const row = page.locator("#enterTable tbody tr[data-k]").first();
    await row.locator('[data-action="menu"]').click();
    await page.getByRole("menuitem", { name: /Draw on TradingView/ }).click();
    await expect(page.locator("#announcer")).toContainText("Drawn on TradingView");
    expect(Object.keys(await drawings(app)).length).toBe(1);
    await page.locator("#detailTvBtn").count();
    await page.locator("#enterTable .row-open").first().focus();
    await page.evaluate(() => { document.getElementById("announcer").textContent = ""; });
    await page.keyboard.press("d");
    await expect(page.locator("#announcer")).toContainText("Drawn on TradingView");
  });

  test("shows a busy state while it draws and cannot be clicked twice", async ({ page }) => {
    let calls = 0;
    await page.route("**/api/tradingview/position", async (route) => { calls++; await new Promise((r) => setTimeout(r, 900)); await route.continue(); });
    await openTrade(page);
    const btn = page.locator("#detailTvBtn");
    await btn.click();
    await expect(btn).toHaveAttribute("aria-busy", "true");
    await expect(btn).toBeDisabled();
    await expect(page.locator("#tvState")).toContainText("Drawing on TradingView");
    await expect(page.locator("#tvState")).toContainText("Drawn on TradingView as", { timeout: 10000 });
    await expect(btn).not.toHaveAttribute("aria-busy", "true");
    expect(calls).toBe(1);
  });

  test("a journaled trade is drawn at its own entry time", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|mine", time: 1789806600000 }, "closed");
    let body;
    await page.route("**/api/tradingview/position", async (route) => { body = JSON.parse(route.request().postData()); await route.continue(); });
    await openApp(page, { hash: "#view=history" });
    await page.locator("#historyTable .row-open").first().click();
    await page.locator("#detailTvBtn").click();
    await expect(page.locator("#tvState")).toContainText("Drawn on TradingView");
    expect(body.time).toBe(1789806600000);
    expect(body.entry).toBe(0.0968);
    expect(body.stop).toBe(0.09559);
    expect(body.target).toBe(0.09985);
  });

  test("a short trade is sent as a short", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|short", dir: -1, entry: 0.1, stop: 0.102, target: 0.097 }, "closed");
    let body;
    await page.route("**/api/tradingview/position", async (route) => { body = JSON.parse(route.request().postData()); await route.continue(); });
    await openApp(page, { hash: "#view=history" });
    await page.locator("#historyTable .row-open").first().click();
    await page.locator("#detailTvBtn").click();
    await expect(page.locator("#tvState")).toContainText("Drawn on TradingView");
    expect(body.dir).toBe(-1);
  });
});

test.describe("when TradingView is not running", () => {
  test.use({ tvMock: "notrunning" });
  test("says so and tells you the fix, and keeps the app working", async ({ page, app }) => {
    await openTrade(page);
    await page.locator("#detailTvBtn").click();
    await expect(page.locator("#tvState")).toContainText("TradingView is not running with the debug port open.");
    await expect(page.locator("#tvState")).toContainText("--remote-debugging-port=9222");
    await expect(page.locator("#announcer")).toContainText("not running");
    await expect(page.locator("#detailTvRemoveBtn")).toBeHidden();
    await expect(page.locator("#detailTvBtn")).toBeEnabled();
    expect(await drawings(app)).toEqual({});
    await expect(page.locator("#dPrices")).toBeVisible();
  });
});

test.describe("when the chart does not accept the drawing", () => {
  test.use({ tvMock: "chart" });
  test("shows the error and the fix", async ({ page }) => {
    await openTrade(page);
    await page.locator("#detailTvBtn").click();
    await expect(page.locator("#tvState")).toContainText("did not accept the drawing");
    await expect(page.locator("#tvState")).toContainText("Open a chart tab in TradingView");
  });
});

test.describe("the server checks the request", () => {
  test("a short position with the stop below the entry is refused", async ({ app }) => {
    const res = await fetch(app.url + "/api/tradingview/position", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: "x", coin: "ALGO", tf: "15m", dir: -1, entry: 1, stop: 0.9, target: 0.8, time: 1 }) });
    expect(res.status).toBe(400);
    expect((await res.json()).ok).toBe(false);
  });

  test("only drawings this app made can be removed", async ({ app }) => {
    const res = await fetch(app.url + "/api/tradingview/remove", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: "someone-elses" }) });
    expect(res.status).toBe(404);
    expect((await res.json()).code).toBe("not_ours");
  });
});
