// What the chart shows against the candles themselves, on a made up market whose every minute the test knows.
// 22 Dec 2026, the trader: "what's reliable is the black boxes and you verifying everything is truly working as expected".
// A fresh agent rebuilt every drawing from the raw minutes and found the faults these tests hold shut.
const { test, expect, seedBlind, blindUrl } = require("./fixtures");

test.use({ system: false });
const { partsOn } = require("./chart-helpers");
test.beforeEach(({ app, page }) => { seedBlind(app); return partsOn(page); });
const MIN = 60000, DAY = 1440 * MIN, TF = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": DAY, "1w": 7 * DAY };
const D0 = Date.parse("2024-03-05T00:00Z"), FIRST = D0 - 40 * DAY;
const SPIKE = D0 + 3 * 60 * MIN; // 03:00 UTC: the day's high, hours before a 1m chart of the evening starts
const QUIET = [D0 + 5 * 60 * MIN + 15 * MIN, D0 + 5 * 60 * MIN + 32 * MIN]; // no trade from 05:15 to 05:31 UTC
const price = (t) => +(100 + 8 * Math.sin((2 * Math.PI * t) / DAY) + 3 * Math.sin((2 * Math.PI * t) / (97 * MIN)) + (((t / MIN) * 7919) % 13) * 0.01).toFixed(4);
const minute = (t) => {
  if (t < FIRST || (t >= QUIET[0] && t < QUIET[1])) return null;
  const o = price(t), c = price(t + MIN);
  return { time: t, open: o, high: +(Math.max(o, c) + 0.02 + (t === SPIKE ? 50 : 0)).toFixed(4), low: +(Math.min(o, c) - 0.02).toFixed(4), close: c, volume: 1 };
};
const monthOf = (t, n = 0) => Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth() + n, 1);
const span = (tf, t) => (tf === "1M" ? monthOf(t, 1) - t : TF[tf]); // a month is as long as its calendar month
const openOf = (tf, t) => (tf === "1M" ? monthOf(t) : tf === "1w" ? Math.floor((t - 4 * DAY) / TF[tf]) * TF[tf] + 4 * DAY : Math.floor(t / TF[tf]) * TF[tf]);
// the candle of tf that opens at t, from the minutes before `until`
function candle(tf, t, until = Infinity) {
  const l = [];
  for (let m = t; m < t + span(tf, t) && m + MIN <= until; m += MIN) { const x = minute(m); if (x) l.push(x); }
  return l.length ? { time: t, open: l[0].open, high: Math.max(...l.map((x) => x.high)), low: Math.min(...l.map((x) => x.low)), close: l[l.length - 1].close, volume: l.length } : null;
}
// the store: the candles that open from `from` to `to`, whole ones only
const feed = (page) => page.route(/\/api\/(playground\/)?candles\?/, (route) => {
  const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to")), candles = [];
  if (TF[tf] || tf === "1M") for (let t = openOf(tf, Math.max(from, FIRST)); t <= to && t + span(tf, t) <= D0 + 40 * DAY; t += span(tf, t)) { const c = t >= from ? candle(tf, t) : null; if (c) candles.push([c.time, c.open, c.high, c.low, c.close, c.volume]); }
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: u.searchParams.get("coin"), tf, candles, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
});
const BERLIN = D0 - 60 * MIN; // Berlin 00:00 of 5 Mar 2024
const at = (tf, utc) => blindUrl((utc - BERLIN) / MIN, tf);
const ready = (page, tf, coin = "BLIND") => page.waitForFunction((k) => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on && ChartView.chart.state.full === k, `${coin}|${tf}`);
const last = (page) => page.evaluate(() => { const b = ChartView.chart.bars.at(-1); return { time: b.time, open: b.open, high: b.high, low: b.low, close: b.close }; });
const shape = (c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close });

