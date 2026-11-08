// Phase 8 round 1 (docs/ideas/idea-01/rules.md, 2026-11-08 14:13): the screen of the map. Every cell (an entry, a stop, a
// target and a slop rule of search.js rounds m1 and m2) with no fact, one fact or a pair of facts, chosen for each test year
// 2022 to 2026 only on the years from 2019 to the year before. The facts are the touch's (discover.jsonl, never its
// "happened" part, which is what came after), the order blocks (its "ob" part), the coin and the trade's own minutes.
// Numbers are cut at the terciles of 2019 to 2021. The luck check runs the same screen with the facts shuffled across the
// days of each year.
//
// Run: node cockpit/research/ideas/idea-01/screen.js [--shuffles 20] [--out round-p8-1]
//   Writes <data home>/idea-01/screen-<out>.json and docs/ideas/idea-01/<out>.md.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");

const SETS = ["unseen", "learning", "sealed"], YEARS = ["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"];
const TEST = ["2022", "2023", "2024", "2025", "2026"];
const BAR = { n: 40, win: 0.55, r: 0.1, liftN: 50, lift: 0.05, top: 15 };
// how a cell is chosen: "win" (round 1, rules.md 14:13) or "r" (round 2, 15:01), set by --by
const MODE = { by: "win", n: 60, r: 0.15, lift: 0.1, tradeFacts: false };
// the slop rules of a cell: 0 none (rounds 1 to 4b), 0.5 and 1 a risk of that many 15m ATR or more, "0.1%" (round 9, rules.md
// 17:05) the trader's own floor, a risk of 0.1 percent of the price or more, which --trader-floor puts in place of none
let SLOP = [0, 0.5, 1];
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

// ---- the facts of a touch, as "name=value" strings
const NUMERIC = []; // [name, getter], cut at the terciles of 2019 to 2021
const CATEGORY = []; // [name, getter]
const TFS = ["5m", "15m", "1h", "4h", "1d"];
function defineFacts() {
  const cat = (n, f) => CATEGORY.push([n, f]), num = (n, f) => NUMERIC.push([n, f]);
  cat("coin", (d) => d.coin);
  cat("day story", (d) => d.day1 && d.day1.story);
  cat("day before direction", (d) => d.day1 && d.day1.pdDir);
  cat("Asia direction", (d) => d.day1 && d.day1.asiaDir);
  num("day before range", (d) => d.day1 && d.day1.dRange);
  num("day before close position", (d) => d.day1 && d.day1.pdClosePos);
  num("Asia range against usual", (d) => d.day1 && d.day1.asiaRangeRel);
  num("Asia close position", (d) => d.day1 && d.day1.asiaClosePos);
  num("Asia volume", (d) => d.day1 && d.day1.asiaVol);
  num("Asia range in 15m ATR", (d) => d.units && d.units.asiaInAtr15);
  cat("London path", (d) => d.london && d.london.path);
  cat("BTC daily", (d) => d.london && d.london.btcD);
  cat("BTC 4H", (d) => d.london && d.london.btcH4);
  cat("BTC 1H", (d) => d.london && d.london.btcH1);
  cat("SMT", (d) => d.london && d.london.smt);
  num("London open position", (d) => d.london && d.london.openPos);
  num("coins at the same side", (d) => d.london && d.london.coins);
  num("touch volume", (d) => d.london && d.london.touchVol);
  num("touch minutes into London", (d) => d.minutesIn);
  for (const tf of TFS) {
    const n = (d) => d.nexus && d.nexus[tf];
    for (const k of ["swing", "internal", "lastBreak", "ema", "div", "inGap"]) cat(`${tf} ${k}`, (d) => n(d) && n(d)[k]);
    cat(`${tf} inside an S/R channel`, (d) => n(d) && (n(d).inSR == null ? null : n(d).inSR ? "yes" : "no"));
    num(`${tf} RSI on the push's side`, (d) => { const x = n(d); return !x ? undefined : x.rsi != null ? (d.push === 1 ? x.rsi : 100 - x.rsi) : null; });
    num(`${tf} volume`, (d) => n(d) && n(d).vol);
    cat(`${tf} nearest gap`, (d) => (!n(d) ? null : n(d).gaps && n(d).gaps[0] ? n(d).gaps[0].dir : "none"));
    num(`${tf} nearest gap distance`, (d) => (!n(d) ? undefined : n(d).gaps && n(d).gaps[0] ? Math.abs(n(d).gaps[0].d) : null));
    num(`${tf} liquidity ahead`, (d) => n(d) && n(d).liqAhead);
    num(`${tf} liquidity behind`, (d) => n(d) && (n(d).liqBehind == null ? null : Math.abs(n(d).liqBehind)));
    cat(`${tf} legs`, (d) => n(d) && n(d).legs ? n(d).legs.split(" ")[0] : null);
    num(`${tf} legs size`, (d) => (!n(d) ? undefined : n(d).legs ? Number(n(d).legs.split(" ")[1]) : null));
  }
  for (const tf of ["15m", "1h", "4h"]) {
    const o = (d) => d.ob && d.ob[tf];
    for (const k of ["inside", "aheadSide", "aheadLink", "behindSide", "behindLink"]) cat(`${tf} order block ${k}`, (d) => (o(d) ? o(d)[k] || "none" : null));
    num(`${tf} order block ahead`, (d) => o(d) && o(d).aheadAtr);
    num(`${tf} order block behind`, (d) => o(d) && o(d).behindAtr);
  }
}
defineFacts();

