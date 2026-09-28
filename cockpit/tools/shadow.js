#!/usr/bin/env node
// Candidate recorder: runs the frozen research candidates (research/frozen-candidates.json) forward on live Kraken candles.
//   node cockpit/tools/shadow.js [--url http://127.0.0.1:8000] [--once] [--from 2026-09-26T00:00:00Z] [--coins BTC,ETH] [--no-journal]
// It uses the code of the backtest (engine/candidates.js events and features, engine/specs.js, engine/settlement.js), so a forward
// record and a backtest are the same measurement. It reads the running server's candle store and writes cockpit/data/shadow.json
// (served at /api/shadow: the forward record and the orders that wait for their retest). A candidate with "live": true in the registry
// is also journaled: once its order has filled (or its trigger-close entry happened) it is saved as a normal auto trade, once, and
// the usual settling closes it. Nothing here places an order or changes a rule. Every cycle recomputes from the start date, so a
// restart or a second copy cannot make a duplicate. Closed 5m candles only; a limit order that has not filled stays "waiting".
const fs = require("fs");
const path = require("path");
const { flag, run } = require("./cli-flags.js");
const E = require("../engine/market.js");
const CA = require("../engine/candidates.js");
const SP = require("../engine/specs.js");
const JR = require("../engine/journal-rules.js");

const M5 = 300000, DAY = 86400000;
const FILE = path.join(process.env.NEXUS_JOURNAL_DIR || path.join(__dirname, "..", "data"), "shadow.json");
const REGISTRY = path.join(__dirname, "..", "research", "frozen-candidates.json");
const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);

function loadCandidates() {
  const reg = JSON.parse(fs.readFileSync(REGISTRY, "utf8"));
  return reg.candidates.map((c) => {
    const plan = JSON.parse(fs.readFileSync(path.join(path.dirname(REGISTRY), c.plan), "utf8"));
    const spec = plan.specs.find((s) => s.specId === c.specId);
    if (!spec) throw new Error(`${c.specId} is not in ${c.plan}`);
    const problems = SP.validateSpec(spec);
    if (problems.length) throw new Error(`${c.specId}: ${problems.join("; ")}`);
    return Object.assign({}, c, { spec, specHash: SP.specHash(spec) });
  });
}

// observe() lives in engine/candidate-runner.js: the recorder, the Backtesting page and the nightly backtest all call it.
const { observe } = require("../engine/candidate-runner.js");

function summarize(obs) {
  const closed = obs.filter((o) => o.state === "closed"), r = closed.map((o) => o.r);
  return {
    waiting: obs.filter((o) => o.state === "waiting").length, open: obs.filter((o) => o.state === "open").length, closed: closed.length,
    cancelled: obs.filter((o) => o.state === "cancelled").length, wins: closed.filter((o) => o.r > 0).length,
    avgR: r.length ? r3(r.reduce((s, x) => s + x, 0) / r.length) : null, totalR: r3(r.reduce((s, x) => s + x, 0)),
  };
}


