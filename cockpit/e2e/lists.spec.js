// The three lists (Enter now, Open, History), their tabs, sorting, the History filters and the clipboard.
const { test, expect, openApp, seedTrade, journalEntries, ASOF } = require("./fixtures");

const rowsOf = (page, view) => page.locator(`#${view}Table tbody tr[data-k]`);
const coins = (page, view = "history") => page.locator(`#${view}Table tbody .row-open`).allInnerTexts();

test.describe("tabs", () => {
  test("Enter now, Open and History switch by mouse and update the address bar", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|open", time: 1789806600000 }, "open"); // a trade you took, still running: Open
    await seedTrade(app, { id: "ALGO|closed" }, "closed");
    await openApp(page);
    await expect(page.locator("#tab-enter .count")).toHaveText("");
    await expect(page.locator("#tab-open .count")).toHaveText("1");
    await expect(page.locator("#tab-history .count")).toHaveText("1");
    await page.locator("#tab-open").click();
    await expect(page.locator("#tab-open")).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/view=open/);
    await expect(rowsOf(page, "open")).toHaveCount(1);
    await page.locator("#tab-history").click();
    await expect(page).toHaveURL(/view=history/);
    await expect(rowsOf(page, "history")).toHaveCount(1);
    await page.locator("#tab-enter").click();
    await expect(page).not.toHaveURL(/view=/);
    await expect(page.locator("#tab-live, #tab-journaled")).toHaveCount(0);
  });

  test("a trade the watcher journals while the tab is already open appears in Open without a reload", async ({ page, app }) => {
    // The watcher journals in the background (docs/cockpit.md, "Run npm run watch"); an already-open tab must see it live, not
    // only after the trader reloads the page. This seeds the trade AFTER the app has already loaded, the same way a real
    // background detection arrives while someone is looking at the page.
    await openApp(page);
    await expect(page.locator("#tab-open .count")).toHaveText("");
    await seedTrade(app, { id: "ALGO|live-open", time: 1789806600000 }, "open");
    await expect(page.locator("#tab-open .count")).toHaveText("1", { timeout: 20000 });
    await page.locator("#tab-open").click();
    await expect(rowsOf(page, "open")).toHaveCount(1);
  });

  test("a shared link restores the list", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|closed" }, "closed");
    await openApp(page, { hash: "#view=history" });
    await expect(page.locator("#tab-history")).toHaveAttribute("aria-selected", "true");
    await expect(rowsOf(page, "history")).toHaveCount(1);
  });

  test("a setup past its 60 minute window moves to Open, not to History, until price touches a level", async ({ page, app }) => {
    await openApp(page, { start: true });
    await expect(page.locator("#enterTable tbody .row-open")).toHaveText(["ALGO"]);
    await expect.poll(async () => (await journalEntries(app)).length).toBe(1);
    // An hour and a half later: past the window, price has touched neither the stop nor the target yet (the target comes at 13:15 Berlin).
    await openApp(page, { asof: ASOF + 90 * 60000 });
    await expect(page.locator("#enterTable tbody tr.empty")).toBeVisible();
    await page.locator("#tab-open").click();
    await expect(page.locator("#openTable tbody .row-open")).toHaveText(["ALGO"]);
    await expect(page.locator("#tab-history .count")).toHaveText("");
  });

  test("once price touches the take profit the trade is in History with its result in dollars", async ({ page, app }) => {
    await openApp(page, { start: true });
    await expect.poll(async () => (await journalEntries(app)).length).toBe(1);
    await openApp(page, { asof: ASOF + 7 * 3600000, hash: "#view=history" });
    const row = rowsOf(page, "history").first();
    await expect(row).toContainText("ALGO");
    await expect(row.locator('td[data-c="exit"]')).toHaveText("Take profit");
    await expect(row.locator('td[data-c="result"] .money')).toHaveText(/^\+\d+(\.\d+)?R/);
    await expect(row.locator('td[data-c="result"] .money')).toHaveClass(/win/);
    await expect(row).not.toContainText(/\bWin\b|\bLoss\b/);
  });
});

