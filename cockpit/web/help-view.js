// Help: one page at /help, the contents on the left (How it works in its parts, then every setup the detector runs, best
// ranked first, found by words or by window), one part at a time on the right, each at its own address (/help,
// /help/what-to-do, /help/scout-and-bodyguard, /help/trading-styles, /help/setup/<name>). A setup's part: its rank, its
// record and what it trades, in the words of setups.json.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const said = (s) => (typeof plainText === "function" ? plainText(s) : String(s == null ? "" : s));
  const PARTS = [["cycle", "The cycle", ""], ["do", "What to do", "what-to-do"], ["parts", "Scout and bodyguard", "scout-and-bodyguard"], ["styles", "Trading styles", "trading-styles"]];
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const pct = (x) => `${Math.round(100 * x)}%`;
  let fams = null, vars = [], retired = [], loading = null, shown = false;
  const find = { q: "", win: "" };

  async function api(url) { const r = await fetch(url, { cache: "no-store" }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; }
  function load() {
    if (fams || loading) return loading || Promise.resolve();
    loading = Promise.all([api("/api/edge/families").catch(() => ({ families: [] })), api("/api/backtest/setups").catch(() => ({ setups: [] })), api("/api/settings").catch(() => ({ settings: {} }))])
      .then(([f, s, st]) => {
        fams = (f.families || []).slice().sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9) || String(a.family).localeCompare(String(b.family)));
        vars = s.setups || []; retired = (st.settings && st.settings.retired) || [];
      })
      .finally(() => { loading = null; });
    return loading;
  }
  // the part on screen, from the address
  function partNow() {
    const rest = decodeURIComponent(location.pathname.replace(/^\/help\/?/, ""));
    if (rest.startsWith("setup/")) return { setup: rest.slice(6) };
    const p = PARTS.find(([, , s]) => s === rest) || PARTS[0];
    return { part: p[0] };
  }
  const hrefOf = (k) => (k.setup ? `/help/setup/${encodeURIComponent(slug(k.setup))}` : `/help${(PARTS.find(([p]) => p === k.part) || PARTS[0])[2] ? "/" + PARTS.find(([p]) => p === k.part)[2] : ""}`);
  const windowOf = (name) => String(name).split(":")[0];

  function paintNav(now) {
    const nav = $("helpNav"); if (!nav) return;
    const wins = fams ? [...new Set(fams.map((x) => windowOf(x.family)))] : [];
    if (!$("helpQ")) {
      nav.innerHTML = `<h3 class="rs-shelf">How it works</h3>${PARTS.map(([p, w]) => `<a href="${hrefOf({ part: p })}" data-help-part="${p}">${esc(w)}</a>`).join("")}
        <h3 class="rs-shelf" id="helpSetupsH">Setups by rank</h3>
        <div class="help-find"><input id="helpQ" type="search" placeholder="Find a setup" aria-label="Find a setup" autocomplete="off"><select id="helpWin" aria-label="Window"><option value="">Every window</option></select></div>
        <div id="helpList" class="help-list" role="list"></div>`;
    }
    const sel = $("helpWin"); if (sel && sel.options.length !== wins.length + 1) sel.innerHTML = `<option value="">Every window</option>${wins.map((w) => `<option value="${esc(w)}">${esc(w)}</option>`).join("")}`;
    if (sel) sel.value = find.win;
    for (const a of nav.querySelectorAll("[data-help-part]")) { if (!now.setup && a.dataset.helpPart === now.part) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
    scrollFade(nav); // below 1024px the contents are one row of links that scrolls sideways
    const list = $("helpList"); if (!list) return;
    if (!fams) { list.innerHTML = '<span class="skel-bar" style="width:80%;margin:8px 12px"></span>'.repeat(6); return; }
    const q = find.q.trim().toLowerCase(), rows = fams.filter((x) => (!find.win || windowOf(x.family) === find.win) && (!q || x.family.toLowerCase().includes(q)));
    $("helpSetupsH").innerHTML = `Setups by rank <span class="help-n">${rows.length}</span>`;
    list.innerHTML = rows.length ? rows.map((x) => `<a href="${hrefOf({ setup: x.family })}" role="listitem" data-help-setup="${esc(slug(x.family))}"${now.setup && slug(x.family) === now.setup ? ' aria-current="page"' : ""}><span class="help-rank mono">#${x.rank || "-"}</span><span class="help-fam">${esc(said(x.family))}</span></a>`).join("") : '<p class="k help-none">No setup matches.</p>';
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
      <div class="help-actions"><a class="btn sm" href="/backtest/found?setup=${encodeURIComponent(f.family)}">Its backtest trades</a></div></header>
      ${tiles}${what}`;
  }

  // ---- the trading styles, each from its profile (cockpit/styles/styles.json through /api/styles), so Help never says a
  // number the platform does not use
  const span = (h) => (h >= 336 ? `${Math.round(h / 168)} weeks` : h >= 48 ? `${Math.round(h / 24)} days` : `${h} hours`);
  const mins = (m) => (m >= 1440 ? `${Math.round(m / 1440)} day${m >= 2880 ? "s" : ""}` : m >= 120 ? `${Math.round(m / 60)} hours` : `${m} minutes`);
  const ORDER = { stop: "a stop order through the level, placed for you", market: "a market order at the close of the trigger candle", limit: "a limit order at the level" };
  function styleHtml(p) {
    const lines = [
      p.forming_min > 0 ? `Seen forming: the setup is on screen ${mins(p.forming_min)} or more before its order.` : "No forming time: the order is placed for you the moment the setup is there.",
      `Not too fast: at most ${Math.round(100 * p.fast_close.max_share)} percent of its trades close within ${mins(p.fast_close.within_min)}.`,
      `Its order: ${ORDER[p.order] || p.order}.`,
      `Its timeframes: ${p.tf.bias} for the bias, ${p.tf.setup} for the setup, ${p.tf.trigger} for the trigger.`,
      `A trade runs to its stop or its target. One still open after ${span(p.open_after_h)} is read apart, never closed by the clock.`,
      `Its bar asks ${p.trades_a_year} trades a year or more.`,
    ];
    return `<h3>${esc(said(p.name))}</h3><p>${esc(said(p.what))}</p><ul>${lines.map((l) => `<li>${esc(said(l))}</li>`).join("")}</ul>`;
  }
  let styleBook = null;
  async function paintStyles() {
    const box = $("helpStyles"); if (!box) return;
    if (!styleBook) { try { styleBook = await api("/api/styles"); } catch (e) { box.innerHTML = '<p class="k">The styles could not be read. Open this page again.</p>'; return; } }
    box.innerHTML = Object.values(styleBook.styles || {}).map(styleHtml).join("");
  }

  async function render(focus) {
    if (!shown) return;
    const now = partNow();
    for (const p of document.querySelectorAll("#helpBody [data-help-pane]")) p.hidden = now.setup ? p.dataset.helpPane !== "setup" : p.dataset.helpPane !== now.part;
    paintNav(now);
    if (now.setup) {
      const box = $("helpSetup");
      if (!fams) { box.innerHTML = '<div aria-busy="true">' + '<span class="skel-bar" style="width:80%;height:14px;margin:14px 0"></span>'.repeat(6) + "</div>"; await load(); if (!shown || partNow().setup !== now.setup) return; paintNav(now); }
      const f = fams.find((x) => slug(x.family) === now.setup);
      box.innerHTML = f ? setupHtml(f) : '<h2 tabindex="-1">Setup not found</h2><p class="k">No setup the detector runs has this name. Pick one on the left.</p>';
      setTitle(f ? said(f.family) : "Setup not found", "Help");
    } else {
      setTitle((PARTS.find(([p]) => p === now.part) || PARTS[0])[1], "Help");
      if (!fams) load().then(() => { if (shown) paintNav(partNow()); });
      if (now.part === "styles") paintStyles();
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
})(typeof window !== "undefined" ? window : globalThis);
