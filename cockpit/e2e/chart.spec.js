// The Chart tab: the Lightweight Charts chart with the Nexus layers, the coin and timeframe, the remembered choice, and the
// drawing tools (the trader's 7 favorites, the weak magnet, templates, undo and redo, saved on the server per coin).
const { test, expect, openApp, expectNoViolations, hasHorizontalOverflow, ALGO, ASOF } = require("./fixtures");
const fs = require("fs");
const path = require("path");

// The e2e Kraken only has ALGO candles, so the chart starts on ALGO.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { if (!localStorage.getItem("nexusChartView")) localStorage.setItem("nexusChartView", JSON.stringify({ coin: "ALGO", tf: "15m" })); } catch (e) { /* storage blocked */ } });
});

async function openChart(page, hash = "#tab=chart") {
  await openApp(page, { hash });
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.bars.length > 50);
}
// the page position of a time and a price on the chart
const at = (page, t, p) => page.evaluate(([t, p]) => { const c = ChartView.chart, r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(t), y: r.top + c.series.priceToCoordinate(p) }; }, [t, p]);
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

  test("the coin picker filters as you type and picks with Enter, the mouse or Escape to close", async ({ page }) => {
    await openChart(page);
    await expect(page.locator("#cvSymText")).toHaveText("ALGOUSD");
    await page.locator("#cvSymBtn").click();
    await expect(page.locator("#cvSymList li[data-coin]")).toHaveCount(15);
    await page.keyboard.type("eth");
    await expect(page.locator("#cvSymList li[data-coin]")).toHaveCount(1);
    await page.keyboard.press("Enter");
    await expect(page.locator("#cvSymPop")).toBeHidden();
    await expect(page.locator("#cvSymText")).toHaveText("ETHUSD");
    await expect(page.locator("#cvCoin")).toHaveValue("ETH");
    await page.locator("#cvSymBtn").click();
    await page.locator('#cvSymList li[data-coin="ALGO"]').click();
    await expect(page.locator("#cvSymText")).toHaveText("ALGOUSD");
    await page.locator("#cvSymBtn").click();
    await page.keyboard.press("Escape");
    await expect(page.locator("#cvSymPop")).toBeHidden();
  });

  test("a timeframe switch loads that timeframe and the next visit remembers it", async ({ page }) => {
    await openChart(page);
    await page.locator('#cvTfs [data-tf="1h"]').click();
    await page.waitForFunction(() => ChartView.chart.tf === "1h" && ChartView.chart.bars.length > 20 && ChartView.chart.bars[1].time - ChartView.chart.bars[0].time === 3600000);
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.tf === "1h");
    await expect(page.locator('#cvTfs [data-tf="1h"]')).toHaveAttribute("aria-selected", "true");
  });

  test("a timeframe switch keeps the moment in view like TradingView, and the live edge stays live", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const rightTime = () => page.evaluate(() => { const c = ChartView.chart, ts = c.chart.timeScale(), r = ts.getVisibleRange(); return { right: r.to * 1000, last: c.bars[c.bars.length - 1].time }; });
    // the live view: the newest candle is in view after the switch too
    await page.locator('#cvTfs [data-tf="1h"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|1h");
    let v = await rightTime();
    expect(v.right).toBeGreaterThanOrEqual(v.last);
    await page.locator('#cvTfs [data-tf="15m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    // scrolled back: the same moment stays at the right edge
    await page.evaluate(() => { const c = ChartView.chart, ts = c.chart.timeScale(), lr = ts.getVisibleLogicalRange(); ts.setVisibleLogicalRange({ from: lr.from - 300, to: lr.to - 300 }); });
    const before = (await rightTime()).right;
    await page.locator('#cvTfs [data-tf="1h"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|1h");
    v = await rightTime();
    expect(Math.abs(v.right - before)).toBeLessThanOrEqual(2 * 3600000);
    expect(v.right).toBeLessThan(v.last);
  });

  test("replay: pick a candle, step forward, nothing drawn from later candles, back to real time", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const total = await page.evaluate(() => ChartView.chart.bars.length);
    const b = await bar(page, -120), pt = await at(page, b.time, b.close);
    await page.locator("#cvReplay").click();
    await expect(page.locator("#cvReplayPick")).toBeVisible();
    await page.mouse.click(pt.x, pt.y);
    await expect(page.locator("#cvReplayBar")).toBeVisible();
    const check = () => page.evaluate(() => {
      const c = ChartView.chart, last = c.bars[c.bars.length - 1].time, ov = c.state.overlay;
      const times = [...ov.swings.labels.map((l) => l.t), ...ov.breaks.map((x) => x.t2), ...ov.equal.map((x) => x.t2), ...ov.sessions.boxes.map((x) => x.t2)];
      return { last, n: c.bars.length, later: times.filter((t) => t > last).length, ctxLater: Object.values(c.state.ctx).flat().filter((x) => x.time > last).length };
    });
    let r = await check();
    expect(r.last).toBeLessThanOrEqual(b.time);
    expect(r.later).toBe(0); // no drawing from a candle after the replay moment
    expect(r.ctxLater).toBe(0); // no higher-timeframe candle opening after it
    await page.locator("#rpStep").click();
    await page.keyboard.press("Shift+ArrowRight");
    const r2 = await check();
    expect(r2.n).toBe(r.n + 2);
    expect(r2.later).toBe(0);
    await expect(page.locator("#rpTime")).toContainText("Replay");
    await page.locator("#rpExit").click();
    await expect(page.locator("#cvReplayBar")).toBeHidden();
    expect(await page.evaluate(() => ChartView.chart.bars.length)).toBe(total);
  });

  test("a switch swaps candles and drawings together: never the old drawings on the new candles", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    // the higher timeframes answer slower, like on a real network: the window where the old drawings could show
    await page.route(/\/api\/candles\?.*tf=(4h|1d)/, async (route) => { await new Promise((r) => setTimeout(r, 400)); await route.fallback(); });
    await page.waitForTimeout(5200); // past the candle client's 5 s cache, so the switch really asks
    // watch every frame: the overlay drawn must always belong to the candles shown
    await page.evaluate(() => { window.__bad = 0; window.__frames = 0; const tick = () => { const c = ChartView.chart, o = c.state.overlay; window.__frames++; if (o && c.bars.length && o.ema.length && o.ema[o.ema.length - 1].t !== c.bars[c.bars.length - 1].time && o.ema[0].t !== c.bars[0].time) window.__bad++; if (window.__frames < 240) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await page.locator('#cvTfs [data-tf="1h"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|1h");
    await page.locator('#cvTfs [data-tf="4h"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|4h");
    await page.waitForFunction(() => window.__frames >= 60);
    expect(await page.evaluate(() => window.__bad)).toBe(0);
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

  test("legend: the buttons stay a moment after the pointer leaves, and dragging a row reorders the indicators", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const row = page.locator('#cvLegend .lg-row[data-lg="volume"]');
    await row.hover();
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); // leave the legend
    await expect(row.locator('[data-lg-act="gear"]')).toBeVisible(); // still there right after leaving
    await page.waitForTimeout(900);
    await expect(row.locator('[data-lg-act="gear"]')).toBeHidden();
    const before = await page.evaluate(() => Indicators.added());
    const from = await page.locator('#cvLegend .lg-row[data-lg="volume"] .lg-name').boundingBox(), to = await page.locator('#cvLegend .lg-row[data-lg="nexus"]').boundingBox();
    await page.mouse.move(from.x + 5, from.y + from.height / 2); await page.mouse.down();
    await page.mouse.move(to.x + 10, to.y + 3, { steps: 10 }); await page.mouse.up();
    const after = await page.evaluate(() => Indicators.added());
    expect(after[0]).toBe("volume");
    expect(after.slice().sort()).toEqual(before.slice().sort());
    await page.reload();
    await page.waitForFunction(() => typeof Indicators !== "undefined");
    expect((await page.evaluate(() => Indicators.added()))[0]).toBe("volume"); // remembered
  });

  test("every indicator has settings, can be removed and added back, and its settings are remembered", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    // the Nexus settings: switch the swings off; the chart drops them at once and remembers it
    const row = page.locator('#cvLegend .lg-row[data-lg="nexus"]');
    await row.hover();
    await row.locator('[data-lg-act="gear"]').click();
    await expect(page.locator("#indDlg")).toBeVisible();
    await expect(page.locator("#indDlgTitle")).toHaveText("Nexus Trading Indicator");
    await page.locator("#ind-swings").uncheck();
    expect(await page.evaluate(() => ChartView.chart.shown().swings)).toBe(false);
    await page.locator("#indDlgOk").click();
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === "ALGO|15m");
    expect(await page.evaluate(() => ChartView.chart.shown().swings)).toBe(false);
    // Liquidity Swings, a module of Nexus with its own page: change the pivot lookback, Cancel puts it back
    await row.hover(); await row.locator('[data-lg-act="gear"]').click();
    await page.locator('#indDlgBody [data-page="Liquidity Swings"]').click();
    await page.locator("#ind-liq_length").fill("20"); await page.locator("#ind-liq_length").press("Tab");
    expect(await page.evaluate(() => Indicators.values("liquidity").length)).toBe(20);
    await page.locator("#indDlgCancel").click();
    expect(await page.evaluate(() => Indicators.values("liquidity").length)).toBe(14);
    // remove Volume from the legend, add it back from the Indicators menu
    const vol = page.locator('#cvLegend .lg-row[data-lg="volume"]');
    await vol.hover(); await vol.locator('[data-lg-act="remove"]').click();
    await expect(page.locator('#cvLegend .lg-row[data-lg="volume"]')).toHaveCount(0);
    await page.locator("#cvLayersBtn").click();
    await page.locator('#cvLayersPanel [data-ind="volume"]').click();
    await expect(page.locator('#cvLegend .lg-row[data-lg="volume"]')).toHaveCount(1);
  });
});

test.describe("drawings sit on their candles", () => {
  // The bug of 2026-10-03: the map's EMA / RSI points started 3 candles before the first candle, the library counted them as
  // slots of its time axis, and every drawing sat 3 candles to the left of its candle. The map here does exactly that.
  test("every candle and every Nexus drawing sits on its candle's slot", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.overlay && ChartView.chart.state.overlay.swings.labels.length > 0);
    const r = await page.evaluate(() => {
      const c = ChartView.chart, ts = c.chart.timeScale(), b = c.bars;
      let worst = 0;
      for (const bar of b) worst = Math.max(worst, Math.abs(c.xOf(bar.time) - ts.timeToCoordinate(Math.floor(bar.time / 1000))));
      let label = 0;
      for (const l of c.state.overlay.swings.labels) { const x = ts.timeToCoordinate(Math.floor(l.t / 1000)); if (x != null) label = Math.max(label, Math.abs(c.xOf(l.t) - x)); }
      return { slot0: ts.timeToIndex(Math.floor(b[0].time / 1000), false), worst, label };
    });
    expect(r.slot0).toBe(0); // the axis is the candles
    expect(r.worst).toBeLessThan(0.01);
    expect(r.label).toBeLessThan(0.01);
  });

  test("fair value gaps that overlap keep their names apart, and each higher timeframe has its own colour", async ({ page }) => {
    // 2026-10-04: "fvgs overlap, the labels collide and they all have the same style"
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const layout = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, t1 = b[b.length - 30].time, mid = b[b.length - 1].close;
      const box = (text, lo, hi) => ({ type: "box", extendRight: true, t1, top: hi, bottom: lo, fill: "rgba(0,0,0,0.1)", border: "#000", dash: "dashed", middle: "#000", text, textColor: "#000", textSize: 10, bold: true });
      c.layer.set([box("FVG (1H)", mid * 0.999, mid * 1.001), box("FVG (4H)", mid * 0.9992, mid * 1.0012)]); // nearly the same middle
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return c.layer.textLayout;
    });
    expect(layout.map((x) => x.text).sort()).toEqual(["FVG (1H)", "FVG (4H)"]);
    const [a, b] = layout.sort((x, y) => x.top - y.top);
    expect(b.top).toBeGreaterThanOrEqual(a.bottom); // one under the other, not on top of each other
    // the real gaps: the 1H and 4H ones on a 15m chart are drawn in their own colours, the chart's own in the trader's black
    await page.evaluate(() => ChartView.chart.render());
    const colours = await page.evaluate(() => Object.fromEntries(ChartView.chart.state.baseItems.filter((i) => i.type === "box" && /^FVG/.test(i.text || "")).map((i) => [i.text, i.border])));
    for (const [name, col] of Object.entries(colours)) expect(col, name).toBe({ "FVG (15min)": "rgba(0,0,0,1)", "FVG (1H)": "rgba(41,98,255,0.85)", "FVG (4H)": "rgba(156,39,176,0.85)" }[name]);
    expect(Object.keys(colours).length).toBeGreaterThan(0);
    // the 15m gaps on the 5m chart (2026-10-04: "15min fvg is not appearing on the 5min and 1min")
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    const on5 = await page.evaluate(() => ChartView.chart.state.baseItems.filter((i) => i.type === "box" && i.text === "FVG (15min)").map((i) => i.border));
    expect(on5.length).toBeGreaterThan(0);
    expect(on5[0]).toBe("rgba(216,27,96,0.85)");
  });

  test("the legend shows the candle and hides or shows Nexus and Volume like TradingView's eye", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.overlay);
    await expect(page.locator("#cvLegend .lg-sym")).toContainText("ALGO / U.S. Dollar · 15 · Kraken");
    const nexus = page.locator('#cvLegend .lg-row[data-lg="nexus"]');
    await nexus.hover();
    await nexus.locator('[data-lg-act="eye"]').click();
    await expect(page.locator('#cvLegend .lg-row[data-lg="nexus"]')).toHaveClass(/off/);
    const nexusLabels = () => page.evaluate(() => ChartView.chart.state.baseItems.filter((i) => i.type === "label" && /^(HH|HL|LH|LL|High|Low|ChoCH|BOS|EQH|EQL|P4HH|P4HL|PDH|PDL|PWH|PWL)$/.test(i.text)).length);
    expect(await nexusLabels()).toBe(0); // Liquidity Swings stays: it is its own indicator
    await expect(page.locator("#cvTable")).toBeEmpty();
    await page.locator('#cvLegend .lg-row[data-lg="nexus"] [data-lg-act="eye"]').click();
    await expect(page.locator('#cvLegend .lg-row[data-lg="nexus"]')).not.toHaveClass(/off/);
    expect(await nexusLabels()).toBeGreaterThan(0);
  });
});