test.describe("sorting", () => {
  test("a click on a column header sorts, and aria-sort follows", async ({ page, app }) => {
    for (const [c, t] of [["ETH", 1], ["ALGO", 2], ["BTC", 3]]) await seedTrade(app, { id: c + "|x", coin: c, time: 1789700000000 + t * 3600000 }, "closed");
    await openApp(page, { hash: "#view=history" });
    expect(await coins(page)).toEqual(["BTC", "ALGO", "ETH"]); // newest first
    const coinHeader = page.locator('#historyTable th[data-sort="coin"]');
    await coinHeader.getByRole("button").click();
    expect(await coins(page)).toEqual(["ALGO", "BTC", "ETH"]);
    await expect(coinHeader).toHaveAttribute("aria-sort", "ascending");
    await coinHeader.getByRole("button").click();
    expect(await coins(page)).toEqual(["ETH", "BTC", "ALGO"]);
    await expect(coinHeader).toHaveAttribute("aria-sort", "descending");
  });

  test("the sort buttons work with the keyboard", async ({ page, app }) => {
    for (const [c, t] of [["ETH", 1], ["ALGO", 2]]) await seedTrade(app, { id: c + "|x", coin: c, time: 1789700000000 + t * 3600000 }, "closed");
    await openApp(page, { hash: "#view=history" });
    await page.locator('#historyTable th[data-sort="coin"] button').focus();
    await page.keyboard.press("Enter");
    expect(await coins(page)).toEqual(["ALGO", "ETH"]);
    await page.keyboard.press("Space");
    expect(await coins(page)).toEqual(["ETH", "ALGO"]);
  });

  test("every table has a caption and column headers with scope", async ({ page }) => {
    await openApp(page);
    await expect(page.locator("#enterTable caption")).toHaveText("Setups you can enter now, best first");
    await expect(page.locator("#openTable caption")).toHaveText("Open trades");
    await expect(page.locator("#historyTable caption")).toHaveText("Closed trades");
    const scopes = await page.locator(".trades thead th").evaluateAll((ths) => ths.map((t) => t.scope));
    expect(scopes.every((s) => s === "col")).toBe(true);
  });

  test("each list has its own columns", async ({ page }) => {
    await openApp(page);
    const heads = (v) => page.locator(`#${v}Table thead th`).allInnerTexts();
    expect((await heads("enter")).map((s) => s.trim())).toEqual(["#", "Coin", "Setup", "Entry", "Stop", "Target", "R:R", "Now", "Result", "Progress", "Evidence", "Time left", "Actions"]);
    expect((await heads("open")).map((s) => s.trim())).toEqual(["#", "Coin", "Setup", "Entered", "Entry", "Stop", "Target", "Now", "Result", "Progress", "Evidence", "Source", "Actions"]);
    expect((await heads("history")).map((s) => s.trim())).toEqual(["Coin", "Setup", "Entered", "Closed", "Held", "Exit", "Result", "Source", "Actions"]);
  });
});

test.describe("History filters", () => {
  test("search, coin, exit and source filters narrow the list, the totals line follows", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|win", coin: "ALGO" }, "closed");
    await seedTrade(app, { id: "BTC|win", coin: "BTC", time: 1789700000000 }, "closed");
    await openApp(page, { hash: "#view=history" });
    await expect(page.locator("#viewTotals")).toContainText(/2 trades/);
    await expect(page.locator("#viewTotals")).toContainText(/\+\d+(\.\d+)?R total/);
    await page.locator("#fSearch").fill("btc");
    await expect(rowsOf(page, "history")).toHaveCount(1);
    await expect(page).toHaveURL(/q=btc/);
    await page.locator("#fSearch").fill("");
    await page.locator("#fCoin").selectOption("ALGO");
    expect(await coins(page)).toEqual(["ALGO"]);
    await page.locator("#fExit").selectOption("stop");
    await expect(page.locator("#historyTable tbody tr.empty")).toBeVisible();
    await page.locator("#fExit").selectOption("target");
    await page.locator("#fSrc").selectOption("missed");
    await expect(page.locator("#historyTable tbody tr.empty")).toBeVisible();
    await expect(page).toHaveURL(/src=missed/);
  });
});

test.describe("clipboard", () => {
  test("each price copies with sensible decimals and the whole trade copies as text", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator("#enterTable .row-open").first().click();
    const read = () => page.evaluate(() => navigator.clipboard.readText());
    await page.locator('[data-copy="entry"]').click();
    expect(await read()).toBe("0.097110");
    await expect(page.locator("#announcer")).toContainText("Copied entry 0.097110");
    await page.locator('[data-copy="stop"]').click();
    expect(await read()).toBe("0.095572");
    await page.locator('[data-copy="target"]').click();
    expect(await read()).toBe("0.10105");
    await page.locator("#detailCopyBtn").click();
    const text = await read();
    expect(text).toContain("ALGO LONG (A+)");
    expect(text).toContain("Entry: 0.097110");
    expect(text).toContain("Stop loss: 0.095572");
    expect(text).toContain("Take profit: 0.10105");
    expect(text).toContain("Reward to risk: 2.56R");
    expect(text).toContain("Killzone: London, 19/09, 10:30 Berlin");
    expect(text).not.toMatch(/e-\d/); // never scientific notation
  });

  test("the copy button shows a check for a moment", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator("#enterTable .row-open").first().click();
    const btn = page.locator('[data-copy="entry"]');
    await btn.click();
    await expect(btn).toHaveClass(/done/);
    await expect(btn).not.toHaveClass(/done/, { timeout: 4000 });
  });

  test("the row menu copies the trade", async ({ page }) => {
    await openApp(page, { start: true });
    const row = rowsOf(page, "enter").first();
    await row.locator(".menu-btn").click();
    await page.locator('#rowMenu [data-mi="copytrade"]').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("ALGO LONG");
  });
});
