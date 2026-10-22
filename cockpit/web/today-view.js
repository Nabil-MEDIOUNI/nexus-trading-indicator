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
  const hm = (t) => (Number.isFinite(t) ? hhmm.format(new Date(t)) : "earlier"); // D176: a time for the badges
  const KZ = { London: "London", NYAM: "NY AM", NYPM: "NY PM", Out1: "After London", Out2: "NY midday", Out3: "After NY PM", Asia: "Asia" };
  const SESS = { London: "London", NYAM: "NY AM", NYPM: "NY PM" };
  // the steps: the class, the word, the order (the furthest first in a group), the icon
  const STEP = { near: ["near", "Near the level", 0, "i-search"], forming: ["forming", "Forming", 1, "i-hourglass"], entry: ["order", "Waiting for entry", 2, "i-clock"], active: ["intrade", "In trade", 3, "i-pulse"] }; // D162: near, before the take
  const TIP = { near: "Price stands within a quarter percent of the window's reference level. Nothing is taken yet: the setup would start with the take and the turn.", forming: "The level was taken. The turn has not closed yet, so there is no position.", order: "The setup confirmed. The entry order waits for price to reach it.", intrade: "Price filled the entry. The trade runs to its stop or its target." };
  let loaded = false;
  const px = (p) => (Number.isFinite(p) ? String(+(+p).toPrecision(6)) : "");
  const R = (x) => (x > 0 ? "+" : "") + x.toFixed(2) + "R";
  const pct = (x) => (x == null ? "" : Math.round(100 * x) + "%");
  const ic = (id) => `<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const family = (s) => String(s || "").replace(/ \((forming|near)\)$/, "").split(", ")[0];
  // D158, the trader: "I closed my laptop and when I reopened it it shows trades that already closed as still in trade ... no stale
  // information": the server says when its detector last ran and whether it is catching up (after a wake or a start); the page
  // shows Catching up only when the server says so (it was shut down or the computer slept): the page's own clock decides nothing
  // (the trader: "now every time I get out of the page it runs": a background tab's timers run once a minute), leaving the page
  // and coming back only asks again at once.
  // the trader, 2026-10-19: "the catching up is stuck forever unless I refresh": the page never waits blindly; past four minutes
  // it shows the rows it has and says it is still catching up (with the detector's error, if one)
  let status = null, again = 0, catchingSince = 0;
  const serverCatching = () => !!(status && status.detector && status.catchingUp);
  // the trader: "it takes so long and I don't know why": Live waits only while the candles catch up (seconds); while the system
  // reads back for missed trades it shows its rows (already ended from the fresh minutes) and says so in the footer
  const catching = () => serverCatching() && status.phase !== "detecting" && Date.now() - (catchingSince || Date.now()) < 4 * 60000;
  const offSince = () => (status && status.lastRunAt ? hhmm.format(new Date(status.lastRunAt)) : "");
  let rows = [], done = [], fams = new Map(), timer = 0, shown = false, feed = null, watchSig = "", step = "", coin = "";
  const prices = new Map(), closed = new Set(); // the groups the trader folded, kept while the page is open

  const stepOf = (f) => STEP[f.live && f.live.state] || STEP.forming;
  const sinceOf = (f) => (f.live && f.live.since) || f.orderAt;
  const windowsAt = (at) => root.NexusKillzones ? (NexusKillzones.day ? NexusKillzones.day(at) : NexusKillzones.board(at)) : [];
  const inWindow = (f, c) => (KZ[f.kz] === SESS[c.sess] || f.kz === c.sess) && f.orderAt >= c.start && f.orderAt < c.end;
  // The day belongs to the session's start, not its exit or the clock after midnight.
  // Use the shared windows so New York and Berlin clock changes keep the same boundaries as the cards.
  function todayCohort(now) {
    const today = dayKey.format(new Date(now)), windows = windowsAt(now);
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(now));
    const part = (name) => +parts.find((p) => p.type === name).value;
    const yesterday = windowsAt(Date.UTC(part("year"), part("month") - 1, part("day") - 1, 12));
    return (f) => windows.some((c) => inWindow(f, c)) ||
      (dayKey.format(new Date(f.orderAt)) === today && !yesterday.some((c) => inWindow(f, c)));
  }
  const isOpen = (f) => f.source === "live" && !(f.result && Number.isFinite(f.result.R)) && f.live && f.live.state !== "closed";
  // one trade, several variants of a family: shown once (they see the same entry)
  function dedupe(list) {
    const by = new Map();
    // D177: of a family's variants on one entry, the one the server counts and the book takes is the one kept
    const score = (f) => (isMine(f) ? 2 : f.folded ? 0 : 1);
    for (const f of list) { const k = f.entry ? `${family(f.setup)}|${f.coin}|${f.side}|${f.orderAt}|${f.entry}` : `${family(f.setup)}|${f.coin}|${f.side}|${f.kz}|${f.touchAt || f.orderAt}`; if (!by.has(k) || score(f) > score(by.get(k))) by.set(k, f); }
    return [...by.values()];
  }
  // D160 (1), the trader: "the same coin triggers two or three forming trades and I don't know who to trust". Measured on the 4
  // years' 9,000 trades: 6 percent of the takes (one coin, one level touched at one moment) are traded by more than one family,
  // 70 percent of those on opposite sides; the family the record ranks first won 56 percent of them, the others 50; when they
  // disagree the first one won 55 (51 in 2026), against 59 for a take one family has alone. So a take shows once: its best
  // ranked reading, the others under it, and a disagreement said on the row.
  const rankOf = (f) => (fams.get(family(f.setup)) || {}).rank || 1e9;
  // D165, the trader: "the table shows one trade, when I click it the sidebar shows more trades": one fold for both, the variants
  // of a family once, then one reading a take (rank: the family's rank, smaller first)
  function fold(list, rank) { const was = rankFn; rankFn = rank || null; try { return oneReading(dedupe(list)); } finally { rankFn = was; } }
  let rankFn = null;
  let book = null, all = [];
  const FORM_KEY = "nexus-day-forming";
  let formingOpen = false;
  try { formingOpen = localStorage.getItem(FORM_KEY) === "open"; } catch (e) { /* storage blocked */ }
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-sec-toggle]");
    if (!b) return;
    formingOpen = !formingOpen;
    try { localStorage.setItem(FORM_KEY, formingOpen ? "open" : "shut"); } catch (err) { /* storage blocked */ }
    paint();
    const nb = document.querySelector("[data-sec-toggle]"); if (nb) nb.focus();
  });
  // D177: why a trade the system entered is not one to take, in a few words
  const skipWhy = (f) => {
    const w = (f.book && f.book.why) || {}, t = (ms) => (Number.isFinite(ms) ? hhmm.format(new Date(ms)) : "earlier");
    if (f.folded) return f.folded.why === "same take" ? "Another setup read the same take: the system takes it once" : `${f.coin} already has a trade open`;
    if (w.code === "coin") return `${f.coin} already has a trade in your book (since ${t(w.since)})`;
    if (w.code === "budget") return `Your day budget of ${w.budget}% was in use when it entered (${w.lost}% lost, ${w.open}% at risk)`;
    if (w.code === "floor") return `It would take the account to its floor of ${w.floor}%`;
    return "It does not fit your limits";
  };
  function callOf(f) {
    const b = f.book && f.book.book;
    if (b === true && isMine(f)) return ` <span class="pill sm day-call call-take" data-tip="${esc(`In your trades at ${f.book.risk}% risk`)}">Take</span>`;
    if (b === "next") return ` <span class="pill sm day-call call-wait" data-tip="Take it if it enters: it fits your budget today">Wait</span>`;
    if (f.entry > 0 && !(f.result && Number.isFinite(f.result.R)) && (b === false || f.folded)) return ` <span class="pill sm day-call call-skip" data-tip="${esc(`Skip: ${skipWhy(f)}. The system still records it for the forward test.`)}">Skip</span>`;
    return "";
  }
  const pct2 = (x) => `${x > 0 ? "+" : ""}${+(+x).toFixed(2)}%`;
  // D177: the account's path and today, one strip
  function paintAcct() {
    const el = $("dayAcct"); if (!el) return;
    if (!loaded || !book) { // the loaded strip's own pieces, their numbers grey until known (the layout never moves)
      const sk = (w) => `<span class="skel-bar" style="width:${w}px"></span>`;
      el.innerHTML = `<div class="acct-b"><h3>Your account</h3><p class="acct-v"><b>&nbsp;</b>${sk(110)}</p><span class="day-path-bar"></span><p class="acct-ends"><span>&nbsp;</span></p></div><div class="acct-b"><h3>Today</h3><p class="acct-v"><b>&nbsp;</b>${sk(140)}</p><p class="acct-d">${sk(220)}</p></div>`;
      return;
    }
    const B = book, T = B.today, eq = B.equityPct, span = B.targetPct - B.floorPct, at = Math.max(0, Math.min(100, ((eq - B.floorPct) / span) * 100)), zero = ((0 - B.floorPct) / span) * 100;
    const since = B.start ? new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short" }).format(new Date(B.start)) : "";
    // D177, the trader: "elements are looking weird ... not well aligned": two blocks in the killzone cards' type, a label, one
    // value size, the detail, the bar under the numbers with its ends named
    el.innerHTML = `<div class="acct-b"><h3>Your account</h3><p class="acct-v"><b class="${eq > 0 ? "up" : eq < 0 ? "down" : ""}">${pct2(eq)}</b><span class="k">since ${esc(since)}</span>${B.brake ? `<span class="pill sm loss" data-tip="${esc(`The account is down to the brake: a trade risks ${B.riskPct}% until it is back over it`)}">Brake</span>` : ""}</p>
      <span class="day-path-bar" role="img" aria-label="${esc(`${pct2(eq)}: the floor at ${B.floorPct}%, the target at +${B.targetPct}%`)}"><i class="z" style="left:${zero}%"></i><b style="left:${Math.min(zero, at)}%;width:${Math.abs(at - zero)}%" class="${eq >= 0 ? "up" : "down"}"></b><i class="m" style="left:${at}%"></i></span>
      <p class="acct-ends"><span>Floor ${B.floorPct}%</span><span>Target +${B.targetPct}%</span></p></div>
      <div class="acct-b"><h3>Today</h3><p class="acct-v"><b class="${T.resultPct > 0 ? "up" : T.resultPct < 0 ? "down" : ""}">${pct2(T.resultPct)}</b><span class="k">${T.openRiskPct}% of ${T.budgetPct}% at risk</span></p><p class="acct-d">${esc(roomSay())}</p></div>`;
  }
  // D177: Your trades, the same table: what to enter, what to wait for
  function doThis(f) {
    const up = f.side === 1, b = f.book.book, pl = f.plan || {}, tf = pl.need5 > 0 ? "5m" : "15m", trig = pl.need5 > 0 ? pl.need5 : pl.need15, st = f.live && f.live.state;
    if (b === "next") return `<span class="day-do wait">Wait: enter at a ${tf} close ${up ? "above" : "below"} ${esc(px(trig))}</span>`;
    if (st === "entry") return `<span class="day-do enter">Place a limit order at ${esc(px(f.entry))}</span>`;
    if (Date.now() - f.orderAt < 15 * 60000) return `<span class="day-do enter">Enter now at ${esc(px(f.entry))}</span>`;
    return `<span class="day-do in">In your trade</span>`;
  }
  function paintBookTable(cols, head, rowHtml) {
    const t = $("dayBookTable"); if (!t) return;
    const mine = all.filter(isMine).sort((a, b) => (b.book.book === "next") - (a.book.book === "next") || b.orderAt - a.orderAt);
    const sec = `<tr class="sec" data-sec="yours"><td colspan="${COLS_ALL}"><span class="sec-name">${ic("i-check")}Your trades</span><span class="sec-n">${mine.length}</span></td></tr>`;
    const body = mine.length ? mine.map((f) => rowHtml(f, doThis(f))).join("") : `<tr><td colspan="${COLS_ALL}" class="day-empty"><span>Nothing to take right now.</span></td></tr>`;
    t.innerHTML = cols + head.replace(">Status</th>", ">Do this</th>") + `<tbody>${sec}${body}</tbody>`;
  }
  const COLS_ALL = 11;
  // D177: a trade the book takes: open in it, or next (forming, it fits today's budget)
  const isMine = (x) => !!(x && x.book && (x.book.book === "next" || (x.book.book === true && x.entry > 0 && !(x.result && Number.isFinite(x.result.R)))));
  const roomSay = () => {
    if (!book) return "";
    const T = book.today;
    if (T.lostPct > 0 && T.lostPct + book.riskPct > T.budgetPct + 1e-9) return `Today's ${T.budgetPct}% is used by losses: no new trade today`;
    return T.canTake > 0 ? `Room for ${T.canTake} more today at ${book.riskPct}%` : `Today's ${T.budgetPct}% is in use: a new trade waits for one to close`;
  };
  function oneReading(list) {
    // D176: the reading the server counts leads its take (server.forward_folds, the backtest's order); the others go under it
    const rankOf_ = (f) => (f.folded && f.folded.why === "same take" ? 1e12 : (rankFn || rankOf)(f));
    const by = new Map();
    for (const f of list) {
      const k = `${f.coin}|${f.touchAt || f.orderAt}|${f.entry > 0 ? "in" : f.live && f.live.state === "near" ? `near|${f.side}` : "forming"}`, g = by.get(k); // a trade entered is never folded under a plan
      if (!g) { by.set(k, Object.assign({}, f, { others: [] })); continue; }
      if (rankOf_(f) < rankOf_(g)) { const was = Object.assign({}, g); delete was.others; by.set(k, Object.assign({}, f, { others: g.others.concat([was]) })); }
      else g.others.push(f);
    }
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
      book = a.book || null; // D177: the trader's book (server/trader_book.py): its account and today's budget
      all = (a.findings || []).filter((f) => f.source === "live");
      catchingSince = serverCatching() ? catchingSince || Date.now() : 0;
      // D154: only the setups the program knows (a family with a record); a row the detector could not name stays out
      // D157: a retired setup's forming rows leave Live (a trade it already entered runs on to its end)
      const retired = (root.NexusAlerts && NexusAlerts.settings && NexusAlerts.settings.retired) || [];
      const known = (f) => !fams.size || fams.has(family(f.setup));
      // D157, the trader: "they're supposed to be forming but I see No trade, then why show them": a setup that ended without a
      // trade (its window over, or its turn closed without its conditions) leaves Live
      rows = oneReading(dedupe((a.findings || []).filter((f) => isOpen(f) && f.live.state !== "expired")).filter((f) => known(f) && !(retired.includes(family(f.setup)) && !(f.entry > 0))));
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
  // D166: a forming or near row has a level and the closes it waits for, no position: its price shows beside them
  const planOf = (f) => (!(f.entry > 0) && f.live && (f.live.state === "forming" || f.live.state === "near") && f.plan && f.plan.level > 0 ? f.plan : null);
  // D165, the trader: "it's not visible what it's waiting for ... a progress indicator for the forming": before the trade, the
  // Progress column is the setup's four steps (near the level, the level taken, the turn closed, in the trade), the ones done
  // filled, and the status says the next one in words
  // D166, the trader: "why 4 and not 3?": every running setup enters at the close of its turn, so the turn closing and the trade
  // starting are one moment: three steps (an order waiting for its price, the London setup's, counts as still at the level)
  const STEPS = ["Near the level", "Level taken", "In trade"];
  const stepNo = (f) => { const st = f.live && f.live.state; return st === "near" ? 1 : st === "forming" || st === "entry" ? 2 : st === "active" ? 3 : 0; };
  const stepsHtml = (f) => { const k = stepNo(f); return `<span class="day-steps" role="img" aria-label="Step ${k} of 3: ${STEPS[k - 1] || ""}">${STEPS.map((w, i) => `<i class="${i < k ? "on" : ""}${i === k - 1 ? " now" : ""}"></i>`).join("")}<span class="day-steps-k">${k} of 3</span></span>`; };
  // what the row waits for, in plain words: near, the level to be taken; forming, a 5m (or 15m) candle to close past the price of
  // the last swing point the trade's way (the plan's need5, need15); an order, price to reach the entry
  const waitOf = (f) => {
    const st = f.live && f.live.state, up = f.side === 1, pl = f.plan || {};
    if (st === "near") return pl.level > 0 ? `Waits for price to take ${px(pl.level)}` : "Waits for the level to be taken";
    if (st === "forming") {
      const w = up ? "above" : "below", n5 = pl.need5 > 0 ? `5m close ${w} ${px(pl.need5)}` : "", n15 = pl.need15 > 0 ? `15m close ${w} ${px(pl.need15)}` : "";
      return n5 || n15 ? `Waits for a ${[n5, n15].filter(Boolean).join(" or ")}` : `Waits for a new ${up ? "swing high" : "swing low"} to close past`;
    }
    return st === "entry" ? `Waits for price at ${px(f.entry)}` : "";
  };
  const liveCells = (f) => {
    const v = openOf(f), inTrade = f.live && f.live.state === "active", p = prices.get(f.coin);
    return [
      Number.isFinite(p) && (f.entry > 0 || planOf(f)) ? px(p) : NIL,
      v && inTrade ? `<span class="${v.r > 0 ? "pos" : v.r < 0 ? "neg" : ""}">${R(v.r)}</span>` : NIL,
      v && inTrade && typeof gaugeHtml === "function" ? gaugeHtml(v) : stepNo(f) && stepNo(f) < 3 ? stepsHtml(f) : v && typeof gaugeHtml === "function" ? gaugeHtml(v) : NIL,
    ];
  };
  // D157: a trade in play is tinted by where it stands: light green above its entry, light red under it
  // the trader: "even if it's minus 0.01R it should be red ... below zero red, above zero green" (no dead band around the entry)
  const toneOf = (f) => { const v = openOf(f); return v && f.live && f.live.state === "active" && v.r !== 0 ? (v.r > 0 ? "up" : "down") : ""; };
  // the position's prices: the trade's own, a forming one's plan in grey (the position if the turn closed now), else a hyphen
  // D173: a forming row shows its expected position in the same columns, marked as expected (the trade's own once it enters)
  const posCell = (f, k) => { if (f[k] > 0) return px(f[k]); const pl = planOf(f); return pl && pl.expected && pl[k] > 0 ? `<span class="day-exp" data-tip="Expected: the position its best variant trades if the turn closes at its trigger, by its own rules">${px(pl[k])}</span>` : NIL; };
  function paintPrices(c) {
    if (!shown) return;
    for (const tr of document.querySelectorAll(`#dayTable tr[data-coin="${c}"], #dayBookTable tr[data-coin="${c}"]`)) {
      const f = rows.find((x) => x.id === tr.dataset.id) || all.find((x) => x.id === tr.dataset.id); if (!f) continue;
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
    // D166, the trader: "the skeletons ... are horribly broken": the loaded layout's own pieces, their numbers grey until known
    $("dayFilter").innerHTML = [["All", true], ["Forming"], ["In trade"]].map(([w, on]) => `<button type="button" disabled aria-pressed="${!!on}">${w} <span class="n skel-n"></span></button>`).join("");
    const sel = $("dayCoin"); if (sel && !sel.options.length) sel.innerHTML = `<option value="">All coins</option>`;
    const since = offSince();
    const say = why ? `<tr class="day-catch"><td colspan="11" role="status">${ic("i-loader")}<span>${since ? `The system was off since ${esc(since)}: getting the candles of that time` : "Getting the latest candles"}</span></td></tr>` : "";
    const bar = (w) => `<span class="skel-bar" style="width:${w}%"></span>`, row = `<tr class="skel-row" aria-hidden="true">${[60, 50, 60, 40, 60, 60, 60, 60, 50, 60, 70].map((w, i) => `<td${i === 2 || i === 3 || i === 5 || i === 6 || i === 9 ? ' class="hide-narrow"' : ""}>${bar(w)}</td>`).join("")}</tr>`;
    $("dayTable").innerHTML = `<thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col" class="hide-narrow">Window</th><th scope="col" class="hide-narrow">Since</th><th scope="col" class="num">Entry</th><th scope="col" class="num hide-narrow">Stop</th><th scope="col" class="num hide-narrow">Target</th><th scope="col" class="num">Price</th><th scope="col" class="num">Open R</th><th scope="col" class="hide-narrow">Progress</th><th scope="col">Status</th></tr></thead><tbody aria-busy="true">${say}${row.repeat(6)}</tbody>`;
    // D177: Your trades in its loaded shape: the header, its section, one row (the height of "Nothing to take right now")
    const bt = $("dayBookTable"); if (bt) bt.innerHTML = $("dayTable").innerHTML.split("<tbody")[0].replace(">Status</th>", ">Do this</th>") + `<tbody aria-busy="true"><tr class="sec" data-sec="yours"><td colspan="11"><span class="sec-name">${ic("i-check")}Your trades</span><span class="sec-n skel-n"></span></td></tr><tr><td colspan="11" class="day-empty"><span>&nbsp;${bar(30)}</span></td></tr></tbody>`;
    paintAcct();
    if (why) paintFoot(true);
    else { const ft = $("dayFoot"), it = (w) => `<span class="day-foot-i"><span class="skel-bar" style="width:${w}px"></span></span>`; if (ft) ft.innerHTML = [250, 114, 114, 134, 96].map(it).join("") + `<span class="day-foot-gap"></span>` + it(133); } // the footer's items at their measured widths: they wrap as the loaded ones do
  }
  function paint() {
    if (!shown) return;
    if (!loaded) { skeleton(); return; }
    const now = Date.now(), today = dayKey.format(new Date(now)), wait = catching(), isToday = todayCohort(now);
    // Each card counts only entries in this occurrence of its session.
    if (root.NexusKillzones) {
      $("dayKz").innerHTML = (NexusKillzones.day ? NexusKillzones.day(now) : NexusKillzones.board(now)).map((c) => {
        const mine = (f) => inWindow(f, c);
        // the trader: "open means they entered": the card counts the trades in, the orders waiting, the setups forming apart
        const shut = done.filter(mine), closed = shut.length;
        const step = (k) => rows.filter((f) => mine(f) && stepOf(f)[0] === k).length, inTrade = step("intrade"), waiting = step("order"), formingN = step("forming"), nearN = step("near");
        // the trader: "an info icon next to 3 closed, to tell what they did, winners or losers"
        const won = shut.filter((f) => f.result.R > 0).length, sumR = shut.reduce((a, f) => a + f.result.R, 0);
        const how = closed ? `${won} won, ${closed - won} lost, ${sumR > 0 ? "+" : ""}${+sumR.toFixed(2)}R` : "";
        const info = how ? `<button type="button" class="info-i" data-tip="${how}" aria-label="${how}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button>` : "";
        const parts = [inTrade ? `<b>${inTrade}</b> in trade` : "", waiting ? `<b>${waiting}</b> waiting` : "", formingN ? `<b>${formingN}</b> forming` : "", nearN ? `<b>${nearN}</b> near` : "", closed ? `<b>${closed}</b> closed${info}` : ""].filter(Boolean);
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
    // D177: one row, for the detector's table and for Your trades (its last cell given: what to do)
    const rowHtml = (f, last) => {
          const [cls, word, , icon] = stepOf(f), t = sinceOf(f), [p, r, gg] = liveCells(f);
          const tone = toneOf(f);
          return `<tr data-id="${esc(f.id)}" data-coin="${esc(f.coin)}"${tone ? ` class="${tone}"` : ""} tabindex="0" aria-label="${esc(`${f.coin} ${f.side === 1 ? "long" : "short"}, ${word}, open the review`)}"><td><span class="day-mkt"><b>${esc(f.coin)}</b><span class="k">/USD</span><span class="tf">${esc(f.tf)}</span></span></td><td><span class="side ${f.side === 1 ? "buy" : "sell"}">${ic(f.side === 1 ? "i-arr-up" : "i-arr-down")}${f.side === 1 ? "Long" : "Short"}</span></td><td class="hide-narrow">${esc(KZ[f.kz] || f.kz)}</td><td class="mono hide-narrow">${esc(dayKey.format(new Date(t)) === today ? hhmm.format(new Date(t)) : dayHhmm.format(new Date(t)))}</td><td class="num">${posCell(f, "entry")}</td><td class="num hide-narrow">${posCell(f, "stop")}</td><td class="num hide-narrow">${posCell(f, "target")}</td><td class="num live">${p}</td><td class="num live">${r}</td><td class="live hide-narrow">${gg}</td><td>${last != null ? last : `<span class="day-st day-${cls}">${ic(icon)}${word}</span>${callOf(f)}`}</td></tr>`; // D173 (19.5), D177
    };
    const families = (part, sec) => {
      const groups = new Map();
      for (const f of part) { const k = family(f.setup); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
      const order = [...groups.keys()].sort((a, b) => ((fams.get(a) || {}).rank || 1e9) - ((fams.get(b) || {}).rank || 1e9) || a.localeCompare(b));
      return order.map((k) => {
        const key = `${sec}|${k}`, fm = fams.get(k), g = groups.get(k).sort((a, b) => stepOf(b)[2] - stepOf(a)[2] || sinceOf(b) - sinceOf(a)), open = !closed.has(key);
        const grp = `<tr class="grp" data-grp="${esc(key)}"><td colspan="${COLS}"><div class="grp-row"><button type="button" class="grp-toggle" data-group="${esc(key)}" aria-expanded="${open}">${ic("i-down")}${fm ? `<span class="day-rank" data-tip="The family's rank among the families, by its backtest and forward record: ${Math.round(100 * fm.backtest.win)} percent of ${fm.backtest.n} backtest trades${fm.forward && fm.forward.n ? `, forward ${fm.forward.won} of ${fm.forward.n}` : ""}.">#${fm.rank}</span>` : ""}<span class="grp-name">${esc(k)}</span><span class="grp-n">${g.length}</span></button><span class="grp-meta">${rec(fm && fm.backtest, "Backtest", "i-backtest")}${rec(fm && fm.forward, "Forward", "i-pulse")}</span></div></td></tr>`;
        return grp + (open ? g.map((f) => rowHtml(f)).join("") : "");
      }).join("");
    };
    const rest = list;
    // Today's trades first, older open trades apart, then setups still forming. Each keeps the shared section style.
    const playing = rest.filter((f) => !["forming", "near"].includes(stepOf(f)[0]) && isToday(f)), carried = rest.filter((f) => !["forming", "near"].includes(stepOf(f)[0]) && !isToday(f)), forming = rest.filter((f) => ["forming", "near"].includes(stepOf(f)[0]));
    const section = (name, icon, part, sec) => {
      if (!part.length) return "";
      if (sec !== "forming") return `<tr class="sec" data-sec="${sec}"><td colspan="${COLS}"><span class="sec-name">${ic(icon)}${name}</span><span class="sec-n">${part.length}</span></td></tr>${families(part, sec)}`;
      const open = formingOpen; // D177: shut by default, each viewer's choice remembered
      return `<tr class="sec" data-sec="${sec}"><td colspan="${COLS}"><button type="button" class="sec-toggle" data-sec-toggle="forming" aria-expanded="${open}">${ic("i-down")}<span class="sec-name">${ic(icon)}${name}</span><span class="sec-n">${part.length}</span></button></td></tr>${open ? families(part, sec) : ""}`;
    };
    const body = section("In trade today", "i-pulse", playing, "play") + section("Carried over", "i-clock", carried, "carried") + section("Forming", "i-hourglass", forming, "forming") || `<tr><td colspan="${COLS}" class="day-empty"><span>${rows.length ? "No trade matches this filter." : "No trade open. The system checks the closed 5m candles every five minutes."}</span></td></tr>`;
    $("dayTable").innerHTML = cols + head + `<tbody>${body}</tbody>`;
    paintAcct(); paintBookTable(cols, head, rowHtml); // D177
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
    const now = Date.now(), isToday = todayCohort(now), n = (k) => rows.filter((f) => isToday(f) && stepOf(f)[0] === k).length, at = now - (now % 300000) + 40000, next = at > now ? at : at + 300000;
    const carried = rows.filter((f) => !isToday(f) && stepOf(f)[0] === "intrade").length;
    const carriedWaiting = rows.filter((f) => !isToday(f) && stepOf(f)[0] === "order").length;
    const item = (icon, text, tip) => `<span class="day-foot-i"${tip ? ` data-tip="${tip}"` : ""}>${ic(icon)}${text}</span>`;
    // D158: a detector that fell behind (its runs failing) or a catch up past four minutes says so here, with its last check and
    // its error; Live keeps showing what it has
    const err = status && status.lastError ? ` The last error: ${esc(String(status.lastError).slice(0, 160))}` : "";
    const since = status && status.lastRunAt ? hhmm.format(new Date(status.lastRunAt)) : "";
    const behind = serverCatching() ? `<span class="day-foot-i ${status.phase === "detecting" && !err ? "day-checking" : "day-behind"}" data-tip="The trades open then are already settled from the candles. New trades of that time are being looked for.${err}">${ic("i-loader")}Checking for trades missed${since ? ` since ${since}` : ""}</span>`
      : status && (status.behind || status.lastError) && status.lastRunAt ? `<span class="day-foot-i day-behind" data-tip="The system's last check is older than it should be. It keeps trying.${err}">${ic("i-x")}Last check ${since}</span>` : "";
    // Today's entry cohort, including its closed results. Older entries remain visible separately.
    const closedToday = done.filter(isToday), won = closedToday.filter((f) => f.result.R > 0).length, lost = closedToday.length - won;
    const dayR = closedToday.reduce((s, f) => s + f.result.R, 0), total = closedToday.length + n("intrade");
    const day = item("i-calendar", `<span>Today <b>${total}</b> trade${total === 1 ? "" : "s"}${closedToday.length ? ` <span class="k">·</span> <span class="${won ? "up" : ""}">${won} won</span> <span class="k">·</span> <span class="${lost ? "down" : ""}">${lost} lost</span> <span class="k">·</span> <span class="${dayR > 0 ? "up" : dayR < 0 ? "down" : ""}">${dayR > 0 ? "+" : ""}${dayR.toFixed(1)}R</span>` : ""}</span>`); // no tip (the trader)
    el.innerHTML = behind + day + item("i-pulse", `${n("intrade")} in trade today`) + (n("order") ? item("i-clock", `${n("order")} waiting today`) : "") + item("i-hourglass", `${n("forming")} forming today`) + (n("near") ? item("i-search", `${n("near")} near a level today`, TIP.near) : "")
      + item("i-clock", `${carried} carried over open`) + (carriedWaiting ? item("i-clock", `${carriedWaiting} carried over waiting`) : "")
      + `<button type="button" class="day-foot-i day-log-btn" id="dayLogBtn">${ic("i-list")}<span>Today's log</span></button>`
      + `<span class="day-foot-gap"></span>`
      + item("i-zap", `<span>Next check in <span id="dayNext">${left(next - now)}</span></span>`, `The system checks the closed 5m candles every five minutes, next at ${hhmm.format(new Date(next))}`);
  }
  // D168, the trader: "a couple of them was forming and then they disappeared all of a sudden. There's no assurance on what's
  // going on behind the scenes": the day of the system, each moment at its minute (GET /api/live/log): the checks, every setup
  // that started forming and how it ended, every entry and exit. Nothing on Live changes; the log is a dialog from the footer.
  const LOG_KIND = { forming: ["i-hourglass", "Forming"], ended: ["i-x", "No trade"], entry: ["i-pulse", "Entered"], won: ["i-check", "Won"], lost: ["i-x", "Lost"], check: ["i-zap", "Check"], error: ["i-x", "Check failed"], moved: ["i-zap", "Kept as shown"], late: ["i-clock", "Shown late"] }; // D173
  async function openLog() {
    const dlg = $("dayLog"); if (!dlg) return;
    $("dayLogSum").textContent = "Loading.";
    $("dayLogBody").innerHTML = "";
    if (!dlg.open) dlg.showModal();
    let d;
    try { d = await (await fetch("/api/live/log", { cache: "no-store" })).json(); } catch (e) { $("dayLogSum").textContent = "The server does not answer."; return; }
    const c = d.checks || {};
    $("dayLogSum").textContent = c.n
      ? `${c.n} check${c.n === 1 ? "" : "s"} today${c.first === c.last ? `, at ${hhmm.format(new Date(c.first))}` : `, from ${hhmm.format(new Date(c.first))} to ${hhmm.format(new Date(c.last))}`}, ${c.failed ? `${c.failed} failed` : "none failed"}. A check with nothing new is counted here, not listed.`
      : "No check written today yet. The detector writes each check from now on.";
    const ev = d.events || [];
    $("dayLogBody").innerHTML = ev.length
      ? `<ol class="day-log">${ev.map((e) => { const k = LOG_KIND[e.kind] || ["i-zap", e.kind]; const who = e.coin ? `<b>${esc(e.coin)}</b> ${e.side === 1 ? "long" : e.side === -1 ? "short" : ""} <span class="k">${esc(e.family || "")}</span>` : ""; return `<li class="day-log-${esc(e.kind)}"><time>${hhmm.format(new Date(e.t))}</time><span class="day-log-k">${ic(k[0])}${k[1]}</span><span class="day-log-t">${who}${who ? "<br>" : ""}${esc(e.text || "")}</span></li>`; }).join("")}</ol>`
      : `<p class="k">Nothing happened today yet: no setup formed, no trade entered or closed.</p>`;
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest("#dayLogBtn")) openLog();
    if (e.target.closest && e.target.closest("#dayLogClose")) $("dayLog").close();
  });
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
  // D177: a row of Your trades opens its trade, by mouse or key, as a row of the detector's table
  document.addEventListener("click", (e) => { const tr = e.target.closest && e.target.closest("#dayBookTable tr[data-id]"); if (tr) openRow(tr); });
  document.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#dayBookTable tr[data-id]")) { e.preventDefault(); openRow(e.target); } });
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
  // D166: the skeleton at once, not after the first answer
  function show() { shown = true; ticking(true); if (!loaded) skeleton(); load(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(); }, 30000); }
  function hide() { shown = false; clearInterval(timer); ticking(false); watch(); }
  root.TodayView = { show, hide, paint, fold, get rows() { return rows; }, get catching() { return catching(); }, _catchingSince(t) { catchingSince = t; paint(); }, _price(c, p) { prices.set(c, p); paintPrices(c); } }; // _price: the tests set a live price
})(window);
