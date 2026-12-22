// The Chart's controls as a stranger's hand found them (the black box test of 22 Dec 2026): a drawing made while the server is
// away is kept, the picture holds the drawings and its name, Space only plays and pauses, the hidden date stays hidden in a
// drawing's settings, the settings show their buttons whole, the chart's own keys move the chart, a phone shows the replay's
// clock and speed, a pasted copy stands beside its original, Escape lets go of one thing at a time.
// Run one file at a time: PW_CHANNEL=chrome npx playwright test cockpit/e2e/chart-controls.spec.js
const fs = require("fs");
const { test, expect, seedReadable, ALGO } = require("./fixtures");
const { chartStart, openChart } = require("./chart-helpers");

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

  test("the picture holds the drawings, and names the coin and the timeframe", async ({ page }) => {
    await openChart(page);
    await draw(page, "rect", [300, 200], [500, 320]);
    await page.evaluate(() => { const d = ChartView.tools.list[0]; d.style.fill = "rgba(255, 0, 255, 1)"; ChartView.tools.setList(ChartView.tools.list); });
    const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#cvShot").click()]);
    const png = fs.readFileSync(await file.path());
    if (SHOTS) fs.writeFileSync(`${SHOTS}/picture.png`, png);
    const seen = await page.evaluate(async (b64) => {
      const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode();
      const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
      const host = document.getElementById("cvChart"), k = im.width / host.clientWidth, d = x.getImageData(0, 0, im.width, im.height).data;
      let pink = 0, words = 0; const band = im.height - Math.round(host.clientHeight * k);
      for (let i = 0; i < d.length; i += 4) { if (d[i] > 240 && d[i + 1] < 40 && d[i + 2] > 240) pink++; if (Math.floor(i / 4 / im.width) < band && d[i] < 120) words++; }
      return { pink: pink / k / k, band: band / k, words: words / k / k };
    }, png.toString("base64"));
    expect(seen.pink).toBeGreaterThan(5000); // the rectangle of 200 by 120
    expect(file.suggestedFilename()).toMatch(/^nexus-ALGO-15m-/);
    expect(seen.band).toBeGreaterThanOrEqual(28); // a line of its own above the candles, never over them
    expect(seen.words).toBeGreaterThan(100); // with words on it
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
    const whole = (dlg) => page.evaluate((sel) => {
      const d = document.querySelector(sel), r = d.getBoundingClientRect(), bad = [];
      const foot = [...d.querySelectorAll(".ind-foot .btn")], x = d.querySelector(".ind-head .icon-btn");
      for (const e of [...foot, x].filter(Boolean)) { const q = e.getBoundingClientRect(); if (q.left < r.left || q.right > r.right || q.top < r.top || q.bottom > Math.min(r.bottom, innerHeight) || q.height < 28) bad.push(`${e.textContent || "close"} ${JSON.stringify(q)} in ${JSON.stringify(r)}`); for (const y of [q.top + 2, q.bottom - 2]) { const at = document.elementFromPoint(q.left + q.width / 2, y); if (!at || !(at === e || e.contains(at))) bad.push(`${e.textContent || "close"} covered at ${y}`); } }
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

  test("a live chart's Replay never offers the month: not its control, not a key, not an address, and from M it starts on the daily chart", async ({ page, app }) => {
    await months(page); await openChart(page);
    await page.locator(M).click(); await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|1M");
    await page.locator("#cvReplay").click();
    await expect(page.locator(M)).toBeHidden(); expect(await tfOf(page)).toEqual(["1d", "1d"]);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|1d");
    const x = await page.evaluate(() => { const c = ChartView.chart; return c.xOf(c.bars[c.bars.length - 8].time); }), b = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(b.x + x, b.y + 300);
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.on)).toBe(true);
    // the arrows of the timeframes go round without it, and the control does not come up while a switch loads
    await page.evaluate(() => { window.__seen = 0; new MutationObserver(() => { if (!document.querySelector('#cvTfs [data-tf="1M"]').hidden) window.__seen++; }).observe(document.getElementById("cvTfs"), { subtree: true, attributes: true }); });
    await page.locator('#cvTfs [data-tf="1d"]').focus();
    const went = []; for (let i = 0; i < 8; i++) { await page.keyboard.press("ArrowLeft"); went.push((await tfOf(page))[0]); await page.waitForTimeout(60); }
    expect(went).not.toContain("1M"); expect(went).toContain("1w");
    await page.locator(M).evaluate((e) => e.click()); expect((await tfOf(page))[0]).not.toBe("1M");
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.on)).toBe(true);
    expect(await page.evaluate(() => window.__seen)).toBe(0);
    await page.locator("#rpExit").click(); await expect(page.locator(M)).toBeVisible(); // out of the replay it is back
    await page.goto(`${app.url}/chart/ALGO/1M?at=2026-09-17T10:00Z`);
    await expect(page.locator("#cvReplayBar")).toBeVisible(); expect(await tfOf(page)).toEqual(["1d", "1d"]); await expect(page.locator(M)).toBeHidden();
    expect(new URL(page.url()).pathname).toBe("/chart/ALGO/1d");
  });

  test("a phone's live replay shows its clock and its speed", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openChart(page);
    await page.evaluate(() => { const c = ChartView.chart; c.replay.startAt(c.bars[c.bars.length - 60].time); });
    expect(await barFaults(page)).toEqual([]); await shot(page, "live-replay-390");
  });
});

