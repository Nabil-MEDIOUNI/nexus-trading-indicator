// The page says where the history stands (PLATFORM-READY.md block E): the five states, each in one plain sentence, walked on a
// probe server of the test's own with its clock stopped at Sunday 13 December 2026, 21:10 in Berlin, a history file the test
// writes, the first load's state file and its lock. Nothing reaches Kraken (status-helpers.js). The footer of every page
// shows the headline, the status panel the history's row, and a chart of a market that is behind says how far its candles
// reach. Replaces the footer line of before (moved from simulator's frame.spec.js), whose words became the history row.
const { test, expect } = require("./fixtures");
const S = require("./status-helpers");

const AT = Date.UTC(2026, 11, 13, 20, 10); // Sunday 21:10 in Berlin
const ARCHIVE_END = Date.UTC(2026, 9, 1); // the last archive's end: a market ending before it lacks its last weeks
const N = S.COINS.length;

// the page asks again (it asks every 30 seconds by itself) until the line says what is expected
async function sees(page, locator, text) {
  await expect.poll(async () => { await page.evaluate(() => DeskStatus.ask()); return ((await page.locator(locator).textContent()) || "").replace(/\u00a0/g, " "); }, { timeout: 20000 }).toBe(text);
}
const historyRow = '#statusRows li[data-key="history"] .status-row-text';

