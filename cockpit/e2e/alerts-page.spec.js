// Block J, alerts that arrive: the computer's notification stays quiet only for a page that is visible and rings. The page
// says so with each request of the live list (ring=<its id>), never on its first one, and tells the server at once when it
// becomes hidden. Then the server rings the computer itself (its /api/live/status says pageRings false). A hidden page plays
// no sound and shows no desktop notification.
const { test, expect, openApp } = require("./fixtures");

const rings = (page) => page.evaluate(async () => (await (await fetch("/api/live/status", { cache: "no-store" })).json()).pageRings);
// the page as Chrome shows it when its tab is in the background: hidden, with the visibilitychange event
const setHidden = (page, hidden) => page.evaluate((h) => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
  document.dispatchEvent(new Event("visibilitychange"));
}, hidden);

test("a visible page keeps the computer quiet, a hidden one tells the server at once and the server rings", async ({ page }) => {
  const asked = [];
  page.on("request", (r) => { if (r.url().includes("/api/backtest/trades?live=1&brief=1")) asked.push(r.url()); });
  const said = [];
  page.on("request", (r) => { if (r.url().endsWith("/api/alerts/page")) said.push(r.postData()); });
  await openApp(page);
  await page.waitForFunction(() => window.NexusAlerts && NexusAlerts.pageId);
  const id = await page.evaluate(() => NexusAlerts.pageId);
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  // the first request rings nothing: what is there when the page opens is not news
  expect(asked[0]).not.toContain("ring=");
  expect(await rings(page)).toBe(false);
  // the next one, from a visible page, says it rings
  await page.evaluate(() => NexusAlerts.pollLive());
  expect(asked[asked.length - 1]).toContain(`ring=${id}`);
  expect(await rings(page)).toBe(true);
  // hidden: told at once, the server rings the computer again
  await setHidden(page, true);
  await expect.poll(() => said.length).toBeGreaterThan(0);
  expect(JSON.parse(said[0])).toEqual({ page: id, visible: false });
  await expect.poll(() => rings(page)).toBe(false);
  // a hidden page's request of the live list never says it rings
  await page.evaluate(() => NexusAlerts.pollLive());
  expect(asked[asked.length - 1]).not.toContain("ring=");
  expect(await rings(page)).toBe(false);
  // visible again: it rings at once
  await setHidden(page, false);
  await expect.poll(() => rings(page)).toBe(true);
});

test("a hidden page plays no sound for a price alert, the server rings the computer", async ({ page }) => {
  await openApp(page);
  await page.waitForFunction(() => window.NexusAlerts && NexusAlerts.loaded);
  await setHidden(page, true);
  const before = await page.evaluate(() => NexusAlerts.sounded);
  await page.evaluate(async () => {
    const a = await NexusAlerts.add({ coin: "ALGO", price: 1, name: "" });
    NexusAlerts._onPrice("ALGO", 0.9);
    NexusAlerts._onPrice("ALGO", 1.1);
    return a;
  });
  await expect.poll(() => page.evaluate(() => NexusAlerts.list.filter((a) => a.firedAt).length)).toBe(1);
  expect(await page.evaluate(() => NexusAlerts.sounded)).toBe(before);
});
