"use strict";
const E = require("./engine.js");
const DEPTH = { "1m": 15000, "5m": 12000, "15m": 12000, "1h": 10000, "4h": 10000, "1d": 1e9, "1w": 1e9, "1M": 1e9 };
module.exports = (base) => {
  const cache = new Map();
  async function raw(coin, tf, from, to, extra = "") {
    const u = `${base}/api/candles?coin=${coin}&tf=${tf}&from=${Math.round(from)}&to=${Math.round(to)}&fetch=0${extra}`;
    if (cache.has(u)) return cache.get(u);
    const p = (async () => { for (let k = 0; ; k++) { try { const r = await (await fetch(u)).json(); if (!r.candles) throw Error(u + " " + r.error); return r.candles; } catch (e) { if (k > 3) throw e; await new Promise((s) => setTimeout(s, 400)); } } })();
    cache.set(u, p); return p;
  }
  async function range(coin, tf, from, to) { // from <= t < to
    const step = (tf === "1M" ? 28 * E.D : E.TF[tf]) * 4990, reqs = [];
    for (let a = from; a < to; a += step) reqs.push(raw(coin, tf, a, Math.min(to, a + step) - 1));
    const m = new Map(); for (const cs of await Promise.all(reqs)) for (const c of cs) if (c[0] >= from && c[0] < to) m.set(c[0], c);
    return [...m.values()].sort((a, b) => a[0] - b[0]);
  }
  // Every timeframe as it stood at the moment: closed candles, and the open one built from the minutes before it.
  async function at(coin, moment) {
    const out = {}, first = Date.UTC(2013, 0, 1);
    const day = E.blockStart(moment, "1d");
    const mins = await range(coin, "1m", Math.min(day, E.blockStart(moment - DEPTH["1m"] * E.MIN, "1h")), moment);
    out["1m"] = mins;
    for (const tf of ["5m", "15m", "1h", "4h", "1d"]) {
      const open = E.blockStart(moment, tf);
      const from = Math.max(first, E.blockStart(moment - DEPTH[tf] * E.TF[tf], "1d"));
      out[tf] = (await range(coin, tf, from, open)).concat(E.aggregate(mins.filter((c) => c[0] >= open), tf));
    }
    for (const tf of ["1w", "1M"]) out[tf] = E.aggregate(out["1d"], tf);
    return out;
  }
  return { raw, range, at };
};
