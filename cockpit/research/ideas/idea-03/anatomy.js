// The anatomy of the reversal, idea 3 step 3 (docs/ideas/idea-03/rules.md, 2026-11-08 01:40 and 01:50): for every event
// of the learning set with a change of character against the sweep inside London (the 5m path, and the 15m path beside
// it), how often the trade reaches 1R, 1.5R, 2R and 3R before its stop, in a grid of 640 cells (2 paths, 2 entries, 5
// stops, 4 targets, 2 windows, 4 latest moments), against ten random minutes after the same touch raced from their own
// price with the same stop distance. Then how often each level of the map is reached before the stop. Whole days for
// every interval, the shuffled count for the grid's best cell. The sealed set is never read.
//
// The race follows lib/sim.js `play` to the minute: the stop on a touch from the fill minute, a target on a trade
// through from the next minute, both in one minute the stop, at most 24 hours, an exchange silence before the result
// makes it unknown. One pass per fill finds every stop and target crossing at once, so the cells cost one read.
//
// Run: node cockpit/research/ideas/idea-03/anatomy.js learning [--coins A,B] [--shuffles 200]
//   Writes <data home>/idea-03/learning/anatomy.json and docs/ideas/idea-03/anatomy.md.
"use strict";
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const M = require("../../../engine/market.js");
const ST = require("../../../engine/nexus-overlay.js").SETTINGS;
const C = require("./common.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR, M15 = 15 * MIN;
const PATHS = ["5m", "15m"], ENTRIES = ["close", "line"], STOPS = [0.5, 0.75, 1, 1.25, 1.5], TARGETS = [1, 1.5, 2, 3];
const WINDOWS = ["W0", "W1"], LATEST = [Infinity, 30, 60, 90], DRAWS = 10, SEED = 20261108, HOLD = C.TH.afterHours * HOUR;
const GROUP = { BTC: "majors", ETH: "majors", ALGO: "thin", ATOM: "thin", CRV: "thin", JTO: "thin", JUP: "thin" };
const groupOf = (coin) => GROUP[coin] || "large";
const breakEven = (k) => 1 / (1 + k);

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };
const readLines = (p) => fs.readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
function silenceIn(sil, a, b) { for (const s of sil) if (s[1] > a && s[0] < b) return s; return null; }

// a fill as lib/sim.js fillOf: a market at the open of the first minute at or after `from`, a limit on a trade through
// its price (at the open when the minute gaps through), nothing at or after `end`
function fill(m1, kind, side, price, from, end) {
  let i = at(m1, from);
  if (kind === "market") return i < m1.length && m1[i].time < end ? { i, t: m1[i].time, price: m1[i].open } : null;
  for (; i < m1.length && m1[i].time < end; i++) {
    const b = m1[i];
    if (side === 1 ? b.low < price : b.high > price) return { i, t: b.time, price: side === 1 ? Math.min(price, b.open) : Math.max(price, b.open) };
  }
  return null;
}

// one pass from a fill: for every stop multiple the first stop minute, and for every target the first minute it trades
// through (from the next minute), with the silence rule. Returns per stop index an array of results over the targets:
// "win" | "loss" | "open" | "unknown". `levels` (optional) are prices in front, read with the stop at multiple 1.
function race(m1, sil, f, side, d, levels) {
  const end = f.t + HOLD, s = silenceIn(sil, f.t, end), lim = s ? s[0] : end;
  const stopAt = STOPS.map(() => null), hitAt = STOPS.map(() => TARGETS.map(() => null)), lvlAt = (levels || []).map(() => null);
  let last = null, todo = STOPS.length;
  for (let k = f.i; k < m1.length && m1[k].time < lim && todo > 0; k++) {
    const b = m1[k]; last = b.time;
    const adverse = side === 1 ? f.price - b.low : b.high - f.price, favour = side === 1 ? b.high - f.price : f.price - b.low;
    for (let j = 0; j < STOPS.length; j++) {
      if (stopAt[j] != null) continue;
      if (adverse >= STOPS[j] * d) { stopAt[j] = b.time; todo--; continue; }
      if (k > f.i) for (let q = 0; q < TARGETS.length; q++) if (hitAt[j][q] == null && favour > TARGETS[q] * STOPS[j] * d) hitAt[j][q] = b.time;
    }
    if (levels && k > f.i && stopAt[2] == null) for (let q = 0; q < levels.length; q++) if (lvlAt[q] == null && (side === 1 ? b.high > levels[q] : b.low < levels[q])) lvlAt[q] = b.time;
  }
  const unresolved = s || last == null || last < end - HOUR ? "unknown" : "open";
  const out = STOPS.map((_, j) => TARGETS.map((__, q) => (hitAt[j][q] != null && (stopAt[j] == null || hitAt[j][q] < stopAt[j]) ? "win" : stopAt[j] != null ? "loss" : unresolved)));
  const lv = (levels || []).map((_, q) => (lvlAt[q] != null && (stopAt[2] == null || lvlAt[q] < stopAt[2]) ? "win" : stopAt[2] != null ? "loss" : unresolved));
  return { out, lv };
}

