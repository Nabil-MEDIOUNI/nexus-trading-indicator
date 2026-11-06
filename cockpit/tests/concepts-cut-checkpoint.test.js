// The cut test's checkpoint (research/autopsy/09_concepts/02_common/cut.js runLoaded, rules.md 2026-11-05 20:21 part B point
// 3). On six days of hand made minutes (the seeded walk of tests/concepts-cut-chart.test.js) the tables of one coin are
// written to a temporary folder the way the scripts store them, and the cut test is run on them: a run stopped after some
// touches and started again gives the same JSON result and totals as a run never stopped, a checkpoint of another run is set
// aside and not read, and --fresh (fresh) starts over.
//   node --test cockpit/tests/concepts-cut-checkpoint.test.js
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const C = require("../research/autopsy/09_concepts/02_common/cut.js");
const E = require("../research/autopsy/09_concepts/02_common/events.js");
const X = require("../research/autopsy/09_concepts/02_common/touches.js");
const R = require("../research/autopsy/09_concepts/02_common/reading.js");
const CT = require("../research/autopsy/09_concepts/02_common/chart_touches.js");
const LT = require("../research/autopsy/09_concepts/02_common/lturn.js");
const Fe = require("../engine/features.js");

const MIN = 60000, DAY = 24 * 60 * MIN, N = 3;
const T = (s) => Date.parse(s + ":00Z");
const START = T("2026-03-01T00:00"), END = T("2026-03-07T00:00"), FROM = T("2026-03-03T00:00"), TO = T("2026-03-05T00:00");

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

// the inputs of the walk (the full build, as the scripts build a coin), its tables written to dir
function sourceIn(dir) {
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
  const rowsOf = (list) => { const rows = new Float32Array(list.length * X.NC); list.forEach((e, q) => X.rowOf(xc, e, rows, q * X.NC)); return rows; };
  const tRows = rowsOf(touches), cRows = rowsOf(chart);
  const rc = { coin: "BTC", set: "learning", from: FROM, to: TO, touches: touches.map((e) => ({ level: e.level, name: e.name, levelKind: e.levelKind, side: e.side, price: e.price, w: e.w, day: e.day, tTouch: e.tTouch })),
    levels: L.rlevels, fvg5: L.fvg5, tt: X.tableOf(tRows, touches.length, X.COLS), b5: cE["5m"], b15: cE["15m"], b1h: cE["1h"], b4h: cE["4h"], b1d: cE["1d"], b1w: cE["1w"], windows,
    tab5: slim("5m", R.M5_COLS), tab15: slim("15m", R.OWN_FVG), tab1d: slim("1d", R.OWN_FVG) };
  const rb = R.build(Object.assign({}, rc), { extra: true });
  const rbc = R.build(Object.assign({}, rc), { extra: true, chart: { touches: chart.map(C.chartReadingTouch), tt: X.tableOf(cRows, chart.length, X.COLS) } });
  const put = (name, data) => fs.writeFileSync(path.join(dir, name), data instanceof Float32Array ? Buffer.from(data.buffer, data.byteOffset, data.byteLength) : data);
  put("events-BTC.jsonl", events.map((e) => JSON.stringify(e)).join("\n") + "\n");
  put("touches-BTC.f32", tRows); put("reading-BTC.f32", rb.rows); put("reading-extra-BTC.f32", rb.extra);
  put("eventsc-BTC.jsonl", chart.map((e) => JSON.stringify(e)).join("\n") + "\n");
  put("touchesc-BTC.f32", cRows); put("reading-touchesc-BTC.f32", rbc.rows); put("reading-extra-touchesc-BTC.f32", rbc.extra);
  return { set: "learning", coin: "BTC", from: FROM, to: TO, dir, fullEvents: events, cE, xc, rc, touches };
}

// a fresh temporary folder holding the walk's tables, and a run of the cut test there that keeps its printed lines
const DIRS = [];
test.after(() => { for (const d of DIRS) fs.rmSync(d, { recursive: true, force: true }); });
function folder() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cut-checkpoint-"));
  DIRS.push(dir);
  return { dir, src: sourceIn(dir) };
}
function run(src, o = {}) {
  const lines = [], log = console.log;
  console.log = (...a) => lines.push(a.join(" "));
  let error = null;
  try { C.runLoaded(src, Object.assign({ nDraw: N }, o)); } catch (err) { error = err; } finally { console.log = log; }
  return { lines, error };
}
// the JSON result without its clock fields (when it was built, how long it took)
function resultOf(dir) {
  const strip = (v) => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([k]) => !["built", "runtimeSec", "loadSec", "sec"].includes(k)).map(([k, x]) => [k, strip(x)]));
    return v;
  };
  return strip(JSON.parse(fs.readFileSync(path.join(dir, "cut-BTC.json"), "utf8")));
}
const touchLines = (lines) => lines.filter((l) => / touch \d+ /.test(l));
const asideOf = (dir) => fs.readdirSync(dir).filter((f) => /^cut-BTC\.checkpoint\.old-.*\.json$/.test(f));

let FULL = null;
// the run never stopped: its result, its lines, and the checkpoint it leaves
function full() {
  if (FULL) return FULL;
  const { dir, src } = folder();
  const r = run(src);
  assert.strictEqual(r.error, null);
  FULL = { dir, src, lines: r.lines, result: resultOf(dir), checkpoint: JSON.parse(fs.readFileSync(path.join(dir, "cut-BTC.checkpoint.json"), "utf8")) };
  return FULL;
}

