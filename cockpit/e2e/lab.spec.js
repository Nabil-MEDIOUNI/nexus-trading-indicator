// The Lab (web/lab-view.js, docs/cockpit.md D45): every trade the trader reviews, with its own address, the chart borrowed from the
// Chart tab and replayed from the entry, the review as a conversation with Claude, grades, quick answers, the trader's own trades
// drawn on the chart, deleting only after a yes and the bin.
const { test, expect, ASOF } = require("./fixtures");
const fs = require("fs");
const path = require("path");

const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000);
const setup = (k, side = 1) => ({ id: `sweep|ALGO|15m|${AT - k * 900000}`, set: "sweep", setTitle: "Sweep then CHoCH", coin: "ALGO", kz: "London", trigTf: "15m", t: AT - k * 900000, side, entry: 0.0968, stop: side === 1 ? 0.0955 : 0.0981, target: side === 1 ? 0.099 : 0.0946, targetName: "PDH", plannedR: 1.7, outcome: { R: k % 2 ? 1.6 : -1.05, exit: k % 2 ? "target" : "stop", mins: 60 }, level: "Asia low", levelKind: "Asia" });
function seed(app, n = 3, labels) {
  fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
  fs.writeFileSync(path.join(app.dir, "lab", "review-sample.json"), JSON.stringify({ madeAt: "test", setups: Array.from({ length: n }, (_, k) => setup(k + 1)) }));
  if (labels) fs.writeFileSync(path.join(app.dir, "lab", "labels.json"), JSON.stringify(labels));
}
const idOf = (k) => `rules|sweep|ALGO|15m|${AT - k * 900000}`;
const ready = (page) => page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.lab && ChartView.chart && ChartView.chart.replay.on && ChartView.chart.state.ready);
const trades = (page) => page.evaluate(() => fetch("/api/lab/trades").then((r) => r.json()).then((d) => d.trades));
const openLab = async (page, rest = "") => { await page.goto(`/playbook${rest}?asof=${ASOF}`); await ready(page); };

