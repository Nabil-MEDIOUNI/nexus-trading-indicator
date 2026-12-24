// What the black box pass of 22 Dec 2026 found on the chart, each fault held by a test: the replay's keys against a drawing in
// hand, a price of later in what Claude is shown, labels left at the screen's edge, the Nexus table over the candles and in a
// picture, two fingers on a phone, a position of days, a long undo, a time cut at a picture's edge, a flat position, a drag
// beside the candles, a deleted run's letter free again, a long menu, a point with the magnet off, Claude's drawings on every chart, the
// drawing rail in a low window, candles that do not load, and the figures at the top of a phone.
// Run one file at a time: PW_CHANNEL=chrome npx playwright test cockpit/e2e/chart-black-box.spec.js
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const { test, expect, ALGO, ASOF } = require("./fixtures");
const { chartStart, openChart } = require("./chart-helpers");

const SHOTS = process.env.NEXUS_SHOTS || "", shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); }; // looks kept there, to be judged by eye
const list = (page) => page.evaluate(() => ChartView.tools.list.map((d) => JSON.parse(JSON.stringify(d))));
const moment = (page) => page.evaluate(() => ChartView.chart.moment());
const barAt = (page, back) => page.evaluate((back) => ({ ...ChartView.chart.bars.at(-back) }), back);
const xy = (page, back, y = 250) => page.evaluate(([back, y]) => { const c = ChartView.chart, r = document.getElementById("cvChart").getBoundingClientRect(); return [r.left + c.xOf(c.bars.at(-back).time), r.top + y]; }, [back, y]);
const drag = async (page, a, b) => { await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b, { steps: 6 }); await page.mouse.up(); };
const mark = async (page, a, b) => { await page.evaluate(() => ChartView.tools.select("select")); await drag(page, await xy(page, a), await xy(page, b)); };
// the chart takes its place a moment after a replay starts: a drag measured before that would begin on another candle
const still = (page) => page.evaluate(async () => { const at = () => JSON.stringify(ChartView.chart.chart.timeScale().getVisibleLogicalRange()); let was = "", n = 0; while (n < 8) { await new Promise(requestAnimationFrame); const now = at(); n = now === was ? n + 1 : 0; was = now; } });
const replayAt = async (page, back) => { await page.evaluate((back) => ChartView.chart.replay.startAt(ChartView.chart.bars.at(-back).time), back); await still(page); };
const view = (page, from, to) => page.evaluate(([from, to]) => { const n = ChartView.chart.bars.length; ChartView.chart.chart.timeScale().setVisibleLogicalRange({ from: n - from, to: n - to }); return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); }, [from, to]);
const place = (page, ds) => page.evaluate((ds) => ChartView.tools.setList(ds.map((d) => ({ template: null, ...d, style: { ...(DrawTools.DEFAULTS[d.tool] || {}), ...d.style } }))), ds);
const labels = (page) => page.evaluate(() => ChartView.tools.lookOf(ChartView.tools.list[0]).labels);
const stateOf = async (page) => ((await labels(page)).find((l) => l.kind === "state") || {}).text || "";
// a picture as it would be pasted, read back pixel by pixel in the page
const picture = async (page, i = null, name = "") => {
  const b64 = await page.evaluate(async (i) => { const p = await ChartShare.make(i == null ? null : ChartView.tools.list[i]); return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.readAsDataURL(p.blob); }); }, i);
  if (SHOTS && name) fs.writeFileSync(`${SHOTS}/${name}.png`, Buffer.from(b64, "base64")); return b64;
};
const tool = (app, ...args) => execFileSync("python", [path.join(__dirname, "..", "tools", "playground.py"), ...args], { env: { ...process.env, NEXUS_JOURNAL_DIR: app.dir, PYTHONIOENCODING: "utf-8" }, encoding: "utf-8", windowsHide: true }).replace(/\r/g, "");

test.beforeEach(chartStart);

