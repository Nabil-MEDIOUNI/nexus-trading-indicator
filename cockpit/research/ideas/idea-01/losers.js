// Learning from the losers, idea 1 step 5 (docs/ideas/idea-01/rules.md, 2026-11-08 02:10): every loser of the trader's trade
// sorted (a rule not followed, or the rules followed and the market went the other way), then, for the trades whose rules
// were followed, what the six features of the prompt known at the trigger tell between winners and losers, by bucket,
// from whole days, with the shuffled count beside. The 15m path beside it.
//
// Run: node cockpit/research/ideas/idea-01/losers.js
//   Writes <data home>/idea-01/learning/losers.json and docs/ideas/idea-01/losers.md.
"use strict";
const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const C = require("./common.js");
const A = require("./anatomy.js");

const MIN = 60000, DAY = 86400000, SEED = 20261108;
const TRADES = [{ path: "5m", key: "line|W0|1.0|level", entry: "line" }, { path: "15m", key: "close|W0|1.0|level", entry: "close" }];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const lines = (f) => fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));

const FEATURES = [
  { name: "Touch minutes into London", f: (x) => (x.c.london.minutes_in <= 60 ? "0 to 60" : x.c.london.minutes_in <= 120 ? "61 to 120" : "over 120") },
  { name: "Coins at the same side by the touch", f: (x) => { const n = x.c.london.same_side_by_now; return n == null ? null : n === 0 ? "0" : n <= 3 ? "1 to 3" : "4 or more"; } },
  { name: "Sweep depth in Asia ranges", f: (x) => { const d = x.c.sweep.depth_asia; return d == null ? null : d < 0.1 ? "under 0.1" : d < 0.3 ? "0.1 to 0.3" : "0.3 or more"; } },
  { name: "15m swing at the touch", f: (x) => { const s = x.c.sweep.m15_swing; return s !== "up" && s !== "down" ? null : (s === "up") === (x.side === 1) ? "with the trade" : "against it"; } },
  { name: "1H swing of the night", f: (x) => { const s = x.c.night.h1_swing; return s !== "up" && s !== "down" ? null : (s === "up") === (x.side === 1) ? "with the trade" : "against it"; } },
  { name: "Previous day level on the swept side", f: (x) => { const pd = x.side === -1 ? x.c.dayBefore.pd_high : x.c.dayBefore.pd_low; if (!pd || pd.price == null) return null; return pd.taken || x.side * (pd.price - x.p.extreme) >= 0 ? "taken" : "not taken"; } },
  { name: "First 5m close after the touch", f: (x) => (x.c.happened.first5mClose === "inside" ? "inside the box" : x.c.happened.first5mClose ? "beyond the level" : null) },
];

