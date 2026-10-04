// The strategy runner of the killzone lab (docs/cockpit.md 0.9, D34, plan 8.2). Pure, the same code for the backtest and the live
// forming positions.
//
// A run holds one coin's candles per timeframe and everything Nexus knows about them as events with knownAt (engine/concepts.js,
// engine/zones.js). A strategy never sees the run: it gets a STATE for one moment t, and every question the state answers uses only
// candles closed by t and events known by t. So a backtest cannot look ahead by design (the cut test in tests/strategy-run.test.js
// proves it). Live, the forming candle is appended to the candles as if it closed now: the state then answers "if this candle
// closed here", which is exactly what a forming position is.
//
//   createRun({ coin, bars: { "5m": [...], "15m": [...], "1h": [...], "4h": [...], "1d": [...], "1w": [...] } }) -> run
//   run.stateAt(t)                 the state at moment t (ms)
//   run.moments(triggerTf, from, to)  the closes of trigger candles that opened inside London, NY AM or NY PM, in [from, to)
//
//   state.t, state.coin, state.killzone           the session of the candle that just closed ("London", "NYAM", "NYPM", ... or null)
//   state.bars(tf)                                the closed candles: { list, n } (list[0..n-1] are closed by t)
//   state.candle(tf, back = 0)                    the last closed candle (back = 1 the one before, ...), or null
//   state.findLast(tf, pred) / state.each(tf, fn) the known events of a timeframe, newest first / oldest first
//   state.recent(tf, pred, since, max)            the known events matching pred, newest first, known at or after since
//   state.past(t2)                                the state at an earlier moment
//   state.bias(tf), state.internal(tf)            the swing bias and the last CHoCH / BOS direction (1, -1, 0)
//   state.ema(tf)                                 the EMA channel state of the last closed candle
//   state.atr(tf, len = 14)                       ATR (Wilder) of the closed candles
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./concepts.js"), require("./zones.js"));
  else root.NexusStrategyRun = factory(root.NexusMarket, root.NexusConcepts, root.NexusZones);
})(typeof self !== "undefined" ? self : this, function (E, C, Z) {
  const MIN = 60000;
  const TF_MS = C.TF_MS;
  const KILLZONES = ["London", "NYAM", "NYPM"];
  // the concepts each timeframe needs (the session levels are read on 5m, the period levels on their own timeframe)
  const NEEDS = {
    "5m": ["swing", "internal", "equal", "session", "fvg"],
    "15m": ["swing", "internal", "equal", "fvg"],
    "1h": ["swing", "internal", "equal", "fvg"],
    "4h": ["swing", "internal", "fvg", "period"],
    "1d": ["swing", "internal", "period"],
    "1w": ["swing", "period"],
  };
  const OB_TFS = ["15m", "1h", "4h"];

  // the number of items whose key is <= t in an array sorted by key
  const countTo = (arr, key, t) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (key(arr[m]) <= t) lo = m + 1; else hi = m; } return lo; };

  function createRun({ coin, bars }) {
    const tfs = Object.keys(bars).filter((tf) => TF_MS[tf]);
    const D = {};
    for (const tf of tfs) {
      const b = bars[tf], ms = TF_MS[tf];
      let ev = C.events(b, tf, NEEDS[tf] || ["swing", "internal"]);
      if (OB_TFS.includes(tf)) ev = ev.concat(Z.obEvents(b, tf)).sort((x, y) => x.knownAt - y.knownAt || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
      const ema = E.emaChannelSeries(b, 14, 8);
      // the last bias and break known after each event, so state.bias / state.internal are one lookup
      const bias = new Array(ev.length), brk = new Array(ev.length);
      let lb = 0, li = 0;
      for (let i = 0; i < ev.length; i++) { const e = ev[i]; if (e.kind === "bias") lb = e.dir; if (e.kind === "choch" || e.kind === "bos") li = e.dir; bias[i] = lb; brk[i] = li; }
      D[tf] = { b, ms, ev, ema, bias, brk };
    }

    function stateAt(t) {
      const cache = {};
      const nBars = (tf) => (cache["b" + tf] ??= D[tf] ? countTo(D[tf].b, (x) => x.time + D[tf].ms, t) : 0);
      const nEv = (tf) => (cache["e" + tf] ??= D[tf] ? countTo(D[tf].ev, (x) => x.knownAt, t) : 0);
      const s = {
        t, coin,
        bars: (tf) => ({ list: D[tf] ? D[tf].b : [], n: nBars(tf) }),
        candle: (tf, back = 0) => { const n = nBars(tf); return n - 1 - back >= 0 ? D[tf].b[n - 1 - back] : null; },
        findLast(tf, pred) { const n = nEv(tf); for (let i = n - 1; i >= 0; i--) if (pred(D[tf].ev[i])) return D[tf].ev[i]; return null; },
        each(tf, fn) { const n = nEv(tf); for (let i = 0; i < n; i++) fn(D[tf].ev[i]); },
        // the known events of a timeframe matching pred, newest first, known at or after `since`, at most `max`
        recent(tf, pred, since = -Infinity, max = Infinity) {
          const n = nEv(tf), out = [];
          for (let i = n - 1; i >= 0 && out.length < max; i--) { const e = D[tf].ev[i]; if (e.knownAt < since) break; if (pred(e)) out.push(e); }
          return out;
        },
        // the state at an earlier moment (never a later one)
        past: (t2) => stateAt(Math.min(t2, t)),
        bias: (tf) => { const n = nEv(tf); return n ? D[tf].bias[n - 1] : 0; },
        internal: (tf) => { const n = nEv(tf); return n ? D[tf].brk[n - 1] : 0; },
        ema: (tf) => { const n = nBars(tf); return n ? D[tf].ema[n - 1].state : null; },
        atr(tf, len = 14) {
          const n = nBars(tf), b = D[tf] ? D[tf].b : [];
          if (n <= len) return null;
          let a = null;
          for (let i = Math.max(1, n - len * 10); i < n; i++) { const tr = Math.max(b[i].high - b[i].low, Math.abs(b[i].high - b[i - 1].close), Math.abs(b[i].low - b[i - 1].close)); a = a === null ? tr : (a * (len - 1) + tr) / len; }
          return a;
        },
      };
      s.killzone = E.sessionOf(t - 1); // the killzone of the candle that just closed
      return s;
    }

    // pred (optional) decides from the candle's open time instead of the three killzones
    function moments(triggerTf, from = -Infinity, to = Infinity, pred = null) {
      const d = D[triggerTf], out = [];
      if (!d) return out;
      for (const c of d.b) {
        const close = c.time + d.ms;
        if (close < from || close >= to) continue;
        if (pred ? pred(c.time) : KILLZONES.includes(E.sessionOf(c.time))) out.push(close);
      }
      return out;
    }

    return { coin, stateAt, moments, tfs };
  }

  return { createRun, KILLZONES, NEEDS, TF_MS, MIN };
});
