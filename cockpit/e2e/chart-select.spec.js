// Selected candles, their picture and what Claude reads of it (the trader, 22 Dec 2026: "select bunch of candles so i can explain some
// patterns to you ... i can copy their link or copy as photo ... be sure that works ... we both be on the same page"): a run of
// candles marked by a drag or two clicks (web/draw-tools.js mark), its side list, its link, its picture as image/png on the
// clipboard (web/chart-share.js), its words, a zone, and what tools/playground.py where says of it. Claude's own drawings on a
// day: kept as his, or cleared. The desk's side is tests/test_shown_charts.py.
// Run one file at a time: PW_CHANNEL=chrome npx playwright test cockpit/e2e/chart-select.spec.js
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { test, expect, ALGO, ASOF, seedBlind, blindUrl, BLIND_ID } = require("./fixtures");
const { chartStart, openChart } = require("./chart-helpers");

const SHOTS = process.env.NEXUS_SHOTS || ""; // a folder: each look is kept there as a picture, to be judged by eye
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const list = (page) => page.evaluate(() => ChartView.tools.list.map((d) => JSON.parse(JSON.stringify(d))));
const inHand = (page) => page.evaluate(() => ChartView.tools.tool);
const toast = (page) => page.locator("#toast");
// the middle of a candle, counted from the last one, at a height of the chart
const candle = (page, back, y = 250) => page.evaluate(([back, y]) => { const c = ChartView.chart, r = document.getElementById("cvChart").getBoundingClientRect(); return [r.left + c.xOf(c.bars.at(-back).time), r.top + y]; }, [back, y]);
const mode = (page) => page.evaluate(() => ChartView.tools.select("select"));
const mark = async (page, a, b) => { await mode(page); await page.mouse.move(...(await candle(page, a))); await page.mouse.down(); await page.mouse.move(...(await candle(page, b)), { steps: 5 }); await page.mouse.up(); };
// the chart takes its place a moment after a replay starts: a drag measured before that would begin on another candle
const still = (page) => page.evaluate(async () => { const at = () => JSON.stringify(ChartView.chart.chart.timeScale().getVisibleLogicalRange()); let was = "", n = 0; while (n < 8) { await new Promise(requestAnimationFrame); const now = at(); n = now === was ? n + 1 : 0; was = now; } });
const truth = (page, a, b) => page.evaluate(([a, b]) => { const B = ChartView.chart.bars, l = B.slice(B.length - a, B.length - b + 1); return { n: l.length, from: l[0].time, last: l.at(-1).time, high: Math.max(...l.map((x) => x.high)), low: Math.min(...l.map((x) => x.low)), open: l[0].open, close: l.at(-1).close }; }, [a, b]);
const run = (page, i = 0) => page.evaluate((i) => ChartView.tools.runOf(ChartView.tools.list[i]), i);
const middle = (page, i = 0) => page.evaluate((i) => { const q = ChartView.tools.spanOf(ChartView.tools.list[i]), r = document.getElementById("cvChart").getBoundingClientRect(); return [r.left + (q.x1 + q.x2) / 2, r.top + (q.y1 + q.y2) / 2]; }, i);
const openMenu = async (page, i = 0) => { await page.mouse.click(...(await middle(page, i)), { button: "right" }); await page.locator('#cvCtx [data-ctx="sel"]').click(); await expect(page.locator("#cvCtxSide")).toBeVisible(); };
const act = (page, a) => page.locator(`${/^(dlink|dpic)$/.test(a) ? "#cvCtx" : "#cvCtxSide"} [data-ctx="${a}"]`).first().click();
// what the clipboard holds: its types, and the picture's size and pixels
const clip = (page) => page.evaluate(async () => {
  const [it] = await navigator.clipboard.read(), b = await it.getType("image/png"), im = await createImageBitmap(b), c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data; let clear = 0, dark = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 255) clear++; if (d[i] < 90 && d[i + 1] < 90 && d[i + 2] < 90) dark++; }
  return { types: it.types, w: im.width, h: im.height, bytes: b.size, clear, dark, b64: await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.readAsDataURL(b); }) };
});
const keepShot = (name, b64) => { if (SHOTS) fs.writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(b64, "base64")); };
const playground = (app, cmd) => execFileSync("python", [path.join(__dirname, "..", "tools", "playground.py"), cmd], { env: { ...process.env, NEXUS_JOURNAL_DIR: app.dir, PYTHONIOENCODING: "utf-8" }, encoding: "utf-8", windowsHide: true }).replace(/\r/g, "");
const where = (app) => playground(app, "where");

