// The footer says how current the Kraken history is (/api/history/status): the markets catching up, and nothing at all
// while this computer has no history. Moved from simulator's frame.spec.js with the line itself.
const { test, expect, openApp } = require("./fixtures");

test("the footer says how current the history is, the markets catching up, and nothing without a history", async ({ page }) => {
  await openApp(page);
  await expect(page.locator("#footHistory")).toBeHidden(); // a test server has no history
  const until = Date.UTC(2026, 8, 19, 6, 0); // 08:00 in Berlin, the day the page replays
  await page.route("**/api/history/status", (r) => r.fulfill({ json: { available: true, until, behind: ["ALGO", "SUI"], markets: 73 } }));
  await page.reload();
  await expect(page.locator("#footHistoryText")).toHaveText("up to 08:00, 2 markets catching up");
  await page.route("**/api/history/status", (r) => r.fulfill({ json: { available: true, until: until - 86400000, behind: [], markets: 73 } }));
  await page.reload();
  await expect(page.locator("#footHistoryText")).toHaveText("up to 18 Sept, 08:00");
});
