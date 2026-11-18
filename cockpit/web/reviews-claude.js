// Reviews, the talk with Claude: what it offers, what is kept, sending a message, starting over, the wording.
// One part of Reviews (reviews-view.js names every part). The parts share the object ReviewsParts (RV here): the page's
// state lives on it, and each part puts on it what the other parts use.
(function (RV) {
  const {
    esc, api, claude, phrasing, compose, byId, current, paintList, phraseBox, IC, closeTalk, icon, same, scriptOf, sameLine, lastClaude,
    talkDone, afterTalk, paintDetail, hint, replace, change, orderOf, setOrder, confirmDelete
  } = RV;
  // ---- Claude
  // What Claude offers with an answer: replies to its question in one click (the newest answer only), and things to do
  // on the chart or in the review. Nothing happens until the trader clicks.
  const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const agreed = (text, setup) => RV.ground.some((g) => g.text.toLowerCase() === text.toLowerCase() && (g.setup || "").toLowerCase() === (setup || "").toLowerCase());
  const SCRIPT_ACTS = { rule: "Add to the script as a must", nice: "Add as a nice to have", valid: "Add: still counts when", invalid: "Add: does not count when" };
  function offersHtml(m, i) {
    const t = current(), last = t && i === (t.dialog || []).length - 1;
    const replies = last && !RV.thinking && !m.done && (m.replies || []).length ? `<div class="review-offer-grp"><p class="review-offer-h">Answer in one click</p><div class="review-replies" role="group" aria-label="Answer in one click">${m.replies.map((r, k) => `<button type="button" data-reply="${esc(m.id)}:${k}">${esc(r)}</button>`).join("")}</div></div>` : "";
    // a chart action: its verb, then what it is about ("Go to 09:09" and "The sweep's high", never run together)
    const chartAct = (at, verb, label) => `<li><button type="button" class="review-act review-chart-act" ${at} aria-label="${esc(label ? `${verb}, ${label}` : verb)}"><span class="review-act-v">${verb}</span>${label ? `<span class="review-act-l">${esc(label)}</span>` : ""}</button></li>`;
    // the rest is something to keep from this answer: a line for the why, the name, every trade, or the script
    const keepRow = (a, at) => {
      if (a.do === "why") { const done = (t.gradeWhy || "").trim() === a.text.trim(); return `<li><span class="review-act-text">${esc(a.text)}</span><button type="button" class="review-act" ${at}${done ? " disabled" : ""}>${done ? "Used as the why" : "Use as the why"}</button></li>`; }
      if (a.do === "name") { const done = same(t.name, a.text); return `<li><span class="review-act-text">${esc(a.text)}</span><button type="button" class="review-act" ${at}${done ? " disabled" : ""}>${done ? "Named" : "Use as the name"}</button></li>`; }
      if (a.do === "remember") { const done = agreed(a.text, ""); return `<li><span class="review-act-text">${esc(a.text)}</span><button type="button" class="review-act" ${at}${done ? " disabled" : ""}>${done ? "Remembered" : "Remember this"}</button></li>`; }
      if (SCRIPT_ACTS[a.do]) { const done = t && agreed(a.text, t.name); return `<li><span class="review-act-text">${esc(a.text)}</span><button type="button" class="review-act" ${at}${done ? " disabled" : ""}>${done ? "In the script" : SCRIPT_ACTS[a.do]}</button></li>`; }
      return "";
    };
    const onChart = [], acts = [];
    (m.actions || []).forEach((a, k) => {
      const at = `data-act="${esc(m.id)}:${k}"`, clock = a.time ? hhmm.format(new Date(a.time)) : "";
      if (a.do === "show") onChart.push(chartAct(at, Number.isFinite(a.price) ? "Show the level" : "Show", a.label));
      else if (a.do === "goto") onChart.push(chartAct(at, `Go to ${clock}`, a.label && a.label !== clock ? a.label : ""));
      else if (a.do === "try") onChart.push(chartAct(at, "Try this position", a.label));
      else if (a.do === "box") onChart.push(chartAct(at, "Draw the zone", a.label));
      else if (a.do === "leg") onChart.push(chartAct(at, "Draw the leg", a.label));
      else if (a.do === "fib") onChart.push(chartAct(at, "Draw the fib", a.label)); // the trader's own Fib tool
      else if (a.do === "order" && t && t.source === "mine") onChart.push(chartAct(at, orderOf(t) === a.time && Number.isFinite(t.orderAt) ? `The order is at ${clock}` : `Set the order at ${clock}`, a.label));
      else acts.push(keepRow(a, at));
    });
    const grp = (title, items, cls) => (items.length ? `<div class="review-offer-grp"><p class="review-offer-h">${title}</p><ul class="review-acts ${cls}">${items.join("")}</ul></div>` : "");
    return replies + grp("On the chart", onChart, "review-chart-acts") + grp("Keep from this answer", acts.filter(Boolean), "");
  }
  // the setup's rules against this trade, as Claude last checked them
  function checksHtml(t) {
    const m = [...(t.dialog || [])].reverse().find((x) => x.from === "claude" && (x.checks || []).length);
    if (!m) return "";
    const word = { yes: "Kept", no: "Broken", unsure: "Unclear" }, steps = scriptOf(t).steps, rest = m.checks.filter((c) => !steps.some((g) => sameLine(g.text, c.rule)));
    if (!rest.length) return "";
    return `<ul class="review-checks" aria-label="What Claude checked on this trade">${rest.map((c) => `<li class="${esc(c.ok)}"><b>${word[c.ok] || "Unclear"}</b><span>${esc(c.rule)}</span></li>`).join("")}</ul>`;
  }
  function groundHtml(t) {
    const mine = RV.ground.filter((g) => !g.setup); // a setup's own lines are its script, below the verdict
    if (!mine.length || !t) return "";
    // each line says the trade it was kept on, grouped: one heading per trade, its lines under it
    const when = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const head = (id) => {
      if (id === t.id) return { k: "this", text: "Kept in this talk" };
      const o = byId(id);
      if (!o) return { k: id || "none", text: id ? "From a trade you deleted" : "Kept before trades were named" };
      return { k: id, text: `From your ${o.coin} ${o.side === 1 ? "buy" : "sell"} of ${when.format(new Date(o.entryTime)).replace(",", "")}`, name: (o.name || "").trim() };
    };
    const groups = [];
    for (const g of mine) { const h = head(g.trade); let grp = groups.find((x) => x.h.k === h.k); if (!grp) groups.push((grp = { h, lines: [] })); grp.lines.push(g); }
    const elsewhere = mine.some((g) => g.trade !== t.id);
    const body = groups.map(({ h, lines }) => `<div class="review-ground-grp"><p class="review-ground-src">${esc(h.text)}${h.name ? `<span class="nm">${esc(h.name)}</span>` : ""}</p><ul>${lines.map((g) => `<li><span class="txt">${esc(g.text)}</span>${icon("del", "Remove", `data-ground-del="${esc(g.id)}"`)}</li>`).join("")}</ul></div>`).join("");
    return `<details class="review-ground"><summary aria-label="${elsewhere ? "Agreed on your other trades" : "Agreed in this talk"}, ${mine.length}"><span class="t">Agreed</span><span class="n">${mine.length}</span><span class="chev">${IC.chev}</span></summary><div class="review-ground-body"><p class="review-ground-title">${elsewhere ? "Agreed on your other trades" : "Agreed in this talk"}</p><p class="review-ground-note">Kept with Remember this. Claude reads them as rules for every trade: remove one that holds only for its setup.</p>${body}</div></details>`;
  }
  async function doAct(t, a, b) {
    if (a.do === "show") { if (ChartView.mark(a)) hint(Number.isFinite(a.price) ? `${a.label} is marked on the chart.` : "The replay is at that moment."); }
    else if (a.do === "goto") { if (ChartView.gotoMoment(a.time)) hint(`The replay is at ${hhmm.format(new Date(a.time))}.`); }
    else if (a.do === "order") await setOrder(a.time); // Claude offered when the order was set, the trader's click sets it
    else if (a.do === "box" || a.do === "leg" || a.do === "fib") { if (ChartView.mark(a)) hint(`${a.label} is on the chart. Move it where it belongs: Claude sees where it stands.`); else hint("That could not be drawn here."); }
    else if (a.do === "try") { if (ChartView.tryPosition(a)) hint("That position is beside yours, under Your lessons, with how it did."); else hint("That stop is on the wrong side of the entry."); }
    else if (a.do === "why") { t.gradeWhy = a.text; if (await change({ gradeWhy: a.text })) hint("That is the why of your grade now. It shows in Your verdict."); }
    else if (a.do === "name") { t.name = a.text; if (await change({ name: a.text })) hint(`The setup is named "${a.text}". Its script is kept under that name.`); }
    else if (a.do === "remember" || SCRIPT_ACTS[a.do]) {
      const line = !!SCRIPT_ACTS[a.do];
      if (line && !(t.name || "").trim()) { hint("Name the setup first: its script belongs to its name."); return; }
      b.disabled = true;
      try { RV.ground = (await api("POST", "/api/reviews/ground", { text: a.text, setup: line ? t.name.trim() : "", trade: t.id, kind: a.do === "valid" || a.do === "invalid" ? a.do : "step", must: a.do !== "nice" })).ground; const sc = $("reviewDetail").scrollTop; paintDetail(); $("reviewDetail").scrollTop = sc; }
      catch (err) { b.disabled = false; hint(err.message); }
    }
  }
  async function send(text, quiet) { // quiet: the answer shows elsewhere (the script's checks): the talk's window stays as it is
    const t = current(), box = $("reviewAsk"); if (!t || RV.thinking) return;
    const msg = (typeof text === "string" ? text : (box && box.value) || "").trim(), again = text === null && (t.dialog || []).length && t.dialog[t.dialog.length - 1].from === "trader";
    if (!msg && !again) { hint((t.dialog || []).length ? "Write your message first." : "Write what you see first."); if (box) box.focus(); return; }
    RV.thinking = true; if (!quiet) RV.talkOpen = true;
    if (msg) { t.dialog = (t.dialog || []).concat([{ id: "pending", from: "trader", text: msg, at: Date.now() }]); compose[t.id] = ""; }
    paintDetail(); const c0 = $("reviewConv"); if (c0) c0.lastElementChild.scrollIntoView({ block: "nearest" });
    try {
      const d = await claude("talk", "/api/reviews/trades/ask", { id: t.id, message: msg || undefined, chart: await ChartView.contextAt(), picture: ChartView.picture() || undefined }); // the chart goes along, as data and as a picture
      replace(d.trade);
    } catch (e) {
      t.dialog = t.dialog.filter((m) => m.id !== "pending");
      if (e.stopped) { // the message stays as sent, unanswered; Ask again is one click
        RV.thinking = false;
        try { const all = (await api("GET", "/api/reviews/trades")).trades || [], now = all.find((x) => x.id === t.id); if (now) replace(now); } catch { compose[t.id] = msg; }
        if (RV.cur === t.id) paintDetail(); hint("Stopped. Your message is kept, Claude did not answer it. Ask again or write on."); return;
      }
      compose[t.id] = msg;
      RV.thinking = false; paintDetail(); hint(e.message); return;
    }
    RV.thinking = false;
    if (RV.cur === t.id) { paintDetail(); const c = $("reviewAsk"); if (c) c.scrollIntoView({ block: "nearest" }); }
    paintList();
    { const now = byId(t.id), c = now && lastClaude(now); if (c && c.done && c.wrapped && !talkDone(t)) { closeTalk(); afterTalk(now); } } // Finish wrapped it up: the fill starts
    // nothing is asked of Claude by itself; the talk done offers "Fill the review from the talk" (talkState)
  }
  // start over: the talk alone, or the whole review; asked first, the review so far kept in the history
  async function startOver(t, kind) {
    const n = ((t.versions || []).slice(-1)[0] || { n: 0 }).n + 1;
    const say = kind === "talk"
      ? ["Start the talk over?", `The talk and what Claude wrote from it (what happened, its verdict proposal) are kept in the history as version ${n} and start empty. Your grade, name and position stay.`, "Start the talk over"]
      : ["Clean this review?", `Everything of the review is kept in the history as version ${n}: the talk, what happened, the verdict, the name and the lock start empty, as if you just opened the trade. The position stays. Press Go to read it again.`, "Clean the review"];
    if (!(await confirmDelete(...say))) return;
    try { replace((await api("POST", "/api/reviews/trades/restart", { id: t.id, kind })).trade); hint(kind === "talk" ? `The talk starts over. Version ${n} is in the history.` : `The review is clean. Version ${n} is in the history.`); } catch (err) { hint(err.message); return; }
    compose[t.id] = ""; RV.editing = null; RV.naming = null; RV.whying = null; if (kind === "review") RV.talkOpen = false;
    const sc = $("reviewDetail").scrollTop; paintDetail(); paintList(); $("reviewDetail").scrollTop = sc;
  }
  async function askPhrase(box) {
    const t = current(), text = ($(box).value || "").trim(); if (!t) return;
    if (!text) { hint("Write a few words first, Claude phrases them."); $(box).focus(); return; }
    phrasing[box] = "asking"; paintPhrase(box);
    try {
      const d = await claude("phrase", "/api/reviews/phrase", { id: t.id, text });
      if (RV.cur === t.id) { phrasing[box] = { text: d.text }; paintPhrase(box); }
    } catch (e) { delete phrasing[box]; paintPhrase(box); hint(e.message); }
  }
  const paintPhrase = (box) => { const el = document.querySelector(`.review-phrase[data-for="${box}"]`); if (el) el.innerHTML = phraseBox(box); };
  async function saveDialog(dialog, note) { const t = await change({ dialog }); if (t && note) hint(note); }
  Object.assign(RV, { hhmm, offersHtml, checksHtml, groundHtml, doAct, send, startOver, askPhrase, paintPhrase, saveDialog });
})(ReviewsParts);
