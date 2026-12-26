// Liquidity at one moment (concept 4 of the training, the plan with every word defined: blind-trial skill, references/plans/liquidity.md).
// Which levels hold liquidity for the next candle, and what the last candle did to them. The levels and the equal highs and lows are those Nexus
// draws. A level is met once: the first candle that reaches it uses it up, whatever the chart goes on drawing. A new day, 4H, week or pair
// of its kind replaces it, a session's level ends at his midnight. One that price had just closed past is watched until it is replaced once more, so a close back after midnight counts.
//   moment: a candle's close to the millisecond, never the clock's now, else nothing new is told
//   read({ tf, moment, bars, marks })   as lab/levels.js   -> { over, under, rest, met, back, undone, open, all }
//     over, under  the nearest level that stands on each side for the candle after the moment: { p, names }
//     met          the levels the candle that closed at the moment was the first to reach, the furthest first: { name, side, p, how }
//                  how: "touched" to the tick, "swept" past it and closed back, "past" closed past it and not back yet
//     back         levels closed past before that this candle closed back over: { name, side, p, candles }, swept late
//     undone       levels swept or touched before that this candle was the first to close past, while no newer one of the kind is there:
//                  { name, side, p, was }, was: "touched", "swept" or "stood" (past it for more than HOLD candles: no sweep). Told, never a level again (26 December 2026: three of four sweeps of yesterday's level on 15m end so)
//     open         the levels price has closed past and not come back over, still watched for the next candle
//     rest, all    every level that stands, and every one still told of: { name, side, p, state } stands, touched, swept, past, late
// The words are those of its timeframe: one 15m candle can sweep what three 5m candles closed past. Equal highs lean on the average of 200
// candles, which remembers its first ones: give WARM candles before the first moment, in a backtest and live alike.
"use strict";
const { TF, NAMES, nextDay } = require("./levels.js"), O = require("../engine/nexus-overlay.js"), M = require("../engine/map-events.js");
const PERIOD = [["P4H", "4h", TF["1h"]], ["PD", "1d", TF["4h"]], ["PW", "1w", TF["1d"]]], WARM = 2000, KEPT = 3;
const HOLD = 4; // candles past a level that are still a sweep. Teachers say one to four, the exact number is ours (plans/liquidity.md)
const startOf = (t, span) => { const off = span === TF["1w"] ? 4 * TF["1d"] : 0; return Math.floor((t - off) / span) * span + off; };

// every level of the last KEPT renewals of each kind: born from the candle that can first meet it, gone when the next of its kind is there, lost
// when the one after that is
// since: also every one that was there at that time or later (a turn asks for all its leg met)
function levels(bars, tf, moment, marks, since = Infinity) {
  const c = bars[tf], out = [], more = (list) => list.length <= KEPT || list[0] > since;
  const add = (list) => list.forEach((x, i) => { const at = (k) => (list[i + k] ? list[i + k].start : Infinity); if (i >= list.length - KEPT || at(1) > since) for (const y of x.pair) out.push({ ...y, born: x.born, gone: x.end || at(1), lost: x.end || at(2) }); });
  for (const [name, big, most] of PERIOD) {
    if (TF[tf] > most || (big === "1w" && tf !== "1d")) continue;
    const span = TF[big], starts = [startOf(moment, span)], high = bars[big] || [], list = [];
    for (let i = c.length - 1; i >= 0 && more(starts); i--) { const s = startOf(c[i].time, span); if (s < starts[0]) starts.unshift(s); }
    starts.forEach((start, i) => {
      const b = high.findLast((x) => x.time < start);
      if (i && (!b || b.time !== starts[i - 1])) throw new Error(`the ${big} candle of ${new Date(starts[i - 1]).toISOString()} is missing`); // never yesterday's level from the day before
      if (b) list.push({ start, born: start, pair: [{ name: `${name}H`, side: "high", p: b.high, from: start }, { name: `${name}L`, side: "low", p: b.low, from: start }] });
    });
    add(list);
  }
  if (TF[tf] <= 30 * 60000) for (const s of O.SETTINGS.sessions) {
    const runs = [];
    for (let i = c.length - 1; i >= 0 && more(runs.map((x) => x.start)); i--) {
      if (!O.inSession(c[i].time, s)) continue;
      const e = i; let hi = c[e].high, lo = c[e].low; while (i > 0 && O.inSession(c[i - 1].time, s)) { i--; hi = Math.max(hi, c[i].high); lo = Math.min(lo, c[i].low); }
      const over = c[e].time + TF[tf], day = nextDay(c[e].time), on = e === c.length - 1 && O.inSession(moment, s); // its last candle closed with the session: known now
      runs.unshift({ start: c[i].time, born: over, end: day > moment ? Infinity : day, pair: on ? [] : [{ name: `${NAMES[s.key]} high`, side: "high", p: hi, from: over }, { name: `${NAMES[s.key]} low`, side: "low", p: lo, from: over }] });
    }
    add(runs);
  }
  for (const kind of ["eqh", "eql"]) {
    const s = kind === "eqh" ? 1 : -1;
    add(marks.filter((x) => x.kind === kind && x.knownAt <= moment).map((e) => {
      const first = e.level1 * s > e.level2 * s; // the stops lie past the further one, so price is watched from there
      return { start: e.knownAt, born: e.knownAt, pair: [{ name: s === 1 ? "EQH" : "EQL", side: s === 1 ? "high" : "low", p: first ? e.level1 : e.level2, from: (first ? e.t1 : e.t2) + 1 }] };
    }));
  }
  return out;
}

