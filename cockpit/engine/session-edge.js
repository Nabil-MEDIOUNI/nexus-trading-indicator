// The session edge program (D137): every killzone of every day labelled against the session before it, with what Nexus knew at
// the time, and the trades the four entries and six targets would have made. One module for the study
// (cockpit/research/session-edge) and the finder, so a study row and a Found trade never follow two rules. Pure: candles in,
// rows out. Times in milliseconds (UTC), sessions on the New York clock as the chart draws them (killzone-setups.js SESSIONS).
//
//   prepare(bars, minutes)            -> the context built once per coin: bars { b5, b15, b1h, b4h, b1d } oldest first,
//                                        minutes(from, to) the 1m candles of a stretch (a 5m candle reaching both sides), or none
//   days(ctx)                         -> [{ day, Asia, London, NYAM, NYLunch, NYPM }] the trading days and their sessions
//   label(ctx, day, pair, shadow)     -> one row: before (A), during (B), context (C), outcome (D), the sweep and its trades
//   shadowOf(ctx, kz, up, down)       -> the random baseline: the killzone against a range drawn from another day
//   PAIRS, ENTRIES, TARGETS           -> the fixed lists of D137
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./killzone-setups.js"), require("./fvg.js"), require("./order-blocks.js"), require("./concepts.js"), require("./level-ledger.js"));
  else root.NexusSessionEdge = factory(root.NexusMarket, root.NexusKillzones, root.NexusFvg, root.NexusOrderBlocks, root.NexusConcepts, root.NexusLedger);
})(typeof self !== "undefined" ? self : this, function (M, K, F, OB, C, LG) {
  const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const BUF = 0.0001;           // "a few pips", 0.01 percent (killzone-setups RULES.buffer)
  const FIRST = 30 * MIN, LAST = 10 * MIN, MIN_LEVEL_R = 1.5;
  // the session pairs: the killzone traded and the session it is read against
  const PAIRS = [
    { key: "London|Asia", kz: "London", ref: "Asia" },
    { key: "NYAM|London", kz: "NYAM", ref: "London" },
    { key: "NYAM|Asia", kz: "NYAM", ref: "Asia" },
    { key: "NYPM|NYAM", kz: "NYPM", ref: "NYAM" },
    { key: "NYPM|London", kz: "NYPM", ref: "London" },
  ];
  const ENTRIES = ["E1", "E2", "E3", "E4"];        // the confirming close, the 0.5, the FVG, the order block
  const TARGETS = ["opp", "pd", "p4", "R1.5", "R2", "R3"];
  const KINDS = ["rev", "cont"];

  const tradingDay = (t) => { const off = M.nyOffsetHours(t); return Math.floor((t - off * HOUR + 4 * HOUR) / DAY); };
  const at = K.at;

  function frame(bars, ms) {
    return { bars, ms, swing: M.swingStructureSeries(bars, 10), internal: M.internalStructureSeries(bars, 1), ema: M.emaChannelSeries(bars, 14, 8) };
  }
  // the last candle of a frame closed by t
  const closedBy = (f, t) => at(f.bars, t - f.ms + 1) - 1;
  // D183 (B9): the previous UTC day as it stands at t (the day before t's own), read at the moment of each read: an order after
  // midnight UTC in a window that opened before it reads the day that just ended
  const pdAt = (ctx, t) => { if (!ctx.dayBy) ctx.dayBy = new Map(ctx.dayHL.map((q) => [q.day, q])); return ctx.dayBy.get(t - (t % DAY) - DAY) || null; };

  // the equal highs and lows of a timeframe (Nexus rule, concepts.js) with the moment each was first touched: the level ledger's
  // touch on the 5m candles (D183, B7: before, the open of the touching candle of its own timeframe, up to an hour before the
  // wick in a 1H candle, and only past the level, B5)
  function equals(bars, tf, ms, touch) {
    const ev = C.events(bars, tf, ["equal"]);
    return ev.map((e) => {
      const high = e.kind === "eqh", lv = e.level2;
      return { high, level: lv, knownAt: e.knownAt, takenAt: touch(tf, lv, high, e.knownAt), tf, ms };
    });
  }

  function prepare(bars, minutes = null) {
    const { b5, b15, b1h, b4h, b1d } = bars;
    const ctx = {
      b5, minutes,
      f5: frame(b5, M5), f15: frame(b15, 15 * MIN), f1h: frame(b1h, HOUR), f4h: frame(b4h, 4 * HOUR), f1d: frame(b1d, DAY),
      fvg: F.fvgs(b5, M5), ob: OB.findOrderBlocks(b5, M5), dayHL: K.dayLevels(b5),
      boxes: K.sessionBoxes(b5),
    };
    ctx.touch = LG.multi({ "15m": b15, "1h": b1h, "4h": b4h }, b5, minutes); // D183: the level ledger (the minute on the 1m when given)
    ctx.eq = [].concat(equals(b5, "5m", M5, ctx.touch), equals(b15, "15m", 15 * MIN, ctx.touch), equals(b1h, "1h", HOUR, ctx.touch));
    return ctx;
  }

  function days(ctx) {
    const by = new Map();
    for (const x of ctx.boxes) {
      const d = tradingDay(x.start);
      if (!by.has(d)) by.set(d, { day: d });
      by.get(d)[x.key] = x;
    }
    return [...by.values()].sort((a, z) => a.day - z.day);
  }

  // which of two levels a 5m candle reached first, read by its minutes when it reached both (null when not held)
  function firstOfBoth(ctx, t, hi, lo) {
    if (!ctx.minutes) return null;
    for (const m of ctx.minutes(t, t + M5)) { const h = m.high >= hi, l = m.low <= lo; if (h && !l) return 1; if (l && !h) return -1; if (h && l) return null; }
    return null;
  }

  // how a position went: the order live from `from` (ms) to `fillBy`, filled at the first touch of the entry (a market entry
  // when `market`), then the stop or the target first, a candle touching both the stop (the Journal's rule), no time limit
  function play(ctx, pos, from, fillBy, market) {
    const b5 = ctx.b5, i0 = at(b5, from);
    if (market) {
      for (let i = i0; i < b5.length; i++) {
        const b = b5[i], s = pos.side === 1 ? b.low <= pos.stop : b.high >= pos.stop, g = pos.side === 1 ? b.high >= pos.target : b.low <= pos.target;
        if (s) return { filledAt: from, exitAt: b.time, R: -1 };
        if (g) return { filledAt: from, exitAt: b.time, R: Math.abs(pos.target - pos.entry) / Math.abs(pos.entry - pos.stop) };
      }
      return { filledAt: from, exitAt: null, R: null };
    }
    const o = K.play(pos, b5, i0, fillBy, ctx.minutes);
    if (!o.filled) return null;
    return { filledAt: o.filledAt, exitAt: o.exitAt || null, R: o.exit ? o.R : null };
  }

  // the trades of one side of a sweep: kind "rev" against the swept side, "cont" with it
  function trades(ctx, row, kind, sw, kz, lv) {
    const b5 = ctx.b5, side = kind === "rev" ? -sw.side : sw.side, iEnd = at(b5, kz.end), fillFrom = kz.start + FIRST, fillBy = kz.end - LAST;
    const f5 = ctx.f5;
    // the confirming 5m candle: the first internal CHoCH or BOS the trade's way from the touch (continuation: its candle closes
    // beyond the swept level)
    let c = -1;
    for (let i = sw.i; i < iEnd; i++) {
      const x = f5.internal[i];
      if (!x || !x.event || x.dir !== side) continue;
      if (kind === "cont" && !(sw.side === 1 ? b5[i].close > lv : b5[i].close < lv)) continue;
      c = i; break;
    }
    if (c < 0) return null;
    const orderAt = b5[c].time + M5;
    // the leg: from the extreme against the trade (the sweep's, the pullback's) to the confirming candle's far end
    let ext = side === 1 ? Infinity : -Infinity;
    for (let i = sw.i; i <= c; i++) { const v = side === 1 ? b5[i].low : b5[i].high; if (side === 1 ? v < ext : v > ext) ext = v; }
    const end = side === 1 ? b5[c].high : b5[c].low, stop = ext - side * ext * BUF;
    const out = { kind, side, confirmAt: orderAt, bars: Math.round((b5[c].time - sw.t) / M5) + 1, choch: !!f5.internal[c].isChoch, ext, res: {} };
    const entries = {};
    if (orderAt >= fillFrom && orderAt <= fillBy) entries.E1 = { entry: b5[c].close, from: orderAt, market: true };
    const mid = (ext + end) / 2;
    entries.E2 = { entry: mid - side * mid * BUF, from: orderAt };
    const t0 = b5[sw.i].time, t1 = b5[c].time;
    const g = ctx.fvg.find((z) => z.dir === side && z.tImpulse >= t0 && z.tImpulse <= t1);
    if (g) entries.E3 = { entry: side === 1 ? g.hi : g.lo, from: Math.max(orderAt, g.knownAt) };
    const ob = ctx.ob.find((z) => z.dir === side && b5[z.impulseIdx].time >= t0 && b5[z.impulseIdx].time <= t1);
    if (ob) entries.E4 = { entry: side === 1 ? ob.hi : ob.lo, from: Math.max(orderAt, ob.formedTime) };
    // the level targets, just before the level
    const lvT = {};
    // D183 (B10): the opposite side is a target only while untouched since the reference ended
    if (kind === "rev") {
      const p = side === 1 ? row.H : row.L;
      let used = false;
      for (let i = at(b5, row.refEnd); i < at(b5, orderAt) && !used; i++) used = side === 1 ? b5[i].high >= p : b5[i].low <= p;
      if (!used) lvT.opp = p;
    }
    const pdO = pdAt(ctx, orderAt);
    if (pdO) lvT.pd = side === 1 ? pdO.high : pdO.low;
    const k4 = closedBy(ctx.f4h, orderAt);
    if (k4 >= 0) lvT.p4 = side === 1 ? ctx.f4h.bars[k4].high : ctx.f4h.bars[k4].low;
    for (const [e, x] of Object.entries(entries)) {
      const risk = side * (x.entry - stop);
      if (!(risk > 0)) continue;
      if (!x.market && side * (b5[c].close - x.entry) < 0) continue; // a limit on the far side of price would be a market order
      for (const tg of TARGETS) {
        let target;
        if (tg[0] === "R") target = x.entry + side * +tg.slice(1) * risk;
        else {
          const p = lvT[tg];
          if (p == null) continue;
          target = p - side * p * BUF;
          if (side * (target - x.entry) < MIN_LEVEL_R * risk) continue; // under 1.5R: no trade (trading rules)
        }
        const from = Math.max(x.from, fillFrom);
        if (from > fillBy) continue;
        const o = play(ctx, { side, entry: x.entry, stop, target }, from, fillBy, x.market);
        if (o) out.res[`${e}|${tg}`] = [o.R == null ? null : +o.R.toFixed(4), o.filledAt, o.exitAt, +x.entry.toPrecision(10), +stop.toPrecision(10), +target.toPrecision(10)];
      }
    }
    return out;
  }

  // the first 5m candle of [i0, i1) reaching hi (1) or lo (-1), with which first
  function firstReach(ctx, i0, i1, hi, lo) {
    const b5 = ctx.b5;
    for (let i = i0; i < i1; i++) {
      const h = b5[i].high >= hi, l = b5[i].low <= lo;
      if (h && l) { const f = firstOfBoth(ctx, b5[i].time, hi, lo); return { i, t: b5[i].time, side: f, both: true }; }
      if (h) return { i, t: b5[i].time, side: 1 };
      if (l) return { i, t: b5[i].time, side: -1 };
    }
    return null;
  }

  // the state of a frame known at t: swing bias, internal state, EMA state of the last closed candle
  function stateOf(f, t) { const k = closedBy(f, t); return k >= 0 ? { swing: f.swing[k].bias, internal: f.internal[k].state, ema: f.ema[k].state } : { swing: 0, internal: 0, ema: 0 }; }
  // the first event a frame closes the trade's way after t, before tEnd: minutes after t, or null
  function firstEvent(f, t, tEnd, dir, swing) {
    for (let k = Math.max(0, closedBy(f, t) + 1); k < f.bars.length && f.bars[k].time + f.ms <= tEnd; k++) {
      if (swing ? f.swing[k].bias === dir && (k === 0 || f.swing[k - 1].bias !== dir) : f.internal[k].event && f.internal[k].dir === dir) return { min: Math.round((f.bars[k].time + f.ms - t) / MIN), choch: swing ? true : !!f.internal[k].isChoch };
    }
    return null;
  }

  // opts.trades false: the row without the D137 trades (the second round, D139, makes its own)
  function label(ctx, d, pair, shadow = null, opts = {}) {
    const kz = d[pair.kz], ref = d[pair.ref], b5 = ctx.b5;
    if (!kz || !ref || ref.end > kz.start) return null;
    const i0 = at(b5, kz.start), i1 = at(b5, kz.end);
    // a 5m candle Kraken does not have is five minutes without a trade (price did not move, TradingView leaves it out too): the
    // killzone counts when it traded in at least six candles (JTO has 40 percent of its candles, CRV 59). D179: a rule for a whole
    // window; one still running (its end past the last candle, read live) has its row from its first closed candle, else nothing
    // set up in its first 30 minutes (the trader, 2026-10-24: "the system did not show them forming")
    const lastBar = b5[b5.length - 1], running = !!lastBar && i1 >= b5.length && lastBar.time + 5 * 60000 < kz.end;
    if (i1 - i0 < (running ? 1 : 6)) return null;
    // A: the gap from the reference session's end to the open: a side touched in it is taken (the ledger's state at the open)
    const tk = (p, high) => { const x = ctx.touch("5m", p, high, ref.end); return x != null && x < kz.start; };
    const hiTaken = tk(ref.high, true), loTaken = tk(ref.low, false);
    const before = hiTaken && loTaken ? "both" : hiTaken ? "high" : loTaken ? "low" : "neither";
    // D183 (B1, the trader's rules 1 and 5, research/autopsy/00_rules.md Levels): a side taken in the gap is dead for the window.
    // The levels are the reference's own; the window can take only a side still alive at its open (a dead side is never reached:
    // its price is out of reach in firstReach). Before D183 a taken side was replaced by the gap's extreme under the reference's name.
    const H = ref.high, L = ref.low, hiReach = hiTaken ? Infinity : H, loReach = loTaken ? -Infinity : L;
    const open = b5[i0].open, lastClose = b5[i1 - 1].close;
    // the previous UTC day and the previous 4H candle at the open
    const pd = ctx.dayHL.find((q) => q.day === kz.start - (kz.start % DAY) - DAY);
    const row = {
      day: d.day, pair: pair.key, kz: pair.kz, start: kz.start, before, refHigh: ref.high, refLow: ref.low, refEnd: ref.end, H, L, open, close: lastClose,
      weekday: new Date(d.day * DAY).getUTCDay(), pdh: pd ? pd.high : null, pdl: pd ? pd.low : null,
    };
    // C at the open
    const c1d = stateOf(ctx.f1d, kz.start), c4h = stateOf(ctx.f4h, kz.start), c1h = stateOf(ctx.f1h, kz.start), c15 = stateOf(ctx.f15, kz.start), c5 = stateOf(ctx.f5, kz.start);
    Object.assign(row, { d1Swing: c1d.swing, h4Swing: c4h.swing, h1Int: c1h.internal, m15Int: c15.internal, ema15: c15.ema, ema5: c5.ema });
    // B: the first side the killzone reaches, then the other, and the close
    const first = firstReach(ctx, i0, i1, hiReach, loReach);
    if (!first || first.side == null) { row.during = first ? "both" : "nothing"; row.first = 0; }
    else {
      const other = first.side === 1 ? L : H;
      let both = !!first.both;
      for (let i = first.i + (first.both ? 1 : 0); i < i1 && !both; i++) if (first.side === 1 ? b5[i].low <= other : b5[i].high >= other) both = true;
      row.first = first.side;
      row.during = both ? "both" : (first.side === 1 ? lastClose > H : lastClose < L) ? "continuation" : "reversal";
      row.touchAt = first.t;
      // the sweep, its confirmations and levels, its trades
      const sw = { i: first.i, t: first.t, side: first.side }, lv = first.side === 1 ? H : L, rev = -first.side;
      Object.assign(row, sweepFacts(ctx, row, sw, kz, lv));
      row.c5int = firstEvent(ctx.f5, sw.t, kz.end, rev, false);
      row.c15int = firstEvent(ctx.f15, sw.t, kz.end, rev, false);
      row.c5swing = firstEvent(ctx.f5, sw.t, kz.end, rev, true);
      row.trades = {};
      if (opts.trades !== false) for (const kind of KINDS) { const x = trades(ctx, row, kind, sw, kz, lv); if (x) row.trades[kind] = x; }
      row.sw = { i: sw.i, t: sw.t, side: sw.side, lv };
    }
    // after the close: the next hour, and the killzone's high or low within two hours
    const a60 = at(b5, kz.end + HOUR) - 1, kzDir = Math.sign(lastClose - open);
    row.after60 = a60 >= i1 ? (Math.sign(b5[a60].close - lastClose) === kzDir ? "kept" : "turned") : null;
    let kh = -Infinity, kl = Infinity;
    for (let i = i0; i < i1; i++) { kh = Math.max(kh, b5[i].high); kl = Math.min(kl, b5[i].low); }
    row.kzHigh = kh; row.kzLow = kl;
    const a2 = at(b5, kz.end + 2 * HOUR);
    row.afterHigh = false; row.afterLow = false;
    for (let i = i1; i < a2; i++) { if (b5[i].high > kh) row.afterHigh = true; if (b5[i].low < kl) row.afterLow = true; }
    if (shadow) Object.assign(row, shadowOf(ctx, kz, shadow.up, shadow.down));
    return row;
  }

  // the sweep's levels and outcome: PDH or PDL, the previous 4H high or low and equal highs or lows taken by the sweep (from the
  // touch to the first 5m close back inside, or the killzone's end), the opposite side and the previous day's levels reached by
  // the session's and the day's end, the most for and against from the sweep, which session made the day's high and low
  function sweepFacts(ctx, row, sw, kz, lv) {
    const b5 = ctx.b5, i1 = at(b5, kz.end), high = sw.side === 1, o = {};
    let back = -1, ext = high ? -Infinity : Infinity;
    for (let i = sw.i; i < i1; i++) {
      ext = high ? Math.max(ext, b5[i].high) : Math.min(ext, b5[i].low);
      if (high ? b5[i].close < lv : b5[i].close > lv) { back = i; break; }
    }
    const tEnd = back >= 0 ? b5[back].time + M5 : kz.end;
    o.backAt = back >= 0 ? tEnd : null;
    o.sweepExt = ext;
    // the previous day's level on the swept side: untaken from its day's end to the touch, taken by the sweep
    const pdT = pdAt(ctx, sw.t), p = pdT ? (high ? pdT.high : pdT.low) : null;
    if (p != null) {
      const x = ctx.touch("5m", p, high, sw.t - (sw.t % DAY)), untaken = x == null || x >= sw.t; // D183: the ledger's state at the take
      o.takesPD = untaken && (high ? ext >= p : ext <= p);
    }
    const k4 = closedBy(ctx.f4h, sw.t);
    if (k4 >= 0) {
      const p4 = high ? ctx.f4h.bars[k4].high : ctx.f4h.bars[k4].low;
      const x = ctx.touch("4h", p4, high, ctx.f4h.bars[k4].time + ctx.f4h.ms), untaken = x == null || x >= sw.t; // D183: the ledger
      o.takesP4 = untaken && (high ? ext >= p4 : ext <= p4);
    }
    o.takesEq = ctx.eq.some((e) => e.high === high && e.knownAt <= sw.t && e.takenAt != null && e.takenAt >= sw.t && e.takenAt < tEnd);
    // the outcome to the day's end (the next Asia's start)
    const dayEnd = row.day * DAY + 20 * HOUR + M.nyOffsetHours(kz.start) * HOUR; // 20:00 New York of the day's date
    const j0 = sw.i, jK = i1, jD = at(b5, dayEnd), opp = high ? row.L : row.H;
    const reach = (from, to, p, up) => { for (let i = from; i < to; i++) if (up ? b5[i].high >= p : b5[i].low <= p) return true; return false; };
    o.oppKz = reach(j0, jK, opp, !high);
    o.oppDay = reach(j0, jD, opp, !high);
    if (row.pdh != null) { o.pdhDay = reach(j0, jD, row.pdh, true); o.pdlDay = reach(j0, jD, row.pdl, false); }
    // the most for (against the sweep) and against (beyond its extreme) from the touch to the day's end, percent and R
    let fav = 0, adv = 0;
    for (let i = j0; i < jD; i++) { fav = Math.max(fav, high ? lv - b5[i].low : b5[i].high - lv); adv = Math.max(adv, high ? b5[i].high - lv : lv - b5[i].low); }
    o.favPct = +(100 * fav / lv).toFixed(4); o.advPct = +(100 * adv / lv).toFixed(4);
    if (back >= 0) {
      const r = Math.abs(b5[back].close - (ext + (high ? 1 : -1) * ext * BUF));
      if (r > 0) { o.favR = +((Math.abs(b5[back].close - lv) + fav) / r).toFixed(3); o.advR = +((adv - Math.abs(ext - lv)) / r + 1).toFixed(3); }
    }
    return o;
  }

  // the random baseline (D137): the same killzone against a range at distances drawn from another day of the same coin and pair,
  // up and down as fractions of the open, labelled as the real range is
  function shadowOf(ctx, kz, up, down) {
    const b5 = ctx.b5, i0 = at(b5, kz.start), i1 = at(b5, kz.end);
    if (i1 <= i0) return null;
    const open = b5[i0].open, lastClose = b5[i1 - 1].close, sH = open * (1 + up), sL = open * (1 - down), s = firstReach(ctx, i0, i1, sH, sL);
    const o = { shadowUp: up, shadowDown: down };
    if (!s || s.side == null) { o.shadow = s ? "both" : "nothing"; o.shadowFirst = 0; return o; }
    let both = !!s.both;
    for (let i = s.i + (s.both ? 1 : 0); i < i1 && !both; i++) if (s.side === 1 ? b5[i].low <= sL : b5[i].high >= sH) both = true;
    o.shadowFirst = s.side;
    o.shadow = both ? "both" : (s.side === 1 ? lastClose > sH : lastClose < sL) ? "continuation" : "reversal";
    return o;
  }

  // which session made the day's high and low (the day from Asia's start to the next Asia's start)
  function dayExtremes(ctx, d) {
    const b5 = ctx.b5, s = d.Asia ? d.Asia.start : null;
    if (s == null) return null;
    const i0 = at(b5, s), i1 = at(b5, s + DAY);
    let hi = -Infinity, lo = Infinity, hAt = null, lAt = null;
    for (let i = i0; i < i1; i++) { if (b5[i].high > hi) { hi = b5[i].high; hAt = b5[i].time; } if (b5[i].low < lo) { lo = b5[i].low; lAt = b5[i].time; } }
    const who = (t) => { for (const k of ["Asia", "London", "NYAM", "NYLunch", "NYPM"]) { const x = d[k]; if (x && t >= x.start && t < x.end) return k; } return "outside"; };
    return { highBy: hAt == null ? null : who(hAt), lowBy: lAt == null ? null : who(lAt) };
  }

  return { PAIRS, ENTRIES, TARGETS, KINDS, prepare, days, label, shadowOf, dayExtremes, tradingDay, play, frame, stateOf, firstEvent, closedBy, firstReach, pdAt, BUF };
});
