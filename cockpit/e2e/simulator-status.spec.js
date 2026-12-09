// The desk's status in the frame where the Simulator is home (PLATFORM-READY.md Part 9), on a probe server of the test's own
// with its clock stopped at Sunday 13 December 2026, 21:10 in Berlin (status-helpers.js, nothing reaches Kraken):
//  - the footer's status line, the status panel and the welcome-back strip on the Simulator's home and on a system's page
//  - while no day can be dealt, the Simulator says where it stands instead of offering one: the history not here, the first
//    load with its step, the markets done, the market in work and a time left only from a measured pace, then the first
//    count of the readable days with the markets counted (server/simulator_rounds.py days_state, GET /api/v1/days)
//  - a simulation left open with its day is there after the server stopped and started again (a closed lid, a restart)
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-status.spec.js
const path = require("path");
const { execFileSync } = require("child_process");
const { test, expect, ASOF, SYS, seedSystem, seedReadable } = require("./fixtures");
const S = require("./status-helpers");

const AT = Date.UTC(2026, 11, 13, 20, 10); // Sunday 21:10 in Berlin
const FRI = Date.UTC(2026, 11, 11, 17, 2); // Friday 18:02 in Berlin
const N = S.COINS.length;
const AFTER = "The days are counted once the history is in.";
const Q = 900000; // a 15m candle