test.describe("a replay", () => {
  for (const kind of ["select", "rect"]) test(`Shift and an arrow step the replay with a ${kind} in hand, which stays where it is`, async ({ page }) => {
    await openChart(page); await replayAt(page, 60);
    if (kind === "select") await mark(page, 20, 12); else { await page.evaluate(() => ChartView.tools.select("rect")); await drag(page, await xy(page, 20, 220), await xy(page, 12, 320)); }
    const was = await list(page), m = await moment(page); expect(await page.evaluate(() => !!ChartView.tools.selected)).toBe(true);
    await page.keyboard.press("Shift+ArrowRight"); await expect.poll(() => moment(page)).toBe(m + 900000); await page.keyboard.press("Shift+ArrowRight"); await expect.poll(() => moment(page)).toBe(m + 1800000);
    await page.keyboard.press("Shift+ArrowLeft"); await expect.poll(() => moment(page)).toBe(m + 900000); expect(await list(page)).toEqual(was);
  });

  test("a click that picks the replay's start selects nothing under it", async ({ page }) => {
    await openChart(page); await mark(page, 60, 40); await page.evaluate(() => ChartView.tools.pick(null)); await page.locator("#cvReplay").click(); await expect(page.locator("#cvReplayPick")).toBeVisible();
    const [x, y] = await page.evaluate(() => { const q = ChartView.tools.spanOf(ChartView.tools.list[0]), r = document.getElementById("cvChart").getBoundingClientRect(); return [r.left + (q.x1 + q.x2) / 2, r.top + (q.y1 + q.y2) / 2]; });
    await page.mouse.move(x, y); await page.mouse.click(x, y); await expect.poll(() => page.evaluate(() => ChartView.chart.replay.on)).toBe(true); expect(await page.evaluate(() => ChartView.tools.selected)).toBe(null);
  });

  test("nothing after its moment leaves the page: what Claude is shown, the words, the candles named", async ({ app, page }) => {
    await openChart(page); const c = ALGO.m15, first = await barAt(page, 30), end = await barAt(page, 6), late = await barAt(page, 4), cut = (await barAt(page, 20)).time;
    // a run whose lowest wick comes after the moment, a box that reaches past it, and two drawings wholly after it
    await page.evaluate(([a, b]) => { const T = ChartView.tools; T.setList([T.mark({ id: "run", tool: "select", style: { text: "A" }, template: null, points: [] }, a, b)]); }, [first.time, end.time]);
    const run = (await list(page))[0]; await place(page, [run, { id: "box", tool: "rect", points: [{ t: first.time, p: first.high }, { t: late.time, p: 0.0123 }] }, { id: "l1", tool: "rect", points: [{ t: end.time, p: 0.0456 }, { t: late.time, p: 0.0457 }] }, { id: "l2", tool: "horzray", points: [{ t: late.time, p: 0.0789 }] }]);
    await page.evaluate((t) => ChartView.chart.replay.startAt(t), cut); const m = await moment(page), seen = c.filter((b) => b.time >= first.time && b.time + 900000 <= m);
    const sent = []; page.on("request", (r) => { if (/chart\/shown/.test(r.url())) { const j = JSON.parse(r.postData()); if (j.facts) sent.push(j.facts); } });
    await Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/chart/shown") && /"facts"/.test(r.request().postData() || "")), page.evaluate(() => ChartShare.copy(null))]); expect(sent).toHaveLength(1); const [f] = sent, text = JSON.stringify(f);
    expect(f.drawings.map((d) => d.id)).toEqual(["run", "box"]); expect(f.later).toBe(2);
    expect(f.drawings[0].run).toMatchObject({ high: Math.max(...seen.map((b) => b.high)), low: Math.min(...seen.map((b) => b.low)), to: m });
    for (const d of f.drawings) for (const p of d.points) expect(p.t).toBeLessThanOrEqual(m);
    for (const no of ["0.0123", "0.0456", "0.0457", "0.0789", String(end.time), String(late.time)]) expect(text, no).not.toContain(no);
    const words = await page.evaluate(() => ChartShare.textOf(ChartView.tools.list[1])); expect(words).not.toContain("0.0123");
    expect(tool(app, "where")).toContain("2 drawings lie after this moment."); const ctx = await page.evaluate(() => JSON.stringify(ChartView.context())); for (const no of ["0.0123", "0.0456", "0.0789"]) expect(ctx, no).not.toContain(no);
  });
});