// the story of one level: the first candle to reach it, and whether price closed back since. null: replaced untouched, or passed before it was known
function story(c, l) {
  const s = l.side === "high" ? 1 : -1, p = l.p * s, end = (t) => { let k = c.length; while (k > 0 && c[k - 1].time >= t) k--; return k; };
  let i = c.length; while (i > 0 && c[i - 1].time >= l.from) i--;
  while (i < c.length && (s === 1 ? c[i].high : c[i].low) * s < p) i++;
  if (i < c.length && c[i].time < l.born) return null;
  if (i >= end(l.gone)) return l.gone === Infinity ? { state: "stands" } : null;
  const undone = (from) => { const z = end(l.gone); let u = from + 1; while (u < z && c[u].close * s <= p) u++; return u < z ? { u } : {}; };
  if ((s === 1 ? c[i].high : c[i].low) === l.p) return { state: "touched", i, ...undone(i) };
  if (c[i].close * s <= p) return { state: "swept", i, ...undone(i) };
  const stop = end(l.lost); let k = i + 1; while (k < stop && c[k].close * s > p) k++;
  return k < stop ? { state: "late", i, k, ...undone(k) } : stop === c.length ? { state: "past", i } : null; // still told at the close that ends its time
}

function read({ tf, moment, bars, marks, since }) {
  const shut = Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.filter((c) => c.time + (k === tf ? TF[k] : 0) <= moment - (k === tf ? 0 : 1))]));
  const c = shut[tf], last = c.length && c.at(-1).time + TF[tf] === moment ? c.length - 1 : -1; // no candle closed now: nothing new to tell
  const all = levels(shut, tf, moment, marks || M.events(c, tf, ["equal"]), since).map((l) => ({ ...l, ...(story(c, l) || { state: null }) })).filter((l) => l.state);
  const rest = all.filter((l) => l.state === "stands"), near = (s) => {
    const l = rest.filter((x) => (x.side === "high" ? 1 : -1) === s).sort((a, b) => (a.p - b.p) * s)[0];
    return l ? { p: l.p, names: rest.filter((x) => x.side === l.side && x.p === l.p).map((x) => x.name).sort() } : null;
  };
  const row = ({ name, side, p }) => ({ name, side, p }), far = (a, b) => (a.side === b.side ? (b.p - a.p) * (a.side === "high" ? 1 : -1) || (a.name < b.name ? -1 : 1) : a.side === "high" ? -1 : 1);
  return {
    short: c.length < WARM, // too few candles before the moment: an old pair still open can be missing (the critic, 26 Dec 2026: 21 of 207 daily closes with 610)
    over: near(1), under: near(-1), rest: rest.map(row), all, open: all.filter((l) => l.state === "past" && l.lost > moment).map(row),
    met: all.filter((l) => l.i === last).sort(far).map((l) => ({ ...row(l), how: l.k === undefined && l.state !== "stands" ? l.state : "past" })),
    back: all.filter((l) => l.k === last).sort(far).map((l) => ({ ...row(l), candles: l.k - l.i })),
    undone: all.filter((l) => l.u === last).sort(far).map((l) => ({ ...row(l), was: l.state === "touched" ? "touched" : l.state === "late" && l.k - l.i > HOLD ? "stood" : "swept" })),
  };
}
module.exports = { read, story, levels, WARM, HOLD };
