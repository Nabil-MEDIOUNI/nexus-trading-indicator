// Price alerts (D143, Part 2 of the edge program), on every page: the list from the server, a Kraken ticker watch on the coins
// that have an armed alert, the crossing read from the live price (the alert fires when the price reaches its level from the
// side it was set on, or touches it), a toast, a desktop notification and the Journal's beep, the fired time saved. The top
// bar's bell shows how many are armed and opens the list, where an alert is added, edited or deleted. The chart draws the open
// coin's armed alerts as price lines and offers "Add alert here" on a right click (chart-view.js).
//
//   NexusAlerts.list                 the alerts (armed and fired), newest first
//   NexusAlerts.armed(coin)          the armed ones of a coin
//   NexusAlerts.add({ coin, price, name })   NexusAlerts.update(id, { price, name })   NexusAlerts.remove(id)
//   NexusAlerts.openDialog({ coin, price })  the list, with a new alert prefilled when given
//   document event "nexus-alerts"    after any change (the chart and the bell listen)
const NexusAlerts = (function () {
  const $ = (id) => document.getElementById(id);
  let list = [], feed = null, lastPrice = new Map(), loaded = false, dlgCoin = null;
  const api = async (method, path, body) => {
    const r = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.statusText);
    return j;
  };
  const changed = () => { paintBell(); document.dispatchEvent(new CustomEvent("nexus-alerts", { detail: { list } })); watch(); };
  const armed = (coin) => list.filter((a) => !a.firedAt && (!coin || a.coin === coin));
  const fmtPrice = (p) => (p >= 1000 ? p.toLocaleString("en-US", { maximumFractionDigits: 2 }) : p >= 1 ? p.toFixed(4).replace(/0+$/, "").replace(/\.$/, "") : p.toPrecision(4));

  async function load() {
    try { list = (await api("GET", "/api/alerts")).alerts || []; loaded = true; } catch (e) { list = []; }
    changed();
  }
  async function add(a) { const j = await api("POST", "/api/alerts", a); list = [j.alert].concat(list.filter((x) => x.id !== j.alert.id)); changed(); return j.alert; }
  async function update(id, a) { const old = list.find((x) => x.id === id); if (!old) return null; const j = await api("POST", "/api/alerts", Object.assign({}, old, a, { id })); list = list.map((x) => (x.id === id ? j.alert : x)); changed(); return j.alert; }
  async function remove(id) { await api("POST", "/api/alerts/delete", { id }); list = list.filter((x) => x.id !== id); changed(); }

  // ---- the watch: one ticker subscription per coin with an armed alert
  function watch() {
    const coins = [...new Set(armed().map((a) => a.coin))];
    if (!coins.length) { if (feed) feed.setWatch([]); return; }
    if (!feed && typeof KrakenFeed !== "undefined") feed = KrakenFeed.create({ onPrice, onState() {} });
    if (feed) feed.setWatch(coins);
  }
  function onPrice(coin, price) {
    const prev = lastPrice.get(coin);
    lastPrice.set(coin, price);
    for (const a of armed(coin)) {
      // the side the alert was set on: the price at the time it was set (or the first price seen) says which; it fires when the
      // price reaches the level from that side, or touches it
      const from = a.fromPrice != null ? a.fromPrice : prev != null ? prev : null;
      if (from == null) { a.fromPrice = price; continue; }
      const crossed = (from <= a.price && price >= a.price) || (from >= a.price && price <= a.price);
      if (crossed) fire(a, price);
    }
  }
  async function fire(a, price) {
    a.firedAt = Date.now(); a.firedPrice = price;
    const text = `${a.coin} reached ${fmtPrice(a.price)}${a.name ? ": " + a.name : ""}`;
    if (typeof toast === "function") toast("Alert: " + text, false);
    if (window.Notification && Notification.permission === "granted") new Notification("Price alert", { body: text });
    beep(880, 0.25);
    changed();
    try { await api("POST", "/api/alerts/fired", { id: a.id, at: a.firedAt, price }); } catch (e) { /* kept in the page until the next load */ }
  }

  // ---- the bell in the top bar and the list dialog
  function paintBell() {
    const b = $("alertsBtn"); if (!b) return;
    const n = armed().length, fired = list.filter((a) => a.firedAt && !a.seen).length;
    b.querySelector(".badge").textContent = n ? String(n) : "";
    b.classList.toggle("has-fired", fired > 0);
    b.setAttribute("aria-label", n ? `${n} price alert${n === 1 ? "" : "s"} armed` : "Price alerts");
    b.dataset.tip = n ? `${n} alert${n === 1 ? "" : "s"} armed` : "Price alerts";
  }
  function openDialog(pre) {
    const dlg = $("alertsDlg"); if (!dlg) return;
    dlgCoin = pre && pre.coin ? pre.coin : dlgCoin || (window.ChartView && ChartView.view ? ChartView.view.coin : "BTC");
    paintDialog(pre);
    if (!dlg.open) dlg.showModal();
    const f = $("alertPrice"); if (f) { f.focus(); f.select(); }
  }
  function paintDialog(pre) {
    const dlg = $("alertsDlg"), coins = (window.NexusMarket && NexusMarket.WATCHLIST) || ["BTC", "ETH", "SOL", "XRP", "DOGE", "LTC", "ADA", "ALGO", "BNB", "DOT", "JUP", "ATOM", "CRV", "LINK", "JTO"];
    const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const rows = list.map((a) => `<li class="alert-row${a.firedAt ? " fired" : ""}" data-id="${esc(a.id)}"><span class="coin">${esc(a.coin)}</span><span class="price">${esc(fmtPrice(a.price))}</span><span class="nm">${esc(a.name || "")}</span><span class="pill ${a.firedAt ? "done" : "on"}">${a.firedAt ? "Fired " + new Date(a.firedAt).toLocaleString("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Armed"}</span><button type="button" class="btn sm plain" data-alert-edit="${esc(a.id)}">Edit</button><button type="button" class="btn sm plain danger" data-alert-del="${esc(a.id)}">Delete</button></li>`).join("");
    dlg.innerHTML = `<form method="dialog" class="alert-form" id="alertForm"><h3>Price alerts</h3>
      <p class="k">An alert fires when the live price reaches its level, with a sound and a notification, on every page.</p>
      <div class="alert-new"><label>Coin <select id="alertCoin">${coins.map((c) => `<option${c === dlgCoin ? " selected" : ""}>${c}</option>`).join("")}</select></label>
        <label>Price <input id="alertPrice" type="number" step="any" min="0" required value="${pre && pre.price != null ? esc(+(+pre.price).toPrecision(8)) : ""}"></label>
        <label>Name <input id="alertName" type="text" maxlength="60" placeholder="PDH, Asia high, the 0.5" value="${esc((pre && pre.name) || "")}"></label>
        <input type="hidden" id="alertId" value="${esc((pre && pre.id) || "")}">
        <button type="submit" class="btn primary" id="alertSave">${pre && pre.id ? "Save" : "Set alert"}</button></div>
      <ul class="alert-list" id="alertList">${rows || '<li class="lab-empty">No alerts yet. Right click the chart at a price, or set one here.</li>'}</ul>
      <div class="lab-dlg-btns"><button type="button" class="btn" id="alertClose">Close</button></div></form>`;
    for (const a of list) if (a.firedAt) a.seen = true;
    paintBell();
  }
  function bind() {
    const dlg = $("alertsDlg"); if (!dlg) return;
    dlg.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = $("alertId").value, coin = $("alertCoin").value, price = +$("alertPrice").value, name = $("alertName").value.trim();
      if (!(price > 0)) return;
      try { if (id) await update(id, { coin, price, name }); else await add({ coin, price, name }); paintDialog({ coin }); } catch (err) { if (typeof toast === "function") toast("Not saved: " + err.message, true); }
    });
    dlg.addEventListener("click", async (e) => {
      const ed = e.target.closest("[data-alert-edit]"), del = e.target.closest("[data-alert-del]"), close = e.target.closest("#alertClose");
      if (ed) { const a = list.find((x) => x.id === ed.dataset.alertEdit); if (a) paintDialog({ id: a.id, coin: a.coin, price: a.price, name: a.name }); }
      else if (del) { try { await remove(del.dataset.alertDel); paintDialog({ coin: dlgCoin }); } catch (err) { if (typeof toast === "function") toast("Not deleted: " + err.message, true); } }
      else if (close) dlg.close();
      else if (e.target === dlg) dlg.close();
    });
    const btn = $("alertsBtn"); if (btn) btn.addEventListener("click", () => openDialog());
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && dlg.open) dlg.close(); });
  }
  // ---- the setups the detector sees live (D143, 10.9): every 30 seconds the live findings; a new forming or entry state says so
  // with a toast and the beep (an entry with a notification too)
  const seenLive = new Set();
  let liveFirst = true;
  // ---- the trader's settings (D143, 10.10d): sounds, the coins watched and the setups active decide what is said out loud;
  // the Plan filters its coins by them. Settings saves them and says "nexus-settings"; the defaults until they are read.
  let settings = { sounds: true, coins: [], setups: [], riskPct: 1, account: { size: 5000, passPct: 10, floorPct: 6, dayStopR: 1 } };
  async function loadSettings() { try { settings = (await api("GET", "/api/settings")).settings || settings; } catch (e) { /* the defaults */ } return settings; }
  document.addEventListener("nexus-settings", (e) => { if (e.detail && e.detail.settings) settings = e.detail.settings; });
  const stem = (s) => String(s || "").toLowerCase().replace(/ \(forming\)$/, "").replace(/,\s*target.*$/, "");
  // watched: the coin is among the coins watched (none picked: every coin) and the setup among the setups active (none: every one)
  function watched(f) {
    if (settings.coins && settings.coins.length && !settings.coins.includes(f.coin)) return false;
    if (settings.setups && settings.setups.length && !settings.setups.some((s) => stem(s) === stem(f.setup))) return false;
    return true;
  }
  async function pollLive() {
    try {
      const j = await api("GET", "/api/lab/findings?live=1"), list = j.findings || [];
      for (const f of list) {
        const st = f.live && f.live.state; if (!st || st === "closed" || st === "active") continue;
        const key = `${f.id}|${st}`; if (seenLive.has(key)) continue;
        seenLive.add(key);
        if (liveFirst || !watched(f)) continue; // what was already there when the page opened is not news, nor a coin or setup not watched
        const text = `${st === "forming" ? "Forming" : "Entry"}: ${f.coin} ${f.side === 1 ? "buy" : "sell"}, ${f.setup.replace(/ \(forming\)$/, "")}`;
        if (typeof toast === "function") toast(text, false);
        if (st === "entry" && window.Notification && Notification.permission === "granted") new Notification("Setup entry", { body: text });
        beep();
      }
      liveFirst = false;
      document.dispatchEvent(new CustomEvent("nexus-live", { detail: { list } }));
      return list;
    } catch (e) { return []; }
  }
  function beep(hz, secs) {
    if (settings.sounds === false) return; // Settings: sounds off
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)(), osc = ctx.createOscillator(), g = ctx.createGain();
      osc.frequency.value = hz || 660; osc.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.12, ctx.currentTime);
      osc.start(); osc.stop(ctx.currentTime + (secs || 0.2)); osc.onended = () => ctx.close();
    } catch (e) { /* audio blocked until the first click */ }
  }
  const start = () => { bind(); load(); loadSettings().then(pollLive); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  setInterval(pollLive, 30000);
  return { get list() { return list; }, get loaded() { return loaded; }, get settings() { return settings; }, watched, armed, add, update, remove, openDialog, load, loadSettings, fmtPrice, pollLive, _onPrice: onPrice };
})();

// a window property too: a top level const is a global binding but not a property, and the pages test for window.NexusAlerts
window.NexusAlerts = NexusAlerts;
