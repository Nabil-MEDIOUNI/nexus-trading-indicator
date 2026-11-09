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
  const dateHhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const fullWhen = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  // the trader, 2026-10-24: "we need to know date of the trade since when it's still running": today's time alone, an earlier
  // day's date and time, and under it how long it has run
  const runFor = (ms) => { const m = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? `${d}d ${h % 24}h` : h ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`; };
  const runForLong = (ms) => { const m = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? `${d} day${d === 1 ? "" : "s"} ${h % 24} hour${h % 24 === 1 ? "" : "s"}` : h ? `${h} hour${h === 1 ? "" : "s"} ${m % 60} minutes` : `${m} minutes`; };
  const sinceCell = (t) => { if (!Number.isFinite(t)) return '<span class="nil" aria-label="none">-</span>'; const now = Date.now(), today = dayKey.format(new Date(t)) === dayKey.format(new Date(now)); const tip = `Since ${fullWhen.format(new Date(t))} Berlin, running for ${runForLong(now - t)}`; return `<span class="day-since" data-tip="${esc(tip)}" aria-label="${esc(tip)}"><span>${esc(today ? hhmm.format(new Date(t)) : dateHhmm.format(new Date(t)).replace(",", ""))}</span><span class="day-since-for">${esc(runFor(now - t))}</span></span>`; };
  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });
  const hm = (t) => (Number.isFinite(t) ? hhmm.format(new Date(t)) : "earlier"); // D176: a time for the badges
  const KZ = { London: "London", NYAM: "NY AM", NYPM: "NY PM", Out1: "After London", Out2: "NY midday", Out3: "After NY PM", Asia: "Asia" };
  const SESS = { London: "London", NYAM: "NY AM", NYPM: "NY PM" };
  // the steps: the class, the word, the order (the furthest first in a group), the icon
  const STEP = { near: ["near", "Near the level", 0, "i-search"], forming: ["forming", "Setting up", 1, "i-hourglass"], entry: ["order", "Waiting for entry", 2, "i-clock"], active: ["intrade", "In trade", 3, "i-pulse"], expired: ["ended", "Ended", -1, "i-x"] }; // D162; the trader: "a better name than forming": near, before the take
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
  let status = null, again = 0;
  const serverCatching = () => !!(status && status.detector && status.catchingUp);
  // D182, the trader: "the catching up is so buggy and not smooth and blocks me and I just want one indication of it": Live never
  // waits for it (its rows are already settled from the fresh minutes and refresh every 5 seconds while it runs), and the top
  // bar's status chip is its one indication (shell.js)
  let rows = [], done = [], ended = [], fams = new Map(), timer = 0, shown = false, feed = null, watchSig = "", step = "", coin = "";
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
  let book = null, all = [], loadFail = "";
  // D177, the trader: "the forming trades should be collapsed ... in trade today also can be collapsed": each section folds,
  // Setting up shut by default, the others open, each viewer's choice remembered
  const SEC_KEY = (sec) => `nexus-day-${sec === "forming" ? "forming" : `sec-${sec}`}`;
  const secOpen = (sec) => { try { const v = localStorage.getItem(SEC_KEY(sec)); if (v) return v === "open"; } catch (e) { /* storage blocked */ } return sec !== "forming" && sec !== "ended"; };
  document.addEventListener("click", (e) => {
    // the whole section row folds, not only its words (the trader: "fully clickable, not only just on the text")
    const row = e.target.closest && e.target.closest("#dayTable tr.sec"), b = row && row.querySelector("[data-sec-toggle]");
    if (!b) return;
    const sec = b.dataset.secToggle, open = !secOpen(sec);
    try { localStorage.setItem(SEC_KEY(sec), open ? "open" : "shut"); } catch (err) { /* storage blocked */ }
    paint();
    const nb = document.querySelector(`[data-sec-toggle="${sec}"]`); if (nb) nb.focus();
  });
  // D177: why a trade the system entered is not one to take, in a few words
  const skipWhy = (f) => {
    const w = (f.book && f.book.why) || {}, t = (ms) => (Number.isFinite(ms) ? hhmm.format(new Date(ms)) : "earlier");
    if (f.folded) return f.folded.why === "same take" ? "Another setup read the same take: the system takes it once" : `${f.coin} already has a trade open`;
    if (w.code === "coin") return `${f.coin} already has a trade in your book (since ${t(w.since)})`;
    if (w.code === "open") return `You had a trade open since ${t(w.since)}: one at a time`;
    if (w.code === "budget") return `Your day limit of ${w.budget}% was in use when it entered (${w.lost}% lost, ${w.open}% at risk)`;
    if (w.code === "floor") return `It would take the account to its floor of ${w.floor}%`;
    return "It does not fit your limits";
  };
  function callOf(f) {
    const b = f.book && f.book.book;
    if (b === true && isMine(f)) return ` <span class="pill sm day-call call-take" data-tip="${esc(`In your trades at ${f.book.risk}% risk`)}">Take</span>`;
    if (b === "next") return ` <span class="pill sm day-call call-wait" data-tip="Take it if it enters: it fits your rules now">Wait</span>`;
    if (b === "after") return ` <span class="pill sm day-call call-wait" data-tip="Yours if it enters after your open trade closes">Next</span>`;
    if (f.entry > 0 && !(f.result && Number.isFinite(f.result.R)) && (b === false || f.folded)) return ` <span class="pill sm day-call call-skip" data-tip="${esc(`Skip: ${skipWhy(f)}. The system still records it for the forward test.`)}">Skip</span>`;
    return "";
  }
  const pct2 = (x) => `${x > 0 ? "+" : ""}${+(+x).toFixed(2)}%`;
  const sideW = (f) => (f.side === 1 ? "long" : "short");
  const fmtDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short" });
  // D177: a trade the book takes: open in it, next (it fits now) or after (it fits once the open trade closes)
  const isMine = (x) => !!(x && x.book && (x.book.book === "next" || x.book.book === "after" || (x.book.book === true && x.entry > 0 && !(x.result && Number.isFinite(x.result.R)))));
  const openMine = () => all.filter((f) => f.book && f.book.book === true && f.entry > 0 && !(f.result && Number.isFinite(f.result.R))).sort((x, y) => x.orderAt - y.orderAt);
  // D179: the day starts at midnight Berlin time (the server's book says when the next one starts)
  const nextDay = () => (book && book.today && book.today.nextDay ? hhmm.format(new Date(book.today.nextDay)) : "00:00");
  const leftTo = (t) => { const m = Math.max(0, Math.round((t - Date.now()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`; };
  // D177, the trader: "the text is so summarized ... I trade with full account money", then "use the same rows style instead
  // of text ... in a minified way", and the account "better than just text": the account in tiles, then one small table in the
  // detector table's look with fewer columns: Your trade (what to do in its header) and Next (what is yours once it closes)
  const MINE_COLS = 10;
  function paintAcct() {
    const el = $("dayAcct"); if (!el) return;
    const sk = (w) => `<span class="skel-bar" style="width:${w}px"></span>`;
    const head = `<colgroup><col class="c-mkt"><col class="c-side"><col class="c-since"><col class="c-trig"><col class="c-px"><col class="c-px"><col class="c-px"><col class="c-close hide-narrow"><col class="c-r"><col class="c-prog"></colgroup><thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col">Since</th><th scope="col" class="num">Entry</th><th scope="col" class="num">Stop</th><th scope="col" class="num">Target</th><th scope="col" class="num">Price</th><th scope="col" class="num hide-narrow">Closes today${INFO("How often the backtest’s trades of this setup and stop size that ran this long closed before midnight Berlin, and by when half of them had. Grey: a setup not entered yet, read as if it entered now.")}</th><th scope="col" class="num">Open R</th><th scope="col">Progress</th></tr></thead>`;
    const sec = (name, icon, note) => `<tr class="sec"><td colspan="${MINE_COLS}"><span class="sec-name">${ic(icon)}${name}</span>${note ? `<span class="sec-note">${note}</span>` : ""}</td></tr>`;
    const empty = (t) => `<tr><td colspan="${MINE_COLS}" class="mine-empty"><span>${t}</span></td></tr>`;
    // D179, the trader: "a feeling of dashboard with charts and cards ... reduce duplication", then "you can do way better and
    // optimize and make it more comprehensive": three cells in the panel's own look, each a headline number, then its facts as
    // label and value rows on one grid (every value on one right edge), and one small picture: the account's path between the
    // floor and the target, today's use of the day limit, the forward test's last results as squares.
    // The skeleton is the loaded head line for line (the same rows, the same heights), so nothing moves when the data comes.
    const kv = (rows) => `<dl class="dash-kv">${rows.map(([k, v, cls]) => `<div><dt>${k}</dt><dd class="${cls || ""}">${v}</dd></div>`).join("")}</dl>`;
    const cellA = (title, link, big, side, figs, chart) => `<div class="acct-s acct-main"><span class="acct-top"><span class="l">${title}</span>${link}</span><span class="acct-line">${big}${side}</span><div class="dash-figs">${figs.map(([k, v, cls]) => `<div><span class="k">${k}</span><b class="${cls || ""}">${v}</b></div>`).join("")}</div>${chart}</div>`;
    const cellB = (title, big, pic, rows) => `<div class="acct-s"><span class="l">${title}</span><span class="acct-line">${big}</span>${pic}${kv(rows)}</div>`;
    const dashSk = `<div class="acct-stats acct-dash" aria-busy="true">${cellA("Account", '<span class="lab-link">All accounts</span>', `<b class="big">${sk(80)}</b>`, `<span class="k">${sk(90)}</span>`, [["To the target", sk(50)], ["Above the floor", sk(50)], ["Risk a trade", sk(70)]], '<div class="acct-chart"></div>')}${cellB("Today", `<b class="big">${sk(60)}</b>`, `<div class="dash-meter"><div class="meter"><span style="width:0"></span></div><span class="k">${sk(40)}</span><span class="k">${sk(50)}</span></div>`, [["Entered today", sk(40)], ["Closed of them", sk(90)], ["The day ends", sk(80)]])}${cellB("Forward test", `<b class="big">${sk(80)}</b><span class="k">${sk(90)}</span>`, `<div class="dash-strip">${'<i class="sk"></i>'.repeat(20)}</div>`, [["In trade now", sk(20)], ["Setting up", sk(20)], ["Counted", sk(90)]])}</div>`;
    if (!loaded || !book) { // the loaded panel's own pieces, grey until known (the layout never moves)
      el.innerHTML = `${dashSk}
        <div class="tbl-wrap" tabindex="0" role="region" aria-label="Your trade and the next"><table id="dayMine" class="trades day-table day-mine">${head}<tbody aria-busy="true">${sec("Your trade", "i-check", sk(260))}${empty(sk(200))}${sec("Next", "i-hourglass", sk(260))}${empty(sk(200))}</tbody></table></div>`;
      return;
    }
    const B = book, T = B.today, eq = B.equityPct, open = openMine(), tone = (x) => (x > 0 ? "up" : x < 0 ? "down" : "");
    const since = B.start ? fmtDay.format(new Date(B.start)) : "";
    const mineToday = all.filter((f) => f.book && f.book.book === true && f.entry > 0 && T.dayStart && f.orderAt >= T.dayStart);
    const openToday = mineToday.filter((f) => !(f.result && Number.isFinite(f.result.R))).length;
    // the trader, 2026-10-24: "the trade did not start and finish today": Today is the trades that STARTED today, wherever they
    // close; their result in percent at the risk each one took (a trade of yesterday that closed today belongs to yesterday)
    const closedMine = mineToday.filter((f) => f.result && Number.isFinite(f.result.R));
    const closedR = closedMine.reduce((a, f) => a + f.result.R, 0), closedWon = closedMine.filter((f) => f.result.R > 0).length;
    const todayPct = closedMine.reduce((a, f) => a + f.result.R * ((f.book && f.book.risk) || B.riskPct), 0);
    const fwd = done.filter((f) => !f.folded).sort((a, b) => a.result.at - b.result.at), fwdWon = fwd.filter((f) => f.result.R > 0).length, fwdR = fwd.reduce((a, f) => a + f.result.R, 0);
    const isToday = todayCohort(Date.now()), nIn = rows.filter((f) => isToday(f) && stepOf(f)[0] === "intrade").length, nSet = rows.filter((f) => stepOf(f)[0] === "forming").length;
    const usedPct = Math.min(100, (100 * (T.lostPct || 0)) / (T.budgetPct || 1));
    const last = fwd.slice(-20), dayW = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short" });
    const strip = `<div class="dash-strip" role="img" aria-label="${esc(`The last ${last.length} forward trades: ${last.filter((f) => f.result.R > 0).length} won`)}">${last.map((f) => `<i class="${f.result.R > 0 ? "w" : "l"}" data-tip="${esc(`${f.coin} ${f.side === 1 ? "long" : "short"}, ${dayW.format(new Date(f.result.at))}: ${f.result.R > 0 ? "won" : "lost"} ${R(f.result.R)}`)}"></i>`).join("")}${'<i class="sk"></i>'.repeat(Math.max(0, 20 - last.length))}</div>`;
    const stats = cellA(`Account ${B.account || 1}${since ? `<span class="k"> since ${esc(since)}</span>` : ""}`, '<a class="lab-link" href="/accounts">All accounts</a>', `<b class="big ${tone(eq)}">${pct2(eq)}</b>`, `<span class="k">of a +${B.targetPct}% target</span>`,
      [["To the target", `${+(B.targetPct - eq).toFixed(2)}%`], ["Above the floor", `${+(eq - B.floorPct).toFixed(2)}%`, eq - B.floorPct < 2 ? "down" : ""], ["Risk a trade", `${B.riskPct}%${B.brake ? ", halved" : B.maxOpen === 1 ? ", one at a time" : ""}`, B.brake ? "down" : ""]], '<div class="acct-chart" id="dayAcctChart"></div>')
      + cellB("Today", `<b class="big ${T.stopped ? "down" : tone(todayPct)}">${T.stopped ? "Stopped" : pct2(todayPct)}</b>`,
        `<div class="dash-meter"><div class="meter${T.stopped ? " full" : ""}" role="img" aria-label="${esc(`${+(+T.lostPct).toFixed(2)} percent lost of the ${T.budgetPct} percent day limit`)}"><span style="width:${usedPct.toFixed(1)}%"></span></div><span class="k">${+(+T.lostPct).toFixed(2)}% lost</span><span class="k">limit ${T.budgetPct}%</span></div>`,
        [["Entered today", `${mineToday.length}${openToday ? `, ${openToday} open` : ""}`], ["Closed of them", closedMine.length ? `<span data-tip="${esc(closedMine.map((f) => `${f.coin} ${f.side === 1 ? "long" : "short"}, entered ${hhmm.format(new Date(f.orderAt))}, closed ${dateHhmm.format(new Date(f.result.at)).replace(",", "")}: ${R(f.result.R)}`).join(". "))}">${closedWon} won, ${closedMine.length - closedWon} lost, <span class="${closedR > 0 ? "up" : closedR < 0 ? "down" : ""}">${R(closedR)}</span></span>` : "none yet"], [T.stopped ? "Stopped until" : "The day ends", T.stopped ? `${nextDay()} Berlin` : `${nextDay()}, in ${leftTo(T.nextDay)}`]])
      + cellB("Forward test", `<b class="big">${fwd.length ? `${Math.round((100 * fwdWon) / fwd.length)}% won` : "No trade yet"}</b><span class="k">${fwd.length} trade${fwd.length === 1 ? "" : "s"}, <span class="${fwdR > 0 ? "up" : fwdR < 0 ? "down" : ""}">${fwdR > 0 ? "+" : ""}${fwdR.toFixed(1)}R</span></span>`, strip,
        [["In trade now", String(nIn)], ["Setting up", String(nSet)], ["Counted", "every detection, taken or not"]]);
    // the trader, 2026-10-24: "ranking for my trades and the next trades": each row with its setup's rank (Next is ordered by it)
    const rankBadge = (f) => { const fm = fams.get(family(f.setup)); return fm ? `<span class="day-rank" data-tip="${esc(`${family(f.setup)}: rank ${fm.rank} of the setups, by its backtest and forward record`)}">#${fm.rank}</span> ` : ""; };
    const mkt = (f) => `${rankBadge(f)}<span class="day-mkt"><b>${esc(f.coin)}</b><span class="k">/USD</span><span class="tf">${esc(f.tf || "")}</span></span>`;
    const side = (f) => `<span class="side ${f.side === 1 ? "buy" : "sell"}">${ic(f.side === 1 ? "i-arr-up" : "i-arr-down")}${f.side === 1 ? "Long" : "Short"}</span>`;
    const row = (f, cells) => `<tr data-id="${esc(f.id)}" data-coin="${esc(f.coin)}" tabindex="0" aria-label="${esc(`${f.coin} ${sideW(f)}, open the trade`)}">${cells}</tr>`;
    const yours = open.map((f) => { const [p, r, g] = liveCells(f), tn = toneOf(f); return row(f, `<td>${mkt(f)}</td><td>${side(f)}</td><td class="mono">${sinceCell(f.orderAt)}</td><td class="num">${px(f.entry)}</td><td class="num">${px(f.stop)}</td><td class="num">${px(f.target)}</td><td class="num live">${p}</td>${extraCells(f)}<td class="num live">${r}</td><td class="live">${g}</td>`).replace("<tr ", `<tr${tn ? ` class="${tn}"` : ""} `); }).join("");
    const st = open[0] && open[0].live && open[0].live.state;
    const yourNote = !open.length ? "" : st === "entry" ? `Place a limit order at ${esc(px(open[0].entry))}. It fills only if price comes back to it.`
      : `${Date.now() - open[0].orderAt < 15 * 60000 ? "Not in yet? Enter now at market. " : ""}Leave it until the stop or the target is hit.${B.maxOpen === 1 ? " No new trade until it closes." : ""}`;
    const nexts = all.filter((f) => f.book && (f.book.book === "next" || f.book.book === "after")).sort((x, y) => (x.book.book === "next" ? 0 : 1) - (y.book.book === "next" ? 0 : 1) || rankOf(x) - rankOf(y));
    const trig = (f) => { const pl = f.plan || {}, w = f.side === 1 ? "above" : "below", t = pl.need5 > 0 ? `5m close ${w} ${px(pl.need5)}` : pl.need15 > 0 ? `15m close ${w} ${px(pl.need15)}` : "the turn's close"; return `<span class="mine-trig">${esc(t)}</span>`; };
    const nextRows = T.stopped ? "" : nexts.map((f) => { const pl = f.plan || {}, p = prices.get(f.coin); return row(f, `<td>${mkt(f)}</td><td>${side(f)}</td><td>${esc(KZ[f.kz] || f.kz || "")}</td><td class="num">${trig(f)}</td><td class="num">${pl.stop > 0 ? px(pl.stop) : NIL}</td><td class="num">${pl.target > 0 ? px(pl.target) : NIL}</td><td class="num live">${Number.isFinite(p) ? px(p) : NIL}</td>${extraCells(f)}<td class="num">${NIL}</td><td>${stepsHtml(f)}</td>`); }).join("");
    const nextNote = T.stopped ? "" : !nexts.length ? "" : open.length ? `When ${esc(open.map((f) => f.coin).join(" and "))} closes, the first of these to enter is yours` : "The first of these to enter is yours";
    el.innerHTML = `<div class="acct-stats acct-dash">${stats}</div>
      <div class="tbl-wrap" tabindex="0" role="region" aria-label="Your trade and the next"><table id="dayMine" class="trades day-table day-mine">${head}<tbody>${sec("Your trade", "i-check", yourNote)}${yours || empty(T.stopped ? `No trade today: today's loss reached your limit. The next day starts at ${nextDay()}.` : "No trade open. Take the first trade under Next that enters.")}${sec("Next", "i-hourglass", nextNote)}${nextRows || empty(T.stopped ? "Nothing until the next day." : "Nothing that fits your rules is setting up yet. A setup shows here while it sets up.")}</tbody></table></div>`;
    if (root.NexusAccountChart) NexusAccountChart.draw($("dayAcctChart"), { start: B.start, now: Date.now(), points: B.path || [], floorPct: B.floorPct, targetPct: B.targetPct, height: 96, label: `Account ${B.account || 1}: ${pct2(eq)} since ${since}, the floor at ${B.floorPct}%, the target at +${B.targetPct}%` });
  }
  // the panel's prices and the open trade's R, live from Kraken's price
  function paintAcctR(c) {
    for (const tr of document.querySelectorAll(`#dayMine tr[data-coin="${c}"]`)) {
      const f = all.find((x) => x.id === tr.dataset.id); if (!f) continue;
      const cells = tr.querySelectorAll("td.live");
      if (cells.length === 3) { const [p, r, g] = liveCells(f); cells[0].innerHTML = p; cells[1].innerHTML = r; cells[2].innerHTML = g; tr.classList.toggle("up", toneOf(f) === "up"); tr.classList.toggle("down", toneOf(f) === "down"); }
      else if (cells.length === 1) { const p = prices.get(f.coin); cells[0].innerHTML = Number.isFinite(p) ? px(p) : NIL; }
    }
  }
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
      // D154: only the setups the program knows (a family with a record); a row the detector could not name stays out
      // D157: a retired setup's forming rows leave Live (a trade it already entered runs on to its end)
      const retired = (root.NexusAlerts && NexusAlerts.settings && NexusAlerts.settings.retired) || [];
      const known = (f) => !fams.size || fams.has(family(f.setup));
      // D157, the trader: "they're supposed to be forming but I see No trade, then why show them": a setup that ended without a
      // trade (its window over, or its turn closed without its conditions) leaves Live
      // D182, the trader: "please solve the problem fully between forward, and topbar and footer and my trades and forming and next
      // trades and carried over": Live shows and counts what the system trades, as Forward does (one trade per take, one per coin
      // at a time, server.forward_folds): a reading it does not count leaves Live's rows, cards and counts (its take's page names
      // it); your own trades always stay
      rows = oneReading(dedupe((a.findings || []).filter((f) => isOpen(f) && f.live.state !== "expired")).filter((f) => known(f) && !(retired.includes(family(f.setup)) && !(f.entry > 0)))).filter((f) => !f.folded || isMine(f));
      // D182, the trader: "some forming trades appear and disappear in the live table": a setting up row that ended without a trade
      // stays 30 minutes in its own section at the foot, shut by default, its reason on the row, then leaves
      const nowMs = Date.now();
      ended = oneReading(dedupe((a.findings || []).filter((f) => f.source === "live" && !(f.entry > 0) && f.live && f.live.state === "expired" && nowMs - (f.live.expiredAt || 0) < 30 * 60000)).filter((f) => known(f) && !retired.includes(family(f.setup))));
      // the trades that ended, for the cards ("if trades of that session closed, say so")
      done = dedupe((a.findings || []).filter((f) => f.source === "live" && f.entry > 0 && f.result && Number.isFinite(f.result.R))).filter(known).filter((f) => !f.folded);
      loaded = true; loadFail = "";
    } catch (e) { loadFail = "The server does not answer. Live shows what it had and asks again every 30 seconds."; } // the last list stays
    const lf = $("dayFail"); if (lf) { lf.hidden = !loadFail; lf.textContent = loadFail; }
    watch();
    paint();
    clearTimeout(again);
    if (shown && serverCatching()) again = setTimeout(load, 5000); // every 5 seconds until the catch up is done, the rows shown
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
      const moved = pl.triggerFrom > 0 ? ` (moved from ${px(pl.triggerFrom)}${pl.movedAt ? ` at ${hhmm.format(new Date(pl.movedAt))}` : ""}, the position with it)` : ""; // D181
      return n5 || n15 ? `Waits for a ${[n5, n15].filter(Boolean).join(" or ")}${moved}` : `Waits for a new ${up ? "swing high" : "swing low"} to close past`;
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
  // D179, the trader: "keep the trend and closes today (improved for closes today)", then "no need for trend, and keep the R
  // next to progress": one short neutral line, the detail in the tooltip. Closes today: of the backtest's trades of its setup and stop size that ran this long, the share that closed
  // before midnight Berlin and by when half had (server/trade_watch.py); a setup not entered yet is read as if it entered now
  // at its planned stop, in grey
  const INFO = (t) => `<button type="button" class="info-i" data-tip="${t}" aria-label="${t}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button>`;
  const dayWk = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit" });
  const whenAt = (t) => (dayKey.format(new Date(t)) === dayKey.format(new Date()) ? hhmm.format(new Date(t)) : dayWk.format(new Date(t)).replace(",", ""));
  const BASIS = { "setup and stop size": "this setup with a stop this size", setup: "this setup", "every setup": "every setup" };
  const closeCell = (f) => {
    const c = f.closes; if (!c || !Number.isFinite(c.closeToday)) return NIL;
    const p = Math.round(100 * c.closeToday), by = whenAt(c.closeBy);
    const tip = `${c.entered ? `${p}% of ${c.n} backtest trades of ${BASIS[c.basis] || "this setup"} that ran this long` : `If it entered now: ${p}% of ${c.n} backtest trades of ${BASIS[c.basis] || "this setup"}`} closed before midnight Berlin. Half had closed by ${by}.`;
    const today = dayKey.format(new Date(c.closeBy)) === dayKey.format(new Date()); // the time only while it is still today
    return `<span class="day-close${c.entered ? "" : " day-exp"}" data-tip="${esc(tip)}">${p}%${today ? `<span class="k"> by ${esc(by)}</span>` : ""}</span>`;
  };
  const extraCells = (f) => `<td class="num hide-narrow">${closeCell(f)}</td>`;
  const posCell = (f, k) => { if (f[k] > 0) return px(f[k]); const pl = planOf(f); return pl && pl.expected && pl[k] > 0 ? `<span class="day-exp" data-tip="Expected: the position its best variant trades if the turn closes at its trigger, by its own rules">${px(pl[k])}</span>` : NIL; };
  function paintPrices(c) {
    if (!shown) return;
    paintAcctR(c);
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
    $("dayFilter").innerHTML = [["", "All"], ["forming", "Setting up"], ["order", "Waiting for entry"], ["intrade", "In trade"]].filter(([k]) => k !== "order" || n(k) || step === k).map(([k, w]) => `<button type="button" data-step="${k}" aria-pressed="${step === k}"${TIP[k] ? ` data-tip="${TIP[k]}"` : ""}>${w} <span class="n">${n(k)}</span></button>`).join("");
    const coins = [...new Set(rows.map((f) => f.coin))].sort(), sel = $("dayCoin");
    if (coin && !coins.includes(coin)) coin = "";
    sel.innerHTML = `<option value="">All coins</option>` + coins.map((c) => `<option${c === coin ? " selected" : ""}>${esc(c)}</option>`).join("");
  }
  // D154: nothing is shown before it is known: until the first load the cards keep their skeleton, the bar and the table show
  // grey bars where the rows will be
  function skeleton() {
    // D166, the trader: "the skeletons ... are horribly broken": the loaded layout's own pieces, their numbers grey until known
    $("dayFilter").innerHTML = [["All", true], ["Setting up"], ["In trade"]].map(([w, on]) => `<button type="button" disabled aria-pressed="${!!on}">${w} <span class="n skel-n"></span></button>`).join("");
    const sel = $("dayCoin"); if (sel && !sel.options.length) sel.innerHTML = `<option value="">All coins</option>`;
    const bar = (w) => `<span class="skel-bar" style="width:${w}%"></span>`, row = `<tr class="skel-row" aria-hidden="true">${[60, 50, 60, 40, 60, 60, 60, 60, 50, 50, 60, 70].map((w, i) => `<td${[2, 3, 5, 6, 8, 10].includes(i) ? ' class="hide-narrow"' : ""}>${bar(w)}</td>`).join("")}</tr>`;
    $("dayTable").innerHTML = `<thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col" class="hide-narrow">Window</th><th scope="col" class="hide-narrow">Since</th><th scope="col" class="num">Entry</th><th scope="col" class="num hide-narrow">Stop</th><th scope="col" class="num hide-narrow">Target</th><th scope="col" class="num">Price</th><th scope="col" class="num hide-narrow">Closes today${INFO("How often the backtest’s trades of this setup and stop size that ran this long closed before midnight Berlin, and by when half of them had. Grey: a setup not entered yet, read as if it entered now.")}</th><th scope="col" class="num">Open R</th><th scope="col" class="hide-narrow">Progress</th><th scope="col">Status</th></tr></thead><tbody aria-busy="true">${row.repeat(6)}</tbody>`;
    // as many killzone cards as the day has (a phone shows them two to a row, so their count sets the height)
    { const kz = $("dayKz"); if (kz && root.NexusKillzones && kz.querySelector(".kz.skel")) { const n = cardsOf(Date.now()).length, one = kz.querySelector(".kz.skel").outerHTML; if (n && kz.children.length !== n) kz.innerHTML = one.repeat(n); } }
    paintAcct();
    { const ft = $("dayFoot"), it = (w) => `<span class="day-foot-i"><span class="skel-bar" style="width:${w}px"></span></span>`; if (ft) ft.innerHTML = [200, 118, 150, 180, 96].map(it).join("") + `<span class="day-foot-gap"></span>` + it(133); } // the footer's items at their measured widths: they wrap as the loaded ones do
  }
  // D182: the day's windows from midnight Berlin: the part of yesterday's After NY PM that runs past midnight (00:00 to 02:00) is
  // today's first card, so every trade entered today stands on a card, as the footer and Forward count it
  function cardsOf(now) {
    const list = NexusKillzones.day ? NexusKillzones.day(now) : NexusKillzones.board(now);
    if (!NexusKillzones.day) return list;
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
    const v = (k) => +p.find((x) => x.type === k).value, midnight = now - ((v("hour") * 60 + v("minute")) * 60000) - (now % 60000);
    const late = NexusKillzones.day(midnight - 3600000).find((c) => c.end > midnight && c.start < midnight);
    if (!late) return list;
    const status = now >= late.end ? "finished" : "active";
    return [{ ...late, start: midnight, startText: "00:00", status, tail: true }].concat(list);
  }
  function paint() {
    if (!shown) return;
    if (!loaded) { skeleton(); return; }
    const now = Date.now(), today = dayKey.format(new Date(now)), isToday = todayCohort(now);
    // Each card counts only entries in this occurrence of its session.
    if (root.NexusKillzones) {
      $("dayKz").innerHTML = cardsOf(now).map((c) => {
        const mine = (f) => inWindow(f, c);
        // D182 (the trader: "what the hell is going on here"): a setup setting up belongs to the window it waits in, wherever its
        // level was taken (a "before NY PM" setup took its level hours before); an entered trade to the window it entered in
        const waitsHere = (f) => (KZ[f.kz] === SESS[c.sess] || f.kz === c.sess) && c.status !== "finished" && !c.tail;
        // the trader: "open means they entered": the card counts the trades in, the orders waiting, the setups forming apart.
        // A trade belongs to the window it STARTED in, wherever it closed (the trader, 2026-10-24: "it doesn't matter if it closed
        // after a week, it should close as a trade happened in the day it started")
        const shut = done.filter(mine), closed = shut.length;
        const step = (k) => rows.filter((f) => (k === "forming" || k === "near" ? waitsHere(f) : mine(f)) && stepOf(f)[0] === k).length, inTrade = step("intrade"), waiting = step("order"), formingN = step("forming"), nearN = step("near");
        // the trader: "an info icon next to 3 closed, to tell what they did, winners or losers"
        const won = shut.filter((f) => f.result.R > 0).length, sumR = shut.reduce((a, f) => a + f.result.R, 0);
        const how = closed ? `${won} won, ${closed - won} lost, ${sumR > 0 ? "+" : ""}${+sumR.toFixed(2)}R` : "";
        const info = how ? `<button type="button" class="info-i" data-tip="${how}" aria-label="${how}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button>` : "";
        const parts = [inTrade ? `<b>${inTrade}</b> in trade` : "", waiting ? `<b>${waiting}</b> waiting` : "", formingN ? `<b>${formingN}</b> setting up` : "", nearN ? `<b>${nearN}</b> near` : "", closed ? `<b>${closed}</b> closed${info}` : ""].filter(Boolean).map((x) => `<span class="nw">${x}</span>`);
        // the trader: a window that has not opened yet says "-", one that is open or over and had none says No trades
        const counts = parts.length ? parts.join('<span class="sep"> · </span>') : c.status === "upcoming" ? '<span class="nil" aria-label="not open yet">-</span>' : "No trades";
        // D157, the trader: "they're not aligned ... no need to say finished ... I don't need the now": every card the same rows, the
        // name, the time, the trades open in it and the trades of today's window that closed; the bar says how far it is
        const fr = c.status === "active" ? Math.min(1, Math.max(0, (now - c.start) / (c.end - c.start))) : c.status === "finished" ? 1 : 0;
        return `<article class="kz ${c.status}${c.gap ? " gap" : ""}" aria-label="${esc(c.name)}${c.gap ? ", between the killzones" : ""}"><h3>${esc(c.name)}</h3><p class="t">${c.startText} to ${c.endText}<span class="tz"> Berlin</span></p><p class="c">${counts}</p><div class="bar" aria-hidden="true"><span style="width:${(fr * 100).toFixed(1)}%"></span></div></article>`;
      }).join("");
    }
    paintBar();
    const mineOpen = new Set(openMine().map((f) => f.id)); // D177, the trader: "I'm already in it and I see it in the top section"
    const list = rows.filter((f) => !mineOpen.has(f.id) && (!coin || f.coin === coin) && (!step || stepOf(f)[0] === step));
    const COLS = 12;
    const cols = `<colgroup><col class="c-mkt"><col class="c-side"><col class="c-win hide-narrow"><col class="c-since hide-narrow"><col class="c-px"><col class="c-px hide-narrow"><col class="c-px hide-narrow"><col class="c-px"><col class="c-close hide-narrow"><col class="c-r"><col class="c-prog hide-narrow"><col class="c-st"></colgroup>`;
    const head = `<thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col" class="hide-narrow">Window</th><th scope="col" class="hide-narrow">Since</th><th scope="col" class="num">Entry</th><th scope="col" class="num hide-narrow">Stop</th><th scope="col" class="num hide-narrow">Target</th><th scope="col" class="num">Price</th><th scope="col" class="num hide-narrow">Closes today${INFO("How often the backtest’s trades of this setup and stop size that ran this long closed before midnight Berlin, and by when half of them had. Grey: a setup not entered yet, read as if it entered now.")}</th><th scope="col" class="num">Open R</th><th scope="col" class="hide-narrow">Progress<button type="button" class="info-i" data-tip="Where price sits between the stop on the left and the target on the right. The thin line is the entry." aria-label="Where price sits between the stop on the left and the target on the right. The thin line is the entry."><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button></th><th scope="col">Status</th></tr></thead>`;
    // D156: Backtest and Forward each with its own icon (the rail's), its trades and the share won
    const rec = (p, word, icon) => `<span class="day-rec" data-tip="${word}: ${p && p.n ? `${p.n} closed trades, ${pct(p.win)} won` : "no closed trade yet"}">${ic(icon)}<span class="k">${word}</span> ${p && p.n ? `${p.n} · ${pct(p.win)}` : "none yet"}</span>`;
    // the families of a part of the list, the most trusted first; sec keeps a family folded apart in each section
    const rowHtml = (f) => {
          const [cls, word, , icon] = stepOf(f), t = sinceOf(f), [p, r, gg] = liveCells(f);
          const tone = toneOf(f);
          return `<tr data-id="${esc(f.id)}" data-coin="${esc(f.coin)}"${tone ? ` class="${tone}"` : ""} tabindex="0" aria-label="${esc(`${f.coin} ${f.side === 1 ? "long" : "short"}, ${word}, open the review`)}"><td><span class="day-mkt"><b>${esc(f.coin)}</b><span class="k">/USD</span><span class="tf">${esc(f.tf)}</span></span></td><td><span class="side ${f.side === 1 ? "buy" : "sell"}">${ic(f.side === 1 ? "i-arr-up" : "i-arr-down")}${f.side === 1 ? "Long" : "Short"}</span></td><td class="hide-narrow">${esc(KZ[f.kz] || f.kz)}</td><td class="mono hide-narrow">${sinceCell(t)}</td><td class="num">${posCell(f, "entry")}</td><td class="num hide-narrow">${posCell(f, "stop")}</td><td class="num hide-narrow">${posCell(f, "target")}</td><td class="num live">${p}</td>${extraCells(f)}<td class="num live">${r}</td><td class="live hide-narrow">${gg}</td><td><span class="day-st day-${cls}"${cls === "ended" && f.live.why ? ` data-tip="${esc(f.live.why)}"` : ""}>${ic(icon)}${word}</span>${callOf(f)}</td></tr>`; // D173 (19.5), D177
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
      const open = secOpen(sec);
      return `<tr class="sec" data-sec="${sec}"><td colspan="${COLS}"><button type="button" class="sec-toggle" data-sec-toggle="${sec}" aria-expanded="${open}">${ic("i-down")}<span class="sec-name">${ic(icon)}${name}</span><span class="sec-n">${part.length}</span></button></td></tr>${open ? families(part, sec) : ""}`;
    };
    const gone = step && step !== "forming" ? [] : ended.filter((f) => !coin || f.coin === coin);
    const body = section("In trade today", "i-pulse", playing, "play") + section("Carried over", "i-clock", carried, "carried") + section("Setting up", "i-hourglass", forming, "forming") + section("Ended without a trade, last 30 minutes", "i-x", gone, "ended") || `<tr><td colspan="${COLS}" class="day-empty"><span>${rows.length ? "No trade matches this filter." : "No trade open. The system checks the closed 5m candles every five minutes."}</span></td></tr>`;
    $("dayTable").innerHTML = cols + head + `<tbody>${body}</tbody>`;
    paintAcct(); // D177
    const th = $("dayTable").tHead; if (th) $("dayTable").style.setProperty("--day-th", th.getBoundingClientRect().height + "px"); // a family row sticks right under the header
    restack();
    paintFoot();
  }
  // D157, the trader: "we don't have a footer in Live, there used to be one": a slim line of live facts under the table, what is
  // open, when the page last asked, when the detector looks next (every five minutes, 40 seconds after each 5m candle closes,
  // server/live_detect.py)
  function paintFoot() {
    const el = $("dayFoot"); if (!el || !loaded) return;
    const now = Date.now(), isToday = todayCohort(now), at = now - (now % 300000) + 40000, next = at > now ? at : at + 300000;
    const carried = rows.filter((f) => !isToday(f) && stepOf(f)[0] === "intrade").length;
    const carriedWaiting = rows.filter((f) => !isToday(f) && stepOf(f)[0] === "order").length;
    const item = (icon, text, tip) => `<span class="day-foot-i"${tip ? ` data-tip="${tip}"` : ""}>${ic(icon)}${text}</span>`;
    // D158: a detector that fell behind (its runs failing) or a catch up past four minutes says so here, with its last check and
    // its error; Live keeps showing what it has
    const err = status && status.lastError ? ` The last error: ${esc(String(status.lastError).slice(0, 160))}` : "";
    const since = status && status.lastRunAt ? hhmm.format(new Date(status.lastRunAt)) : "";
    const behind = serverCatching() ? ""
      : status && (status.behind || status.lastError) && status.lastRunAt ? `<span class="day-foot-i day-behind" data-tip="The system's last check is older than it should be. It keeps trying.${err}">${ic("i-x")}Last check ${since}</span>` : "";
    // D179, the trader: "footer to be optimized and rich with content": the system's own state (the counts of the day are in the
    // cards above): when it last checked, the prices, the log, when it checks next (the day's reset is in the Today card)
    // the trader, 2026-10-19: "in the footer I need the total trades, how many won, how many lost ... only today". D182, the trader:
    // "why footer says 8 wins and in forward says 5 ... keep footer only talking about today entry that closed": the trades that
    // entered today (Berlin) and closed, counted as Forward counts them (one per take, one per coin at a time: a folded reading
    // is not counted, server.forward_folds)
    const n = (k) => rows.filter((f) => isToday(f) && stepOf(f)[0] === k).length;
    const today = dayKey.format(new Date(now)), closedToday = done.filter((f) => !f.folded && dayKey.format(new Date(f.orderAt)) === today);
    const won = closedToday.filter((f) => f.result.R > 0).length, lost = closedToday.length - won, dayR = closedToday.reduce((a, f) => a + f.result.R, 0);
    const day = item("i-calendar", closedToday.length ? `<span>Forward test today <b>${closedToday.length}</b> closed <span class="k">·</span> <span class="${won ? "up" : ""}">${won} won</span> <span class="k">·</span> <span class="${lost ? "down" : ""}">${lost} lost</span> <span class="k">·</span> <span class="${dayR > 0 ? "up" : dayR < 0 ? "down" : ""}">${dayR > 0 ? "+" : ""}${dayR.toFixed(2)}R</span></span>` : "<span>Forward test today: no trade closed yet</span>", "The trades that entered today and closed, counted as Forward counts them: one trade per take, one per coin at a time");
    const paused = !!(status && status.paused);
    const checked = paused ? item("i-pause", "Paused: nothing new is detected", "You paused the system in the top bar. Open trades still close by themselves.") : since ? item("i-check", `Checked at ${since}`, "The detector read the closed 5m candles of every coin then") : "";
    const fs = typeof KrakenFeed !== "undefined" ? KrakenFeed.state : "off", feedW = { live: "Prices live from Kraken", polling: "Prices every 5 seconds", reconnecting: "Prices reconnecting", connecting: "Prices connecting" }[fs] || "Prices from Kraken";
    // a setup near its level shows only here and on its card (D162): the Forward test card counts in trade and setting up
    const near = n("near") ? item("i-search", `${n("near")} near a level today`, TIP.near) : "";
    el.innerHTML = behind + day + near + checked + item("i-chart", feedW) + (carried ? item("i-clock", `${carried} carried over from earlier days`) : "") + (carriedWaiting ? item("i-clock", `${carriedWaiting} carried over waiting`) : "")
      + `<button type="button" class="day-foot-i day-log-btn" id="dayLogBtn">${ic("i-list")}<span>Today's log</span></button>`
      + `<span class="day-foot-gap"></span>`
      + (paused ? "" : item("i-zap", `<span>Next check in <span id="dayNext">${left(next - now)}</span></span>`, `The system checks the closed 5m candles every five minutes, next at ${hhmm.format(new Date(next))}`));
  }
  // D168, the trader: "a couple of them was forming and then they disappeared all of a sudden. There's no assurance on what's
  // going on behind the scenes": the day of the system, each moment at its minute (GET /api/live/log): the checks, every setup
  // that started forming and how it ended, every entry and exit. Nothing on Live changes; the log is a dialog from the footer.
  const LOG_KIND = { forming: ["i-hourglass", "Setting up"], ended: ["i-x", "No trade"], entry: ["i-pulse", "Entered"], won: ["i-check", "Won"], lost: ["i-x", "Lost"], check: ["i-zap", "Check"], error: ["i-x", "Check failed"], moved: ["i-zap", "Kept as shown"], late: ["i-clock", "Shown late"] }; // D173
  // D179, the trader: "Today's log is so unfriendly it should be improved in its layout and have a comprehensive content and
  // more advanced with filters": the day of the system, any day (the arrows), filtered by what happened (your trades, setting
  // up, entered, closed, no trade, the checks), by coin and by words; counts on every filter; each event at its minute with its
  // market, side, window and setup, your own trades marked, a trade's setup a link to its page.
  const LOG_GROUPS = [["", "All"], ["mine", "Your trades"], ["forming", "Setting up"], ["entry", "Entered"], ["closed", "Closed"], ["ended", "No trade"], ["check", "Checks"]];
  const groupOf = (e) => (e.kind === "won" || e.kind === "lost" ? "closed" : ["check", "error", "moved", "late"].includes(e.kind) ? "check" : e.kind);
  let logData = null, logDay = "", logKind = "", logCoin = "", logQ = "";
  const ymd = (t) => dayKey.format(new Date(t));
  const shiftDay = (d, n) => { const [y, m, dd] = d.split("-").map(Number); return ymd(Date.UTC(y, m - 1, dd + n, 12)); };
  const fullDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short" });
  function paintLog() {
    const d = logData; if (!d) return;
    const ev = d.events || [], c = d.checks || {}, today = ymd(Date.now());
    $("dayLogTitle").textContent = logDay === today ? "Today's log" : "The day's log";
    const [y, m, dd] = logDay.split("-").map(Number);
    $("dayLogDay").textContent = fullDay.format(new Date(Date.UTC(y, m - 1, dd, 12)));
    $("dayLogNext").disabled = logDay >= today;
    $("dayLogSum").textContent = c.n
      ? `${c.n} check${c.n === 1 ? "" : "s"}${logDay === today ? " today" : ""}${c.first === c.last ? `, at ${hhmm.format(new Date(c.first))}` : `, from ${hhmm.format(new Date(c.first))} to ${hhmm.format(new Date(c.last))}`}, ${c.failed ? `${c.failed} failed` : "none failed"}. ${ev.length} event${ev.length === 1 ? "" : "s"}. A check with nothing new is counted here, not listed.`
      : `No check written that day. ${ev.length} event${ev.length === 1 ? "" : "s"}.`;
    const match = (e, kind) => (!kind || (kind === "mine" ? e.mine : groupOf(e) === kind)) && (!logCoin || e.coin === logCoin) && (!logQ || `${e.coin || ""} ${e.family || ""} ${e.text || ""}`.toLowerCase().includes(logQ));
    $("dayLogKinds").innerHTML = LOG_GROUPS.map(([k, w]) => { const n = ev.filter((e) => match(e, k)).length; return `<button type="button" data-log-kind="${k}" aria-pressed="${logKind === k}">${w} <span class="n">${n}</span></button>`; }).join("");
    scrollFade($("dayLogKinds"), $("dayLogKinds").querySelector('[aria-pressed="true"]')); // a phone: one row that scrolls sideways
    const coins = [...new Set(ev.map((e) => e.coin).filter(Boolean))].sort(), sel = $("dayLogCoin");
    if (logCoin && !coins.includes(logCoin)) logCoin = "";
    sel.innerHTML = `<option value="">All coins</option>` + coins.map((x) => `<option${x === logCoin ? " selected" : ""}>${esc(x)}</option>`).join("");
    const list = ev.filter((e) => match(e, logKind));
    $("dayLogBody").innerHTML = list.length
      ? `<ol class="day-log">${list.map((e) => {
        const k = LOG_KIND[e.kind] || ["i-zap", e.kind];
        const who = e.coin ? `<span class="day-log-who"><b>${esc(e.coin)}</b>${e.side ? `<span class="side ${e.side === 1 ? "buy" : "sell"}">${ic(e.side === 1 ? "i-arr-up" : "i-arr-down")}${e.side === 1 ? "Long" : "Short"}</span>` : ""}${e.kz ? `<span class="k">${esc(KZ[e.kz] || e.kz)}</span>` : ""}${e.mine ? `<span class="pill sm day-call call-take">Yours</span>` : ""}</span>` : "";
        const href = e.id ? ((e.kind === "won" || e.kind === "lost" ? "/forward/trade/" : "/live/trade/") + encodeURIComponent(e.id)) : "";
        return `<li class="day-log-${esc(e.kind)}${e.mine ? " mine" : ""}"><time>${hhmm.format(new Date(e.t))}</time><span class="day-log-k">${ic(k[0])}${k[1]}</span><span class="day-log-t">${who}${e.family ? `<span class="day-log-fam">${href ? `<a class="lab-link" href="${href}">${esc(e.family)}</a>` : esc(e.family)}</span>` : ""}<span class="day-log-x">${esc(e.text || "")}</span></span></li>`;
      }).join("")}</ol>`
      : `<p class="k day-log-none">${ev.length ? "Nothing matches these filters." : "Nothing happened that day: no setup formed, no trade entered or closed."}</p>`;
  }
  async function loadLog() {
    $("dayLogBody").innerHTML = `<ol class="day-log" aria-busy="true">${'<li class="skel-row"><span class="skel-bar" style="width:40px"></span><span class="skel-bar" style="width:90px"></span><span class="skel-bar" style="width:70%"></span></li>'.repeat(6)}</ol>`;
    try {
      const r = await fetch(`/api/live/log?day=${encodeURIComponent(logDay)}`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      logData = await r.json();
      paintLog();
    } catch (e) { $("dayLogSum").textContent = "The server does not answer. The log comes back when it does."; $("dayLogBody").innerHTML = ""; }
  }
  async function openLog() {
    const dlg = $("dayLog"); if (!dlg) return;
    logDay = ymd(Date.now()); logData = null;
    $("dayLogSum").textContent = "Loading.";
    if (!dlg.open) dlg.showModal();
    await loadLog();
  }
  document.addEventListener("click", (e) => {
    const k = e.target.closest && e.target.closest("[data-log-kind]");
    if (k) { logKind = k.dataset.logKind; paintLog(); const b = document.querySelector(`[data-log-kind="${logKind}"]`); if (b) b.focus(); return; }
    if (e.target.closest && e.target.closest("#dayLogPrev")) { logDay = shiftDay(logDay, -1); loadLog(); }
    if (e.target.closest && e.target.closest("#dayLogNext") && logDay < ymd(Date.now())) { logDay = shiftDay(logDay, 1); loadLog(); }
    if (e.target.closest && e.target.closest("#dayLog a[href]")) $("dayLog").close(); // a trade's page opens behind it
    if (e.target.closest && e.target.closest("#dayLogBtn")) openLog();
    if (e.target.closest && e.target.closest("#dayLogClose")) $("dayLog").close();
  });
  document.addEventListener("change", (e) => { if (e.target.id === "dayLogCoin") { logCoin = e.target.value; paintLog(); } });
  document.addEventListener("input", (e) => { if (e.target.id === "dayLogQ") { logQ = e.target.value.trim().toLowerCase(); paintLog(); } });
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
  // D177: a row of the panel opens its trade, by mouse or key, as a row of the detector's table
  document.addEventListener("click", (e) => { const tr = e.target.closest && e.target.closest("#dayMine tr[data-id]"); if (tr) openRow(tr); });
  document.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#dayMine tr[data-id]")) { e.preventDefault(); openRow(e.target); } });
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
  function show() { shown = true; ticking(true); if (!loaded) skeleton(); load(); clearInterval(timer); let n = 0; timer = setInterval(() => { n++; if (!document.hidden && (openMine().length || n % 3 === 0)) load(); }, 10000); } // D180: every 10 seconds while your trade is open (its close shows at once), else every 30
  function hide() { shown = false; clearInterval(timer); ticking(false); watch(); }
  root.TodayView = { show, hide, paint, fold, get rows() { return rows; }, _price(c, p) { prices.set(c, p); paintPrices(c); } }; // _price: the tests set a live price
})(window);
