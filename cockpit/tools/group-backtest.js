#!/usr/bin/env node
// The killzone group backtest (docs/cockpit.md "The killzone group system"): four years, 15 coins, every group of
// engine/killzone-groups.js. Research only: it writes a report and never changes a setting.
//   node --max-old-space-size=12000 cockpit/tools/group-backtest.js [--years 4] [--min 25] [--out <dir>] [--coins BTC,ETH]
// For every group and every stop (protected, killzone, nyPm) and target (1.5R to 4R, or the next Nexus level):
//   the result per year of the first moment per coin and killzone in that group (the raw edge).
// The stop and target of a group are picked on the two OLDER years only (the most R while both stay positive) and judged on
// the two NEWER years. Verdict: take (positive in all four years with enough trades), skip (negative in at least three years at
// the plain setting: protected stop, 2.5R), watch (everything else).
// The account view trades every "take" group together in time order: one open trade per coin, 1R for A+ and 0.5R for A, the
// day (Berlin) stops once its closed trades reach -1R. Results in R, no fees (the cost in R is reported once per group).
// Candles: every cached Binance file of a coin and timeframe in cockpit/data/cache, merged (run backtest.js first).
const fs = require("fs");
const path = require("path");
const E = require("../engine/market.js");
const S = require("../engine/detector.js");
const KG = require("../engine/killzone-groups.js");
const J = require("../engine/journal-rules.js");
const { flag, run } = require("./cli-flags.js");

const CACHE = path.join(__dirname, "..", "data", "cache");
const DAY = 86400000, YEAR = 365 * DAY, WEEK = 7 * DAY;
const STOPS = ["protected", "killzone", "nyPm"], TARGETS = [1.5, 2, 2.5, 3, 4, "level"];
const TF = { m5: "5m", m15: "15m", h1: "1h", h4: "4h", d: "1d" };

// every cached file of a coin and timeframe, merged by time (a newer file wins where they overlap; its last candle was forming)
function candles(coin, tf) {
  const re = new RegExp(`^${coin}_${TF[tf]}_(\\d+)_(\\d{4}-\\d{2}-\\d{2})\\.json$`);
  const files = fs.readdirSync(CACHE).map((f) => [f, re.exec(f)]).filter(([, m]) => m).sort((a, b) => (a[1][2] < b[1][2] ? -1 : a[1][2] > b[1][2] ? 1 : 0));
  const byTime = new Map();
  for (const [f] of files) for (const b of JSON.parse(fs.readFileSync(path.join(CACHE, f), "utf8")).slice(0, -1)) byTime.set(b.time, b);
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}
// keep the favourable timeline small: a point only when the favourable move grew by 0.1R or more
const thin = (fx) => { const out = []; let last = -1; for (const x of fx) if (x[1] - last >= 0.1) { out.push(x); last = x[1]; } if (fx.length && out[out.length - 1] !== fx[fx.length - 1]) out.push(fx[fx.length - 1]); return out; };