test.use({ serverEnv: { NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });

test.describe("the Lab", () => {
  test("its own addresses: /playbook opens the newest trade at its entry, each trade has its address, Back and Forward walk them", async ({ page, app }) => {
    seed(app);
    await openLab(page);
    await expect(page).toHaveURL(new RegExp(`/playbook/${encodeURIComponent(idOf(1)).replace(/[|]/g, "\\|")}`));
    expect(await page.evaluate(() => ChartView.chart.replay.state().moment)).toBe(AT - 900000); // blind at the entry
    await page.locator("#labItems button").nth(1).click();
    await ready(page);
    await expect(page).toHaveURL(new RegExp(encodeURIComponent(idOf(2)).replace(/[|]/g, "\\|")));
    await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, AT - 2 * 900000);
    await page.goBack();
    await page.waitForFunction((id) => ChartView.lab && ChartView.lab.t.id === id, idOf(1));
    // a trade's address opens that trade directly
    await openLab(page, "/" + encodeURIComponent(idOf(3)));
    expect(await page.evaluate(() => ChartView.lab.t.id)).toBe(idOf(3));
    // the old review page forwards here
    await page.goto(`/review.html`);
    await expect(page).toHaveURL(/\/playbook/);
    await page.goto(`/lab/${encodeURIComponent(idOf(2))}?asof=${ASOF}`); // the Lab's addresses forward too
    await expect(page).toHaveURL(/\/playbook\/rules/);
  });

  test("the chart goes back to the Chart tab as the trader left it, and the Lab gets it again", async ({ page, app }) => {
    seed(app);
    await page.addInitScript(() => { try { localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "5m" })); } catch (e) { /* storage blocked */ } });
    await openLab(page);
    await page.getByRole("tab", { name: "Chart" }).click();
    await page.waitForFunction(() => document.getElementById("chartTab").contains(document.getElementById("cvRoot")) && !ChartView.lab && ChartView.chart.state.ready === "ALGO|5m");
    expect(await page.evaluate(() => ({ replay: ChartView.chart.replay.on, lab: document.body.classList.contains("lab-mode") }))).toEqual({ replay: false, lab: false });
    await expect(page).toHaveURL(/\/(\?[^#]*)?(#.*)?$/);
    await page.getByRole("tab", { name: "Review" }).click();
    await ready(page);
    expect(await page.evaluate(() => document.getElementById("labChart").contains(document.getElementById("cvRoot")))).toBe(true);
  });

  test("the review: grade (click again to clear), quick answers, a name, the conversation with Claude, edit, delete and undo, submit", async ({ page, app }) => {
    seed(app);
    await openLab(page);
    const id = idOf(1), saved = async () => (await trades(page)).find((t) => t.id === id);
    await expect(page.locator("#labSubmit")).toBeDisabled(); // a grade first
    await page.locator('[data-grade="A+"]').click();
    await expect(page.locator('[data-grade="A+"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator('[data-grade="A+"]').click();
    await expect(page.locator('[data-grade="A+"]')).toHaveAttribute("aria-pressed", "false");
    await page.locator('[data-grade="A"]').click();
    await page.getByRole("button", { name: "Sweep too small" }).click();
    await page.locator("#labName").fill("Asia low sweep");
    await expect.poll(async () => (await saved()).name).toBe("Asia low sweep");
    // the first message is the why; Claude answers with the chart and the entry read
    await page.locator("#labAsk").fill("OLD WORDS the sweep took the Asia low");
    await page.getByRole("button", { name: "Send to Claude" }).click();
    await expect(page.locator("#labConv")).toContainText("model claude-opus-5-5, effort high", { timeout: 20000 });
    await expect(page.locator("#labConv")).toContainText("first answer");
    await expect(page.locator("#labConv")).toContainText("chart seen");
    await expect(page.locator(".lab-chips .sugg", { hasText: "clean sweep" })).toBeVisible(); // its quick answers, to pick
    // edit the first message: Claude reads the conversation as it is now
    await page.locator(".lab-msg.trader").first().hover();
    await page.locator(".lab-msg.trader").first().getByRole("button", { name: "Edit" }).click();
    await page.locator("#labEditBox").fill("the sweep took the Asia low");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.locator(".lab-msg.trader").first()).toContainText("edited");
    await page.locator("#labAsk").fill("and the 1H?");
    await page.locator("#labAsk").press("Control+Enter");
    await expect(page.locator(".lab-msg.claude").last()).toContainText("a follow-up", { timeout: 20000 });
    await expect(page.locator(".lab-msg.claude").last()).toContainText("old words gone");
    // delete a message, then undo
    const n = (await saved()).dialog.length;
    await page.locator(".lab-msg.claude").first().hover();
    await page.locator(".lab-msg.claude").first().getByRole("button", { name: "Delete" }).click();
    await expect.poll(async () => (await saved()).dialog.length).toBe(n - 1);
    await page.locator("#labUndoMsg").click();
    await expect.poll(async () => (await saved()).dialog.length).toBe(n);
    // submit; a change after it makes it a draft again
    await page.locator("#labSubmit").click();
    await expect(page.locator("#labSubmit")).toBeDisabled();
    const t = await saved();
    expect([t.submitted, t.grade, t.tags]).toEqual([true, "A", ["Sweep too small"]]);
    expect(t.entryChart && t.entryChart.nexusTable).toBeTruthy(); // the chart at the entry, kept with the trade
    await page.getByRole("button", { name: "Not real liquidity" }).click();
    await expect(page.locator("#labSubmit")).toBeEnabled();
    await expect(page.locator("#labCount")).toContainText("0 submitted");
  });

  test("Help me phrase it works on the message, and keeping or using it is the trader's choice", async ({ page, app }) => {
    seed(app);
    await openLab(page);
    await page.locator("#labAsk").fill("sweep small no story");
    await page.getByRole("button", { name: "Phrase it with Claude" }).click();
    await expect(page.locator(".lab-sugg")).toContainText("Phrased: sweep small no story", { timeout: 20000 });
    await page.getByRole("button", { name: "Keep mine" }).click();
    await expect(page.locator("#labAsk")).toHaveValue("sweep small no story");
    await page.getByRole("button", { name: "Phrase it with Claude" }).click();
    await page.getByRole("button", { name: "Use this" }).click({ timeout: 20000 });
    await expect(page.locator("#labAsk")).toHaveValue(/^Phrased: /);
    // the box grows with its text
    const h0 = await page.locator("#labAsk").evaluate((e) => e.offsetHeight);
    await page.locator("#labAsk").fill("1\n2\n3\n4\n5\n6\n7");
    const h1 = await page.locator("#labAsk").evaluate((e) => ({ h: e.offsetHeight, fits: e.scrollHeight <= e.clientHeight + 1 }));
    expect(h1.h).toBeGreaterThan(h0);
    expect(h1.fits).toBe(true);
  });

  test("a new trade: pick the moment, draw a long, the panel fills; moving it updates it; deleting asks, Keep it keeps it, Delete bins it, Restore brings it back", async ({ page, app }) => {
    seed(app, 1);
    await openLab(page);
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ALGO"]').click();
    await page.locator('[data-pick-tf="15m"]').click();
    const local = await page.evaluate((t) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t)).replace(" ", "T"), AT - 8 * 3600000);
    await page.locator("#labNewAt").fill(local);
    await page.getByRole("button", { name: "Open the chart" }).click();
    await expect(page).toHaveURL(/\/playbook\/new/);
    await ready(page);
    expect(await page.evaluate(() => ChartView.chart.replay.state().moment)).toBe(AT - 8 * 3600000);
    await page.getByRole("button", { name: "Draw a long" }).click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 3], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(p.x, p.y);
    await expect(page.locator("#labDetail .lab-sub")).toContainText("your trade", { timeout: 10000 });
    await expect(page).toHaveURL(/\/playbook\/mine/);
    let mine = (await trades(page)).find((t) => t.source === "mine");
    expect(mine.side).toBe(1);
    // move the target up: the trade follows
    const g = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[2].t), y: r.top + c.series.priceToCoordinate(d.points[2].p) }; });
    await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x, g.y - 40, { steps: 6 }); await page.mouse.up();
    await expect.poll(async () => (await trades(page)).find((t) => t.id === mine.id).target).toBeGreaterThan(mine.target);
    // removing the position asks; Keep it keeps everything
    await page.evaluate(() => { const tl = ChartView.tools; tl.setList(tl.list); }); // nothing selected
    await page.locator("#labDelete").click();
    await expect(page.locator("#labConfirm")).toBeVisible();
    await page.getByRole("button", { name: "Keep it" }).click();
    expect((await trades(page)).find((t) => t.id === mine.id).deletedAt).toBeNull();
    // the Delete key on the selected position asks too
    const mid = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (c.xOf(d.points[0].t) + c.xOf(d.points[3].t)) / 2, y: r.top + c.series.priceToCoordinate((d.points[0].p + d.points[2].p) / 2) }; });
    await page.mouse.click(mid.x, mid.y); // the middle of its profit zone selects it
    await expect(page.locator("#dtMenu")).toBeVisible();
    await page.keyboard.press("Delete");
    await expect(page.locator("#labConfirm")).toBeVisible();
    expect(await page.evaluate(() => ChartView.tools.list.some((d) => d.id === "trade-position"))).toBe(true); // still on the chart
    await page.locator("#labConfirmYes").click();
    await expect.poll(async () => (await trades(page)).find((t) => t.id === mine.id).deletedAt).not.toBeNull();
    // the bin, and back
    await page.locator("#labBinLink").click();
    await page.locator("#labItems button").first().click();
    await page.getByRole("button", { name: "Restore this trade" }).click();
    await expect.poll(async () => (await trades(page)).find((t) => t.id === mine.id).deletedAt).toBeNull();
  });

  test("on a setup, the trader's positions are lessons: dragging the rules' position keeps it and adds your version, a drawn long is another, deleting asks, nothing overrides", async ({ page, app }) => {
    // 2026-10-04: "I couldn't move the position, adding a new position overrides the old and I couldn't delete the new and go
    // back to the old; the position I drew shouldn't override, it shall be a lesson to that review"
    seed(app, 2);
    await openLab(page);
    const id = idOf(1), saved = async () => (await trades(page)).find((t) => t.id === id);
    const posXY = (which, k) => page.evaluate(([which, k]) => { const c = ChartView.chart, d = which === "rules" ? ChartView.tools.list.find((x) => x.id === "trade-position") : ChartView.tools.list.filter((x) => x.id !== "trade-position" && (x.tool === "long" || x.tool === "short"))[which], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (c.xOf(d.points[0].t) + c.xOf(d.points[3].t)) / 2, y: r.top + c.series.priceToCoordinate((d.points[0].p + d.points[k].p) / 2), entry: d.points[0].p }; }, [which, k]);
    // drag the rules' position up: it springs back, your version stays where you dropped it
    const a = await posXY("rules", 2);
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x, a.y - 50, { steps: 6 }); await page.mouse.up();
    await expect.poll(async () => (await saved()).drawings.filter((d) => d.tool === "long").length).toBe(1);
    const rules = await page.evaluate(() => ChartView.tools.list.find((x) => x.id === "trade-position").points[0].p);
    expect(rules).toBeCloseTo(0.0968, 10); // the rules' entry, where it was
    const lesson = (await saved()).drawings[0];
    expect(lesson.points[0].p).toBeGreaterThan(0.0968);
    await expect(page.locator("#labLessons li")).toHaveCount(1);
    // a long drawn: a second lesson on the same setup, no new trade
    await page.locator('#dtBar [data-tool="long"]').click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 8], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.low) }; });
    await page.mouse.click(p.x, p.y);
    await expect(page.locator("#labLessons li")).toHaveCount(2);
    expect((await trades(page)).filter((t) => t.source === "mine")).toHaveLength(0);
    expect(await page.evaluate(() => ChartView.lab.t.id)).toBe(id); // still the same setup
    // deleting a lesson asks: Keep it keeps it, Delete removes it
    await page.locator("#labLessons [data-lesson-del]").first().click();
    await expect(page.locator("#labConfirm")).toBeVisible();
    await page.getByRole("button", { name: "Keep it" }).click();
    await expect(page.locator("#labLessons li")).toHaveCount(2);
    const b = await posXY(1, 2);
    await page.mouse.click(b.x, b.y); await expect(page.locator("#dtMenu")).toBeVisible();
    await page.keyboard.press("Delete");
    await expect(page.locator("#labConfirm")).toBeVisible();
    await page.getByRole("button", { name: "Delete lesson" }).click();
    await expect(page.locator("#labLessons li")).toHaveCount(1);
    await expect.poll(async () => (await saved()).drawings.filter((d) => d.tool === "long").length).toBe(1);
    // the rules' position cannot be deleted from the chart
    const c = await page.evaluate(() => { const ch = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === "trade-position"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + (ch.xOf(d.points[0].t) + ch.xOf(d.points[3].t)) / 2, y: r.top + ch.series.priceToCoordinate(d.points[1].p) - 3 }; }); // the bottom of its stop zone, clear of the lesson
    await page.mouse.click(c.x, c.y); await expect(page.locator("#dtMenu")).toBeVisible();
    await page.keyboard.press("Delete");
    await expect(page.locator("#labConfirm")).toBeHidden();
    expect(await page.evaluate(() => ChartView.tools.list.some((x) => x.id === "trade-position"))).toBe(true);
    // the lessons stay with the setup after leaving it and coming back
    await page.locator("#labItems button").nth(1).click(); await ready(page);
    await page.locator("#labItems button").nth(0).click(); await ready(page);
    await expect(page.locator("#labLessons li")).toHaveCount(1);
    expect(await page.evaluate(() => ChartView.tools.list.filter((x) => x.tool === "long").length)).toBe(2);
  });

  test("the setup's position reaches to where it hit the stop or the target", async ({ page, app }) => {
    // 2026-10-04: "the position of the review should get its width wider to the level where it hit the SL/TP"
    seed(app, 1); // the setup's outcome: 60 minutes after its entry
    await openLab(page);
    const end = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points[3].t - d.points[0].t; });
    expect(end).toBe(60 * 60000);
  });

  test("a locked trade of the trader's own opens without an error and shows its result in R, no fees, reaching to its exit", async ({ page, app }) => {
    // 2026-10-05: "there's inconsistancy in the take profit": the panel said +0.7R (after fees), the replay +1.5R, and the
    // hint "Cannot read properties of null (reading 'outcome')"
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null, locked: true, result: { exit: "target", R: 1.617, at: at + 62 * 60000, mins: 62 } }; // R as it was stored, after fees
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    await openLab(page);
    await expect(page.locator(".lab-outcome .lab-res")).toHaveText("Target hit, +1.7R"); // 0.0022 / 0.0013, as the replay counts it
    await expect(page.locator("#labHint")).not.toContainText("Cannot read");
    const end = await page.evaluate(() => { const d = ChartView.tools.list.find((x) => x.id === "trade-position"); return d.points[3].t - d.points[0].t; });
    expect(end).toBe(62 * 60000);
    expect(errors).toEqual([]);
  });

  test("the trader's own trade has no lessons (its position is the trade), and the quick answers have what was right and what was wrong", async ({ page, app }) => {
    // 2026-10-05: "why the Quick answers are all related to losses? and if it's a manual trade why do i need lesson section?"
    const at = AT - 8 * 3600000, mine = { id: "mine|1|1", source: "mine", name: "", coin: "ALGO", tf: "15m", side: 1, entryTime: at, entry: 0.0968, stop: 0.0955, target: 0.099, grade: null, tags: [], dialog: [], submitted: false, submittedAt: null, entryChart: null, drawings: [], rules: null, createdAt: at, updatedAt: at, deletedAt: null };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "trades.json"), JSON.stringify([mine]));
    await openLab(page);
    await expect(page.locator(".lab-quick-group h5")).toHaveText(["What was right", "What was wrong"]);
    await page.getByRole("button", { name: "Clean CHoCH", exact: true }).click(); // a reason for the trade
    await expect.poll(async () => (await trades(page))[0].tags).toEqual(["Clean CHoCH"]);
    await expect(page.locator("#labLessons")).toHaveCount(0);
    // a second long drawn on it is not kept: the trade has its position
    await page.locator('#dtBar [data-tool="long"]').click();
    const p = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 8], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.low) }; });
    await page.mouse.click(p.x, p.y);
    await expect(page.locator("#labHint")).toContainText("already has its position");
    expect(await page.evaluate(() => ChartView.tools.list.filter((x) => x.tool === "long" || x.tool === "short").length)).toBe(1);
    await page.waitForTimeout(800); // the drawings would be saved by now
    expect((await trades(page))[0].drawings).toEqual([]);
  });

  test("the replay plays at 3 candles a second by default", async ({ page, app }) => {
    seed(app, 1);
    await openLab(page);
    await expect(page.locator("#rpSpeed")).toHaveValue("3");
    const m0 = await page.evaluate(() => ChartView.chart.replay.state().moment);
    await page.locator("#rpPlay").click();
    await page.waitForTimeout(2000);
    await page.locator("#rpPlay").click();
    const steps = (await page.evaluate(() => ChartView.chart.replay.state().moment) - m0) / 900000;
    expect(steps).toBeGreaterThanOrEqual(4); // about 6 in 2 seconds
    expect(steps).toBeLessThanOrEqual(8);
  });

  test("switching trades and timeframes never shows a blank chart, and fast switches keep the replay at the moment", async ({ page, app }) => {
    // 2026-10-04: "the chart sometimes appears blank when changing timeframe or coin or trade setup": every switch faded the chart
    // to nothing for two frames; and a switch during a load forgot the replay (the chart showed what came after the entry)
    seed(app, 3);
    await openLab(page);
    await page.evaluate(() => {
      window.__blank = 0;
      const tick = () => { if (getComputedStyle(document.getElementById("cvChart")).opacity === "0") window.__blank++; requestAnimationFrame(tick); };
      tick();
    });
    for (const k of [1, 2, 0]) { await page.locator("#labItems button").nth(k).click(); await ready(page); }
    for (const tf of ["1h", "4h", "5m", "15m"]) { await page.locator(`#cvTfs [data-tf="${tf}"]`).click(); await page.waitForTimeout(60); }
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__blank)).toBe(0); // no frame without the chart
    const s = await page.evaluate(() => ChartView.chart.replay.state());
    expect(s.on).toBe(true);
    expect(s.moment).toBe(await page.evaluate(() => ChartView.lab.t.entryTime));
  });

  test("the read, names from Claude, why the grade, lock and the result, delete forever", async ({ page, app }) => {
    seed(app, 1);
    await openLab(page);
    const id = idOf(1), saved = async () => (await trades(page)).find((t) => t.id === id);
    // the read: what the entry, the stop and the target sit at (once the chart at the entry is stored)
    await expect(page.locator("#labRead .lab-read")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("#labRead")).toContainText("Entry");
    await expect(page.locator("#labRead")).toContainText("Target");
    // names: Claude suggests, one click uses one
    await page.getByRole("button", { name: "Suggest names" }).click();
    await page.getByRole("button", { name: "1H FVG reclaim" }).click();
    await expect.poll(async () => (await saved()).name).toBe("1H FVG reclaim");
    await expect(page.locator("#labItems button[aria-current='true'] .nm")).toHaveText("1H FVG reclaim");
    // why the grade, one line
    await page.locator('[data-grade="A"]').click();
    await page.locator("#labWhy").fill("clean Asia sweep with the 4H");
    await expect.poll(async () => (await saved()).gradeWhy).toBe("clean Asia sweep with the 4H");
    // Claude suggests the why too, from what the price did before the entry (the story), one click uses one
    await page.getByRole("button", { name: "Suggest a why" }).click();
    const why = page.locator("[data-use-why]").first();
    await expect(why).toContainText("Swept the Asia low"); // the story itself: tests/test_lab_trades.py Story (a test server has no candles)
    await why.click();
    await expect.poll(async () => (await saved()).gradeWhy).toContain("Swept the Asia low and closed back");
    await expect(page.locator("#labWhy")).toHaveValue(/Swept the Asia low/);
    // a trade of the trader's own: lock it, it is fixed and shows how it did; unlock frees it
    await page.getByRole("button", { name: "New trade" }).click();
    await page.locator('[data-pick-coin="ALGO"]').click(); await page.locator('[data-pick-tf="15m"]').click();
    const local = await page.evaluate((t) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(t)).replace(" ", "T"), AT - 8 * 3600000);
    await page.locator("#labNewAt").fill(local);
    await page.getByRole("button", { name: "Open the chart" }).click();
    await ready(page);
    await page.getByRole("button", { name: "Draw a long" }).click();
    const pt = await page.evaluate(() => { const c = ChartView.chart, b = c.bars[c.bars.length - 3], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(b.time), y: r.top + c.series.priceToCoordinate(b.close) }; });
    await page.mouse.click(pt.x, pt.y);
    await expect(page.getByRole("button", { name: "Lock the position" })).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: "Lock the position" }).click();
    await expect(page.locator(".lab-outcome .lab-res")).toBeVisible({ timeout: 15000 });
    const mine = (await trades(page)).find((t) => t.source === "mine");
    expect(mine.locked).toBe(true);
    expect(mine.result && mine.result.exit).toBeTruthy();
    expect(await page.evaluate(() => ChartView.tools.list.find((d) => d.id === "trade-position").locked)).toBe(true); // fixed on the chart
    await page.getByRole("button", { name: "Unlock to move it" }).click();
    await expect(page.getByRole("button", { name: "Lock the position" })).toBeVisible();
    // delete, then delete forever from the deleted trades
    await page.locator("#labDelete").click(); await page.locator("#labConfirmYes").click();
    await page.locator("#labBinLink").click();
    await page.locator("#labItems button").first().click();
    await page.getByRole("button", { name: "Delete forever" }).click();
    await page.locator("#labConfirmYes").click();
    await expect.poll(async () => (await trades(page)).some((t) => t.id === mine.id)).toBe(false);
  });

  test("one layout: the top bar lines up with the content, every control has one height, name and why are matching rows", async ({ page, app }) => {
    // 2026-10-05: "i want a better layout, the content of the sidebar, the way inputs should match and buttons, and toolbar is
    // adjusted with the content of the page and have better name than playbook"
    seed(app, 2);
    await page.setViewportSize({ width: 1600, height: 900 });
    await openLab(page);
    await expect(page.getByRole("tab", { name: "Review" })).toHaveAttribute("aria-selected", "true");
    await page.locator('[data-grade="A"]').click();
    await expect(page.locator("#labWhy")).toBeVisible();
    const box = (sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), r: Math.round(r.right), h: Math.round(r.height), w: Math.round(r.width) }; });
    // the top bar: the brand over the sidebar's content, the right end over the chart's right edge
    const brand = await box(".topbar .brand"), search = await box("#labSearch"), right = await box(".topbar .top-right"), lab = await box(".lab");
    expect(brand.x).toBe(search.x);
    expect(Math.abs(right.r - lab.r)).toBeLessThanOrEqual(12);
    // one height for every control of the sidebar and the panel
    const heights = {};
    for (const sel of ["#labSearch", "#labNewBtn", ".lab-src-seg", ".lab-state-seg", "#labName", "#labWhy", "#labSuggest", "#labSuggestWhy", ".lab-verdict", "#labPrev", "#labNext", "#labSubmit"]) heights[sel] = (await box(sel)).h;
    expect([...new Set(Object.values(heights))], JSON.stringify(heights)).toEqual([32]);
    await page.locator(".lab-more summary").click();
    expect((await box("#labGrade")).h).toBe(32);
    // no word of a switch or a dropdown is cut off
    const cut = await page.evaluate(() => [...document.querySelectorAll(".lab-seg button")].filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent));
    expect(cut).toEqual([]);
    // name and why: the same row, label, input, button, edges in line
    const name = await box("#labName"), why = await box("#labWhy"), sn = await box("#labSuggest"), sw = await box("#labSuggestWhy");
    expect([name.x, name.r]).toEqual([why.x, why.r]);
    expect([sn.x, sn.r]).toEqual([sw.x, sw.r]);
  });

  test("the page never scrolls as a whole, at the trader's zoom too", async ({ page, app }) => {
    const long = "The 15m drew a CHoCH and most of the bias agreed, but the 1H and 4H had just made a low. ".repeat(6);
    seed(app, 30, { [setup(1).id]: { decision: "skip", notes: long, dialog: [1, 2, 3, 4].map((k) => ({ from: k % 2 ? "trader" : "claude", text: long, at: k })) } });
    for (const [w, h] of [[1600, 745], [1280, 650]]) {
      await page.setViewportSize({ width: w, height: h });
      await openLab(page, "/" + encodeURIComponent(idOf(1)));
      await expect(page.locator(".lab-msg").first()).toBeVisible();
      const m = await page.evaluate(() => ({ doc: document.scrollingElement.scrollHeight, inner: innerHeight, wide: document.scrollingElement.scrollWidth > innerWidth }));
      expect(m.doc, `${w}x${h}`).toBeLessThanOrEqual(m.inner);
      expect(m.wide).toBe(false);
    }
  });
});
