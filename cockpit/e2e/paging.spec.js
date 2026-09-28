// A long journal draws its first page only, the totals still count every trade, and Show more adds the next page.
const { test, expect, openApp, ASOF } = require("./fixtures");

test("a journal of 120 trades shows 50 rows, counts all 120 and pages on request", async ({ page, app }) => {
  test.setTimeout(120000);
  // a busy scratch server can drop a connection, so every save is checked and tried again
  const post = async (body) => {
    for (let i = 0; i < 5; i++) {
      try { const r = await fetch(app.url + "/api/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); if (r.ok) return; } catch (e) { /* try again */ }
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error("could not save " + body.id);
  };
  const entry = (i) => ({
    id: `ALGO|page-${i}`, status: "closed", source: "auto", coin: "ALGO", tf: "5m", time: ASOF - (i + 3) * 3600000, sess: "London", pattern: "Killzone sweep + CHoCH", dir: 1, grade: "A",
    entry: 0.1, stop: 0.09, target: 0.115, rewardR: 1.5, riskUsd: 25, outcome: i % 2 ? "loss" : "win", rMultiple: i % 2 ? -1.1 : 1.4,
  });
  for (let i = 0; i < 120; i++) await post(entry(i)); // one after the other, the scratch server takes a few connections at a time
  await openApp(page, { hash: "#view=history" });
  await expect(page.locator("#historyTable tbody tr[data-k]")).toHaveCount(50);
  await expect(page.locator("#viewTotals")).toContainText(/120 trades/);
  await expect(page.locator("#moreNote")).toHaveText("Showing 50 of 120 trades");
  await page.locator("#showMoreBtn").click();
  await expect(page.locator("#historyTable tbody tr[data-k]")).toHaveCount(100);
  await page.locator("#showMoreBtn").click();
  await expect(page.locator("#historyTable tbody tr[data-k]")).toHaveCount(120);
  await expect(page.locator("#moreWrap")).toBeHidden();
  await page.locator("#fSearch").fill("zzz-no-match");
  await expect(page.locator("#historyTable tbody tr.empty")).toBeVisible();
  await page.locator("#fSearch").fill("");
  await expect(page.locator("#historyTable tbody tr[data-k]")).toHaveCount(50); // a new filter starts on the first page again
});
