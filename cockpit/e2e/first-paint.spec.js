// The first frame after a reload is complete and steady: no layout jumps, and the tab from the address bar is already the visible one.
const { test, expect, seedTrade, ASOF } = require("./fixtures");

const url = (hash) => `/?asof=${ASOF}&coins=ALGO${hash}`;

async function trackShifts(page) {
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
  });
}
const cls = (page) => page.evaluate(() => window.__cls);

for (const [name, hash] of [["Enter now", ""], ["History", "#view=history"], ["Backtest", "#tab=backtest"]]) {
  test(`reloading ${name} moves nothing on the page (layout shift below 0.01)`, async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|c1" }, "closed");
    await seedTrade(app, { id: "ALGO|t1", time: 1789806600000 }, "open");
    await trackShifts(page);
    await page.goto(url(hash));
    await expect(page.locator("#enterTable")).toBeAttached();
    await page.waitForTimeout(1500);
    await page.reload();
    await page.waitForTimeout(2500);
    expect(await cls(page)).toBeLessThan(0.01);
  });
}

test.describe("the first frame already shows the right tab, even before the app scripts arrive", () => {
  // Hold the app scripts back, so what is on screen is only what the HTML and its two small inline scripts made.
  async function slowApp(page) {
    await page.route(/\/(main|trades-view)\.js/, async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
  }
  const state = (page) => page.evaluate(() => ({
    liveHidden: document.getElementById("liveTab").hidden, btHidden: document.getElementById("backtestTab").hidden,
    tab: document.querySelector("#mainTabs [aria-selected=true]").id, view: document.querySelector("#viewTabs [aria-selected=true]").id,
    booted: typeof renderAll === "function", cards: document.querySelectorAll("#kzBoard .kz").length,
  }));

  test("History address: the History tab is selected and the killzone slots are reserved", async ({ page }) => {
    await slowApp(page);
    await page.goto(url("#view=history"), { waitUntil: "commit" });
    await page.waitForFunction(() => document.getElementById("footHelpBtn"));
    const s = await state(page);
    expect(s.booted).toBe(false); // the app has not started, this is the plain first frame
    expect(s).toMatchObject({ liveHidden: false, btHidden: true, tab: "tabLiveBtn", view: "tab-history", cards: 3 });
  });

  test("Backtest address: the Backtest tab is the visible one", async ({ page }) => {
    await slowApp(page);
    await page.goto(url("#tab=backtest"), { waitUntil: "commit" });
    await page.waitForFunction(() => document.getElementById("footHelpBtn"));
    const s = await state(page);
    expect(s.booted).toBe(false);
    expect(s).toMatchObject({ liveHidden: true, btHidden: false, tab: "tabBacktestBtn" });
  });
});
