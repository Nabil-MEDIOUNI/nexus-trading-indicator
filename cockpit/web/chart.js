// Candle chart for a trade. Two canvases: the base (candles, levels, axes) is redrawn only when the data or the view changes,
// the overlay (crosshair) follows the mouse. Everything is positioned by timestamp, never by array index.
// The view is adjustable like TradingView: drag the price axis up to stretch the candles, down to squeeze them; drag the time axis
// left to stretch, right to squeeze; drag inside the plot to pan both ways, wheel to zoom time, ctrl or shift + wheel to zoom price,
// double click to reset. Labels are small on purpose, like the indicator's tiny text, so they never hide the candles.

const CH = {
  ink: "#0f0f0f", ink2: "#5b6270", ink3: "#8a91a0", grid: "rgba(46,46,46,0.06)", tint: "rgba(21,24,31,0.03)", after: "rgba(15,95,168,0.05)",
  posTarget: "rgba(8,153,129,0.2)", posStop: "rgba(242,54,69,0.2)", posEntry: "#787b86", posTargetHit: "rgba(8,153,129,0.3)", posStopHit: "rgba(242,54,69,0.25)",
  up: "#22ab94", down: "#f7525f", wick: "#000000", border: "#000000", crossBg: "#131722", bg: "#ffffff", win: "#1b7f4b", loss: "#b3372f", accent: "#0f5fa8",
  emaFast: "#f7525f", emaSlow: "#22ab94", struct: "#000000", bull: "#22ab94", bear: "#f7525f",
  family: "'Geist', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  mono: "'Geist Mono', ui-monospace, 'Cascadia Mono', Consolas, monospace",
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const BFMT = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" });
const bpCache = new Map();
function bp(t) {
  let v = bpCache.get(t);
  if (!v) {
    const p = {}; for (const x of BFMT.formatToParts(new Date(t))) p[x.type] = x.value;
    v = { h: +p.hour, m: +p.minute, day: `${p.year}-${p.month}-${p.day}`, d: +p.day, mon: +p.month, wd: p.weekday };
    if (bpCache.size > 5000) bpCache.clear();
    bpCache.set(t, v);
  }
  return v;
}
const hm2 = (v) => String(v.h).padStart(2, "0") + ":" + String(v.m).padStart(2, "0");
const dayLabel = (v) => `${v.d} ${MONTHS[v.mon - 1]}`;

function findBarIdxByTime(bars, time) {
  if (time == null || !bars.length || time < bars[0].time) return -1;
  let lo = 0, hi = bars.length - 1, ans = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (bars[mid].time <= time) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}

function niceStep(range, n) {
  const raw = range / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
}
const decimalsFor = (step) => Math.min(8, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)));
const LAY = { L: 8, R: 72, T: 26, B: 28 };
const FS = { axis: 11, label: 11, tiny: 9, table: 9 }; // font sizes in px: axis, trade labels, indicator labels (size.tiny), the table
// The Nexus indicator on the chart, calculated by the same engine code the detector uses (engine/market.js), which matches
// the indicator on TradingView: swing labels (pivot length 8 below 1H, 10 from 1H), CHoCH and BOS on a closed candle, the EMAs.
const LAYER_KEY = "nexusChartLayers";
// RSI and volume are visual aids only and start hidden, so the candles get the room; the layer buttons still show them.
// A one-time step (2026-09-26) switches them off in saved preferences too and keeps every other layer choice.
const chartLayers = (() => {
  const d = { structure: true, breaks: true, ema: true, sessions: true, levels: true, volume: false, table: true, rsi: false };
  try {
    const saved = JSON.parse(localStorage.getItem(LAYER_KEY) || "{}");
    if (!localStorage.getItem("nexusChartLayersRsiVolumeOff")) { delete saved.rsi; delete saved.volume; localStorage.setItem(LAYER_KEY, JSON.stringify(saved)); localStorage.setItem("nexusChartLayersRsiVolumeOff", "1"); }
    return Object.assign(d, saved);
  } catch (e) { return d; }
})();
function setChartLayer(k, on) { chartLayers[k] = on; try { localStorage.setItem(LAYER_KEY, JSON.stringify(chartLayers)); } catch (e) { /* storage blocked */ } }