test.describe("the labels", () => {
  test("a level's name stays whole in sight on its line, off the legend, and is left out where it has no room", async ({ page }) => {
    await openChart(page); const c = await barAt(page, 150), e = await barAt(page, 10), n = await barAt(page, 1), all = await page.evaluate(() => ChartView.chart.bars.slice(-50).map((b) => b.high)), top = Math.max(...all);
    await page.evaluate(() => { const f = CanvasRenderingContext2D.prototype.fillText; window.__said = []; CanvasRenderingContext2D.prototype.fillText = function (s, x, y) { window.__said.push({ s, x, y, w: this.measureText(s).width }); return f.apply(this, arguments); }; });
    await place(page, [{ id: "skill-1", tool: "path", mark: true, points: [c.time, e.time, n.time].map((t) => ({ t, p: top })), style: { text: "Level, taken", along: "above", color: "#ff9800", width: 1 } }]);
    const said = async (from, to) => { await view(page, from, to); await still(page); await page.evaluate(() => { window.__said = []; }); await view(page, from, to); await still(page); return page.evaluate(() => { const o = document.getElementById("cvChart").getBoundingClientRect(); return { q: window.__said.filter((v) => v.s === "Level, taken").at(-1) || null, c: window.__said.filter((v) => v.s === "C").length, g: [...document.getElementById("cvLegend").children].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => ({ l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top })) }; }); };
    for (const from of [160, 100, 60]) { const { q, g } = await said(from, -20); expect(q, `${from} candles`).not.toBe(null); expect(q.x).toBeGreaterThanOrEqual(0); expect(q.x + q.w).toBeLessThanOrEqual(await page.evaluate((t) => ChartView.chart.xOf(t), e.time)); for (const r of g) expect(q.x >= r.r || q.x + q.w <= r.l || q.y - 6 >= r.b || q.y + 6 <= r.t, "on the legend").toBe(true); }
    const none = await said(11, -20); expect(none.q).toBe(null);
  });

  test("the Nexus names stand past a position and clear of the letter of selected candles", async ({ page }) => {
    await openChart(page); const { top, low, mid } = await page.evaluate(() => { const b = ChartView.chart.bars.slice(-80); return { top: Math.max(...b.map((x) => x.high)), low: Math.min(...b.map((x) => x.low)), mid: b.at(-1).close }; }), peak = await page.evaluate((top) => ({ ...ChartView.chart.bars.slice(-80).find((b) => b.high === top) }), top);
    const n = (await barAt(page, 1)).time, far = (await barAt(page, 80)).time;
    const run = await page.evaluate((t) => { const T = ChartView.tools; return JSON.parse(JSON.stringify(T.mark({ id: "run", tool: "select", style: { ...DrawTools.DEFAULTS.select, text: "A" }, template: null, points: [] }, t, t))); }, peak.time);
    const place1 = async (ds) => { await place(page, ds); await view(page, 90, -45); return page.evaluate(async ([t, top, low, mid, n, far]) => {
      const c = ChartView.chart; c.layer.set([{ type: "label", t, p: top, text: "High", color: "#000", above: true, size: 9 }, { type: "label", t: n + 6 * 900000, p: (mid + low) / 2, text: "PDX", color: "#000", side: "right", size: 9, pinFrom: far }, { type: "label", t: n, p: (mid * 2 + low) / 3, text: "BOS", color: "#000", size: 9 }]);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return { at: c.layer.labelLayout.map((x) => ({ ...x })), taken: c.taken(), w: document.getElementById("cvChart").clientWidth };
    }, [peak.time, top, low, mid, n, far]); };
    const alone = await place1([]), both = await place1([run, { id: "pos", tool: "short", points: [{ t: n, p: mid }, { t: n, p: top * 1.01 }, { t: n, p: low * 0.98 }, { t: n + 20 * 900000, p: mid }] }]);
    expect(both.taken).toHaveLength(2); expect(both.at.map((x) => x.text)).toEqual(["High", "PDX", "BOS"]);
    for (const l of both.at) for (const b of both.taken) expect(l.left >= b.x2 || l.right <= b.x1 || l.top >= b.y2 || l.bottom <= b.y1, `${l.text} on a drawing`).toBe(true);
    expect(both.at[1].left).toBeGreaterThan(alone.at[1].left); expect(both.at[0].top).toBeLessThan(alone.at[0].top);
    await page.setViewportSize({ width: 390, height: 844 }); await still(page); await place1([{ id: "pos", tool: "short", points: [{ t: n, p: mid }, { t: n, p: top * 1.01 }, { t: n, p: low * 0.98 }, { t: n + 60 * 900000, p: mid }] }]);
    const phone = await page.evaluate(async (n) => { const c = ChartView.chart; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const l = c.layer.labelLayout.find((x) => x.text === "PDX"); return l && { left: l.left, last: c.xOf(n) }; }, n); expect(phone.left, "never pushed back onto the candles").toBeGreaterThan(phone.last);
  });

  // 24 Dec 2026, the trader's picture of his FVG: "things should not collide"
  test("no line runs through a box's name, two names at one height stand apart, and no drawing wears a mark of who made it", async ({ page }) => {
    if (process.env.OLD_TOOLS) await page.route("**/draw-tools.js*", (r) => r.fulfill({ path: process.env.OLD_TOOLS, contentType: "text/javascript" })); // the code of before must fail
    await openChart(page); const a = await barAt(page, 30), b = await barAt(page, 20), top = Math.max(a.high, b.high) * 1.002, low = top * 0.998;
    const box = (id, text) => ({ id, tool: "rect", points: [{ t: a.time, p: top }, { t: b.time, p: low }], style: { text, extendRight: true, fontSize: 10, middle: { show: true, color: "rgba(1, 2, 3, 1)", dash: 0 } } });
    await place(page, [box("his", "FVG (15min)"), box("skill-1", "4H supply")]);
    const run = await page.evaluate(([a, b]) => { const T = ChartView.tools; return JSON.parse(JSON.stringify(T.mark({ id: "run", tool: "select", style: { ...DrawTools.DEFAULTS.select, text: "A" }, template: null, points: [] }, a, b))); }, [a.time, b.time]);
    const high = Math.max(...run.points.map((p) => p.p)), boxes = await list(page);
    await page.evaluate(() => {
      window.__ops = []; const C = CanvasRenderingContext2D.prototype, put = (o) => window.__ops.push(o); let from = null;
      const { fillText, moveTo, lineTo, beginPath } = C;
      C.beginPath = function () { put({ k: "new" }); return beginPath.call(this); };
      C.moveTo = function (x, y) { from = { x, y }; return moveTo.call(this, x, y); };
      C.lineTo = function (x, y) { if (from && from.y === y && this.strokeStyle === "#010203") put({ k: "line", x1: Math.min(from.x, x), x2: Math.max(from.x, x), y }); from = { x, y }; return lineTo.call(this, x, y); };
      C.fillText = function (s, x, y) { const w = this.measureText(s).width, l = this.textAlign === "right" ? x - w : this.textAlign === "center" ? x - w / 2 : x; put({ k: "word", s, x1: l, x2: l + w, y }); return fillText.apply(this, arguments); };
    });
    await place(page, [run, ...boxes, { id: "skill-2", tool: "path", points: [{ t: a.time, p: high }, { t: b.time, p: low }], style: { text: "", color: "#ff9800", width: 2 } }]);
    await expect.poll(() => page.evaluate(() => window.__ops.filter((o) => o.s === "4H supply").length)).toBeGreaterThan(0);
    const last = await page.evaluate(() => { const o = window.__ops, i = o.findLastIndex((x) => x.s === "A" ), from = o.findLastIndex((x, k) => k < i && x.s === "A"), all = o.slice(from, i); return all.filter((x) => x.s !== "FVG (15min)" || x === all.find((y) => y.s === x.s)); });
    const word = (s) => last.find((o) => o.s === s), his = word("FVG (15min)"), hers = word("4H supply"), lines = last.filter((o) => o.k === "line");
    expect(lines.length).toBeGreaterThan(0);
    for (const w of [his, hers]) for (const l of lines.filter((q) => Math.abs(q.y - w.y) < 6)) expect(l.x2 <= w.x1 || l.x1 >= w.x2, `${w.s} at ${w.x1} to ${w.x2}, a line from ${l.x1} to ${l.x2}`).toBe(true);
    expect(his.x2 <= hers.x1 || hers.x2 <= his.x1 || Math.abs(his.y - hers.y) >= 12, "the two names").toBe(true);
    expect(last.filter((o) => o.s === "C")).toEqual([]); // "drop the c all over the place"
  });

  test("a ruler's label is gone once its ruler has scrolled off, and comes back with it", async ({ page }) => {
    await openChart(page); const a = await barAt(page, 40), b = await barAt(page, 30), box = { points: [{ t: a.time, p: a.high }, { t: b.time, p: b.low }] };
    for (const t of ["measure", "drange", "prange"]) {
      await place(page, [{ id: t, tool: t, ...box }]); await page.evaluate(() => { window.__words = []; if (!window.__fill) { window.__fill = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (s, ...x) { window.__words.push(String(s)); return window.__fill.call(this, s, ...x); }; } });
      const said = async (from, to) => { await view(page, from, to); await page.evaluate(() => { window.__words = []; }); await page.mouse.move(700, 300); await page.mouse.move(705, 305); await page.evaluate(() => { ChartView.tools.setList(ChartView.tools.list); return new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); }); return page.evaluate(() => window.__words.filter((w) => /%|\d+ (min|h|d)\b/.test(w) && !/^\d+$/.test(w)).join(" ")); };
      expect(await said(80, -5), t).not.toBe(""); expect(await said(260, 100), `${t} scrolled off`).toBe(""); expect(await said(80, -5), t).not.toBe("");
    }
  });

  test("a flat position's labels never lie on each other", async ({ page }) => {
    await openChart(page); const b = await barAt(page, 50), p = b.close;
    for (const [side, up] of [["long", 1], ["short", -1]]) for (const r of [0.0004, 0.002, 0.01]) {
      await place(page, [{ id: "p", tool: side, points: [{ t: b.time, p }, { t: b.time, p: p * (1 - up * r) }, { t: b.time, p: p * (1 + up * r * 1.5) }, { t: b.time + 20 * 900000, p }] }]);
      await expect.poll(() => stateOf(page)).not.toMatch(/Reading/); const y = (await labels(page)).map((l) => l.y).sort((x, z) => x - z); for (let i = 1; i < y.length; i++) expect(y[i] - y[i - 1], `${side} ${r}`).toBeGreaterThanOrEqual(26);
      if (r === 0.0004) await shot(page, `flat-${side}`);
    }
  });

  test("the letter of a run moves off the Nexus table", async ({ page }) => {
    await openChart(page); await expect(page.locator("#cvTable table")).toBeVisible(); const b = await barAt(page, 6), e = await barAt(page, 2);
    await page.evaluate(([a, b]) => { const T = ChartView.tools, c = ChartView.chart, t = document.getElementById("cvTable").getBoundingClientRect(), r = document.getElementById("cvChart").getBoundingClientRect(); T.setList([T.mark({ id: "run", tool: "select", style: { text: "A" }, template: null, points: [] }, a, b)]); const d = T.list[0].points, v = c.chart.priceScale("right").getVisibleRange(), span = v.to - v.from;
      c.chart.priceScale("right").setVisibleRange({ from: d[0].p - span * 0.9, to: d[0].p + span * 0.1 }); const ts = c.chart.timeScale(), w = ts.options().barSpacing, l = ts.getVisibleLogicalRange(), by = (T.spanOf(T.list[0]).x1 - (t.left - r.left + 12)) / w; ts.setVisibleLogicalRange({ from: l.from + by, to: l.to + by }); }, [b.time, e.time]);
    await page.waitForTimeout(300); await shot(page, "letter-off-the-table");
    const hit = await page.evaluate(() => { const T = ChartView.tools, d = T.list[0], chip = T.chipBox(d), t = document.getElementById("cvTable").getBoundingClientRect(), r = document.getElementById("cvChart").getBoundingClientRect(), o = { left: t.left - r.left, right: t.right - r.left, top: t.top - r.top, bottom: t.bottom - r.top }; return { over: DrawShapes.meets(chip, o), span: T.spanOf(d).x1 >= o.left }; }); expect(hit).toEqual({ over: false, span: true });
  });
});

