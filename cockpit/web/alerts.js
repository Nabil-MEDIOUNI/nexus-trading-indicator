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
    pushInbox("alert", `${a.coin} reached ${fmtPrice(a.price)}`, `/chart#coin=${a.coin}`, a.name || "Price alert");
    if (window.Notification && Notification.permission === "granted") new Notification("Price alert", { body: text });
    beep(880, 0.25);
    changed();
    try { await api("POST", "/api/alerts/fired", { id: a.id, at: a.firedAt, price }); } catch (e) { /* kept in the page until the next load */ }
  }

  // ---- the notification centre (D150): every signal in one list behind the bell, newest first, with its link; the unseen counted.
  // Kept in this browser (a convenience: the signals themselves live on the server, the detector's rows and the journal's trades).
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const INBOX_KEY = "nexusInbox";
  let inbox = (() => { try { return (JSON.parse(localStorage.getItem(INBOX_KEY) || "[]") || []).map((x) => (x.read === undefined ? Object.assign(x, { read: !!x.seen }) : x)); } catch (e) { return []; } })(); // before D154 a seen one counts as read
  const saveInbox = () => { try { localStorage.setItem(INBOX_KEY, JSON.stringify(inbox.slice(0, 200))); } catch (e) { /* storage blocked */ } };
  // D154: a notification has a kind, a title (what happened), a detail line, a link to its place, its time, seen (the bell's count)
  // and read (the row's dot). Opening the centre clears the bell's count; a row is read when it is opened, or with Mark all read.
  function pushInbox(kind, text, href, detail) {
    inbox.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind, text, detail: detail || "", href: href || "", at: Date.now(), seen: false, read: false });
    inbox = inbox.slice(0, 200); saveInbox(); paintBell();
    const dlg = $("inboxDlg"); if (dlg && dlg.open) paintInbox();
  }
  const KINDS = { forming: ["setup", "i-hourglass"], expired: ["setup", "i-hourglass"], entry: ["setup", "i-clock"], active: ["setup", "i-pulse"], won: ["trade", "i-check"], lost: ["trade", "i-x"], closed: ["trade", "i-check"], alert: ["alert", "i-bell"] };
  const FILTERS = [["", "All"], ["unread", "Unread"], ["setup", "Setups"], ["trade", "Closed"], ["alert", "Alerts"]];
  let inboxFilter = "";
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const dayK = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }), dayL = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long" });
  const dayName = (t) => { const k = dayK.format(new Date(t)); return k === dayK.format(new Date()) ? "Today" : k === dayK.format(new Date(Date.now() - 864e5)) ? "Yesterday" : dayL.format(new Date(t)); };
  const icon = (id) => `<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  function inboxDialog() {
    let d = $("inboxDlg"); if (d) return d;
    d = document.createElement("dialog");
    d.id = "inboxDlg"; d.className = "lab-dlg inbox-dlg"; d.setAttribute("aria-labelledby", "inboxTitle");
    d.innerHTML = `<div class="inbox-head"><h2 id="inboxTitle">Notifications</h2><span class="inbox-n" id="inboxN" role="status"></span>
      <button type="button" class="icon-btn sm" id="inboxMute"></button>
      <button type="button" class="icon-btn sm" id="inboxRead" aria-label="Mark all read" data-tip="Mark all read">${icon("i-check")}</button>
      <button type="button" class="icon-btn sm" id="inboxClear" aria-label="Clear all" data-tip="Clear all">${icon("i-trash")}</button>
      <button type="button" class="icon-btn sm" id="inboxAlerts" aria-label="Price alerts" data-tip="Price alerts">${icon("i-bell")}</button>
      <button type="button" class="icon-btn sm" id="inboxClose" aria-label="Close" data-tip="Close (Esc)" data-tip-align="left">${icon("i-x")}</button></div>
      <div class="lab-seg inbox-seg" role="group" aria-label="Show" id="inboxSeg"></div><div class="inbox-body" id="inboxList"></div>`;
    document.body.appendChild(d);
    d.addEventListener("click", (e) => {
      const btn = e.target.closest("button"), id = btn && btn.id;
      if (e.target === d || id === "inboxClose") { d.close(); return; }
      if (id === "inboxAlerts") { d.close(); openDialog(); return; }
      if (id === "inboxMute") { setSounds(settings.sounds === false); return; }
      if (id === "inboxRead") { inbox.forEach((x) => { x.read = true; x.seen = true; }); saveInbox(); paintInbox(); paintBell(); return; }
      if (id === "inboxClear") { inbox = []; saveInbox(); paintInbox(); paintBell(); return; }
      const f = e.target.closest("[data-inbox-filter]"); if (f) { inboxFilter = f.dataset.inboxFilter; paintInbox(); return; }
      const x = e.target.closest("[data-inbox-drop]"); if (x) { inbox = inbox.filter((n) => n.id !== x.dataset.inboxDrop); saveInbox(); paintInbox(); paintBell(); return; }
      const a = e.target.closest("[data-inbox-id]");
      if (a) { const n = inbox.find((q) => q.id === a.dataset.inboxId); if (n) { n.read = true; saveInbox(); } if (a.matches("a[href]")) d.close(); else paintInbox(); } // the desk's link handler moves the page (main.js)
    });
    return d;
  }
  const kindOf = (x) => (KINDS[x.kind] || ["setup", "i-bell"]);
  function paintInbox() {
    const body = $("inboxList"); if (!body) return;
    const unread = inbox.filter((x) => !x.read).length;
    $("inboxN").textContent = unread ? `${unread} unread` : "";
    $("inboxSeg").innerHTML = FILTERS.map(([k, w]) => { const n = k === "unread" ? unread : k ? inbox.filter((x) => kindOf(x)[0] === k).length : inbox.length; return `<button type="button" data-inbox-filter="${k}" aria-pressed="${inboxFilter === k}">${w}${n ? ` <span class="n">${n}</span>` : ""}</button>`; }).join("");
    const list = inbox.filter((x) => (inboxFilter === "unread" ? !x.read : !inboxFilter || kindOf(x)[0] === inboxFilter));
    let day = "", html = "";
    for (const x of list) {
      const d = dayName(x.at); if (d !== day) { if (day) html += "</ul>"; day = d; html += `<h3 class="inbox-day">${esc(d)}</h3><ul class="inbox-list">`; }
      const inner = `<span class="inbox-ic">${icon(kindOf(x)[1])}</span><span class="inbox-t"><b>${esc(x.text)}</b>${x.detail ? `<span>${esc(x.detail)}</span>` : ""}</span><time>${esc(hm.format(new Date(x.at)))}</time>`;
      html += `<li class="${x.read ? "" : "unread"}">${x.href ? `<a href="${esc(x.href)}" data-inbox-id="${esc(x.id)}">${inner}</a>` : `<button type="button" data-inbox-id="${esc(x.id)}">${inner}</button>`}<button type="button" class="icon-btn sm inbox-x" data-inbox-drop="${esc(x.id)}" aria-label="Remove">${icon("i-x")}</button></li>`;
    }
    if (day) html += "</ul>";
    body.innerHTML = html || `<p class="inbox-empty">${inbox.length ? "Nothing here" : "No notifications"}</p>`;
    paintMute(); $("inboxRead").disabled = !unread; $("inboxClear").disabled = !inbox.length;
  }
  function openInbox() {
    const d = inboxDialog(); paintInbox();
    if (!d.open) d.showModal();
    inbox.forEach((x) => { x.seen = true; }); saveInbox(); paintBell();
  }
  // ---- the bell in the top bar
  function paintBell() {
    const b = $("alertsBtn"); if (!b) return;
    const n = armed().length, unseen = inbox.filter((x) => !x.seen).length;
    b.querySelector(".badge").textContent = unseen ? String(unseen) : "";
    b.classList.toggle("has-fired", unseen > 0);
    b.setAttribute("aria-label", `Notifications${unseen ? `, ${unseen} new` : ""}${n ? `, ${n} price alert${n === 1 ? "" : "s"} armed` : ""}`);
    b.dataset.tip = unseen ? `${unseen} new` : n ? `${n} alert${n === 1 ? "" : "s"} armed` : "Notifications";
  }
  function openDialog(pre) {
    const dlg = $("alertsDlg"); if (!dlg) return;
    dlgCoin = pre && pre.coin ? pre.coin : dlgCoin || (typeof ChartView !== "undefined" && ChartView.view ? ChartView.view.coin : "BTC");
    paintDialog(pre);
    if (!dlg.open) dlg.showModal();
    const f = $(pre && pre.focus === "name" ? "alertName" : "alertPrice"); if (f) { f.focus(); f.select(); } // D154: from the plus the price is known, the name is asked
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
    const btn = $("alertsBtn"); if (btn) btn.addEventListener("click", () => openInbox()); // D150: the bell is the notification centre, the price alerts one click in
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && dlg.open) dlg.close(); });
  }
  // ---- the setups the detector sees live (D143, 10.9): every 30 seconds the live findings; a new forming or entry state says so
  // with a toast and the beep (an entry with a notification too)
  const seenLive = new Set();
  let famRank = null; // D160: the families' ranks, to say each take once by its best reading
  let liveFirst = true;
  // ---- the trader's settings (D143, 10.10d): sounds, the coins watched and the setups active decide what is said out loud;
  // the Plan filters its coins by them. Settings saves them and says "nexus-settings"; the defaults until they are read.
  let settings = { sounds: true, coins: [], setups: [], riskPct: 1, account: { size: 5000, passPct: 10, floorPct: 6, dayStopR: 1 } };
  async function loadSettings() { try { settings = (await api("GET", "/api/settings")).settings || settings; } catch (e) { /* the defaults */ } return settings; }
  document.addEventListener("nexus-settings", (e) => { if (e.detail && e.detail.settings) { settings = e.detail.settings; paintMute(); } });
  const stem = (s) => String(s || "").toLowerCase().replace(/ \((forming|near)\)$/, "").replace(/,\s*target.*$/, "");
  // watched: the coin is among the coins watched (none picked: every coin) and the setup among the setups active (none: every one)
  function watched(f) {
    if ((settings.retired || []).includes(String(f.setup || "").replace(/ \(forming\)$/, "").split(", ")[0])) return false; // D157: a retired setup never alerts
    if (settings.coins && settings.coins.length && !settings.coins.includes(f.coin)) return false;
    if (settings.setups && settings.setups.length && !settings.setups.some((s) => stem(s) === stem(f.setup))) return false;
    return true;
  }
  async function pollLive() {
    try {
      const j = await api("GET", "/api/lab/findings?live=1&brief=1"), list = j.findings || [];
      const fresh = []; // D157: the trades that formed since the last check, said together
      // D160: one alert per take (one coin, one level at one moment): its best ranked reading; the others are said in the centre's row
      if (!famRank) { try { famRank = new Map(((await api("GET", "/api/edge/families")).families || []).map((x) => [x.family, x.rank])); } catch (e) { famRank = new Map(); } }
      const best = new Map();
      for (const f of list) { if (!(f.live && f.live.state === "forming") || !watched(f)) continue; const k = `${f.coin}|${f.touchAt || f.orderAt}`, r = famRank.get(String(f.setup || "").replace(/ \(forming\)$/, "").split(", ")[0]) || 1e9, g = best.get(k); if (!g || r < g.r) best.set(k, { id: f.id, r }); }
      // D154: every step of a detected trade, once: forming, waiting for entry, in trade, then won or lost; each links to its trade
      for (const f of list) {
        const st = f.live && f.live.state, R = f.result && Number.isFinite(f.result.R) ? f.result.R : null; if (!st) continue;
        const step = R != null ? (R > 0 ? "won" : "lost") : st;
        const key = `${f.id}|${step}`; if (seenLive.has(key)) continue;
        seenLive.add(key);
        // D156, the trader: "I only want the forming trades to alert": a new trade forming is news, its entry, fill, win or loss
        // close quietly (Live and Forward show them)
        // D166, the trader: "they just appear and then disappear": a setup that alerted as forming and ended without a trade says
        // so in the centre, quietly (no toast, no sound), with the reason, so nothing that alerted vanishes unsaid
        if (step === "expired" && !liveFirst && seenLive.has(`${f.id}|forming`)) { pushInbox("expired", `${f.coin} ${f.side === 1 ? "long" : "short"} no trade`, "/live/trade/" + encodeURIComponent(f.id), (f.live && f.live.why) || "The window ended before the turn closed"); continue; }
        if (liveFirst || !watched(f) || step !== "forming") continue; // what was already there when the page opened is not news either
        const k = `${f.coin}|${f.touchAt || f.orderAt}`; if (best.has(k) && best.get(k).id !== f.id) continue; // D160: one alert a take
        const who = `${f.coin} ${f.side === 1 ? "long" : "short"}`, fam = f.setup.replace(/ \(forming\)$/, "").split(", ")[0];
        const r = R == null ? "" : (R > 0 ? " +" : " ") + R.toFixed(2) + "R";
        const title = { forming: `${who} forming`, entry: `${who} waiting for entry`, active: `${who} in trade`, won: `${who} won${r}`, lost: `${who} lost${r}` }[step];
        const href = (step === "won" || step === "lost" ? "/forward/trade/" : "/live/trade/") + encodeURIComponent(f.id);
        pushInbox(step, title, href, fam);
        fresh.push({ title, fam, href });
      }
      if (fresh.length) announce(fresh);
      liveFirst = false;
      document.dispatchEvent(new CustomEvent("nexus-live", { detail: { list } }));
      return list;
    } catch (e) { return []; }
  }
  // D157, the trader: "dozens of setups occur, the beeping is annoying". Every trade still gets its own row in the centre, but a
  // check says its news once: one toast ("12 setups forming"), one desktop notification that replaces the last one (its tag), and
  // one sound, then 30 seconds of quiet (one check) before the next sound. The bell's mute is the Settings' Sounds switch.
  const QUIET_MS = 30000;
  let sounded = 0; // the sounds played, for the tests
  let lastSound = -Infinity;
  function announce(fresh) {
    const one = fresh.length === 1, head = one ? fresh[0].title : `${fresh.length} setups forming`;
    const body = one ? fresh[0].fam : fresh.slice(0, 4).map((x) => x.title.replace(/ forming$/, "")).join(", ") + (fresh.length > 4 ? ` and ${fresh.length - 4} more` : "");
    if (typeof toast === "function") toast(`${head}: ${body}`, false);
    if (window.Notification && Notification.permission === "granted") {
      try { const n = new Notification(head, { body, tag: "nexus-setups", renotify: false, silent: true }); n.onclick = () => { window.focus(); if (one) location.assign(fresh[0].href); else openInbox(); }; } catch (e) { /* not allowed here */ }
    }
    const now = Date.now();
    if (now - lastSound >= QUIET_MS && settings.sounds !== false) { lastSound = now; beep(); }
  }
  async function setSounds(on) {
    settings = Object.assign({}, settings, { sounds: !!on }); paintMute();
    try { const j = await api("POST", "/api/settings", { sounds: !!on }); if (j && j.settings) settings = j.settings; document.dispatchEvent(new CustomEvent("nexus-settings", { detail: { settings } })); } catch (e) { /* kept for this page */ }
    paintMute();
  }
  function paintMute() {
    const b = $("inboxMute"); if (!b) return;
    const on = settings.sounds !== false;
    b.setAttribute("aria-pressed", String(!on)); b.setAttribute("aria-label", on ? "Mute sounds" : "Turn sounds on"); b.dataset.tip = on ? "Mute sounds" : "Sounds are off";
    b.innerHTML = icon(on ? "i-volume" : "i-mute");
  }
  function beep(hz, secs) {
    if (settings.sounds === false) return; // Settings: sounds off
    sounded++;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)(), osc = ctx.createOscillator(), g = ctx.createGain();
      osc.frequency.value = hz || 660; osc.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(0.12, ctx.currentTime);
      osc.start(); osc.stop(ctx.currentTime + (secs || 0.2)); osc.onended = () => ctx.close();
    } catch (e) { /* audio blocked until the first click */ }
  }
  const start = () => { bind(); load(); loadSettings().then(pollLive); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  setInterval(pollLive, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) pollLive(); }); // D158: back to the tab, fresh at once
  return { get list() { return list; }, get loaded() { return loaded; }, get settings() { return settings; }, watched, armed, add, update, remove, openDialog, openInbox, pushInbox, get inbox() { return inbox; }, load, loadSettings, fmtPrice, pollLive, setSounds, get sounded() { return sounded; }, _onPrice: onPrice };
})();

// a window property too: a top level const is a global binding but not a property, and the pages test for window.NexusAlerts
window.NexusAlerts = NexusAlerts;
