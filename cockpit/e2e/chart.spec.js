// The Chart tab: the Lightweight Charts chart with the Nexus layers, the coin and timeframe, the remembered choice, the
// watchlist, the legend and the indicators, on a computer, a tablet and a phone. The drawing tools are in
// chart-drawings.spec.js, the replay in chart-replay.spec.js.
const { test, expect, expectNoViolations, hasHorizontalOverflow, SYS, ASOF } = require("./fixtures");
const { chartStart, openChart, at, bar } = require("./chart-helpers");

test.beforeEach(chartStart);

test.describe("the chart", () => {
  test("the watchlist: every market in Majors, Altcoins, Meme coins, Metals, Energy and Indices with Kraken's ticker, a click and the keys open a coin, it sorts, resizes, folds and remembers", async ({ page, socket }) => {
    // TradingView's right panel
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const rows = page.locator("#wlTable tbody tr:not(.wl-sec)");
    const N = await page.evaluate(() => NexusMarkets.COINS.length);
    expect(N).toBe(73);
    await expect(rows).toHaveCount(N);
    await expect(page.locator("#wlTable .wl-sec")).toHaveText(["Majors", "Altcoins", "Meme coins", "Metals", "Energy", "Indices"]);
    await expect(page.locator('#wlTable tr[aria-current="true"]')).toHaveAttribute("data-coin", "ALGO");
    // the ticker fills the row: last, 24h change (its colour says the direction), 24h volume in dollars
    await expect.poll(() => socket.subscriptions.filter((s) => s.channel === "ticker").length).toBeGreaterThanOrEqual(66);
    // every spot coin has its ticker, and the watchlist asked for all of them in one message
    expect(new Set(socket.subscriptions.filter((s) => s.channel === "ticker").map((s) => s.symbol[0])).size).toBe(66);
    expect(socket.sent.filter((m) => m.method === "subscribe" && m.params.channel === "ticker" && m.params.symbol.length === 66)).toHaveLength(1);
    await expect.poll(() => socket.futures.filter((m) => m.event === "subscribe").flatMap((m) => m.product_ids).sort()).toEqual(["PF_BRENTOILUSD", "PF_NATGASUSD", "PF_US100USD", "PF_WTIOILUSD", "PF_XAGUSD", "PF_XAUUSD", "PF_XCUUSD"]);
    socket.emit({ channel: "ticker", type: "update", data: [{ symbol: "BTC/USD", last: 82741.7, change_pct: -1.25, volume: 1234.5, vwap: 82000 }] });
    const btc = page.locator('#wlTable tr[data-coin="BTC"]');
    await expect(btc.locator('[data-k="last"]')).toHaveText("82,741.7");
    await expect(btc.locator('[data-k="change"]')).toHaveText("-1.25%");
    await expect(btc.locator('[data-k="change"]')).toHaveClass(/down/);
    await expect(btc.locator('[data-k="volume"]')).toHaveText("$101.2M");
    // a futures market's price comes on Kraken's futures socket, at the decimals the prop platform shows (gold: 1)
    socket.futuresEmit({ feed: "ticker", product_id: "PF_XAUUSD", last: 3837.14, change: -1.06, high: 3881.88, low: 3765.41, volumeQuote: 2424590.38 });
    const gold = page.locator('#wlTable tr[data-coin="GOLD"]');
    await expect(gold.locator('[data-k="last"]')).toHaveText("3,837.1");
    await expect(gold.locator('[data-k="change"]')).toHaveText("-1.06%");
    expect(await page.evaluate(() => { const s = document.getElementById("wlScroll"); return s.scrollWidth <= s.clientWidth; })).toBe(true); // no sideways scroll
    // a click opens the coin on the chart; Down opens the next
    await btc.locator(".wl-coin").click();
    await expect(page.locator("#cvCoin")).toHaveValue("BTC"); // the coin switched (the test Kraken has candles of ALGO only)
    await expect(page.locator('#wlTable tr[aria-current="true"]')).toHaveAttribute("data-coin", "BTC");
    // 2026-11-15: the row just clicked looks selected under the mouse too (blue, its bar on the left), never only hovered,
    // and one row only carries the bar
    const look = (c) => page.locator(`#wlTable tr[data-coin="${c}"]`).evaluate((r) => [getComputedStyle(r).backgroundColor, getComputedStyle(r.querySelector("th")).boxShadow]);
    expect(await page.locator('#wlTable tr[data-coin="BTC"]').evaluate((r) => r.matches(":hover"))).toBe(true);
    const [bg, bar] = await look("BTC");
    expect(bg).toBe("rgb(227, 239, 253)");
    expect(bar).toContain("inset");
    expect((await look("ALGO"))[1]).toBe("none");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator("#cvCoin")).toHaveValue("ETH");
    // a header sorts: by the 24h change, the biggest first
    socket.emit({ channel: "ticker", type: "update", data: [{ symbol: "ETH/USD", last: 3000, change_pct: 4.5, volume: 10, vwap: 3000 }] });
    await page.locator('#wlTable [data-sort="change"]').click();
    await expect(page.locator("#wlTable thead th").nth(2)).toHaveAttribute("aria-sort", "descending");
    await expect(page.locator("#wlTable tbody").first().locator("tr:not(.wl-sec)").first()).toHaveAttribute("data-coin", "ETH");
    await page.locator('#wlTable tr[data-coin="ALGO"] .wl-coin').click(); // back to the coin the test Kraken has
    // the width: dragged (left widens), kept between 220 and 480, double click resets; Alt+B folds; all of it remembered
    const w = () => page.locator("#cvSide").evaluate((el) => Math.round(el.getBoundingClientRect().width));
    expect(await w()).toBe(300);
    const g = await page.locator("#wlGrip").boundingBox();
    await page.mouse.move(g.x + 2, g.y + 100); await page.mouse.down(); await page.mouse.move(g.x - 98, g.y + 100, { steps: 5 }); await page.mouse.up();
    expect(await w()).toBe(400);
    await page.mouse.move(g.x - 98, g.y + 100); await page.mouse.down(); await page.mouse.move(g.x - 600, g.y + 100, { steps: 5 }); await page.mouse.up();
    expect(await w()).toBe(480);
    await page.locator("#wlGrip").dblclick();
    expect(await w()).toBe(300);
    await page.keyboard.press("Alt+b");
    await expect(page.locator("#wlFold")).toHaveAttribute("aria-expanded", "false");
    expect(await w()).toBe(40);
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.bars.length > 50);
    await expect(page.locator("#wlFold")).toHaveAttribute("aria-expanded", "false");
    await page.locator("#wlFold").click();
    expect(await w()).toBe(300);
    // the chart keeps its room: nothing scrolls sideways
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("the crosshair says the date and time past the last candle too, as TradingView: the open of the candle that will stand there, in the time axis", async ({ page }) => {
    // the trader: "when the crosshair ... it should show date and time down ... even after last candle, timeline should be
    // complete, check TradingView what it does"
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart && String(ChartView.chart.state.ready).includes("|"));
    // the last candle in the middle of the view: the time axis goes on past it with its own marks (empty slots ahead)
    await page.evaluate(() => { const C = ChartView.chart, ts = C.chart.timeScale(), b = C.state.bars, o = ts.timeToIndex(Math.floor(b[0].time / 1000), false); ts.setVisibleLogicalRange({ from: o + b.length - 60, to: o + b.length + 60 }); });
    await page.waitForTimeout(300); // the library applies a view on its next frame
    const axis = await page.evaluate(() => { const C = ChartView.chart, ts = C.chart.timeScale(), b = C.state.bars; const right = ts.coordinateToTime(ts.width() - 4); return { right: right == null ? null : right * 1000, last: b[b.length - 1].time, slot: C.tfMs() }; });
    expect(axis.right).not.toBeNull();
    expect(axis.right).toBeGreaterThan(axis.last + 40 * axis.slot); // the axis holds times far past the last candle
    // the crosshair past the last candle names the open of the candle that will stand there (the library's own label)
    await page.evaluate(() => { window.__xt = null; ChartView.chart.chart.subscribeCrosshairMove((q) => { window.__xt = q && q.time != null ? q.time * 1000 : null; }); });
    const g = await page.evaluate(() => { const C = ChartView.chart, b = C.state.bars, host = C.chart.chartElement().getBoundingClientRect(); return { x: host.left + C.xOf(b[b.length - 1].time + 3 * C.tfMs()), y: host.top + 150, open: b[b.length - 1].time + 3 * C.tfMs() }; });
    await page.mouse.move(g.x, g.y);
    await expect.poll(() => page.evaluate(() => window.__xt)).toBe(g.open);
  });

  test("opens on the chart with the coin list, the timeframes and the remembered choice", async ({ page }) => {
    await openChart(page);
    await expect(page.locator("#railChart")).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#cvCoin option")).toHaveCount(73);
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
    await expect(page.locator("#cvSymList li[data-coin]")).toHaveCount(73);
    await page.keyboard.type("eth");
    await expect(page.locator("#cvSymList li[data-coin]")).toHaveText([/^ETH/, /^ETHFI/]); // ETH first, then ETHFI (2026-11-15: 73 markets)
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

  test("the legend names the candles that are on the chart, never the ones still loading", async ({ page }) => {
    // 2026-10-05: on a coin or timeframe switch the legend took the new name at the click, about 100 ms before its candles
    await openChart(page);
    await page.evaluate(() => { window.__bad = []; const t0 = performance.now(); const tick = () => {
      const c = ChartView.chart, text = (document.querySelector("#cvLegend .lg-sym b") || {}).textContent || "", b = c.bars;
      const shown = b.length > 1 ? b[1].time - b[0].time : 0, says = / · 1h · /.test(text) ? 3600000 : / · 15 · /.test(text) ? 900000 : -1;
      if (shown && says !== shown) window.__bad.push([Math.round(performance.now() - t0), text.slice(0, 40), shown]);
      if (performance.now() - t0 < 1200) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    // the pointer goes from the button onto the chart while the candles load: the crosshair repaints the legend
    const box = await page.locator("#cvChart").boundingBox();
    await page.route(/\/api\/candles\?.*tf=1h/, async (route) => { await new Promise((r) => setTimeout(r, 250)); await route.fallback(); });
    await page.locator('#cvTfs [data-tf="1h"]').click();
    for (let i = 0; i < 12; i++) await page.mouse.move(box.x + 200 + i * 25, box.y + 200 + (i % 3) * 20);
    await page.waitForFunction(() => ChartView.chart.tf === "1h" && ChartView.chart.state.ready === "ALGO|1h");
    await page.waitForTimeout(1300);
    expect(await page.evaluate(() => window.__bad)).toEqual([]);
    await expect(page.locator("#cvLegend .lg-sym b")).toContainText("ALGO / U.S. Dollar · 1h · Kraken");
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
    // the library applies a new range a frame later (nexus-chart.js placeView): read the moment once it has landed. Read at
    // once, it was still the live edge in seven runs of ten (2026-12-08), and the test failed one run in three
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const before = (await rightTime()).right;
    expect(before).toBeLessThan((await rightTime()).last); // scrolled back, not at the live edge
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
    await expect(page.locator("#rpTime")).toContainText("2026");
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
    await page.addInitScript(() => { try { if (!localStorage.getItem("nexusIndicators")) localStorage.setItem("nexusIndicators", JSON.stringify({ added: ["nexus", "volume"], values: {}, v: 7 })); } catch (e) { /* storage blocked */ } }); // Volume is off by default since 2026-11-16, this test adds it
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
    await page.addInitScript(() => { try { if (!localStorage.getItem("nexusIndicators")) localStorage.setItem("nexusIndicators", JSON.stringify({ added: ["nexus", "volume"], values: {}, v: 7 })); } catch (e) { /* storage blocked */ } }); // Volume is off by default since 2026-11-16, this test adds it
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

// 2026-11-08, the trader: "people open tradingview on their phones, i believe my application can do that". The Chart on a
// phone: the chart from edge to edge above the bottom bar, the page never scrolls, the tools behind one button, the panels as a
// sheet, the legend small with the indicators a tap away. Each part was missing or cut before round 2.
test("on a phone the chart fills the screen above the bottom bar, the tools and the panels a tap away", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openChart(page);
  const box = (sel) => page.locator(sel).evaluate((el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; });
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  expect(await hasHorizontalOverflow(page)).toBe(false);
  const bar = await box("#rail"), foot = await box("#cvFoot"), wrap = await box("#cvWrap"), clock = await box("#cvClock");
  expect(foot.b).toBeLessThanOrEqual(bar.t + 1); // the ranges and the clock sit above the bottom bar, not under it
  expect(clock.r).toBeLessThanOrEqual(390); // the clock is whole
  expect(wrap.w).toBeGreaterThanOrEqual(388); // edge to edge
  expect(wrap.h).toBeGreaterThan(400); // as tall as the screen allows
  expect(await page.locator("#cvChart").evaluate((el) => getComputedStyle(el).touchAction)).toBe("none"); // a drag moves the chart, never the page
  // the drawing tools: shut, the chart has the width. One button opens them
  await expect(page.locator("#dtBar")).toBeHidden();
  expect((await box("#cvChart")).l).toBeLessThanOrEqual(wrap.l + 1);
  await page.locator("#cvDrawBtn").click();
  await expect(page.locator("#dtBar")).toBeVisible();
  await expect(page.locator("#cvDrawBtn")).toHaveAttribute("aria-expanded", "true");
  await page.locator('#dtBar [data-tool="horzray"]').click();
  await expect(page.locator('#dtBar [data-tool="horzray"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator('#dtBar [data-tool="cursor"]').click();
  await page.locator("#cvDrawBtn").click();
  await expect(page.locator("#dtBar")).toBeHidden();
  // the legend: the coin's line only, a tap shows the indicators' lines
  await expect(page.locator("#cvLegend .lg-row").first()).toBeHidden();
  await page.locator("#cvLegend .lg-sym").click();
  await expect(page.locator("#cvLegend .lg-row").first()).toBeVisible();
  await page.locator("#cvLegend .lg-sym").click();
  await expect(page.locator("#cvLegend .lg-row").first()).toBeHidden();
  // the watchlist is a sheet above the bottom bar, a coin picked closes it
  await page.locator('#cvRail [data-panel="watchlist"]').click();
  await expect(page.locator("#cvSide")).toBeVisible();
  const sheet = await box("#cvSide");
  expect(sheet.b).toBeLessThanOrEqual(bar.t + 1);
  expect(sheet.w).toBeGreaterThanOrEqual(389);
  await page.locator('#wlTable .wl-coin[data-coin="ETH"]').click();
  await expect(page.locator("#cvSide")).toBeHidden();
  await expect(page.locator("#cvSymText")).toHaveText("ETHUSD");
  // every other panel opens and its close button shuts it. Live trades and the Plan are a system's: the Chart opened from
  // inside it (decision 57)
  await page.goto(`${SYS}/live?asof=${ASOF}`);
  await page.goto(`/chart?asof=${ASOF}`);
  for (const p of ["alerts", "now", "plan"]) {
    await page.locator(`#cvRail [data-panel="${p}"]`).click();
    await expect(page.locator("#cvSide")).toBeVisible();
    await page.locator("#cvSideClose").click();
    await expect(page.locator("#cvSide")).toBeHidden();
  }
  // the indicators' list opens above the bottom bar, whole
  await page.locator("#cvLayersBtn").click();
  await expect(page.locator("#cvLayersPanel")).toBeVisible();
  const ind = await box("#cvLayersPanel");
  expect(ind.l).toBeGreaterThanOrEqual(0); expect(ind.r).toBeLessThanOrEqual(390); expect(ind.b).toBeLessThanOrEqual(bar.t);
});

test("on a tablet the watchlist opens over the chart and the chart keeps its width", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openChart(page);
  const w = () => page.locator("#cvWrap").evaluate((el) => Math.round(el.getBoundingClientRect().width));
  await expect(page.locator("#cvSide")).toBeHidden(); // a narrow window opens with the side closed
  const before = await w();
  await page.locator('#cvRail [data-panel="watchlist"]').click();
  await expect(page.locator("#cvSide")).toBeVisible();
  expect(await w()).toBe(before);
  await page.locator('#cvRail [data-panel="watchlist"]').click();
  await expect(page.locator("#cvSide")).toBeHidden();
});

// 22 Dec 2026: on the live chart the names stood 20 candles past the last one, off the screen, so each level was a line without a name
for (const width of [1440, 1024, 390]) test(`the previous levels keep their names on the live chart at ${width} px, clear of the Nexus table`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/chart/ALGO/15m?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.full === "ALGO|15m");
  const seen = () => page.evaluate(() => {
    const c = ChartView.chart, d = c.layer, h = c.chart.paneSize().height, w = c.chart.timeScale().width(), o = c.chart.chartElement().getBoundingClientRect(), t = document.getElementById("cvTable"), a = t && t.offsetWidth ? t.getBoundingClientRect() : null;
    const on = c.state.overlay.levels.filter((x) => { const y = c.series.priceToCoordinate(x.y); return y > 14 && y < h; }).map((x) => x.text), at = d.labelLayout.filter((l) => /P4H|PD[HL]/.test(l.text));
    return { on, missing: on.filter((n) => !at.some((l) => l.text.split(" · ").includes(n) && l.left >= 0 && l.right <= w)), hidden: a ? at.filter((l) => l.right > a.left - o.left && l.left < a.right - o.left && l.bottom > a.top - o.top && l.top < a.bottom - o.top).map((l) => l.text) : [] };
  });
  await expect.poll(async () => (await seen()).on.length).toBeGreaterThan(0);
  const s = await seen(); expect(s.missing).toEqual([]); expect(s.hidden).toEqual([]);
});
