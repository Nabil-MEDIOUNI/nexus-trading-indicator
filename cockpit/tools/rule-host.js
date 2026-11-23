// The trusted side of a system's rule (docs/simulator.md, After graduation): it reads the candles, starts the rule in its
// own fenced process (tools/rule-child.js) and keeps only well formed rows inside the job's own time. The detector and the
// backtest call it, never the rule's module itself.
//
//   pack(candles, minutesFrom, minutesTo)  the candles of the engine's callers as plain data (minutes only when asked)
//   run(module, setup, jobs, timeoutMs, shared)  -> { results: [{ rows } | { error }] } or { error }
//                                          shared: candles every job without its own is cut from (rule-child.js)
"use strict";
const path = require("path");
const fs = require("fs");
const { spawnSync } = require("child_process");

const TOOLS = __dirname, ENGINE = path.join(__dirname, "..", "engine"), CHILD = path.join(__dirname, "rule-child.js");

const flat = (list) => (list || []).map((b) => [b.time, b.open, b.high, b.low, b.close, b.volume]);
function pack(c, minutesFrom, minutesTo) {
  const htf = c.htf || {};
  const out = { b5: flat(c.b5), b15: flat(c.b15), b1h: flat(c.b1h), htf: { "4h": flat(htf["4h"]), "1d": flat(htf["1d"]), "1w": flat(htf["1w"]) } };
  if (Number.isFinite(minutesFrom) && typeof c.minutes === "function") out.m1 = c.minutes(minutesFrom, minutesTo).map((m) => [m.time, m.open, m.high, m.low, m.close]);
  return out;
}

// does the rule read minutes at all: the 1m candles are a year of rows, sent only to a rule that asks for them
function readsMinutes(modulePath) {
  try { return /\bminutes\b/.test(fs.readFileSync(modulePath, "utf8")); } catch (e) { return true; }
}

const num = (x) => typeof x === "number" && Number.isFinite(x);
// a row as the detector and the backtest take it: its key, its side and its prices, at a close inside the job
function wellFormed(f, job) {
  return f && typeof f === "object" && f.key != null && (f.side === 1 || f.side === -1 || f.side === "long" || f.side === "short")
    && num(f.orderAt) && f.orderAt > job.from && f.orderAt <= job.to && num(f.entry) && num(f.stop) && num(f.target);
}

// a row from a fixed list of fields: nothing else of the rule's row is kept (a market, a system, a setup, a result)
function rebuilt(f) {
  const side = f.side === "long" || f.side === 1 ? 1 : -1, facts = Array.isArray(f.facts) ? f.facts.slice(0, 12) : [];
  return {
    key: String(f.key).slice(0, 120), side, orderAt: f.orderAt, entry: f.entry, stop: f.stop, target: f.target, tf: "5m", kz: String(f.kz || "").slice(0, 12),
    facts: facts.map((x) => ({ t: num(x && x.t) ? x.t : f.orderAt, text: String((x && x.text) || "").slice(0, 300) })),
    live: { state: "active", since: f.orderAt },
  };
}

function run(modulePath, setup, jobs, timeoutMs = 600000, shared = null) {
  const mod = path.resolve(modulePath);
  const args = [
    "--no-warnings", "--permission", "--max-old-space-size=1024",
    `--allow-fs-read=${TOOLS}${path.sep}*`, `--allow-fs-read=${ENGINE}${path.sep}*`, `--allow-fs-read=${path.dirname(mod)}${path.sep}*`,
    CHILD, mod,
  ];
  // a small environment: no token or key of the machine reaches a rule
  const env = process.platform === "win32" ? { SystemRoot: process.env.SystemRoot || "C:\\Windows" } : {};
  const p = spawnSync(process.execPath, args, { input: JSON.stringify({ setup: { key: String(setup.key), name: String(setup.name) }, jobs, ...(shared ? { candles: shared } : {}) }), env, timeout: timeoutMs, maxBuffer: 512 * 1024 * 1024, windowsHide: true });
  if (p.error) return { error: p.error.code === "ETIMEDOUT" ? "the rule ran too long" : String(p.error.message).slice(0, 300) };
  let got = null;
  try { got = JSON.parse(String(p.stdout || "")); } catch (e) { got = null; }
  if (!got || (!got.error && !Array.isArray(got.results))) return { error: (String(p.stderr || "").trim().split("\n")[0] || "the rule stopped").slice(0, 300) };
  if (got.error) return { error: String(got.error).slice(0, 300) };
  return {
    results: jobs.map((job, i) => {
      const r = got.results[i] || { error: "the rule gave no answer" };
      return r.error ? { error: String(r.error).slice(0, 300) } : { rows: (Array.isArray(r.rows) ? r.rows : []).filter((f) => wellFormed(f, job)).map(rebuilt) };
    }),
  };
}

module.exports = { run, pack, readsMinutes };
