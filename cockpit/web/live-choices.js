// His take or skip of each Live alert (server/live_choices.py). The trader, 20 Dec 2026: "When you say no, the no is back
// tested. When you say yes, it is also back tested." He places every order himself. Live keeps his choice and its reason,
// shows the setup's record while he chooses, and scores his choices in R against the setup's whole list once they play.
//   NexusChoices.canChoose(row)        true for an alert he can still choose on: near its level, setting up, its order waiting
//   NexusChoices.recordLines(record)   the setup's record in words, read only from the server's numbers
//   NexusChoices.scoreRows(groups)     the score's rows: taken, skipped, not chosen, every alert, R only
//   NexusChoices.cell(answer, waiting) the Live head's cell: its title line, big line and label and value rows
// In the page: NexusChoices.open(id) opens the dialog (on one alert when given), NexusChoices.of(id) his choice on an alert.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NexusChoices = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const OPEN = ["near", "forming", "entry"];
  const ok = (x) => typeof x === "number" && Number.isFinite(x);
  const R = (x) => `${x > 0 ? "+" : ""}${x.toFixed(2)}R`;
  // an alert still open, or a trade the bodyguard proposed that filled before he confirmed it (a late confirm)
  const toConfirm = (f) => !!(f && f.source === "live" && f.book && f.book.book === "proposed" && !f.book.confirmed && f.live && f.live.state === "active" && !(f.result && ok(f.result.R)));
  const canChoose = (f) => !!(f && f.source === "live" && f.live && OPEN.includes(f.live.state) && !(f.result && ok(f.result.R))) || toConfirm(f);
  const trades = (n) => `${n} trade${n === 1 ? "" : "s"}`;
  function partLine(word, p) {
    if (!p || !p.n) return `${word}: no closed trade yet.`;
    const mean = ok(p.meanR) ? `, mean ${R(p.meanR)}` : "";
    const range = ok(p.lowR) && ok(p.highR) ? `. The mean stands between ${R(p.lowR)} and ${R(p.highR)} 90 times in 100` : p.n === 1 ? ". One trade has no range" : "";
    return `${word}: ${trades(p.n)}, ${p.won} won${mean}${range}.`;
  }
  function recordLines(rec) {
    if (!rec) return [];
    const whose = rec.by === "setup" ? "This setup's record" : "Its family's record (no backtest trade carries this setup's key)";
    return [whose, partLine("Backtest", rec.backtest), partLine("Forward test", rec.forward)];
  }
  const GROUPS = [["taken", "Taken"], ["skipped", "Skipped"], ["cancelled", "Taken, then cancelled"], ["unchosen", "Not chosen"], ["all", "Every alert"]];
  function scoreRows(groups) {
    if (!groups) return [];
    return GROUPS.map(([k, word]) => {
      const g = groups[k] || {};
      return { key: k, word, n: g.n || 0, entered: g.entered || 0, played: g.played || 0, won: g.won || 0, R: ok(g.R) ? g.R : 0, meanR: ok(g.meanR) ? g.meanR : null };
    });
  }
  const tone = (x) => (x > 0 ? "up" : x < 0 ? "down" : "");
  // one value of the cell: how many and their R once one closed
  const val = (g) => (!g || !g.n ? "none" : g.played ? `${g.n}, ${R(g.R)}` : `${g.n}, none closed yet`);
  function cell(ans, waiting) {
    const calls = (ans && ans.calls) || [], g = (ans && ans.groups) || null, w = waiting || 0, x = ((ans && ans.toCancel) || []).length;
    const big = calls.length ? `${calls.length} choice${calls.length === 1 ? "" : "s"}` : "No choice yet";
    // an order to cancel is said first: the platform warns, he cancels and says so
    const sub = x ? `${x} order${x === 1 ? "" : "s"} to cancel` : w ? `${w} alert${w === 1 ? "" : "s"} to choose` : "No alert waits";
    const rows = [
      ["Taken", val(g && g.taken), tone(g && g.taken && g.taken.played ? g.taken.R : 0)],
      ["Skipped, what they did", val(g && g.skipped), tone(g && g.skipped && g.skipped.played ? g.skipped.R : 0)],
      ["Every alert", val(g && g.all), tone(g && g.all && g.all.played ? g.all.R : 0)],
    ];
    return { big, sub, rows, warn: x > 0 };
  }
  return { OPEN, canChoose, toConfirm, recordLines, scoreRows, cell, R };
});

