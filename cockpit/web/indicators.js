// The indicators of the chart, in one place: what each one is, its inputs (the trader's TradingView settings are the defaults),
// which ones are on the chart, which are hidden, and the values the trader set. The legend, the Indicators menu, the settings
// dialog and the chart read from here. Kept on this computer (localStorage), like TradingView keeps a chart's indicators.
//
//   Indicators.DEFS[key]            { name, short, inputs: [{ id, label, type: int|float|bool|select|color, def, min, max, step, options, group }] }
//   Indicators.added()              the keys on the chart, in order
//   Indicators.values(key)          the inputs, defaults filled in
//   Indicators.set(key, values)     save new inputs; Indicators.reset(key) back to the defaults
//   Indicators.add(key) / remove(key)
//   Indicators.onChange(fn)         called after any change
const Indicators = (function () {
  const KEY = "nexusIndicators";
  const NEXUS_PARTS = [["swings", "Market structure (swings)"], ["breaks", "CHoCH / BOS"], ["ema", "EMA channel"], ["sessions", "Sessions"], ["levels", "Previous-period levels"], ["equal", "Equal highs / lows"], ["table", "Market direction table"]];
  const DEFS = {
    nexus: {
      name: "Nexus Trading Indicator", short: "NEXUS",
      inputs: [
        { id: "swingLen", label: "Swing pivot length (1H and up)", type: "int", def: 10, min: 1, max: 50, group: "Market structure" },
        { id: "lowerLen", label: "Swing pivot length (below 1H)", type: "int", def: 10, min: 1, max: 50, group: "Market structure" },
        { id: "cbLength", label: "Structure break sensitivity", type: "int", def: 1, min: 1, max: 20, group: "CHoCH / BOS" },
        { id: "cbMax", label: "Max CHoCH / BOS shown", type: "int", def: 2, min: 1, max: 20, group: "CHoCH / BOS" },
        { id: "emaFast", label: "EMA fast", type: "int", def: 8, min: 1, max: 500, group: "EMA channel" },
        { id: "emaSlow", label: "EMA slow", type: "int", def: 14, min: 1, max: 500, group: "EMA channel" },
        { id: "eqThreshold", label: "Equal highs / lows threshold (ATR)", type: "float", def: 0.1, min: 0.01, max: 1, step: 0.01, group: "Equal highs / lows" },
        ...NEXUS_PARTS.map(([id, label]) => ({ id, label, type: "bool", def: true, group: "Show" })),
      ],
    },
    volume: {
      name: "Volume", short: "Vol",
      inputs: [
        { id: "up", label: "Growing", type: "color", def: "#26a69a", group: "Style" },
        { id: "down", label: "Falling", type: "color", def: "#ef5350", group: "Style" },
      ],
    },
    liquidity: {
      name: "Liquidity Swings [LuxAlgo]", short: "Liquidity Swings [LuxAlgo]",
      inputs: [
        { id: "length", label: "Pivot lookback", type: "int", def: 14, min: 1, max: 100, group: "Inputs" },
        { id: "area", label: "Swing area", type: "select", def: "Wick Extremity", options: ["Wick Extremity", "Full Range"], group: "Inputs" },
        { id: "filter", label: "Filter areas by", type: "select", def: "Count", options: ["Count", "Volume"], group: "Inputs" },
        { id: "filterValue", label: "Filter value", type: "float", def: 0, min: 0, max: 1e12, step: 1, group: "Inputs" },
        { id: "showTop", label: "Swing high", type: "bool", def: true, group: "Style" },
        { id: "top", label: "Swing high color", type: "color", def: "#f7525f", group: "Style" },
        { id: "showBtm", label: "Swing low", type: "bool", def: true, group: "Style" },
        { id: "btm", label: "Swing low color", type: "color", def: "#22ab94", group: "Style" },
      ],
    },
    srchannel: {
      name: "Support Resistance Channels", short: "SRchannel",
      inputs: [
        { id: "prd", label: "Pivot period", type: "int", def: 10, min: 4, max: 30, group: "Inputs" },
        { id: "source", label: "Source", type: "select", def: "High/Low", options: ["High/Low", "Close/Open"], group: "Inputs" },
        { id: "channelW", label: "Maximum channel width %", type: "int", def: 5, min: 1, max: 8, group: "Inputs" },
        { id: "minStrength", label: "Minimum strength", type: "int", def: 1, min: 1, max: 20, group: "Inputs" },
        { id: "maxNum", label: "Maximum number of S/R", type: "int", def: 6, min: 1, max: 10, group: "Inputs" },
        { id: "loopback", label: "Loopback period", type: "int", def: 290, min: 100, max: 400, group: "Inputs" },
      ],
    },
    fvg: {
      name: "Fair Value Gaps", short: "FVG",
      inputs: [
        { id: "strongMult", label: "Strong candle: body at least x the average", type: "float", def: 1.3, min: 1, max: 5, step: 0.1, group: "Definition (the trader's, D19)" },
        { id: "lookback", label: "Average body over candles", type: "int", def: 20, min: 5, max: 200, group: "Definition (the trader's, D19)" },
        { id: "minGapPct", label: "Minimum gap (% of price)", type: "float", def: 0.1, min: 0, max: 5, step: 0.01, group: "Definition (the trader's, D19)" },
        { id: "chartTf", label: "The chart's timeframe", type: "bool", def: true, group: "Show" },
        { id: "h1", label: "1H on lower timeframes", type: "bool", def: true, group: "Show" },
        { id: "h4", label: "4H on lower timeframes", type: "bool", def: true, group: "Show" },
        { id: "d", label: "Daily on lower timeframes", type: "bool", def: false, group: "Show" },
        { id: "w", label: "Weekly on the Daily chart", type: "bool", def: false, group: "Show" },
        { id: "forming", label: "The forming gap (faded, D11)", type: "bool", def: true, group: "Show" },
        { id: "maxPerSide", label: "Nearest gaps per side, chart timeframe", type: "int", def: 3, min: 1, max: 30, group: "Show" },
        { id: "htfPerSide", label: "Nearest gaps per side, higher timeframes", type: "int", def: 2, min: 1, max: 30, group: "Show" },
      ],
    },
    rsi: {
      name: "Relative Strength Index", short: "RSI",
      inputs: [
        { id: "length", label: "RSI length", type: "int", def: 14, min: 1, max: 200, group: "Inputs" },
        { id: "maLength", label: "RSI-based MA length", type: "int", def: 14, min: 1, max: 200, group: "Inputs" },
        { id: "divergence", label: "Calculate divergence (regular, like TradingView)", type: "bool", def: false, group: "Inputs" },
        { id: "showMa", label: "RSI-based MA", type: "bool", def: true, group: "Style" },
        { id: "color", label: "RSI line", type: "color", def: "#7e57c2", group: "Style" },
      ],
    },
  };
  // on a new chart: the trader's TradingView chart (Nexus, Volume, Liquidity Swings, SRchannel hidden) plus the RSI pane
  const START = ["nexus", "volume", "liquidity", "srchannel", "fvg", "rsi"];
  let st = { added: START.slice(), values: {}, known: Object.keys(DEFS) };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s && Array.isArray(s.added)) {
      st = { added: s.added.filter((k) => DEFS[k]), values: s.values || {}, known: s.known || ["nexus", "volume", "liquidity", "srchannel", "rsi"] };
      // an indicator new to the Cockpit (FVG, 2026-10-03) joins the chart once, after which the trader decides
      for (const k of START) if (!st.known.includes(k) && !st.added.includes(k)) st.added.splice(Math.max(0, st.added.indexOf("rsi")), 0, k);
      st.known = Object.keys(DEFS);
    }
  } catch (e) { /* storage blocked */ }
  const subs = [];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage blocked */ } subs.forEach((f) => f()); };
  const clean = (inp, v) => {
    if (inp.type === "int" || inp.type === "float") { let n = Number(v); if (!Number.isFinite(n)) return inp.def; if (inp.type === "int") n = Math.round(n); return Math.min(inp.max, Math.max(inp.min, n)); }
    if (inp.type === "bool") return !!v;
    if (inp.type === "select") return inp.options.includes(v) ? v : inp.def;
    if (inp.type === "color") return /^#[0-9a-f]{6}$/i.test(v) ? v : inp.def;
    return v;
  };
  function values(key) {
    const d = DEFS[key], mine = st.values[key] || {}, out = {};
    for (const inp of d.inputs) out[inp.id] = inp.id in mine ? clean(inp, mine[inp.id]) : inp.def;
    return out;
  }
  return {
    DEFS, NEXUS_PARTS,
    added: () => st.added.slice(),
    has: (key) => st.added.includes(key),
    values,
    set(key, v) { const d = DEFS[key], out = {}; for (const inp of d.inputs) if (inp.id in v) out[inp.id] = clean(inp, v[inp.id]); st.values[key] = Object.assign({}, st.values[key], out); save(); },
    reset(key) { delete st.values[key]; save(); },
    add(key) { if (DEFS[key] && !st.added.includes(key)) { st.added.push(key); save(); } },
    remove(key) { st.added = st.added.filter((k) => k !== key); save(); },
    move(key, before) { const a = st.added.filter((k) => k !== key), i = before == null ? a.length : a.indexOf(before); a.splice(i < 0 ? a.length : i, 0, key); st.added = a; save(); }, // the legend order
    onChange(fn) { subs.push(fn); },
  };
})();