// The open 4H candle was built from whole 5m candles, the daily one from whole 15m candles and the weekly one from whole hours:
// each stood up to 4, 14 and 59 minutes behind the moment, and in a period's first minutes it was not there at all.
test("the open candle of a higher timeframe holds every minute up to the replay's moment", async ({ page }) => {
  await feed(page);
  const T = D0 + 12 * 60 * MIN + 3 * MIN; // 12:03 UTC: 3 minutes into a 4H candle
  await page.goto(at("1m", T)); await ready(page, "1m");
  expect(await page.evaluate(() => ChartView.chart.moment())).toBe(T);
  for (const tf of ["4h", "1d", "1w"]) {
    await page.locator(`#cvTfs [data-tf="${tf}"]`).click(); await ready(page, tf);
    expect(await page.evaluate(() => ChartView.chart.moment()), `${tf}: the moment stays`).toBe(T);
    expect(await last(page), `${tf}: its open candle, to the minute`).toEqual(shape(candle(tf, openOf(tf, T), T)));
  }
});

// A replay counted every month as 30 days: in a month of 31 its candle held days after the moment, and the open month was
// built from the wrong day on. A month is its calendar month, in a step forward, a step back and at a moment inside it.
test("the month in a replay is the calendar month: nothing after the moment, a step lands on the 1st", async ({ page }) => {
  await feed(page);
  const T = D0 + 12 * 60 * MIN + 3 * MIN, MAR = Date.parse("2024-03-01T00:00Z"), FEB = Date.parse("2024-02-01T00:00Z"), APR = Date.parse("2024-04-01T00:00Z");
  await page.goto(`/chart/BTC/1m?at=${new Date(T).toISOString().slice(0, 16)}Z&cut=2024-04-01T00:00Z`); await ready(page, "1m", "BTC"); // a blind day has no month: it would name itself
  await page.locator('#cvTfs [data-tf="1M"]').click(); await ready(page, "1M", "BTC");
  expect(await page.evaluate(() => ChartView.chart.moment())).toBe(T);
  expect(await last(page), "March so far, to the minute").toEqual(shape(candle("1M", MAR, T)));
  await page.evaluate(() => ChartView.chart.replay.back(1));
  await expect.poll(() => page.evaluate(() => ChartView.chart.moment())).toBe(MAR);
  expect(await last(page), "February whole, its 29 days").toEqual(shape(candle("1M", FEB)));
  await page.evaluate(() => ChartView.chart.replay.step(1));
  await expect.poll(() => page.evaluate(() => ChartView.chart.moment())).toBe(APR);
  expect(await last(page), "March whole, its 31 days").toEqual(shape(candle("1M", MAR)));
  await page.evaluate((t) => ChartView.chart.replay.startAt(t), MAR + 30 * DAY + 5 * 60 * MIN); // 31 March 05:00 UTC, the 31st day
  await expect.poll(() => page.evaluate(() => ChartView.chart.moment())).toBe(MAR + 30 * DAY + 5 * 60 * MIN);
  expect(await last(page), "the 31st day is still March, cut at the moment").toEqual(shape(candle("1M", MAR, MAR + 30 * DAY + 5 * 60 * MIN)));
});

// After a stretch with no trade the next candle with a trade is the one forming. It was asked at the open of the quiet candle
// before it, and the chart showed no open candle until it closed.
test("after minutes with no trade the candle forming at the moment is there, at its own open time", async ({ page }) => {
  await feed(page);
  const T = D0 + 5 * 60 * MIN + 34 * MIN; // 05:34 UTC: the 05:15 candle has no trade, the 05:30 one has two minutes
  await page.goto(at("15m", T)); await ready(page, "15m");
  expect(await last(page)).toEqual(shape(candle("15m", D0 + 5 * 60 * MIN + 30 * MIN, T)));
  // a step on, it is a closed candle like any other, and the next one forms
  await page.evaluate(() => ChartView.chart.replay.step(1));
  await expect.poll(() => page.evaluate(() => ChartView.chart.bars.map((b) => b.time).slice(-2))).toEqual([D0 + 5 * 60 * MIN, D0 + 5 * 60 * MIN + 30 * MIN]);
  expect(await last(page)).toEqual(shape(candle("15m", D0 + 5 * 60 * MIN + 30 * MIN)));
});

