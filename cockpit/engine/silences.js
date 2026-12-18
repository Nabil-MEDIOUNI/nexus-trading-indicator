// The exchange's silences: a
// stretch of 15 minutes or more inside the covered history in which BTC, the most liquid coin, has no 1m candle, or of 3
// minutes or more in which BTC and ETH both have none (the exchange stopped, not the coins). It is a hole for every coin: what
// price did meanwhile is not known, so a trade not decided before it is unknown. Pure, the twin of server/silences.py, both
// held to tests/fixtures/silences-cases.json.
//
//   silencesOf(times, from, to, minRun) -> [[a, b]]
//     times   BTC's 1m open times (ms) in order, every candle from `from` to `to`
//     from, to  the range read, [from, to): a silence that runs past an end is cut there
//     minRun  the shortest silence in minutes (15 when left out). The one coin reader: the 15 minute rule alone
//   silencesOfBoth(btc, eth, from, to) -> [[a, b]]
//     btc, eth  the two coins' 1m open times (ms) in order. A BTC stretch of 15 minutes or more is one silence whole (ETH
//               trading in it or not), in a shorter one the minutes where ETH has no candle either make a silence when they
//               run 3 minutes or more. The list is in order and never overlaps. It carries, not enumerable, `bothSilent`: every
//               stretch of 3 minutes or more with both coins silent, also those inside a long BTC stretch, so a cut reader
//               (cutAt) knows what was a silence by any minute
//   cutAt(silences, cut) -> the silences known at the minute cut (a feed that has read every minute before it): one over
//     before the cut kept, one still running cut there and kept only while it is one by then (15 minutes of BTC, or 3 of both
//     coins), a later one gone
//   [a, b] are the open times of the first and the last minute without a candle, as the candle store's holes are written.
//   unheard(runs, others) -> the runs in which no other market has a candle (others: every other market's 1m open times in
//     order). A run another market traded in is no stop of the exchange, only a quiet minute of BTC and ETH (2026-12-18: on 7
//     June 2019 both were quiet from 10:26 to 10:28 UTC while BCH and XRP traded, and a short's drawing stopped there)
//   firstAt(silences, t) -> the first silence that ends at or after minute t ([a, b] with b >= t), or null
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusSilences = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const MIN = 60000, MIN_RUN = 15, MIN_BOTH = 3;

  function silencesOf(times, from, to, minRun) {
    const need = minRun == null ? MIN_RUN : minRun, out = [];
    let prev = from - MIN; // the minute before the range: a silence may start at its first minute
    const add = (next) => { if ((next - prev) / MIN - 1 >= need) out.push([prev + MIN, next - MIN]); };
    for (const t of times) {
      if (t < from || t >= to) continue;
      add(t);
      prev = t;
    }
    add(to);
    return out;
  }

  const minutes = (a, b) => (b - a) / MIN + 1;
  const firstIndex = (list, t) => { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m] < t) lo = m + 1; else hi = m; } return lo; };

  function silencesOfBoth(btc, eth, from, to) {
    const ethIn = Array.from(eth).filter((t) => t >= from && t < to), out = [], both = [];
    for (const [a, b] of silencesOf(btc, from, to, MIN_BOTH)) {
      const inside = silencesOf(ethIn.slice(firstIndex(ethIn, a), firstIndex(ethIn, b + MIN)), a, b + MIN, MIN_BOTH);
      both.push(...inside);
      if (minutes(a, b) >= MIN_RUN) out.push([a, b]);
      else out.push(...inside);
    }
    Object.defineProperty(out, "bothSilent", { value: both, enumerable: false });
    return out;
  }

  function cutAt(silences, cut) {
    const out = [], both = (silences && silences.bothSilent) || [];
    for (const [a, b] of silences || []) {
      if (a >= cut) continue;
      if (b < cut) { out.push([a, b]); continue; }
      const z = cut - MIN, n = minutes(a, z);
      if (n >= MIN_RUN) { out.push([a, z]); continue; }
      // shorter than 15 by the cut: a silence of both coins (all of a stretch under 15 minutes is one) counts from 3 minutes,
      // a long BTC stretch only in its parts where ETH was silent too
      if (minutes(a, b) < MIN_RUN) { if (n >= MIN_BOTH) out.push([a, z]); continue; }
      for (const [p, q] of both) {
        if (p < a || p > z) continue;
        const qz = Math.min(q, z);
        if (minutes(p, qz) >= MIN_BOTH) out.push([p, qz]);
      }
    }
    return out;
  }

  function unheard(runs, others) {
    return (runs || []).filter(([a, b]) => { const i = firstIndex(others, a); return !(i < others.length && others[i] <= b); });
  }

  function firstAt(silences, t) {
    let lo = 0, hi = silences.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (silences[m][1] < t) lo = m + 1; else hi = m; }
    return lo < silences.length ? silences[lo] : null;
  }

  return { silencesOf, silencesOfBoth, cutAt, firstAt, unheard, MIN_RUN, MIN_BOTH };
});
