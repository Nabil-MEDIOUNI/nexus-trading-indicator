// The facts known at a touch (LAB.md Step 4, FAMILY-CARD.md "The bias" and "The levels"): what the trader's chart showed
// at the last candle closed before the touch, never the candle that made it. No outcome is read here.
//
// For each timeframe (5m, 15m, 1H, 4H, daily) the Nexus table's three readings, by the engine's own code (market.js, as
// nexus-overlay.js directionTable reads them): the swing structure (pivot length 10, the trader's chart), the internal
// structure and the EMA channel. And where the price of the line stood against the two EMAs: above both, under both or
// between them.
//
// The levels: the previous exchange day's high or low, and the liquidity levels of the 15m, 1H and 4H (Liquidity Swings,
// engine/liquidity-swings.js, the trader's settings) on the side of the touch. A level is known once the chart draws it.
// It is taken once a 1m candle reaches it (the touch rule, the trader's word of 5 December). For each source: the nearest
// level not yet taken beyond the line, in Asia ranges (at the line within a tenth, near within half, far beyond), or else
// whether the levels were already taken during Asia or before it, or none existed. A swing point made inside the Asia
// session is Asia's own high or low, the line itself, and is left out.
//
//   prepare(db, coin, until)            the coin's series, once
//   factsAt(P, k)                       the facts of one case k = { t, side, line, range, asiaFrom, asiaTo, prevDay }
"use strict";

const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const E = require(path.join(ROOT, "cockpit/engine/market.js"));
const { SETTINGS } = require(path.join(ROOT, "cockpit/engine/nexus-overlay.js"));
const { liquiditySwings } = require(path.join(ROOT, "cockpit/engine/liquidity-swings.js"));

const MIN = 60000, HOUR = 60 * MIN;
const TFS = { "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 };
const LEVEL_TFS = ["15m", "1h", "4h"];
const AT_LINE = 0.1, NEAR = 0.5;

// the last candle closed at or before t: its index, or -1
function lastClosed(bars, ms, t) {
  let lo = 0, hi = bars.length - 1, k = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].time + ms <= t) { k = m; lo = m + 1; } else hi = m - 1; }
  return k;
}

// the first minute at or after `from` whose candle reaches y (up: its high, else its low), from the hours then the minutes
function reacher(db, coin, hours) {
  const n = hours.length, LOG = Math.max(1, Math.ceil(Math.log2(n + 1)));
  const hi = [Float64Array.from(hours, (b) => b.high)], lo = [Float64Array.from(hours, (b) => b.low)];
  for (let k = 1; k < LOG; k++) {
    const a = hi[k - 1], b = lo[k - 1], h = new Float64Array(n), l = new Float64Array(n), s = 1 << (k - 1);
    for (let i = 0; i < n; i++) { h[i] = i + s < n ? Math.max(a[i], a[i + s]) : a[i]; l[i] = i + s < n ? Math.min(b[i], b[i + s]) : b[i]; }
    hi.push(h); lo.push(l);
  }
  const mins = db.prepare("SELECT t, h, l FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t");
  const inMinutes = (from, to, y, up) => { for (const r of mins.all(coin, from, to)) if (up ? r.h >= y : r.l <= y) return r.t; return null; };
  return (from, y, up) => {
    const i0 = lastClosed(hours, HOUR, from + HOUR); // the hour that holds `from`
    let i = i0 >= 0 && hours[i0].time <= from ? i0 : i0 + 1;
    if (i < n && hours[i].time < from) { // the rest of that hour, minute by minute
      const got = inMinutes(from, hours[i].time + HOUR, y, up);
      if (got != null) return got;
      i++;
    }
    const hits = (k, j) => (up ? hi[k][j] >= y : lo[k][j] <= y);
    while (i < n) {
      if (hits(0, i)) return inMinutes(hours[i].time, hours[i].time + HOUR, y, up);
      let k = LOG - 1;
      while (k > 0 && (i + (1 << k) > n || hits(k, i))) k--;
      i += k === 0 ? 1 : 1 << k;
    }
    return null;
  };
}

