// The flashlight (web/chart-light.js, the trader, 24 Dec 2026): Claude points at a candle, a level, a zone and says a line, so he sees what it sees.
// The light stands on the right thing, its words carry the chart's own number, it takes no click, follows the chart, and goes at a click, at Escape
// and when the chart moves on. What `find` answers is in tests/chart-light.test.js, random days of a real desk in tools/light-stress.js.
const { test, expect, seedBlind, blindUrl, BLIND_ID, ALGO } = require("./fixtures");
const fs = require("fs"), path = require("path");

test.use({ system: false });
const DAY = blindUrl(600, "15m"), SHIFT = Date.parse("2024-03-05T00:00Z") - Date.parse("2026-09-18T00:00Z"), KEY = { "5m": ["m5", 3e5], "15m": ["m15", 9e5], "1h": ["h1", 36e5], "4h": ["h4", 144e5], "1d": ["d", 864e5] };
test.beforeEach(async ({ page, app }) => {
  seedBlind(app);
  await page.route(/\/api\/playground\/candles\?/, (route) => {
    const u = new URL(route.request().url()).searchParams, [key, ms] = KEY[u.get("tf")] || [], from = +u.get("from"), to = +u.get("to");
    const candles = key ? ALGO[key].map((b) => ({ ...b, time: b.time + SHIFT })).filter((b) => b.time >= from && b.time + ms <= to).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume || 0]) : [];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candles, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
  });
  await page.goto(app.url + DAY); await page.waitForFunction(() => NexusPlay.loaded && ChartView.chart.state.full === "BLIND|15m" && ChartView.chart.bars.length > 30);
});
const dir = (app) => { const d = path.join(app.dir, "playground"); fs.mkdirSync(path.join(d, "drawings"), { recursive: true }); return d; };
const write = (app, name, o) => fs.writeFileSync(path.join(dir(app), `${name}.json`), JSON.stringify({ at: Date.now(), id: BLIND_ID, ...o }));
const show = (page, on) => page.evaluate((on) => ChartView.chart.light.show({ on }), on);
// how dark the veil is at a place of the chart, 0 to 1. null: there is no veil
const dark = (page, x, y) => page.evaluate(([x, y]) => { const c = document.querySelector(".cv-light"); if (!c) return null; const d = c.width / c.clientWidth; return c.getContext("2d").getImageData(Math.round(x * d), Math.round(y * d), 1, 1).data[3] / 255; }, [x, y]);
const candle = (page, back) => page.evaluate((k) => { const c = ChartView.chart, b = c.bars.at(-1 - k); return { x: c.xOf(b.time), y: c.series.priceToCoordinate((b.high + b.low) / 2), close: b.close, high: b.high, low: b.low, open: b.open, t: b.time }; }, back);

test("a break shows the candles that made it in one box, whole and off the light", async ({ page }) => {
  const seen = await page.evaluate(async () => {
    const c = ChartView.chart, L = c.light, el = document.getElementById("cvChart"), hit = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2, out = [];
    for (const x of c.state.overlay.breaks) { await L.show({ on: [{ on: "break", t: x.t2, how: true }] }); const T = L.tags, b = T[0] && T[0].loupe; out.push(b ? { wide: Math.round(b.x2 - b.x1), inside: b.x1 >= 0 && b.y1 >= 0 && b.x2 <= el.clientWidth && b.y2 <= el.clientHeight, off: !hit(b, T[0].lit) } : "no box"); }
    return out;
  });
  expect(seen.length).toBeGreaterThan(0); for (const s of seen) expect(s).toEqual({ wide: 236, inside: true, off: true });
});

test("the desk's words and light come together, the number is the chart's, and the desk hears what stood there", async ({ page, app }) => {
  const at = await candle(page, 6); write(app, "light", { on: [{ on: "candle", t: at.t }], say: "It closed at {1.close}." });
  await expect(page.locator(".play-say")).toHaveText(`It closed at ${at.close.toFixed(2)}.`, { timeout: 5000 }); await page.waitForFunction(() => ChartView.chart.light.on);
  await expect.poll(() => { try { return JSON.parse(fs.readFileSync(path.join(dir(app), "page.json"), "utf8")).lit; } catch (e) { return null; } }, { timeout: 8000 }).toMatchObject([{ on: "candle", high: at.high, low: at.low, close: at.close, t: at.t }]);
  const now = await candle(page, 6); expect(await dark(page, now.x, now.y)).toBeLessThan(0.06); expect(await dark(page, 200, 500)).toBeGreaterThan(0.3);
});

test("the words wait for the light: a new line never stands beside the light of the one before", async ({ page, app }) => { // 26 Dec 2026: on the 4H and the daily they came two seconds early
  const [near, far] = await page.evaluate(async () => { const c = ChartView.chart, n = c.bars.length; await c.camera.to({ from: n - 40, to: n + 10 }, 0); return [c.bars[n - 4].time, c.bars[n - 90].time]; });
  write(app, "light", { on: [{ on: "candle", t: near, tag: "near" }], say: "The near one." }); await expect(page.locator(".play-say.on")).toHaveText("The near one.", { timeout: 5000 }); await page.waitForFunction(() => ChartView.chart.light.tags.some((x) => x.text === "near" && x.lit));
  await page.evaluate(() => { window.__with = []; new MutationObserver(() => __with.push([document.querySelector(".play-say").textContent, ChartView.chart.light.tags.map((x) => x.text).join()])).observe(document.querySelector(".play-say"), { childList: true, characterData: true, subtree: true }); });
  write(app, "light", { on: [{ on: "candle", t: far, tag: "far" }], say: "The far one." }); await expect(page.locator(".play-say.on")).toHaveText("The far one.", { timeout: 6000 });
  expect(await page.evaluate(() => __with)).toEqual([["The far one.", "far"]]);
});

