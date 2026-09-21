// The live chart: a fake Kraken WebSocket feeds candles and prices, the tests check what the page does with them.
const { test, expect, openApp, seedTrade } = require("./fixtures");

const T0830 = Date.UTC(2026, 8, 19, 8, 30);
const lastBar = (page) => page.evaluate(() => { const b = chart.bars[chart.bars.length - 1]; return { time: b.time, close: b.close, high: b.high, n: chart.bars.length }; });
const journalOf = async (app) => (await (await fetch(app.url + "/api/journal")).json()).entries;
const subs = (socket) => socket.subscriptions.map((s) => s.channel + (s.interval ? ":" + s.interval : "")).sort();

async function openLive(page) {
  await openApp(page, { start: true });
  await page.locator(".row-open").first().click();
  await expect(page.locator("#drawer")).toBeVisible();
  await expect(page.locator("#chartLiveTxt")).toHaveText("Live");
  await page.waitForFunction(() => chart.view && chart.lay);
}

test.describe("subscriptions", () => {
  test("the open chart follows one candle channel, and the watched trade follows the price", async ({ page, socket }) => {
    await openLive(page);
    await expect.poll(() => subs(socket)).toEqual(["ohlc:15", "ticker"]);
    expect(socket.subscriptions.find((s) => s.channel === "ohlc").symbol).toEqual(["ALGO/USD"]);
    expect(socket.sockets.length).toBe(1);
  });

  test("changing the timeframe swaps the candle subscription, never adds one", async ({ page, socket }) => {
    await openLive(page);
    for (const tf of ["1h", "4h", "5m", "1h"]) await page.locator(`#tfTabs [data-tf="${tf}"]`).click();
    await expect.poll(() => subs(socket)).toEqual(["ohlc:60", "ticker"]);
    const net = socket.sent.filter((m) => m.params && m.params.channel === "ohlc").reduce((n, m) => n + (m.method === "subscribe" ? 1 : -1), 0);
    expect(net).toBe(1);
    expect(socket.sockets.length).toBe(1);
  });

  test("closing the panel drops the candle channel and keeps the price of a watched trade", async ({ page, socket }) => {
    await openLive(page);
    await page.keyboard.press("Escape");
    await expect.poll(() => subs(socket)).toEqual(["ticker"]);
    await expect(page.locator("#chartLive")).toBeHidden();
  });

  test("with nothing to watch the socket closes", async ({ page, socket }) => {
    await openApp(page); // no scan, no taken trades, no panel
    await page.waitForTimeout(500);
    expect(socket.sockets.length).toBe(0);
  });

  test("the backtest chart never connects", async ({ page, socket }) => {
    await openApp(page);
    await page.locator("#tabBacktestBtn").click();
    await page.locator("#symbol").selectOption("ALGO");
    await page.locator("#daysBack").fill("5");
    await page.locator("#runBtn").click();
    await expect(page.locator("#status")).toContainText(/Done/, { timeout: 60000 });
    await page.locator("#btTable .row-open").first().click();
    await expect(page.locator("#drawer")).toBeVisible();
    await expect(page.locator("#chartLive")).toBeHidden();
    expect(socket.sockets.length).toBe(0);
  });
});

