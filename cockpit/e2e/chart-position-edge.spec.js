// The position he sees is the position he holds (the trader, 22 Dec 2026: the red and green zones reach to where the trade
// stands or ended, and the right dot stayed at the drawn width, in the middle of the box). The dot, its reach and the body
// cover the painted box on every chart: a trade that ended after its drawn width, one that ended inside it, one still open in
// a replay, where the dot follows. Run: PW_CHANNEL=chrome npx playwright test cockpit/e2e/chart-position-edge.spec.js
const { test, expect, ALGO, seedBlind, blindUrl } = require("./fixtures");
const { chartStart, openChart } = require("./chart-helpers");
const { seed, idOf, openReviews } = require("./reviews-helpers");

// a long on the chart's own candles: in at the close of a candle, its target the highest high after it (reached: true) or far
// above. width: how many candles wide it is drawn
const put = (page, width, reached) => page.evaluate(([width, reached]) => {
  const c = ChartView.chart, T = ChartView.tools, l = c.bars, n = l.length;
  // the entry whose way up takes 8 to 20 candles before the high it stops at, away from the last candle
  for (let i = n - 34; i > n - 70; i--) {
    const p = l[i].close, after = l.slice(i + 1, i + 21), top = Math.max(...after.map((b) => b.high)), j = after.findIndex((b) => b.high === top), low = Math.min(...l.slice(i).map((b) => b.low));
    if (j < 8 || after.findIndex((b) => b.low <= p && p <= b.high) > 1 || after.findIndex((b) => b.low <= p && p <= b.high) < 0 || top <= p) continue;
    const stop = p - Math.max(p - low, top - p) * 1.3, high = Math.max(...l.slice(i).map((b) => b.high)), target = reached ? top : high + (high - p);
    T.setList([...T.list.filter((d) => d.id !== "pos"), { id: "pos", tool: "long", points: [{ t: l[i].time + c.tfMs(), p }, { t: l[i].time + c.tfMs(), p: stop }, { t: l[i].time + c.tfMs(), p: target }, { t: l[i].time + (1 + width) * c.tfMs(), p }], style: { ...DrawTools.DEFAULTS.long }, template: null, free: true }]); // free: beside a locked trade of a review
    const d = T.list.find((x) => x.id === "pos"); if (!d) return false;
    T.lock(d); T.lock(d); T.pick(null); return true; // locked and unlocked: two changes, so the page saves it as its own
  }
  return false;
}, [width, reached]);
// what is painted and what is drawn, on the page
const look = (page) => page.evaluate(() => {
  const c = ChartView.chart, R = document.getElementById("cvChart").getBoundingClientRect(), d = ChartView.tools.list.find((x) => x.id === "pos"), L = ChartView.tools.lookOf(d), at = (t) => R.left + c.xAt(t);
  return { left: at(d.points[0].t), drawn: at(d.points[3].t), edge: at(L.end), end: L.end, trade: L.fill && L.fill.t2, width: d.points[3].t, y: R.top + c.series.priceToCoordinate(d.points[0].p), zone: R.top + (c.series.priceToCoordinate(d.points[0].p) + c.series.priceToCoordinate(d.points[1].p)) / 2, state: (L.labels.find((x) => x.kind === "state") || {}).text || "", tf: c.tfMs(), sel: ChartView.tools.selected && ChartView.tools.selected.id };
});
const settled = async (page, re) => { let was = 0; await expect.poll(async () => { const l = await look(page), same = Math.abs(l.edge - was) < 0.01 && re.test(l.state); was = l.edge; return same; }, { intervals: [200, 400, 600] }).toBe(true); return look(page); };
const cursor = async (page, x, y) => { await page.mouse.move(x - 2, y); await page.mouse.move(x, y); return page.locator("#cvChart").evaluate((e) => e.style.cursor); };
const drag = async (page, x, y, by) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + by / 2, y, { steps: 4 }); await page.mouse.move(x + by, y, { steps: 4 }); await page.mouse.up(); };
const letGo = (page) => page.evaluate(() => ChartView.tools.pick(null));