test("on a screen that paints nothing the light still answers, out of view too", async ({ page }) => { // 26 Dec 2026: the show broke off on an idle laptop
  const got = await page.evaluate(async () => {
    const c = ChartView.chart, n = c.bars.length; await c.camera.to({ from: n - 40, to: n + 10 }, 0); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); const far = c.bars[n - 90];
    window.requestAnimationFrame = () => 0; const t0 = performance.now();
    const told = await Promise.race([c.light.show({ on: [{ on: "candle", t: far.time }] }), new Promise((ok) => setTimeout(() => ok("no answer"), 12000))]);
    const slid = await Promise.race([c.camera.to({ from: n - 60, to: n + 10 }, 450), new Promise((ok) => setTimeout(() => ok("no end"), 4000))]); // the glide has its own end
    return { told, slid, ms: performance.now() - t0 };
  });
  expect(got.told).toMatchObject([{ on: "candle" }]); expect(got.told[0].missing).toBeUndefined(); expect(got.slid).toBe(true); expect(got.ms).toBeLessThan(12000);
});

test("a wide view asked while the screen rests is there when it wakes, the light under way or not", async ({ page }) => { // 26 Dec 2026: the light went on from the close view before
  const got = await page.evaluate(async () => {
    const c = ChartView.chart, n = c.bars.length, ts = c.chart.timeScale(), real = window.requestAnimationFrame, two = () => new Promise((ok) => real(() => real(ok))); let held = [];
    await c.camera.to({ from: n - 40, to: n + 2 }, 0); await two(); await two(); const first = ts.getVisibleLogicalRange(), o = first.from - (n - 40);
    window.requestAnimationFrame = (f) => { held.push(f); return 0; }; c.camera.to({ from: n - 120, to: n + 40 }, 0);
    const [told] = await c.light.show({ on: [{ on: "candle", t: c.bars[n - 60].time }] });
    window.requestAnimationFrame = real; for (const f of held) real(f); for (let i = 0; i < 90; i++) await two();
    const r = ts.getVisibleLogicalRange(); return { from: Math.round(r.from - o - n), to: Math.round(r.to - o - n), newest: told.newest, waits: c.viewWaits(), on: c.light.on };
  });
  expect(got).toMatchObject({ from: -120, to: 40, waits: null, on: true, newest: { at: 74, rests: true } });
});

test("a thing that is not on the chart: no light, no words, and the desk hears why", async ({ page, app }) => {
  await page.evaluate(() => { window.__said = 0; new MutationObserver(() => { if (document.querySelector(".play-say.on")) __said++; }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] }); });
  write(app, "light", { on: [{ on: "candle", back: 2 }, { on: "level", name: "XYZ" }], say: "The level XYZ." });
  await expect.poll(() => { try { return JSON.parse(fs.readFileSync(path.join(dir(app), "page.json"), "utf8")).lit; } catch (e) { return null; } }, { timeout: 8000 }).toMatchObject([{ on: "candle" }, { on: "level", missing: "The chart shows no level XYZ." }]);
  await expect(page.locator(".cv-light")).toHaveCount(0); expect(await page.evaluate(() => __said), "the words never stood there, not for a moment").toBe(0);
});

test("the light follows the chart when he drags it, takes no click of his, and goes at his click and at Escape", async ({ page }) => {
  await show(page, [{ on: "candle", back: 12 }]); const box = await page.locator("#cvChart").boundingBox(), was = await candle(page, 12);
  await page.mouse.move(box.x + 300, box.y + 400); await page.mouse.down(); await page.mouse.move(box.x + 180, box.y + 400, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(700);
  const now = await candle(page, 12); expect(was.x - now.x).toBeGreaterThan(60); expect(await dark(page, now.x, now.y)).toBeLessThan(0.06); expect(await dark(page, was.x, was.y)).toBeGreaterThan(0.2);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector(".cv-light")).pointerEvents)).toBe("none");
  await page.mouse.click(box.x + 300, box.y + 400); await expect(page.locator(".cv-light")).toHaveCount(0);
  await show(page, [{ on: "ema" }]); await expect(page.locator(".cv-light")).toHaveCount(1); await page.keyboard.press("Escape"); await expect(page.locator(".cv-light")).toHaveCount(0);
});

test("the Nexus table is read once it is of the moment on the chart, never with the rows of the candle before", async ({ page, app }) => {
  const got = await page.evaluate(async () => {
    const el = document.getElementById("cvTable"), light = ChartView.chart.light, own = el.dataset.for, html = el.innerHTML; await light.show({ on: [{ on: "table", tf: "1h", col: "swing" }] });
    const row = () => [...el.querySelectorAll("tr")].find((r) => r.cells[0].textContent.trim() === "1H").cells[2], was = row().textContent.trim(), old = was === "▲" ? "▼" : "▲", says = { "▲": "up", "▼": "down" };
    row().textContent = old; el.dataset.for = own.replace(/\d+$/, "1"); setTimeout(() => { el.innerHTML = html; el.dataset.for = own; }, 500); // the rows of another moment, then its own
    const [told] = await light.show({ on: [{ on: "table", tf: "1h", col: "swing" }] }); return { says: told.says, was: says[was] };
  });
  expect(got.was).toBeTruthy(); expect(got.says).toBe(got.was);
  await page.evaluate(() => { const el = document.getElementById("cvTable"), own = el.dataset.for, html = el.innerHTML, cell = [...el.querySelectorAll("tr")].find((r) => r.cells[0].textContent.trim() === "1H").cells[2]; cell.textContent = cell.textContent.trim() === "▲" ? "▼" : "▲"; el.dataset.for = own.replace(/\d+$/, "1"); setTimeout(() => { el.innerHTML = html; el.dataset.for = own; }, 4000); });
  write(app, "light", { on: [{ on: "table", tf: "1h" }], say: "The 1H swing is {1.swing}." });
  await expect(page.locator(".play-say")).toHaveText(`The 1H swing is ${got.was}.`, { timeout: 9000 });
});

