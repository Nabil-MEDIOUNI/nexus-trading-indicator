// How you trade (docs/simulator-design.md, How you trade, How a setup and a family are made. the old plan (git 118643b9^), phase 5).
// After a scripted run of trades the simulation's page says back how he trades: the lines with what each rests on, one
// setup proposed at three alike trades and named by him, a family of two of his setups, the trade that fits none, and what
// is on his chart and was never one of his reasons. A trade's story is read into its six parts on the day, and he fixes them.
// Claude is the stand-in of e2e/fake-claude.py.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-how.spec.js
const path = require("path");
const { test, expect, ASOF, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const { api, oneDay, openDay, scripted, readTrades } = require("./simulator-helpers");

test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

const { LONDON, TREND } = require("./simulator-helpers");


test("the day reads a trade into six parts and he fixes one", async ({ page, app }) => {
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, ids } = await scripted(page, [["long", LONDON]]);
  await openDay(page, cid, rid);
  const trade = page.locator(`#simDetail [data-trade="${ids[0]}"]`);
  await trade.locator("summary").click();
  await trade.getByRole("button", { name: "Read the trade" }).click();
  const kept = trade.locator(".sd-kept");
  await expect(kept).toContainText("London took the Asia low and closed back above it");
  await expect(kept.locator("dt")).toHaveCount(6);
  await kept.getByRole("button", { name: "Fix this" }).click();
  await kept.getByLabel("Stop").fill("under the 15m swing low");
  await kept.getByRole("button", { name: "Save" }).click();
  await expect(kept).toContainText("under the 15m swing low");
  await expect(kept.locator("details.sd-earlier")).toContainText("under the low that was taken");
  await expect(trade.getByRole("button", { name: "Read the trade" })).toHaveCount(0); // his parts are never read over
});

test("the page says back his lines, a setup at three alike, a family, the trade that fits none and what was never a reason", async ({ page, app }) => {
  test.setTimeout(120000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, ids, base } = await scripted(page, [["long", LONDON], ["long", LONDON], ["long", LONDON], ["long", TREND], ["short", LONDON], ["short", LONDON], ["short", LONDON]]);
  for (const r of await readTrades(page, base, ids)) expect(r.status, JSON.stringify(r.body)).toBe(201);
  await page.goto(`/simulator/${cid}/how?asof=${ASOF}`);
  const how = page.locator("#simHow");
  await how.getByRole("button", { name: "Read my days" }).click();
  // the lines, each with what it rests on
  const london = how.locator(".sim-line", { hasText: "You trade when London took the Asia low and closed back above it" });
  await expect(london).toContainText("Rests on 6 trades, 0 passes");
  await expect(how.locator(".sim-line", { hasText: "Your stop goes under the low that was taken" })).toContainText("Rests on 7 trades");
  await london.getByRole("button", { name: "Keep it" }).click();
  await expect(london).toContainText("Kept");
  await expect(london.getByRole("button", { name: "Correct it" })).toBeVisible();
  // what was never one of his reasons: on his chart, never in his words
  const never = page.locator("#simNever");
  await expect(never).toContainText("EMA channel");
  await expect(never).not.toContainText("Fair value gaps");
  // one setup proposed for the three longs alike, side by side, what varies listed
  const setups = page.locator("#simSetups");
  const prop = setups.locator(".sim-how-setup", { has: page.locator("li", { hasText: "Buy" }) }).filter({ hasText: "Proposed" }).first();
  await expect(prop.locator(".sim-how-setup-trades li")).toHaveCount(3);
  await expect(prop).toContainText("the time of the order");
  await prop.getByLabel("Name").fill("London sweep long");
  await prop.getByRole("button", { name: "Name it" }).click();
  await expect(setups.locator(".sim-how-setup", { hasText: "London sweep long" })).toContainText("3 trades");
  const shorts = setups.locator(".sim-how-setup").filter({ hasText: "Proposed" }).first();
  await shorts.getByLabel("Name").fill("London sweep short");
  await shorts.getByRole("button", { name: "Name it" }).dblclick(); // a double click names it once and shows no refusal
  await expect(setups.locator(".sim-how-setup", { has: page.locator("h4", { hasText: "London sweep short" }) })).toContainText("3 trades");
  await expect(page.locator("#simHow [role=alert]")).toHaveText("");
  await expect(page.locator(".toast.error:popover-open")).toHaveCount(0);
  // the trade that fits none: listed with its three ways
  const unfit = page.locator("#simUnfit");
  await expect(unfit.locator("li")).toHaveCount(1);
  await expect(unfit.getByRole("button", { name: "Not my way" })).toBeVisible();
  await unfit.getByRole("button", { name: "A new setup" }).click();
  await expect(unfit).toContainText("Waiting for a new setup");
  await expect(unfit.getByRole("button", { name: "Not my way" })).toBeVisible(); // a waiting trade can still be moved
  await expect(unfit.getByRole("button", { name: "A new setup" })).toHaveCount(0);
  // read again: a family of his two setups, named by him
  await how.getByRole("button", { name: "Read my days" }).click();
  const fam = setups.locator(".sim-family").filter({ hasText: "Proposed" });
  await expect(fam).toContainText("London takes a session's extreme and closes back inside");
  await fam.getByLabel("Name").fill("London sweeps");
  await fam.getByRole("button", { name: "Name it" }).click();
  await expect(setups.locator(".sim-family", { hasText: "London sweeps" }).locator(".sim-how-setup")).toHaveCount(2);
  await expectNoViolations(page);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await hasHorizontalOverflow(page), `nothing overflows at ${width}`).toBe(false);
  }
});

