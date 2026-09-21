// The journal: take a trade, close it, edit, delete, export. Every test runs against a temporary journal folder, never the real one.
const fs = require("fs");
const path = require("path");
const { test, expect, openApp, seedTrade, journalEntries } = require("./fixtures");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const PNG_URL = "data:image/png;base64," + PNG.toString("base64");
const shots = (app) => { const d = path.join(app.dir, "screenshots"); return fs.existsSync(d) ? fs.readdirSync(d).sort() : []; };

test.describe("taking a trade", () => {
  test("I'm taking this trade saves a running entry with everything the engine saw", async ({ page, app }) => {
    await openApp(page, { start: true });
    await page.locator(".row-open").first().click();
    await expect(page.locator("#notTakenBox")).toBeVisible();
    await page.locator("#takeTradeBtn").click();
    await expect(page.locator("#announcer")).toContainText("Saved as running");
    await expect(page.locator("#notTakenBox")).toBeHidden();
    await expect(page.locator("#openTradeInfo")).toBeVisible();
    const [e] = await journalEntries(app);
    expect(e.status).toBe("open");
    expect(e.coin).toBe("ALGO");
    expect(e.dir).toBe(1);
    expect(e.entry).toBeCloseTo(0.09711, 5);
    expect(e.riskUsd).toBe(50);
    expect(e.grade).toBe("A+");
    expect(e.snapshot.engineVersion).toMatch(/^2026-/);
    expect(e.snapshot.zone.kind).toBe("sweep");
    await expect(page.locator("#tab-live .count")).toHaveText("1"); // your running trade stays in Live
    await expect(page.locator("#tab-journaled .count")).toHaveText("");
  });

  test("the daily risk budget follows what you take", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|budget", riskUsd: 30, time: Date.now() }, "open"); // entered now, so no saved candle can settle it
    await page.goto("/"); // real clock: the trade was opened just now
    await expect(page.locator("#budgetText")).toHaveText("$30 of $50");
    await page.locator(".row-open").first().click();
    await page.locator("#detailEditBtn").click();
    await page.locator("#edRisk").fill("10");
    await page.locator("#edSaveBtn").click();
    await expect(page.locator("#budgetText")).toHaveText("$10 of $50");
    await page.locator("#detailDeleteBtn").click();
    await page.locator("#confirmOk").click();
    await expect(page.locator("#budgetText")).toHaveText("$0 of $50");
  });
});

test.describe("closing a trade", () => {
  test("an outcome is required, then the trade moves to Journaled with its result and screenshot", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|run", time: 1789806600000 }, "open");
    await openApp(page);
    await page.locator(".row-open").first().click();
    await page.locator("#confirmCloseBtn").click();
    await expect(page.locator("#closeStatus")).toHaveText("Choose an outcome first.");
    expect((await journalEntries(app))[0].status).toBe("open");
    await page.locator("#outcomeSelect").selectOption("win");
    await page.locator("#rMultipleInput").fill("1.5");
    await page.locator("#dollarResultInput").fill("75");
    await page.locator("#exitNoteInput").fill("took profit early");
    await page.locator("#exitScreenshotInput").setInputFiles({ name: "exit.png", mimeType: "image/png", buffer: PNG });
    await page.locator("#confirmCloseBtn").click();
    await expect(page.locator("#announcer")).toContainText("Trade closed");
    await expect(page.locator("#dStatus")).toContainText("+1.50R (+$75)");
    const [e] = await journalEntries(app);
    expect(e).toMatchObject({ status: "closed", outcome: "win", rMultiple: 1.5, dollarResult: 75, exitNote: "took profit early", followedRules: true, detectionVerdict: "The setup was right" });
    expect(shots(app)).toEqual(["ALGO_run-exit.png"]);
    await expect(page.locator("#tab-live .count")).toHaveText("");
    await expect(page.locator("#tab-journaled .count")).toHaveText("1");
  });
});

