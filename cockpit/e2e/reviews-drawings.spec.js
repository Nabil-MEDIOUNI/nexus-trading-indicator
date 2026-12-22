// A review's drawings are as safe as a coin's (22 Dec 2026): what changed is sent by its id, so two pages on one review never
// write over each other, a change the desk could not take waits in this browser and is sent once the desk is back, after a
// reload too, and what was deleted elsewhere never comes back. The drawings stay with the review, never with the coin.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/reviews-drawings.spec.js
const path = require("path");
const { test, expect, installKraken, installSocket, ASOF, SYS } = require("./fixtures");
const { seed, idOf, openReviews, ready } = require("./reviews-helpers");

test.use({ serverEnv: { NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });
test.describe.configure({ timeout: 60000 });

const ID = idOf(1), open = (page) => openReviews(page, "/" + encodeURIComponent(ID));
const saved = async (app) => (await (await fetch(`${app.url}/api/reviews/trades`)).json()).trades.find((t) => t.id === ID).drawings.map((d) => d.id).sort();
const drop = (app, id) => fetch(`${app.url}/api/reviews/trades/update`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: ID, changes: { drawn: { put: [], drop: [id], ages: { [id]: 0 } } } }) });
const own = (page) => page.evaluate(() => ChartView.tools.list.filter((d) => d.tool === "horzray").map((d) => d.id).sort());
const waiting = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("nexusUnsavedDrawings")).length);
const away = (page) => page.evaluate(() => { const f = window.fetch; window.__away = true; window.fetch = (u, o) => (window.__away && /\/trades\/update$/.test(String(u)) ? Promise.reject(new TypeError("Failed to fetch")) : f.call(window, u, o)); });
async function draw(page, x, y) {
  const had = await own(page), b = await page.locator("#cvChart").boundingBox();
  await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(b.x + x, b.y + y);
  await expect.poll(async () => (await own(page)).length).toBe(had.length + 1);
  return (await own(page)).find((id) => !had.includes(id));
}

test("a review's drawing made while the server is away is sent once the desk is back, the page still open", async ({ page, app }) => {
  seed(app, 1); await open(page); await away(page);
  const id = await draw(page, 250, 160);
  await expect(page.locator("#toast")).toContainText("not saved"); await expect(page.locator("#toast")).not.toContainText("Failed to fetch");
  expect(await saved(app)).toEqual([]);
  await page.evaluate(() => { window.__away = false; });
  await expect.poll(() => saved(app), { timeout: 15000 }).toEqual([id]);
  await expect.poll(() => waiting(page)).toBe(0); expect(await own(page)).toEqual([id]);
  expect((await (await fetch(`${app.url}/api/drawings?coin=ALGO`)).json()).drawings).toEqual([]); // never the coin's
});

test("a review's drawing made while the server is away comes back after a reload, on another trade's page too", async ({ page, app }) => {
  seed(app, 2); await open(page); await away(page);
  const id = await draw(page, 250, 160); await page.waitForTimeout(600);
  await page.goto("about:blank"); expect(await saved(app)).toEqual([]);
  await openReviews(page, "/" + encodeURIComponent(idOf(2))); // the desk is back, another review is open
  await expect.poll(() => saved(app)).toEqual([id]); expect(await own(page)).toEqual([]);
  await open(page); expect(await own(page)).toEqual([id]); await expect.poll(() => waiting(page)).toBe(0);
});

test("two pages on one review keep both drawings, and one deleted elsewhere never comes back", async ({ page, app, context }) => {
  seed(app, 1); await open(page);
  const other = await context.newPage(); await installKraken(other); await installSocket(other); await open(other);
  const a = await draw(page, 250, 160); await expect.poll(() => saved(app)).toEqual([a]);
  const b = await draw(other, 280, 220); await expect.poll(() => saved(app)).toEqual([a, b].sort()); // the other page never saw a
  await other.close();
  // the first page draws c: the desk takes it and its answer is lost on the way, so the page keeps c as unsent. Then a and c are
  // deleted on another device, and the page comes back
  await page.evaluate(() => { const f = window.fetch; window.fetch = async (u, o) => { const r = await f.call(window, u, o); if (/\/trades\/update$/.test(String(u))) throw new TypeError("Failed to fetch"); return r; }; });
  const c = await draw(page, 300, 260); await expect.poll(async () => (await saved(app)).includes(c)).toBe(true); expect(await waiting(page)).toBe(1);
  await page.goto("about:blank"); expect(await saved(app)).toEqual([a, b, c].sort());
  for (const id of [c, a]) { const r = await drop(app, id); expect(r.status, await r.text()).toBe(200); }
  await page.goto(`${SYS}/review/${encodeURIComponent(ID)}?asof=${ASOF + 60000}`); await ready(page); // a minute later (the page's clock begins anew at each load here)
  await page.waitForTimeout(1500);
  expect(await saved(app)).toEqual([b]); expect(await own(page)).toEqual([b]); expect(await waiting(page)).toBe(0);
});

test("a delete undone on the same review is back on the desk too", async ({ page, app }) => {
  seed(app, 1); await open(page);
  const a = await draw(page, 250, 160); await expect.poll(() => saved(app)).toEqual([a]);
  await page.keyboard.press("Delete"); await page.locator("#reviewConfirmYes").click(); await expect.poll(() => saved(app)).toEqual([]);
  await page.evaluate(() => ChartView.tools.undo()); await expect.poll(() => saved(app)).toEqual([a]); expect(await own(page)).toEqual([a]);
});