test.describe("candles", () => {
  test("the forming candle appears and follows the price, a new candle rolls at the boundary", async ({ page, socket }) => {
    await openLive(page);
    const before = await lastBar(page);
    expect(new Date(before.time).toISOString()).toBe("2026-09-19T08:15:00.000Z");
    socket.ohlc("ALGO/USD", 15, { time: T0830, open: 0.0971, high: 0.0975, low: 0.0970, close: 0.0973 });
    await expect.poll(() => lastBar(page).then((b) => b.time)).toBe(T0830);
    let now = await lastBar(page);
    expect(now.n).toBe(before.n + 1);
    expect(now.close).toBe(0.0973);
    socket.ohlc("ALGO/USD", 15, { time: T0830, open: 0.0971, high: 0.0979, low: 0.0970, close: 0.0977 });
    await expect.poll(() => lastBar(page).then((b) => b.close)).toBe(0.0977);
    now = await lastBar(page);
    expect(now.n).toBe(before.n + 1);
    socket.ohlc("ALGO/USD", 15, { time: T0830 + 900000, open: 0.0977, high: 0.0978, low: 0.0976, close: 0.0978 });
    await expect.poll(() => lastBar(page).then((b) => b.time)).toBe(T0830 + 900000);
    expect((await lastBar(page)).n).toBe(before.n + 2);
  });

  test("the scan never sees the forming candle", async ({ page, socket }) => {
    await openLive(page);
    const scanBefore = await page.evaluate(() => barsByCoinTf["ALGO|15m"].length);
    socket.ohlc("ALGO/USD", 15, { time: T0830, open: 0.0971, high: 0.0975, low: 0.0970, close: 0.0973 });
    await expect.poll(() => lastBar(page).then((b) => b.time)).toBe(T0830);
    const scan = await page.evaluate(() => ({ n: barsByCoinTf["ALGO|15m"].length, last: barsByCoinTf["ALGO|15m"][barsByCoinTf["ALGO|15m"].length - 1].time }));
    expect(scan.n).toBe(scanBefore);
    expect(scan.last).toBeLessThan(T0830);
  });

  test("the zoom and pan you set are kept when candles arrive", async ({ page, socket }) => {
    await openLive(page);
    await page.locator("#chartOv").focus();
    await page.keyboard.press("+");
    await page.keyboard.press("ArrowLeft");
    const v0 = await page.evaluate(() => ({ from: chart.view.from, to: chart.view.to }));
    socket.ohlc("ALGO/USD", 15, { time: T0830, open: 0.0971, high: 0.0975, low: 0.0970, close: 0.0973 });
    await expect.poll(() => lastBar(page).then((b) => b.time)).toBe(T0830);
    const v1 = await page.evaluate(() => ({ from: chart.view.from, to: chart.view.to }));
    expect(v1).toEqual(v0);
  });

  test("candles of another timeframe are stored but not drawn on this chart", async ({ page, socket }) => {
    await openLive(page);
    const before = await lastBar(page);
    socket.ohlc("ALGO/USD", 60, { time: Date.UTC(2026, 8, 19, 8, 0), open: 0.0971, high: 0.0975, low: 0.0970, close: 0.0973 });
    await page.waitForTimeout(300);
    expect((await lastBar(page)).n).toBe(before.n);
  });

  test("the latest price tag shows the live close", async ({ page, socket }) => {
    await openLive(page);
    socket.ohlc("ALGO/USD", 15, { time: T0830, open: 0.0971, high: 0.0975, low: 0.0970, close: 0.0973 });
    await expect.poll(() => lastBar(page).then((b) => b.close)).toBe(0.0973);
    const flag = await page.evaluate(() => {
      const c = document.getElementById("chartBase"), ctx = c.getContext("2d"), dpr = chart.dpr, y = chart.lay.y(0.0973), x = Math.round((chart.w - chart.lay.R + 4) * dpr);
      const d = ctx.getImageData(x, Math.round(y * dpr) - 2, Math.round((chart.lay.R - 8) * dpr), 5).data; // a strip across the tag
      let ink = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 200 || d[i + 1] < 200 || d[i + 2] < 200) ink++;
      return ink;
    });
    expect(flag).toBeGreaterThan(20); // the tag (outline and price text) is drawn at the live price
  });
});

test.describe("connection states", () => {
  test("a dropped socket reconnects and the chart shows it", async ({ page, socket }) => {
    await openLive(page);
    socket.close();
    await expect(page.locator("#chartLiveTxt")).toHaveText(/Reconnecting/);
    await expect(page.locator("#chartLiveTxt")).toHaveText("Live", { timeout: 15000 });
    await expect.poll(() => subs(socket)).toEqual(["ohlc:15", "ticker"]);
  });

  test("a hidden tab pauses the feed and a visible tab refills the missed candles", async ({ page, socket }) => {
    await openLive(page);
    const rest = [];
    page.on("request", (r) => { if (/\/api\/kraken/.test(r.url()) && /interval=15/.test(r.url())) rest.push(r.url()); });
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
    await expect(page.locator("#chartLiveTxt")).toHaveText("Paused");
    expect(await page.evaluate(() => feed.subscriptions.length)).toBe(0);
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => false }); document.dispatchEvent(new Event("visibilitychange")); });
    await expect(page.locator("#chartLiveTxt")).toHaveText("Live", { timeout: 15000 });
    await expect.poll(() => rest.length).toBeGreaterThan(0);
  });

  test("when the WebSocket is blocked the chart polls Kraken every 5 seconds", async ({ page }) => {
    test.setTimeout(60000);
    await page.unrouteAll({ behavior: "ignoreErrors" }).catch(() => {});
    await require("./fixtures").installKraken(page);
    await page.routeWebSocket(/ws\.kraken\.com/, (ws) => ws.close());
    const rest = [];
    page.on("request", (r) => { if (/\/api\/kraken/.test(r.url()) && /interval=15/.test(r.url())) rest.push(Date.now()); });
    await openApp(page, { start: true });
    await page.locator(".row-open").first().click();
    await expect(page.locator("#chartLiveTxt")).toHaveText("Polling every 5 seconds", { timeout: 20000 });
    const n0 = rest.length;
    await expect.poll(() => rest.length, { timeout: 20000 }).toBeGreaterThan(n0 + 1);
  });
});

