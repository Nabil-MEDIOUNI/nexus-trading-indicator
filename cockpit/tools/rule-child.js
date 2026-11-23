// The one process a system's rule runs in (docs/simulator.md, After graduation). tools/rule-host.js starts it under node's
// --permission (it reads the engine, the tools and the rule's own folder only) with a memory limit.
//
// The rule never runs beside anything of node's own. It runs in a vm context that holds no object of this process: no
// process, no require, no import(), no console, no timers, and no code built from strings or WebAssembly. Only text goes in
// (the sources of the kit, the engine and the rule, and the input as one JSON string) and only text comes out. The kit and
// the engine are compiled inside the context, then every built in object of the context is frozen before the rule loads,
// so a rule cannot change Array or JSON to catch what the kit holds (the reviews of 2026-11-23 broke each fence that ran a
// rule beside node: the open history, the output, import(), the shared built ins).
//
// The rule's scan is called once at every 5m close, with a handle the kit caps at that close: the kit refuses any later
// time (tools/rule-kit.js), so a trade can only rest on what was known at its own close.
//
//   node rule-child.js <module>      stdin { setup, candles?, jobs: [{ coin, from, to, candles? }] }
//     candles { b5, b15, b1h, htf: { 4h, 1d, 1w }, m1 }, each bar [time, open, high, low, close, volume], each minute
//     [time, open, high, low, close]. A job without its own candles reads the shared ones.
//   stdout { results: [{ rows } | { error }] } one result a job, or { error } when the module cannot load
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const MODULE = path.resolve(process.argv[2] || "");
const INPUT = fs.readFileSync(0, "utf8");
const TOOLS = __dirname, ENGINE = path.join(__dirname, "..", "engine");
// the files the kit is built of, by the name they are asked for
const FILES = {
  "rule-kit.js": path.join(TOOLS, "rule-kit.js"), "map-events.js": path.join(ENGINE, "map-events.js"), "market.js": path.join(ENGINE, "market.js"),
  "markets.js": path.join(ENGINE, "markets.js"), "nexus-overlay.js": path.join(ENGINE, "nexus-overlay.js"), "fvg.js": path.join(ENGINE, "fvg.js"),
};