// A 1m chart holds about 16 hours. In the evening the day's candle was built from those minutes alone: it had lost the morning,
// so the day's open, high and low were wrong, and the levels and gaps read from it.
test("on a 1m chart in the evening the day's open candle still holds the morning", async ({ page }) => {
  await feed(page);
  const T = D0 + 23 * 60 * MIN + 5 * MIN;
  await page.goto(at("1m", T)); await ready(page, "1m");
  const g = await page.evaluate(() => { const c = ChartView.chart, s = (l) => { if (!l || !l.length) return null; const b = l.at(-1); return { time: b.time, open: b.open, high: b.high, low: b.low, close: b.close }; }; return { d: s(c.state.ctx.d), h4: s(c.state.ctx.h4), w: s(c.state.ctx.w) }; });
  // the 1m chart holds 33 hours before the moment since 26 December 2026, so it holds the morning too. The two candles below are read all the same
  expect(g.d).toEqual(shape(candle("1d", D0, T)));
  expect(g.d.high).toBe(minute(SPIKE).high);
  expect(g.h4).toEqual(shape(candle("4h", openOf("4h", T), T)));
  if (g.w) expect(g.w).toEqual(shape(candle("1w", openOf("1w", T), T))); // a chart that reads the week
});

// ---- the live chart: a made up 15m market that ends now, with one open gap, and Kraken's socket in the test's hand
const M15 = 15 * MIN;
function liveMarket() {
  const now = Date.now(), open = now - (now % M15), n = 400, list = [];
  for (let i = n; i >= 1; i--) { const up = i % 2; list.push({ time: open - i * M15, open: up ? 100 : 100.05, high: 100.1, low: 99.9, close: up ? 100.05 : 100, volume: 1 }); }
  const set = (k, c) => Object.assign(list[n - k], c);
  set(6, { open: 100, high: 100.2, low: 99.9, close: 100.1 });     // the gap's first candle
  set(5, { open: 100.1, high: 103.1, low: 100.05, close: 103 });   // the strong one
  set(4, { open: 103, high: 103.6, low: 102, close: 103.5 });      // the gap: 100.2 to 102
  for (const k of [3, 2, 1]) set(k, { open: 103.5, high: 103.8, low: 103.3, close: 103.6 });
  return { open, list };
}
// SOL stands for a market listed 10 hours ago
const liveFeed = (page, m) => page.route(/\/api\/(playground\/)?candles\?/, (route) => {
  const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), ms = TF[tf], from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to")), by = new Map();
  if (ms >= M15) for (const b of u.searchParams.get("coin") === "SOL" ? m.list.slice(-40) : m.list) { const t = openOf(tf, b.time), c = by.get(t); if (!c) by.set(t, Object.assign({}, b, { time: t })); else { c.high = Math.max(c.high, b.high); c.low = Math.min(c.low, b.low); c.close = b.close; c.volume += b.volume; } }
  const candles = [...by.values()].filter((c) => c.time >= from && c.time <= to).map((c) => [c.time, c.open, c.high, c.low, c.close, c.volume]);
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: u.searchParams.get("coin"), tf, candles, forming: null, holes: [], complete: true, gone: false, missing: false, closedOnly: true }) });
});
const liveReady = (page) => page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.full === "BTC|15m" && ChartView.chart.bars.length > 100);

// The live candle moved the chart's own candle only. The open 1H, 4H and daily candles, and with them the 1H leg and the
// levels, moved when a candle of the chart closed: up to 15 minutes behind the price.
test("the live price moves the open candle of every higher timeframe at once", async ({ page, socket }) => {
  const m = liveMarket(); await liveFeed(page, m);
  await page.goto("/chart/BTC/15m"); await liveReady(page);
  await expect.poll(() => socket.subscriptions.some((s) => s.channel === "ohlc" && s.symbol[0] === "BTC/USD")).toBe(true);
  socket.ohlc("BTC/USD", 15, { time: m.open, open: 103.6, high: 110, low: 103.5, close: 110, volume: 2 });
  const highs = () => page.evaluate((open) => { const c = ChartView.chart, o = {}; for (const k of ["h1", "h4", "d"]) { const b = (c.state.ctx[k] || []).at(-1); o[k] = b && b.time <= open && b.high; } return o; }, m.open);
  await expect.poll(highs, { timeout: 1200 }).toEqual({ h1: 110, h4: 110, d: 110 });
  socket.ohlc("BTC/USD", 15, { time: m.open, open: 103.6, high: 110, low: 98, close: 99, volume: 3 });
  await expect.poll(() => page.evaluate(() => { const b = ChartView.chart.state.ctx.h1.at(-1); return [b.low, b.close]; }), { timeout: 1200 }).toEqual([98, 99]);
});

