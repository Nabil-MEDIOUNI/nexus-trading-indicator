// The day playground (web/day-playground.js, server/day_playground.py, the trader, 21 Dec 2026): Trials opens a random day of
// his markets on a near full screen chart, the date hidden until he asks, with Reset to 01:00, Previous, Next and Random
// day, and a way back. The panel stays inside the window at every width. The dealing itself and the marks are in
// tests/test_day_playground.py. Run one file at a time: PW_CHANNEL=chrome npx playwright test cockpit/e2e/day-playground.spec.js
const { test, expect, seedReadable } = require("./fixtures");

test.use({ system: false });

test("Trials opens a random day, full screen, the date hidden until asked", async ({ page, app }) => {
  seedReadable(app, { BTC: ["2024-03-05"] }); // a Tuesday
  await page.goto(app.url + "/trials");
  await page.locator("#trPlay").click();
  await expect(page).toHaveURL(/\/chart\/BTC\/5m\?.*play=1/);
  await expect(page.locator("#playTitle")).toHaveText("BTC, a Tuesday");
  await expect(page.locator("#rail")).toBeHidden();
  await expect(page.locator(".topbar")).toBeHidden();
  await expect(page.locator("#cvPanelPlay")).toContainText("The date is hidden.");
  await page.locator("#playShow").click();
  await expect(page.locator("#playTitle")).toHaveText("BTC, Tuesday 5 March 2024");
  await expect(page.locator("#playShow")).toHaveCount(0);
});

test("Reset is 01:00 of the day, Next goes to the next day, and Leave goes back to Trials", async ({ page, app }) => {
  seedReadable(app, { BTC: ["2024-03-05", "2024-03-07"] });
  await page.goto(app.url + "/chart/BTC/5m?at=2024-03-05T08:00Z&from=2024-03-04T23:00Z&cut=2024-03-05T22:59Z&play=1");
  await expect(page.locator("#playReset")).toHaveAttribute("href", /at=2024-03-05T00:00Z/); // 01:00 Berlin in winter
  await page.locator("[data-play-go=next]").click();
  await expect(page).toHaveURL(/from=2024-03-06T23:00Z/);
  await expect(page.locator("#playTitle")).toHaveText("BTC, a Thursday");
  await page.locator("[data-play-go=next]").click();
  await expect(page.locator("#playSaid")).toHaveText("No later day of BTC in the Study weeks.");
  await page.locator("#playLeave").click();
  await expect(page).toHaveURL(/\/trials$/);
  await expect(page.locator("#rail")).toBeVisible();
});

for (const width of [1440, 1024, 390]) {
  test(`the panel and its buttons stay inside the window at ${width}px`, async ({ page, app }) => {
    seedReadable(app, { BTC: ["2024-03-05"] });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(app.url + "/chart/BTC/5m?at=2024-03-05T00:00Z&from=2024-03-04T23:00Z&cut=2024-03-05T22:59Z&play=1");
    await expect(page.locator("#playTitle")).toBeVisible();
    for (const id of ["#playReset", "[data-play-go=prev]", "[data-play-go=next]", "[data-play-go=random]", "#playShow", "#playLeave", "#playMark"]) {
      const r = await page.locator(id).boundingBox();
      expect(r.x, id).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width, id).toBeLessThanOrEqual(width);
    }
  });
}