test.describe("a picture", () => {
  test("the Nexus table stands beside the words, on no candle", async ({ page }) => {
    await openChart(page); await expect(page.locator("#cvTable table")).toBeVisible(); const b64 = await picture(page, null, "picture-table"), got = await page.evaluate(async (b64) => {
      const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0); const l = ChartShare.last, foot = Math.round(l.band * l.scale); let above = 0, below = 0; const d = x.getImageData(0, 0, im.width, im.height).data; // the table's own dark ground, no candle has it
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 30) < 4 && Math.abs(d[i + 1] - 34) < 4 && Math.abs(d[i + 2] - 45) < 4) { if (i / 4 / im.width < foot) above++; else below++; }
      return { above: above > 5000, below: below > 20 }; }, b64); expect(got).toEqual({ above: true, below: false }); // a pixel at the edge of a letter may have that grey, a table has thousands
  });

  test("no time stands cut at its edge, wherever the chart stands", async ({ page }) => {
    await openChart(page); for (let i = 0; i < 12; i++) {
      await view(page, 160.3 + i * 3.7, 40.3 + i * 3.7); const b64 = await picture(page, null, i ? "" : "picture-times"), ink = await page.evaluate(async (b64) => {
        const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0); const s = ChartShare.last.scale, h = Math.floor(ChartView.chart.chart.timeScale().height() * s) - 2, W = Math.floor(ChartView.chart.chart.timeScale().width() * s);
        const at = (a) => { const d = x.getImageData(a, im.height - h, 2, h).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 620) n++; return n; }; return [at(0), at(W - 3)]; }, b64); expect(ink, `view ${i}`).toEqual([0, 0]);
    }
  });

  test("the price tag of a candle that is not the newest is grey and has no countdown", async ({ page }) => {
    await openChart(page); const look = () => page.evaluate(() => { const o = ChartView.chart.series.options(); return [o.priceLineColor, o.priceLineVisible]; }); expect((await look())[0]).not.toBe("#787b86");
    await view(page, 200, 60); await expect.poll(look).toEqual(["#787b86", false]); await view(page, 80, -5); await expect.poll(async () => (await look())[0]).not.toBe("#787b86");
  });

  test("from a very wide screen its words keep their size, and the view he has stays", async ({ page }) => {
    await page.setViewportSize({ width: 2560, height: 1300 }); await openChart(page); const see = () => page.evaluate(() => { const r = ChartView.chart.chart.timeScale().getVisibleLogicalRange(); return [Math.round(r.from), Math.round(r.to), document.getElementById("cvChart").clientWidth, document.querySelectorAll(".cv-still").length]; }), was = await see();
    expect(was[2]).toBeGreaterThan(1740); await picture(page, null, "picture-2560"); expect(await page.evaluate(() => [ChartShare.last.fit, ChartShare.last.width, ChartShare.last.scale])).toEqual([1568, 1568, 1]); await expect.poll(see).toEqual(was);
  });
});

