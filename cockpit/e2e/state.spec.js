// Page state: every control comes back the way it was after a tab switch, a reload, a shared link and Back or Forward.
const { test, expect, openApp, seedTrade } = require("./fixtures");

const hashOf = (page) => new URL(page.url()).hash;
const selected = (page, sel) => page.locator(sel).evaluateAll((els) => els.filter((e) => e.getAttribute("aria-selected") === "true").map((e) => e.id || e.dataset.tf || e.dataset.view));
const rows = (page) => page.locator("#historyTable tbody tr[data-k]");

async function seedJournal(app) {
  await seedTrade(app, { id: "ALGO|win", coin: "ALGO" }, "closed");
  await seedTrade(app, { id: "BTC|win", coin: "BTC", time: 1789700000000 }, "closed");
  // a trade that touched its stop
  await seedTrade(app, { id: "ALGO|loss", coin: "ALGO", time: 1789600000000 }, "open");
  await fetch(app.url + "/api/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: "ALGO|loss", status: "closed", outcome: "loss", rMultiple: -1, dollarResult: -50, exitKind: "stop", exitPrice: 0.05, resolvedTime: 1789600000000 + 3600000 }) });
}

test.describe("the address bar holds the screen", () => {
  test("filters, sort and list survive a reload and control values match the state", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=history", coins: "ALGO" });
    await page.locator("#fSearch").fill("algo");
    await page.locator("#fExit").selectOption("stop");
    await page.locator("#historyTable thead th[data-sort='coin'] button").click();
    expect(hashOf(page)).toMatch(/view=history/);
    expect(hashOf(page)).toMatch(/q=algo/);
    expect(hashOf(page)).toMatch(/exit=stop/);
    expect(hashOf(page)).toMatch(/sh=coin\.1/);
    await page.reload();
    await expect(page.locator("#fSearch")).toHaveValue("algo");
    await expect(page.locator("#fExit")).toHaveValue("stop");
    await expect(page.locator("#fCoin")).toHaveValue("");
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-history"]);
    await expect(page.locator("#historyTable thead th[data-sort='coin']")).toHaveAttribute("aria-sort", "ascending");
    await expect(rows(page)).toHaveCount(1);
  });

  test("a coin filter is restored in the dropdown", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=history&coin=BTC", coins: "ALGO,BTC" });
    await expect(page.locator("#fCoin")).toHaveValue("BTC");
    await expect(rows(page)).toHaveCount(1);
  });

  test("the sort of one list does not change the sort of the other", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=history" });
    await page.locator("#historyTable thead th[data-sort='result'] button").click();
    await page.locator("#tab-enter").click();
    await expect(page.locator("#enterTable thead th[data-sort='rank']")).toHaveAttribute("aria-sort", "ascending");
    await page.locator("#tab-history").click();
    await expect(page.locator("#historyTable thead th[data-sort='result']")).not.toHaveAttribute("aria-sort", "none");
  });

  test("Backtest and back: the list, the filters and the sort come back", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=history&exit=stop" });
    await page.locator("#tabBacktestBtn").click();
    expect(hashOf(page)).toBe("#tab=backtest");
    expect(await selected(page, "#mainTabs button")).toEqual(["tabBacktestBtn"]);
    await page.locator("#tabLiveBtn").click();
    expect(hashOf(page)).toMatch(/view=history/);
    await expect(page.locator("#fExit")).toHaveValue("stop");
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-history"]);
  });

  test("Back and Forward move between tabs and lists", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page);
    await page.locator("#tab-history").click();
    await page.locator("#tabBacktestBtn").click();
    await page.goBack();
    expect(await selected(page, "#mainTabs button")).toEqual(["tabLiveBtn"]);
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-history"]);
    await page.goBack();
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-enter"]);
    await page.goForward();
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-history"]);
    await page.goForward();
    expect(await selected(page, "#mainTabs button")).toEqual(["tabBacktestBtn"]);
    await expect(page.locator("#backtestTab")).toBeVisible();
    await expect(page.locator("#liveTab")).toBeHidden();
  });

  test("an open trade is a history entry: Back closes it, Forward opens it, closing by hand leaves no stale entry", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=history" });
    const first = await rows(page).first().getAttribute("data-k");
    await rows(page).first().locator(".row-open").click();
    await expect(page.locator("#drawer")).toBeVisible();
    expect(hashOf(page)).toContain("trade=");
    await page.goBack();
    await expect(page.locator("#drawer")).toBeHidden();
    expect(hashOf(page)).not.toContain("trade=");
    await page.goForward();
    await expect(page.locator("#drawer")).toBeVisible();
    expect(decodeURIComponent(hashOf(page))).toContain(first);
    await page.keyboard.press("Escape"); // closes by hand
    await expect(page.locator("#drawer")).toBeHidden();
    expect(hashOf(page)).not.toContain("trade=");
    expect(await page.evaluate(() => history.length)).toBeGreaterThan(0);
  });

  test("a direct link with every parameter opens exactly that screen", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=history&q=algo&exit=target&sh=coin.-1", coins: "ALGO" });
    await expect(page.locator("#fSearch")).toHaveValue("algo");
    await expect(page.locator("#fExit")).toHaveValue("target");
    await expect(page.locator("#historyTable thead th[data-sort='coin']")).toHaveAttribute("aria-sort", "descending");
    await expect(rows(page)).toHaveCount(1);
    const key = await rows(page).first().getAttribute("data-k");
    await page.goto(`/?asof=1789806660000&coins=ALGO#view=history&trade=${encodeURIComponent(key)}&tf=1h`);
    await expect(page.locator("#drawer")).toBeVisible();
    expect(await selected(page, "#tfTabs button")).toEqual(["1h"]);
  });

  test("invalid or stale parameters fall back to the defaults without any error", async ({ page, app }) => {
    await seedJournal(app);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await openApp(page, { hash: "#tab=zzz&view=journaled&exit=maybe&src=zzz&coin=NOPE&tf=9m&trade=does-not-exist&sh=drop.table&q=%00%01x" });
    await page.waitForTimeout(2500);
    expect(errors).toEqual([]);
    expect(await selected(page, "#mainTabs button")).toEqual(["tabLiveBtn"]);
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-enter"]);
    await expect(page.locator("#drawer")).toBeHidden();
    expect(hashOf(page)).not.toContain("trade="); // the stale trade is dropped from the address
    await page.locator("#tab-history").click();
    await expect(page.locator("#fExit")).toHaveValue("");
    await expect(page.locator("#fSrc")).toHaveValue("");
    await expect(page.locator("#fCoin")).toHaveValue("");
  });
});