function load(coin, years) {
  const data = {}; for (const tf of Object.keys(TF)) data[tf] = candles(coin, tf);
  const c = S.prepare(data, { onlyWhen: [], skipWhen: [], gateMode: "none" });
  const from = Date.now() - years * YEAR;
  const list = KG.moments(c, { lastClosedIdx: S.lastClosedIdx, levelsAt: S.levelsAt, factsAt: S.factsAt }, { fromTime: from, coin });
  for (const m of list) for (const k of Object.keys(m.paths)) m.paths[k].fx = thin(m.paths[k].fx);
  return { list, first: data.m5.length ? data.m5[0].time : null, last: data.m5.length ? data.m5[data.m5.length - 1].time : null, tally: list.tally };
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
function evaluate(trades, yearOf, stop, target) {
  const per = [[], [], [], []], labels = {};
  for (const m of trades) {
    const k = m.paths[stop] ? stop : "protected", res = KG.result(m, k, target);
    per[yearOf(m)].push(res.r);
    labels[res.label] = (labels[res.label] || 0) + 1;
  }
  return { n: per.map((l) => l.length), exp: per.map((l) => r2(mean(l))), sum: per.map((l) => r2(l.reduce((a, b) => a + b, 0))), win: per.map((l) => (l.length ? r2(l.filter((x) => x > 0).length / l.length) : null)), labels };
}

async function main() {
  const argv = process.argv.slice(2);
  const years = flag(argv, "years", 4, { type: "int", min: 2, max: 4 }), MIN = flag(argv, "min", 25, { type: "int", min: 5, max: 500 });
  const out = flag(argv, "out", path.join(__dirname, "..", "data", "reviews", "groups"));
  const coins = flag(argv, "coins", E.WATCHLIST.join(",")).split(",").filter(Boolean);
  fs.mkdirSync(out, { recursive: true });
  const now = Date.now(), start = now - years * YEAR, yearOf = (m) => Math.min(years - 1, Math.floor((m.t - start) / YEAR)) + (4 - years);
  let all = [];
  const coverage = {};
  for (const coin of coins) {
    const r = load(coin, years);
    all = all.concat(r.list);
    coverage[coin] = { from: r.first, to: r.last, moments: r.list.length, stopsTooTight: r.tally.tooTight };
    console.error(`${coin}: ${r.list.length} moments, candles ${new Date(r.first).toISOString().slice(0, 10)} to ${new Date(r.last).toISOString().slice(0, 10)}`);
  }
  all.sort((a, b) => a.t - b.t);
  // ---- groups: the trades of each group, the plain setting, the pick on the older years, the verdict
  const byGroup = new Map();
  for (const m of all) { if (!byGroup.has(m.group)) byGroup.set(m.group, []); byGroup.get(m.group).push(m); }
  const groups = [];
  for (const [key, list] of byGroup) {
    const trades = KG.firstPerKillzone(list);
    const plain = evaluate(trades, yearOf, "protected", 2.5);
    let pick = null;
    for (const st of STOPS) for (const tg of TARGETS) {
      const e = evaluate(trades, yearOf, st, tg);
      if (e.n[0] < MIN || e.n[1] < MIN) continue;
      const score = Math.min(e.exp[0], e.exp[1]);
      if (!pick || score > pick.score) pick = { stop: st, target: tg, score, e };
    }
    const enough = plain.n.every((x) => x >= MIN);
    const take = pick && pick.score > 0 && enough && pick.e.exp[2] > 0 && pick.e.exp[3] > 0;
    const skip = !take && plain.exp.filter((x) => x !== null && x < 0).length >= 3;
    groups.push({
      key, parts: KG.groupOf(trades[0]).parts, verdict: take ? "take" : skip ? "skip" : "watch", trades: plain.n.reduce((a, b) => a + b, 0),
      plain, pick: pick ? { stop: pick.stop, target: pick.target, e: pick.e } : null,
      costR: r2(mean(trades.map((m) => m.costR))),
    });
  }
  groups.sort((a, b) => (a.verdict === b.verdict ? b.trades - a.trades : a.verdict < b.verdict ? 1 : -1));
  const rules = Object.fromEntries(groups.filter((g) => g.verdict === "take").map((g) => [g.key, { verdict: "take", stop: g.pick.stop, target: g.pick.target }]));
  // ---- the account view: every take group together, in time order
  const take = new Set(Object.keys(rules));
  const candidates = KG.firstPerKillzone(all, (m) => take.has(m.group));
  const busyUntil = new Map(), dayPnl = new Map(), acct = [];
  let blockedDay = 0, blockedCoin = 0;
  const closedByDay = new Map(); // Berlin day -> [[exitTime, r]] of the trades that closed that day
  for (const m of candidates) {
    if ((busyUntil.get(m.coin) || 0) > m.t) { blockedCoin++; continue; }
    const day = J.berlinDayOf(m.t);
    const dayClosed = (closedByDay.get(day) || []).filter((x) => x[0] <= m.t).reduce((a, x) => a + x[1], 0);
    if (dayClosed <= -1) { blockedDay++; continue; }
    const rule = rules[m.group], k = m.paths[rule.stop] ? rule.stop : "protected", res = KG.result(m, k, rule.target);
    const size = m.grade === "A+" ? 1 : 0.5, exitT = m.t + res.hours * 3600000;
    busyUntil.set(m.coin, exitT);
    const exitDay = J.berlinDayOf(exitT);
    if (!closedByDay.has(exitDay)) closedByDay.set(exitDay, []);
    closedByDay.get(exitDay).push([exitT, res.r * size]);
    acct.push({ t: m.t, year: yearOf(m), coin: m.coin, group: m.group, sess: m.sess, r: res.r * size, rTrade: res.r, size, label: res.label, hours: res.hours, afterKz: exitT > m.kzEnd });
  }
  const account = [0, 1, 2, 3].map((y) => {
    const l = acct.filter((x) => x.year === y);
    if (!l.length) return null;
    const days = new Map(), weeks = new Map();
    for (const x of l) { const d = J.berlinDayOf(x.t); days.set(d, (days.get(d) || 0) + x.r); const w = Math.floor(x.t / WEEK); weeks.set(w, (weeks.get(w) || 0) + x.r); }
    let eq = 0, pk = 0, dd = 0; for (const x of l) { eq += x.r; pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); }
    const wk = [...weeks.values()];
    return { year: y, trades: l.length, total: r2(eq), perTrade: r2(eq / l.length), win: r2(l.filter((x) => x.rTrade > 0).length / l.length), perWeek: r2(mean(wk)), worstDay: r2(Math.min(...days.values())), worstWeek: r2(Math.min(...wk)), maxDrawdown: r2(dd), weeks3R: r2(wk.filter((x) => x >= 3).length / wk.length), endedAfterKillzone: r2(l.filter((x) => x.afterKz).length / l.length) };
  });
  const summary = { builtAt: new Date(now).toISOString(), engineVersion: S.ENGINE_VERSION, years, minTradesPerYear: MIN, coverage, moments: all.length,
    groups: { total: groups.length, take: groups.filter((g) => g.verdict === "take").length, skip: groups.filter((g) => g.verdict === "skip").length, watch: groups.filter((g) => g.verdict === "watch").length },
    account, blocked: { coinBusy: blockedCoin, dayStopped: blockedDay } };
  fs.writeFileSync(path.join(out, "groups.json"), JSON.stringify({ summary, groups, rules }, null, 1));
  fs.writeFileSync(path.join(out, "account-trades.json"), JSON.stringify(acct));
  console.log(JSON.stringify(summary, null, 1));
}

if (require.main === module) run(main, { name: "group_backtest" });
module.exports = { candles, evaluate, load };
