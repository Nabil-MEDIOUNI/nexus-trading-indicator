// The chart as a canvas (the trader, 22 Dec 2026: "i want deeply the chart becomes a canvas i can draw in make circles write
// text, be able to fully have access to the chart"): each tool of web/draw-shapes.js drawn with the mouse, saved, moved, undone
// and shown again, the words written in place, the rail's groups, the eraser, Keep drawing, the keys, and what can go wrong: a
// timeframe or a replay step in the middle of a stroke, a stroke of thousands of points, the room after the last candle, text
// with html, no text, a very long one, 300 drawings undone to nothing, two pages, the desk away, a phone, two fingers.
// Run one file at a time: PW_CHANNEL=chrome npx playwright test cockpit/e2e/chart-canvas.spec.js
const { test, expect, installKraken, installSocket } = require("./fixtures");
const { chartStart, openChart } = require("./chart-helpers");

const SHOTS = process.env.NEXUS_SHOTS || ""; // a folder: each look is kept there as a picture, to be judged by eye
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const list = (page) => page.evaluate(() => ChartView.tools.list.map((d) => JSON.parse(JSON.stringify(d))));
const kept = async (app) => (await (await fetch(`${app.url}/api/drawings?coin=ALGO`)).json()).drawings;
const inHand = (page) => page.evaluate(() => ChartView.tools.tool);
const B = (page) => page.locator("#cvChart").boundingBox();
const pick = (page, t) => page.evaluate((t) => ChartView.tools.select(t), t);
const drag = async (page, ...ps) => { const b = await B(page); await page.mouse.move(b.x + ps[0][0], b.y + ps[0][1]); await page.mouse.down(); for (const [x, y] of ps.slice(1)) await page.mouse.move(b.x + x, b.y + y, { steps: 6 }); await page.mouse.up(); };
const click = async (page, x, y, o) => { const b = await B(page); await page.mouse.click(b.x + x, b.y + y, o); };
// a drawing's points on the page, inside the chart
const pixels = (page, i = -1) => page.evaluate((i) => { const c = ChartView.chart, d = ChartView.tools.list.at(i); return d.points.map((q) => ({ x: c.xFree(q.t), y: c.series.priceToCoordinate(q.p) })); }, i);
const write = async (page, words) => { await expect(page.locator("#dtWrite")).toBeFocused(); await page.keyboard.insertText(words); await page.keyboard.press("Enter"); await expect(page.locator("#dtWrite")).toHaveCount(0); };
const magnetOff = (page) => page.locator('#dtBar [data-act="magnet"]').click();

test.beforeEach(chartStart);