test.describe("take profit and stop loss", () => {
  const trade = { id: "ALGO|taken", time: T0830, entry: 0.0968, stop: 0.09559, target: 0.09985 };
  const AT = T0830 + 20 * 60000; // the page replays 08:50, so the 5m candles of 08:30 to 08:45 are closed
  const S5 = 300000;
  const open5m = async (page, socket) => {
    await page.locator(".row-open").first().click();
    await expect(page.locator("#drawer")).toBeVisible();
    await page.locator('#tfTabs [data-tf="5m"]').click();
    await expect.poll(() => subs(socket)).toEqual(["ohlc:5", "ticker"]);
    await page.waitForFunction(() => chart.view && chart.lay);
  };

  test("a price at the take profit is only a hint until a closed candle decides", async ({ page, app, socket }) => {
    await seedTrade(app, trade, "open");
    await openApp(page, { asof: AT });
    await expect.poll(() => subs(socket)).toEqual(["ticker"]);
    socket.emit({ channel: "ticker", type: "update", data: [{ symbol: "ALGO/USD", last: 0.1001 }] });
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).toContainText("Taken, at the target now");
    await expect(page.locator("#announcer")).not.toContainText("Take profit reached");
    await page.locator(".row-open").first().click();
    await page.waitForFunction(() => chart.lay);
    expect(await page.evaluate(() => ({ outcome: chart.row.outcome, touching: chart.row.touching, resolved: chart.row.resolvedTime }))).toEqual({ outcome: "open", touching: "target", resolved: null });
    expect((await journalOf(app))[0].status).toBe("open"); // nothing is saved from a price
  });

  test("a closed 5m candle that reaches the take profit decides: toast, status, marker on that candle, box ends there", async ({ page, app, socket }) => {
    await seedTrade(app, trade, "open");
    await openApp(page, { asof: AT });
    await open5m(page, socket);
    socket.ohlc("ALGO/USD", 5, { time: T0830 + S5, open: 0.0969, high: 0.0999, low: 0.0968, close: 0.0975 });
    await expect(page.locator("#toast")).toContainText("Take profit reached");
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).toContainText("Taken, take profit reached");
    const row = await page.evaluate(() => ({ outcome: chart.row.outcome, resolved: chart.row.resolvedTime, end: chart.row.endAt, touching: chart.row.touching }));
    expect(row).toEqual({ outcome: "win", resolved: T0830 + S5, end: T0830 + S5, touching: null });
  });

  test("a closed 5m candle that reaches the stop is a stop loss", async ({ page, app, socket }) => {
    await seedTrade(app, trade, "open");
    await openApp(page, { asof: AT });
    await open5m(page, socket);
    socket.ohlc("ALGO/USD", 5, { time: T0830 + S5, open: 0.0966, high: 0.0968, low: 0.0950, close: 0.0956 });
    await expect(page.locator("#toast")).toContainText("Stop loss reached");
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).toContainText("Taken, stop reached");
  });

  test("the forming candle never decides, even when its wick is beyond the stop", async ({ page, app, socket }) => {
    await seedTrade(app, trade, "open");
    await openApp(page, { asof: AT });
    await open5m(page, socket);
    const forming = await page.evaluate(() => Math.floor(Date.now() / 300000) * 300000);
    socket.ohlc("ALGO/USD", 5, { time: forming, open: 0.0966, high: 0.0968, low: 0.0950, close: 0.0966 });
    await page.waitForTimeout(700);
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).toContainText("Taken, running");
    expect(await page.evaluate(() => chart.row.outcome)).toBe("open");
  });

  test("a candle from before the entry never decides, even when its wick is beyond the stop", async ({ page, app, socket }) => {
    await seedTrade(app, trade, "open");
    await openApp(page, { asof: AT });
    await open5m(page, socket);
    socket.ohlc("ALGO/USD", 5, { time: T0830 - S5, open: 0.0966, high: 0.0968, low: 0.0950, close: 0.0966 });
    await page.waitForTimeout(700);
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).toContainText("Taken, running");
  });

  test("a live setup whose price is at its take profit leaves Live and is not called a result", async ({ page, socket }) => {
    await openApp(page, { start: true });
    await expect.poll(() => subs(socket)).toEqual(["ticker"]);
    socket.emit({ channel: "ticker", type: "update", data: [{ symbol: "ALGO/USD", last: 0.1 }] });
    await expect(page.locator("#mainTable tbody tr.empty")).toBeVisible(); // nothing left to enter
    await page.locator("#tab-journaled").click();
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).toContainText("At the target now");
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).not.toContainText("Take profit reached");
  });

  test("a price in between changes nothing, and a hint never raises a toast", async ({ page, app, socket }) => {
    await seedTrade(app, trade, "open");
    await openApp(page, { asof: AT });
    await expect.poll(() => subs(socket)).toEqual(["ticker"]);
    socket.emit({ channel: "ticker", type: "update", data: [{ symbol: "ALGO/USD", last: 0.0972 }] });
    await page.waitForTimeout(600);
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).toContainText("Taken, running");
    for (let i = 0; i < 3; i++) socket.emit({ channel: "ticker", type: "update", data: [{ symbol: "ALGO/USD", last: 0.1001 }] });
    await expect(page.locator("#mainTable tbody tr[data-k]").first()).toContainText("Taken, at the target now");
    await expect(page.locator("#toast")).toBeHidden();
  });
});