// ---------------------------------------------------------------- live candidates: a filled order is a normal auto trade in the journal
// A candidate with "live": true in frozen-candidates.json is also offered as a setup and journaled like any detection once it is filled
// (a limit order that filled, or a trigger-close entry). Until the fill it only exists here, as a waiting order the page lists in Enter now.
const TFM = { "5m": 300000, "15m": 900000 };
// obs: one observation of observe(); returns the journal entry (JournalRules.buildAutoEntry) or null while the order has not filled.
function journalEntryFor(cand, obs, now) {
  if (obs.state !== "open" && obs.state !== "closed") return null;
  const limit = Number.isFinite(obs.filledAt) && obs.filledAt !== obs.confirmedAt;
  // a filled limit is entered at the close of its fill candle (a 5m candle); a trigger-close entry at the close of the trigger candle
  const tf = limit ? "5m" : obs.triggerTf, time = limit ? obs.filledAt : obs.confirmedAt - (TFM[obs.triggerTf] || 900000);
  const d = {
    key: obs.id, coin: obs.coin, tf, execTf: tf === "5m" ? "m5" : "m15", time, entryTime: time, sess: obs.session, dir: obs.dir,
    pattern: cand.livePattern || cand.label, grade: "-", entry: obs.entry, stop: obs.stop, target: obs.target, rewardR: obs.plannedR, riskUsd: null, styleId: cand.specId,
    setupName: cand.livePattern || cand.label, setupId: cand.specId, targetKind: obs.targetKind || null, stopKind: obs.stopKind || null, checks: obs.checks || null,
    state: limit ? "limit filled" : "entered at the trigger close", grossR: true, // settled in gross R like the backtest that chose the rule
  };
  let result = null;
  if (obs.state === "closed") {
    result = { outcome: obs.r > 0 ? "win" : "loss", rMultiple: obs.r, resolvedTime: obs.closedAt - M5, exit: obs.outcome, exitPrice: obs.outcome === "stop" ? obs.stop : obs.target };
  }
  return JR.buildAutoEntry(d, { now, candles5m: [], context: null, rules: { candidate: cand.specId, specHash: cand.specHash }, engineVersion: CA.ENGINE_VERSION, berlinTime: null, result });
}


// One Windows toast per order and per entry, ever: the ids already announced are kept in shadow-alerts.json beside the record.
const ALERTS = path.join(path.dirname(FILE), "shadow-alerts.json");
const fmtP = (p) => (p >= 100 ? p.toFixed(2) : p >= 1 ? p.toFixed(4) : p.toFixed(6));
function alertText(cand, x, kind) {
  const name = cand.livePattern || cand.label, side = x.dir === 1 ? "Long" : "Short";
  return { title: `${kind === "limit" ? "LIMIT ORDER" : "ENTER NOW"}: ${name} ${side} ${x.coin}`, body: `${kind === "limit" ? "Place a limit at" : "Entry"} ${fmtP(x.entry)}, stop ${fmtP(x.stop)}, take profit ${fmtP(x.target)} (${(Math.round(x.plannedR * 10) / 10).toFixed(1)}R). Provisional rule, not validated.` };
}
async function alertOnce(id, text, o) {
  if (o.noAlert) return;
  let seen = {};
  try { seen = JSON.parse(fs.readFileSync(ALERTS, "utf8")); } catch (e) { /* first alert */ }
  if (seen[id]) return;
  seen[id] = Date.now();
  for (const k of Object.keys(seen)) if (Date.now() - seen[k] > 3 * 86400000) delete seen[k];
  fs.mkdirSync(path.dirname(ALERTS), { recursive: true }); fs.writeFileSync(ALERTS, JSON.stringify(seen));
  try { await require("./watcher.js").toast(text.title, text.body); } catch (e) { console.error("shadow: toast failed: " + e.message); }
}

// One trade per coin (docs/cockpit.md section 12): a live candidate setup on a coin is blocked while an earlier trade on that coin is
// open (a journal trade that runs, or an earlier live order of a candidate that waits or runs). Cancelled orders never blocked anything.
// obs: the observations of live candidates; open: the journal's open entries. Returns Map id -> the id that blocks it.
function blockedByOpen(obs, open, cands) {
  const live = new Set(cands.filter((c) => c.live).map((c) => c.specId)), out = new Map(), active = new Map(); // coin -> [{ id, until }]
  const momentOf = (x) => (Number.isFinite(x.filledAt) && x.filledAt !== x.confirmedAt ? x.filledAt + M5 : x.confirmedAt);
  for (const e of open) {
    const at = JR.entryAt(e);
    if (!Number.isFinite(at)) continue;
    if (!active.has(e.coin)) active.set(e.coin, []);
    active.get(e.coin).push({ id: e.id, from: at, until: Infinity });
  }
  for (const x of obs.filter((o) => live.has(o.specId) && o.state !== "cancelled").sort((a, b) => a.confirmedAt - b.confirmedAt || a.id.localeCompare(b.id))) {
    const at = x.confirmedAt, list = active.get(x.coin) || [];
    const blocker = list.find((a) => a.id !== x.id && a.from <= at && a.until > at);
    if (blocker) { out.set(x.id, blocker.id); continue; }
    if (!list.some((a) => a.id === x.id)) list.push({ id: x.id, from: at, until: x.state === "closed" ? x.closedAt : Infinity });
    active.set(x.coin, list);
  }
  return out;
}