const tercile = (vals) => { const v = vals.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b); return v.length < 30 ? null : [v[Math.floor(v.length / 3)], v[Math.floor((2 * v.length) / 3)]]; };
// undefined: the touch has no such data (no fact). null: the thing is not there ("none")
const bucket = (x, cut) => (x === undefined ? null : x === null || !Number.isFinite(x) ? "none" : !cut ? null : x < cut[0] ? "low" : x < cut[1] ? "middle" : "high");

function touchFacts() {
  const all = new Map(), early = [];
  for (const s of SETS) for (const d of lines(path.join(C.dataRoot(s), "discover.jsonl"))) { all.set(`${d.coin}|${d.day}`, d); if (d.year < "2022") early.push(d); }
  const cuts = NUMERIC.map(([, f]) => tercile(early.map(f)));
  const out = new Map();
  for (const [k, d] of all) out.set(k, factsOfTouch(d, cuts));
  return out;
}
// the facts of one touch: never its "happened" part (what came after the touch)
function factsOfTouch(d, cuts) {
  const out = [];
  for (const [n, f] of CATEGORY) { const v = f(d); if (v != null) out.push(`${n}=${v}`); }
  NUMERIC.forEach(([n, f], i) => { const b = bucket(f(d), cuts[i]); if (b) out.push(`${n}=${b}`); });
  return out;
}

// ---- the plays of a round: one per day and entry, with its own facts and every stop and target result
function playsOf(round) {
  const rows = [];
  for (const s of SETS) for (const coin of C.COINS) for (const r of lines(path.join(C.dataRoot(s), `search-${round}-${coin}.jsonl`))) rows.push(r);
  const early = { minutes: [], wait: [] };
  for (const r of rows) for (const [eid, pl] of Object.entries(r.plays)) if (pl.res && r.year < "2022") { early.wait.push(pl.wait); early.minutes.push(minutesOf(r, eid)); }
  const cutM = tercile(early.minutes), cutW = tercile(early.wait), plays = [];
  const T = MODE.tradeFacts ? tradeFactsOf(rows) : null;
  for (const r of rows) for (const [eid, pl] of Object.entries(r.plays)) {
    if (!pl.res) continue;
    const own = [`minutes from the touch=${bucket(minutesOf(r, eid), cutM)}`, `wait to the fill=${bucket(pl.wait, cutW)}`];
    if (T) own.push(...T(r, eid));
    // riskAtr: the price over the ATR, so that a risk in percent of the price times it over 100 is the risk in ATR
    plays.push({ k: `${r.coin}|${r.day}`, coin: r.coin, side: pl.side || r.side, y: YEARS.indexOf(r.year), eid, fillAt: pl.fillAt, riskAtr: pl.atr > 0 ? pl.p / pl.atr / 100 : null, res: pl.res, own });
  }
  return plays;
}

