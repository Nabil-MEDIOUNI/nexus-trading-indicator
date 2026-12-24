// Supply and demand zones, as the trader draws them (his words, 22 and 23 Dec 2026: "supply zone is a combination of candles
// ... i pick their highest wick and lowest wick"). The first version of his rule in code. It measures, it decides nothing.
//
//   The base    (his words, 23 Dec 2026: "zones are a mix of candles high and lows", "it's sometimes more than 2 candles, can be
//               range and we pick their highest and lowest"). A candle comes in with force: it closes beyond the candle before it.
//               Price then pauses for as many candles as it likes, none closing past the far edge. Then one closes out of the
//               pause: it leaves. The far edge is the furthest wick of them all, the one that came in and the one that leaves
//               too. The near edge is the furthest near wick of the pause alone, never the long body that came in or left.
//               When price turns at once, or came in the way it leaves, the candle that came in is part of the pause. A run
//               that never paused leaves no base: a candle that closes further on the way price already goes is the run itself,
//               not a pause (the trader, 24 Dec 2026: two falling candles under a supply were drawn as a supply of their own).
//               The last candle of the run is the one that came in.
//   The move    within 3 candles after the base a candle closes at least 1 ATR(14) beyond the near edge, and the move left a
//               gap (three candles whose first and third wicks do not meet). ATR is the one known at the base.
//   Known       at the close of the candle that completes both. Before that the zone does not exist.
//   Fresh       until price first comes back to its near edge. A wick counts.
//   Broken      once a candle closes beyond its far edge. A broken zone is gone.
//
//   zones(bars, tfMs, { reach, atrs, now }) -> [{ dir, lo, hi, t, knownAt, touchedAt, brokenAt }], oldest first
//     bars { time, open, high, low, close }, oldest first. An open last candle (its end after now) makes no zone and breaks none,
//     its wick is a return.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusZones = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const DEFAULTS = Object.freeze({ reach: 3, atrs: 1 });
  // the base that starts at the candle i, or null: { lo, hi, from, leaves }, from the candle that came in, leaves the index of the candle that closes out of it
  function baseOf(bars, i, dir, shut = (k) => k < bars.length) {
    const a = bars[i], p = bars[i - 1]; if (!p || (a.close <= p.high && a.close >= p.low)) return null; // it did not come in with force
    const up = dir === 1, near = (b) => (up ? b.high : b.low), out = (b) => (up ? b.low : b.high), past = (x, y) => (up ? x > y : x < y), more = (x, y) => (past(x, y) ? x : y), less = (x, y) => (past(x, y) ? y : x);
    const turned = up ? a.close < a.open : a.close > a.open; let edge = near(a), far = out(a), paused = false, from = i;
    for (let k = i + 1; shut(k); k++) {
      const c = bars[k];
      if (past(c.close, edge)) { if (!turned && !paused) return null; far = less(far, out(c)); return { lo: up ? far : edge, hi: up ? edge : far, leaves: k, from }; }
      if (past(far, c.close)) return null; // price went on through the far edge
      if (!turned && !paused && past(c.close, bars[k - 1].close)) { from = k; edge = near(c); far = out(c); continue; } // still running
      edge = turned && !paused ? near(c) : more(edge, near(c)); far = less(far, out(c)); paused = true;
    }
    return null;
  }
  function zones(bars, tfMs, opts) {
    const o = Object.assign({}, DEFAULTS, opts), now = o.now == null ? Infinity : o.now, n = bars.length, out = [], atr = [];
    for (let i = 0, a = null; i < n; i++) {
      const b = bars[i], p = bars[i - 1], tr = p ? Math.max(b.high - b.low, Math.abs(b.high - p.close), Math.abs(b.low - p.close)) : b.high - b.low;
      a = a === null ? tr : (a * 13 + tr) / 14; atr[i] = i >= 14 ? a : null;
    }
    const shut = (k) => k < n && bars[k].time + tfMs <= now;
    const taken = new Set(); // one zone a leaving candle and side: the first candle that came in, so the whole range
    for (let i = 1; i < n - 1; i++) for (const dir of [1, -1]) {
      const g = baseOf(bars, i, dir, shut); if (!g || taken.has(dir * g.leaves)) continue;
      taken.add(dir * g.leaves); const { lo, hi } = g, was = g.leaves - 1; if (atr[was] === null) continue;
      let far = false, gap = false, at = -1;
      for (let k = g.leaves; k < g.leaves + o.reach && shut(k); k++) {
        const c = bars[k];
        if (dir === 1 ? c.close < lo : c.close > hi) break; // the move failed first
        if (dir === 1 ? c.close >= hi + o.atrs * atr[was] : c.close <= lo - o.atrs * atr[was]) far = true;
        if (k >= 2 && k > i + 1 && (dir === 1 ? c.low > bars[k - 2].high : c.high < bars[k - 2].low)) gap = true;
        if (far && gap) { at = k; break; }
      }
      if (at < 0) continue;
      const z = { dir, lo, hi, t: bars[g.from].time, knownAt: bars[at].time + tfMs, touchedAt: null, brokenAt: null };
      for (let k = at + 1; k < n; k++) {
        const c = bars[k];
        if (z.touchedAt === null && (dir === 1 ? c.low <= z.hi : c.high >= z.lo)) z.touchedAt = c.time;
        if (shut(k) && (dir === 1 ? c.close < z.lo : c.close > z.hi)) { z.brokenAt = c.time + tfMs; break; }
      }
      out.push(z);
    }
    return out;
  }
  // the zones still standing, the nearest to price first, at most `max` a side
  function standing(list, price, max = 2) {
    const far = (z) => (price > z.hi ? price - z.hi : price < z.lo ? z.lo - price : 0), live = list.filter((z) => z.brokenAt === null).sort((a, b) => far(a) - far(b));
    return [...live.filter((z) => z.dir === 1).slice(0, max), ...live.filter((z) => z.dir === -1).slice(0, max)];
  }
  // the zone that holds the candle open at t, for a drawing: the first base it lies in, whatever the strength of the move
  function around(bars, dir, t) {
    const j = bars.findIndex((b) => b.time === t); if (j < 0) return null;
    for (let i = 1; i <= j; i++) { const g = baseOf(bars, i, dir); if (g && g.leaves > j && g.from <= j) return { lo: g.lo, hi: g.hi, t: bars[g.from].time, n: g.leaves - g.from + 1 }; }
    return null;
  }
  // the closest demand and the closest supply to price now (his word, 23 Dec 2026: "what's relevant to the current price, i don't
  // need to check history"): { demand, supply }, each { lo, hi, t, n, tested } or null. bars: closed candles only. The demand lies
  // under price, the supply over it: a zone price stands in says nothing of where it goes next. A zone counts once price went at
  // least LEFT of an ATR(14) away from its near edge, and until a wick goes through its far edge: what rested there is taken. Half an
  // ATR since 24 Dec 2026: his own stop on the Thursday short stands behind such a zone, and the script traded zones the chart never drew.
  // One number for both, lab/his-way.js reads it here. Of two at
  // the same distance the newer one. tested: how often price came back to it from outside
  const LEFT = 0.5, BASE = 2.5; // BASE: ATRs of its timeframe, a taller pause is an old range. His own target zone had 1.6
  function open(bars, price) {
    const n = bars.length, out = [], taken = new Map(); let atr = null;
    const atrs = bars.map((b, i) => { const p = bars[i - 1], tr = p ? Math.max(b.high - b.low, Math.abs(b.high - p.close), Math.abs(b.low - p.close)) : b.high - b.low; atr = atr === null ? tr : (atr * 13 + tr) / 14; return i >= 14 ? atr : null; });
    // of the bases one leaving candle closes, the earliest that is not too tall, as the script trades them. With none, the whole range
    for (let i = 1; i < n - 1; i++) for (const dir of [1, -1]) {
      const g = baseOf(bars, i, dir), key = g && dir * g.leaves; if (!g) continue;
      const small = g.hi - g.lo <= BASE * atrs[g.leaves - 1]; if (!taken.has(key) || (small && !taken.get(key).small)) taken.set(key, { g, dir, small });
    }
    for (const { g, dir, small } of [...taken.values()].sort((a, b) => a.g.leaves - b.g.leaves || b.dir - a.dir)) {
      const up = dir === 1, a = atrs[g.leaves - 1]; if (a === null || (up ? price <= g.hi : price >= g.lo)) continue;
      let went = false, broken = false, tested = 0, inside = false;
      for (let k = g.leaves; k < n && !broken; k++) {
        const c = bars[k]; broken = up ? c.low < g.lo : c.high > g.hi;
        const back = up ? c.low <= g.hi : c.high >= g.lo; if (went && back && !inside) tested++; inside = back;
        if (up ? c.high >= g.hi + LEFT * a : c.low <= g.lo - LEFT * a) went = true;
      }
      if (broken || !went) continue;
      out.push({ dir, small, lo: g.lo, hi: g.hi, t: bars[g.from].time, end: bars[g.leaves].time, n: g.leaves - g.from + 1, tested, far: up ? price - g.hi : g.lo - price });
    }
    // it starts at the latest turn, not at older candles in the same place (agreed 23 Dec 2026): one that price made later, back
    // inside an older one, takes its place. A 4H supply of 17 candles and 19 percent had hidden the clean one inside it. A
    // smaller one inside the same pause does not: his daily supply of 11 candles stays whole. An old range takes no zone's place
    return out.filter((z, i) => !out.some((y, k) => k > i && y.dir === z.dir && y.t >= z.end && y.lo >= z.lo && y.hi <= z.hi && (y.small || !z.small))).map(({ end: _, small: __, ...z }) => z);
  }
  const closest = (list, dir) => list.reduce((best, z) => (z.dir === dir && (!best || z.far <= best.far) ? z : best), null);
  function nearest(bars, price) {
    const all = open(bars, price), say = (z) => z && { lo: z.lo, hi: z.hi, t: z.t, n: z.n, tested: z.tested };
    return { demand: say(closest(all, 1)), supply: say(closest(all, -1)) };
  }
  // where the break came from: the bigger zone of the same move, or null. The trader, 24 Dec 2026, on a last pause of 99.91 to 100.58: he drew 99.07
  // to 101.19, "price was ranging", and "we can't just have solid limitations": no size limit here. Its near edge is the level Nexus wrote a
  // CHoCH or a BOS on while price left the pause, its far edge the low that level rose from. It stands beside the pause, never in its place:
  // on 5 of his 20 judged zones there is one, and he had taken the pause. z: a zone of open(), breaks: { at, dir, level, pivotAt } of the same bars
  function origin(bars, z, breaks, price) {
    const up = z.dir === 1, i = bars.findIndex((b) => b.time === z.t), first = i + z.n - 1; if (i < 0 || !bars[first]) return null;
    let last = first; while (bars[last + 1] && (up ? bars[last + 1].close > bars[last].close : bars[last + 1].close < bars[last].close)) last++;
    const b = breaks.findLast((x) => x.dir === z.dir && x.at >= bars[first].time && x.at <= bars[last].time && x.pivotAt < bars[first].time && (up ? x.level > z.hi && x.level < price : x.level < z.lo && x.level > price));
    if (!b) return null;
    const p = bars.findIndex((c) => c.time === b.pivotAt); if (p < 0) return null;
    let j = p; while (j > 0 && (up ? bars[j - 1].low < bars[j].low : bars[j - 1].high > bars[j].high)) j--;
    const part = bars.slice(j, first + 1), far = up ? Math.min(...part.map((c) => c.low)) : Math.max(...part.map((c) => c.high));
    return { lo: up ? far : b.level, hi: up ? b.level : far, t: bars[j].time };
  }
  // every timeframe's zones on one chart, without zones on top of each other (his word, 23 Dec 2026: "have all supply and
  // demand, but we can expect zones collapse", "we just need the picture of where the price can go"). The higher timeframe says
  // the place, a lower one inside it the edges, one step down at a time (JeaFx, youtu.be/GKN-iVjJpyA, 03:15, 08:31, 09:00).
  //   Refined   the weekly and the daily down to the 4H zone inside. A 4H zone stays whole: a 1H piece of it can lie at its far
  //             end, and price may turn before. Of several inside, one price has not come
  //             back to yet goes first, then the furthest from price ("the extreme zone", 09:10).
  //   Collapse  of two that still meet: a daily or 4H zone wholly inside the other takes its place, else the higher timeframe's
  //             stays. So a 1H zone shows only where nothing higher stands.
  //   by { "1w": closed bars, "1d", "4h", "1h" } -> { demand: [], supply: [] }, the closest first, each { lo, hi, t, n, tested,
  //   far, tf (whose edges), from (whose place) }
  const STEPS = ["1w", "1d", "4h", "1h"];
  function layers(by, price) {
    const all = Object.fromEntries(STEPS.map((tf) => [tf, open(by[tf] || [], price)])), out = {};
    const inside = (a, b) => a.lo >= b.lo && a.hi <= b.hi, meet = (a, b) => a.lo <= b.hi && a.hi >= b.lo, rank = (tf) => STEPS.indexOf(tf);
    for (const [side, dir] of [["demand", 1], ["supply", -1]]) {
      let kept = [];
      for (const from of STEPS) {
        let z = closest(all[from], dir); if (!z) continue; z = { ...z, tf: from, from };
        for (const tf of STEPS.slice(rank(from) + 1, 3)) {
          const l = all[tf].filter((x) => x.dir === dir && inside(x, z)).sort((a, b) => !!a.tested - !!b.tested || b.far - a.far); if (l.length) z = { ...l[0], tf, from };
        }
        // the ones before come from a higher timeframe
        let stays = true;
        kept = kept.filter((k) => { if (!stays || !meet(k, z)) return true; if (from !== "1h" && inside(z, k) && !inside(k, z)) { z.from = rank(k.from) < rank(z.from) ? k.from : z.from; return false; } stays = false; return true; });
        if (stays) kept.push(z);
      }
      out[side] = kept.sort((a, b) => a.far - b.far).map(({ dir: _, ...z }) => z);
    }
    return out;
  }
  // the picture near price, as he asked for it on 24 Dec 2026: "having demand/supply zones this close ain't so practical ... taking
  // decisions about what zones to rely on, the closest ones, higher timeframes still are the magnet tho, we just need to be more
  // realistic and refined". Only what is drawn: no trade is decided by it.
  //   Reach     a zone further off than REACH average days is history, it is not drawn
  //   Box       the closest zone of each side, the 1H, the 4H or higher. One taller than TALL average 4H candles is no edge to act on:
  //             the closest 1H or 4H zone inside it stands for it. With none inside it stays whole, wick to wick, never a slice of it (24 Dec
  //             2026: his daily supply of 105.45 to 109.73 was drawn as 105.45 to 106.16, an edge no candle made)
  //             A 4H zone stays whole. One over BASE is an old range, a 4H zone inside goes first: in a range he takes the whole of it, "it's more resilient it also match 4h". On the
  //             open half of the Study weeks four turns in ten came above the last pause inside and never reached it
  //   Gives way a 1H zone with a 4H one close behind it, less than ROOM away: the 4H is the place, two of them are one (24 Dec 2026, a
  //             fresh range of eight 4H candles was left out for a small 1H zone on top of it)
  //   Room      supply and demand need ROOM average 4H candles between them, or price has nowhere to go. Of two too close the one
  //             tested more often goes, then the lower timeframe, then the further, and the next one of its side takes its place
  //   Magnet    the next zone of the 4H or higher behind each box, or the tall one the box lies in: where price is drawn to
  //   Ways      always both. A up to the supply's near edge, B down to the demand's. Without a zone in reach to the furthest price
  //             of the last days on that side, or one average day away (`open`), and it is said so
  //   Held      the zone price came to, stands in, or stands half an average 4H candle from, when it is small enough to act on: the question there is whether it holds or
  //             breaks. It stays, and the way through it goes to the next zone behind it (24 Dec 2026: with price at a zone the picture
  //             was drawn anew every quarter of an hour, each time to a new sliver of the same place). A 4H zone is acted on whole up to
  //             BASE, as it is drawn: under TALL alone the zone of a trade made way for a bigger daily one (24 Dec 2026, 96 of 624 charts)
  //   Here      the tall 4H zone or higher price stands in now, or null: no side to go to, but what is around
  //   near(by, price, { h4, d1, held }) -> { supply: { box, magnet }, demand: { box, magnet }, held, here, goals: { A, B } }, h4 and d1
  //   the average candles, held { side, lo, hi, ... } the zone price came to when the caller knows it. goals: { p, tf, side, open }
  const REACH = 2.5, TALL = 1.25, HALF = 0.5, ROOM = 1;
  function near(by, price, { h4, d1, held: came = null }) {
    const higher = ["1d", "4h"].flatMap((tf) => open(by[tf] || [], price).filter((z) => z.dir && (tf === "4h" || z.hi - z.lo <= BASE * h4)));
    const gives = (z) => z.tf === "1h" && higher.some((x) => x.dir === z.dir && (z.dir === 1 ? z.lo - x.hi < ROOM * h4 && x.lo <= z.lo : x.lo - z.hi < ROOM * h4 && x.hi >= z.hi));
    const around = STEPS.toReversed().flatMap((tf) => open(by[tf] || [], -Infinity).concat(open(by[tf] || [], Infinity)).map((z) => ({ ...z, tf, from: tf, side: z.dir === 1 ? "demand" : "supply", far: 0 }))).filter((z) => z.lo <= price && z.hi >= price && !gives(z));
    const small = (z) => z.hi - z.lo <= (z.tf === "4h" ? BASE : TALL) * h4, held = came || around.find((z) => z.tf === "4h" && small(z)) || around.find(small) || null, here = around.find((z) => z.tf !== "1h" && !small(z)) || null;
    // with a zone held: on both sides only what leaves room to it. Two slivers of one place are no two goals
    const beyond = (z) => !held || (held.side === "demand" ? (z.dir === 1 ? held.lo - z.hi >= ROOM * h4 : z.lo - held.hi >= ROOM * h4) : (z.dir === -1 ? z.lo - held.hi >= ROOM * h4 : held.lo - z.hi >= ROOM * h4));
    const all = STEPS.flatMap((tf) => open(by[tf] || [], price).map((z) => ({ ...z, tf, from: tf }))).filter((z) => z.far <= REACH * d1 && beyond(z) && !gives(z)), big = (z) => z.tf !== "1h", rank = (z) => STEPS.indexOf(z.tf);
    const inside = (a, b) => a.lo >= b.lo && a.hi <= b.hi, meet = (a, b) => a.lo <= b.hi && a.hi >= b.lo;
    const boxOf = (z) => {
      if (z.hi - z.lo <= (z.tf === "4h" ? BASE : TALL) * h4) return z;
      const l = all.filter((x) => x !== z && x.dir === z.dir && rank(x) >= 2 && (z.tf !== "4h" || x.tf === "4h") && inside(x, z) && x.hi - x.lo <= TALL * h4).sort((a, b) => a.far - b.far || rank(a) - rank(b));
      return l.length ? { ...l[0], from: rank(l[0]) < rank(z) ? l[0].tf : z.tf, whole: z } : z;
    };
    const list = (dir) => all.filter((z) => z.dir === dir).sort((a, b) => a.far - b.far || rank(a) - rank(b)).map(boxOf);
    let sup = list(-1), dem = list(1);
    while (sup.length && dem.length && sup[0].lo - dem[0].hi < ROOM * h4) {
      const [a, b] = [sup[0], dem[0]], drop = a.tested - b.tested || STEPS.indexOf(a.from) - STEPS.indexOf(b.from) || a.far - b.far;
      // the last one of a side stays only when the other side has another: one of the two always goes
      if (drop > 0) sup = sup.slice(1); else dem = dem.slice(1);
    }
    const side = (l) => {
      const box = l[0] || null; if (!box) return { box: null, magnet: null };
      const magnet = (box.whole && big(box.whole) ? box.whole : null) || l.map((z) => z.whole || z).find((z) => big(z) && !meet(z, box)) || null, { whole: _, ...edge } = box; return { box: edge, magnet };
    };
    // all but at a zone, or a wick already in it: the question is whether it holds or breaks, never a way that ends where price stands
    // (24 Dec 2026: "A. up, little room" to a supply the last high was in)
    const at = [sup[0], dem[0]].filter((z) => z && z.far <= HALF * h4).sort((a, b) => a.far - b.far)[0];
    if (!held && at) { const { whole: _, ...z } = at; return near(by, price, { h4, d1, held: { ...z, side: z.dir === 1 ? "demand" : "supply" } }); }
    const supply = side(sup), demand = side(dem), days = (by["4h"] || []).slice(-30), top = Math.max(price, ...days.map((b) => b.high)), low = Math.min(price, ...days.map((b) => b.low));
    // the furthest price of the last days on a side without a zone, never inside the zone price came to
    const past = (p, dir) => !held || (held.side === "supply") !== (dir === 1) || (dir === 1 ? p >= held.hi + ROOM * h4 : p <= held.lo - ROOM * h4);
    const air = (dir) => { const p = dir === 1 ? top : low, far = (p - price) * dir, day = price + dir * d1; return { p: far >= h4 && far <= REACH * d1 && past(p, dir) ? p : past(day, dir) ? day : dir === 1 ? held.hi + d1 : held.lo - d1, tf: null, open: true }; };
    const up = supply.box && !(demand.box && meet(supply.box, demand.box)) ? { p: supply.box.lo, tf: supply.box.from, open: false } : air(1);
    const down = demand.box ? { p: demand.box.hi, tf: demand.box.from, open: false } : air(-1);
    return { supply, demand, held, here, goals: { A: up, B: down } };
  }
  return { zones, standing, baseOf, around, open, nearest, layers, near, origin, LEFT, BASE, DEFAULTS };
});