test.describe("the drawing tools", () => {
  test("the toolbar holds the trader's 7 favorites, the magnet, undo and redo", async ({ page }) => {
    await openChart(page);
    const names = await page.locator("#dtBar button").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label")));
    expect(names).toEqual(["Cursor", "Horizontal ray", "Path", "Rectangle", "Fib retracement", "Long position", "Short position", "Weak magnet", "Undo", "Redo"]);
    await expect(page.locator('#dtBar [data-act="magnet"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("every toolbar icon sits in the centre of its button", async ({ page }) => {
    await openChart(page);
    const off = await page.$$eval("#dtBar button", (bs) => bs.map((x) => { const a = x.getBoundingClientRect(), s = x.querySelector("svg").getBoundingClientRect(); return Math.max(Math.abs(a.left + a.width / 2 - (s.left + s.width / 2)), Math.abs(a.top + a.height / 2 - (s.top + s.height / 2))); }));
    expect(Math.max(...off)).toBeLessThan(0.6);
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

  test("a right click ends the path like TradingView: the path is kept and the cursor is back", async ({ app, page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -30), b2 = await bar(page, -20);
    const p0 = await at(page, b0.time, b0.high), p1 = await at(page, b1.time, b1.low), p2 = await at(page, b2.time, b2.high);
    await page.locator('#dtBar [data-tool="path"]').click();
    await page.mouse.click(p0.x, p0.y); await page.mouse.click(p1.x, p1.y); await page.mouse.click(p2.x, p2.y);
    await page.mouse.click(p2.x + 40, p2.y + 20, { button: "right" });
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    expect(await page.evaluate(() => ChartView.tools.list[0].points.length)).toBe(3);
    await expect(page.locator('#dtBar [data-tool="cursor"]')).toHaveAttribute("aria-pressed", "true");
    // a right click with a tool picked and nothing drawn yet only drops the tool
    await page.locator('#dtBar [data-tool="rect"]').click();
    await page.mouse.click(p1.x, p1.y, { button: "right" });
    await expect(page.locator('#dtBar [data-tool="cursor"]')).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(1);
    // a reload at once (before the delayed save) keeps the drawing: the waiting change is sent when the page closes
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.list.length === 1);
    expect((await (await fetch(app.url + "/api/drawings?coin=ALGO")).json()).drawings.length).toBe(1);
  });

  test("a right click with the cursor opens the quick actions: reset view, remove drawings, hide indicators", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const box = await page.locator("#cvChart").boundingBox();
    await page.locator('#dtBar [data-tool="horzray"]').click();
    await page.mouse.click(box.x + 400, box.y + 200);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    await page.mouse.click(box.x + 500, box.y + 300, { button: "right" });
    await expect(page.locator("#cvCtx")).toBeVisible();
    await expect(page.locator('#cvCtx [data-ctx="clear"]')).toHaveText("Remove 1 drawing");
    await page.locator('#cvCtx [data-ctx="clear"]').click();
    await expect(page.locator("#cvCtx")).toBeHidden();
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0);
    await page.mouse.click(box.x + 500, box.y + 300, { button: "right" });
    await page.locator('#cvCtx [data-ctx="indicators"]').click();
    expect(await page.evaluate(() => ["nexus", "volume"].every((k) => ChartView.chart.layers[k] === false))).toBe(true);
    await page.mouse.click(box.x + 500, box.y + 300, { button: "right" });
    await expect(page.locator('#cvCtx [data-ctx="indicators"]')).toHaveText("Show all indicators");
    await page.keyboard.press("Escape");
    await expect(page.locator("#cvCtx")).toBeHidden();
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

  test("with a tool picked the magnet snaps before the first click, from up to 30 px, to the nearest open, high, low or close", async ({ page }) => {
    await openChart(page);
    // a candle in view, below the legend
    const b = await page.evaluate(() => { const c = ChartView.chart, y = (v) => c.series.priceToCoordinate(v); for (let k = c.bars.length - 10; k > 50; k--) { const x = c.bars[k], xx = c.xOf(x.time); if (xx > 80 && xx < c.chart.timeScale().width() - 80 && y(x.high) > 180) return x; } return null; });
    expect(b).not.toBeNull();
    const hi = await at(page, b.time, b.high);
    await page.locator('#dtBar [data-tool="horzray"]').click();
    await page.mouse.move(hi.x, hi.y + 22); // 22 px under the high: inside the magnet's 30 px
    await page.waitForFunction(() => ChartView.tools.snap);
    const want = await page.evaluate(([bb, py]) => { const c = ChartView.chart, y = (v) => c.series.priceToCoordinate(v); return [bb.open, bb.high, bb.low, bb.close].reduce((a, v) => (Math.abs(y(v) - py) < Math.abs(y(a) - py) ? v : a)); }, [b, (await at(page, b.time, b.high)).y - (await page.locator("#cvChart").boundingBox()).y + 22]);
    expect(await page.evaluate(() => ChartView.tools.snap)).toMatchObject({ t: b.time, p: want });
    await page.mouse.move(hi.x, hi.y - 45); // 45 px above the high, beyond the magnet: no snap
    await page.waitForFunction(() => !ChartView.tools.snap);
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0); // nothing drawn yet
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
    expect((d.points[2].p - d.points[0].p) / (d.points[0].p - d.points[1].p)).toBeCloseTo(1.5, 6); // 1.5 R:R by default
    await page.keyboard.press("Delete");
    await page.waitForFunction(() => ChartView.tools.list.length === 0);
    await page.keyboard.press("Control+z");
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    await page.keyboard.press("Control+y");
    await page.waitForFunction(() => ChartView.tools.list.length === 0);
  });

  test("the drawing defaults equal the trader's TradingView tools (read through the MCP on 2026-10-03)", async ({ page }) => {
    await openChart(page);
    const D = await page.evaluate(() => DrawTools.DEFAULTS);
    expect(D.horzray).toMatchObject({ color: "rgba(247, 82, 95, 1)", width: 1, dash: 0, showPrice: true, fontSize: 10 });
    expect(D.path).toMatchObject({ color: "rgba(0, 0, 0, 1)", width: 2, dash: 0 });
    expect(D.rect).toMatchObject({ border: "rgba(0, 0, 0, 0)", width: 1, dash: 2, fill: "rgba(247, 82, 95, 0.2)", extendRight: true, fontSize: 10, bold: true });
    expect(D.fib.levels.map((l) => l.coeff)).toEqual([0, 0.5, 1, -0.236, -0.618]);
    expect(D.fib).toMatchObject({ width: 2, extendRight: true, showCoeffs: true, showPrices: false, fontSize: 10, trend: { color: "#808080", width: 2, dash: 2 } });
    expect(D.long).toMatchObject({ profit: "rgba(34, 171, 148, 0.22)", stop: "rgba(247, 82, 95, 0.22)", textColor: "#ffffff" });
  });

  test("a drawing has settings (style, coordinates, visibility), lock, hide, shortcuts and copy and paste like TradingView", async ({ page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -20);
    const a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
    await page.keyboard.press("Alt+Shift+R"); // TradingView's rectangle shortcut
    await expect(page.locator('#dtBar [data-tool="rect"]')).toHaveAttribute("aria-pressed", "true");
    await page.mouse.click(a.x + 3, a.y + 3); await page.mouse.click(z.x + 3, z.y - 3);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    // settings: a wider border shows at once; Cancel puts it back; Ok keeps a change
    await page.locator("#dtSet").click();
    await expect(page.locator("#dtDlg")).toBeVisible();
    await page.locator("#dtf-width").selectOption("3");
    expect(await page.evaluate(() => ChartView.tools.list[0].style.width)).toBe(3);
    await page.locator("#dtDlgCancel").click();
    expect(await page.evaluate(() => ChartView.tools.list[0].style.width)).toBe(1);
    await page.locator("#dtSet").click();
    await page.locator('#dtDlg [data-tab="coords"]').click();
    await page.locator("#dtc-0").fill(String(b0.high * 1.01)); await page.locator("#dtc-0").press("Tab");
    await page.locator('#dtDlg [data-tab="vis"]').click();
    await page.locator("#dtv-15m").uncheck();
    await page.locator("#dtDlgOk").click();
    const d = await page.evaluate(() => ChartView.tools.list[0]);
    expect(d.points[0].p).toBeCloseTo(b0.high * 1.01, 8);
    expect(d.vis["15m"]).toBe(false); // switched off on this timeframe: not drawn, not hit
    await page.evaluate(() => { const x = ChartView.tools.list[0]; delete x.vis; });
    // lock: Delete does nothing; unlock, hide, show again from the chart's menu
    await page.mouse.click(a.x + 6, a.y + 6);
    await page.locator("#dtLock").click();
    expect(await page.evaluate(() => ChartView.tools.list[0].locked)).toBe(true);
    await page.keyboard.press("Delete");
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(1);
    await page.locator("#dtLock").click();
    await page.locator("#dtHide").click();
    expect(await page.evaluate(() => ChartView.tools.list[0].hidden)).toBe(true);
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(box.x + 300, box.y + 300, { button: "right" });
    await page.locator('#cvCtx [data-ctx="unhide"]').click();
    expect(await page.evaluate(() => ChartView.tools.list[0].hidden)).toBeUndefined();
    // copy and paste, and Alt+J picks the horizontal ray
    await page.mouse.click(a.x + 6, a.y + 6);
    await page.keyboard.press("Control+c"); await page.keyboard.press("Control+v");
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(2);
    await page.keyboard.press("Alt+j");
    await expect(page.locator('#dtBar [data-tool="horzray"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("Save as default makes the next drawing of that tool use the style, Reset default goes back", async ({ page }) => {
    await openChart(page);
    const box = await page.locator("#cvChart").boundingBox();
    const ray = async (y) => { await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(box.x + 400, box.y + y); };
    await ray(150);
    await page.locator("#dtWidth").selectOption("3");
    await page.locator("#dtTpl").selectOption("__save");
    await ray(250);
    expect(await page.evaluate(() => ChartView.tools.list[1].style.width)).toBe(3);
    await page.locator("#dtTpl").selectOption("__reset");
    await ray(350);
    expect(await page.evaluate(() => ChartView.tools.list[2].style.width)).toBe(1);
  });

  test("a drawing made on 5m sits on the candle that contains its points on every timeframe, like TradingView", async ({ page }) => {
    await openChart(page);
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    const b0 = await bar(page, -40), b1 = await bar(page, -20);
    const a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
    await page.locator('#dtBar [data-tool="rect"]').click();
    await page.mouse.click(a.x, a.y); await page.mouse.click(z.x, z.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    for (const tf of ["15m", "1h", "4h", "1d", "5m"]) {
      await page.locator(`#cvTfs [data-tf="${tf}"]`).click();
      await page.waitForFunction((t) => ChartView.chart.state.ready === "ALGO|" + t, tf);
      const r = await page.evaluate(() => {
        const c = ChartView.chart, ts = c.chart.timeScale(), d = ChartView.tools.list[0], b = c.bars;
        return d.points.map((q) => { let i = 0; for (let k = 0; k < b.length; k++) if (b[k].time <= q.t) i = k; const ms = c.tfMs(); return { x: c.xOf(q.t), want: b[i].time + ms > q.t ? ts.timeToCoordinate(Math.floor(b[i].time / 1000)) : null }; }); // only where the candle that contains the point exists
      });
      for (const q of r) if (q.want != null) expect(Math.abs(q.x - q.want), `${tf}: x ${q.x} want ${q.want}`).toBeLessThan(0.5);
    }
  });

  test("drawings stay with their coin: switching to another coin and back, and a reload, keep every one", async ({ app, page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -25), p0 = await at(page, b0.time, b0.high), p1 = await at(page, b1.time, b1.low);
    await page.locator('#dtBar [data-tool="rect"]').click(); await page.mouse.click(p0.x, p0.y); await page.mouse.click(p1.x, p1.y);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(p1.x, p1.y);
    await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(p0.x, p0.y + 20);
    await page.waitForFunction(() => ChartView.tools.list.length === 3);
    await page.locator("#cvSymBtn").click(); await page.keyboard.type("eth"); await page.keyboard.press("Enter");
    await page.waitForFunction(() => ChartView.chart.coin === "ETH");
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0); // ETH has its own
    await page.locator("#cvSymBtn").click(); await page.keyboard.type("algo"); await page.keyboard.press("Enter");
    await page.waitForFunction(() => ChartView.chart.coin === "ALGO" && ChartView.tools.list.length === 3);
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.list.length === 3);
    expect((await (await fetch(app.url + "/api/drawings?coin=ALGO")).json()).drawings.length).toBe(3);
  });

  test("hovering a drawing shows its anchor points and the move cursor, like TradingView", async ({ page }) => {
    await openChart(page);
    const b0 = await bar(page, -40), b1 = await bar(page, -20), a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
    await page.locator('#dtBar [data-tool="rect"]').click(); await page.mouse.click(a.x, a.y); await page.mouse.click(z.x, z.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(box.x + 60, box.y + box.height - 60); // deselect
    await page.mouse.move((a.x + z.x) / 2, (a.y + z.y) / 2);
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("move");
    expect(await page.evaluate(() => ChartView.tools.hovered && ChartView.tools.hovered.tool)).toBe("rect");
    await page.mouse.move(a.x, a.y);
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("pointer");
  });

  test("a fib is grabbed by its lines only; the gaps between its levels stay free for the chart", async ({ page }) => {
    await openChart(page);
    const b0 = await bar(page, -50), b1 = await bar(page, -20), a = await at(page, b0.time, b0.low), z = await at(page, b1.time, b1.high);
    await page.locator('#dtBar [data-tool="fib"]').click(); await page.mouse.click(a.x, a.y); await page.mouse.click(z.x, z.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(box.x + 60, box.y + box.height - 60); // deselect
    const ys = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(), pa = d.points[0].p, pb = d.points[1].p; return [0, 0.5].map((k) => r.top + c.series.priceToCoordinate(pb + (pa - pb) * k)); });
    const x = a.x + 8; // near the left end: the trend line and the handles are at level 1 there, far from the gap between 0 and 0.5
    await page.mouse.move(x, (ys[0] + ys[1]) / 2); // between the 0 and 0.5 levels
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("");
    await page.mouse.move(x, ys[1]); // on the 0.5 level
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("move");
  });

  test("a position resizes from its right edge, not only its small handle", async ({ page }) => {
    await openChart(page);
    const b = await bar(page, -60), p0 = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(p0.x, p0.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const g = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[3].t), y: r.top + c.series.priceToCoordinate((d.points[0].p + d.points[2].p) / 2), t: d.points[3].t }; });
    await page.mouse.move(g.x, g.y); // on the right edge, halfway up the target zone
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("ew-resize");
    await page.mouse.down(); await page.mouse.move(g.x + 120, g.y, { steps: 8 }); await page.mouse.up();
    expect(await page.evaluate(() => ChartView.tools.list[0].points[3].t)).toBeGreaterThan(g.t);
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

test.describe("Kraken unreachable", () => {
  // 2026-10-04: a company proxy's certificate made the server's Kraken calls fail; the page lost the candles and the Nexus table
  // showed "-" everywhere with no word why. Now the stored candles still draw and the header says the newest may be missing.
  test("the chart still draws the stored candles and says the newest may be missing, until a full answer comes", async ({ page }) => {
    page.upstreamDown = "Kraken could not be reached: certificate verify failed";
    await openChart(page);
    await expect(page.locator("#cvUpstream")).toBeVisible();
    await expect(page.locator("#cvUpstream")).toContainText("Kraken could not be reached");
    expect(await page.evaluate(() => ChartView.chart.bars.length)).toBeGreaterThan(50);
    page.upstreamDown = null;
    await page.locator('#cvTfs [data-tf="1h"]').click();
    await expect(page.locator("#cvUpstream")).toBeHidden();
  });
});

test.describe("review mode (web/review.html opens the chart in a frame)", () => {
  // 2026-10-04, the trader: the review's replay could not move forward (the frame held no candles after the decision), "Jump to
  // real time" put today's live candle at the end of a past chart, the target was off the chart. Review mode loads the setup's
  // whole day, starts the replay at the setup's candle, never connects the live feed, keeps stop and target in view, and replays
  // to a moment when the review page asks (no reload).
  const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000), END = ASOF - 30 * 60000;
  const url = (o = {}) => "/?" + new URLSearchParams(Object.assign({ asof: END, review: "1", coin: "ALGO", tf: "15m", at: AT, end: END, side: 1, entry: 0.0968, stop: 0.0935, target: 0.104 }, o)) + "#tab=chart";
  const lastBar = (page) => page.evaluate(() => { const b = ChartView.chart.state.bars; return b[b.length - 1].time; });
  test("blind at the setup's candle, forward through the trade, never a live candle, stop and target in view, no way out of the replay", async ({ page, socket }) => {
    await page.goto(url());
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
    expect(await lastBar(page)).toBe(AT - 900000); // the setup's own candle (it closed at AT)
    await page.locator("#rpStep").click();
    expect(await lastBar(page)).toBe(AT); // the replay moves into the trade
    const live = Date.now() - (Date.now() % 900000);
    socket.ohlc("ALGO/USD", 15, { time: live, open: 1, high: 1, low: 1, close: 1 }); // a live candle must never land here
    // a review is always a replay: no way out (no Jump to real time, no Replay toggle, Escape does nothing)
    await expect(page.locator("#rpExit")).toBeHidden();
    await expect(page.locator("#cvReplay")).toBeHidden();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => ChartView.chart.replay.on)).toBe(true);
    // one setup: no coin picker, no Indicators; "Back to the entry" resets the replay
    await expect(page.locator("#cvLayersBtn")).toBeHidden();
    await page.locator("#cvSymBtn").click({ force: true });
    await expect(page.locator("#cvSymPop")).toBeHidden();
    await page.getByRole("button", { name: "Back to the entry" }).click();
    await page.waitForFunction((t) => { const b = ChartView.chart.state.bars; return b[b.length - 1].time === t; }, AT - 900000);
    expect(await lastBar(page)).toBeLessThan(Date.now() - 86400000); // history only (the replay may load past END)
    expect(await page.evaluate((t) => ChartView.chart.state.bars.some((b) => b.time === t), live)).toBe(false);
    const inView = await page.evaluate(() => { const c = ChartView.chart, h = document.getElementById("cvChart").clientHeight; return [0.0935, 0.104].every((p) => { const y = c.series.priceToCoordinate(p); return y !== null && y >= 0 && y <= h; }); });
    expect(inView).toBe(true);
  });
  test("the review page replays to a moment without reloading the chart", async ({ page }) => {
    await page.goto(url());
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
    await page.evaluate(() => { window.__same = true; });
    await page.evaluate((t) => window.postMessage({ review: "show", until: t }, location.origin), AT + 2 * 3600000);
    await page.waitForFunction((t) => { const b = ChartView.chart.state.bars; return b[b.length - 1].time >= t - 900000; }, AT + 2 * 3600000);
    expect(await page.evaluate(() => window.__same)).toBe(true); // the same page: no reload
  });
});

test.describe("replay you can steer (the trader, 2026-10-04)", () => {
  // "when I change timeframes to look deeper" the replay ended; "it's blocked middle way" (Play stopped at the end of the loaded
  // candles); a chart of the past took its higher timeframes from today. The replay now keeps its moment and its play across a
  // timeframe switch, loads the next candles when it reaches the end, and a past chart's higher timeframes belong to that past.
  const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000), END = AT + 2 * 3600000;
  const url = (o = {}) => "/?" + new URLSearchParams(Object.assign({ asof: END, review: "1", coin: "ALGO", tf: "15m", at: AT, end: END, side: 1, entry: 0.0968, stop: 0.0935, target: 0.104 }, o)) + "#tab=chart";
  const lastBar = (page) => page.evaluate(() => { const b = ChartView.chart.state.bars; return b[b.length - 1].time; });
  const ready = (page, key) => page.waitForFunction((key) => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === key && ChartView.chart.replay.on, key);

  test("a timeframe switch keeps the replay's moment and its play", async ({ page }) => {
    await page.goto(url());
    await ready(page, "ALGO|15m");
    await page.locator("#rpStep").click(); await page.locator("#rpStep").click(); // two candles into the trade: 30 minutes after AT
    const moment = AT + 30 * 60000;
    expect(await lastBar(page)).toBe(moment - 900000);
    await page.locator("#rpPlay").click();
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await ready(page, "ALGO|5m");
    const t5 = await lastBar(page);
    expect(t5).toBeGreaterThanOrEqual(moment - 300000); // the same moment (or a little later: it keeps playing), not back at AT
    expect(await page.evaluate(() => ChartView.chart.replay.state().playing)).toBe(true);
  });

  test("the replay moment never moves when the timeframe goes up and down; a higher timeframe shows its forming candle", async ({ page }) => {
    // 2026-10-04: blind at 14:45 on 15m, then 1h, 4h, 5m: the moment fell to 12:00 (the close of the last finished 4h candle)
    await page.goto(url());
    await ready(page, "ALGO|15m");
    const moment = AT; // blind: the setup's candle closed at AT
    const at15 = await page.evaluate(() => ChartView.chart.replay.state().moment);
    expect(at15).toBe(moment);
    for (const [tf, key] of [["1h", "ALGO|1h"], ["4h", "ALGO|4h"], ["5m", "ALGO|5m"], ["15m", "ALGO|15m"]]) {
      await page.locator(`#cvTfs [data-tf="${tf}"]`).click();
      await ready(page, key);
      await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, moment);
    }
    // back on 15m: the setup's candle is the last one again
    expect(await lastBar(page)).toBe(moment - 900000);
    // on 4h the last candle is the one forming at the moment, its close the price at the moment
    await page.locator('#cvTfs [data-tf="4h"]').click();
    await ready(page, "ALGO|4h");
    const four = await page.evaluate((m) => { const b = ChartView.chart.state.bars, last = b[b.length - 1]; return { open: last.time, close: last.close, ok: last.time <= m && m < last.time + 4 * 3600000 }; }, moment);
    expect(four.ok).toBe(true);
    const at15close = ALGO.m15.find((c) => c.time === moment - 900000).close;
    expect(four.close).toBeCloseTo(at15close, 10);
  });

  test("a timeframe switch draws the replay once: the first drawing already holds the forming candle", async ({ page }) => {
    // 2026-10-04: after a switch the chart drew the last closed candle, then ~50 ms later the forming one, so every Nexus level
    // and break was drawn twice and moved under the trader's eyes
    await page.goto(url());
    await ready(page, "ALGO|15m");
    await page.evaluate(() => {
      window.__seen = new Set();
      const tick = () => { const c = ChartView.chart, b = c.state.bars; if (c.state.ready === "ALGO|4h" && c.replay.on && b.length) window.__seen.add(b[b.length - 1].time); requestAnimationFrame(tick); };
      tick();
    });
    await page.locator('#cvTfs [data-tf="4h"]').click();
    await ready(page, "ALGO|4h");
    await page.waitForTimeout(800);
    const seen = await page.evaluate(() => [...window.__seen]);
    expect(seen).toEqual([AT - (AT % (4 * 3600000))]); // only the 4h candle forming at the moment, from the first frame on
  });

  test("the Nexus table shows the state at the replay moment, the same on every timeframe, its killzone then", async ({ page }) => {
    // 2026-10-04: at load the table read today's candles (the replay was not on yet) and kept them; KZ read the real clock
    const table = () => page.evaluate(() => [...document.querySelectorAll("#cvTable tbody tr")].map((tr) => [...tr.cells].map((td) => { const s = td.querySelector("span"); return s ? ({ up: 1, down: -1, flat: 0 })[s.className] ?? null : td.textContent.trim(); })));
    // the expected rows, computed here: each timeframe's candles closed by the moment, its forming candle from a lower timeframe
    const expected = () => page.evaluate(async (m) => {
      const base = { "1w": "1h", "1d": "15m", "4h": "5m", "1h": "1m", "15m": "1m", "5m": "1m", "1m": null }, out = [];
      for (const tf of ["1w", "1d", "4h", "1h", "15m", "5m", "1m"]) {
        const ms = CandleClient.TF_MS[tf], open = tf === "1w" ? Math.floor((m - 4 * 86400000) / ms) * ms + 4 * 86400000 : Math.floor(m / ms) * ms;
        const got = await CandleClient.get("ALGO", tf, open - 1000 * ms, open, false).catch(() => null); // the e2e Kraken has no 1m or 1w
        if (!got) { out.push([null, null, null]); continue; }
        const bars = got.bars.filter((b) => b.time < open);
        if (m > open && base[tf]) {
          const l = ((await CandleClient.get("ALGO", base[tf], open, m, false).catch(() => null)) || { bars: [] }).bars.filter((x) => x.time >= open && x.time + CandleClient.TF_MS[base[tf]] <= m);
          if (l.length) bars.push({ time: open, open: l[0].open, high: Math.max(...l.map((x) => x.high)), low: Math.min(...l.map((x) => x.low)), close: l[l.length - 1].close });
        }
        if (bars.length < 3) { out.push([null, null, null]); continue; }
        const r = NexusConcepts.mapAt(NexusConcepts.events(bars, tf, ["swing", "internal"]), NexusConcepts.series(bars, tf), Infinity);
        out.push([r.internal ?? null, r.swingBias ?? null, r.ema ?? null]);
      }
      out.push(NexusOverlay.SETTINGS.sessions.filter((x) => NexusOverlay.inSession(m, x)).map((x) => x.name).join(" / ") || "-");
      return out;
    }, AT);
    const shown = async () => { const t = await table(); return t.slice(0, 7).map((r) => r.slice(1)).concat([t[7] ? t[7][1] : null]); };
    const today = []; // a chart of the past never asks for today's candles (the forming candle of now)
    page.on("request", (r) => { if (r.url().includes("/api/candles") && r.url().includes("forming=1")) today.push(r.url()); });
    await page.goto(url({ asof: END + 3 * 86400000 })); // today is three days later
    await ready(page, "ALGO|15m");
    const want = await expected();
    await expect.poll(shown, { timeout: 5000 }).toEqual(want);
    for (const tf of ["1h", "4h", "5m", "15m"]) {
      await page.locator(`#cvTfs [data-tf="${tf}"]`).click();
      await ready(page, `ALGO|${tf}`);
      await expect.poll(shown, { timeout: 5000 }).toEqual(want);
    }
    expect(today).toEqual([]);
  });

  test("Pause works while the replay plays fast: a real click with the button held a moment", async ({ page }) => {
    // 2026-10-04: "play and pause buttons are buggy": every step rewrote the button's icon, so a click held across a step was
    // lost (7 of 7 on the real server at 10 candles a second)
    await page.goto(url());
    await ready(page, "ALGO|15m");
    await page.selectOption("#rpSpeed", "10");
    const box = await page.locator("#rpPlay").boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    const click = async () => { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up(); };
    for (let k = 0; k < 3; k++) {
      await click(); await page.waitForTimeout(300);
      expect(await page.evaluate(() => ChartView.chart.replay.state().playing), `play ${k}`).toBe(true);
      await click(); await page.waitForTimeout(300);
      expect(await page.evaluate(() => ChartView.chart.replay.state().playing), `pause ${k}`).toBe(false);
    }
    // the bar stays put while playing: the button under the pointer never moves
    const xs = new Set();
    await page.evaluate(() => ChartView.chart.replay.play(10));
    for (let k = 0; k < 10; k++) { xs.add(Math.round((await page.locator("#rpPlay").boundingBox()).x)); await page.waitForTimeout(90); }
    await page.evaluate(() => ChartView.chart.replay.pause());
    expect([...xs]).toHaveLength(1);
  });

  test("the replay goes on past the candles it first loaded", async ({ page }) => {
    await page.goto(url());
    await ready(page, "ALGO|15m");
    await page.evaluate((t) => ChartView.chart.replay.start(t), END - 2 * 900000); // two candles before the end of what was loaded
    for (let i = 0; i < 6; i++) { await page.locator("#rpStep").click(); await page.waitForTimeout(150); }
    await page.waitForFunction((end) => ChartView.chart.state.bars[ChartView.chart.state.bars.length - 1].time >= end, END);
  });

  test("a chart of the past takes its higher timeframes from that past, not from today", async ({ page }) => {
    await openChart(page); // the normal chart, the clock at the fixture's moment
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const until = ASOF - 3 * 86400000;
    await page.evaluate((until) => ChartView.chart.load("ALGO", "15m", { until }), until);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const ctx = await page.evaluate(() => Object.fromEntries(Object.entries(ChartView.chart.state.ctx).map(([k, l]) => [k, l.length ? l[l.length - 1].time : null])));
    expect(Object.values(ctx).some((t) => t !== null)).toBe(true);
    for (const [k, t] of Object.entries(ctx)) if (t !== null) expect(t, k).toBeLessThanOrEqual(until);
  });
});