test.describe("a run of candles", () => {
  test("a drag over the empty room after the newest candle marks nothing", async ({ page }) => {
    await openChart(page); await view(page, 80, -20); const x = await xy(page, 1), w = await page.evaluate(() => ChartView.chart.chart.timeScale().options().barSpacing); await page.evaluate(() => ChartView.tools.select("select")); await drag(page, [x[0] + 4 * w, x[1]], [x[0] + 12 * w, x[1] + 40]); expect(await list(page)).toEqual([]);
  });

  test("a deleted run gives its letter back, after a reload too, two runs never share one, and an undo keeps each its own", async ({ page }) => {
    await openChart(page); const names = async () => (await list(page)).map((d) => d.style.text);
    await mark(page, 60, 55); await page.keyboard.press("Delete"); await mark(page, 60, 55); expect(await names()).toEqual(["A"]); await mark(page, 50, 45); expect(await names()).toEqual(["A", "B"]);
    await page.keyboard.press("Delete"); await page.waitForTimeout(500); await openChart(page); await mark(page, 40, 35); expect(await names()).toEqual(["A", "B"]);
    await page.keyboard.press("Delete"); await mark(page, 30, 25); await page.keyboard.press("Control+z"); await page.keyboard.press("Control+z"); expect(await names()).toEqual(["A", "B"]);
    await page.evaluate(() => { const T = ChartView.tools; T.rename(T.list.at(-1), "sweep"); }); await mark(page, 20, 15); expect(await names()).toEqual(["A", "sweep", "B"]);
  });

  test("the name's field says how long it may be", async ({ page }) => {
    await openChart(page); await mark(page, 40, 30); const [x, y] = await page.evaluate(() => { const q = ChartView.tools.spanOf(ChartView.tools.list[0]), r = document.getElementById("cvChart").getBoundingClientRect(); return [r.left + (q.x1 + q.x2) / 2, r.top + (q.y1 + q.y2) / 2]; });
    await page.mouse.click(x, y, { button: "right" }); await page.locator('#cvCtx [data-ctx="sel"]').click(); await page.locator('#cvCtxSide [data-ctx="dname"]').click(); await expect(page.locator("#cxSay")).toHaveText("Up to 24 characters"); expect(await page.locator("#cxName").getAttribute("aria-describedby")).toContain("cxSay"); await shot(page, "name-limit");
  });
});

