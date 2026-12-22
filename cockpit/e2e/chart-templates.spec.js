// A drawing's own menu, his own templates and the link to one drawing (the trader, 22 Dec 2026: "copy link to a drawing in a
// chart ... apply template in the modal of the right click ... adding template ... deleting template with confirmation").
// The right click on a drawing against the one on the empty chart, its side list (web/chart-menu.js: hover, keys, tap, the room it
// has, what closes it), a template put on that drawing alone, a look saved under a
// name and worn elsewhere, after a reload and on a review, a name taken, a template deleted and its drawings left as they are,
// and a copied address on every kind of chart: the coin's, a replay, a review, a playground day, a trial, a lab day, a
// Simulator day. The store is tests/test_drawing_templates.py.
// Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/chart-templates.spec.js
const path = require("path");
const { test, expect, ALGO, ASOF, SYS, seedReadable, installKraken, installSocket } = require("./fixtures");
const { chartStart, openChart } = require("./chart-helpers");
const { seed, idOf, openReviews, ready } = require("./reviews-helpers");
const { MACHINE_HISTORY, NO_HISTORY, NO_HISTORY_WHY, oneDay, newCourse, openDay } = require("./simulator-helpers");

const SHOTS = process.env.NEXUS_SHOTS || ""; // a folder: each look is kept there as a picture, to be judged by eye
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const N = ALGO.m15.filter((b) => b.time + 900000 <= ASOF).length, T = (back) => ALGO.m15[N - back].time; // the candles closed at the test's clock
const LOOK = { color: "rgba(10, 120, 30, 1)", width: 3, dash: 0, text: "", textColor: "rgba(0, 0, 0, 1)", fontSize: 10, showPrice: true };
const ZONE = { border: "rgba(0, 0, 0, 0)", width: 1, dash: 2, fill: "rgba(247, 82, 95, 0.2)", extendRight: true, middle: { show: false, color: "rgba(0, 0, 0, 1)", dash: 2 }, text: "", textColor: "rgba(0, 0, 0, 1)", fontSize: 10, bold: true }; // the platform's own rectangle
const ray = (id, p, back = 30, style = {}) => ({ id, tool: "horzray", points: [{ t: T(back), p }], style: { ...LOOK, color: "rgba(247, 82, 95, 1)", width: 1, ...style }, template: null });
const put = (app, list, drop = []) => fetch(`${app.url}/api/drawings`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ coin: "ALGO", put: list, drop }) });
const templates = async (app) => (await fetch(`${app.url}/api/drawings/templates`)).json();
const give = (app, tool, name, style) => fetch(`${app.url}/api/drawings/templates`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tool, name, style }) });
const list = (page) => page.evaluate(() => ChartView.tools.list.map((d) => JSON.parse(JSON.stringify(d))));
const one = async (page, id) => (await list(page)).find((d) => d.id === id);
const chosen = (page) => page.evaluate(() => (ChartView.tools.selected ? ChartView.tools.selected.id : null));
const loaded = (page, n) => expect.poll(() => page.evaluate(() => (typeof ChartView !== "undefined" && ChartView.tools ? ChartView.tools.list.length : -1))).toBe(n);
// where a drawing is on the page: a little right of a ray's start, or a rectangle's middle. null: not in view
const spot = (page, id) => page.evaluate((id) => {
  const c = ChartView.chart, R = document.getElementById("cvChart").getBoundingClientRect(), d = ChartView.tools.list.find((x) => x.id === id), q = d.points, x = c.xAt(q[0].t), y = c.series.priceToCoordinate(q[0].p);
  if (x == null || y == null) return null;
  const at = q.length > 1 ? [(x + c.xAt(q[1].t)) / 2, (y + c.series.priceToCoordinate(q[1].p)) / 2] : [x + 25, y];
  return at[0] > 0 && at[0] < R.width - 40 && at[1] > 0 && at[1] < R.height - 20 ? { x: R.left + at[0], y: R.top + at[1] } : null;
}, id);
const inView = (page, id) => expect.poll(async () => !!(await spot(page, id)), { message: `${id} is in view` }).toBe(true);
const rightClick = async (page, id) => { const p = await spot(page, id); await page.mouse.click(p.x, p.y, { button: "right" }); await expect(page.locator("#cvCtx")).toBeVisible(); };
const words = (page) => page.locator("#cvCtx .cx-words").allInnerTexts();
const act = (page, a) => page.locator(`#cvCtx [data-ctx="${a}"]`).click();
const side = (page) => page.locator("#cvCtxSide");
const sideWords = (page) => page.locator("#cvCtxSide .cx-words").allInnerTexts();
const binOf = (page, name) => page.locator(`#cvCtxSide .cx-bin[data-name="${name}"]`);
const wear = async (page, id, name) => { await rightClick(page, id); await act(page, "tpl"); await page.locator(`#cvCtxSide .cx-row[data-name="${name}"]`).click(); };
// the copied address, opened as in a new tab. asof: the test's own clock, which a copied link leaves out
const copied = (page) => page.evaluate(() => window.__copiedLink);
const follow = async (page, url) => { await page.goto("about:blank"); await page.goto(`${url}${url.includes("?") ? "&" : "?"}asof=${ASOF}`); };
const copyFrom = async (page, id) => { await rightClick(page, id); await act(page, "dlink"); return copied(page); };
const saveAs = async (page, id, name) => { await rightClick(page, id); await act(page, "tpl"); await page.locator('#cvCtxSide [data-ctx="tplsave"]').click(); await page.locator("#cxName").fill(name); await page.keyboard.press("Enter"); };

