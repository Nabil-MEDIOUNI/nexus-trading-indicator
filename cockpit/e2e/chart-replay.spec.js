// The Chart's replay as Reviews uses it: a setup opened at its candle, steered forward and back, across timeframes,
// never past the present.
const { test, expect, ALGO, ASOF, seedReviewTrades, SYS } = require("./fixtures");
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
    const s = { id: `mine|${AT}|replay`, coin: "ALGO", tf: o.tf || "15m", side: 1, entryTime: AT, entry: 0.0968, stop: 0.0935, target: 0.104 };
    seedReviewTrades(app, [s]);
    await page.goto(`${SYS}/review/${encodeURIComponent(s.id)}?asof=${o.asof || END}`);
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
    const s = { id: `mine|${AT}|replay`, coin: "ALGO", tf: o.tf || "15m", side: 1, entryTime: AT, entry: 0.0968, stop: 0.0935, target: 0.104 };
    seedReviewTrades(app, [s]);
    await page.goto(`${SYS}/review/${encodeURIComponent(s.id)}?asof=${o.asof || END}`);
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

test.describe("the replay played backward (the trader, 2026-12-14: \"same as moving forward in all aspects, drawings speed etc.\")", () => {
  const M15 = 15 * 60000;
  // the page's errors (the e2e server has no weekly ALGO candles: the Nexus table's ask for them is answered 400, forward too)
  const errorsOf = (page) => { const e = []; page.on("pageerror", (x) => e.push(String(x.message || x))); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|dev\/reload|favicon/.test(m.text())) e.push(m.text()); }); return e; };
  // everything the chart shows at its moment: the candles, the series and the volume as drawn, every Nexus drawing, the higher
  // timeframes as cut, the slot of the last candle, a position's trade, the view
  const fingerprint = () => {
    const c = ChartView.chart, b = c.state.bars, last = b[b.length - 1], all = c.chart.panes().flatMap((p) => p.getSeries());
    const vol = all.find((s) => s.seriesType() === "Histogram"), d = ChartView.tools.list[0];
    const trade = d ? ChartView.tools.tradeOf(d) : null;
    return {
      moment: c.replay.state().moment,
      bars: JSON.stringify(b.slice(-150)),
      series: JSON.stringify(c.series.data().slice(-150)),
      volume: JSON.stringify(vol.data().slice(-150)), volumeLast: vol.data().length ? vol.data()[vol.data().length - 1].time * 1000 : null, lastTime: last.time,
      items: JSON.stringify(c.layer.items),
      ctx: JSON.stringify(Object.fromEntries(Object.entries(c.state.ctx).map(([k, l]) => [k, l.slice(-40)]))),
      slot: c.chart.timeScale().timeToIndex(Math.floor(last.time / 1000), false) - c.chart.timeScale().timeToIndex(Math.floor(b[0].time / 1000), false),
      x: Math.round(c.xOf(last.time) * 100) / 100,
      trade: trade ? JSON.stringify({ path: trade.path, exit: trade.exit, entered: trade.entered }) : null,
      view: JSON.stringify(c.chart.timeScale().getVisibleLogicalRange()),
    };
  };
  const open = async (page, back = 200) => {
    await openChart(page);
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m" && ChartView.chart.state.full === "ALGO|15m");
    const t = await page.evaluate((back) => { const b = ChartView.chart.bars; return b[b.length - back].time; }, back);
    await page.evaluate((t) => ChartView.chart.replay.start(t), t);
    await page.waitForFunction(() => ChartView.chart.replay.on);
    await frames(page);
    return t;
  };
  // the library applies a new view a frame later: steps a frame apart, as a play makes them
  const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

  test("a step back is the mirror of a step forward: the candles, the volume, every drawing, the higher timeframes, a position and the view", async ({ page }) => {
    const errors = errorsOf(page);
    const t0 = await open(page);
    // a long position a few candles before the moment: its trade is played up to the moment, forward and back
    await page.evaluate((t) => { const b = ChartView.chart.bars.find((x) => x.time === t - 3 * 900000); ChartView.tools.setList([{ id: "p1", tool: "long", points: [{ t: b.time, p: b.close }, { t: b.time, p: b.close * 0.99 }, { t: b.time, p: b.close * 1.02 }, { t: b.time + 24 * 3600000, p: b.close }], style: Object.assign({}, DrawTools.DEFAULTS.long) }]); }, t0);
    await page.waitForFunction(() => { const r = ChartView.tools.tradeOf(ChartView.tools.list[0]); return r && !r.guess && r.entered != null; }, null, { timeout: 10000 });
    for (let k = 0; k < 41; k++) await page.evaluate(() => ChartView.chart.replay.step(1)); // warms the position's minutes over the whole span
    for (let k = 0; k < 41; k++) await page.evaluate(() => ChartView.chart.replay.back(1));
    await frames(page);
    const forward = [], backward = [];
    forward.push(await page.evaluate(fingerprint));
    for (let k = 0; k < 40; k++) { await page.evaluate(() => ChartView.chart.replay.step(1)); await frames(page); forward.push(await page.evaluate(fingerprint)); }
    backward.unshift(forward[forward.length - 1]);
    for (let k = 0; k < 40; k++) { await page.evaluate(() => ChartView.chart.replay.stepBack()); await frames(page); backward.unshift(await page.evaluate(fingerprint)); }
    for (let k = 0; k <= 40; k++) {
      expect(backward[k].moment, `moment ${k}`).toBe(t0 + M15 + k * M15);
      expect(backward[k], `the chart at ${new Date(backward[k].moment).toISOString()}`).toEqual(forward[k]);
      expect(backward[k].volumeLast).toBe(backward[k].lastTime);
    }
    // the same as a replay started there: nothing is left over from the moments after
    for (const k of [0, 17, 39]) {
      const m = t0 + M15 + k * M15;
      await page.evaluate((m) => ChartView.chart.replay.startAt(m), m);
      await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, m);
      const fresh = await page.evaluate(fingerprint);
      delete fresh.view; delete fresh.x; const want = Object.assign({}, forward[k]); delete want.view; delete want.x; // a fresh start places its own view
      expect(fresh, `a fresh start at ${new Date(m).toISOString()}`).toEqual(want);
    }
    expect(errors).toEqual([]);
  });

  test("from inside a forming candle, back goes first to that candle's open, as a replay started there", async ({ page }) => {
    // on 4h: its forming candle is built from 5m candles, which the e2e history has (it has no 1m, the 15m chart's)
    await open(page);
    await page.locator('#cvTfs [data-tf="4h"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|4h" && ChartView.chart.replay.on);
    const H4 = 4 * 3600000, T = Date.UTC(2026, 8, 18, 8), m = T + 2 * 3600000 + 10 * 60000; // 2 hours 10 minutes into a 4h candle
    await page.evaluate((m) => ChartView.chart.replay.startAt(m), m);
    await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, m);
    expect(await page.evaluate(() => { const b = ChartView.chart.bars; return b[b.length - 1].time; })).toBe(T); // the forming one
    await page.locator("#rpBack").click();
    await page.waitForFunction((t) => ChartView.chart.replay.state().moment === t, T);
    await frames(page);
    const back = await page.evaluate(fingerprint);
    expect(JSON.parse(back.bars).slice(-1)[0].time).toBe(T - H4);
    await page.locator("#rpBack").click(); // then a whole candle a press
    await page.waitForFunction((t) => ChartView.chart.replay.state().moment === t, T - H4);
    await page.evaluate((m) => ChartView.chart.replay.startAt(m), T);
    await page.waitForFunction((t) => ChartView.chart.replay.state().moment === t, T);
    const fresh = await page.evaluate(fingerprint);
    for (const k of ["view", "x", "trade"]) { delete fresh[k]; delete back[k]; }
    expect(back).toEqual(fresh);
  });

  test("Play backward: the speed of Play, a second press pauses, Shift+Space, Space and a step forward take over", async ({ page }) => {
    const errors = errorsOf(page);
    await open(page, 300);
    await page.selectOption("#rpSpeed", "10");
    const moment = () => page.evaluate(() => ChartView.chart.replay.state().moment);
    const m0 = await moment();
    await page.locator("#rpRewind").click();
    await expect(page.locator("#rpRewind")).toHaveAttribute("aria-label", "Pause (Shift+Space)");
    await expect(page.locator("#rpPlay")).toHaveAttribute("aria-label", "Play");
    await page.waitForTimeout(1000);
    await page.locator("#rpRewind").click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().backward)).toBe(false);
    await expect(page.locator("#rpRewind")).toHaveAttribute("aria-label", "Play backward (Shift+Space)");
    const n = (m0 - (await moment())) / M15;
    expect(n, "about 10 candles in a second").toBeGreaterThanOrEqual(6);
    expect(n).toBeLessThanOrEqual(14);
    // the Nexus table follows the moment back
    await expect.poll(() => page.evaluate(() => document.querySelector("#cvTable").dataset.for)).toBe(`ALGO|15m|${await moment()}`);
    // the speed changed while it plays backward: it goes on backward at the new speed
    await page.keyboard.press("Shift+Space");
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().backward)).toBe(true);
    await page.selectOption("#rpSpeed", "30");
    expect(await page.evaluate(() => ChartView.chart.replay.state().backward)).toBe(true);
    // Space plays forward from there, Shift+Space turns it backward again, a step forward pauses it and moves one candle
    await page.locator("#cvChart").click({ position: { x: 5, y: 5 } }).catch(() => {});
    await page.keyboard.press("Space");
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().playing)).toBe(true);
    await page.keyboard.press("Shift+Space");
    await expect.poll(() => page.evaluate(() => { const s = ChartView.chart.replay.state(); return s.backward && !s.playing; })).toBe(true);
    const before = await page.evaluate(() => { ChartView.chart.replay.pause(); ChartView.chart.replay.playBack(1); return ChartView.chart.replay.state().moment; });
    await page.keyboard.press("Shift+ArrowRight");
    const s = await page.evaluate(() => ChartView.chart.replay.state());
    expect(s.backward).toBe(false);
    expect(s.moment).toBe(before + M15);
    expect(errors).toEqual([]);
  });

  test("Play moves at the press, both ways, and a playing replay leaves the address and the tab's icon alone", async ({ page }) => {
    // the trader, 23 Dec 2026: "the platform is lagging when hitting" play. The first candle came a whole step later (a second at
    // 1 candle/s), and every candle wrote the address, for which the browser asked for the icon again
    await open(page, 60);
    const moved = await page.evaluate(() => { const c = ChartView.chart, a = c.moment(); c.replay.play(1); const b = c.moment(); c.replay.playBack(1); const d = c.moment(); c.replay.pause(); return [b - a, d - b]; });
    expect(moved).toEqual([M15, -M15]);
    let icons = 0; page.on("request", (r) => { if (/icon\.svg/.test(r.url())) icons++; });
    const got = await page.evaluate(async () => { const c = ChartView.chart; let n = 0; const was = history.replaceState; history.replaceState = function () { n++; return was.apply(this, arguments); }; const a = c.moment(); c.replay.play(10); await new Promise((r) => setTimeout(r, 2500)); c.replay.pause(); history.replaceState = was; return { n, steps: (c.moment() - a) / 900000, at: new URLSearchParams(location.search).get("at"), m: c.moment() }; });
    expect(got.steps).toBeGreaterThan(15); expect(got.n).toBeLessThanOrEqual(4); expect(icons).toBeLessThanOrEqual(5);
    expect(Date.parse(got.at)).toBe(got.m); // at the pause the address holds the moment
  });

  test("backward to the first candle of the history, then it pauses there, and never before the replay's first moment", async ({ page }) => {
    const errors = errorsOf(page);
    await open(page, 60);
    await page.evaluate(() => ChartView.chart.replay.playBack(30)); // all of the fixture's candles, older ones fetched on the way
    await page.waitForFunction(() => { const s = ChartView.chart.replay.state(); return !s.backward && s.atStart; }, null, { timeout: 60000 });
    const first = await page.evaluate(() => ({ m: ChartView.chart.replay.state().moment, b: ChartView.chart.bars.map((x) => x.time) }));
    expect(first.m).toBe(first.b[1] + M15); // the replay's first moment: the close of its second candle (one before it to draw from)
    await expect(page.locator("#rpRewind")).toBeDisabled();
    await expect(page.locator("#rpBack")).toBeDisabled();
    // forward again, step for step the same as from a fresh start
    for (let k = 0; k < 5; k++) await page.locator("#rpStep").click();
    await expect(page.locator("#rpRewind")).toBeEnabled();
    // a first moment set (the lab's day): the backward play stops at it
    const start = first.m + 2 * M15;
    await page.evaluate((s) => { ChartView.chart.replay.setStart(s); ChartView.chart.replay.playBack(30); }, start);
    await page.waitForFunction(() => !ChartView.chart.replay.state().backward, null, { timeout: 10000 });
    const s = await page.evaluate(() => ChartView.chart.replay.state());
    expect(s.moment).toBe(start);
    expect(s.atStart).toBe(true);
    await expect(page.locator("#rpRewind")).toBeDisabled();
    expect(errors).toEqual([]);
  });

  test("stress: random steps forward and back, plays both ways and timeframe switches, the chart always as a fresh start draws it", async ({ page }) => {
    const errors = errorsOf(page);
    await open(page, 300);
    let seed = 20261214; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const tfs = ["15m", "5m", "1h", "15m", "4h", "15m"];
    for (let round = 0; round < 6; round++) {
      for (let k = 0; k < 25; k++) {
        const r = rnd();
        if (r < 0.4) await page.evaluate(() => ChartView.chart.replay.step(1));
        else if (r < 0.8) await page.evaluate(() => ChartView.chart.replay.stepBack());
        else if (r < 0.9) await page.evaluate(() => ChartView.chart.replay.back(1));
        else { await page.evaluate((b) => (b ? ChartView.chart.replay.playBack(30) : ChartView.chart.replay.play(30)), r < 0.95); await page.waitForTimeout(150); await page.evaluate(() => ChartView.chart.replay.pause()); }
      }
      await frames(page);
      const now = await page.evaluate(fingerprint);
      await page.evaluate((m) => ChartView.chart.replay.startAt(m), now.moment);
      await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, now.moment);
      const fresh = await page.evaluate(fingerprint);
      for (const k of ["view", "x"]) { delete now[k]; delete fresh[k]; }
      expect(now, `round ${round} at ${new Date(now.moment).toISOString()}`).toEqual(fresh);
      const tf = tfs[round];
      // the saved 5m candles begin later than the others: the walk goes on from where every timeframe has some (23 Dec 2026: how far
      // it had walked hung on the clock, and before the first 5m candle the switch rightly said there are none)
      if (tf === "5m") await page.evaluate((m) => ChartView.chart.replay.startAt(Math.max(m, ChartView.chart.replay.state().moment)), ALGO.m5[60].time);
      if (tf !== (await page.evaluate(() => ChartView.chart.tf))) {
        await page.locator(`#cvTfs [data-tf="${tf}"]`).click();
        await page.waitForFunction((tf) => ChartView.chart.state.ready === `ALGO|${tf}` && ChartView.chart.replay.on, tf);
      }
    }
    // back is as fast as forward: 150 steps each way, timed in the page
    await page.locator('#cvTfs [data-tf="15m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|15m" && ChartView.chart.replay.on);
    const ms = await page.evaluate(() => {
      const r = ChartView.chart.replay, t0 = performance.now();
      for (let k = 0; k < 150; k++) r.stepBack();
      const t1 = performance.now();
      for (let k = 0; k < 150; k++) r.step(1);
      const t2 = performance.now();
      return { back: (t1 - t0) / 150, forward: (t2 - t1) / 150 };
    });
    console.log(`a step back ${ms.back.toFixed(2)} ms, a step forward ${ms.forward.toFixed(2)} ms`);
    expect(ms.back).toBeLessThan(ms.forward * 1.5 + 2);
    expect(errors).toEqual([]);
  });

  test("on a quiet market a backward play keeps every candle on its slot and the view goes back smoothly", async ({ page }) => {
    // the saved ALGO candles, a third of the 15m slots left without a trade
    const { ALGO } = require("./fixtures");
    await page.route(/\/api\/candles\?/, async (route) => {
      const u = new URL(route.request().url()), tf = u.searchParams.get("tf"), key = { "5m": "m5", "15m": "m15", "1h": "h1", "4h": "h4", "1d": "d" }[tf];
      const from = Number(u.searchParams.get("from")), to = Number(u.searchParams.get("to")), ms = { m5: 300000, m15: M15, h1: 3600000, h4: 14400000, d: 86400000 }[key];
      const list = key ? ALGO[key].filter((b) => b.time >= from && b.time + ms <= to + ms && b.time + ms <= Date.now() && !(tf === "15m" && Math.floor(b.time / M15) % 3 === 1)) : [];
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "ALGO", tf, candles: list.map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume || 0]), forming: null, complete: true, gone: false, missing: false, closedOnly: true }) });
    });
    await open(page, 120);
    const r = await page.evaluate(async () => {
      const C = ChartView.chart, ts = C.chart.timeScale(), seen = [], gaps = []; let on = true;
      const frame = () => { seen.push(ts.getVisibleLogicalRange().from); if (on) requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
      for (let i = 0; i < 30; i++) {
        C.replay.stepBack(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const b = C.state.bars, last = b[b.length - 1]; gaps.push(Math.abs(ts.timeToCoordinate(Math.floor(last.time / 1000)) - C.xOf(last.time)));
      }
      on = false;
      return { on: seen.filter((v, i) => i && v > seen[i - 1] + 0.01).length, gap: Math.max(...gaps), moment: C.replay.state().moment, items: JSON.stringify(C.layer.items) };
    });
    expect(r.on).toBe(0);
    expect(r.gap).toBeLessThan(1);
    await page.evaluate((m) => ChartView.chart.replay.startAt(m), r.moment);
    await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, r.moment);
    expect(await page.evaluate(() => JSON.stringify(ChartView.chart.layer.items))).toBe(r.items);
  });

  test("Start over goes back to where the replay began, after steps, plays both ways and a timeframe switch", async ({ page }) => {
    // the trader, 2026-12-14: "where's the start from the beginning of the replay feature?"
    const t0 = await open(page, 300), m0 = t0 + M15;
    await expect(page.locator("#rpRestart")).toBeVisible();
    await expect(page.locator("#rpRestart")).toBeDisabled(); // at the start already
    for (let k = 0; k < 5; k++) await page.locator("#rpStep").click();
    await expect(page.locator("#rpRestart")).toBeEnabled();
    await page.evaluate(() => ChartView.chart.replay.play(30)); await page.waitForTimeout(300);
    await page.locator('#cvTfs [data-tf="1h"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|1h" && ChartView.chart.replay.on);
    await page.locator("#rpRestart").click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().moment)).toBe(m0);
    expect(await page.evaluate(() => { const s = ChartView.chart.replay.state(); return s.playing || s.backward; })).toBe(false);
    await expect(page.locator("#rpRestart")).toBeDisabled();
    expect(await page.evaluate(() => ChartView.chart.bars.at(-1).time)).toBeLessThan(m0);
    // the chart as a replay started there draws it
    const back = await page.evaluate(() => JSON.stringify(ChartView.chart.layer.items));
    await page.evaluate((m) => ChartView.chart.replay.startAt(m), m0);
    expect(await page.evaluate(() => JSON.stringify(ChartView.chart.layer.items))).toBe(back);
    // a replay ended and started again elsewhere starts over from its own first moment
    await page.locator("#cvReplay").click();
    await page.waitForFunction(() => !ChartView.chart.replay.on);
    const t1 = await page.evaluate(() => { const b = ChartView.chart.bars; return b[b.length - 50].time; });
    await page.evaluate((t) => ChartView.chart.replay.start(t), t1);
    await expect(page.locator("#rpRestart")).toBeDisabled();
    for (let k = 0; k < 3; k++) await page.locator("#rpStep").click();
    await page.locator("#rpRestart").click();
    await expect.poll(() => page.evaluate(() => ChartView.chart.replay.state().moment)).toBe(t1 + 60 * 60000);
  });

  // the critic, 26 Dec 2026: the clock said the start while the 5m candles began 22 hours after it
  test("Start over to a moment before the candles the chart holds never shows candles of after it", async ({ page }) => {
    const m0 = (await open(page, 300)) + M15;
    for (let k = 0; k < 5; k++) await page.locator("#rpStep").click();
    await page.evaluate(() => ChartView.chart.replay.play(30)); await page.waitForTimeout(300);
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m" && ChartView.chart.replay.on);
    await page.locator("#rpRestart").click();
    await page.waitForFunction((t) => { const c = ChartView.chart, m = c.replay.state().moment; return ChartView.settled && (!c.replay.on || m === t); }, m0);
    expect(await page.evaluate(() => { const c = ChartView.chart; return c.replay.on && c.bars.at(-1).time >= c.replay.state().moment; })).toBe(false);
  });

  test("a timeframe switch keeps the backward play, and its moment", async ({ page }) => {
    await open(page, 300);
    await page.selectOption("#rpSpeed", "1");
    await page.locator("#rpRewind").click();
    const m = await page.evaluate(() => ChartView.chart.replay.state().moment);
    await page.locator('#cvTfs [data-tf="5m"]').click();
    await page.waitForFunction(() => ChartView.chart.state.ready === "ALGO|5m" && ChartView.chart.replay.on);
    const s = await page.evaluate(() => ChartView.chart.replay.state());
    expect(s.backward).toBe(true);
    expect(s.moment).toBeLessThanOrEqual(m);
    expect(s.moment).toBeGreaterThan(m - 10 * M15);
    await page.locator("#rpRewind").click();
  });
});

