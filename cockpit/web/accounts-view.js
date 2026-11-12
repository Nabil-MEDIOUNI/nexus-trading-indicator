// D179, the trader: "I want the account to automatically start over when it reaches floor or the target, and we shall have a new
// page for accounts history where we see the trades that has been taken for the account". The Accounts page (/accounts): the
// account running now (its tiles and its path from the floor to the target), then every account the book played, newest first,
// each row folding open to the trades it took. Read from /api/accounts (server/trader_book.py, the same book as Live's).
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", year: "numeric" });
  const dt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const pc = (x) => (x == null ? "" : `${x > 0 ? "+" : ""}${Math.round(x * 100) / 100}%`);
  const Rs = (x) => (x == null ? "" : `${x > 0 ? "+" : ""}${(+x).toFixed(2)}R`);
  const tone = (x) => (x > 0 ? "up" : x < 0 ? "down" : "");
  const ic = (id) => `<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const NIL = '<span class="nil" aria-label="none">-</span>';
  let data = null, open = new Set(), shown = false, timer = 0, failed = "";

  const days = (a) => ((a.end || Date.now()) - a.start) / 86400000;
  // The trading style (docs/styles/design.md): the top bar's switch (web/style-switch.js) picks one style or all. An account
  // holds every style, so its balance, its target and its floor are always the whole account's. With a style chosen the
  // trades, their counts and their results are of that style only. A trade with no style is a Session trade.
  const mine = (a) => NexusStyle.only(a.trades);
  const closed = (a) => mine(a).filter((t) => Number.isFinite(t.R));
  // each style's line: its trades, its R a trade, and the accounts it traded in that passed or touched the floor
  function byStyle(list, sty) {
    const rows = NexusStyle.accounts(list).filter((x) => !sty || x.key === sty);
    if (!rows.length) return "";
    const trs = rows.map((x) => `<tr data-style="${esc(x.key)}"><th scope="row">${esc(x.name)}</th><td class="num" data-l="Trades">${x.trades}</td><td class="num" data-l="Won">${x.closed ? `${Math.round((100 * x.won) / x.closed)}%` : NIL}</td><td class="num ${tone(x.avgR)}" data-l="R a trade">${x.closed ? Rs(x.avgR) : NIL}</td><td class="num ${tone(x.totalR)}" data-l="Total">${x.closed ? Rs(x.totalR) : NIL}</td><td class="num" data-l="Accounts">${x.accounts}</td><td class="num" data-l="Passed">${x.passed}</td><td class="num" data-l="Floor touched">${x.failed}</td></tr>`).join("");
    return `<section class="rp-card" id="acByStyle"><div class="rp-card-h"><h3>By style</h3><p class="k">${esc(sty ? `${NexusStyle.name(sty)} alone. Passed and Floor touched count the accounts it took a trade in.` : "Each style beside the others. Passed and Floor touched count the accounts a style took a trade in.")}</p></div><div class="ac-styles-wrap"><table class="rp-table ac-styles"><thead><tr><th scope="col">Style</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Won</th><th scope="col" class="num">R a trade</th><th scope="col" class="num">Total</th><th scope="col" class="num">Accounts</th><th scope="col" class="num">Passed</th><th scope="col" class="num">Floor touched</th></tr></thead><tbody>${trs}</tbody></table></div></section>`;
  }
  const RESULT = { passed: ["Passed", "pos"], failed: ["Floor touched", "neg"] };

  function tile(label, value, sub, cls) { return `<div class="rp-tile"><p class="rp-k">${label}</p><p class="rp-v ${cls || ""}">${value}</p>${sub ? `<p class="rp-sub">${sub}</p>` : ""}</div>`; }

  function paint() {
    const el = $("accountsBody"); if (!el || !shown) return;
    if (!data) {
      const sk = (w) => `<span class="skel-bar" style="width:${w}px"></span>`;
      el.innerHTML = `<div class="rp-head"><h2>Accounts</h2><span class="k">${failed ? esc(failed) : sk(180)}</span></div><div class="rp-tiles">${["Account", "To the target", "Above the floor", "Today", "Trades"].map((l) => tile(l, sk(70), sk(110))).join("")}</div><section class="rp-card"><div class="rp-card-h"><h3>The path</h3></div><div class="ac-chart" aria-busy="true"></div></section>`;
      return;
    }
    const st = data.state || {}, list = data.accounts || [], cur = list[0];
    const passed = list.filter((a) => a.result === "passed").length, failedN = list.filter((a) => a.result === "failed").length;
    const sty = NexusStyle.get(), styName = sty ? NexusStyle.name(sty) : "";
    const head = `<div class="rp-head"><h2>Accounts</h2><span class="k">${list.length} account${list.length === 1 ? "" : "s"}, ${passed} passed, ${failedN} touched the floor. A new account starts the minute one passes or touches the floor.${sty ? ` <b id="acStyle">${esc(`${styName} trades only. The balance, the target and the floor are the whole account's.`)}</b>` : ""}</span></div>`;
    if (!cur) { el.innerHTML = head + `<p class="rp-empty">No account yet.</p>`; return; }
    const c = closed(cur), won = c.filter((t) => t.R > 0).length, T = st.today || {};
    // the trader: today is the trades that STARTED today, wherever they close
    const curTrades = mine(cur), startedToday = curTrades.filter((t) => T.dayStart && t.orderAt >= T.dayStart), todayPct = startedToday.reduce((a, t) => a + (Number.isFinite(t.pnlPct) ? t.pnlPct : 0), 0);
    const tiles = `<div class="rp-tiles">`
      + tile(`Account ${cur.n}`, pc(cur.equityPct), `since ${esc(day.format(new Date(cur.start)))}, ${Math.max(0, Math.floor(days(cur)))} days`, tone(cur.equityPct))
      + tile("To the target", `${Math.round((st.targetPct - cur.equityPct) * 100) / 100}%`, `target +${st.targetPct}%`)
      + tile("Above the floor", `${Math.round((cur.equityPct - st.floorPct) * 100) / 100}%`, `floor ${st.floorPct}%`, cur.equityPct - st.floorPct < 2 ? "down" : "")
      + tile("Today", T.stopped ? "Stopped" : pc(todayPct), T.stopped ? "your day limit is reached" : `${startedToday.length} entered today, ${Math.round((T.lostPct || 0) * 100) / 100}% lost of your ${T.budgetPct}% limit`, T.stopped ? "down" : tone(todayPct))
      + tile(sty ? esc(`${styName} trades`) : "Trades", `${c.length}`, c.length ? `${won} won, ${c.length - won} lost${curTrades.length > c.length ? ", 1 open" : ""}` : curTrades.length ? "1 open" : "none yet")
      + `</div>`;
    const chart = `<section class="rp-card ac-card"><div class="rp-card-h"><h3>Account ${cur.n}: the path</h3><p class="k">The balance after each trade closed, between the floor and the target.</p></div><div class="ac-chart" id="acChart"></div></section>`;
    const rows = list.map((a) => {
      const k = String(a.n), isOpen = open.has(k), own = mine(a), cl = closed(a), w = cl.filter((t) => t.R > 0).length, res = RESULT[a.result];
      const row = `<tr class="ac-row" data-acc="${k}" tabindex="0" aria-expanded="${isOpen}"><td><span class="ac-name"><span class="ac-fold">${ic("i-down")}</span>Account ${a.n}</span></td><td class="mono" data-l="Started">${esc(day.format(new Date(a.start)))}</td><td class="mono hide-narrow" data-l="Ended">${a.end ? esc(day.format(new Date(a.end))) : NIL}</td><td class="num hide-narrow" data-l="Days">${Math.max(0, Math.round(days(a) * 10) / 10)}</td><td>${res ? `<span class="pill sm ${res[1]}">${res[0]}</span>` : `<span class="pill sm">Running</span>`}</td><td class="num" data-l="Trades">${own.length}</td><td class="num hide-narrow" data-l="Won">${cl.length ? `${Math.round((100 * w) / cl.length)}%` : NIL}</td><td class="num ${tone(a.equityPct)}" data-l="Balance">${pc(a.equityPct)}</td><td class="num hide-narrow" data-l="Highest">${pc(a.peakPct)}</td><td class="num hide-narrow" data-l="Lowest">${pc(a.lowPct)}</td></tr>`;
      if (!isOpen) return row;
      // the trades in their own small table under the account's row: their own columns, fixed, so every row lines up
      const held = (t) => { const ms = (t.exitAt || Date.now()) - t.orderAt, m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24); return `${d ? `${d}d ${h % 24}h` : h ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`}${t.exitAt ? "" : " so far"}`; };
      const trs = own.slice().reverse().map((t) => {
        const href = (Number.isFinite(t.R) ? "/forward/trade/" : "/live/trade/") + encodeURIComponent(t.id);
        // the trader, 2026-10-24: "the rows should be fully clickable, remove the link style on the coins names": the row opens the trade
        return `<tr class="ac-trade" data-href="${href}" tabindex="0" aria-label="${esc(`Open ${t.coin} ${t.side === 1 ? "long" : "short"}`)}"><td><span class="ac-mkt"><b>${esc(t.coin)}</b><span class="k">${esc(t.tf || "")}</span></span></td><td><span class="side ${t.side === 1 ? "buy" : "sell"}">${ic(t.side === 1 ? "i-arr-up" : "i-arr-down")}${t.side === 1 ? "Long" : "Short"}</span></td><td class="ac-fam hide-narrow" data-l="Setup">${esc(t.family || "")}</td><td class="mono" data-l="Entered">${esc(dt.format(new Date(t.orderAt)))}</td><td class="mono hide-narrow" data-l="Closed">${t.exitAt ? esc(dt.format(new Date(t.exitAt))) : '<span class="pill sm">Open</span>'}</td><td class="num" data-l="Held">${esc(held(t))}</td><td class="num ${tone(t.R)}">${Number.isFinite(t.R) ? Rs(t.R) : NIL}</td><td class="num ${tone(t.pnlPct)}">${Number.isFinite(t.pnlPct) ? pc(t.pnlPct) : NIL}</td></tr>`;
      }).join("") || `<tr class="ac-none"><td colspan="8" class="k">${esc(sty && a.trades.length ? `No ${styName} trade in this account.` : "No trade taken in this account yet.")}</td></tr>`;
      const inner = `<tr class="ac-in"><td colspan="10"><table class="rp-table ac-trades"><colgroup><col class="c-mkt"><col class="c-side"><col class="c-fam"><col class="c-at"><col class="c-at hide-narrow"><col class="c-held"><col class="c-r"><col class="c-r"></colgroup><thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col" class="hide-narrow">Setup</th><th scope="col">Entered</th><th scope="col" class="hide-narrow">Closed</th><th scope="col" class="num">Held</th><th scope="col" class="num">Result</th><th scope="col" class="num">Account</th></tr></thead><tbody>${trs}</tbody></table></td></tr>`;
      return row + inner;
    }).join("");
    const table = `<section class="rp-card"><div class="rp-card-h"><h3>Every account</h3><p class="k">Newest first. Open one to see the trades it took, each at the risk your book gave it.</p></div><div class="tbl-wrap"><table class="rp-table ac-table"><thead><tr><th scope="col">Account</th><th scope="col">Started</th><th scope="col" class="hide-narrow">Ended</th><th scope="col" class="num hide-narrow">Days</th><th scope="col">Result</th><th scope="col" class="num">Trades</th><th scope="col" class="num hide-narrow">Won</th><th scope="col" class="num">Balance</th><th scope="col" class="num hide-narrow">Highest</th><th scope="col" class="num hide-narrow">Lowest</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
    el.innerHTML = head + tiles + chart + byStyle(list, sty) + table;
    if (window.NexusAccountChart) NexusAccountChart.draw($("acChart"), { start: cur.start, now: Date.now(), points: c.map((t) => [t.exitAt, t.pnlPct]), floorPct: st.floorPct, targetPct: st.targetPct, height: 200 });
  }
  async function load() {
    try {
      const r = await fetch("/api/accounts", { cache: "no-store" });
      if (!r.ok) throw new Error(`the server answered ${r.status}`);
      data = await r.json(); failed = "";
      if (!open.size && data.accounts && data.accounts[0]) open.add(String(data.accounts[0].n)); // the running account open
    } catch (e) { failed = `Could not load the accounts: ${e.message}. Trying again in 30 seconds.`; } // the last data stays
    paint();
  }
  // a trade's row opens its page in place (main.js reads the address on popstate)
  const openTrade = (tr) => { history.pushState({ nx: 1 }, "", tr.dataset.href); dispatchEvent(new PopStateEvent("popstate", { state: { nx: 1 } })); };
  document.addEventListener("click", (e) => {
    const trade = e.target.closest && e.target.closest("#accountsBody tr.ac-trade[data-href]"); if (trade) { openTrade(trade); return; }
    const tr = e.target.closest && e.target.closest("#accountsBody tr.ac-row"); if (!tr) return; // the whole row folds (the trader's rule)
    const k = tr.dataset.acc; if (open.has(k)) open.delete(k); else open.add(k);
    paint(); const b = document.querySelector(`#accountsBody tr.ac-row[data-acc="${k}"]`); if (b) b.focus();
  });
  document.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#accountsBody tr.ac-row, #accountsBody tr.ac-trade")) { e.preventDefault(); e.target.click(); } });
  addEventListener("resize", () => { if (shown && data) paint(); });
  addEventListener(NexusStyle.EVENT, () => { if (shown) paint(); });
  document.addEventListener("nexus-fresh", () => { data = null; open.clear(); if (shown) load(); });
  function show() { shown = true; paint(); load(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(); }, 30000); }
  function hide() { shown = false; clearInterval(timer); }
  root.AccountsView = { show, hide, load };
})(window);