// round 4 (rules.md 15:48): the facts at the trade's own moment, the setup's context, the coins together
const PATH_OF = { "5m close": "5m", "5m line": "5m", "15m close": "15m", "15m line": "15m", "the first 5m close beyond": "first close", "the first 5m break with the push": "break", "the first 15m close beyond": "15m first close", "the first 15m break with the push": "15m break" };
const CONTEXT_OF = { "5m": "B0", "15m": "R15", "first close": "CX2", break: "CB2" };
const TRIG_NUM = ["rsi", "vol", "legRatio"];
// the coins together at a coin's own moment (round 4, corrected 2026-11-08 16:30): only moments closed before it. Round 4
// first read "BTC has none" and "BTC later" apart, which needs the rest of the day: a lookahead, the round was void
function coinFlow(sameDay, coin) {
  const mine = sameDay.find((m) => m.coin === coin);
  if (!mine) return [];
  const before = sameDay.filter((m) => m.coin !== coin && m.at < mine.at), out = [];
  if (coin !== "BTC") { const btc = before.find((m) => m.coin === "BTC"); out.push(`BTC moved earlier=${!btc ? "not yet" : btc.side === mine.side ? "the same way" : "the other way"}`); }
  const same = before.filter((m) => m.side === mine.side).length, other = before.length - same;
  out.push(`coins moved earlier the same way=${same === 0 ? "0" : same <= 3 ? "1 to 3" : "4 or more"}`);
  out.push(`coins moved earlier the other way=${other === 0 ? "0" : other <= 3 ? "1 to 3" : "4 or more"}`);
  return out;
}
function tradeFactsOf(rows) {
  const trig = new Map(), ctx = new Map(), moments = new Map(), htf = new Map(), seq = new Map();
  for (const s of SETS) {
    const dir = C.dataRoot(s);
    for (const x of lines(path.join(dir, "trigfacts.jsonl"))) trig.set(`${x.coin}|${x.day}|${x.path}`, x.f);
    // round 6a (rules.md 16:15): where the extreme sits in the 5m and 15m swing leg and the 1H and 4H internal leg, the trader's fib
    for (const x of lines(path.join(dir, "htffib.jsonl"))) htf.set(`${x.coin}|${x.day}|${x.path}`, x.f);
    // round 6b (rules.md 16:31): the tools read as a sequence
    for (const x of lines(path.join(dir, "seqfacts.jsonl"))) seq.set(`${x.coin}|${x.day}|${x.path}`, x.f);
    // round 7 (rules.md 16:34): the reclaim's own facts, the same way
    for (const x of lines(path.join(dir, "reclaimfacts.jsonl"))) seq.set(`${x.coin}|${x.day}|${x.path}`, x.f);
    for (const [p, setup] of Object.entries(CONTEXT_OF)) for (const x of lines(path.join(dir, `context-${setup}.jsonl`))) ctx.set(`${x.coin}|${x.day}|${p}`, x);
    for (const x of [...lines(path.join(dir, "paths.jsonl")), ...lines(path.join(dir, "cont-paths.jsonl"))]) { const k = `${x.day}|${x.path}`; if (!moments.has(k)) moments.set(k, []); moments.get(k).push({ coin: x.coin, side: x.side, at: x.closeAt }); }
  }
  // the terciles of the numbers at the trigger, on 2019 to 2021
  const cuts = {};
  for (const [k, f] of trig) if (k.split("|")[1] < "2022") for (const [tf, v] of Object.entries(f)) for (const n of TRIG_NUM) { const key = `${tf} ${n}`; (cuts[key] = cuts[key] || []).push(v[n]); }
  for (const key of Object.keys(cuts)) cuts[key] = tercile(cuts[key]);
  return (r, eid) => {
    const p = PATH_OF[eid] || eid.replace(/ (fib [0-9.]+|gap|order block)$/, ""), out = [];
    const f = trig.get(`${r.coin}|${r.day}|${p}`);
    if (f) for (const [tf, v] of Object.entries(f)) for (const [n, x] of Object.entries(v)) {
      if (TRIG_NUM.includes(n)) { const b = bucket(x, cuts[`${tf} ${n}`]); if (b) out.push(`at the trigger ${tf} ${n}=${b}`); } else if (x != null) out.push(`at the trigger ${tf} ${n}=${x}`);
    }
    const h = htf.get(`${r.coin}|${r.day}|${p}`);
    if (h) for (const [tf, v] of Object.entries(h)) for (const [n, x] of Object.entries(v)) if (x != null) out.push(`fib ${tf} ${n}=${x}`);
    const q = seq.get(`${r.coin}|${r.day}|${p}`);
    if (q) for (const [n, x] of Object.entries(q)) if (x != null) out.push(`${n}=${x}`);
    const c = ctx.get(`${r.coin}|${r.day}|${p}`);
    if (c) for (const [n, x] of Object.entries(c)) if (!["coin", "day", "setup"].includes(n) && x != null) out.push(`context ${n}=${x}`);
    out.push(...coinFlow(moments.get(`${r.day}|${p}`) || [], r.coin));
    return out;
  };
}
function minutesOf(r, eid) {
  if (r.moments && r.moments[eid] != null) return r.moments[eid]; // round 5: the pullback moments carry their own name
  if (/^15m/.test(eid)) return r.m15;
  if (/^5m/.test(eid)) return r.m5;
  const m = r.moments || {};
  return /15m close beyond/.test(eid) ? m["15m first close"] : /15m break/.test(eid) ? m["15m break"] : /5m close beyond/.test(eid) ? m["first close"] : /5m break/.test(eid) ? m["break"] : null;
}
// the trades of one cell (an entry, a stop and a target, a slop rule), each with its fact ids
function tradesOf(plays, eid, st, slop) {
  const out = [];
  for (const p of plays) {
    if (p.eid !== eid || p.y < 0) continue;
    const v = p.res[st];
    if (!v) continue;
    const [res, tR, , , base, , riskPct, R] = v;
    if (res !== "w" && res !== "l") continue;
    if (slop === "0.1%") { if (!(riskPct >= 0.1)) continue; } else if (slop && !(p.riskAtr != null && riskPct * p.riskAtr >= slop)) continue;
    out.push({ k: p.k, y: p.y, w: res === "w" ? 1 : 0, R, b: base == null ? 0 : base, tR, f: p.ids, fillAt: p.fillAt, coin: p.coin, side: p.side });
  }
  return out;
}

