// The address of a system's pages (docs/simulator-plan.md step 6). A system is a game that graduated. Its pages (Live, Reviews,
// Backtest, Forward, Accounts, Statistics, Improve and their trade pages) live at /systems/<id>/live and the others. Their
// own code still writes and reads /live, /backtest/trade/<id> and so on: this file reads the prefix off for them and puts it
// back on every address they write while a system is on screen. Loaded before every other script of the page.
(function (root) {
  const PREFIX = /^\/systems\/(g_[a-z0-9]{6,24})(?=\/|$)/;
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
  const firstGraduated = () => fetch("/api/v1/systems", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (!last && j && j.systems && j.systems[0]) last = j.systems[0].id; }).catch(() => {});
  if (!last) firstGraduated();
  // a system page's address with the system on screen before it, anything else as it is
  function withPrefix(url, id = system() || last) {
    if (!id || url == null) return url;
    const u = new URL(String(url), location.href);
    if (u.origin !== location.origin || PREFIX.test(u.pathname) || !isPage(u.pathname)) return url;
    return `/systems/${id}${u.pathname}${u.search}${u.hash}`;
  }
  const push = history.pushState.bind(history), replace = history.replaceState.bind(history);
  // every address written repaints the frame: leaving a system by a rail link takes its controls away at once
  history.pushState = (state, title, url) => { push(state, title, withPrefix(url)); paint(); };
  history.replaceState = (state, title, url) => { replace(state, title, withPrefix(url)); paint(); };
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
    const id = system(), d = document.documentElement;
    if (id && id !== last) { last = id; keep("nexusSystem", id); }
    if (id && id !== visited) { visited = id; keep("nexusInSystem", id); }
    if (!id && visited && HOME.test(location.pathname)) { visited = ""; keep("nexusInSystem", ""); }
    const inside = id || (visited && TOOL.test(location.pathname) ? visited : "");
    d.classList.toggle("on-system", !!id);
    d.classList.toggle("in-system", !!inside);
    if (inside) d.dataset.system = inside; else delete d.dataset.system;
    for (const a of document.querySelectorAll("[data-sys-href]")) a.setAttribute("href", inside ? `/systems/${inside}${a.dataset.sysHref}` : "/simulator");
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
    if (last === id) { last = ""; keep("nexusSystem", ""); firstGraduated(); }
    if (visited === id) { visited = ""; keep("nexusInSystem", ""); }
  } // no paint here: the dead address is still on screen and would be kept again. The move to the Simulator paints.
  root.SystemPath = { system, path, isPage, withPrefix, paint, forget, inside: () => document.documentElement.dataset.system || "" };
})(window);
