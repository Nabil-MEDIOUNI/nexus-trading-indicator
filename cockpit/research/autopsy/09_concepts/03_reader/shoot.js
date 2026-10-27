// The chart reader's eyes (00_program.md section 0.1, item s0.14): screenshots of the Cockpit's own chart at a moment, one per
// timeframe, for a reader agent to look at. Nothing is drawn here: the page is the Cockpit's /chart/<COIN>/<tf>?at=<UTC minute>,
// its own replay cut at the moment with the indicators as the chart draws them.
//
// How to run (from the repo root):
//   node cockpit/research/autopsy/09_concepts/03_reader/shoot.js <moments.json> <output folder> [--url http://127.0.0.1:8765] [--table]
//   moments.json: [{ "id": "btc-2024-03-12-1545", "coin": "BTC", "at": 1710258300000, "tfs": ["1d", "4h", "1h", "15m", "5m"] }]
//   (at in UTC milliseconds on a whole minute, tfs optional, all five by default)
// Without --url it starts the probe server the rules allow (port 8765, NEXUS_WARM=0, NEXUS_SUPERVISE=0, NEXUS_JOURNAL_DIR the copy
// of cockpit/data in %LOCALAPPDATA%/nexus-cockpit/research/concepts/probe-data), detached, and stops it by its pid at the end. It
// refuses to start when something listens on 8765 already. With --url it uses the server the caller started and leaves it.
//
// What it writes in the output folder: <id>-<tf>.png (1440 by 900, the whole page as the trader sees it) for every timeframe
// whose chart passed the checks, <id>.json (the moment, the coin, per timeframe the last closed candle, the forming candle, the
// checks, the timing and the file), probe-server.log and probe-server.pid while a server it started runs. The watchlist panel
// (today's prices) is folded through its own button before the first picture, so nothing of the present stands beside the chart.
//
// The checks before a screenshot: the chart stands in a replay at exactly the moment, the last closed candle on the chart is the
// one the moment closes, no candle on the chart or in its higher timeframes opens after the moment (a forming candle that opened
// before the moment is allowed, the Cockpit builds it from the 1m candles up to the moment), the structure, the EMA and (up to
// 30 minutes) the session boxes are drawn on the cut candles, the Nexus table is off (or painted with --table), no cover
// picture is on the chart. From round 2 of item s3.2 the reader's browser has the direction table switched off (initScript).
// The address alone opens the replay only inside the 1500 candles of the live chart. A moment before them is placed the way the
// Lab places an old trade (ChartView.chart.load with until and replayAt), and the json says which way was used.
"use strict";
const fs = require("fs");
const path = require("path");
const net = require("net");
const { spawn, spawnSync } = require("child_process");

const MIN = 60000;
const TF_MS = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN };
const TFS = ["1d", "4h", "1h", "15m", "5m"];
// the higher timeframes the chart asks for (nexus-chart.js fetchContext), by the chart's timeframe
const CTX_TF = { m15: "15m", h1: "1h", h4: "4h", d: "1d" };
const CTX_NEEDS = { "5m": ["m15", "h1", "h4", "d"], "15m": ["h1", "h4", "d"], "1h": ["h4", "d"], "4h": ["d"], "1d": [] };
const PORT = 8765;
const FEW_BARS = 20; // two swing windows of 10: a chart with fewer candles may have no structure label to draw
const REPO = path.resolve(__dirname, "..", "..", "..", "..", "..");
const COCKPIT = path.join(REPO, "cockpit");
const LOCAL = process.env.LOCALAPPDATA || path.join(require("os").homedir(), "AppData", "Local");
const PROBE_DATA = path.join(LOCAL, "nexus-cockpit", "research", "concepts", "probe-data");

const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
// the open of the candle that holds t (candle-client.js openAt: every timeframe here opens on the UTC epoch grid)
const openAt = (tf, t) => Math.floor(t / TF_MS[tf]) * TF_MS[tf];

// the Cockpit's address of a moment on a timeframe (chart-view.js addressOf)
function address(coin, tf, at) {
  if (!TF_MS[tf]) throw new Error(`unknown timeframe ${tf}`);
  if (!Number.isInteger(at) || at % MIN !== 0) throw new Error(`the moment ${at} is not a whole UTC minute in milliseconds`);
  return `/chart/${String(coin).toUpperCase()}/${tf}?at=${iso(at)}`;
}