let TRIES = 0;
// ---- the screen of one cell: counters per fact and year, chosen facts and pairs per test year
function screenCell(trades, F) {
  const NY = YEARS.length, cnt = new Float64Array(F * NY * 4), base = new Float64Array(NY * 4);
  for (const t of trades) {
    const add = (arr, o) => { arr[o] += 1; arr[o + 1] += t.w; arr[o + 2] += t.R; arr[o + 3] += t.b; };
    add(base, t.y * 4);
    for (const f of t.f) add(cnt, (f * NY + t.y) * 4);
  }
  // the sum over the years before yi, with each year's own count and R (for the stability of round 2)
  const sumBefore = (arr, o0, yi) => { let n = 0, w = 0, R = 0, B = 0; const ys = []; for (let y = 0; y < yi; y++) { const o = o0 + y * 4; n += arr[o]; w += arr[o + 1]; R += arr[o + 2]; B += arr[o + 3]; ys.push([arr[o], arr[o + 2]]); } return { n, w, R, B, ys }; };
  // round 1 (rules.md 14:13): the win rate. Round 2 (15:01): the R a trade, above 0 in every year of 10 trades or more but one
  const stable = (s) => s.ys.filter(([n, R]) => n >= 10 && !(R > 0)).length <= 1;
  const pass = MODE.by === "r" ? (s) => s.n >= MODE.n && s.R / s.n >= MODE.r && s.R > s.B && stable(s) : (s) => s.n >= BAR.n && s.w / s.n >= BAR.win && s.R / s.n >= BAR.r && s.R > s.B;
  const lift = MODE.by === "r" ? (s, b) => s.R / s.n - b.R / b.n >= MODE.lift : (s, b) => s.w / s.n - b.w / b.n >= BAR.lift;
  const chosen = [];
  for (const Y of TEST) {
    const yi = YEARS.indexOf(Y), b = sumBefore(base, 0, yi);
    if (!b.n) continue;
    TRIES++;
    if (pass(b)) chosen.push({ Y, facts: [], pn: b.n, pR: b.R });
    const lifts = [];
    for (let f = 0; f < F; f++) {
      const s = sumBefore(cnt, f * NY * 4, yi);
      if (!s.n) continue;
      TRIES++;
      if (pass(s)) chosen.push({ Y, facts: [f], pn: s.n, pR: s.R });
      if (s.n >= BAR.liftN && lift(s, b)) lifts.push([f, MODE.by === "r" ? s.R / s.n : s.w / s.n]);
    }
    const cand = new Set(lifts.sort((a, c) => c[1] - a[1]).slice(0, BAR.top).map((x) => x[0]));
    if (cand.size >= 2) {
      const pc = new Map();
      for (const t of trades) {
        if (t.y >= yi) continue;
        const has = t.f.filter((f) => cand.has(f));
        for (let a = 0; a < has.length; a++) for (let c = a + 1; c < has.length; c++) {
          const k = has[a] * 100000 + has[c];
          let s = pc.get(k);
          if (!s) { s = { n: 0, w: 0, R: 0, B: 0, ys: Array.from({ length: yi }, () => [0, 0]) }; pc.set(k, s); }
          s.n++; s.w += t.w; s.R += t.R; s.B += t.b; s.ys[t.y][0]++; s.ys[t.y][1] += t.R;
        }
      }
      TRIES += pc.size;
      for (const [k, s] of pc) if (pass(s)) chosen.push({ Y, facts: [Math.floor(k / 100000), k % 100000], pn: s.n, pR: s.R });
    }
  }
  // the test year's trades of every choice
  return chosen.map((c) => { const yi = YEARS.indexOf(c.Y); return { ...c, trades: trades.filter((t) => t.y === yi && c.facts.every((f) => t.f.includes(f))).map((t) => [t.k, t.side, t.w, t.R, t.fillAt]) }; });
}