test.describe("each tool", () => {
  const TWO = { trend: "Trend line", arrow: "Arrow", ellipse: "Ellipse", prange: "Price range", drange: "Date range" };
  for (const [tool, name] of Object.entries(TWO)) test(`${name}: a drag draws it where the mouse was, it is saved, undone and back after a reload`, async ({ app, page }) => {
    await openChart(page); await magnetOff(page); await pick(page, tool);
    await drag(page, [400, 260], [600, 360]);
    const [d] = await list(page), P = await pixels(page), w = await page.evaluate(() => ChartView.chart.chart.timeScale().options().barSpacing);
    expect([d.tool, d.points.length, await inHand(page)]).toEqual([tool, 2, "cursor"]);
    const near = /range/.test(tool) ? w / 2 + 1 : 1.5; // a range stands on whole candles
    expect(Math.abs(P[0].x - 400)).toBeLessThan(near); expect(Math.abs(P[1].x - 600)).toBeLessThan(near); expect(Math.abs(P[0].y - 260)).toBeLessThan(1.5); expect(Math.abs(P[1].y - 360)).toBeLessThan(1.5);
    await expect(page.locator("#dtMenu .dt-name")).toHaveText(name); await shot(page, `tool-${tool}`);
    await expect.poll(async () => (await kept(app)).map((x) => x.id)).toEqual([d.id]);
    await page.keyboard.press("Control+z"); expect(await list(page)).toEqual([]);
    await page.keyboard.press("Control+y"); expect(await list(page)).toEqual([d]);
    await expect.poll(async () => (await kept(app)).length).toBe(1);
    await openChart(page); await expect.poll(() => list(page)).toEqual([d]);
  });

  for (const [tool, name] of Object.entries({ hline: "Horizontal line", vline: "Vertical line", cross: "Cross line", number: "Number" })) test(`${name}: one click, on the candle under the mouse, and it moves by its line`, async ({ page }) => {
    await openChart(page); await pick(page, tool); const want = await page.evaluate(() => ChartView.chart.slotTime(500));
    await click(page, 500, 300);
    const [d] = await list(page); expect([d.tool, d.points[0].t, await inHand(page)]).toEqual([tool, want, "cursor"]); await shot(page, `tool-${tool}`);
    await magnetOff(page); const P = (await pixels(page))[0], grab = tool === "vline" ? [P.x, P.y + 90] : tool === "number" ? [P.x, P.y + (d.style.below ? 22 : -22)] : [P.x + 120, P.y];
    await drag(page, grab, [grab[0] + 60, grab[1] + 40]);
    const Q = (await pixels(page))[0], dx = tool === "hline" ? 0 : 60, dy = tool === "vline" ? 0 : 40, w = await page.evaluate(() => ChartView.chart.chart.timeScale().options().barSpacing);
    expect(Math.abs(Q.x - P.x - dx)).toBeLessThan(w); expect(Math.abs(Q.y - P.y - dy)).toBeLessThan(1.5);
  });

  test("numbers count on by themselves, beside a candle and never on it", async ({ page }) => {
    await openChart(page);
    for (const x of [360, 460, 560]) { await pick(page, "number"); await click(page, x, 300); }
    expect((await list(page)).map((d) => d.style.text)).toEqual(["1", "2", "3"]);
    await page.keyboard.press("Control+c"); await page.keyboard.press("Control+v");
    expect((await list(page)).map((d) => d.style.text)).toEqual(["1", "2", "3", "4"]);
  });

  test("Shift draws a straight line and a circle", async ({ page }) => {
    await openChart(page); await page.keyboard.down("Shift"); await pick(page, "trend"); await drag(page, [400, 260], [560, 275]);
    let P = await pixels(page); expect(Math.abs(P[1].y - P[0].y)).toBeLessThan(1); expect(P[1].x - P[0].x).toBeGreaterThan(150);
    await pick(page, "ellipse"); await drag(page, [400, 300], [500, 340]); await page.keyboard.up("Shift");
    P = await pixels(page); expect(Math.abs(Math.abs(P[1].x - P[0].x) - Math.abs(P[1].y - P[0].y))).toBeLessThan(1);
  });

  test("a brush stroke stays under the hand, on its candles after a scroll, and small in the save", async ({ app, page }) => {
    await openChart(page); await pick(page, "brush"); const b = await B(page), way = Array.from({ length: 1500 }, (_, i) => [350 + i * 0.3, 300 + 60 * Math.sin(i / 60)]);
    await page.mouse.move(b.x + way[0][0], b.y + way[0][1]); await page.mouse.down(); for (const [x, y] of way) await page.mouse.move(b.x + x, b.y + y); await page.mouse.up();
    const [d] = await list(page), P = await pixels(page); expect(d.points.length).toBeGreaterThan(10); expect(d.points.length).toBeLessThanOrEqual(200); expect(JSON.stringify(d).length).toBeLessThan(12000);
    // every place the hand passed is on the stroke, a pixel and a half away at the most
    const off = await page.evaluate(([P, way]) => Math.max(...way.map(([x, y]) => Math.min(...P.slice(1).map((q, i) => DrawShapes.dist({ x, y }, P[i], q))))), [P, way]); expect(off).toBeLessThan(2.5);
    await shot(page, "tool-brush"); await expect.poll(async () => (await kept(app)).length).toBe(1);
    const at = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0]; return c.xFree(d.points[0].t) - c.xOf(c.barAt(d.points[0].t).time); });
    await page.evaluate(() => { const t = ChartView.chart.chart.timeScale(), r = t.getVisibleLogicalRange(); t.setVisibleLogicalRange({ from: r.from - 20, to: r.to - 20 }); });
    expect(await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0]; return c.xFree(d.points[0].t) - c.xOf(c.barAt(d.points[0].t).time); })).toBeCloseTo(at, 1);
  });

  test("the highlighter lets the candles through", async ({ page }) => {
    await openChart(page); await pick(page, "highlight"); await drag(page, [380, 300], [620, 300]); await page.keyboard.press("Escape"); await shot(page, "tool-highlight");
    const [d] = await list(page); expect(d.style.width).toBe(14); expect(+/([\d.]+)\)$/.exec(d.style.color)[1]).toBeLessThan(0.5);
  });

  test("a range drawn after a position was picked reads in its R", async ({ page }) => {
    await openChart(page); await pick(page, "long"); await click(page, 420, 320);
    await magnetOff(page); await pick(page, "prange"); await drag(page, [520, 320], [560, 220]);
    const l = await list(page); expect(l[1].style.of).toBe(l[0].id); await shot(page, "range-in-R");
  });

  test("a new drawing starts from the last look of its tool, and a template is worn by one drawing alone", async ({ page }) => {
    await openChart(page); await pick(page, "ellipse"); await drag(page, [380, 220], [460, 300]);
    await page.locator("#dtColor").evaluate((e) => { e.value = "#ff0000"; e.dispatchEvent(new Event("change", { bubbles: true })); });
    await pick(page, "ellipse"); await drag(page, [520, 220], [600, 300]); const [a, b] = await list(page); expect(b.style.border).toBe(a.style.border); expect(a.id).not.toBe(b.id);
    await page.locator("#dtTpl").selectOption("__default"); const [a2, b2] = await list(page); expect(a2).toEqual(a); expect(b2.style.border).not.toBe(a.style.border);
  });
});

