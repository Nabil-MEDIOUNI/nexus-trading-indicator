// The drawing tools of the Chart tab: the trader's 7 TradingView favorites (cursor, horizontal ray, path, rectangle, fib
// retracement, long and short position), with their saved TradingView defaults, their 13 templates (read through the MCP on
// 2026-09-28), the weak magnet, select, move, drag a point, delete, undo and redo.
// Drawings belong to the coin, not the timeframe, and are saved on the server (/api/drawings).
//
//   const tools = DrawTools.attach(nexusChart, { toolbar, menu })
//   tools.setCoin(coin)   load that coin's drawings
//   tools.select(tool)    "cursor" | "horzray" | "path" | "rect" | "fib" | "long" | "short" | "measure"
//   tools.place(tool, {t, p}, instead) a one point drawing placed as a click there would, by the keyboard; `instead`: the id
//                         of a drawing it takes the place of, in the same undo step
//   ui.risk() -> the price distance of 1R (the trade under review), or null: the ruler then reads in R too
//   ui.memory { load(coin) -> list, onChange(list) }: drawings kept in memory, never loaded from or saved to the server (a Reviews
//   trade's position and notes, reviews-view.js, which saves them with the trade); tools.setList(list) replaces them;
//   tools.setMemory(memory or null, coin) switches between a trade's drawings and the coin's saved ones at runtime
//   tools.at(clientX, clientY) the drawing under a place of the page, or null. tools.pick(d) selects it. tools.wear(d, name) puts
//   a template on that one. tools.saveTemplate(d, name) and tools.deleteTemplate(d, name): his own templates
//   ui.templates(d, naming) opens the list of templates of the right click menu (chart-view.js)
//   ui.link(d) copies the link to a drawing, ui.canLink(d) says whether the page has one (chart-view.js)
// The chart as a canvas (22 Dec 2026): lines, an arrow, an ellipse, a brush, a highlighter, words, numbers, ranges and a run of
// selected candles, what they look like and where they are hit in draw-shapes.js. All of them are drawings like the first seven.
//   tools.select("erase")  the eraser: a click takes the drawing under it, a drag each one it crosses, one undo step
//   tools.keep = true      the tool stays in hand after a drawing. tools.write(d) opens the words of a text or a note
//   tools.runOf(d)         what a selection holds: label, timeframe, first open, end, count, highest and lowest wick, open, close
//   tools.zone(d), tools.rename(d, name), tools.keepAsMine(d), tools.named() (every drawing with its number, as Claude reads them)
const DrawTools = (function () {
  const BULL = "#22ab94", BEAR = "#f7525f";
  // ---- the trader's saved defaults (TradingView linetool* settings)
  const DEFAULTS = {
    horzray: { color: "rgba(247, 82, 95, 1)", width: 1, dash: 0, text: "", textColor: "rgba(0, 0, 0, 1)", fontSize: 10, showPrice: true }, // showPrice on, like the trader's TradingView (read 2026-10-03)
    path: { color: "rgba(0, 0, 0, 1)", width: 2, dash: 0 },
    rect: { border: "rgba(0, 0, 0, 0)", width: 1, dash: 2, fill: "rgba(247, 82, 95, 0.2)", extendRight: true, middle: { show: false, color: "rgba(0, 0, 0, 1)", dash: 2 }, text: "", textColor: "rgba(0, 0, 0, 1)", fontSize: 10, bold: true },
    fib: {
      levels: [[0, "rgba(0, 0, 0, 1)"], [0.5, "#4caf50"], [1, "rgba(0, 0, 0, 1)"], [-0.236, "rgba(247, 82, 95, 1)"], [-0.618, "rgba(247, 82, 95, 1)"]].map(([coeff, color]) => ({ coeff, color })),
      width: 2, trend: { color: "#808080", width: 2, dash: 2 }, extendRight: true, showCoeffs: true, showPrices: false, fontSize: 10,
    },
    long: { width: 2, line: "#22ab94", profit: "rgba(34, 171, 148, 0.22)", stop: "rgba(247, 82, 95, 0.22)", textColor: "#ffffff" },
    short: { width: 2, line: "#22ab94", profit: "rgba(34, 171, 148, 0.22)", stop: "rgba(247, 82, 95, 0.22)", textColor: "#ffffff" },
    // the ruler: not one of the trader's TradingView favorites; like TradingView's Measure, blue up and red down
    measure: { up: "rgba(41, 98, 255, 0.14)", down: "rgba(247, 82, 95, 0.14)", textColor: "#ffffff", fontSize: 12 },
  };
  // ---- the trader's templates (TradingView drawing templates)
  const fvg = (text, fontSize, fill, border, middle) => ({ border: border || "rgba(0, 0, 0, 1)", width: 1, dash: 2, fill, extendRight: true, middle: { show: true, color: middle || "rgba(0, 0, 0, 1)", dash: 2 }, text, textColor: "rgba(0, 0, 0, 1)", fontSize, bold: true });
  const TEMPLATES = {
    horzray: { "Available Liquidity": { color: "rgba(0, 0, 0, 1)", width: 1, dash: 2, text: "$", textColor: "rgba(0, 0, 0, 1)", fontSize: 10, showPrice: true } },
    path: { "4H": { color: "rgba(233, 30, 99, 1)", width: 1, dash: 0 }, D: { color: "rgba(0, 0, 0, 1)", width: 2, dash: 0 } },
    rect: {
      "Demand Zone": { border: "rgba(0, 0, 0, 0)", width: 1, dash: 2, fill: "rgba(34, 171, 148, 0.2)", extendRight: true, middle: { show: false }, text: "", textColor: "rgba(0, 0, 0, 1)", fontSize: 8, bold: true },
      "Supply Zone": { border: "rgba(0, 0, 0, 0)", width: 1, dash: 2, fill: "rgba(247, 82, 95, 0.2)", extendRight: true, middle: { show: false }, text: "", textColor: "rgba(0, 0, 0, 1)", fontSize: 10, bold: true },
      "FVG (1min)": fvg("FVG (1min)", 8, "rgba(219, 219, 219, 0.2)"), "FVG (5min)": fvg("FVG (5min)", 8, "rgba(219, 219, 219, 0.2)"),
      "FVG (15min)": fvg("FVG (15min)", 8, "rgba(219, 219, 219, 0.2)"), "FVG (1H)": fvg("FVG (1H)", 10, "rgba(219, 219, 219, 0.2)"),
      "FVG (4H)": fvg("FVG (4H)", 10, "rgba(219, 219, 219, 0.2)"), "FVG (D)": fvg("FVG (D)", 10, "rgba(219, 219, 219, 0.2)"),
      "FVG (W)": fvg("FVG (W)", 10, "rgba(184, 184, 184, 0.2)"), "FVG (M)": Object.assign(fvg("FVG (M)", 10, "rgba(184, 184, 184, 0.2)", "rgba(255, 255, 255, 0)", "#9c27b0"), { dash: 0 }),
    },
    fib: {}, long: {}, short: {}, measure: {},
  };
  // ---- his own templates (the trader, 22 Dec 2026: "select/add template ... deleting template with confirmation"). They are his
  // data, kept by the desk (server/drawing_templates.py), the same list on every chart. A built in one he takes off the list is
  // hidden there and can come back. A template is copied into a drawing when it is put on, so changing or deleting it never
  // changes a drawing.
  const Templates = (function () {
    let own = {}, hidden = {}, known = false, asking = false;
    const heard = [], same = (a, b) => a.toLowerCase() === b.toLowerCase();
    function take(j) { const was = JSON.stringify([own, hidden]); own = j.own || {}; hidden = j.hidden || {}; known = true; if (JSON.stringify([own, hidden]) !== was) for (const fn of heard) fn(); }
    async function read() {
      if (asking) return;
      asking = true;
      try { const r = await fetch("/api/drawings/templates", { cache: "no-store" }); if (!r.ok) throw new Error(String(r.status)); take(await r.json()); }
      catch (e) { if (!known) setTimeout(read, 3000); } // not read yet: asked again. A later look has the last list
      asking = false;
    }
    async function post(path, body) {
      const r = await fetch(`/api/drawings/templates${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(j.error || `the desk answered ${r.status}`), { taken: r.status === 409 });
      take(j); return j;
    }
    const builtIn = (tool, name) => Object.keys(TEMPLATES[tool] || {}).some((n) => same(n, name));
    // the list of a tool: the built in ones first, less the hidden ones and those he replaced by his own, then his
    function listOf(tool) {
      const his = own[tool] || [], off = (n) => (hidden[tool] || []).some((x) => same(x, n)) || his.some((x) => same(x.name, n));
      return Object.keys(TEMPLATES[tool] || {}).filter((n) => !off(n)).map((name) => ({ name, style: TEMPLATES[tool][name], own: false })).concat(his.map((x) => ({ name: x.name, style: x.style, own: true })));
    }
    window.addEventListener("focus", () => { if (known) read(); }); // saved or deleted on another page meanwhile
    return {
      read, listOf, builtIn, find: (tool, name) => listOf(tool).find((x) => same(x.name, name)) || null,
      hiddenOf: (tool) => (hidden[tool] || []).filter((n) => builtIn(tool, n) && !(own[tool] || []).some((x) => same(x.name, n))).length,
      heard: (fn) => heard.push(fn),
      save: (tool, name, style, replace) => post("", { tool, name, style, replace }),
      remove: (tool, name) => post("/delete", { tool, name, hide: builtIn(tool, name) }),
      restore: (tool) => post("/restore", { tool }),
    };
  })();
  const POINTS = { horzray: 1, path: Infinity, rect: 2, fib: 2, long: 1, short: 1, measure: 2 };
  // the settings of each tool, like TradingView's dialog: [path in the style, label, type]
  const FIELDS = {
    horzray: [["color", "Line color", "color"], ["width", "Line width", "width"], ["dash", "Line style", "dash"], ["showPrice", "Price label on the scale", "bool"], ["text", "Text", "text"], ["textColor", "Text color", "color"], ["fontSize", "Text size", "font"], ["bold", "Bold", "bool"]],
    path: [["color", "Line color", "color"], ["width", "Line width", "width"], ["dash", "Line style", "dash"]],
    rect: [["border", "Border", "colorOn"], ["width", "Border width", "width"], ["dash", "Border style", "dash"], ["fill", "Background", "color"], ["extendRight", "Extend right", "bool"], ["middle.show", "Middle line", "bool"], ["middle.color", "Middle line color", "color"], ["text", "Text", "text"], ["textColor", "Text color", "color"], ["fontSize", "Text size", "font"], ["bold", "Bold", "bool"]],
    fib: [["width", "Levels width", "width"], ["extendRight", "Extend right", "bool"], ["showCoeffs", "Show levels", "bool"], ["showPrices", "Show prices", "bool"], ["fontSize", "Labels size", "font"], ["trend.color", "Trend line color", "color"], ["trend.width", "Trend line width", "width"], ["trend.dash", "Trend line style", "dash"]],
    long: [["profit", "Target background", "color"], ["stop", "Stop background", "color"], ["textColor", "Text color", "color"], ["fontSize", "Text size", "font"]],
    short: [["profit", "Target background", "color"], ["stop", "Stop background", "color"], ["textColor", "Text color", "color"], ["fontSize", "Text size", "font"]],
    measure: [["up", "Background up", "color"], ["down", "Background down", "color"], ["textColor", "Text color", "color"], ["fontSize", "Text size", "font"]],
  };
  const S = DrawShapes;
  Object.assign(DEFAULTS, S.DEFAULTS); Object.assign(POINTS, S.POINTS); Object.assign(FIELDS, S.FIELDS);
  for (const t of Object.keys(S.DEFAULTS)) TEMPLATES[t] = {};
  const TFS = ["1m", "5m", "15m", "1h", "4h", "1d", "1w", "1M"], TF_NAME = { "1m": "1 minute", "5m": "5 minutes", "15m": "15 minutes", "1h": "1 hour", "4h": "4 hours", "1d": "1 day", "1w": "1 week", "1M": "1 month" };
  const NAMES = { cursor: "Cursor", horzray: "Horizontal ray", path: "Path", rect: "Rectangle", fib: "Fib retracement", long: "Long position", short: "Short position", measure: "Measure", ...S.NAMES };
  const MAGNET_PX = 30, HIT_PX = 6; // the magnet pulls from 30 px (the trader found 10 px too close to use)
  const clone = (o) => JSON.parse(JSON.stringify(o));
  // the trader's own style per tool, kept on this computer: the last setting changed on any drawing of the tool; the
  // TradingView defaults above stay underneath ("Reset default")
  const MINE_KEY = "nexusToolDefaults";
  const mine = () => { try { return JSON.parse(localStorage.getItem(MINE_KEY) || "{}"); } catch (e) { return {}; } };
  const defaultOf = (t) => clone(mine()[t] || DEFAULTS[t]);
  const saveMine = (t, style) => { const m = mine(); if (style) m[t] = clone(style); else delete m[t]; try { localStorage.setItem(MINE_KEY, JSON.stringify(m)); } catch (e) { /* storage blocked */ } };
  // Every drawing wears its own style (the trader, 22 Dec 2026: "applying template on a specific rectangle makes all rectangles
  // in the chart have same template ... we can't have drawings interfere each other anywhere", which ends his rule of
  // 2026-11-17). A change touches the drawing in hand, and the next new one of that tool starts from it, as in TradingView.
  const OWN = ["text", "below", "of"]; // a drawing's own words never go into the next one, nor the side a number stands on, nor the position a range is read by
  const toolStyle = (d) => { const s = clone(d.style); for (const k of OWN) { if (k in DEFAULTS[d.tool]) s[k] = DEFAULTS[d.tool][k]; else delete s[k]; } return s; };
  // an id no other drawing has, on any chart
  const newId = (t) => `${t}-${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`}`;
  // ---- his changes the server has not confirmed yet
  // Each change is kept in the browser's storage from the moment it is made until the server says it has it: a page closed or
  // reloaded while the server was away lost the drawing for good (22 Dec 2026). One entry a drawing: d, the drawing as he left
  // it (null: deleted), known, the marks of the versions this computer knew the server to hold, and at, when he made it. The
  // next load puts them on the chart and sends them again, each by its id and only over a version it knew: one changed
  // elsewhere since is newer, and stays. The server gets how old each change is, so one older than a delete made elsewhere
  // never brings the drawing back (server/drawing_changes.py).
  // A drawing the server knows as deleted comes back by the undo of a delete made on this page alone (back, below), never by a
  // change of it: a second tab that still showed it moved the ghost, and the deleted drawing was there for good (22 Dec 2026).
  // unsaved(name, json): the name of what the drawings belong to (a coin, a day of the playground, a review, a Simulator day),
  // and how a drawing is written to be compared.
  const UNSAVED = "nexusUnsavedDrawings:";
  function markOf(json) { // a version's mark, 53 bits of its JSON ("" for no drawing)
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < json.length; i++) { const c = json.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return 4294967296 * (2097151 & b) + (a >>> 0);
  }
  function unsaved(name, write1 = JSON.stringify) {
    const key = UNSAVED + name, json = (d) => (d == null ? "" : write1(d)), flying = new Map(); // flying: the version of each on its way to the server
    const times = new Map(), gone = new Set(); // times: when he made each change (the storage may be blocked). gone: the ids this page itself took away
    let fresh = new Set(); // the ones this page changed since its last save left
    const read = () => { try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (e) { return {}; } };
    const write = (o) => { try { if (Object.keys(o).length) localStorage.setItem(key, JSON.stringify(o)); else localStorage.removeItem(key); } catch (e) { /* storage blocked or full: the page still holds them */ } };
    const each = (put, drop, fn) => { for (const d of put) fn(d.id, d); for (const id of drop) fn(id, null); };
    return {
      // every change not sent yet. was(id): the drawing's JSON as the server has it once the saves on their way are in
      keep(put, drop, was) {
        const o = read(), now = new Set();
        each(put, drop, (id, d) => {
          now.add(id);
          const j = json(d), had = times.get(id), at = had && had.j === j ? had.at : o[id] && json(o[id].d) === j ? o[id].at || 0 : Date.now();
          times.set(id, { j, at }); o[id] = { d, at, known: o[id] ? o[id].known : [markOf(was(id) || "")], ...(d && gone.has(id) ? { back: true } : {}) };
        });
        for (const id of fresh) if (!now.has(id) && o[id]) { if (flying.has(id)) o[id].d = flying.get(id) ? JSON.parse(flying.get(id)) : null; else delete o[id]; } // taken back before it was sent
        fresh = now; write(o);
      },
      // when each was made, by id (at), and the ones this page took away and put back (back: an undo, his newest word), for
      // wordOf() below
      sent(put, drop) {
        const o = read(), made = {}, back = put.map((d) => d.id).filter((id) => gone.has(id) || (o[id] && o[id].back));
        each(put, drop, (id) => { const t = times.get(id); made[id] = gone.has(id) ? Infinity : t ? t.at : o[id] ? o[id].at || 0 : Date.now(); });
        for (const id of drop) gone.add(id);
        each(put, drop, (id, d) => { flying.set(id, json(d)); if (o[id]) o[id].known = o[id].known.concat(markOf(json(d))).slice(-50); });
        fresh = new Set(); write(o);
        return { at: made, back };
      },
      // the server has these versions (or refused them for good): kept no longer, a later change stays kept
      done(put, drop) {
        const o = read();
        each(put, drop, (id, d) => { if (flying.get(id) === json(d)) flying.delete(id); if (o[id] && json(o[id].d) === json(d)) { delete o[id]; times.delete(id); } if (d) gone.delete(id); });
        write(o);
      },
      // the kept changes still to be sent, against the drawings the server holds now
      waiting(got) {
        const o = read(), at = new Map(got.map((d) => [d.id, json(d)])), plain = new Map(got.map((d) => [d.id, JSON.stringify(d)])), put = [], drop = [];
        for (const [id, e] of Object.entries(o)) {
          const have = at.get(id) || "", want = json(e.d);
          if (have === want || !(e.known || []).some((m) => m === markOf(have) || m === markOf(plain.get(id) || ""))) delete o[id]; // there already, or changed elsewhere since
          else if (e.d) put.push(e.d); else drop.push(id);
        }
        write(o);
        return { put, drop };
      },
      get any() { return Object.keys(read()).length > 0; },
      // what is kept of these drawings, as he left them last
      last(ids) { const o = read(), l = ids.filter((id) => o[id]); return { put: l.filter((id) => o[id].d).map((id) => o[id].d), drop: l.filter((id) => !o[id].d) }; },
    };
  }
  // the drawings the server holds with his kept changes on them, each by its id
  function withKept(got, kept) {
    const put = new Map(kept.put.map((d) => [d.id, d])), gone = new Set(kept.drop), l = [];
    for (const d of got) if (!gone.has(d.id)) { l.push(put.get(d.id) || d); put.delete(d.id); }
    return l.concat([...put.values()]);
  }
  // how long ago each change was made, as the server asks it: a length of time, so two clocks that differ still agree
  const wordOf = (made) => ({ ages: Object.fromEntries(Object.entries(made.at).map(([id, at]) => [id, Math.max(0, Date.now() - at) || 0])), back: made.back });
  // Drawings that belong to one thing (a review, a day of the playground, a Simulator day), saved as a coin's are: each change
  // by its id (put, drop, ages, back), kept in the browser until the desk has it, and tried again until it does.
  //   const box = DrawTools.box(name, { send, changed, say, ms, shape })
  //   box.load(got)  the drawings as the desk holds them, with what was kept put on them and sent
  //   box.set(list)  his drawings now, after a change of his
  //   box.take(got)  a newer answer of the desk: taken in when no change of his is on its way
  //   box.leave()    the page closes: what is not sent goes now
  // send({ put, drop, ages, back }, leaving) -> { drawings: as the desk holds them now }, { away: true } when it does not answer, or
  // { why } when it refuses. changed(list): the list is not what the page last set (another page's drawing, one deleted
  // elsewhere). shape(d): what the desk keeps of a drawing, when it does not keep it whole.
  function box(name, { send, changed, say, ms = 400, shape = (d) => d }) {
    const flat = (d) => JSON.stringify(shape(d), (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v)); // its keys in one order: the desk may write them in another
    const kept = unsaved(name, flat), mapOf = (l) => new Map(l.map((d) => [d.id, flat(d)])), copy = (l) => l.map((d) => JSON.parse(JSON.stringify(d)));
    let list = [], base = new Map(), loaded = false, busy = false, timer = 0, told = false;
    const unsure = new Set(); // sent, and no answer yet: the desk may have it or not, so it is said again as it stands then
    const changes = () => { const ids = new Set(list.map((d) => d.id)); return { put: list.filter((d) => unsure.has(d.id) || base.get(d.id) !== flat(d)), drop: [...new Set([...base.keys(), ...unsure])].filter((id) => !ids.has(id)) }; };
    const pending = () => { const c = changes(); return busy || c.put.length > 0 || c.drop.length > 0; };
    const soon = (wait) => { clearTimeout(timer); timer = setTimeout(flush, wait); };
    // the desk's list, with what he changed since `then` (the list as it was sent) still his
    function settle(got, then) {
      const now = mapOf(list), his = (id) => now.get(id) !== then.get(id), at = new Map(list.map((d) => [d.id, d])), out = [];
      for (const d of copy(got)) { if (!his(d.id)) out.push(d); else if (at.has(d.id)) out.push(at.get(d.id)); at.delete(d.id); }
      for (const d of at.values()) if (his(d.id)) out.push(d);
      const same = out.length === list.length && out.every((d) => now.get(d.id) === flat(d));
      base = mapOf(got);
      if (!same) { list = out; changed(copy(list)); }
    }
    async function flush() {
      clearTimeout(timer); timer = 0;
      if (busy || !loaded) return; // the one on its way asks again when it is in
      const { put, drop } = JSON.parse(JSON.stringify(changes()));
      if (!put.length && !drop.length) return;
      busy = true;
      const made = kept.sent(put, drop), then = mapOf(list), ids = put.map((d) => d.id).concat(drop);
      for (const id of ids) unsure.add(id);
      const r = await Promise.resolve(send({ put, drop, ...wordOf(made) }, false)).catch(() => ({ away: true }));
      busy = false;
      if (r.away) {
        if (!told) say("Your drawing was not saved yet: the desk does not answer. It is kept on this computer and saved once the desk is back.", true);
        told = true; soon(3000); return;
      }
      kept.done(put, drop); for (const id of ids) unsure.delete(id);
      if (r.why) { say(`Your drawing was not saved: ${r.why}`, true); for (const d of put) base.set(d.id, flat(d)); for (const id of drop) base.delete(id); } // refused for good: said once, let go
      else { if (told) say("The desk is back. Your drawings are saved."); told = false; settle(r.drawings || [], then); }
      if (pending()) soon(ms);
    }
    return {
      load(got) {
        const early = list, ids = new Set(early.map((d) => d.id)), back = kept.waiting(got);
        base = mapOf(got); loaded = true;
        list = withKept(copy(got), back).filter((d) => !ids.has(d.id)).concat(early);
        if (pending()) soon(ms);
        return copy(list);
      },
      set(l) { list = copy(l); const { put, drop } = changes(); kept.keep(put, drop, (id) => base.get(id)); if (loaded) soon(ms); },
      take(got) { if (!loaded || pending()) return false; settle(got, mapOf(list)); return true; },
      flush,
      leave() {
        if (!loaded) return;
        const { put, drop } = changes(); if (!put.length && !drop.length) return;
        const made = kept.sent(put, drop);
        Promise.resolve(send({ put, drop, ...wordOf(made) }, true)).then((r) => { if (r && !r.away) kept.done(put, drop); }).catch(() => { /* the page is gone, the change is kept */ });
      },
      get list() { return copy(list); }, get loaded() { return loaded; }, get pending() { return pending(); },
    };
  }
  // the names of the kept changes that begin so ("review:"): what an earlier page could not send
  const keptNames = (start) => { try { return Object.keys(localStorage).filter((k) => k.startsWith(UNSAVED + start)).map((k) => k.slice(UNSAVED.length)); } catch (e) { return []; } };
  // Drawings that live in this browser alone (a trial's example, a lab day): the chart's memory for them. A change goes by its
  // id into what is kept now, so a second tab never writes over the first one's, and what one deleted stays deleted
  function shelf(read, write) {
    let seen = new Map();
    const note = (l) => { seen = new Map(l.map((d) => [d.id, JSON.stringify(d)])); return l; };
    return {
      load: () => note(read() || []),
      onChange(l) { const ids = new Set(l.map((d) => d.id)), put = l.filter((d) => seen.get(d.id) !== JSON.stringify(d)), drop = [...seen.keys()].filter((id) => !ids.has(id)); write(withKept(read() || [], { put, drop })); note(l); },
    };
  }
  // A number as he types it, a comma or a point before the decimals ("85000,5", "85,000.5", "85.000,5"). NaN when it is none.
  // near: the value before. One comma with three digits after it can be either ("85,000"): the reading nearer to it is taken
  function numberOf(text, near) {
    let t = String(text).replace(/[\s\u00a0']/g, "");
    const c = t.lastIndexOf(","), d = t.lastIndexOf(".");
    if (c >= 0 && d >= 0) t = c > d ? t.replace(/\./g, "").replace(",", ".") : /^-?\d{1,3}(,\d{3})+\./.test(t) ? t.replace(/,/g, "") : "x";
    else if (c >= 0) {
      const whole = /^-?[1-9]\d{0,2}(,\d{3})+$/.test(t) ? Number(t.replace(/,/g, "")) : NaN, off = (v) => Math.abs(Math.log(v / near));
      t = t.replace(",", "."); // a second comma is left: no number
      if (whole > 0 && near > 0 && !(off(Number(t)) <= off(whole))) return whole;
    }
    return t === "" ? NaN : Number(t);
  }
  const dashOf = (d) => (d === 1 ? [2, 3] : d === 2 ? [6, 4] : []);

  function attach(nc, ui) {
    const chart = nc.chart, el = chart.chartElement().parentElement;
    let coin = null, list = [], tool = "cursor", draft = null, selected = null, drag = null, magnet = true, hover = null, snap = null, hoverD = null;
    const undo = [], redo = [], STEPS = 1000; let forgot = false; // forgot: said once a chart, when its oldest step went
    // what else can be in his hand: a stroke, the eraser's way, a press that places one point, the words being written
    let stroke = null, erasing = null, tap = null, writing = null, keep = false, anchor = null, ofPos = null;
    const busyHand = () => !!(draft || drag || dd || writing || erasing || tap);
    const snapshot = () => JSON.stringify(list);
    // One step of undo holds only the drawings that step changed, each by its id, as it was and as it became. Undo never
    // touches another drawing: not one the skill or another page put on the chart since (22 Dec 2026, before: the whole list)
    function stepOf(before) {
      const was = JSON.parse(before), A = new Map(was.map((d, i) => [d.id, [JSON.stringify(d), i]])), B = new Map(list.map((d, i) => [d.id, [JSON.stringify(d), i]])), ops = [];
      for (const [id, [j, i]] of A) { const n = B.get(id); if (!n || n[0] !== j) ops.push({ id, was: j, wasAt: i, now: n ? n[0] : null, nowAt: n ? n[1] : 0 }); }
      for (const [id, [j, i]] of B) if (!A.has(id)) ops.push({ id, was: null, wasAt: 0, now: j, nowAt: i });
      return ops;
    }
    // style: [the tool, its style for the next new one before the change], when the step changed that too
    function commit(before, style) {
      save(); // the page may answer a change with one of its own (a review's position springs back): one step holds both
      const ops = stepOf(before);
      if (ops.length) { undo.push({ ops, style: style ? { tool: style[0], was: style[1], now: mine()[style[0]] || null } : null }); if (undo.length > STEPS) { undo.shift(); if (!forgot) { forgot = true; if (typeof toast === "function") toast(`Undo goes back ${STEPS.toLocaleString("en-GB")} steps. Older ones are gone.`); } } redo.length = 0; }
      redraw();
    }
    // a list as it comes in: each drawing keeps its own style (what is missing filled in) and has an id of its own
    const dress = (l) => {
      const seen = new Set();
      for (const d of l) {
        if (!d || !DEFAULTS[d.tool]) continue;
        d.style = d.style ? Object.assign(clone(DEFAULTS[d.tool]), d.style) : defaultOf(d.tool);
        if (!d.id || seen.has(d.id)) d.id = newId(d.tool);
        seen.add(d.id);
      }
      return l;
    };
    // the next new drawing of this tool starts from this one's style. Answers what it was before, for the undo
    function forNext(d) { const was = mine()[d.tool] || null; saveMine(d.tool, toolStyle(d)); return [d.tool, was]; }

    // ---- persistence
    // Saved on the server per coin, a moment after each change; a change still waiting is sent when the page closes (a refresh
    // never loses it). Nothing is saved for a coin whose drawings did not load: an empty list must never overwrite them.
    // A save carries only what this page changed (put, drop) and the server merges it by id, so two pages on one coin never
    // write over each other's drawings. saved: each drawing as the server last had it. outbox: the saves on their way, in order.
    // What the server has not confirmed is kept in the browser meanwhile (unsaved, above).
    let saveTimer = 0, loaded = false, saved = new Map(), busy = false, told = false;
    const kept = new Map(), keptOf = (c) => { if (!kept.has(c)) kept.set(c, unsaved(`coin:${c}`)); return kept.get(c); };
    const changes = () => { const ids = new Set(list.map((d) => d.id)); return { put: list.filter((d) => saved.get(d.id) !== json(d)), drop: [...saved.keys()].filter((id) => !ids.has(id)) }; };
    const outbox = [], json = (d) => JSON.stringify(d);
    // a page that closes sends with keepalive, which browsers allow up to 64 KB, so a larger list goes as usual
    const send = ({ made, ...o }) => { const body = JSON.stringify({ ...o, ...wordOf(made) }); return fetch("/api/drawings", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: body.length < 20000 }); };
    // a save that cannot reach the server is said once and tried again until it is in. One the server refuses is said and let go
    async function run() {
      if (busy) return;
      busy = true;
      while (outbox.length) {
        const o = outbox[0]; let why = null, again = false, away = false;
        try { const r = await send(o); if (r.ok) notTaken(o, (await r.json().catch(() => ({}))).stale); else { const j = await r.json().catch(() => ({})); why = j.error || `the server answered ${r.status}`; again = r.status >= 500; } } catch (e) { why = e.message; again = away = true; }
        if (typeof toast === "function") {
          if (why && !told) toast(away ? "Your drawing was not saved yet: the desk does not answer. It is kept on this computer and saved once the desk is back." : `Your drawing was not saved: ${why}`, true);
          else if (!why && told) toast("The desk is back. Your drawings are saved.");
        }
        told = !!why && again;
        if (again) await new Promise((ok) => setTimeout(ok, 3000));
        else { keptOf(o.coin).done(o.put, o.drop); if (outbox[0] === o) outbox.shift(); }
      }
      busy = false;
    }
    // what the server did not take: a drawing deleted elsewhere after this page's change of it. It goes from this chart too,
    // unless he changed it again meanwhile, and nothing in his hand is disturbed
    function notTaken(o, stale) {
      if (!stale || !Object.keys(stale).length || coin !== o.coin || ui.memory) return;
      if (busyHand()) { setTimeout(() => notTaken(o, stale), 300); return; }
      for (const [id, now] of Object.entries(stale)) {
        const mine = list.find((d) => d.id === id), sentAs = o.put.find((d) => d.id === id);
        if (now) saved.set(id, json(now)); else saved.delete(id);
        if (mine && json(mine) !== json(sentAs)) continue;
        list = list.filter((d) => d.id !== id || now).map((d) => (d.id === id ? now : d));
        if (selected && selected.id === id) selected = null; if (hoverD && hoverD.id === id) hoverD = null;
      }
      dress(list); redraw(); paintMenu();
    }
    function save() {
      if (ui.memory) { if (ui.memory.onChange) ui.memory.onChange(list); return; }
      if (!coin) return;
      const { put, drop } = loaded ? changes() : { put: list, drop: [] }; // before the saved ones are read, all of it is new
      keptOf(coin).keep(put, drop, (id) => saved.get(id));
      if (!loaded) return;
      clearTimeout(saveTimer); saveTimer = setTimeout(flush, 300);
    }
    // a page that closes sends once and hears no answer: what the server did not take is kept for the next load, and a page
    // that stays after all sends it again
    const lastSend = (o) => send(o).then((r) => { if (r.status >= 500) throw new Error(String(r.status)); keptOf(o.coin).done(o.put, o.drop); }).catch(() => setTimeout(() => { const l = keptOf(o.coin).last(o.put.map((d) => d.id).concat(o.drop)); if (l.put.length || l.drop.length) { outbox.push({ coin: o.coin, ...l, made: o.made }); run(); } }, 3000));
    function flush(closing) {
      clearTimeout(saveTimer); saveTimer = 0;
      if (!ui.memory && loaded && coin) {
        const { put, drop } = changes();
        if (put.length || drop.length) { keptOf(coin).keep(put, drop, (id) => saved.get(id)); const made = keptOf(coin).sent(put, drop); outbox.push({ ...JSON.parse(JSON.stringify({ coin, put, drop })), made }); saved = new Map(list.map((d) => [d.id, json(d)])); }
      }
      if (closing === true) { for (const o of busy ? outbox.slice(1) : outbox) lastSend(o); if (busy) outbox.length = Math.min(outbox.length, 1); else outbox.length = 0; }
      else run();
    }
    // first at beforeunload, while the page is still whole, then at pagehide for what came after: at pagehide alone a reload lost
    // the last change now and then (2026-11-21, chart-drawings' RSI test, 4 of 9 full runs: the server held 2 of 3 drawings)
    window.addEventListener("beforeunload", () => flush(true));
    window.addEventListener("pagehide", () => flush(true));
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
    // nothing stays in hand when the drawings change under it: no half drawn one, no drag, no open settings, and the chart scrolls
    function letGo() {
      if (dd) { dd = null; if (dlg.open) dlg.close(); }
      dropHand(); if (drag) block(false);
      drag = null; hoverD = null; selected = null;
    }
    async function setCoin(c) {
      endWriting(true); // words he was still writing are his, on the chart he wrote them on
      flush(); // the previous coin's last change first
      letGo();
      coin = c; undo.length = 0; redo.length = 0; forgot = false; loaded = false; list = []; saved = new Map();
      if (ui.memory) { list = dress((ui.memory.load && ui.memory.load(c)) || []); loaded = true; redraw(); paintMenu(); return; }
      redraw(); paintMenu();
      await readCoin(c);
    }
    async function readCoin(c) {
      const mem = ui.memory, gone = () => coin !== c || ui.memory !== mem || loaded;
      try {
        while (outbox.some((o) => o.coin === c)) { await new Promise((ok) => setTimeout(ok, 40)); if (gone()) return; } // its own last change is in first
        const res = await fetch(`/api/drawings?coin=${c}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const got = (await res.json()).drawings || [];
        if (gone()) return;
        saved = new Map(got.map((d) => [d.id, json(d)]));
        const early = list, ids = new Set(early.map((d) => d.id)); // drawn before the saved ones came: kept beside them
        const back = keptOf(c).waiting(got); // what an earlier page could not save comes back, and is sent now
        list = dress(withKept(got, back).filter((d) => !ids.has(d.id))).concat(early); loaded = true;
        if (early.length || back.put.length || back.drop.length) save();
      } catch (e) { if (!gone()) setTimeout(() => { if (!gone()) readCoin(c); }, 3000); } // try again. Never save over them
      redraw(); paintMenu();
    }
    // Another page on the coin (a second tab, another computer) may have changed its drawings: a look every 2 seconds, and when
    // this page is looked at again, as a playground day does. Taken in when nothing of this page is on its way or in his hand
    const quiet = () => coin && loaded && !ui.memory && !busy && !outbox.length && !saveTimer && !busyHand() && !document.hidden && el.getClientRects().length > 0;
    let hearing = false;
    async function hear() {
      if (hearing || !quiet()) return;
      hearing = true; const c = coin, had = saved;
      try {
        const res = await fetch(`/api/drawings?coin=${c}`, { cache: "no-store" }), got = res.ok ? (await res.json()).drawings || [] : null;
        if (got && c === coin && saved === had && quiet()) { const now = new Map(got.map((d) => [d.id, json(d)])); if (now.size !== had.size || [...now].some(([id, j]) => had.get(id) !== j)) { saved = now; sync(got); } }
      } catch (e) { /* the next look */ }
      hearing = false;
    }
    setInterval(hear, 2000);
    document.addEventListener("visibilitychange", hear); window.addEventListener("focus", hear);
    // the drawings kept with a day changed elsewhere (the skill, another page): taken in without disturbing his hand. What he
    // is drawing, dragging or setting goes on, and the list comes in when he lets go
    let waiting = null;
    function sync(l, show) {
      if (busyHand()) { waiting = l; return false; }
      waiting = null;
      const id = selected && selected.id, over = hoverD && hoverD.id, was = list;
      list = dress(l); if (show) stage(was); selected = list.find((d) => d.id === id) || null; hoverD = list.find((d) => d.id === over) || null;
      redraw(); if (!ui.menu.contains(document.activeElement)) paintMenu();
      return true;
    }
    // Claude's drawings come one after the other, drawn from their first point on as a hand does, and the ones that are over fade (the
    // trader, 24 Dec 2026: "the audience need to understand what's going on as if we are watching a youtube video tutorial"). Only the
    // painting takes time: the list holds them at once, and his own never wait
    const coming = new Map(); let going = [], film = 0;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)"), FADE = 600;
    const TURN = { rect: 0, horzray: 1, path: 2, long: 3, short: 3 }; // the places, then the lines, the ways, the trade
    function stage(was) {
      const had = new Set(was.map((d) => d.id)), has = new Set(list.map((d) => d.id)), now = performance.now();
      for (const id of coming.keys()) if (!has.has(id)) coming.delete(id);
      if (calm.matches || document.hidden) { coming.clear(); going = []; return; }
      going = going.filter((x) => !has.has(x.d.id)).concat(was.filter((d) => byClaude(d) && !has.has(d.id) && !coming.has(d.id) && shownNow(d)).map((d) => ({ d, t0: now })));
      const fresh = list.filter((d) => byClaude(d) && !had.has(d.id) && shownNow(d)).sort((a, b) => (TURN[a.tool] ?? 1) - (TURN[b.tool] ?? 1));
      const long = (d) => (d.tool === "path" ? 900 : 450), whole = fresh.reduce((a, d) => a + long(d), 0), part = Math.min(1, 3200 / (whole || 1)); // never more than about 3 seconds for a full picture
      let t0 = now + (going.length ? 250 : 0); for (const d of fresh) { coming.set(d.id, { t0, ms: long(d) * part }); t0 += long(d) * part; }
      roll();
    }
    function roll() {
      if (film || (!coming.size && !going.length)) return;
      film = requestAnimationFrame(() => {
        film = 0; const now = performance.now();
        for (const [id, m] of coming) if (now >= m.t0 + m.ms) coming.delete(id);
        going = going.filter((x) => now < x.t0 + FADE);
        redrawSoon(); roll();
      });
    }
    // how much of a drawing on its way in is painted: from its left end to there. false: its turn has not come
    function partOf(ctx, size, d) {
      const m = coming.get(d.id); if (!m) return true;
      const k = Math.min(1, (performance.now() - m.t0) / m.ms); if (k <= 0) return false;
      const xs = pixelsOf(d).map((q) => q.x).filter((x) => x != null), a = Math.max(0, Math.min(...xs)), b = Math.min(size.width, d.style.extendRight || d.tool === "horzray" ? size.width : Math.max(...xs));
      if (!(b > a)) { ctx.globalAlpha = k; return true; }
      ctx.beginPath(); ctx.rect(0, 0, a + (b - a) * (1 - (1 - k) ** 2) + 1, size.height); ctx.clip(); return true;
    }
    const handsFree = () => { if (waiting && !busyHand()) { waiting = null; if (ui.memory && ui.memory.load) sync(ui.memory.load(coin)); } };

    // Ctrl (or Cmd) held: the magnet is off while it is down. Read from every pointer event, and from the key itself so the
    // snap mark goes and comes back without moving the pointer.
    let ctrl = false;
    const held = (e) => { const now = !!(e.ctrlKey || e.metaKey); if (now !== ctrl) { ctrl = now; if (ctrl && snap) snap = null; redrawSoon(); } };
    const redrawSoon = () => { if (prim && prim.p) prim.p.requestUpdate(); };
    for (const type of ["keydown", "keyup"]) window.addEventListener(type, held);
    window.addEventListener("blur", () => { ctrl = false; });
    for (const type of ["pointerdown", "pointermove"]) el.addEventListener(type, held, true);
    // ---- the panes (the trader, 2026-10-06: "i should be able to draw within the rsi area like in tradingview"). A drawing
    // lives in the candles' pane or in the RSI pane (d.pane === "rsi": its values are RSI values). `cur` is the pane in hand:
    // every reading of a scale (ser()) and every pixel is of that pane, so the same code draws, hits and moves in both.
    let cur = "main";
    const rsiSer = () => (nc.rsiSeries ? nc.rsiSeries() : null);
    const ser = () => (cur === "rsi" && rsiSer()) || nc.series;
    const paneOf = (d) => (d && d.pane === "rsi" && rsiSer() ? "rsi" : "main");
    const topOf = (pane) => (pane === "rsi" && nc.rsiTop ? nc.rsiTop() || 0 : 0);
    const inPane = (pane, fn) => { const was = cur; cur = pane; try { return fn(); } finally { cur = was; } };
    // the pane under a pointer, and the pointer in that pane's own pixels
    const paneAt = (p) => { const top = nc.rsiTop ? nc.rsiTop() : null; return top != null && rsiSer() && p.y >= top ? "rsi" : "main"; };
    const into = (p, pane) => ({ x: p.x, y: p.y - topOf(pane) });
    // ---- coordinates: pixel <-> time / price, with the weak magnet
    const xAt = (t) => (nc.xFree ? nc.xFree(t) : nc.xAt ? nc.xAt(t) : nc.xOf(t)); // every drawing at its exact minute, on any timeframe, in the room after the last candle too
    const px = (pt) => ({ x: xAt(pt.t), y: ser().priceToCoordinate(pt.p) });
    // a drawing's points in pixels. The tools of the canvas read a time between two candles, and past the last one, as it was drawn
    const pixelsOf = (d) => (S.has(d.tool) ? d.points.map((q) => ({ x: nc.xFree(q.t), y: ser().priceToCoordinate(q.p) })) : d.points.map(px));
    const priceAt = (y) => { const p = ser().coordinateToPrice(y); return p == null ? null : +(cur === "main" ? Math.max(p, tickAt(1e-9)) : p).toPrecision(10); };
    // where a click of a canvas tool lands (S.HOW): on the open, high, low or close near it, on its candle, or exactly there
    function spotOf(t, i, x, y, loose) {
      const how = S.HOW[t][Math.min(i, S.HOW[t].length - 1)], p = priceAt(y); if (p == null || !nc.bars.length) return null;
      if (how.magnet && magnet && !ctrl && !loose && cur === "main") {
        const b = nc.barNear(x); let best = null, near = MAGNET_PX;
        if (b && b.time === nc.slotTime(x)) for (const v of [b.open, b.high, b.low, b.close]) { const q = Math.abs(ser().priceToCoordinate(v) - y); if (q <= near) { best = v; near = q; } }
        if (best !== null) return { t: b.time, p: best, snapped: true };
      }
      const at = how.slot ? nc.slotTime(x) : nc.timeFree(x);
      return at == null ? null : { t: at, p };
    }
    // the same with Shift held: straight from the point before, a circle
    const aim = (t, i, p, e, a) => { if (!a || !e.shiftKey || !S.SHIFTED.includes(t)) return spotOf(t, i, p.x, p.y); const q = S.straight(t, a, p); return spotOf(t, i, q.x, q.y, true); };
    const bare = (q) => ({ t: q.t, p: q.p });
    // ---- a run of candles
    // Its points are the open of the first candle at the highest wick, and the end of the last one at the lowest wick. The end is
    // the last candle's close, or the moment it was marked at while that candle was still open. run: how many candles, the
    // first open and the last close. So it says the same on every timeframe, and what Claude reads is what he marked
    const nowOf = () => (nc.moment ? nc.moment() : null);
    function mark(d, a, b) {
      const B = nc.bars, at = (t) => nc.state.idx.get(nc.barAt(Math.max(B[0].time, t)).time), i = Math.min(at(a), at(b)), j = Math.max(at(a), at(b)), m = nowOf();
      let hi = -Infinity, lo = Infinity; for (let k = i; k <= j; k++) { hi = Math.max(hi, B[k].high); lo = Math.min(lo, B[k].low); }
      d.points = [{ t: B[i].time, p: hi }, { t: Math.max(B[j].time + 60000, Math.min(nc.closeOf(B[j].time), m == null ? Date.now() : m)), p: lo }];
      d.tf = nc.tf; d.run = { n: j - i + 1, last: B[j].time, o: B[i].open, c: B[j].close };
      return d;
    }
    const lastOf = (d) => (d.run && d.run.last != null ? d.run.last : d.points[1].t - 60000); // a minute of its last candle
    // what it holds now. In a replay that stands before its end, only the candles up to the moment
    function runOf(d) {
      const [a, z] = d.points, m = nowOf(), all = { label: d.style.text || "", tf: d.tf || nc.tf, from: a.t, to: z.t, last: d.run ? d.run.last : null, n: d.run ? d.run.n : null, high: a.p, low: z.p, open: d.run ? d.run.o : null, close: d.run ? d.run.c : null };
      if (m == null || z.t <= m) return all;
      const B = nc.bars.filter((b) => b.time >= a.t && b.time < m); if (!B.length) return null;
      return { ...all, to: m, last: B[B.length - 1].time, n: nc.tf === all.tf ? B.length : null, high: Math.max(...B.map((b) => b.high)), low: Math.min(...B.map((b) => b.low)), open: B[0].open, close: B[B.length - 1].close, cut: true };
    }
    function spanOf(d) {
      const r = runOf(d); if (!r) return null;
      const x1 = nc.xFree(r.from, true), x2 = nc.xFree(r.to, true), y1 = nc.series.priceToCoordinate(r.high), y2 = nc.series.priceToCoordinate(r.low);
      return [x1, x2, y1, y2].some((v) => v == null) ? null : { x1: Math.min(x1, x2), x2: Math.max(x1, x2), y1: Math.min(y1, y2), y2: Math.max(y1, y2) };
    }
    // the letter of a new run of candles: the first one no run on this chart has, so a run he deletes gives its letter back
    // (the trader, 23 Dec 2026)
    const nextLetter = () => S.nextLetter(labels());
    const labels = (but) => list.filter((d) => d.tool === "select" && d !== but).map((d) => d.style.text);
    // when it is reached: its first moment, a note's candle, a text's place. In a replay it shows from there on, or from the
    // moment he himself drew it at when he drew in the room ahead (seen)
    const firstOf = (d) => (d.tool === "note" || d.points.length === 1 ? d.points[0].t : d.points.reduce((m, q) => Math.min(m, q.t), Infinity));
    // seen: the replay stood at this moment when he drew it, and a part of it reaches past that. Its prices are his then, no
    // candle's from later. A position's right edge always lies ahead, so only its entry counts
    function stamp(d) { const m = nowOf(), far = isPosition(d) ? d.points[0].t : d.points.reduce((a, q) => Math.max(a, q.t), -Infinity); if (m != null && far > m) d.seen = m; else delete d.seen; return d; }
    // A drawing as it may leave a chart that stands in a replay (a picture, a link's view): nothing of it is
    // later than the replay's moment (23 Dec 2026: a run's end and its lowest price went out whole). null: all of it is
    // later. A run is read again from the candles up to the moment. A point after the moment stands at the moment, at the
    // last close known, or at his own price when he drew it from there. shape: for a picture, where his own room ahead stays
    function known(d, shape) {
      const m = nowOf(); if (m == null) return d;
      if (d.tool === "select") { const r = runOf(d); return !r ? null : !r.cut ? d : { ...d, points: [{ t: r.from, p: r.high }, { t: r.to, p: r.low }], run: { n: r.n, last: r.last, o: r.open, c: r.close }, cut: true }; }
      if (d.points.every((q) => q.t <= m)) return d;
      const his = Number.isFinite(d.seen) && d.seen <= m, pos = isPosition(d), last = nc.bars[nc.bars.length - 1]; if (his && shape) return d;
      if (!his && firstOf(d) > m) return null;
      if (!his && (d.tool === "path" || S.STROKES.includes(d.tool))) return { ...d, points: d.points.filter((q) => q.t <= m), cut: true };
      return { ...d, points: d.points.map((q, i) => (q.t <= m ? q : { t: shape && pos ? q.t : m, p: his || pos || (d.tool === "note" && i === 1) || !last ? q.p : last.close })), cut: true };
    }
    // for the frames of a picture: the drawings as they are known at the moment, and no Nexus table over them
    let still = null, picturing = false;
    const onPane = () => still || list;
    function pictured(on) { picturing = !!on; over = null; overAt = -1e9; still = on && nowOf() != null ? list.map((d) => known(d, true)).filter(Boolean) : null; redraw(); }
    // where the Nexus table lies over the chart, in the chart's own pixels. Read ten times a second at the most
    let over = null, overAt = -1e9;
    function tableBox() {
      if (picturing || cur !== "main") return null;
      if (performance.now() - overAt < 100) return over; overAt = performance.now();
      const e = $("cvTable"), a = e && e.offsetWidth && getComputedStyle(e).visibility !== "hidden" ? e.getBoundingClientRect() : null, o = a && el.getBoundingClientRect();
      return (over = a ? { left: a.left - o.left, right: a.right - o.left, top: a.top - o.top, bottom: a.bottom - o.top } : null);
    }
    const reached = (d) => { if (!S.has(d.tool)) return true; const m = nowOf(); return m == null || firstOf(d) <= m || (Number.isFinite(d.seen) && d.seen <= m); };
    // the price distance of 1R a range is read by: the position that was selected when it was drawn, else the trade under review
    const riskFor = (d) => { const q = d.style.of && list.find((x) => x.id === d.style.of && isPosition(x)); return q ? Math.abs(q.points[0].p - q.points[1].p) : ui.risk ? ui.risk() : null; };
    function reading(d, b) {
      const a = d.points[0], z = d.points[1], p2 = z ? z.p : priceAt(b.y); if (p2 == null) return [];
      if (d.tool === "prange") {
        const dp = p2 - a.p, sign = dp >= 0 ? "+" : "-", risk = riskFor(d), l = [`${sign}${fmt(Math.abs(dp))} (${sign}${Math.abs((dp / a.p) * 100).toFixed(2)}%)`];
        if (risk) l.push(`${(Math.abs(dp) / risk).toFixed(2)}R`);
        return l;
      }
      const t2 = z ? z.t : nc.slotTime(b.x), n = Math.round(Math.abs((nc.xFree(t2) - nc.xFree(a.t)) / chart.timeScale().options().barSpacing)), mins = Math.round(Math.abs(t2 - a.t) / 60000);
      return [`${n} candle${n === 1 ? "" : "s"}, ${lengthOf(mins)}`];
    }
    // 45 min, 3 h 15 min, 2 d 5 h
    function lengthOf(mins) {
      if (mins < 60) return `${mins} min`;
      const h = mins < 2880 ? Math.floor(mins / 60) : Math.round(mins / 60), rest = mins - h * 60; if (mins < 2880) return `${h} h${rest ? ` ${rest} min` : ""}`;
      return `${Math.floor(h / 24)} d${h % 24 ? ` ${h % 24} h` : ""}`;
    }
    const envOf = (d, size, on) => ({ size, over: tableBox(), P: pixelsOf(d), next: d === draft ? hover : null, on, writing: !!writing && writing.d === d, dash: dashOf, when: (t) => (ui.stamp ? ui.stamp(t) : berlin(t)), span: spanOf, reading, fmt });
    const paneSize = (pane) => ({ width: chart.timeScale().width() || el.clientWidth, height: paneHeight(pane) });
    // the lines a drawing is made of, for the click and the eraser
    function formOf(d) {
      const pane = paneOf(d), size = paneSize(pane);
      if (S.has(d.tool)) return S.form(d, envOf(d, size));
      const P = pixelsOf(d), w = size.width, box = (x1, y1, x2, y2) => { const c = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]].map(([x, y]) => ({ x, y })); return c.map((q, i) => [q, c[(i + 1) % 4]]); };
      if (d.tool === "horzray") return { segs: [[P[0], { x: w, y: P[0].y }]] };
      if (d.tool === "path") return { segs: P.slice(1).map((q, i) => [P[i], q]) };
      if (d.tool === "fib") { const [a, b] = d.points, x1 = Math.min(P[0].x, P[1].x), x2 = d.style.extendRight ? w : Math.max(P[0].x, P[1].x); return { segs: d.style.levels.map((L) => { const y = ser().priceToCoordinate(b.p + (a.p - b.p) * L.coeff); return [{ x: x1, y }, { x: x2, y }]; }).concat([[P[0], P[1]]]) }; }
      const H = handlesOf(d), xs = H.map((q) => q.x), ys = H.map((q) => q.y);
      return { segs: box(Math.min(...xs), Math.min(...ys), d.tool === "rect" && d.style.extendRight ? w : Math.max(...xs), Math.max(...ys)) };
    }
    function pointAt(x, y, useMagnet) {
      let t = nc.timeOf(x), p = ser().coordinateToPrice(y);
      if (t == null || p == null) return null;
      const free = useMagnet && (!magnet || ctrl || cur !== "main"), there = free && nc.timeFree ? nc.timeFree(x) : t; // the magnet off: the point lies under the pointer. With it on, on a candle. timeOf counts from one candle's middle to the next, up to half a candle beside it (23 Dec 2026)
      if (useMagnet && magnet && !ctrl && cur === "main") { // (the RSI pane has no candle to snap to) // Ctrl held: the magnet lets go, like TradingView
        const b = nc.barAt(t + nc.tfMs() / 2);
        // only the candle that holds the pointer's time: after the last candle there is none (2026-10-04: barAt gave the last
        // candle there, and a position's right edge, grabbed at its entry, snapped back onto it: the position shrank)
        if (b && t < b.time + nc.tfMs()) {
          // weak magnet: snap to the open, high, low or close only when the pointer is close to it
          let best = null, bestD = MAGNET_PX;
          for (const v of [b.open, b.high, b.low, b.close]) { const d = Math.abs(ser().priceToCoordinate(v) - y); if (d <= bestD) { best = v; bestD = d; } }
          if (best !== null) return { t: b.time, p: best, snapped: true };
        }
      }
      return { t: there == null ? t : there, p };
    }
    // a moment n candles on, at the same place inside its candle. Counted in the chart's own candles and not in minutes: where
    // candles are missing the chart shows none of that time, and a drawing moved by minutes fell behind the hand there
    function barsOn(t, n) {
      const b = nc.bars, ms = nc.tfMs(), last = b.length - 1; if (!n || last < 0) return t;
      const at = (i) => (i < 0 ? b[0].time + i * ms : i > last ? b[last].time + (i - last) * ms : b[i].time);
      const i = t < b[0].time ? Math.floor((t - b[0].time) / ms) : t >= b[last].time ? last + Math.floor((t - b[last].time) / ms) : nc.state.idx.get(nc.barAt(t).time);
      return at(i + n) + Math.min(t - at(i), ms);
    }
    const local = (e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

    // ---- rendering (a series primitive)
    const prim = {
      _v: { renderer: () => ({ draw: (target) => target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => paintPane("main", ctx, mediaSize)) }), zOrder: () => "top" },
      attached(p) { this.p = p; }, detached() { this.p = null; }, paneViews() { return [this._v]; }, updateAllViews() {},
      // a horizontal ray with "show price" puts its price on the price scale in its own color, like TradingView
      priceAxisViews() {
        return onPane().filter((d) => ["horzray", "hline", "cross"].includes(d.tool) && d.style.showPrice && paneOf(d) === "main" && shownNow(d)).map((d) => ({
          coordinate: () => ser().priceToCoordinate(d.points[0].p), text: () => fmt(d.points[0].p), textColor: () => "#ffffff",
          backColor: () => toHex(d.style.color), visible: () => true, tickVisible: () => true,
        }));
      },
    };
    nc.series.attachPrimitive(prim);
    // what one pane shows: its own drawings, the one being drawn there, the magnet's mark
    function paintPane(pane, ctx, size) {
      if (pane === "main" && selected && !drag) placeSoon(); // the chart moved or rescaled: the bar finds its place again
      names = pane === "main" && nc.layer && !still ? (nc.layer.labelLayout || []).map((b) => ({ left: b.left - 2, right: b.right + 2, top: b.top, bottom: b.bottom })) : []; spots = new Map();
      inPane(pane, () => {
        if (stroke && stroke.tf !== nc.tf) dropHand(); // the timeframe changed under a stroke: it ends here, nothing of it is kept
        for (const d of painted()) if (d.tool === "rect" && shownNow(d) && paneOf(d) === pane) { const q = boxName(ctx, d, pixelsOf(d), size); if (q) spots.set(d, q); }
        for (const d of painted()) if (shownNow(d) && paneOf(d) === pane) { ctx.save(); if (erasing && erasing.gone.has(d.id)) ctx.globalAlpha = 0.25; if (still || partOf(ctx, size, d)) drawOne(ctx, size, d, !!selected && d.id === selected.id); ctx.restore(); }
        if (!still) for (const { d, t0 } of going) if (shownNow(d) && paneOf(d) === pane) { ctx.save(); ctx.globalAlpha = Math.max(0, 1 - (performance.now() - t0) / FADE); drawOne(ctx, size, d, false); ctx.restore(); }
        if (tool === "select" && !draft && mouse && pane === "main" && nc.bars.length) hoverCandle(ctx);
        if (draft && paneOf(draft) === pane) drawOne(ctx, size, draft, true);
        if (writing && writing.fresh && paneOf(writing.d) === pane) drawOne(ctx, size, writing.d, false);
        if (writing) placeWriting();
        if (snap && pane === "main") drawSnap(ctx, size);
      });
    }
    // the candle a click would start on
    const overCandles = (x) => { const s = nc.slotTime(x), b = nc.bars; return s != null && b.length > 0 && s >= b[0].time && s <= b[b.length - 1].time; }; // the room beside the candles holds none to mark
    function hoverCandle(ctx) { if (!overCandles(mouse.x)) return; const b = nc.barNear(mouse.x), x1 = nc.xFree(b.time, true), y1 = nc.series.priceToCoordinate(b.high), y2 = nc.series.priceToCoordinate(b.low); if (x1 == null || y1 == null) return; ctx.save(); ctx.fillStyle = "rgba(41, 98, 255, 0.12)"; ctx.fillRect(x1, y1 - 2, chart.timeScale().options().barSpacing, Math.max(2, y2 - y1) + 4); ctx.restore(); }
    // whose drawing it is: his menus and the clearing go by it. The chart shows no mark for it (the trader, 24 Dec 2026)
    const byClaude = (d) => /^skill-/.test(d.id) || d.by === "claude";
    // whether any of a drawing is on its pane: a line across it, or the box of its points
    function inSight(d, size, P) {
      const xs = P.map((q) => q.x), ys = P.map((q) => q.y), wide = ["hline", "cross"].includes(d.tool), far = wide || d.tool === "horzray" || d.style.extendRight;
      const inX = wide || (Math.min(...xs) <= size.width && (far || Math.max(...xs) >= 0)), inY = d.tool === "vline" || (Math.min(...ys) <= size.height && Math.max(...ys) >= 0);
      return (inX && inY) || (d.tool === "cross" && xs[0] >= 0 && xs[0] <= size.width);
    }
    // the RSI pane's own layer, on its line (made when the pane is there, again when the pane was made anew)
    const rsiPrim = {
      _v: { renderer: () => ({ draw: (target) => target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => paintPane("rsi", ctx, mediaSize)) }), zOrder: () => "top" },
      attached(p) { this.p = p; }, detached() { this.p = null; this.on = null; }, paneViews() { return [this._v]; }, updateAllViews() {},
      priceAxisViews() {
        return list.filter((d) => ["horzray", "hline", "cross"].includes(d.tool) && d.style.showPrice && paneOf(d) === "rsi" && shownNow(d)).map((d) => ({
          coordinate: () => inPane("rsi", () => ser().priceToCoordinate(d.points[0].p)), text: () => d.points[0].p.toFixed(2), textColor: () => "#ffffff",
          backColor: () => toHex(d.style.color), visible: () => true, tickVisible: () => true,
        }));
      },
    };
    const redraw = () => {
      const rs = rsiSer();
      if (rs && rsiPrim.on !== rs) { try { rs.attachPrimitive(rsiPrim); rsiPrim.on = rs; } catch (e) { /* the pane is going away */ } }
      if (prim.p) prim.p.requestUpdate();
      if (rsiPrim.p) rsiPrim.p.requestUpdate();
    };
    nc.chart.timeScale().subscribeVisibleLogicalRangeChange(redraw);

    // A position (long or short) is painted after every other drawing, so nothing the trader or Claude draws ever covers it,
    // and a click where two lie takes the position (2026-10-05). The primitive itself is above every indicator (zOrder top).
    const isPosition = (d) => d.tool === "long" || d.tool === "short";
    // A run of selected candles is under every other drawing, so nothing on those candles is hidden or out of reach.
    const painted = () => { const l = onPane(); return l.filter((d) => d.tool === "select").concat(l.filter((d) => !isPosition(d) && d.tool !== "select"), l.filter(isPosition)); };
    function line(ctx, a, b, color, width, dash) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dashOf(dash)); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); }
    function text(ctx, s, x, y, color, size, align, base, bold) { ctx.font = `${bold ? "600 " : ""}${size}px -apple-system, "Segoe UI", sans-serif`; ctx.fillStyle = color; ctx.textAlign = align || "left"; ctx.textBaseline = base || "middle"; ctx.fillText(s, x, y); }
    const handle = (ctx, q) => { ctx.fillStyle = "#fff"; ctx.strokeStyle = "#2962FF"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(q.x, q.y, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };
    const fmt = (p) => { const a = Math.abs(p), d = a >= 1000 ? 2 : a >= 10 ? 3 : a >= 1 ? 4 : a >= 0.1 ? 5 : a > 0 ? Math.min(14, Math.max(6, 4 - Math.floor(Math.log10(a)))) : 6; return p.toFixed(d); }; // a tiny price shows five digits, not 0.000012

    // a drawing shows unless it is hidden or switched off for the chart's timeframe (its Visibility settings)
    const shownNow = (d) => !d.hidden && !(d.vis && d.vis[nc.tf] === false) && reached(d);
    function drawSnap(ctx, size) {
      const q = px(snap); if (q.x == null || q.y == null) return;
      ctx.save(); line(ctx, { x: 0, y: q.y }, { x: size.width, y: q.y }, "rgba(41,98,255,0.6)", 1, 2);
      ctx.fillStyle = "#2962FF"; ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    // the ruler's reading: the move from its first point to its second in price and percent, in candles of the chart's timeframe
    // and time, and in R of the trade under review (ui.risk, chart-view.js); pb: the price under the pointer while it is drawn
    function measure(d, pb) {
      const a = d.points[0], z = d.points[1], p2 = z ? z.p : pb; if (!a || p2 == null) return null;
      const dp = p2 - a.p, pct = (dp / a.p) * 100, risk = riskFor(d), sign = dp >= 0 ? "+" : "-";
      const bars = z ? Math.round(Math.abs(z.t - a.t) / nc.tfMs()) : null, mins = z ? Math.round(Math.abs(z.t - a.t) / 60000) : null;
      const span = mins == null ? "" : lengthOf(mins);
      const R = risk ? Math.abs(dp) / risk : null;
      const lines = [`${sign}${fmt(Math.abs(dp))} (${sign}${Math.abs(pct).toFixed(2)}%)`];
      if (bars != null) lines.push(`${bars} candle${bars === 1 ? "" : "s"}, ${span}`);
      if (R != null) lines.push(`${R.toFixed(2)}R of the trade's risk`);
      return { price: dp, pct, bars, mins, R, lines };
    }
    function drawOne(ctx, size, d, sel) {
      const s = d.style, P = pixelsOf(d);
      if (P.some((q) => q.x == null || q.y == null)) return;
      ctx.save();
      if (S.has(d.tool)) S.paint(ctx, d, envOf(d, size, sel || d === hoverD));
      else if (d.tool === "horzray") {
        line(ctx, P[0], { x: size.width, y: P[0].y }, s.color, s.width, s.dash);
        // the text right aligned and centred on the line (horzLabelsAlign right, vertLabelsAlign middle); the price is on the price scale
        if (s.text) { ctx.font = `${s.bold ? "600 " : ""}${s.fontSize}px -apple-system, "Segoe UI", sans-serif`; const w = ctx.measureText(s.text).width; ctx.fillStyle = "#fff"; ctx.fillRect(size.width - 12 - w, P[0].y - s.fontSize / 2 - 1, w + 6, s.fontSize + 2); text(ctx, s.text, size.width - 9, P[0].y, s.textColor, s.fontSize, "right", "middle", s.bold); }
      } else if (d.tool === "path") {
        ctx.strokeStyle = s.color; ctx.lineWidth = s.width; if (s.width > 4) ctx.lineJoin = ctx.lineCap = "round"; ctx.setLineDash(dashOf(s.dash)); ctx.beginPath(); ctx.moveTo(P[0].x, P[0].y);
        for (const q of P.slice(1)) ctx.lineTo(q.x, q.y);
        if (d === draft && hover) ctx.lineTo(hover.x, hover.y);
        ctx.stroke(); ctx.setLineDash([]);
        if (s.bracket && P.length === 2) {
          // a span of time (the set up): a tick at each end, so it is plainly bounded, the name centred above it
          ctx.strokeStyle = s.color; ctx.lineWidth = 1; ctx.beginPath();
          for (const q of P) { ctx.moveTo(q.x, q.y - 5); ctx.lineTo(q.x, q.y + 5); }
          ctx.stroke();
          if (s.text) text(ctx, s.text, (P[0].x + P[1].x) / 2, Math.min(P[0].y, P[1].y) - 9, s.textColor || s.color, s.fontSize || 11, "center", "middle");
        } else if (s.text && s.along && P.length > 1) alongName(ctx, d, P, size);
        else if (s.text && d.way && P.length > 1) { // A or B: its name on the side its last leg came from, never on the target's edge the leg ends at (5 of 5 pictures, 24 Dec 2026)
          const size1 = s.fontSize || 12; let q = P[P.length - 1], y = q.y + (P[P.length - 2].y > q.y ? 12 : -12);
          if (q.y < 0 || q.y > size.height) { // its end is out of the view: the name stands where the way leaves it, so a way is never without its name
            const edge = q.y < 0 ? 0 : size.height, k = P.findIndex((p, i) => i > 0 && (q.y < 0 ? p.y < 0 : p.y > size.height)), a = P[k - 1], b = P[k];
            q = { x: a.x + ((b.x - a.x) * (edge - a.y)) / (b.y - a.y || 1), y: edge }; y = edge ? edge - 14 : 14;
          }
          ctx.font = `${size1}px -apple-system, "Segoe UI", sans-serif`; const w = ctx.measureText(s.text).width, o = tableBox(); let x = q.x + 8;
          // each stretch of its own legs at the name's height: the name goes right of them all, or left of them where the Nexus table stands
          const spans = P.slice(1).map((b, i) => { const a = P[i], lo = Math.max(Math.min(a.y, b.y), y - 10), hi = Math.min(Math.max(a.y, b.y), y + 10); if (lo > hi) return null; const at = (v) => a.x + ((b.x - a.x) * (v - a.y)) / (b.y - a.y), e = a.y === b.y ? [a.x, b.x] : [at(lo), at(hi)]; return [Math.min(...e), Math.max(...e)]; }).filter(Boolean);
          for (const [, r] of spans) x = Math.max(x, r + 8);
          if (S.meets({ x, y: y - 8, w, h: 16 }, o)) {
            x = Math.min(x, o.left - w - 8);
            for (const [l, r] of spans.sort((a, b) => b[0] - a[0])) if (x < r + 8 && x + w > l - 8) x = l - w - 8;
          }
          text(ctx, s.text, x, y, s.textColor || s.color, size1, "left", "middle"); nameAt.set(d, { x, y, w });
        } else if (s.text && d !== draft) { const q = P[P.length - 1]; text(ctx, s.text, q.x + 6, q.y, s.textColor || s.color, s.fontSize || 12, "left", "middle"); } // a named leg says its name at its end
      } else if (d.tool === "rect") {
        const a = P[0], b = P[1] || hover || a, x1 = Math.min(a.x, b.x), x2 = s.extendRight ? size.width : Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
        ctx.fillStyle = s.fill; ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
        // its name stays whole at the view's edge, in the middle of what is seen of the box, and beside the Nexus table, never under it
        const q = spots.get(d) || boxName(ctx, d, P, size);
        // a level line is open where a name stands: it ran through the words (24 Dec 2026, his FVG)
        const on = (y) => names.filter((n) => n.top - 1 < y && n.bottom + 1 > y && n.right > x1 && n.left < x2).sort((m, n) => m.left - n.left);
        const open = (y, color, width, dash) => { let from = x1; const leg = (to) => { if (to > from) line(ctx, { x: from, y }, { x: to, y }, color, width, dash); }; for (const n of on(y)) { leg(Math.min(x2, n.left - 4)); from = Math.max(from, n.right + 4); } leg(x2); };
        if (s.border && !/,\s*0\)$/.test(s.border)) {
          ctx.strokeStyle = s.border; ctx.lineWidth = s.width; ctx.setLineDash(dashOf(s.dash));
          if (!on(y1).length && !on(y2).length) ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
          else { for (const y of [y1, y2]) open(y, s.border, s.width, s.dash); for (const x of [x1, x2]) line(ctx, { x, y: y1 }, { x, y: y2 }, s.border, s.width, s.dash); }
          ctx.setLineDash([]);
        }
        if (s.middle && s.middle.show) open((y1 + y2) / 2, s.middle.color, 1, s.middle.dash);
        if (q) text(ctx, s.text, q.x, q.y, s.textColor, s.fontSize, "right", "middle", s.bold);
      } else if (d.tool === "fib") {
        const a = P[0], b = P[1] || hover || a, pa = d.points[0].p, pb = d.points[1] ? d.points[1].p : ser().coordinateToPrice(b.y);
        if (s.trend) line(ctx, a, b, s.trend.color, s.trend.width, s.trend.dash);
        const x1 = Math.min(a.x, b.x), x2 = s.extendRight ? size.width : Math.max(a.x, b.x);
        for (const L of s.levels) {
          const price = pb + (pa - pb) * L.coeff, y = ser().priceToCoordinate(price); if (y == null) continue;
          line(ctx, { x: x1, y }, { x: x2, y }, L.color, s.width, 0);
          const label = (s.showCoeffs ? String(L.coeff) : "") + (s.showPrices ? ` (${fmt(price)})` : "");
          // the level number on the left of the fib, next to its line (the trader, 2026-10-03)
          if (label) text(ctx, label, x1 - 4, y, L.color, s.fontSize, "right", "middle");
        }
      } else if (d.tool === "measure") {
        const a = P[0], b = P[1] || hover || a, up = b.y <= a.y, col = up ? "#2962FF" : "#f7525f";
        const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y), mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        ctx.fillStyle = up ? s.up : s.down; ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
        line(ctx, { x: mx, y: a.y }, { x: mx, y: b.y }, col, 1, 0); line(ctx, { x: a.x, y: my }, { x: b.x, y: my }, col, 1, 0);
        const head = (x, y, dx, dy) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - dx * 7 - dy * 4, y - dy * 7 - dx * 4); ctx.lineTo(x - dx * 7 + dy * 4, y - dy * 7 + dx * 4); ctx.closePath(); ctx.fill(); };
        if (Math.abs(b.y - a.y) > 10) head(mx, b.y, 0, b.y > a.y ? 1 : -1);
        if (Math.abs(b.x - a.x) > 10) head(b.x, my, b.x > a.x ? 1 : -1, 0);
        const m = measure(d, ser().coordinateToPrice(b.y));
        if (m) {
          const fs = s.fontSize || 12; ctx.font = `${fs}px -apple-system, "Segoe UI", sans-serif`;
          const w = Math.max(...m.lines.map((t) => ctx.measureText(t).width)) + 16, h = m.lines.length * (fs + 4) + 8;
          const q = S.rulerLabel({ x1, x2, y1, y2 }, w, h, up, size, tableBox());
          if (q) {
            ctx.fillStyle = col; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(q.x, q.y, w, h, 3); else ctx.rect(q.x, q.y, w, h); ctx.fill();
            m.lines.forEach((t, k) => text(ctx, t, q.x + w / 2, q.y + 4 + fs / 2 + 2 + k * (fs + 4), s.textColor, fs, "center"));
          }
        }
      } else if (d.tool === "long" || d.tool === "short") {
        const e = d.points[0], st = d.points[1], tg = d.points[2], up = d.tool === "long" ? 1 : -1;
        // the trade first (positionLook): the zones reach as far as the trade went when it outlasted the drawn width
        const L = positionLook(d);
        const xa = P[0].x, xb = xAt(L.end), ye = P[0].y, ys = ser().priceToCoordinate(st.p), yt = ser().priceToCoordinate(tg.p);
        // the zones, TradingView's colors (rgba 0.22)
        ctx.fillStyle = s.profit; ctx.fillRect(xa, Math.min(ye, yt), xb - xa, Math.abs(yt - ye));
        ctx.fillStyle = s.stop; ctx.fillRect(xa, Math.min(ye, ys), xb - xa, Math.abs(ys - ye));
        // The trade as price moved after the entry (positionLook): ONE block from the entry to where the price stands, or to the
        // stop or the target once touched, in the colour of the zone it is in, and a dashed line with an arrow from the entry to
        // that point, like TradingView (the trader, 2026-10-05: it was filled candle by candle, in steps). The block's colour is
        // TradingView's (its position tool, read through the MCP on 2026-10-31): the zone's colour with its transparency cubed.
        // At least one candle wide (2026-10-31: a short filled and won inside one 15m candle drew a block of a few pixels and the
        // trader saw no green): TradingView draws nothing then, the minutes say the trade was there.
        if (L.fill) {
          const x1 = xAt(L.fill.t1), x2 = xAt(L.fill.t2), y2 = ser().priceToCoordinate(L.fill.p2);
          if (x1 != null && x2 != null && y2 != null) {
            const w = Math.max(x2 - x1, chart.timeScale().options().barSpacing, 1), a = x2 - x1 >= w ? x1 : (x1 + x2) / 2 - w / 2;
            ctx.fillStyle = L.fill.color;
            ctx.fillRect(a, Math.min(ye, y2), w, Math.abs(y2 - ye));
            line(ctx, { x: x1, y: ye }, { x: x2, y: y2 }, "#787B86", 1, 2);
            if (Math.hypot(x2 - x1, y2 - ye) > 8) { // the arrow head at the end, as TradingView's
              const k = Math.atan2(y2 - ye, x2 - x1);
              ctx.strokeStyle = "#787B86"; ctx.lineWidth = 1; ctx.beginPath();
              ctx.moveTo(x2 - 6 * Math.cos(k - 0.5), y2 - 6 * Math.sin(k - 0.5)); ctx.lineTo(x2, y2); ctx.lineTo(x2 - 6 * Math.cos(k + 0.5), y2 - 6 * Math.sin(k + 0.5)); ctx.stroke();
            }
          }
        }
        line(ctx, { x: xa, y: ye }, { x: xb, y: ye }, "#787B86", 1, 0);
        // the stats, only when the tool is hovered or selected (TradingView's alwaysShowStats off); in R only
        if (sel || d === hoverD) {
          // rr: the risk to reward box, as TradingView's middle label (2026-10-31, the trader: "i just need the risk to reward ...
          // it's for me to see how the position size ... should consider not to block my view"): the ratio only, a white border,
          // beside the entry line in the target zone, only while the position is hovered or selected (so while it is dragged)
          const colour = { target: "#22ab94", stop: "#f7525f", state: "rgba(120,123,134,0.85)", rr: "#22ab94" };
          for (const lb of L.labels) {
            ctx.font = `${s.fontSize || 12}px -apple-system, "Segoe UI", sans-serif`;
            const w = ctx.measureText(lb.text).width + 16, h = 24, x0 = (xa + xb) / 2 - w / 2, top = tableBox(), x = S.meets({ x: x0, y: lb.y - h / 2, w, h }, top) ? top.left - w - 6 : x0;
            ctx.fillStyle = colour[lb.kind]; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, lb.y - h / 2, w, h, lb.kind === "rr" ? 4 : 3); else ctx.rect(x, lb.y - h / 2, w, h); ctx.fill();
            if (lb.kind === "rr") { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1; ctx.stroke(); }
            text(ctx, lb.text, x + w / 2, lb.y, s.textColor, s.fontSize || 12, "center");
          }
        }
      }
      if (d.tool === "select" && (sel || d === hoverD)) { const b = spanOf(d); if (b) for (const q of handlesOf(d)) if (q.y > b.y2) line(ctx, { x: q.x, y: b.y2 }, q, "#2962FF", 1, 0); } // the handle under the table hangs on its side
      if (sel || (hoverD && d.id === hoverD.id)) for (const q of handlesOf(d)) handle(ctx, q); // like TradingView: the anchor points show on hover too
      ctx.restore();
    }
    // What a position shows besides its two zones, worked out once for the drawing and for the tests:
    //   end     the right edge of the zones: the drawn width, or where the trade stands or ended when that is later (a trade
    //           has no time exit, so the drawn width never ends it)
    //   fill    { t1, t2, p1, p2, win }: the block of the trade so far, from the entry (candle and price) to where the price stands
    //           or ended; null until a candle touches the entry line (a rules setup: until a candle after its entry moment)
    //   labels  [{ kind, text, y }]: the target and the stop, each inside its zone at the far edge; the risk to reward ("Risk/
    //           reward ratio: 1.50", kind "rr", 2026-10-31, as TradingView's middle label) always, beside the entry line in the
    //           target zone; the state ("Open +0.42R", "Closed -1.00R") only once the trade is in, beside the entry line in the
    //           zone the trade is in (past the ratio when that is the target zone). Nothing is ever written on the entry line, and
    //           a position not yet entered shows no state: the missing block shows it (2026-10-05).
    // TradingView's block over a zone: the zone's colour, its transparency cubed (0.22 gives 0.53)
    const deeper = (c) => { const a = alphaOf(c); return /rgba\(/.test(c) ? c.replace(/,\s*[\d.]+\)$/, `, ${+(1 - Math.pow(1 - a, 3)).toFixed(3)})`) : c; };
    function positionLook(d) {
      const e = d.points[0], st = d.points[1], tg = d.points[2], up = d.tool === "long" ? 1 : -1;
      // the width: his once he set it (own: the right edge dragged), never held by the stop or the target (the trader, 23 Dec
      // 2026: "it should be fluid"). Until then the box reaches as far as the trade went
      const tEnd = d.points[3] ? d.points[3].t : e.t + 25 * nc.tfMs(), own = !!(d.points[3] && d.points[3].own);
      const ye = ser().priceToCoordinate(e.p), ys = ser().priceToCoordinate(st.p), yt = ser().priceToCoordinate(tg.p);
      const { path, exit, entered, blind, gap, guess, noMinutes } = tradePath(d, e, st, tg, up);
      const risk = Math.abs(e.p - st.p), rr = Math.abs(tg.p - e.p) / risk, pct = (p) => ((Math.abs(p - e.p) / e.p) * 100).toFixed(2);
      const labels = [
        { kind: "target", text: `Target: ${fmt(Math.abs(tg.p - e.p))} (${pct(tg.p)}%) ${rr.toFixed(2)}R`, y: yt - up * 16 },
        { kind: "stop", text: `Stop: ${fmt(Math.abs(st.p - e.p))} (${pct(st.p)}%) 1R`, y: ys + up * 16 },
      ];
      const now = Date.now(), still = nc.moment && nc.moment() != null && nc.moment() <= e.t, unsure = still ? "" : guess ? "Reading the candles" : noMinutes ? "Not known: no 1m candles there" : blind != null && ((nc.moment && nc.moment() != null) || now - blind > 15 * 60000) ? `Not known: no 1m candles from ${ui.when ? ui.when(blind) : berlin(blind)}` : "";
      let fill = null;
      labels.push({ kind: "rr", text: `Risk/reward ratio: ${rr.toFixed(2)}`, y: ye + Math.sign(yt - ye) * 16 });
      if (entered != null && path.length) {
        const last = path[path.length - 1], pl = (up * (last.p - e.p)) / risk, win = pl >= 0;
        // the block to the trade's end, or to where price stood at the edge he set himself. The state says the whole trade
        const shown = own ? path.filter((x) => x.t <= tEnd).pop() : last, up2 = shown && up * (shown.p - e.p) >= 0;
        if (shown) fill = { t1: entered, t2: shown.t, p1: e.p, p2: shown.p, win: up2, color: deeper(up2 ? d.style.profit : d.style.stop) };
        if (!guess && !unsure) labels.push({ kind: "state", text: `${exit ? "Closed" : "Open"} ${win ? "+" : ""}${pl.toFixed(2)}R${gap != null ? `, no candles from ${ui.when ? ui.when(gap) : berlin(gap)}` : ""}`, y: ye + Math.sign((win ? yt : ys) - ye) * (win ? 44 : 16) });
      }
      // no result is made up: the minutes are on their way, or the desk has none from there
      if (unsure) labels.push({ kind: "state", text: unsure, y: ye + Math.sign(ys - ye) * 16 });
      // a flat position: its labels stand one after the other, away from the entry line, and never on each other (23 Dec 2026)
      for (const [kind, y0] of [["target", yt], ["stop", ys]]) {
        const lb = labels.find((x) => x.kind === kind), side = Math.sign(y0 - ye) || (kind === "target" ? -up : up), inner = labels.filter((x) => x !== lb && x.kind !== "target" && x.kind !== "stop" && Math.sign(x.y - ye) === side).map((x) => Math.abs(x.y - ye));
        if (inner.length) lb.y = ye + side * Math.max(Math.abs(lb.y - ye), Math.max(...inner) + 28);
      }
      return { end: Math.max(tEnd, fill ? fill.t2 : 0), fill, labels };
    }
    // a position's right handle sits on the edge he sees: where the zones are painted to, never the drawn width in the middle of
    // the box (the trader, 22 Dec 2026). It moves on with the trade, live and in a replay
    function handlesOf(d) {
      if (d.tool === "long" || d.tool === "short") {
        const xa = xAt(d.points[0].t), xb = xAt(positionLook(d).end);
        return [{ x: xa, y: ser().priceToCoordinate(d.points[0].p), i: 0 }, { x: xa, y: ser().priceToCoordinate(d.points[1].p), i: 1 }, { x: xa, y: ser().priceToCoordinate(d.points[2].p), i: 2 }, { x: xb, y: ser().priceToCoordinate(d.points[0].p), i: 3 }];
      }
      if (S.STROKES.includes(d.tool) || d.tool === "text") return []; // moved whole
      if (d.tool === "select") { const q = d.points.length > 1 ? spanOf(d) : null; return q ? [{ x: q.x1, y: sideY(q.x1, q), i: 0 }, { x: q.x2, y: sideY(q.x2, q), i: 1 }] : []; }
      const P = pixelsOf(d).map((q, i) => Object.assign(q, { i }));
      return d.tool === "note" ? P.slice(0, 1) : P;
    }

    // the room the positions, the letters of selected candles and the ways (A, B) take: the Nexus names are drawn first and stand clear
    // of it. A way is a row of small boxes along its legs, for the names of the levels only (`way`)
    const legBoxes = (d) => {
      const P = pixelsOf(d), out = [];
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i]; if ([a.x, a.y, b.x, b.y].some((v) => v == null || !Number.isFinite(v))) continue;
        const n = Math.min(80, Math.ceil(Math.abs(b.y - a.y) / 8) || 1);
        for (let k = 0; k < n; k++) { const y = (m) => a.y + ((b.y - a.y) * m) / n, x = (m) => a.x + ((b.x - a.x) * m) / n; out.push({ x1: x(k) - 2, x2: x(k + 1) + 2, y1: Math.min(y(k), y(k + 1)) - 2, y2: Math.max(y(k), y(k + 1)) + 2, way: true }); }
      }
      return out;
    };
    nc.taken = () => inPane("main", () => onPane().filter((d) => shownNow(d) && paneOf(d) === "main").flatMap((d) => {
      if (d.way) return legBoxes(d);
      if (isPosition(d) && d.points.length > 2) {
        const x1 = xAt(d.points[0].t), x2 = xAt(positionLook(d).end), ys = d.points.slice(0, 3).map((p) => ser().priceToCoordinate(p.p));
        return [x1, x2, ...ys].some((v) => v == null) ? null : { x1, x2, y1: Math.min(...ys), y2: Math.max(...ys) };
      }
      const c = d.tool === "select" && d.points.length > 1 ? formOf(d).chip : null;
      return c ? { x1: c.x, x2: c.x + c.w, y1: c.y, y2: c.y + c.h } : null;
    }).filter(Boolean));
    // where a box writes its name: its right end and its middle line. Kept beside the drawing, never on it: a drawing is saved whole
    const nameAt = new WeakMap();
    let names = [], spots = new Map(); // where words stand in this painting: the Nexus names under the drawings, then the boxes' own
    // every box's name has its spot before the first line is drawn, so no box's line runs through another one's name
    function boxName(ctx, d, P, size) {
      const s = d.style, a = P[0], b = P[1] || a; if (!s.text || [a, b].some((q) => !q || q.x == null || q.y == null)) return null;
      const x1 = Math.min(a.x, b.x), x2 = s.extendRight ? size.width : Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
      return x1 < size.width && x2 > 0 && y1 < size.height && y2 > 0 ? nameSpot(ctx, d, x1, x2, y1, y2, size) : null;
    }
    function nameSpot(ctx, d, x1, x2, y1, y2, size) {
      const s = d.style, o = tableBox(); let x = Math.min(x2, size.width) - 6, y = (Math.max(0, y1) + Math.min(size.height, y2)) / 2;
      ctx.save(); ctx.font = `${s.bold ? "600 " : ""}${s.fontSize}px sans-serif`; const w = ctx.measureText(s.text).width * 1.1; ctx.restore();
      const h = s.fontSize * 1.4, lies = (b) => S.meets({ x: x - w, y: y - h / 2, w, h }, b);
      if (lies(o) && o.left - 8 - w > x1) x = o.left - 8;
      // two boxes at one height: the later name goes to the left of the ones that stand there (24 Dec 2026: "things should not collide")
      for (const b of names.slice().sort((a, c) => c.left - a.left)) if (lies(b) && b.left - 10 - w > x1) x = b.left - 10;
      for (const b of names.slice().sort((a, c) => a.top - c.top)) if (lies(b)) y = b.bottom + h / 2 + 1; // no room beside it: under it
      names.push({ left: x - w, right: x, top: y - h / 2, bottom: y + h / 2 });
      const at = { x, y, w }; nameAt.set(d, at); return at;
    }
    // a level's name: on its first leg, before price took it, where no candle stands past it. It stays in sight when the leg began
    // left of the view, stands after the legend's words, and is left out where the leg in sight is too short for it
    function alongName(ctx, d, P, size) {
      const s = d.style, f = s.fontSize || 12, y = P[0].y + (s.along === "below" ? 10 : -10), end = Math.min(P[1].x, size.width); let x = Math.max(P[0].x, 0) + 8;
      nameAt.delete(d); if (y < 6 || y > size.height - 6) return;
      ctx.font = `${f}px -apple-system, "Segoe UI", sans-serif`; const w = ctx.measureText(s.text).width, row = $("cvLegend");
      if (row && row.offsetWidth) { // clear of each line of the legend's words, not of the empty room beside a short one
        const o = el.getBoundingClientRect();
        for (const line1 of row.children) { const g = line1.getBoundingClientRect(); if (g.width && S.meets({ x, y: y - f * 0.7, w, h: f * 1.4 }, { left: g.left - o.left, right: g.right - o.left, top: g.top - o.top, bottom: g.bottom - o.top })) x = g.right - o.left + 8; }
      }
      if (x + w + 8 > end) return;
      text(ctx, s.text, x, y, s.textColor || s.color, f, "left", "middle"); nameAt.set(d, { x, y, w });
    }
    // a run's handle: in the middle of its side, or just under the Nexus table where that lies over it
    function sideY(x, q) { const mid = (q.y1 + q.y2) / 2, o = tableBox(); return o && x > o.left - 6 && x < o.right + 6 && mid > o.top - 6 && mid < o.bottom + 6 ? o.bottom + 10 : mid; }

    // ---- hit testing
    const distSeg = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, u = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0; return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy); };
    // the axes are the chart's, on top of every drawing (the trader, 2026-10-11: "the axe that enable me to adjust the height of
    // the chart, has to be top layer"): over the price scale or the time scale nothing is hit, so the axis drags as always
    const onAxis = (at) => { try { const ts = chart.timeScale(), h = chart.chartElement().getBoundingClientRect().height; return at.x >= ts.width() || at.y >= h - ts.height(); } catch (e) { return false; } };
    function dotCursor(d, i) {
      if (d.tool === "long" || d.tool === "short") return ["move", "ns-resize", "ns-resize", "ew-resize"][i];
      if (d.tool === "select") return "ew-resize";
      if ((d.tool === "rect" || d.tool === "ellipse") && d.points.length >= 2) { // the corner in hand against the one across from it
        const me = inPane(paneOf(d), () => pixelsOf(d)[i]), other = inPane(paneOf(d), () => pixelsOf(d)[1 - i]);
        return (me.x - other.x) * (me.y - other.y) >= 0 ? "nwse-resize" : "nesw-resize";
      }
      return "move";
    }
    function hit(at) {
      if (onAxis(at)) return null;
      const where = paneAt(at);
      return inPane(where, () => { const p = into(at, where), top = hitIn(p, where); return top && top.handle === undefined ? { d: markUnder(p, where, top.d) || top.d } : top; });
    }
    // a small mark (a text, a number, a note) under a bigger drawing made later, a zone over it: the mark is what he points at
    function markUnder(p, where, top) {
      const small = (d) => S.has(d.tool) && formOf(d).small; if (small(top)) return null;
      const order = painted(); for (let k = order.length - 1; k >= 0; k--) { const d = order[k]; if (d !== top && shownNow(d) && paneOf(d) === where && small(d) && S.hit(formOf(d), p, 0)) return d; }
      return null;
    }
    function hitIn(p, where) {
      const order = painted();
      for (let k = order.length - 1; k >= 0; k--) { // the topmost first
        const d = order[k]; if (!shownNow(d) || paneOf(d) !== where) continue;
        const H = handlesOf(d);
        let dot = null, near = HIT_PX + 2.001; for (const q of H) { const far = Math.hypot(q.x - p.x, q.y - p.y); if (far < near) { near = far; dot = q; } } // the nearest: on a thin box two are in reach
        if (dot) return { d, handle: dot.i };
        if (S.has(d.tool)) { if (S.hit(formOf(d), p, HIT_PX)) return { d }; continue; }
        const P = d.points.map(px), w = el.clientWidth;
        if (d.tool === "horzray" && p.x >= P[0].x - HIT_PX && Math.abs(p.y - P[0].y) <= HIT_PX) return { d };
        if (d.tool === "path") for (let i = 1; i < P.length; i++) if (distSeg(p, P[i - 1], P[i]) <= HIT_PX) return { d };
        // a fib is grabbed by its lines only (the levels and the trend line): the space between them stays free for the chart
        if (d.tool === "fib") {
          const pa = d.points[0].p, pb = d.points[1].p, x1 = Math.min(P[0].x, P[1].x), x2 = d.style.extendRight ? w : Math.max(P[0].x, P[1].x);
          if (p.x >= x1 - HIT_PX && p.x <= x2 + HIT_PX) for (const L of d.style.levels) { const y = ser().priceToCoordinate(pb + (pa - pb) * L.coeff); if (y != null && Math.abs(p.y - y) <= HIT_PX) return { d }; }
          if (d.style.trend && distSeg(p, P[0], P[1]) <= HIT_PX) return { d };
          continue;
        }
        if (d.tool === "rect") {
          const x1 = Math.min(P[0].x, P[1].x), x2 = d.style.extendRight ? w : Math.max(P[0].x, P[1].x), y1 = Math.min(P[0].y, P[1].y), y2 = Math.max(P[0].y, P[1].y);
          if (p.x >= x1 - HIT_PX && p.x <= x2 + HIT_PX && p.y >= y1 - HIT_PX && p.y <= y2 + HIT_PX) return { d };
        }
        if (d.tool === "measure") {
          const x1 = Math.min(P[0].x, P[1].x), x2 = Math.max(P[0].x, P[1].x), y1 = Math.min(P[0].y, P[1].y), y2 = Math.max(P[0].y, P[1].y);
          if (p.x >= x1 - HIT_PX && p.x <= x2 + HIT_PX && p.y >= y1 - HIT_PX && p.y <= y2 + HIT_PX) return { d };
        }
        if (d.tool === "long" || d.tool === "short") {
          const xa = H[0].x, xb = H[3].x, ys = [H[0].y, H[1].y, H[2].y];
          if (Math.abs(p.x - xb) <= HIT_PX && p.y >= Math.min(...ys) && p.y <= Math.max(...ys)) return { d, handle: 3 }; // the right edge resizes
          if (p.x >= xa && p.x <= xb && p.y >= Math.min(...ys) && p.y <= Math.max(...ys)) return { d };
        }
      }
      return null;
    }

    // ---- a position's trade, as price moved after its entry (2026-10-04, the trader: "the fill when price touches the entry line,
    // even with a wick, precise no matter the timeframe"). Worked out on 1m candles (5m where 1m has none), fetched once per
    // position: the trade opens on the first minute that trades through the entry price, wick included, at or after the entry's
    // time, and ends on the first minute that touches the stop or the target (both in one minute: the stop). Then it is drawn on
    // the chart's own candles. Never past the chart's moment (a replay shows nothing after it). Until the minutes arrive, the
    // chart's candles after the entry's candle stand in.
    const minutes = new Map(); // key -> { bars, holes, bms }, or "loading", or "none"
    let minutesVer = 0; // grows when minutes arrive: the worked-out trades below are stale then
    // the trader: "the green/red color background of the tool is not being drawn live on the live trades": the minutes were
    // asked once and kept for good, so on a trade still running the block stopped where the first answer ended. A window that
    // reaches the present is asked again every 20 seconds (the last answer stays until the new one is in).
    // 2026-10-31, the trader: "the position tool did not draw green background": the minutes were read while the history was
    // still catching up, the missing ones were taken for a quiet market (no fill), and that first answer was kept for good. The
    // answer now carries the minutes the server has no candle for (holes): the trade is never played past them, and an answer
    // with holes is asked again every 20 seconds, as a window that reaches the present is. An answer of holes only is an answer
    // too (never "none", which lets the chart's own candles stand in as a guess). A timer asks again when nothing repaints.
    const fetchedAt = new Map(), refreshing = new Set();
    // One window of candles, [from, to] by their opens: { bars, holes, bms }, "loading", or "none" when the desk has none there
    // and knows of none missing. Never more than the 5000 candles the desk gives at once. Minutes fall back to 5m candles
    function windowOf(tf, from, to) {
      const coin = nc.coin, key = `${coin}|${tf}|${from}|${to}`, got = minutes.get(key);
      if (typeof CandleClient === "undefined") return "none";
      const ask = (x) => CandleClient.get(coin, x, x === tf ? from : from + CandleClient.TF_MS[tf] - CandleClient.TF_MS[x], to, false).then((r) => ({ bars: r.bars, holes: r.holes || [], bms: CandleClient.TF_MS[x] }), () => ({ bars: [], holes: [[from - (from % 60000), to]], bms: CandleClient.TF_MS[tf] }));
      const fetch = () => ask(tf).then((r) => (r.bars.length || tf !== "1m" ? r : ask("5m").then((r5) => (r5.bars.length || !r.holes.length ? r5 : r)))).then((r) => { refreshing.delete(key); fetchedAt.set(key, Date.now()); const told = r.bars.length || r.holes.length; if (told || typeof minutes.get(key) !== "object") minutes.set(key, told ? r : "none"); minutesVer++; if (coin === nc.coin) redraw(); if (r.holes.length) setTimeout(() => { if (minutes.get(key) === r) { minutesVer++; if (coin === nc.coin) redraw(); } }, 20500); });
      if (got !== undefined) {
        const at = fetchedAt.get(key) || 0, unsure = got === "none" || (typeof got === "object" && got.holes.length > 0);
        if (got !== "loading" && (to > at - 60000 || unsure) && Date.now() - at > 20000 && !refreshing.has(key)) { refreshing.add(key); fetch(); }
        return got;
      }
      minutes.set(key, "loading");
      fetch();
      if (minutes.size > 400) minutes.delete(minutes.keys().next().value);
      return "loading";
    }
    // a trade still running at the chart's present: its last point is the chart's live price (the minutes end at the last closed
    // one), and a price at the stop or the target ends it there, as the server settles it
    function liveTail(best, d, e, st, tg, up, limit) {
      const tail = nc.bars.length ? nc.bars[nc.bars.length - 1] : null, now = Date.now();
      if (!best || best.exit || best.entered == null || !tail || limit < now - 2 * 60000) return best;
      const lastT = best.path.length ? best.path[best.path.length - 1].t : best.entered;
      if (tail.time + nc.tfMs() < lastT) return best; // the minutes run past the chart's last candle: they are the truth
      const p = tail.close, hit = up * (p - st.p) <= 0 ? st.p : up * (p - tg.p) >= 0 ? tg.p : null;
      const path = best.path.filter((x) => x.t <= tail.time).concat([{ slot: tail.time, t: Math.min(now, tail.time + nc.tfMs()), p: hit != null ? hit : p }]);
      return { path, exit: hit != null ? path[path.length - 1] : null, entered: best.entered, gap: best.gap };
    }
    // The trade on a list of minutes, up to the limit (the chart's moment), played by the one player the review's badge and the
    // server use (engine/position-play.js, 2026-10-31: this drawing had its own copy, without the jump over the entry and
    // without the holes): one point per chart candle, the last close inside it at that minute's own close (exact to the
    // minute on any timeframe, as the position's own edges). The block follows the candles he sees (the trader, 23 Dec 2026: "make
    // sure position drawing is always accurate with candles"): missing minutes with candles after them (the exchange stood
    // still) do not end it, the state names the gap (gap: its first minute). blind: the first missing minute with no candle
    // after it up to the limit, nothing is drawn past it. The records stay strict: they leave a trade with a gap out.
    function playMinutes(fine, d, e, st, tg, up, limit) {
      let k = fine.bars.length; while (k && fine.bars[k - 1].time + fine.bms > limit) k--;
      const seen = k ? fine.bars[k - 1].time : -Infinity; // the last candle known at the limit
      const w = NexusPositionPlay.walk(fine.bars, { side: up, entryTime: e.t, entry: e.p, stop: st.p, target: tg.p, market: !!d.market }, fine.holes.filter((h) => h[1] > seen), { limit, bms: fine.bms, slotOf: (t) => { const s = nc.barAt(t); return s ? s.time : t; } });
      const last = w.path.length ? w.path[w.path.length - 1].t : -Infinity, gaps = fine.holes.filter((h) => h[1] <= seen && h[1] >= e.t && h[0] < last).map((h) => Math.max(h[0], e.t));
      return { path: w.path, exit: w.exit ? w.path[w.path.length - 1] : null, entered: w.entered, blind: w.blind, gap: gaps.length ? Math.min(...gaps) : null };
    }
    // A trade runs until its stop or its target is touched (the trader's rule: no time exit), so the drawn width never ends
    // it (2026-10-05: a narrow position said "Open +0.36R" under the badge "Stop hit -1R"). Its minutes come a day first, then
    // in windows the desk gives at once (23 Dec 2026: 4 days were asked at once, the desk refused, and a result was shown all
    // the same), until the trade ends or reaches now. After three windows the hours say which of them matter: one whose hours
    // reach neither the entry (not in yet) nor the stop and the target (in) is passed over, so a trade of years asks a few.
    // The last two are always read. Worked out once per position, moment and candles (it is asked for on every repaint).
    const DAY = 86400000, MIN = 60000, PIECE = 4000, played = new Map();
    function tradePath(d, e, st, tg, up) {
      const m = nc.moment ? nc.moment() : null, limit = m == null ? Infinity : m, tail = nc.bars.length ? nc.bars[nc.bars.length - 1] : null;
      const key = [nc.coin, nc.tf, d.tool, d.market ? 1 : 0, e.t, e.p, st.p, tg.p, limit, minutesVer, nc.bars.length, tail && tail.time, tail && tail.close].join("|"), had = played.get(key);
      if (had) return had;
      const keep = (r) => { if (played.size > 60) played.delete(played.keys().next().value); played.set(key, r); return r; };
      const end = Math.min(limit, Date.now()), near = Math.ceil((e.t + DAY) / MIN) * MIN, first = windowOf("1m", e.t - MIN, near - MIN), waiting = first === "loading";
      if (typeof first === "object") {
        const all = { bars: first.bars.slice(), holes: first.holes.slice(), bms: first.bms };
        let best = playMinutes(all, d, e, st, tg, up, limit);
        const done = () => !!best.exit, reading = () => keep({ ...best, guess: true }), again = () => { best = playMinutes(all, d, e, st, tg, up, limit); return done(); };
        const take = (w) => { const z = all.bars.length ? all.bars[all.bars.length - 1].time : -Infinity; for (const b of w.bars) if (b.time > z) all.bars.push(b); for (const h of w.holes) all.holes.push(h); };
        if (best.exit || near >= end) return keep(best.blind != null ? best : liveTail(best, d, e, st, tg, up, limit));
        const HOUR = 60 * MIN, SPAN = PIECE * HOUR;
        // may the trade begin or end in [a, b]? By the hours of it, each with the close before it. Hours not there: read it
        const matters = (a, b) => {
          const levels = best.entered == null ? [e.p] : [st.p, tg.p]; let was = null, any = false;
          for (let s = Math.floor((a - HOUR) / SPAN) * SPAN; s <= b; s += SPAN) {
            const w = windowOf("1h", s, s + SPAN - HOUR); if (w === "loading") return w;
            if (typeof w !== "object") return true;
            for (const c of w.bars) {
              if (c.time > b) break;
              if (c.time + HOUR > a) { any = true; const lo = Math.min(c.low, was == null ? c.low : was), hi = Math.max(c.high, was == null ? c.high : was); if (levels.some((p) => lo <= p && p <= hi)) return true; }
              was = c.close;
            }
          }
          return !any;
        };
        for (let t = near; t < end; t += PIECE * MIN) {
          if (t >= near + 3 * PIECE * MIN && t + 2 * PIECE * MIN < end) { const m = matters(t, t + PIECE * MIN); if (m === "loading") return reading(); if (!m) continue; }
          const w = windowOf("1m", t, t + (PIECE - 1) * MIN); if (w === "loading") return reading();
          if (typeof w === "object") { take(w); if (again()) return keep(best); }
        }
        return keep(best.blind != null ? best : liveTail(best, d, e, st, tg, up, limit)); // blind: drawn up to there, never guessed past it
      }
      // The chart's own candles stand in. While the minutes are on their way this is a first guess, kept inside the drawn
      // width as it always was (a later candle that touches the entry must not open a trade its own minutes would not).
      const path = [], tEnd = d.points[3] ? d.points[3].t : e.t + 25 * nc.tfMs();
      let exit = null, entered = null;
      for (const b of nc.bars) {
        if (b.time <= e.t || (waiting && b.time > tEnd)) continue;
        if (!entered) { if (d.market || (b.low <= e.p && e.p <= b.high)) entered = b.time; else continue; }
        const hitStop = up === 1 ? b.low <= st.p : b.high >= st.p, hitTarget = up === 1 ? b.high >= tg.p : b.low <= tg.p;
        if (hitStop || hitTarget) { exit = { t: b.time, p: hitStop ? st.p : tg.p }; path.push(exit); break; } // one candle touching both counts the stop
        path.push({ t: b.time, p: b.close });
      }
      return keep({ path, exit, entered, guess: waiting, noMinutes: !waiting && path.length > 0 }); // guess: the minutes are still on their way, the answer may change. noMinutes: the desk has none, so no result is said
    }

    // ---- creating, selecting, dragging
    // the average true range of the 14 candles up to t on the chart's timeframe (2026-10-04, the trader: "a 1.5 R:R of 4H is way
    // bigger than 1.5 R:R of a 5min"; it was 1 % of price on every timeframe)
    function atrAt(t) {
      const b = nc.bars; if (b.length < 16) return null;
      let i = b.length - 1; while (i > 0 && b[i].time > t) i--;
      if (i < 14) return null;
      let sum = 0;
      for (let k = i - 13; k <= i; k++) sum += Math.max(b[k].high - b[k].low, Math.abs(b[k].high - b[k - 1].close), Math.abs(b[k].low - b[k - 1].close));
      return sum / 14;
    }
    function newDrawing(t, pt) {
      const d = { id: newId(t), tool: t, points: [S.has(t) ? bare(pt) : pt], style: defaultOf(t), template: null };
      if (t === "number") { const b = nc.barNear(nc.xFree(pt.t)); d.style.text = S.nextNumber(list.filter((x) => x.tool === "number").map((x) => x.style.text)); if (cur === "main" && b && pt.p < (b.high + b.low) / 2) d.style.below = true; }
      if (t === "select") d.style.text = nextLetter();
      if (["measure", "prange"].includes(t) && ofPos) d.style.of = ofPos;
      if (t === "long" || t === "short") {
        const r = atrAt(pt.t) || pt.p * 0.01, up = t === "long" ? 1 : -1; // one ATR(14) of this timeframe: a 4H position is a 4H size
        d.points = [pt, { t: pt.t, p: pt.p - up * r }, { t: pt.t, p: pt.p + up * 1.5 * r }, { t: pt.t + 25 * nc.tfMs(), p: pt.p }]; // the tool's default: 1.5 R:R
      }
      return d;
    }
    function place(t, pt, instead) {
      if (POINTS[t] !== 1 || !pt) return null;
      const before = snapshot();
      if (instead) list = list.filter((x) => x.id !== instead);
      const d = stamp(newDrawing(t, pt));
      list.push(d); selected = d; commit(before); select("cursor"); paintMenu();
      return d;
    }
    const DRAG_PX = 6; let press = null; // press: where a drawing of two points was begun, while the button is down
    const block = (on) => chart.applyOptions({ handleScroll: !on, handleScale: !on });
    // the tool goes back to the cursor after one drawing. "Keep drawing" leaves it in hand
    const rest = () => select(keep ? tool : "cursor");
    // nothing half drawn stays: a stroke, the eraser's way, a first point
    function dropHand() { if (draft || erasing || tap) block(false); draft = null; stroke = null; erasing = null; tap = null; press = null; snap = null; }
    // One finger or the pen draws. A second finger lets go of what the first began, and both move the chart
    const fingers = new Set(); let pinched = false;
    for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, (e) => fingers.delete(e.pointerId), true);
    function begin(e, at) {
      const hold = () => { try { el.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is gone */ } };
      if (tool === "erase") { block(true); erasing = { gone: new Set(), from: at }; const h = hit(at); if (h) rub(h.d, true); hold(); redraw(); return; }
      if (tool === "select") {
        const b = nc.barNear(at.x); if (!b || (!draft && !overCandles(at.x))) return; // begun beside the candles: nothing is marked
        if (draft) { mark(draft, anchor, b.time); finishDraft(); return; }
        if (e.shiftKey && selected && selected.tool === "select") { extend(selected, b.time); return; }
        selected = null; paintMenu(); anchor = b.time; draft = mark(newDrawing("select", { t: b.time, p: b.high }), anchor, anchor);
        block(true); press = { x: e.clientX, y: e.clientY }; hold(); redraw(); return;
      }
      const pane = draft ? paneOf(draft) : paneAt(at), p = into(at, pane);
      inPane(pane, () => {
        if (draft) { const q = aim(tool, 1, p, e, pixelsOf(draft)[0]); if (q && (q.t !== draft.points[0].t || q.p !== draft.points[0].p)) { draft.points.push(bare(q)); finishDraft(); } return; }
        if (POINTS[tool] === 1) { tap = { pane }; block(true); hold(); return; } // placed where it is let go
        const q = spotOf(tool, 0, p.x, p.y); if (!q) return;
        draft = newDrawing(tool, q); if (pane === "rsi") draft.pane = "rsi";
        if (S.STROKES.includes(tool)) stroke = { tf: nc.tf, last: p };
        block(true); press = { x: e.clientX, y: e.clientY }; hold();
      });
      redraw();
    }
    // the stroke's next point, two pixels on at least. A very long one is thinned as it grows
    function strokeTo(p) {
      if (Math.hypot(p.x - stroke.last.x, p.y - stroke.last.y) < 2) return;
      const q = spotOf(draft.tool, 1, p.x, p.y); if (!q) return;
      draft.points.push(q); stroke.last = p;
      if (draft.points.length > 3000) slim(draft, 1000);
    }
    const slim = (d, most) => { const at = S.thin(pixelsOf(d), most); d.points = at.map((i) => d.points[i]); };
    // the eraser takes a drawing. A locked one and what the page itself holds (a review's position) stay
    function rub(d, say) { if (d.locked || (ui.erasable && !ui.erasable(d))) { if (say && d.locked) sayLocked(d); return; } erasing.gone.add(d.id); }
    function rubAlong(a, b) {
      const pane = paneAt(b);
      inPane(pane, () => { const p = into(a, pane), q = into(b, pane); for (const d of list) if (!erasing.gone.has(d.id) && shownNow(d) && paneOf(d) === pane && S.crosses(formOf(d), p, q, 4)) rub(d); });
    }
    // Two fingers side by side move the chart, with a tool in hand or none (23 Dec 2026: they did nothing). The library zooms
    // when they part or close, this moves the chart by the way their middle goes. Up and down once the price scale is his
    let two = null;
    const middleOf = (e) => (e.touches.length === 2 ? { x: (e.touches[0].clientX + e.touches[1].clientX) / 2, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 } : null);
    for (const type of ["touchstart", "touchend", "touchcancel"]) el.addEventListener(type, (e) => { two = middleOf(e); }, { capture: true, passive: true });
    el.addEventListener("touchmove", (e) => {
      const m = middleOf(e), was = two; two = m; if (!m || !was) return;
      const ts = chart.timeScale(), r = ts.getVisibleLogicalRange(), dx = (m.x - was.x) / (ts.options().barSpacing || 1), dy = m.y - was.y;
      if (r && dx) ts.setVisibleLogicalRange({ from: r.from - dx, to: r.to - dx });
      const ps = chart.priceScale("right"), v = nc.priceAuto && !nc.priceAuto() && dy ? ps.getVisibleRange() : null, a = v ? nc.series.coordinateToPrice(0) : null, b = v ? nc.series.coordinateToPrice(dy) : null;
      if (a != null && b != null) ps.setVisibleRange({ from: v.from + a - b, to: v.to + a - b });
    }, { capture: true, passive: true });
    // the drawing in hand is let go: what a canvas tool began ends here. True when there was one
    function letUp(e) {
      const at = local(e), t = tap, from = press; press = null;
      if (erasing) {
        const gone = erasing.gone, before = snapshot(); erasing = null; block(false);
        if (gone.size) { list = list.filter((d) => !gone.has(d.id)); hoverD = null; commit(before); }
        redraw(); handsFree(); return true;
      }
      if (stroke) {
        if (stroke.tf !== nc.tf) { dropHand(); redraw(); handsFree(); return true; }
        inPane(paneOf(draft), () => { strokeTo(into(at, paneOf(draft))); slim(draft, 200); });
        stroke = null; finishDraft(); return true;
      }
      if (t) {
        tap = null; block(false);
        if (onAxis(at)) { redraw(); return true; }
        inPane(t.pane, () => {
          const p = into(at, t.pane), q = spotOf(tool, 0, p.x, p.y); if (!q) return;
          const d = newDrawing(tool, q); if (t.pane === "rsi") d.pane = "rsi";
          if (tool === "text") { write(d, true); return; }
          const before = snapshot(); list.push(stamp(d)); selected = d; commit(before); rest(); paintMenu();
        });
        redraw(); return true;
      }
      if (from && draft && draft.tool === "select") { if (Math.hypot(e.clientX - from.x, e.clientY - from.y) >= DRAG_PX) finishDraft(); return true; }
      return false;
    }
    // Shift and a click: the run reaches to that candle, from the side that is farther from it
    function extend(d, t) {
      if (d.locked) { sayLocked(d); return; }
      const before = snapshot(), a = d.points[0].t, z = lastOf(d);
      mark(d, t < a ? t : t > z ? a : z - t < t - a ? a : t, t < a ? z : t > z ? t : z - t < t - a ? t : z);
      commit(before); paintMenu(); redraw();
    }

    // ---- words on the chart: written in place, in the box and the letters they will have. Enter saves, Shift and Enter starts a
    // new line, Escape drops the change, a click elsewhere saves. They are painted as text, so nothing in them can run
    const cleanWords = (v) => String(v).replace(/\r\n?/g, "\n").replace(/[^\S\n]+$/gm, "").replace(/^\n+/, "").trimEnd().slice(0, S.TEXT_MOST);
    function write(d, fresh) {
      endWriting(true);
      const ta = document.createElement("textarea");
      ta.className = "dt-write"; ta.id = "dtWrite"; ta.maxLength = S.TEXT_MOST; ta.spellcheck = false; ta.rows = 1;
      ta.setAttribute("aria-label", "Text on the chart. Enter saves, Shift and Enter starts a new line, Escape drops the change"); ta.placeholder = "Text";
      ta.value = d.style.text || "";
      writing = { d, fresh: !!fresh, ta }; if (!fresh) { selected = d; hoverD = null; }
      ta.addEventListener("input", () => { placeWriting(); redraw(); });
      ta.addEventListener("keydown", (e) => {
        e.stopPropagation(); if (e.isComposing || e.keyCode === 229) return; // a letter being composed: Enter is the keyboard's
        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); endWriting(true); }
        else if (e.key === "Escape") { e.preventDefault(); endWriting(false); }
      });
      ta.addEventListener("blur", () => { if (writing && writing.ta === ta && document.hasFocus()) endWriting(true); });
      ui.menu.parentElement.appendChild(ta); paintMenu(); placeWriting(); ta.focus({ preventScroll: true }); ta.setSelectionRange(ta.value.length, ta.value.length); redraw();
    }
    function placeWriting() {
      const { d, ta } = writing, pane = paneOf(d), host = el.getBoundingClientRect(), wrap = ta.offsetParent ? ta.offsetParent.getBoundingClientRect() : host, size = paneSize(pane);
      inPane(pane, () => {
        const b = S.boxOf(d, pixelsOf(d), size.width, ta.value || "Text"), w = Math.min(b.w + 6, size.width - 8), x = Math.max(4, Math.min(size.width - w - 4, b.x)), y = Math.max(4, Math.min(size.height - b.h - 4, b.y));
        Object.assign(ta.style, { left: `${host.left - wrap.left + x}px`, top: `${host.top - wrap.top + topOf(pane) + y}px`, width: `${w}px`, height: `${b.h}px`, padding: `${b.py}px ${b.px}px`, font: S.fontOf(d.style), lineHeight: `${b.lh}px`, color: d.tool === "note" ? d.style.textColor : d.style.color });
      });
    }
    // the whole box stands on the chart when it is saved, a very long one too
    function fitWords(d) {
      const pane = paneOf(d), size = paneSize(pane), i = d.tool === "note" ? 1 : 0;
      inPane(pane, () => {
        const P = pixelsOf(d), b = S.boxOf(d, P, size.width), x = Math.max(4, Math.min(size.width - b.w - 4, b.x)), y = Math.max(4, Math.min(size.height - b.h - 4, b.y)); if (Math.abs(x - b.x) < 1 && Math.abs(y - b.y) < 1) return;
        const t = nc.timeFree(P[i].x + x - b.x), p = priceAt(P[i].y + y - b.y); if (t != null && p != null) d.points[i] = { t, p };
      });
    }
    function endWriting(save1) {
      if (!writing) return;
      const w = writing, words = cleanWords(w.ta.value); had = document.activeElement === w.ta; writing = null; w.ta.remove(); if (had) el.focus({ preventScroll: true }); // the keys are the chart's again
      if (w.fresh) {
        if (save1 && words) { const before = snapshot(); w.d.style.text = words; fitWords(w.d); list.push(stamp(w.d)); selected = w.d; commit(before); }
        rest();
      } else {
        const d = list.find((x) => x.id === w.d.id);
        if (save1 && d && words !== (d.style.text || "")) { if (!words) remove(d); else { const before = snapshot(); d.style.text = words; fitWords(d); stamp(d); commit(before); } }
      }
      paintMenu(); redraw(); handsFree();
    }
    const picking = () => el.classList.contains("rp-picking");
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") { if (!fingers.size) pinched = false; fingers.add(e.pointerId); if (fingers.size > 1) { pinched = true; if (press || tap || stroke || erasing) dropHand(); if (drag) { drag.d.points = drag.orig; drag = null; } block(false); redraw(); return; } }
      if (e.button !== 0) return;
      if (picking()) return; // the click that picks the replay's first candle is the replay's: it selects and draws nothing
      if (writing) { e.preventDefault(); e.stopPropagation(); endWriting(true); return; } // a click beside the words saves them, and does nothing more
      // a click on the chart takes the keys from a field of the page: Delete then removes the selected drawing instead of
      // going into the name the trader typed last (found 2026-10-06: the canvas takes no focus, so the field kept it)
      { const f = document.activeElement; if (f && f !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) && !el.contains(f)) f.blur(); }
      const at = local(e), pane = draft ? paneOf(draft) : paneAt(at), p = into(at, pane);
      if (tool !== "cursor") {
        if (!draft && onAxis(at)) return; // the axis is the chart's: a new drawing starts on the candles only
        if (S.has(tool) || tool === "erase") { e.preventDefault(); e.stopPropagation(); begin(e, at); return; }
        if (pane === "rsi" && (tool === "long" || tool === "short")) return; // a position is a thing of prices
        const pt = inPane(pane, () => pointAt(p.x, p.y, true)); if (!pt) return;
        e.preventDefault(); e.stopPropagation();
        if (!draft) {
          draft = newDrawing(tool, pt); if (pane === "rsi") draft.pane = "rsi";
          if (POINTS[tool] === 1) { const before = snapshot(); list.push(stamp(draft)); selected = draft; draft = null; commit(before); rest(); paintMenu(); }
          else { block(true); if (POINTS[tool] === 2) { press = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); } }
        } else {
          const last = draft.points[draft.points.length - 1];
          if (last.t !== pt.t || last.p !== pt.p) draft.points.push(pt); // a second click on the same point is not a point
          if (draft.points.length >= Math.min(POINTS[tool], 200)) finishDraft(); // 200 points: the most a save holds
        }
        redraw(); return;
      }
      if (e.shiftKey && selected && selected.tool === "select" && !onAxis(at) && nc.bars.length) { e.preventDefault(); e.stopPropagation(); extend(selected, nc.barNear(at.x).time); return; }
      const h = hit(at);
      selected = h ? h.d : null; paintMenu();
      if (h && h.d.tool === "select" && h.handle == null) { redraw(); return; } // its band is picked, and the chart moves under the hand as always
      if (h && h.d.locked) { e.preventDefault(); redraw(); return; } // locked: selected, never moved
      if (h) { e.preventDefault(); block(true); drag = { d: h.d, handle: h.handle, x: p.x, from: inPane(pane, () => pointAt(p.x, p.y, false)), y: p.y, orig: clone(h.d.points), before: snapshot(), spot: S.has(h.d.tool) ? inPane(pane, () => { const q = pixelsOf(h.d)[S.ONE_TIP.includes(h.d.tool) ? 0 : h.handle || 0]; return { x: q.x - p.x, y: q.y - p.y }; }) : null }; el.setPointerCapture(e.pointerId); if (h.handle == null) el.style.cursor = "grabbing"; } // held: the grab
      redraw();
    }, true);
    // a canvas drawing in hand: one of its points, or the whole of it
    function dragTo(d, p, e) {
      const i = S.ONE_TIP.includes(d.tool) ? 0 : drag.handle, dx = p.x - drag.x, dy = p.y - drag.y;
      if (d.tool === "select") { mark(d, drag.handle === 0 ? nc.barNear(p.x).time : drag.orig[0].t, drag.handle === 0 ? drag.orig[1].t - 60000 : nc.barNear(p.x).time); return; }
      d.points = clone(drag.orig);
      if (i != null) {
        const far = d.tool === "note" || d.points.length < 2 ? null : pixelsOf(d)[1 - i], q = aim(d.tool, i, { x: p.x + drag.spot.x, y: p.y + drag.spot.y }, e, far); if (!q) return;
        d.points[i] = bare(q); snap = q.snapped ? q : null;
        if (drag.handle == null && d.tool === "hline") d.points[0].t = drag.orig[0].t;
        if (d.tool === "vline") d.points[0].p = drag.orig[0].p;
        if (d.tool === "number") { const b = nc.barNear(nc.xFree(q.t)); if (cur === "main" && q.p < (b.high + b.low) / 2) d.style.below = true; else delete d.style.below; }
        return;
      }
      const P = pixelsOf(d), whole = ["trend", "arrow", "prange", "drange"].includes(d.tool), n = Math.round(dx / chart.timeScale().options().barSpacing), from = priceAt(drag.y), to = priceAt(p.y); if (from == null || to == null) return;
      d.points.forEach((q, k) => { if (d.tool === "note" && k === 0) return; q.t = whole ? barsOn(q.t, n) : dx ? nc.timeFree(P[k].x + dx) : q.t; if (dy) q.p = Math.max(+(q.p + to - from).toPrecision(10), cur === "main" ? tickAt(1e-9) : -Infinity); }); // a note's box moves, the candle it points at stays
    }
    el.addEventListener("pointermove", (e) => {
      if (writing || (pinched && e.pointerType === "touch")) return;
      if (picking()) { if (hoverD || snap) { hoverD = null; snap = null; redraw(); } return; }
      if (erasing) { const q = local(e); rubAlong(erasing.from, q); erasing.from = q; redraw(); return; }
      if (stroke) {
        if (stroke.tf !== nc.tf) { dropHand(); redraw(); handsFree(); return; }
        const more = e.getCoalescedEvents ? e.getCoalescedEvents() : [], where = paneOf(draft);
        inPane(where, () => { for (const m of more.length ? more : [e]) strokeTo(into(local(m), where)); });
        redraw(); return;
      }
      if (tool === "select" && !drag) { mouse = local(e); el.style.cursor = "crosshair"; if (draft && nc.bars.length) mark(draft, anchor, nc.barNear(mouse.x).time); redraw(); return; }
      if (tool === "erase") { el.style.cursor = "crosshair"; const h = hit(local(e)), hd = h ? h.d : null; if (hd !== hoverD) { hoverD = hd; redraw(); } return; }
      const at = local(e), pane = drag ? paneOf(drag.d) : draft ? paneOf(draft) : paneAt(at), p = into(at, pane); // a drawing in hand stays in its pane
      // the magnet shows before the first click too, like TradingView: with a tool picked (or a drawing in hand) the point jumps to
      // the open, high, low or close it would snap to, marked with a dot and a dashed price line; the draft follows it
      const own = S.has(tool), sp = tool !== "cursor" || draft ? inPane(pane, () => (own ? aim(tool, draft ? 1 : 0, p, e, draft ? pixelsOf(draft)[0] : null) : pointAt(p.x, p.y, true))) : null;
      const was = snap; snap = sp && sp.snapped ? sp : null;
      hover = snap ? px(snap) : own && draft && sp ? inPane(pane, () => ({ x: nc.xFree(sp.t), y: ser().priceToCoordinate(sp.p) })) : p;
      if (snap) showCrosshairAt(pane, snap); // the magnet took the point: the crosshair sits on it, as in TradingView
      if (snap || was) redraw();
      if (draft) { redraw(); return; }
      if (!drag) {
        const h = tool === "cursor" ? hit(at) : null, hd = h ? h.d : null;
        // over an anchor point: the point can be dragged; over the drawing: it can be moved (locked: just selected)
        // a drawing under the pointer shows the pointer, its dots the way they move (the trader, 2026-10-13: "has to show the
        // correct cursors on the dots"): a position's as their direction, a rectangle's corner its diagonal, any other the move
        // locked too, as in TradingView: the dots keep their cursors, a drag moves nothing
        el.style.cursor = tool !== "cursor" ? "crosshair" : !h || (h.d.tool === "select" && h.handle == null) ? "" : h.handle == null ? "pointer" : dotCursor(h.d, h.handle);
        if (hd !== hoverD) { hoverD = hd; redraw(); }
        return;
      }
      const pt = inPane(pane, () => pointAt(p.x, p.y, drag.handle != null)); if (!pt || !drag.from) return;
      const d = drag.d;
      if (S.has(d.tool)) inPane(pane, () => dragTo(d, p, e));
      else if (drag.handle == null) {
        const dt = pt.t - drag.from.t, dp = pt.p - drag.from.p, w = chart.timeScale().options().barSpacing, dx = p.x - drag.x, n = Math.round(dx / w);
        // by its minutes, so it stays exact to the minute. A point those minutes take more than a candle from the hand (candles
        // are missing on the way) goes by candles
        const move = (t) => { const x0 = xAt(t), x1 = xAt(t + dt); return x0 != null && x1 != null && Math.abs(x1 - x0 - dx) > w ? barsOn(t, n) : t + dt; };
        d.points = drag.orig.map((q) => ({ ...q, t: move(q.t), p: q.p + dp })); // a width of his own stays his
      } else if (d.tool === "long" || d.tool === "short") {
        // The left dot on the entry line is the anchor, as in TradingView (the trader, 2026-10-13): it moves the entry up and
        // down and the start left and right. The stop and the target keep their prices and stand at the new start, the right
        // edge stays, so the zones change their height and the position its width (2026-10-05: never the whole position; the
        // body moves that). The entry stays between the stop and the target, the start a candle short of the right edge.
        if (drag.handle === 0) {
          const s = drag.orig[1].p, g = drag.orig[2].p, gap = Math.abs(g - s) * 0.02, lo = Math.min(s, g) + gap, hi = Math.max(s, g) - gap;
          const e = Math.min(hi, Math.max(lo, pt.p)), end = drag.orig[3].t, t0 = Math.min(pt.t, end - nc.tfMs());
          d.points = drag.orig.map((q, i) => (i === 3 ? { ...q, t: end, p: e } : { t: t0, p: i === 0 ? e : q.p }));
        }
        else if (drag.handle === 3) {
          // as wide as he likes, one candle at the least, whatever the trade did: from now on the width is his own
          d.points[3] = { t: Math.max(pt.t, drag.orig[0].t + nc.tfMs()), p: d.points[0].p, own: true };
        }
        else d.points[drag.handle] = { t: drag.orig[drag.handle].t, p: onItsSide(d, drag.handle, pt.p) };
      } else d.points[drag.handle] = pt;
      // the crosshair sits on what is in hand, as TradingView pins it: a dot in hand (a position's entry, stop, target or right
      // dot, a line's anchor) takes both lines, so they stay on the dot's candle and price while the mouse wanders; the whole
      // drawing in hand takes the pointer itself
      const held = drag.handle == null || d.tool === "select" ? null : d.points[Math.min(drag.handle, d.points.length - 1)];
      showCrosshairAt(pane, held ? (d.tool === "long" || d.tool === "short" ? handleAt(d, drag.handle) : held) : pt);
      redraw();
    }, true);
    // The crosshair stays while a drawing is dragged (the trader, 2026-10-10: "when i drag the position vertically or horizontally
    // it has to still appear"): the layer captures the pointer for the drag, so the chart gets no mouse move and drops its
    // crosshair; the layer tells the chart where it stands instead, at the candle under the pointer and the pointer's price.
    // a position's dot as a point: the entry, stop and target dots sit at the left edge's time, the right dot at the entry's price
    const handleAt = (d, i) => (i === 3 ? { t: positionLook(d).end, p: d.points[0].p } : { t: d.points[0].t, p: d.points[i].p });
    const showCrosshairAt = (pane, q) => {
      try {
        if (!q || q.p == null) return;
        const s = inPane(pane, ser), bars = nc.bars || [], last = bars[bars.length - 1];
        // the chart can only put the crosshair on a candle it shows: in the replay that is up to its moment, and past the last
        // candle (the empty room on the right) it stays on the last one
        const rp = nc.replay && nc.replay.state ? nc.replay.state() : null;
        const t = rp && rp.moment != null && q.t > rp.moment ? rp.moment : q.t;
        const b = nc.barAt(t + nc.tfMs() / 2) || nc.barAt(t) || (last && t > last.time ? last : null) || (bars.length && t < bars[0].time ? bars[0] : null);
        if (b) chart.setCrosshairPosition(q.p, b.time / 1000, s);
      } catch (e) { /* the chart is going away */ }
    };
    el.addEventListener("pointerleave", () => { if (snap) { snap = null; redraw(); } });
    // a position's stop and target stay on their own side of its entry, a tick away at least (a stop at the entry has no R)
    function onItsSide(d, i, p) {
      const up = (d.tool === "long" ? 1 : -1) * (i === 2 ? 1 : -1), e = d.points[0].p, tick = tickAt(e);
      return up > 0 ? Math.max(p, e + tick) : Math.min(p, e - tick);
    }
    // the system took the pointer away in the middle of a drag (a touch that became a scroll): the drawing goes back
    el.addEventListener("pointercancel", () => { if (stroke || erasing || tap || (press && draft)) { dropHand(); redraw(); handsFree(); return; } press = null; if (!drag) return; drag.d.points = drag.orig; drag = null; block(false); el.style.cursor = ""; redraw(); handsFree(); }, true);
    el.addEventListener("pointerup", (e) => {
      if (pinched && e.pointerType === "touch") return;
      if (stroke || erasing || tap || (draft && draft.tool === "select")) { try { el.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ } if (letUp(e)) return; }
      // pressed, dragged and let go: the second corner is where he let go, as in TradingView. Without a move it is the first
      // click of two
      const from = press; press = null;
      if (from && draft && POINTS[draft.tool] === 2 && draft.points.length === 1) {
        try { el.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
        if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_PX) return;
        const pane = paneOf(draft), p = into(local(e), pane), own = S.has(draft.tool), pt = inPane(pane, () => (own ? aim(draft.tool, 1, p, e, pixelsOf(draft)[0]) : pointAt(p.x, p.y, true))), a = draft.points[0];
        if (pt && (pt.t !== a.t || pt.p !== a.p)) { draft.points.push(own ? bare(pt) : pt); finishDraft(); }
        return;
      }
      if (!drag) return;
      const moved = JSON.stringify(drag.d.points) !== JSON.stringify(drag.orig); if (moved) stamp(drag.d);
      if (S.has(drag.d.tool)) snap = null;
      const before = drag.before; drag = null; block(false); el.style.cursor = "pointer"; // let go over the drawing
      try { el.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
      try { chart.clearCrosshairPosition(); } catch (err) { /* the chart is going away */ } // the next mouse move draws it again
      if (moved) commit(before);
      placeMenu(); handsFree();
    }, true);
    // right click, like TradingView: ends the tool in use and goes back to the cursor (a path of two points or more is kept)
    el.addEventListener("contextmenu", (e) => {
      if (tool === "cursor" && !draft) return;
      e.preventDefault(); e.stopPropagation();
      if (fingers.size) return; // a finger or a pen held still is still drawing
      if (S.has(tool) || tool === "erase") { dropHand(); select("cursor"); redraw(); handsFree(); return; }
      if (draft && draft.tool === "path" && draft.points.length >= 2) finishDraft();
      else { draft = null; block(false); select("cursor"); redraw(); handsFree(); }
    }, true);
    el.addEventListener("dblclick", (e) => { if (draft && draft.tool === "path") { e.preventDefault(); e.stopPropagation(); finishDraft(); } }, true);
    function finishDraft() {
      if (!draft) return;
      stroke = null;
      if (draft.tool === "note" && draft.points.length > 1) { const d = draft; draft = null; block(false); write(d, true); return; } // the words come before it is a drawing
      stamp(draft);
      const ok = S.STROKES.includes(draft.tool) ? draft.points.length > 1 : draft.tool === "path" ? draft.points.length >= 2 : draft.points.length >= POINTS[draft.tool];
      const before = snapshot();
      const made = ok ? draft : null; if (ok) { list.push(draft); selected = draft; }
      draft = null; block(false); if (ok) commit(before); rest(); if (made && made.tool === "select") selected = made; paintMenu(); redraw(); handsFree();
    }
    document.addEventListener("keydown", (e) => {
      // the chart wherever it is shown (the Chart tab or Reviews: 2026-10-04 Delete did nothing in Reviews, the Chart tab was hidden)
      if (el.offsetParent === null || (e.target && e.target.closest && e.target.closest("input, textarea, select, dialog, [role=menu]"))) return;
      if (dlg.open) return; // its settings are open: the keys are the dialog's
      if (e.key === "Enter" && draft && draft.tool === "path") { e.preventDefault(); finishDraft(); }
      else if ((e.key === "Delete" || e.key === "Backspace") && selected && !selected.locked) { e.preventDefault(); askRemove(selected); }
      else if ((e.key === "Delete" || e.key === "Backspace") && selected && selected.locked) { e.preventDefault(); sayLocked(selected); } // a locked drawing stays: the page says why
      else if (S.toolOf(e)) { e.preventDefault(); const t = S.toolOf(e); if (t === "keep") setKeep(!keep); else { dropHand(); select(t); handsFree(); } } // TradingView's own where it has one: Alt+T, H, V, C, J and F, Alt+Shift+R
      else if (e.key === "Enter" && selected && S.WRITTEN.includes(selected.tool) && !(e.target && e.target.closest && e.target.closest("button, a"))) { e.preventDefault(); if (selected.locked) sayLocked(selected); else write(selected); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c" && selected) { clip = clone(selected); clipOn = placeOf(clip); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v" && clip) { e.preventDefault(); const before = snapshot(), d = stamp(asNew(Object.assign(pasted(), { id: newId(clip.tool) }))); clip = clone(d); clipOn = placeOf(clip); list.push(d); selected = d; commit(before); paintMenu(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); doUndo(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); doRedo(); }
    });
    // Escape lets go of one thing at a time: a half drawn one (a path of two points or more is kept), the tool, the selected
    // drawing. In the capture phase, so the same press never ends the replay as well (22 Dec 2026)
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || drag || el.offsetParent === null || document.querySelector("dialog[open]") || (e.target && e.target.closest && e.target.closest("input, textarea, select, [role=menu]"))) return;
      if (draft && draft.tool === "path" && draft.points.length >= 2) finishDraft();
      else if (draft && draft.tool === "select") { dropHand(); redraw(); handsFree(); } // the half marked run first, the tool with the next press
      else if (draft || tool !== "cursor") { dropHand(); block(false); select("cursor"); handsFree(); }
      else if (selected) { selected = null; paintMenu(); redraw(); handsFree(); }
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    const sayLocked = (d) => { if (ui.locked) ui.locked(d); };
    // A pasted copy stands beside its original, about 20 px to the right and below (above, where the pane ends): on top of it
    // nothing seemed to happen (22 Dec 2026). Whole candles and one price step for the whole drawing, so its shape stays
    const ASIDE = 20;
    function aside(d) {
      const c = clone(d), pane = paneOf(d);
      return inPane(pane, () => {
        const n = Math.max(1, Math.round(ASIDE / (chart.timeScale().options().barSpacing || ASIDE))), p0 = c.points[0].p, y = ser().priceToCoordinate(p0), k = pane === "rsi" ? 1 : 0;
        const step = (px) => { const p = y == null ? null : ser().coordinateToPrice(y + px); return p == null ? p0 * 0.002 * -Math.sign(px) : p - p0; };
        const low = Math.max(...c.points.map((q) => ser().priceToCoordinate(q.p) || 0)), height = chart.panes()[k] ? chart.panes()[k].getHeight() : 0;
        let dp = step(ASIDE); if (low + ASIDE > height || c.points.some((q) => q.p + dp <= 0)) dp = step(-ASIDE);
        for (const q of c.points) { q.t = barsOn(q.t, n); q.p = +(q.p + dp).toPrecision(12); }
        return c;
      });
    }
    // a pasted number is the next one, a pasted run of candles has a letter and candles of its own
    function asNew(d) {
      if (d.tool === "number" && /^\d+$/.test(d.style.text || "")) d.style.text = S.nextNumber(list.filter((x) => x.tool === "number").map((x) => x.style.text));
      if (d.tool === "select") { d.style.text = nextLetter(); if (nc.bars.length) mark(d, d.points[0].t, d.points[1].t - 60000); }
      delete d.at; delete d.by; return d;
    }
    // where a copy was taken: its coin, and its shape, candles across and pixels down from its first point. On the coin it came
    // from, in view, it stands beside its original. On another coin, or once the chart is far from it, it keeps its shape and
    // lands around the mouse, else in the middle of the chart (22 Dec 2026: it lay at the other coin's price, off the screen)
    const placeOf = (d) => inPane(paneOf(d), () => { const y0 = ser().priceToCoordinate(d.points[0].p), t0 = d.points[0].t; return { coin, shape: d.points.map((q) => ({ n: (q.t - t0) / nc.tfMs(), y: (ser().priceToCoordinate(q.p) || 0) - (y0 || 0) })) }; });
    const inView = (d) => inPane(paneOf(d), () => { const w = chart.timeScale().width(), h = paneHeight(paneOf(d)); return pixelsOf(d).some((q) => q.x != null && q.y != null && q.x >= 0 && q.x <= w && q.y >= 0 && q.y <= h); });
    const paneHeight = (pane) => { const k = pane === "rsi" ? 1 : 0; return chart.panes()[k] ? chart.panes()[k].getHeight() : el.clientHeight; };
    function pasted() {
      const beside = clipOn.coin === coin ? aside(clip) : null; if (beside && inView(beside)) return beside;
      const c = clone(clip), pane = paneOf(c), w = chart.timeScale().width(), h = paneHeight(pane), W = chart.timeScale().options().barSpacing;
      const m = mouse && paneAt(mouse) === pane ? into(mouse, pane) : { x: w / 2, y: h / 2 }, S = clipOn.shape;
      const xs = S.map((q) => q.n * W), ys = S.map((q) => q.y), mid = (l) => (Math.min(...l) + Math.max(...l)) / 2, half = (l) => (Math.max(...l) - Math.min(...l)) / 2;
      const hold = (v, r, end) => (2 * r + 16 > end ? end / 2 : Math.min(end - r - 8, Math.max(r + 8, v))); // the whole of it on the chart when it fits
      const x0 = hold(m.x, half(xs), w) - mid(xs), y0 = hold(m.y, half(ys), h) - mid(ys);
      return inPane(pane, () => {
        const t0 = nc.timeOf(x0); if (t0 == null) return beside || aside(clip);
        c.points = S.map((q) => ({ t: barsOn(t0, Math.round(q.n)), p: +ser().coordinateToPrice(y0 + q.y).toPrecision(12) }));
        const low = Math.min(...c.points.map((q) => q.p)); if (pane !== "rsi" && low <= 0) for (const q of c.points) q.p += Math.abs(low) + tickAt(1);
        return c;
      });
    }
    // The arrow keys move the selected drawing, as TradingView's (its chart's keydown handler, read through the MCP on
    // 2026-10-31: _handleMoveDrawingsKeyDown, then moveSelectedTools*): left and right by one candle of the chart's timeframe,
    // up and down by one step of the price, the whole drawing at once (a position's entry, stop, target and right edge together), one
    // undo step a press, a locked drawing never. TradingView reads no modifier there, so Ctrl moves the same. Shift moves ten
    // (2026-10-31, the trader: "when pressing shift or ctrl and arrows"). The step is one he can see, a pixel of the price scale or the price's fifth digit, the
    // larger of the two (22 Dec 2026: one tick of BTC is 0.01, which moved nothing he could see). While a drawing is selected
    // the arrows are its own, as in TradingView: they do not scroll the chart then. Two exceptions (23 Dec 2026). In a replay
    // Shift+Left and Shift+Right step the replay, always. And a run of candles is never moved by a key: its letter would name
    // other candles than the ones he marked, so the arrows are the chart's. Its sides and Shift and a click change it. In the
    // capture phase, so the chart's own arrow keys never see a press that moved a drawing.
    document.addEventListener("keydown", (e) => {
      if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key) || !selected || draft || drag || dlg.open || e.altKey || el.offsetParent === null) return;
      if (e.target && e.target.closest && e.target.closest("input, textarea, select, dialog, [role=menu], [contenteditable=true]")) return; // an open menu has its own arrows
      if (selected.tool === "select" || (e.shiftKey && /Left|Right/.test(e.key) && nc.replay && nc.replay.on)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (selected.locked || selected.hidden) return;
      moveBy(selected, e.key, e.shiftKey ? 10 : 1);
    }, true);
    // one step of the price: the scale's, and for a tiny price the last of its five digits (the scale stops at six decimals,
    // which is 80 times the price of a coin at 0.000000012)
    const tickAt = (p) => { const s = nc.series.options().priceFormat.minMove || 0.01, a = Math.abs(p); return a > 0 ? Math.min(s, Math.pow(10, Math.floor(Math.log10(a)) - 4)) : s; };
    // one step of an arrow key: a pixel of the scale, rounded up to a 1, 2 or 5, and never less than the price's fifth digit
    function stepAt(p) {
      const s = ser(), y = s.priceToCoordinate(p), a = y == null ? null : s.coordinateToPrice(y), b = y == null ? null : s.coordinateToPrice(y - 1), px1 = a == null || b == null ? 0 : Math.abs(b - a);
      const least = cur === "rsi" ? 0.1 : Math.abs(p) > 0 ? Math.pow(10, Math.floor(Math.log10(Math.abs(p))) - 4) : tickAt(p); if (px1 <= least) return least;
      const e = Math.pow(10, Math.floor(Math.log10(px1))), k = px1 / e; return +(e * (k <= 1.0001 ? 1 : k <= 2 ? 2 : k <= 5 ? 5 : 10)).toPrecision(3);
    }
    function moveBy(d, key, n) {
      const tick = inPane(paneOf(d), () => stepAt(d.points[0].p));
      const bars = key === "ArrowRight" ? n : key === "ArrowLeft" ? -n : 0;
      const dp = key === "ArrowUp" ? n * tick : key === "ArrowDown" ? -n * tick : 0;
      const before = snapshot();
      // the sum kept to twelve digits, never rounded to the tick: a position's entry of 78401.43 stays 78401.43 plus the steps.
      // Digits and not decimals: ten decimals left a price like 0.0000123456 four digits, and bent it at the first press
      d.points.forEach((q) => { q.t = barsOn(q.t, bars); if (dp) q.p = +(q.p + dp).toPrecision(12); });
      stamp(d); commit(before); paintMenu();
    }
    let clip = null, clipOn = null;
    // where the mouse is on the chart, null once it left it
    let mouse = null;
    el.addEventListener("pointermove", (e) => { mouse = local(e); }, true); el.addEventListener("pointerleave", () => { mouse = null; });
    function showAll() { if (!list.some((d) => d.hidden)) return; const before = snapshot(); list.forEach((d) => { delete d.hidden; }); commit(before); }
    function clear() { if (!list.length) return; const before = snapshot(); list = []; selected = null; commit(before); paintMenu(); } // undo brings them back
    function remove(d) { const before = snapshot(); list = list.filter((x) => x !== d); if (selected === d) selected = null; commit(before); paintMenu(); }
    // the trader's Delete asks first (the page's confirm); a drawing that is gone meanwhile stays gone
    function askRemove(d) { Promise.resolve(ui.confirmRemove ? ui.confirmRemove(d) : true).then((yes) => { const now = list.find((x) => x.id === d.id); if (yes && now) remove(now); }); }
    // one step back or forward: only the drawings of that step, each found by its id
    function walk(step, back) {
      const id = selected && selected.id, to = (o) => (back ? o.was : o.now), at = (o) => (back ? o.wasAt : o.nowAt);
      list = list.slice();
      for (const o of step.ops) if (to(o) === null) list = list.filter((d) => d.id !== o.id);
      for (const o of step.ops.filter((x) => to(x) !== null).sort((a, b) => at(a) - at(b))) {
        const d = JSON.parse(to(o)), i = list.findIndex((x) => x.id === o.id);
        if (i < 0 && o.was !== null && o.now !== null) continue; // a change of a drawing deleted elsewhere since: it stays deleted
        if (i >= 0) list[i] = d; else list.splice(Math.min(at(o), list.length), 0, d);
      }
      if (step.style) saveMine(step.style.tool, back ? step.style.was : step.style.now);
      hoverD = null; selected = list.find((x) => x.id === id) || null; save(); redraw(); paintMenu();
    }
    const inHand = () => { if (drag || dd || writing) return true; if (!draft && !erasing && !tap) return false; dropHand(); block(false); select("cursor"); handsFree(); return true; }; // a half drawn one: undo takes that away first
    function doUndo() { if (inHand() || !undo.length) return; const s = undo.pop(); redo.push(s); walk(s, true); }
    function doRedo() { if (inHand() || !redo.length) return; const s = redo.pop(); undo.push(s); walk(s, false); }

    // ---- the toolbar and the menu of the selected drawing
    function select(t) {
      if (writing && t !== "cursor") endWriting(true);
      if (selected) ofPos = isPosition(selected) ? selected.id : selected.style.of || null;
      tool = t; if (t !== "cursor" && !(keep && t === "select" && selected && selected.tool === "select")) /* picked anew: the last run's bar lay on the candles and took the click (24 Dec 2026) */ { selected = null; paintMenu(); }
      if (ui.onTool) ui.onTool(t);
      el.style.touchAction = t === "cursor" ? "" : "none";
      ui.toolbar.querySelectorAll("[data-tool]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tool === tool)));
      el.style.cursor = t === "cursor" ? "" : "crosshair";
      redraw();
    }
    function setKeep(on) { keep = !!on; const b = ui.toolbar.querySelector('[data-act="keep"]'); if (b) b.setAttribute("aria-pressed", String(keep)); }
    ui.toolbar.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.tool) { if (draft) { draft = null; block(false); } select(b.dataset.tool); handsFree(); }
      else if (b.dataset.act === "keep") setKeep(!keep);
      else if (b.dataset.act === "magnet") { magnet = !magnet; b.setAttribute("aria-pressed", String(magnet)); }
      else if (b.dataset.act === "undo") doUndo();
      else if (b.dataset.act === "redo") doRedo();
    });
    // The floating toolbar of the selected drawing, like TradingView's: template, line color, fill, line width, line style,
    // text and delete, each a compact control with its tooltip. It shows as soon as a drawing is made or selected.
    const lineKey = (d) => (d.style.color !== undefined ? "color" : d.style.border !== undefined ? "border" : d.style.line !== undefined ? "line" : null);
    const SWATCH = (id, label, color, tip) => `<label class="dt-sw" data-tip="${tip}"><span class="sr">${label}</span><input type="color" id="${id}" value="${toHex(color)}"><span class="dt-sw-c" style="background:${color}"></span></label>`;
    function paintMenu() {
      const m = ui.menu;
      if (!selected || writing) { m.hidden = true; m.innerHTML = ""; return; }
      const d = selected, names = Templates.listOf(d.tool), on = worn(d), lk = lineKey(d);
      m.hidden = false;
      m.innerHTML = `<span class="dt-name">${NAMES[d.tool]}</span>` +
        `<span class="dt-div" aria-hidden="true"></span>` +
        `<label class="sr" for="dtTpl">Template</label><select id="dtTpl" data-tip="Template"><option value="">${on ? esc(on.name) : "Template"}</option><option value="__default">Default</option>${names.map((x) => `<option value="${escRaw(x.name)}">${esc(x.name)}</option>`).join("")}<option value="__reset">Reset default</option>` +
        `<option value="__save">Save as template</option>${names.length ? '<option value="__delete">Delete a template</option>' : ""}${Templates.hiddenOf(d.tool) ? '<option value="__restore">Bring back built in ones</option>' : ""}</select>` +
        (lk ? SWATCH("dtColor", "Line color", d.style[lk], "Line color") : "") +
        (d.style.fill !== undefined ? SWATCH("dtFill", "Fill color", d.style.fill, "Fill color") : "") +
        (d.style.width !== undefined ? `<label class="sr" for="dtWidth">Line width</label><select id="dtWidth" data-tip="Line width">${(S.WIDTHS[d.tool] || [1, 2, 3, 4]).map((w) => `<option value="${w}"${w === d.style.width ? " selected" : ""}>${w}px</option>`).join("")}</select>` : "") +
        (d.style.dash !== undefined ? `<label class="sr" for="dtDash">Line style</label><select id="dtDash" data-tip="Line style">${[["0", "Solid"], ["2", "Dashed"], ["1", "Dotted"]].map(([v, n]) => `<option value="${v}"${+v === d.style.dash ? " selected" : ""}>${n}</option>`).join("")}</select>` : "") +
        (S.WRITTEN.includes(d.tool) ? `<button type="button" class="dt-icon dt-plain" id="dtWords" aria-label="Edit text" data-tip="Edit text (Enter)"${d.locked ? " disabled" : ""}>${icon("pencil")}</button>` : d.style.text !== undefined ? `<label class="sr" for="dtText">${d.tool === "select" ? "Label" : "Text"}</label><input type="text" id="dtText" value="${escRaw(d.style.text || "")}" placeholder="${d.tool === "select" ? "Label" : "Text"}" size="8"${d.tool === "select" ? ` maxlength="${S.LABEL_MOST}" data-tip="Label, up to ${S.LABEL_MOST} characters"` : ""}>` : "") +
        `<span class="dt-div" aria-hidden="true"></span>` +
        `<button type="button" class="dt-icon dt-plain" id="dtSet" aria-label="Settings" data-tip="Settings"><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="2.4" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M9 1.8v2.1M9 14.1v2.1M1.8 9h2.1M14.1 9h2.1M3.9 3.9l1.5 1.5M12.6 12.6l1.5 1.5M3.9 14.1l1.5-1.5M12.6 5.4l1.5-1.5" stroke="currentColor" stroke-width="1.2"/></svg></button>` +
        (ui.link && ui.canLink(d) ? `<button type="button" class="dt-icon dt-plain" id="dtLink" aria-label="Copy link to this drawing" data-tip="Copy link">${icon("link")}</button>` : "") +
        `<button type="button" class="dt-icon dt-plain" id="dtLock" aria-pressed="${!!d.locked}" aria-label="${d.locked ? "Unlock" : "Lock"}" data-tip="${d.locked ? "Unlock" : "Lock"}"><svg viewBox="0 0 18 18" aria-hidden="true"><rect x="4" y="8" width="10" height="7" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="${d.locked ? "M6 8V6a3 3 0 0 1 6 0v2" : "M6 8V6a3 3 0 0 1 5.8-1"}" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></button>` +
        `<button type="button" class="dt-icon dt-plain" id="dtHide" aria-label="Hide" data-tip="Hide"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M1.5 9S4.5 3.8 9 3.8 16.5 9 16.5 9 13.5 14.2 9 14.2 1.5 9 1.5 9z" fill="none" stroke="currentColor"/><path d="M3 15L15 3" stroke="currentColor"/></svg></button>` +
        `<button type="button" class="dt-icon" id="dtDel" aria-label="Delete" data-tip="${d.locked ? "Locked. Unlock it to delete it" : "Delete"}"${d.locked ? ' aria-disabled="true"' : ""}><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3.5 5h11M7 5V3.5h4V5M5 5l.8 9.5h6.4L13 5" fill="none" stroke="currentColor" stroke-width="1.2"/></svg></button>`;
      placeMenu();
    }
    // The bar sits at the top centre of the chart, right of the tools and clear of the coin's name and the indicators' names
    // (22 Dec 2026: on a review it lay on the Cursor button and the name). It is never on the drawing it belongs to (a review's
    // position opens in the middle of the chart): it goes to the drawing's side, left when there is room, else below or above
    // it, so every handle can be grabbed. After a move of the drawing it finds its place again.
    // once a frame at most, after the chart has painted: a view that moves or rescales the drawing (the page filling in after
    // Go, 10 December 2026) moved the target under the bar, which kept the place it took before
    let placing = false;
    function placeSoon() {
      if (placing) return;
      placing = true;
      requestAnimationFrame(() => { placing = false; placeMenu(); });
    }
    function placeMenu() {
      const m = ui.menu;
      if (!selected || m.hidden) return;
      const host = el.getBoundingClientRect(), wrap = m.offsetParent ? m.offsetParent.getBoundingClientRect() : host, tools = ui.toolbar.getBoundingClientRect();
      const L = Math.max(wrap.left, tools.width && tools.right <= wrap.left + wrap.width / 2 ? tools.right : wrap.left) + 8, R = Math.min(wrap.right, host.right) - 8;
      Object.assign(m.style, { transform: "none", left: "0", top: "0", maxWidth: `${Math.round(R - L)}px` }); // a narrow chart: it takes a second line
      const w = m.offsetWidth, h = m.offsetHeight, names = [...m.parentElement.querySelectorAll(".cv-legend .lg-sym, .cv-legend .lg-name")].map((e) => e.getBoundingClientRect()).filter((q) => q.width);
      const sp = paneOf(selected), down = topOf(sp), lift = (q) => ({ x: q.x, y: q.y == null ? null : q.y + down });
      const P = inPane(sp, () => handlesOf(selected).concat(pixelsOf(selected))).map(lift).filter((q) => q.x != null && q.y != null), X = P.map((q) => q.x), Y = P.map((q) => q.y);
      const own = P.length ? { left: host.left + Math.min(...X) - 12, right: host.left + Math.max(...X) + 12, top: host.top + Math.min(...Y) - (selected.tool === "select" ? 32 : 12) /* its name stands above it */, bottom: host.top + Math.max(...Y) + 12 } : null;
      const over = (x, y, q) => x < q.right && x + w > q.left && y < q.bottom && y + h > q.top;
      const free = (x, y) => x >= L && x + w <= R + 1 && y >= wrap.top + 4 && y + h <= host.bottom - 4 && !names.some((q) => over(x, y, q)) && !(own && over(x, y, own));
      const mid = Math.min(R - w, Math.max(L, wrap.left + (wrap.width - w) / 2)), top = wrap.top + 8, tops = [top, ...names.map((q) => q.bottom + 8)].sort((a, b) => a - b);
      const under = names.length ? Math.max(...names.map((q) => q.bottom)) + 8 : top, xs = own ? [mid, own.left - w, own.right] : [mid];
      const spots = tops.flatMap((y) => xs.map((x) => [x, y])).concat(own ? [[mid, own.bottom], [mid, own.top - h], [mid, host.bottom - h - 8]] : []);
      const [x, y] = spots.find((q) => free(...q)) || [mid, under];
      m.style.left = `${Math.round(x - wrap.left)}px`; m.style.top = `${Math.round(y - wrap.top)}px`;
    }
    // Escape in the Text field puts the words back as they were and leaves the field: the keys are the chart's again
    ui.menu.addEventListener("keydown", (e) => {
      if (e.target.id !== "dtText" || (e.key !== "Escape" && e.key !== "Enter")) return;
      if (e.key === "Escape") { e.target.value = (selected && selected.style.text) || ""; e.stopPropagation(); }
      e.preventDefault(); e.target.blur(); el.focus({ preventScroll: true });
    });
    ui.menu.addEventListener("input", (e) => { // the swatch follows the color as it is picked
      if (e.target.type === "color") { const c = e.target.parentElement.querySelector(".dt-sw-c"); if (c) c.style.background = e.target.value; }
    });
    ui.menu.addEventListener("change", (e) => {
      const d = selected; if (!d) return;
      if (e.target.id === "dtTpl") {
        const v = e.target.value, ask = { __save: (x) => ui.templates(x, true), __delete: (x) => ui.templates(x), __restore: restoreTemplates }[v]; // the list of the right click menu: one place to save and delete
        if (ask) { paintMenu(); ask(d); } else if (v) wear(d, v);
        return;
      }
      const before = snapshot(), lk = lineKey(d), nextWas = mine()[d.tool] || null;
      if (e.target.id === "dtColor" && lk) d.style[lk] = withAlpha(e.target.value, Math.max(alphaOf(d.style[lk]), lk === "border" && alphaOf(d.style[lk]) === 0 ? 1 : 0));
      if (e.target.id === "dtFill") d.style.fill = withAlpha(e.target.value, alphaOf(d.style.fill));
      if (e.target.id === "dtWidth") d.style.width = +e.target.value;
      if (e.target.id === "dtDash") d.style.dash = +e.target.value;
      if (e.target.id === "dtText" && d.tool === "select") { const why = rename(d, e.target.value); if (why) { paintMenu(); if (typeof toast === "function") toast(why, true); } return; }
      if (e.target.id === "dtText") d.style.text = e.target.value;
      if (["dtColor", "dtFill", "dtWidth", "dtDash"].includes(e.target.id)) d.template = null; // changed by hand: no longer the template's look
      if (e.target.id !== "dtText") forNext(d);
      commit(before, [d.tool, nextWas]); paintMenu();
    });
    ui.menu.addEventListener("click", (e) => {
      if (!selected) return;
      if (e.target.closest("#dtDel")) { if (selected.locked) sayLocked(selected); else askRemove(selected); }
      else if (e.target.closest("#dtSet")) openSettings(selected);
      else if (e.target.closest("#dtWords")) write(selected);
      else if (e.target.closest("#dtLink")) ui.link(selected);
      else if (e.target.closest("#dtLock")) lock(selected);
      else if (e.target.closest("#dtHide")) hide(selected);
    });
    function lock(d) { const before = snapshot(); d.locked = !d.locked; commit(before); paintMenu(); }
    function hide(d) { const before = snapshot(); d.hidden = true; if (selected === d) selected = null; commit(before); paintMenu(); }
    // a run of candles gets another name: "" when it has it, else a line that says why not
    function rename(d, name) {
      const n = String(name).replace(/\s+/g, " ").trim().slice(0, S.LABEL_MOST);
      if (!n) return "Selected candles need a name."; if (labels(d).includes(n)) return `${n} is the name of other candles.`;
      if (n !== d.style.text) { const before = snapshot(); d.style.text = n; commit(before); paintMenu(); }
      return "";
    }
    // a rectangle over a run of candles, from its highest to its lowest wick, a drawing of its own
    function zone(d) {
      const r = runOf(d); if (!r) return null;
      const before = snapshot(), z = newDrawing("rect", { t: r.from, p: r.high });
      z.points.push({ t: Math.max(r.from, r.to - 60000), p: r.low }); z.style.extendRight = false; list.push(z); selected = z; commit(before); paintMenu(); return z;
    }
    // one of Claude's becomes his: a copy with an id of its own, free to move
    function keepAsMine(d) {
      const c = clone(d), before = snapshot(); c.id = newId(c.tool); delete c.at; delete c.by; delete c.locked;
      list = list.filter((x) => x !== d); list.push(c); selected = c; commit(before); paintMenu(); return c;
    }
    // Claude's drawings leave the chart, his stay. An undo brings them back
    function clearClaude() { if (!list.some(byClaude)) return; const before = snapshot(); if (selected && byClaude(selected)) selected = null; list = list.filter((d) => !byClaude(d)); commit(before); paintMenu(); }
    // every drawing with its number, his first and then Claude's, in the order the desk keeps them
    // in a replay as they are known at its moment. Those after it are left out (laterCount says how many)
    const named = () => list.filter((d) => !byClaude(d)).concat(list.filter(byClaude)).map((d) => known(d)).filter(Boolean).map((d, i) => ({ n: i + 1, d })), laterCount = () => list.filter((d) => !known(d)).length;
    // Claude's drawings of a chart he copied (tools/playground.py draw, chart-share.js): put beside his, in place of the ones
    // drawn there before. One undo takes them away. False when his hand is busy, it is tried again
    function putClaude(l) {
      if (busyHand() || !loaded) return false;
      const before = snapshot(); list = dress(list.filter((d) => !/^skill-/.test(d.id)).concat(clone(l).map((d) => ({ ...d, by: "claude" })))); if (selected) selected = list.find((d) => d.id === selected.id) || null;
      commit(before); paintMenu(); return true;
    }
    function pick(d) { selected = d; hoverD = null; paintMenu(); redraw(); }

    // ---- templates: put on one drawing, saved from one, deleted
    // name: a template's, "__default" (the platform's own look), or "__reset" (that look for the next new one of the tool too).
    // This drawing alone changes, and the next new one of the tool starts from it
    function wear(d, name) {
      const plain = name === "__default" || name === "__reset", t = plain ? null : Templates.find(d.tool, name); if (!plain && !t) return;
      const before = snapshot(), nextWas = mine()[d.tool] || null;
      const tpl = plain ? clone(DEFAULTS[d.tool]) : t.own ? Object.assign(clone(DEFAULTS[d.tool]), clone(t.style)) : clone(t.style);
      d.style = Object.assign(tpl, !tpl.text && d.style.text ? { text: d.style.text } : {}, d.style.below ? { below: true } : {}, d.style.of ? { of: d.style.of } : {}); // a template's own text wins, else the drawing keeps its text
      d.template = plain ? null : t.name;
      if (name === "__reset") saveMine(d.tool, null); else forNext(d);
      commit(before, [d.tool, nextWas]); paintMenu();
    }
    // the template a drawing wears now: its name still on the list and its look still the template's (his own words aside)
    const lookOf = (tool, style) => JSON.stringify(Object.assign(clone(DEFAULTS[tool]), style, { text: "", below: undefined, of: undefined }), (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
    function worn(d) { const t = d.template ? Templates.find(d.tool, d.template) : null; return t && lookOf(d.tool, t.style) === lookOf(d.tool, d.style) ? t : null; }
    const templatesOf = (d) => { const on = worn(d); return { list: Templates.listOf(d.tool).map((x) => ({ name: x.name, worn: !!on && on.name === x.name })), plain: !on && lookOf(d.tool, {}) === lookOf(d.tool, d.style), hidden: Templates.hiddenOf(d.tool) }; };
    const sure = (...a) => (window.NexusConfirm ? NexusConfirm(...a) : Promise.resolve(true)), tell = (s, bad) => { if (typeof toast === "function") toast(s, bad); };
    // a drawing's look kept under a name. Gives "" when it is saved, a line that says why not, or null when he keeps the one of
    // that name (the menu's field goes on, chart-menu.js)
    async function saveTemplate(d, name) {
      const tool = d.tool, id = d.id, style = clone(d.style), look = lookOf(tool, style), what = NAMES[tool].toLowerCase();
      if (!name) return "A template needs a name.";
      const ask = (n) => sure("Replace the template?", `${n} is a template of this tool already. It takes the look of this ${what}. Drawings that wear it keep theirs.`, "Replace template");
      const had = Templates.find(tool, name); let replace = false, j;
      if (had) { if (!(await ask(had.name))) return null; replace = true; }
      const send = () => Templates.save(tool, name, style, replace);
      try {
        try { j = await send(); } catch (e) { if (!e.taken) throw e; if (!(await ask(name))) return null; replace = true; j = await send(); } // saved on another page meanwhile
      } catch (e) { return plainText(`Not saved: ${e.message}`); }
      const now = list.find((x) => x.id === id); // it wears it from now on, unless he changed it meanwhile
      if (now && now.template !== j.name && lookOf(tool, now.style) === look) { const before = snapshot(); now.template = j.name; commit(before); }
      paintMenu(); tell(`Template saved: ${j.name}`); return "";
    }
    async function deleteTemplate(d, name) {
      const tool = d.tool, his = Templates.find(tool, name), own = his && his.own && !Templates.builtIn(tool, name);
      if (!(await sure("Delete this template?", `${name} leaves the list of every chart. Drawings that wear it keep their look. ${own ? "It cannot be brought back." : "The Template list can bring the built in one back."}`, "Delete template"))) return false;
      try { await Templates.remove(tool, name); paintMenu(); tell(`Template deleted: ${name}`); return true; } catch (e) { tell(`Not deleted: ${e.message}`, true); return false; }
    }
    async function restoreTemplates(d) { try { await Templates.restore(d.tool); paintMenu(); tell("The built in templates are back."); } catch (e) { tell(`Not brought back: ${e.message}`, true); } }
    Templates.heard(() => { if (!ui.menu.contains(document.activeElement)) paintMenu(); }); Templates.read();
    // a double click on a drawing opens its settings, like TradingView
    el.addEventListener("dblclick", (e) => { if (draft || tool !== "cursor") return; const h = hit(local(e)); if (h) { e.preventDefault(); e.stopPropagation(); selected = h.d; paintMenu(); if (S.WRITTEN.includes(h.d.tool) && !h.d.locked) write(h.d); else openSettings(h.d); } });

    // ---- the settings dialog of a drawing: Style, Coordinates, Visibility; changes show at once, Cancel puts the drawing back
    const dlg = document.createElement("dialog");
    dlg.className = "ind-dlg dt-dlg"; dlg.id = "dtDlg"; dlg.setAttribute("aria-labelledby", "dtDlgTitle");
    dlg.innerHTML = '<div class="ind-head"><div class="ind-title"><h2 id="dtDlgTitle" tabindex="-1">Settings</h2><button type="button" class="icon-btn sm" id="dtDlgClose" aria-label="Close" data-tip="Close (Esc)" data-tip-align="left"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-x"/></svg></button></div><div class="dt-tabs" role="tablist"><button type="button" role="tab" data-tab="style" aria-selected="true">Style</button><button type="button" role="tab" data-tab="coords" aria-selected="false">Coordinates</button><button type="button" role="tab" data-tab="vis" aria-selected="false">Visibility</button></div></div><div class="ind-body" id="dtDlgBody"></div><div class="ind-foot"><button type="button" class="btn ghost" id="dtDlgDefaults" aria-label="Reset to defaults" data-tip="Reset to defaults"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-reset"/></svg>Reset</button><span class="sp"></span><button type="button" class="btn ghost" id="dtDlgCancel"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-x"/></svg>Cancel</button><button type="button" class="btn primary" id="dtDlgOk"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-check"/></svg>Save</button></div>';
    document.body.appendChild(dlg);
    let dd = null, ddBefore = null, ddTab = "style";
    const getP = (o, path) => path.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);
    const setP = (o, path, v) => { const ks = path.split("."), last = ks.pop(); let x = o; for (const k of ks) { if (x[k] == null) x[k] = {}; x = x[k]; } x[last] = v; };
    // a point's moment: as the page says it (a day whose date is hidden shows the weekday and the time), else in Berlin time
    const berlin = (t) => (ui.when ? ui.when(t) : new Date(t).toLocaleString("en-GB", { timeZone: "Europe/Berlin", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }));
    function ddField([path, label, type]) {
      const v = getP(dd.style, path), id = `dtf-${path.replace(/\./g, "-")}`;
      // a color that can be switched off (TradingView's checkbox before the border color): off means fully transparent
      if (type === "colorOn") { const on = alphaOf(v) > 0; return `<div class="ind-f"><label class="ind-bool" for="${id}-on"><input type="checkbox" id="${id}-on" data-p="${path}" data-t="on"${on ? " checked" : ""}><span>${label}</span></label><input type="color" id="${id}" data-p="${path}" data-t="color" value="${toHex(v)}"${on ? "" : " disabled"} aria-label="${label} color"></div>`; }
      if (type === "bool") return `<label class="ind-f ind-bool" for="${id}"><input type="checkbox" id="${id}" data-p="${path}" data-t="bool"${v ? " checked" : ""}><span>${label}</span></label>`;
      const ctl = type === "color" ? `<input type="color" id="${id}" data-p="${path}" data-t="color" value="${toHex(v)}">`
        : type === "width" ? `<select id="${id}" data-p="${path}" data-t="num">${(S.WIDTHS[dd.tool] || [1, 2, 3, 4]).map((w) => `<option value="${w}"${w === v ? " selected" : ""}>${w}px</option>`).join("")}</select>`
        : type === "dash" ? `<select id="${id}" data-p="${path}" data-t="num">${[["0", "Solid"], ["2", "Dashed"], ["1", "Dotted"]].map(([x, n]) => `<option value="${x}"${+x === v ? " selected" : ""}>${n}</option>`).join("")}</select>`
        : type === "font" ? `<select id="${id}" data-p="${path}" data-t="num">${[8, 10, 12, 14, 16, 20, 24].map((f) => `<option value="${f}"${f === v ? " selected" : ""}>${f}</option>`).join("")}</select>`
        : type === "area" ? `<textarea id="${id}" data-p="${path}" data-t="text" rows="3" maxlength="${S.TEXT_MOST}">${escRaw(v || "")}</textarea>`
        : `<input type="text" id="${id}" data-p="${path}" data-t="text" value="${escRaw(v || "")}"${dd.tool === "select" ? ` maxlength="${S.LABEL_MOST}"` : ""}>`;
      return `<div class="ind-f"><label for="${id}">${label}</label>${ctl}</div>`;
    }
    function ddPaint() {
      $("dtDlgTitle").textContent = NAMES[dd.tool];
      dlg.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === ddTab)));
      let html = "";
      if (ddTab === "style") {
        html = `<fieldset class="ind-g"><legend>Style</legend>${(FIELDS[dd.tool] || []).map(ddField).join("")}</fieldset>`;
        if (dd.tool === "fib") html += `<fieldset class="ind-g"><legend>Levels</legend>${dd.style.levels.map((L, k) => `<div class="ind-f"><label for="dtl-${k}">Level</label><span class="dt-lv"><input type="text" inputmode="decimal" autocomplete="off" id="dtl-${k}" data-lv="${k}" value="${L.coeff}"><input type="color" data-lvc="${k}" value="${toHex(L.color)}" aria-label="Level ${L.coeff} color"></span></div>`).join("")}</fieldset>`;
      } else if (ddTab === "coords") {
        const few = S.STROKES.includes(dd.tool) || dd.tool === "select", names = dd.tool === "long" || dd.tool === "short" ? ["Entry", "Stop", "Target", "End"] : dd.points.map((x, k) => `Point ${k + 1}`);
        html = `<fieldset class="ind-g"><legend>Coordinates (Berlin time)</legend>${few ? strokeWords(dd) : dd.points.map((q, k) => (names[k] === "End" ? `<div class="ind-f"><span>End</span><span class="dt-time">${berlin(q.t)}</span></div>` : `<div class="ind-f"><label for="dtc-${k}">${names[k]} <span class="dt-time">${berlin(q.t)}</span></label><input type="text" inputmode="decimal" autocomplete="off" id="dtc-${k}" data-pt="${k}" value="${+fmt(q.p)}"${dd.locked ? " disabled" : ""}></div>`)).join("")}</fieldset>`;
      } else {
        html = `<fieldset class="ind-g"><legend>Show on</legend>${TFS.map((tf) => `<label class="ind-f ind-bool" for="dtv-${tf}"><input type="checkbox" id="dtv-${tf}" data-vis="${tf}"${!dd.vis || dd.vis[tf] !== false ? " checked" : ""}><span>${TF_NAME[tf]}</span></label>`).join("")}</fieldset>`;
      }
      $("dtDlgBody").innerHTML = html;
    }
    // a stroke and a run of candles are not typed point by point: what they cover is said instead
    function strokeWords(d) {
      const r = d.tool === "select" ? runOf(d) : null, T = d.points.map((q) => q.t), P = d.points.map((q) => q.p), row = (a, b) => `<div class="ind-f"><span>${a}</span><span class="dt-time">${b}</span></div>`;
      const from = r ? r.from : Math.min(...T), to = r ? r.to : Math.max(...T), at = (t) => (ui.whenIn ? ui.whenIn(t, from, to) : berlin(t));
      return row("From", at(from)) + row("To", at(to)) + row("Highest", fmt(r ? r.high : Math.max(...P))) + row("Lowest", fmt(r ? r.low : Math.min(...P)));
    }
    function openSettings(d) { dd = d; ddBefore = clone(d); ddTab = "style"; ddPaint(); if (!dlg.open) dlg.showModal(); $("dtDlgTitle").focus(); }
    // a price that cannot be: none at 0 or below, none far beyond every candle the chart holds (22 Dec 2026: 1e30 was taken)
    function wrongPrice(p) {
      if (paneOf(dd) === "rsi") return p < 0 || p > 100 ? "The RSI is between 0 and 100." : "";
      if (p <= 0) return "A price is above 0.";
      let lo = Infinity, hi = 0; for (const b of nc.bars) { if (b.low < lo) lo = b.low; if (b.high > hi) hi = b.high; }
      return hi > 0 && (p > hi * 100 || p < lo / 1000) ? "That price is far beyond the chart's." : "";
    }
    // only the dialog's own tab buttons (the page's <body> carries a data-tab too: closest() must not climb to it)
    dlg.addEventListener("click", (e) => { const t = e.target.closest(".dt-tabs [data-tab]"); if (t && dd) { ddTab = t.dataset.tab; ddPaint(); } });
    $("dtDlgBody").addEventListener("change", (e) => {
      const t = e.target; if (!dd) return;
      if (t.dataset.p) {
        const v = t.dataset.t === "on" ? withAlpha(toHex(getP(dd.style, t.dataset.p)), t.checked ? 1 : 0) : t.dataset.t === "bool" ? t.checked : t.dataset.t === "num" ? +t.value : t.dataset.t === "color" ? withAlpha(t.value, Math.max(alphaOf(getP(dd.style, t.dataset.p)), t.dataset.p === "border" && alphaOf(getP(dd.style, t.dataset.p)) === 0 ? 1 : 0)) : t.value;
        if (t.dataset.p === "text" && dd.tool === "select") { const n = v.replace(/\s+/g, " ").trim(); if (!n || labels(dd).includes(n)) { t.value = dd.style.text; if (typeof toast === "function") toast(n ? `${n} is the name of other candles.` : "Selected candles need a name.", true); return; } setP(dd.style, "text", n); redraw(); return; }
        if (t.dataset.p === "text" && S.WRITTEN.includes(dd.tool)) { const n = cleanWords(v); if (!n) { t.value = dd.style.text; return; } setP(dd.style, "text", n); redraw(); return; }
        setP(dd.style, t.dataset.p, v); dd.template = null;
      }
      const typed = t.dataset.lv != null ? numberOf(t.value) : t.dataset.pt != null ? numberOf(t.value, dd.points[+t.dataset.pt].p) : null;
      if (typed != null) {
        const why = !Number.isFinite(typed) ? "That is not a number." : t.dataset.pt != null ? wrongPrice(typed) : Math.abs(typed) > 1000 ? "A level is a small number, such as 0.618." : "";
        if (why) { refused = true; ddPaint(); if (t.value.trim() !== "" && typeof toast === "function") toast(`${why} The one before is back.`, true); return; } // an emptied number is not 0: the one before comes back
      }
      if (t.dataset.lv != null) { dd.style.levels[+t.dataset.lv].coeff = typed; t.value = typed; }
      if (t.dataset.lvc != null) dd.style.levels[+t.dataset.lvc].color = t.value;
      if (t.dataset.pt != null) {
        const i = +t.dataset.pt, P = dd.points;
        if (dd.tool !== "long" && dd.tool !== "short") { P[i].p = typed; t.value = +fmt(typed); }
        else {
          if (i === 0) { const lo = Math.min(P[1].p, P[2].p), hi = Math.max(P[1].p, P[2].p), gap = (hi - lo) * 0.02; P[0].p = Math.min(hi - gap, Math.max(lo + gap, typed)); if (P[3]) P[3].p = P[0].p; } // the entry stays between its stop and its target
          else P[i].p = onItsSide(dd, i, typed);
          ddPaint();
        }
      }
      if (t.dataset.vis) { dd.vis = dd.vis || {}; dd.vis[t.dataset.vis] = t.checked; }
      if (t.dataset.t === "on") ddPaint(); // enable or disable its color
      redraw(); paintMenu();
    });
    const ddClose = (keep) => {
      if (!dd) return;
      if (keep) { const before = JSON.stringify(list.map((x) => (x === dd ? ddBefore : x))), was = mine()[dd.tool] || null; if (JSON.stringify(toolStyle(dd)) !== JSON.stringify(toolStyle(ddBefore))) forNext(dd); commit(before, [dd.tool, was]); } // undo goes back to the drawings as they were before the dialog
      else { Object.keys(dd).forEach((k) => delete dd[k]); Object.assign(dd, ddBefore); redraw(); }
      dd = null; paintMenu(); if (dlg.open) dlg.close(); handsFree();
    };
    $("dtDlgOk").addEventListener("click", () => ddClose(true));
    for (const id of ["dtDlgCancel", "dtDlgClose"]) $(id).addEventListener("click", () => ddClose(false));
    // Enter in a field is Save, as in TradingView. A value that is refused keeps the dialog open
    let refused = false;
    dlg.addEventListener("keydown", (e) => {
      const f = e.target; if (e.key !== "Enter" || !dd || !f.matches || !f.matches("input[type=number], input[type=text]")) return;
      e.preventDefault(); refused = false; f.blur(); // the field's value goes in first
      if (refused) { const again = $(f.id); if (again) again.focus(); } else ddClose(true);
    });
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); ddClose(false); });
    $("dtDlgDefaults").addEventListener("click", () => { if (!dd) return; dd.style = Object.assign(clone(DEFAULTS[dd.tool]), dd.style.text !== undefined ? { text: dd.style.text } : {}); dd.template = null; ddPaint(); redraw(); paintMenu(); });
    const toHex = (c) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c || ""); return m ? "#" + [m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, "0")).join("") : /^#[0-9a-f]{6}$/i.test(c || "") ? c : "#000000"; };
    const alphaOf = (c) => { const m = /rgba\([^)]*,\s*([\d.]+)\)/.exec(c || ""); return m ? +m[1] : 1; };
    const withAlpha = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`;

    select("cursor");
    function setList(l) { endWriting(true); letGo(); list = dress(l); redraw(); paintMenu(); }
    function setMemory(m, c) { endWriting(true); flush(); ui.memory = m || null; return setCoin(c); }
    function tradeOf(d) { return tradePath(d, d.points[0], d.points[1], d.points[2], d.tool === "long" ? 1 : -1); }
    return { get showing() { return coming.size > 0 || going.length > 0; }, get inPicture() { return picturing; }, known, laterCount, pictured, putClaude, lengthOf, write, rename, zone, keepAsMine, clearClaude, named, reached: (d) => reached(d), byClaude, runOf: (d) => runOf(d), spanOf: (d) => spanOf(d), mark: (d, a, b) => mark(d, a, b), boundsOf: (d) => inPane(paneOf(d), () => { const P = pixelsOf(d).concat(handlesOf(d)); return { x1: Math.min(...P.map((q) => q.x)), x2: Math.max(...P.map((q) => q.x)) }; }), get keep() { return keep; }, set keep(on) { setKeep(on); }, get writing() { return !!writing; }, lookOf: (d) => positionLook(d), paintOrder: () => painted().map((d) => d.tool), measureOf: (d) => measure(d), setCoin, setList, sync, setMemory, tradeOf, select, place, pick, wear, lock, hide, askRemove, templatesOf, saveTemplate, deleteTemplate, restoreTemplates,
      nameOf: (d) => nameAt.get(d) || null, // where its name stood at the last paint
      at(x, y) { const r = el.getBoundingClientRect(), h = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom ? hit({ x: x - r.left, y: y - r.top }) : null; return h ? h.d : null; }, shownNow, chipBox: (d) => formOf(d).chip, get loaded() { return loaded; }, clear, showAll, get hovered() { return hoverD; }, get selected() { return selected; }, openSettings: (d) => openSettings(d), get hiddenCount() { return list.filter((d) => d.hidden).length; }, get snap() { return snap; }, get list() { return list; }, get tool() { return tool; }, get magnet() { return magnet; }, undo: doUndo, redo: doRedo };
  }

  return { attach, DEFAULTS, TEMPLATES, NAMES, defaultOf, newId, numberOf, box, keptNames, shelf };
})();