// the replay bar: the clock and the speed on the screen, every control whole, none touching, none over the chart
const barFaults = (page) => page.evaluate(() => {
  const bar = document.getElementById("cvReplayBar"), R = bar.getBoundingClientRect(), bad = [], seen = [...bar.children].filter((e) => !e.matches(".sr, .play-sep") && e.getClientRects().length);
  for (const id of ["rpTime", "rpSpeed"]) if (!seen.some((e) => e.id === id)) bad.push(`${id} does not show`);
  const box = seen.map((e) => [e.id, e.getBoundingClientRect()]);
  for (const [id, q] of box) if (q.left < R.left + 4 || q.right > R.right - 4 || q.top < R.top + 4 || q.bottom > Math.min(R.bottom, innerHeight) - 4) bad.push(`${id} at the edge or cut`);
  for (let i = 0; i < box.length; i++) for (let k = i + 1; k < box.length; k++) { const a = box[i][1], b = box[k][1]; if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) bad.push(`${box[i][0]} lies on ${box[k][0]}`); }
  const t = document.getElementById("rpTime"); if (t.scrollWidth > t.clientWidth + 1) bad.push("the clock is cut"); if (t.getBoundingClientRect().height > 40) bad.push("the clock breaks over two lines");
  if (document.getElementById("cvChart").getBoundingClientRect().bottom > R.top + 1) bad.push("the bar lies on the chart");
  return bad;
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

  test("a day of the playground never offers the month: its address opens the daily chart", async ({ page, app }) => {
    await page.goto(app.url + DAY.replace("/5m", "/1M"));
    await expect(page.locator("#rpTime")).toHaveText("Tue 01:00");
    const M = page.locator('#cvTfs [data-tf="1M"]');
    await expect(M).toBeHidden(); expect(await page.evaluate(() => ChartView.view.tf)).toBe("1d");
    await page.locator('#cvTfs [data-tf="1d"]').focus(); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight");
    expect(await page.evaluate(() => ChartView.view.tf)).toBe("1m"); await expect(M).toBeHidden();
    await M.evaluate((e) => e.click()); expect(await page.evaluate(() => ChartView.view.tf)).toBe("1m");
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

  for (const w of [390, 480, 560, 650, 700, 1024, 1440]) test(`the replay bar at ${w} px shows the clock and the speed, the date hidden and shown`, async ({ page, app }) => {
    await page.setViewportSize({ width: w, height: w < 700 ? 844 : 800 });
    await open(page, app);
    expect(await barFaults(page)).toEqual([]); await shot(page, `play-${w}`);
    await page.locator("#playDate").click(); await expect(page.locator("#rpTime")).toContainText("2024");
    expect(await barFaults(page)).toEqual([]); await shot(page, `play-date-${w}`);
  });
});
