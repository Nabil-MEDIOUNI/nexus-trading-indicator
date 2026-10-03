// The Chart tab: the Lightweight Charts chart with the Nexus layers, the coin and timeframe, the remembered choice, and the
// drawing tools (the trader's 7 favorites, the weak magnet, templates, undo and redo, saved on the server per coin).
const { test, expect, openApp, expectNoViolations, hasHorizontalOverflow, ALGO } = require("./fixtures");

// The e2e Kraken only has ALGO candles, so the chart starts on ALGO.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { if (!localStorage.getItem("nexusChartView")) localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "15m" })); } catch (e) { /* storage blocked */ } });
});

async function openChart(page, hash = "#tab=chart") {
  await openApp(page, { hash });
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.bars.length > 50);
}
// the page position of a time and a price on the chart
const at = (page, t, p) => page.evaluate(([t, p]) => { const c = ChartView.chart, r = document.getElementById("cvWrap").getBoundingClientRect(); return { x: r.left + c.xOf(t), y: r.top + c.series.priceToCoordinate(p) }; }, [t, p]);
const bar = (page, i) => page.evaluate((i) => { const b = ChartView.chart.bars; return b[i < 0 ? b.length + i : i]; }, i);

test.describe("the chart", () => {
  test("opens on the chart with the coin list, the timeframes and the remembered choice", async ({ page }) => {
    await openChart(page);
    await expect(page.getByRole("tab", { name: "Chart" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#cvCoin option")).toHaveCount(15);
    await expect(page.locator("#cvCoin")).toHaveValue("ALGO");
    await expect(page.locator('#cvTfs [data-tf="15m"]')).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#cvTfs .tf")).toHaveCount(8);
    // the chart draws on a canvas of the library, in the trader's TradingView theme
    await expect(page.locator("#cvWrap canvas").first()).toBeVisible();
    expect(await page.evaluate(() => NexusChart.THEME.up)).toBe("rgba(34, 171, 148, 1)");
  });

  test("a timeframe switch loads that timeframe and the next visit remembers it", async ({ page }) => {
    await openChart(page);
    await page.locator('#cvTfs [data-tf="1h"]').click();
    await page.waitForFunction(() => ChartView.chart.tf === "1h" && ChartView.chart.bars.length > 20 && ChartView.chart.bars[1].time - ChartView.chart.bars[0].time === 3600000);
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.tf === "1h");
    await expect(page.locator('#cvTfs [data-tf="1h"]')).toHaveAttribute("aria-selected", "true");
  });

  test("the arrow keys move between the timeframes", async ({ page }) => {
    await openChart(page);
    await page.locator('#cvTfs [data-tf="15m"]').focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('#cvTfs [data-tf="1h"]')).toBeFocused();
    await expect(page.locator('#cvTfs [data-tf="1h"]')).toHaveAttribute("aria-selected", "true");
  });

  test("a coin without candles says so and the chart keeps working", async ({ page }) => {
    await openChart(page);
    await page.locator("#cvCoin").selectOption("BTC");
    await expect(page.locator("#cvStatus")).not.toHaveText("");
    await page.locator("#cvCoin").selectOption("ALGO");
    await page.waitForFunction(() => ChartView.chart.coin === "ALGO" && ChartView.chart.bars.length > 50);
  });

  test("the Nexus layers switch on and off and are remembered", async ({ page }) => {
    await openChart(page);
    await page.locator("#cvLayersBtn").click();
    const swings = page.locator('[data-cvlayer="swings"]');
    await expect(swings).toHaveAttribute("aria-pressed", "true");
    await swings.click();
    await expect(swings).toHaveAttribute("aria-pressed", "false");
    expect(await page.evaluate(() => ChartView.chart.layers.swings)).toBe(false);
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart);
    expect(await page.evaluate(() => ChartView.chart.layers.swings)).toBe(false);
  });
});

