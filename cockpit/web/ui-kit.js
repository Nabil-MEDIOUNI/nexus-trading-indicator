// Shared UI pieces: formatting, toast, clipboard, the keyed table component, day groups and the journal columns.
// Loaded after engine/market.js, engine/trade-state.js and engine/journal.js.

const $ = (id) => document.getElementById(id);
// ---- text the application shows (D105; the trader, 2026-10-11: "never have dashes or ; in any of the application text ever").
// plainText: a dash used as punctuation becomes a comma, a semicolon a full stop with a capital after it. A minus sign in a
// number (-0.236) and a hyphen inside a word stay; a list marker at a line's start stays (richText makes it a list).
function plainText(s) {
  return String(s == null ? "" : s).split("\n").map((line) => {
    const m = line.match(/^(\s*)([-*•]\s+|\d+[.)]\s+)/), pre = m ? m[0] : "";
    let x = m ? line.slice(pre.length) : line;
    x = x.replace(/\s*[‒–—―]+\s*/g, ", ")
      .replace(/(\S)\s+-{1,2}\s+(?=\S)/g, "$1, ")
      .replace(/\s*;\s*(\S?)/g, (_, c) => ". " + (c ? c.toUpperCase() : ""))
      .replace(/,\s*([,.!?:])/g, "$1")
      .replace(/^\s*,\s*/, "")
      .replace(/\s+$/, "");
    return pre + x;
  }).join("\n");
}
const escRaw = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// richText: a message as HTML. Blank lines part paragraphs, a line break stays a break, lines that start with "- ", "* " or
// "1. " are a list, **bold**, *italic* and `code` are kept, everything else is escaped. question: the closing question of an
// answer stands as its own last paragraph (the one thing the trader answers).
function richText(s, opts) {
  const o = opts || {}, text = plainText(s).replace(/\r/g, "").trim();
  if (!text) return "";
  const inline = (t) => escRaw(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[\s(])\*(\S(?:[^*]*\S)?)\*(?=[\s.,!?:)]|$)/g, "$1<i>$2</i>").replace(/`([^`]+)`/g, "<code>$1</code>");
  const blocks = [];
  // in an answer (question mode) a line of its own is a point of its own: a paragraph, spaced like the others; a list stays a list
  const parts = o.question ? text.split(/\n\s*\n/).flatMap((c) => c.split(/\n(?![ \t]*(?:[-*•]|\d+[.)])\s)/)) : text.split(/\n\s*\n/);
  for (const chunk of parts) {
    const lines = chunk.split("\n"), isUl = (l) => /^\s*[-*•]\s+/.test(l), isOl = (l) => /^\s*\d+[.)]\s+/.test(l);
    let para = [];
    const flush = () => { if (para.length) { blocks.push({ k: "p", html: para.map(inline).join("<br>") }); para = []; } };
    for (let k = 0; k < lines.length; k++) {
      if (isUl(lines[k]) || isOl(lines[k])) {
        flush();
        const ol = isOl(lines[k]), items = [];
        while (k < lines.length && (ol ? isOl(lines[k]) : isUl(lines[k]))) { items.push(inline(lines[k].replace(/^\s*([-*•]|\d+[.)])\s+/, ""))); k++; }
        k--; blocks.push({ k: ol ? "ol" : "ul", html: items.map((x) => `<li>${x}</li>`).join("") });
      } else if (lines[k].trim()) para.push(lines[k].trim());
    }
    flush();
  }
  // an answer laid out (2026-10-11: "the text has to return to line when needed like 'Against it:'"): inside a paragraph of
  // plain sentences, a sentence led by a short label ("Against it:", "The checklist backs it:") or a comparison ("Unlike Sun
  // 4 Oct, ...") starts a line of its own, the label in bold; a clock time (09:20) is never a label
  if (o.question) {
    const out = [];
    for (const b of blocks) {
      if (b.k !== "p" || b.html.includes("<br>")) { out.push(b); continue; }
      const sentences = b.html.split(/(?<=[.!?])\s+(?=[A-Z])/);
      let cur = [];
      const push = () => { if (cur.length) { out.push({ k: "p", html: cur.join(" ") }); cur = []; } };
      for (const x of sentences) {
        const label = x.match(/^((?:[A-Z][\w']*)(?:\s+[\w']+){0,4}):\s+(?=\S)/);
        const leads = label || /^(Unlike|Compared with|Like on|Against that|On the other hand|The difference)\b/.test(x);
        if (leads) { push(); cur.push(label ? `<b>${label[1]}:</b> ${x.slice(label[0].length)}` : x); }
        else cur.push(x);
      }
      push();
    }
    blocks.length = 0; blocks.push(...out);
    const last = blocks[blocks.length - 1];
    if (last && last.k === "p" && !last.html.includes("<br>")) {
      const m = last.html.match(/^(.*[.!:])\s+([^.!?]*\?)$/s); // the last sentence a question, with something before it
      if (m) { last.html = m[1]; blocks.push({ k: "p", html: m[2], q: true }); }
      else if (/\?$/.test(last.html) && blocks.length > 1) last.q = true;
    }
  }
  return blocks.map((b) => (b.k === "p" ? `<p${b.q ? ' class="q"' : ""}>${b.html}</p>` : `<${b.k}>${b.html}</${b.k}>`)).join("");
}
if (typeof window !== "undefined") window.NexusText = { plainText, richText };
const esc = (s) => escRaw(plainText(s)); // every text the page shows goes through plainText first (D105)
const TF_MS_UI = { "1m": 60000, "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 };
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
// The browser's title, the one helper of every page: the most precise part first, then the page, then the app.
// setTitle("BTC buy", "Reviews") gives "BTC buy | Reviews | Nexus Cockpit". Empty parts are left out.
function setTitle(...parts) {
  const t = parts.filter(Boolean).map((p) => plainText(String(p))).concat("Nexus Cockpit").join(" | ");
  if (document.title !== t) document.title = t;
}

// ---------------------------------------------------------------- separator rows that stack (D157)
// The trader: "when I scroll, the next separation takes its place below the one before it ... when I click one, the scroll goes
// back to that separation; when I click it again, it closes". Live's family rows and the lists' day rows stick under each other:
// each gets its slot (--stack) and its CSS sits it that many rows lower. The stack takes at most about 40 percent of its box, the
// rows past that share the last slot (one replaces the other there).
function scrollBoxOf(el) {
  for (let p = el && el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p; }
  return document.scrollingElement;
}
function stackRows(rows, rowPx) {
  const list = [...rows]; if (!list.length) return;
  const box = scrollBoxOf(list[0]), max = Math.max(1, Math.floor(((box && box.clientHeight) || 600) * 0.4 / rowPx));
  list.forEach((r, i) => r.style.setProperty("--stack", String(Math.min(i, max - 1))));
}
// el: the element that sticks (a td or an li). Stuck above its own place: scroll back to it and say so; in its place: false.
function stickyJump(el) {
  const now = el.getBoundingClientRect().top, was = el.style.position;
  el.style.position = "static"; const nat = el.getBoundingClientRect().top; el.style.position = was;
  if (now - nat < 2) return false;
  const box = scrollBoxOf(el), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.scrollBy({ top: nat - now, behavior: calm ? "auto" : "smooth" });
  return true;
}

// A row that scrolls sideways (a menu of links on a phone): its edge fades where more is hidden (the style's .x-fade), and the
// current link is brought into view. Called again after each paint, it only reads the row again.
function scrollFade(row, current) {
  if (!row) return;
  const paint = () => {
    const more = row.scrollWidth - row.clientWidth > 1;
    row.classList.toggle("fade-l", more && row.scrollLeft > 1);
    row.classList.toggle("fade-r", more && row.scrollLeft < row.scrollWidth - row.clientWidth - 1);
  };
  if (!row._fade) {
    row._fade = true; row.classList.add("x-fade");
    row.addEventListener("scroll", paint, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(paint).observe(row);
  }
  if (current && row.scrollWidth > row.clientWidth) {
    const r = row.getBoundingClientRect(), c = current.getBoundingClientRect();
    if (c.left < r.left || c.right > r.right) row.scrollLeft += c.left - r.left - (r.width - c.width) / 2; // only sideways: the page itself never moves
  }
  paint();
}

// ---------------------------------------------------------------- work that runs in the background
// Activity.run(label, fn, button): while fn runs, the button is disabled and marked busy, and the activity line in the top bar says what
// is happening (with a spinner), so a click on "Draw on TradingView" or "Save" never leaves you waiting without a sign. Several jobs can run.
const Activity = (function () {
  const jobs = new Map();
  let seq = 0;
  function paint() {
    const el = document.getElementById("activity");
    if (!el) return;
    const list = [...jobs.values()];
    el.hidden = !list.length;
    const t = el.querySelector(".txt"), text = list.length ? list[list.length - 1] + (list.length > 1 ? ` (and ${list.length - 1} more)` : "") : "";
    if (t && t.textContent !== text) t.textContent = text;
  }
  async function run(label, fn, btn) {
    const id = ++seq, wasDisabled = btn ? btn.disabled : false;
    jobs.set(id, label); paint();
    if (btn) { btn.disabled = true; btn.classList.add("busy"); btn.setAttribute("aria-busy", "true"); }
    try { return await fn(); }
    finally {
      jobs.delete(id); paint();
      if (btn) { btn.disabled = wasDisabled; btn.classList.remove("busy"); btn.removeAttribute("aria-busy"); }
    }
  }
  // D169: a job the server runs (a backtest, a catch up) under its own key, set from what the server says, so a refresh
  // shows it again at once; a falsy label takes it away
  function set(key, label) { if (label) jobs.set(key, label); else jobs.delete(key); paint(); }
  return { run, set, get count() { return jobs.size; }, has: (key) => jobs.has(key) };
})();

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
  const lines = [`${r.coin} ${side}`, `Entry: ${fmtPrice(r.entry)}`, `Stop loss: ${fmtPrice(r.stop)}`, `Take profit: ${fmtPrice(r.target)}`];
  if (Number.isFinite(r.rewardR)) lines.push(`Reward to risk: ${fmtNum(r.rewardR, 2)}R`);
  lines.push(`Entered: ${fmtBerlin(confirmedAt(r))} Berlin${r.sess ? ", " + (SESS_NAME[r.sess] || r.sess) : ""}`);
  return lines.join("\n");
}

// ---------------------------------------------------------------- row model
// A trade logged by hand holds the moment it was entered. Entries made before the 2026-09-28 reset may hold the open of their
// confirmation candle instead (exactEntry false), entered at its close.
const confirmedAt = (r) => (r.entryTime != null ? r.entryTime : r.time) + (r.exactEntry ? 0 : TF_MS_UI[r.tf] || 900000);
// The candle the trade was confirmed on, as a timestamp that falls inside that candle on any chart timeframe.
const markTime = (r) => (r.exactEntry ? (r.entryTime != null ? r.entryTime : r.time) : confirmedAt(r) - 1);
// A zone of an old entry (a swept or broken level): the price of the level itself. Only the chart reads it.
const levelOf = (z, dir) => (z.kind === "level" ? (dir === 1 ? z.lo : z.hi) : (dir === -1 ? z.lo : z.hi));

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
// sectionOf (optional): a row's section inside its day, for example "Your trades" or "Found by the Cockpit". Each day is one
// group; the sections are sub-groups inside it, listed in the order of sectionOrder.
function dayGroups(prefix, rerender, sectionOf, sectionOrder) {
  const pre = () => (typeof prefix === "function" ? prefix() : prefix);
  return {
    of: (r) => {
      const k = dayKeyOf(confirmedAt(r)), key = pre() + "|" + k, s = sectionOf ? sectionOf(r) : null;
      return { key, label: groupDayLabel(k), sub: s ? { key: key + "|" + s, label: s, rank: sectionOrder ? sectionOrder.indexOf(s) : 0 } : null };
    },
    isCollapsed: (key) => collapsedGroups.has(key),
    toggle: (key) => { if (collapsedGroups.has(key)) collapsedGroups.delete(key); else collapsedGroups.add(key); saveCollapsed(); rerender(); },
  };
}
// n trades, and for the closed ones the total in R and in dollars. rows: every row of the list, so the totals stay right when only a page is drawn.
function dayStats(rows, group) {
  const out = new Map();
  for (const r of rows) {
    const g = group.of(r);
    for (const k of g.sub ? [g.key, g.sub.key] : [g.key]) {
      const s = out.get(k) || { n: 0, r: 0, usd: 0, closed: 0, hasUsd: false };
      s.n++;
      if ((r.outcome === "win" || r.outcome === "loss" || r.outcome === "breakeven") && Number.isFinite(r.rMultiple)) { s.closed++; s.r += r.rMultiple; if (Number.isFinite(r.dollarResult)) { s.usd += r.dollarResult; s.hasUsd = true; } }
      out.set(k, s);
    }
  }
  return out;
}
function groupMetaHtml(s) {
  if (!s) return "";
  const tone = (n) => (n > 0 ? " pos" : n < 0 ? " neg" : "");
  let h = `<span class="chip"><b>${s.n}</b> ${s.n === 1 ? "trade" : "trades"}</span>`;
  if (s.closed) h += `<span class="chip"><b class="${tone(s.r).trim()}">${fmtR(s.r)}</b> closed</span>`;
  return h;
}

// ---------------------------------------------------------------- info popover
// One shared popover in the top layer (never clipped by the table). It opens on click, Enter or Space, and on hover for a mouse.
// It closes on Escape, on a click outside and when focus leaves. It flips above the button when there is no room below.
const InfoPop = (function () {
  const native = typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function";
  let anchor = null, pinned = false, hoverTimer = 0, leaveTimer = 0, build = null;
  const pop = () => document.getElementById("infoPop"), body = () => document.getElementById("infoPopBody");
  const isOpen = () => !!anchor;

  function place() {
    const el = pop(); if (!el || !anchor) return;
    const vw = document.documentElement.clientWidth, vh = window.innerHeight, gap = 10, edge = 8;
    el.style.left = "0px"; el.style.top = "0px";
    const a = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    const above = a.bottom + gap + h > vh - edge && a.top - gap - h > edge;
    const top = above ? a.top - gap - h : Math.min(vh - edge - h, a.bottom + gap);
    const center = a.left + a.width / 2, left = Math.max(edge, Math.min(vw - edge - w, center - w / 2));
    el.style.left = Math.round(left) + "px"; el.style.top = Math.round(Math.max(edge, top)) + "px";
    el.style.setProperty("--ax", Math.round(Math.max(16, Math.min(w - 16, center - left))) + "px");
    el.classList.toggle("above", above);
  }
  function open(btn, html, isPinned) {
    const el = pop(); if (!el) return;
    clearTimeout(hoverTimer); clearTimeout(leaveTimer);
    if (typeof RowMenu !== "undefined") RowMenu.close(false);
    if (anchor && anchor !== btn) anchor.setAttribute("aria-expanded", "false"), anchor.removeAttribute("aria-describedby");
    anchor = btn; pinned = !!isPinned;
    if (body()._h !== html) { body().innerHTML = html; body()._h = html; }
    btn.setAttribute("aria-expanded", "true"); btn.setAttribute("aria-describedby", "infoPop");
    if (native) { if (!el.matches(":popover-open")) el.showPopover(); } else el.setAttribute("data-open", "");
    place();
  }
  function close(returnFocus) {
    const el = pop(); clearTimeout(hoverTimer); clearTimeout(leaveTimer);
    if (!anchor) return;
    const was = anchor; anchor = null; pinned = false;
    was.setAttribute("aria-expanded", "false"); was.removeAttribute("aria-describedby");
    if (el) { if (native) { if (el.matches(":popover-open")) el.hidePopover(); } else el.removeAttribute("data-open"); }
    if (returnFocus && was.isConnected) was.focus({ preventScroll: true });
  }
  // The owner supplies what to show: build(button) returns the html.
  function bind(root, builder) {
    build = builder;
    root.addEventListener("click", (e) => {
      const b = e.target.closest(".info-btn"); if (!b || !root.contains(b)) return;
      e.stopPropagation(); e.preventDefault();
      if (anchor === b && pinned) { close(false); return; }
      open(b, build(b), true);
    }, true);
    root.addEventListener("pointerover", (e) => {
      if (e.pointerType !== "mouse") return;
      const b = e.target.closest(".info-btn"); if (!b || !root.contains(b) || anchor === b) return;
      clearTimeout(hoverTimer); hoverTimer = setTimeout(() => { if (!pinned) open(b, build(b), false); }, 120);
    });
    root.addEventListener("pointerout", (e) => {
      if (e.pointerType !== "mouse") return;
      const b = e.target.closest(".info-btn"); if (!b) return;
      clearTimeout(hoverTimer);
      if (anchor === b && !pinned) { clearTimeout(leaveTimer); leaveTimer = setTimeout(() => { if (!pinned && !pop().matches(":hover")) close(false); }, 150); }
    });
    root.addEventListener("focusout", (e) => { if (anchor && e.target === anchor && !(e.relatedTarget && pop().contains(e.relatedTarget))) close(false); });
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && anchor) { e.stopPropagation(); close(true); } }, true);
  document.addEventListener("pointerdown", (e) => { if (anchor && !anchor.contains(e.target) && !(pop() && pop().contains(e.target))) close(false); }, true);
  window.addEventListener("resize", () => close(false));
  window.addEventListener("scroll", () => { if (anchor) close(false); }, true);
  return { open, close, bind, isOpen, place, get anchor() { return anchor; } };
})();

// ---------------------------------------------------------------- the row menu (the three dots button of a table row)
// A real menu on the same top layer as the info popovers: it opens with a click, Enter, Space or ArrowDown, the arrow keys move between the items,
// Home and End jump, Escape and a click outside close it and give the focus back to the button, Tab closes it. One menu at a time.
const RowMenu = (function () {
  const native = typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.showPopover === "function";
  let btn = null, row = null, current = null, build = null, run = null;
  const el = () => document.getElementById("rowMenu");
  const items = () => [...el().querySelectorAll('[role="menuitem"]')];
  const isOpen = () => !!btn;

  function place() {
    const m = el(); if (!m || !btn) return;
    const vw = document.documentElement.clientWidth, vh = window.innerHeight, gap = 6, edge = 8;
    m.style.left = "0px"; m.style.top = "0px";
    const a = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    const above = a.bottom + gap + h > vh - edge && a.top - gap - h > edge;
    const top = above ? a.top - gap - h : Math.min(vh - edge - h, a.bottom + gap);
    m.style.left = Math.round(Math.max(edge, Math.min(vw - edge - w, a.right - w))) + "px"; // the right edge of the menu lines up with the button
    m.style.top = Math.round(Math.max(edge, top)) + "px";
    m.classList.toggle("above", above);
  }
  const html = (list) => list.map((i) => (i.sep ? '<div class="menu-sep" role="separator"></div>' : `<button type="button" role="menuitem" tabindex="-1" class="menu-item${i.danger ? " danger" : ""}" data-mi="${i.id}">${icon(i.icon)}<span>${esc(i.label)}</span></button>`)).join("");
  function focusAt(i) { const l = items(); if (l.length) l[(i + l.length) % l.length].focus(); }
  // Every table has its own builder and action runner: the menu of a row always asks the table the row belongs to.
  const owners = new Map();
  const ownerOf = (button) => { for (const [root, o] of owners) if (root.contains(button)) return o; return null; };
  function open(button, key, focusItem) {
    const m = el(), owner = ownerOf(button); if (!m || !owner) return;
    if (typeof InfoPop !== "undefined") InfoPop.close(false);
    if (btn && btn !== button) closeMenu(false);
    btn = button; row = button.closest("tr"); current = key; build = owner.build; run = owner.run;
    const list = build(key); m.innerHTML = html(list);
    if (row) row.classList.add("menu-open");
    btn.setAttribute("aria-expanded", "true");
    if (native) { if (!m.matches(":popover-open")) m.showPopover(); } else m.setAttribute("data-open", "");
    place();
    if (focusItem !== false) focusAt(focusItem === "last" ? -1 : 0);
  }
  function closeMenu(returnFocus) {
    const m = el(); if (!btn) return;
    const was = btn; btn = null; current = null;
    if (row) row.classList.remove("menu-open"); row = null;
    was.setAttribute("aria-expanded", "false");
    if (m) { if (native) { if (m.matches(":popover-open")) m.hidePopover(); } else m.removeAttribute("data-open"); }
    if (returnFocus && was.isConnected) was.focus({ preventScroll: true });
  }
  // build(key) gives the items [{ id, label, icon, danger }, { sep: true }]. runAction(id, key, button) runs one.
  function bind(root, builder, runAction) {
    owners.set(root, { build: builder, run: runAction });
    root.addEventListener("click", (e) => {
      const b = e.target.closest(".menu-btn"); if (!b || !root.contains(b)) return;
      e.stopPropagation(); e.preventDefault();
      if (btn === b) closeMenu(false); else open(b, b.closest("tr").dataset.k, 0);
    }, true);
    root.addEventListener("keydown", (e) => {
      const b = e.target.closest(".menu-btn"); if (!b) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(b, b.closest("tr").dataset.k, e.key === "ArrowUp" ? "last" : 0); }
    });
  }
  const m0 = () => el();
  document.addEventListener("click", (e) => {
    const it = e.target.closest && e.target.closest('#rowMenu [role="menuitem"]'); if (!it || !btn) return;
    const key = current, b = btn, id = it.dataset.mi;
    e.stopPropagation();
    closeMenu(true);
    if (run) run(id, key, b);
  }, true);
  document.addEventListener("keydown", (e) => {
    if (!btn) return;
    const l = items(), i = l.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
    else if (e.key === "Tab") closeMenu(true); // the focus goes back to the button and Tab then moves on from there
    else if (e.key === "ArrowDown") { e.preventDefault(); focusAt(i + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); focusAt(i < 0 ? -1 : i - 1); }
    else if (e.key === "Home") { e.preventDefault(); focusAt(0); }
    else if (e.key === "End") { e.preventDefault(); focusAt(-1); }
  }, true);
  document.addEventListener("pointerdown", (e) => { if (btn && !btn.contains(e.target) && !(m0() && m0().contains(e.target))) closeMenu(false); }, true);
  window.addEventListener("resize", () => closeMenu(false));
  window.addEventListener("scroll", () => { if (btn) closeMenu(false); }, true);
  return { bind, open, close: closeMenu, isOpen, place, get button() { return btn; } };
})();

// ---------------------------------------------------------------- keyed table
// cols: [{ id, label, cls, sort(row), cell(row, ctx) -> html }]. Rows keep their DOM node between renders, only cells whose text changed are touched.
function makeTable(table, cols, o) {
  o = o || {};
  if (o.caption) { const cap = document.createElement("caption"); cap.className = "sr"; cap.textContent = o.caption; table.appendChild(cap); }
  const thead = document.createElement("thead"), tbody = document.createElement("tbody");
  table.append(thead, tbody);
  let ths = [];
  const buildHead = () => {
  thead.textContent = "";
  const hr = document.createElement("tr");
  for (const c of cols) {
    const th = document.createElement("th");
    th.scope = "col"; if (c.cls) th.className = c.cls.replace(/\bmono\b/, "").trim();
    if (c.sort) { th.dataset.sort = c.id; th.setAttribute("aria-sort", "none"); th.innerHTML = `<button type="button" class="th-btn">${esc(c.label)}${icon("updown")}</button>`; }
    else if (c.label.length) th.textContent = c.label;
    else th.innerHTML = '<span class="sr">Actions</span>';
    if (c.info) th.insertAdjacentHTML("beforeend", `<button type="button" class="info-btn" data-action="info" data-info="${c.info.kind}" aria-label="${esc(c.info.label)}" aria-expanded="false" aria-haspopup="true">${icon("info")}</button>`);
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  ths = [...hr.children];
  };
  buildHead();
  let state = "", sortSig = "", emptyText = "";
  // new columns (the optional AI opinion): a new header, and every row is built again on the next render
  function setColumns(next) { cols = next; buildHead(); tbody.textContent = ""; state = ""; sortSig = ""; }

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
      if (state !== "empty" || emptyText !== txt) { tbody.textContent = ""; const tr = document.createElement("tr"); tr.className = "empty"; tr.innerHTML = `<td colspan="${o.colspan ? o.colspan() : cols.length}"><span class="msg">${esc(txt)}</span></td>`; /* the span: on a phone it sticks to the visible edge (D96) */ tbody.appendChild(tr); state = "empty"; emptyText = txt; }
      return;
    }
    if (state !== "rows") { tbody.textContent = ""; state = "rows"; }
    // With groups on, a header row goes before the first row of each day. The list is sorted by time, so a day is one run of rows.
    const grouped = !!(o.group && ctx.grouped), items = [];
    if (grouped) {
      // inside each day the sub-groups keep their order (for example the Cockpit's trades, then yours), each sorted like the list
      const days = [], byDay = new Map();
      for (const r of rows) { const g = o.group.of(r); let d = byDay.get(g.key); if (!d) { d = { g, rows: [] }; byDay.set(g.key, d); days.push(d); } d.rows.push({ r, sub: g.sub }); }
      for (const d of days) {
        items.push({ g: { key: d.g.key, label: d.g.label } });
        const list = d.rows.some((x) => x.sub) ? d.rows.slice().sort((a, b) => (a.sub ? a.sub.rank : 0) - (b.sub ? b.sub.rank : 0)) : d.rows;
        let curSub = null;
        for (const x of list) {
          if (x.sub && (!curSub || curSub !== x.sub.key)) { curSub = x.sub.key; items.push({ g: { key: x.sub.key, label: x.sub.label, sub: true }, gk: d.g.key }); }
          items.push({ r: x.r, gk: d.g.key, sub: !!x.sub });
        }
      }
    } else for (const r of rows) items.push({ r });
    const old = new Map(), oldG = new Map();
    for (const tr of tbody.children) { if (tr.dataset.k) old.set(tr.dataset.k, tr); else if (tr.dataset.g) oldG.set(tr.dataset.g, tr); }
    let cursor = tbody.firstElementChild;
    for (const it of items) {
      let tr;
      if (it.g && it.g.sub) {
        // a sub-group inside a day: a quiet label with its own count and result, folded with its day
        tr = oldG.get(it.g.key);
        if (tr) oldG.delete(it.g.key); else { tr = document.createElement("tr"); tr.className = "grp-sub"; tr.dataset.g = it.g.key; }
        const html = `<td colspan="${o.colspan ? o.colspan() : cols.length}"><div class="grp-row"><span class="grp-sub-name">${esc(it.g.label)}</span><span class="grp-meta">${groupMetaHtml(ctx.groupStats && ctx.groupStats.get(it.g.key))}</span></div></td>`;
        if (tr._h !== html) { tr.innerHTML = html; tr._h = html; }
        const folded = o.group.isCollapsed(it.gk); if (tr.hidden !== folded) tr.hidden = folded;
      } else if (it.g) {
        tr = oldG.get(it.g.key);
        if (tr) oldG.delete(it.g.key); else { tr = document.createElement("tr"); tr.className = "grp"; tr.dataset.g = it.g.key; }
        const open = !o.group.isCollapsed(it.g.key);
        const html = `<td colspan="${o.colspan ? o.colspan() : cols.length}"><div class="grp-row"><button type="button" class="grp-toggle" data-group="${esc(it.g.key)}" aria-expanded="${open}">${icon("down", "sm")}<span class="grp-name">${esc(it.g.label)}</span></button><span class="grp-meta">${groupMetaHtml(ctx.groupStats && ctx.groupStats.get(it.g.key))}</span></div></td>`;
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
        const fm = !!r.forming; if (tr.classList.contains("is-forming") !== fm) tr.classList.toggle("is-forming", fm);
        const folded = !!(it.gk && o.group.isCollapsed(it.gk)); if (tr.hidden !== folded) tr.hidden = folded;
        const inSub = !!it.sub; if (tr.classList.contains("in-sub") !== inSub) tr.classList.toggle("in-sub", inSub);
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
  if (o.menu) RowMenu.bind(table, o.menu, (id, key, b) => { if (o.onAction) o.onAction(id, key, b); });
  if (o.info) InfoPop.bind(table, (btn) => o.info(btn.dataset.info, btn.closest("tr") && btn.closest("tr").dataset.k));
  return { render, setColumns };
}

// ---------------------------------------------------------------- open result (live P&L) of a running trade
// The sign is always shown. Dollars are whole, with cents under $10. A value that rounds to zero has no sign.
const pnlR = (r) => { const x = Math.round(r * 100) / 100; return (x > 0 ? "+" : x < 0 ? "-" : "") + Math.abs(x).toFixed(2) + "R"; };
const pnlUsd = (n) => { const a = Math.abs(n), x = a < 10 ? Math.round(a * 100) / 100 : Math.round(a); return (n > 0 && x > 0 ? "+$" : n < 0 && x > 0 ? "-$" : "$") + (a < 10 ? x.toFixed(2) : String(x)); };
const pnlText = (v) => (v ? pnlR(v.r) : "");
// The page speaks R and R:R only (the trader, 2026-09-25): risk is shown as a share of the account, never in dollars.
const GAUGE_PX = 56, GAUGE_DOT = 4;

// A result is its signed R multiple, green when positive and red when negative. The page speaks R only (no dollars, no fees).
function moneyHtml(usd, r, title) {
  if (!Number.isFinite(r)) return '<span class="money none">-</span>';
  const tone = Math.abs(r) < 0.005 ? "flat" : r > 0 ? "win" : "loss";
  return `<span class="money ${tone}"${title ? ` title="${esc(title)}"` : ""}>${esc(pnlR(r))}</span>`;
}
// The open result of a running trade. v: from pnlOf in trades-view.js, null for a dash, false for nothing.
function pnlHtml(v) {
  if (v === false) return "";
  if (!v) return '<span class="money none" title="No open result yet. It shows once the trade is entered and a price is known.">-</span>';
  return `<span class="pnl${v.stale ? " stale" : ""}">${moneyHtml(v.usd, v.r, v.title)}</span>`;
}
// Where price sits between the stop (left) and the take profit (right). The line is the entry.
function gaugeHtml(v) {
  if (!v) return '<span class="money none">-</span>';
  const px = (x) => Math.round(Math.max(0, Math.min(1, x)) * (GAUGE_PX - 2 * GAUGE_DOT)) + GAUGE_DOT; // whole pixels, so a tick that does not move the dot changes nothing
  const pct = Math.round(Math.max(0, Math.min(1, v.progress)) * 100);
  return `<span class="pnl-gauge" style="--p:${px(v.progress)}px;--e:${px(v.entryProgress)}px" role="img" aria-label="${pct} percent of the way from the stop to the take profit" title="${pct}% of the way from the stop to the take profit"></span>`;
}

const heldMs = (r) => (Number.isFinite(r.resolvedTime) ? r.resolvedTime + 300000 - confirmedAt(r) : null);
function fmtHeld(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "-";
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
}

// ---------------------------------------------------------------- the columns of each list
// Open: how the running trades are doing. History: how each trade ended. Every column is as wide as its content; the least useful
// ones step aside on narrow screens (see the media queries in style.css).
const actCol = { id: "act", label: "", cls: "act col-act", cell: (r) => `<span class="act-group"><button type="button" class="menu-btn" data-action="menu" aria-haspopup="menu" aria-expanded="false" aria-label="Actions for ${esc(r.coin)} ${r.dir === 1 ? "long" : "short"}">${icon("more")}</button></span>` };
const coinCol = { id: "coin", label: "Coin", cls: "col-coin", sort: (r) => r.coin, cell: (r) => {
  const tag = typeof tradeTags !== "undefined" && tradeTags.get(r.key), many = tag && tag.total > 1;
  const no = many ? `<span class="trade-no" title="${esc(r.coin)} trade ${tag.n} of ${tag.total} that day">#${tag.n}</span>` : "";
  const long = r.dir === 1, arrow = `<span class="dir ${long ? "long" : "short"}" role="img" aria-label="${long ? "Long" : "Short"}" title="${long ? "Long" : "Short"}">${icon(long ? "arrow-up" : "arrow-down", "sm")}</span>`;
  return `${arrow}<button type="button" class="row-open" data-action="open" aria-label="${esc(tradeRowLabel(r))}${many ? `, trade ${tag.n} of ${tag.total} that day` : ""}">${esc(r.coin)}</button>${no}`;
} };
const enteredCol = { id: "time", label: "Entered", cls: "col-time mono muted", sort: (r) => confirmedAt(r), cell: (r) => `${esc(fmtBerlin(confirmedAt(r)).replace(", ", " "))}<span class="t-kz">${esc(SESS_NAME[r.sess] || r.sess || "")}</span>` };
const priceCol = (id, label) => ({ id, label, cls: "num", cell: (r) => fmtPrice(r[id]) });
const rrCol = { id: "rr", label: "R:R", cls: "num", sort: (r) => r.rewardR || 0, cell: (r) => (Number.isFinite(r.rewardR) ? fmtNum(r.rewardR, 1) : "-") };
const livePnl = (r) => (typeof pnlOf === "function" ? pnlOf(r) : null);
function columnsFor(view) {
  if (view === "open") return [
    coinCol, enteredCol, priceCol("entry", "Entry"), priceCol("stop", "Stop"), priceCol("target", "Target"), rrCol,
    { id: "now", label: "Now", cls: "num col-now", cell: (r) => { const v = livePnl(r); return v ? fmtPrice(v.price) : "-"; } },
    { id: "pnl", label: "Result", cls: "num col-pnl", info: { kind: "pnl", label: "About the open result" }, cell: (r) => pnlHtml(livePnl(r)) },
    { id: "progress", label: "Progress", cls: "col-progress hide-narrow", cell: (r) => gaugeHtml(livePnl(r)) },
    actCol,
  ];
  const exitCol = { id: "exit", label: "Exit", cls: "col-exit", sort: (r) => r.exitKind || "", cell: (r) => (r.exitKind === "target" ? '<span class="exit target">Take profit</span>' : r.exitKind === "stop" ? '<span class="exit stop">Stop loss</span>' : r.outcome && r.outcome !== "open" ? '<span class="exit hand" title="Closed by hand before the stop or the take profit">Closed by hand</span>' : '<span class="exit">Open</span>') };
  const resultCol = { id: "result", label: "Result", cls: "num col-result", sort: (r) => (Number.isFinite(r.rMultiple) ? r.rMultiple : 0), cell: (r) => moneyHtml(null, r.rMultiple) };
  // A level is touched somewhere inside a 5 minute candle: the trade counts as closed by the end of that candle.
  const closedCol = { id: "closed", label: "Closed", cls: "col-time mono muted", sort: (r) => r.resolvedTime || 0, cell: (r) => (Number.isFinite(r.resolvedTime)
    ? `<span title="Price touched the level between ${esc(berlinHM(r.resolvedTime))} and ${esc(berlinHM(r.resolvedTime + 300000))} Berlin">${esc(fmtBerlin(r.resolvedTime + 300000).replace(", ", " "))}</span>` : "-") };
  const heldCol = { id: "held", label: "Held", cls: "num muted col-held hide-narrow", sort: (r) => heldMs(r) || 0, cell: (r) => fmtHeld(heldMs(r)) };
  return [coinCol, enteredCol, closedCol, heldCol, exitCol, resultCol, actCol];
}
const tradeRowLabel = (r) => `Open ${r.coin} ${r.dir === 1 ? "long" : "short"} details`;


// Tab wraps inside an open dialog (the trade panel included) instead of leaving it. Escape and returning focus are native dialog behavior.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
const focusablesIn = (root) => [...root.querySelectorAll(FOCUSABLE)].filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest("[hidden]"));
// One listener for every dialog, the ones the scripts make later too (the notifications, the alerts, a drawing's settings).
document.addEventListener("keydown", (e) => {
  if (e.key !== "Tab") return;
  const dlg = e.target && e.target.closest && e.target.closest("dialog[open]"); if (!dlg) return;
  const list = focusablesIn(dlg); if (!list.length) return;
  const first = list[0], last = list[list.length - 1], on = document.activeElement;
  if (e.shiftKey && (on === first || !list.includes(on))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && on === last) { e.preventDefault(); first.focus(); }
});
// A phone's on-screen keyboard: its height in --kb, so an open sheet and its buttons sit above it (zoomed in, it is 0)
if (window.visualViewport) {
  const vv = window.visualViewport;
  const kb = () => document.documentElement.style.setProperty("--kb", (vv.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))) + "px");
  vv.addEventListener("resize", kb); vv.addEventListener("scroll", kb);
}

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
