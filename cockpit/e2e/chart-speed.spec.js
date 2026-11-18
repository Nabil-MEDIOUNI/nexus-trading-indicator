// The Chart's speed where the trader feels it (2026-11-18: "example nexus table it takes so much time for it show, i need speed
// in the chart handling in all its features"): the Nexus table follows a timeframe switch, a coin switch and a replay step at
// once, and is always the table of the coin, timeframe and moment on the chart. The table says whose it is (data-for: coin,
// timeframe, moment) and whether its rows are still coming (aria-busy). The full measure on the real history is the deciding
// test of the goal sheet (a script beside the goal sheet, not in the repo): this file holds the parts that broke.
const { test, expect, ASOF } = require("./fixtures");
const { chartStart } = require("./chart-helpers");

test.beforeEach(chartStart);

const MIN = 60000;
const tableFor = (page) => page.evaluate(() => { const el = document.querySelector("#cvTable"); return { for: el.dataset.for || "", busy: el.getAttribute("aria-busy"), rows: el.querySelectorAll("tbody tr").length }; });
async function open(page) {
  await page.goto(`/chart?asof=${ASOF}`);
  await page.waitForFunction(() => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.full === "ALGO|15m");
  await page.waitForFunction(() => document.querySelector("#cvTable").getAttribute("aria-busy") === "false");
}

test("the table names the coin, the timeframe and the moment it was read for, and is not busy once its rows are in", async ({ page }) => {
  await open(page);
  expect(await tableFor(page)).toEqual({ for: "ALGO|15m|live", busy: "false", rows: 8 });
  await page.locator('#cvTfs [data-tf="1h"]').click();
  await page.waitForFunction(() => ChartView.chart.state.full === "ALGO|1h");
  await expect.poll(() => tableFor(page)).toEqual({ for: "ALGO|1h|live", busy: "false", rows: 8 });
});

test("a replay step by hand shows the table of the new moment at once, not half a second later", async ({ page }) => {
  await open(page);
  const start = ASOF - 6 * 3600000 - ((ASOF - 6 * 3600000) % (15 * MIN));
  await page.evaluate((m) => ChartView.chart.replay.startAt(m), start);
  await page.waitForFunction((m) => (document.querySelector("#cvTable").dataset.for || "").endsWith("|" + m) && document.querySelector("#cvTable").getAttribute("aria-busy") === "false", start);
  const took = [];
  for (let i = 0; i < 8; i++) {
    const t = await page.evaluate(async () => {
      const el = document.querySelector("#cvTable"), was = ChartView.chart.replay.state().moment, t0 = performance.now();
      document.querySelector("#rpStep").click();
      const now = ChartView.chart.replay.state().moment;
      if (now === was) return { stuck: true };
      while (performance.now() - t0 < 5000 && !((el.dataset.for || "").endsWith("|" + now) && el.getAttribute("aria-busy") === "false")) await new Promise((r) => requestAnimationFrame(r));
      return { ms: performance.now() - t0, moment: now, for: el.dataset.for };
    });
    expect(t.stuck, "the step moved the replay").toBeUndefined();
    expect(t.for).toBe(`ALGO|15m|${t.moment}`);
    took.push(t.ms);
  }
  took.sort((a, b) => a - b);
  console.log("replay step to its table (ms):", took.map(Math.round).join(", "));
  // half a second was the wait of before: the median is far below it on any laptop
  expect(took[Math.floor(took.length / 2)]).toBeLessThan(300);
});

test("the table asks for its candles with the chart's, so it is filled when the candles are in, not a round trip later", async ({ page }) => {
  await open(page);
  // every candle answer takes 300 ms, the chart's own timeframe 600 ms: the table's rows come first only when they are asked first
  // (the saved ALGO candles have no weekly ones: an empty weekly answer, as a coin with no weekly history gets)
  await page.route(/\/api\/candles\?/, async (route) => {
    const tf = new URL(route.request().url()).searchParams.get("tf");
    await new Promise((r) => setTimeout(r, tf === "1h" ? 600 : 300));
    if (tf === "1w") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ coin: "ALGO", tf, candles: [], forming: null, holes: [], complete: true, gone: false, missing: false }) });
    return route.fallback();
  });
  await page.waitForTimeout(5200); // the answers of the first load are older than CandleClient keeps them
  const t = await page.evaluate(async () => {
    const el = document.querySelector("#cvTable"), t0 = performance.now(), out = {};
    document.querySelector('#cvTfs [data-tf="1h"]').click();
    while (performance.now() - t0 < 10000 && (out.a == null || out.c == null)) {
      if (out.a == null && ChartView.chart.state.ready === "ALGO|1h") out.a = performance.now() - t0;
      // the table is filled at its first rows (2026-11-18: the stored candles' rows, the full ones follow: data-stage)
      if (out.c == null && out.a != null && el.dataset.stage && (el.dataset.for || "").startsWith("ALGO|1h|")) out.c = performance.now() - t0;
      await new Promise((r) => requestAnimationFrame(r));
    }
    return out;
  });
  console.log("candles in, table filled (ms):", Math.round(t.a), Math.round(t.c));
  expect(t.a).toBeGreaterThan(550);
  expect(t.c - t.a, "the table after the candles").toBeLessThan(200);
});

