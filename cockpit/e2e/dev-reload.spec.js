// Hot reload: the page listens on /api/dev/reload; when its stream drops because the server restarted itself (a change
// under cockpit/server), the page waits for the server to answer again and reloads itself, so the new code is on screen with
// no hand on the browser (the trader, 2026-10-08: "i want my server to refresh itself when code changes and don't have to
// empty the page application browser cache to see the results").
const { test, expect, openApp } = require("./fixtures");

test.use({ serverEnv: { NEXUS_DEV_RELOAD: "1", NEXUS_SUPERVISE: "0" } }); // hot reload on, no supervisor around the test server
// the e2e Kraken only has ALGO candles, so the chart starts on ALGO
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { if (!localStorage.getItem("nexusChartView")) localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "15m" })); } catch (e) { /* storage blocked */ } });
});

// the stream is cut, as it is when the server goes down or the network changes, and comes back `after` milliseconds later
async function dropAndReturn(page, after = 1500) {
  let down = true;
  await page.route("**/api/dev/reload", (route) => (down ? route.abort("connectionrefused") : route.continue()));
  await page.evaluate(() => { const es = window.__devReloadSource; if (es) es.dispatchEvent(new Event("error")); });
  await page.waitForTimeout(after);
  expect(await page.evaluate(() => window.__sameLoad === true)).toBe(true); // nothing reloads while the server is down
  down = false;
}
const ready = (page) => page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.bars.length > 50);

test("the page reloads itself when its reload stream comes back from a server that restarted", async ({ page }) => {
  await openApp(page, { hash: "#tab=chart" });
  await ready(page);
  await page.waitForTimeout(500); // the page has read when its server started
  await page.evaluate(() => { window.__sameLoad = true; });
  // the server that answers again is a new one: it started later
  await page.route("**/api/version", async (route) => { const res = await route.fetch(), v = await res.json(); await route.fulfill({ response: res, json: { ...v, started: v.started + 60000 } }); });
  await dropAndReturn(page);
  await page.waitForFunction(() => window.__sameLoad !== true, null, { timeout: 15000 });
  // only this test's two routes go: the saved candles (fixtures.js) must still answer the page that just reloaded. With
  // every route gone its candles were asked from the test server, which has none, and the chart never filled (it failed
  // whenever the reload was slower than this line)
  await page.unroute("**/api/version"); await page.unroute("**/api/dev/reload");
  await ready(page);
});

// the trader, 2026-11-12: "why server keep stoping for 1111?" The server never stopped: the stream dropped (the network
// changed, the computer woke up) and the page reloaded itself for nothing.
test("the page stays as it is when its reload stream drops and comes back on the same server", async ({ page }) => {
  await openApp(page, { hash: "#tab=chart" });
  await ready(page);
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__sameLoad = true; });
  await dropAndReturn(page);
  const back = page.waitForResponse((r) => r.url().includes("/api/version") && r.ok(), { timeout: 15000 }); // the page asks who answers
  await back;
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.__sameLoad === true)).toBe(true);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test.describe("a server with hot reload off", () => {
  test.use({ serverEnv: { NEXUS_DEV_RELOAD: "0", NEXUS_SUPERVISE: "0" } });
  // 2026-12-09, the walk of a fresh clone: every page of a server with hot reload off asked for the stream and got a 404,
  // an error in the console of every page
  test("the page never asks for the stream, so its console stays clean", async ({ page }) => {
    const asked = [], errors = [];
    page.on("request", (r) => { if (r.url().includes("/api/dev/reload")) asked.push(r.url()); });
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await openApp(page, { hash: "#tab=chart" });
    await ready(page);
    await page.waitForTimeout(1500);
    expect(asked).toEqual([]);
    expect(errors.filter((t) => /404/.test(t))).toEqual([]);
  });
});
