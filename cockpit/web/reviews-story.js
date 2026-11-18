// Reviews, the review as a story: the talk's window, what happened, Claude's redo and the versions.
// One part of Reviews (reviews-view.js names every part). The parts share the object ReviewsParts (RV here): the page's
// state lives on it, and each part puts on it what the other parts use.
(function (RV) {
  const {
    berlin, esc, price, api, claude, waitLine, reads, cachedReads, byId, current, rOf, titleOf, rText, paintList, IC, sec, paintPath
  } = RV;
  // ---- the talk's window (the trader, 2026-10-06: "i need the talk to become in a modal conversation instead, i can't have
  // a never ending scrollable sidebar"). The conversation is a window over the list and the trade's page: the chart stays whole
  // beside it and works (Claude's Go to, Show and Draw act on it), the messages scroll inside the window, the box to write in
  // stays at its foot. The trade's page keeps only where the talk stands and Claude's last words.
  RV.talkOpen = false;
  const FINISH = "Finish the talk now. No more questions: for anything still open, take your best assumption and say you are done.";
  function talkSummary(t) {
    const d = t.dialog || [], lastC = [...d].reverse().find((m) => m.from === "claude"), waits = d.length && d[d.length - 1].from === "trader" && !RV.thinking;
    const last = lastC && !talkDone(t) ? `<div class="review-last"><span class="who">Claude, last</span>${NexusText.richText(lastC.text, { question: true })}</div>` : "";
    const count = `${d.length} message${d.length === 1 ? "" : "s"}`, note = RV.thinking ? "Claude is answering." : waits ? `${count}. Your last one has no answer yet.` : d.length ? count : "Tell the story in your words, or let Claude start.";
    const say = RV.thinking ? "Claude is answering." : waits ? "Your last message has no answer yet." : d.length ? "" : "Tell the story in your words, or let Claude start.";
    const after = talkDone(t) ? "" : '<p class="k review-after">After the talk: what happened and what the talk found the system missed.</p>';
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
  // where the talk stands: what Claude still calls open, or its word that it has what it needs
  // inWindow: in the talk's window the open points are one compact row of tags, so the conversation keeps its room (2026-10-11)
  function talkState(t, inWindow) {
    const m = [...(t.dialog || [])].reverse().find((x) => x.from === "claude"); if (!m || RV.thinking) return "";
    // what Claude says the review holds, folded in the window so the talk keeps its room
    const holds = `<details class="review-holds"><summary>What it holds</summary><p>${esc(m.done)}</p></details>`;
    if (m.done && !talkDone(t)) return `<div class="review-ready"><p><b>Claude has what it needs.</b> Talk on, or wrap up.</p>${holds}<button type="button" class="btn sm" id="reviewWrap">Wrap up the talk</button></div>`;
    if (m.done) {
      const filled = (t.story || []).length > 0 && !storyOld(t);
      const fill = '<button type="button" class="btn sm primary" id="reviewFill" data-tip="Claude writes what happened, for you to check">Fill the review with Claude</button>';
      const act = filling[t.id] ? waitLine("Claude is filling the review from this talk.", "fill")
        : filled ? ""
        : inWindow ? fill : fill + '<span class="k">Claude writes what happened, for you to check.</span>';
      if (inWindow) return `<div class="review-done review-ready"><p><b>Talk wrapped up.</b> Write on to open it again.</p>${holds}<div class="review-btns">${act}</div></div>`;
      return `<div class="review-done"><p><b>Claude has what it needs.</b> ${esc(m.done)}</p><div class="review-btns">${act}</div></div>`;
    }
    if (inWindow && (m.open || []).length) return `<div class="review-open review-open-row"><span class="review-open-h">Still open</span>${m.open.map((x) => `<span class="review-open-tag">${esc(x.charAt(0).toUpperCase() + x.slice(1))}</span>`).join("")}</div>`;
    return (m.open || []).length ? `<div class="review-open"><p class="review-open-h">Still open</p><ul>${m.open.map((x) => `<li>${esc(x.charAt(0).toUpperCase() + x.slice(1))}</li>`).join("")}</ul></div>` : "";
  }
  const same = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();
  const icon = (name, label, attrs) => `<button type="button" class="review-icon" ${attrs} aria-label="${label}" title="${label}">${IC[name]}</button>`;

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
  function redoHtml(t) {
    const r = t.redo; if (!r || redoing[t.id]) return "";
    const used = r.used || [];
    const part = (key, title, body, use) => body ? `<div class="review-redo-part"><div class="review-redo-h"><h5>${title}</h5>${used.includes(key) ? '<span class="k">Used</span>' : use ? `<button type="button" class="review-link" data-redo-use="${key}">Use this</button>` : ""}</div>${body}</div>` : "";
    const sys = (r.system || []).length ? `${lineList(r.system)}<p class="k">Kept for the fixes of the system's reading.</p>` : "";
    return `<section class="review-sec review-redo-sec" id="reviewRedoNew" data-part="redo">${sec("redo", "Claude's new review", `<p class="k review-story-note">Written ${esc(when(r.at))} from everything there is about this trade. Take what is right: your review becomes a version in the history first.</p>`
      + part("story", "What happened", (r.story || []).length ? lineList(r.story) : "", true)
      + part("system", "What the system missed", sys, false)
      + '<div class="review-btns"><button type="button" class="btn primary" data-redo-use="all">Use all</button><button type="button" class="btn ghost" id="reviewRedoDismiss">Dismiss</button></div>')}</section>`;
  }
  // anything to clean: a talk, a story or a name, a lock or the system's read
  const cleanable = (t) => !!((t.dialog || []).length || (t.story || []).length || (t.name || "").trim() || t.locked || t.redo || (t.ready !== false));
  const WHY_SAY = { submitted: "Kept when you submitted it", "started over": "Kept before you started the review over", "before Claude's new review was used": "Kept before Claude's new review was used", "started the talk over": "Kept before you started the talk over", cleaned: "Kept before you cleaned the review" };
  const stamp = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); // "Sat 10 Oct, 19:51"
  function historyHtml(t) {
    const vs = [...(t.versions || [])].reverse();
    // a version as a card: which one and when, the setup's name, and why it was kept
    const row = (v) => { const rv = v.review || {}; return `<li class="review-ver-row"><button type="button" class="review-ver" data-version="${v.n}" aria-label="Open version ${v.n}"><span class="n">Version ${v.n}</span><span class="t">${esc(stamp.format(new Date(v.at)))}</span><span class="g">${rv.name ? `<span class="nm">${esc(rv.name)}</span>` : '<span class="nm k">No name</span>'}</span><span class="k">${esc(WHY_SAY[v.why] || v.why)}</span></button>${icon("del", `Delete version ${v.n}`, `data-version-del="${v.n}"`)}</li>`; };
    return `<section class="review-sec review-hist-sec" data-part="history">${sec("history", "History", (vs.length ? `<ol class="review-vers">${vs.map(row).join("")}</ol>` : '<p class="k">Each review is kept here when you submit it, start over, or use Claude\'s new review.</p>')
      + (cleanable(t) ? '<p class="review-told-foot"><span class="k">Keeps the trade and its position. The talk, what happened and the lock start empty.</span><button type="button" class="review-link" id="reviewRestart">Clean the review</button></p>' : ""))}</section>`;
  }
  function openVersion(t, n) {
    const v = (t.versions || []).find((x) => x.n === n); if (!v) return;
    const rv = v.review || {}, talk = rv.dialog || [];
    $("reviewVersionTitle").textContent = `Version ${v.n}, ${when(v.at)}. ${WHY_SAY[v.why] || v.why}.`;
    $("reviewVersionBody").innerHTML = `${(rv.story || []).length ? `<h5>What happened</h5>${lineList(rv.story)}` : ""}`
      + (rv.name ? `<h5>Name</h5><p>${esc(rv.name)}</p>` : "")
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
  // out ... we cannot have the system right now to fill things by itself"): what happened and the
  // rest show once the talk is done. A trade reviewed before (a story or a submitted review) keeps them in sight.
  const everDone = (t) => (t.dialog || []).some((m) => m.from === "claude" && m.done && m.wrapped); // wrapped up once; it may go on
  const afterTalkShown = (t) => everDone(t) || !!t.submitted || (t.story || []).length > 0;
  // a story is out of date when the talk has messages it was not written after (storyTalk: the server keeps the count)
  // out of date: written from other messages (one deleted, one added) or for another position; a story from before the
  // ids were kept falls back to the count
  const talkIds = (t) => (t.dialog || []).map((m) => m.id);
  const posOf = (t) => [t.side, t.entryTime, t.entry, t.stop, t.target];
  const sameList = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, k) => x === b[k]);
  const writtenOld = (ids, pos, t) => !sameList(ids, talkIds(t)) || (Array.isArray(pos) && !sameList(pos, posOf(t)));
  const storyOld = (t) => (t.story || []).length > 0 && (Array.isArray(t.storyIds) ? writtenOld(t.storyIds, t.storyPos, t) : (t.dialog || []).length > (Number.isFinite(t.storyTalk) ? t.storyTalk : 0));
  async function askStory(t) {
    if (storying[t.id]) return;
    storying[t.id] = true; paintMoments(t);
    try { RV.replace((await claude("story", "/api/reviews/trades/story", { id: t.id })).trade); } catch (err) { RV.hint(err.message); }
    delete storying[t.id]; const now = byId(t.id); if (now && RV.cur === now.id) { paintMoments(now); paintList(); }
  }
  // the talk is done: Claude writes what happened from the talk, at the trader's word
  const filling = {}; // trade id -> Claude is filling the review at the trader's word
  // a review Claude filled shows only what is in it. The trader deletes, edits and adds on what is there.
  const filledIn = (t) => !!(t && t.filledAt) && !filling[t.id];
  const FILL_STEPS = [["story", "What happened"]];
  async function afterTalk(t) {
    if (!t || filling[t.id]) return;
    const step = (k) => { filling[t.id] = { step: k }; if (RV.cur === t.id) RV.paintDetail(); };
    const save = async (changes) => { try { RV.replace((await api("POST", "/api/reviews/trades/update", { id: t.id, changes })).trade); } catch (err) { RV.hint(err.message); } };
    let done = false;
    try {
      step("story"); await askStory(byId(t.id) || t); if (!filling[t.id]) return;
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
      return `<div class="review-fillbar" role="status" aria-live="polite"><div class="review-fillbar-top"><p><b>Claude is filling the review from your talk.</b> ${esc(FILL_STEPS[at][1])}, step ${at + 1} of ${FILL_STEPS.length}.</p><button type="button" class="btn ghost sm review-stop" data-stop="fill" aria-label="Stop Claude">Stop</button></div><ol class="review-fill-steps">${steps}</ol></div>`;
    }
    return "";
  }
  const nowAt = {}; // trade id -> the moment last clicked
  function paintMoments(t) { const ce = $("reviewMissed"); if (ce && current() === t) { const hc = missedHtml(t); ce.innerHTML = hc; ce.hidden = !hc || !afterTalkShown(t); } const el = $("reviewStory"); if (el && current() === t) { const h = momentsHtml(t); el.innerHTML = h; el.hidden = !h || !afterTalkShown(t); paintPath(t); } }
  Object.assign(RV, {
    FINISH, talkSummary, talkMore, paintTalk, openTalk, closeTalk, talkState, icon, same, isReady, goHtml, goAgainHtml, redoBarHtml, redoBtn,
    redoHtml, cleanable, historyHtml, openVersion, askRedo, momentsOf, missedHtml, momentsHtml, lastClaude, talkDone, afterTalkShown, storyOld,
    askStory, filling, filledIn, afterTalk, fillBarHtml, nowAt, paintMoments
  });
})(ReviewsParts);