test.describe("the right click on a drawing", () => {
  test.beforeEach(chartStart);

  test("a drawing has its own menu, the empty chart keeps its own", async ({ app, page }) => {
    await put(app, [ray("a", 0.0965)]);
    await openChart(page); await loaded(page, 1);
    await rightClick(page, "a");
    expect(await chosen(page)).toBe("a");
    expect((await words(page)).map((w) => w.replace(/ (ALGO|0\.\d+)/g, ""))).toEqual(["Template", "Copy link to this drawing", "Copy as picture", "Lock", "Hide", "Remove this drawing", "Copy price", "Copy replay link", "Add alert on at"]);
    await page.keyboard.press("Escape");
    const b = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(b.x + 260, b.y + b.height - 150, { button: "right" });
    const plain = await words(page);
    expect(plain[0]).toBe("Reset chart view");
    expect(plain.filter((w) => /template|this drawing|^Lock|^Hide$/i.test(w))).toEqual([]);
  });

  test("lock, hide and remove from the menu act on that drawing alone", async ({ app, page }) => {
    await put(app, [ray("a", 0.0965), ray("b", 0.0975)]);
    await openChart(page); await loaded(page, 2);
    const b = await one(page, "b");
    await rightClick(page, "a"); await act(page, "dlock");
    expect((await one(page, "a")).locked).toBe(true);
    await rightClick(page, "a");
    await expect(page.locator('#cvCtx [data-ctx="dremove"]')).toBeDisabled(); // a locked one is not removed
    await expect(page.locator('#cvCtx [data-ctx="dlock"]')).toHaveText("Unlock"); await act(page, "dlock");
    await rightClick(page, "a"); await act(page, "dhide");
    expect((await one(page, "a")).hidden).toBe(true);
    await page.evaluate(() => ChartView.tools.undo());
    await rightClick(page, "a"); await act(page, "dremove");
    const yes = page.locator("#reviewConfirmYes"); if (await yes.isVisible()) await yes.click();
    await loaded(page, 1); expect(await one(page, "b")).toEqual(b);
  });

  test("a template from the menu is worn by that drawing alone, and is marked", async ({ app, page }) => {
    await give(app, "horzray", "My level", LOOK);
    await put(app, [ray("a", 0.0965, 30, { text: "mine" }), ray("b", 0.0975), ray("c", 0.0955)]);
    await openChart(page); await loaded(page, 3);
    const was = await list(page);
    await wear(page, "a", "My level");
    await expect(page.locator("#cvCtx")).toBeHidden();
    const now = await list(page), a = now.find((d) => d.id === "a");
    expect(a).toMatchObject({ template: "My level", style: { color: LOOK.color, width: 3, text: "mine" } }); // his own words stay
    expect(now.filter((d) => d.id !== "a")).toEqual(was.filter((d) => d.id !== "a"));
    await rightClick(page, "a");
    await expect(page.locator('#cvCtx [data-ctx="tpl"] .cx-key')).toHaveText("My level");
    await act(page, "tpl");
    await expect(page.locator('#cvCtxSide [aria-checked="true"]')).toHaveText("My level");
    await expect(page.locator('#cvCtxSide [aria-checked="true"]')).toBeFocused();
    await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
    await page.evaluate(() => ChartView.tools.undo()); // one step
    expect(await list(page)).toEqual(was);
  });

  test("the keys: arrows open and leave the side list, Escape and Left close one level at a time", async ({ app, page }) => {
    await put(app, [{ id: "r", tool: "rect", points: [{ t: T(30), p: 0.0985 }, { t: T(10), p: 0.0965 }], style: ZONE, template: null }]);
    await openChart(page); await loaded(page, 1);
    const pts = (await one(page, "r")).points, on = () => page.evaluate(() => document.activeElement.textContent.trim() || document.activeElement.getAttribute("aria-label") || document.activeElement.id);
    await rightClick(page, "r");
    expect(await on()).toMatch(/^Template/);
    await page.keyboard.press("ArrowRight"); expect(await on()).toBe("Default");
    await expect(page.locator('#cvCtx [data-ctx="tpl"]')).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowDown"); expect(await on()).toBe("Demand Zone");
    await page.keyboard.press("ArrowRight"); expect(await on()).toBe("Delete the template Demand Zone");
    await page.keyboard.press("ArrowLeft"); expect(await on()).toBe("Demand Zone");
    await page.keyboard.press("ArrowLeft"); expect(await on()).toMatch(/^Template/); await expect(side(page)).toBeHidden();
    await page.keyboard.press("Enter"); expect(await on()).toBe("Default");
    await page.keyboard.press("ArrowUp"); expect(await on()).toBe("Save as template");
    await page.keyboard.press("Enter"); await expect(page.locator("#cxName")).toBeFocused();
    await page.keyboard.type("ab"); await page.keyboard.press("ArrowLeft"); await page.keyboard.type("x"); // in the field an arrow moves the caret
    await expect(page.locator("#cxName")).toHaveValue("axb");
    await page.keyboard.press("Escape"); expect(await on()).toBe("Save as template"); // the field goes first
    await page.keyboard.press("Escape"); await expect(side(page)).toBeHidden(); expect(await on()).toMatch(/^Template/); // then the list
    await page.keyboard.press("Escape"); await expect(page.locator("#cvCtx")).toBeHidden(); expect(await chosen(page)).toBe("r"); // then the menu
    await page.keyboard.press("Escape"); expect(await chosen(page)).toBe(null); // then the drawing
    expect((await one(page, "r")).points).toEqual(pts); // no arrow moved it
    expect((await templates(app)).own).toEqual({});
  });

  test("the pointer: a hover opens the list, the way across the gap and over other rows keeps it, resting on another row closes it", async ({ app, page }) => {
    await put(app, [{ id: "r", tool: "rect", points: [{ t: T(60), p: 0.0985 }, { t: T(40), p: 0.0955 }], style: ZONE, template: null }]);
    await openChart(page); await loaded(page, 1);
    await rightClick(page, "r"); await page.mouse.move(2, 2);
    const box = (s) => page.locator(s).boundingBox(), row = await box('#cvCtx [data-ctx="tpl"]'), other = await box('#cvCtx [data-ctx="dlock"]');
    await page.mouse.move(row.x + 60, row.y + 12); await expect(side(page)).toBeVisible();
    const m = await box("#cvCtx"), s = await box("#cvCtxSide"), right = s.x > m.x;
    expect(right ? s.x - (m.x + m.width) : m.x - (s.x + s.width)).toBeGreaterThanOrEqual(2); // a gap between the two
    // onto the gap itself, and a rest there
    await page.mouse.move(right ? m.x + m.width + 2 : m.x - 2, row.y + 12); await page.waitForTimeout(700); await expect(side(page)).toBeVisible();
    // slanting down over the other rows into the list
    await page.mouse.move(row.x + 60, row.y + 12); await page.mouse.move(other.x + 100, other.y + 10, { steps: 6 });
    await page.mouse.move(s.x + s.width / 2, s.y + s.height - 60, { steps: 4 }); await page.waitForTimeout(700); await expect(side(page)).toBeVisible();
    // a rest on another row closes it, the menu stays
    await page.mouse.move(other.x + 60, other.y + 10); await expect(side(page)).toBeHidden(); await expect(page.locator("#cvCtx")).toBeVisible();
    // a name half typed is not lost to a passing pointer
    await page.mouse.move(row.x + 60, row.y + 12); await expect(side(page)).toBeVisible();
    await side(page).locator('[data-ctx="tplsave"]').click(); await page.locator("#cxName").fill("My zo");
    await page.mouse.move(other.x + 60, other.y + 10); await page.waitForTimeout(700); await expect(page.locator("#cxName")).toHaveValue("My zo");
  });

  test("nothing leaves the menu open: a click outside, the wheel, a step of the replay, another timeframe, another page", async ({ app, page }) => {
    await put(app, [ray("a", ALGO.m15[N - 100].low, 100)]);
    await openChart(page); await loaded(page, 1);
    await page.evaluate((t) => ChartView.chart.replay.startAt(t), T(70));
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.on)).toBe(true); await inView(page, "a");
    const gone = async (how) => { await expect(page.locator("#cvCtx"), how).toBeHidden(); await expect(side(page), how).toBeHidden(); };
    const both = async () => { await expect(async () => { await rightClick(page, "a"); }).toPass(); await act(page, "tpl"); await expect(side(page)).toBeVisible(); };
    const b = await page.locator("#cvChart").boundingBox(), free = [b.x + 60, b.y + b.height - 60];
    await both(); await page.mouse.click(...free); await gone("a click on the chart");
    await both(); await page.locator(".topbar").click({ position: { x: 300, y: 20 } }); await gone("a click elsewhere on the page");
    await both(); await page.mouse.move(...free); await page.mouse.wheel(0, 40); await gone("the wheel over the chart");
    await both(); await page.evaluate(() => ChartView.chart.replay.step(1)); await gone("a step forward");
    await both(); await page.evaluate(() => ChartView.chart.replay.back(1)); await gone("a step back");
    await both(); await page.evaluate(() => document.querySelector('#cvTfs [data-tf="1h"]').click()); await gone("another timeframe");
    await expect.poll(() => page.evaluate(() => ChartView.chart.state.ready)).toBe("ALGO|1h"); await inView(page, "a");
    await both(); await page.evaluate(() => { history.pushState({ nx: 1 }, "", "/help" + location.search); readHash(); }); await gone("another page");
  });

  test("a tap opens the list and a tap puts a template on", async ({ app, browser }) => {
    await put(app, [{ id: "r", tool: "rect", points: [{ t: T(12), p: 0.098 }, { t: T(4), p: 0.0962 }], style: ZONE, template: null }]);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, baseURL: app.url }), page = await ctx.newPage();
    await installKraken(page); await installSocket(page); await chartStart({ page });
    await openChart(page); await loaded(page, 1); await rightClick(page, "r");
    await page.locator('#cvCtx [data-ctx="tpl"]').tap(); await expect(side(page)).toBeVisible();
    await side(page).locator('.cx-row[data-name="Supply Zone"]').tap();
    expect((await one(page, "r")).template).toBe("Supply Zone"); await expect(page.locator("#cvCtx")).toBeHidden();
    await ctx.close();
  });

  for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) {
    test(`the menu and its side list stay inside the chart at ${w}px, wherever the drawing is`, async ({ app, page }) => {
      await page.setViewportSize({ width: w, height: h });
      await give(app, "rect", "A name as long as the field allows, all", { color: "rgba(1, 2, 3, 1)" });
      await put(app, [{ id: "r", tool: "rect", points: [{ t: T(300), p: 0.0999 }, { t: T(4), p: 0.0905 }], style: ZONE, template: null }]);
      await openChart(page); await loaded(page, 1);
      // both inside the chart, never one on the other beside it, every control inside its box and clear of the next one
      const faults = () => page.evaluate(() => {
        const W = document.getElementById("cvWrap").getBoundingClientRect(), M = document.getElementById("cvCtx"), S = document.getElementById("cvCtxSide"), bad = [], hits = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
        for (const B of [M, S]) {
          if (B.hidden) continue; const R = B.getBoundingClientRect();
          if (R.left < W.left || R.right > W.right + 0.5 || R.top < W.top || R.bottom > W.bottom + 0.5) bad.push(`${B.id} leaves the chart`);
          if (B.scrollWidth > B.clientWidth + 1) bad.push(`${B.id} scrolls sideways`);
          const l = [...B.querySelectorAll("button, input")].map((e) => [e.dataset.name || e.dataset.ctx || e.id, e.getBoundingClientRect()]);
          for (const [n, q] of l) if (q.left < R.left || q.right > R.right + 0.5) bad.push(`${n} leaves ${B.id}`);
          for (let i = 0; i < l.length; i++) for (let k = i + 1; k < l.length; k++) if (hits(l[i][1], l[k][1])) bad.push(`${l[i][0]} lies on ${l[k][0]}`);
        }
        if (!S.hidden) { const r = document.querySelector('#cvCtx [aria-expanded="true"]').getBoundingClientRect(); if (hits(S.getBoundingClientRect(), r)) bad.push("the list lies on its own row"); if (innerWidth > 700 && hits(S.getBoundingClientRect(), M.getBoundingClientRect())) bad.push("the list lies on the menu"); }
        return bad;
      });
      const b = await page.locator("#cvChart").boundingBox(), spots = await page.evaluate(() => { const c = ChartView.chart, R = document.getElementById("cvChart").getBoundingClientRect(), y = (p) => R.top + c.series.priceToCoordinate(p); return [y(0.0999), y(0.0905)]; });
      const top = Math.max(b.y + 10, spots[0] + 12), foot = Math.min(b.y + b.height - 60, spots[1] - 12), sides = new Set(); let n = 0;
      for (const x of [b.x + 60, b.x + b.width - 110]) for (const y of [(top + foot) / 2, foot]) {
        await page.mouse.click(x, y, { button: "right" }); await expect(page.locator('#cvCtx [data-ctx="tpl"]')).toBeVisible(); expect(await faults()).toEqual([]);
        await act(page, "tpl"); expect(await faults()).toEqual([]); await shot(page, `side-list-${w}-${++n}`);
        sides.add(await page.evaluate(() => { const s = document.getElementById("cvCtxSide").getBoundingClientRect(), m = document.getElementById("cvCtx").getBoundingClientRect(); return s.left >= m.right ? "right" : s.right <= m.left ? "left" : s.top >= document.querySelector('#cvCtx [aria-expanded="true"]').getBoundingClientRect().bottom ? "under" : "over"; }));
        await side(page).locator('[data-ctx="tplsave"]').click(); await page.keyboard.press("Enter"); await expect(page.locator("#cxWhy")).toHaveText("A template needs a name.");
        expect(await faults()).toEqual([]);
        expect(await page.evaluate(() => { const at = (s) => document.querySelector(s).getBoundingClientRect().right; return Math.abs(at("#cvCtxSide .cx-ok") - at("#cvCtxSide .cx-bin[data-name]")); })).toBeLessThan(1); // the field's button stands under the bins
        expect(await page.evaluate(() => { const i = document.getElementById("cxName").getBoundingClientRect(), s = document.getElementById("cvCtxSide").getBoundingClientRect(); return i.top >= s.top && i.bottom <= s.bottom; })).toBe(true); // the field is in sight, however low the list
        if (n < 3) await shot(page, `side-field-${w}-${n}`);
        for (let k = 0; k < 3; k++) await page.keyboard.press("Escape");
        await expect(page.locator("#cvCtx")).toBeHidden();
      }
      expect([...sides].sort()).toEqual(w > 700 ? ["left", "right"] : ["under"]);
    });
  }
});

