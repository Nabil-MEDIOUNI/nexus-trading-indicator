#!/usr/bin/env node
// Background watcher: alerts, auto-journal and settling while the browser is closed.  Run:  npm run watch
// It scans the 15 coins every 45 seconds with the same engine and rules as the page, saves each detection to the journal
// through the running server (start it with npm run dev), settles open trades from candles, and raises a Windows toast for
// every setup you can enter, once per setup ever, ranked like the page. The alert ledger is a file, so a restart never repeats an alert, and the page
// checks the heartbeat file so the two never alert twice. It also starts the candidate recorder (tools/shadow.js) as a child process.
//
// Each new setup is also drawn on the TradingView chart in the background (tools/tv-autodraw.js: one at a time, retried with
// backoff, never blocking the scan, never placing an order). Turn it off with --no-draw or by creating data/tv-autodraw-off.
//
//   node cockpit/tools/watcher.js [--url http://127.0.0.1:8000] [--interval 45] [--account 5000] [--no-draw] [--no-candidates]
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const J = require("../engine/journal-rules.js");
const AI = require("../engine/ai-review.js");
const CA = require("../engine/candidates.js");
const CR = require("../engine/candidate-runner.js");
const { createQueue } = require("./tv-autodraw.js");

const KEEP_MS = 3 * 86400000, FRESH_MS = 60 * 60000, HEARTBEAT_MAX_MS = 120000;
const COCKPIT_DIR = path.join(__dirname, "..");
const JOURNAL_DIR = path.resolve(process.env.NEXUS_JOURNAL_DIR || path.join(COCKPIT_DIR, "data"));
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

// Found 2026-09-28: the toast's own exit code says nothing about whether Windows actually showed it. The borrowed AUMID can
// lose its notification permission, or Focus Assist can be on, and PowerShell still exits 0 having called .Show() without
// error, so "ok" came back true and the beep fallback (which only fires on ok === false) never ran. No sound, no visible
// alert, and the watcher log looked identical to a working toast. Fixed by playing a system sound on every alert, through a
// path that does not go through the notification system at all, so it cannot be silently swallowed the same way.
function playAlertSound() {
  if (process.platform !== "win32") return;
  try {
    spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", "[System.Media.SystemSounds]::Exclamation.Play(); Start-Sleep -Milliseconds 400"], { windowsHide: true, stdio: "ignore" }).on("error", () => {});
  } catch (e) { /* best effort, the beep below still fires on toast failure */ }
}

// Title and body travel in environment variables, so nothing typed into the script can break out of it. Never throws, never blocks.
function toast(title, body) {
  playAlertSound();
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
  title: `ENTER NOW${r.rank ? " #" + r.rank : ""}: ${r.grade} ${r.pattern} ${r.dir === 1 ? "Long" : "Short"} ${r.coin}`,
  body: `Entry ${fmt(r.entry)}, stop ${fmt(r.stop)}, take profit ${fmt(r.target)} (${(Math.round(r.rewardR * 10) / 10).toFixed(1)}R)${r.rankWhy ? ". " + r.rankWhy : ""}`,
});
const fmt = (p) => (p >= 100 ? p.toFixed(2) : p >= 1 ? p.toFixed(4) : p.toFixed(6));
const MS5 = 300000;

// One decision from the scan: who alerts, who is remembered silently, and what to save. Applies the alerts to the ledger.
// blocked: keys of setups that came while another trade on the same coin was open. They never alert.
function decide({ rows, journalIds, ledger, now, blocked, priceOf }) {
  const plan = J.planWatch({ rows, journalIds, ledger, now, freshMs: FRESH_MS, blocked, priceOf });
  for (const r of plan.seed) ledger.add(r.key, now);
  if (plan.first && !plan.seed.length) ledger.add("_init", now);
  for (const r of plan.alerts) ledger.add(r.key, now);
  return plan;
}

