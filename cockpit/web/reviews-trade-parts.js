// Reviews, what a trade's page is made of: the messages, the numbers, the form, New trade's form, the icons, the folds, the path.
// One part of Reviews (reviews-view.js names every part). The parts share the object ReviewsParts (RV here): the page's
// state lives on it, and each part puts on it what the other parts use.
(function (RV) {
  const { KILLZONES, TFS_NEW, esc, price, pct, waitLine, phrasing, current, ranOf, rewardOf, rText } = RV;
  // ---- the trade
  function quickVocabulary(t) {
    // the answers Claude proposed for this trade stand in their groups; here: the trader's answers on every trade (one label
    // means one thing everywhere) and this trade's picks that are in no group
    const pr = t.proposal || {}, fixed = new Set((pr.right || []).concat(pr.better || [])), own = new Set();
    // the trader: "the verdict is so awfully long": the twelve labels used most on the other trades stand as chips, every
    // other one is reached through the field (its list offers them all); this trade's own picks always stand
    const count = new Map();
    for (const x of RV.trades || []) if (!x.deletedAt && x.id !== t.id) for (const q of x.tags || []) if (!fixed.has(q)) count.set(q, (count.get(q) || 0) + 1);
    const top = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12).map(([q]) => q);
    for (const q of top) own.add(q);
    for (const q of t.tags || []) if (!fixed.has(q)) own.add(q);
    const lastClaude = [...(t.dialog || [])].reverse().find((m) => m.from === "claude" && m.quick);
    return { own: [...own], all: [...count.keys()], suggested: lastClaude ? lastClaude.quick.filter((q) => !fixed.has(q) && !own.has(q)) : [] };
  }
  function message(m, i) {
    const who = m.from === "claude" ? "Claude" : "You";
    if (RV.editing && RV.editing.id === m.id) {
      return `<div class="review-msg ${m.from} editing"><span class="who">${who}</span><label class="sr" for="reviewEditBox">Edit the message</label><textarea id="reviewEditBox">${esc(RV.editing.text)}</textarea>` +
        `<div class="review-msg-acts"><button type="button" class="btn primary sm" data-msg-save="${esc(m.id)}">Save</button><button type="button" class="btn ghost sm" data-msg-cancel>Cancel</button></div></div>`;
    }
    const body = NexusText.richText(m.text, { question: m.from === "claude" }); // paragraphs, lists, the closing question apart
    const flags = m.from === "claude" && Array.isArray(m.system) && m.system.length ? `<div class="review-flags"><span class="k">Flagged for the system's fixes</span><ul>${m.system.map((x) => `<li><span class="clock">${esc(String(x.clock || "").slice(-5))}</span> ${esc(x.text)}${RV.flagBadge(RV.flagOf(RV.cur, x.text))}</li>`).join("")}</ul></div>` : "";
    return `<div class="review-msg ${m.from}"><span class="who">${who}${m.edited ? ' <span class="k">edited</span>' : ""}</span><div class="txt">${body}</div>${flags}${m.from === "claude" ? RV.offersHtml(m, i) : ""}` +
      `<div class="review-msg-acts">${RV.icon("edit", "Edit", `data-msg-edit="${esc(m.id)}"`)}${RV.icon("del", "Delete", `data-msg-del="${esc(m.id)}"`)}</div></div>`;
  }
  function phraseBox(box) {
    const p = phrasing[box];
    if (p === "asking") return waitLine("Claude is phrasing it. About 20 seconds.", "phrase");
    if (p && p.text) return `<div class="review-sugg"><p>${esc(p.text).replace(/\n/g, "<br>")}</p><div class="review-btns"><button type="button" class="btn sm" data-use="${box}">Use this</button><button type="button" class="btn ghost sm" data-drop="${box}">Keep mine</button></div></div>`;
    return `<button type="button" class="review-link" data-phrase="${box}">Phrase it with Claude</button>`;
  }
  const cell = (k, v) => `<div><span class="k">${k}</span><b>${v}</b></div>`;
  const numsHtml = (t) => cell("Entry", price(t.entry)) + cell(`Stop ${pct(t.stop, t.entry)}`, price(t.stop)) + cell("Target", price(t.target)) + cell("Reward", rewardOf(t).toFixed(1) + "R");
  // what the entry, the stop and the target sit at (server/reviews_claude.py entry_read: the chart at the entry and the trader's drawings)
  // (shown for each lesson, the trader's own positions on a trade; the trade itself carries no lines of it in the panel)
  function readLines(rd) {
    if (!rd) return "";
    const lv = (x) => `${esc(x.name)} ${price(x.price)}`;
    const entry = rd.entryIn && rd.entryIn.length ? `in ${rd.entryIn.map(esc).join(", ")}` : "not inside a gap or a channel";
    const beyond = rd.nearestBeyondStop && rd.nearestBeyondStop[0];
    const stop = rd.stopNearLevel && rd.stopNearLevel.length ? `at ${rd.stopNearLevel.map(esc).join(", ")}` : beyond ? `${beyond.pctFromStop}% before ${lv(beyond)}` : "no level near it";
    const way = rd.inTheWayToTarget || [];
    const target = rd.targetAtLevel && rd.targetAtLevel.length ? `at ${rd.targetAtLevel.map(esc).join(", ")}` : rd.targetIn && rd.targetIn.length ? `in ${rd.targetIn.map(esc).join(", ")}` : "at no level";
    return `<dl class="review-read"><dt>Entry</dt><dd>${entry}</dd><dt>Stop</dt><dd>${stop}</dd><dt>Target</dt><dd>${target}${way.length ? `<span class="k">, ${way.length} level${way.length === 1 ? "" : "s"} in the way, first ${lv(way[0])}</span>` : ""}</dd></dl>`;
  }
  const resultText = (res) => (!res ? "" : res.exit === "target" ? `Target hit, ${rText(res.R)}` : res.exit === "stop" ? `Stop hit, ${rText(res.R)}` : res.exit === "time" ? `Closed after 36 hours, ${rText(res.R)}` : res.exit === "open" ? "Still open" : res.exit === "unknown" ? "Not known, the 1m candles are missing" : "Never reached the entry");
  const resultClass = (res) => (res && res.exit === "target" ? "win" : res && res.exit === "stop" ? "loss" : res && res.exit === "time" ? (res.R > 0 ? "win" : "loss") : "");
  const minsText = (m) => (m == null ? "" : m < 90 ? `after ${m} min` : `after ${(m / 60).toFixed(1)} h`);
  function outcomeHtml(t) {
    if (t.rules && ranOf(t)) { // run to its stop or its target; when the study closed it earlier, that is said once
      const ran = ranOf(t), o = t.rules.outcome, study = o && o.exit === "time" && Number.isFinite(o.R) ? `<span class="k review-study">The study closed it at the day's end at ${rText(o.R)}. Your rule lets the trade run to its stop or target.</span>` : "";
      return `<p class="review-outcome"><span class="review-res ${resultClass(ran)}">${resultText(ran)}</span><span class="k"> ${minsText(ran.mins)}, the rules' trade</span>${study}</p>`;
    }
    if (t.rules && t.rules.outcome) {
      const o = t.rules.outcome, res = { exit: o.exit === "time" ? (o.R > 0 ? "target" : "stop") : o.exit, R: o.R };
      return `<p class="review-outcome"><span class="review-res ${resultClass(res)}">${o.exit === "time" ? `Closed at the day's end, ${rText(o.R)}` : resultText(res)}</span><span class="k"> ${minsText(o.mins)}, the rules' trade</span></p>`;
    }
    if (t.locked && t.result) return `<p class="review-outcome"><span class="review-res ${resultClass(t.result)}">${resultText(t.result)}</span><span class="k"> ${minsText(t.result.mins)}</span>${typeof RV.systemOf === "function" && RV.systemOf(t) ? "" : '<button type="button" class="review-link" id="reviewUnlock">Unlock to move it</button>'}</p>`; // a system trade's position is the system's
    return `<div class="review-lock"><button type="button" class="btn" id="reviewLock">Lock the position</button><span class="k">Fixes it and shows how it did.</span></div>`;
  }
  // the name and the why of the grade: two matching rows (label, input, Suggest), Claude's suggestions under each
  function formHtml(t) {
    const DISMISS = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
    const dismiss = (what) => `<button type="button" class="review-dismiss" data-dismiss="${what}" aria-label="Dismiss the suggested ${what}" title="Dismiss">${DISMISS}</button>`;
    const proposed = !RV.naming && !(t.name || "").trim() ? ((t.proposal || {}).names || []) : [];
    const nameSugg = RV.naming === "asking" ? waitLine("Claude is thinking of names. About 20 seconds.", "names") : Array.isArray(RV.naming) ? RV.naming.map((n) => `<button type="button" class="review-chipbtn" data-use-name="${esc(n)}">${esc(n)}</button>`).join("") + dismiss("names")
      : proposed.length ? proposed.map((n) => `<button type="button" class="review-chipbtn" data-use-name="${esc(n)}" title="Proposed by Claude with the verdict">${esc(n)}</button>`).join("") : "";
    const whySugg = RV.whying === "asking" ? waitLine("Claude is reading what the price did before the entry. About 20 seconds.", "why")
      : Array.isArray(RV.whying) ? RV.whying.map((w) => `<button type="button" data-use-why="${esc(w)}">${esc(w)}</button>`).join("") + dismiss("whys") : "";
    const gone = t.deletedAt ? " disabled" : "";
    // the name and the why are fields that grow with what is written (fit): all of it is visible, one line while it is short.
    // Each has the panel's full width, its label and Suggest on the line above (beside the label and a button a paragraph
    // stood in a narrow column: the trader, 2026-10-05, "don't look that great")
    return `<div class="review-form">
      <div class="review-form-row"><div class="review-field-head"><label for="reviewName">Name</label><button type="button" class="review-link" id="reviewSuggest" aria-label="Suggest names"${gone}>Suggest</button></div>
        <textarea id="reviewName" class="review-name" rows="1" placeholder="Name this setup" maxlength="120" autocomplete="off" spellcheck="false"${gone}>${esc(t.name)}</textarea></div>
      <div class="review-names" id="reviewNameMatches" hidden></div>
      ${nameSugg ? `<div class="review-names review-sugg-row">${nameSugg}</div>` : ""}
      ${t.grade && !t.deletedAt ? `<div class="review-form-row"><div class="review-field-head"><label for="reviewWhy">Why ${esc(t.grade)}</label><button type="button" class="review-link" id="reviewSuggestWhy" aria-label="Suggest a why">Suggest</button></div>
        <textarea id="reviewWhy" rows="1" placeholder="What makes it ${esc(t.grade)}" maxlength="600" autocomplete="off">${esc(t.gradeWhy || "")}</textarea></div>
      ${whySugg ? `<div class="review-whys review-sugg-row">${whySugg}</div>` : ""}` : ""}
    </div>`;
  }
  // the names already in use that hold what is being typed: one click uses one (a setup of the same kind keeps one name)
  function paintNameMatches(typed) {
    const el = $("reviewNameMatches"); if (!el) return;
    const q = (typed || "").trim().toLowerCase(), t = current();
    const hits = q.length < 2 ? [] : [...new Set((RV.trades || []).filter((x) => x !== t && !x.deletedAt).map((x) => x.name).filter(Boolean))].filter((n) => n.toLowerCase().includes(q) && n.toLowerCase() !== q).slice(0, 4);
    el.hidden = !hits.length;
    el.innerHTML = hits.map((n) => `<button type="button" class="review-chipbtn" data-use-name="${esc(n)}" title="A name already in use">${esc(n)}</button>`).join("");
  }

  // New trade: the coin, the timeframe and the moment, then the chart opens there in replay
  const localOf = (ms) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(ms)).replace(" ", "T");
  function quickMoments() {
    // the last start of each killzone in New York time (London 02:00, New York AM 09:30, New York PM 13:30), and a day ago
    const out = [], now = Date.now();
    if (typeof NexusOverlay !== "undefined") for (const name of KILLZONES) {
      const s = NexusOverlay.SETTINGS.sessions.find((x) => x.name === name); if (!s) continue;
      for (let t = Math.floor(now / 60000) * 60000, k = 0; k < 3 * 1440; k++, t -= 60000) if (NexusOverlay.inSession(t, s) && !NexusOverlay.inSession(t - 60000, s)) { out.push([`Last ${name}`, t]); break; }
    }
    out.push(["A day ago", now - 86400000]);
    return out;
  }
  // a new trade's position is drawn on its own coin's candles only, never on the chart that was there before
  const draftOnChart = () => { const c = typeof ChartView !== "undefined" && ChartView.chart; /* a const of the page, never a window property */ return !!(RV.draft && c && c.state && ChartView.review && ChartView.review.t && ChartView.review.t.id === "new" && String(c.state.ready || "").startsWith(`${RV.draft.coin}|`) && c.bars.length && c.onChart && c.onChart.coin === RV.draft.coin); }; // the coin, on any timeframe the trader switched to
  function pickHtml() {
    const p = RV.picking;
    return `<div class="review-new">
      <h3 class="review-h">New trade</h3>
      <p class="review-note">Pick where to look. The chart opens there in replay. Step forward to your entry and draw a long or a short.</p>
      <fieldset class="review-field"><legend>Coin</legend><div class="review-coins">${WATCHLIST.map((c) => `<button type="button" data-pick-coin="${c}" aria-pressed="${p.coin === c}">${c}</button>`).join("")}</div></fieldset>
      <fieldset class="review-field"><legend>Timeframe</legend><div class="review-seg">${TFS_NEW.map(([v, n]) => `<button type="button" data-pick-tf="${v}" aria-pressed="${p.tf === v}">${n}</button>`).join("")}</div></fieldset>
      <fieldset class="review-field"><legend>Moment, Berlin time</legend>
        <div class="review-quick">${quickMoments().map(([n, t]) => `<button type="button" class="review-chipbtn" data-pick-at="${t}">${esc(n)}</button>`).join("")}</div>
        <label class="sr" for="reviewNewAt">Date and time, Berlin</label><input id="reviewNewAt" type="datetime-local" step="60" value="${esc(p.at)}"></fieldset>
      <p class="review-err" id="reviewNewErr" role="alert" hidden></p>
      <div class="review-btns"><button type="button" class="btn primary" id="reviewNewGo">Open the chart</button><button type="button" class="btn ghost" id="reviewNewCancel">Cancel</button></div></div>`;
  }

  // the small icon buttons of the review: each says what it does to a screen reader and in its tip
  const IC = {
    up: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 12.5v-9M4 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    down: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M4 9l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    del: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5v-2h3v2M4.5 4.5l.6 8.5h5.8l.6-8.5M6.8 7v3.8M9.2 7v3.8" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    edit: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13l.6-2.8L10.9 3a1.3 1.3 0 0 1 1.9 0l.3.3a1.3 1.3 0 0 1 0 1.9L5.8 12.4z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    go: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 5v3.2l2 1.3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  };
  IC.chev = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  IC.list = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M6 3v10" stroke="currentColor" stroke-width="1.3"/></svg>';
  IC.check = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // ---- the page folds (the trader, 2026-10-06: "make sure collapsible and sidebar closable ... fun and easy to use"): each
  // part of a trade's page closes and opens from its heading and stays so on every trade; the list of trades hides to give
  // the chart its room. Kept in this browser.
  const stored = (key, empty) => { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? empty : v; } catch (e) { return empty; } };
  const store = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* storage is full or off: the page still works */ } };
  const folds = stored("nexusLabFolds", {});
  RV.listHidden = stored("nexusLabList", true) === false;
  const sec = (part, title, body) => `<h4 class="review-sec-h"><button type="button" class="review-fold" data-fold="${part}" aria-expanded="${!folds[part]}">${IC.chev}<span>${title}</span></button></h4><div class="review-body"${folds[part] ? " hidden" : ""}>${body}</div>`;
  function setFold(part, folded) {
    folds[part] = !!folded; store("nexusLabFolds", folds);
    const el = document.querySelector(`#reviewDetail [data-part="${part}"]`); if (!el) return;
    const b = el.querySelector(".review-fold"), body = el.querySelector(".review-body");
    if (b) b.setAttribute("aria-expanded", String(!folded)); if (body) body.hidden = !!folded;
    if (!folded) el.querySelectorAll("textarea").forEach(RV.fit);
  }
  function goTo(part) { setFold(part, false); const el = document.querySelector(`#reviewDetail [data-part="${part}"]`); if (el) el.scrollIntoView({ block: "start" }); }
  const applyList = () => { const el = document.querySelector(".review"); if (el) el.classList.toggle("no-list", RV.listHidden); if (typeof RV.setPanel === "function") RV.setPanel(RV.panelW); };
  // The path: the four parts of a review in their order, each saying where it stands, each one click away.
  function pathHtml(t) {
    const d = t.dialog || [], lastC = [...d].reverse().find((m) => m.from === "claude"), steps = RV.scriptOf(t).steps.length, ms = RV.momentsOf(t).filter((m) => m.part !== "context").length, named = !!(t.name || "").trim();
    const parts = [
      ["talk", "Talk", RV.talkDone(t), RV.talkDone(t) ? "done" : d.length ? "started" : "not yet"], // the count is in the talk's card
      ["story", "Story", (t.story || []).length > 0 && !RV.storyOld(t), (t.story || []).length ? (RV.storyOld(t) ? "old" : `${t.story.length} lines`) : ms ? "not yet" : "no candles"],
      ["verdict", "Verdict", !!(t.grade && named), t.grade ? (named ? t.grade : `${t.grade}, no name`) : "no grade"],
      ["script", "Script", steps > 0, steps ? `${steps} step${steps === 1 ? "" : "s"}` : "empty"],
    ];
    // before the talk is done only the talk can be walked to: the rest says it comes after it and gives nothing away
    const open = RV.afterTalkShown(t);
    return parts.map(([part, name, done, st0], k) => { const shut = !open && part !== "talk", st = shut ? "later" : st0; done = done && !shut; return `<button type="button" data-go="${part}" data-done="${done}"${shut ? ' disabled title="After the talk"' : ""}><span class="n" aria-hidden="true">${done ? IC.check : ""}</span><span class="nm">${name}</span><span class="st">${esc(st)}</span></button>`; }).join("");
  }
  function paintPath(t) { const el = $("reviewPath"); if (el && t && current() === t) el.innerHTML = pathHtml(t); }
  // what the talk settled (Claude's running list with its last answer), as lines of the script not taken yet
  const kindSay = (x) => (x.kind === "step" ? (x.must ? "Step, must" : "Step, nice to have") : RV.KIND_WORDS[x.kind]);
  function openSettled(t) {
    const m = [...(t.dialog || [])].reverse().find((x) => x.from === "claude" && (x.settled || []).length), named = !!(t.name || "").trim();
    const all = m ? m.settled.map((x) => ({ kind: x.kind === "valid" || x.kind === "invalid" ? x.kind : "step", must: x.kind !== "nice", text: x.text })) : [];
    return all.filter((x) => !(named && RV.ground.some((g) => RV.same(g.setup, t.name) && RV.same(g.text, x.text))));
  }
  // the lines leave once Claude's redo wrote the script (it read the whole talk; its wording differs from the talk's lines, so
  // they would stand as "not taken" forever), or when the trader hides them (2026-10-10: "why this still exist after i did
  // the re-do with claude")
  const redoWroteScript = (t) => (t.versions || []).some((v) => v.why === "before Claude's new review was used") && RV.scriptOf(t).steps.length > 0;
  function settledHtml(t) {
    const lines = openSettled(t), named = !!(t.name || "").trim(); if (!lines.length || t.settledHidden || redoWroteScript(t) || RV.filledIn(t)) return "";
    return `<div class="review-settled"><h5>From your talk with Claude <button type="button" class="review-link" id="reviewSettledHide" aria-label="Hide what the talk settled">Hide</button></h5><p class="k">${named ? "What you two settled. Take the lines that are right into the script." : "What you two settled. Name the setup to take these into its script."}</p>
      <ul>${lines.map((x, k) => `<li><span class="kind">${kindSay(x)}</span><span class="txt">${esc(x.text)}</span>${named ? `<button type="button" class="review-act" data-settled-add="${k}">Add</button>` : ""}</li>`).join("")}</ul>
      ${named && lines.length > 1 ? '<div class="review-btns"><button type="button" class="btn sm" id="reviewSettledAll">Add all</button></div>' : ""}</div>`;
  }
  Object.assign(RV, {
    quickVocabulary, message, phraseBox, numsHtml, readLines, resultText, resultClass, outcomeHtml, formHtml, paintNameMatches, localOf,
    draftOnChart, pickHtml, IC, stored, store, folds, sec, setFold, goTo, applyList, pathHtml, paintPath, openSettled, settledHtml
  });
})(ReviewsParts);
