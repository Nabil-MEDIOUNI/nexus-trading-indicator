#!/usr/bin/env node
// The lab's replay, stressed on real days (2026-12-14, the trader: "you gotta be sure the replay is taking us back exactly
// where it should ... stress test everything related to replays in the examples you gave it has to be flawless, and
// drawings etc."). Run it against a probe desk that has the sheets, never against the trader's 1111:
//
//   NEXUS_WARM=0 NEXUS_TRAY=0 NEXUS_JOURNAL_DIR=<a copy of cockpit/data with lab/sheets> python cockpit/server/server.py 1199
//   node cockpit/tools/lab-replay-stress.js --port 1199 --sheet 5.1-batch1-london --sheet 3.1-examples [--days 5]
//
// Each day is opened at the address its panel links to. Then:
//   1. it opens at the Asia open, and a batch day's line stands at the end of 23:59
//   2. a long position is drawn, and the day is played forward a candle at a time to its end (a batch day: two hours past
//      the line), every moment's chart kept as a fingerprint: the candles, the volume, every Nexus drawing, the higher
//      timeframes, the position's trade, and the last candle on its own slot
//   3. played back a candle at a time to the day's 00:00: every moment the same fingerprint as forward, and it stops there
//   4. Start over: the Asia open again
//   5. random steps, plays both ways and timeframe switches: the chart each time as a replay started there draws it, and
//      never outside the day's 00:00 and its cut
//   6. no error on the page
// It writes one line a day and a summary, and exits 1 when any check failed.
const { chromium } = require("playwright");

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const ONLY = opt("--only", null); // one day: "<n>"
const PORT = Number(opt("--port", "0")), SHEETS = args.flatMap((a, i) => (a === "--sheet" ? [args[i + 1]] : [])), DAYS = Number(opt("--days", "0")) || Infinity;
if (!PORT || PORT === 1111) { console.error("A probe desk's port, never 1111 (the trader's)."); process.exit(2); }
const BASE = `http://localhost:${PORT}`, MIN = 60000;

// in the page: the chart at its moment, as a short hash per part
const PRINT = () => {
  const c = ChartView.chart, b = c.state.bars, last = b[b.length - 1], ts = c.chart.timeScale();
  const h = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0).toString(36); };
  const vol = c.chart.panes().flatMap((p) => p.getSeries()).find((s) => s.seriesType() === "Histogram"), d = ChartView.tools.list.find((x) => x.id === "stress-long");
  const t = d ? ChartView.tools.tradeOf(d) : null;
  return {
    moment: c.replay.state().moment,
    bars: h(JSON.stringify(b.slice(-300))), series: h(JSON.stringify(c.series.data().slice(-300))),
    volume: vol && vol.data().length ? h(JSON.stringify(vol.data().slice(-300))) : "none",
    // what the day shows: from a day before its 00:00 (window.__lo). Older drawings depend on how far back the chart has loaded
    // its history, as on a chart scrolled to the left, never on the moment
    items: h(JSON.stringify(c.layer.items.map((x) => (x.points ? { ...x, points: x.points.filter((q) => q.t >= window.__lo) } : x)).filter((x) => !(x.points && !x.points.length) && !((x.t2 ?? x.t ?? x.t1 ?? Infinity) < window.__lo)))),
    ctx: h(JSON.stringify(Object.fromEntries(Object.entries(c.state.ctx).map(([k, l]) => [k, (l || []).filter((x) => x.time >= window.__lo)])))),
    trade: t ? h(JSON.stringify({ path: t.path, exit: t.exit, entered: t.entered, guess: !!t.guess })) : "none",
    slotGap: Math.round(Math.abs(ts.timeToCoordinate(Math.floor(last.time / 1000)) - c.xOf(last.time)) * 100) / 100,
  };
};
const same = (a, b) => ["bars", "series", "volume", "items", "ctx", "trade"].filter((k) => a[k] !== b[k]);

async function linksOf(page, sheet) {
  await page.goto(`${BASE}/chart/BTC/5m?lab=${encodeURIComponent(sheet)}&n=1&cut=2020-01-01T00:00Z`);
  await page.waitForSelector(".lab-list a[href]", { timeout: 60000 });
  return page.evaluate(() => [...document.querySelectorAll(".lab-list a[href]")].map((a) => a.href));
}

