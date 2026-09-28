// No-repainting test. Run the engine on data up to a moment, then again with later data added.
// Every setup that was already complete at that moment must be identical in both runs.
// This is what makes the live Kraken scan match the backtest.
// The data is a seeded random walk with changing volatility and drift, rebuilt into 5m, 15m, 1H, 4H and Daily candles.

const test = require("node:test");
const assert = require("node:assert");
const S = require("../engine/detector.js");

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function makeData(days, seed) {
  const r = rng(seed), start = Date.UTC(2026, 0, 1), n = days * 288;
  const m5 = []; let p = 100, vol = 0.0015, drift = 0;
  for (let i = 0; i < n; i++) {
    if (i % 400 === 0) { vol = 0.0008 + r() * 0.002; drift = (r() - 0.5) * 0.0008; }
    const ret = drift + (r() + r() + r() - 1.5) * vol * 2;
    const o = p, c = p * (1 + ret);
    m5.push({ time: start + i * 300000, open: o, high: Math.max(o, c) * (1 + r() * vol), low: Math.min(o, c) * (1 - r() * vol), close: c, volume: 1 });
    p = c;
  }
  const agg = (k) => { const out = []; for (let i = 0; i + k <= m5.length; i += k) { const g = m5.slice(i, i + k); out.push({ time: g[0].time, open: g[0].open, high: Math.max(...g.map((b) => b.high)), low: Math.min(...g.map((b) => b.low)), close: g[k - 1].close, volume: k }); } return out; };
  return { m5, m15: agg(3), h1: agg(12), h4: agg(48), d: agg(288) };
}
function truncate(data, T) {
  const ms = S.TF_MS, out = {};
  for (const k of Object.keys(data)) out[k] = data[k].filter((b) => b.time + ms[k] <= T);
  return out;
}
const sig = (s) => [s.key, s.dir, s.entry, s.stop, s.target, s.targetKind, s.points, s.grade, s.zone.lo, s.zone.hi, s.scenario, s.mode].join("|");
const OPTS = { gateMode: "none", maxFeeR: 0, minRR: 1.0, minRiskPct: 0.0005, ageDays: { h4: 30, h1: 10, d: 60 }, fixedRR: 1.5, onlyWhen: [], skipWhen: [] };

const VARIANTS = [["both", "reversal", "fixed"], ["m15", "reversal", "fixed"], ["m5", "reversal", "fixed"], ["both", "both", "level"], ["both", "continuation", "fixed"]];
for (const [execTf, sweepMode, targetMode] of VARIANTS) {
  test(`no repainting on ${execTf}, ${sweepMode}, ${targetMode} target: setups complete at a cut are identical with or without the data that came later`, () => {
    const data = makeData(70, 7);
    const full = S.scan(S.prepare(data, { ...OPTS, execTf, sweepMode, targetMode }), [S.STYLE_SWEEP]).setups;
    assert.ok(full.length >= 5, "the test needs enough setups to mean something, got " + full.length);
    for (const day of [35, 50]) {
      const T = Date.UTC(2026, 0, 1) + day * 86400000;
      const cut = S.scan(S.prepare(truncate(data, T), { ...OPTS, execTf, sweepMode, targetMode }), [S.STYLE_SWEEP]).setups;
      const before = full.filter((s) => s.entryTime + S.TF_MS[s.execTf] <= T).map(sig).sort();
      assert.deepEqual(cut.map(sig).sort(), before, `cut at day ${day}`);
      assert.ok(before.length > 0, `some setups exist before day ${day}`);
    }
  });
}

// Every killzone style, on its own and together, with the gate off so enough setups exist.
const STYLE_OPTS = { gateMode: "none", breakGate: "none", maxFeeR: 0, minRR: 1.0, minRiskPct: 0.0005, fixedRR: 1.5, onlyWhen: [], skipWhen: [] };
const allStyles = S.STYLES_ALL.map((st) => Object.assign({}, st, st.kind === "break" ? { gate: "none" } : {}));
for (const [name, list] of [...allStyles.map((st) => [st.id, [st]]), ["all four together", allStyles]]) {
  test(`no repainting for ${name}: setups complete at a cut are identical with or without the data that came later`, () => {
    // the killzone system is selective: it needs a longer walk to have enough setups to compare
    const system = name === "killzone-system", data = system ? makeData(240, 11) : makeData(70, 7);
    const full = S.scan(S.prepare(data, STYLE_OPTS), list).setups;
    assert.ok(full.length >= 10, "the test needs enough setups to mean something, got " + full.length);
    for (const day of system ? [110, 160] : [35, 50]) {
      const T = Date.UTC(2026, 0, 1) + day * 86400000;
      const cut = S.scan(S.prepare(truncate(data, T), STYLE_OPTS), list).setups;
      const before = full.filter((s) => s.entryTime + S.TF_MS[s.execTf] <= T).map(sig).sort();
      assert.deepEqual(cut.map(sig).sort(), before, `cut at day ${day}`);
      assert.ok(before.length > 0, `some setups exist before day ${day}`);
    }
  });
}
