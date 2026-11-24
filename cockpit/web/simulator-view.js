// The Simulator (docs/simulator-design.md): he trades real past days played blind, one at a time, and says why. Its
// addresses:
//   /simulator                          his simulations, one row each (an empty state while he has none)
//   /simulator/new                      a new simulation: its name, style, windows and chart layers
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
    archived: { icon: "sim", title: "Archived", text: "This simulation is archived and kept as it was.", action: { label: "Simulator", href: "/simulator" } },
    nowhere: { icon: "sim", title: "Page not found", text: "There is no page at this address. Check it, or go back to your simulations.", action: { label: "Simulator", href: "/simulator" } },
    noDays: { icon: "sim", title: "No day ended yet", text: "A day you end is listed here with what you did and its result.", action: null },
  };
  const STYLES = [["scalp", "Scalping", "Trades of minutes. A day opens on the 5m chart."], ["day", "Day trading", "In and out the same day. A day opens on the 15m chart."], ["swing", "Swing trading", "Trades that run for days. A day opens on the 1H chart."]];
  const STYLE_NAME = Object.fromEntries(STYLES.map(([k, n]) => [k, n]));
  // the seven windows of the day the engine names, in Berlin time
  const WINDOWS = [["asia", "Asia", "02:00 to 06:00"], ["london", "London", "08:00 to 11:00"], ["after_london", "After London", "11:00 to 15:30"], ["ny_am", "NY AM", "15:30 to 17:00"], ["ny_midday", "NY midday", "17:00 to 19:30"], ["ny_pm", "NY PM", "19:30 to 22:00"], ["after_ny_pm", "After NY PM", "22:00 to 02:00"]];
  // the layers a day's chart shows, each with the settings it stands for. RSI, S/R channels and Volume start off
  const LAYERS = [["table", "Nexus table", ["direction_table"], "Always shown with Structure"], ["structure", "Structure", ["structure", "choch_bos"]], ["ema", "EMA channel", ["ema"]], ["fvg", "Fair value gaps", ["fvg"]], ["liquidity", "Liquidity swings", ["liquidity_swings"]], ["sessions", "Sessions", ["sessions", "previous_levels", "equal_levels"]], ["rsi", "RSI", ["rsi"]], ["sr", "S/R channels", ["sr_channels"]], ["volume", "Volume", ["volume"]]];
  const LAYERS_OFF = ["rsi", "sr", "volume"];
  const AFTER = [["live", "Live"], ["backtest", "Backtest"], ["forward", "Forward"]]; // a system's own pages, by the rail's names
  const crumbs = (list) => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${list.map(([label, href], i) => (i === list.length - 1 ? `<li aria-current="page">${esc(label)}</li>` : `<li><a href="${href}">${esc(label)}</a></li>`)).join("")}</ol></nav>`;
  const fmtR = (v) => { const x = Math.round(v * 10) / 10; return `${x > 0 ? "+" : ""}${(x === 0 ? 0 : x).toFixed(1)}R`; };
  const sk = (w) => `<span class="skel-bar" style="width:${w}"></span>`;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  let shown = false, lastPath = "", token = 0, busy = false;
  let list = null, sim = null, days = []; // his simulations, and the one on screen with its days
  const frame = (on) => document.documentElement.classList.toggle("review-on", on); // the Reviews page's full width layout, for a day
  const body = () => $("simulatorBody");
  const home = () => `/simulator/${sim.id}`;

  async function loadList() {
    const r = await API().list();
    if (!r.ok) return false;
    list = r.data.courses.filter((x) => x.status !== "archived");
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
    if (x.status === "before") return "From before, read only";
    if (x.status === "graduated") return "A system";
    if (x.open) return `Day ${x.open.n} is open${x.open.placed ? ", its position placed" : ""}`;
    return "Learning how you trade";
  }
  // the one action of a simulation: its open day, or the next one
  function action(x, cls) {
    if (x.status !== "locked") return "";
    return x.open
      ? `<a class="btn primary ${cls}" href="/simulator/${esc(x.id)}/days/${esc(x.open.id)}">Continue day ${x.open.n}</a>`
      : `<button type="button" class="btn primary ${cls}" data-deal="${esc(x.id)}">Trade day ${x.next}</button>`;
  }
  const count = (x) => `${plural(x.days || 0, "day", "days")} traded: ${plural(x.trades || 0, "trade", "trades")}, ${plural(x.passes || 0, "pass", "passes")}${x.R == null ? "" : `, ${fmtR(x.R)}`}`;

  // ---- /simulator: his simulations, one row each
  const waiting = (title) => `<div class="rp-head sim-head"><h2>${esc(title)}</h2></div><section class="rp-card">${sk("100%")}</section>`;
  async function listPage() {
    frame(false);
    const my = ++token;
    if (!list) body().innerHTML = waiting("Simulator");
    const ok = await loadList();
    if (my !== token) return;
    if (root.setTitle) setTitle("Simulator");
    if (!ok) { body().innerHTML = emptyState(EMPTY.offline); return; }
    if (!list.length) { body().innerHTML = `<div class="rp-head sim-head"><h2>Simulator</h2></div>` + emptyState(EMPTY.none); return; }
    // each cell names its column for a phone, where a row is a card (style-screens.css)
    const row = (x) => `<tr><th scope="row"><a class="sim-name" href="/simulator/${esc(x.id)}">${esc(x.name)}</a></th><td class="sim-style">${esc(STYLE_NAME[x.style] || "")}</td><td class="num" data-label="Days">${x.days || 0}</td><td class="num" data-label="Trades">${x.trades || 0}</td><td class="num" data-label="Passes">${x.passes || 0}</td>`
      + `<td class="num" data-label="Result">${x.R == null ? "" : fmtR(x.R)}</td><td class="sim-stands">${esc(stands(x))}</td><td class="sim-act">${action(x, "sm")}</td></tr>`;
    body().innerHTML = `<div class="rp-head sim-head"><h2>Simulator</h2><a class="btn" href="/simulator/new">${ic("plus", "sm")}<span>New simulation</span></a></div>`
      + `<div class="rp-card sim-list"><div class="tbl-wrap" tabindex="0" role="region" aria-label="Your simulations"><table class="rp-table" id="simList"><caption class="sr">Your simulations</caption><thead><tr><th scope="col">Simulation</th><th scope="col">Style</th><th scope="col" class="num">Days</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Passes</th><th scope="col" class="num">Result</th><th scope="col">The system is</th><th scope="col"><span class="sr">Its next day</span></th></tr></thead>`
      + `<tbody>${list.map(row).join("")}</tbody></table></div></div>`;
  }

  // ---- /simulator/new: one form
  const fresh = () => ({ name: "", style: "day", windows: WINDOWS.map((w) => w[0]), layers: LAYERS.map((l) => l[0]).filter((k) => !LAYERS_OFF.includes(k)), err: "", at: "", key: null });
  const draft = fresh();
  // today's hours of a window, in Berlin time, from the clock the sessions follow (one hour earlier in the weeks the US and
  // Europe change clocks apart): the engine's own (killzones.js), else the usual ones
  const SESS = { asia: "Asia", london: "London", after_london: "Out1", ny_am: "NYAM", ny_midday: "Out2", ny_pm: "NYPM", after_ny_pm: "Out3" };
  function hoursOf(k, usual) {
    const w = root.NexusKillzones ? NexusKillzones.day(Date.now()).find((x) => x.sess === SESS[k]) : null;
    return w && w.startText && w.endText ? `${w.startText} to ${w.endText}` : usual;
  }
  function newPage(focus) {
    frame(false); token++;
    const choice = (name, value, label, text, type, on) => `<label class="sim-choice"><input type="${type}" name="${name}" value="${value}"${on ? " checked" : ""}><span><b>${label}</b>${text ? `<span>${text}</span>` : ""}</span></label>`;
    const bad = (at) => (draft.at === at ? ' aria-invalid="true"' : "");
    body().innerHTML = crumbs([["Simulator", "/simulator"], ["New simulation"]])
      + `<form class="rp-card sim-new" id="simNewForm" novalidate aria-labelledby="simNewH"><h2 id="simNewH">New simulation</h2>`
      + `<div class="sim-field"><label for="simNewName">Name</label><input type="text" id="simNewName" maxlength="28" autocomplete="off" spellcheck="false" required placeholder="Name it your way" aria-describedby="simNewErr"${bad("name")} value="${esc(draft.name)}"></div>`
      + `<fieldset class="sim-field"><legend>Style</legend><div class="sim-choices">${STYLES.map(([v, l, t]) => choice("simStyle", v, l, t, "radio", draft.style === v)).join("")}</div></fieldset>`
      + `<fieldset class="sim-field" aria-describedby="simWinHint"><legend>Windows</legend><p class="k" id="simWinHint">The stretches of the day you trade, today's hours in Berlin time. One you switch off is left out for the system too.</p><div class="sim-choices sim-choices-s">${WINDOWS.map(([v, l, t]) => choice("simWin", v, l, hoursOf(v, t), "checkbox", draft.windows.includes(v))).join("")}</div></fieldset>`
      + `<fieldset class="sim-field"><legend>On the chart</legend><div class="sim-choices sim-choices-s">${LAYERS.map(([v, l, , hint]) => choice("simLayer", v, l, hint || "", "checkbox", draft.layers.includes(v))).join("")}</div></fieldset>`
      + `<p class="sim-err" id="simNewErr" role="alert">${esc(draft.err)}</p>`
      + `<div class="sim-actions"><a class="btn" href="/simulator">Cancel</a><button type="submit" class="btn primary" id="simNewGo">Create and trade day 1</button></div></form>`;
    if (focus) { const el = draft.at === "windows" ? body().querySelector("input[name=simWin]") : $("simNewName"); if (el) el.focus(); }
    if (root.setTitle) setTitle("New simulation", "Simulator");
  }
  function readForm() {
    const f = $("simNewForm"); if (!f) return;
    const all = (n) => [...f.querySelectorAll(`input[name=${n}]:checked`)].map((x) => x.value);
    draft.name = $("simNewName").value.trim();
    draft.style = all("simStyle")[0] || "day";
    draft.windows = all("simWin"); draft.layers = all("simLayer");
  }
  async function create() {
    if (busy) return;
    readForm(); draft.err = ""; draft.at = "";
    if (!draft.name) { draft.err = "Give this simulation a name."; draft.at = "name"; return newPage(true); }
    if (!draft.windows.length) { draft.err = "Leave one window on at least."; draft.at = "windows"; return newPage(true); }
    busy = true;
    const btn = $("simNewGo"); btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const key = draft.key || (draft.key = API().newKey()); // a double click or a retry: the same key, one simulation
    const indicators = LAYERS.filter(([k]) => draft.layers.includes(k)).flatMap((l) => l[2]);
    const r = await API().create({ name: draft.name, style: draft.style, sessions: draft.windows, indicators }, key);
    if (r.ok) {
      const d = await API().deal(r.data.id, `${key}|first`); // its first day, under its own key: one first day
      busy = false;
      Object.assign(draft, fresh());
      list = null; sim = null;
      go(d.ok ? `/simulator/${r.data.id}/days/${d.data.id}` : `/simulator/${r.data.id}`);
      if (!d.ok && root.toast) toast(d.problem.detail || d.problem.title, true);
      return;
    }
    busy = false; draft.key = null;
    const k = API().kind(r.problem), onName = ((r.problem.errors || [])[0] || {}).pointer === "/name";
    draft.at = k === "name-taken" || onName ? "name" : "";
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
    if (!(await ready(my, cid))) return;
    if (root.setTitle) setTitle(sim.name, "Simulator");
    if (sim.status === "archived") { body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name]]) + emptyState(EMPTY.archived); return; }
    const mine = days.filter((d) => d.status !== "set aside").slice().reverse();
    const head = `<div class="rp-head sim-head"><div class="sim-head-t"><h2>${esc(sim.name)}</h2><p class="k" id="simCount">${esc(STYLE_NAME[sim.style] || "")}. ${esc(count(sim))}</p></div>${action(sim, "")}</div>`;
    const note = sim.status === "before" ? `<section class="rp-card sim-card" aria-labelledby="simBeforeH"><h3 id="simBeforeH">From before, read only</h3><p class="k">An earlier build of the Simulator made this one. Its days are kept as they were and nothing in it can change.</p></section>` : "";
    const system = sim.status === "graduated" ? `<section class="rp-card sim-card" aria-labelledby="simSysH"><h3 id="simSysH">Live</h3><p class="k">This simulation is a system. Its days are kept as they were.</p><div class="review-btns">${AFTER.map(([k, name]) => `<a class="btn" href="/systems/${esc(sim.id)}/${k}">${name}</a>`).join("")}</div></section>` : "";
    const table = mine.length
      ? `<section class="rp-card sim-days-card" aria-labelledby="simDaysH"><div class="rp-card-h"><h3 id="simDaysH">Your days</h3><p class="k">${plural(mine.length, "day", "days")}, the newest first</p></div><div class="tbl-wrap" tabindex="0" role="region" aria-label="Each day, what you did and its result"><table class="rp-table" id="simDays"><caption class="sr">Your days</caption><thead><tr><th scope="col">Day</th><th scope="col">What</th><th scope="col" class="num">Result</th></tr></thead>`
        + `<tbody>${mine.map((d) => `<tr><th scope="row"><a href="${home()}/days/${esc(d.id)}">Day ${d.n}</a></th><td>${esc(dayWhat(d))}</td><td class="num">${esc(dayResult(d))}</td></tr>`).join("")}</tbody></table></div></section>`
      : sim.status === "locked" ? emptyState(EMPTY.noDays) : "";
    // how you trade comes after the days: it fills in below them, so nothing above it moves
    body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name]]) + head + note + system + table + `<div id="simHowBox" class="sim-how"></div>`;
    if (root.SimulatorHow && sim.status !== "archived") root.SimulatorHow.show(sim, $("simHowBox"));
  }

  // the next day, dealt once however often the button is pressed. A day left open is the one that opens
  async function deal(cid, btn) {
    if (busy) return;
    busy = true; if (btn) btn.setAttribute("aria-disabled", "true");
    const r = await API().deal(cid, API().newKey());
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
      next: () => deal(cid, null),
      nextLabel: () => { const open = days.find((y) => !y.status || y.status === "open"); return open ? `Continue day ${open.n}` : `Trade day ${days.filter((y) => y.status !== "set aside").length + 1}`; },
    });
    if (root.setTitle) setTitle(name, sim.name);
  }

  // ---- the addresses
  function route() {
    lastPath = location.pathname;
    root.SimulatorView.nowhere = false;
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

  document.addEventListener("click", (e) => {
    if (!shown) return;
    const t = e.target.closest && e.target.closest("#simulatorBody button"); // its links are the desk's own (main.js)
    if (!t || t.getAttribute("aria-disabled") === "true") return;
    if (t.dataset.deal) return deal(t.dataset.deal, t);
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id === "simNewForm") { e.preventDefault(); return create(); }
  });

  root.SimulatorView = {
    route,
    show() { if (shown && lastPath === location.pathname) return; shown = true; route(); },
    hide() { shown = false; lastPath = ""; token++; frame(false); root.SimulatorDay.hide(); if (root.SimulatorHow) root.SimulatorHow.hide(); },
  };
})(window);