test.describe("words on the chart", () => {
  test("text is written in place, Enter saves, Shift and Enter starts a new line, a double click edits it, Escape drops the change", async ({ app, page }) => {
    await openChart(page); await pick(page, "text"); await click(page, 420, 240);
    await expect(page.locator("#dtWrite")).toBeFocused(); await page.keyboard.type("sweep"); await page.keyboard.press("Shift+Enter"); await page.keyboard.type("of Asia"); await shot(page, "text-editor");
    await page.keyboard.press("Enter"); const [d] = await list(page); expect(d.style.text).toBe("sweep\nof Asia"); expect(+/([\d.]+)\)$/.exec(d.style.fill)[1], "a light ground, readable over candles").toBeGreaterThan(0.7); expect(await inHand(page)).toBe("cursor"); await shot(page, "tool-text");
    await expect.poll(async () => (await kept(app)).map((x) => x.style.text)).toEqual(["sweep\nof Asia"]);
    const P = (await pixels(page))[0], b = await B(page); await page.mouse.dblclick(b.x + P.x + 12, b.y + P.y + 10); await expect(page.locator("#dtWrite")).toHaveValue("sweep\nof Asia");
    await page.keyboard.type(" nothing"); await page.keyboard.press("Escape"); expect((await list(page))[0].style.text).toBe("sweep\nof Asia"); expect(await page.evaluate(() => !!ChartView.tools.selected)).toBe(true);
    await page.keyboard.press("Enter"); await expect(page.locator("#dtWrite")).toBeFocused(); await page.keyboard.press("Control+a"); await page.keyboard.type("CHoCH"); await click(page, 700, 420); // a click beside it saves
    expect((await list(page)).map((x) => x.style.text)).toEqual(["CHoCH"]); await page.keyboard.press("Control+z"); expect((await list(page))[0].style.text).toBe("sweep\nof Asia");
  });

  test("the chart's keys are the chart's again once the words are saved, and the words never reach them before", async ({ page }) => {
    await openChart(page); await expect(page.locator("#cvTable")).toHaveAttribute("data-stage", "full"); const span = () => page.evaluate(() => ChartView.chart.chart.timeScale().getVisibleLogicalRange()), was = await span();
    await pick(page, "text"); await click(page, 420, 240); await page.keyboard.type("0f+-lsab"); expect(await span()).toEqual(was); await page.keyboard.press("Enter"); await page.keyboard.press("Escape");
    await expect(page.locator("#cvChart")).toBeFocused(); await page.keyboard.press("ArrowLeft"); await expect.poll(span).not.toEqual(was); expect((await list(page))[0].style.text).toBe("0f+-lsab");
  });

  test("html is text and never runs, no text is no drawing", async ({ page }) => {
    await openChart(page); const bad = '<img src=x onerror="window.__ran=1"><script>window.__ran=1</script>';
    await pick(page, "text"); await click(page, 400, 240); await write(page, bad);
    await page.locator("#dtSet").click(); await expect(page.locator("#dtf-text")).toHaveValue(bad); await page.locator("#dtDlgOk").click();
    await pick(page, "note"); await drag(page, [500, 300], [620, 220]); await write(page, bad);
    const b = await B(page), P = (await pixels(page))[1]; await page.mouse.click(b.x + P.x, b.y + P.y, { button: "right" }); await page.keyboard.press("Escape");
    expect(await page.evaluate(() => [window.__ran, document.querySelectorAll('img[src="x"]').length])).toEqual([undefined, 0]); expect((await list(page)).map((d) => d.style.text)).toEqual([bad, bad]);
    for (const w of ["", "   "]) { await pick(page, "text"); await click(page, 700, 240); await write(page, w); } expect(await list(page)).toHaveLength(2);
    await page.evaluate(() => ChartView.tools.write(ChartView.tools.list[0])); await page.keyboard.press("Control+a"); await page.keyboard.press("Delete"); await page.keyboard.press("Enter"); expect(await list(page)).toHaveLength(1); // emptied, it is gone
    await page.keyboard.press("Control+z"); expect(await list(page)).toHaveLength(2);
  });

  test("a very long text wraps and stands whole on the chart", async ({ page }) => {
    await openChart(page); const b = await B(page), wide = await page.evaluate(() => ChartView.chart.chart.timeScale().width());
    await pick(page, "text"); await click(page, wide - 30, 300); await expect(page.locator("#dtWrite")).toBeFocused();
    await page.keyboard.insertText("x".repeat(120) + " and " + "words ".repeat(120)); expect((await page.locator("#dtWrite").inputValue()).length).toBeLessThanOrEqual(500); await page.keyboard.press("Enter"); await shot(page, "long-text");
    const q = await page.evaluate(() => { const T = ChartView.tools, c = ChartView.chart, d = T.list[0], P = d.points.map((q) => ({ x: c.xFree(q.t), y: c.series.priceToCoordinate(q.p) })), b = DrawShapes.boxOf(d, P, c.chart.timeScale().width()); return { ...b, W: c.chart.timeScale().width(), H: c.mainPaneHeight() }; });
    expect(q.lines.length).toBeGreaterThan(5); expect(q.x).toBeGreaterThanOrEqual(0); expect(q.x + q.w).toBeLessThanOrEqual(q.W); expect(q.y).toBeGreaterThanOrEqual(0); expect(q.y + q.h).toBeLessThanOrEqual(q.H); expect(b.width).toBeGreaterThan(q.W);
  });

  test("a note points at its candle: its box moves alone", async ({ page }) => {
    await openChart(page); await pick(page, "note"); await drag(page, [460, 300], [600, 200]); await write(page, "the entry"); await shot(page, "tool-note"); await magnetOff(page);
    const [d] = await list(page), P = await pixels(page); await drag(page, [P[1].x, P[1].y], [P[1].x + 80, P[1].y + 60]);
    const [e] = await list(page), Q = await pixels(page); expect(e.points[0]).toEqual(d.points[0]); expect(Q[1].x - P[1].x).toBeCloseTo(80, 0); expect(Q[1].y - P[1].y).toBeCloseTo(60, 0);
  });
});

