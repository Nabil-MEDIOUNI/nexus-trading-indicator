// Switching the TradingView chart without the MCP's 10 second wait: the chart's own symbol and resolution decide when it is ready.
const test = require("node:test");
const assert = require("node:assert");
const { switchChart, waitReady } = require("../tools/tv-switch.js");

// a fake TradingView page: the chart changes symbol after `lag` polls, and may show a spinner for a few polls
function fakeChart({ symbol = "KRAKEN:BTCUSD", resolution = "15", lag = 2, spinnerPolls = 0 } = {}) {
  const st = { symbol, resolution, pendingSymbol: null, pendingRes: null, polls: 0, spinner: 0, calls: [] };
  const evaluate = async (expr) => {
    st.calls.push(expr);
    let m;
    if ((m = expr.match(/setSymbol\("([^"]+)"/))) { st.pendingSymbol = m[1]; st.polls = 0; st.spinner = spinnerPolls; return null; }
    if ((m = expr.match(/setResolution\("([^"]+)"/))) { st.pendingRes = m[1]; st.polls = 0; st.spinner = spinnerPolls; return null; }
    st.polls++;
    if (st.polls > lag) { if (st.pendingSymbol) { st.symbol = st.pendingSymbol; st.pendingSymbol = null; } if (st.pendingRes) { st.resolution = st.pendingRes; st.pendingRes = null; } }
    const loading = st.spinner > 0; if (loading) st.spinner--;
    return { symbol: st.symbol, resolution: st.resolution, loading };
  };
  return { st, evaluate };
}
const fastClock = () => { let t = 0; return { now: () => t, sleep: async (ms) => { t += ms; } }; };

test("a chart already on the symbol and timeframe is not touched", async () => {
  const c = fakeChart({ symbol: "KRAKEN:DOTUSD", resolution: "5" });
  const r = await switchChart({ evaluate: c.evaluate, symbol: "KRAKEN:DOTUSD", resolution: "5", ...fastClock() });
  assert.deepStrictEqual([r.switched, r.ready, r.waitedMs], [false, true, 0]);
  assert.strictEqual(c.st.calls.some((e) => /setSymbol|setResolution/.test(e)), false);
});

test("a symbol switch is ready in well under a second of chart time, not 10 seconds", async () => {
  const c = fakeChart({ lag: 3 }), clock = fastClock();
  const r = await switchChart({ evaluate: c.evaluate, symbol: "KRAKEN:XRPUSD", resolution: "15", ...clock });
  assert.strictEqual(r.switched, true);
  assert.strictEqual(r.symbolChanged, true);
  assert.strictEqual(r.resolutionChanged, false);
  assert.strictEqual(r.ready, true);
  assert.ok(r.waitedMs < 1000, `waited ${r.waitedMs} ms`);
  assert.strictEqual(c.st.symbol, "KRAKEN:XRPUSD");
});

test("symbol and timeframe change together, and a loading spinner is waited out", async () => {
  const c = fakeChart({ lag: 1, spinnerPolls: 5 }), clock = fastClock();
  const r = await switchChart({ evaluate: c.evaluate, symbol: "KRAKEN:ETHUSD", resolution: "5", ...clock });
  assert.strictEqual(r.ready, true);
  assert.deepStrictEqual([c.st.symbol, c.st.resolution], ["KRAKEN:ETHUSD", "5"]);
  assert.ok(r.waitedMs >= 5 * 60, "the spinner was waited out");
});

test("a chart that never gets there ends with ready false after the timeout, never hangs", async () => {
  const evaluate = async (expr) => (/setSymbol|setResolution/.test(expr) ? null : { symbol: "KRAKEN:BTCUSD", resolution: "15", loading: false });
  const clock = fastClock();
  const r = await switchChart({ evaluate, symbol: "KRAKEN:XRPUSD", resolution: "15", ...clock });
  assert.strictEqual(r.ready, false);
  const w = await waitReady(evaluate, "KRAKEN:XRPUSD", "15", { ...fastClock(), timeout: 500 });
  assert.strictEqual(w.ready, false);
});

test("symbols compare without case", async () => {
  const c = fakeChart({ symbol: "kraken:dotusd", resolution: "5" });
  const r = await switchChart({ evaluate: c.evaluate, symbol: "KRAKEN:DOTUSD", resolution: "5", ...fastClock() });
  assert.strictEqual(r.switched, false);
});
