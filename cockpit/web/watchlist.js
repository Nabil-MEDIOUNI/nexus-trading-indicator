// The Chart's watchlist: TradingView's right panel. Every market of engine/markets.js in three
// groups (Majors, Coins, Commodities and indices), each price at the market's own Kraken decimals, each row the coin, the last price, the 24h change and the 24h volume from Kraken's ticker; a click opens the
// coin on the chart, Up and Down move through the list, a header sorts it. The panel is 300px wide, 220 to 480 by dragging its
// edge (or the arrow keys on it), a double click puts it back; Alt+B folds it. Width, fold and sort are kept in this browser.
const WatchList = (function () {
  const MAJORS = ["BTC", "ETH", "SOL", "XRP", "BNB", "DOGE", "ADA", "TRX", "LINK", "LTC", "BCH"]; // by size, BTC first
  const KEY = "nexusWatchlist", W = { min: 220, std: 300, max: 480 };
  const $ = (id) => document.getElementById(id);
  const coins = typeof WATCHLIST !== "undefined" ? WATCHLIST : MAJORS;
  const MK = typeof NexusMarkets !== "undefined" ? NexusMarkets : null;
  const isFut = (c) => !!(MK && MK.isFutures(c));
  // the groups of engine/markets.js (2026-11-15, the trader: "better separation titles, more meaningful"): Majors by size,
  // the rest by name
  const groupOf = (c) => (MK && MK.BY_COIN[c] && MK.BY_COIN[c].group) || (MAJORS.includes(c) ? "Majors" : "Altcoins");
  const groups = (MK ? MK.GROUPS : ["Majors", "Altcoins"]).map((g) => [g, g === "Majors" ? MAJORS.filter((c) => coins.includes(c)) : coins.filter((c) => groupOf(c) === g)]).filter(([, list]) => list.length);
  const live = new Map(); // coin -> { last, change, volume }
  let st = { w: W.std, open: true, sort: null, dir: 1 }, feed = null, shown = false;
  try { st = Object.assign(st, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* storage blocked: the defaults */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage blocked */ } };
  const clamp = (w) => Math.round(Math.min(W.max, Math.max(W.min, w)));

  // the price at the decimals the prop platform shows for the market (BTC 65,456.5, DOGE 0.05910, BONK 0.000002390)
  const decimalsOf = (c) => (MK && MK.BY_COIN[c] && Number.isInteger(MK.BY_COIN[c].decimals) ? MK.BY_COIN[c].decimals : null);
  const price = (p, c) => {
    if (p == null || !Number.isFinite(p)) return "";
    const d = decimalsOf(c);
    if (d == null) return p >= 1000 ? p.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : p >= 1 ? p.toFixed(4) : p.toPrecision(4);
    return p.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  const pct = (c) => (c == null ? "" : `${c > 0 ? "+" : ""}${c.toFixed(2)}%`);
  const vol = (v) => (v == null ? "" : "$" + new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v));
  const current = () => ($("cvCoin") ? $("cvCoin").value : "");

  const SORTS = [["coin", "Coin"], ["last", "Last"], ["change", "Chg %"], ["volume", "Vol 24h"]];
  function order(list) {
    if (!st.sort) return list;
    const v = (c) => (st.sort === "coin" ? c : (live.get(c) || {})[st.sort]);
    return [...list].sort((a, b) => { const x = v(a), y = v(b); if (x == null) return 1; if (y == null) return -1; return (x > y ? 1 : x < y ? -1 : 0) * st.dir; });
  }
  function row(c) {
    const d = live.get(c) || {}, cls = d.change > 0 ? "up" : d.change < 0 ? "down" : "";
    return `<tr data-coin="${c}"${c === current() ? ' aria-current="true"' : ""}><th scope="row"><button type="button" class="wl-coin" data-coin="${c}">${c}<span class="q">USD</span></button></th><td class="num" data-k="last">${price(d.last, c)}</td><td class="num ${cls}" data-k="change">${pct(d.change)}</td><td class="num k" data-k="volume">${vol(d.volume)}</td></tr>`;
  }
  function paint() {
    const el = $("wlTable"); if (!el) return;
    const head = SORTS.map(([k, t]) => `<th scope="col" class="${k === "coin" ? "" : "num"}"${st.sort === k ? ` aria-sort="${st.dir > 0 ? "ascending" : "descending"}"` : ""}><button type="button" data-sort="${k}">${t}</button></th>`).join("");
    el.innerHTML = `<thead><tr>${head}</tr></thead>` + groups.map(([g, list]) => `<tbody><tr class="wl-sec"><th scope="rowgroup" colspan="4">${g}</th></tr>${order(list).map(row).join("")}</tbody>`).join("");
  }
  // 2026-11-15, 73 markets: the tickers come in bursts (66 snapshots when the chart opens). Each one is kept at once and the
  // rows are written once a frame: one paint when sorted, else the changed rows only, with one layout pass for all flashes
  const dirty = new Map(); // coin -> previous last price
  let queued = 0;
  function update(coin, d) {
    const prev = live.get(coin), next = { last: +d.last, change: Number.isFinite(+d.change_pct) ? +d.change_pct : prev && prev.change, volume: Number.isFinite(+d.volume) && Number.isFinite(+d.vwap) ? +d.volume * +d.vwap : prev && prev.volume };
    next.high = Number.isFinite(+d.high) ? +d.high : prev && prev.high; next.low = Number.isFinite(+d.low) ? +d.low : prev && prev.low;
    live.set(coin, next);
    if (!dirty.has(coin)) dirty.set(coin, prev ? prev.last : null);
    if (!queued) queued = (typeof requestAnimationFrame === "function" && !document.hidden ? requestAnimationFrame : (f) => setTimeout(f, 16))(flush);
  }
  function flush() {
    queued = 0;
    const todo = [...dirty]; dirty.clear();
    if (todo.some(([c]) => c === current())) strip(current());
    if (st.sort && st.sort !== "coin") { paint(); return; } // the order may change: one paint for the whole burst
    const flashes = [];
    for (const [coin, was] of todo) {
      const tr = document.querySelector(`#wlTable tr[data-coin="${coin}"]`); if (!tr) continue;
      const next = live.get(coin);
      tr.querySelector('[data-k="last"]').textContent = price(next.last, coin);
      const ch = tr.querySelector('[data-k="change"]'); ch.textContent = pct(next.change); ch.className = `num ${next.change > 0 ? "up" : next.change < 0 ? "down" : ""}`;
      tr.querySelector('[data-k="volume"]').textContent = vol(next.volume);
      if (was != null && was !== next.last) { tr.classList.remove("flash-up", "flash-down"); flashes.push([tr, next.last > was ? "flash-up" : "flash-down"]); }
    }
    if (flashes.length) { void flashes[0][0].offsetWidth; for (const [tr, cls] of flashes) tr.classList.add(cls); } // one layout pass restarts every flash
  }
  // in a replay of the live chart (chart-view.js) the strip shows the replay's own last close and none of today's numbers, and
  // the list says that its prices are live ones
  let past = null; // { coin, close } of the replay, null on the live chart
  function replay(now) {
    if (now === past || (now && past && now.coin === past.coin && now.close === past.close)) return;
    const was = past; past = now;
    if ((was == null) !== (past == null)) { const s = $("cvStrip"), n = $("wlNow"); if (s) s.classList.toggle("in-replay", past != null); if (n) n.hidden = past == null; }
    strip();
  }
  function strip(coin) { // the market strip over the chart: the coin on the chart, from the same ticker as the list
    const d = live.get(coin || current()), set = (id, v, cls) => { const e = $(id); if (!e) return; e.textContent = v; if (cls !== undefined) e.className = cls; };
    const sc = coin || current();
    if (past != null) { set("mkLast", past.coin === sc ? price(past.close, sc) : ""); set("mkChange", "", ""); for (const id of ["mkHigh", "mkLow", "mkVol"]) set(id, ""); return; }
    set("mkLast", d && d.last != null ? price(d.last, sc) : "");
    set("mkChange", d && d.change != null ? pct(d.change) : "", d && d.change > 0 ? "up" : d && d.change < 0 ? "down" : "");
    set("mkHigh", d && d.high != null ? price(d.high, sc) : ""); set("mkLow", d && d.low != null ? price(d.low, sc) : "");
    set("mkVol", d && d.volume != null ? vol(d.volume) : "");
  }
  function layout() {
    const side = $("cvSide"), tab = $("chartTab"); if (!side || !tab) return;
    tab.style.setProperty("--wl-w", st.open ? `${clamp(st.w)}px` : "40px");
    side.classList.toggle("folded", !st.open);
    const g = $("wlGrip"); if (g) { g.setAttribute("aria-valuenow", String(clamp(st.w))); g.hidden = !st.open; }
    const f = $("wlFold"); if (f) { f.setAttribute("aria-expanded", String(st.open)); f.setAttribute("aria-label", st.open ? "Fold the watchlist (Alt+B)" : "Open the watchlist (Alt+B)"); }
    const body = $("wlScroll"); if (body) body.hidden = !st.open;
  }
  const setWidth = (w, save) => { st.w = clamp(w); layout(); if (save) keep(); };
  const fold = (open) => { st.open = open == null ? !st.open : open; layout(); keep(); };

  function wire() {
    const side = $("cvSide"); if (!side || side.dataset.wired) return; side.dataset.wired = "1";
    const sel = $("cvCoin"); if (sel) sel.addEventListener("change", () => strip()); // another coin on the chart: its strip
    side.addEventListener("click", (e) => {
      // the whole row opens its coin, as on TradingView (2026-11-18: only the name did, for a click the mouse did not make, a
      // screen reader's or a test's, on the price, the change or the volume). The name's button stays the keyboard's way in
      const b = e.target.closest("button"), tr = !b || b.dataset.coin ? e.target.closest("#wlTable tbody tr[data-coin]") : null;
      if (tr) { const c = tr.dataset.coin; if (c !== current()) { $("cvCoin").value = c; $("cvCoin").dispatchEvent(new Event("change")); } paint(); const n = document.querySelector(`#wlTable .wl-coin[data-coin="${c}"]`); if (n) n.focus(); return; }
      if (!b) return;
      if (b.dataset.sort) { const k = b.dataset.sort; if (st.sort === k) { if (st.dir > 0) st.dir = -1; else { st.sort = null; st.dir = 1; } } else { st.sort = k; st.dir = k === "coin" ? 1 : -1; } keep(); paint(); const h = document.querySelector(`#wlTable [data-sort="${k}"]`); if (h) h.focus(); return; }
      if (b.id === "wlFold") fold();
    });
    side.addEventListener("keydown", (e) => { // Up and Down move through the coins and open each, as on TradingView
      const b = e.target.closest && e.target.closest(".wl-coin"); if (!b || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
      const all = [...document.querySelectorAll("#wlTable .wl-coin")], i = all.indexOf(b), n = all[i + (e.key === "ArrowDown" ? 1 : -1)];
      if (n) { e.preventDefault(); n.click(); }
    });
    const grip = $("wlGrip");
    let from = null;
    grip.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; e.preventDefault(); from = { x: e.clientX, w: clamp(st.w) }; grip.setPointerCapture(e.pointerId); document.body.classList.add("review-resizing"); });
    grip.addEventListener("pointermove", (e) => { if (from) setWidth(from.w - (e.clientX - from.x), false); }); // the panel is on the right: dragging left widens it
    const end = () => { if (!from) return; from = null; document.body.classList.remove("review-resizing"); keep(); };
    grip.addEventListener("pointerup", end); grip.addEventListener("pointercancel", end);
    grip.addEventListener("dblclick", () => setWidth(W.std, true));
    grip.addEventListener("keydown", (e) => { const d = e.key === "ArrowLeft" ? 16 : e.key === "ArrowRight" ? -16 : 0; if (d) { e.preventDefault(); setWidth(st.w + d, true); } });
    document.addEventListener("keydown", (e) => { if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "b" || e.key === "B") && shown) { e.preventDefault(); fold(); } });
    $("cvCoin").addEventListener("change", () => { if (shown) paint(); });
  }
  return {
    show() {
      shown = true; wire(); layout(); paint();
      if (!feed && typeof KrakenFeed !== "undefined") feed = KrakenFeed.create({ onTicker: update, onPrice() {}, onState() {} });
      if (feed) feed.setWatch(coins); // only while the Chart is on screen
    },
    hide() { shown = false; if (feed) feed.setWatch([]); },
    replay,
    get state() { return Object.assign({}, st); },
  };
})();