// One trade per coin, over the journal and the scan together, the same rule the page uses. fiveOf(coin) gives 5m candles.
// A trade you took (or added by hand) is never blocked in the journal: only the Cockpit's own setups are skipped.
function blockedKeys({ rows, journal, fiveOf, now }) {
  const inJournal = new Map((journal || []).map((e) => [e.id, e]));
  const closedAt = (e) => (e.status !== "closed" ? null : Number.isFinite(e.resolvedTime) ? e.resolvedTime + MS5 : Number.isFinite(e.closedAt) ? e.closedAt * 1000 : null);
  const items = [...inJournal.values()].map((e) => ({ key: e.id, coin: e.coin, sess: e.sess, entryAt: J.entryAt(e), closedAt: closedAt(e) }));
  for (const r of rows) {
    if (inJournal.has(r.key)) continue;
    const s = J.settlement(J.probeOf(r), fiveOf(r.coin), now);
    items.push({ key: r.key, coin: r.coin, sess: r.sess, entryAt: J.confirmedAtMs(r), closedAt: s ? s.result.resolvedTime + MS5 : null });
  }
  const out = J.onePerCoin(items);
  for (const [k] of out) { const e = inJournal.get(k); if (e && !J.isAuto(e)) out.delete(k); }
  return out;
}

// ---------------------------------------------------------------- engine in Node
function loadEngine() {
  const E = require("../engine/market.js");
  const g = globalThis;
  g.NexusMarket = E; g.NexusOrderBlocks = require("../engine/order-blocks.js"); g.NexusKillzoneCompare = require("../engine/killzone-compare.js"); g.NexusDetector = require("../engine/detector.js");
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
  require("../web/scan.js");
  return { E, S: g.NexusDetector, Live: g.NexusScan, X: require("../engine/trade-context.js"), T: require("../engine/trade-story.js"), A: require("../engine/after-exit.js"), R: require("../engine/ranking.js") };
}

// ---------------------------------------------------------------- the loop
function parseArgs(argv) {
  const o = { url: "http://127.0.0.1:8000", interval: 45, account: 5000 };
  if (argv.includes("--no-draw")) o.noDraw = true;
  if (argv.includes("--no-candidates")) o.noCandidates = true;
  if (argv.includes("--no-stream")) o.noStream = true;
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith("--") && argv[i + 1] !== undefined && argv[i] !== "--no-draw" && argv[i] !== "--no-candidates" && argv[i] !== "--no-stream") { const k = argv[i].slice(2); o[k] = k === "url" ? argv[++i] : +argv[++i]; }
  return o;
}
const stamp = () => new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin" });
const log = (...a) => console.log(`[${stamp()}]`, ...a);
const RANKING_FILE = path.join(COCKPIT_DIR, "web", "ranking-model.json");
function readRanking(R) { try { const m = JSON.parse(fs.readFileSync(RANKING_FILE, "utf8")); return m && m.buckets ? m : R.emptyModel(); } catch (e) { return R.emptyModel(); } }

// A signal-0 kill: throws ESRCH if the pid is gone, succeeds (or throws EPERM, meaning it exists but is not ours to signal) if
// it is still running. Node supports this on Windows too. Only ever false on a clear "not found".
function isPidAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e && e.code === "EPERM"; }
}

