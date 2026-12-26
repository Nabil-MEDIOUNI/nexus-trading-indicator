// The flashlight (the trader, 24 Dec 2026: "highlighting mechanism ... tutorial wise ... highlight me points of the indcators/zones/candles/etc.
// flashlight"). A step names what is talked about, the rest of the chart goes dark, the light glides there, runs along a line or opens over a
// candle or a zone, and a small tag says its name and its number. The names, prices and places are read from what this chart drew, never from
// the step: a thing the chart does not show cannot be lit, and the answer says so. It lies over the chart, follows it as it moves, takes no
// click, and is in no picture he copies. Nothing is saved: it is a finger on the chart, not a drawing.
//   step   { on: [target, ...] }                       up to 6 targets, each with an optional tag of its own (tag: "" for none)
//   target { on: "candle", t, to, part }               one candle or a run. part: body, upper wick, lower wick, high, low, open, close
//          { on: "ema", which: fast|slow|both, t, to } { on: "break", t, how } { on: "swing", t, text, how } { on: "leg", t } { on: "inner", t }  a point of the dashed swings, the chart's own under 1H. The newest one without t
//          { on: "level", name } { on: "session", name, t, side }  side high or low: the line of that side, as far as it runs, { on: "equal", t, name } (name EQH or EQL) { on: "volume", t, to } { on: "table", tf, col }
//          { on: "sweep", name|p, t }                  what went past a level: from the level to the candle's end
//          { on: "drawing", id } { on: "price", p } { on: "box", t, to, hi, lo } { on: "path", points: [{ t, p }] }
"use strict";
(function (root) {
  const MARK = "#673ab7", INK = "#131722", MANY = 6, DARK = 0.36, SMALL = 14; // SMALL: px a candle, from there on it is seen without the loupe
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);
  const over = (a, b, pad = 0) => Math.max(0, Math.min(a.x2 + pad, b.x2) - Math.max(a.x1 - pad, b.x1)) * Math.max(0, Math.min(a.y2 + pad, b.y2) - Math.max(a.y1 - pad, b.y1));
  const TURN = /^(HH|LH|HL|LL|High|Low)( |$)/; // a name of a swing point, alone or first of a joined one
  const boxOf = (pts) => ({ x1: Math.min(...pts.map((p) => p.x)), x2: Math.max(...pts.map((p) => p.x)), y1: Math.min(...pts.map((p) => p.y)), y2: Math.max(...pts.map((p) => p.y)) });
  const grow = (b, x, y = x) => ({ x1: b.x1 - x, x2: b.x2 + x, y1: b.y1 - y, y2: b.y2 + y });

  // where the pointer runs: from a tag's edge to the thing. null: they stand side by side, no pointer
  function leadOf(a, b) {
    const y1 = Math.max(a.y1, b.y1), y2 = Math.min(a.y2, b.y2); // side by side: straight across the middle of what they share
    const p = { x: clamp((b.x1 + b.x2) / 2, a.x1 + 8, a.x2 - 8), y: y2 > y1 ? (y1 + y2) / 2 : clamp((b.y1 + b.y2) / 2, a.y1, a.y2) }, q = { x: clamp(p.x, b.x1, b.x2), y: clamp(p.y, b.y1, b.y2) };
    return Math.hypot(p.x - q.x, p.y - q.y) > 5 ? [p, q] : null;
  }
  // does a pointer run through this box?
  function runs([p, q], b) {
    let lo = 0, hi = 1;
    for (const [a, d, from, to] of [[p.x, q.x - p.x, b.x1, b.x2], [p.y, q.y - p.y, b.y1, b.y2]]) {
      if (!d) { if (a <= from || a >= to) return false; continue; }
      const m = (from - a) / d, n = (to - a) / d; lo = Math.max(lo, Math.min(m, n)); hi = Math.min(hi, Math.max(m, n));
    }
    return lo < hi;
  }
  // Where a tag of w by h stands beside its thing: never on another lit thing, a tag, the table, the legend or the words, inside the pane, and on
  // as few candles as can be, on a name only when nothing else is left. The nearest such place wins. null: there is no room at all
  function place(at, w, h, pane, never, candles, names = [], end = () => at, kept = null, leads = []) {
    // nor does its pointer run through a name, another lit thing or a tag (24 Dec 2026: one ran through PDH). A level's line it may cross
    const words = names.filter((n) => n.y2 - n.y1 > 4), lines = names.filter((n) => n.y2 - n.y1 <= 4); // over a level's line only before a pointer across the chart
    const own = (to, n) => over(to, n, 1) > 0 && n.x1 + n.x2 > 2 * to.x1 && n.x1 + n.x2 < 2 * to.x2; // the frame reaches a little over the candle beside it: that one is not its own
    const crossed = (b) => { const to = end(b), l = to && leadOf(b, to); return l ? (h < 100 ? never.filter((n) => n.cost != null && runs(l, n)).length * 900 : 0) /* through another tag's words: never (26 Dec 2026: two levels closed over at once) */ + Math.min(450, never.filter((n) => !own(to, n) && runs(l, n)).length * 300) /* a name of Nexus weighs more than any candle (the critic, 26 Dec 2026) */ + words.filter((n) => over(to, n) < 0.5 * over(n, n) && runs(l, n)).length * 900 + Math.min(h > 100 ? 400 : 240, candles.reduce((s, n) => s + (!own(to, n) && runs(l, n) ? (h > 100 ? 110 : 40) + (n.x2 - n.x1 > SMALL ? 4 : 2) * (n.x2 - n.x1) : 0), 0)) /* a wide candle weighs more: on a daily one ran through its body */ : 0; };
    let best = null;
    for (const d of [12, 20, 28, 38, 48, 62, 76, 94, 112, 136, 160, 190, 220, 260, 300]) {
      const cx = (at.x1 + at.x2) / 2, cy = (at.y1 + at.y2) / 2;
      // beside, but lower or higher: past a level that starts at the thing itself (24 Dec 2026: PDL sent the name of its low across the chart)
      const lower = [[at.x2 + d, at.y2 - 14], [at.x1 - d - w, at.y2 - 14], [at.x2 + d, at.y1 + 14 - h], [at.x1 - d - w, at.y1 + 14 - h]];
      // a tall thing: level with its top or its foot too (24 Dec 2026: a daily candle's name stood 223 px away)
      const edges = at.y2 - at.y1 > h + 8 ? [at.y1, at.y2 - h].flatMap((y) => [[at.x2 + d, y], [at.x1 - d - w, y]]) : [];
      // where it stood a step before, if that is near: a box that stays is easier to follow than one that jumps (24 Dec 2026)
      const gap = kept && Math.hypot(Math.max(0, kept.x1 - at.x2, at.x1 - kept.x2), Math.max(0, kept.y1 - at.y2, at.y1 - kept.y2)), stay = kept && d === 12 && gap < 80 ? [[kept.x1, kept.y1]] : [];
      const spots = [[cx - w / 2, at.y1 - d - h], [cx - w / 2, at.y2 + d], [at.x2 + d, cy - h / 2], [at.x1 - d - w, cy - h / 2], ...lower, [at.x2 + d * 0.7, at.y1 - d * 0.7 - h], [at.x2 + d * 0.7, at.y2 + d * 0.7], [at.x1 - d * 0.7 - w, at.y1 - d * 0.7 - h], [at.x1 - d * 0.7 - w, at.y2 + d * 0.7], ...edges, ...stay];
      for (const [i, [x0, y0]] of spots.entries()) {
        const x = i < 2 ? clamp(x0, pane.x1 + 4, pane.x2 - w - 4) : x0, b = { x1: x, x2: x + w, y1: y0, y2: y0 + h };
        if (b.x1 < pane.x1 + 4 || b.x2 > pane.x2 - 4 || b.y1 < pane.y1 + 4 || b.y2 > pane.y2 - 4 || never.some((n) => over(b, n, 6) > 0)) continue;
        const cost = (i === 12 + edges.length ? 0 : d + i * 0.5) + Math.min(400, candles.reduce((s, c) => { const o = over(b, c, 2); return s + (o > 0 ? 10 + o * 0.4 : 0); }, 0)) + words.filter((n) => over(b, n, 2) > 0).length * 1200 + (lines.some((n) => over(b, n, 2) > 0) ? (h > 100 ? 20 : 100) : 0) /* a big box may lie on an empty stretch of a level's line sooner than send its pointer through candles */ + leads.filter((l) => runs(l, b)).length * 300 /* nor on the pointer of an earlier tag (24 Dec 2026) */ + crossed(b);
        if (!best || cost < best.cost) best = { ...b, cost };
      }
    }
    return best;
  }

  // the words of a price, as the scale writes it
  const px = (p) => (Math.abs(p) >= 1000 ? p.toFixed(1) : Math.abs(p) >= 1 ? p.toFixed(2) : p.toPrecision(4));
  const newest = (list, t, at) => (t == null ? list[list.length - 1] : list.find((x) => at(x)));
  const session = (name) => String(name).toLowerCase().replace(/^ny\b/, "new york");

  // one drawing: a line along its points, or the box it covers
  function drawn(d, ps, p, t, name, facts, first, end) {
    if (d.tool === "horzray" || d.tool === "hline") return { kind: "line", pts: [{ t: d.tool === "hline" ? first : t[0], p: p[0] }, { t: end, p: p[0] }], name: name || px(p[0]), facts };
    if (["path", "trend", "arrow", "brush", "highlight"].includes(d.tool) && ps.length > 1) return { kind: "line", pts: ps, name, facts };
    if (ps.length < 2) return { kind: "price", p: p[0], t: t[0], name, facts };
    return { kind: "box", t: Math.min(...t), to: Math.max(...t), hi: facts.high, lo: facts.low, name, facts };
  }

  // how: true on a break or a swing point: the candles that made it, for the loupe (the trader, 24 Dec 2026: "learn what makes a bos and choch, learning
  // the candles"). The turn with its neighbours, the candle that went past, and the price it had to pass. null stands for the candles left out between
  function made(b, from, to, p, before) {
    const i = b.findIndex((x) => x.time === from), j = b.findIndex((x) => x.time === to); if (i < 0 || j <= i) return null;
    return { l: j - i < 10 ? b.slice(Math.max(0, i - 1), j + 1) : [...b.slice(Math.max(0, i - 1), i + 2), null, ...b.slice(j - before, j + 1)], on: [b[i], b[j]], p, t: from };
  }
  // a swing turn stands once a later candle is the lowest (after a high) or the highest (after a low) of the last ten
  function turned(b, t, at, high) {
    const i = b.findIndex((x) => x.time === t), j = b.findIndex((x) => x.time === at); if (i < 0 || j <= i || j < 9) return null;
    const nine = b.slice(j - 9, j), k = high ? "low" : "high", p = nine.reduce((q, x) => (high ? Math.min(q, x[k]) : Math.max(q, x[k])), nine[0][k]);
    return { l: i >= j - 10 ? b.slice(Math.max(0, j - 10), j + 1) : [b[i], null, ...b.slice(j - 9, j + 1)], on: [b[i], b[j]], p, t: nine[0].time };
  }

  // what a target is on this chart: { kind: "box" | "line" | "dom", ... , name, facts } or { missing: why }. c: the chart, view: what else is there
  function find(c, g, view = {}) {
    const b = c.bars, ov = c.state.overlay, on = c.shown ? c.shown() : {}, ms = c.tfMs(), no = (why) => ({ missing: why });
    if (!b.length) return no("The chart has no candles yet.");
    const last = b[b.length - 1], end = view.moment != null ? view.moment : Infinity;
    const at = (t) => (t == null ? last : c.barAt(t)), here = (t, bar) => bar && (t == null || t < bar.time + ms);
    const run = (from, to) => { const i = b.indexOf(from), j = b.indexOf(to); return b.slice(Math.min(i, j), Math.max(i, j) + 1); };
    if (g.on === "candle" || g.on === "volume") {
      let a = at(g.t), z = g.to == null ? a : at(g.to); if (!here(g.t, a) || !here(g.to, z)) return no("There is no candle at that time.");
      if (g.t == null && g.back) { a = b[b.length - 1 - g.back]; z = a; if (!a) return no("There is no candle that far back."); }
      const l = run(a, z), hi = Math.max(...l.map((x) => x.high)), lo = Math.min(...l.map((x) => x.low)), one = l.length === 1, open = l[l.length - 1].time + ms > end;
      const facts = { t: l[0].time, to: l[l.length - 1].time, candles: l.length, open: l[0].open, high: hi, low: lo, close: l[l.length - 1].close, volume: l.reduce((s, x) => s + (x.volume || 0), 0), forming: open };
      if (g.on === "volume") return on.volume ? { kind: "volume", a: l[0], z: l[l.length - 1], most: Math.max(...l.map((x) => x.volume || 0)), name: one ? "Volume" : `Volume of ${l.length} candles`, facts } : no("The volume is off on this chart.");
      const top = Math.max(a.open, a.close), bot = Math.min(a.open, a.close), PART = { body: [top, bot], "upper wick": [a.high, top], "lower wick": [bot, a.low], high: [a.high, a.high], low: [a.low, a.low], open: [a.open, a.open], close: [a.close, a.close] };
      if (g.part) {
        const p = PART[g.part]; if (!p || !one) return no("A part is of one candle: body, upper wick, lower wick, high, low, open or close.");
        if (p[0] === p[1] && /wick/.test(g.part)) return no(`This candle has no ${g.part}.`);
        return { kind: "candles", l, hi: p[0], lo: p[1], loupe: true, part: g.part, name: `${g.part[0].toUpperCase()}${g.part.slice(1)} ${p[0] === p[1] ? px(p[0]) : `${px(Math.min(...p))} to ${px(Math.max(...p))}`}`, facts };
      }
      return { kind: "candles", l, hi, lo, loupe: l.length <= 3, name: one ? (open ? "Still open" : `${a.close > a.open ? "Closed up" : a.close < a.open ? "Closed down" : "Closed flat"}, ${px(a.open)} to ${px(a.close)}`) : `${l.length} candles`, facts };
    }
    if (g.on === "box") return g.hi > g.lo && g.to >= g.t ? { kind: "box", t: g.t, to: g.to, hi: g.hi, lo: g.lo, name: "", facts: { high: g.hi, low: g.lo } } : no("A box is from t to to, and from lo to hi.");
    if (g.on === "path") return (g.points || []).length > 1 ? { kind: "line", pts: g.points, name: "", facts: {} } : no("A path has two points or more.");
    if (g.on === "price") return Number.isFinite(g.p) ? { kind: "price", p: g.p, name: px(g.p), facts: { price: g.p } } : no("A price is a number.");
    if (g.on === "drawing") {
      const d = (view.drawings || []).find((x) => x.id === g.id); if (!d) return no("That drawing is not on this chart now.");
      if ((d.vis || {})[c.tf] === false || d.hidden) return no("That drawing is hidden on this timeframe.");
      const ps = d.points || [], p = ps.map((x) => x.p), t = ps.map((x) => x.t), name = (d.style && d.style.text) || (/^(rect)$/.test(d.tool) ? "Zone" : ""), facts = { high: Math.max(...p), low: Math.min(...p) };
      const f = drawn(d, ps, p, t, name, facts, b[0].time, last.time + 20 * ms); return Object.assign(f, { own: name ? d : null }); // its own name on the chart is lit, never said twice
    }
    if (g.on === "table") {
      const el = view.table, head = el && [...el.querySelectorAll("tr")], cols = ["tf", "internal", "swing", "ema"], row = head && head.find((r) => (r.cells[0] || {}).textContent.trim().toLowerCase() === String(g.tf || "").toLowerCase());
      if (!row) return no(`The Nexus table shows no row ${g.tf || ""} now.`);
      const k = g.col ? cols.indexOf(String(g.col).toLowerCase()) : -1, cell = k > 0 ? row.cells[k] : row; if (g.col && k < 1) return no("The table's columns are Internal, Swing and EMA.");
      const says = (x) => (x ? { "▲": "up", "▼": "down" }[x.textContent.trim()] || "mixed" : null);
      return { kind: "dom", el: cell, name: k > 0 ? `${row.cells[0].textContent.trim()} ${g.col.toLowerCase() === "ema" ? "EMA" : g.col.toLowerCase()}: ${says(cell)}` : "", facts: k > 0 ? { says: says(cell) } : { internal: says(row.cells[1]), swing: says(row.cells[2]), ema: says(row.cells[3]) } };
    }
    // the Nexus parts: only what the chart draws at this moment
    if (!ov) return no("Nexus has drawn nothing here yet.");
    if (g.on === "ema") {
      if (!on.ema) return no("The EMAs are off on this chart.");
      const to = g.to == null ? last.time : g.to, from = g.t == null ? to - 47 * ms : g.t, l = ov.ema.filter((x) => x.t >= from && x.t <= to && x.fast != null && x.slow != null); if (l.length < 2) return no("There is no EMA there.");
      const which = g.which || "both", z = l[l.length - 1], line = (k) => l.map((x) => ({ t: x.t, p: x[k] })), facts = { fast: z.fast, slow: z.slow, state: z.fast > z.slow ? "fast over slow" : z.fast < z.slow ? "fast under slow" : "crossing" };
      if (which === "both") return { kind: "band", a: line("fast"), b: line("slow"), name: `Fast EMA ${z.fast > z.slow ? "over" : "under"} slow`, facts };
      return which === "fast" || which === "slow" ? { kind: "line", pts: line(which), name: `${which === "fast" ? "Fast" : "Slow"} EMA ${px(z[which])}`, facts } : no("The EMAs are fast, slow or both.");
    }
    if (g.on === "break") {
      const x = on.breaks && newest(ov.breaks, g.t, (q) => c.barAt(g.t) && q.t2 === c.barAt(g.t).time); if (!x) return no(on.breaks ? "Nexus shows no break there." : "The breaks are off on this chart.");
      return { kind: "line", how: g.how ? made(b, x.t1, x.t2, x.y, 2) : null, pts: [{ t: x.t1, p: x.y }, { t: x.t2, p: x.y }], room: x.dir === 1 ? -1 : 1, word: x.isChoch ? "ChoCH" : "BOS", name: `${x.isChoch ? "CHoCH" : "BOS"} ${x.dir === 1 ? "up" : "down"} ${px(x.y)}`, facts: { word: x.isChoch ? "CHoCH" : "BOS", dir: x.dir === 1 ? "up" : "down", price: x.y, t: x.t2 } };
    }
    if (g.on === "swing" || g.on === "leg") {
      if (!on.swings) return no("The swings are off on this chart.");
      const lv = ov.swings.live, l = ov.swings.labels.map((x) => ({ t: x.t, y: x.y, text: x.text, high: x.isHigh, made: x.made })).concat(lv && lv.t1 != null && lv.y1 != null ? [{ t: lv.t2, y: lv.y2, text: lv.text, high: lv.isHigh, live: true }] : []);
      const own = l.filter((x) => !g.text || x.text === g.text), x = newest(own, g.t, (q) => c.barAt(g.t) && q.t === c.barAt(g.t).time); if (!x) return no("Nexus shows no such swing point.");
      if (g.on === "swing") return { kind: "point", how: g.how ? turned(b, x.t, x.made, x.high) : null, t: x.t, p: x.y, up: x.high, name: `${x.text} ${px(x.y)}`, facts: { word: x.text, price: x.y, t: x.t, forming: !!x.live } };
      const p = l[l.indexOf(x) - 1]; return p ? { kind: "line", pts: [{ t: p.t, p: p.y }, { t: x.t, p: x.y }], name: `${p.text} to ${x.text}`, facts: { from: p.y, to: x.y } } : no("That is the first swing point.");
    }
    // a turn both lines share wears the name of the solid one: the ring takes it in
    const named = (o, t, p, high) => { const s = o.swings, l = s ? s.labels.concat(s.live ? [{ t: s.live.t2, y: s.live.y2, isHigh: s.live.isHigh }] : []) : []; return l.some((q) => q.isHigh === high && q.y === p && Math.abs(q.t - t) < 3600000); };
    if (g.on === "inner") {
      const l = on.swings && ov.overlay && ov.overlay.length ? ov.overlay : null; if (!l) return no("The chart shows no dashed swings.");
      const x = newest(l, g.t, (q) => c.barAt(g.t) && q.t2 === c.barAt(g.t).time); if (!x) return no("The dashed line has no turn there.");
      const high = x.y2 > x.y1, tf = { "1m": "1m", "5m": "5m", "15m": "15m" }[c.tf] || ""; return { kind: "point", how: g.how ? turned(b, x.t2, x.made, high) : null, bare: !named(ov, x.t2, x.y2, high), t: x.t2, p: x.y2, up: high, name: `${tf} ${x.text} ${px(x.y2)}`.trim(), facts: { word: x.text, price: x.y2, t: x.t2, forming: !!x.live } };
    }
    if (g.on === "level") {
      const x = on.levels && ov.levels.find((q) => q.text.toUpperCase() === String(g.name || "").toUpperCase()); if (!x) return no(`The chart shows no level ${g.name || ""}.`);
      return { kind: "line", pts: [{ t: x.t1, p: x.y }, { t: x.t2, p: x.y }], level: x.text, name: `${x.text} ${px(x.y)}`, facts: { word: x.text, price: x.y, t: x.t1 } };
    }
    if (g.on === "equal") {
      const kind = g.name ? ov.equal.filter((q) => q.text === String(g.name).toUpperCase()) : ov.equal, x = on.equal && (kind.find((q) => q.t2 === g.t) || newest(kind, g.t, (q) => q.t1 <= g.t && q.t2 >= g.t)); if (!x) return no("The chart shows no equal highs or lows there.");
      return { kind: "line", pts: [{ t: x.t1, p: x.y1 }, { t: x.t2, p: x.y2 }], name: `${x.text === "EQH" ? "Equal highs" : "Equal lows"} ${px(x.text === "EQH" ? Math.max(x.y1, x.y2) : Math.min(x.y1, x.y2))}`, facts: { word: x.text, prices: [x.y1, x.y2] } };
    }
    if (g.on === "session") {
      const l = on.sessions ? ov.sessions.boxes.filter((x) => !g.name || x.name.toLowerCase().startsWith(session(g.name))).sort((p, q) => p.t1 - q.t1) : [], x = newest(l, g.t, (q) => q.t1 <= g.t && q.t2 >= g.t);
      if (x && g.side) { // one side's line: it starts at the candle that made it, and ends where price touched it (concept 3)
        const high = g.side === "high", y = high ? x.top : x.bottom, s = ov.sessions.lines.find((q) => q.key === x.key && q.kind === g.side && q.y === y && q.t1 >= x.t1 && q.t1 <= x.t2);
        return s ? { kind: "line", pts: [{ t: s.t1, p: s.y }, { t: s.t2, p: s.y }], room: high ? -1 : 1, name: `${x.name} ${g.side} ${px(s.y)}`, facts: { word: `${x.name} ${g.side}`, price: s.y, t: s.t1, end: s.t2 } } : no(`The chart shows no line of the ${x.name} ${g.side} there.`);
      }
      return x ? { kind: "box", t: x.t1, to: x.t2, hi: x.top, lo: x.bottom, name: `${x.name} ${px(x.bottom)} to ${px(x.top)}`, facts: { word: x.name, high: x.top, low: x.bottom, t: x.t1 } } : no(`The chart shows no session ${g.name || ""} there.`);
    }
    if (g.on === "sweep") {
      const lv = g.name ? ov.levels.find((q) => q.text.toUpperCase() === String(g.name).toUpperCase()) : null, p = lv ? lv.y : g.p, a = at(g.t); if (!Number.isFinite(p)) return no(`The chart shows no level ${g.name || ""}.`);
      if (!here(g.t, a)) return no("There is no candle at that time.");
      const up = a.high > p && Math.min(a.open, a.close) < p, down = a.low < p && Math.max(a.open, a.close) > p; if (!up && !down) return no("That candle did not go past the level and come back.");
      const by = up ? a.high - p : p - a.low;
      return { kind: "candles", l: [a], hi: up ? a.high : p, lo: up ? p : a.low, loupe: true, part: "sweep", name: `${p >= 10 && by < 0.005 ? "Less than 0.01" : p >= 10 ? by.toFixed(2) : px(by)} past ${lv ? lv.text : px(p)}`, facts: { level: p, by, side: up ? "over" : "under", t: a.time } };
    }
    return no(`Nothing is called ${g.on}.`);
  }

  // The loupe: the candles that matter drawn large, beside them, for the chart itself stays wide (the trader, 23 Dec 2026: "why you always have to
  // zoom in like that?"). It holds the lit candles and up to two on each side, in the chart's own colours
  const LOUPE = { w: 176, how: 236, h: 168 };
  function loupe(g, r, f, c, theme) {
    const all = c.bars, how = f.how, on = how ? how.on : f.l, i = how ? 0 : all.indexOf(f.l[0]), j = how ? 0 : all.indexOf(f.l[f.l.length - 1]), l = how ? how.l : all.slice(Math.max(0, i - 2), j + 3), real = l.filter(Boolean), hi = Math.max(...real.map((x) => x.high)), lo = Math.min(...real.map((x) => x.low)), pad = 20, tall = hi - lo || 1;
    const y = (p) => r.y1 + pad + ((hi - p) / tall) * (r.y2 - r.y1 - 2 * pad), step = (r.x2 - r.x1 - 20) / l.length;
    g.save(); g.fillStyle = theme.background; g.strokeStyle = MARK; g.lineWidth = 1.5; g.beginPath(); g.roundRect(r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1, 8); g.fill(); g.stroke();
    l.forEach((x, k) => {
      const mid = r.x1 + 10 + (k + 0.5) * step; if (!x) { g.fillStyle = theme.wick; g.globalAlpha = 0.5; for (const d of [-4, 0, 4]) { g.beginPath(); g.arc(mid + d, (r.y1 + r.y2) / 2, 1.2, 0, 7); g.fill(); } return; } // candles left out
      const w = Math.min(22, step * 0.62), top = y(Math.max(x.open, x.close)), bot = y(Math.min(x.open, x.close)), lit = on.includes(x);
      g.globalAlpha = lit ? 1 : 0.28; g.strokeStyle = theme.wick; g.lineWidth = lit ? 1.5 : 1; g.beginPath(); g.moveTo(mid, y(x.high)); g.lineTo(mid, y(x.low)); g.stroke();
      g.fillStyle = x.close >= x.open ? theme.up : theme.down; g.fillRect(mid - w / 2, top, w, Math.max(1.5, bot - top)); g.strokeRect(mid - w / 2, top, w, Math.max(1.5, bot - top));
      if (lit && f.part) { const a = y(f.hi), z = y(f.lo); g.fillStyle = "rgba(103, 58, 183, 0.24)"; g.fillRect(mid - w / 2 - 6, Math.min(a, z) - (a === z ? 1.5 : 0), w + 12, Math.max(3, z - a)); }
    });
    // the price that had to be passed, from the turn to the candle that passed it
    if (how) { const a = l.findIndex((x) => x && x.time === how.t), z = l.length - 1; g.globalAlpha = 1; g.strokeStyle = MARK; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(r.x1 + 10 + (a + 0.5) * step, y(how.p)); g.lineTo(r.x1 + 10 + (z + 1) * step, y(how.p)); g.stroke(); g.setLineDash([]); }
    g.restore();
  }

  function attach(c, el, o = {}) {
    const calm = () => (root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches) || document.hidden, view = () => ({ table: document.getElementById("cvTable"), moment: c.moment ? c.moment() : null, ...(o.view ? o.view() : {}) });
    let cv = null, lit = [], raf = 0, t0 = 0, veil = 0, want = 0, from = null, sig = "", done = null, going = 0, tick = 0, home = 0, left = 0, stood = null;
    const theme = root.NexusChart ? root.NexusChart.THEME : {};
    const pane = () => ({ x1: 0, y1: 0, x2: el.clientWidth - c.priceScaleWidth(), y2: c.mainPaneHeight() });
    const rectOf = (e) => { if (!e || !e.offsetWidth) return null; const a = e.getBoundingClientRect(), b = el.getBoundingClientRect(); return { x1: a.left - b.left, x2: a.right - b.left, y1: a.top - b.top, y2: a.bottom - b.top }; };
    const X = (t) => c.xAt(t), Y = (p) => c.series.priceToCoordinate(p), wide = () => { const b = c.bars, n = b.length; if (n < 2) return 6; const a = c.xOf(b[n - 1].time), z = c.xOf(b[n - 1].time + c.tfMs()); return a != null && z != null && z > a ? z - a : 6; };
    // a target in pixels, now: a box, or a line of points. null while it is out of the chart's reach
    function shape(f) {
      const w = wide(), P = pane(), ok = (q) => q.every((v) => v != null && Number.isFinite(v));
      if (f.kind === "candles" || f.kind === "volume") {
        const q = [c.xOf((f.a || f.l[0]).time), c.xOf((f.z || f.l[f.l.length - 1]).time)]; if (!ok(q)) return null;
        if (f.kind === "volume") { const top = c.yOfVolume(f.most); return top == null ? null : { box: { x1: q[0] - w / 2, x2: q[1] + w / 2, y1: top, y2: P.y2 } }; }
        const y = [Y(f.hi), Y(f.lo)]; return ok(y) ? { box: { x1: q[0] - w / 2, x2: q[1] + w / 2, y1: y[0], y2: y[1] } } : null;
      }
      if (f.kind === "box") { const q = [X(f.t), X(f.to), Y(f.hi), Y(f.lo)]; return ok(q) ? { box: { x1: q[0], x2: Math.max(q[1], q[0] + 2), y1: q[2], y2: q[3] } } : null; }
      if (f.kind === "point") { const q = [c.xOf(f.t), Y(f.p)]; if (f.bare) return ok(q) ? { box: { x1: q[0] - 6, x2: q[0] + 6, y1: q[1] - 6, y2: q[1] + 6 } } : null; /* Nexus writes no name there: the turn itself */ if (!ok(q)) return null;
        const b = { x1: q[0] - 11, x2: q[0] + 11, y1: q[1] - (f.up ? 17 : 4), y2: q[1] + (f.up ? 4 : 17) }, n = ((c.layer && c.layer.labelLayout) || []).find((z) => TURN.test(z.text) && z.left <= q[0] && z.right >= q[0] && (f.up ? z.bottom <= q[1] + 1 && z.top > q[1] - 44 : z.top >= q[1] - 1 && z.bottom < q[1] + 44));
        if (n && (f.up ? q[1] - n.bottom : n.top - q[1]) > 16) return { box: { x1: q[0] - 6, x2: q[0] + 6, y1: q[1] - 6, y2: q[1] + 6 } }; /* its name found room only further off: the turn itself, not the candles between (24 Dec 2026) */
        return { box: n ? { x1: Math.min(b.x1, n.left), x2: Math.max(b.x2, n.right), y1: Math.min(b.y1, n.top), y2: Math.max(b.y2, n.bottom) } : b }; } // the whole name goes inside, "HH · EQH" is wider than HH (24 Dec 2026)
      if (f.kind === "price") { const y = Y(f.p); return y == null ? null : f.t != null ? { box: { x1: X(f.t) - 8, x2: X(f.t) + 8, y1: y - 8, y2: y + 8 } } : { box: { x1: P.x2, x2: el.clientWidth, y1: y - 10, y2: y + 10 } }; }
      if (f.kind === "dom") { const b = f.el.isConnected ? rectOf(f.el) : null; return b ? { box: b } : null; }
      const line = (l) => l.map((q) => ({ x: c.xOf(q.t), y: Y(q.p) })).filter((q) => ok([q.x, q.y]));
      if (f.kind === "band") { const a = line(f.a), b = line(f.b); return a.length > 1 && b.length > 1 ? { pts: a.map((q, i) => ({ x: q.x, y: (q.y + (b[i] || q).y) / 2 })), fat: a.map((q, i) => Math.abs(q.y - (b[i] || q).y)) } : null; }
      const l = line(f.pts); if (l.length < 2) return null; const ends = [l[0].x, l[l.length - 1].x]; // the marker pen stops where the line does, never through its name
      // a level is lit to the end of its own name, wherever the chart had room for it
      // a break too: its word stands on its line, or beside it when another name had that place
      const own = f.word && ((c.layer && c.layer.labelLayout) || []).filter((q) => q.text.split(" · ").includes(f.word) && Math.abs((q.top + q.bottom) / 2 - l[0].y) < 14).map((q) => ({ q, far: Math.max(0, q.left - l[1].x, l[0].x - q.right) })).sort((p, q) => p.far - q.far)[0];
      if (own && own.far < 60) { if (own.q.right > l[1].x) l.push({ x: own.q.right, y: l[1].y }); if (own.q.left < l[0].x) l.unshift({ x: own.q.left, y: l[0].y }); }
      const word = f.level && ((c.layer && c.layer.labelLayout) || []).find((q) => q.text.split(" · ").includes(f.level)); if (word) l.push({ x: Math.max(l[1].x, word.right), y: l[1].y });
      if (f.room) for (const q of l) q.y += f.room * 5; // its word stands on that side of it
      return f.word || f.level ? { pts: l, ends } : { pts: l };
    }
    // where a drawing's own name stands (draw-tools.js nameOf), while it is in the view
    const nameBox = (f) => { const at = f.own && o.view && (o.view().nameOf || (() => null))(f.own), P = pane(); return at && at.x > P.x1 && at.x + at.w < P.x2 && at.y > P.y1 + 6 && at.y < P.y2 - 6 ? { x1: at.x - 5, x2: at.x + at.w + 5, y1: at.y - 9, y2: at.y + 9 } : null; };
    const wrap = (s) => (s.box ? s.box : grow(boxOf(s.pts), 9));
    // the part of a line lit so far, k from 0 to 1 by its length
    function until(pts, k) {
      const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
      const go = len[len.length - 1] * k, out = [pts[0]]; let i = 1;
      for (; i < pts.length && len[i] <= go; i++) out.push(pts[i]);
      if (i < pts.length) { const f = (go - len[i - 1]) / (len[i] - len[i - 1] || 1); out.push({ x: mix(pts[i - 1].x, pts[i].x, f), y: mix(pts[i - 1].y, pts[i].y, f) }); }
      return out;
    }
    function canvas() {
      if (!cv) { cv = document.createElement("canvas"); cv.className = "cv-light"; cv.setAttribute("aria-hidden", "true"); el.parentNode.appendChild(cv); }
      const d = root.devicePixelRatio || 1, w = el.clientWidth, h = el.clientHeight, W = Math.round(w * d), H = Math.round(h * d);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.width = w + "px"; cv.style.height = h + "px"; }
      cv.style.left = el.offsetLeft + "px"; cv.style.top = el.offsetTop + "px";
      const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return g;
    }
    // a hole in the dark with a soft edge: 9 rings of 2 px, each a little clearer than the one around it
    const SOFT = [...Array(9)].map((_, i) => [16 - 2 * i, i === 8 ? 1 : 0.08 + 0.05 * i]);
    function hole(g, draw, a) { g.save(); g.globalCompositeOperation = "destination-out"; g.fillStyle = g.strokeStyle = "#000"; for (const [more, k] of SOFT) { g.globalAlpha = k * a; draw(more); } g.restore(); }
    const rounded = (g, b, m) => { g.beginPath(); g.roundRect(b.x1 - m, b.y1 - m, b.x2 - b.x1 + 2 * m, b.y2 - b.y1 + 2 * m, 5 + m); g.fill(); };
    const stroke = (g, pts, w) => { g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); };
    const TRAVEL = 420, OPEN = 480, GAP = 260; // ms: the way there, the opening, and from one target to the next
    // the candles a loupe stands for: its own, and its neighbour's when they share it
    const both = (x) => { const p = wrap(x.s), q = x.two && x.mate && x.mate.s ? wrap(x.mate.s) : p; return { x1: Math.min(p.x1, q.x1), x2: Math.max(p.x2, q.x2), y1: Math.min(p.y1, q.y1), y2: Math.max(p.y2, q.y2) }; };
    const apart = (x, b) => { const at = wrap(x.s); return { ...b, x1: x.left ? Math.max(b.x1, at.x1 + 1) : b.x1, x2: x.right ? Math.min(b.x2, at.x2 - 1) : b.x2 }; };
    // a tag and a loupe, placed once and carried along. Placed again when the chart moved them onto something
    function settle() {
      // side by side: the older one is called "Before", and their frames share the room between them (24 Dec 2026: on a daily they cut into each other)
      const next = (x, y) => x.s && y.s && x.f.kind === "candles" && y.f.kind === "candles" && !x.f.part && !y.f.part && c.bars.indexOf(x.f.l[x.f.l.length - 1]) + 1 === c.bars.indexOf(y.f.l[0]);
      // two levels at one price share one tag (25 Dec 2026: Asia's high was the last 4H's too, and two tags said one number twice)
      const flat = (x) => x.tag && x.f.kind === "line" && x.f.pts.length === 2 && x.f.pts[0].p === x.f.pts[1].p, cut = (t) => [t.slice(0, t.lastIndexOf(" ")), t.slice(t.lastIndexOf(" ") + 1)];
      lit.forEach((x, k) => { const h = flat(x) && x.tag === x.f.name && lit.slice(0, k).find((y) => flat(y) && y.f.pts[0].p === x.f.pts[0].p && cut(y.tag)[1] === cut(x.tag)[1]); if (h) { h.tag = `${cut(h.tag)[0]}, ${cut(x.tag).join(" ")}`; x.tag = ""; } });
      for (const x of lit) { x.left = x.right = null; x.said = x.tag; }
      for (const x of lit) for (const y of lit) if (x !== y && next(x, y)) { x.right = y; y.left = x; if (x.tag && x.tag === x.f.name) x.said = `Before: ${x.tag[0].toLowerCase()}${x.tag.slice(1)}`; }
      const P = pane(), never = lit.map((x) => x.s && apart(x, grow(wrap(x.s), 3))).concat(["cvLegend", "cvTable"].map((id) => rectOf(document.getElementById(id))), [...el.querySelectorAll(".play-say.on")].map(rectOf)).filter(Boolean);
      const w = wide(), b = c.bars, seen = [], names = []; for (let i = b.length - 1; i >= 0; i--) { const x = c.xOf(b[i].time); if (x == null || x < -w) break; if (x < P.x2) seen.push({ x1: x - w / 2, x2: x + w / 2, y1: Y(b[i].high), y2: Y(b[i].low) }); }
      for (const x of lit) { const n = nameBox(x.f); if (n) never.push(n); }
      // the names Nexus writes (LH, P4HL, CHoCH): no tag on them while there is room beside (24 Dec 2026: one lay on P4HL)
      for (const q of (c.layer && c.layer.labelLayout) || []) names.push({ x1: q.left, x2: q.right, y1: q.top, y2: q.bottom });
      for (const q of (c.layer && c.layer.levelLines) || []) names.push({ x1: q.x1, x2: q.x2, y1: q.y - 1, y2: q.y + 1 }); // nor on a level's line (24 Dec 2026)
      // the ways A and B, and every other drawn line: no tag on them where there is room beside (24 Dec 2026: PDH's lay on A)
      for (const d of view().drawings || []) {
        if (!["path", "trend", "arrow"].includes(d.tool) || d.hidden || (d.vis || {})[c.tf] === false) continue;
        const q = d.points.map((p) => ({ x: c.xOf(p.t), y: Y(p.p) })); if (q.some((p) => p.x == null || p.y == null)) continue;
        for (let i = 1; i < q.length; i++) { const n = clamp(Math.ceil(Math.hypot(q[i].x - q[i - 1].x, q[i].y - q[i - 1].y) / 10), 1, 200); for (let k = 0; k <= n; k++) { const x = mix(q[i - 1].x, q[i].x, k / n), y = mix(q[i - 1].y, q[i].y, k / n); seen.push({ x1: x - 6, x2: x + 6, y1: y - 6, y2: y + 6 }); } }
      }
      const g = cv.getContext("2d"); g.font = '600 12px -apple-system, "Segoe UI", sans-serif';
      // two candles side by side share one loupe, the older one is called "Before" (24 Dec 2026: two boxes showed the same candles and hid the chart)
      const big = (x) => x.s && x.f.loupe && !x.f.part && w * x.f.l.length < SMALL * 3 && w < SMALL;
      for (const x of lit) { x.tagAt = x.loupeAt = x.host = x.two = x.mate = null; }
      for (const x of lit) for (const y of lit) {
        if (x.right !== y) continue;
        if (!big(x) || !big(y) || x.two || y.two || x.f.l.length + y.f.l.length > 3) continue;
        const [one, other] = lit.indexOf(x) < lit.indexOf(y) ? [x, y] : [y, x]; one.two = other.two = x.f.l.concat(y.f.l); other.host = one; one.mate = other;
      }
      const leads = []; // the pointers of the tags placed so far
      for (const x of lit) {
        if (!x.s) continue; const at = x.host ? wrap(x.s) : both(x), near = { x1: clamp(at.x1, P.x1, P.x2), x2: clamp(at.x2, P.x1, P.x2), y1: clamp(at.y1, P.y1, P.y2), y2: clamp(at.y2, P.y1, P.y2) }, T = rectOf(document.getElementById("cvTable"));
        if (T && x.s.pts && near.y1 >= T.y1 && near.y2 <= T.y2 && near.x1 < T.x1 - 20 && near.x2 > T.x1) near.x2 = T.x1 - 6; // named where it is seen
        // a long line is named at its middle, a level near its newest end
        const by = x.s.pts && near.x2 - near.x1 > 160 ? (() => { const q = x.s.pts.filter((p) => p.x >= P.x1 && p.x <= P.x2), m = q[Math.floor(q.length / 2)] || x.s.pts[0]; return q.length > 2 ? { x1: m.x - 8, x2: m.x + 8, y1: m.y - 10, y2: m.y + 10 } : { ...near, x1: near.x2 - 120 }; })() : near;
        if (!x.host && (x.f.how || (x.f.loupe && w * x.f.l.length < SMALL * 3 && w < SMALL))) { x.loupeAt = place(by, x.f.how ? LOUPE.how : LOUPE.w, LOUPE.h, P, never, seen, names, () => grow(at, 5), stood, leads); if (x.loupeAt) { never.push(x.loupeAt); stood = x.loupeAt; const l = leadOf(x.loupeAt, grow(at, 5)); if (l) leads.push(l); } }
        const size = (z) => Math.ceil(g.measureText(z.said).width) + 20, pair = x.mate && x.loupeAt && x.tag && x.mate.tag ? (x.f.l[0].time < x.mate.f.l[0].time ? [x, x.mate] : [x.mate, x]) : null;
        if (pair) { // their two names stand as one block, the older one on top
          const t = place(x.loupeAt, Math.max(...pair.map(size)), 58, P, never, seen, names, () => null, null, leads);
          pair.forEach((z, k) => { z.by = by; z.tagAt = t && { x1: t.x1, x2: t.x1 + size(z), y1: t.y1 + 32 * k, y2: t.y1 + 32 * k + 26 }; }); if (t) never.push(t);
        } else if (x.tag && !(x.host && x.host.tag)) { const wide1 = Math.ceil(g.measureText(x.said).width) + 20, box = x.host ? x.host.loupeAt : x.loupeAt; x.by = by; x.tagAt = place(box || by, wide1, 26, P, never, seen, names, (b) => (box || x.f.kind === "dom" ? null : pointed(x, b)), null, leads); if (x.tagAt) { never.push(x.tagAt); const to = !box && x.f.kind !== "dom" && pointed(x, x.tagAt), l = to && leadOf(x.tagAt, to); if (l) leads.push(l); } }
        x.by = by;
      }
    }
    // the place on a line nearest to its tag: the pointer ends there, on the line itself
    function onLine(x, a) {
      const e = x.s.ends, up = (x.f.room || 0) * 5, m = { x: (a.x1 + a.x2) / 2, y: (a.y1 + a.y2) / 2 }, P = pane(), T = rectOf(document.getElementById("cvTable")); let best = null;
      x.s.pts.forEach((q, i) => {
        if (!i) return; const p = x.s.pts[i - 1], dx = q.x - p.x, dy = q.y - p.y, k = clamp(((m.x - p.x) * dx + (m.y - p.y) * dy) / (dx * dx + dy * dy || 1), 0, 1), o = { x: clamp(p.x + dx * k, e ? e[0] : -1e9, e ? e[1] : 1e9), y: p.y + dy * k - up };
        // the end of the line lies under the Nexus table: the pointer goes to where it comes out (26 Dec 2026: PWH's tag pointed into the table)
        if (T && dx && o.x > T.x1 - 6 && o.x < T.x2 + 6 && o.y > T.y1 && o.y < T.y2) { const z = [T.x1 - 6, T.x2 + 6].map((v) => (v - p.x) / dx).filter((v) => v >= 0 && v <= 1).sort((v, w) => Math.abs(v - k) - Math.abs(w - k))[0]; if (z == null) return; o.x = p.x + dx * z; o.y = p.y + dy * z - up; }
        const far = Math.hypot(o.x - m.x, o.y - m.y);
        if (o.x >= P.x1 && o.x <= P.x2 && (!best || far < best.far)) best = { ...o, far };
      });
      return best ? { x1: best.x, x2: best.x, y1: best.y, y2: best.y } : x.by;
    }
    const pointed = (x, t) => (x.s.box ? apart(x, grow(x.s.box, 5)) : x.s.fat ? x.by : onLine(x, t)); // where the pointer of tag t ends
    function lead(g, a, b) { // from a tag's edge to the thing
      const l = leadOf(a, b); if (l) { g.strokeStyle = MARK; g.lineWidth = 1.25; g.beginPath(); g.moveTo(l[0].x, l[0].y); g.lineTo(l[1].x, l[1].y); g.stroke(); } return l;
    }
    // where everything stands on the screen now, in pixels, as one text. Not the chart's settings: when only the height of the window changes they stay
    // the same and every price moves (his picture, 24 Dec 2026: way B lit beside itself)
    function stand() {
      const n = c.bars.length, l = c.bars[n - 1], P = pane(), r = (v) => (v == null ? "-" : Math.round(v * 2)), at = (b) => (b ? [r(b.x1), r(b.x2), r(b.y1), r(b.y2)].join() : "-");
      return [el.clientWidth, el.clientHeight, P.x2, P.y2, n, l ? [r(c.xOf(l.time)), r(wide() * 50), r(Y(l.close)), r(Y(l.close * 1.01))] : "", !!el.querySelector(".play-say.on"), at(rectOf(document.getElementById("cvTable"))), ...lit.map((x) => { const q = shape(x.f); return `${at(q && wrap(q))} ${at(nameBox(x.f))}`; })].join("|");
    }
    function paint(now) {
      const P = pane(), quick = calm(), age = quick ? 1e9 : now - t0; const step = Math.max(0, Math.min(50, now - tick)) * (DARK / 180); tick = now; veil = quick ? want : veil + clamp(want - veil, -step, step); // 180 ms on every screen
      for (const x of lit) x.s = shape(x.f);
      const s = stand(), g = canvas(); if (s !== sig) { sig = s; settle(); }
      g.fillStyle = `rgba(19, 23, 34, ${veil})`; g.fillRect(0, 0, el.clientWidth, el.clientHeight); g.save();
      let whole = true; const table = rectOf(document.getElementById("cvTable"));
      const within = (x) => { g.restore(); g.save(); if (x.f.kind !== "dom" && x.f.kind !== "price") { g.beginPath(); g.rect(0, 0, P.x2, P.y2); if (table) g.rect(table.x1, table.y1, table.x2 - table.x1, table.y2 - table.y1); g.clip("evenodd"); } };
      const marks = []; // the frames and the marker lines come after every light: the light of one candle washed out the frame of the one beside it (24 Dec 2026)
      lit.forEach((x, i) => {
        within(x);
        if (!x.s) return; const at = wrap(x.s), start = x.s.pts ? x.s.pts[0] : { x: (at.x1 + at.x2) / 2, y: (at.y1 + at.y2) / 2 }, a = age - i * GAP, k = ease(clamp(a / TRAVEL, 0, 1)), open = ease(clamp((a - TRAVEL) / (x.s.pts ? OPEN * 1.5 : OPEN), 0, 1)); if (open < 1) whole = false; if (a < 0) return;
        const home = from || { x: P.x2 / 2, y: P.y2 / 2 };
        if (open <= 0) { const q = { x: mix(home.x, start.x, k), y: mix(home.y, start.y, k) }; hole(g, (m) => { g.beginPath(); g.arc(q.x, q.y, 16 + m, 0, 7); g.fill(); }, 1); return; }
        const own = nameBox(x.f); if (own && open >= 1) hole(g, (m) => rounded(g, own, m), 1);
        if (x.s.pts) {
          const run = until(x.s.pts, open), fat = x.s.fat ? Math.min(60, Math.max(...x.s.fat) + 14) : 16; hole(g, (m) => stroke(g, run, fat + 2 * m), 1);
          marks.push([x, () => {
          if (!x.s.fat) { g.save(); g.strokeStyle = "rgba(103, 58, 183, 0.45)"; const e = x.s.ends; stroke(g, run.map((q) => ({ x: e ? clamp(q.x, e[0], e[1]) : q.x, y: q.y - (x.f.room || 0) * 5 })), 3); g.restore(); } // the line itself, as with a marker pen: two lines close by are told apart
          if (open < 1) { const h = run[run.length - 1]; g.save(); g.fillStyle = MARK; g.globalAlpha = 0.9; g.beginPath(); g.arc(h.x, h.y, 4, 0, 7); g.fill(); g.restore(); }
          }]);
        } else {
          const cx = (at.x1 + at.x2) / 2, cy = (at.y1 + at.y2) / 2, air = x.f.kind === "dom" ? -1 : 5 /* the table's rows touch, their frames do not cross */, hw = mix(12, Math.max(air < 0 ? 0 : 10, (at.x2 - at.x1) / 2 + air), open), hh = mix(12, Math.max(air < 0 ? 0 : 9, (at.y2 - at.y1) / 2 + air), open), b = apart(x, { x1: cx - hw, x2: cx + hw, y1: cy - hh, y2: cy + hh }); x.frame = b; hole(g, (m) => rounded(g, b, m), 1);
          // one ring that opens and goes: here it is. Then a thin frame stays
          const ring = clamp((a - TRAVEL - OPEN * 0.6) / 620, 0, 1); if (ring > 0 && ring < 1) whole = false;
          marks.push([x, () => {
          g.save(); g.strokeStyle = MARK; g.lineWidth = 1.5; g.globalAlpha = open; g.beginPath(); g.roundRect(b.x1, b.y1, b.x2 - b.x1, b.y2 - b.y1, 5); g.stroke();
          if (ring > 0 && ring < 1) { const m = 26 * ease(ring); g.globalAlpha = 0.7 * (1 - ring); g.beginPath(); g.roundRect(b.x1 - m, b.y1 - m, 2 * (hw + m), 2 * (hh + m), 5 + m); g.stroke(); } g.restore();
          }]);
        }
      });
      for (const [x, draw] of marks) { within(x); draw(); }
      g.restore();
      // the tags last, over the dark, each once its light is open
      lit.forEach((x, i) => {
        if (!x.s) return; const a = clamp((age - i * GAP - TRAVEL - OPEN * 0.7) / 200, 0, 1); if (a < 1) whole = false; if (a <= 0) return; g.save(); g.globalAlpha = a;
        x.lead = null; if (x.loupeAt) { x.lead = lead(g, x.loupeAt, grow(both(x), 5)); loupe(g, x.loupeAt, x.two ? { l: x.two } : x.f, c, theme); }
        if (x.tagAt) {
          const t = x.tagAt; if (!x.loupeAt && !(x.host && x.host.loupeAt) && x.f.kind !== "dom") x.lead = lead(g, t, pointed(x, t)); g.fillStyle = "#fff"; g.strokeStyle = MARK; g.lineWidth = 1; g.beginPath(); g.roundRect(t.x1, t.y1, t.x2 - t.x1, t.y2 - t.y1, 6); g.fill(); g.stroke();
          g.fillStyle = INK; g.font = '600 12px -apple-system, "Segoe UI", sans-serif'; g.textBaseline = "middle"; g.fillText(x.said, t.x1 + 10, (t.y1 + t.y2) / 2 + 0.5);
        }
        g.restore();
      });
      if (Math.abs(veil - want) > 0.001) whole = false;
      return whole;
    }
    let still = "";
    function frame(now) {
      raf = 0; const whole = paint(now);
      if (whole && done) { const d = done; done = null; d(); }
      if (!lit.length && whole) { if (cv) cv.remove(); cv = null; sig = still = ""; return; }
      still = whole ? sig : ""; raf = requestAnimationFrame(whole ? rest : frame);
    }
    // it stands: painted again only when the chart moved, or a thing of the page under it did
    function rest(now) { if (stand() !== still) frame(now); else raf = requestAnimationFrame(rest); }
    const wake = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); };
    // what is lit has to be in the view. A small thing whole, a long one (a zone of weeks, a level) by a part of it. In view: nothing moves.
    // Out of it: the view goes there by the least that is enough. It widens to twice his view or 190 candles (his picture of 23 Dec) at the most,
    // counted from the view he had, so a tour of many steps never creeps wider and wider (24 Dec 2026: a 4H zone
    // that began 48 days before pulled the whole chart back to its start)
    // clear: where the words of this step stand. What is lit never lies under them (24 Dec 2026: they covered the very low they spoke of)
    // the scale fitted itself until a far level needed room: once the light is out the candles get their height back, unless he moved the scale
    // himself since (26 Dec 2026: in a long show the lowest candles slid under the words, for the scale stayed set)
    let tall = null, broad = null, giving = null; // what a light changed, of the scale and of the width. giving: the way back, still under way
    const first = () => c.chart.timeScale().timeToIndex(Math.floor(c.bars[0].time / 1000), false) || 0, same = (a, b) => Math.abs(a.from - b.from) + Math.abs(a.to - b.to) < 1;
    async function reach(list, clear, live, twice) {
      // the last light's view is still on its way back: where things stand is known once it is there (26 Dec 2026: a low lay under the words then). First of all, as every frame of that way is a view asked and not painted yet
      if (giving) { await giving; await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); setTimeout(ok, 300); }); if (!live()) return; }
      // a view asked and not painted yet (a screen that rests): the old one says nothing of where things stand. The view asked stays, and the
      // way to what is lit waits for the first painted frame (26 Dec 2026: the wide view gave way to the close one of before)
      if (waits()) await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); setTimeout(ok, 400); });
      if (waits()) { requestAnimationFrame(() => requestAnimationFrame(() => { if (live() && !waits()) reach(list, clear, live, twice); })); return; }
      const P = pane(), W = P.x2, H = P.y2, q = list.filter((x) => !["dom", "price", "volume"].includes(x.f.kind)).map((x) => shape(x.f)).filter(Boolean).map(wrap); if (!q.length || !c.camera) return;
      const v = c.chart.timeScale().getVisibleLogicalRange(), r = c.chart.priceScale("right").getVisibleRange(); if (!v || !r) return;
      const span = v.to - v.from; if (!left || Math.abs(span - left) > 1.5) home = span; // he, or the replay, changed the view: it counts from there
      const most = (size) => (size === W ? (W / span) * Math.max(span, home * 2, 190) : H * 2); // px of the view now
      const need = (a, b, size) => (b - a < size * 0.7 ? [a, b] : b < 60 ? [b - 60, b] : a > size - 60 ? [a, a + 60] : null), join = (l) => (l.length ? [Math.min(...l.map((x) => x[0])), Math.max(...l.map((x) => x[1]))] : null);
      // the way from the stretch seen, 0 to size, to one that holds [a, b]
      const to = (n, size, first, end) => { if (!n || (n[0] >= first - 1 && n[1] <= size - end + 1)) return null; const lo = Math.min(0, n[0] - first), hi = Math.max(size, n[1] + end); if (hi - lo <= Math.min(most(size), size * (size === W ? 1.15 : 2))) return [lo, hi]; return n[1] - n[0] + first + end > size ? [n[1] + end - Math.min(most(size), n[1] - n[0] + first + end), n[1] + end] : n[0] - first < 0 ? [n[0] - first, n[0] - first + size] : [n[1] + end - size, n[1] + end]; };
      const x = twice ? null : to(join(q.map((b) => need(b.x1, b.x2, W)).filter(Boolean)), W, 24, 24), up = join(q.map((b) => need(b.y1, b.y2, H)).filter(Boolean)), foot = clear && (x || q.some((b) => b.x1 < clear.x2 + 12 && b.x2 > clear.x1 - 12)) ? Math.max(48, H - clear.y1 + 14) : 48, legend = rectOf(document.getElementById("cvLegend")), head = legend && q.some((b) => b.x1 < legend.x2 + 12 && b.x2 > legend.x1 - 12 && b.y1 < legend.y2 + 10) ? Math.min(H * 0.3, legend.y2 + 10) : 20, y = to(up, H, head, foot), goal = {}, l0 = c.chart.timeScale().timeToIndex(Math.floor(c.bars[0].time / 1000), false) || 0, per = (v.to - v.from) / W;
      // a wider view draws everything smaller, the words and the legend stay as they are (25 Dec 2026: yesterday's high ran through the legend's prices)
      for (let k = 0; y && k < 4; k++) { if (foot > 48) y[1] = Math.max(y[1], (up[1] * H - foot * y[0]) / (H - foot)); if (head > 20) y[0] = Math.min(y[0], (up[0] * H - head * y[1]) / (H - head)); }
      if (x) Object.assign(goal, { from: v.from + x[0] * per - l0, to: v.from + x[1] * per - l0 });
      // the scale's own prices stand inside its margins, not at the pane's edges: given the edges', the chart shrank by both margins (24 Dec 2026)
      if (y) { const row = (p) => y[0] + (c.yOfPrice(p) * (y[1] - y[0])) / H, hi = c.series.coordinateToPrice(row(r.to)), lo = c.series.coordinateToPrice(row(r.from)); if (hi != null && lo != null && hi > lo) Object.assign(goal, { hi, lo }); }
      if (goal.hi != null && (tall || c.priceAuto())) tall = { back: tall ? tall.back : { lo: r.from, hi: r.to }, set: goal.hi - goal.lo };
      if (goal.to != null) { const now = { from: v.from - l0, to: v.to - l0 }; broad = { back: broad && same(broad.set, now) ? broad.back : now, set: { from: goal.from, to: goal.to } }; }
      if (goal.to != null || goal.hi != null) await c.camera.to(goal, calm() ? 0 : 600);
      left = goal.to != null ? goal.to - goal.from : span;
      // moved sideways the scale fits itself to other candles: what stood clear of the words may lie under them now (24 Dec 2026)
      if (goal.to != null && !twice) { await new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(ok)); setTimeout(ok, 300); }); /* or without a painted frame, on a screen that rests */ if (live()) await reach(list, clear, live, true); }
    }
    // a thing asked for with `near` that lies far from the view: the way to it would press the candles to less than about half of their height,
    // or push them aside. It is told, never lit (the trader, 23 Dec 2026: a far zone waits out of sight until price comes nearer. 26 Dec 2026:
    // equal highs 20 percent over price pressed every candle of chart 104 flat)
    function away(f) {
      const s = shape(f), b = s && wrap(s), v = waits() || c.chart.timeScale().getVisibleLogicalRange(); if (!b || !v || !c.bars.length) return false;
      const l0 = first(), seen = c.bars.slice(Math.max(0, Math.ceil(v.from - l0)), Math.max(0, Math.floor(v.to - l0)) + 1); if (!seen.length) return false;
      const top = c.yOfPrice(Math.max(...seen.map((x) => x.high))), foot = c.yOfPrice(Math.min(...seen.map((x) => x.low)));
      return b.x2 < -0.15 * pane().x2 || Math.max(foot, b.y2) - Math.min(top, b.y1) > (foot - top) * 1.7;
    }
    const look = (g) => { const f = find(c, g, view()); if (g.near && !f.missing) f.facts = { ...f.facts, away: away(f) ? ", out of this view" : "" }; return f; };
    // the Nexus table comes a moment after the candles, and shows the rows of the moment before until then (25 Dec 2026: the light read the swing
    // of the candle before). False: it did not come
    async function tableHere(live) {
      const el = document.getElementById("cvTable"), end = performance.now() + 6000, own = () => !el || !el.dataset.for || (el.dataset.stage === "full" && el.dataset.for.endsWith(`|${c.tf}|${c.moment && c.moment() != null ? c.moment() : "live"}`));
      while (!own() && live() && performance.now() < end) await new Promise((ok) => setTimeout(ok, 40));
      return own();
    }
    const waits = () => (c.viewWaits ? c.viewWaits() : null);
    // where the newest candle stands: how far right in the pane, and what lies over it. Measured, not looked at (25 Dec 2026: it crept under the
    // table over a few stretches and two charts were counted as clean)
    function newestAt(words) {
      const v = waits(); if (v) return { at: Math.round((100 * ((c.chart.timeScale().timeToIndex(Math.floor(c.bars[0].time / 1000), false) || 0) + c.bars.length - 1 - v.from)) / (v.to - v.from)), under: [], rests: true }; // nothing was painted: the place is the one asked
      const f = find(c, { on: "candle" }, view()), s = f.missing ? null : shape(f), b = s && wrap(s), P = pane(), e = el.getBoundingClientRect(), t = view().table; if (!b) return null;
      const rect = (r) => ({ x1: r.left - e.left, x2: r.right - e.left, y1: r.top - e.top, y2: r.bottom - e.top }), under = [];
      if (t && t.offsetParent && over(rect(t.getBoundingClientRect()), b) > 0) under.push("the Nexus table");
      if (words && over(rect(words), b) > 0) under.push("the words");
      if (b.x2 > P.x2 || b.x1 < P.x1 || b.y1 < P.y1 || b.y2 > P.y2) under.push("the edge of the chart");
      return { at: Math.round((100 * (b.x1 + b.x2)) / 2 / (P.x2 - P.x1)), under };
    }
    const self = {
      get on() { return lit.length > 0; }, get tags() { return lit.map((x) => ({ text: x.said || x.tag, at: x.tagAt && { ...x.tagAt }, loupe: x.loupeAt && { ...x.loupeAt }, lead: x.lead, frame: x.frame && { ...x.frame }, lit: x.s && { ...wrap(x.s) } })); },
      // the answer: what stands in the light, read from the chart, and what the chart does not show. Resolves once it stands.
      // sets: called when the light sets off, the chart already where it shows it
      async show(step) {
        const mine = ++going, list = (step && step.on ? step.on : []).slice(0, MANY), late = list.some((g) => g.on === "table") && !(await tableHere(() => mine === going)); if (mine !== going) return [];
        const got = list.map((g) => ({ g, f: late && g.on === "table" ? { missing: "The Nexus table is still on its way." } : look(g) })), good = got.filter((x) => !x.f.missing && !(x.f.facts && x.f.facts.away)), told = got.map((x) => (x.f.missing ? { on: x.g.on, missing: x.f.missing } : { on: x.g.on, name: x.f.name, ...x.f.facts }));
        if (!good.length) { self.off(); if (step && step.sets && !told.some((g) => g.missing)) { step.sets(); const place = newestAt(step.clear); if (place && told.length) told[0].newest = place; } return told; }
        const at = step.clear, e = el.getBoundingClientRect(); await reach(good, at && { x1: at.left - e.left, x2: at.right - e.left, y1: at.top - e.top }, () => mine === going); if (mine !== going) return told;
        // where a thing stands is known once a frame was painted: on a screen that rests nobody can say it lies outside (26 Dec 2026)
        const painted = await new Promise((ok) => { requestAnimationFrame(() => ok(true)); setTimeout(() => ok(false), 1000); }); if (mine !== going) return told;
        if (painted) for (const x of good) { const b = shape(x.f), a = b && wrap(b), P = pane(); if (x.f.kind !== "dom" && x.f.kind !== "price" && (!a || a.x2 < P.x1 || a.x1 > P.x2 || a.y2 < P.y1 || a.y1 > P.y2)) told[got.indexOf(x)] = { on: x.g.on, missing: "That lies outside the view." }; }
        const was = lit.filter((x) => x.s).map((x) => wrap(x.s)).pop(); from = was ? { x: (was.x1 + was.x2) / 2, y: (was.y1 + was.y2) / 2 } : null;
        lit = good.map((x) => ({ f: x.f, tag: x.g.tag != null ? String(x.g.tag).slice(0, 60) : x.f.own && nameBox(x.f) ? "" : x.f.name })); want = DARK; sig = ""; t0 = performance.now(); if (step.sets) step.sets(); if (done) { const d = done; done = null; d(); }
        const stands = new Promise((ok) => { done = ok; }); wake(); await Promise.race([stands, new Promise((ok) => setTimeout(ok, 6000))]); // a page behind another paints nothing
        const place = newestAt(at); if (place) told[0].newest = place;
        return told;
      },
      off() {
        // the view goes back to what it was before the light moved it, unless he or the replay moved it since. The width too (26 Dec 2026: two
        // equal highs three weeks back were lit, and the next play ran with its candles pressed together, the newest near the edge)
        const was = tall, now = was && c.chart.priceScale("right").getVisibleRange(), far = broad, v = far && c.bars.length && (waits() || c.chart.timeScale().getVisibleLogicalRange()), l0 = v ? first() : 0, back = {}; tall = null; broad = null;
        if (v && same(far.set, { from: v.from - l0, to: v.to - l0 })) Object.assign(back, far.back);
        if (was && now && !c.priceAuto() && Math.abs(now.to - now.from - was.set) < was.set * 0.02) Object.assign(back, was.back);
        if (back.to != null || back.hi != null) { const way = (giving = c.camera.to(back, calm() ? 0 : 450).then((ok) => { if (ok && back.hi != null && !tall) c.camera.to({ auto: true }, 0); if (giving === way) giving = null; })); }
        going++; lit = []; stood = null; want = 0; if (done) { const d = done; done = null; d(); } if (cv) wake();
      },
      get back() { return giving; }, // the way back of the view after a light, null once it stands
      find: look,
      // before words are filled with what the table says
      ready: (list) => (list.some((g) => g.on === "table") ? tableHere(() => true) : Promise.resolve(true)),
    };
    // his click on the chart or Escape puts the light out: he wants to look himself. A drag moves the chart, and the light goes with it
    let down = null; el.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; }, true);
    el.addEventListener("pointerup", (e) => { if (e.isTrusted && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 4) self.off(); down = null; }, true);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && lit.length) self.off(); });
    return self;
  }
  const api = { attach, find, place };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ChartLight = api;
})(typeof window !== "undefined" ? window : globalThis);
