// The Chart's replay as Reviews uses it: a setup opened at its candle, steered forward and back, across timeframes,
// never past the present.
const { test, expect, ALGO, ASOF } = require("./fixtures");
const { chartStart, openChart, at } = require("./chart-helpers");
const fs = require("fs");
const path = require("path");

test.beforeEach(chartStart);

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

test("a replay started while another coin's candles are on the way replays that coin, never the one before", async ({ page }) => {
  // 2026-11-18, the stress run at the live moment with a slow Kraken: a replay started right after a coin switch took the
  // candles of the coin before (still on the chart), then the new coin's candles came in under it, and the next step threw
  // "Cannot update oldest data" (Lightweight Charts). The replay now waits for the load in progress
  const { fakeCoins, inRange, errorsOf } = require("./fake-coins");
  const errors = errorsOf(page);
  await fakeCoins(page);
  await openChart(page);
  await page.evaluate(() => { const s = document.querySelector("#cvCoin"); s.value = "PEPE"; s.dispatchEvent(new Event("change")); });
  await page.waitForFunction(() => ChartView.chart.state.full === "PEPE|15m");
  // BONK's stored candles (the chart's quick paint) take 800 ms, the replay's window of the past comes at once, and the replay
  // is asked at a moment of PEPE's candles still on the chart
  await page.route(/\/api\/candles\?/, async (route) => { const q = new URL(route.request().url()).searchParams; if (q.get("coin") === "BONK" && q.get("fetch") === "0") await new Promise((r) => setTimeout(r, 800)); return route.fallback(); });
  const moment = await page.evaluate(() => { const b = ChartView.chart.bars, m = b[Math.floor(b.length / 2)].time + 60000; const s = document.querySelector("#cvCoin"); s.value = "BONK"; s.dispatchEvent(new Event("change")); ChartView.chart.replay.startAt(m); return m; });
  await page.waitForFunction((m) => ChartView.chart.replay.on && ChartView.chart.onChart.coin === "BONK" && ChartView.chart.replay.state().moment === m, moment, { timeout: 10000 });
  for (let i = 0; i < 5; i++) await page.locator("#rpStep").click();
  const got = await page.evaluate(() => ({ coin: ChartView.chart.onChart.coin, closes: ChartView.chart.bars.slice(-30).map((b) => b.close), series: ChartView.chart.series.data().slice(-30).map((b) => b.close), table: document.querySelector("#cvTable").dataset.for }));
  expect(got.coin).toBe("BONK");
  for (const c of got.closes.concat(got.series)) expect(inRange("BONK", c), `a BONK price, not PEPE's (${c})`).toBe(true);
  expect(errors).toEqual([]);
});
