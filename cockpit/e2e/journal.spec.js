// The journal of trades logged by hand: the two lists, adding, editing, closing by hand, deleting, closing at a level by itself,
// the History filters and the export.
const { test, expect, openApp, seedTrade, journalEntries, ASOF, ALGO } = require("./fixtures");

const MS5 = 300000;
// A trade whose take profit the saved ALGO candles really reached after its entry, so the app must close it by itself: a long
// when price rose after the entry, a short when it fell. The stop is far away on the other side.
function touchedTrade() {
  const time = ASOF - 3 * 3600000, bars = ALGO.m5.filter((b) => b.time >= time && b.time + MS5 <= ASOF);
  const entry = bars[0].open, high = Math.max(...bars.map((b) => b.high)), low = Math.min(...bars.map((b) => b.low));
  const up = high - entry, down = entry - low;
  expect(Math.max(up, down)).toBeGreaterThan(0); // price moved after the entry, otherwise this test would prove nothing
  return up >= down ? { time, dir: 1, entry, stop: entry * 0.5, target: entry + up * 0.5 } : { time, dir: -1, entry, stop: entry * 2, target: entry - down * 0.5 };
}

test.describe("the lists", () => {
  test("an empty journal says so in both lists", async ({ page }) => {
    await openApp(page);
    await expect(page.locator("#openTable tbody")).toContainText("No open trades");
    await page.locator("#jrClosed").scrollIntoViewIfNeeded(); // D148: Closed is a block of the Journal, always there
    await expect(page.locator("#historyTable tbody")).toContainText("No closed trades yet");
  });

  test("each list's heading lines up with its toolbar, off the card's edge (2026-11-06)", async ({ page }) => {
    await openApp(page);
    await expect(page.locator("#viewTotals")).toContainText("trades running");
    for (const [h, totals] of [["#jrOpenH", "#viewTotals"], ["#jrClosedH", "#histTotals"]]) {
      const [text, bar, card] = await page.evaluate(([a, b]) => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector(a).firstChild);
        return [range.getBoundingClientRect().left, document.querySelector(b).getBoundingClientRect().left, document.querySelector(a).closest(".jr-block").getBoundingClientRect().left];
      }, [h, totals]);
      expect(Math.abs(text - bar), `${h} starts where its toolbar starts`).toBeLessThanOrEqual(1);
      expect(text - card, `${h} is in from the card's edge`).toBeGreaterThanOrEqual(12);
    }
  });

  test("a running trade is in Open, a closed one in Closed, each counted on its heading", async ({ app, page }) => {
    await seedTrade(app, { id: "TRADE|ALGO|run" }, "open");
    await seedTrade(app, { id: "TRADE|ALGO|done" }, "closed");
    await openApp(page);
    await expect(page.locator("#openTable tbody tr[data-k]")).toHaveCount(1);
    await expect(page.locator('[data-count="open"]')).toHaveText("1");
    await expect(page.locator('[data-count="history"]')).toHaveText("1");
    await page.locator("#jrClosed").scrollIntoViewIfNeeded(); // D148: Closed is a block of the Journal, always there
    const row = page.locator("#historyTable tbody tr[data-k]");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Take profit");
    await expect(row).toContainText("+2.52R");
    await expect(page.locator("#histTotals")).toContainText("+2.52R");
  });

  test("the History search and the coin and exit filters narrow the list", async ({ app, page }) => {
    await seedTrade(app, { id: "TRADE|ALGO|a", entryNote: "clean retrace" });
    await seedTrade(app, { id: "TRADE|ALGO|b", entryNote: "late entry" });
    await openApp(page, { hash: "#view=history" });
    await expect(page.locator("#historyTable tbody tr[data-k]")).toHaveCount(2);
    await page.locator("#fSearch").fill("retrace");
    await expect(page.locator("#historyTable tbody tr[data-k]")).toHaveCount(1);
    await page.locator("#fSearch").fill("");
    await page.locator("#fExit").selectOption("stop");
    await expect(page.locator("#historyTable tbody")).toContainText("No closed trades yet");
    await page.locator("#fExit").selectOption("");
    await page.locator("#fCoin").selectOption("BTC");
    await expect(page.locator("#historyTable tbody tr[data-k]")).toHaveCount(0);
  });
});

