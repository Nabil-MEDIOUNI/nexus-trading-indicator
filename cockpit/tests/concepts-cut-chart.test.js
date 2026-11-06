// The cut test of the 26 other chart levels' touches and of the six columns (research/autopsy/09_concepts/02_common/cut.js
// chartAt, rules.md 2026-11-04 00:20 and 01:01 points 1 and 4). On six days of hand made minutes (the seeded walk of
// tests/concepts-cut.test.js) the chart touch events, a chart touch's row of touches.js, its reading row and its six columns
// rebuilt from the candles cut at its own signal's close plus one minute equal the full build's, while a planted look ahead
// (a builder that stores the close an hour after the signal) and the probe (the candles cut 4 minutes before the signal's
// close) are counted. The full build here is the one the scripts run: chart_touches.js build, touches.js rowOf on the chart
// events with the events levels, reading.js build with its chart and extra options.
//   node --test cockpit/tests/concepts-cut-chart.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const C = require("../research/autopsy/09_concepts/02_common/cut.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const R = require("../research/autopsy/09_concepts/02_common/reading.js");
const CT = require("../research/autopsy/09_concepts/02_common/chart_touches.js");
const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
const Fe = require("../engine/features.js");

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const T = (s) => Date.parse(s + ":00Z");
const NE = R.EXTRA_COLS.length;

function walk(start, end, seed = 20261026) {
  const out = [];
  let s = seed, prev = 100;
  for (let t = start; t < end; t += MIN) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const close = Math.round((prev + ((s / 2147483648) * 2 - 1) * 0.3) * 1000) / 1000;
    out.push({ time: t, open: prev, high: Math.max(prev, close) + 0.01, low: Math.min(prev, close) - 0.01, close, volume: 1 });
    prev = close;
  }
  return out;
}

// the full build of the walk, the way the scripts build a coin
const START = T("2026-03-01T00:00"), END = T("2026-03-07T00:00"), FROM = T("2026-03-03T00:00"), TO = T("2026-03-05T00:00");
let W = null;
function world() {
  if (W) return W;
  const m1 = walk(START, END), cE = { m1 };
  for (const [tf, ms] of Object.entries(E.TFS)) cE[tf] = E.aggregate(m1, ms);
  const events = E.build(cE, { from: FROM, to: TO }).events, chart = CT.build(cE, { from: FROM, to: TO }).events;
  const raw = Object.fromEntries(["5m", "15m", "1h", "1d"].map((tf) => [tf, Fe.table(cE, tf)]));
  const slim = (tf, names) => LT.slim(raw[tf], names);
  const L = C.listsOf(events), touches = L.touches;
  const windows = new Map();
  for (const w of E.windowsBetween(START, END + 3 * DAY)) windows.set(`${w.w}|${w.day}`, w);
  const c = X.minutesOf(m1);
  c.silences = [];
  const xc = { coin: "BTC", set: "learning", from: FROM, to: TO, c, b5: cE["5m"], b15: cE["15m"], b1h: cE["1h"], b4h: cE["4h"], b1d: cE["1d"],
    tab5: slim("5m", ["close", "swLegFrom", "swLegTo", "liqAbove_15m", "liqAbove_1h", "eqhDist_own", "eqhDist_15m", "eqhDist_1h", "liqBelow_15m", "liqBelow_1h", "eqlDist_own", "eqlDist_15m", "eqlDist_1h"]),
    tab1h: slim("1h", ["swLegFrom", "swLegTo"]), levels: L.levels, windows, tick: 0.001 };
  X.prepare(xc);
  const rowsOf = (list, rowOf = X.rowOf) => { const rows = new Float32Array(list.length * X.NC); list.forEach((e, q) => rowOf(xc, e, rows, q * X.NC)); return rows; };
  const tRows = rowsOf(touches);
  const rc = { coin: "BTC", set: "learning", from: FROM, to: TO, touches: touches.map((e) => ({ level: e.level, name: e.name, levelKind: e.levelKind, side: e.side, price: e.price, w: e.w, day: e.day, tTouch: e.tTouch })),
    levels: L.rlevels, fvg5: L.fvg5, tt: X.tableOf(tRows, touches.length, X.COLS), b5: cE["5m"], b15: cE["15m"], b1h: cE["1h"], b4h: cE["4h"], b1d: cE["1d"], b1w: cE["1w"], windows,
    tab5: slim("5m", R.M5_COLS), tab15: slim("15m", R.OWN_FVG), tab1d: slim("1d", R.OWN_FVG) };
  // the stored chart tables: touchesc, reading-touchesc and reading-extra-touchesc
  const stored = (rowOf) => {
    const cRows = rowsOf(chart, rowOf);
    const rb = R.build(Object.assign({}, rc), { extra: true, chart: { touches: chart.map(C.chartReadingTouch), tt: X.tableOf(cRows, chart.length, X.COLS) } });
    return { t: cRows, r: rb.rows, x: rb.extra };
  };
  const full = stored();
  const firstMin = (m) => { const q = xc.c.idx(X.EPOCH + m * MIN); return q < xc.c.n ? (xc.c.time[q] - X.EPOCH) / MIN : Infinity; };
  const s = { from: FROM, to: TO, cE, xc, rc, touches, chart, firstMin };
  const picks = C.draw(C.eligibleOf(chart), 5, C.SEED).sort((a, b) => a - b);
  const rowAt = (tab, i) => ({ t: tab.t.slice(i * X.NC, (i + 1) * X.NC), r: tab.r.slice(i * R.NC, (i + 1) * R.NC), x: tab.x.slice(i * NE, (i + 1) * NE) });
  W = { s, chart, picks, full, stored, rowAt, rc };
  return W;
}