class CandleChart {
  constructor(wrap) {
    this.wrap = wrap;
    this.base = wrap.querySelector("canvas:not(.ov)"); this.ov = wrap.querySelector("canvas.ov"); this.tip = wrap.querySelector(".chart-tip");
    this.bars = []; this.row = null; this.tf = ""; this.vk = ""; this.view = null; this.yv = null; this.views = new Map();
    this.sig = ""; this.msg = ""; this.raf = 0; this.lay = null; this.drag = null; this.hover = null; this.pointers = new Map(); this.pinch = null;
    this.w = 0; this.h = 0; this.dpr = 1; this.rects = []; this.cur = null;
    new ResizeObserver(() => this.schedule(true)).observe(wrap);
    const ov = this.ov;
    ov.tabIndex = 0; ov.setAttribute("role", "application");
    ov.setAttribute("aria-label", "Trade chart. Drag to pan. Drag the price axis or the time axis to stretch the candles. Arrow keys pan, plus and minus zoom, 0 resets.");
    ov.addEventListener("pointermove", (e) => this.onMove(e));
    ov.addEventListener("pointerdown", (e) => this.onDown(e));
    ov.addEventListener("pointerup", (e) => this.onUp(e));
    ov.addEventListener("pointercancel", (e) => this.onUp(e));
    ov.addEventListener("pointerleave", () => { if (!this.drag) { this.hover = null; this.drawOverlay(); } });
    ov.addEventListener("wheel", (e) => this.onWheel(e), { passive: false });
    ov.addEventListener("dblclick", (e) => this.onDbl(e));
    ov.addEventListener("keydown", (e) => this.onKey(e));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => this.schedule(true));
  }

  // The indicator series for the current candles, worked out once per set of candles.
  indicators() {
    const bars = this.bars, n = bars.length;
    if (n < 3 || typeof NexusOverlay === "undefined") return null;
    const a = this.aux || {}, key = `${this.tf}|${n}|${bars[0].time}|${bars[n - 1].time}|${(a.h1 || []).length}|${(a.d || []).length}|${this.row ? this.row.key : ""}`;
    // The live price only moves the forming candle: patch its EMA values at once and rebuild the rest at most every 15 seconds,
    // so a busy price feed never makes the chart slow.
    if (this.ind && this.ind.key === key && (Date.now() - this.ind.at < 15000 || this.drag || this.pinch)) {
      if (this.ind.close !== bars[n - 1].close) this.patchLast(this.ind);
      return this.ind;
    }
    const tfMin = { "1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 }[this.tf] || Math.round((bars[1].time - bars[0].time) / 60000);
    const src = { tfMin, candles: bars, h1: a.h1, h4: a.h4, d: tfMin === 1440 ? bars : a.d, w: a.w };
    const ov = NexusOverlay.overlay(src);
    // CHoCH and BOS only on closed candles: the candle that is still forming never counts
    const forming = bars[n - 1].time + tfMin * 60000 > Date.now();
    if (forming && n > 3) ov.breaks = NexusOverlay.overlay(Object.assign({}, src, { candles: bars.slice(0, -1) })).breaks;
    const idx = (t) => findBarIdxByTime(bars, t);
    const series = { W: a.w, D: tfMin === 1440 ? bars : a.d, "4H": tfMin === 240 ? bars : a.h4, "1H": tfMin === 60 ? bars : a.h1, "15m": tfMin === 15 ? bars : a.m15, "5m": tfMin === 5 ? bars : a.m5, "1m": tfMin === 1 ? bars : a.m1 };
    return (this.ind = { key, ov, idx, table: this.tableAt(series, tfMin), at: Date.now(), close: bars[n - 1].close });
  }
  patchLast(ind) {
    const bars = this.bars, n = bars.length, e = ind.ov && ind.ov.ema, st = NexusOverlay.SETTINGS;
    ind.close = bars[n - 1].close;
    if (!e || e.length !== n || n < 2) return;
    const k = (len) => 2 / (len + 1), c = bars[n - 1].close, p = e[n - 2], last = e[n - 1];
    if (Number.isFinite(p.slow)) last.slow = k(st.emaSlow) * c + (1 - k(st.emaSlow)) * p.slow;
    if (Number.isFinite(p.fast)) last.fast = k(st.emaFast) * c + (1 - k(st.emaFast)) * p.fast;
  }
  // The Market Direction Table describes the market when the trade was entered, the way the Cockpit saw it then: the structure
  // saved in the journal at the entry, or else worked out from the candles that had closed by the entry. Without a trade it
  // shows the chart's last candle, like the indicator.
  tableAt(series, tfMin) {
    const r = this.row, t = r && !r.pending ? confirmedAt(r) : null;
    if (!Number.isFinite(t)) return Object.assign(NexusOverlay.directionTable(series, this.bars[this.bars.length - 1].time), { label: "Now" });
    const MS = { W: 7 * 86400000, D: 86400000, "4H": 14400000, "1H": 3600000, "15m": 900000, "5m": 300000, "1m": 60000 };
    const closed = {}; for (const k of Object.keys(series)) closed[k] = (series[k] || []).filter((b) => b.time + MS[k] <= t);
    const tb = NexusOverlay.directionTable(closed, t);
    const s = r.context && r.context.structure;
    if (s) {
      const map = { Daily: "d", "4H": "h4", "1H": "h1", "15m": "m15", "5m": "m5" };
      // the saved reading wins; where the journal saved none (Daily internal and EMA, 1H EMA) the closed candles fill it in
      const pick = (a, b) => (a === null || a === undefined ? b : a);
      for (const row of tb.rows) { const x = s[map[row.tf]]; if (x) Object.assign(row, { internal: pick(x.internal, row.internal), swing: pick(x.bias, row.swing), ema: pick(x.ema, row.ema) }); }
    }
    return Object.assign(tb, { killzone: NexusMarket.sessionOf(t - 1) || tb.killzone, label: "At entry " + berlinHM(t) });
  }

  // bars: candles for the chart timeframe, row: the trade, tf: label such as "15m".
  // The same-time alternative the post-trade AI review picked (a Nexus setup or research variant confirmed at the same moment),
  // drawn dashed next to the real position. null: none (the counterfactual is "no trade", or there is no review).
  setShadow(s) { this.setShadows(s ? [s] : []); }
  // Several alternatives at once (the What if panel): each dashed, with its own label (s.label).
  setShadows(list) {
    const l = (list || []).filter(Boolean), key = l.map((s) => [s.id, s.entry, s.stop, s.target, s.confirmedAt, s.label].join("|")).join(";");
    if (key === this.shadowKey) return;
    this.shadows = l; this.shadow = l[0] || null; this.shadowKey = key; this.sig = ""; this.schedule(true);
  }

  setData(bars, row, tf, aux) {
    this.aux = aux || null;
    const nb = bars || [], last = nb.length ? nb[nb.length - 1] : null;
    const vk = row ? row.key + "|" + tf : "";
    const sig = [vk, row && row.entry, row && row.stop, row && row.target, row && row.outcome, row && row.resolvedTime, row && row.endAt, row && row.afterExit && row.afterExit.verdict, nb.length, last && last.time, last && last.close].join("|");
    if (sig === this.sig && this.w === this.wrap.clientWidth) return;
    if (vk === this.vk && this.view && this.bars.length && nb.length) this.remap(this.bars, nb);
    else if (vk !== this.vk) { const s = this.views.get(vk) || this.restoreView(vk, nb); this.view = s ? s.view : null; this.yv = s ? s.yv : null; }
    this.vk = vk; this.sig = sig; this.bars = nb; this.row = row; this.tf = tf; this.msg = "";
    this.schedule();
  }
  // Kraken's window slides, so the first candle changes. Keep the user's view on the same candles.
  remap(oldBars, newBars) {
    const t0 = oldBars[0].time; if (newBars[0].time === t0) return;
    let shift = findBarIdxByTime(newBars, t0);
    if (!(shift >= 0 && newBars[shift].time === t0)) { const j = findBarIdxByTime(oldBars, newBars[0].time); shift = j >= 0 && oldBars[j].time === newBars[0].time ? -j : 0; }
    this.view = { from: this.view.from + shift, to: this.view.to + shift };
  }
  save() {
    if (!this.vk || !this.view) return;
    this.views.set(this.vk, { view: this.view, yv: this.yv });
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.persistViews(), 500);
  }
  // Zoom is stored by candle time, so it still fits after a reload when the candle window has moved.
  persistViews() {
    try {
      if (!this.bars.length || !this.vk) return;
      const iv = this.bars.length > 1 ? this.bars[1].time - this.bars[0].time : 0, t0 = this.bars[0].time, v = this.views.get(this.vk);
      if (!iv || !v) return;
      const all = JSON.parse(localStorage.getItem("nexusChartViews") || "{}");
      delete all[this.vk];
      all[this.vk] = { f: t0 + v.view.from * iv, t: t0 + v.view.to * iv, yv: v.yv || null };
      const keys = Object.keys(all); while (keys.length > 30) delete all[keys.shift()];
      localStorage.setItem("nexusChartViews", JSON.stringify(all));
    } catch (e) { /* storage blocked or full, the zoom is just not remembered */ }
  }
  restoreView(vk, bars) {
    try {
      const a = JSON.parse(localStorage.getItem("nexusChartViews") || "{}")[vk];
      if (!a || !bars.length || bars.length < 2) return null;
      const iv = bars[1].time - bars[0].time, t0 = bars[0].time;
      const from = (a.f - t0) / iv, to = (a.t - t0) / iv;
      if (!Number.isFinite(from) || !Number.isFinite(to) || to - from < 6 || to < 0 || from > bars.length) return null;
      return { view: { from, to }, yv: a.yv && Number.isFinite(a.yv.lo) && Number.isFinite(a.yv.hi) ? a.yv : null };
    } catch (e) { return null; }
  }
  reset() { this.view = null; this.yv = null; if (this.vk) this.views.delete(this.vk); this.schedule(); }
  fitPrice() { this.yv = null; this.save(); this.schedule(); }
  showMessage(text) { this.msg = text; this.sig = ""; this.bars = []; this.schedule(); }
  schedule(resize) { if (resize) this.sig = this.sig + "#"; if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }

  resize() {
    const dpr = window.devicePixelRatio || 1, w = this.wrap.clientWidth, h = this.wrap.clientHeight;
    this.w = w; this.h = h; this.dpr = dpr;
    for (const c of [this.base, this.ov]) { const W = Math.round(w * dpr), H = Math.round(h * dpr); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } }
  }

  defaultView() {
    const bars = this.bars, r = this.row, n = bars.length;
    const interval = n > 1 ? bars[1].time - bars[0].time : 900000;
    const entryIdx = r ? findBarIdxByTime(bars, markTime(r)) : n - 1;
    if (entryIdx < 0) return null;
    // Candles about 8 px apart like TradingView's default, never under 3 px so the trade from entry to exit stays on screen.
    const pw = Math.max(200, (this.w || 900) - LAY.L - LAY.R), fit = Math.floor(pw / 8), most = Math.floor(pw / 3);
    const hitIdx = r && r.resolvedTime != null && (r.outcome === "win" || r.outcome === "loss") ? findBarIdxByTime(bars, r.resolvedTime) : -1;
    const lastIdx = r && hitIdx >= 0 ? Math.min(n - 1, hitIdx + 10) : r ? Math.min(n - 1, Math.max(entryIdx + 10, n - 1)) : n - 1;
    const tradeBars = lastIdx - entryIdx + 1, span = Math.min(most, Math.max(fit, tradeBars + 30));
    const before = Math.max(20, Math.round((span - tradeBars) * 0.6));
    // never more than a little empty space right of the newest candle
    const from = Math.max(-2, Math.min(entryIdx - before, n + span * 0.12 - span));
    return { from, to: from + span };
  }

  clampView(v) {
    const n = this.bars.length, span = Math.min(Math.max(v.to - v.from, 6), Math.max(n * 1.6, 12));
    let from = v.from; if (from < -span * 0.5) from = -span * 0.5; if (from > n - span * 0.5) from = n - span * 0.5;
    return { from, to: from + span };
  }

  draw() {
    this.resize();
    const ctx = this.base.getContext("2d"), dpr = this.dpr, w = this.w, h = this.h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    this.lay = null; this.rects = []; this.marks = null; this.bands = []; this.afterBand = null;
    if (this.msg || this.bars.length < 2) { this.text(ctx, this.msg || "No candles for this timeframe yet.", w / 2, h / 2, CH.ink3, "center", 13); this.drawOverlay(); return; }
    if (!this.view) { this.view = this.defaultView(); if (!this.view) { this.text(ctx, "This trade is older than the candles available for this timeframe.", w / 2, h / 2, CH.ink3, "center", 13); this.drawOverlay(); return; } }
    this.view = this.clampView(this.view);
    const bars = this.bars, r = this.row, dir = r && r.dir, { from, to } = this.view, span = to - from;
    // the RSI panel under the candles takes a fifth of the height (at most 120 px) when it is on and the chart is tall enough
    const { L, R, T, B } = LAY, rsiH = chartLayers.rsi && h - T - B > 300 ? Math.round(Math.min(120, (h - T - B) * 0.2)) : 0, gap = rsiH ? 12 : 0;
    const pw = w - L - R, ph = h - T - B - rsiH - gap, interval = bars[1].time - bars[0].time;
    const barPx = pw / span, xs = (i) => L + ((i - from) / span) * pw, xc = (i) => xs(i + 0.5);
    const i0 = Math.max(0, Math.floor(from) - 1), i1 = Math.min(bars.length - 1, Math.ceil(to) + 1);
    const hasLv = r && !r.pending && Number.isFinite(r.entry) && Number.isFinite(r.stop) && Number.isFinite(r.target);
    const lvl = r && r.zone ? levelOf(r.zone, dir) : null;

    // price range: automatic (fits what is on screen) until the user scales or pans the price axis
    let yTop, yBot;
    if (this.yv) { yBot = this.yv.lo; yTop = this.yv.hi; }
    else {
      let hi = -Infinity, lo = Infinity;
      for (let i = i0; i <= i1; i++) { if (bars[i].high > hi) hi = bars[i].high; if (bars[i].low < lo) lo = bars[i].low; }
      if (hasLv) for (const p of [r.entry, r.stop, r.target]) { if (p > hi) hi = p; if (p < lo) lo = p; }
      if (Number.isFinite(lvl)) { if (lvl > hi) hi = lvl; if (lvl < lo) lo = lvl; }
      if (!(hi > lo)) hi = lo * 1.001 + 1e-9;
      const padV = (hi - lo) * 0.12; yTop = hi + padV; yBot = lo - padV;
    }
    const y = (p) => T + ph - ((p - yBot) / (yTop - yBot)) * ph;
    const yInv = (py) => yBot + ((T + ph - py) / ph) * (yTop - yBot);
    const px = (v) => Math.round(v) + 0.5;
    this.cur = { lo: yBot, hi: yTop };
    this.lay = { L, R, T, B, pw, ph, rsiH, gap, span, from, to, y, yInv, xc, xs, barPx, interval, dir, yBot, yTop };

    ctx.textBaseline = "alphabetic";

    // killzone names above the chart (the Nexus session boxes are drawn with the other indicator layers)
    if (interval <= 3600000) {
      let runStart = i0, runSess = null, lastSessRight = -1e9;
      const flush = (end) => {
        if (runSess == null) return;
        const name = SESS_NAME[runSess]; if (!name) return;
        const a = Math.max(L, xs(runStart)), b = Math.min(L + pw, xs(end));
        if (b <= a) return;
        this.bands.push({ name: runSess, first: runStart, last: end - 1 });
        ctx.font = FS.label + "px " + CH.family;
        const tw = ctx.measureText(name).width, lx = Math.max(a + 6, lastSessRight + 12);
        if (lx + tw <= b - 4) { this.text(ctx, name, lx, T - 9, CH.ink3, "left", FS.label); lastSessRight = lx + tw; }
      };
      // a killzone cut by the edge of the view still spans its real candles (only the part on screen is drawn)
      const sessAt = (i) => sessionOf(bars[i].time);
      runSess = sessAt(i0); while (runStart > 0 && sessAt(runStart - 1) === runSess) runStart--;
      for (let i = i0 + 1; i <= i1; i++) { const s = sessAt(i); if (s !== runSess) { flush(i); runStart = i; runSess = s; } }
      let end = i1 + 1; while (end < bars.length && sessAt(end) === runSess) end++;
      flush(end);
    }

    // price grid and axis
    const step = niceStep(yTop - yBot, Math.max(3, Math.round(ph / 60))), dec = decimalsFor(step);
    ctx.lineWidth = 1;
    const gridLabels = [];
    for (let p = Math.ceil(yBot / step) * step; p <= yTop; p += step) {
      const gy = px(y(p)); ctx.strokeStyle = CH.grid; ctx.beginPath(); ctx.moveTo(L, gy); ctx.lineTo(L + pw, gy); ctx.stroke();
      gridLabels.push({ s: fmtNum(p, dec), y: y(p) });
    }

    // time axis: ticks on round hours in Berlin time, the date once per day
    const pxPerHour = barPx * (3600000 / interval);
    let stepH = 0, dayStep = 0;
    if (interval < 14400000) { for (const s of [1, 2, 4, 6, 12, 24]) { if (pxPerHour * s >= 84) { stepH = s; break; } } if (!stepH) stepH = 24; }
    else { const pxPerDay = barPx * (86400000 / interval); for (const s of [1, 2, 7, 14]) { if (pxPerDay * s >= 84) { dayStep = s; break; } } if (!dayStep) dayStep = 30; }
    let lastLabelX = -1e9, prevDay = null, dayCount = 0;
    for (let i = Math.max(0, i0 - 60); i <= i1; i++) {
      const v = bp(bars[i].time), newDay = v.day !== prevDay; prevDay = v.day; if (newDay) dayCount++;
      let tick = false, label = "", strong = false;
      if (stepH) { tick = v.m === 0 && v.h % stepH === 0; strong = v.h === 0 && v.m === 0; label = strong ? dayLabel(v) : hm2(v); if (stepH === 24) tick = v.h === 0 && v.m === 0; }
      else { tick = newDay && dayCount % dayStep === 0; label = dayLabel(v); strong = true; }
      if (!tick || i < i0) continue;
      const tx = xc(i); if (tx < L || tx > L + pw) continue;
      ctx.font = FS.axis + "px " + CH.mono;
      const lw = ctx.measureText(label).width;
      if (tx - lw / 2 < lastLabelX + 24) continue;
      ctx.strokeStyle = CH.grid; ctx.beginPath(); ctx.moveTo(px(tx), T); ctx.lineTo(px(tx), T + ph + gap + rsiH + 4); ctx.stroke();
      this.text(ctx, label, tx, h - 9, strong ? CH.ink : CH.ink3, "center", FS.axis, strong, false, true);
      lastLabelX = tx + lw / 2;
    }

    // swept or broken level
    if (r && r.zone) {
      const zi = findBarIdxByTime(bars, r.zone.formedTime), zx = Math.max(L, zi < 0 ? L : xs(zi)), right = L + pw;
      const yh = y(Math.max(r.zone.lo, r.zone.hi)), yl = y(Math.min(r.zone.lo, r.zone.hi));
      ctx.fillStyle = "rgba(21,24,31,0.04)"; ctx.fillRect(zx, yh, right - zx, Math.max(2, yl - yh));
      if (Number.isFinite(lvl) && y(lvl) > T - 4 && y(lvl) < T + ph + 4) {
        ctx.strokeStyle = CH.ink3; ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.moveTo(zx, px(y(lvl))); ctx.lineTo(right, px(y(lvl))); ctx.stroke(); ctx.setLineDash([]);
      }
    }

    // position shading and lines
    const ei = r ? findBarIdxByTime(bars, markTime(r)) : -1;
    const flags = [];
    if (hasLv && ei >= 0) {
      // The box runs from the entry to the candle that decided the trade, or to the newest candle while it is still running.
      const ex = Math.max(L, Math.min(L + pw, xc(ei))), endIdx = r.endAt != null ? findBarIdxByTime(bars, r.endAt) : -1;
      const right = endIdx >= ei ? Math.max(ex, Math.min(L + pw, xc(endIdx))) : L + pw;
      this.marks = { entryIdx: ei, endIdx, boxEnd: right, plotRight: L + pw };
      // Like TradingView's long and short position tool: a green box from the entry to the take profit, a red box from the entry
      // to the stop, a grey entry line, from the entry candle to the candle that closed the trade. No text: the prices are on
      // the price axis and in the tooltip.
      const shade = (a, b, col) => { const top = Math.max(T, Math.min(y(a), y(b))), bot = Math.min(T + ph, Math.max(y(a), y(b))); if (bot > top) { ctx.fillStyle = col; ctx.fillRect(ex, top, right - ex, bot - top); } };
      shade(r.entry, r.stop, CH.posStop); shade(r.entry, r.target, CH.posTarget);
      (this.shadows || []).forEach((s, n) => this.drawShadow(ctx, s, { L, pw, T, ph, y, xc, bars }, n));
      // Like TradingView: the part of the box the price has covered, from the entry to the exit price (or to the last price
      // while the trade runs), in a stronger green when it is in profit and a stronger red when it is at a loss.
      const tail = bars[bars.length - 1];
      const reached = r.exitKind === "target" || (r.outcome === "win" && !Number.isFinite(r.exitPrice)) ? r.target
        : r.exitKind === "stop" || (r.outcome === "loss" && !Number.isFinite(r.exitPrice)) ? r.stop
        : Number.isFinite(r.exitPrice) ? r.exitPrice : tail ? tail.close : null;
      if (Number.isFinite(reached)) {
        const lo = Math.min(r.stop, r.target), hi = Math.max(r.stop, r.target), p = Math.max(lo, Math.min(hi, reached));
        const inProfit = (p - r.entry) * dir > 0;
        if (p !== r.entry) shade(r.entry, p, inProfit ? CH.posTargetHit : CH.posStopHit);
      }
      const ly = px(y(r.entry));
      if (ly > T && ly < T + ph) { ctx.strokeStyle = CH.posEntry; ctx.beginPath(); ctx.moveTo(ex, ly); ctx.lineTo(right, ly); ctx.stroke(); }
      flags.push({ p: r.stop, c: CH.loss }, { p: r.entry, c: CH.ink }, { p: r.target, c: CH.win });
    }

    // candles: body width follows the spacing, so stretching the time axis makes them wider
    const bw = Math.min(40, Math.max(1, barPx * 0.62));
    ctx.save(); ctx.beginPath(); ctx.rect(L, T - 2, pw, ph + 4); ctx.clip();
    const ind = this.indicators(), ov = ind && ind.ov, X = (t) => { const i = ind.idx(t); return i < 0 ? L - 50 : xc(i); };
    const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
    if (ov && chartLayers.sessions !== false) {
      // Nexus session boxes: 95 percent transparent fill, dotted border, and each session's high and low until price takes it
      for (const b of ov.sessions.boxes) {
        const x1 = X(b.t1) - barPx / 2, x2 = X(b.t2) + barPx / 2; if (x2 < L || x1 > L + pw) continue;
        const yt = y(b.top), yb = y(b.bottom);
        ctx.fillStyle = hexA(b.color, 0.05); ctx.fillRect(x1, yt, x2 - x1, yb - yt);
        ctx.strokeStyle = b.color; ctx.setLineDash([1, 2]); ctx.strokeRect(Math.round(x1) + 0.5, Math.round(yt) + 0.5, Math.round(x2 - x1), Math.round(yb - yt)); ctx.setLineDash([]);
      }
      for (const l of ov.sessions.lines) {
        const x1 = X(l.t1), x2 = X(l.t2); if (x2 < L || x1 > L + pw || x2 <= x1) continue;
        const yy = Math.round(y(l.y)) + 0.5; ctx.strokeStyle = l.color; ctx.setLineDash([1, 2]); ctx.beginPath(); ctx.moveTo(x1, yy); ctx.lineTo(x2, yy); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (ov && chartLayers.ema) {
      // EMA channel: slow 14 green, fast 8 red, and the grey fill between them
      const pts = ov.ema.map((e) => ({ x: X(e.t), s: y(e.slow), f: y(e.fast) })).filter((p) => p.x >= L - barPx && p.x <= L + pw + barPx && Number.isFinite(p.s) && Number.isFinite(p.f));
      if (pts.length > 1) {
        ctx.fillStyle = NexusOverlay.SETTINGS.colors.channelFill; ctx.beginPath();
        pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.s) : ctx.moveTo(p.x, p.s))); for (let k = pts.length - 1; k >= 0; k--) ctx.lineTo(pts[k].x, pts[k].f);
        ctx.closePath(); ctx.fill();
        for (const [k, col] of [["s", CH.emaSlow], ["f", CH.emaFast]]) { ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath(); pts.forEach((p, j) => (j ? ctx.lineTo(p.x, p[k]) : ctx.moveTo(p.x, p[k]))); ctx.stroke(); }
      }
    }
    if (chartLayers.volume) {
      let vmax = 0; for (let i = i0; i <= i1; i++) vmax = Math.max(vmax, bars[i].volume || 0);
      if (vmax > 0) for (let i = i0; i <= i1; i++) {
        const b = bars[i], cx = xc(i); if (cx < L - 24 || cx > L + pw + 24 || !b.volume) continue;
        // like TradingView's Volume with "Color based on previous close" off (the trader's setting): the candle's own close against its open
        const hgt = (b.volume / vmax) * ph * 0.18, up = b.close >= b.open, vw = Math.max(1, Math.round(bw));
        ctx.fillStyle = up ? "rgba(34,171,148,0.5)" : "rgba(247,82,95,0.5)"; ctx.fillRect(Math.round(cx - vw / 2), T + ph - hgt, vw, hgt);
      }
    }
    for (let i = i0; i <= i1; i++) {
      const b = bars[i], cx = xc(i); if (cx < L - 24 || cx > L + pw + 24) continue;
      const prevClose = i > 0 ? bars[i - 1].close : b.open, up = b.close >= prevClose;
      ctx.strokeStyle = CH.wick; const wx = px(cx); ctx.beginPath(); ctx.moveTo(wx, Math.round(y(b.high))); ctx.lineTo(wx, Math.round(y(b.low))); ctx.stroke();
      const top = Math.round(y(Math.max(b.open, b.close))), bot = Math.round(y(Math.min(b.open, b.close)));
      const bwr = Math.max(1, Math.round(bw)), x0 = Math.round(cx - bwr / 2), hgt = Math.max(1, bot - top);
      ctx.fillStyle = up ? CH.up : CH.down; ctx.fillRect(x0, top, bwr, hgt);
      if (bwr >= 3) { ctx.strokeStyle = CH.border; ctx.strokeRect(x0 + 0.5, top + 0.5, bwr - 1, Math.max(0, hgt - 1)); }
    }
    const tiny = (s, x, yy, col, above) => { ctx.font = FS.tiny + "px " + CH.family; ctx.fillStyle = col; ctx.textAlign = "center"; ctx.fillText(s, x, yy + (above ? -3 : FS.tiny + 2)); ctx.textAlign = "left"; };
    if (ov && chartLayers.structure) {
      // below 1H: the chart timeframe's own structure as a faint dashed line, no labels
      ctx.strokeStyle = "rgba(0,0,0,0.65)"; ctx.setLineDash([4, 3]);
      for (const l of ov.overlay) { const x1 = X(l.t1), x2 = X(l.t2); if (x2 < L || x1 > L + pw) continue; ctx.beginPath(); ctx.moveTo(x1, y(l.y1)); ctx.lineTo(x2, y(l.y2)); ctx.stroke(); }
      ctx.setLineDash([]);
      // the swing structure (from 1H below 1H), black lines and HH / HL / LH / LL / High / Low labels
      const legs = ov.swings.lines.concat(ov.swings.live ? [ov.swings.live] : []);
      ctx.strokeStyle = NexusOverlay.SETTINGS.colors.structure; ctx.lineWidth = 1;
      for (const l of legs) { const x1 = X(l.t1), x2 = X(l.t2); if (x2 < L || x1 > L + pw) continue; ctx.beginPath(); ctx.moveTo(x1, y(l.y1)); ctx.lineTo(x2, y(l.y2)); ctx.stroke(); }
      const labels = ov.swings.labels.concat(ov.swings.live ? [{ t: ov.swings.live.t2, y: ov.swings.live.y2, text: ov.swings.live.text, isHigh: ov.swings.live.isHigh }] : []);
      for (const l of labels) { const x = X(l.t); if (x < L || x > L + pw) continue; tiny(l.text, x, y(l.y), "#000000", l.isHigh); }
    }
    if (ov && chartLayers.breaks) {
      // CHoCH / BOS: the latest two, back to the latest CHoCH, in the Nexus colours, on closed candles only
      for (const b of ov.breaks) {
        const x1 = X(b.t1), x2 = X(b.t2); if (x2 < L || x1 > L + pw) continue;
        const col = b.dir === 1 ? NexusOverlay.SETTINGS.colors.bull : NexusOverlay.SETTINGS.colors.bear, yy = Math.round(y(b.y)) + 0.5;
        ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(x1, yy); ctx.lineTo(x2, yy); ctx.stroke();
        tiny(b.text, X(b.tLabel), yy, col, b.dir === 1);
      }
    }
    if (ov && chartLayers.levels !== false) {
      // previous 4H, Daily and Weekly high and low, and the latest equal high and low
      for (const l of ov.levels) {
        const x1 = Math.max(L, X(l.t1)), yy = Math.round(y(l.y)) + 0.5; if (yy < T || yy > T + ph) continue;
        ctx.strokeStyle = NexusOverlay.SETTINGS.colors.levels; ctx.beginPath(); ctx.moveTo(x1, yy); ctx.lineTo(L + pw, yy); ctx.stroke();
        ctx.font = FS.tiny + "px " + CH.family; ctx.fillStyle = "#000000"; ctx.textAlign = "right"; ctx.fillText(l.text, L + pw - 4, yy - 3); ctx.textAlign = "left";
      }
      for (const e of ov.equal) {
        const x1 = X(e.t1), x2 = X(e.t2); if (x2 < L || x1 > L + pw) continue;
        ctx.strokeStyle = "#000000"; ctx.setLineDash([1, 2]); ctx.beginPath(); ctx.moveTo(x1, y(e.y1)); ctx.lineTo(x2, y(e.y2)); ctx.stroke(); ctx.setLineDash([]);
        tiny(e.text, X(e.tLabel), y(e.y2), "#000000", e.text === "EQH");
      }
    }
    ctx.restore();
    if (ind && ind.table && chartLayers.table) {
      // top right like the indicator, unless candles sit there: then the top left, whichever corner covers fewer candles
      const tw = 148, th = 17 * (ind.table.rows.length + 3), yBottom = yInv(T + 6 + th);
      const covered = (x0, x1) => { let n = 0; for (let i = i0; i <= i1; i++) { const cx = xc(i); if (cx >= x0 && cx <= x1 && bars[i].high >= yBottom) n++; } return n; };
      const right = covered(L + pw - 6 - tw, L + pw), left = covered(L, L + 6 + tw);
      this.drawTable(ctx, ind.table, left < right ? L + 6 + tw : L + pw - 6, T + 6);
    }

    // the exit marker and the after-exit window, shapes only (the words are in the tooltip and the details)
    if (r && !r.pending && ei >= 0 && Number.isFinite(r.entry)) {
      const hitIdx = r.resolvedTime != null && (r.outcome === "win" || r.outcome === "loss") ? findBarIdxByTime(bars, r.resolvedTime) : -1;
      if (hitIdx >= 0) {
        // The trade closed the moment price touched the level: the marker sits on that level, in the candle that touched it.
        const won = r.outcome === "win", hp = won ? r.target : r.stop;
        const col = won ? CH.win : CH.loss, hx = xc(hitIdx), hy = y(hp);
        // After the exit: the window the Cockpit followed to judge the stop and the target, up to the verdict or 24 hours.
        const a = r.afterExit, endIdx = a && Number.isFinite(a.endAt) ? findBarIdxByTime(bars, a.endAt - 1) : bars.length - 1;
        if (endIdx > hitIdx) {
          const ax = Math.max(L, Math.min(L + pw, xs(hitIdx + 1))), bx = Math.max(L, Math.min(L + pw, xs(endIdx + 1)));
          if (bx > ax) {
            ctx.fillStyle = CH.after; ctx.fillRect(ax, T, bx - ax, ph);
            this.afterBand = { ax, bx, label: a && a.verdict && a.verdict !== "watching" ? NexusAfterExit.labelOf(a.verdict, r.exitKind) : watchingText(r) };
          }
        }
        if (hx >= L && hx <= L + pw && hy > T && hy < T + ph) {
          ctx.fillStyle = "#fff"; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
          ctx.arc(hx, hy, 3.5, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke(); ctx.lineWidth = 1;
          if (this.marks) this.marks.exit = { kind: won ? "target" : "stop", price: hp, x: hx, y: hy };
        }
      }
    }

    // last price tag and the flags on the price axis
    const lastBar = bars[bars.length - 1];
    if (lastBar && xc(bars.length - 1) <= L + pw && y(lastBar.close) > T && y(lastBar.close) < T + ph) {
      const ly = px(y(lastBar.close)); ctx.strokeStyle = CH.ink3; ctx.setLineDash([1, 3]); ctx.beginPath(); ctx.moveTo(xc(bars.length - 1), ly); ctx.lineTo(L + pw, ly); ctx.stroke(); ctx.setLineDash([]);
      flags.push({ p: lastBar.close, c: null });
    }
    const inView = flags.filter((f) => y(f.p) > T - 8 && y(f.p) < T + ph + 8).sort((a, b) => y(a.p) - y(b.p));
    let prevY = -1e9; const flagYs = [];
    for (const f of inView) {
      let fy = y(f.p); if (f.c === null && inView.some((o) => o.c && Math.abs(y(o.p) - fy) < 12)) continue;
      fy = Math.max(fy, prevY + 17); prevY = fy; flagYs.push(fy);
      const x0 = L + pw + 2, fw = R - 4;
      if (f.c) { ctx.fillStyle = f.c; ctx.fillRect(x0, fy - 8, fw, 16); this.text(ctx, fmtPrice(f.p), x0 + fw / 2, fy + 4, "#fff", "center", FS.axis, false, false, true); }
      else { ctx.strokeStyle = CH.ink3; ctx.fillStyle = "#fff"; ctx.fillRect(x0, fy - 8, fw, 16); ctx.strokeRect(x0 + 0.5, fy - 7.5, fw - 1, 15); this.text(ctx, fmtPrice(f.p), x0 + fw / 2, fy + 4, CH.ink, "center", FS.axis, false, false, true); }
    }
    for (const g of gridLabels) if (!flagYs.some((fy) => Math.abs(fy - g.y) < 14)) this.text(ctx, g.s, L + pw + 8, g.y + 4, CH.ink3, "left", FS.axis, false, false, true);
    if (rsiH) this.drawRsi(ctx, i0, i1, T + ph + gap, rsiH);
    if (r && r.pending) this.text(ctx, "Waiting for confirmation", L + 8, T + 14, CH.accent, "left", FS.label);
    this.drawOverlay();
  }

  // The Nexus Market Direction Table: Internal, Swing and EMA per timeframe and the killzone, at the entry of the trade (the title
  // row says which moment it describes). Tiny text like the indicator's, so it covers as little of the chart as possible.
  drawTable(ctx, tb, right, top) {
    const cols = [38, 44, 36, 30], rowH = 17, w = cols.reduce((a, b) => a + b, 0), x0 = right - w, rows = tb.rows.length + 3, fs = FS.table;
    ctx.fillStyle = "rgba(30,34,45,0.92)"; ctx.fillRect(x0, top, w, rowH * rows);
    ctx.strokeStyle = "#363a45"; ctx.lineWidth = 1;
    for (let r = 2; r < rows; r++) { ctx.beginPath(); ctx.moveTo(x0, top + r * rowH + 0.5); ctx.lineTo(x0 + w, top + r * rowH + 0.5); ctx.stroke(); }
    const cell = (s, c, r, col, bold) => { const cx = x0 + cols.slice(0, c).reduce((a, b) => a + b, 0) + cols[c] / 2; ctx.font = (bold ? "600 " : "") + fs + "px " + CH.family; ctx.fillStyle = col; ctx.textAlign = "center"; ctx.fillText(s, cx, top + r * rowH + 12); ctx.textAlign = "left"; };
    const arrow = (v) => (v === 1 ? ["\u25B2", "#22ab94"] : v === -1 ? ["\u25BC", "#f7525f"] : v === 0 ? ["\u25C6", "#ff9800"] : ["-", "#787b86"]);
    ctx.font = "600 " + fs + "px " + CH.family; ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.fillText(tb.label || "", x0 + w / 2, top + 12); ctx.textAlign = "left";
    ["TF", "Internal", "Swing", "EMA"].forEach((h, c) => cell(h, c, 1, "#b2b5be", true));
    tb.rows.forEach((row, k) => { cell(row.tf, 0, k + 2, "#ffffff", true); [row.internal, row.swing, row.ema].forEach((v, c) => { const [s, col] = arrow(v); cell(s, c + 1, k + 2, col); }); });
    cell("KZ", 0, rows - 1, "#ffffff", true);
    ctx.font = fs + "px " + CH.family; ctx.fillStyle = "#ffffff"; ctx.fillText(tb.killzone ? (SESS_NAME[tb.killzone] || tb.killzone) : "-", x0 + cols[0] + 6, top + (rows - 1) * rowH + 12);
    this.rects.push({ x: x0 - 4, y: top - 4, w: w + 8, h: rowH * rows + 8 }); // trade labels step around the table
  }

  text(ctx, s, x, y, color, align, size, bold, bg, mono) {
    ctx.font = (bold ? "600 " : "") + (size || 13) + "px " + (mono ? CH.mono : CH.family);
    if (bg) {
      const tw = ctx.measureText(s).width, x0 = align === "center" ? x - tw / 2 : align === "right" ? x - tw : x;
      ctx.fillStyle = "rgba(245,246,248,0.9)"; ctx.fillRect(x0 - 3, y - (size || 13), tw + 6, (size || 13) + 5);
    }
    ctx.fillStyle = color; ctx.textAlign = align || "left"; ctx.fillText(s, x, y); ctx.textAlign = "left";
  }
  // A label with a soft background that moves away (in dir) until it no longer overlaps another label.
  place(ctx, s, x, y, color, align, dir) {
    ctx.font = FS.label + "px " + CH.family;
    const tw = ctx.measureText(s).width + 6, x0 = align === "center" ? x - tw / 2 : align === "right" ? x - tw : x - 3;
    let yy = y;
    for (let k = 0; k < 8; k++) {
      const rc = { x: x0 - 4, y: yy - 14, w: tw + 8, h: 19 };
      if (!this.rects.some((o) => rc.x < o.x + o.w && rc.x + rc.w > o.x && rc.y < o.y + o.h && rc.y + rc.h > o.y)) { this.rects.push(rc); this.text(ctx, s, x, yy, color, align, FS.label, false, true); return; }
      yy += (dir || 1) * 18;
    }
  }

  // ---- overlay: crosshair, axis flags, tooltip
  drawShadow(ctx, s, { L, pw, T, ph, y, xc, bars }, n = 0) {
    if (![s.entry, s.stop, s.target].every(Number.isFinite)) return;
    const si = findBarIdxByTime(bars, s.confirmedAt - 1), ri = s.result && Number.isFinite(s.result.resolvedTime) ? findBarIdxByTime(bars, s.result.resolvedTime) : -1;
    if (si < 0) return;
    const x0 = Math.max(L, Math.min(L + pw, xc(si))), x1 = ri > si ? Math.max(x0, Math.min(L + pw, xc(ri))) : L + pw;
    const box = (a, b, col) => { const top = Math.max(T, Math.min(y(a), y(b))), bot = Math.min(T + ph, Math.max(y(a), y(b))); if (bot > top) { ctx.strokeStyle = col; ctx.strokeRect(Math.round(x0) + 0.5, Math.round(top) + 0.5, Math.max(1, Math.round(x1 - x0) - 1), Math.max(1, Math.round(bot - top) - 1)); } };
    ctx.save(); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
    box(s.entry, s.target, "rgba(8,153,129,0.9)"); box(s.entry, s.stop, "rgba(242,54,69,0.9)");
    const ly = Math.round(y(s.entry)) + 0.5; ctx.strokeStyle = CH.posEntry; ctx.beginPath(); ctx.moveTo(x0, ly); ctx.lineTo(x1, ly); ctx.stroke();
    ctx.restore();
    // labels of several alternatives step down so they never sit on top of each other
    const ly0 = s.dir === -1 ? Math.max(y(s.target), y(s.stop)) + 12 : Math.min(y(s.target), y(s.stop)) - 4;
    this.text(ctx, s.label || "same-time alternative", x0 + 4, Math.max(T + 10, Math.min(T + ph - 4, ly0 + (s.dir === -1 ? 1 : -1) * n * 12)), CH.ink3, "left", FS.tiny);
  }

  // RSI 14 like indicator/rsi.pine and the trader's TradingView: the purple RSI, its yellow SMA 14 ("RSI-based MA"), the 30 to 70
  // band, green above 70 and red below 30, the 50 line (the live rule needs the confirmation candle to close RSI across it in the
  // trade direction) and the value of the last candle on the right. The trade's trigger candle gets a dot.
  drawRsi(ctx, i0, i1, top, hgt) {
    const { L, R, pw, xc } = this.lay, bars = this.bars;
    if (this.rsiBars !== bars) {
      this.rsiBars = bars; this.rsiVals = NexusMarket.rsiSeries(bars);
      const r = this.rsiVals; this.rsiMa = r.map((x, i) => { if (i < 13) return null; let s = 0; for (let j = i - 13; j <= i; j++) { if (r[j] == null) return null; s += r[j]; } return s / 14; });
    }
    const v = this.rsiVals, ma = this.rsiMa, yr = (x) => top + hgt - (x / 100) * hgt, px = (x) => Math.round(x) + 0.5;
    const last = Math.min(i1, bars.length - 1), tagY = v[last] != null ? Math.max(top + 8, Math.min(top + hgt - 8, yr(v[last]))) : null;
    ctx.fillStyle = "rgba(126,87,194,0.1)"; ctx.fillRect(L, yr(70), pw, yr(30) - yr(70));
    ctx.strokeStyle = CH.grid; ctx.lineWidth = 1; ctx.strokeRect(L + 0.5, top + 0.5, pw - 1, hgt - 1);
    for (const [lv, dash] of [[70, [2, 3]], [50, [4, 3]], [30, [2, 3]]]) {
      ctx.strokeStyle = lv === 50 ? CH.ink3 : CH.grid; ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(L, px(yr(lv))); ctx.lineTo(L + pw, px(yr(lv))); ctx.stroke(); ctx.setLineDash([]);
      if (tagY === null || Math.abs(tagY - yr(lv)) > 14) this.text(ctx, String(lv), L + pw + 8, yr(lv) + 4, CH.ink3, "left", FS.axis, false, false, true);
    }
    ctx.save(); ctx.beginPath(); ctx.rect(L, top, pw, hgt); ctx.clip();
    const line = (vals, color, width) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
      let on = false;
      for (let i = i0; i <= i1; i++) { if (vals[i] == null) { on = false; continue; } const x = xc(i), yy = yr(vals[i]); if (on) ctx.lineTo(x, yy); else { ctx.moveTo(x, yy); on = true; } }
      ctx.stroke();
    };
    // overbought and oversold: the area between the RSI and 70 (above it) in green, between the RSI and 30 (below it) in red
    for (const [lv, up, col] of [[70, true, "rgba(8,153,129,0.35)"], [30, false, "rgba(242,54,69,0.35)"]]) {
      ctx.fillStyle = col;
      for (let i = Math.max(i0, 1); i <= i1; i++) {
        const a = v[i - 1], b = v[i]; if (a == null || b == null) continue;
        const out = (x) => (up ? x > lv : x < lv); if (!out(a) && !out(b)) continue;
        const x0 = xc(i - 1), x1 = xc(i), cl = (x) => (out(x) ? x : lv);
        ctx.beginPath(); ctx.moveTo(x0, yr(lv)); ctx.lineTo(x0, yr(cl(a))); ctx.lineTo(x1, yr(cl(b))); ctx.lineTo(x1, yr(lv)); ctx.closePath(); ctx.fill();
      }
    }
    line(ma, "#FFEB3B", 1);
    line(v, "#7E57C2", 1.5);
    const r = this.row, ti = r && !r.pending ? findBarIdxByTime(bars, markTime(r)) : -1;
    if (ti >= i0 && ti <= i1 && v[ti] != null) { ctx.fillStyle = "#7E57C2"; ctx.beginPath(); ctx.arc(xc(ti), yr(v[ti]), 3.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    this.text(ctx, "RSI 14", L + 6, top + 13, CH.ink3, "left", FS.tiny);
    if (tagY !== null) { const fy = tagY; ctx.fillStyle = "#7E57C2"; ctx.fillRect(L + pw + 2, fy - 8, R - 4, 16); this.text(ctx, v[last].toFixed(1), L + pw + 2 + (R - 4) / 2, fy + 4, "#fff", "center", FS.axis, false, false, true); }
  }

  drawOverlay() {
    const ctx = this.ov.getContext("2d"), dpr = this.dpr || 1, w = this.w, h = this.h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const lay = this.lay, hv = this.hover;
    if (!lay || !hv || (this.drag && this.drag.region !== "plot") || this.pinch) { this.tip.style.display = "none"; return; }
    const { L, R, T, pw, ph, xc, y, yInv } = lay;
    if (hv.x < L || hv.x > L + pw || hv.y < T || hv.y > T + ph) { this.tip.style.display = "none"; return; }
    const i = Math.floor(lay.from + ((hv.x - L) / pw) * lay.span);
    if (i < 0 || i >= this.bars.length) { this.tip.style.display = "none"; return; }
    const b = this.bars[i], cx = xc(i), price = yInv(hv.y);
    ctx.strokeStyle = "rgba(21,24,31,0.35)"; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
    ctx.beginPath(); ctx.moveTo(Math.round(cx) + 0.5, T); ctx.lineTo(Math.round(cx) + 0.5, T + ph); ctx.moveTo(L, Math.round(hv.y) + 0.5); ctx.lineTo(L + pw, Math.round(hv.y) + 0.5); ctx.stroke(); ctx.setLineDash([]);
    const step = niceStep(lay.yTop - lay.yBot, 6), dec = Math.max(decimalsFor(step), priceDecimals(price) - 1);
    ctx.fillStyle = CH.crossBg; ctx.fillRect(L + pw + 2, hv.y - 8, R - 4, 16); this.text(ctx, fmtNum(price, dec), L + pw + 2 + (R - 4) / 2, hv.y + 4, "#fff", "center", FS.axis, false, false, true);
    const v = bp(b.time), tl = `${v.wd} ${dayLabel(v)} ${hm2(v)}`;
    ctx.font = FS.axis + "px " + CH.mono; const tw = ctx.measureText(tl).width + 12;
    const tb = T + ph + (lay.gap || 0) + (lay.rsiH || 0); // the time tag sits under the RSI panel when it is shown
    ctx.fillStyle = CH.crossBg; ctx.fillRect(Math.min(Math.max(cx - tw / 2, L), L + pw - tw), tb + 3, tw, 16);
    this.text(ctx, tl, Math.min(Math.max(cx, L + tw / 2), L + pw - tw / 2), tb + 15, "#fff", "center", FS.axis, false, false, true);
    const r = this.row; let rTxt = "";
    if (r && !r.pending && Number.isFinite(r.entry) && r.entry !== r.stop) rTxt = `<div class="r">At cursor ${fmtPrice(price)}, ${fmtR((price - r.entry) * (r.dir || 1) / Math.abs(r.entry - r.stop))}</div>`;
    // what the chart shows as shapes, in words: the entry candle, the exit candle, the after-exit window
    const mk = this.marks, notes = [];
    if (mk && i === mk.entryIdx) notes.push(`Entry ${berlinHM(confirmedAt(r))} at ${fmtPrice(r.entry)}`);
    if (mk && mk.exit && r.resolvedTime != null && i === findBarIdxByTime(this.bars, r.resolvedTime)) notes.push(mk.exit.kind === "target" ? "Take profit hit" : "Stop loss hit");
    if (this.afterBand && hv.x >= this.afterBand.ax && hv.x <= this.afterBand.bx) notes.push(`After the exit: ${this.afterBand.label}`);
    const nTxt = notes.map((s) => `<div class="r"><b>${esc(s)}</b></div>`).join("");
    this.tip.innerHTML = `<div>${v.wd} ${dayLabel(v)} ${hm2(v)} Berlin</div><div>O ${fmtPrice(b.open)}  H ${fmtPrice(b.high)}</div><div>L ${fmtPrice(b.low)}  C ${fmtPrice(b.close)}</div>${nTxt}${rTxt}`;
    this.tip.style.display = "block";
    const tipW = this.tip.offsetWidth, tipH = this.tip.offsetHeight;
    this.tip.style.left = Math.max(4, Math.min(hv.x + 16 + tipW > w - R ? hv.x - 16 - tipW : hv.x + 16, w - tipW - 4)) + "px";
    this.tip.style.top = Math.max(4, Math.min(hv.y - tipH / 2, h - tipH - 4)) + "px";
  }

  // ---- adjusting the view
  local(e) { const rc = this.ov.getBoundingClientRect(); return { x: e.clientX - rc.left, y: e.clientY - rc.top }; }
  region(p) { const l = this.lay; if (!l) return "plot"; if (p.x > l.L + l.pw) return "price"; if (p.y > l.T + l.ph) return "time"; return "plot"; }
  setCursor(region) { this.ov.style.cursor = this.drag ? (region === "price" ? "ns-resize" : region === "time" ? "ew-resize" : "grabbing") : region === "price" ? "ns-resize" : region === "time" ? "ew-resize" : "grab"; }
  setY(lo, hi) {
    const mid = (lo + hi) / 2, min = Math.max(Math.abs(mid) * 2e-5, 1e-9);
    if (hi - lo < min) { lo = mid - min / 2; hi = mid + min / 2; }
    this.yv = { lo, hi }; this.save(); this.schedule();
  }
  setX(from, to) { this.view = this.clampView({ from, to }); this.save(); this.schedule(); }
  // factor < 1 zooms in. The candle under fx (0 to 1 across the plot) stays where it is.
  zoomTime(factor, fx) {
    const v = this.view; if (!v) return; const span = v.to - v.from, nspan = span * factor, anchor = v.from + fx * span;
    this.setX(anchor - fx * nspan, anchor - fx * nspan + nspan);
  }
  // Price zoom around a price (default the middle of the range).
  zoomPrice(factor, atPrice) {
    if (!this.cur) return; const { lo, hi } = this.cur, a = atPrice == null ? (lo + hi) / 2 : atPrice;
    this.setY(a - (a - lo) * factor, a + (hi - a) * factor);
  }
  panTime(bars) { const v = this.view; if (v) this.setX(v.from + bars, v.to + bars); }
  panPrice(frac) { if (!this.cur) return; const { lo, hi } = this.cur, d = (hi - lo) * frac; this.setY(lo + d, hi + d); }

  onMove(e) {
    const p = this.local(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y) || 1, pc = this.pinch;
      const nspan = Math.max(6, pc.span0 * (pc.d0 / d)), anchor = pc.from0 + pc.fx * pc.span0;
      this.setX(anchor - pc.fx * nspan, anchor - pc.fx * nspan + nspan); return;
    }
    if (this.drag && this.lay) {
      const d = this.drag, l = this.lay, dx = p.x - d.x, dy = p.y - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
      if (d.region === "plot") {
        const span0 = d.to - d.from;
        this.view = this.clampView({ from: d.from - (dx / l.pw) * span0, to: d.to - (dx / l.pw) * span0 });
        if (this.yv || Math.abs(dy) > 5) { const r0 = d.hi - d.lo, shift = (dy / l.ph) * r0; this.yv = { lo: d.lo + shift, hi: d.hi + shift }; }
        this.save(); this.hover = p; this.schedule();
      } else if (d.region === "price") {
        // up stretches the candles (a smaller price range), down squeezes them
        const k = Math.exp(dy * 0.006), mid = (d.lo + d.hi) / 2, half = ((d.hi - d.lo) / 2) * k;
        this.setY(mid - half, mid + half);
      } else {
        // left stretches the candles (fewer on screen), right squeezes them; the right edge stays put, like TradingView
        const k = Math.exp(dx * 0.006), span0 = d.to - d.from, nspan = Math.max(6, span0 * k), anchor = d.to;
        this.setX(anchor - nspan, anchor); this.setCursor(d.region); return;
      }
      this.setCursor(d.region); return;
    }
    this.hover = p; this.setCursor(this.region(p)); this.drawOverlay();
  }
  onDown(e) {
    if (!this.lay || !this.view || e.button > 0) return;
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);
    this.ov.setPointerCapture(e.pointerId);
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()], mx = (a.x + b.x) / 2;
      this.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, span0: this.view.to - this.view.from, from0: this.view.from, fx: Math.min(1, Math.max(0, (mx - this.lay.L) / this.lay.pw)) };
      this.drag = null; return;
    }
    const region = this.region(p), cur = this.cur || { lo: 0, hi: 1 };
    this.drag = { region, x: p.x, y: p.y, from: this.view.from, to: this.view.to, lo: cur.lo, hi: cur.hi, fx: Math.min(1, Math.max(0, (p.x - this.lay.L) / this.lay.pw)), moved: false };
    document.body.classList.add("chart-dragging"); this.setCursor(region);
    this.ov.focus({ preventScroll: true });
  }
  onUp(e) {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.drag) { this.drag = null; document.body.classList.remove("chart-dragging"); this.setCursor(this.region(this.local(e))); }
    try { this.ov.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
  }
  onWheel(e) {
    if (!this.lay || !this.view) return;
    e.preventDefault();
    const p = this.local(e), l = this.lay, unit = e.deltaMode === 1 ? 16 : 1, dy = e.deltaY * unit, dx = e.deltaX * unit;
    if (Math.abs(dx) > Math.abs(dy)) { this.panTime((dx / l.pw) * (this.view.to - this.view.from)); this.hover = p; return; }
    const factor = Math.exp(dy * 0.0015), region = this.region(p);
    if (e.ctrlKey || e.shiftKey || e.altKey || region === "price") this.zoomPrice(factor, region === "plot" ? l.yInv(p.y) : null);
    else this.zoomTime(factor, Math.min(1, Math.max(0, (p.x - l.L) / l.pw)));
    this.hover = p;
  }
  onDbl(e) {
    const region = this.region(this.local(e));
    if (region === "price") this.fitPrice();
    else if (region === "time") { this.view = null; this.save(); this.schedule(); }
    else this.reset();
  }
  onKey(e) {
    if (!this.lay) return;
    const span = this.view.to - this.view.from, shift = e.shiftKey;
    const act = {
      ArrowLeft: () => this.panTime(-span * 0.1), ArrowRight: () => this.panTime(span * 0.1),
      ArrowUp: () => this.panPrice(0.1), ArrowDown: () => this.panPrice(-0.1),
      "+": () => (shift ? this.zoomPrice(0.85) : this.zoomTime(0.85, 0.5)), "=": () => (shift ? this.zoomPrice(0.85) : this.zoomTime(0.85, 0.5)),
      "-": () => (shift ? this.zoomPrice(1 / 0.85) : this.zoomTime(1 / 0.85, 0.5)), "_": () => this.zoomPrice(1 / 0.85),
      "0": () => this.reset(), f: () => this.fitPrice(), F: () => this.fitPrice(),
      Home: () => { const n = this.bars.length, sp = this.view.to - this.view.from; this.setX(-sp * 0.05, -sp * 0.05 + sp); },
      End: () => { const n = this.bars.length, sp = this.view.to - this.view.from; this.setX(n - sp * 0.84, n + sp * 0.16); },
    }[e.key];
    if (act) { e.preventDefault(); act(); }
  }
}