test("the light is out before the chart changes its timeframe, and a tour never leaves two canvases", async ({ page, app }) => {
  for (let i = 0; i < 8; i++) page.evaluate((k) => { ChartView.chart.light.show({ on: [{ on: "candle", back: k }] }); }, i); // asked again before the last one stands
  await show(page, [{ on: "candle", back: 3 }]); await expect(page.locator(".cv-light")).toHaveCount(1); expect(await page.evaluate(() => ChartView.chart.light.tags.length)).toBe(1);
  write(app, "go", { href: DAY, moment: Date.parse("2024-03-05T09:00Z"), tf: "1h", fit: 60 * 36e5 }); await page.waitForFunction(() => ChartView.chart.state.tf === "1h", null, { timeout: 8000 }); await expect(page.locator(".cv-light")).toHaveCount(0);
});

test("a tour never widens the view step after step, and what is in view already moves nothing", async ({ page }) => {
  const span = () => page.evaluate(() => { const v = ChartView.chart.chart.timeScale().getVisibleLogicalRange(); return v.to - v.from; }), first = await span();
  await show(page, [{ on: "candle", back: 2 }]); expect(await span()).toBeCloseTo(first, 3);
  for (const back of [2, 260, 3, 280, 2, 300]) await show(page, [{ on: "candle", back: Math.min(back, await page.evaluate(() => ChartView.chart.bars.length - 3)) }]);
  expect(await span()).toBeLessThanOrEqual(Math.max(first * 2, 190) + 2);
});

test("room for the words is made by the pixels that are missing, never by the scale's margins on top", async ({ page }) => {
  // 24 Dec 2026: the chart shrank by 58 px at the top and at the foot, though a few were enough
  const row = await page.evaluate(async () => {
    const c = ChartView.chart, el = document.getElementById("cvChart"), o = el.getBoundingClientRect(), w = c.chart.timeScale().width(), b = c.bars.filter((k) => { const x = c.xOf(k.time); return x > w * 0.3 && x < w * 0.7; }).reduce((m, k) => (k.low < m.low ? k : m));
    const y = () => c.yOfPrice(b.low), was = y(), clear = { left: o.left, right: o.right, top: o.top + was - 10 }; // the words would lie on that low
    const top = c.series.coordinateToPrice(0); await c.light.show({ on: [{ on: "candle", t: b.time }], clear }); return { was, now: y(), top: c.yOfPrice(top) };
  });
  expect(row.now, "the low went up, clear of the words").toBeLessThan(row.was - 1); expect(row.was - row.now).toBeLessThan(45); expect(Math.abs(row.top), "the chart's top stays where it was").toBeLessThan(3);
});

test("a low far to the left stands clear of the words too, once the price scale fitted itself to its candles", async ({ page }) => {
  // 24 Dec 2026: the height was looked at before the way there and never after it, so the scale put the low under the words
  const under = await page.evaluate(async () => {
    const c = ChartView.chart, o = document.getElementById("cvChart").getBoundingClientRect(), top = c.mainPaneHeight() - 90, out = [];
    const v = c.chart.timeScale().getVisibleLogicalRange(), off = c.bars.length - Math.ceil(v.to - v.from); // so many stand left of the view. The lowest of a whole view ends at its foot
    for (let at = 0; at + 25 < off; at += Math.max(5, Math.floor(off / 6))) {
      const b = c.bars.slice(at, at + Math.ceil(v.to - v.from)).reduce((m, k) => (k.low < m.low ? k : m)); c.light.off(); c.chart.priceScale("right").setAutoScale(true); c.chart.timeScale().scrollToRealTime(); await new Promise((ok) => setTimeout(ok, 60));
      await c.light.show({ on: [{ on: "candle", t: b.time }], clear: { left: o.left, right: o.right, top: o.top + top } }); await new Promise((ok) => setTimeout(ok, 60)); out.push(Math.round(top - c.yOfPrice(b.low)));
    }
    return out;
  });
  expect(under.length).toBeGreaterThan(2); for (const room of under) expect(room, JSON.stringify(under)).toBeGreaterThanOrEqual(0);
});

test("a light that follows at once waits for the scale the last one gives back, so its low is never under the words", async ({ page }) => {
  // 26 Dec 2026: on a busy computer the next low was looked at while the scale was still on its way back, and lay 28 px under the words then
  const r = await page.evaluate(async () => {
    const c = ChartView.chart, o = document.getElementById("cvChart").getBoundingClientRect(), top = c.mainPaneHeight() - 90, clear = { left: o.left, right: o.right, top: o.top + top }, v = c.chart.timeScale().getVisibleLogicalRange();
    const b = c.bars.slice(-Math.floor(v.to - v.from) + 30).reduce((m, k) => (k.low < m.low ? k : m)), rest = (ms) => new Promise((ok) => setTimeout(ok, ms)), out = [];
    for (const gap of [0, 40, 150, 300]) { await c.light.show({ on: [{ on: "candle", t: b.time }], clear }); c.light.off(); await rest(gap); await c.light.show({ on: [{ on: "candle", t: b.time }], clear }); await rest(700); out.push(top - c.yOfPrice(b.low) >= 0); c.light.off(); await rest(700); }
    return { out, back: c.priceAuto() };
  });
  expect(r).toEqual({ out: [true, true, true, true], back: true });
});