const toBars = (rows) => (rows || []).map((k) => ({ time: k[0], open: k[1], high: k[2], low: k[3], close: k[4], volume: k[5] }));

// Candle cache between cycles: the first cycle of a coin fetches the whole window, later ones only the newest candles (a few pages at most).
const cache = new Map(); // coin|tf -> bars
function mergeBars(old, fresh) {
  if (!old || !old.length) return fresh;
  const byTime = new Map(old.map((b) => [b.time, b]));
  for (const b of fresh) byTime.set(b.time, b);
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}
const WINDOW = { "5m": 95, "15m": 95, "1h": 95, "4h": 130, "1d": 430 }; // days of history each timeframe keeps
const TFMS = { "5m": M5, "15m": 3 * M5, "1h": 12 * M5, "4h": 48 * M5, "1d": 288 * M5 };

// The journal ids (and the ones the trader deleted), so a filled order is saved once.
async function journalIds(api) {
  const d = await api("/api/journal");
  return { ids: new Set((d.entries || []).map((e) => e.id)), dismissed: new Set(d.dismissed || []), open: (d.entries || []).filter((e) => e.status === "open") };
}

async function once(o) {
  const cands = loadCandidates(), now = Date.now(), closedUntil = Math.floor(now / M5) * M5;
  let state = null;
  try { state = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) { /* first run */ }
  const startedAt = o.from || (state && state.startedAt) || closedUntil;
  const api = async (p, init) => { const r = await fetch(o.url + p, Object.assign({ signal: AbortSignal.timeout(60000) }, init)); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json(); };
  // the server answers at most 5000 candles a request: ask in pages
  const series = async (coin, tf) => {
    const k = coin + "|" + tf, have = cache.get(k), from = have && have.length ? have[have.length - 1].time - 3 * TFMS[tf] : now - WINDOW[tf] * DAY, step = 4900 * TFMS[tf], rows = [];
    for (let a = Math.floor(from / TFMS[tf]) * TFMS[tf]; a < closedUntil; a += step) {
      const b = Math.min(a + step - TFMS[tf], closedUntil);
      rows.push(...((await api(`/api/candles?coin=${coin}&tf=${tf}&from=${a}&to=${b}&forming=0`)).candles || []));
    }
    const merged = mergeBars(have, toBars(rows)), keepFrom = now - WINDOW[tf] * DAY;
    const kept = merged.filter((b) => b.time >= keepFrom);
    cache.set(k, kept);
    return kept;
  };
  const obs = [], coinsDone = [], errors = {};
  const fadeNeeded = cands.some((c) => c.spec.entryRule.fade);
  for (const coin of o.coins) {
    try {
      const data = { m5: await series(coin, "5m"), m15: await series(coin, "15m"), h1: await series(coin, "1h"), h4: await series(coin, "4h"), d: await series(coin, "1d") };
      if (data.m5.length < 1000 || data.d.length < 250) throw new Error("not enough candles yet");
      const c = CA.prepare(data, { exchange: "Kraken", sourceRole: "live" });
      const opts = { symbol: coin, fromTime: startedAt - 6 * 3600000, toTime: closedUntil, closedUntil };
      const evsN = CA.events(c, opts), evsF = fadeNeeded ? CA.events(c, Object.assign({ fade: true }, opts)) : [];
      for (const ev of evsN.concat(evsF)) {
        if (ev.invalidReason || ev.confirmedAt < startedAt) continue;
        ev.features = CA.features(ev);
        for (const cand of cands) {
          if (!!cand.spec.entryRule.fade !== !!ev.isFade || !cand.spec.sessions.includes(ev.session)) continue;
          const x = observe(cand, ev, data.m5, closedUntil);
          if (x) obs.push(x);
        }
      }
      coinsDone.push(coin);
    } catch (e) { errors[coin] = String(e.message || e).slice(0, 160); }
  }
  obs.sort((a, b) => b.confirmedAt - a.confirmedAt);
  // the journal first: its open trades decide which live setups are blocked (one trade per coin)
  let jr = null;
  if (!o.noJournal) { try { jr = await journalIds(api); } catch (e) { console.error("shadow: journal read failed: " + e.message); } }
  const blocked = blockedByOpen(obs, jr ? jr.open : [], cands);
  for (const x of obs) if (blocked.has(x.id)) x.blockedBy = blocked.get(x.id);
  const out = {
    schema: "nexus-shadow/1", startedAt, updatedAt: now, engine: CA.ENGINE_VERSION, source: "Kraken live candles via the local server", coins: coinsDone, errors,
    candidates: cands.map((c) => ({ specId: c.specId, specHash: c.specHash, label: c.label, livePattern: c.livePattern || null, live: !!c.live, rule: c.rule, session: c.session, status: c.status, evidence: c.evidence, forward: summarize(obs.filter((x) => x.specId === c.specId)) })),
    observations: obs.slice(0, 500),
  };
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(out, null, 1)); fs.renameSync(tmp, FILE);
  // live candidates: a filled order (or a trigger-close entry) is journaled once as a normal auto trade
  let saved = 0;
  if (!o.noJournal) {
    try {
      if (!jr) throw new Error("no journal");
      const { ids, dismissed } = jr, byId = new Map(cands.filter((c) => c.live).map((c) => [c.specId, c]));
      for (const x of obs) {
        const cand = byId.get(x.specId);
        if (!cand || ids.has(x.id) || dismissed.has(x.id) || x.blockedBy) continue;
        const entry = journalEntryFor(cand, x, now);
        if (!entry) continue;
        await api("/api/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(entry) });
        saved++; console.error(`shadow: journaled ${x.coin} ${x.dir === 1 ? "long" : "short"} ${cand.livePattern || cand.specId}`);
        if (entry.status === "open") await alertOnce("enter|" + x.id, alertText(cand, x, "enter"), o);
      }
    } catch (e) { console.error("shadow: journal step failed: " + e.message); }
  }
  // an order that waits for its retest is a setup to place now: one alert, when it first appears
  for (const x of obs) {
    const cand = cands.find((c) => c.live && c.specId === x.specId);
    if (cand && x.state === "waiting" && x.expiresAt > now && !x.blockedBy) await alertOnce("limit|" + x.id, alertText(cand, x, "limit"), o);
  }
  console.error(`shadow: ${coinsDone.length}/${o.coins.length} coins, ${obs.length} observations, ${saved} journaled, ` + out.candidates.map((c) => `${c.specId} ${c.forward.closed} closed ${c.forward.avgR === null ? "-" : c.forward.avgR + "R"}`).join(", "));
  return out;
}

