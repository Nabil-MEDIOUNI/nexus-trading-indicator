// The Chart tab: the Lightweight Charts chart with the Nexus layers, the coin and timeframe, the remembered choice, and the
// drawing tools (the trader's 7 favorites, the weak magnet, templates, undo and redo, saved on the server per coin).
const { test, expect, openApp, expectNoViolations, hasHorizontalOverflow, ALGO, ASOF } = require("./fixtures");
const fs = require("fs");
const path = require("path");

// The e2e Kraken only has ALGO candles, so the chart starts on ALGO.
test.beforeEach(async ({ page }) => {
  // 2026-11-08: the rail shows its names from 1280px wide. These tests click candles at places measured for the chart's room
  // beside the icon rail, so the rail is folded to its icons, as the trader can fold it
  await page.addInitScript(() => { try { localStorage.setItem("nexusRail", "mini"); } catch (e) { /* storage blocked */ } });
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

  test("labels at one price are one label, whatever layers they come from", async ({ page }) => {
    // 2026-10-08: "we cannot have overlapping labels or levels": a 4H liquidity level at the previous 4H low gave two
    // labels drawn over each other; now one label names both
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const layout = await page.evaluate(async () => {
      const c = ChartView.chart, b = c.state.bars, last = b[b.length - 1], p = last.close, t = last.time + 20 * 900000;
      const lab = (text, p, extra) => Object.assign({ type: "label", t, p, text, color: "#000", side: "right", size: 9 }, extra || {});
      c.layer.set([lab("Liq (4H)", p), lab("P4HL", p), lab("Liq (1H)", p * 1.01), lab("P4HL", p * 1.01, { t: t - 900000 }), lab("EQL", p * 0.99)]);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return c.layer.labelLayout;
    });
    expect(layout.map((x) => x.text).sort()).toEqual(["EQL", "Liq (1H) · P4HL", "Liq (4H) · P4HL"]);
    for (const a of layout) for (const b of layout) if (a !== b) expect(a.left >= b.right || b.left >= a.right || a.top >= b.bottom || b.top >= a.bottom).toBe(true); // none over another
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
    // the real gaps: on by default (the trader: "keep FVG enabled always"). The 1H and 4H ones on a 15m chart are drawn in
    // their own colours, the chart's own in the trader's black
    expect(await page.evaluate(() => ChartView.chart.shown().fvg)).toBe(true);
    await page.evaluate(() => Indicators.set("nexus", { fvg: true }));
    await page.waitForFunction(() => ChartView.chart.shown().fvg);
    await page.evaluate(() => ChartView.chart.render());
    const colours = await page.evaluate(() => Object.fromEntries(ChartView.chart.state.baseItems.filter((i) => i.type === "box" && /^FVG/.test(i.text || "")).map((i) => [i.text, i.border])));
    for (const [name, col] of Object.entries(colours)) expect(col, name).toBe({ "FVG (15min)": "rgba(0,0,0,1)", "FVG (1H)": "rgba(41,98,255,0.85)", "FVG (4H)": "rgba(156,39,176,0.85)", "FVG (D)": "rgba(230,81,0,0.85)", "FVG (W)": "rgba(0,121,107,0.85)" }[name]);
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
  test("drawings in the RSI pane: a level and a trend line are drawn, kept and moved there, and Reset chart view resets the RSI too", async ({ page }) => {
    // 2026-10-06: "reset chart view should also reset the rsi. also i should be able to draw within the rsi area like in
    // tradingview". A click in the RSI pane was read on the candles' price scale: the drawing landed far off the screen.
    // 2026-11-12: the RSI pane is off by default, the trader switches it on in the Nexus settings
    await page.addInitScript(() => { try { localStorage.setItem("nexusIndicators", JSON.stringify({ added: ["nexus", "volume"], values: { nexus: { rsi: true } }, v: 5 })); } catch (e) { /* storage blocked */ } });
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.rsiTop() != null);
    const g = await page.evaluate(() => { const r = document.getElementById("cvChart").getBoundingClientRect(); return { left: r.left, top: r.top, w: r.width, rsiTop: ChartView.chart.rsiTop() }; });
    const drawn = () => page.evaluate(() => ChartView.tools.list.map((d) => ({ tool: d.tool, pane: d.pane || "main", p: d.points.map((q) => q.p) })));
    const rsiAt = (y) => page.evaluate((y) => ChartView.chart.rsiSeries().coordinateToPrice(y), y);
    const x = g.left + g.w * 0.45, y = g.top + g.rsiTop + 40;
    // a level: where the pointer is in the RSI pane, as an RSI value
    await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(x, y);
    let L = await drawn();
    expect(L.map((d) => [d.tool, d.pane])).toEqual([["horzray", "rsi"]]);
    expect(Math.abs(L[0].p[0] - (await rsiAt(40)))).toBeLessThan(0.5);
    expect(L[0].p[0]).toBeGreaterThan(0); expect(L[0].p[0]).toBeLessThan(100);
    // a trend line, both points in the pane (for a divergence)
    await page.locator('#dtBar [data-tool="path"]').click();
    await page.mouse.click(x - 150, y + 15); await page.mouse.click(x + 40, y + 35); await page.mouse.click(x + 40, y + 35, { button: "right" });
    L = await drawn();
    expect(L.map((d) => [d.tool, d.pane])).toEqual([["horzray", "rsi"], ["path", "rsi"]]);
    expect(Math.abs(L[1].p[0] - (await rsiAt(55)))).toBeLessThan(0.5);
    expect(Math.abs(L[1].p[1] - (await rsiAt(75)))).toBeLessThan(0.5);
    // the level is grabbed where it is drawn and moves in its pane: 25px up is a higher RSI value
    await page.mouse.move(x + 120, y); await page.mouse.down(); await page.mouse.move(x + 120, y - 25, { steps: 5 }); await page.mouse.up();
    const moved = (await drawn())[0].p[0];
    expect(Math.abs(moved - (await rsiAt(15)))).toBeLessThan(0.5);
    // the same tool in the candles' pane is a price as before; a position has no place in the RSI pane
    await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(x, g.top + 120);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(x, y + 20);
    L = await drawn();
    expect(L.map((d) => [d.tool, d.pane])).toEqual([["horzray", "rsi"], ["path", "rsi"], ["horzray", "main"]]);
    expect(L[2].p[0]).toBeLessThan(1); // an ALGO price, not an RSI value
    await page.keyboard.press("Escape");
    // kept with the coin, pane and all
    await page.reload(); await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready && ChartView.tools.list.length === 3);
    expect((await drawn()).map((d) => d.pane)).toEqual(["rsi", "rsi", "main"]);
    // Reset chart view: the RSI's own scale goes back to fitting itself too
    await page.evaluate(() => ChartView.chart.rsiSeries().priceScale().applyOptions({ autoScale: false }));
    await page.evaluate(() => ChartView.chart.reset());
    expect(await page.evaluate(() => ChartView.chart.rsiSeries().priceScale().options().autoScale)).toBe(true);
  });

  test("the toolbar holds the trader's 7 favorites, the magnet, undo and redo", async ({ page }) => {
    await openChart(page);
    const names = await page.locator("#dtBar button").evaluateAll((bs) => bs.map((b) => b.getAttribute("aria-label")));
    expect(names).toEqual(["Cursor", "Horizontal ray", "Path", "Rectangle", "Fib retracement", "Measure", "Long position", "Short position", "Weak magnet", "Undo", "Redo"]); // and the ruler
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
    expect(d.style).toMatchObject({ fill: "rgba(247, 82, 95, 0.2)", extendRight: true, bold: true }); // the trader, 2026-11-17: a rectangle extends right by default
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

  test("an alert has a tag on the chart: dragged to move it, a bin to delete it, each after a yes", async ({ page }) => {
    // 2026-11-12, the trader: "i could not drag the alerts being set on the charts like in tradingview ... change the alert's
    // place or delete it from the chart, and should confirm with a modal"
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m" && window.NexusAlerts && NexusAlerts.loaded);
    const price = await page.evaluate(() => { const b = ChartView.chart.bars; return b[b.length - 20].close; });
    await page.evaluate((p) => NexusAlerts.add({ coin: "ALGO", price: p, name: "" }), price);
    // the alert's row lies on its line: a bell at the right, the box only on a hover, in the middle of the line
    const row = page.locator("#cvAlertTags .cv-alert-row"), tag = row.locator(".cv-alert-tag");
    await expect(row).toHaveCount(1);
    await expect(row.locator(".cv-alert-mark")).toBeVisible();
    await expect(tag).toBeHidden();
    expect(await row.evaluate((el) => getComputedStyle(el).cursor)).toBe("ns-resize"); // not a grabber
    const rb = await row.boundingBox();
    await page.mouse.move(rb.x + 60, rb.y + rb.height / 2); // anywhere on the line
    await expect(tag).toBeVisible();
    await expect(tag.locator(".cv-alert-words")).toContainText("ALGO crossing");
    const tb = await tag.boundingBox();
    expect(Math.abs(tb.x + tb.width / 2 - (rb.x + rb.width / 2))).toBeLessThan(3); // in the middle of the line
    expect(await page.evaluate(() => ChartView.chart.state.alerts.length)).toBe(1);
    // the tag sits on its line
    const onLine = async () => { const b = await row.boundingBox(), box = await page.locator("#cvChart").boundingBox(), y = await page.evaluate(() => ChartView.chart.yOfPrice(NexusAlerts.armed("ALGO")[0].price)); return Math.abs(b.y + b.height / 2 - (box.y + y)); };
    expect(await onLine()).toBeLessThan(2);
    const stored = () => page.evaluate(() => fetch("/api/alerts").then((r) => r.json()).then((j) => j.alerts.filter((a) => !a.firedAt).map((a) => a.price)));
    // dragged from the line itself, far from the box
    const dragBy = async (dy) => { const b = await row.boundingBox(); await page.mouse.move(b.x + 40, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + 40, b.y + b.height / 2 + dy / 2, { steps: 4 }); await page.mouse.move(b.x + 40, b.y + b.height / 2 + dy, { steps: 4 }); await page.mouse.up(); };
    // a drag asks first, a no puts it back
    await dragBy(-60);
    await expect(page.locator("#reviewConfirmTitle")).toHaveText("Move the alert?");
    await page.locator("#reviewConfirmNo").click();
    expect(await stored()).toEqual([price]);
    expect(await onLine()).toBeLessThan(2);
    // a yes moves it: the saved price is higher (the tag went up), the tag on the new line
    await dragBy(-60);
    await expect(page.locator("#reviewConfirmTitle")).toHaveText("Move the alert?");
    await page.locator("#reviewConfirmYes").click();
    await expect.poll(async () => (await stored())[0]).toBeGreaterThan(price);
    await expect.poll(onLine).toBeLessThan(2);
    // the bin asks, a no keeps it, a yes deletes it
    const bin = async () => { const b = await row.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await tag.locator(".cv-alert-bin").click(); };
    await bin();
    await expect(page.locator("#reviewConfirmTitle")).toHaveText("Delete the alert?");
    await page.locator("#reviewConfirmNo").click();
    await expect(row).toHaveCount(1);
    await bin();
    await page.locator("#reviewConfirmYes").click();
    await expect(row).toHaveCount(0);
    expect(await stored()).toEqual([]);
  });

  test("the chart's menu reads like TradingView's: an icon on every action, a small helper, groups apart, copy price", async ({ page }) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(box.x + 500, box.y + 300, { button: "right" });
    await expect(page.locator("#cvCtx")).toBeVisible();
    const n = await page.locator("#cvCtx button").count();
    expect(await page.locator("#cvCtx button svg.cx-ic").count()).toBe(n); // every action has its icon
    expect(await page.locator("#cvCtx hr").count()).toBeGreaterThanOrEqual(3);
    await expect(page.locator('#cvCtx [data-ctx="reset"] .cx-key')).toHaveText("Alt+R");
    await expect(page.locator('#cvCtx [data-ctx="alert"] .cx-words')).toContainText("Add alert on ALGO at");
    const [words, key] = await page.evaluate(() => { const b = document.querySelector('#cvCtx [data-ctx="reset"]'); return [parseFloat(getComputedStyle(b.querySelector(".cx-words")).fontSize), parseFloat(getComputedStyle(b.querySelector(".cx-key")).fontSize)]; });
    expect(key).toBeLessThan(words); // the helper is the small text
    await page.locator('#cvCtx [data-ctx="copy"]').click();
    expect(await page.evaluate(() => window.__copiedPrice)).toMatch(/^\d+(\.\d+)?$/);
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
    expect(await page.evaluate(() => Indicators.added().every((k) => ChartView.chart.layers[k] === false))).toBe(true);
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
    // Ctrl held: the magnet lets go while it is down, like TradingView (the trader, 2026-10-05), and holds again after
    await page.keyboard.down("Control");
    const held = await place(4);
    await page.keyboard.up("Control");
    expect(held).not.toBe(b.high);
    expect(Math.abs(held - b.high)).toBeLessThan(Math.abs(far - b.high)); // where the pointer was, 4 px from the high
    expect(await place(4)).toBe(b.high); // released: it snaps again
    // and a point dragged with Ctrl held goes where the pointer goes
    const line = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[ChartView.tools.list.length - 1], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[0].t) + 40, y: r.top + c.series.priceToCoordinate(d.points[0].p) }; });
    await page.keyboard.down("Control");
    await page.mouse.move(line.x, line.y); await page.mouse.down(); await page.mouse.move(line.x, line.y + 5, { steps: 3 }); await page.mouse.up();
    await page.keyboard.up("Control");
    const dragged = await page.evaluate(() => ChartView.tools.list[ChartView.tools.list.length - 1].points[0].p);
    expect(dragged).not.toBe(b.high);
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

  test("the price axis stays on top: a position drawn under it never takes the pointer, the axis still scales the chart", async ({ page }) => {
    // the trader, 2026-10-11: "the axe that enable me to adjust the height of the chart, has to be top layer, if a position is
    // drawn behind it now, the cursor thinks i'm hovering over the position and i can't adjust the height of the chart"
    await openChart(page);
    const b = await bar(page, -3), p = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click();
    await page.mouse.click(p.x, p.y); // 25 candles long from three before the last: it reaches under the price axis
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const before = await page.evaluate(() => JSON.stringify(ChartView.tools.list[0].points));
    const axis = await page.evaluate(() => {
      const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect();
      const y = c.series.priceToCoordinate((d.points[0].p + d.points[2].p) / 2); // inside the profit zone
      return { x: r.left + c.chart.timeScale().width() + 20, y: r.top + y, ref: d.points[2].p };
    });
    const yOf = (v) => page.evaluate((v) => ChartView.chart.series.priceToCoordinate(v), v);
    const y0 = await yOf(axis.ref);
    await page.mouse.move(axis.x, axis.y);
    expect(await page.evaluate(() => document.getElementById("cvChart").style.cursor)).not.toMatch(/move|pointer|resize/);
    await page.mouse.down(); await page.mouse.move(axis.x, axis.y + 80, { steps: 8 }); await page.mouse.up();
    expect(Math.abs((await yOf(axis.ref)) - y0)).toBeGreaterThan(5); // the chart's height scale moved
    expect(await page.evaluate(() => JSON.stringify(ChartView.tools.list[0].points))).toBe(before); // the position did not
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
    // 2026-11-12, the trader: on the Chart page a drawing is deleted without a question (only alerts ask), Undo brings it back
    await page.keyboard.press("Delete");
    await page.waitForFunction(() => ChartView.tools.list.length === 0);
    await expect(page.locator("#reviewConfirm")).toBeHidden();
    await page.keyboard.press("Control+z");
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    await page.keyboard.press("Control+y");
    await page.waitForFunction(() => ChartView.tools.list.length === 0);
  });

  test("the arrow keys move the selected drawing as TradingView's: a candle sideways, a tick up or down, Shift ten, one undo a press", async ({ page }) => {
    // 2026-10-31, the trader: "i should be able to navigate the position or any other tool like in tradingview when selected
    // with the keyboard". TradingView (read through the MCP): any arrow moves the selected drawing, one bar or one price step
    await openChart(page);
    const b = await bar(page, -30), p = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click();
    await page.mouse.click(p.x, p.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const pts = () => page.evaluate(() => ChartView.tools.list[0].points.map((q) => ({ t: q.t, p: q.p })));
    const tf = await page.evaluate(() => ChartView.chart.tfMs()), tick = await page.evaluate(() => ChartView.chart.series.options().priceFormat.minMove);
    const was = await pts();
    const near = (a, b) => a.every((q, i) => q.t === b[i].t && Math.abs(q.p - b[i].p) < 1e-9);
    const by = (dt, dp) => was.map((q) => ({ t: q.t + dt, p: q.p + dp }));
    await page.keyboard.press("ArrowRight");
    expect(near(await pts(), by(tf, 0))).toBe(true); // the whole position one candle on: entry, stop, target and right edge
    await page.keyboard.press("ArrowUp");
    expect(near(await pts(), by(tf, tick))).toBe(true); // one tick up, all its prices together
    await page.keyboard.press("Control+ArrowLeft"); // TradingView reads no modifier there: the same one candle
    expect(near(await pts(), by(0, tick))).toBe(true);
    await page.keyboard.press("Shift+ArrowDown"); // Shift: ten
    expect(near(await pts(), by(0, -9 * tick))).toBe(true);
    for (let i = 0; i < 3; i++) await page.keyboard.press("Control+z"); // one undo a press
    expect(near(await pts(), by(tf, 0))).toBe(true);
    await page.keyboard.press("Control+z");
    expect(near(await pts(), was)).toBe(true);
    // locked: the arrows do nothing to it
    await page.evaluate(() => { ChartView.tools.list[0].locked = true; });
    await page.keyboard.press("ArrowRight");
    expect(near(await pts(), was)).toBe(true);
    // nothing selected: the arrows leave the drawings alone
    await page.evaluate(() => { ChartView.tools.list[0].locked = false; });
    await page.keyboard.press("Escape"); await page.mouse.click(p.x - 200, p.y + 150);
    await page.keyboard.press("ArrowRight");
    expect(near(await pts(), was)).toBe(true);
  });

  test("the drawing defaults equal the trader's TradingView tools (read through the MCP on 2026-10-03)", async ({ page }) => {
    await openChart(page);
    const D = await page.evaluate(() => DrawTools.DEFAULTS);
    expect(D.horzray).toMatchObject({ color: "rgba(247, 82, 95, 1)", width: 1, dash: 0, showPrice: true, fontSize: 10 });
    expect(D.path).toMatchObject({ color: "rgba(0, 0, 0, 1)", width: 2, dash: 0 });
    expect(D.rect).toMatchObject({ border: "rgba(0, 0, 0, 0)", width: 1, dash: 2, fill: "rgba(247, 82, 95, 0.2)", extendRight: true, fontSize: 10, bold: true }); // extended right by default (the trader, 2026-11-17)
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

  test("Reset default puts every drawing of that tool and the next one back on the TradingView default", async ({ page }) => {
    await openChart(page);
    const box = await page.locator("#cvChart").boundingBox();
    const ray = async (y) => { await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(box.x + 400, box.y + y); };
    await ray(150);
    await page.locator("#dtWidth").selectOption("3");
    await ray(250);
    expect(await page.evaluate(() => ChartView.tools.list[1].style.width)).toBe(3);
    await page.locator("#dtTpl").selectOption("__reset");
    await ray(350);
    expect(await page.evaluate(() => ChartView.tools.list.map((d) => d.style.width))).toEqual([1, 1, 1]);
  });

  test("a setting changed on one drawing applies to every drawing of that tool and the next one, its own text stays its own", async ({ app, page }) => {
    await openChart(page);
    const box = await page.locator("#cvChart").boundingBox();
    const ray = async (y) => { await page.locator('#dtBar [data-tool="horzray"]').click(); await page.mouse.click(box.x + 400, box.y + y); };
    await ray(150);
    await page.locator("#dtText").fill("PDH");
    await page.locator("#dtText").dispatchEvent("change");
    await ray(250);
    await page.locator("#dtWidth").selectOption("3");
    const look = () => page.evaluate(() => ChartView.tools.list.map((d) => ({ tool: d.tool, width: d.style.width, text: d.style.text })));
    expect(await look()).toEqual([{ tool: "horzray", width: 3, text: "PDH" }, { tool: "horzray", width: 3, text: "" }]);
    await ray(350);
    expect((await look())[2]).toEqual({ tool: "horzray", width: 3, text: "" });
    await expect.poll(async () => (await (await fetch(app.url + "/api/drawings?coin=ALGO")).json()).drawings.length).toBe(3);
    await page.reload();
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.tools && ChartView.tools.list.length === 3);
    expect((await look()).map((d) => d.width)).toEqual([3, 3, 3]);
    await page.locator('#dtBar [data-tool="rect"]').click();
    await page.mouse.click(box.x + 300, box.y + 200); await page.mouse.click(box.x + 500, box.y + 300);
    await page.waitForFunction(() => ChartView.tools.list.length === 4);
    expect(await page.evaluate(() => ChartView.tools.list[3].style.width)).toBe(1); // another tool keeps its own style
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
    // a drawing under the pointer shows the pointer (the trader, 2026-10-13: "we need to have a pointer cursor when hovering over
    // drawn tools in the chart"); held and dragged, it shows the grab
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("pointer");
    expect(await page.evaluate(() => ChartView.tools.hovered && ChartView.tools.hovered.tool)).toBe("rect");
    await page.mouse.move(a.x, a.y);
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("nwse-resize"); // a corner: its diagonal
  });

  test("each part of a drawing shows its own cursor: the pointer on its body, the way it moves on its dots, the axes' own", async ({ page }) => {
    // the trader, 2026-10-13: "why now i only see pointer cursor on the drawing tool? has to show the correct cursors on the dots
    // and scale that drags" (every dot was the pointer once)
    await openChart(page);
    const box = await page.locator("#cvChart").boundingBox();
    const cur = async (x, y) => { await page.mouse.move(x, y); await page.waitForTimeout(80); return page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [x, y]); };
    const deselect = () => page.mouse.click(box.x + 60, box.y + box.height - 80);
    // a rectangle: the pointer on its body, a diagonal on its corners (the top left and bottom right one way, the others the other)
    const b0 = await bar(page, -40), b1 = await bar(page, -20), a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
    await page.locator('#dtBar [data-tool="rect"]').click(); await page.mouse.click(a.x, a.y); await page.mouse.click(z.x, z.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    await deselect();
    expect(await cur((a.x + z.x) / 2, (a.y + z.y) / 2)).toBe("pointer");
    expect(await cur(a.x, a.y)).toBe("nwse-resize"); // the top left corner
    expect(await cur(z.x, z.y)).toBe("nwse-resize"); // the bottom right corner
    // a fib: its two ends move freely
    await page.keyboard.press("Control+z"); await page.waitForFunction(() => ChartView.tools.list.length === 0);
    await page.locator('#dtBar [data-tool="fib"]').click(); await page.mouse.click(a.x, z.y); await page.mouse.click(z.x, a.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    await deselect();
    expect(await cur(a.x, z.y)).toBe("move");
    expect(await cur(z.x, a.y)).toBe("move");
    // a long: its left dot moves both ways, the stop and target up and down, the right dot the width
    await page.keyboard.press("Control+z"); await page.waitForFunction(() => ChartView.tools.list.length === 0);
    const b2 = await bar(page, -30), e = await at(page, b2.time, b2.close);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(e.x, e.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const dots = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return d.points.map((q, i) => ({ x: r.left + c.xOf(i === 3 ? d.points[3].t : d.points[0].t), y: r.top + c.series.priceToCoordinate(i === 3 ? d.points[0].p : q.p) })); });
    expect([await cur(dots[0].x, dots[0].y), await cur(dots[1].x, dots[1].y), await cur(dots[2].x, dots[2].y), await cur(dots[3].x, dots[3].y)]).toEqual(["move", "ns-resize", "ns-resize", "ew-resize"]);
    expect(await cur((dots[0].x + dots[3].x) / 2, (dots[0].y + dots[2].y) / 2)).toBe("pointer"); // its body
    // locked, the dots keep their cursors as in TradingView (the trader, 2026-10-13: "the position is still only showing the cursor
    // pointer"), and a drag still moves nothing
    await page.evaluate(() => { ChartView.tools.list[0].locked = true; });
    expect([await cur(dots[0].x, dots[0].y), await cur(dots[1].x, dots[1].y), await cur(dots[2].x, dots[2].y), await cur(dots[3].x, dots[3].y)]).toEqual(["move", "ns-resize", "ns-resize", "ew-resize"]);
    const held = await page.evaluate(() => JSON.stringify(ChartView.tools.list[0].points));
    await page.mouse.move(dots[1].x, dots[1].y); await page.mouse.down(); await page.mouse.move(dots[1].x, dots[1].y + 40, { steps: 4 }); await page.mouse.up();
    expect(await page.evaluate(() => JSON.stringify(ChartView.tools.list[0].points))).toBe(held);
    await page.evaluate(() => { ChartView.tools.list[0].locked = false; });
    // the axes keep theirs, also where a drawing lies under them
    const w = await page.evaluate(() => ChartView.chart.chart.timeScale().width());
    expect(await cur(box.x + w + 20, (dots[0].y + dots[2].y) / 2)).toBe("ns-resize");
    expect(await cur(box.x + 200, box.y + box.height - 12)).toMatch(/ew-resize|default/);
  });

  test("every drawing tool under stress: drawn, moved whole, a dot moved alone, undone exactly, locked still, a draft cancelled", async ({ page }) => {
    // the trader, 2026-10-13: "make sure there's no bugs in the chart tools"
    await openChart(page);
    const box = await page.locator("#cvChart").boundingBox();
    const pts = () => page.evaluate(() => JSON.stringify(ChartView.tools.list[0].points));
    const px = () => page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return d.points.map((q) => ({ x: r.left + c.xOf(q.t), y: r.top + c.series.priceToCoordinate(q.p) })); });
    const b0 = await bar(page, -45), b1 = await bar(page, -35), b2 = await bar(page, -25);
    const A = await at(page, b0.time, b0.high), B = await at(page, b1.time, b1.low), C = await at(page, b2.time, b2.high);
    const draw = {
      rect: async () => { await page.mouse.click(A.x, A.y); await page.mouse.click(B.x, B.y); },
      fib: async () => { await page.mouse.click(A.x, B.y); await page.mouse.click(B.x, A.y); },
      horzray: async () => { await page.mouse.click(A.x, A.y); },
      path: async () => { await page.mouse.click(A.x, A.y); await page.mouse.click(B.x, B.y); await page.mouse.click(C.x, C.y); await page.mouse.click(C.x + 40, C.y + 20, { button: "right" }); },
      long: async () => { await page.mouse.click(B.x, B.y); },
      short: async () => { await page.mouse.click(B.x, B.y); },
    };
    for (const [tool, make] of Object.entries(draw)) {
      await page.locator(`#dtBar [data-tool="${tool}"]`).click();
      await make();
      await page.waitForFunction(() => ChartView.tools.list.length === 1, null, { timeout: 5000 });
      const drawn = await pts();
      // the whole drawing moved: every point by the same time and price
      const q = await px(), body = tool === "long" || tool === "short" ? { x: q[0].x + 25, y: (q[0].y + q[2].y) / 2 } : tool === "horzray" ? { x: q[0].x + 60, y: q[0].y } : { x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 };
      if (tool === "fib") { body.x = q[0].x + 30; body.y = q[0].y; } // a fib is grabbed by its lines
      await page.mouse.move(body.x, body.y); await page.mouse.down(); await page.mouse.move(body.x - 50, body.y - 30, { steps: 6 }); await page.mouse.up();
      const moved = JSON.parse(await pts()), was = JSON.parse(drawn);
      expect(moved, `${tool} moved`).not.toEqual(was);
      const dt = moved.map((m, i) => m.t - was[i].t), dp = moved.map((m, i) => +(m.p - was[i].p).toPrecision(6));
      expect(new Set(dt).size, `${tool}: every point the same time`).toBe(1);
      expect(new Set(dp).size, `${tool}: every point the same price`).toBe(1);
      // undo: exactly back
      await page.keyboard.press("Control+z");
      await expect.poll(pts, { message: `${tool} undone` }).toBe(drawn);
      // a dot alone (not the position's, tested apart): only that point moves
      if (tool === "rect" || tool === "fib" || tool === "path") {
        const d0 = (await px())[0];
        await page.mouse.click(d0.x + 2, d0.y + 2); // selected
        await page.mouse.move(d0.x, d0.y); await page.mouse.down(); await page.mouse.move(d0.x - 40, d0.y + 30, { steps: 6 }); await page.mouse.up();
        const after = JSON.parse(await pts());
        expect(after[0], `${tool}: its first dot moved`).not.toEqual(was[0]);
        expect(after.slice(1), `${tool}: the others stayed`).toEqual(was.slice(1));
        await page.keyboard.press("Control+z");
        await expect.poll(pts).toBe(drawn);
      }
      // locked: it does not move
      await page.evaluate(() => { ChartView.tools.list[0].locked = true; });
      const l = await px(), grab = tool === "long" || tool === "short" ? { x: l[0].x + 25, y: (l[0].y + l[2].y) / 2 } : body;
      await page.mouse.move(grab.x, grab.y); await page.mouse.down(); await page.mouse.move(grab.x - 50, grab.y - 30, { steps: 6 }); await page.mouse.up();
      expect(await pts(), `${tool} locked`).toBe(drawn);
      await page.evaluate(() => { ChartView.tools.list[0].locked = false; ChartView.tools.setList([]); });
      await page.waitForFunction(() => ChartView.tools.list.length === 0);
    }
    // a draft cancelled by Escape leaves nothing behind
    await page.locator('#dtBar [data-tool="rect"]').click();
    await page.mouse.click(A.x, A.y);
    await page.keyboard.press("Escape");
    await page.mouse.click(B.x, B.y);
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0);
    await page.mouse.click(box.x + 60, box.y + box.height - 80);
    expect(await page.evaluate(() => ChartView.tools.list.length)).toBe(0);
  });

  test("a fib is grabbed by its lines only; the gaps between its levels stay free for the chart", async ({ page }) => {
    await openChart(page);
    // a fib tall enough that the gap between its 0 and 0.5 levels is wider than a line's grab zone (the chart lost 36px to the row of views)
    const b0 = await bar(page, -90), b1 = await bar(page, -20), a = await at(page, b0.time, b0.low), z = await at(page, b1.time, b1.high);
    await page.locator('#dtBar [data-tool="fib"]').click(); await page.mouse.click(a.x, a.y); await page.mouse.click(z.x, z.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const box = await page.locator("#cvChart").boundingBox();
    await page.mouse.click(box.x + 60, box.y + box.height - 60); // deselect
    const ys = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(), pa = d.points[0].p, pb = d.points[1].p; return [0, 0.5].map((k) => r.top + c.series.priceToCoordinate(pb + (pa - pb) * k)); });
    const x = a.x + 8; // near the left end: the trend line and the handles are at level 1 there, far from the gap between 0 and 0.5
    await page.mouse.move(x, (ys[0] + ys[1]) / 2); // between the 0 and 0.5 levels
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("");
    await page.mouse.move(x, ys[1]); // on the 0.5 level
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("pointer");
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

  test("a position at the last candle widens when its right edge is dragged at the entry line (it never snaps back)", async ({ page }) => {
    // 2026-10-04: "the moment I try to adjust it, it shrinks all of a sudden": the edge sits right of the last candle, the magnet
    // took the last candle for any time after it and snapped the edge onto it when the pointer was near the entry (its close)
    await openChart(page);
    await page.evaluate(() => ChartView.chart.chart.timeScale().applyOptions({ rightOffset: 60 })); // room on the right, as in a replay
    await page.waitForTimeout(200);
    const b = await bar(page, -1), p0 = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(p0.x, p0.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const g = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[3].t), y: r.top + c.series.priceToCoordinate(d.points[0].p) + 2, t: d.points[3].t }; });
    await page.mouse.move(g.x, g.y);
    await page.mouse.down();
    const widths = [];
    for (let k = 1; k <= 6; k++) { await page.mouse.move(g.x + k * 8, g.y); widths.push(await page.evaluate(() => ChartView.tools.list[0].points[3].t)); }
    await page.mouse.up();
    for (const w of widths) expect(w).toBeGreaterThanOrEqual(g.t); // never narrower than where it started
    expect(widths[widths.length - 1]).toBeGreaterThan(g.t);
  });

  test("a new position is sized for the timeframe it is drawn on: one ATR(14) of risk, 1.5R target", async ({ page }) => {
    // 2026-10-04: "a 1.5 R:R of 4H is way bigger than 1.5 R:R of a 5min": the stop was 1 % of price on every timeframe
    await openChart(page);
    const risks = {};
    for (const tf of ["15m", "4h"]) {
      await page.locator(`#cvTfs [data-tf="${tf}"]`).click();
      await page.waitForFunction((tf) => ChartView.chart.state.ready === "ALGO|" + tf, tf);
      await page.evaluate(() => ChartView.tools.clear());
      const b = await bar(page, -20), p0 = await at(page, b.time, b.close);
      await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(p0.x, p0.y);
      await page.waitForFunction(() => ChartView.tools.list.some((d) => d.tool === "long"));
      const got = await page.evaluate((t) => {
        const d = ChartView.tools.list.find((x) => x.tool === "long"), bars = ChartView.chart.bars, i = bars.findIndex((x) => x.time === d.points[0].t);
        const tr = (k) => Math.max(bars[k].high - bars[k].low, Math.abs(bars[k].high - bars[k - 1].close), Math.abs(bars[k].low - bars[k - 1].close));
        let atr = 0; for (let k = i - 13; k <= i; k++) atr += tr(k) / 14;
        return { risk: d.points[0].p - d.points[1].p, reward: d.points[2].p - d.points[0].p, atr };
      });
      expect(got.risk, tf).toBeCloseTo(got.atr, 8);
      expect(got.reward / got.risk, tf).toBeCloseTo(1.5, 8);
      risks[tf] = got.risk;
    }
    expect(risks["4h"]).toBeGreaterThan(risks["15m"] * 2);
  });

  test("a position's trade is the same on every timeframe: it opens when price touches the entry (a wick too) and ends at the same stop or target", async ({ page }) => {
    // 2026-10-04: "the fill when price touches the middle entry line even with wick, precise no matter the timeframe": the fill
    // came from the chart's own candles and skipped the one holding the entry, so on 1H it started late or not at all
    await openChart(page);
    const b = await bar(page, -40), p0 = await at(page, b.time, b.close);
    await page.locator('#dtBar [data-tool="long"]').click(); await page.mouse.click(p0.x, p0.y);
    await page.waitForFunction(() => ChartView.tools.list.length === 1);
    const trade = () => page.waitForFunction(() => { const d = ChartView.tools.list[0], r = ChartView.tools.tradeOf(d); return r.entered != null ? { entered: r.entered, exit: r.exit && { t: r.exit.t, p: r.exit.p } } : null; }, null, { timeout: 10000 }).then((h) => h.jsonValue());
    const on15 = await trade();
    expect(on15.exit).toBeTruthy();
    await page.locator('#cvTfs [data-tf="1h"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|1h");
    await page.waitForTimeout(500);
    const on1h = await trade();
    expect(on1h.exit.p).toBe(on15.exit.p); // the same level ends it
    const hour = (t) => t - (t % 3600000);
    expect(hour(on1h.exit.t)).toBe(hour(on15.exit.t)); // in the same hour
    expect(hour(on1h.entered)).toBe(hour(on15.entered));
    // the stop and the target move up and down only: the cursor says so
    await page.locator('#cvTfs [data-tf="15m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    const s = await page.evaluate(() => { const c = ChartView.chart, d = ChartView.tools.list[0], r = document.getElementById("cvChart").getBoundingClientRect(); return { x: r.left + c.xOf(d.points[1].t), y: r.top + c.series.priceToCoordinate(d.points[1].p) }; });
    await page.mouse.move(s.x, s.y);
    await expect.poll(() => page.evaluate(() => document.getElementById("cvChart").style.cursor)).toBe("ns-resize");
  });

  test("a position opens on the wick that touches its entry inside the entry's own candle, on 1H too", async ({ page }) => {
    // the entry at the high of a 1H candle that later hours never reach again: only the minutes of that hour touch it
    await openChart(page);
    await page.locator('#cvTfs [data-tf="1h"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|1h");
    const set = await page.evaluate(() => {
      const b = ChartView.chart.bars;
      for (let i = b.length - 40; i > 20; i--) {
        const h = b[i], later = b.slice(i + 1, i + 7);
        if (later.length === 6 && later.every((x) => x.high < h.high && x.low < h.high)) {
          const e = h.high, risk = e * 0.004;
          const d = { id: "t-wick", tool: "long", points: [{ t: h.time, p: e }, { t: h.time, p: e - risk }, { t: h.time, p: e + 20 * risk }, { t: h.time + 6 * 3600000, p: e }], style: Object.assign({}, DrawTools.DEFAULTS.long), template: null };
          ChartView.tools.setList([d]);
          return { at: h.time };
        }
      }
      return null;
    });
    expect(set).toBeTruthy();
    const opened = await page.waitForFunction(() => { const r = ChartView.tools.tradeOf(ChartView.tools.list[0]); return r.entered != null ? r.entered : null; }, null, { timeout: 10000 }).then((h) => h.jsonValue());
    // drawn from the entry's own hour, at the minute the wick touched it (exact to the minute on every timeframe)
    expect(opened).toBeGreaterThanOrEqual(set.at);
    expect(opened).toBeLessThan(set.at + 3600000);
    expect(opened % 60000).toBe(0);
  });

  test("levels from 15m up: on 5m the 15m, 1H and 4H S/R channels and liquidity in their colours, named; on 15m the chart's own; S/R off by default", async ({ page }) => {
    // 2026-10-04: "I don't need levels below 15min; the higher levels visible like the FVGs". 2026-11-06: "make a SNR channel
    // disabled by default in charts": off until the trader switches it on
    await openChart(page);
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    expect(await page.evaluate(() => ChartView.chart.shown().srchannel)).toBe(false);
    expect(await page.evaluate(() => ChartView.chart.state.baseItems.filter((i) => i.type === "box" && i.extend).length)).toBe(0);
    await page.evaluate(() => Indicators.set("nexus", { srchannel: true }));
    const levels = () => page.evaluate(() => {
      const items = ChartView.chart.state.baseItems;
      return {
        sr: items.filter((i) => i.type === "box" && i.extend).map((i) => i.text || "own"),
        liq: items.filter((i) => i.type === "label" && /^Liq \(/.test(i.text || "")).map((i) => i.text),
        srOn: ChartView.chart.shown().srchannel,
      };
    });
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    let l = await levels();
    expect(l.srOn).toBe(true);
    expect(l.sr).not.toContain("own"); // nothing of the 5m chart's own
    expect(l.sr.some((t) => /^S\/R \((15min|1H|4H)\)$/.test(t))).toBe(true);
    expect(l.liq.length).toBeGreaterThan(0);
    expect(new Set(l.liq.map((t) => t.replace(/^Liq \((.+)\)$/, "$1")))).toEqual(new Set(["15min", "1H", "4H"].filter((n) => l.liq.includes(`Liq (${n})`))));
    await page.locator('#cvTfs [data-tf="15m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m");
    l = await levels();
    expect(l.sr).toContain("own"); // the 15m chart's own channels
    expect(l.sr.some((t) => t === "S/R (15min)")).toBe(false); // no 15m ones drawn twice
  });

  test("on a lower chart no higher timeframe's liquidity is drawn once price traded beyond it, and no gap price came back into", async ({ page, socket }) => {
    // the trader on the BTC buy of 30 Sep: "why liq (4h) is shown in smaller timeframes here when it was already swept, where
    // candles touched it? ... such misleading info will lead to false trades". The 4H line ran on because no 4H candle closed
    // under it (the pine's rule on its own chart); every candle under the 4H had traded through it two days before.
    await openChart(page);
    const bad = async () => page.evaluate(() => {
      const c = ChartView.chart, st = c.state, b = st.bars, ctx = st.ctx || {}, last = b[b.length - 1], out = [];
      const SPAN = { "15min": [15, "m15"], "1H": [60, "h1"], "4H": [240, "h4"], D: [1440, "d"], W: [10080, "w"] };
      for (const x of st.liqHtf || []) {
        const [mins, key] = SPAN[x.name.replace(/^Liq \((.+)\)$/, "$1")], span = mins * 60000;
        const pivot = (ctx[key] || []).find((k) => k.time === x.since);
        if (!pivot) { out.push(`${x.name} ${x.price}: no candle at its swing`); continue; }
        const high = pivot.high === x.price, beyond = (k) => (high ? k.high > x.price : k.low < x.price);
        const hit = [...(ctx[key] || []), ...b].find((k) => k.time >= x.since + span && beyond(k));
        if (hit) out.push(`${x.name} ${x.price}: traded beyond at ${new Date(hit.time).toISOString()}`);
      }
      for (const g of st.fvgs || []) {
        if (g.forming || !/\((15min|1H|4H|D|W)\)$/.test(g.name) || g.name === `FVG (${{ "5m": "5min", "15m": "15min" }[st.tf]})`) continue;
        const bull = g.top < last.close, hit = b.find((k) => k.time >= g.knownAt && (bull ? k.low <= g.top : k.high >= g.bottom));
        if (hit) out.push(`${g.name} ${g.bottom} to ${g.top}: came back into at ${new Date(hit.time).toISOString()}`);
      }
      return { out, liq: (st.liqHtf || []).length, gaps: (st.fvgs || []).length };
    });
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m");
    let r = await bad();
    expect(r.out).toEqual([]);
    expect(r.liq).toBeGreaterThan(0); // something was drawn and checked
    // the live 5m candle wicks under the nearest higher timeframe level below price and closes back above it: the liquidity is
    // taken, the higher timeframe's own candle has not closed under it
    const { lvl, last } = await page.evaluate(() => {
      const st = ChartView.chart.state, last = st.bars[st.bars.length - 1];
      const below = (st.liqHtf || []).filter((x) => x.price < last.close).sort((a, b) => b.price - a.price)[0];
      return { lvl: below, last };
    });
    expect(lvl, "a higher timeframe level below price to sweep").toBeTruthy();
    socket.ohlc("ALGO/USD", 5, { time: last.time, open: last.open, high: Math.max(last.high, last.close), low: lvl.price * 0.999, close: last.close });
    await expect.poll(async () => (await page.evaluate(() => ChartView.chart.state.bars[ChartView.chart.state.bars.length - 1].low))).toBeLessThan(lvl.price);
    // the layers are drawn again at most twice a second from the live candle
    await expect.poll(async () => (await bad()).out, { timeout: 5000 }).toEqual([]);
    expect(await page.evaluate((p) => (ChartView.chart.state.liqHtf || []).some((x) => x.price === p), lvl.price)).toBe(false);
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

test.describe("a setup in Reviews (it replaced the review page's frame)", () => {
  // 2026-10-04, the trader: the review's replay could not move forward (the frame held no candles after the decision), "Jump to
  // real time" put today's live candle at the end of a past chart, the target was off the chart. Review mode loads the setup's
  // whole day, starts the replay at the setup's candle, never connects the live feed, keeps stop and target in view, and replays
  // to a moment when the review page asks (no reload).
  const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000), END = ASOF - 30 * 60000;
  // one setup at AT, opened in Reviews at its address (the review page and its ?review=1 frame became Reviews)
  const openSetup = async (page, app, o = {}) => {
    const s = { id: `sweep|ALGO|${o.tf || "15m"}|${AT}`, set: "sweep", setTitle: "Sweep", coin: "ALGO", kz: "London", trigTf: o.tf || "15m", t: AT, side: 1, entry: 0.0968, stop: 0.0935, target: 0.104, targetName: "PDH", plannedR: 2.2, outcome: { R: 1, exit: "target", mins: 30 }, level: "Asia low" };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "review-sample.json"), JSON.stringify({ madeAt: "test", setups: [s] }));
    await page.goto(`/review/${encodeURIComponent("rules|" + s.id)}?asof=${o.asof || END}`);
  };
  const lastBar = (page) => page.evaluate(() => { const b = ChartView.chart.state.bars; return b[b.length - 1].time; });
  test("blind at the setup's candle, forward through the trade, never a live candle, stop and target in view, never out of the replay", async ({ page, socket, app }) => {
    await openSetup(page, app);
    await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on);
    expect(await lastBar(page)).toBe(AT - 900000); // the setup's own candle (it closed at AT)
    await page.locator("#rpStep").click();
    expect(await lastBar(page)).toBe(AT); // the replay moves into the trade
    const live = Date.now() - (Date.now() % 900000);
    socket.ohlc("ALGO/USD", 15, { time: live, open: 1, high: 1, low: 1, close: 1 }); // a live candle must never land here
    // a review is always a replay: no Replay toggle, Escape does nothing, the trader: "the replay doesn't have a jump to
    // real time option": Real time is there and stays in the replay, at the present
    await expect(page.locator("#rpExit")).toBeVisible();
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

});

test.describe("replay you can steer (the trader, 2026-10-04)", () => {
  // "when I change timeframes to look deeper" the replay ended; "it's blocked middle way" (Play stopped at the end of the loaded
  // candles); a chart of the past took its higher timeframes from today. The replay now keeps its moment and its play across a
  // timeframe switch, loads the next candles when it reaches the end, and a past chart's higher timeframes belong to that past.
  const AT = ASOF - 4 * 3600000 - ((ASOF - 4 * 3600000) % 900000), END = AT + 2 * 3600000;
  // one setup at AT, opened in Reviews at its address (the review page and its ?review=1 frame became Reviews)
  const openSetup = async (page, app, o = {}) => {
    const s = { id: `sweep|ALGO|${o.tf || "15m"}|${AT}`, set: "sweep", setTitle: "Sweep", coin: "ALGO", kz: "London", trigTf: o.tf || "15m", t: AT, side: 1, entry: 0.0968, stop: 0.0935, target: 0.104, targetName: "PDH", plannedR: 2.2, outcome: { R: 1, exit: "target", mins: 30 }, level: "Asia low" };
    fs.mkdirSync(path.join(app.dir, "reviews"), { recursive: true });
    fs.writeFileSync(path.join(app.dir, "reviews", "review-sample.json"), JSON.stringify({ madeAt: "test", setups: [s] }));
    await page.goto(`/review/${encodeURIComponent("rules|" + s.id)}?asof=${o.asof || END}`);
  };
  const lastBar = (page) => page.evaluate(() => { const b = ChartView.chart.state.bars; return b[b.length - 1].time; });
  const ready = (page, key) => page.waitForFunction((key) => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === key && ChartView.chart.replay.on, key);

  test("a timeframe switch keeps the replay's moment and its play", async ({ page, app }) => {
    await openSetup(page, app);
    await ready(page, "ALGO|15m");
    await page.locator("#rpStep").click(); await page.locator("#rpStep").click(); // two candles into the trade: 30 minutes after AT
    const moment = AT + 30 * 60000;
    expect(await lastBar(page)).toBe(moment - 900000);
    await page.selectOption("#rpSpeed", "1"); // at the default 10 a second it reaches the present and follows it by itself
    await page.locator("#rpPlay").click();
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await ready(page, "ALGO|5m");
    const t5 = await lastBar(page);
    expect(t5).toBeGreaterThanOrEqual(moment - 300000); // the same moment (or a little later: it keeps playing), not back at AT
    expect(await page.evaluate(() => ChartView.chart.replay.state().playing)).toBe(true);
  });

  test("the replay moment never moves when the timeframe goes up and down; a higher timeframe shows its forming candle", async ({ page, app }) => {
    // 2026-10-04: blind at 14:45 on 15m, then 1h, 4h, 5m: the moment fell to 12:00 (the close of the last finished 4h candle)
    await openSetup(page, app);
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

  test("a timeframe switch draws the replay once: the first drawing already holds the forming candle", async ({ page, app }) => {
    // 2026-10-04: after a switch the chart drew the last closed candle, then ~50 ms later the forming one, so every Nexus level
    // and break was drawn twice and moved under the trader's eyes
    await openSetup(page, app);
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

  test("the Nexus table shows the state at the replay moment, the same on every timeframe, its killzone then", async ({ page, app }) => {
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
        const r = NexusMapEvents.mapAt(NexusMapEvents.events(bars, tf, ["swing", "internal"]), NexusMapEvents.series(bars, tf), Infinity);
        out.push([r.internal ?? null, r.swingBias ?? null, r.ema ?? null]);
      }
      out.push(NexusOverlay.SETTINGS.sessions.filter((x) => NexusOverlay.inSession(m, x)).map((x) => x.name).join(" / ") || "-");
      return out;
    }, AT);
    const shown = async () => { const t = await table(); return t.slice(0, 7).map((r) => r.slice(1)).concat([t[7] ? t[7][1] : null]); };
    const today = []; // a chart of the past never asks for today's candles (the forming candle of now)
    page.on("request", (r) => { if (r.url().includes("/api/candles") && r.url().includes("forming=1")) today.push(r.url()); });
    await openSetup(page, app, { asof: END + 3 * 86400000 }); // today is three days later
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

  test("Pause works while the replay plays fast: a real click with the button held a moment", async ({ page, app }) => {
    // 2026-10-04: "play and pause buttons are buggy": every step rewrote the button's icon, so a click held across a step was
    // lost (7 of 7 on the real server at 10 candles a second)
    await openSetup(page, app);
    await ready(page, "ALGO|15m");
    await page.selectOption("#rpSpeed", "10");
    // far from the present, so the replay never reaches it (and follows the live price by itself) inside the test
    await page.evaluate(() => ChartView.chart.replay.startAt(ChartView.chart.replay.range().from + 5 * 900000));
    await page.waitForFunction(() => !ChartView.chart.replay.state().atEnd);
    const box = await page.locator("#rpPlay").boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
    const click = async () => { await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(150); await page.mouse.up(); };
    for (let k = 0; k < 3; k++) {
      // the state is asked until it is there, not after a fixed wait (a busy machine took longer than 300 ms: a false alarm)
      await click();
      await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().playing), { message: `play ${k}`, timeout: 5000 }).toBe(true);
      await click();
      await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().playing), { message: `pause ${k}`, timeout: 5000 }).toBe(false);
    }
    // the bar stays put while playing: the button under the pointer never moves
    const xs = new Set();
    await page.evaluate(() => ChartView.chart.replay.play(10));
    for (let k = 0; k < 10; k++) { xs.add(Math.round((await page.locator("#rpPlay").boundingBox()).x)); await page.waitForTimeout(90); }
    await page.evaluate(() => ChartView.chart.replay.pause());
    expect([...xs]).toHaveLength(1);
  });

  test("the replay goes on to the last candle closed by the present, and no further", async ({ page, app }) => {
    await openSetup(page, app);
    await ready(page, "ALGO|15m");
    await page.evaluate((t) => ChartView.chart.replay.start(t), END - 2 * 900000); // two candles before the end of what was loaded
    // the replay never steps past the present (the fixture's clock): Step is pressed while it can be
    for (let i = 0; i < 6 && (await page.locator("#rpStep").isEnabled()); i++) { await page.locator("#rpStep").click(); await page.waitForTimeout(150); }
    // the page's clock is the fixture's END: the candle of END - 15m is the last one closed by then, and nothing later shows
    await page.waitForFunction((end) => ChartView.chart.state.bars[ChartView.chart.state.bars.length - 1].time >= end - 900000, END);
    expect(await page.evaluate(() => { const b = ChartView.chart.state.bars; return b[b.length - 1].time + 900000 <= Date.now() + 900000; })).toBe(true);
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
  // every other panel opens and its close button shuts it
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

// Round 6 (2026-11-09): on a phone the indicator and drawing settings were 358px wide with the modules in a 200px column,
// the settings cut off at the right edge. Now each is a sheet as wide as the screen, the modules one row that scrolls sideways.
test("a phone: the indicator and drawing settings are sheets as wide as the screen, nothing cut, every control 44px", async ({ page }) => {
  await openChart(page);
  const b0 = await bar(page, -40), b1 = await bar(page, -20);
  const a = await at(page, b0.time, b0.high), z = await at(page, b1.time, b1.low);
  await page.keyboard.press("Alt+Shift+R");
  await page.mouse.click(a.x + 3, a.y + 3); await page.mouse.click(z.x + 3, z.y - 3);
  await page.waitForFunction(() => ChartView.tools.list.length === 1);
  await page.setViewportSize({ width: 390, height: 844 });
  const fit = (sel) => page.evaluate((s) => {
    const d = document.querySelector(s), r = d.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    const cut = [...d.querySelectorAll(".ind-page *, .ind-body:not(.paged) *")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > r.right + 1).map((e) => e.id || e.className);
    const small = [...d.querySelectorAll("button, select, input:not([type=checkbox])")].filter((e) => e.getClientRects().length).filter((e) => e.getBoundingClientRect().height < 44).map((e) => e.id || e.textContent.trim());
    return { left: Math.round(r.left), right: Math.round(vw - r.right), cut, small };
  }, sel);
  await page.evaluate(() => document.querySelector('#cvLegend .lg-row[data-lg="nexus"] [data-lg-act="gear"]').click());
  await expect(page.locator("#indDlg")).toBeVisible();
  expect(await fit("#indDlg")).toEqual({ left: 0, right: 0, cut: [], small: [] });
  const nav = page.locator("#indDlgBody .ind-nav");
  const tops = await nav.locator("button").evaluateAll((bs) => new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size);
  expect(tops).toBe(1); // one row
  expect(await nav.evaluate((n) => n.classList.contains("x-fade") && n.scrollWidth > n.clientWidth)).toBe(true); // it scrolls sideways and fades
  await nav.locator('[data-page="Liquidity Swings"]').click();
  await expect(nav.locator('[aria-current="true"]')).toHaveText(/Liquidity Swings/);
  expect(await nav.evaluate((n) => { const c = n.querySelector('[aria-current="true"]').getBoundingClientRect(), r = n.getBoundingClientRect(); return c.left >= r.left - 1 && c.right <= r.right + 1; })).toBe(true); // the open module in view
  await page.locator("#indDlgCancel").click();
  await page.evaluate(() => ChartView.tools.openSettings(ChartView.tools.list[0]));
  await expect(page.locator("#dtDlg")).toBeVisible();
  for (const tab of ["style", "coords", "vis"]) {
    await page.locator(`#dtDlg [data-tab="${tab}"]`).click();
    expect(await fit("#dtDlg"), tab).toEqual({ left: 0, right: 0, cut: [], small: [] });
  }
  await page.locator("#dtDlgCancel").click();
});