test("with no price alert on the coin the chart's frames ask nothing of the page's layout", async ({ page }) => {
  // the alert tags followed the price scale with a read of offsetParent on every frame, which lays the page out again
  await page.addInitScript(() => {
    const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetParent");
    window.__layoutReads = 0;
    Object.defineProperty(HTMLElement.prototype, "offsetParent", { configurable: true, get() { if (this.id === "cvRoot") window.__layoutReads++; return d.get.call(this); } });
  });
  await open(page);
  await page.waitForTimeout(300);
  const n0 = await page.evaluate(() => window.__layoutReads);
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.__layoutReads) - n0, "reads in a second of frames").toBeLessThan(5);
});

test("the table switched off names no coin, and switched on is filled again for the chart's coin and timeframe", async ({ page }) => {
  await open(page);
  // switched off in the Nexus settings, then a switch of timeframe: the table of before must not stay named
  await page.evaluate(() => { const v = Indicators.values("nexus"); Indicators.set("nexus", Object.assign({}, v, { table: false })); document.querySelector('#cvTfs [data-tf="1h"]').click(); });
  await page.waitForFunction(() => ChartView.chart.state.full === "ALGO|1h");
  await expect.poll(() => tableFor(page)).toEqual({ for: "", busy: null, rows: 0 });
  await page.evaluate(() => { const v = Indicators.values("nexus"); Indicators.set("nexus", Object.assign({}, v, { table: true })); document.querySelector('#cvTfs [data-tf="15m"]').click(); });
  await expect.poll(() => tableFor(page)).toEqual({ for: "ALGO|15m|live", busy: "false", rows: 8 });
});

test("Nexus removed and added again from the Indicators menu: its table is back at once, not at the next switch", async ({ page }) => {
  await open(page);
  await page.evaluate(() => Indicators.remove("nexus"));
  await expect.poll(() => tableFor(page)).toEqual({ for: "", busy: null, rows: 0 });
  await page.locator("#cvLayersBtn").click();
  await page.locator('#cvLayersPanel button[data-ind="nexus"]').click();
  await expect.poll(() => tableFor(page), { timeout: 3000 }).toEqual({ for: "ALGO|15m|live", busy: "false", rows: 8 });
});

test("steps held by hand compute the table once a frame, not seven rows for every step", async ({ page }) => {
  // the review of 2026-11-18: a held step key (about 30 a second) started a full table for every step, each row read on
  // 1000 candles even after a newer step made it pointless
  await open(page);
  const start = ASOF - 6 * 3600000 - ((ASOF - 6 * 3600000) % (15 * MIN));
  await page.evaluate((m) => ChartView.chart.replay.startAt(m), start);
  await page.waitForFunction((m) => (document.querySelector("#cvTable").dataset.for || "").endsWith("|" + m) && document.querySelector("#cvTable").getAttribute("aria-busy") === "false", start);
  const got = await page.evaluate(async () => {
    let reads = 0; const real = NexusMapEvents.events;
    NexusMapEvents.events = function () { reads++; return real.apply(this, arguments); };
    for (let i = 0; i < 20; i++) document.querySelector("#rpStep").click(); // twenty steps in one frame, as a held key gives them
    const now = ChartView.chart.replay.state().moment, el = document.querySelector("#cvTable"), t0 = performance.now();
    while (performance.now() - t0 < 5000 && !((el.dataset.for || "").endsWith("|" + now) && el.getAttribute("aria-busy") === "false")) await new Promise((r) => requestAnimationFrame(r));
    NexusMapEvents.events = real;
    return { reads, settled: (el.dataset.for || "").endsWith("|" + now) };
  });
  expect(got.settled).toBe(true); // the table is the last step's
  expect(got.reads).toBeLessThanOrEqual(14); // at most two tables of seven rows, not twenty
});