test.describe("the chart timeframe, the settings and the backtest form are remembered", () => {
  test("the chart timeframe survives closing the panel and a reload", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=history" });
    await rows(page).first().locator(".row-open").click();
    await page.locator('#tfTabs [data-tf="1h"]').click();
    expect(hashOf(page)).toContain("tf=1h");
    await page.keyboard.press("Escape");
    await page.reload();
    await rows(page).first().locator(".row-open").click();
    expect(await selected(page, "#tfTabs button")).toEqual(["1h"]);
  });

  test("the backtest form is remembered across a reload and a tab switch", async ({ page }) => {
    await openApp(page, { hash: "#tab=backtest" });
    await page.locator("#daysBack").fill("60");
    await page.locator("#symbol").selectOption("ALGO");
    await page.locator("#tabLiveBtn").click();
    await page.locator("#tabBacktestBtn").click();
    await expect(page.locator("#daysBack")).toHaveValue("60");
    await page.reload();
    await expect(page.locator("#daysBack")).toHaveValue("60");
    await expect(page.locator("#symbol")).toHaveValue("ALGO");
  });

  test("the scan stays on after a reload and off after Stop", async ({ page }) => {
    await openApp(page, { start: true });
    await expect(page.locator("#liveToggleBtn .lbl")).toHaveText("Stop");
    await page.reload();
    await expect(page.locator("#liveToggleBtn .lbl")).toHaveText("Stop", { timeout: 20000 });
    await page.locator("#liveToggleBtn").click();
    await page.reload();
    await expect(page.locator("#liveToggleBtn .lbl")).toHaveText("Start");
  });

  test("the chart zoom of a trade is remembered across a reload", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=history" });
    await rows(page).first().locator(".row-open").click();
    await page.waitForFunction(() => chart.view && chart.lay);
    const box = await page.locator("#chartOv").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(900); // the zoom is stored shortly after it changes
    const before = await page.evaluate(() => ({ span: chart.view.to - chart.view.from }));
    await page.reload(); // the open trade is part of the address, so the panel comes back by itself
    await expect(page.locator("#drawer")).toBeVisible();
    await page.waitForFunction(() => chart.view && chart.lay);
    const after = await page.evaluate(() => ({ span: chart.view.to - chart.view.from }));
    expect(Math.abs(after.span - before.span) / before.span).toBeLessThan(0.15);
  });
});
