// Trust in Enter now, the Progress section, and the indicator layers on the chart.
const { test, expect, openApp, seedTrade } = require("./fixtures");
const fs = require("fs");
const path = require("path");

// One nightly run in the temporary data folder: a snapshot, the findings and the study with a ready idea and an estimate.
function seedNight(dir) {
  const date = "2026-09-18";
  fs.writeFileSync(path.join(dir, "progress.json"), JSON.stringify([{ date, engineVersion: "2026-09-24-a", backtest: { trades: 5514, netR: -0.048, winRate: 0.4 }, ranking: { takeTrades: 161, takeR: 0.196 }, journal: { closed: 1, netR: 1 }, study: { ready: 1, promising: 0 } }]));
  fs.mkdirSync(path.join(dir, "nightly", date), { recursive: true });
  fs.writeFileSync(path.join(dir, "nightly", date, "findings.md"), "# Findings 2026-09-18\n\n## In one line\nNo change tonight.\n");
  fs.writeFileSync(path.join(dir, "nightly", date, "improvement-study.json"), JSON.stringify({ engineVersion: "2026-09-24-a", days: 700, control: { trades: 5514, exp: -0.048, winRate: 0.4, holdoutTrades: 4500, holdoutExp: -0.138 },
    candidates: [{ name: "only A+, and skip a mixed 4H trend", set: "skipWhen=grade-A+trend4h-mixed", kind: "setting", verdict: "ready", gain: 0.084, holdoutGain: 0.015, exp: 0.035, blocksWon: 4, recentR: 0.172, winRate: 0.435, trades: 1456 },
      { name: "skip trades with: entry right at a level", set: "skip entry-at-level", kind: "filter (estimate)", verdict: "promising", gain: 0.03, holdoutGain: 0.01, exp: -0.02, blocksWon: 2, recentR: 0.01, winRate: 0.41, trades: 3000 }],
    summary: { ready: ["only A+, and skip a mixed 4H trend"], promising: [] } }));
  return date;
}

test.describe("evidence", () => {
  test("every setup you can enter shows its evidence, expected R and sample, with the three periods in the tooltip", async ({ page }) => {
    await openApp(page, { start: true });
    const cell = page.locator("#enterTable tbody tr[data-k]").first().locator("td.col-trust");
    await expect(cell.locator(".evidence")).toHaveText(/^(Supported|Mixed|Negative|Insufficient)$/);
    await expect(cell.locator(".trust-exp")).toHaveText(/^[+-]\d\.\d\dR · n \d+$/);
    expect(await cell.locator(".evidence").getAttribute("title")).toMatch(/comparable trades.*Holdout.*Recent 90 days.*an estimate, not a promise/);
  });

  test("no setup is faded or labeled with a one-word verdict", async ({ page }) => {
    await openApp(page, { start: true });
    const row = page.locator("#enterTable tbody tr[data-k]").first();
    expect(await row.evaluate((tr) => tr.classList.contains("dim"))).toBe(false);
    await expect(page.locator("#enterTable tbody")).not.toContainText(/(Take|Maybe|Skip)/);
  });
});

test.describe("progress", () => {
  test("the Evidence tab shows the journal result, the chart, what was tested, the provisional candidates and the research status", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|p1" }, "closed");
    await openApp(page, { hash: "#tab=progress" });
    await expect(page.locator("#progressTab")).toBeVisible();
    await expect(page.locator("#tabProgressBtn")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".pr-tiles .stat").first()).toContainText("Journal result");
    await expect(page.locator(".pr-chart")).toBeVisible();
    await expect(page.locator("#prLiveH")).toHaveText("What was tested and changed");
    await expect(page.locator("#prShH")).toHaveText("Provisional candidates, forward record");
    await expect(page.locator("#prResH")).toContainText("Research status");
    await expect(page.locator("#progressBody")).toContainText("counts as promising, not proven");
    await page.locator("#tabLiveBtn").click();
    await expect(page).not.toHaveURL(/tab=progress/);
  });
});

test.describe("nightly runs and your decisions", () => {
});

test.describe("chart layers", () => {
  test("swings, CHoCH and BOS and the EMAs can be turned off and the choice is remembered", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator("#enterTable .row-open").first().click();
    await page.waitForFunction(() => chart.lay);
    // the layer toggles sit in the Indicators menu, which opens under its button and closes with Escape
    await expect(page.locator("#layersPanel")).toBeHidden();
    await page.locator("#layersBtn").click();
    await expect(page.locator("#layersBtn")).toHaveAttribute("aria-expanded", "true");
    const ema = page.locator('.layers [data-layer="ema"]');
    await expect(ema).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => { const i = chart.indicators(); return !!i && i.ov.ema.length > 0 && i.table.rows.length === 7; })).toBe(true);
    await ema.click();
    await expect(ema).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Escape");
    await expect(page.locator("#layersPanel")).toBeHidden();
    await expect(page.locator("#drawer")).toBeVisible(); // Escape closed the menu, not the trade window
    await page.reload();
    await page.waitForFunction(() => chart.lay);
    await expect(page.locator('.layers [data-layer="ema"]')).toHaveAttribute("aria-pressed", "false");
  });

  test("the Market Direction Table describes the market at the entry of the trade", async ({ page }) => {
    await openApp(page, { start: true });
    await page.locator("#enterTable .row-open").first().click();
    await page.waitForFunction(() => chart.lay && chart.indicators());
    const t = await page.evaluate(() => { const tb = chart.indicators().table; return { label: tb.label, rows: tb.rows.length, at: berlinHM(confirmedAt(chart.row)) }; });
    expect(t.label).toBe("At entry " + t.at);
    expect(t.rows).toBe(7); // Weekly, Daily, 4H, 1H, 15m, 5m and 1m
  });
});
