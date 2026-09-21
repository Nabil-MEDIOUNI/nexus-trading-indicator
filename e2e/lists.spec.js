// The two lists, tabs, sorting, filters and the clipboard.
const { test, expect, openApp, seedTrade, journalEntries, ASOF } = require("./fixtures");

const coins = (page) => page.locator("#mainTable tbody .row-open").allInnerTexts();

test.describe("tabs", () => {
  test("Live and Journaled switch by mouse and update the address bar", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|open", time: 1789806600000 }, "open"); // a trade you took, still running: stays in Live
    await seedTrade(app, { id: "ALGO|closed" }, "closed");
    await openApp(page);
    await expect(page.locator("#tab-live .count")).toHaveText("1");
    await expect(page.locator("#tab-journaled .count")).toHaveText("1");
    await expect(page.locator("#mainTable tbody tr[data-k]")).toHaveCount(1);
    await page.locator("#tab-journaled").click();
    await expect(page.locator("#tab-journaled")).toHaveAttribute("aria-selected", "true");
    await expect(page).toHaveURL(/view=journaled/);
    await expect(page.locator("#mainTable tbody tr[data-k]")).toHaveCount(1);
    await page.locator("#tab-live").click();
    await expect(page).not.toHaveURL(/view=/);
    await expect(page.locator("#tab-taken")).toHaveCount(0);
  });

  test("a shared link restores the view", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|closed" }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await expect(page.locator("#tab-journaled")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#mainTable tbody tr[data-k]")).toHaveCount(1);
  });

  test("Live shows only what can still be entered, an older setup moves to Journaled", async ({ page, app }) => {
    await openApp(page, { start: true });
    await expect(page.locator("#mainTable tbody .row-open")).toHaveText(["ALGO"]);
    await expect.poll(async () => (await journalEntries(app)).length).toBe(1);
    // Replay an hour and a half later: the setup is past its 60 minute window.
    await openApp(page, { asof: ASOF + 90 * 60000 });
    await expect(page.locator("#mainTable tbody tr.empty")).toBeVisible();
    await expect(page.locator("#fExpired")).toHaveCount(0);
    await page.locator("#tab-journaled").click();
    await expect(page.locator("#mainTable tbody .row-open")).toHaveText(["ALGO"]);
  });
});

test.describe("sorting", () => {
  test("a click on a column header sorts, and aria-sort follows", async ({ page, app }) => {
    for (const [c, t] of [["ETH", 1], ["ALGO", 2], ["BTC", 3]]) await seedTrade(app, { id: c + "|x", coin: c, time: 1789700000000 + t * 3600000 }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    expect(await coins(page)).toEqual(["BTC", "ALGO", "ETH"]); // newest first
    const coinHeader = page.locator('#mainTable th[data-sort="coin"]');
    await coinHeader.getByRole("button").click();
    expect(await coins(page)).toEqual(["ALGO", "BTC", "ETH"]);
    await expect(coinHeader).toHaveAttribute("aria-sort", "ascending");
    await coinHeader.getByRole("button").click();
    expect(await coins(page)).toEqual(["ETH", "BTC", "ALGO"]);
    await expect(coinHeader).toHaveAttribute("aria-sort", "descending");
  });

  test("the sort buttons work with the keyboard", async ({ page, app }) => {
    for (const [c, t] of [["ETH", 1], ["ALGO", 2]]) await seedTrade(app, { id: c + "|x", coin: c, time: 1789700000000 + t * 3600000 }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await page.locator('#mainTable th[data-sort="coin"] button').focus();
    await page.keyboard.press("Enter");
    expect(await coins(page)).toEqual(["ALGO", "ETH"]);
    await page.keyboard.press("Space");
    expect(await coins(page)).toEqual(["ETH", "ALGO"]);
  });

  test("every table has a caption and column headers with scope", async ({ page }) => {
    await openApp(page);
    await expect(page.locator("#mainTable caption")).toHaveText("Trades");
    const scopes = await page.locator("#mainTable thead th").evaluateAll((ths) => ths.map((t) => t.scope));
    expect(scopes.every((s) => s === "col")).toBe(true);
  });
});

test.describe("journaled filters", () => {
  test("search, outcome and coin filters narrow the list, the totals line follows", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|win", coin: "ALGO" }, "closed");
    await seedTrade(app, { id: "BTC|win", coin: "BTC", time: 1789700000000 }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await expect(page.locator("#viewTotals")).toContainText(/2 trades\s+2 wins\s+0 losses/);
    await page.locator("#fSearch").fill("btc");
    await expect(page.locator("#mainTable tbody tr[data-k]")).toHaveCount(1);
    await expect(page).toHaveURL(/q=btc/);
    await page.locator("#fSearch").fill("");
    await page.locator("#fCoin").selectOption("ALGO");
    expect(await coins(page)).toEqual(["ALGO"]);
    await page.locator("#fOutcome").selectOption("loss");
    await expect(page.locator("#mainTable tbody tr.empty")).toBeVisible();
  });
});

test.describe("clipboard", () => {
  test("each price copies with sensible decimals and the whole trade copies as text", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator(".row-open").first().click();
    const read = () => page.evaluate(() => navigator.clipboard.readText());
    await page.locator('[data-copy="entry"]').click();
    expect(await read()).toBe("0.097110");
    await expect(page.locator("#announcer")).toContainText("Copied entry 0.097110");
    await page.locator('[data-copy="stop"]').click();
    expect(await read()).toBe("0.095572");
    await page.locator('[data-copy="target"]').click();
    expect(await read()).toBe("0.099417");
    await page.locator("#detailCopyBtn").click();
    const text = await read();
    expect(text).toContain("ALGO LONG (A+)");
    expect(text).toContain("Entry: 0.097110");
    expect(text).toContain("Stop loss: 0.095572");
    expect(text).toContain("Take profit: 0.099417");
    expect(text).toContain("Reward to risk: 1.50R");
    expect(text).toContain("Risk: $50");
    expect(text).toContain("Killzone: London, 19/09, 10:30 Berlin");
    expect(text).not.toMatch(/e-\d/); // never scientific notation
  });

  test("the copy button shows a check for a moment", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator(".row-open").first().click();
    const btn = page.locator('[data-copy="entry"]');
    await btn.click();
    await expect(btn).toHaveClass(/done/);
    await expect(btn).not.toHaveClass(/done/, { timeout: 4000 });
  });

  test("the row copy icon copies the trade", async ({ page }) => {
    await openApp(page, { start: true });
    const row = page.locator("#mainTable tbody tr[data-k]").first();
    await row.hover();
    await row.locator('[data-action="copytrade"]').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("ALGO LONG");
  });
});
