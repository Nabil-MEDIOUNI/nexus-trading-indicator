// The Chart's controls as a stranger's hand found them (the black box test of 22 Dec 2026): a drawing made while the server is
// away is kept, the picture holds the drawings and its name, Space only plays and pauses, the hidden date stays hidden in a
// drawing's settings, the settings show their buttons whole, the chart's own keys move the chart, a phone shows the replay's
// clock and speed, a pasted copy stands beside its original, Escape lets go of one thing at a time.
// Run one file at a time: PW_CHANNEL=chrome npx playwright test cockpit/e2e/chart-controls.spec.js
const fs = require("fs");
const { test, expect, seedReadable, ALGO, ASOF, installKraken, installSocket } = require("./fixtures");
const { chartStart, openChart, barFaults } = require("./chart-helpers");
const { fakeCoins, show } = require("./fake-coins");

const SHOTS = process.env.NEXUS_SHOTS || ""; // a folder: each look is kept there as a picture, to be judged by eye
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const ray = (id, p, extra = {}) => ({ id, tool: "horzray", points: [{ t: ALGO.m15[ALGO.m15.length - 60].time, p }], style: { color: "rgba(247, 82, 95, 1)", width: 1, dash: 0, text: "", textColor: "rgba(0, 0, 0, 1)", fontSize: 10, showPrice: true, ...extra }, template: null });
const post = (app, body) => fetch(`${app.url}/api/drawings`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ coin: "ALGO", put: [], drop: [], ...body }) });
const kept = async (app, coin = "ALGO") => (await (await fetch(`${app.url}/api/drawings?coin=${coin}`)).json()).drawings;
const draw = async (page, tool, ...points) => {
  const b = await page.locator("#cvChart").boundingBox();
  await page.locator(`#dtBar [data-tool="${tool}"]`).click();
  for (const [x, y] of points) await page.mouse.click(b.x + x, b.y + y);
};
const list = (page) => page.evaluate(() => ChartView.tools.list.map((d) => JSON.parse(JSON.stringify(d))));
const loaded = (page, n) => expect.poll(() => page.evaluate(() => (typeof ChartView !== "undefined" && ChartView.tools ? ChartView.tools.list.length : -1))).toBe(n);
// the server away, for this page: every save of a drawing fails, the one sent as the page closes too (a route of the browser
// does not see that one). The next load of the page finds the server again
const away = (page) => page.evaluate(() => { const f = window.fetch; window.fetch = (u, o) => (/\/drawings$/.test(String(u)) && o && o.method === "POST" ? Promise.reject(new TypeError("Failed to fetch")) : f.call(window, u, o)); });

