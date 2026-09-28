// Killzone comparison block. Order of the day: Asia, London, NY AM, NY PM. NY Lunch is ignored completely.
// scenarioAt() says what the current killzone has done so far against the previous one, using closed candles only.
//   inside previous range   : it has not traded beyond the previous killzone's high or low
//   swept high, back inside : it traded above the previous high but the last close is back under it
//   swept low, back inside  : the mirror image
//   broke high, holding     : it traded above the previous high and the last close is still above it
//   broke low, holding      : the mirror image
//   both sides              : it has traded beyond both the previous high and the previous low
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./market.js"));
  else root.NexusKillzoneCompare = factory(root.NexusMarket);
})(typeof self !== "undefined" ? self : this, function (E) {
  const PREV = { London: "Asia", NYAM: "London", NYPM: "NYAM" };
  const TRADABLE = new Set(["London", "NYAM", "NYPM"]);
  const NAMES = { London: "London", NYAM: "NY AM", NYPM: "NY PM", Asia: "Asia" };

  // groups: E.tagSessions(bars). Returns the same groups without NY Lunch, each with prevIdx pointing to its previous killzone.
  function buildGroups(bars) {
    const groups = E.tagSessions(bars).filter((g) => g.sess !== "NYLunch");
    groups.forEach((g, i) => { g.prevIdx = i > 0 && groups[i - 1].sess === PREV[g.sess] ? i - 1 : -1; });
    return groups;
  }

  function scenarioAt(groups, gi, tMs, tfMs) {
    const g = groups[gi];
    if (!g || g.prevIdx < 0) return null;
    const P = groups[g.prevIdx];
    let ph = -Infinity, pl = Infinity;
    for (const b of P.bars) { if (b.high > ph) ph = b.high; if (b.low < pl) pl = b.low; }
    let hi = -Infinity, lo = Infinity, last = null;
    for (const b of g.bars) { if (b.time + tfMs > tMs) break; if (b.high > hi) hi = b.high; if (b.low < lo) lo = b.low; last = b.close; }
    if (last === null) return { label: "just opened", prevSess: P.sess, prevHigh: ph, prevLow: pl };
    const up = hi > ph, dn = lo < pl;
    let label;
    if (up && dn) label = "both sides";
    else if (up) label = last > ph ? "broke high, holding" : "swept high, back inside";
    else if (dn) label = last < pl ? "broke low, holding" : "swept low, back inside";
    else label = "inside previous range";
    const range = ph - pl, prevClose = P.bars[P.bars.length - 1].close;
    return { label, prevSess: P.sess, prevHigh: ph, prevLow: pl, prevCloseLoc: range > 0 ? (prevClose - pl) / range : 0.5 };
  }

  // Does the scenario support a trade in this direction? A break that holds, or a sweep of the other side that came back.
  function fits(label, dir) {
    if (dir === 1) return label === "broke high, holding" || label === "swept low, back inside";
    return label === "broke low, holding" || label === "swept high, back inside";
  }

  return { PREV, TRADABLE, NAMES, buildGroups, scenarioAt, fits };
});