// the candle a moment closes on a timeframe: the last one whose close is at or before the moment, and the one forming then
function closedCandle(tf, at) {
  const ms = TF_MS[tf], open = openAt(tf, at);
  return { closedOpen: open - ms, closedAt: open, formingOpen: at > open ? open : null };
}

// times: the open times of the candles on the chart, in order. ok when the last closed candle is the one the moment closes and
// nothing opened after the moment. laterOnly: only the second part (the higher timeframes the chart holds for its drawings).
// quiet(from, to), optional: true when the coin traded no 1m candle in [from, to). A thin coin can stand still for an hour, so
// the chart's last closed candle is an earlier one and no candle exists between it and the close of the candle the moment
// closes (CRV 2022-10-12, no 1m
// candle from 15:40 to 16:32 UTC, found 2026-10-27 in item s3.2). That chart is right and passes with quietFrom. A chart that
// stops early while candles traded in between (the replay placed on the live candles) still fails.
function checkBars(tf, at, times, laterOnly, quiet) {
  const ms = TF_MS[tf], r = closedCandle(tf, at), allowed = r.formingOpen != null ? r.formingOpen : r.closedOpen;
  if (!times.length) return { ok: false, reason: "no candles" };
  const later = times.filter((t) => t > allowed);
  if (later.length) return { ok: false, reason: `a later candle is on the chart: ${iso(later[0])}, the last allowed opens ${iso(allowed)}` };
  const closed = times.filter((t) => t + ms <= at), last = closed.length ? Math.max(...closed) : null;
  const forming = times.includes(r.formingOpen) ? r.formingOpen : null;
  if (!laterOnly && last !== r.closedOpen) {
    if (last != null && last < r.closedOpen && typeof quiet === "function" && quiet(last + ms, r.closedAt)) return { ok: true, lastClosed: last, forming, quietFrom: last + ms };
    return { ok: false, reason: `the last closed candle is ${last == null ? "none" : iso(last)}, the moment closes ${iso(r.closedOpen)}` };
  }
  return { ok: true, lastClosed: last, forming };
}

// The reader's own browser settings (rules.md 2026-10-27 04:25 point 2): the Nexus direction table at the top right covered the
// last candles in 15 of round 1's 52 disagreements, so it is switched off in the headless browser this script launches, before
// the chart loads. The chart reads its indicators from localStorage "nexusIndicators" (web/indicators.js), so the init script
// writes the Nexus value "table" false there, keeping anything else stored. Never through the Cockpit's settings API and never
// in the trader's browser: the context is the fresh one of this script. readerSettings is the pure merge, initScript the text
// page.addInitScript runs on every page before the Cockpit's scripts.
const SETTINGS_KEY = "nexusIndicators";
function readerSettings(stored, { table = false } = {}) {
  let s = null;
  try { s = stored ? JSON.parse(stored) : null; } catch (e) { s = null; }
  if (!s || typeof s !== "object" || !Array.isArray(s.added)) s = { added: ["nexus", "volume"], values: {}, v: 3 };
  const values = Object.assign({}, s.values), nexus = Object.assign({}, values.nexus, { table: !!table });
  values.nexus = nexus;
  return Object.assign({}, s, { values, v: Math.max(3, Number(s.v) || 0) });
}
function initScript(opts = {}) {
  return `(function () {
  var KEY = ${JSON.stringify(SETTINGS_KEY)}, OPTS = ${JSON.stringify({ table: !!opts.table })};
  var merge = ${readerSettings.toString()};
  try { localStorage.setItem(KEY, JSON.stringify(merge(localStorage.getItem(KEY), OPTS))); } catch (e) { /* storage blocked */ }
})();`;
}

// the history read only: quiet(coin) gives the quiet(from, to) of checkBars, null when the history is not there
function historyQuiet() {
  const file = process.env.NEXUS_KRAKEN_DB || path.join(LOCAL, "nexus-cockpit", "kraken-history.sqlite");
  if (!fs.existsSync(file)) return null;
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: true });
  const q = db.prepare("SELECT COUNT(*) AS n FROM m1 WHERE pair = ? AND t >= ? AND t < ?");
  return { of: (coin) => (from, to) => q.get(coin, from, to).n === 0, close: () => db.close() };
}

