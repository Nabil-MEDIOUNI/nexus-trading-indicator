// The forward reading of idea 2 (IDEA_02_PROMPT.md phase 3, rules.md 2026-11-06 12:00 point 6): what price did after the
// event, with no trade rule. For one set and one coin it reads the event lines (days-<coin>.jsonl) and the candles (read
// only) and writes one line per event:
//   race      at k = 0.25, 0.5 (main), 1.0 Asia ranges: from the touch minute on, the first 1m candle reaching k ranges
//             beyond the level ("continuation") or k ranges back inside ("reversal"), "both" in one minute, "open" when
//             neither within 24 hours, null with `unknown` when a silence or the candles' end comes first
//   onTouch   at s = 0.05, 0.1, 0.2: the 0.5 race ends in reversal and price never went more than s ranges beyond before
//   fwd       the first study's reading (lib/read.js read): the closes at London's close, New York AM's open and
//             6 hours after the touch, the farthest each way within 24 hours, the opposite Asia level, the first 1m, 5m and
//             15m change of character
//   oppositeInLondon  whether the opposite Asia level was reached before London's close
//   random    one seeded 1m candle after the touch minute and before London's close (coin|day|side), the same race read
//             from it against the same level, and its 6 hour close
//
// Run: node cockpit/research/ideas/idea-02/forward.js <discovery|checkEth> [--coins A,B]
//   Writes <root>/<set>/forward-<coin>.jsonl and forward-summary.json. Never the held out set before phase 7.
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../../../engine/market.js");
const FW = require("../lib/read.js");
const F = require("../lib/find.js");
const C = require("./common.js");

const MIN = 60000, HOUR = 60 * MIN;
const TH = C.TH, HORIZON = TH.race.horizonHours * HOUR, SIX = TH.moments.h6 * HOUR;
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

// the race from minute T (its candle included) against `level`, beyond on the `high` side, k Asia ranges each way
// returns { k: { label, at, minutes } | null } and { unknown: { k: why } }; farthest beyond before each decision for onTouch
function race(m1, silences, T, level, high, range, ks) {
  const out = {}, unknown = {}, sgn = high ? 1 : -1, end = T + HORIZON;
  const s24 = FW.silenceIn(silences, T, end), stop = s24 ? s24[0] : end;
  const open = new Set(ks);
  let beyondMax = 0, last = null;
  for (let i = at(m1, T); i < m1.length && m1[i].time < stop && open.size; i++) {
    const b = m1[i], up = sgn * ((high ? b.high : b.low) - level), down = sgn * (level - (high ? b.low : b.high));
    beyondMax = Math.max(beyondMax, up);
    last = b.time;
    for (const k of [...open]) {
      const B = up >= k * range, I = down >= k * range;
      if (!B && !I) continue;
      out[k] = { label: B && I ? "both" : B ? "continuation" : "reversal", at: b.time, minutes: Math.round((b.time - T) / MIN), beyondBefore: range > 0 ? Math.round((beyondMax / range) * 1e4) / 1e4 : null };
      open.delete(k);
    }
  }
  for (const k of open) {
    if (s24) { out[k] = null; unknown[k] = { silence: s24 }; }
    else if (last == null || last < end - HOUR) { out[k] = null; unknown[k] = "candles end before the horizon"; }
    else out[k] = { label: "open", at: null, minutes: null };
  }
  return { race: out, unknown };
}

// the reversal on the touch: the main race a reversal, and price never more than s ranges beyond before it
function onTouch(r, ss) {
  const x = r[TH.onTouch.backRange];
  const out = {};
  for (const s of ss) out[s] = x == null ? null : x.label === "reversal" && x.beyondBefore <= s;
  return out;
}

const FIVE = 5 * MIN;
// the 0.5 range race from the price at moment t (the last 1m close before t), from the first minute at or after t
function fromPrice(ctx, t, high, range) {
  const k = at(ctx.m1, t) - 1;
  if (k < 0 || ctx.m1[k].time < t - HOUR) return { price: null, label: null, unknown: "no candle" };
  const P = ctx.m1[k].close, r = race(ctx.m1, ctx.silences, t, P, high, range, [TH.race.main]), x = r.race[TH.race.main];
  return { at: t, price: P, label: x ? x.label : null, minutes: x ? x.minutes : null, unknown: r.unknown[TH.race.main] };
}

function prepare(c, silences) {
  return { coin: c.coin, m1: c.m1, b5: c.b5, choch: { "1m": FW.chochList(c.m1, MIN), "5m": FW.chochList(c.b5, 5 * MIN), "15m": FW.chochList(c.b15, 15 * MIN) }, silences };
}

