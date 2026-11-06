// Plan of the day (D143, D148; the Chart's panel, the code keeps its name PlanView). D179, the trader: "improve plan of the day
// layout, it's so broken and super complicated and overloaded with text": three short parts in the panel's width, one line a
// fact. The day's windows (NexusKillzones.day, the cards of Live), your day from the trader's book (server/trader_book.py: today
// against the day limit, your trade, what is next), and the setups now (the counts, the trades in play, each one opening on
// the chart). Everything reads Live's own data (/api/lab/findings?live=1&brief=1), every 30 seconds while the panel is open.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); // D105
  const longDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long" });
  const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const pct = (x) => `${x > 0 ? "+" : ""}${+(+x || 0).toFixed(2)}%`;
  const side = (f) => (f.side === 1 ? "long" : "short");
  const fam = (s) => String(s || "").replace(/ \((forming|near)\)$/, "").split(", ")[0];
  const sk = (w) => `<span class="skel-bar" style="width:${w}px"></span>`;
  let timer = null, shown = false, data = null, failed = false;

  const kv = (rows) => `<dl class="dash-kv">${rows.map(([k, v, cls]) => `<div><dt>${k}</dt><dd class="${cls || ""}">${v}</dd></div>`).join("")}</dl>`;
  const part = (title, body, label) => `<section class="plan-part" aria-label="${esc(label || title)}"><h4>${title}</h4>${body}</section>`;

  // the day's windows, one row each: its name, its hours, and where it stands
  function windows(now) {
    const list = root.NexusKillzones ? (NexusKillzones.day ? NexusKillzones.day(now) : NexusKillzones.board(now)) : [];
    return `<ol class="plan-win">${list.map((c) => {
      const st = c.status === "active" ? `<b>Now</b>, ${esc(c.countdownText.replace(/^ends in /, ""))} left` : c.status === "upcoming" ? esc(c.countdownText.replace(/^starts /, "")) : "Done";
      return `<li class="${c.status}${c.gap ? " gap" : ""}"><span class="n">${esc(c.name)}</span><span class="t">${c.startText} to ${c.endText}</span><span class="s">${st}</span></li>`;
    }).join("")}</ol>`;
  }
  // your day: the trades that started today against the day limit, your trade, what comes next
  function yourDay() {
    if (!data) return failed ? '<p class="k">The server does not answer. It asks again in 30 seconds.</p>' : kv([["Today", sk(60)], ["Day limit used", sk(80)], ["Your trade", sk(110)], ["Next", sk(110)]]);
    const B = data.book || {}, T = B.today || {}, all = data.findings || [];
    const mine = all.filter((f) => f.book && f.book.book === true && f.entry > 0);
    const started = mine.filter((f) => T.dayStart && f.orderAt >= T.dayStart), closed = started.filter((f) => f.result && Number.isFinite(f.result.R));
    const todayPct = closed.reduce((a, f) => a + f.result.R * ((f.book && f.book.risk) || B.riskPct || 1), 0);
    const open = mine.filter((f) => !(f.result && Number.isFinite(f.result.R)));
    const next = all.filter((f) => f.book && (f.book.book === "next" || f.book.book === "after"));
    const tradeW = open.length ? open.map((f) => `<a class="lab-link" href="/live/trade/${encodeURIComponent(f.id)}">${esc(f.coin)} ${side(f)}</a>`).join(", ") : "None open";
    return kv([
      ["Today", T.stopped ? "Stopped" : pct(todayPct), T.stopped ? "down" : todayPct > 0 ? "up" : todayPct < 0 ? "down" : ""],
      ["Day limit used", `${+(+T.lostPct || 0).toFixed(2)}% of ${T.budgetPct || 1}%`],
      ["Account", `${pct(B.equityPct)} of +${B.targetPct || 10}%`],
      ["Your trade", tradeW],
      ["Next", T.stopped ? `After ${T.nextDay ? hhmm.format(new Date(T.nextDay)) : "00:00"}` : next.length ? `${esc(next[0].coin)} ${side(next[0])}${next.length > 1 ? ` and ${next.length - 1} more` : ""}` : "Nothing setting up"],
    ]);
  }
  // the setups now: in trade and setting up, the trades in play listed (each opens on the chart, as Live trades does)
  function setupsNow() {
    if (!data) return failed ? "" : `<ul class="plan-trades">${`<li>${sk(150)}</li>`.repeat(3)}</ul>`;
    const rows = (data.findings || []).filter((f) => !(f.result && Number.isFinite(f.result.R)) && f.live && ["forming", "near", "entry", "active"].includes(f.live.state));
    // one reading a take, as Live counts them (today-view.js fold); its own once Live's script is not there
    // Live's own rows once it has read them (the same filters and counts as its table)
    const seen = new Set(), live = root.TodayView && TodayView.rows && TodayView.rows.length ? TodayView.rows : null;
    const uniq = live || (root.TodayView && TodayView.fold ? TodayView.fold(rows) : rows.filter((f) => { const k = `${f.coin}|${f.touchAt || f.orderAt}|${f.live.state}`; if (seen.has(k)) return false; seen.add(k); return true; }));
    const inTrade = uniq.filter((f) => f.live.state === "active"), setting = uniq.filter((f) => f.live.state !== "active");
    const list = inTrade.sort((a, b) => b.orderAt - a.orderAt).slice(0, 6);
    return kv([["In trade", String(inTrade.length)], ["Setting up", String(setting.length)]])
      + (list.length ? `<ul class="plan-trades">${list.map((f) => `<li><a class="lab-link" href="/live/trade/${encodeURIComponent(f.id)}" title="${esc(fam(f.setup))}">${esc(f.coin)} <span class="side ${f.side === 1 ? "buy" : "sell"}">${f.side === 1 ? "Long" : "Short"}</span></a><span class="k">${esc(f.tf)}, since ${hhmm.format(new Date(f.orderAt))}</span></li>`).join("")}</ul>` : "")
      + `<p class="plan-more"><a class="lab-link" href="/">All on Live</a></p>`;
  }
  function render() {
    const el = $("planBody"); if (!el) return;
    const now = Date.now();
    el.innerHTML = `<p class="plan-date">${esc(longDay.format(new Date(now)))}, Berlin</p>`
      + part("The day's windows", windows(now))
      + part("Your day", yourDay())
      + part("Setups now", setupsNow());
  }
  async function load() {
    try { data = await (await fetch("/api/lab/findings?live=1&brief=1", { cache: "no-store" })).json(); failed = false; } catch (e) { failed = !data; }
    if (shown) render();
  }
  function show() { shown = true; render(); load(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(); }, 30000); }
  function hide() { shown = false; clearInterval(timer); timer = null; }
  root.PlanView = { show, hide };
})(window);
