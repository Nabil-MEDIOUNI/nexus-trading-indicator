// The Trials page (web/trials-view.js, server/trials_api.py) and a trial on the chart (web/trial-chart.js): the Blind Trial
// skill's playground. Each trial is made by the runner itself (tools/trial.js) in the test server's own trials folder,
// then the steps' files are written as the runner writes them. The page draws a trial at every stage without spilling out
// of its width (no step run, a failed trial, a trial too rare, a very long card), shows the trades in date order, the Check
// weeks only once they ran, and saves his answer to an example through the runner. Run one file at a time:
// PW_CHANNEL=chrome npx playwright test cockpit/e2e/trials.spec.js
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { test, expect, ASOF, ALGO, seedBlind } = require("./fixtures");

test.use({ system: false });
const TOOL = path.join(__dirname, "..", "tools", "trial.js");
const SHOTS = process.env.TRIAL_SHOTS || ""; // a folder: the screenshots read and judged by hand, never in git
const MIN = 60000, H = 3600000;
const T = Date.UTC(2026, 8, 19, 6, 20); // a moment of the saved ALGO day the chart tests use
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
const CARD = {
  name: "The London sweep",
  said: "Buy when London takes the Asia low early and closes back above it.",
  why: "The stops under the Asia low are taken by London, and price comes back for the buyers who sold there.",
  setup: {
    side: "long",
    bind: { windows: ["London"], weekdays: [1, 2, 3, 4, 5] },
    steps: [{ checks: [{ ref: { tf: "5m", fact: "taken", where: { key: "Asia", side: "low" } }, exists: true }] }],
    entry: { at: "close" }, stop: { ref: { fact: "price" }, pct: -0.3 }, target: { r: 2 }, cancel: [],
  },
};
const RULES = { rules: { oneAtATime: true, dayStopR: 1, maxDay: 5, maxSide: 3, hours: { from: "08:00", to: "22:00" } } };

function make(app, id, { card = CARD, bar = true } = {}) {
  const home = path.join(app.dir, "trials"), tmp = path.join(app.dir, `${id}-in`);
  fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, "card.json"), JSON.stringify(card));
  fs.writeFileSync(path.join(tmp, "bar.json"), JSON.stringify(RULES));
  const run = (...a) => { const r = spawnSync(process.execPath, ["--no-warnings", TOOL, ...a], { env: { ...process.env, NEXUS_TRIALS_DIR: home }, encoding: "utf8" }); if (r.status !== 0) throw new Error(r.stderr); };
  run("new", id, path.join(tmp, "card.json"));
  if (bar) run("bar", id, path.join(tmp, "bar.json"));
  const dir = path.join(home, id);
  return { dir, put: (name, body) => fs.writeFileSync(path.join(dir, name), JSON.stringify(body)) };
}
const trade = (coin, at, R) => ({ coin, side: "long", formed: at, filled: at, entry: 100, stop: 99.7, target: 100.6, exit: R > 0 ? "target" : "stop", R, at: at + 40 * MIN, mins: 40 });
const numbers = (list, extra) => ({ passed: true, trades: list.length, days: list.length, won: list.filter((t) => t.R > 0).length, winRate: 0.5, R: 0.5, random: { R: 0.02, beat: 99, sets: 100, diff: 0.48, tDays: 3.1 }, range: { of: 90, low: 0.1, high: 0.9 }, deflatedSharpe: { value: 0.97, tries: 1 }, apart: { thin: 1, open: 0, openValuedR: 0, purged: 2, notFilled: 0, under1R: 0 }, reasons: [], list, ...extra });

// nothing spills out of the page's width, and every card stays inside the page
async function fits(page) {
  const out = await page.evaluate(() => {
    const body = document.getElementById("trialsBody").getBoundingClientRect(), doc = document.documentElement;
    const over = [...document.querySelectorAll("#trialsBody .rp-card, #trialsBody .tr-road, #trialsBody .empty-state, #trialsBody .btn")].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()).filter((r) => r.left < body.left - 1 || r.right > body.right + 1).length;
    return { page: doc.scrollWidth - doc.clientWidth, over };
  });
  expect(out).toEqual({ page: 0, over: 0 });
}
async function shot(page, name) { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }); }