test("the light is in no picture he copies", async ({ page }) => {
  await page.waitForTimeout(300); const pic = () => page.evaluate(() => ChartView.chart.shot().toDataURL()), before = await pic(); await show(page, [{ on: "candle", back: 3 }]); expect(await pic()).toBe(before);
});

for (const width of [1440, 1024, 390]) test(`at ${width} wide every tag stays on the chart, off the table, the legend and the lit things`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(300);
  for (const on of [[{ on: "candle", back: 2 }], [{ on: "ema" }], [{ on: "swing" }, { on: "leg" }], [{ on: "session" }], [{ on: "volume" }]]) {
    const told = await show(page, on); if (told.some((g) => g.missing)) continue;
    const bad = await page.evaluate(() => {
      const el = document.getElementById("cvChart"), o = el.getBoundingClientRect(), r = (id) => { const e = document.getElementById(id); if (!e || !e.offsetWidth) return null; const b = e.getBoundingClientRect(); return { x1: b.left - o.left, x2: b.right - o.left, y1: b.top - o.top, y2: b.bottom - o.top }; };
      const hit = (a, b) => a && b && a.x1 < b.x2 - 0.5 && a.x2 > b.x1 + 0.5 && a.y1 < b.y2 - 0.5 && a.y2 > b.y1 + 0.5, T = ChartView.chart.light.tags;
      return T.flatMap((t) => [t.at, t.loupe]).filter(Boolean).filter((q) => q.x1 < 0 || q.y1 < 0 || q.x2 > el.clientWidth || q.y2 > el.clientHeight || hit(q, r("cvTable")) || hit(q, r("cvLegend")) || T.some((t) => hit(q, t.lit))).length;
    });
    expect(bad, on[0].on).toBe(0);
  }
});

test("a level whose line ends under the Nexus table is pointed at where it comes out, never into the table", async ({ page }) => {
  // 26 Dec 2026, chart 88 of the training: the tag of last week's high stood under the table and its pointer ran up into it
  await page.waitForFunction(() => ChartView.chart.state.overlay && ChartView.chart.state.overlay.levels.length);
  const at = await page.evaluate(async () => {
    const c = ChartView.chart, o = document.getElementById("cvChart").getBoundingClientRect(), el = document.getElementById("cvTable"), out = [];
    for (const l of c.state.overlay.levels) {
      const y = c.yOfPrice(l.y); if (y == null || y < 0 || y > c.mainPaneHeight()) continue;
      const w = el.offsetWidth, h = el.offsetHeight, end = Math.min(c.xOf(l.t2), c.chart.timeScale().width()); // the table laid over the last stretch of this level's line
      Object.assign(el.style, { position: "fixed", left: `${o.left + end - w + 40}px`, top: `${o.top + y - h / 2}px`, right: "auto", bottom: "auto" });
      await c.light.show({ on: [{ on: "level", name: l.text }] }); const b = el.getBoundingClientRect(), t = c.light.tags[0];
      if (t && t.lead) out.push({ name: l.text, inTable: t.lead[1].x > b.left - o.left && t.lead[1].x < b.right - o.left && t.lead[1].y > b.top - o.top && t.lead[1].y < b.bottom - o.top, off: Math.round(Math.abs(t.lead[1].y - y)) });
    }
    return out;
  });
  expect(at.length).toBeGreaterThan(0); for (const q of at) { expect(q.inTable, JSON.stringify(at)).toBe(false); expect(q.off).toBeLessThan(7); }
});

// two boxes showed the same candles twice, hid the chart and sent a pointer through it (24 Dec 2026, chart 60 of the training)
test("two candles side by side share one magnified box, the older one is named Before and stands on top", async ({ page }) => {
  for (const on of [[{ on: "candle", back: 2 }, { on: "candle", back: 1 }], [{ on: "candle", back: 1 }, { on: "candle", back: 2 }]]) {
    await show(page, on); const T = await page.evaluate(() => ChartView.chart.light.tags); expect(T.length).toBe(2); expect(T.filter((x) => x.loupe).length).toBe(1);
    const [old, now] = on[0].back === 2 ? T : [T[1], T[0]]; expect(old.text).toMatch(/^Before: closed /); expect(now.text).toMatch(/^Closed /); expect(old.at.y2).toBeLessThan(now.at.y1); expect(old.at.x1).toBe(now.at.x1);
  }
  await show(page, [{ on: "candle", back: 9 }, { on: "candle", back: 2 }]); expect(await page.evaluate(() => ChartView.chart.light.tags.filter((x) => x.loupe).length), "candles apart keep a box each").toBe(2);
  await show(page, [{ on: "candle", back: 2 }]); expect(await page.evaluate(() => ChartView.chart.light.tags[0].text)).toMatch(/^Closed /);
});

// the training, 24 Dec 2026: the name HL stood under the candles beside its low, and one big frame took in the low, the name and six candles
test("a swing whose name found room only further off is framed at its own point", async ({ page }) => {
  await page.waitForFunction(() => ChartView.chart.state.overlay && ChartView.chart.state.overlay.swings.labels.length);
  const t = await page.evaluate(() => {
    const c = ChartView.chart, l = c.state.overlay.swings.labels.at(-1);
    // the name keeps its distance from the point on any scale, as the chart's own does
    const far = () => { const x = c.xOf(l.t), y = c.yOfPrice(l.y), top = l.isHigh ? y - 40 : y + 28; return [{ text: `${l.text} · ChoCH`, left: x - 28, right: x + 28, top, bottom: top + 12 }]; };
    Object.defineProperty(c.layer, "labelLayout", { configurable: true, get: far, set: () => {} }); return l.t;
  });
  await show(page, [{ on: "swing", t }]); const [b, x] = await page.evaluate((t) => { const c = ChartView.chart, l = c.state.overlay.swings.labels.at(-1); return [c.light.tags[0].lit, { x: c.xOf(t), y: c.yOfPrice(l.y) }]; }, t);
  expect(b.y2 - b.y1).toBeLessThan(20); expect(b.x2 - b.x1).toBeLessThan(20); expect(Math.abs((b.y1 + b.y2) / 2 - x.y)).toBeLessThan(2); expect(Math.abs((b.x1 + b.x2) / 2 - x.x)).toBeLessThan(2);
});

