// The shared candidate builder (schema "nexus-observation/1"). Pure: the Forward Testing recorder, the browser, the backtest
// runner and the research matrix all call this file, so what is researched is exactly what is detected.
//
// events(ctx, opts)  every closed 5m and 15m CHoCH / BOS inside London, NY AM and NY PM (never Asia, never NY Lunch), each with
//                    a causal snapshot: everything in it was known at confirmedAt (the close of the trigger candle).
//   before   the killzone clock, the gap into it, the preceding killzone's behaviour and range, Asia, the previous NY PM, the
//            previous Daily / 4H / Weekly high and low, each with the time it became known
//   during   the killzone so far (its high, low and which side it took first, all through confirmedAt), sweep / reclaim and
//            break / hold against every named level, and swing structure, internal structure, EMA state and the last
//            CHoCH / BOS on Weekly, Daily, 4H, 1H, 15m and 5m
//   regimes  named per timeframe: continuation, counter (retracement), sideways (4H or 1H efficiency ratio below 0.13)
//   stops    structural references: the break leg extreme, the killzone extreme so far, the last confirmed 15m swing
//   targets  every opposing structural reference beyond the entry: completed killzone / session ranges, previous Daily, 4H and
//            Weekly levels, and unmitigated confirmed 15m / 1H / 4H swing extremes
// Nothing here reads RSI, volume, equal highs / lows, fees, money, account size or any approval setting (tests enforce it).
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./killzone-compare.js"), require("./canonical.js"), require("./order-blocks.js"));
  else root.NexusCandidates = factory(root.NexusMarket, root.NexusKillzoneCompare, root.NexusCanonical, root.NexusOrderBlocks);
})(typeof self !== "undefined" ? self : this, function (E, K, C, OB) {
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY;
  const TF_MS = { m1: MIN, m5: 5 * MIN, m15: 15 * MIN, h1: HOUR, h4: 4 * HOUR, d: DAY, w: WEEK };
  const TF_NAME = { m1: "1m", m5: "5m", m15: "15m", h1: "1H", h4: "4H", d: "Daily", w: "Weekly" };
  const SESSIONS = ["London", "NYAM", "NYPM"];
  const KZ = { London: [2, 5], NYAM: [9.5, 11], NYPM: [13.5, 16] }; // New York clock hours, from market.js SESSION_WINDOWS
  const PIVOT = 10;     // swing pivot length on every timeframe (the trader's chart, nexus-overlay.js SETTINGS)
  const CB = 1;         // structure break sensitivity
  const WARMUP = 30;    // closed candles each timeframe needs before its reading counts
  const SIDEWAYS_ER = 0.13;
  const CONTEXT_TFS = ["w", "d", "h4", "h1", "m15", "m5"];
  const LEVEL_KEYS = ["prevKz", "twoBack", "asia", "nyPm", "pd", "p4h", "pw"];
  const MOVE_LEVELS = ["prevKz", "twoBack", "asia", "nyPm", "pd", "pw"]; // the previous 4H candle is recorded but does not decide the move
  const LEVEL_NAMES = { prevKz: "the previous killzone", twoBack: "the killzone before it", asia: "Asia", nyPm: "the previous NY PM", pd: "the previous day", p4h: "the previous 4H candle", pw: "the previous week" };
  const SCHEMA = "nexus-observation/1";
  // The version of this builder (features, references, regimes). A change that alters any candidate gets a new version.
  const ENGINE_VERSION = "candidates-2026-09-28-d"; // d: triggerFvg, the fair value gap the break leg itself left behind (OB.legFvg), known no later than confirmedAt; feeds specs.js's new retraceToFvg entry rule; nothing earlier changed
  // c (2026-09-27): kz.soFarKind and kz.prevKind, continuation vs reversal read for the trade's own direction (a sweep of the previous killzone that comes back inside, or a break that holds), where fits() alone could not tell the two apart; nothing earlier changed
  // b (2026-09-27): the top-down cascade features (cascade.htf, cascade.full, cascade.brokenAt: an unbroken Weekly-to-1H chain, order-sensitive, unlike the existing unordered align.htf count); nothing earlier changed
  // a (2026-09-27): 1H and 4H order block and fair value gap stop and target references (engine/order-blocks.js, the trader's own definitions), zones invalid once a candle closes through them; nothing earlier changed
  // e (2026-09-26): level stops (previous day, previous 4H, previous and Asia killzone), the Daily and 4H equilibrium as a target, the broken level for a retest entry, bias score features; nothing earlier changed; d: option fade builds each event for the opposite direction (research), nothing else changed; c: adds the 1H and 4H swing stop references, nothing earlier changed; b: adds location in the previous day and kill zone, the event order and a placebo bit; nothing earlier changed
  const r6 = (x) => (Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 : null);
  const rel = (v, dir) => (v == null || v === 0 ? 0 : v === dir ? 1 : -1);

  function lastClosedIdx(bars, tfMs, t) {
    let lo = 0, hi = bars.length - 1, ans = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (bars[mid].time + tfMs <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    return ans;
  }
  function firstIdx(bars, t) { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; }
  // Weekly candles from daily ones (weeks start Monday 00:00 UTC, like the TradingView crypto weekly).
  function weeksOf(days) {
    const out = [];
    for (const b of days) {
      const start = Math.floor((b.time - 4 * DAY) / WEEK) * WEEK + 4 * DAY, last = out[out.length - 1];
      if (last && last.time === start) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; last.days++; }
      else out.push({ time: start, open: b.open, high: b.high, low: b.low, close: b.close, days: 1 });
    }
    return out;
  }
  // The killzone that contains t, by the New York clock: { sess, start, end } or null.
  function killzoneAt(t) {
    const off = E.nyOffsetHours(t) * HOUR, local = t - off, dayStart = Math.floor(local / DAY) * DAY, h = (local - dayStart) / HOUR;
    for (const s of SESSIONS) { const [a, b] = KZ[s]; if (h >= a && h < b) return { sess: s, start: dayStart + a * HOUR + off, end: dayStart + b * HOUR + off, day: new Date(dayStart).toISOString().slice(0, 10) }; }
    return null;
  }
  // For each bar, the index of the first later bar whose high is strictly higher (and low strictly lower): when a swing extreme
  // was traded through. One pass with a stack.
  function nextBeyond(bars, key, cmp) {
    const out = new Int32Array(bars.length).fill(-1), st = [];
    for (let i = 0; i < bars.length; i++) {
      while (st.length && cmp(bars[i][key], bars[st[st.length - 1]][key])) out[st.pop()] = i;
      st.push(i);
    }
    return out;
  }
  function efficiency(bars, i, n) {
    if (i < n) return null;
    let p = 0;
    for (let k = i - n + 1; k <= i; k++) p += Math.abs(bars[k].close - bars[k - 1].close);
    return p > 0 ? Math.abs(bars[i].close - bars[i - n].close) / p : 0;
  }

  // Everything that does not depend on the moment. data: { m5, m15, h1, h4, d } closed candles sorted by time (optionally m1).
  // source: { exchange, sourceRole, ... } is copied into each observation's provenance.
  function prepare(data, source) {
    const c = { data: Object.assign({}, data), source: source || null, ser: {} };
    c.data.w = weeksOf(data.d || []);
    for (const tf of CONTEXT_TFS) {
      const bars = c.data[tf] || [];
      c.ser[tf] = { int: E.internalStructureSeries(bars, CB), sw: E.swingStructureSeries(bars, PIVOT), ema: E.emaChannelSeries(bars) };
    }
    for (const tf of ["m15", "h1", "h4"]) {
      const bars = c.data[tf];
      c.ser[tf].nextHigher = nextBeyond(bars, "high", (a, b) => a > b);
      c.ser[tf].nextLower = nextBeyond(bars, "low", (a, b) => a < b);
    }
    c.groups = K.buildGroups(c.data.m15);
    c.groupRange = c.groups.map((g) => { let hi = -Infinity, lo = Infinity; for (const b of g.bars) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); } return { hi, lo, end: g.bars[g.bars.length - 1].time + TF_MS.m15, close: g.bars[g.bars.length - 1].close, open: g.bars[0].open }; });
    c.groupOfTime = new Map();
    c.groups.forEach((g, gi) => g.bars.forEach((b) => c.groupOfTime.set(b.time, gi)));
    // A moment inside a still-forming 15m candle has no candle of its own slot yet: it belongs to the group of the previous slot
    // in the same killzone (the live recorder would otherwise see a 5m trigger only after its 15m candle closed).
    c.groupIdxAt = (t) => {
      const slot = Math.floor(t / TF_MS.m15) * TF_MS.m15, sess = E.sessionOf(t);
      for (let k = 0; k < 3; k++) {
        const gi = c.groupOfTime.get(slot - k * TF_MS.m15);
        if (gi !== undefined && (k === 0 || c.groups[gi].sess === sess)) return gi;
      }
      return undefined;
    };
    // Order blocks and fair value gaps on the higher timeframes, the trader's own definitions (engine/order-blocks.js, learned
    // from real chart examples, docs/cockpit.md section 5). Computed once here like everything else in prepare(); annotate()
    // adds closedThroughTime so validAt(z, tc) below only ever sees what a candle had actually invalidated by tc, never later.
    c.zones = {};
    for (const tf of ["h1", "h4"]) {
      const bars = c.data[tf], ms = TF_MS[tf];
      c.zones[tf] = { ob: OB.annotate(OB.findOrderBlocks(bars, ms), bars, ms), fvg: OB.annotate(OB.findFVGs(bars, ms), bars, ms) };
    }
    return c;
  }

  const lastEvent = (st, bars, i, tfMs, tc) => {
    for (let k = i; k >= 0 && k > i - 2000; k--) if (st[k] && st[k].event) return { kind: st[k].isChoch ? "CHoCH" : "BOS", dir: st[k].dir, at: bars[k].time + tfMs, ageHours: r6((tc - (bars[k].time + tfMs)) / HOUR) };
    return null;
  };
  const labelsOf = (ser, i) => {
    let hi = null, lo = null;
    for (let k = ser.sw.labels.length - 1; k >= 0 && (!hi || !lo); k--) {
      const l = ser.sw.labels[k]; if (l.confirmedAt > i) continue;
      if (!hi && (l.text === "HH" || l.text === "LH" || l.text === "High")) hi = l.text;
      if (!lo && (l.text === "HL" || l.text === "LL" || l.text === "Low")) lo = l.text;
    }
    return { high: hi, low: lo };
  };

  // Per-timeframe structure, EMA and last event at tc, raw (+1 up, -1 down, 0 none) and relative to dir. Unknown when the
  // timeframe has too little closed history: the value is null, never a guess.
  function structureAt(c, tc, dir) {
    const out = { structuresByTimeframe: {}, emasByTimeframe: {}, eventsByTimeframe: {}, warm: true };
    for (const tf of CONTEXT_TFS) {
      const bars = c.data[tf], i = lastClosedIdx(bars, TF_MS[tf], tc), s = c.ser[tf], name = TF_NAME[tf];
      if (i < WARMUP) { out.warm = false; out.structuresByTimeframe[name] = null; out.emasByTimeframe[name] = null; out.eventsByTimeframe[name] = null; continue; }
      const sw = s.sw[i].bias, it = s.int[i].state, em = s.ema[i].state;
      out.structuresByTimeframe[name] = { swing: sw, internal: it, swingRel: rel(sw, dir), internalRel: rel(it, dir), labels: labelsOf(s, i), knownAt: bars[i].time + TF_MS[tf] };
      out.emasByTimeframe[name] = { state: em, rel: rel(em, dir), fast: r6(s.ema[i].fast), slow: r6(s.ema[i].slow), knownAt: bars[i].time + TF_MS[tf] };
      const ev = lastEvent(s.int, bars, i, TF_MS[tf], tc);
      out.eventsByTimeframe[name] = ev ? Object.assign(ev, { rel: rel(ev.dir, dir) }) : null;
    }
    return out;
  }

  // The named levels known at the killzone open, with the time each became known.
  function levelsAt(c, gi, t0) {
    const G = c.groups, R = c.groupRange, g = G[gi], P = g.prevIdx >= 0 ? g.prevIdx : -1;
    const lv = {};
    if (P >= 0) {
      lv.prevKz = { hi: R[P].hi, lo: R[P].lo, knownAt: R[P].end, name: K.NAMES[G[P].sess] };
      const pp = G[P].prevIdx;
      if (pp >= 0) lv.twoBack = { hi: R[pp].hi, lo: R[pp].lo, knownAt: R[pp].end, name: K.NAMES[G[pp].sess] };
    }
    for (let k = gi - 1; k >= 0 && k > gi - 10; k--) {
      if (!lv.asia && G[k].sess === "Asia" && g.sess !== "London" && R[k].end <= t0) lv.asia = { hi: R[k].hi, lo: R[k].lo, knownAt: R[k].end };
      if (!lv.nyPm && G[k].sess === "NYPM" && R[k].end <= t0) lv.nyPm = { hi: R[k].hi, lo: R[k].lo, knownAt: R[k].end };
    }
    const d = c.data.d, h4 = c.data.h4, w = c.data.w;
    const id = lastClosedIdx(d, DAY, t0), i4 = lastClosedIdx(h4, TF_MS.h4, t0), iw = lastClosedIdx(w, WEEK, t0);
    if (id >= 0) lv.pd = { hi: d[id].high, lo: d[id].low, knownAt: d[id].time + DAY };
    if (i4 >= 0) lv.p4h = { hi: h4[i4].high, lo: h4[i4].low, knownAt: h4[i4].time + TF_MS.h4 };
    if (iw >= 0 && w[iw].days === 7) lv.pw = { hi: w[iw].high, lo: w[iw].low, knownAt: w[iw].time + WEEK };
    return lv;
  }

  // Unmitigated confirmed swing extremes on tf beyond the entry in the trade direction, known and untouched at tc.
  function swingRefs(c, tf, tc, dir, entry, max = 25) {
    const bars = c.data[tf], s = c.ser[tf], i = lastClosedIdx(bars, TF_MS[tf], tc), out = [];
    if (i < WARMUP) return out;
    const kinds = dir === 1 ? ["HH", "LH", "High"] : ["LL", "HL", "Low"], nb = dir === 1 ? s.nextHigher : s.nextLower;
    // what the 5m candles did inside the forming candle of this timeframe (not closed yet at tc, but its 5m parts are)
    const formOpen = i + 1 < bars.length ? bars[i + 1].time : bars[i].time + TF_MS[tf];
    const m5 = c.data.m5, j0 = firstIdx(m5, formOpen), j1 = lastClosedIdx(m5, TF_MS.m5, tc);
    let formHi = -Infinity, formLo = Infinity;
    for (let j = j0; j <= j1; j++) { formHi = Math.max(formHi, m5[j].high); formLo = Math.min(formLo, m5[j].low); }
    let seen = 0;
    for (let k = s.sw.labels.length - 1; k >= 0 && seen < max; k--) {
      const l = s.sw.labels[k];
      if (l.confirmedAt > i || !kinds.includes(l.text)) continue;
      seen++;
      if ((l.price - entry) * dir <= 0) continue;
      const m = nb[l.idx];
      if (m >= 0 && m <= i) continue; // traded through by a closed candle
      if (dir === 1 ? formHi > l.price : formLo < l.price) continue;
      out.push({ kind: `swing-${TF_NAME[tf]}`, price: l.price, knownAt: bars[l.confirmedAt].time + TF_MS[tf], label: l.text });
    }
    return out;
  }

  // The last confirmed 15m swing on the stop side of the entry (for the swing stop reference).
  // The 0.5 level (equilibrium) of the last confirmed swing leg on tf: the midpoint between the newest confirmed swing high and the newest
  // confirmed swing low, known at tc. Returned when it lies beyond the entry in the trade direction (the trader's 0.5 Daily fib target).
  function equilibriumRef(c, tf, tc, dir, entry) {
    const bars = c.data[tf], s = c.ser[tf], i = lastClosedIdx(bars, TF_MS[tf], tc);
    if (i < WARMUP) return null;
    let hi = null, lo = null;
    for (let k = s.sw.labels.length - 1; k >= 0 && (hi === null || lo === null); k--) {
      const l = s.sw.labels[k];
      if (l.confirmedAt > i) continue;
      if (hi === null && ["HH", "LH", "High"].includes(l.text)) hi = l;
      if (lo === null && ["HL", "LL", "Low"].includes(l.text)) lo = l;
    }
    if (!hi || !lo || !(hi.price > lo.price)) return null;
    const price = (hi.price + lo.price) / 2;
    if ((price - entry) * dir <= 0) return null;
    return { kind: "eq-" + (tf === "d" ? "daily" : "4h"), price, knownAt: bars[Math.max(hi.confirmedAt, lo.confirmedAt)].time + TF_MS[tf], rationale: `the 0.5 level of the last ${TF_NAME[tf]} swing leg (${lo.text} to ${hi.text})` };
  }

  // The nearest same-direction order block or fair value gap still valid at tc, beyond the entry (its far edge, where a close
  // through it means the zone failed): a demand zone under a long, a supply zone over a short. kind: "ob" or "fvg".
  function zoneStopRef(c, tf, tc, dir, entry, kind) {
    let best = null;
    for (const z of c.zones[tf][kind]) {
      if (z.dir !== dir || !OB.validAt(z, tc)) continue;
      const price = dir === 1 ? z.lo : z.hi;
      if ((entry - price) * dir <= 0) continue;
      if (!best || Math.abs(price - entry) < Math.abs(best.price - entry)) best = { price, knownAt: z.formedTime };
    }
    return best;
  }
  // Every opposing (against the trade) order block or fair value gap still valid at tc, ahead of the entry: an unmitigated
  // zone the trend would have to break to keep going, so a place price is likely to react at, nearest first.
  function zoneTargetRefs(c, tf, tc, dir, entry, kind, max = 10) {
    const out = [];
    for (const z of c.zones[tf][kind]) {
      if (z.dir !== -dir || !OB.validAt(z, tc)) continue;
      const price = dir === 1 ? z.lo : z.hi;
      if ((price - entry) * dir <= 0) continue;
      out.push({ kind: `${kind}-${TF_NAME[tf].toLowerCase()}`, price, knownAt: z.formedTime, group: "zones", rationale: `an unmitigated ${TF_NAME[tf]} ${kind === "ob" ? "order block" : "fair value gap"} against the trade (a possible reversal point)` });
    }
    out.sort((a, b) => Math.abs(a.price - entry) - Math.abs(b.price - entry));
    return out.slice(0, max);
  }

  function swingStopRef(c, tc, dir, entry, tf = "m15") {
    const bars = c.data[tf], s = c.ser[tf], i = lastClosedIdx(bars, TF_MS[tf], tc);
    if (i < WARMUP) return null;
    const kinds = dir === 1 ? ["HL", "LL", "Low"] : ["LH", "HH", "High"];
    for (let k = s.sw.labels.length - 1; k >= 0; k--) {
      const l = s.sw.labels[k];
      if (l.confirmedAt > i || !kinds.includes(l.text)) continue;
      if ((entry - l.price) * dir > 0) return { kind: "swing-" + TF_NAME[tf], price: l.price, knownAt: bars[l.confirmedAt].time + TF_MS[tf], label: l.text };
      return null; // the newest confirmed swing is not beyond the entry: no swing reference
    }
    return null;
  }

  function scenarioLabel(c, gi, t) { const s = K.scenarioAt(c.groups, gi, t, TF_MS.m15); return s ? s.label : null; }
  // What the preceding killzone did against the one before it. Asia (before London) is read against the previous NY PM.
  function prevBehavior(c, gi, lv) {
    const P = c.groups[gi].prevIdx;
    if (P < 0) return null;
    const s = scenarioLabel(c, P, c.groupRange[P].end);
    if (s || c.groups[P].sess !== "Asia" || !lv.nyPm) return s;
    const a = c.groupRange[P], up = a.hi > lv.nyPm.hi, dn = a.lo < lv.nyPm.lo;
    return up && dn ? "both sides" : up ? (a.close > lv.nyPm.hi ? "broke high, holding" : "swept high, back inside") : dn ? (a.close < lv.nyPm.lo ? "broke low, holding" : "swept low, back inside") : "inside previous range";
  }

  // where the entry sits in a range, read for the trade direction: 0 at the stop-side end, 1 at the target-side end
  const ev_dirPos = (entry, lo, hi, dir) => (dir === 1 ? (entry - lo) / (hi - lo) : (hi - entry) / (hi - lo));
  const regimeOf = (swRel, er) => (er == null || swRel == null ? "unknown" : er < SIDEWAYS_ER || swRel === 0 ? "sideways" : swRel === 1 ? "continuation" : "counter");
  // What a killzone-comparison label actually is, for this trade's own direction: "continuation" (broke the level and held,
  // trading with the trigger), "reversal" (swept the other side's liquidity and came back, trading against the sweep, with the
  // trigger), "inside" (still inside the previous range) or "both" (took both sides, no clean read). K.fits(label, dir) already
  // answers whether the scenario fits the trade at all, but continuation and reversal both read as "fits": this keeps the two
  // apart, since they are different trades built on different structure (a level that held, or a level that got swept).
  function kindOf(label, dir) {
    if (label == null) return null;
    if (label === "inside previous range") return "inside";
    if (label === "both sides") return "both";
    const brokeHigh = label === "broke high, holding", sweptLow = label === "swept low, back inside";
    const brokeLow = label === "broke low, holding", sweptHigh = label === "swept high, back inside";
    if (dir === 1) return brokeHigh ? "continuation" : sweptLow ? "reversal" : null;
    return brokeLow ? "continuation" : sweptHigh ? "reversal" : null;
  }
  const CASCADE_ORDER = ["W", "D", "H4", "H1"];
  // How many of Weekly, Daily, 4H, 1H agree with the trade in an unbroken chain starting at Weekly, before the first one that
  // does not (0 to 4); whether all four hold; and which timeframe broke it first (null when the chain is full). f: an object
  // with sw.W / sw.D / sw.H4 / sw.H1, each -1, 0 or 1 for the trade, as features() itself already computes them.
  function cascadeOf(f) {
    let chain = 0; while (chain < CASCADE_ORDER.length && f[`sw.${CASCADE_ORDER[chain]}`] === 1) chain++;
    return { "cascade.htf": chain, "cascade.full": chain === CASCADE_ORDER.length, "cascade.brokenAt": chain < CASCADE_ORDER.length ? CASCADE_ORDER[chain] : null };
  }

  // Every CHoCH / BOS event in London, NY AM and NY PM from opts.fromTime to opts.toTime, oldest first.
  // opts.closedUntil: candles closing later are ignored (the forming candle). opts.triggerTfs default ["m5","m15"].
  function events(c, opts) {
    const o = Object.assign({ fromTime: 0, toTime: Infinity, closedUntil: Infinity, triggerTfs: ["m5", "m15"], symbol: null }, opts);
    const out = [], funnel = {};
    const tally = (k) => { funnel[k] = (funnel[k] || 0) + 1; };
    for (const X of o.triggerTfs) {
      const bars = c.data[X], ms = TF_MS[X], st = c.ser[X].int;
      let i = firstIdx(bars, o.fromTime);
      for (; i < bars.length && bars[i].time < o.toTime; i++) {
        const b = bars[i], s = st[i], tc = b.time + ms;
        if (tc > o.closedUntil) break;
        if (!s || !s.event) continue;
        const kz = killzoneAt(b.time);
        if (!kz) { tally(`outside killzones (${E.sessionOf(b.time) || "no session"})`); continue; }
        tally(`${kz.sess} ${TF_NAME[X]} event`);
        const ev = build(c, X, i, o.fade ? Object.assign({}, s, { dir: -s.dir }) : s, tc, kz, bars, o);
        if (o.fade) ev.isFade = true;
        out.push(ev);
        if (ev.invalidReason) tally(`${kz.sess} ${TF_NAME[X]} invalid: ${ev.invalidReason}`);
      }
    }
    out.sort((a, b) => a.confirmedAt - b.confirmedAt || (a.triggerTimeframe === "15m" ? -1 : 1) || a.symbol.localeCompare(b.symbol));
    out.funnel = funnel;
    return out;
  }

  function build(c, X, i, s, tc, kz, bars, o) {
    const dir = s.dir, entry = bars[i].close, gi = c.groupIdxAt(bars[i].time);
    const base = { schemaVersion: SCHEMA, symbol: o.symbol, direction: dir === 1 ? "long" : "short", dir, session: kz.sess, killzoneDay: kz.day, triggerTimeframe: TF_NAME[X], triggerKind: s.isChoch ? "CHoCH" : "BOS", confirmedAt: tc, entry };
    base.logicalSignalId = C.idOf("sig", { symbol: o.symbol, tf: base.triggerTimeframe, confirmedAt: tc, dir });
    base.overlapClusterId = C.idOf("ovl", { symbol: o.symbol, day: kz.day, sess: kz.sess, dir });
    base.marketClusterId = C.idOf("mkt", { day: kz.day, sess: kz.sess, dir });
    if (gi === undefined || c.groups[gi].sess !== kz.sess) return Object.assign(base, { invalidReason: "killzone candles missing" });
    const g = c.groups[gi];
    if (g.prevIdx < 0) return Object.assign(base, { invalidReason: "preceding killzone missing" });
    const t0 = kz.start, lv = levelsAt(c, gi, t0);
    // the killzone so far, through the trigger candle, on the trigger timeframe's closed candles
    let runHi = -Infinity, runLo = Infinity, firstSide = null, firstAt = null;
    const pr = lv.prevKz;
    for (let k = firstIdx(bars, t0); k <= i; k++) {
      runHi = Math.max(runHi, bars[k].high); runLo = Math.min(runLo, bars[k].low);
      if (!firstSide && pr) { const up = bars[k].high > pr.hi, dn = bars[k].low < pr.lo; if (up || dn) { firstSide = up && dn ? "both in one candle" : up ? "high" : "low"; firstAt = bars[k].time + TF_MS[X]; } }
    }
    const st = structureAt(c, tc, dir);
    if (!st.warm) return Object.assign(base, { invalidReason: "insufficient warmup" });
    const UP = {}, DN = {};
    for (const k of LEVEL_KEYS) if (lv[k]) { UP[k] = lv[k].hi; DN[k] = lv[k].lo; }
    const against = dir === 1 ? DN : UP, withL = dir === 1 ? UP : DN, ext = dir === 1 ? runLo : runHi, far = dir === 1 ? runHi : runLo;
    const swept = LEVEL_KEYS.filter((k) => against[k] != null && (dir === 1 ? ext < against[k] && entry > against[k] : ext > against[k] && entry < against[k]));
    const held = LEVEL_KEYS.filter((k) => withL[k] != null && (dir === 1 ? far > withL[k] && entry > withL[k] : far < withL[k] && entry < withL[k]));
    const sw0 = swept.some((k) => MOVE_LEVELS.includes(k)), he0 = held.some((k) => MOVE_LEVELS.includes(k));
    const move = sw0 && he0 ? "both" : sw0 ? "sweep-reclaim" : he0 ? "break-hold" : "inside";
    const i4 = lastClosedIdx(c.data.h4, TF_MS.h4, tc), i1 = lastClosedIdx(c.data.h1, TF_MS.h1, tc);
    const er4 = efficiency(c.data.h4, i4, 18), er1 = efficiency(c.data.h1, i1, 24);
    const S = st.structuresByTimeframe;
    // the 15m internal state before the trigger candle opened (the pullback, if any)
    const j15 = lastClosedIdx(c.data.m15, TF_MS.m15, bars[i].time), int15Before = j15 >= 0 ? rel(c.ser.m15.int[j15].state, dir) : null;
    const regimesByTimeframe = { "4H": regimeOf(S["4H"].swingRel, er4), "1H": regimeOf(S["1H"].swingRel, er1) };
    const prevG = c.groups[g.prevIdx], prevR = c.groupRange[g.prevIdx], prng = prevR.hi - prevR.lo || null;
    // stop references
    const brokenLevel = o.fade || !bars[s.pivotIdx] ? null : { price: dir === 1 ? bars[s.pivotIdx].high : bars[s.pivotIdx].low, knownAt: tc };
    const legExt = (() => { let v = dir === 1 ? Infinity : -Infinity; for (let k = s.pivotIdx; k <= i; k++) v = dir === 1 ? Math.min(v, bars[k].low) : Math.max(v, bars[k].high); return v; })();
    // the fair value gap the break leg itself left behind, on the trigger's own timeframe (never a slice: OB.legFvg reads the
    // real bars array so a candle's strength is judged against its real history). Known only once the gap's own third candle
    // has closed, so it is never later than confirmedAt; a retrace-to-FVG entry (specs.js retraceEvent) reads it from here.
    const triggerFvg = o.fade ? null : OB.legFvg(bars, TF_MS[X], s.pivotIdx, i, dir);
    const stopRefs = { "break-leg-extreme": { kind: "break-leg-extreme", price: legExt, knownAt: tc, rationale: "the extreme of the leg that made the break, from the broken pivot to the trigger candle" } };
    if ((entry - ext) * dir > 0) stopRefs["killzone-extreme"] = { kind: "killzone-extreme", price: ext, knownAt: tc, rationale: `the ${K.NAMES[kz.sess]} ${dir === 1 ? "low" : "high"} so far` };
    const s15 = swingStopRef(c, tc, dir, entry);
    if (s15) stopRefs["swing-15m"] = Object.assign(s15, { rationale: `the last confirmed 15m swing ${dir === 1 ? "low" : "high"} (${s15.label})` });
    for (const tf of ["h1", "h4"]) { const r = swingStopRef(c, tc, dir, entry, tf); if (r) stopRefs["swing-" + TF_NAME[tf].toLowerCase()] = Object.assign(r, { rationale: `the last confirmed ${TF_NAME[tf]} swing ${dir === 1 ? "low" : "high"} (${r.label})` }); }
    // stops on the previous-period levels the trader anchors to (PDL / PDH, P4HL / P4HH, the previous killzone, Asia): the level against the trade, beyond the entry
    for (const k of ["pd", "p4h", "prevKz", "asia"]) if (against[k] != null && (entry - against[k]) * dir > 0) stopRefs["level-" + k] = { kind: "level-" + k, price: against[k], knownAt: lv[k].knownAt, rationale: `${LEVEL_NAMES[k]} ${dir === 1 ? "low" : "high"}` };
    // stops beyond an unmitigated same-direction order block or fair value gap (a demand zone under a long, a supply zone over a short)
    for (const tf of ["h1", "h4"]) for (const kind of ["ob", "fvg"]) {
      const r = zoneStopRef(c, tf, tc, dir, entry, kind);
      if (r) stopRefs[`${kind}-${TF_NAME[tf].toLowerCase()}`] = { kind: `${kind}-${TF_NAME[tf].toLowerCase()}`, price: r.price, knownAt: r.knownAt, rationale: `the near edge of the last valid ${TF_NAME[tf]} ${kind === "ob" ? "order block" : "fair value gap"} in the trade's direction` };
    }
    // target references: every opposing structure beyond the entry
    const targetRefs = [];
    for (const k of LEVEL_KEYS) if (withL[k] != null && (withL[k] - entry) * dir > 0) targetRefs.push({ kind: `level-${k}`, price: withL[k], knownAt: lv[k].knownAt, group: "levels", rationale: `${LEVEL_NAMES[k]} ${dir === 1 ? "high" : "low"}` });
    for (const tf of ["m15", "h1", "h4"]) for (const r of swingRefs(c, tf, tc, dir, entry)) targetRefs.push(Object.assign(r, { group: "swings", rationale: `unmitigated ${TF_NAME[tf]} swing ${dir === 1 ? "high" : "low"} (${r.label})` }));
    for (const tf of ["d", "h4"]) { const r = equilibriumRef(c, tf, tc, dir, entry); if (r) targetRefs.push(Object.assign(r, { group: "fib" })); }
    for (const tf of ["h1", "h4"]) for (const kind of ["ob", "fvg"]) for (const r of zoneTargetRefs(c, tf, tc, dir, entry, kind)) targetRefs.push(r);
    targetRefs.sort((a, b) => Math.abs(a.price - entry) - Math.abs(b.price - entry));
    const openBar = c.data.m15[firstIdx(c.data.m15, t0)];
    // earlier breaks in this kill zone on the trigger timeframe, in the trade direction (0: this is the first)
    let eventIndex = 0;
    for (let k = firstIdx(bars, t0); k < i; k++) if (s.dir === (c.ser[X].int[k] || {}).dir && c.ser[X].int[k].event) eventIndex++;
    const relPos = (lo, hi) => (hi > lo ? r6(ev_dirPos(entry, lo, hi, dir)) : null);
    const pdh = lv.pd && lv.pd.hi, pdl = lv.pd && lv.pd.lo;
    return Object.assign(base, {
      invalidReason: null,
      killzone: { start: t0, end: kz.end, minutesIn: Math.round((tc - t0) / MIN) },
      atEntry: {
        sessionState: { session: kz.sess, killzoneStart: t0, killzoneEnd: kz.end, minutesIn: Math.round((tc - t0) / MIN) },
        precedingKillzone: { session: prevG.sess, high: prevR.hi, low: prevR.lo, endedAt: prevR.end, behavior: prevBehavior(c, gi, lv) },
        currentKillzoneSoFar: { high: runHi, low: runLo, firstSideTaken: firstSide, firstSideAt: firstAt, scenario: scenarioLabel(c, gi, tc), move, swept, held, knownAt: tc },
        interveningBehavior: { gapIntoKillzone: prng && openBar && openBar.time === t0 ? r6((openBar.open - prevR.close) / prng) : null, openVsPrevious: openBar && openBar.time === t0 ? (openBar.open > prevR.hi ? "above" : openBar.open < prevR.lo ? "below" : "inside") : null },
        priorSessionLevels: { prevKz: lv.prevKz || null, twoBack: lv.twoBack || null, asia: lv.asia || null, nyPm: lv.nyPm || null },
        dailyLevels: lv.pd || null, h4Levels: lv.p4h || null, weeklyLevels: lv.pw || null,
        location: { day: pdh == null ? null : entry > pdh ? "above" : entry < pdl ? "below" : "inside", week: !lv.pw ? null : entry > lv.pw.hi ? "above" : entry < lv.pw.lo ? "below" : "inside" },
        structuresByTimeframe: st.structuresByTimeframe, emasByTimeframe: st.emasByTimeframe, eventsByTimeframe: st.eventsByTimeframe,
        regimesByTimeframe, efficiency: { "4H": r6(er4), "1H": r6(er1) }, pullback15mBeforeTrigger: int15Before === -1,
        position: { previousDay: lv.pd ? relPos(lv.pd.lo, lv.pd.hi) : null, killzoneSoFar: relPos(runLo, runHi), eventIndexInKillzone: eventIndex, note: "0 = the stop-side end of the range, 1 = the target-side end" },
        stopReferences: stopRefs,
      },
      stopRefs, targetRefs, brokenLevel, triggerFvg,
    });
  }

  // The named features of an event, the vocabulary specs are written in. Every value is known at confirmedAt.
  function features(ev) {
    const a = ev.atEntry, S = a.structuresByTimeframe, M = a.emasByTimeframe, V = a.eventsByTimeframe, f = {};
    for (const [n, k] of [["W", "Weekly"], ["D", "Daily"], ["H4", "4H"], ["H1", "1H"], ["M15", "15m"], ["M5", "5m"]]) {
      f[`sw.${n}`] = S[k] ? S[k].swingRel : null; f[`int.${n}`] = S[k] ? S[k].internalRel : null; f[`ema.${n}`] = M[k] ? M[k].rel : null;
      f[`ev.${n}`] = V[k] ? (V[k].rel === 1 ? V[k].kind : `${V[k].kind}-against`) : null;
    }
    f["trigger.tf"] = ev.triggerTimeframe; f["trigger.kind"] = ev.triggerKind; f.session = ev.session;
    f["kz.minutesIn"] = a.sessionState.minutesIn; f["kz.move"] = a.currentKillzoneSoFar.move; f["kz.soFar"] = a.currentKillzoneSoFar.scenario;
    f["kz.prev"] = a.precedingKillzone.behavior; f["kz.firstSide"] = a.currentKillzoneSoFar.firstSideTaken;
    f["kz.sweptCount"] = a.currentKillzoneSoFar.swept.length; f["kz.heldCount"] = a.currentKillzoneSoFar.held.length;
    for (const k of LEVEL_KEYS) { f[`swept.${k}`] = a.currentKillzoneSoFar.swept.includes(k); f[`held.${k}`] = a.currentKillzoneSoFar.held.includes(k); }
    f["loc.day"] = a.location.day; f["loc.week"] = a.location.week;
    f["regime.H4"] = a.regimesByTimeframe["4H"]; f["regime.H1"] = a.regimesByTimeframe["1H"];
    f["pullback.M15"] = a.pullback15mBeforeTrigger;
    const P = a.position || {};
    f["loc.dayPos"] = P.previousDay === undefined ? null : P.previousDay; f["loc.kzPos"] = P.killzoneSoFar === undefined ? null : P.killzoneSoFar; f["kz.eventIndex"] = P.eventIndexInKillzone === undefined ? null : P.eventIndexInKillzone;
    // a control with no market meaning: half of all signals, fixed by the signal id (tests how often a random filter looks good)
    f["placebo.bit"] = parseInt(ev.logicalSignalId.slice(-1), 16) % 2;
    f["align.htf"] = ["sw.W", "sw.D", "sw.H4", "sw.H1"].filter((k) => f[k] === 1).length;
    // The top-down cascade: not how many of Weekly, Daily, 4H and 1H swing agree (align.htf, unordered), but how many agree in
    // an unbroken chain starting at Weekly before the first one that does not. Weekly against, Daily/4H/1H all with the trade
    // is align.htf 3 but cascade.htf 0: the higher timeframe never actually set the direction the lower ones are said to confirm.
    Object.assign(f, cascadeOf(f));
    // mixed bias: the Daily, 4H and 1H swings as a score (each -1, 0 or 1 for the trade), how many are against, and the same for the internal structure
    const ks = ["D", "H4", "H1"];
    f["bias.score"] = ks.reduce((a, k) => a + (f[`sw.${k}`] || 0), 0);
    f["bias.against"] = ks.filter((k) => f[`sw.${k}`] === -1).length;
    f["bias.internal"] = ks.reduce((a, k) => a + (f[`int.${k}`] || 0), 0);
    // the previous killzone behaviour and the killzone so far, read for the trade direction
    const fits = (label) => (label == null ? null : K.fits(label, ev.dir));
    f["kz.prevFits"] = fits(a.precedingKillzone.behavior); f["kz.soFarFits"] = fits(a.currentKillzoneSoFar.scenario);
    // continuation vs reversal, for this trade's own direction: the general form of "London sweeps Asia, then reverses inside
    // 15 minutes" (the trader's own example) and its mirror, "London breaks Asia and holds" (a continuation). kz.prevKind reads
    // the same distinction one killzone further back: was the killzone right before this one itself a continuation or a reversal.
    f["kz.soFarKind"] = kindOf(a.currentKillzoneSoFar.scenario, ev.dir); f["kz.prevKind"] = kindOf(a.precedingKillzone.behavior, ev.dir);
    return f;
  }

  return { SCHEMA, ENGINE_VERSION, SESSIONS, KZ, TF_MS, TF_NAME, CONTEXT_TFS, LEVEL_KEYS, MOVE_LEVELS, LEVEL_NAMES, PIVOT, WARMUP, SIDEWAYS_ER, prepare, events, features, cascadeOf, kindOf, killzoneAt, weeksOf, lastClosedIdx, levelsAt, structureAt };
});
