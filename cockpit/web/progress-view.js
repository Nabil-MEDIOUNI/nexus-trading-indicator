// Progress tab: is the system getting better? The journal's result over time (all trades and the ones ranked Take), the
// days the system changed, the nightly snapshots (tools/nightly.js) and the improvement log (trade-improvement-analysis skill).
// Data: /api/progress and the journal already loaded by the page (journalById).

let progressData = null, progressLoading = false, shadowData = null;
async function loadProgress() {
  if (progressLoading) return;
  progressLoading = true;
  try { progressData = await (await fetch("/api/progress", { cache: "no-store" })).json(); }
  catch (e) { progressData = { progress: [], improvements: [], error: true }; }
  try { shadowData = await (await fetch("/api/shadow", { cache: "no-store" })).json(); } catch (e) { shadowData = null; }
  finally { progressLoading = false; }
  renderProgress();
}

const pr2 = (x) => (Number.isFinite(x) ? `${x >= 0 ? "+" : ""}${x.toFixed(2)}R` : "-");
const prTone = (x) => (!Number.isFinite(x) ? "" : x > 0 ? " pos" : x < 0 ? " neg" : "");
const dayOf = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
const shortDay = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short" });

// Closed journal trades in time order, the ones the Cockpit would count (not skipped by one trade per coin).
function progressTrades() {
  return Object.values(typeof journalById === "object" ? journalById : {})
    .filter((e) => e.status === "closed" && Number.isFinite(e.rMultiple) && !e.blockedBy)
    .map((e) => ({ day: dayOf(Number.isFinite(e.resolvedTime) ? e.resolvedTime : (e.closedAt || e.openedAt || 0) * 1000), r: e.rMultiple, take: ((e.snapshot && e.snapshot.trust) || (e.context && e.context.trust)) === "take" }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

// Cumulative R per day as an SVG line chart, with a marker on each day the system changed.
function progressChart(trades, changes) {
  if (!trades.length) return `<p class="pr-empty">The chart starts with the first closed trade in your journal.</p>`;
  const days = [...new Set(trades.map((t) => t.day).concat(changes.map((c) => c.date)))].sort();
  const cum = (f) => { let s = 0; return days.map((d) => (s += trades.filter((t) => t.day === d && f(t)).reduce((a, t) => a + t.r, 0))); };
  const all = cum(() => true);
  const W = 960, H = 280, L = 56, R = 40, T = 16, B = 36;
  const lo = Math.min(0, ...all), hi = Math.max(0, ...all), span = hi - lo || 1;
  const x = (i) => L + (days.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (days.length - 1)), y = (v) => T + ((hi - v) * (H - T - B)) / span;
  const path = (vals) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const ticks = [lo, 0, hi].filter((v, i, a) => a.indexOf(v) === i);
  const grid = ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="pr-grid${v === 0 ? " zero" : ""}"/><text x="${L - 6}" y="${y(v) + 4}" class="pr-axis" text-anchor="end">${v >= 0 ? "+" : ""}${v.toFixed(1)}R</text>`).join("");
  const every = Math.max(1, Math.ceil(days.length / 8));
  const labels = days.map((d, i) => (i % every === 0 || i === days.length - 1 ? `<text x="${x(i)}" y="${H - 12}" class="pr-axis" text-anchor="${i === days.length - 1 && days.length > 1 ? "end" : i === 0 && days.length > 1 ? "start" : "middle"}">${shortDay(d)}</text>` : "")).join("");
  const marks = changes.map((c) => { const i = days.indexOf(c.date); return i < 0 ? "" : `<line x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${H - B}" class="pr-change"><title>${esc(shortDay(c.date))}: ${esc(c.title)}</title></line>`; }).join("");
  return `<svg class="pr-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative result in R of your journal, all trades ${pr2(all[all.length - 1])}">
    ${grid}${marks}<path d="${path(all)}" class="pr-line all"/>${labels}</svg>
    <div class="pr-legend"><span><i class="pr-key all"></i>All closed trades</span><span><i class="pr-key change"></i>The system changed</span></div>`;
}

// The nightly agent writes plain markdown (headings, lists, tables, paragraphs). Shown as text, never as HTML.
function mdLite(md) {
  const out = [], lines = String(md || "").replace(/\r/g, "").split("\n");
  const inline = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/`([^`]+)`/g, "<code>$1</code>");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) continue;
    const h = /^(#{1,4})\s+(.*)$/.exec(l);
    if (h) { out.push(`<h4 class="md-h${h[1].length}">${inline(h[2])}</h4>`); continue; }
    if (/^\s*\|/.test(l)) {
      const rows = []; while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]); i--;
      const cells = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const body = rows.filter((r) => !/^\s*\|[\s:|-]+\|\s*$/.test(r));
      out.push(`<div class="tbl-wrap md-tbl" tabindex="0" role="region" aria-label="Table"><table class="pr-table">${body.map((r, k) => `<tr>${cells(r).map((c) => (k ? `<td>${inline(c)}</td>` : `<th scope="col">${inline(c)}</th>`)).join("")}</tr>`).join("")}</table></div>`);
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const items = []; while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, "")); i--;
      out.push(`<ul class="md-list">${items.map((x) => `<li>${inline(x)}</li>`).join("")}</ul>`);
      continue;
    }
    out.push(`<p>${inline(l)}</p>`);
  }
  return out.join("");
}

// ---- one nightly run in a window: a short report you can act on. Each idea says what it changes, compares it with today's
// rules in three numbers, shows where it held, and can show real trades it would have taken (with their charts) or open in
// the Backtest page. The agent's notes and the raw reports sit folded at the end.
const VERDICT = { ready: ["Ready for your decision", "pos"], promising: ["Promising, watched", ""], reject: ["Did not pass", "neg"], error: ["Error", "neg"] };
const pct0 = (x) => (Number.isFinite(x) ? (x * 100).toFixed(0) + "%" : "-");
const setOf = (set, k) => { const m = new RegExp(`(?:^|,)${k}=([^,]+)`).exec(set || ""); return m ? m[1] : null; };
const describeRule = (r) => (typeof NexusConditions !== "undefined" ? NexusConditions.describeRule(r) : r);
const STYLE_WORDS = { "killzone-sweep": "killzone sweeps", "killzone-level-retest": "broken level retests", continuation: "continuations", "poi-reversal": "4H POI reversals" };
// an idea in plain words: its title and what it changes
function ideaName(c) {
  const only = setOf(c.set, "onlyWhen"), rr = setOf(c.set, "fixedRR");
  return only ? `Only take trades where ${only.split("|").map(describeRule).join(", or ")}${rr ? `, target ${rr}R` : ""}` : c.name.replace(/^./, (x) => x.toUpperCase());
}
function ideaChanges(c) {
  const out = [], only = setOf(c.set, "onlyWhen"), skip = setOf(c.set, "skipWhen"), rr = setOf(c.set, "fixedRR"), styles = setOf(c.set, "styles"), entry = setOf(c.set, "entryMode");
  if (styles) out.push(`Setups: ${styles.split("+").map((s) => STYLE_WORDS[s] || s).join(", ")}.`);
  if (only) out.push(`A setup is shown only when ${only.split("|").map(describeRule).join(", or when ")}. Everything else is left out.`);
  if (skip) out.push(`A setup is skipped when ${skip.split("+").map(describeRule).join(" or ")}.`);
  if (rr) out.push(`The take profit moves to ${rr}R (the stop stays where it is). Fewer trades reach it, each win pays more.`);
  if (entry === "level") out.push("The entry waits for price to come back to the broken level (a limit order).");
  if (entry === "half") out.push("The entry waits for price to come back to the middle of the confirmation move (a limit order).");
  if (!out.length && !String(c.set || "").includes("=")) out.push("An estimate from the history: it has to be built as a setting before it can go live.");
  return out;
}
function compareHtml(c, ctl, days) {
  const perDay = (n) => (Number.isFinite(n) && days ? (n / days).toFixed(1) : "-");
  const row = (k, a, b, better) => `<tr><th scope="row">${k}</th><td class="num">${a}</td><td class="num ${better === true ? "pos" : better === false ? "neg" : ""}">${b}</td></tr>`;
  return `<table class="idea-cmp"><thead><tr><th scope="col"></th><th scope="col" class="num">Today's rules</th><th scope="col" class="num">With this idea</th></tr></thead><tbody>
    ${row("R per trade", pr2(ctl.exp), pr2(c.exp), c.exp > ctl.exp)}
    ${row("Win rate", pct0(ctl.winRate), pct0(c.winRate), null)}
    ${row("Trades a day, 15 coins", perDay(ctl.trades), perDay(c.trades), null)}</tbody></table>`;
}
function checksHtml(c) {
  const chip = (ok, text) => `<li class="${ok ? "ok" : "no"}"><span aria-hidden="true">${ok ? "✓" : "✗"}</span>${text}</li>`;
  return `<ul class="idea-checks">${chip(c.blocksWon >= 3, `better in ${c.blocksWon} of 4 periods`)}${chip(c.holdoutGain >= 0, `older years ${pr2(c.holdoutGain)} a trade`)}${chip(Number.isFinite(c.recentR) && c.recentR >= 0, `last 90 days ${pr2(c.recentR)} a trade`)}</ul>`;
}
function ideaHtml(c, decided, ctl, days) {
  const [label, tone] = VERDICT[c.verdict] || [c.verdict, ""], applicable = String(c.set || "").includes("=");
  const done = decided ? `<p class="idea-done ${decided.verdict === "valid" ? "pos" : ""}">${decided.verdict === "valid" ? "You marked it valid" + (decided.applied ? ", it is live." : ".") : "You marked it not valid"}${decided.note ? ` "${esc(decided.note)}"` : ""}</p>` : "";
  if (c.verdict === "error") return `<li class="idea"><div class="idea-head"><span class="pr-verdict neg">Error</span><b>${esc(c.name)}</b></div><p class="idea-nums">${esc(c.error || "")}</p></li>`;
  return `<li class="idea" data-name="${esc(c.name)}" data-set="${esc(c.set || "")}">
    <div class="idea-head"><span class="pr-verdict ${tone}">${label}</span><h4>${esc(ideaName(c))}</h4></div>
    <div class="idea-grid">
      <div><p class="idea-lbl">What changes</p><ul class="idea-changes">${ideaChanges(c).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${checksHtml(c)}</div>
      <div>${compareHtml(c, ctl, days)}</div>
    </div>${done}
    <div class="idea-tools">${applicable ? `<button type="button" class="btn" data-ex="1">Show real examples</button><button type="button" class="btn" data-try="1">Try it in Backtest</button>` : ""}</div>
    <div class="idea-ex" hidden></div>
    <details class="idea-decide" ${c.verdict === "ready" && !decided ? "open" : ""}><summary>Your decision</summary>
      <label class="idea-note">Your note<textarea rows="2" placeholder="Why it is or is not valid (needed for Not valid)"></textarea></label>
      <div class="idea-actions"><button type="button" class="btn primary" data-dec="valid" ${applicable ? "" : 'disabled title="An estimate: it is built as a detector setting and tested first"'}>Valid, apply</button><button type="button" class="btn" data-dec="not-valid">Not valid</button><span class="form-note" role="status"></span></div>
    </details>
  </li>`;
}
// the agent's "In one line", pulled from its findings
function oneLine(md) {
  const m = /##\s*In one line\s*\n+([^\n#][^\n]*)/i.exec(String(md || ""));
  return m ? m[1].trim() : "";
}
let nightOpen = null, nightData = null;
const REPORT_NAME = { corrections: "AI corrections under test", coins: "Coins", "improvement-study": "Improvement study", evolve: "Evolution (the strategies it found)", patterns: "Patterns (follow these, leave these out)", "edge-search": "Edge search", "audit-journal": "Journal check against the candles", review: "Journal review", "ranking-check": "Trust ranking on trades it never saw", "condition-study": "Market conditions", "stop-target-study": "Stops and targets" };
async function openNight(date) {
  nightOpen = date;
  setText($("nightTitle"), `Nightly run, ${shortDay(date)}`);
  setHTML($("nightBody"), `<p class="pr-empty">Loading...</p>`);
  if (!$("nightDialog").open) $("nightDialog").showModal();
  let n = {};
  try {
    const res = await fetch(`/api/nightly?date=${encodeURIComponent(date)}`, { cache: "no-store" });
    if (!res.ok) { setHTML($("nightBody"), `<p class="pr-empty">The server could not load this night (${res.status}). If it has been running since before the last update, restart it: <code>npm run dev</code>.</p>`); return; }
    n = await res.json();
  } catch (e) { setHTML($("nightBody"), `<p class="pr-empty">The server is not reachable. Start it with <code>npm run dev</code>.</p>`); return; }
  nightData = n;
  const decisions = (progressData && progressData.decisions) || [], dec = (name) => decisions.filter((d) => d.date === date && d.name === name).pop();
  const cands = (n.study && n.study.candidates) || [], top = cands.filter((c) => c.verdict === "ready" || c.verdict === "promising"), rest = cands.filter((c) => !top.includes(c));
  const ctl = (n.study && n.study.control) || {}, days = (n.study && n.study.days) || 700, line = oneLine(n.findings);
  const pt = n.patterns || null, lessons = (pt && pt.lessons) || {};
  const lessonStrip = Object.keys(lessons).length ? `<div class="night-lessons">${["good", "slop", "improvable", "normal"].filter((k) => lessons[k]).map((k) => `<button type="button" class="nl nl-${k}" data-lesson="${k}"><b>${lessons[k].n}</b> ${esc(k === "improvable" ? "Improvable" : lessons[k].label)}<span class="${lessons[k].sum >= 0 ? "pos" : "neg"}">${pr2(lessons[k].sum)}</span></button>`).join("")}</div>` : "";
  const readyTop = top.filter((c) => c.verdict === "ready").slice(0, 3), otherIdeas = cands.filter((c) => !readyTop.includes(c));
  // a night made with older rules: its verdict and patterns describe those rules, not today's
  const nightEngine = (pt && pt.engineVersion) || (n.study && n.study.engineVersion) || null, nowEngine = NexusDetector.ENGINE_VERSION;
  const stale = nightEngine !== nowEngine;
  const staleNote = stale ? `<p class="night-stale" role="note"><b>Made with older rules${nightEngine ? ` (engine ${esc(nightEngine)})` : ""}.</b> The live rules changed since (engine ${esc(nowEngine)}), so this report describes the old rules. Run the research tools again by hand to judge the new ones; nothing runs on a schedule any more.</p>` : "";
  setHTML($("nightBody"), `
    ${staleNote}
    ${line ? `<p class="night-line${stale ? " is-stale" : ""}">${esc(line)}</p>` : ""}
    ${lessonStrip ? `<h3 class="night-h">Your journal by lesson</h3>${lessonStrip}` : ""}
    ${pt && !pt.follow.length ? `<h3 class="night-h">Follow these</h3><p class="pr-empty">No market picture made money in both years${pt.slop[0] && pt.slop[0].older ? "" : " this year"}. Trade only what the Cockpit shows.</p>` : ""}
    ${pt && pt.follow.length ? `<h3 class="night-h">Follow these</h3><p class="pr-sub">${pt.follow[0].older ? "Market pictures that made money in the last year and in the year before." : "The market pictures that made money this year."} A pattern marked "not live" belongs to a setup the Cockpit does not trade today.</p><div class="pat-list">${pt.follow.slice(0, 3).map((g) => patternHtml(g, "follow")).join("")}</div>` : ""}
    ${pt && pt.slop.length ? `<h3 class="night-h">Leave these out</h3><p class="pr-sub">The slop: the setup was there, but in this market picture it lost money${pt.slop[0].older ? " in both years" : ""}.</p><div class="pat-list">${pt.slop.slice(0, 3).map((g) => patternHtml(g, "slop")).join("")}</div>` : ""}
    ${n.coins && n.coins.coins ? coinsHtml(n.coins) : ""}
    <h3 class="night-h">Ideas for your decision</h3>
    ${readyTop.length ? `<ul class="ideas">${readyTop.map((c) => ideaHtml(c, dec(c.name), ctl, days)).join("")}</ul>` : `<p class="pr-empty">No idea passed every check tonight. Nothing changes.</p>`}
    ${otherIdeas.length ? `<details class="night-rest"><summary>${otherIdeas.length} other ideas</summary><ul class="ideas">${otherIdeas.map((c) => ideaHtml(c, dec(c.name), ctl, days)).join("")}</ul></details>` : ""}
    ${n.findings ? `<details class="night-rest"><summary>The agent's notes</summary><div class="md">${mdLite(n.findings)}</div></details>` : ""}
    ${Object.keys(n.reports || {}).length ? `<details class="night-rest"><summary>All reports</summary>${Object.entries(n.reports).map(([k, v]) => `<details class="night-rest"><summary>${esc(REPORT_NAME[k] || k)}</summary><div class="md">${mdLite(v)}</div></details>`).join("")}</details>` : ""}`);
}
// Each coin: when it moves, how its sweeps did per year, its best and worst killzone (only when both halves of the history agree).
function coinsHtml(cs) {
  const KZ = { London: "London", NYAM: "NY AM", NYPM: "NY PM" }, hh = (h) => String(h).padStart(2, "0") + ":00";
  const r = (x, n) => (n ? `<span class="${x >= 0 ? "pos" : "neg"}">${pr2(x)}</span>` : '<span class="muted">-</span>');
  const mins = (m) => (m === null || m === undefined ? "-" : m < 90 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`);
  const rows = cs.coins.map((c) => `<tr><th scope="row">${esc(c.coin)}</th><td>${c.busiest.slice(0, 2).map((b) => hh(b.hour)).join(", ")}</td>${c.years.map((y) => `<td class="num">${r(y.r, y.n)}</td>`).join("")}<td class="num">${c.live.n ? `${r(c.live.r, c.live.n)} <span class="muted">(${c.live.n})</span>` : '<span class="muted">-</span>'}</td><td>${c.bestKz ? esc(KZ[c.bestKz]) : '<span class="muted">-</span>'}</td><td>${c.worstKz ? esc(KZ[c.worstKz]) : '<span class="muted">-</span>'}</td><td class="num">${mins(c.minutesToTarget)} / ${mins(c.minutesToStop)}</td></tr>`).join("");
  return `<h3 class="night-h">Coins</h3><p class="pr-sub">How each coin behaved: its busiest hours (Berlin), every sweep per year (R a trade, newest first), the trades the live rule would have taken, and its best and worst killzone when the last two years and the two before agree. The trust ranking learns each coin in each killzone.</p>
    <div class="coins-wrap"><table class="coins"><thead><tr><th scope="col">Coin</th><th scope="col">Moves most</th><th scope="col" class="num">Last year</th><th scope="col" class="num">Year 2</th><th scope="col" class="num">Year 3</th><th scope="col" class="num">Year 4</th><th scope="col" class="num">Live rule</th><th scope="col">Best</th><th scope="col">Worst</th><th scope="col" class="num">To target / stop</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
// A pattern: its words, its numbers, the market table at the entry of its latest trade, and that trade to open.
function patternHtml(g, kind) {
  const ex = g.example, key = "pat|" + ex.coin + "|" + ex.key;
  exRows.set(key, Object.assign(NexusScan.toUi(Object.assign({}, ex, { rewardR: Math.abs(ex.target - ex.entry) / Math.abs(ex.entry - ex.stop) }), ex.coin, readLiveInputs()), { backtest: true, key }));
  const arrow = (v) => (v === 1 ? '<span class="pos">&#9650;</span>' : v === -1 ? '<span class="neg">&#9660;</span>' : v === 0 ? '<span class="flat">&#9670;</span>' : '<span class="muted">-</span>');
  const table = `<table class="pat-table" aria-label="The market at the entry, seen from the trade: green with it, red against it"><thead><tr><th></th><th>Swing</th><th>Internal</th><th>EMA</th></tr></thead><tbody>${Object.entries(ex.table).map(([tf, v]) => `<tr><th scope="row">${tf}</th>${v.map((x) => `<td>${arrow(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const live = g.live === undefined ? "" : `<span class="pat-live${g.live ? " on" : ""}">${g.live ? "live" : "not live"}</span>`;
  const counts = Number.isFinite(g.wins) ? `, ${g.wins} won, ${g.losses} lost` : "";
  const older = g.older && g.older.n ? `<p class="pat-older">The year before: <b class="${g.older.mean >= 0 ? "pos" : "neg"}">${pr2(g.older.mean)}</b> a trade, ${g.older.n} trades</p>` : "";
  const exWord = kind === "follow" ? "Latest win" : "Latest loss";
  return `<div class="pat pat-${kind}">
    <div class="pat-main">
      <p class="pat-text">${live}${esc(g.text.replace(/^./, (c) => c.toUpperCase()))}.</p>
      <p class="pat-nums">Last year: <b class="${g.mean >= 0 ? "pos" : "neg"}">${pr2(g.mean)}</b> a trade, win rate ${pct0(g.win)}, ${g.n} trades${counts}</p>
      ${older}
      ${kind === "slop" && g.better.length ? `<p class="pat-better"><b>Better:</b> ${esc(g.better.join("; "))}.</p>` : ""}
      <button type="button" class="pat-ex" data-exk="${esc(key)}"><span class="pat-ex-k">${exWord}</span><b>${esc(ex.coin)} ${ex.dir === 1 ? "long" : "short"}</b><span class="muted">${esc(fmtBerlin(ex.time))}</span><span class="${ex.outcome === "win" ? "pos" : "neg"}">${ex.outcome === "win" ? "Take profit" : "Stop loss"} ${pr2(ex.rMultiple)}</span><span class="pat-ex-open">Open the chart</span></button>
    </div>
    ${table}
  </div>`;
}

// ---- real examples: the idea on the last six months of all 15 coins, the most recent trades it would have taken
const exRows = new Map();
function miniChart(bars, r) {
  if (bars.length < 5) return `<p class="pr-empty">No candles for this trade.</p>`;
  const W = 280, H = 120, lo = Math.min(...bars.map((b) => b.low), r.stop, r.target), hi = Math.max(...bars.map((b) => b.high), r.stop, r.target);
  const x = (i) => 4 + (i / (bars.length - 1)) * (W - 8), y = (p) => 4 + ((hi - p) / (hi - lo || 1)) * (H - 8), bw = Math.max(1, (W - 8) / bars.length * 0.6);
  const ei = bars.findIndex((b) => b.time >= r.time), xi = r.resolvedTime ? bars.findIndex((b) => b.time >= r.resolvedTime) : bars.length - 1;
  const ex = x(Math.max(0, ei)), xx = x(xi < 0 ? bars.length - 1 : xi);
  const box = (a, b, cls) => `<rect x="${ex}" y="${Math.min(y(a), y(b))}" width="${Math.max(2, xx - ex)}" height="${Math.abs(y(a) - y(b))}" class="${cls}"/>`;
  const candles = bars.map((b, i) => { const up = b.close >= b.open; return `<line x1="${x(i)}" x2="${x(i)}" y1="${y(b.high)}" y2="${y(b.low)}" class="mc-wick"/><rect x="${x(i) - bw / 2}" y="${y(Math.max(b.open, b.close))}" width="${bw}" height="${Math.max(1, Math.abs(y(b.open) - y(b.close)))}" class="${up ? "mc-up" : "mc-down"}"/>`; }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="mini-chart" role="img" aria-label="${esc(r.coin)} ${r.dir === 1 ? "long" : "short"}, ${r.outcome === "win" ? "take profit" : "stop loss"}">${box(r.entry, r.target, "mc-tp")}${box(r.entry, r.stop, "mc-sl")}${candles}<line x1="${ex}" x2="${xx}" y1="${y(r.entry)}" y2="${y(r.entry)}" class="mc-entry"/></svg>`;
}
async function showExamples(li) {
  const box = li.querySelector(".idea-ex");
  box.hidden = false; setHTML(box, `<p class="pr-empty">Running the idea on the last six months of all 15 coins...</p>`);
  try {
    const res = await fetch("/api/backtest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ coins: "all", days: 180, set: li.dataset.set }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setHTML(box, `<p class="pr-empty">${esc(data.message || "The server could not run it.")}</p>`); return; }
    const done = data.trades.filter((t) => t.outcome === "win" || t.outcome === "loss").sort((a, b) => b.time - a.time);
    if (!done.length) { setHTML(box, `<p class="pr-empty">No trade in the last six months.</p>`); return; }
    const wins = done.filter((t) => t.outcome === "win"), losses = done.filter((t) => t.outcome === "loss");
    const pick = wins.slice(0, 2).concat(losses.slice(0, 1)).sort((a, b) => b.time - a.time);
    const exp = done.reduce((a, t) => a + t.rMultiple, 0) / done.length;
    const opts = readLiveInputs();
    setHTML(box, `<p class="idea-nums">Last six months: ${done.length} trades, win rate ${pct0(wins.length / done.length)}, ${pr2(exp)} a trade. The two latest wins and the latest loss:</p><div class="ex-list">${pick.map((t) => {
      const row = Object.assign(NexusScan.toUi(t, t.coin, opts), { backtest: true, key: "ex|" + t.coin + "|" + t.key });
      exRows.set(row.key, row);
      return `<button type="button" class="ex-card" data-exk="${esc(row.key)}"><span class="ex-head"><b>${esc(t.coin)} ${t.dir === 1 ? "long" : "short"}</b><span class="${t.outcome === "win" ? "pos" : "neg"}">${t.outcome === "win" ? "Take profit" : "Stop loss"} ${pr2(t.rMultiple)}</span></span><span class="ex-sub">${esc(STYLE_WORDS[t.styleId] ? STYLE_WORDS[t.styleId].replace(/s$/, "") : t.pattern)}, ${esc(SESS_NAME[t.sess] || t.sess)}, ${esc(fmtBerlin(t.time + (t.execTf === "m5" ? 300000 : 900000)))}</span><span class="ex-chart" data-chart="${esc(row.key)}"><span class="pr-empty">Loading the chart...</span></span></button>`;
    }).join("")}</div>`);
    for (const t of pick) {
      const key = "ex|" + t.coin + "|" + t.key, end = (t.resolvedTime || t.time) + 3 * 3600000;
      storeCandles(t.coin, "15m", t.time - 8 * 3600000, end, false).then((d) => { const el = box.querySelector(`[data-chart="${CSS.escape(key)}"]`); if (el) setHTML(el, miniChart(d.bars, t)); }).catch(() => {});
    }
  } catch (e) { setHTML(box, `<p class="pr-empty">Could not run it: ${esc(e.message)}</p>`); }
}
function tryInBacktest(li) {
  $("nightDialog").close();
  if (typeof useBacktestIdea === "function") useBacktestIdea({ name: ideaName({ name: li.dataset.name, set: li.dataset.set }), set: li.dataset.set });
  $("tabBacktestBtn").click();
}

async function decide(li, verdict) {
  const note = li.querySelector("textarea").value.trim(), status = li.querySelector(".form-note");
  if (verdict === "not-valid" && !note) { setText(status, "Write a few words on why it is not valid."); li.querySelector("textarea").focus(); return; }
  setText(status, "Saving...");
  try {
    const res = await fetch("/api/decision", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: nightOpen, name: li.dataset.name, set: li.dataset.set, verdict, note }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setText(status, data.message || data.error || "Could not save."); return; }
    if (verdict === "valid" && data.approved) NexusDetector.applyApproved(data.approved); // the next scan uses it
    toast(verdict === "valid" ? `Applied: ${li.dataset.name}` : "Saved as not valid");
    progressData = null; await loadProgress(); openNight(nightOpen);
  } catch (e) { setText(status, "Could not save: " + e.message); }
}
$("nightBody").addEventListener("click", (e) => {
  const b = e.target.closest("[data-dec]"); if (b) { decide(b.closest(".idea"), b.dataset.dec); return; }
  if (e.target.closest("[data-ex]")) { showExamples(e.target.closest(".idea")); return; }
  if (e.target.closest("[data-try]")) { tryInBacktest(e.target.closest(".idea")); return; }
  const card = e.target.closest("[data-exk]"); if (card && exRows.has(card.dataset.exk)) { openDetail(exRows.get(card.dataset.exk)); return; }
  const ls = e.target.closest("[data-lesson]");
  if (ls) { $("nightDialog").close(); location.hash = `#view=history&lesson=${ls.dataset.lesson}`; }
});

// The AI review on Progress (only when it is on): how good its opinions have been, each measure on its own, and the corrections
// under test. Advisory: nothing here is live; a correction needs a research run (by hand, no automatic schedule) and your Valid.
function aiProgressHtml() {
  if (typeof ai === "undefined" || !ai.enabled) return "";
  const q = NexusAiReview.qualityOf({ reviews: ai.reviews, postTrade: ai.post, corrections: ai.corr, decisions: ai.dec, research: ai.res });
  const pct = (x) => (Number.isFinite(x) ? Math.round(x * 100) + "%" : "-");
  const dec = ["take", "watch", "skip", "review"].map((d) => { const b = q.preEntry.byDecision[d]; const why = Object.entries(b.lossesBy).map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`).join(", "); return `<tr><th scope="row">${esc(d[0].toUpperCase() + d.slice(1))}</th><td class="num">${b.n}</td><td class="num">${b.wins}</td><td class="num${prTone(b.avgR)}">${pr2(b.avgR)}</td><td>${esc(why || "-")}</td></tr>`; }).join("");
  const conf = q.preEntry.confidence.map((c) => `${Math.round(c.from * 100)} to ${Math.round(c.to * 100)}%: ${c.n ? `${pr2(c.avgR)} (${c.n})` : "-"}`).join(" · ");
  const items = Object.values(ai.res || {}).map((r) => `<li class="pr-imp"><div class="pr-imp-head"><span class="pr-imp-kind">${esc(r.status || "")}</span><b>${esc(r.text || r.condition || r.key)}</b></div><p>Kept ${r.cases ? r.cases.kept : 0} (automatic ${r.cases ? r.cases.auto : 0}, manual ${r.cases ? r.cases.manual : 0}), rejected ${r.cases ? r.cases.rejected : 0}.${r.test ? ` Control ${pr2(r.test.control.r)} (${r.test.control.trades} trades), candidate ${pr2(r.test.candidate.r)} (${r.test.candidate.trades} trades), holdout ${pr2(r.test.holdout.candidate)}, recent 90 days ${r.test.recent ? pr2(r.test.recent.candidate) : "-"}.` : ""}</p></li>`).join("");
  return `<section class="pr-card" aria-labelledby="prAiH"><h3 id="prAiH">AI review</h3><p class="pr-sub">Advisory only. Claude can never change a rule, a stop, a target or the risk; a kept correction is tested at night and still needs your Valid.</p>
    <div class="tbl-wrap" role="region" tabindex="0" aria-label="AI review table"><table class="pr-table"><caption class="sr">Pre-entry opinions against the outcome</caption><thead><tr><th scope="col">Before entry</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Won</th><th scope="col" class="num">R a trade</th><th scope="col">Its losses, by the post-trade review</th></tr></thead><tbody>${dec}</tbody></table></div>
    <p class="pr-sub">Take by confidence: ${esc(conf)}. Unavailable before entry: ${pct(q.preEntry.unavailableRate)}, after a loss: ${pct(q.postLoss.unavailableRate)}.</p>
    <p class="pr-sub">After a loss: ${q.postLoss.reviewed} reviewed; you agreed with ${pct(q.postLoss.agreement)} of the corrections you decided. Corrections: ${q.corrections.proposed} proposed, ${pct(q.corrections.keptRate)} kept, ${pct(q.corrections.rejectedRate)} rejected, ${q.corrections.tested} tested, ${pct(q.corrections.keptSuccess)} of those passed or look promising.</p>
    ${items ? `<h4>Corrections under test</h4><ul class="pr-imps">${items}</ul>` : `<p class="pr-empty">No correction under test yet.</p>`}</section>`;
}
// ---- The killzone system against its four-year backtest (engine 2026-09-25-a, docs/cockpit.md "The killzone system").
// The trades the Cockpit found live are the forward test, whether you took them or not. After 20 closed trades a setup is on track
// while its R per trade stays inside the backtest range: the backtest average plus or minus two standard errors (1.6R a trade for
// a 2.5R target). Below the range means: look closer before trading it with real money. Nothing changes by itself.
const SYSTEM_EXPECT = [
  { id: "london-pullback", name: "London 1H pullback (research)", exp: 0.35, win: 0.35 },
  { id: "nyam-pullback", name: "NY AM pullback continuation", exp: 0.26, win: 0.33 },
  { id: "nypm-pullback", name: "NY PM pullback continuation", exp: 0.15, win: 0.32 },
];
// The three killzones side by side: what trades there and how the journal did there so far (forward record, R).
const KZ_BOARD = [{ id: "London", name: "London", when: "08:00 to 11:00" }, { id: "NYAM", name: "NY AM", when: "15:30 to 17:00" }, { id: "NYPM", name: "NY PM", when: "19:30 to 22:00" }];
function killzoneBoardHtml() {
  const jr = Object.values(typeof journalById !== "undefined" ? journalById : {}).filter((e) => e.status === "closed" && Number.isFinite(e.rMultiple) && !e.blockedBy);
  const cands = ((shadowData && shadowData.candidates) || []).filter((c) => c.live);
  const cards = KZ_BOARD.map((k) => {
    const mine = jr.filter((e) => e.sess === k.id), n = mine.length, sum = mine.reduce((a, e) => a + e.rMultiple, 0), win = n ? mine.filter((e) => e.rMultiple > 0).length / n : null;
    const rules = [].concat(SYSTEM_EXPECT.filter((x) => x.name.startsWith(k.name + " ") && !/research/.test(x.name)).map((x) => ({ name: x.name, tag: "tested on four years" })), cands.filter((c) => String(c.label).startsWith(k.name + ",")).map((c) => ({ name: c.livePattern || c.label, tag: "provisional" })));
    const list = rules.length ? rules.map((r) => `<li>${esc(r.name)} <span class="muted">${esc(r.tag)}</span></li>`).join("") : '<li class="muted">No live rule</li>';
    return `<article class="pr-kz"><h4>${esc(k.name)} <span class="muted">${esc(k.when)} Berlin</span></h4><p class="pr-kz-r${prTone(sum).trim() ? " " + prTone(sum).trim() : ""}">${n ? pr2(sum) : "-"}</p><p class="muted">${n ? `${n} closed, win rate ${pct0(win)}, ${pr2(sum / n)} a trade` : "no closed trades yet"}</p><ul>${list}</ul></article>`;
  }).join("");
  return `<section class="pr-card" aria-labelledby="prKzH"><h3 id="prKzH">The three killzones</h3><p class="pr-sub">What trades in each killzone and what the journal made there so far.</p><div class="pr-kzs">${cards}</div></section>`;
}

function systemScoreHtml() {
  const all = Object.values(typeof journalById !== "undefined" ? journalById : {}).filter((e) => e.source === "auto" && e.snapshot && e.snapshot.setupId && !e.blockedBy);
  const rows = SYSTEM_EXPECT.map((x) => {
    const mine = all.filter((e) => e.snapshot.setupId === x.id), done = mine.filter((e) => e.status === "closed" && Number.isFinite(e.rMultiple));
    const n = done.length, sum = done.reduce((a, e) => a + e.rMultiple, 0), exp = n ? sum / n : null, win = n ? done.filter((e) => e.rMultiple > 0).length / n : null;
    const band = n ? 2 * 1.6 / Math.sqrt(n) : null, lo = n ? x.exp - band : null, hi = n ? x.exp + band : null;
    const verdict = n < 20 ? `Too few trades to judge yet (${n} of 20)` : exp < lo ? "Below the backtest range: look closer before trusting it" : exp > hi ? "Above the backtest range" : "On track";
    const tone = n < 20 ? "" : exp < lo ? " neg" : " pos";
    return `<tr><th scope="row">${esc(x.name)}</th><td class="num">${mine.length - n}</td><td class="num">${n}</td><td class="num">${n ? pct0(win) : "-"} <span class="muted">(${pct0(x.win)})</span></td><td class="num${prTone(exp)}">${n ? pr2(exp) : "-"} <span class="muted">(${pr2(x.exp)})</span></td><td class="num${prTone(sum)}">${n ? pr2(sum) : "-"}</td><td class="${tone.trim()}">${esc(verdict)}${n && n >= 20 ? ` <span class="muted">(range ${pr2(lo)} to ${pr2(hi)})</span>` : ""}</td></tr>`;
  }).join("");
  return `<section class="pr-card" aria-labelledby="prSysH"><h3 id="prSysH">The killzone system, live against its backtest</h3><p class="pr-sub">Every trade the Cockpit found, taken or not. In brackets: what the four-year backtest expects per trade at 2.5R. Treat the brackets as a claim to check against your own results, not as a guarantee.</p><div class="tbl-wrap" role="region" tabindex="0" aria-label="Killzone system table"><table class="pr-table"><thead><tr><th scope="col">Setup</th><th scope="col" class="num">Running</th><th scope="col" class="num">Closed</th><th scope="col" class="num">Win rate</th><th scope="col" class="num">R a trade</th><th scope="col" class="num">Total</th><th scope="col">Verdict</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}


// The provisional research candidates and their forward record (tools/shadow.js writes data/shadow.json, /api/shadow serves it).
function shadowHtml() {
  const cands = (shadowData && shadowData.candidates) || [];
  if (!cands.length) return `<section class="pr-card" aria-labelledby="prShH"><h3 id="prShH">Provisional candidates, forward record</h3><p class="pr-sub">Not running. Start the recorder with <code>npm run shadow</code>; it records each frozen candidate on live candles with the backtest code and never touches the journal.</p></section>`;
  const ev = (e) => (e ? `${pr2(e.avgR)} on ${e.settled}` : "not read");
  const rows = cands.map((c) => {
    const f = c.forward || {}, e = c.evidence || {}, cell = (x) => (x ? `<td class="num${prTone(x.avgR)}">${pr2(x.avgR)} <span class="muted">${x.settled}</span></td>` : `<td class="num muted">not read</td>`);
    const fwd = `${f.closed || 0} closed${f.avgR === null || f.avgR === undefined ? "" : ` <span class="${prTone(f.avgR).trim()}">${esc(pr2(f.avgR))}</span>`}<br><span class="muted">${f.waiting || 0} waiting, ${f.open || 0} open, ${f.cancelled || 0} not filled</span>`;
    return `<tr><th scope="row">${esc(c.label)}${c.live ? ' <span class="evidence ev-provisional">Live in Forward Testing</span>' : ' <span class="muted">(recorded only)</span>'}<br><span class="muted">${esc(c.specId)}</span></th>${cell(e.development)}${cell(e.oldYears2018to2019)}${cell(e.time2020to2022)}${cell(e.newCoins)}<td class="num">${fwd}</td></tr>`;
  }).join("");
  const when = shadowData.updatedAt ? new Date(shadowData.updatedAt).toLocaleString("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  return `<section class="pr-card" aria-labelledby="prShH"><h3 id="prShH">Provisional candidates, forward record</h3><p class="pr-sub">Ideas the research settled on: positive in most of the history read, but none has passed every check yet. The ones marked live are offered as setups in Forward Testing, one per killzone; all are recorded on live Kraken candles with the same code as the backtest, from ${esc(dayOf(shadowData.startedAt))}${when ? `, updated ${esc(when)} Berlin` : ""}. Judge each on at least 30 closed trades.</p><div class="tbl-wrap" role="region" tabindex="0" aria-label="Provisional candidates table"><table class="pr-table"><thead><tr><th scope="col">Candidate</th><th scope="col">Dev 2022 to 2026</th><th scope="col">2018 to 2019</th><th scope="col">2020 to 2022</th><th scope="col">Other coins</th><th scope="col">Forward</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

function renderProgress() {
  const box = $("progressBody");
  if (!box) return;
  if (!progressData) { setHTML(box, `<p class="pr-empty">Loading...</p>`); loadProgress(); return; }
  const trades = progressTrades(), imps = (progressData.improvements || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const snaps = (progressData.progress || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date))), last = snaps[snaps.length - 1];
  
  const sum = (l) => l.reduce((a, t) => a + t.r, 0), take = trades.filter((t) => t.take);
  const tile = (k, v, cls, sub) => `<div class="stat"><span class="k">${k}</span><b class="v${cls || ""}">${v}</b>${sub ? `<span class="s">${sub}</span>` : ""}</div>`;
  const tiles = [
    tile("Journal result", pr2(sum(trades)), prTone(sum(trades)), `${trades.length} closed trades`),
    tile("Every setup on history", last ? pr2(last.backtest.netR) : "-", last ? prTone(last.backtest.netR) : "", last ? `per trade, ${last.backtest.trades} trades, win rate ${pct0(last.backtest.winRate)}` : "run a research tool to fill this in"),
  ].join("");
  const impItems = imps.map((i) => `<li class="pr-imp"><div class="pr-imp-head"><span class="pr-imp-kind">${i.changed ? "Changed" : "Tested, kept as is"}</span><b>${esc(i.title)}</b><span class="pr-imp-date">${esc(shortDay(i.date))}, engine ${esc(i.engineVersion || "")}</span></div>${i.what ? `<p>${esc(i.what)}</p>` : ""}<p class="pr-why">${esc(i.why || "")}</p></li>`).join("");
  setHTML(box, `
    <div class="bt-stats pr-tiles">${tiles}</div>
    ${killzoneBoardHtml()}
    ${systemScoreHtml()}
    <section class="pr-card" aria-labelledby="prChartH"><h3 id="prChartH">Your journal over time</h3><p class="pr-sub">Your result in R.</p>${progressChart(trades, imps.filter((i) => i.changed))}</section>
    <section class="pr-card" aria-labelledby="prLiveH"><h3 id="prLiveH">What was tested and changed</h3><p class="pr-sub">A log of facts. Nothing here changes a rule by itself, and no rule is changed from this page.</p>${impItems ? `<ul class="pr-imps">${impItems}</ul>` : `<p class="pr-empty">Nothing logged yet.</p>`}</section>
    ${shadowHtml()}
    <section class="pr-card" aria-labelledby="prResH"><h3 id="prResH">Research status</h3><p class="pr-sub">You run the research tools yourself, by hand, whenever you want; nothing runs on its own. Every idea is tested on real history and has to pass on two separate stretches of data it has never seen before it counts as proven. NY AM and NY PM run a setup proven that way, across four full years. London runs a promising setup: it beats what it replaced on every measure, but it has only passed one of the two checks so far, not both, so it counts as promising, not proven. The forward record (your real trades) is the final word on all three. Full detail and every idea tried, including the ones that did not work: docs/cockpit.md.</p></section>
    ${aiProgressHtml()}`);
}
const openRun = (e) => { const tr = e.target.closest("tr.pr-run"); if (tr) openNight(tr.dataset.night); };
$("progressBody").addEventListener("click", openRun);
$("progressBody").addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.closest("tr.pr-run")) { e.preventDefault(); openRun(e); } });
