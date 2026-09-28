// Killzone groups (docs/cockpit.md "The killzone group system"): every 5m or 15m CHoCH / BOS inside London, NY AM and NY PM,
// read on closed candles only, named by the Nexus group it belongs to and labelled so groups can be compared and improved.
// Pure: the detector (style "killzone-groups"), the group backtest (tools/group-backtest.js) and the study
// (research/killzone-matrix.js) all use this one file, so what is studied is exactly what would be traded.
//
// A moment:
//   entry     the close of the CHoCH / BOS candle, after the killzone's first 30 minutes
//   move      reversal (a level on the other side swept and reclaimed), continuation (a level on the trade side broken and held),
//             both, or range (neither). Levels: the previous killzone, the one before it, Asia, the previous NY PM, the previous
//             day, the previous 4H candle, the previous week, the latest equal high / low, all known at the killzone open
//   state     trend (4H and 1H swing both with the trade, 4H not choppy), pullback (both against), sideways (4H choppy), mixed
//   group     killzone | what the previous killzone did | what this killzone did so far | move | state
//   stops     protected: the extreme of the leg that made the break (from the broken pivot to the confirmation)
//             killzone: beyond the killzone's own extreme on the stop side so far (the sweep for a reversal)
//             nyPm: beyond the previous NY PM high / low, when it lies beyond the protected stop and within 4 times its risk
//   path      per stop: how far price went in favour before the stop was touched, as a timeline, what happened in the 12 hours
//             after a stop, and the close at the end of the horizon (48 hours). One candle touching both counts the stop.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"), require("./killzone-compare.js"));
  else root.NexusKillzoneGroups = factory(root.NexusMarket, root.NexusKillzoneCompare);
})(typeof self !== "undefined" ? self : this, function (E, K) {
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY, M5 = 5 * MIN, M15 = 15 * MIN, H4 = 4 * HOUR;
  const TFMS = { m5: M5, m15: M15 };
  // killzone lengths by the clock (market.js sessions): the end never depends on which candles exist yet
  const KZ_LEN = { London: 3 * HOUR, NYAM: 90 * MIN, NYPM: 150 * MIN };
  const DEFAULTS = { minMinutes: 30, horizonMs: 48 * HOUR, minRisk: 0.0015, afterStopMs: 12 * HOUR, nyPmMaxRisk: 4, choppy: 0.13 };
  const LEVELS = ["prevKz", "twoBack", "asia", "nyPm", "pd", "p4h", "pw", "eq"];
  // the levels that decide the move (reversal, continuation, both, range). The previous 4H candle is recorded and labelled but does
  // not change the move: with it the validated rules did no better on four years (docs/cockpit.md, the killzone group system).
  const MOVE_LEVELS = LEVELS.filter((k) => k !== "p4h");
  const LEVEL_NAMES = { prevKz: "the previous killzone", twoBack: "the killzone before it", asia: "Asia", nyPm: "the previous NY PM", pd: "the previous day", p4h: "the previous 4H candle", pw: "the previous week", eq: "an equal high / low" };
  const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
  const rel = (v, dir) => (v == null || v === 0 ? 0 : v === dir ? 1 : -1);

  // Weekly candles from daily ones (weeks start Monday 00:00 UTC, like the TradingView crypto weekly).
  function weeksOf(days) {
    const out = [];
    for (const b of days) {
      const start = Math.floor((b.time - 4 * DAY) / WEEK) * WEEK + 4 * DAY, last = out[out.length - 1];
      if (last && last.time === start) { last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low); last.close = b.close; }
      else out.push({ time: start, open: b.open, high: b.high, low: b.low, close: b.close, volume: 0 });
    }
    return out;
  }
  // Equal highs and lows like the indicator (nexus-overlay.js): 3-bar pivots within 0.1 ATR(200) of the previous pivot, with the
  // time each was known.
  function equalLevels(c, size = 3, thr = 0.1, atrLen = 200) {
    const atr = new Array(c.length).fill(null); let rma = null, sum = 0;
    for (let i = 0; i < c.length; i++) {
      const tr = i ? Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close)) : c[i].high - c[i].low;
      if (i < atrLen) { sum += tr; if (i === atrLen - 1) rma = sum / atrLen; } else rma = (rma * (atrLen - 1) + tr) / atrLen;
      atr[i] = i >= atrLen - 1 ? rma : null;
    }
    const out = [], hi = { level: null }, lo = { level: null };
    let leg = 0, prevLeg = 0;
    for (let i = size; i < c.length; i++) {
      let hh = -Infinity, ll = Infinity;
      for (let k = i - size + 1; k <= i; k++) { hh = Math.max(hh, c[k].high); ll = Math.min(ll, c[k].low); }
      if (c[i - size].high > hh) leg = 0; else if (c[i - size].low < ll) leg = 1;
      if (leg !== prevLeg) {
        const p = c[i - size], isLow = leg === 1 && prevLeg === 0, piv = isLow ? lo : hi, level = isLow ? p.low : p.high;
        if (piv.level !== null && atr[i] !== null && Math.abs(piv.level - level) < thr * atr[i]) out.push({ kind: isLow ? "EQL" : "EQH", level: isLow ? Math.min(piv.level, level) : Math.max(piv.level, level), knownAt: c[i].time + M15 });
        piv.level = level;
      }
      prevLeg = leg;
    }
    return out;
  }
  function lastLabels(ser, i) {
    let hi = null, lo = null;
    for (let k = ser.labels.length - 1; k >= 0 && (!hi || !lo); k--) {
      const l = ser.labels[k]; if (l.confirmedAt > i) continue;
      if (!hi && ["HH", "LH", "High"].includes(l.text)) hi = l.text;
      if (!lo && ["HL", "LL", "Low"].includes(l.text)) lo = l.text;
    }
    return { hi, lo };
  }
  function lastEvent(st, bars, i, tfMs, tc) {
    for (let k = i; k >= 0 && k > i - 400; k--) if (st[k] && st[k].event) return { kind: st[k].isChoch ? "CHoCH" : "BOS", dir: st[k].dir, hoursAgo: r3((tc - (bars[k].time + tfMs)) / HOUR) };
    return null;
  }
  const firstIdx = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

  // The path after the entry for one stop. fx: the favourable excursion timeline [hours, favourable R, adverse R so far] at each
  // new high of the favourable move, so the exit time and the heat of any target can be read later. After a stop, the 12 hours
  // that follow: the best move in the trade's favour and the furthest move against it, in R from the entry.
  function pathFrom(m5, k0, entry, stop, dir, until, afterStopMs, tStart) {
    const risk = Math.abs(entry - stop), fx = [];
    let fav = 0, mae = 0, k = k0;
    for (; k < m5.length && m5[k].time < until; k++) {
      const b = m5[k], t = b.time;
      if (dir === 1 ? b.low <= stop : b.high >= stop) {
        let postFav = -1, postAdv = 1;
        for (let j = k; j < m5.length && m5[j].time < t + afterStopMs; j++) {
          postFav = Math.max(postFav, ((dir === 1 ? m5[j].high : entry * 2 - m5[j].low) - entry) / risk);
          postAdv = Math.max(postAdv, ((dir === 1 ? entry - m5[j].low : m5[j].high - entry)) / risk);
        }
        return { risk, fav: r3(fav / risk), fx, stopped: true, stopH: r3((t - tStart) / HOUR), lastR: -1, endH: r3((t - tStart) / HOUR), postFav: r3(postFav), postAdv: r3(postAdv) };
      }
      const f = dir === 1 ? b.high - entry : entry - b.low, a = dir === 1 ? entry - b.low : b.high - entry;
      if (f > fav) { fav = f; fx.push([r3((t + M5 - tStart) / HOUR), r3(fav / risk), r3(Math.max(mae, a) / risk)]); }
      mae = Math.max(mae, a);
    }
    const last = m5[Math.min(k, m5.length) - 1];
    return { risk, fav: r3(fav / risk), fx, stopped: false, stopH: null, lastR: r3(((last ? last.close : entry) - entry) * dir / risk), endH: r3(((last ? last.time + M5 : until) - tStart) / HOUR) };
  }

  // What happened with a target of T R on this path: the result in R, the exit (target, stop or the end of the horizon), the
  // hours held and how it played out (clean win, win after heat, stop too tight, right to stop, never moved, open at the end).
  function outcome(p, T) {
    if (!p) return null;
    const hit = p.fx.find((x) => x[1] >= T);
    if (hit) return { r: T, exit: "target", hours: hit[0], label: hit[2] > 0.5 ? "win after heat" : "clean win" };
    if (p.stopped) return { r: -1, exit: "stop", hours: p.stopH, label: p.postFav >= T ? "stop too tight" : p.postAdv >= 2 ? "right to stop" : "stopped" };
    return { r: p.lastR, exit: "horizon", hours: p.endH, label: p.fav < 0.5 ? "never moved" : "open at the end" };
  }
  // The target for a stop: a fixed number of R, or "level": the nearest Nexus level in the trade direction at least 1.5R away
  // (else 2.5R).
  function targetR(m, stopKey, t) {
    if (t !== "level") return t;
    const p = m.paths[stopKey];
    if (!p) return null;
    const k = m.risk / p.risk, ds = Object.values(m.lvR || {}).map((x) => x * k).filter((x) => x >= 1.5).sort((a, b) => a - b);
    return ds.length ? ds[0] : 2.5;
  }
  const result = (m, stopKey, t) => { const p = m.paths[stopKey]; const T = p ? targetR(m, stopKey, t) : null; return p ? Object.assign({ T }, outcome(p, T)) : null; };

  const stateOf = (b, er4h, choppy) => (er4h != null && er4h < choppy ? "sideways" : b.h4Sw === 1 && b.h1Sw === 1 ? "trend" : b.h4Sw === -1 && b.h1Sw === -1 ? "pullback" : "mixed");
  const MOVE = { reversal: "reversal", continuation: "continuation", both: "both", inside: "range" };
  // The group of a moment, from Nexus alone.
  function groupOf(m) {
    const parts = { sess: m.sess, prev: m.prevBehavior || "none", soFar: m.kzSoFar || "none", move: MOVE[m.kind] || m.kind, state: m.state };
    return { key: `${parts.sess} | prev ${parts.prev} | so far ${parts.soFar} | ${parts.move} | ${parts.state}`, parts };
  }
  // The labels of a moment (the market picture and the timing; how it played out comes from outcome()).
  function labelsOf(m) {
    const lv = (list) => list.map((k) => LEVEL_NAMES[k] || k);
    return {
      state: m.state, previousKillzone: m.prevBehavior, soFar: m.kzSoFar, move: MOVE[m.kind] || m.kind,
      swept: lv(m.swept), held: lv(m.held), brokeInside: m.held.length > 0 && m.heldAtOpen.length < m.held.length,
      day: m.dayLoc, week: m.weekLoc, minutesIn: m.min, trigger: m.tf === "m5" ? "5m" : "15m", event: m.ev,
    };
  }

  // Every moment of every killzone from `fromTime`. c: the detector's prepare() context. H: detector helpers { lastClosedIdx,
  // levelsAt, factsAt }. Returns the moments in time order.
  function moments(c, H, opts) {
    const o = Object.assign({}, DEFAULTS, opts), data = c.data, m5 = data.m5, m15 = data.m15;
    const from = o.fromTime || 0, to = o.toTime || Infinity, coin = o.coin || null;
    const w = weeksOf(data.d);
    const X = c._kg || (c._kg = {
      wSw: E.swingStructureSeries(w, 10), wInt: E.internalStructureSeries(w, 1), wEma: E.emaChannelSeries(w),
      dInt: E.internalStructureSeries(data.d, 1), dEma: E.emaChannelSeries(data.d), h1Ema: E.emaChannelSeries(data.h1),
      sw: { m15: E.swingStructureSeries(m15, 10), m5: E.swingStructureSeries(m5, 10) }, eq: equalLevels(m15),
    });
    const G = c.groups, rangeOf = (g) => { let hi = -Infinity, lo = Infinity; for (const b of g.bars) { hi = Math.max(hi, b.high); lo = Math.min(lo, b.low); } return { hi, lo }; };
    const endOf = (g) => g.bars[g.bars.length - 1].time + M15;
    const out = [], tally = { tooTight: 0, noFacts: 0 };
    for (let gi = 0; gi < G.length; gi++) {
      const g = G[gi];
      if (!K.TRADABLE.has(g.sess) || g.prevIdx < 0 || g.bars[0].time < from || g.bars[0].time >= to) continue;
      const t0 = g.bars[0].time, tEnd = t0 + KZ_LEN[g.sess], P = G[g.prevIdx], pr = rangeOf(P);
      const lv0 = H.levelsAt(c, t0), iwp = H.lastClosedIdx(w, WEEK, t0);
      let asia = null, nyPm = null;
      for (let k = gi - 1; k >= 0 && k > gi - 8; k--) { if (!asia && G[k].sess === "Asia") asia = rangeOf(G[k]); if (!nyPm && G[k].sess === "NYPM" && endOf(G[k]) <= t0) nyPm = rangeOf(G[k]); }
      const two = P.prevIdx >= 0 ? rangeOf(G[P.prevIdx]) : null;
      let eqH = null, eqL = null;
      for (const e of X.eq) { if (e.knownAt > t0) break; if (e.kind === "EQH") eqH = e; else eqL = e; }
      const pw = iwp >= 0 ? w[iwp] : null;
      const UP = { prevKz: pr.hi, twoBack: two && two.hi, asia: g.sess !== "London" && asia ? asia.hi : null, nyPm: nyPm && nyPm.hi, pd: lv0.pdh, p4h: lv0.p4h, pw: pw ? pw.high : null, eq: eqH ? eqH.level : null };
      const DN = { prevKz: pr.lo, twoBack: two && two.lo, asia: g.sess !== "London" && asia ? asia.lo : null, nyPm: nyPm && nyPm.lo, pd: lv0.pdl, p4h: lv0.p4l, pw: pw ? pw.low : null, eq: eqL ? eqL.level : null };
      // what the previous killzone did against the one before it. For London the previous killzone is Asia, which has no killzone
      // before it in killzone-compare.js: Asia is read against the previous NY PM instead (the context London was missing)
      let psc = K.scenarioAt(G, g.prevIdx, endOf(P) - 1, M15);
      if (!psc && P.sess === "Asia" && nyPm) {
        const ar = rangeOf(P), close = P.bars[P.bars.length - 1].close, up = ar.hi > nyPm.hi, dn = ar.lo < nyPm.lo;
        psc = { label: up && dn ? "both sides" : up ? (close > nyPm.hi ? "broke high, holding" : "swept high, back inside") : dn ? (close < nyPm.lo ? "broke low, holding" : "swept low, back inside") : "inside previous range" };
      }
      for (const Xtf of ["m5", "m15"]) {
        const bars = data[Xtf], st = c.st[Xtf], ms = TFMS[Xtf];
        let runHi = -Infinity, runLo = Infinity;
        for (let i = firstIdx(bars, t0); i < bars.length && bars[i].time < tEnd; i++) {
          const b = bars[i];
          runHi = Math.max(runHi, b.high); runLo = Math.min(runLo, b.low);
          const s = st[i];
          if (!s || !s.event || s.pivotIdx == null) continue;
          const dir = s.dir, tc = b.time + ms, entry = b.close, min = Math.round((tc - t0) / MIN);
          if (min <= o.minMinutes) continue;
          let stop = dir === 1 ? Infinity : -Infinity;
          for (let k = s.pivotIdx; k <= i; k++) stop = dir === 1 ? Math.min(stop, bars[k].low) : Math.max(stop, bars[k].high);
          const risk = (entry - stop) * dir;
          if (!(risk > 0)) continue;
          if (risk / entry < o.minRisk) { tally.tooTight++; continue; }
          // the first 5m candle after the entry (none yet when the moment is live: the path is then empty)
          const k0 = firstIdx(m5, tc);
          const against = dir === 1 ? DN : UP, withL = dir === 1 ? UP : DN, ext = dir === 1 ? runLo : runHi, far = dir === 1 ? runHi : runLo;
          const swept = LEVELS.filter((k) => against[k] != null && (dir === 1 ? ext < against[k] && entry > against[k] : ext > against[k] && entry < against[k]));
          const held = LEVELS.filter((k) => withL[k] != null && (dir === 1 ? far > withL[k] && entry > withL[k] : far < withL[k] && entry < withL[k]));
          const heldAtOpen = held.filter((k) => (dir === 1 ? g.bars[0].open > withL[k] : g.bars[0].open < withL[k]));
          const sw0 = swept.filter((k) => MOVE_LEVELS.includes(k)).length, he0 = held.filter((k) => MOVE_LEVELS.includes(k)).length;
          const kind = sw0 && he0 ? "both" : sw0 ? "reversal" : he0 ? "continuation" : "inside";
          const f = H.factsAt(c, Xtf, i, tc);
          if (!f) { tally.noFacts++; continue; }
          const iw = H.lastClosedIdx(w, WEEK, tc), id = H.lastClosedIdx(data.d, DAY, tc), i1 = H.lastClosedIdx(data.h1, HOUR, tc), i4 = H.lastClosedIdx(data.h4, H4, tc);
          const i15 = H.lastClosedIdx(m15, M15, tc), i5 = H.lastClosedIdx(m5, M5, tc);
          const at = (ser, j, key) => (j >= 0 && ser[j] ? ser[j][key] : null);
          const sc2 = K.scenarioAt(G, gi, tc, M15);
          const bias = {
            wSw: rel(at(X.wSw, iw, "bias"), dir), wInt: rel(at(X.wInt, iw, "state"), dir), wEma: rel(at(X.wEma, iw, "state"), dir),
            dSw: rel(f.dSw, dir), dInt: rel(at(X.dInt, id, "state"), dir), dEma: rel(at(X.dEma, id, "state"), dir),
            h4Sw: rel(f.h4Sw, dir), h4Int: rel(f.h4Int, dir), h4Ema: rel(f.ema4h, dir),
            h1Sw: rel(f.h1Sw, dir), h1Int: rel(f.h1Int, dir), h1Ema: rel(at(X.h1Ema, i1, "state"), dir),
            m15Sw: rel(at(X.sw.m15, i15, "bias"), dir), m15Int: rel(f.int15, dir), m15Ema: rel(f.ema15, dir),
            m5Sw: rel(at(X.sw.m5, i5, "bias"), dir), m5Int: rel(f.int5, dir), m5Ema: rel(f.ema5, dir),
          };
          // the three stops and their paths
          const until = tc + o.horizonMs, paths = { protected: pathFrom(m5, k0, entry, stop, dir, until, o.afterStopMs, tc) };
          const kzStop = dir === 1 ? ext : ext;
          if ((stop - kzStop) * dir > 0) paths.killzone = pathFrom(m5, k0, entry, kzStop * (1 - dir * 0.0002), dir, until, o.afterStopMs, tc);
          else paths.killzone = paths.protected;
          const nyL = nyPm ? (dir === 1 ? nyPm.lo : nyPm.hi) : null;
          if (nyL != null && (stop - nyL) * dir > 0 && Math.abs(entry - nyL) <= o.nyPmMaxRisk * risk) paths.nyPm = pathFrom(m5, k0, entry, nyL * (1 - dir * 0.0005), dir, until, o.afterStopMs, tc);
          // Research-only alternatives. Both levels were closed and known at entry.
          for (const [key, level] of [["previous-day", dir === 1 ? lv0.pdl : lv0.pdh], ["previous-4h", dir === 1 ? lv0.p4l : lv0.p4h]]) {
            if (level == null || (stop - level) * dir <= 0 || Math.abs(entry - level) > o.nyPmMaxRisk * risk * 1.5) continue;
            paths[key] = pathFrom(m5, k0, entry, level * (1 - dir * 0.0002), dir, until, o.afterStopMs, tc);
          }
          const m = {
            coin, day: g.day, sess: g.sess, t: tc, t0, kzEnd: tEnd, min, tf: Xtf, ev: s.isChoch ? "CHoCH" : "BOS", dir, kind, swept, held, heldAtOpen,
            kzSoFar: sc2 ? sc2.label : null, prevBehavior: psc ? psc.label : null,
            dayLoc: lv0.pdh == null ? null : entry > lv0.pdh ? "above the previous day" : entry < lv0.pdl ? "below the previous day" : "inside the previous day",
            weekLoc: !pw ? null : entry > pw.high ? "above the previous week" : entry < pw.low ? "below the previous week" : "inside the previous week",
            entry, stop, risk, riskPct: r3((risk / entry) * 100), costR: r3((0.001 * entry) / risk),
            lvR: Object.fromEntries(Object.entries(withL).filter(([, v]) => v != null && (v - entry) * dir > 0).map(([k, v]) => [k, r3(((v - entry) * dir) / risk)])),
            b: bias, er4h: r3(f.er4h), state: stateOf(bias, f.er4h, o.choppy),
            grade: bias.h4Sw === 1 && bias.h1Sw === 1 ? "A+" : "A",
            lab: { d: lastLabels(c.sw.d, id), h1: lastLabels(c.sw.h1, i1), m15: lastLabels(X.sw.m15, i15) },
            ev1h: i1 >= 0 ? lastEvent(c.st.h1, data.h1, i1, HOUR, tc) : null, ev4h: i4 >= 0 ? lastEvent(c.st.h4, data.h4, i4, H4, tc) : null,
            rsi: r3(f.rsi), rsiCross: f.rsi != null && f.rsiPrev != null && (dir === 1 ? f.rsiPrev < 50 && f.rsi >= 50 : f.rsiPrev > 50 && f.rsi <= 50),
            volBack: r3(dir === 1 ? f.volBackLong : f.volBackShort), volRank: r3(f.volRank),
            paths,
          };
          m.group = groupOf(m).key;
          out.push(m);
        }
      }
    }
    out.sort((a, b) => a.t - b.t || (a.tf === "m15" ? -1 : 1));
    out.tally = tally;
    return out;
  }
  // ---- The killzone system (engine 2026-09-25-a, docs/cockpit.md "The killzone system"): one setup per killzone, each a list of
  // Nexus checks. All passed on four years (each year positive on two separate groups of coins) and in the account view.
  const bigWith = (m) => ["dSw", "h4Sw", "h1Sw"].filter((k) => m.b[k] === 1).length >= 2;
  const pulledBack = (m) => m.b.m15Int === -1 || m.b.m5Sw === -1 || m.b.m15Ema !== 1;
  const SYSTEM = [
    { id: "london-pullback", sess: "London", name: "London 1H pullback", stop: "killzone", target: 2.5,
      checks: (m) => [
        ["the 1H EMA is with the trade", m.b.h1Ema === 1],
        ["the last 1H break was a BOS against the trade (a 1H pullback)", !!(m.ev1h && m.ev1h.kind === "BOS" && m.ev1h.dir !== m.dir)],
      ] },
    { id: "nyam-pullback", sess: "NYAM", name: "NY AM pullback continuation", stop: "protected", target: 2.5,
      checks: (m) => [
        ["a Nexus level broke and held (continuation)", m.kind === "continuation"],
        ["the trigger is a CHoCH", m.ev === "CHoCH"],
        ["2 of 3 Daily, 4H and 1H swings are with the trade", bigWith(m)],
        ["the 4H internal structure is with the trade", m.b.h4Int === 1],
        ["the 5m / 15m pulled back (15m internal or 5m swing against, or 15m EMA not with)", pulledBack(m)],
        ["the 1H EMA is not against the trade", m.b.h1Ema !== -1],
      ] },
    { id: "nypm-pullback", sess: "NYPM", name: "NY PM pullback continuation", stop: "protected", target: 2.5,
      checks: (m) => [
        ["a Nexus level broke and held (continuation)", m.kind === "continuation"],
        ["the 15m EMA is against the trade (a pullback)", m.b.m15Ema === -1],
        ["the Asia high / low is held", m.held.includes("asia")],
      ] },
  ];
  // The setup of the moment's killzone and every check with pass or fail. ok: all passed.
  function systemOf(m) {
    const s = SYSTEM.find((x) => x.sess === m.sess);
    if (!s) return null;
    const checks = s.checks(m).map(([text, pass]) => ({ text, pass: !!pass }));
    return { setup: s, checks, ok: checks.every((c) => c.pass) };
  }

  // The first moment per coin and killzone among those that pass `keep` (the trade that would be taken).
  function firstPerKillzone(list, keep) {
    const seen = new Set(), out = [];
    for (const m of list) { if (keep && !keep(m)) continue; const k = `${m.coin}|${m.day}|${m.sess}`; if (seen.has(k)) continue; seen.add(k); out.push(m); }
    return out;
  }
  return { DEFAULTS, LEVELS, LEVEL_NAMES, SYSTEM, systemOf, weeksOf, equalLevels, pathFrom, outcome, targetR, result, groupOf, labelsOf, moments, firstPerKillzone, stateOf };
});
