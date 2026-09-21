// Shared UI pieces: formatting, toast, clipboard, row model, the keyed table component and the shared trade columns.
// Loaded after engine.js, zones.js, killzones.js, setups.js and live.js.

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const TF_MS_UI = { "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 };
const FRESH_MS = 60 * 60000;
const SESS_NAME = { London: "London", NYAM: "NY AM", NYPM: "NY PM", Asia: "Asia" };

const dtfCache = new Map();
const berlinFmt = (ms, o) => { const k = JSON.stringify(o || {}); let f = dtfCache.get(k); if (!f) { f = new Intl.DateTimeFormat("en-GB", Object.assign({ timeZone: "Europe/Berlin" }, o)); dtfCache.set(k, f); } return f.format(ms); };
const nfCache = new Map();
function nf(min, max, group, sign) {
  const k = [min, max, group ? 1 : 0, sign || ""].join("|"); let f = nfCache.get(k);
  if (!f) { f = new Intl.NumberFormat("en-US", { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: !!group, signDisplay: sign || "auto" }); nfCache.set(k, f); }
  return f;
}
const fmtNum = (n, d, group) => nf(d, d, group).format(n);
const fmtBerlin = (ms) => berlinFmt(ms, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const berlinHM = (ms) => berlinFmt(ms, { hour: "2-digit", minute: "2-digit" });
const berlinDay = (ms) => berlinFmt(ms, { day: "2-digit", month: "2-digit" });
const fmtUsd = (n) => (n >= 0 ? "+$" : "-$") + nf(0, 0, true).format(Math.abs(n));
const fmtR = (n) => nf(2, 2, false, "always").format(n) + "R";

// Decimals for a price, never scientific notation. The same coin always gets the same decimals.
function priceDecimals(p) {
  const a = Math.abs(p);
  return a >= 1000 ? 2 : a >= 10 ? 3 : a >= 1 ? 4 : a >= 0.1 ? 5 : 6;
}
const fmtPrice = (p) => (Number.isFinite(p) ? fmtNum(p, priceDecimals(p)) : "-");
const fmtSize = (s) => (Number.isFinite(s) ? fmtNum(s, s >= 100 ? 1 : s >= 1 ? 3 : 5) : "-");
const pct = (a, b) => fmtNum((Math.abs(a - b) / b) * 100, 2) + "%";

// Berlin wall clock string for an input[type=datetime-local], and back.
function berlinInputValue(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
function berlinInputToMs(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v || "");
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let guess = wall;
  for (let i = 0; i < 2; i++) guess = wall - (Date.parse(berlinInputValue(guess) + ":00Z") - guess);
  return guess;
}

// ---------------------------------------------------------------- toast and clipboard
let toastTimer = null;
// Screen readers get the message from a polite live region that is always in the page. The visible toast is a popover, so it also shows above open dialogs.
function announce(msg) { const a = $("announcer"); a.textContent = ""; setTimeout(() => { a.textContent = msg; }, 40); }
function toast(msg, isError) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.toggle("error", !!isError);
  try { if (!t.matches(":popover-open")) t.showPopover(); } catch (e) { /* popover not supported: the announcer still speaks */ }
  announce(msg);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { try { t.hidePopover(); } catch (e) { /* already hidden */ } }, isError ? 4500 : 2200);
}
const icon = (id, cls) => `<svg class="ic${cls ? " " + cls : ""}" aria-hidden="true" focusable="false"><use href="#i-${id}"/></svg>`;

async function copyText(text, label) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { /* fall back to a textarea */ }
  if (!ok) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
    document.body.appendChild(ta); ta.select();
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
  }
  toast(ok ? `Copied ${label}` : "Could not copy, select the text by hand", !ok);
  return ok;
}

function tradeText(r) {
  const side = r.dir === 1 ? "LONG" : "SHORT";
  const lines = [`${r.coin} ${side}${r.grade && r.grade !== "-" ? " (" + r.grade + ")" : ""}`, `Entry: ${fmtPrice(r.entry)}`, `Stop loss: ${fmtPrice(r.stop)}`, `Take profit: ${fmtPrice(r.target)}`];
  if (Number.isFinite(r.rewardR)) lines.push(`Reward to risk: ${fmtNum(r.rewardR, 2)}R`);
  if (Number.isFinite(r.riskUsd)) lines.push(`Risk: $${fmtNum(r.riskUsd, 0, true)}` + (Number.isFinite(r.positionSize) ? ` (size ${fmtSize(r.positionSize)})` : ""));
  lines.push(`Style: ${r.pattern || "-"}`, `Killzone: ${SESS_NAME[r.sess] || r.sess || "-"}, ${fmtBerlin(confirmedAt(r))} Berlin`);
  return lines.join("\n");
}

