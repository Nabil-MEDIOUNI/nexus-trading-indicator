// The study harness (docs/cockpit.md 0.6, plan phase 6): what every concept study shares, in one tested place.
//   - candles from the Kraken history (D10: every timeframe built from the same candles, UTC boundaries), for a fixed period
//   - the measures: ATR, continuation (first to happen: 1 unit with, or 1 unit against) and rejection (on the first return into a
//     zone, 0.5 unit away before 0.5 unit beyond its far edge), a seeded random generator for the baselines
//   - the splits: 4 yearly windows and 2 coin groups (A: BTC ETH SOL XRP DOGE LTC ADA ALGO, B: the rest), and result cells
//   - the findings ledger: a study's DECISION RULES block is fingerprinted (SHA-256 of its text) before the run; once a run has
//     results, a study whose rules text changed refuses to run again (rules are never tuned on the data they are judged on)
// Node only.
"use strict";
const fs = require("fs");
const path = require("path");
const os = require("os");
const { DatabaseSync } = require("node:sqlite");
const { sha256 } = require("../../engine/canonical.js");

const MIN = 60000;
const COINS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"];
const GROUP_A = new Set(["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"]);
// The fixed study period: 4 years that the Kraken archive covers for every coin (D29 era studies), so a study does not depend on
// the gap fill and runs the same every time. Windows: year 1 starts 2022-07-01.
const PERIOD = { from: Date.UTC(2022, 6, 1), to: Date.UTC(2026, 6, 1) };
const YEAR = 365.25 * 24 * 3600 * 1000;
const HISTORY = process.env.NEXUS_KRAKEN_DB || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".nexus-cockpit"), "nexus-cockpit", "kraken-history.sqlite");
const LEDGER = path.join(__dirname, "..", "findings", "ledger.json");

let db = null;
const history = () => (db ||= new DatabaseSync(HISTORY, { readOnly: true }));

// 5m candles of a coin in [from, to), only where the history covers every minute (a candle with missing minutes is never read)
function load5m(coin, period = PERIOD) {
  const h = history(), ms = 5 * MIN;
  const spans = h.prepare("SELECT t0, t1 FROM span WHERE pair=? ORDER BY t0").all(coin);
  const covered = (t) => spans.some((s) => s.t0 <= t && t + ms <= s.t1);
  return h.prepare("SELECT t, o, h, l, c, v FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t<? ORDER BY t").all(coin, period.from, period.to)
    .filter((r) => covered(r.t)).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
}

// higher timeframes from 5m candles, UTC boundaries (D10)
function aggregate(b5, mins) {
  if (mins === 5) return b5.map((x) => ({ ...x }));
  const ms = mins * MIN, out = [];
  let cur = null;
  for (const x of b5) {
    const t = Math.floor(x.time / ms) * ms;
    if (!cur || cur.time !== t) { cur = { time: t, open: x.open, high: x.high, low: x.low, close: x.close, volume: x.volume || 0 }; out.push(cur); }
    else { if (x.high > cur.high) cur.high = x.high; if (x.low < cur.low) cur.low = x.low; cur.close = x.close; cur.volume += x.volume || 0; }
  }
  return out;
}

// ATR(len), Wilder, null until len candles
function atrSeries(b, len = 14) {
  const out = new Array(b.length).fill(null);
  let a = null;
  for (let i = 1; i < b.length; i++) {
    const tr = Math.max(b[i].high - b[i].low, Math.abs(b[i].high - b[i - 1].close), Math.abs(b[i].low - b[i - 1].close));
    a = a === null ? tr : (a * (len - 1) + tr) / len;
    if (i >= len) out[i] = a;
  }
  return out;
}

// the first fine candle (5m) open at or after t: where watching starts once something is known at t
const firstAtOrAfter = (b5, t) => { let lo = 0, hi = b5.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b5[m].time < t) lo = m + 1; else hi = m; } return lo; };

