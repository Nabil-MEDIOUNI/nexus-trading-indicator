#!/usr/bin/env node
// Fills in the entry context (trade-context.js contextAt) for journal trades saved before the Cockpit kept it, from the server's
// candle store, and the trust the setup had at its entry (the market conditions at the trigger and the ranking model), so older
// trades show their trust in History. Closed trades also get the market at their exit (exitContext, trade-story.js), so the
// journal says what had changed since the entry. Only these two fields are written (/api/journal/annotate).
//   node cockpit/tools/backfill-context.js [--url http://127.0.0.1:8000] [--dry]
// Needs the server running. A trade whose candles the store no longer has is reported and left as it is.
const { flag, run } = require("./cli-flags.js");

function loadEngine() {
  const g = globalThis;
  g.NexusMarket = require("../engine/market.js"); g.NexusOrderBlocks = require("../engine/order-blocks.js");
  g.NexusKillzoneCompare = require("../engine/killzone-compare.js"); g.NexusDetector = require("../engine/detector.js");
  return { S: g.NexusDetector, X: require("../engine/trade-context.js"), J: require("../engine/journal-rules.js"), R: require("../engine/ranking.js"), T: require("../engine/trade-story.js") };
}

// The same candle plan as the page's describeTrade: enough history for the Daily swing, candles closed by the entry only.
const PLAN = { m5: ["5m", 3], m15: ["15m", 8], h1: ["1h", 32], h4: ["4h", 120], d: ["1d", 260] };

async function main() {
  const argv = process.argv.slice(2);
  const url = flag(argv, "url", "http://127.0.0.1:8000"), dry = argv.includes("--dry");
  const { S, X, J, R, T } = loadEngine();
  const fs = require("fs"), path = require("path");
  let model = R.emptyModel();
  try { model = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "web", "ranking-model.json"), "utf8")); } catch (e) { /* no model yet: trust stays empty */ }
  const api = async (method, p, body, tries = 3) => {
    const res = await fetch(url + p, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) });
    if (res.status === 502 && tries > 1) { await new Promise((r) => setTimeout(r, 2000)); return api(method, p, body, tries - 1); } // Kraken busy, try again
    if (!res.ok) throw new Error(`${method} ${p} answered ${res.status}`);
    return res.json();
  };
  const { entries } = await api("GET", "/api/journal");
  const priced = (e) => Number.isFinite(e.entry) && Number.isFinite(e.stop) && Number.isFinite(e.target);
  // also trades saved while the live volatility rank was always empty (fixed 2026-09-24)
  const todo = entries.filter((e) => (!e.context || !e.context.trust || (e.context.facts && e.context.facts.volRank === null)) && priced(e));
  const load = async (coin, at) => {
    const data = {};
    for (const [k, [tf, days]] of Object.entries(PLAN)) {
      const d = await api("GET", `/api/candles?coin=${coin}&tf=${tf}&from=${at - days * 86400000}&to=${at}`);
      data[k] = (d.candles || []).map((a) => ({ time: a[0], open: a[1], high: a[2], low: a[3], close: a[4], volume: a[5] }));
    }
    return data;
  };
  let done = 0; const failed = [];
  for (const e of todo) {
    const at = J.entryAt(e);
    if (!Number.isFinite(at)) { failed.push(`${e.id}: no entry time`); continue; }
    let data;
    try { data = await load(e.coin, at); } catch (err) { failed.push(`${e.id}: ${err.message}`); continue; }
    // Kraken keeps only about 2.5 days of 5m candles, so an older trade may have few: its 5m structure is then marked as partial.
    if (data.m5.length < 12 || data.m15.length < 300 || data.h1.length < 100 || data.h4.length < 100 || data.d.length < 60) {
      failed.push(`${e.id}: not enough stored candles (5m ${data.m5.length}, 15m ${data.m15.length}, 1H ${data.h1.length}, 4H ${data.h4.length}, D ${data.d.length})`);
      continue;
    }
    const c = S.prepare(data, { fee: 0.0005 });
    const context = e.context ? Object.assign({}, e.context) : Object.assign(X.contextAt(c, at, { dir: e.dir, entry: e.entry, stop: e.stop, target: e.target }), { backfilled: true });
    if (!e.context && data.m5.length < 300) context.partial = [`5m structure from ${data.m5.length} candles only`];
    // the market conditions at the trigger candle and the trust the ranking gives them
    const X5 = e.tf === "15m" ? "m15" : "m5", ms = X5 === "m15" ? 900000 : 300000, i = S.lastClosedIdx(c.data[X5], ms, at);
    const facts = i >= 0 ? S.factsAt(c, X5, i, at) : null;
    if (facts) {
      const ex = R.expectedR(model, { styleId: e.snapshot && e.snapshot.styleId, grade: e.grade, sess: e.sess, coin: e.coin, dir: e.dir, facts });
      Object.assign(context, { facts, trust: R.trustOf(ex.expR), expR: Math.round(ex.expR * 1000) / 1000 });
    }
    if (!dry) await api("POST", "/api/journal/annotate", { id: e.id, context });
    e.context = context;
    done++;
  }
  console.log(`${todo.length} trades without a context, ${done} filled in${dry ? " (dry run, nothing saved)" : ""}, ${failed.length} left as they are.`);
  // the market at the exit of every closed trade that does not have it yet
  const exits = entries.filter((e) => e.status === "closed" && !e.exitContext && Number.isFinite(e.resolvedTime) && priced(e));
  let exitsDone = 0;
  for (const e of exits) {
    try {
      const data = await load(e.coin, e.resolvedTime);
      if (data.m15.length < 300 || data.h1.length < 100 || data.h4.length < 100 || data.d.length < 60) { failed.push(`${e.id}: not enough stored candles at the exit`); continue; }
      const exitContext = T.exitContextAt(X, S.prepare(data, { fee: 0.0005 }), e.resolvedTime, { dir: e.dir, entry: e.entry, stop: e.stop, target: e.target }, e.context);
      if (!dry) await api("POST", "/api/journal/annotate", { id: e.id, exitContext });
      exitsDone++;
    } catch (err) { failed.push(`${e.id} (exit): ${err.message}`); }
  }
  console.log(`${exits.length} closed trades without the market at the exit, ${exitsDone} filled in.`);
  for (const f of failed) console.log("  " + f);
}

if (require.main === module) run(main, { name: "backfill_context" });
