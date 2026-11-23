// The one process a system's rule runs in (docs/simulator.md, After graduation). It is given its candles as plain data on
// stdin and holds nothing else: no database, no other rule, no other system. tools/rule-host.js starts it under node's
// --permission (it reads the engine, the tools and the rule's own folder only), --frozen-intrinsics (a rule cannot change
// Array or Object for anyone) and --disallow-code-generation-from-strings, and tools/rule-lock.js refuses every module of
// node's own once the kit is loaded. What it prints is only the rule's own trades: every check of them (the lookahead cut,
// the rows' shape) is made by the host, outside this process (a review, 2026-11-23: in one process with the history and
// the checks, a rule could reach the open database and hide its own lookahead).
//
//   stdin  { module, setup, candles?, jobs: [{ coin, from, to, candles? }] }, candles { b5, b15, b1h, htf: { 4h, 1d, 1w }, m1 }
//          each bar [time, open, high, low, close, volume], each minute [time, open, high, low, close]. A job without its own
//          candles gets the shared ones cut at its `to`: only the bars closed by then. The host sends the cuts of a lookahead
//          check earliest first, so what a rule keeps in memory from one cut never holds a later candle than the next one's.
//          The shared candles stay in this module's own variable, which no rule can reach
//   stdout { results: [{ rows } | { error }] } one result a job, or { error } when the module cannot load
"use strict";
const fs = require("fs");
const path = require("path");

const input = JSON.parse(fs.readFileSync(0, "utf8"));
const write = process.stdout.write.bind(process.stdout), stringify = JSON.stringify;
const K = require("./rule-kit.js");
const message = (e) => String((e && e.message) || e).slice(0, 300);

const MIN = 60000, TF = { b5: 5 * MIN, b15: 15 * MIN, b1h: 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN, "1w": 10080 * MIN };
const bars = (list) => (list || []).map((b) => ({ time: b[0], open: b[1], high: b[2], low: b[3], close: b[4], volume: b[5] }));
// the shared candles as they stood at `to`: each bar closed by then, each minute begun before it
function cutAt(raw, to) {
  const keep = (list, ms) => (list || []).filter((b) => b[0] + ms <= to), htf = raw.htf || {};
  return {
    b5: keep(raw.b5, TF.b5), b15: keep(raw.b15, TF.b15), b1h: keep(raw.b1h, TF.b1h),
    htf: { "4h": keep(htf["4h"], TF["4h"]), "1d": keep(htf["1d"], TF["1d"]), "1w": keep(htf["1w"], TF["1w"]) },
    m1: (raw.m1 || []).filter((m) => m[0] < to),
  };
}
// the candles of one job, with its minutes never past the job's own end
function candlesOf(raw, to) {
  const m1 = raw.m1 || [];
  return {
    b5: bars(raw.b5), b15: bars(raw.b15), b1h: bars(raw.b1h),
    htf: { "4h": bars((raw.htf || {})["4h"]), "1d": bars((raw.htf || {})["1d"]), "1w": bars((raw.htf || {})["1w"]) },
    minutes: (a, z) => {
      let lo = 0, hi = m1.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (m1[mid][0] < a) lo = mid + 1; else hi = mid; }
      const out = [], end = Math.min(z, to);
      for (let i = lo; i < m1.length && m1[i][0] < end; i++) out.push({ time: m1[i][0], open: m1[i][1], high: m1[i][2], low: m1[i][3], close: m1[i][4] });
      return out;
    },
  };
}

// no network for a rule: the lock refuses net and http, and the globals that reach out are taken away
for (const k of ["fetch", "WebSocket", "EventSource", "XMLHttpRequest"]) { try { delete globalThis[k]; } catch (e) { /* not there */ } }
require("./rule-lock.js").lock([path.dirname(path.resolve(input.module))]);

let mod = null, loadError = null;
try { mod = require(path.resolve(input.module)); } catch (e) { loadError = message(e); }
if (!loadError && (!mod || typeof mod.scan !== "function")) loadError = "the module has no scan function";
if (loadError) write(stringify({ error: loadError }));
else {
  const results = [];
  for (const job of input.jobs || []) {
    try {
      const raw = job.candles || cutAt(input.candles || {}, job.to);
      const rows = mod.scan({ coin: job.coin, candles: K.handle(candlesOf(raw, job.to)), now: job.to, since: job.from, setup: input.setup });
      results.push({ rows: Array.isArray(rows) ? rows : [] });
    } catch (e) { results.push({ error: message(e) }); }
  }
  write(stringify({ results }));
}