function readMoments(list) {
  if (!Array.isArray(list) || !list.length) throw new Error("the moments file holds no list");
  return list.map((m) => {
    if (!/^[A-Za-z0-9._-]+$/.test(String(m.id || ""))) throw new Error(`a moment's id must be letters, digits, dots, dashes: ${m.id}`);
    if (!/^[A-Za-z0-9]+$/.test(String(m.coin || ""))) throw new Error(`moment ${m.id}: no coin`);
    const tfs = m.tfs && m.tfs.length ? m.tfs : TFS;
    for (const tf of tfs) address(m.coin, tf, m.at); // throws on a bad timeframe or moment
    return { id: m.id, coin: String(m.coin).toUpperCase(), at: m.at, tfs };
  });
}

// ---- the probe server
function listening(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: "127.0.0.1", port }, () => { s.destroy(); resolve(true); });
    s.on("error", () => resolve(false));
    s.setTimeout(1500, () => { s.destroy(); resolve(false); });
  });
}

async function startProbe(out) {
  if (await listening(PORT)) throw new Error(`something listens on ${PORT} already: stop it or pass --url`);
  if (!fs.existsSync(path.join(PROBE_DATA, "journal.json"))) throw new Error(`no data copy in ${PROBE_DATA}: copy cockpit/data there once`);
  const log = fs.openSync(path.join(out, "probe-server.log"), "a");
  const env = { ...process.env, NEXUS_JOURNAL_DIR: PROBE_DATA, NEXUS_WARM: "0", NEXUS_SUPERVISE: "0", NEXUS_DEV_RELOAD: "0", NEXUS_LIVE_DETECT: "0", NEXUS_BACKTEST_REFRESH: "0" };
  const proc = spawn(process.env.PYTHON || "python", [path.join(COCKPIT, "server", "server.py"), String(PORT)], { cwd: COCKPIT, env, detached: true, stdio: ["ignore", log, log], windowsHide: true });
  proc.unref();
  fs.writeFileSync(path.join(out, "probe-server.pid"), String(proc.pid));
  const url = `http://127.0.0.1:${PORT}`;
  const stop = () => {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
    else try { process.kill(-proc.pid); } catch (e) { /* gone */ }
    try { fs.unlinkSync(path.join(out, "probe-server.pid")); } catch (e) { /* gone */ }
  };
  for (let i = 0; i < 600; i++) {
    try { if ((await fetch(url + "/api/journal")).ok) return { url, stop, pid: proc.pid }; } catch (e) { /* not up yet */ }
    if (proc.exitCode != null) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  stop();
  throw new Error("the probe server did not answer in two minutes, see probe-server.log");
}

// ---- the page
// in the page: what the chart holds now (the replay, the candles, the higher timeframes, the drawings)
function pageState() {
  const c = typeof ChartView !== "undefined" && ChartView.chart;
  if (!c) return null;
  const s = c.replay.state(), o = c.state.overlay, ctx = c.state.ctx || {}, tab = document.getElementById("cvTable");
  const ctxTimes = {};
  for (const k of Object.keys(ctx)) ctxTimes[k] = (ctx[k] || []).map((b) => b.time);
  const sh = c.shown();
  return {
    ready: c.state.ready, coin: c.coin, tf: c.tf, live: c.state.live, replay: { on: s.on, moment: s.moment },
    times: c.bars.map((b) => b.time), ctxTimes,
    drawn: o ? { swingLabels: o.swings && o.swings.labels ? o.swings.labels.length : 0, sessionBoxes: o.sessions && o.sessions.boxes ? o.sessions.boxes.length : 0, emaLast: o.ema && o.ema.length ? o.ema[o.ema.length - 1].t : null, levels: Array.isArray(o.levels) ? o.levels.length : o.levels && o.levels.lines ? o.levels.lines.length : null } : null,
    shown: Object.keys(sh).filter((k) => sh[k] === true),
    table: tab ? tab.textContent.trim().length : 0,
    covered: !!document.querySelector("#cvChart .cv-freeze, #cvChart .cv-cover"),
  };
}

// node side: the page's state judged against the moment. Returns { done, ok, why, ... }
function judge(st, coin, tf, at, quiet, opts = {}) {
  if (!st || st.ready !== `${coin}|${tf}` || !st.replay.on || st.replay.moment !== at) return { done: false, why: "the replay is not at the moment yet" };
  const bars = checkBars(tf, at, st.times, false, quiet);
  if (!bars.ok) return { done: true, ok: false, why: bars.reason };
  for (const k of CTX_NEEDS[tf]) {
    const t = st.ctxTimes[k] || [];
    if (!t.length) return { done: false, why: `the ${CTX_TF[k]} candles are not in yet` };
    const c = checkBars(CTX_TF[k], at, t, true);
    if (!c.ok) return { done: true, ok: false, why: `${CTX_TF[k]}: ${c.reason}` };
  }
  const d = st.drawn, last = st.times[st.times.length - 1];
  if (!d || d.emaLast !== last) return { done: false, why: "the drawings are not on the cut candles yet" };
  // a coin's first weeks on Kraken (BNB from 2025-04, found 2026-10-27 in item s3.2): a Daily chart of a few candles has no
  // swing to label, the structure needs a full window of 10 candles and a turn. Under FEW_BARS candles no label is expected.
  if (!d.swingLabels && st.times.length >= FEW_BARS) return { done: false, why: "no structure labels drawn yet" };
  if (TF_MS[tf] <= 30 * MIN && st.shown.includes("sessions") && !d.sessionBoxes) return { done: false, why: "no session boxes drawn yet" };
  // the reader's browser has the table off (initScript): a table still shown means the settings did not take, no picture
  if (opts.table === false && st.shown.includes("table")) return { done: true, ok: false, why: "the direction table is shown, the reader's settings did not take" };
  if (st.shown.includes("table") && !st.table) return { done: false, why: "the table is not painted yet" };
  if (st.covered) return { done: false, why: "a cover picture is on the chart" };
  return { done: true, ok: true, lastClosed: bars.lastClosed, forming: bars.forming, ...(bars.quietFrom != null ? { quietFrom: bars.quietFrom } : {}) };
}

async function waitJudged(page, coin, tf, at, ms, quiet, opts) {
  const t0 = Date.now();
  let j = { done: false, why: "not looked yet" };
  while (Date.now() - t0 < ms) {
    j = judge(await page.evaluate(pageState), coin, tf, at, quiet, opts);
    if (j.done) return j;
    await page.waitForTimeout(250);
  }
  return { done: true, ok: false, why: `timed out: ${j.why}` };
}

async function shootOne(page, base, m, tf, out, quiet, opts = {}) {
  const t0 = Date.now(), url = base + address(m.coin, tf, m.at);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction((key) => typeof ChartView !== "undefined" && ChartView.chart && ChartView.chart.state.ready === key, `${m.coin}|${tf}`, { timeout: 90000 });
  // the watchlist panel shows today's prices beside a chart of the past: folded through its own rail button (the browser keeps
  // it folded for the next pages), the chart takes the room
  const wl = page.locator('button[data-panel="watchlist"]');
  if ((await wl.count()) && (await wl.first().getAttribute("aria-pressed")) === "true") { await wl.first().click(); await page.waitForTimeout(300); }
  // the address's own replay (startAt after the first load), given a few seconds
  let via = "address", j = await waitJudged(page, m.coin, tf, m.at, 6000, quiet, opts);
  if (!j.ok) {
    // the moment lies before the live chart's candles: placed as the Lab places an old trade (chart-view.js jumpTo)
    via = "load";
    const why = j.why;
    // the replay the address placed at the left edge of the live candles is stopped first and the older candles it asked for
    // are let in: a load started while the view sits at the left edge gets the live chart's older candles prepended to the
    // moment's (nexus-chart.js loadOlder reads the old first candle under the new load's seq, found 2026-10-26)
    await page.evaluate(() => ChartView.chart.replay.stop());
    await page.waitForFunction(() => !ChartView.chart.state.loadingOlder, null, { timeout: 30000 });
    await page.waitForTimeout(400);
    await page.waitForFunction(() => !ChartView.chart.state.loadingOlder, null, { timeout: 30000 });
    await page.evaluate(({ coin, tf, at }) => { ChartView.chart.load(coin, tf, { keepView: false, fresh: true, until: at, replayAt: at }); }, { coin: m.coin, tf, at: m.at });
    await page.waitForTimeout(300);
    j = await waitJudged(page, m.coin, tf, m.at, 90000, quiet, opts);
    j.addressWhy = why;
  }
  const row = { tf, via, address: url.slice(base.length), ok: !!j.ok };
  if (!j.ok) { row.why = j.why; if (j.addressWhy) row.addressWhy = j.addressWhy; row.ms = Date.now() - t0; return row; }
  // two frames for the library to paint the last drawing, then the picture
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(400);
  const again = judge(await page.evaluate(pageState), m.coin, tf, m.at, quiet, opts); // nothing moved while waiting
  if (!again.ok) return Object.assign(row, { ok: false, why: `changed before the picture: ${again.why}`, ms: Date.now() - t0 });
  const file = `${m.id}-${tf}.png`;
  await page.screenshot({ path: path.join(out, file) });
  const st = await page.evaluate(pageState);
  return Object.assign(row, {
    lastClosed: iso(j.lastClosed), lastClosedMs: j.lastClosed, forming: j.forming == null ? null : iso(j.forming), candles: st.times.length,
    ...(j.quietFrom != null ? { quietFrom: iso(j.quietFrom) } : {}),
    drawn: { swingLabels: st.drawn.swingLabels, sessionBoxes: st.drawn.sessionBoxes }, shown: st.shown, file, ms: Date.now() - t0,
    ...(j.addressWhy ? { addressWhy: j.addressWhy } : {}),
  });
}

async function main(argv) {
  const args = argv.slice(2), ui = args.indexOf("--url");
  let url = null; if (ui >= 0) { url = args[ui + 1].replace(/\/$/, ""); args.splice(ui, 2); }
  // the direction table is off in the reader's browser from round 2 on (rules.md 2026-10-27 04:25 point 2), --table keeps it
  const ti = args.indexOf("--table"), opts = { table: ti >= 0 }; if (ti >= 0) args.splice(ti, 1);
  if (args.length < 2) { console.error("usage: node shoot.js <moments.json> <output folder> [--url http://127.0.0.1:8765] [--table]"); return 2; }
  const moments = readMoments(JSON.parse(fs.readFileSync(args[0], "utf8"))), out = path.resolve(args[1]);
  fs.mkdirSync(out, { recursive: true });
  let probe = null;
  const hist = historyQuiet();
  if (!url) { probe = await startProbe(out); url = probe.url; console.log(`probe server ${url} pid ${probe.pid}`); }
  const stopAll = () => { if (probe) { probe.stop(); probe = null; } };
  process.on("SIGINT", () => { stopAll(); process.exit(130); });
  let browser = null, bad = 0;
  try {
    const { chromium } = require(path.join(REPO, "node_modules", "playwright-core"));
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(initScript(opts)); // before the first page: the chart loads with the reader's settings
    const page = await ctx.newPage();
    for (const m of moments) {
      const rec = { id: m.id, coin: m.coin, at: m.at, atUtc: iso(m.at), date: new Date().toISOString(), table: opts.table, timeframes: {}, files: [] };
      for (const tf of m.tfs) {
        let row;
        try { row = await shootOne(page, url, m, tf, out, hist ? hist.of(m.coin) : null, opts); } catch (e) { row = { tf, ok: false, why: String(e.message || e).slice(0, 300) }; }
        rec.timeframes[tf] = row;
        if (row.ok) rec.files.push(row.file); else bad++;
        console.log(`${m.id} ${tf}: ${row.ok ? `ok via ${row.via}, last closed ${row.lastClosed}, forming ${row.forming || "none"}, ${row.ms} ms` : `FAILED ${row.why}`}`);
      }
      rec.ok = m.tfs.every((tf) => rec.timeframes[tf].ok);
      fs.writeFileSync(path.join(out, `${m.id}.json`), JSON.stringify(rec, null, 2));
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (hist) hist.close();
    stopAll();
  }
  return bad ? 1 : 0;
}

module.exports = { TF_MS, TFS, SETTINGS_KEY, openAt, address, closedCandle, checkBars, readMoments, judge, iso, readerSettings, initScript };
if (require.main === module) main(process.argv).then((c) => process.exit(c), (e) => { console.error(e.stack || e); process.exit(1); });