test.describe("the review page: the trader corrects the trade and teaches the system", () => {
  test.use({ serverEnv: { NEXUS_CLAUDE_CMD: path.join(__dirname, "fake-claude.py") } });
  test("drag the position, send what is wrong, Claude answers, reset starts the setup over; the trader's drawings stay untouched", async ({ page, app }) => {
    const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000);
    const setup = { id: `sweep|ALGO|15m|${AT}`, set: "sweep", setTitle: "Sweep", coin: "ALGO", kz: "London", trigTf: "15m", t: AT, side: 1, entry: 0.0968, stop: 0.0955, target: 0.0990, targetName: "PDH", plannedR: 1.7, outcome: { R: 1.6, exit: "target", mins: 60 }, level: "Asia low", levelKind: "Asia", sweepAt: AT - 1800000, ctx: { w: "with", d: "with", h4: "with", h1: "against", i4: "with", i1: "against", align: 1, ema1h: "with", ema15: "with", zone4h: "discount", poi: "none", prevKz: "against", hourBefore: "flat", firstTaken: "Asia low", stopPct: "0.6-1" } };
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "review-sample.json"), JSON.stringify({ madeAt: "test", setups: [setup] }));
    await page.goto("/review.html");
    await expect(page.locator("#rvPos")).toContainText("The rules' position", { timeout: 20000 });
    // the chart's own position, dragged: a farther target for the buy
    const frame = page.frames().find((f) => f.url().includes("review=1"));
    const box = await page.locator("#rvFrame").boundingBox();
    const h = await frame.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list.find((x) => x.tool === "long"), r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[2].t), y: r.top + c.series.priceToCoordinate(d.points[2].p) }; });
    await page.mouse.move(box.x + h.x, box.y + h.y); await page.mouse.down(); await page.mouse.move(box.x + h.x, box.y + h.y - 30, { steps: 6 }); await page.mouse.up();
    await expect(page.locator("#rvPos")).toContainText("Your position");
    // the call, then teaching
    await page.getByRole("button", { name: "Skip it" }).click();
    await page.getByRole("button", { name: "Not real liquidity" }).click(); // the reasons show for a skip
    await page.locator("#rvMsg").fill("The real liquidity was the Asia low, not this swing.");
    // Claude phrases the notes: a suggestion, the trader's text kept unless they use it
    await page.getByRole("button", { name: "Help me phrase it" }).click();
    await expect(page.locator("#rvPhrase")).toContainText("What I understood", { timeout: 20000 });
    await page.getByRole("button", { name: "Keep mine" }).click();
    await expect(page.locator("#rvMsg")).toHaveValue("The real liquidity was the Asia low, not this swing.");
    await page.getByRole("button", { name: "Help me phrase it" }).click();
    await page.getByRole("button", { name: "Use this" }).click();
    await expect(page.locator("#rvMsg")).toHaveValue(/What I understood/);
    await page.locator("#rvMsg").fill("The real liquidity was the Asia low, not this swing.");
    // the conversation: its own reply box; the chart as the trader sees it goes with the message
    await page.locator("#rvAsk").fill("The real liquidity was the Asia low, not this swing.");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.locator("#rvConv")).toContainText("you moved the position", { timeout: 20000 });
    await expect(page.locator("#rvConv")).toContainText("The chart: seen with the table and the position");
    await expect(page.locator("#rvAsk")).toHaveValue("");
    // agree on Claude's conclusion: kept with the review
    await page.getByRole("button", { name: "Agree on this" }).click();
    await expect(page.locator("#rvConcl")).toContainText("skip when the sweep is not the Asia low");
    await expect.poll(() => page.evaluate(() => fetch("/api/lab/review").then((r) => r.json()).then((d) => Object.values(d.labels)[0].conclusion))).toBe("skip when the sweep is not the Asia low");
    await expect(page.locator("#rvConv")).toContainText("the sweep must take the Asia low");
    const saved = await page.evaluate(() => fetch("/api/lab/review").then((r) => r.json()).then((d) => Object.values(d.labels)[0]));
    expect(saved.position.target).toBeGreaterThan(0.0990);
    expect(saved.dialog.length).toBe(2);
    const drawings = await page.evaluate(() => fetch("/api/drawings?coin=ALGO").then((r) => r.json()).then((d) => d.drawings));
    expect(drawings).toEqual([]); // the review's position never reaches the trader's own drawings
    // done only when submitted (2026-10-04): a draft until then; the chosen answer clicked again clears it; a change after a
    // submit asks for a new one; there is no "Start over"
    await expect(page.getByRole("button", { name: "Start over" })).toHaveCount(0);
    await expect(page.locator("#rvCount")).toContainText("0 of 1 submitted");
    await page.getByRole("button", { name: "Submit review" }).click();
    await expect(page.getByRole("button", { name: "Submitted" })).toBeDisabled();
    await expect(page.locator("#rvCount")).toContainText("1 of 1 submitted");
    expect(await page.evaluate(() => fetch("/api/lab/review").then((r) => r.json()).then((d) => Object.values(d.labels)[0].submitted))).toBe(true);
    await page.getByRole("button", { name: "Skip it" }).click(); // clicked again: cleared, the setup is open again
    await expect(page.getByRole("button", { name: "Skip it" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: "Submit review" })).toBeDisabled(); // take or skip first
    await expect(page.locator("#rvCount")).toContainText("0 of 1 submitted");
    await expect(page.locator("#rvConv")).toContainText("the sweep must take the Asia low"); // the conversation stays
  });
  test("only a submitted answer is counted, and Previous and Next walk every setup in order whatever the list shows", async ({ page, app }) => {
    // 2026-10-04: an empty label (left by starting over) counted as answered, and on "Setup 2 of 144" Previous said "This is the
    // first one" because the list hid the answered first setup
    const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000);
    const one = (k) => ({ id: `sweep|ALGO|15m|${AT - k * 900000}`, set: "sweep", coin: "ALGO", kz: "London", trigTf: "15m", t: AT - k * 900000, side: 1, entry: 0.0968, stop: 0.0955, target: 0.0990, targetName: "PDH", plannedR: 1.7, outcome: { R: 1.6, exit: "target", mins: 60 }, level: "Asia low", levelKind: "Asia", ctx: {} });
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "review-sample.json"), JSON.stringify({ madeAt: "test", setups: [one(2), one(1)] }));
    fs.writeFileSync(path.join(app.dir, "lab", "labels.json"), JSON.stringify({ [one(1).id]: { mine: null, decision: "take", reason: "", notes: "", submitted: true, at: 1 }, [one(2).id]: { mine: null, decision: "skip", reason: "", notes: "", at: 1 } }));
    await page.goto("/review.html");
    await expect(page.locator("#rvCount")).toContainText("1 of 2 submitted");
    await expect(page.locator(".rv-step")).toContainText("Setup 1 of 2"); // the draft is still to do, so it opens first
    await page.getByRole("button", { name: "Next setup" }).click();
    await expect(page.locator(".rv-step")).toContainText("Setup 2 of 2"); // the answered one, though the list hides it
    await page.getByRole("button", { name: "Previous" }).click();
    await expect(page.locator(".rv-step")).toContainText("Setup 1 of 2");
  });
  test("the review page never scrolls as a whole: the list, the panel and the chart scroll inside their columns", async ({ page, app }) => {
    // 2026-10-04: a hidden label in the panel (position absolute, no positioned parent) made the page 1785 px tall in 745
    const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000);
    const one = (k) => ({ id: `sweep|ALGO|15m|${AT - k * 900000}`, set: "sweep", coin: "ALGO", kz: "London", trigTf: "15m", t: AT - k * 900000, side: 1, entry: 0.0968, stop: 0.0955, target: 0.0990, targetName: "PDH", plannedR: 1.7, outcome: { R: 1.6, exit: "target", mins: 60 }, level: "Asia low", levelKind: "Asia", ctx: {} });
    fs.mkdirSync(path.join(app.dir, "lab"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "lab", "review-sample.json"), JSON.stringify({ madeAt: "test", setups: Array.from({ length: 30 }, (_, k) => one(k + 1)) }));
    const long = "The 15m drew a CHoCH and most of the bias agreed, but the 1H and 4H had just made a low and took a real level below. ".repeat(4);
    fs.writeFileSync(path.join(app.dir, "lab", "labels.json"), JSON.stringify({ [one(1).id]: { mine: null, decision: "skip", reason: "", notes: long, at: 1, dialog: [1, 2, 3, 4].map((k) => ({ from: k % 2 ? "trader" : "claude", text: long, at: k })) } })); // a long conversation: the panel is taller than the window
    for (const [w, h] of [[1600, 745], [1280, 650]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto("/review.html");
      await expect(page.locator("#rvAsk")).toBeAttached({ timeout: 20000 });
      const m = await page.evaluate(() => ({ doc: document.scrollingElement.scrollHeight, inner: innerHeight, wide: document.scrollingElement.scrollWidth > innerWidth }));
      expect(m.doc, `${w}x${h}`).toBeLessThanOrEqual(m.inner);
      expect(m.wide).toBe(false);
    }
  });
});
