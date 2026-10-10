// The Chart's watchlist (D91, docs/cockpit.md 0.11 B): TradingView's right panel. The 15 coins in Majors and Rest (the research's
// coin groups), each row the coin, the last price, the 24h change and the 24h volume from Kraken's ticker; a click opens the
// coin on the chart, Up and Down move through the list, a header sorts it. The panel is 300px wide, 220 to 480 by dragging its
// edge (or the arrow keys on it), a double click puts it back; Alt+B folds it. Width, fold and sort are kept in this browser.
const WatchList = (function () {
  const MAJORS = ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO"];
  const KEY = "nexusWatchlist", W = { min: 220, std: 300, max: 480 };
  const $ = (id) => document.getElementById(id);
  const coins = typeof WATCHLIST !== "undefined" ? WATCHLIST : MAJORS;
  const groups = [["Majors", coins.filter((c) => MAJORS.includes(c))], ["Rest", coins.filter((c) => !MAJORS.includes(c))]];
  const live = new Map(); // coin -> { last, change, volume }
  let st = { w: W.std, open: true, sort: null, dir: 1 }, feed = null, shown = false;
  try { st = Object.assign(st, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* storage blocked: the defaults */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage blocked */ } };
  const clamp = (w) => Math.round(Math.min(W.max, Math.max(W.min, w)));

  const price = (p) => (p == null ? "" : p >= 1000 ? p.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : p >= 1 ? p.toFixed(4) : p.toPrecision(4));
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
    return `<tr data-coin="${c}"${c === current() ? ' aria-current="true"' : ""}><th scope="row"><button type="button" class="wl-coin" data-coin="${c}">${c}<span class="q">USD</span></button></th><td class="num" data-k="last">${price(d.last)}</td><td class="num ${cls}" data-k="change">${pct(d.change)}</td><td class="num k" data-k="volume">${vol(d.volume)}</td></tr>`;
  }
  function paint() {
    const el = $("wlTable"); if (!el) return;
    const head = SORTS.map(([k, t]) => `<th scope="col" class="${k === "coin" ? "" : "num"}"${st.sort === k ? ` aria-sort="${st.dir > 0 ? "ascending" : "descending"}"` : ""}><button type="button" data-sort="${k}">${t}</button></th>`).join("");
    el.innerHTML = `<thead><tr>${head}</tr></thead>` + groups.map(([g, list]) => `<tbody><tr class="wl-sec"><th scope="rowgroup" colspan="4">${g}</th></tr>${order(list).map(row).join("")}</tbody>`).join("");
  }
  function update(coin, d) { // one row in place, with a short flash on a new price (no flash when motion is reduced)
    const prev = live.get(coin), next = { last: +d.last, change: Number.isFinite(+d.change_pct) ? +d.change_pct : prev && prev.change, volume: Number.isFinite(+d.volume) && Number.isFinite(+d.vwap) ? +d.volume * +d.vwap : prev && prev.volume };
    next.high = Number.isFinite(+d.high) ? +d.high : prev && prev.high; next.low = Number.isFinite(+d.low) ? +d.low : prev && prev.low;
    live.set(coin, next);
    if (coin === current()) strip(coin);
    const tr = document.querySelector(`#wlTable tr[data-coin="${coin}"]`); if (!tr) return;
    if (st.sort && st.sort !== "coin") { paint(); return; } // the order may change
    tr.querySelector('[data-k="last"]').textContent = price(next.last);
    const ch = tr.querySelector('[data-k="change"]'); ch.textContent = pct(next.change); ch.className = `num ${next.change > 0 ? "up" : next.change < 0 ? "down" : ""}`;
    tr.querySelector('[data-k="volume"]').textContent = vol(next.volume);
    if (prev && prev.last !== next.last) { tr.classList.remove("flash-up", "flash-down"); void tr.offsetWidth; tr.classList.add(next.last > prev.last ? "flash-up" : "flash-down"); }
  }
  function strip(coin) { // the market strip over the chart (D95): the coin on the chart, from the same ticker as the list
    const d = live.get(coin || current()), set = (id, v, cls) => { const e = $(id); if (!e) return; e.textContent = v; if (cls !== undefined) e.className = cls; };
    set("mkLast", d && d.last != null ? price(d.last) : "");
    set("mkChange", d && d.change != null ? pct(d.change) : "", d && d.change > 0 ? "up" : d && d.change < 0 ? "down" : "");
    set("mkHigh", d && d.high != null ? price(d.high) : ""); set("mkLow", d && d.low != null ? price(d.low) : "");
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
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.coin) { const c = b.dataset.coin; if (c !== current()) { $("cvCoin").value = c; $("cvCoin").dispatchEvent(new Event("change")); } paint(); const n = document.querySelector(`#wlTable .wl-coin[data-coin="${c}"]`); if (n) n.focus(); return; }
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
    grip.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; e.preventDefault(); from = { x: e.clientX, w: clamp(st.w) }; grip.setPointerCapture(e.pointerId); document.body.classList.add("lab-resizing"); });
    grip.addEventListener("pointermove", (e) => { if (from) setWidth(from.w - (e.clientX - from.x), false); }); // the panel is on the right: dragging left widens it
    const end = () => { if (!from) return; from = null; document.body.classList.remove("lab-resizing"); keep(); };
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
    get state() { return Object.assign({}, st); },
  };
})();