// the context's own code: the loader, the hardening and the driver. It holds no object of this process
const BOOT = String.raw`"use strict";
(() => {
  const defs = Object.create(null), cache = Object.create(null), MIN = 60000;
  // what the driver needs, kept before anything is pinned: the global is held by node from outside
  const freeze = Object.freeze, define = Object.defineProperty, ownKeys = Reflect.ownKeys, describe = Reflect.getOwnPropertyDescriptor, protoOf = Reflect.getPrototypeOf, J = JSON, G = globalThis;
  const base = (n) => String(n).split(/[\\/]/).pop();
  const req = (name) => {
    const key = base(name);
    if (!(key in defs)) throw new Error("a rule may not load " + key);
    if (key in cache) return cache[key].exports;
    const module = { exports: {} };
    cache[key] = module;
    defs[key](module, module.exports, req);
    return module.exports;
  };
  // a rule may load the kit and nothing else
  const ruleReq = (name) => { if (base(name) !== "rule-kit.js") throw new Error("a rule may load the kit only"); return req("rule-kit.js"); };
  const harden = (root) => {
    const seen = new WeakSet(), stack = [root];
    while (stack.length) {
      const o = stack.pop();
      if (o === null || (typeof o !== "object" && typeof o !== "function") || seen.has(o)) continue;
      seen.add(o);
      for (const k of ownKeys(o)) {
        const d = describe(o, k);
        if (!d) continue;
        if ("value" in d) stack.push(d.value); else stack.push(d.get, d.set);
      }
      stack.push(protoOf(o));
      // the context's global cannot be frozen (node holds it from outside): each of its names is pinned, with its value
      if (o === G) { for (const k of ownKeys(o)) { const d = describe(o, k); if (d && "value" in d) { try { define(o, k, { value: d.value, writable: false, configurable: false }); } catch (e) { /* kept as it is */ } } } }
      else freeze(o);
    }
  };
  const bars = (list) => (list || []).map((b) => ({ time: b[0], open: b[1], high: b[2], low: b[3], close: b[4], volume: b[5] }));
  const candlesOf = (raw) => {
    const m1 = raw.m1 || [];
    return {
      b5: bars(raw.b5), b15: bars(raw.b15), b1h: bars(raw.b1h),
      htf: { "4h": bars((raw.htf || {})["4h"]), "1d": bars((raw.htf || {})["1d"]), "1w": bars((raw.htf || {})["1w"]) },
      minutes: (a, z) => {
        let lo = 0, hi = m1.length;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (m1[mid][0] < a) lo = mid + 1; else hi = mid; }
        const out = [];
        for (let i = lo; i < m1.length && m1[i][0] < z; i++) out.push({ time: m1[i][0], open: m1[i][1], high: m1[i][2], low: m1[i][3], close: m1[i][4] });
        return out;
      },
    };
  };
  const num = (x) => typeof x === "number" && Number.isFinite(x);
  // a row as plain numbers and strings, read once: nothing of the rule's object goes out
  const plain = (f) => {
    if (!f || typeof f !== "object") return null;
    const side = f.side === "long" || f.side === 1 ? 1 : f.side === "short" || f.side === -1 ? -1 : 0;
    const row = { key: String(f.key), side, orderAt: Number(f.orderAt), entry: Number(f.entry), stop: Number(f.stop), target: Number(f.target), kz: String(f.kz || "") };
    const facts = Array.isArray(f.facts) ? f.facts.slice(0, 12) : [];
    row.facts = facts.map((x) => ({ t: Number(x && x.t), text: String(x && x.text).slice(0, 300) }));
    return f.key != null && side && num(row.orderAt) && num(row.entry) && num(row.stop) && num(row.target) ? row : null;
  };
  const say = (e) => String((e && e.message) || "the rule stopped").slice(0, 300);
  globalThis.__def = (name, fn) => { defs[name] = fn; };
  globalThis.__drive = (inputText) => {
    const K = req("rule-kit.js");
    let mod;
    harden(globalThis);
    try { mod = (() => { const module = { exports: {} }; defs["__rule"](module, module.exports, ruleReq); return module.exports; })(); } catch (e) { return J.stringify({ error: say(e) }); }
    if (!mod || typeof mod.scan !== "function") return J.stringify({ error: "the module has no scan function" });
    const input = J.parse(inputText), shared = input.candles ? candlesOf(input.candles) : null, results = [];
    for (const job of input.jobs || []) {
      try {
        const c = job.candles ? candlesOf(job.candles) : shared, rows = [];
        // the rule decides at each 5m close, its handle capped there: it never reads a later candle
        for (const { t } of K.closes(K.handle(c), job.from, job.to)) {
          const got = mod.scan({ coin: String(job.coin), candles: K.handle(c, t), now: t, since: t - 5 * MIN, setup: { key: String(input.setup.key), name: String(input.setup.name) } });
          for (const f of Array.isArray(got) ? got : []) { const row = plain(f); if (row && row.orderAt > t - 5 * MIN && row.orderAt <= t) rows.push(row); }
        }
        results.push({ rows });
      } catch (e) { results.push({ error: say(e) }); }
    }
    return J.stringify({ results });
  };
})();`;

let answer;
try {
  const ctx = vm.createContext(Object.create(null), { codeGeneration: { strings: false, wasm: false }, microtaskMode: "afterEvaluate" });
  vm.runInContext(BOOT, ctx);
  const def = (name, file) => ctx.__def(name, vm.compileFunction(fs.readFileSync(file, "utf8"), ["module", "exports", "require"], { parsingContext: ctx, filename: file }));
  for (const [name, file] of Object.entries(FILES)) def(name, file);
  def("__rule", MODULE);
  const out = ctx.__drive(INPUT);
  answer = typeof out === "string" ? out : JSON.stringify({ error: "the rule gave no answer" });
} catch (e) {
  answer = JSON.stringify({ error: "the rule stopped" }); // nothing of the rule's error object is read here
}
fs.writeSync(1, answer);
