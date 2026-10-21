// The session edge program, second round (D139): the rows of the first round (session-edge.js) for the killzones and the windows
// outside them, with the zones of 15m, 1H and 4H (the trader's FVG, the order block as the demand and supply zone, the S/R channels
// as they stood), volume, the 15m confirmation, stops and targets on real levels and the 36 hour close. Everything a trade reads is
// known when its order is set (tests/session-edge2.test.js cuts the candles there). Pure: candles in, rows out.
//
//   prepare(bars, minutes)      -> the context: session-edge's, the windows outside the killzones, the zones, volume, the 1H ATR
//   days(ctx)                   -> the trading days with their sessions and the outside windows
//   label(ctx, day, pair)       -> one row: session-edge's labels, the features and the trades of both kinds
//   PAIRS, OUTSIDE, KEYS        -> the pairs (the killzones' and the outside windows'), the outside windows, the trade keys
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./session-edge.js"), require("./killzone-setups.js"), require("./fvg.js"), require("./order-blocks.js"), require("./sr-channels.js"), require("./liquidity-swings.js"));
  else root.NexusSessionEdge2 = factory(root.NexusSessionEdge, root.NexusKillzones, root.NexusFvg, root.NexusOrderBlocks, root.NexusSR, root.NexusLiquidity);
})(typeof self !== "undefined" ? self : this, function (E, K, F, OB, SR, LQ) {
  // D160: no time exit (the trading rules): a trade runs to its stop or its target. NEXUS_CAP_HOURS=36 gives the first record back.
  const MIN = 60000, M5 = 5 * MIN, HOUR = 60 * MIN, DAY = 24 * HOUR, BUF = E.BUF, CAP = (typeof process !== "undefined" && Number(process.env && process.env.NEXUS_CAP_HOURS) > 0 ? Number(process.env.NEXUS_CAP_HOURS) : Infinity) * HOUR;
  const at = K.at;
  // the windows outside the killzones, New York clock, each read against the two sessions before it
  const OUTSIDE = [
    { key: "Out1", name: "after London", after: "London", from: 5 * 60, to: 9 * 60 + 30 },
    { key: "Out2", name: "between New York AM and PM", after: "NYAM", from: 11 * 60, to: 13 * 60 + 30 },
    { key: "Out3", name: "after New York PM", after: "NYPM", from: 16 * 60, to: 20 * 60 },
  ];
  const PAIRS = E.PAIRS.concat([
    { key: "Out1|London", kz: "Out1", ref: "London" }, { key: "Out1|Asia", kz: "Out1", ref: "Asia" },
    { key: "Out2|NYAM", kz: "Out2", ref: "NYAM" }, { key: "Out2|London", kz: "Out2", ref: "London" },
    { key: "Out3|NYPM", kz: "Out3", ref: "NYPM" }, { key: "Out3|NYAM", kz: "Out3", ref: "NYAM" },
  ]);
  const CONF = ["c5", "c15"], ENTRY = ["close", "mid"], STOP = ["sweep", "zone", "swing"], TARGET = ["level", "R1.5", "R2"];
  const KEYS = [];
  for (const c of CONF) for (const e of ENTRY) for (const s of STOP) for (const t of TARGET) KEYS.push(`${c}|${e}|${s}|${t}`);
  const TF = { "15m": 15 * MIN, "1h": HOUR, "4h": 4 * HOUR };
  const LOOK = { "15m": 30 * DAY, "1h": 120 * DAY, "4h": 400 * DAY }; // how far back a zone is read
  const SWING_LOOK = 40 * DAY; // D172: how far back the 15m swing a stop is placed past is looked for

  function zonesOf(bars, tf) {
    const ms = TF[tf], out = [];
    for (const z of F.fvgs(bars, ms)) out.push({ tf, kind: "fvg", dir: z.dir, lo: z.lo, hi: z.hi, knownAt: z.knownAt, endAt: z.closedThroughAt });
    for (const z of OB.annotate(OB.findOrderBlocks(bars, ms), bars, ms)) out.push({ tf, kind: "ob", dir: z.dir, lo: z.lo, hi: z.hi, knownAt: z.formedTime, endAt: z.closedThroughTime });
    return out.sort((a, z) => a.knownAt - z.knownAt);
  }
  // relative volume: each candle's volume against the mean of the 20 before it
  function relVol(bars) {
    const out = new Array(bars.length).fill(null);
    let s = 0;
    for (let i = 0; i < bars.length; i++) {
      if (i >= 20) { const m = s / 20; out[i] = m > 0 ? (bars[i].volume || 0) / m : null; s -= bars[i - 20].volume || 0; }
      s += bars[i].volume || 0;
    }
    return out;
  }
  function atrOf(bars) {
    const out = new Array(bars.length).fill(null); let a = null;
    for (let i = 1; i < bars.length; i++) { const tr = Math.max(bars[i].high - bars[i].low, Math.abs(bars[i].high - bars[i - 1].close), Math.abs(bars[i].low - bars[i - 1].close)); a = a === null ? tr : (a * 13 + tr) / 14; if (i >= 14) out[i] = a; }
    return out;
  }

  function prepare(bars, minutes = null) {
    const ctx = E.prepare(bars, minutes);
    ctx.zones = {}; ctx.zoneT = {};
    for (const tf of Object.keys(TF)) { const b = tf === "15m" ? bars.b15 : tf === "1h" ? bars.b1h : bars.b4h; ctx.zones[tf] = zonesOf(b, tf); ctx.zoneT[tf] = ctx.zones[tf].map((z) => z.knownAt); }
    ctx.v5 = relVol(bars.b5); ctx.v15 = relVol(bars.b15); ctx.atr1h = atrOf(bars.b1h); ctx.srCache = new Map();
    if (bars.b1w && bars.b1w.length) ctx.f1w = E.frame(bars.b1w, 7 * DAY); // the Weekly swing, for the top down read
    return ctx;
  }

  function days(ctx) {
    const list = E.days(ctx);
    for (const d of list) {
      for (const w of OUTSIDE) {
        const a = d[w.after];
        if (!a) continue;
        const start = a.end, len = (w.to - w.from) * MIN;
        d[w.key] = { key: w.key, start, end: start + len };
      }
    }
    return list;
  }

  // the zones standing at t (known by t, not closed through by t) of one direction, on every timeframe
  function zonesAt(ctx, t, dir) {
    const out = [];
    for (const tf of Object.keys(TF)) {
      const list = ctx.zones[tf], from = lowerBound(ctx.zoneT[tf], t - LOOK[tf]), to = lowerBound(ctx.zoneT[tf], t + 1);
      for (let k = from; k < to; k++) { const z = list[k]; if (z.dir === dir && (z.endAt == null || z.endAt > t)) out.push(z); }
    }
    return out;
  }
  function lowerBound(arr, v) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; } return lo; }
  // the S/R channels of a timeframe as they stood at t: from the candles closed by t (the trader's pine on its loopback)
  function srAt(ctx, tf, t) {
    const f = tf === "15m" ? ctx.f15 : tf === "1h" ? ctx.f1h : ctx.f4h, k = E.closedBy(f, t);
    if (k < 40) return [];
    const key = tf + "|" + k;
    if (!ctx.srCache.has(key)) { if (ctx.srCache.size > 5000) ctx.srCache.clear(); ctx.srCache.set(key, SR.srChannels(f.bars.slice(Math.max(0, k - 330), k + 1)).map((c) => ({ tf, kind: "sr", lo: c.bottom, hi: c.top }))); }
    return ctx.srCache.get(key);
  }

  // the Liquidity Swings levels (the trader's LuxAlgo inputs) live on a timeframe at t, from the candles closed by t
  function liqAt(ctx, tf, t) {
    const f = tf === "15m" ? ctx.f15 : ctx.f1h, k = E.closedBy(f, t);
    if (k < 60) return [];
    const key = "lq|" + tf + "|" + k;
    if (!ctx.srCache.has(key)) { if (ctx.srCache.size > 5000) ctx.srCache.clear(); ctx.srCache.set(key, LQ.liquiditySwings(f.bars.slice(Math.max(0, k - 400), k + 1)).levels.filter((l) => l.live).map((l) => ({ y: l.y, high: l.high }))); }
    return ctx.srCache.get(key);
  }

  // a position from its order to its end: the fill (a market entry at `from`), then the stop or the target first, a candle reaching
  // both the stop (never closed by time, D160); a limit is cancelled when the target comes first or the window ends
  function simulate(ctx, pos, from, fillBy, market) {
    const b5 = ctx.b5, { side, entry, stop, target } = pos, risk = Math.abs(entry - stop);
    const reach = (b, p, up) => (up ? b.high >= p : b.low <= p);
    let i = at(b5, from), fillAt = null;
    if (market) fillAt = from;
    else {
      for (; i < b5.length; i++) {
        const b = b5[i];
        if (b.time >= fillBy) return null;
        const tHit = reach(b, target, side === 1), eHit = reach(b, entry, side === -1);
        if (tHit && !eHit) return null;
        if (tHit && eHit && ctx.minutes) {
          const m = ctx.minutes(b.time, b.time + M5), ti = m.findIndex((x) => reach(x, target, side === 1)), ei = m.findIndex((x) => reach(x, entry, side === -1));
          if (ti >= 0 && (ei < 0 || ti < ei)) return null;
        }
        if (eHit) { fillAt = b.time; break; }
      }
      if (fillAt == null) return null;
    }
    const cap = fillAt + CAP;
    for (; i < b5.length; i++) {
      const b = b5[i];
      if (b.time + M5 > cap) { const last = b5[Math.max(0, i - 1)]; return { R: (side * (last.close - entry)) / risk, filledAt: fillAt, exitAt: last.time + M5, exit: "time" }; }
      if (side === 1 ? b.low <= stop : b.high >= stop) return { R: -1, filledAt: fillAt, exitAt: b.time, exit: "stop" };
      if (side === 1 ? b.high >= target : b.low <= target) return { R: Math.abs(target - entry) / risk, filledAt: fillAt, exitAt: b.time, exit: "target" };
    }
    return { R: null, filledAt: fillAt, exitAt: null, exit: null };
  }

  // the level ladder the trade's way from a price at t: the opposite side of the range, the standing session highs and lows, the
  // previous day's and previous 4H's, equal highs and lows, the near edge of a zone the other way, an S/R channel's edge, the
  // 15m swing points; each untaken at t
  function ladder(ctx, row, t, side, from) {
    const b5 = ctx.b5, out = [], j = at(b5, t), beyond = (p) => side * (p - from) > 0;
    const untaken = (p, since) => { for (let i = at(b5, since); i < j; i++) if (side === 1 ? b5[i].high > p : b5[i].low < p) return false; return true; };
    if (row.kind === "rev") out.push(side === 1 ? row.H : row.L);
    for (const x of ctx.boxes) if (x.end <= t && x.end > t - 30 * HOUR) { const p = side === 1 ? x.high : x.low; if (beyond(p) && untaken(p, x.end)) out.push(p); }
    if (row.pdh != null) { const p = side === 1 ? row.pdh : row.pdl; if (beyond(p) && untaken(p, t - (t % DAY))) out.push(p); }
    const k4 = E.closedBy(ctx.f4h, t);
    if (k4 >= 0) { const p = side === 1 ? ctx.f4h.bars[k4].high : ctx.f4h.bars[k4].low; if (beyond(p) && untaken(p, ctx.f4h.bars[k4].time + 4 * HOUR)) out.push(p); }
    for (const e of ctx.eq) if (e.high === (side === 1) && e.knownAt <= t && (e.takenAt == null || e.takenAt > t) && beyond(e.level)) out.push(e.level);
    for (const z of zonesAt(ctx, t, -side)) { const p = side === 1 ? z.lo : z.hi; if (beyond(p)) out.push(p); }
    for (const tf of ["15m", "1h", "4h"]) for (const c of srAt(ctx, tf, t)) { const p = side === 1 ? c.lo : c.hi; if (beyond(p)) out.push(p); }
    const f = ctx.f15, k = E.closedBy(f, t);
    for (const lab of f.swing.labels) if (lab.confirmedAt <= k && (side === 1 ? /^(HH|LH|High)$/.test(lab.text) : /^(HL|LL|Low)$/.test(lab.text)) && beyond(lab.price) && untaken(lab.price, f.bars[lab.confirmedAt].time + f.ms)) out.push(lab.price);
    return out.sort((a, z) => side * (a - z));
  }

  // the trades and features of one kind of a row ("rev" against the swept side, "cont" with it)
  // full: keep the position too (the Found list), not only R and the minutes
  function kindOf(ctx, row, kind, kz, full = false) {
    const b5 = ctx.b5, sw = row.sw, side = kind === "rev" ? -sw.side : sw.side, lv = sw.lv;
    const fillFrom = kz.start + 30 * MIN, fillBy = kz.end - 10 * MIN, iEnd = at(b5, kz.end), x = { kind, side, f: {}, res: {} };
    const beyondLv = (close) => (sw.side === 1 ? close > lv : close < lv);
    // the confirmations: 5m and 15m, the first closed internal CHoCH or BOS the trade's way after the touch, inside the window
    const confs = {};
    for (let i = sw.i; i < iEnd; i++) { const s = ctx.f5.internal[i]; if (s && s.event && s.dir === side && (kind === "rev" || beyondLv(b5[i].close))) { confs.c5 = { T: b5[i].time + M5, close: b5[i].close, end: side === 1 ? b5[i].high : b5[i].low, choch: !!s.isChoch, i }; break; } }
    const f15 = ctx.f15;
    for (let k = Math.max(0, E.closedBy(f15, sw.t)); k < f15.bars.length && f15.bars[k].time + f15.ms <= kz.end; k++) {
      const b = f15.bars[k], s = f15.internal[k];
      if (b.time + f15.ms <= sw.t) continue;
      if (s && s.event && s.dir === side && (kind === "rev" || beyondLv(b.close))) { confs.c15 = { T: b.time + f15.ms, close: b.close, end: side === 1 ? b.high : b.low, choch: !!s.isChoch }; break; }
    }
    if (!confs.c5 && !confs.c15) return null;
    // the features, read at each confirmation (the trade's own: a 15m entry reads the 15m candle, the audit of 2026-10-17 found the
    // first confirmation's change of character given to the other timeframe's trade), each known when that order is set
    x.at = Math.min(...Object.values(confs).map((c) => c.T));
    x.T = {}; x.f = {};
    const touchI = sw.i, touchB = b5[sw.i];
    const k1h = E.closedBy(ctx.f1h, sw.t), atr = k1h >= 0 ? ctx.atr1h[k1h] : null;
    const pdMid = row.pdh != null ? (row.pdh + row.pdl) / 2 : null;
    const legVol = (a, z) => { let s = 0, n = 0; for (let i = a; i <= z && i < b5.length; i++) { s += b5[i].volume || 0; n++; } return n ? s / n : 0; };
    const dayNY = new Date(kz.start - K.nyMin(kz.start) * MIN + 4 * HOUR).getUTCDay(), weekend = dayNY === 0 || dayNY === 6;
    // the higher timeframes' levels at the take: the previous day's, the previous 4H's and the previous week's high and low
    const k4t = E.closedBy(ctx.f4h, sw.t), p4 = k4t >= 0 ? ctx.f4h.bars[k4t] : null;
    const kwt = ctx.f1w ? E.closedBy(ctx.f1w, sw.t) : -1, pw = kwt >= 0 ? ctx.f1w.bars[kwt] : null;
    const nearLv = (p) => p != null && Math.abs(p - lv) <= lv * 0.001;
    const htfLevel = nearLv(row.pdh) || nearLv(row.pdl) || (!!p4 && (nearLv(p4.high) || nearLv(p4.low))) || (!!pw && (nearLv(pw.high) || nearLv(pw.low)));
    const liqLevel = ["15m", "1h"].some((tfn) => liqAt(ctx, tfn, sw.t).some((l) => Math.abs(l.y - lv) <= lv * 0.001));
    const tightRef = atr != null && row.H - row.L < atr;
    const lateTake = sw.t >= kz.start + 30 * MIN;
    const rejected = kind === "rev" ? (sw.side === 1 ? touchB.close < lv : touchB.close > lv) : (sw.side === 1 ? touchB.close > lv : touchB.close < lv);
    for (const [cName, c] of Object.entries(confs)) {
      const T0 = c.T;
      x.T[cName] = T0;
      let ext = side === 1 ? Infinity : -Infinity, extI = sw.i;
      for (let i = sw.i; i < at(b5, T0); i++) { const v = side === 1 ? b5[i].low : b5[i].high; if (side === 1 ? v < ext : v > ext) { ext = v; extI = i; } }
      const zones = zonesAt(ctx, sw.t, side).filter((z) => z.lo <= ext && ext <= z.hi), sr = ["15m", "1h", "4h"].flatMap((tf) => srAt(ctx, tf, sw.t)).filter((z) => z.lo <= ext && ext <= z.hi);
      const st = (fr) => E.stateOf(fr, T0), d1 = st(ctx.f1d), h4 = st(ctx.f4h), h1 = st(ctx.f1h), m15 = st(ctx.f15), w1 = ctx.f1w ? st(ctx.f1w) : { swing: 0, internal: 0 };
      const confI = at(b5, T0) - 1;
      const f = (x.f[cName] = {});
      // D170: the sweep's extreme up to the order (the trade's stop is placed past it): the risk with the sweep stop is read
      // from it, never from row.sweepExt, which runs on to the first close back inside and can take in candles after the order
      f.ext = ext;
      f.zone = zones.length > 0 || sr.length > 0;
      f.zoneHTF = zones.some((z) => z.tf !== "15m") || sr.some((z) => z.tf !== "15m");
      f.zoneFvg = zones.some((z) => z.kind === "fvg");
      f.zoneOb = zones.some((z) => z.kind === "ob");
      f.zoneSr = sr.length > 0;
      f.premium = pdMid != null && side * (pdMid - c.close) > 0; // a sell above the previous day's middle, a buy under it
      f.trendWith = d1.swing === side && h4.swing === side;
      f.trendAgainst = d1.swing === -side && h4.swing === -side;
      f.topDown = w1.swing === side && d1.swing === side && h4.swing === side;
      f.topDownAgainst = w1.swing === -side && d1.swing === -side && h4.swing === -side;
      f.d1IntWith = d1.internal === side;
      f.h4IntWith = h4.internal === side;
      f.h1With = h1.swing === side;
      f.m15With = m15.internal === side;
      f.volTake = (ctx.v5[touchI] || 0) >= 1.5;
      f.volConf = cName === "c5" ? (ctx.v5[c.i] || 0) >= 1.5 : (ctx.v15[E.closedBy(ctx.f15, T0)] || 0) >= 1.5;
      f.volLeg = extI < confI && legVol(extI + 1, confI) > legVol(touchI, extI); // the move off the extreme on more volume than the sweep into it
      f.shallow = atr != null && Math.abs(ext - lv) < 0.25 * atr;
      f.quick = T0 - sw.t <= 3 * M5; // confirmed within three 5m candles of the touch (the touch candle's close is the first)
      f.disp = ctx.fvg.some((z) => z.dir === side && z.tImpulse > b5[extI].time && z.knownAt <= T0); // a 5m FVG in the move off the extreme
      f.choch = !!c.choch;
      f.weekend = weekend;
      // the levels the sweep took count once it closed back inside by the order (D137 phase 3: known at the order)
      const back = row.backAt != null && row.backAt <= T0;
      f.takesPD = back && !!row.takesPD; f.takesP4 = back && !!row.takesP4; f.takesEq = back && !!row.takesEq;
      f.rejected = rejected; f.lateTake = lateTake; f.firstHalf = T0 <= kz.start + (kz.end - kz.start) / 2;
      f.htfLevel = htfLevel; f.liqLevel = liqLevel; f.tightRef = tightRef;
      f.refReversed = row.refDuring === "reversal"; f.refContinued = row.refDuring === "continuation"; f.refNothing = row.refDuring === "nothing";
      // a clear path: no level the trade's way nearer than 1.5 times the risk to a stop past the sweep (the target has room)
      const riskSweep = side * (c.close - (ext - side * ext * BUF));
      c.lad = ladder(ctx, { ...row, kind }, T0, side, c.close);
      f.clearPath = riskSweep > 0 && (c.lad.length === 0 || side * (c.lad[0] - c.close) >= 1.5 * riskSweep);
    }
    // the trades
    for (const [cName, c] of Object.entries(confs)) {
      let e2 = side === 1 ? Infinity : -Infinity;
      for (let i = sw.i; i < at(b5, c.T); i++) { const v = side === 1 ? b5[i].low : b5[i].high; if (side === 1 ? v < e2 : v > e2) e2 = v; }
      const stops = { sweep: e2 - side * e2 * BUF };
      const zz = zonesAt(ctx, sw.t, side).concat(["15m", "1h", "4h"].flatMap((tf) => srAt(ctx, tf, sw.t))).filter((z) => z.lo <= e2 && e2 <= z.hi);
      if (zz.length) { const far = side === 1 ? Math.min(...zz.map((z) => z.lo)) : Math.max(...zz.map((z) => z.hi)); stops.zone = far - side * far * BUF; }
      // D172: the 15m swing is looked for in the last SWING_LOOK only. Unbounded, the answer hung on how many candles were loaded:
      // the live detector (70 days) missed DOGE's L180 of 2026-09-21, whose swing high was 113 days old, and the research's half
      // year segments reached between 40 and 223 days back. Every caller loads at least 40 days of 15m, so all read the same.
      const k15 = E.closedBy(f15, c.T), sl = [...f15.swing.labels].reverse().find((l) => l.confirmedAt <= k15 && f15.bars[l.idx] && f15.bars[l.idx].time >= c.T - SWING_LOOK && (side === 1 ? /^(HL|LL|Low)$/.test(l.text) && l.price < e2 : /^(HH|LH|High)$/.test(l.text) && l.price > e2));
      if (sl) stops.swing = sl.price - side * sl.price * BUF;
      const mid = (e2 + c.end) / 2, entries = { mid: { entry: mid - side * mid * BUF, market: false } };
      if (c.T >= fillFrom && c.T <= fillBy) entries.close = { entry: c.close, market: true };
      const lad = c.lad || ladder(ctx, { ...row, kind }, c.T, side, c.close);
      for (const [eName, en] of Object.entries(entries)) {
        if (!en.market && side * (c.close - en.entry) < 0) continue;
        for (const [sName, stop] of Object.entries(stops)) {
          const risk = side * (en.entry - stop);
          if (!(risk > 0) || risk / en.entry > 0.03) continue; // a stop beyond 3 percent is no day trade
          for (const tName of TARGET) {
            let target;
            if (tName === "level") { const p = lad.find((q) => side * (q - side * q * BUF - en.entry) >= 1.5 * risk); if (p == null) continue; target = p - side * p * BUF; }
            else target = en.entry + side * +tName.slice(1) * risk;
            const from = Math.max(c.T, fillFrom);
            if (from > fillBy) continue;
            const o = simulate(ctx, { side, entry: en.entry, stop, target }, from, fillBy, en.market);
            if (o) x.res[`${cName}|${eName}|${sName}|${tName}`] = [o.R == null ? null : +o.R.toFixed(3), Math.round((o.filledAt - kz.start) / MIN), o.exitAt == null ? null : Math.round((o.exitAt - kz.start) / MIN)].concat(full ? [en.entry, stop, target, c.T, o.exit, o.filledAt, o.exitAt] : []);
          }
        }
      }
    }
    return x;
  }

  const REF_PAIR = { London: "London|Asia", NYAM: "NYAM|London", NYPM: "NYPM|NYAM" };
  // the row of a window and its reference, with what the reference session did against its own reference (London on Asia when
  // New York AM reads London), closed before this window opens; one reading for the study (label) and for Found (position)
  function rowOf(ctx, d, pair) {
    const row = E.label(ctx, d, pair, null, { trades: false });
    if (!row) return null;
    delete row.trades;
    const rp = REF_PAIR[pair.ref] && E.PAIRS.find((q) => q.key === REF_PAIR[pair.ref]);
    const rr = rp ? E.label(ctx, d, rp, null, { trades: false }) : null;
    row.refDuring = rr ? rr.during : null;
    return row;
  }
  function label(ctx, d, pair) {
    const row = rowOf(ctx, d, pair);
    if (!row) return null;
    if (!row.sw) return row;
    const kz = d[pair.kz];
    row.k = {};
    for (const kind of ["rev", "cont"]) { const x = kindOf(ctx, row, kind, kz); if (x) row.k[kind] = x; }
    delete row.sw;
    return row;
  }

  // the position of a trade again, for the Found list (the rows keep only R and the minutes): [R, fill, exit minutes, entry, stop,
  // target, order time, exit kind, filled at, exit at], with the row and the features
  function position(ctx, d, pair, kind, key) {
    const row = rowOf(ctx, d, pair);
    if (!row || !row.sw) return null;
    const x = kindOf(ctx, row, kind, d[pair.kz], true);
    return x && x.res[key] ? { row, f: x.f, side: x.side, res: x.res[key] } : null;
  }

  // a feature of a trade, by its key (the confirmation the trade entered on)
  const feature = (x, name, key) => { const f = (x.f && x.f[String(key).split("|")[0]]) || {}; return name[0] === "!" ? !f[name.slice(1)] : !!f[name]; };
  return { PAIRS, OUTSIDE, KEYS, CONF, ENTRY, STOP, TARGET, prepare, days, label, simulate, ladder, zonesAt, srAt, position, feature };
});
