// The gate (status-view.js, main.js): the desk is usable only when every market is loaded, checked and mapped (2026-12-09,
// the trader: "platform is only usable when all markets are ready ... every link, button, redirection"). Walked on a probe
// server of the test's own (status-helpers.js), its first load's state file written by the test, its clock stopped at
// Sunday 13 December 2026, 21:10 in Berlin. Nothing reaches Kraken.
const { test, expect, seedSystem, SYS } = require("./fixtures");
const S = require("./status-helpers");

const AT = Date.UTC(2026, 11, 13, 20, 10);
const N = S.COINS.length;
// the Simulator and Search lead the rail, a system's pages follow (shown once a system exists)
const RAIL = ["railSimulator", "railSearch", "railTrials", "railLive", "railChart", "railReviews", "railForward", "railBacktest", "railStatistics", "railImprove", "railAccounts"];
const ask = (page) => page.evaluate(() => DeskStatus.ask());

test("until every market is ready only Help and Settings open, and the page asked opens by itself once it is", async ({ page }) => {
  test.setTimeout(120000);
  const w = S.makeWorld();
  S.writeSettings(w, { paused: false });
  S.writeHistory(w, S.everyCoin(AT - S.MIN));
  const release = await S.holdLoadLock(w);
  S.writeJob(w, { step: "map", done: 24, share: 0.31, current: "FARTCOIN", eta: AT + 112 * S.MIN, pace: { perHour: 12, over: "the whole step" } });
  const probe = await S.startProbe(w, AT);
  try {
    // an address of a page that waits: the gate in its place, the address kept, no chart painted
    await page.goto(probe.url + "/chart/BTC/1h");
    const gate = page.locator("#gateTab");
    await expect(gate).toBeVisible();
    await expect(page.locator("#chartTab")).toBeHidden();
    await expect(page.locator("#gateTitle")).toBeFocused();
    expect(new URL(page.url()).pathname).toBe("/chart/BTC/1h");
    await expect(page).toHaveTitle(/^Working \| Getting ready/);
    // one line of what opens it, with the count read from the job, and each fact once (the steps say what is under way)
    await expect(gate.locator(".gate-text")).toHaveText(`Every page opens when all ${N} markets are loaded, checked against Kraken, mapped and current.`);
    // the five steps: four done, the map under way with its count, its market and its time left to the 10 minutes
    const steps = gate.locator(".gate-step");
    await expect(steps).toHaveCount(5);
    for (let i = 0; i < 4; i++) await expect(steps.nth(i)).toHaveAttribute("data-state", "done");
    await expect(steps.nth(4)).toHaveAttribute("data-state", "working");
    await expect(steps.nth(4).locator(".gate-step-text")).toHaveText(`Building: 24 of ${N} markets, FARTCOIN in work, about 1 hour 50 minutes left, until 23:02.`);
    // the top bar's loader: the map's share
    await expect(page.locator("#deskStatusPct")).toHaveText("Market map 31%");
    // every page of the rail waits, says why, and a click on it changes nothing
    for (const id of RAIL) {
      const b = page.locator("#" + id);
      await expect(b).toHaveAttribute("aria-disabled", "true");
      await expect(b).toHaveAttribute("data-tip", /opens when every market is ready/);
    }
    await page.locator("#railSimulator").click({ force: true });
    await expect(gate).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/chart/BTC/1h");
    // the top bar's account, play and alerts wait too
    await expect(page.locator("#pauseBtn")).toBeDisabled();
    await expect(page.locator("#alertsBtn")).toBeDisabled();
    // a link inside the desk, and the browser's back and forward, land on the gate as well
    await page.evaluate(() => { history.pushState({ nx: 1 }, "", "/backtest"); dispatchEvent(new PopStateEvent("popstate", { state: { nx: 1 } })); });
    await expect(gate).toBeVisible();
    await expect(page.locator("#reviewsTab")).toBeHidden();
    // Help and Settings open, and leave back to the gate
    await page.locator("#helpBtn").click();
    await expect(page.locator("#helpTab")).toBeVisible();
    await expect(gate).toBeHidden();
    await page.locator("#settingsBtn").click();
    await expect(page.locator("#settingsTab")).toBeVisible();
    // the status opens from the gate
    await page.goto(probe.url + "/chart/BTC/1h");
    await gate.locator("[data-gate-status]").click();
    await expect(page.locator("#statusPanel")).toBeVisible();
    await page.keyboard.press("Escape");

    // paused by the trader: still the gate, the step says so
    S.writeJob(w, { state: "paused", step: "map", done: 24, current: null });
    await expect.poll(async () => { await ask(page); return steps.nth(4).getAttribute("data-state"); }).toBe("paused");

    // the load is done: the page in the address bar opens by itself, everything is on again
    await release();
    S.writeJob(w, { state: "done", step: "map", done: N });
    await expect.poll(async () => { await ask(page); return gate.isHidden(); }, { timeout: 20000 }).toBe(true);
    await expect(page.locator("#chartTab")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/chart/BTC/1h");
    for (const id of RAIL) await expect(page.locator("#" + id)).not.toHaveAttribute("aria-disabled", "true");
    await expect(page.locator("#railSimulator")).toHaveAttribute("href", "/simulator");
    await expect(page.locator("#pauseBtn")).toBeEnabled();
    await expect(page.locator("#alertsBtn")).toBeEnabled();
    await page.locator("#railSimulator").click();
    await expect(page.locator("#simulatorTab")).toBeVisible();
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});

test("the gate at a phone's width: every step and both actions inside the screen, icons on their name's line", async ({ page }) => {
  const w = S.makeWorld();
  S.writeHistory(w, S.everyCoin(AT - S.MIN));
  const release = await S.holdLoadLock(w);
  S.writeJob(w, { step: "trades", done: 31, current: "ETH", eta: AT + 47 * S.MIN, pace: { perHour: 40, over: "the last ten minutes" } });
  const probe = await S.startProbe(w, AT);
  try {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(probe.url + "/");
      await expect(page.locator("#gateTab")).toBeVisible();
      for (const el of await page.locator("#gateTab .gate-step, #gateTab .btn").all()) {
        const b = await el.boundingBox();
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(width);
      }
      const offs = await page.locator("#gateTab .gate-step").evaluateAll((rows) => rows.map((r) => {
        // against the name's first line: a name that wraps keeps its icon on that line
        const i = r.querySelector(".ic").getBoundingClientRect(), name = r.querySelector(".gate-step-name"), n = name.getBoundingClientRect();
        const line = parseFloat(getComputedStyle(name).lineHeight);
        return Math.round(Math.abs((i.top + i.bottom) / 2 - (n.top + line / 2)));
      }));
      for (const o of offs) expect(o).toBeLessThanOrEqual(2);
    }
    await expect(page.locator(".gate-step").nth(1)).toHaveAttribute("data-state", "working");
    await expect(page.locator(".gate-step").nth(2)).toHaveAttribute("data-state", "next");
  } finally {
    await release();
    await probe.stop();
    S.removeWorld(w);
  }
});

test("after a break the gate says what is caught up, and opens by itself when every market is current", async ({ page }) => {
  const w = S.makeWorld();
  S.writeSettings(w, { paused: false });
  S.writeJob(w, { state: "done", step: "map", done: N });
  S.writeHistory(w, { ...S.everyCoin(AT - S.MIN), BTC: AT - 3 * 3600000, ETH: AT - 3 * 3600000 }); // the computer was off
  const probe = await S.startProbe(w, AT);
  try {
    await seedSystem({ url: probe.url, dir: w.journal }); // a system's page: the Statistics of the test system
    await page.goto(probe.url + `${SYS}/statistics`);
    const gate = page.locator("#gateTab");
    await expect(gate).toBeVisible();
    const hist = gate.locator(".gate-step").filter({ has: page.locator(".gate-step-name", { hasText: /^History$/ }) });
    await expect(hist).toHaveAttribute("data-state", "working");
    await expect(hist.locator(".gate-step-text")).toHaveText(`Catching up: 2 of ${N} markets are behind. The candles reach 18:10.`);
    S.writeHistory(w, S.everyCoin(AT - S.MIN)); // caught up
    await expect.poll(async () => { await ask(page); return gate.isHidden(); }, { timeout: 20000 }).toBe(true);
    await expect(page.locator("#statisticsTab")).toBeVisible();
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});
