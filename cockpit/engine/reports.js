// The Reports' numbers (D92, docs/cockpit.md 0.11 E): pure functions over the trader's own trades with a result, each
// { id, R, exitAt, name, ... }. Everything in R (1R is 1 percent of the account: the evaluation's +10% is +10R, its static floor
// -6R, the trader's daily stop 1R). Every summary says how many trades it rests on; under SAMPLE_MIN it is too few to judge.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NexusReports = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const SAMPLE_MIN = 30, PASS = 10, FLOOR = -6, DAY_STOP = 1;
  const r2 = (x) => Math.round(x * 100) / 100;
  const byExit = (trades) => [...(trades || [])].filter((t) => Number.isFinite(t.R)).sort((a, b) => (a.exitAt || 0) - (b.exitAt || 0));

  // the equity curve in R by trade number, and how far below its peak each point stands
  function equity(trades) {
    let cum = 0, peak = 0;
    return byExit(trades).map((t, k) => {
      cum = r2(cum + t.R); peak = Math.max(peak, cum);
      return { n: k + 1, id: t.id, R: t.R, cum, peak, dd: r2(cum - peak), exitAt: t.exitAt, name: t.name || "" };
    });
  }
  const maxDrawdown = (eq) => (eq || []).reduce((m, x) => Math.min(m, x.dd), 0);

  // the spread of results: 0.5R steps from -1.5R to +5R; the first bin takes everything below, the last everything above
  function histogram(trades, step = 0.5, lo = -1.5, hi = 5) {
    const bins = [];
    for (let x = lo; x < hi - 1e-9; x = r2(x + step)) bins.push({ lo: x, hi: r2(x + step), n: 0, label: "" });
    bins.forEach((b, k) => { b.label = k === 0 ? `${b.lo}R or less` : k === bins.length - 1 ? `${b.lo}R or more` : `${b.lo}R to ${b.hi}R`; });
    for (const t of byExit(trades)) {
      let k = Math.floor(r2((t.R - lo) / step) + 1e-9);
      k = Math.max(0, Math.min(bins.length - 1, k));
      bins[k].n++;
    }
    return bins;
  }

  function summary(trades) {
    const list = byExit(trades), n = list.length, wins = list.filter((t) => t.R > 0).length, total = r2(list.reduce((s, t) => s + t.R, 0));
    return { n, wins, winRate: n ? r2(wins / n) : null, expectancy: n ? r2(total / n) : null, totalR: total, enough: n >= SAMPLE_MIN };
  }

  // each setup's record, the most trades first; a trade with no name is a row of its own
  function bySetup(trades) {
    const groups = new Map();
    for (const t of byExit(trades)) { const k = (t.name || "").trim() || "No name"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
    return [...groups.entries()].map(([name, list]) => { const s = summary(list); return { name, n: s.n, winRate: s.winRate, avgR: s.expectancy, totalR: s.totalR, enough: s.enough }; })
      .sort((a, b) => b.n - a.n || b.totalR - a.totalR);
  }

  // the record by any key of the trade (D143: the coin, the killzone, the timeframe, the weekday), the most trades first
  function byKey(trades, keyOf, none = "None") {
    const groups = new Map();
    for (const t of byExit(trades)) { const k = keyOf(t) || none; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
    return [...groups.entries()].map(([name, list]) => { const s = summary(list); return { name, n: s.n, winRate: s.winRate, avgR: s.expectancy, totalR: s.totalR, enough: s.enough }; })
      .sort((a, b) => b.n - a.n || b.totalR - a.totalR);
  }
  const KZ_NAME = { Asia: "Asia", London: "London", NYAM: "New York AM", NYLunch: "New York Lunch", NYPM: "New York PM" };
  // D157: each formatter made once (one made per trade cost 1.6 seconds on 9,000 trades, Statistics took 2.6 seconds to show)
  const WEEKDAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "long" });
  const weekday = (ms) => (ms ? WEEKDAY.format(new Date(ms)) : null);
  const byCoin = (trades) => byKey(trades, (t) => t.coin, "No coin");
  const byKillzone = (trades) => byKey(trades, (t) => KZ_NAME[t.sess] || (t.sess ? String(t.sess) : null), "Outside the sessions");
  const byTimeframe = (trades) => byKey(trades, (t) => t.tf, "No timeframe");
  // the days in week order, Monday first (most trades first hid the week's shape), a trade with no day last
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const dayRank = (name) => (DAYS.includes(name) ? DAYS.indexOf(name) : DAYS.length);
  const byWeekday = (trades) => byKey(trades, (t) => weekday(t.entryTime || t.exitAt), "No day").sort((a, b) => dayRank(a.name) - dayRank(b.name));
  // what each kind of mistake cost: the trades tagged with it, their total and average R (the Journal's mistakes tags)
  function byMistake(trades) {
    const groups = new Map();
    for (const t of byExit(trades)) for (const m of t.mistakes || []) { if (!groups.has(m)) groups.set(m, []); groups.get(m).push(t); }
    return [...groups.entries()].map(([name, list]) => { const s = summary(list); return { name, n: s.n, winRate: s.winRate, avgR: s.expectancy, totalR: s.totalR, enough: s.enough }; })
      .sort((a, b) => a.totalR - b.totalR || b.n - a.n);
  }
  // after a loss: how the next trade went (revenge and tilt show here)
  function afterLoss(trades) {
    const list = byExit(trades), next = [];
    for (let k = 1; k < list.length; k++) if (list[k - 1].R < 0) next.push(list[k]);
    return summary(next);
  }
  const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });
  const berlinDay = (ms) => DAY.format(new Date(ms));

  // the evaluation meter: progress to +10R, the distance to the static -6R floor, today's R against the 1R daily stop
  function evaluation(trades, now) {
    const list = byExit(trades), totalR = r2(list.reduce((s, t) => s + t.R, 0)), today = berlinDay(now == null ? Date.now() : now);
    const todayR = r2(list.filter((t) => t.exitAt && berlinDay(t.exitAt) === today).reduce((s, t) => s + t.R, 0));
    return {
      totalR, pass: PASS, floor: FLOOR, toPass: r2(PASS - totalR), aboveFloor: r2(totalR - FLOOR), progress: r2(Math.max(0, Math.min(1, totalR / PASS))),
      passed: totalR >= PASS, failed: totalR <= FLOOR, todayR, dayStop: DAY_STOP, todayLeft: r2(Math.max(0, DAY_STOP + Math.min(0, todayR))), dayStopped: todayR <= -DAY_STOP,
    };
  }

  // D152: Van Tharp's System Quality Number: the mean R over its standard deviation, times the square root of the count, the
  // count capped at 100 so a long record does not outscore a better one. Null under 2 trades or with no spread. With the words
  // of Tharp's bands.
  function sqn(trades) {
    const rs = (trades || []).map((t) => (typeof t === "number" ? t : t && t.R)).filter(Number.isFinite), n = rs.length;
    if (n < 2) return null;
    const mean = rs.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(rs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
    if (!(sd > 0)) return null;
    const v = (mean / sd) * Math.sqrt(Math.min(n, 100));
    const band = v < 1.6 ? "poor" : v < 2 ? "below average" : v < 2.5 ? "average" : v < 3 ? "good" : v < 5 ? "excellent" : v < 7 ? "superb" : "holy grail";
    return { value: r2(v), band, n };
  }
  // D154: the won R over the lost R (null with no loss), the longest run of losses in a row, the record of each Berlin year
  function profitFactor(trades) {
    let won = 0, lost = 0;
    for (const t of trades || []) if (Number.isFinite(t.R)) { if (t.R > 0) won += t.R; else lost -= t.R; }
    return lost > 0 ? r2(won / lost) : null;
  }
  function longestLosingRun(trades) {
    let run = 0, best = 0;
    for (const t of byExit(trades)) { if (t.R <= 0) { run++; best = Math.max(best, run); } else run = 0; }
    return best;
  }
  const YEAR = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric" });
  const year = (ms) => (ms ? YEAR.format(new Date(ms)) : null);
  const byYear = (trades) => byKey(trades, (t) => year(t.entryTime || t.exitAt), "No year").sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return { SAMPLE_MIN, PASS, FLOOR, DAY_STOP, sqn, profitFactor, longestLosingRun, byYear, equity, maxDrawdown, histogram, summary, bySetup, byKey, byCoin, byKillzone, byTimeframe, byWeekday, byMistake, afterLoss, evaluation };
});