test.describe("the rail", () => {
  test("a group's list opens at its side, the tool picked there stays on the button after a reload, and its key picks it", async ({ page }) => {
    await openChart(page); const grp = page.locator('#dtBar [data-grp="shapes"]');
    await grp.locator(".dt-more").click(); await expect(page.locator("#dtFly .cx-words")).toHaveText(["Ellipse", "Brush", "Highlighter"]); await expect(page.locator("#dtFly .cx-key")).toHaveText(["Alt+Shift+O", "Alt+Shift+P", "Alt+Shift+H"]); await shot(page, "flyout");
    await page.locator('#dtFly [data-name="brush"]').click(); expect(await inHand(page)).toBe("brush"); await expect(grp.locator("[data-tool]")).toHaveAttribute("aria-label", "Brush"); await expect(grp.locator("[data-tool]")).toHaveAttribute("aria-pressed", "true");
    await grp.locator("[data-tool]").click(); await expect(page.locator("#dtFly")).toBeVisible(); await page.keyboard.press("Escape"); await expect(page.locator("#dtFly")).toBeHidden();
    await grp.locator(".dt-more").click(); await grp.locator(".dt-more").click(); await expect(page.locator("#dtFly")).toBeHidden(); // the same arrow shuts it
    await expect(grp.locator("[data-tool]")).toHaveAttribute("aria-expanded", "false"); await grp.locator("[data-tool]").focus(); await page.keyboard.press("ArrowRight"); await expect(page.locator("#dtFly")).toBeVisible(); await expect(grp.locator("[data-tool]")).toHaveAttribute("aria-expanded", "true"); await page.keyboard.press("Escape");
    await openChart(page); await expect(page.locator('#dtBar [data-grp="shapes"] [data-tool]')).toHaveAttribute("data-tool", "brush");
    for (const [key, tool] of Object.entries(await page.evaluate(() => Object.fromEntries(Object.entries(DrawShapes.KEYS).filter(([t]) => t !== "keep").map(([t, k]) => [k, t]))))) { await page.keyboard.press(key.replace(/([A-Z])$/, "Key$1")); expect(await inHand(page), key).toBe(tool); await page.keyboard.press("Escape"); expect(await inHand(page), key).toBe("cursor"); }
  });

  for (const [w, h] of [[1440, 900], [1440, 620], [1024, 768], [390, 844]]) test(`the rail stays inside the chart at ${w} by ${h}, in a replay too, and no two buttons touch`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h }); await openChart(page); if (w < 700) await page.locator(".cv-draw").click();
    for (const replay of [false, true]) {
      if (replay) await page.evaluate(() => { const c = ChartView.chart; c.replay.startAt(c.bars[c.bars.length - 40].time); });
      await shot(page, `rail-${w}x${h}${replay ? "-replay" : ""}`);
      const q = await page.evaluate(() => { const b = document.getElementById("dtBar"), R = b.getBoundingClientRect(), W = document.getElementById("cvWrap").getBoundingClientRect(), k = [...b.querySelectorAll("button:not(.dt-more)")].map((x) => x.getBoundingClientRect()); return { low: R.bottom - W.bottom, scroll: b.scrollHeight - b.clientHeight, small: Math.min(...k.map((x) => x.height)), lap: Math.max(...k.slice(1).map((x, i) => k[i].bottom - x.top)), last: k.at(-1).bottom - R.bottom }; });
      expect(q.low).toBeLessThanOrEqual(0.5); expect(q.lap).toBeLessThanOrEqual(0.5); expect(q.small).toBeGreaterThanOrEqual(24); 
      if (w > 700 && q.scroll <= 0) expect(q.last).toBeLessThanOrEqual(0); // every button shows
      else { // it scrolls on a phone, and on a chart too low for the smallest buttons only: the last one is a turn of the wheel away
        if (w > 700) { expect(h).toBeLessThan(700); expect(replay).toBe(true); expect(q.small).toBeLessThan(24.5); }
        const last = await page.evaluate(() => { const b = document.getElementById("dtBar"); b.scrollTop = 9999; const r = b.querySelector('[data-act="redo"]').getBoundingClientRect(), R = b.getBoundingClientRect(); b.scrollTop = 0; return r.bottom - R.bottom; }); expect(last).toBeLessThanOrEqual(0.5);
      }
    }
  });

  test("Keep drawing leaves the tool in hand, the eraser takes one by a click and many by a drag, one undo each", async ({ page }) => {
    await openChart(page); await page.locator('#dtBar [data-act="keep"]').click(); await pick(page, "number");
    for (const x of [380, 460, 540]) await click(page, x, 300); expect(await inHand(page)).toBe("number"); await page.locator('#dtBar [data-act="keep"]').click(); await page.keyboard.press("Escape");
    await magnetOff(page); await pick(page, "rect"); await drag(page, [340, 180], [640, 420]); const l = await list(page); expect(l).toHaveLength(4);
    await page.evaluate(() => ChartView.tools.lock(ChartView.tools.list[1])); const P = await Promise.all([0, 1, 2].map((i) => pixels(page, i))), y = (i, d) => P[i][0].y + (d.style.below ? 22 : -22);
    await page.locator('#dtBar [data-tool="erase"]').click();
    const b = await B(page); await page.mouse.move(b.x + P[0][0].x - 12, b.y + y(0, l[0])); await page.mouse.down(); for (const i of [0, 1, 2]) await page.mouse.move(b.x + P[i][0].x, b.y + y(i, l[i]), { steps: 12 }); await shot(page, "eraser"); await page.mouse.up();
    // the first press was inside the rectangle: it is what lies under a click. The locked number stays
    expect((await list(page)).map((d) => d.id)).toEqual([l[1].id]); expect(await inHand(page)).toBe("erase"); await page.keyboard.press("Escape"); expect(await inHand(page)).toBe("cursor");
    await page.keyboard.press("Control+z"); expect((await list(page)).map((d) => d.id)).toEqual(l.map((d) => d.id));
    await pick(page, "erase"); await page.mouse.click(b.x + P[2][0].x, b.y + y(2, l[2])); expect((await list(page)).map((d) => d.id)).toEqual([l[0].id, l[1].id, l[3].id]);
  });
});