test.describe("his own templates", () => {
  test.beforeEach(chartStart);

  test("a look saved under a name is worn by another drawing, after a reload and on a review", async ({ app, page }) => {
    seed(app, 1);
    await put(app, [ray("a", 0.0965, 30, { color: LOOK.color, width: 3 }), ray("b", 0.0975)]);
    await openChart(page); await loaded(page, 2);
    await saveAs(page, "a", "  My   level ");
    await expect(page.locator("#cvCtx")).toBeHidden(); await expect(page.locator("#toast")).toContainText("Template saved: My level");
    expect((await one(page, "a")).template).toBe("My level");
    expect((await templates(app)).own.horzray.map((t) => t.name)).toEqual(["My level"]); // on the desk, not in the browser
    await wear(page, "b", "My level");
    expect((await one(page, "b")).style).toMatchObject({ color: LOOK.color, width: 3 });
    await page.waitForTimeout(500);
    await page.evaluate(() => localStorage.clear());
    await openChart(page); await loaded(page, 2);
    await page.evaluate(() => ChartView.tools.pick(ChartView.tools.list.find((d) => d.id === "b")));
    await expect(page.locator("#dtTpl option").first()).toHaveText("My level");
    // a review: a chart of its own, the same list. The bar's own select puts it on
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    const box = await page.locator("#cvChart").boundingBox();
    await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(box.x + 250, box.y + 160);
    await expect(page.locator("#dtTpl")).toBeVisible();
    await page.locator("#dtTpl").selectOption("__default"); await page.locator("#dtTpl").selectOption("My level");
    expect((await list(page)).find((d) => d.tool === "horzray")).toMatchObject({ template: "My level", style: { color: LOOK.color, width: 3 } });
  });

  test("a name taken asks to replace, no name says why, and a desk that is away loses nothing", async ({ app, page }) => {
    await give(app, "horzray", "My level", { ...LOOK, width: 4 });
    await put(app, [ray("a", 0.0965), ray("b", 0.0975)]);
    await openChart(page); await loaded(page, 2);
    await wear(page, "b", "My level"); const b = await one(page, "b");
    await saveAs(page, "a", "");
    const why = page.locator("#cxWhy"), field = page.locator("#cxName");
    await expect(why).toHaveText("A template needs a name.");
    await field.fill("my LEVEL"); await page.keyboard.press("Enter");
    await expect(page.locator("#reviewConfirm")).toContainText("My level is a template of this tool already");
    await page.locator("#reviewConfirmNo").click();
    await expect(field).toBeFocused(); await expect(field).toHaveValue("my LEVEL"); // the name can be changed
    expect((await templates(app)).own.horzray[0].style.width).toBe(4);
    await page.evaluate(() => { const f = window.fetch; window.__away = true; window.fetch = (u, o) => (window.__away && /templates$/.test(String(u)) ? Promise.reject(new TypeError("Failed to fetch")) : f.call(window, u, o)); });
    await page.keyboard.press("Enter"); await page.locator("#reviewConfirmYes").click();
    await expect(why).toContainText("Not saved"); await expect(field).toHaveValue("my LEVEL");
    await page.evaluate(() => { window.__away = false; });
    await page.locator('#cvCtxSide [data-ctx="fieldok"]').click(); await page.locator("#reviewConfirmYes").click(); // the small button saves too
    await expect(page.locator("#cvCtx")).toBeHidden();
    const own = (await templates(app)).own.horzray; expect(own.length).toBe(1); expect(own[0].style.width).toBe(1);
    expect(await one(page, "b")).toEqual(b); // it wears the look it was given
  });

  test("a template is deleted only when he confirms, and its drawings keep their look", async ({ app, page }) => {
    await give(app, "horzray", "My level", LOOK);
    await put(app, [ray("a", 0.0965)]);
    await openChart(page); await loaded(page, 1);
    await wear(page, "a", "My level"); const a = await one(page, "a");
    await rightClick(page, "a"); await act(page, "tpl"); await binOf(page, "My level").click();
    await expect(page.locator("#reviewConfirm")).toContainText("My level");
    await page.locator("#reviewConfirmNo").click();
    expect((await templates(app)).own.horzray.length).toBe(1); await expect(binOf(page, "My level")).toBeVisible();
    await binOf(page, "My level").click(); await page.locator("#reviewConfirmYes").click();
    await expect(binOf(page, "My level")).toHaveCount(0); await expect(side(page)).toBeVisible(); // the list stays, without it
    expect((await templates(app)).own.horzray).toBeUndefined();
    expect(await one(page, "a")).toEqual(a);
    await expect(page.locator("#dtTpl option").first()).toHaveText("Template"); // a name that is gone is not shown
    await page.waitForTimeout(500); await openChart(page); await loaded(page, 1);
    expect((await one(page, "a")).style).toEqual(a.style);
  });

  test("a built in template leaves the list the same way and can come back, Default never leaves", async ({ app, page }) => {
    await put(app, [{ id: "r", tool: "rect", points: [{ t: T(30), p: 0.0985 }, { t: T(10), p: 0.0965 }], style: ZONE, template: null }]);
    await openChart(page); await loaded(page, 1);
    await wear(page, "r", "Demand Zone"); const r = await one(page, "r");
    await rightClick(page, "r"); await act(page, "tpl");
    await expect(binOf(page, "__default")).toHaveCount(0);
    await binOf(page, "Demand Zone").click(); await page.locator("#reviewConfirmYes").click();
    await expect(binOf(page, "Demand Zone")).toHaveCount(0);
    expect((await templates(app)).hidden).toEqual({ rect: ["Demand Zone"] });
    expect(await one(page, "r")).toEqual(r);
    await openChart(page); await loaded(page, 1);
    await rightClick(page, "r"); await act(page, "tpl");
    expect(await sideWords(page)).not.toContain("Demand Zone"); expect(await sideWords(page)).toContain("Default");
    await side(page).locator('[data-ctx="tplrestore"]').click(); await expect(page.locator("#toast")).toContainText("back");
    await rightClick(page, "r"); await act(page, "tpl"); expect(await sideWords(page)).toContain("Demand Zone");
  });

  test("the floating bar's Save as template opens the same field under the bar", async ({ app, page }) => {
    await put(app, [ray("a", 0.0965, 30, { width: 3 })]);
    await openChart(page); await loaded(page, 1);
    await page.evaluate(() => ChartView.tools.pick(ChartView.tools.list[0]));
    await page.locator("#dtTpl").selectOption("__save"); await expect(page.locator("#cxName")).toBeFocused();
    await page.keyboard.type("From the bar"); await page.keyboard.press("Enter");
    await expect.poll(async () => ((await templates(app)).own.horzray || []).map((t) => [t.name, t.style.width])).toEqual([["From the bar", 3]]);
    await expect(page.locator("#dtTpl option").first()).toHaveText("From the bar");
    await page.locator("#dtTpl").selectOption("__delete"); // the list, with its bins
    await page.locator('#cvCtx .cx-bin[data-name="From the bar"]').click(); await page.locator("#reviewConfirmYes").click();
    await expect.poll(async () => (await templates(app)).own).toEqual({}); await expect(page.locator("#cvCtx")).toBeVisible();
  });
});

