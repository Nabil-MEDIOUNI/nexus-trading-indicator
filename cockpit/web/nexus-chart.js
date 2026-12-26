// The chart, on TradingView's Lightweight Charts (web/vendor, v5.2.1, Apache-2.0), with the trader's TradingView theme and the
// Nexus drawings computed from the candles on the chart by engine/nexus-overlay.js, the port that equals what the indicator draws
// on TradingView (tests/nexus-overlay.test.js).
//
//   const c = NexusChart.create(element, { onStatus })
//   c.load(coin, tf)          candles from /api/candles (older ones load as you scroll back), live from the Kraken socket
//   c.setLayers({ ... })      which Nexus drawings show; c.layers is the current set
//   c.setTrade(trade | null)  a trade: its entry, stop and take profit, and the candle it was entered on
//   c.destroy()
// Like the indicator on TradingView, the drawings use the forming candle too and update as it moves.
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
  // the higher timeframes the levels and gaps come from, their colours (15m pink, 1H blue, 4H purple, Daily orange, Weekly teal)
  // and names: one place for the FVGs, the S/R channels and the liquidity levels
  const HTF_SETS = [["m15", 15 * 60000], ["h1", 60 * 60000], ["h4", 240 * 60000]];
  const HTF_TF = { 15: "216,27,96", 60: "41,98,255", 240: "156,39,176", 1440: "230,81,0", 10080: "0,121,107" };
  const HTF_NAME = { 15: "15min", 60: "1H", 240: "4H", 1440: "D", 10080: "W" };
  // the higher timeframes' levels in play: the nearest one below price (or holding it) and the nearest above, at most two (  // engine/drawn.js holds the one copy of what the chart draws, the entry read reads from it too)
  const aroundPrice = (list, lo, hi, p) => root.NexusDrawn.aroundPrice(list, lo, hi, p);
  const DEFAULT_LAYERS = { nexus: true, volume: true, liquidity: false, srchannel: false, fvg: false, swings: true, breaks: true, ema: true, sessions: true, levels: true, equal: true, table: true, rsi: false, htf: true };
  const LAYER_KEY = "nexusLwcLayers";

  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" });
  const parts = (ms) => Object.fromEntries(berlin.formatToParts(ms).map((p) => [p.type, p.value]));
  const tickFormat = (sec, type) => {
    const p = parts(sec * 1000);
    // 0 year, 1 month, 2 day of month, 3 time, 4 time with seconds (TickMarkType)
    return type === 0 ? p.year : type === 1 ? p.month : type === 2 ? String(+p.day) : `${p.hour}:${p.minute}`;
  };
  const timeFormat = (sec) => { const p = parts(sec * 1000); return `${p.weekday} ${p.day} ${p.month} '${p.year.slice(2)}  ${p.hour}:${p.minute}`; };
  // a Simulator round's chart (opts.blind): never a date, a year or a month, a new day by its weekday only, the crosshair the
  // weekday and the time (docs/simulator.md: the date stays true on the wire and is never shown)
  const blindTick = (sec, type) => { const p = parts(sec * 1000); return type === 0 || type === 1 ? "" : type === 2 ? p.weekday : `${p.hour}:${p.minute}`; };
  const blindTime = (sec) => { const p = parts(sec * 1000); return `${p.weekday} ${p.hour}:${p.minute}`; };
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
    // an item marked exact (a trade's position and exit) sits at its true minute inside its candle, as every drawing tool does
    // (xAt): the trade's lines and the position drawn by draw-tools.js land on the same pixel on any timeframe
    xFor(it, t) { return it.exact && this.owner.xAt ? this.owner.xAt(t) : this.owner.xOf(t); }
    y(p) { return this.owner.series.priceToCoordinate(p); }
    // Drawn in device pixels, like TradingView: a 1 px line is one device pixel wide and sits on the pixel grid, so it stays thin
    // and sharp on any display scale (in CSS pixels a 1 px line smeared over two device pixels on a 125 % screen).
    draw(target) {
      target.useBitmapCoordinateSpace(({ context: ctx, bitmapSize, horizontalPixelRatio: hr, verticalPixelRatio: vr }) => {
        const X = (x) => x * hr, Y = (y) => y * vr, W = bitmapSize.width;
        const lwOf = (w) => Math.max(1, Math.floor((w || 1) * hr));
        const crisp = (v, lw) => Math.round(v) + (lw % 2 ? 0.5 : 0);
        const dashOf = (d, lw) => (d === "dashed" ? [6 * hr, 4 * hr] : d === "dotted" ? [lw, 2 * lw] : []);
        const placed = [], labels = [], boxTexts = [];
        for (const it of this.items) {
          if (it.type === "label") { labels.push(it); continue; } // labels last, kept apart
          ctx.save();
          if (it.type === "box") {
            const toRight = it.extend || it.extendRight; // extend: both sides, like extend.both; extendRight: to the right edge
            const x1 = it.extend ? 0 : this.xFor(it, it.t1), x2 = toRight ? null : this.xFor(it, it.t2), y1 = this.y(it.top), y2 = this.y(it.bottom);
            if ([x1, y1, y2].some((v) => v == null) || (!toRight && x2 == null)) { ctx.restore(); continue; }
            const L = Math.round(X(x1)), R = toRight ? W : Math.round(X(x2)), T = Math.round(Y(Math.min(y1, y2))), B = Math.round(Y(Math.max(y1, y2)));
            if (R <= L) { ctx.restore(); continue; }
            if (it.alpha != null) ctx.globalAlpha = it.alpha;
            ctx.fillStyle = it.fill; ctx.fillRect(L, T, R - L, Math.max(1, B - T));
            if (it.border) { const lw = lwOf(1); ctx.strokeStyle = it.border; ctx.lineWidth = lw; ctx.setLineDash(it.dash === "dotted" ? [lw, 2 * lw] : it.dash === "dashed" ? [4 * hr, 3 * hr] : []); ctx.strokeRect(crisp(L, lw), crisp(T, lw), R - L - lw, Math.max(0, B - T - lw)); }
            if (it.middle) { const lw = lwOf(1), ym = crisp((T + B) / 2, lw); ctx.strokeStyle = it.middle; ctx.lineWidth = lw; ctx.setLineDash([4 * hr, 3 * hr]); ctx.beginPath(); ctx.moveTo(L, ym); ctx.lineTo(R, ym); ctx.stroke(); }
            if (it.text) boxTexts.push({ text: it.text, fs: (it.textSize || 10) * vr, bold: it.bold, color: it.textColor || "#000", x: R - 6 * hr, y: (T + B) / 2, alpha: it.alpha });
          } else if (it.type === "line") {
            const x1 = this.xFor(it, it.t1), x2 = it.toRight ? null : this.xFor(it, it.t2), y1 = this.y(it.p1), y2 = this.y(it.p2);
            if ([x1, y1, y2].some((v) => v == null) || (!it.toRight && x2 == null)) { ctx.restore(); continue; }
            const lw = lwOf(it.width);
            let ax = X(x1), bx = it.toRight ? W : X(x2), ay = Y(y1), by = Y(y2);
            if (Math.abs(ay - by) < 0.01) { ay = by = crisp(ay, lw); ax = Math.round(ax); bx = Math.round(bx); } // horizontal: on the pixel grid
            ctx.strokeStyle = it.color; ctx.lineWidth = lw; ctx.globalAlpha = it.alpha == null ? 1 : it.alpha;
            ctx.setLineDash(dashOf(it.dash, lw));
            ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
          } else if (it.type === "vline") {
            // a moment marked across the whole pane (the lab's day end, 2026-12-14): a dashed vertical line, its name at its foot
            const x = this.x(it.t); if (x == null) { ctx.restore(); continue; }
            const lw = lwOf(it.width), cx = crisp(X(x), lw), H = bitmapSize.height;
            ctx.strokeStyle = it.color; ctx.lineWidth = lw; ctx.setLineDash(dashOf(it.dash, lw));
            ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke();
            if (it.text) {
              ctx.setLineDash([]); ctx.font = `${11 * vr}px -apple-system, "Segoe UI", sans-serif`;
              // at the foot, clear of the legend at the top; left of the line when it would pass the pane's right edge
              const w = ctx.measureText(it.text).width, h = 16 * vr, top = H - h - 6 * vr, box = w + 8 * hr, left = cx + 4 * hr + box <= W ? cx + 4 * hr : cx - 4 * hr - box;
              ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fillRect(Math.round(left), Math.round(top), Math.round(w + 8 * hr), Math.round(h));
              ctx.fillStyle = it.color; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(it.text, left + 4 * hr, top + h / 2);
            }
          } else if (it.type === "band") {
            // the EMA channel fill: a polygon between two lines given as [{ t, a, b }]
            const pts = it.points.map((q) => [this.x(q.t), this.y(q.a), this.y(q.b)]).filter((q) => q.every((v) => v != null));
            if (pts.length > 1) {
              ctx.fillStyle = it.fill; ctx.beginPath(); ctx.moveTo(X(pts[0][0]), Y(pts[0][1]));
              for (const q of pts) ctx.lineTo(X(q[0]), Y(q[1]));
              for (let k = pts.length - 1; k >= 0; k--) ctx.lineTo(X(pts[k][0]), Y(pts[k][2]));
              ctx.closePath(); ctx.fill();
            }
          }
          ctx.restore();
        }
        // box names (the FVGs): kept apart top to bottom, on a light backing off the dashed lines, so gaps that overlap stay
        // readable (2026-10-04: the trader saw "FVG (1H)" and "FVG (4H)" drawn over each other)
        boxTexts.sort((a, b) => a.y - b.y);
        let below = -Infinity;
        this.textLayout = []; // where each name went, in CSS pixels (tests read it)
        for (const t of boxTexts) {
          ctx.save();
          ctx.font = `${t.bold ? "600 " : ""}${t.fs}px -apple-system, "Segoe UI", sans-serif`;
          const w = ctx.measureText(t.text).width, h = t.fs + 4 * vr, y = Math.max(t.y, below + h / 2 + vr);
          below = y + h / 2;
          this.textLayout.push({ text: t.text, top: (y - h / 2) / vr, bottom: (y + h / 2) / vr });
          if (t.alpha != null) ctx.globalAlpha = t.alpha;
          ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(Math.round(t.x - w - 3 * hr), Math.round(y - h / 2), Math.round(w + 6 * hr), Math.round(h));
          ctx.fillStyle = t.color; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(t.text, t.x, y);
          ctx.restore();
        }
        // labels at one price are one label, whatever layers they come from ("Liq (4H) · P4HL", the trader: "we cannot
        // have overlapping labels or levels"): the first keeps its place and colour, the others' names join it
        // Levels only, whose names all stand at the right edge. A name at its candle takes in another only where the two would touch:
        // the HL of 24 Dec 2026 went without a name, for a High of 43 days before had the very same price, far out of sight
        const NEAR = 60, byPrice = new Map(), merged = [];
        for (const it of labels) {
          const key = it.p == null || (it.until != null && !it.equal) ? null : `${it.side || ""}|${it.p}`, met = key && byPrice.get(key), hit = met && (it.side === "right" ? met[0] : met.find((o) => { const a = this.xFor(o, o.t), b = this.xFor(it, it.t); return a != null && b != null && Math.abs(a - b) < NEAR; }));
          if (hit) { if (!hit.text.split(" · ").includes(it.text)) hit.text += " · " + it.text; continue; }
          const one = Object.assign({}, it); merged.push(one); if (met) met.push(one); else if (key) byPrice.set(key, [one]);
        }
        let table; // the Nexus table's box, read once a drawing and only when a name stands at the edge
        const taken = this.owner.taken ? this.owner.taken() : []; // what the positions and the selected candles cover (draw-tools.js)
        const levels = this.levelLines = this.items.filter((l) => l.level).map((l) => ({ x1: this.xFor(l, l.t1), x2: this.xFor(l, l.t2), y: this.y(l.p1) })).filter((l) => l.x1 != null && l.x2 != null && l.y != null);
        // the dotted high and low of a session are levels too: a word keeps off them where it can (26 Dec 2026: a ChoCH lay across the PM high), and so are the edges of its box while it runs (a BOS stood on one)
        const dotted = this.items.flatMap((l) => (l.session ? [[l, l.p1]] : l.type === "box" && l.dash === "dotted" ? [[l, l.top], [l, l.bottom]] : [])).map(([l, p]) => ({ x1: this.xFor(l, l.t1), x2: this.xFor(l, l.t2), y: this.y(p) })).filter((l) => l.x1 != null && l.x2 != null && l.y != null),
          sides = this.items.filter((l) => l.type === "box" && l.dash === "dotted").flatMap((l) => [l.t1, l.t2].map((q) => ({ x: this.xFor(l, q), y1: this.y(l.top), y2: this.y(l.bottom) }))).filter((l) => l.x != null && l.y1 != null && l.y2 != null), split = (a, t, w, h, air = 2) => sides.some((l) => l.x > a - air && l.x < a + w + air && l.y1 < t + h && l.y2 > t), through = (a, t, w, h, air = 1) => dotted.some((l) => l.y > t - air && l.y < t + h + air && l.x1 < a + w && l.x2 > a);
        this.kept = this.keep || new Map(); this.keep = new Map(); // where each break's word stood beside its line, one drawing ago
        const half = (this.owner.chart ? this.owner.chart.timeScale().options().barSpacing : 6) * 0.4; // half a candle's body: wide on the daily (26 Dec 2026: the S of a BOS lay on one)
        let rails; // the lines of the breaks, read once a drawing
        let emas; // the EMA band's points, read once a drawing and only when a break's word is placed
        let slants; // the swing lines and the lines of equal highs and lows, the exactly level ones too (26 Dec 2026: a ChoCH lay across two equal lows), read once a drawing and only when a break's or an equal high's word is placed
        const hairs = []; // the pointers drawn so far
        const cuts = (q, a, t, w, h) => { let lo = 0, hi = 1; for (const [p, d, f, e] of [[q.x1, q.x2 - q.x1, a - 1, a + w + 1], [q.y1, q.y2 - q.y1, t, t + h]]) { if (!d) { if (p <= f || p >= e) return false; continue; } const m = (f - p) / d, n = (e - p) / d; lo = Math.max(lo, Math.min(m, n)); hi = Math.min(hi, Math.max(m, n)); } return lo < hi; };
        // another level or session line nearer to the word than its own price is: the word reads as that line's (26 Dec 2026: an HL stood 2 px under
        // yesterday's low, 13 px from its own candle)
        const strange = (a, t, w, h, y) => { const own = Math.max(t - y, y - t - h, 0); return [...levels, ...dotted].some((l) => Math.abs(l.y - y) > 1.5 && l.x1 < a + w - 2 && l.x2 > a + 2 && Math.max(t - l.y, l.y - t - h, 0) < own - 1); };
        // from a word to its own line. null: it stands beside it
        const hair = (a, t, w, h, x1, x2, y, near = 8) => { const f = Math.max(x1, a), e = Math.min(x2, a + w), to = f <= e ? (f + e) / 2 : x1 > a + w ? x1 : x2, from = Math.max(a - 1, Math.min(a + w + 1, to)), v = Math.max(t, Math.min(t + h, y)); return Math.hypot(to - from, y - v) > near ? { x1: from, y1: v, x2: to, y2: y } : null; };
        this.labelLayout = []; // where each label went, in CSS pixels (tests read it)
        // labels: measured and placed in CSS pixels (each moved right of one it would cover), drawn in device pixels
        for (const it of merged) {
          const x0 = this.xFor(it, it.t), y = this.y(it.p);
          if (x0 == null || y == null) continue;
          ctx.save();
          const size = it.size || 10;
          ctx.font = `${size * vr}px -apple-system, "Segoe UI", sans-serif`; ctx.fillStyle = it.color;
          const w = ctx.measureText(it.text).width / hr, h = size + 2, right = it.side === "right";
          const align = right ? "left" : it.align || "center";
          let left = right ? x0 + 4 : align === "left" ? x0 : x0 - w / 2;
          // BOS and CHoCH end before the candle that broke, which stands past the line where the word goes (24 Dec 2026: the word lay on its body)
          if (it.until != null && !it.equal) { const e = this.x(it.until), n = this.x(it.t); if (e != null && n != null) left = Math.min(left, e - (this.owner.chart ? this.owner.chart.timeScale().options().barSpacing : 6) * 0.45 - 2 - w); }
          // a level's name whose place is past the right edge stands at the edge, on its line, so a level is never a line without a
          // name (22 Dec 2026: on the live chart the names of the previous 4H and daily levels were cut off)
          const edge = W / hr - w - 4, x1 = it.pinFrom != null ? this.x(it.pinFrom) : null; let pinned = right && x1 != null && x1 < edge && left > edge;
          // left of the Nexus table when the level runs behind it, or its name would stand under it (26 Dec 2026: only the P of P4HH was seen)
          if (pinned) left = edge;
          if (right) {
            if (table === undefined) { const e = this.owner.chart ? document.getElementById("cvTable") : null, a = e && e.offsetWidth ? e.getBoundingClientRect() : null, o = a && this.owner.chart.chartElement().getBoundingClientRect(); table = a ? { left: a.left - o.left, right: a.right - o.left, top: a.top - o.top, bottom: a.bottom - o.top } : null; }
            if (table && y - h - 1 < table.bottom && (pinned ? y : y + h / 2) > table.top && left + w > table.left && left < table.right && table.left - w - 6 > (x1 == null ? 0 : x1)) { left = table.left - w - 6; pinned = true; }
          }
          const above = it.above; let top = pinned ? y - h - 1 : right ? y - h / 2 : above ? y - 3 - h : y + 3;
          // a swing's name clears the wicks beside its candle too, so does EQH or EQL: the next candle's ran through the word High (24 Dec 2026)
          const clear = (start, above) => {
            const bars = this.owner.bars || [], own = this.owner.barAt ? bars.indexOf(this.owner.barAt(it.t)) : -1; let top = start, all = start; // past the wicks, past the bodies beside it too
            for (const way of [-1, 1]) for (let k = own + (way > 0 ? 1 : 0); own >= 0 && k >= 0 && k < bars.length; k += way) {
              const bx = this.x(bars[k].time); if (bx == null || (way < 0 ? bx < left - half - 1 : bx > left + w + half + 1)) break; if (bx < left - half - 1 || bx > left + w + half + 1) continue; // the word may stand beside its own candle
              const wick = bx >= left - 1 && bx <= left + w + 1; // else only its body reaches in
              const edge = this.y(wick ? (above ? bars[k].high : bars[k].low) : above ? Math.max(bars[k].open, bars[k].close) : Math.min(bars[k].open, bars[k].close)); if (edge == null) continue;
              all = above ? Math.min(all, edge - 3 - h) : Math.max(all, edge + 3); if (wick) top = above ? Math.min(top, edge - 3 - h) : Math.max(top, edge + 3);
            }
            return Math.abs(all - start) <= 40 ? all : Math.abs(top - start) > 40 ? start : top; // a far longer wick: the name stays with its own point
          };
          if (it.swing) top = clear(top, above);
          // half a name is none: a level at the very edge of the pane shows its name once there is room for it (24 Dec 2026)
          if (right && (top < 0 || top + h > bitmapSize.height / vr)) { ctx.restore(); continue; }
          // a name at its candle that a level's line would run through stands just past that line, away from the candles (24 Dec 2026: the
          // line of PDL ran through the word BOS, then an LH and an HL lay on their candles). Past one or two lines, else on its other side
          const cut = (t) => levels.find((l) => l.y > t + 1 && l.y < t + h - 1 && l.x1 < left + w && l.x2 > left);
          if (!right) { let to = top, l = cut(to); for (let k = 0; k < 2 && l; k++) { to = it.above ? l.y - 2 - h : l.y + 2; l = cut(to); } const other = it.above ? y + 3 : y - 3 - h; if (!l) top = to; else if (!cut(other)) top = other;
            // off a session's dotted line the same way, as long as no level's line and no candle comes in for it
            if (through(left, top, w, h)) { const d = dotted.find((o) => o.y > top - 1 && o.y < top + h + 1 && o.x1 < left + w && o.x2 > left), t = it.above ? d.y - 2 - h : d.y + 2; if (!cut(t) && !through(left, t, w, h)) top = t; } }
          // the word of a break or of equal highs steps off a swing line that runs through it: the nearest free place, never later than
          // its candle and never on a candle. None within reach: it stays (24 Dec 2026: the word CHoCH lay on the line down to a Low).
          // It steps off another name the same way, and past a level only when no other place is free, its line's other side included
          // (26 Dec 2026: a CHoCH of 86.77 stood over yesterday's high, a BOS right of the newest candle)
          if (it.offLines) {
            if (!slants) slants = this.items.filter((l) => l.type === "line" && (l.p1 !== l.p2 || (l.dash === "dotted" && !l.session))).map((l) => ({ x1: this.xFor(l, l.t1), y1: this.y(l.p1), x2: this.xFor(l, l.t2), y2: this.y(l.p2) })).filter((l) => l.x1 != null && l.x2 != null && l.y1 != null && l.y2 != null && l.x2 > l.x1);
            const near = slants.filter((l) => l.x2 > left - 62 && l.x1 < left + w + 15), at = (l, x) => l.y1 + (l.y2 - l.y1) * (x - l.x1) / (l.x2 - l.x1);
            const crossed = (a, t) => near.some((l) => { const from = Math.max(l.x1, a - 1), to = Math.min(l.x2, a + w + 1); if (from >= to) return false; const y1 = at(l, from), y2 = at(l, to); return Math.max(y1, y2) > t - 1 && Math.min(y1, y2) < t + h + 1; });
            const named = (a, t, air = 0) => placed.some((o) => a < o.x2 + air && a + w > o.x1 - air && t < o.y2 && t + h > o.y1);
            const beside = (this.owner.bars || []).map((b) => ({ x: this.x(b.time), b })).filter((q) => q.x != null && q.x > left - 62 - half && q.x < left + w + 17 + half).map((q) => ({ x: q.x, y1: this.y(q.b.high), y2: this.y(q.b.low), b1: this.y(Math.max(q.b.open, q.b.close)), b2: this.y(Math.min(q.b.open, q.b.close)) }));
            // two pixels of air over and under a candle too: a word's white edge bit into a body's corner (26 Dec 2026)
            const on = (a, t) => beside.some((q) => (q.x > a - 1 && q.x < a + w + 1 && q.y1 < t + h + 2 && q.y2 > t - 2) || (q.x > a - half - 1 && q.x < a + w + half + 1 && q.b1 < t + h + 2 && q.b2 > t - 2)), run = (a, t) => levels.some((l) => l.y > t + 1 && l.y < t + h - 1 && l.x1 < a + w && l.x2 > a);
            const free = (a, t) => !crossed(a, t) && !on(a, t) && !named(a, t) && !run(a, t), beyond = (a, t, up, own = 1) => levels.some((l) => l.x1 < a + w && l.x2 > a && (up ? l.y < y - own && l.y >= t + h - 1 : l.y > y + own && l.y <= t + 1));
            // the word of a break stands beside its own line: over it, under it, or level with it before its start, whatever is nearest and free.
            // Never on a candle or a name. Dearer: an EMA under it, another level or a candle between the two, and last a swing line through it
            // (26 Dec 2026: a CHoCH of 97.16 stood under P4HL 96.41, one of 97.55 62 px down, one of 100.75 57 px left behind the rise)
            if (it.until != null) {
              const end = this.x(it.until) ?? left + w, start = Math.min(it.from != null ? this.x(it.from) ?? left : left, end); let best = null;
              if (!emas) emas = this.items.filter((l) => l.type === "band").flatMap((l) => l.points.map((q) => ({ x: this.x(q.t), a: this.y(q.a), b: this.y(q.b) }))).filter((q) => q.x != null && q.a != null && q.b != null);
              if (!rails) rails = this.items.filter((l) => l.type === "line" && l.p1 === l.p2 && !l.level && !l.session && !l.dash).map((l) => ({ x1: this.xFor(l, l.t1), x2: this.xFor(l, l.t2), y: this.y(l.p1) })).filter((l) => l.x1 != null && l.x2 != null && l.y != null);
              const railed = (a, t) => rails.some((l) => l.y > t && l.y < t + h && l.x1 < a + w && l.x2 > a); // another break's line
              const tight = (a, t) => levels.some((l) => Math.abs(l.y - y) > 1 && l.y > t - 2 && l.y < t + h + 2 && l.x1 < a + w && l.x2 > a); // a word right under a level's line rubs on it (26 Dec 2026: a BOS under yesterday's high)
              const ema = emas.filter((q) => q.x > left - 62 && q.x < left + w + 17), over = (a, t) => ema.some((q) => q.x > a && q.x < a + w && ((q.a > t && q.a < t + h) || (q.b > t && q.b < t + h)));
              const behind = (a) => beside.some((q) => q.x > a + w && q.x < start - 1 && q.y1 < y + 4 && q.y2 > y - 4);
              const take = (a, t, up, d) => {
                if (a <= 0 || t <= 0 || (best && d >= best.d) || named(a, t) || on(a, t) || run(a, t)) return;
                d += (over(a, t) ? 24 : 0) + (tight(a, t) ? 12 : 0) + (up != null && beyond(a, t, up) ? 60 : 0) + (named(a, t, 3) ? 90 : 0) + (railed(a, t) ? 24 : 0) + (a + w < start - 6 && behind(a) ? 45 : 0) + (crossed(a, t) || through(a, t, w, h, -1) ? 34 : through(a, t, w, h) ? 14 : 0) + (split(a, t, w, h, 0) ? 70 : split(a, t, w, h) ? 14 : 0) + (hairs.some((q) => cuts(q, a, t, w, h)) ? 60 : 0);
                if (best && d >= best.d) return; const q = hair(a, t, w, h, start, end, y); if (q && placed.some((o) => cuts(q, o.x1, o.y1, o.x2 - o.x1, o.y2 - o.y1))) d += 60;
                if (!best || d < best.d) best = { a, t, d };
              };
              for (let k = 0; k <= 32; k++) { // to its left in threes, then a few single pixels to its right, never past its line's end
                const dx = k <= 20 ? k * 3 : 20 - k; if (dx < 0 && left - dx + w > end + 2) break;
                const a = left - dx, off = Math.max(0, start - a - w), side = Math.abs(dx) * 0.15;
                for (let dy = 0; dy <= 60 && !(best && dy + off + side >= best.d); dy += 3) for (const other of [false, true]) { const up = !!it.above !== other; take(a, up ? y - 3 - h - dy : y + 3 + dy, up, dy + off + side + (other ? (it.equal ? 60 : 4) : 0)); }
                if (dx >= 0 && start - w - 4 - dx <= left) take(start - w - 4 - dx, y - h / 2, null, 6 + dx);
              }
              // calm in a play: the word stays where it stood beside its line while that place is free and hardly dearer than the best one
              // (26 Dec 2026: a CHoCH went over its line, 93 px away, and back within three candles)
              const key = `${it.p}|${it.until}`, was = this.kept.get(key);
              if (best && was) {
                const now = best, a = end + was.dx, t = y + was.dy, up = t + h <= y ? true : t >= y ? false : null; best = null;
                take(a, t, up, (up == null ? 6 : Math.max(0, t - y - 3, y - 3 - t - h)) + Math.max(0, start - a - w) + (up != null && up !== !!it.above ? (it.equal ? 60 : 4) : 0));
                if (!best || best.d > now.d + 20 || tight(a, t) || crossed(a, t) || through(a, t, w, h) || split(a, t, w, h) || hairs.some((q) => cuts(q, a, t, w, h)) || (up != null && beyond(a, t, up))) best = now;
              }
              if (best) { left = best.a; top = best.t; this.keep.set(key, { dx: left - end, dy: top - y }); }
            } else if (crossed(left, top) || named(left, top)) {
              let best = null;
              for (let dx = 0; dx <= 24; dx += 2) for (let dy = 0; dy <= 24; dy += 2) {
                if (best && dx + dy >= best.d) break;
                for (const other of [false, true]) {
                  const a = left - dx, up = !!it.above !== other, t = other ? (up ? y - 3 - h - dy : y + 3 + dy) : up ? top - dy : top + dy;
                  const d = dx + dy + (beyond(a, t, up, 4) ? 30 : 0) + (other ? 26 : 0);
                  if (best && d >= best.d) continue;
                  if (free(a, t)) best = { d, a, t };
                }
              }
              if (best) { left = best.a; top = best.t; }
            }
          }
          // a level's name goes past a position that covers it, its line with it. A swing's name goes over or under a letter
          // (the trader, 24 Dec 2026: "nothing overlap the other in any capacity")
          for (const b of taken) {
            if (b.way && !right) continue;
            if (left >= b.x2 || left + w <= b.x1 || top >= b.y2 || top + h <= b.y1) continue;
            if (!right) { if (b.y2 - b.y1 < 40) top = it.above ? b.y1 - h - 2 : b.y2 + 2; else if (x0 <= b.x1 + w) left = b.x1 - w - 3; continue; }
            const to = b.x2 + 6; if (to + w > W / hr) continue; // no room past it (a phone): it stays on its light backing, never on the candles
            if (!pinned) { const lw = lwOf(1), ly = crisp(Y(y), lw); ctx.strokeStyle = it.color; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(Math.round(X(x0)), ly); ctx.lineTo(Math.round(X(to - 4)), ly); ctx.stroke(); }
            left = to;
          }
          for (let k = 0; k < 8; k++) {
            const hitBox = placed.find((r) => left < r.x2 && left + w > r.x1 && top < r.y2 && top + h > r.y1);
            if (!hitBox) break;
            left = pinned || it.until != null ? hitBox.x1 - w - 5 : hitBox.x2 + 5; // a break's word never later than its candle
          }
          if (it.swing && (left < 0 || left + w > W / hr || top < 0 || top + h > bitmapSize.height / vr)) { ctx.restore(); continue; }
          placed.push({ x1: left, x2: left + w, y1: top, y2: top + h });
          // a break's word that had to move away points at its own line with a hair line, so it is never read as another level's (26 Dec 2026).
          // So does every word another line stands nearer to, a swing's name at its candle too
          let points = null;
          if (it.until != null || it.swing) {
            const b = it.until != null ? this.x(it.until) ?? left + w : x0, a = it.until != null ? Math.min(it.from != null ? this.x(it.from) ?? b : b, b) : x0;
            points = hair(left, top, w, h, a, b, y, strange(left, top, w, h, y) ? 2 : it.until != null ? 8 : 14);
            if (points) {
              const { x1, y1, x2 } = points; hairs.push(points);
              ctx.save(); ctx.globalAlpha = 0.6; ctx.strokeStyle = it.color; ctx.lineWidth = lwOf(1); ctx.beginPath(); ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x2), Y(y)); ctx.stroke(); ctx.restore();
            }
          }
          this.labelLayout.push({ id: it.until != null ? `${it.p}|${it.until}` : null, text: it.text, left, right: left + w, top, bottom: top + h, points });
          if (it.bg) { ctx.fillStyle = it.bg; ctx.fillRect(Math.round(X(left - 3)), Math.round(Y(top - 1)), Math.round((w + 6) * hr), Math.round((h + 2) * vr)); ctx.fillStyle = it.color; }
          ctx.textAlign = "left"; ctx.textBaseline = "top";
          if (!it.bg) { ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 3 * hr; ctx.lineJoin = "round"; ctx.strokeText(it.text, Math.round(X(left)), Math.round(Y(top + 1))); } // read over a candle or an EMA
          ctx.fillText(it.text, Math.round(X(left)), Math.round(Y(top + 1)));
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
      // the price scale is as wide from the first paint as the widest market's prices need (58 to 76 px, measured on every
      // market on 10 December 2026): it never grows when the candles come in, so the chart never moves (page.spec.js)
      rightPriceScale: { borderVisible: false, minimumWidth: 80, scaleMargins: { top: THEME.topMargin, bottom: THEME.bottomMargin } },
      timeScale: { borderVisible: false, barSpacing: THEME.barSpacing, rightOffset: 10, timeVisible: true, secondsVisible: false, tickMarkFormatter: opts.blind ? blindTick : tickFormat },
      localization: { timeFormatter: opts.blind ? blindTime : timeFormat },
    });
    // the view asked last counts from the moment it is asked. The library takes it only at the next painted frame and says the old one
    // until then, so of several candles in one frame (a fast play, a dark screen) only the last moved the view, and the newest candle
    // crept to the right, under the Nexus table (25 Dec 2026)
    const axis = chart.timeScale(), setAxis = axis.setVisibleLogicalRange.bind(axis); let asked = null;
    axis.setVisibleLogicalRange = (to) => { asked = { to, was: axis.getVisibleLogicalRange() }; setAxis(to); };
    const viewAsked = () => { const r = axis.getVisibleLogicalRange(); if (asked && r && asked.was && r.from === asked.was.from && r.to === asked.was.to) return asked.to; asked = null; return r; };
    const series = chart.addSeries(LWC.CandlestickSeries, { upColor: THEME.up, downColor: THEME.down, borderUpColor: THEME.border, borderDownColor: THEME.border, wickUpColor: THEME.wick, wickDownColor: THEME.wick, priceLineVisible: true, lastValueVisible: true });
    // TradingView's built-in Volume as the trader has it (read through the MCP 2026-10-03): #26a69a up, #ef5350 down, 50 percent
    // transparent, colored by the candle's own open and close, average hidden, in the price pane on its own scale (bottom quarter)
    const VOL = { up: "rgba(38,166,154,0.5)", down: "rgba(239,83,80,0.5)" };
    const volume = chart.addSeries(LWC.HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, priceLineVisible: false, lastValueVisible: false });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.75, bottom: 0 } });
    volume.setSeriesOrder(0); // behind the candles and the names: over them it paled a low's name on a tall bar (24 Dec 2026)
    const REG = typeof Indicators !== "undefined" ? Indicators : null, val = (k) => (REG ? REG.values(k) : {}); // a const of web/indicators.js: not on window
    const rgba = (hex, a) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ""); return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : hex; };
    const volOf = (b, v = val("volume")) => ({ time: Math.floor(b.time / 1000), value: b.volume || 0, color: b.close >= b.open ? (v.up ? rgba(v.up, 0.5) : VOL.up) : (v.down ? rgba(v.down, 0.5) : VOL.down) });
    const setVolume = () => { const v = val("volume"); volume.setData(shown().volume ? state.bars.map((b) => volOf(b, v)) : []); };
    const emaFast = chart.addSeries(LWC.LineSeries, { color: NX.emaFast, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    const emaSlow = chart.addSeries(LWC.LineSeries, { color: NX.emaSlow, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    let rsi = null;
    const state = { coin: null, tf: null, bars: [], idx: new Map(), ctx: {}, trade: null, loadingOlder: false, done: false, seq: 0 };
    const self = { chart, series, get layers() { return layers; }, get bars() { return state.bars; }, get coin() { return state.coin; }, get onChart() { return state.onChart || { coin: state.coin, tf: state.tf }; }, get tf() { return state.tf; }, state };
    const drawings = new Drawings(self);
    series.attachPrimitive(drawings);
    // The countdown to the candle close under the last price on the price scale, like TradingView (mm:ss, hh:mm:ss from an hour,
    // days for the week and the month), in the color of the newest candle; updated every second.
    const countdown = {
      _views: [{
        coordinate: () => { const b = state.bars[state.bars.length - 1]; const y = b ? series.priceToCoordinate(b.close) : null; return y == null ? -100 : y + 17; },
        text: () => {
          const b = state.bars[state.bars.length - 1], ms = TF_MS[state.tf]; if (!b || !ms) return "";
          const end = state.tf === "1M" ? Date.UTC(new Date(b.time).getUTCFullYear(), new Date(b.time).getUTCMonth() + 1, 1) : b.time + ms; // a month ends on the 1st
          let left = Math.max(0, Math.round((end - Date.now()) / 1000));
          const d = Math.floor(left / 86400); left -= d * 86400;
          const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), sec = left % 60, two = (x) => String(x).padStart(2, "0");
          return d ? `${d}d ${two(h)}:${two(m)}` : h ? `${two(h)}:${two(m)}:${two(sec)}` : `${two(m)}:${two(sec)}`;
        },
        textColor: () => "#ffffff",
        backColor: () => { const b = state.bars[state.bars.length - 1]; return b && b.close < b.open ? THEME.down : THEME.up; },
        visible: () => { const b = state.bars[state.bars.length - 1], ms = TF_MS[state.tf]; return !!b && !!ms && b.time + ms > Date.now() && !state.until && !(self.tagAside && self.tagAside()); },
        tickVisible: () => false,
      }],
      attached(p) { this.p = p; this.timer = setInterval(() => { if (!this.p) return; paintTag(); this.p.requestUpdate(); }, 1000); },
      detached() { clearInterval(this.timer); this.p = null; },
      updateAllViews() {}, priceAxisViews() { return this._views; },
    };
    series.attachPrimitive(countdown);
    const status = (s) => opts.onStatus && opts.onStatus(s);

    // The library numbers the slots of its time axis itself (every series adds its points to it), so the slot of the first candle
    // is asked from the library, never assumed to be 0: a line series that starts before the first candle moves it (found
    // 2026-10-03: the EMA of the map started 3 candles early and every drawing sat 3 candles left of its candle).
    const base = () => { const i = chart.timeScale().timeToIndex(Math.floor(state.bars[0].time / 1000), false); return i == null ? 0 : i; };
    // time (ms) -> x coordinate, through the slot (fractions between candles, beyond the last candle too)
    // the open of the candle n slots after t (a month is a calendar month)
    const openAfter = (t, n) => {
      if (state.tf !== "1M") return t + n * TF_MS[state.tf];
      const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1);
    };
    // the close of the candle that opens at t: a month ends with its calendar month (22 Dec 2026: a replay counted every
    // month as 30 days, so its candle showed days after the moment)
    const closeOf = (t) => openAfter(t, 1);
    // the trader: "when the crosshair ... it should show date and time down ... even after last candle, timeline should be
    // complete, check TradingView what it does", then "the timeline is not showing the remaining of the time": TradingView's time
    // axis runs on past the last
    // candle with its hours and days. The library draws its axis only over the times it holds, so a hidden series holds empty slots
    // ahead of the last candle (whitespace, no price, no scale): every candle keeps its slot, the axis, its marks and the crosshair's date and time go on.
    // Every view is set on the candles (placeView, fitCandles), never on the end of the slots.
    const future = chart.addSeries(LWC.LineSeries, { lineVisible: false, pointMarkersVisible: false, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceScaleId: "nx-future" });
    const FUTURE = 300;
    let futureTo = 0, futureFrom = Infinity;
    // from: the time the slots start after (the last candle's by default). A replay step whose candle skipped slots on a quiet
    // market lays them from just before the candle, then adds the candle on its slot, so no skipped slot stays in the axis and
    // puts the candles right of their drawings (2026-12-13, the Asia box behind its candles on ETC)
    // until: the slots reach at least that far (a step back: the axis ends where it ended)
    function setFuture(from, until) {
      const b = state.bars; futureTo = 0; futureFrom = Infinity;
      if (!b.length) { future.setData([]); return; }
      let t = from ?? b[b.length - 1].time; const out = [];
      for (let i = 0; i < FUTURE || (until && t < until); i++) { t = openAfter(t, 1); out.push({ time: Math.floor(t / 1000) }); }
      futureFrom = out.length ? out[0].time * 1000 : Infinity;
      future.setData(out); futureTo = t;
    }
    function keepFuture() { const b = state.bars; if (b.length && (!futureTo || openAfter(b[b.length - 1].time, FUTURE / 2) > futureTo)) setFuture(); }
    // a new candle moves the view on by one slot when the last candle was in view (the library did it while it had no slots ahead)
    // the replay's span (setFrame) fills the chart once, when the replay is placed: from its first candle to the span's end.
    // The chart lays out its candles one a slot and a quiet market skips candles, so the right edge is the candles shown plus
    // the slots left until the span's end, never a count of the span's slots (2026-12-13: ZEC in 2018 drifted out of its day)
    function frameView() {
      const ms = TF_MS[state.tf], b = state.bars, f = rp.frame; if (!b.length || !f) return;
      let i0 = b.findIndex((x) => x.time >= f.from); if (i0 < 0) i0 = b.length;
      const left = Math.max(0, Math.ceil((f.to - Math.max(rp.moment || 0, f.from)) / ms));
      chart.timeScale().setVisibleLogicalRange({ from: base() + i0 - 0.5, to: base() + b.length - 0.5 + left });
    }
    // a candle taken off (the backward play): the view moves back one slot exactly when a step forward from here would have
    // moved it on (followNew), so a step forward and a step back leave the view where it was
    function followBack() {
      const ts = axis, r = viewAsked(), lastL = base() + state.bars.length - 1;
      if (r && lastL >= r.from - 1 && lastL <= r.to - 1 + 0.5) ts.setVisibleLogicalRange({ from: r.from - 1, to: r.to - 1 });
    }
    function followNew() {
      const ts = axis, r = viewAsked(), lastL = base() + state.bars.length - 1;
      if (r && lastL - 1 >= r.from && lastL - 1 <= r.to + 0.5) ts.setVisibleLogicalRange({ from: r.from + 1, to: r.to + 1 });
      keepFuture();
    }
    const fitCandles = () => { const b = state.bars; if (!b.length) return; const o = base(); chart.timeScale().setVisibleLogicalRange({ from: o, to: o + b.length - 1 + 10 }); };
    // a slot (fractions too) -> x. The library's logicalToCoordinate answers 0 for a fraction of a slot (found 2026-10-03: a point
    // drawn on 15m fell between two 1H candles and every drawing collapsed to the left edge), so fractions are interpolated
    // between the two whole slots around them.
    const slotX = (L) => {
      const ts = chart.timeScale(), i = Math.floor(L), f = L - i, a = ts.logicalToCoordinate(i);
      if (a == null || f === 0) return a;
      const z = ts.logicalToCoordinate(i + 1);
      return z == null ? a : a + f * (z - a);
    };
    // time -> x, like TradingView: a moment sits on the candle that contains it (a point drawn at 10:35 on 5m is on the 10:00 candle
    // of a 1H chart, not 58 % of the way to the next one). Before the first candle and after the last, whole steps of the timeframe.
    // price alerts: the armed alerts of the open coin as dashed price lines with their names, like TradingView's; set again
    // only when the list changed
    let alertLines = [], alertSig = "", alertById = new Map();
    // an alert's line moved while its tag is dragged (the saved price changes only after the trader's yes)
    self.moveAlertLine = (id, price) => { const x = alertById.get(id); if (x) x.applyOptions({ price }); };
    // the y of a price in the chart's own box (the alert tags sit on their lines)
    self.yOfPrice = (p) => series.priceToCoordinate(p);
    self.yOfVolume = (v) => volume.priceToCoordinate(v); // the top of a volume bar
    // The newest candle scrolled out of view: the tag on the price scale is the last visible candle's close then, not the
    // price now. It goes grey, with no line and no countdown, so nobody (and no picture) reads it as the live price (23 Dec 2026)
    let aside = false;
    self.tagAside = () => aside;
    function paintTag() {
      const r = state.bars.length ? chart.timeScale().getVisibleLogicalRange() : null, now = !!r && Math.ceil(r.to) < base() + state.bars.length - 1;
      if (now === aside) return;
      aside = now; series.applyOptions({ priceLineColor: aside ? "#787b86" : "", priceLineVisible: !aside });
    }
    chart.timeScale().subscribeVisibleLogicalRangeChange(paintTag);
    // the width of the price scale at the right (the alert rows end where it starts)
    self.priceScaleWidth = () => chart.priceScale("right").width();
    self.mainPaneHeight = () => chart.panes()[0].getHeight(); // the price pane, above a lower one such as the RSI
    self.underPane = () => chart.panes().slice(1).reduce((h, p) => h + p.getHeight() + 1, chart.timeScale().height() + 1); // what stands under it: the time axis, a lower pane
    self.setAlerts = (list) => {
      const l = list || [], sig = l.map((a) => `${a.id}|${a.price}|${a.name || ""}`).join(";");
      if (sig === alertSig) return;
      alertSig = sig;
      for (const x of alertLines) series.removePriceLine(x);
      // the name sits on the chart's own alert tag (chart-view.js AlertTags: dragged, deleted), so the line carries no title
      alertLines = l.map((a) => series.createPriceLine({ price: a.price, color: "#2962ff", lineWidth: 1, lineStyle: LWC.LineStyle.LargeDashed, axisLabelVisible: true, title: "" })); // 1px (2 was too thick, the trader), longer dashes so it reads a little stronger than a drawing
      alertById = new Map(l.map((a, i) => [a.id, alertLines[i]]));
      state.alerts = l.map((a) => ({ id: a.id, price: a.price, name: a.name || "" }));
    };
    // a position's levels as price lines (the Simulator's day): the entry grey, the stop red, the target green, TradingView's
    // own colours. [{price, kind: entry|stop|target, title}], drawn again only when they change
    let levelLines = [], levelSig = "";
    state.levels = [];
    self.setLevels = (list) => {
      const l = list || [], sig = l.map((x) => `${x.kind}|${x.price}|${x.title || ""}`).join(";");
      if (sig === levelSig) return;
      levelSig = sig;
      for (const x of levelLines) series.removePriceLine(x);
      const colour = { entry: "#787B86", stop: "#f23645", target: "#089981" };
      levelLines = l.map((x) => series.createPriceLine({ price: x.price, color: colour[x.kind] || "#787B86", lineWidth: 1, lineStyle: LWC.LineStyle.Solid, axisLabelVisible: true, title: x.title || "" }));
      state.levels = l.map((x) => ({ price: x.price, kind: x.kind, title: x.title || "" }));
    };
    // the price under a y of the chart's own box (the right click's "Add alert here")
    self.priceOf = (y) => series.coordinateToPrice(y);
    self.xOf = (t) => {
      const b = state.bars; if (!b.length) return null;
      const ms = TF_MS[state.tf], o = base();
      let lo = 0, hi = b.length - 1;
      if (t < b[0].time) return slotX(o + Math.floor((t - b[0].time) / ms));
      if (t >= b[hi].time) return slotX(o + hi + Math.floor((t - b[hi].time) / ms));
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (b[m].time <= t) lo = m; else hi = m; }
      return slotX(o + lo);
    };

    // the trader: "lines/boxes/entry of position ... at the exact candle super pixel perfect accurate ... rely on 1min up to
    // weekly": a drawing's or a trade's moment at its true place inside its candle. A candle's own open time stays on the
    // candle's centre (as xOf, as TradingView); any other minute sits at its share of the candle, from its left edge (open) to its
    // right edge (close): 08:55 on a 15m chart is two thirds through the 08:45 candle, not on its centre. The Nexus layers keep
    // xOf (their points are candle times, checked against TradingView).
    self.xAt = (t) => {
      const b = state.bars; if (!b.length || !Number.isFinite(t)) return self.xOf(t);
      const ms = TF_MS[state.tf], bar = self.barAt(t);
      if (!bar || t === bar.time || t >= b[b.length - 1].time + ms || t < b[0].time) return self.xOf(t);
      const c = self.xOf(bar.time), n = self.xOf(bar.time + ms), w = n != null && c != null && n > c ? n - c : null;
      if (c == null || w == null) return c;
      return c - w / 2 + ((t - bar.time) / ms) * w;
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
    // The chart as a canvas (draw-shapes.js): a place between two candles, and in the room after the last one. A candle's own
    // open stands on the candle's middle, as above, any other minute at its share of the candle, from its left edge to its
    // right edge. `edge`: the open too stands on the left edge (a run of candles starts there)
    const slotOf = (t, edge) => {
      const b = state.bars, ms = TF_MS[state.tf], n = b.length - 1, far = (from, i) => { const k = (t - from) / ms; return i + (Number.isInteger(k) && !edge ? k : k - 0.5); };
      if (t < b[0].time) return far(b[0].time, 0);
      if (t >= b[n].time) return far(b[n].time, n);
      const x = self.barAt(t), i = state.idx.get(x.time); return t === x.time && !edge ? i : i - 0.5 + Math.min(1, (t - x.time) / ms);
    };
    const slotAt = (x) => { const ts = chart.timeScale(), l = ts.coordinateToLogical(x), x0 = l == null ? null : ts.logicalToCoordinate(l); return x0 == null || !state.bars.length ? null : l + (x - x0) / ts.options().barSpacing - base(); };
    self.xFree = (t, edge) => (state.bars.length && Number.isFinite(t) ? slotX(base() + slotOf(t, edge)) : null);
    self.timeFree = (x) => {
      const s = slotAt(x); if (s == null) return null;
      const b = state.bars, ms = TF_MS[state.tf], n = b.length - 1, l = s + 0.5, i = Math.floor(l), f = Math.max(1, Math.round((l - i) * ms)); // a minute inside the candle, never its very open
      return i < 0 ? b[0].time + i * ms + f : i > n ? b[n].time + (i - n) * ms + f : b[i].time + f;
    };
    // the open of the candle at an x, in the room after the last one the open a candle there will have
    self.slotTime = (x) => { const s = slotAt(x); if (s == null) return null; const b = state.bars, n = b.length - 1, i = Math.round(s); return i < 0 ? b[0].time + i * TF_MS[state.tf] : i > n ? openAfter(b[n].time, i - n) : b[i].time; };
    self.barNear = (x) => { const s = slotAt(x), b = state.bars; return s == null ? null : b[Math.max(0, Math.min(b.length - 1, Math.round(s)))]; };
    self.closeOf = (t) => closeOf(t);
    self.logicalOf = (t, edge) => base() + slotOf(t, edge); // a moment's place on the time scale, for a view set in slots
    const toBar = (r) => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] || 0 });
    const lw = (b) => ({ time: Math.floor(b.time / 1000), open: b.open, high: b.high, low: b.low, close: b.close });
    const fetchCandles = (coin, tf, from, to, forming, stored) => CandleClient.get(coin, tf, from, to, forming, stored); // shared, deduplicated (web/candle-client.js)

    function setBars(bars, keepView) {
      const range = keepView ? chart.timeScale().getVisibleLogicalRange() : null, added = keepView ? bars.length - state.bars.length : 0;
      state.bars = bars; state.idx = new Map(bars.map((b, i) => [b.time, i]));
      series.applyOptions({ priceFormat: { type: "price", precision: decimals(bars.length ? bars[bars.length - 1].close : 1), minMove: Math.pow(10, -decimals(bars.length ? bars[bars.length - 1].close : 1)) } });
      series.setData(bars.map(lw));
      setFuture();
      setVolume();
      if (range && added > 0) chart.timeScale().setVisibleLogicalRange({ from: range.from + added, to: range.to + added });
    }

    // ---- loading
    // replays asked while a load is on the way (startAt): woken when its candles are in, it failed, or a newer load began
    const readyWait = [];
    const wakeReplays = () => { for (const r of readyWait.splice(0)) r(); };
    const PAGE = 1500, REPLAY_WARM = 2000; // REPLAY_WARM: the candles before a replay's moment. The equal highs lean on an average that remembers its first candle (26 Dec 2026)
    // o.around: open centred on that moment (an old trade's entry); o.until: the chart ends there (a closed trade, no live candles)
    // Where the trader is looking, to keep it across a timeframe switch like TradingView: the time at the right edge and how many
    // candles fit (the candle spacing), or "live" when the newest candle is in view.
    function viewNow() {
      const b = state.bars, lr = chart.timeScale().getVisibleLogicalRange();
      if (!b.length || !lr) return null;
      const right = lr.to - base();
      if (right >= b.length - 1) return { live: true, width: lr.to - lr.from };
      return { live: false, time: b[Math.max(0, Math.floor(right))].time, width: lr.to - lr.from };
    }
    // Put the view back where the trader was: the same moment at the right edge and the same candle spacing, or the live edge.
    // Always after render(): the EMA, volume and RSI series share the time axis with the candles, so the slots are only right
    // once every series holds the new candles (positioning before that put the view days off, then a jump; found 2026-10-03).
    // bars: the candles the view is placed on; called BEFORE they are set when they replace others (the library keeps the visible
    // range across a data swap and applies a range set afterwards one frame late: set first, both land in the same frame)
    function placeView(view, bars = state.bars, o0 = base()) {
      const ts = chart.timeScale(), b = bars;
      if (!b.length) return;
      // no view: as after Reset chart view, the chart's own candle width and 10 candles of room on the right
      if (!view || view.live) { const w = view ? view.width : ts.width() > 0 ? ts.width() / THEME.barSpacing : 150; ts.setVisibleLogicalRange({ from: o0 + b.length - w + 10, to: o0 + b.length + 10 }); return; }
      let i = 0; for (let lo = 0, hi = b.length - 1; lo <= hi;) { const m = (lo + hi) >> 1; if (b[m].time <= view.time) { i = m; lo = m + 1; } else hi = m - 1; }
      ts.setVisibleLogicalRange({ from: o0 + i - view.width, to: o0 + i });
    }
    // the other series (EMA, volume, RSI) emptied before new candles go in: the candles alone then define the time axis, so the
    // slots are the candles' indexes at once and the view lands right in the same frame (no frame on the old slots)
    function clearSeries() { future.setData([]); futureTo = 0; emaFast.setData([]); emaSlow.setData([]); volume.setData([]); if (rsi) for (const x of rsi.all) x.setData([]); }
    // merge newer candles quietly (the full answer after a quick paint, or after the page comes back), the view stays put
    // forming: more ends with the full answer's forming candle, which takes the place of the one on the chart (a week, a month
    // or a futures market: the quick paint's forming candle is built from the stored minutes only). The prices seen on the
    // chart since stay in its high and low
    function mergeBars(more, forming) {
      const n = state.bars.length, cur = n ? state.bars[n - 1] : null, f = forming && cur ? more.find((x) => x.time === cur.time) : null;
      if (!n) {
        // the stored answer had none, a market the first load has not reached yet: Kraken's candles are the chart, placed
        // as a chart just opened (2026-12-09, the walk of a fresh clone: it read the time of a last candle that was not there)
        if (!more.length) return false;
        placeView(null, more, 0);
        setBars(more, false);
        render();
        chart.priceScale("right").applyOptions({ autoScale: true });
        status({ loading: false, text: "" });
        requestAnimationFrame(() => requestAnimationFrame(healView));
        return true;
      }
      let swapped = false;
      if (f && (f.open !== cur.open || f.high !== cur.high || f.low !== cur.low || f.close !== cur.close || f.volume !== cur.volume)) {
        const c = Object.assign({}, f, { high: Math.max(f.high, cur.high), low: Math.min(f.low, cur.low) });
        state.bars[n - 1] = c; series.update(lw(c)); swapped = true;
      }
      const have = new Set(state.bars.map((x) => x.time)), add = more.filter((x) => !have.has(x.time));
      if (!add.length) { if (swapped) { setVolume(); render(); } return swapped; }
      const view = viewNow(), last = state.bars[state.bars.length - 1].time, merged = state.bars.concat(add).sort((a, z) => a.time - z.time);
      if (add.every((x) => x.time > last)) {
        // only newer candles: every slot on screen stays where it is, so the view is not touched (no frame where a click lands on
        // the wrong candle); at the live edge it follows the new candles, like TradingView
        const lr = chart.timeScale().getVisibleLogicalRange();
        setBars(merged, false); render();
        if (view && view.live && lr) chart.timeScale().setVisibleLogicalRange({ from: lr.from + add.length, to: lr.to + add.length });
        return true;
      }
      placeView(view, merged, base());
      setBars(merged, false);
      render();
      return true;
    }
    // the page came back (another tab, the computer woke up): the newest candles and the higher timeframes, nothing moves
    self.refresh = async () => {
      const b = state.bars, seq = state.seq; if (!b.length || rp.on) return;
      const ms = TF_MS[state.tf], from = b[b.length - 1].time - 3 * ms;
      // a chart with no socket candles (weekly, monthly, a futures market) takes the answer's forming candle too: nothing else replaces it
      const own = !WS_TF[state.tf] || (typeof NexusMarkets !== "undefined" && NexusMarkets.isFutures(state.coin));
      try { const { bars } = await fetchCandles(state.coin, state.tf, from, Date.now() + ms, own); if (seq === state.seq) { mergeBars(bars, own); loadContext(); } } catch (e) { /* the next candle from the socket fills it */ }
    };
    self.load = async (coin, tf, o = {}) => {
      // a replay keeps its moment and its play across a timeframe switch (the trader looks deeper without losing the place)
      // a chart of the past stays one: asked with an end in the past, or a replay on one kept across a switch (2026-10-04: the
      // replay's reach, the moment plus 400 candles, capped at now, made a review chart live, its higher timeframes from today)
      // o.fresh: another trade (Reviews): nothing of the replay before is kept
      const pending = !o.fresh && !rp.on && state.pendingWas && coin === state.coin ? state.pendingWas : null; // a replay a load in progress was to place
      const keepPast = (Number.isFinite(o.until) && o.until < Date.now()) || (!o.fresh && (rp.on || pending) && state.live === false && coin === state.coin);
      // another coin keeps the replay and its moment, as another timeframe does (22 Dec 2026: it ended the replay and jumped to now)
      const other = !!state.coin && coin !== state.coin && rp.on; // a page's first chart is no other coin
      const was = !o.fresh && rp.on && state.bars.length ? { t: rp.moment, playing: !!rp.timer, backward: rp.dir < 0, speed: rp.speed || 1 } : pending ? pending : Number.isFinite(o.replayAt) ? { t: o.replayAt, playing: false, speed: 1 } : null;
      const now = Date.now(); // one now for the whole load
      if (was) o = Object.assign({}, o, { until: Math.min(now, Math.max(o.until || 0, was.t + 400 * TF_MS[tf])) });
      state.pendingWas = was; // until this load places it: a switch meanwhile keeps it
      if (rp.on) { clearInterval(rp.timer); rp.timer = 0; rp.dir = 0; rp.on = false; rp.all = null; rp.ctxAll = null; if (opts.onReplay) opts.onReplay(self.replay.state()); } // a new coin or timeframe ends the replay
      const keep = o.view && !Number.isFinite(o.view.gap) ? o.view : o.keepView && state.tf && state.tf !== tf ? viewNow() : null; // a timeframe switch keeps the view; o.view: the view the trader left this chart with (a change of tab and back)
      const seq = ++state.seq; state.failed = null;
      rp.moved = false;
      wakeReplays(); // a replay waiting for the load before sees the newer one and gives way
      rp.centre = !!o.centre;
      Object.assign(state, { coin, tf, ctx: {}, done: false, ready: null, full: null }); // full: the drawings are made with every higher timeframe (the quick paint has the stored ones only)
      chart.timeScale().applyOptions({ fixLeftEdge: false });
      status({ loading: true, text: `Loading ${coin} ${tf}…` });
      const ms = TF_MS[tf];
      const end = o.until ? Math.min(now, o.until) : now, live = (!o.until || o.until >= now) && !keepPast && !(was && was.t + 400 * ms < now); // a replay on a chart of the past stays on the past after a switch (2026-10-04: a review switched to 1h became a live chart)
      // was: a replay of the past reads the past alone. Two readings of the clock decided it before, so four of five loads of a
      // playground day asked for every candle up to today as well, and on a busy desk the page stayed blank over two seconds
      // behind them (22 Dec 2026)
      state.end = end;
      state.live = live; // a chart of the past (a closed trade, the review page) never takes the live feed, not even after a replay
      let from = o.around && end - o.around > (PAGE / 2) * ms ? o.around - (PAGE / 2) * ms : end - PAGE * ms;
      if (keep && !keep.live && keep.time - 300 * ms < from && end - (keep.time - 300 * ms) < 4800 * ms) from = keep.time - 300 * ms; // reach back to it
      // a replay's moment always inside the candles asked, with history before it (2026-12-14, the stress run on the lab's days:
      // a cut a week after the day put the window's start after the moment. The replay stood on candles of the days after, and
      // they showed until the next placement: the future flashed on a blind day)
      if (was && was.t - REPLAY_WARM * ms < from) from = Math.max(0, was.t - REPLAY_WARM * ms);
      // o.span: a range asked for (the bottom bar's 6M): its candles are in, with some history before them
      if (o.span) from = Math.max(0, Math.min(from, Math.max((was ? was.t : end) - o.span - 300 * ms, end - 4800 * ms)));
      try {
        // the closed candles come from the local history at once; the live candle arrives with the socket's snapshot (a timeframe
        // without a socket, week and month, asks for it here)
        // candles (stored ones at once, no wait on Kraken) and the higher timeframes are prepared together and swapped in one frame:
        // the old coin's or timeframe's drawings never show on the new candles, and nothing appears in pieces
        // 2026-11-18: every live chart takes the quick path. A week, a month and a futures market have no candles on the socket:
        // their forming candle comes in the stored answer (built from the stored minutes, at once) and again, whole, in the full one
        const to = Math.min(end + ms, from + 4900 * ms), quick = live, ownForming = live && (!WS_TF[tf] || (typeof NexusMarkets !== "undefined" && NexusMarkets.isFutures(coin)));
        // a chart of the past ends where its own candles end, and its higher timeframes end there too (22 Dec 2026: a day of 2020
        // asked with no end took its 4H and daily candles from today. The replay cut every one of them as the future, so the
        // previous 4H and daily levels, the 1H swings and the higher timeframes' gaps never showed)
        if (!live) state.end = Math.min(end, to - ms);
        // a replay's forming candle comes with them: the first drawing is already the one at the moment (2026-10-04: it came ~50 ms
        // later, so every switch drew the Nexus layers twice and they moved under the trader's eyes)
        const open = was ? CandleClient.openAt(tf, was.t) : 0;
        const [{ bars }, ctx, forming] = await Promise.all([fetchCandles(coin, tf, from, to, ownForming, quick), fetchContext(coin, tf, from, quick, live ? undefined : state.end), was ? CandleClient.formingAt(coin, tf, open, was.t).catch(() => null) : null]);
        if (seq !== state.seq) return;
        state.ctx = ctx;
        // the library shows new data at once but applies a new visible range one frame later: a picture of the chart as it was
        // covers those frames, so there is never a frame of the new candles in the old place nor a blank one (2026-10-04: the chart
        // used to fade to nothing for two frames on every switch, the trader saw it as the chart going blank)
        freeze();
        clearSeries();
        // the view first (in the new candles' slots: they start at 0 once the other series are empty), then the candles
        if (!(o.around && !live)) placeView(keep && !keep.live && bars.length && keep.time >= bars[0].time ? keep : keep ? { live: true, width: keep.width } : null, bars, 0);
        setBars(bars, false);
        state.onChart = { coin, tf }; // whose candles are on the chart now: the legend names these, not the ones still loading
        state.barsSeq = seq; // the load whose candles these are (loadOlder adds only to them)
        if (o.around && !live) self.scrollToTime(o.around);
        feed.setChart(live && WS_TF[tf] ? coin : null, WS_TF[tf] || "1m");
        feed.setWatch(live ? [coin] : []);
        // the other coin has no candle before the moment (it was listed later): no replay there, its live chart
        if (was && other && !(bars.length && closeOf(bars[0].time) <= was.t)) { state.pendingWas = null; if (opts.onNoReplay) opts.onNoReplay(coin); return self.load(coin, tf, { fresh: true }); }
        if (was && bars.length) {
          const i = lastClosed(bars, was.t), ok = closeOf(bars[Math.max(1, i)].time) <= open; // a quiet stretch before the forming candle is no gap
          startHere(was.t, ok ? forming : null, (o.view && Number.isFinite(o.view.gap) && o.view) || !!o.fresh); // draws once, at the moment
          state.pendingWas = null;
          if (!ok && was.t > closeOf(bars[Math.max(1, i)].time)) self.replay.startAt(was.t); // the candles have a gap there: the forming one follows
          if (was.playing) { if (was.backward) self.replay.playBack(was.speed); else self.replay.play(was.speed); }
        } else render(); // the drawings and the other series, on the candles' own slots
        if (o.span) self.showLast(o.span);
        // A chart just opened (another coin, another trade, the first load) is as after Reset chart view: its price scale fits
        // its own candles, whatever the trader had dragged on the chart before (2026-10-05). A view found again (o.view) and a
        // timeframe switch keep what the trader set.
        if (o.fresh && !o.view) chart.priceScale("right").applyOptions({ autoScale: true });
        status({ loading: false, text: bars.length ? "" : `No ${tf} candles for ${coin}.` });
        state.ready = `${coin}|${tf}`;
        wakeReplays();
        if (!quick) state.full = state.ready;
        if (opts.onReady) opts.onReady();
        requestAnimationFrame(() => requestAnimationFrame(healView)); // never an empty chart (the range lands a frame late)
        if (quick) loadContext(); // the forming higher-timeframe candles (the live leg), a moment later
        // the full answer (Kraken asked for what the stored history has not reached yet) merges in quietly
        if (quick) fetchCandles(coin, tf, from, to, ownForming).then(({ bars: full }) => { if (seq === state.seq && !rp.on && full.length) mergeBars(full, ownForming); }, () => {});
      } catch (err) {
        if (seq !== state.seq) return;
        state.failed = `${coin}|${tf}`; wakeReplays();
        // the last coin's candles never stay under the new name (2026-10-13: ETHUSD on the button, JTO's candles drawn); the
        // chart is empty, says which candles did not come, and offers to try again
        freeze(); clearSeries(); setBars([], false); state.ctx = {}; state.onChart = { coin, tf }; render(); uncover(); if (opts.onRender) opts.onRender(); // the legend names what is there: nothing
        status({ loading: false, error: true, text: "Did not load.", title: `${coin} ${tf}: ${err.message}`, retry: () => self.load(coin, tf, o) }); // short: the coin stands on the button beside it, the bar is full at 1024px
      }
    };
    // a picture of the chart laid over it until the next frames are drawn on the new data
    // The chart changes hands (the Chart tab's chart and a review's are one chart, chart-view.js): from the moment the new
    // owner's lines and name are set until its candles are in and placed, the chart is covered, with the picture of this owner's
    // chart as it was left when there is one of this size, else a plain surface. Never one chart dressed as the other
    // (2026-10-05: for about 300 ms the Chart tab's candles stood in the review, the price scale stretched to fit both).
    let coverEl = null, coverTimer = 0;
    function uncover() { clearTimeout(coverTimer); if (coverEl) { coverEl.remove(); coverEl = null; } }
    self.shot = () => { if (!state.bars.length) return null; try { const c = chart.takeScreenshot(); c.dataset.w = chart.timeScale().width() + chart.priceScale("right").width(); return c; } catch (e) { return null; } };
    self.cover = (pic) => {
      uncover();
      const c = document.createElement("div"); c.className = "cv-cover";
      Object.assign(c.style, { position: "absolute", left: "0", top: "0", right: "0", bottom: "0", zIndex: "5", background: "#fff", pointerEvents: "none", overflow: "hidden" });
      if (pic && Math.abs(+pic.dataset.w - el.clientWidth) <= 2) { Object.assign(pic.style, { position: "absolute", left: "0", top: "0", width: el.clientWidth + "px", height: el.clientHeight + "px" }); c.appendChild(pic); }
      el.appendChild(c); coverEl = c; coverTimer = setTimeout(uncover, 3000); // a load that fails still gives the chart back
    };
    self.viewNow = () => viewNow();
    self.priceAuto = () => chart.priceScale("right").options().autoScale;
    // the view asked and not painted yet, null once the chart stands on it: where a thing stands on the screen is not known before
    self.viewWaits = () => { const v = viewAsked(), r = axis.getVisibleLogicalRange(); return v && r && Math.abs(v.from - r.from) + Math.abs(v.to - r.to) > 0.5 ? v : null; };
    self.replayView = () => { const lr = viewAsked(); return rp.on && lr ? { width: lr.to - lr.from, gap: lr.to - (base() + rp.i) } : null; };
    function freeze() {
      const old = el.querySelector(".cv-freeze"); if (old) old.remove();
      if (coverEl) { const c = coverEl; coverEl = null; clearTimeout(coverTimer); requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => c.remove()))); return; } // the cover is the picture: off with the new candles in place
      if (!state.bars.length && !series.data().length) return; // nothing drawn yet: nothing to cover
      let shot = null; try { shot = chart.takeScreenshot(); } catch (e) { return; }
      shot.className = "cv-freeze";
      Object.assign(shot.style, { position: "absolute", left: "0", top: "0", width: el.clientWidth + "px", height: el.clientHeight + "px", zIndex: "5", pointerEvents: "none" });
      el.appendChild(shot);
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => shot.remove())));
    }
    async function loadOlder(most = PAGE) {
      // 2026-11-18: only to the candles of the load in progress. While a load swaps the candles, the ones on the chart are the
      // coin's before (the stress run: DOGE's weekly candles got ETH's older ones in front, out of order)
      if (state.loadingOlder || state.done || !state.bars.length || state.barsSeq !== state.seq) return;
      state.loadingOlder = true;
      const seq = state.seq, ms = TF_MS[state.tf], first = state.bars[0].time;
      try {
        const { bars } = await fetchCandles(state.coin, state.tf, first - Math.min(most, 4900) * ms, first - 1, false);
        if (seq !== state.seq || state.barsSeq !== seq || !state.bars.length || state.bars[0].time !== first) return; // another load, or other candles meanwhile
        // the start of the coin's history: like TradingView, the chart stops at its oldest candle instead of scrolling into nothing
        if (!bars.length) { state.done = true; chart.timeScale().applyOptions({ fixLeftEdge: true }); return; }
        const older = bars.filter((b) => b.time < first);
        if (rp.on) { rp.all = older.concat(rp.all); rp.i += older.length; }
        setBars(older.concat(state.bars), true);
        await loadContext();
      } finally { state.loadingOlder = false; }
    }
    // older candles are asked for well before the left edge is reached, so a fast drag never runs into an empty chart
    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (r && state.bars.length && r.from - base() < 300) loadOlder(); });

    // the candles of the higher timeframes the Nexus indicator asks for: 1H (the structure below 1H, with the 1H swing warm-up
    // before the first chart candle), 4H, Daily and Weekly (the previous-period levels). The forming candle is included.
    const CTX_WARM_H = 450, WARM = 1000; // WARM: the candles of a higher timeframe a live chart has (CandleClient.recent)
    // ---- replay, like TradingView's Bar Replay: the chart ends at a chosen candle and moves forward one candle at a time. Every
    // drawing is computed from the candles up to it, and the higher timeframes are cut there too (their candle that is still
    // open then is built from the chart's own candles), so the chart shows exactly what each drawing knew at that moment.
    const rp = { on: false, all: null, ctxAll: null, i: 0, timer: 0, speed: 1, noMore: false, ext: null, moment: null, partial: null, tok: 0, live: false, limit: null, start: null, frame: null, dir: 0, glide: null }; // dir: the play's way, 1 forward, -1 backward, 0 paused // start: the first moment the replay may go back to (setStart, the lab's bridge: the day's 00:00)
    // the replay's edge: the present, or a Simulator day's moment (setLimit): never a candle past it
    const edge = () => (rp.limit != null ? Math.min(rp.limit, Date.now()) : Date.now());
    // the next candles of the chart's timeframe and of its higher timeframes, when the replay nears the end of what it holds: a
    // replay goes on through the whole history (the trader, 2026-10-04: "don't limit me")
    function extendReplay() {
      if (rp.ext || !rp.on || rp.noMore) return;
      const ms = TF_MS[state.tf], last = rp.all[rp.all.length - 1], seq = state.seq, from = closeOf(last.time), to = from + 1000 * ms;
      rp.ext = Promise.all([fetchCandles(state.coin, state.tf, from, to, false), fetchContext(state.coin, state.tf, from, false, to)]).then(([{ bars }, ctx]) => {
        if (seq !== state.seq || !rp.on) return;
        const add = bars.filter((b) => b.time > last.time);
        if (!add.length) {
          rp.noMore = true;
          // a Simulator day's edge is final: no candle up to it means the market was quiet, and the clock moves on to it, so
          // the day reads as at its latest candle, never as looking back (fix-002: ALGO had no trade 09:00 to 11:00 Berlin)
          if (rp.limit != null && rp.i >= rp.all.length - 1) { const at = edge() - (edge() % MIN); if (at > rp.moment) rp.moment = at; }
        } else rp.all = rp.all.concat(add);
        for (const [k, list] of Object.entries(ctx)) { const cur = (rp.ctxAll && rp.ctxAll[k]) || [], lt = cur.length ? cur[cur.length - 1].time : -Infinity; rp.ctxAll = Object.assign({}, rp.ctxAll, { [k]: cur.concat(list.filter((x) => x.time > lt)) }); }
        if (opts.onReplay) opts.onReplay(self.replay.state());
      }, () => {}).finally(() => { rp.ext = null; });
    }
    // the trader: "it didn't show the stop loss hit and the play stops, I cannot play it anymore". Past the last closed
    // candle the replay goes on a minute at a time: the candle forming then is built from the 1m candles up to the moment, and
    // at the present it waits for the next minute (Play keeps going), so a trade stopped inside a forming candle shows its stop.
    // A candle that closed meanwhile joins the closed ones.
    async function tail() {
      if (rp.tailing || !rp.on) return;
      const ms = TF_MS[state.tf], last = rp.all[rp.i], open = closeOf(last.time), now = edge();
      // a Simulator day's edge (rp.limit) is final: a candle that closes at it is a closed one, and its forming candle goes to the
      // edge at once (the present needs a minute's margin, the stored minutes are behind it)
      const lim = rp.limit != null;
      // a candle closed since: fetch it as a closed one. None came (rp.noMore: a quiet market): the forming one is built below
      if (rp.i >= rp.all.length - 1 && closeOf(open) <= now - (lim ? 0 : MIN) && !rp.noMore) { rp.noMore = false; extendReplay(); return; }
      const next = lim ? now - (now % MIN) : Math.min(now - (now % MIN), Math.max(rp.moment, open) + MIN);
      if (!(next > rp.moment)) return; // the present: the next minute is not there yet
      rp.tailing = true;
      const seq = state.seq, tok = rp.tok;
      try {
        // from the 1m candles (formingAt builds from the next lower timeframe, whose candle may not have closed yet)
        const { bars } = await CandleClient.get(state.coin, "1m", open, next, false).catch(() => ({ bars: [] })); let l = bars.filter((x) => x.time >= open && x.time + MIN <= next), pOpen = open;
        if (l.length) {
          // after a quiet stretch the forming candle is the one of the newest minute. A minute of a candle that closed since: that candle is fetched
          const period = (x) => CandleClient.openAt(state.tf, x.time);
          if (l.some((x) => closeOf(period(x)) <= now - (lim ? 0 : MIN))) { rp.noMore = false; rp.tailing = false; extendReplay(); return; }
          pOpen = Math.max(open, period(l[l.length - 1])); l = l.filter((x) => x.time >= pOpen);
        }
        const p = l.length ? { time: pOpen, open: l[0].open, high: Math.max(...l.map((x) => x.high)), low: Math.min(...l.map((x) => x.low)), close: l[l.length - 1].close, volume: l.reduce((a, x) => a + (x.volume || 0), 0) } : await CandleClient.formingAt(state.coin, state.tf, open, next).catch(() => null); // no 1m: the next lower timeframe
        if (seq !== state.seq || tok !== rp.tok || !rp.on) return;
        if (!p) { rp.moment = next; if (opts.onReplay) opts.onReplay(self.replay.state()); return; } // no candle closed inside it yet: the clock moves on
        if (rp.partial) state.bars.pop();
        rp.partial = p; rp.moment = next;
        state.bars.push(p); state.idx.set(p.time, state.bars.length - 1); series.update(lw(p)); if (shown().volume) volume.update(volOf(p)); followNew();
        state.ctx = cutCtx(); render();
        if (opts.onReplay) opts.onReplay(self.replay.state());
      } catch (e) { /* the next step asks again */ } finally { rp.tailing = false; }
    }
    const SPAN = { m15: 15 * MIN, h1: 60 * MIN, h4: 240 * MIN, d: 1440 * MIN, w: 10080 * MIN };
    const periodStart = (t, span) => (span === 10080 * MIN ? Math.floor((t - 4 * 1440 * MIN) / span) * span + 4 * 1440 * MIN : Math.floor(t / span) * span);
    function cutCtx() {
      const out = {}, b = state.bars, last = b[b.length - 1]; if (!last) return out;
      const end = closeOf(last.time);
      for (const [k, list] of Object.entries(rp.ctxAll || {})) {
        const span = SPAN[k], start = periodStart(last.time, span);
        let closed = (list || []).filter((x) => x.time + span <= end && x.time < start);
        if (k !== "h1" && closed.length > WARM) closed = closed.slice(-WARM); // as many as the live chart has (the 1H runs along the whole chart)
        let inside = b.filter((x) => x.time >= start); // the open higher-timeframe candle, from the chart's candles so far
        // the chart does not reach the period's start (1m in the evening holds no morning): the hours before its first candle
        // come from the finer higher timeframes, whole candles that closed before it (22 Dec 2026, the black box: the day's
        // candle had lost its first hours, its open, high and low were wrong)
        if (b[0].time > start) {
          const before = []; let t = start;
          for (const f of ["h4", "h1", "m15"]) { const fs = SPAN[f]; if (fs < span) for (const x of (rp.ctxAll[f] || [])) if (x.time >= t && x.time < b[0].time && x.time + fs <= end) { before.push(x); t = x.time + fs; } }
          inside = before.sort((x, y) => x.time - y.time).concat(inside.filter((x) => x.time >= t)); // a finer candle that reaches into the chart stands for the chart's candles under it
        }
        if (inside.length) closed.push({ time: start, open: inside[0].open, high: Math.max(...inside.map((x) => x.high)), low: Math.min(...inside.map((x) => x.low)), close: inside[inside.length - 1].close, volume: inside.reduce((a, x) => a + (x.volume || 0), 0) });
        out[k] = closed;
      }
      return out;
    }
    // the replay's clock (2026-10-04: it used to be the close of the last finished candle, so a switch to a higher timeframe moved
    // it back, 14:45 became 12:00 on 4h). rp.moment is the moment; on a timeframe whose candle is still forming then, the forming
    // candle is built from a lower timeframe up to the moment, like TradingView's replay.
    const lastClosed = (all, moment) => { const ms = TF_MS[state.tf]; let i = 0; for (let k = 0; k < all.length; k++) if (closeOf(all[k].time) <= moment) i = k; return i; };
    // place(i, moment, partial): candle i is the last closed one, partial the candle forming at the moment (fetched before: one draw)
    // fresh: a trade just opened shows at the chart's own candle width, whatever was on the chart before (2026-10-05: it took the
    // candle width left over from the Chart tab's wider chart, so the same trade looked different after every change of tab);
    // otherwise the trader's zoom stays (a timeframe switch, Back to the entry)
    // fresh as { width, gap }: the view the trader left this review with (a change of tab and back, self.replayView)
    function place(i, moment, partial, fresh) {
      const ts = chart.timeScale(), lr = ts.getVisibleLogicalRange(), px = ts.width(), left = fresh && typeof fresh === "object" ? fresh : null;
      // rp.centre (a review's chart): the moment in the middle, clear of the Nexus table in the corner (the trader, 2026-10-05:
      // "the table hides the position"); else 20 candles of room on the right, like TradingView's replay
      // a chart placed while its box has no width yet (a trade opened before its panel is laid out) got a view of 0 candles
      // and stayed empty until Reset chart: never fewer than 20 candles, and healView() places it again once the box has a size
      const width = Math.max(20, left ? left.width : fresh && px > 0 ? px / THEME.barSpacing : lr ? lr.to - lr.from : 120), gap = left ? left.gap : rp.share && state.coin === "BLIND" ? width * rp.share : rp.centre ? width / 2 : 20;
      rp.on = true; rp.i = Math.max(1, i); rp.noMore = false; rp.partial = partial || null; rp.moment = moment; rp.tok++; feed.setChart(rp.live && WS_TF[state.tf] ? state.coin : null, WS_TF[state.tf] || "1m");
      replayShow(true);
      if (rp.frame) { frameView(); return; } // a replay held to one span (setFrame, the lab's bridge: the example's day)
      // a blind day opens in the wide view its lessons have, seven pixels a candle, the newest near 70 percent (the critic, 26 Dec 2026)
      const open = opts.blind && state.coin === "BLIND" && !left && (fresh === true || !rp.share) && px > 0 ? self.lastView(190 * TF_MS[state.tf], 0.4) : null; if (open) { rp.share = (open.to - rp.i) / (open.to - open.from); /* a later start keeps the newest there */ chart.timeScale().setVisibleLogicalRange({ from: base() + open.from, to: base() + open.to }); return; }
      chart.timeScale().setVisibleLogicalRange({ from: base() + rp.i - width + gap, to: base() + rp.i + gap });
    }
    // a replay takes the candles on the chart. On a live chart scrolled back, the higher timeframes hold today's last ones only: the
    // ones of the candles he scrolled to are asked for, else a replay started there has no 4H or daily candle before it
    function enter() {
      if (rp.on) return;
      rp.all = state.bars.slice(); rp.ctxAll = state.ctx;
      if (state.live !== false && state.bars.length > PAGE + 1) loadContext(true);
    }
    function startHere(moment, partial, fresh) {
      enter();
      place(lastClosed(rp.all, moment), moment, partial, fresh);
    }
    // more: other candles follow in the same step. The drawings are made once, at the last one (24 Dec 2026)
    function replayShow(full, more) {
      const cut = rp.all.slice(0, rp.i + 1);
      if (rp.partial) cut.push(rp.partial);
      if (full) setBars(cut, false);
      else {
        const c = cut[cut.length - 1], prev = state.bars[state.bars.length - 1];
        if (prev && c.time > prev.time && c.time !== openAfter(prev.time, 1)) setFuture(openAfter(c.time, -1)); // skipped slots
        state.bars.push(c); state.idx.set(c.time, state.bars.length - 1); series.update(lw(c)); if (shown().volume) volume.update(volOf(c)); followNew();
      }
      if (more) return;
      state.ctx = cutCtx(); render();
      if (opts.onReplay) opts.onReplay(self.replay.state());
    }
    // one candle back, drawn as a step forward is: the last candle taken off the series (the forming one first, so the moment
    // goes to its open), the higher timeframes cut again and the drawings made at the earlier moment. No fetch and no full
    // redraw, so the backward play keeps the speed of the forward one (the trader, 2026-12-14: "same as moving forward in all
    // aspects, drawings speed etc."). Answers "moved", "wait" (older candles on the way) or "start" (nothing earlier to show)
    function stepBack() {
      if (!rp.on || rp.moment == null || !state.bars.length) return "start";
      const ms = TF_MS[state.tf];
      if (rp.i < 300 && !state.done) loadOlder(); // ahead of the left end, as the forward play fetches ahead of the right one
      const to = rp.partial ? rp.partial.time : rp.i > 1 ? closeOf(rp.all[rp.i - 1].time) : null;
      if (to == null) return state.done ? "start" : "wait";
      if (rp.start != null && to < rp.start) { if (rp.moment > rp.start) self.replay.startAt(rp.start); return "start"; } // the lab's first moment
      rp.tok++; // a forming candle or a placement still on the way is older than this step
      const gone = state.bars.pop(); state.idx.delete(gone.time);
      series.pop(1); if (shown().volume) volume.pop(1);
      if (rp.partial) rp.partial = null; else rp.i--;
      rp.noMore = false; rp.moment = to;
      // the axis stays as it was: the slot of the candle taken off is kept (the slots ahead hold it already, unless they were
      // laid after it), and a quiet slot before it is not put back. Every point added to the axis makes the library move the
      // view on for a frame (2026-12-14: the view jumped on and back at each quiet slot of a backward play)
      if (futureFrom > gone.time) setFuture(openAfter(gone.time, -1), futureTo);
      if (rp.frame) frameView(); else followBack();
      state.ctx = cutCtx(); render();
      if (opts.onReplay) opts.onReplay(self.replay.state());
      return "moved";
    }
    self.replay = {
      get on() { return rp.on; },
      get moved() { return rp.on && rp.moved === true; }, // he stepped or played since the chart was loaded: nothing places it again
      // the moments the replay holds candles for ([first close, last close]): a moment outside needs the chart loaded there
      range() { const all = rp.on ? rp.all : state.bars, ms = TF_MS[state.tf]; return all && all.length > 1 ? { from: closeOf(all[1].time), to: closeOf(all[all.length - 1].time) } : null; },
      state: () => ({ on: rp.on, playing: !!rp.timer && rp.dir > 0, backward: !!rp.timer && rp.dir < 0, time: rp.on && state.bars.length ? state.bars[state.bars.length - 1].time : null, moment: rp.on ? rp.moment : null, atEnd: rp.on && rp.moment >= edge() - (edge() % MIN), atStart: rp.on && rp.moment != null && ((rp.start != null && rp.moment - TF_MS[state.tf] < rp.start) || (state.done && !rp.partial && rp.i <= 1)) }),
      // start(t): the candle that opened at or before t is the last one shown (the moment is its close)
      start(t) {
        if (!state.bars.length || state.ready !== `${state.coin}|${state.tf}`) return false; // a load on the way: its candles are not there yet
        enter();
        let i = 0; for (let k = 0; k < rp.all.length; k++) if (rp.all[k].time <= t) i = k;
        place(i, closeOf(rp.all[Math.max(1, i)].time), null);
        return true;
      },
      // startAt(moment): everything that had happened by that moment, the candle forming then included
      // (the forming candle is fetched first, then everything is drawn once)
      // view: { width, gap }, the view it had before (self.replayView)
      async startAt(moment, view) {
        // 2026-11-18: a replay asked while a load is on the way waits for its candles. It took the candles of the coin before,
        // still on the chart, and the new coin's came in under it (another coin's prices in the replay, then "Cannot update
        // oldest data" at the next step)
        if (state.ready !== `${state.coin}|${state.tf}`) {
          const seq0 = state.seq;
          await new Promise((r) => readyWait.push(r));
          if (seq0 !== state.seq || state.ready !== `${state.coin}|${state.tf}`) return false;
        }
        if (!state.bars.length) return false;
        if (rp.start != null && moment < rp.start) moment = rp.start; // never before the replay's first moment (setStart)
        if (rp.limit != null && moment > rp.limit) moment = rp.limit; // never past its edge (setLimit)
        const all = rp.on ? rp.all : state.bars, ms = TF_MS[state.tf], seq = state.seq, tok = ++rp.tok;
        // before the candles it holds there is nothing to show: it stood on its first ones, days after the moment (the critic, 26 Dec 2026)
        if (all.length > 1 && closeOf(all[0].time) > moment) return false;
        // the candle forming at the moment: the one after the last closed one, or a later one when the market was quiet between
        // (22 Dec 2026, the black box: after a stretch with no trade the open candle was missing until it closed)
        let open = closeOf(all[Math.max(1, lastClosed(all, moment))].time);
        open = Math.max(open, CandleClient.openAt(state.tf, moment));
        const partial = moment > open ? await CandleClient.formingAt(state.coin, state.tf, open, moment).catch(() => null) : null;
        if (seq !== state.seq || tok !== rp.tok) return false; // a newer load or placement came first
        startHere(moment, partial, view);
        return true;
      },
      // glideTo(moment, ms): the replay plays on to a later moment in that time, slow at both ends, as in a video (the trader, 24 Dec
      // 2026: "the chart is lashing anf lagging there's no smooth experience for the audience"). The moment itself is reached exactly, its
      // forming candle too, with no redraw of the whole chart. True once there, false when he pressed something, or another load came
      async glideTo(moment, ms) {
        if (rp.limit != null) moment = Math.min(moment, rp.limit);
        if (!rp.on || rp.moment == null || !(moment > rp.moment) || state.ready !== `${state.coin}|${state.tf}`) return false;
        self.replay.pause();
        const from = rp.moment, seq = state.seq; let t0 = performance.now(), waits = 0;
        const next = (k) => (k < rp.all.length ? closeOf(rp.all[k].time) : Infinity);
        const there = await new Promise((done) => {
          rp.glide = done; rp.dir = 1;
          rp.timer = setInterval(() => {
            if (seq !== state.seq || !rp.on) { self.replay.pause(); return; }
            const now = performance.now(), k = ms > 0 ? Math.min(1, (now - t0) / ms) : 1, goal = k >= 1 ? moment : from + (moment - from) * easeOf(k);
            // the candles up to there are not in yet: the clock waits for them, 6 seconds at the most
            if (rp.i >= rp.all.length - 1 && !rp.noMore && closeOf(closeOf(rp.all[rp.i].time)) <= goal && waits < 6000) { extendReplay(); waits += 16; t0 += 16; return; }
            let n = 0; while (next(rp.i + 1 + n) <= goal) n++;
            if (n) { const was = rp.partial; self.replay.step(n); if (was) slotBack(); self.camera.hold(); }
            if (k >= 1 && next(rp.i + 1) > moment) { rp.glide = null; self.replay.pause(); done(true); }
          }, 16);
          if (opts.onReplay) opts.onReplay(self.replay.state());
        });
        if (!there) return false;
        if (rp.moment < moment) {
          const tok = ++rp.tok, open = Math.max(closeOf(rp.all[rp.i].time), CandleClient.openAt(state.tf, moment));
          const p = moment > open ? await CandleClient.formingAt(state.coin, state.tf, open, moment).catch(() => null) : null;
          if (seq !== state.seq || tok !== rp.tok || !rp.on) return false;
          const same = p && rp.partial && rp.partial.time === p.time; rp.moment = moment;
          if (p) { if (rp.partial) state.bars.pop(); rp.partial = p; replayShow(false); if (same) slotBack(); self.camera.hold(); }
          else if (opts.onReplay) opts.onReplay(self.replay.state());
        }
        return true;
      },
      step(n = 1) { rp.moved = true;
        if (!rp.on) return;
        if (rp.dir < 0) self.replay.pause(); // a step forward ends the backward play
        if (rp.all.length - 1 - rp.i < 100) extendReplay(); // fetched ahead; a step at the very end waits for it, Play keeps going
        const closedBy = (k) => closeOf(rp.all[k].time) <= edge(), goes = () => rp.i < rp.all.length - 1 && closedBy(rp.i + 1); // never past the present, or the day's moment
        for (let k = 0; k < n && goes(); k++) {
          if (rp.partial) { rp.partial = null; state.bars.pop(); } // the forming candle gives way to the full one (the same time)
          rp.i++; rp.moment = closeOf(rp.all[rp.i].time); replayShow(false, k < n - 1 && goes());
        }
        if (rp.i >= rp.all.length - 1 ? rp.noMore : !closedBy(rp.i + 1)) tail();
      },
      // back(n): n candles earlier (the trader, 2026-10-06: "i want back button"). From a moment inside a candle: first to that
      // candle's open. The play stops; the chart is drawn as at that earlier moment (as Go to does).
      back(n = 1) { rp.moved = true;
        if (!rp.on || rp.moment == null) return false;
        self.replay.pause();
        if (n === 1) return Promise.resolve(stepBack() === "moved"); // one candle: the same step as the backward play, the view kept
        const ms = TF_MS[state.tf], open = rp.partial ? rp.partial.time : rp.moment, first = Math.max(rp.all.length > 1 ? closeOf(rp.all[1].time) : rp.moment, rp.start != null ? rp.start : -Infinity);
        return self.replay.startAt(Math.max(first, state.tf === "1M" ? openAfter(CandleClient.openAt("1M", open - (rp.partial ? 0 : 1)), -(n - 1)) : open - (rp.partial ? n - 1 : n) * ms));
      },
      // the speed is kept by the clock, not by the timer: a tick steps as many candles as the time since Play asks, so 30 candles/s
      // is 30 a second (2026-12-21, the stress of the day playground: one candle a tick of at least 50 ms held it at 20). The first
      // candle comes at the press, not a step later (23 Dec 2026: "lagging when hitting" play, a whole second at 1 candle/s).
      // At a Simulator day's edge the day moves first: a step there asked for candles not yet given and held the next ones up
      play(perSecond = 1) { rp.moved = true; if (!rp.on) return; self.replay.pause(); rp.speed = perSecond; rp.dir = 1; const t0 = performance.now(); let done = 0; rp.timer = setInterval(() => { const due = Math.floor(((performance.now() - t0) * perSecond) / 1000) - done; if (due > 0) { done += due; self.replay.step(due); } }, Math.min(50, 1000 / perSecond)); if (opts.onReplay) opts.onReplay(self.replay.state()); if (rp.timer && rp.dir > 0 && !(rp.limit != null && rp.moment >= rp.limit)) self.replay.step(1); },
      // the play backward, at the same speeds: candle by candle to the first moment the chart can show, then it pauses
      playBack(perSecond = 1) { rp.moved = true;
        if (!rp.on) return; self.replay.pause(); rp.speed = perSecond; rp.dir = -1;
        const t0 = performance.now(); let done = 0;
        rp.timer = setInterval(() => { const due = Math.floor(((performance.now() - t0) * perSecond) / 1000) - done; for (let k = 0; k < due; k++) { done++; if (stepBack() === "start") { self.replay.pause(); return; } } }, Math.min(50, 1000 / perSecond));
        if (opts.onReplay) opts.onReplay(self.replay.state());
        if (rp.timer && rp.dir < 0 && stepBack() === "start") self.replay.pause();
      },
      stepBack,
      pause() { clearInterval(rp.timer); rp.timer = 0; rp.dir = 0; const g = rp.glide; rp.glide = null; if (g) g(false); if (opts.onReplay && rp.on) opts.onReplay(self.replay.state()); },
      // setLimit(moment): a Simulator day's edge, moved forward as the day moves on the server (null: the present). The candles
      // up to it are fetched at once: the promise is settled when they are in, so a step right after shows the next candle
      setLimit(moment) {
        rp.limit = Number.isFinite(moment) ? moment : null; rp.noMore = false;
        if (!rp.on) return Promise.resolve();
        const wait = rp.ext || Promise.resolve();
        return wait.then(() => { extendReplay(); return rp.ext || null; }).then(() => { if (opts.onReplay) opts.onReplay(self.replay.state()); });
      },
      get limit() { return rp.limit; }, get speed() { return rp.speed; },
      // setStart(moment): the first moment back can reach (the lab's bridge: the day's 00:00). null: as far as the chart holds
      setStart(moment) { rp.start = Number.isFinite(moment) ? moment : null; if (opts.onReplay) opts.onReplay(self.replay.state()); },
      // setFrame(from, to): the span the chart shows while the replay moves (the lab's bridge: the example's day). null: none
      setFrame(from, to) { rp.frame = Number.isFinite(from) && Number.isFinite(to) && to > from ? { from, to } : null; },
      reframe() { if (rp.on && rp.frame) frameView(); }, // the span placed again, after anything else moved the view
      // the trader: "when I open a live trade it should be in the live price by default": a replay that stands at the
      // present takes Kraken's live candle into its forming one while live is on (a trade's Real time), nothing earlier
      setLive(on) { on = !!on; if (rp.live === on) return; rp.live = on; feed.setChart(on && WS_TF[state.tf] ? state.coin : null, WS_TF[state.tf] || "1m"); },
      get live() { return rp.live; },
      stop() {
        if (!rp.on) return; self.replay.pause();
        rp.live = false;
        rp.on = false; rp.partial = null; rp.moment = null; setBars(rp.all, false); state.ctx = rp.ctxAll; rp.all = null; rp.ctxAll = null;
        if (state.live !== false) feed.setChart(WS_TF[state.tf] ? state.coin : null, WS_TF[state.tf] || "1m");
        render(); placeView(null);
        if (opts.onReplay) opts.onReplay(self.replay.state());
      },
    };

    // quick: stored candles only (no forming one, no wait on Kraken), for the swap; the full context follows a moment later
    // end: the chart's last moment (a chart of the past takes its higher timeframes from that past, not from today: 2026-10-04)
    // A range over what one request may ask for is asked in parts
    async function rangeOf(coin, tf, from, to, forming) {
      const ms = TF_MS[tf], cuts = []; for (let a = from; a < to; a += 4900 * ms) cuts.push([a, Math.min(to, a + 4900 * ms)]);
      const got = await Promise.all(cuts.map(([a, z], i) => fetchCandles(coin, tf, a, z, forming && i === cuts.length - 1))), by = new Map();
      for (const g of got) for (const b of g.bars) by.set(b.time, b);
      return { bars: [...by.values()].sort((a, b) => a.time - b.time) };
    }
    // the past, or a replay: it may stand at any candle from the first on, so each higher timeframe reaches as far before the
    // first as a live chart has before now
    async function fetchContext(coin, tf, first, quick, end, replay) {
      const ms = TF_MS[tf], realNow = Date.now(), now = Number.isFinite(end) ? Math.min(end, realNow) : realNow, past = Number.isFinite(end), deep = past || !!replay, want = {};
      if (ms < 15 * MIN) want.m15 = ["15m", Math.max(first - 200 * 15 * MIN, now - 4900 * 15 * MIN)]; // the 15m gaps on 1m and 5m (2026-10-04)
      if (ms < 60 * MIN) want.h1 = ["1h", Math.max(first - CTX_WARM_H * 3600000, now - 4900 * 3600000)];
      if (ms <= 60 * MIN) want.h4 = ["4h", now - 320 * 14400000]; // enough for the 4H S/R channels and liquidity
      if (ms <= 240 * MIN) want.d = ["1d", now - 30 * 86400000];
      if (ms === 1440 * MIN) want.w = ["1w", now - 30 * 604800000];
      if (deep) for (const w of Object.values(want)) w[1] = Math.floor(Math.min(first, now) / TF_MS[w[0]]) * TF_MS[w[0]] - WARM * TF_MS[w[0]];
      const got = await Promise.all(Object.entries(want).map(([k, [ctf, from]]) => (quick ? fetchCandles(coin, ctf, Math.floor(from / TF_MS[ctf]) * TF_MS[ctf], Math.floor(now / TF_MS[ctf]) * TF_MS[ctf] + TF_MS[ctf], false, true) : !deep && from >= now - 999 * TF_MS[ctf] ? CandleClient.recent(coin, ctf) : (deep ? rangeOf : fetchCandles)(coin, ctf, from, past ? Math.floor(now / TF_MS[ctf]) * TF_MS[ctf] : now + TF_MS[ctf], !past)).then((r) => (past ? { bars: r.bars.filter((x) => x.time + TF_MS[ctf] <= now) } : r)).then((r) => [k, r.bars], () => [k, []])));
      return Object.fromEntries(got);
    }
    let ctxAsk = 0;
    async function loadContext(entering) {
      const b = state.bars; if (!b.length) { if (state.ready === `${state.coin}|${state.tf}`) state.full = state.ready; return; } // no candles: nothing more to draw
      const seq = state.seq, ask = ++ctxAsk, replay = rp.on || entering === true, all = (replay && rp.all) || b;
      // a replay that went on past the chart's first end keeps the higher timeframes up to where it is
      const got = await fetchContext(state.coin, state.tf, all[0].time, false, state.live === false ? Math.max(state.end, all[all.length - 1].time + (replay ? TF_MS[state.tf] : 0)) : undefined, replay);
      if (seq !== state.seq || ask !== ctxAsk) return; // another load, or a later ask of the same one
      if (rp.on) { rp.ctxAll = got; state.ctx = cutCtx(); render(); state.full = `${state.coin}|${state.tf}`; return; } // replay: only what was known then
      state.ctx = got;
      render();
      state.ready = `${state.coin}|${state.tf}`; // candles and higher timeframes are in, the drawings are complete (tests and tools wait for it)
      state.full = state.ready;
      if (opts.onReady) opts.onReady();
    }

    // ---- live candles
    // a replay at the present with live on: the live candle of its period replaces the forming one (its price moves with
    // Kraken's), a new period moves the replay's clock on (the candle that closed is read from the minutes as every step is)
    function liveReplay(coin, tf, c) {
      if (!rp.live || coin !== state.coin || tf !== WS_TF[state.tf] || !state.bars.length) return;
      const now = Date.now(); if (rp.moment < now - (now % MIN) - 2 * MIN) return; // not at the present: the replay's own clock
      const last = state.bars[state.bars.length - 1];
      if (c.time === last.time) {
        state.bars[state.bars.length - 1] = c; if (rp.partial) rp.partial = c;
        series.update(lw(c)); if (shown().volume) volume.update(volOf(c));
        scheduleRender();
        if (opts.onReplay) opts.onReplay(self.replay.state());
      } else if (c.time > last.time) self.replay.step(1);
    }
    // the live candle moves the open candle of each higher timeframe with it, so the 1H leg, the levels and the higher gaps
    // follow the price as the indicator's do (22 Dec 2026, the black box: they moved only when a chart candle closed)
    function foldLive(c, dv) {
      for (const [k, list] of Object.entries(state.ctx || {})) {
        const span = SPAN[k]; if (!span || !list || !list.length || span <= TF_MS[state.tf]) continue;
        const start = periodStart(c.time, span), l = list[list.length - 1];
        if (l.time === start) { if (dv || c.high > l.high || c.low < l.low || c.close !== l.close) state.ctx[k] = list.slice(0, -1).concat(Object.assign({}, l, { high: Math.max(l.high, c.high), low: Math.min(l.low, c.low), close: c.close, volume: (l.volume || 0) + dv })); }
        else if (start > l.time) state.ctx[k] = list.concat({ time: start, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 });
      }
    }
    const feed = KrakenFeed.create({
      onCandle(coin, tf, c, type) {
        if (rp.on) { if (type !== "tick") liveReplay(coin, tf, c); return; } // replay: the future stays out, the present only while live
        if (coin !== state.coin || tf !== WS_TF[state.tf] || !state.bars.length) return;
        const last = state.bars[state.bars.length - 1];
        if (c.time < last.time) return;
        // a futures market's trade price (price-feed.js): folded into the open candle, which keeps its open and its volume
        if (type === "tick" && c.time === last.time) c = Object.assign({}, last, { high: Math.max(last.high, c.close), low: Math.min(last.low, c.close), close: c.close });
        if (c.time === last.time) state.bars[state.bars.length - 1] = c; else { state.bars.push(c); state.idx.set(c.time, state.bars.length - 1); }
        series.update(lw(c));
        if (c.time > last.time) followNew();
        if (shown().volume) volume.update(volOf(c));
        foldLive(c, Math.max(0, (c.volume || 0) - (c.time === last.time ? last.volume || 0 : 0)));
        if (c.time > last.time) setTimeout(loadContext, 1500); // a candle closed: the higher timeframes moved on too
        // a futures market's candle was drawn from trade prices (no volume, only the prices seen): when it closes, the true
        // candle from the server takes its place (the review of 2026-11-15)
        if (type === "tick" && c.time > last.time) {
          const closed = last.time, at = coin + "|" + tf;
          setTimeout(() => fetchCandles(coin, tf, closed, closed, false, false).then(({ bars }) => {
            const b = bars.find((x) => x.time === closed), i = state.idx.get(closed);
            if (!b || i == null || state.coin + "|" + WS_TF[state.tf] !== at) return;
            const next = state.bars.slice(); next[i] = b; setBars(next, true); scheduleRender();
          }).catch(() => {}), 3000);
        }
        scheduleRender();
      },
      onPrice() {}, onState(s) { status({ feed: s }); }, onResume() { self.refresh(); }, poll() {},
    });

    // ---- what is drawn
    // TradingView's styles of each Nexus object, read from the captures (tools/tv-capture.js, 2026-10-03): label sizes tiny and
    // small, swing text #363a45, lines 1 px; solid, dashed (6 4) and dotted (1 2) like TradingView's line styles.
    const FONT = { tiny: 8, small: 10 }, TEXT = "#363a45"; // smaller, as the trader asked (TradingView tiny and small on a compact chart)
    let renderTimer = 0, lastRender = 0;
    function scheduleRender() {
      if (renderTimer) return;
      const wait = Math.max(0, 500 - (Date.now() - lastRender)); // at most two redraws a second from the live candle
      renderTimer = setTimeout(() => { renderTimer = 0; render(); }, wait);
    }
    // what shows: the Nexus row of the legend hides or shows every Nexus drawing at once, like the eye on TradingView
    const NEXUS_PARTS = ["swings", "breaks", "equal", "levels", "sessions", "ema", "htf", "table", "fvg", "liquidity", "srchannel", "rsi"]; // every module of Nexus
    // what shows: an indicator on the chart (the registry) and not hidden (its eye); the Nexus parts from the Nexus settings
    // fixed: the indicators a Backtest trade used (fixLayers), shown alone and whatever the trader's own settings say; the
    // trader's settings stay saved and come back when the trade is closed
    let fixed = null;
    const shown = () => {
      if (fixed) {
        const out = { nexus: true, htf: true, volume: fixed.includes("volume") };
        for (const k of NEXUS_PARTS) if (k !== "htf") out[k] = fixed.includes(k);
        // the trader, 2026-11-12: "nexus table should be drawn when using market structure": a trade that reads market
        // structure (swings or CHoCH / BOS) shows the Nexus table too, its market direction on every timeframe
        if (out.swings || out.breaks) out.table = true;
        return out;
      }
      const has = (k) => !REG || REG.has(k), out = Object.assign({}, layers), nx = REG ? REG.values("nexus") : layers;
      out.volume = layers.volume !== false && has("volume");
      out.nexus = layers.nexus !== false && has("nexus");
      for (const k of NEXUS_PARTS) out[k] = out.nexus && (k === "htf" || nx[k] !== false);
      return out;
    };
    self.shown = shown;
    self.moment = () => (rp.on ? rp.moment : state.live === false ? state.end : null);
    function render() {
      lastRender = Date.now();
      const on = shown(), items = [], b = state.bars, tf = state.tf, ms = TF_MS[tf], ctx = state.ctx || {};
      if (!b.length) { drawings.set([]); if (opts.onRender) opts.onRender(); return; } // no candles: the legend of the coin before goes too (2026-11-18)
      const last = b[b.length - 1], rightEdge = last.time + 20 * ms;
      const nx = val("nexus"), nxSet = REG ? { swingLen: nx.swingLen, lowerLen: nx.lowerLen, cbLength: nx.cbLength, cbMax: nx.cbMax, emaFast: nx.emaFast, emaSlow: nx.emaSlow, eqThreshold: nx.eqThreshold } : undefined;
      const ov = NexusOverlay.overlay({ tfMin: ms / MIN, candles: b, h1: ctx.h1 || [], h4: ctx.h4 || [], d: ctx.d || [], w: ctx.w || [] }, nxSet);
      state.overlay = ov;
      if (ov) {
        const C = ov.settings.colors;
        // sessions (charts up to 30 minutes): the boxes, then the session high and low lines until price trades through them
        if (on.sessions) {
          for (const x of ov.sessions.boxes) items.push({ type: "box", t1: x.t1, t2: x.t2, top: x.top, bottom: x.bottom, fill: hexA(x.color, 0.05), border: x.color, dash: "dotted" });
          for (const x of ov.sessions.lines) items.push({ type: "line", t1: x.t1, p1: x.y, t2: x.t2, p2: x.y, color: x.color, width: 1, dash: "dotted", session: true });
        }
        // swing structure: solid black with HH / HL / LH / LL labels (below 1H the 1H structure on the candle that made each
        // extreme), the live leg, and below 1H the chart's own structure dashed without labels
        if (on.swings) {
          for (const l of ov.swings.lines) items.push({ type: "line", t1: l.t1, p1: l.y1, t2: l.t2, p2: l.y2, color: C.structure, width: 1 });
          for (const l of ov.swings.labels) items.push({ type: "label", t: l.t, p: l.y, text: l.text, color: TEXT, above: l.isHigh, size: FONT.tiny, swing: true });
          const lv = ov.swings.live;
          if (lv && lv.t1 != null && lv.y1 != null) {
            items.push({ type: "line", t1: lv.t1, p1: lv.y1, t2: lv.t2, p2: lv.y2, color: C.structure, width: 1 });
            items.push({ type: "label", t: lv.t2, p: lv.y2, text: lv.text, color: TEXT, above: lv.isHigh, size: FONT.tiny, swing: true });
          }
          for (const l of ov.overlay) items.push({ type: "line", t1: l.t1, p1: l.y1, t2: l.t2, p2: l.y2, color: C.structure, width: 1, dash: "dashed", alpha: C.overlayAlpha });
        }
        // CHoCH / BOS: from the pivot to the breaking candle, the label in the middle (the indicator's kept list)
        if (on.breaks) for (const x of ov.breaks) {
          const col = x.dir === 1 ? C.bull : C.bear;
          items.push({ type: "line", t1: x.t1, p1: x.y, t2: x.t2, p2: x.y, color: col, width: 1 });
          items.push({ type: "label", t: x.tLabel, p: x.y, text: x.text, color: col, above: x.dir === 1, size: FONT.tiny, swing: true, offLines: true, until: x.t2, from: x.t1 });
        }
        // equal highs and lows: dotted from pivot to pivot, the label in the middle
        if (on.equal) for (const x of ov.equal) {
          const hi = x.text === "EQH";
          items.push({ type: "line", t1: x.t1, p1: x.y1, t2: x.t2, p2: x.y2, color: C.equal, width: 1, dash: "dotted" });
          items.push({ type: "label", t: x.tLabel, p: hi ? Math.max(x.y1, x.y2) : Math.min(x.y1, x.y2), text: x.text, color: C.equal, above: hi, size: FONT.tiny, swing: true, offLines: true, until: x.t2, from: x.t1, equal: true });
        }
        // previous-period levels: from the candle that made the high or low, 20 candles past the last one, the label at the end
        if (on.levels) for (const x of ov.levels) {
          items.push({ type: "line", t1: x.t1, p1: x.y, t2: x.t2, p2: x.y, color: C.levels, width: 1, level: true });
          items.push({ type: "label", t: x.t2, p: x.y, text: x.text, color: C.levels, side: "right", size: FONT.small, pinFrom: x.t1, bg: "rgba(255,255,255,0.85)" });
        }
        // EMA channel and its fill
        if (on.ema) {
          emaFast.setData(ov.ema.map((x) => ({ time: Math.floor(x.t / 1000), value: x.fast })));
          emaSlow.setData(ov.ema.map((x) => ({ time: Math.floor(x.t / 1000), value: x.slow })));
          items.unshift({ type: "band", points: ov.ema.map((x) => ({ t: x.t, a: x.fast, b: x.slow })), fill: C.channelFill });
        } else { emaFast.setData([]); emaSlow.setData([]); }
      }
      // Liquidity Swings [LuxAlgo] with the trader's inputs (engine/liquidity-swings.js, equal to TradingView on the captures). Levels
      // from 15m up: on 15m and higher the chart's own; the 15m, 1H and 4H ones on lower charts, in their timeframe's colour,
      // the nearest above and below price per timeframe, named
      state.lq = null; state.fvgs = []; state.liqHtf = []; state.sr = [];
      if (on.liquidity && root.NexusLiquidity) {
        const lv = val("liquidity"), opts = REG ? Object.assign({}, lv, { topArea: rgba(lv.top, 0.5), btmArea: rgba(lv.btm, 0.5), topZone: rgba(lv.top, 0.2), btmZone: rgba(lv.btm, 0.2) }) : undefined;
        if (ms >= 15 * MIN) {
          const lq = state.lq = NexusLiquidity.liquiditySwings(b, opts);
          for (const x of lq.areas) items.push({ type: "box", t1: x.t1, t2: x.t2, top: x.top, bottom: x.bottom, fill: x.color });
          for (const x of lq.zones) items.push({ type: "box", t1: x.t1, t2: x.t2, top: x.top, bottom: x.bottom, fill: x.color });
          for (const x of lq.levels) items.push({ type: "line", t1: x.t1, p1: x.y, t2: x.t2, p2: x.y, color: x.color, width: 1, dash: x.dashed ? "dashed" : null });
          for (const x of lq.labels) items.push({ type: "label", t: x.t, p: x.y, text: x.text, color: x.color, above: x.above, size: FONT.tiny });
        }
        if (!lv || lv.htf !== false) for (const [key, span] of HTF_SETS) {
          if (span <= ms || !ctx[key] || ctx[key].length < 40) continue;
          const c = HTF_TF[span / MIN], name = HTF_NAME[span / MIN], lq = NexusLiquidity.liquiditySwings(ctx[key], opts);
          // live levels only, as that timeframe's own chart draws them now, each to its own end (a level ended at the next
          // pivot or closed through is no level), and not swept (the trader, "why liq (4h) is shown in smaller timeframes
          // ... when it was already swept, where candles touched it": the pine's line runs on until a 4H close, the liquidity is
          // taken at the first price beyond it, on this chart's candles or the higher timeframe's wicks); the nearest above and below
          const unswept = lq.levels.filter((x) => x.live && !(root.NexusDrawn && NexusDrawn.sweptAt(x, ctx[key], span, b) !== null));
          for (const x of aroundPrice(unswept, (x) => x.y, (x) => x.y, last.close)) {
            state.liqHtf.push({ name: `Liq (${name})`, price: x.y, since: x.t1 });
            items.push({ type: "line", t1: x.t1, p1: x.y, t2: x.t2, p2: x.y, color: `rgba(${c},0.85)`, width: 1, dash: "dotted" });
            items.push({ type: "label", t: Math.min(x.t2, last.time + 20 * ms), p: x.y, text: `Liq (${name})`, color: `rgba(${c},1)`, side: "right", size: FONT.tiny, pinFrom: x.t1 });
          }
        }
      }
      // Fair value gaps (engine/fvg.js) in the trader's FVG templates: the chart's own and, on lower
      // timeframes, those of 1H, 4H and Daily (Weekly on the Daily chart); valid ones only (not closed through), the forming one
      // faded. In a replay the moment is the replay candle's close, so nothing later is known.
      if (on.fvg && root.NexusDrawn) {
        const fv = val("fvg"), last = b[b.length - 1], nowRef = rp.on ? last.time + ms : Date.now();
        state.fvgs = [];
        const NAME = { 1: "1min", 5: "5min", 15: "15min", 60: "1H", 240: "4H", 1440: "D", 10080: "W", 43200: "M" };
        const sets = [];
        if (fv.chartTf !== false && (ms > 5 * MIN || fv.lowTf)) sets.push([b, ms]); // not on 1m and 5m unless asked: too noisy there
        for (const [key, span] of [["m15", 15 * MIN], ["h1", 60 * MIN], ["h4", 240 * MIN], ["d", 1440 * MIN], ["w", 10080 * MIN]]) if (span > ms && fv[key] && ctx[key] && ctx[key].length) sets.push([ctx[key], span]);
        for (const [list, span] of sets) {
          const name = `FVG (${NAME[span / MIN] || ""})`, small = span <= 15 * MIN, wide = span >= 10080 * MIN;
          // a higher timeframe's gap this chart's candles came back into is not fresh, before its own candle closes
          // the same on the live chart for its own gaps: the open candle's return into a gap counts at once, as in a replay (a touch is never taken back)
          for (const z of NexusDrawn.fvgShown(list, span, { now: nowRef, price: last.close, perSide: span === ms ? fv.maxPerSide : fv.htfPerSide, settings: fv, lower: span === ms ? (rp.on ? null : [last]) : b })) {
            if (z.forming && fv.forming === false) continue;
            state.fvgs.push({ name, top: z.hi, bottom: z.lo, from: z.t1, knownAt: z.knownAt, forming: !!z.forming }); // knownAt: the close of its third candle, from when the gap is there
            // the chart's own gaps in the trader's template (black, grey fill); each higher timeframe in a colour of its own
            const c = span === ms ? null : HTF_TF[span / MIN];
            const col = (a) => (c ? `rgba(${c},${a})` : `rgba(0,0,0,${a})`);
            items.unshift({ type: "box", extendRight: true, t1: z.t1, top: z.hi, bottom: z.lo, fill: c ? col(0.07) : wide ? "rgba(184,184,184,0.2)" : "rgba(219,219,219,0.2)", border: col(c ? 0.85 : 1), dash: "dashed", middle: col(c ? 0.55 : 1), text: name, textColor: col(1), textSize: small ? 8 : 10, bold: true, alpha: z.forming ? 0.45 : null });
          }
        }
      }
      // Support Resistance Channels (SRchannel, engine/sr-channels.js): bands across the whole chart, colored by the last close. From
      // 15m up: the chart's own on 15m and higher; the 15m, 1H and 4H ones on lower charts, the nearest above and below price per timeframe (or the one price is in),
      // outlined in their timeframe's colour and named
      if (on.srchannel && root.NexusSR) {
        const sv = REG ? val("srchannel") : undefined;
        if (ms >= 15 * MIN) for (const x of NexusSR.srChannels(b, sv)) { state.sr.push({ name: "S/R", top: x.top, bottom: x.bottom }); items.unshift({ type: "box", extend: true, t1: b[0].time, t2: last.time, top: x.top, bottom: x.bottom, fill: x.color, border: x.color }); }
        if (!sv || sv.htf !== false) for (const [key, span] of HTF_SETS) {
          if (span <= ms || !ctx[key] || ctx[key].length < 40) continue;
          const c = HTF_TF[span / MIN], name = `S/R (${HTF_NAME[span / MIN]})`;
          for (const x of aroundPrice(NexusSR.srChannels(ctx[key], sv), (x) => x.bottom, (x) => x.top, last.close)) {
            state.sr.push({ name, top: x.top, bottom: x.bottom });
            items.unshift({ type: "box", extend: true, t1: b[0].time, t2: last.time, top: x.top, bottom: x.bottom, fill: `rgba(${c},0.05)`, border: `rgba(${c},0.6)`, dash: "dashed", text: name, textColor: `rgba(${c},1)`, textSize: 9 });
          }
        }
      }
      // RSI(14) in its own pane, TradingView's built-in RSI
      if (on.rsi) {
        if (!rsi) {
          // TradingView's built-in RSI (indicator/rsi.pine): the line #7E57C2, bands 70 and 30 (#787B86, the middle one at half),
          // the purple background between them, green above 70 and red below 30 as gradients, and the RSI-based SMA 14 in yellow
          const P = 1, fmt = { type: "price", precision: 2, minMove: 0.01 };
          const ob = chart.addSeries(LWC.BaselineSeries, { baseValue: { type: "price", price: 70 }, topLineColor: "rgba(0,0,0,0)", bottomLineColor: "rgba(0,0,0,0)", topFillColor1: "rgba(76,175,80,0.55)", topFillColor2: "rgba(76,175,80,0.05)", bottomFillColor1: "rgba(0,0,0,0)", bottomFillColor2: "rgba(0,0,0,0)", lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceFormat: fmt }, P);
          const os = chart.addSeries(LWC.BaselineSeries, { baseValue: { type: "price", price: 30 }, topLineColor: "rgba(0,0,0,0)", bottomLineColor: "rgba(0,0,0,0)", topFillColor1: "rgba(0,0,0,0)", topFillColor2: "rgba(0,0,0,0)", bottomFillColor1: "rgba(242,54,69,0.05)", bottomFillColor2: "rgba(242,54,69,0.55)", lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, priceFormat: fmt }, P);
          const line = chart.addSeries(LWC.LineSeries, { color: "#7E57C2", lineWidth: 1, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, priceFormat: fmt }, P);
          const ma = chart.addSeries(LWC.LineSeries, { color: "#FFEB3B", lineWidth: 1, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, priceFormat: fmt }, P);
          line.createPriceLine({ price: 70, color: "#787B86", lineWidth: 1, lineStyle: LWC.LineStyle.Dashed, axisLabelVisible: false });
          line.createPriceLine({ price: 50, color: "rgba(120,123,134,0.5)", lineWidth: 1, lineStyle: LWC.LineStyle.Dashed, axisLabelVisible: false });
          line.createPriceLine({ price: 30, color: "#787B86", lineWidth: 1, lineStyle: LWC.LineStyle.Dashed, axisLabelVisible: false });
          const band = { _v: { renderer: () => ({ draw: (t) => t.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => { const a = line.priceToCoordinate(70), z = line.priceToCoordinate(30); if (a == null || z == null) return; ctx.fillStyle = "rgba(126,87,194,0.1)"; ctx.fillRect(0, Math.min(a, z), mediaSize.width, Math.abs(z - a)); }) }), zOrder: () => "bottom" }, paneViews() { return [this._v]; }, updateAllViews() {} };
          line.attachPrimitive(band);
          const marks = new Drawings({ xOf: (t) => self.xOf(t), series: line }); // the divergence lines and labels, in the RSI pane
          line.attachPrimitive(marks);
          rsi = { line, ma, ob, os, marks, all: [ob, os, line, ma] };
          const panes = chart.panes(); if (panes[1]) panes[1].setHeight(Math.round(el.clientHeight * 0.22));
        }
        const rv = REG ? val("rsi") : { length: 14, maLength: 14, showMa: true, color: "#7e57c2" }, L = rv.maLength;
        rsi.line.applyOptions({ color: rv.color });
        const r = NexusMarket.rsiSeries(b, rv.length), pts = [], mas = [];
        for (let k = 0; k < b.length; k++) {
          if (r[k] == null) continue;
          const time = Math.floor(b[k].time / 1000);
          pts.push({ time, value: r[k] });
          if (rv.showMa && pts.length >= L) { let sum = 0; for (let q = pts.length - L; q < pts.length; q++) sum += pts[q].value; mas.push({ time, value: sum / L }); }
        }
        rsi.line.setData(pts); rsi.ob.setData(pts); rsi.os.setData(pts); rsi.ma.setData(mas);
        // regular divergences exactly as TradingView's built-in draws them (engine/rsi-divergence.js), when switched on
        const dv = [];
        if (rv.divergence && root.NexusRsiDivergence) for (const x of NexusRsiDivergence.divergences(b, r, ms)) {
          const col = x.kind === "bull" ? "#4caf50" : "#f23645";
          dv.push({ type: "line", t1: x.t1, p1: x.v1, t2: x.t2, p2: x.v2, color: col, width: 2 });
          dv.push({ type: "label", t: x.t2, p: x.v2, text: x.kind === "bull" ? " Bull " : " Bear ", color: "#ffffff", bg: col, above: x.kind === "bear", size: 9 });
        }
        rsi.marks.set(dv);
      } else if (rsi) { for (const x of rsi.all) chart.removeSeries(x); rsi = null; }
      // a trade: entry, stop and take profit from its candle to the right edge
      if (state.trade) {
        const tr = state.trade, t2 = tr.exitTime && tr.exitTime <= last.time + ms ? tr.exitTime : rightEdge; // to the exit minute once it is on the chart
        if (!tr.markOnly) { // markOnly: the review page draws the trade as an editable position (draw-tools.js); here only the exit mark
          for (const [p, col, name] of [[tr.entry, "#131722", "Entry"], [tr.stop, NX.bear, "Stop"], [tr.target, NX.bull, "Target"]]) {
            items.push({ type: "line", t1: tr.time, p1: p, t2, p2: p, color: col, width: 2, exact: true });
            items.push({ type: "label", t: tr.time, p, text: name, color: col, above: true, size: 10, align: "left", exact: true });
          }
          const col = tr.dir === 1 ? NX.bull : NX.bear;
          items.push({ type: "box", t1: tr.time, t2, top: Math.max(tr.entry, tr.target), bottom: Math.min(tr.entry, tr.target), fill: hexA(col, 0.08), exact: true });
          items.push({ type: "box", t1: tr.time, t2, top: Math.max(tr.entry, tr.stop), bottom: Math.min(tr.entry, tr.stop), fill: hexA(NX.bear, 0.08), exact: true });
        }
        if (tr.exitTime && tr.exitTime <= last.time + ms) {
          const win = tr.exitKind === "target", p = Number.isFinite(tr.exitPrice) ? tr.exitPrice : win ? tr.target : tr.stop, c2 = win ? NX.bull : tr.exitKind === "stop" ? NX.bear : "#131722";
          items.push({ type: "label", t: tr.exitTime, p, text: tr.exitText || (win ? "Target hit" : tr.exitKind === "stop" ? "Stop hit" : "Closed"), color: c2, above: tr.dir === 1 ? win : !win, size: 11, exact: true });
        }
      }
      if (state.marker) items.push({ type: "vline", t: state.marker.t, text: state.marker.text, color: "#787b86", width: 1, dash: "dashed" });
      state.baseItems = items;
      drawings.set(items);
      if (opts.onRender) opts.onRender();
    }
    const hexA = (hex, a) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex); return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : hex; };

    // fixLayers(["sessions", "breaks"]) shows only those (a Backtest trade's own indicators), fixLayers(null) gives back the
    // trader's own; setLayers still saves the trader's choice meanwhile, it shows once the fix is lifted
    // setBlind(true): a Simulator day on the shared chart, its times by weekday and clock only (no date, month or year)
    self.setBlind = (on) => { opts.blind = !!on; chart.applyOptions({ timeScale: { tickMarkFormatter: on ? blindTick : tickFormat }, localization: { timeFormatter: on ? blindTime : timeFormat } }); };
    self.fixLayers = (keys) => { fixed = Array.isArray(keys) ? keys.slice() : null; setVolume(); render(); };
    self.fixedLayers = () => (fixed ? fixed.slice() : null);
    self.setLayers = (next) => {
      layers = Object.assign({}, layers, next); try { localStorage.setItem(LAYER_KEY, JSON.stringify(layers)); } catch (e) { /* storage blocked */ }
      setVolume();
      render();
    };
    if (REG) REG.onChange(() => { setVolume(); render(); });
    // What always stays on the price scale: the trade's entry, stop and target (a target far below the candles was off the
    // scale: the review, 2026-10-04) and every position drawn on the chart (keepInView, chart-view.js: a new trade's position,
    // a lesson, a target moved; 2026-10-05 a new trade's target lay above the chart, out of reach). Not while one is dragged:
    // the prices are given when a change is done, so the scale never runs from the pointer.
    // topClear: pixels kept free at the top of the price scale (a position that reaches under the Nexus table in the corner
    // sits below it, chart-view.js clearTable)
    let keepPrices = [], topClear = 0, wordsTo = 0, footTo = 0;
    // wordsTo: where the words at the chart's top left end. No candle and no name of Nexus comes that high on any chart, however it is
    // scrolled: an HH and its lines ran through "NEXUS" and "Vol" (24 Dec 2026). A quarter of the pane at most, for a very low chart
    const above = () => { const h = chart.panes()[0].getHeight(), own = THEME.topMargin * h; return Math.max(topClear, wordsTo ? Math.max(0, Math.min(wordsTo + 20, h / 4) - own) : 0); };
    // footTo: the same at the foot, from the first line Claude says on a day on: the words hid the name "Low" (24 Dec 2026). With room for
    // the name and the light's ring round it, so the chart stands still when that low is lit
    const under = () => { const h = chart.panes()[0].getHeight(); return footTo ? Math.max(0, Math.min(footTo + 44, h / 4) - THEME.bottomMargin * h) : 0; };
    self.clearFoot = (px) => { px = Math.max(0, Math.round(px || 0)); if (px === footTo) return; footTo = px; series.applyOptions({ autoscaleInfoProvider: withTrade }); };
    self.clearWords = (px) => { px = Math.max(0, Math.round(px || 0)); if (px === wordsTo) return; wordsTo = px; series.applyOptions({ autoscaleInfoProvider: withTrade }); };
    const withTrade = (orig) => { const r = orig(), t = state.trade; if (!r) return r; const ps = (t ? [t.stop, t.target, t.entry] : []).concat(keepPrices).filter(Number.isFinite); const free = above(), foot = under(); if (!ps.length && !free && !foot) return r; const margins = free || foot ? { above: Math.max(free, (r.margins && r.margins.above) || 0), below: Math.max(foot, (r.margins && r.margins.below) || 0) } : r.margins; return { priceRange: { minValue: Math.min(r.priceRange.minValue, ...ps), maxValue: Math.max(r.priceRange.maxValue, ...ps) }, margins }; };
    self.clearTop = (px) => { px = Math.max(0, Math.round(px || 0)); if (px === topClear) return; topClear = px; series.applyOptions({ autoscaleInfoProvider: withTrade }); };
    self.keepInView = (prices) => { const next = (prices || []).filter(Number.isFinite); if (next.join() === keepPrices.join()) return; keepPrices = next; series.applyOptions({ autoscaleInfoProvider: withTrade }); };
    self.setTrade = (tr) => {
      state.trade = tr;
      series.applyOptions({ autoscaleInfoProvider: withTrade });
      render();
    };
    // setMarker(t, text): a moment marked by a dashed vertical line over the whole pane, on every timeframe (the lab's day
    // end, past which the trader may still play). null: none
    self.setMarker = (t, text) => { state.marker = Number.isFinite(t) ? { t, text: text || "" } : null; render(); };
    self.fit = () => fitCandles();
    // (the RSI pane's own scale too: the trader, 2026-10-06, "reset chart view should also reset the rsi")
    // the trader: "charts appear empty and will have to press reset chart": the chart is one for the Chart tab and every
    // trade, and a view found again (o.view) kept the price scale as it was, though it may have been dragged on another coin's
    // prices: no candle in sight until Reset. After every load (and when the box gets its size) the chart checks that a candle
    // is in view, by time and by price; if none is, it does what Reset does: the view on the candles, the price scale on auto.
    function nothingShown() {
      const b = state.bars, ts = chart.timeScale(); if (!b.length || ts.width() <= 0) return null;
      const lr = ts.getVisibleLogicalRange(); if (!lr || lr.to - lr.from < 5) return "time";
      const o = base(), i0 = Math.max(0, Math.floor(lr.from - o)), i1 = Math.min(b.length - 1, Math.ceil(lr.to - o));
      if (i1 < i0) return "time";
      const h = chart.panes()[0].getHeight();
      for (let i = i0; i <= i1; i++) { const hi = series.priceToCoordinate(b[i].high), lo = series.priceToCoordinate(b[i].low); if (hi != null && lo != null && lo >= 0 && hi <= h) return null; }
      return "price";
    }
    function healView() {
      const n = nothingShown(); if (!n) return;
      const ts = chart.timeScale(), w = ts.width() / THEME.barSpacing;
      if (n === "time") { if (rp.on) ts.setVisibleLogicalRange({ from: base() + rp.i - w / 2, to: base() + rp.i + w / 2 }); else placeView(null); }
      chart.priceScale("right").applyOptions({ autoScale: true });
    }
    if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(healView)).observe(el);
    self.healView = healView;
    self.reset = () => { chart.timeScale().resetTimeScale(); chart.priceScale("right").applyOptions({ autoScale: true }); if (rsi) rsi.line.priceScale().applyOptions({ autoScale: true }); placeView(null); };
    // the RSI pane for the drawing tools: its line (the pane's scale) and where the pane starts, in the chart's own pixels
    self.rsiSeries = () => (rsi ? rsi.line : null);
    self.rsiTop = () => { const ps = chart.panes(); if (!rsi || !ps[1]) return null; const h = ps[1].getHTMLElement ? ps[1].getHTMLElement() : null; return h ? Math.round(h.getBoundingClientRect().top - el.getBoundingClientRect().top) : ps[0].getHeight() + 1; };
    // the candle that holds a moment, in the middle of the view
    self.scrollToTime = (t) => {
      const b = state.bars; if (!b.length) return;
      let i = 0; while (i < b.length - 1 && b[i + 1].time <= t) i++;
      const r = chart.timeScale().getVisibleLogicalRange(), w = r ? r.to - r.from : 120, o = base();
      chart.timeScale().setVisibleLogicalRange({ from: o + i - w / 2, to: o + i + w / 2 });
    };
    // older candles until the chart holds this moment (a link to an old drawing). False: the history starts later, or another
    // load began. It stops after 30 s, so a Kraken that does not answer never holds the page
    self.reach = async (t) => {
      const seq = state.seq, stop = Date.now() + 30000, has = () => seq === state.seq && state.bars.length > 0 && state.bars[0].time <= t;
      while (!has() && seq === state.seq && state.bars.length && !state.done && Date.now() < stop) {
        if (state.loadingOlder) { await new Promise((ok) => setTimeout(ok, 30)); continue; }
        try { await loadOlder(4900); } catch (e) { return false; }
      }
      return has();
    };
    // a span of time brought into view: nothing moves when it is in view already, else it stands in the middle, at the zoom he
    // has unless it needs more room. A moment after the last candle has its slots ahead (a drawing reaches there)
    self.showSpan = (t1, t2) => {
      const b = state.bars, r = chart.timeScale().getVisibleLogicalRange(); if (!b.length || !r) return;
      const ms = TF_MS[state.tf], o = base(), n = b.length - 1, w = r.to - r.from, edge = w * 0.03;
      const at = (t) => { if (t < b[0].time) return (t - b[0].time) / ms; if (t >= b[n].time) return n + (t - b[n].time) / ms; const x = self.barAt(t); return state.idx.get(x.time) + Math.min(1, (t - x.time) / ms); };
      const from = o + at(Math.min(t1, t2)), to = o + at(Math.max(t1, t2)); if (from >= r.from + edge && to <= r.to - edge) return;
      const W = Math.max(w, (to - from) * 1.3), mid = (from + to) / 2;
      chart.timeScale().setVisibleLogicalRange({ from: mid - W / 2, to: mid + W / 2 });
    };
    // the price scale stretched until these prices are on it. Prices in view already move nothing
    // ---- the view moved as a camera does: from where it stands to where it is asked, once, slow at both ends (the trader, 24 Dec 2026).
    // to: { from, to } in candles of the chart, { lo, hi } in prices or auto. His hand on the chart ends it where it is
    const easeOf = (k) => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);
    // a forming candle gave way to the full one, or grew: no new slot, so the view goes back the one it was moved on
    const slotBack = () => { const r = viewAsked(); if (r) axis.setVisibleLogicalRange({ from: r.from - 1, to: r.to - 1 }); };
    const cam = { raf: 0, late: 0, done: null };
    const camEnd = (whole) => { cancelAnimationFrame(cam.raf); clearTimeout(cam.late); const d = cam.done; cam.done = null; if (d) d(whole); };
    for (const type of ["wheel", "pointerdown", "touchstart"]) el.addEventListener(type, () => camEnd(false), { capture: true, passive: true });
    self.camera = {
      get moving() { return !!cam.done; },
      to(goal, ms = 450) {
        camEnd(false);
        const ts = chart.timeScale(), ps = chart.priceScale("right"), r = ts.getVisibleLogicalRange(), v = ps.getVisibleRange(), o = base(), seq = state.seq;
        if (!r || !state.bars.length) return Promise.resolve(false);
        const a = { from: r.from - o, to: r.to - o }, priced = goal.lo != null && goal.hi > goal.lo;
        if (goal.auto) ps.applyOptions({ autoScale: true }); else if (priced) ps.applyOptions({ autoScale: false });
        const at = (k) => {
          const e = easeOf(k), mix = (x, y) => x + (y - x) * e, b = base();
          if (goal.to != null) ts.setVisibleLogicalRange({ from: b + mix(a.from, goal.from), to: b + mix(a.to, goal.to) });
          if (priced) ps.setVisibleRange(v ? { from: mix(v.from, goal.lo), to: mix(v.to, goal.hi) } : { from: goal.lo, to: goal.hi });
        };
        const still = (goal.to == null || Math.abs(a.from - goal.from) + Math.abs(a.to - goal.to) < 0.5) && (!priced || (v && Math.abs(v.from - goal.lo) + Math.abs(v.to - goal.hi) < (goal.hi - goal.lo) * 0.004));
        if (still || !(ms > 0) || document.hidden) { at(1); return Promise.resolve(true); }
        return new Promise((done) => {
          cam.done = done; let t0 = null;
          const frame = (now) => { if (seq !== state.seq || !state.bars.length) { camEnd(false); return; } if (t0 == null) t0 = now; const k = Math.min(1, (now - t0) / ms); at(k); if (k < 1) cam.raf = requestAnimationFrame(frame); else camEnd(true); };
          cam.raf = requestAnimationFrame(frame);
          cam.late = setTimeout(() => { if (seq === state.seq && state.bars.length) at(1); camEnd(true); }, ms + 600); // a screen that paints nothing (idle, dark) ends no glide: the view goes there at once (26 Dec 2026)
        });
      },
      // while the replay plays on a price scale that is set, the newest candle stays in sight: the view goes after it a little a candle
      hold() {
        const ps = chart.priceScale("right"); if (ps.options().autoScale) return;
        const v = ps.getVisibleRange(), c = state.bars[state.bars.length - 1]; if (!v || !c) return;
        const tall = v.to - v.from, room = tall * 0.1, over = c.high + room - v.to, under = v.from - (c.low - room);
        const by = over > 0 && over >= under ? over : under > 0 ? -under : 0; if (!by) return;
        const go = Math.abs(by) > tall * 0.15 ? by : by * 0.35; ps.setVisibleRange({ from: v.from + go, to: v.to + go });
      },
    };
    // the view that shows the last `ms` of the candles, the newest at the place its room leaves (showLast's own)
    // how many candles a wide view may hold: each has 7 px sideways, so a body is a body and a wick stands free, on any screen. A phone keeps 48
    // (the trader, 26 Dec 2026: "candles breath more sideways ... they feel crushed a little when u zoom out like that")
    // Right of the newest: a level's line of 20 candles, its name (two joined are 62 px) and the Nexus table, so no name goes under the table
    const AIR = 7, breathes = (room) => { const w = chart.timeScale().width(), all = w / AIR - 3.5, free = w > 640 ? 16 + 228 / AIR : 0, n = Math.max(48, Math.floor(Math.min(all / (1 + room), all - free))); return { n, free: Math.max(room * n, Math.min(free, all - n)) }; };
    self.lastView = (ms, room = 0) => { const b = state.bars; if (!b.length) return null; const t0 = b[b.length - 1].time - ms; let i = 0; while (i < b.length - 1 && b[i].time < t0) i++; const most = room ? breathes(room) : null, tight = most && b.length - i >= most.n; if (tight) i = b.length - most.n; return { from: i - 0.5, to: b.length + 3 + (tight ? most.free : room * (b.length - i)) }; };
    // a picture of the chart laid over it while something loads under it. lift(): it fades, and what is under it stands there
    self.curtain = () => {
      const pic = self.shot(); if (!pic) return () => {};
      const c = document.createElement("div"); c.className = "cv-curtain"; c.setAttribute("aria-hidden", "true"); Object.assign(pic.style, { width: el.clientWidth + "px", height: el.clientHeight + "px" }); c.appendChild(pic); el.appendChild(c);
      const gone = () => c.remove(), late = setTimeout(gone, 9000); // never a chart left under a picture
      return () => requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(late); c.classList.add("up"); setTimeout(gone, 260); }));
    };
    self.showPrices = (prices) => {
      const h = chart.panes()[0].getHeight(), ys = prices.map((p) => series.priceToCoordinate(p)); if (ys.every((y) => y != null && y > 12 && y < h - 12)) return;
      const ps = chart.priceScale("right"), v = ps.getVisibleRange(); if (!v) return;
      const lo = Math.min(v.from, ...prices), hi = Math.max(v.to, ...prices), pad = (hi - lo) * 0.08;
      ps.setVisibleRange({ from: lo - pad > 0 ? lo - pad : lo * 0.9, to: hi + pad });
    };
    // the last `ms` of the loaded candles fill the view (the bottom bar's ranges); null fits everything. room: free space after the newest, as a
    // part of the candles shown
    self.showLast = (ms, room = 0) => {
      const b = state.bars; if (!b.length) return;
      if (ms == null) { fitCandles(); return; }
      const o = base(), v = self.lastView(ms, room);
      chart.timeScale().setVisibleLogicalRange({ from: o + v.from, to: o + v.to }); // the first candle whole
    };
    // what the view holds of the candles: the first one in it, the first and the last there are, whether the last is in view
    self.viewSpan = () => {
      const r = chart.timeScale().getVisibleLogicalRange(), b = state.bars; if (!r || !b.length) return null;
      const o = base(), i = Math.min(b.length - 1, Math.max(0, Math.ceil(r.from - o - 0.01)));
      return { from: b[i].time, first: b[0].time, last: b[b.length - 1].time, end: r.to - o >= b.length - 1 };
    };
    // when the coin's stored history begins (its week, or its day for a coin of a few days)
    self.firstTime = async (coin) => {
      for (const tf of ["1w", "1d", "1h"]) { const { bars } = await fetchCandles(coin, tf, Math.max(0, Date.now() - 4900 * TF_MS[tf]), Date.now(), false, true); if (bars.length) return bars[0].time; }
      return null;
    };
    self.stop = () => { state.seq++; feed.setChart(null, "1m"); feed.setWatch([]); };
    self.destroy = () => { feed.setChart(null, "1m"); feed.setWatch([]); chart.remove(); };
    self.render = render;
    self.snapshot = () => {
      const b = state.bars, ov = state.overlay, iso = (t) => (t == null ? null : new Date(t).toISOString().slice(0, 16) + "Z"), px = (p) => +(+p).toPrecision(6);
      if (!b.length) return null;
      const last = (a, n) => (a || []).slice(-n);
      const vol = b.slice(-21, -1), avg = vol.reduce((a, x) => a + (x.volume || 0), 0) / Math.max(1, vol.length);
      const r = root.NexusMarket ? NexusMarket.rsiSeries(b, 14) : [], rv = r.length ? r[r.length - 1] : null;
      return {
        coin: state.coin, timeframe: state.tf, moment: iso(rp.on ? rp.moment : b[b.length - 1].time + TF_MS[state.tf]),
        lastCandles: last(b, 5).map((x) => ({ open: iso(x.time), o: px(x.open), h: px(x.high), l: px(x.low), c: px(x.close), volume: Math.round(x.volume || 0) })),
        volume: { last: Math.round(b[b.length - 1].volume || 0), average20: Math.round(avg) },
        rsi14: rv == null ? null : +(typeof rv === "object" ? rv.rsi ?? rv.value : rv).toFixed(1),
        swingPoints: ov ? last(ov.swings.labels, 8).map((x) => ({ label: x.text, price: px(x.y), time: iso(x.t) })) : [],
        breaks: ov ? last(ov.breaks, 6).map((x) => ({ label: x.text, price: px(x.y), time: iso(x.tLabel), direction: x.dir === 1 ? "up" : "down" })) : [],
        levels: ov ? (ov.levels || []).map((x) => ({ label: x.text, price: px(x.y) })) : [],
        equalHighsLows: ov ? last(ov.equal, 4).map((x) => ({ label: x.text, price: px(x.text === "EQH" ? Math.max(x.y1, x.y2) : Math.min(x.y1, x.y2)) })) : [],
        fvgs: (state.fvgs || []).map((x) => ({ name: x.name, top: px(x.top), bottom: px(x.bottom), since: iso(x.from), knownAt: Number.isFinite(x.knownAt) ? iso(x.knownAt) : undefined, forming: x.forming })),
        liquidityLevels: (state.lq ? last(state.lq.levels, 10).map((x) => ({ name: "Liq", price: px(x.y), since: iso(x.t1), until: iso(x.t2), closedThrough: !!x.dashed })) : []).concat((state.liqHtf || []).map((x) => ({ name: x.name, price: px(x.price), since: iso(x.since), closedThrough: false }))),
        srChannels: (state.sr || []).map((x) => ({ name: x.name, top: px(x.top), bottom: px(x.bottom) })),
      };
    };
    self.layer = drawings; // the Nexus drawings (tests: set items, read the text layout)
    return self;
  }

  root.NexusChart = { create, THEME, TF_MS };
})(typeof window !== "undefined" ? window : globalThis);
