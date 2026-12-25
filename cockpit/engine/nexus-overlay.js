// What the Nexus indicator draws on a chart, as data. A port of the drawing parts of indicator/nexus.pine, so the Cockpit's
// chart shows the same swings, CHoCH / BOS, EMAs, sessions, previous levels and equal highs / lows as TradingView, and the
// parity tests (tests/nexus-overlay.test.js) can compare it with a capture of the real indicator (tools/tv-capture.js). Pure.
//
//   overlay({ tfMin, candles, h1, h4, d, w }, settings)
//     tfMin     the chart timeframe in minutes (5, 15, 60, 240, 1440)
//     candles   the chart candles, oldest first, { time, open, high, low, close } (the last one may be forming)
//     h1 ... w  candles of the timeframes the indicator asks for: 1H for the structure below 1H, 4H, Daily and Weekly for the
//               previous levels
//   returns { swings, overlay, breaks, ema, sessions, levels, equal }, every point with a time in ms
//
// The indicator's rules, in its own words (nexus.pine):
//   Market structure  below 1H the solid structure and its labels come from the 1H chart (pivot length at/above 1H), each
//                     point placed on the candle inside that hour that made the extreme; the chart timeframe's own structure is
//                     a dashed overlay without labels (pivot length below 1H). From 1H up the structure is the chart's own.
//   CHoCH / BOS       pivots of sensitivity 1 broken by a close; the latest two are kept, and the kept list always reaches back
//                     to the latest CHoCH.
//   EMA channel       fast 8 and slow 14 on the close.
//   Sessions          charts up to 30 minutes: a box per session, its high and low extended until price trades through them
//                     (the most recent session of each kind only).
//   Previous levels   4H (charts up to 1H), Daily (up to 4H), Weekly (Daily charts), from the candle that made the extreme.
//   Equal highs/lows  pivots of 3 bars within 0.1 ATR(200) of the previous pivot; the latest EQH and EQL are shown.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"));
  else root.NexusOverlay = factory(root.NexusMarket);
})(typeof self !== "undefined" ? self : this, function (E) {
  const MIN = 60000, HOUR = 60 * MIN;
  // The settings of the trader's Nexus indicator on TradingView (read with indicator_get_inputs on 2026-09-24).
  const SETTINGS = {
    swingLen: 10,        // Swing Pivot Length, at/above 1H
    lowerLen: 10,        // Swing Pivot Length, below 1H (the indicator's default is 8; the trader's chart uses 10)
    cbLength: 1,         // Structure Break Sensitivity
    cbMax: 2,            // Max CHoCH / BOS Shown
    emaSlow: 14, emaFast: 8,
    eqLen: 3, eqThreshold: 0.1, atrLen: 200,
    sesTfLimit: 30,      // Session Timeframe Limit (minutes)
    sesLineLimit: 3,     // Session Pivot Line Limit
    sesBoxLimit: 80,     // Session Box History Limit
    extRight: 20,        // the previous level lines reach 20 bars past the last candle
    sessions: [
      { key: "Asia", name: "Asia", from: [20, 0], to: [0, 0], color: "#e91e63" },
      { key: "London", name: "London", from: [2, 0], to: [5, 0], color: "#2157f3" },
      { key: "NYAM", name: "New York AM", from: [9, 30], to: [11, 0], color: "#ff5d00" },
      { key: "NYLunch", name: "New York Lunch", from: [12, 0], to: [13, 0], color: "#878b94" },
      { key: "NYPM", name: "New York PM", from: [13, 30], to: [16, 0], color: "#ff5d00" },
    ],
    colors: { structure: "#000000", overlayAlpha: 0.65, bull: "#22ab94", bear: "#f7525f", emaSlow: "#22ab94", emaFast: "#f7525f", levels: "#000000", equal: "#000000", channelFill: "rgba(128,128,128,0.12)" },
  };

  // ---- market structure
  // Points of the structure on the chart: each label is { t, y, text, isHigh } and each line joins a pivot to the next one.
  function structureOf(bars, len, withLive) {
    const s = E.swingStructureSeries(bars, len), labels = [];
    for (const l of s.labels) labels.push({ idx: l.idx, confirmedAt: l.confirmedAt, y: l.price, text: l.text, isHigh: ["HH", "LH", "High"].includes(l.text) });
    return { labels, live: withLive ? s.live : null };
  }
  const toLines = (pts) => pts.slice(1).map((p, k) => ({ t1: pts[k].t, y1: pts[k].y, t2: p.t, y2: p.y }));

  // Does the chart ever show the 1H value of the hour closing at closeT? The indicator reads the 1H structure with
  // request.security(lookahead off): a chart candle shows the newest hour that closed by the candle's own close. When no chart
  // candle closes between that hour's close and the close of the next traded hour (a thin market: no trades for a while), the
  // chart jumps straight to the next hour and an event confirmed in the skipped hour is never drawn (JTO 15m, 2026-08-09).
  function hourSeen(candles, tfMin, closeT) {
    const tf = tfMin * MIN;
    let lo = 0, hi = candles.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (candles[m].time + tf < closeT) lo = m + 1; else hi = m; }
    if (lo >= candles.length) return false; // no chart candle has closed after it yet
    const close = candles[lo].time + tf, ownHour = close - HOUR; // the hour this candle completes, if it is the hour's last one
    return !(close % HOUR === 0 && ownHour >= closeT);
  }

  // Below 1H: the 1H structure placed on the chart candle inside each hour that made the extreme (f_ms_projectTime).
  function projectTime(candles, hourStart, isHigh) {
    let best = null, t = hourStart;
    for (let i = candles.length - 1; i >= 0; i--) {
      const c = candles[i];
      if (c.time < hourStart) break;
      if (c.time >= hourStart + HOUR) continue;
      const v = isHigh ? c.high : c.low;
      if (best === null || (isHigh ? v > best : v < best)) { best = v; t = c.time; }
    }
    return t;
  }

  function swings(chart, st) {
    const candles = chart.candles, below = chart.tfMin < 60;
    if (!below) {
      const s = structureOf(candles, st.swingLen, true);
      const pts = s.labels.map((l) => ({ t: candles[l.idx].time, y: l.y, text: l.text, isHigh: l.isHigh, made: candles[l.confirmedAt].time })); // made: the candle that confirmed the turn, the lowest or highest of its last `len`
      const live = s.live && { t1: candles[s.live.fromIdx].time, y1: s.live.fromPrice, t2: candles[s.live.idx].time, y2: s.live.price, text: s.live.text, isHigh: s.live.trend === 1 };
      return { labels: pts, lines: toLines(pts), live };
    }
    // Events come from closed hours only (lookahead off); the live leg includes the hour that is forming (lookahead on).
    const hours = (chart.h1 || []).filter((h) => h.time <= candles[candles.length - 1].time);
    const closed = hours.filter((h) => h.time + HOUR <= candles[candles.length - 1].time + chart.tfMin * MIN);
    const s = structureOf(closed, st.swingLen, false), all = structureOf(hours, st.swingLen, true);
    const all1 = s.labels.map((l) => ({ t: projectTime(candles, closed[l.idx].time, l.isHigh), y: l.y, text: l.text, isHigh: l.isHigh, seen: hourSeen(candles, chart.tfMin, closed[l.confirmedAt].time + HOUR) }));
    const lv = all.live, live = lv && { t1: projectTime(candles, hours[lv.fromIdx].time, lv.trend !== 1), y1: lv.fromPrice, t2: projectTime(candles, hours[lv.idx].time, lv.trend === 1), y2: lv.price, text: lv.text, isHigh: lv.trend === 1 };
    // a skipped event loses its label and the line to it; the next line still starts at its pivot (the indicator's "from" point)
    const lines = toLines(all1).filter((ln, k) => all1[k + 1].seen);
    return { labels: all1.filter((p) => p.seen).map(({ seen, ...p }) => p), lines, live };
  }

  // The chart timeframe's own structure below 1H: dashed lines, no labels drawn. `text` is the word of the point a line ends at, for who reads the chart
  function overlayLines(chart, st) {
    if (chart.tfMin >= 60) return [];
    const s = structureOf(chart.candles, st.lowerLen, true), c = chart.candles;
    const pts = s.labels.map((l) => ({ t: c[l.idx].time, y: l.y }));
    const lines = toLines(pts).map((l, k) => ({ ...l, text: s.labels[k + 1].text, made: c[s.labels[k + 1].confirmedAt].time }));
    if (s.live && s.live.fromPrice !== null) lines.push({ t1: c[s.live.fromIdx].time, y1: s.live.fromPrice, t2: c[s.live.idx].time, y2: s.live.price, live: true, text: s.live.text });
    return lines;
  }

  // ---- CHoCH / BOS: the kept list reaches back to the latest CHoCH and holds at least cbMax breaks
  function breaks(chart, st) {
    const c = chart.candles, s = E.internalStructureSeries(c, st.cbLength), list = [];
    for (let i = 0; i < c.length; i++) {
      const e = s[i];
      if (!e || !e.event || e.pivotIdx == null) continue;
      list.push({ t1: c[e.pivotIdx].time, t2: c[i].time, tLabel: c[Math.round((i + e.pivotIdx) / 2)].time, y: e.level, dir: e.dir, isChoch: e.isChoch, text: e.isChoch ? "ChoCH" : "BOS" });
      if (list.length > st.cbMax) {
        let lastChoch = -1;
        for (let k = list.length - 1; k >= 0; k--) if (list[k].isChoch) { lastChoch = k; break; }
        const keep = lastChoch >= 0 ? Math.max(st.cbMax, list.length - lastChoch) : st.cbMax;
        while (list.length > keep) list.shift();
      }
    }
    return list;
  }

  const ema = (chart, st) => E.emaChannelSeries(chart.candles, st.emaSlow, st.emaFast).map((v, i) => ({ t: chart.candles[i].time, slow: v.slow, fast: v.fast }));

  // ---- sessions (New York clock)
  function nyMinutes(t) {
    const off = E.nyOffsetHours(t), d = new Date(t - off * HOUR); // New York is UTC minus the offset
    return d.getUTCHours() * 60 + d.getUTCMinutes();
  }
  function inSession(t, s) {
    const m = nyMinutes(t), a = s.from[0] * 60 + s.from[1], b = s.to[0] * 60 + s.to[1];
    return a < b ? m >= a && m < b : m >= a || m < b; // a session like Asia 20:00 to 00:00 crosses midnight
  }
  function sessions(chart, st) {
    if (chart.tfMin > st.sesTfLimit) return { boxes: [], lines: [] };
    const c = chart.candles, boxes = [], lines = [];
    for (const s of st.sessions) {
      const mine = []; let prevActive = false; // like Pine: a session running at the first candle opens a box there
      for (let i = 0; i < c.length; i++) {
        const b = c[i], active = inSession(b.time, s);
        if (active && !prevActive) mine.unshift({ key: s.key, name: s.name, color: s.color, t1: b.time, t2: b.time, top: b.high, bottom: b.low, hi: { t1: b.time, t2: b.time, y: b.high, ok: true }, lo: { t1: b.time, t2: b.time, y: b.low, ok: true } });
        const cur = mine[0];
        if (active && cur) {
          cur.top = Math.max(cur.top, b.high); cur.bottom = Math.min(cur.bottom, b.low); cur.t2 = b.time;
          if (b.high > cur.hi.y) Object.assign(cur.hi, { t1: b.time, t2: b.time, y: b.high }); else cur.hi.t2 = b.time;
          if (b.low < cur.lo.y) Object.assign(cur.lo, { t1: b.time, t2: b.time, y: b.low }); else cur.lo.t2 = b.time;
        }
        if (!active && cur) {
          // after the session: its high and low run on until price reaches them ("Until Mitigated", "Most Recent"). A touch at
          // the price takes a line, as one beyond it does (docs/research/london/FAMILY-CARD.md, item 1, tests/session-touch.test.js)
          if (cur.hi.ok) { cur.hi.t2 = b.time; if (b.high >= cur.hi.y) cur.hi.ok = false; }
          if (cur.lo.ok) { cur.lo.t2 = b.time; if (b.low <= cur.lo.y) cur.lo.ok = false; }
        }
        prevActive = active;
      }
      mine.slice(0, st.sesBoxLimit).forEach((x) => boxes.push({ key: x.key, name: x.name, color: x.color, t1: x.t1, t2: x.t2, top: x.top, bottom: x.bottom }));
      mine.slice(0, st.sesLineLimit).forEach((x) => { lines.push({ key: x.key, color: x.color, kind: "high", t1: x.hi.t1, t2: x.hi.t2, y: x.hi.y }); lines.push({ key: x.key, color: x.color, kind: "low", t1: x.lo.t1, t2: x.lo.t2, y: x.lo.y }); });
    }
    return { boxes, lines };
  }

  // ---- previous 4H, Daily and Weekly high and low
  function levels(chart, st) {
    const c = chart.candles, out = [], last = c[c.length - 1];
    // the reach is counted in the timeframe's own candles. The Pine script takes the gap between the last two, and after quiet minutes
    // the lines ran three times too far and hid their names under the table (25 Dec 2026)
    const right = last.time + st.extRight * chart.tfMin * MIN;
    // the period the last chart candle is in comes from the clock (UTC 4H blocks and days, weeks from Monday), never from the
    // higher-timeframe candles: the forming one may be missing (it failed to load) and must not turn yesterday into today
    const DAY = 1440 * MIN, periodStart = (t, span) => (span === 7 * DAY ? Math.floor((t - 4 * DAY) / span) * span + 4 * DAY : Math.floor(t / span) * span);
    const one = (htf, span, top, bottom) => {
      if (!htf || !htf.length) return;
      const to = periodStart(last.time, span);
      let k = htf.length - 1; while (k >= 0 && htf[k].time >= to) k--; // the newest higher-timeframe candle before this period
      if (k < 0) return;
      const prev = htf[k], from = prev.time;
      let hiT = null, loT = null, hi = -Infinity, lo = Infinity;
      for (const b of c) { if (b.time < from || b.time >= to) continue; if (b.high > hi) { hi = b.high; hiT = b.time; } if (b.low < lo) { lo = b.low; loT = b.time; } }
      out.push({ text: top, y: prev.high, t1: hiT !== null ? hiT : c[0].time, t2: right }, { text: bottom, y: prev.low, t1: loT !== null ? loT : c[0].time, t2: right });
    };
    if (chart.tfMin <= 60) one(chart.h4, 240 * MIN, "P4HH", "P4HL");
    if (chart.tfMin <= 240) one(chart.d, 1440 * MIN, "PDH", "PDL");
    if (chart.tfMin === 1440) one(chart.w, 10080 * MIN, "PWH", "PWL");
    return out;
  }

  // ---- equal highs and lows
  function atrSeries(c, len) {
    const out = new Array(c.length).fill(null); let rma = null, sum = 0;
    for (let i = 0; i < c.length; i++) {
      const tr = i ? Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close)) : c[i].high - c[i].low;
      if (i < len) { sum += tr; if (i === len - 1) rma = sum / len; } else rma = (rma * (len - 1) + tr) / len;
      out[i] = i >= len - 1 ? rma : null;
    }
    return out;
  }
  function equal(chart, st) {
    const c = chart.candles, size = st.eqLen, atr = atrSeries(c, st.atrLen), out = { high: null, low: null };
    let leg = 0, prevLeg = 0;
    const hi = { level: null, t: null, i: null }, lo = { level: null, t: null, i: null };
    for (let i = size; i < c.length; i++) {
      let hh = -Infinity, ll = Infinity;
      for (let k = i - size + 1; k <= i; k++) { hh = Math.max(hh, c[k].high); ll = Math.min(ll, c[k].low); }
      if (c[i - size].high > hh) leg = 0; else if (c[i - size].low < ll) leg = 1;
      if (leg !== prevLeg) {
        const p = c[i - size], isLow = leg === 1 && prevLeg === 0, piv = isLow ? lo : hi, level = isLow ? p.low : p.high;
        if (piv.level !== null && atr[i] !== null && Math.abs(piv.level - level) < st.eqThreshold * atr[i]) {
          out[isLow ? "low" : "high"] = { text: isLow ? "EQL" : "EQH", t1: piv.t, y1: piv.level, t2: p.time, y2: level, tLabel: c[Math.round(0.5 * (piv.i + i - size))].time };
        }
        Object.assign(piv, { level, t: p.time, i: i - size });
      }
      prevLeg = leg;
    }
    return [out.high, out.low].filter(Boolean);
  }

  // ---- Market Direction Table: internal structure, swing structure and EMA state per timeframe at time t (live values, like
  // the indicator), and the killzone. series: { W, D, "4H", "1H", "15m", "5m", "1m" } candles; a missing timeframe shows a dash.
  const ROWS = [["Weekly", "W", 10080], ["Daily", "D", 1440], ["4H", "4H", 240], ["1H", "1H", 60], ["15m", "15m", 15], ["5m", "5m", 5], ["1m", "1m", 1]]; // 1m like the Pine table; a dash without 1m candles
  function directionTable(series, t, settings) {
    const st = Object.assign({}, SETTINGS, settings || {});
    const rows = ROWS.map(([name, k, min]) => {
      const bars = (series[k] || []).filter((b) => b.time <= t);
      if (bars.length < 3) return { tf: name, internal: null, swing: null, ema: null };
      const L = bars.length - 1, len = min < 60 ? st.lowerLen : st.swingLen;
      return { tf: name, internal: E.internalStructureSeries(bars, st.cbLength)[L].state, swing: E.swingStructureSeries(bars, len)[L].bias, ema: E.emaChannelSeries(bars, st.emaSlow, st.emaFast)[L].state };
    });
    return { rows, killzone: E.sessionOf(t) || null };
  }

  function overlay(chart, settings) {
    const st = Object.assign({}, SETTINGS, settings || {});
    if (!chart || !chart.candles || chart.candles.length < 3) return null;
    return { swings: swings(chart, st), overlay: overlayLines(chart, st), breaks: breaks(chart, st), ema: ema(chart, st), sessions: sessions(chart, st), levels: levels(chart, st), equal: equal(chart, st), settings: st };
  }

  return { overlay, directionTable, SETTINGS, projectTime, hourSeen, inSession };
});