test.describe("drawings sit on their candles", () => {
  // The bug of 2026-10-03: the map's EMA / RSI points started 3 candles before the first candle, the library counted them as
  // slots of its time axis, and every drawing sat 3 candles to the left of its candle. The map here does exactly that.
  test("a map series that starts before the first candle moves nothing", async ({ page }) => {
    const MS = 900000;
    await page.route(/\/api\/map\?/, async (route) => {
      const u = new URL(route.request().url()), from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to"));
      const bars = ALGO.m15.filter((b) => b.time >= from - 3 * MS && b.time + MS <= to);
      const mid = bars[Math.floor(bars.length / 2)];
      // below 1H the chart draws the 1H swings, each on the candle inside its hour that made the extreme
      const hour = Math.floor(mid.time / 3600000) * 3600000, inHour = bars.filter((b) => b.time >= hour && b.time < hour + 3600000);
      const events = u.searchParams.get("tf") === "1h" ? [{ id: "swing|1h|1|h", concept: "swing", kind: "swing", drawnAt: hour, knownAt: hour + 3 * 3600000, side: "high", label: "HH", price: Math.max(...inHour.map((b) => b.high)) }] : [];
      const early = [3, 2, 1].map((k) => ({ t: bars[0].time - k * MS, knownAt: bars[0].time - (k - 1) * MS, fast: bars[0].close, slow: bars[0].close, state: 0, rsi: 50 })); // before the first candle
      const series = u.searchParams.get("tf") === "15m" ? early.concat(bars.map((b) => ({ t: b.time, knownAt: b.time + MS, fast: b.close, slow: b.close, state: 0, rsi: 50 }))) : [];
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ available: true, events, series, version: "t", builtTo: to }) });
    });
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.maps["15m"] && ChartView.chart.state.maps["15m"].series.length > 50);
    const r = await page.evaluate(() => {
      const c = ChartView.chart, ts = c.chart.timeScale(), b = c.bars;
      let worst = 0;
      for (const bar of b) worst = Math.max(worst, Math.abs(c.xOf(bar.time) - ts.timeToCoordinate(Math.floor(bar.time / 1000))));
      const label = c.state.baseItems.find((i) => i.type === "label" && i.text === "HH");
      return { slot0: ts.timeToIndex(Math.floor(b[0].time / 1000), false), worst, label: label ? Math.abs(c.xOf(label.t) - ts.timeToCoordinate(Math.floor(label.t / 1000))) : null, extraPoints: c.state.maps["15m"].series.filter((x) => !c.state.idx.has(x.t)).length };
    });
    expect(r.extraPoints).toBeGreaterThan(0); // the mock really starts early
    expect(r.slot0).toBe(0); // and the axis is still the candles
    expect(r.worst).toBeLessThan(0.01);
    expect(r.label).not.toBeNull();
    expect(r.label).toBeLessThan(0.01);
  });
});