test("the light of one candle never washes out the frame of the one beside it", async ({ page }) => {
  for (const on of [[{ on: "candle", back: 2 }, { on: "candle", back: 1 }], [{ on: "candle", back: 1 }, { on: "candle", back: 2 }]]) {
    await show(page, on); await page.waitForTimeout(300);
    const r = await page.evaluate(() => { // how strong the frame's own colour stands on the middle of its foot
      const cv = document.querySelector(".cv-light"), d = devicePixelRatio || 1, g = cv.getContext("2d"), L = ChartView.chart.light.tags.map((t) => t.lit);
      return L.map((b) => { const p = g.getImageData(Math.round(((b.x1 + b.x2) / 2) * d) - 1, Math.round((b.y2 + 5) * d) - 3, 3, 7).data; let most = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - 103) < 30 && Math.abs(p[i + 1] - 58) < 30 && Math.abs(p[i + 2] - 183) < 30) most = Math.max(most, p[i + 3]); return most; });
    });
    expect(Math.min(...r), JSON.stringify(r)).toBeGreaterThan(150);
  }
});

// the training, 24 Dec 2026: on a daily the frames of two neighbours cut into each other, and a pointer ran through the next candle's body
test("on wide candles two neighbours' frames never touch, the older is named Before, no pointer runs through a candle", async ({ page }) => {
  await page.evaluate(() => { const c = ChartView.chart, n = c.bars.length; c.chart.timeScale().setVisibleLogicalRange({ from: n - 32, to: n + 12 }); }); await page.waitForTimeout(400);
  for (let back = 1; back < 9; back++) {
    for (const on of [[{ on: "candle", back }], [{ on: "candle", back: back + 1 }, { on: "candle", back }]]) {
      await show(page, on);
      const r = await page.evaluate(() => {
        const c = ChartView.chart, T = c.light.tags, b = c.bars, half = (c.xOf(b.at(-1).time) - c.xOf(b.at(-2).time)) / 2;
        const through = T.filter((t) => t.lead && b.some((q) => { const x = c.xOf(q.time); if (x == null || (x > t.lit.x1 && x < t.lit.x2)) return false; const [p, z] = t.lead, [h, top, bot, low] = [q.high, Math.max(q.open, q.close), Math.min(q.open, q.close), q.low].map((v) => c.yOfPrice(v)); for (let i = 1; i < 40; i++) { const X = p.x + ((z.x - p.x) * i) / 40, Y = p.y + ((z.y - p.y) * i) / 40; if ((Math.abs(X - x) < 1.5 && Y > h + 1 && Y < low - 1) || (Math.abs(X - x) < half * 0.8 && Y > top - 1 && Y < bot + 1)) return true; } return false; })).length;
        return { half, loupes: T.filter((t) => t.loupe).length, through, gap: T.length > 1 ? T[1].frame?.x1 - T[0].frame?.x2 : 1, words: T.map((t) => t.text) };
      });
      expect(r.half, "wide candles, no magnified box").toBeGreaterThan(7); expect(r.loupes).toBe(0); expect(r.through, `back ${back}, ${on.length} lit`).toBe(0); expect(r.gap).toBeGreaterThan(0);
      if (on.length > 1) { expect(r.words[0]).toMatch(/^Before: closed /); expect(r.words[1]).toMatch(/^Closed /); }
    }
  }
});

test("a level's tag stands beside a way that crosses it, never on it", async ({ page, app }) => {
  const at = await candle(page, 0), name = await page.evaluate(() => ChartView.chart.state.overlay.levels[0].text); await show(page, [{ on: "level", name }]);
  // the way goes right through where the tag stands without it
  const pts = await page.evaluate(() => { const c = ChartView.chart, t = c.light.tags[0].at, y = (t.y1 + t.y2) / 2, p = (v) => c.series.coordinateToPrice(v), b = c.bars.at(-1).time; const T = (x) => { let k = b - 200 * 9e5; while (c.xOf(k) == null || c.xOf(k) < x) k += 9e5; return k; }; return [{ t: T(t.x1 - 20), p: p(y + 4) }, { t: T(t.x2 + 10), p: p(y - 4) }]; });
  fs.writeFileSync(path.join(dir(app), "drawings", `${BLIND_ID}.skill.json`), JSON.stringify({ at: Date.now(), drawings: [{ id: "way", tool: "path", at: at.t, seen: at.t, locked: true, template: null, style: { text: "A. up" }, way: "A", points: pts }] }));
  await page.waitForFunction(() => ChartView.tools.list.some((d) => d.id === "way")); await show(page, [{ on: "level", name }]);
  const on = await page.evaluate((pts) => {
    const c = ChartView.chart, t = c.light.tags[0].at, [a, b] = pts.map((p) => ({ x: c.xOf(p.t), y: c.series.priceToCoordinate(p.p) })); if (!t) return "no tag"; let n = 0;
    for (let k = 0; k <= 200; k++) { const x = a.x + ((b.x - a.x) * k) / 200, y = a.y + ((b.y - a.y) * k) / 200; if (x > t.x1 && x < t.x2 && y > t.y1 && y < t.y2) n++; } return n;
  }, pts); expect(on).toBe(0);
});