test.describe("on the live chart", () => {
  test.beforeEach(chartStart);

  test("a drawing made while the server is away comes back after the page was closed, and is saved", async ({ app, page }) => {
    await openChart(page);
    await away(page);
    await draw(page, "horzray", [400, 150]);
    const id = (await list(page))[0].id;
    await expect(page.getByText(/Your drawing was not saved/).first()).toBeVisible();
    await page.goto("about:blank"); // the page is closed with the server still away
    expect(await kept(app)).toEqual([]);
    await openChart(page);
    await loaded(page, 1);
    await expect.poll(async () => (await kept(app)).map((d) => d.id)).toEqual([id]);
    // saved, it is not kept a second time: a delete elsewhere stays a delete
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("nexusUnsavedDrawings")).length)).toBe(0);
    await post(app, { drop: [id] });
    await openChart(page); await page.waitForTimeout(800);
    expect(await kept(app)).toEqual([]);
  });

  test("what was kept touches its own drawings only: another page's newer ones stay as they are", async ({ app, page }) => {
    await post(app, { put: [ray("a", 0.095), ray("b", 0.096), ray("c", 0.097), ray("e", 0.0975)] });
    await openChart(page); await loaded(page, 4);
    await away(page);
    // with the server away: a and c get a colour, b goes, d is new
    await page.evaluate((d) => {
      const T = ChartView.tools, set = (id, color) => { T.list.find((x) => x.id === id).style.color = color; };
      set("a", "rgba(1, 2, 3, 1)"); set("c", "rgba(4, 5, 6, 1)");
      const l = T.list.filter((x) => x.id !== "b").concat([d]); T.setList(l); T.place("horzray", { t: d.points[0].t, p: 0.0982 });
    }, ray("d", 0.098));
    await page.waitForTimeout(500);
    await page.goto("about:blank");
    // meanwhile another page changed c and e, and drew f
    await post(app, { put: [ray("c", 0.0971, { color: "rgba(9, 9, 9, 1)" }), ray("e", 0.0976), ray("f", 0.099)] });
    await openChart(page);
    await loaded(page, 6);
    await expect.poll(async () => (await kept(app)).filter((d) => !d.id.startsWith("horzray")).map((d) => `${d.id} ${d.points[0].p} ${d.style.color}`).sort()).toEqual([
      "a 0.095 rgba(1, 2, 3, 1)", // his change
      "c 0.0971 rgba(9, 9, 9, 1)", // changed after his, on the other page: the newer one stays
      "d 0.098 rgba(247, 82, 95, 1)", // his new one
      "e 0.0976 rgba(247, 82, 95, 1)", // not his: never touched
      "f 0.099 rgba(247, 82, 95, 1)",
    ]); // b: deleted by him
  });

  test("a drawing undone before it was saved is not kept", async ({ app, page }) => {
    await openChart(page);
    await away(page);
    await draw(page, "horzray", [400, 150]);
    await page.evaluate(() => ChartView.tools.undo());
    await page.goto("about:blank");
    await openChart(page); await page.waitForTimeout(800);
    expect(await list(page)).toEqual([]); expect(await kept(app)).toEqual([]);
  });

  // 22 Dec 2026: a new drawing was kept unsent here, deleted on another device, and this browser sent it again: it was back
  test("a drawing kept unsent and deleted elsewhere meanwhile goes from this chart, and never comes back", async ({ app, page }) => {
    await openChart(page);
    await page.evaluate(() => { const f = window.fetch; window.__lose = true; window.fetch = async (u, o) => { const r = await f.call(window, u, o); if (window.__lose && /\/drawings$/.test(String(u)) && o && o.method === "POST") throw new TypeError("Failed to fetch"); return r; }; }); // the save arrives, its answer is lost
    await draw(page, "horzray", [400, 150]); await draw(page, "horzray", [420, 220]);
    const [a, b] = (await list(page)).map((d) => d.id);
    await expect.poll(async () => (await kept(app)).length).toBe(2);
    await post(app, { drop: [a], ages: { [a]: 0 } }); // deleted on another device
    await page.evaluate(() => { window.__lose = false; }); // the desk is back: the page sends again what it does not know is in
    await loaded(page, 1); expect((await list(page))[0].id).toBe(b);
    await page.waitForTimeout(3500); expect((await kept(app)).map((d) => d.id)).toEqual([b]);
    // the same over a closed page
    await away(page); await page.evaluate((id) => { const T = ChartView.tools; T.list.find((d) => d.id === id).style.color = "rgba(1, 2, 3, 1)"; T.setList(T.list); T.place("horzray", { t: T.list[0].points[0].t, p: 0.0982 }); }, b);
    await page.waitForTimeout(500); await page.goto("about:blank");
    await post(app, { drop: [b], ages: { [b]: 0 } });
    await openChart(page); await expect.poll(async () => (await kept(app)).length).toBe(1);
    await page.waitForTimeout(800); expect((await kept(app)).map((d) => d.id)).not.toContain(b); await loaded(page, 1);
  });

  test("an undo of a delete on the same page puts the drawing back, on the desk too", async ({ app, page }) => {
    await openChart(page);
    await draw(page, "horzray", [400, 150]); const id = (await list(page))[0].id;
    await expect.poll(async () => (await kept(app)).length).toBe(1);
    await page.keyboard.press("Delete"); await expect.poll(async () => (await kept(app)).length).toBe(0);
    await page.keyboard.press("Control+z");
    await expect.poll(async () => (await kept(app)).map((d) => d.id)).toEqual([id]);
    // faster than the save
    await page.evaluate(() => { const T = ChartView.tools; T.clear(); T.undo(); });
    await page.waitForTimeout(900); expect((await kept(app)).map((d) => d.id)).toEqual([id]); await loaded(page, 1);
  });

  test("a rectangle is drawn by press, drag and release as by two clicks, and a press with no move waits for the second click", async ({ page }) => {
    await openChart(page);
    const b = await page.locator("#cvChart").boundingBox(), at = async () => page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.at(-1); return d.points.map((q) => [c.xOf(q.t), c.series.priceToCoordinate(q.p)]); });
    await page.locator('#dtBar [data-act="magnet"]').click();
    for (const tool of ["rect", "fib", "measure"]) {
      const n = (await list(page)).length;
      await page.locator(`#dtBar [data-tool="${tool}"]`).click();
      await page.mouse.move(b.x + 300, b.y + 200); await page.mouse.down(); await page.mouse.move(b.x + 420, b.y + 260, { steps: 6 }); await page.mouse.up();
      expect((await list(page)).length, tool).toBe(n + 1); expect(await page.evaluate(() => ChartView.tools.tool)).toBe("cursor");
      const [p, q] = await at();
      expect(Math.abs(p[0] - 300), tool).toBeLessThan(8); expect(Math.abs(q[0] - 420), tool).toBeLessThan(8); expect(Math.abs(p[1] - 200)).toBeLessThan(2); expect(Math.abs(q[1] - 260)).toBeLessThan(2);
      await page.evaluate(() => ChartView.tools.clear());
    }
    const before = await page.evaluate(() => ChartView.chart.chart.timeScale().getVisibleLogicalRange());
    await draw(page, "rect", [300, 200], [420, 260]); expect(await list(page)).toHaveLength(1);
    expect(await page.evaluate(() => ChartView.chart.chart.timeScale().getVisibleLogicalRange())).toEqual(before); // the chart never scrolled under it
  });

  test("a drawing stays under the hand where candles are missing, and the arrows step candle by candle over the gap", async ({ page }) => {
    await fakeCoins(page); await openChart(page); await show(page, "ENA", "15m"); // an hour with no trade every six hours
    await page.locator('#dtBar [data-act="magnet"]').click();
    const w = await page.evaluate(() => ChartView.chart.chart.timeScale().options().barSpacing), b = await page.locator("#cvChart").boundingBox();
    const px = () => page.evaluate(() => ChartView.tools.list[0].points.map((q) => ChartView.chart.xAt(q.t)));
    await draw(page, "path", [600, 200], [660, 260]); await page.keyboard.press("Enter");
    const x0 = await px();
    for (const dx of [-120, -240, -400, 90]) {
      await page.mouse.move(b.x + 630, b.y + 230); await page.mouse.down(); await page.mouse.move(b.x + 630 + dx, b.y + 230, { steps: 8 });
      const x1 = await px(); for (const k of [0, 1]) expect(Math.abs(x1[k] - x0[k] - dx), `point ${k} at ${dx} px`).toBeLessThanOrEqual(w * 1.05);
      await page.mouse.up(); await page.keyboard.press("Control+z");
      const back = await px(); for (const k of [0, 1]) expect(back[k]).toBeCloseTo(x0[k], 3);
    }
    // the arrow keys: each press one candle to the left, 30 of them pass a gap
    await page.evaluate(() => { const c = ChartView.chart, T = ChartView.tools; T.clear(); T.place("horzray", { t: c.bars.at(-10).time, p: c.bars.at(-10).close }); });
    let x = (await px())[0]; for (let i = 0; i < 30; i++) { await page.keyboard.press("ArrowLeft"); const now = (await px())[0]; expect(Math.abs(x - now - w), `press ${i + 1}`).toBeLessThan(0.6); x = now; }
  });

  test("the arrow keys move a tiny priced drawing by its own size, and never bend its price", async ({ page }) => {
    await fakeCoins(page); await openChart(page);
    for (const [coin, p0, tick] of [["PEPE", 1.23456789e-8, 1e-12], ["BONK", 2.34567891e-5, 1e-9]]) {
      await show(page, coin, "15m");
      const press = async (key) => { await page.keyboard.press(key); return page.evaluate(() => ChartView.tools.list[0].points[0].p); };
      await page.evaluate((p) => { const c = ChartView.chart, T = ChartView.tools; T.clear(); T.place("horzray", { t: c.bars.at(-10).time, p }); }, p0);
      expect(await press("ArrowLeft"), `${coin}: a step to the side leaves the price`).toBe(p0);
      const step = (await press("ArrowUp")) - p0; // a pixel or more: he sees it (22 Dec 2026)
      expect(step, `${coin} up`).toBeGreaterThan(tick * 0.99); expect(step / p0).toBeLessThan(0.02);
      expect(Math.abs((await press("Shift+ArrowDown")) - p0 + 9 * step) / step, `${coin} ten down`).toBeLessThan(0.01);
      // its settings say the price whole enough to tell two steps apart
      await page.locator("#dtSet").click(); await page.locator('#dtDlg [data-tab="coords"]').click();
      expect(Math.abs(Number(await page.locator("#dtc-0").inputValue()) - (p0 - 9 * step)) / tick).toBeLessThan(1); await page.locator("#dtDlgCancel").click();
    }
  });

  test("with a drawing tool in hand the chart's last pixels are the drawing's, not the alert's plus", async ({ page }) => {
    await openChart(page);
    const b = await page.locator("#cvChart").boundingBox(), x = await page.evaluate(() => document.getElementById("cvChart").clientWidth - ChartView.chart.chart.priceScale("right").width() - 10);
    await page.mouse.move(b.x + x - 60, b.y + 200); await page.mouse.move(b.x + x, b.y + 210); await expect(page.locator("#cvPlus")).toBeVisible();
    await page.locator('#dtBar [data-tool="horzray"]').click();
    await page.mouse.move(b.x + x - 60, b.y + 200); await page.mouse.move(b.x + x, b.y + 210); await expect(page.locator("#cvPlus")).toBeHidden();
    await page.mouse.click(b.x + x, b.y + 210); expect(await list(page)).toHaveLength(1); await expect(page.locator("dialog[open]")).toHaveCount(0);
  });

  // what Claude reads: the chart as he sees it, its drawings and its table with it
  test("the picture Claude reads holds the drawings, and the Nexus table above the candles", async ({ page }) => {
    await openChart(page); await expect(page.locator("#cvTable")).toHaveAttribute("data-stage", "full");
    const look = () => page.evaluate(async () => {
      const url = ChartView.picture(), im = new Image(); im.src = url; await im.decode();
      const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
      const host = document.getElementById("cvChart").getBoundingClientRect(), k = im.width / host.width, r = document.querySelector("#cvTable").getBoundingClientRect();
      const d = x.getImageData(0, 0, im.width, im.height).data, t = r.width ? x.getImageData(im.width - Math.round((r.width + 8) * k), Math.round(8 * k), Math.round(r.width * k), Math.round(r.height * k)).data : []; // above the candles, at the right
      let pink = 0, up = 0, down = 0, ink = 0; const near = (a, i, q) => Math.abs(a[i] - q[0]) + Math.abs(a[i + 1] - q[1]) + Math.abs(a[i + 2] - q[2]) < 30;
      const rgb = (s) => (document.querySelector(s) ? getComputedStyle(document.querySelector(s)).color.match(/\d+/g).map(Number) : [-999, 0, 0]), U = rgb("#cvTable .up"), D = rgb("#cvTable .down");
      for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] < 40 && d[i + 2] > 240) pink++;
      for (let i = 0; i < t.length; i += 4) { if (near(t, i, U)) up++; if (near(t, i, D)) down++; if (t[i] < 110 && t[i + 1] < 110 && t[i + 2] < 120) ink++; }
      return { png: /^data:image\/png/.test(url), wide: im.width / k - host.width, pink: pink / k / k, up, down, ink, ups: document.querySelectorAll("#cvTable .up").length, downs: document.querySelectorAll("#cvTable .down").length };
    });
    await draw(page, "rect", [300, 200], [500, 320]);
    await page.evaluate(() => { const d = ChartView.tools.list[0]; d.style.fill = "rgba(255, 0, 255, 1)"; ChartView.tools.setList(ChartView.tools.list); });
    const a = await look();
    expect(a.png).toBe(true); expect(Math.abs(a.wide)).toBeLessThan(2); expect(a.pink).toBeGreaterThan(5000);
    expect(a.ups + a.downs).toBeGreaterThan(0); if (a.ups) expect(a.up).toBeGreaterThan(8 * a.ups); if (a.downs) expect(a.down).toBeGreaterThan(8 * a.downs);
    expect(a.ink, "its words").toBeGreaterThan(100);
  });

  test("the picture holds the drawings and the Nexus table, and names the coin and the timeframe", async ({ page }) => {
    await openChart(page); await expect(page.locator("#cvTable")).toHaveAttribute("data-stage", "full");
    await draw(page, "rect", [300, 200], [500, 320]);
    await page.evaluate(() => { const d = ChartView.tools.list[0]; d.style.fill = "rgba(255, 0, 255, 1)"; ChartView.tools.setList(ChartView.tools.list); });
    const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#cvShot").click().then(() => page.locator('#cvShotMenu [data-ctx="save"]').click())]);
    const png = fs.readFileSync(await file.path());
    if (SHOTS) fs.writeFileSync(`${SHOTS}/picture.png`, png);
    const seen = await page.evaluate(async (b64) => {
      const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode();
      const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
      const host = document.getElementById("cvChart"), k = im.width / host.clientWidth, d = x.getImageData(0, 0, im.width, im.height).data;
      let pink = 0, words = 0; const band = im.height - Math.round(host.clientHeight * k);
      for (let i = 0; i < d.length; i += 4) { if (d[i] > 240 && d[i + 1] < 40 && d[i + 2] > 240) pink++; if (Math.floor(i / 4 / im.width) < band && d[i] < 120) words++; }
      const r = document.querySelector("#cvTable").getBoundingClientRect(), t = x.getImageData(im.width - Math.round((r.width + 8) * k), Math.round(8 * k), Math.round(r.width * k), Math.round(r.height * k)).data; // in the strip above the candles, at its right
      const [q] = [...document.querySelectorAll("#cvTable .up, #cvTable .down")].map((e) => getComputedStyle(e).color.match(/\d+/g).map(Number)); let arrows = 0, dark = 0; // dark: the table's own ground
      for (let i = 0; i < t.length; i += 4) if (Math.abs(t[i] - q[0]) + Math.abs(t[i + 1] - q[1]) + Math.abs(t[i + 2] - q[2]) < 30) arrows++;
      for (let i = 0; i < t.length; i += 4) if (t[i] < 70 && t[i + 1] < 70 && t[i + 2] < 80) dark++;
      return { pink: pink / k / k, band: band / k, words: words / k / k, arrows, dark: dark / (t.length / 4) };
    }, png.toString("base64"));
    expect(seen.pink).toBeGreaterThan(5000); // the rectangle of 200 by 120
    expect(file.suggestedFilename()).toMatch(/^nexus-ALGO-15m-/);
    expect(seen.band).toBeGreaterThanOrEqual(28); // a line of its own above the candles, never over them
    expect(seen.words).toBeGreaterThan(100); // with words on it
    expect(seen.arrows, "the table's arrows, beside the words").toBeGreaterThan(8);
    expect(seen.dark, "on the table's ground").toBeGreaterThan(0.6);
    expect(await page.evaluate(() => ChartView.pictureTitle().name)).toBe("ALGO / U.S. Dollar, 15m, Kraken");
  });

  test("Space plays and pauses the replay whatever was clicked last, and presses a button only for a hand on the keyboard", async ({ page }) => {
    await openChart(page);
    await page.evaluate(() => { const c = ChartView.chart; c.replay.startAt(c.bars[c.bars.length - 60].time); });
    const st = () => page.evaluate(() => { const s = ChartView.chart.replay.state(); return { playing: s.playing, back: !!s.backward, moment: s.moment }; });
    await page.locator("#rpSpeed").selectOption("1");
    await page.locator("#rpStep").click(); const a = (await st()).moment;
    await page.keyboard.press("Space");
    expect((await st()).playing).toBe(true); expect((await st()).moment).toBe(a); // it plays, no step of its own
    await page.keyboard.press("Space"); expect((await st()).playing).toBe(false);
    // a drawing tool in hand, then the timeframe clicked while it plays
    await page.locator('#dtBar [data-tool="rect"]').click(); await page.keyboard.press("Space"); expect((await st()).playing).toBe(true);
    await page.keyboard.press("Space"); await page.locator('#dtBar [data-tool="cursor"]').click();
    await page.locator("#rpPlay").click(); expect((await st()).playing).toBe(true);
    await page.locator('#cvTfs [data-tf="15m"]').click();
    await expect.poll(async () => (await st()).playing).toBe(true);
    await page.keyboard.press("Space"); await expect.poll(async () => (await st()).playing).toBe(false);
    await page.keyboard.press("Shift+Space"); expect((await st()).back).toBe(true);
    await page.keyboard.press("Shift+Space"); expect((await st()).back).toBe(false);
    // the Tab key reached the button: Space presses it, as everywhere
    await page.locator("#rpPlay").focus(); await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab"); await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement.id)).toBe("rpStep");
    const b = (await st()).moment; await page.keyboard.press("Space");
    expect((await st()).moment).toBeGreaterThan(b); expect((await st()).playing).toBe(false);
  });

  test("with no replay, Space does not press the last clicked control of the chart again", async ({ page }) => {
    await openChart(page);
    await page.locator("#cvLayersBtn").click(); await page.locator("#cvLayersBtn").click(); // open and shut
    await expect(page.locator("#cvLayersPanel")).toBeHidden();
    await page.keyboard.press("Space");
    await expect(page.locator("#cvLayersPanel")).toBeHidden();
  });

  test("the chart's own keys do what the shortcut list says", async ({ page }) => {
    await openChart(page);
    const b = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(b.x + 400, b.y + 300);
    const view = () => page.evaluate(() => { const c = ChartView.chart, r = c.chart.timeScale().getVisibleLogicalRange(), ps = c.chart.priceScale("right"), p = ps.getVisibleRange(); return { from: r.from, to: r.to, lo: p.from, hi: p.to, auto: ps.options().autoScale }; });
    const press = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(120); return view(); };
    const v0 = await view();
    let v = await press("ArrowLeft"); expect(v.from).toBeLessThan(v0.from); expect(v.to - v.from).toBeCloseTo(v0.to - v0.from, 3);
    v = await press("ArrowRight"); expect(v.from).toBeCloseTo(v0.from, 3);
    let u = await press("ArrowUp"); expect(u.lo).toBeGreaterThan(v.lo); expect(u.hi).toBeGreaterThan(v.hi); expect(u.auto).toBe(false);
    v = await press("ArrowDown"); expect(v.lo).toBeLessThan(u.lo);
    v = await press("f"); expect(v.auto).toBe(true);
    const w0 = v.to - v.from;
    v = await press("+"); expect(v.to - v.from).toBeLessThan(w0 * 0.95); const w1 = v.to - v.from;
    v = await press("-"); expect(v.to - v.from).toBeGreaterThan(w1 * 1.05);
    // with Shift: the price. A German keyboard gives * and _ there
    const h0 = v.hi - v.lo;
    v = await press("Shift+Minus"); expect(v.hi - v.lo).toBeGreaterThan(h0 * 1.05); expect(v.lo).toBeGreaterThan(0);
    const h1 = v.hi - v.lo;
    await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "*", code: "BracketRight", shiftKey: true, bubbles: true, cancelable: true })));
    v = await view(); expect(v.hi - v.lo).toBeLessThan(h1 * 0.95);
    v = await press("0"); expect(v.auto).toBe(true); expect(v.to).toBeCloseTo(v0.to, 1); // the view of a chart just opened
    // Home and End: the first candle the chart holds, then the newest, both in view
    const edge = () => page.evaluate(() => { const c = ChartView.chart, w = c.chart.timeScale().width(), x = (t) => c.xOf(t); return { first: x(c.bars[0].time), last: x(c.bars[c.bars.length - 1].time), w }; });
    await press("Home"); let e = await edge(); expect(e.first).toBeGreaterThanOrEqual(0); expect(e.first).toBeLessThan(e.w);
    await press("End"); e = await edge(); expect(e.last).toBeGreaterThan(e.w * 0.5); expect(e.last).toBeLessThanOrEqual(e.w);
    // the Tab key reaches the chart too, and a field keeps its own keys
    await page.locator("#cvChart").focus(); expect(await page.evaluate(() => document.activeElement.id)).toBe("cvChart");
    const f0 = await view(); expect((await press("ArrowLeft")).from).toBeLessThan(f0.from);
    await page.locator("#cvLayersBtn").click(); const s0 = await view(); await page.locator("#indSearch").press("f"); await page.locator("#indSearch").press("Home"); expect((await view()).from).toBeCloseTo(s0.from, 3);
  });

  test("a pasted copy stands beside its original, with its own id and its own style, and each paste further on", async ({ page }) => {
    await openChart(page);
    for (const [tool, pts, on] of [["rect", [[300, 200], [420, 260]], [310, 205]], ["horzray", [[350, 330]], [500, 330]], ["long", [[600, 250]], [640, 251]]]) {
      await page.evaluate(() => ChartView.tools.clear());
      await draw(page, tool, ...pts);
      const b = await page.locator("#cvChart").boundingBox(); await page.mouse.click(b.x + on[0], b.y + on[1]);
      await page.keyboard.press("Control+c"); await page.keyboard.press("Control+v"); await page.keyboard.press("Control+v");
      const l = await list(page); expect(l.length, tool).toBe(3);
      expect(new Set(l.map((d) => d.id)).size).toBe(3);
      const px = await page.evaluate(() => ChartView.tools.list.map((d) => d.points.map((q) => [ChartView.chart.xAt(q.t), ChartView.chart.series.priceToCoordinate(q.p)])));
      for (const k of [1, 2]) for (const [i, q] of px[k].entries()) {
        const dx = q[0] - px[k - 1][i][0], dy = q[1] - px[k - 1][i][1];
        expect(dx, `${tool} ${k}: right`).toBeGreaterThan(5); expect(dx).toBeLessThan(60); expect(Math.abs(dy), `${tool} ${k}: down`).toBeGreaterThan(8); expect(Math.abs(dy)).toBeLessThan(40);
      }
      expect(await page.evaluate(() => ChartView.tools.selected.id)).toBe(l[2].id); // the copy is in hand
      // its own style: the copy's change leaves the original as it was
      await page.locator("#dtWidth, #dtFill, #dtColor").first().evaluate((e) => { e.value = e.tagName === "SELECT" ? "4" : "#123456"; e.dispatchEvent(new Event("change", { bubbles: true })); });
      const after = await list(page); expect(after[0]).toEqual(l[0]); expect(after[1]).toEqual(l[1]); if (tool !== "long") expect(after[2].style).not.toEqual(l[2].style);
      if (tool === "rect") await shot(page, "paste");
    }
  });

  test("Escape lets go of one thing at a time: the menu, the half drawn one, the tool, the drawing, and only then the replay", async ({ page }) => {
    await openChart(page);
    await page.locator("#cvLayersBtn").click();
    await page.locator('#cvLayersPanel [data-ind="volume"]').click(); // the menu draws itself again: the focus is gone from it
    await page.keyboard.press("Escape"); await expect(page.locator("#cvLayersPanel")).toBeHidden();
    await page.evaluate(() => { const c = ChartView.chart; c.replay.startAt(c.bars[c.bars.length - 60].time); });
    const on = () => page.evaluate(() => ({ replay: ChartView.chart.replay.on, tool: ChartView.tools.tool, sel: !!ChartView.tools.selected, n: ChartView.tools.list.length }));
    await draw(page, "rect", [300, 200]); await page.keyboard.press("Escape");
    expect(await on()).toEqual({ replay: true, tool: "cursor", sel: false, n: 0 });
    await page.locator('#dtBar [data-tool="fib"]').click(); await page.keyboard.press("Escape");
    expect(await on()).toEqual({ replay: true, tool: "cursor", sel: false, n: 0 });
    await draw(page, "horzray", [350, 330]); expect((await on()).sel).toBe(true);
    await page.keyboard.press("Escape");
    expect(await on()).toEqual({ replay: true, tool: "cursor", sel: false, n: 1 }); await expect(page.locator("#dtMenu")).toBeHidden();
    await page.keyboard.press("Escape"); expect((await on()).replay).toBe(false);
  });

  test("a locked drawing says why it stays, by the key and by the bin, and a price of zero or less is refused", async ({ page }) => {
    await openChart(page);
    await draw(page, "horzray", [350, 330]);
    await page.locator("#dtLock").click();
    const said = page.locator("#toast");
    await page.keyboard.press("Delete"); await expect(said).toHaveText("This drawing is locked. Unlock it to delete it.");
    await page.evaluate(() => { document.getElementById("toast").textContent = ""; });
    await expect(page.locator("#dtDel")).toHaveAttribute("aria-disabled", "true");
    await page.locator("#dtDel").click({ force: true }); await expect(said).toHaveText("This drawing is locked. Unlock it to delete it.");
    expect((await list(page)).length).toBe(1);
    await shot(page, "locked");
    await page.locator("#dtLock").click(); await expect(page.locator("#dtDel")).not.toHaveAttribute("aria-disabled", "true");
    // the price: -5 and 0 give the one before back, a good one is taken with Enter
    const p0 = (await list(page))[0].points[0].p;
    await page.locator("#dtSet").click(); await page.locator('#dtDlg [data-tab="coords"]').click();
    for (const bad of ["-5", "0"]) { await page.locator("#dtc-0").fill(bad); await page.locator("#dtc-0").blur(); expect(+(await page.locator("#dtc-0").inputValue())).toBeCloseTo(p0, 5); }
    await page.locator("#dtc-0").fill("-5"); await page.keyboard.press("Enter"); await expect(page.locator("#dtDlg")).toBeVisible(); // refused: nothing to confirm
    await page.locator("#dtc-0").fill("0.0955"); await page.keyboard.press("Enter"); await expect(page.locator("#dtDlg")).toBeHidden();
    expect((await list(page))[0].points[0].p).toBe(0.0955);
  });

  for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]]) test(`a drawing's settings at ${w} px: every button whole inside the dialog, its close icon beside the title`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await openChart(page);
    await page.evaluate(() => { const b = ChartView.chart.bars, t = b[b.length - 60].time, p = b[b.length - 1].close; for (const tool of ["rect", "fib", "long", "horzray"]) ChartView.tools.setList(ChartView.tools.list.concat([{ id: tool, tool, points: [{ t, p }, { t: tool === "long" ? t : t + 9e6, p: p * 0.99 }, { t, p: p * 1.02 }, { t: t + 9e6, p }].slice(0, tool === "long" ? 4 : tool === "horzray" ? 1 : 2), template: null }])); });
    const whole = (dlg) => page.evaluate(async (sel) => {
      const d = document.querySelector(sel); await Promise.all(d.getAnimations().map((a) => a.finished.catch(() => 0))); // it slides in on a phone
      const r = d.getBoundingClientRect(), bad = [];
      const foot = [...d.querySelectorAll(".ind-foot .btn")], x = d.querySelector(".ind-head .icon-btn");
      for (const e of [...foot, x].filter(Boolean)) { const q = e.getBoundingClientRect(); if (q.left < r.left || q.right > r.right || q.top < r.top || q.bottom > Math.min(r.bottom, innerHeight) || q.height < 28) bad.push(`${e.textContent || "close"} ${JSON.stringify(q)} in ${JSON.stringify(r)}`); for (const y of [q.top + 2, q.bottom - 2]) { const at = document.elementFromPoint(q.left + q.width / 2, y); if (!at || !(at === e || e.contains(at))) bad.push(`${e.textContent || "close"} covered at ${y}`); } }
      if (new Set(foot.map((e) => Math.round(e.getBoundingClientRect().top))).size > 1) bad.push("the buttons stand on two lines");
      if (!x) return bad.concat("no close icon");
      const t = d.querySelector("h2").getBoundingClientRect(), c = x.getBoundingClientRect();
      if (Math.abs((t.top + t.bottom) / 2 - (c.top + c.bottom) / 2) > 4 || c.left < t.right) bad.push("the close icon is not on the title's line");
      for (let i = 1; i < foot.length; i++) if (foot[i].getBoundingClientRect().left - foot[i - 1].getBoundingClientRect().right < 8 && foot[i].getBoundingClientRect().top < foot[i - 1].getBoundingClientRect().bottom) bad.push("the buttons touch");
      const body = d.querySelector(".ind-body"); if (body.getBoundingClientRect().bottom > d.querySelector(".ind-foot").getBoundingClientRect().top + 0.5) bad.push("the fields run under the buttons");
      if (d.scrollHeight > d.clientHeight + 1) bad.push("the whole dialog scrolls");
      return bad;
    }, dlg);
    for (const id of ["rect", "fib", "long", "horzray"]) {
      await page.evaluate((i) => ChartView.tools.openSettings(ChartView.tools.list.find((d) => d.id === i)), id);
      const on = await page.evaluate(() => document.activeElement.id);
      for (const tab of ["style", "coords", "vis"]) { await page.locator(`#dtDlg [data-tab="${tab}"]`).click(); await page.waitForTimeout(220); expect(await whole("#dtDlg"), `${id} ${tab}`).toEqual([]); if (id === "rect" || id === "fib") await shot(page, `settings-${id}-${tab}-${w}`); }
      expect(on, "the focus is on the title when it opens").toBe("dtDlgTitle");
      await page.locator('#dtDlg [aria-label="Close"]').click(); await expect(page.locator("#dtDlg")).toBeHidden();
    }
    await page.evaluate(() => document.querySelector('#cvLegend .lg-row[data-lg="nexus"] [data-lg-act="gear"]').click()); await page.waitForTimeout(220);
    expect(await whole("#indDlg"), "the indicator's settings").toEqual([]); await shot(page, `indicator-${w}`);
    await page.locator('#indDlg [aria-label="Close"]').click(); await expect(page.locator("#indDlg")).toBeHidden();
    await page.evaluate(() => document.querySelector('#cvLegend .lg-row[data-lg="volume"] [data-lg-act="gear"]').click()); await page.waitForTimeout(220);
    expect(await whole("#indDlg"), "the volume's settings").toEqual([]);
  });

  test("each button of the settings dialogs has its icon and a verb", async ({ page }) => {
    await openChart(page); await draw(page, "rect", [300, 200], [500, 320]); await page.locator("#dtSet").click();
    const buttons = (id) => page.evaluate((x) => [...document.querySelectorAll(`${x} .ind-foot .btn`)].map((b) => { const i = b.querySelector("svg.ic use"), r = b.querySelector("svg.ic") && b.querySelector("svg.ic").getBoundingClientRect(); return [b.textContent.trim(), i && !!document.querySelector(i.getAttribute("href")), !!r && r.width >= 12]; }), id);
    const want = [["Reset", true, true], ["Cancel", true, true], ["Save", true, true]];
    expect(await buttons("#dtDlg")).toEqual(want); await page.locator("#dtDlgCancel").click();
    await page.evaluate(() => document.querySelector('#cvLegend .lg-row[data-lg="nexus"] [data-lg-act="gear"]').click()); expect(await buttons("#indDlg")).toEqual(want);
  });

  // 22 Dec 2026: the table was painted with the chart and its arrows stood still while the price moved
  test("the live Nexus table follows the price within seconds, both ways, with no request and nothing on the page moved", async ({ page, socket }) => {
    const MIN = 60000, TF = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN, "1w": 10080 * MIN, "1m": MIN }, open = Date.now() - (Date.now() % TF["15m"]);
    const base = Array.from({ length: 6000 }, (_, i) => { const t = open - (6000 - i) * TF["15m"], p = (k) => 100 + 2 * Math.sin(k / 9) + Math.sin(k / 40); return { t, o: p(i), c: p(i + 1) }; });
    const rows = (tf) => { const ms = TF[tf], by = new Map(); if (ms < TF["15m"]) { for (let i = 1000; i >= 1; i--) { const t = Date.now() - (Date.now() % ms) - i * ms; by.set(t, [t, 100, 100.3, 99.7, 100 + (i % 2 ? 0.1 : -0.1), 1]); } } else for (const b of base) { const t = tf === "1w" ? Math.floor((b.t - 4 * TF["1d"]) / ms) * ms + 4 * TF["1d"] : Math.floor(b.t / ms) * ms, c = by.get(t), h = Math.max(b.o, b.c) + 0.1, l = Math.min(b.o, b.c) - 0.1; if (!c) by.set(t, [t, b.o, h, l, b.c, 1]); else { c[2] = Math.max(c[2], h); c[3] = Math.min(c[3], l); c[4] = b.c; } } return [...by.values()]; };
    let asked = 0;
    await page.route(/\/api\/candles\?/, (route) => { asked++; const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), from = +u.searchParams.get("from"), to = +u.searchParams.get("to"); return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "BTC", tf, candles: TF[tf] ? rows(tf).filter((r) => r[0] >= from && r[0] <= to) : [], forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) }); });
    await page.goto("/chart/BTC/15m");
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.full === "BTC|15m" && document.querySelector("#cvTable").dataset.stage === "full");
    await expect.poll(() => socket.subscriptions.some((s) => s.channel === "ohlc" && s.symbol[0] === "BTC/USD")).toBe(true);
    const cells = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#cvTable tbody tr")].slice(0, 7).map((r) => [r.cells[0].textContent, [...r.cells].slice(1).map((c) => c.textContent)])));
    await page.evaluate(() => { window.__shift = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__shift += e.value; }).observe({ type: "layout-shift" }); window.__marks = new Set(); new MutationObserver(() => { const e = document.querySelector("#cvTable"); window.__marks.add(`${e.dataset.for}|${e.dataset.stage}|${e.getAttribute("aria-busy")}`); }).observe(document.querySelector("#cvTable"), { attributes: true, childList: true }); });
    const last = base.at(-1).c, push = (c) => socket.ohlc("BTC/USD", 15, { time: open, open: last, high: Math.max(last, c), low: Math.min(last, c), close: c, volume: 2 });
    const n = asked;
    push(130); await expect.poll(async () => { const c = await cells(); return ["1m", "5m", "15m", "1H", "4H"].map((k) => c[k][2]).join(""); }, { timeout: 5000 }).toBe("▲▲▲▲▲");
    expect((await cells())["15m"][0], "a close past the last high turns the structure").toBe("▲");
    push(70); await expect.poll(async () => { const c = await cells(); return ["1m", "5m", "15m", "1H", "4H"].map((k) => c[k][2]).join(""); }, { timeout: 5000 }).toBe("▼▼▼▼▼");
    expect((await cells())["15m"][0]).toBe("▼");
    expect((await page.evaluate(() => ChartView.contextAt())).nexusTable.rows.find((r) => r.tf === "15m").ema, "Claude reads the same table").toBe("down");
    expect(asked - n, "no request for a repaint").toBe(0);
    const [shift, marks] = await page.evaluate(() => [window.__shift, [...window.__marks]]);
    expect(shift).toBe(0); expect(marks.filter((m) => !m.startsWith("BTC|15m|live|full|")), "its full rows stay on the screen").toEqual([]);
  });

  // 22 Dec 2026: on M the replay's candle held days after its moment, and a step could throw
  const months = async (page) => page.route(/\/api\/candles\?.*tf=1M/, (route) => {
    const u = new URL(route.request().url()), from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to")), rows = [];
    for (let m = 0; m < 44; m++) { const t = Date.UTC(2023, m, 1), end = Date.UTC(2023, m + 1, 1); if (t >= from && end <= to) rows.push([t, 0.1, 0.12, 0.08, 0.1 + (m % 5) / 100, 5]); }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: u.searchParams.get("coin"), tf: "1M", candles: rows, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
  });
  const M = '#cvTfs [data-tf="1M"]', tfOf = (page) => page.evaluate(() => [ChartView.view.tf, ChartView.chart.state.tf]);

  test("the address /chart/BTC/1M opens the month, /1m the minute, and a reload keeps it", async ({ page, app }) => {
    await months(page);
    await page.goto(`${app.url}/chart/BTC/1M`);
    for (let i = 0; i < 2; i++) {
      await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "BTC|1M");
      await expect(page.locator(M)).toHaveAttribute("aria-selected", "true"); await expect(page.locator(M)).toBeVisible();
      expect(new URL(page.url()).pathname).toBe("/chart/BTC/1M"); await page.reload();
    }
    await page.goto(`${app.url}/chart/BTC/1m`);
    await expect.poll(() => page.evaluate(() => (typeof ChartView !== "undefined" ? ChartView.view.tf : ""))).toBe("1m");
  });

  test("a phone's live replay shows its clock and its speed", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openChart(page);
    await page.evaluate(() => { const c = ChartView.chart; c.replay.startAt(c.bars[c.bars.length - 60].time); });
    expect(await barFaults(page)).toEqual([]); await shot(page, "live-replay-390");
  });
});

