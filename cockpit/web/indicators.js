// The indicators of the chart, in one place. Two indicators (the trader, 2026-10-03): NEXUS, which holds every module (market
// structure, CHoCH / BOS, EMA channel, sessions and levels, equal highs and lows, the table, FVG, Liquidity Swings, S/R channels and
// the RSI pane), and Volume. Each module has its own Show switch and its own inputs, one page each in the settings; the trader's
// TradingView settings are the defaults. Kept on this computer (localStorage), like TradingView keeps a chart's indicators.
//
//   Indicators.DEFS[key]          { name, short, inputs: [{ id, label, type: int|float|bool|select|color, def, min, max, step, options, group }] }
//   Indicators.added()            the keys on the chart, in order ("nexus", "volume")
//   Indicators.values(key)        the inputs, defaults filled in; a module key ("fvg", "liquidity", "srchannel", "rsi") gives that
//                                 module's own inputs, without their prefix
//   Indicators.shows(module)      whether a Nexus module is switched on
//   Indicators.set(key, values) / reset(key) / add(key) / remove(key) / move(key, before) / onChange(fn)
const Indicators = (function () {
  const KEY = "nexusIndicators";
  const show = (id, group, def = true) => ({ id, label: "Show", type: "bool", def, group, show: true });
  const NEXUS_PARTS = [["swings", "Market structure (swings)"], ["breaks", "CHoCH / BOS"], ["ema", "EMA channel"], ["sessions", "Sessions"], ["levels", "Previous-period levels"], ["equal", "Equal highs / lows"], ["table", "Market direction table"]];
  // the modules that were indicators of their own until 2026-10-03, and the prefix of their inputs inside Nexus
  const MODULES = { fvg: "fvg_", liquidity: "liq_", srchannel: "sr_", rsi: "rsi_" };
  const DEFS = {
    nexus: {
      name: "Nexus Trading Indicator", short: "NEXUS",
      inputs: [
        show("swings", "Market structure"),
        { id: "swingLen", label: "Swing pivot length (1H and up)", type: "int", def: 10, min: 1, max: 50, group: "Market structure" },
        { id: "lowerLen", label: "Swing pivot length (below 1H)", type: "int", def: 10, min: 1, max: 50, group: "Market structure" },
        show("breaks", "CHoCH / BOS"),
        { id: "cbLength", label: "Structure break sensitivity", type: "int", def: 1, min: 1, max: 20, group: "CHoCH / BOS" },
        { id: "cbMax", label: "Max CHoCH / BOS shown", type: "int", def: 2, min: 1, max: 20, group: "CHoCH / BOS" },
        show("ema", "EMA channel"),
        { id: "emaFast", label: "EMA fast", type: "int", def: 8, min: 1, max: 500, group: "EMA channel" },
        { id: "emaSlow", label: "EMA slow", type: "int", def: 14, min: 1, max: 500, group: "EMA channel" },
        { id: "sessions", label: "Session boxes and their high and low", type: "bool", def: true, group: "Sessions and levels" },
        { id: "levels", label: "Previous 4H, Daily and Weekly high and low", type: "bool", def: true, group: "Sessions and levels" },
        show("equal", "Equal highs / lows"),
        { id: "eqThreshold", label: "Threshold (ATR)", type: "float", def: 0.1, min: 0.01, max: 1, step: 0.01, group: "Equal highs / lows" },
        show("table", "Market direction table"),
        show("fvg", "Fair value gaps", false), // off by default with the three below (the trader, 2026-12-23: "have these disabled by default for our entire platform")
        { id: "fvg_strongMult", label: "Strong candle: body at least x the average", type: "float", def: 1.3, min: 1, max: 5, step: 0.1, group: "Fair value gaps" },
        { id: "fvg_lookback", label: "Average body over candles", type: "int", def: 20, min: 5, max: 200, group: "Fair value gaps" },
        { id: "fvg_minGapPct", label: "Minimum gap (% of price)", type: "float", def: 0.1, min: 0, max: 5, step: 0.01, group: "Fair value gaps" },
        { id: "fvg_chartTf", label: "The chart's timeframe", type: "bool", def: true, group: "Fair value gaps" },
        { id: "fvg_lowTf", label: "The chart's timeframe also on 1m and 5m", type: "bool", def: false, group: "Fair value gaps" },
        { id: "fvg_m15", label: "15m on 1m and 5m", type: "bool", def: true, group: "Fair value gaps" },
        { id: "fvg_h1", label: "1H on lower timeframes", type: "bool", def: true, group: "Fair value gaps" },
        { id: "fvg_h4", label: "4H on lower timeframes", type: "bool", def: true, group: "Fair value gaps" },
        { id: "fvg_d", label: "Daily on lower timeframes", type: "bool", def: true, group: "Fair value gaps" }, // on since (the trader, 2026-10-10: "i think they are important")
        { id: "fvg_w", label: "Weekly on the Daily chart", type: "bool", def: true, group: "Fair value gaps" },
        { id: "fvg_forming", label: "The forming gap (faded)", type: "bool", def: true, group: "Fair value gaps" },
        { id: "fvg_maxPerSide", label: "Nearest gaps per side, chart timeframe", type: "int", def: 1, min: 1, max: 30, group: "Fair value gaps" },
        { id: "fvg_htfPerSide", label: "Nearest gaps per side, higher timeframes", type: "int", def: 1, min: 1, max: 30, group: "Fair value gaps" },
        { id: "fvg_fresh", label: "Only gaps price has not come back into", type: "bool", def: true, group: "Fair value gaps" },
        { id: "fvg_minAtr", label: "Minimum gap height (x ATR 14, 0 = off)", type: "float", def: 0.25, min: 0, max: 5, step: 0.05, group: "Fair value gaps" },
        show("liquidity", "Liquidity Swings", false),
        { id: "liq_length", label: "Pivot lookback", type: "int", def: 14, min: 1, max: 100, group: "Liquidity Swings" },
        { id: "liq_area", label: "Swing area", type: "select", def: "Wick Extremity", options: ["Wick Extremity", "Full Range"], group: "Liquidity Swings" },
        { id: "liq_filter", label: "Filter areas by", type: "select", def: "Count", options: ["Count", "Volume"], group: "Liquidity Swings" },
        { id: "liq_filterValue", label: "Filter value", type: "float", def: 0, min: 0, max: 1e12, step: 1, group: "Liquidity Swings" },
        { id: "liq_showTop", label: "Swing high", type: "bool", def: true, group: "Liquidity Swings" },
        { id: "liq_top", label: "Swing high color", type: "color", def: "#f7525f", group: "Liquidity Swings" },
        { id: "liq_showBtm", label: "Swing low", type: "bool", def: true, group: "Liquidity Swings" },
        { id: "liq_btm", label: "Swing low color", type: "color", def: "#22ab94", group: "Liquidity Swings" },
        { id: "liq_htf", label: "Higher timeframes on lower charts (15m, 1H, 4H)", type: "bool", def: true, group: "Liquidity Swings" },
        show("srchannel", "S/R channels", false), // off by default (the trader, 2026-11-06: "make a SNR channel disabled by default in charts"), the trader switches it on
        { id: "sr_prd", label: "Pivot period", type: "int", def: 10, min: 4, max: 30, group: "S/R channels" },
        { id: "sr_source", label: "Source", type: "select", def: "High/Low", options: ["High/Low", "Close/Open"], group: "S/R channels" },
        { id: "sr_channelW", label: "Maximum channel width %", type: "int", def: 5, min: 1, max: 8, group: "S/R channels" },
        { id: "sr_minStrength", label: "Minimum strength", type: "int", def: 1, min: 1, max: 20, group: "S/R channels" },
        { id: "sr_maxNum", label: "Maximum number of S/R", type: "int", def: 6, min: 1, max: 10, group: "S/R channels" },
        { id: "sr_loopback", label: "Loopback period", type: "int", def: 290, min: 100, max: 400, group: "S/R channels" },
        { id: "sr_htf", label: "Higher timeframes on lower charts (15m, 1H, 4H)", type: "bool", def: true, group: "S/R channels" },
        show("rsi", "RSI pane", false), // off by default (the trader, 2026-11-12: "have rsi hidden by default on the chart page"), switched on in the Nexus settings
        { id: "rsi_length", label: "RSI length", type: "int", def: 14, min: 1, max: 200, group: "RSI pane" },
        { id: "rsi_maLength", label: "RSI-based MA length", type: "int", def: 14, min: 1, max: 200, group: "RSI pane" },
        { id: "rsi_showMa", label: "RSI-based MA", type: "bool", def: true, group: "RSI pane" },
        { id: "rsi_color", label: "RSI line", type: "color", def: "#7e57c2", group: "RSI pane" },
        { id: "rsi_divergence", label: "Calculate divergence (regular, like TradingView)", type: "bool", def: false, group: "RSI pane" },
      ],
    },
    volume: {
      name: "Volume", short: "Vol",
      inputs: [
        { id: "up", label: "Growing", type: "color", def: "#26a69a", group: "Style" },
        { id: "down", label: "Falling", type: "color", def: "#ef5350", group: "Style" },
      ],
    },
  };
  const START = ["nexus", "volume"];
  let st = { added: START.slice(), values: {}, v: 10 };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s && Array.isArray(s.added)) {
      st = { added: s.added.filter((k) => DEFS[k]), values: s.values || {}, v: 10 };
      if (!s.v || s.v < 2) {
        // until 2026-10-03 FVG, Liquidity Swings, S/R channels and RSI were indicators of their own: their values move into Nexus
        const nx = (st.values.nexus = st.values.nexus || {});
        for (const [k, pre] of Object.entries(MODULES)) {
          for (const [id, v] of Object.entries((s.values || {})[k] || {})) nx[pre + id] = v;
          if (!s.added.includes(k)) nx[k] = false; // removed from the chart before: the module stays off
          delete st.values[k];
        }
        for (const k of START) if (!st.added.includes(k)) st.added.push(k);
      }
      // 2026-10-04: S/R channels on, once, also where an earlier setting hid them; the trader can still switch them off
      // 2026-11-06: S/R channels off, once, also where the setting of 2026-10-04 switched them on; the trader can switch them on
      if (!s.v || s.v < 4) { const nx = (st.values.nexus = st.values.nexus || {}); nx.srchannel = false; }
      // 2026-11-12: the RSI pane off, once, also where it was on before. The trader can switch it on again
      if (!s.v || s.v < 5) { const nx = (st.values.nexus = st.values.nexus || {}); nx.rsi = false; }
      // 2026-11-15: fair value gaps hidden, once, also where they were shown before (the trader can show them again). The
      // wickless candles are gone from the platform, their setting with them
      if (!s.v || s.v < 6) { const nx = (st.values.nexus = st.values.nexus || {}); nx.fvg = false; delete nx.wickless; }
      // 2026-11-16: Volume off, once, also where it was on before (the trader: "I don't want to use volume anymore"). The
      // trader can add it again
      if (!s.v || s.v < 7) st.added = st.added.filter((k) => k !== "volume");
      // the trader brought Volume back: on again, once, also where the step above took it off. The trader can remove it
      if (!s.v || s.v < 8) { if (!st.added.includes("volume")) st.added.push("volume"); }
      // the fair value gaps on again, once, also where an earlier step hid them (the trader: "keep FVG enabled always")
      if (!s.v || s.v < 9) { const nx = (st.values.nexus = st.values.nexus || {}); nx.fvg = true; }
      // 2026-12-23: the fair value gaps, the liquidity swings, the S/R channels and the RSI off, once, also where they were on
      // before. The trader can switch each on again
      if (!s.v || s.v < 10) Object.assign((st.values.nexus = st.values.nexus || {}), { fvg: false, liquidity: false, srchannel: false, rsi: false });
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
  function own(key) {
    const d = DEFS[key], mine = st.values[key] || {}, out = {};
    for (const inp of d.inputs) out[inp.id] = inp.id in mine ? clean(inp, mine[inp.id]) : inp.def;
    return out;
  }
  function values(key) {
    if (DEFS[key]) return own(key);
    const pre = MODULES[key]; if (!pre) return {};
    const nx = own("nexus"), out = {};
    for (const [id, v] of Object.entries(nx)) if (id.startsWith(pre)) out[id.slice(pre.length)] = v;
    return out;
  }
  return {
    DEFS, NEXUS_PARTS, MODULES,
    added: () => st.added.slice(),
    has: (key) => (DEFS[key] ? st.added.includes(key) : MODULES[key] ? st.added.includes("nexus") : false),
    shows: (module) => own("nexus")[module] !== false,
    values,
    set(key, v) { const d = DEFS[key], out = {}; for (const inp of d.inputs) if (inp.id in v) out[inp.id] = clean(inp, v[inp.id]); st.values[key] = Object.assign({}, st.values[key], out); save(); },
    reset(key) { delete st.values[key]; save(); },
    add(key) { if (DEFS[key] && !st.added.includes(key)) { st.added.push(key); save(); } },
    remove(key) { st.added = st.added.filter((k) => k !== key); save(); },
    move(key, before) { const a = st.added.filter((k) => k !== key), i = before == null ? a.length : a.indexOf(before); a.splice(i < 0 ? a.length : i, 0, key); st.added = a; save(); }, // the legend order
    onChange(fn) { subs.push(fn); },
  };
})();