// the trader's picture, 24 Dec 2026: way B was lit beside itself. The price scale had moved, B with it, the light had not
test("the light stands on the thing after every way he can move the chart: the price scale, the wheel, a drag up, a new size", async ({ page, app }) => {
  const at = await candle(page, 0), pts = [{ t: at.t, p: at.close }, { t: at.t + 10 * 9e5, p: at.close * 0.997 }, { t: at.t + 20 * 9e5, p: at.close * 0.999 }];
  fs.writeFileSync(path.join(dir(app), "drawings", `${BLIND_ID}.skill.json`), JSON.stringify({ at: Date.now(), drawings: [{ id: "way", tool: "path", at: at.t, seen: at.t, locked: true, template: null, style: { text: "B. down" }, way: "B", points: pts }] }));
  await page.waitForFunction(() => ChartView.tools.list.some((d) => d.id === "way")); await show(page, [{ on: "drawing", id: "way" }, { on: "ema" }]); await page.waitForTimeout(500);
  // how far the light's own violet line is from the drawing, in pixels, and the light from the thing
  const off = () => page.evaluate((pts) => { const c = ChartView.chart, l = c.light.tags[0].lit, x = pts.map((p) => c.xOf(p.t)), y = pts.map((p) => c.series.priceToCoordinate(p.p)); return Math.max(Math.abs(l.x1 + 9 - Math.min(...x)), Math.abs(l.x2 - 9 - Math.max(...x)), Math.abs(l.y1 + 9 - Math.min(...y)), Math.abs(l.y2 - 9 - Math.max(...y))); }, pts);
  const b = await page.locator("#cvChart").boundingBox(), scale = b.x + b.width - 25, go = async (x, y, x2, y2) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x2, y2, { steps: 7 }); await page.mouse.up(); };
  const moves = {
    "the price scale pulled": () => go(scale, b.y + 200, scale, b.y + 330), "the price scale pushed": () => go(scale, b.y + 330, scale, b.y + 150), "a drag up": () => go(b.x + 300, b.y + 400, b.x + 320, b.y + 300),
    "the wheel": async () => { await page.mouse.move(b.x + 400, b.y + 300); await page.mouse.wheel(0, 240); }, "the window smaller": () => page.setViewportSize({ width: 1100, height: 700 }), "the price scale set back": () => page.evaluate(() => { ChartView.chart.chart.priceScale("right").applyOptions({ autoScale: true }); }),
    "a range set by code": () => page.evaluate(() => { const s = ChartView.chart.chart.priceScale("right"), v = s.getVisibleRange(); s.applyOptions({ autoScale: false }); s.setVisibleRange({ from: v.from - (v.to - v.from), to: v.to }); }),
    "only the height, higher": () => page.setViewportSize({ width: 1100, height: 780 }), "only the height, lower": () => page.setViewportSize({ width: 1100, height: 640 }), // his: a bar of the browser came or went
  };
  for (const [name, move] of Object.entries(moves)) { await move(); await page.waitForTimeout(350); expect(await off(), name).toBeLessThan(1.5); }
});

// 24 Dec 2026, the training's first round: "the lowest low of the last 24 candles" stood on the very low it spoke of
test("the words never lie on what they speak of, a low at the chart's foot too", async ({ page, app }) => {
  const [t, foot] = await page.evaluate(async () => {
    const c = ChartView.chart, w = c.chart.timeScale().width(), near = c.bars.filter((b) => { const x = c.xOf(b.time); return x > w * 0.35 && x < w * 0.65; }), b = near.reduce((a, x) => (x.low < a.low ? x : a)), top = Math.max(...near.map((x) => x.high));
    const H = c.mainPaneHeight(), y = () => c.series.priceToCoordinate(b.low);
    for (let k = 0; k < 200 && y() < H - 55; k++) await c.camera.to({ hi: top, lo: b.low + (top - b.low) * k * 0.002 }, 0);
    return [b.time, H - y()]; // about 52 px over the foot, just where the view alone would have stayed
  });
  expect(foot).toBeGreaterThan(48); expect(foot).toBeLessThan(56);
  write(app, "light", { on: [{ on: "candle", t, part: "low", tag: "Low" }], say: "The highest high and the lowest low of the last 24 candles. The low is the newer one." });
  await expect(page.locator(".play-say.on")).toBeVisible({ timeout: 5000 }); await page.waitForFunction(() => { const x = ChartView.chart.light.tags[0]; return x && x.lit; });
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))); const gap = await page.evaluate(() => { const say = document.querySelector(".play-say").getBoundingClientRect(), el = document.querySelector(".cv-light").getBoundingClientRect(); return say.top - el.top - ChartView.chart.light.tags[0].lit.y2; });
  expect(gap, "room between the low and the words, in px").toBeGreaterThan(8);
});

test("what is lit never lies on the legend, a high at the chart's top left too, with the words at the foot", async ({ page }) => {
  // 25 Dec 2026, a 5m chart: yesterday's high was fetched into the view and its line ran straight through the legend's prices
  const got = await page.evaluate(async () => {
    const c = ChartView.chart, o = document.getElementById("cvChart").getBoundingClientRect(), g = document.getElementById("cvLegend").getBoundingClientRect(), out = [];
    const near = c.bars.filter((b) => { const x = c.xOf(b.time); return x > g.left - o.left + 10 && x < g.right - o.left - 10; }), b = near.reduce((a, x) => (x.high > a.high ? x : a)), low = Math.min(...near.map((x) => x.low));
    for (const clear of [undefined, { left: o.left, right: o.right, top: o.top + c.mainPaneHeight() - 90 }]) {
      for (let k = 0; k < 60; k++) { await c.camera.to({ hi: b.high - (b.high - low) * k * 0.02, lo: low - (b.high - low) }, 0); if (c.yOfPrice(b.high) < 40) break; } const was = c.yOfPrice(b.high);
      await c.light.show({ on: [{ on: "candle", t: b.time, part: "high" }], clear }); await new Promise((ok) => setTimeout(ok, 60)); out.push({ was, now: c.light.tags[0].lit.y1, foot: g.bottom - o.top }); c.light.off();
    }
    return out;
  });
  for (const x of got) { expect(x.was, "it began under the legend").toBeLessThan(x.foot); expect(x.now, JSON.stringify(got)).toBeGreaterThanOrEqual(x.foot + 4); }
});

