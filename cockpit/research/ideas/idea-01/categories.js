// Phase 6 step 2 (docs/ideas/idea-01/rules.md, 2026-11-08 12:19): the categories K1 to K8 of the 5m reversal, each a
// fact at the trigger's close, read walk-forward on a play3 setup (RVL, RVM). For each test year from 2022 a category is
// kept when on the years before it its win rate is 5 points or more above the setup's on 50 trades or more. The kept
// categories' trades of the test year, one per coin and day, make the book. Each category's own test-year trades beside.
// The book is written as play3-<setup>K.jsonl so the scoreboard reads it with the locked trades.
//
// Run: node cockpit/research/ideas/idea-01/categories.js <setup>
//   A continuation setup (CX..., CB...) reads the continuation categories of rules.md 2026-11-08 12:33 instead.
"use strict";
const fs = require("fs");
const path = require("path");
const C = require("./common.js");
const ES = require("../../../tools/entry-state.js");

const SETS = ["unseen", "learning", "sealed"], TEST = ["2022", "2023", "2024", "2025", "2026"], GAP = 0.05, MIN_N = 50;
const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const rel = (v, side) => (v === "up" ? (side === 1 ? "with" : "against") : v === "down" ? (side === -1 ? "with" : "against") : null);
const berlinDay = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
function accounts(trades) {
  let eq = 0, day = null, dl = 0, p = 0, f = 0;
  for (const t of trades.slice().sort((a, b) => a.fillAt - b.fillAt)) { const d = berlinDay(t.fillAt); if (d !== day) { day = d; dl = 0; } if (dl <= -1) continue; eq += t.R; dl += Math.min(0, t.R); if (eq >= 10) { p++; eq = 0; } else if (eq <= -6) { f++; eq = 0; } }
  return `${p} passed, ${f} failed`;
}
const sum = (a, yrs) => (a.length ? `${a.length} trades (${Math.round(a.length / yrs)} a year), ${(100 * mean(a.map((t) => (t.exit === "target" ? 1 : 0)))).toFixed(1)} percent, ${mean(a.map((t) => t.R)).toFixed(3)}R, ${accounts(a)}` : "no trades");