// the random minute after the touch (rules.md point 6, lesson 5): a 1m candle after the touch minute, before London's close
function randomAfter(ctx, ev) {
  const m1 = ctx.m1, cands = [];
  for (let i = at(m1, ev.touchAt + MIN); i < m1.length && m1[i].time < ev.london.end; i++) cands.push(m1[i]);
  if (!cands.length) return null;
  const r = FW.rngOf(`${ev.coin}|${ev.day}|${ev.side}`);
  return cands[Math.floor(r() * cands.length)];
}

function lineOf(ctx, ev) {
  const high = ev.side === "high", T = ev.touchAt, range = ev.asia.range, opp = high ? ev.asia.low : ev.asia.high;
  const r = race(ctx.m1, ctx.silences, T, ev.level, high, range, TH.race.range);
  const moments = { londonClose: ev.london.end, nyamOpen: ev.nyamOpen, h6: T + SIX };
  const fwd = FW.read(ctx, T, ev.level, high, range, ev.at.atr5m, moments, opp);
  const out = { coin: ev.coin, day: ev.day, side: ev.side, touchAt: T, level: ev.level, range, race: r.race, onTouch: onTouch(r.race, TH.onTouch.range), fwd };
  if (Object.keys(r.unknown).length) out.unknown = r.unknown;
  // rules.md 13:35 point 1: the race from the price at the close of the touch's 5m candle, no head start
  out.race5 = fromPrice(ctx, Math.floor(T / FIVE) * FIVE + FIVE, high, range);
  out.oppositeInLondon = fwd.opposite && fwd.opposite.reached ? fwd.opposite.at < ev.london.end : fwd.opposite ? false : null;
  const rm = randomAfter(ctx, ev);
  if (rm) {
    const rr = race(ctx.m1, ctx.silences, rm.time, ev.level, high, range, TH.race.range);
    const rf = FW.read(ctx, rm.time, ev.level, high, range, null, { h6: rm.time + SIX }, opp);
    out.random = { at: rm.time, race: rr.race, h6: rf.at.h6 ? rf.at.h6.label : null, fromPrice: fromPrice(ctx, rm.time + MIN, high, range) };
    if (Object.keys(rr.unknown).length) out.random.unknown = rr.unknown;
  } else out.random = null;
  return out;
}

const readLines = (p) => fs.readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));

function run(set, coinList, log = console.log) {
  const dir = C.dataRoot(set), [fromDay, toDay] = C.SETS[set], from = Date.parse(fromDay + "T00:00:00Z"), to = Date.parse(toDay + "T00:00:00Z");
  if (fs.existsSync(path.join(dir, "SEALED")) && process.env.IDEA02_OPEN_HELDOUT !== "once") throw new Error(`${set} is sealed`);
  const silences = JSON.parse(fs.readFileSync(path.join(dir, "silences.json"), "utf8"));
  const { DatabaseSync } = require("node:sqlite");
  const H = require("../../../tools/data-home.js");
  const db = new DatabaseSync(H.historyDb(), { readOnly: true }), t0 = Date.now(), summary = { set, rule: TH.rule, coins: {}, startedAt: new Date().toISOString() };
  try {
    for (const coin of coinList) {
      const f = path.join(dir, `days-${coin}.jsonl`);
      if (!fs.existsSync(f)) continue;
      const t1 = Date.now(), events = readLines(f).filter((x) => x.state === "event");
      const ctx = prepare(F.load(db, coin, from, to), silences), out = events.map((ev) => lineOf(ctx, ev));
      const file = path.join(dir, `forward-${coin}.jsonl`);
      fs.writeFileSync(file + ".tmp", out.map((x) => JSON.stringify(x)).join("\n") + (out.length ? "\n" : ""));
      fs.renameSync(file + ".tmp", file);
      summary.coins[coin] = { events: out.length, unknownMain: out.filter((x) => x.race[TH.race.main] == null).length, seconds: Math.round((Date.now() - t1) / 100) / 10 };
      log(`${coin}: ${JSON.stringify(summary.coins[coin])}`);
    }
  } finally { db.close(); }
  summary.seconds = Math.round((Date.now() - t0) / 100) / 10;
  fs.writeFileSync(path.join(dir, "forward-summary.json"), JSON.stringify(summary, null, 1));
  return summary;
}

function main() {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const coinsArg = opt("--coins"), set = args[0];
  if (!C.SETS[set] || (C.SEALED.has(set) && process.env.IDEA02_OPEN_HELDOUT !== "once")) { console.error("usage: node forward.js <discovery|checkEth> [--coins A,B] (the sealed year with IDEA02_OPEN_HELDOUT=once)"); process.exit(2); }
  const s = run(set, coinsArg ? coinsArg.split(",") : M.WATCHLIST);
  console.log(`${set}: ${s.seconds}s`);
}

if (require.main === module) main();
module.exports = { race, fromPrice, onTouch, randomAfter, lineOf, prepare, run };
