// The chart state at a moment (tools/entry-state.js entryState) for a run that asks it thousands of times on one coin.
// The tool opens the history and reads seven timeframes for every call. Here each timeframe of the coin is read once for
// the whole run, and a call takes its candles out of memory: the same candles, the same engine (engine/entry-state.js
// stateAt), the same answer. A call for another coin or a moment outside what was read goes to the tool itself.
//
//   const S = require("../lib/state.js");
//   const stop = S.use(db, coin, from, to, m1);   // from now on tools/entry-state.js entryState answers from memory
//   ...                                           // the idea's code, unchanged
//   stop();                                       // the tool is itself again
"use strict";
const TOOL = require("../../../tools/entry-state.js");
const ES = require("../../../engine/entry-state.js");

const MIN = 60000;
const at = (bars, t) => { let lo = 0, hi = bars.length; while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time < t) lo = m + 1; else hi = m; } return lo; };

// the candles of one timeframe from `lo` to `hi`, as the tool's own load gives them
function read(db, coin, tf, lo, hi) {
  const rows = tf === "1m"
    ? db.prepare("SELECT t, o, h, l, c, v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, lo, hi)
    : db.prepare("SELECT t, o, h, l, c, v FROM agg WHERE pair=? AND tf=? AND t>=? AND t<? ORDER BY t").all(coin, tf, lo, hi);
  return rows.map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
}

// entryState for one coin and the moments from `from` to `to`. m1: the coin's 1m candles when the caller holds them
// already ({ time, open, high, low, close, volume }, in time order, read from 1,500 minutes before `from` or earlier up to
// `to` or later), so they are not read twice.
function reader(db, coin, from, to, m1) {
  const all = {}, first = {};
  for (const [tf, mins] of ES.TFS) {
    first[tf] = from - TOOL.BACK[tf] * mins * MIN;
    all[tf] = tf === "1m" && m1 ? m1 : read(db, coin, tf, first[tf], to);
  }
  return (c, when, price, file) => {
    if (c !== coin || file !== undefined || !(when >= from && when <= to)) return original(c, when, price, file);
    const byTf = {};
    for (const [tf, mins] of ES.TFS) byTf[tf] = all[tf].slice(at(all[tf], when - TOOL.BACK[tf] * mins * MIN), at(all[tf], when));
    return ES.stateAt(byTf, when, price);
  };
}

const original = TOOL.entryState;
// put the reader in the tool's place for this process, and give back the way to undo it
function use(db, coin, from, to, m1) { TOOL.entryState = reader(db, coin, from, to, m1); return () => { TOOL.entryState = original; }; }

module.exports = { reader, use };