test.describe("on a day of the playground", () => {
  test.use({ system: false });
  const DAY = "/chart/BTC/5m?play=1&d=gypic&t=60"; // 5 Mar 2024, 01:00 Berlin, as in day-playground.spec.js
  const SHIFT = Date.parse("2024-03-05T00:00Z") - Date.parse("2026-09-18T00:00Z"), KEY = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" }, MS = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 };
  test.beforeEach(async ({ page, app }) => {
    seedReadable(app, { BTC: ["2024-03-05"] });
    await page.route(/\/api\/candles\?/, (route) => {
      const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), key = KEY[tf], from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to"));
      const candles = key ? ALGO[key].map((b) => ({ ...b, time: b.time + SHIFT })).filter((b) => b.time >= from && b.time + MS[key] <= to).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume || 0]) : [];
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: u.searchParams.get("coin"), tf, candles, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
    });
  });
  const open = async (page, app) => { await page.goto(app.url + DAY); await expect(page.locator("#rpTime")).toHaveText("Tue 01:00"); await page.waitForTimeout(400); };
  const day = async (app) => (await (await fetch(`${app.url}/api/playground/drawings?coin=BTC&from=2024-03-04T23:00Z`)).json()).mine;

  test("a drawing's settings keep the hidden date hidden, and say it once it is shown", async ({ page, app }) => {
    await open(page, app);
    await draw(page, "rect", [300, 200], [420, 260]);
    const coords = async () => { await page.locator("#dtSet").click(); await page.locator('#dtDlg [data-tab="coords"]').click(); const t = await page.locator("#dtDlg").innerText(); await page.keyboard.press("Escape"); return t; };
    const hidden = await coords(); expect(hidden).not.toMatch(/20\d\d|\b(Jan|Feb|Mar|Apr)\b/); expect(hidden).toMatch(/(Mon|Tue) \d\d:\d\d/);
    await page.locator("#playDate").click(); expect(await coords()).toMatch(/Mar 2024/);
  });

  test("the copied replay link never says the hidden date", async ({ page, app }) => {
    await open(page, app);
    const b = await page.locator("#cvChart").boundingBox(); await page.mouse.click(b.x + 400, b.y + 300, { button: "right" });
    await page.locator('#cvCtx [data-ctx="link"]').click();
    await expect(page.locator("#toast")).toContainText("Replay link copied"); await expect(page.locator("#toast")).not.toContainText("Mar");
  });

  test("a drawing made while the server is away is kept with the day after the page was closed", async ({ page, app }) => {
    await open(page, app);
    await away(page);
    await draw(page, "horzray", [400, 250]); const id = (await list(page))[0].id;
    await page.waitForTimeout(900);
    await page.goto("about:blank"); expect(await day(app)).toEqual([]);
    await open(page, app); await loaded(page, 1);
    await expect.poll(async () => (await day(app)).map((d) => d.id)).toEqual([id]);
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("nexusUnsavedDrawings")).length)).toBe(0);
  });

  test("a playground day's drawing kept unsent and deleted elsewhere never comes back", async ({ page, app }) => {
    await open(page, app); await away(page);
    await draw(page, "horzray", [400, 250]); await draw(page, "horzray", [420, 300]); const [a, b] = (await list(page)).map((d) => d.id);
    await page.waitForTimeout(900); await page.goto("about:blank");
    await open(page, app); // the kept ones are sent, then a goes on this page
    await loaded(page, 2); await expect.poll(async () => (await day(app)).length).toBe(2);
    await page.evaluate((id) => { const T = ChartView.tools; T.setList(T.list.filter((d) => d.id !== id)); T.place("horzray", { t: T.list[0].points[0].t, p: T.list[0].points[0].p }); }, a);
    await expect.poll(async () => (await day(app)).map((d) => d.id).includes(a)).toBe(false);
    // an old change of a, kept in another browser since before the delete, arrives now
    const from = Date.parse("2024-03-04T23:00Z");
    const r = await fetch(`${app.url}/api/playground/drawings`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ coin: "BTC", from: "2024-03-04T23:00Z", put: [{ id: a, tool: "horzray", points: [{ t: from, p: 1 }], style: {} }], drop: [], ages: { [a]: 3600000 } }) });
    expect(r.status, await r.text()).toBe(200); expect((await day(app)).map((d) => d.id)).not.toContain(a); expect((await day(app)).map((d) => d.id)).toContain(b);
  });

  // the clock came up to two seconds after the candles when the desk was busy: its candles in, the bar must say the moment
  test("the clock has its value in the frame the chart shows, the desk slow and quick", async ({ page, app }) => {
    await page.addInitScript(() => { window.__blank = []; const look = () => { try { const c = ChartView.chart, t = document.getElementById("rpTime"); if (c && c.series.data().length && !(t.getClientRects().length && t.textContent)) window.__blank.push(Math.round(performance.now())); } catch (e) { /* not there yet */ } requestAnimationFrame(look); }; requestAnimationFrame(look); });
    for (const slow of [0, 700]) {
      if (slow) await page.route(/\/api\/(playground|settings|status|alerts|drawings|market)/, async (route) => { await new Promise((ok) => setTimeout(ok, slow)); await route.fallback().catch(() => {}); });
      for (let i = 0; i < 4; i++) { await page.goto("about:blank"); await page.goto(app.url + DAY); await expect(page.locator("#rpTime")).toHaveText("Tue 01:00"); await page.waitForTimeout(900); expect(await page.evaluate(() => window.__blank), `load ${i + 1}`).toEqual([]); }
    }
  });

  for (const w of [390, 480, 560, 650, 700, 1024, 1440]) test(`the replay bar at ${w} px shows the clock and the speed, the date hidden and shown`, async ({ page, app }) => {
    await page.setViewportSize({ width: w, height: w < 700 ? 844 : 800 });
    await open(page, app);
    expect(await barFaults(page)).toEqual([]); await shot(page, `play-${w}`);
    await page.locator("#playDate").click(); await expect(page.locator("#rpTime")).toContainText("2024");
    expect(await barFaults(page)).toEqual([]); await shot(page, `play-date-${w}`);
  });
});