test.describe("a position", () => {
  const D = 86400000, M = 60000;
  // the desk's minutes made up: price stands at the entry, and on day `day` the answer's minute touches what the test says
  const minutes = async (page, at, holes = []) => { const asked = []; await page.route(/\/api\/candles\?.*tf=1m/, (r) => { const u = new URL(r.request().url()), a = +u.searchParams.get("from"), b = +u.searchParams.get("to"); asked.push((b - a) / M + 1); const out = []; if ((b - a) / M + 1 > 5000) return r.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: "bad_request", message: "That range holds more than 5000 candles." }) }); for (let t = Math.ceil(a / M) * M; t <= b && t < at.until; t += M) if (!at.has || at.has(t)) out.push([t, ...at.bar(t), 1]); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "ALGO", tf: "1m", candles: out, forming: null, holes: holes.filter((h) => h[1] >= a && h[0] <= b), complete: true, gone: false, missing: false, closedOnly: true }) }); }); return asked; };
  const long = (e, p) => ({ id: "p", tool: "long", points: [{ t: e.time, p }, { t: e.time, p: p * 0.95 }, { t: e.time, p: p * 1.1 }, { t: e.time + 20 * 900000, p }] });

  test("a trade of days asks in windows the desk allows and is played to its end", async ({ page }) => {
    await openChart(page); const now = await page.evaluate(() => Date.now()), e = { time: Math.floor((now - 9 * D) / 900000) * 900000 }, p = 1, hit = e.time + 7 * D + 123 * M;
    const asked = await minutes(page, { until: now, bar: (t) => (t === hit ? [p, p * 1.101, p, p] : [p, p * 1.001, p * 0.999, p]) }); await place(page, [long(e, p)]);
    await expect.poll(() => stateOf(page), { timeout: 15000 }).toBe("Closed +2.00R"); expect(asked.length).toBeGreaterThan(2); expect(Math.max(...asked)).toBeLessThanOrEqual(5000);
  });

  test("stop and target in one candle: the minute that came first decides, and in one minute the stop", async ({ page }) => {
    await openChart(page); const now = await page.evaluate(() => Date.now()), e = { time: Math.floor((now - 2 * D) / 900000) * 900000 }, p = 1, k = e.time + 5 * 3600000, end = { up: [p, p * 1.12, p, p], down: [p, p, p * 0.94, p], both: [p, p * 1.12, p * 0.94, p] };
    for (const [first, second, want] of [["up", "down", "Closed +2.00R"], ["down", "up", "Closed -1.00R"], ["both", "up", "Closed -1.00R"]]) { await minutes(page, { until: now, bar: (t) => (t === k + 2 * M ? end[first] : t === k + 5 * M ? end[second] : [p, p * 1.001, p * 0.999, p]) }); await page.evaluate(() => CandleClient.clear && CandleClient.clear()); const q = { ...long(e, p + (first === "down" ? 1e-6 : first === "both" ? 2e-6 : 0)) }; q.points[0].t = q.points[1].t = q.points[2].t = e.time + (first === "down" ? M : first === "both" ? 2 * M : 0); await place(page, [q]); await expect.poll(() => stateOf(page), { timeout: 15000 }).toBe(want); await page.unroute(/\/api\/candles\?.*tf=1m/); }
  });

  test("a gap with candles after it: the colour goes on with them to the end, and the state names the gap", async ({ page }) => {
    // the trader, 23 Dec 2026: "the color is not following", on a long that stopped at 5 hours without candles
    await openChart(page); const now = await page.evaluate(() => Date.now()), e = { time: Math.floor((now - 5 * D) / 900000) * 900000 }, p = 1, gap = e.time + 1.5 * D, back = gap + 332 * M, hit = back + D;
    const look = () => page.evaluate(() => { const T = ChartView.tools, d = T.list[0], L = T.lookOf(d); return { t2: L.fill && L.fill.t2, p2: L.fill && L.fill.p2, end: L.end }; });
    const bar = (t) => (t === hit ? [p, p, p * 0.94, p] : t >= back ? [p, p * 0.99, p * 0.97, p * 0.98] : [p, p * 1.001, p * 0.999, p]);
    await minutes(page, { until: now, bar, has: (t) => t < gap || t >= back }, [[gap, back - M]]); await place(page, [long(e, p)]);
    await expect.poll(() => stateOf(page), { timeout: 15000 }).toMatch(/^Closed -1\.00R, no candles from \d\d \w+ 2026, \d\d:\d\d$/);
    const L = await look(); expect(L.t2).toBe(hit); expect(L.p2).toBeCloseTo(0.95, 9); expect(L.end).toBeGreaterThanOrEqual(hit); await shot(page, "past-a-gap");
  });

  test("a trade of years is played to its end in a few reads", async ({ page }) => {
    await openChart(page); const now = await page.evaluate(() => Date.now()), H = 3600000, e = { time: Math.floor((now - 1500 * D) / 900000) * 900000 }, p = 1, hit = e.time + 1200 * D + 77 * M, hours = [];
    const asked = await minutes(page, { until: now, bar: (t) => (t === hit ? [p, p * 1.12, p, p] : [p, p * 1.001, p * 0.999, p]) });
    await page.route(/\/api\/candles\?.*tf=1h/, (r) => { const u = new URL(r.request().url()), a = +u.searchParams.get("from"), b = Math.min(+u.searchParams.get("to"), now); if (b - a < 1000 * H) return r.fallback(); hours.push(a); const out = []; for (let t = Math.ceil(a / H) * H; t <= b; t += H) out.push([t, p, t <= hit && hit < t + H ? p * 1.12 : p * 1.001, p * 0.999, p, 1]); return r.fulfill({ json: { coin: u.searchParams.get("coin"), tf: "1h", candles: out, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true } }); });
    await place(page, [long(e, p)]); await expect.poll(() => stateOf(page), { timeout: 20000 }).toBe("Closed +2.00R"); expect(await page.evaluate(() => ChartView.tools.lookOf(ChartView.tools.list[0]).fill.t2)).toBe(hit);
    expect(asked.length).toBeLessThan(9); expect(hours.length).toBeLessThan(12);
  });

  test("minutes the desk does not have, and none after them: it says so, never a result", async ({ page }) => {
    await openChart(page); const now = await page.evaluate(() => Date.now()), e = { time: Math.floor((now - 5 * D) / 900000) * 900000 }, p = 1, gap = e.time + 3 * D;
    await minutes(page, { until: now, bar: () => [p, p * 1.001, p * 0.999, p], has: (t) => t < gap }, [[gap, now]]);
    await page.route(/\/api\/candles\?.*tf=5m/, (r) => { const u = new URL(r.request().url()), a = +u.searchParams.get("from"), b = +u.searchParams.get("to"); return b < gap || a < e.time ? r.fallback() : r.fulfill({ json: { coin: "ALGO", tf: "5m", candles: [], forming: null, holes: [[a, b]], complete: true, gone: false, missing: false, closedOnly: true } }); }); // nor 5m ones
    await place(page, [long(e, p)]);
    await expect.poll(() => stateOf(page), { timeout: 15000 }).toMatch(/^Not known: no 1m candles from \d\d \w+ 2026, \d\d:\d\d$/); await shot(page, "not-known");
  });
});

