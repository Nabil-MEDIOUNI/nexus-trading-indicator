// Sessions, killzones and day levels: every session of every day, the previous UTC day's high and low, the levels standing
// at a killzone's start and the first candle in it that reached each level. Pure: candles in, events out. Times in
// milliseconds (UTC), sessions on the New York clock as the chart draws them (nexus-overlay.js SETTINGS.sessions).
//
//   sessionBoxes(b5)                 -> [{ key, start, end, high, highAt, low, lowAt, i0, i1 }] every session of every day
//   dayLevels(b5)                    -> [{ day, high, low }] the UTC days (the previous day's high and low, as the map's)
//   kzLevels(kz, boxes, days, b5)    -> the levels standing at a killzone's start, untaken since they were made (Nexus rule)
//   touches(kz, levels, b5)          -> the first 5m candle in the killzone that reached each level
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"));
  else root.NexusKillzones = factory(root.NexusMarket);
})(typeof self !== "undefined" ? self : this, function (M) {
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  // the sessions as the chart's Nexus draws them, New York clock
  const SESSIONS = [
    { key: "Asia", from: 20 * 60, to: 24 * 60 },
    { key: "London", from: 2 * 60, to: 5 * 60 },
    { key: "NYAM", from: 9 * 60 + 30, to: 11 * 60 },
    { key: "NYLunch", from: 12 * 60, to: 13 * 60 },
    { key: "NYPM", from: 13 * 60 + 30, to: 16 * 60 },
  ];
  const NAME = { Asia: "Asia", London: "London", NYAM: "New York AM", NYLunch: "New York lunch", NYPM: "New York PM" };
  // a swing label of a high: HH, LH, or High (the first one, with nothing to compare to)
  const isHigh = (x) => /^(HH|LH|High)$/.test(x.text);
  const nyMin = (t) => { const off = M.nyOffsetHours(t), d = new Date(t - off * HOUR); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const inS = (t, s) => { const m = nyMin(t); return m >= s.from && m < s.to; };
  // the trading day of a session: the New York date 4 hours after its start (Asia at 20:00 belongs to the next day, London's;
  // yesterday's New York sessions are yesterday's, though they ended only 15 hours before London)
  const tradingDay = (t) => { const off = M.nyOffsetHours(t); return Math.floor((t - off * HOUR + 4 * HOUR) / DAY); };

  function sessionBoxes(b5) {
    const out = [];
    for (const s of SESSIONS) {
      let cur = null;
      for (let i = 0; i < b5.length; i++) {
        const b = b5[i], on = inS(b.time, s);
        // a new box when the candle is past the current box's window (D139: a gap of hours inside a session, a thin coin, is no
        // new session; a gap test split CRV's London on 26 Apr 2024 and the later part overwrote the session's high)
        if (on && (!cur || b.time >= cur.start + (s.to - s.from) * MIN)) {
          if (cur) out.push(cur);
          // D183 (B8): the start on the New York wall clock; on the Sunday New York moves its clock forward 02:00 does not exist and
          // London starts at the first minute that does (03:00 New York), as the chart's session does
          let start = b.time - (nyMin(b.time) - s.from) * MIN;
          if (nyMin(start) !== s.from) start += HOUR;
          cur = { key: s.key, start, high: b.high, highAt: b.time, low: b.low, lowAt: b.time, i0: i, i1: i };
        }
        if (on) { if (b.high > cur.high) { cur.high = b.high; cur.highAt = b.time; } if (b.low < cur.low) { cur.low = b.low; cur.lowAt = b.time; } cur.i1 = i; }
        else if (cur && b.time >= cur.start + (s.to - s.from) * MIN) { out.push(cur); cur = null; }
      }
      if (cur) out.push(cur);
    }
    for (const x of out) { const s = SESSIONS.find((q) => q.key === x.key); x.end = x.start + (s.to - nyMin(x.start)) * MIN; } // D183 (B8): the end on the wall clock
    return out.sort((a, z) => a.start - z.start);
  }

  function dayLevels(b5) {
    const out = [];
    for (const b of b5) {
      const day = b.time - (b.time % DAY), last = out[out.length - 1];
      if (!last || last.day !== day) out.push({ day, high: b.high, low: b.low });
      else { if (b.high > last.high) last.high = b.high; if (b.low < last.low) last.low = b.low; }
    }
    return out;
  }

  // index of the first candle at or after t (binary search)
  function at(b5, t) { let lo = 0, hi = b5.length; while (lo < hi) { const m = (lo + hi) >> 1; if (b5[m].time < t) lo = m + 1; else hi = m; } return lo; }
  // first candle in [i0, i1) beyond a price (a high by a high above it, a low by a low under it)
  // D183 (B5, rule 1): the first candle that reaches the price (a touch takes a level)
  function beyond(b5, i0, i1, price, high) { for (let i = i0; i < i1 && i < b5.length; i++) if (high ? b5[i].high >= price : b5[i].low <= price) return i; return -1; }

  // the levels at a killzone's start: the sessions before it (today's and yesterday's) and the previous UTC day, each untaken
  // since it was made; the kinds a killzone reads (the study reads them all, the London finder the Asia high and low)
  function kzLevels(kz, boxes, days, b5) {
    const out = [], since = kz.start - 30 * HOUR;
    for (const x of boxes) {
      if (x.end > kz.start || x.end <= since || x === kz) continue;
      const today = tradingDay(x.start) === tradingDay(kz.start) && x.key !== kz.key;
      for (const side of ["high", "low"]) out.push({ kind: `${today ? "" : "yesterday's "}${NAME[x.key]} ${side}`, key: x.key, today, side, price: x[side], made: x[side + "At"], since: x.end, box: x });
    }
    const d = days.find((q) => q.day === kz.start - (kz.start % DAY) - DAY);
    if (d) for (const side of ["high", "low"]) out.push({ kind: `previous day's ${side}`, key: "PD", today: true, side, price: d[side], made: d.day, since: d.day + DAY });
    // untaken: no candle beyond it from when it stands to the killzone's start
    return out.filter((lv) => beyond(b5, at(b5, lv.since), at(b5, kz.start), lv.price, lv.side === "high") < 0);
  }

  function touches(kz, levels, b5) {
    const i0 = at(b5, kz.start), i1 = at(b5, kz.end), out = [];
    for (const lv of levels) {
      for (let i = i0; i < i1; i++) {
        const b = b5[i];
        if (lv.side === "high" ? b.high >= lv.price : b.low <= lv.price) { out.push({ kz, level: lv, i, t: b.time, side: lv.side === "high" ? -1 : 1 }); break; }
      }
    }
    return out;
  }

  return { SESSIONS, NAME, sessionBoxes, dayLevels, kzLevels, touches, at, nyMin, isHigh, tradingDay };
});