test.describe("a lab day in two tabs", () => {
  test.beforeEach(chartStart);
  const M5 = 300000, CUT = ASOF - (ASOF % M5) - 4 * 3600000, iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";

  test("each keeps the other's drawings, and a deleted one stays deleted", async ({ page, app, context }) => {
    const DAY0 = CUT - 4 * 3600000, END = CUT + 3 * 3600000 - 60000, url = `/chart/ALGO/5m?at=${iso(CUT)}&from=${iso(DAY0)}&cut=${iso(END + 50 * 60000)}&end=${iso(END)}&lab=5.1-batch1-t&n=1`;
    fs.mkdirSync(`${app.dir}/lab/sheets`, { recursive: true });
    fs.writeFileSync(`${app.dir}/lab/sheets/5.1-batch1-t.json`, JSON.stringify({ examples: [{ id: "london-b1-1", n: 1, setup: "london", setupName: "London Sweep", coin: "ALGO", date: "2026-09-19", tick: 0.0001, dayStart: DAY0, dayEnd: END + 60000, asiaFrom: DAY0 + 3600000, asiaFromBerlin: "02:00", touchAt: CUT, side: "low" }] }));
    const go = async (p) => { await p.goto(url); await p.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on && window.NexusLab && ChartView.tools); };
    const held = () => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^nexusLab:.*:drawings$/.test(x)); return k ? JSON.parse(localStorage.getItem(k)).map((d) => d.id) : []; });
    await go(page); await draw(page, "horzray", [350, 200]); const [a] = (await list(page)).map((d) => d.id);
    const two = await context.newPage(); await installKraken(two); await installSocket(two); await go(two); await loaded(two, 1);
    await page.evaluate(() => ChartView.tools.clear()); await expect.poll(held).toEqual([]); // deleted in the first tab
    await draw(two, "horzray", [380, 260]); const b = (await list(two)).map((d) => d.id).find((id) => id !== a);
    await expect.poll(held).toEqual([b]); // the second tab still showed a, and never wrote it back
    await draw(page, "horzray", [420, 300]); await expect.poll(async () => (await held()).length).toBe(2); expect(await held()).toContain(b);
  });
});

