// Setup engine. Styles are short configs, this file runs any style on the market map.
// Used unchanged by the Binance backtest and the live Kraken scan, so both see the same thing.
//
// The default style (killzone-sweep) uses no order blocks and no FVGs. A setup needs, in order:
//   1. the current killzone (London, NY AM or NY PM) pierces the previous killzone's low (long) or high (short)
//   2. a 5m or 15m CHoCH in the trade direction closes inside the same killzone, back inside the previous range.
//      Both timeframes are watched together. The first confirmation wins, one trade per killzone per direction.
//   3. the gate: the 1H swing agrees with the trade and neither the 15m nor the 5m EMA is against it
//   4. a stop just beyond the sweep extreme, and a target of 2.5R. A setup is skipped when the round-trip fee would cost more than 0.15R.
//   Grade: A+ when the 4H swing is not with the trade (the subset that did better in both halves of the backtest), otherwise A.
//   Since engine 2026-09-24-b only A+ is shown, and a setup is skipped when the 4H internal structure is against it or the 4H trend is mixed.
//   Since engine 2026-09-24-c the confirmation candle must also close RSI 14 across 50 in the trade direction, and since
//   2026-09-24-d the move back from the killzone extreme must carry more volume per 15m candle than the leg into it.
// The old order block and FVG styles are kept as STYLES_ZONES for research only.
// Everything is computed from closed candles only.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./order-blocks.js"), require("./killzone-compare.js"), require("./conditions.js"), require("./killzone-groups.js"), require("./rsi-divergence.js"));
  else root.NexusDetector = factory(root.NexusMarket, root.NexusOrderBlocks, root.NexusKillzoneCompare, root.NexusConditions, root.NexusKillzoneGroups, root.NexusRsiDivergence);
})(typeof self !== "undefined" ? self : this, function (E, Z, K, C, KG, Rd) {
  const MIN = 60000, HOUR = 3600000;
  const TF_MS = { m5: 5 * MIN, m15: 15 * MIN, h1: HOUR, h4: 4 * HOUR, d: 24 * HOUR };

  const DEFAULTS = {
    execTf: "both",        // candles used for the retest and the confirmation: "both" (5m and 15m together), "m15" or "m5"
    fee: 0.0005,           // per side, share of the trade value. Kraken perpetual futures entry tier: 0.05% taker (market entry), 0.02% maker (limit entry). Checked September 2026.
    minRR: 1.5,
    minRiskPct: 0.0015,    // a stop closer than this to the entry is skipped, fees would eat it
    stopBufferPct: 0.0005, // stop sits this share of price beyond the level
    confirmMinutes: 120,   // minutes after the retest wick that can still confirm
    gradeThreshold: 4,     // confluence points needed for A+
    maxHoldHours: 48,      // holdMode "hours": how long a backtest trade may run
    holdMode: "until-hit", // "until-hit": a trade runs until its stop or target is touched, like the live app. Research only:
                           // "same-day" (closed at 16:00 New York) and "hours" (closed after maxHoldHours)
    ageDays: { h4: 10, h1: 3, d: 30 },
    requireGate: true,
    requireOverlap: false, // only zones where an order block and an FVG overlap
    minPoints: 0,          // fewest confluence points that may still show as a setup
    excludeTargets: [],    // target kinds never used, for example ["next opposing FVG"]
    gateMode: "h1sw+ema",  // requirements joined with +: dsw h4sw h1sw h4int h1int ema (no EMA against) emaAgree ema15 ema4h. Also full, none
    stopMode: "retestExtreme", // zone styles only: retestExtreme (beyond the retest wick) or zoneEdge
    sessionTargets: true,  // zone styles only: previous killzone highs and lows count as target candidates
    sweepConfirm: "choch", // sweep style: "choch" (CHoCH only) or "any" (CHoCH or BOS)
    targetMode: "fixed",   // sweep style: "level" (nearest level with at least minRR) or "fixed" (fixedRR times the risk)
    fixedRR: 2.5,          // 2.5R beat 1.5R in every part of both of the last two years (engine 2026-09-24-b)
    capRR: 2,              // sweep style, targetMode "capped": the target is the level but never farther than this many R
    maxFeeR: 0.15,         // sweep style: skip a setup when the round-trip fee would cost more than this share of R (0 = off)
    gradeMode: "h4against", // sweep style: A+ when the 4H swing is not with the trade (the subset that did better in both halves), else A. "points" counts facts instead
    sweepMode: "reversal", // sweep style: "reversal" (pierce then back inside), "continuation" (break and hold) or "both"
    breakGate: "ema15start+h1sw", // break styles: the 15m EMA at the killzone start agrees (the study: it predicts which side gets broken) and the 1H swing agrees
    breakConfirm: "any",   // break styles: "any" (CHoCH or BOS) or "choch"
    breakGradeMode: "alignment", // break styles: A+ when the Daily, 4H and 1H swing all agree with the trade, else A
    retestTolPct: 0.0005,  // level retest style: how close to the broken level a wick must come, share of price
    structStop: "extreme", // sweep and level retest: where the stop goes. "extreme" beyond the sweep or retest wick (the default),
                           // "swing15" or "swing1h" beyond the newest confirmed 15m or 1H swing at or past the wick, "session" beyond
                           // the previous two killzones on the stop side. Research candidates for the self-improving loop.
    maxStopR: 2,           // a structural stop may be at most this many times the default risk away, otherwise the default stays
    netRR: true,           // the reward is counted after the round-trip fee: a 1.5R target pays 1.5R net, never 1.3R
    pathCheck: "none",     // "none", "htf" (previous killzones, previous Daily and 4H levels) or "all" (also the last 15m and 1H swings):
                           // skip a setup when such a level stands between the entry and the target (the target is not realistic)
    pathMinR: 0.5,         // levels closer to the entry than this many R do not block (price is already at them)
    confirmHold: false,    // true: the candle after the CHoCH or BOS must also close beyond the broken level, the entry is its close
    skipWhen: ["h4int-against", "trend4h-mixed"], // engine 2026-09-24-b. Nexus features at the trigger that skip a setup (names from engine/conditions.js, for example "grade-A",
                           // "trend4h-mixed", "h4int-against", "vol-wild"); the self-improving loop tests them, live only when approved
    onlyWhen: ["grade-A+&rsi-cross50&volume-back-stronger"], // engine 2026-09-24-d: only A+ setups whose trigger candle closes RSI 14 across 50 in the trade direction, with more volume on the move back than on the sweep leg. Rules a setup must meet, any one of them: "h4-with&ema15-with" (all names of a rule must hold). Empty: no rule
    trendCuts: [0.13, 0.31], // 4H efficiency ratio: under the first is choppy, under the second mixed, else clean (the ranking's terciles)
    volCuts: [0.33, 0.65],   // 1H ATR percentile: under the first is calm, under the second normal, else wild
    entryMode: "close",    // where the entry is after the confirmation: "close" (at once), "level" (limit at the broken level) or
                           // "half" (limit at the middle of the confirmation leg); a limit waits until the killzone ends
    poiHours: 24,          // 4H POI reversal: how long before the confirmation the POI touch and the 1H CHoCH may be
    volumeTf: "m15",       // the volume check's candles: "m15" (live) or "trigger" (the trigger's own timeframe, a research option)
    contGate: "story",     // continuation: "story" (the Daily swing, and the 4H or the 1H swing, no EMA against) or "strict" (all of
                           // Daily, 4H and 1H swing and both EMAs agree)
  };

  // Zone-free killzone styles. Each one is a killzone scenario from the study joined with Nexus structure and EMA features.
  // Order is the priority: when two styles fire in the same killzone, on the same coin and in the same direction, the earlier one is kept.
  //   sweep          the killzone pierces the previous killzone's extreme and closes back inside, then a 5m/15m CHoCH (reversal)
  //   level retest   the killzone breaks the previous extreme and holds, price returns to the broken level, then a 5m/15m CHoCH or BOS (continuation)
  //   break and go   the killzone breaks the previous extreme and holds, a pullback, then a 5m/15m CHoCH or BOS (continuation)
  //   breakout       the first 15m close beyond the previous extreme with the 15m internal structure agreeing (momentum)
  const STYLE_SWEEP = { id: "killzone-sweep", name: "Killzone sweep + CHoCH", kind: "sweep" };
  const STYLE_RETEST = { id: "killzone-level-retest", name: "Broken level retest", kind: "break", entry: "retest" };
  const STYLE_CONT = { id: "killzone-break-continuation", name: "Killzone break and continue", kind: "break", entry: "pullback" };
  const STYLE_BREAKOUT = { id: "killzone-breakout", name: "Killzone breakout", kind: "break", entry: "breakout", gate: "ema15start+h1sw+int15" };
  // The trader's three setups (docs/trading-rules.md): the killzone sweep above, a continuation and a 4H POI reversal.
  const STYLE_CONTINUATION = { id: "continuation", name: "Continuation", kind: "cont" };
  const STYLE_POI = { id: "poi-reversal", name: "4H POI reversal", kind: "poi" };
  // Research, switched off (docs/cockpit.md "The killzone group system"): every CHoCH / BOS in a killzone after 30 minutes, named
  // by its Nexus group (engine/killzone-groups.js). Option groupRules { "<group>": { verdict, stop, target } } keeps only the groups
  // with verdict "take", each with its own stop ("protected", "killzone", "nyPm") and target (R, or "level"); without rules every
  // group is scanned with the protected stop and 2.5R. Not in STYLES_ALL, so nothing that runs today changes.
  const STYLE_GROUPS = { id: "killzone-groups", name: "Killzone groups", kind: "groups" };
  // The live system since engine 2026-09-25-a (docs/cockpit.md "The killzone system"): NY AM pullback continuation and NY PM
  // pullback continuation. London remains research-only until its evidence supports it. Results in R only, no fees.
  const STYLE_SYSTEM = { id: "killzone-system", name: "Killzone system", kind: "system" };
  const STYLE_SYSTEM_LIVE = { ...STYLE_SYSTEM, liveOnly: true };
  const STYLES_ALL = [STYLE_SWEEP, STYLE_RETEST, STYLE_CONT, STYLE_BREAKOUT, STYLE_CONTINUATION, STYLE_POI, STYLE_SYSTEM];
  // Scanned by default since engine 2026-09-24-b: the sweep only. With the A+ rule and the two 4H filters it made money in every
  // part of the last year and in the year before; the level retest lost in the year before (-0.09R a trade, docs/cockpit.md
  // section 7) and moved to STYLES_EXTRA with the two break styles, available for research and the trader's approval.
  // The continuation and the 4H POI reversal are built (STYLES_ALL) and tested every night; on 1,400 days both lost more than
  // the two below and, by taking the coin's one trade slot, pushed the whole system from -0.05R to -0.11R a trade (2026-09-24).
  // They go live only when the trader approves them (the Progress section).
  // Since engine 2026-09-25-a the killzone system is the only live style. The sweep rule of 2026-09-24 and the other styles lost on
  // four years or were only research; they stay here for the history and the research tools, not live and not on the Backtest page.
  const STYLES = [STYLE_SYSTEM];
  const STYLES_EXTRA = [STYLE_SWEEP, STYLE_RETEST, STYLE_CONT, STYLE_BREAKOUT];
  // Research only. The trader does not want order blocks or FVGs in the app.
  const STYLES_ZONES = [
    { id: "leg-retest-4h", name: "Leg retest (4H)", legTf: "h4", chochTfs: ["h4", "h1"], kinds: ["OB", "FVG"], stop: "zoneEdge" },
    { id: "leg-retest-1h", name: "Leg retest (1H)", legTf: "h1", chochTfs: ["h1"], kinds: ["OB", "FVG"], stop: "zoneEdge" },
  ];

  // Latest candle that has closed by time t. bars are sorted by open time.
  function lastClosedIdx(bars, tfMs, t) {
    let lo = 0, hi = bars.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (bars[mid].time + tfMs <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }
  function firstFormedAfter(zones, t) {
    let lo = 0, hi = zones.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (zones[mid].formedTime < t) lo = mid + 1; else hi = mid; }
    return lo;
  }
  function activeZones(zones, tc, maxAgeMs) {
    const out = [];
    for (let k = firstFormedAfter(zones, tc - maxAgeMs); k < zones.length && zones[k].formedTime <= tc; k++) if (Z.validAt(zones[k], tc, maxAgeMs)) out.push(zones[k]);
    return out;
  }
  const execList = (c, style) => (style.execTf ? [style.execTf] : c.o.execTf === "both" ? ["m15", "m5"] : [c.o.execTf]);
  const chochEvents = (bars, st, tfMs) => st.map((s, i) => (s.event && s.isChoch ? { time: bars[i].time + tfMs, dir: s.dir } : null)).filter(Boolean);

  // Settings the trader approved on the Progress page (cockpit/data/approved-settings.json): detector options and the set of live
  // setups. The page, the watcher and the backtest load them with applyApproved, so an approved idea goes live without a code
  // change and is undone the same way. Options passed to prepare still win (a study compares against the live settings).
  let APPROVED = { options: {}, styles: null, at: null };
  function applyApproved(a) { APPROVED = { options: Object.assign({}, a && a.options), styles: a && Array.isArray(a.styles) ? a.styles.slice() : null, at: (a && a.at) || null }; }
  const approved = () => APPROVED;
  function liveStyles() {
    const l = APPROVED.styles ? STYLES_ALL.filter((s) => APPROVED.styles.includes(s.id)) : [];
    if (l.length) return l.map((s) => s.id === STYLE_SYSTEM.id ? STYLE_SYSTEM_LIVE : s);
    return [STYLE_SYSTEM_LIVE];
  }
  const effectiveOptions = () => Object.assign({}, DEFAULTS, APPROVED.options);

  // data: { m5, m15, h1, h4, d } closed candles. Builds everything that does not depend on the moment.
  function prepare(data, opts) {
    const o = Object.assign({}, DEFAULTS, APPROVED.options, opts);
    const c = { o, data };
    c.st = {}; c.sw = {}; c.ema = {};
    for (const tf of ["m5", "m15", "h1", "h4"]) c.st[tf] = E.internalStructureSeries(data[tf], 1);
    for (const tf of ["h1", "h4", "d"]) c.sw[tf] = E.swingStructureSeries(data[tf], 10);
    for (const tf of ["m5", "m15", "h4"]) c.ema[tf] = E.emaChannelSeries(data[tf]);
    c.rsi = { m5: E.rsiSeries(data.m5), m15: E.rsiSeries(data.m15) };
    // Computed once per timeframe over the whole data set, like c.rsi itself: factsAt reads the closest entry already knowable
    // at its own bar with Rd.mostRecent (never recomputes the whole divergence series per trigger candle, and never looks ahead).
    c.rsiDiv = { m5: Rd.rsiDivergenceSeries(data.m5, { rsi: c.rsi.m5 }), m15: Rd.rsiDivergenceSeries(data.m15, { rsi: c.rsi.m15 }) };
    const events = {};
    for (const tf of ["m15", "h1", "h4"]) events[tf] = chochEvents(data[tf], c.st[tf], TF_MS[tf]);
    // Order block and FVG zones are only built when a research style asks for them. The default style never does.
    let zones = null;
    Object.defineProperty(c, "zones", { get() {
      if (!zones) {
        zones = {};
        for (const tf of ["h4", "h1"]) {
          const bars = data[tf], ms = TF_MS[tf];
          const zs = Z.annotate([...Z.findOrderBlocks(bars, ms), ...Z.findFVGs(bars, ms)], bars, ms);
          zs.forEach((z) => { z.tf = tf; });
          zones[tf] = zs.sort((a, b) => a.formedTime - b.formedTime);
        }
      }
      return zones;
    } });
    c.eventsByTf = events;
    c.groups = K.buildGroups(data.m15);
    c.groupOfBar = new Map();
    c.groups.forEach((g, gi) => g.bars.forEach((b) => c.groupOfBar.set(b.time, gi)));
    // The killzone group of any moment. Groups are built from CLOSED 15m candles, so a 5m trigger inside a still-forming 15m candle has
    // no candle of its own slot yet: it belongs to the group of the previous slot in the same killzone. Without this a 5m setup that
    // confirmed in the last 5 to 10 minutes of a 15m candle was found only after that candle closed (docs/cockpit.md section 12).
    c.groupIdxAt = (t) => {
      const slot = Math.floor(t / TF_MS.m15) * TF_MS.m15, sess = E.sessionOf(t);
      for (let k = 0; k < 3; k++) {
        const gi = c.groupOfBar.get(slot - k * TF_MS.m15);
        if (gi !== undefined && (k === 0 || c.groups[gi].sess === sess)) return gi;
      }
      return undefined;
    };
    return c;
  }

  // CHoCH links are per style because each style names the timeframes it trusts.
  function linkedZones(c, style) {
    if (c._linked && c._linked[style.id]) return c._linked[style.id];
    const bars = c.data[style.legTf], ms = TF_MS[style.legTf];
    const ev = [].concat(...style.chochTfs.map((tf) => c.eventsByTf[tf]));
    const copy = c.zones[style.legTf].map((z) => Object.assign({}, z));
    Z.attachChoch(copy, bars, ms, ev);
    c._linked = c._linked || {};
    return (c._linked[style.id] = copy.filter((z) => style.kinds.includes(z.kind) && z.chochType));
  }

  function levelsAt(c, tc) {
    const d = c.data.d, h4 = c.data.h4;
    const id = lastClosedIdx(d, TF_MS.d, tc), i4 = lastClosedIdx(h4, TF_MS.h4, tc);
    return { pdh: id >= 0 ? d[id].high : null, pdl: id >= 0 ? d[id].low : null, p4h: i4 >= 0 ? h4[i4].high : null, p4l: i4 >= 0 ? h4[i4].low : null };
  }

  function findRetest(c, z, i, X, ageMs) {
    const bars = c.data[X], ms = TF_MS[X], n = Math.round(c.o.confirmMinutes * MIN / ms);
    for (let r = Math.max(0, i - n); r <= i; r++) {
      const b = bars[r];
      if (b.time < z.formedTime) continue;
      if (!Z.validAt(z, b.time + ms, ageMs)) continue;
      if (b.low <= z.hi && b.high >= z.lo) return r;
    }
    return -1;
  }

  // Structure and EMA readings on closed candles at time tc. Values are 1 up, -1 down, 0 neutral.
  function factsAt(c, X, i, tc) {
    const d = c.data;
    const id = lastClosedIdx(d.d, TF_MS.d, tc), i4 = lastClosedIdx(d.h4, TF_MS.h4, tc), i1 = lastClosedIdx(d.h1, TF_MS.h1, tc);
    const i15 = X === "m15" ? i : lastClosedIdx(d.m15, TF_MS.m15, tc), i5 = X === "m5" ? i : lastClosedIdx(d.m5, TF_MS.m5, tc);
    if (id < 30 || i4 < 30 || i1 < 30 || i15 < 30 || i5 < 30) return null;
    return {
      dSw: c.sw.d[id].bias, h4Sw: c.sw.h4[i4].bias, h1Sw: c.sw.h1[i1].bias, h4Int: c.st.h4[i4].state, h1Int: c.st.h1[i1].state,
      ema15: c.ema.m15[i15].state, ema5: c.ema.m5[i5].state, ema4h: c.ema.h4[i4].state,
      int15: c.st.m15[i15].state, int5: c.st.m5[i5].state,
      // market condition at the entry (for the ranking): how clean the trend is, how wild the coin is, how strong the trigger was
      er1h: efficiency(d.h1, i1, 24), er4h: efficiency(d.h4, i4, 18),
      volRank: volRank(d.h1, i1, 14, 720), impulse: impulse(d[X], i, 14), volRatio: volRatio(d[X], i, 20),
      // RSI 14 of the trigger timeframe on the trigger candle and the one before, for "the trigger closes RSI across 50"
      rsi: c.rsi && c.rsi[X] ? c.rsi[X][i] : null, rsiPrev: c.rsi && c.rsi[X] && i > 0 ? c.rsi[X][i - 1] : null,
      // the most recent RSI divergence (regular or hidden) still fresh at the trigger, real regular/hidden definitions, not "crosses 50"
      rsiDiv: c.rsiDiv && c.rsiDiv[X] ? Rd.mostRecent(c.rsiDiv[X], i, Rd.DEFAULTS.pivotLen, Rd.DEFAULTS.freshWithin) : null,
      // the volume check: on 15m candles (volumeTf "m15", the live rule) or on the trigger's own candles ("trigger": 5m for a
      // 5m CHoCH, so a confirmation early in a killzone, with only one or two 15m candles, can be measured too)
      volBackLong: c.o.volumeTf === "trigger" ? volBack(d[X], i, 1) : volBack(d.m15, i15, 1),
      volBackShort: c.o.volumeTf === "trigger" ? volBack(d[X], i, -1) : volBack(d.m15, i15, -1),
    };
  }
  // The killzone so far on 15m candles (at most 40): volume per candle of the move back from its extreme (the low for a long,
  // the high for a short) against volume per candle of the leg that made the extreme. Above 1: the move back is the stronger one.
  function volBack(bars, i, dir) {
    if (i < 1) return null;
    const sess = E.sessionOf(bars[i].time);
    let k0 = i; while (k0 > 0 && i - k0 < 40 && E.sessionOf(bars[k0 - 1].time) === sess) k0--;
    let ks = k0; for (let j = k0; j <= i; j++) if (dir === 1 ? bars[j].low < bars[ks].low : bars[j].high > bars[ks].high) ks = j;
    if (ks >= i) return null;
    const per = (a, b) => { let s = 0; for (let j = a; j <= b; j++) s += bars[j].volume || 0; return s / (b - a + 1); };
    const leg = per(k0, ks);
    return leg > 0 ? per(ks + 1, i) / leg : null;
  }
  // Efficiency ratio: net move over the sum of candle-to-candle moves, last n closes. 1 = a straight line, near 0 = chop.
  function efficiency(bars, i, n) {
    if (i < n) return null;
    let path = 0;
    for (let k = i - n + 1; k <= i; k++) path += Math.abs(bars[k].close - bars[k - 1].close);
    return path > 0 ? Math.abs(bars[i].close - bars[i - n].close) / path : 0;
  }
  function atrPct(bars, i, n) {
    let s = 0;
    for (let k = i - n + 1; k <= i; k++) s += Math.max(bars[k].high - bars[k].low, Math.abs(bars[k].high - bars[k - 1].close), Math.abs(bars[k].low - bars[k - 1].close));
    return s / n / bars[i].close;
  }
  // Where the coin's volatility (ATR in percent of price) sits against its own last `look` candles: 0 = the calmest, 1 = the wildest.
  // With fewer candles (Kraken sends at most 720 1H candles, so the live scan never has 720 plus the ATR length) it uses what it
  // has, from 200 candles on; before 2026-09-24 the live value was always empty and the trust ranking lost its volatility factor.
  function volRank(bars, i, n, look) {
    const span = Math.min(look, i - n);
    if (span < 200) return null;
    const cur = atrPct(bars, i, n);
    let below = 0, total = 0;
    for (let k = i - span; k < i; k += 6) { total++; if (atrPct(bars, k, n) < cur) below++; }
    return total ? below / total : null;
  }
  // Volume of the trigger candle against the average of the n candles before it (null without volume).
  function volRatio(bars, i, n) {
    if (i < n || !Number.isFinite(bars[i].volume)) return null;
    let s = 0;
    for (let k = i - n; k < i; k++) s += bars[k].volume || 0;
    return s > 0 ? bars[i].volume / (s / n) : null;
  }
  // Strength of the trigger candle: its body in multiples of the average candle range.
  function impulse(bars, i, n) {
    if (i < n + 1) return null;
    let s = 0;
    for (let k = i - n; k < i; k++) s += bars[k].high - bars[k].low;
    return s > 0 ? Math.abs(bars[i].close - bars[i].open) / (s / n) : null;
  }
  // A gate is a list of requirements joined with +. Old names stay valid.
  const GATE_ALIAS = { full: "h1sw+h1int+emaAgree", "h1swing+ema": "h1sw+ema", h1swing: "h1sw", "h1swing+h1int": "h1sw+h1int" };
  const GATE_TOKENS = {
    dsw: (f, d) => (f.dSw === d ? null : "Daily swing disagrees"),
    h4sw: (f, d) => (f.h4Sw === d ? null : "4H swing disagrees"),
    h1sw: (f, d) => (f.h1Sw === d ? null : "1H swing disagrees"),
    h4int: (f, d) => (f.h4Int === d ? null : "4H internal disagrees"),
    h1int: (f, d) => (f.h1Int === d ? null : "1H internal disagrees"),
    ema: (f, d) => (f.ema15 === -d || f.ema5 === -d ? "an EMA is against the trade" : null),
    ema15: (f, d) => (f.ema15 === -d ? "the 15m EMA is against the trade" : null),
    emaAgree: (f, d) => (f.ema15 !== d ? "15m EMA disagrees" : f.ema5 !== d ? "5m EMA disagrees" : null),
    ema15Agree: (f, d) => (f.ema15 === d ? null : "15m EMA does not agree"),
    ema4h: (f, d) => (f.ema4h === d ? null : "4H EMA does not agree"),
    int15: (f, d) => (f.int15 === d ? null : "15m internal structure disagrees"),
    int5: (f, d) => (f.int5 === d ? null : "5m internal structure disagrees"),
    ema15start: (f, d, f0) => (f0 && f0.ema15 === d ? null : "the 15m EMA at the killzone start does not agree"),
    h4swStart: (f, d, f0) => (f0 && f0.h4Sw === d ? null : "the 4H swing at the killzone start disagrees"),
  };
  // f0 are the readings at the killzone start, only the break styles use them.
  function gateAt(c, dir, X, i, tc, f0, modeOverride) {
    const mode = modeOverride || c.o.gateMode;
    if (mode === "none") return { ok: true };
    const f = factsAt(c, X, i, tc);
    if (!f) return { ok: false, reason: "not enough history" };
    for (const tok of (GATE_ALIAS[mode] || mode).split("+")) {
      const fail = GATE_TOKENS[tok](f, dir, f0);
      if (fail) return { ok: false, reason: fail };
    }
    return { ok: true };
  }

  function stopFor(c, z, style, dir, retestExtreme) {
    const buf = c.o.stopBufferPct;
    if (c.o.stopMode === "retestExtreme" && retestExtreme !== undefined) return dir === 1 ? retestExtreme * (1 - buf) : retestExtreme * (1 + buf);
    if (style.stop === "legStart") {
      const bars = c.data[z.tf];
      let v = dir === 1 ? Infinity : -Infinity;
      for (let k = Math.max(0, z.impulseIdx - 6); k <= z.impulseIdx; k++) v = dir === 1 ? Math.min(v, bars[k].low) : Math.max(v, bars[k].high);
      return dir === 1 ? v * (1 - buf) : v * (1 + buf);
    }
    return dir === 1 ? z.lo * (1 - buf) : z.hi * (1 + buf);
  }

  function targetFor(c, z, entry, risk, dir, tc, levels, gi) {
    const cands = [];
    const leg = Z.legAt(z, c.data[z.tf], TF_MS[z.tf], tc);
    if (leg) { cands.push({ kind: "leg extreme", price: leg.extreme }); cands.push({ kind: "0.5 of the leg", price: leg.half }); }
    const lv = dir === 1 ? [["previous Daily high", levels.pdh], ["previous 4H high", levels.p4h]] : [["previous Daily low", levels.pdl], ["previous 4H low", levels.p4l]];
    for (const [k, p] of lv) if (p !== null) cands.push({ kind: k, price: p });
    for (const tf of ["h4", "h1"]) {
      for (const oz of activeZones(c.zones[tf], tc, c.o.ageDays[tf] * 86400000)) {
        if (oz.dir === dir) continue;
        cands.push({ kind: "next opposing " + oz.kind, price: dir === 1 ? oz.lo : oz.hi });
      }
    }
    if (c.o.sessionTargets && gi !== undefined) {
      let g = c.groups[gi];
      for (let n = 0; n < 2 && g && g.prevIdx >= 0; n++) {
        g = c.groups[g.prevIdx];
        let v = dir === 1 ? -Infinity : Infinity;
        for (const b of g.bars) v = dir === 1 ? Math.max(v, b.high) : Math.min(v, b.low);
        cands.push({ kind: `${g.sess === "NYAM" ? "NY AM" : g.sess === "NYPM" ? "NY PM" : g.sess} ${dir === 1 ? "high" : "low"}`, price: v });
      }
    }
    const ok = cands.filter((t) => !c.o.excludeTargets.includes(t.kind) && (t.price - entry) * dir > 0).sort((a, b) => Math.abs(a.price - entry) - Math.abs(b.price - entry));
    for (const t of ok) if (Math.abs(t.price - entry) / risk >= c.o.minRR) return t;
    return null;
  }

  function confluencesFor(c, z, dir, tc, scen, rr, target, levels, X) {
    const d = c.data, list = [];
    if (X === "m15") list.push("confirmed on 15m");
    if (scen && K.fits(scen.label, dir)) list.push("killzone scenario fits");
    const id = lastClosedIdx(d.d, TF_MS.d, tc), i4 = lastClosedIdx(d.h4, TF_MS.h4, tc);
    if (id >= 30 && i4 >= 30 && c.sw.d[id].bias === dir && c.sw.h4[i4].bias === dir) list.push("Daily and 4H swing agree");
    let overlap = false;
    for (const tf of ["h4", "h1"]) for (const oz of activeZones(c.zones[tf], tc, c.o.ageDays[tf] * 86400000)) if (oz !== z && oz.dir === dir && oz.kind !== z.kind && oz.lo <= z.hi && oz.hi >= z.lo) overlap = true;
    if (overlap) list.push("order block and FVG overlap");
    if (i4 >= 30 && c.ema.h4[i4].state === dir) list.push("4H EMA agrees");
    const pad = 0.003 * z.hi;
    if ([levels.pdh, levels.pdl, levels.p4h, levels.p4l].some((p) => p !== null && p >= z.lo - pad && p <= z.hi + pad)) list.push("previous Daily or 4H level at the zone");
    if (rr >= 2) list.push("reward 2R or more");
    if (target.kind === "leg extreme") list.push("target is the leg extreme");
    return list;
  }

  // A CHoCH or BOS on candle i as an entry event. With confirmHold the next candle must also close beyond the broken level
  // (a break that snaps straight back is a liquidity grab, not a change of structure), and the entry moves to that close.
  function holdEvent(c, X, i, s) {
    const bars = c.data[X], ms = TF_MS[X];
    if (!c.o.confirmHold) return { X, i, tc: bars[i].time + ms, dir: s.dir };
    const n = bars[i + 1];
    if (!n || s.level === null || (n.close - s.level) * s.dir <= 0 || !K.TRADABLE.has(E.sessionOf(n.time))) return null;
    return { X, i: i + 1, tc: n.time + ms, dir: s.dir };
  }

  // The first level that stands between the entry and the target (option pathCheck), or null when the way is clear.
  function pathBlock(c, g, dir, entry, risk, target, tc) {
    const mode = c.o.pathCheck;
    if (!mode || mode === "none") return null;
    const lv = levelsAt(c, tc), cands = [];
    let p = g;
    for (let n = 0; n < 2 && p.prevIdx >= 0; n++) {
      p = c.groups[p.prevIdx];
      let v = dir === 1 ? -Infinity : Infinity;
      for (const b of p.bars) v = dir === 1 ? Math.max(v, b.high) : Math.min(v, b.low);
      cands.push([`the ${sessName(p.sess)} ${dir === 1 ? "high" : "low"}`, v]);
    }
    for (const [k, v] of dir === 1 ? [["the previous Daily high", lv.pdh], ["the previous 4H high", lv.p4h]] : [["the previous Daily low", lv.pdl], ["the previous 4H low", lv.p4l]]) if (v !== null) cands.push([k, v]);
    if (mode === "all") {
      for (const tf of ["m15", "h1"]) {
        const bars = c.data[tf], i = lastClosedIdx(bars, TF_MS[tf], tc);
        c._stopSw = c._stopSw || {};
        const ser = c._stopSw[tf] || (c._stopSw[tf] = (tf === "h1" && c.sw.h1) || E.swingStructureSeries(bars, tf === "m15" ? 8 : 10));
        const kinds = dir === 1 ? ["HH", "LH", "High"] : ["HL", "LL", "Low"];
        for (let k = ser.labels.length - 1; k >= 0; k--) { const l = ser.labels[k]; if (l.confirmedAt <= i && kinds.includes(l.text)) { cands.push([`the last ${tf === "m15" ? "15m" : "1H"} swing ${dir === 1 ? "high" : "low"}`, l.price]); break; } }
      }
    }
    const hit = cands.filter(([, v]) => Number.isFinite(v) && (v - entry) * dir > c.o.pathMinR * risk && (target - v) * dir > 0.1 * risk)
      .sort((a, b) => Math.abs(a[1] - entry) - Math.abs(b[1] - entry))[0];
    return hit ? hit[0] : null;
  }

  // Where the stop goes (option structStop). base: the default level (the sweep or retest wick). A structural level must lie at or
  // beyond base, be known at tc (a swing only counts once its confirming candle closed), and stay within maxStopR of the default risk.
  function stopBase(c, g, dir, base, entry, tc) {
    const mode = c.o.structStop;
    if (!mode || mode === "extreme") return base;
    let level = null;
    if (mode === "swing15" || mode === "swing1h") {
      const tf = mode === "swing15" ? "m15" : "h1", bars = c.data[tf], i = lastClosedIdx(bars, TF_MS[tf], tc);
      c._stopSw = c._stopSw || {};
      const ser = c._stopSw[tf] || (c._stopSw[tf] = (tf === "h1" && c.sw.h1) || E.swingStructureSeries(bars, tf === "m15" ? 8 : 10));
      const kinds = dir === 1 ? ["HL", "LL", "Low"] : ["HH", "LH", "High"];
      for (let k = ser.labels.length - 1; k >= 0; k--) {
        const l = ser.labels[k];
        if (l.confirmedAt > i || !kinds.includes(l.text)) continue;
        if ((base - l.price) * dir >= 0) { level = l.price; break; }
      }
    } else if (mode === "session") {
      let p = g;
      for (let n = 0; n < 2 && p.prevIdx >= 0; n++) {
        p = c.groups[p.prevIdx];
        for (const b of p.bars) { const v = dir === 1 ? b.low : b.high; if ((base - v) * dir >= 0 && (level === null || (level - v) * dir > 0)) level = v; }
      }
    }
    if (level === null) return base;
    return Math.abs(entry - level) <= c.o.maxStopR * Math.abs(entry - base) ? level : base;
  }

  // The moment New York day trading ends (16:00 New York, after the NY PM killzone). Only the research hold mode "same-day" uses it.
  function dayEndUtc(t) {
    const off = E.nyOffsetHours(t), local = t - off * HOUR;
    return Math.floor(local / (24 * HOUR)) * 24 * HOUR + 16 * HOUR + off * HOUR;
  }
  // The trade from the close of candle i: the first later candle that touches the stop (first) or the target decides.
  function simulate(c, X, i, dir, stop, target, rr) {
    const bars = c.data[X], ms = TF_MS[X], sameDay = c.o.holdMode === "same-day";
    const endUtc = sameDay ? dayEndUtc(bars[i].time) : 0;
    const end = c.o.holdMode === "until-hit" ? bars.length - 1
      : Math.min(bars.length - 1, sameDay ? firstIdxAtOrAfter(bars, endUtc - ms + 1) - 1 : i + Math.round(c.o.maxHoldHours * HOUR / ms));
    for (let k = i + 1; k <= end; k++) {
      const b = bars[k];
      const hitStop = dir === 1 ? b.low <= stop : b.high >= stop;
      const hitTarget = dir === 1 ? b.high >= target : b.low <= target;
      if (hitStop) return { outcome: "loss", rGross: -1, resolvedIdx: k, exit: "stop" };
      if (hitTarget) return { outcome: "win", rGross: rr, resolvedIdx: k, exit: "target" };
    }
    // no overnight: when the data reaches the end of the day without a hit, the trade is closed at that candle's close
    if (sameDay && end > i && bars[end].time + ms >= endUtc) {
      const r = Math.max(-1, Math.min(rr - 0.001, ((bars[end].close - bars[i].close) * dir) / Math.abs(bars[i].close - stop)));
      return { outcome: r >= 0 ? "win" : "loss", rGross: r, resolvedIdx: end, exit: "day end" };
    }
    // still running when the data ends: where it stands at the last candle, so the backtest can show it
    const openR = end > i ? ((bars[end].close - bars[i].close) * dir) / Math.abs(bars[i].close - stop) : 0;
    return { outcome: "open", rGross: 0, resolvedIdx: null, openR, openAt: bars[end].time + ms };
  }

  // ---------------------------------------------------------------- style "killzone-sweep" (no zones)
  // 1. the killzone trades beyond the previous killzone's low (long) or high (short)
  // 2. a 5m or 15m CHoCH in the trade direction closes inside the same killzone, back inside the previous range
  // 3. the gate (option gateMode), 4. stop just beyond the sweep extreme, 5. target: nearest previous killzone extreme or previous Daily/4H
  //    level that still gives at least minRR. One trade per killzone per direction, the first confirmation wins.
  const firstIdxAtOrAfter = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
  const sessName = (s) => (s === "NYAM" ? "NY AM" : s === "NYPM" ? "NY PM" : s);

  // side is the side of the previous range that was pierced: 1 = the previous high, -1 = the previous low.
  // Returns the extreme of the piercing, and the pullback extreme on the other side since the first piercing candle.
  function sweepIn(c, g, P, side, X, i) {
    const bars = c.data[X];
    let ph = -Infinity, pl = Infinity;
    for (const b of P.bars) { if (b.high > ph) ph = b.high; if (b.low < pl) pl = b.low; }
    const level = side === 1 ? ph : pl;
    let ext = null, firstTime = null, first = -1;
    for (let j = firstIdxAtOrAfter(bars, g.bars[0].time); j <= i; j++) {
      const v = side === 1 ? bars[j].high : bars[j].low;
      if (side === 1 ? v > level : v < level) { if (first < 0) { first = j; firstTime = bars[j].time; } if (ext === null || (side === 1 ? v > ext : v < ext)) ext = v; }
    }
    if (ext === null) return null;
    let pull = side === 1 ? Infinity : -Infinity;
    for (let j = first; j <= i; j++) pull = side === 1 ? Math.min(pull, bars[j].low) : Math.max(pull, bars[j].high);
    return { level, ext, pull, firstTime, first, prevHigh: ph, prevLow: pl, preOpen: preOpenBreak(c, P, g, side, level) };
  }
  // Did price already break the level in the gap between the previous killzone and this one, before this killzone opened?
  // "none": the break happened inside the killzone. "back": it broke before the open and the last candle before the open
  // closed back inside the range (the trap is set). "beyond": it broke before the open and was still beyond it at the open.
  function preOpenBreak(c, P, g, side, level) {
    const m15 = c.data.m15, from = P.bars[P.bars.length - 1].time + TF_MS.m15, to = g.bars[0].time;
    let broke = false, last = null;
    for (let j = firstIdxAtOrAfter(m15, from); j >= 0 && j < m15.length && m15[j].time < to; j++) {
      if (side === 1 ? m15[j].high > level : m15[j].low < level) broke = true;
      last = m15[j];
    }
    if (!broke) return "none";
    return last && (side === 1 ? last.close < level : last.close > level) ? "back" : "beyond";
  }

  function sweepTarget(c, g, sw, entry, risk, dir, tc) {
    const fr = c.o.netRR ? 2 * c.o.fee * entry / risk : 0; // the fee in R, added so the reward is counted after fees
    if (c.o.targetMode === "fixed") return { kind: `${c.o.fixedRR}R`, price: entry + dir * (c.o.fixedRR + fr) * risk };
    const lv = levelsAt(c, tc), cands = [];
    let p = g;
    for (let n = 0; n < 2 && p.prevIdx >= 0; n++) {
      p = c.groups[p.prevIdx];
      let v = dir === 1 ? -Infinity : Infinity;
      for (const b of p.bars) v = dir === 1 ? Math.max(v, b.high) : Math.min(v, b.low);
      cands.push({ kind: `${sessName(p.sess)} ${dir === 1 ? "high" : "low"}`, price: v });
    }
    for (const [k, v] of dir === 1 ? [["previous Daily high", lv.pdh], ["previous 4H high", lv.p4h]] : [["previous Daily low", lv.pdl], ["previous 4H low", lv.p4l]]) if (v !== null) cands.push({ kind: k, price: v });
    const ok = cands.filter((t) => !c.o.excludeTargets.includes(t.kind) && (t.price - entry) * dir > 0).sort((a, b) => Math.abs(a.price - entry) - Math.abs(b.price - entry));
    for (const t of ok) {
      const r = Math.abs(t.price - entry) / risk;
      if (r < c.o.minRR + fr) continue;
      // capped: a real level must exist at minRR or more, but the target is never farther than capRR
      if (c.o.targetMode === "capped" && r > c.o.capRR + fr) return { kind: `${c.o.capRR}R toward ${t.kind}`, price: entry + dir * (c.o.capRR + fr) * risk };
      return t;
    }
    return null;
  }

  // Facts that make a sweep setup stronger. Only structure, EMA and killzone facts, no zones.
  function sweepFacts(c, f, dir, X, rr, sw, P, lv, cont) {
    const out = [];
    if (X === "m15") out.push("confirmed on 15m");
    if (f.h1Sw === dir) out.push("1H swing agrees");
    if (f.h4Sw === dir) out.push("4H swing agrees");
    if (f.dSw === dir) out.push("Daily swing agrees");
    if (f.h1Int === dir) out.push("1H internal agrees");
    if (f.h4Int === dir) out.push("4H internal agrees");
    if (f.ema15 === dir && f.ema5 === dir) out.push("15m and 5m EMA agree");
    if (f.ema4h === dir) out.push("4H EMA agrees");
    if (rr >= 2) out.push("reward 2R or more");
    const lvls = dir === 1 ? [lv.pdl, lv.p4l] : [lv.pdh, lv.p4h];
    if (!cont && lvls.some((p) => p !== null && (dir === 1 ? sw.ext <= p * 1.001 : sw.ext >= p * 0.999))) out.push("sweep reached a previous Daily or 4H level");
    const range = sw.prevHigh - sw.prevLow, pClose = P.bars[P.bars.length - 1].close;
    const loc = range > 0 ? (pClose - sw.prevLow) / range : 0.5;
    if (!cont && (dir === 1 ? loc > 2 / 3 : loc < 1 / 3)) out.push("previous killzone closed away from the swept side");
    return out;
  }

  function sweepEvents(c, style, o) {
    const events = [];
    for (const X of execList(c, style)) {
      const bars = c.data[X], st = c.st[X], ms = TF_MS[X];
      for (let i = 200; i < bars.length; i++) {
        if (!st[i].event || (c.o.sweepConfirm === "choch" && !st[i].isChoch)) continue;
        const b = bars[i];
        if (b.time < o.fromTime || !K.TRADABLE.has(E.sessionOf(b.time))) continue;
        const ev = holdEvent(c, X, i, st[i]);
        if (ev) events.push(ev);
      }
    }
    return events.sort((a, b) => a.tc - b.tc || (a.X === "m15" ? -1 : 1));
  }

  function scanSweep(c, style, o, setups, rejected, tally, used) {
    const M15 = TF_MS.m15;
    for (const ev of sweepEvents(c, style, o)) {
      const { X, i, tc, dir } = ev;
      const bars = c.data[X], b = bars[i], sess = E.sessionOf(b.time);
      const gi = c.groupIdxAt(b.time);
      if (gi === undefined) continue;
      const g = c.groups[gi];
      if (g.prevIdx < 0 || g.sess !== sess) continue;
      const P = c.groups[g.prevIdx];
      for (const mode of c.o.sweepMode === "both" ? ["reversal", "continuation"] : [c.o.sweepMode]) {
      const zkey = `${style.id}|${g.key}|${dir}|${mode}`;
      if (used.has(zkey)) continue;
      const cont = mode === "continuation";
      const sw = sweepIn(c, g, P, cont ? dir : -dir, X, i);
      if (!sw || (b.close - sw.level) * dir <= 0) continue;
      tally("sweep then CHoCH");
      const reject = (why) => { tally("x " + why); if (o.diagnose) rejected.push({ style: style.id, time: b.time, sess, dir, zone: { kind: "sweep", tf: "m15", lo: Math.min(sw.level, sw.ext), hi: Math.max(sw.level, sw.ext) }, reason: why }); };
      const gate = gateAt(c, dir, X, i, tc);
      if (!gate.ok) { reject(gate.reason); continue; }
      const plan = planTrade(c, g, X, i, dir, cont ? sw.pull : sw.ext, cont ? sw.pull : sw.ext, tc);
      if (plan.no) { reject(plan.no); continue; }
      const f = factsAt(c, X, i, tc), lv = levelsAt(c, tc);
      if (!f) { reject("not enough history"); continue; }
      const conf = sweepFacts(c, f, dir, X, plan.rr, sw, P, lv, cont);
      if (conf.length < c.o.minPoints) { reject("too few confluence points"); continue; }
      const grade = c.o.gradeMode === "points" ? (conf.length >= c.o.gradeThreshold ? "A+" : "A") : (f.h4Sw !== dir ? "A+" : "A");
      const scen0 = K.scenarioAt(c.groups, gi, tc, M15); // how the killzone reacted to the previous one, for the filter
      const skip = skipBy(c, f, dir, grade, { sess, styleId: style.id, execTf: X, confluences: conf, scenario: scen0 ? scen0.label : null, prevCloseLoc: scen0 ? scen0.prevCloseLoc : null, preOpen: sw.preOpen });
      if (skip) { reject("skipped: " + skip); continue; }
      used.add(zkey);
      tally("setup");
      const scen = K.scenarioAt(c.groups, gi, tc, M15);
      setups.push(setupRecord(c, X, i, dir, style, g, sess, zkey, plan, {
        grade, preOpen: sw.preOpen,
        zone: { kind: "sweep", tf: "m15", lo: Math.min(sw.level, sw.ext), hi: Math.max(sw.level, sw.ext), chochType: "CHoCH", formedTime: sw.firstTime },
        sweptLabel: cont ? `broke the ${sessName(P.sess)} ${dir === 1 ? "high" : "low"} ${sw.level} and held` : `swept the ${sessName(P.sess)} ${dir === 1 ? "low" : "high"} ${sw.level}`,
        scenario: scen ? scen.label : null, prevCloseLoc: scen ? scen.prevCloseLoc : null,
        confluences: conf, points: conf.length, facts: f, factsStart: startFacts(c, g), mode,
      }));
      }
    }
  }

  // The filter the trader approved (skipWhen, onlyWhen) on the setup's Nexus features at its trigger. Returns the reason to skip, or null.
  function skipBy(c, f, dir, grade, rec) {
    const only = c.o.onlyWhen || [], skip = c.o.skipWhen || [];
    if (!only.length && !skip.length) return null;
    const names = C.featuresOf(Object.assign({ facts: f, dir, grade }, rec || {}), { er4h: c.o.trendCuts, volRank: c.o.volCuts });
    const hit = skip.find((x) => C.matches(names, x)); // one name, or several joined with & (for example a retest in a choppy 4H trend)
    if (hit) return hit;
    return only.length && !only.some((r) => C.matches(names, r)) ? "none of the rules " + only.join(" or ") : null;
  }

  // Live: the active killzone has swept the previous one and price is back inside, no CHoCH yet.
  function pendingSweeps(c, style, pending) {
    const bars = c.data.m15, i = bars.length - 1, b = bars[i];
    if (i < 200) return;
    const sess = E.sessionOf(b.time);
    if (!K.TRADABLE.has(sess)) return;
    const gi = c.groupOfBar.get(b.time);
    if (gi === undefined) return;
    const g = c.groups[gi];
    if (g.prevIdx < 0 || g.sess !== sess) return;
    const P = c.groups[g.prevIdx], tc = b.time + TF_MS.m15;
    for (const dir of [1, -1]) {
      const sw = sweepIn(c, g, P, -dir, "m15", i);
      if (!sw || (b.close - sw.level) * dir <= 0) continue;
      const gate = gateAt(c, dir, "m15", i, tc);
      const zkey = `${style.id}|${g.key}|${dir}|reversal`;
      pending.set(zkey, {
        styleId: style.id, pattern: style.name, dir, zoneKey: zkey, execTf: "m15", price: b.close, distancePct: 0, sess, inKillzone: true,
        zone: { kind: "sweep", tf: "m15", lo: Math.min(sw.level, sw.ext), hi: Math.max(sw.level, sw.ext), chochType: "CHoCH", formedTime: sw.firstTime },
        retestTime: sw.firstTime, gateOk: gate.ok,
        waitingFor: gate.ok ? `a 5m or 15m CHoCH ${dir === 1 ? "up" : "down"}` : gate.reason,
      });
    }
  }

  // ---------------------------------------------------------------- break styles (no zones)
  // The killzone breaks the previous killzone's high (long) or low (short) and a candle closes beyond it. Three ways in:
  //   pullback  a 5m/15m CHoCH or BOS in the break direction after the first breaking candle. Stop beyond the pullback extreme.
  //   retest    the same, but price must first come back to the broken level (within retestTolPct) without closing back through it. Stop beyond the retest wick.
  //   breakout  the first 15m close beyond the level with the 15m internal structure agreeing. Stop just beyond the level on the other side.
  // Gate (Nexus features): the 15m EMA at the killzone start agrees with the direction, the 1H swing agrees, for the breakout also the 15m internal structure.
  function startFacts(c, g) {
    c._f0 = c._f0 || {};
    if (c._f0[g.key] !== undefined) return c._f0[g.key];
    const t0 = g.bars[0].time, i0 = lastClosedIdx(c.data.m15, TF_MS.m15, t0);
    return (c._f0[g.key] = i0 >= 30 ? factsAt(c, "m15", i0, t0) : null);
  }

  function breakEvents(c, style, o) {
    const events = [], M15 = TF_MS.m15;
    if (style.entry === "breakout") {
      const bars = c.data.m15;
      for (let i = 200; i < bars.length; i++) {
        const b = bars[i];
        if (b.time < o.fromTime || !K.TRADABLE.has(E.sessionOf(b.time))) continue;
        const gi = c.groupOfBar.get(b.time);
        if (gi === undefined) continue;
        const g = c.groups[gi];
        if (g.prevIdx < 0 || g.sess !== E.sessionOf(b.time)) continue;
        let ph = -Infinity, pl = Infinity;
        for (const p of c.groups[g.prevIdx].bars) { if (p.high > ph) ph = p.high; if (p.low < pl) pl = p.low; }
        for (const dir of [1, -1]) {
          const level = dir === 1 ? ph : pl;
          if ((b.close - level) * dir <= 0) continue;
          let earlier = false;
          for (const q of g.bars) { if (q.time >= b.time) break; if ((q.close - level) * dir > 0) { earlier = true; break; } }
          if (!earlier) events.push({ X: "m15", i, tc: b.time + M15, dir });
        }
      }
      return events;
    }
    for (const X of execList(c, style)) {
      const bars = c.data[X], st = c.st[X], ms = TF_MS[X];
      for (let i = 200; i < bars.length; i++) {
        if (!st[i].event || (c.o.breakConfirm === "choch" && !st[i].isChoch)) continue;
        const b = bars[i];
        if (b.time < o.fromTime || !K.TRADABLE.has(E.sessionOf(b.time))) continue;
        const ev = holdEvent(c, X, i, st[i]);
        if (ev) events.push(ev);
      }
    }
    return events.sort((a, b) => a.tc - b.tc || (a.X === "m15" ? -1 : 1));
  }

  // The retest candle of a broken level inside the confirm window, or -1.
  function retestOfLevel(c, bars, ms, sw, dir, i) {
    const n = Math.round(c.o.confirmMinutes * MIN / ms), tol = c.o.retestTolPct;
    for (let r = Math.max(sw.first + 1, i - n); r <= i; r++) {
      const b = bars[r];
      if (dir === 1 ? b.low <= sw.level * (1 + tol) && b.close >= sw.level * (1 - tol) : b.high >= sw.level * (1 - tol) && b.close <= sw.level * (1 + tol)) return r;
    }
    return -1;
  }

  function scanBreak(c, style, o, setups, rejected, tally, used) {
    const M15 = TF_MS.m15;
    for (const ev of breakEvents(c, style, o)) {
      const { X, i, tc, dir } = ev;
      const bars = c.data[X], ms = TF_MS[X], b = bars[i], sess = E.sessionOf(b.time);
      const gi = c.groupIdxAt(b.time);
      if (gi === undefined) continue;
      const g = c.groups[gi];
      if (g.prevIdx < 0 || g.sess !== sess) continue;
      const P = c.groups[g.prevIdx];
      const zkey = `${style.id}|${g.key}|${dir}`;
      if (used.has(zkey)) continue;
      const sw = sweepIn(c, g, P, dir, X, i);
      if (!sw || (b.close - sw.level) * dir <= 0) continue;
      let base;
      if (style.entry === "pullback") { if (i <= sw.first) continue; base = sw.pull; }
      else if (style.entry === "retest") {
        const r = retestOfLevel(c, bars, ms, sw, dir, i);
        if (r < 0) continue;
        base = dir === 1 ? Infinity : -Infinity;
        for (let k = r; k <= i; k++) base = dir === 1 ? Math.min(base, bars[k].low) : Math.max(base, bars[k].high);
      } else base = sw.level;
      tally(style.entry);
      const band = { kind: "level", tf: "m15", lo: Math.min(sw.level, sw.ext), hi: Math.max(sw.level, sw.ext), chochType: c.st[X][i].isChoch ? "CHoCH" : "BOS", formedTime: sw.firstTime };
      const reject = (why) => { tally("x " + why); if (o.diagnose) rejected.push({ style: style.id, time: b.time, sess, dir, zone: band, reason: why }); };
      const f0 = startFacts(c, g);
      const gate = gateAt(c, dir, X, i, tc, f0, style.gate || c.o.breakGate);
      if (!gate.ok) { reject(gate.reason); continue; }
      const plan = planTrade(c, g, X, i, dir, base, base, tc);
      if (plan.no) { reject(plan.no); continue; }
      const f = factsAt(c, X, i, tc), lv = levelsAt(c, tc);
      if (!f) { reject("not enough history"); continue; }
      const conf = sweepFacts(c, f, dir, X, plan.rr, sw, P, lv, true);
      if (f0 && f0.ema15 === dir) conf.push("15m EMA at the killzone start agrees");
      if (f.int15 === dir) conf.push("15m internal structure agrees");
      const grade = c.o.breakGradeMode === "alignment" ? (f.dSw === dir && f.h4Sw === dir && f.h1Sw === dir ? "A+" : "A") : "A";
      const scen0 = K.scenarioAt(c.groups, gi, tc, M15); // how the killzone reacted to the previous one, for the filter
      const skip = skipBy(c, f, dir, grade, { sess, styleId: style.id, execTf: X, confluences: conf, scenario: scen0 ? scen0.label : null, prevCloseLoc: scen0 ? scen0.prevCloseLoc : null, preOpen: sw.preOpen });
      if (skip) { reject("skipped: " + skip); continue; }
      used.add(zkey);
      tally("setup");
      const scen = K.scenarioAt(c.groups, gi, tc, M15);
      setups.push(setupRecord(c, X, i, dir, style, g, sess, zkey, plan, {
        grade, preOpen: sw.preOpen, zone: band,
        sweptLabel: `broke the ${sessName(P.sess)} ${dir === 1 ? "high" : "low"} ${sw.level} and held`,
        scenario: scen ? scen.label : null, prevCloseLoc: scen ? scen.prevCloseLoc : null,
        confluences: conf, points: conf.length, facts: f, factsStart: f0, mode: "break",
      }));
    }
  }

  // Live: the active killzone has broken the previous one and price holds beyond it, waiting for the confirmation.
  function pendingBreaks(c, style, pending) {
    if (style.entry === "breakout") return;
    const bars = c.data.m15, i = bars.length - 1, b = bars[i];
    if (i < 200) return;
    const sess = E.sessionOf(b.time);
    if (!K.TRADABLE.has(sess)) return;
    const gi = c.groupOfBar.get(b.time);
    if (gi === undefined) return;
    const g = c.groups[gi];
    if (g.prevIdx < 0 || g.sess !== sess) return;
    const P = c.groups[g.prevIdx], tc = b.time + TF_MS.m15, f0 = startFacts(c, g);
    for (const dir of [1, -1]) {
      const sw = sweepIn(c, g, P, dir, "m15", i);
      if (!sw || (b.close - sw.level) * dir <= 0) continue;
      const gate = gateAt(c, dir, "m15", i, tc, f0, style.gate || c.o.breakGate);
      const zkey = `${style.id}|${g.key}|${dir}`;
      pending.set(zkey, {
        styleId: style.id, pattern: style.name, dir, zoneKey: zkey, execTf: "m15", price: b.close, distancePct: 0, sess, inKillzone: true,
        zone: { kind: "level", tf: "m15", lo: Math.min(sw.level, sw.ext), hi: Math.max(sw.level, sw.ext), chochType: "BOS", formedTime: sw.firstTime },
        retestTime: sw.firstTime, gateOk: gate.ok,
        waitingFor: gate.ok ? (style.entry === "retest" ? `a return to ${sw.level} and a 5m or 15m CHoCH or BOS ${dir === 1 ? "up" : "down"}` : `a pullback and a 5m or 15m CHoCH or BOS ${dir === 1 ? "up" : "down"}`) : gate.reason,
      });
    }
  }

  // ---------------------------------------------------------------- the entry: wait for the retracement (the trader's rule)
  // After the confirmation (the CHoCH or BOS candle closes) the entry is a limit order where price comes back to:
  //   "close"  the confirmation close itself (entry at once, the rule before 2026-09-24),
  //   "level"  the level the confirmation broke (the retest of the broken structure),
  //   "half"   the middle of the confirmation leg, from the extreme before it (the sweep or the pullback) to the confirmation close.
  // The order waits until the killzone ends. It is cancelled when price reaches the take profit first (the move left without
  // us), and it is never filled when the stop is touched first. A candle that touches the entry and the stop is a loss.
  function entryFor(c, X, i, dir, legExtreme) {
    const b = c.data[X][i], mode = c.o.entryMode, lvl = c.st[X][i].level;
    if (mode === "level" && Number.isFinite(lvl) && (b.close - lvl) * dir > 0 && (lvl - legExtreme) * dir > 0) return lvl;
    if (mode === "half" || mode === "level") return legExtreme + (b.close - legExtreme) / 2;
    return b.close;
  }
  // The end of the killzone that holds time t, by the clock (a running killzone has not got its last candle yet).
  function killzoneEnd(c, t) {
    const s = E.sessionOf(t), step = 5 * MIN;
    let e = Math.floor(t / step) * step;
    for (let k = 0; k < 96 && E.sessionOf(e) === s; k++) e += step;
    return e;
  }
  // From the confirmation candle i: wait for the fill (a "close" entry is filled at once), then the first candle that touches
  // the stop (first) or the target decides. outcome: win, loss, open, or unfilled (with why: target-first, stop-first, expired).
  function simulateEntry(c, X, i, dir, entry, stop, target, rr) {
    const bars = c.data[X];
    if (c.o.entryMode === "close" || entry === bars[i].close) return Object.assign(simulate(c, X, i, dir, stop, target, rr), { fillIdx: i });
    const until = killzoneEnd(c, bars[i].time);
    let k = i + 1;
    for (; k < bars.length; k++) {
      const b = bars[k];
      if (b.time >= until) return { outcome: "unfilled", why: "expired", rGross: 0, resolvedIdx: k, fillIdx: null };
      const fill = dir === 1 ? b.low <= entry : b.high >= entry;
      const tgt = dir === 1 ? b.high >= target : b.low <= target;
      if (!fill) { if (tgt) return { outcome: "unfilled", why: "target-first", rGross: 0, resolvedIdx: k, fillIdx: null }; continue; }
      if (tgt && !(dir === 1 ? b.low <= stop : b.high >= stop)) return { outcome: "unfilled", why: "target-first", rGross: 0, resolvedIdx: k, fillIdx: null }; // cannot tell which came first: no trade
      break;
    }
    if (k >= bars.length) return { outcome: "open", rGross: 0, resolvedIdx: null, fillIdx: null, pending: true };
    const b = bars[k];
    if (dir === 1 ? b.low <= stop : b.high >= stop) return { outcome: "loss", rGross: -1, resolvedIdx: k, exit: "stop", fillIdx: k };
    return Object.assign(simulate(c, X, k, dir, stop, target, rr), { fillIdx: k });
  }
  // The pieces every setup shares, from the confirmation candle i. base: the level the stop goes beyond. legExtreme: where the
  // confirmation leg started (for the retracement entry). Returns null with the reason when a rule says no.
  function planTrade(c, g, X, i, dir, base, legExtreme, tc) {
    const buf = c.o.stopBufferPct, entry = entryFor(c, X, i, dir, legExtreme);
    base = stopBase(c, g, dir, base, entry, tc);
    const stop = dir === 1 ? base * (1 - buf) : base * (1 + buf);
    if ((entry - stop) * dir <= 0) return { no: "stop on the wrong side" };
    const risk = Math.abs(entry - stop);
    if (risk / entry < c.o.minRiskPct) return { no: "stop too tight" };
    if (c.o.maxFeeR > 0 && 2 * c.o.fee * entry / risk > c.o.maxFeeR) return { no: "fee too large for the stop" };
    const target = sweepTarget(c, g, null, entry, risk, dir, tc);
    if (!target) return { no: "no target with enough reward" };
    const block = pathBlock(c, g, dir, entry, risk, target.price, tc);
    if (block) return { no: "a level stands before the target" };
    return { entry, stop, target, risk, rr: Math.abs(target.price - entry) / risk, base };
  }
  function setupRecord(c, X, i, dir, style, g, sess, zkey, plan, extra) {
    const bars = c.data[X], b = bars[i];
    const sim = simulateEntry(c, X, i, dir, plan.entry, plan.stop, plan.target.price, plan.rr);
    const feeR = 2 * c.o.fee * plan.entry / plan.risk, filled = sim.fillIdx !== null && sim.fillIdx !== undefined;
    return Object.assign({
      key: `${g.day}|${sess}|${zkey}`, styleId: style.id, pattern: style.name, execTf: X, dir, sess,
      setupName: style.name, engineVersion: ENGINE_VERSION, strategyStatus: style.liveOnly || (style.id === STYLE_SYSTEM.id && sess !== "London") || STYLES.includes(style) ? "live" : "research",
      time: b.time, entryTime: b.time, entry: plan.entry, stop: plan.stop, target: plan.target.price, targetKind: plan.target.kind, rewardR: plan.rr,
      grossRR: plan.rr, stopMethod: extra?.stopKind || c.o.structStop || "protected", targetMethod: plan.target.kind,
      riskPct: plan.risk / plan.entry, sweepIdx: i, triggerIdx: i, entryIdx: i, resolvedIdx: sim.resolvedIdx,
      entryMode: plan.entry === b.close ? "close" : c.o.entryMode, fillBy: plan.entry === b.close ? null : killzoneEnd(c, b.time), kzEnd: killzoneEnd(c, b.time),
      fillTime: filled ? (sim.fillIdx === i ? b.time + TF_MS[X] : bars[sim.fillIdx].time) : null, unfilled: sim.outcome === "unfilled" ? sim.why : null,
      outcome: sim.outcome, rGross: sim.rGross, rMultiple: sim.outcome === "win" || sim.outcome === "loss" ? sim.rGross - feeR : 0, feeR,
      openR: sim.outcome === "open" && Number.isFinite(sim.openR) ? sim.openR - feeR : null, openAt: sim.outcome === "open" ? sim.openAt || null : null,
      resolvedTime: sim.resolvedIdx !== null && sim.resolvedIdx !== undefined ? bars[sim.resolvedIdx].time : null,
      exitKind: sim.exit === "day end" ? "dayend" : sim.outcome === "unfilled" ? null : sim.exit || null,
      groupKey: g.key, zoneKey: zkey, legStart: plan.base,
    }, extra);
  }

  // ---------------------------------------------------------------- style "killzone-groups"
  // The first moment per coin and killzone whose group is taken (or every group, without rules), as a normal setup record.
  function scanGroups(c, style, o, setups, rejected, tally, used) {
    const rules = c.o.groupRules || null, M15 = TF_MS.m15;
    const list = KG.moments(c, { lastClosedIdx, levelsAt, factsAt }, { fromTime: o.fromTime });
    for (const m of list) {
      const zkey = `${style.id}|${m.day}|${m.sess}`;
      if (used.has(zkey)) continue;
      const rule = rules ? rules[m.group] : { verdict: "take" };
      const bars = c.data[m.tf], i = firstIdxAtOrAfter(bars, m.t - TF_MS[m.tf]), b = bars[i];
      tally("group moment");
      if (!rule || rule.verdict !== "take") {
        tally("x group " + (rule ? rule.verdict : "unknown"));
        if (o.diagnose) rejected.push({ style: style.id, time: b.time, sess: m.sess, dir: m.dir, zone: { kind: "group", tf: m.tf, lo: Math.min(m.entry, m.stop), hi: Math.max(m.entry, m.stop) }, reason: `group ${rule ? rule.verdict : "without a record"}: ${m.group}` });
        continue;
      }
      const stopKey = rule.stop && m.paths[rule.stop] ? rule.stop : "protected", p = m.paths[stopKey];
      const T = KG.targetR(m, stopKey, rule.target || 2.5), stop = m.entry - m.dir * p.risk;
      const gi = c.groupIdxAt(b.time), g = c.groups[gi];
      if (!g) continue;
      used.add(zkey);
      tally("setup");
      const plan = { entry: m.entry, stop, risk: p.risk, rr: T, base: stop, target: { kind: `${Math.round(T * 100) / 100}R`, price: m.entry + m.dir * T * p.risk } };
      setups.push(setupRecord(c, m.tf, i, m.dir, style, g, m.sess, zkey, plan, {
        grade: m.grade, group: m.group, state: m.state, move: KG.groupOf(m).parts.move, stopKind: stopKey, labels: KG.labelsOf(m),
        zone: { kind: "group", tf: m.tf, lo: Math.min(m.entry, stop), hi: Math.max(m.entry, stop), chochType: m.ev, formedTime: b.time },
        scenario: m.kzSoFar, facts: factsAt(c, m.tf, i, m.t), mode: m.kind,
      }));
    }
  }

  // ---------------------------------------------------------------- style "killzone-system" (live since 2026-09-25-a)
  // The first moment per coin and killzone that passes every check of its killzone setup. A moment that fails is recorded (with
  // diagnose) with the checks it failed, never shown. R only: the fee is not counted.
  function scanSystem(c, style, o, setups, rejected, tally, used) {
    const M15 = TF_MS.m15;
    for (const m of KG.moments(c, { lastClosedIdx, levelsAt, factsAt }, { fromTime: o.fromTime })) {
      const sys = KG.systemOf(m);
      if (!sys) continue;
      // London 1H pullback remains available to research, but is not a live setup until its evidence supports it.
      // Keep it out of the live detector rather than deleting the historical/research definition.
      if (style.liveOnly && sys.setup.id === "london-pullback") continue;
      const zkey = `${style.id}|${m.day}|${m.sess}`;
      if (used.has(zkey)) continue;
      const bars = c.data[m.tf], i = firstIdxAtOrAfter(bars, m.t - TF_MS[m.tf]), b = bars[i];
      tally("system moment");
      if (!sys.ok) {
        const failed = sys.checks.filter((x) => !x.pass).map((x) => x.text);
        tally("x " + failed[0]);
        if (o.diagnose) rejected.push({ style: style.id, time: b.time, sess: m.sess, dir: m.dir, zone: { kind: "system", tf: m.tf, lo: Math.min(m.entry, m.stop), hi: Math.max(m.entry, m.stop) }, reason: `${sys.setup.name}: ${failed.join("; ")}` });
        continue;
      }
      const p = m.paths[sys.setup.stop] || m.paths.protected, T = sys.setup.target, stop = m.entry - m.dir * p.risk;
      const g = c.groups[c.groupIdxAt(b.time)];
      if (!g) continue;
      used.add(zkey);
      tally("setup");
      if (Array.isArray(o.placementStudy) && o.placementStudy.length) {
        // Research variants are generated from the exact same entry moment and
        // entry-time paths. They never enter the default live set.
        for (const stopKey of ["protected", "killzone", "nyPm", "previous-day", "previous-4h"]) {
          const path = m.paths[stopKey];
          if (!path || !(path.risk > 0)) continue;
          for (const target of [1.5, 2, 2.5, "level"]) {
            const rr = KG.targetR(m, stopKey, target);
            if (!(rr >= 1.5)) continue;
            const variant = { entry: m.entry, stop: m.entry - m.dir * path.risk, risk: path.risk, rr, base: m.entry - m.dir * path.risk,
              target: { kind: target === "level" ? "structure level" : `${target}R`, price: m.entry + m.dir * rr * path.risk } };
            setups.push(setupRecord(c, m.tf, i, m.dir, { id: `${style.id}:${stopKey}:${target}`, name: sys.setup.name }, g, m.sess,
              `${zkey}|${stopKey}|${target}`, variant, { key: `${zkey}|${stopKey}|${target}`, grade: "A+", setupId: sys.setup.id,
                setupName: sys.setup.name, checks: sys.checks, group: m.group, state: m.state, move: KG.groupOf(m).parts.move,
                stopKind: stopKey, targetMethod: target === "level" ? "structure level" : `${target}R`, studyOnly: true,
                labels: KG.labelsOf(m), held: m.held, swept: m.swept, zone: { kind: "system", tf: m.tf, lo: Math.min(m.entry, variant.stop), hi: Math.max(m.entry, variant.stop), chochType: m.ev, formedTime: b.time },
                scenario: m.kzSoFar, facts: factsAt(c, m.tf, i, m.t), mode: m.kind }));
          }
        }
        continue;
      }
      const plan = { entry: m.entry, stop, risk: p.risk, rr: T, base: stop, target: { kind: `${T}R`, price: m.entry + m.dir * T * p.risk } };
      const rec = setupRecord(c, m.tf, i, m.dir, { id: style.id, name: sys.setup.name }, g, m.sess, zkey, plan, {
        grade: "A+", setupId: sys.setup.id, setupName: sys.setup.name, checks: sys.checks, group: m.group, state: m.state, move: KG.groupOf(m).parts.move,
        stopKind: sys.setup.stop, labels: KG.labelsOf(m), held: m.held, swept: m.swept,
        zone: { kind: "system", tf: m.tf, lo: Math.min(m.entry, stop), hi: Math.max(m.entry, stop), chochType: m.ev, formedTime: b.time },
        scenario: m.kzSoFar, facts: factsAt(c, m.tf, i, m.t), mode: m.kind,
      });
      // R only: the fee is not counted
      rec.feeR = 0;
      if (rec.outcome === "win" || rec.outcome === "loss") rec.rMultiple = rec.rGross;
      setups.push(rec);
    }
  }

  // ---------------------------------------------------------------- style "continuation"
  // The higher timeframe story supports the direction (Daily swing, and the 4H or the 1H swing), price retraces inside the
  // killzone to an important level on the trade's side (a previous killzone high or low, the previous Daily or 4H high or
  // low) and holds it, then a 5m or 15m CHoCH or BOS in the trade direction confirms. No EMA against the trade.
  // Entry on the retracement after the confirmation, stop beyond the retracement extreme, target 1.5R after fees.
  function levelsNear(c, g, tc) {
    const out = [], lv = levelsAt(c, tc);
    let p = g;
    for (let n = 0; n < 2 && p.prevIdx >= 0; n++) {
      p = c.groups[p.prevIdx];
      let hi = -Infinity, lo = Infinity;
      for (const b of p.bars) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); }
      out.push({ kind: `${sessName(p.sess)} high`, price: hi }, { kind: `${sessName(p.sess)} low`, price: lo });
    }
    for (const [k, v] of [["previous Daily high", lv.pdh], ["previous Daily low", lv.pdl], ["previous 4H high", lv.p4h], ["previous 4H low", lv.p4l]]) if (v !== null) out.push({ kind: k, price: v });
    return out;
  }
  function scanContinuation(c, style, o, setups, rejected, tally, used) {
    const M15 = TF_MS.m15, tol = c.o.retestTolPct;
    for (const X of execList(c, style)) {
      const bars = c.data[X], st = c.st[X], ms = TF_MS[X], win = Math.round(c.o.confirmMinutes * MIN / ms);
      for (let i = 200; i < bars.length; i++) {
        const s = st[i];
        if (!s.event) continue;
        const b = bars[i], sess = E.sessionOf(b.time), dir = s.dir;
        if (b.time < o.fromTime || !K.TRADABLE.has(sess)) continue;
        const gi = c.groupIdxAt(b.time);
        if (gi === undefined) continue;
        const g = c.groups[gi];
        if (g.prevIdx < 0 || g.sess !== sess) continue;
        const zkey = `${style.id}|${g.key}|${dir}`;
        if (used.has(zkey)) continue;
        const tc = b.time + ms, k0 = firstIdxAtOrAfter(bars, g.bars[0].time), open = bars[k0] ? bars[k0].open : b.open;
        // the level: on the trade's side of the killzone open, touched and held by a candle inside the killzone before the confirmation
        let touch = null;
        for (const L of levelsNear(c, g, tc)) {
          if ((open - L.price) * dir <= 0) continue;
          for (let r = Math.max(k0, i - win); r < i; r++) {
            const q = bars[r];
            if (dir === 1 ? q.low <= L.price * (1 + tol) && q.close >= L.price * (1 - tol) : q.high >= L.price * (1 - tol) && q.close <= L.price * (1 + tol)) { if (!touch || r < touch.r) touch = { r, L }; break; }
          }
        }
        if (!touch) continue;
        tally("retrace to a level then a break");
        const band = { kind: "level", tf: "m15", lo: touch.L.price, hi: touch.L.price, chochType: s.isChoch ? "CHoCH" : "BOS", formedTime: bars[touch.r].time };
        const reject = (why) => { tally("x " + why); if (o.diagnose) rejected.push({ style: style.id, time: b.time, sess, dir, zone: band, reason: why }); };
        const f = factsAt(c, X, i, tc);
        if (!f) { reject("not enough history"); continue; }
        if (f.dSw !== dir) { reject("the Daily swing does not support the direction"); continue; }
        if (f.h4Sw !== dir && f.h1Sw !== dir) { reject("neither the 4H nor the 1H swing supports the direction"); continue; }
        if (f.ema15 === -dir || f.ema5 === -dir) { reject("an EMA is against the trade"); continue; }
        if (c.o.contGate === "strict" && !(f.h4Sw === dir && f.h1Sw === dir && f.ema15 === dir && f.ema5 === dir)) { reject("the 4H, the 1H and both EMAs do not all agree"); continue; }
        let ext = dir === 1 ? Infinity : -Infinity;
        for (let k = touch.r; k <= i; k++) ext = dir === 1 ? Math.min(ext, bars[k].low) : Math.max(ext, bars[k].high);
        const plan = planTrade(c, g, X, i, dir, ext, ext, tc);
        if (plan.no) { reject(plan.no); continue; }
        const conf = sweepFacts(c, f, dir, X, plan.rr, { ext, prevHigh: 0, prevLow: 0 }, c.groups[g.prevIdx], levelsAt(c, tc), true);
        conf.unshift(`held the ${touch.L.kind}`);
        const grade = f.dSw === dir && f.h4Sw === dir && f.h1Sw === dir && f.ema15 === dir && f.ema5 === dir ? "A+" : "A";
        const scen0 = K.scenarioAt(c.groups, gi, tc, M15); // how the killzone reacted to the previous one, for the filter
      const skip = skipBy(c, f, dir, grade, { sess, styleId: style.id, execTf: X, confluences: conf, scenario: scen0 ? scen0.label : null, prevCloseLoc: scen0 ? scen0.prevCloseLoc : null });
        if (skip) { reject("skipped: " + skip); continue; }
        used.add(zkey); tally("setup");
        const scen = K.scenarioAt(c.groups, gi, tc, M15);
        setups.push(setupRecord(c, X, i, dir, style, g, sess, zkey, plan, {
          grade, zone: band, sweptLabel: `came back to the ${touch.L.kind} ${+touch.L.price.toPrecision(6)} and held`,
          scenario: scen ? scen.label : null, prevCloseLoc: scen ? scen.prevCloseLoc : null, confluences: conf, points: conf.length,
          facts: f, factsStart: startFacts(c, g), mode: "cont", level: touch.L,
        }));
      }
    }
  }

  // ---------------------------------------------------------------- style "4H POI reversal"
  // Price reaches an obvious higher timeframe point of interest (the previous Daily or week high or low, the last 4H swing
  // high or low) and trades into it. The 1H then makes a clear CHoCH away from it, and inside a
  // killzone a 5m or 15m CHoCH or BOS confirms the new direction. The 4H and the 1H do not have to agree at the start.
  // Entry on the retracement after the confirmation, stop beyond the extreme price reached at the POI, target 1.5R after fees.
  function poisAt(c, tc) {
    const out = [], lv = levelsAt(c, tc), d = c.data.d, id = lastClosedIdx(d, TF_MS.d, tc);
    // obvious levels only: the previous 4H candle is touched every few hours, it is not a point of interest
    for (const [k, v, side] of [["previous Daily high", lv.pdh, 1], ["previous Daily low", lv.pdl, -1]]) if (v !== null) out.push({ kind: k, price: v, side, major: true });
    if (id >= 0) {
      const monday = (t) => { const x = new Date(t); const dow = (x.getUTCDay() + 6) % 7; return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate() - dow); };
      const thisWeek = monday(tc), lastWeek = thisWeek - 7 * TF_MS.d;
      let hi = null, lo = null;
      for (let k = id; k >= 0 && d[k].time >= lastWeek; k--) if (d[k].time < thisWeek) { hi = hi === null ? d[k].high : Math.max(hi, d[k].high); lo = lo === null ? d[k].low : Math.min(lo, d[k].low); }
      if (hi !== null) out.push({ kind: "previous week high", price: hi, side: 1, major: true }, { kind: "previous week low", price: lo, side: -1, major: true });
    }
    const i4 = lastClosedIdx(c.data.h4, TF_MS.h4, tc), sw = c.sw.h4;
    if (i4 >= 0) {
      let hi = null, lo = null;
      for (let k = sw.labels.length - 1; k >= 0 && (hi === null || lo === null); k--) {
        const l = sw.labels[k];
        if (l.confirmedAt > i4) continue;
        if (hi === null && ["HH", "LH", "High"].includes(l.text)) hi = l;
        if (lo === null && ["HL", "LL", "Low"].includes(l.text)) lo = l;
      }
      if (hi) out.push({ kind: "4H swing high", price: hi.price, side: 1, major: false });
      if (lo) out.push({ kind: "4H swing low", price: lo.price, side: -1, major: false });
    }
    return out;
  }
  function scanPoi(c, style, o, setups, rejected, tally, used) {
    const M15 = TF_MS.m15, H1 = TF_MS.h1, h1 = c.data.h1, st1 = c.st.h1, look = c.o.poiHours * HOUR;
    for (const X of execList(c, style)) {
      const bars = c.data[X], st = c.st[X], ms = TF_MS[X];
      for (let i = 200; i < bars.length; i++) {
        const s = st[i];
        if (!s.event) continue;
        const b = bars[i], sess = E.sessionOf(b.time), dir = s.dir;
        if (b.time < o.fromTime || !K.TRADABLE.has(sess)) continue;
        const gi = c.groupIdxAt(b.time);
        if (gi === undefined) continue;
        const g = c.groups[gi];
        if (g.sess !== sess) continue;
        const tc = b.time + ms;
        // the last 1H CHoCH in the trade direction that closed before tc, within the look-back
        const j1 = lastClosedIdx(h1, H1, tc);
        let jc = -1;
        for (let j = j1; j >= 0 && h1[j].time + H1 > tc - look; j--) if (st1[j].event && st1[j].isChoch && st1[j].dir === dir) { jc = j; break; }
        if (jc < 0) continue;
        // the POI price traded into before that 1H CHoCH: for a long a support below (side -1), for a short a resistance above
        const pois = poisAt(c, h1[jc].time).filter((p) => p.side === -dir);
        let hit = null;
        for (let j = jc; j >= 0 && h1[j].time > h1[jc].time - look; j--) {
          const q = h1[j];
          for (const p of pois) if (dir === 1 ? q.low <= p.price : q.high >= p.price) { if (!hit || (p.major && !hit.p.major)) hit = { p, j }; }
          if (hit) break;
        }
        if (!hit) continue;
        const zkey = `${style.id}|${hit.p.kind}|${h1[hit.j].time}|${dir}`;
        if (used.has(zkey)) continue;
        tally("POI, 1H CHoCH, then a break");
        const band = { kind: "poi", tf: "h4", lo: hit.p.price, hi: hit.p.price, chochType: s.isChoch ? "CHoCH" : "BOS", formedTime: h1[hit.j].time };
        const reject = (why) => { tally("x " + why); if (o.diagnose) rejected.push({ style: style.id, time: b.time, sess, dir, zone: band, reason: why }); };
        const f = factsAt(c, X, i, tc);
        if (!f) { reject("not enough history"); continue; }
        // the extreme reached at the POI, from the interaction to the confirmation
        let ext = dir === 1 ? Infinity : -Infinity;
        for (let j = hit.j; j <= j1; j++) ext = dir === 1 ? Math.min(ext, h1[j].low) : Math.max(ext, h1[j].high);
        for (let k = firstIdxAtOrAfter(bars, h1[j1].time + H1); k <= i; k++) ext = dir === 1 ? Math.min(ext, bars[k].low) : Math.max(ext, bars[k].high);
        let leg = dir === 1 ? Infinity : -Infinity;
        for (let k = Math.max(0, i - Math.round(4 * HOUR / ms)); k <= i; k++) leg = dir === 1 ? Math.min(leg, bars[k].low) : Math.max(leg, bars[k].high);
        const plan = planTrade(c, g, X, i, dir, ext, leg, tc);
        if (plan.no) { reject(plan.no); continue; }
        const conf = [`reached the ${hit.p.kind}`, "1H CHoCH after the POI"];
        if (f.ema15 === dir && f.ema5 === dir) conf.push("15m and 5m EMA agree");
        if (f.h1Int === dir) conf.push("1H internal agrees");
        if (f.dSw === dir) conf.push("Daily swing agrees");
        const grade = hit.p.major && f.ema5 === dir && f.ema15 !== -dir ? "A+" : "A";
        const scen0 = K.scenarioAt(c.groups, gi, tc, M15); // how the killzone reacted to the previous one, for the filter
      const skip = skipBy(c, f, dir, grade, { sess, styleId: style.id, execTf: X, confluences: conf, scenario: scen0 ? scen0.label : null, prevCloseLoc: scen0 ? scen0.prevCloseLoc : null });
        if (skip) { reject("skipped: " + skip); continue; }
        used.add(zkey); tally("setup");
        const scen = K.scenarioAt(c.groups, gi, tc, M15);
        setups.push(setupRecord(c, X, i, dir, style, g, sess, zkey, plan, {
          grade, zone: band, sweptLabel: `reached the ${hit.p.kind} ${+hit.p.price.toPrecision(6)}, then a 1H CHoCH`,
          scenario: scen ? scen.label : null, prevCloseLoc: scen ? scen.prevCloseLoc : null, confluences: conf, points: conf.length,
          facts: f, factsStart: startFacts(c, g), mode: "poi", poi: hit.p,
        }));
      }
    }
  }

  // Runs the styles over the 5m and 15m candles from time `fromTime` and returns the setups.
  // opts.diagnose adds the rejected near-misses. The funnel counts how many candidates each rule removed.
  function scan(c, styles, opts) {
    const o = Object.assign({ fromTime: 0, diagnose: false }, opts);
    const setups = [], rejected = [], funnel = {};
    const tally = (k) => { funnel[k] = (funnel[k] || 0) + 1; };
    const M15 = TF_MS.m15;
    const used = new Set();
    for (const style of styles) {
      if (style.kind === "sweep") { scanSweep(c, style, o, setups, rejected, tally, used); continue; }
      if (style.kind === "break") { scanBreak(c, style, o, setups, rejected, tally, used); continue; }
      if (style.kind === "cont") { scanContinuation(c, style, o, setups, rejected, tally, used); continue; }
      if (style.kind === "poi") { scanPoi(c, style, o, setups, rejected, tally, used); continue; }
      if (style.kind === "groups") { scanGroups(c, style, o, setups, rejected, tally, used); continue; }
      if (style.kind === "system") { scanSystem(c, style, o, setups, rejected, tally, used); continue; }
      const zones = linkedZones(c, style);
      const ageMs = c.o.ageDays[style.legTf] * 86400000;
      // every confirmation candidate on either timeframe, oldest first. On a tie the 15m one wins.
      const events = [];
      for (const X of execList(c, style)) {
        const bars = c.data[X], st = c.st[X], ms = TF_MS[X];
        for (let i = 200; i < bars.length; i++) {
          if (!st[i].event) continue;
          const b = bars[i];
          if (b.time < o.fromTime || !K.TRADABLE.has(E.sessionOf(b.time))) continue;
          events.push({ X, i, tc: b.time + ms, dir: st[i].dir });
        }
      }
      events.sort((a, b) => a.tc - b.tc || (a.X === "m15" ? -1 : 1));
      for (const ev of events) {
        const { X, i, tc, dir } = ev;
        const bars = c.data[X], ms = TF_MS[X], b = bars[i];
        const sess = E.sessionOf(b.time);
        for (const z of activeZones(zones, tc, ageMs)) {
          if (z.dir !== dir || tc < z.chochTime) continue;
          const r = findRetest(c, z, i, X, ageMs);
          if (r < 0) continue;
          const zkey = style.id + "|" + z.kind + z.tf + z.formedTime;
          if (used.has(zkey)) continue;
          tally("confirmed after a retest");
          const reject = (why) => { tally("x " + why); if (o.diagnose) rejected.push({ style: style.id, time: b.time, sess, dir, zone: z, reason: why }); };
          const gate = gateAt(c, dir, X, i, tc);
          if (c.o.requireGate && !gate.ok) { reject(gate.reason); continue; }
          let rx = dir === 1 ? Infinity : -Infinity;
          for (let k = r; k <= i; k++) rx = dir === 1 ? Math.min(rx, bars[k].low) : Math.max(rx, bars[k].high);
          const gi = c.groupIdxAt(b.time);
          const entry = b.close, stop = stopFor(c, z, style, dir, rx);
          if ((entry - stop) * dir <= 0) { reject("stop on the wrong side"); continue; }
          const risk = Math.abs(entry - stop);
          if (risk / entry < c.o.minRiskPct) { reject("stop too tight"); continue; }
          const levels = levelsAt(c, tc);
          const target = targetFor(c, z, entry, risk, dir, tc, levels, gi);
          if (!target) { reject("no target with enough reward"); continue; }
          const rr = Math.abs(target.price - entry) / risk;
          const scen = gi !== undefined ? K.scenarioAt(c.groups, gi, tc, M15) : null;
          const conf = confluencesFor(c, z, dir, tc, scen, rr, target, levels, X);
          if (c.o.requireOverlap && !conf.includes("order block and FVG overlap")) { reject("no order block and FVG overlap"); continue; }
          if (conf.length < c.o.minPoints) { reject("too few confluence points"); continue; }
          const grade = conf.length >= c.o.gradeThreshold ? "A+" : "A";
          const sim = simulate(c, X, i, dir, stop, target.price, rr);
          const feeR = 2 * c.o.fee * entry / risk;
          used.add(zkey);
          tally("setup");
          const g = gi !== undefined ? c.groups[gi] : null;
          setups.push({
            key: `${g ? g.day : ""}|${sess}|${zkey}`, styleId: style.id, pattern: style.name, execTf: X, dir, grade, sess,
            time: b.time, entryTime: b.time, entry, stop, target: target.price, targetKind: target.kind, rewardR: rr,
            riskPct: risk / entry, sweepIdx: r, triggerIdx: i, entryIdx: i, resolvedIdx: sim.resolvedIdx,
            outcome: sim.outcome, rGross: sim.rGross, rMultiple: sim.outcome === "open" ? 0 : sim.rGross - feeR, feeR,
            resolvedTime: sim.resolvedIdx !== null ? bars[sim.resolvedIdx].time : null,
        exitKind: sim.exit === "day end" ? "dayend" : sim.exit || null,
            zone: { kind: z.kind, tf: z.tf, lo: z.lo, hi: z.hi, chochType: z.chochType, formedTime: z.formedTime },
            sweptLabel: `${z.kind} ${z.tf.toUpperCase()} ${z.lo} to ${z.hi}`,
            scenario: scen ? scen.label : null, prevCloseLoc: scen ? scen.prevCloseLoc : null,
            confluences: conf, points: conf.length, groupKey: g ? g.key : null, zoneKey: zkey,
          });
        }
      }
    }
    // Killzone styles: when two styles fire in the same killzone, same direction, the style listed first wins (its order is its priority).
    const prio = new Map(styles.map((st, k) => [st.id, k]));
    const kz = setups.filter((s) => s.mode !== undefined), rest = setups.filter((s) => s.mode === undefined);
    const bestPrio = new Map();
    for (const s of kz) { const k = s.groupKey + "|" + s.dir, p = prio.get(s.styleId); if (!bestPrio.has(k) || p < bestPrio.get(k)) bestPrio.set(k, p); }
    const kept = kz.filter((s) => prio.get(s.styleId) === bestPrio.get(s.groupKey + "|" + s.dir));
    // One trade per confirmation candle. Several zones can be retested by the same CHoCH, the best one is kept.
    const best = new Map();
    for (const s of rest) {
      const k = `${s.execTf}|${s.time}|${s.dir}`, cur = best.get(k);
      if (!cur) best.set(k, Object.assign(s, { zonesTouched: 1 }));
      else {
        cur.zonesTouched++;
        if (s.points > cur.points || (s.points === cur.points && s.rewardR > cur.rewardR)) best.set(k, Object.assign(s, { zonesTouched: cur.zonesTouched }));
      }
    }
    if (Array.isArray(o.placementStudy) && o.placementStudy.length) return { setups: setups.sort((a, b) => a.time - b.time), rejected, funnel };
    const unique = [...best.values(), ...kept].sort((a, b) => a.time - b.time);
    return { setups: unique, rejected, funnel };
  }

  // What is forming on the newest closed candles: zones price has just retested and is waiting on a
  // confirmation ("pending"), and valid zones price has not reached yet but is near ("watching").
  function snapshotNow(c, styles, opts) {
    const o = Object.assign({ nearPct: 0.02 }, opts);
    const pending = new Map(), watching = new Map();
    for (const style of styles) {
      if (style.kind === "sweep") { pendingSweeps(c, style, pending); continue; }
      if (style.kind === "break") { pendingBreaks(c, style, pending); continue; }
      if (style.kind === "cont" || style.kind === "poi" || style.kind === "groups" || style.kind === "system") continue; // these show once they confirm
      const zones = linkedZones(c, style);
      const ageMs = c.o.ageDays[style.legTf] * 86400000;
      for (const X of execList(c, style)) {
        const bars = c.data[X], ms = TF_MS[X];
        if (bars.length < 300) continue;
        const i = bars.length - 1, b = bars[i], tc = b.time + ms, price = b.close;
        const sess = E.sessionOf(b.time), inKillzone = K.TRADABLE.has(sess);
        for (const z of activeZones(zones, tc, ageMs)) {
          if (tc < z.chochTime) continue;
          const zkey = style.id + "|" + z.kind + z.tf + z.formedTime;
          const dist = price > z.hi ? (price - z.hi) / price : price < z.lo ? (z.lo - price) / price : 0;
          const base = { styleId: style.id, pattern: style.name, dir: z.dir, zone: { kind: z.kind, tf: z.tf, lo: z.lo, hi: z.hi, chochType: z.chochType, formedTime: z.formedTime }, zoneKey: zkey, price, distancePct: dist, sess: inKillzone ? sess : null, inKillzone };
          const r = findRetest(c, z, i, X, ageMs);
          if (r >= 0) {
            const gate = gateAt(c, z.dir, X, i, tc);
            const item = Object.assign(base, { execTf: X, retestTime: bars[r].time, gateOk: gate.ok, waitingFor: gate.ok ? "a 5m or 15m CHoCH or BOS in the trade direction" : gate.reason });
            const prev = pending.get(zkey);
            if (!prev || (!prev.gateOk && item.gateOk)) pending.set(zkey, item);
          } else if (dist <= o.nearPct && !watching.has(zkey)) watching.set(zkey, Object.assign(base, { execTf: X }));
        }
      }
    }
    return { pending: [...pending.values()], watching: [...watching.values()].filter((w) => !pending.has(w.zoneKey)) };
  }

  // The best setup (most confluence points) in each killzone for each coin, like a trader who takes one trade per killzone.
  function bestPerKillzone(setups) {
    const best = new Map();
    for (const s of setups) {
      const cur = best.get(s.groupKey);
      if (!cur || s.points > cur.points) best.set(s.groupKey, s);
    }
    return [...best.values()].sort((a, b) => a.time - b.time);
  }

  const ENGINE_VERSION = "2026-09-25-a";
  return { applyApproved, approved, liveStyles, effectiveOptions, simulate, simulateEntry, dayEndUtc, ENGINE_VERSION, STYLES, STYLES_EXTRA, STYLES_ALL, STYLE_CONTINUATION, STYLE_POI, STYLE_GROUPS, STYLE_SYSTEM, STYLE_SWEEP, STYLES_ZONES, DEFAULTS, TF_MS, prepare, scan, snapshotNow, bestPerKillzone, lastClosedIdx, activeZones, linkedZones, gateAt, levelsAt, factsAt };
});
