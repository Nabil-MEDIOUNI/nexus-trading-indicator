#!/usr/bin/env node
// Background watcher: alerts, auto-journal and settling while the browser is closed.  Run:  npm run watch
// It scans the 15 coins every 45 seconds with the same engine and rules as the page, saves each detection to the journal
// through the running server (start it with npm run dev), settles open trades from candles, and raises a Windows toast for
// every new valid setup, once per setup ever. The alert ledger is a file, so a restart never repeats an alert, and the page
// checks the heartbeat file so the two never alert twice.
//
//   node scanner/tools/watch.js [--url http://localhost:8000] [--interval 45] [--account 5000] [--riskA 0.5] [--riskAPlus 1]
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const J = require("../journal-core.js");

const KEEP_MS = 3 * 86400000, FRESH_MS = 60 * 60000, HEARTBEAT_MAX_MS = 120000;
const APP_DIR = path.join(__dirname, "..");
const JOURNAL_DIR = path.resolve(process.env.NEXUS_JOURNAL_DIR || path.join(APP_DIR, "trade-journal"));
const ALERTS_FILE = path.join(JOURNAL_DIR, "alerts.json"), HEARTBEAT_FILE = path.join(JOURNAL_DIR, "watcher.json");

// ---------------------------------------------------------------- files
// A storage for createAlertLedger where the whole file is the ledger: { "<setup key>": <alert time> }.
function fileStorage(file) {
  return {
    getItem: () => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null),
    setItem: (_k, v) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + ".tmp", v); fs.renameSync(file + ".tmp", file); },
  };
}
const openLedger = (file) => J.createAlertLedger(fileStorage(file || ALERTS_FILE), "ledger", KEEP_MS);
function writeHeartbeat(alive, extra, file) {
  const f = file || HEARTBEAT_FILE;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + ".tmp", JSON.stringify(Object.assign({ pid: process.pid, updatedAt: Date.now(), alive }, extra || {})));
  fs.renameSync(f + ".tmp", f);
}

// ---------------------------------------------------------------- Windows toast
const TOAST_SCRIPT = [
  "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null",
  "$t = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)",
  "$n = $t.GetElementsByTagName('text')",
  "$n.Item(0).AppendChild($t.CreateTextNode($env:NEXUS_TOAST_TITLE)) | Out-Null",
  "$n.Item(1).AppendChild($t.CreateTextNode($env:NEXUS_TOAST_BODY)) | Out-Null",
  "$toast = [Windows.UI.Notifications.ToastNotification]::new($t)",
  "$toast.Tag = 'nexus'",
  "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show($toast)",
].join("; ");

// Title and body travel in environment variables, so nothing typed into the script can break out of it. Never throws, never blocks.
function toast(title, body) {
  return new Promise((resolve) => {
    const beep = () => { try { process.stdout.write("\x07"); } catch (e) { /* no terminal */ } };
    if (process.platform !== "win32") { beep(); return resolve(false); }
    let done = false;
    const finish = (ok) => { if (!done) { done = true; if (!ok) beep(); resolve(ok); } };
    try {
      const ps = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", TOAST_SCRIPT], {
        env: Object.assign({}, process.env, { NEXUS_TOAST_TITLE: String(title), NEXUS_TOAST_BODY: String(body) }), windowsHide: true, stdio: "ignore",
      });
      ps.on("error", () => finish(false));
      ps.on("exit", (code) => finish(code === 0));
      setTimeout(() => { try { ps.kill(); } catch (e) { /* already gone */ } finish(false); }, 15000);
    } catch (e) { finish(false); }
  });
}

// ---------------------------------------------------------------- pure decisions (unit tested)
const alertText = (r) => ({
  title: `ENTRY NOW: ${r.grade} ${r.pattern} ${r.dir === 1 ? "Long" : "Short"} ${r.coin}`,
  body: `Entry ${fmt(r.entry)}, stop ${fmt(r.stop)}, take profit ${fmt(r.target)} (${(Math.round(r.rewardR * 10) / 10).toFixed(1)}R)`,
});
const fmt = (p) => (p >= 100 ? p.toFixed(2) : p >= 1 ? p.toFixed(4) : p.toFixed(6));

