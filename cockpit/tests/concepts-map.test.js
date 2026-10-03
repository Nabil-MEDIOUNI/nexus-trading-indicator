// The concepts of the market map (engine/concepts.js), on the candles of the TradingView captures:
//   parity   the events reproduce what the proven overlay draws (tests/nexus-overlay.test.js proves the overlay equals TradingView)
//   cut      everything known before a cut is identical when the candles after the cut do not exist (no look-ahead)
//   warm-up  a run started from a window gives the same events as the full history once its warm-up has passed
// Run: node --test cockpit/tests/concepts-map.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const C = require("../engine/concepts.js");
const O = require("../engine/nexus-overlay.js");

const DIR = path.join(__dirname, "fixtures", "tv");
const TF = { 1: "1m", 5: "5m", 15: "15m", 60: "1h", 240: "4h", D: "1d", "1D": "1d", W: "1w", "1W": "1w" };
const caps = fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).sort().map((f) => {
  const cap = JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"));
  const tf = TF[cap.resolution], ms = C.TF_MS[tf];
  // closed candles only: the capture's last candle may still have been forming
  const bars = cap.candles.map((b) => (Array.isArray(b) ? { time: b[0], open: b[1], high: b[2], low: b[3], close: b[4] } : { time: b.time, open: b.open, high: b.high, low: b.low, close: b.close })).filter((b, i, a) => i < a.length - 1);
  return { name: `${cap.symbol} ${cap.resolution}`, tf, ms, bars };
});
const strip = (e) => JSON.parse(JSON.stringify(e));

test("the captures cover every timeframe from 1m to 4H", () => {
  for (const tf of ["1m", "5m", "15m", "1h", "4h"]) assert.ok(caps.some((c) => c.tf === tf), tf);
});

for (const cap of caps) {
  const evts = C.events(cap.bars, cap.tf), tfMin = cap.ms / 60000;

  test(`parity ${cap.name}: swings, CHoCH / BOS, equal levels and sessions match the overlay`, () => {
    const ov = O.overlay({ tfMin, candles: cap.bars });
    const swings = evts.filter((e) => e.kind === "swing").map((e) => [e.drawnAt, e.price]);
    // at 1H and up the overlay's labels are the chart's own structure; below 1H its dashed overlay is
    const want = tfMin >= 60 ? ov.swings.labels.map((l) => [l.t, l.y]) : ov.overlay.filter((l) => !l.live).map((l) => [l.t1, l.y1]).concat(ov.overlay.filter((l) => !l.live).slice(-1).map((l) => [l.t2, l.y2]));
    assert.ok(swings.length >= 10, `swings: ${swings.length}`);
    assert.deepStrictEqual(swings, want);
    if (tfMin >= 60) assert.deepStrictEqual(evts.filter((e) => e.kind === "swing").map((e) => e.label), ov.swings.labels.map((l) => l.text));
    const breaks = evts.filter((e) => e.kind === "choch" || e.kind === "bos");
    assert.deepStrictEqual(breaks.slice(-ov.breaks.length).map((e) => [e.pivotAt, e.drawnAt, e.level, e.dir, e.kind === "choch"]), ov.breaks.map((b) => [b.t1, b.t2, b.y, b.dir, b.isChoch]));
    for (const side of ["eqh", "eql"]) {
      const last = evts.filter((e) => e.kind === side).pop(), o = ov.equal.find((x) => x.text === side.toUpperCase());
      assert.deepStrictEqual(last ? [last.t1, last.level1, last.t2, last.level2] : null, o ? [o.t1, o.y1, o.t2, o.y2] : null, side);
    }
    if (tfMin <= 30) {
      const boxes = new Map(ov.sessions.boxes.map((b) => [`${b.key}|${b.t1}`, b]));
      const ended = evts.filter((e) => e.kind === "session" && boxes.has(`${e.key}|${e.drawnAt}`));
      assert.ok(ended.length >= 20, `sessions compared: ${ended.length}`);
      for (const e of ended) { const b = boxes.get(`${e.key}|${e.drawnAt}`); assert.deepStrictEqual([e.high, e.low], [b.top, b.bottom], `${e.key} ${e.drawnAt}`); }
    }
  });

  test(`cut ${cap.name}: what is known before a cut does not change when the later candles are missing`, () => {
    const ser = C.series(cap.bars, cap.tf);
    for (const f of [0.35, 0.6, 0.85]) {
      const T = cap.bars[Math.floor(cap.bars.length * f)].time; // a candle's open: the candles closed by T are the ones before it
      const cut = cap.bars.filter((b) => b.time + cap.ms <= T);
      const a = evts.filter((e) => e.knownAt <= T), b = C.events(cut, cap.tf);
      assert.ok(b.every((e) => e.knownAt <= T), "an event of the cut run is known after the cut");
      assert.deepStrictEqual(strip(b), strip(a), `events at cut ${f}`);
      const sc = C.series(cut, cap.tf);
      assert.deepStrictEqual(sc.ema, ser.ema.filter((x) => x.knownAt <= T), `ema at cut ${f}`);
      assert.deepStrictEqual(sc.rsi, ser.rsi.filter((x) => x.knownAt <= T), `rsi at cut ${f}`);
    }
  });

  // the warm-up needs the window plus the longest warm-up (equal highs: 1200 candles); a weekly capture is shorter than that
  test(`warm-up ${cap.name}: a run started from a window matches the full history after the warm-up`, { skip: cap.bars.length < 1600 && "too few candles for the warm-up" }, () => {
    for (const k of [300, Math.floor(cap.bars.length / 4)]) {
      const win = cap.bars.slice(k), part = C.events(win, cap.tf);
      for (const concept of C.CONCEPTS) {
        const from = win[Math.min(win.length - 1, C.warmupBars(concept, cap.tf))].time;
        const pick = (list) => strip(list.filter((e) => e.concept === concept && e.drawnAt >= from));
        assert.deepStrictEqual(pick(part), pick(evts), `${concept} from candle ${k}`);
      }
      const full = C.series(cap.bars, cap.tf), ps = C.series(win, cap.tf), from = win[C.WARMUP.ema].time;
      const byT = new Map(full.ema.map((x) => [x.t, x]));
      for (const x of ps.ema.filter((x) => x.t >= from)) {
        const y = byT.get(x.t);
        assert.ok(Math.abs(x.fast - y.fast) <= 1e-9 * Math.abs(y.fast) && Math.abs(x.slow - y.slow) <= 1e-9 * Math.abs(y.slow) && x.state === y.state, `ema at ${x.t}`);
      }
    }
  });
}

test("the map at a moment holds only what was known then, and the Nexus table follows from it", () => {
  const cap = caps.find((c) => c.tf === "1h"), evts = C.events(cap.bars, cap.tf), ser = C.series(cap.bars, cap.tf);
  const t = cap.bars[Math.floor(cap.bars.length * 0.7)].time;
  const m = C.mapAt(evts, ser, t);
  assert.ok(m.events.length > 0 && m.events.every((e) => e.knownAt <= t));
  // the swing and internal state of the map equal the series the Nexus table reads (directionTable in nexus-overlay.js)
  const E = require("../engine/market.js"), closed = cap.bars.filter((b) => b.time + cap.ms <= t), L = closed.length - 1;
  assert.strictEqual(m.internal, E.internalStructureSeries(closed, 1)[L].state);
  assert.strictEqual(m.swingBias, E.swingStructureSeries(closed, C.swingLen("1h"))[L].bias);
  assert.strictEqual(m.ema, E.emaChannelSeries(closed, 14, 8)[L].state);
});