// ---- the second black box test of 22 Dec 2026 (a fresh agent that never read the code)
test.describe("the second black box test", () => {
  test.beforeEach(chartStart);
  const replayAt = async (page, back = 60) => { await page.evaluate((n) => { const c = ChartView.chart; c.replay.startAt(c.bars[c.bars.length - n].time); }, back); await page.waitForFunction(() => ChartView.chart.replay.on); };

  test("Escape on the right click menu shuts the menu only, the replay goes on, wherever the focus is", async ({ page }) => {
    await openChart(page); await replayAt(page);
    const b = await page.locator("#cvChart").boundingBox(), moment = await page.evaluate(() => ChartView.chart.moment());
    for (const lost of [false, true]) {
      await page.mouse.click(b.x + 400, b.y + 300, { button: "right" }); await expect(page.locator("#cvCtx")).toBeVisible();
      if (lost) await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press("Escape");
      await expect(page.locator("#cvCtx")).toBeHidden();
      expect(await page.evaluate(() => [ChartView.chart.replay.on, ChartView.chart.moment()])).toEqual([true, moment]);
    }
    await page.keyboard.press("Escape"); expect(await page.evaluate(() => ChartView.chart.replay.on)).toBe(false); // the next one ends it
  });

  test("Space right after a click on Fullscreen plays, and the chart stays fullscreen", async ({ page }) => {
    await openChart(page); await replayAt(page);
    const st = () => page.evaluate(() => [!!document.fullscreenElement, ChartView.chart.replay.state().playing]);
    await page.locator("#cvFull").click(); await expect.poll(async () => (await st())[0]).toBe(true); await page.waitForTimeout(200);
    await page.keyboard.press("Space"); await page.waitForTimeout(300); expect(await st()).toEqual([true, true]);
    await page.keyboard.press("Space"); await page.waitForTimeout(300); expect(await st()).toEqual([true, false]);
    // the chart's other keys too, and Shift+Right
    const m = await page.evaluate(() => ChartView.chart.moment()); await page.keyboard.press("Shift+ArrowRight"); expect(await page.evaluate(() => ChartView.chart.moment())).toBeGreaterThan(m);
  });

  test("two live tabs on one coin: each takes over the other's changes, and a deleted drawing never comes back", async ({ page, app, context }) => {
    await openChart(page); await draw(page, "rect", [300, 200], [420, 260]); await draw(page, "horzray", [350, 330]);
    const [r, h] = (await list(page)).map((d) => d.id); await expect.poll(async () => (await kept(app)).length).toBe(2);
    const two = await context.newPage(); await two.addInitScript(() => localStorage.setItem("nexusRail", "mini")); await installKraken(two); await installSocket(two); await openChart(two); await loaded(two, 2);
    // deleted in the first: gone in the second by itself, with no reload
    await page.evaluate((id) => { const T = ChartView.tools; T.setList(T.list.filter((d) => d.id !== id)); T.place("horzray", T.list[0].points[0]); T.undo(); }, r);
    await expect.poll(async () => (await kept(app)).map((d) => d.id)).toEqual([h]);
    await expect.poll(async () => (await list(two)).map((d) => d.id), { timeout: 8000 }).toEqual([h]);
    // a new one and a new colour come over too, and the drawing in his hand stays in his hand
    const n = await page.evaluate(() => { const T = ChartView.tools, d = T.list[0]; T.select("cursor"); d.style.color = "rgba(1, 2, 3, 1)"; T.place("horzray", { t: d.points[0].t, p: d.points[0].p * 0.998 }); return T.list.at(-1).id; });
    await expect.poll(async () => (await list(two)).map((d) => [d.id, d.style.color === "rgba(1, 2, 3, 1)"]), { timeout: 8000 }).toEqual([[h, true], [n, expect.any(Boolean)]]);
    // the ghost: the second tab hears nothing for a moment, and moves the drawing the first one just deleted
    await two.evaluate(() => { const f = window.fetch; window.fetch = (u, o) => (/\/api\/drawings\?/.test(String(u)) ? Promise.reject(new TypeError("Failed to fetch")) : f.call(window, u, o)); });
    await page.evaluate((id) => { const T = ChartView.tools; T.setList(T.list.filter((d) => d.id !== id)); T.place("horzray", T.list[0].points[0]); T.undo(); }, h);
    await expect.poll(async () => (await kept(app)).map((d) => d.id)).toEqual([n]);
    const at = await two.evaluate((id) => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.id === id), q = document.getElementById("cvChart").getBoundingClientRect(); return { x: q.left + c.xOf(d.points[0].t) + 60, y: q.top + c.series.priceToCoordinate(d.points[0].p) }; }, h);
    await two.mouse.click(at.x, at.y); expect(await two.evaluate(() => ChartView.tools.selected.id)).toBe(h);
    await two.keyboard.press("ArrowRight");
    await expect.poll(async () => (await list(two)).map((d) => d.id), { timeout: 5000 }).toEqual([n]);
    await two.waitForTimeout(700); expect((await kept(app)).map((d) => d.id)).toEqual([n]);
    // an undo in that tab moves nothing back either
    await two.keyboard.press("Control+z"); await two.waitForTimeout(800); expect((await kept(app)).map((d) => d.id)).toEqual([n]); expect((await list(two)).map((d) => d.id)).toEqual([n]);
  });

  test("a drawing pasted on another coin lands in view at the mouse, its shape kept in pixels, its id and its style its own", async ({ page }) => {
    await fakeCoins(page); await openChart(page);
    const px = () => page.evaluate(() => ChartView.tools.list.at(-1).points.map((q) => [ChartView.chart.xAt(q.t), ChartView.chart.series.priceToCoordinate(q.p)]));
    const b = await page.locator("#cvChart").boundingBox(), w = await page.evaluate(() => ChartView.chart.chart.timeScale().options().barSpacing);
    const centre = (P) => [(Math.min(...P.map((q) => q[0])) + Math.max(...P.map((q) => q[0]))) / 2, (Math.min(...P.map((q) => q[1])) + Math.max(...P.map((q) => q[1]))) / 2];
    for (const [tool, pts] of [["rect", [[300, 200], [420, 260]]], ["long", [[600, 250]]], ["fib", [[320, 180], [440, 300]]]]) {
      await show(page, "ALGO", "15m"); await page.evaluate(() => ChartView.tools.clear()); await draw(page, tool, ...pts);
      const from = await px(), src = (await list(page)).at(-1); await page.keyboard.press("Control+c");
      for (const mouse of [[520, 280], null]) {
        await show(page, "BONK", "15m"); await page.evaluate(() => { ChartView.tools.clear(); ChartView.tools.select("cursor"); });
        if (mouse) await page.mouse.move(b.x + mouse[0], b.y + mouse[1], { steps: 3 }); else await page.mouse.move(b.x + 200, b.y - 40); // off the chart: its middle
        await page.keyboard.press("Control+v");
        const l = await list(page), P = await px(), c = centre(P); expect(l, tool).toHaveLength(1);
        expect(l[0].id).not.toBe(src.id); expect(l[0].style).toEqual(src.style);
        for (const q of P) { expect(q[0], tool).toBeGreaterThan(0); expect(q[0]).toBeLessThan(b.width); expect(q[1]).toBeGreaterThan(0); expect(q[1]).toBeLessThan(b.height); }
        for (const q of l[0].points) { expect(q.p).toBeGreaterThan(1e-5); expect(q.p).toBeLessThan(4e-5); }
        for (let i = 1; i < P.length; i++) { expect(Math.abs(P[i][0] - P[0][0] - (from[i][0] - from[0][0])), `${tool} width`).toBeLessThan(w * 1.5); expect(Math.abs(P[i][1] - P[0][1] - (from[i][1] - from[0][1])), `${tool} height`).toBeLessThan(2); }
        if (mouse) { expect(Math.abs(c[0] - mouse[0]), tool).toBeLessThan(w * 2); expect(Math.abs(c[1] - mouse[1]), tool).toBeLessThan(6); }
      }
    }
  });

  test("a copy pasted once the chart has scrolled far from it lands in view", async ({ page }) => {
    await openChart(page); await draw(page, "rect", [300, 200], [420, 260]); await page.keyboard.press("Control+c");
    await page.evaluate(() => { const ts = ChartView.chart.chart.timeScale(), r = ts.getVisibleLogicalRange(); ts.setVisibleLogicalRange({ from: r.from - 400, to: r.to - 400 }); }); await page.waitForTimeout(400);
    await page.keyboard.press("Control+v");
    const x = await page.evaluate(() => ChartView.tools.list.at(-1).points.map((q) => ChartView.chart.xAt(q.t))), w = (await page.locator("#cvChart").boundingBox()).width;
    for (const q of x) { expect(q).toBeGreaterThan(0); expect(q).toBeLessThan(w); }
  });

  test("a range button shows the range it names, on every timeframe and in a replay, and is lit only while it does", async ({ page }) => {
    await fakeCoins(page); await openChart(page);
    const DAY = 86400000, year = (t) => Date.parse(`${new Date(t).getUTCFullYear()}-01-01T00:00Z`) - 3600000;
    const seen = () => page.evaluate(() => { const c = ChartView.chart, r = c.chart.timeScale().getVisibleLogicalRange(), b = c.bars, i = (x) => c.timeOf(c.chart.timeScale().logicalToCoordinate(x)); const L = [...document.querySelectorAll("#cvRanges button")].filter((x) => x.getAttribute("aria-selected") === "true").map((x) => x.dataset.range); return { from: i(Math.ceil(r.from)), last: b.at(-1).time, inView: c.xOf(b.at(-1).time) < c.chart.timeScale().width(), first: b[0].time, tf: c.state.tf, view: ChartView.view.tf, lit: L, on: c.replay.on, moment: c.moment() }; });
    const settled = () => page.waitForFunction(() => { const c = ChartView.chart; return (c.replay.on || c.state.full === `${c.coin}|${ChartView.view.tf}`) && c.state.ready === `${c.coin}|${ChartView.view.tf}`; });
    for (const tf of ["1h", "15m", "1w"]) for (const [r, days] of [["1", 1], ["5", 5], ["30", 30], ["91", 91], ["182", 182], ["ytd", 0], ["365", 365]]) {
      await show(page, "BONK", tf); await page.locator(`#cvRanges [data-range="${r}"]`).click(); await page.waitForTimeout(100); await settled(); await page.waitForTimeout(350);
      const s = await seen(), want = r === "ytd" ? s.last - year(s.last) : days * DAY, what = `${r} from ${tf}, on ${s.tf}`;
      expect(s.lit, what).toEqual([r]); expect(s.inView, what).toBe(true); expect(s.view).toBe(s.tf);
      expect(Math.abs(s.last - s.from - want) / want, `${what}: ${(s.last - s.from) / DAY} days`).toBeLessThan(0.06);
    }
    // lit only while it shows: a zoom, another timeframe
    await show(page, "BONK", "1h"); await page.locator('#cvRanges [data-range="30"]').click(); await page.waitForTimeout(400); expect((await seen()).lit).toEqual(["30"]);
    await page.locator("#cvChart").focus(); for (let i = 0; i < 4; i++) await page.keyboard.press("+"); await expect.poll(async () => (await seen()).lit).toEqual([]);
    await page.locator('#cvRanges [data-range="30"]').click(); await expect.poll(async () => (await seen()).lit).toEqual(["30"]);
    await show(page, "BONK", "5m"); await expect.poll(async () => (await seen()).lit).toEqual([]);
    // a coin listed three weeks ago: a year is all it has
    await show(page, "ZRO", "1h"); await page.locator('#cvRanges [data-range="365"]').click(); await page.waitForTimeout(100); await settled(); await page.waitForTimeout(350);
    let s = await seen(); expect(Math.abs(s.from - s.first)).toBeLessThanOrEqual(DAY); expect(s.first).toBeLessThan(ASOF - 18 * DAY); expect(s.lit).toEqual(["365"]);
    // in a replay the range ends at its moment
    await show(page, "BONK", "1h"); await replayAt(page, 300); const m = (await seen()).moment;
    await page.locator('#cvRanges [data-range="182"]').click(); await page.waitForTimeout(100); await settled(); await page.waitForTimeout(500);
    s = await seen(); expect(s.on).toBe(true); expect(s.moment).toBe(m); expect(s.last).toBeLessThanOrEqual(m); expect(Math.abs((s.last - s.from) / DAY - 182)).toBeLessThan(11); expect(s.lit).toEqual(["182"]);
  });

  test("All shows the coin from its first candle", async ({ page }) => {
    await fakeCoins(page); await openChart(page); await show(page, "ZRO", "15m");
    await page.locator('#cvRanges [data-range="all"]').click(); await page.waitForTimeout(1200);
    const s = await page.evaluate(() => { const c = ChartView.chart, b = c.bars; return { first: b[0].time, x: c.xOf(b[0].time), last: c.xOf(b.at(-1).time), w: c.chart.timeScale().width(), lit: document.querySelector('#cvRanges [data-range="all"]').getAttribute("aria-selected") }; });
    expect(s.first).toBeLessThan(ASOF - 18 * 86400000); expect(s.x).toBeGreaterThan(-2); expect(s.x).toBeLessThan(60); expect(s.last).toBeLessThan(s.w); expect(s.lit).toBe("true");
  });

  test("Coordinates refuse a price that cannot be, and read a comma as the decimal sign", async ({ page }) => {
    await openChart(page); await draw(page, "horzray", [350, 330]);
    const p0 = (await list(page))[0].points[0].p, open = async () => { await page.locator("#dtSet").click(); await page.locator('#dtDlg [data-tab="coords"]').click(); };
    await open();
    for (const bad of ["1e30", "500", "abc", "1,2,3"]) {
      await page.evaluate(() => { document.getElementById("toast").textContent = ""; });
      await page.locator("#dtc-0").fill(bad); await page.locator("#dtc-0").blur();
      expect(+(await page.locator("#dtc-0").inputValue()), bad).toBeCloseTo(p0, 5); await expect(page.locator("#toast"), bad).toHaveText(/The one before is back\.$/);
    }
    await page.locator("#dtc-0").fill("0,0955"); await page.locator("#dtDlgOk").click(); expect((await list(page))[0].points[0].p).toBe(0.0955);
    await open(); await page.locator("#dtc-0").fill("0.0966"); await page.keyboard.press("Enter"); expect((await list(page))[0].points[0].p).toBe(0.0966);
    expect(await page.evaluate(() => ["85000,5", "85.000,5", "85,000.5", "85,000", "85 000,5", "1.5", "-5", "x", "", "0,382"].map((s) => DrawTools.numberOf(s)))).toEqual([85000.5, 85000.5, 85000.5, 85, 85000.5, 1.5, -5, NaN, NaN, 0.382]);
    // a level of a fib reads the same way
    await draw(page, "fib", [400, 200], [520, 300]); await page.locator("#dtSet").click(); await page.locator("#dtl-1").fill("0,382"); await page.locator("#dtDlgOk").click();
    expect((await list(page))[1].style.levels[1].coeff).toBe(0.382);
  });

  test("the picture's file is named after Berlin's clock", async ({ page }) => {
    await openChart(page);
    const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#cvShot").click().then(() => page.locator('#cvShotMenu [data-ctx="save"]').click())]);
    expect(file.suggestedFilename()).toMatch(/^nexus-ALGO-15m-2026-09-19-10-3\d\.png$/); // 08:31 UTC is 10:31 in Berlin
  });

  test("Escape in a drawing's Text puts the words back and leaves the field, and Space plays again", async ({ page }) => {
    await openChart(page); await replayAt(page);
    await draw(page, "rect", [300, 200], [420, 260]); await page.locator("#dtText").fill("supply"); await page.keyboard.press("Enter");
    expect((await list(page))[0].style.text).toBe("supply");
    await page.locator("#dtText").fill("supply 1H"); await page.keyboard.press("Escape");
    expect((await list(page))[0].style.text).toBe("supply"); await expect(page.locator("#dtText")).toHaveValue("supply"); await expect(page.locator("#dtText")).not.toBeFocused();
    expect(await page.evaluate(() => [ChartView.chart.replay.on, !!ChartView.tools.selected])).toEqual([true, true]); // one thing at a time
    await page.keyboard.press("Space"); expect(await page.evaluate(() => ChartView.chart.replay.state().playing)).toBe(true);
    await page.keyboard.press("Space");
  });

  for (const w of [1440, 1024, 390]) test(`a message never lies on the replay bar at ${w} px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: w < 700 ? 844 : 800 }); await openChart(page); await replayAt(page);
    await page.evaluate(() => toast("The picture is in your downloads.")); await expect(page.locator("#toast")).toBeVisible();
    const gap = await page.evaluate(() => { const t = document.getElementById("toast").getBoundingClientRect(), b = document.getElementById("cvReplayBar").getBoundingClientRect(); return { above: Math.max(b.top - t.bottom, t.top - b.bottom), top: t.top, left: t.left, right: innerWidth - t.right }; });
    expect(gap.above).toBeGreaterThanOrEqual(8); expect(gap.top).toBeGreaterThan(0); expect(gap.left).toBeGreaterThanOrEqual(8); expect(gap.right).toBeGreaterThanOrEqual(8); await shot(page, `toast-${w}`);
  });

  test("Up and Down move a selected drawing by a step he can see, whatever the coin's price", async ({ page }) => {
    await fakeCoins(page); await openChart(page);
    for (const coin of ["GOLD", "PEPE", "ALGO"]) {
      await show(page, coin, "15m"); await page.evaluate(() => { const c = ChartView.chart, T = ChartView.tools; T.clear(); T.place("horzray", { t: c.bars.at(-10).time, p: c.bars.at(-10).close }); });
      const y = () => page.evaluate(() => ChartView.chart.series.priceToCoordinate(ChartView.tools.list[0].points[0].p)), y0 = await y();
      await page.keyboard.press("ArrowUp"); const y1 = await y(); expect(y0 - y1, coin).toBeGreaterThan(0.9); expect(y0 - y1, coin).toBeLessThan(6);
      await page.keyboard.press("Shift+ArrowDown"); const y2 = await y(); expect((y2 - y1) / (y0 - y1), coin).toBeCloseTo(10, 0);
    }
  });

  test("in a replay the header shows the replay's own last close and none of today's numbers, and the watchlist says its prices are today's", async ({ page, socket }) => {
    await openChart(page);
    await expect.poll(() => socket.subscriptions.some((s) => s.channel === "ticker")).toBe(true);
    const tick = (last) => socket.emit({ channel: "ticker", type: "update", data: [{ symbol: "ALGO/USD", last, change_pct: 3.21, high: 0.2, low: 0.1, volume: 1000, vwap: last }] }); tick(0.1777);
    await expect(page.locator("#mkLast")).toHaveText("0.17770"); await expect(page.locator("#wlNow")).toBeHidden();
    const height = () => page.evaluate(() => [document.getElementById("cvStrip").getBoundingClientRect().height, document.getElementById("cvWrap").getBoundingClientRect().top]), h0 = await height();
    await replayAt(page); const close = () => page.evaluate(() => ChartView.chart.bars.at(-1).close.toFixed(5));
    await expect(page.locator("#mkLast")).toHaveText(await close());
    tick(0.1888); await page.waitForTimeout(150);
    await expect(page.locator("#mkLast")).toHaveText(await close());
    for (const id of ["#mkChange", "#mkHigh", "#mkLow", "#mkVol"]) await expect(page.locator(id)).toHaveText("");
    await page.locator("#rpStep").click(); await expect(page.locator("#mkLast")).toHaveText(await close());
    await expect(page.locator("#wlNow")).toBeVisible(); await expect(page.locator("#wlNow")).toHaveText("Live prices, not the replay's"); expect(await height()).toEqual(h0); await shot(page, "replay-header");
    await page.keyboard.press("Escape"); await expect(page.locator("#mkLast")).toHaveText("0.18880"); await expect(page.locator("#mkChange")).toHaveText("+3.21%"); await expect(page.locator("#wlNow")).toBeHidden();
  });
});