// ---------------------------------------------------------------- row model
// A scanned setup is confirmed when its candle closes. A manual journal entry already holds the moment you entered.
const confirmedAt = (r) => (r.entryTime != null ? r.entryTime : r.time) + (r.exactEntry ? 0 : TF_MS_UI[r.tf] || 900000);
// The candle the trade was confirmed on, as a timestamp that falls inside that candle on any chart timeframe.
const markTime = (r) => (r.exactEntry ? (r.entryTime != null ? r.entryTime : r.time) : confirmedAt(r) - 1);

// One phrase for where a trade stands. journal is the saved journal entry when there is one.
function statusOf(r, journal, now) {
  if (r.pending) return { cls: "", text: "Waiting for confirmation" };
  if (journal && !(journal.source === "auto" && journal.status === "open")) { // an open auto entry is a detection, not a trade you took
    if (journal.status === "open") {
      if (r.outcome === "win" || r.outcome === "loss") return { cls: r.outcome, text: r.outcome === "win" ? "Taken, take profit reached" : "Taken, stop reached" }; // decided by closed candles, saved within a minute
      return r.touching ? { cls: "taken", text: r.touching === "stop" ? "Taken, at the stop now" : "Taken, at the target now" } : { cls: "taken", text: "Taken, running" };
    }
    const o = journal.outcome, name = o ? o[0].toUpperCase() + o.slice(1) : "Closed";
    const extra = (Number.isFinite(journal.rMultiple) ? " " + fmtR(journal.rMultiple) : "") + (Number.isFinite(journal.dollarResult) ? " " + fmtUsd(journal.dollarResult) : "");
    return { cls: o === "win" ? "win" : o === "loss" ? "loss" : "", text: name + extra };
  }
  if (r.skipped) return { cls: "faint", text: "Skipped: " + r.skipReason };
  if (r.backtest && r.outcome === "open") return { cls: "", text: "Still open" };
  if (r.outcome === "win") return { cls: "win", text: "Target hit" };
  if (r.outcome === "loss") return { cls: "loss", text: "Stop hit" };
  if (r.touching) return { cls: "faint", text: r.touching === "stop" ? "At the stop now" : "At the target now" };
  const left = FRESH_MS - (now - confirmedAt(r));
  if (left > 0) return { cls: "", text: `Fresh, ${Math.ceil(left / 60000)} min left` };
  return { cls: "faint", text: "Expired" };
}

const zoneVerb = (z) => (z.kind === "level" ? "Broke and held" : "Swept");
function zoneText(z, dir) {
  if (z.kind === "level") return `previous killzone ${dir === 1 ? "high" : "low"} at ${fmtPrice(dir === 1 ? z.lo : z.hi)}, broken to ${fmtPrice(dir === 1 ? z.hi : z.lo)}`;
  if (z.kind === "sweep") return `previous killzone ${dir === -1 ? "high" : "low"} at ${fmtPrice(dir === -1 ? z.lo : z.hi)}, swept to ${fmtPrice(dir === -1 ? z.hi : z.lo)}`;
  return `${z.kind === "OB" ? "order block" : "FVG"} on ${z.tf.toUpperCase()}, ${z.lo} to ${z.hi}`;
}
const levelOf = (z, dir) => (z.kind === "level" ? (dir === 1 ? z.lo : z.hi) : (dir === -1 ? z.lo : z.hi));

// Plain sentences that explain a trade.
function describe(r) {
  if (r.pending) return `${zoneVerb(r.zone)} the ${zoneText(r.zone, r.dir)}. Waiting for ${r.waitingFor}. The entry, stop and take profit appear when it confirms. The stop then goes just beyond the ${r.zone.kind === "level" ? "retest wick" : "sweep"} and the take profit is 1.5R.`;
  const z = r.zone;
  const why = !z ? "" : z.kind !== "level" && z.kind !== "sweep"
    ? `Entered from the ${zoneText(z, r.dir)} in the ${SESS_NAME[r.sess] || r.sess} killzone.`
    : z.kind === "level"
    ? `The ${SESS_NAME[r.sess]} killzone broke and held the ${zoneText(z, r.dir)}, came back to it, then a ${r.tf} CHoCH or BOS confirmed in the break direction. The stop is beyond the retest wick.`
    : `The ${SESS_NAME[r.sess]} killzone swept the ${zoneText(z, r.dir)}, then a ${r.tf} CHoCH closed back the other way. The stop is beyond the whole sweep.`;
  const facts = r.confluences && r.confluences.length ? `\nFacts at the entry: ${r.confluences.join(", ")}.` : "";
  return why + (r.scenario ? `\nKillzone so far: ${r.scenario}.` : "") + facts;
}

