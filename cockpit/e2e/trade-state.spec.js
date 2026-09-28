// The status, the panel and the chart read one trade state. A decided trade shows the same result and the same candle everywhere,
// and a running trade is never drawn as decided (the "stop hit but price never got there" report).
const { test, expect, openApp, seedTrade, journalEntries } = require("./fixtures");

const ENTRY = Date.UTC(2026, 8, 19, 8, 30); // 10:30 Berlin, the ALGO London setup
const AFTER = Date.UTC(2026, 8, 19, 13, 0); // by then the take profit of 0.0985 has been reached in the candles
const TFS = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000 };

async function openTradePanel(page) {
  await page.locator(".tbl-wrap:not([hidden]) .row-open").first().click();
  await expect(page.locator("#chartOv")).toBeVisible();
  await page.waitForFunction(() => chart.lay);
}

test.describe("one state for the table, the panel and the chart", () => {
  test("a decided trade: same result in the table and journal, the marker on the deciding candle in every timeframe, the box ends there", async ({ page, app }) => {
    const id = await seedTrade(app, { id: "ALGO|decided", time: ENTRY, entry: 0.0968, stop: 0.0955, target: 0.0985 }, "open");
    await openApp(page, { asof: AFTER, hash: "#view=history" });
    await expect.poll(async () => (await journalEntries(app)).find((e) => e.id === id).status, { timeout: 30000 }).toBe("closed");
    const saved = (await journalEntries(app)).find((e) => e.id === id);
    expect(saved.outcome).toBe("win");
    expect(saved.autoSettled).toBe(true);
    expect(Number.isFinite(saved.resolvedTime)).toBe(true);
    expect(saved.resolvedTime).toBeGreaterThan(ENTRY);
    const row = page.locator("#historyTable tbody tr[data-k]").first();
    await expect(row.locator(".exit")).toHaveText("Take profit");
    await expect(row.locator(".col-result .money")).toHaveClass(/win/);
    await openTradePanel(page);
    for (const tf of Object.keys(TFS)) {
      await page.locator(`#tfTabs [data-tf="${tf}"]`).click();
      await page.waitForFunction((t) => chart.tf === t && chart.lay && chart.marks, tf);
      const m = await page.evaluate(() => {
        const bars = chart.bars, r = chart.row, hit = bars.findIndex((b, i) => b.time <= r.resolvedTime && (i === bars.length - 1 || bars[i + 1].time > r.resolvedTime));
        return { outcome: r.outcome, resolved: r.resolvedTime, hitBar: hit >= 0 ? bars[hit].time : null, endIdx: chart.marks.endIdx, boxEnd: chart.marks.boxEnd, plotRight: chart.marks.plotRight, xHit: chart.lay.xc(hit) };
      });
      expect(m.outcome, tf).toBe("win");
      expect(m.resolved, tf).toBe(saved.resolvedTime);
      expect(m.hitBar, tf).not.toBeNull();
      expect(m.hitBar, tf).toBeLessThanOrEqual(saved.resolvedTime);
      expect(saved.resolvedTime, tf).toBeLessThan(m.hitBar + TFS[tf]); // the marker candle contains the deciding 5m candle
      expect(m.boxEnd, `${tf}: the box stops at the deciding candle`).toBeCloseTo(Math.min(m.plotRight, m.xHit), 0);
      if (m.xHit < m.plotRight - 2) expect(m.boxEnd, tf).toBeLessThan(m.plotRight);
    }
  });

  test("a running trade whose stop was touched only BEFORE the entry is drawn running, in every timeframe", async ({ page, app }) => {
    // Entered at 08:30 with the stop just under the price that traded before the entry. Nothing after the entry reached it.
    await seedTrade(app, { id: "ALGO|running", source: "manual", time: ENTRY, entry: 0.0968, stop: 0.09, target: 0.5 }, "open");
    await openApp(page, { asof: AFTER, hash: "#view=open" }); // a running trade you took sits in Open
    await page.waitForTimeout(2500);
    await expect(page.locator("#openTable tbody tr[data-k]").first()).toContainText("Taken");
    expect((await journalEntries(app))[0].status).toBe("open");
    await openTradePanel(page);
    for (const tf of Object.keys(TFS)) {
      await page.locator(`#tfTabs [data-tf="${tf}"]`).click();
      await page.waitForFunction((t) => chart.tf === t && chart.lay && chart.marks, tf);
      const m = await page.evaluate(() => ({ outcome: chart.row.outcome, resolved: chart.row.resolvedTime, end: chart.row.endAt, boxEnd: chart.marks.boxEnd, plotRight: chart.marks.plotRight }));
      expect(m.outcome, tf).toBe("open");
      expect(m.resolved, tf).toBeNull();
      expect(m.boxEnd, `${tf}: a running trade is drawn to the newest candle`).toBe(m.plotRight);
    }
  });

  test("the status, the panel text and the chart never disagree about a stopped trade", async ({ page, app }) => {
    const id = await seedTrade(app, { id: "ALGO|stopped", time: ENTRY, entry: 0.0985, stop: 0.0978, target: 0.1 }, "open");
    await openApp(page, { asof: AFTER, hash: "#view=history" });
    await expect.poll(async () => (await journalEntries(app)).find((e) => e.id === id).status, { timeout: 30000 }).toBe("closed");
    const row = page.locator("#historyTable tbody tr[data-k]").first();
    await expect(row.locator(".exit")).toHaveText("Stop loss");
    await expect(row.locator(".col-result .money")).toHaveClass(/loss/);
    await openTradePanel(page);
    const m = await page.evaluate(() => ({ outcome: chart.row.outcome, resolved: chart.row.resolvedTime }));
    expect(m.outcome).toBe("loss");
    expect(Number.isFinite(m.resolved)).toBe(true);
  });

  test("a result saved by hand is never overwritten by the automatic settling", async ({ page, app }) => {
    const id = await seedTrade(app, { id: "ALGO|hand", time: ENTRY, entry: 0.0968, stop: 0.0955, target: 0.0985 }, "open");
    // The trader closes it by hand as a loss although the candles say win.
    await fetch(app.url + "/api/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status: "closed", outcome: "loss", rMultiple: -1 }) });
    await openApp(page, { asof: AFTER, hash: "#view=history" });
    await page.waitForTimeout(3000);
    const e = (await journalEntries(app)).find((x) => x.id === id);
    expect(e).toMatchObject({ status: "closed", outcome: "loss", manualOverride: true });
    const row = page.locator("#historyTable tbody tr[data-k]").first();
    await expect(row.locator(".exit")).toHaveText("Closed by hand"); // not called a stop or a take profit
    await expect(row.locator(".col-result .money")).toHaveClass(/loss/);
  });
});

// Regression (2026-09-24, XRP): a trade that hit its stop showed a green "Live" and "Watching" while the Cockpit was only checking
// what price did after the exit. A closed trade must never read as running, anywhere.
test.describe("a closed trade never reads as running", () => {
  test("while the after-exit check runs, the list, the banner and the chart all say it is closed", async ({ page, app }) => {
    // closed at its take profit an hour ago, so the 3 hour check after the exit is still running
    await seedTrade(app, { id: "ALGO|closed-checking", source: "manual", time: Date.UTC(2026, 8, 19, 6, 0) }, "closed");
    await openApp(page, { asof: Date.UTC(2026, 8, 19, 8, 0), hash: "#view=history" });
    const row = page.locator("#historyTable tbody tr[data-k]").first();
    await expect(row.locator(".exit")).toHaveText("Take profit");
    await row.locator(".row-open").click();
    await expect(page.locator("#dStatus")).toContainText("Take profit hit");
    await expect(page.locator("#dStatus")).toContainText("The trade is closed");
    const bar = await page.locator("#chartLive").evaluate((e) => (e.hidden ? "" : e.textContent));
    expect(bar).not.toMatch(/\bLive\b/);
    const panel = await page.locator("#drawer").innerText();
    expect(panel).not.toMatch(/\bWatching\b|\bRunning\b|You are in this trade|Still open/);
  });
});
