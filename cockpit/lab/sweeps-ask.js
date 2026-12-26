// The two readings of the played round of liquidity (lab/taken.py): the script's (sweeps.js and turns.js, from the kept candles) and the judge's
// (sweeps-check.js and turns-check.js, from the raw minutes, on today's clock rule: a blind day stands in an old year). One shape for both.
//   stdin { tf, moments: [t], bars: { tf: [[t, o, h, l, c]] }, minutes: [[t, o, h, l, c]] }
//   -> { script, judge, marks }   script and judge: one a moment { over, under, rest, did: [[name, how, price]], open: [[name, price]], turn, vees }
//   ago: how many candles after it closed past each late level price came back
//   turn.first: the first CHoCH the same way since its point, on the timeframe below (first.js). turn.took: each level swept with its price
//   undone: levels swept or touched before that this candle closed past
//   vees[].took: each level a wick took, with its price
//   vees: the wicks closed back at this candle or the one before, read one timeframe down (vees.js, vees-check.js)
"use strict";
const { TF } = require("./levels.js"), S = require("./sweeps.js"), N = require("./turns.js"), K = require("./levels-check.js"), W = require("./sweeps-check.js"), J = require("./turns-check.js"), M = require("../engine/map-events.js"), V = require("./vees.js"), Q = require("./vees-check.js"), F = require("./first.js");
const by = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]), names = (l) => l.map((x) => x.name).sort(), took = (l) => l.map((x) => [x.name, x.p]).sort(by);

const side = (x) => (x === "high" ? "over" : "under");
const row = (r, open, turn, vees) => ({ vees, over: r.over, under: r.under, rest: r.rest.map((x) => [x.name, x.p]).sort(by), did: [...r.met.map((x) => [x.name, x.how, x.p]), ...r.back.map((x) => [x.name, "late", x.p])], ago: r.back.map((x) => x.candles), undone: r.undone.map((x) => [x.name, x.was, x.p]), open: open.map((x) => [x.name, x.p]).sort(by), turn });
function ask({ tf, moments, bars, minutes }) {
  const b = Object.fromEntries(Object.entries(bars).map(([k, l]) => [k, l.map(([time, open, high, low, close]) => ({ time, open, high, low, close, volume: 0 }))])), marks = M.events(b[tf], tf, ["equal"]);
  const walk = new Map(W.walk(minutes, tf, K.byRule).map((x) => [x.t + TF[tf], x])), turns = J.turns(minutes, tf, K.byRule), low = V.LOWER[tf], breaks = M.events(b[low], low, ["internal"]), vees = Q.vees(minutes, tf, K.byRule);
  return {
    script: moments.map((moment) => { const r = S.read({ tf, moment, bars: b, marks }), t = N.read({ tf, moment, bars: b, marks }); return row(r, r.open, t && { first: F.first(b[F.DOWN[tf]], F.DOWN[tf], moment, t.dir, { t: t.point.t, step: TF[tf] }), took: took(t.swept), dir: t.dir, level: t.level, point: t.point.p, at: t.point.t, from: t.shape.from, in: t.shape.in, out: t.shape.out, swept: names(t.swept), v: t.v, word: t.shape.word }, V.read({ tf, moment, bars: b, marks, breaks }).map((v) => ({ side: side(v.side), low, step: TF[tf], levels: v.levels.map((x) => x.name), took: took(v.levels), from: v.from, back: v.back, point: v.point.p, at: v.point.t, word: v.word, ...(v.turn && { kind: v.turn.kind, line: v.turn.level, broke: v.turn.at }), ...(v.shape && { height: v.line, start: v.shape.from, done: v.turn.done, in: v.shape.in, out: v.shape.out, lost: v.lost }) }))); }),
    judge: moments.map((moment) => { const r = walk.get(moment), t = turns.get(moment); if (!r) throw new Error("no candle closed at a moment asked"); return row(r, r.open, t ? { first: F.judge(minutes, F.DOWN[tf], moment, t.dir, { t: t.when, step: TF[tf] }), took: took(t.swept), dir: t.dir, level: t.level, point: t.point, swept: names(t.swept), v: t.v, word: t.word } : null, (vees.get(moment) || []).map((v) => ({ side: side(v.side), low, step: TF[tf], levels: v.levels.map((x) => x.name), took: took(v.levels), from: v.from, back: v.back, point: v.point.p, at: v.point.t, word: v.word, ...(v.kind && { kind: v.kind, line: v.line, broke: v.at }), ...(v.done && { done: v.done, in: v.in, out: v.out, lost: v.lost || null }) }))); }),
    marks: marks.filter((x) => x.kind === "eqh" || x.kind === "eql").map((x) => [x.kind.toUpperCase(), x.t1, x.level1, x.t2, x.level2, x.knownAt]),
  };
}
if (require.main === module) { let s = ""; process.stdin.on("data", (x) => { s += x; }).on("end", () => process.stdout.write(JSON.stringify(ask(JSON.parse(s))))); }
module.exports = { ask };