test("a live switch paints from the stored candles at once while Kraken takes 3 s, and the newest minutes fill in after", async ({ page }) => {
  // 2026-11-18, the trader's desk: every answer that holds Kraken's newest minutes took 1.5 to 4.6 s (the server asks Kraken for
  // the minutes past the history keeper), and the Nexus table, the weekly chart and a futures market's chart waited for them.
  // Here every full answer comes 3 s late and the stored ones (fetch=0) at once: the candles, the legend and the table of the new
  // coin are there long before the 3 s, then the full answers arrive
  const { fakeCoins } = require("./fake-coins");
  await fakeCoins(page);
  await open(page);
  const SLOW = 3000;
  await page.route(/\/api\/candles\?/, async (route) => {
    if (new URL(route.request().url()).searchParams.get("fetch") !== "0") await new Promise((r) => setTimeout(r, SLOW));
    return route.fallback();
  });
  const measure = (coin, tf, act) => page.evaluate(async ([coin, tf, act]) => {
    const el = document.querySelector("#cvTable"), ch = ChartView.chart, out = { stored: 0 }, t0 = performance.now();
    // how often the table shows the stored rows: once, never again over the full ones
    const seen = new MutationObserver(() => { if (el.dataset.stage === "stored") out.stored++; });
    seen.observe(el, { attributes: true, attributeFilter: ["data-stage"] });
    if (act === "tf") document.querySelector(`#cvTfs [data-tf="${tf}"]`).click(); else document.querySelector(`#wlTable .wl-coin[data-coin="${coin}"]`).click();
    while (performance.now() - t0 < 15000 && out.full == null) {
      const ms = performance.now() - t0, sym = (document.querySelector("#cvLegend .lg-sym b") || {}).textContent || "", mine = (el.dataset.for || "").startsWith(`${coin}|${tf}|live`);
      if (out.candles == null && ch.state.ready === `${coin}|${tf}` && ch.onChart.coin === coin && ch.bars.length) out.candles = ms;
      if (out.legend == null && sym.includes(`${coin} / U.S. Dollar`)) out.legend = ms;
      if (out.table == null && mine && el.dataset.stage) out.table = ms;
      if (mine && el.dataset.stage && !(el.dataset.stage === "stored" || el.dataset.stage === "full")) out.badStage = el.dataset.stage;
      if (out.full == null && mine && el.dataset.stage === "full" && el.getAttribute("aria-busy") === "false" && ch.state.full === `${coin}|${tf}`) out.full = ms;
      await new Promise((r) => requestAnimationFrame(r));
    }
    await new Promise((r) => setTimeout(r, 500));
    seen.disconnect();
    return out;
  }, [coin, tf, act]);
  // a spot coin and a futures market on 15m, then the weekly chart (no socket: its forming candle comes from the server)
  for (const [coin, tf, act] of [["PEPE", "15m", "coin"], ["GOLD", "15m", "coin"], ["GOLD", "1w", "tf"]]) {
    const t = await measure(coin, tf, act);
    console.log(`${coin} ${tf} with Kraken ${SLOW} ms late (ms):`, JSON.stringify(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v)]))));
    expect(t.badStage).toBeUndefined();
    for (const k of ["candles", "legend"]) expect(t[k], `${coin} ${tf}: ${k}`).toBeLessThan(1000);
    if (act === "coin") expect(t.table, `${coin} ${tf}: the table`).toBeLessThan(1000);
    expect(t.stored, `${coin} ${tf}: the stored rows shown once, then the full ones`).toBe(act === "coin" ? 1 : 0);
    expect(t.full, `${coin} ${tf}: the full answers`).toBeGreaterThan(SLOW - 200);
  }
});

test("a chart with no socket candles ends on the full answer's forming candle, after a failed answer too, and on a refresh", async ({ page }) => {
  // the review of 2026-11-18: a futures, weekly or monthly chart (here a weekly one) first gets the stored forming candle
  // (minutes old). Only the full answer replaces it: when that answer failed nothing did, and a refresh (the page coming back) merged it without the swap
  await open(page);
  let close = 2.222, failsLeft = 1;
  await page.route(/\/api\/candles\?/, async (route) => {
    const u = new URL(route.request().url());
    if (u.searchParams.get("coin") !== "ALGO" || u.searchParams.get("tf") !== "1w" || u.searchParams.get("forming") !== "1") return route.fallback();
    const stored = u.searchParams.get("fetch") === "0";
    if (!stored && failsLeft > 0) { failsLeft--; return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "upstream", message: "Kraken did not answer" }) }); }
    // thirty closed weeks before the week of ASOF (it opened Monday 14 September 2026), and that week forming
    const WEEK = 7 * 86400000, open = Date.UTC(2026, 8, 14), candles = [];
    for (let k = 30; k >= 1; k--) candles.push([open - k * WEEK, 1, 1.2, 0.8, 1.1, 10]);
    const forming = [open, 1, 3.5, 0.5, stored ? 1.111 : close, 5];
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ candles, forming, complete: true, gone: false, missing: false, holes: [] }) });
  });
  await page.locator('#cvTfs [data-tf="1w"]').click();
  const last = () => page.evaluate(() => { const b = ChartView.chart.bars; return ChartView.chart.onChart.coin === "ALGO" && ChartView.chart.onChart.tf === "1w" && b.length ? b[b.length - 1].close : null; });
  await expect.poll(last, { timeout: 15000 }).toBe(2.222); // the failed full answer was asked again and its forming candle is on the chart
  close = 3.333;
  await page.evaluate(() => ChartView.chart.refresh());
  await expect.poll(last, { timeout: 10000 }).toBe(3.333); // the page came back: the forming candle is the newest answer's
});