test.describe("the tools", () => {
  test("with the magnet off a point lies where he clicked, between two candles too", async ({ page }) => {
    await openChart(page); await view(page, 60, -5); await page.locator('#dtBar [data-act="magnet"]').click(); const w = await page.evaluate(() => ChartView.chart.chart.timeScale().options().barSpacing), [x0] = await xy(page, 40), [x1] = await xy(page, 25), box = await page.locator("#cvChart").boundingBox();
    for (const t of ["rect", "fib", "measure"]) {
      await place(page, []); await page.evaluate((t) => ChartView.tools.select(t), t); const a = [x0 + w * 0.42, box.y + 220], b = [x1 + w * 0.42, box.y + 330]; await page.mouse.click(...a); await page.mouse.click(...b); expect(await list(page), t).toHaveLength(1);
      const P = await page.evaluate(() => { const c = ChartView.chart, r = document.getElementById("cvChart").getBoundingClientRect(); return ChartView.tools.list[0].points.map((q) => [r.left + c.xFree(q.t), r.top + c.series.priceToCoordinate(q.p)]); }); [a, b].forEach((q, i) => { expect(Math.abs(P[i][0] - q[0]), `${t} ${i}`).toBeLessThan(1.5); expect(Math.abs(P[i][1] - q[1]), `${t} ${i}`).toBeLessThan(1.5); });
    }
  });

  test("undo goes back 1,000 steps, and says once that older ones are gone", async ({ page }) => {
    await openChart(page); const b = await barAt(page, 20); await place(page, [{ id: "r", tool: "horzray", points: [{ t: b.time, p: b.high }] }]); await page.evaluate(() => { const T = ChartView.tools; for (let i = 0; i < 400; i++) T.lock(T.list[0]); }); await expect(page.locator("#toast")).not.toHaveText(/Undo/);
    const got = await page.evaluate(() => { const T = ChartView.tools; for (let i = 0; i < 601; i++) T.lock(T.list[0]); return !!T.list[0].locked; }); expect(got).toBe(true); await expect(page.locator("#toast")).toHaveText("Undo goes back 1,000 steps. Older ones are gone.");
    expect(await page.evaluate(() => { const T = ChartView.tools; let was = JSON.stringify(T.list), n = 0; for (let i = 0; i < 1100; i++) { T.undo(); const now = JSON.stringify(T.list); if (now === was) break; was = now; n++; } return n; })).toBe(1000);
  });

  test("a menu longer than its room shows an arrow at the edge that is cut", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 600 }); await openChart(page); await page.mouse.click(...(await xy(page, 40)), { button: "right" }); const m = page.locator("#cvCtx"); await expect(m.locator(".cx-down")).toBeVisible(); await expect(m.locator(".cx-up")).toBeHidden(); await shot(page, "menu-600");
    await m.evaluate((e) => { e.scrollTop = e.scrollHeight; }); await expect(m.locator(".cx-up")).toBeVisible(); await expect(m.locator(".cx-down")).toBeHidden(); await page.keyboard.press("Escape"); await page.setViewportSize({ width: 1440, height: 1000 }); await page.mouse.click(...(await xy(page, 40)), { button: "right" }); await expect(m).toBeVisible(); await expect(m.locator(".cx-down")).toBeHidden();
  });
});

