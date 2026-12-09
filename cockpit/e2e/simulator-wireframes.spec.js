// The Simulator's pages as their wireframes, with no dead end (the old plan (git 118643b9^), phase 10, the deciding test). Each
// page is opened on the real app with real data, at 1280 and 390, and held to the layout rules (layout-rules.js): no border
// under a table's last row, no text against a card's edge or a divider, no two blocks of text touching, a card's padding
// even, a row that leads somewhere clickable as a whole, nothing wider than the page. And every thing shown can be acted on.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-wireframes.spec.js
const H = require("./simulator-helpers");
const fs = require("fs");
const path = require("path");
const { test, expect, ASOF } = require("./fixtures");
const { layoutProblems } = require("./layout-rules");
const { api, post, oneDay, newCourse, openDay, endedDay, lockedSetup, writeIdea } = require("./simulator-helpers");

test.use({ system: false, serverEnv: { ...H.MACHINE_HISTORY, NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });
test.skip(H.NO_HISTORY, H.NO_HISTORY_WHY);

let shot = 0;
async function heldAt(page, root, widths = [1280, 390]) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(150);
    // NEXUS_SHOTS=<folder> keeps a picture of each page and width, to look at beside its wireframe (never in the repo)
    if (process.env.NEXUS_SHOTS) await page.screenshot({ path: path.join(process.env.NEXUS_SHOTS, `${test.info().title.slice(0, 20).replace(/\W+/g, "-")}-${shot++}-${width}.png`), fullPage: true });
    expect(await layoutProblems(page, root), `the layout rules at ${width}`).toEqual([]);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

test("the first page: rows open their simulation, each has its action and its menu, an earlier build's and an archived one are acted on", async ({ page, app }) => {
  test.setTimeout(120000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid } = await newCourse(page, "London mornings");
  const old = (await post(page, "/api/v1/courses", { name: "Old one", style: "day" }, "old-new")).body.id;
  // an earlier build's log: an event this build does not know
  fs.appendFileSync(path.join(app.dir, "simulator", old, "events.jsonl"), JSON.stringify({ n: 2, id: "x", type: "round.leaned", v: 1, at: 1, berlin: "", key: null, data: {} }) + "\n");
  const gone = (await post(page, "/api/v1/courses", { name: "Put away", style: "swing" }, "arch-new")).body.id;
  expect((await post(page, `/api/v1/courses/${gone}/archive`, {}, "arch")).status).toBe(200);
  await page.goto(`/simulator?asof=${ASOF}`);
  const rows = page.locator("#simList tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator(".sim-act")).toContainText("Continue day 1");
  await expect(rows.nth(1).locator(".sim-stands")).toHaveText("From an earlier build");
  await expect(rows.nth(1).locator(".sim-act")).toContainText("Open");
  // a count carries its unit: "1 simulation", "2 simulations"
  await expect(page.locator(".sim-archived summary b")).toHaveText("Retired");
  await expect(page.locator(".sim-archived summary .k")).toHaveText("1 simulation");
  await page.locator(".sim-archived summary").click();
  await expect(page.locator("#simArchived tbody tr")).toHaveCount(1);
  await heldAt(page, "#simulatorBody");
  // a click anywhere on a row opens it (its counts, its words), with the mouse and as a click on the cell
  await rows.nth(0).locator("td.sim-stands").click();
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}$`));
  await page.goBack();
  await page.locator("#simList tbody tr").nth(0).locator("td.num").first().evaluate((el) => el.click());
  await expect(page).toHaveURL(new RegExp(`/simulator/${cid}$`));
  await page.goto(`/simulator?asof=${ASOF}`);
  // its menu: rename
  await rows.nth(0).getByRole("button", { name: "More for London mornings" }).click();
  await expect(page.locator("#simRowMenu")).toBeVisible();
  expect(await layoutProblems(page, "#simRowMenu")).toEqual([]);
  await page.locator("#simRowMenu").getByRole("menuitem", { name: "Rename" }).click();
  await page.locator("#simRenameName").fill("London only");
  await page.locator("#simRename").getByRole("button", { name: "Save" }).click();
  await expect(rows.nth(0).locator(".sim-name")).toHaveText("London only");
  // the earlier build's one: archived from its menu, then taken out again
  await rows.nth(1).getByRole("button", { name: "More for Old one" }).click();
  await page.locator("#simRowMenu").getByRole("menuitem", { name: "Retire" }).click();
  await expect(rows).toHaveCount(1);
  await page.locator(".sim-archived summary").click();
  await expect(page.locator("#simArchived tbody tr")).toHaveCount(2);
  await expect(page.locator(".sim-archived summary .k")).toHaveText("2 simulations");
  await page.locator("#simArchived").getByRole("button", { name: "More for Old one" }).click();
  await page.locator("#simRowMenu").getByRole("menuitem", { name: "Bring back" }).click();
  await expect(rows).toHaveCount(2);
  // delete: asked first, Keep it changes nothing, Delete takes it off the list
  await rows.nth(1).getByRole("button", { name: "More for Old one" }).click();
  await page.locator("#simRowMenu").getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.locator("#reviewConfirmTitle")).toHaveText("Delete this simulation?");
  await page.locator("#reviewConfirmNo").click();
  await expect(rows).toHaveCount(2);
  await rows.nth(1).getByRole("button", { name: "More for Old one" }).click();
  await page.locator("#simRowMenu").getByRole("menuitem", { name: "Delete" }).click();
  await page.locator("#reviewConfirmYes").click();
  await expect(rows).toHaveCount(1);
  const deleted = (await api(page, "GET", "/api/v1/courses?deleted=1")).body.courses.map((x) => x.name);
  expect(deleted).toEqual(["Old one"]);
  // Settings brings it back, and shows the archived one with its way out
  await page.goto(`/settings/simulator?asof=${ASOF}`);
  await expect(page.locator("#setSimBack-restore")).toHaveText("Deleted simulations");
  await expect(page.locator("#setSimBack-unarchive")).toHaveText("Retired");
  await heldAt(page, "#setSim");
  await page.locator("[data-sim-back=restore]").click();
  await expect(page.locator("#setSimBack-restore")).toHaveCount(0);
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simList tbody tr")).toHaveCount(2);
});

test("the first page by keys alone: Tab reaches a simulation's Delete, Escape closes its menu and its question, focus comes back", async ({ page }) => {
  test.setTimeout(120000);
  await page.goto(`/simulator?asof=${ASOF}`);
  for (const [name, key] of [["Keys first", "k1"], ["Keys second", "k2"]]) expect((await post(page, "/api/v1/courses", { name, style: "day" }, key)).status).toBe(201);
  await page.goto(`/simulator?asof=${ASOF}`);
  const rows = page.locator("#simList tbody tr");
  await expect(rows).toHaveCount(2);
  const more = page.getByRole("button", { name: "More for Keys second" }), menu = page.locator("#simRowMenu"), ask = page.locator("#reviewConfirm");
  const focused = () => page.evaluate(() => document.activeElement && (document.activeElement.getAttribute("aria-label") || document.activeElement.textContent.trim()));
  // Tab alone reaches the menu button, from the top of the freshly loaded page
  for (let i = 0; i < 60 && (await focused()) !== "More for Keys second"; i++) await page.keyboard.press("Tab");
  await expect(more).toBeFocused();
  // Enter opens the menu on its first item, the arrows reach Delete, Escape closes it and gives focus back
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Rename" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(menu.getByRole("menuitem", { name: "Delete" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(more).toBeFocused();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  // Tab inside the open menu closes it too and gives focus back to its button, never leaving it open behind
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(menu).toBeHidden();
  await expect(more).toBeFocused();
  await expect(more).toHaveAttribute("aria-expanded", "false");
  // Space opens it too, Enter on Delete asks first, Escape is Keep it: nothing deleted, focus back on the menu button
  await page.keyboard.press("Space");
  await expect(menu).toBeVisible();
  await page.keyboard.press("ArrowUp"); // Delete is the last item, whatever comes before it
  await expect(menu.getByRole("menuitem", { name: "Delete" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(ask).toBeVisible();
  await expect(page.locator("#reviewConfirmTitle")).toHaveText("Delete this simulation?");
  await expect(page.locator("#reviewConfirmNo")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(ask).toBeHidden();
  await expect(menu).toBeHidden();
  await expect(rows).toHaveCount(2);
  await expect(more).toBeFocused();
  // Rename's dialog closed by Escape gives focus back the same way, the name unchanged
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator("#simRename")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#simRename")).toBeHidden();
  await expect(more).toBeFocused();
  await expect(rows.nth(1).locator(".sim-name")).toHaveText("Keys second");
  // a rename that is saved draws the list again: focus is on the same row's menu button, under its new name
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Keys renamed");
  await page.keyboard.press("Enter");
  await expect(rows.nth(1).locator(".sim-name")).toHaveText("Keys renamed");
  await expect(page.getByRole("button", { name: "More for Keys renamed" })).toBeFocused();
  // and by keys to the end: Tab to Delete in the question, Space says yes, the row leaves the list, focus on the row left
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Space");
  await expect(ask).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator("#reviewConfirmYes")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0).locator(".sim-name")).toHaveText("Keys first");
  await expect(page.getByRole("button", { name: "More for Keys first" })).toBeFocused();
});

test("a day with its trades: the side's sections, the figures and the trades held to the layout rules", async ({ page, app }) => {
  test.setTimeout(180000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, round } = await newCourse(page, "Layout");
  await openDay(page, cid, rid);
  await heldAt(page, "#simDetail");
  await endedDay(page, cid, rid, round);
  await openDay(page, cid, rid);
  await heldAt(page, "#simDetail");
});

test("a simulation's page with a setup: the steps, how you trade beside your days, the setups as a table", async ({ page, app }) => {
  test.setTimeout(240000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid } = await lockedSetup(page);
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  const row = page.locator("#simSetupList tbody tr", { hasText: "London sweep long" });
  await expect(row).toBeVisible();
  await expect(page.locator(".sim-steps li")).toHaveCount(4);
  await expect(page.locator("#simDays tbody tr")).toHaveCount(1);
  await heldAt(page, "#simulatorBody");
  // a setup's row opens its own page
  await row.locator("td").nth(1).click();
  await expect(page).toHaveURL(/\/setups\/s\d+$/);
  await expect(page.locator(".sim-how-setup h4", { hasText: "London sweep long" })).toBeVisible();
  await heldAt(page, "#simulatorBody");
  // Correct it opens his lines
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await page.getByRole("link", { name: /^Correct it/ }).click();
  await expect(page.locator("#simHowH")).toHaveText("How you trade");
  await expect(page.locator(".sim-line").first()).toBeVisible();
  await heldAt(page, "#simulatorBody");
});

// the stress of the layout: the most data, every width from a small phone to a wide screen
const WIDTHS = [320, 390, 768, 1280, 1920];
test("the stress: twelve simulations with the longest names, and a simulation with its setup, at every width", async ({ page, app }) => {
  test.setTimeout(300000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  for (let i = 0; i < 12; i++) {
    const name = `Wwwwwwwwwwwwwwwwwwwwwwwwww${String(i).padStart(2, "0")}`; // 28 characters, the widest letters
    expect((await post(page, "/api/v1/courses", { name, style: ["day", "scalp", "swing"][i % 3] }, `long-${i}`)).status).toBe(201);
  }
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simList tbody tr")).toHaveCount(12);
  await heldAt(page, "#simulatorBody", WIDTHS);
  const { cid, sid } = await lockedSetup(page);
  for (const at of [`/simulator/${cid}`, `/simulator/${cid}/how`, `/simulator/${cid}/setups/${sid}`]) {
    await page.goto(`${at}?asof=${ASOF}`);
    await expect(page.locator("#simulatorBody h2").first()).toBeVisible();
    await page.waitForTimeout(300);
    await heldAt(page, "#simulatorBody", WIDTHS);
  }
});

test("a new simulation: each of its five steps held to the layout rules at 1280 and 390", async ({ page }) => {
  test.setTimeout(120000);
  await page.goto(`/simulator/new?asof=${ASOF}`);
  await page.locator("#simNewName").fill("Layout of the steps");
  for (let i = 0; i < 5; i++) {
    await expect(page.locator("#simStepH")).toHaveText(new RegExp(`^Step ${i + 1} of 5`));
    await heldAt(page, "#simulatorBody");
    if (i < 4) await page.locator("#simNewGo").click();
  }
  // created: its page with its settings card, and the page that changes them
  await page.locator("#simNewGo").click();
  await expect(page.locator(".sim-settings")).toBeVisible();
  await heldAt(page, "#simulatorBody");
  await page.locator(".sim-settings a", { hasText: "Change settings" }).click();
  await expect(page.locator("#simSetForm")).toBeVisible();
  await heldAt(page, "#simulatorBody");
  // its Ideas card with a card written and its question
  await page.locator("#simSetForm a", { hasText: "Cancel" }).click();
  await page.locator("#simIdeaWords").fill("London takes the Asia high or low, untouched since Asia");
  await page.locator("#simIdeaGo").click();
  await expect(page.locator(".sim-idea h4")).toHaveText("London takes Asia");
  await heldAt(page, "#simulatorBody");
  // answered, then read into a condition
  await page.locator(".sim-idea-q input").fill("By a 1m wick");
  await page.locator(".sim-idea-q button").click();
  await page.locator("[data-cond]").click();
  await expect(page.locator(".sim-idea-said")).toBeVisible();
  await heldAt(page, "#simulatorBody");
});

test("an idea's examples to judge, and the agreement after, held to the layout rules at 1280 and 390", async ({ page, app }) => {
  test.setTimeout(120000);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Examples laid out", style: "day" }, "ex-layout");
  writeIdea(app, made.body.id);
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  await expect(page.locator("fieldset.sim-ex")).toHaveCount(3);
  await heldAt(page, "#simulatorBody");
  for (const [k, v] of [[0, "yes"], [1, "no"], [2, "no"]]) {
    const f = page.locator("fieldset.sim-ex").nth(k);
    await f.locator("label.sim-choice", { hasText: v === "yes" ? "Yes, that is it" : /^No$/ }).click(); // his click lands on the card
    await f.locator("input[type=text]").fill("because");
  }
  await page.locator("form.sim-idea-ex button[type=submit]").click();
  await expect(page.locator("#simIdeas .sim-idea-ex")).toContainText("agree on 2 of 3");
  await heldAt(page, "#simulatorBody");
});

test("a confirmed idea counted, held to the layout rules at 1280 and 390", async ({ page, app }) => {
  test.setTimeout(120000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Counted laid out", style: "day", markets: ["ALGO"] }, "count-layout");
  writeIdea(app, made.body.id, { confirmed: true });
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  await page.locator("[data-count]").click();
  await expect(page.locator(".sim-idea-count")).toBeVisible({ timeout: 60000 });
  await heldAt(page, "#simulatorBody");
});

test("a case it missed, its answer held to the layout rules at 1280 and 390", async ({ page, app }) => {
  test.setTimeout(120000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Missed laid out", style: "day", markets: ["ALGO"] }, "missed-layout");
  writeIdea(app, made.body.id, { condition: { steps: [{ checks: [{ ref: { tf: "1h", fact: "leg", field: "size" }, op: ">=", than: 999 }] }] } });
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  await page.locator("form.sim-idea-missed input[type=datetime-local]").fill("2024-01-09T10:00");
  await page.locator("form.sim-idea-missed button[type=submit]").click();
  await expect(page.locator(".sim-missed-said li")).toHaveCount(1);
  await heldAt(page, "#simulatorBody");
});

test("an idea from a drawing, its readings to pick, held to the layout rules at 1280 and 390", async ({ page, app }) => {
  test.setTimeout(120000);
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const made = await post(page, "/api/v1/courses", { name: "Drawn laid out", style: "day", markets: ["ALGO"] }, "drawn-layout");
  const at = Date.UTC(2024, 0, 9, 9, 0);
  await page.evaluate((d) => fetch("/api/drawings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) }), { coin: "ALGO", drawings: [{ id: "l1", tool: "horzray", points: [{ t: at - 3600000, p: 0.07 }], style: {} }] });
  await page.goto(`/simulator/${made.body.id}?asof=${ASOF}`);
  await page.locator("#simDrawnAt").fill("2024-01-09T10:00");
  await page.locator("#simDrawnGo").click();
  await expect(page.locator(".sim-readings")).toBeVisible({ timeout: 30000 });
  await heldAt(page, "#simulatorBody");
});

test("the Search page, held to the layout rules at 1280 and 390", async ({ page }) => {
  await page.goto(`/search?asof=${ASOF}`);
  await expect(page.locator("#searchSeen")).toBeVisible();
  await expect(page.locator("#simIdeaForm")).toBeVisible();
  await heldAt(page, "#simulatorBody");
});
