// The journaling dialogs: grouped sections, a live summary, plain warnings and the way back for dismissed trades.
const { test, expect, openApp, seedTrade, journalEntries, ASOF } = require("./fixtures");

async function openAdd(page) {
  await openApp(page, { hash: "#view=journaled" });
  await page.locator("#addTradeBtn").click();
  await expect(page.locator("#addDialog")).toBeVisible();
}

test.describe("add a missed trade", () => {
  test("the dialog has a title, one line of help and the sections Trade, Prices, Notes and Did you take it", async ({ page }) => {
    await openAdd(page);
    await expect(page.locator("#addTitle")).toHaveText("Add a trade the scanner missed");
    await expect(page.locator("#addDialog .dlg-sub")).toBeVisible();
    await expect(page.locator("#addDialog .dlg-sec h3")).toHaveText(["Trade", "Prices", "Notes", "Did you take it?"]);
    await expect(page.locator("#addDialog ul.bullets li")).toHaveCount(2); // real list items, not typed bullets
  });

  test("the summary strip follows the prices as you type", async ({ page }) => {
    await openAdd(page);
    await page.locator("#adEntry").fill("0.1");
    await page.locator("#adStop").fill("0.099");
    await page.locator("#adTarget").fill("0.1015");
    await expect(page.locator("#adSumRR")).toHaveText("1.50R");
    await expect(page.locator("#adSumStop")).toContainText("1.01% below");
    await expect(page.locator("#adSumRisk")).toHaveText("Not counted");
    await expect(page.locator("#adWarn")).toBeHidden();
    await page.locator("#adTook").check();
    await expect(page.locator("#adSumRisk")).toHaveText("$25.00");
  });

  test("warnings say what is wrong in plain words: wrong side, below 1.5R, above the daily limit", async ({ page }) => {
    await openAdd(page);
    await page.locator("#adEntry").fill("0.1");
    await page.locator("#adStop").fill("0.11");
    await page.locator("#adTarget").fill("0.12");
    await expect(page.locator("#adWarn")).toContainText("the stop must be below the entry");
    await page.locator("#adStop").fill("0.09");
    await page.locator("#adTarget").fill("0.105");
    await expect(page.locator("#adWarn")).toContainText("Your rules need at least 1.5R");
    await page.locator("#adGrade").selectOption("A+");
    await page.locator("#adTarget").fill("0.2");
    await page.locator("#adTook").check(); // $50 of a $50 limit is fine
    await expect(page.locator("#adWarn")).toBeHidden();
  });

  test("Escape closes the dialog and gives focus back to the button that opened it", async ({ page }) => {
    await openAdd(page);
    await page.keyboard.press("Escape");
    await expect(page.locator("#addDialog")).toBeHidden();
    await expect(page.locator("#addTradeBtn")).toBeFocused();
  });
});

test.describe("edit and delete", () => {
  test("the edit dialog groups Trade, Prices, Result, Notes and Screenshots and shows the result in the summary", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|edit", source: "manual" }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await page.locator(".row-open").first().click();
    await page.locator("#detailEditBtn").click();
    await expect(page.locator("#editDialog .dlg-sec h3")).toHaveText(["Trade", "Prices", "Result", "Notes", "Screenshots"]);
    await expect(page.locator("#edSumResult")).toContainText("Win");
    await page.locator("#edOutcome").selectOption("loss");
    await expect(page.locator("#edSumResult")).toContainText("Loss");
  });

  test("the delete dialog explains what goes and offers to keep the trade", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|del", source: "manual" }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await page.locator(".row-open").first().click();
    await page.locator("#detailDeleteBtn").click();
    await expect(page.locator("#confirmTitle")).toHaveText("Delete this trade?");
    await expect(page.locator("#confirmCancel")).toHaveText("Keep the trade");
    await expect(page.locator("#confirmOk")).toContainText("Delete trade");
    await expect(page.locator("#confirmList li")).toHaveCount(1);
  });
});

test.describe("dismissed trades", () => {
  test("a deleted auto trade is listed under Dismissed trades and Restore brings it back", async ({ page, app }) => {
    await openApp(page, { start: true });
    await expect.poll(async () => (await journalEntries(app)).length).toBe(1);
    const key = (await journalEntries(app))[0].id;
    await page.evaluate(async (k) => { await fetch("/api/journal?id=" + encodeURIComponent(k), { method: "DELETE" }); }, key);
    await page.goto(`/?asof=${ASOF}&coins=ALGO#view=journaled`);
    await page.reload(); // only the hash changed, so load the page again to read the dismissed list from the server
    await expect(page.locator("#dismissedBtn")).toBeVisible();
    await expect(page.locator("#dismissedCount")).toHaveText("1");
    await page.locator("#dismissedBtn").click();
    await expect(page.locator("#dismissedList li")).toHaveCount(1);
    await page.locator("#dismissedList [data-restore]").click();
    await expect(page.locator("#dismissedEmpty")).toBeVisible();
    await expect(page.locator("#dismissedBtn")).toBeHidden();
  });

  test("the button is not shown when nothing is dismissed", async ({ page }) => {
    await openApp(page, { hash: "#view=journaled" });
    await expect(page.locator("#dismissedBtn")).toBeHidden();
  });
});

test.describe("one scrollbar at a time", () => {
  // Every element that would show a vertical scrollbar right now, plus whether the page itself can scroll.
  const scrollers = (page, root) => page.evaluate((sel) => {
    const els = [...document.querySelectorAll(sel + ", " + sel + " *")].filter((e) => { const c = getComputedStyle(e); return (c.overflowY === "auto" || c.overflowY === "scroll") && e.scrollHeight > e.clientHeight + 1; });
    const de = document.documentElement, pageScrolls = getComputedStyle(de).overflowY !== "hidden" && de.scrollHeight > de.clientHeight + 1;
    return { inside: els.map((e) => e.className || e.id), pageScrolls };
  }, root);

  for (const [name, open, root, body] of [
    ["the add dialog", async (page) => { await page.locator("#addTradeBtn").click(); }, "#addDialog", "dlg-body"],
    ["the trade panel", async (page) => { await page.locator(".row-open").first().click(); }, "#drawer", "drawer-body"],
  ]) {
    test(`with ${name} open the page behind does not scroll and only the dialog body does`, async ({ page, app }) => {
      for (let i = 0; i < 14; i++) await seedTrade(app, { id: "ALGO|s" + i, time: ASOF - (i + 1) * 3600000 * 7 }, "closed"); // a long page behind
      await page.setViewportSize({ width: 1280, height: 520 }); // short, so the dialog has to scroll
      await openApp(page, { hash: "#view=journaled" });
      await expect(page.locator("#mainTable tbody tr[data-k]").first()).toBeVisible();
      expect((await scrollers(page, "body")).pageScrolls).toBe(true); // the page can scroll when nothing is open
      await open(page);
      await expect(page.locator(root)).toBeVisible();
      const s = await scrollers(page, root);
      expect(s.pageScrolls).toBe(false);
      expect(s.inside).toEqual([body]); // exactly one scroller: not the dialog itself, not the page
      await page.keyboard.press("Escape");
      await expect(page.locator(root)).toBeHidden();
      expect((await scrollers(page, "body")).pageScrolls).toBe(true); // and the page scrolls again
    });
  }
});
