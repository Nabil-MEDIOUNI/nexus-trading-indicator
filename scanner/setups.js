// Setup engine. Styles are short configs, this file runs any style on the market map.
// Used unchanged by the Binance backtest and the live Kraken scan, so both see the same thing.
//
// The default style (killzone-sweep) uses no order blocks and no FVGs. A setup needs, in order:
//   1. the current killzone (London, NY AM or NY PM) pierces the previous killzone's low (long) or high (short)
//   2. a 5m or 15m CHoCH in the trade direction closes inside the same killzone, back inside the previous range.
//      Both timeframes are watched together. The first confirmation wins, one trade per killzone per direction.
//   3. the gate: the 1H swing agrees with the trade and neither the 15m nor the 5m EMA is against it
//   4. a stop just beyond the sweep extreme, and a target of 1.5R. A setup is skipped when the round-trip fee would cost more than 0.15R.
//   Grade: A+ when the 4H swing is not with the trade (the subset that did better in both halves of the backtest), otherwise A.
// The old order block and FVG styles are kept as STYLES_ZONES for research only.
// Everything is computed from closed candles only.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./engine.js"), require("./zones.js"), require("./killzones.js"));
  else root.NexusSetups = factory(root.NexusEngine, root.NexusZones, root.NexusKillzones);
})(typeof self !== "undefined" ? self : this, function (E, Z, K) {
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
    holdMode: "same-day",  // "same-day": no overnight, an unresolved trade is closed at 16:00 New York the same day. "hours": run up to maxHoldHours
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
    fixedRR: 1.5,
    capRR: 2,              // sweep style, targetMode "capped": the target is the level but never farther than this many R
    maxFeeR: 0.15,         // sweep style: skip a setup when the round-trip fee would cost more than this share of R (0 = off)
    gradeMode: "h4against", // sweep style: A+ when the 4H swing is not with the trade (the subset that did better in both halves), else A. "points" counts facts instead
    sweepMode: "reversal", // sweep style: "reversal" (pierce then back inside), "continuation" (break and hold) or "both"
    breakGate: "ema15start+h1sw", // break styles: the 15m EMA at the killzone start agrees (the study: it predicts which side gets broken) and the 1H swing agrees
    breakConfirm: "any",   // break styles: "any" (CHoCH or BOS) or "choch"
    breakGradeMode: "alignment", // break styles: A+ when the Daily, 4H and 1H swing all agree with the trade, else A
    retestTolPct: 0.0005,  // level retest style: how close to the broken level a wick must come, share of price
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
  const STYLES_ALL = [STYLE_SWEEP, STYLE_RETEST, STYLE_CONT, STYLE_BREAKOUT];
  // Scanned by default: the sweep, and the level retest (the least bad of the break styles, the best gross result, see docs/research/what-blocks-an-edge.md).
  // The other two lost more than the sweep after fees and stay available for research.
  const STYLES = [STYLE_SWEEP, STYLE_RETEST];
  const STYLES_EXTRA = [STYLE_CONT, STYLE_BREAKOUT];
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

  // data: { m5, m15, h1, h4, d } closed candles. Builds everything that does not depend on the moment.
  function prepare(data, opts) {
    const o = Object.assign({}, DEFAULTS, opts);
    const c = { o, data };
    c.st = {}; c.sw = {}; c.ema = {};
    for (const tf of ["m5", "m15", "h1", "h4"]) c.st[tf] = E.internalStructureSeries(data[tf], 1);
    for (const tf of ["h1", "h4", "d"]) c.sw[tf] = E.swingStructureSeries(data[tf], 10);
    for (const tf of ["m5", "m15", "h4"]) c.ema[tf] = E.emaChannelSeries(data[tf]);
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
    };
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

  // The moment New York day trading ends (16:00 New York, after the NY PM killzone) for the day of candle i.
  function dayEndUtc(t) {
    const off = E.nyOffsetHours(t), local = t - off * HOUR;
    return Math.floor(local / (24 * HOUR)) * 24 * HOUR + 16 * HOUR + off * HOUR;
  }
  function simulate(c, X, i, dir, stop, target, rr) {
    const bars = c.data[X], ms = TF_MS[X], sameDay = c.o.holdMode === "same-day";
    const endUtc = sameDay ? dayEndUtc(bars[i].time) : 0;
    const end = Math.min(bars.length - 1, sameDay ? firstIdxAtOrAfter(bars, endUtc - ms + 1) - 1 : i + Math.round(c.o.maxHoldHours * HOUR / ms));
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
    return { outcome: "open", rGross: 0, resolvedIdx: null };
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
    return { level, ext, pull, firstTime, first, prevHigh: ph, prevLow: pl };
  }

  function sweepTarget(c, g, sw, entry, risk, dir, tc) {
    if (c.o.targetMode === "fixed") return { kind: `${c.o.fixedRR}R`, price: entry + dir * c.o.fixedRR * risk };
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
      if (r < c.o.minRR) continue;
      // capped: a real level must exist at minRR or more, but the target is never farther than capRR
      if (c.o.targetMode === "capped" && r > c.o.capRR) return { kind: `${c.o.capRR}R toward ${t.kind}`, price: entry + dir * c.o.capRR * risk };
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
        events.push({ X, i, tc: b.time + ms, dir: st[i].dir });
      }
    }
    return events.sort((a, b) => a.tc - b.tc || (a.X === "m15" ? -1 : 1));
  }

  function scanSweep(c, style, o, setups, rejected, tally, used) {
    const M15 = TF_MS.m15;
    for (const ev of sweepEvents(c, style, o)) {
      const { X, i, tc, dir } = ev;
      const bars = c.data[X], b = bars[i], sess = E.sessionOf(b.time);
      const gi = c.groupOfBar.get(Math.floor(b.time / M15) * M15);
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
      const entry = b.close, buf = c.o.stopBufferPct;
      const base = cont ? sw.pull : sw.ext;
      const stop = dir === 1 ? base * (1 - buf) : base * (1 + buf);
      if ((entry - stop) * dir <= 0) { reject("stop on the wrong side"); continue; }
      const risk = Math.abs(entry - stop);
      if (risk / entry < c.o.minRiskPct) { reject("stop too tight"); continue; }
      if (c.o.maxFeeR > 0 && 2 * c.o.fee * entry / risk > c.o.maxFeeR) { reject("fee too large for the stop"); continue; }
      const target = sweepTarget(c, g, sw, entry, risk, dir, tc);
      if (!target) { reject("no target with enough reward"); continue; }
      const rr = Math.abs(target.price - entry) / risk;
      const f = factsAt(c, X, i, tc), lv = levelsAt(c, tc);
      if (!f) { reject("not enough history"); continue; }
      const conf = sweepFacts(c, f, dir, X, rr, sw, P, lv, cont);
      if (conf.length < c.o.minPoints) { reject("too few confluence points"); continue; }
      const grade = c.o.gradeMode === "points" ? (conf.length >= c.o.gradeThreshold ? "A+" : "A") : (f.h4Sw !== dir ? "A+" : "A");
      const sim = simulate(c, X, i, dir, stop, target.price, rr);
      const feeR = 2 * c.o.fee * entry / risk;
      used.add(zkey);
      tally("setup");
      const scen = K.scenarioAt(c.groups, gi, tc, M15);
      setups.push({
        key: `${g.day}|${sess}|${zkey}`, styleId: style.id, pattern: style.name, execTf: X, dir, grade, sess,
        time: b.time, entryTime: b.time, entry, stop, target: target.price, targetKind: target.kind, rewardR: rr,
        riskPct: risk / entry, sweepIdx: i, triggerIdx: i, entryIdx: i, resolvedIdx: sim.resolvedIdx,
        outcome: sim.outcome, rGross: sim.rGross, rMultiple: sim.outcome === "open" ? 0 : sim.rGross - feeR, feeR,
        resolvedTime: sim.resolvedIdx !== null ? bars[sim.resolvedIdx].time : null,
        zone: { kind: "sweep", tf: "m15", lo: Math.min(sw.level, sw.ext), hi: Math.max(sw.level, sw.ext), chochType: "CHoCH", formedTime: sw.firstTime },
        sweptLabel: cont ? `broke the ${sessName(P.sess)} ${dir === 1 ? "high" : "low"} ${sw.level} and held` : `swept the ${sessName(P.sess)} ${dir === 1 ? "low" : "high"} ${sw.level}`,
        scenario: scen ? scen.label : null, prevCloseLoc: scen ? scen.prevCloseLoc : null,
        confluences: conf, points: conf.length, groupKey: g.key, zoneKey: zkey,
        facts: f, factsStart: startFacts(c, g), mode, legStart: base,
      });
      }
    }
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
        events.push({ X, i, tc: b.time + ms, dir: st[i].dir });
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
      const gi = c.groupOfBar.get(Math.floor(b.time / M15) * M15);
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
      const entry = b.close, buf = c.o.stopBufferPct;
      const stop = dir === 1 ? base * (1 - buf) : base * (1 + buf);
      if ((entry - stop) * dir <= 0) { reject("stop on the wrong side"); continue; }
      const risk = Math.abs(entry - stop);
      if (risk / entry < c.o.minRiskPct) { reject("stop too tight"); continue; }
      if (c.o.maxFeeR > 0 && 2 * c.o.fee * entry / risk > c.o.maxFeeR) { reject("fee too large for the stop"); continue; }
      const target = sweepTarget(c, g, sw, entry, risk, dir, tc);
      if (!target) { reject("no target with enough reward"); continue; }
      const rr = Math.abs(target.price - entry) / risk;
      const f = factsAt(c, X, i, tc), lv = levelsAt(c, tc);
      if (!f) { reject("not enough history"); continue; }
      const conf = sweepFacts(c, f, dir, X, rr, sw, P, lv, true);
      if (f0 && f0.ema15 === dir) conf.push("15m EMA at the killzone start agrees");
      if (f.int15 === dir) conf.push("15m internal structure agrees");
      const grade = c.o.breakGradeMode === "alignment" ? (f.dSw === dir && f.h4Sw === dir && f.h1Sw === dir ? "A+" : "A") : "A";
      const sim = simulate(c, X, i, dir, stop, target.price, rr);
      const feeR = 2 * c.o.fee * entry / risk;
      used.add(zkey);
      tally("setup");
      const scen = K.scenarioAt(c.groups, gi, tc, M15);
      setups.push({
        key: `${g.day}|${sess}|${zkey}`, styleId: style.id, pattern: style.name, execTf: X, dir, grade, sess,
        time: b.time, entryTime: b.time, entry, stop, target: target.price, targetKind: target.kind, rewardR: rr,
        riskPct: risk / entry, sweepIdx: i, triggerIdx: i, entryIdx: i, resolvedIdx: sim.resolvedIdx,
        outcome: sim.outcome, rGross: sim.rGross, rMultiple: sim.outcome === "open" ? 0 : sim.rGross - feeR, feeR,
        resolvedTime: sim.resolvedIdx !== null ? bars[sim.resolvedIdx].time : null,
        zone: band,
        sweptLabel: `broke the ${sessName(P.sess)} ${dir === 1 ? "high" : "low"} ${sw.level} and held`,
        scenario: scen ? scen.label : null, prevCloseLoc: scen ? scen.prevCloseLoc : null,
        confluences: conf, points: conf.length, groupKey: g.key, zoneKey: zkey,
        facts: f, factsStart: f0, mode: "break", legStart: base,
      });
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
          const gi = c.groupOfBar.get(Math.floor(b.time / M15) * M15);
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

  const ENGINE_VERSION = "2026-09-20-a";
  return { simulate, dayEndUtc, ENGINE_VERSION, STYLES, STYLES_EXTRA, STYLES_ALL, STYLES_ZONES, DEFAULTS, TF_MS, prepare, scan, snapshotNow, bestPerKillzone, lastClosedIdx, activeZones, linkedZones, gateAt, levelsAt };
});