test.describe("editing a trade", () => {
  test("every field can change, and the server recomputes the reward to risk", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|edit" }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await page.locator(".row-open").first().click();
    await page.locator("#detailEditBtn").click();
    await expect(page.locator("#edEntry")).toHaveValue("0.0968");
    await expect(page.locator("#edSumRR")).toHaveText("2.52R");
    await page.locator("#edTarget").fill("0.1");
    await expect(page.locator("#edSumRR")).toHaveText("2.64R"); // live, before saving
    await page.locator("#edCoin").fill("btc");
    await page.locator("#edDir").selectOption("1");
    await page.locator("#edGrade").selectOption("A");
    await page.locator("#edOutcome").selectOption("loss");
    await page.locator("#edR").fill("-1");
    await page.locator("#edUsd").fill("-50");
    await page.locator("#edVerdict").fill("The setup was wrong");
    await page.locator("#edExitNote").fill("stopped out");
    await page.locator("#edSaveBtn").click();
    await expect(page.locator("#announcer")).toContainText("Journal entry saved");
    await expect(page.locator("#editDialog")).toBeHidden();
    const [e] = await journalEntries(app);
    expect(e).toMatchObject({ coin: "BTC", grade: "A", target: 0.1, outcome: "loss", rMultiple: -1, dollarResult: -50, detectionVerdict: "The setup was wrong", exitNote: "stopped out" });
    expect(e.rewardR).toBe(2.64);
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).toContainText("BTC");
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).toContainText("Loss");
  });

  test("bad input shows an error next to the form and saves nothing", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|bad" }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await page.locator(".row-open").first().click();
    await page.locator("#detailEditBtn").click();
    await page.locator("#edEntry").fill("");
    await page.locator("#edSaveBtn").click();
    await expect(page.locator("#edError")).toBeVisible();
    await expect(page.locator("#edError")).toHaveText("Entry must be a number above zero.");
    await expect(page.locator("#edError")).toHaveAttribute("role", "alert");
    await page.locator("#edEntry").fill("0.0968");
    await page.locator("#edStatus").selectOption("closed");
    await page.locator("#edOutcome").selectOption("");
    await page.locator("#edSaveBtn").click();
    await expect(page.locator("#edError")).toHaveText("A closed trade needs an outcome (win, loss or breakeven).");
    expect((await journalEntries(app))[0].entry).toBe(0.0968);
    await page.locator("#edStop").fill("0.2");
    await expect(page.locator("#edWarn")).toContainText("must be");
    await expect(page.locator("#edSum")).toHaveClass(/bad/);
  });

  test("a closed trade can be reopened, which clears its result", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|reopen" }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await page.locator(".row-open").first().click();
    await page.locator("#detailEditBtn").click();
    await page.locator("#edStatus").selectOption("open");
    await page.locator("#edSaveBtn").click();
    await expect(page.locator("#tab-live .count")).toHaveText("1");
    await expect(page.locator("#tab-journaled .count")).toHaveText("");
    const [e] = await journalEntries(app);
    expect(e.status).toBe("open");
    expect(e.outcome == null).toBe(true);
  });

  test("screenshots can be replaced and removed, and the files follow", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|shots", entryScreenshot: PNG_URL }, "closed");
    expect(shots(app)).toEqual(["ALGO_shots-entry.png"]);
    await openApp(page, { hash: "#view=journaled" });
    await page.locator(".row-open").first().click();
    await page.locator("#detailEditBtn").click();
    await expect(page.locator("#edEntryShot")).toBeVisible();
    await page.locator("#edExitFile").setInputFiles({ name: "exit.png", mimeType: "image/png", buffer: PNG });
    await page.locator("#edEntryRemove").check();
    await page.locator("#edSaveBtn").click();
    await expect(page.locator("#editDialog")).toBeHidden();
    expect(shots(app)).toEqual(["ALGO_shots-exit.png"]);
    const [e] = await journalEntries(app);
    expect(e.entryScreenshot).toBeUndefined();
    expect(e.exitScreenshot).toContain("ALGO_shots-exit.png");
    // the saved screenshot is served back to the page
    await page.locator("#detailEditBtn").click();
    await expect(page.locator("#edExitShot")).toBeVisible();
    expect(await page.locator("#edExitShot").evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
  });
});

