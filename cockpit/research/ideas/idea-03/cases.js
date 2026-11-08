// The case file of every event of idea 3 (docs/ideas/idea-03/rules.md, 2026-11-07 18:35, step 2): the nine parts of
// docs/ideas/idea-03/reading.md in their order, every value from candles closed before its moment through the engine's
// ports (tools/entry-state.js, engine/market.js), the session levels from the event line. Parts 1 to 5 at the touch
// minute, part 6 the first 5m change of character against the sweep closed inside London, parts 7 and 8 from its close
// with the entry at the line it broke and the stop at the sweep extreme. Part 8 is written after and marked `after`. The touch volume is the touch minute alone, and the first 5m close after
// the touch sits in part 8: both were leaks caught by cut-cases.js on 2026-11-07 (rules.md 18:37).
//
// Run: node cockpit/research/ideas/idea-03/cases.js <learning|check> [--coins A,B]
//   Writes <data home>/idea-03/<set>/cases-<coin>.jsonl. The sealed set in step 7 only.
"use strict";
const fs = require("fs");
const { DatabaseSync } = require("node:sqlite");
const M = require("../../../engine/market.js");
const ST = require("../../../engine/nexus-overlay.js").SETTINGS;
const ES = require("../../../tools/entry-state.js");
const LL = require("../../../engine/level-ledger.js");
const C = require("./common.js");

const TH = C.TH, MIN = C.MIN, M5 = C.M5, HOUR = 60 * MIN, DAY = 24 * HOUR;
// a price is kept to 10 significant digits: 4 decimals moved the stop and the levels of every coin under 1 (phase 2 round 0)
const r2 = C.r2, px = (x) => (Number.isFinite(x) ? Number(x.toPrecision(10)) : null);
const dir = (v) => (v > 0 ? "up" : v < 0 ? "down" : "mixed");

// ---- the pieces of the reading
function weekStory(d1, at) {
  const days = d1.filter((b) => b.time + DAY <= at).slice(-TH.weekDays);
  if (days.length < TH.weekDays) return "unknown";
  const ups = days.filter((b) => b.close > b.open).length, net = days[days.length - 1].close - days[0].open;
  const range = Math.max(...days.map((b) => b.high)) - Math.min(...days.map((b) => b.low)), move = TH.weekMoveShareOfRange * range;
  const firstThree = days.slice(0, 3).reduce((s, b) => s + (b.close - b.open), 0), lastTwo = days.slice(3).reduce((s, b) => s + (b.close - b.open), 0);
  // a reversal needs both halves to be moves of their own, a trend needs a net move: a wiggle is a range (rules.md 19:51)
  if (Math.sign(firstThree) !== Math.sign(lastTwo) && Math.abs(lastTwo) > Math.abs(firstThree) / 2 && Math.abs(firstThree) >= move && Math.abs(lastTwo) >= move) return "reversal in progress";
  if (net >= move && ups >= TH.weekTrendMinUpDays) return "trend up";
  if (-net >= move && days.length - ups >= TH.weekTrendMinUpDays) return "trend down";
  return "range";
}
const brk = (f) => (f && f.internal.lastBreak ? { kind: f.internal.lastBreak.kind, dir: f.internal.lastBreak.dir, line: f.internal.lastBreak.level, at: f.internal.lastBreak.at } : null);
const gap = (z) => (z ? { dir: z.dir, lo: z.lo, hi: z.hi, touched: z.touched } : null);
const lvl = (x) => (x ? { side: x.side, price: x.price } : null);
const zone = (z) => (z ? { top: z.top, bottom: z.bottom } : null);
const L = (x) => x || { price: null, taken: null }; // a day or week level a coin's early days do not have yet (BNB, 2026-11-07)
const pos = (price, lo, hi) => (hi > lo ? r2((price - lo) / (hi - lo)) : null);