test.describe("the link to one drawing", () => {
  test.beforeEach(chartStart);

  test("it opens the chart with that drawing selected and in view, once", async ({ app, page }) => {
    await put(app, [ray("far", ALGO.m15[60].low * 0.97, N - 60), ray("b", 0.0975)]);
    await openChart(page); await loaded(page, 2);
    expect(await spot(page, "far")).toBe(null); // out of view, so the link has something to do
    await page.evaluate(() => ChartView.tools.pick(ChartView.tools.list.find((d) => d.id === "far")));
    await page.locator("#dtLink").click(); // the bar's button
    const url = await copied(page);
    expect(url).toMatch(/\/chart\/ALGO\/15m\?draw=far$/);
    await expect(page.locator("#toast")).toContainText("Drawing link copied: ALGO 15m, horizontal ray");
    await follow(page, url);
    await expect.poll(() => page.evaluate(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.selected && ChartView.tools.selected.id)).toBe("far");
    await inView(page, "far");
    expect(page.url()).not.toContain("draw="); // the next reload is an ordinary one
    expect((await list(page)).find((d) => d.id === "b")).toBeTruthy();
    // from the menu, the same address
    expect(await copyFrom(page, "far")).toBe(url);
  });

  // a made up ALGO of three years: the saved candles are too few to have an older page
  const MS = { "1m": 60000, "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000, "1w": 604800000 }, BEGIN = ASOF - 3 * 365 * 86400000;
  const long = (page) => page.route(/\/api\/candles\?/, (route) => {
    const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), ms = MS[tf], candles = [], price = (t) => 0.09 + 0.02 * Math.sin(t / 86400000 / 40) + 0.0006 * Math.sin(t / 7200000);
    if (ms) for (let t = Math.ceil(Math.max(Number(u.searchParams.get("from")), BEGIN) / ms) * ms; t + ms <= Math.min(Number(u.searchParams.get("to")) + ms, ASOF); t += ms) { const o = price(t), c = price(t + ms); candles.push([t, o, Math.max(o, c) * 1.001, Math.min(o, c) * 0.999, c, 10]); }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "ALGO", tf, candles, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: false }) });
  });
  const old = (id, days) => ({ ...ray(id, 0.09 + 0.02 * Math.sin((ASOF / 86400000 - days) / 40)), points: [{ t: Math.floor((ASOF - days * 86400000) / 900000) * 900000, p: 0.09 + 0.02 * Math.sin((ASOF / 86400000 - days) / 40) }] });

  test("a drawing of months ago has its candles fetched first, one of years ago opens on a timeframe that reaches it", async ({ app, page }) => {
    await long(page); await put(app, [old("m", 90), old("y", 1000)]);
    await openChart(page); await loaded(page, 2);
    const first = await page.evaluate(() => ChartView.chart.bars[0].time);
    expect(first).toBeGreaterThan(ASOF - 60 * 86400000); // the page starts with far fewer candles
    const base = `${app.url}/chart/ALGO/15m`;
    await follow(page, `${base}?draw=m`);
    await expect.poll(() => page.evaluate(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.selected && ChartView.tools.selected.id)).toBe("m");
    await inView(page, "m"); await shot(page, "link-old-drawing");
    expect(await page.evaluate(() => [ChartView.chart.state.tf, ChartView.chart.bars[0].time])).toEqual(["15m", expect.any(Number)]);
    expect(await page.evaluate(() => ChartView.chart.bars[0].time)).toBeLessThan(ASOF - 90 * 86400000);
    await follow(page, `${base}?draw=y`);
    await expect(page.locator("#toast")).toContainText(/Shown on (4h|1h|1d): the drawing is too far back for 15m\./i);
    await inView(page, "y"); expect(await chosen(page)).toBe("y");
  });

  test("a drawing that is gone says so, a hidden one too", async ({ app, page }) => {
    await put(app, [ray("a", 0.0965), { ...ray("h", 0.0975), hidden: true }]);
    await openChart(page); await loaded(page, 2);
    const url = await copyFrom(page, "a");
    await put(app, [], ["a"]);
    await follow(page, url);
    await expect(page.locator("#toast")).toContainText("That drawing is not on this chart anymore.");
    expect(await chosen(page)).toBe(null);
    await follow(page, url.replace("draw=a", "draw=h"));
    await expect(page.locator("#toast")).toContainText("That drawing is hidden.");
  });

  test("copied in a replay it opens at that moment, and no later candle shows", async ({ app, page }) => {
    const R = T(200);
    await put(app, [ray("a", ALGO.m15[N - 230].low, 230)]);
    await openChart(page); await loaded(page, 1);
    await page.evaluate((t) => ChartView.chart.replay.startAt(t), R);
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.on)).toBe(true);
    const moment = await page.evaluate(() => ChartView.chart.replay.state().moment);
    await inView(page, "a");
    const url = await copyFrom(page, "a"); expect(url).toContain("at=");
    await follow(page, url);
    await expect.poll(() => page.evaluate(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.selected && ChartView.tools.selected.id)).toBe("a");
    expect(await page.evaluate(() => ChartView.chart.replay.state().moment)).toBe(moment);
    expect(await page.evaluate(() => Math.max(...ChartView.chart.bars.map((b) => b.time)))).toBeLessThanOrEqual(moment);
    await inView(page, "a");
  });

  test("a review's link opens that review at the moment it was copied", async ({ app, page }) => {
    seed(app, 2);
    await openReviews(page, "/" + encodeURIComponent(idOf(2)));
    // at a price in the middle of the candles, so it is in view however the scale settles
    await page.evaluate(() => { const b = ChartView.chart.bars, x = b[b.length - 10]; ChartView.tools.place("horzray", { t: x.time, p: x.close }); });
    await page.locator("#rpStep").click(); await page.waitForTimeout(700);
    const id = (await list(page)).find((d) => d.tool === "horzray").id, moment = await page.evaluate(() => ChartView.chart.moment());
    await inView(page, id); const url = await copyFrom(page, id); expect(url).toContain(`/trade/${encodeURIComponent(idOf(2))}`); expect(url).toContain("at=");
    await follow(page, url); await ready(page);
    await expect.poll(() => chosen(page)).toBe(id);
    expect(await page.evaluate(() => ChartView.review.t.id)).toBe(idOf(2));
    await expect.poll(() => page.evaluate(() => ChartView.chart.moment())).toBe(moment);
    await inView(page, id); expect(page.url()).not.toContain("draw=");
  });

  test("a trial's example and a lab day open with their own drawing, and a drawing kept elsewhere says so", async ({ app, page }) => {
    const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z", CUT = ASOF - (ASOF % 300000) - 4 * 3600000;
    for (const tail of ["trial=none&n=1", "lab=t-none&n=1"]) {
      await page.goto(`/chart/ALGO/5m?at=${iso(CUT - 3 * 3600000)}&from=${iso(CUT - 12 * 3600000)}&cut=${iso(CUT - 60000)}&${tail}`);
      await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on && ChartView.chart.bars.length > 5);
      await page.waitForTimeout(500);
      const b = await page.locator("#cvChart").boundingBox();
      await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(b.x + 200, b.y + 200);
      await loaded(page, 1); const id = (await list(page))[0].id;
      const url = await copyFrom(page, id); expect(url).toContain(tail); expect(url).toContain("cut=");
      await expect(page.locator("#toast")).toContainText("in this browser only");
      await follow(page, url);
      await expect.poll(() => page.evaluate(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.selected && ChartView.tools.selected.id), { message: tail }).toBe(id);
      await inView(page, id);
      await follow(page, url.replace(id, "gone"));
      await expect(page.locator("#toast")).toContainText("It is kept in the browser it was drawn in.");
    }
    expect((await (await fetch(`${app.url}/api/drawings?coin=ALGO`)).json()).drawings).toEqual([]);
  });
});