test.describe("deleting a trade", () => {
  test("names what goes, removes the entry and its screenshot files, and updates the lists", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|gone", entryScreenshot: PNG_URL, exitScreenshot: PNG_URL }, "closed");
    await seedTrade(app, { id: "ALGO|stay", time: 1789700000000 }, "closed");
    expect(shots(app)).toEqual(["ALGO_gone-entry.png", "ALGO_gone-exit.png"]);
    await openApp(page, { hash: "#view=journaled" });
    await expect(page.locator("#tab-journaled .count")).toHaveText("2");
    await page.locator(".row-open").first().click();
    await page.locator("#detailDeleteBtn").click();
    const dialog = page.locator("#confirmDialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("permanently removes ALGO long");
    await expect(dialog).toContainText("The entry screenshot, ALGO_gone-entry.png.");
    await expect(dialog).toContainText("The exit screenshot, ALGO_gone-exit.png.");
    await expect(page.locator("#confirmCancel")).toBeFocused();
    await page.locator("#confirmCancel").click();
    expect((await journalEntries(app)).length).toBe(2);
    await page.locator("#detailDeleteBtn").click();
    await page.locator("#confirmOk").click();
    await expect(page.locator("#announcer")).toContainText("Journal entry deleted");
    await expect(page.locator("#drawer")).toBeHidden();
    await expect(page.locator("#tab-journaled .count")).toHaveText("1");
    expect((await journalEntries(app)).map((x) => x.id)).toEqual(["ALGO|stay"]);
    expect(shots(app)).toEqual([]);
    await expect(page.locator("#mainTable tbody tr[data-k]")).toHaveCount(1);
  });

  test("a trade that is already gone shows the server error and keeps the dialog open", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|late" }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await page.locator(".row-open").first().click();
    await page.locator("#detailDeleteBtn").click();
    await fetch(app.url + "/api/journal?id=" + encodeURIComponent("ALGO|late"), { method: "DELETE" });
    await page.locator("#confirmOk").click();
    await expect(page.locator("#confirmError")).toBeVisible();
    await expect(page.locator("#confirmError")).toContainText("no such trade");
    await expect(page.locator("#confirmDialog")).toBeVisible();
  });

  test("the journal survives a reload", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|keep" }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    await page.reload();
    await expect(page.locator("#mainTable tbody tr[data-k]")).toHaveCount(1);
  });
});

test.describe("exporting", () => {
  test("Export downloads the whole journal as a JSON file", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|one" }, "closed");
    await seedTrade(app, { id: "ALGO|two", time: 1789700000000 }, "closed");
    await openApp(page, { hash: "#view=journaled" });
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("#exportBtn").click()]);
    expect(download.suggestedFilename()).toMatch(/^nexus-journal-\d{4}-\d{2}-\d{2}\.json$/);
    const data = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
    expect(data.map((x) => x.id).sort()).toEqual(["ALGO|one", "ALGO|two"]);
  });
});

test.describe("the server", () => {
  test("a broken journal file is restored from the backup and kept aside, the page still loads", async ({ page, app }) => {
    await seedTrade(app, { id: "ALGO|x" }, "closed");
    await seedTrade(app, { id: "ALGO|y" }, "closed"); // the second save makes the backup hold the first trade
    fs.writeFileSync(path.join(app.dir, "journal.json"), "{not json");
    await openApp(page, { hash: "#view=journaled" });
    await expect(page.locator("#mainTable tbody tr[data-k]")).toHaveCount(1); // the backup, one step back
    expect(fs.readdirSync(app.dir).some((n) => n.startsWith("journal.corrupt-"))).toBe(true); // the broken file is not thrown away
    await expect(page.locator("#announcer")).not.toContainText(/Could not load the journal/);
  });

  test("a broken journal file with no backup opens an empty journal and keeps the broken file", async ({ page, app }) => {
    fs.writeFileSync(path.join(app.dir, "journal.json"), "{not json");
    await openApp(page, { hash: "#view=journaled" });
    await expect(page.locator("#mainTable tbody tr.empty")).toBeVisible();
    expect(fs.readdirSync(app.dir).some((n) => n.startsWith("journal.corrupt-"))).toBe(true);
  });
});
