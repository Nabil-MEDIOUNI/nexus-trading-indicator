// Shared UI pieces: formatting, plain text, the toast, the title, the stacking rows, background work and the live gauge.
// Loaded after engine/market.js and engine/trade-state.js.

const $ = (id) => document.getElementById(id);
// ---- text the application shows (the trader, 2026-10-11: "never have dashes or ; in any of the application text ever").
// plainText: a dash used as punctuation becomes a comma, a semicolon a full stop with a capital after it. A minus sign in a
// number (-0.236) and a hyphen inside a word stay; a list marker at a line's start stays (richText makes it a list).
// a date and its time, a day and its month, a number and its unit of time never part at the end of a line ("Thu" on one line,
// "00:39" on the next, 2026-12-09): a no-break space joins them
const MON = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*";
const GLUE = [
  new RegExp(`\\b((?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*|[Tt]oday|[Yy]esterday|[Tt]omorrow)) (?=\\d{1,2}(?::\\d\\d| ${MON}))`, "g"), // Thu 00:39, Thu 3 Dec, today 21:58
  new RegExp(`\\b(\\d{1,2}) (?=${MON}\\b)`, "g"), // 3 Dec
  new RegExp(`\\b(${MON}) (?=\\d{1,2}:\\d\\d|\\d{4}\\b)`, "g"), // Dec 18:02, December 2026
  /\b(\d+) (?=(?:second|minute|hour|day|week|month|year)s?\b)/g, // 5 hours
  /\b(HH|LH|HL|LL|High|Low|PDH|PDL|PWH|PWL|P4HH|P4HL) (?=\d)/g, // Low 100.30, a name of the chart and its price
];
function keepTogether(s) { return GLUE.reduce((t, re) => t.replace(re, "$1\u00a0"), s); }
// the browsers' own words for a server that is away (22 Dec 2026: "Not saved: Failed to fetch" told him nothing he can use)
const AWAY = /\b(?:Failed to fetch|NetworkError when attempting to fetch resource|Load failed)\b/g;
function plainText(s) {
  return String(s == null ? "" : s).replace(AWAY, "the desk did not answer. Is it running? Try again in a moment").split("\n").map((line) => {
    const m = line.match(/^(\s*)([-*•]\s+|\d+[.)]\s+)/), pre = m ? m[0] : "";
    let x = m ? line.slice(pre.length) : line;
    x = x.replace(/\s*[‒–—―]+\s*/g, ", ")
      .replace(/(\S)\s+-{1,2}\s+(?=\S)/g, "$1, ")
      .replace(/\s*;\s*(\S?)/g, (_, c) => ". " + (c ? c.toUpperCase() : ""))
      .replace(/,\s*([,.!?:])/g, "$1")
      .replace(/^\s*,\s*/, "")
      .replace(/\s+$/, "");
    return pre + keepTogether(x);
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
  // plain sentences, a sentence led by a short label ("Against it:", "The chart shows:") or a comparison ("Unlike Sun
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
const esc = (s) => escRaw(plainText(s)); // every text the page shows goes through plainText first

// ---- the one empty state of every page and panel (the trader, 2026-11-19: "i like using the icon and below it the title
// and text"): the icon from the page's sprite (#i-<icon>), the title says what is missing, the text says what fills it, at
// most one button. Each page writes its titles and texts once, in its own EMPTY table. action: { label, attr } a button,
// attr the data attribute its page listens to (for example "data-review-clear-all"), or { label, href } a link in the
// button's look.
function emptyState(o) {
  const a = o.action;
  const ic = a && a.icon ? `<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-${escRaw(a.icon)}"/></svg>` : "";
  const act = !a ? "" : a.href ? `<a class="btn sm"${a.id ? ` id="${escRaw(a.id)}"` : ""} href="${escRaw(a.href)}">${ic}${esc(a.label)}</a>` : `<button type="button" class="btn sm" ${a.attr}>${esc(a.label)}</button>`;
  return `<div class="empty-state"><span class="empty-state-ic"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-${escRaw(o.icon)}"/></svg></span>`
    + `<p class="empty-state-title">${esc(o.title)}</p>${o.text ? `<p class="empty-state-text">${esc(o.text)}</p>` : ""}${act}</div>`;
}
// The head of a page: its title, its one line of text under it (html), and its controls (html) apart at the right edge, under
// the text when the page is narrow. Never the three on one line (the trader, 23 Dec 2026: "you can do better").
function pageHead(title, lead = "", acts = "") {
  return `<div class="rp-head"><div class="rp-head-t"><h2>${esc(title)}</h2>${lead ? `<p class="rp-lead">${lead}</p>` : ""}</div>${acts ? `<div class="rp-head-acts">${acts}</div>` : ""}</div>`;
}
// a short "no match" line inside a search list or a menu (a coin, an indicator, a setup): one look for all of them
const emptyLine = (text, tag = "p") => `<${tag} class="empty-line">${esc(text)}</${tag}>`;

const nfCache = new Map();
function nf(min, max, group, sign) {
  const k = [min, max, group ? 1 : 0, sign || ""].join("|"); let f = nfCache.get(k);
  if (!f) { f = new Intl.NumberFormat("en-US", { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: !!group, signDisplay: sign || "auto" }); nfCache.set(k, f); }
  return f;
}
const fmtNum = (n, d, group) => nf(d, d, group).format(n);

// Decimals for a price, never scientific notation. The same coin always gets the same decimals.
function priceDecimals(p) {
  const a = Math.abs(p);
  return a >= 1000 ? 2 : a >= 10 ? 3 : a >= 1 ? 4 : a >= 0.1 ? 5 : 6;
}
const fmtPrice = (p) => (Number.isFinite(p) ? fmtNum(p, priceDecimals(p)) : "-");
const pct = (a, b) => fmtNum((Math.abs(a - b) / b) * 100, 2) + "%";

// ---------------------------------------------------------------- toast
let toastTimer = null;
// Screen readers get the message from a polite live region that is always in the page. The visible toast is a popover, so it also shows above open dialogs.
function announce(msg) { const a = $("announcer"); a.textContent = ""; setTimeout(() => { a.textContent = msg; }, 40); }
// the message stands above the chart's replay bar, never on its clock and its speed (22 Dec 2026)
function clearBar(t) {
  t.style.bottom = "";
  const bar = $("cvReplayBar"), b = bar && bar.getClientRects()[0], q = t.getBoundingClientRect(); if (!b) return;
  if (q.top < b.bottom + 8 && q.bottom > b.top - 8 && q.left < b.right && q.right > b.left) t.style.bottom = `${Math.round(innerHeight - b.top + 12)}px`;
}
function toast(msg, isError) {
  const t = $("toast");
  msg = plainText(msg);
  t.textContent = msg;
  t.classList.toggle("error", !!isError);
  try { if (!t.matches(":popover-open")) t.showPopover(); } catch (e) { /* popover not supported: the announcer still speaks */ }
  clearBar(t);
  announce(msg);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { try { t.hidePopover(); } catch (e) { /* already hidden */ } }, isError ? 4500 : 2200);
}
const icon = (id, cls) => `<svg class="ic${cls ? " " + cls : ""}" aria-hidden="true" focusable="false"><use href="#i-${id}"/></svg>`;
// The browser's title, the one helper of every page: the most precise part first, then the page, then the app.
// setTitle("BTC buy", "Reviews") gives "BTC buy | Reviews | Nexus Cockpit". Empty parts are left out.
// block H: the desk's state when it is not current and the count of unseen alerts lead the title (status-view.js sets them)
let titleParts = [], titleLead = "";
function setTitle(...parts) {
  titleParts = parts;
  const t = titleLead + parts.filter(Boolean).map((p) => plainText(String(p))).concat("Nexus Cockpit").join(" | ");
  if (document.title !== t) document.title = t;
}
function setTitleLead(lead) { if (lead === titleLead) return; titleLead = lead; setTitle(...titleParts); }

// ---------------------------------------------------------------- separator rows that stack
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
// is happening (with a spinner), so a click on "Save" never leaves you waiting without a sign. Several jobs can run.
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
  // a job the server runs (a backtest, a catch up) under its own key, set from what the server says, so a refresh
  // shows it again at once; a falsy label takes it away
  function set(key, label) { if (label) jobs.set(key, label); else jobs.delete(key); paint(); }
  return { run, set, get count() { return jobs.size; }, has: (key) => jobs.has(key) };
})();

