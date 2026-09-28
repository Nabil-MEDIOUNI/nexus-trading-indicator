// The whole app without a mouse: tab lists, table rows, the trade panel, dialogs, the chart and the shortcuts.
const { test, expect, openApp, startScan, seedTrade } = require("./fixtures");

const active = (page) => page.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.className || a.tagName) : ""; });
const inside = (page, sel) => page.evaluate((s) => !!(document.activeElement && document.activeElement.closest(s)), sel);

async function seedThree(app) {
  for (const [c, t] of [["ETH", 1], ["ALGO", 2], ["BTC", 3]]) await seedTrade(app, { id: c + "|k", coin: c, time: 1789700000000 + t * 3600000 }, "closed");
}

test.describe("tab lists", () => {
  test("the main tabs use arrow keys, Home and End with one tab stop", async ({ page }) => {
    await openApp(page);
    await expect(page.locator("#tabBacktestBtn")).toHaveAttribute("tabindex", "-1");
    await page.locator("#tabLiveBtn").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#tabBacktestBtn")).toBeFocused();
    await expect(page.locator("#tabBacktestBtn")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#backtestTab")).toBeVisible();
    await page.keyboard.press("Home");
    await expect(page.locator("#tabLiveBtn")).toBeFocused();
    await expect(page.locator("#liveTab")).toBeVisible();
    await page.keyboard.press("End");
    await expect(page.locator("#tabProgressBtn")).toBeFocused();
    await expect(page.locator("#progressTab")).toBeVisible();
    await page.keyboard.press("ArrowRight"); // wraps around to the first tab
    await expect(page.locator("#tabLiveBtn")).toBeFocused();
  });

  test("the trade list tabs use arrow keys, Home and End", async ({ page }) => {
    await openApp(page);
    await page.locator("#tab-enter").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#tab-open")).toBeFocused();
    await expect(page.locator("#tab-open")).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("End");
    await expect(page.locator("#tab-history")).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#tab-enter")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#tab-history")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tab-enter")).toHaveAttribute("tabindex", "-1");
    await page.keyboard.press("Home");
    await expect(page.locator("#tab-enter")).toHaveAttribute("aria-selected", "true");
  });

  test("Tab moves from the selected tab into the list, not to the next tab", async ({ page, app }) => {
    await seedThree(app);
    await openApp(page, { hash: "#view=history" });
    await page.locator("#tab-history").focus();
    await page.keyboard.press("Tab");
    // toolbar controls come first (search, selects, export), then the table
    expect(await inside(page, "#viewPanel")).toBe(true);
  });
});

test.describe("the trade list", () => {
  test("Up, Down, Home and End move between trades", async ({ page, app }) => {
    await seedThree(app);
    await openApp(page, { hash: "#view=history" });
    const names = () => page.locator("#historyTable .row-open").allInnerTexts();
    expect(await names()).toEqual(["BTC", "ALGO", "ETH"]);
    await page.locator("#historyTable .row-open").first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#historyTable .row-open").nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.locator("#historyTable .row-open").nth(2)).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(page.locator("#historyTable .row-open").nth(1)).toBeFocused();
    await page.keyboard.press("Home");
    await expect(page.locator("#historyTable .row-open").first()).toBeFocused();
  });

  test("Enter opens the trade panel, Escape closes it and focus returns to the row", async ({ page, app }) => {
    await seedThree(app);
    await openApp(page, { hash: "#view=history" });
    const row = page.locator("#historyTable .row-open").nth(1);
    await row.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#drawer")).toBeVisible();
    expect(await inside(page, "#drawer")).toBe(true);
    await expect(row).toHaveAttribute("aria-current", "true");
    await page.keyboard.press("Escape");
    await expect(page.locator("#drawer")).toBeHidden();
    await expect(row).toBeFocused();
    await expect(page).not.toHaveURL(/trade=/);
  });

  test("Space opens a trade too", async ({ page, app }) => {
    await seedThree(app);
    await openApp(page, { hash: "#view=history" });
    await page.locator("#historyTable .row-open").first().focus();
    await page.keyboard.press("Space");
    await expect(page.locator("#drawer")).toBeVisible();
  });
});

test.describe("focus stays inside dialogs", () => {
  test("Tab and Shift+Tab wrap inside the trade panel", async ({ page, app }) => {
    await seedThree(app);
    await openApp(page, { hash: "#view=history" });
    await page.locator("#historyTable .row-open").first().focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#drawer")).toBeVisible();
    for (let i = 0; i < 45; i++) { await page.keyboard.press("Tab"); expect(await inside(page, "#drawer"), `Tab ${i}`).toBe(true); }
    for (let i = 0; i < 45; i++) { await page.keyboard.press("Shift+Tab"); expect(await inside(page, "#drawer"), `Shift+Tab ${i}`).toBe(true); }
  });

  test("the edit dialog traps focus, closes with Escape and gives focus back", async ({ page, app }) => {
    await seedThree(app);
    await openApp(page, { hash: "#view=history" });
    await page.locator("#historyTable .row-open").first().focus();
    await page.keyboard.press("Enter");
    await page.locator("#detailEditBtn").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#editDialog")).toBeVisible();
    for (let i = 0; i < 60; i++) { await page.keyboard.press("Tab"); expect(await inside(page, "#editDialog"), `Tab ${i}`).toBe(true); }
    await page.keyboard.press("Escape");
    await expect(page.locator("#editDialog")).toBeHidden();
    await expect(page.locator("#detailEditBtn")).toBeFocused();
  });

  test("the delete dialog puts focus on Cancel first", async ({ page, app }) => {
    await seedThree(app);
    await openApp(page, { hash: "#view=history" });
    await page.locator("#historyTable .row-open").first().focus();
    await page.keyboard.press("Enter");
    await page.locator("#detailDeleteBtn").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#confirmDialog")).toBeVisible();
    await expect(page.locator("#confirmCancel")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#confirmDialog")).toBeHidden();
    await expect(page.locator("#historyTable .row-open")).toHaveCount(3);
  });

  test("the shortcuts and help dialogs open from the top bar and close with Escape", async ({ page }) => {
    await openApp(page);
    await page.locator("#shortcutsBtn").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#shortcutsDialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#shortcutsBtn")).toBeFocused();
    await page.locator("#helpBtn").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#helpDialog")).toBeVisible();
    await expect(page.locator("#helpDialog")).toContainText("How it works");
    await page.keyboard.press("Escape");
    await expect(page.locator("#helpBtn")).toBeFocused();
  });
});

test.describe("shortcuts", () => {
  test("? opens the list of shortcuts", async ({ page }) => {
    await openApp(page);
    await page.locator("body").press("?");
    await expect(page.locator("#shortcutsDialog")).toBeVisible();
    await expect(page.locator("#shortcutsDialog")).toContainText("Start or stop the scan");
    await page.keyboard.press("Escape");
    await expect(page.locator("#shortcutsDialog")).toBeHidden();
  });

  test("g then e, o or h switches the list", async ({ page }) => {
    await openApp(page);
    await page.keyboard.press("g"); await page.keyboard.press("h");
    await expect(page.locator("#tab-history")).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("g"); await page.keyboard.press("o");
    await expect(page.locator("#tab-open")).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("g"); await page.keyboard.press("e");
    await expect(page.locator("#tab-enter")).toHaveAttribute("aria-selected", "true");
  });

  test("s starts and stops the scan", async ({ page }) => {
    await openApp(page);
    await page.keyboard.press("s");
    await expect(page.locator("#liveStatus")).toContainText(/checked/i, { timeout: 30000 });
    await page.keyboard.press("s");
    await expect(page.locator("#liveStatus")).toHaveText("Stopped");
  });

  test("/ jumps to the History search", async ({ page }) => {
    await openApp(page);
    await page.keyboard.press("/");
    await expect(page.locator("#tab-history")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#fSearch")).toBeFocused();
    await page.keyboard.type("g/s");
    await expect(page.locator("#fSearch")).toHaveValue("g/s"); // typing is never taken as a shortcut
  });

  test("shortcuts do nothing while typing in a field", async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => { const i = document.createElement("input"); i.id = "typingProbe"; i.type = "text"; document.body.appendChild(i); });
    await page.locator("#typingProbe").focus();
    await page.keyboard.press("s");
    await page.keyboard.press("g"); await page.keyboard.press("t");
    await expect(page.locator("#liveStatus")).toHaveText("Not running");
    await expect(page.locator("#tab-enter")).toHaveAttribute("aria-selected", "true");
    await page.locator("#typingProbe").focus();
    await page.keyboard.press("?");
    await expect(page.locator("#shortcutsDialog")).toBeHidden();
  });

  test("shortcuts are off while a dialog other than the trade panel is open", async ({ page }) => {
    await openApp(page);
    await page.locator("#helpBtn").click();
    await page.keyboard.press("s");
    await expect(page.locator("#liveStatus")).toHaveText("Not running");
  });

  test("c copies the focused trade and the open trade", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator("#enterTable .row-open").first().focus();
    await page.keyboard.press("c");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("ALGO LONG (A+)");
    await page.evaluate(() => navigator.clipboard.writeText("cleared"));
    await page.keyboard.press("Enter");
    await expect(page.locator("#drawer")).toBeVisible();
    await page.keyboard.press("c");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Entry: 0.097110");
  });

  test("e edits and Delete deletes a journaled trade", async ({ page, app }) => {
    await seedThree(app);
    await openApp(page, { hash: "#view=history" });
    await page.locator("#historyTable .row-open").first().focus();
    await page.keyboard.press("e");
    await expect(page.locator("#editDialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Delete");
    await expect(page.locator("#confirmDialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#historyTable .row-open")).toHaveCount(3);
  });
});

test.describe("the chart", () => {
  const view = (page) => page.evaluate(() => ({ from: chart.view.from, to: chart.view.to, range: chart.cur.hi - chart.cur.lo, yv: !!chart.yv }));
  async function openChart(page) {
    await openApp(page, { start: true });
    await page.locator("#enterTable .row-open").first().click();
    await expect(page.locator("#chartOv")).toBeVisible();
    await page.waitForFunction(() => chart.view && chart.lay);
    await page.locator("#chartOv").focus();
  }

  test("arrow keys pan, plus and minus zoom, 0 resets, f fits the price range", async ({ page }) => {
    await openChart(page);
    const v0 = await view(page);
    await page.keyboard.press("ArrowLeft");
    const v1 = await view(page);
    expect(v1.from).toBeLessThan(v0.from);
    await page.keyboard.press("+");
    const v2 = await view(page);
    expect(v2.to - v2.from).toBeLessThan(v1.to - v1.from);
    await page.keyboard.press("Shift++");
    expect((await view(page)).range).toBeLessThan(v2.range);
    await page.keyboard.press("ArrowUp");
    expect((await view(page)).yv).toBe(true);
    await page.keyboard.press("f");
    expect((await view(page)).yv).toBe(false);
    await page.keyboard.press("0");
    const v3 = await view(page);
    expect(v3.from).toBeCloseTo(v0.from, 5);
    expect(v3.to).toBeCloseTo(v0.to, 5);
  });

  test("Home jumps to the oldest candle and End to the newest", async ({ page }) => {
    await openChart(page);
    await page.keyboard.press("Home");
    expect((await view(page)).from).toBeLessThanOrEqual(0);
    await page.keyboard.press("End");
    const n = await page.evaluate(() => chart.bars.length);
    const v = await view(page);
    expect(v.to).toBeGreaterThan(n);
    expect(v.from).toBeGreaterThan(0);
  });

  test("the timeframe tabs use arrow keys and the chart follows", async ({ page }) => {
    await openChart(page);
    await page.locator('#tfTabs [aria-selected="true"]').focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('#tfTabs [data-tf="1h"]')).toBeFocused();
    await expect(page.locator('#tfTabs [data-tf="1h"]')).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/tf=1h/);
    await page.keyboard.press("Home");
    await expect(page.locator('#tfTabs [data-tf="1m"]')).toBeFocused();
  });
});
