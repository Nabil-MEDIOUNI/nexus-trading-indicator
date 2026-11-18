// Reviews, the review as a story: the talk's window, the setup's script, what happened, Claude's redo and the versions, the verdict.
// One part of Reviews (reviews-view.js names every part). The parts share the object ReviewsParts (RV here): the page's
// state lives on it, and each part puts on it what the other parts use.
(function (RV) {
  const {
    berlin, esc, price, api, claude, waitLine, reads, cachedReads, byId, current, rOf, titleOf, rText, paintList, IC, sec, paintPath,
    openSettled, settledHtml
  } = RV;
  // ---- the talk's window (the trader, 2026-10-06: "i need the talk to become in a modal conversation instead, i can't have
  // a never ending scrollable sidebar"). The conversation is a window over the list and the trade's page: the chart stays whole
  // beside it and works (Claude's Go to, Show and Draw act on it), the messages scroll inside the window, the box to write in
  // stays at its foot. The trade's page keeps only where the talk stands and Claude's last words.
  RV.talkOpen = false;
  const FINISH = "Finish the talk now. No more questions: for anything still open, take your best assumption, list everything settled, and say you are done.";
  function talkSummary(t) {
    const d = t.dialog || [], lastC = [...d].reverse().find((m) => m.from === "claude"), waits = d.length && d[d.length - 1].from === "trader" && !RV.thinking;
    const last = lastC && !talkDone(t) ? `<div class="review-last"><span class="who">Claude, last</span>${NexusText.richText(lastC.text, { question: true })}</div>` : "";
    const count = `${d.length} message${d.length === 1 ? "" : "s"}`, note = RV.thinking ? "Claude is answering." : waits ? `${count}. Your last one has no answer yet.` : d.length ? count : "Tell the story in your words, or let Claude start.";
    const say = RV.thinking ? "Claude is answering." : waits ? "Your last message has no answer yet." : d.length ? "" : "Tell the story in your words, or let Claude start.";
    const after = talkDone(t) ? "" : '<p class="k review-after">After the talk: what happened, what the talk found the system missed, your verdict and the script.</p>';
    // where the talk stands, in one line with a dot: not started, waiting for Claude or for you, done
    const stand = !d.length ? ["new", "Not started"] : RV.thinking ? ["busy", "Claude is answering"] : talkDone(t) ? ["done", `Done, ${count}`] : talkReady(t) ? ["open", `${count}, Claude has what it needs`] : waits ? ["busy", `${count}, your last one has no answer yet`] : ["open", `${count}, Claude is waiting for your answer`];
    const asks = !RV.talkOpen && lastC && !lastC.done && !waits && !RV.thinking ? (lastC.text.match(/[^.!?\n]*\?(?=\s*$)/) || [""])[0].trim() : "";
    const head = `<p class="review-talk-stand ${stand[0]}"><span class="dot" aria-hidden="true"></span>${esc(stand[1])}</p>${asks ? `<p class="review-talk-asks"><span class="k">Claude asks</span>${esc(asks)}</p>` : ""}`;
    const button = `<div class="review-talk-in"><button type="button" class="btn${d.length && !talkDone(t) ? " primary" : ""}" id="reviewTalkOpen" aria-expanded="${RV.talkOpen}">${d.length ? "Open the talk" : "Start the talk"}</button>${!d.length && say ? `<span class="k">${say}</span>` : ""}</div>`;
    return `<div class="review-talk-card">${head}${RV.talkOpen ? "" : talkState(t)}${button}${after}</div>`;
  }
  // more ways on from the box to write in: ask again when the last message got no answer, and finish the talk (Claude stops
  // asking, takes its best assumption for what is open and says it is done)
  function talkMore(t) {
    const d = t.dialog || [], last = d[d.length - 1], lastC = [...d].reverse().find((m) => m.from === "claude"); if (RV.thinking || !d.length) return "";
    return (last.from === "trader" ? '<button type="button" class="btn ghost" id="reviewRetry">Ask Claude again</button>' : "") + (lastC && !lastC.done ? '<button type="button" class="btn ghost" id="reviewFinish">Finish the talk with Claude</button>' : "");
  }
  function paintTalk(t, html) {
    const win = $("reviewTalk"), body = $("reviewTalkBody"); if (!win || !body) return;
    const back = $("reviewTalkBack");
    if (!t || t.deletedAt || !RV.talkOpen) { if (!t || t.deletedAt) RV.talkOpen = false; win.hidden = true; if (back) back.hidden = true; body.innerHTML = ""; return; }
    if (back) back.hidden = false;
    if (win.hidden) { const h = $("reviewTalkHint"); if (h) h.textContent = ""; }
    const held = document.activeElement && document.activeElement.closest && document.activeElement.closest("#reviewTalk") ? document.activeElement.id : null; // the window keeps the keys through a repaint
    const old = $("reviewConv"), was = old ? { top: old.scrollTop, end: old.scrollHeight - old.scrollTop - old.clientHeight < 40, n: old.children.length } : null;
    body.innerHTML = html; win.hidden = false;
    $("reviewTalkSub").textContent = `${t.coin} ${t.side === 1 ? "buy" : "sell"}, ${titleOf(t)}`;
    const rs = $("reviewTalkRestart"); if (rs) rs.hidden = !(t.dialog || []).length || RV.thinking;
    // what was agreed on other trades: a small button in the head that opens over the talk (it took a row of the talk's room)
    const ag = $("reviewTalkAgreed"); if (ag) { const was = ag.querySelector("details"), open = was && was.open; ag.innerHTML = RV.groundHtml(t); const now = ag.querySelector("details"); if (now && open) now.open = true; }
    body.querySelectorAll("textarea").forEach(RV.fit);
    if (held !== null) { const f = (held && $(held)) || $("reviewAsk"); if (f) f.focus({ preventScroll: true }); }
    const conv = $("reviewConv"); if (conv) conv.scrollTop = !was || was.end || conv.children.length !== was.n ? conv.scrollHeight : was.top; // the newest in view, unless the trader reads further up
  }
  function openTalk() {
    if (!current()) return;
    RV.talkOpen = true; const sc = $("reviewDetail").scrollTop; RV.paintDetail(); $("reviewDetail").scrollTop = sc;
    const box = $("reviewAsk"); if (box) box.focus();
  }
  function closeTalk() {
    if (!RV.talkOpen) return;
    RV.talkOpen = false; const sc = $("reviewDetail").scrollTop; RV.paintDetail(); $("reviewDetail").scrollTop = sc;
    const b = $("reviewTalkOpen"); if (b) b.focus();
  }
  // where the talk stands: what Claude still calls open, or its word that it has what the script needs
  // inWindow: in the talk's window the open points are one compact row of tags, so the conversation keeps its room (2026-10-11)
  function talkState(t, inWindow) {
    const m = [...(t.dialog || [])].reverse().find((x) => x.from === "claude"); if (!m || RV.thinking) return "";
    // what Claude says the script holds, folded in the window so the talk keeps its room
    const holds = `<details class="review-holds"><summary>What it holds</summary><p>${esc(m.done)}</p></details>`;
    if (m.done && !talkDone(t)) return `<div class="review-ready"><p><b>Claude has what the script needs.</b> Talk on, or wrap up.</p>${holds}<button type="button" class="btn sm" id="reviewWrap">Wrap up the talk</button></div>`;
    if (m.done) {
      const filled = (t.story || []).length > 0 && !storyOld(t);
      const fill = '<button type="button" class="btn sm primary" id="reviewFill" data-tip="Claude writes what happened, proposes the verdict and drafts the script, for you to check">Fill the review with Claude</button>';
      const act = filling[t.id] ? waitLine("Claude is filling the review from this talk.", "fill")
        : filled ? '<button type="button" class="btn sm" id="reviewToScript">Go to the script</button>'
        : inWindow ? fill : fill + '<span class="k">Claude writes what happened, proposes the verdict and drafts the script, for you to check.</span>';
      if (inWindow) return `<div class="review-done review-ready"><p><b>Talk wrapped up.</b> Write on to open it again.</p>${holds}<div class="review-btns">${act}</div></div>`;
      return `<div class="review-done"><p><b>Claude has what the script needs.</b> ${esc(m.done)}</p><div class="review-btns">${act}</div></div>`;
    }
    if (inWindow && (m.open || []).length) return `<div class="review-open review-open-row"><span class="review-open-h">Still open</span>${m.open.map((x) => `<span class="review-open-tag">${esc(x.charAt(0).toUpperCase() + x.slice(1))}</span>`).join("")}</div>`;
    return (m.open || []).length ? `<div class="review-open"><p class="review-open-h">Still open</p><ul>${m.open.map((x) => `<li>${esc(x.charAt(0).toUpperCase() + x.slice(1))}</li>`).join("")}</ul></div>` : "";
  }
  const icon = (name, label, attrs) => `<button type="button" class="review-icon" ${attrs} aria-label="${label}" title="${label}">${IC[name]}</button>`;

  // ---- the setup's script: where the story of a trade leads. The trader, 2026-10-05: "the review filling to feel like a
  // story that leads to have a defined system with rules that helps the system reproduce the trade". A script belongs to a
  // setup's name: its steps in the order they happen, each a must or a nice to have, the cases where the setup still counts
  // and the ones where it does not. The trader writes it, Claude drafts and adds to it (the trader takes each line), and
  // every trade with that name is checked against it. Kept with what the two agreed (/api/reviews/ground).
  const drafts = {}; // trade id -> "asking", or Claude's draft { steps, valid, invalid, ask }
  RV.ruleEdit = null; // the id of the line being changed
  const same = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
  const scriptOf = (t) => { const mine = RV.ground.filter((g) => (t.name || "").trim() && same(g.setup, t.name)), k = (g) => (g.kind === "valid" || g.kind === "invalid" ? g.kind : "step"); return { steps: mine.filter((g) => k(g) === "step"), valid: mine.filter((g) => k(g) === "valid"), invalid: mine.filter((g) => k(g) === "invalid") }; };
  const loose = (x) => (x || "").trim().toLowerCase().replace(/[\s.;:!]+$/, ""), sameLine = (a, b) => loose(a) === loose(b); // a step and its check, whatever the last full stop
  const lastChecks = (t) => { const m = [...(t.dialog || [])].reverse().find((x) => x.from === "claude" && (x.checks || []).length); return m ? m.checks : []; };
  const draftLines = (d) => (d && d !== "asking" ? d.steps.map((x) => ({ kind: "step", must: x.must, text: x.text, on: x.on, time: x.time })).concat(d.valid.map((x) => ({ kind: "valid", text: x })), d.invalid.map((x) => ({ kind: "invalid", text: x }))) : []);
  const KIND_WORDS = { valid: "Still counts when", invalid: "Does not count when" };
  function scriptHtml(t) {
    if (!(t.name || "").trim()) return sec("script", "The setup", `<p class="k review-script-note">Name the setup above. Its script is written here: the steps that make it, so the system can later find trades like this one.</p>${settledHtml(t)}`);
    // the other trades that carry this name: one click opens each (a trade can look like another and not be the same)
    const alike = (RV.trades || []).filter((x) => !x.deletedAt && x.id !== t.id && same(x.name, t.name));
    const others = alike.length ? `<ul class="review-alike">${alike.slice(0, 8).map((x) => `<li><button type="button" class="review-link" data-open-trade="${esc(x.id)}">${esc(x.coin)} ${x.side === 1 ? "buy" : "sell"}, ${esc(berlin.format(new Date(x.entryTime)))}</button><span class="k">${rOf(x) != null ? rText(rOf(x)) : "no result yet"}${x.grade ? `, ${esc(x.grade)}` : ""}</span></li>`).join("")}</ul>` : "";
    const sc = scriptOf(t), n = (RV.trades || []).filter((x) => !x.deletedAt && same(x.name, t.name)).length, dr = drafts[t.id], checks = lastChecks(t);
    const word = { yes: "Kept", no: "Broken", unsure: "Unclear" };
    const text = (g) => (RV.ruleEdit === g.id ? `<label class="sr" for="reviewRuleEdit">Change this line</label><textarea id="reviewRuleEdit" rows="1" maxlength="400" data-rule="${esc(g.id)}">${esc(g.text)}</textarea>` : `<button type="button" class="review-rule-text" data-rule-edit="${esc(g.id)}" title="Click to change">${esc(g.text)}</button>`);
    const step = (g, k) => {
      const c = checks.find((x) => sameLine(x.rule, g.text));
      const check = c ? (Number.isFinite(c.time) ? `<button type="button" class="review-step-check ${esc(c.ok)}" data-moment="${c.time}" title="On this trade. Click to see it on the chart.">${word[c.ok] || "Unclear"} at ${RV.hhmm.format(new Date(c.time))}</button>` : `<span class="review-step-check ${esc(c.ok)}" title="On this trade">${word[c.ok] || "Unclear"}</span>`) : "";
      return `<li class="review-step${g.must ? "" : " nice"}"><span class="num">${k + 1}</span><div class="body">${text(g)}
        <div class="meta"><button type="button" class="review-must" data-rule-must="${esc(g.id)}" aria-pressed="${g.must}" title="${g.must ? "The setup needs this step. Click to make it a nice to have." : "The setup is better with it. Click to make it a must."}">${g.must ? "Must" : "Nice to have"}</button>${g.on ? `<span class="on">${esc(g.on)}</span>` : ""}${check}
        <div class="tools">${icon("up", "Move up", `data-rule-move="${esc(g.id)}:-1"${k === 0 ? " disabled" : ""}`)}${icon("down", "Move down", `data-rule-move="${esc(g.id)}:1"${k === sc.steps.length - 1 ? " disabled" : ""}`)}${icon("del", "Remove", `data-rule-del="${esc(g.id)}"`)}</div></div></div></li>`;
    };
    const line = (g) => `<li>${text(g)}<div class="tools">${icon("del", "Remove", `data-rule-del="${esc(g.id)}"`)}</div></li>`;
    const add = (id, kind, label, hold) => `<div class="review-rule-add"><label class="sr" for="${id}">${label}</label><input id="${id}" data-add-kind="${kind}" placeholder="${hold}" maxlength="400" autocomplete="off"></div>`;
    const has = (x) => RV.ground.some((g) => same(g.setup, t.name) && same(g.text, x.text));
    const lines = draftLines(dr), open = lines.filter((x) => !has(x));
    const draft = dr === "asking" ? waitLine("Claude is writing the script from this review. About a minute.", "script")
      : lines.length || (dr && dr.ask) ? `<div class="review-draft"><h5>Claude's draft</h5><p class="k">Take the lines you agree with. Nothing is kept until you do.</p>
        <ul>${lines.map((x, k) => `<li><span class="kind">${x.kind === "step" ? (x.must ? "Step, must" : "Step, nice to have") : KIND_WORDS[x.kind]}</span><span class="txt">${esc(x.text)}</span>${Number.isFinite(x.time) ? icon("go", `Go to ${RV.hhmm.format(new Date(x.time))}`, `data-moment="${x.time}"`) : ""}<button type="button" class="review-act" data-draft-add="${k}"${has(x) ? " disabled" : ""}>${has(x) ? "Added" : "Add"}</button></li>`).join("")}</ul>
        ${dr.ask ? `<p class="review-draft-ask"><span>Claude asks: ${esc(dr.ask)}</span><button type="button" class="review-link" id="reviewDraftAnswer">Answer it</button></p>` : ""}
        <div class="review-btns">${open.length > 1 ? '<button type="button" class="btn sm" id="reviewDraftAll">Add all</button>' : ""}<button type="button" class="btn ghost sm" id="reviewDraftDrop">Dismiss</button></div></div>` : "";
    return sec("script", `The script of ${esc(t.name.trim())}`, `<p class="k review-script-note">Its steps, in order. This is what the system will look for.</p>
      ${n > 1 ? `<p class="k review-script-count">${n} trades have this name</p>` : ""}${others}
      <h5 class="review-part">Steps</h5>
      ${sc.steps.length ? `<ol class="review-steps">${sc.steps.map(step).join("")}</ol>` : ""}
      ${add("reviewStepNew", "step", "A new step", sc.steps.length ? "Add the next step" : "The first step, in your words")}
      <h5 class="review-part">Still counts when</h5>
      ${sc.valid.length ? `<ul class="review-rules review-valid">${sc.valid.map(line).join("")}</ul>` : ""}
      ${add("reviewValidNew", "valid", "A case where the setup still counts", "Add a case, say: against the 4H")}
      <h5 class="review-part">Does not count when</h5>
      ${sc.invalid.length ? `<ul class="review-rules review-invalid">${sc.invalid.map(line).join("")}</ul>` : ""}
      ${add("reviewInvalidNew", "invalid", "What makes it not this setup", "Add a case, say: a close beyond")}
      <div class="review-btns review-script-acts"><button type="button" class="btn" id="reviewDraft"${dr === "asking" ? " disabled" : ""}>${sc.steps.length ? "Let Claude add to it" : "Let Claude draft it"}</button>${sc.steps.length ? `<button type="button" class="btn ghost" id="reviewCheck"${RV.thinking ? " disabled" : ""}>Check this trade with Claude</button>` : ""}</div>
      ${settledHtml(t)}${draft}`);
  }
  function paintScript(t, focus) {
    const el = $("reviewScript"); if (!el || !t || current() !== t) return;
    el.innerHTML = scriptHtml(t); el.querySelectorAll("textarea").forEach(RV.fit);
    const f = focus && $(focus); if (f) { f.focus(); if (f.select && focus === "reviewRuleEdit") f.select(); }
  }
  // one call for every change of what is kept: the list comes back whole
  async function groundCall(method, path, body, focus) {
    try { RV.ground = (await api(method, path, body)).ground; } catch (err) { RV.hint(err.message); return false; }
    paintScript(current(), focus); paintPath(current());
    const c = $("reviewChecks"); if (c && current()) c.innerHTML = RV.checksHtml(current()); // a check that is a step now shows on the step only
    return true;
  }
  const addLine = (t, x, focus) => groundCall("POST", "/api/reviews/ground", { text: x.text, setup: t.name.trim(), trade: t.id, kind: x.kind, must: x.must !== false, on: x.on || "" }, focus);
  // a draft with every line taken has done its work (its question stays until dismissed)
  function doneDraft(t) { const d = drafts[t.id]; if (d && d !== "asking" && !d.ask && draftLines(d).every((x) => RV.ground.some((g) => same(g.setup, t.name) && same(g.text, x.text)))) delete drafts[t.id]; if (d && d !== "asking" && d.ask && draftLines(d).every((x) => RV.ground.some((g) => same(g.setup, t.name) && same(g.text, x.text)))) drafts[t.id] = { steps: [], valid: [], invalid: [], ask: d.ask }; paintScript(current()); }
  async function askDraft(t) {
    drafts[t.id] = "asking"; paintScript(t);
    try { drafts[t.id] = (await claude("script", "/api/reviews/trades/script", { id: t.id })).draft; }
    catch (err) { delete drafts[t.id]; RV.hint(err.message); }
    paintScript(current());
  }

  // ---- what happened: the trade as a line of moments (the server works them out on the candles, reviews_moments.moments). The
  // trader, 2026-10-05: "the review has to have a story ... story telling review line ... interactive with the chart". A
  // click puts the replay on that moment.
  // (the trader, 2026-10-08: "i'm just playing around the chart i need the system to wait for my confirmation go"): a new
  // trade of the trader's own is read only after Go; a trade from before has no ready and counts as gone
  const isReady = (t) => !t || t.source !== "mine" || t.ready !== false;
  const goHtml = () => '<div class="review-go"><p>Place the position as you like: nothing is read yet. When it stands where you want it, press Go. The system reads the trade (everything the chart showed), the review starts, and you can lock it.</p><button type="button" class="btn primary" id="reviewGo">Go</button></div>';
  const goAgainHtml = () => '<div class="review-go again"><p>The position moved since Go. The system reads the new one when you press Go again. Until then it cannot be locked, and Claude knows the talk before the move was about the old one.</p><button type="button" class="btn primary" id="reviewGo">Go again</button></div>';
  // ---- Claude redoes the whole review, and a review has versions (the trader, 2026-10-08: "with one click it shall use
  // all its capabilities to make the review so perfect and well aligned and it shall propose the new review fully before i
  // submit it again and we shall have history at older review")
  const redoing = {}; // trade id -> Claude is writing its new review
  const when = (ms) => berlin.format(new Date(ms));
  function redoBarHtml(t) {
    if (redoing[t.id]) return `<div class="review-redo-bar">${waitLine("Claude is redoing the whole review from the talk, the chart, every indicator and your other trades. About two minutes.", "redo")}</div>`;
    return ""; // the button stands in the title row: redoBtn
  }
  const redoBtn = (t) => (redoing[t.id] ? "" : `<button type="button" class="btn ghost sm review-redo-btn" id="reviewRedo" aria-label="${t.redo ? "Redo it again" : "Redo the review with Claude"}" data-tip="A whole new review from everything there is, for you to compare and take what is right" data-tip-align="left">${t.redo ? "Redo with Claude again" : "Redo with Claude"}</button>`);
  const lineList = (xs) => `<ol class="review-redo-lines">${xs.map((x) => `<li><span class="clock">${esc(String(x.clock || "").slice(-5))}</span><span>${esc(x.text)}</span></li>`).join("")}</ol>`;
  function verdictView(v, name) {
    const chips = [...(v.right || []).map((x) => ["right", x]), ...(v.better || []).map((x) => ["better", x])];
    return `${v.grade ? `<p class="review-redo-grade"><b>${esc(v.grade)}</b>${v.why ? ` <span>${esc(v.why)}</span>` : ""}</p>` : ""}`
      + (chips.length ? `<p class="review-redo-chips">${chips.map(([k, x]) => `<span class="${k}">${esc(x)}</span>`).join("")}</p>` : "")
      + (name ? `<p class="k">Name: ${esc(name)}</p>` : "");
  }
  function scriptView(sc) {
    const steps = sc.steps || [], valid = sc.valid || [], invalid = sc.invalid || [];
    return (steps.length ? `<ol class="review-redo-steps">${steps.map((x) => `<li><span class="k">${x.must === false ? "nice" : "must"}</span> ${esc(x.text)}</li>`).join("")}</ol>` : "")
      + (valid.length ? `<p class="k">Still counts when</p><ul class="review-redo-steps">${valid.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "")
      + (invalid.length ? `<p class="k">Does not count when</p><ul class="review-redo-steps">${invalid.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
  }
  function redoHtml(t) {
    const r = t.redo; if (!r || redoing[t.id]) return "";
    const used = r.used || [];
    const part = (key, title, body, use) => body ? `<div class="review-redo-part"><div class="review-redo-h"><h5>${title}</h5>${used.includes(key) ? '<span class="k">Used</span>' : use ? `<button type="button" class="review-link" data-redo-use="${key}">Use this</button>` : ""}</div>${body}</div>` : "";
    const v = r.verdict || {}, name = (t.name || "").trim() || (v.names || [])[0] || "";
    const sys = (r.system || []).length ? `${lineList(r.system)}<p class="k">Kept for the fixes of the system's reading.</p>` : "";
    return `<section class="review-sec review-redo-sec" id="reviewRedoNew" data-part="redo">${sec("redo", "Claude's new review", `<p class="k review-story-note">Written ${esc(when(r.at))} from everything there is about this trade. Take what is right: your review becomes a version in the history first.</p>`
      + part("story", "What happened", (r.story || []).length ? lineList(r.story) : "", true)
      + part("verdict", "Verdict", verdictView(v, name), true)
      + part("script", `Script of ${esc(name || "the setup")}`, scriptView(r.script || {}), !!name)
      + part("system", "What the system missed", sys, false)
      + '<div class="review-btns"><button type="button" class="btn primary" data-redo-use="all">Use all</button><button type="button" class="btn ghost" id="reviewRedoDismiss">Dismiss</button></div>')}</section>`;
  }
  // anything to clean: a talk, a story, a verdict or a name, a lock or the system's read
  const cleanable = (t) => !!((t.dialog || []).length || (t.story || []).length || t.grade || (t.name || "").trim() || (t.tags || []).length || t.locked || t.proposal || t.redo || (t.ready !== false));
  const WHY_SAY = { submitted: "Kept when you submitted it", "started over": "Kept before you started the review over", "before Claude's new review was used": "Kept before Claude's new review was used", "started the talk over": "Kept before you started the talk over", cleaned: "Kept before you cleaned the review" };
  const stamp = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); // "Sat 10 Oct, 19:51"
  const gradeBadge = (g) => (g ? `<span class="review-grade g-${g === "A+" ? "ap" : g === "A" ? "a" : "skip"}">${esc(g)}</span>` : "");
  function historyHtml(t) {
    const vs = [...(t.versions || [])].reverse();
    // a version as a card: which one and when, the grade as a badge with the setup's name, and why it was kept
    const row = (v) => { const rv = v.review || {}; return `<li class="review-ver-row"><button type="button" class="review-ver" data-version="${v.n}" aria-label="Open version ${v.n}"><span class="n">Version ${v.n}</span><span class="t">${esc(stamp.format(new Date(v.at)))}</span><span class="g">${gradeBadge(rv.grade)}${rv.name ? `<span class="nm">${esc(rv.name)}</span>` : rv.grade ? "" : '<span class="nm k">Not graded</span>'}</span><span class="k">${esc(WHY_SAY[v.why] || v.why)}</span></button>${icon("del", `Delete version ${v.n}`, `data-version-del="${v.n}"`)}</li>`; };
    return `<section class="review-sec review-hist-sec" data-part="history">${sec("history", "History", (vs.length ? `<ol class="review-vers">${vs.map(row).join("")}</ol>` : '<p class="k">Each review is kept here when you submit it, start over, or use Claude\'s new review.</p>')
      + (cleanable(t) ? '<p class="review-told-foot"><span class="k">Keeps the trade and its position. The talk, what happened, the verdict and the lock start empty.</span><button type="button" class="review-link" id="reviewRestart">Clean the review</button></p>' : ""))}</section>`;
  }
  function openVersion(t, n) {
    const v = (t.versions || []).find((x) => x.n === n); if (!v) return;
    const rv = v.review || {}, talk = rv.dialog || [];
    $("reviewVersionTitle").textContent = `Version ${v.n}, ${when(v.at)}. ${WHY_SAY[v.why] || v.why}.`;
    $("reviewVersionBody").innerHTML = `${(rv.story || []).length ? `<h5>What happened</h5>${lineList(rv.story)}` : ""}`
      + `<h5>Verdict</h5>${verdictView({ right: rv.tags || [], grade: rv.grade, why: rv.gradeWhy }, rv.name) || '<p class="k">Not graded.</p>'}`
      + ((v.script || []).length ? `<h5>Script</h5>${scriptView({ steps: v.script.filter((x) => x.kind === "step"), valid: v.script.filter((x) => x.kind === "valid").map((x) => x.text), invalid: v.script.filter((x) => x.kind === "invalid").map((x) => x.text) })}` : "")
      + `<h5>The talk, ${talk.length} message${talk.length === 1 ? "" : "s"}</h5>${talk.length ? `<div class="review-ver-talk">${talk.map((m) => `<p><b>${m.from === "claude" ? "Claude" : "You"}</b> ${esc(m.text)}</p>`).join("")}</div>` : '<p class="k">No talk.</p>'}`;
    $("reviewVersion").showModal(); $("reviewVersionClose").focus();
  }
  async function askRedo(t) {
    if (redoing[t.id]) return;
    const repaint = () => { if (RV.cur === t.id) { const sc = $("reviewDetail").scrollTop; RV.paintDetail(); $("reviewDetail").scrollTop = sc; } };
    redoing[t.id] = true; repaint();
    try { RV.replace((await claude("redo", "/api/reviews/trades/redo", { id: t.id })).trade); RV.hint("Claude's new review is below the path. Take what is right."); } catch (err) { RV.hint(err.message); }
    delete redoing[t.id]; repaint(); paintList();
  }
  const momentsOf = (t) => { const rd = reads[t.id] && reads[t.id] !== "reading" ? reads[t.id] : cachedReads[t.id]; return (rd && Array.isArray(rd.moments) && rd.moments) || []; };
  // what the talk found the system missed: Claude's SYSTEM lines, each at its minute; the list the detection fixes are
  // worked from, kept with the message and in the reviews' system notes
  const foundOf = (t) => (t.dialog || []).flatMap((m) => (m.from === "claude" && Array.isArray(m.system) ? m.system : []));
  function missedHtml(t) {
    const found = foundOf(t); if (!found.length) return "";
    const notes = `<div class="review-found"><ol class="review-moments">${found.map((x) => `<li><button type="button" class="review-moment" data-moment="${Number(x.t)}"${nowAt[t.id] === Number(x.t) ? ' aria-current="true"' : ""}><span class="clock">${esc(String(x.clock || "").slice(-5))}</span><span class="what">${esc(x.text)}</span></button></li>`).join("")}</ol><p class="k">Kept for the fixes of the system's reading.</p></div>`;
    return sec("missed", `What the talk found the system missed (${found.length})`, notes);
  }
  function momentsHtml(t) {
    const ms = momentsOf(t); if (!ms.length && !(t.story || []).length) return ""; // the trade is read, or has a story
    // Told by Claude (the trader, 2026-10-06: "the what happened is really confusing ... it has to be written with
    // claude instead since it'll have better overview"): a few lines, each at its moment. One telling only (the trader,
    // 2026-10-10: "why do we have 2 what happened sections? i just want one"): the system's own line of moments is what
    // Claude writes from, with the trader's words; it is not shown as a second line under the story.
    const told = t.story || [];
    // (the trader, 2026-10-08: "the what happened section should be filled after i do the talk with claude instead ... in
    // case i don't agree, i will be able to discuss a point"): written when the talk is done, each line with Discuss
    const line = (x, k) => `<li class="review-told-row"><button type="button" class="review-moment told" data-moment="${Number(x.t)}"${nowAt[t.id] === Number(x.t) ? ' aria-current="true"' : ""}><span class="clock">${esc(String(x.clock).slice(-5))}</span><span class="what">${esc(x.text)}</span></button><button type="button" class="review-icon review-discuss" data-discuss="${k}" aria-label="Discuss the line of ${esc(String(x.clock).slice(-5))} with Claude" data-tip="Discuss this line with Claude"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3.5h10a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1H8l-3 2.5V11H3a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg></button></li>`;
    const old = storyOld(t), done = talkDone(t);
    const story = storying[t.id] ? waitLine("Claude is writing what happened from your talk and everything the system saw. About a minute.", "story")
      : told.length ? `<ol class="review-moments review-told">${told.map(line).join("")}</ol><p class="review-told-foot"><span class="k">${old ? ((t.storyPos && !sameList(t.storyPos, posOf(t))) ? "Written for the position before it moved." : "The talk changed after Claude wrote this.") : "Told by Claude after your talk. See a line otherwise? Discuss it."}</span><button type="button" class="review-link" id="reviewStoryAsk">Write it again with Claude</button></p>`
      : done ? '<div class="review-propose"><button type="button" class="btn" id="reviewStoryAsk">Let Claude tell what happened</button></div>'
      : '<p class="review-told-foot"><span class="k">Claude writes what happened when your talk is done, from your words and everything the system saw.</span><button type="button" class="review-link" id="reviewStoryAsk">Write it now</button></p>';
    return sec("story", "What happened", story);
  }
  const storying = {}; // trade id -> Claude is writing
  const lastClaude = (t) => [...(t.dialog || [])].reverse().find((m) => m.from === "claude");
  // (the trader, 2026-10-11: "what if i want to continue? i want to be able to wrap up myself"): Claude's DONE proposes
  // the end, the trader wraps the talk up (Wrap up the talk, or Finish). A talk filled or submitted before was wrapped up.
  const wrappedUp = (t, c) => !!(c && c.done && (c.wrapped || (t.story || []).length > 0 || !!t.submitted));
  const talkDone = (t) => wrappedUp(t, lastClaude(t));
  const talkReady = (t) => { const c = lastClaude(t); return !!(c && c.done) && !talkDone(t); }; // Claude proposes to wrap up
  // (the trader, 2026-10-10: "i need to do the talk first, and within the talk it will lead to having everything filled
  // out ... we cannot have the system right now to fill things by itself"): what happened, the verdict and the
  // script show once the talk is done. A trade reviewed before (a story, a grade or a submitted review) keeps them in sight.
  const everDone = (t) => (t.dialog || []).some((m) => m.from === "claude" && m.done && m.wrapped); // wrapped up once; it may go on
  const afterTalkShown = (t) => everDone(t) || !!t.submitted || !!t.grade || (t.story || []).length > 0;
  // a story is out of date when the talk has messages it was not written after (storyTalk: the server keeps the count)
  // out of date: written from other messages (one deleted, one added) or for another position; a story from before the
  // ids were kept falls back to the count
  const talkIds = (t) => (t.dialog || []).map((m) => m.id);
  const posOf = (t) => [t.side, t.entryTime, t.entry, t.stop, t.target];
  const sameList = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, k) => x === b[k]);
  const writtenOld = (ids, pos, t) => !sameList(ids, talkIds(t)) || (Array.isArray(pos) && !sameList(pos, posOf(t)));
  const storyOld = (t) => (t.story || []).length > 0 && (Array.isArray(t.storyIds) ? writtenOld(t.storyIds, t.storyPos, t) : (t.dialog || []).length > (Number.isFinite(t.storyTalk) ? t.storyTalk : 0));
  const proposalOld = (t) => !!(t.proposal && Array.isArray(t.proposal.ids) && writtenOld(t.proposal.ids, t.proposal.pos, t));
  async function askStory(t) {
    if (storying[t.id]) return;
    storying[t.id] = true; paintMoments(t);
    try { RV.replace((await claude("story", "/api/reviews/trades/story", { id: t.id })).trade); } catch (err) { RV.hint(err.message); }
    delete storying[t.id]; const now = byId(t.id); if (now && RV.cur === now.id) { paintMoments(now); paintList(); }
  }
  // the talk is done (the trader, 2026-10-08: "the verdict and eventually the setup, the story has to align ... so we
  // have all the rest almost prefilled"): Claude writes what happened, then proposes the verdict with the setup's name, and
  // drafts the script once the setup has a name. Each reads the talk and the one before it.
  const filling = {}; // trade id -> Claude is filling the review at the trader's word
  // a review Claude filled shows only what is in it: the answers picked, the grade, the name, the why, the script; no
  // proposal left to pick from, no suggestions, no question. The trader deletes, edits and adds on what is there.
  const filledIn = (t) => !!(t && t.filledAt) && !filling[t.id];
  const FILL_STEPS = [["story", "What happened"], ["verdict", "The verdict"], ["script", "The script"]];
  async function afterTalk(t) {
    if (!t || filling[t.id]) return;
    const step = (k) => { filling[t.id] = { step: k }; if (RV.cur === t.id) RV.paintDetail(); };
    const save = async (changes) => { try { RV.replace((await api("POST", "/api/reviews/trades/update", { id: t.id, changes })).trade); } catch (err) { RV.hint(err.message); } };
    let done = false;
    try {
      step("story"); await askStory(byId(t.id) || t); if (!filling[t.id]) return;
      // the verdict, filled in: the grade, its why, the setup's name and the quick answers, where the trader set none
      step("verdict"); await askVerdict(byId(t.id)); if (!filling[t.id]) return;
      let now = byId(t.id); const pr = (now && now.proposal) || {}, ch = {};
      if (!now.grade && pr.grade) ch.grade = pr.grade;
      if (!(now.gradeWhy || "").trim() && pr.why) ch.gradeWhy = pr.why;
      if (!(now.name || "").trim() && (pr.names || [])[0]) ch.name = pr.names[0];
      if (!(now.tags || []).length && [...(pr.right || []), ...(pr.better || [])].length) ch.tags = [...(pr.right || []), ...(pr.better || [])];
      if (Object.keys(ch).length) await save(ch);
      if (!filling[t.id]) return;
      // the script, written and taken: every line of Claude's draft goes into the script; its question stays to answer
      step("script"); now = byId(t.id);
      if (now && (now.name || "").trim()) {
        // what the talk settled goes in first (2026-10-12: the lines stood as "Take the lines that are right into the script"
        // after the fill); the draft then adds only what is new, it never repeats a line of the script in other words
        for (const x of openSettled(now)) await addLine(now, x);
        if (!filling[t.id]) return;
        await askDraft(byId(t.id)); if (!filling[t.id]) return;
        const d = drafts[t.id];
        if (d && d !== "asking") {
          for (const x of draftLines(d)) if (!RV.ground.some((g) => same(g.setup, now.name) && same(g.text, x.text))) await addLine(now, x);
          delete drafts[t.id]; // nothing left over, Claude's question with it
        }
      }
      await save({ filledAt: Date.now() });
      done = true;
    } finally {
      delete filling[t.id];
      if (RV.cur === t.id) RV.paintDetail(); // first: the bar's repaint rewrites the line the note stands in
      if (done) RV.hint("Claude filled the review from your talk. Check it, and change what is not right.");
    }
  }
  // while Claude fills the review the page waits: which step it is on, Stop, and every part held until it is done
  function fillBarHtml(t) {
    const f = filling[t.id];
    if (f) {
      const at = FILL_STEPS.findIndex(([k]) => k === f.step);
      const steps = FILL_STEPS.map(([k, label], i) => `<li class="${i < at ? "done" : i === at ? "now" : ""}">${label}</li>`).join("");
      return `<div class="review-fillbar" role="status" aria-live="polite"><div class="review-fillbar-top"><p><b>Claude is filling the review from your talk.</b> ${esc(FILL_STEPS[at][1])}, step ${at + 1} of 3.</p><button type="button" class="btn ghost sm review-stop" data-stop="fill" aria-label="Stop Claude">Stop</button></div><ol class="review-fill-steps">${steps}</ol></div>`;
    }
    return "";
  }
  const nowAt = {}; // trade id -> the moment last clicked
  function paintMoments(t) { const ce = $("reviewMissed"); if (ce && current() === t) { const hc = missedHtml(t); ce.innerHTML = hc; ce.hidden = !hc || !afterTalkShown(t); } const el = $("reviewStory"); if (el && current() === t) { const h = momentsHtml(t); el.innerHTML = h; el.hidden = !h || !afterTalkShown(t); paintPath(t); } }
  // The quick answers follow the result ("how can i say what went wrong in a winning trade?"): a win asks what made it work,
  // and what to do better waits folded; a loss asks what went wrong, then what was still right (a loss with the rules
  // followed is a good trade); with no result yet, both as they are.
  const proposing = {}; // trade id -> true while Claude is asked
  async function askVerdict(t) {
    if (!t || proposing[t.id]) return;
    const repaint = () => { if (RV.cur === t.id) { const sc = $("reviewDetail").scrollTop; RV.paintDetail(); $("reviewDetail").scrollTop = sc; } };
    proposing[t.id] = true; repaint();
    try { RV.replace((await claude("verdict", "/api/reviews/trades/verdict", { id: t.id })).trade); } catch (err) { RV.hint(err.message); }
    delete proposing[t.id]; repaint();
  }
  const quickPicked = (t) => { const pr = t.proposal || {}; return [...(pr.right || []), ...(pr.better || [])].filter((q) => (t.tags || []).includes(q)); };
  function quickHtml(t, chip) {
    const r = rOf(t), pr = t.proposal, picked = (list) => list.some((q) => (t.tags || []).includes(q));
    const group = (title, list, fold) => { if (!list.length) return ""; const body = `<div class="review-chips">${list.map(chip).join("")}</div>`; return fold && !picked(list) ? `<details class="review-quick-group"><summary class="review-quick-h">${title}</summary>${body}</details>` : `<div class="review-quick-group"><h5 class="review-quick-h">${title}</h5>${body}</div>`; };
    const ask = proposing[t.id] ? waitLine("Claude is weighing this trade against the whole review and your other trades. About a minute.", "verdict")
      : `<div class="review-propose"><button type="button" class="${pr ? "review-link" : "btn"}" id="reviewPropose">${pr ? "Ask Claude again" : "Let Claude propose the verdict"}</button>${pr ? "" : '<span class="k">Short answers to pick from and a grade, from the whole review and your other trades.</span>'}</div>`;
    if (!pr) return ask;
    const clean = filledIn(t), only = (list) => (clean ? list.filter((q) => (t.tags || []).includes(q)) : list);
    const right = only(pr.right || []), better = only(pr.better || []);
    if (clean) {
      return r != null && r > 0 ? group("What made it work", right) + group("Anything you would still do better", better)
        : r != null && r < 0 ? group("What went wrong", better) + group("What was still right", right)
        : group("What is right", right) + group("What is wrong", better);
    }
    const stale = proposalOld(t) ? '<p class="k review-stale">Claude proposed these before the talk or the position changed. Ask Claude again for a fresh proposal.</p>' : "";
    const groups = r != null && r > 0 ? group("What made it work", right) + group("Anything you would still do better", better, true)
      : r != null && r < 0 ? group("What went wrong", better) + group("What was still right", right)
      : group("What is right", right) + group("What is wrong", better);
    return stale + groups + ask;
  }
  // why a system trade lost, in Claude's word for it, its evidence, the position it should have been and how that one went
  // on the same minutes; the lesson is drawn on the chart beside the system's position (once, by its id)
  const CAUSE_WORD = { variance: "Rules kept, the market did not follow", detector: "The detector misread the chart", entry: "The entry", stop: "The stop", target: "The target", context: "The context was against it", invalid: "Not a valid setup" };
  const lessonId = () => "lesson-claude"; // one lesson drawing a trade, replaced when the lesson changes (two stood after two rounds)
  const lessonMoves = (l) => !!(l && (l.entry || l.stop || l.target));
  function lessonCardHtml(t) {
    const l = t.proposal && t.proposal.lesson; if (!l || !RV.systemOf(t)) return "";
    const p = (k, word) => (l[k] ? `<span>${word} <b>${price(l[k])}</b> <span class="k">instead of ${price(t[k])}</span></span>` : "");
    const res = l.result, said = !res ? "" : res.exit === "target" ? `would have won +${Number(res.rr || res.R || 0).toFixed(1)}R` : res.exit === "stop" ? "would have lost 1R too, so this change does not explain the loss" : res.exit === "not filled" ? "would not have filled" : "would still be running";
    const tone = res && res.exit === "target" ? "win" : res && res.exit === "stop" ? "loss" : "";
    const drawn = lessonMoves(l) && (t.drawings || []).some((d) => d.id === lessonId(t));
    const by = (t.reviewedBy === "claude" ? `<p class="k">Claude reviewed this trade by itself and submitted it. Change anything and it is yours to submit again.</p>` : "")
      + (t.proposal && t.proposal.samePositionAs ? `<p class="k">The same position as another variant of this setup: one review for both.</p>` : "");
    return `<div class="review-lesson-card" data-cause="${esc(l.cause)}">${by}<p class="review-lesson-h"><span class="pill">${esc(CAUSE_WORD[l.cause] || l.cause)}</span><span class="k">Claude, ${esc(l.confidence)} confidence</span></p>
      ${l.evidence ? `<p>${esc(l.evidence)}</p>` : ""}
      ${lessonMoves(l) ? `<p class="review-lesson-pos">${p("entry", "Entry")}${p("stop", "Stop")}${p("target", "Target")}</p>${l.why ? `<p class="k">${esc(l.why)}</p>` : ""}${said ? `<p class="review-lesson-res ${tone}">On the same minutes this position ${said}.</p>` : ""}
        <p><button type="button" class="review-link" data-lesson-draw${drawn ? " disabled" : ""}>${drawn ? "Drawn on the chart" : "Draw it on the chart"}</button></p>` : ""}
      ${l.unsure ? `<p class="k">What would change it: ${esc(l.unsure)}</p>` : ""}</div>`;
  }
  function drawLesson(t) {
    const l = t.proposal && t.proposal.lesson; if (!lessonMoves(l) || typeof ChartView === "undefined" || !ChartView.review || ChartView.review.t.id !== t.id) return false;
    const want = { entry: l.entry || t.entry, stop: l.stop || t.stop, target: l.target || t.target };
    for (const d of (t.drawings || []).filter((x) => String(x.id).startsWith("lesson-claude"))) { // an older lesson of Claude's, or one that moved
      const same = d.id === lessonId(t) && d.points && Math.abs(d.points[0].p - want.entry) < 1e-12 && Math.abs(d.points[1].p - want.stop) < 1e-12 && Math.abs(d.points[2].p - want.target) < 1e-12;
      if (!same) ChartView.dropLesson(d.id);
    }
    return ChartView.tryPosition({ id: lessonId(t), lesson: true, entry: l.entry || undefined, stop: l.stop || undefined, target: l.target || undefined });
  }
  // the grade Claude would give, with its reason: said until the trader has a grade and a why of their own
  function gradeSay(t) {
    const pr = t.proposal; if (!pr || !pr.grade || filledIn(t) || (t.grade === pr.grade && (t.gradeWhy || "").trim())) return "";
    return `<p class="review-grade-say"><span>Claude would grade it ${esc(pr.grade)}${pr.why ? `: ${esc(pr.why)}` : ""}</span><button type="button" class="review-act" id="reviewGradeUse">Use it</button></p>`;
  }
  Object.assign(RV, {
    FINISH, talkSummary, talkMore, paintTalk, openTalk, closeTalk, talkState, icon, drafts, same, scriptOf, sameLine, draftLines, KIND_WORDS,
    scriptHtml, paintScript, groundCall, addLine, doneDraft, askDraft, isReady, goHtml, goAgainHtml, redoBarHtml, redoBtn, redoHtml, cleanable,
    historyHtml, openVersion, askRedo, momentsOf, missedHtml, momentsHtml, lastClaude, talkDone, afterTalkShown, storyOld, askStory, filling,
    filledIn, afterTalk, fillBarHtml, nowAt, paintMoments, askVerdict, quickPicked, quickHtml, lessonMoves, lessonCardHtml, drawLesson, gradeSay
  });
})(ReviewsParts);