// One decision from the scan: who alerts, who is remembered silently, and what to save. Applies the alerts to the ledger.
function decide({ rows, journalIds, ledger, now }) {
  const plan = J.planWatch({ rows, journalIds, ledger, now, freshMs: FRESH_MS });
  for (const r of plan.seed) ledger.add(r.key, now);
  if (plan.first && !plan.seed.length) ledger.add("_init", now);
  for (const r of plan.alerts) ledger.add(r.key, now);
  return plan;
}

// ---------------------------------------------------------------- engine in Node
function loadEngine() {
  const E = require("../engine.js");
  const g = globalThis;
  g.NexusEngine = E; g.NexusZones = require("../zones.js"); g.NexusKillzones = require("../killzones.js"); g.NexusSetups = require("../setups.js");
  g.fetchSeries = E.fetchSeries;
  // The page reads Kraken through the server's proxy at /api/kraken. Here that path goes straight to Kraken.
  const realFetch = g.fetch;
  g.fetch = (url, opts) => {
    if (typeof url === "string" && url.startsWith("/api/kraken")) {
      const u = new URL(url, "http://local"), endpoint = u.searchParams.get("endpoint") || "OHLC";
      u.searchParams.delete("endpoint");
      return realFetch(`https://api.kraken.com/0/public/${endpoint}?${u.searchParams.toString()}`, opts);
    }
    return realFetch(url, opts);
  };
  require("../live.js");
  return { E, S: g.NexusSetups, Live: g.NexusLive };
}

