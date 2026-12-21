// The session sweep family as a person draws it before a trade (road A, autolab/notes/why-no-edge.md section 4): data a card
// reads, no trade rules. Every value is known at a candle's close and never changes when later candles arrive
// (tests/session-sweep.test.js cuts the history and checks it). Pure, no DOM, no network, no clock.
//
// The sessions are the Nexus windows on the New York clock (engine/nexus-overlay.js SETTINGS.sessions), shown in Berlin time
// by the page: Asia 20:00 to 24:00, London 02:00 to 05:00, New York AM 09:30 to 11:00, New York PM 13:30 to 16:00 New York.
// Candles are oldest first, { time, open, high, low, close }, of one timeframe (tfMs). Read on 1m, 5m or 15m.
//
//   sessionRanges(bars, tfMs, { keys, now }) -> [{ key, from, to, open, high, low, close, highAt, lowAt, lastAt, complete,
//                                                  knownAt }] oldest first. from and to: the session's clock window. complete
//                                                  once a candle closed at or after `to` (now: the last candle's close).
//   sessionSweeps(bars, tfMs, { swept, window, now }) -> [{ swept, window, rangeFrom, side, dir, level, windowFrom, windowTo,
//                  takenBefore, takenAt, reclaim, extreme, extremeAt, cisd }]: the first session `window` after a complete
//                  `swept` range trades past its high or low (a wick to the tick takes nothing). reclaim: the first candle of
//                  the window, from the one that took the line, that closes back inside ({ at, knownAt, close }) or null.
//                  takenBefore: the first candle between the two sessions that traded past the line, or null. dir: the way a
//                  turn would go (-1 after the high is taken). cisd: below, searched from takenAt to the window's end.
//   cisd(bars, fromIdx, dir, { until, maxBack, smallBody }) -> { at, knownAt, dir, line, runFrom, extreme, extremeAt, close }
//                  or null: the change in state of delivery after a sweep. The extreme since fromIdx, the run of candles of
//                  the sweep's way that made it (the last such candle at or before the extreme, back to the first of its
//                  run), and the first later candle whose close is past the run's first open (dir 1: above it). A doji ends
//                  a run. One small opposite candle inside a run does not (a body under smallBody times the median body of
//                  the run, CISD_DEFAULTS). A run that ends before fromIdx counts only when its first open is past the
//                  extreme, and the extreme's own candle is never its CISD.
//   rangeQuality(ranges, { lookback, wide, narrow, minHistory }) -> the ranges with { width, median, ratio, tooWide,
//                  tooNarrow, closePos }: the width against the median of the `lookback` complete ranges of its kind before
//                  it. Numbers to name, not rules (RANGE_DEFAULTS). null while fewer than minHistory came before.
//   previousCandle(bars, tfMs, t) -> the last candle closed by t, or null. previousLines({ h4, h1 }, t) -> its high and low
//                  of each timeframe as lines, the same 4H candle as map-events.js's period layer.
//   levelsAt(t, { h4, h1, ranges, swings, perKind }) -> the lines known at t: the previous 4H and 1H candles, the perKind
//                  newest complete session ranges of each kind, and external swings (engine/external-swing.js) known by t.
//   room(entry, stop, lines) -> { dir, risk, roomR, line }: the nearest line past the entry in the trade's way, its distance
//                  in units of the stop distance. Infinity when no line is in the way, null when entry equals stop.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./nexus-overlay.js"));
  else root.NexusSweep = factory(root.NexusMarket, root.NexusOverlay);
})(typeof self !== "undefined" ? self : this, function (M, O) {
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const KEYS = ["Asia", "London", "NYAM", "NYPM"];
  const SESSION = Object.fromEntries(O.SETTINGS.sessions.map((s) => [s.key, s]));
  const RANGE_DEFAULTS = Object.freeze({ lookback: 20, wide: 2, narrow: 0.5, minHistory: 5 });

  // The clock window [from, to) of session s that holds t, or null. Asia (20:00 to 00:00) ends at New York midnight.
  function windowOf(t, s) {
    if (!O.inSession(t, s)) return null;
    const off = M.nyOffsetHours(t), local = t - off * HOUR, d = new Date(local);
    const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    const a = s.from[0] * 60 + s.from[1], b = s.to[0] * 60 + s.to[1], m = (local - dayStart) / MIN;
    const dur = (b - a + 1440) % 1440 || 1440;
    const fromLocal = a < b || m >= a ? dayStart + a * MIN : dayStart - DAY + a * MIN;
    return { from: fromLocal + off * HOUR, to: fromLocal + off * HOUR + dur * MIN };
  }
  const lastClose = (bars, tfMs) => (bars.length ? bars[bars.length - 1].time + tfMs : -Infinity);
  // the index of the first candle at or after t
  function firstAt(bars, t) { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; }

  function sessionRanges(bars, tfMs, o = {}) {
    const keys = o.keys || KEYS, now = o.now == null ? lastClose(bars, tfMs) : o.now, out = [], byId = new Map();
    for (const b of bars) {
      if (b.time + tfMs > now) break; // a candle still forming at now
      for (const key of keys) {
        const w = windowOf(b.time, SESSION[key]);
        if (!w) continue;
        const id = key + "|" + w.from;
        let r = byId.get(id);
        if (!r) { r = { key, from: w.from, to: w.to, open: b.open, high: b.high, low: b.low, close: b.close, highAt: b.time, lowAt: b.time, lastAt: b.time, complete: false, knownAt: null }; byId.set(id, r); out.push(r); }
        if (b.high > r.high) { r.high = b.high; r.highAt = b.time; }
        if (b.low < r.low) { r.low = b.low; r.lowAt = b.time; }
        r.close = b.close; r.lastAt = b.time;
      }
    }
    for (const r of out) if (now >= r.to) { r.complete = true; r.knownAt = r.to; }
    return out.sort((a, b) => a.from - b.from || KEYS.indexOf(a.key) - KEYS.indexOf(b.key));
  }

  // the first window of session `key` that starts at or after t, within a day
  function nextWindow(t, key) {
    const s = SESSION[key], step = 15 * MIN;
    for (let x = t - (t % step); x <= t + DAY; x += step) { const w = windowOf(x, s); if (w && w.from >= t) return w; }
    return null;
  }

  const median = (xs) => { const s = xs.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const isUp = (b) => b.close > b.open, isDown = (b) => b.close < b.open, body = (b) => Math.abs(b.close - b.open);
  // L3 Smart Risk draws his CISD line at the first open of a run that holds one small red candle (FRAMES3 row 9). Small is a
  // body under smallBody times the median body of the run's own candles, fixed before any data.
  const CISD_DEFAULTS = Object.freeze({ maxBack: 10, smallBody: 0.5 });
  // the first candle of the run that ends at `end`: back through the sweep's way, carrying one small opposite candle
  function runStart(bars, end, ofSweep, against, smallBody) {
    let first = end;
    while (first > 0 && ofSweep(bars[first - 1])) first--;
    const k = first - 1; // the candle that ended the run
    if (k < 1 || !against(bars[k]) || !ofSweep(bars[k - 1])) return first;
    let wider = k - 1;
    while (wider > 0 && ofSweep(bars[wider - 1])) wider--;
    const bodies = [];
    for (let j = wider; j <= end; j++) if (j !== k) bodies.push(body(bars[j]));
    return body(bars[k]) < smallBody * median(bodies) ? wider : first;
  }
  function cisd(bars, fromIdx, dir, o = {}) {
    const until = o.until == null ? Infinity : o.until, maxBack = o.maxBack == null ? CISD_DEFAULTS.maxBack : o.maxBack;
    const smallBody = o.smallBody == null ? CISD_DEFAULTS.smallBody : o.smallBody;
    const ofSweep = dir > 0 ? isDown : isUp, against = dir > 0 ? isUp : isDown; // a low is swept by down candles
    let ext = -1;
    for (let i = fromIdx; i < bars.length && bars[i].time < until; i++) {
      const b = bars[i];
      if (ext < 0 || (dir > 0 ? b.low <= bars[ext].low : b.high >= bars[ext].high)) ext = i; // the latest extreme on ties
      let end = ext;
      while (end >= 0 && ext - end <= maxBack && !ofSweep(bars[end])) end--;
      if (end < 0 || ext - end > maxBack || i <= end) continue;
      const first = runStart(bars, end, ofSweep, against, smallBody), line = bars[first].open;
      // A run found before the search start did not make the search's extreme (V1-b, FRAMES3 row 8). It counts only when
      // its first open is past that extreme, and never with the extreme's own candle as its CISD.
      if (end < fromIdx && (i === ext || (dir > 0 ? line <= bars[ext].low : line >= bars[ext].high))) continue;
      if (dir > 0 ? b.close > line : b.close < line) {
        return { at: b.time, knownAt: b.time + (o.tfMs || (bars[1] ? bars[1].time - bars[0].time : 0)), dir, line, runFrom: bars[first].time, extreme: dir > 0 ? bars[ext].low : bars[ext].high, extremeAt: bars[ext].time, close: b.close };
      }
    }
    return null;
  }

  function sessionSweeps(bars, tfMs, o) {
    const now = o.now == null ? lastClose(bars, tfMs) : o.now, out = [];
    const ranges = sessionRanges(bars, tfMs, { keys: [o.swept], now }).filter((r) => r.complete);
    for (const r of ranges) {
      const w = nextWindow(r.to, o.window);
      if (!w) continue;
      for (const side of ["high", "low"]) {
        const level = side === "high" ? r.high : r.low, dir = side === "high" ? -1 : 1;
        const past = (b) => (side === "high" ? b.high > level : b.low < level);
        const inside = (b) => (side === "high" ? b.close < level : b.close > level);
        let takenBefore = null, takenAt = null, takeIdx = -1, reclaim = null, extreme = null, extremeAt = null;
        for (let i = firstAt(bars, r.to); i < bars.length; i++) {
          const b = bars[i];
          if (b.time >= w.to || b.time + tfMs > now) break;
          if (b.time < w.from) { if (takenBefore === null && past(b)) takenBefore = b.time; continue; }
          if (takenAt === null) { if (!past(b)) continue; takenAt = b.time; takeIdx = i; }
          if (extreme === null || (side === "high" ? b.high > extreme : b.low < extreme)) { extreme = side === "high" ? b.high : b.low; extremeAt = b.time; }
          if (inside(b)) { reclaim = { at: b.time, knownAt: b.time + tfMs, close: b.close }; break; }
        }
        if (takenAt === null) continue;
        const c = cisd(bars, takeIdx, dir, { until: Math.min(w.to, now - tfMs + 1), tfMs }); // closed candles of the window only
        out.push({ swept: o.swept, window: o.window, rangeFrom: r.from, side, dir, level, windowFrom: w.from, windowTo: w.to, takenBefore, takenAt, reclaim, extreme, extremeAt, cisd: c });
      }
    }
    return out;
  }

  function rangeQuality(ranges, opts) {
    const o = Object.assign({}, RANGE_DEFAULTS, opts), seen = {};
    return ranges.map((r) => {
      if (!r.complete) return Object.assign({}, r, { width: null, median: null, ratio: null, tooWide: null, tooNarrow: null, closePos: null });
      const width = r.high - r.low, before = (seen[r.key] = seen[r.key] || []);
      const prior = before.slice(-o.lookback), med = prior.length >= o.minHistory ? median(prior) : null;
      before.push(width);
      const ratio = med ? width / med : null;
      return Object.assign({}, r, { width, median: med, ratio, tooWide: ratio === null ? null : ratio > o.wide, tooNarrow: ratio === null ? null : ratio < o.narrow, closePos: width > 0 ? (r.close - r.low) / width : null });
    });
  }

  function previousCandle(bars, tfMs, t) {
    let lo = 0, hi = (bars || []).length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time + tfMs <= t) lo = m + 1; else hi = m; }
    return lo ? bars[lo - 1] : null;
  }
  function previousLines(tfs, t) {
    const out = [];
    for (const [tf, ms, bars] of [["4h", 4 * HOUR, tfs.h4], ["1h", HOUR, tfs.h1]]) {
      const c = previousCandle(bars, ms, t);
      if (!c) continue;
      for (const side of ["high", "low"]) out.push({ source: "previous", tf, side, y: c[side], from: c.time, knownAt: c.time + ms });
    }
    return out;
  }

  function levelsAt(t, o = {}) {
    const out = previousLines({ h4: o.h4, h1: o.h1 }, t), perKind = o.perKind || O.SETTINGS.sesLineLimit;
    const done = (o.ranges || []).filter((r) => r.complete && r.knownAt <= t), count = {};
    for (let k = done.length - 1; k >= 0; k--) {
      const r = done[k];
      count[r.key] = (count[r.key] || 0) + 1;
      if (count[r.key] > perKind) continue;
      out.push({ source: "session", key: r.key, side: "high", y: r.high, from: r.from, knownAt: r.knownAt }, { source: "session", key: r.key, side: "low", y: r.low, from: r.from, knownAt: r.knownAt });
    }
    for (const w of o.swings || []) if (w.external && w.knownAt <= t) out.push({ source: "external", side: w.side, y: w.price, from: w.at, knownAt: w.knownAt });
    return out;
  }

  function room(entry, stop, lines) {
    const risk = Math.abs(entry - stop);
    if (!(risk > 0)) return null;
    const dir = entry > stop ? 1 : -1;
    let line = null;
    for (const l of lines || []) if (dir > 0 ? l.y > entry : l.y < entry) if (!line || Math.abs(l.y - entry) < Math.abs(line.y - entry)) line = l;
    return { dir, risk, roomR: line ? Math.abs(line.y - entry) / risk : Infinity, line };
  }

  return { KEYS, RANGE_DEFAULTS, CISD_DEFAULTS, windowOf, sessionRanges, sessionSweeps, cisd, rangeQuality, previousCandle, previousLines, levelsAt, room };
});