// the dot on the painted edge, nothing at the old width, the whole box his to take
async function holds(page) {
  const l = await look(page);
  expect(await cursor(page, l.edge, l.y)).toBe("ew-resize");
  await letGo(page); await page.mouse.click((l.edge + l.left) / 2 + (l.edge - l.left) * 0.4, l.zone); // the far part of the painted box
  expect((await look(page)).sel).toBe("pos");
  if (process.env.NEXUS_SHOTS) await page.screenshot({ path: `${process.env.NEXUS_SHOTS}/position-edge-${Date.now()}.png` }); // to be judged by eye
  return l;
}
async function endedLater(page) {
  expect(await put(page, 3, true)).toBe(true);
  await settled(page, /^Closed/); const l = await holds(page);
  expect(l.edge - l.drawn).toBeGreaterThan(20); // the trade went on past the drawn width
  expect(await cursor(page, l.drawn, l.zone)).toBe("pointer"); // the old edge is the middle of the box now: it moves the box
  // his to make thinner than the trade (the trader, 23 Dec 2026: "it should be fluid"): the edge stays where he left it, the
  // colour ends at the candle under it, the result stays the trade's
  const by = (l.edge - l.left) * 0.4; await drag(page, l.edge, l.y, -by);
  const candle = await page.evaluate(() => ChartView.chart.chart.timeScale().options().barSpacing); // the edge goes from candle to candle
  const thin = await look(page); expect(Math.abs(thin.edge - (l.edge - by))).toBeLessThan(Math.max(12, candle + 1)); expect(thin.width).toBe(thin.end); expect(thin.end).toBeLessThan(l.trade);
  expect(thin.trade).toBeLessThanOrEqual(thin.end); expect(thin.state).toBe(l.state); expect(await cursor(page, thin.edge, thin.y)).toBe("ew-resize");
  await drag(page, (thin.edge + thin.left) / 2, thin.zone, -30); // moved whole it keeps the width he gave it
  const there = await look(page); expect(there.end).toBe(there.width); expect(Math.abs(there.edge - there.left - (thin.edge - thin.left))).toBeLessThan(candle + 1);
  expect(there.end).toBeLessThan(thin.end);
  await page.keyboard.press("Control+z"); expect((await look(page)).end).toBe(thin.end);
  await drag(page, thin.edge, thin.y, l.edge - thin.edge + 50); // and wider than the trade again
  const wide = await look(page); expect(Math.abs(wide.edge - (l.edge + 50))).toBeLessThan(Math.max(12, candle + 1)); expect(wide.width).toBe(wide.end);
}
async function endedInside(page) {
  expect(await put(page, 26, true)).toBe(true);
  await settled(page, /^Closed/); const l = await holds(page);
  expect(l.trade).toBeLessThan(l.width); expect(Math.abs(l.edge - l.drawn)).toBeLessThan(0.5);
  await drag(page, l.edge, l.y, -(l.edge - l.left) + 4); // all the way to the entry: one candle wide, the least there is
  const short = await look(page); expect(short.end).toBeLessThan(l.trade); expect(short.width).toBe(short.end); expect(short.edge).toBeGreaterThan(short.left + 1); expect(short.state).toBe(l.state);
  expect(await cursor(page, short.edge, short.y)).toBe("ew-resize");
}
async function openInAReplay(page) {
  expect(await put(page, 3, false)).toBe(true);
  await settled(page, /^Open/); const l = await holds(page); expect(l.edge).toBeGreaterThan(l.drawn + 20);
  await page.evaluate(() => ChartView.chart.replay.step(3));
  await expect.poll(async () => (await look(page)).end).toBeGreaterThan(l.end);
  await settled(page, /^(Open|Closed)/); await holds(page); // the dot went on with the trade
  expect((await look(page)).width).toBe(l.width); // and nothing was written for it
}

test.describe("a position's right edge", () => {
  test.beforeEach(async ({ page }, info) => { if (!/playground/.test(info.title)) await chartStart({ page }); });

  test("a live coin chart: the dot and the body cover the painted box", async ({ page }) => {
    await openChart(page);
    await endedLater(page); await endedInside(page);
    await page.evaluate(() => { const b = ChartView.chart.bars; return ChartView.chart.replay.startAt(b[b.length - 60].time); });
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.on)).toBe(true);
    await openInAReplay(page);
  });

  test("a review: the dot and the body cover the painted box", async ({ page, app }) => {
    seed(app, 1, { [idOf(1)]: { locked: true } }); // a locked trade: his long stands beside the trade's own position
    await openReviews(page, "/" + encodeURIComponent(idOf(1)));
    await endedLater(page); await endedInside(page); await openInAReplay(page);
  });

  test("a playground day: the dot and the body cover the painted box", async ({ page, app }) => {
    const SHIFT = Date.parse("2024-03-05T00:00Z") - Date.parse("2026-09-18T00:00Z"), KEY = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" }, MS = { m5: 300000, m15: 900000, h1: 3600000, h4: 14400000, d: 86400000 };
    await page.route(/\/api\/playground\/candles\?/, (route) => { // the saved ALGO candles stand in for BTC on 5 Mar 2024 (day-playground.spec.js)
      const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), k = KEY[tf], from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to"));
      const candles = k ? ALGO[k].map((b) => ({ ...b, time: b.time + SHIFT })).filter((b) => b.time >= from && b.time + MS[k] <= to).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume || 0]) : [];
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "BTC", tf, candles, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
    });
    seedBlind(app);
    await page.goto(app.url + blindUrl(720));
    await expect(page.locator("#rpTime")).toHaveText("Tue 12:00");
    await page.waitForFunction(() => ChartView.tools && ChartView.chart.bars.length > 100 && NexusPlay.loaded);
    await endedLater(page); await endedInside(page); await openInAReplay(page);
  });
});
