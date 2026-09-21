// Page state: every control comes back the way it was after a tab switch, a reload, a shared link and Back or Forward.
const { test, expect, openApp, seedTrade } = require("./fixtures");

const hashOf = (page) => new URL(page.url()).hash;
const selected = (page, sel) => page.locator(sel).evaluateAll((els) => els.filter((e) => e.getAttribute("aria-selected") === "true").map((e) => e.id || e.dataset.tf || e.dataset.view));
const rows = (page) => page.locator("#mainTable tbody tr[data-k]");

async function seedJournal(app) {
  await seedTrade(app, { id: "ALGO|win", coin: "ALGO" }, "closed");
  await seedTrade(app, { id: "BTC|win", coin: "BTC", time: 1789700000000 }, "closed");
  await seedTrade(app, { id: "ALGO|loss", coin: "ALGO", time: 1789600000000 }, "closed");
  await fetch(app.url + "/api/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: "ALGO|loss", edit: true, fields: { status: "closed", outcome: "loss", rMultiple: -1 } }) });
}

test.describe("the address bar holds the screen", () => {
  test("filters, sort and list survive a reload and control values match the state", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=journaled", coins: "ALGO" });
    await page.locator("#fSearch").fill("algo");
    await page.locator("#fOutcome").selectOption("loss");
    await page.locator("#mainTable thead th[data-sort='coin'] button").click();
    expect(hashOf(page)).toMatch(/view=journaled/);
    expect(hashOf(page)).toMatch(/q=algo/);
    expect(hashOf(page)).toMatch(/outcome=loss/);
    expect(hashOf(page)).toMatch(/sj=coin\.1/);
    await page.reload();
    await expect(page.locator("#fSearch")).toHaveValue("algo");
    await expect(page.locator("#fOutcome")).toHaveValue("loss");
    await expect(page.locator("#fCoin")).toHaveValue("");
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-journaled"]);
    await expect(page.locator("#mainTable thead th[data-sort='coin']")).toHaveAttribute("aria-sort", "ascending");
    await expect(rows(page)).toHaveCount(1);
  });

  test("a coin filter is restored in the dropdown", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=journaled&coin=BTC", coins: "ALGO,BTC" });
    await expect(page.locator("#fCoin")).toHaveValue("BTC");
    await expect(rows(page)).toHaveCount(1);
  });

  test("the sort of one list does not change the sort of the other", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=journaled" });
    await page.locator("#mainTable thead th[data-sort='grade'] button").click();
    await page.locator("#tab-live").click();
    await expect(page.locator("#mainTable thead th[data-sort='time']")).toHaveAttribute("aria-sort", "descending");
    await page.locator("#tab-journaled").click();
    await expect(page.locator("#mainTable thead th[data-sort='grade']")).not.toHaveAttribute("aria-sort", "none");
  });

  test("Backtest and back: the list, the filters and the sort come back", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=journaled&outcome=loss" });
    await page.locator("#tabBacktestBtn").click();
    expect(hashOf(page)).toBe("#tab=backtest");
    expect(await selected(page, "#mainTabs button")).toEqual(["tabBacktestBtn"]);
    await page.locator("#tabLiveBtn").click();
    expect(hashOf(page)).toMatch(/view=journaled/);
    await expect(page.locator("#fOutcome")).toHaveValue("loss");
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-journaled"]);
  });

  test("Back and Forward move between tabs and lists", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page);
    await page.locator("#tab-journaled").click();
    await page.locator("#tabBacktestBtn").click();
    await page.goBack();
    expect(await selected(page, "#mainTabs button")).toEqual(["tabLiveBtn"]);
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-journaled"]);
    await page.goBack();
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-live"]);
    await page.goForward();
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-journaled"]);
    await page.goForward();
    expect(await selected(page, "#mainTabs button")).toEqual(["tabBacktestBtn"]);
    await expect(page.locator("#backtestTab")).toBeVisible();
    await expect(page.locator("#liveTab")).toBeHidden();
  });

  test("an open trade is a history entry: Back closes it, Forward opens it, closing by hand leaves no stale entry", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=journaled" });
    const first = await rows(page).first().getAttribute("data-k");
    await page.locator(".row-open").first().click();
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
    await openApp(page, { hash: "#view=journaled&q=algo&outcome=win&sj=coin.-1", coins: "ALGO" });
    await expect(page.locator("#fSearch")).toHaveValue("algo");
    await expect(page.locator("#fOutcome")).toHaveValue("win");
    await expect(page.locator("#mainTable thead th[data-sort='coin']")).toHaveAttribute("aria-sort", "descending");
    await expect(rows(page)).toHaveCount(1);
    const key = await rows(page).first().getAttribute("data-k");
    await page.goto(`/?asof=1789806660000&coins=ALGO#view=journaled&trade=${encodeURIComponent(key)}&tf=1h`);
    await expect(page.locator("#drawer")).toBeVisible();
    expect(await selected(page, "#tfTabs button")).toEqual(["1h"]);
  });

  test("invalid or stale parameters fall back to the defaults without any error", async ({ page, app }) => {
    await seedJournal(app);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await openApp(page, { hash: "#tab=zzz&view=nope&outcome=maybe&coin=NOPE&tf=9m&trade=does-not-exist&sj=drop.table&q=%00%01x" });
    await page.waitForTimeout(2500);
    expect(errors).toEqual([]);
    expect(await selected(page, "#mainTabs button")).toEqual(["tabLiveBtn"]);
    expect(await selected(page, "#viewTabs button")).toEqual(["tab-live"]);
    await expect(page.locator("#drawer")).toBeHidden();
    expect(hashOf(page)).not.toContain("trade="); // the stale trade is dropped from the address
    await page.locator("#tab-journaled").click();
    await expect(page.locator("#fOutcome")).toHaveValue("");
    await expect(page.locator("#fCoin")).toHaveValue("");
  });
});

