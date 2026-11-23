// The Simulator (docs/simulator-design.md): he trades real past days played blind, one at a time, and says why. Its
// addresses:
//   /simulator                          his simulations (the first steps while he has none)
//   /simulator/new                      the first steps of a new one
//   /simulator/<id>                     a simulation: its next day and its days
//   /simulator/<id>/days/<day>          a day, in the Reviews page's frame (simulator-day.js)
// An address of before leads to the list. The pieces are the platform's own: .rp-head, .rp-card, .btn, the Reviews frame,
// emptyState.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ic = (name, cls) => `<svg class="ic${cls ? " " + cls : ""}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
  const API = () => root.SimulatorApi;
  const EMPTY = {
    offline: { icon: "sim", title: "The server does not answer", text: "Check that the Cockpit is running, then reload.", action: null },
    noSim: { icon: "sim", title: "Simulation not found", text: "There is no simulation at this address.", action: { label: "Your simulations", href: "/simulator" } },
    noDay: { icon: "sim", title: "Day not found", text: "This simulation has no day at this address.", action: { label: "Back", href: "/simulator" } },
  };
  // how a simulation works, said in the onboarding
  const STEPS = [
    ["Trade past days", "A real day of one of your markets, with the coin and the date hidden. Replay it and draw as you always do. A long or a short you draw is your trade."],
    ["Say why", "Claude asks what you saw, why there, and what would have made you pass. Your words are kept with the day."],
    ["One day at a time", "Each day you finish is kept. The next one is another market and another date."],
  ];
  const steps = () => `<ol class="sim-steps">${STEPS.map(([h, t]) => `<li><b>${h}</b><span>${t}</span></li>`).join("")}</ol>`;
  const STYLES = [["scalp", "Scalping", "Trades of minutes. A day opens on the 5m chart."], ["day", "Day trading", "In and out the same day. A day opens on the 15m chart."], ["swing", "Swing trading", "Trades that run for days. A day opens on the 1H chart."]];
  const SESSIONS = [["london", "London", "08:00 to 11:00"], ["after_london", "After London", "11:00 to 15:30"], ["ny_am", "NY AM", "15:30 to 17:00"], ["ny_midday", "NY midday", "17:00 to 19:30"], ["ny_pm", "NY PM", "19:30 to 22:00"]];
  const AFTER = [["live", "Live"], ["backtest", "Backtest"], ["forward", "Forward test"]]; // a system's own pages
  const crumbs = (list) => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${list.map(([label, href], i) => (i === list.length - 1 ? `<li aria-current="page">${esc(label)}</li>` : `<li><a href="${href}">${esc(label)}</a></li>`)).join("")}</ol></nav>`;
  const fmtR = (v) => { const x = Math.round(v * 10) / 10; return `${x > 0 ? "+" : ""}${(x === 0 ? 0 : x).toFixed(1)}R`; };
  const sk = (w) => `<span class="skel-bar" style="width:${w}"></span>`;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const weekday = (ms) => new Date(ms).toLocaleString("en-GB", { timeZone: "Europe/Berlin", weekday: "long" });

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

  function dayLine(d) {
    const ps = d.positions || [], done = ps.filter((p) => p.result && Number.isFinite(p.result.R) && p.result.exit !== "no trade");
    return d.moment < d.end ? "Open" : done.length ? `${plural(ps.length, "trade", "trades")}, ${fmtR(done.reduce((a, p) => a + p.result.R, 0))}` : ps.length ? plural(ps.length, "trade", "trades") : "No trade";
  }

  // ---- the onboarding: four short steps, one question each, then the first day
  const draft = { step: 0, style: "day", sessions: ["london", "ny_am", "ny_pm"], name: "", err: "", key: null };
  const STEP_NAMES = ["Your trading", "Your sessions", "How it works", "Its name"];
  function onboarding(again, focus) {
    frame(false); token++;
    const k = draft.step, last = k === STEP_NAMES.length - 1;
    const choice = (name, value, label, text, type, on) => `<label class="sim-choice"><input type="${type}" name="${name}" value="${value}"${on ? " checked" : ""}><span><b>${label}</b><span>${text}</span></span></label>`;
    const parts = [
      `<fieldset class="sim-field"><legend>How do you trade?</legend><div class="sim-choices">${STYLES.map(([v, l, t]) => choice("simStyle", v, l, t, "radio", draft.style === v)).join("")}</div></fieldset>`,
      `<fieldset class="sim-field" aria-describedby="simSessHint"><legend>Which sessions do you trade?</legend><p class="k" id="simSessHint">The replay's menu jumps to each one you pick. You can still go anywhere in a day.</p><div class="sim-choices">${SESSIONS.map(([v, l, t]) => choice("simSess", v, l, t, "checkbox", draft.sessions.includes(v))).join("")}</div></fieldset>`,
      `<div class="sim-field"><p class="sim-legend">How it works</p>${steps()}</div>`,
      `<div class="sim-field"><label for="simNewName">Name this simulation</label><input type="text" id="simNewName" maxlength="28" autocomplete="off" spellcheck="false" required aria-describedby="simNewName-hint simNewName-err"${draft.err ? ' aria-invalid="true"' : ""} value="${esc(draft.name)}"><p class="k" id="simNewName-hint">For example: London day trades. Up to 28 characters.</p></div>`,
    ];
    body().innerHTML = (again ? crumbs([["Simulator", "/simulator"], ["New simulation"]]) : "")
      + `<form class="rp-card sim-new" id="simNewForm" novalidate aria-labelledby="simNewH"><div class="sim-new-top"><h2 id="simNewH">${again ? "A new simulation" : "Teach the system how you trade"}</h2><p class="k">Step ${k + 1} of ${STEP_NAMES.length}: ${STEP_NAMES[k]}</p>`
      + `<div class="sim-progress" role="progressbar" aria-label="Your answers" aria-valuemin="1" aria-valuemax="${STEP_NAMES.length}" aria-valuenow="${k + 1}"><span style="width:${((k + 1) / STEP_NAMES.length) * 100}%"></span></div></div>`
      + parts[k] + `<p class="sim-err" id="simNewName-err" role="alert">${esc(draft.err)}</p>`
      + `<div class="sim-actions">${k ? '<button type="button" class="btn" id="simNewBack">Back</button>' : again ? '<a class="btn" href="/simulator">Cancel</a>' : ""}<button type="submit" class="btn primary" id="simNewGo">${last ? "Start the first day" : "Continue"}</button></div></form>`;
    const first = focus && body().querySelector("input:checked, input[type=text]"); if (first) first.focus();
    if (root.setTitle) setTitle(again ? "New simulation" : "Simulator", again ? "Simulator" : "");
  }
  function readStep() {
    const f = $("simNewForm"); if (!f) return;
    if (draft.step === 0) draft.style = (f.querySelector("input[name=simStyle]:checked") || {}).value || "day";
    if (draft.step === 1) draft.sessions = [...f.querySelectorAll("input[name=simSess]:checked")].map((x) => x.value);
    if (draft.step === 3) draft.name = $("simNewName").value.trim();
  }
  async function submitStep() {
    if (busy) return;
    const again = location.pathname === "/simulator/new";
    readStep(); draft.err = "";
    if (draft.step === 1 && !draft.sessions.length) { draft.err = "Pick one session at least."; return onboarding(again, true); }
    if (draft.step < STEP_NAMES.length - 1) { draft.step++; return onboarding(again, true); }
    if (!draft.name) { draft.err = "Give this simulation a name."; return onboarding(again, true); }
    busy = true;
    const btn = $("simNewGo"); btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const key = draft.key || (draft.key = API().newKey()); // a double click or a retry: the same key, one simulation
    const r = await API().create({ name: draft.name, style: draft.style, sessions: draft.sessions }, key);
    if (r.ok) {
      const d = await API().deal(r.data.id, `${key}|first`); // its first day, under its own key: one first day
      busy = false;
      Object.assign(draft, { step: 0, name: "", err: "", key: null });
      list = null; sim = null;
      go(d.ok ? `/simulator/${r.data.id}/days/${d.data.id}` : `/simulator/${r.data.id}`);
      if (!d.ok && root.toast) toast(d.problem.detail || d.problem.title, true);
      return;
    }
    busy = false; draft.key = null;
    const k = API().kind(r.problem), onName = ((r.problem.errors || [])[0] || {}).pointer === "/name";
    draft.err = k === "name-taken" ? "Another simulation has this name. Pick another." : k === "invalid" && onName ? "Use 1 to 28 characters: letters, digits and spaces." : r.problem.detail || r.problem.title;
    onboarding(again, true);
  }

  // the one next thing to do, and his days
  function side() {
    const open = days.find((d) => d.moment < d.end), system = sim.status === "graduated", before = sim.status === "before";
    const go = system ? "" : before
      ? `<section class="rp-card sim-card" aria-labelledby="simGoH"><h3 id="simGoH">From before, read only</h3><p class="k">An earlier build of the Simulator made this one. Its days are kept as they were and it is read only.</p><a class="btn primary sim-go" href="/simulator/new">New simulation</a></section>`
      : open
      ? `<section class="rp-card sim-card" aria-labelledby="simGoH"><h3 id="simGoH">Your day is open</h3><p class="k">Carry on where you left it.</p><a class="btn primary sim-go" href="${home()}/days/${esc(open.id)}">Continue your day</a></section>`
      : `<section class="rp-card sim-card" aria-labelledby="simGoH"><h3 id="simGoH">${days.length ? "The next day" : "Your first day"}</h3><p class="k">Another market and another date, played blind.</p><button type="button" class="btn primary sim-go" id="simNext">${days.length ? "Trade the next day" : "Trade your first day"}</button></section>`;
    return `<aside class="sim-aside" aria-label="What to do next">${go}`
      + (days.length ? `<details class="rp-card sim-card sim-days" open><summary>Your days <span class="k">${days.length}</span></summary><ol>${days.map((d) => `<li><a href="${home()}/days/${esc(d.id)}">${esc(weekday(d.end, true))}</a><span class="k">${esc(dayLine(d))}</span></li>`).reverse().join("")}</ol></details>` : "")
      + `</aside>`;
  }
  async function ready(my, cid) { // the simulation and its days: true when both are in and still wanted
    const ok = await loadSim(cid, true);
    if (my !== token) return false;
    if (ok === null) { body().innerHTML = crumbs([["Simulator", "/simulator"], ["Not found"]]) + emptyState(EMPTY.noSim); return false; }
    if (!ok) { body().innerHTML = emptyState(EMPTY.offline); return false; }
    return true;
  }
  const waiting = (title) => `<div class="rp-head sim-head"><h2>${esc(title)}</h2></div><div class="sim-home"><div class="sim-levels">${sk("100%")}</div></div>`;

  // /simulator: his simulations, each a card
  async function listPage() {
    frame(false);
    const my = ++token;
    if (!list) body().innerHTML = waiting("Simulator");
    const ok = await loadList();
    if (my !== token) return;
    if (!ok) { body().innerHTML = emptyState(EMPTY.offline); return; }
    if (!list.length) return onboarding(false);
    const card = (x) => `<li><a class="sim-level-in sim-sim" href="/simulator/${esc(x.id)}"><span class="sim-level-n">${x.status === "graduated" ? "A system" : x.status === "before" ? "From before, read only" : "A simulation"}</span><span class="sim-level-name">${esc(x.name)}</span><span class="sim-level-s">${plural(x.rounds || 0, "day", "days")}</span></a></li>`;
    body().innerHTML = `<div class="rp-head sim-head"><h2>Simulator</h2><a class="btn" href="/simulator/new">${ic("plus", "sm")}<span>New simulation</span></a></div>`
      + `<p class="rp-says sim-says">Each simulation learns one way you trade, on past days, until it becomes a system.</p>`
      + `<ol class="sim-levels sim-sims">${list.map(card).join("")}</ol>`;
    if (root.setTitle) setTitle("Simulator");
  }
  // /simulator/<id>: the next day, his days, and its pages once it is a system
  async function simPage(cid) {
    frame(false);
    const my = ++token;
    if (!sim || sim.id !== cid) body().innerHTML = waiting("Simulator");
    if (!(await ready(my, cid))) return;
    if (sim.status === "archived") { body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name]]) + emptyState({ icon: "sim", title: "Archived", text: "This simulation is archived and kept as it was.", action: { label: "Your simulations", href: "/simulator" } }); return; }
    const system = sim.status === "graduated";
    const main = system
      ? `<h3 class="sim-group-h">Its system</h3><ol class="sim-levels">${AFTER.map(([k, name]) => `<li class="sim-level" data-state="done"><a class="sim-level-in" href="/systems/${esc(sim.id)}/${k}"><span class="sim-level-name">${name}</span></a></li>`).join("")}</ol>`
      : `<p class="rp-says sim-says">Trade a past day the way you trade, and say why. Each day you finish is kept here.</p>`;
    body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name]])
      + `<div class="rp-head sim-head"><h2>${esc(sim.name)}</h2></div>`
      + `<div class="sim-home"><section class="sim-main" aria-label="${esc(sim.name)}">${main}</section>${side()}</div>`;
    if (root.setTitle) setTitle(sim.name, "Simulator");
  }

  // the next day, dealt once however often the button is pressed
  async function deal(btn) {
    if (busy || !sim) return;
    busy = true; if (btn) btn.setAttribute("aria-disabled", "true");
    const r = await API().deal(sim.id, API().newKey());
    busy = false; if (btn) btn.removeAttribute("aria-disabled");
    if (!r.ok) { if (root.toast) toast(r.problem.detail || r.problem.title, true); return; }
    days = days.concat([r.data]);
    go(`${home()}/days/${r.data.id}`);
  }

  // ---- /simulator/<id>/days/<day>: the Reviews page's frame with one sidebar: the day's panel and the chart
  async function dayPage(cid, rid) {
    frame(true);
    const my = ++token;
    const ok = await loadSim(cid, false);
    if (my !== token) return;
    if (ok === null) { frame(false); body().innerHTML = crumbs([["Simulator", "/simulator"], ["Not found"]]) + emptyState(EMPTY.noSim); return; }
    if (!ok) { frame(false); body().innerHTML = emptyState(EMPTY.offline); return; }
    let d = days.find((x) => x.id === rid);
    if (!d) { await loadSim(cid, true); if (my !== token) return; d = days.find((x) => x.id === rid); }
    if (!d) { frame(false); body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name, home()], ["Not found"]]) + emptyState({ ...EMPTY.noDay, action: { label: `Back to ${sim.name}`, href: home() } }); return; }
    if (!$("simFrame")) {
      body().innerHTML = `<div class="sim-crumbs" id="simCrumbs"></div><div class="review sim-review" id="simFrame">`
        + `<section class="review-panel" aria-labelledby="simDayH"><h2 class="sr" id="simDayH">The day</h2><div class="review-detail" id="simDetail"></div></section><div class="review-chart" id="simChart"></div></div>`;
    }
    const name = weekday(d.end, true);
    $("simCrumbs").innerHTML = crumbs([["Simulator", "/simulator"], [sim.name, home()], [name]]);
    const readOnly = sim.status !== "locked";
    root.SimulatorDay.show(sim, rid, {
      title: name, kicker: readOnly ? "Read only" : "A blind day", home: home(), homeName: sim.name, readOnly,
      changed: (x) => { const k = days.findIndex((y) => y.id === x.id); if (k >= 0) days[k] = x; },
      next: () => deal(null),
    });
    if (root.setTitle) setTitle(name, sim.name);
  }

  // ---- the addresses
  function route() {
    lastPath = location.pathname;
    const p = (location.pathname.startsWith("/simulator") ? location.pathname : "/simulator").replace(/\/+$/, "") || "/simulator";
    let m;
    const ID = "(c_[a-z0-9]{6,24})";
    if (!new RegExp(`^/simulator/${ID}/days/`).test(p)) root.SimulatorDay.hide();
    if ((m = p.match(new RegExp(`^/simulator/${ID}/days/(r[0-9]{1,9})$`)))) return dayPage(m[1], m[2]);
    if ((m = p.match(new RegExp(`^/simulator/${ID}$`)))) return simPage(m[1]);
    if (p === "/simulator/new" || p === "/simulator/start") { if (p !== "/simulator/new") history.replaceState(history.state, "", "/simulator/new"); return onboarding(true); }
    if (p !== "/simulator") history.replaceState(history.state, "", "/simulator"); // an address of before, or of nothing: the list
    return listPage();
  }
  function go(to) { history.pushState({ nx: 1 }, "", to); route(); }

  document.addEventListener("click", (e) => {
    if (!shown) return;
    const t = e.target.closest && e.target.closest("#simulatorBody button"); // its links are the desk's own (main.js)
    if (!t || t.getAttribute("aria-disabled") === "true") return;
    if (t.id === "simNext") return deal(t);
    if (t.id === "simNewBack") { readStep(); draft.err = ""; draft.step = Math.max(0, draft.step - 1); return onboarding(location.pathname === "/simulator/new", true); }
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id === "simNewForm") { e.preventDefault(); return submitStep(); }
  });

  root.SimulatorView = {
    route,
    show() { if (shown && lastPath === location.pathname) return; shown = true; route(); },
    hide() { shown = false; lastPath = ""; token++; frame(false); root.SimulatorDay.hide(); },
  };
})(window);
