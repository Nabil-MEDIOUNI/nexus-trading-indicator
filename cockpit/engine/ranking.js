// Which setup to take, and how much to trust it. Pure.
//
// A setup is scored by the track record of trades that looked like it, one condition at a time:
//   the setup (style and grade), the killzone, the coin, each coin in each killzone, the 4H internal structure, how clean or choppy the 4H trend is,
//   how wild the coin is against its own last 30 days, and how many higher timeframe swings agree with the trade.
// Expected R = the average of all trades + for every condition, how much better or worse trades with that condition did,
// shrunk toward zero when the condition holds few trades:  delta = (n / (n + PRIOR)) * (mean of the group - overall mean).
// The history comes from the one-year backtest (web/ranking-model.json, tools/backtest.js --write-ranking) and the closed
// trades of the journal, both after fees. The cut points of the conditions come from the backtest, so live and history agree.
//
// Trust: "take" when the expected R is at least TAKE_R, otherwise "maybe". There is no "skip" since engine 2026-09-24-b: on trades
// the model never saw, the setups it called Skip did as well as Take (cockpit/research/ranking-check.js), and every setup shown
// already passed the detector's filter. The order (best expected R first) is kept: its best fifth was the best in both parts.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusRanking = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const PRIOR = 300, TAKE_R = 0.04; // Take: the best fifth or so, positive on trades the model never saw (research/ranking-check.js)
  const SESS = { London: "London", NYAM: "NY AM", NYPM: "NY PM" };
  const STYLE = { "killzone-sweep": "Sweep", "killzone-level-retest": "Retest" };
  const DEFAULT_CUTS = { er4h: [0.13, 0.31], volRank: [0.33, 0.65] }; // the detector's trendCuts and volCuts, so "4H trend mixed" means the same everywhere

  const agree = (t, k) => (t.facts && Number.isFinite(t.facts[k]) ? (t.facts[k] === t.dir ? "with" : "against") : null);
  const tercile = (v, cut, names) => (!Number.isFinite(v) || !cut ? null : v < cut[0] ? names[0] : v < cut[1] ? names[1] : names[2]);
  // Every condition: an id, the group a trade falls in (null = unknown), and how to say it in plain words.
  const FACTORS = [
    { id: "setup", of: (t) => (t.styleId ? `${t.styleId}|${t.grade || "-"}` : null), say: (v) => { const [s, g] = v.split("|"); return `${g} ${STYLE[s] || s}`; } },
    { id: "killzone", of: (t) => t.sess || null, say: (v) => SESS[v] || v },
    { id: "coin", of: (t) => t.coin || null, say: (v) => v },
    // each coin in each killzone (a coin can be good in one killzone and poor in another); shrunk like every other condition
    { id: "coinkz", of: (t) => (t.coin && t.sess ? `${t.coin}|${t.sess}` : null), say: (v) => { const [c, s] = v.split("|"); return `${c} in ${SESS[s] || s}`; } },
    { id: "h4int", of: (t) => agree(t, "h4Int"), say: (v) => (v === "with" ? "4H with you" : "4H against you") },
    { id: "trend4h", of: (t, c) => tercile(t.facts && t.facts.er4h, c.er4h, ["choppy", "mixed", "clean"]), say: (v) => ({ choppy: "4H choppy", mixed: "4H trend unclear", clean: "4H trend clean" })[v] },
    { id: "vol", of: (t, c) => tercile(t.facts && t.facts.volRank, c.volRank, ["calm", "normal", "wild"]), say: (v) => ({ calm: "coin calm", normal: "normal volatility", wild: "coin wild" })[v] },
    { id: "htf", of: (t) => (t.facts && Number.isFinite(t.facts.dSw) ? String(["dSw", "h4Sw", "h1Sw"].filter((k) => t.facts[k] === t.dir).length) : null), say: (v) => `Timeframes ${v} of 3` },
  ];

  const emptyModel = (cuts) => ({ version: 2, cuts: cuts || DEFAULT_CUTS, buckets: {} });
  // Adds one closed trade (rMultiple after fees) to a model, in place. A blocked or open trade is never added.
  function addTrade(model, t) {
    if (!Number.isFinite(t.rMultiple)) return model;
    const add = (k) => { const b = model.buckets[k] || (model.buckets[k] = [0, 0]); b[0] += 1; b[1] += t.rMultiple; };
    add("all");
    for (const f of FACTORS) { const v = f.of(t, model.cuts || DEFAULT_CUTS); if (v !== null && v !== undefined) add(`${f.id}=${v}`); }
    return model;
  }
  // Two models together (the backtest and the journal). The cut points of the first one are kept.
  function merge(a, b) {
    const out = emptyModel((a && a.cuts) || (b && b.cuts));
    for (const m of [a, b]) if (m && m.buckets) for (const [k, [n, sum]] of Object.entries(m.buckets)) { const x = out.buckets[k] || (out.buckets[k] = [0, 0]); x[0] += n; x[1] += sum; }
    return out;
  }

  // Expected R of a setup, with the conditions that moved it most. n: trades behind the overall average.
  function expectedR(model, t) {
    const all = model && model.buckets && model.buckets.all;
    if (!all || !all[0]) return { expR: 0, n: 0, parts: [] };
    const base = all[1] / all[0], cuts = model.cuts || DEFAULT_CUTS, parts = [];
    let expR = base;
    for (const f of FACTORS) {
      const v = f.of(t, cuts), b = v !== null && v !== undefined && model.buckets[`${f.id}=${v}`];
      if (!b || !b[0]) continue;
      const delta = (b[0] / (b[0] + PRIOR)) * (b[1] / b[0] - base);
      expR += delta;
      parts.push({ id: f.id, text: f.say(v), delta, n: b[0] });
    }
    parts.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
    return { expR, n: all[0], parts };
  }
  const trustOf = (expR) => (expR >= TAKE_R ? "take" : "maybe"); // internal only: the page shows the evidence, not one word

  // ---- Evidence: how comparable trades (same setup, grade and killzone) did in three separate periods of the backtest:
  // main (the last year), holdout (the year before, never used to build the model's buckets) and recent (the last 90 days).
  //   supported     positive in all three
  //   negative      the main year and the holdout both lost
  //   mixed         anything in between
  //   insufficient  too few trades in one of them to say (EVIDENCE_MIN)
  // A label is descriptive, not a prediction.  The main sample needs enough
  // comparable trades to be useful, while the recent and holdout samples are
  // deliberately shown separately when they are still collecting.
  const EVIDENCE_MIN = { main: 30, hold: 10, recent: 10 };
  const groupOf = (t) => (t && t.styleId && t.sess ? `${t.styleId}|${t.grade || "-"}|${t.sess}` : null);
  function addEvidence(model, t, part) {
    const g = groupOf(t);
    if (!g || !Number.isFinite(t.rMultiple) || !["main", "hold", "recent"].includes(part)) return model;
    const ev = model.evidence || (model.evidence = {}), b = ev[g] || (ev[g] = { main: [0, 0], hold: [0, 0], recent: [0, 0] });
    b[part][0] += 1; b[part][1] += t.rMultiple;
    return model;
  }
  function evidenceOf(model, t) {
    const b = model && model.evidence && model.evidence[groupOf(t)];
    const part = (p) => (b && b[p][0] ? { n: b[p][0], mean: b[p][1] / b[p][0] } : { n: 0, mean: null });
    const main = part("main"), hold = part("hold"), recent = part("recent");
    let state;
    if (main.n < EVIDENCE_MIN.main || hold.n < EVIDENCE_MIN.hold || recent.n < EVIDENCE_MIN.recent) state = "insufficient";
    else if (main.mean > 0 && hold.mean > 0 && recent.mean > 0) state = "supported";
    else if (main.mean <= 0 && hold.mean <= 0) state = "negative";
    else state = "mixed";
    return {
      state, group: groupOf(t), n: main.n, mean: main.mean,
      mainN: main.n, main: main.mean, holdN: hold.n, hold: hold.mean,
      recentN: recent.n, recent: recent.mean,
      required: { main: EVIDENCE_MIN.main, hold: EVIDENCE_MIN.hold, recent: EVIDENCE_MIN.recent },
      comparableTrades: main.n,
    };
  }
  const EVIDENCE_WORD = { supported: "Supported", mixed: "Mixed", negative: "Negative", insufficient: "Insufficient" };

  // setups: rows with key, styleId, grade, sess, coin, dir, facts, rewardR. leftMs(row): time left to enter. journal: optional.
  // Returns the rows best first, each with rank, expR, trust, the two strongest reasons (short) and a sentence on why.
  function rankSetups(setups, model, leftMs, journalModel) {
    const both = journalModel ? merge(model, journalModel) : model;
    const scored = setups.map((r) => {
      const e = expectedR(both, r), trust = trustOf(e.expR), evidence = evidenceOf(model, r);
      // the setup and the coin are in their own columns, so the reasons name the market conditions
      const cond = e.parts.filter((p) => p.id !== "setup" && p.id !== "coin");
      const good = cond.filter((p) => p.delta > 0.005).slice(0, 2).map((p) => p.text), bad = cond.filter((p) => p.delta < -0.005).slice(0, 2).map((p) => p.text);
      const sign = e.expR >= 0 ? "+" : "";
      const why = e.n ? `Expected about ${sign}${e.expR.toFixed(2)}R per trade from ${e.n} similar trades, evidence ${EVIDENCE_WORD[evidence.state].toLowerCase()}.${good.length ? ` Helps: ${good.join(", ")}.` : ""}${bad.length ? ` Hurts: ${bad.join(", ")}.` : ""}` : "No history yet.";
      return Object.assign({}, r, { expR: e.expR, historyN: e.n, trust, evidence, rankGood: good, rankBad: bad, rankWhy: why, left: leftMs ? leftMs(r) : 0 });
    });
    const order = { take: 0, maybe: 1, skip: 2 };
    scored.sort((a, b) => order[a.trust] - order[b.trust] || b.expR - a.expR || (b.rewardR || 0) - (a.rewardR || 0) || b.left - a.left || String(a.key).localeCompare(String(b.key)));
    scored.forEach((r, i) => { r.rank = i + 1; });
    return scored;
  }

  return { PRIOR, TAKE_R, FACTORS, DEFAULT_CUTS, EVIDENCE_MIN, EVIDENCE_WORD, emptyModel, addTrade, addEvidence, evidenceOf, groupOf, merge, expectedR, trustOf, rankSetups };
});
