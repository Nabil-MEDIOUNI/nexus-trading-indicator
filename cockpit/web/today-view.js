// Live (D153, D154, the home page at /; the code keeps its first name, TodayView): the old Journal's killzone cards on top,
// under them every trade of the detector that is still open, whatever day it started, from the setups the program knows. The
// trades are grouped by their setup family, the families ranked by their record (/api/edge/families, the forward test first,
// the backtest for the rest). Each row: the market, the side, the window, since when, the position, the live price, the open
// result in R, where price sits between the stop and the target, and its step with an icon: Forming (the level was taken, the
// turn has not closed, no position yet), Waiting for entry (the setup confirmed, the entry order waits for price), In trade. A closed trade leaves for Forward.
// One switch filters by step, one menu by coin. A row opens the trade's review at /live/trade/<id>.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const dayHhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit" });
  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
  const KZ = { London: "London", NYAM: "NY AM", NYPM: "NY PM", Out1: "After London", Out2: "NY midday", Out3: "After NY PM", Asia: "Asia" };
  const SESS = { London: "London", NYAM: "NY AM", NYPM: "NY PM" };
  // the steps: the class, the word, the order (the furthest first in a group), the icon
  const STEP = { forming: ["forming", "Forming", 1, "i-hourglass"], entry: ["order", "Waiting for entry", 2, "i-clock"], active: ["intrade", "In trade", 3, "i-pulse"] };
  const TIP = { forming: "The level was taken. The turn has not closed yet, so there is no position.", order: "The setup confirmed. The entry order waits for price to reach it.", intrade: "Price filled the entry. The trade runs to its stop or its target." };
  let loaded = false;
  const px = (p) => (Number.isFinite(p) ? String(+(+p).toPrecision(6)) : "");
  const R = (x) => (x > 0 ? "+" : "") + x.toFixed(2) + "R";
  const pct = (x) => (x == null ? "" : Math.round(100 * x) + "%");
  const ic = (id) => `<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const family = (s) => String(s || "").replace(/ \(forming\)$/, "").split(", ")[0];
  // D158, the trader: "I closed my laptop and when I reopened it it shows trades that already closed as still in trade ... no stale
  // information": the server says when its detector last ran and whether it is catching up (after a wake or a start); the page
  // shows Catching up only when the server says so (it was shut down or the computer slept): the page's own clock decides nothing
  // (the trader: "now every time I get out of the page it runs": a background tab's timers run once a minute), leaving the page
  // and coming back only asks again at once.
  let status = null, again = 0;
  const catching = () => !!(status && status.detector && status.catchingUp);
  let rows = [], done = [], fams = new Map(), timer = 0, shown = false, feed = null, watchSig = "", step = "", coin = "";
  const prices = new Map(), closed = new Set(); // the groups the trader folded, kept while the page is open

  const stepOf = (f) => STEP[f.live && f.live.state] || STEP.forming;
  const sinceOf = (f) => (f.live && f.live.since) || f.orderAt;
  const isOpen = (f) => f.source === "live" && !(f.result && Number.isFinite(f.result.R)) && f.live && f.live.state !== "closed";
  // one trade, several variants of a family: shown once (they see the same entry)
  function dedupe(list) {
    const by = new Map();
    for (const f of list) { const k = f.entry ? `${family(f.setup)}|${f.coin}|${f.side}|${f.orderAt}|${f.entry}` : `${family(f.setup)}|${f.coin}|${f.side}|${f.kz}|${f.touchAt || f.orderAt}`; if (!by.has(k)) by.set(k, f); }
    return [...by.values()];
  }
  async function load() {
    try {
      const [a, b] = await Promise.all([
        fetch("/api/lab/findings?live=1&brief=1", { cache: "no-store" }).then((r) => r.json()),
        fams.size ? null : fetch("/api/edge/families", { cache: "no-store" }).then((r) => r.json()).catch(() => null),
      ]);
      if (b && b.families) fams = new Map(b.families.map((x) => [x.family, x]));
      status = a.status || null;
      // D154: only the setups the program knows (a family with a record); a row the detector could not name stays out
      // D157: a retired setup's forming rows leave Live (a trade it already entered runs on to its end)
      const retired = (root.NexusAlerts && NexusAlerts.settings && NexusAlerts.settings.retired) || [];
      const known = (f) => !fams.size || fams.has(family(f.setup));
      // D157, the trader: "they're supposed to be forming but I see No trade, then why show them": a setup that ended without a
      // trade (its window over, or its turn closed without its conditions) leaves Live
      rows = dedupe((a.findings || []).filter((f) => isOpen(f) && f.live.state !== "expired")).filter((f) => known(f) && !(retired.includes(family(f.setup)) && !(f.entry > 0)));
      // the trades that ended, for the cards ("if trades of that session closed, say so")
      done = dedupe((a.findings || []).filter((f) => f.source === "live" && f.entry > 0 && f.result && Number.isFinite(f.result.R))).filter(known);
      loaded = true;
    } catch (e) { /* the last list stays */ }
    watch();
    paint();
    clearTimeout(again);
    if (shown && catching()) again = setTimeout(load, 5000); // every 5 seconds until the catch up is done
  }
  // the live price of every coin with a position (Kraken's socket, as the Journal and the alerts use it)
  function watch() {
    const coins = [...new Set(rows.filter((f) => f.entry > 0 || planOf(f)).map((f) => f.coin))].sort(), sig = shown ? coins.join(",") : "";
    if (sig === watchSig) return;
    watchSig = sig;
    if (!feed && typeof KrakenFeed !== "undefined") feed = KrakenFeed.create({ onPrice(c, price) { prices.set(c, price); paintPrices(c); }, onState() {} });
    if (feed) feed.setWatch(shown ? coins : []);
  }
  function openOf(f) {
    const p = prices.get(f.coin);
    if (!(f.entry > 0) || !Number.isFinite(p) || typeof NexusTradeState === "undefined") return null;
    return NexusTradeState.openPnl({ dir: f.side, entry: f.entry, stop: f.stop, target: f.target, gross: true }, p); // R only (D52)
  }
  // D157, the trader: "many columns are empty, put a small dash there": an empty cell says so with a quiet hyphen
  const NIL = '<span class="nil" aria-label="none">-</span>';
  const planOf = (f) => (!(f.entry > 0) && f.live && f.live.state === "forming" && f.plan && f.plan.entry > 0 ? f.plan : null);
  const liveCells = (f) => {
    const v = openOf(f), inTrade = f.live && f.live.state === "active", p = prices.get(f.coin);
    return [
      Number.isFinite(p) && (f.entry > 0 || planOf(f)) ? px(p) : NIL,
      v && inTrade ? `<span class="${v.r > 0 ? "pos" : v.r < 0 ? "neg" : ""}">${R(v.r)}</span>` : NIL,
      v && typeof gaugeHtml === "function" ? gaugeHtml(v) : NIL,
    ];
  };
  // D157: a trade in play is tinted by where it stands: light green above its entry, light red under it
  // the trader: "even if it's minus 0.01R it should be red ... below zero red, above zero green" (no dead band around the entry)
  const toneOf = (f) => { const v = openOf(f); return v && f.live && f.live.state === "active" && v.r !== 0 ? (v.r > 0 ? "up" : "down") : ""; };
  // the position's prices: the trade's own, a forming one's plan in grey (the position if the turn closed now), else a hyphen
  const posCell = (f, k) => { const pl = planOf(f); return f[k] > 0 ? px(f[k]) : pl && pl[k] > 0 ? `<span class="planned" data-tip="Planned: the position if the turn closed now">${px(pl[k])}</span>` : NIL; };
  function paintPrices(c) {
    if (!shown) return;
    for (const tr of document.querySelectorAll(`#dayTable tr[data-coin="${c}"]`)) {
      const f = rows.find((x) => x.id === tr.dataset.id); if (!f) continue;
      const [p, r, g] = liveCells(f), cells = tr.querySelectorAll("td.live");
      if (cells.length === 3) { cells[0].innerHTML = p; cells[1].innerHTML = r; cells[2].innerHTML = g; }
      tr.classList.toggle("up", toneOf(f) === "up"); tr.classList.toggle("down", toneOf(f) === "down");
    }
  }
  function paintBar() {
    const n = (k) => rows.filter((f) => (!coin || f.coin === coin) && (!k || stepOf(f)[0] === k)).length;
    // D154: the program's setups enter at the confirmation's close (a market entry), so a trade goes from Forming to In trade; the
    // step between (an entry at a price that must come back first) shows only while a trade is in it
    $("dayFilter").innerHTML = [["", "All"], ["forming", "Forming"], ["order", "Waiting for entry"], ["intrade", "In trade"]].filter(([k]) => k !== "order" || n(k) || step === k).map(([k, w]) => `<button type="button" data-step="${k}" aria-pressed="${step === k}"${TIP[k] ? ` data-tip="${TIP[k]}"` : ""}>${w} <span class="n">${n(k)}</span></button>`).join("");
    const coins = [...new Set(rows.map((f) => f.coin))].sort(), sel = $("dayCoin");
    if (coin && !coins.includes(coin)) coin = "";
    sel.innerHTML = `<option value="">All coins</option>` + coins.map((c) => `<option${c === coin ? " selected" : ""}>${esc(c)}</option>`).join("");
  }
  // D154: nothing is shown before it is known: until the first load the cards keep their skeleton, the bar and the table show
  // grey bars where the rows will be
  function skeleton(why) {
    $("dayFilter").innerHTML = `<button type="button" disabled aria-pressed="true">All</button>`;
    const since = status && status.lastRunAt ? hhmm.format(new Date(status.lastRunAt)) : "";
    const say = why ? `<tr class="day-catch"><td colspan="11" role="status">${ic("i-loader")}<span>${since ? `Catching up since ${esc(since)}` : "Catching up"}</span></td></tr>` : "";
    const bar = (w) => `<span class="skel-bar" style="width:${w}%"></span>`, row = `<tr class="skel-row" aria-hidden="true">${[60, 50, 60, 40, 60, 60, 60, 60, 50, 60, 70].map((w, i) => `<td${i === 2 || i === 3 || i === 5 || i === 6 || i === 9 ? ' class="hide-narrow"' : ""}>${bar(w)}</td>`).join("")}</tr>`;
    $("dayTable").innerHTML = `<thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col" class="hide-narrow">Window</th><th scope="col" class="hide-narrow">Since</th><th scope="col" class="num">Entry</th><th scope="col" class="num hide-narrow">Stop</th><th scope="col" class="num hide-narrow">Target</th><th scope="col" class="num">Price</th><th scope="col" class="num">Open R</th><th scope="col" class="hide-narrow">Progress</th><th scope="col">Status</th></tr></thead><tbody aria-busy="true">${say}${row.repeat(6)}</tbody>`;
    if (why) paintFoot(true);
  }
  function paint() {
    if (!shown) return;
    if (!loaded) { skeleton(); return; }
    const now = Date.now(), today = dayKey.format(new Date(now)), wait = catching();
    // the killzone cards, each with the trades open in it
    if (root.NexusKillzones) {
      $("dayKz").innerHTML = (NexusKillzones.day ? NexusKillzones.day(now) : NexusKillzones.board(now)).map((c) => {
        const mine = (f) => KZ[f.kz] === SESS[c.sess] || f.kz === c.sess;
        // the trader: "open means they entered": the card counts the trades in, the orders waiting, the setups forming apart
        const shut = done.filter((f) => mine(f) && f.orderAt >= c.start && f.orderAt < c.end), closed = shut.length;
        const step = (k) => rows.filter((f) => mine(f) && stepOf(f)[0] === k).length, inTrade = step("intrade"), waiting = step("order"), formingN = step("forming");
        // the trader: "an info icon next to 3 closed, to tell what they did, winners or losers"
        const won = shut.filter((f) => f.result.R > 0).length, sumR = shut.reduce((a, f) => a + f.result.R, 0);
        const how = closed ? `${won} won, ${closed - won} lost, ${sumR > 0 ? "+" : ""}${+sumR.toFixed(2)}R` : "";
        const info = how ? `<button type="button" class="info-i" data-tip="${how}" aria-label="${how}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button>` : "";
        const parts = [inTrade ? `<b>${inTrade}</b> in trade` : "", waiting ? `<b>${waiting}</b> waiting` : "", formingN ? `<b>${formingN}</b> forming` : "", closed ? `<b>${closed}</b> closed${info}` : ""].filter(Boolean);
        const counts = wait ? '<span class="skel-bar" style="width:60px"></span>' : parts.length ? parts.join('<span class="sep"> · </span>') : "No trades";
        // D157, the trader: "they're not aligned ... no need to say finished ... I don't need the now": every card the same rows, the
        // name, the time, the trades open in it and the trades of today's window that closed; the bar says how far it is
        const fr = c.status === "active" ? Math.min(1, Math.max(0, (now - c.start) / (c.end - c.start))) : c.status === "finished" ? 1 : 0;
        return `<article class="kz ${c.status}${c.gap ? " gap" : ""}" aria-label="${esc(c.name)}${c.gap ? ", between the killzones" : ""}"><h3>${esc(c.name)}</h3><p class="t">${c.startText} to ${c.endText}<span class="tz"> Berlin</span></p><p class="c">${counts}</p><div class="bar" aria-hidden="true"><span style="width:${(fr * 100).toFixed(1)}%"></span></div></article>`;
      }).join("");
    }
    if (wait) { skeleton(true); return; }
    paintBar();
    const list = rows.filter((f) => (!coin || f.coin === coin) && (!step || stepOf(f)[0] === step));
    const COLS = 11;
    const cols = `<colgroup><col class="c-mkt"><col class="c-side"><col class="c-win hide-narrow"><col class="c-since hide-narrow"><col class="c-px"><col class="c-px hide-narrow"><col class="c-px hide-narrow"><col class="c-px"><col class="c-r"><col class="c-prog hide-narrow"><col class="c-st"></colgroup>`;
    const head = `<thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col" class="hide-narrow">Window</th><th scope="col" class="hide-narrow">Since</th><th scope="col" class="num">Entry</th><th scope="col" class="num hide-narrow">Stop</th><th scope="col" class="num hide-narrow">Target</th><th scope="col" class="num">Price</th><th scope="col" class="num">Open R</th><th scope="col" class="hide-narrow">Progress<button type="button" class="info-i" data-tip="Where price sits between the stop on the left and the target on the right. The thin line is the entry." aria-label="Where price sits between the stop on the left and the target on the right. The thin line is the entry."><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button></th><th scope="col">Status</th></tr></thead>`;
    // D156: Backtest and Forward each with its own icon (the rail's), its trades and the share won
    const rec = (p, word, icon) => `<span class="day-rec" data-tip="${word}: ${p && p.n ? `${p.n} closed trades, ${pct(p.win)} won` : "no closed trade yet"}">${ic(icon)}<span class="k">${word}</span> ${p && p.n ? `${p.n} · ${pct(p.win)}` : "none yet"}</span>`;
    // the families of a part of the list, the most trusted first; sec keeps a family folded apart in each section
    const families = (part, sec) => {
      const groups = new Map();
      for (const f of part) { const k = family(f.setup); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
      const order = [...groups.keys()].sort((a, b) => ((fams.get(a) || {}).rank || 1e9) - ((fams.get(b) || {}).rank || 1e9) || a.localeCompare(b));
      return order.map((k) => {
        const key = `${sec}|${k}`, fm = fams.get(k), g = groups.get(k).sort((a, b) => stepOf(b)[2] - stepOf(a)[2] || sinceOf(b) - sinceOf(a)), open = !closed.has(key);
        const grp = `<tr class="grp" data-grp="${esc(key)}"><td colspan="${COLS}"><div class="grp-row"><button type="button" class="grp-toggle" data-group="${esc(key)}" aria-expanded="${open}">${ic("i-down")}${fm ? `<span class="day-rank">#${fm.rank}</span>` : ""}<span class="grp-name">${esc(k)}</span><span class="grp-n">${g.length}</span></button><span class="grp-meta">${rec(fm && fm.backtest, "Backtest", "i-backtest")}${rec(fm && fm.forward, "Forward", "i-pulse")}</span></div></td></tr>`;
        return grp + (open ? g.map((f) => {
          const [cls, word, , icon] = stepOf(f), t = sinceOf(f), [p, r, gg] = liveCells(f);
          const tone = toneOf(f);
          return `<tr data-id="${esc(f.id)}" data-coin="${esc(f.coin)}"${tone ? ` class="${tone}"` : ""} tabindex="0" aria-label="${esc(`${f.coin} ${f.side === 1 ? "long" : "short"}, ${word}, open the review`)}"><td><span class="day-mkt"><b>${esc(f.coin)}</b><span class="k">/USD</span><span class="tf">${esc(f.tf)}</span></span></td><td><span class="side ${f.side === 1 ? "buy" : "sell"}">${ic(f.side === 1 ? "i-arr-up" : "i-arr-down")}${f.side === 1 ? "Long" : "Short"}</span></td><td class="hide-narrow">${esc(KZ[f.kz] || f.kz)}</td><td class="mono hide-narrow">${esc(dayKey.format(new Date(t)) === today ? hhmm.format(new Date(t)) : dayHhmm.format(new Date(t)))}</td><td class="num">${posCell(f, "entry")}</td><td class="num hide-narrow">${posCell(f, "stop")}</td><td class="num hide-narrow">${posCell(f, "target")}</td><td class="num live">${p}</td><td class="num live">${r}</td><td class="live hide-narrow">${gg}</td><td><span class="day-st day-${cls}" data-tip="${TIP[cls]}">${ic(icon)}${word}</span></td></tr>`;
        }).join("") : "");
      }).join("");
    };
    // the trader: "the forming at the bottom of the table, the open trades on top": two sections, each with its title and count,
    // the trades in play first (in the trade, then waiting for entry), then the setups still forming
    const playing = list.filter((f) => stepOf(f)[0] !== "forming"), forming = list.filter((f) => stepOf(f)[0] === "forming");
    const section = (name, icon, part, sec) => (part.length ? `<tr class="sec" data-sec="${sec}"><td colspan="${COLS}"><span class="sec-name">${ic(icon)}${name}</span><span class="sec-n">${part.length}</span></td></tr>${families(part, sec)}` : "");
    const body = section("In trade", "i-pulse", playing, "play") + section("Forming", "i-hourglass", forming, "forming") || `<tr><td colspan="${COLS}" class="day-empty">${rows.length ? "No trade matches this filter." : "No trade open. The system checks the closed 5m candles every five minutes."}</td></tr>`;
    $("dayTable").innerHTML = cols + head + `<tbody>${body}</tbody>`;
    const th = $("dayTable").tHead; if (th) $("dayTable").style.setProperty("--day-th", th.getBoundingClientRect().height + "px"); // a family row sticks right under the header
    restack();
    paintFoot();
  }
  // D157, the trader: "we don't have a footer in Live, there used to be one": a slim line of live facts under the table, what is
  // open, when the page last asked, when the detector looks next (every five minutes, 40 seconds after each 5m candle closes,
  // server/live_detect.py)
  function paintFoot(wait) {
    const el = $("dayFoot"); if (!el || !loaded) return;
    if (wait) { el.innerHTML = `<span class="day-foot-i">${ic("i-loader")}Catching up</span>`; return; }
    const n = (k) => rows.filter((f) => stepOf(f)[0] === k).length, now = Date.now(), at = now - (now % 300000) + 40000, next = at > now ? at : at + 300000;
    const item = (icon, text, tip) => `<span class="day-foot-i"${tip ? ` data-tip="${tip}"` : ""}>${ic(icon)}${text}</span>`;
    // D158: a detector that fell behind (its runs failing) says so here, with its last check, and Live keeps showing what it has
    const behind = status && status.behind && status.lastRunAt ? `<span class="day-foot-i day-behind" data-tip="The system's last check is older than it should be. It keeps trying.">${ic("i-x")}Last check ${hhmm.format(new Date(status.lastRunAt))}</span>` : "";
    el.innerHTML = behind + item("i-pulse", `${n("intrade")} in trade`) + item("i-hourglass", `${n("forming")} forming`)
      + `<span class="day-foot-gap"></span>`
      + item("i-zap", `<span>Next check in <span id="dayNext">${left(next - now)}</span></span>`, `The system checks the closed 5m candles every five minutes, next at ${hhmm.format(new Date(next))}`);
  }
  // D157, the trader: "the timing should be live, the seconds should tick": the footer's two clocks move every second
  const left = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  let tick = 0, lastTick = 0;
  document.addEventListener("visibilitychange", () => { if (shown && !document.hidden) load(); }); // back to the tab: fresh at once
  function ticking(on) {
    clearInterval(tick); if (!on) return;
    lastTick = Date.now();
    tick = setInterval(() => {
      const now = Date.now(), at = now - (now % 300000) + 40000, next = at > now ? at : at + 300000, b = $("dayNext");
      if (b) b.textContent = left(next - now);
      // a clock that jumped (a background tab, the computer asleep): ask again at once; the server says if it is catching up
      if (now - lastTick > 20000) load();
      lastTick = now;
    }, 1000);
  }
  const hms = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  // D157: the family rows stack under each other while the table scrolls (ui-kit.js stackRows)
  function restack() { if (typeof stackRows === "function") stackRows(document.querySelectorAll("#dayTable tr.grp"), 44); }
  addEventListener("resize", () => { if (shown) restack(); });
  function openRow(tr) { if (!tr || !tr.dataset.id) return; history.pushState({ nx: 1 }, "", "/live/trade/" + encodeURIComponent(tr.dataset.id)); readHash(); }
  const table = $("dayTable");
  if (table) {
    table.addEventListener("click", (e) => {
      // D155: the whole family row folds and opens it, not only its name
      const row = e.target.closest("tr.grp"), g = row && row.querySelector("[data-group]");
      // D157: a family row stuck above its own place scrolls back to it first; in its place a click folds or opens it
      if (g && !closed.has(g.dataset.group) && typeof stickyJump === "function" && stickyJump(row.cells[0])) return;
      if (g) { const k = g.dataset.group; if (closed.has(k)) closed.delete(k); else closed.add(k); paint(); const b = [...document.querySelectorAll("#dayTable [data-group]")].find((x) => x.dataset.group === k); if (b) b.focus(); return; }
      openRow(e.target.closest("tr[data-id]"));
    });
    table.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("tr[data-id]")) { e.preventDefault(); openRow(e.target); } });
  }
  const bar = $("dayFilter");
  if (bar) bar.addEventListener("click", (e) => { const b = e.target.closest("[data-step]"); if (!b) return; step = b.dataset.step; paint(); const nb = $("dayFilter").querySelector(`[data-step="${step}"]`); if (nb) nb.focus(); });
  const sel = $("dayCoin");
  if (sel) sel.addEventListener("change", () => { coin = sel.value; paint(); });
  function show() { shown = true; ticking(true); load(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(); }, 30000); }
  function hide() { shown = false; clearInterval(timer); ticking(false); watch(); }
  root.TodayView = { show, hide, paint, get rows() { return rows; }, get catching() { return catching(); }, _price(c, p) { prices.set(c, p); paintPrices(c); } }; // _price: the tests set a live price
})(window);