test("two levels at one price share one tag with both names, two prices keep their own", async ({ page }) => {
  // 25 Dec 2026: Asia's high was the last 4H's too. Two tags said one number twice, and a pointer ran along the other tag
  const got = await page.evaluate(async () => {
    const c = ChartView.chart, l = c.state.overlay.levels, [a, b, other] = [l[0], { ...l[0], text: "Twin" }, l.find((x) => x.y !== l[0].y)]; l.push(b);
    await c.light.show({ on: [a, b, other].map((x) => ({ on: "level", name: x.text })) }); l.pop(); return { names: [a.text, other.text], tags: c.light.tags.map((x) => [x.text, !!x.at, !!x.lit]) };
  });
  expect(got.tags.length).toBe(3); expect(got.tags[0][0]).toMatch(new RegExp(`^${got.names[0]}, Twin [\\d.]+$`)); expect(got.tags[0][1]).toBe(true);
  expect(got.tags[1], "the twin is lit and has no tag of its own").toEqual(["", false, true]); expect(got.tags[2][0]).toMatch(new RegExp(`^${got.names[1]} [\\d.]+$`));
});

test("a price in the words keeps its dot clear of the digits", async ({ page, app }) => {
  // 24 Dec 2026: 97.12 read like 9712, the dot was drawn in under the 7
  await page.goto(app.url + "/play"); await page.waitForFunction(() => document.querySelector(".play-say") || document.body);
  const r = await page.evaluate(() => { const box = document.createElement("div"); box.className = "play-say"; document.body.append(box); const w = (t) => { const s = document.createElement("span"); s.textContent = t; box.append(s); const x = s.getBoundingClientRect().width; s.remove(); return x; }; const out = { together: w("7.1"), apart: w("7") + w(".") + w("1"), one: w("1"), eight: w("8") }; box.remove(); return out; });
  expect(Math.abs(r.together - r.apart)).toBeLessThan(0.05); expect(Math.abs(r.one - r.eight)).toBeLessThan(0.05);
});

test("every light says where the newest candle stands, and what lies over it", async ({ page }) => {
  // 25 Dec 2026: the newest candle had crept under the Nexus table, and two charts of the training were counted as clean by eye
  const seen = await page.evaluate(async () => {
    const c = ChartView.chart, on = { on: [{ on: "table", tf: "1h" }] }, at = async () => (await c.light.show(on))[0].newest, b = c.bars.at(-1), n = c.bars.length, out = [await at()];
    const el = document.getElementById("cvChart").getBoundingClientRect(), t = document.getElementById("cvTable").getBoundingClientRect(), tall = b.high * 0.2;
    // the candle moved under the table's middle: its slot, then its price, by what the chart itself says of the pixels
    const share = (t.left + t.width / 2 - el.left) / c.chart.timeScale().width(), mid = t.top + t.height / 2 - el.top, wait = () => new Promise((r) => setTimeout(r, 200));
    await c.camera.to({ from: n - 60 * share, to: n + 60 * (1 - share), lo: b.close - tall, hi: b.close + tall }, 0); await wait();
    const off = c.series.coordinateToPrice(mid) - b.close; await c.camera.to({ from: n - 60 * share, to: n + 60 * (1 - share), lo: b.close - tall - off, hi: b.close + tall - off }, 0); await wait();
    out.push(await at()); return out;
  });
  expect(seen[0].under).toEqual([]); expect(seen[0].at).toBeGreaterThan(40); expect(seen[1].under, JSON.stringify(seen)).toEqual(["the Nexus table"]);
});

test("the candles get their height back when a far level's light goes out, and a scale he set stays his", async ({ page }) => {
  // 26 Dec 2026, the critic: in a show of 24 candles the first line lit a level near the foot, and an hour later every line of words lay on the candles
  const r = await page.evaluate(async () => {
    const c = ChartView.chart, w = (ms) => new Promise((ok) => setTimeout(ok, ms)), b = c.bars, q = b.at(-1), v = b.slice(-120), lo = Math.min(...v.map((x) => x.low)), hi = Math.max(...v.map((x) => x.high)), out = [];
    for (const his of [false, true]) {
      await c.camera.to({ ...c.lastView(120 * c.tfMs(), 0.4), auto: true }, 0); await w(400); const tall = () => c.yOfPrice(lo) - c.yOfPrice(hi), was = tall(), p = lo - (hi - lo) * 0.7;
      await c.light.show({ on: [{ on: "path", tag: "far", points: [{ t: q.time - 12 * c.tfMs(), p }, { t: q.time, p }] }] }); const lit = tall() / was;
      if (his) await c.camera.to({ lo: lo - (hi - lo) * 3, hi: hi + (hi - lo) * 3 }, 0);
      c.light.off(); await w(900); out.push({ pressed: lit < 0.9, back: tall() / was > 0.95, auto: c.priceAuto() });
    }
    return out;
  });
  expect(r).toEqual([{ pressed: true, back: true, auto: true }, { pressed: true, back: false, auto: false }]);
});

