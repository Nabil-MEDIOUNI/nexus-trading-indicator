// Price alerts, on every page: the list from the server, a Kraken ticker watch on the coins
// that have an armed alert, the crossing read from the live price (the alert fires when the price reaches its level from the
// side it was set on, or touches it), a toast, a desktop notification and a beep, the fired time saved. The top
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
  const FT = window.NexusFormingText; // a one-order card's words, the server's own (web/forming-text.js)
  const AH = window.NexusAlertHours; // the trader's alert hours, the server's own rule (web/alert-hours.js)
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
    // alerts that could not be read keep the last list (they still fire) and are asked again in 30 seconds, never
    // taken as none
    try { list = (await api("GET", "/api/alerts")).alerts || []; loaded = true; } catch (e) { setTimeout(load, 30000); }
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
  // an alert the server fired (it checks them with no page open, every 10 seconds) is said here once, as one fired here
  async function syncFired() {
    if (!list.some((a) => !a.firedAt)) return;
    let fresh; try { fresh = (await api("GET", "/api/alerts")).alerts || []; } catch (e) { return; }
    const was = new Map(list.map((a) => [a.id, a]));
    for (const a of fresh) { const o = was.get(a.id); if (a.firedAt && o && !o.firedAt) say(a); }
    list = fresh; changed();
  }
  function say(a) {
    const text = `${a.coin} reached ${fmtPrice(a.price)}${a.name ? ": " + a.name : ""}`;
    // on a day with no name no market is named: the bell keeps it for later, and only its sound is heard
    if (typeof ChartView !== "undefined" && ChartView.nameless) { pushInbox("alert", `${a.coin} reached ${fmtPrice(a.price)}`, `/chart#coin=${a.coin}`, a.name || "Price alert"); if (!document.hidden) beep(880, 0.25); return; }
    if (typeof toast === "function") toast("Alert: " + text, false);
    pushInbox("alert", `${a.coin} reached ${fmtPrice(a.price)}`, `/chart#coin=${a.coin}`, a.name || "Price alert");
    if (document.hidden) return; // the server rings the computer for a hidden page
    if (window.Notification && Notification.permission === "granted") new Notification("Price alert", { body: text });
    beep(880, 0.25);
  }
  async function fire(a, price) {
    a.firedAt = Date.now(); a.firedPrice = price;
    say(a);
    changed();
    try { await api("POST", "/api/alerts/fired", { id: a.id, at: a.firedAt, price }); } catch (e) { /* kept in the page until the next load */ }
  }

  // ---- the notification centre: every signal in one list behind the bell, newest first, with its link; the unseen counted.
  // Kept in this browser (a convenience: the signals themselves live on the server, the detector's rows).
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const INBOX_KEY = "nexusInbox";
  let inbox = (() => { try { return (JSON.parse(localStorage.getItem(INBOX_KEY) || "[]") || []).map((x) => (x.read === undefined ? Object.assign(x, { read: !!x.seen }) : x)); } catch (e) { return []; } })(); // before then a seen one counts as read
  const saveInbox = () => { try { localStorage.setItem(INBOX_KEY, JSON.stringify(inbox.slice(0, 200))); } catch (e) { /* storage blocked */ } };
  // a notification has a kind, a title (what happened), a detail line, a link to its place, its time, seen (the bell's count)
  // and read (the row's dot). Opening the centre clears the bell's count; a row is read when it is opened, or with Mark all read.
  function pushInbox(kind, text, href, detail) {
    inbox.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), kind, text, detail: detail || "", href: href || "", at: Date.now(), seen: false, read: false });
    inbox = inbox.slice(0, 200); saveInbox(); paintBell();
    const dlg = $("inboxDlg"); if (dlg && dlg.open) paintInbox();
  }
  // the trader: "improve the alerts content and icons": each kind its own icon and colour (the row's icon carries the kind)
  const KINDS = { forming: ["setup", "i-hourglass"], expired: ["setup", "i-x"], entry: ["setup", "i-clock"], active: ["setup", "i-pulse"], won: ["trade", "i-check"], lost: ["trade", "i-x"], closed: ["trade", "i-check"], stopped: ["trade", "i-pause"], alert: ["alert", "i-bell"] };
  // the empty states of the inbox and the price alerts, each written once (ui-kit.js emptyState draws them). The Chart's
  // Alerts panel shows the same one (chart-desk.js reads NexusAlerts.EMPTY)
  const EMPTY = {
    inbox: { icon: "bell", title: "No notifications", text: "Price alerts that fire show here, and a system's setups and trades once you have one." },
    inboxFiltered: { icon: "filter", title: "No notification of this kind", text: "All shows every notification." },
    alerts: { icon: "bell", title: "No price alert", text: "Each alert set at a price shows here. A right click on the chart sets one too." },
  };
  const FILTERS = [["", "All"], ["unread", "Unread"], ["setup", "Setups"], ["trade", "Closed"], ["alert", "Alerts"]];
  let inboxFilter = "";
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const dayK = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }), dayL = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long" });
  const dayName = (t) => { const k = dayK.format(new Date(t)); return k === dayK.format(new Date()) ? "Today" : k === dayK.format(new Date(Date.now() - 864e5)) ? "Yesterday" : dayL.format(new Date(t)); };
  const icon = (id) => `<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  function inboxDialog() {
    let d = $("inboxDlg"); if (d) return d;
    d = document.createElement("dialog");
    d.id = "inboxDlg"; d.className = "review-dlg inbox-dlg"; d.setAttribute("aria-labelledby", "inboxTitle");
    d.innerHTML = `<div class="inbox-head"><h2 id="inboxTitle" tabindex="-1">Notifications</h2><span class="inbox-n" id="inboxN" role="status"></span>
      <button type="button" class="icon-btn sm" id="inboxMute"></button>
      <button type="button" class="icon-btn sm" id="inboxRead" aria-label="Mark all read" data-tip="Mark all read">${icon("i-check")}</button>
      <button type="button" class="icon-btn sm" id="inboxClear" aria-label="Clear all" data-tip="Clear all">${icon("i-trash")}</button>
      <button type="button" class="icon-btn sm" id="inboxAlerts" aria-label="Price alerts" data-tip="Price alerts">${icon("i-bell")}</button>
      <button type="button" class="icon-btn sm" id="inboxClose" aria-label="Close" data-tip="Close (Esc)" data-tip-align="left">${icon("i-x")}</button></div>
      <div class="review-seg inbox-seg" role="group" aria-label="Show" id="inboxSeg"></div><div class="inbox-body" id="inboxList"></div>`;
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
    const sys = document.documentElement.classList.contains("has-system"); // with no system there is no setup and no trade to filter
    $("inboxSeg").innerHTML = FILTERS.filter(([k]) => sys || (k !== "setup" && k !== "trade")).map(([k, w]) => { const n = k === "unread" ? unread : k ? inbox.filter((x) => kindOf(x)[0] === k).length : inbox.length; return `<button type="button" data-inbox-filter="${k}" aria-pressed="${inboxFilter === k}">${w}${n ? ` <span class="n">${n}</span>` : ""}</button>`; }).join("");
    const list = inbox.filter((x) => (inboxFilter === "unread" ? !x.read : !inboxFilter || kindOf(x)[0] === inboxFilter));
    let day = "", html = "";
    for (const x of list) {
      const d = dayName(x.at); if (d !== day) { if (day) html += "</ul>"; day = d; html += `<h3 class="inbox-day">${esc(d)}</h3><ul class="inbox-list">`; }
      const inner = `<span class="inbox-ic k-${esc(x.kind)}">${icon(kindOf(x)[1])}</span><span class="inbox-t"><b>${esc(x.text)}</b>${x.detail ? `<span>${esc(x.detail)}</span>` : ""}</span><time>${esc(hm.format(new Date(x.at)))}</time>`;
      html += `<li class="${x.read ? "" : "unread"}">${x.href ? `<a href="${esc(x.href)}" data-inbox-id="${esc(x.id)}">${inner}</a>` : `<button type="button" data-inbox-id="${esc(x.id)}">${inner}</button>`}<button type="button" class="icon-btn sm inbox-x" data-inbox-drop="${esc(x.id)}" aria-label="Remove">${icon("i-x")}</button></li>`;
    }
    if (day) html += "</ul>";
    body.innerHTML = html || emptyState(EMPTY[inbox.length ? "inboxFiltered" : "inbox"]);
    paintMute(); $("inboxRead").disabled = !unread; $("inboxClear").disabled = !inbox.length;
  }
  function openInbox() {
    const d = inboxDialog(); paintInbox();
    // the title takes the focus, so no button shows a ring when the sheet opens. Tab goes on to the buttons, each with its ring
    if (!d.open) { d.showModal(); $("inboxTitle").focus(); }
    inbox.forEach((x) => { x.seen = true; }); saveInbox(); paintBell();
  }
  // ---- the bell in the top bar
  function paintBell() {
    const b = $("alertsBtn"); if (!b) return;
    const n = armed().length, unseen = inbox.filter((x) => !x.seen).length;
    b.querySelector(".badge").textContent = unseen ? String(unseen) : "";
    b.classList.toggle("has-fired", unseen > 0);
    // block H: Chrome plays a page's sound only after a click on it. Until then the bell says so
    const locked = soundLocked(), lock = locked ? ". Sound plays after one click on this page" : "";
    b.classList.toggle("sound-locked", locked);
    b.setAttribute("aria-label", `Notifications${unseen ? `, ${unseen} new` : ""}${n ? `, ${n} price alert${n === 1 ? "" : "s"} armed` : ""}${lock}`);
    b.dataset.tip = (unseen ? `${unseen} new` : n ? `${n} alert${n === 1 ? "" : "s"} armed` : "Notifications") + lock;
    if (window.DeskStatus) DeskStatus.unseen(unseen); // the tab's title counts the unseen alerts
  }
  function soundLocked() { const u = navigator.userActivation; return !!u && !u.hasBeenActive; }
  for (const ev of ["pointerdown", "keydown"]) document.addEventListener(ev, () => setTimeout(paintBell, 0), { once: true, capture: true }); // the first click unlocks the sound
  function openDialog(pre) {
    const dlg = $("alertsDlg"); if (!dlg) return;
    dlgCoin = pre && pre.coin ? pre.coin : dlgCoin || (typeof ChartView !== "undefined" && ChartView.view ? ChartView.view.coin : "BTC");
    paintDialog(pre);
    if (!dlg.open) dlg.showModal();
    const f = $(pre && pre.focus === "name" ? "alertName" : "alertPrice"); if (f) { f.focus(); f.select(); } // from the plus the price is known, the name is asked
  }
  function paintDialog(pre) {
    const dlg = $("alertsDlg"), coins = (window.NexusMarket && NexusMarket.WATCHLIST) || (window.NexusMarkets && NexusMarkets.COINS) || ["BTC"];
    const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const rows = list.map((a) => `<li class="alert-row${a.firedAt ? " fired" : ""}" data-id="${esc(a.id)}"><span class="coin">${esc(a.coin)}</span><span class="price">${esc(fmtPrice(a.price))}</span><span class="nm">${esc(a.name || "")}</span><span class="pill ${a.firedAt ? "done" : "on"}">${a.firedAt ? "Fired " + new Date(a.firedAt).toLocaleString("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Armed"}</span><button type="button" class="btn sm plain" data-alert-edit="${esc(a.id)}">Edit</button><button type="button" class="btn sm plain danger" data-alert-del="${esc(a.id)}">Delete</button></li>`).join("");
    dlg.innerHTML = `<form method="dialog" class="alert-form" id="alertForm"><div class="day-log-head"><h3 id="alertsTitle">Price alerts</h3><button type="button" class="icon-btn sm" id="alertClose" aria-label="Close" data-tip="Close (Esc)" data-tip-align="left">${icon("i-x")}</button></div>
      <p class="k">An alert fires when the live price reaches its level, with a sound and a notification, on every page.</p>
      <div class="alert-new"><label>Coin <select id="alertCoin">${coins.map((c) => `<option${c === dlgCoin ? " selected" : ""}>${c}</option>`).join("")}</select></label>
        <label>Price <input id="alertPrice" type="number" step="any" min="0" required value="${pre && pre.price != null ? esc(+(+pre.price).toPrecision(8)) : ""}"></label>
        <label>Name <input id="alertName" type="text" maxlength="60" placeholder="PDH, Asia high, the 0.5" value="${esc((pre && pre.name) || "")}"></label>
        <input type="hidden" id="alertId" value="${esc((pre && pre.id) || "")}">
        <button type="submit" class="btn primary" id="alertSave">${pre && pre.id ? "Save" : "Set alert"}</button></div>
      <ul class="alert-list" id="alertList">${rows || `<li>${emptyState(EMPTY.alerts)}</li>`}</ul></form>`;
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
    const btn = $("alertsBtn"); if (btn) btn.addEventListener("click", () => openInbox()); // the bell is the notification centre, the price alerts one click in
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && dlg.open) dlg.close(); });
  }
  // ---- the setups the detector sees live: every 30 seconds the live trades; a new forming or entry state says so
  // with a toast and the beep (an entry with a notification too)
  const seenLive = new Set();
  // block J: the server's computer notification stays quiet only for a page that is visible and rings. This page says so
  // with each request of the live list (its id in ring), never on its first one (what is there at the start is not rung),
  // and says at once when it becomes hidden or closes. A hidden page rings no sound and no desktop notification: the server
  // rings the computer then. The phone gets every alert from the server, page or no page.
  const PAGE_ID = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const canRing = () => !document.hidden && !liveFirst;
  function tellHidden() {
    const body = JSON.stringify({ page: PAGE_ID, visible: false });
    try { if (navigator.sendBeacon && navigator.sendBeacon("/api/alerts/page", body)) return; } catch (e) { /* the fetch below */ }
    try { fetch("/api/alerts/page", { method: "POST", body, keepalive: true }).catch(() => {}); } catch (e) { /* the server forgets the page in 90 seconds */ }
  }
  let famRank = null; // the families' ranks, to say each take once by its best reading
  let liveFirst = true;
  // ---- the trader's settings: sounds, the coins watched and the setups retired decide what is said out loud;
  // the Plan filters its coins by them. Settings saves them and says "nexus-settings"; the defaults until they are read.
  let settings = { sounds: true, coins: [], riskPct: 1, account: { size: 5000, passPct: 10, floorPct: 6, dayLossPct: 3 } };
  async function loadSettings() { try { settings = (await api("GET", "/api/settings")).settings || settings; } catch (e) { /* the defaults */ } return settings; }
  document.addEventListener("nexus-settings", (e) => { if (e.detail && e.detail.settings) { settings = e.detail.settings; paintMute(); } });
  // watched: the coin is among the coins watched (none picked: every coin) and the setup is not retired
  function watched(f) {
    if ((settings.retired || []).includes(String(f.setup || "").replace(/ \(forming\)$/, "").split(", ")[0])) return false; // a retired setup never alerts
    if (settings.coins && settings.coins.length && !settings.coins.includes(f.coin)) return false;
    return true;
  }
  async function pollLive() {
    try {
      const j = await api("GET", "/api/backtest/trades?live=1&brief=1" + (canRing() ? "&ring=" + PAGE_ID : "")), list = j.trades || [];
      const fresh = []; // the trades that formed since the last check, said together
      // one alert per take (one coin, one level at one moment): its best ranked reading; the others are said in the centre's row
      if (!famRank) { try { famRank = new Map(((await api("GET", "/api/setups/records")).families || []).map((x) => [x.family, x.rank])); } catch (e) { famRank = new Map(); } }
      const best = new Map();
      for (const f of list) { if (!(f.live && f.live.state === "forming") || !watched(f)) continue; const k = `${f.coin}|${f.touchAt || f.orderAt}`, r = famRank.get(String(f.setup || "").replace(/ \(forming\)$/, "").split(", ")[0]) || 1e9, g = best.get(k); if (!g || r < g.r) best.set(k, { id: f.id, r }); }
      // the trader: "the alert system is also overwhelming. Like, to have 30 notifications in a minute, there has to be
      // some kind of filtering": only the account's trades speak, each once a stage: when it sets up with its position
      // and when it enters. Every other detection is on Live and in the forward test, silent.
      for (const f of list) {
        const st = f.live && f.live.state, b = f.book && f.book.book; if (!st) continue;
        const who = `${f.coin} ${f.side === 1 ? "long" : "short"}`, fam = String(f.setup || "").replace(/ \((forming|near)\)$/, "").split(", ")[0];
        // one that was announced and ended without entering says so, quietly, with its reason
        if (st === "expired" && seenLive.has(`${f.id}|next`) && !seenLive.has(`${f.id}|ended`)) {
          seenLive.add(`${f.id}|ended`);
          if (!liveFirst) pushInbox("expired", `${who} no trade`, "/live/trade/" + encodeURIComponent(f.id), (f.live && f.live.why) || "The window ended before the turn closed");
          continue;
        }
        // the trader: "only for the real trades forming/enter/close I'm taking": setting up (Next), entered, closed
        const done = !!(f.result && Number.isFinite(f.result.R)), pn = f.plan || {}, card = FT.oneOrder(f);
        // a market plan (its entry already through the price when it formed) says nothing before it enters. A one-order
        // card with the near warning says it once more when the price comes near (server/notify.py live_steps)
        const steps = b === "next" && st === "forming" ? (pn.atMarket ? [] : pn.nearAt && card ? ["next", "near"] : ["next"]) : (b === true || b === "proposed") && (st === "active" || st === "entry") && !done ? ["enter"] : b === true && done ? ["closed"] : [];
        // a plan read again is told again, its near once a reading (server/notify.py step_key)
        const keyOf = (k) => (k === "near" ? `${f.id}|near|${pn.readAt || ""}` : k === "next" && Number.isFinite(pn.movedFrom) && pn.readAt ? `${f.id}|next|${pn.readAt}` : `${f.id}|${k}`);
        const news = steps.filter((k) => !seenLive.has(keyOf(k)));
        news.forEach((k) => seenLive.add(keyOf(k)));
        if (!news.length) continue;
        const step = news.includes("near") ? "near" : news[0]; // a plan that formed near is told once, by its near alert
        if (liveFirst || !watched(f)) continue; // what was already there when the page opened is not news
        const r = done ? f.result.R : 0;
        // the trader: "improve the alerts content": what happened, with the prices and the minute
        const px = (p) => (Number.isFinite(p) ? String(+(+p).toPrecision(6)) : "-"), pl = f.plan || {}, way = f.side === 1 ? "above" : "below";
        const title = (step === "next" || step === "near") && card ? FT.title(f, step) : step === "next" ? `${who}: setting up` : step === "closed" ? `${who}: ${r > 0 ? "won" : "lost"} ${r > 0 ? "+" : ""}${r.toFixed(2)}R` : st === "entry" ? `${who}: a ${f.stopEntry === true ? "stop" : "limit"} order stands at ${px(f.entry)}` : `${who}: entered at ${px(f.entry)}`;
        const eq = j.book && Number.isFinite(j.book.equityPct) ? ` Account ${j.book.equityPct > 0 ? "+" : ""}${+j.book.equityPct.toFixed(2)}%.` : "";
        const detail = (step === "next" || step === "near") && card ? FT.detail(f, step, fam) : step === "next" ? `${pl.need5 > 0 ? `When a 5m candle closes ${way} ${px(pl.need5)}. ` : pl.need15 > 0 ? `When a 15m candle closes ${way} ${px(pl.need15)}. ` : ""}${fam}`
          : step === "closed" ? `${r > 0 ? "The target" : "The stop"} ${px(r > 0 ? f.target : f.stop)} was touched at ${hm.format(new Date(f.result.at))} Berlin.${eq}`
          : `Stop ${px(f.stop)}, target ${px(f.target)}.${b === "proposed" ? " Not yet confirmed: it counts as yours once you confirm it under Your choices on Live." : ""}`;
        const href = (step === "closed" ? "/forward/trade/" : "/live/trade/") + encodeURIComponent(f.id);
        const kind = step === "next" || step === "near" ? "forming" : step === "closed" ? (r > 0 ? "won" : "lost") : st === "entry" ? "entry" : "active";
        pushInbox(kind, title, href, detail);
        fresh.push({ title, fam: detail, href, step, kind, id: f.id });
      }
      if (fresh.length) announce(fresh);
      liveFirst = false;
      syncFired();
      // the trader: "it shows a forming and then the forming disappears then I'm left with nothing ... get rid of the alert
      // cause when I open it the chart is not reflecting it anymore": a setting up alert lasts while its row sets up, a no trade
      // note while its row is on Live (two hours); then they leave the bell
      const byId = new Map(list.map((f) => [f.id, f])), idOf = (x) => { const m = /^\/live\/trade\/(.+)$/.exec(x.href || ""); return m ? decodeURIComponent(m[1]) : null; };
      const keep = inbox.filter((x) => { if (x.kind !== "forming" && x.kind !== "expired") return true; const id = idOf(x); if (!id) return true; const f = byId.get(id); return x.kind === "forming" ? !!(f && f.live && f.live.state === "forming") : !!f; });
      if (keep.length !== inbox.length) { inbox = keep; saveInbox(); paintBell(); const dlg = $("inboxDlg"); if (dlg && dlg.open) paintInbox(); }
      // while a trade of the account is open (or one is next), every 10 seconds: its close is said within seconds
      const yours = list.some((f) => f.book && (f.book.book === "next" || (f.book.book === true && f.entry > 0 && !(f.result && Number.isFinite(f.result.R)))));
      schedule(yours ? 10000 : 30000);
      document.dispatchEvent(new CustomEvent("nexus-live", { detail: { list } }));
      return list;
    } catch (e) { schedule(30000); return []; } // the server out of reach: asked again in 30 seconds
  }
  // the trader: "dozens of setups occur, the beeping is annoying". Every trade still gets its own row in the centre, but a
  // check says its news once: one toast ("12 setups forming"), one desktop notification that replaces the last one (its tag), and
  // one sound, then 30 seconds of quiet (one check) before the next sound. The bell's mute is the Settings' Sounds switch.
  const QUIET_MS = 30000;
  let sounded = 0; // the sounds played, for the tests
  let lastSound = -Infinity;
  function announce(fresh) {
    // a close or an entry of your own trade is its own desktop notification (its tag is the trade), with its own sound
    const own = fresh.filter((x) => x.step === "closed" || x.step === "enter");
    // outside the trader's alert hours (Settings, 08:00 to 22:00 Berlin by default) the page plays no sound and its
    // notifications come silent, as the server keeps his phone quiet (server/notify.py held_outside_hours). The bell and
    // the toast still say it
    const quiet = !!AH.held(Date.now(), settings.alertHours);
    const one = fresh.length === 1, head = one ? fresh[0].title : fresh.every((x) => x.step === "next" || x.step === "near") ? `${fresh.length} trades to take` : `${fresh.length} updates on your trades`; // only the trader's own trades speak
    const body = one ? fresh[0].fam : fresh.slice(0, 4).map((x) => x.title.replace(/ forming$/, "")).join(", ") + (fresh.length > 4 ? ` and ${fresh.length - 4} more` : "");
    if (typeof toast === "function") toast(`${head}: ${body}`, false);
    if (document.hidden) return; // the server rings the computer for a hidden page
    if (own.length && window.Notification && Notification.permission === "granted") for (const x of own) {
      try { const n = new Notification(x.title, { body: x.fam, tag: `nexus-${x.id}-${x.step}`, requireInteraction: x.step === "closed", silent: quiet }); n.onclick = () => { window.focus(); location.assign(SystemPath.withPrefix(x.href)); }; } catch (e) { /* not allowed here */ }
    }
    if (!own.length && window.Notification && Notification.permission === "granted") {
      try { const n = new Notification(head, { body, tag: "nexus-setups", renotify: false, silent: true }); n.onclick = () => { window.focus(); if (one) location.assign(SystemPath.withPrefix(fresh[0].href)); else openInbox(); }; } catch (e) { /* not allowed here */ }
    }
    const now = Date.now(), loud = own.length > 0; // your own trade's close or entry always sounds
    if ((loud || now - lastSound >= QUIET_MS) && settings.sounds !== false && !quiet) { lastSound = now; chime(fresh.find((x) => x.step === "closed") || own[0] || fresh[0]); }
  }
  // a sound for each kind: a rising two notes for a win, a low one for a loss, a bright one for an entry
  function chime(x) {
    const k = x && x.kind;
    if (k === "won") { beep(784, 0.14); setTimeout(() => beep(1046, 0.22), 160); }
    else if (k === "lost") beep(262, 0.45);
    else if (x && x.step === "enter") { beep(660, 0.12); setTimeout(() => beep(660, 0.12), 170); }
    else beep(520, 0.18);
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
  let pollTimer = 0;
  function schedule(ms) { clearTimeout(pollTimer); pollTimer = setTimeout(pollLive, ms); }
  schedule(30000);
  document.addEventListener("visibilitychange", () => { if (document.hidden) tellHidden(); else pollLive(); }); // back to the tab, fresh at once (and ringing again)
  window.addEventListener("pagehide", tellHidden);
  return { EMPTY, get list() { return list; }, get loaded() { return loaded; }, get settings() { return settings; }, watched, armed, add, update, remove, openDialog, openInbox, pushInbox, get inbox() { return inbox; }, load, loadSettings, fmtPrice, pollLive, setSounds, get sounded() { return sounded; }, _onPrice: onPrice, pageId: PAGE_ID };
})();

// a window property too: a top level const is a global binding but not a property, and the pages test for window.NexusAlerts
window.NexusAlerts = NexusAlerts;
