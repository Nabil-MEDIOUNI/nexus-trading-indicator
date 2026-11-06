// The anatomy of the trade (rules.md 2026-11-06 12:53 point 1): for every event the price path for 24 hours after each
// entry, as the run of new highs and new lows with their minutes, so any stop and target can be read exactly afterwards
// (anatomy.py). The entries:
//   touch     the open of the minute after the touch minute
//   first5m   the open of the minute after the touch's 5m candle closes
//   random    the open of the minute after the event's random minute after the touch (forward.js randomAfter)
// A path ends at 24 hours, at the candles' end, or at the first silence of the exchange (`end`, `cut` says why). Beside it
// the structures at the touch: the nearest untaken level of each kind on each side (the event line's chart levels) and the
// last 5m and 15m swing points (signals.js), as prices.
//
// Run: node cockpit/research/ideas/idea-02/anatomy.js discovery
//   Writes <root>/<set>/anatomy-<coin>.jsonl. Never the held out set.
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../../../engine/market.js");
const FW = require("../lib/read.js");
const F = require("../lib/find.js");
const C = require("./common.js");

const MIN = 60000, HOUR = 60 * MIN, FIVE = 5 * MIN, HORIZON = 24 * HOUR;
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

// the path from the open of the first minute at or after t: { at, price, up: [[minutes, high]], down: [[minutes, low]],
// end (minutes covered), cut }. `up` holds every new high from the entry minute on, `down` every new low
function pathFrom(m1, silences, t) {
  const i0 = at(m1, t);
  if (i0 >= m1.length || m1[i0].time >= t + HOUR) return null;
  const e = m1[i0], t0 = e.time, end = t0 + HORIZON, s = FW.silenceIn(silences, t0, end), stop = s ? s[0] : end;
  const out = { at: t0, price: e.open, up: [], down: [], end: 0, cut: s ? "silence" : null };
  let hi = -Infinity, lo = Infinity, last = t0;
  for (let i = i0; i < m1.length && m1[i].time < stop; i++) {
    const b = m1[i], m = Math.round((b.time - t0) / MIN);
    if (b.high > hi) { hi = b.high; out.up.push([m, b.high]); }
    if (b.low < lo) { lo = b.low; out.down.push([m, b.low]); }
    last = b.time;
  }
  out.end = Math.round((last - t0) / MIN);
  if (!s && last < end - HOUR) out.cut = "candles end";
  return out;
}

// the nearest untaken level of each kind on each side at the touch, as prices (the event line's `at.levels.kinds`)
function structures(ev, sig) {
  const high = ev.side === "high", level = ev.level, out = { beyond: {}, inside: {} };
  const price = (pct, beyond) => level * (1 + ((high === beyond ? 1 : -1) * pct) / 100);
  for (const [kind, k] of Object.entries(ev.at.levels.kinds || {})) {
    if (k.nextBeyondPct != null) out.beyond[kind] = price(k.nextBeyondPct, true);
    if (k.nextInsidePct != null) out.inside[kind] = price(k.nextInsidePct, false);
  }
  const sw = (sig && sig.swings && sig.swings.touch) || {};
  for (const [name, h, l] of [["swing5", sw.high5, sw.low5], ["swing15", sw.high15, sw.low15]]) {
    // a swing high above the level is beyond a high event, inside a low event, and the mirror for a swing low
    for (const p of [h, l]) {
      if (p == null) continue;
      const beyond = high ? p > level : p < level;
      const side = beyond ? out.beyond : out.inside, cur = side[name];
      if (cur == null || Math.abs(p - level) < Math.abs(cur - level)) side[name] = p;
    }
  }
  return out;
}

function lineOf(m1, silences, ev, fwd, sig) {
  const T = ev.touchAt, t5 = Math.floor(T / FIVE) * FIVE + FIVE, t = ev.at.table;
  const out = {
    coin: ev.coin, day: ev.day, side: ev.side, touchAt: T, level: ev.level, range: ev.asia.range,
    asiaHigh: ev.asia.high, asiaLow: ev.asia.low, londonEnd: ev.london.end,
    bias: { full: ev.at.full.swing, strict: ev.at.full.strict, d: t.d_swing, h4: t.h4_swing, h1: t.h1_swing, m15: t.m15_swing },
    weekday: ev.weekday, atr4h: ev.at.atr4h.state,
    entries: { touch: pathFrom(m1, silences, T + MIN), first5m: pathFrom(m1, silences, t5) },
    structures: structures(ev, sig),
  };
  out.entries.random = fwd && fwd.random ? pathFrom(m1, silences, fwd.random.at + MIN) : null;
  return out;
}

const readLines = (p) => fs.readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));

function run(set, coinList, log = console.log) {
  const dir = C.dataRoot(set), [fromDay, toDay] = C.SETS[set], from = Date.parse(fromDay + "T00:00:00Z"), to = Date.parse(toDay + "T00:00:00Z");
  if (fs.existsSync(path.join(dir, "SEALED"))) throw new Error(`${set} is sealed`);
  const silences = JSON.parse(fs.readFileSync(path.join(dir, "silences.json"), "utf8"));
  const { DatabaseSync } = require("node:sqlite");
  const H = require("../../../tools/data-home.js");
  const db = new DatabaseSync(H.historyDb(), { readOnly: true }), t0 = Date.now();
  try {
    for (const coin of coinList) {
      const f = path.join(dir, `days-${coin}.jsonl`);
      if (!fs.existsSync(f)) continue;
      const evs = readLines(f).filter((x) => x.state === "event");
      const key = (x) => `${x.coin}|${x.day}`;
      const fwd = new Map(readLines(path.join(dir, `forward-${coin}.jsonl`)).map((x) => [key(x), x]));
      const sig = new Map(readLines(path.join(dir, `signals-${coin}.jsonl`)).map((x) => [key(x), x]));
      const c = F.load(db, coin, from, to), out = evs.map((ev) => lineOf(c.m1, silences, ev, fwd.get(key(ev)), sig.get(key(ev))));
      const file = path.join(dir, `anatomy-${coin}.jsonl`);
      fs.writeFileSync(file + ".tmp", out.map((x) => JSON.stringify(x)).join("\n") + (out.length ? "\n" : ""));
      fs.renameSync(file + ".tmp", file);
      log(`${coin}: ${out.length} events`);
    }
  } finally { db.close(); }
  return Math.round((Date.now() - t0) / 100) / 10;
}

if (require.main === module) {
  const set = process.argv[2];
  if (!C.SETS[set] || C.SEALED.has(set)) { console.error("usage: node anatomy.js <discovery|checkEth>"); process.exit(2); }
  console.log(`${set}: ${run(set, M.WATCHLIST)}s`);
}
module.exports = { pathFrom, structures, lineOf };