function pathToTouch(m1, lon, T, high, asiaRange) {
  const xs = m1.filter((b) => b.time >= lon.start && b.time < T);
  if (!xs.length) return "straight";
  const open = xs[0].open, level = high ? Math.max(...xs.map((b) => b.high)) : Math.min(...xs.map((b) => b.low));
  const span = Math.abs(level - open);
  const against = high ? open - Math.min(...xs.map((b) => b.low)) : Math.max(...xs.map((b) => b.high)) - open;
  if (against > TH.fakeShareOfAsiaRange * asiaRange) return "fake first";
  // a retrace first: on the way, a pullback of more than a share of the Asia range (not of the distance covered, which
  // called any wiggle a retrace when London opened near the level: the hand readings of 2026-11-07, rules.md 19:41)
  let best = high ? -Infinity : Infinity, retrace = 0;
  for (const b of xs) {
    if (high) { best = Math.max(best, b.high); retrace = Math.max(retrace, best - b.low); } else { best = Math.min(best, b.low); retrace = Math.max(retrace, b.high - best); }
  }
  return span >= 0 && retrace > TH.retraceShareOfAsiaRange * asiaRange ? "retrace first" : "straight";
}

function volumeRel(m1, from, to, beforeFrom, beforeTo) {
  const a = m1.filter((b) => b.time >= from && b.time < to), z = m1.filter((b) => b.time >= beforeFrom && b.time < beforeTo);
  const perMin = (xs, mins) => (mins > 0 ? xs.reduce((s, b) => s + (b.volume || 0), 0) / mins : 0);
  const before = perMin(z, (beforeTo - beforeFrom) / MIN);
  return before > 0 ? r2(perMin(a, (to - from) / MIN) / before) : null;
}