test("the candles get their width back when a light far to the left goes out, a view he moved stays his", async ({ page, app }) => {
  // 26 Dec 2026, chart 104: two equal highs three weeks back were lit, and the next play ran with its candles pressed together
  const r = await page.evaluate(async () => {
    const c = ChartView.chart, w = (ms) => new Promise((ok) => setTimeout(ok, ms)), px = () => c.chart.timeScale().options().barSpacing, n = c.bars.length, out = [];
    for (const his of [false, true]) {
      await c.camera.to({ from: n - 50, to: n + 20, auto: true }, 0); await w(400); const was = px();
      await c.light.show({ on: [{ on: "candle", t: c.bars[n - 100].time }, { on: "candle", t: c.bars[n - 2].time }] }); const lit = px() / was;
      if (his) { await c.camera.to({ from: n - 40, to: n + 10 }, 0); await w(300); }
      const mine = px(); c.light.off(); await w(900); out.push({ pressed: lit < 0.9, back: Math.abs(px() / was - 1) < 0.02, kept: Math.abs(px() / mine - 1) < 0.02 });
    }
    return out;
  });
  expect(r).toEqual([{ pressed: true, back: true, kept: false }, { pressed: true, back: false, kept: true }]);
  // a play asked while such a light is on runs and ends in the view of before it
  const [was, at] = await page.evaluate(async () => { const c = ChartView.chart, n = c.bars.length; await c.camera.to({ from: n - 50, to: n + 20, auto: true }, 0); await new Promise((ok) => setTimeout(ok, 400)); const px = c.chart.timeScale().options().barSpacing; await c.light.show({ on: [{ on: "candle", t: c.bars[n - 100].time }, { on: "candle", t: c.bars[n - 2].time }] }); return [px, c.moment()]; });
  write(app, "go", { href: DAY, moment: at + 6 * 9e5, tf: "15m" });
  await page.waitForFunction((to) => ChartView.chart.moment() === to, at + 6 * 9e5, { timeout: 15000 }); await page.waitForTimeout(700);
  const end = await page.evaluate(() => { const c = ChartView.chart, t = c.chart.timeScale(); return { px: t.options().barSpacing, last: t.logicalToCoordinate(c.bars.length - 1) / t.width() }; });
  expect(Math.abs(end.px / was - 1)).toBeLessThan(0.02); expect(end.last).toBeLessThan(0.8);
});

test("a level far from the view is told and never lit, so the candles keep their size", async ({ page, app }) => {
  // 26 Dec 2026, chart 104: equal highs 20 percent over price were lit beside yesterday's low, and every candle lay flat for them
  const at = await page.evaluate(async () => { const c = ChartView.chart, n = c.bars.length, v = c.bars.slice(-60), lo = Math.min(...v.map((b) => b.low)), hi = Math.max(...v.map((b) => b.high)); await c.camera.to({ from: n - 60, to: n + 20, auto: true }, 0); await new Promise((ok) => setTimeout(ok, 400)); return { from: c.bars[n - 30].time, to: c.bars[n - 1].time, far: hi + (hi - lo) * 1.2, close: hi + (hi - lo) * 0.2 }; });
  const size = () => page.evaluate(() => { const c = ChartView.chart, b = c.bars.at(-5); return [c.chart.timeScale().options().barSpacing, c.yOfPrice(b.low) - c.yOfPrice(b.high)]; }), line = (p, tag) => ({ on: "path", near: true, tag, points: [{ t: at.from, p }, { t: at.to, p }] }), was = await size(), said = page.locator(".play-say.on");
  write(app, "light", { on: [line(at.far, "the far one"), { on: "candle", back: 2, tag: "the near one" }], say: "It stands at 9{1.away}." });
  await expect(said).toHaveText("It stands at 9, out of this view.", { timeout: 6000 }); await page.waitForTimeout(700);
  expect(await page.evaluate(() => ChartView.chart.light.tags.map((t) => t.text))).toEqual(["the near one"]); const now = await size(); expect(now[0]).toBeCloseTo(was[0], 1); expect(now[1] / was[1], "a little room for the words, no more").toBeGreaterThan(0.8);
  // alone too, and one that is near is lit as ever
  write(app, "light", { on: [line(at.far, "the far one")], say: "Alone{1.away}." }); await expect(said).toHaveText("Alone, out of this view.", { timeout: 6000 });
  write(app, "light", { on: [line(at.close, "the close one")], say: "Close{1.away}." }); await expect(said).toHaveText("Close.", { timeout: 6000 }); await page.waitForFunction(() => ChartView.chart.light.tags.some((t) => t.text === "the close one"));
});

test("no pointer runs through another tag, however close two levels are", async ({ page }) => {
  // 26 Dec 2026, the critic: "Closed over P4HH and New York AM high after all" sent one pointer through the other's words
  const bad = await page.evaluate(async () => {
    const c = ChartView.chart, out = [], st = c.tfMs(), inside = ([p, q], b) => { for (let k = 0; k <= 60; k++) { const x = p.x + ((q.x - p.x) * k) / 60, y = p.y + ((q.y - p.y) * k) / 60; if (x > b.x1 && x < b.x2 && y > b.y1 && y < b.y2) return true; } return false; };
    for (const back of [1, 17]) for (const gap of [3, 5, 8, 12]) for (const way of [-1, 1]) {
      const q = c.bars.at(-back), y = c.yOfPrice(q.close) - way * 6, price = (v) => c.series.coordinateToPrice(v), line = (tag, p) => ({ on: "path", tag, points: [{ t: q.time - 12 * st, p }, { t: q.time, p }] });
      await c.light.show({ on: [{ on: "candle", t: q.time, part: "close" }, line("P4HH 100.03", price(y)), line("New York AM high 100.00", price(y + way * gap))] }); const T = c.light.tags;
      for (const a of T) for (const z of T) if (a !== z && a.lead && z.at && inside(a.lead, z.at)) out.push([back, gap, way, a.text]);
    }
    return out;
  });
  expect(bad).toEqual([]);
});
