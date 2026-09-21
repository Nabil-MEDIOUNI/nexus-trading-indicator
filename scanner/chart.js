// Candle chart for a trade. Two canvases: the base (candles, levels, axes) is redrawn only when the data or the view changes,
// the overlay (crosshair) follows the mouse. Everything is positioned by timestamp, never by array index.
// The view is adjustable like a charting platform: drag the price axis to stretch candles vertically, drag the time axis to stretch them
// horizontally, drag inside the plot to pan both ways, wheel to zoom time, ctrl or shift + wheel to zoom price, double click to reset.

const CH = {
  ink: "#15181f", ink2: "#5b6270", ink3: "#8a91a0", grid: "rgba(21,24,31,0.07)", tint: "rgba(21,24,31,0.03)",
  up: "#3f8f6b", down: "#c65d52", win: "#1b7f4b", loss: "#b3372f", accent: "#0f5fa8",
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
const LAY = { L: 14, R: 80, T: 44, B: 36 };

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

  // bars: candles for the chart timeframe, row: the trade, tf: label such as "15m".
  setData(bars, row, tf) {
    const nb = bars || [], last = nb.length ? nb[nb.length - 1] : null;
    const vk = row ? row.key + "|" + tf : "";
    const sig = [vk, row && row.entry, row && row.stop, row && row.target, row && row.outcome, row && row.resolvedTime, row && row.endAt, row && row.touching, nb.length, last && last.time, last && last.close].join("|");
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
    const before = Math.min(120, Math.max(30, Math.round(16 * 3600000 / interval)));
    const hitIdx = r && r.resolvedTime != null && (r.outcome === "win" || r.outcome === "loss") ? findBarIdxByTime(bars, r.resolvedTime) : -1;
    const lastIdx = r && hitIdx >= 0 ? Math.min(n - 1, Math.max(hitIdx + 12, entryIdx + 24)) : n - 1;
    const from = Math.max(0, entryIdx - before);
    return { from, to: from + (lastIdx + 1 - from) / 0.8 };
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
    this.lay = null; this.rects = []; this.marks = null; this.bands = [];
    if (this.msg || this.bars.length < 2) { this.text(ctx, this.msg || "No candles for this timeframe yet.", w / 2, h / 2, CH.ink3, "center", 13); this.drawOverlay(); return; }
    if (!this.view) { this.view = this.defaultView(); if (!this.view) { this.text(ctx, "This trade is older than the candles available for this timeframe.", w / 2, h / 2, CH.ink3, "center", 13); this.drawOverlay(); return; } }
    this.view = this.clampView(this.view);
    const bars = this.bars, r = this.row, dir = r && r.dir, { from, to } = this.view, span = to - from;
    const { L, R, T, B } = LAY, pw = w - L - R, ph = h - T - B, interval = bars[1].time - bars[0].time;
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
    this.lay = { L, R, T, B, pw, ph, span, from, to, y, yInv, xc, xs, barPx, interval, dir, yBot, yTop };

    ctx.textBaseline = "alphabetic";

    // killzone tints and labels (only on charts where sessions mean something)
    if (interval <= 3600000) {
      let runStart = i0, runSess = null, lastSessRight = -1e9;
      const flush = (end) => {
        if (runSess == null) return;
        const name = SESS_NAME[runSess]; if (!name) return;
        const a = Math.max(L, xs(runStart)), b = Math.min(L + pw, xs(end));
        if (b <= a) return;
        if (runSess !== "Asia") { ctx.fillStyle = CH.tint; ctx.fillRect(a, T, b - a, ph); }
        this.bands.push({ name: runSess, first: runStart, last: end - 1 });
        ctx.font = "13px " + CH.family;
        const tw = ctx.measureText(name).width, lx = Math.max(a + 8, lastSessRight + 12);
        if (lx + tw <= b - 4) { this.text(ctx, name, lx, T - 18, CH.ink3, "left", 13); lastSessRight = lx + tw; }
      };
      for (let i = i0; i <= i1; i++) { const s = sessionOf(bars[i].time); if (s !== runSess) { flush(i); runStart = i; runSess = s; } }
      flush(i1 + 1);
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
      ctx.font = "13px " + CH.mono;
      const lw = ctx.measureText(label).width;
      if (tx - lw / 2 < lastLabelX + 24) continue;
      ctx.strokeStyle = CH.grid; ctx.beginPath(); ctx.moveTo(px(tx), T); ctx.lineTo(px(tx), T + ph + 4); ctx.stroke();
      this.text(ctx, label, tx, h - 12, strong ? CH.ink : CH.ink3, "center", 13, strong, false, true);
      lastLabelX = tx + lw / 2;
    }

    // swept or broken level
    let levelLabel = null;
    if (r && r.zone) {
      const zi = findBarIdxByTime(bars, r.zone.formedTime), zx = Math.max(L, zi < 0 ? L : xs(zi)), right = L + pw;
      const yh = y(Math.max(r.zone.lo, r.zone.hi)), yl = y(Math.min(r.zone.lo, r.zone.hi));
      ctx.fillStyle = "rgba(21,24,31,0.05)"; ctx.fillRect(zx, yh, right - zx, Math.max(2, yl - yh));
      if (Number.isFinite(lvl) && y(lvl) > T - 4 && y(lvl) < T + ph + 4) {
        ctx.strokeStyle = CH.ink3; ctx.beginPath(); ctx.moveTo(zx, px(y(lvl))); ctx.lineTo(right, px(y(lvl))); ctx.stroke();
        const name = r.zone.kind === "level" ? "Broken level" : r.zone.kind === "sweep" ? "Swept level" : r.zone.kind + " " + r.zone.tf;
        const above = Number.isFinite(r.entry) ? r.entry >= lvl : true;
        levelLabel = { s: `${name} ${fmtPrice(lvl)}`, x: Math.max(zx, L) + 8, y: y(lvl) + (above ? 20 : -10) };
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
      const shade = (a, b, col) => { const top = Math.max(T, Math.min(y(a), y(b))), bot = Math.min(T + ph, Math.max(y(a), y(b))); if (bot > top) { ctx.fillStyle = col; ctx.fillRect(ex, top, right - ex, bot - top); } };
      shade(r.entry, r.stop, "rgba(179,55,47,0.07)"); shade(r.entry, r.target, "rgba(27,127,75,0.07)");
      const line = (price, color) => {
        const yy = y(price); if (yy < T - 2 || yy > T + ph + 2) return;
        const ly = px(yy); ctx.strokeStyle = color; ctx.setLineDash([4, 3]);
        ctx.globalAlpha = 0.28; ctx.beginPath(); ctx.moveTo(L, ly); ctx.lineTo(ex, ly); ctx.stroke();
        ctx.globalAlpha = 1; ctx.beginPath(); ctx.moveTo(ex, ly); ctx.lineTo(right, ly); ctx.stroke(); ctx.setLineDash([]);
      };
      line(r.stop, CH.loss); line(r.entry, CH.ink); line(r.target, CH.win);
      flags.push({ p: r.stop, c: CH.loss }, { p: r.entry, c: CH.ink }, { p: r.target, c: CH.win });
    }

    // candles: body width follows the spacing, so stretching the time axis makes them wider
    const bw = Math.min(40, Math.max(1, barPx * 0.62));
    ctx.save(); ctx.beginPath(); ctx.rect(L, T - 2, pw, ph + 4); ctx.clip();
    for (let i = i0; i <= i1; i++) {
      const b = bars[i], cx = xc(i); if (cx < L - 24 || cx > L + pw + 24) continue;
      ctx.fillStyle = ctx.strokeStyle = b.close >= b.open ? CH.up : CH.down;
      const wx = px(cx); ctx.beginPath(); ctx.moveTo(wx, Math.round(y(b.high))); ctx.lineTo(wx, Math.round(y(b.low))); ctx.stroke();
      const top = Math.round(y(Math.max(b.open, b.close))), bot = Math.round(y(Math.min(b.open, b.close)));
      const bwr = Math.max(1, Math.round(bw)); ctx.fillRect(Math.round(cx - bwr / 2), top, bwr, Math.max(1, bot - top));
    }
    ctx.restore();

    // confirmation and exit markers, with labels that step aside when they would collide
    if (r && !r.pending && ei >= 0 && Number.isFinite(r.entry)) {
      const b = bars[ei], cx = xc(ei), up = dir === 1;
      if (cx >= L && cx <= L + pw) {
        const my = up ? y(b.low) + 12 : y(b.high) - 12;
        ctx.fillStyle = CH.ink; ctx.beginPath();
        if (up) { ctx.moveTo(cx, my - 5); ctx.lineTo(cx - 4.5, my + 3); ctx.lineTo(cx + 4.5, my + 3); } else { ctx.moveTo(cx, my + 5); ctx.lineTo(cx - 4.5, my - 3); ctx.lineTo(cx + 4.5, my - 3); }
        ctx.closePath(); ctx.fill();
        this.place(ctx, "Entry " + berlinHM(confirmedAt(r)), Math.min(Math.max(cx, L + 34), L + pw - 40), up ? my + 22 : my - 12, CH.ink2, "center", up ? 1 : -1);
      }
      const hitIdx = r.resolvedTime != null && (r.outcome === "win" || r.outcome === "loss") ? findBarIdxByTime(bars, r.resolvedTime) : -1;
      if (hitIdx >= 0) {
        const won = r.outcome === "win", hp = won ? r.target : r.stop, col = won ? CH.win : CH.loss, hx = xc(hitIdx), hy = y(hp);
        if (hx >= L && hx <= L + pw && hy > T && hy < T + ph) {
          ctx.fillStyle = "#fff"; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx, hy, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.lineWidth = 1;
          this.place(ctx, won ? "Take profit hit" : "Stop loss hit", Math.min(hx, L + pw - 46), hy + (won ? -12 : 20), col, "center", won ? -1 : 1);
        }
      }
    }
    // A price at the stop or the target while its candle is still open is only a hint, drawn as an empty ring.
    if (r && !r.pending && r.touching && Number.isFinite(r.entry) && bars.length) {
      const hp = r.touching === "stop" ? r.stop : r.target, col = r.touching === "stop" ? CH.loss : CH.win, tx = xc(bars.length - 1), ty = y(hp);
      if (tx >= L && tx <= L + pw && ty > T && ty < T + ph) {
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(tx, ty, 6, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
        this.place(ctx, r.touching === "stop" ? "At the stop now, candle still open" : "At the target now, candle still open", Math.min(tx, L + pw - 90), ty + (r.touching === "stop" ? 22 : -14), col, "center", r.touching === "stop" ? 1 : -1);
      }
    }
    if (levelLabel) this.place(ctx, levelLabel.s, levelLabel.x, levelLabel.y, CH.ink2, "left", 1);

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
      fy = Math.max(fy, prevY + 24); prevY = fy; flagYs.push(fy);
      const x0 = L + pw + 4, fw = R - 8;
      if (f.c) { ctx.fillStyle = f.c; ctx.fillRect(x0, fy - 9, fw, 18); this.text(ctx, fmtPrice(f.p), x0 + fw / 2, fy + 4, "#fff", "center", 13, false, false, true); }
      else { ctx.strokeStyle = CH.ink3; ctx.fillStyle = "#fff"; ctx.fillRect(x0, fy - 9, fw, 18); ctx.strokeRect(x0 + 0.5, fy - 8.5, fw - 1, 17); this.text(ctx, fmtPrice(f.p), x0 + fw / 2, fy + 4, CH.ink, "center", 13, false, false, true); }
    }
    for (const g of gridLabels) if (!flagYs.some((fy) => Math.abs(fy - g.y) < 16)) this.text(ctx, g.s, L + pw + 12, g.y + 4, CH.ink3, "left", 13, false, false, true);
    if (r && r.pending) this.text(ctx, "Waiting for confirmation", L + 8, T + 16, CH.accent, "left", 13);
    this.drawOverlay();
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
    ctx.font = "13px " + CH.family;
    const tw = ctx.measureText(s).width + 8, x0 = align === "center" ? x - tw / 2 : align === "right" ? x - tw : x - 3;
    let yy = y;
    for (let k = 0; k < 6; k++) {
      const rc = { x: x0 - 6, y: yy - 18, w: tw + 12, h: 27 };
      if (!this.rects.some((o) => rc.x < o.x + o.w && rc.x + rc.w > o.x && rc.y < o.y + o.h && rc.y + rc.h > o.y)) { this.rects.push(rc); this.text(ctx, s, x, yy, color, align, 12, false, true); return; }
      yy += (dir || 1) * 26;
    }
  }

  // ---- overlay: crosshair, axis flags, tooltip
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
    ctx.fillStyle = CH.ink; ctx.fillRect(L + pw + 4, hv.y - 9, R - 8, 18); this.text(ctx, fmtNum(price, dec), L + pw + 4 + (R - 8) / 2, hv.y + 4, "#fff", "center", 13, false, false, true);
    const v = bp(b.time), tl = `${dayLabel(v)} ${hm2(v)}`;
    ctx.font = "13px " + CH.mono; const tw = ctx.measureText(tl).width + 14;
    ctx.fillStyle = CH.ink; ctx.fillRect(Math.min(Math.max(cx - tw / 2, L), L + pw - tw), T + ph + 4, tw, 16);
    this.text(ctx, tl, Math.min(Math.max(cx, L + tw / 2), L + pw - tw / 2), T + ph + 16, "#fff", "center", 13, false, false, true);
    const r = this.row; let rTxt = "";
    if (r && !r.pending && Number.isFinite(r.entry) && r.entry !== r.stop) rTxt = `<div class="r">At cursor ${fmtPrice(price)}, ${fmtR((price - r.entry) * (r.dir || 1) / Math.abs(r.entry - r.stop))}</div>`;
    this.tip.innerHTML = `<div>${v.wd} ${dayLabel(v)} ${hm2(v)} Berlin</div><div>O ${fmtPrice(b.open)}  H ${fmtPrice(b.high)}</div><div>L ${fmtPrice(b.low)}  C ${fmtPrice(b.close)}</div>${rTxt}`;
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
        const k = Math.exp(dy * 0.006), mid = (d.lo + d.hi) / 2, half = (d.hi - d.lo) / 2 / k;
        this.setY(mid - half, mid + half);
      } else {
        const k = Math.exp(dx * 0.006), span0 = d.to - d.from, nspan = Math.max(6, span0 / k), anchor = d.from + d.fx * span0;
        this.setX(anchor - d.fx * nspan, anchor - d.fx * nspan + nspan);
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