// the page asks again (by itself every 30 seconds) until the line says what is expected
async function sees(page, locator, text) {
  await expect.poll(async () => { await page.evaluate(() => DeskStatus.ask()); return (await page.locator(locator).textContent()) || ""; }, { timeout: 20000 }).toBe(text);
}
// the Simulator asks at once whether a day can be dealt (by itself every 5 seconds) until its card says what is expected
// the page joins a number and its unit, a day and its time, with a no-break space (plainText): read as plain spaces here
async function waits(page, text) {
  await expect.poll(async () => { await page.evaluate(() => SimulatorView.checkDays()); return page.evaluate(() => { const e = document.getElementById("simDaysWaitText"); return e ? e.textContent.replace(/\u00a0/g, " ") : ""; }); }, { timeout: 20000 }).toBe(text);
}
// a request to the probe as the page would send it
async function call(url, method, p, body, key) {
  const r = await fetch(url + p, { method, headers: { "Content-Type": "application/json", ...(key ? { "Idempotency-Key": key } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
}
async function newSimulation(url, name) {
  const c = await call(url, "POST", "/api/v1/courses", { name, style: "day" }, `${name}-new`);
  expect(c.status, JSON.stringify(c.body)).toBe(201);
  return c.body.id;
}
const everyMarket = (more = {}) => Object.assign(Object.fromEntries(S.COINS.map((c) => [c, []])), more);

test("the Simulator's home and a system's page wait behind the gate after a break, with the top bar's status, its panel and the welcome-back strip", async ({ page }) => {
  test.setTimeout(120000);
  const w = S.makeWorld();
  S.writeHistory(w, S.everyCoin(AT - S.MIN, { ALGO: FRI }));
  S.writeSettings(w, { paused: false });
  S.writeFacts(w, {});
  S.writeAlive(w, FRI + 8 * S.MIN); // alive last at 18:10 on Friday
  seedReadable({ dir: w.journal }, everyMarket()); // every market counted: the home offers its days as before
  const probe = await S.startProbe(w, AT);
  try {
    await seedSystem({ url: probe.url, dir: w.journal }); // a graduated system, its pages under /systems/<id>/
    for (const [where, tab] of [["/", "#simulatorTab"], [`${SYS}/live`, "#liveTab"], ["/simulator", "#simulatorTab"]]) {
      await page.goto(probe.url + where);
      // one market is behind: the desk is not ready, so the gate stands in the page's place and the address stays (main.js)
      await expect(page.locator("#gateTab"), where).toBeVisible();
      await expect(page.locator(tab), where).toBeHidden();
      expect(new URL(page.url()).pathname, where).toBe(where);
      // the top bar's status: the headline, its word and its shape, no time of its own and no footer
      await sees(page, "#deskStatusText", `Catching up after a break: 1 of ${N} markets are behind.`);
      await expect(page.locator("#deskStatusWord")).toHaveText("Working");
      await expect(page.locator("#deskStatusBtn use")).toHaveAttribute("href", "#i-clock");
      await expect(page.locator("#deskStatusAt")).toHaveCount(0);
      await expect(page.locator("footer.foot")).toBeHidden();
      await expect.poll(() => page.title()).toMatch(/^Working \| /);
      // the welcome-back strip: one strip at the top of the page, never a window over it
      const strip = page.locator("#deskStrip");
      await expect(strip, where).toBeVisible();
      await expect(page.locator("#deskStripText")).toHaveText(`You were away 2 days and 3 hours, from Fri 18:10 to 21:10. ${N - 1} of ${N} markets are current. Alerts are back for those. Nothing is sent late.`);
      expect(await page.locator("dialog[open]").count()).toBe(0);
      const box = await strip.boundingBox(), top = await page.locator(".topbar").boundingBox();
      expect(box.y, where).toBeGreaterThanOrEqual(top.y + top.height - 1); // under the top bar, not laid over the page
      // the status panel: every row, each with its sentence
      await page.locator("#deskStatusBtn").click();
      const d = page.locator("#statusPanel");
      await expect(d, where).toBeVisible();
      await expect(d.locator(".status-row-name")).toHaveText(["Server", "Power", "Line to Kraken", "History", "Market map", "Detector", "Alerts", "Backup", "Tools", "Last break"]);
      await expect(d.locator('.status-row[data-key="history"] .status-row-text')).toHaveText(/^Catching up: 1 of \d+ markets/);
      await d.locator("#statusClose").click();
      await expect(d).toBeHidden();
    }
    // the history is whole again: the strip closes and the page asked (the Simulator's home) opens by itself
    S.writeHistory(w, S.everyCoin(AT - S.MIN));
    await expect.poll(async () => { await page.evaluate(() => DeskStatus.ask()); return page.locator("#deskStrip").isHidden(); }, { timeout: 20000 }).toBe(true);
    await expect(page.locator("#simulatorTab")).toBeVisible();
    await expect(page.locator("#gateTab")).toBeHidden();
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});

test("while the history is not here or loads, the Simulator says where it stands and offers no day", async ({ page }) => {
  test.setTimeout(120000);
  const w = S.makeWorld(); // no history file at all, nothing counted
  S.writeSettings(w, { paused: false });
  S.writeFacts(w, {});
  let release = null;
  const probe = await S.startProbe(w, AT);
  try {
    const cid = await newSimulation(probe.url, "London mornings");
    await page.goto(probe.url + "/");
    // the desk is not ready: the gate stands in the Simulator's place and says what is under way (master's gate). The
    // Simulator's own sentence is still written, true, for the moment it shows
    await expect(page.locator("#gateTab")).toBeVisible();
    await expect(page.locator("#simulatorTab")).toBeHidden();
    // not on this computer: what is true, never "try again in a minute"
    const absent = `The history is not on this computer yet. Start the first load with npm run first-load. ${AFTER}`;
    await waits(page, absent);
    await expect(page.locator("#simDaysWaitH")).toHaveText("No day to deal yet");
    await expect(page.locator("#simDaysWaitText")).toHaveAttribute("data-state", "absent");
    await expect(page.locator("#simulatorBody [data-deal]")).toHaveCount(0); // no day offered
    await expect(page.locator("#simList .sim-act a.btn")).toHaveText("Open"); // the simulation still opens
    // the deal itself says the same, from the history's state
    const dealt = await call(probe.url, "POST", `/api/v1/courses/${cid}/rounds`, { kind: "blind" }, "lm-day");
    expect(dealt.status).toBe(503);
    expect(dealt.body.detail).toBe(absent);
    expect(dealt.body.title).toBe("No day can be dealt yet");
    expect(dealt.body.detail).not.toMatch(/minute/);

    // the first load runs (it holds its lock): its step, the markets done, the market in work, a time left from its pace
    release = await S.holdLoadLock(w);
    S.writeJob(w, { step: "archives", done: 12, current: "BTC", eta: AT + 3 * 3600000, pace: { perHour: 20, over: "the last ten minutes" } });
    await waits(page, `Loading the history: the archives, 12 of ${N} markets, BTC in work, about 3 hours left, until Mon 00:10. ${AFTER}`);
    await expect(page.locator("#simDaysWaitText")).toHaveAttribute("data-state", "loading");
    await sees(page, "#deskStatusText", `Loading the history for the first time: the archives, 12 of ${N} markets.`); // the top bar's status agrees
    // no measured pace: no time left
    S.writeJob(w, { step: "trades", done: 31, current: "ETH" });
    await waits(page, `Loading the history: the last weeks, 31 of ${N} markets, ETH in work. ${AFTER}`);
    await expect(page.locator("#simulatorBody [data-deal]")).toHaveCount(0);
    // the simulation's own address: the gate too, the address kept, and the deal still refused with the true reason
    await page.goto(probe.url + `/simulator/${cid}`);
    await expect(page.locator("#gateTab")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/simulator/${cid}`);
    const loading = await call(probe.url, "POST", `/api/v1/courses/${cid}/rounds`, { kind: "blind" }, "lm-day-2");
    expect(loading.status).toBe(503);
    expect(loading.body.detail.replace(/\u00a0/g, " ")).toBe(`Loading the history: the last weeks, 31 of ${N} markets, ETH in work. ${AFTER}`);
  } finally {
    if (release) await release();
    await probe.stop();
    S.removeWorld(w);
  }
});

test("the first count of the readable days: the Simulator says it counts and how far, then offers the day", async ({ page }) => {
  const w = S.makeWorld();
  S.writeHistory(w, S.everyCoin(AT - S.MIN)); // the history is in and current
  S.writeSettings(w, { paused: false });
  S.writeFacts(w, {});
  seedReadable({ dir: w.journal }, { BTC: [], ETH: [], ALGO: ["2024-01-08"] }); // three markets counted so far
  const probe = await S.startProbe(w, AT);
  try {
    await newSimulation(probe.url, "London mornings");
    await page.goto(probe.url + "/simulator");
    await waits(page, `Counting the past days: 3 of ${N} markets. A day can be dealt when the count ends.`);
    await expect(page.locator("#simDaysWaitText")).toHaveAttribute("data-state", "counting");
    await expect(page.locator("#simulatorBody [data-deal]")).toHaveCount(0);
    // the count ends: the card goes and the day is offered, with no reload
    seedReadable({ dir: w.journal }, everyMarket({ ALGO: ["2024-01-08"] }));
    await page.evaluate(() => SimulatorView.checkDays());
    await expect(page.locator("#simDaysWait")).toHaveCount(0);
    await expect(page.locator("#simList [data-deal]")).toHaveText("Trade day 1");
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});

test("a simulation left open with its day is there after the server stopped and started again", async ({ page }) => {
  test.setTimeout(180000);
  const w = S.makeWorld();
  S.writeSettings(w, { paused: false });
  S.writeFacts(w, {});
  // one readable day with its real candles in the world's own candle store, read from the store as on a test server
  seedReadable({ dir: w.journal }, everyMarket({ ALGO: ["2024-01-08"] }));
  execFileSync("python", [path.join(__dirname, "seed-candles.py"), w.journal, "ALGO", "2024-01-08"], { stdio: "pipe" });
  const env = { NEXUS_HISTORY: "0" };
  let probe = await S.startProbe(w, AT, env);
  try {
    const cid = await newSimulation(probe.url, "Lid");
    const dealt = await call(probe.url, "POST", `/api/v1/courses/${cid}/rounds`, { kind: "blind" }, "lid-day");
    expect(dealt.status, JSON.stringify(dealt.body)).toBe(201);
    const rid = dealt.body.id, moment = dealt.body.moment;
    const dayUrl = (u) => `${u}/simulator/${cid}/days/${rid}?asof=${ASOF}`;
    const chartIn = () => page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.day && ChartView.chart.replay.state().on && ChartView.chart.state.bars.length > 0, null, { timeout: 30000 });
    await page.goto(dayUrl(probe.url));
    await chartIn();
    // the day moves on a candle, on the server
    await page.locator("#rpStep").click();
    await expect.poll(async () => (await call(probe.url, "GET", `/api/v1/courses/${cid}/rounds/${rid}`)).body.moment).toBe(moment + Q);
    await expect(page.locator("#rpTime")).toHaveText(/00:15$/);
    const time = await page.locator("#rpTime").textContent();

    // the lid closes: the server ends with no word, by its pid. A new server starts on the same data folder
    await probe.stop();
    probe = await S.startProbe(w, AT, env);
    await page.goto(probe.url + "/simulator");
    const row = page.locator("#simList tr", { hasText: "Lid" });
    await expect(row.locator(".sim-stands")).toHaveText("Day 1 is open");
    await row.getByRole("link", { name: "Continue day 1" }).click();
    await expect(page).toHaveURL(new RegExp(`/simulator/${cid}/days/${rid}`));
    await chartIn();
    await expect(page.locator("#rpTime")).toHaveText(time); // the same day at the same moment
    expect((await call(probe.url, "GET", `/api/v1/courses/${cid}/rounds/${rid}`)).body.moment).toBe(moment + Q);
    // the footer's status line is there on a day's page too
    await expect(page.locator("#deskStatus")).toBeVisible();
    await expect(page.locator("#deskStatusText")).not.toHaveText("");
  } finally {
    await probe.stop();
    S.removeWorld(w);
  }
});