test("the uncut run draws touches and chart touches and writes its checkpoint with the run it belongs to", () => {
  const f = full();
  assert.strictEqual(f.result.totals.touches, N);
  assert.strictEqual(f.result.totals.chart.touches, N);
  assert.ok(f.result.totals.compared > 0);
  assert.strictEqual(f.checkpoint.touches.length, N);
  assert.strictEqual(f.checkpoint.chartTouches.length, N);
  assert.deepStrictEqual(f.checkpoint.run.sample, f.result.touches.map((t) => t.index));
  assert.strictEqual(f.checkpoint.run.seed, C.SEED);
  assert.strictEqual(f.checkpoint.run.tables["touches-BTC.f32"], fs.statSync(path.join(f.dir, "touches-BTC.f32")).size);
  assert.strictEqual(f.checkpoint.run.tables["lturn-BTC.f32"], null, "a table not built is held as null");
  assert.strictEqual(typeof f.checkpoint.run.code, "string");
  assert.ok(!fs.existsSync(path.join(f.dir, "cut-BTC.checkpoint.json.tmp")), "the temporary file is renamed");
  assert.strictEqual(touchLines(f.lines).length, 2 * N + N, "a line per touch, a six columns line per touch, a line per chart touch");
});

test("a run stopped after some touches and started again gives the result of a run never stopped", () => {
  const f = full(), { dir, src } = folder();
  const a = run(src, { stopAfter: 2 });
  assert.match(String(a.error), /stopped after 2 touches/);
  const cp = JSON.parse(fs.readFileSync(path.join(dir, "cut-BTC.checkpoint.json"), "utf8"));
  assert.strictEqual(cp.touches.length, 2);
  assert.ok(!fs.existsSync(path.join(dir, "cut-BTC.json")), "no result before the end");
  // started again, stopped once more inside the chart touches
  const b = run(src, { stopAfter: 2 });
  assert.match(String(b.error), /stopped after 2 touches/);
  assert.ok(b.lines.includes("learning BTC: 2 touches and 0 chart touches resumed from cut-BTC.checkpoint.json"), b.lines.join("\n"));
  const c = run(src);
  assert.strictEqual(c.error, null);
  assert.ok(c.lines.includes(`learning BTC: ${N} touches and 1 chart touches resumed from cut-BTC.checkpoint.json`), c.lines.join("\n"));
  assert.deepStrictEqual(resultOf(dir), f.result);
  assert.deepStrictEqual(asideOf(dir), [], "nothing set aside on a resume");
  // every touch line printed once over the three starts, the same as the run never stopped
  const sec = (l) => l.replace(/, [\d.]+s$/, "");
  assert.deepStrictEqual([...a.lines, ...b.lines, ...c.lines].filter((l) => / touch \d+ /.test(l)).map(sec), touchLines(f.lines).map(sec));
  // the final lines, the totals, are the same
  const tail = (lines) => lines.slice(-2).map((l) => l.replace(/, [\d.]+s$/, ""));
  assert.deepStrictEqual(tail(c.lines), tail(f.lines));
});

test("a checkpoint of another run is set aside, never read, and the run starts over", () => {
  const f = full(), { dir, src } = folder();
  const other = JSON.parse(JSON.stringify(f.checkpoint));
  other.run.seed = 1;
  for (const t of other.touches) t.events.compared = -5; // a result read from it would show
  fs.writeFileSync(path.join(dir, "cut-BTC.checkpoint.json"), JSON.stringify(other));
  const r = run(src);
  assert.strictEqual(r.error, null);
  assert.ok(r.lines.some((l) => /the checkpoint is for another run \(seed differ\), set aside as cut-BTC\.checkpoint\.old-.*\.json, starting over/.test(l)), r.lines.join("\n"));
  assert.deepStrictEqual(resultOf(dir), f.result);
  const aside = asideOf(dir);
  assert.strictEqual(aside.length, 1);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(dir, aside[0]), "utf8")).run.seed, 1, "the old file is kept as it was");
  // a table changed in size is another run too
  const cp = JSON.parse(fs.readFileSync(path.join(dir, "cut-BTC.checkpoint.json"), "utf8"));
  cp.run.tables["touches-BTC.f32"] += 4;
  cp.run.sample = cp.run.sample.slice(1);
  fs.writeFileSync(path.join(dir, "cut-BTC.checkpoint.json"), JSON.stringify(cp));
  const r2 = run(src, { stopAfter: 1 });
  assert.ok(r2.lines.some((l) => /another run \(sample, tables differ\)/.test(l)), r2.lines.join("\n"));
  assert.strictEqual(asideOf(dir).length, 2);
});

test("--fresh sets a checkpoint of the same run aside and starts over", () => {
  const f = full(), { dir, src } = folder();
  const same = JSON.parse(JSON.stringify(f.checkpoint));
  for (const t of same.touches) t.events.compared = -5;
  fs.writeFileSync(path.join(dir, "cut-BTC.checkpoint.json"), JSON.stringify(same));
  const r = run(src, { fresh: true });
  assert.strictEqual(r.error, null);
  assert.ok(r.lines.some((l) => /--fresh, the checkpoint set aside as cut-BTC\.checkpoint\.old-.*\.json, starting over/.test(l)), r.lines.join("\n"));
  assert.ok(!r.lines.some((l) => /resumed/.test(l)));
  assert.deepStrictEqual(resultOf(dir), f.result);
  assert.strictEqual(asideOf(dir).length, 1);
  // without fresh the same checkpoint is read: its results are taken as they are
  fs.writeFileSync(path.join(dir, "cut-BTC.checkpoint.json"), JSON.stringify(same));
  const r2 = run(src);
  assert.ok(r2.lines.includes(`learning BTC: ${N} touches and ${N} chart touches resumed from cut-BTC.checkpoint.json`));
  assert.strictEqual(resultOf(dir).totals.events.compared, -5 * N);
});