// ---------------------------------------------------------------- day groups: Today, Yesterday, then Fri 18 Sep
const DAY_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], DAY_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayKeyOf = (ms) => (Number.isFinite(ms) ? NexusJournal.berlinDayOf(ms) : "unknown");
function groupDayLabel(k) {
  if (k === "unknown") return "No date";
  const today = NexusJournal.berlinDayOf(Date.now());
  const yesterday = new Date(Date.parse(today + "T12:00:00Z") - 86400000).toISOString().slice(0, 10);
  if (k === today) return "Today";
  if (k === yesterday) return "Yesterday";
  const d = new Date(k + "T12:00:00Z");
  return `${DAY_WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${DAY_MONTHS[d.getUTCMonth()]}`;
}
// Which groups the trader folded is remembered on this computer, per list.
const collapsedGroups = (() => { try { return new Set(JSON.parse(localStorage.getItem("nexusGroups") || "[]")); } catch (e) { return new Set(); } })();
const saveCollapsed = () => { try { localStorage.setItem("nexusGroups", JSON.stringify([...collapsedGroups].slice(-200))); } catch (e) { /* storage blocked, the folds last until reload */ } };
function dayGroups(prefix, rerender) {
  const pre = () => (typeof prefix === "function" ? prefix() : prefix);
  return {
    of: (r) => { const k = dayKeyOf(confirmedAt(r)); return { key: pre() + "|" + k, label: groupDayLabel(k) }; },
    isCollapsed: (key) => collapsedGroups.has(key),
    toggle: (key) => { if (collapsedGroups.has(key)) collapsedGroups.delete(key); else collapsedGroups.add(key); saveCollapsed(); rerender(); },
  };
}
// n trades, and for the closed ones the total in R and in dollars. rows: every row of the list, so the totals stay right when only a page is drawn.
function dayStats(rows, group) {
  const out = new Map();
  for (const r of rows) {
    const k = group.of(r).key, s = out.get(k) || { n: 0, r: 0, usd: 0, closed: 0, hasUsd: false };
    s.n++;
    if ((r.outcome === "win" || r.outcome === "loss" || r.outcome === "breakeven") && Number.isFinite(r.rMultiple)) { s.closed++; s.r += r.rMultiple; if (Number.isFinite(r.dollarResult)) { s.usd += r.dollarResult; s.hasUsd = true; } }
    out.set(k, s);
  }
  return out;
}
function groupMetaHtml(s) {
  if (!s) return "";
  const tone = (n) => (n > 0 ? " pos" : n < 0 ? " neg" : "");
  let h = `<span class="chip"><b>${s.n}</b> ${s.n === 1 ? "trade" : "trades"}</span>`;
  if (s.closed) h += `<span class="chip"><b class="${tone(s.r).trim()}">${fmtR(s.r)}</b> closed</span>`;
  if (s.hasUsd) h += `<span class="chip"><b class="${tone(s.usd).trim()}">${fmtUsd(s.usd)}</b></span>`;
  return h;
}

// Where a trade came from. Sentence case, one short word, the title explains it.
function sourceInfo(r) {
  if (r.backtest) return { kind: "bt", label: "Backtest", title: "Simulated on past candles" };
  if (r.source === "auto") return { kind: "auto", label: "Auto", title: "Found by the scanner and saved automatically. It does not use your risk." };
  if (r.origin === "missed") return { kind: "missed", label: r.taken ? "Missed, taken" : "Missed", title: r.taken ? "A setup you spotted that the scanner missed, and you took it" : "A setup you spotted that the scanner missed, you did not take it" };
  if (r.source === "manual") return { kind: "taken", label: "Taken", title: "A trade you took" };
  return { kind: "scan", label: "Scanner", title: "Found by the scanner, not saved yet" };
}