// A replay took a gap away at the first price back inside it. The live chart kept it until its candle closed, on a daily
// chart all day. A touch is never taken back, so it counts at once on both.
test("a gap goes at the first live price back inside it, as in a replay", async ({ page, socket }) => {
  const m = liveMarket(); await liveFeed(page, m);
  await page.goto("/chart/BTC/15m"); await liveReady(page);
  await expect.poll(() => socket.subscriptions.some((s) => s.channel === "ohlc" && s.symbol[0] === "BTC/USD")).toBe(true);
  const gaps = () => page.evaluate(() => ChartView.chart.state.fvgs.filter((x) => x.name === "FVG (15min)").map((x) => [x.bottom, x.top]));
  socket.ohlc("BTC/USD", 15, { time: m.open, open: 103.6, high: 103.7, low: 103.4, close: 103.5, volume: 1 });
  await expect.poll(gaps, { timeout: 3000 }).toEqual([[100.2, 102]]); // price above it: the gap is open
  socket.ohlc("BTC/USD", 15, { time: m.open, open: 103.6, high: 103.7, low: 101.5, close: 103, volume: 2 }); // a wick back into it
  await expect.poll(gaps, { timeout: 3000 }).toEqual([]);
});

// The browser's own line to Kraken carries the live candle. When it dropped, the chart stood still and said nothing.
test("the chart says when the live price stopped, and takes the word away when it is back", async ({ page }) => {
  const m = liveMarket(); await liveFeed(page, m);
  let down = true;
  await page.routeWebSocket(/ws\.kraken\.com/, (ws) => {
    if (down) { ws.close(); return; }
    ws.onMessage((raw) => { let q; try { q = JSON.parse(String(raw)); } catch (e) { return; } if (q.method === "subscribe") for (const symbol of q.params.symbol || []) ws.send(JSON.stringify({ method: "subscribe", success: true, result: { channel: q.params.channel, symbol, interval: q.params.interval, snapshot: true }, req_id: q.req_id })); });
  });
  await page.goto("/chart/BTC/15m"); await liveReady(page);
  await expect(page.locator("#cvFeed")).toHaveText("The live price stopped: the line to Kraken dropped. Reconnecting.", { timeout: 15000 });
  down = false;
  await expect(page.locator("#cvFeed")).toBeHidden({ timeout: 40000 });
});

// Another coin ended the replay and jumped to now. It stays a replay at the same moment, as on another timeframe. A coin
// that was not listed yet at that moment has nothing to replay there: its live chart opens.
test("another coin keeps the replay at its moment, and a coin not listed yet then opens live", async ({ page }) => {
  const m = liveMarket(); await liveFeed(page, m);
  await page.goto("/chart/BTC/15m"); await liveReady(page);
  const T = m.open - 100 * M15;
  await page.evaluate((t) => ChartView.chart.replay.startAt(t), T);
  await expect.poll(() => page.evaluate(() => ChartView.chart.replay.on && ChartView.chart.moment())).toBe(T);
  const pick = (coin) => page.evaluate((c) => { const s = document.querySelector("#cvCoin"); s.value = c; s.dispatchEvent(new Event("change")); }, coin);
  await pick("ETH");
  await page.waitForFunction(() => ChartView.chart.state.full === "ETH|15m");
  expect(await page.evaluate(() => { const c = ChartView.chart; return { on: c.replay.on, moment: c.moment(), coin: c.onChart.coin, last: c.bars.at(-1).time }; })).toEqual({ on: true, moment: T, coin: "ETH", last: T - M15 });
  await expect(page.locator("#rpStep")).toBeVisible();
  await pick("SOL");
  await page.waitForFunction(() => ChartView.chart.state.full === "SOL|15m");
  expect(await page.evaluate(() => { const c = ChartView.chart; return { on: c.replay.on, moment: c.moment(), n: c.bars.length > 30 }; })).toEqual({ on: false, moment: null, n: true });
  await expect(page.locator("#toast")).toHaveText("SOL had no candles yet at that moment. Its live chart is shown."); // never without a word
});