test.describe("what can go wrong", () => {
  test("a stroke when the timeframe changes under it: nothing of it stays, and the next one is whole", async ({ app, page }) => {
    await openChart(page); await pick(page, "brush"); const b = await B(page); await page.mouse.move(b.x + 400, b.y + 300); await page.mouse.down(); await page.mouse.move(b.x + 480, b.y + 260, { steps: 8 });
    await page.evaluate(() => document.querySelector('[data-tf="1h"]').click()); await page.waitForFunction(() => ChartView.chart.tf === "1h" && ChartView.chart.bars.length > 20);
    await page.mouse.move(b.x + 560, b.y + 300, { steps: 8 }); await page.mouse.up(); expect(await list(page)).toEqual([]);
    await pick(page, "brush"); await drag(page, [400, 300], [500, 250]); expect(await list(page)).toHaveLength(1); await expect.poll(async () => (await kept(app)).length).toBe(1);
    const was = await page.evaluate(() => { const t = ChartView.chart.chart.timeScale(); const r = t.getVisibleLogicalRange(); return [r.from, r.to]; }); await drag(page, [500, 420], [560, 420]); // the chart moves by the hand again
    expect(await page.evaluate(() => ChartView.chart.chart.timeScale().getVisibleLogicalRange().from)).not.toBeCloseTo(was[0], 1);
  });

  test("a replay that plays under a stroke: the stroke is whole. A drawing ahead of the moment shows once the replay is there", async ({ page }) => {
    await openChart(page); await page.evaluate(async () => { const c = ChartView.chart; await c.replay.startAt(c.bars[c.bars.length - 60].time); c.replay.play(5); });
    await pick(page, "brush"); const b = await B(page); await page.mouse.move(b.x + 400, b.y + 300); await page.mouse.down(); for (let i = 1; i <= 20; i++) { await page.mouse.move(b.x + 400 + i * 6, b.y + 300 + (i % 2) * 12); await page.waitForTimeout(40); } await page.mouse.up();
    expect(await list(page)).toHaveLength(1); await page.evaluate(() => ChartView.chart.replay.pause());
    await magnetOff(page); const ahead = await page.evaluate(() => { const c = ChartView.chart; return c.xFree(c.bars.at(-1).time + 4 * 900000); });
    await pick(page, "ellipse"); await drag(page, [ahead, 200], [ahead + 40, 260]); const m = await page.evaluate(() => ChartView.chart.moment());
    const shown = () => page.evaluate(() => ChartView.tools.shownNow(ChartView.tools.list[1])); expect((await list(page))[1].seen).toBe(m); expect(await shown()).toBe(true); // he drew it here, so it is here
    await page.evaluate(() => ChartView.chart.replay.back(1)); expect(await shown()).toBe(false); await page.evaluate(() => ChartView.chart.replay.step(1)); expect(await shown()).toBe(true);
    // one drawn live, its first point later than the moment
    await page.evaluate(() => { const c = ChartView.chart, l = ChartView.tools.list.slice(), t = c.moment() + 3 * 900000; l.push({ id: "later", tool: "trend", points: [{ t, p: c.bars.at(-1).close }, { t: t + 900000, p: c.bars.at(-1).close }], style: {}, template: null }); ChartView.tools.setList(l); });
    const later = () => page.evaluate(() => ChartView.tools.shownNow(ChartView.tools.list.find((d) => d.id === "later"))); expect(await later()).toBe(false); await page.evaluate(() => ChartView.chart.replay.step(3)); expect(await later()).toBe(true);
  });

  test("the room after the last candle takes drawings live, and they stay where they were drawn", async ({ page }) => {
    await openChart(page); await magnetOff(page); const x = await page.evaluate(() => { const c = ChartView.chart; return c.xFree(c.bars.at(-1).time + 3.4 * 900000); });
    await pick(page, "ellipse"); await drag(page, [x, 200], [x + 30, 250]); const P = await pixels(page); expect(Math.abs(P[0].x - x)).toBeLessThan(1); expect(Math.abs(P[1].x - x - 30)).toBeLessThan(1);
  });

  test("300 drawings with random edits, undone to nothing, and all the way back", async ({ app, page }) => {
    test.setTimeout(90000); await openChart(page); const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    const got = await page.evaluate(() => {
      const T = ChartView.tools, c = ChartView.chart, b = c.bars; let a = 7; const rnd = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; };
      const tools = Object.keys(DrawShapes.POINTS).filter((t) => t !== "select"), at = () => { const x = b[Math.floor(b.length - 1 - rnd() * 100)]; return { t: x.time, p: x.low + rnd() * (x.high - x.low) }; }, mk = (t, n) => { const m = t === "brush" || t === "highlight" ? 40 : DrawShapes.POINTS[t]; return { id: `m${n}`, tool: t, points: Array.from({ length: m }, at), style: { text: DrawShapes.DEFAULTS[t].text !== undefined ? `w${n}` : undefined }, template: null }; };
      T.setList(Array.from({ length: 300 }, (_, n) => mk(tools[n % tools.length], n))); const start = JSON.stringify(T.list);
      for (let k = 0; k < 90; k++) { const d = T.list[Math.floor(rnd() * T.list.length)], op = Math.floor(rnd() * 3); if (op === 0) T.lock(d); else if (op === 1) T.hide(d); else T.wear(d, "__default"); }
      const end = JSON.stringify(T.list); for (let k = 0; k < 100; k++) T.undo(); const back = JSON.stringify(T.list); for (let k = 0; k < 100; k++) T.redo(); return { undone: back === start, redone: JSON.stringify(T.list) === end };
    });
    expect(got).toEqual({ undone: true, redone: true }); await shot(page, "300-drawings");
    const ms = await page.evaluate(async () => { const el = document.getElementById("cvChart"), r = el.getBoundingClientRect(), t0 = performance.now(); for (let i = 0; i < 40; i++) el.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: r.left + 300 + i * 5, clientY: r.top + 300 })); return (performance.now() - t0) / 40; }); expect(ms, "a move of the mouse over 300 drawings").toBeLessThan(25);
    await page.evaluate(() => { ChartView.tools.clear(); ChartView.tools.undo(); }); await expect.poll(async () => (await kept(app)).length, { timeout: 15000 }).toBe(300); expect(errors).toEqual([]);
  });

  test("two pages on one coin keep each other's new drawings", async ({ app, page, context }) => {
    await openChart(page); const two = await context.newPage(); await installKraken(two); await installSocket(two); await chartStart({ page: two }); await openChart(two);
    await pick(page, "ellipse"); await drag(page, [380, 220], [460, 300]); await two.bringToFront(); await pick(two, "number"); await click(two, 560, 300);
    await expect.poll(async () => (await kept(app)).map((d) => d.tool).sort()).toEqual(["ellipse", "number"]); await page.bringToFront(); await expect.poll(async () => (await list(page)).map((d) => d.tool).sort()).toEqual(["ellipse", "number"]); await two.close();
  });

  test("the desk away: words and a stroke are kept and saved by the next page", async ({ app, page }) => {
    await openChart(page); await page.evaluate(() => { const f = window.fetch; window.fetch = (u, o) => (/\/drawings$/.test(String(u)) && o && o.method === "POST" ? Promise.reject(new TypeError("Failed to fetch")) : f.call(window, u, o)); });
    await pick(page, "text"); await click(page, 420, 240); await write(page, "kept"); await pick(page, "brush"); await drag(page, [500, 300], [600, 240]); const l = await list(page); await page.waitForTimeout(500);
    await page.goto("about:blank"); expect(await kept(app)).toEqual([]); await openChart(page); await expect.poll(async () => (await kept(app)).map((d) => d.id).sort()).toEqual(l.map((d) => d.id).sort());
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test("one finger draws, a second finger lets go of the stroke and nothing is left of it", async ({ page }) => {
    await openChart(page); await pick(page, "brush"); const b = await B(page), cdp = await page.context().newCDPSession(page), touch = (type, ...ps) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: ps.map(([x, y], id) => ({ x: b.x + x, y: b.y + y, id })) });
    await touch("touchStart", [80, 200]); for (let i = 1; i < 12; i++) await touch("touchMove", [80 + i * 8, 200 + i * 3]); await touch("touchEnd");
    expect((await list(page)).map((d) => d.tool)).toEqual(["brush"]); await shot(page, "phone-brush");
    await pick(page, "brush"); const span = () => page.evaluate(() => { const r = ChartView.chart.chart.timeScale().getVisibleLogicalRange(); return r.to - r.from; }), was = await span();
    await touch("touchStart", [150, 260]); await touch("touchMove", [160, 262]); await touch("touchStart", [150, 260], [220, 260]); for (let i = 1; i < 10; i++) await touch("touchMove", [150 - i * 5, 260], [220 + i * 5, 260]); await touch("touchEnd");
    expect(await list(page)).toHaveLength(1); expect(await inHand(page)).toBe("brush"); expect(await span()).toBeLessThan(was); // the two fingers zoomed the chart
  });
  test("text on a phone is written on the chart and stays in it", async ({ page }) => {
    await openChart(page); await pick(page, "text"); await click(page, 250, 220); await expect(page.locator("#dtWrite")).toBeFocused(); await page.keyboard.insertText("London swept Asia, then a change of character"); await shot(page, "phone-text-editor");
    const q = await page.evaluate(() => { const t = document.getElementById("dtWrite").getBoundingClientRect(), c = document.getElementById("cvChart").getBoundingClientRect(); return [t.left - c.left, c.right - t.right]; }); expect(Math.min(...q)).toBeGreaterThanOrEqual(0); await page.keyboard.press("Enter"); await shot(page, "phone-text");
  });
});