test.describe("the chart's frame", () => {
  for (const h of [900, 600, 480]) test(`the drawing rail at 1440 by ${h}: every button whole, or an arrow at the cut edge and the last one a scroll away`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: h }); await openChart(page); const bar = page.locator("#dtBar"), look = () => bar.evaluate((b) => { const r = b.getBoundingClientRect(), l = [...b.querySelectorAll("button:not(.dt-more)")].map((e) => e.getBoundingClientRect()); return { cut: l.filter((q) => q.bottom > r.bottom + 0.5 || q.top < r.top - 0.5).length, up: b.querySelector(".cx-up").checkVisibility(), down: b.querySelector(".cx-down").checkVisibility(), low: Math.min(...l.map((q) => q.height)) }; });
    const a = await look(); expect(a.low).toBeGreaterThanOrEqual(24); expect(a.up).toBe(false); expect(a.down).toBe(a.cut > 0); if (h === 900) expect(a.cut).toBe(0); await shot(page, `rail-${h}`);
    if (!a.cut) return; await bar.evaluate((b) => { b.scrollTop = b.scrollHeight; }); await expect.poll(async () => { const b = await look(); return [b.up, b.down]; }).toEqual([true, false]);
    const redo = await page.locator('#dtBar [data-act="redo"]').boundingBox(), r = await bar.boundingBox(); expect(redo.y + redo.height).toBeLessThanOrEqual(r.y + r.height + 0.5);
  });

  for (const [w, h] of [[1440, 900], [390, 844]]) test(`candles that do not load at ${w} px: the empty state in the middle of the chart, and Try again brings them`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h }); let down = true; await page.route(/\/api\/candles\?/, (r) => (down ? r.abort() : r.fallback())); await page.goto(`/?asof=${ASOF}#tab=chart`); const box = page.locator("#cvEmpty .empty-state"); await expect(box).toBeVisible({ timeout: 20000 }); await shot(page, `not-loaded-${w}`);
    await expect(box.locator(".empty-state-title")).toHaveText("The 15m candles of ALGO did not load"); const q = await box.boundingBox(), c = await page.locator("#cvWrap").boundingBox(); expect(Math.abs(q.x + q.width / 2 - c.x - c.width / 2)).toBeLessThan(40); expect(Math.abs(q.y + q.height / 2 - c.y - c.height / 2)).toBeLessThan(60);
    down = false; await box.getByRole("button", { name: "Try again" }).click(); await expect(page.locator("#cvEmpty")).toBeHidden(); await page.waitForFunction(() => ChartView.chart.bars.length > 50); await expect(page.locator("#cvStatus")).toHaveText("");
  });

  test("on a phone the price and its change stand whole beside the coin, nothing scrolls sideways", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 }); await openChart(page); await page.evaluate(() => { document.getElementById("mkLast").textContent = "128,325.60"; document.getElementById("mkChange").textContent = "-12.36%"; }); await shot(page, "phone-strip");
    const q = await page.evaluate(() => { const s = document.getElementById("mkStats"), R = s.getBoundingClientRect(), rail = document.querySelector("#chartTab > .cv-rail").getBoundingClientRect(); return { more: s.scrollWidth - s.clientWidth, past: ["mkLast", "mkChange"].map((id) => { const r = document.createRange(); r.selectNodeContents(document.getElementById(id)); const b = r.getBoundingClientRect(); return b.width > 0 && b.right <= Math.min(R.right, rail.left) + 0.5; }) }; }); expect(q.more).toBeLessThanOrEqual(0); expect(q.past).toEqual([true, true]);
  });
});

test.describe("what Claude draws", () => {
  test("comes onto the chart he copied last with a C, stays after a reload, and clear takes only Claude's away", async ({ app, page }) => {
    await openChart(page); await mark(page, 40, 35); const [his] = await list(page), b = await barAt(page, 20), file = path.join(os.tmpdir(), `claude-draws-${process.pid}.json`); await Promise.all([page.waitForResponse((r) => r.url().endsWith("/api/chart/shown") && /"facts"/.test(r.request().postData() || "")), page.evaluate(() => ChartShare.copy(null))]);
    try {
      fs.writeFileSync(file, JSON.stringify({ drawings: [{ tool: "note", text: "the sweep", points: [{ t: b.time, p: b.high }, { t: b.time + 5 * 900000, p: b.high * 1.004 }] }] })); expect(tool(app, "draw", file, "--shown")).toContain("the chart he copied last");
      await expect.poll(async () => (await list(page)).map((d) => [d.tool, d.by || ""]), { timeout: 10000 }).toEqual([["select", ""], ["note", "claude"]]); await shot(page, "claude-on-a-coin");
      await page.waitForTimeout(600); await openChart(page); await expect.poll(async () => (await list(page)).length).toBe(2); tool(app, "clear", "--shown"); await expect.poll(() => list(page), { timeout: 10000 }).toEqual([his]);
    } finally { fs.rmSync(file, { force: true }); }
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test("two fingers side by side move the chart, with and without a tool in hand, and draw nothing", async ({ page }) => {
    await openChart(page); const b = await page.locator("#cvChart").boundingBox(), cdp = await page.context().newCDPSession(page), touch = (type, ...ps) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: ps.map(([x, y], id) => ({ x: b.x + x, y: b.y + y, id })) }), range = () => page.evaluate(() => { const r = ChartView.chart.chart.timeScale().getVisibleLogicalRange(); return [r.from, r.to - r.from]; });
    for (const t of ["cursor", "rect", "brush"]) { await page.evaluate((t) => ChartView.tools.select(t), t); const [from, span] = await range(); await touch("touchStart", [100, 260]); await touch("touchStart", [100, 260], [190, 280]); for (let i = 1; i < 11; i++) await touch("touchMove", [100 + i * 8, 260], [190 + i * 8, 280]); await touch("touchEnd"); await page.waitForTimeout(250); const [to, now] = await range(); expect(to, t).toBeLessThan(from - 2); expect(Math.abs(now - span), t).toBeLessThan(1); expect(await list(page), t).toEqual([]); }
  });
  test("the rail holds Select candles", async ({ page }) => {
    await openChart(page); await page.locator("#cvDrawBtn").click(); await page.locator('#dtBar [data-grp="ruler"] .dt-more').click(); await shot(page, "phone-rail-select"); await page.locator('#dtFly [data-name="select"]').click(); expect(await page.evaluate(() => ChartView.tools.tool)).toBe("select");
  });
});
