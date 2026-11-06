// The trading concepts of the market map (docs/cockpit.md section 0.4), per timeframe, as events that carry two times:
//   drawnAt  where it sits on the chart (a swing high sits on the candle that made the high)
//   knownAt  the moment it became known: the close of the candle that confirmed it. The map at time t is every event with
//            knownAt <= t, so nothing ever uses what was not known yet (the cut test in tests/concepts-map.test.js proves it).
// Continuous values (EMA channel, RSI) are series: one value per closed candle, known at its close.
//
// Every concept runs the Nexus maths already proven against TradingView (engine/market.js, engine/nexus-overlay.js), on closed
// candles of one timeframe, oldest first: { time, open, high, low, close }. Pure, no DOM, no network, no clock.
//
//   events(bars, tf)  -> [{ id, concept, kind, tf, drawnAt, knownAt, ... }], sorted by knownAt then id
//   series(bars, tf)  -> { ema: [{ t, knownAt, fast, slow, state }], rsi: [{ t, knownAt, value }] }
//   warmupBars(concept, tf)  candles before which a run started from a window may still differ from the full history
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./nexus-overlay.js"), require("./fvg.js"));
  else root.NexusConcepts = factory(root.NexusMarket, root.NexusOverlay, root.NexusFvg);
})(typeof self !== "undefined" ? self : this, function (E, O, F) {
  const MIN = 60000;
  const TF_MS = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN, "1w": 10080 * MIN };
  const ST = O.SETTINGS;
  // The pivot length of the swing structure: the trader's chart uses 10 on every timeframe (decision D20).
  const swingLen = (tf) => (TF_MS[tf] < 60 * MIN ? ST.lowerLen : ST.swingLen);
  // Candles after which a run started from a window gives the same events as the full history (measured by the warm-up test).
  const WARMUP = { swing: 400, internal: 50, equal: 1200, session: 0, period: 2, fvg: 25, ema: 300, rsi: 300 };
  // Sessions need days, not candles: a session's high or low stays open until it is taken, for its 3 most recent sessions of
  // each kind (the indicator's Session Pivot Line Limit), so 4 days of candles hold everything a session event depends on.
  const WARMUP_MS = { session: 4 * 86400000 };
  const warmupBars = (concept, tf) => Math.max(WARMUP[concept] || 0, Math.ceil((WARMUP_MS[concept] || 0) / TF_MS[tf]));

  const closeOf = (bars, i, tf) => bars[i].time + TF_MS[tf];

  // ---- swing structure: the pivots (HH, HL, LH, LL, High, Low) and every change of the swing bias
  function swingEvents(bars, tf) {
    const s = E.swingStructureSeries(bars, swingLen(tf)), out = [];
    for (const l of s.labels) {
      const isHigh = ["HH", "LH", "High"].includes(l.text);
      out.push({ id: `swing|${tf}|${bars[l.idx].time}|${isHigh ? "h" : "l"}`, concept: "swing", kind: "swing", tf, drawnAt: bars[l.idx].time, knownAt: closeOf(bars, l.confirmedAt, tf), side: isHigh ? "high" : "low", label: l.text, price: l.price });
    }
    for (let i = 1; i < bars.length; i++) {
      if (!s[i] || !s[i - 1] || s[i].bias === s[i - 1].bias) continue;
      out.push({ id: `swing|${tf}|${bars[i].time}|bias`, concept: "swing", kind: "bias", tf, drawnAt: bars[i].time, knownAt: closeOf(bars, i, tf), dir: s[i].bias });
    }
    return out;
  }

  // ---- internal structure: every CHoCH and BOS, a close through a pivot of sensitivity 1
  function internalEvents(bars, tf) {
    const s = E.internalStructureSeries(bars, ST.cbLength), out = [];
    for (let i = 0; i < bars.length; i++) {
      const e = s[i];
      if (!e || !e.event || e.pivotIdx == null) continue;
      out.push({ id: `internal|${tf}|${bars[i].time}|${e.dir}`, concept: "internal", kind: e.isChoch ? "choch" : "bos", tf, drawnAt: bars[i].time, knownAt: closeOf(bars, i, tf), dir: e.dir, level: e.level, pivotAt: bars[e.pivotIdx].time });
    }
    return out;
  }

  // ---- equal highs and lows: 3-bar legs within 0.1 ATR(200) of the previous one (the Nexus rule), every one of them
  function atrSeries(c, len) {
    const out = new Array(c.length).fill(null); let rma = null, sum = 0;
    for (let i = 0; i < c.length; i++) {
      const tr = i ? Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close)) : c[i].high - c[i].low;
      if (i < len) { sum += tr; if (i === len - 1) rma = sum / len; } else rma = (rma * (len - 1) + tr) / len;
      out[i] = i >= len - 1 ? rma : null;
    }
    return out;
  }
  function equalEvents(bars, tf) {
    const c = bars, size = ST.eqLen, atr = atrSeries(c, ST.atrLen), out = [];
    let leg = 0, prevLeg = 0;
    const hi = { level: null, t: null }, lo = { level: null, t: null };
    for (let i = size; i < c.length; i++) {
      let hh = -Infinity, ll = Infinity;
      for (let k = i - size + 1; k <= i; k++) { hh = Math.max(hh, c[k].high); ll = Math.min(ll, c[k].low); }
      if (c[i - size].high > hh) leg = 0; else if (c[i - size].low < ll) leg = 1;
      if (leg !== prevLeg) {
        const p = c[i - size], isLow = leg === 1 && prevLeg === 0, piv = isLow ? lo : hi, level = isLow ? p.low : p.high;
        if (piv.level !== null && atr[i] !== null && Math.abs(piv.level - level) < ST.eqThreshold * atr[i]) {
          out.push({ id: `equal|${tf}|${p.time}|${isLow ? "l" : "h"}`, concept: "equal", kind: isLow ? "eql" : "eqh", tf, drawnAt: p.time, knownAt: closeOf(c, i, tf), t1: piv.t, level1: piv.level, t2: p.time, level2: level });
        }
        Object.assign(piv, { level, t: p.time });
      }
      prevLeg = leg;
    }
    return out;
  }

  // ---- sessions (New York clock, the Nexus windows): each session's range, known when it ends, and when price later trades
  // through its high or its low. Charts up to 30 minutes only, like the indicator.
  function sessionEvents(bars, tf) {
    if (TF_MS[tf] > ST.sesTfLimit * MIN) return [];
    const out = [];
    for (const s of ST.sessions) {
      let cur = null, prevActive = false;
      const open = []; // the 3 most recent ended sessions of this kind
      for (let i = 0; i < bars.length; i++) {
        const b = bars[i], active = O.inSession(b.time, s);
        if (active && !prevActive) cur = { start: b.time, high: b.high, low: b.low, highAt: b.time, lowAt: b.time, last: i };
        if (active && cur) {
          if (b.high > cur.high) { cur.high = b.high; cur.highAt = b.time; }
          if (b.low < cur.low) { cur.low = b.low; cur.lowAt = b.time; }
          cur.last = i;
        }
        // the session is known to be over when the first candle after it closes (in a thin market that can be much later than
        // its last candle: JTO 15m, 2026-09-14), the box itself ends with its last candle
        if (!active && prevActive && cur) {
          const ev = { id: `session|${tf}|${s.key}|${cur.start}`, concept: "session", kind: "session", tf, key: s.key, drawnAt: cur.start, knownAt: closeOf(bars, i, tf), end: closeOf(bars, cur.last, tf), high: cur.high, low: cur.low, highAt: cur.highAt, lowAt: cur.lowAt };
          out.push(ev);
          open.push({ ev, highOk: true, lowOk: true });
          // the indicator keeps the lines of the 3 most recent sessions of each kind, taken or not
          if (open.length > ST.sesLineLimit) open.splice(0, open.length - ST.sesLineLimit);
          cur = null;
        }
        if (!active) {
          for (const o of open) {
            if (o.highOk && b.high > o.ev.high) { o.highOk = false; out.push({ id: `session|${tf}|${s.key}|${o.ev.drawnAt}|high-taken`, concept: "session", kind: "taken", tf, key: s.key, side: "high", sessionStart: o.ev.drawnAt, price: o.ev.high, drawnAt: b.time, knownAt: closeOf(bars, i, tf) }); }
            if (o.lowOk && b.low < o.ev.low) { o.lowOk = false; out.push({ id: `session|${tf}|${s.key}|${o.ev.drawnAt}|low-taken`, concept: "session", kind: "taken", tf, key: s.key, side: "low", sessionStart: o.ev.drawnAt, price: o.ev.low, drawnAt: b.time, knownAt: closeOf(bars, i, tf) }); }
          }
        }
        prevActive = active;
      }
    }
    return out;
  }

  // ---- previous-period levels: every closed 4H, Daily and Weekly candle is the previous period of the next one
  function periodEvents(bars, tf) {
    if (!["4h", "1d", "1w"].includes(tf)) return [];
    return bars.map((b) => ({ id: `period|${tf}|${b.time}`, concept: "period", kind: "period", tf, drawnAt: b.time, knownAt: b.time + TF_MS[tf], high: b.high, low: b.low }));
  }

  // ---- fair value gaps (engine/fvg.js, the trader's definition D19): known at the third candle's close, ended at the close through
  function fvgEvents(bars, tf) {
    const out = [];
    if (!F) return out;
    for (const z of F.fvgs(bars, TF_MS[tf])) {
      const id = `fvg|${tf}|${z.t1}|${z.dir}`;
      out.push({ id, concept: "fvg", kind: "fvg", tf, drawnAt: z.t1, knownAt: z.knownAt, dir: z.dir, lo: z.lo, hi: z.hi });
      if (z.closedThroughAt) out.push({ id: id + "|end", concept: "fvg", kind: "fvg-end", tf, drawnAt: z.t1, knownAt: z.closedThroughAt, dir: z.dir, lo: z.lo, hi: z.hi });
    }
    return out;
  }
  const CONCEPTS = { swing: swingEvents, internal: internalEvents, equal: equalEvents, session: sessionEvents, period: periodEvents, fvg: fvgEvents };

  function events(bars, tf, only) {
    if (!TF_MS[tf]) throw new Error("unknown timeframe " + tf);
    const out = [];
    for (const [name, fn] of Object.entries(CONCEPTS)) if (!only || only.includes(name)) for (const e of fn(bars, tf)) out.push(e); // no spread: a 1m history holds more events than a call may take as arguments
    return out.sort((a, b) => a.knownAt - b.knownAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  function series(bars, tf) {
    const ms = TF_MS[tf], e = E.emaChannelSeries(bars, ST.emaSlow, ST.emaFast), r = E.rsiSeries(bars, 14);
    return {
      ema: bars.map((b, i) => ({ t: b.time, knownAt: b.time + ms, fast: e[i].fast, slow: e[i].slow, state: e[i].state })),
      rsi: bars.map((b, i) => ({ t: b.time, knownAt: b.time + ms, value: r[i] })).filter((x) => x.value !== null),
    };
  }

  // The map at time t, for one timeframe: what was known then. events: the output of events(); series: the output of series().
  function mapAt(evts, ser, t) {
    const known = evts.filter((e) => e.knownAt <= t);
    const last = (arr) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].knownAt <= t) lo = m + 1; else hi = m; } return lo ? arr[lo - 1] : null; };
    const lastOf = (pred) => { for (let i = known.length - 1; i >= 0; i--) if (pred(known[i])) return known[i]; return null; };
    const bias = lastOf((e) => e.kind === "bias"), brk = lastOf((e) => e.kind === "choch" || e.kind === "bos"), ema = ser ? last(ser.ema) : null;
    return { t, events: known, swingBias: bias ? bias.dir : 0, internal: brk ? brk.dir : 0, ema: ema ? ema.state : null, emaValues: ema, rsi: ser ? last(ser.rsi) : null };
  }

  // The chart candle inside an hour that made its extreme (the indicator's f_ms_projectTime): below 1H a 1H swing is drawn on it.
  function projectTime(bars, hourStart, isHigh) {
    let best = null, t = hourStart;
    for (let i = bars.length - 1; i >= 0; i--) {
      const c = bars[i];
      if (c.time < hourStart) break;
      if (c.time >= hourStart + 60 * MIN) continue;
      const v = isHigh ? c.high : c.low;
      if (best === null || (isHigh ? v > best : v < best)) { best = v; t = c.time; }
    }
    return t;
  }
  // The swing labels as the chart draws them: from 1H up the chart's own swings, below 1H the 1H swings, each on the candle that
  // made the extreme. own / h1: events() output of the chart timeframe and of 1h. Returns [{ t, y, text, isHigh }].
  function drawnSwings(tf, own, h1, bars) {
    const sw = (list) => list.filter((e) => e.kind === "swing");
    if (TF_MS[tf] >= 60 * MIN) return sw(own).map((e) => ({ t: e.drawnAt, y: e.price, text: e.label, isHigh: e.side === "high" }));
    // an event the chart never shows (no chart candle closed while its hour was the newest closed one) is not drawn: O.hourSeen
    const tfMin = TF_MS[tf] / MIN;
    return sw(h1).filter((e) => O.hourSeen(bars, tfMin, e.knownAt)).map((e) => ({ t: projectTime(bars, e.drawnAt, e.side === "high"), y: e.price, text: e.label, isHigh: e.side === "high" }));
  }

  return { events, series, mapAt, projectTime, drawnSwings, TF_MS, WARMUP, warmupBars, swingLen, CONCEPTS: Object.keys(CONCEPTS) };
});