function main() {
  const dir = C.dataRoot("learning"), from = Date.parse(C.SETS.learning.from + "T00:00:00Z"), to = Date.parse(C.SETS.learning.to + "T00:00:00Z");
  const paths = new Map(lines(path.join(dir, "paths.jsonl")).map((p) => [`${p.coin}|${p.day}|${p.path}`, p]));
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const all = { "5m": [], "15m": [] };
  try {
    for (const coin of C.COINS) {
      const f = path.join(dir, `strict-${coin}.jsonl`); if (!fs.existsSync(f)) continue;
      const cases = new Map(lines(path.join(dir, `cases-${coin}.jsonl`)).map((c) => [c.day, c]));
      const m1 = db.prepare("SELECT t,o,h,l,c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
      for (const r of lines(f)) {
        const T = TRADES.find((x) => x.path === r.path); const x = r.res[T.key];
        if (!x || (x.exit !== "target" && x.exit !== "stop")) continue;
        const p = paths.get(`${coin}|${r.day}|${r.path}`), c = cases.get(r.day);
        const fl = A.fill(m1, T.entry === "line" ? "limit" : "market", p.side, p.line, p.closeAt, p.londonEnd);
        const price = T.entry === "line" ? p.line : fl.price, risk = p.side * (price - p.extreme);
        const hasLevel = p.levels.some((l) => p.side * (l.price - price) / risk >= 1);
        const kind = fl.t < p.londonStart + 30 * MIN || fl.t >= p.londonEnd - 10 * MIN ? "fill in the first 30 or last 10 minutes" : !hasLevel ? "a target with no level" : "the rules followed";
        // R on the order's risk (rules.md 2026-11-08 02:12): the fill's risk over the line to stop distance
        const Rorder = (x.R * (p.side * (fl.price - p.extreme))) / risk;
        all[r.path].push({ coin, day: r.day, year: r.day.slice(0, 4), side: p.side, win: x.exit === "target" ? 1 : 0, R: x.R, Rorder, kind, p, c });
      }
    }
  } finally { db.close(); }
  const out = { idea: 3, step: 5, run: new Date().toISOString(), paths: {} };
  out.order = {};
  for (const P of ["5m", "15m"]) { out.paths[P] = read(all[P], P); out.order[P] = read(all[P].map((t) => ({ ...t, R: t.Rorder })), P); }
  fs.writeFileSync(path.join(dir, "losers.json"), JSON.stringify(out, null, 1));
  write(out);
  for (const [M, P] of [["fill", "5m"], ["fill", "15m"], ["order", "5m"], ["order", "15m"]]) { const o = (M === "fill" ? out.paths : out.order)[P]; console.log(`${P} on the ${M}'s risk: ${o.trades} trades, losers ${o.losers}, kinds ${JSON.stringify(o.kinds)}, buckets clear of 0: ${o.buckets.filter((b) => b.ci && (b.ci[0] > 0 || b.ci[1] < 0)).length}, largest ${o.shuffled.real.toFixed(3)}R against shuffled p95 ${o.shuffled.p95.toFixed(3)}R`); }
}

function read(trades, P) {
  const kinds = {};
  for (const t of trades) { const k = kinds[t.kind] || { losers: 0, winners: 0, R: 0 }; if (t.win) k.winners++; else k.losers++; k.R += t.R; kinds[t.kind] = k; }
  const ok = trades.filter((t) => t.kind === "the rules followed");
  const cells = [];
  for (const F of FEATURES) { const names = Array.from(new Set(ok.map((t) => F.f(t)).filter((v) => v != null))).sort(); for (const b of names) cells.push({ feature: F.name, bucket: b, f: F.f }); }
  const diffOf = (rows, inB) => { let a = 0, an = 0, b = 0, bn = 0; for (const t of rows) { const v = inB(t); if (v == null) continue; if (v) { a += t.R; an++; } else { b += t.R; bn++; } } return an && bn ? a / an - b / bn : null; };
  const buckets = cells.map((cl, i) => {
    const inB = (t) => { const v = cl.f(t); return v == null ? null : v === cl.bucket; };
    const mine = ok.filter((t) => inB(t) === true);
    // the day bootstrap of the bucket's R a trade less the rest's
    const days = new Map(); for (const t of ok) { const v = inB(t); if (v == null) continue; const d = days.get(t.day) || []; d.push({ R: t.R, inB: v }); days.set(t.day, d); }
    const dl = Array.from(days.values()), r = rng(SEED + i), boots = [];
    for (let s = 0; s < 2000; s++) { let a = 0, an = 0, b = 0, bn = 0; for (let k = 0; k < dl.length; k++) for (const x of dl[Math.floor(r() * dl.length)]) { if (x.inB) { a += x.R; an++; } else { b += x.R; bn++; } } if (an && bn) boots.push(a / an - b / bn); }
    boots.sort((x, y) => x - y);
    const byYear = {}; for (const y of ["2022", "2023", "2024", "2025"]) { const ys = mine.filter((t) => t.year === y); byYear[y] = { n: ys.length, R: mean(ys.map((t) => t.R)) }; }
    return { feature: cl.feature, bucket: cl.bucket, n: mine.length, days: new Set(mine.map((t) => t.day)).size, winRate: mine.length ? mine.filter((t) => t.win).length / mine.length : null, R: mean(mine.map((t) => t.R)), diff: diffOf(ok, inB), ci: boots.length ? [boots[Math.floor(0.025 * boots.length)], boots[Math.floor(0.975 * boots.length)]] : null, byYear };
  });
  // the shuffled count: the results swap places at random among each day's trades
  const byDay = new Map(); ok.forEach((t, i) => { const d = byDay.get(t.day) || []; d.push(i); byDay.set(t.day, d); });
  const real = Math.max(...buckets.map((b) => Math.abs(b.diff || 0))), r = rng(SEED), maxes = [];
  for (let s = 0; s < 200; s++) {
    const Rs = ok.map((t) => t.R);
    for (const idx of byDay.values()) { const vals = idx.map((i) => Rs[i]); for (let k = vals.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [vals[k], vals[j]] = [vals[j], vals[k]]; } idx.forEach((i, k) => { Rs[i] = vals[k]; }); }
    const sh = ok.map((t, i) => ({ ...t, R: Rs[i] }));
    maxes.push(Math.max(...cells.map((cl) => Math.abs(diffOf(sh, (t) => { const v = cl.f(t); return v == null ? null : v === cl.bucket; }) || 0))));
  }
  maxes.sort((a, b) => a - b);
  return { trades: trades.length, losers: trades.filter((t) => !t.win).length, winners: trades.filter((t) => t.win).length, kinds, followed: { n: ok.length, winRate: mean(ok.map((t) => t.win)), R: mean(ok.map((t) => t.R)) }, buckets, shuffled: { real, median: maxes[100], p95: maxes[190] } };
}

const pc = (x) => (x == null ? "" : `${Math.round(x * 1000) / 10}`);
const r3 = (x) => (x == null ? "" : `${Math.round(x * 1000) / 1000}`);
function write(o) {
  const L = ["# Idea 1, step 5: learning from the losers", ""];
  L.push(`Written by \`node cockpit/research/ideas/idea-01/losers.js\` (${o.run.slice(0, 16)} UTC). The rules are in \`rules.md\` 2026-11-08 02:10 and 02:12.`);
  L.push("Learning years only. The 5m path is the trader's trade of step 4, the 15m path is beside it.", "");
  for (const [M, set] of [["fill", o.paths], ["order", o.order]]) for (const [P, s] of Object.entries(set)) {
    if (M === "order" && P === "15m") continue; // a market entry: both measures are one
    L.push(`## The ${P} path, R on the ${M}'s risk: ${s.trades} trades, ${s.winners} winners, ${s.losers} losers`, "");
    L.push("| Kind | Losers | Winners | R a trade |", "|---|---|---|---|");
    for (const [k, v] of Object.entries(s.kinds)) L.push(`| ${k} | ${v.losers} | ${v.winners} | ${r3(v.R / (v.losers + v.winners))} |`);
    L.push("| the stop inside the sweep, the entry outside London | 0 | 0 | not possible in this trade |", "");
    L.push(`The rules followed: ${s.followed.n} trades, ${pc(s.followed.winRate)} percent won, ${r3(s.followed.R)}R a trade.`, "");
    L.push("| Feature | Bucket | Trades | Days | Win rate | R a trade | Against the rest | Day interval | 2022 | 2023 | 2024 | 2025 |", "|---|---|---|---|---|---|---|---|---|---|---|---|");
    for (const b of s.buckets) L.push(`| ${b.feature} | ${b.bucket} | ${b.n} | ${b.days} | ${pc(b.winRate)} | ${r3(b.R)} | ${r3(b.diff)} | ${b.ci ? `${r3(b.ci[0])} to ${r3(b.ci[1])}` : ""} | ${Object.values(b.byYear).map((y) => r3(y.R)).join(" | ")} |`);
    L.push("", `The shuffled count: the largest R a trade difference of a bucket against the rest, ${r3(s.shuffled.real)}R. 200 shuffles of the results among each day's trades: median ${r3(s.shuffled.median)}R, 95th percentile ${r3(s.shuffled.p95)}R.`, "");
  }
  fs.writeFileSync(path.join(__dirname, "../../../../docs/ideas/idea-01/losers.md"), L.join("\n") + "\n");
}

if (require.main === module) main();