if (require.main === module) run(async () => {
  const argv = process.argv.slice(2);
  const o = { url: flag(argv, "url", "http://127.0.0.1:8000"), coins: flag(argv, "coins", E.WATCHLIST, { type: "list" }), interval: flag(argv, "interval", 2, { type: "int", min: 1, max: 240 }), noJournal: argv.includes("--no-journal"), noAlert: argv.includes("--no-alert"), from: null };
  const from = flag(argv, "from", "");
  if (from) { o.from = Date.parse(from); if (!Number.isFinite(o.from)) throw new Error("--from must be a date"); }
  await once(o);
  if (argv.includes("--once")) return;
  // one pass the moment each 5m candle has closed, and two more within 15 seconds in case Kraken was late with the new candle
  const nextRun = (t) => { const base = Math.floor(t / M5) * M5; for (const b of [base, base + M5]) for (const d of [2500, 8000, 15000]) if (b + d > t + 250) return b + d; };
  for (;;) { await new Promise((r) => setTimeout(r, Math.max(0, nextRun(Date.now()) - Date.now()))); try { await once(o); } catch (e) { console.error("shadow: " + e.message); } }
}, { name: "shadow" });
module.exports = { observe, summarize, loadCandidates, once, journalEntryFor, alertText, blockedByOpen };
