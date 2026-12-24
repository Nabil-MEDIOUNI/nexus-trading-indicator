// The training's concept 1 (lab/concepts.js): the last closed candle, and the swing points by Nexus's own names, the way the second build of the
// indicator reads them (lab/concepts-check.js). lab/train.py holds both against the raw minutes of real days, and against the chart.
"use strict";
const test = require("node:test"), assert = require("node:assert"), { read, kind } = require("../concepts.js"), { swings } = require("../concepts-check.js");
const MIN = 60000, T0 = Date.UTC(2001, 0, 1), TF = { "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 };

// a made up market: a slow wave with a smaller one on it, minute by minute, no luck in it
const minutes = (n, seed) => { let p = 100; return Array.from({ length: n }, (_, i) => { const o = p; p = 100 + 6 * Math.sin((i + seed * 700) / 900) + 2 * Math.sin(i / 170 + seed) + 0.3 * Math.sin(i * 1.7); return [T0 + i * MIN, o, Math.max(o, p) + 0.05, Math.min(o, p) - 0.05, p]; }); };
const candles = (m, tf) => { const out = [], step = TF[tf] * MIN; for (const c of m) { const t = c[0] - (c[0] % step), b = out.at(-1); if (!b || b[0] !== t) out.push([t, ...c.slice(1)]); else { b[2] = Math.max(b[2], c[2]); b[3] = Math.min(b[3], c[3]); b[4] = c[4]; } } return out; };
const ask = (tf, n, seed, keep = 1000) => { const m = minutes(n, seed); return { concept: "candles", tf, moment: T0 + n * MIN, bars: Object.fromEntries(Object.keys(TF).map((k) => [k, candles(m, k).slice(-keep)])) }; };
const said = (r) => [1, 2, 3, 4].map((k) => `${r[`word ${k}`]} ${r[`price ${k}`]}`);

test("the four swing points are the second build's, on every timeframe and in the middle of a candle", () => {
  let n = 0; for (const tf of ["5m", "15m", "1h", "4h"]) for (let seed = 0; seed < 6; seed++) { const q = ask(tf, 20011 + seed * 397, seed), a = read(q); assert.deepEqual(said(a), said(swings(q)), `${tf} ${seed}`); assert.ok(a["word 1"] && a.points.every((t) => t >= q.bars[tf].at(-1)[0] - 190 * TF[tf] * MIN)); n++; } assert.equal(n, 24);
});
test("points older than the 5m candles given still count (24 Dec 2026: the check left them out)", () => {
  for (let seed = 0; seed < 6; seed++) { const q = ask("5m", 20011, seed, 300); assert.deepEqual(said(read(q)), said(swings(q))); assert.ok(read(q)["word 1"]); }
});
test("a point is Nexus's word, never the highest of so many candles", () => {
  const r = read(ask("1h", 20011, 1)); for (const k of r.points.map((_, i) => i + 1)) assert.ok(["HH", "LH", "HL", "LL", "High", "Low"].includes(r[`word ${k}`])); assert.ok(r.points.length >= 1); assert.equal(r.high, undefined);
});
test("on a 5m too, a point left of the screen is not asked (24 Dec 2026: the fourth stood on no screen)", () => {
  let few = 0; for (let seed = 0; seed < 6; seed++) { const q = ask("5m", 20011, seed), r = read(q); assert.deepEqual(said(r), said(swings(q))); if (r.points.length < 4) few++; } assert.ok(few > 0);
});
test("under 1H the dashed swings are read too, the chart's own, by both readings (the trader, 24 Dec 2026)", () => {
  const got = (r) => [1, 2, 3, 4].map((k) => `${r[`dash ${k}`]} ${r[`dash price ${k}`]}`); let other = 0;
  for (const tf of ["5m", "15m"]) for (let seed = 0; seed < 6; seed++) { const q = ask(tf, 20011 + seed * 397, seed), a = read(q); assert.deepEqual(got(a), got(swings(q)), `${tf} ${seed}`); for (const k of a.inner.map((_, i) => i + 1)) assert.ok(["HH", "LH", "HL", "LL", "High", "Low"].includes(a[`dash ${k}`])); if (a["dash price 2"] !== a["price 2"]) other++; }
  assert.ok(other > 0); assert.equal(read(ask("1h", 20011, 1)).inner, undefined);
});
test("a daily asks only for the points in its 40 candles, in both readings (24 Dec 2026: two of four were on no screen)", () => {
  const day = 1440 * MIN, p = (i) => 100 + 12 * Math.sin(i / 9), d = Array.from({ length: 300 }, (_, i) => [T0 + i * day, p(i), Math.max(p(i), p(i + 1)) + 0.5, Math.min(p(i), p(i + 1)) - 0.5, p(i + 1)]);
  const q = { concept: "candles", tf: "1d", moment: T0 + 300 * day, bars: { "5m": [], "15m": [], "1h": [], "4h": [], "1d": d } }, a = read(q), b = swings(q);
  assert.ok(a.points.length >= 1 && a.points.length < 4); assert.ok(a.points.every((t) => t >= d.at(-1)[0] - 40 * day)); assert.equal(Object.keys(b).length, a.points.length * 2);
  for (const k of Object.keys(b)) assert.equal(a[k], b[k]);
});
test("a body just under half is no strength", () => {
  assert.equal(kind([0, 101.08, 101.34, 99.58, 100.21]), "indecision"); assert.equal(kind([0, 101.08, 101.34, 99.58, 100.19]), "strength"); assert.equal(kind([0, 99.24, 99.36, 98.78, 99.15]), "shift up"); assert.equal(kind([0, 1, 1, 1, 1]), "flat");
});
test("no repaint: a point once named keeps its word and price, minute by minute", () => {
  const m = minutes(9000, 3), all = Object.fromEntries(Object.keys(TF).map((k) => [k, k])); let named = 0;
  for (const tf of ["15m", "1h"]) {
    let was = null;
    for (let n = 7600; n < 9000; n++) {
      const cut = m.slice(0, n), r = read({ concept: "candles", tf, moment: T0 + n * MIN, bars: Object.fromEntries(Object.keys(all).map((k) => [k, candles(cut, k)])) }), now = said(r);
      if (was) { for (const x of was.slice(1, 3)) assert.ok(now.includes(x), `${tf} minute ${n}: ${x} is gone, now ${now}`); if (now[2] !== was[2]) named++; }
      was = now;
    }
  }
  assert.ok(named >= 6, `only ${named} points were named`);
});

// ---- concept 2, structure
const { structure } = require("../concepts-check.js"), bare = ({ at, ...r }) => r;
const day5 = (rows, moment) => ({ concept: "structure", tf: "1h", moment, bars: { "5m": [], "15m": [], "4h": [], "1d": [], "1h": rows.map(([o, h, l, c], i) => [T0 + i * 60 * MIN, o, h, l, c]) } });
test("structure: the breaks, both ways and the next turns are the second build's, on every timeframe and in the middle of a candle", () => {
  const seen = new Set(); let none = 0;
  for (const tf of ["5m", "15m", "1h", "4h"]) for (let seed = 0; seed < 12; seed++) { const q = { ...ask(tf, 20011 + seed * 397, seed), concept: "structure" }, a = bare(read(q)); assert.deepEqual(a, structure(q), `${tf} ${seed}`); for (const k of [1, 2, 3, 4]) seen.add(a[`break ${k}`]); seen.add(a.newest); if (a["next up"] == null || a["next down"] == null) none++; }
  for (const w of ["BOS up", "BOS down", "CHoCH up", "CHoCH down", "closed", "open"]) assert.ok(seen.has(w), w); assert.ok(none > 0);
});
// up over 102 (a break), a low at 101.5, then the last candle as asked
const MADE = [[100, 101, 99, 100.5], [100.5, 102, 100, 101], [101, 101.5, 100.2, 101.2], [101.2, 103, 101, 102.8], [102.8, 104, 102, 103], [103, 103.2, 101.5, 102.5], [102.5, 103.5, 102, 103]];
test("a wick under the turn is no break, a close is: a CHoCH, and it counts only once its candle closed", () => {
  const end = T0 + 8 * 60 * MIN, wick = bare(read(day5([...MADE, [103, 103.1, 101, 102]], end))), shut = bare(read(day5([...MADE, [103, 103.1, 101, 101.4]], end))), open = bare(read(day5([...MADE, [103, 103.1, 101, 101.4]], end - 7 * MIN)));
  assert.equal(wick.internal, "up"); assert.equal(wick["next down"], 101.5); assert.equal(wick["break 2"], undefined);
  assert.deepEqual([shut.internal, shut["break 2"], shut["level 2"], shut.newest, shut["next down"]], ["down", "CHoCH down", 101.5, "closed", null]);
  assert.deepEqual([open["break 2"], open.newest, open["next down"]], ["CHoCH down", "open", 101.5]);
  for (const [row, t] of [[[103, 103.1, 101, 102], end], [[103, 103.1, 101, 101.4], end], [[103, 103.1, 101, 101.4], end - 7 * MIN], [[103, 103.1, 101, 101.5], end]]) { const q = day5([...MADE, row], t), { swing: a, ...x } = bare(read(q)), { swing: b, ...y } = structure(q); assert.deepEqual(x, y); } // eight candles have no swing yet
});