async function day(page, sheet, url, out) {
  const errors = [], fail = (m) => out.fails.push(m);
  page.removeAllListeners("pageerror"); page.removeAllListeners("console");
  page.on("pageerror", (e) => errors.push(String(e.message || e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon|dev\/reload/.test(m.text())) errors.push(m.text()); });
  await page.goto("about:blank");
  await page.goto(url);
  const want = new URL(url), coin = want.pathname.split("/")[2], at0 = Date.parse(want.searchParams.get("at"));
  await page.waitForFunction(([coin, at0]) => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.coin === coin && ChartView.chart.replay.on && ChartView.chart.state.full === `${coin}|5m` && ChartView.chart.bars.length > 0 && ChartView.chart.replay.state().moment === at0, [coin, at0], { timeout: 120000 });
  const e = await page.evaluate((n) => { const s = new URL(location.href).searchParams; return { n, coin: ChartView.chart.coin, at: Date.parse(s.get("at")), from: Date.parse(s.get("from")), cut: Date.parse(s.get("cut")), end: s.get("end") ? Date.parse(s.get("end")) : null }; }, new URL(url).searchParams.get("n"));
  await page.evaluate((lo) => { window.__lo = lo; }, (Number.isFinite(e.from) ? e.from : e.at) - 86400000);
  out.name = `${sheet} ${e.n} ${e.coin} ${new Date(e.from + 2 * 3600000).toISOString().slice(0, 10)}`;
  const tf = 5 * MIN, wait = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  // 1. where it opens, the day's line
  await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, e.at, { timeout: 30000 }).catch(async () => fail(`opened at ${new Date(await page.evaluate(() => ChartView.chart.replay.state().moment)).toISOString()}, not the Asia open`));
  if (e.end != null) {
    await page.waitForFunction(() => ChartView.chart.layer.items.some((x) => x.type === "vline"), null, { timeout: 10000 }).catch(() => {});
    const line = await page.evaluate(() => (ChartView.chart.layer.items.find((x) => x.type === "vline") || {}).t);
    if (line !== e.end + MIN) fail(`the day's line at ${line}, not ${e.end + MIN}`);
  }
  // 2. a long position from two hours after the open, then forward a candle at a time
  await page.evaluate((t) => { const b = ChartView.chart.bars.filter((x) => x.time <= t).pop(); const p = b.close; ChartView.tools.setList(ChartView.tools.list.filter((d) => d.id !== "stress-long").concat([{ id: "stress-long", tool: "long", points: [{ t: b.time, p }, { t: b.time, p: p * 0.99 }, { t: b.time, p: p * 1.015 }, { t: b.time + 6 * 3600000, p }], style: Object.assign({}, DrawTools.DEFAULTS.long) }])); }, e.at + 2 * 3600000);
  const goal = e.end != null ? e.end + MIN + 2 * 3600000 : e.cut;
  const forward = async (record) => {
    const seen = new Map();
    for (let guard = 0; guard < 4000; guard++) {
      const s = await page.evaluate(() => ChartView.chart.replay.state());
      if (s.moment >= goal || (s.atEnd && s.moment >= e.cut - tf)) break;
      await page.evaluate(() => ChartView.chart.replay.step(1));
      await wait();
      const s2 = await page.evaluate(() => ChartView.chart.replay.state());
      if (s2.moment === s.moment) { await page.waitForTimeout(100); continue; } // the next candles on their way
      if (record) seen.set(s2.moment, await page.evaluate(PRINT));
    }
    return seen;
  };
  await forward(false); // the position's minutes fetched for the whole day first
  await page.evaluate((m) => ChartView.chart.replay.startAt(m), e.at);
  await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, e.at);
  await wait();
  const fw = await forward(true);
  fw.set(e.at, null);
  const end = await page.evaluate(() => ChartView.chart.replay.state().moment);
  if (end < Math.min(goal, e.cut - tf)) fail(`forward stopped at ${new Date(end).toISOString()}`);
  // 3. back to 00:00, every moment as forward
  let diffs = 0, gaps = 0, steps = 0;
  for (let guard = 0; guard < 4000; guard++) {
    const r = await page.evaluate(() => ChartView.chart.replay.stepBack());
    await wait();
    if (r === "start") break;
    if (r === "wait") { await page.waitForTimeout(100); continue; }
    steps++;
    const p = await page.evaluate(PRINT), f = fw.get(p.moment);
    if (p.slotGap >= 1) gaps++;
    if (f) { const d = same(p, f); if (d.length) { diffs++; if (diffs <= 3) fail(`back at ${new Date(p.moment).toISOString()}: ${d.join(", ")} not as forward`); } }
  }
  // the last step to 00:00 may fetch the candle forming then (a quiet market has none at 00:00): it lands a moment later
  if (Number.isFinite(e.from)) await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, e.from, { timeout: 10000 }).catch(() => {});
  const first = await page.evaluate(() => ChartView.chart.replay.state());
  if (Number.isFinite(e.from) && first.moment !== e.from) fail(`back stopped at ${new Date(first.moment).toISOString()}, not the day's 00:00 ${new Date(e.from).toISOString()}`);
  if (Number.isFinite(e.from) && !first.atStart) fail("at 00:00 it does not say it is at its start");
  if (gaps) fail(`${gaps} back steps with the last candle off its slot`);
  // 4. Start over
  await page.locator("#rpRestart").click();
  await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, e.at, { timeout: 15000 }).catch(() => fail("Start over did not go to the Asia open"));
  // 5. random steps, plays both ways, timeframe switches: as a fresh start each time
  let seed = 20261214 + Number(e.n); const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const tfs = ["15m", "1m", "5m", "1h", "5m"];
  for (let round = 0; round < tfs.length; round++) {
    for (let k = 0; k < 20; k++) {
      const x = rnd();
      if (x < 0.35) await page.evaluate(() => ChartView.chart.replay.step(1));
      else if (x < 0.7) await page.evaluate(() => ChartView.chart.replay.stepBack());
      else if (x < 0.8) await page.evaluate(() => ChartView.chart.replay.back(1));
      else { await page.evaluate((b) => (b ? ChartView.chart.replay.playBack(30) : ChartView.chart.replay.play(30)), x < 0.9); await page.waitForTimeout(250); await page.evaluate(() => ChartView.chart.replay.pause()); }
    }
    await page.waitForTimeout(150); await wait();
    const now = await page.evaluate(PRINT);
    if (Number.isFinite(e.from) && now.moment < e.from) fail(`round ${round}: before the day's 00:00`);
    if (now.moment > e.cut + MIN) fail(`round ${round}: past the cut`);
    await page.evaluate((m) => ChartView.chart.replay.startAt(m), now.moment);
    await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, now.moment);
    await wait();
    const fresh = await page.evaluate(PRINT), d = same(now, fresh);
    if (d.length) fail(`round ${round} at ${new Date(now.moment).toISOString()} (${await page.evaluate(() => ChartView.chart.tf)}): ${d.join(", ")} not as a fresh start`);
    await page.locator(`#cvTfs [data-tf="${tfs[round]}"]`).click();
    await page.waitForFunction((t) => ChartView.chart.state.ready === `${ChartView.chart.coin}|${t}` && ChartView.chart.replay.on, tfs[round], { timeout: 60000 });
  }
  // the random walk may end on the Asia open itself: Start over is off there, as it should be
  const before = await page.evaluate(() => ({ off: document.querySelector("#rpRestart").disabled, o: ChartView.replayOrigin, m: ChartView.chart.replay.state().moment }));
  if (!before.o || before.o.t !== e.at) fail(`Start over's moment is ${before.o && new Date(before.o.t).toISOString()} after the switches, not the Asia open`);
  else if (before.off && before.m !== e.at) fail("Start over is off away from the Asia open");
  if (!before.off) await page.locator("#rpRestart").click();
  await page.waitForFunction((m) => ChartView.chart.replay.state().moment === m, e.at, { timeout: 15000 }).catch(() => fail("Start over after the switches did not go to the Asia open"));
  if (errors.length) fail(`page errors: ${[...new Set(errors)].slice(0, 3).join(" | ")}`);
  out.steps = steps; out.compared = fw.size;
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" }), ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await ctx.newPage();
  let failed = 0, n = 0;
  for (const sheet of SHEETS) {
    const links = (await linksOf(page, sheet)).filter((u) => !ONLY || new URL(u).searchParams.get("n") === ONLY).slice(0, DAYS);
    for (const url of links) {
      const out = { fails: [] }, t0 = Date.now();
      try { await day(page, sheet, url, out); } catch (err) { out.fails.push(`stopped: ${String(err.message || err).split("\n")[0]}`); }
      n++; if (out.fails.length) failed++;
      console.log(`${out.fails.length ? "FAIL" : "ok  "} ${out.name || url} (${out.steps || 0} steps back, ${Math.round((Date.now() - t0) / 1000)} s)${out.fails.length ? "\n     " + out.fails.join("\n     ") : ""}`);
    }
  }
  console.log(`${n - failed} of ${n} days flawless`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