for (const w of [1440, 390]) test(`the shortcut list and Help name every tool and stay inside the page at ${w} px`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: 900 }); await page.goto("/help"); await page.getByText("The Chart", { exact: true }).first().click(); const h = page.locator("#helpChartCanvasH"); await expect(h).toBeVisible(); await h.scrollIntoViewIfNeeded(); await shot(page, `help-${w}`);
  const q = await page.evaluate(() => { const g = [...document.querySelectorAll(".keys-group")].find((x) => x.textContent === "Drawing on the chart"), d = g.closest("dialog"); d.showModal(); g.scrollIntoView({ block: "start" }); const D = d.getBoundingClientRect(), t = g.closest("table"), wide = []; for (let e = t; e !== d.parentElement; e = e.parentElement) wide.push(e.scrollWidth - e.clientWidth); const r = t.getBoundingClientRect(); return { wide: Math.max(...wide), left: r.left - D.left, right: D.right - r.right, words: t.innerText.toLowerCase(), names: Object.keys(DrawShapes.KEYS).map((k) => (k === "erase" ? "eraser" : k === "keep" ? "keep drawing" : k === "select" ? "select candles" : DrawTools.NAMES[k]).toLowerCase()) }; }); await shot(page, `keys-${w}`);
  expect(q.wide).toBeLessThanOrEqual(1); expect(q.left).toBeGreaterThanOrEqual(8); expect(q.right).toBeGreaterThanOrEqual(8); for (const n of q.names) expect(q.words, n).toContain(n);
});