function prepare(db, coin, until) {
  const q = db.prepare("SELECT t, o, h, l, c, v FROM agg WHERE pair=? AND tf=? AND t<? ORDER BY t");
  const P = { coin, tf: {}, levels: {} };
  for (const [tf, m] of Object.entries(TFS)) {
    const bars = q.all(coin, tf, until).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
    P.tf[tf] = {
      bars, ms: m * MIN,
      swing: E.swingStructureSeries(bars, m < 60 ? SETTINGS.lowerLen : SETTINGS.swingLen),
      internal: E.internalStructureSeries(bars, SETTINGS.cbLength),
      ema: E.emaChannelSeries(bars, SETTINGS.emaSlow, SETTINGS.emaFast),
    };
  }
  const reach = reacher(db, coin, P.tf["1h"].bars);
  P.reach = reach;
  for (const tf of LEVEL_TFS) {
    const ls = liquiditySwings(P.tf[tf].bars, { limit: Infinity });
    // known once drawn, taken once a minute reaches it after that
    P.levels[tf] = ls.levels.map((l) => {
      const known = Math.max(l.knownAt, l.shownAt || l.knownAt);
      return { y: l.y, high: l.high, from: l.t1, known, taken: reach(known, l.y, l.high) };
    }).sort((a, b) => a.known - b.known);
  }
  return P;
}

const sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);

// a level's place at the touch, in Asia ranges beyond the line (negative: inside the range)
function placeOf(levels, k, dir) {
  // a swing point made inside the Asia session is Asia's own structure (its high or low is the line itself): left out
  const known = levels.filter((l) => l.known <= k.t && !(l.from != null && l.from >= k.asiaFrom && l.from < k.asiaTo));
  if (!known.length) return { status: "none" };
  const alive = known.filter((l) => l.taken == null || l.taken >= k.t);
  const beyond = alive.map((l) => ({ l, d: (dir * (l.y - k.line)) / k.range })).filter((x) => x.d >= -AT_LINE).sort((a, b) => a.d - b.d);
  if (beyond.length) {
    const d = beyond[0].d;
    return { status: Math.abs(d) <= AT_LINE ? "at the line" : d <= NEAR ? "near" : "far", d: +d.toFixed(4) };
  }
  // none left beyond: when were they taken (a level taken before the touch lies inside the range by then)
  const taken = known.filter((l) => l.taken != null && l.taken < k.t);
  if (taken.some((l) => l.taken >= k.asiaFrom && l.taken < k.asiaTo)) return { status: "taken during Asia" };
  if (taken.some((l) => l.taken < k.asiaFrom)) return { status: "taken before Asia" };
  return { status: "none" };
}

function factsAt(P, k) {
  const dir = k.side === "low" ? -1 : 1;
  const out = { tf: {}, levels: {} };
  for (const [tf, s] of Object.entries(P.tf)) {
    const i = lastClosed(s.bars, s.ms, k.t);
    if (i < 0) { out.tf[tf] = null; continue; }
    const e = s.ema[i];
    const above = k.line > Math.max(e.slow, e.fast), under = k.line < Math.min(e.slow, e.fast);
    out.tf[tf] = {
      swing: sign(s.swing[i].bias) * dir,
      internal: sign(s.internal[i].state) * dir,
      channel: sign(e.state) * dir,
      // where the line stood against the two EMAs, turned: 1 on the touch's side of both, -1 on the other side, 0 between
      ema: (above ? 1 : under ? -1 : 0) * dir,
      bars: i + 1,
    };
  }
  const sw = ["1d", "4h", "1h"].map((tf) => (out.tf[tf] ? out.tf[tf].swing : 0));
  out.bias = sw.every((x) => x === 1) ? "with" : sw.every((x) => x === -1) ? "against" : "mixed";
  // the previous exchange day: its high or low on the side of the touch, known at its end
  if (k.prevDay) {
    const y = dir === 1 ? k.prevDay.high : k.prevDay.low;
    out.levels.prevDay = placeOf([{ y, known: k.prevDay.to, taken: P.reach(k.prevDay.to, y, dir === 1) }], k, dir);
  } else out.levels.prevDay = { status: "none" };
  for (const tf of LEVEL_TFS) out.levels[tf] = placeOf(P.levels[tf].filter((l) => l.high === (dir === 1)), k, dir);
  // the board of levels: an alive level near beyond the line (the previous day or a liquidity level), at three distances
  const ds = ["prevDay", ...LEVEL_TFS].map((s) => out.levels[s]).filter((x) => x.d != null).map((x) => x.d);
  const nearest = ds.length ? Math.min(...ds) : null;
  out.board = { nearest, quarter: nearest != null && nearest <= 0.25, half: nearest != null && nearest <= NEAR, whole: nearest != null && nearest <= 1 };
  return out;
}

module.exports = { prepare, factsAt, placeOf, lastClosed, reacher, TFS, LEVEL_TFS };