// ---------------------------------------------------------------- keyed table
// cols: [{ id, label, cls, sort(row), cell(row, ctx) -> html }]. Rows keep their DOM node between renders, only cells whose text changed are touched.
function makeTable(table, cols, o) {
  o = o || {};
  if (o.caption) { const cap = document.createElement("caption"); cap.className = "sr"; cap.textContent = o.caption; table.appendChild(cap); }
  const thead = document.createElement("thead"), tbody = document.createElement("tbody");
  table.append(thead, tbody);
  const hr = document.createElement("tr");
  for (const c of cols) {
    const th = document.createElement("th");
    th.scope = "col"; if (c.cls) th.className = c.cls.replace(/mono/, "").trim();
    if (c.sort) { th.dataset.sort = c.id; th.setAttribute("aria-sort", "none"); th.innerHTML = `<button type="button" class="th-btn">${esc(c.label)}${icon("updown")}</button>`; }
    else th.textContent = c.label.length ? c.label : "Actions";
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  const ths = [...hr.children];
  let state = "", sortSig = "", emptyText = "";

  const skeleton = () => {
    tbody.textContent = "";
    for (let i = 0; i < 5; i++) { const tr = document.createElement("tr"); tr.className = "skel"; for (const c of cols) { const td = document.createElement("td"); td.innerHTML = `<span class="sk" style="width:${c.cls === "num" ? 48 : 64}%"></span>`; tr.appendChild(td); } tbody.appendChild(tr); }
  };
  const compare = (c, dir) => (a, b) => { const x = c.sort(a), y = c.sort(b); return dir * (typeof x === "string" ? x.localeCompare(y) : (x > y) - (x < y)); };

  function render(rows, ctx) {
    ctx = ctx || {};
    const s = ctx.sort ? ctx.sort.id + ctx.sort.dir : "";
    if (s !== sortSig) {
      sortSig = s;
      ths.forEach((th, i) => {
        if (!cols[i].sort) return;
        const on = ctx.sort && ctx.sort.id === cols[i].id, v = on ? (ctx.sort.dir > 0 ? "ascending" : "descending") : "none";
        th.setAttribute("aria-sort", v);
        th.querySelector("use").setAttribute("href", v === "ascending" ? "#i-up" : v === "descending" ? "#i-down" : "#i-updown");
      });
    }
    if (ctx.sort) { const c = cols.find((x) => x.id === ctx.sort.id); if (c && c.sort) rows = rows.slice().sort(compare(c, ctx.sort.dir)); }
    if (ctx.loading && !rows.length) { if (state !== "skeleton") { skeleton(); state = "skeleton"; } return; }
    if (!rows.length) {
      const txt = ctx.empty || "Nothing here";
      if (state !== "empty" || emptyText !== txt) { tbody.textContent = ""; const tr = document.createElement("tr"); tr.className = "empty"; tr.innerHTML = `<td colspan="${cols.length}">${esc(txt)}</td>`; tbody.appendChild(tr); state = "empty"; emptyText = txt; }
      return;
    }
    if (state !== "rows") { tbody.textContent = ""; state = "rows"; }
    // With groups on, a header row goes before the first row of each day. The list is sorted by time, so a day is one run of rows.
    const grouped = !!(o.group && ctx.grouped), items = [];
    if (grouped) {
      let cur = null;
      for (const r of rows) {
        const g = o.group.of(r);
        if (!cur || cur.key !== g.key) { cur = { key: g.key, label: g.label }; items.push({ g: cur }); }
        items.push({ r, gk: cur.key });
      }
    } else for (const r of rows) items.push({ r });
    const old = new Map(), oldG = new Map();
    for (const tr of tbody.children) { if (tr.dataset.k) old.set(tr.dataset.k, tr); else if (tr.dataset.g) oldG.set(tr.dataset.g, tr); }
    let cursor = tbody.firstElementChild;
    for (const it of items) {
      let tr;
      if (it.g) {
        tr = oldG.get(it.g.key);
        if (tr) oldG.delete(it.g.key); else { tr = document.createElement("tr"); tr.className = "grp"; tr.dataset.g = it.g.key; }
        const open = !o.group.isCollapsed(it.g.key);
        const html = `<td colspan="${cols.length}"><div class="grp-row"><button type="button" class="grp-toggle" data-group="${esc(it.g.key)}" aria-expanded="${open}">${icon("down", "sm")}<span class="grp-name">${esc(it.g.label)}</span></button><span class="grp-meta">${groupMetaHtml(ctx.groupStats && ctx.groupStats.get(it.g.key))}</span></div></td>`;
        if (tr._h !== html) { tr.innerHTML = html; tr._h = html; }
      } else {
        const r = it.r;
        tr = old.get(r.key);
        if (tr) old.delete(r.key);
        else {
          tr = document.createElement("tr"); tr.dataset.k = r.key; tr._c = [];
          for (const c of cols) { const td = document.createElement("td"); if (c.cls) td.className = c.cls; td.dataset.c = c.id; td.dataset.label = c.label; tr.appendChild(td); }
        }
        for (let i = 0; i < cols.length; i++) { const html = cols[i].cell(r, ctx); if (tr._c[i] !== html) { tr.children[i].innerHTML = html; tr._c[i] = html; } }
        const sel = r.key === ctx.selectedKey;
        if (tr.classList.contains("selected") !== sel) {
          tr.classList.toggle("selected", sel);
          const ob = tr.querySelector(".row-open"); if (ob) { if (sel) ob.setAttribute("aria-current", "true"); else ob.removeAttribute("aria-current"); }
        }
        const dim = !!(ctx.dim && ctx.dim(r)); if (tr.classList.contains("dim") !== dim) tr.classList.toggle("dim", dim);
        const folded = !!(it.gk && o.group.isCollapsed(it.gk)); if (tr.hidden !== folded) tr.hidden = folded;
      }
      if (tr === cursor) cursor = cursor.nextElementSibling; else tbody.insertBefore(tr, cursor);
    }
    for (const tr of old.values()) tr.remove();
    for (const tr of oldG.values()) tr.remove();
  }

  // The coin button in each row opens the trade with the keyboard. Clicking elsewhere on the row does the same for mouse users.
  table.addEventListener("click", (e) => {
    const th = e.target.closest("th[data-sort]");
    if (th) { if (o.onSort) o.onSort(th.dataset.sort); return; }
    const gh = e.target.closest("tr.grp");
    if (gh && o.group) { o.group.toggle(gh.dataset.g); return; }
    const tr = e.target.closest("tbody tr[data-k]"); if (!tr) return;
    const act = e.target.closest("[data-action]");
    if (act && act.dataset.action !== "open") { e.stopPropagation(); if (o.onAction) o.onAction(act.dataset.action, tr.dataset.k, act); return; }
    if (o.onRow) o.onRow(tr.dataset.k);
  });
  // Up and Down move between trades, Home and End jump to the first and the last.
  table.addEventListener("keydown", (e) => {
    if (!e.target.matches(".row-open") || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const list = [...tbody.querySelectorAll("tr:not([hidden]) .row-open")], i = list.indexOf(e.target);
    const next = e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : Math.max(0, Math.min(list.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
    e.preventDefault(); list[next].focus();
  });
  return { render };
}

// The columns every trade table shares. Row buttons: Copy for all, Edit and Delete for journal entries.
const gradeRank = (r) => (r.grade === "A+" ? 2 : r.grade === "A" ? 1 : 0);
function tradeColumns() {
  return [
    { id: "coin", label: "Coin", w: 76, sort: (r) => r.coin, cell: (r) => {
      const tag = typeof tradeTags !== "undefined" && tradeTags.get(r.key), many = tag && tag.total > 1;
      const no = many ? `<span class="trade-no" title="${esc(r.coin)} trade ${tag.n} of ${tag.total} today">#${tag.n}</span>` : "";
      const s = sourceInfo(r), dot = `<span class="src-dot ${s.kind}" title="${esc(s.label + ". " + s.title)}"></span>`;
      return `<button type="button" class="row-open" data-action="open" aria-label="${esc(tradeRowLabel(r))}${many ? `, trade ${tag.n} of ${tag.total} today` : ""}">${esc(r.coin)}</button>${no}${dot}`;
    } },
    { id: "time", label: "Time (Berlin)", w: 128, cls: "col-time mono", sort: (r) => confirmedAt(r), cell: (r) => fmtBerlin(confirmedAt(r)) },
    { id: "sess", label: "Killzone", w: 84, cls: "col-sess", cell: (r) => esc(SESS_NAME[r.sess] || r.sess || "-") },
    { id: "style", label: "Style", w: 176, cls: "style-cell col-style", cell: (r) => esc(r.pattern || "-") },
    { id: "side", label: "Side", w: 84, cell: (r) => `<span class="side ${r.dir === 1 ? "long" : "short"}">${icon(r.dir === 1 ? "arrow-up" : "arrow-down", "sm")}${r.dir === 1 ? "Long" : "Short"}</span>` },
    { id: "grade", label: "Grade", w: 58, cls: "col-grade", sort: gradeRank, cell: (r) => (r.grade === "A+" ? `<span class="grade grade-ap">A+</span>` : r.grade === "A" ? `<span class="grade grade-a">A</span>` : "-") },
    { id: "entry", label: "Entry", w: 88, cls: "num", cell: (r) => fmtPrice(r.entry) },
    { id: "stop", label: "Stop", w: 88, cls: "num", cell: (r) => fmtPrice(r.stop) },
    { id: "target", label: "Target", w: 88, cls: "num", cell: (r) => fmtPrice(r.target) },
    { id: "r", label: "R", w: 48, cls: "num col-r", sort: (r) => (Number.isFinite(r.rewardR) ? r.rewardR : 0), cell: (r) => (Number.isFinite(r.rewardR) ? fmtNum(r.rewardR, 1) : "-") },
    { id: "risk", label: "Risk", w: 60, cls: "num col-risk", cell: (r) => (Number.isFinite(r.riskUsd) ? "$" + fmtNum(r.riskUsd, 0, true) : "-") },
    { id: "status", label: "Status", w: 152, cell: (r, ctx) => { const s = statusOf(r, journalById[r.key], ctx.now); return `<span class="${s.cls}">${esc(s.text)}</span>`; } },
    { id: "source", label: "Source", w: 96, cls: "col-source", sort: (r) => sourceInfo(r).label, cell: (r) => { const s = sourceInfo(r); return `<span class="src ${s.kind}" title="${esc(s.title)}">${esc(s.label)}</span>`; } },
    { id: "act", label: "", w: 124, cls: "act col-act", cell: (r) => {
      const who = `${r.coin} ${r.dir === 1 ? "long" : "short"}`, b = (act, ic, label, extra) => `<button class="icon-btn rowact${extra || ""}" type="button" data-action="${act}" aria-label="${label} ${esc(who)}" title="${label}">${icon(ic)}</button>`;
      return b("copytrade", "copy", "Copy trade") + (r.pending ? "" : b("tv", "chart", "Draw on TradingView")) + (journalById[r.key] ? b("edit", "pencil", "Edit journal entry") + b("delete", "trash", "Delete journal entry", " danger") : "");
    } },
  ];
}
const tradeRowLabel = (r) => `Open ${r.coin} ${r.dir === 1 ? "long" : "short"} details`;

// Tab wraps inside an open dialog (the trade panel included) instead of leaving it. Escape and returning focus are native dialog behavior.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
const focusablesIn = (root) => [...root.querySelectorAll(FOCUSABLE)].filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest("[hidden]"));
document.querySelectorAll("dialog").forEach((dlg) => dlg.addEventListener("keydown", (e) => {
  if (e.key !== "Tab") return;
  const list = focusablesIn(dlg); if (!list.length) return;
  const first = list[0], last = list[list.length - 1], on = document.activeElement;
  if (e.shiftKey && (on === first || on === dlg)) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && on === last) { e.preventDefault(); first.focus(); }
}));

// The button shows a check for a moment after it worked.
function flashDone(btn) {
  const use = btn.querySelector("use"); if (!use) return;
  if (!btn._href) btn._href = use.getAttribute("href");
  use.setAttribute("href", "#i-check"); btn.classList.add("done");
  clearTimeout(btn._t); btn._t = setTimeout(() => { use.setAttribute("href", btn._href); btn.classList.remove("done"); }, 1200);
}

// ---------------------------------------------------------------- small shared behavior
const rowStore = new Map(); // key -> row, so buttons can find the trade they belong to
document.addEventListener("click", (e) => {
  const copy = e.target.closest("[data-copy]");
  if (copy) {
    e.stopPropagation();
    const r = rowStore.get(copy.dataset.rowkey);
    if (r) { const k = copy.dataset.copy, v = k === "entry" ? r.entry : k === "stop" ? r.stop : r.target, name = k === "entry" ? "entry" : k === "stop" ? "stop loss" : "take profit"; copyText(fmtPrice(v), `${name} ${fmtPrice(v)}`).then((ok) => { if (ok) flashDone(copy); }); }
    return;
  }
  const dlgClose = e.target.closest("[data-close]");
  if (dlgClose) $(dlgClose.dataset.close).close();
}, true);
