// The design of the whole platform (the old plan (git 118643b9^), phase 12, the deciding test). Many simulations in every state,
// and every page of the platform, each at every width from a small phone to a wide screen, his laptop (1536 by 864)
// included, held to the layout rules (layout-rules.js). One report lists every slip by page and width, so a run shows all
// that is left to fix; the test passes when the report is empty. NEXUS_SHOTS=<folder> keeps a picture of each.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/platform-layout.spec.js
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { test, expect, ASOF, SYS, seedReadable } = require("./fixtures");
const { COINS } = require("../engine/markets.js");
const { layoutProblems } = require("./layout-rules");
const { api, post, newCourse, endedDay, lockedSetup } = require("./simulator-helpers");
// six readable days: each simulation deals its own (a day seen in one simulation is seen in all)
const DAYS = ["2024-01-08", "2024-01-09", "2024-01-10", "2024-01-11", "2024-01-12", "2024-01-15"];
function sixDays(app) {
  seedReadable(app, { ...Object.fromEntries(COINS.map((c) => [c, []])), ALGO: DAYS });
  for (const d of DAYS) execFileSync("python", [path.join(__dirname, "seed-candles.py"), app.dir, "ALGO", d], { stdio: "pipe" });
}

test.use({ serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

const WIDTHS = [[320, 700], [390, 844], [768, 1024], [1280, 900], [1536, 864], [1920, 1080]];

async function sweep(page, pages, report) {
  for (const [label, url, root, ready] of pages) {
    await page.goto(url.includes("?") ? `${url}&asof=${ASOF}` : `${url}?asof=${ASOF}`);
    await expect(page.locator(ready).first()).toBeVisible({ timeout: 30000 });
    for (const [w, h] of WIDTHS) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(200);
      const simulator = /simulator/.test(url);
      const got = await layoutProblems(page, root, { noUpper: simulator });
      if (got.length) report.push({ page: label, width: w, problems: got });
      if (process.env.NEXUS_SHOTS) await page.screenshot({ path: path.join(process.env.NEXUS_SHOTS, `${label.replace(/\W+/g, "-")}-${w}.png`), fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }
}
function done(report, name) {
  const file = path.join(process.env.NEXUS_SHOTS || test.info().outputDir, `${name}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(report, null, 1));
  expect(report, `the slips, also in ${file}`).toEqual([]);
}

test("the Simulator in every state, every page, every width", async ({ page, app }) => {
  test.setTimeout(900000);
  sixDays(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  // a simulation in each state
  const fresh = await newCourse(page, "Fresh one");
  const placed = await newCourse(page, "A plan waiting");
  const base = `/api/v1/courses/${placed.cid}/rounds/${placed.rid}`;
  const c = (await api(page, "GET", `${base}/candles?tf=15m&from=${placed.round.moment - 7200000}&to=${placed.round.moment}`)).body;
  const last = c.candles.length ? c.candles[c.candles.length - 1][4] : c.forming[4];
  expect((await post(page, `${base}/positions`, { side: "long", entry: last * 0.8, stop: last * 0.7, target: last * 1.2, at: placed.round.moment }, "wait-p")).status).toBe(201);
  const ended = await newCourse(page, "A day done");
  await endedDay(page, ended.cid, ended.rid, ended.round);
  const old = (await post(page, "/api/v1/courses", { name: "Made before", style: "swing" }, "old-new")).body.id;
  fs.appendFileSync(path.join(app.dir, "simulator", old, "events.jsonl"), JSON.stringify({ n: 2, id: "x", type: "round.leaned", v: 1, at: 1, berlin: "", key: null, data: {} }) + "\n");
  const gone = (await post(page, "/api/v1/courses", { name: "Put away", style: "scalp" }, "arch-new")).body.id;
  expect((await post(page, `/api/v1/courses/${gone}/archive`, {}, "arch")).status).toBe(200);
  const deleted = (await post(page, "/api/v1/courses", { name: "Thrown away", style: "day" }, "del-new")).body.id;
  expect((await post(page, `/api/v1/courses/${deleted}/delete`, {}, "del")).status).toBe(200);
  const taught = await lockedSetup(page);
  const report = [];
  await sweep(page, [
    ["the first page", "/simulator", "#simulatorBody", "#simList"],
    ["a new simulation", "/simulator/new", "#simulatorBody", "#simNewForm"],
    ["a fresh simulation", `/simulator/${fresh.cid}`, "#simulatorBody", ".sim-steps"],
    ["a fresh day", `/simulator/${fresh.cid}/days/${fresh.rid}`, "#simDetail", "#sdPos [data-tool]"],
    ["a plan waiting", `/simulator/${placed.cid}/days/${placed.rid}`, "#simDetail", "#sdPos .is-open"],
    ["a day done", `/simulator/${ended.cid}/days/${ended.rid}`, "#simDetail", "#sdDone"],
    ["a simulation with a day done", `/simulator/${ended.cid}`, "#simulatorBody", "#simDays"],
    ["an earlier build's simulation", `/simulator/${old}`, "#simulatorBody", "#simBeforeH"],
    ["a taught simulation", `/simulator/${taught.cid}`, "#simulatorBody", "#simSetupList"],
    ["its workshop", `/simulator/${taught.cid}/how`, "#simulatorBody", ".sim-line"],
    ["a locked setup", `/simulator/${taught.cid}/setups/${taught.sid}`, "#simulatorBody", ".sim-one-setup"],
    ["its account, nothing earned", `/simulator/${taught.cid}/account`, "#simulatorBody", ".empty-state"],
    ["a taught day", `/simulator/${taught.cid}/days/${taught.rid}`, "#simDetail", "#sdDone"],
    ["Settings, the simulations", "/settings/simulator", "#setSim", ".sim-set"],
  ], report);
  done(report, "simulator-layout-report");
});

test("the rest of the platform: the Chart, Settings, Help and a system's pages, every width", async ({ page }) => {
  test.setTimeout(900000);
  const report = [];
  const parts = ["trading", "data", "privacy", "terms", "about"].map((p) => [`Settings, ${p}`, `/settings/${p}`, "main", "main h2:visible"]);
  const sys = ["live", "forward", "backtest", "reviews", "accounts", "statistics", "improve"].map((p) => [`a system's ${p}`, `${SYS}/${p}`, "main", "main :is(h2, h3, table):visible"]);
  await sweep(page, [["the Chart", "/chart", "main", "#cvChart"], ["Help", "/help", "main", "main h2:visible"], ...parts, ...sys], report);
  done(report, "platform-layout-report");
});

// the check is trusted only once it catches each slip the trader found, put back on purpose
test("the check catches the trader's slips put back on purpose", async ({ page, app }) => {
  test.setTimeout(180000);
  sixDays(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const one = await newCourse(page, "One");
  await newCourse(page, "Two with a longer name");
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simList tbody tr")).toHaveCount(3);
  expect(await layoutProblems(page, "#simulatorBody")).toEqual([]);
  const broken = async (css) => {
    const h = await page.addStyleTag({ content: css });
    const got = await layoutProblems(page, "#simulatorBody");
    await h.evaluate((n) => n.remove());
    return got.join("\n");
  };
  // 1. the actions of each row at another place (2026-11-24, the first picture)
  expect(await broken("#simulatorBody .rp-table :is(th, td).sim-act { text-align: left !important; } .sim-acts { justify-content: flex-start !important; }")).toMatch(/buttons of column \d+ not lined up/);
  // 3. a table standing in from its heading (the day's figures, the tables' 8px): on a simulation's page, Your days
  await page.goto(`/simulator/${one.cid}?asof=${ASOF}`);
  await expect(page.locator("#simDays")).toBeVisible();
  expect(await layoutProblems(page, "#simulatorBody")).toEqual([]);
  expect(await broken("#simDays :is(th, td):first-child { padding-left: 20px !important; }")).toMatch(/in from its column's left edge/);
  // 2. the Settings picture: a card put beside the grid that spaces the cards, as the old code did, touches the one above
  const old = (await post(page, "/api/v1/courses", { name: "Put away", style: "day" }, "arch-n")).body.id;
  expect((await post(page, `/api/v1/courses/${old}/archive`, {}, "arch-a")).status).toBe(200);
  await page.goto(`/settings/simulator?asof=${ASOF}`);
  await expect(page.locator(".sim-set-back")).toBeVisible();
  expect(await layoutProblems(page, "#setSim")).toEqual([]);
  await page.evaluate(() => { const b = document.querySelector(".sim-set-back"), g = document.querySelector(".sim-set"); g.after(b); });
  expect((await layoutProblems(page, "#setSim")).join("\n")).toMatch(/two boxes -?\d+px apart/);
});
