// A trade the scanner missed, added by hand: saved as a missed detection, only uses risk when taken, and trades of one coin stay apart.
const { test, expect, openApp, seedTrade, journalEntries, ASOF } = require("./fixtures");

async function openAdd(page) {
  await openApp(page, { hash: "#view=journaled" });
  await page.locator("#addTradeBtn").click();
  await expect(page.locator("#addDialog")).toBeVisible();
}
async function fill(page, { entry = "0.1", stop = "0.05", target = "0.5", dir = "1" } = {}) {
  await page.locator("#adDir").selectOption(dir);
  await page.locator("#adEntry").fill(entry);
  await page.locator("#adStop").fill(stop);
  await page.locator("#adTarget").fill(target);
  await page.locator("#adNote").fill("Asia low swept, 5m CHoCH, the gate blocked it");
}

test.describe("add a trade the app missed", () => {
  test("a missed trade you did not take is saved as missed and never uses your risk", async ({ page, app }) => {
    await openAdd(page);
    await fill(page);
    await page.locator("#adSaveBtn").click();
    await expect(page.locator("#addDialog")).toBeHidden();
    const [e] = await journalEntries(app);
    expect(e).toMatchObject({ coin: "ALGO", origin: "missed", taken: false, source: "manual", status: "open", riskUsd: null });
    expect(e.id).toMatch(/^MISSED\|ALGO\|/);
    await expect(page.locator("#budgetText")).toHaveText("$0 of $50");
    await expect(page.locator("#mainTable tbody .src.missed")).toHaveText("Missed");
    await page.locator("#tab-live").click();
    await expect(page.locator("#mainTable tbody .row-open")).toHaveCount(0); // a trade you only spotted never sits in Live
  });

  test("ticking 'I took this trade' saves the risk of the grade and counts toward Risk today", async ({ page, app }) => {
    await openAdd(page);
    await fill(page);
    await page.locator("#adGrade").selectOption("A+");
    await page.locator("#adTook").check();
    await page.locator("#adSaveBtn").click();
    await expect(page.locator("#addDialog")).toBeHidden();
    const [e] = await journalEntries(app);
    expect(e).toMatchObject({ origin: "missed", taken: true, riskUsd: 50 });
    const used = await page.evaluate(() => NexusJournal.riskUsedToday(Object.values(journalById), Object.values(journalById)[0].openedAt * 1000));
    expect(used).toBe(50);
    await page.locator("#tab-live").click();
    await expect(page.locator("#mainTable tbody .src.missed")).toHaveText("Missed, taken");
  });

  test("a stop or target on the wrong side is refused with a clear message", async ({ page, app }) => {
    await openAdd(page);
    await fill(page, { entry: "0.1", stop: "0.12", target: "0.2" });
    await page.locator("#adSaveBtn").click();
    await expect(page.locator("#addError")).toContainText("correct sides");
    await expect(page.locator("#addDialog")).toBeVisible();
    expect((await journalEntries(app)).length).toBe(0);
  });

  test("a reward to risk below 1.5R is flagged before saving", async ({ page }) => {
    await openAdd(page);
    await fill(page, { entry: "0.1", stop: "0.09", target: "0.105" });
    await expect(page.locator("#adRR")).toContainText("Below the 1.5R minimum");
  });
});

test.describe("trades of one coin stay apart", () => {
  test("two trades on the same coin and day get their own number and different keys", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|first", time: ASOF - 5 * 3600000, sess: "London" }, "closed");
    await seedTrade(app, { id: "ALGO|second", time: ASOF - 2 * 3600000, sess: "NYAM", dir: -1, stop: 0.09985, target: 0.09559 }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await expect(page.locator("#mainTable tbody tr[data-k]")).toHaveCount(2);
    const tags = await page.locator("#mainTable tbody tr[data-k]").evaluateAll((rows) => rows.map((r) => r.querySelector(".trade-no")?.textContent + "|" + r.querySelector(".row-open").getAttribute("aria-label")));
    expect(tags.sort()).toEqual(["#1|Open ALGO long details, trade 1 of 2 today", "#2|Open ALGO short details, trade 2 of 2 today"]);
    expect(new Set((await journalEntries(app)).map((e) => e.id)).size).toBe(2);
  });

  test("a trade from another day does not change today's numbering", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|yesterday", time: ASOF - 30 * 3600000 }, "closed");
    await seedTrade(app, { id: "ALGO|today", time: ASOF - 2 * 3600000 }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await expect(page.locator("#mainTable tbody tr[data-k]")).toHaveCount(2);
    await expect(page.locator("#mainTable tbody .trade-no")).toHaveCount(0);
  });
});
