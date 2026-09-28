// R statistics for Backtesting, Evidence and research. Pure and deterministic (seeded bootstrap).
// Closed-outcome metrics use stop / target settlements only; unresolved observations are counted apart.
// Correlated signals are not independent samples: the confidence interval resamples whole clusters (by default the market
// cluster: the same killzone, day and direction across every coin), and raw, unique and cluster counts are reported together.
// Drawdown is the deepest fall of the cumulative R of the signal sequence in time order: a sequence statistic, never an
// account drawdown.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusStats = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const r3 = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function quantile(sorted, q) {
    if (!sorted.length) return null;
    const p = (sorted.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (p - lo);
  }
  function drawdown(rows) {
    let cum = 0, peak = 0, dd = 0;
    for (const r of rows) { cum += r.r; peak = Math.max(peak, cum); dd = Math.max(dd, peak - cum); }
    return dd;
  }
  // Mean R and its interval by resampling clusters. rows: { r, cluster }. Returns { lo, hi, pPositive } for a two-sided
  // (1 - alpha) interval; pNotPositive is the share of resamples with a mean at or below zero (a one-sided bootstrap p).
  function clusterBootstrap(rows, { iterations = 2000, alpha = 0.1, seed = 12345, key = "cluster" } = {}) {
    if (rows.length < 2) return { lo: null, hi: null, pNotPositive: null };
    const by = new Map();
    for (const r of rows) { const k = r[key] || r.id || Math.random(); const x = by.get(k) || { s: 0, n: 0 }; x.s += r.r; x.n++; by.set(k, x); }
    const cl = [...by.values()], n = cl.length, rand = rng(seed), means = new Float64Array(iterations);
    if (n < 2) return { lo: null, hi: null, pNotPositive: null, clusters: n };
    let below = 0;
    for (let it = 0; it < iterations; it++) {
      let s = 0, m = 0;
      for (let j = 0; j < n; j++) { const c = cl[(rand() * n) | 0]; s += c.s; m += c.n; }
      means[it] = s / m; if (means[it] <= 0) below++;
    }
    means.sort();
    return { lo: r3(quantile(means, alpha / 2)), hi: r3(quantile(means, 1 - alpha / 2)), pNotPositive: r3(below / iterations), clusters: n };
  }
  // rows: { outcome: 'stop'|'target'|'unresolved', r, t, id?, logicalSignalId?, overlapClusterId?, marketClusterId? }
  function summarize(rows, opts) {
    const o = Object.assign({ bootstrap: true, clusterKey: "marketClusterId" }, opts);
    const settled = rows.filter((x) => x.outcome === "stop" || x.outcome === "target").sort((a, b) => a.t - b.t);
    const unresolved = rows.filter((x) => x.outcome === "unresolved").length;
    const rs = settled.map((x) => x.r), sorted = rs.slice().sort((a, b) => a - b), n = rs.length;
    const wins = settled.filter((x) => x.outcome === "target"), losses = settled.filter((x) => x.outcome === "stop");
    const total = rs.reduce((s, x) => s + x, 0);
    const avgWin = wins.length ? wins.reduce((s, x) => s + x.r, 0) / wins.length : null;
    const uniq = (k) => new Set(settled.map((x) => x[k]).filter(Boolean)).size;
    const out = {
      candidates: rows.length, settled: n, unresolved, wins: wins.length, losses: losses.length,
      winRate: n ? r3(wins.length / n) : null, avgR: n ? r3(total / n) : null, totalR: r3(total), medianR: r3(quantile(sorted, 0.5)),
      quantiles: n ? { p10: r3(quantile(sorted, 0.1)), p25: r3(quantile(sorted, 0.25)), p75: r3(quantile(sorted, 0.75)), p90: r3(quantile(sorted, 0.9)) } : null,
      payoff: avgWin !== null && losses.length ? r3(avgWin / 1) : null, avgPlannedR: n ? r3(settled.reduce((s, x) => s + (x.plannedR || 0), 0) / n) : null,
      sequenceDrawdownR: r3(drawdown(settled)), sameBarAmbiguous: settled.filter((x) => x.sameBar).length,
      uniqueSignals: uniq("logicalSignalId"), overlapClusters: uniq("overlapClusterId"), marketClusters: uniq("marketClusterId"),
    };
    if (o.bootstrap && n >= 2) {
      const ci = clusterBootstrap(settled.map((x) => ({ r: x.r, cluster: x[o.clusterKey] || x.id })), o);
      Object.assign(out, { ci90: [ci.lo, ci.hi], pNotPositive: ci.pNotPositive, bootstrapClusters: ci.clusters });
      // the mean of cluster means: each killzone / day / direction counts once however many coins fired together
      const by = new Map();
      for (const x of settled) { const k = x[o.clusterKey] || x.id; const a = by.get(k) || []; a.push(x.r); by.set(k, a); }
      const cm = [...by.values()].map((a) => a.reduce((s, x) => s + x, 0) / a.length);
      out.clusterMeanR = r3(cm.reduce((s, x) => s + x, 0) / cm.length);
    }
    return out;
  }
  // Break rows down by a key function and summarize each group.
  function breakdown(rows, keyFn, opts) {
    const by = new Map();
    for (const r of rows) { const k = keyFn(r); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
    return Object.fromEntries([...by.entries()].sort().map(([k, v]) => [k, summarize(v, opts)]));
  }
  return { summarize, breakdown, clusterBootstrap, drawdown, quantile, rng };
});