test("the five states of the history: not here, loading with its step, catching up, current, stopped with its reason", async ({ page }) => {
  test.setTimeout(120000);
  const w = S.makeWorld();
  S.writeSettings(w, { paused: false }); // resumed once: the headline speaks of the history, not of a desk not started
  let release = null;
  const probe = await S.startProbe(w, AT);
  try {
    // 1. not on this computer: no file. Nothing starts the first load on a probe server, so it needs the trader
    await page.goto(probe.url + "/");
    await sees(page, "#deskStatusText", "Stopped: the history is not on this computer. Start the first load with npm run first-load.");
    await expect(page.locator("#deskStatusBtn")).toHaveAttribute("data-level", "stopped");
    await page.locator("#deskStatusBtn").click();
    await expect(page.locator("#statusPanel")).toBeVisible();
    await expect(page.locator(historyRow)).toHaveText("The history is not on this computer yet. Start the first load with npm run first-load.");
    await expect(page.locator('#statusRows li[data-key="detector"] .status-row-text')).toHaveText("Nothing runs yet: the detector starts when the history is here.");
    // an empty file is not a history
    S.writeHistory(w, {});
    await sees(page, historyRow, "The history is not on this computer yet. Start the first load with npm run first-load.");

    // 2. loading: the first load runs (it holds its lock), and names its step, the markets done, the market in work and the
    // time left from its measured pace
    release = await S.holdLoadLock(w);
    S.writeJob(w, { step: "archives", done: 12, current: "BTC", eta: AT + 3 * 3600000, pace: { perHour: 20, over: "the last ten minutes" } });
    await sees(page, historyRow, `Loading the history: the archives, 12 of ${N} markets, BTC in work, about 3 hours left, until Mon 00:10.`);
    await expect(page.locator("#deskStatusText")).toHaveText(`Loading the history for the first time: the archives, 12 of ${N} markets.`);
    await expect(page.locator("#deskStatusBtn")).toHaveAttribute("data-level", "working");
    // the top bar's loader: the step and its share done, and a line under the top bar as long (12 of 73: 16 percent)
    await expect(page.locator("#deskStatusPct")).toHaveText("Archives 16%");
    await expect(page.locator("#topLoad")).toBeVisible();
    const lineAt = () => page.locator("#topLoad").evaluate((b) => Math.round((b.firstElementChild.getBoundingClientRect().width / b.getBoundingClientRect().width) * 100));
    await expect.poll(lineAt).toBe(16);
    S.writeJob(w, { step: "map", done: 4, share: 0.5, current: "SOL" }); // the share weighs each market by its history
    await expect.poll(async () => { await page.evaluate(() => DeskStatus.ask()); return page.locator("#deskStatusPct").textContent(); }).toBe("Market map 50%");
    await expect.poll(lineAt).toBe(50);
    S.writeJob(w, { step: "trades", done: 31, current: "ETH" }); // no measured pace: no time left
    await sees(page, historyRow, `Loading the history: the last weeks, 31 of ${N} markets, ETH in work.`);
    S.writeJob(w, { step: "map", done: 40, current: "SOL" });
    await sees(page, historyRow, "Current: every market is in and checked against Kraken's own candles. The map is building.");
    await expect(page.locator('#statusRows li[data-key="map"] .status-row-text')).toHaveText(`Building: 40 of ${N} markets, SOL in work.`);
    await expect(page.locator('#statusRows li[data-key="job:first-load"]')).toHaveCount(0); // running, it would only repeat them
    // the rows are facts only, the actions one bar at the foot: each shown only when it can act (no backup before the desk
    // is ready, its row says when). 2026-12-09, the trader: buttons inside the rows were a "terrible decision"
    await expect(page.locator("#statusRows button")).toHaveCount(0);
    await expect(page.locator("#statusPanel .status-btns .btn:visible")).toHaveText(["Pause the first load", "Send a test alert", "Open the log"]);
    // every button inside the panel at every width (2026-12-09: four buttons in a row ran off the panel's left edge at 1018)
    for (const width of [1440, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const panel = await page.locator("#statusPanel").boundingBox();
      for (const b of await page.locator("#statusPanel button:visible").all()) {
        const box = await b.boundingBox(), name = `${width}: ${await b.textContent()}`;
        expect(box.x, name).toBeGreaterThanOrEqual(panel.x);
        expect(box.x + box.width, name).toBeLessThanOrEqual(panel.x + panel.width + 0.5);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    // the top bar holds the loader and every button inside a phone's width (2026-12-09: the bell ran off the edge)
    // with the account, the session, the clock and the play button beside it: the loader is its shape and percent alone
    for (const el of await page.locator(".topbar .top-right > :visible").all()) {
      const box = await el.boundingBox();
      if (box) expect(box.x + box.width, await el.getAttribute("id")).toBeLessThanOrEqual(390);
    }
    expect((await page.locator("#deskStatusBtn").boundingBox()).width).toBeLessThanOrEqual(80);
    // every row's icon on the line of its name, however many lines its words wrap to (2026-12-09: the clock sat lower)
    const aligned = () => page.locator("#statusRows .status-row").evaluateAll((rows) => rows.map((r) => {
      const i = r.querySelector(".ic").getBoundingClientRect(), n = r.querySelector(".status-row-name").getBoundingClientRect();
      return Math.round(Math.abs((i.top + i.bottom) / 2 - (n.top + n.bottom) / 2));
    }));
    for (const off of await aligned()) expect(off).toBeLessThanOrEqual(2);
    await page.setViewportSize({ width: 1280, height: 720 });
    for (const off of await aligned()) expect(off).toBeLessThanOrEqual(2);
    await expect(page.locator("#deskStatusText")).toHaveText(`The history is current. The market map is building: 40 of ${N} markets.`);
    // the job is done, and one market's last weeks are still not in: loading, never read across the hole
    await release(); release = null;
    S.writeJob(w, { state: "done", step: "map", done: N });
    S.writeHistory(w, S.everyCoin(AT - S.MIN, { ALGO: ARCHIVE_END - S.MIN }));
    await sees(page, historyRow, `Loading the history: ${N - 1} of ${N} markets.`);

    // 3. catching up: every market is in, two end three hours back
    S.writeHistory(w, S.everyCoin(AT - S.MIN, { ALGO: AT - 3 * 3600000, SUI: AT - 3 * 3600000 }));
    await sees(page, historyRow, `Catching up: 2 of ${N} markets are behind. The candles reach 18:10.`);
    await expect(page.locator("#deskStatusText")).toHaveText(`Catching up after a break: 2 of ${N} markets are behind.`);
    await page.locator("#statusClose").click();
    // a chart of a market that is behind is not shown: the gate says what is caught up, until every market is current
    await page.goto(probe.url + "/chart/ALGO/15m");
    await expect(page.locator("#gateTab")).toBeVisible();
    await expect(page.locator("#chartTab")).toBeHidden();

    // 4. current: every market reaches the last minutes. The chart's note goes
    S.writeHistory(w, S.everyCoin(AT - S.MIN));
    await sees(page, "#deskStatusText", `Current. ${N} markets.`);
    await expect.poll(async () => { await page.evaluate(() => DeskStatus.ask()); return page.locator("#chartTab").isVisible(); }).toBe(true);
    await expect(page.locator("#deskStatusBtn")).toHaveAttribute("data-level", "current");
    expect((await (await fetch(probe.url + "/api/history/status")).json()).text).toBe("Current: every market has its candles to 21:09.");

    // 5. stopped, with its reason: the first load stopped before the disk was full
    S.writeJob(w, { state: "stopped", step: "trades", reason: "the disk is nearly full", done: 50 });
    await sees(page, "#deskStatusText", "Stopped: the disk is nearly full.");
    await page.locator("#deskStatusBtn").click();
    await expect(page.locator(historyRow)).toHaveText("Stopped: the disk is nearly full.");
    // the route keeps its name and its fields of before
    const h = await (await fetch(probe.url + "/api/history/status")).json();
    expect(Object.keys(h)).toEqual(expect.arrayContaining(["available", "until", "behind", "markets", "state", "text"]));
  } finally {
    if (release) await release();
    await probe.stop();
    S.removeWorld(w);
  }
});
