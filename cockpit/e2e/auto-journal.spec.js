// Auto-journaling: the app saves every detection by itself, settles trades from candles, and alerts once per valid setup.
const { test, expect, openApp, seedTrade, journalEntries, ASOF } = require("./fixtures");

const ALGO_LONDON_ENTRY = 1789806600000; // 2026-09-19 08:30 UTC, the candle after the signal
const autoEntries = async (app) => (await journalEntries(app)).filter((e) => e.source === "auto");

test.describe("detections are saved by the app", () => {
  test("a detected setup is saved as an auto entry", async ({ page, app }) => {
    await openApp(page, { start: true });
    await expect.poll(async () => (await autoEntries(app)).length).toBe(1);
    const [e] = await autoEntries(app);
    expect(e).toMatchObject({ coin: "ALGO", status: "open", source: "auto" });
  });

  test("an auto entry that can still be entered stays in Enter now after a reload", async ({ page, app }) => {
    await openApp(page, { start: true });
    await expect(page.locator("#enterTable tbody .row-open")).toHaveText(["ALGO"]);
    await expect.poll(async () => (await autoEntries(app)).length).toBe(1);
    await page.reload();
    await expect(page.locator("#enterTable tbody .row-open")).toHaveText(["ALGO"]);
    await expect(page.locator("#tab-history .count")).toHaveText("");
    expect((await autoEntries(app)).length).toBe(1); // reloading never saves it twice
  });

  test("taking an auto-saved setup makes it your trade", async ({ page, app }) => {
    await openApp(page, { start: true });
    await expect.poll(async () => (await autoEntries(app)).length).toBe(1);
    await page.locator("#enterTable .row-open").first().click();
    await expect(page.locator("#notTakenBox")).toBeVisible();
    await expect(page.locator("#openTradeInfo")).toBeHidden();
    await page.locator("#takeTradeBtn").click();
    await expect(page.locator("#announcer")).toContainText("Saved: you are in this trade");
    await expect(page.locator("#openTradeInfo")).toBeVisible();
    const [e] = await journalEntries(app);
    expect(e).toMatchObject({ source: "manual", status: "open" });
    await page.keyboard.press("Escape");
    await expect(page.locator("#enterTable tbody .row-open")).toHaveCount(0);
    await page.locator("#tab-open").click();
    await expect(page.locator("#openTable tbody .row-open")).toHaveText(["ALGO"]); // a trade you are in moves to Open
  });
});

test.describe("trades settle without opening the chart", () => {
  test("an open trade whose target was reached in the candles is closed and listed in History", async ({ page, app }) => {
    const id = await seedTrade(app, { id: "ALGO|settle", time: ALGO_LONDON_ENTRY, entry: 0.0968, stop: 0.0955, target: 0.0985 }, "open");
    await openApp(page, { asof: Date.UTC(2026, 8, 19, 13, 0), hash: "#view=history" });
    await expect.poll(async () => (await journalEntries(app)).find((e) => e.id === id).status, { timeout: 30000 }).toBe("closed");
    const e = (await journalEntries(app)).find((x) => x.id === id);
    expect(e).toMatchObject({ outcome: "win", exitKind: "target" });
    expect(e.exitNote).toMatch(/Closed automatically: price touched the take profit/);
    await expect(page.locator("#historyTable tbody .row-open")).toHaveText(["ALGO"]);
    await expect(page.locator("#tab-history .count")).toHaveText("1");
  });

  test("an open trade whose stop was reached is a loss", async ({ page, app }) => {
    const id = await seedTrade(app, { id: "ALGO|stopped", time: ALGO_LONDON_ENTRY, entry: 0.0985, stop: 0.0978, target: 0.1 }, "open");
    await openApp(page, { asof: Date.UTC(2026, 8, 19, 13, 0), hash: "#view=history" });
    await expect.poll(async () => (await journalEntries(app)).find((e) => e.id === id).status, { timeout: 30000 }).toBe("closed");
    const e = (await journalEntries(app)).find((x) => x.id === id);
    expect(e).toMatchObject({ outcome: "loss", exitKind: "stop" });
    expect(e.rMultiple).toBeLessThan(-1);
  });

  test("a trade that has not reached its stop or target stays open", async ({ page, app }) => {
    const id = await seedTrade(app, { id: "ALGO|quiet", time: ALGO_LONDON_ENTRY, entry: 0.0968, stop: 0.09, target: 0.2 }, "open");
    await openApp(page, { asof: Date.UTC(2026, 8, 19, 13, 0) });
    await page.waitForTimeout(3000);
    expect((await journalEntries(app)).find((e) => e.id === id).status).toBe("open");
  });
});

