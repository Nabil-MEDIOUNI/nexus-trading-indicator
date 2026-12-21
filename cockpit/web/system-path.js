// The address of a system's pages (docs/simulator.md). A system is a course that graduated. Its pages (Live, Reviews,
// Backtest, Forward, Accounts, Statistics, Improve and their trade pages) live at /systems/<id>/live and the others. Their
// own code still writes and reads /live, /backtest/trade/<id> and so on: this file reads the prefix off for them and puts it
// back on every address they write while a system is on screen. Loaded before every other script of the page.
(function (root) {
  const PREFIX = /^\/systems\/(c_[a-z0-9]{6,24})(?=\/|$)/;
  // the pages of a system, by their own address
  const PAGES = /^\/(live|forward|backtest|reviews|statistics|improve|accounts|trade|stats|review)(\/|$)/; // with the old /stats and /review
  const system = () => { const m = location.pathname.match(PREFIX); return m ? m[1] : ""; };
  // the address as the page's code knows it: /systems/<id>/live is /live, /systems/<id> alone (or with its slash) is Live
  const path = () => { const m = location.pathname.match(PREFIX); if (!m) return location.pathname; const rest = location.pathname.slice(m[0].length); return rest && rest !== "/" ? rest : "/live"; };
  const isPage = (p) => PAGES.test(p);
  // the system a page of the app opens when no system is on screen (the Chart's Add to Review, a setup's trades in Help): the
  // last one on screen in this tab, else the first that graduated. An address typed or kept from before still leads to the
  // Simulator (the server forwards it). With no system at all, the address stays as it is and leads to the Simulator too.
  let last = "";
  try { last = sessionStorage.getItem("nexusSystem") || ""; } catch (e) { /* storage blocked: found again below */ }
  // the systems there are (docs/simulator-design.md, decision 57): whether any exists (html.has-system: the bell's
  // filters of a system's setups and trades), their names (Settings and Help name the one he is in), and the first one
  // for a page's link when none is on screen. Read once a page, again when an id turns out dead
  const names = new Map();
  let ready = null;
  function load() {
    ready = fetch("/api/v1/systems", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      const list = (j && j.systems) || [];
      names.clear();
      for (const s of list) names.set(s.id, s.name);
      document.documentElement.classList.toggle("has-system", list.length > 0);
      try { if (list.length) sessionStorage.setItem("nexusHasSystem", "1"); else sessionStorage.removeItem("nexusHasSystem"); } catch (e) { /* storage blocked: the class alone */ }
      if (!last && list[0]) { last = list[0].id; try { sessionStorage.setItem("nexusSystem", last); } catch (e) { /* storage blocked: this page only */ } } // the next page knows it at once
      document.dispatchEvent(new CustomEvent("nexus-systems", { detail: { list } }));
      return list;
    }).catch(() => []);
    return ready;
  }
  load();
  // a system page's address with the system on screen before it, anything else as it is
  function withPrefix(url, id = system() || last) {
    if (!id || url == null) return url;
    const u = new URL(String(url), location.href);
    if (u.origin !== location.origin || PREFIX.test(u.pathname) || !isPage(u.pathname)) return url;
    return `/systems/${id}${u.pathname}${u.search}${u.hash}`;
  }
  const push = history.pushState.bind(history), replace = history.replaceState.bind(history);
  // every address written repaints the frame: leaving a system by a rail link takes its controls away at once
  // the system a tool was opened from rides in the history entry: Back to a Settings page opened in a system is that
  // system's Settings again (a review of phase 4, 2026-11-23)
  const withSys = (state, url) => { const to = new URL(String(url == null ? location.href : url), location.href); const id = system() || (TOOL.test(to.pathname) ? visited : ""); return id && state && typeof state === "object" ? { ...state, nexusSys: id } : id ? { nexusSys: id, ...(state || {}) } : state; };
  history.pushState = (state, title, url) => { push(withSys(state, url), title, withPrefix(url)); paint(); };
  history.replaceState = (state, title, url) => { replace(withSys(state, url), title, withPrefix(url)); paint(); };
  addEventListener("popstate", () => { const id = history.state && history.state.nexusSys; if (TOOL.test(location.pathname)) { visited = id || ""; keep("nexusInSystem", visited); } paint(); }); // before main.js reads the address
  // a tool the trader opens from inside a system (the Chart, Settings, Help) keeps the system's rail: a detour to a tool never
  // costs his place. The Simulator's pages are home, outside every system.
  const TOOL = /^\/(chart|settings|help)(\/|$)/;
  const HOME = /^\/(simulator(\/|$)|$)/; // the Simulator's pages: home, outside every system
  // the system the trader is in, kept for the tools he opens from it (nexusInSystem). Leaving for the Simulator ends it. The
  // last system seen (nexusSystem) stays for the page's actions.
  let visited = "";
  try { visited = sessionStorage.getItem("nexusInSystem") || ""; } catch (e) { /* storage blocked: only this page's system */ }
  const keep = (k, v) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch (e) { /* storage blocked: kept in memory */ } };
  // html.on-system: a system's own page (Pause, the account). html.in-system: its rail too, also on a tool opened from it.
  // The rail's system entries and every link marked data-sys-href lead into that system.
  function paint() {
    const id = system(), d = document.documentElement, was = d.classList.contains("in-system");
    if (id && id !== last) { last = id; keep("nexusSystem", id); }
    if (id && id !== visited) { visited = id; keep("nexusInSystem", id); }
    if (!id && visited && HOME.test(location.pathname)) { visited = ""; keep("nexusInSystem", ""); }
    const inside = id || (visited && TOOL.test(location.pathname) ? visited : "") || window.NEXUS_DESK || ""; // the desk without the Simulator: every page in its system (server/desk_mode.py)
    d.classList.toggle("on-system", !!id);
    d.classList.toggle("in-system", !!inside);
    if (inside) d.dataset.system = inside; else delete d.dataset.system;
    for (const a of document.querySelectorAll("[data-sys-href]")) a.setAttribute("href", inside ? `/systems/${inside}${a.dataset.sysHref}` : "/simulator");
    // home or a system: the parts that differ (the Chart's panels, Settings, Help) look again
    if (was !== !!inside) document.dispatchEvent(new CustomEvent("nexus-context", { detail: { system: inside } }));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint); else paint();
  // a link the pages write to a system page (/live/trade/<id>, /backtest?setup=) gets its system before the hand or the keyboard
  // uses it: a middle click, a new tab or a copied link keep the trade (2026-11-21, a fresh review). A left click is the
  // page's own (main.js), the address it pushes gets the prefix above.
  function arm(e) {
    const a = e.target && e.target.closest && e.target.closest("a[href]");
    if (!a || a.origin !== location.origin || !isPage(a.pathname) || PREFIX.test(a.pathname)) return;
    const to = withPrefix(a.getAttribute("href"));
    if (to !== a.getAttribute("href")) a.setAttribute("href", to);
  }
  for (const t of ["pointerover", "focusin", "contextmenu", "auxclick"]) document.addEventListener(t, arm, true);
  // an id the server says is no system (a mistyped address, data from before a reset): never used again
  function forget(id) {
    if (last === id) { last = ""; keep("nexusSystem", ""); load(); }
    if (visited === id) { visited = ""; keep("nexusInSystem", ""); }
  } // no paint here: the dead address is still on screen and would be kept again. The move to the Simulator paints.
  root.SystemPath = { system, path, isPage, withPrefix, paint, forget, inside: () => document.documentElement.dataset.system || "", name: (id) => names.get(id) || "", ready: () => ready || load(), refresh: () => { load(); paint(); } };
})(window);
