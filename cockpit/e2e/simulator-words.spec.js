// Every label of the Simulator's pages is from the design's list, The words (docs/simulator-design.md): the headings,
// the buttons, the fields' labels and the tables' heads. A label that is not in the list fails here: it is added to the
// list first. The same walk is made at 320, 390, 768, 1280 and 1920 wide for the day's panel: no control is too small
// and nothing overflows.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/simulator-words.spec.js
const path = require("path");
const fs = require("fs");
const { test, expect, ASOF, expectNoViolations, hasHorizontalOverflow } = require("./fixtures");
const controlAudit = require("./control-audit");
const { api, oneDay, newCourse, openDay, scripted, readTrades, LONDON, TREND } = require("./simulator-helpers");

test.use({ system: false, serverEnv: { NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

// the labels of the list: the first cell of each row of the tables under "## The words", a row of several split at its commas
function words() {
  const doc = fs.readFileSync(path.join(__dirname, "..", "..", "docs", "simulator-design.md"), "utf8");
  const part = doc.split("\n## The words\n")[1].split("\n## ")[0];
  const out = [];
  for (const line of part.split("\n")) {
    const m = line.match(/^\| ([^|]+?) \|/);
    if (!m || m[1] === "Label" || /^-+$/.test(m[1])) continue;
    out.push(m[1].trim()); // the whole cell: "From before, read only" is one label
    if (m[1].includes(", ")) for (const w of m[1].split(", ")) out.push(w.trim()); // and its parts: "Buy, Sell" is two
  }
  return out;
}
const LIST = words();
// a label of the list as a pattern: "N" stands for a number
const PATTERNS = LIST.map((w) => new RegExp(`^${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\bN (\w+)s\b/g, "N $1s?").replace(/\bN\b/g, "\\d+")}$`));
// a value is not a label: a number, a result in R, a clock time, a date
const VALUE = /^([+-]?\d+(\.\d+)?R?|\d{2}:\d{2}|[A-Z0-9]+, \w{3} \d{1,2} \w{3} \d{4})$/;
const known = (text, names) => VALUE.test(text) || names.includes(text) || PATTERNS.some((p) => p.test(text));

// what counts as a label on a page: headings, buttons, links drawn as buttons, table heads, field labels and legends.
// The choices of a form are values (a style, a window, a chart layer), and the chart is the Chart page's own
async function labels(page, root) {
  return page.evaluate((sel) => {
    const out = new Set();
    const skip = (el) => el.closest(".sim-choice, #simChart, .review-chart, .review-msg, .review-conv") || el.closest("[hidden]");
    for (const el of document.querySelectorAll(`${sel} :is(h2, h3, h4, h5, button, a.btn, thead th, label, legend, .sd-line b, summary b, .empty-state-title, #sdKicker, .sim-stands, #simDays td, .sd-out, .sim-act a, .crumbs li[aria-current], th[scope=row], .sd-figs span)`)) {
      if (skip(el)) continue;
      const c = el.cloneNode(true);
      for (const x of c.querySelectorAll(".k, .sd-side, svg")) x.remove(); // a heading's side note (a count, a time) is a value, not a label
      const t = c.textContent.replace(/\s+/g, " ").trim();
      if (t) out.add(t);
    }
    return [...out];
  }, root);
}
async function check(page, root, where, names) {
  const bad = (await labels(page, root)).filter((t) => !known(t, names));
  expect(bad, `${where}: labels that are not in The words`).toEqual([]);
}

test("the list of words is read, and a word that is not in it is caught", () => {
  expect(LIST.length).toBeGreaterThan(90);
  for (const w of ["Trade day N", "Go", "Submit the trade", "No trade today", "I know this day", "Seen in hindsight, not counted", "Buy", "Sell"]) expect(LIST).toContain(w);
  expect(known("Trade day 13", [])).toBe(true);
  expect(known("Day 2", [])).toBe(true);
  expect(known("Place it", [])).toBe(false);
  expect(known("Next day", [])).toBe(false);
  expect(known("Simulation A", ["Simulation A"])).toBe(true); // his own name for a simulation is his
  expect(known("1 plan so far", [])).toBe(true); // "N plans so far" stands for one plan too
  expect(known("3 plans so far", [])).toBe(true);
  expect(known("-1.1R", [])).toBe(true); // a value, not a label
  expect(known("Day 3 is open, its position placed", [])).toBe(true);
  expect(known("Your grade, before the result", [])).toBe(false);
});

test("every label of the Simulator's pages is in The words", async ({ page, app }) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  const names = ["Simulation A"];
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator(".empty-state")).toBeVisible();
  await check(page, "#simulatorBody", "the first page, empty", names);
  await page.goto(`/simulator/new?asof=${ASOF}`);
  await expect(page.locator("#simNewGo")).toBeVisible();
  await check(page, "#simulatorBody", "a new simulation", names);
  const { cid, rid, round } = await newCourse(page, "Simulation A");
  const base = `/api/v1/courses/${cid}/rounds/${rid}`, k = (s) => ({ "Idempotency-Key": `w-${s}` });
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simList")).toBeVisible();
  await check(page, "#simulatorBody", "the first page, a day open", names);
  // the not found pages
  for (const [url, where] of [["/simulator/c_nosuchone1", "a simulation not found"], [`/simulator/${cid}/days/r999`, "a day not found"], ["/nothing-here", "a page not found"]]) {
    await page.goto(`${url}?asof=${ASOF}`);
    await expect(page.locator(".empty-state")).toBeVisible();
    await check(page, "#simulatorBody", where, names);
  }
  // Settings' Simulator part
  await page.goto(`/settings/simulator?asof=${ASOF}`);
  await expect(page.locator("#setSim tbody tr").first()).toBeVisible();
  await check(page, "#settingsBody", "Settings, the Simulator part", names);
  // the day: nothing placed, a draft drawn and looked back from, the pass form
  await openDay(page, cid, rid);
  await check(page, "#simDetail", "a day, nothing placed", names);
  await page.locator("#sdPos [data-tool=long]").click();
  const box = await page.locator("#cvChart").boundingBox();
  const y = await page.evaluate(() => { const b = ChartView.chart.state.bars; return ChartView.chart.yOfPrice(b[b.length - 1].close * 0.996); });
  await page.mouse.click(box.x + box.width * 0.7, box.y + y);
  await expect(page.locator("#sdGo")).toBeVisible();
  await check(page, "#simDetail", "a day, a plan drawn", names);
  await page.locator("#rpBack, [aria-label='One candle back']").first().click().catch(() => {});
  await check(page, "#simDetail", "a day, a plan drawn while looking back", names);
  await page.evaluate(() => { const d = ChartView.day.drawings.filter((x) => !x.locked); ChartView.tools.setList(ChartView.day.drawings.filter((x) => x.locked)); return d.length; });
  await page.reload(); await openDay(page, cid, rid);
  await page.locator("#sdPos [data-ask=pass]").click();
  await check(page, "#simDetail", "a day, the pass form", names);
  await page.locator("#sdPos [data-ask-off]").click();
  // a plan that waits, its change form and its cancel form
  const p = await api(page, "POST", `${base}/positions`, { side: "long", entry: 97, stop: 95, target: 103, at: round.moment, grade: "A" }, k("p1"));
  expect(p.status, JSON.stringify(p.body)).toBe(201);
  await openDay(page, cid, rid);
  await page.reload(); await openDay(page, cid, rid);
  await check(page, "#simDetail", "a day, a plan that waits", names);
  await page.locator("#sdPos [data-ask=change]").click();
  await check(page, "#simDetail", "a day, the change form", names);
  await page.locator("#sdPos [data-ask-off]").click();
  await page.locator("#sdPos [data-ask=cancel]").click();
  await check(page, "#simDetail", "a day, the cancel form", names);
  await page.locator("#sdAsk").fill("The level broke.");
  await page.locator(".sd-ask button[type=submit]").click();
  await expect(page.locator("#sdPos [data-submit]")).toBeVisible();
  await check(page, "#simDetail", "a day, a trade to submit", names);
  await page.locator("#sdPos [data-submit]").click();
  await expect(page.locator("#sdEnd")).toBeVisible();
  await check(page, "#simDetail", "a day, another trade offered", names);
  await page.locator("#sdHind [data-ask=note]").click();
  await check(page, "#simDetail", "a day, the note form", names);
  await page.locator("#sdAsk").fill("A buy at eleven, seen after.");
  await page.locator(".sd-ask button[type=submit]").click();
  // a trade at the price now, filled, at the day's last minute and not submitted
  let r = (await api(page, "GET", base)).body;
  const t = await api(page, "POST", `${base}/positions`, { side: "long", stop: 99, target: 102, at: r.moment, grade: "B" }, k("p2"));
  expect(t.status, JSON.stringify(t.body)).toBe(201);
  await openDay(page, cid, rid); await page.reload(); await openDay(page, cid, rid);
  await check(page, "#simDetail", "a day, a filled trade", names);
  await api(page, "POST", `${base}/moves`, { to: r.end }, k("m-end"));
  await page.reload(); await openDay(page, cid, rid);
  await check(page, "#simDetail", "a day at its last minute, a trade to submit", names);
  await page.locator("#sdPos [data-submit]").click();
  await expect(page.locator("#sdEnd")).toBeVisible();
  await page.locator("#sdEnd").click();
  await expect(page.locator("#sdDone")).toContainText("The day is done");
  await check(page, "#simDetail", "a saved day", names);
  await page.locator("#sdDone [data-ask=edit]").click();
  await check(page, "#simDetail", "a saved day, the edit form", names);
  // its simulation's page and the first page with a day ended
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simDays")).toBeVisible();
  await check(page, "#simulatorBody", "a simulation's page", names);
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simList")).toBeVisible();
  await check(page, "#simulatorBody", "the first page, a day ended", names);
  // then read only, from an earlier build
  const file = require("path").join(app.dir, "simulator", cid, "events.jsonl"), n = fs.readFileSync(file, "utf8").trim().split("\n").length + 1;
  fs.appendFileSync(file, JSON.stringify({ n, id: `e${n}_old00000`, type: ["setup", "written"].join("."), v: 1, at: Date.now(), berlin: "2026-11-20T12:00:00+01:00", key: "old-w", data: { id: "sabcd1234", name: "A", parts: {}, trades: [] } }) + "\n");
  await page.goto(`/simulator?asof=${ASOF}`);
  await expect(page.locator("#simList")).toBeVisible();
  await check(page, "#simulatorBody", "the first page, one from before", names);
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simBeforeH")).toBeVisible();
  await check(page, "#simulatorBody", "a simulation from before", names);
  await openDay(page, cid, rid);
  await check(page, "#simDetail", "a day from before", names);
});

test("the labels of How you trade, on a day and on a simulation's page, are in The words", async ({ page, app }) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  const names = ["Teaching", "London sweep long", "London sweep short", "London sweeps"];
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid, ids, base } = await scripted(page, [["long", LONDON], ["long", LONDON], ["long", LONDON], ["long", TREND], ["short", LONDON], ["short", LONDON], ["short", LONDON]]);
  // a day: a trade to read, its six parts, the form that fixes them, and the earlier ones
  await openDay(page, cid, rid);
  const trade = page.locator(`#simDetail [data-trade="${ids[0]}"]`);
  await trade.locator("summary").click();
  await check(page, "#simDetail", "a day, a trade to read", names);
  await trade.getByRole("button", { name: "Read the trade" }).click();
  await expect(trade.locator(".sd-kept dt")).toHaveCount(6);
  await check(page, "#simDetail", "a day, a trade's six parts", names);
  await trade.getByRole("button", { name: "Fix this" }).click();
  await check(page, "#simDetail", "a day, the six parts fixed", names);
  await trade.getByLabel("Stop").fill("under the 15m swing low");
  await trade.getByRole("button", { name: "Save" }).click();
  await trade.locator(".sd-earlier summary").click();
  await check(page, "#simDetail", "a day, the earlier parts", names);
  // the simulation's page: the lines, the proposals, his setups and family, the trades that fit none, never a reason
  await readTrades(page, base, ids.slice(1));
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator("#simRead")).toBeVisible();
  await check(page, "#simulatorBody", "How you trade, before a reading", names);
  await page.locator("#simRead").click();
  await expect(page.locator("#simSetups")).toBeVisible();
  await check(page, "#simulatorBody", "How you trade, the proposals", names);
  const line = page.locator(".sim-line").first();
  await line.getByRole("button", { name: "Keep it" }).click();
  await page.locator(".sim-line").first().getByRole("button", { name: "Correct it" }).click();
  await check(page, "#simulatorBody", "How you trade, a line corrected", names);
  for (const [side, name] of [["Buy", "London sweep long"], ["Sell", "London sweep short"]]) {
    const prop = page.locator(".sim-how-setup", { has: page.locator("li", { hasText: side }) }).filter({ hasText: "Proposed" }).first();
    await prop.getByLabel("Name").fill(name);
    await prop.getByRole("button", { name: "Name it" }).click();
    await expect(page.locator(".sim-how-setup", { hasText: name }).first()).toBeVisible();
  }
  await page.locator("#simRead").click();
  await expect(page.locator(".sim-family")).toBeVisible();
  await check(page, "#simulatorBody", "How you trade, a family proposed", names);
  await page.locator(".sim-family").getByLabel("Name").fill("London sweeps");
  await page.locator(".sim-family").getByRole("button", { name: "Name it" }).click();
  await expect(page.locator(".sim-family .sim-how-setup")).toHaveCount(2);
  for (const d of await page.locator("#simSetups details").all()) await d.locator("summary").click();
  await check(page, "#simulatorBody", "How you trade, a family and its setups open", names);
  await page.locator("#simUnfit").getByRole("button", { name: "A new setup" }).click();
  await expect(page.locator("#simUnfit")).toContainText("Waiting for a new setup");
  await check(page, "#simulatorBody", "How you trade, a trade waiting for a new setup", names);
  // a line's condition, said back, the field that says what is wrong, a gap, a setup's check with its bar
  const lineOf = (start) => page.locator(".sim-line").filter({ has: page.locator(".sim-line-w", { hasText: start }) });
  for (const start of ["Your stop", "You want a level that is well tested"]) {
    if (await lineOf(start).getByRole("button", { name: "Keep it" }).count()) await lineOf(start).getByRole("button", { name: "Keep it" }).click();
  }
  await check(page, "#simulatorBody", "How you trade, a line to turn into a condition", names);
  for (const start of ["Your stop", "You want a level that is well tested"]) {
    await lineOf(start).getByRole("button", { name: "Turn it into a condition" }).click();
    await expect(lineOf(start).locator(".sim-cond")).toBeVisible();
  }
  await check(page, "#simulatorBody", "How you trade, a condition and a gap", names);
  await lineOf("Your stop").getByRole("button", { name: "Not what I mean" }).click();
  await check(page, "#simulatorBody", "How you trade, what is wrong with a condition", names);
  await lineOf("Your stop").getByRole("button", { name: "Cancel" }).click();
  for (const d of await page.locator("#simSetups .sim-check details").all()) await d.locator("summary").click();
  await check(page, "#simulatorBody", "How you trade, a setup's check", names);
});

