// Help: one page at /help, the contents on the left (How it works in its parts, then every setup the detector runs, best
// ranked first, found by words or by window), one part at a time on the right, each at its own address (/help,
// /help/what-to-do, /help/scout-and-bodyguard, /help/setup/<name>). A setup's part: its rank, its
// record and what it trades, in the words of setups.json.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const said = (s) => (typeof plainText === "function" ? plainText(s) : String(s == null ? "" : s));
  // the first part is /help itself: the Simulator, the home of the platform (the trader, 2026-11-22: /help opened on the
  // cycle while the Simulator came first in the contents)
  // what every page has (the Simulator at /help itself, the Chart), and the parts of a system, shown only from inside one
  // (docs/simulator-design.md, decision 57)
  const HOME_PARTS = [["simulator", "The Simulator", ""], ["chart", "The Chart", "chart"]];
  const SYS_PARTS = [["cycle", "The cycle", "cycle"], ["do", "What to do", "what-to-do"], ["parts", "Scout and bodyguard", "scout-and-bodyguard"]];
  const sysNow = () => (root.SystemPath ? SystemPath.inside() : "");
  const desk = () => !!root.NEXUS_DESK; // the desk without the Simulator (server/desk_mode.py): no Simulator part, /help opens The cycle
  const partsNow = () => (sysNow() ? SYS_PARTS.concat(HOME_PARTS) : HOME_PARTS).filter(([k]) => !(desk() && k === "simulator"));
  const PARTS = SYS_PARTS.concat(HOME_PARTS); // every part, for the addresses
  const MOVED = { simulator: "" }; // an address of before, forwarded to the part's own
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const pct = (x) => `${Math.round(100 * x)}%`;
  // Help's empty texts, each written once: the setups' list as a short line (ui-kit.js emptyLine), an unknown setup's page
  // as the one empty state (ui-kit.js emptyState)
  const EMPTY = {
    none: "No setup runs yet",
    noMatch: "No setup matches",
    notFound: { icon: "help", title: "Setup not found", text: "Each setup the detector runs has its page here, listed on the left." },
  };
  let fams = null, vars = [], retired = [], loading = null, shown = false;
  const find = { q: "", win: "" };

  async function api(url) { const r = await fetch(url, { cache: "no-store" }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; }
  function load() {
    if (fams || loading) return loading || Promise.resolve();
    loading = Promise.all([api("/api/setups/records").catch(() => ({ families: [] })), api("/api/backtest/setups").catch(() => ({ setups: [] })), api("/api/settings").catch(() => ({ settings: {} }))])
      .then(([f, s, st]) => {
        fams = (f.families || []).slice().sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9) || String(a.family).localeCompare(String(b.family)));
        vars = s.setups || []; retired = (st.settings && st.settings.retired) || [];
      })
      .finally(() => { loading = null; });
    return loading;
  }
  // the part on screen, from the address
  function partNow() {
    let rest = "";
    try { rest = decodeURIComponent(location.pathname.replace(/^\/help\/?/, "")).replace(/\/+$/, ""); } catch (e) { rest = "\u0000"; } // a broken address: no part
    if (Object.prototype.hasOwnProperty.call(MOVED, rest)) { rest = MOVED[rest]; history.replaceState(history.state, "", `/help${rest ? "/" + rest : ""}${location.search}`); }
    // a part that is not here (a system's part at home, a part of nothing): Help's first page, /help
    const here = rest.startsWith("setup/") ? !!sysNow() : partsNow().some(([, , s]) => s === rest);
    if (!here) { if (/^\/help\/./.test(location.pathname)) history.replaceState(history.state, "", `/help${location.search}`); return { part: desk() ? "cycle" : "simulator" }; } // only Help's own address is rewritten
    if (rest.startsWith("setup/")) return { setup: rest.slice(6) };
    const p = partsNow().find(([, , s]) => s === rest) || HOME_PARTS[0];
    return { part: p[0] };
  }
  const hrefOf = (k) => (k.setup ? `/help/setup/${encodeURIComponent(slug(k.setup))}` : `/help${(PARTS.find(([p]) => p === k.part) || PARTS[0])[2] ? "/" + PARTS.find(([p]) => p === k.part)[2] : ""}`);
  const windowOf = (name) => String(name).split(":")[0];

  function paintNav(now) {
    const nav = $("helpNav"); if (!nav) return;
    const wins = fams ? [...new Set(fams.map((x) => windowOf(x.family)))] : [];
    if (nav.dataset.system !== sysNow()) nav.innerHTML = ""; // home or a system: the menu is written again
    if (!nav.querySelector("a")) {
      // inside a system: its parts and its setups under its name, then what every page has. At home one group, no heading.
      // The setups' heading and search wait hidden until the setups are in: a system with none never flashes them (2026-12-09)
      const sys = sysNow(), link = ([p, w]) => `<a href="${hrefOf({ part: p })}" data-help-part="${p}">${esc(w)}</a>`;
      const sysName = sys ? (root.SystemPath && SystemPath.name(sys)) || "This system" : "";
      nav.innerHTML = (sys ? `<h2 class="rs-shelf">${esc(sysName)}</h2>${SYS_PARTS.map(link).join("")}
        <h2 class="rs-shelf" id="helpSetupsH" hidden>Setups by rank</h2>
        <div class="help-find" hidden><input id="helpQ" type="search" placeholder="Find a setup" aria-label="Find a setup" autocomplete="off"><select id="helpWin" aria-label="Window"><option value="">Every window</option></select></div>
        <div id="helpList" class="help-list" role="list"></div><h2 class="rs-shelf">Everywhere</h2>` : "") + HOME_PARTS.filter(([k]) => !(desk() && k === "simulator")).map(link).join("");
      nav.dataset.system = sys;
      if (sys && !(root.SystemPath && SystemPath.name(sys)) && root.SystemPath) SystemPath.ready().then(() => { if (shown && SystemPath.name(sys)) { nav.innerHTML = ""; paintNav(partNow()); } });
    }
    const sel = $("helpWin"); if (sel && sel.options.length !== wins.length + 1) sel.innerHTML = `<option value="">Every window</option>${wins.map((w) => `<option value="${esc(w)}">${esc(w)}</option>`).join("")}`;
    if (sel) sel.value = find.win;
    for (const a of nav.querySelectorAll("[data-help-part]")) { if (!now.setup && a.dataset.helpPart === now.part) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
    scrollFade(nav); // below 1024px the contents are one row of links that scrolls sideways
    const list = $("helpList"); if (!list) { scrollFade(nav); return; } // home: no setup list
    if (!fams) { list.removeAttribute("role"); list.innerHTML = '<span class="skel-bar" style="width:80%;margin:8px 12px"></span>'.repeat(6); return; } // a list only with its items (axe: aria-required-children)
    // no setup at all (a fresh desk, no course graduated yet): no heading, no search and no line about nothing. On a phone the
    // line stood in the row of parts as a narrow column 100px high (seen on the desk, 2026-11-22)
    const findBox = nav.querySelector(".help-find"); if (findBox) findBox.hidden = !fams.length;
    $("helpSetupsH").hidden = list.hidden = !fams.length;
    if (!fams.length) { list.innerHTML = ""; list.removeAttribute("role"); return; }
    const q = find.q.trim().toLowerCase(), rows = fams.filter((x) => (!find.win || windowOf(x.family) === find.win) && (!q || x.family.toLowerCase().includes(q)));
    $("helpSetupsH").innerHTML = `Setups by rank <span class="help-n">${rows.length}</span>`;
    if (rows.length) list.setAttribute("role", "list"); else list.removeAttribute("role"); // no row: a line, not a list
    list.innerHTML = rows.length ? rows.map((x) => `<a href="${hrefOf({ setup: x.family })}" role="listitem" data-help-setup="${esc(slug(x.family))}"${now.setup && slug(x.family) === now.setup ? ' aria-current="page"' : ""}><span class="help-rank mono">#${x.rank || "-"}</span><span class="help-fam">${esc(said(x.family))}</span></a>`).join("") : emptyLine(fams.length ? EMPTY.noMatch : EMPTY.none);
    scrollFade(nav);
  }

  // a setup's part: its record in the backtest and the forward test, its description from setups.json, a link to its trades
  function setupHtml(f) {
    const v = vars.find((x) => (x.family || x.name) === f.family) || {};
    const b = f.backtest || {}, fw = f.forward || {}, off = retired.includes(f.family), win = windowOf(f.family);
    const tile = (k, val, sub) => `<div class="rp-tile"><p class="rp-k">${k}</p><p class="rp-v">${val}</p>${sub ? `<p class="rp-sub">${sub}</p>` : ""}</div>`;
    const tiles = `<div class="rp-tiles help-tiles">${tile("Rank", `#${f.rank || "-"}`, `of ${fams.length} setups`)}${tile("Backtest won", b.n ? pct(b.win) : "-", b.n ? `${b.n} trades` : "no trade")}${tile("R a trade", b.n ? `${b.R >= 0 ? "+" : ""}${(b.R / b.n).toFixed(2)}R` : "-", "backtest, as traded")}${tile("Forward", fw.n ? pct(fw.win) : "-", fw.n ? `${fw.won} of ${fw.n} won` : "no closed trade yet")}</div>`;
    const what = v.what ? `<section class="rp-card help-card"><div class="rp-card-h"><h3>What it trades</h3></div><p>${esc(said(v.what))}</p></section>` : "";
    return `<header class="help-head"><div><p class="help-kicker">${esc(win)} setup${off ? ' <span class="pill sm">Retired: no new trades, no alerts</span>' : ""}</p><h2 tabindex="-1">${esc(said(f.family))}</h2></div>
      <div class="help-actions"><a class="btn sm" href="/backtest?setup=${encodeURIComponent(f.family)}">Its backtest trades</a></div></header>
      ${tiles}${what}`;
  }

  // the session hours of today in Berlin time, from the same windows as Live's cards (web/killzones.js): the hours follow
  // the clock changes by themselves. Each text is as wide as the one it replaces, so nothing moves
  function paintKz() {
    if (!root.NexusKillzones) return;
    for (const k of NexusKillzones.board(Date.now())) { const el = document.querySelector(`#helpKz [data-kz="${k.sess}"]`); if (el) el.textContent = `${k.startText} to ${k.endText}`; }
  }

  async function render(focus) {
    if (!shown) return;
    paintKz();
    const now = partNow();
    for (const p of document.querySelectorAll("#helpBody [data-help-pane]")) p.hidden = now.setup ? p.dataset.helpPane !== "setup" : p.dataset.helpPane !== now.part;
    paintNav(now);
    if (now.setup) {
      const box = $("helpSetup");
      if (!fams) { box.innerHTML = '<div aria-busy="true">' + '<span class="skel-bar" style="width:80%;height:14px;margin:14px 0"></span>'.repeat(6) + "</div>"; await load(); if (!shown || partNow().setup !== now.setup) return; paintNav(now); }
      const f = fams.find((x) => slug(x.family) === now.setup);
      // the address names a setup the detector does not run: the one empty state, its title the page's heading
      box.innerHTML = f ? setupHtml(f) : `<h2 class="sr" tabindex="-1">${esc(EMPTY.notFound.title)}</h2>${emptyState(EMPTY.notFound)}`;
      setTitle(f ? said(f.family) : EMPTY.notFound.title, "Help");
    } else {
      setTitle((PARTS.find(([p]) => p === now.part) || HOME_PARTS[0])[1], "Help");
      if (!fams) load().then(() => { if (shown) paintNav(partNow()); });
    }
    const body = $("helpBody"); if (body) body.scrollTop = 0; // a new part opens at its top; the contents column keeps its place
    scrollTo(0, 0);
    if (focus) { const h = document.querySelector("#helpBody [data-help-pane]:not([hidden]) h2"); if (h) h.focus({ preventScroll: true }); }
    const cur = document.querySelector("#helpList [aria-current='page']"); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("#helpNav a[href^='/help']"); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (location.pathname !== a.getAttribute("href")) history.pushState({ nx: 1 }, "", a.getAttribute("href"));
    render(true);
  });
  document.addEventListener("input", (e) => { if (e.target && e.target.id === "helpQ") { find.q = e.target.value; paintNav(partNow()); } });
  document.addEventListener("change", (e) => { if (e.target && e.target.id === "helpWin") { find.win = e.target.value; paintNav(partNow()); } });
  addEventListener("popstate", () => { if (shown && location.pathname.startsWith("/help")) render(); });

  root.HelpView = { show() { shown = true; render(); }, hide() { shown = false; } };
  document.addEventListener("nexus-context", () => { if (shown) render(); }); // home or a system while Help is on screen
})(typeof window !== "undefined" ? window : globalThis);