// continuation: from fine index j, does price move `unit` in dir before `unit` against? (one candle touching both counts against)
function cont(b5, j, dir, unit) {
  if (j >= b5.length) return null;
  const ref = b5[j].open;
  for (let k = j; k < b5.length; k++) {
    const up = dir > 0 ? b5[k].high - ref : ref - b5[k].low, dn = dir > 0 ? ref - b5[k].low : b5[k].high - ref;
    if (dn >= unit) return false;
    if (up >= unit) return true;
  }
  return null;
}

// rejection of a zone [lo, hi] (dir 1: a zone below price that should hold), watched from fine index j for horizonMs: on the
// first touch, does price move `unit` away (in dir) before `unit` beyond the far edge?
function rej(b5, j, lo, hi, dir, unit, horizonMs) {
  if (j >= b5.length) return null;
  const end = b5[j].time + horizonMs;
  for (let k = j; k < b5.length && b5[k].time < end; k++) {
    const touched = dir > 0 ? b5[k].low <= hi : b5[k].high >= lo;
    if (!touched) continue;
    const near = dir > 0 ? hi : lo, far = dir > 0 ? lo : hi;
    for (let m = k; m < b5.length; m++) {
      const beyond = dir > 0 ? far - b5[m].low : b5[m].high - far, away = dir > 0 ? b5[m].high - near : near - b5[m].low;
      if (beyond >= unit) return { touched: true, ok: false };
      if (m > k && away >= unit) return { touched: true, ok: true };
    }
    return null;
  }
  return { touched: false };
}

// a seeded generator (the same baseline every run)
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648); }
const windowOf = (t, period = PERIOD) => Math.min(3, Math.max(0, Math.floor((t - period.from) / YEAR)));
const groupOf = (coin) => (GROUP_A.has(coin) ? "A" : "B");

// result cells: counts per key, with pooled reads
function cells() {
  const S = {};
  return {
    S,
    add(keys, f) { for (const k of keys) f((S[k] ||= {})); },
    pool(keys) { const o = {}; for (const k of keys) { const s = S[k]; if (s) for (const [n, v] of Object.entries(s)) o[n] = (o[n] || 0) + v; } return o; },
  };
}

// ---- the findings ledger
// The rules text of a study script: the comment block from the line holding "DECISION RULES" to the first line that is not a comment.
function rulesOf(scriptFile) {
  const lines = fs.readFileSync(scriptFile, "utf8").split(/\r?\n/), i = lines.findIndex((l) => l.includes("DECISION RULES"));
  if (i < 0) throw new Error(`${path.basename(scriptFile)} has no DECISION RULES block: write the rules before the run`);
  const out = [];
  for (let k = i; k < lines.length && lines[k].trim().startsWith("//"); k++) out.push(lines[k].trim());
  return out.join("\n");
}
const readLedger = (file = LEDGER) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []);
const writeLedger = (list, file = LEDGER) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(list, null, 2) + "\n"); };

// Register a run before it starts. A study (by name) whose rules changed after it has results refuses to run.
function register(study, scriptFile, meta = {}, file = LEDGER) {
  const rules = rulesOf(scriptFile), hash = sha256(rules), list = readLedger(file);
  const done = list.filter((e) => e.study === study && e.results);
  if (done.length && done.some((e) => e.rulesHash !== hash)) throw new Error(`${study}: the decision rules changed after results exist (rules are never tuned on the data they are judged on); give the changed study a new name`);
  const entry = { study, script: path.relative(path.join(__dirname, "..", "..", ".."), scriptFile).replace(/\\/g, "/"), rulesHash: hash, registeredAt: new Date().toISOString(), ...meta };
  list.push(entry);
  writeLedger(list, file);
  return { entry, rules, hash };
}
// Record the results of the run registered last for this study.
function record(study, results, file = LEDGER) {
  const list = readLedger(file);
  for (let k = list.length - 1; k >= 0; k--) if (list[k].study === study && !list[k].results) { list[k].results = results; list[k].ranAt = new Date().toISOString(); writeLedger(list, file); return list[k]; }
  throw new Error(`${study}: no registered run to record`);
}

module.exports = { MIN, COINS, GROUP_A, PERIOD, YEAR, HISTORY, LEDGER, load5m, aggregate, atrSeries, firstAtOrAfter, cont, rej, rng, windowOf, groupOf, cells, rulesOf, register, record, readLedger };