// ---------------------------------------------------------------- the loop
function parseArgs(argv) {
  const o = { url: "http://localhost:8000", interval: 45, account: 5000, riskA: 0.5, riskAPlus: 1 };
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith("--") && argv[i + 1] !== undefined) { const k = argv[i].slice(2); o[k] = k === "url" ? argv[++i] : +argv[++i]; }
  return o;
}
const stamp = () => new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin" });
const log = (...a) => console.log(`[${stamp()}]`, ...a);

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const { E, S, Live } = loadEngine();
  const uiOpts = { fee: 0.0005, accountSize: o.account, riskPctA: o.riskA / 100, riskPctAPlus: o.riskAPlus / 100 };
  const last = new Map(), failing = new Set(); // last good result per coin, and coins already reported as failing
  let stopping = false, wake = null, serverDown = false, lastTickAt = Date.now();
  const sleep = (ms) => new Promise((r) => { wake = r; setTimeout(r, ms); });
  const stop = () => { stopping = true; if (wake) wake(); };
  process.on("SIGINT", stop); process.on("SIGTERM", stop);

  const api = async (method, p, body) => {
    const res = await fetch(o.url + p, { signal: AbortSignal.timeout(8000), method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error(`${method} ${p} answered ${res.status}`);
    return res.json();
  };
  const levelsFor = async (coin, data) => {
    const prev = (a) => (a && a.length >= 2 ? a[a.length - 2] : null), lv = {};
    const d = prev(data.d), h4 = prev(data.h4);
    if (d) { lv.prevDailyHigh = d.high; lv.prevDailyLow = d.low; }
    if (h4) { lv.prevH4High = h4.high; lv.prevH4Low = h4.low; }
    try { const w = prev(await E.fetchSeries("kraken", coin, "1w", 2)); if (w) { lv.prevWeekHigh = w.high; lv.prevWeekLow = w.low; } } catch (e) { /* the weekly level is optional */ }
    return lv;
  };

  log(`Nexus watcher started. Server ${o.url}, scanning ${E.WATCHLIST.length} coins every ${o.interval}s. Ctrl+C to stop.`);
  while (!stopping) {
    const t0 = Date.now(), now = t0;
    if (now - lastTickAt > o.interval * 3000) log(`Woke up after ${Math.round((now - lastTickAt) / 60000)} minutes, catching up.`);
    lastTickAt = now;

    // 1. scan, a coin that fails keeps its last good result
    let next = 0;
    const worker = async () => {
      while (next < E.WATCHLIST.length) {
        const coin = E.WATCHLIST[next++];
        try { last.set(coin, await Live.runCoin(coin, uiOpts)); failing.delete(coin); }
        catch (e) { if (!failing.has(coin)) { failing.add(coin); log(`Kraken problem for ${coin} (${String(e.message).slice(0, 80)}), keeping old data.`); } }
      }
    };
    await Promise.all([worker(), worker(), worker()]);

    // 2. the setups of every coin, as table rows
    const rows = [];
    for (const [coin, r] of last) for (const s of r.setups) rows.push(Live.toUi(s, coin, uiOpts));

    // 3. what the journal already holds
    let journal = null;
    try { journal = (await api("GET", "/api/journal")).entries; if (serverDown) { serverDown = false; log("Server is back."); } }
    catch (e) { if (!serverDown) { serverDown = true; log(`Server not reachable at ${o.url}. Alerts still work, journaling waits. Start it with: npm run dev`); } }

    // 4. alerts (a fresh ledger read every loop, so the page's acknowledgements count)
    const ledger = openLedger();
    const plan = decide({ rows, journalIds: new Set((journal || []).map((e) => e.id)), ledger, now });
    if (plan.first) log(`First run: ${plan.seed.length} setup(s) on screen remembered silently, alerts start with the next new setup.`);
    for (const r of plan.alerts) { const t = alertText(r); log(`ALERT ${t.title}. ${t.body}`); toast(t.title, t.body).then((ok) => { if (!ok) log("Toast could not be shown, used the console and a beep."); }); }

    // 5. save detections, then settle running trades, both through the server
    if (journal) {
      for (const r of plan.toJournal) {
        try {
          const res = last.get(r.coin), levels = await levelsFor(r.coin, res.data);
          const probe = { status: "open", dir: r.dir, entry: r.entry, stop: r.stop, target: r.target, riskUsd: r.riskUsd, time: r.entryTime || r.time };
          const s = J.settlement(probe, res.data.m5, now);
          const entry = J.buildAutoEntry(r, { now, candles5m: res.data.m5, levels, rules: Object.assign({}, S.DEFAULTS), engineVersion: S.ENGINE_VERSION, berlinTime: new Date(r.entryTime || r.time).toLocaleString("en-GB", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }), result: s && s.result });
          await api("POST", "/api/journal", entry);
          log(`Saved ${r.coin} ${r.dir === 1 ? "long" : "short"} (${r.key.split("|")[2] || ""}) to the journal.`);
        } catch (e) { log(`Could not save ${r.key}: ${e.message}`); }
      }
      for (const e of journal.filter(J.isOpen)) {
        const res = last.get(e.coin);
        if (!res) continue;
        const s = J.settlement(e, res.data.m5, now);
        if (!s) continue;
        s.body.exitNote = `Closed automatically by the watcher: ${s.result.exit}.`;
        try { await api("POST", "/api/journal", s.body); log(`${e.coin} ${e.dir === 1 ? "long" : "short"} closed: ${s.result.outcome} (${s.result.rMultiple.toFixed(2)}R).`); }
        catch (err) { log(`Could not close ${e.id}: ${err.message}`); }
      }
    }

    writeHeartbeat(true, { coins: last.size, failing: [...failing], lastScanMs: Date.now() - t0 });
    if (stopping) break;
    await sleep(Math.max(1000, o.interval * 1000 - (Date.now() - t0)));
  }
  try { writeHeartbeat(false); } catch (e) { /* nothing to write to */ }
  log("Watcher stopped.");
}

module.exports = { decide, alertText, fileStorage, openLedger, writeHeartbeat, toast, parseArgs, loadEngine, ALERTS_FILE, HEARTBEAT_FILE, HEARTBEAT_MAX_MS, FRESH_MS };
if (require.main === module) main().catch((e) => { console.error("Watcher crashed:", e); try { writeHeartbeat(false); } catch (x) { /* ignore */ } process.exit(1); });