// Is another watcher already running? Pure (the pid check is injected, default the real OS one): reads the heartbeat file the
// same way the page does (fresh and alive: true means yes), then confirms the recorded pid is still a real process. A hard
// kill (Task Manager, a crash, a power loss) never runs the exit handler that marks the heartbeat alive: false, so without this
// check its last heartbeat looks "alive" for up to HEARTBEAT_MAX_MS and falsely refuses every restart in that window. A crashed
// watcher's stale heartbeat also ages out after HEARTBEAT_MAX_MS on its own, same threshold the page uses for its "Alerts off" chip.
function lockStatus(file, now, pidAlive) {
  let h = null;
  try { h = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { return { locked: false }; }
  if (!h || !h.alive || !Number.isFinite(h.updatedAt)) return { locked: false };
  const ageMs = now - h.updatedAt;
  if (ageMs >= HEARTBEAT_MAX_MS) return { locked: false };
  if (Number.isFinite(h.pid) && !(pidAlive || isPidAlive)(h.pid)) return { locked: false };
  return { locked: true, pid: h.pid, ageMs };
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const lock = lockStatus(HEARTBEAT_FILE, Date.now());
  if (lock.locked) { log(`Another watcher is already running (pid ${lock.pid}, last heartbeat ${Math.round(lock.ageMs / 1000)}s ago). Stop it before starting a new one: two watchers scanning at once can double an alert or miss one.`); process.exitCode = 1; return; }
  // Claim the lock at once, before the first scan even starts (a full scan of 15 coins can take longer than the gap between two
  // "npm run watch" started a few seconds apart, which would otherwise let both slip past the check above).
  writeHeartbeat(true, { starting: true });
  const { E, S, Live, X, T, A, R } = loadEngine();
  const uiOpts = { fee: 0.0005, accountSize: o.account, riskPct: 0.0033 };
  const last = new Map(), failing = new Set(); // last good result per coin, and coins already reported as failing
  let stopping = false, wake = null, serverDown = false, lastTickAt = Date.now();
  // What the next heartbeat pulse repeats between scans (below): replaced with fresh stats on every successful tick, replaced
  // with the error on a failed one, so a pulse can never overwrite a visible failure with a falsely clean heartbeat.
  let heartbeatExtra = {};
  const sleep = (ms) => new Promise((r) => { wake = r; setTimeout(r, ms); });
  const stop = () => { stopping = true; if (wake) wake(); };
  process.on("SIGINT", stop); process.on("SIGTERM", stop);

  // The candidate recorder (tools/shadow.js) runs beside the watcher: it records the frozen research candidates on live candles and
  // journals the ones marked live once their order filled. A child process, so its structure maths never delays the scan; restarted
  // after a crash, stopped with the watcher. --no-candidates turns it off.
  let candidateProc = null;
  const startCandidates = () => {
    if (o.noCandidates || stopping) return;
    candidateProc = require("child_process").spawn(process.execPath, ["--max-old-space-size=4000", path.join(__dirname, "shadow.js"), "--url", o.url], { stdio: ["ignore", "inherit", "inherit"] });
    candidateProc.on("exit", (code) => { candidateProc = null; if (!stopping) { log(`Candidate recorder stopped (${code}). Restarting in 30 seconds.`); setTimeout(startCandidates, 30000); } });
  };
  startCandidates();
  process.on("exit", () => { if (candidateProc) candidateProc.kill(); });

  // The scan runs when a 5m candle has just closed (a setup is confirmed by a closed candle, so nothing can change in between), and
  // twice more within 15 seconds in case Kraken was a moment late with the new candle.
  const SCAN_DELAYS_MS = [1500, 6500, 14500];
  const nextScanTime = (t) => { const base = Math.floor(t / MS5) * MS5; for (const b of [base, base + MS5]) for (const d of SCAN_DELAYS_MS) if (b + d > t + 250) return b + d; };

  // The fast lane: a live price (Kraken WebSocket) that touches the stop or the take profit of an open trade closes it that second,
  // without waiting for a scan. The scan below settles from the candles as before; both write the same result.
  const prices = new Map(); // coin -> { price, time }
  let journalCache = [], journalCacheAt = 0, fastBusy = false;
  const closing = new Set();
  const PS = require("./price-stream.js"), slots = PS.createSlots({ m5: MS5 });
  const stream = o.noStream ? null : PS.start({ coins: E.WATCHLIST, log, onPrice: (coin, price, time) => { prices.set(coin, { price, time }); slots.feed(coin, price, time); } });
  const fastLane = async () => {
    if (fastBusy) return;
    fastBusy = true;
    try {
      // the trades that run, refreshed every 5 seconds (a small answer: no candles), so a trade saved a moment ago is watched at once
      if (Date.now() - journalCacheAt > 5000) {
        try { const d = await api("GET", "/api/journal?open=1"); const keep = journalCache.filter((e) => !J.isOpen(e)); journalCache = keep.concat(d.entries); journalCacheAt = Date.now(); } catch (e) { /* the scan reads it again */ }
      }
      const t = Date.now();
      for (const e of journalCache) {
        if (!J.isOpen(e) || closing.has(e.id)) continue;
        const p = prices.get(e.coin);
        if (!p || t - p.time > 30000) continue;
        const s = J.settlement(e, [], t, { price: p.price, time: p.time });
        if (!s) continue;
        closing.add(e.id);
        try {
          await api("POST", "/api/journal", s.body);
          e.status = "closed"; Object.assign(e, { outcome: s.body.outcome, rMultiple: s.body.rMultiple, resolvedTime: s.body.resolvedTime });
          log(`${e.coin} ${e.dir === 1 ? "long" : "short"} closed at the ${s.body.exitKind === "target" ? "take profit" : "stop loss"} the moment price touched it (${s.result.rMultiple.toFixed(2)}R).`);
        } catch (err) { closing.delete(e.id); log(`Could not close ${e.id}: ${err.message}`); }
      }
    } finally { fastBusy = false; }
  };
  const fastTimer = setInterval(() => { fastLane().catch(() => {}); }, 1000);

  // Forming setups: while a killzone runs, every 5 seconds each coin whose forming candle is breaking a level is previewed as if the
  // candle closed now (engine/forming.js). The result is data/forming.json, which the page shows as marked rows with a countdown. A
  // forming setup is never alerted or journaled: only the closed candle confirms it, and the scan above does that. Trigger-close
  // provisional candidates (the live London and NY AM ones) are previewed the same way, next to the killzone system's own setups;
  // a limit-entry candidate (NY PM) is not, since it has no result the instant its trigger candle closes (its own waiting order is
  // already a preview once it exists). The registry is re-read every tick, so an updated candidate needs no watcher restart.
  const FORMING_FILE = path.join(JOURNAL_DIR, "forming.json"), Fm = require("../engine/forming.js");
  const loadFormingCandidates = () => { try { return require("./shadow.js").loadCandidates().filter((c) => c.live); } catch (e) { return []; } };
  let formingBusy = false, formingHadRows = false;
  const writeForming = (rows) => { try { const tmp = FORMING_FILE + ".tmp"; fs.writeFileSync(tmp, JSON.stringify({ updatedAt: Date.now(), rows })); fs.renameSync(tmp, FORMING_FILE); formingHadRows = rows.length > 0; } catch (e) { /* the next tick writes it */ } };
  const agg15 = (m5, f5) => { const slot = Math.floor(f5.time / (3 * MS5)) * 3 * MS5, parts = m5.filter((b) => b.time >= slot && b.time < f5.time).concat([f5]); return { time: slot, open: parts[0].open, high: Math.max(...parts.map((b) => b.high)), low: Math.min(...parts.map((b) => b.low)), close: f5.close }; };
  const formingTick = () => {
    if (formingBusy) return;
    formingBusy = true;
    try {
      const t = Date.now(), sess = E.sessionOf(t);
      if (!["London", "NYAM", "NYPM"].includes(sess)) { if (formingHadRows) writeForming([]); return; }
      const running = new Set(journalCache.filter(J.isOpen).map((e) => e.coin)), rows = [];
      const cands = loadFormingCandidates(); // re-read every tick, so an updated candidate registry needs no watcher restart
      for (const [coin, res] of last) {
        if (running.has(coin)) continue; // one trade per coin: a coin with a running trade forms nothing
        const f5 = slots.get(coin, "m5"), lastClosed = res.data.m5[res.data.m5.length - 1];
        if (!f5 || !lastClosed || lastClosed.time + MS5 !== f5.time || t - prices.get(coin)?.time > 60000) continue; // the scan must hold the candle right before the forming one
        const forming = { m5: f5, m15: agg15(res.data.m5, f5) };
        let list = [];
        try { list = Fm.previewSetups(S, res.data, forming, S.liveStyles()); } catch (e) { /* a preview never stops the watcher */ }
        for (const s of list) { const row = Live.toUi(s, coin, uiOpts); delete row.facts; delete row.labels; rows.push(row); }
        try { rows.push(...Fm.previewCandidates(CA, CR, cands, res.data, forming, { symbol: coin, now: t })); } catch (e) { /* a preview never stops the watcher */ }
      }
      writeForming(rows);
    } finally { formingBusy = false; }
  };
  const formingTimer = setInterval(formingTick, 5000);
  // The scan itself only ticks in the first 15 seconds after each 5-minute candle close (see nextScanTime below), so its own
  // heartbeat write goes quiet for most of every cycle. HEARTBEAT_MAX_MS (2 minutes) is deliberately tighter than that gap, so
  // without a pulse the page's "Alerts on" chip would flip to "off" like clockwork every 5 minutes even on a perfectly healthy
  // watcher. This repeats the last known state often enough that the chip only ever goes stale when the process really has.
  const pulseTimer = setInterval(() => { try { writeHeartbeat(true, Object.assign({ coins: last.size, failing: [...failing] }, heartbeatExtra)); } catch (e) { /* nothing to write to */ } }, 30000);
  process.on("exit", () => { clearInterval(fastTimer); clearInterval(formingTimer); clearInterval(pulseTimer); if (stream) stream.stop(); });

  const api = async (method, p, body) => {
    const res = await fetch(o.url + p, { signal: AbortSignal.timeout(15000), method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error(`${method} ${p} answered ${res.status}`);
    return res.json();
  };
  // 5m candles from the server's candle store, the forming one included, as { time, open, high, low, close }.
  const storeFive = async (coin, from, to) => {
    const d = await api("GET", `/api/candles?coin=${coin}&tf=5m&from=${Math.floor(from)}&to=${Math.floor(to)}&forming=1`);
    const rows = (d.candles || []).concat(d.forming ? [d.forming] : []);
    return rows.map((a) => ({ time: a[0], open: a[1], high: a[2], low: a[3], close: a[4] }));
  };
  const merge = (a, b) => { const m = new Map(); for (const x of a) m.set(x.time, x); for (const x of b) m.set(x.time, x); return [...m.values()].sort((p, q) => p.time - q.time); };

  // automatic TradingView drawing: the server's registry of our drawings decides what is already drawn
  const tvQueue = createQueue({
    log, entryAtOf: (e) => J.entryAt(e),
    post: async (payload) => { const r = await fetch(o.url + "/api/tradingview/position", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(70000) }); const j = await r.json().catch(() => ({})); if (!r.ok || j.ok === false) throw new Error(j.message || `answered ${r.status}`); return j; },
  });
  const drawOff = () => o.noDraw || fs.existsSync(path.join(JOURNAL_DIR, "tv-autodraw-off"));
  const aiAsked = new Set(); // setups this watcher has sent for an AI review (the server reviews each id once anyway)
  log(`Nexus watcher started. Server ${o.url}, scanning ${E.WATCHLIST.length} coins the second each 5 minute candle closes, live prices ${o.noStream ? "off" : "on"}. Ctrl+C to stop.`);
  while (!stopping) {
    const t0 = Date.now(), now = t0;
    // the settings the trader approved on the Progress page, read every loop so an approval takes effect without a restart
    try { S.applyApproved(JSON.parse(fs.readFileSync(path.join(JOURNAL_DIR, "approved-settings.json"), "utf8"))); } catch (e) { S.applyApproved(null); }
    if (now - lastTickAt > o.interval * 3000) log(`Woke up after ${Math.round((now - lastTickAt) / 60000)} minutes, catching up.`);
    lastTickAt = now;

    try {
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

      // 2. what the journal already holds
      let journal = null, dismissed = [];
      try { const data = await api("GET", "/api/journal"); journal = data.entries; dismissed = data.dismissed || []; journalCache = journal; journalCacheAt = Date.now(); if (serverDown) { serverDown = false; log("Server is back."); } }
      catch (e) { if (!serverDown) { serverDown = true; log(`Server not reachable at ${o.url}. Alerts still work, journaling waits. Start it with: npm run dev`); } }

      // 3. the newest 5m candles, forming one included, for every coin with a trade to watch (a touch closes a trade at once)
      const five = new Map();
      const watchCoins = new Set([...(journal || []).filter(J.isOpen).map((e) => e.coin), ...[...last.values()].flatMap((r) => r.setups.length ? [r.coin] : [])]);
      for (const [coin, r] of last) five.set(coin, r.data.m5);
      // one request per coin, all at once (they do not depend on each other); a coin that fails keeps the scan's closed candles
      if (journal) {
        const got = await Promise.allSettled([...watchCoins].map((coin) => storeFive(coin, now - 30 * 60000, now).then((b) => [coin, b])));
        for (const g of got) if (g.status === "fulfilled") five.set(g.value[0], merge(five.get(g.value[0]) || [], g.value[1]));
      }
      const fiveOf = (coin) => five.get(coin) || [];
      // the open candle of every coin, from the store (its true open, high and low so far), then the price stream moves it on
      if (journal && ["London", "NYAM", "NYPM"].includes(E.sessionOf(now))) {
        await Promise.allSettled([...last.keys()].map(async (coin) => {
          const b = await storeFive(coin, now - 10 * 60000, now), slot = Math.floor(now / MS5) * MS5, f = b.find((x) => x.time === slot);
          if (f) slots.seed(coin, "m5", f);
        }));
      }

      // 4. the setups as rows, ranked, and which of them are blocked by an open trade on the same coin
      const rows = [];
      for (const [coin, r] of last) for (const s of r.setups) rows.push(Live.toUi(s, coin, uiOpts));
      const blocked = blockedKeys({ rows, journal, fiveOf, now });
      const jModel = (journal || []).filter((e) => e.status === "closed" && Number.isFinite(e.rMultiple) && !e.blockedBy)
        .reduce((m, e) => R.addTrade(m, { styleId: e.snapshot && e.snapshot.styleId, grade: e.grade, sess: e.sess, coin: e.coin, dir: e.dir, facts: e.snapshot && e.snapshot.facts, rMultiple: e.rMultiple }), R.emptyModel(readRanking(R).cuts));
      const ranked = new Map(R.rankSetups(rows.filter((r) => !blocked.has(r.key)), readRanking(R), (r) => J.enterUntil(r, J.confirmedAtMs(r)) - now, jModel).map((r) => [r.key, r]));

      // 5. alerts (a fresh ledger read every loop, so the page's acknowledgements count)
      const ledger = openLedger();
      const priceOf = (r) => { const b = fiveOf(r.coin); return b.length ? b[b.length - 1].close : undefined; };
      const plan = decide({ rows: rows.map((r) => ranked.get(r.key) || r), journalIds: new Set((journal || []).map((e) => e.id).concat(dismissed)), ledger, now, blocked, priceOf });
      if (plan.first) log(`First run: ${plan.seed.length} setup(s) on screen remembered silently, alerts start with the next new setup.`);
      for (const r of plan.alerts) { const t = alertText(r); log(`ALERT ${t.title}. ${t.body}`); toast(t.title, t.body).then((ok) => { if (!ok) log("Toast could not be shown, used the console and a beep."); }); }

      // 5b. the optional AI opinion (the server has it on only with NEXUS_AI_REVIEW=1): each fresh setup is sent once, and a
      // separate "AI take" alert needs Nexus and Claude to agree. Any problem means no AI alert; the Nexus alert above is unchanged.
      if (journal) {
        let aiState = null;
        try { aiState = await api("GET", "/api/ai"); } catch (e) { aiState = null; }
        if (aiState && aiState.enabled) {
          const reviews = aiState.reviews || {};
          for (const r of plan.valid) {
            if (reviews[r.key] || aiAsked.has(r.key)) continue;
            aiAsked.add(r.key);
            try { reviews[r.key] = (await api("POST", "/api/ai/review", { snapshot: AI.buildSnapshot(r, { now, confirmedAt: J.confirmedAtMs(r), journal, feePerSide: uiOpts.fee }) })).review; }
            catch (e) { log(`AI review of ${r.key} not started: ${e.message}`); }
          }
          const dayFull = J.riskUsedToday(journal, now) >= o.account * 0.01;
          for (const r of AI.planAiAlerts({ valid: plan.valid, reviews, ledger, enabled: true, threshold: aiState.threshold, dayFull, now, evidencePolicy: aiState.evidencePolicy })) {
            const rv = reviews[r.key], t = alertText(r), title = `AI TAKE (${Math.round(rv.confidence * 100)}%): ${t.title}`;
            log(`ALERT ${title}. ${rv.reason}`);
            toast(title, `${rv.reason} ${t.body}`).then((ok) => { if (!ok) log("Toast could not be shown, used the console and a beep."); });
          }
        }
      }

      // 6. save detections, settle running trades, follow closed trades after their exit, all through the server
      if (journal) {
        for (const r of plan.toJournal) {
          try {
            const res = last.get(r.coin), at = J.confirmedAtMs(r);
            const s = J.settlement(J.probeOf(r), fiveOf(r.coin), now);
            const context = res.data.m5.length && res.data.m5[0].time <= at ? X.contextAt(res.c, at, { dir: r.dir, entry: r.entry, stop: r.stop, target: r.target }) : null;
            const entry = J.buildAutoEntry(r, { now, candles5m: res.data.m5, context, rules: S.effectiveOptions(), styles: S.liveStyles().map((s) => s.id), engineVersion: S.ENGINE_VERSION, berlinTime: new Date(at).toLocaleString("en-GB", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }), result: s && s.result });
            if (blocked.has(r.key)) entry.blockedBy = blocked.get(r.key);
            await api("POST", "/api/journal", entry);
            log(`Saved ${r.coin} ${r.dir === 1 ? "long" : "short"} (${r.key.split("|")[2] || ""})${entry.blockedBy ? ", skipped: another trade on the coin is open" : ""}.`);
          } catch (e) { log(`Could not save ${r.key}: ${e.message}`); }
        }
        for (const e of journal) {
          try {
            if (J.isOpen(e)) {
              const at = J.entryAt(e);
              let bars = fiveOf(e.coin);
              if (!bars.length || bars[0].time > at) bars = merge(await storeFive(e.coin, Math.max(at - 3 * MS5, now - 4900 * MS5), now), bars);
              const s = J.settlement(e, bars, now);
              if (!s) continue;
              await api("POST", "/api/journal", s.body);
              log(`${e.coin} ${e.dir === 1 ? "long" : "short"} closed at the ${s.body.exitKind === "target" ? "take profit" : "stop loss"} (${s.result.rMultiple.toFixed(2)}R).`);
            } else if (e.status === "closed" && !e.manualOverride && J.exitKindOf(e) && Number.isFinite(e.resolvedTime) && !(e.afterExit && Number.isFinite(e.afterExit.endAt)) && now >= e.resolvedTime + 2 * MS5) {
              const to = Math.min(now, e.resolvedTime + A.followMsOf(J.exitKindOf(e)) + MS5);
              const f = A.followUp({ dir: e.dir, entry: e.entry, stop: e.stop, target: e.target }, { exit: J.exitKindOf(e), resolvedTime: e.resolvedTime }, await storeFive(e.coin, e.resolvedTime, to), now);
              if (f && f.verdict !== "watching") {
                // the market when the trade closed, from the coin's scan when its candles reach back that far
                const res = last.get(e.coin), trade = { dir: e.dir, entry: e.entry, stop: e.stop, target: e.target };
                let exitContext = null;
                try { if (!e.exitContext && res && res.data.m5.length && res.data.m5[0].time <= e.resolvedTime) exitContext = T.exitContextAt(X, res.c, e.resolvedTime, trade, e.context); } catch (err) { /* saved without it */ }
                await api("POST", "/api/journal/annotate", Object.assign({ id: e.id, afterExit: f }, exitContext ? { exitContext } : {}));
                log(`${e.coin}: ${f.text}`);
              }
            }
          } catch (err) { log(`Could not update ${e.id}: ${err.message}`); }
        }
      }

      // 7. draw new setups on TradingView in the background (never awaited: the scan does not wait for the chart)
      if (journal && !drawOff()) {
        try {
          const drawn = new Set(Object.keys((await api("GET", "/api/tradingview/drawings")).drawings || {}));
          tvQueue.offer(journal, drawn); tvQueue.prune(); tvQueue.pump().catch((e) => log(`TradingView queue: ${e.message}`));
        } catch (e) { /* the server was busy: the next loop offers again */ }
      }

      heartbeatExtra = { lastScanMs: Date.now() - t0, tradingview: drawOff() ? "off" : tvQueue.stats() };
      writeHeartbeat(true, Object.assign({ coins: last.size, failing: [...failing] }, heartbeatExtra));
    } catch (e) {
      // One bad tick must never end the whole watcher: log it, mark the heartbeat so the page can show it, try again next tick.
      log(`Scan failed, trying again next tick: ${(e && e.stack) || e}`);
      heartbeatExtra = { lastError: String((e && e.message) || e), lastErrorAt: Date.now() };
      try { writeHeartbeat(true, Object.assign({ coins: last.size }, heartbeatExtra)); } catch (e2) { /* nothing to write to */ }
    }
    if (stopping) break;
    await sleep(Math.max(1000, nextScanTime(Date.now()) - Date.now()));
  }
  try { writeHeartbeat(false); } catch (e) { /* nothing to write to */ }
  log("Watcher stopped.");
}

module.exports = { decide, blockedKeys, alertText, fileStorage, openLedger, writeHeartbeat, toast, parseArgs, loadEngine, lockStatus, ALERTS_FILE, HEARTBEAT_FILE, HEARTBEAT_MAX_MS, FRESH_MS };
if (require.main === module) {
  // A last resort net, not the main defense: every scan tick already has its own try/catch (see the while loop above), so this
  // is only for something outside it (a detached timer callback, a rejected promise nobody awaited). Without this Node's default
  // is to exit with no trace in the log, which is exactly the silent-death bug this guards against: mark the heartbeat dead, log
  // it plainly, and exit with a distinct code so a crash is never mistaken for "still running, just quiet".
  const fatal = (kind) => (e) => {
    console.error(`Watcher ${kind}:`, (e && e.stack) || e);
    try { writeHeartbeat(false, { fatal: String((e && e.message) || e), fatalKind: kind }); } catch (x) { /* nothing to write to */ }
    process.exit(1);
  };
  process.on("uncaughtException", fatal("crashed (uncaught exception)"));
  process.on("unhandledRejection", fatal("crashed (unhandled rejection)"));
  main().catch(fatal("crashed"));
}