test("Claude down: the reading says so and nothing changes", async ({ page, app }) => {
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, ids, base } = await scripted(page, [["long", LONDON]]);
  await readTrades(page, base, ids);
  await page.goto(`/simulator/${cid}/how?asof=${ASOF}`);
  await page.route("**/how/read", (route) => route.fulfill({ status: 502, contentType: "application/problem+json", body: JSON.stringify({ type: "/api/v1/problems/claude-unavailable", title: "Claude did not answer", status: 502, detail: "Claude did not answer. Nothing was written." }) }));
  await page.locator("#simHow").getByRole("button", { name: "Read my days" }).click();
  await expect(page.locator("#simHow [role=alert]")).toContainText("Nothing was written.");
  await expect(page.locator("#simHow .sim-line")).toHaveCount(0);
});

test("300 days and 12 setups paint inside the budget, and nothing overflows on a phone", async ({ page, app }) => {
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid } = await scripted(page, [["long", LONDON]]);
  // the view the server gives for a big simulation, so only the page's painting is timed
  const t = (i) => ({ id: `p${i}`, round: `r${i}`, day: i, side: i % 2 ? "long" : "short", parts: { context: "London took the Asia low and closed back above it", "point of interest": "the 15m gap", entry: "a limit", stop: "under the low", target: "the Asia high", invalidation: "a 15m close under the gap" } });
  const trades = Array.from({ length: 300 }, (_, i) => t(i + 1));
  const lines = Array.from({ length: 60 }, (_, i) => ({ id: `l${i + 1}`, part: "context", words: `Line ${i + 1} in his words about how he trades on a London morning`, status: i % 3 ? "kept" : "proposed", trades: 25, passes: 4, drawn: 3, changed: "2026-11-20T10:00:00+01:00", earlier: i % 5 ? [] : [{ words: "An earlier one", until: "2026-11-19T10:00:00+01:00" }], rests: [] }));
  const setups = Array.from({ length: 12 }, (_, k) => ({ id: `s${k + 1}`, status: k < 10 ? "named" : "proposed", name: k < 10 ? `Setup number ${k + 1} with a long name of his` : null, side: "long", varies: ["the window", "the time of the order"], trades: trades.slice(k * 25, k * 25 + 25).map((x) => x.id), list: trades.slice(k * 25, k * 25 + 25), count: 25, family: k < 4 ? "f1" : null, lines: lines.slice(0, 4).map((x) => ({ id: x.id, part: x.part, words: x.words })), settled: k === 1, settle: k === 2, earlier: [], into: null }));
  const view = { lines, setups, families: [{ id: "f1", status: "named", name: "London sweeps", setups: ["s1", "s2", "s3", "s4"], open: "side", line: "London takes a session's extreme" }], unfit: trades.slice(250).map((x) => x.id), unfit_list: trades.slice(250), new: [], new_list: [], passes: 40, never: ["EMA channel", "Liquidity swings"], read_at: null };
  await page.route("**/how", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(view) }));
  await page.goto(`/simulator/${cid}/how?asof=${ASOF}`);
  await expect(page.locator("#simSetups .sim-how-setup")).toHaveCount(12);
  const ms = await page.evaluate(() => { const box = document.getElementById("simHowBox"); const t0 = performance.now(); SimulatorHow.repaint(); box.getBoundingClientRect(); return performance.now() - t0; });
  expect(ms, `painted in ${Math.round(ms)} ms`).toBeLessThan(250);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const wide = await page.evaluate(() => [...document.querySelectorAll("#simHowBox *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 5).map((e) => `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().right)}`));
    expect(wide, `nothing wider than ${width}`).toEqual([]);
    expect(await hasHorizontalOverflow(page), `nothing overflows at ${width}`).toBe(false);
  }
});
