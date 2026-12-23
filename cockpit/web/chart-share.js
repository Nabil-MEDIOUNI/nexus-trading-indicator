// What leaves the chart so he and Claude look at the same candles (the trader, 22 Dec 2026: "copy as photo meaning i can paste
// it here to the chat ... the format that works here and works everywhere ... close the gap between machine and human").
//   ChartShare.copy(what)      a picture on the clipboard, as image/png: the one format every chat takes on paste. When the
//                              clipboard refuses, the picture goes to his downloads and the page says so
//   ChartShare.save(what)      the same picture to his downloads
//   ChartShare.show(what)      "Show Claude": the picture and the facts kept by the desk (server/shown_charts.py), where
//                              tools/playground.py where names the file, so Claude reads it with no paste
//   ChartShare.textOf(d)       a run of selected candles in words. ChartShare.facts(d): the chart's drawings and that run as data
// what: null for the chart as it stands, or a drawing. A run of candles is its candles with a little room, any other drawing
// is brought into view with the candles around it.
// A picture is opaque, at most 1568 pixels on its long side and under 4 MB, scaled down and never cut. It can be read alone:
// a strip above the candles names the coin, the timeframe, the moment and what is selected, and holds the Nexus table at its
// right, so the table covers no candle. A hidden date stays hidden. No word is too small to read (a wide screen's chart is
// drawn narrower for it) and no time stands cut at the edge. In a replay nothing in it is later than the moment.
//   Claude's own drawings of a chart he showed (tools/playground.py draw) come onto that chart here, within seconds.
const ChartShare = (function () {
  const MOST_PX = 1568, WIDEST = 1740, MOST_BYTES = 4000000, FONT = '-apple-system, "Segoe UI", sans-serif';
  const $ = (id) => document.getElementById(id), S = DrawShapes;
  const fitWidth = () => $("cvChart").clientWidth;
  const frame = () => new Promise((ok) => { let done = false; const go = () => { if (!done) { done = true; ok(); } }; requestAnimationFrame(() => requestAnimationFrame(go)); setTimeout(go, 250); }); // a page in the background paints no frame
  const fmt = (p) => fmtPrice(p), MIN = 60000;
  let line = Promise.resolve(); // one picture at a time: each moves the view and puts it back
  const inTurn = (fn) => { const r = line.then(fn); line = r.catch(() => {}); return r; };

  // the last minute of a run, as its candle's own open
  const lastOpen = (r) => (r.last != null ? r.last : r.to - MIN);
  const candles = (n) => `${n} candle${n === 1 ? "" : "s"}`;
  function runWords(d) {
    const r = ChartView.tools.runOf(d); if (!r) return null; const when = (t) => ChartView.whenIn(t, r.from, r.to);
    const n = r.n == null ? "Its candles" : candles(r.n), one = r.n === 1 || lastOpen(r) <= r.from;
    return { r, head: `Selected candles ${r.label}, ${r.tf}`, span: one ? `${n}, ${when(r.from)}, ends ${when(r.to)}` : `${n}, first ${when(r.from)}, last ${when(lastOpen(r))}, ends ${when(r.to)}`, wicks: `Highest wick ${fmt(r.high)}, lowest wick ${fmt(r.low)}`, body: `First open ${fmt(r.open)}, last close ${fmt(r.close)}` };
  }
  function textOf(d) {
    const w = runWords(d), t = ChartView.pictureTitle(); if (!w) return "";
    const name = ChartView.coinShown ? `${ChartView.coinShown} ` : "";
    return plainText(`Selected candles ${w.r.label}: ${name}${w.r.tf}, Berlin time\n${w.span}\n${w.wicks}\n${w.body}${/^Replay/.test(t.when) ? `\n${t.when}` : ""}`);
  }

  // ---- the picture
  function wrap(x, text, wide) { const out = []; let l = ""; for (const w of text.split(" ")) { const next = l ? `${l} ${w}` : w; if (l && x.measureText(next).width > wide) { out.push(l); l = w; } else l = next; } return l ? out.concat(l) : out; }
  // a time at the foot that the edge of the picture cuts reads as another time ("4:30" of 14:30): it goes. x1 and x2 are the
  // edges of the candles in the picture. The times stand far apart, so what touches an edge runs up to the first wide gap
  function wholeTimes(shot, k, x1, x2) {
    const h = Math.round(ChartView.chart.chart.timeScale().height() * k), y = shot.height - h, a = Math.round(x1 * k), w = Math.round(x2 * k) - a; if (h < 1 || w < 2) return;
    const x = shot.getContext("2d"), px = x.getImageData(a, y, w, h).data, GAP = Math.round(7 * k), EDGE = Math.round(4 * k), ink = (c) => { for (let r = 0; r < h; r++) { const i = (r * w + c) * 4; if (px[i] + px[i + 1] + px[i + 2] < 620) return true; } return false; };
    for (const back of [false, true]) {
      const at = (i) => (back ? w - 1 - i : i);
      let last = -1;
      for (let i = 0; i < EDGE; i++) if (ink(at(i))) last = i;
      if (last < 0) continue;
      for (let i = last + 1; i < w && i - last <= GAP; i++) if (ink(at(i))) last = i;
      x.fillStyle = "#ffffff"; x.fillRect(a + (back ? w - 1 - last : 0), y, last + 1, h);
    }
  }
  // pieces: the parts of the chart's own picture to show side by side, [x from, x to] in the page's pixels. table: the Nexus
  // table's own picture, at the right of the strip
  function compose(shot, k, pieces, words, table) {
    const W = ChartView.chart.chart.timeScale().width(); wholeTimes(shot, k, pieces[0][0], Math.min(W, pieces[0][1]));
    const wide = pieces.reduce((n, [a, b]) => n + b - a, 0), high = shot.height / k, probe = document.createElement("canvas").getContext("2d"), fonts = [`600 14px ${FONT}`, `400 13px ${FONT}`], tw = table ? table.width / k : 0, th = table ? table.height / k : 0, beside = tw > 0 && wide - tw > 320;
    const lines = words.flatMap((t, i) => { const f = fonts[i ? 1 : 0]; probe.font = f; return wrap(probe, t, wide - 24 - (beside ? tw + 16 : 0)).map((l) => [l, f, i ? "#50535e" : "#131722"]); }), said = 10 + lines.length * 19 + 7, band = !table ? said : beside ? Math.max(said, th + 16) : said + th + 8;
    const s = Math.min(k, MOST_PX / wide, MOST_PX / (high + band)), out = document.createElement("canvas"), x = out.getContext("2d");
    out.width = Math.max(1, Math.floor(wide * s)); out.height = Math.max(1, Math.floor((high + band) * s));
    x.fillStyle = "#ffffff"; x.fillRect(0, 0, out.width, out.height); x.imageSmoothingQuality = "high";
    let at = 0; for (const [a, b] of pieces) { x.drawImage(shot, a * k, 0, (b - a) * k, shot.height, at * s, band * s, (b - a) * s, high * s); at += b - a; }
    x.scale(s, s); x.textBaseline = "middle";
    lines.forEach(([l, f, c], i) => { x.font = f; x.fillStyle = c; x.fillText(l, 12, 10 + (i + 0.5) * 19); });
    if (table) x.drawImage(table, wide - tw - 8, beside ? 8 : said, tw, th);
    x.fillStyle = "#e0e3eb"; x.fillRect(0, band - 1, wide, 1);
    out.band = Math.round(band * s); out.scale = s;
    return out;
  }
  const withFit = (...a) => { const c = compose(...a); c.fit = fitWidth(); return c; };
  const blobOf = (c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The picture could not be made."))), "image/png"));
  async function pngOf(c) {
    let b = await blobOf(c);
    while (b.size > MOST_BYTES) { const n = document.createElement("canvas"), f = Math.min(0.9, Math.sqrt(MOST_BYTES / b.size) * 0.95), x = n.getContext("2d"); n.width = Math.floor(c.width * f); n.height = Math.floor(c.height * f); x.fillStyle = "#ffffff"; x.fillRect(0, 0, n.width, n.height); x.imageSmoothingQuality = "high"; x.drawImage(c, 0, 0, n.width, n.height); c = n; b = await blobOf(c); }
    return { blob: b, width: c.width, height: c.height };
  }
  const titled = () => { const t = ChartView.pictureTitle(); return [t.name, t.when]; };
  // the chart as it stands, with a line for each run of selected candles on it
  function asItStands() {
    const tools = ChartView.tools, shot = ChartView.pictureCanvas(true); if (!shot) return null;
    const host = $("cvChart"), k = shot.width / host.clientWidth, runs = tools.list.filter((d) => d.tool === "select" && tools.shownNow(d)).slice(0, 6).map(runWords).filter(Boolean);
    return withFit(shot, k, [[0, host.clientWidth]], [...titled(), ...runs.map((w) => `${w.r.label}: ${w.span}. ${w.wicks}`)], ChartView.tablePicture(k));
  }
  // A chart wider than a picture is drawn at the picture's own width while the picture is made, with the same candles in view:
  // scaled down from 2560 pixels its smallest words were 6 pixels high. A picture of the view he has lies over it meanwhile
  async function fitted(fn) {
    const nc = ChartView.chart, host = $("cvChart"), wrapEl = $("cvWrap"), ts = nc.chart.timeScale(); if (host.clientWidth <= WIDEST) return fn();
    const cover = nc.shot(), at = host.getBoundingClientRect(), R = wrapEl.getBoundingClientRect(), r = ts.getVisibleLogicalRange(), least = ts.options().minBarSpacing, had = host.style.width;
    if (cover) { Object.assign(cover.style, { position: "absolute", left: `${at.left - R.left - wrapEl.clientLeft}px`, top: `${at.top - R.top - wrapEl.clientTop}px`, width: `${at.width}px`, height: `${at.height}px`, zIndex: "3", pointerEvents: "none" }); cover.className = "cv-still"; wrapEl.appendChild(cover); }
    const width = async (w) => { const was = ts.width(); host.style.width = w; for (let i = 0; i < 20 && ts.width() === was; i++) await frame(); if (r) ts.setVisibleLogicalRange({ from: r.from, to: r.to }); await frame(); };
    try { ts.applyOptions({ minBarSpacing: 0.02 }); await width(`${MOST_PX}px`); return await fn(); } finally { await width(had); ts.applyOptions({ minBarSpacing: least }); if (cover) cover.remove(); }
  }
  // A drawing's picture. The view goes to it for a moment, under a picture of the view he has, and comes back as it was. A
  // replay that plays waits meanwhile, so the picture holds one moment
  async function ofDrawing(id) {
    const tools = ChartView.tools, nc = ChartView.chart, find = () => tools.list.find((d) => d.id === id); let d = find(); if (!d) throw new Error("That drawing is not on this chart anymore.");
    if (!tools.known(d, true)) throw new Error("That drawing lies after the replay's moment.");
    const run = d.tool === "select", ts = nc.chart.timeScale(), ps = nc.chart.priceScale("right"), host = $("cvChart");
    const reachOf = () => { const r = run ? tools.runOf(d) : null; if (r) return [r.from, r.to, r.high, r.low]; const pts = (tools.known(d, true) || d).points; return [Math.min(...pts.map((q) => q.t)), Math.max(...pts.map((q) => q.t), /^(long|short)$/.test(d.tool) ? tools.lookOf(d).end : 0), Math.max(...pts.map((q) => q.p)), Math.min(...pts.map((q) => q.p))]; };
    const s0 = nc.replay.state(), playing = s0.playing ? "play" : s0.backward ? "playBack" : null, speed = nc.replay.speed; if (playing) nc.replay.pause();
    const cover = nc.shot(); if (cover) { Object.assign(cover.style, { position: "absolute", left: "0", top: "0", width: host.clientWidth + "px", height: host.clientHeight + "px", zIndex: "3", pointerEvents: "none" }); cover.className = "cv-still"; host.appendChild(cover); }
    const b0 = nc.bars, anchor = b0[b0.length - 1].time, lr = ts.getVisibleLogicalRange(), was = lr && { from: lr.from - nc.logicalOf(anchor), to: lr.to - nc.logicalOf(anchor) }, auto = nc.priceAuto(), pr = ps.getVisibleRange(), least = ts.options().minBarSpacing, on = tools.selected && tools.selected.id;
    try {
      const [from] = reachOf(); if (from < nc.bars[0].time && ChartView.canReach) await nc.reach(from);
      d = find(); if (!d) throw new Error("That drawing is not on this chart anymore.");
      tools.pick(null); ts.applyOptions({ minBarSpacing: 0.02 });
      const [t1, t2, hi, lo] = reachOf(), first = Math.max(nc.logicalOf(t1, true), nc.logicalOf(nc.bars[0].time, true)), last = Math.max(first + 1, nc.logicalOf(t2, true)), n = last - first;
      const room = run ? Math.min(20, Math.max(2, Math.ceil(n * 0.08))) : Math.max(12, Math.ceil(n * 0.25)), W = ts.width(), slots = n + 2 * room, H = nc.mainPaneHeight(), wide = run ? Math.min(W, Math.max(slots * 24, H * 0.75)) : W, px = wide / slots;
      ts.setVisibleLogicalRange({ from: first - room + 0.5, to: first - room + W / px - 0.5 }); // a slot runs half a slot to each side of its number: this starts and ends between two candles
      await frame();
      const pad = Math.max((hi - lo) * 0.12, Math.abs(hi) * 1e-5), all = run ? [lo, hi] : (() => { const v = ps.getVisibleRange(); return v ? [Math.min(v.from, lo), Math.max(v.to, hi)] : [lo, hi]; })();
      if (d.pane !== "rsi") ps.setVisibleRange({ from: Math.max(all[0] - pad, all[0] * 0.5), to: all[1] + pad });
      await frame();
      const shot = nc.chart.takeScreenshot(true), k = shot.width / host.clientWidth, x1 = ts.logicalToCoordinate(Math.ceil(first - room)) - px / 2 + (first - room - Math.ceil(first - room) + 0.5) * px, a = Math.max(0, Math.min(W - 1, Math.round(x1))), b = Math.min(W, Math.round(a + wide));
      const w = run ? runWords(d) : null, words = titled(); if (w) words.push(`${w.r.label}: ${w.span}`, `${w.wicks}. ${w.body}`); else words.push(DrawTools.NAMES[d.tool] + (d.style.text ? `: ${d.style.text}` : ""));
      const out = compose(shot, k, b - a >= W - 1 ? [[0, host.clientWidth]] : [[a, b], [W, host.clientWidth]], words);
      out.room = room; out.slots = slots; out.fit = fitWidth(); return out;
    } finally {
      ts.applyOptions({ minBarSpacing: least });
      if (was) ts.setVisibleLogicalRange({ from: was.from + nc.logicalOf(anchor), to: was.to + nc.logicalOf(anchor) });
      if (auto) ps.applyOptions({ autoScale: true }); else if (pr) ps.setVisibleRange({ from: pr.from, to: pr.to });
      const back = tools.list.find((x) => x.id === on); if (back) tools.pick(back);
      await frame(); if (cover) cover.remove();
      if (playing && nc.replay.on) nc.replay[playing](speed);
    }
  }
  const ready = () => !!(ChartView.chart && ChartView.chart.bars.length);
  async function make(what, numbers) {
    if (!ready()) throw new Error("No chart to picture yet.");
    let c; // the numbers are on the chart for the frames of a picture for Claude alone
    if (numbers) ChartView.tools.numbers(true);
    ChartView.tools.pictured(true);
    try { if (!what && numbers) await frame(); c = await fitted(async () => (what ? ofDrawing(what.id) : asItStands())); } finally { ChartView.tools.pictured(false); if (numbers) ChartView.tools.numbers(false); }
    if (!c) throw new Error("No chart to picture yet.");
    const p = await pngOf(c); api.last = { width: p.width, height: p.height, bytes: p.blob.size, band: c.band, scale: c.scale, room: c.room, slots: c.slots, fit: c.fit }; return p;
  }

  // ---- where it goes
  function nameOf(what) { return `nexus-${ChartView.coinShown ? ChartView.coinShown + "-" : ""}${ChartView.view.tf}${what && what.tool === "select" ? `-${String(what.style.text).replace(/[^\w-]+/g, "_")}` : ""}-${ChartView.berlinStamp(new Date())}.png`; }
  function download(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
  function copy(what) {
    const png = inTurn(() => make(what)); png.catch(() => {});
    // asked for within his click, the picture handed over when it is made: a browser that wants a click finds it
    const asked = (() => { try { return navigator.clipboard && window.ClipboardItem ? navigator.clipboard.write([new ClipboardItem({ "image/png": png.then((p) => p.blob) })]) : Promise.reject(new Error("no clipboard")); } catch (e) { return Promise.reject(e); } })();
    return asked.then(() => { toast("Picture copied. Paste it into any chat."); return "copied"; }, () => png.then((p) => { download(p.blob, nameOf(what)); toast("The clipboard did not take it. The picture is in your downloads."); return "downloaded"; }, (e) => { toast(e.message, true); return "failed"; }));
  }
  function save(what) { return inTurn(() => make(what)).then((p) => { download(p.blob, nameOf(what)); toast("The picture is in your downloads."); }, (e) => toast(e.message, true)); }

  // ---- what Claude reads
  function factsOf(d, n) {
    const tools = ChartView.tools, st = S.STROKES.includes(d.tool), T = d.points.map((q) => q.t), P = d.points.map((q) => q.p);
    return { n, id: d.id, tool: d.tool, name: DrawTools.NAMES[d.tool], by: tools.byClaude(d) ? "claude" : "trader", text: (d.style && d.style.text) || undefined, points: st ? [{ t: Math.min(...T), p: Math.min(...P) }, { t: Math.max(...T), p: Math.max(...P) }] : d.points.map((q) => ({ t: q.t, p: q.p })), stroke: st || undefined, run: d.tool === "select" ? tools.runOf(d) || undefined : undefined, pane: d.pane, shown: tools.shownNow(d) };
  }
  function facts(what) {
    const nc = ChartView.chart, v = nc.viewSpan(), m = nc.moment(), play = window.NexusPlay ? { coin: NexusPlay.coin, from: NexusPlay.from } : null, last = nc.bars[nc.bars.length - 1];
    return { coin: ChartView.coinShown || "", tf: ChartView.view.tf, moment: m == null ? null : m, replay: !!nc.replay.on, dateHidden: ChartView.dateHidden(), play, page: location.pathname, from: v ? v.from : null, price: last.close, selected: what ? what.id : null, chart: ChartView.chartKey(), drawings: ChartView.tools.named().map(({ n, d }) => factsOf(d, n)), later: ChartView.tools.laterCount() };
  }
  const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = () => no(new Error("The picture could not be read.")); r.readAsDataURL(blob); });
  function show(what) {
    return inTurn(async () => {
      const p = await make(what, true), body = JSON.stringify({ png: await base64(p.blob), facts: { ...facts(what), width: p.width, height: p.height } });
      const r = await fetch("/api/chart/shown", { method: "POST", headers: { "Content-Type": "application/json" }, body }), j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `the desk answered ${r.status}`);
      heard(ChartView.chartKey());
      toast(`Shown to Claude at ${new Date(j.at).toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" })}`); return j;
    }).catch((e) => { toast(`Not shown to Claude: ${/fetch/i.test(e.message) ? "the desk does not answer." : e.message}`, true); return null; });
  }
  // ---- what Claude draws on a chart he showed (tools/playground.py draw and clear). The desk keeps it until this chart takes
  // it in: a chart shown from this browser asks every 3 seconds while it is looked at. It is drawn like any drawing, with a C,
  // kept where the chart keeps its own (a coin's, a review's, an example's), and he can keep one as his or clear them all
  const SHOWN = "nexusShownCharts", shownFrom = () => { try { return JSON.parse(localStorage.getItem(SHOWN) || "[]"); } catch (e) { return []; } };
  const heard = (key) => { try { localStorage.setItem(SHOWN, JSON.stringify([key, ...shownFrom().filter((x) => x !== key)].slice(0, 50))); } catch (e) { /* storage blocked */ } };
  let asking = false;
  async function look() {
    const tools = ChartView.tools; if (asking || document.hidden || !tools || !tools.loaded || !ready() || !$("cvChart").getClientRects().length || window.NexusPlay) return; // a day of the playground has its own way (day-playground.js)
    const key = ChartView.chartKey(); if (!shownFrom().includes(key)) return;
    asking = true;
    const ask = (body) => fetch("/api/chart/shown", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => (r.ok ? r.json() : null));
    try {
      const j = await ask({ claude: key });
      if (j && j.id && ChartView.chartKey() === key && ChartView.tools.loaded) {
        if (ChartView.tools.putClaude(j.drawings || [])) await ask({ claude: key, taken: j.id });
      }
    } catch (e) { /* the next look */ }
    asking = false;
  }
  setInterval(look, 3000);
  const api = { copy, save, show, textOf, facts, make, last: null, MOST_PX, MOST_BYTES };
  return api;
})();