function shuffled(factsOf, seed) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const byYear = new Map();
  for (const k of factsOf.keys()) { const y = k.split("|")[1].slice(0, 4); if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(k); }
  const out = new Map();
  for (const ks of byYear.values()) {
    const v = ks.map((k) => factsOf.get(k));
    for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; }
    // the coin stays with its own day: it is the trade's, not the day's
    ks.forEach((k, i) => { const coinFact = factsOf.get(k).find((f) => f.startsWith("coin=")); out.set(k, [coinFact, ...v[i].filter((f) => !f.startsWith("coin="))]); });
  }
  return out;
}

// round 4 (rules.md 15:48): the trade's own facts shuffled across the trades of the same entry and year
function shuffledOwn(plays, seed) {
  let a = (seed * 7 + 13) >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const groups = new Map(), out = plays.map((p) => p.own);
  plays.forEach((p, i) => { const g = `${p.eid}|${p.y}`; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(i); });
  for (const idx of groups.values()) { const v = idx.map((i) => plays[i].own); for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } idx.forEach((i, n) => { out[i] = v[n]; }); }
  return out;
}

// every cell of every round on one set of touch facts
function run(rounds, factsOf, ids, keep, seed) {
  const out = [];
  for (const plays of rounds) {
    const own = seed == null || !MODE.tradeFacts ? plays.map((p) => p.own) : shuffledOwn(plays, seed);
    plays.forEach((p, i) => { p.ids = [...(factsOf.get(p.k) || []), ...own[i]].map((x) => ids.get(x)).filter((x) => x != null); });
    const cells = new Map();
    for (const p of plays) { if (!cells.has(p.eid)) cells.set(p.eid, new Set()); for (const st of Object.keys(p.res)) cells.get(p.eid).add(st); }
    for (const [eid, sts] of cells) for (const st of sts) for (const slop of SLOP) for (const c of screenCell(tradesOf(plays, eid, st, slop), ids.size)) out.push(keep ? { cell: `${eid}|${st}|${slop}`, ...c } : { Y: c.Y, n: c.facts.length });
  }
  return out;
}