test("a chart touch's events, touch row, reading row and six columns rebuilt from cut candles equal the full build's", () => {
  const { s, chart, picks, full, rowAt } = world();
  assert.strictEqual(picks.length, 5, "the walk holds five chart touches with a deciding 5m close");
  let compared = 0;
  for (const i of picks) {
    const e = chart[i], res = C.chartAt(s, e, rowAt(full, i));
    const label = `${e.name} ${e.rel} ${new Date(e.tTouch).toISOString()}`;
    assert.ok(res.found, `${label}: the chart touch is rebuilt at the cut`);
    assert.strictEqual(res.cutEventsAfterCut, 0);
    assert.ok(res.events.compared > 0, label);
    for (const part of ["events", "touchRow", "readingRow", "extraRow"]) assert.strictEqual(res[part].differ, 0, `${label} ${part}: ${JSON.stringify(res[part].diffs.slice(0, 3))}`);
    for (const part of ["touchRow", "readingRow", "extraRow"]) assert.strictEqual(res[part].controlDiffer, 0, `${label} ${part} control: ${JSON.stringify(res[part].diffs.slice(0, 3))}`);
    assert.strictEqual(res.extraRow.compared, NE);
    assert.ok(res.readingRow.compared >= R.NC - 2);
    compared += res.events.compared + res.touchRow.compared + res.readingRow.compared + res.extraRow.compared;
  }
  assert.ok(compared > 2000, `${compared} values compared`);
});

test("a chart touch value read after the cut is counted: a planted look ahead and the probe", () => {
  const { s, chart, picks, stored, rowAt, full } = world();
  // the leak: a builder that stores the close an hour after the signal as the box's other side (g3T, always compared)
  const leaky = (ctx, e, out, off) => {
    X.rowOf(ctx, e, out, off);
    const sig = out[off + X.CI.tSignal5];
    if (Number.isNaN(sig)) return;
    const j = ctx.c.idx(X.EPOCH + sig * MIN + HOUR);
    out[off + X.CI.g3T] = j < ctx.c.n ? Math.round((ctx.c.close[j] - out[off + X.CI.levelPrice]) / ctx.tick) : NaN;
  };
  const leakTab = stored(leaky);
  for (const i of picks) {
    const res = C.chartAt(s, chart[i], rowAt(leakTab, i), { rowOf: leaky });
    assert.strictEqual(res.touchRow.differ, 1, "the leaked value differs at the cut");
    assert.deepStrictEqual(res.touchRow.diffs.map((d) => d.col), ["g3T"]);
    assert.strictEqual(res.touchRow.controlDiffer, 0, "the control reads the same uncut candles as the stored rows");
    // the probe: the candles cut 4 minutes before the signal's close, the deciding close itself missing from the rebuild
    const probe = C.chartAt(s, chart[i], rowAt(full, i), { probe: true });
    assert.ok(probe.touchRow.differ + probe.events.differ > 0, "the probe sees the cut");
  }
});

test("a changed value of the chart reading or of the six columns is counted, and their control is apart", () => {
  const { s, chart, picks, full, rowAt } = world();
  const i = picks[0], row = rowAt(full, i);
  row.x[R.EXTRA_COLS.indexOf("near_PD")] = 3;
  row.r[R.CI.dayPos] = 99;
  const res = C.chartAt(s, chart[i], row);
  assert.deepStrictEqual(res.extraRow.diffs.map((d) => d.col), ["near_PD"]);
  assert.strictEqual(res.extraRow.controlDiffer, 1);
  assert.deepStrictEqual(res.readingRow.diffs.map((d) => d.col), ["dayPos"]);
  // a table not built is not compared
  const none = C.chartAt(s, chart[i], { t: row.t, r: null, x: null });
  assert.strictEqual(none.readingRow, null);
  assert.strictEqual(none.extraRow, null);
});

test("the chart touch events of one take are told apart by their relation", () => {
  const { chart } = world();
  const keys = chart.map(C.chartKeyOf);
  assert.strictEqual(new Set(keys).size, keys.length);
  assert.ok(new Set(chart.map((e) => e.level)).size < chart.length, "a take makes more than one event");
});