function levelMap(ev, stTrig, lonOpen, entry, R, long, led, moment) {
  const n0 = ev.at.near, near = { pdHigh: L(n0.pdHigh), pdLow: L(n0.pdLow), p4hHigh: L(n0.p4hHigh), p4hLow: L(n0.p4hLow), pwHigh: L(n0.pwHigh), pwLow: L(n0.pwLow) }, out = [];
  // spread: a used level whose price was reached makes every level on its price used too (the loop at the end)
  const add = (kind, price, alive = true, target = alive, spread = !alive) => { if (Number.isFinite(price) && price > 0) { const d = (long ? price - entry : entry - price) / R; if (Math.abs(d) <= TH.mapRadiusR) out.push({ kind, price: px(price), r: r2(d), alive, target: alive && target && !/EMA/.test(kind), spread }); } }; // an EMA is in the map, never a target (hand readings 2026-11-07)
  // A zone (a gap, an S/R channel) is one level, priced at the edge the trade reaches first, and it is used on its first
  // touch (CLAUDE.md, level-ledger.js rule 4): a zone holding the entry is used, a zone whose near edge a 1m wick
  // reached between Asia's open and the trigger is used, and its far edge is never a target, the near edge fills first
  // (the hand readings of 2026-11-07, rules.md 20:50). The engine's own first touch flag of a gap counts too.
  // A gap carries the engine's own first touch from its birth (fvg.js), so the day's wicks are not read again for it: a
  // wick before the gap was born would wrongly use it (CRV 12 Feb 2024, the night's low under a gap the rebound made).
  // An S/R channel has no birth time in the entry state, so the day's wicks since Asia's open stand in for the ledger.
  // A swing point has its bar: it is used when a 1m wick reached it after that bar closed (rules.md 2026-11-07 21:20).
  // `led` is the coin's ledger over every 1m candle, and a touch after the moment counts as no touch (no lookahead).
  const swingAlive = (price, at, tfMs) => { const reached = led.touch(price, price > entry, at + tfMs); return !(reached != null && reached < moment); };
  const TF_MS = { "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN };
  const zone = (kind, lo, hi, touched, readWicks) => {
    if (!(Number.isFinite(lo) && Number.isFinite(hi))) return;
    const above = lo > entry, nearEdge = above ? lo : hi, farEdge = above ? hi : lo, holds = lo <= entry && entry <= hi;
    const reached = readWicks ? led.touch(nearEdge, above, ev.asia.start) : null, wicked = reached != null && reached < moment;
    const alive = !holds && !touched && !wicked;
    // A zone's edges never spread their death to the other levels on their price: an S/R edge is a pivot price by
    // construction, so the day's wicks always "reach" it at its own making (ETH 17 Feb 2023, P4HH on the 5m S/R bottom),
    // and a far edge was never reached by the trade's path. Day levels, the Asia sides and swing points spread.
    add(`${kind} ${nearEdge === hi ? "top" : "bottom"}`, nearEdge, alive, alive, false); add(`${kind} ${farEdge === hi ? "top" : "bottom"}`, farEdge, alive, false, false);
  };
  // The other Asia side and the day levels are known untaken at the touch (the event table, lib/levels.js); a 1m wick
  // between the touch and the moment uses them too (ADA 23 Aug 2024, the trigger candle's spike through the Asia high,
  // rules.md 2026-11-07 22:15). The London open is a mark, not a level, so it is always alive.
  const dayAlive = (price, known) => { if (!known) return false; const reached = led.touch(price, price > entry, ev.touchAt); return !(reached != null && reached < moment); };
  add("Asia high", ev.asia.high, dayAlive(ev.asia.high, ev.side !== "high")); add("Asia low", ev.asia.low, dayAlive(ev.asia.low, ev.side !== "low")); add("London open", lonOpen);
  add("PDH", near.pdHigh.price, dayAlive(near.pdHigh.price, !near.pdHigh.taken)); add("PDL", near.pdLow.price, dayAlive(near.pdLow.price, !near.pdLow.taken));
  add("P4HH", near.p4hHigh.price, dayAlive(near.p4hHigh.price, !near.p4hHigh.taken)); add("P4HL", near.p4hLow.price, dayAlive(near.p4hLow.price, !near.p4hLow.taken));
  add("PWH", near.pwHigh.price, dayAlive(near.pwHigh.price, !near.pwHigh.taken)); add("PWL", near.pwLow.price, dayAlive(near.pwLow.price, !near.pwLow.taken));
  for (const tf of ["5m", "15m", "1h", "4h"]) {
    const f = stTrig[tf]; if (!f) continue;
    for (const s of f.swing.last) add(`${tf} swing ${s.label}`, s.price, Number.isFinite(s.at) ? swingAlive(s.price, s.at, TF_MS[tf]) : true);
    for (const k of ["inside", "above", "below"]) if (f.fvg[k]) zone(`${tf} FVG ${f.fvg[k].dir}`, f.fvg[k].lo, f.fvg[k].hi, f.fvg[k].touched, false);
    { for (const k of ["above", "below"]) if (f.liquidity[k]) add(`${tf} liquidity ${f.liquidity[k].side}`, f.liquidity[k].price); for (const k of ["inside", "above", "below"]) if (f.sr[k]) zone(`${tf} S/R`, f.sr[k].bottom, f.sr[k].top, false, true); }
    if (tf === "5m" || tf === "15m") { add(`${tf} EMA fast`, f.ema.fast); add(`${tf} EMA slow`, f.ema.slow); }
  }
  // a level on the price of a used level is used too: P4HH on the touched Asia high, an S/R edge on a taken PDL (the hand
  // readings of 2026-11-07, rules.md 20:21). The 5m S/R and liquidity are in the map since the same section.
  for (const a of out) if (!a.alive && a.spread) for (const b of out) if (b.alive && Math.abs(b.r - a.r) <= TH.mapSamePriceR) { b.alive = false; b.target = false; }
  for (const a of out) delete a.spread;
  return out.sort((a, b) => a.r - b.r);
}

function whatHappened(m1, from, entry, stop, long, R, marks, ev, lonOpen) {
  const xs = m1.filter((b) => b.time >= from && b.time < from + TH.afterHours * HOUR);
  const hitStop = (b) => (long ? b.low <= stop : b.high >= stop), forR = (b) => (long ? b.high - entry : entry - b.low) / R, agR = (b) => (long ? entry - b.low : b.high - entry) / R;
  let mae = 0, mfe = 0, stopAt = null, end = null, endAt = null;
  const timeTo = { "1": null, "1.5": null, "2": null, "3": null }, reached = {};
  // a mark is reached when price gets to it from the entry's side: a mark behind the entry (the London open between the
  // entry and the stop) needs price to come back to it, it is not reached by being past it (rules.md 2026-11-07 21:10)
  const sides = (price) => (price > entry ? (b) => b.high >= price : price < entry ? (b) => b.low <= price : () => true);
  for (const b of xs) {
    if (!stopAt) { mae = Math.max(mae, agR(b)); mfe = Math.max(mfe, forR(b)); for (const k of Object.keys(timeTo)) if (timeTo[k] === null && forR(b) >= Number(k)) timeTo[k] = Math.round((b.time - from) / MIN); }
    if (!stopAt && hitStop(b)) stopAt = b.time;
    for (const [name, price] of Object.entries(marks)) if (reached[name] === undefined && Number.isFinite(price) && sides(price)(b)) reached[name] = b.time;
    if (!end || forR(b) > end) { end = forR(b); endAt = b.time; }
  }
  const back = xs.some((b) => hitStop(b));
  const clockOf = (t) => (t == null ? null : { byLondonClose: t < ev.london.end, byAfternoon: t < ev.london.end + 3 * HOUR, byDayEnd: true, minutes: Math.round((t - from) / MIN) });
  return {
    after: true, maeR: r2(Math.min(mae, 1)), mfeR: r2(mfe), stoppedAfterMin: stopAt == null ? null : Math.round((stopAt - from) / MIN),
    timeToR: Object.fromEntries(Object.entries(timeTo).map(([k, v]) => [k, v])), backBeyondExtreme: back,
    reached: Object.fromEntries(Object.entries(marks).map(([k]) => [k, clockOf(reached[k])])),
    moveEnd: endAt == null ? null : { r: r2(end), minutes: Math.round((endAt - from) / MIN) },
  };
}

function story(c) {
  const s = [];
  s.push(`The week before: ${c.week.story}, the daily swing ${c.week.d_swing} and the weekly swing ${c.week.w_swing}.`);
  s.push(`The day before went ${c.dayBefore.pd_dir} and closed at ${c.dayBefore.pd_close_pos == null ? "an unknown place" : Math.round(c.dayBefore.pd_close_pos * 100) + " percent"} of its range, the 4H swing ${c.dayBefore.h4_swing}${c.dayBefore.h4_last_break ? `, its last break a ${c.dayBefore.h4_last_break.kind} ${c.dayBefore.h4_last_break.dir}` : ""}.`);
  s.push(`Asia went ${c.night.asia_dir} with a ${c.night.asia_range_rel == null ? "" : c.night.asia_range_rel + " times "}its median range, the 1H swing ${c.night.h1_swing}, RSI ${c.night.h1_rsi}.`);
  s.push(`London opened at ${c.london.london_open_pos == null ? "an unknown place" : Math.round(c.london.london_open_pos * 100) + " percent"} of the Asia box and came ${c.london.path_to_touch} to the Asia ${c.side} at ${C.berlinClock(c.touchAt)} Berlin, ${c.london.minutes_in} minutes in, with ${c.london.same_side_by_now} other coins at the same side by then.`);
  s.push(`The push went ${c.sweep.depth_asia == null ? "an unknown distance" : c.sweep.depth_asia + " Asia ranges"} beyond the level over ${c.sweep.sweep_minutes} minutes, the touch volume ${c.sweep.touch_vol_rel == null ? "unknown" : c.sweep.touch_vol_rel + " times"} the hour before, the 15m swing ${c.sweep.m15_swing} and RSI ${c.sweep.m15_rsi}.`);
  if (c.trigger.noTrigger) s.push("No 5m change of character against the sweep closed inside London.");
  else s.push(`A 5m change of character against the sweep closed at ${C.berlinClock(c.trigger.choch_at)} Berlin, ${c.trigger.choch_minutes_after_touch} minutes after the touch, the 15m ${c.trigger.m15_state_at_choch}, the entry ${c.trigger.fvg_at_entry.where === "none" ? "in no gap" : `${c.trigger.fvg_at_entry.where} a ${c.trigger.fvg_at_entry.tf} gap`}, the turning leg's volume ${c.trigger.turn_leg_vol_rel == null ? "unknown" : c.trigger.turn_leg_vol_rel + " times"} the sweep leg's.`);
  const near = c.map.levels.filter((l) => l.r > 0).slice(0, 3).map((l) => `${l.kind} at ${l.r}R`).join(", ");
  s.push(`From the entry the stop sits ${c.map.stop_candidate.r}R away at the sweep extreme and the nearest levels the trade's way are ${near || "none within 4R"}.`);
  return s.join(" ");
}

// ---- one event
function caseOf(db, coin, ev, chochs, m1, d1, ledger) {
  const T = ev.touchAt, high = ev.side === "high", long = !high, lon = ev.london, asia = ev.asia;
  const stT = ES.entryState(coin, T, null, undefined);
  const w = stT["1w"], d = stT["1d"], h4 = stT["4h"], h1 = stT["1h"], m15 = stT["15m"], m5 = stT["5m"];
  const lonOpen = (m1.find((b) => b.time >= lon.start) || {}).open;
  const trig = chochs.find((x) => x.closeAt > T && x.closeAt <= lon.end && x.dir === (high ? -1 : 1)) || null;
  const moment = trig ? trig.closeAt : T + MIN;
  const span = m1.filter((b) => b.time >= T && b.time < moment);
  const extreme = span.length ? (high ? Math.max(...span.map((b) => b.high)) : Math.min(...span.map((b) => b.low))) : ev.level;
  const extremeAt = span.length ? (high ? span.find((b) => b.high === extreme) : span.find((b) => b.low === extreme)).time : T;
  const touchBar = m1.find((b) => b.time === T) || span[0] || null;
  const entry = trig ? trig.line : ev.level, stop = trig ? extreme : touchBar ? (high ? touchBar.high : touchBar.low) : ev.level; // no trigger: the stand in stop on the far side of the touch candle (fixed 2026-11-07 19:15, it sat on the wrong side)
  const R = Math.abs(entry - stop) || asia.range / 10;
  const stTrig = trig ? ES.entryState(coin, trig.closeAt, trig.line, undefined) : stT;
  const n0 = ev.at.near, near = { pdHigh: L(n0.pdHigh), pdLow: L(n0.pdLow), p4hHigh: L(n0.p4hHigh), p4hLow: L(n0.p4hLow), pwHigh: L(n0.pwHigh), pwLow: L(n0.pwLow) };
  const f5 = stTrig["5m"], f15 = stTrig["15m"], f1h = stTrig["1h"];
  // inside: the gap holds the entry (its edges included). The engine's own "inside" is by the last close, which is not the
  // entry on a day without a trigger (ALGO 13 May 2024, rules.md 2026-11-07 22:15). near: an edge within fvgNearR of the entry.
  const gapAt = (() => { for (const [tf, f] of [["5m", f5], ["15m", f15], ["1h", f1h]]) { if (!f) continue; for (const k of ["inside", "above", "below"]) if (f.fvg[k] && f.fvg[k].lo <= entry && entry <= f.fvg[k].hi) return { where: "inside", tf, dir: f.fvg[k].dir }; for (const k of ["above", "below"]) if (f.fvg[k] && Math.min(Math.abs(f.fvg[k].lo - entry), Math.abs(f.fvg[k].hi - entry)) / R <= TH.fvgNearR) return { where: "near", tf, dir: f.fvg[k].dir }; } return { where: "none", tf: null, dir: null }; })(); // near by the nearer edge: the engine's above and below are by the last close, which on a day without a trigger is not the entry (JUP 17 Jan 2025, rules.md 22:15)
  const m15Break = brk(f15), m15State = !trig ? "no trigger" : m15Break && m15Break.kind === "CHoCH" && m15Break.dir === (high ? "down" : "up") && m15Break.at > T ? (m15Break.at < trig.closeAt ? "turned first" : "turned too") : "not turned";
  const sweepLeg = span, turnLeg = trig ? m1.filter((b) => b.time >= extremeAt && b.time < trig.closeAt) : [];
  const perMin = (xs) => (xs.length ? xs.reduce((s, b) => s + (b.volume || 0), 0) / xs.length : 0);
  const levels = levelMap(ev, stTrig, lonOpen, entry, R, long, ledger, moment);
  const marks = { londonOpen: lonOpen, otherAsia: ev.other.level, pdLevel: long ? near.pdHigh.price : near.pdLow.price };
  const c = {
    idea: 3, coin, day: ev.day, side: ev.side, touchAt: T, level: ev.level, londonStart: lon.start, londonEnd: lon.end,
    week: { w_swing: w ? w.swing.bias : null, w_internal: w ? w.internal.state : null, d_swing: d ? d.swing.bias : null, d_internal: d ? d.internal.state : null, d_ema: d ? d.ema.state : null, pw_high: { price: near.pwHigh.price, taken: near.pwHigh.taken }, pw_low: { price: near.pwLow.price, taken: near.pwLow.taken }, d_rsi: d ? d.rsi.value : null, d_div: d && d.rsi.divergence ? d.rsi.divergence.kind : null, d_range_rel: ev.at.atrDay ? r2(ev.at.atrDay.rel) : null, story: weekStory(d1, T) },
    dayBefore: { pd_dir: ev.at.prevDayDir, pd_high: { price: near.pdHigh.price, taken: near.pdHigh.taken }, pd_low: { price: near.pdLow.price, taken: near.pdLow.taken }, pd_close_pos: (() => { const prev = d1.filter((b) => b.time + DAY <= T).slice(-1)[0]; return prev ? pos(prev.close, prev.low, prev.high) : null; })(), h4_swing: h4 ? h4.swing.bias : null, h4_internal: h4 ? h4.internal.state : null, h4_last_break: brk(h4), h4_fvg_above: h4 ? gap(h4.fvg.above) : null, h4_fvg_below: h4 ? gap(h4.fvg.below) : null, h4_liq_above: h4 ? lvl(h4.liquidity.above) : null, h4_liq_below: h4 ? lvl(h4.liquidity.below) : null, h4_sr_in: h4 ? zone(h4.sr.inside) : null, h4_sr_above: h4 ? zone(h4.sr.above) : null, h4_sr_below: h4 ? zone(h4.sr.below) : null },
    night: { asia_dir: ev.at.asiaDir, asia_range_rel: ev.at.asiaRange ? r2(ev.at.asiaRange.rel) : null, asia_close_pos: pos(asia.close, asia.low, asia.high), h1_swing: h1 ? h1.swing.bias : null, h1_internal: h1 ? h1.internal.state : null, h1_last_break: brk(h1), h1_fvg_above: h1 ? gap(h1.fvg.above) : null, h1_fvg_below: h1 ? gap(h1.fvg.below) : null, h1_liq_above: h1 ? lvl(h1.liquidity.above) : null, h1_liq_below: h1 ? lvl(h1.liquidity.below) : null, h1_rsi: h1 ? h1.rsi.value : null, asia_vol_rel: volumeRel(m1, asia.start, asia.end, asia.start - DAY, asia.end - DAY) },
    london: { london_open: lonOpen, london_open_pos: pos(lonOpen, asia.low, asia.high), path_to_touch: pathToTouch(m1, lon, T, high, asia.range), minutes_in: ev.minutesIntoLondon, same_side_by_now: ev.at.wide ? ev.at.wide.sameSideByNow : null, btc_swing_d: ev.at.ref ? ev.at.ref.swing.d : null, btc_swing_h4: ev.at.ref ? ev.at.ref.swing.h4 : null, btc_swing_h1: ev.at.ref ? ev.at.ref.swing.h1 : null, smt: ev.at.ref ? ev.at.ref.smt : null },
    sweep: { depth_r: r2(Math.abs(extreme - ev.level) / R), depth_asia: asia.range > 0 ? r2(Math.abs(extreme - ev.level) / asia.range) : null, sweep_minutes: Math.round((extremeAt - T) / MIN), touch_vol_rel: volumeRel(m1, T, T + TH.touchVolumeMinutes * MIN, T - TH.touchVolumeBeforeMinutes * MIN, T), m15_swing: m15 ? m15.swing.bias : null, m15_internal: m15 ? m15.internal.state : null, m15_rsi: m15 ? m15.rsi.value : null, m5_rsi: m5 ? m5.rsi.value : null, m5_div: m5 && m5.rsi.divergence ? m5.rsi.divergence.kind : null, m15_div: m15 && m15.rsi.divergence ? m15.rsi.divergence.kind : null },
    trigger: trig ? { noTrigger: false, choch_at: trig.closeAt, choch_close: trig.close, choch_line: trig.line, close_past_line_r: r2((long ? trig.close - trig.line : trig.line - trig.close) / R), choch_minutes_after_touch: Math.round((trig.closeAt - T) / MIN), m15_state_at_choch: m15State, ema5_fast: f5 ? r2((long ? f5.ema.fast - entry : entry - f5.ema.fast) / R) : null, ema5_slow: f5 ? r2((long ? f5.ema.slow - entry : entry - f5.ema.slow) / R) : null, ema15_fast: f15 ? r2((long ? f15.ema.fast - entry : entry - f15.ema.fast) / R) : null, ema15_slow: f15 ? r2((long ? f15.ema.slow - entry : entry - f15.ema.slow) / R) : null, fvg_at_entry: gapAt, turn_leg_vol_rel: perMin(sweepLeg) > 0 ? r2(perMin(turnLeg) / perMin(sweepLeg)) : null } : { noTrigger: true, m15_state_at_choch: "no trigger", fvg_at_entry: gapAt },
    map: { entry: px(entry), stop: px(stop), r: px(R), stop_candidate: { price: px(stop), r: r2(Math.abs(entry - stop) / R), beyond: levels.filter((l) => l.r < -Math.abs(entry - stop) / R).slice(-1)[0] || null }, levels, targets: levels.filter((l) => l.r >= 1 && l.target) },
    happened: Object.assign({ first5mClose: ev.later.firstClose5m ? ev.later.firstClose5m.where : null }, whatHappened(m1, moment, entry, stop, long, R, marks, ev, lonOpen)), // the first 5m close after the touch is after the touch: part 8
  };
  c.story = story(c);
  c.judgement = trig ? `${long ? "long" : "short"} at ${px(entry)} (the line), stop ${px(stop)} (the sweep extreme), target the nearest live level at 1R or more: ${c.map.targets[0] ? `${c.map.targets[0].kind} at ${c.map.targets[0].r}R` : "none within 4R, 1.5R"}` : "no trade inside London: no change of character against the sweep";
  return c;
}

function main() {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
  const coinsArg = opt("--coins"), set = args[0];
  if (!C.SETS[set]) { console.error("usage: node cockpit/research/ideas/idea-03/cases.js <learning|check|sealed> [--coins A,B]"); process.exit(2); } // sealed: step 7 only (rules.md 2026-11-08 02:42)
  const dir = C.dataRoot(set), from = Date.parse(C.SETS[set].from + "T00:00:00Z"), to = Date.parse(C.SETS[set].to + "T00:00:00Z");
  const coins = coinsArg ? coinsArg.split(",") : C.COINS;
  const db = new DatabaseSync(require("../../../tools/data-home.js").historyDb(), { readOnly: true });
  try {
    for (const coin of coins) {
      const file = C.path.join(dir, `days-${coin}.jsonl`);
      if (!fs.existsSync(file)) { console.log(`${coin}: no event table`); continue; }
      const events = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.state === "event");
      const t0 = Date.now();
      const m1 = db.prepare("SELECT t,o,h,l,c,v FROM m1 WHERE pair=? AND t>=? AND t<? ORDER BY t").all(coin, from - 2 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
      const ledger = LL.ledger(m1); // the coin's 1m ledger, the one judge of a used level (rules.md 21:20)
      const b5 = db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf='5m' AND t>=? AND t<? ORDER BY t").all(coin, from - 10 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
      const d1 = db.prepare("SELECT t,o,h,l,c,v FROM agg WHERE pair=? AND tf='1d' AND t>=? AND t<? ORDER BY t").all(coin, from - 30 * DAY, to + 2 * DAY).map((r) => ({ time: r.t, open: r.o, high: r.h, low: r.l, close: r.c, volume: r.v }));
      const it = M.internalStructureSeries(b5, ST.cbLength), chochs = [];
      for (let i = 0; i < b5.length; i++) if (it[i] && it[i].event && it[i].isChoch) chochs.push({ closeAt: b5[i].time + M5, dir: it[i].dir, close: b5[i].close, line: it[i].level });
      const out = C.path.join(dir, `cases-${coin}.jsonl`), lines = [];
      for (const ev of events) lines.push(JSON.stringify(caseOf(db, coin, ev, chochs, m1, d1, ledger)));
      fs.writeFileSync(out + ".tmp", lines.join("\n") + (lines.length ? "\n" : ""));
      fs.renameSync(out + ".tmp", out);
      console.log(`${coin}: ${lines.length} cases in ${Math.round((Date.now() - t0) / 1000)}s`);
    }
  } finally { db.close(); }
}

module.exports = { levelMap }; // the continuation trade's map at its own moment (rules.md 2026-11-08 02:22, step 6)

if (require.main === module) main();
module.exports = { caseOf, weekStory, pathToTouch, story, levelMap }; // levelMap: the continuation map at its moment (step 6)