test.describe("alerts", () => {
  // A stub Notification that records what fires. The seeded ledger turns alerts on (the very first run is silent).
  async function stubAlerts(page) {
    await page.addInitScript(() => {
      window.__notes = [];
      window.Notification = class { constructor(title, o) { window.__notes.push(title + " | " + ((o && o.body) || "")); } static requestPermission() { return Promise.resolve("granted"); } };
      window.Notification.permission = "granted";
      try { if (localStorage.getItem("nexusAlerted") === null) localStorage.setItem("nexusAlerted", '{"_init":1}'); } catch (e) { /* storage blocked */ }
    });
  }
  const notes = (page) => page.evaluate(() => window.__notes);

  test("one alert fires for a valid setup and none again after a reload", async ({ page }) => {
    await stubAlerts(page);
    await openApp(page, { start: true });
    await expect.poll(() => notes(page)).toHaveLength(1);
    expect((await notes(page))[0]).toMatch(/ENTER NOW #1: A\+ Killzone sweep \+ CHoCH Long ALGO \| Entry 0\.097110, stop 0\.095572, take profit 0\.10105 \(2.5R\)\. Expected about [+-]\d\.\d\dR per trade from \d+ similar trades, evidence (supported|mixed|negative|insufficient)\./);
    await page.reload();
    await expect(page.locator("#liveStatus")).toContainText(/checked/i, { timeout: 30000 });
    await page.waitForTimeout(1500);
    expect(await notes(page)).toEqual([]); // the ledger remembers the setup across the reload
    const ledger = await page.evaluate(() => JSON.parse(localStorage.getItem("nexusAlerted")));
    expect(Object.keys(ledger).filter((k) => k.startsWith("ALGO|")).length).toBe(1);
  });

  test("a setup that is still forming does not alert", async ({ page }) => {
    await stubAlerts(page);
    await openApp(page, { start: true, asof: ASOF - 20 * 60000 }); // before the confirmation candle closed
    await page.waitForTimeout(2000);
    expect(await notes(page)).toEqual([]);
  });

  test("the first run with no ledger stays silent about what is already on screen", async ({ page }) => {
    await page.addInitScript(() => {
      window.__notes = [];
      window.Notification = class { constructor(title) { window.__notes.push(title); } static requestPermission() { return Promise.resolve("granted"); } };
      window.Notification.permission = "granted";
    });
    await openApp(page, { start: true });
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => window.__notes)).toEqual([]);
    expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("nexusAlerted"))).length)).toBeGreaterThan(0);
  });
});

test.describe("open in TradingView", () => {
  test("the button shows only once the trade is drawn, and opens the chart", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator("#enterTable .row-open").first().click();
    await expect(page.locator("#detailTvOpenBtn")).toBeHidden();
    await page.locator("#detailTvBtn").click();
    await expect(page.locator("#tvState")).toContainText("Drawn on TradingView");
    await expect(page.locator("#detailTvOpenBtn")).toBeVisible();
    let body;
    await page.route("**/api/tradingview/open", async (route) => { body = JSON.parse(route.request().postData()); await route.continue(); });
    await page.locator("#detailTvOpenBtn").click();
    await expect(page.locator("#announcer")).toContainText("Opened in TradingView");
    expect(body.key).toMatch(/^ALGO\|/);
    expect(Number.isFinite(body.time)).toBe(true);
  });

  test("removing the drawing hides the button again", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator("#enterTable .row-open").first().click();
    await page.locator("#detailTvBtn").click();
    await expect(page.locator("#detailTvOpenBtn")).toBeVisible();
    await page.locator("#detailTvRemoveBtn").click();
    await expect(page.locator("#detailTvOpenBtn")).toBeHidden();
  });

  test("a trade that was never drawn cannot be opened", async ({ page, app }) => {
    const res = await fetch(app.url + "/api/tradingview/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: "nope" }) });
    expect(res.status).toBe(404);
  });
});
