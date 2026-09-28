// Switching the TradingView chart to a symbol and timeframe, and knowing the moment it is ready.
//
// The TradingView MCP's setSymbol / setTimeframe wait with waitForChartReady(expectedSymbol): it requires the chart legend text to CONTAIN
// the symbol it was given ("KRAKEN:DOTUSD"), but the legend shows a name ("Polkadot / U.S. Dollar"), so it never matches and always waits
// its full 10 second timeout. Every switch cost 10 to 12 seconds. This module asks the chart itself instead: the chart's own symbol() and
// resolution() report the change within a fraction of a second, and a spinner check plus three quiet polls say the data has arrived.
//
//   switchChart({ evaluate, symbol, resolution, sleep, now }) -> { switched, symbolChanged, resolutionChanged, ready, waitedMs }
// evaluate(expression) runs JavaScript in the TradingView page (the MCP's connection.evaluate). sleep and now are injected for tests.

const CHART = "window.TradingViewApi._activeChartWidgetWV.value()";
const sameSymbol = (a, b) => String(a || "").toUpperCase() === String(b || "").toUpperCase();
const STATE = `(function(){var c=${CHART};var sp=document.querySelector('[class*="loader"]')||document.querySelector('[class*="loading"]')||document.querySelector('[data-name="loading"]');return{symbol:c.symbol(),resolution:String(c.resolution()),loading:!!(sp&&sp.offsetParent!==null)};})()`;

async function readState(evaluate) {
  const s = await evaluate(STATE);
  return s && typeof s === "object" ? s : { symbol: "unknown", resolution: "unknown", loading: false };
}

// Wait until the chart reports the wanted symbol and resolution, is not loading, and has said so 3 polls in a row.
async function waitReady(evaluate, symbol, resolution, o = {}) {
  const sleep = o.sleep || ((ms) => new Promise((r) => setTimeout(r, ms))), now = o.now || Date.now, timeout = o.timeout || 8000, step = o.step || 60;
  const t0 = now();
  let quiet = 0;
  while (now() - t0 < timeout) {
    const s = await readState(evaluate);
    const right = (!symbol || sameSymbol(s.symbol, symbol)) && (!resolution || s.resolution === String(resolution)) && !s.loading;
    quiet = right ? quiet + 1 : 0;
    if (quiet >= 3) return { ready: true, waitedMs: now() - t0 };
    await sleep(step);
  }
  return { ready: false, waitedMs: now() - t0 };
}

async function switchChart({ evaluate, symbol, resolution, sleep, now }) {
  const before = await readState(evaluate);
  const symbolChanged = !!symbol && !sameSymbol(before.symbol, symbol);
  const resolutionChanged = !!resolution && before.resolution !== String(resolution);
  if (!symbolChanged && !resolutionChanged) return { switched: false, symbolChanged, resolutionChanged, ready: true, waitedMs: 0, before };
  if (symbolChanged) await evaluate(`${CHART}.setSymbol(${JSON.stringify(symbol)}, {})`);
  if (resolutionChanged) await evaluate(`${CHART}.setResolution(${JSON.stringify(String(resolution))}, {})`);
  const w = await waitReady(evaluate, symbol || before.symbol, resolution || before.resolution, { sleep, now });
  return { switched: true, symbolChanged, resolutionChanged, ready: w.ready, waitedMs: w.waitedMs, before };
}

module.exports = { switchChart, waitReady, readState, sameSymbol, STATE, CHART };