test("a replay whose chart reaches far past its moment never shows a candle after the moment, not for one frame", async ({ page }) => {
  // 2026-12-14, the stress run on the lab's real days: a batch day's cut a week after the day put the window of candles asked
  // after the day's moment. The replay stood on candles of the days after and they showed, until the lab placed it again
  const { fakeCoins } = require("./fake-coins");
  await fakeCoins(page);
  await page.addInitScript(() => {
    window.__late = [];
    const tick = () => {
      try {
        if (typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on) {
          const c = ChartView.chart, m = c.replay.state().moment, last = c.bars[c.bars.length - 1];
          if (last && last.time >= m) window.__late.push([last.time, m, c.bars.length]);
        }
      } catch (e) { /* not ready */ }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z", at = ASOF - 10 * 86400000 - (ASOF % 300000), cut = at + 7 * 86400000;
  await page.goto(`/chart/PEPE/5m?at=${iso(at)}&cut=${iso(cut)}`);
  await page.waitForFunction((m) => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on && ChartView.chart.replay.state().moment === m && ChartView.chart.state.full, at, { timeout: 20000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__late.slice(0, 5))).toEqual([]);
  expect(await page.evaluate(() => ChartView.chart.bars[ChartView.chart.bars.length - 1].time)).toBe(at - 300000);
});

test("several candles between two painted frames move the view as far as one a frame: the newest keeps its place", async ({ page }) => {
  // 25 Dec 2026, the training at night: Chrome painted nothing while the screen was dark, only the last of the candles moved the
  // view, and after a few stretches the newest candle stood under the Nexus table
  const { fakeCoins } = require("./fake-coins");
  await fakeCoins(page);
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z", at = ASOF - 10 * 86400000 - (ASOF % 300000);
  await page.goto(`/chart/PEPE/5m?at=${iso(at)}&cut=${iso(at + 7 * 86400000)}`);
  await page.waitForFunction((m) => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.replay.on && ChartView.chart.replay.state().moment === m && ChartView.chart.state.full, at, { timeout: 20000 });
  await page.waitForTimeout(1000);
  const seen = await page.evaluate(async () => {
    const c = ChartView.chart, frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), gap = () => c.replayView().gap, out = [gap()];
    for (let i = 0; i < 12; i++) c.replay.step(1); // no frame between them
    out.push(gap()); await frame(); await frame(); out.push(gap());
    c.replay.step(8); await frame(); await frame(); out.push(gap());
    return out;
  });
  for (const g of seen) expect(Math.abs(g - seen[0]), JSON.stringify(seen)).toBeLessThan(0.6);
});