// A timeframe switched in the replay loads the candles around its moment only. Jump to real time then stood there, days back,
// with no live price.
test("Jump to real time after a timeframe switch in the replay shows the present again, with its live price", async ({ page, socket }) => {
  const m = liveMarket(); await liveFeed(page, m);
  await page.goto("/chart/BTC/15m"); await liveReady(page);
  await page.evaluate((t) => ChartView.chart.replay.startAt(t), m.open - 380 * M15);
  await page.waitForFunction(() => ChartView.chart.replay.on);
  await page.locator('#cvTfs [data-tf="1h"]').click(); await page.waitForFunction(() => ChartView.chart.state.ready === "BTC|1h" && ChartView.chart.replay.on);
  await page.locator('#cvTfs [data-tf="15m"]').click(); await page.waitForFunction(() => ChartView.chart.state.ready === "BTC|15m" && ChartView.chart.replay.on);
  await page.evaluate((t) => ChartView.chart.replay.startAt(t), m.open - 399 * M15);
  await page.locator("#rpExit").click(); await liveReady(page);
  expect(await page.evaluate(() => [ChartView.chart.replay.on, ChartView.chart.state.live])).toEqual([false, true]);
  socket.ohlc("BTC/USD", 15, { time: m.open, open: 103.6, high: 104.4, low: 103.5, close: 104.2, volume: 2 });
  await expect.poll(() => page.evaluate(() => { const b = ChartView.chart.bars.at(-1); return [b.time, b.close]; })).toEqual([m.open, 104.2]);
});

// A day of the past asks for its own candles only. Four of five loads asked for every candle up to today too: the desk was busy
// with them, and the page came late.
test("a playground day asks for no candle of today", async ({ page }) => {
  await feed(page); const asked = [];
  page.on("request", (r) => { const u = new URL(r.url()); if (/\/api\/(playground\/)?candles$/.test(u.pathname)) asked.push([u.searchParams.get("tf"), Number(u.searchParams.get("to"))]); });
  for (let i = 0; i < 4; i++) { await page.goto("about:blank"); await page.goto(at("5m", D0 + 12 * 60 * MIN)); await ready(page, "5m"); await page.waitForTimeout(300); }
  expect(asked.filter(([, to]) => to > Date.now() - 30 * DAY)).toEqual([]);
});

// The average candle behind the equal highs remembers its first candle. A replay held 1,100 candles before its moment, and a pair of highs was
// equal for the script and not for the page (26 December 2026).
test("a replay holds 2,000 candles before its moment", async ({ page }) => {
  await feed(page); const asked = [], moment = D0 + 12 * 60 * MIN;
  page.on("request", (r) => { const u = new URL(r.url()); if (/\/api\/(playground\/)?candles$/.test(u.pathname) && u.searchParams.get("tf") === "5m") asked.push(Number(u.searchParams.get("from"))); });
  await page.goto(at("5m", moment)); await ready(page, "5m");
  expect(Math.min(...asked)).toBeLessThanOrEqual(moment - 2000 * 5 * MIN);
});

// An alert's line lies across the whole chart and took the click that picks where a replay starts: with an alert near the
// middle of the chart, Replay and a click on that height did nothing.
test("a click on an alert's line picks the replay's start under it", async ({ page }) => {
  const m = liveMarket(); await liveFeed(page, m);
  await page.goto("/chart/BTC/15m"); await liveReady(page);
  await page.waitForFunction(() => window.NexusAlerts && NexusAlerts.loaded);
  await page.evaluate(() => NexusAlerts.add({ coin: "BTC", price: 102.5, name: "a line" }));
  const row = page.locator("#cvAlertTags .cv-alert-row").first();
  await expect(row).toBeVisible();
  const box = await row.boundingBox(), host = await page.locator("#cvChart").boundingBox();
  await page.locator("#cvReplay").click();
  await page.mouse.click(host.x + host.width * 0.4, box.y + box.height / 2);
  await expect.poll(() => page.evaluate(() => ChartView.chart.replay.on)).toBe(true);
});
