// A trade the Cockpit missed, added by hand: the trader gives prices and time, the Cockpit fills in the rest. It is badged Missed,
// only uses risk when taken with real money, and trades of one coin stay apart.
const { test, expect, openApp, seedTrade, journalEntries, ASOF } = require("./fixtures");

async function openAdd(page) {
  await openApp(page, { hash: "#view=history" });
  await page.locator("#addTradeBtn").click();
  await expect(page.locator("#addDialog")).toBeVisible();
}
async function fill(page, { entry = "0.1", stop = "0.05", target = "0.5", dir = "1" } = {}) {
  await page.locator("#adDir").selectOption(dir);
  await page.locator("#adEntry").fill(entry);
  await page.locator("#adStop").fill(stop);
  await page.locator("#adTarget").fill(target);
  await page.locator("#adNote").fill("Asia low swept, 5m CHoCH");
}

test.describe("add a trade the Cockpit missed", () => {
  test("the dialog only asks for the side, the prices and the time, plus optional screenshot, notes and real money", async ({ page }) => {
    await openAdd(page);
    await expect(page.locator("#adGrade, #adSess")).toHaveCount(0);
    for (const id of ["#adCoin", "#adDir", "#adTime", "#adEntry", "#adStop", "#adTarget", "#adShot", "#adNote"]) await expect(page.locator(id)).toBeVisible();
  });

  test("a paper trade is saved as missed, filled in by the Cockpit, never uses your risk and runs in Open", async ({ page, app }) => {
    await openAdd(page);
    await fill(page);
    await page.locator("#adSaveBtn").click();
    await expect(page.locator("#addDialog")).toBeHidden();
    const [e] = await journalEntries(app);
    expect(e).toMatchObject({ coin: "ALGO", origin: "missed", taken: false, source: "manual", status: "open", sess: "London" });
    expect(e.id).toMatch(/^MISSED\|ALGO\|/);
    expect(e.pattern).toBeTruthy();
    expect(e.pattern).not.toBe("Your own setup");
    expect(e.snapshot.classified).toBeTruthy(); // why, and which rules would have stopped it
    expect(e.context && e.context.structure && e.context.sessions).toBeTruthy(); // the market at that moment
    await page.locator("#tab-open").click();
    await expect(page.locator("#openTable tbody .src.missed")).toHaveText("Missed");
  });

  test("a trade next to the Cockpit's own detection is matched to it and takes its grade", async ({ page, app }) => {
    await openAdd(page);
    await page.locator("#adTime").fill("2026-09-19T10:25"); // Berlin, five minutes before the ALGO London setup confirmed
    await fill(page, { entry: "0.0971", stop: "0.0955", target: "0.0995" });
    await page.locator("#adSaveBtn").click();
    await expect(page.locator("#addDialog")).toBeHidden();
    const [e] = await journalEntries(app);
    expect(e.snapshot.detected).toBe(true);
    expect(e.grade).toBe("A+");
    expect(e.pattern).toBe("Killzone sweep + CHoCH");
  });

  test("saving shows that the Cockpit is working, then says what it found", async ({ page }) => {
    await openAdd(page);
    await fill(page);
    await page.locator("#adSaveBtn").click();
    await expect(page.locator("#announcer")).toContainText(/ALGO added/);
    await expect(page.locator("#activity")).toBeHidden(); // the activity line is gone once the work is done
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
    await expect(page.locator("#adWarn")).toContainText("need at least 1.5R");
  });
});

test.describe("trades of one coin stay apart", () => {
  test("two trades on the same coin and day get their own number and different keys", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|first", time: ASOF - 5 * 3600000, sess: "London" }, "closed");
    await seedTrade(app, { id: "ALGO|second", time: ASOF - 2 * 3600000, sess: "NYAM", dir: -1, stop: 0.09985, target: 0.09559 }, "closed");
    await openApp(page, { hash: "#view=history" });
    await expect(page.locator("#historyTable tbody tr[data-k]")).toHaveCount(2);
    const tags = await page.locator("#historyTable tbody tr[data-k]").evaluateAll((rows) => rows.map((r) => r.querySelector(".trade-no")?.textContent + "|" + r.querySelector(".row-open").getAttribute("aria-label")));
    expect(tags.sort()).toEqual(["#1|Open ALGO long details, trade 1 of 2 that day", "#2|Open ALGO short details, trade 2 of 2 that day"]);
    expect(new Set((await journalEntries(app)).map((e) => e.id)).size).toBe(2);
  });

  test("a trade from another day does not change today's numbering", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|yesterday", time: ASOF - 30 * 3600000 }, "closed");
    await seedTrade(app, { id: "ALGO|today", time: ASOF - 2 * 3600000 }, "closed");
    await openApp(page, { hash: "#view=history" });
    await expect(page.locator("#historyTable tbody tr[data-k]")).toHaveCount(2);
    await expect(page.locator("#historyTable tbody .trade-no")).toHaveCount(0);
  });
});