test.describe("adding a trade", () => {
  test("the dialog shows the reward to risk live and saves a trade logged by hand", async ({ app, page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "Add trade" }).click();
    const dlg = page.locator("#addDialog");
    await expect(dlg.getByRole("heading", { name: "Add trade" })).toBeVisible();
    await dlg.locator("#adCoin").selectOption("ALGO");
    await dlg.locator("#adEntry").fill("0.0968");
    await dlg.locator("#adStop").fill("0.05");
    await dlg.locator("#adTarget").fill("0.5");
    await expect(dlg.locator("#adSumRR")).toHaveText(/R$/);
    await dlg.locator("#adNote").fill("my own read");
    await dlg.locator("#adSetup").fill("London Asia Sweep, 5m CHoCH 0.5"); // D143: the ledger's fields
    await dlg.locator("#adEmotions").fill("calm, rushed");
    await dlg.locator("#adMistakes").fill("none");
    await dlg.getByRole("button", { name: "Add trade" }).click();
    await expect(dlg).not.toBeVisible();
    await expect(page.locator("#openTable tbody tr[data-k]")).toHaveCount(1);
    const [e] = await journalEntries(app);
    expect(e).toMatchObject({ coin: "ALGO", dir: 1, entry: 0.0968, stop: 0.05, target: 0.5, source: "manual", status: "open", entryNote: "my own read", setup: "London Asia Sweep, 5m CHoCH 0.5", emotions: ["calm", "rushed"], mistakes: [] });
    await page.locator("#openTable tbody tr[data-k]").first().click();
    await expect(page.locator("#tradeMeta")).toContainText("Setup: London Asia Sweep, 5m CHoCH 0.5. Felt: calm, rushed.");
  });

  test("a stop on the wrong side is refused with a clear message and nothing is saved", async ({ app, page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "Add trade" }).click();
    await page.locator("#adEntry").fill("0.0968");
    await page.locator("#adStop").fill("0.1");
    await page.locator("#adTarget").fill("0.12");
    await expect(page.locator("#adWarn")).toContainText("the stop must be below the entry");
    await page.locator("#addDialog").getByRole("button", { name: "Add trade" }).click();
    await expect(page.locator("#addError")).toContainText("correct sides");
    expect(await journalEntries(app)).toEqual([]);
  });
});

test.describe("a trade closes", () => {
  test("by itself the moment price touches its take profit", async ({ app, page }) => {
    const t = touchedTrade();
    await seedTrade(app, { id: "TRADE|ALGO|touch", ...t }, "open");
    await openApp(page);
    await expect.poll(async () => (await journalEntries(app))[0].status).toBe("closed");
    const [e] = await journalEntries(app);
    expect(e).toMatchObject({ outcome: "win", exitKind: "target", autoSettled: true });
    expect(e.resolvedTime).toBeGreaterThanOrEqual(t.time);
    await page.locator("#jrClosed").scrollIntoViewIfNeeded(); // D148: Closed is a block of the Journal, always there
    await expect(page.locator("#historyTable tbody tr[data-k]")).toContainText("Take profit");
  });

  test("by hand at an exit price, the result follows from the price", async ({ app, page }) => {
    await seedTrade(app, { id: "TRADE|ALGO|hand" }, "open");
    await openApp(page);
    await page.locator("#openTable .row-open").click();
    await page.locator("#exitPriceInput").fill("0.1");
    await expect(page.locator("#exitPreview")).toHaveText(/^Result: \+/);
    await page.getByRole("button", { name: "Save and close trade" }).click();
    await expect.poll(async () => (await journalEntries(app))[0].status).toBe("closed");
    const [e] = await journalEntries(app);
    expect(e.exitPrice).toBe(0.1);
    expect(e.manualOverride).toBe(true);
    expect(e.rMultiple).toBeGreaterThan(0);
  });
});

test.describe("editing and deleting", () => {
  test("an edit saves the new prices and the server recomputes the reward to risk", async ({ app, page }) => {
    await seedTrade(app, { id: "TRADE|ALGO|edit" }, "open");
    await openApp(page);
    await page.locator("#openTable .menu-btn").click();
    await page.getByRole("menuitem", { name: "Edit journal entry" }).click();
    await page.locator("#edTarget").fill("0.6");
    await page.locator("#edExitNote").fill("moved nothing");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.locator("#editDialog")).not.toBeVisible();
    const [e] = await journalEntries(app);
    expect(e.target).toBe(0.6);
    expect(e.rewardR).toBeCloseTo((0.6 - 0.0968) / (0.0968 - 0.05), 1);
  });

  test("delete asks first, Keep changes nothing, Delete removes the trade", async ({ app, page }) => {
    await seedTrade(app, { id: "TRADE|ALGO|del" }, "closed");
    await openApp(page, { hash: "#view=history" });
    await page.locator("#historyTable .menu-btn").click();
    await page.getByRole("menuitem", { name: "Delete journal entry" }).click();
    await page.getByRole("button", { name: "Keep the trade" }).click();
    expect(await journalEntries(app)).toHaveLength(1);
    await page.locator("#historyTable .menu-btn").click();
    await page.getByRole("menuitem", { name: "Delete journal entry" }).click();
    await page.getByRole("button", { name: "Delete trade" }).click();
    await expect(page.locator("#historyTable tbody")).toContainText("No closed trades yet");
    expect(await journalEntries(app)).toEqual([]);
  });
});

test("Export downloads the journal as JSON", async ({ app, page }) => {
  await seedTrade(app, { id: "TRADE|ALGO|exp" }, "closed");
  await openApp(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export" }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^nexus-journal-\d{4}-\d{2}-\d{2}\.json$/);
});