// the book of a screen (rules.md 15:01): every choice of a year, its trades of that year, one per coin and day (the first to
// fill), with its accounts in real order at 1 percent
function bookOf(choices) {
  const one = new Map();
  for (const c of choices) for (const [k, side, w, R, fillAt] of c.trades) if (!one.has(k) || fillAt < one.get(k).fillAt) one.set(k, { k, side, w, R, fillAt });
  const tr = [...one.values()].sort((a, b) => a.fillAt - b.fillAt), n = tr.length;
  let eq = 0, day = null, dl = 0, passed = 0, failed = 0;
  for (const t of tr) { const d = new Date(t.fillAt).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" }); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; eq += t.R; dl += Math.min(0, t.R); if (eq >= 10) { passed++; eq = 0; } else if (eq <= -6) { failed++; eq = 0; } }
  return { trades: n, aYear: Math.round(n / 4.85), win: n ? Math.round((1000 * tr.reduce((s, t) => s + t.w, 0)) / n) / 10 : null, R: n ? Math.round((1000 * tr.reduce((s, t) => s + t.R, 0)) / n) / 1000 : null, passed, failed };
}

// round 3 (rules.md 15:26): the K strongest stories of each year. A story is an entry with its facts, its variant the
// stop, target and slop rule with the best R a trade before the year. Scored by that R times n / (n + 200)
function topBook(choices, K) {
  const picked = [];
  for (const Y of TEST) {
    const best = new Map();
    for (const c of choices) {
      if (c.Y !== Y || !c.pn) continue;
      const story = `${c.cell.split("|")[0]}|${c.facts.slice().sort((a, b) => a - b).join("&")}`, r = c.pR / c.pn;
      if (!best.has(story) || r > best.get(story).r) best.set(story, { c, r, score: r * (c.pn / (c.pn + 200)) });
    }
    picked.push(...[...best.values()].sort((a, b) => b.score - a.score).slice(0, K).map((x) => x.c));
  }
  return { book: bookOf(picked), picked };
}

function main() {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const shuffles = Number(opt("--shuffles", 20)), name = opt("--out", "round-p8-1");
  MODE.by = opt("--by", "win");
  MODE.tradeFacts = args.includes("--trade-facts");
  if (args.includes("--trader-floor")) SLOP = ["0.1%", 0.5, 1];
  const t0 = Date.now(), factsOf = touchFacts();
  const rounds = opt("--rounds", "m1,m2").split(",").map(playsOf);
  const ids = new Map();
  for (const f of factsOf.values()) for (const x of f) if (!ids.has(x)) ids.set(x, ids.size);
  for (const plays of rounds) for (const p of plays) for (const x of p.own) if (!ids.has(x)) ids.set(x, ids.size);
  const names = [...ids.keys()];
  console.log(`${rounds.map((p) => p.length).join(" and ")} plays, ${ids.size} facts, ${Math.round((Date.now() - t0) / 1000)}s`);
  const real = run(rounds, factsOf, ids, true), tries = TRIES;
  console.log(`real: ${real.length} choices, ${tries} tries, ${Math.round((Date.now() - t0) / 1000)}s`);
  const luck = [], luckBooks = [];
  for (let s = 0; s < shuffles; s++) {
    const sh = run(rounds, shuffled(factsOf, 20261108 + s), ids, true, s);
    luck.push(Object.fromEntries(TEST.map((Y) => [Y, sh.filter((c) => c.Y === Y && c.facts.length).length])));
    luckBooks.push({ all: bookOf(sh), top5: topBook(sh, 5).book, top10: topBook(sh, 10).book, top20: topBook(sh, 20).book });
    console.log(`shuffle ${s + 1}: ${JSON.stringify(luck[luck.length - 1])}, book ${JSON.stringify(luckBooks[luckBooks.length - 1])}, ${Math.round((Date.now() - t0) / 1000)}s`);
  }
  const top10 = topBook(real, 10);
  const book = { all: bookOf(real), top5: topBook(real, 5).book, top10: top10.book, top20: topBook(real, 20).book };
  const topStories = top10.picked.map((c) => ({ Y: c.Y, cell: c.cell, facts: c.facts.map((f) => names[f]), before: { n: c.pn, R: Math.round((1000 * c.pR) / c.pn) / 1000 }, test: { n: c.trades.length, w: c.trades.reduce((s, t) => s + t[2], 0), R: Math.round(1000 * c.trades.reduce((s, t) => s + t[3], 0)) / 1000 } }));
  console.log(`the book: ${JSON.stringify(book)}`);
  // every distinct choice (a cell with its facts) and how its test years went
  const byChoice = new Map();
  for (const c of real) {
    const k = `${c.cell}|${c.facts.map((f) => names[f]).join(" & ")}`;
    if (!byChoice.has(k)) byChoice.set(k, { cell: c.cell, facts: c.facts.map((f) => names[f]), years: {}, trades: [] });
    const n = c.trades.length, w = c.trades.reduce((s, t) => s + t[2], 0), R = c.trades.reduce((s, t) => s + t[3], 0);
    byChoice.get(k).years[c.Y] = { n, w, R: Math.round(R * 100) / 100 };
    byChoice.get(k).trades.push(...c.trades);
  }
  const choices = [...byChoice.values()].map((c) => {
    const ys = Object.values(c.years).filter((y) => y.n >= 5), held = ys.filter((y) => y.w / y.n >= BAR.win).length;
    const n = ys.reduce((s, y) => s + y.n, 0), w = ys.reduce((s, y) => s + y.w, 0), R = ys.reduce((s, y) => s + y.R, 0);
    return { ...c, chosenYears: Object.keys(c.years).length, held, n, win: n ? w / n : null, R: n ? R / n : null };
  });
  const perYear = Object.fromEntries(TEST.map((Y) => [Y, real.filter((c) => c.Y === Y && c.facts.length).length]));
  const summary = { at: new Date().toISOString(), by: MODE.by, plays: rounds.map((p) => p.length), facts: ids.size, tries, perYear, luck, luckBooks, book, topStories, choices: choices.length, kept: choices.filter((c) => c.held >= 4).length };
  fs.writeFileSync(path.join(C.dataRoot(), `screen-${name}.json`), JSON.stringify({ summary, choices }));
  console.log(JSON.stringify(summary));
}

module.exports = { MODE, bookOf, topBook, shuffledOwn, coinFlow, factsOfTouch, NUMERIC, YEARS, touchFacts, playsOf, tradesOf, screenCell, shuffled, BAR };
if (require.main === module) main();
