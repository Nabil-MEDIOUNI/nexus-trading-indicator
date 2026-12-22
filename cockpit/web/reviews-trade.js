// Reviews, the trade's page: painting it, the read, saving, the trade on the chart, picking a trade, deleting.
// One part of Reviews (reviews-view.js names every part). The parts share the object ReviewsParts (RV here): the page's
// state lives on it, and each part puts on it what the other parts use.
(function (RV) {
  const {
    berlin, clock, esc, price, api, reads, freshRead, shownRest, cachedReads, keepRead, showRest, filter, phrasing, compose, byId,
    current, kzOf, exitOf, endOf, titleOf, rText, filtered, isBacktest, backtestTradeById, loadBacktestTrades, ICN, recordWords, recordTip,
    knownFamily, emptyKey, emptyHere, filteredBacktestTrades, selectBacktestTrade, backtestHtml, paintCheck, showCur, paintList, message,
    phraseBox, numsHtml, readLines, resultText, resultClass, outcomeHtml, formHtml, draftOnChart, pickHtml, sec, pathHtml, talkSummary, talkMore,
    paintTalk, talkState, icon, isReady, goHtml, goAgainHtml, redoBarHtml, redoBtn, redoHtml, cleanable, historyHtml, momentsOf,
    missedHtml, momentsHtml, afterTalkShown, filling, filledIn, fillBarHtml, paintMoments
  } = RV;
  // The trade's page reads as its story, top to bottom: the trade and its result, the talk with Claude, what happened, and
  // the setup's name last.
  // the trades that carry this trade's name, the trader's own and Backtest's record (`/api/reviews/similar`), under the
  // position. Read once per trade and name, again when the name changes.
  const similar = {}; // trade id -> { name, data }
  async function paintSimilar(t) {
    const box = $("reviewSimilar"); if (!box) return;
    let s = similar[t.id];
    if (!s || s.name !== t.name) {
      try { s = similar[t.id] = { name: t.name, data: await api("GET", `/api/reviews/similar?id=${encodeURIComponent(t.id)}`) }; } catch (e) { return; }
      if (RV.cur !== t.id || !$("reviewSimilar")) return;
    }
    const d = s.data, mine = d.mine || [], done = mine.filter((x) => Number.isFinite(x.R)), won = done.filter((x) => x.R > 0).length, f = d.backtest;
    const avg = done.length ? done.reduce((a, x) => a + x.R, 0) / done.length : null;
    const yours = mine.length ? `Your other trades of this setup: ${mine.length}${done.length ? `, ${won} of ${done.length} won, ${rText(avg)} a trade` : ""}.` : "No other trade of yours carries this name yet.";
    const inBacktest = f ? ` In Backtest: ${f.n} trades, ${Math.round((f.won / f.n) * 100)} percent won, ${rText(f.avgR)} a trade${f.name !== d.name ? ` (${esc(f.name)})` : ""}.` : " Not in Backtest under this name.";
    $("reviewSimilar").innerHTML = `<section class="review-sec review-similar" aria-label="Similar trades"><h4 class="review-sec-h">Similar trades</h4><p class="k">${esc(yours)}${inBacktest}</p>${mine.length ? `<ul class="review-sim">${mine.slice(0, 8).map((x) => `<li><a class="review-link" href="/trade/${encodeURIComponent(x.id)}">${esc(x.coin)} ${x.side === 1 ? "buy" : "sell"}, ${esc(berlin.format(new Date(x.entryTime)))}</a>${Number.isFinite(x.R) ? ` <span class="res ${x.R > 0 ? "win" : "loss"}">${rText(x.R)}</span>` : ""}</li>`).join("")}</ul>` : ""}<p class="k"><a class="review-link" href="/backtest?setup=${encodeURIComponent(d.name)}">Every trade of this setup in Backtest</a>, <a class="review-link" href="/backtest">the Backtest page</a></p></section>`;
  }
  // the trader: "review it, make sure it's accurate, see how to improve it if it's losing ... and remove the losing from
  // detection": a review of a system trade ends with the setup's fate. Keep (a normal loss, the record holds), Improve (what to
  // change, in the trader's words: a changed rule is a new setup, tested on years and coins it was not built from before it can
  // go live) or Retire (the family leaves the live detection, its record stays).
  RV.backtestLoading = null;
  // the trader: "in review we need to know where the trade comes from, my own or from the forward or the backtest"
  const originOf = (t) => { const f = systemOf(t); return f ? (f.source === "live" ? ["Forward", "pulse", "From the forward test"] : ["Backtest", "backtest", "From the backtest"]) : ["Yours", "pencil", "Your own trade"]; };
  const originHtml = (t) => { const [w, i, tip] = originOf(t); return `<span class="review-origin" data-tip="${tip}">${ICN(i)}${w}</span>`; }; // one chip, no mark (the trader: a check mark next to the text looked like a bug)
  const systemOf = (t) => (RV.backtestTrades || []).find((f) => f.tradeId === t.id) || null;
  const famOf = (setup) => String(setup || "").replace(/ \((forming|near)\)$/, "").split(", ")[0];
  // the trader, 2026-10-19: "the setup after this trade, I don't know what that is, its design is awful": three choice cards, each
  // its icon, its name and what it does, under the setup's name with its rank and record, at the end of the review
  function setupOutcomeHtml(t) {
    if (!RV.backtestTrades && !RV.backtestLoading) { RV.backtestLoading = loadBacktestTrades().then(() => { RV.backtestLoading = null; if (systemOf(t)) paintDetail(); }); return ""; } // the system's trades, once
    const f = systemOf(t); if (!f || t.deletedAt) return "";
    const o = t.outcome || {}, fam = famOf(f.setup), retired = ((window.NexusAlerts && NexusAlerts.settings && NexusAlerts.settings.retired) || []).includes(fam);
    if (!RV.famAsked) knownFamily(f); // the setups' records (rank, backtest, forward), once
    const fx = RV.famRecord && RV.famRecord.get ? RV.famRecord.get(fam) : null, rec = (x) => (x && x.n ? `${x.n} · ${Math.round(100 * x.win)}%` : "none yet");
    const meta = fx ? `<span class="review-rank" data-tip="${recordTip(fx)}">${recordWords(fx)}</span><span>${ICN("backtest")}Backtest ${rec(fx.backtest)}</span><span>${ICN("pulse")}Forward ${rec(fx.forward)}</span>` : "";
    const card = (k, word, icon, said) => `<button type="button" class="review-fate-card" role="radio" aria-checked="${o.choice === k}" data-outcome="${k}"><span class="ic-dot">${ICN(icon)}</span><span class="w">${word}</span><span class="k">${said}</span></button>`;
    const note = { improve: "A changed rule is a new setup: it is tested on years and coins it was not built from before it can go live.", retire: retired ? "Retired: it raises no new trade and never alerts. Its record stays." : "", keep: "" }[o.choice] || "";
    return `<section class="review-sec review-fate" data-part="fate"><h4 class="review-sec-h">What happens to this setup</h4>
      <p class="review-fate-fam">${esc(fam)}</p>${meta ? `<p class="review-fate-meta">${meta}</p>` : ""}
      <div class="review-fate-cards" role="radiogroup" aria-label="What happens to this setup">${card("keep", "Keep", "check", "The record holds. It stays live.")}${card("improve", "Improve", "pencil", "Change its rule, then test it.")}${card("retire", "Retire", "stop", "Stop detecting it. Its record stays.")}</div>
      ${o.choice === "improve" ? `<label class="review-fate-l" for="reviewImprove">What to change</label><textarea id="reviewImprove" rows="3" maxlength="600" placeholder="In your words, the rule to change">${esc(o.why || "")}</textarea>` : ""}
      ${note ? `<p class="k review-fate-say">${note}</p>` : ""}</section>`;
  }
  async function setOutcome(t, choice, why) {
    const f = systemOf(t); if (!f) return;
    try {
      const d = await api("POST", "/api/reviews/trades/update", { id: t.id, changes: { outcome: { choice, why: why || "" } } });
      const i = (RV.trades || []).findIndex((x) => x.id === t.id); if (i >= 0 && d && d.trade) RV.trades[i] = d.trade;
      if (choice === "retire") {
        const fam = famOf(f.setup), now = (NexusAlerts.settings && NexusAlerts.settings.retired) || [];
        if (!now.includes(fam)) {
          const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ retired: now.concat([fam]) }) }), j = await r.json();
          if (r.ok) { document.dispatchEvent(new CustomEvent("nexus-settings", { detail: { settings: j.settings } })); if (typeof toast === "function") toast(`${fam} retired. It raises no new trade.`, false); }
        }
      }
      paintDetail();
      const b = document.querySelector(`#reviewDetail [data-outcome="${choice}"]`); if (b) b.focus();
    } catch (e) { hint("Not saved: " + e.message); }
  }
  function paintDetail() {
    const el = $("reviewDetail"), t = current();
    const had = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : ""; // a repaint never takes the focus away
    try { paintDetailNow(el, t); } finally { const f = had && $(had); if (f && document.activeElement !== f) f.focus({ preventScroll: true }); }
    // the trader: "I cannot have an empty chart, just don't show it", then 2026-11-19 "why is review/backtest/forward showing
    // the chart section when there's no trade selected": no trade open, no chart column, the empty state takes its place.
    // index.html sets the class before the first paint from the address, so the page never jumps
    const box = el.closest(".review"); if (box) box.classList.toggle("review-nochart", !(t || (isBacktest() && RV.curBacktestTrade && backtestTradeById(RV.curBacktestTrade)) || RV.draft || RV.picking || tradeLoading()));
    if (RV.active && typeof paintTitle === "function") paintTitle(); // the open trade names the browser's title
  }
  // while the list of a trade's address is still loading, its chart column stays: hiding it and bringing it back a moment
  // later made the page jump on a trade page's first load (2026-11-06, the layout shift test)
  const tradeLoading = () => { const p = SystemPath.path(); return (RV.trades === null && /^\/(trade|review)\/./.test(p)) || (RV.backtestTrades === null && /^\/(backtest|forward|live)\/trade\/./.test(p)); };
  // no trade open: the list's empty state when the list is empty (the list then shows none), else what opens here
  const noTradeHtml = () => (tradeLoading() ? "" : emptyHere(emptyKey() || (isBacktest() ? "closed" : "closedReviews")));
  function paintDetailNow(el, t) {
    if (isBacktest()) { paintTalk(null); const f = backtestTradeById(RV.curBacktestTrade); if (f) setTimeout(() => paintCheck(f), 0); el.innerHTML = f ? backtestHtml(f) : noTradeHtml(); paintBar(); return; }
    if (RV.picking || !t) paintTalk(null);
    if (RV.picking) { el.innerHTML = pickHtml(); paintBar(); return; }
    if (RV.draft && !t) {
      el.innerHTML = `<div class="review-new"><h3 class="review-h">Draw your position</h3>
        <p class="review-sub">${esc(RV.draft.coin)}, ${esc(RV.draft.tf)}, from ${esc(berlin.format(new Date(RV.draft.entryTime)))} Berlin</p>
        <p class="review-note">Step the replay forward to where you would enter, then draw. The position becomes your trade, with its own review.</p>
        <div class="review-btns"><button type="button" class="btn" data-tool="long"${draftOnChart() ? "" : " disabled"}>Draw a long</button><button type="button" class="btn" data-tool="short"${draftOnChart() ? "" : " disabled"}>Draw a short</button><button type="button" class="btn ghost" id="reviewNewCancel">Cancel</button></div>${draftOnChart() ? "" : '<p class="k">The chart is loading the candles of this coin. The position is drawn on them only.</p>'}</div>`;
      paintBar(); return;
    }
    if (!t) { el.innerHTML = noTradeHtml(); paintBar(); return; }
    if (!reads[t.id] && cachedReads[t.id]) reads[t.id] = cachedReads[t.id];
    const kz = kzOf(t), d = t.dialog || [], rd = reads[t.id] && reads[t.id] !== "reading" ? reads[t.id] : null;
    const wait = !rd && !t.deletedAt && !shownRest.has(t.id) && lessonsOfTrade(t).length > 0; // only a lesson's read arrives later
    if (wait) setTimeout(() => { shownRest.add(t.id); if (RV.cur === t.id) showRest(); }, 2500);
    const talkHtml = `<div class="review-conv" id="reviewConv" aria-live="polite">${d.map(message).join("")}${RV.thinking ? '<div class="review-msg claude thinking"><span class="who">Claude</span><div class="txt">Reading the trade, the chart at the entry and your words. Up to a minute at high effort.</div><button type="button" class="btn ghost sm review-stop" data-stop="talk" id="reviewStop" aria-label="Stop Claude">Stop</button></div>' : ""}</div>
        ${talkState(t, true)}<label class="sr" for="reviewAsk">${d.length ? "Your message to Claude" : "The story in your words"}</label>
        <textarea id="reviewAsk" placeholder="${d.length ? "Answer Claude or ask it. It sees the chart as you see it now." : "Tell the story in your words: what did you see before the entry? Or let Claude start."}">${esc(compose[t.id] || "")}</textarea>
        <div class="review-compose"><div class="review-phrase" data-for="reviewAsk">${phraseBox("reviewAsk")}</div>${d.length || RV.thinking ? "" : '<button type="button" class="btn ghost" id="reviewStart">Let Claude start</button>'}${talkMore(t)}<button type="button" class="btn" id="reviewSend" ${RV.thinking || filling[t.id] ? "disabled" : ""}${filling[t.id] ? ' title="Claude is filling the review from this talk"' : ""}>Send to Claude</button></div>`;
    const waiting = !t.deletedAt && !isReady(t);
    if (t.source === "mine" && t.name && !t.deletedAt) setTimeout(() => paintSimilar(t), 0); // after the markup below stands
    if (systemOf(t)) setTimeout(() => autoGo(t), 0);
    el.innerHTML = `
      <header class="review-top">
        <div class="review-id"><h3><span class="coin">${esc(t.coin)}</span>${t.side === 1 || t.side === -1 ? `<span class="side ${t.side === 1 ? "buy" : "sell"}">${t.side === 1 ? "Buy" : "Sell"}</span>` : ""}<span class="tf">${esc(t.tf)}</span></h3>
</div>
        <div class="review-top-acts"${filling[t.id] ? " inert" : ""}>${t.deletedAt || !isReady(t) ? "" : redoBtn(t)}${!t.deletedAt && t.source === "mine" && cleanable(t) ? '<button type="button" class="btn ghost sm review-clean-btn" id="reviewClean" aria-label="Clean the review" data-tip="Clean the review: keep the trade and its position, clear the talk, what happened and the lock" data-tip-align="left"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8a4.5 4.5 0 1 0 1.4-3.25M3.5 2.5v2.75h2.75" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' : ""}</div>
        <p class="review-sub">${esc(berlin.format(new Date(t.entryTime)))}${kz ? `, ${esc(kz)}` : ""}${t.source === "mine" ? `, ${systemOf(t) ? originOf(t)[2].toLowerCase() : "your trade"}` : ""}</p>
      </header>
      ${t.deletedAt || waiting ? "" : redoBarHtml(t)}
      ${t.deletedAt || waiting ? "" : `<nav class="review-path${filling[t.id] ? " review-held" : ""}" id="reviewPath" aria-label="The review, part by part"${filling[t.id] ? " inert" : ""}>${pathHtml(t)}</nav>`}
      ${t.positionOff ? `<div class="review-nopos"><p>This trade has no position. Draw one on the chart: it becomes the trade's position and a fresh review starts.</p><div class="review-btns"><button type="button" class="btn" data-tool="long">Draw a long</button><button type="button" class="btn" data-tool="short">Draw a short</button></div></div>` : `<div class="review-nums">${numsHtml(t)}</div>`}
      <div id="reviewSimilar"></div>
      ${t.deletedAt || waiting ? "" : fillBarHtml(t)}
      <div id="reviewRest"${wait ? ' class="review-pending"' : ""}>
      ${waiting ? (t.positionOff ? "" : (t.positionLog || []).length ? goAgainHtml() : goHtml()) : t.positionOff ? "" : outcomeHtml(t)}
      ${t.deletedAt ? `${formHtml(t)}<div class="review-btns"><button type="button" class="btn primary" id="reviewRestore">Restore this trade</button><button type="button" class="btn ghost danger-text" id="reviewPurge">Delete forever</button></div>` : waiting ? `${(t.versions || []).length ? historyHtml(t) : ""}<p class="review-foot">${systemOf(t) ? '<button type="button" class="review-link danger-text" id="reviewUntake">Remove from review</button>' : '<button type="button" class="review-link danger-text" id="reviewDelete">Delete this trade</button>'}</p>` : `
      ${redoHtml(t)}
      <section class="review-sec review-conv-sec" data-part="talk">${sec("talk", "Talk it through", talkSummary(t))}</section>
      <div class="review-parts${filling[t.id] ? " review-held" : ""}" id="reviewParts"${filling[t.id] ? ' inert aria-busy="true"' : ""}>
      ${lessonsOfTrade(t).length ? `<section class="review-sec" id="reviewLessons">${lessonsHtml(t)}</section>` : ""}
      <section class="review-sec review-story-sec" id="reviewStory" data-part="story"${afterTalkShown(t) && (momentsOf(t).length || (t.story || []).length) ? "" : " hidden"}>${momentsHtml(t)}</section>
      <section class="review-sec" id="reviewMissed" data-part="missed"${afterTalkShown(t) && missedHtml(t) ? "" : " hidden"}>${missedHtml(t)}</section>
      <section class="review-sec review-name-sec" data-part="name">${sec("name", "The setup's name", formHtml(t))}</section>
      ${historyHtml(t)}
      ${setupOutcomeHtml(t)}
      <p class="review-foot">${systemOf(t) ? '<button type="button" class="review-link danger-text" id="reviewUntake">Remove from review</button>' : '<button type="button" class="review-link danger-text" id="reviewDelete">Delete this trade</button>'}</p>
      </div>`}</div>`;
    paintTalk(t, talkHtml);
    paintBar(); fitAll();
  }
  // the trader's own positions on this trade: lessons, kept with it (never a new trade)
  const lessonsOfTrade = (t) => (t.drawings || []).filter((d) => (d.tool === "long" || d.tool === "short") && !d.free); // a free one is a drawing
  function lessonsHtml(t) {
    const ls = lessonsOfTrade(t), rd = reads[t.id] && reads[t.id] !== "reading" ? reads[t.id].lessons || [] : [];
    const head = `<h4>Your lessons${ls.length ? ` <span class="k">${ls.length}</span>` : ""}</h4>`;
    if (!ls.length) return head + `<p class="k">Another long or short drawn on this trade is kept here as a lesson.</p>`;
    return head + '<ul class="review-lessons">' + ls.map((d, k) => {
      const e = d.points[0].p, st = d.points[1].p, tg = d.points[2].p, rr = Math.abs(tg - e) / Math.abs(e - st), x = rd[k];
      return `<li><div class="review-lesson-top"><span><b>${d.tool === "long" ? "Long" : "Short"}</b> at ${price(e)}, stop ${price(st)}, target ${price(tg)}, ${rr.toFixed(1)}R</span>${x ? `<span class="review-res ${resultClass(x.result)}">${resultText(x.result)}</span>` : ""}<button type="button" class="review-link" data-lesson-del="${esc(d.id)}">Delete</button></div>${x ? readLines(x) : ""}</li>`;
    }).join("") + "</ul>";
  }
  function paintLessons(t) { const el = $("reviewLessons"); if (el && current() === t) el.innerHTML = lessonsHtml(t); }
  function paintBar() {
    const t = isBacktest() ? null : current();
    const submit = t && !t.deletedAt ? `<button type="button" class="btn primary" id="reviewSubmit" ${t.submitted || t.positionOff ? "disabled" : ""}>${t.submitted ? "Submitted" : "Submit review"}</button>` : "";
    const note = t && !t.deletedAt ? (t.submitted ? `Submitted ${clock.format(new Date(t.submittedAt))}. A change makes it a draft again.` : t.positionOff ? "Draw the trade's position to submit." : "") : "";
    const list = icon("list", RV.listHidden ? "Show the list of trades" : "Hide the list of trades", `id="reviewListToggle" aria-expanded="${!RV.listHidden}"`);
    $("reviewBar").innerHTML = list + (t ? `<button type="button" class="btn ghost" id="reviewPrev">Previous</button><button type="button" class="btn ghost" id="reviewNext">Next</button><span class="sp"></span>${submit}` : "") + `<span class="review-hint" id="reviewHint" role="status">${esc(note)}</span>`;
  }
  const hintBox = () => (RV.talkOpen && $("reviewTalkHint")) || $("reviewHint"); // where the trader is looking: the talk's window while it is open
  const hint = (s) => { const h = hintBox(); if (h) h.textContent = NexusText.plainText(s); };

  // a text box grows with its text, up to 60 % of the window, then scrolls inside
  function fit(el) {
    if (!el || el.tagName !== "TEXTAREA") return;
    el.style.height = "auto";
    const max = Math.round(window.innerHeight * 0.6), h = el.scrollHeight + (el.offsetHeight - el.clientHeight);
    el.style.height = Math.min(h, max) + "px"; el.style.overflowY = h > max ? "auto" : "hidden";
  }
  // a box measured before the page settled (after a reload the panel's width and the font arrive later) was one line high with
  // its words cut off until it was typed in: each box is measured again when its width changes
  const refit = typeof ResizeObserver === "undefined" ? null : new ResizeObserver((es) => { for (const e of es) { const w = Math.round(e.contentRect.width); if (w && w !== e.target._fitW) { e.target._fitW = w; fit(e.target); } } });
  const fitAll = () => document.querySelectorAll("#reviewDetail textarea").forEach((el) => { fit(el); if (refit && !el._fitWatched) { el._fitWatched = true; el._fitW = Math.round(el.clientWidth); refit.observe(el); } });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);

  // ---- the read: what the entry, the stop and the target sit at, and how each position did (server/reviews_claude.py, position_result.py)
  let readTimer = 0;
  function readSoon(t, ms) { clearTimeout(readTimer); readTimer = setTimeout(() => readTrade(t), ms == null ? 300 : ms); }
  async function readTrade(t) {
    if (!t || !t.entryChart) return;
    const ls = lessonsOfTrade(t).map((d) => ({ side: d.tool === "long" ? 1 : -1, entryTime: d.points[0].t, entry: d.points[0].p, stop: d.points[1].p, target: d.points[2].p }));
    const notes = (t.drawings || []).filter((d) => d.tool !== "long" && d.tool !== "short").map((d) => ({ tool: d.tool, points: (/^(brush|highlight)$/.test(d.tool) ? [{ p: Math.min(...d.points.map((q) => q.p)) }, { p: Math.max(...d.points.map((q) => q.p)) }] : d.points).map((q) => ({ price: q.p })), text: d.style && d.style.text, template: d.template || undefined, levels: d.tool === "fib" && d.style && d.style.levels ? d.style.levels.map((L) => L.coeff) : undefined }));
    try {
      const got = await api("POST", "/api/reviews/trades/read", { id: t.id, positions: ls, drawings: notes });
      reads[t.id] = got; freshRead.add(t.id); shownRest.add(t.id); keepRead(t.id, got);
      if (RV.cur === t.id) { paintLessons(t); paintMoments(t); showRest(); }
    } catch (e) { /* the read is a help: without it the review still works */ }
  }

  // ---- saving: every change at once (the store logs each one)
  // the trade as the server answered it; an answer older than the one already here never replaces it (2026-10-13: an older
  // answer that came back after the name's took the name off the page, the server had both)
  // The trade's drawings (draw-tools.js, box): each change is saved by its id, so two pages on one review never write over each
  // other, what the desk has not taken stays in the browser and goes once it is back, after a reload too, and one deleted
  // elsewhere never comes back. A review's drawings stay with the review
  const boxes = new Map(); // trade id -> its box
  function boxFor(t) {
    let b = boxes.get(t.id);
    if (b) return b;
    b = DrawTools.box(`review:${t.id}`, {
      say: (s, bad) => { if (typeof toast === "function") toast(s, bad); else hint(s); },
      changed(l) { const now = byId(t.id); if (now) now.drawings = l; if (now && current() === now) paintLessons(now); if (ChartView.setReviewDrawings) ChartView.setReviewDrawings(t.id, l); },
      async send(body, leaving) {
        const r = await fetch("/api/reviews/trades/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: t.id, changes: { drawn: body } }), cache: "no-store", keepalive: leaving });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) return r.status >= 500 ? { away: true } : { why: d.message || d.error || `the server answered ${r.status}` };
        const held = d.trade.drawings || []; // as the desk holds them: replace() puts this page's own list on the trade
        if (!leaving) { replace(d.trade); paintList(); if (RV.cur === t.id) paintBar(); }
        return { drawings: held };
      },
    });
    boxes.set(t.id, b); t.drawings = b.load(t.drawings || []);
    return b;
  }
  // a trade as the server answered it, with the drawings as they stand here when a change of them is still on its way
  function withDrawings(t) { const b = boxes.get(t.id); if (b) { b.take(t.drawings || []); t.drawings = b.list; } return t; }
  // the trades are read: what an earlier page could not send goes now, whichever trade is open
  function sendKept() { for (const n of DrawTools.keptNames("review:")) { const t = byId(n.slice("review:".length)); if (t) boxFor(t); } }
  for (const type of ["beforeunload", "pagehide"]) window.addEventListener(type, () => boxes.forEach((b) => b.leave()));
  function replace(t) { const i = RV.trades.findIndex((x) => x.id === t.id); if (i >= 0) { const old = RV.trades[i]; if (Number.isFinite(old.updatedAt) && Number.isFinite(t.updatedAt) && t.updatedAt < old.updatedAt) return; RV.trades[i] = t; } else RV.trades.push(t); withDrawings(t); }
  async function change(changes, quiet) {
    const t = current(); if (!t) return null;
    try {
      const d = await api("POST", "/api/reviews/trades/update", { id: t.id, changes });
      replace(d.trade); paintList();
      if (RV.cur === d.trade.id) paintBar(); // a change after a submit makes it a draft again: Submit says so at once
      if (!quiet && RV.cur === d.trade.id) { const sc = $("reviewDetail").scrollTop; paintDetail(); $("reviewDetail").scrollTop = sc; }
      return d.trade;
    } catch (e) { hint("Not saved: " + e.message); return null; }
  }
  const later = {};
  function changeSoon(key, changes, ms) { clearTimeout(later[key]); later[key] = setTimeout(() => change(changes, true), ms || 500); }

  // ---- the chart: the trade on it, and what happens there
  // the trader, 2026-10-19: "the trades that come from the forward test come by themselves: I should not press Go, the position
  // is locked ... any new position I add is a lesson": a review of a system trade is the system's position, fixed, like a setup's
  // the replay to the entry, the snapshot there, ready, then the read (Go's button, and a system trade's review by itself)
  async function goTrade(t, quiet) {
    ChartView.gotoMoment(orderOf(t)); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // at the order
    const snap = await ChartView.contextAt(); // before the save draws the page again, with the table of the entry's minute
    // the position as it stands goes with Go, and a save still waiting is dropped (a late save after Go moved the
    // position again on the server and undid Go)
    clearTimeout(later.pos);
    const pos = t.source === "mine" ? { side: t.side, entryTime: t.entryTime, entry: t.entry, stop: t.stop, target: t.target } : {};
    const now = await change(Object.assign({ ready: true }, pos, snap ? { entryChart: snap } : {}));
    if (!now) return null;
    delete reads[now.id]; delete cachedReads[now.id]; freshRead.delete(now.id);
    await readTrade(now);
    if (!quiet) hint("The system read the trade for Claude. Start the talk.");
    return now;
  }
  // a system trade's review starts by itself: read at its order and locked (its result is the system's), once its chart is in
  const autoGoing = new Set();
  function autoGo(t) {
    if (!t || autoGoing.has(t.id) || t.deletedAt || !(typeof systemOf === "function" && systemOf(t)) || (isReady(t) && t.locked)) return;
    autoGoing.add(t.id);
    const until = Date.now() + 20000;
    const tick = async () => {
      if (current() !== t && (!current() || current().id !== t.id)) { autoGoing.delete(t.id); return; }
      const on = typeof ChartView !== "undefined" && ChartView.review && ChartView.review.t.id === t.id && ChartView.chart && ChartView.chart.state.ready && ChartView.chart.replay.on;
      if (!on) { if (Date.now() < until) setTimeout(tick, 150); else autoGoing.delete(t.id); return; }
      try {
        let now = byId(t.id) || t;
        if (!isReady(now)) now = (await goTrade(now, true)) || now;
        if (!now.locked) { const got = await api("POST", "/api/reviews/trades/lock", { id: now.id, locked: true }); replace(got.trade); paintList(); paintDetail(); if (RV.active) ChartView.openTrade(chartTrade(got.trade), handlers); }
      } catch (e) { hint("The review could not start by itself: " + e.message); }
    };
    tick();
  }
  function chartTrade(t) { const sys = !!(typeof systemOf === "function" && systemOf(t)); return { id: t.id, coin: t.coin, tf: t.tf, side: t.side, entryTime: t.entryTime, entry: t.entry, stop: t.stop, target: t.target, rules: sys, fixed: !!t.locked || sys, submitted: !!t.submitted, off: !!t.positionOff, drawings: boxFor(t).list, end: endOf(t), exitTime: exitOf(t), orderAt: Number.isFinite(t.orderAt) ? t.orderAt : undefined }; } // the position reaches to where it hit its stop or target
  // when the order was set (the trader's, or the position's start), what the system reads the trade to
  const orderOf = (t) => (Number.isFinite(t.orderAt) ? t.orderAt : t.entryTime);
  async function setOrder(ms) {
    const t = current(); if (!t || t.source !== "mine" || t.deletedAt) return;
    const at = ms == null ? null : ms - (ms % 60000);
    if (at != null && at === orderOf(t) && Number.isFinite(t.orderAt)) { hint("The order is set at that minute already."); return; }
    let snap = null;
    if (isReady(t)) { ChartView.gotoMoment(at == null ? t.entryTime : at); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); snap = await ChartView.contextAt(); } // the chart at the entry of that minute
    const now = await change(Object.assign({ orderAt: at }, snap ? { entryChart: snap } : {}));
    if (!now) return;
    ChartView.reviewTrade(now);
    delete reads[now.id]; delete cachedReads[now.id]; freshRead.delete(now.id);
    if (isReady(now)) readSoon(now, 0);
    hint(at == null ? "The order is at the position's start again. The system reads the trade to there." : `The order is set at ${RV.hhmm.format(new Date(at))}. The system reads the trade to that minute.`);
  }
  function tradeMoments() {
    const t = current(); if (!t) return [];
    const rd = reads[t.id] && reads[t.id] !== "reading" ? reads[t.id] : cachedReads[t.id];
    const out = [{ label: Number.isFinite(t.orderAt) ? "Order set, by you" : t.source === "mine" ? "Order set, at the start" : "The entry", time: orderOf(t), current: true }];
    if (Number.isFinite(t.orderAt) && t.orderAt !== t.entryTime) out.push({ label: "The position's start", time: t.entryTime });
    if (rd && Number.isFinite(rd.fill)) out.push({ label: "Filled", time: rd.fill });
    // two chart events before the order, from the line of moments (server/reviews_moments.py marks them): the last time price
    // took a session's high or low, and the last structure break that closed on the trade's own timeframe
    const last = (ev) => ((rd && rd.moments) || []).filter((m) => m.event === ev && Number.isFinite(m.t) && m.t <= orderOf(t)).pop();
    const sw = last("sweep"); if (sw) out.push({ label: "Sweep", time: sw.t, tip: sw.text });
    const br = last("break"); if (br) out.push({ label: "Structure break closed", time: br.t, tip: br.text });
    return out.sort((a, b) => a.time - b.time);
  }
  const handlers = {
    moments: tradeMoments,
    setOrder: (ms) => setOrder(ms),
    // the chart at the entry, stored once with the trade: what Claude reads (the replay is at the entry when the trade opens)
    candles() { if (RV.draft && !current()) paintDetail(); }, // the new trade's candles are in: the position can be drawn
    ready() {
      if (RV.draft && !current()) { paintDetail(); return; }
      const t = current(); if (!t || t.entryChart || t.deletedAt || !isReady(t)) return; // a new trade: its snapshot is taken at Go
      ChartView.contextAt().then((snap) => { const now = current(); if (snap && now && now.id === t.id && !now.entryChart) change({ entryChart: snap }, true).then((x) => { if (x) readSoon(x, 0); }); });
    },
    async position(p, created) {
      if (created && RV.draft && !current()) { // New trade: the first position drawn makes the trade
        try {
          const d = await api("POST", "/api/reviews/trades", Object.assign({ coin: RV.draft.coin, tf: RV.draft.tf }, p));
          RV.trades.push(d.trade); RV.draft = null; RV.cur = d.trade.id; ChartView.reviewTradeId(d.trade.id); paintList(); paintDetail(); writeHash("replace");
          { const notes = ChartView.review ? ChartView.review.drawings.filter((x) => x.id !== "trade-position") : []; if (notes.length) handlers.drawings(notes); } // what he drew before the position is the trade's too
          hint("Your trade is saved. Move the position as you like, then press Go."); // nothing is read before Go
        } catch (e) { hint("Not saved: " + e.message); }
        return;
      }
      const t = current(); if (!t || t.source !== "mine") return;
      if (t.positionOff) { // a position drawn on a trade that had lost its own: the trade has one again
        clearTimeout(later.pos); Object.assign(t, p, { positionOff: false });
        const now = await change(Object.assign({ positionOff: false }, p));
        if (now) { hint("That is the trade's position now."); ChartView.reviewTrade(chartTrade(now)); const sc = $("reviewDetail").scrollTop; paintDetail(); $("reviewDetail").scrollTop = sc; }
        return;
      }
      changeSoon("pos", p, 400);
      Object.assign(t, p); const n = document.querySelector("#reviewDetail .review-nums"); if (n) n.innerHTML = numsHtml(t);
      // the system reads only when the trader says so: after Go, a moved position offers Go again; the server says the same
      // with the save (ready false, the read gone, the move logged), the page shows it at once
      if (isReady(t) && t.source === "mine") { t.ready = false; t.positionLog = (t.positionLog || []).concat([{ at: Date.now() }]); const sc = $("reviewDetail").scrollTop; paintDetail(); $("reviewDetail").scrollTop = sc; }
    },
    // the trader took the position off their own open trade: the trade stays, the review goes with the position (2026-11-07)
    async positionOff() {
      const t = current(); if (!t || t.source !== "mine") return;
      clearTimeout(later.pos); t.positionOff = true;
      const now = await change({ positionOff: true });
      if (now) { ChartView.reviewTrade(chartTrade(now)); hint("The position is removed with its review. Draw a long or a short to start a fresh one."); }
    },
    removeLesson(p) { return confirmDelete("Delete this lesson?", `The position you drew: ${lessonText(p)}.`, "Delete lesson"); },
    note(s) { hint(s); },
    state() { const t = current(); return t ? { locked: !!t.locked, submitted: !!t.submitted } : null; },
    drawings(list) { const t = current(); if (!t) return; const b = boxFor(t); b.set(list); t.drawings = b.list; paintLessons(t); paintList(); if (t.source !== "mine") readSoon(t, 700); }, // the trader's own trade is read at Go
  };

  function select(id, how) {
    const t = byId(id); if (!t) return;
    RV.pageFor = id;
    RV.cur = id; RV.draft = null; RV.picking = null; RV.editing = null; RV.thinking = false; RV.naming = null;
    for (const k of Object.keys(phrasing)) delete phrasing[k];
    paintList(); paintDetail();
    const det = $("reviewDetail"); if (det) det.scrollTop = 0;
    RV.followCur = true; showCur();
    if (RV.active) ChartView.openTrade(chartTrade(t), handlers);
    if (how !== "none") writeHash(how === "replace" ? "replace" : "push");
    if (!freshRead.has(id) && isReady(t)) readSoon(t, 0);
  }
  function step(dir) {
    if (isBacktest()) { const fl = filteredBacktestTrades(), k = fl.findIndex((f) => f.id === RV.curBacktestTrade), nf = fl[k < 0 ? 0 : k + dir]; if (nf) selectBacktestTrade(nf.id); else hint(dir > 0 ? "That was the last one in this list." : "This is the first one."); return; }
    const list = filtered(false), i = list.findIndex((t) => t.id === RV.cur);
    const n = list[i < 0 ? 0 : i + dir];
    if (n) select(n.id); else hint(dir > 0 ? "That was the last one in this list." : "This is the first one.");
  }

  // ---- deleting, always with the trader's yes: a trade goes to the bin, a lesson is gone (the trade's log keeps it)
  let confirmed = null;
  // one dialog asks before anything is deleted, redone or dismissed, on every page (NexusConfirm for the chart's drawings)
  function confirmDelete(title, text, yes, no) {
    $("reviewConfirmTitle").textContent = title; $("reviewConfirmText").textContent = text; $("reviewConfirmYes").textContent = yes; $("reviewConfirmNo").textContent = no || "Keep it";
    const dlg = $("reviewConfirm"); dlg.showModal(); $("reviewConfirmNo").focus();
    return new Promise((resolve) => { confirmed = resolve; });
  }
  window.NexusConfirm = (title, text, yes, no) => confirmDelete(title, text, yes, no);
  function answer(yes) { $("reviewConfirm").close(); const f = confirmed; confirmed = null; if (f) f(yes); }
  $("reviewConfirmNo").addEventListener("click", () => answer(false));
  $("reviewVersionClose").addEventListener("click", () => $("reviewVersion").close()); // a version of the review, read only
  $("reviewConfirmYes").addEventListener("click", () => answer(true));
  $("reviewConfirm").addEventListener("cancel", (e) => { e.preventDefault(); answer(false); }); // Escape is Keep it
  async function askDelete() {
    const t = current(); if (!t) return;
    const yes = await confirmDelete("Delete this trade?", `${t.coin} ${t.side === 1 ? "buy" : "sell"}, ${berlin.format(new Date(t.entryTime))}, ${titleOf(t)}. Its review, its lessons and its conversation go with it into the bin. You can restore it from there.`, "Delete trade");
    if (!yes || current() !== t) return;
    try {
      const list = filtered(false), i = list.findIndex((x) => x.id === t.id), next = list[i + 1] || list[i - 1];
      const d = await api("DELETE", `/api/reviews/trades?id=${encodeURIComponent(t.id)}`);
      replace(d.trade);
      if (next) select(next.id); else { RV.cur = null; paintList(); paintDetail(); ChartView.closeTrade(); writeHash("push"); }
      hint("Deleted. It is in the bin.");
    } catch (e) { hint("Not deleted: " + e.message); }
  }
  const lessonText = (p) => `your ${p.side === 1 ? "long" : "short"} at ${price(p.entry)}, stop ${price(p.stop)}, target ${price(p.target)}`;
  Object.assign(RV, {
    originHtml, systemOf, setOutcome, paintDetail, lessonsOfTrade, paintBar, hintBox, hint, fit, fitAll, replace, withDrawings, sendKept, change, changeSoon, goTrade,
    chartTrade, orderOf, setOrder, handlers, select, step, confirmDelete, askDelete, lessonText
  });
})(ReviewsParts);