// the 15m changes of character, as cut-cases.js reads the 5m ones
function chochs15(b15) {
  const it = M.internalStructureSeries(b15, ST.cbLength), out = [];
  for (let i = 0; i < b15.length; i++) if (it[i] && it[i].event && it[i].isChoch) out.push({ closeAt: b15[i].time + M15, dir: it[i].dir, line: it[i].level });
  return out;
}

const KIND = (k) => (/EMA/.test(k) ? null : /^London open/.test(k) ? "London open" : /^Asia/.test(k) ? "other Asia side" : /^PD/.test(k) ? "previous day" : /^P4H/.test(k) ? "previous 4H" : /^PW/.test(k) ? "previous week" : /swing/.test(k) ? "swing point" : /FVG/.test(k) ? "gap edge" : /S\/R/.test(k) ? "S/R edge" : /liquidity/.test(k) ? "liquidity" : "other");

function main() {
  const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
  const coinsArg = opt("--coins", null), shuffles = Number(opt("--shuffles", 200)), set = args[0];
  if (set !== "learning") { console.error("usage: node cockpit/research/ideas/idea-03/anatomy.js learning [--coins A,B] [--shuffles 200]"); process.exit(2); }
  const dir = C.dataRoot(set), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z");
  const silAll = JSON.parse(fs.readFileSync(C.path.join(dir, "silences.json"), "utf8"));
  const coins = coinsArg ? coinsArg.split(",") : C.COINS;
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  const trades = []; // one record per event and path: the day, coin, year, minutes, and per entry and window the results
  const levelRows = [];
  const counts = { events: 0, noRoom: 0 };
  const t0 = Date.now();
  try {
    for (const coin of coins) {
      const file = C.path.join(dir, `cases-${coin}.jsonl`);
      if (!fs.existsSync(file)) continue;
      const cases = readLines(file).filter((c) => c.touchAt >= from && c.touchAt < to);
      const sil = Array.isArray(silAll) ? silAll : silAll[coin] || [];
      const m1 = db.prepare("SELECT t,o,h,l,c FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c }));
      const b15 = db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf='15m' AND t>=? AND t<? ORDER BY t").all(coin, from - 20 * DAY, to + DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
      const ch15 = chochs15(b15);
      for (const c of cases) {
        counts.events++;
        const side = c.side === "high" ? -1 : 1, T = c.touchAt, lon = { start: c.londonStart, end: c.londonEnd };
        const paths = {};
        if (!c.trigger.noTrigger) paths["5m"] = { closeAt: c.trigger.choch_at, line: c.trigger.choch_line, extreme: c.map.stop };
        const k15 = ch15.find((x) => x.closeAt > T && x.closeAt <= lon.end && x.dir === side);
        if (k15) {
          const span = m1.slice(at(m1, T), at(m1, k15.closeAt));
          if (span.length) paths["15m"] = { closeAt: k15.closeAt, line: k15.line, extreme: side === -1 ? Math.max(...span.map((b) => b.high)) : Math.min(...span.map((b) => b.low)) };
        }
        for (const p of PATHS) {
          const P = paths[p]; if (!P) continue;
          // per window, ten random minutes from the trade's own moment on: the random minute knows the touch and the
          // trigger, as the trade does, and nothing after (rules.md 2026-11-08 01:57, the baseline that knew the trigger)
          const r = rng(hash(`${coin}|${c.day}|${p}|${SEED}`)), randomAt = {};
          for (const w of WINDOWS) {
            const a = w === "W1" ? Math.max(P.closeAt, lon.start + 30 * MIN) : P.closeAt, e = w === "W1" ? lon.end - 10 * MIN : lon.end;
            randomAt[w] = e > a ? Array.from({ length: DRAWS }, () => a + Math.floor(r() * ((e - a) / MIN)) * MIN) : [];
          }
          const rec = { coin, day: c.day, year: c.day.slice(0, 4), group: groupOf(coin), path: p, minutes: Math.round((P.closeAt - T) / MIN), cells: {} };
          for (const e of ENTRIES) for (const w of WINDOWS) {
            const a = w === "W1" ? Math.max(P.closeAt, lon.start + 30 * MIN) : P.closeAt, end = w === "W1" ? lon.end - 10 * MIN : lon.end;
            const f = fill(m1, e === "close" ? "market" : "limit", side, P.line, a, end);
            if (!f) continue;
            const d = side * (f.price - P.extreme);
            if (!(d > 0)) { counts.noRoom++; continue; }
            const want = p === "5m" && e === "close" && w === "W0";
            const lv = want ? (c.map.levels || []).filter((l) => l.alive && l.target && KIND(l.kind) && side * (l.price - f.price) > 0) : [];
            const res = race(m1, sil, f, side, d, lv.map((l) => l.price));
            // the baseline: the same window's random minutes, each from its own open, the same stop distance in price
            const base = [], baseLv = lv.map(() => []);
            for (const t of randomAt[w]) {
              const g = fill(m1, "market", side, null, t, end);
              if (!g) continue;
              const lvR = lv.map((l) => (side * (l.price - g.price) > 0 ? l.price : null));
              const rr = race(m1, sil, g, side, d, lvR.map((x) => (x == null ? (side === 1 ? Infinity : -Infinity) : x)));
              base.push(rr.out);
              lvR.forEach((x, q) => { if (x != null) baseLv[q].push(rr.lv[q]); });
            }
            rec.cells[`${e}|${w}`] = { out: res.out, base };
            if (want) lv.forEach((l, q) => levelRows.push({ coin, day: c.day, kind: KIND(l.kind), r: l.r, res: res.lv[q], base: baseLv[q] }));
          }
          trades.push(rec);
        }
      }
      console.log(`${coin}: ${cases.length} events, ${trades.length} path records so far, ${Math.round((Date.now() - t0) / 1000)}s`);
    }
  } finally { db.close(); }

  // the cells
  const winOf = (x) => (x === "win" ? 1 : 0), known = (x) => x !== "unknown";
  const cellKeys = [];
  for (const p of PATHS) for (const e of ENTRIES) for (const w of WINDOWS) for (const L of LATEST) for (let j = 0; j < STOPS.length; j++) for (let q = 0; q < TARGETS.length; q++) cellKeys.push({ p, e, w, L, j, q });
  // per cell, the per trade pairs (day, trade win 0 or 1, baseline mean) after the unknown are left out
  const pairsOf = (k, filt = () => true) => {
    const rows = [];
    for (const t of trades) {
      if (t.path !== k.p || t.minutes > k.L || !filt(t)) continue;
      const cell = t.cells[`${k.e}|${k.w}`]; if (!cell) continue;
      const x = cell.out[k.j][k.q]; if (!known(x)) continue;
      const bs = cell.base.map((o) => o[k.j][k.q]).filter(known);
      rows.push({ day: t.day, w: winOf(x), b: bs.length ? bs.reduce((s, y) => s + winOf(y), 0) / bs.length : null, open: x === "open" ? 1 : 0, key: `${t.coin}|${t.day}|${t.path}` });
    }
    return rows;
  };
  const wilsonLow = (w, n) => { if (!n) return null; const z = 1.96, ph = w / n, den = 1 + (z * z) / n; return (ph + (z * z) / (2 * n) - z * Math.sqrt((ph * (1 - ph)) / n + (z * z) / (4 * n * n))) / den; };
  const bootDiff = (rows, seed) => {
    const byDay = new Map();
    for (const x of rows) { if (x.b == null) continue; const o = byDay.get(x.day) || { n: 0, w: 0, b: 0 }; o.n++; o.w += x.w; o.b += x.b; byDay.set(x.day, o); }
    const days = Array.from(byDay.values()); if (days.length < 10) return null;
    const rr = rng(seed), out = [];
    for (let s = 0; s < 2000; s++) { let n = 0, w = 0, b = 0; for (let i = 0; i < days.length; i++) { const o = days[Math.floor(rr() * days.length)]; n += o.n; w += o.w; b += o.b; } out.push((w - b) / n); }
    out.sort((a, b) => a - b);
    return [out[Math.floor(0.025 * out.length)], out[Math.floor(0.975 * out.length)]];
  };
  const summarize = (rows, k, seed) => {
    const n = rows.length, w = rows.reduce((s, x) => s + x.w, 0), bRows = rows.filter((x) => x.b != null);
    const b = bRows.length ? bRows.reduce((s, x) => s + x.b, 0) / bRows.length : null, days = new Set(rows.map((x) => x.day)).size;
    return { n, days, wins: w, p: n ? w / n : null, b, diff: n && b != null ? w / n - b : null, ci: seed ? bootDiff(rows, seed) : null, wilsonLow: wilsonLow(w, n), breakEven: breakEven(TARGETS[k.q]), open: rows.reduce((s, x) => s + x.open, 0) };
  };
  const out = { idea: 3, step: 3, set, run: new Date().toISOString(), counts, cells: [], levels: [], shuffled: null };
  const allPairs = [];
  for (const [i, k] of cellKeys.entries()) {
    const rows = pairsOf(k);
    allPairs.push(rows);
    const s = summarize(rows, k, SEED + i);
    const byYear = {}, byGroup = {};
    for (const y of ["2022", "2023", "2024", "2025"]) byYear[y] = summarize(rows.filter((x) => x.day.startsWith(y)), k, null);
    for (const g of ["majors", "large", "thin"]) byGroup[g] = summarize(pairsOf(k, (t) => t.group === g), k, null);
    out.cells.push({ path: k.p, entry: k.e, window: k.w, latest: k.L === Infinity ? "any" : k.L, stop: STOPS[k.j], target: TARGETS[k.q], ...s, byYear, byGroup });
  }
  // the shuffled count: within each day each trade swaps its outcome with its baseline with probability one half
  const real = Math.max(...out.cells.filter((c) => c.diff != null && c.n >= 30).map((c) => c.diff));
  const maxes = [], rr = rng(SEED);
  const keysAll = Array.from(new Set(allPairs.flat().map((x) => x.key)));
  for (let s = 0; s < shuffles; s++) {
    const flip = new Map(keysAll.map((k) => [k, rr() < 0.5]));
    let best = -Infinity;
    for (const rows of allPairs) {
      if (rows.length < 30) continue;
      let w = 0, b = 0, n = 0;
      for (const x of rows) { if (x.b == null) continue; n++; if (flip.get(x.key)) { w += x.b; b += x.w; } else { w += x.w; b += x.b; } }
      if (n) best = Math.max(best, (w - b) / n);
    }
    maxes.push(best);
  }
  maxes.sort((a, b) => a - b);
  out.shuffled = { shuffles, realBest: real, p95: maxes[Math.floor(0.95 * maxes.length)], median: maxes[Math.floor(0.5 * maxes.length)], shareAtOrAbove: maxes.filter((x) => x >= real).length / maxes.length };
  // the levels
  const kinds = Array.from(new Set(levelRows.map((x) => x.kind)));
  for (const kd of kinds) {
    const rows = levelRows.filter((x) => x.kind === kd && known(x.res));
    const bs = rows.map((x) => x.base.filter(known)).filter((a) => a.length);
    out.levels.push({ kind: kd, n: rows.length, days: new Set(rows.map((x) => x.day)).size, p: rows.length ? rows.reduce((s, x) => s + winOf(x.res), 0) / rows.length : null, b: bs.length ? bs.reduce((s, a) => s + a.reduce((t, y) => t + winOf(y), 0) / a.length, 0) / bs.length : null, medianR: rows.length ? rows.map((x) => x.r).sort((a, b) => a - b)[Math.floor(rows.length / 2)] : null });
  }
  out.seconds = Math.round((Date.now() - t0) / 1000);
  fs.writeFileSync(C.path.join(dir, "anatomy.json"), JSON.stringify(out));
  writeReport(out);
  console.log(`idea 3 anatomy: ${counts.events} events, ${trades.length} path records, ${out.cells.length} cells, best difference ${real.toFixed(3)} against shuffled p95 ${out.shuffled.p95.toFixed(3)}, ${out.seconds}s`);
}

const pc = (x) => (x == null ? "" : `${Math.round(x * 1000) / 10}`);
const ci = (c) => (c ? `${pc(c[0])} to ${pc(c[1])}` : "");
function writeReport(o) {
  const L = [];
  L.push("# Idea 3, step 3: the anatomy of the reversal", "");
  L.push(`Written by \`node cockpit/research/ideas/idea-03/anatomy.js learning\` (${o.run.slice(0, 16)} UTC), the rules in`);
  L.push("`rules.md` 2026-11-08 01:40 and 01:50. Learning years only. All numbers are in percent of the trades; the");
  L.push("difference is the trade's reach rate less the random minute's, its interval from whole days resampled.", "");
  L.push(`Events read: ${o.counts.events}. Fills with no room for a stop (at or beyond the sweep extreme): ${o.counts.noRoom}.`, "");
  L.push("## The shuffled count", "");
  L.push(`The largest difference over the cells with 30 trades or more: ${pc(o.shuffled.realBest)} points. The same search with each`);
  L.push(`trade's outcome swapped with its baseline at random within its day, ${o.shuffled.shuffles} times: median ${pc(o.shuffled.median)}, 95th percentile`);
  L.push(`${pc(o.shuffled.p95)}, share at or above the real best ${pc(o.shuffled.shareAtOrAbove)} percent.`, "");
  const table = (title, f) => {
    L.push(`## ${title}`, "");
    L.push("| Stop | Target | Trades | Days | Reach | Random | Difference | Day interval | Wilson low | Break even |");
    L.push("|---|---|---|---|---|---|---|---|---|---|");
    for (const c of o.cells.filter(f)) L.push(`| ${c.stop} | ${c.target}R | ${c.n} | ${c.days} | ${pc(c.p)} | ${pc(c.b)} | ${pc(c.diff)} | ${ci(c.ci)} | ${pc(c.wilsonLow)} | ${pc(c.breakEven)} |`);
    L.push("");
  };
  for (const p of PATHS) for (const e of ENTRIES) table(`The ${p} path, entry at the ${e}, window W0, any moment`, (c) => c.path === p && c.entry === e && c.window === "W0" && c.latest === "any");
  L.push("## Every cell that beats the random minute from whole days and clears its break even", "");
  const good = o.cells.filter((c) => c.ci && c.ci[0] > 0 && c.wilsonLow != null && c.wilsonLow > c.breakEven);
  if (!good.length) L.push("None of the 640 cells.", "");
  else {
    L.push("| Path | Entry | Window | Latest | Stop | Target | Trades | Reach | Random | Day interval | Wilson low | Years above random |");
    L.push("|---|---|---|---|---|---|---|---|---|---|---|---|");
    for (const c of good) L.push(`| ${c.path} | ${c.entry} | ${c.window} | ${c.latest} | ${c.stop} | ${c.target}R | ${c.n} | ${pc(c.p)} | ${pc(c.b)} | ${ci(c.ci)} | ${pc(c.wilsonLow)} | ${Object.values(c.byYear).filter((y) => y.diff != null && y.diff > 0).length} of 4 |`);
    L.push("");
  }
  L.push("## The main cell by year and by coin group (5m, close, W0, any moment, stop 1, target 1.5R)", "");
  const main = o.cells.find((c) => c.path === "5m" && c.entry === "close" && c.window === "W0" && c.latest === "any" && c.stop === 1 && c.target === 1.5);
  if (main) {
    L.push("| Slice | Trades | Reach | Random | Difference |", "|---|---|---|---|---|");
    for (const [y, s] of Object.entries(main.byYear)) L.push(`| ${y} | ${s.n} | ${pc(s.p)} | ${pc(s.b)} | ${pc(s.diff)} |`);
    for (const [g, s] of Object.entries(main.byGroup)) L.push(`| ${g} | ${s.n} | ${pc(s.p)} | ${pc(s.b)} | ${pc(s.diff)} |`);
    L.push("");
  }
  L.push("## The levels of the map (5m, close, W0, stop 1)", "");
  L.push("| Level | Times in front | Days | Median distance | Reached before the stop | Random minute |", "|---|---|---|---|---|---|");
  for (const l of o.levels.sort((a, b) => b.n - a.n)) L.push(`| ${l.kind} | ${l.n} | ${l.days} | ${l.medianR}R | ${pc(l.p)} | ${pc(l.b)} |`);
  L.push("", "Every cell, with its years and coin groups, is in `%LOCALAPPDATA%/nexus-trading-indicator/idea-03/learning/anatomy.json`.");
  fs.writeFileSync(require("path").join(__dirname, "../../../../docs/ideas/idea-03/anatomy.md"), L.join("\n") + "\n");
}

if (require.main === module) main();
else module.exports = { chochs15, KIND, groupOf, race, fill };
