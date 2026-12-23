// the trader: "I want the account to automatically start over when it reaches floor or the target, and we shall have a new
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
  // the page's empty states, each written once (ui-kit.js emptyState draws them)
  const EMPTY = {
    failed: { icon: "alert", title: "The accounts did not load", text: "The server gave no answer. The page asks again every 30 seconds.", action: { label: "Try again", attr: "data-accounts-retry" } },
    none: { icon: "wallet", title: "No account yet", text: "The account the detector's trades play against shows here." },
    trades: { icon: "list", title: "No trade in this account yet", text: "Each trade the detector enters plays in the running account and shows here." },
  };
  let data = null, open = new Set(), shown = false, timer = 0, failed = "", first = true;

  const days = (a) => ((a.end || Date.now()) - a.start) / 86400000;
  const mine = (a) => a.trades || [];
  const closed = (a) => mine(a).filter((t) => Number.isFinite(t.R));
  // how an account ended: at the target, at the floor, or on a day that lost the firm's daily loss limit
  // each style label's line (engine/holding-style.js: how long a trade was held): its closed trades, its R a trade, and
  // the accounts it has a trade in that passed or failed. An account holds every style
  function byStyle(list) {
    const rows = NexusHoldingStyle.accounts(list);
    if (!rows.length) return "";
    const trs = rows.map((x) => `<tr data-style="${esc(x.key)}"><th scope="row">${esc(x.name)}</th><td class="num" data-l="Trades">${x.trades}</td><td class="num" data-l="Won">${Math.round((100 * x.won) / x.trades)}%</td><td class="num ${tone(x.avgR)}" data-l="R a trade">${Rs(x.avgR)}</td><td class="num ${tone(x.totalR)}" data-l="Total">${Rs(x.totalR)}</td><td class="num" data-l="Accounts">${x.accounts}</td><td class="num" data-l="Passed">${x.passed}</td><td class="num" data-l="Failed">${x.failed}</td></tr>`).join("");
    return `<section class="rp-card" id="acByStyle"><div class="rp-card-h"><h3>By style</h3><p class="k">Closed trades by how long they were held. Passed and Failed count the accounts a style has a trade in.</p></div><div class="ac-styles-wrap"><table class="rp-table ac-styles"><thead><tr><th scope="col">Style</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Won</th><th scope="col" class="num">R a trade</th><th scope="col" class="num">Total</th><th scope="col" class="num">Accounts</th><th scope="col" class="num">Passed</th><th scope="col" class="num">Failed</th></tr></thead><tbody>${trs}</tbody></table></div></section>`;
  }
  const RESULT = { passed: ["Passed", "pos"], failed: ["Floor touched", "neg"], dayLoss: ["Daily loss limit", "neg"] };
  const resultOf = (a) => RESULT[a.endedBy === "dayLoss" ? "dayLoss" : a.result];
  // one account: its number. Several at once: slot and number ("2.1", the second slot's first account)
  const several = () => !!(data && data.state && data.state.slots > 1);
  const nameOf = (a) => (several() && a.id ? String(a.id) : String(a.n));
  const keyOf = nameOf;

  function tile(label, value, sub, cls) { return `<div class="rp-tile"><p class="rp-k">${label}</p><p class="rp-v ${cls || ""}">${value}</p>${sub ? `<p class="rp-sub">${sub}</p>` : ""}</div>`; }

  function paint() {
    const el = $("accountsBody"); if (!el || !shown) return;
    if (!data && failed) { el.innerHTML = `<div class="rp-head"><h2>Accounts</h2></div>${emptyState(EMPTY.failed)}`; return; }
    if (!data) {
      const sk = (w) => `<span class="skel-bar" style="width:${w}px"></span>`;
      el.innerHTML = `<div class="rp-head"><h2>Accounts</h2><span class="k">${failed ? esc(failed) : sk(180)}</span></div><div class="rp-tiles">${["Account", "To the target", "Above the floor", "Today", "Trades"].map((l) => tile(l, sk(70), sk(110))).join("")}</div><section class="rp-card"><div class="rp-card-h"><h3>The path</h3></div><div class="ac-chart" aria-busy="true"></div></section>`;
      return;
    }
    const st = data.state || {}, list = data.accounts || [], cur = list[0];
    if ((st.slots || 1) > 1) { el.innerHTML = many(st, list); return; }
    const passed = list.filter((a) => a.result === "passed").length, dayN = list.filter((a) => a.endedBy === "dayLoss").length, failedN = list.filter((a) => a.result === "failed").length - dayN;
    const head = `<div class="rp-head"><h2>Accounts</h2><span class="k">${list.length} account${list.length === 1 ? "" : "s"}, ${passed} passed, ${failedN} touched the floor, ${dayN} lost the daily limit. A new account starts the minute one ends.</span></div>`;
    if (!cur) { el.innerHTML = head + emptyState(EMPTY.none); return; }
    const c = closed(cur), won = c.filter((t) => t.R > 0).length, T = st.today || {};
    // the trader: today is the trades that STARTED today, wherever they close
    const curTrades = mine(cur), startedToday = curTrades.filter((t) => T.dayStart && t.orderAt >= T.dayStart), todayPct = startedToday.reduce((a, t) => a + (Number.isFinite(t.pnlPct) ? t.pnlPct : 0), 0);
    const tiles = `<div class="rp-tiles">`
      + tile(`Account ${cur.n}`, pc(cur.equityPct), `since ${esc(day.format(new Date(cur.start)))}, ${Math.max(0, Math.floor(days(cur)))} days`, tone(cur.equityPct))
      + tile("To the target", `${Math.round((st.targetPct - cur.equityPct) * 100) / 100}%`, `target +${st.targetPct}%`)
      + tile("Above the floor", `${Math.round((cur.equityPct - st.floorPct) * 100) / 100}%`, `floor ${st.floorPct}%`, cur.equityPct - st.floorPct < 2 ? "down" : "")
      + tile("Today", pc(todayPct), `${startedToday.length} entered today, daily loss limit ${st.dayLossPct}%`, tone(todayPct))
      + tile("Trades", `${c.length}`, c.length ? `${won} won, ${c.length - won} lost${curTrades.length > c.length ? ", 1 open" : ""}` : curTrades.length ? "1 open" : "none yet")
      + `</div>`;
    const chart = `<section class="rp-card ac-card"><div class="rp-card-h"><h3>Account ${cur.n}: the path</h3><p class="k">The balance after each trade closed, between the floor and the target.</p></div><div class="ac-chart" id="acChart"></div></section>`;
    const rows = list.map(accountRow).join("");
    const table = `<section class="rp-card"><div class="rp-card-h"><h3>Every account</h3><p class="k">Newest first. Open one to see the trades it took, each at the risk it took.</p></div><div class="tbl-wrap"><table class="rp-table ac-table"><thead><tr><th scope="col">Account</th><th scope="col">Started</th><th scope="col" class="hide-narrow">Ended</th><th scope="col" class="num hide-narrow">Days</th><th scope="col">Result</th><th scope="col" class="num">Trades</th><th scope="col" class="num hide-narrow">Won</th><th scope="col" class="num">Balance</th><th scope="col" class="num hide-narrow">Highest</th><th scope="col" class="num hide-narrow">Lowest</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
    el.innerHTML = head + tiles + chart + byStyle(list) + table;
    if (window.NexusAccountChart) NexusAccountChart.draw($("acChart"), { start: cur.start, now: Date.now(), points: c.map((t) => [t.exitAt, t.pnlPct]), floorPct: st.floorPct, targetPct: st.targetPct, height: 200 });
  }
  function accountRow(a) {
    const k = keyOf(a), isOpen = open.has(k), own = mine(a), cl = closed(a), w = cl.filter((t) => t.R > 0).length, res = resultOf(a);
    const row = `<tr class="ac-row" data-acc="${k}"><td><button type="button" class="ac-name" aria-expanded="${isOpen}"><span class="ac-fold">${ic("i-down")}</span>Account ${esc(nameOf(a))}</button></td><td class="mono" data-l="Started">${esc(day.format(new Date(a.start)))}</td><td class="mono hide-narrow" data-l="Ended">${a.end ? esc(day.format(new Date(a.end))) : NIL}</td><td class="num hide-narrow" data-l="Days">${Math.max(0, Math.round(days(a) * 10) / 10)}</td><td>${res ? `<span class="pill sm ${res[1]}">${res[0]}</span>` : `<span class="pill sm">Running</span>`}</td><td class="num" data-l="Trades">${own.length}</td><td class="num hide-narrow" data-l="Won">${cl.length ? `${Math.round((100 * w) / cl.length)}%` : NIL}</td><td class="num ${tone(a.equityPct)}" data-l="Balance">${pc(a.equityPct)}</td><td class="num hide-narrow" data-l="Highest">${pc(a.peakPct)}</td><td class="num hide-narrow" data-l="Lowest">${pc(a.lowPct)}</td></tr>`;
    if (!isOpen) return row;
    // the trades in their own small table under the account's row: their own columns, fixed, so every row lines up
    const held = (t) => { const ms = (t.exitAt || Date.now()) - t.orderAt, m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24); return `${d ? `${d}d ${h % 24}h` : h ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`}${t.exitAt ? "" : " so far"}`; };
    const trs = own.slice().reverse().map((t) => {
      const href = (Number.isFinite(t.R) ? "/forward/trade/" : "/live/trade/") + encodeURIComponent(t.id);
      // the trader, 2026-10-24: "the rows should be fully clickable, remove the link style on the coins names": the row opens the trade
      return `<tr class="ac-trade" data-href="${href}" tabindex="0" aria-label="${esc(`Open ${t.coin} ${t.side === 1 ? "long" : "short"}`)}"><td><span class="ac-mkt"><b>${esc(t.coin)}</b><span class="k">${esc(t.tf || "")}</span></span></td><td><span class="side ${t.side === 1 ? "buy" : "sell"}">${ic(t.side === 1 ? "i-arr-up" : "i-arr-down")}${t.side === 1 ? "Long" : "Short"}</span></td><td class="ac-fam hide-narrow" data-l="Setup">${esc(t.family || "")}${Number.isFinite(t.R) && NexusHoldingStyle.of(t.orderAt, t.exitAt) ? ` <span class="k ac-sty">${esc(NexusHoldingStyle.name(NexusHoldingStyle.of(t.orderAt, t.exitAt)))}</span>` : ""}</td><td class="mono" data-l="Entered">${esc(dt.format(new Date(t.orderAt)))}</td><td class="mono hide-narrow" data-l="Closed">${t.exitAt ? esc(dt.format(new Date(t.exitAt))) : '<span class="pill sm">Open</span>'}</td><td class="num" data-l="Held">${esc(held(t))}</td><td class="num ${tone(t.R)}">${Number.isFinite(t.R) ? Rs(t.R) : NIL}</td><td class="num ${tone(t.pnlPct)}">${Number.isFinite(t.pnlPct) ? pc(t.pnlPct) : NIL}</td></tr>`;
    }).join("");
    if (!trs) return row + `<tr class="ac-in"><td colspan="10">${emptyState(EMPTY.trades)}</td></tr>`;
    const inner = `<tr class="ac-in"><td colspan="10"><table class="rp-table ac-trades"><colgroup><col class="c-mkt"><col class="c-side"><col class="c-fam"><col class="c-at"><col class="c-at hide-narrow"><col class="c-held"><col class="c-r"><col class="c-r"></colgroup><thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col" class="hide-narrow">Setup</th><th scope="col">Entered</th><th scope="col" class="hide-narrow">Closed</th><th scope="col" class="num">Held</th><th scope="col" class="num">Result</th><th scope="col" class="num">Account</th></tr></thead><tbody>${trs}</tbody></table></td></tr>`;
    return row + inner;
  }
  // several accounts at once (his rule 13, Settings: Accounts at once): one card a slot with the account it runs now, the
  // trades parked because every account had a trade open, then every account grouped by its slot
  const PHASE = { evaluation: "Evaluation", funded: "Funded" };
  function many(st, list) {
    const byId = new Map(list.flatMap((a) => mine(a).map((t) => [t.id, t])));
    const lanes = st.lanes || [], parked = st.parked || [];
    const passed = list.filter((a) => a.result === "passed").length, dayN = list.filter((a) => a.endedBy === "dayLoss").length, failedN = list.filter((a) => a.result === "failed").length - dayN;
    const head = `<div class="rp-head"><h2>Accounts</h2><span class="k">${lanes.length} accounts at once, ${list.length} played, ${passed} passed, ${failedN} touched the floor, ${dayN} lost the daily limit. A new trade goes to the free account that waited longest.</span></div>`;
    const tradeOf = (id) => { const t = byId.get(id); return t ? `<b>${esc(t.coin)}</b> ${t.side === 1 ? "long" : "short"}` : "1 open"; };
    const cards = lanes.map((l) => {
      const T = l.today || {}, open = (l.openIds || []).map(tradeOf).join(", ");
      const rows = [["Today", pc(T.resultPct || 0), tone(T.resultPct)], ["Risk a trade", `${l.riskPct}%`, ""], ["Open trade", open || "none", ""], ["Since", esc(day.format(new Date(l.start))), ""]];
      return `<div class="rp-tile ac-lane" data-slot="${l.slot}"><p class="rp-k"><span>Account ${esc(l.accountId)}</span><span class="pill sm${l.phase === "funded" ? " pos" : ""}">${PHASE[l.phase] || esc(l.phase)}</span></p><p class="rp-v ${tone(l.equityPct)}">${pc(l.equityPct) || "0%"}</p><dl class="dash-kv">${rows.map(([k, v, c]) => `<div><dt>${k}</dt><dd class="${c}">${v}</dd></div>`).join("")}</dl></div>`;
    }).join("");
    const now = `<section class="rp-card" id="acLanes"><div class="rp-card-h"><h3>Your accounts now</h3><p class="k">${esc(`Each on its own balance and its own firm's day: target +${st.targetPct}%, floor ${st.floorPct}%, daily loss limit ${st.dayLossPct}%.`)}</p></div><div class="rp-tiles ac-lanes">${cards}</div></section>`;
    const pk = parked.length
      ? `<section class="rp-card" id="acParked"><div class="rp-card-h"><h3>Parked</h3><p class="k">Trades no account could take. An account that passes takes the ones still waiting for their price.</p></div><div class="tbl-wrap"><table class="rp-table ac-parked"><thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col">Entered</th><th scope="col">Why</th></tr></thead><tbody>${parked.map((p) => `<tr data-id="${esc(p.id)}"><td><span class="ac-mkt"><b>${esc(p.coin || "")}</b><span class="k">${esc(p.tf || "")}</span></span></td><td>${p.side ? `<span class="side ${p.side === 1 ? "buy" : "sell"}">${ic(p.side === 1 ? "i-arr-up" : "i-arr-down")}${p.side === 1 ? "Long" : "Short"}</span>` : NIL}</td><td class="mono">${p.orderAt ? esc(dt.format(new Date(p.orderAt))) : NIL}</td><td class="ac-why">${esc(p.whyText || "")}</td></tr>`).join("")}</tbody></table></div></section>`
      : "";
    const slots = [...new Set(list.map((a) => a.slot || 1))].sort((x, y) => x - y);
    const rows = slots.map((k) => {
      const mineK = list.filter((a) => (a.slot || 1) === k);
      return `<tr class="ac-slot"><th scope="rowgroup" colspan="10">Slot ${k}<span class="k">${mineK.length} account${mineK.length === 1 ? "" : "s"}</span></th></tr>` + mineK.map(accountRow).join("");
    }).join("");
    const table = `<section class="rp-card"><div class="rp-card-h"><h3>Every account</h3><p class="k">By slot, newest first. Open one to see the trades it took, each at the risk it took.</p></div><div class="tbl-wrap"><table class="rp-table ac-table"><thead><tr><th scope="col">Account</th><th scope="col">Started</th><th scope="col" class="hide-narrow">Ended</th><th scope="col" class="num hide-narrow">Days</th><th scope="col">Result</th><th scope="col" class="num">Trades</th><th scope="col" class="num hide-narrow">Won</th><th scope="col" class="num">Balance</th><th scope="col" class="num hide-narrow">Highest</th><th scope="col" class="num hide-narrow">Lowest</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
    return head + now + pk + byStyle(list) + table;
  }
  async function load() {
    try {
      const r = await fetch("/api/accounts", { cache: "no-store" });
      if (!r.ok) throw new Error(`the server answered ${r.status}`);
      data = await r.json(); failed = "";
      // the running account opens on the first answer only: a later answer never opens a row he folded (2026-12-08)
      if (first && data.accounts && data.accounts[0]) { first = false; if (!open.size) open.add(keyOf(data.accounts[0])); }
    } catch (e) { failed = `Could not load the accounts: ${e.message}. Trying again in 30 seconds.`; } // the last data stays
    paint();
  }
  // a trade's row opens its page in place (main.js reads the address on popstate)
  const openTrade = (tr) => { history.pushState({ nx: 1 }, "", tr.dataset.href); dispatchEvent(new PopStateEvent("popstate", { state: { nx: 1 } })); };
  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest("[data-accounts-retry]")) { load(); return; }
    const trade = e.target.closest && e.target.closest("#accountsBody tr.ac-trade[data-href]"); if (trade) { openTrade(trade); return; }
    const tr = e.target.closest && e.target.closest("#accountsBody tr.ac-row"); if (!tr) return; // the whole row folds (the trader's rule)
    const k = tr.dataset.acc; if (open.has(k)) open.delete(k); else open.add(k);
    paint(); const b = document.querySelector(`#accountsBody tr.ac-row[data-acc="${k}"] .ac-name`); if (b) b.focus();
  });
  document.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#accountsBody tr.ac-trade")) { e.preventDefault(); e.target.click(); } });
  addEventListener("resize", () => { if (shown && data) paint(); });
  document.addEventListener("nexus-fresh", () => { data = null; open.clear(); first = true; if (shown) load(); });
  function show() { shown = true; paint(); load(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(); }, 30000); }
  function hide() { shown = false; clearInterval(timer); }
  root.AccountsView = { show, hide, load };
})(window);
