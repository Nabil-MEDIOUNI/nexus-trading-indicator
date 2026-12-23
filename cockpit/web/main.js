// Startup, the areas of the desk, the address bar and the keyboard shortcuts. The work is in ui-kit.js, the views and price-feed.js.

// The panels of the page, each its own section. They sit in five areas behind a left rail: Forward test (home, the
// detector's trades), Backtest (the families and the found trades), Reviews (the trader's own trades), Chart and
// Statistics, with Settings behind the gear. A trade of any list opens the same review page (the Review's panel, "reviews"):
// /forward/trade/<id>, /backtest/trade/<id>, /trade/<id>.
const MAIN_TABS = [["simulator", "railSimulator", "simulatorTab"], ["search", "railSearch", "simulatorTab"], ["trials", "railTrials", "trialsTab"], ["live", "railLive", "liveTab"], ["chart", "railChart", "chartTab"], ["reviews", "railReviews", "reviewsTab"], ["statistics", "railStatistics", "statisticsTab"], ["help", "helpBtn", "helpTab"], ["improve", "railImprove", "improveTab"], ["accounts", "railAccounts", "accountsTab"], ["settings", "settingsBtn", "settingsTab"]];
// the three lists of trades share the review page (the trader, 2026-10-18: "the chart next to the trades, I can switch between
// trades fast"): Forward test the detector's trades, Backtest the found ones, Reviews the trader's own
const AREAS = {
  simulator: { btn: "railSimulator", views: [["simulator", "/simulator"]] },
  search: { btn: "railSearch", views: [["search", "/search"]] },
  trials: { btn: "railTrials", views: [["trials", "/trials"]] }, // the Blind Trial's playground: one idea judged on days it never saw (trials-view.js) // ask the history with no simulation open (plan-additions A9): the Simulator's panel draws it // the trader's simulations: blind past days, traded and talked through (docs/simulator-design.md)
  live: { btn: "railLive", views: [["live", "/live"], ["reviews:live", "/live"]] }, // Live: the detector's open trades, each opens at /live/trade/<id>
  forward: { btn: "railForward", views: [["reviews:forward", "/forward"]] },
  backtest: { btn: "railBacktest", views: [["reviews:backtest", "/backtest"]] },
  reviews: { btn: "railReviews", views: [["reviews:all", "/reviews"]] },
  chart: { btn: "railChart", views: [["chart", "/chart"]] },
  statistics: { btn: "railStatistics", views: [["statistics", "/statistics"]] },
  improve: { btn: "railImprove", views: [["improve", "/improve"]] }, // the trader improves the system by buttons
  accounts: { btn: "railAccounts", views: [["accounts", "/accounts"]] }, // every account the book played
  settings: { btn: "settingsBtn", views: [["settings", "/settings"]] },
  help: { btn: "helpBtn", views: [["help", "/help"]] }, // Help is a page, each setup family with its picture and its words
};
// the pages of a graduated system (Live, Forward, Backtest, Reviews, Statistics, Improve, Accounts) answer only under
// /systems/<id>/ (system-path.js reads the prefix off): without a system on screen their address leads to the Simulator
const SYSTEM_AREAS = ["live", "forward", "backtest", "reviews", "statistics", "improve", "accounts"];
const onSystem = () => !!(window.SystemPath && SystemPath.system());
// a system's page on screen, or a tool (the Chart, Settings, Help) opened from one: its rail and its pages are a click away
const inSystem = () => onSystem() || !!(window.SystemPath && SystemPath.inside());
const PATH_VIEW = { "/simulator": "simulator", "/search": "search", "/trials": "trials", "/": "simulator", "/live": "live", "/forward": "reviews:forward", "/backtest": "reviews:backtest", "/backtest/found": "reviews:backtest", "/reviews": "reviews:all", "/review": "reviews:all", "/chart": "chart", "/statistics": "statistics", "/improve": "improve", "/accounts": "accounts", "/settings": "settings", "/stats": "statistics" };
// the addresses of before (the server forwards them, a link inside the page lands here): written anew as the page's own
const OLD_PATHS = ["/review", "/stats", "/backtest/found"];
// the tab names of before in an old /#tab= address
const OLD_TABS = { day: "live", lab: "reviews", reports: "statistics" };
// the one address of before that the page itself still links to (Settings, Help): the families page, now the trade list
const PAGE_ALIAS = { "/backtest/setups": "reviews:backtest" };
const tabNow = () => { const t = document.documentElement.dataset.tab; if (t && MAIN_TABS.some(([n, , p]) => n === t && !$(p).hidden)) return t; return (MAIN_TABS.find(([, , panel]) => !$(panel).hidden) || MAIN_TABS.find(([n]) => n === "chart"))[0]; }; // none shown yet: the Chart, as before the Simulator came first
// the view on screen: the panel, for the Review's panel with its list
function viewNow() {
  const tab = tabNow();
  if (tab !== "reviews") return tab;
  const src = typeof ReviewsView !== "undefined" && ReviewsView.source ? ReviewsView.source() : {}; // ReviewsView is a const of reviews-view.js, not a window property
  return src.source === "backtest" ? (src.kind === "forward" ? "reviews:forward" : src.kind === "live" ? "reviews:live" : "reviews:backtest") : "reviews:all";
}
const areaOf = (view) => {
  if (view === "reviews:forward") return "forward";
  if (view === "reviews:live") return "live";
  if (view === "reviews:backtest") return "backtest";
  if (view === "reviews:all") return "reviews";
  return Object.keys(AREAS).find((k) => AREAS[k].views.some(([v]) => v === view)) || "simulator";
};
function showView(view, push) {
  if (!inSystem() && SYSTEM_AREAS.includes(areaOf(view))) view = "simulator"; // a system's page, no system on screen or behind the tool
  const [panel, list] = view.split(":");
  if (panel === "reviews" && typeof ReviewsView !== "undefined" && ReviewsView.setSource) ReviewsView.setSource(list === "forward" ? { source: "backtest", backtest: "", kind: "forward" } : list === "live" ? { source: "backtest", backtest: "", kind: "live" } : list === "backtest" ? { source: "backtest", backtest: "", kind: "backtest" } : { source: "all" });
  showTab(panel, push);
}
// The gate (status-view.js): until every market is loaded, checked and mapped, only Help and Settings open. Any other page,
// however it is asked for (the rail, a link, an address, a key, a notification), shows the gate in its place, and the page
// asked opens by itself when the desk is ready (DeskStatus.onReady below).
const GATE_OPEN = new Set(["help", "settings"]);
const gated = () => !!(window.DeskStatus && !DeskStatus.ready);
function showGate() {
  for (const [, , panel] of MAIN_TABS) $(panel).hidden = true;
  if (window.LiveView) LiveView.hide();
  if (window.ImproveView) ImproveView.hide();
  if (window.AccountsView) AccountsView.hide();
  if (window.TrialsView) TrialsView.hide();
  if (window.HelpView) HelpView.hide();
  if (window.PlanView) PlanView.hide();
  if (typeof ReviewsView !== "undefined") ReviewsView.hide();
  if (typeof WatchList !== "undefined") WatchList.hide();
  const g = $("gateTab"); const was = g.hidden; g.hidden = false;
  document.documentElement.dataset.tab = "gate";
  document.documentElement.dataset.area = "";
  for (const a of Object.values(AREAS)) { const b = $(a.btn); if (b) b.removeAttribute("aria-current"); }
  setTitle("Getting ready");
  if (was) { const t = $("gateTitle"); if (t) t.focus({ preventScroll: true }); }
}
function showTab(name, push) {
  if (!MAIN_TABS.some(([n]) => n === name)) name = "reviews";
  if (gated() && !GATE_OPEN.has(name)) { showGate(); return; } // the address asked stays: it opens when the desk is ready
  $("gateTab").hidden = true;
  for (const [, , panel] of MAIN_TABS) $(panel).hidden = !MAIN_TABS.some(([n, , p]) => p === panel && n === name); // a shared panel: shown for any of its areas
  // Reviews gives the chart and its full width layout back first: a page shown after it (a Simulator day) borrows both
  if (name !== "reviews") ReviewsView.hide();
  if (window.LiveView) { if (name === "live") LiveView.show(); else LiveView.hide(); } // the trades of today
  if (name === "settings" && window.SettingsView) SettingsView.show();
  if (name === "statistics" && window.StatisticsView) StatisticsView.show();
  if (window.ImproveView) { if (name === "improve") ImproveView.show(); else ImproveView.hide(); }
  if (window.SimulatorView) { if (name === "simulator" || name === "search") SimulatorView.show(); else SimulatorView.hide(); }
  if (window.AccountsView) { if (name === "accounts") AccountsView.show(); else AccountsView.hide(); }
  if (window.TrialsView) { if (name === "trials") TrialsView.show(); else TrialsView.hide(); }
  if (window.HelpView) { if (name === "help") HelpView.show(); else HelpView.hide(); }
  if (window.PlanView) { if (name === "chart" && window.ChartDesk && ChartDesk.panel === "plan") PlanView.show(); else PlanView.hide(); } // the plan lives in the Chart's Plan panel
  document.documentElement.dataset.tab = name;
  if (name === "reviews") ReviewsView.show(); // Reviews borrows the chart and gives it back (reviews-view.js)
  if (name === "chart") ChartView.show();
  if (typeof WatchList !== "undefined") { if (name === "chart") WatchList.show(); else WatchList.hide(); } // its prices only while the Chart is on screen
  paintRail();
  if (push !== false) writeHash();
}
// an address of nothing (the server answered it 404 with the page): its page says so and no rail item is lit
const KNOWN_PATH = /^\/($|simulator(\/|$)|search\/?$|trials\/?$|trials\/[a-z0-9-]{1,48}\/?$|chart(\/|$)|settings(\/|$)|help(\/|$))/;
const SIM_PATH = /^\/simulator(\/(new|start|(levels|days|path)(\/.*)?|c_[a-z0-9]{6,24}(\/.*)?))?\/?$/; // the Simulator's own addresses (simulator-view.js routes them, index.html's first frame reads the same)
const nowhere = () => (window.SystemPath && SystemPath.system() ? !SystemPath.isPage(SystemPath.path()) : (!KNOWN_PATH.test(location.pathname) || (/^\/simulator\//.test(location.pathname) && !SIM_PATH.test(location.pathname))) && !(window.SystemPath && SystemPath.isPage(SystemPath.path())));
// the rail follows the panel on screen
function paintRail() {
  const area = nowhere() ? "" : areaOf(viewNow());
  document.documentElement.dataset.area = area;
  for (const [k, a] of Object.entries(AREAS)) { const b = $(a.btn); if (!b) continue; if (k === area) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
  paintTitle();
}
// the browser's title follows the page on screen (setTitle in ui-kit.js): "<part> | <page> | Nexus Cockpit"
const AREA_TITLE = { simulator: "Simulator", search: "Search", trials: "Trials", live: "Live", forward: "Forward", backtest: "Backtest", reviews: "Reviews", chart: "Chart", statistics: "Statistics", improve: "Improve", accounts: "Accounts", settings: "Settings", help: "Help" };
const CHART_TF_NAME = { "1h": "1H", "4h": "4H", "1d": "D", "1w": "W", "1M": "M" };
function paintTitle() {
  if (!$("gateTab").hidden) return setTitle("Getting ready"); // a view that reads the address never names itself over the gate
  const tab = tabNow();
  if (tab === "settings" || tab === "help") return; // these pages name their part themselves
  if (nowhere()) return setTitle("Page not found");
  if (tab === "chart") { const v = typeof ChartView !== "undefined" && ChartView.view; return setTitle(v && v.coin ? `${ChartView.nameless ? "" : `${v.coin}USD `}${CHART_TF_NAME[v.tf] || v.tf}` : "", "Chart"); }
  if (tab === "trials") return setTitle(window.TrialsView ? TrialsView.titlePart : "", "Trials");
  if (tab === "reviews") return setTitle(typeof ReviewsView !== "undefined" && ReviewsView.titlePart ? ReviewsView.titlePart() : "", AREA_TITLE[areaOf(viewNow())]);
  setTitle(AREA_TITLE[areaOf(viewNow())]);
}
for (const [k, a] of Object.entries(AREAS)) { const b = $(a.btn); if (b) b.addEventListener("click", (e) => {
  e.preventDefault();
  if (b.getAttribute("aria-disabled") === "true") return; // the desk is not ready: the gate says why
  // the Simulator routes from the address: it is written first, or the page read /help and said "Page not found" (the trader, 2026-11-22)
  if (k === "simulator" && location.pathname !== "/simulator") history.pushState({ nx: 1 }, "", "/simulator");
  if (k === "trials" && location.pathname !== "/trials") history.pushState({ nx: 1 }, "", "/trials"); // every trial, from one of them too
  if (k === "search" && location.pathname !== "/search") history.pushState({ nx: 1 }, "", "/search"); // the Simulator view routes from the address // the rail's Simulator: his path, from wherever he is (the trader, 2026-11-22)
  showView(a.views[0][0]);
}); }
// while the desk is not ready: the rail's pages and the top bar's account, play and alerts wait, each saying why. Help and
// Settings stay open. When it is ready, the page in the address bar opens.
const GATE_TIP = "Opens when every market is ready";
const GATED_TOP = ["topAcct", "pauseBtn", "alertsBtn"];
function paintGated(ready) {
  for (const [k, a] of Object.entries(AREAS)) {
    const b = $(a.btn); if (!b || GATE_OPEN.has(k)) continue;
    if (ready) { b.removeAttribute("aria-disabled"); if (b.dataset.gateTip != null) { b.dataset.tip = b.dataset.gateTip; delete b.dataset.gateTip; } if (b.dataset.gateHref) { b.setAttribute("href", b.dataset.gateHref); delete b.dataset.gateHref; } }
    else { b.setAttribute("aria-disabled", "true"); if (b.dataset.gateTip == null) b.dataset.gateTip = b.dataset.tip || ""; b.dataset.tip = `${b.getAttribute("aria-label")}: ${GATE_TIP.toLowerCase()}`; if (b.hasAttribute("href")) { b.dataset.gateHref = b.getAttribute("href"); b.removeAttribute("href"); } }
  }
  for (const id of GATED_TOP) {
    const b = $(id); if (!b) continue;
    if (b.tagName === "BUTTON") b.disabled = !ready;
    else if (ready) { b.removeAttribute("aria-disabled"); if (b.dataset.gateHref) { b.setAttribute("href", b.dataset.gateHref); delete b.dataset.gateHref; } }
    else { b.setAttribute("aria-disabled", "true"); if (b.hasAttribute("href")) { b.dataset.gateHref = b.getAttribute("href"); b.removeAttribute("href"); } }
  }
}
// the address is read again only when it changes what shows: the desk turned ready (the page asked opens) or not ready (the
// gate). A first answer that says ready changes nothing: start() opens the page once (a page opened twice broke a replay)
if (window.DeskStatus) DeskStatus.onReady((ready, first) => { paintGated(ready); if (!first || !ready) readHash(); });
$("rail").addEventListener("keydown", (e) => {
  const keys = ["simulator", "search", "trials", "chart", "live", "reviews", "backtest", "forward", "accounts", "statistics", "improve"].filter((k) => (inSystem() || !SYSTEM_AREAS.includes(k)) && !(window.NEXUS_DESK && (k === "simulator" || k === "search"))), i = Math.max(0, keys.indexOf(areaOf(viewNow()))), m = keys.length; // the rail's order, its visible entries
  const n = e.key === "ArrowDown" ? (i + 1) % m : e.key === "ArrowUp" ? (i + m - 1) % m : e.key === "Home" ? 0 : e.key === "End" ? m - 1 : -1;
  if (n < 0) return;
  e.preventDefault(); showView(AREAS[keys[n]].views[0][0]); $(AREAS[keys[n]].btn).focus();
});
// the Berlin clock of the top bar (the trader's clock: every time in the Cockpit is Berlin time)
(function () {
  const el = $("berlinClock"); if (!el) return;
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const tick = () => { const now = new Date(); el.textContent = fmt.format(now); el.dateTime = now.toISOString(); el.setAttribute("aria-label", `Berlin time ${fmt.format(now)}`); };
  tick(); setInterval(tick, 15000);
})();

// the top bar's loader: the desk's one status, with the history as its first row (status-view.js, PLATFORM-READY.md blocks E and H)

// ---------------------------------------------------------------- page state in the address bar
// the page is in the path. Back and Forward come back to the same screen. Anything invalid falls back to its default.
let lastState = null, applying = false;
function stateNow() {
  return { tab: tabNow(), view_: viewNow(), review: ReviewsView.path() };
}
const pathOfView = (view) => { for (const a of Object.values(AREAS)) for (const [v, p] of a.views) if (v === view) return p; return "/"; };
function writeHash(kind) {
  if (applying) return;
  paintTitle();
  const st = stateNow();
  const push = kind ? kind === "push" : !lastState || lastState.view_ !== st.view_ || (st.tab === "reviews" && st.review !== lastState.review);
  const sameTab = !lastState || lastState.view_ === st.view_; // a page's own query (?f=, ?s=, ?setup=:) stays with its page
  lastState = st;
  // every view has its address: a trade page keeps its own (/trade/<id>, /backtest/trade/<id>)
  const settingsPath = st.tab === "settings" && location.pathname.startsWith("/settings") ? location.pathname : "/settings";
  if (st.tab === "help" && location.pathname.startsWith("/help")) { if (lastState && lastState.view_ !== "help" && push) history.pushState({ nx: 1 }, "", location.pathname); return; } // Help writes its own part's address
  if (st.view_ === "chart" && location.pathname.startsWith("/chart/")) return; // the Chart writes its own address (coin, timeframe, replay)
  if (st.tab === "trials" && location.pathname.startsWith("/trials/")) return; // one trial keeps its own address
  if (st.tab === "simulator" && location.pathname.startsWith("/simulator/")) return; // the Simulator writes its own (a day of his path)
  const reviewPath = st.tab === "reviews" && st.review && st.review !== "/reviews" ? st.review : null;
  const url = (reviewPath || (st.tab === "settings" ? settingsPath : pathOfView(st.view_))) + (sameTab ? location.search : "");
  if ((window.SystemPath ? SystemPath.path() : location.pathname) + location.search + location.hash === url) return; // a system page's address is compared without its prefix
  if (push) history.pushState({ nx: 1 }, "", url); else history.replaceState(history.state, "", url);
}
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  applying = true;
  try {
    // the desk without the Simulator (server/desk_mode.py): home, the Simulator's and Search's addresses, and a system page's
    // address of before open in the desk system, as the server forwards them
    if (window.NEXUS_DESK && !(window.SystemPath && SystemPath.system())) {
      const q = location.pathname.replace(/\/+$/, "") || "/";
      const to = q === "/" || q === "/search" || q === "/simulator" || q.startsWith("/simulator/") ? "/live" : window.SystemPath && SystemPath.isPage(q) ? q : "";
      if (to) history.replaceState(history.state, "", `/systems/${window.NEXUS_DESK}${to}${location.search}`);
    }
    if (window.SystemPath) SystemPath.paint();
    const sysPath = window.SystemPath ? SystemPath.path() : location.pathname;
    // a system page's address with no system on screen and none known (system-path.js prefixes it when one is): the Simulator,
    // in its place
    if (!onSystem() && window.SystemPath && (SystemPath.isPage(sysPath) || sysPath.startsWith("/review/") || OLD_PATHS.includes(sysPath) || PAGE_ALIAS[sysPath])) { history.replaceState(history.state, "", "/simulator" + location.search); }
    const path = window.SystemPath ? SystemPath.path() : location.pathname;
    // a trade page: a taken trade (/trade/<id>, /review/<id> of before) or a found trade (/backtest/trade/<id>)
    const tradePage = PAGE_ALIAS[path] ? null : /^\/(trade|review)\/.+/.test(path) ? "reviews:all" : /^\/forward\/trade\/.+/.test(path) ? "reviews:forward" : /^\/live\/trade\/.+/.test(path) ? "reviews:live" : /^\/backtest\/trade\/.+/.test(path) ? "reviews:backtest" : null;
    // the view from the path; /#tab=chart, /review, /stats and /backtest/setups still open their page and are written anew
    const byPath = (path === "/" && p.get("tab") ? null : PATH_VIEW[path]) || (path.startsWith("/settings/") ? "settings" : null) || (path === "/help" || path.startsWith("/help/") ? "help" : null) || (path.startsWith("/chart/") ? "chart" : null) || (path.startsWith("/simulator/") ? "simulator" : null) || (path.startsWith("/trials/") ? "trials" : null) || PAGE_ALIAS[path]; // /chart/<coin>/<tf>
    const tabAsked = OLD_TABS[p.get("tab")] || p.get("tab");
    const legacy = path === "/" && tabAsked && MAIN_TABS.some((t) => t[0] === tabAsked) && (onSystem() || !SYSTEM_AREAS.includes(tabAsked)) ? tabAsked : onSystem() ? "live" : "simulator";
    const view = nowhere() ? "simulator" : tradePage || byPath || legacy; // an address of nothing: the Simulator's panel says so
    if (view.startsWith("reviews:")) showView(view, false); else showTab(view, false);
    if (tradePage) ReviewsView.route(path); else if (view === "reviews:all") ReviewsView.route("/trade/"); // your trades open on the newest // /review of before: your newest trade
  } finally { applying = false; }
  lastState = stateNow();
  paintTitle();
  checkSystem();
  const was = window.SystemPath ? SystemPath.path() : location.pathname;
  if (location.hash.includes("tab=") || PAGE_ALIAS[was] || was.startsWith("/review/") || OLD_PATHS.includes(was)) writeHash("replace"); // an old address: written as the view's own
}
window.addEventListener("popstate", () => readHash());
// a system's address is checked once with the server: an id that never graduated leads to the Simulator and says why
const systemsSeen = new Map();
async function checkSystem() {
  // a tool opened from a system that has gone since (archived, a reset): home again, said once
  const inside = window.SystemPath && !SystemPath.system() ? SystemPath.inside() : "";
  if (inside) {
    if (!systemsSeen.has(inside)) systemsSeen.set(inside, fetch(`/api/v1/systems/${encodeURIComponent(inside)}`, { cache: "no-store" }).then((r) => r.status !== 404).catch(() => true));
    if (!(await systemsSeen.get(inside))) { SystemPath.forget(inside); SystemPath.paint(); }
  }
  const id = window.SystemPath ? SystemPath.system() : "";
  if (!id) return;
  if (!systemsSeen.has(id)) systemsSeen.set(id, fetch(`/api/v1/systems/${encodeURIComponent(id)}`, { cache: "no-store" }).then((r) => r.status !== 404).catch(() => true)); // no answer: the page stays
  if (await systemsSeen.get(id)) return;
  // a simulation that is not a system: its own page says where it stands, and the toast says why it is not a system. Read
  // first: the id is forgotten and its address left in one step, or a repaint in between keeps the dead id again
  const sim = await fetch(`/api/v1/courses/${encodeURIComponent(id)}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (SystemPath.system() !== id) return;
  SystemPath.forget(id); // the dead id is never used again in this tab
  history.replaceState(history.state, "", sim ? `/simulator/${id}` : "/simulator");
  readHash();
  toast(!sim ? "There is no system at this address." : sim.status === "archived" ? "This system is archived. It is kept as it was." : sim.status === "before" ? "An earlier build made this simulation. It is read only." : "This simulation is not a system yet.");
}

// ---------------------------------------------------------------- links inside the desk stay inside it
// a plain link to one of the desk's own addresses changes the page in place, so the chart and the lists keep their state
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest("a[href]");
  if (!a || a.target || a.hasAttribute("download") || a.origin !== location.origin) return;
  const p = a.pathname;
  if (p.startsWith("/api/") || /\.[a-z0-9]+$/i.test(p) || p === "/play") return; // /play: the server deals a day (day_playground.py)
  if (a.getAttribute("href").startsWith("#")) return; // an anchor on the page
  e.preventDefault();
  if (a.href === location.href) return;
  const to = a.pathname + a.search + a.hash;
  // a link to a system's page before the page knows which system: it waits for the list of systems (system-path.js)
  if (window.SystemPath && !SystemPath.system() && SystemPath.isPage(p) && SystemPath.withPrefix(to) === to) {
    SystemPath.ready().then(() => { history.pushState({ nx: 1 }, "", to); readHash(); });
    return;
  }
  history.pushState({ nx: 1 }, "", to);
  readHash();
  if (a.hash && a.hash.includes("coin=") && typeof ChartView !== "undefined" && ChartView.openCoinFromHash) ChartView.openCoinFromHash();
});


// ---------------------------------------------------------------- dialogs opened from the top bar
function openDialog(id) { const d = $(id); if (d.open) return; d.showModal(); const h = d.querySelector("h2"); if (h) { h.tabIndex = -1; h.focus(); } } // the focus on the title, so no tooltip opens over it
$("shortcutsBtn").addEventListener("click", () => openDialog("shortcutsDialog"));
// Help is a page (web/help-view.js): the rail's Help and the footer's How it works open it on The Simulator
$("footHelpBtn").addEventListener("click", () => { history.pushState({ nx: 1 }, "", "/help"); showView("help", false); });

// ---------------------------------------------------------------- keyboard shortcuts
// ? opens the list. It never fires while you type in a field, with a modifier key held, or while a dialog is open.
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && t.closest && t.closest("input, textarea, select, [contenteditable='true']")) return;
  if (document.querySelector("dialog[open]")) return;
  if (e.key === "?") { e.preventDefault(); openDialog("shortcutsDialog"); }
});

(async function start() {
  // the page asked opens while the page is still hidden (booting), and settles while the status is asked: the first frame
  // shown holds still (2026-12-09: opened after the status, a trade's page moved 41px in front of the trader). The status's
  // first answer then decides: a desk not ready shows the gate in its place before anything is shown (DeskStatus.onReady)
  readHash();
  await fetch("/api/version", { cache: "no-store" }).catch(() => { /* the server is not there: the page shows anyway */ });
  if (window.DeskStatus) await Promise.race([DeskStatus.first, new Promise((r) => setTimeout(r, 4000))]);
  requestAnimationFrame(() => {
    document.documentElement.classList.remove("booting");
    if (!$("gateTab").hidden) $("gateTitle")?.focus({ preventScroll: true }); // a hidden page takes no focus: given once it shows
  });
  if (window.Notification && Notification.permission === "default") document.addEventListener("click", () => Notification.requestPermission().catch(() => {}), { once: true });
  // The server's code on disk can be newer than the code running (a change of cockpit/server needs a restart): say so.
  let staleSeen = 0;
  const checkVersion = () => fetch("/api/version", { cache: "no-store" }).then((r) => (r.ok ? r.json() : r.status === 404 ? { stale: true } : null)).then((v) => { const el = $("staleNote"); if (!el || !v) return; if (!v.stale) { el.hidden = true; staleSeen = 0; return; } /* the server starts itself again within seconds of a change: the note shows only when it is still old 20 seconds later */ if (++staleSeen >= 2) el.hidden = false; else setTimeout(checkVersion, 20000); }).catch(() => { /* the server is not there: other parts of the page say so */ }); // 404: a server from before this notice, older code too
  checkVersion(); setInterval(checkVersion, 60000);
})();