// ---------------------------------------------------------------- the gauge of a running trade (Live)
const GAUGE_PX = 56, GAUGE_DOT = 4;

// Where price sits between the stop (left) and the take profit (right). The line is the entry.
function gaugeHtml(v) {
  if (!v) return '<span class="money none">-</span>';
  const px = (x) => Math.round(Math.max(0, Math.min(1, x)) * (GAUGE_PX - 2 * GAUGE_DOT)) + GAUGE_DOT; // whole pixels, so a tick that does not move the dot changes nothing
  const pct = Math.round(Math.max(0, Math.min(1, v.progress)) * 100);
  return `<span class="pnl-gauge" style="--p:${px(v.progress)}px;--e:${px(v.entryProgress)}px" role="img" aria-label="${pct} percent of the way from the stop to the take profit" title="${pct}% of the way from the stop to the take profit"></span>`;
}

// Tab wraps inside an open dialog instead of leaving it. Escape and returning focus are native dialog behavior.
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

// ---------------------------------------------------------------- small shared behavior
document.addEventListener("click", (e) => {
  const dlgClose = e.target.closest("[data-close]");
  if (dlgClose) $(dlgClose.dataset.close).close();
}, true);

// Every dialog closes on a click on its backdrop, outside its box, as dialogs do everywhere (2026-12-09, the trader). The press
// and the click both outside: a drag that starts in a field and ends outside never closes it. The dialog's own "cancel" comes
// first, so a dialog that keeps itself open (a text not saved yet) says no the same way as for Esc.
if (typeof document !== "undefined") {
  let downOn = null;
  const outside = (d, e) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  document.addEventListener("pointerdown", (e) => { const d = e.target; downOn = d instanceof HTMLDialogElement && d.open && outside(d, e) ? d : null; }, true);
  document.addEventListener("click", (e) => {
    const d = e.target, was = downOn; downOn = null;
    if (!(d instanceof HTMLDialogElement) || d !== was || !d.open || !outside(d, e)) return;
    if (d.dispatchEvent(new Event("cancel", { cancelable: true }))) d.close();
  }, true);
}