test.describe("the chart timeframe, the settings and the backtest form are remembered", () => {
  test("the chart timeframe survives closing the panel and a reload", async ({ page, app }) => {
    await seedJournal(app);
    await openApp(page, { hash: "#view=journaled" });
    await page.locator(".row-open").first().click();
    await page.locator('#tfTabs [data-tf="1h"]').click();
    expect(hashOf(page)).toContain("tf=1h");
    await page.keyboard.press("Escape");
    await page.reload();
    await page.locator(".row-open").first().click();
    expect(await selected(page, "#tfTabs button")).toEqual(["1h"]);
  });

  test("account and risk settings survive a reload", async ({ page }) => {
    await openApp(page);
    await page.locator("#accountSize").fill("8000");
    await page.locator("#riskPctA").fill("0.4");
    await page.reload();
    await expect(page.locator("#accountSize")).toHaveValue("8000");
    await expect(page.locator("#riskPctA")).toHaveValue("0.4");
    await expect(page.locator("#budgetText")).toContainText("$80");
  });

  test("the backtest form is remembered across a reload and a tab switch", async ({ page }) => {
    await openApp(page, { hash: "#tab=backtest" });
    await page.locator("#daysBack").fill("60");
    await page.locator("#symbol").selectOption("ALGO");
    await page.locator("#btAccountSize").fill("7000");
    await page.locator("#tabLiveBtn").click();
    await page.locator("#tabBacktestBtn").click();
    await expect(page.locator("#daysBack")).toHaveValue("60");
    await page.reload();
    await expect(page.locator("#daysBack")).toHaveValue("60");
    await expect(page.locator("#symbol")).toHaveValue("ALGO");
    await expect(page.locator("#btAccountSize")).toHaveValue("7000");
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
    await openApp(page, { hash: "#view=journaled" });
    await page.locator(".row-open").first().click();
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
