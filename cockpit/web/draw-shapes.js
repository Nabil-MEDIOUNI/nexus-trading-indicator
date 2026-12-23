// The chart as a canvas (the trader, 22 Dec 2026: "the chart becomes a canvas i can draw in make circles write text, be able to
// fully have access to the chart ... all necessary tools and features of measuring and drawing and explaining"). What the drawing
// tools of that day look like and where they are hit. draw-tools.js owns the drawings: their ids, styles, saves, undo and keys.
// Here nothing is kept and nothing is saved: a drawing and its pixels go in, a picture of it or an answer comes out.
//   trend, arrow     two points. hline, vline, cross: one point, across the whole chart
//   ellipse          two corners of its box. brush, highlight: a stroke, thinned, kept as price and time points
//   text             one point, its top left corner. note: the candle it points at, then its box. number: 1, 2, 3 in a sequence
//   prange, drange   from one price to another, from one candle to another
//   select           a run of candles: from the open of the first to the close of the last (draw-tools.js spanOf)
const DrawShapes = (function () {
  const BLUE = "#2962ff", CLAUDE = "#7e57c2", FONT = '-apple-system, "Segoe UI", sans-serif';
  const TEXT_MOST = 500, LABEL_MOST = 24, WIDE = 280; // characters of a text, of a selection's name, and the pixels a line of text may take
  const DEFAULTS = {
    trend: { color: "rgba(41, 98, 255, 1)", width: 2, dash: 0 },
    arrow: { color: "rgba(41, 98, 255, 1)", width: 2, dash: 0 },
    hline: { color: "rgba(41, 98, 255, 1)", width: 1, dash: 0, text: "", textColor: "rgba(0, 0, 0, 1)", fontSize: 10, showPrice: true },
    vline: { color: "rgba(41, 98, 255, 1)", width: 1, dash: 0, text: "", textColor: "rgba(0, 0, 0, 1)", fontSize: 10 },
    cross: { color: "rgba(41, 98, 255, 1)", width: 1, dash: 2, text: "", textColor: "rgba(0, 0, 0, 1)", fontSize: 10, showPrice: true },
    ellipse: { border: "rgba(41, 98, 255, 1)", width: 2, dash: 0, fill: "rgba(41, 98, 255, 0.08)", text: "", textColor: "rgba(0, 0, 0, 1)", fontSize: 12, bold: false },
    brush: { color: "rgba(41, 98, 255, 1)", width: 2 },
    highlight: { color: "rgba(255, 193, 7, 0.35)", width: 14 },
    text: { color: "rgba(19, 23, 34, 1)", fill: "rgba(255, 255, 255, 0.85)" /* readable over candles */, fontSize: 14, bold: false, text: "" },
    note: { color: "rgba(41, 98, 255, 1)", width: 1, dash: 0, fill: "rgba(255, 255, 255, 1)", textColor: "rgba(19, 23, 34, 1)", fontSize: 12, bold: false, text: "" },
    number: { color: "rgba(41, 98, 255, 1)", textColor: "rgba(255, 255, 255, 1)", fontSize: 12, text: "" },
    prange: { color: "rgba(41, 98, 255, 1)", fill: "rgba(41, 98, 255, 0.12)", textColor: "#ffffff", fontSize: 12 },
    drange: { color: "rgba(41, 98, 255, 1)", fill: "rgba(41, 98, 255, 0.12)", textColor: "#ffffff", fontSize: 12 },
    select: { border: "rgba(41, 98, 255, 0.6)", width: 1, dash: 0, fill: "rgba(41, 98, 255, 0.1)", text: "", textColor: "rgba(255, 255, 255, 1)", fontSize: 12 },
  };
  const LINE = [["color", "Line color", "color"], ["width", "Line width", "width"], ["dash", "Line style", "dash"]], WORDS = [["textColor", "Text color", "color"], ["fontSize", "Text size", "font"]];
  const FIELDS = {
    trend: LINE, arrow: LINE,
    hline: [...LINE, ["showPrice", "Price label on the scale", "bool"], ["text", "Text", "text"], ...WORDS],
    vline: [...LINE, ["text", "Text", "text"], ...WORDS],
    cross: [...LINE, ["showPrice", "Price label on the scale", "bool"], ["text", "Text", "text"], ...WORDS],
    ellipse: [["border", "Border", "colorOn"], ["width", "Border width", "width"], ["dash", "Border style", "dash"], ["fill", "Background", "color"], ["text", "Text", "text"], ...WORDS, ["bold", "Bold", "bool"]],
    brush: [["color", "Color", "color"], ["width", "Width", "width"]],
    highlight: [["color", "Color", "color"], ["width", "Width", "width"]],
    text: [["text", "Text", "area"], ["color", "Text color", "color"], ["fontSize", "Text size", "font"], ["bold", "Bold", "bool"], ["fill", "Background", "colorOn"]],
    note: [["text", "Text", "area"], ...WORDS, ["bold", "Bold", "bool"], ["fill", "Background", "color"], ...LINE],
    number: [["text", "Text", "text"], ["color", "Color", "color"], ...WORDS],
    prange: [["color", "Line color", "color"], ["fill", "Background", "color"], ...WORDS],
    drange: [["color", "Line color", "color"], ["fill", "Background", "color"], ...WORDS],
    select: [["text", "Label", "text"], ["border", "Border", "colorOn"], ["fill", "Background", "color"], ...WORDS],
  };
  const NAMES = { trend: "Trend line", arrow: "Arrow", hline: "Horizontal line", vline: "Vertical line", cross: "Cross line", ellipse: "Ellipse", brush: "Brush", highlight: "Highlighter", text: "Text", note: "Note", number: "Number", prange: "Price range", drange: "Date range", select: "Selected candles", erase: "Eraser" };
  const POINTS = { trend: 2, arrow: 2, hline: 1, vline: 1, cross: 1, ellipse: 2, brush: Infinity, highlight: Infinity, text: 1, note: 2, number: 1, prange: 2, drange: 2, select: 2 };
  const STROKES = ["brush", "highlight"], WRITTEN = ["text", "note"], ONE_TIP = ["hline", "vline", "cross", "number"];
  const WIDTHS = { highlight: [8, 14, 20, 28], brush: [1, 2, 3, 4, 6] };
  // where a point goes: magnet, to the open, high, low or close near the pointer. slot, to its candle. Neither, exactly there
  const HOW = {
    trend: [{ magnet: 1 }], arrow: [{ magnet: 1 }], hline: [{ magnet: 1, slot: 1 }], vline: [{ slot: 1 }], cross: [{ magnet: 1, slot: 1 }], number: [{ magnet: 1, slot: 1 }],
    prange: [{ magnet: 1, slot: 1 }], drange: [{ slot: 1 }], note: [{ magnet: 1, slot: 1 }, {}], ellipse: [{}], text: [{}], brush: [{}], highlight: [{}],
  };
  // the keys. A letter alone belongs to the page (a review's j and k, a day's l and s), so each tool has Alt or Alt and Shift
  const KEYS = {
    horzray: "Alt+J", fib: "Alt+F", rect: "Alt+Shift+R", path: "Alt+Shift+L", long: "Alt+Shift+U", short: "Alt+Shift+D", measure: "Alt+Shift+M",
    trend: "Alt+T", hline: "Alt+H", vline: "Alt+V", cross: "Alt+C", arrow: "Alt+Shift+A", ellipse: "Alt+Shift+O", brush: "Alt+Shift+P", highlight: "Alt+Shift+H",
    text: "Alt+Shift+T", note: "Alt+Shift+N", number: "Alt+Shift+K", prange: "Alt+Shift+G", drange: "Alt+Shift+W", select: "Alt+Shift+S", erase: "Alt+Shift+E", keep: "Alt+Shift+Q",
  };
  const toolOf = (e) => { if (!e.altKey || e.ctrlKey || e.metaKey || !/^Key[A-Z]$/.test(e.code || "")) return null; const k = `Alt+${e.shiftKey ? "Shift+" : ""}${e.code.slice(3)}`; return Object.keys(KEYS).find((t) => KEYS[t] === k) || null; };
  // the groups of the tool rail: one button each, the last tool used on it, the rest in its list
  const GROUPS = { lines: ["trend", "arrow", "hline", "vline", "cross"], shapes: ["ellipse", "brush", "highlight"], words: ["text", "note", "number"], ruler: ["measure", "prange", "drange", "select"] };
  // a tool's own name on the rail, where the drawing it makes is called something else
  const TOOL_NAMES = { select: "Select candles" }, ICONS = { select: "candles" }, iconOf = (t) => ICONS[t] || `draw-${t}`;
  const HINT = { measure: "price, percent, candles, time and R" };

  // ---- words
  const pen = typeof document === "undefined" ? { measureText: (t) => ({ width: String(t).length * 7 }) } : document.createElement("canvas").getContext("2d"); // a unit test has no page
  const fontOf = (s) => `${s.bold ? "600 " : ""}${s.fontSize || 12}px ${FONT}`;
  const widthOf = (s, t) => { pen.font = fontOf(s); return pen.measureText(t).width; };
  const laid = new Map();
  // the lines a text takes in `most` pixels: his own line breaks, then between words, then inside a word that is too long
  function linesOf(text, s, most) {
    const key = `${fontOf(s)}|${Math.round(most)}|${text}`; let out = laid.get(key); if (out) return out;
    pen.font = fontOf(s); out = []; const w = (t) => pen.measureText(t).width;
    for (const row of String(text).split("\n")) {
      let line = "";
      for (const word of row.split(/(?<=\s)/)) {
        if (w((line + word).trimEnd()) <= most) { line += word; continue; }
        if (line.trim()) { out.push(line.trimEnd()); line = ""; }
        for (const c of Array.from(word)) { if (line && w(line + c) > most) { out.push(line); line = ""; } line += c; }
      }
      out.push(line.trimEnd());
    }
    if (laid.size > 300) laid.delete(laid.keys().next().value);
    laid.set(key, out); return out;
  }
  const PAD = { text: [4, 2], note: [8, 6] };
  // the box a text takes: its size, its lines, where it stands
  function boxOf(d, P, paneW, words) {
    const s = d.style, [px, py] = PAD[d.tool], most = Math.max(60, Math.min(WIDE, paneW - 24)), lines = linesOf(words == null ? s.text || "" : words, s, most), lh = Math.round((s.fontSize || 12) * 1.35);
    const w = Math.ceil(Math.max(12, ...lines.map((l) => widthOf(s, l)))) + 2 * px, h = lines.length * lh + 2 * py, at = d.tool === "note" ? P[1] || P[0] : P[0];
    return { x: d.tool === "note" ? at.x - w / 2 : at.x, y: d.tool === "note" ? at.y - h / 2 : at.y, w, h, lines, lh, px, py };
  }
  // the pill of a numbered mark: beside its price, on the side away from the candle, never on it
  function pillOf(d, P) { const s = d.style, h = (s.fontSize || 12) + 10, w = Math.max(h, Math.ceil(widthOf({ ...s, bold: true }, s.text || "")) + 12), up = d.style.below ? 1 : -1; return { x: P[0].x - w / 2, y: P[0].y + (up > 0 ? 12 : -12 - h), w, h, up }; }

  // ---- strokes
  const dist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, u = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0; return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy); };
  // a stroke's points that carry its shape (Ramer, Douglas and Peucker), `most` of them at the most. The indexes that stay
  function thin(P, most, tol = 0.7) {
    if (P.length <= 2) return P.map((_, i) => i);
    for (;;) {
      const keep = new Uint8Array(P.length), todo = [[0, P.length - 1]]; keep[0] = keep[P.length - 1] = 1; let n = 2;
      while (todo.length) {
        const [a, b] = todo.pop(); let far = tol, at = -1;
        for (let i = a + 1; i < b; i++) { const q = dist(P[i], P[a], P[b]); if (q > far) { far = q; at = i; } }
        if (at > 0) { keep[at] = 1; n++; todo.push([a, at], [at, b]); }
      }
      if (n <= most) return P.map((_, i) => i).filter((i) => keep[i]);
      tol *= 1.4;
    }
  }
  function strokePath(ctx, P) {
    ctx.beginPath(); ctx.moveTo(P[0].x, P[0].y);
    if (P.length === 1) ctx.lineTo(P[0].x + 0.01, P[0].y);
    for (let i = 1; i < P.length - 1; i++) ctx.quadraticCurveTo(P[i].x, P[i].y, (P[i].x + P[i + 1].x) / 2, (P[i].y + P[i + 1].y) / 2);
    if (P.length > 1) ctx.lineTo(P[P.length - 1].x, P[P.length - 1].y);
  }
  // Shift: a line at steps of 45 degrees, a circle
  function straight(tool, a, q) {
    const dx = q.x - a.x, dy = q.y - a.y;
    if (tool === "ellipse") { const r = Math.max(Math.abs(dx), Math.abs(dy)); return { x: a.x + (dx < 0 ? -r : r), y: a.y + (dy < 0 ? -r : r) }; }
    const k = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI) / 4, len = dx * Math.cos(k) + dy * Math.sin(k); return { x: a.x + len * Math.cos(k), y: a.y + len * Math.sin(k) };
  }
  const SHIFTED = ["trend", "arrow", "ellipse"];

  // ---- the picture. env: size of the pane, P the points in pixels, next the pointer while it is drawn, dash(d), when(t),
  // span(d) of a selection, reading(d, to) of a range, fmt(price), writing: its words are in the field now
  const round = (ctx, b, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(b.x, b.y, b.w, b.h, r); else ctx.rect(b.x, b.y, b.w, b.h); };
  const seen = (c) => !!c && !/,\s*0(\.0+)?\)$/.test(c);
  function seg(ctx, a, b, s, env) { ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 1; ctx.setLineDash(env.dash(s.dash)); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); }
  function head(ctx, a, b, size, color) { if (Math.hypot(b.x - a.x, b.y - a.y) < 2) return; const k = Math.atan2(b.y - a.y, b.x - a.x); ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(b.x, b.y); for (const o of [-0.45, 0.45]) ctx.lineTo(b.x - size * Math.cos(k + o), b.y - size * Math.sin(k + o)); ctx.closePath(); ctx.fill(); }
  function write(ctx, t, x, y, s, color, align = "left") { ctx.font = fontOf(s); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(t, x, y); }
  // two boxes that meet, and the first place of a label that is on the chart and clear of what lies over it (the Nexus table)
  const meets = (b, o) => !!o && b.x < o.right && b.x + b.w > o.left && b.y < o.bottom && b.y + b.h > o.top;
  const onPane = (b, size) => b.x >= 0 && b.x + b.w <= size.width && b.y >= 0 && b.y + b.h <= size.height;
  const freeOf = (spots, size, over) => spots.find((b) => onPane(b, size) && !meets(b, over)) || spots.find((b) => !meets(b, over)) || spots[0];
  // a ruler's label: over its box (or under it), moved inside the chart. None once the box itself has left the chart (22 Dec
  // 2026: it stayed at the edge, and got into the pictures)
  function rulerLabel(b, w, h, up, size, over) {
    if (b.x2 < 0 || b.x1 > size.width || b.y2 < 0 || b.y1 > size.height) return null;
    const x = Math.max(4, Math.min(size.width - w - 4, (b.x1 + b.x2) / 2 - w / 2)), top = Math.max(4, b.y1 - h - 6), foot = Math.min(size.height - h - 4, b.y2 + 6), a = up ? top : foot, z = up ? foot : top;
    const spots = [{ x, y: a, w, h }, { x, y: z, w, h }]; if (over) spots.push({ x: over.left - w - 6, y: a, w, h });
    return freeOf(spots, size, over);
  }
  function tag(ctx, t, x, y, s, size) { const w = Math.ceil(widthOf(s, t)) + 8, h = (s.fontSize || 10) + 6, b = { x: Math.max(2, Math.min(size.width - w - 2, x)), y, w, h }; ctx.fillStyle = "rgba(255, 255, 255, 0.9)"; round(ctx, b, 3); ctx.fill(); write(ctx, t, b.x + 4, y + h / 2, s, s.textColor); }
  function paint(ctx, d, env) {
    const s = d.style, P = env.P, size = env.size, a = P[0], b = P[1] || env.next || a;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (d.tool === "trend") seg(ctx, a, b, s, env);
    else if (d.tool === "arrow") {
      const n = 7 + 2.5 * s.width, L = Math.hypot(b.x - a.x, b.y - a.y), k = L > n ? (L - n * 0.7) / L : 0;
      seg(ctx, a, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, s, env); head(ctx, a, b, n, s.color); // the line ends inside the head, so its point stays sharp
    } else if (d.tool === "hline" || d.tool === "vline" || d.tool === "cross") {
      if (d.tool !== "vline") seg(ctx, { x: 0, y: a.y }, { x: size.width, y: a.y }, s, env);
      if (d.tool !== "hline") seg(ctx, { x: a.x, y: 0 }, { x: a.x, y: size.height }, s, env);
      if (d.tool !== "hline" && a.x >= 0 && a.x <= size.width) tag(ctx, env.when(d.points[0].t), a.x + 4, size.height - (s.fontSize || 10) - 12, s, size);
      if (s.text && (d.tool === "hline" || (a.x >= 0 && a.x <= size.width))) tag(ctx, s.text, d.tool === "hline" ? size.width : a.x + 4, d.tool === "vline" ? size.height - 2 * (s.fontSize || 10) - 22 : a.y - (s.fontSize || 10) - 10, s, size);
    } else if (d.tool === "ellipse") {
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2); ctx.fillStyle = s.fill; ctx.fill();
      if (seen(s.border)) { ctx.strokeStyle = s.border; ctx.lineWidth = s.width; ctx.setLineDash(env.dash(s.dash)); ctx.stroke(); ctx.setLineDash([]); }
      if (s.text) write(ctx, s.text, cx, cy, s, s.textColor, "center");
    } else if (STROKES.includes(d.tool)) { ctx.strokeStyle = s.color; ctx.lineWidth = s.width; strokePath(ctx, P); ctx.stroke(); }
    else if (WRITTEN.includes(d.tool)) {
      const box = boxOf(d, [a, b], size.width);
      if (d.tool === "note") {
        seg(ctx, b, a, s, env); ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(a.x, a.y, 3, 0, Math.PI * 2); ctx.fill();
        round(ctx, box, 4); ctx.fillStyle = s.fill; ctx.fill(); ctx.strokeStyle = s.color; ctx.lineWidth = s.width; ctx.setLineDash(env.dash(s.dash)); ctx.stroke(); ctx.setLineDash([]);
      } else if (!env.writing && seen(s.fill)) { round(ctx, box, 3); ctx.fillStyle = s.fill; ctx.fill(); }
      if (!env.writing) box.lines.forEach((l, i) => write(ctx, l, box.x + box.px, box.y + box.py + (i + 0.5) * box.lh, s, d.tool === "note" ? s.textColor : s.color));
      if (env.on && !env.writing && d.tool === "text") outline(ctx, box);
    } else if (d.tool === "number") {
      const q = pillOf(d, P); ctx.strokeStyle = s.color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a.x, a.y + 3 * q.up); ctx.lineTo(a.x, a.y + 12 * q.up); ctx.stroke();
      round(ctx, q, q.h / 2); ctx.fillStyle = s.color; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.stroke();
      write(ctx, s.text || "", q.x + q.w / 2, q.y + q.h / 2 + 0.5, { ...s, bold: true }, s.textColor, "center");
    } else if (d.tool === "prange" || d.tool === "drange") {
      const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y), price = d.tool === "prange", mx = (x1 + x2) / 2, my = (y1 + y2) / 2, l = { ...s, width: 1, dash: 0 };
      ctx.fillStyle = s.fill; ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      if (price) { seg(ctx, { x: x1, y: a.y }, { x: x2, y: a.y }, l, env); seg(ctx, { x: x1, y: b.y }, { x: x2, y: b.y }, l, env); seg(ctx, { x: mx, y: a.y }, { x: mx, y: b.y }, l, env); if (y2 - y1 > 10) head(ctx, { x: mx, y: a.y }, { x: mx, y: b.y }, 8, s.color); }
      else { seg(ctx, { x: a.x, y: y1 }, { x: a.x, y: y2 }, l, env); seg(ctx, { x: b.x, y: y1 }, { x: b.x, y: y2 }, l, env); seg(ctx, { x: a.x, y: my }, { x: b.x, y: my }, l, env); if (x2 - x1 > 10) head(ctx, { x: a.x, y: my }, { x: b.x, y: my }, 8, s.color); }
      const lines = env.reading(d, b); if (!lines.length) return;
      const fs = s.fontSize || 12, w = Math.ceil(Math.max(...lines.map((t) => widthOf(s, t)))) + 16, h = lines.length * (fs + 4) + 8, up = b.y <= a.y;
      const q = rulerLabel({ x1, x2, y1, y2 }, w, h, up, size, env.over); if (!q) return;
      round(ctx, q, 3); ctx.fillStyle = s.color; ctx.fill(); lines.forEach((t, i) => write(ctx, t, q.x + w / 2, q.y + 4 + (i + 0.5) * (fs + 4), s, s.textColor, "center"));
    } else if (d.tool === "select") {
      const q = env.span(d); if (!q) return;
      ctx.fillStyle = s.fill; ctx.fillRect(q.x1, q.y1, q.x2 - q.x1, q.y2 - q.y1);
      if (seen(s.border)) { ctx.strokeStyle = s.border; ctx.lineWidth = env.on ? 2 : s.width; ctx.strokeRect(q.x1, q.y1, q.x2 - q.x1, q.y2 - q.y1); }
      if (s.text) { const c = chipOf(d, q, env); round(ctx, c, 4); ctx.fillStyle = solid(s.border); ctx.fill(); write(ctx, c.words, c.x + c.w / 2, c.y + c.h / 2 + 0.5, { ...s, bold: true }, s.textColor, "center"); }
    }
  }
  const solid = (c) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c || ""); return m && seen(c) ? `rgb(${m[1]}, ${m[2]}, ${m[3]})` : BLUE; };
  // a selection's name over its band, inside it where the chart ends. Where the Nexus table lies over that corner it goes to
  // the band's other corner, then under the band
  function chipOf(d, q, env) {
    const s = d.style, h = (s.fontSize || 12) + 6, words = String(s.text), w = Math.max(h, Math.ceil(widthOf({ ...s, bold: true }, words)) + 10), size = (env && env.size) || { width: Infinity, height: Infinity };
    const y = q.y1 - h - 3 >= 0 ? q.y1 - h - 3 : q.y1 + 3, first = { x: q.x1, y, w, h, words }; if (!env || !meets(first, env.over)) return first;
    return freeOf([first, { ...first, x: q.x2 - w }, { ...first, y: q.y2 + 3 }, { ...first, x: q.x2 - w, y: q.y2 + 3 }], size, env.over);
  }
  function outline(ctx, b) { ctx.strokeStyle = BLUE; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.strokeRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4); }

  // ---- what it covers: the lines it is made of (the eraser rubs out what it crosses), and the room a click finds it in
  const box4 = (x1, y1, x2, y2) => { const c = [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }]; return c.map((p, i) => [p, c[(i + 1) % 4]]); };
  const chain = (P) => (P.length === 1 ? [[P[0], P[0]]] : P.slice(1).map((q, i) => [P[i], q]));
  const boxed = (b) => ({ segs: box4(b.x, b.y, b.x + b.w, b.y + b.h), room: [b.x, b.y, b.x + b.w, b.y + b.h], small: true });
  // { segs, room: [x1, y1, x2, y2] or null, small: crossing its room is crossing it }
  function form(d, env) {
    const P = env.P, w = env.size.width, h = env.size.height, a = P[0], b = P[1] || a, x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y), across = [{ x: 0, y: a.y }, { x: w, y: a.y }], down = [{ x: a.x, y: 0 }, { x: a.x, y: h }];
    if (d.tool === "trend" || d.tool === "arrow") return { segs: [[a, b]] };
    if (d.tool === "hline") return { segs: [across] }; if (d.tool === "vline") return { segs: [down] }; if (d.tool === "cross") return { segs: [across, down] };
    if (STROKES.includes(d.tool)) return { segs: chain(P), wide: d.style.width / 2 };
    if (d.tool === "ellipse") { const ring = Array.from({ length: 33 }, (_, i) => ({ x: (a.x + b.x) / 2 + ((x2 - x1) / 2) * Math.cos((i * Math.PI) / 16), y: (a.y + b.y) / 2 + ((y2 - y1) / 2) * Math.sin((i * Math.PI) / 16) })); return { segs: chain(ring), inside: seen(d.style.fill) ? (p) => x2 > x1 && y2 > y1 && ((p.x - (a.x + b.x) / 2) / ((x2 - x1) / 2)) ** 2 + ((p.y - (a.y + b.y) / 2) / ((y2 - y1) / 2)) ** 2 <= 1 : null, room: null }; }
    if (d.tool === "text") return boxed(boxOf(d, P, w)); if (d.tool === "number") return boxed(pillOf(d, P));
    if (d.tool === "note") { const q = boxed(boxOf(d, P, w)); return { ...q, segs: q.segs.concat([[a, b]]) }; }
    if (d.tool === "prange" || d.tool === "drange") return { segs: box4(x1, y1, x2, y2), room: [x1, y1, x2, y2] };
    if (d.tool === "select") { const q = env.span(d); return q ? { segs: box4(q.x1, q.y1, q.x2, q.y2), room: [q.x1, q.y1, q.x2, q.y2], chip: d.style.text ? chipOf(d, q, env) : null } : { segs: [] }; }
    return { segs: chain(P) };
  }
  const within = (p, r, k) => p.x >= r[0] - k && p.x <= r[2] + k && p.y >= r[1] - k && p.y <= r[3] + k;
  function hit(f, p, px) {
    if (f.segs.some(([a, b]) => dist(p, a, b) <= px + (f.wide || 0))) return true;
    return !!(f.room && within(p, f.room, px)) || !!(f.inside && f.inside(p)) || !!(f.chip && within(p, [f.chip.x, f.chip.y, f.chip.x + f.chip.w, f.chip.y + f.chip.h], 2));
  }
  // the eraser from a to b crosses it: a line of it, or anything of a small one. Inside a big box nothing is crossed, so a mark
  // in a zone is rubbed out and the zone stays
  function crosses(f, a, b, px) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
    for (let i = 0; i <= n; i++) { const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }; if (f.segs.some(([u, v]) => dist(p, u, v) <= px + (f.wide || 0)) || (f.small && within(p, f.room, 0))) return true; }
    return false;
  }
  // a small mark beside a drawing: "C" says Claude drew it, "#3" is its name in the text Claude reads
  function mark(ctx, words, x, y, color) { const s = { fontSize: 10, bold: true }, w = Math.max(16, Math.ceil(widthOf(s, words)) + 8), b = { x, y, w, h: 16 }; round(ctx, b, 8); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.stroke(); write(ctx, words, x + w / 2, y + 8.5, s, "#ffffff", "center"); return w; }

  // the letters of the runs of candles: A to Z, then AA, AB. One is never given twice on a chart, so a letter in a talk names
  // one run for good: `most` is the highest place given so far (0 for none), the answer the next one free, with its place
  const letterAt = (n) => { let s = ""; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
  function nextLetter(used, most = 0) { const has = new Set(used); let n = Math.max(most, ...used.filter((t) => /^[A-Z]$/.test(t)).map((t) => t.charCodeAt(0) - 64)); do n++; while (has.has(letterAt(n))); return { n, letter: letterAt(n) }; }
  const nextNumber = (texts) => String(texts.reduce((m, t) => { const k = /^\d+/.exec(t || ""); return k ? Math.max(m, +k[0]) : m; }, 0) + 1);
  return { DEFAULTS, FIELDS, NAMES, POINTS, HOW, KEYS, GROUPS, HINT, WIDTHS, STROKES, WRITTEN, ONE_TIP, SHIFTED, TEXT_MOST, LABEL_MOST, CLAUDE, FONT, toolOf, fontOf, linesOf, boxOf, pillOf, thin, straight, paint, form, hit, crosses, mark, dist, rulerLabel, meets, freeOf, letterAt, TOOL_NAMES, iconOf, nextLetter, nextNumber, has: (t) => t in POINTS };
})();
if (typeof module !== "undefined") module.exports = DrawShapes;