test.describe("the link on a day that never names its date", () => {
  test("a playground day: its coded address, the drawing selected", async ({ app, page }) => {
    const SHIFT = Date.parse("2024-03-05T00:00Z") - Date.parse("2026-09-18T00:00Z"), KEY = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" }, MS = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 };
    await page.route(/\/api\/candles\?/, (route) => { // the saved ALGO candles stand in for BTC on 5 Mar 2024 (day-playground.spec.js)
      const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), k = KEY[tf], from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to"));
      const candles = k ? ALGO[k].map((b) => ({ ...b, time: b.time + SHIFT })).filter((b) => b.time >= from && b.time + MS[k] <= to).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume || 0]) : [];
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "BTC", tf, candles, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
    });
    seedReadable(app, { BTC: ["2024-03-05"] });
    await page.goto(`${app.url}/chart/BTC/5m?play=1&d=gypic&t=60`);
    await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
    await page.locator("#rpStep").click(); await expect(page.locator("#rpTime")).toHaveText("Tue 01:05");
    const b = await page.locator("#cvChart").boundingBox();
    await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(b.x + 400, b.y + 250);
    await loaded(page, 1); const id = (await list(page))[0].id; await page.waitForTimeout(800);
    const url = await copyFrom(page, id);
    expect(url).toMatch(/\/chart\/BTC\/5m\?play=1&d=gypic&t=65&draw=/); expect(url).not.toMatch(/2024|at=/);
    await follow(page, url);
    await expect.poll(() => page.evaluate(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.selected && ChartView.tools.selected.id)).toBe(id);
    await expect(page.locator("#rpTime")).toHaveText("Tue 01:05"); await inView(page, id);
  });

  test.describe("a Simulator day", () => {
    test.use({ system: false, serverEnv: { ...MACHINE_HISTORY, NEXUS_TODAY: "2027-12-01", NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });
    test.skip(NO_HISTORY, NO_HISTORY_WHY);
    test("its own address, no market and no date, the drawing selected", async ({ app, page }) => {
      test.setTimeout(120000); oneDay(app);
      await page.goto(`/simulator?asof=${ASOF}`); const { cid, rid } = await newCourse(page); await openDay(page, cid, rid);
      const b = await page.locator("#cvChart").boundingBox();
      await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(b.x + 300, b.y + 250);
      await loaded(page, 1); const id = (await list(page))[0].id; await page.waitForTimeout(800);
      const url = await copyFrom(page, id);
      expect(new URL(url).pathname + new URL(url).search).toBe(`/simulator/${cid}/days/${rid}?draw=${id}`);
      await expect(page.locator("#toast")).toHaveText("Drawing link copied: horizontal ray");
      await follow(page, url);
      await expect.poll(() => page.evaluate(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.selected && ChartView.tools.selected.id), { timeout: 30000 }).toBe(id);
      await inView(page, id);
    });
  });
});
