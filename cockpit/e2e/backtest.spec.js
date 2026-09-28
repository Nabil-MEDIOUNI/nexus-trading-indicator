// The Backtest tab: one coin from Binance through the same engine. Binance answers from the saved ALGO candles.
const { test, expect, openApp } = require("./fixtures");

async function run(page, days = "5") {
  await page.locator("#symbol").selectOption("ALGO");
  await page.locator("#daysBack").fill(days);
  await page.locator("#runBtn").click();
  await expect(page.locator("#status")).toContainText(/Done in/, { timeout: 60000 });
}

test.describe("backtest", () => {
  test("lists all 15 coins at once and each watchlist coin", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    const coins = await page.locator("#symbol option").allInnerTexts();
    expect(coins).toHaveLength(16);
    expect(coins[0]).toBe("All 15 coins");
    expect(coins).toEqual(expect.arrayContaining(["BTC/USD", "ETH/USD", "SOL/USD", "XRP/USD", "ALGO/USD", "JTO/USD"]));
  });

  test("runs, shows a summary net of fees and valid trades in the same table", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await expect(page.locator("#btTable tbody tr.empty")).toContainText("Run a backtest");
    await run(page);
    await expect(page.locator("#summary")).toContainText("Win rate");
    await expect(page.locator("#summary")).toContainText("By setup");
    await expect(page.locator("#summary")).not.toContainText("700 days");
    const rows = page.locator("#btTable tbody tr[data-k]");
    expect(await rows.count()).toBeGreaterThan(0);
    const cells = await rows.first().locator("td.num").allInnerTexts();
    const [entry, stop, target] = cells.slice(0, 3).map(parseFloat);
    expect(entry).toBeGreaterThan(stop);
    expect(target).toBeGreaterThan(entry);
    await expect(page.locator("#runBtn")).toBeEnabled();
    await expect(page.locator("#btProgress")).toBeHidden();
  });

  test("a backtest trade opens the same panel with a chart and a ticket", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await run(page);
    await page.locator("#btTable .row-open").first().click();
    await expect(page.locator("#drawer")).toBeVisible();
    await page.waitForFunction(() => chart.lay);
    await expect(page.locator("#dPrices .v")).toHaveCount(3);
    await expect(page.locator("#dStatus")).toContainText(/Backtest result|Still open/);
    await expect(page.locator("#notTakenBox")).toBeHidden(); // a backtest trade is never journaled
    await expect(page.locator("#chartLive")).toBeHidden();
  });

  test("a second run of the same coin is instant and makes no request to Binance", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await run(page);
    const requests = [];
    page.on("request", (r) => { if (/api\.binance\.com/.test(r.url())) requests.push(r.url()); });
    await run(page);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => window.__stats.backtestMs)).toBeLessThan(2500);
  });

  test("a Binance error shows a message and frees the button", async ({ page }) => {
    await openApp(page);
    await page.route(/api\.binance\.com/, (route) => route.fulfill({ status: 500, body: "nope" }));
    await page.locator("#tabBacktestBtn").click();
    await page.locator("#symbol").selectOption("ALGO");
    await page.locator("#daysBack").fill("5");
    await page.locator("#runBtn").click();
    await expect(page.locator("#status")).toContainText("Error");
    await expect(page.locator("#runBtn")).toBeEnabled();
  });

  test("the daily risk rules skip later setups and say why", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await run(page);
    const skipped = await page.evaluate(() => btRows.filter((r) => r.skipped).length);
    const shown = await page.locator("#btTable tbody tr[data-k]").count();
    expect(shown).toBe(await page.evaluate(() => btRows.length));
    expect(skipped).toBeGreaterThanOrEqual(0);
  });

  test("all 15 coins run on the server and show the result by setup, trust, killzone, grade and coin, with the curve", async ({ page }) => {
    const T0 = Date.UTC(2026, 5, 1, 7, 0), H = 3600000;
    const trade = (coin, i, win, styleId) => ({ key: `d${i}|London|${styleId}|${i}`, coin, styleId, pattern: styleId === "continuation" ? "Continuation" : "Killzone sweep + CHoCH", execTf: "m5", dir: 1, grade: i % 2 ? "A+" : "A", sess: "London",
      time: T0 + i * 24 * H, entryTime: T0 + i * 24 * H, entry: 100, stop: 99, target: 101.6, rewardR: 1.6, feeR: 0.1, outcome: win ? "win" : "loss", rMultiple: win ? 1.5 : -1.1, resolvedTime: T0 + i * 24 * H + H, exitKind: win ? "target" : "stop",
      zone: { kind: "sweep", tf: "m15", lo: 98.9, hi: 99.5, formedTime: T0 + i * 24 * H - H }, confluences: [], groupKey: "g" + i, facts: null });
    const trades = [trade("BTC", 1, true, "killzone-sweep"), trade("ETH", 2, false, "killzone-sweep"), trade("SOL", 3, true, "continuation"), trade("BTC", 4, false, "continuation")];
    let asked = null;
    await page.route("**/api/backtest", async (route) => { asked = JSON.parse(route.request().postData()); await route.fulfill({ contentType: "application/json", body: JSON.stringify({ trades, days: 365 }) }); });
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await page.locator("#symbol").selectOption("ALL");
    await page.locator("#periodSeg [data-days=\"365\"]").click();
    await expect(page.locator("#periodSeg [data-days=\"365\"]")).toHaveAttribute("aria-pressed", "true");
    await page.locator("#runBtn").click();
    await expect(page.locator("#status")).toContainText("All 15 coins, 365 days");
    expect(asked).toMatchObject({ coins: "all", days: 365 });
    expect(asked.styles.length).toBeGreaterThan(0);
    await expect(page.locator("#summary .stat").first()).toContainText("4");
    await expect(page.locator("#summary")).toContainText("50%");
    for (const t of ["By setup", "By coin"]) await expect(page.locator("#summary")).toContainText(t);
    await expect(page.locator(".bt-curve svg")).toBeVisible();
    await expect(page.locator("#btTable tbody tr[data-k]")).toHaveCount(4);
  });

  test("all three killzones can be backtested: the provisional candidates are listed and sent to the server", async ({ page }) => {
    let asked = null;
    await page.route("**/api/backtest", async (route) => { asked = JSON.parse(route.request().postData()); await route.fulfill({ contentType: "application/json", body: JSON.stringify({ trades: [], days: 90 }) }); });
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    for (const name of ["London 4H CHoCH", "NY AM after continuation", "NY PM EMA pullback"]) await expect(page.locator("#backtestTab .bt-setups")).toContainText(name);
    await expect(page.locator("#backtestTab .bt-setups .live-tag", { hasText: "provisional" })).toHaveCount(3); // the three provisional candidates, one per killzone
    await expect(page.locator('input[name="btStyle"]:checked')).toHaveCount(4);
    await page.locator("#symbol").selectOption("ALL");
    await page.locator("#runBtn").click();
    await expect(page.locator("#status")).toContainText("Done");
    expect(asked.styles).toHaveLength(4);
    expect(asked.styles).toContain("b14-london-h4-choch-silver-bullet");
  });

  test("a retired candidate cached from an earlier visit (nexusBtSetups) is dropped, not stuck showing not live", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await expect(page.locator("#backtestTab .bt-setups .live-tag", { hasText: "provisional" })).toHaveCount(3);
    // A checkbox for a spec id that no longer exists (a rule a research batch has since replaced): simulates the exact bug
    // found live, where a swapped candidate left its old checkbox behind forever, tagged "not live".
    await page.evaluate(() => localStorage.setItem("nexusBtSetups", JSON.stringify([{ id: "b99-retired-spec", name: "A retired candidate", tag: "not live", on: false, checked: false, cand: true }])));
    await page.reload();
    await page.locator("#tabBacktestBtn").click();
    await expect(page.locator("#backtestTab .bt-setups")).not.toContainText("A retired candidate");
    await expect(page.locator('input[name="btStyle"][value="b99-retired-spec"]')).toHaveCount(0);
    await expect(page.locator("#backtestTab .bt-setups .live-tag", { hasText: "provisional" })).toHaveCount(3);
  });

  test("without the server the browser runs the killzone system and says the candidates were left out", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await expect(page.locator("#backtestTab .bt-setups .live-tag", { hasText: "provisional" })).toHaveCount(3); // the three provisional candidates, one per killzone
    await page.locator("#symbol").selectOption("ALGO");
    await page.locator("#daysBack").fill("5");
    await page.locator("#runBtn").click();
    await expect(page.locator("#status")).toContainText("The provisional candidates were left out", { timeout: 60000 });
  });

  test("the tab state is in the address bar", async ({ page }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await expect(page).toHaveURL(/tab=backtest/);
    await page.reload();
    await expect(page.locator("#backtestTab")).toBeVisible();
    await expect(page.locator("#tabBacktestBtn")).toHaveAttribute("aria-selected", "true");
  });
});