test.describe("a run of candles", () => {
  test.beforeEach(chartStart);

  test("off by default. From the menu, a drag marks the candles from their highest to their lowest wick, named A", async ({ app, page }) => {
    await openChart(page); expect(await inHand(page)).toBe("cursor"); await page.mouse.move(...(await candle(page, 40))); await page.mouse.click(...(await candle(page, 40, 420)), { button: "right" });
    await page.locator('#cvCtx [data-ctx="select"]').click(); expect(await inHand(page)).toBe("select");
    await page.mouse.move(...(await candle(page, 40))); await page.mouse.down(); await page.mouse.move(...(await candle(page, 30)), { steps: 5 }); await shot(page, "select-drag"); await page.mouse.up();
    expect(await inHand(page)).toBe("cursor"); const [d] = await list(page), t = await truth(page, 40, 30);
    expect(d.style.text).toBe("A"); expect(await run(page)).toMatchObject({ ...t, label: "A", tf: "15m", to: t.last + 900000 }); await shot(page, "selection-1440");
    await expect.poll(async () => (await (await fetch(`${app.url}/api/drawings?coin=ALGO`)).json()).drawings).toEqual([d]);
    await page.keyboard.press("Control+z"); expect(await list(page)).toEqual([]); await page.keyboard.press("Control+y"); expect(await list(page)).toEqual([d]);
  });

  test("two clicks, Shift and a click reaches further and comes back, Escape lets go of one thing at a time", async ({ page }) => {
    await openChart(page); await page.keyboard.press("Alt+Shift+KeyS"); await page.mouse.click(...(await candle(page, 50))); expect(await list(page)).toEqual([]);
    await page.keyboard.press("Escape"); expect(await inHand(page)).toBe("select"); await page.keyboard.press("Escape"); expect(await inHand(page)).toBe("cursor");
    await mode(page); await page.mouse.click(...(await candle(page, 45))); await page.mouse.click(...(await candle(page, 50))); expect(await run(page)).toMatchObject(await truth(page, 50, 45)); // the later one first
    const shift = async (back) => { await page.keyboard.down("Shift"); await page.mouse.click(...(await candle(page, back))); await page.keyboard.up("Shift"); };
    await shift(40); expect(await run(page)).toMatchObject(await truth(page, 50, 40)); await shift(55); expect(await run(page)).toMatchObject(await truth(page, 55, 40)); await shift(42); expect(await run(page)).toMatchObject(await truth(page, 55, 42)); expect(await list(page)).toHaveLength(1);
    await mode(page); await page.mouse.dblclick(...(await candle(page, 30))); expect((await run(page, 1)).n).toBe(1); expect((await list(page)).map((d) => d.style.text)).toEqual(["A", "B"]);
  });

  test("its sides move by whole candles, the arrows never move it, the chart still moves under it", async ({ page }) => {
    await openChart(page); await mark(page, 50, 45); const [, my] = await middle(page), q = await page.evaluate(() => { const q = ChartView.tools.spanOf(ChartView.tools.list[0]), r = document.getElementById("cvChart").getBoundingClientRect(); return r.left + q.x2; });
    await page.mouse.move(q, my); await page.mouse.down(); await page.mouse.move((await candle(page, 41))[0], my + 60, { steps: 5 }); await page.mouse.up(); expect(await run(page)).toMatchObject(await truth(page, 50, 41));
    for (const k of ["ArrowLeft", "ArrowRight", "ArrowUp", "Shift+ArrowLeft"]) await page.keyboard.press(k); expect(await run(page)).toMatchObject(await truth(page, 50, 41)); // its words would name other candles (23 Dec 2026)
    const from = () => page.evaluate(() => ChartView.chart.chart.timeScale().getVisibleLogicalRange().from), was = await from(), [x, y] = await middle(page); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 80, y, { steps: 5 }); await page.mouse.up(); expect(await from()).toBeLessThan(was - 1); expect(await run(page)).toMatchObject(await truth(page, 50, 41));
  });

  test("on another timeframe it covers the same time, and says the same", async ({ page }) => {
    await openChart(page); await mark(page, 60, 41); const a = await run(page), box = () => page.evaluate(() => { const c = ChartView.chart, q = ChartView.tools.spanOf(ChartView.tools.list[0]), d = ChartView.tools.list[0].points; return [q.x1 - c.xFree(d[0].t, true), q.x2 - c.xFree(d[1].t, true)]; });
    for (const tf of ["1h", "4h", "15m"]) { await page.locator(`[data-tf="${tf}"]`).first().click(); await page.waitForFunction((tf) => ChartView.chart.tf === tf && ChartView.chart.bars.length > 20, tf); expect(await run(page), tf).toEqual(a); for (const v of await box()) expect(Math.abs(v), tf).toBeLessThan(0.5); if (tf === "1h") await shot(page, "selection-on-1h"); }
  });

  test("in a replay it never reaches past the moment and never says a candle after it", async ({ page }) => {
    await openChart(page); await page.evaluate(async () => { const c = ChartView.chart; await c.replay.startAt(c.bars[c.bars.length - 40].time); }); await still(page);
    await mark(page, 12, 1); const t = await truth(page, 12, 1), m = await page.evaluate(() => ChartView.chart.moment()); expect((await run(page)).to).toBeLessThanOrEqual(m); expect(await run(page)).toMatchObject(t);
    await page.evaluate(() => ChartView.chart.replay.back(4)); const cut = await run(page), h = await truth(page, 8, 1); expect(cut).toMatchObject({ ...h, cut: true, n: 8 }); expect(cut.to).toBe(await page.evaluate(() => ChartView.chart.moment()));
    await page.evaluate(() => ChartView.chart.replay.back(9)); expect(await run(page)).toBe(null); expect(await page.evaluate(() => ChartView.tools.shownNow(ChartView.tools.list[0]))).toBe(false);
  });

  test("its menu: the words, a zone of its own, a new name, removed", async ({ page }) => {
    await openChart(page); await mark(page, 40, 30); await mark(page, 25, 20); const t = await truth(page, 40, 30); await openMenu(page);
    await expect(page.locator("#cvCtxSide .cx-words")).toHaveText(["Copy as text", "Make a zone", "Rename", "Remove"]); expect(await page.locator("#cvCtx > * .cx-words, #cvCtx > .cx-words").allTextContents()).toEqual(expect.arrayContaining(["Copy link to these candles", "Copy as picture"])); await shot(page, "selection-menu-1440");
    await act(page, "dtext"); const words = await page.evaluate(() => navigator.clipboard.readText()), fp = (p) => page.evaluate((p) => fmtPrice(p), p);
    expect(words).toContain("Selected candles A: ALGO 15m, Berlin time"); expect(words).toContain("11 candles"); expect(words).toContain(`Highest wick ${await fp(t.high)}, lowest wick ${await fp(t.low)}`); expect(words).toContain(`First open ${await fp(t.open)}, last close ${await fp(t.close)}`);
    const berlin = (ms) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }); for (const x of [t.from, t.last, t.last + 900000]) expect(words).toContain(berlin(x));
    await openMenu(page); await act(page, "dzone"); const z = (await list(page))[2]; expect([z.tool, z.points[0].t, z.points[0].p, z.points[1].p, z.style.extendRight]).toEqual(["rect", t.from, t.high, t.low, false]); expect(z.points[1].t).toBeLessThan(t.last + 900000); await page.keyboard.press("Control+z");
    await openMenu(page); await act(page, "dname"); const f = page.locator("#cxName"); await expect(f).toHaveValue("A"); await f.fill("B"); await page.keyboard.press("Enter"); await expect(page.locator("#cxWhy")).toHaveText("B is the name of other candles."); await f.fill(""); await page.keyboard.press("Enter"); await expect(page.locator("#cxWhy")).toHaveText("Selected candles need a name.");
    await f.fill("<b>sweep</b>"); await page.keyboard.press("Enter"); expect((await list(page))[0].style.text).toBe("<b>sweep</b>"); await openMenu(page); await expect(page.locator('#cvCtx [data-ctx="sel"] .cx-key')).toHaveText("<b>sweep</b>"); await shot(page, "selection-html-name");
    await act(page, "dremove"); expect((await list(page)).map((d) => d.style.text)).toEqual(["B"]);
  });

  test("its link opens the chart with the candles in view and selected", async ({ page }) => {
    await openChart(page); await mark(page, 40, 30); const [d] = await list(page), a = await run(page); await openMenu(page); await act(page, "dlink"); const url = await page.evaluate(() => window.__copiedLink); expect(url).toContain(`draw=${d.id}`);
    await page.waitForTimeout(500); await page.goto("about:blank"); await page.goto(`${url}&asof=${ASOF}`); await expect.poll(() => page.evaluate(() => ChartView.tools && ChartView.tools.selected && ChartView.tools.selected.id)).toBe(d.id); expect(await run(page)).toEqual(a);
    const [x, y] = await middle(page), b = await page.locator("#cvChart").boundingBox(); expect(x > b.x && x < b.x + b.width - 80 && y > b.y && y < b.y + b.height).toBe(true);
  });

  for (const w of [1024, 390]) test(`the band, its name and its menu at ${w} px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: w < 700 ? 844 : 768 }); await openChart(page); await mark(page, 20, 14); await shot(page, `selection-${w}`);
    const bar = await page.evaluate(() => { const m = document.getElementById("dtMenu").getBoundingClientRect(), r = document.getElementById("cvChart").getBoundingClientRect(), q = ChartView.tools.spanOf(ChartView.tools.list[0]); return { over: m.left < r.left + q.x2 && m.right > r.left + q.x1 && m.top < r.top + q.y2 && m.bottom > r.top + q.y1 - 20 }; }); expect(bar.over, "the bar on the candles or on their name").toBe(false);
    await openMenu(page); await shot(page, `selection-menu-${w}`);
    const out = await page.evaluate(() => { const W = document.getElementById("cvWrap").getBoundingClientRect(); return ["cvCtx", "cvCtxSide"].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return Math.min(r.left - W.left, W.right - r.right, r.top - W.top, W.bottom - r.bottom); }); }); for (const v of out) expect(v).toBeGreaterThanOrEqual(0);
  });
});

test.describe("the picture", () => {
  test.beforeEach(chartStart);

  test("candles as a picture: a PNG on the clipboard, opaque, small enough, and no candle outside the run and its little room", async ({ page }) => {
    await openChart(page); await mark(page, 60, 31); const view = () => page.evaluate(() => { const c = ChartView.chart, r = c.chart.timeScale().getVisibleLogicalRange(), p = c.chart.priceScale("right").getVisibleRange(); return [r.from, r.to, p.from, p.to]; }), was = await view();
    await openMenu(page); await act(page, "dpic"); await expect(toast(page)).toHaveText("Picture copied. Paste it into any chat."); const c = await clip(page), l = await page.evaluate(() => ChartShare.last); keepShot("picture-selection", c.b64);
    expect(c.types).toEqual(["image/png"]); expect([c.w, c.h]).toEqual([l.width, l.height]); expect(Math.max(c.w, c.h)).toBeLessThanOrEqual(1568); expect(c.bytes).toBeLessThan(4e6); expect(c.clear).toBe(0); expect(c.dark).toBeGreaterThan(200);
    expect(l.room).toBe(3); expect(l.slots).toBe(30 + 2 * 3); // 30 candles and 3 on each side
    const now = await view(); now.forEach((v, i) => expect(v).toBeCloseTo(was[i], i < 2 ? 1 : 4)); expect(await page.evaluate(() => [document.querySelectorAll(".cv-still").length, !!ChartView.tools.selected])).toEqual([0, true]);
  });

  test("the picture's first and last candle are the ones of the run and its room, by their pixels", async ({ page }) => {
    await openChart(page); await page.evaluate(() => { for (const k of Indicators.added()) ChartView.chart.setLayers({ [k]: false }); }); await mark(page, 40, 33); await page.evaluate(() => { const s = ChartView.tools.list[0].style; s.fill = "rgba(255, 0, 255, 1)"; s.text = "A"; ChartView.tools.setList(ChartView.tools.list); });
    await page.evaluate(() => ChartShare.copy(ChartView.tools.list[0])); await expect(toast(page)).toHaveText(/copied/); const c = await clip(page), l = await page.evaluate(() => ChartShare.last); keepShot("picture-pixels", c.b64);
    const q = await page.evaluate(async (b64) => { const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, im.width, im.height).data; let a = 1e9, b = -1; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] < 30 && d[i + 2] > 240) { const px = (i / 4) % im.width; a = Math.min(a, px); b = Math.max(b, px); } return [a, b + 1, im.width]; }, c.b64);
    const scale = await page.evaluate(() => document.getElementById("cvChart").clientWidth - ChartView.chart.chart.timeScale().width()), pane = q[2] - scale * l.scale, slot = pane / l.slots; // the band: 8 slots, with the room on each side
    expect(q[0] / slot).toBeCloseTo(l.room, 0); expect((q[1] - q[0]) / slot).toBeGreaterThan(7.7); expect((q[1] - q[0]) / slot).toBeLessThan(8.3); expect((pane - q[1]) / slot).toBeCloseTo(l.room, 0);
  });

  test("one candle, and a run partly before the candles the chart holds", async ({ page }) => {
    await openChart(page); await mode(page); await page.mouse.dblclick(...(await candle(page, 30))); await page.evaluate(() => ChartShare.copy(ChartView.tools.list[0])); await expect(toast(page)).toHaveText(/copied/); const c = await clip(page); keepShot("picture-one-candle", c.b64); expect(c.w).toBeGreaterThan(300); expect(c.dark).toBeGreaterThan(200);
    const w = await page.evaluate(async () => { const T = ChartView.tools, b = ChartView.chart.bars, d = JSON.parse(JSON.stringify(T.list[0])); d.id = "select-old"; d.style.text = "Z"; d.points = [{ t: b[0].time - 400 * 900000, p: b[5].high }, { t: b[8].time, p: b[5].low }]; d.run = { n: 408, last: b[7].time, o: 1, c: 1 }; T.setList([d]); return ChartShare.make(T.list[0]).then((p) => [p.width, p.height]); }); expect(Math.max(...w)).toBeLessThanOrEqual(1568); expect(w[0]).toBeGreaterThan(300);
  });

  test("while the replay plays: one moment in the picture, and it plays on", async ({ page }) => {
    await openChart(page); await page.evaluate(async () => { const c = ChartView.chart; await c.replay.startAt(c.bars[c.bars.length - 60].time); }); await still(page); await mark(page, 20, 10); await page.evaluate(() => ChartView.chart.replay.play(5)); await page.evaluate(() => ChartShare.copy(ChartView.tools.list[0])); await expect(toast(page)).toHaveText(/copied/);
    expect(await page.evaluate(() => [ChartView.chart.replay.state().playing, ChartView.chart.replay.speed])).toEqual([true, 5]); const m = await page.evaluate(() => ChartView.chart.moment()); await expect.poll(() => page.evaluate(() => ChartView.chart.moment())).toBeGreaterThan(m); keepShot("picture-in-replay", (await clip(page)).b64);
  });

  test("the clipboard refuses: the picture is downloaded and the page says so", async ({ page }) => {
    await openChart(page); await page.evaluate(() => { navigator.clipboard.write = () => Promise.reject(new DOMException("no", "NotAllowedError")); }); await page.locator("#cvShot").click(); await shot(page, "camera-menu"); await page.locator("#cvShot").click(); await expect(page.locator("#cvShotMenu")).toBeHidden(); await page.locator("#cvShot").click(); const [file] = await Promise.all([page.waitForEvent("download"), page.locator('#cvShotMenu [data-ctx="copy"]').click()]);
    expect(file.suggestedFilename()).toMatch(/^nexus-ALGO-15m-.*\.png$/); await expect(toast(page)).toHaveText("The clipboard did not take it. The picture is in your downloads."); await page.evaluate(() => { window.ClipboardItem = undefined; }); await Promise.all([page.waitForEvent("download"), page.keyboard.press("Alt+KeyS")]);
  });

  test("a drawing as a picture brings it into view and puts the view back", async ({ page }) => {
    await openChart(page); await page.evaluate(() => { const b = ChartView.chart.bars, x = b[b.length - 300]; ChartView.tools.setList([{ id: "e", tool: "ellipse", points: [{ t: x.time, p: x.high * 1.01 }, { t: x.time + 20 * 900000, p: x.low * 0.99 }], style: { fill: "rgba(255, 0, 255, 1)" }, template: null }]); }); const r = () => page.evaluate(() => ChartView.chart.chart.timeScale().getVisibleLogicalRange().from), was = await r();
    await page.evaluate(() => ChartShare.copy(ChartView.tools.list[0])); await expect(toast(page)).toHaveText(/copied/); expect(await r()).toBeCloseTo(was, 1); const c = await clip(page); keepShot("picture-drawing", c.b64);
    const pink = await page.evaluate(async (b64) => { const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, im.width, im.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] < 40 && d[i + 2] > 240) n++; return n; }, c.b64); expect(pink).toBeGreaterThan(1000);
  });
});

test.describe("the picture on a sharp display", () => {
  test.use({ deviceScaleFactor: 2 });
  test.beforeEach(chartStart);
  test("5,000 candles in one picture, from the screen of a sharp display", async ({ page }) => {
    test.setTimeout(60000); await openChart(page);
    const got = await page.evaluate(async () => { const T = ChartView.tools, c = ChartView.chart, l = c.bars.at(-1), all = Array.from({ length: 5000 }, (_, i) => { const p = 0.1 + 0.01 * Math.sin(i / 90), o = p, k = p + 0.0004 * Math.cos(i); return { time: l.time - (4999 - i) * 900000, open: o, high: Math.max(o, k) + 0.0003, low: Math.min(o, k) - 0.0003, close: k, volume: 1 }; }); const real = CandleClient.get; CandleClient.get = async (coin, tf, from, to) => ({ bars: all.filter((b) => b.time >= from && b.time <= to), forming: null, holes: [], complete: true }); await c.load("ALGO", "15m", { fresh: true }).catch(() => {}); await c.reach(all[0].time); CandleClient.get = real; const d = T.mark({ id: "select-all", tool: "select", style: {}, template: null, points: [] }, c.bars[0].time, c.bars.at(-1).time); T.setList([d]); T.rename(T.list[0], "all"); const p = await ChartShare.make(T.list[0]); return { n: T.runOf(T.list[0]).n, ...ChartShare.last, size: p.blob.size }; });
    expect(got.n).toBeGreaterThan(4500); expect(Math.max(got.width, got.height)).toBeLessThanOrEqual(1568); expect(got.size).toBeLessThan(4e6); expect(got.slots).toBeLessThanOrEqual(got.n + 40.01); expect(got.slots).toBeGreaterThan(got.n + 36); // 5,000 candles are some four to a pixel: never one more than asked, a pixel fewer at the most
  });
});

test.describe("what Claude reads of a copied picture", () => {
  test("the picture and the facts are where the tool says, for the candles he picked, two at once never mixed", async ({ app, page }) => {
    await chartStart({ page }); await openChart(page); await mark(page, 40, 30); const t = await truth(page, 40, 30);
    await page.evaluate(() => { const T = ChartView.tools, c = ChartView.chart; T.place("number", { t: c.bars.at(-20).time, p: c.bars.at(-20).high }); T.pick(T.list[0]); }); await Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/chart/shown") && r.request().method() === "POST" && /"facts"/.test(r.request().postData() || "")), page.keyboard.press("Alt+KeyS")]); await expect(toast(page)).toHaveText("Picture copied. Paste it into any chat."); await shot(page, "shown-to-claude");
    const out = where(app), png = /Picture: (.+)/.exec(out)[1].trim(); expect(path.isAbsolute(png)).toBe(true); const buf = fs.readFileSync(png); if (SHOTS) fs.writeFileSync(`${SHOTS}/picture-for-claude.png`, buf); expect(buf.subarray(1, 4).toString()).toBe("PNG"); expect(Math.max(buf.readUInt32BE(16), buf.readUInt32BE(20))).toBeLessThanOrEqual(1568);
    expect(out).toContain("ALGO 15m, live"); expect(out).toMatch(/#1 selected candles A on 15m: 11 candles, first .* ends .*the one he picked/); expect(out).toContain(`highest wick ${t.high}, lowest wick ${t.low}, open ${t.open}, close ${t.close}`); expect(out).toMatch(/#2 number '1': /);
    const dir0 = path.dirname(png); await page.evaluate(() => Promise.all([ChartShare.copy(null), ChartShare.copy(ChartView.tools.list[0])])); await expect.poll(() => fs.readdirSync(dir0).filter((f) => f.endsWith(".json")).length).toBe(3); const dir = path.dirname(png), files = fs.readdirSync(dir); expect(files.filter((f) => f.endsWith(".png"))).toHaveLength(3); expect(files.filter((f) => f.endsWith(".json"))).toHaveLength(3); expect(files.filter((f) => f.endsWith(".tmp"))).toHaveLength(0);
  });

  test("the desk away: the picture is copied all the same, and no menu sends anything to Claude", async ({ page }) => {
    await chartStart({ page }); await openChart(page); await page.route("**/api/chart/shown", (r) => r.abort()); await page.evaluate(() => ChartShare.copy(null)); await expect(toast(page)).toHaveText("Picture copied. Paste it into any chat.");
    await page.locator("#cvShot").click(); await expect(page.locator("#cvShotMenu .cx-words")).toHaveText(["Copy picture", "Save picture"]); await page.keyboard.press("Escape"); await page.mouse.click(...(await candle(page, 60)), { button: "right" }); await expect(page.locator("#cvCtx")).toContainText("Copy picture"); await expect(page.locator("#cvCtx")).not.toContainText("Claude");
  });
});

test.describe("a day of the playground", () => {
  test.use({ system: false });
  const SHIFT = Date.parse("2024-03-05T00:00Z") - Date.parse("2026-09-18T00:00Z"), KEY = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" }, MS = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 };
  const open = async (page, app) => {
    seedBlind(app);
    await page.route(/\/api\/playground\/candles\?/, (route) => { const u = new URL(route.request().url()), k = KEY[u.searchParams.get("tf")], from = +u.searchParams.get("from"), to = +u.searchParams.get("to"); return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "BTC", tf: u.searchParams.get("tf"), candles: k ? ALGO[k].map((b) => ({ ...b, time: b.time + SHIFT })).filter((b) => b.time >= from && b.time + MS[k] <= to).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume || 0]) : [], forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) }); });
    await page.goto(app.url + blindUrl(600)); await expect(page.locator("#rpTime")).toHaveText("Tue 10:00"); await page.waitForFunction(() => NexusPlay.loaded);
  };
  test("his candles are read back by where, the picture shows no date, and the file stands beside the day", async ({ app, page }) => {
    await open(page, app); await mark(page, 13, 2); const t = await truth(page, 13, 2); await shot(page, "playground-selection"); await expect.poll(async () => (await (await page.request.get(`${app.url}/api/playground/drawings?id=${BLIND_ID}`)).json()).mine.length).toBe(1);
    expect(await page.evaluate(() => ChartShare.textOf(ChartView.tools.list[0]))).not.toMatch(/2024|Mar/); await page.evaluate(() => { window.__words = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, ...a) { window.__words.push(String(s)); return f.call(this, s, ...a); }; });
    await Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/chart/shown") && /"facts"/.test(r.request().postData() || "")), page.evaluate(() => ChartShare.copy(ChartView.tools.list[0]))]); const said = await page.evaluate(() => window.__words.join(" ")); expect(said).toContain("5m"); expect(said).not.toMatch(/BTC|Dollar|Kraken|BLIND/); expect(said).toContain("Tue 10:00"); expect(said).not.toMatch(/2024|\bMar\b/);
    const blind = where(app); expect(blind).not.toContain("Picture:"); expect(blind).not.toMatch(/\d+\.\d+(?!\d*%)/); playground(app, "open"); // while the day is blind Claude gets no picture and no price of it
    const out = where(app); if (SHOTS) fs.copyFileSync(/Picture: (.+)/.exec(out)[1].trim(), `${SHOTS}/picture-playground.png`); expect(out).toContain(path.join("playground", "shown")); expect(out).toContain(`Day ${BLIND_ID}`); expect(out).not.toMatch(/BTC|2024/);
    const line = `selected candles A on 5m: 12 candles, first d+0 Tue 08:55, last d+0 Tue 09:50, ends d+0 Tue 09:55, highest wick ${t.high.toFixed(2)}, lowest wick ${t.low.toFixed(2)}, open ${t.open.toFixed(2)}, close ${t.close.toFixed(2)}`; expect(out.split(line)).toHaveLength(3); // in what he showed, and in his drawings of the day
  });
  test("he corrects a zone Claude drew: it is kept over a reload under its link, and where says both", async ({ app, page }) => {
    const nine = Date.parse("2024-03-05T08:00Z"), dir = path.join(app.dir, "playground", "drawings"); fs.mkdirSync(dir, { recursive: true }); await open(page, app);
    const p = await page.evaluate(() => ChartView.chart.bars.at(-10).high), was = [{ t: nine - 3600000, p }, { t: nine, p: p * 0.99 }], file = path.join(dir, `${BLIND_ID}.skill.json`), kept = () => JSON.parse(fs.readFileSync(file, "utf8")).drawings;
    fs.writeFileSync(file, JSON.stringify({ at: 1, drawings: [{ id: "skill-1", tool: "rect", points: was, style: { text: "5m supply" }, template: null, at: nine, locked: true }] }));
    await expect.poll(async () => (await list(page)).map((d) => d.id)).toEqual(["skill-1"]); await page.waitForTimeout(1500); expect(kept()[0].was).toBeUndefined(); // only looked at: nothing is written
    const box = () => page.evaluate(() => { const d = ChartView.tools.list[0], c = ChartView.chart, r = document.getElementById("cvChart").getBoundingClientRect(), X = d.points.map((q) => c.xFree(q.t, false)), Y = d.points.map((q) => c.series.priceToCoordinate(q.p)); return { x: r.left + X[0], y: r.top + Y[0], cx: r.left + (X[0] + X[1]) / 2, cy: r.top + (Y[0] + Y[1]) / 2 }; });
    await page.evaluate(() => ChartView.tools.lock(ChartView.tools.list[0])); await expect.poll(() => kept()[0].locked).toBeFalsy(); const at = await box();
    await page.mouse.click(at.cx, at.cy); await page.mouse.move(at.x, at.y); await page.mouse.down(); await page.mouse.move(at.x, at.y - 30, { steps: 6 }); await page.mouse.up();
    await expect.poll(() => (kept()[0].was || []).map((q) => q.p)).toEqual(was.map((q) => q.p)); const now = kept()[0]; expect(now.id).toBe("skill-1"); expect(Math.max(...now.points.map((q) => q.p))).toBeGreaterThan(p);
    expect(where(app)).toContain("HE CHANGED IT, Claude drew"); await page.reload(); await page.waitForFunction(() => window.NexusPlay && NexusPlay.loaded); await expect.poll(async () => (await list(page)).map((d) => d.points)).toEqual([now.points]);
  });
  test("the C of a zone Claude drew stands beside its name, past the newest candle, never on the candles", async ({ app, page }) => {
    const nine = Date.parse("2024-03-05T08:00Z"), dir = path.join(app.dir, "playground", "drawings"); fs.mkdirSync(dir, { recursive: true }); await open(page, app);
    const b = await page.evaluate(() => ChartView.chart.bars.at(-10)), zone = (id, side, hi, lo) => ({ id, tool: "rect", points: [{ t: nine - 3600000, p: hi }, { t: nine + 45000000, p: lo }], style: { text: `5m ${side}` }, zone: { tf: "5m", side }, template: null, at: nine, locked: true });
    fs.writeFileSync(path.join(dir, `${BLIND_ID}.skill.json`), JSON.stringify({ at: 1, drawings: [zone("skill-1", "demand", b.low * 0.999, b.low * 0.997), zone("skill-2", "supply", b.high * 1.003, b.high * 1.001)] }));
    await expect.poll(async () => (await list(page)).length).toBe(2); await page.waitForFunction(() => !ChartView.tools.showing); // drawn to their end
    await page.evaluate(() => { window.__said = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, x, y) { window.__said.push({ s: String(s), x, y, w: this.measureText(s).width }); return f.call(this, s, x, y); }; });
    const [mx, my] = await middle(page); await page.mouse.move(mx, my); await page.mouse.move(mx - 60, my + 30); await page.waitForTimeout(200); // a move of the mouse paints the chart anew
    const seen = await page.evaluate(() => { const at = (s) => window.__said.filter((q) => q.s === s).slice(-2), chart = ChartView.chart; return { last: chart.xFree(chart.bars.at(-1).time, true), marks: at("C"), names: ["5m demand", "5m supply"].map((s) => at(s).at(-1)) }; });
    await shot(page, "claude-zones"); if (SHOTS) for (const width of [1024, 390]) { await page.setViewportSize({ width, height: 844 }); await page.waitForTimeout(500); await shot(page, `claude-zones-${width}`); } expect(seen.marks).toHaveLength(2); expect(seen.names.every(Boolean)).toBe(true);
    for (const n of seen.names) { const c = seen.marks.find((m) => Math.abs(m.y - n.y) < 3); expect(c, `the C of ${n.s}`).toBeTruthy(); expect(c.x + 8).toBeLessThan(n.x - n.w); expect(n.x - n.w - c.x).toBeLessThan(40); expect(c.x - 8).toBeGreaterThan(seen.last); }
  });
  test("what Claude drew wears a C. He keeps one as his own, and clears the rest, his stay", async ({ app, page }) => {
    const nine = Date.parse("2024-03-05T08:00Z"), dir = path.join(app.dir, "playground", "drawings"); fs.mkdirSync(dir, { recursive: true }); await open(page, app);
    const p = await page.evaluate(() => ChartView.chart.bars.at(-10).high), mk = (id, tool, pts, style, more) => ({ id, tool, points: pts, style, template: null, at: nine, locked: true, ...more });
    fs.writeFileSync(path.join(dir, `${BLIND_ID}.skill.json`), JSON.stringify({ at: 1, drawings: [mk("skill-1", "select", [{ t: nine - 3600000, p }, { t: nine - 1800000, p: p * 0.99 }], { text: "these" }, { tf: "5m", run: { n: 6, last: nine - 2100000, o: p, c: p } }), mk("skill-2", "note", [{ t: nine, p }, { t: nine + 1500000, p: p * 1.004 }], { text: "the change of character" })] }));
    await expect.poll(async () => (await list(page)).map((d) => d.id)).toEqual(["skill-1", "skill-2"]); await shot(page, "claude-drew"); await page.mouse.click(...(await middle(page)), { button: "right" }); await expect(page.locator('#cvCtx [data-ctx="dmine"]')).toBeVisible(); await shot(page, "claude-menu"); await page.locator('#cvCtx [data-ctx="dmine"]').click();
    const mine = async () => (await (await page.request.get(`${app.url}/api/playground/drawings?id=${BLIND_ID}`)).json()); await expect.poll(async () => { const j = await mine(); return [j.mine.length, j.skill.map((d) => d.id)]; }).toEqual([1, ["skill-2"]]); const [his] = (await mine()).mine; expect(his.id).toMatch(/^select-/); expect(his.locked).toBeUndefined(); expect(his.at).toBeUndefined();
    await page.evaluate(() => ChartView.tools.clearClaude()); await expect.poll(async () => (await mine()).skill).toEqual([]); await page.waitForTimeout(3500); expect((await list(page)).map((d) => d.id)).toEqual([his.id]);
    await page.evaluate(() => ChartView.tools.undo()); await expect.poll(async () => (await mine()).skill.map((d) => d.id)).toEqual(["skill-2"]); await page.waitForTimeout(3500); expect((await list(page)).map((d) => d.id).sort()).toEqual([his.id, "skill-2"].sort());
  });
});
