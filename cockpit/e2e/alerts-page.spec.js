// Block J, alerts that arrive: the computer's notification stays quiet only for a page that is visible and rings. The page
// says so with each request of the live list (ring=<its id>), never on its first one, and tells the server at once when it
// becomes hidden. Then the server rings the computer itself (its /api/live/status says pageRings false). A hidden page plays
// no sound and shows no desktop notification.
const { test, expect, openApp, ASOF } = require("./fixtures");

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

test("outside his alert hours the page plays no sound for his trades, as his phone stays quiet, and the bell still says it", async ({ page }) => {
  // one rule for the page and the server (web/alert-hours.js, server/notify.py held_outside_hours)
  const at = ASOF - 2 * 3600000;
  await openApp(page);
  await page.waitForFunction(() => window.NexusAlerts && NexusAlerts.loaded);
  const api = (path, body) => page.evaluate(([p, b]) => fetch(p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status), [path, body]);
  // hours that leave this minute out, then hours that hold it: Berlin times read from the page's own clock
  const hours = (inside) => page.evaluate((i) => {
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const hm = (t) => f.format(new Date(t));
    return i ? { from: hm(Date.now() - 3600000), to: hm(Date.now() + 3600000) } : { from: hm(Date.now() + 3600000), to: hm(Date.now() + 7200000) };
  }, inside);
  const mk = (c, k) => ({ id: `live|${c}|forming|${k}|1|London: Asia low break`, coin: c, tf: "5m", side: 1, kz: "London", setup: "London: Asia low break (forming)", orderAt: at + k, touchAt: at + k, entry: null, stop: null, target: null, facts: [], plan: { level: 1, need5: 1.01, entry: 1.01, stop: 0.99, target: 1.04, expected: true, key: "L1" }, live: { state: "forming", since: at + k } });
  expect(await api("/api/settings", { riskPct: 0.5, alertHours: await hours(false) })).toBe(200);
  await page.evaluate(() => NexusAlerts.loadSettings());
  await page.evaluate(() => NexusAlerts.pollLive()); // the first check is what was there already
  const before = await page.evaluate(() => NexusAlerts.sounded);
  expect(await api("/api/backtest/trades/import", { trades: [mk("BTC", 1)], source: "live" })).toBe(200);
  await page.evaluate(() => NexusAlerts.pollLive());
  expect(await page.evaluate(() => NexusAlerts.inbox.filter((x) => /^BTC long: setting up$/.test(x.text)).length), "the bell says it").toBe(1);
  expect(await page.evaluate(() => NexusAlerts.sounded), "no sound outside the hours").toBe(before);
  // inside his hours the next one sounds
  expect(await api("/api/settings", { alertHours: await hours(true) })).toBe(200);
  await page.evaluate(() => NexusAlerts.loadSettings());
  expect(await api("/api/backtest/trades/import", { trades: [mk("BTC", 1), mk("ETH", 2)], source: "live" })).toBe(200);
  await page.evaluate(() => NexusAlerts.pollLive());
  expect(await page.evaluate(() => NexusAlerts.inbox.filter((x) => /^ETH long: setting up$/.test(x.text)).length)).toBe(1);
  expect(await page.evaluate(() => NexusAlerts.sounded)).toBe(before + 1);
});
