// The scout on history (docs/simulator-design.md, The backtest, step by step. the old plan (git 118643b9^), phase 8). The
// deciding test: a scripted simulation whose backtest numbers are known in advance, by setup and by year, his own days
// reported apart. The server reads the made up history of tests/fixtures/known-history.js, whose trades the scout's unit
// test holds to the answer key (tests/scout.test.js). Claude is the stand-in of e2e/fake-claude.py, its setup one that
// fills (NEXUS_FAKE_SCOUT).
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-scout.spec.js
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const { DatabaseSync } = require("node:sqlite");
const { test, expect, ASOF, seedReadable, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const { COINS } = require("../engine/markets.js");
const H = require("../tests/fixtures/known-history.js");
const S = require("../tools/scout.js");
const { lockedSetup } = require("./simulator-helpers");
const { check: labelsOf } = require("./words-helpers");

// the made up history, built once for this file
const dir = path.join(__dirname, ".tmp", `known-scout-${process.pid}`);
fs.mkdirSync(dir, { recursive: true });
const built = H.build(dir);
test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py"), NEXUS_KRAKEN_DB: built.file, NEXUS_SCOUT_TOO_FEW: "3", NEXUS_FAKE_SCOUT: "1" } });

const DAY = "2024-01-11"; // a planted taken day of BTC: the day he teaches on
const berlinMidnight = (d) => Date.parse(`${d}T00:00:00Z`) - 3600000; // both dates are in winter

test("a locked setup's backtest shows the numbers known in advance, by year, his own days apart", async ({ page, app }) => {
  test.setTimeout(300000);
  seedReadable(app, { ...Object.fromEntries(COINS.map((c) => [c, []])), BTC: [DAY] });
  execFileSync("python", [path.join(__dirname, "seed-candles.py"), app.dir, "BTC", DAY], { stdio: "pipe", env: { ...process.env, NEXUS_KRAKEN_DB: built.file } });
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, sid } = await lockedSetup(page);
  // what the backtest must say: the scout on the same history and the same locked conditions, before the page runs it
  const events = fs.readFileSync(path.join(app.dir, "simulator", cid, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const conditions = events.filter((e) => e.type === "setup.locked").pop().data.conditions;
  const db = new DatabaseSync(built.file, { readOnly: true });
  const want = S.market(db, "BTC", conditions, { from: berlinMidnight(DAY), to: berlinMidnight("2026-12-01"), sets: 3 });
  db.close();
  const ended = want.trades.filter((t) => t.exit === "stop" || t.exit === "target");
  // a buy above the price fills at once and its small target is soon reached, so a taken day holds several: every one
  // on a planted taken day from the taught day on, and every such day has one
  const planted = new Set(built.days.filter((d) => d.coin === "BTC" && d.kind === "taken" && d.start >= berlinMidnight(DAY)).map((d) => d.berlinStart));
  const dayOf = (t) => berlinMidnight(new Date(t + 3600000).toISOString().slice(0, 10));
  expect(ended.length).toBeGreaterThan(planted.size);
  expect([...new Set(ended.map((t) => dayOf(t.formed)))].sort()).toEqual([...planted].sort());
  const wins = ended.filter((t) => t.R > 0).length;
  // the page: his bar first, then the run
  await page.goto(`/simulator/${cid}/how?asof=${ASOF}`);
  const setup = page.locator(`.sim-how-setup[data-setup="${sid}"]`);
  const bt = setup.locator("h5:text-is(\"Backtest\") + .sim-check"); // the box under its heading
  await expect(setup.locator("h5", { hasText: "Backtest" })).toBeVisible();
  await expect(bt.getByRole("button", { name: "Run the backtest" })).toHaveCount(0);
  await labelsOf(page, "#simulatorBody", "the backtest, its bar asked first", ["Teaching", "London sweep long"]);
  await bt.getByLabel("Average R at least").fill("0.2");
  await bt.getByLabel("Win rate at least").fill("40");
  await bt.getByRole("button", { name: "Save" }).click();
  await bt.getByRole("button", { name: "Run the backtest" }).click();
  await expect(bt).toContainText(`${ended.length} trades on 1 market: a win rate of ${Math.round((1000 * wins) / ended.length) / 10} percent`, { timeout: 180000 });
  await expect(bt.locator("table").first().locator("tbody tr")).toHaveCount(1); // one year
  await expect(bt.locator("table").first().locator("tbody tr th")).toHaveText("2024");
  await expect(bt.locator("table").first().locator("tbody tr td").first()).toHaveText(String(ended.length));
  // his own days, apart: the trades formed on the day he taught on
  const his = ended.filter((t) => dayOf(t.formed) === berlinMidnight(DAY)).length;
  expect(his).toBeGreaterThan(0);
  await expect(bt).toContainText(`Your own days in it: ${his} trade${his === 1 ? "" : "s"}`);
  await expect(bt).toContainText("Against chance:");
  await labelsOf(page, "#simulatorBody", "the backtest's report", ["Teaching", "London sweep long"]);
  await expectNoViolations(page);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await hasHorizontalOverflow(page), `nothing overflows at ${width}`).toBe(false);
  }
});
