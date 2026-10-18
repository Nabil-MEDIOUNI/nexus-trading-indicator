// The Plan (D143, 10.10, docs/cockpit.md 0.11 G): the trader's page before the session. The day's three killzones in Berlin
// time, the R used today against the 1R day stop and the trades still open, the setups the detector sees now (forming, an order
// standing, running), the bias of every coin on the Daily, 4H and 1H as the Nexus table reads it (step 1 of the rules: Daily and
// 4H swing agree or no full size trade) with the previous day's and the previous 4H's high and low, and the Step by step
// checklist from the trading rules, read from the file so the page and the rules never drift. Warnings, never blocks.
// Address: /plan. The market part reads each coin's candles once and again every five minutes while the page is on screen.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); // D105
  const TFS = ["1d", "4h", "1h"], NAME = { "1d": "Daily", "4h": "4H", "1h": "1H" };
  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long" });
  const clock = (ms) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const Rs = (x) => (x == null ? "" : `${x > 0 ? "+" : ""}${Math.round(x * 100) / 100}R`);
  const said = (p) => (p == null || !Number.isFinite(p) ? "" : p >= 1000 ? p.toFixed(0) : p >= 10 ? p.toFixed(2) : p >= 1 ? p.toFixed(3) : p.toPrecision(4));
  // the coins watched (Settings), every coin when none is picked; engine/market.js holds the list
  const coins = () => { const all = typeof WATCHLIST !== "undefined" ? WATCHLIST : [], s = window.NexusAlerts && NexusAlerts.settings; return s && s.coins && s.coins.length ? all.filter((c) => s.coins.includes(c)) : all; };
  let timer = null, shown = false, market = {}; // market: coin -> { tf -> row }
  async function api(url) { const r = await fetch(url, { cache: "no-store" }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || j.message || r.statusText); return j; }

  // the three killzones, the Journal's cards (killzones.js), without its counts
  function killzones(now) {
    return `<div class="kz-cards plan-kz">${NexusKillzones.board(now).map((c) => {
      const s = c.status === "active" ? "Active, " + c.countdownText : c.countdownText[0].toUpperCase() + c.countdownText.slice(1);
      const f = c.status === "active" ? Math.min(1, Math.max(0, (now - c.start) / (c.end - c.start))) : c.status === "finished" ? 1 : 0;
      return `<article class="kz ${c.status}" aria-label="${esc(c.name)}"><h3>${esc(c.name)}</h3><p class="t">${c.startText} to ${c.endText}<span class="tz"> Berlin</span></p><p class="s">${esc(s)}</p><div class="bar" aria-hidden="true"><span style="width:${(f * 100).toFixed(1)}%"></span></div></article>`;
    }).join("")}</div>`;
  }
  // the day: R with a result today against the 1R day stop (engine/reports.js), the open trades of the Journal
  async function dayCard() {
    let ev = null, open = [];
    try { ev = NexusReports.evaluation(((await api("/api/reports/trades")).trades || []).filter((t) => t.source === "journal"), Date.now()); } catch (e) { /* no trades yet */ } // the Journal's trades: the account's
    try { open = ((await api("/api/journal")).entries || []).filter((e) => e.status !== "closed" && Number.isFinite(e.entry)); } catch (e) { /* the journal could not be read */ }
    const stop = ev && ev.dayStopped;
    return `<article class="plan-card${stop ? " warn" : ""}" aria-label="Your day"><h3>Your day</h3>
      <p class="big">${ev ? Rs(ev.todayR) || "0R" : "0R"}</p><p class="k">${ev ? (stop ? "The day stop is reached: the rules say no new trade today." : `${Math.round(ev.todayLeft * 100) / 100}R left before the 1R day stop.`) : "No trade with a result today."}</p>
      <p class="k">${open.length ? `${open.length} trade${open.length === 1 ? "" : "s"} open: ${open.map((e) => `${esc(e.coin || e.symbol || "")} ${/long|buy|^1$/i.test(String(e.dir == null ? e.side : e.dir)) ? "buy" : "sell"}`).join(", ")}. One trade per coin at a time.` : "No trade open."}</p>
      ${ev ? `<p class="k">The evaluation: ${Rs(ev.totalR)} of +${ev.pass}R, ${Rs(ev.aboveFloor).replace("+", "")} above the floor.</p>` : ""}
      <p class="lab-btns"><a class="btn sm" href="/journal">Journal</a><a class="btn sm" href="/journal/stats">Statistics</a></p></article>`;
  }
  // the setups the detector sees now (alerts.js polls them, the Review's Live list shows them)
  async function liveCard() {
    let list = [];
    try { list = ((await api("/api/lab/findings?live=1")).findings || []).filter((f) => f.live && f.live.state !== "closed" && (!window.NexusAlerts || NexusAlerts.watched(f))); } catch (e) { /* an older server */ }
    const word = { forming: "Forming", entry: "Entry", active: "Running" };
    const rows = list.sort((a, b) => (b.live.since || 0) - (a.live.since || 0)).slice(0, 12).map((f) => `<li><span class="pill sm ${f.live.state === "active" ? "run" : f.live.state === "entry" ? "win" : ""}">${word[f.live.state] || esc(f.live.state)}</span> <strong>${esc(f.coin)}</strong> ${f.side === 1 ? "buy" : "sell"}, ${esc(String(f.setup || "").replace(/ \(forming\)$/, ""))}, since ${clock(f.live.since)}</li>`).join("");
    return `<article class="plan-card" aria-label="Setups now"><h3>Setups now</h3>${rows ? `<ul class="set-list plan-live">${rows}</ul>` : '<p class="k">None forming or running. The detector looks every five minutes, on the close of each 5m candle.</p>'}<p class="lab-btns"><a class="btn sm" href="/setups/live">Found, Live</a><a class="btn sm" href="/setups">Playbook</a></p></article>`;
  }
  // one coin, one timeframe: the swing bias, the internal structure and the EMA as the Nexus table reads them (chart-view.js liveRow)
  async function row(coin, tf) {
    try {
      const { bars } = await CandleClient.recent(coin, tf);
      if (bars.length < 3) return { tf };
      const m = NexusConcepts.mapAt(NexusConcepts.events(bars, tf, ["swing", "internal"]), NexusConcepts.series(bars, tf), Infinity);
      const ms = CandleClient.TF_MS[tf], closed = bars.filter((b) => b.time + ms <= Date.now()), last = closed[closed.length - 1];
      return { tf, swing: m.swingBias, internal: m.internal, ema: m.ema, high: last && last.high, low: last && last.low, price: bars[bars.length - 1].close };
    } catch (e) { return { tf }; }
  }
  const word = (v) => (v === 1 ? "Up" : v === -1 ? "Down" : v === 0 ? "Flat" : "");
  const cell = (v) => `<td class="${v === 1 ? "up" : v === -1 ? "down" : ""}">${word(v) || '<span class="none">no read</span>'}</td>`;
  function marketTable() {
    const list = coins();
    const trs = list.map((coin) => {
      const r = market[coin] || {}, d = r["1d"] || {}, h4 = r["4h"] || {}, h1 = r["1h"] || {};
      const agree = d.swing && h4.swing ? (d.swing === h4.swing ? `<span class="pill sm ${d.swing === 1 ? "win" : "loss"}">Both ${word(d.swing).toLowerCase()}</span>` : '<span class="pill sm warn">Disagree</span>') : r.done ? '<span class="none">no read</span>' : '<span class="k">reading…</span>';
      return `<tr data-coin="${esc(coin)}"><th scope="row"><a class="lab-link" href="/trade#coin=${esc(coin)}">${esc(coin)}</a></th>${cell(d.swing)}${cell(h4.swing)}${cell(h1.swing)}${cell(h1.ema)}<td>${agree}</td><td class="num">${said(h1.price)}</td><td class="num">${d.high ? `${said(d.high)} / ${said(d.low)}` : ""}</td><td class="num">${h4.high ? `${said(h4.high)} / ${said(h4.low)}` : ""}</td></tr>`;
    }).join("");
    return `<table class="set-table plan-table"><thead><tr><th scope="col">Coin</th><th scope="col">Daily swing</th><th scope="col">4H swing</th><th scope="col">1H swing</th><th scope="col">1H EMA</th><th scope="col">Step 1</th><th scope="col">Price</th><th scope="col">Previous day H / L</th><th scope="col">Previous 4H H / L</th></tr></thead><tbody>${trs}</tbody></table>`;
  }
  async function readMarket() {
    const list = coins(), queue = [...list];
    const worker = async () => { while (queue.length && shown) { const coin = queue.shift(); market[coin] = market[coin] || {}; for (const tf of TFS) market[coin][tf] = await row(coin, tf); market[coin].done = true; const t = $("planMarket"); if (t) t.innerHTML = marketTable(); } };
    await Promise.all([worker(), worker(), worker()]);
  }
  async function render() {
    const el = $("planBody"); if (!el) return;
    const now = Date.now();
    el.innerHTML = `<h2>Plan</h2><p class="set-lead">${esc(berlin.format(new Date(now)))}, Berlin. The story first, then the killzone. Warnings, never blocks: you decide.</p>
      ${killzones(now)}
      <div class="plan-grid" id="planCards"><article class="plan-card"><h3>Your day</h3><p class="k">Reading…</p></article><article class="plan-card"><h3>Setups now</h3><p class="k">Reading…</p></article></div>
      <h3 class="plan-h">The market</h3><p class="k">The Nexus table's read of the candles now, the one still forming included. Step 1 of the rules: Daily and 4H swing agree, or no full size trade.</p>
      <div class="tbl-wrap" id="planMarket">${marketTable()}</div>
      <h3 class="plan-h">Step by step</h3><div class="md" id="planSteps"><p class="k">Reading the rules…</p></div>`;
    document.title = "Plan | Nexus Cockpit";
    const [day, live] = await Promise.all([dayCard(), liveCard()]);
    if ($("planCards")) $("planCards").innerHTML = day + live;
    api("/api/research/file?path=docs/trading-rules.md&section=Step by step").then((j) => { const s = $("planSteps"); if (s) s.innerHTML = NexusMarkdown.render(j.text.replace(/^###\s+Step by step\s*$/m, "")); }, () => { const s = $("planSteps"); if (s) s.innerHTML = '<p class="k">The rules could not be read. They are in docs/trading-rules.md.</p>'; });
    readMarket();
  }
  function show() { shown = true; render(); clearInterval(timer); timer = setInterval(render, 5 * 60000); }
  function hide() { shown = false; clearInterval(timer); timer = null; }
  document.addEventListener("nexus-live", () => { if (shown && $("planCards")) liveCard().then((html) => { const c = $("planCards"); if (c && c.children[1]) c.children[1].outerHTML = html; }); });
  root.PlanView = { show, hide };
})(window);