test("the labels of a day set aside and of a simulation with no day ended are in The words", async ({ page, app }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 900 });
  oneDay(app);
  await page.goto(`/simulator?asof=${ASOF}`);
  const { cid, rid } = await newCourse(page, "Simulation B");
  await api(page, "POST", `/api/v1/courses/${cid}/rounds/${rid}/known`, {}, { "Idempotency-Key": "w-known" });
  await openDay(page, cid, rid);
  await expect(page.locator("#sdDone")).toContainText("I know this day");
  await check(page, "#simDetail", "a day set aside", ["Simulation B"]);
  await page.goto(`/simulator/${cid}?asof=${ASOF}`);
  await expect(page.locator(".empty-state")).toBeVisible();
  await check(page, "#simulatorBody", "a simulation with no day ended", ["Simulation B"]);
});

for (const [w, h] of [[1920, 1080], [1280, 800], [768, 1024], [390, 844], [320, 640]]) {
  test(`a day's panel at ${w}px: a plan that waits, a trade to submit and the saved day, axe clean, every control answers the hand, nothing overflows`, async ({ page, app }) => {
    test.setTimeout(300000);
    await page.setViewportSize({ width: w, height: h });
    oneDay(app);
    await page.goto(`/simulator?asof=${ASOF}`);
    const { cid, rid, round } = await newCourse(page, "Wwwwwwwwwwwwwwwwwwwwwwwwwwww");
    const base = `/api/v1/courses/${cid}/rounds/${rid}`, k = (s) => ({ "Idempotency-Key": `p-${s}` });
    const look = async (where) => {
      await openDay(page, cid, rid);
      await expectNoViolations(page, where);
      expect(await controlAudit(page, "#simDetail"), where).toEqual([]);
      expect(await hasHorizontalOverflow(page), where).toBe(false);
    };
    await look("nothing placed");
    const p = await api(page, "POST", `${base}/positions`, { side: "long", entry: 97, stop: 95, target: 103, at: round.moment, grade: "A" }, k("p1"));
    expect(p.status, JSON.stringify(p.body)).toBe(201);
    await api(page, "POST", `${base}/talk`, { id: p.body.positions[0].id, words: "The 4H came down into the daily level, so I wait for the pullback into the gap." }, k("t1"));
    await page.reload();
    await look("a plan that waits");
    for (const form of ["change", "cancel"]) {
      await page.locator(`#sdPos [data-ask=${form}]`).click();
      await expectNoViolations(page, `the ${form} form`);
      expect(await controlAudit(page, "#simDetail"), `the ${form} form`).toEqual([]);
      expect(await hasHorizontalOverflow(page), `the ${form} form`).toBe(false);
      await page.locator("#sdPos [data-ask-off]").click();
    }
    await api(page, "POST", `${base}/positions/${p.body.positions[0].id}/cancel`, { why: "The 15m closed under the level I wanted to hold, so the idea was gone before the price came.", at: round.moment }, k("x1"));
    await page.reload();
    await look("a trade to submit");
    await api(page, "POST", `${base}/positions/${p.body.positions[0].id}/submit`, {}, k("s1"));
    await api(page, "POST", `${base}/notes`, { words: "11:00 looked like a buy too, I saw it after.", at: round.moment }, k("n1"));
    await api(page, "POST", `${base}/end`, {}, k("e1"));
    await page.reload();
    await look("the saved day");
    await page.locator("#sdDone [data-ask=edit]").click();
    expect(await hasHorizontalOverflow(page), "the edit form").toBe(false);
    expect(await controlAudit(page, "#simDetail"), "the edit form").toEqual([]);
  });
}
