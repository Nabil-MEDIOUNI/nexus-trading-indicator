// The chart, on TradingView's Lightweight Charts (web/vendor, v5.2.1, Apache-2.0), with the trader's TradingView theme and the
// Nexus drawings read from the market map (/api/map, docs/cockpit.md 0.4).
//
//   const c = NexusChart.create(element, { onStatus })
//   c.load(coin, tf)          candles from /api/candles (older ones load as you scroll back), live from the Kraken socket
//   c.setLayers({ ... })      which Nexus drawings show; c.layers is the current set
//   c.setTrade(trade | null)  a journal trade: its entry, stop and take profit, and the candle it was entered on
//   c.destroy()
// Only closed candles are drawn from the map; the forming candle comes from the socket and is never a map event.
(function (root) {
  const LWC = root.LightweightCharts;
  const MIN = 60000;
  const TF_MS = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN, "1w": 10080 * MIN, "1M": 43200 * MIN };
  const WS_TF = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "1h", "4h": "4h", "1d": "1d" };
  // The trader's TradingView chart (chartproperties, read through the MCP on 2026-09-28).
  const THEME = {
    background: "#ffffff", grid: "rgba(46, 46, 46, 0.06)", text: "#0F0F0F", crosshair: "#9C9C9C", fontSize: 12,
    up: "rgba(34, 171, 148, 1)", down: "rgba(247, 82, 95, 1)", border: "rgba(0, 0, 0, 1)", wick: "rgba(0, 0, 0, 1)",
    barSpacing: 6, topMargin: 0.1, bottomMargin: 0.08,
  };
  // The Nexus indicator's colors (engine/nexus-overlay.js SETTINGS.colors).
  const NX = { structure: "#000000", bull: "#22ab94", bear: "#f7525f", emaSlow: "#22ab94", emaFast: "#f7525f", levels: "#000000", fill: "rgba(128,128,128,0.12)",
    sessions: { Asia: "#e91e63", London: "#2157f3", NYAM: "#ff5d00", NYLunch: "#878b94", NYPM: "#ff5d00" } };
  const DEFAULT_LAYERS = { swings: true, breaks: true, ema: true, sessions: true, levels: true, equal: true, table: true, rsi: true, htf: true };
  const LAYER_KEY = "nexusLwcLayers";

  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" });
  const parts = (ms) => Object.fromEntries(berlin.formatToParts(ms).map((p) => [p.type, p.value]));
  const tickFormat = (sec, type) => {
    const p = parts(sec * 1000);
    // 0 year, 1 month, 2 day of month, 3 time, 4 time with seconds (TickMarkType)
    return type === 0 ? p.year : type === 1 ? p.month : type === 2 ? String(+p.day) : `${p.hour}:${p.minute}`;
  };
  const timeFormat = (sec) => { const p = parts(sec * 1000); return `${p.weekday} ${p.day} ${p.month} '${p.year.slice(2)}  ${p.hour}:${p.minute}`; };
  const decimals = (p) => { const a = Math.abs(p); return a >= 1000 ? 2 : a >= 10 ? 3 : a >= 1 ? 4 : a >= 0.1 ? 5 : 6; };

  // ---------------------------------------------------------------- the drawing plugin (a series primitive)
  // Items are positioned by time in ms and price; a time maps to the chart through the candles' logical index, so a line may start
  // between candles or reach past the last one.
  class Drawings {
    constructor(owner) { this.owner = owner; this.items = []; this._view = { renderer: () => ({ draw: (t) => this.draw(t) }), zOrder: () => "normal" }; }
    attached(p) { this.p = p; }
    detached() { this.p = null; }
    paneViews() { return [this._view]; }
    updateAllViews() {}
    set(items) { this.items = items; if (this.p) this.p.requestUpdate(); }
    x(t) { return this.owner.xOf(t); }
    y(p) { return this.owner.series.priceToCoordinate(p); }
    draw(target) {
      target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
        for (const it of this.items) {
          ctx.save();
          if (it.type === "box") {
            const x1 = this.x(it.t1), x2 = this.x(it.t2), y1 = this.y(it.top), y2 = this.y(it.bottom);
            if ([x1, x2, y1, y2].some((v) => v == null)) { ctx.restore(); continue; }
            ctx.fillStyle = it.fill; ctx.fillRect(x1, Math.min(y1, y2), x2 - x1, Math.abs(y2 - y1));
            if (it.border) { ctx.strokeStyle = it.border; ctx.lineWidth = 1; ctx.strokeRect(x1, Math.min(y1, y2), x2 - x1, Math.abs(y2 - y1)); }
          } else if (it.type === "line") {
            const x1 = this.x(it.t1), x2 = it.toRight ? mediaSize.width : this.x(it.t2), y1 = this.y(it.p1), y2 = this.y(it.p2);
            if ([x1, x2, y1, y2].some((v) => v == null)) { ctx.restore(); continue; }
            ctx.strokeStyle = it.color; ctx.lineWidth = it.width || 1; ctx.globalAlpha = it.alpha == null ? 1 : it.alpha;
            ctx.setLineDash(it.dash === "dashed" ? [6, 4] : it.dash === "dotted" ? [2, 3] : []);
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          } else if (it.type === "label") {
            const x = this.x(it.t), y = this.y(it.p);
            if (x == null || y == null) { ctx.restore(); continue; }
            ctx.font = `${it.size || 10}px -apple-system, "Segoe UI", sans-serif`; ctx.fillStyle = it.color; ctx.textAlign = it.align || "center";
            ctx.textBaseline = it.above ? "bottom" : "top"; ctx.fillText(it.text, x, y + (it.above ? -3 : 3));
          } else if (it.type === "band") {
            // the EMA channel fill: a polygon between two lines given as [{ t, a, b }]
            const pts = it.points.map((q) => [this.x(q.t), this.y(q.a), this.y(q.b)]).filter((q) => q.every((v) => v != null));
            if (pts.length > 1) {
              ctx.fillStyle = it.fill; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
              for (const q of pts) ctx.lineTo(q[0], q[1]);
              for (let k = pts.length - 1; k >= 0; k--) ctx.lineTo(pts[k][0], pts[k][2]);
              ctx.closePath(); ctx.fill();
            }
          }
          ctx.restore();
        }
      });
    }
  }

  // ---------------------------------------------------------------- the chart
  function create(el, opts = {}) {
    let layers = DEFAULT_LAYERS;
    try { layers = Object.assign({}, DEFAULT_LAYERS, JSON.parse(localStorage.getItem(LAYER_KEY) || "{}")); } catch (e) { /* storage blocked */ }
    const chart = LWC.createChart(el, {
      autoSize: true,
      layout: { background: { type: "solid", color: THEME.background }, textColor: THEME.text, fontSize: THEME.fontSize, attributionLogo: false, panes: { separatorColor: "#EBEBEB" } },
      grid: { vertLines: { color: THEME.grid }, horzLines: { color: THEME.grid } },
      crosshair: { mode: LWC.CrosshairMode.Normal, vertLine: { color: THEME.crosshair, style: LWC.LineStyle.Dashed, labelBackgroundColor: "#131722" }, horzLine: { color: THEME.crosshair, style: LWC.LineStyle.Dashed, labelBackgroundColor: "#131722" } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: THEME.topMargin, bottom: THEME.bottomMargin } },
      timeScale: { borderVisible: false, barSpacing: THEME.barSpacing, rightOffset: 10, timeVisible: true, secondsVisible: false, tickMarkFormatter: tickFormat },
      localization: { timeFormatter: timeFormat },
    });
    const series = chart.addSeries(LWC.CandlestickSeries, { upColor: THEME.up, downColor: THEME.down, borderUpColor: THEME.border, borderDownColor: THEME.border, wickUpColor: THEME.wick, wickDownColor: THEME.wick, priceLineVisible: true, lastValueVisible: true });
    const emaFast = chart.addSeries(LWC.LineSeries, { color: NX.emaFast, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    const emaSlow = chart.addSeries(LWC.LineSeries, { color: NX.emaSlow, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    let rsi = null;
    const state = { coin: null, tf: null, bars: [], idx: new Map(), maps: {}, trade: null, loadingOlder: false, done: false, seq: 0 };
    const self = { chart, series, get layers() { return layers; }, get bars() { return state.bars; }, get coin() { return state.coin; }, get tf() { return state.tf; }, state };
    const drawings = new Drawings(self);
    series.attachPrimitive(drawings);
    const status = (s) => opts.onStatus && opts.onStatus(s);

    // The library numbers the slots of its time axis itself (every series adds its points to it), so the slot of the first candle
    // is asked from the library, never assumed to be 0: a line series that starts before the first candle moves it (found
    // 2026-10-03: the EMA of the map started 3 candles early and every drawing sat 3 candles left of its candle).
    const base = () => { const i = chart.timeScale().timeToIndex(Math.floor(state.bars[0].time / 1000), false); return i == null ? 0 : i; };
    // time (ms) -> x coordinate, through the slot (fractions between candles, beyond the last candle too)
    self.xOf = (t) => {
      const b = state.bars; if (!b.length) return null;
      const ms = TF_MS[state.tf], o = base();
      let lo = 0, hi = b.length - 1;
      if (t <= b[0].time) return chart.timeScale().logicalToCoordinate(o + (t - b[0].time) / ms);
      if (t >= b[hi].time) return chart.timeScale().logicalToCoordinate(o + hi + (t - b[hi].time) / ms);
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m].time <= t) lo = m; else hi = m; }
      return chart.timeScale().logicalToCoordinate(o + lo + (t - b[lo].time) / (b[hi].time - b[lo].time));
    };

    // x coordinate -> time (ms), the inverse of xOf; and the candle that holds a moment (for the magnet)
    self.timeOf = (x) => {
      const b = state.bars, l0 = chart.timeScale().coordinateToLogical(x); if (!b.length || l0 == null) return null;
      const l = l0 - base(), ms = TF_MS[state.tf], i = Math.floor(l), f = l - i;
      if (i < 0) return b[0].time + l * ms;
      if (i >= b.length - 1) return b[b.length - 1].time + (l - (b.length - 1)) * ms;
      return b[i].time + f * (b[i + 1].time - b[i].time);
    };
    self.barAt = (t) => { const b = state.bars; let lo = 0, hi = b.length - 1; if (!b.length || t < b[0].time) return null; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (b[m].time <= t) lo = m; else hi = m - 1; } return b[lo]; };
    self.tfMs = () => TF_MS[state.tf];
    const toBar = (r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] || 0 });
    const lw = (b) => ({ time: Math.floor(b.time / 1000), open: b.open, high: b.high, low: b.low, close: b.close });
    async function fetchCandles(coin, tf, from, to, forming) {
      const res = await fetch(`/api/candles?coin=${coin}&tf=${tf}&from=${Math.floor(from)}&to=${Math.floor(to)}&forming=${forming ? 1 : 0}`, { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.message || d.error || `The server answered ${res.status}`);
      const bars = (d.candles || []).map(toBar);
      if (d.forming) bars.push(toBar(d.forming));
      return { bars, gone: !!d.gone };
    }
    async function fetchMap(coin, tf, from, to) {
      const res = await fetch(`/api/map?coin=${coin}&tf=${tf}&from=${Math.floor(from)}&to=${Math.floor(to)}`, { cache: "no-store" });
      return res.ok ? res.json() : { available: false, events: [], series: [] };
    }

    function setBars(bars, keepView) {
      const range = keepView ? chart.timeScale().getVisibleLogicalRange() : null, added = keepView ? bars.length - state.bars.length : 0;
      state.bars = bars; state.idx = new Map(bars.map((b, i) => [b.time, i]));
      series.applyOptions({ priceFormat: { type: "price", precision: decimals(bars.length ? bars[bars.length - 1].close : 1), minMove: Math.pow(10, -decimals(bars.length ? bars[bars.length - 1].close : 1)) } });
      series.setData(bars.map(lw));
      if (range && added > 0) chart.timeScale().setVisibleLogicalRange({ from: range.from + added, to: range.to + added });
    }

    // ---- loading
    const PAGE = 1500;
    // o.around: open centred on that moment (an old trade's entry); o.until: the chart ends there (a closed trade, no live candles)
    self.load = async (coin, tf, o = {}) => {
      const seq = ++state.seq;
      Object.assign(state, { coin, tf, maps: {}, done: false });
      chart.timeScale().applyOptions({ fixLeftEdge: false });
      status({ loading: true, text: `Loading ${coin} ${tf}…` });
      const ms = TF_MS[tf], now = Date.now();
      const end = o.until ? Math.min(now, o.until) : now, live = !o.until || o.until >= now;
      const from = o.around && end - o.around > (PAGE / 2) * ms ? o.around - (PAGE / 2) * ms : end - PAGE * ms;
      try {
        const { bars } = await fetchCandles(coin, tf, from, Math.min(end + ms, from + 4900 * ms), live);
        if (seq !== state.seq) return;
        setBars(bars, false);
        if (o.around && !live) self.scrollToTime(o.around); else chart.timeScale().scrollToRealTime();
        feed.setChart(live && WS_TF[tf] ? coin : null, WS_TF[tf] || "1m");
        feed.setWatch(live ? [coin] : []);
        status({ loading: false, text: bars.length ? "" : `No ${tf} candles for ${coin}.` });
        await loadMaps();
      } catch (err) { if (seq === state.seq) status({ loading: false, error: true, text: err.message }); }
    };
    async function loadOlder() {
      if (state.loadingOlder || state.done || !state.bars.length) return;
      state.loadingOlder = true;
      const seq = state.seq, ms = TF_MS[state.tf], first = state.bars[0].time;
      try {
        const { bars } = await fetchCandles(state.coin, state.tf, first - Math.min(PAGE, 4900) * ms, first - 1, false);
        if (seq !== state.seq) return;
        // the start of the coin's history: like TradingView, the chart stops at its oldest candle instead of scrolling into nothing
        if (!bars.length) { state.done = true; chart.timeScale().applyOptions({ fixLeftEdge: true }); return; }
        setBars(bars.filter((b) => b.time < first).concat(state.bars), true);
        await loadMaps();
      } finally { state.loadingOlder = false; }
    }
    // older candles are asked for well before the left edge is reached, so a fast drag never runs into an empty chart
    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (r && state.bars.length && r.from - base() < 300) loadOlder(); });

    // the map of the chart timeframe, and of the higher timeframes the Nexus indicator draws on it
    async function loadMaps() {
      const b = state.bars; if (!b.length) return;
      const seq = state.seq, from = b[0].time, to = b[b.length - 1].time + TF_MS[state.tf];
      const tfs = new Set([state.tf]);
      if (TF_MS[state.tf] < 60 * MIN) tfs.add("1h"); // below 1H the Nexus structure comes from 1H
      for (const p of ["4h", "1d", "1w"]) tfs.add(p); // previous-period levels
      const got = await Promise.all([...tfs].map((tf) => fetchMap(state.coin, tf, from - (tf === "1w" ? 14 : 3) * TF_MS[tf], to).then((m) => [tf, m])));
      if (seq !== state.seq) return;
      state.maps = Object.fromEntries(got);
      render();
      if (opts.onMap) opts.onMap(state.maps);
    }

    // ---- live candles
    const feed = KrakenFeed.create({
      onCandle(coin, tf, c) {
        if (coin !== state.coin || tf !== WS_TF[state.tf] || !state.bars.length) return;
        const last = state.bars[state.bars.length - 1];
        if (c.time < last.time) return;
        if (c.time === last.time) state.bars[state.bars.length - 1] = c; else { state.bars.push(c); state.idx.set(c.time, state.bars.length - 1); }
        series.update(lw(c));
        if (c.time > last.time) setTimeout(loadMaps, 3000); // a candle closed: the map may hold new events a moment later
        renderLive();
      },
      onPrice() {}, onState(s) { status({ feed: s }); }, onResume() { self.load(state.coin, state.tf); }, poll() {},
    });

    // ---- what is drawn
    const known = (tf) => (state.maps[tf] && state.maps[tf].events) || [];
    function render() {
      const items = [], b = state.bars, tf = state.tf, ms = TF_MS[tf];
      if (!b.length) { drawings.set([]); return; }
      const last = b[b.length - 1], rightEdge = last.time + 20 * ms;
      // swing structure: at 1H and up the chart's own; below 1H the 1H structure, each point on the chart candle inside the hour that
      // made it (engine/concepts.js drawnSwings, compared with TradingView's labels in tests/chart-swings.test.js)
      if (layers.swings) {
        const own = known(tf), labeled = NexusConcepts.drawnSwings(tf, own, known("1h"), b);
        for (let k = 1; k < labeled.length; k++) items.push({ type: "line", t1: labeled[k - 1].t, p1: labeled[k - 1].y, t2: labeled[k].t, p2: labeled[k].y, color: NX.structure, width: 1 });
        for (const e of labeled) items.push({ type: "label", t: e.t, p: e.y, text: e.text, color: NX.structure, above: e.isHigh, size: 10 });
        if (ms < 60 * MIN) {
          const dashed = own.filter((e) => e.kind === "swing");
          for (let k = 1; k < dashed.length; k++) items.push({ type: "line", t1: dashed[k - 1].drawnAt, p1: dashed[k - 1].price, t2: dashed[k].drawnAt, p2: dashed[k].price, color: NX.structure, width: 1, dash: "dashed", alpha: 0.65 });
        }
      }
      // CHoCH / BOS: the latest two, and back to the latest CHoCH (the indicator's kept list)
      if (layers.breaks) {
        const br = known(tf).filter((e) => e.kind === "choch" || e.kind === "bos");
        let keep = 2; for (let k = br.length - 1; k >= 0; k--) if (br[k].kind === "choch") { keep = Math.max(2, br.length - k); break; }
        for (const e of br.slice(-keep)) {
          const col = e.dir === 1 ? NX.bull : NX.bear;
          items.push({ type: "line", t1: e.pivotAt, p1: e.level, t2: e.drawnAt, p2: e.level, color: col, width: 1 });
          items.push({ type: "label", t: (e.pivotAt + e.drawnAt) / 2, p: e.level, text: e.kind === "choch" ? "ChoCH" : "BOS", color: col, above: e.dir === 1, size: 10 });
        }
      }
      // equal highs and lows: the latest of each
      if (layers.equal) for (const kind of ["eqh", "eql"]) {
        const e = known(tf).filter((x) => x.kind === kind).pop();
        if (e) { items.push({ type: "line", t1: e.t1, p1: e.level1, t2: e.t2, p2: e.level2, color: NX.levels, dash: "dotted" }); items.push({ type: "label", t: (e.t1 + e.t2) / 2, p: kind === "eqh" ? Math.max(e.level1, e.level2) : Math.min(e.level1, e.level2), text: kind.toUpperCase(), color: NX.levels, above: kind === "eqh", size: 9 }); }
      }
      // previous-period levels: previous 4H (charts up to 1H), Daily (up to 4H), Weekly (Daily and up)
      if (layers.levels) {
        const one = (ptf, top, bottom) => {
          const lastClosed = known(ptf).filter((e) => e.kind === "period" && e.knownAt <= last.time + ms).pop();
          if (!lastClosed) return;
          const from = Math.max(b[0].time, lastClosed.drawnAt);
          items.push({ type: "line", t1: from, p1: lastClosed.high, t2: rightEdge, p2: lastClosed.high, color: NX.levels }, { type: "label", t: rightEdge, p: lastClosed.high, text: top, color: NX.levels, above: true, size: 10 });
          items.push({ type: "line", t1: from, p1: lastClosed.low, t2: rightEdge, p2: lastClosed.low, color: NX.levels }, { type: "label", t: rightEdge, p: lastClosed.low, text: bottom, color: NX.levels, above: false, size: 10 });
        };
        if (ms <= 60 * MIN) one("4h", "P4HH", "P4HL");
        if (ms <= 240 * MIN) one("1d", "PDH", "PDL");
        if (ms >= 1440 * MIN) one("1w", "PWH", "PWL");
      }
      // sessions (charts up to 30 minutes): the ended sessions from the map, the running one from the candles (live, not an event)
      if (layers.sessions && ms <= 30 * MIN) {
        for (const e of known(tf).filter((x) => x.kind === "session")) {
          const col = NX.sessions[e.key] || "#878b94";
          items.push({ type: "box", t1: e.drawnAt, t2: e.end, top: e.high, bottom: e.low, fill: hexA(col, 0.07), border: hexA(col, 0.5) });
        }
      }
      // EMA channel and its fill
      // only points that have a candle: the axis of the chart is its candles, nothing else may add slots to it
      const ser = ((state.maps[tf] && state.maps[tf].series) || []).filter((x) => state.idx.has(x.t));
      if (layers.ema && ser.length) {
        emaFast.setData(ser.map((x) => ({ time: Math.floor(x.t / 1000), value: x.fast })));
        emaSlow.setData(ser.map((x) => ({ time: Math.floor(x.t / 1000), value: x.slow })));
        items.unshift({ type: "band", points: ser.map((x) => ({ t: x.t, a: x.fast, b: x.slow })), fill: NX.fill });
      } else { emaFast.setData([]); emaSlow.setData([]); }
      if (layers.rsi && ser.length) {
        if (!rsi) {
          rsi = chart.addSeries(LWC.LineSeries, { color: "#7E57C2", lineWidth: 1, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, priceFormat: { type: "price", precision: 2, minMove: 0.01 } }, 1);
          for (const [v, c] of [[70, "#787B86"], [50, "#787B86"], [30, "#787B86"]]) rsi.createPriceLine({ price: v, color: c, lineWidth: 1, lineStyle: LWC.LineStyle.Dashed, axisLabelVisible: false });
          const panes = chart.panes(); if (panes[1]) panes[1].setHeight(Math.round(el.clientHeight * 0.22));
        }
        rsi.setData(ser.filter((x) => x.rsi != null).map((x) => ({ time: Math.floor(x.t / 1000), value: x.rsi })));
      } else if (rsi) { chart.removeSeries(rsi); rsi = null; }
      // a journal trade: entry, stop and take profit from its candle to the right edge
      if (state.trade) {
        const tr = state.trade;
        for (const [p, col, name] of [[tr.entry, "#131722", "Entry"], [tr.stop, NX.bear, "Stop"], [tr.target, NX.bull, "Target"]]) {
          items.push({ type: "line", t1: tr.time, p1: p, t2: rightEdge, p2: p, color: col, width: 2 });
          items.push({ type: "label", t: tr.time, p, text: name, color: col, above: true, size: 10, align: "left" });
        }
        const col = tr.dir === 1 ? NX.bull : NX.bear;
        items.push({ type: "box", t1: tr.time, t2: rightEdge, top: Math.max(tr.entry, tr.target), bottom: Math.min(tr.entry, tr.target), fill: hexA(col, 0.08) });
        items.push({ type: "box", t1: tr.time, t2: rightEdge, top: Math.max(tr.entry, tr.stop), bottom: Math.min(tr.entry, tr.stop), fill: hexA(NX.bear, 0.08) });
      }
      state.baseItems = items;
      renderLive();
      if (opts.onRender) opts.onRender();
    }
    // the running session box, recomputed as candles arrive
    function renderLive() {
      const items = (state.baseItems || []).slice(), b = state.bars, ms = TF_MS[state.tf];
      if (layers.sessions && ms <= 30 * MIN && b.length) {
        const endKnown = new Set(known(state.tf).filter((x) => x.kind === "session").map((x) => x.key + "|" + x.drawnAt));
        for (const s of NexusOverlay.SETTINGS.sessions) {
          if (!NexusOverlay.inSession(b[b.length - 1].time, s)) continue;
          let k = b.length - 1; while (k > 0 && NexusOverlay.inSession(b[k - 1].time, s)) k--;
          if (endKnown.has(s.key + "|" + b[k].time)) continue;
          let top = -Infinity, bottom = Infinity; for (let i = k; i < b.length; i++) { top = Math.max(top, b[i].high); bottom = Math.min(bottom, b[i].low); }
          const col = NX.sessions[s.key] || "#878b94";
          items.push({ type: "box", t1: b[k].time, t2: b[b.length - 1].time + ms, top, bottom, fill: hexA(col, 0.07), border: hexA(col, 0.5) });
        }
      }
      drawings.set(items);
    }
    const hexA = (hex, a) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex); return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : hex; };

    self.setLayers = (next) => { layers = Object.assign({}, layers, next); try { localStorage.setItem(LAYER_KEY, JSON.stringify(layers)); } catch (e) { /* storage blocked */ } render(); };
    self.setTrade = (tr) => { state.trade = tr; render(); };
    self.fit = () => chart.timeScale().fitContent();
    self.reset = () => { chart.timeScale().resetTimeScale(); chart.priceScale("right").applyOptions({ autoScale: true }); chart.timeScale().scrollToRealTime(); };
    // the candle that holds a moment, in the middle of the view
    self.scrollToTime = (t) => {
      const b = state.bars; if (!b.length) return;
      let i = 0; while (i < b.length - 1 && b[i + 1].time <= t) i++;
      const r = chart.timeScale().getVisibleLogicalRange(), w = r ? r.to - r.from : 120, o = base();
      chart.timeScale().setVisibleLogicalRange({ from: o + i - w / 2, to: o + i + w / 2 });
    };
    self.stop = () => { state.seq++; feed.setChart(null, "1m"); feed.setWatch([]); };
    self.destroy = () => { feed.setChart(null, "1m"); feed.setWatch([]); chart.remove(); };
    self.render = render;
    return self;
  }

  root.NexusChart = { create, THEME, TF_MS };
})(typeof window !== "undefined" ? window : globalThis);