// the facts at the trigger's close, read once per set (trigger-facts.jsonl)
function factsOf(set) {
  const dir = C.dataRoot(set), file = path.join(dir, "trigger-facts.jsonl");
  if (fs.existsSync(file)) return new Map(lines(file).map((x) => [`${x.coin}|${x.day}`, x]));
  const disc = new Map(lines(path.join(dir, "discover.jsonl")).map((x) => [`${x.coin}|${x.day}`, x]));
  const p15 = new Map(lines(path.join(dir, "paths.jsonl")).filter((p) => p.path === "15m").map((p) => [`${p.coin}|${p.day}`, p]));
  const cases = new Map(); for (const coin of C.COINS) for (const c of lines(path.join(dir, `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
  const out = [];
  for (const p of lines(path.join(dir, "paths.jsonl")).filter((r) => r.path === "5m")) {
    const k = `${p.coin}|${p.day}`, x = disc.get(k), c = cases.get(k), q15 = p15.get(k); if (!x || !c) continue;
    const st = ES.entryState(p.coin, p.closeAt, p.line, undefined), s = p.side, a = x.units.atr15;
    const r15 = st["15m"] && st["15m"].rsi.value != null ? (s === 1 ? st["15m"].rsi.value : 100 - st["15m"].rsi.value) : null;
    const lb = st["1h"] && st["1h"].internal.lastBreak;
    out.push({
      coin: p.coin, day: p.day,
      K1: p.minutes <= 30, K2: Math.abs(p.extreme - c.level) / a < 0.5,
      K3: st["5m"] ? rel(st["5m"].swing.bias, s) === "with" : false, K4: st["5m"] ? rel(st["5m"].ema.state, s) === "with" : false,
      K5: r15 != null && r15 >= 50 && r15 < 60, K6: !!(q15 && q15.closeAt <= p.closeAt),
      K7: !!(lb && lb.kind === "CHoCH" && rel(lb.dir, s) === "with"),
      K8: c.london.path_to_touch === "retrace first" && rel(c.week.d_swing, s) === "with",
    });
  }
  fs.writeFileSync(file, out.map((x) => JSON.stringify(x)).join("\n") + "\n");
  return new Map(out.map((x) => [`${x.coin}|${x.day}`, x]));
}

// the continuation categories (rules.md 2026-11-08 12:33), facts at the touch and at the first close, relative to the push
function contFactsOf(set, setup) {
  const dir = C.dataRoot(set), disc = new Map(lines(path.join(dir, "discover.jsonl")).map((x) => [`${x.coin}|${x.day}`, x]));
  const ctx = new Map(lines(path.join(dir, `context-${setup.replace(/^CX.*/, "CX2").replace(/^CB.*/, "CB2")}.jsonl`)).map((x) => [`${x.coin}|${x.day}`, x]));
  const out = new Map();
  for (const [k, x] of disc) {
    const c = ctx.get(k) || {}, n = x.nexus["15m"] || {};
    out.set(k, {
      K1: x.london.path === "fake first", K2: c.absorption === "yes", K3: c.regime === "trend with the trade",
      K4: x.london.coins != null && x.london.coins < 4 && !(x.day1.asiaRangeRel > 1.25), K5: c.rsi1h === "with",
      K6: n.swing === "with", K7: c.draw === "with", K8: x.day1.asiaRangeRel != null && x.day1.asiaRangeRel < 0.75,
    });
  }
  return out;
}

// the 15m reversal's categories (rules.md 2026-11-08 12:50), facts at the 15m change of character's close
function r15FactsOf(set) {
  const dir = C.dataRoot(set), file = path.join(dir, "trigger15-facts.jsonl");
  if (fs.existsSync(file)) return new Map(lines(file).map((x) => [`${x.coin}|${x.day}`, x]));
  const disc = new Map(lines(path.join(dir, "discover.jsonl")).map((x) => [`${x.coin}|${x.day}`, x]));
  const ctx = new Map(lines(path.join(dir, "context-R15.jsonl")).map((x) => [`${x.coin}|${x.day}`, x]));
  const p5 = new Map(lines(path.join(dir, "paths.jsonl")).filter((p) => p.path === "5m").map((p) => [`${p.coin}|${p.day}`, p]));
  const cases = new Map(); for (const coin of C.COINS) for (const c of lines(path.join(dir, `cases-${coin}.jsonl`))) cases.set(`${coin}|${c.day}`, c);
  const out = [];
  for (const p of lines(path.join(dir, "paths.jsonl")).filter((r) => r.path === "15m")) {
    const k = `${p.coin}|${p.day}`, x = disc.get(k), c = cases.get(k), q5 = p5.get(k), cx = ctx.get(k) || {}; if (!x || !c) continue;
    const st = ES.entryState(p.coin, p.closeAt, p.line, undefined), s = p.side;
    out.push({
      coin: p.coin, day: p.day,
      K1: p.minutes <= 60, K2: p.minutes <= 30, K3: cx.regime === "trend against it",
      K4: c.london.path_to_touch === "retrace first" && rel(c.week.d_swing, s) === "with",
      K5: st["5m"] ? rel(st["5m"].ema.state, s) === "with" : false, K6: !!(q5 && q5.closeAt < p.closeAt),
      K7: Math.abs(p.extreme - c.level) / x.units.atr15 < 0.5, K8: cx.rsi1h === "against",
    });
  }
  fs.writeFileSync(file, out.map((x) => JSON.stringify(x)).join("\n") + "\n");
  return new Map(out.map((x) => [`${x.coin}|${x.day}`, x]));
}

function main() {
  const setup = process.argv[2], all = [];
  const cont = /^(CX|CB)/.test(setup);
  for (const s of SETS) { const F = cont ? contFactsOf(s, setup) : /^R15/.test(setup) ? r15FactsOf(s) : factsOf(s); for (const t of lines(path.join(C.dataRoot(s), `play3-${setup}.jsonl`))) { const f = F.get(`${t.coin}|${t.day}`); if (f && (t.exit === "target" || t.exit === "stop")) all.push({ ...t, f, set: s }); } }
  const K = ["K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8"], win = (a) => mean(a.map((t) => (t.exit === "target" ? 1 : 0)));
  console.log(`${setup}: ${all.length} trades 2019 to 2026, ${sum(all, 7.85)}`);
  for (const k of K) console.log(`  ${k} every year: ${sum(all.filter((t) => t.f[k]), 7.85)}`);
  const book = [], every = [], perK = Object.fromEntries(K.map((k) => [k, []]));
  for (const Y of TEST) {
    const before = all.filter((t) => t.year < Y), base = win(before), test = all.filter((t) => t.year === Y);
    const kept = K.filter((k) => { const s = before.filter((t) => t.f[k]); return s.length >= MIN_N && win(s) - base >= GAP; });
    const take = test.filter((t) => kept.some((k) => t.f[k]));
    for (const k of kept) perK[k].push(...test.filter((t) => t.f[k]));
    every.push(...test); book.push(...take);
    console.log(`  ${Y}: kept ${kept.join(", ") || "none"} | every ${sum(test, 1)} | the book ${sum(take, 1)}`);
  }
  console.log(`  test years, every trade: ${sum(every, 4.85)}`);
  console.log(`  test years, the book: ${sum(book, 4.85)}`);
  for (const k of K) if (perK[k].length) console.log(`  test years, ${k} alone: ${sum(perK[k], 4.85)}`);
  // the book as a setup of its own for the scoreboard
  for (const s of SETS) fs.writeFileSync(path.join(C.dataRoot(s), `play3-${setup}K.jsonl`), book.filter((t) => t.set === s).map(({ f, set, ...t }) => JSON.stringify({ ...t, setup: `${setup}K` })).join("\n") + "\n");
}

if (require.main === module) main();
