// The Simulator (docs/simulator-design.md): he trades real past days played blind, one at a time, and says why. Its
// addresses:
//   /simulator                          his simulations, one row each (an empty state while he has none)
//   /simulator/new                      a new simulation: name, windows, style, markets, then a summary
//   /simulator/<id>                     a simulation: its next day and its days
//   /simulator/<id>/days/<day>          a day, in the Reviews page's frame (simulator-day.js)
// An address of before leads to the list. The pieces are the platform's own: .rp-head, .rp-card, .rp-table, .btn, the
// Reviews frame, emptyState. Every label is from the design's list, The words (e2e/simulator-words.spec.js).
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ic = (name, cls) => `<svg class="ic${cls ? " " + cls : ""}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
  const API = () => root.SimulatorApi;
  const EMPTY = {
    offline: { icon: "sim", title: "The server does not answer", text: "Check that the Cockpit is running, then reload.", action: null },
    none: { icon: "sim", title: "No simulation yet", text: "In a simulation you trade past days one at a time and say why. It learns how you trade, tests that on years of history, and becomes a system.", action: { label: "New simulation", href: "/simulator/new" } },
    noSim: { icon: "sim", title: "Simulation not found", text: "There is no simulation at this address.", action: { label: "Simulator", href: "/simulator" } },
    noDay: { icon: "sim", title: "Day not found", text: "This simulation has no day at this address.", action: { label: "Simulator", href: "/simulator" } },
    archived: { icon: "sim", title: "Retired", text: "This simulation is retired and kept as it was.", action: { label: "Simulator", href: "/simulator" } },
    nowhere: { icon: "sim", title: "Page not found", text: "There is no page at this address. Check it, or go back to your simulations.", action: { label: "Simulator", href: "/simulator" } },
    noDays: { icon: "sim", title: "No day ended yet", text: "A day you end is listed here with what you did and its result.", action: null },
  };
  const STYLES = [["scalp", "Scalping", "Trades of minutes. A day opens on the 5m chart."], ["day", "Day trading", "In and out the same day. A day opens on the 15m chart."], ["swing", "Swing trading", "Trades that run for days. A day opens on the 1H chart."]];
  const STYLE_NAME = Object.fromEntries(STYLES.map(([k, n]) => [k, n]));
  // the seven windows of the day the engine names, in Berlin time
  const WINDOWS = [["asia", "Asia", "02:00 to 06:00"], ["london", "London", "08:00 to 11:00"], ["after_london", "After London", "11:00 to 15:30"], ["ny_am", "NY AM", "15:30 to 17:00"], ["ny_midday", "NY midday", "17:00 to 19:30"], ["ny_pm", "NY PM", "19:30 to 22:00"], ["after_ny_pm", "After NY PM", "22:00 to 02:00"]];
  // the layers a day's chart shows, each with the settings it stands for. RSI, S/R channels and Volume start off
  const LAYERS = [["table", "Nexus table", ["direction_table"], "Always shown with Structure"], ["structure", "Structure", ["structure", "choch_bos"]], ["ema", "EMA channel", ["ema"]], ["fvg", "Fair value gaps", ["fvg"]], ["liquidity", "Liquidity swings", ["liquidity_swings"]], ["sessions", "Sessions", ["sessions", "previous_levels", "equal_levels"]], ["rsi", "RSI", ["rsi"]], ["sr", "S/R channels", ["sr_channels"]], ["volume", "Volume", ["volume"]]];
  const LAYERS_OFF = ["fvg", "liquidity", "rsi", "sr", "volume"];
  const AFTER = [["live", "Live"], ["backtest", "Backtest"], ["forward", "Forward"]]; // a system's own pages, by the rail's names
  const crumbs = (list) => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${list.map(([label, href], i) => (i === list.length - 1 ? `<li aria-current="page">${esc(label)}</li>` : `<li><a href="${href}">${esc(label)}</a></li>`)).join("")}</ol></nav>`;
  const fmtR = (v) => { const x = Math.round(v * 10) / 10; return `${x > 0 ? "+" : ""}${(x === 0 ? 0 : x).toFixed(1)}R`; };
  const sk = (w) => `<span class="skel-bar" style="width:${w}"></span>`;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  let shown = false, lastPath = "", token = 0, busy = false;
  let retiredOpen = false; // the Retired fold, open or closed, kept across a redraw of the list
  let list = null, archived = [], sim = null, days = []; // his simulations, and the one on screen with its days
  const frame = (on) => document.documentElement.classList.toggle("review-on", on); // the Reviews page's full width layout, for a day
  const body = () => $("simulatorBody");
  const home = () => `/simulator/${sim.id}`;

  async function loadList() {
    const r = await API().list();
    if (!r.ok) return false;
    list = r.data.courses.filter((x) => x.status !== "archived");
    archived = r.data.courses.filter((x) => x.status === "archived");
    return true;
  }
  // one simulation and its days: true, false when the server does not answer, null when there is none
  async function loadSim(cid, fresh) {
    if (!fresh && sim && sim.id === cid) return true;
    const [g, l] = await Promise.all([API().get(cid), API().rounds(cid)]);
    if (!g.ok) return g.status === 404 ? null : false;
    sim = g.data; days = l.ok ? l.data.rounds : [];
    return true;
  }

  // where a simulation stands, in words (the column "The system is")
  function stands(x) {
    if (x.status === "before") return "From an earlier build";
    if (x.status === "archived") return "Retired";
    if (x.paused) return "Paused";
    if (x.status === "graduated") return "A system";
    if (x.open) return `Day ${x.open.n} is open${x.open.placed ? ", its position placed" : ""}`;
    return "Learning how you trade";
  }
  // ---- whether a day can be dealt (GET /api/v1/days). While the history is not here, loads, or its days are first
  // counted, the Simulator says where it stands instead of offering a day it cannot deal (PLATFORM-READY.md Part 9).
  // A test server that reads no history ("off") deals from the index it was given: its days are offered as before
  let daysNow = null, daysTimer = 0;
  const DAYS_EVERY_MS = 5000;
  const dealable = () => !daysNow || daysNow.ready || daysNow.state === "off";
  async function loadDays() { const r = await API().days(); daysNow = r.ok ? r.data : null; }
  const daysWait = () => (dealable() ? "" : `<section class="rp-card sim-card sim-days-wait" id="simDaysWait" aria-labelledby="simDaysWaitH"><h3 id="simDaysWaitH">No day to deal yet</h3><p class="k" id="simDaysWaitText" role="status" data-state="${esc(daysNow.state)}">${esc(daysNow.text)}</p></section>`);
  // asked again while it waits: the sentence follows, and the page is drawn again with its days once they can be dealt
  function watchDays() {
    clearTimeout(daysTimer);
    if (dealable()) return;
    daysTimer = setTimeout(checkDays, DAYS_EVERY_MS);
  }
  async function checkDays() {
    clearTimeout(daysTimer);
    const was = location.pathname;
    if (!shown || !$("simDaysWait")) return;
    await loadDays();
    if (!shown || location.pathname !== was || !$("simDaysWait")) return;
    if (dealable()) return route();
    const t = $("simDaysWaitText");
    const text = window.NexusText ? NexusText.plainText(daysNow.text) : String(daysNow.text);
    if (t.textContent !== text) t.textContent = text;
    t.dataset.state = daysNow.state;
    watchDays();
  }
  // the one action of a simulation: its open day, or the next one. `here`: on its own page, where Open would lead nowhere
  function action(x, cls, here) {
    if (x.status !== "locked") return `<a class="btn ${cls}" href="/simulator/${esc(x.id)}">Open</a>`;
    if (x.paused) return `<button type="button" class="btn primary ${cls}" data-resume="${esc(x.id)}">Resume</button>`; // a paused one deals no day
    if (x.open) return `<a class="btn primary ${cls}" href="/simulator/${esc(x.id)}/days/${esc(x.open.id)}">Continue day ${x.open.n}</a>`;
    if (!dealable()) return here ? "" : `<a class="btn ${cls}" href="/simulator/${esc(x.id)}">Open</a>`; // no day to offer yet
    return `<button type="button" class="btn primary ${cls}" data-deal="${esc(x.id)}">Trade day ${x.next}</button>`;
  }
  const count = (x) => `${plural(x.days || 0, "day", "days")} traded: ${plural(x.trades || 0, "trade", "trades")}, ${plural(x.passes || 0, "pass", "passes")}${x.R == null ? "" : `, ${fmtR(x.R)}`}`;

  // ---- /simulator: his simulations, one row each
  const waiting = (title) => `<div class="rp-head sim-head"><h2>${esc(title)}</h2></div><section class="rp-card">${sk("100%")}</section>`;
  async function listPage() {
    frame(false);
    const my = ++token;
    if (!list) body().innerHTML = waiting("Simulator");
    const [ok] = await Promise.all([loadList(), loadDays()]);
    if (my !== token) return;
    if (root.setTitle) setTitle("Simulator");
    if (!ok) { body().innerHTML = emptyState(EMPTY.offline); return; }
    watchDays();
    if (!list.length) { body().innerHTML = `<div class="rp-head sim-head"><h2>Simulator</h2></div>` + daysWait() + emptyState(EMPTY.none); return; }
    // each cell names its column for a phone, where a row is a card (style-screens.css). A row opens its simulation wherever
    // it is clicked, its action and its menu are its own
    const row = (x) => `<tr class="sim-row" data-open="/simulator/${esc(x.id)}"><th scope="row"><a class="sim-name" href="/simulator/${esc(x.id)}">${esc(x.name)}</a></th><td class="sim-style">${esc(STYLE_NAME[x.style] || "")}</td><td class="num" data-label="Days">${x.days || 0}</td><td class="num" data-label="Trades">${x.trades || 0}</td><td class="num" data-label="Passes">${x.passes || 0}</td>`
      + `<td class="num${x.R == null ? " k" : x.R > 0 ? " pos" : x.R < 0 ? " neg" : ""}" data-label="Result">${x.R == null ? "none" : fmtR(x.R)}</td><td class="sim-stands">${esc(stands(x))}</td><td class="sim-act"><span class="sim-acts">${action(x, "sm")}<button type="button" class="btn icon-only sm" data-more="${esc(x.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="More for ${esc(x.name)}" title="More">${ic("more", "sm")}</button></span></td></tr>`;
    const table = (rows, id, label) => `<div class="tbl-wrap" tabindex="0" role="region" aria-label="${label}"><table class="rp-table" id="${id}"><caption class="sr">${label}</caption><thead><tr><th scope="col">Simulation</th><th scope="col">Style</th><th scope="col" class="num">Days</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Passes</th><th scope="col" class="num">Result</th><th scope="col">The system is</th><th scope="col"><span class="sr">Its next day</span></th></tr></thead>`
      + `<tbody>${rows.map(row).join("")}</tbody></table></div>`;
    const head = `<div class="rp-head sim-head"><h2>Simulator</h2><a class="btn" href="/simulator/new">${ic("plus", "sm")}<span>New simulation</span></a></div>`;
    // the Retired fold keeps the state he left it in when the list is drawn again (IDEAS.md of 2026-11-25): an action on a
    // retired row keeps its row, and its menu button, in view
    const old = archived.length ? `<details class="rp-card sim-list sim-archived"${retiredOpen ? " open" : ""}><summary>${ic("down", "sm sim-chev")}<b>Retired</b><span class="k">${plural(archived.length, "simulation", "simulations")}</span></summary>${table(archived, "simArchived", "Retired")}</details>` : "";
    if (!list.length) { body().innerHTML = head + daysWait() + emptyState(EMPTY.none) + old; return; }
    body().innerHTML = head + daysWait() + `<div class="rp-card sim-list">${table(list, "simList", "Your simulations")}</div>` + old;
  }
  // ---- a simulation's menu: rename, archive or take it out of the archive, delete (asked first, Settings restores it)
  const byId = (id) => (list || []).concat(archived).find((x) => x.id === id);
  function menuOf(btn) {
    const m = $("simRowMenu"), x = byId(btn.dataset.more);
    if (!m || !x) return;
    const item = (what, label, icon, danger) => `<button type="button" class="menu-item${danger ? " danger" : ""}" role="menuitem" data-life="${what}" data-id="${esc(x.id)}">${ic(icon, "sm")}<span>${label}</span></button>`;
    const playing = x.status === "locked";
    m.innerHTML = item("rename", "Rename", "pencil") + item("copy", "Copy", "copy")
      + (playing ? (x.paused ? item("resume", "Resume", "play") : item("pause", "Pause", "pause")) : "")
      + (x.status === "archived" ? item("unarchive", "Bring back", "reset") : item("archive", "Retire", "down"))
      + `<div class="menu-sep" role="separator"></div>` + item("delete", "Delete", "trash", true);
    try { m.showPopover(); } catch (e) { m.setAttribute("data-open", ""); }
    const r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`;
    m.style.top = `${r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4}px`;
    btn.setAttribute("aria-expanded", "true"); m.dataset.for = x.id;
    m.querySelector(".menu-item").focus();
  }
  function closeMenu() {
    const m = $("simRowMenu"); if (!m) return;
    try { m.hidePopover(); } catch (e) { m.removeAttribute("data-open"); }
    const b = document.querySelector(`[data-more="${m.dataset.for}"]`); if (b) b.setAttribute("aria-expanded", "false");
  }
  async function life(what, id) {
    closeMenu();
    const x = byId(id); if (!x || busy) return;
    // a question he says no to gives focus back to the menu button it came from, not to the closed menu
    const back = () => { const b = document.querySelector(`[data-more="${CSS.escape(id)}"]`); if (b) b.focus(); };
    // after the list is drawn again: its own menu button, or the one now at its place (a row deleted), or New simulation
    // a button inside the closed Retired fold keeps an offsetParent but cannot take focus: it is not seen
    const seen = () => [...document.querySelectorAll("#simulatorBody [data-more]")].filter((b) => b.offsetParent && !b.closest("details:not([open])"));
    const at = seen().findIndex((b) => b.dataset.more === id);
    const after = () => {
      const now = seen(), own = now.find((b) => b.dataset.more === id);
      // a row that moved into a closed Retired fold: the fold's own line, where it now is
      const fold = !own && archived.some((y) => y.id === id) ? document.querySelector("#simulatorBody .sim-archived:not([open]) > summary") : null;
      const b = own || fold || now[Math.min(Math.max(at, 0), now.length - 1)] || document.querySelector('#simulatorBody a[href="/simulator/new"]');
      if (b) b.focus();
    };
    let body_ = {};
    if (what === "rename") {
      const name = await askName(x.name); if (name == null) return back();
      body_ = { name };
    }
    if (what === "copy") { // a new simulation with its windows, style and markets: the way to change what froze
      const name = await askName(`${x.name} copy`.slice(0, 28), "Copy the simulation", "Copy"); if (name == null) return back();
      busy = true;
      const r = await API().copy(id, { name }, API().newKey());
      busy = false;
      if (!r.ok) { if (root.toast) toast(r.problem.detail || r.problem.title, true); return back(); }
      if (root.toast) toast("Copied. Its days start empty.");
      list = null; sim = null;
      return go(`/simulator/${r.data.id}`);
    }
    if (what === "delete" && !(await root.NexusConfirm("Delete this simulation?", `${x.name}: ${plural(x.days || 0, "day", "days")}, ${plural(x.trades || 0, "trade", "trades")}. It leaves the list with every day kept, and Settings brings it back.`, "Delete"))) return back();
    busy = true;
    const r = await API().life(id, what, body_, API().newKey());
    busy = false;
    if (!r.ok) { if (root.toast) toast(r.problem.detail || r.problem.title, true); return back(); }
    if (root.toast) toast({ rename: "Renamed.", archive: "Retired.", unarchive: "Brought back.", pause: "Paused. No new day until you resume it.", resume: "Resumed.", delete: "Deleted. Settings brings it back." }[what]);
    list = null; await listPage(); after();
  }
  // the name dialog: his new name, the same checks as a new simulation
  function askName(now, title, button) {
    const d = $("simRename"), f = $("simRenameName");
    $("simRenameH").textContent = title || "Rename the simulation";
    d.querySelector("button[type=submit]").textContent = button || "Save";
    f.value = now; $("simRenameErr").textContent = "";
    d.showModal(); f.select();
    return new Promise((resolve) => {
      const done = (v) => { d.close(); d.onclose = null; resolve(v); };
      $("simRenameForm").onsubmit = (e) => { e.preventDefault(); const v = f.value.trim(); if (!v) { $("simRenameErr").textContent = "A name is needed."; f.focus(); return; } done(v); };
      $("simRenameNo").onclick = () => done(null);
      d.oncancel = (e) => { e.preventDefault(); done(null); };
    });
  }

  // ---- /simulator/new: four short steps and a summary (PLAN.md Chapter 2). Its steps show, Back keeps every pick, and it
  // fills in from his last simulation. Only the step on screen is drawn: the draft holds the rest
  const STEPS = [["name", "Name"], ["windows", "Windows"], ["style", "Style"], ["markets", "Markets"], ["summary", "Summary"]];
  const fresh = () => ({ step: 0, name: "", style: "day", windows: WINDOWS.map((w) => w[0]), layers: LAYERS.map((l) => l[0]).filter((k) => !LAYERS_OFF.includes(k)), markets: null, from: "", err: "", at: "", key: null, filled: false });
  const draft = fresh();
  // today's hours of a window, in Berlin time, from the clock the sessions follow (one hour earlier in the weeks the US and
  // Europe change clocks apart): the engine's own (killzones.js), else the usual ones
  const SESS = { asia: "Asia", london: "London", after_london: "Out1", ny_am: "NYAM", ny_midday: "Out2", ny_pm: "NYPM", after_ny_pm: "Out3" };
  function hoursOf(k, usual) {
    const w = root.NexusKillzones ? NexusKillzones.day(Date.now()).find((x) => x.sess === SESS[k]) : null;
    return w && w.startText && w.endText ? `${w.startText} to ${w.endText}` : usual;
  }
  const ALL = () => (root.NexusMarkets ? NexusMarkets.COINS.slice() : []);
  // the first time the form opens: his markets in Settings, then his last simulation's windows, style, markets and layers
  async function fillIn() {
    draft.filled = true;
    let mine = [];
    try { const r = await fetch("/api/settings"); if (r.ok) mine = ((await r.json()).settings || {}).coins || []; } catch (e) { /* every market */ }
    draft.markets = mine.filter((c) => ALL().includes(c));
    if (!draft.markets.length) draft.markets = ALL();
    const l = await API().list();
    const last = l.ok ? l.data.courses.filter((x) => x.status !== "deleted").sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] : null;
    if (!last) return;
    const g = await API().get(last.id);
    if (!g.ok) return;
    const c = g.data.config || {};
    if (c.goal && STYLE_NAME[c.goal.style]) draft.style = c.goal.style;
    if (c.windows && Array.isArray(c.windows.checkpoints) && c.windows.checkpoints.length) draft.windows = c.windows.checkpoints.filter((w) => WINDOWS.some((x) => x[0] === w));
    if (Array.isArray(g.data.markets) && g.data.markets.length) draft.markets = g.data.markets.filter((m) => ALL().includes(m));
    const on = new Set((c.chart && c.chart.indicators) || []);
    if (on.size) draft.layers = LAYERS.filter(([, , keys]) => keys.some((k) => on.has(k))).map((x) => x[0]);
    draft.from = g.data.name || "";
  }
  const nameOf = (list, k) => (list.find((x) => x[0] === k) || [, k])[1];
  const choice = (name, value, label, text, type, on) => `<label class="sim-choice"><input type="${type}" name="${name}" value="${value}"${on ? " checked" : ""}><span><b>${label}</b>${text ? `<span>${text}</span>` : ""}</span></label>`;
  // a field of the settings: its windows, style or markets as d holds them (the new form's steps, a simulation's settings)
  function field(at, d, legend, fixed) {
    const lg = (t) => `<legend${legend ? "" : ' class="sr"'}>${t}</legend>`;
    if (at === "windows") return `<fieldset class="sim-field" aria-describedby="simWinHint">${lg("Windows")}<p class="k" id="simWinHint">The stretches of the day you trade, today's hours in Berlin time. One you switch off is left out for the system too.</p><div class="sim-choices sim-choices-s">${WINDOWS.map(([v, l, t]) => choice("simWin", v, l, hoursOf(v, t), "checkbox", d.windows.includes(v))).join("")}</div></fieldset>`;
    if (at === "style") return `<fieldset class="sim-field">${lg("Style")}<div class="sim-choices">${STYLES.map(([v, l, t]) => choice("simStyle", v, l, t, "radio", d.style === v)).join("")}</div></fieldset>`;
    const groups = root.NexusMarkets ? NexusMarkets.GROUPS.map((g) => [g, NexusMarkets.MARKETS.filter((m) => m.group === g).map((m) => m.coin)]).filter(([, l]) => l.length) : [["Markets", ALL()]];
    return `<fieldset class="sim-field" aria-describedby="simMktHint">${lg("Markets")}<p class="k" id="simMktHint">The markets you really trade. Your days are dealt from these only.</p>`
      + (fixed ? "" : `<div class="review-btns"><button type="button" class="btn sm" data-mkt="all">All ${ALL().length}</button><button type="button" class="btn sm" data-mkt="none">None</button></div>`)
      + groups.map(([g, list]) => `<div class="sim-mkt-group" role="group" aria-label="${esc(g)}"><p class="sim-mkt-h">${esc(g)}</p><div class="sim-choices sim-choices-m">${list.map((m) => (fixed && fixed.includes(m) ? choice("simMkt", m, m, "", "checkbox", true).replace("<input ", "<input disabled ") : choice("simMkt", m, m, "", "checkbox", d.markets.includes(m)))).join("")}</div></div>`).join("")
      + `</fieldset>`;
  }
  const marketsText = (list) => (list.length === ALL().length ? `All ${ALL().length}` : list.length > 8 ? `${list.slice(0, 8).join(", ")} and ${list.length - 8} more` : list.join(", "));
  function newPage(focus) {
    frame(false); token++;
    if (!draft.filled) { const my = token; return fillIn().then(() => { if (my === token) newPage(focus); }); }
    const bad = (at) => (draft.at === at ? ' aria-invalid="true"' : "");
    const at = STEPS[draft.step][0], last = draft.step === STEPS.length - 1;
    const steps = `<ol class="sim-new-steps" aria-label="Steps">${STEPS.map(([, label], i) => `<li${i === draft.step ? ' aria-current="step"' : ""}${i < draft.step ? ' class="done"' : ""}><span class="sim-step-n">${i + 1}</span><span>${label}</span></li>`).join("")}</ol>`;
    let part = "";
    if (at === "name") part = `<div class="sim-field"><label for="simNewName">Name</label><input type="text" id="simNewName" maxlength="28" autocomplete="off" spellcheck="false" required placeholder="Name it your way" aria-describedby="simNewErr"${bad("name")} value="${esc(draft.name)}">${draft.from ? `<p class="k">Its windows, style, markets and chart start as in ${esc(draft.from)}.</p>` : ""}</div>`;
    if (at === "windows" || at === "style" || at === "markets") part = field(at, draft, false);
    if (at === "summary") {
      const row = (k, label, v, step) => `<div class="sim-sum-row"><dt>${label}</dt><dd>${v}</dd><dd><button type="button" class="btn sm" data-step="${step}" aria-label="Change ${k}">Change</button></dd></div>`;
      const mk = marketsText(draft.markets);
      part = `<dl class="sim-sum">${row("the name", "Name", esc(draft.name), 0)}${row("the windows", "Windows", esc(draft.windows.map((w) => nameOf(WINDOWS, w)).join(", ")), 1)}${row("the style", "Style", esc(STYLE_NAME[draft.style]), 2)}${row("the markets", "Markets", esc(mk), 3)}</dl>`
        + `<p class="k">Windows, style and markets freeze when its first window is served. To change one after that, you copy the simulation.</p>`
        + `<fieldset class="sim-field"><legend>On the chart</legend><div class="sim-choices sim-choices-s">${LAYERS.map(([v, l, , hint]) => choice("simLayer", v, l, hint || "", "checkbox", draft.layers.includes(v))).join("")}</div></fieldset>`;
    }
    body().innerHTML = crumbs([["Simulator", "/simulator"], ["New simulation"]])
      + `<form class="rp-card sim-new" id="simNewForm" novalidate aria-labelledby="simNewH"><h2 id="simNewH">New simulation</h2>${steps}`
      + `<h3 class="sim-step-h" id="simStepH" tabindex="-1">Step ${draft.step + 1} of ${STEPS.length}: ${STEPS[draft.step][1]}</h3>${part}`
      + `<p class="sim-err" id="simNewErr" role="alert">${esc(draft.err)}</p>`
      + `<div class="sim-actions"><a class="btn" href="/simulator">Cancel</a>${draft.step ? '<button type="button" class="btn" id="simNewBack">Back</button>' : ""}<button type="submit" class="btn primary" id="simNewGo">${last ? "Create" : "Next"}</button></div></form>`;
    if (focus) {
      const el = draft.at ? body().querySelector(draft.at === "name" ? "#simNewName" : `input[name=${{ windows: "simWin", markets: "simMkt" }[draft.at] || "simWin"}]`) : at === "name" ? $("simNewName") : $("simStepH");
      if (el) el.focus();
    }
    if (root.setTitle) setTitle("New simulation", "Simulator");
  }
  function readForm() {
    const f = $("simNewForm"); if (!f) return;
    const all = (n) => [...f.querySelectorAll(`input[name=${n}]:checked`)].map((x) => x.value);
    const at = STEPS[draft.step][0];
    if (at === "name") draft.name = $("simNewName").value.trim();
    if (at === "windows") draft.windows = all("simWin");
    if (at === "style") draft.style = all("simStyle")[0] || "day";
    if (at === "markets") draft.markets = all("simMkt");
    if (at === "summary") draft.layers = all("simLayer");
  }
  // what a step needs before the next: said at its field, focus on it
  function stepProblem() {
    const at = STEPS[draft.step][0];
    if (at === "name" && !draft.name) return ["Give this simulation a name.", "name"];
    if (at === "windows" && !draft.windows.length) return ["Leave one window on at least.", "windows"];
    if (at === "markets" && !draft.markets.length) return ["Pick one market at least.", "markets"];
    return null;
  }
  function toStep(i) { readForm(); draft.err = ""; draft.at = ""; draft.step = Math.max(0, Math.min(STEPS.length - 1, i)); newPage(true); }
  async function create() {
    if (busy) return;
    readForm(); draft.err = ""; draft.at = "";
    const p = stepProblem();
    if (p) { [draft.err, draft.at] = p; return newPage(true); }
    if (draft.step < STEPS.length - 1) { draft.step++; return newPage(true); }
    busy = true;
    const btn = $("simNewGo"); btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const key = draft.key || (draft.key = API().newKey()); // a double click or a retry: the same key, one simulation
    const indicators = LAYERS.filter(([k]) => draft.layers.includes(k)).flatMap((l) => l[2]);
    const r = await API().create({ name: draft.name, style: draft.style, sessions: draft.windows, indicators, markets: draft.markets }, key);
    if (r.ok) { // its page, where its settings can still change until day 1 is dealt
      busy = false;
      Object.assign(draft, fresh());
      list = null; sim = null;
      return go(`/simulator/${r.data.id}`);
    }
    busy = false;
    if (r.status) draft.key = null; // refused: a new try is a new request. No answer: the retry keeps its key, one simulation
    const k = API().kind(r.problem), onName = ((r.problem.errors || [])[0] || {}).pointer === "/name";
    if (k === "name-taken" || onName) { draft.step = 0; draft.at = "name"; }
    draft.err = k === "name-taken" ? "Another simulation has this name. Pick another." : k === "invalid" && onName ? "Use 1 to 28 characters: letters, digits and spaces." : r.problem.detail || r.problem.title;
    newPage(true);
  }

  // ---- /simulator/<id>: its next day and its days
  async function ready(my, cid) { // the simulation and its days: true when both are in and still wanted
    const ok = await loadSim(cid, true);
    if (my !== token) return false;
    if (ok === null) { body().innerHTML = crumbs([["Simulator", "/simulator"], ["Simulation not found"]]) + emptyState(EMPTY.noSim); return false; }
    if (!ok) { body().innerHTML = emptyState(EMPTY.offline); return false; }
    return true;
  }
  // what he did on a day, and how it went
  const SIDE = { long: "Buy", short: "Sell" };
  const filled = (p) => p.result && ["stop", "target", "open"].includes(p.result.exit);
  function dayWhat(d) {
    const ps = d.positions || [], ts = ps.filter(filled);
    if (d.status !== "done") return ps.length ? `${plural(ps.length, "plan", "plans")} so far` : "Nothing placed yet";
    if (!ps.length) return "No trade";
    if (!ts.length) return `${plural(ps.length, "plan", "plans")}, no trade`;
    return ts.length === 1 ? SIDE[ts[0].side] : `${ts.length} trades`;
  }
  function dayResult(d) {
    const ps = d.positions || [];
    if (d.status !== "done") return "Open";
    if (!ps.length) return "pass";
    const rs = ps.filter((p) => p.result && Number.isFinite(p.result.R));
    if (rs.length) return fmtR(rs.reduce((a, p) => a + p.result.R, 0));
    const x = ps[ps.length - 1].result || {};
    return x.exit === "not triggered" ? "never reached the entry" : x.exit === "cancelled" ? "cancelled before the fill" : x.exit === "void" ? "void" : x.exit === "open" ? "still open" : "no trade";
  }
  async function simPage(cid) {
    frame(false);
    const my = ++token;
    if (!sim || sim.id !== cid) body().innerHTML = waiting("Simulator");
    const [here] = await Promise.all([ready(my, cid), loadDays()]);
    if (!here || my !== token) return;
    if (root.setTitle) setTitle(sim.name, "Simulator");
    if (sim.status === "archived") { body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name]]) + emptyState(EMPTY.archived); return; }
    if (sim.status === "locked") watchDays();
    const mine = days.filter((d) => d.status !== "set aside").slice().reverse();
    // its settings: changed here until its first day is dealt, then frozen (PLAN.md Chapter 2)
    const cfg = sim.config || {}, open = sim.status === "locked" && !days.length;
    const set = `<section class="rp-card sim-card sim-settings" aria-labelledby="simSetH"><h3 id="simSetH">Settings</h3><dl class="sim-sum">`
      + `<div class="sim-sum-row"><dt>Windows</dt><dd>${esc(((cfg.windows || {}).checkpoints || []).map((w) => nameOf(WINDOWS, w)).join(", "))}</dd></div>`
      + `<div class="sim-sum-row"><dt>Style</dt><dd>${esc(STYLE_NAME[(cfg.goal || {}).style] || "")}</dd></div>`
      + `<div class="sim-sum-row"><dt>Markets</dt><dd>${esc(marketsText(sim.markets || ALL()))}</dd></div></dl>`
      + (open ? `<p class="k">You can change these until day 1 is dealt. Then they freeze.</p><div class="review-btns"><a class="btn" href="${home()}/settings">Change settings</a></div>`
        : sim.status === "locked" ? `<p class="k">Frozen since day 1 was dealt. To change one, copy the simulation from its menu on the Simulator page. A market can still be added: its days are marked added later.</p><div class="review-btns"><a class="btn" href="${home()}/settings">Add markets</a></div>` : "")
      + (sim.added_later && Object.keys(sim.added_later).length ? `<p class="k">Added later: ${esc(Object.entries(sim.added_later).map(([k, d]) => `${k} on ${d}`).join(", "))}.</p>` : "")
      + `</section>`;
    const head = `<div class="rp-head sim-head"><div class="sim-head-t"><h2>${esc(sim.name)}</h2><p class="k" id="simCount">${esc(STYLE_NAME[sim.style] || "")}. ${esc(count(sim))}</p></div>${sim.status === "locked" ? action(sim, "", true) : ""}</div>`;
    const note = sim.status === "before" ? `<section class="rp-card sim-card" aria-labelledby="simBeforeH"><h3 id="simBeforeH">From an earlier build</h3><p class="k">An earlier build of the Simulator made this one. Its days are kept as they were and no new day is dealt in it. Rename, archive or delete it from its menu on the Simulator page, or start a new simulation.</p><div class="review-btns"><a class="btn primary" href="/simulator/new">New simulation</a><a class="btn" href="/simulator">Simulator</a></div></section>` : "";
    const system = sim.status === "graduated" ? `<section class="rp-card sim-card" aria-labelledby="simSysH"><h3 id="simSysH">Live</h3><p class="k">This simulation is a system. Its days are kept as they were.</p><div class="review-btns">${AFTER.map(([k, name]) => `<a class="btn" href="/systems/${esc(sim.id)}/${k}">${name}</a>`).join("")}</div></section>` : "";
    // your days, as the wireframe's right column: a row opens its day
    const daysPart = `<div class="sim-sh"><h3 id="simDaysH">Your days</h3><span class="k">${mine.length ? `${plural(mine.length, "day", "days")}, the newest first` : ""}</span></div>`
      + (mine.length ? `<div class="tbl-wrap" tabindex="0" role="region" aria-label="Each day, what you did and its result"><table class="rp-table" id="simDays"><caption class="sr">Your days</caption><thead><tr><th scope="col">Day</th><th scope="col">What</th><th scope="col" class="num">Result</th></tr></thead>`
        + `<tbody>${mine.map((d) => `<tr class="sim-row" data-open="${home()}/days/${esc(d.id)}"><th scope="row"><a href="${home()}/days/${esc(d.id)}">Day ${d.n}</a>${d.added_later ? ' <span class="pill">Added later</span>' : ""}</th><td>${esc(dayWhat(d))}</td><td class="num">${esc(dayResult(d))}</td></tr>`).join("")}</tbody></table></div>`
        : sim.status === "locked" ? emptyState(EMPTY.noDays) : `<p class="k">No day was ended in it.</p>`);
    body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name]]) + head + (sim.status === "locked" && !sim.open && !sim.paused ? daysWait() : "") + note + system + set + (sim.status === "locked" ? `<section class="rp-card sim-card sim-ideas" id="simIdeas" aria-labelledby="simIdeasH"><h3 id="simIdeasH">Ideas</h3>${sk("70%")}</section>` : "") + `<div id="simHowBox" class="sim-how"><div class="rp-card sim-surface"><section class="sim-sec">${sk("60%")}</section><section class="sim-sec"><div class="sim-cols"><div class="sim-col">${sk("80%")}</div><div class="sim-col">${daysPart}</div></div></section></div></div>`;
    if (root.SimulatorHow) root.SimulatorHow.show(sim, $("simHowBox"), { mode: "summary", days: daysPart });
    if (sim.status === "locked") ideasPart(my, cid);
  }
  // ---- /search: ask the history with no simulation open (plan-additions A9). The search space is a simulation of its
  // own kind, kept off his list: its ideas take every idea route, Study only, every day shown seen. "Make it an idea"
  // carries one into a simulation
  let searching = false;
  async function searchPage() {
    frame(false);
    const my = ++token;
    searching = true;
    if (root.setTitle) setTitle("Search");
    body().innerHTML = waiting("Search");
    const sp = await API().searchSpace();
    if (my !== token) return;
    if (!sp.ok) { body().innerHTML = `<div class="rp-head sim-head"><h2>Search</h2></div>` + emptyState(EMPTY.offline); return; }
    const ok = await loadSim(sp.data.id, true);
    if (my !== token) return;
    if (!ok) { body().innerHTML = emptyState(EMPTY.offline); return; }
    const l = await API().list();
    if (my !== token) return;
    searchTargets = l.ok ? l.data.courses.filter((x) => x.status === "locked") : [];
    const pct = sp.data.study_days ? Math.round((100 * sp.data.seen_days) / sp.data.study_days) : 0;
    body().innerHTML = `<div class="rp-head sim-head"><div class="sim-head-t"><h2>Search</h2><p class="k" id="searchSeen">Ask the history a question, in words or with a drawing. It reads Study only. You have seen ${plural(sp.data.seen_days, "day", "days")} of Study, ${pct}%: each day it shows you is never served blind.</p></div></div>`
      + `<section class="rp-card sim-card sim-ideas" id="simIdeas" aria-labelledby="simIdeasH"><h3 id="simIdeasH">Ideas</h3>${sk("70%")}</section>`
      + `<section class="rp-card sim-card" id="simShapes" aria-labelledby="simShapesH"><h3 id="simShapesH">Charts like this one</h3><p class="k">Pick a market and a moment of Study: the shape of the 1H candles closed before it is looked for across Study. They are only proposals, never a condition.</p>`
      + `<form class="sim-idea-new" id="simShapeForm" novalidate><div class="sim-field"><label for="simShapeCoin">Market</label><select id="simShapeCoin">${ALL().map((x) => `<option>${esc(x)}</option>`).join("")}</select></div>`
      + `<div class="sim-field"><label for="simShapeAt">When, Berlin time</label><input type="datetime-local" id="simShapeAt"></div><p class="sim-err" id="simShapeErr" role="alert"></p>`
      + `<div class="sim-actions"><button type="submit" class="btn" id="simShapeGo">Find charts like it</button></div></form><div id="simShapeList" role="status"></div></section>`;
    ideasPart(my, sp.data.id);
  }
  let searchTargets = [];
  // on the Search page: the way into a simulation of his, the idea as it stands carried whole
  function carryOf(i) {
    if (!searching || !i.condition || !i.condition.setup) return "";
    if (!searchTargets.length) return `<p class="k">Make a simulation first: an idea from here is carried into one.</p>`;
    return `<form class="sim-idea-carry" data-carry="${esc(i.id)}" novalidate><div class="sim-field"><label for="simCarry-${esc(i.id)}">Make it an idea in</label><select id="simCarry-${esc(i.id)}">${searchTargets.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select></div>`
      + `<p class="sim-err" role="alert"></p><div class="sim-actions"><button type="submit" class="btn">Make it an idea</button></div></form>`;
  }
  async function findShapes() {
    const v = $("simShapeAt").value, err = $("simShapeErr"), btn = $("simShapeGo");
    if (!v) { err.textContent = "Say when, in Berlin time."; $("simShapeAt").focus(); return; }
    if (busy) return;
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().searchShapes($("simShapeCoin").value, berlinMs(v));
    busy = false; btn.removeAttribute("aria-disabled"); btn.classList.remove("busy");
    if (!r.ok) { err.textContent = r.problem.detail || r.problem.title; return; }
    err.textContent = "";
    const m = r.data.matches;
    $("simShapeList").innerHTML = m.length ? `<ul class="sd-notes">${m.map((x) => `<li>${esc(x.coin)}, ${esc(berlinAt(x.from))} to ${esc(berlinAt(x.to))} <a class="btn sm" href="/chart/${esc(x.coin)}/1h?at=${new Date(x.to).toISOString().slice(0, 16)}Z&cut=1">Open on the chart</a></li>`).join("")}</ul>` : `<p class="k">No chart of Study is shaped like it.</p>`;
  }
  async function carry(form) {
    if (busy || !sim) return;
    const to = form.querySelector("select").value, btn = form.querySelector("button[type=submit]");
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().importIdea(to, sim.id, form.dataset.carry, API().newKey());
    busy = false;
    if (!r.ok) return settle(r, btn, form.dataset.carry);
    if (root.toast) toast("Carried: its condition, its examples and your answers.");
    sim = null; list = null;
    go(`/simulator/${to}`);
  }

  // ---- its ideas (PLAN.md Chapter 3): a window and his words, the card Claude writes back, the card's questions
  let ideaErr = "";
  // with Claude off (Settings), an idea is built from the form: each check picked from the engine's own facts, written as
  // the reader's line (POST /ideas/form). A line it cannot check is refused whole (PLAN.md Chapter 5, Update 1 c16-002)
  let aiOn = true, formChecks = [{ fact: "session", tf: "", value: "London" }], formName = "";
  const DIRS = [["1", "Up"], ["-1", "Down"], ["0", "Neither"]];
  const SESSIONS = [["Asia", "Asia"], ["London", "London"], ["Out1", "After London"], ["NYAM", "NY AM"], ["Out2", "NY midday"], ["NYPM", "NY PM"], ["Out3", "After NY PM"]];
  const FACTS = {
    session: { label: "The session", tf: false, values: SESSIONS },
    swingBias: { label: "Swing direction", tf: true, values: DIRS },
    internal: { label: "Last break's direction", tf: true, values: DIRS },
    "lastBreak.kind": { label: "Last break's kind", tf: true, values: [["choch", "CHoCH"], ["bos", "BOS"]] },
    ema: { label: "EMA state", tf: true, values: DIRS },
  };
  const TFS_ = ["5m", "15m", "1h", "4h", "1d"];
  function formCheckOf(x) {
    const [fact, field] = x.fact.split(".");
    const v = FACTS[x.fact].values === DIRS ? Number(x.value) : x.value;
    return { ref: { fact, ...(FACTS[x.fact].tf ? { tf: x.tf || "1h" } : {}), ...(field ? { field } : {}) }, is: v };
  }
  function ideaFormHtml() {
    const row = (x, n) => {
      const f = FACTS[x.fact];
      return `<div class="sim-form-check"><div class="sim-field"><label for="simFF-${n}">Check ${n + 1}</label><select id="simFF-${n}" data-fc="${n}" data-k="fact">${Object.entries(FACTS).map(([k, v]) => `<option value="${k}"${k === x.fact ? " selected" : ""}>${esc(v.label)}</option>`).join("")}</select></div>`
        + (f.tf ? `<div class="sim-field"><label for="simFT-${n}">Timeframe</label><select id="simFT-${n}" data-fc="${n}" data-k="tf">${TFS_.map((t) => `<option${t === (x.tf || "1h") ? " selected" : ""}>${t}</option>`).join("")}</select></div>` : "")
        + `<div class="sim-field"><label for="simFV-${n}">Is</label><select id="simFV-${n}" data-fc="${n}" data-k="value">${f.values.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(x.value) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`
        + (formChecks.length > 1 ? `<div class="sim-actions"><button type="button" class="btn" data-fc-off="${n}">Remove</button></div>` : "") + `</div>`;
    };
    return `<form class="sim-idea-new" id="simIdeaFormAI" novalidate><p><b>From the form</b></p><p class="k">Claude is off. Build the idea from the engine's facts: every check must hold at the window's close.</p>`
      + `<div class="sim-field"><label for="simFName">Name</label><input type="text" id="simFName" maxlength="40" autocomplete="off" value="${esc(formName)}"></div>`
      + `<div class="sim-field"><label for="simIdeaWin">Window</label><select id="simIdeaWin">${WINDOWS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}<option value="any">Any time of day</option></select></div>`
      + formChecks.map(row).join("")
      + `<div class="sim-actions"><button type="button" class="btn" id="simFAdd">Add a check</button></div>`
      + `<p class="sim-err" id="simIdeaErr" role="alert">${esc(ideaErr)}</p><div class="sim-actions"><button type="submit" class="btn primary" id="simIdeaGo">Build the idea</button></div></form>`;
  }
  // the readings of his drawing (plan-additions A3): each with its parts, and the chart at his drawing's moment. He picks
  // one, the card takes it. The product asking him here is the product working
  function readingsOf(i) {
    const k = i.card, at = i.drawing ? i.drawing.t : null;
    const chart = i.drawing ? `<a class="btn sm" href="/chart/${esc(i.drawing.coin)}/5m?at=${new Date(at).toISOString().slice(0, 16)}Z&cut=1">Open your drawing on the chart</a>` : "";
    // where they disagree (UPDATE-1.md Chapter 16, Two readings): days one opens a window and the other opens none
    const names = k.readings.map((r, n) => r.name || `Reading ${n + 1}`);
    const differ = i.differ
      ? (i.differ.length
        ? `<p class="k">Where they disagree, on days of Study you had not seen:</p><ul class="sd-notes sim-differ">${i.differ.map((x) => `<li>${esc(x.coin)}, ${esc(berlinAt(x.t))}: ${esc(names[x.opens])} opens, ${esc(names[1 - x.opens])} does not. <a href="/chart/${esc(x.coin)}/5m?at=${new Date(x.t).toISOString().slice(0, 16)}Z&cut=1">Open on the chart</a></li>`).join("")}</ul>`
        : `<p class="k">They opened on the same days in every month read: no day to show.</p>`)
      : `<div class="sim-actions"><button type="button" class="btn" data-differ="${esc(i.id)}">Show where they differ</button></div>`;
    return `<form class="sim-idea-q sim-readings" data-idea="${esc(i.id)}" data-readings="1" novalidate><p><b>More than one reading fits your ${i.drawing ? "drawing" : "words"}. Which is yours?</b></p>${chart}${differ}`
      + `<div class="sim-choices" role="radiogroup" aria-label="The readings">${k.readings.map((r, n) => choice(`reading-${esc(i.id)}`, String(n + 1), esc(r.name), r.condition.map((x) => esc(x.words.charAt(0).toUpperCase() + x.words.slice(1))).join(". "), "radio", false)).join("")}</div>`
      + `<div class="sim-actions"><button type="submit" class="btn primary">This one is mine</button></div></form>`;
  }
  // what the comparisons say, in words (UPDATE-1.md Chapter 16, stress test Move, not level): a level that adds nothing,
  // or a move that explains it, said plainly (the count's verdict, tools/search.js comparisonVerdict)
  function verdictOf(v) {
    if (!v) return "";
    const said = [];
    if (v.moveExplains) said.push("The same move without the idea did the same: the move explains what price did, not the idea.");
    if (v.levelAddsNothing) said.push("The level adds nothing: the same move at a level moved at random did the same.");
    return said.length ? `<p class="k sim-verdict">${said.map(esc).join(" ")}</p>` : "";
  }
  // what the system reads of each part, or what it cannot check yet. A newer card asks to be read again
  function conditionOf(i) {
    const k = i.condition, again = !k || k.out_of_date;
    const button = again ? `<div class="sim-actions"><button type="button" class="btn${k ? "" : " primary"}" data-cond="${esc(i.id)}">${k ? "Read it again" : "Read the condition"}</button></div>` : "";
    if (!k) return `<p class="k">Read into a condition, each part is said back as the system checks it.</p>${button}`;
    // read whole: the idea said once, in order. Waiting: each part, the ones it cannot check yet said so
    const read = k.setup ? `<p class="sim-idea-said">${esc(k.words)}</p>`
      : `<ul class="sd-notes">${k.parts.map((x) => `<li>${x.gap ? `<b>Not yet:</b> ${esc(x.words)}. ${esc(x.gap)}` : esc(x.said)}</li>`).join("")}</ul><p class="k">The idea waits for the parts it cannot check yet. Change your words, or keep it for later.</p>`;
    // read from his words by Claude: nothing runs until he says it is what he means (UPDATE-1.md Chapter 16, Part 1)
    const back = needsReadBack(i)
      ? `<p class="k">Read it back. Nothing runs until you say this is what you mean. If it is not, change your words.</p><div class="sim-actions"><button type="button" class="btn primary" data-readback="${esc(i.id)}" data-reading="${esc(String(k.reading))}">This is what I mean</button></div>`
      : "";
    return `<div class="sim-idea-cond"><p><b>What the system reads</b>${k.out_of_date ? ' <span class="pill">From an earlier card</span>' : ""}</p>${read}</div>${button}${back}`;
  }
  const needsReadBack = (i) => Boolean(i.condition && i.condition.setup && !i.condition.out_of_date && i.condition.by === "words" && !i.condition.read_back);
  // its examples (PLAN.md Chapter 3 step 2): each a real case of Study, opened on the chart cut at its moment. What the
  // system says of each stays hidden until he answered, so his yes or no is his own
  const berlinAt = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(t));
  const KIND = { clear: "one", edge: "one, at the edge of its window", near: "not one" };
  function examplesOf(i) {
    const k = i.condition;
    if (!k || !k.setup || k.out_of_date || needsReadBack(i)) return "";
    const ask = (label, primary) => `<div class="sim-actions"><button type="button" class="btn${primary ? " primary" : ""}" data-ex="${esc(i.id)}">${label}</button></div>`;
    const broken = (k.broken || []).length ? `<p class="sim-err">This reading loses ${plural(k.broken.length, "example you judged", "examples you judged")}: ${esc(k.broken.map((b) => `${b.coin} on ${berlinAt(b.t)}, you said ${b.want === "in" ? "yes" : "no"}`).join(". "))}.</p>` : "";
    if (!i.examples.length) return broken + `<p class="k">Before any count you see its examples from Study: clear cases, near misses and edge cases. Each day shown is seen and never served blind.</p>` + ask("Show its examples", true);
    const j = i.judged, done = j && j.verdicts.length === i.examples.length && j.verdicts[0].t === i.examples[0].t;
    if (done) {
      const off = j.verdicts.filter((v) => !v.agree);
      const head = `<p><b>You and the system agree on ${j.agreed} of ${j.of}</b></p>`;
      if (j.confirmed) return broken + `<div class="sim-idea-ex">${head}<p class="k">The condition is confirmed.</p></div>` + countOf(i);
      const why = off.length ? `<ul class="sd-notes">${off.map((v) => `<li>${esc(v.coin)} on ${esc(berlinAt(v.t))}: the system says it is ${esc(KIND[v.kind])}${v.kind === "near" && v.failed != null ? `, it fails part ${v.failed + 1} of the card` : ""}. You said ${v.yes ? "yes" : "no"}: ${esc(v.why)}</li>`).join("")}</ul><p class="k">Change your words where you disagree: a new card is written from them, then you see a fresh set.</p>`
        + `<form class="sim-idea-reword" data-reword="${esc(i.id)}" novalidate><div class="sim-field"><label for="simReword-${esc(i.id)}">Your words, changed</label><textarea id="simReword-${esc(i.id)}" rows="3" maxlength="2000">${esc(i.words)}</textarea></div><p class="sim-err" role="alert"></p><div class="sim-actions"><button type="submit" class="btn primary">Write the card again</button></div></form>`
        : `<p class="k">You agree on all of them, but 8 of 8 needs 8. Its markets gave ${j.of}: see a fresh set.</p>`;
      return broken + `<div class="sim-idea-ex">${head}${why}</div>` + ask("Show a fresh set", false);
    }
    const few = i.examples.length < 8 ? `<p class="k">Only ${plural(i.examples.length, "example", "examples")} found on its markets. 8 of 8 needs 8.</p>` : "";
    return broken + `<form class="sim-idea-ex" data-judge="${esc(i.id)}" novalidate><p><b>Is each one what you mean?</b></p>${few}`
      + i.examples.map((x) => `<fieldset class="sim-ex"><legend>Example ${x.n + 1}: ${esc(x.coin)}, ${esc(berlinAt(x.t))}</legend><a class="btn sm" href="/chart/${esc(x.coin)}/5m?at=${new Date(x.t).toISOString().slice(0, 16)}Z&cut=1">Open on the chart</a>`
        + `<div class="sim-choices sim-choices-s" role="radiogroup" aria-label="Example ${x.n + 1}">${choice(`ex-${esc(i.id)}-${x.n}`, "yes", "Yes, that is it", "", "radio", false)}${choice(`ex-${esc(i.id)}-${x.n}`, "no", "No", "", "radio", false)}</div>`
        + `<div class="sim-field"><label for="exWhy-${esc(i.id)}-${x.n}">Why</label><input type="text" id="exWhy-${esc(i.id)}-${x.n}" maxlength="500" autocomplete="off"></div></fieldset>`).join("")
      + `<p class="sim-err" role="alert"></p><div class="sim-actions"><button type="submit" class="btn primary">Send</button></div></form>`;
  }
  // its windows counted (PLAN.md Chapter 3 step 4): Study in full, Check and the Exam their counts only, and the weeks
  // an account takes on them. While it counts, the card asks again every few seconds
  let countTimer = null;
  function countOf(i) {
    const n = i.count;
    if (i.counting) { clearTimeout(countTimer); countTimer = setTimeout(() => sim && ideasPart(token, sim.id), 3000); return `<p class="k" role="status">Counting its windows on every market and year.</p>`; }
    const failed = i.count_failed ? `<p class="sim-err">The count stopped: ${esc(i.count_failed.why)}</p>` : "";
    if (!n) return failed + `<p class="k">Before you trade one window, count them: how many, where and when, and whether they can carry an account.</p><div class="sim-actions"><button type="button" class="btn primary" data-count="${esc(i.id)}">Count its windows</button></div>`;
    const p = n.parts, s = p.study, e = n.enough;
    const top = (o, k) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, k).map(([x, v]) => `${x} ${v}`).join(", ");
    const row = (label, v) => `<div class="sim-sum-row"><dt>${label}</dt><dd>${esc(v)}</dd></div>`;
    // a figure: its windows and its days (a count made before gives its windows only)
    const num = (v) => (typeof v === "number" ? v : v.windows);
    const fig = (v) => (typeof v === "number" ? `${v}` : `${v.windows} on ${plural(v.days, "day", "days")}`);
    const part = (x) => `${plural(x.windows, "window", "windows")} on ${plural(x.days, "day", "days")}${x.a_week != null ? `, about ${x.a_week} a week` : ""}`;
    return `<div class="sim-idea-count"><p><b>Its windows</b></p><dl class="sim-sum">${row("Study", part(s))}${row("Check", part(p.check))}${row("Exam", part(p.exam))}`
      // years in order, weekdays Monday to Sunday, markets by how many
      + `${row("By year", Object.entries(s.by_year || {}).sort((a, b) => a[0] - b[0]).map(([y, v]) => `${y} ${fig(v)}`).join(", "))}${row("By market", Object.entries(s.by_market || {}).sort((a, b) => num(b[1]) - num(a[1])).slice(0, 8).map(([k, v]) => `${k} ${fig(v)}`).join(", "))}`
      + `${row("By weekday", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].filter((d) => (s.by_weekday || {})[d]).map((d) => `${d} ${fig(s.by_weekday[d])}`).join(", "))}`
      + `${s.a_day != null ? row("On a day with one", `${s.a_day} ${s.a_day === 1 ? "window" : "windows"} across your markets`) : ""}</dl>`
      + factsOf(p.facts)
      + pathsOf(p.paths)
      // his windows, served blind one at a time from the half of Study the facts never read (PLAN.md Chapter 4)
      + (i.judged && i.judged.confirmed && sim && sim.status === "locked" && !searching ? `<p class="k">Trade its windows blind, one at a time: the market and the date stay hidden until you commit.</p><div class="sim-actions"><button type="button" class="btn primary" data-window="${esc(i.id)}">Trade a window</button></div>` : "")
      + (e.a_week ? `<p>About ${e.a_week} windows a week on your markets. Passing your account takes about ${e.trades_needed} trades at +0.20R a trade: ${e.weeks_every} weeks taking every window, ${e.weeks_four_in_ten} weeks taking 4 in 10.</p>` : `<p>No window on Study: it cannot carry an account.</p>`)
      + `</div>`;
  }
  // what price usually does after its windows, beside a random minute of the same session window (PLAN.md Chapter 3):
  // each line with its count and days. Facts describe: no entry, no stop, no R, never a signal
  function factsOf(f) {
    if (!f || !f.windows.n) return "";
    const pct = (x) => `${x > 0 ? "+" : ""}${x.toFixed(2)}%`;
    const line = (label, a) => (a && a.n ? `<span class="sim-fact"><b>${label}</b>: higher in ${a.higher}% of ${plural(a.n, "case", "cases")} on ${plural(a.days, "day", "days")}, middle ${pct(a.ret.mid)} (half between ${pct(a.ret.low)} and ${pct(a.ret.high)}), ran up ${a.up.mid.toFixed(2)}% and down ${a.down.mid.toFixed(2)}%</span>` : `<span class="sim-fact"><b>${label}</b>: none</span>`);
    return `<p><b>What price usually does</b></p><p class="k">Measured forward from the price at its open, on half its Study days. The other half is kept back for the windows you trade blind, so these facts never show how one of them ended. A fact matters only where it differs from a random minute of the same window.</p>`
      + `<dl class="sim-sum">${f.horizons.map((h) => `<div class="sim-sum-row"><dt>After ${esc(h)}</dt><dd>${line("Its windows", f.windows.at[h])}${line("A random minute", f.baseline.at[h])}</dd></div>`).join("")}</dl>`;
  }
  // Paths (UPDATE-1.md Chapter 16, Part 2): what price did next in the idea's yardstick, as bands where paths were
  // common, never one average line, then which came first for each target and stop, beside its two comparisons
  function pathsOf(x) {
    if (!x || !x.cases) return "";
    const unit = x.yardstick ? `the ${x.yardstick}` : "its yardstick";
    const head = `<p><b>What price did next</b></p><p class="k">In ${esc(unit)}, from each window's open to its end, ${x.side === "short" ? "a fall drawn up" : "a rise drawn up"}. ${plural(x.cases, "case", "cases")} on ${plural(x.days, "day", "days")}${x.unclean ? `, ${x.unclean} unclean` : ""}, on the same half of Study as the facts.</p>`;
    let fan = "";
    if (x.fan && x.fan.length > 1) {
      const W = 600, Hh = 160, last = x.fan[x.fan.length - 1].i || 1;
      const lo = Math.min(0, ...x.fan.map((f) => f.p10)), hi = Math.max(0, ...x.fan.map((f) => f.p90)), span = hi - lo || 1;
      const X = (i) => ((i / last) * W).toFixed(1), Y = (v) => (Hh - ((v - lo) / span) * Hh).toFixed(1);
      const band = (a, b, cls) => `<polygon class="${cls}" points="${x.fan.map((f) => `${X(f.i)},${Y(f[a])}`).join(" ")} ${[...x.fan].reverse().map((f) => `${X(f.i)},${Y(f[b])}`).join(" ")}"/>`;
      fan = `<figure class="sim-fan"><svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" role="img" aria-label="The middle 80 percent and the middle half of the paths, minute by minute, with the middle path">`
        + band("p10", "p90", "sim-fan-80") + band("p25", "p75", "sim-fan-50")
        + `<line class="sim-fan-zero" x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}"/>`
        + `<polyline class="sim-fan-mid" points="${x.fan.map((f) => `${X(f.i)},${Y(f.p50)}`).join(" ")}"/></svg>`
        + `<figcaption class="k">Light: where 80 in 100 paths were. Dark: the middle half. The line: the middle path. The thin line across: the price at the open. ${last} minutes, while 30 paths or more were left.</figcaption></figure>`;
    } else fan = `<p class="k">Fewer than 30 paths: no fan yet.</p>`;
    const pct = (r) => (r ? `${Math.round(r.value * 100)}% (${Math.round(r.low * 100)} to ${Math.round(r.high * 100)})` : "none");
    const targets = [...new Set(x.cells.map((c) => c.target))], stops = [...new Set(x.cells.map((c) => c.stop))];
    const cell = (t, s) => x.cells.find((c) => c.target === t && c.stop === s);
    // the third comparison only when the idea names a level (a session's high or low): that level moved at random
    const lv = Boolean(x.level);
    const table = `<table class="rp-table sim-first"><caption class="k">Which came first: how often the target was reached before the stop, with its range of luck from days. Beside it, a normal moment and the same move without the idea${lv ? ", and the level it names moved at random" : ""}. A cell marked "differs" stands apart from ${lv ? "all three" : "both"}.</caption>`
      + `<thead><tr><th scope="col">Target, stop</th>${stops.map((s) => `<th scope="col">Stop ${s}</th>`).join("")}</tr></thead><tbody>`
      + targets.map((t) => `<tr><th scope="row">Target ${t}</th>${stops.map((s) => { const c = cell(t, s); return `<td>${pct(c.idea)}<br><span class="k">normal ${pct(c.normal)}, move ${pct(c.move)}${lv ? `, moved level ${pct(c.level)}` : ""}</span>${c.differs ? `<br><b>differs</b>` : ""}</td>`; }).join("")}</tr>`).join("")
      + `</tbody></table>`
      + verdictOf(x.verdict);
    // the plain version: the simplest trade of the idea, a benchmark, never a system (Chapter 16 Part 2)
    const p = x.plain, rR = (r) => (r ? `${r.value >= 0 ? "+" : ""}${r.value.toFixed(2)}R (${r.low.toFixed(2)} to ${r.high.toFixed(2)})` : "none");
    const plain = p && p.trades
      ? `<p><b>The plain version</b></p><p class="k">Its simplest trade, a benchmark and not a system: ${esc(p.rule)}. ${plural(p.trades, "trade", "trades")} on ${plural(p.days, "day", "days")}: a middle of ${rR(p.mean)} a trade, ${Math.round(p.won.value * 100)}% won. The same trade at normal moments: ${rR(p.normal.mean)} on ${plural(p.normal.trades, "trade", "trades")}.</p>`
      : "";
    // the year check: one word, and the years it read (UPDATE-1.md Chapter 16, frozen facts)
    const yc = x.years, YEAR_WORD = { confirmed: "Confirmed", unstable: "Unstable", "too few to say": "Too few to say" };
    const years = yc
      ? `<p><b>The year check</b>: ${esc(YEAR_WORD[yc.word] || yc.word)}</p><p class="k">${yc.word === "too few to say"
        ? "Each year left out is predicted by the others. That needs two years with 30 cases on 15 days or more."
        : `Each year left out, predicted by the others: ${yc.years.map((y) => `${y.year} ${y.holds ? "held" : "did not hold"} (${plural(y.cases, "case", "cases")})`).join(", ")}.${yc.word === "unstable" ? " Its facts are shown, and never used live." : ""}`}</p>`
      : "";
    return `<div class="sim-paths">${head}${fan}${years}${plain}${table}</div>`;
  }
  // a case he says it missed (plan-additions A4): a market and a Berlin moment of Study, and why it opened no window
  // there: the part that failed, what it found, by how much, and the change that lets it in, said, never made for him
  const berlinMs = (local) => { // "2024-01-08T09:30" as Berlin wall time, to its moment
    const guess = Date.parse(`${local}:00Z`);
    const at = (t) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)).map((x) => [x.type, x.value])); return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`); };
    return guess - (at(guess) - guess);
  };
  function missedOf(i) {
    const k = i.condition;
    if (!k || !k.setup || k.out_of_date) return "";
    const m = i.missed, a = m && m.answer;
    let said = "";
    if (a) {
      const head = `<p><b>${esc(m.coin)} on ${esc(berlinAt(m.t))}</b></p>`;
      if (a.found) said = head + `<p>It opened a window that day, at ${esc(berlinAt(a.window))}.</p>`;
      else if (a.later) said = head + `<p>It opened a window later that day, at ${esc(berlinAt(a.later))}.</p>`;
      else if (a.failed && !a.failed.length) said = head + `<p>Every check held there. It opens one window for each ${a.once != null ? `value it names, and that one had its window at ${esc(berlinAt(a.once))}` : "value it names, and that one had its window before"}.</p>`;
      else if (a.outside) said = head + `<p>That moment is in ${esc(a.outside.at)}. The idea reads ${esc(a.outside.reads.join(", "))} only.</p>`;
      else said = head + `<p>It waited on part ${a.part + 1} of the card. What failed:</p><ul class="sd-notes">${a.failed.map((f) => `<li>${esc(f.words.charAt(0).toUpperCase() + f.words.slice(1))}: it found ${esc(f.found == null ? "nothing" : typeof f.found === "number" ? +f.found.toFixed(4) : f.found)}${f.want != null ? `, it wanted ${esc(f.want)}` : ""}${f.by != null ? `, off by ${esc(f.by)}` : ""}.${f.offer ? ` To let this case in: ${esc("than" in f.offer ? `${f.offer.op} ${f.offer.than}` : "within" in f.offer ? `within ${f.offer.within / 60000} minutes` : `is ${f.offer.is}`)}.` : ""}</li>`).join("")}</ul><p class="k">Change your words on the card if this should be one.</p>`;
    }
    const mk = sim.markets || ALL();
    return `<form class="sim-idea-missed" data-missed="${esc(i.id)}" novalidate><p><b>A case it missed</b></p><p class="k">A moment of Study you think should be one: it says which part failed.</p>`
      + `<div class="sim-field"><label for="simMissCoin-${esc(i.id)}">Market</label><select id="simMissCoin-${esc(i.id)}">${mk.map((x) => `<option${m && m.coin === x ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></div>`
      + `<div class="sim-field"><label for="simMissAt-${esc(i.id)}">When, Berlin time</label><input type="datetime-local" id="simMissAt-${esc(i.id)}"></div>`
      + `<p class="sim-err" role="alert"></p><div class="sim-actions"><button type="submit" class="btn">Ask why</button></div><div class="sim-missed-said" role="status">${said}</div></form>`;
  }
  async function askMissed(form) {
    if (busy || !sim) return;
    const iid = form.dataset.missed, v = form.querySelector("input[type=datetime-local]").value, err = form.querySelector(".sim-err");
    if (!v) { err.textContent = "Say when, in Berlin time."; form.querySelector("input[type=datetime-local]").focus(); return; }
    const cid = sim.id, btn = form.querySelector("button[type=submit]");
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().missedIdea(cid, iid, form.querySelector("select").value, berlinMs(v), API().newKey());
    busy = false;
    if (!r.ok) { btn.removeAttribute("aria-disabled"); btn.classList.remove("busy"); err.textContent = r.problem.detail || r.problem.title; return; }
    await ideasPart(token, cid);
  }
  // ---- marked moments (Update 1, Chapter 16 Part 1, "like this"): up to three moments of Study that look like his idea,
  // the engine's facts they share as tickboxes in words, his ticks into an idea from the form. No AI
  let marked = null, markErr = "";
  const checkWords = (c) => {
    const r = c.ref, f = FACTS[r.field ? `${r.fact}.${r.field}` : r.fact];
    if (!f) return null;
    const v = (f.values.find(([x]) => String(x) === String(c.is)) || [null, String(c.is)])[1];
    // a session keeps its name (London), a direction or a kind reads as a word (up, choch stays CHoCH)
    const said = f.values === SESSIONS || /^[A-Z]{2,}/.test(v) ? v : v.toLowerCase();
    return `${r.tf ? `${r.tf.toUpperCase().replace("1D", "Daily")} ` : "The "}${r.tf ? f.label.toLowerCase() : f.label.replace(/^The /, "").toLowerCase()} is ${said}`;
  };
  function markHtml() {
    const rows = [0, 1, 2].map((n) => `<div class="sim-form-check"><div class="sim-field"><label for="simMkC-${n}">Market ${n + 1}</label><select id="simMkC-${n}">${(sim.markets || ALL()).map((x) => `<option>${esc(x)}</option>`).join("")}</select></div>`
      + `<div class="sim-field"><label for="simMkT-${n}">When, Berlin time</label><input type="datetime-local" id="simMkT-${n}"></div></div>`).join("");
    const picks = marked
      ? (marked.length
        ? `<fieldset class="sd-pick"><legend>What they share</legend>${marked.map((c, i) => { const w = checkWords(c); return w ? `<label class="sim-tick"><input type="checkbox" data-mark="${i}" checked><span>${esc(w)}</span></label>` : ""; }).join("")}</fieldset>`
          + `<div class="sim-field"><label for="simMkName">Name</label><input type="text" id="simMkName" maxlength="40" autocomplete="off"></div>`
          + `<div class="sim-field"><label for="simMkWin">Window</label><select id="simMkWin">${WINDOWS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}<option value="any">Any time of day</option></select></div>`
          + `<div class="sim-actions"><button type="button" class="btn primary" id="simMkBuild">Build the idea</button></div>`
        : `<p class="k">These moments share none of the facts the form offers. Mark others, or build the idea from the form.</p>`)
      : "";
    return `<form class="sim-idea-new" id="simMarkForm" novalidate><p><b>From marked moments</b></p><p class="k">Mark up to three moments of Study that look like your idea. The engine lists the facts they share, and you tick what matters. Each day you mark is seen.</p>`
      + rows + `<p class="sim-err" id="simMkErr" role="alert">${esc(markErr)}</p><div class="sim-actions"><button type="submit" class="btn" id="simMkGo">Read these moments</button></div>${picks}</form>`;
  }
  async function readMoments() {
    if (busy || !sim) return;
    const moments = [0, 1, 2].map((n) => ({ coin: $(`simMkC-${n}`).value, v: $(`simMkT-${n}`).value })).filter((m) => m.v).map((m) => ({ coin: m.coin, at: berlinMs(m.v) }));
    if (!moments.length) { markErr = "Mark one moment at least, in Berlin time."; await ideasPart(token, sim.id); const f = $("simMkT-0"); if (f) f.focus(); return; }
    const btn = $("simMkGo");
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().momentsIdea(sim.id, moments, API().newKey());
    busy = false;
    markErr = r.ok ? "" : r.problem.detail || r.problem.title;
    marked = r.ok ? r.data.shared : null;
    await ideasPart(token, sim.id);
    const next = $("simMkBuild") || $("simMkGo"); if (next) next.focus();
  }
  async function buildMarked() {
    if (busy || !sim || !marked) return;
    const ticked = [...document.querySelectorAll("#simMarkForm [data-mark]:checked")].map((x) => marked[Number(x.dataset.mark)]);
    const name = $("simMkName").value.trim();
    if (!ticked.length || !name) { markErr = !ticked.length ? "Tick one fact at least." : "Give the idea a name."; $("simMkErr").textContent = markErr; ($("simMkName").value ? document.querySelector("#simMarkForm [data-mark]") : $("simMkName")).focus(); return; }
    const btn = $("simMkBuild");
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().formIdea(sim.id, { window: $("simMkWin").value, name, parts: [{ part: "context", condition: { steps: [{ checks: ticked }] } }] }, API().newKey());
    busy = false;
    if (!r.ok) { btn.removeAttribute("aria-disabled"); btn.classList.remove("busy"); markErr = r.problem.detail || r.problem.title; $("simMkErr").textContent = markErr; return; }
    marked = null; markErr = "";
    await ideasPart(token, sim.id);
  }
  async function fromDrawing(form) {
    if (busy || !sim) return;
    const v = $("simDrawnAt").value, err = $("simDrawnErr");
    if (!v) { err.textContent = "Say when, in Berlin time."; $("simDrawnAt").focus(); return; }
    const cid = sim.id, btn = $("simDrawnGo");
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().drawnIdea(cid, $("simDrawnCoin").value, berlinMs(v), API().newKey());
    busy = false;
    if (!r.ok) { btn.removeAttribute("aria-disabled"); btn.classList.remove("busy"); err.textContent = r.problem.detail || r.problem.title; return; }
    await ideasPart(token, cid);
  }
  // after an action on an idea: a refusal is said beside the button he pressed and nothing he typed or picked is lost,
  // a success draws the card again with focus on that idea's next action (the review of Chapter 3, M6)
  async function settle(r, btn, iid) {
    if (!r.ok) {
      btn.removeAttribute("aria-disabled"); btn.classList.remove("busy");
      const row = btn.closest(".sim-actions") || btn.parentElement;
      let err = row.previousElementSibling && row.previousElementSibling.classList.contains("sim-err") ? row.previousElementSibling : null;
      if (!err) { err = document.createElement("p"); err.className = "sim-err"; err.setAttribute("role", "alert"); row.before(err); }
      err.textContent = r.problem.detail || r.problem.title;
      return;
    }
    ideaErr = "";
    await ideasPart(token, sim.id);
    const card = document.querySelector(`[aria-labelledby="simIdea-${CSS.escape(iid)}"]`);
    // its next action, in this order (a list of selectors in one query would give the first in the page: the heading)
    const next = card && ["[data-count]", "[data-ex]", "[data-readback]", "[data-cond]", ".sim-idea-ex input", ".sim-idea-q input", ".sim-idea-reword textarea", "h4"].map((q) => card.querySelector(q)).find(Boolean);
    if (next) { if (next.tagName === "H4") next.setAttribute("tabindex", "-1"); next.focus(); }
  }
  async function reword(form) {
    if (busy || !sim) return;
    const words = form.querySelector("textarea").value.trim(), btn = form.querySelector("button[type=submit]");
    if (!words) { form.querySelector(".sim-err").textContent = "Say what you look for."; form.querySelector("textarea").focus(); return; }
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().rewordIdea(sim.id, form.dataset.reword, words, API().newKey());
    busy = false;
    return settle(r, btn, form.dataset.reword);
  }
  async function askCount(btn) {
    if (busy || !sim) return;
    const cid = sim.id;
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().countIdea(cid, btn.dataset.count, API().newKey());
    busy = false;
    return settle(r, btn, btn.dataset.count);
  }
  async function askExamples(btn) {
    if (busy || !sim) return;
    const cid = sim.id;
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().ideaExamples(cid, btn.dataset.ex, API().newKey());
    busy = false;
    return settle(r, btn, btn.dataset.ex);
  }
  async function sendVerdicts(form) {
    if (busy || !sim) return;
    const iid = form.dataset.judge, sets = [...form.querySelectorAll("fieldset.sim-ex")], err = form.querySelector(".sim-err");
    const verdicts = sets.map((f) => ({ yes: (f.querySelector("input[type=radio]:checked") || {}).value === "yes", picked: !!f.querySelector("input[type=radio]:checked"), why: f.querySelector("input[type=text]").value.trim() }));
    const gap = verdicts.findIndex((v) => !v.picked || !v.why);
    if (gap >= 0) { err.textContent = `Example ${gap + 1}: say yes or no, and why.`; const f = sets[gap]; (f.querySelector("input[type=radio]:checked") ? f.querySelector("input[type=text]") : f.querySelector("input[type=radio]")).focus(); return; }
    const cid = sim.id, btn = form.querySelector("button[type=submit]");
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().judgeIdea(cid, iid, verdicts.map(({ yes, why }) => ({ yes, why })), API().newKey());
    busy = false;
    return settle(r, btn, iid);
  }
  async function ideasPart(my, cid) {
    const [r, st] = await Promise.all([API().ideas(cid), fetch("/api/settings", { cache: "no-store" }).then((x) => x.json()).catch(() => null)]);
    aiOn = !(st && st.settings && st.settings.claude === false);
    if (my !== token || !$("simIdeas")) return;
    const ideas = r.ok ? r.data.ideas : [], missing = (r.ok && r.data.missing) || [];
    const cardOf = (i) => {
      const k = i.card, q = k.questions || [];
      const row = (label, v) => (v ? `<div class="sim-sum-row"><dt>${label}</dt><dd>${esc(v)}</dd></div>` : "");
      return `<article class="sim-idea" aria-labelledby="simIdea-${esc(i.id)}"><h4 id="simIdea-${esc(i.id)}">${esc(k.name)}</h4><p class="k">${esc(i.window === "any" ? "Any time of day" : nameOf(WINDOWS, i.window))}. ${i.drawing ? esc(i.words) : `In your words: ${esc(i.words)}`}</p>`
        + `<dl class="sim-sum">${k.condition.map((x) => row(x.part.charAt(0).toUpperCase() + x.part.slice(1), x.words)).join("")}${row("Why it should work", k.why)}${row("What you expect", k.expect)}${row("You drop it if", k.drop_if)}${row("Opens", k.window.opens)}${row("Expires", k.window.expires)}${row("How often", k.how_often === "one a day" ? "" : k.how_often)}${row("Known only later", (k.outcomes || []).join(". "))}</dl>`
        // hindsight (UPDATE-1.md Chapter 16, Part 1): a part known only later left the search, said with its word
        + ((k.hindsight || []).length ? `<p class="k">${k.hindsight.map((h) => `"${esc(h.word)}"`).join(" and ")} ${k.hindsight.length === 1 ? "is" : "are"} known only later, so ${k.hindsight.length === 1 ? "that part is an outcome" : "those parts are outcomes"} to measure after the moment, never part of the search.</p>` : "")
        + (q.length ? "" : conditionOf(i) + examplesOf(i) + missedOf(i) + carryOf(i))
        + (k.readings ? readingsOf(i) : q.length ? `<form class="sim-idea-q" data-idea="${esc(i.id)}" novalidate><p><b>Your words leave ${q.length === 1 ? "a choice" : "choices"} open</b></p>${q.map((x, n) => `<div class="sim-field"><label for="simQ-${esc(i.id)}-${n}">${esc(x)}</label><input type="text" id="simQ-${esc(i.id)}-${n}" maxlength="300" autocomplete="off"></div>`).join("")}<div class="sim-actions"><button type="submit" class="btn primary">Answer</button></div></form>` : "")
        + `</article>`;
    };
    $("simIdeas").innerHTML = `<h3 id="simIdeasH">Ideas</h3>`
      + (ideas.length ? ideas.map(cardOf).join("") : `<p class="k">Pick a session window and say what you look for there. Claude writes it back as a card, and asks where your words leave a choice open.</p>`)
      // the concepts the engine cannot check yet (UPDATE-1.md Chapter 16): named, never swapped for something close
      + (missing.length ? `<section class="sim-missing" aria-labelledby="simMissingH"><p id="simMissingH"><b>What the engine cannot check yet</b></p><ul class="sd-notes">${missing.map((m) => `<li>${esc(m.words.join(". "))}: ${esc(m.missing)}${/[.!?]$/.test(m.missing) ? "" : "."} ${m.ideas.length === 1 ? "The idea" : "The ideas"} ${esc(m.ideas.join(" and "))} ${m.ideas.length === 1 ? "waits" : "wait"} for it.</li>`).join("")}</ul></section>` : "")
      + `<form class="sim-idea-new sim-idea-drawn" id="simDrawnForm" novalidate><p><b>From a drawing</b></p><p class="k">Draw the idea on a market's chart, on a day of Study, then say where: it is read with the engine's facts at that moment.</p>`
      + `<div class="sim-field"><label for="simDrawnCoin">Market</label><select id="simDrawnCoin">${(sim.markets || ALL()).map((x) => `<option>${esc(x)}</option>`).join("")}</select></div>`
      + `<div class="sim-field"><label for="simDrawnAt">When, Berlin time</label><input type="datetime-local" id="simDrawnAt"></div>`
      + `<p class="sim-err" id="simDrawnErr" role="alert"></p><div class="sim-actions"><button type="submit" class="btn" id="simDrawnGo">Read my drawing</button></div></form>`
      + markHtml()
      + (!aiOn ? ideaFormHtml() : `<form class="sim-idea-new" id="simIdeaForm" novalidate><p><b>In your words</b></p><div class="sim-field"><label for="simIdeaWin">Window</label><select id="simIdeaWin">${WINDOWS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}<option value="any">Any time of day</option></select></div>`
      + `<div class="sim-field"><label for="simIdeaWords">What you look for</label><textarea id="simIdeaWords" rows="3" maxlength="2000" aria-describedby="simIdeaErr"></textarea></div>`
      + `<p class="sim-err" id="simIdeaErr" role="alert">${esc(ideaErr)}</p><div class="sim-actions"><button type="submit" class="btn primary" id="simIdeaGo">Write the card</button></div></form>`);
  }
  async function readCondition(btn) {
    if (busy || !sim) return;
    const cid = sim.id;
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().conditionIdea(cid, btn.dataset.cond, API().newKey());
    busy = false;
    return settle(r, btn, btn.dataset.cond);
  }
  async function showDiffer(btn) {
    if (busy || !sim) return;
    const cid = sim.id;
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().differIdea(cid, btn.dataset.differ, API().newKey());
    busy = false;
    return settle(r, btn, btn.dataset.differ);
  }
  async function readBack(btn) {
    if (busy || !sim) return;
    const cid = sim.id;
    busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const r = await API().readBackIdea(cid, btn.dataset.readback, +btn.dataset.reading, API().newKey());
    busy = false;
    return settle(r, btn, btn.dataset.readback);
  }
  async function sendIdea(form) {
    if (busy || !sim) return;
    const cid = sim.id, btn = form.querySelector("button[type=submit]");
    let r;
    if (form.id === "simIdeaFormAI") {
      const name = $("simFName").value.trim();
      if (!name) { ideaErr = "Give the idea a name."; return ideasPart(token, cid).then(() => $("simFName") && $("simFName").focus()); }
      busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
      const body = { window: $("simIdeaWin").value, name, parts: [{ part: "context", condition: { steps: [{ checks: formChecks.map(formCheckOf) }] } }] };
      r = await API().formIdea(cid, body, API().newKey());
      if (r.ok) { formChecks = [{ fact: "session", tf: "", value: "London" }]; formName = ""; }
    } else if (form.id === "simIdeaForm") {
      const words = $("simIdeaWords").value.trim();
      if (!words) { ideaErr = "Say what you look for."; return ideasPart(token, cid).then(() => $("simIdeaWords") && $("simIdeaWords").focus()); }
      busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
      r = await API().newIdea(cid, $("simIdeaWin").value, words, API().newKey());
    } else {
      const picked = form.dataset.readings ? form.querySelector("input[type=radio]:checked") : null;
      if (form.dataset.readings && !picked) { form.querySelector("input[type=radio]").focus(); return; }
      const answers = picked ? [picked.value] : [...form.querySelectorAll("input")].map((x) => x.value.trim());
      if (answers.some((a) => !a)) { const empty = [...form.querySelectorAll("input")].find((x) => !x.value.trim()); if (empty) empty.focus(); return; }
      busy = true; btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
      r = await API().answerIdea(cid, form.dataset.idea, answers, API().newKey());
      busy = false;
      if (r.ok && root.toast) toast("The card is written.");
      return settle(r, btn, form.dataset.idea); // focus on its next action, his answers kept on a refusal
    }
    busy = false;
    ideaErr = r.ok ? "" : r.problem.detail || r.problem.title;
    await ideasPart(token, cid);
    if (r.ok && root.toast) toast("The card is written.");
  }
  // ---- /simulator/<id>/settings: its windows, style and markets, while no day was dealt
  let setDraft = null;
  async function settingsPage(cid) {
    frame(false);
    const my = ++token;
    if (!sim || sim.id !== cid) body().innerHTML = waiting("Simulator");
    if (!(await ready(my, cid))) return;
    if (root.setTitle) setTitle("Settings", sim.name);
    const c = sim.config || {};
    if (!setDraft || setDraft.id !== cid) setDraft = { id: cid, windows: ((c.windows || {}).checkpoints || []).slice(), style: (c.goal || {}).style || "day", markets: (sim.markets || ALL()).slice(), err: "" };
    const head = crumbs([["Simulator", "/simulator"], [sim.name, home()], ["Settings"]]);
    if (sim.status !== "locked") { body().innerHTML = head + `<section class="rp-card sim-card"><h3>Settings</h3><p class="k">A simulation retired or made a system keeps its settings.</p><div class="review-btns"><a class="btn" href="${home()}">Back to ${esc(sim.name)}</a></div></section>`; return; }
    if (days.length) { // frozen: windows and style stay, a market can be added and its days are marked added later
      const have = sim.markets || ALL();
      body().innerHTML = head + `<form class="rp-card sim-new" id="simSetForm" data-add="1" novalidate aria-labelledby="simSetFormH"><h2 id="simSetFormH">Add markets to ${esc(sim.name)}</h2>`
        + `<p class="k">Its settings froze when day 1 was dealt. The markets it trades stay, ticked. A market you add is marked added later on its days.</p>`
        + field("markets", { markets: have }, true, have)
        + `<p class="sim-err" id="simSetErr" role="alert">${esc(setDraft.err)}</p>`
        + `<div class="sim-actions"><a class="btn" href="${home()}">Cancel</a><button type="submit" class="btn primary" id="simSetGo">Add</button></div></form>`;
      return;
    }
    body().innerHTML = head + `<form class="rp-card sim-new" id="simSetForm" novalidate aria-labelledby="simSetFormH"><h2 id="simSetFormH">Settings of ${esc(sim.name)}</h2>`
      + field("windows", setDraft, true) + field("style", setDraft, true) + field("markets", setDraft, true)
      + `<p class="sim-err" id="simSetErr" role="alert">${esc(setDraft.err)}</p>`
      + `<div class="sim-actions"><a class="btn" href="${home()}">Cancel</a><button type="submit" class="btn primary" id="simSetGo">Save</button></div></form>`;
  }
  async function saveSettings() {
    const f = $("simSetForm"); if (!f || busy) return;
    const all = (n) => [...f.querySelectorAll(`input[name=${n}]:checked`)].map((x) => x.value);
    if (f.dataset.add) { // frozen: the markets ticked now that were not fixed
      const add = [...f.querySelectorAll("input[name=simMkt]:checked:not([disabled])")].map((x) => x.value);
      if (!add.length) { setDraft.err = "Tick a market to add."; return settingsPage(sim.id); }
      busy = true;
      const r = await API().addMarkets(sim.id, add, API().newKey());
      busy = false;
      if (!r.ok) { setDraft.err = r.problem.detail || r.problem.title; return settingsPage(sim.id); }
      const id = sim.id; setDraft = null; sim = null; list = null;
      if (root.toast) toast("Added. Their days are marked added later.");
      return go(`/simulator/${id}`);
    }
    Object.assign(setDraft, { windows: all("simWin"), style: all("simStyle")[0] || "day", markets: all("simMkt"), err: "" });
    const bad = !setDraft.windows.length ? ["Leave one window on at least.", "simWin"] : !setDraft.markets.length ? ["Pick one market at least.", "simMkt"] : null;
    if (bad) { setDraft.err = bad[0]; await settingsPage(sim.id); const el = body().querySelector(`input[name=${bad[1]}]`); if (el) el.focus(); return; }
    busy = true;
    const r = await API().settings(sim.id, { sessions: setDraft.windows, style: setDraft.style, markets: setDraft.markets }, API().newKey());
    busy = false;
    if (!r.ok) { setDraft.err = r.problem.detail || r.problem.title; return settingsPage(sim.id); }
    const id = sim.id; setDraft = null; sim = null; list = null;
    if (root.toast) toast("Saved.");
    go(`/simulator/${id}`);
  }

  // ---- /simulator/<id>/how (his lines, to correct) and /simulator/<id>/setups/<setup> (one setup's own page)
  async function howPage(cid, mode) {
    frame(false);
    const my = ++token;
    if (!sim || sim.id !== cid) body().innerHTML = waiting("Simulator");
    if (!(await ready(my, cid))) return;
    if (sim.status === "archived") { body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name]]) + emptyState(EMPTY.archived); return; }
    body().innerHTML = `<div id="simHowBox" class="sim-how sim-how-page"><section class="rp-card">${sk("70%")}</section></div>`;
    if (root.SimulatorHow) root.SimulatorHow.show(sim, $("simHowBox"), { mode });
  }

  // the next day, dealt once however often the button is pressed. A day left open is the one that opens
  // idea: a window of that idea (PLAN.md Chapter 4), else a blind day
  async function deal(cid, btn, idea) {
    if (busy) return;
    busy = true; if (btn) btn.setAttribute("aria-disabled", "true");
    const r = idea ? await API().dealWindow(cid, idea, API().newKey()) : await API().deal(cid, API().newKey());
    busy = false; if (btn) btn.removeAttribute("aria-disabled");
    list = null; sim = null;
    if (r.ok) return go(`/simulator/${cid}/days/${r.data.id}`);
    if (API().kind(r.problem) === "day-open" && r.problem.day) return go(`/simulator/${cid}/days/${r.problem.day}`);
    if (root.toast) toast(r.problem.detail || r.problem.title, true);
  }

  // ---- /simulator/<id>/days/<day>: the Reviews page's frame with one sidebar: the day's panel and the chart
  async function dayPage(cid, rid) {
    frame(true);
    const my = ++token;
    const ok = await loadSim(cid, false);
    if (my !== token) return;
    if (ok === null) { frame(false); body().innerHTML = crumbs([["Simulator", "/simulator"], ["Simulation not found"]]) + emptyState(EMPTY.noSim); return; }
    if (!ok) { frame(false); body().innerHTML = emptyState(EMPTY.offline); return; }
    let d = days.find((x) => x.id === rid);
    if (!d) { await loadSim(cid, true); if (my !== token) return; d = days.find((x) => x.id === rid); }
    if (!d) { frame(false); body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name, home()], ["Day not found"]]) + emptyState({ ...EMPTY.noDay, action: { label: sim.name, href: home() } }); return; }
    if (!$("simFrame")) {
      body().innerHTML = `<div class="sim-crumbs" id="simCrumbs"></div><div class="review sim-review" id="simFrame">`
        + `<section class="review-panel" aria-labelledby="simDayH"><h2 class="sr" id="simDayH">The day</h2><div class="review-detail" id="simDetail"></div></section><div class="review-chart" id="simChart"></div></div>`;
    }
    const name = `Day ${d.n}`;
    $("simCrumbs").innerHTML = crumbs([["Simulator", "/simulator"], [sim.name, home()], [name]]);
    const readOnly = sim.status !== "locked";
    root.SimulatorDay.show(sim, rid, {
      title: name, home: home(), homeName: sim.name, readOnly,
      changed: (x) => { const k = days.findIndex((y) => y.id === x.id); if (k >= 0) days[k] = x; list = null; },
      // after a window, the next window of the same idea (the review of Chapter 4, M6)
      next: () => deal(cid, null, d.kind === "window" ? d.idea : null),
      nextLabel: () => { const open = days.find((y) => !y.status || y.status === "open"); return open ? `Continue day ${open.n}` : d.kind === "window" ? "Trade the next window" : `Trade day ${days.filter((y) => y.status !== "set aside").length + 1}`; },
    });
    if (root.setTitle) setTitle(name, sim.name);
  }

  // ---- the addresses
  function route() {
    lastPath = location.pathname;
    searching = false; // the Search page sets it again: a simulation's own ideas never offer to be carried
    root.SimulatorView.nowhere = false;
    if (/^\/search\/?$/.test(location.pathname)) { root.SimulatorDay.hide(); return searchPage(); }
    // an address of nothing (the server answers it 404 with this page): it stays as typed, and says so with the way home
    if (location.pathname !== "/" && !/^\/simulator(\/|$)/.test(location.pathname)) {
      root.SimulatorDay.hide(); frame(false); token++;
      body().innerHTML = `<h2 class="sr">Page not found</h2>` + emptyState(EMPTY.nowhere);
      if (root.setTitle) setTitle("Page not found");
      return;
    }
    const p = (location.pathname.startsWith("/simulator") ? location.pathname : "/simulator").replace(/\/+$/, "") || "/simulator";
    let m;
    const ID = "(c_[a-z0-9]{6,24})";
    if (!new RegExp(`^/simulator/${ID}/days/`).test(p)) root.SimulatorDay.hide();
    if ((m = p.match(new RegExp(`^/simulator/${ID}/days/(r[0-9]{1,9})$`)))) return dayPage(m[1], m[2]);
    if ((m = p.match(new RegExp(`^/simulator/${ID}$`)))) return simPage(m[1]);
    if ((m = p.match(new RegExp(`^/simulator/${ID}/how$`)))) return howPage(m[1], "how");
    if ((m = p.match(new RegExp(`^/simulator/${ID}/settings$`)))) return settingsPage(m[1]);
    if ((m = p.match(new RegExp(`^/simulator/${ID}/account$`)))) return howPage(m[1], "account");
    if ((m = p.match(new RegExp(`^/simulator/${ID}/setups/([a-z][0-9]{1,9})$`)))) return howPage(m[1], { setup: m[2] });
    if ((m = p.match(new RegExp(`^/simulator/${ID}/setups/([a-z][0-9]{1,9})/mine(?:/([0-9]{1,3}))?$`)))) return howPage(m[1], { setup: m[2], mine: true, n: m[3] ? Number(m[3]) : null });
    if (p === "/simulator/new" || p === "/simulator/start") { if (p !== "/simulator/new") history.replaceState(history.state, "", "/simulator/new"); return newPage(false); }
    // a simulation's address with more after it: that simulation. The addresses of before (the old steps of a simulation, the first steps,
    // a day without its simulation): the list. Anything else under /simulator: the page that says so
    if ((m = p.match(new RegExp(`^/simulator/${ID}/`)))) { history.replaceState(history.state, "", `/simulator/${m[1]}`); return simPage(m[1]); }
    if (p === "/simulator" || /^\/simulator\/(levels|days|path|start)(\/|$)/.test(p)) { if (p !== "/simulator") history.replaceState(history.state, "", "/simulator"); return listPage(); }
    root.SimulatorDay.hide(); frame(false); token++;
    root.SimulatorView.nowhere = true; // main.js lights no rail item for it
    body().innerHTML = `<h2 class="sr">Page not found</h2>` + emptyState(EMPTY.nowhere);
    if (root.setTitle) setTitle("Page not found");
  }
  function go(to) { history.pushState({ nx: 1 }, "", to); route(); }

  // the form's checks: added, removed, changed. Only the form repaints, his name kept (Claude off, c16-002)
  function repaintForm(focus) {
    const f = $("simIdeaFormAI"); if (!f) return;
    const win = $("simIdeaWin") ? $("simIdeaWin").value : null;
    f.outerHTML = ideaFormHtml();
    if (win && $("simIdeaWin")) $("simIdeaWin").value = win;
    const t = focus && document.querySelector(focus); if (t) t.focus();
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest("#simMkBuild")) return buildMarked();
    const t = e.target.closest && e.target.closest("#simIdeaFormAI button");
    if (!t) return;
    if (t.id === "simFAdd") { formChecks.push({ fact: "swingBias", tf: "1h", value: "1" }); return repaintForm(`#simFF-${formChecks.length - 1}`); }
    if (t.dataset.fcOff) { formChecks.splice(Number(t.dataset.fcOff), 1); return repaintForm("#simFAdd"); }
  });
  document.addEventListener("change", (e) => {
    const t = e.target; if (!t.dataset || t.dataset.fc == null) return;
    const x = formChecks[Number(t.dataset.fc)]; if (!x) return;
    x[t.dataset.k] = t.value;
    if (t.dataset.k === "fact") { x.tf = FACTS[x.fact].tf ? "1h" : ""; x.value = String(FACTS[x.fact].values[0][0]); repaintForm(`#${t.id}`); }
  });
  document.addEventListener("input", (e) => { if (e.target.id === "simFName") formName = e.target.value; });
  document.addEventListener("click", (e) => {
    if (!shown) return;
    const t = e.target.closest && e.target.closest("#simulatorBody button"); // its links are the desk's own (main.js)
    if (!t || t.getAttribute("aria-disabled") === "true") return;
    if (t.id === "simNewBack") return toStep(draft.step - 1);
    if (t.dataset.step) return toStep(+t.dataset.step);
    if (t.dataset.mkt) { body().querySelectorAll("input[name=simMkt]").forEach((x) => { x.checked = t.dataset.mkt === "all"; }); return; }
    if (t.dataset.resume) return life("resume", t.dataset.resume);
    if (t.dataset.cond) return readCondition(t);
    if (t.dataset.readback) return readBack(t);
    if (t.dataset.differ) return showDiffer(t);
    if (t.dataset.ex) return askExamples(t);
    if (t.dataset.count) return askCount(t);
    if (t.dataset.window && sim) return deal(sim.id, t, t.dataset.window);
    if (t.dataset.deal) return deal(t.dataset.deal, t);
    if (t.dataset.more) { e.stopPropagation(); const m = $("simRowMenu"); return m && m.dataset.for === t.dataset.more && t.getAttribute("aria-expanded") === "true" ? closeMenu() : menuOf(t); }
  });
  // a row opens its simulation wherever it is clicked: its link, action and menu keep their own click
  document.addEventListener("click", (e) => {
    if (!shown) return;
    const row = e.target.closest && e.target.closest("#simulatorBody tr.sim-row");
    if (!row || e.target.closest("a, button, input, select, textarea")) return;
    if (getSelection && String(getSelection()).length) return; // he was selecting text
    go(row.dataset.open);
  });
  document.addEventListener("click", (e) => {
    const it = e.target.closest && e.target.closest("#simRowMenu .menu-item");
    if (it) return life(it.dataset.life, it.dataset.id);
    const m = $("simRowMenu");
    if (m && m.dataset.for && !e.target.closest("#simRowMenu, [data-more]")) closeMenu();
  });
  // the Retired fold's state, kept for the next drawing of the list (toggle does not bubble: caught on the way down)
  document.addEventListener("toggle", (e) => { if (e.target.matches && e.target.matches(".sim-archived")) retiredOpen = e.target.open; }, true);
  // on the way down, so a key the open menu takes reaches no other handler of the page
  window.addEventListener("keydown", (e) => {
    const m = $("simRowMenu"); if (!m || !m.matches(":popover-open, [data-open]")) return;
    // Escape, and Tab out of the menu, close it and give focus back to its button: Tab then goes on from there
    if (e.key === "Escape" || (e.key === "Tab" && m.contains(document.activeElement))) {
      e.preventDefault();
      if (e.key === "Escape") e.stopImmediatePropagation(); // the menu's Escape is its own: no other handler of the page acts on it
      const b = document.querySelector(`[data-more="${m.dataset.for}"]`); closeMenu(); if (b) b.focus();
    }
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && m.contains(document.activeElement)) {
      e.preventDefault();
      const items = [...m.querySelectorAll(".menu-item")], i = items.indexOf(document.activeElement);
      items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
    }
  }, true);
  document.addEventListener("submit", (e) => {
    if (e.target.id === "simNewForm") { e.preventDefault(); return create(); }
    if (e.target.id === "simSetForm") { e.preventDefault(); return saveSettings(); }
    if (e.target.id === "simIdeaForm" || e.target.id === "simIdeaFormAI" || e.target.classList.contains("sim-idea-q")) { e.preventDefault(); return sendIdea(e.target); }
    if (e.target.dataset.judge) { e.preventDefault(); return sendVerdicts(e.target); }
    if (e.target.dataset.missed) { e.preventDefault(); return askMissed(e.target); }
    if (e.target.dataset.reword) { e.preventDefault(); return reword(e.target); }
    if (e.target.id === "simDrawnForm") { e.preventDefault(); return fromDrawing(e.target); }
    if (e.target.id === "simMarkForm") { e.preventDefault(); return readMoments(); }
    if (e.target.dataset.carry) { e.preventDefault(); return carry(e.target); }
    if (e.target.id === "simShapeForm") { e.preventDefault(); return findShapes(); }
  });

  root.SimulatorView = {
    route,
    askName, // the name dialog, for Settings' Rename
    show() { if (shown && lastPath === location.pathname) return; shown = true; route(); },
    checkDays, // asks at once whether a day can be dealt now (the tests, instead of waiting for the next ask)
    hide() { shown = false; lastPath = ""; token++; clearTimeout(daysTimer); frame(false); root.SimulatorDay.hide(); if (root.SimulatorHow) root.SimulatorHow.hide(); },
  };
})(window);