test.describe("the drawing tools", () => {
  test("the toolbar holds the trader's 7 favorites, the magnet, undo and redo", async ({ page }) => {
    await openChart(page);
    const names = await page.locator("#dtBar button").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label")));
    expect(names).toEqual(["Cursor", "Horizontal ray", "Path", "Rectangle", "Fib retracement", "Long position", "Short position", "Weak magnet", "Undo", "Redo"]);
    await expect(page.locator('#dtBar [data-act="magnet"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("a rectangle with two clicks keeps the trader's defaults, is saved on the server and comes back after a reload", async ({ app, page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -20);
    const a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
    await page.locator('#dtBar [data-tool="rect"]').click();
    await page.mouse.click(a.x + 3, a.y + 3);
    await page.mouse.click(z.x + 3, z.y - 3);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const d = await page.evaluate(() => ChartView.tools.list[0]);
    expect(d.tool).toBe("rect");
    expect(d.style).toMatchObject({ fill: "rgba(247, 82, 95, 0.2)", extendRight: true, bold: true });
    await expect(page.locator('#dtBar [data-tool="cursor"]')).toHaveAttribute("aria-pressed", "true"); // back to the cursor after a drawing
    await expect.poll(async () => (await (await fetch(app.url + "/api/drawings?coin=ALGO")).json()).drawings.length).toBe(1);
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.list.length === 1);
    expect((await fetch(app.url + "/api/drawings?coin=BTC").then((r) => r.json())).drawings).toEqual([]); // drawings belong to their coin
  });

  test("a horizontal ray is one click, and a template restyles the selected rectangle", async ({ page }) => {
    await openChart(page);
    const b = await bar(page, -30), p = await at(page, b.time, (b.high + b.low) / 2);
    await page.locator('#dtBar [data-tool="horzray"]').click();
    await page.mouse.click(p.x, p.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1 && ChartView.tools.list[0].tool === "horzray");
    expect(await page.evaluate(() => ChartView.tools.list[0].style.color)).toBe("rgba(247, 82, 95, 1)"); // the trader's default
    // select it, apply the template "Available Liquidity"
    const q = await at(page, b.time + 5 * 900000, (b.high + b.low) / 2);
    await page.mouse.click(q.x, q.y);
    await expect(page.locator("#dtMenu")).toBeVisible();
    await page.locator("#dtTpl").selectOption("Available Liquidity");
    const s = await page.evaluate(() => ChartView.tools.list[0].style);
    expect(s).toMatchObject({ color: "rgba(0, 0, 0, 1)", dash: 2, text: "$", showPrice: true });
  });

  test("the weak magnet snaps to a candle's high when the pointer is close, and not when it is far or the magnet is off", async ({ page }) => {
    await openChart(page);
    const b = await bar(page, -35), top = await at(page, b.time, b.high);
    const place = async (dy) => {
      const before = await page.evaluate(() => ChartView.tools.list.length);
      await page.locator('#dtBar [data-tool="horzray"]').click();
      await page.mouse.click(top.x, top.y + dy);
      await page.waitForFunction((n) => ChartView.tools.list.length === n, before + 1);
      return page.evaluate(() => ChartView.tools.list[ChartView.tools.list.length - 1].points[0].p);
    };
    expect(await place(4)).toBe(b.high); // 4 px away: snapped
    const far = await place(60);
    expect(far).not.toBe(b.high); // 60 px away: left alone
    await page.locator('#dtBar [data-act="magnet"]').click();
    const off = await place(4);
    expect(off).not.toBe(b.high); // magnet off
  });

  test("a long position is one click with entry, stop and target, and Delete and undo work", async ({ page }) => {
    await openChart(page);
    const b = await bar(page, -30), p = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click();
    await page.mouse.click(p.x, p.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const d = await page.evaluate(() => ChartView.tools.list[0]);
    expect(d.tool).toBe("long");
    expect(d.points[1].p).toBeLessThan(d.points[0].p); // the stop below the entry
    expect(d.points[2].p).toBeGreaterThan(d.points[0].p); // the target above it
    await page.keyboard.press("Delete");
    await page.waitForFunction(() => ChartView.tools.list.length === 0);
    await page.keyboard.press("Control+z");
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    await page.keyboard.press("Control+y");
    await page.waitForFunction(() => ChartView.tools.list.length === 0);
  });

  test("a fib retracement has the trader's levels", async ({ page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -15);
    const a = await at(page, b0.time, b0.low), z = await at(page, b1.time, b1.high);
    await page.locator('#dtBar [data-tool="fib"]').click();
    await page.mouse.click(a.x, a.y);
    await page.mouse.click(z.x, z.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const lv = await page.evaluate(() => ChartView.tools.list[0].style.levels.map((l) => l.coeff));
    expect(lv).toEqual([0, 0.5, 1, -0.236, -0.618]);
  });
});

for (const width of [320, 768, 1440]) {
  test(`the Chart tab has no axe violations and nothing scrolls sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openChart(page);
    await expectNoViolations(page, `chart, ${width}px`);
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });
}
