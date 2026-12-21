// Liquidity Swings [LuxAlgo] (indicator/liquidity.pine, CC BY-NC-SA 4.0 © LuxAlgo), as data: a port of what the indicator draws,
// bar by bar like Pine, so the Cockpit's chart shows the same zones, levels and labels as the trader's TradingView chart.
// Compared with captures of the real indicator in tests/liquidity-swings.test.js. Pure.
//
//   liquiditySwings(candles, settings) -> { zones, levels, labels, areas }
//     candles   oldest first, { time, open, high, low, close, volume }
//     zones     [{ t1, t2, top, bottom, color }]        the boxes of the swings that price traded in (set_zone)
//     levels    [{ t1, t2, y, color, dashed, live, high }] the swing levels (high: of a swing high), dashed once price closed
//                                                      through (set_level); live while
//                                                      the line still runs past the last candle and is not dashed
//     labels    [{ t, y, text, color, above }]          the volume traded in the zone (set_label)
//     areas     [{ t1, t2, top, bottom, color }]        the latest swing's area of each side, until it is crossed (ph_bx, pl_bx)
//   Times past the last candle (Pine's n + 3) are given at the chart's step.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusLiquidity = factory();
})(typeof self !== "undefined" ? self : this, function () {
  // the trader's inputs on TradingView (read through the MCP on 2026-10-03)
  const SETTINGS = { length: 14, area: "Wick Extremity", filter: "Count", filterValue: 0, showTop: true, showBtm: true, top: "#f7525f", topArea: "rgba(247,82,95,0.5)", topZone: "rgba(247,82,95,0.2)", btm: "#22ab94", btmArea: "rgba(34,171,148,0.5)", btmZone: "rgba(34,171,148,0.2)", limit: 500 };

  // ta.pivothigh / ta.pivotlow(length, length): the centre bar against `length` bars each side; an equal value on the left still
  // makes a pivot, on the right it does not
  function pivot(c, i, len, high) {
    if (i - len < 0 || i + len >= c.length) return false;
    const v = high ? c[i].high : c[i].low;
    for (let k = i - len; k < i; k++) if (high ? c[k].high > v : c[k].low < v) return false;
    for (let k = i + 1; k <= i + len; k++) if (high ? c[k].high >= v : c[k].low <= v) return false;
    return true;
  }

  // str.tostring(x, format.volume): K, M, B with at most three decimals, trailing zeros dropped; below 1000 a whole number
  function volText(v) {
    const a = Math.abs(v), [d, s] = a >= 1e9 ? [1e9, "B"] : a >= 1e6 ? [1e6, "M"] : a >= 1e3 ? [1e3, "K"] : [1, ""];
    return d === 1 ? String(Math.round(v)) : String(Math.round((v / d) * 1000) / 1000) + s; // under 1000 a whole number ("878")
  }

  function liquiditySwings(candles, settings) {
    const st = Object.assign({}, SETTINGS, settings || {}), c = candles, L = st.length;
    if (!c || c.length < 2 * L + 2) return { zones: [], levels: [], labels: [], areas: [] };
    // the timeframe's own step: the smallest gap between two candles. A hole (a missing hour) widens one gap, never the smallest,
    // so a close stamped from it never moves when later candles arrive
    let step = Infinity;
    for (let k = 1; k < c.length; k++) { const g = c[k].time - c[k - 1].time; if (g > 0 && g < step) step = g; }
    const timeAt = (x) => (x < c.length ? c[x].time : c[c.length - 1].time + (x - (c.length - 1)) * step);
    const zones = [], levels = [], labels = [];

    // one side of the indicator (the pivot highs, or the pivot lows), its own Pine variables
    function side(high) {
      return {
        high, top: null, btm: null, crossed: null, x1: 0, area: null,
        count: 0, vol: 0, prevTarget: 0, prevCrossed: null, zone: null, level: null, label: null,
        color: high ? st.top : st.btm, areaColor: high ? st.topArea : st.btmArea,
      };
    }
    const sides = [side(true), side(false)];

    for (let n = 0; n < c.length; n++) {
      for (const S of sides) {
        if (!(S.high ? st.showTop : st.showBtm)) continue;
        const isPivot = n - L >= 0 && pivot(c, n - L, L, S.high);
        // get_counts: reset at a new pivot, otherwise count the bar `length` ago when it traded inside the current zone
        if (isPivot) { S.count = 0; S.vol = 0; }
        else if (n - L >= 0 && S.top !== null) {
          const b = c[n - L], inZone = b.low < S.top && b.high > S.btm;
          if (inZone) { S.vol += b.volume || 0; S.count += 1; }
        }
        // the area of the latest pivot (one box per side)
        if (isPivot) {
          const b = c[n - L];
          if (S.high) { S.top = b.high; S.btm = st.area === "Full Range" ? b.low : Math.max(b.close, b.open); }
          else { S.top = st.area === "Full Range" ? b.high : Math.min(b.close, b.open); S.btm = b.low; }
          S.x1 = n - L; S.crossed = false;
          S.area = { x1: S.x1, x2: S.x1, top: S.top, bottom: S.btm };
        } else {
          if (S.top !== null) S.crossed = (S.high ? c[n].close > S.top : c[n].close < S.btm) ? true : S.crossed;
          if (S.area) S.area.x2 = S.crossed ? S.x1 : n + 3;
        }
        const target = st.filter === "Volume" ? S.vol : S.count;
        const crossover = S.prevTarget <= st.filterValue && target > st.filterValue && n > 0;
        // set_zone
        if (crossover) { S.zone = { x1: S.x1, x2: S.x1 + S.count, top: S.top, bottom: S.btm, color: S.areaColor }; zones.push(S.zone); }
        if (target > st.filterValue && S.zone) S.zone.x2 = S.x1 + S.count;
        // set_level
        const value = S.high ? S.top : S.btm;
        if (isPivot) {
          if (S.level && S.prevCrossed !== true) { S.level.x2 = n - L; S.level.endN = n; } // the previous level ends at the new pivot (na counts as not crossed)
          // knownN: the bar whose close confirmed the pivot. shownN, crossN, endN: the bars whose close showed it, closed
          // through it, or replaced it (what a reader at a close may know of it: tools/rule-kit.js)
          S.level = { x1: n - L, x2: n, y: value, color: null, dashed: false, high: S.high, knownN: n, shownN: null, crossN: null, endN: null };
          levels.push(S.level);
        }
        if (S.level) {
          if (S.prevCrossed !== true) S.level.x2 = n + 3;
          if (S.crossed && S.prevCrossed !== true) { S.level.x2 = n; S.level.dashed = true; S.level.crossN = n; }
          if (target > st.filterValue) { if (S.level.color == null) S.level.shownN = n; S.level.color = S.color; }
        }
        // set_label
        if (crossover) { S.label = { x: S.x1, y: S.high ? S.top : S.btm, text: volText(S.vol), color: S.color, above: S.high }; labels.push(S.label); }
        if (target > st.filterValue && S.label) S.label.text = volText(S.vol);
        S.prevTarget = target; S.prevCrossed = S.crossed;
      }
    }
    // TradingView keeps the newest 500 of each kind (two boxes are the areas)
    const keep = (arr, k) => arr.slice(Math.max(0, arr.length - k));
    const closeAt = (x) => (x == null ? null : timeAt(x) + step); // the close of a bar
    const T = (o) => Object.assign({}, o, { t1: timeAt(o.x1), t2: timeAt(o.x2) });
    const life = (l) => ({ knownAt: closeAt(l.knownN), shownAt: closeAt(l.shownN), crossAt: closeAt(l.crossN), endAt: closeAt(l.endN) });
    return {
      zones: keep(zones, st.limit - 2).map(T),
      levels: keep(levels, st.limit).filter((l) => l.color).map((l) => Object.assign(T(l), life(l), { live: l.x2 >= c.length && !l.dashed })),
      labels: keep(labels, st.limit).map((l) => ({ t: timeAt(l.x), y: l.y, text: l.text, color: l.color, above: l.above })),
      areas: sides.filter((S) => S.area).map((S) => Object.assign(T(S.area), { color: S.high ? st.topZone : st.btmZone })), // color.new(area, 80)
    };
  }

  return { liquiditySwings, volText, SETTINGS };
});