// ---- the page: the dialog, opened from Live's head. Nothing here runs outside a browser
(function (root) {
  if (typeof document === "undefined" || !root.NexusChoices) return;
  const C = root.NexusChoices;
  const $ = (id) => document.getElementById(id);
  const ic = (id) => `<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const when = (t) => (Number.isFinite(t) ? hhmm.format(new Date(t)).replace(",", "") : "-");
  const px = (p) => (Number.isFinite(p) && p > 0 ? String(+(+p).toPrecision(6)) : "-");
  const STEP = { near: "Near the level", forming: "Setting up", entry: "Waiting for entry", active: "In trade", closed: "Closed", expired: "Ended without a trade" };
  const EMPTY = {
    none: { icon: "check", title: "No choice yet", text: "Each Live alert you take or skip is kept here with your reason, and scored in R once it plays." },
  };
  let ans = null, pick = null, rec = null, cancelPick = null, draft = { choice: "", reason: "", note: "" }, busy = false;
  const byId = () => new Map(((ans && ans.calls) || []).map((c) => [c.id, c]));
  const of = (id) => byId().get(id) || null;
  const waiting = () => ((root.LiveView && LiveView.rows) || []).filter(C.canChoose);
  async function load() {
    try { const r = await fetch("/api/live/choices", { cache: "no-store" }); if (r.ok) ans = await r.json(); } catch (e) { /* the last answer stays */ }
    return ans;
  }
  function dialog() {
    let d = $("dayChoices"); if (d) return d;
    d = document.createElement("dialog");
    d.id = "dayChoices"; d.className = "review-dlg day-choices-dlg"; d.setAttribute("aria-labelledby", "dayChoicesTitle");
    d.innerHTML = `<div class="day-log-head"><h3 id="dayChoicesTitle" tabindex="-1">Your choices</h3><button type="button" class="icon-btn sm" id="dayChoicesClose" aria-label="Close" data-tip="Close (Esc)" data-tip-align="left">${ic("i-x")}</button></div>
      <p class="k" id="dayChoicesSum" role="status"></p><div id="dayChoicesBody"></div><div class="review-dlg-btns" id="dayChoicesBtns"></div>`;
    document.body.appendChild(d);
    d.addEventListener("click", onClick);
    d.addEventListener("input", (e) => { if (e.target.id === "dayChoicesNote") draft.note = e.target.value; });
    return d;
  }
  // an id or a value in an attribute is escaped as it is, a text shown goes through plainText first (ui-kit.js)
  const attr = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const plain = (s) => (root.NexusText ? root.NexusText.plainText(String(s == null ? "" : s)) : String(s == null ? "" : s));
  const t = (s) => attr(plain(s));
  const side = (s) => `<span class="side ${s === 1 ? "buy" : "sell"}">${ic(s === 1 ? "i-arr-up" : "i-arr-down")}${s === 1 ? "Long" : "Short"}</span>`;
  const family = (s) => String(s || "").replace(/ \((forming|near)\)$/, "").split(", ")[0];
  // the account a proposal goes to, shown only with several accounts at once (Settings, Accounts at once)
  const several = () => !!(root.LiveView && LiveView.book && LiveView.book.slots > 1);
  const acctPill = (id) => (id && several() ? `<span class="pill sm day-choices-acct">Account ${attr(id)}</span>` : "");
  const callPill = (c) => (c ? `<span class="pill sm ${c.choice === "take" ? "run" : ""}">${c.choice === "take" ? "Taken" : "Skipped"}</span>` : "");
  function paint() {
    const d = $("dayChoices"); if (!d) return;
    const calls = (ans && ans.calls) || [], wait = waiting(), mine = byId();
    $("dayChoicesSum").textContent = plain(`${wait.length ? `${wait.length} alert${wait.length === 1 ? "" : "s"} can be chosen now.` : "No alert can be chosen now."} You place every order yourself. A trade counts in your accounts only once you take it here.`);
    // the platform's warnings: an order he confirmed that is no longer valid. He cancels it on Kraken, then says so here
    const xs = (ans && ans.toCancel) || [];
    const cancels = xs.length ? `<h4 class="day-choices-h">Orders to cancel</h4><ul class="day-choices-open">${xs.map((x) => `<li><button type="button" class="day-choices-alert day-choices-cancel" data-cancel="${attr(x.id)}" aria-pressed="${cancelPick === x.id}"><b>${t((x.facts || {}).coin)}</b>${side((x.facts || {}).side)}${acctPill(x.account)}<span class="day-choices-why">${t(x.why)}</span></button></li>`).join("")}</ul>` : "";
    const list = wait.length ? `<h4 class="day-choices-h">Alerts now</h4><ul class="day-choices-open">${wait.map((f) => `<li><button type="button" class="day-choices-alert" data-choose="${attr(f.id)}" aria-pressed="${pick === f.id}"><b>${t(f.coin)}</b>${side(f.side)}<span class="k">${t(family(f.setup))}</span><span class="k">${t(C.toConfirm(f) ? "Filled, not confirmed" : STEP[f.live.state] || "")}</span>${acctPill(f.book && ["next", "proposed"].includes(f.book.book) ? f.book.accountId : null)}${callPill(mine.get(f.id))}</button></li>`).join("")}</ul>` : "";
    const form = pick ? formHtml() : "";
    const rows = C.scoreRows(ans && ans.groups);
    const score = rows.length
      ? `<h4 class="day-choices-h">Scored in R</h4><p class="k">${t(`Since ${when(ans.since)}, every alert of the setups you chose on, each take once. A skipped trade's R is what it did without you.`)}</p>
        <div class="tbl-wrap" tabindex="0" role="region" aria-label="Your choices scored in R"><table class="trades day-choices-score"><thead><tr><th scope="col">Alerts</th><th scope="col" class="num">Count</th><th scope="col" class="num">Entered</th><th scope="col" class="num">Closed</th><th scope="col" class="num">Won</th><th scope="col" class="num">Total</th><th scope="col" class="num">Mean</th></tr></thead><tbody>${rows.map((r) => `<tr data-group="${r.key}"><th scope="row">${r.word}</th><td class="num">${r.n}</td><td class="num">${r.entered}</td><td class="num">${r.played}</td><td class="num">${r.won}</td><td class="num ${r.played ? (r.R > 0 ? "pos" : r.R < 0 ? "neg" : "") : ""}">${r.played ? C.R(r.R) : "-"}</td><td class="num">${r.meanR == null ? "-" : C.R(r.meanR)}</td></tr>`).join("")}</tbody></table></div>`
      : "";
    const past = calls.length ? `<h4 class="day-choices-h">Your last choices</h4><ol class="day-choices-past">${calls.slice(0, 20).map((c) => { const o = c.outcome || {}, f = c.facts || {}; const res = Number.isFinite(o.R) ? `<span class="${o.R > 0 ? "pos" : o.R < 0 ? "neg" : ""}">${C.R(o.R)}</span>` : o.ended ? "No trade" : "Open"; return `<li data-call="${attr(c.id)}"><time>${t(when(c.at))}</time><span class="day-choices-who"><b>${t(f.coin)}</b>${side(f.side)}${callPill(c)}</span><span class="day-choices-why">${t(c.reason)}${c.note ? `. ${t(c.note)}` : ""}</span><span class="day-choices-r">${res}</span></li>`; }).join("")}</ol>` : "";
    $("dayChoicesBody").innerHTML = cancels + list + form + (calls.length ? score + past : pick || !root.emptyState ? "" : emptyState(EMPTY.none));
    const can = pick && rec && draft.choice && draft.reason && !busy && !(rec.filled && of(pick));
    const canX = cancelPick && !busy;
    $("dayChoicesBtns").innerHTML = (canX ? `<button type="button" class="btn danger" id="dayChoicesCancelled">${ic("i-x")}I cancelled it</button>` : "") + (can ? `<button type="button" class="btn primary" id="dayChoicesSave">${ic("i-check")}Save the choice</button>` : "");
    $("dayChoicesBtns").hidden = !(can || canX);
  }
  function formHtml() {
    const f = (rec && rec.facts) || {}, reasons = (ans && ans.reasons) || { take: [], skip: [] };
    if (!rec) return `<div class="day-choices-form" aria-busy="true"><span class="skel-bar" style="width:60%"></span></div>`;
    const kv = [["Setup", f.setup], ["Step", STEP[f.state] || "-"], ["Level", px(f.level)], ["Entry", px(f.entry)], ["Stop", px(f.stop)], ["Target", px(f.target)], ["Alert at", `${when(f.alertAt)} Berlin`], ...(rec.account && several() ? [["Account", rec.account]] : [])];
    const seg = (name, items, cur, at) => `<div class="review-seg day-choices-seg" role="group" aria-label="${name}">${items.map(([k, w]) => `<button type="button" ${at}="${attr(k)}" aria-pressed="${cur === k}">${t(w)}</button>`).join("")}</div>`;
    const lines = C.recordLines(rec.record);
    // a take only for a trade the bodyguard proposes, a skip only before the fill. After the fill his choice stays
    const had = of(pick), locked = !!(rec.filled && had);
    const opts = [rec.proposed ? ["take", rec.filled ? "Take, it filled" : "Take"] : null, rec.filled ? null : ["skip", "Skip"]].filter(Boolean);
    const segs = locked ? `<p class="k">${t(`You chose to ${had.choice} it. The order has filled, so your choice stays.`)}</p>`
      : opts.length ? `${seg("Take or skip", opts, draft.choice, "data-choice")}${rec.proposed ? "" : `<p class="k">${t("The bodyguard does not propose this trade, so only a skip can be kept.")}</p>`}`
      : `<p class="k">${t("The bodyguard does not propose this trade and its order has filled. Nothing can be chosen.")}</p>`;
    return `<section class="day-choices-form" aria-label="Your choice on ${t(f.coin)}">
      <dl class="dash-kv">${kv.map(([k, v]) => `<div><dt>${k}</dt><dd>${t(v)}</dd></div>`).join("")}</dl>
      <div class="day-choices-rec"><b>${t(lines[0] || "")}</b>${lines.slice(1).map((l) => `<p>${t(l)}</p>`).join("")}</div>
      ${segs}
      ${draft.choice && !locked ? seg("The reason", (reasons[draft.choice] || []).map((r) => [r, r]), draft.reason, "data-reason") : ""}
      ${draft.choice && !locked ? `<label class="day-choices-note">In your words, if you like<input id="dayChoicesNote" type="text" maxlength="200" autocomplete="off" value="${attr(draft.note)}"></label>` : ""}
    </section>`;
  }
  async function choose(id) {
    pick = id; rec = null; cancelPick = null;
    const c = of(id); draft = c ? { choice: c.choice, reason: c.reason, note: c.note || "" } : { choice: "", reason: "", note: "" };
    paint();
    try { const r = await fetch(`/api/live/choices/record?id=${encodeURIComponent(id)}`, { cache: "no-store" }); if (pick === id && r.ok) rec = await r.json(); } catch (e) { /* the form waits */ }
    if (pick === id) paint();
  }
  async function save() {
    if (!pick || busy) return;
    busy = true; paint();
    try {
      const r = await fetch("/api/live/choices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: pick, choice: draft.choice, reason: draft.reason, note: draft.note, ...(draft.choice === "take" && rec && rec.account ? { account: rec.account } : {}) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || j.message || r.statusText);
      if (typeof toast === "function") toast(`Saved: ${draft.choice === "take" ? "taken" : "skipped"}, ${draft.reason}`, false);
      pick = null; rec = null; draft = { choice: "", reason: "", note: "" };
      await load();
      if (root.LiveView) LiveView.paint();
    } catch (e) { if (typeof toast === "function") toast(`Not saved: ${e.message}`, true); }
    busy = false; paint();
  }
  // his word that he cancelled the order on Kraken: the take stays in the record and leaves his accounts. With several
  // accounts it names the account he confirmed it on
  const cancelAcct = () => { const x = ((ans && ans.toCancel) || []).find((c) => c.id === cancelPick); return (x && x.account) || null; };
  async function cancelled() {
    if (!cancelPick || busy) return;
    busy = true; paint();
    try {
      const r = await fetch("/api/live/choices/cancel", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: cancelPick, ...(cancelAcct() ? { account: cancelAcct() } : {}) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || j.message || r.statusText);
      if (typeof toast === "function") toast("Saved: the order is cancelled", false);
      cancelPick = null;
      await load();
      if (root.LiveView) LiveView.paint();
    } catch (e) { if (typeof toast === "function") toast(`Not saved: ${e.message}`, true); }
    busy = false; paint();
  }
  function onClick(e) {
    const d = $("dayChoices");
    if (e.target === d || e.target.closest("#dayChoicesClose")) { d.close(); return; }
    const a = e.target.closest("[data-choose]"); if (a) { choose(a.dataset.choose); return; }
    const c = e.target.closest("[data-choice]"); if (c) { if (draft.choice !== c.dataset.choice) draft.reason = ""; draft.choice = c.dataset.choice; paint(); const b = d.querySelector(`[data-choice="${draft.choice}"]`); if (b) b.focus(); return; }
    const r = e.target.closest("[data-reason]"); if (r) { draft.reason = r.dataset.reason; paint(); const b = [...d.querySelectorAll("[data-reason]")].find((x) => x.dataset.reason === draft.reason); if (b) b.focus(); return; }
    const x = e.target.closest("[data-cancel]"); if (x) { cancelPick = x.dataset.cancel; pick = null; rec = null; paint(); return; }
    if (e.target.closest("#dayChoicesSave")) save();
    if (e.target.closest("#dayChoicesCancelled")) cancelled();
  }
  async function open(id) {
    const d = dialog();
    pick = null; rec = null; cancelPick = null;
    paint();
    if (!d.open) { d.showModal(); $("dayChoicesTitle").focus(); }
    await load();
    if (id && waiting().some((f) => f.id === id)) choose(id); else paint();
  }
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#dayChoicesBtn")) open(); });
  Object.assign(C, { open, load, of });
  Object.defineProperty(C, "answer", { get: () => ans }); // a getter, read at each paint (Object.assign would copy its first value)
})(typeof self !== "undefined" ? self : this);
