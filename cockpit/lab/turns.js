// The turn after liquidity, at one close (concept 4, second half: blind-trial skill, references/plans/liquidity.md): a CHoCH, what price took on the
// way to its point, and whether the shape is a V. A V counts only where price swept a level the chart draws, or came into a supply or demand
// zone (the trader, 24 December 2026). The zones are concept 5: where no level was swept this says so and leaves that question open.
//   read({ tf, moment, bars, marks })  as lab/sweeps.js  -> null when no CHoCH closed at the moment, else
//     { dir, level, point: { p, t }, shape, swept: [{ name, side, p, how, candles }], v }
//     swept   the levels met between the start of the leg and this close that hold now as swept: past it, back within HOLD candles each time, and back still. candles: how long it had stood past
//     shape   lab/v-shape.js. v: "yes" a clean V with a level swept, "no" a level swept and another shape, "no level" nothing swept
// Told at the CHoCH's close from closed candles alone. A later candle never changes it: failed() says when price went past the point.
"use strict";
const { TF } = require("./levels.js"), S = require("./sweeps.js"), V = require("./v-shape.js"), C = require("./card.js"), M = require("../engine/map-events.js");

function read({ tf, moment, bars, marks }) {
  const c = bars[tf].filter((x) => x.time + TF[tf] <= moment), shut = c.length - 1; if (shut < 1 || c[shut].time + TF[tf] !== moment) return null;
  const all = M.events(c, tf, ["internal"]).filter((e) => e.kind === "choch"), e = all.findLast((x) => x.knownAt === moment); if (!e) return null;
  const before = all.findLast((x) => x.dir === -e.dir && x.knownAt < moment); if (!before) return null; // the first way of a history has no start
  const s = (p) => p * e.dir, worst = (x) => s(e.dir === 1 ? x.low : x.high), first = c.findIndex((x) => x.time === before.pivotAt);
  let at = first; for (let k = first; k <= shut; k++) if (worst(c[k]) <= worst(c[at])) at = k; // the last of two equal points: the turn starts there
  const got = S.read({ tf, moment, bars, marks, since: c[first].time }), side = e.dir === 1 ? "low" : "high";
  // held: every time price closed past it, it was back within HOLD candles, and it is back now. Not the last time alone: the candle had said
  // "no sweep" of a level the turn then named as swept (the critic, 26 Dec 2026). A week's high swept, then left 45 points behind,
  // brought no turn (26 Dec 2026, chart 24), and hours of closes past a level are no sweep either
  const held = (l) => { let run = 0, long = 0; for (let k = l.i; k <= shut; k++) if (s(c[k].close) < s(l.p)) run++; else { long = Math.max(long, run); run = 0; } return !run && long <= S.HOLD; };
  const swept = got.all.filter((l) => l.side === side && l.i >= first && l.i <= shut && (l.state === "swept" || l.state === "late") && held(l)).map((l) => ({ name: l.name, side, p: l.p, how: l.state, candles: l.state === "late" ? l.k - l.i : 0 })).sort((a, b) => (a.p - b.p) * e.dir || (a.name < b.name ? -1 : 1));
  const shape = V.shape(c, at, shut, e.level, e.dir, C.atrs(c)[at], TF[tf]);
  return { dir: e.dir, level: e.level, point: { p: s(worst(c[at])), t: c[at].time }, shape, swept, v: !swept.length ? "no level" : shape.word === "V" ? "yes" : "no" };
}

// the first closed candle after the CHoCH that went past the point: the turn has failed. Told apart, never written back into it
const failed = (turn, candles, moment) => candles.find((x) => x.time >= moment && (turn.dir === 1 ? x.low < turn.point.p : x.high > turn.point.p)) || null;
module.exports = { read, failed };