test.describe("the Trials page", () => {
  test("no trial yet: its one empty state, and the rail's Trials beside the Simulator", async ({ page }) => {
    await page.goto(`/trials?asof=${ASOF}`);
    await expect(page.locator("#trialsTab")).toBeVisible();
    await expect(page.locator("#trialsBody .empty-state-title")).toHaveText("No trial yet");
    await expect(page.locator("#trialsBody .empty-state")).toHaveCount(1);
    await expect(page.locator("#railTrials")).toHaveAttribute("aria-current", "page");
    await expect(page).toHaveTitle(/Trials/);
    const rail = await page.locator("#rail .rail-btn:not(.rail-fold):visible").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    expect(rail.slice(0, 3)).toEqual(["Simulator", "Search", "Trials"]);
  });

  test("a trial name nobody made says so, with the way back", async ({ page }) => {
    await page.goto(`/trials/nothing-here?asof=${ASOF}`);
    await expect(page.locator("#trialsBody .empty-state-title")).toHaveText("There is no trial of that name");
    await page.locator("#trialsBody .empty-state .btn").click();
    await expect(page).toHaveURL(/\/trials$/);
  });

  for (const w of [1440, 1024, 390]) {
    test(`a trial at every stage fits a ${w} px screen: no step run, too rare, failed, a very long card`, async ({ page, app }) => {
      await page.setViewportSize({ width: w, height: 900 });
      make(app, "fresh", { bar: false });
      const rare = make(app, "rare");
      rare.put("examples.json", { list: [] });
      rare.put("count.json", { passed: false, rare: true, windows: 3, marketDays: 2, reasons: ["Too rare: 3 windows on 2 market days of the Study weeks, the bar asks 100 trades on 50 days. No fail of the idea."], young: {} });
      const failed = make(app, "failed");
      failed.put("examples.json", { list: [{ n: 1, coin: "BTC", t: T, kind: "clear" }] });
      failed.put("answers.json", { 1: { answer: "yes", why: "Taken", at: T } });
      failed.put("count.json", { passed: true, windows: 400, marketDays: 300, reasons: [], young: {} });
      failed.put("study.json", numbers([trade("BTC", T, -1)], { passed: false, reasons: ["It beat the random entries in 40 of 100 sets, the bar asks 95."] }));
      const long = "Buy when London takes the Asia low early and closes back above it, ".repeat(40);
      make(app, "long-card", { card: { ...CARD, name: `A very long name ${"word ".repeat(30)}`, said: long, why: long } });

      await page.goto(`/trials?asof=${ASOF}`);
      await expect(page.locator("#trialsBody .tr-row")).toHaveCount(4);
      // a very long idea keeps its row short: his words on two lines at most, the whole text on the trial's page
      const tall = await page.locator("#trialsBody .tr-row").evaluateAll((rows) => Math.max(...rows.map((r) => r.getBoundingClientRect().height)));
      expect(tall).toBeLessThan(w < 768 ? 260 : 140);
      await fits(page); await shot(page, `list-${w}`);

      await page.goto(`/trials/fresh?asof=${ASOF}`);
      await expect(page.locator(".tr-step")).toHaveCount(8);
      await expect(page.locator('.tr-step[data-step="bar"]')).toHaveAttribute("data-state", "not run");
      // one empty state on the screen: the next step's
      await expect(page.locator("#trialsBody .empty-state")).toHaveCount(1);
      await expect(page.locator("#trNext .empty-state-title")).toHaveText("The bar is not frozen yet");
      await expect(page.locator("#trBar, #trExamples, #trTrades, #trAccounts")).toHaveCount(0);
      await fits(page); await shot(page, `fresh-${w}`);

      await page.goto(`/trials/rare?asof=${ASOF}`);
      await expect(page.locator('.tr-step[data-step="count"]')).toHaveAttribute("data-state", "too rare");
      await expect(page.locator('[data-part="The count"] .tr-reasons')).toContainText("No fail of the idea");
      await expect(page.locator("#trExamples .empty-state-title")).toHaveText("No example was found");
      await expect(page.locator("#trialsBody .empty-state")).toHaveCount(1); // the trial ended: no next step
      await fits(page);

      await page.goto(`/trials/failed?asof=${ASOF}`);
      await expect(page.locator('.tr-step[data-step="study"]')).toHaveAttribute("data-state", "failed");
      await expect(page.locator('[data-part="Study"] .tr-reasons')).toContainText("40 of 100 sets");
      await expect(page.locator("#trialsBody .empty-state")).toHaveCount(0);
      await expect(page.locator('[data-part="Study"] .rp-tile').first()).toContainText("on 1 day, won 0");
      // every tile's label stays inside its tile
      const spill = await page.locator("#trialsBody .rp-tile .rp-k").evaluateAll((ks) => ks.filter((k) => k.scrollWidth > k.clientWidth + 1 || k.getBoundingClientRect().right > k.parentElement.getBoundingClientRect().right - 8).length);
      expect(spill).toBe(0);
      await fits(page); await shot(page, `failed-${w}`);

      await page.goto(`/trials/long-card?asof=${ASOF}`);
      await expect(page.locator("#trCard .tr-said")).toContainText("closes back above it");
      await fits(page); await shot(page, `long-${w}`);
    });
  }

  test("the trades keep their date order, the Check weeks show once they ran, the accounts and the proof of his rules", async ({ page, app }) => {
    const t = make(app, "full");
    const D = 86400000, study = [trade("BTC", T, 2), trade("ETH", T + D, -1), trade("SOL", T + 2 * D, 2)];
    t.put("examples.json", { list: [{ n: 1, coin: "BTC", t: T, kind: "clear" }] });
    t.put("answers.json", { 1: { answer: "yes", why: "Taken", at: T } });
    t.put("count.json", { passed: true, windows: 400, marketDays: 300, reasons: [], young: {} });
    t.put("study.json", numbers(study));
    await page.goto(`/trials/full?asof=${ASOF}`);
    const coins = () => page.locator("#trTrades tbody tr td:first-child").allInnerTexts();
    expect(await coins()).toEqual(["BTC", "ETH", "SOL"]); // the date order, a loss between two wins
    await expect(page.locator("#trTrades [data-part-pick]")).toHaveCount(1); // no Check weeks before the Check ran

    const check = [trade("XRP", T + 10 * D, -1), trade("ADA", T + 11 * D, 2)];
    t.put("check.json", numbers(check));
    const acct = { start: T + 10 * D, end: null, trades: [{ exitAt: T + 10 * D + H, pnlPct: -1 }, { exitAt: T + 11 * D + H, pnlPct: 1 }] };
    t.put("accounts.json", { passed: true, reasons: [], real: { trades: 2, taken: 2, passed: 0, failed: 0, unfinished: 1, payouts: 0, accounts: [acct] }, shuffled: { runs: 20, passed: 12, failed: 3, unfinished: 5, payouts: 4, daysToPass: { p10: 9, p50: 15, p90: 31 }, worstPct: -4.2 }, proof: { refused: { hours: 3, open: 2, maxDay: 1, maxSide: 0, dayStop: 1 }, dayStops: 1, drawn: [{ id: "03|XRP", coin: "XRP", side: 1, orderAt: T + 10 * D, entry: 100, stop: 99.7, target: 100.6, R: -1, at: T + 10 * D + H }] } });
    await page.reload();
    await page.locator('#trTrades [data-part-pick="check"]').click();
    expect(await coins()).toEqual(["XRP", "ADA"]);
    await expect(page.locator("#trAccounts .rp-tile").first()).toContainText("12");
    await expect(page.locator("#trAcChart svg, #trAcChart canvas").first()).toBeVisible();
    await expect(page.locator("#trProof")).toContainText("Refused outside your hours");
    await expect(page.locator("#trProof .tr-drawn li")).toHaveCount(1);
    await expect(page.locator("#trAccounts")).toContainText("In the real order: 0 passed, 0 failed, 1 still running at the end, 0 payouts.");
    await expect(page.locator("#trialsBody .empty-state")).toHaveCount(1);
    await expect(page.locator("#trNext .empty-state-title")).toHaveText("The exam year is closed");
    await fits(page);
    await shot(page, "full-1440");
    // a trade opens on the chart with its position
    const href = await page.locator("#trTrades tbody tr").first().getAttribute("data-href");
    expect(href).toMatch(/^\/chart\/XRP\/5m\?at=.+&trial=full&trade=check:0$/);
  });

  test("an example on the chart: cut at its moment, his answer saved through the runner, then the paths", async ({ page, app }) => {
    const t = make(app, "ex");
    t.put("examples.json", { list: [{ n: 1, coin: "ALGO", t: T, kind: "clear" }, { n: 2, coin: "ALGO", t: T + H, kind: "hard" }] });
    seedBlind(app, { id: "abcdef0001", coin: "ALGO", date: iso(T).slice(0, 10), cut: T, key: "trial:ex:1" }); seedBlind(app, { id: "abcdef0002", coin: "ALGO", date: iso(T).slice(0, 10), cut: T + H, key: "trial:ex:2" });
    // the desk sends a blind day's candles from its history, which a test desk has not: they come from the saved ALGO ones here, cut
    const KEY = { "5m": ["m5", 5 * MIN], "15m": ["m15", 15 * MIN], "1h": ["h1", H], "4h": ["h4", 4 * H], "1d": ["d", 24 * H] };
    await page.route(/\/api\/playground\/candles\?/, (r) => { const q = new URL(r.request().url()).searchParams, [k, ms] = KEY[q.get("tf")] || []; return r.fulfill({ json: { candles: k ? ALGO[k].filter((b) => b.time >= +q.get("from") && b.time + ms <= Math.min(+q.get("to"), T)).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume || 0]) : [], forming: null, holes: [], gone: false } }); });
    await page.goto(`/trials/ex?asof=${ASOF}`);
    await expect(page.locator("#trExamples")).not.toContainText(/ALGO|20\d\d/); // neither its market nor its date
    const href = await page.locator('#trExamples .tr-ex[data-n="1"] a.btn').getAttribute("href");
    expect(href).toBe(`/chart/BLIND/5m?at=${iso(T - 3 * H)}&from=${iso(T - 12 * H)}&cut=${iso(T - MIN)}&b=abcdef0001&trial=ex&n=1`);
    await page.goto(href);
    const panel = page.locator("#cvPanelTrial");
    await expect(panel.locator("#trialTitle")).toHaveText("Is this The London sweep?");
    await expect(page.locator("html")).toHaveClass(/lab-bridge/);
    await expect(panel.locator("#trialSave")).toBeDisabled();
    await panel.locator('[data-trial-answer="yes"]').click();
    await panel.locator("#trialWhy").fill("London took the Asia low and closed back above it.");
    await panel.locator("#trialSave").click();
    await expect(panel.locator("#trialSaid")).toHaveText("Saved: yes.");
    await expect(panel.locator("#trialPaths .empty-state-title")).toHaveText("No paths yet");
    await expect(panel.locator("#trialNext")).toBeVisible();
    // a line drawn here stays here: never on the coin's own chart, and none of the coin's own on a blind example
    await page.request.post(app.url + "/api/drawings", { data: { coin: "ALGO", drawings: [{ id: "his", tool: "horzray", points: [{ t: T, p: 0.1 }] }] } });
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.chart.bars.length > 5);
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0);
    await page.locator('#dtBar [data-tool="horzray"]').click();
    { const b = await page.locator("#cvChart").boundingBox(); await page.mouse.click(b.x + 200, b.y + 200); }
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(1);
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.list.length === 1);
    { const b = await page.locator("#cvChart").boundingBox(); for (const t of ["ellipse", "select"]) { await page.evaluate((t) => ChartView.tools.select(t), t); await page.mouse.move(b.x + 160, b.y + 180); await page.mouse.down(); await page.mouse.move(b.x + 260, b.y + 240, { steps: 5 }); await page.mouse.up(); } }
    expect(await page.evaluate(() => ChartView.tools.list.map((d) => d.tool))).toEqual(["horzray", "ellipse", "select"]); // the canvas tools are here too, and stay here
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.list.length === 3);
    expect((await (await page.request.get(app.url + "/api/drawings?coin=ALGO")).json()).drawings.map((d) => d.id)).toEqual(["his"]);
    const saved = JSON.parse(fs.readFileSync(path.join(t.dir, "answers.json"), "utf8"));
    expect(saved["1"]).toMatchObject({ answer: "yes", why: "London took the Asia low and closed back above it." });
    // the paths, once the count wrote them: a fan of each, never a date
    const fan = Array.from({ length: 60 }, (_, i) => ({ i, n: 40, p10: -0.5 - i / 100, p25: -0.2, p50: i / 200, p75: 0.3, p90: 0.6 + i / 100 }));
    t.put("paths.json", { yardstick: "Asia range", examples: { 1: { mine: { cases: 40, days: 33, fan }, random: { cases: 40, days: 35, fan } } } });
    await page.reload();
    await expect(panel.locator("#trialPaths .tr-fan")).toBeVisible();
    await expect(panel.locator(".tr-legend")).toContainText("The card's cases: 40 cases on 33 days");
    expect(await panel.locator("#trialPaths").innerText()).not.toMatch(/20\d\d|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec/);
    if (SHOTS) for (const w of [1440, 1024, 390]) { await page.setViewportSize({ width: w, height: 900 }); await shot(page, `example-${w}`); }
  });
});
