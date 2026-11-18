// Reviews, New trade and every click, key and change of the page, the list's source and the width of the trade's page.
// One part of Reviews (reviews-view.js names every part). The parts share the object ReviewsParts (RV here): the page's
// state lives on it, and each part puts on it what the other parts use.
(function (RV) {
  const {
    GRADES, TFS_NEW, berlin, api, claude, stopClaude, STOP_KINDS, filter, phrasing, compose, byId, current, rewardOf, filtered, isBacktest,
    backtestTradeById, loadBacktestTrades, bDay, backtestChart, backtestHandlers, selectBacktestTrade, backtestAction, folded, paintList,
    paintNameMatches, localOf, stored, store, folds, setFold, goTo, applyList, paintPath, openSettled, FINISH, openTalk, closeTalk, drafts, same,
    draftLines, paintScript, groundCall, addLine, doneDraft, askDraft, openVersion, askRedo, lastClaude, askStory, filling, afterTalk, nowAt,
    paintMoments, askVerdict, drawLesson, systemOf, setOutcome, paintDetail, lessonsOfTrade, paintBar, hintBox, hint, fit, fitAll, replace,
    change, changeSoon, goTrade, chartTrade, handlers, select, step, confirmDelete, askDelete, lessonText, hhmm, doAct, send, startOver,
    askPhrase, paintPhrase, saveDialog
  } = RV;
  // ---- New trade
  // a Berlin wall-clock time (the input) as a moment
  function berlinToMs(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s || ""); if (!m) return null;
    const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
    return guess - (Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute) - guess);
  }
  function openNew() {
    const t = current();
    RV.before = RV.cur; RV.picking = { coin: t ? t.coin : ChartView.view.coin, tf: t && TFS_NEW.some(([v]) => v === t.tf) ? t.tf : "15m", at: localOf(t ? t.entryTime : Date.now() - 86400000) };
    RV.cur = null; RV.draft = null;
    paintList(); paintDetail(); writeHash("push");
    const go = $("reviewNewGo"); if (go) go.focus();
  }
  function cancelNew() {
    RV.picking = null; RV.draft = null;
    const back = byId(RV.before) || filtered(false)[0];
    if (back) select(back.id); else { paintDetail(); ChartView.closeTrade(); writeHash("push"); }
  }
  function startNew(d) {
    RV.draft = d; RV.picking = null; RV.cur = null; RV.editing = null;
    paintList(); paintDetail();
    if (RV.active) ChartView.openTrade({ id: "new", coin: d.coin, tf: d.tf, entryTime: d.entryTime, drawings: [], end: d.entryTime + 24 * 3600000 }, handlers);
    writeHash("replace");
  }

  // ---- events
  $("reviewDetail").addEventListener("click", (e) => {
    const b = e.target.closest("[data-outcome]"); if (!b) return;
    const t = current(); if (t) setOutcome(t, b.dataset.outcome, b.dataset.outcome === "improve" ? (t.outcome && t.outcome.why) || "" : "");
  });
  $("reviewDetail").addEventListener("change", (e) => {
    if (e.target.id !== "reviewImprove") return;
    const t = current(); if (t) setOutcome(t, "improve", e.target.value.trim());
  });
  $("reviewItems").addEventListener("click", (e) => {
    const day = e.target.closest("[data-day]");
    if (day) {
      const d = day.dataset.day, f = folded();
      if (!f.has(d) && typeof stickyJump === "function" && stickyJump(day.parentElement)) return; // stuck: back to it first
      if (f.has(d)) f.delete(d); else f.add(d);
      paintList(); const nb = [...$("reviewItems").querySelectorAll("[data-day]")].find((x) => x.dataset.day === d); if (nb) nb.focus();
      return;
    }
  });
  $("reviewItems").addEventListener("click", (e) => { const pb = e.target.closest("[data-page]"); if (pb) { RV.page += +pb.dataset.page; paintList(); $("reviewItems").scrollTop = 0; const nb = $("reviewItems").querySelector(`[data-page="${pb.dataset.page}"]`); if (nb && !nb.disabled) nb.focus(); return; } const f = e.target.closest("button[data-backtest-id]"); if (f) { selectBacktestTrade(f.dataset.backtestId); if (typeof writeHash === "function") writeHash("push"); return; } /* its own address */ const b = e.target.closest("button[data-trade]"); if (b) select(b.dataset.trade); });
  // the list shown: your trades, Backtest or what is forming now (the buttons of the page, and the views of the top bar since)
  function applyFilter(changes) {
    const was = isBacktest();
    Object.assign(filter, changes);
    if (isBacktest() && !was) { if (!RV.backtestTrades) loadBacktestTrades(); paintDetail(); const f = RV.curBacktestTrade && backtestTradeById(RV.curBacktestTrade); if (f && RV.active) ChartView.openTrade(backtestChart(f), backtestHandlers); else if (RV.active) ChartView.closeTrade(); }
    if (!isBacktest() && was) { paintDetail(); const t = current(); if (t && RV.active) ChartView.openTrade(chartTrade(t), handlers); else if (RV.active) ChartView.closeTrade(); }
    RV.page = 0;
    paintList();
  }
  $("reviewsTab").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-source], button[data-state], button[data-backtest], button[data-lock]"); if (!b) return;
    applyFilter(b.dataset.source !== undefined ? { source: b.dataset.source } : b.dataset.backtest !== undefined ? { backtest: b.dataset.backtest } : b.dataset.lock !== undefined ? { lock: b.dataset.lock } : { state: b.dataset.state });
  });
  const source = () => ({ source: filter.source, backtest: filter.backtest, kind: filter.kind });
  // each list keeps its own filters (the forward test, the backtest, the reviews); a list opens with any result, all trades
  const FILTER_IDS = ["reviewGrade", "reviewKz", "reviewTf", "reviewSort", "reviewSetup", "reviewResult", "reviewYear", "reviewCoin", "reviewSide", "reviewDays", "reviewStyle", "reviewWhen", "reviewFrom", "reviewTo"];
  const listFilters = {};
  function swapFilters(from, to) {
    listFilters[from || "reviews"] = Object.fromEntries(FILTER_IDS.map((id) => [id, $(id).value]));
    const v = listFilters[to || "reviews"];
    for (const id of FILTER_IDS) $(id).value = v ? v[id] : id === "reviewSort" ? "new" : id === "reviewResult" && !to ? $(id).value : "";
    $("reviewWhen").dataset.want = v ? v.reviewWhen : ""; // the menu is rebuilt for the list's months: its choice waits for it
    RV.page = 0;
  }
  function setSource(changes) { if (changes.source !== filter.source || (changes.backtest && changes.backtest !== filter.backtest) || (changes.kind !== undefined && changes.kind !== filter.kind)) { if (changes.kind !== undefined && changes.kind !== filter.kind) { RV.curBacktestTrade = null; swapFilters(filter.kind, changes.kind); } applyFilter(changes); } }
  // the Backtest list's buttons
  $("reviewDetail").addEventListener("click", (e) => {
    if (!isBacktest()) return;
    const f = backtestTradeById(RV.curBacktestTrade); if (!f) return;
    const at = e.target.closest("[data-backtest-at]");
    if (at) { ChartView.gotoMoment(+at.dataset.backtestAt); return; }
    const id = e.target.closest("button") && e.target.closest("button").id;
    // the review opens at once, on the Reviews page, at the trade's own address
    const openReview = (tid) => { if (typeof readHash === "function") { history.pushState({ nx: 1 }, "", "/trade/" + encodeURIComponent(tid)); readHash(); } else { filter.source = "all"; paintList(); select(tid); } };
    if (id === "reviewBacktestTake") backtestAction("/api/backtest/trades/take", { id: f.id }, (d) => { RV.trades = (RV.trades || []).concat([d.review]); if (typeof toast === "function") toast("Added to Reviews", false); const o = $("reviewBacktestOpen"); if (o) o.focus(); });
    else if (id === "reviewBacktestNot") { RV.whyOpen = true; paintDetail(); const w = $("reviewBacktestWhy"); if (w) w.focus(); }
    else if (id === "reviewBacktestCancel") { RV.whyOpen = false; paintDetail(); }
    else if (id === "reviewBacktestSave") { const why = ($("reviewBacktestWhy").value || "").trim(); if (!why) { hint("Say why it is not your setup: that is what the finder learns from."); return; } backtestAction("/api/backtest/trades/dismiss", { id: f.id, why }, () => hint("Kept with your reason. The finder learns from it.")); }
    else if (id === "reviewBacktestReopen") backtestAction("/api/backtest/trades/reopen", { id: f.id });
    else if (id === "reviewBacktestOpen" && f.tradeId) openReview(f.tradeId);
    else if (id === "reviewBacktestUntake") backtestAction("/api/backtest/trades/untake", { id: f.id }, () => { if (f.tradeId) RV.trades = (RV.trades || []).map((t) => (t.id === f.tradeId ? Object.assign({}, t, { deletedAt: Date.now() }) : t)); if (typeof toast === "function") toast("Removed from review. The trade stays here.", false); const b = $("reviewBacktestTake"); if (b) b.focus(); });
  });
  const refilter = () => { RV.page = 0; paintList(); };
  document.addEventListener("click", (e) => { // the empty list's Clear the filters: the search, the date and every filter
    if (!(e.target.closest && e.target.closest("[data-review-clear-all]"))) return;
    $("reviewSearch").value = ""; $("reviewWhen").value = ""; $("reviewRange").hidden = true; $("reviewClear").click();
  });
  $("reviewClear").addEventListener("click", () => { for (const id of ["reviewGrade", "reviewKz", "reviewTf", "reviewSetup", "reviewResult", "reviewYear", "reviewCoin", "reviewSide", "reviewDays", "reviewStyle"]) $(id).value = ""; $("reviewSort").value = "new"; refilter(); });
  document.addEventListener("click", (e) => { const d = document.querySelector("#reviewsTab .review-more"); if (d && d.open && !d.contains(e.target)) d.open = false; });
  document.addEventListener("keydown", (e) => { const d = document.querySelector("#reviewsTab .review-more"); if (e.key === "Escape" && d && d.open) { d.open = false; d.querySelector("summary").focus(); } });
  // the date menu and its range
  $("reviewWhen").addEventListener("change", () => { $("reviewRange").hidden = $("reviewWhen").value !== "range"; if ($("reviewWhen").value === "range" && !$("reviewFrom").value) { const d = bDay.format(new Date()); $("reviewFrom").value = d; $("reviewTo").value = d; } refilter(); });
  for (const id of ["reviewFrom", "reviewTo"]) $(id).addEventListener("change", refilter);
  for (const id of ["reviewGrade", "reviewKz", "reviewTf", "reviewSort", "reviewSetup", "reviewResult", "reviewYear", "reviewCoin", "reviewSide", "reviewDays", "reviewStyle"]) $(id).addEventListener("change", refilter);
  $("reviewSearch").addEventListener("input", refilter);
  $("reviewNewBtn").addEventListener("click", openNew);
  $("reviewBinLink").addEventListener("click", () => { filter.source = filter.source === "bin" ? "all" : "bin"; paintList(); const first = filtered(false)[0]; if (first) select(first.id); });
  // the review by keyboard: never while typing, with a modifier, or with a dialog open
  document.addEventListener("keydown", (e) => {
    if (!RV.active || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target, typing = el && el.closest && el.closest("input, textarea, select, [contenteditable='true']");
    if (typing) { if (e.key === "Escape" && el.closest("#reviewsTab")) { e.preventDefault(); el.blur(); } return; }
    if (document.querySelector("dialog[open]")) return;
    const t = current(), k = e.key.toLowerCase(), press = (sel) => { const b = document.querySelector(sel); if (b && !b.disabled && !b.hidden) b.click(); };
    const focus = (id) => { const f = $(id); if (f) { f.focus(); if (f.select) f.select(); f.scrollIntoView({ block: "nearest" }); } };
    if (k === "j") step(1);
    else if (k === "k") step(-1);
    else if (k === "/") focus("reviewSearch");
    else if (!t || t.deletedAt) return;
    else if (k === "1" || k === "2" || k === "3") press(`#reviewDetail [data-grade="${GRADES[+k - 1]}"]`);
    else if (e.key === " " && !(el && el.closest && el.closest("button, a, summary"))) press("#rpPlay");
    else if (k === "e") press("#rpEntry");
    else if (k === "n") focus("reviewName");
    else if (k === "w") focus("reviewWhy");
    else if (k === "m") openTalk();
    else return;
    e.preventDefault();
  });
  // the names in use show while the name is being written, and go a moment after the field is left (a click on one still lands)
  // the trade's page and the talk's window answer the same clicks, keys and typing
  function onPanel(type, fn) { for (const id of ["reviewDetail", "reviewTalk"]) $(id).addEventListener(type, fn); }
  onPanel("focusin", (e) => { if (e.target.id === "reviewName") paintNameMatches(e.target.value); });
  onPanel("focusout", (e) => { if (e.target.id === "reviewName") setTimeout(() => { if (document.activeElement && document.activeElement.id === "reviewName") return; const el = $("reviewNameMatches"); if (el) el.hidden = true; }, 200); });
  onPanel("input", (e) => {
    const t = current();
    if (e.target.id === "reviewAsk" && t) compose[t.id] = e.target.value;
    if (e.target.id === "reviewEditBox" && RV.editing) RV.editing.text = e.target.value;
    if ((e.target.id === "reviewName" || e.target.id === "reviewWhy") && /[\r\n]/.test(e.target.value)) e.target.value = e.target.value.replace(/\s*[\r\n]+\s*/g, " "); // pasted lines: one line of words
    if (e.target.id === "reviewName" && t) { t.name = e.target.value; changeSoon("name", { name: e.target.value.trim() }, 700); paintNameMatches(e.target.value); paintScript(t); paintPath(t); }
    if (e.target.id === "reviewWhy" && t) { t.gradeWhy = e.target.value; changeSoon("why", { gradeWhy: e.target.value.trim() }, 700); }
    if (e.target.id === "reviewNewAt" && RV.picking) RV.picking.at = e.target.value;
    fit(e.target);
  });
  // Escape closes the talk's window, from inside it or when nothing else has the keys (a repaint took the focused button away)
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !RV.talkOpen || !RV.active || RV.editing) return;
    const at = document.activeElement, inside = at && at.closest && at.closest("#reviewTalk");
    if (inside || !at || at === document.body) { e.preventDefault(); e.stopPropagation(); closeTalk(); }
  }, true);
  onPanel("keydown", (e) => {
    if ((e.target.id === "reviewName" || e.target.id === "reviewWhy") && e.key === "Enter") { e.preventDefault(); e.target.blur(); return; } // a name and a why are one line of words: Enter leaves the field
    if (e.target.id === "reviewAsk" && e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
    // the script: Enter adds the line typed, or saves the one being changed; Escape leaves it as it was
    if (e.target.dataset.addKind && e.key === "Enter") {
      e.preventDefault(); const t = current(), text = e.target.value.trim();
      if (t && text) addLine(t, { kind: e.target.dataset.addKind, text }, e.target.id);
      return;
    }
    if (e.target.id === "reviewRuleEdit" && (e.key === "Enter" || e.key === "Escape")) {
      e.preventDefault(); const id = e.target.dataset.rule, text = e.target.value.trim(), was = RV.ground.find((g) => g.id === id);
      RV.ruleEdit = null;
      if (e.key === "Enter" && text && was && text !== was.text) groundCall("POST", "/api/reviews/ground/update", { id, changes: { text } }); else paintScript(current());
      return;
    }
    if (e.target.id === "reviewTagNew" && e.key === "Enter") {
      e.preventDefault(); const t = current(), v = e.target.value.trim(); if (!t || !v) return;
      if (!(t.tags || []).includes(v)) change({ tags: (t.tags || []).concat([v]) });
    }
  });
  onPanel("click", async (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled) return;
    // New trade
    if (b.dataset.pickCoin) { RV.picking.coin = b.dataset.pickCoin; return paintDetail(); }
    if (b.dataset.pickTf) { RV.picking.tf = b.dataset.pickTf; return paintDetail(); }
    if (b.dataset.pickAt) { RV.picking.at = localOf(+b.dataset.pickAt); return paintDetail(); }
    if (b.id === "reviewNewCancel") return cancelNew();
    if (b.id === "reviewNewGo") {
      const at = berlinToMs($("reviewNewAt").value), ms = CandleClient.TF_MS[RV.picking.tf];
      if (!Number.isFinite(at) || at > Date.now()) { const err = $("reviewNewErr"); err.textContent = "Pick a moment in the past."; err.hidden = false; return; }
      return startNew({ coin: RV.picking.coin, tf: RV.picking.tf, entryTime: Math.floor(at / ms) * ms });
    }
    if (b.dataset.tool) { ChartView.tools.select(b.dataset.tool); hint(`Click on the chart where you enter: the ${b.dataset.tool} is drawn there.`); return; }
    if (b.dataset.stop) { const k = b.dataset.stop; if (k === "fill" && current()) { delete filling[current().id]; paintDetail(); } stopClaude(STOP_KINDS[k] || [k]); return; }
    const t = current(); if (!t) return;
    if (b.id === "reviewSuggest") {
      RV.naming = "asking"; paintDetail();
      try { const got = await claude("names", "/api/reviews/trades/names", { id: t.id }); if (RV.cur === t.id) { RV.naming = got.names; paintDetail(); } }
      catch (err) { RV.naming = null; paintDetail(); hint(err.message); }
      return;
    }
    if (b.id === "reviewSuggestWhy") {
      RV.whying = "asking"; paintDetail();
      try { const got = await claude("why", "/api/reviews/trades/why", { id: t.id }); if (RV.cur === t.id) { RV.whying = got.whys; paintDetail(); } }
      catch (err) { RV.whying = null; paintDetail(); hint(err.message); }
      return;
    }
    if (b.dataset.reply) { const [mid, k] = b.dataset.reply.split(":"), m = (t.dialog || []).find((x) => x.id === mid); if (m && m.replies && m.replies[+k]) send(m.replies[+k]); return; }
    if (b.dataset.act) { const [mid, k] = b.dataset.act.split(":"), m = (t.dialog || []).find((x) => x.id === mid); if (m && m.actions && m.actions[+k]) await doAct(t, m.actions[+k], b); return; }
    if (b.dataset.groundDel) { const gl = RV.ground.find((x) => x.id === b.dataset.groundDel); if (!(await confirmDelete("Delete this agreed line?", gl ? `"${gl.text}"` : "The line leaves what was agreed.", "Delete line"))) return; try { RV.ground = (await api("DELETE", `/api/reviews/ground?id=${encodeURIComponent(b.dataset.groundDel)}`)).ground; } catch (err) { hint(err.message); } const sc = $("reviewDetail").scrollTop; paintDetail(); $("reviewDetail").scrollTop = sc; const g = document.querySelector(".review-ground"); if (g) g.open = true; return; }
    if (b.dataset.dismiss) { if (!(await confirmDelete(b.dataset.dismiss === "names" ? "Dismiss Claude's names?" : "Dismiss Claude's lines of why?", "They are gone. Claude can suggest again.", "Dismiss", "Keep them"))) return; if (b.dataset.dismiss === "names") RV.naming = null; else RV.whying = null; const sc = $("reviewDetail").scrollTop; paintDetail(); $("reviewDetail").scrollTop = sc; return; }
    if (b.dataset.useWhy) { RV.whying = null; t.gradeWhy = b.dataset.useWhy; return change({ gradeWhy: b.dataset.useWhy }); }
    if (b.dataset.useName) {
      RV.naming = null; t.name = b.dataset.useName; const got = await change({ name: b.dataset.useName });
      return got;
    }
    if (b.id === "reviewLock" || b.id === "reviewUnlock") {
      const locked = b.id === "reviewLock"; b.disabled = true; if (locked) b.textContent = "Working out the result";
      try { const got = await api("POST", "/api/reviews/trades/lock", { id: t.id, locked }); replace(got.trade); paintList(); paintDetail(); if (RV.active) ChartView.openTrade(chartTrade(got.trade), handlers); }
      catch (err) { b.disabled = false; hint(err.message); }
      return;
    }
    if (b.id === "reviewPurge") {
      if (!(await confirmDelete("Delete this trade forever?", `${t.coin} ${t.side === 1 ? "buy" : "sell"}, ${berlin.format(new Date(t.entryTime))}. It leaves Reviews for good. Only the change log keeps a record.`, "Delete forever"))) return;
      try { await api("POST", "/api/reviews/trades/purge", { id: t.id }); RV.trades = RV.trades.filter((x) => x.id !== t.id); RV.cur = null; paintList(); const first = filtered(false)[0]; if (first) select(first.id); else { paintDetail(); ChartView.closeTrade(); writeHash("push"); } hint("Deleted for good."); }
      catch (err) { hint(err.message); }
      return;
    }
    if (b.id === "reviewRestore") { try { const d = await api("POST", "/api/reviews/trades/restore", { id: t.id }); replace(d.trade); paintList(); paintDetail(); hint("Restored."); } catch (err) { hint(err.message); } return; }
    if (b.id === "reviewToJournal") { // one trade, two records linked: the ledger's trade from this position, this review on it
      b.disabled = true;
      try {
        const id = "trade-" + Date.now();
        const body = { id, coin: t.coin, tf: t.tf, time: t.entryTime, sess: (typeof NexusMarket !== "undefined" && NexusMarket.sessionOf(t.entryTime)) || "", dir: t.side, entry: t.entry, stop: t.stop, target: t.target, rewardR: rewardOf(t), source: "manual", status: "open", setup: t.name || "", reviewId: t.id, entryNote: "" };
        const r = await fetch("/api/journal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText);
        const d = await api("POST", "/api/reviews/trades/update", { id: t.id, changes: { journalId: j.entry.id } });
        replace(d.trade); paintDetail(); hint("Logged in the Journal.");
      } catch (err) { b.disabled = false; hint("Not logged: " + err.message); }
      return;
    }
    if (b.id === "reviewDelete") return askDelete();
    if (b.id === "reviewUntake") { // out of Reviews, the system's trade stays in Forward or Backtest
      const f = systemOf(t); if (!f) return;
      api("POST", "/api/backtest/trades/untake", { id: f.id }).then((d) => {
        const i = (RV.backtestTrades || []).findIndex((x) => x.id === f.id); if (i >= 0) RV.backtestTrades[i] = d.trade;
        RV.trades = (RV.trades || []).map((x) => (x.id === t.id ? Object.assign({}, x, { deletedAt: Date.now() }) : x));
        RV.cur = null; paintList(); paintDetail(); // nothing opens by itself
        hint("Removed from review. The trade stays in " + (f.source === "live" ? "Forward." : "Backtest."));
      }).catch((e) => hint("Not removed: " + e.message));
      return;
    }
    if (b.dataset.grade) return change({ grade: t.grade === b.dataset.grade ? null : b.dataset.grade }); // the chosen grade clicked again clears it
    if (b.dataset.tag) { const q = b.dataset.tag, has = (t.tags || []).includes(q); return change({ tags: has ? t.tags.filter((x) => x !== q) : (t.tags || []).concat([q]) }); }
    if (b.id === "reviewSend") return send();
    if (b.dataset.fold) return setFold(b.dataset.fold, !folds[b.dataset.fold]);
    if (b.id === "reviewStoryAsk") { if ((t.story || []).length && (!(await confirmDelete("Write what happened again?", "Claude writes it again from the talk and everything the system saw. The lines there now are replaced.", "Write it again", "Cancel")))) return; return askStory(t); }
    if (b.id === "reviewFill") return afterTalk(t);
    if (b.id === "reviewPropose") { if (t.proposal && (!(await confirmDelete("Ask Claude again?", "Claude proposes the verdict again. Its proposal there now is replaced. Your own answers stay.", "Ask again", "Cancel")))) return; return askVerdict(t); }
    if (b.id === "reviewRedo") { if (!(await confirmDelete("Redo the review with Claude?", "Claude writes a whole new review from the talk, the chart, every indicator and your other trades. About two minutes. Yours stays as it is until you take parts of it.", "Redo with Claude", "Cancel"))) return; return askRedo(t); }
    if (b.id === "reviewRedoDismiss") { if (!(await confirmDelete("Dismiss Claude's new review?", "It is gone for good. Your review stays as it is.", "Dismiss"))) return; try { replace((await api("POST", "/api/reviews/trades/redo/dismiss", { id: t.id })).trade); } catch (err) { hint(err.message); } const sc = $("reviewDetail").scrollTop; paintDetail(); $("reviewDetail").scrollTop = sc; return; }
    if (b.dataset.redoUse) {
      const parts = b.dataset.redoUse === "all" ? ["story", "verdict", "script"] : [b.dataset.redoUse];
      const WORD = { story: "what happened", verdict: "the verdict", script: "the script" };
      if (!(await confirmDelete("Use Claude's new review?", `It replaces ${parts.map((x) => WORD[x] || x).join(", ")} of your review. Yours is kept in the history first.`, "Use it", "Cancel"))) return;
      try { const got = (await api("POST", "/api/reviews/trades/redo/use", { id: t.id, parts })).trade; replace(got); RV.ground = (await api("GET", "/api/reviews/ground")).ground; hint("Claude's review is in. The one before is kept in the history."); } catch (err) { hint(err.message); }
      const sc = $("reviewDetail").scrollTop; paintDetail(); paintList(); $("reviewDetail").scrollTop = sc; return;
    }
    if (b.dataset.versionDel) { // a version leaves the history, asked first
      const n = Number(b.dataset.versionDel);
      if (!(await confirmDelete(`Delete version ${n}?`, "It leaves the history for good. The review as it stands now is not touched.", "Delete version"))) return;
      try { replace((await api("POST", "/api/reviews/trades/version/delete", { id: t.id, n })).trade); hint(`Version ${n} is deleted.`); } catch (err) { hint(err.message); return; }
      const sc = $("reviewDetail").scrollTop; paintDetail(); $("reviewDetail").scrollTop = sc; return;
    }
    if (b.dataset.version) return openVersion(t, Number(b.dataset.version));
    if (b.id === "reviewRestart" || b.id === "reviewClean") return startOver(t, "review");
    if (b.id === "reviewGo") { b.disabled = true; b.textContent = "Reading the trade"; await goTrade(t); return; }
    if (b.dataset.discuss) { // a line of what happened the trader sees otherwise: the talk opens with it quoted
      const x = (t.story || [])[Number(b.dataset.discuss)]; if (!x) return;
      openTalk(); const box = $("reviewAsk"); if (!box) return;
      box.value = `About ${String(x.clock).slice(-5)} ("${x.text}"): `; compose[t.id] = box.value; fit(box); box.focus(); box.setSelectionRange(box.value.length, box.value.length);
      return;
    }
    if (b.hasAttribute("data-lesson-draw")) { if (drawLesson(t)) { b.disabled = true; b.textContent = "Drawn on the chart"; } else hint("The chart is not ready yet. Try again in a moment."); return; }
    if (b.id === "reviewGradeUse") { const pr = t.proposal || {}; return change({ grade: pr.grade, gradeWhy: (t.gradeWhy || "").trim() || pr.why || "" }); }
    if (b.id === "reviewTalkOpen" || b.dataset.go === "talk") return openTalk();
    if (b.id === "reviewTalkClose") return closeTalk();
    if (b.id === "reviewTalkRestart") { const t2 = current(); if (t2) return startOver(t2, "talk"); }
    if (b.id === "reviewRetry") return send(null);
    if (b.id === "reviewFinish") return send(FINISH);
    if (b.id === "reviewWrap") { // the trader's word ends the talk
      const c = lastClaude(t); if (!c) return;
      if (await change({ dialog: (t.dialog || []).map((m) => (m === c ? { ...m, wrapped: true } : m)) })) { closeTalk(); afterTalk(byId(t.id)); } // the fill starts at once
      return;
    }
    if (b.dataset.go) return goTo(b.dataset.go);
    if (b.id === "reviewToScript") { closeTalk(); return goTo("script"); }
    if (b.dataset.openTrade) return select(b.dataset.openTrade);
    if (b.dataset.settledAdd) { const x = openSettled(t)[Number(b.dataset.settledAdd)]; if (x) await addLine(t, x); return; }
    if (b.id === "reviewSettledAll") { for (const x of openSettled(t)) await addLine(current(), x); return; }
    if (b.id === "reviewSettledHide") return change({ settledHidden: true });
    // the setup's script
    if (b.dataset.ruleEdit) { RV.ruleEdit = b.dataset.ruleEdit; return paintScript(t, "reviewRuleEdit"); }
    if (b.dataset.ruleMust) { const g = RV.ground.find((x) => x.id === b.dataset.ruleMust); if (g) groundCall("POST", "/api/reviews/ground/update", { id: g.id, changes: { must: !g.must } }); return; }
    if (b.dataset.ruleMove) { const [id, dir] = b.dataset.ruleMove.split(":"); groundCall("POST", "/api/reviews/ground/update", { id, changes: { move: Number(dir) } }); return; }
    if (b.dataset.ruleDel) { const g = RV.ground.find((x) => x.id === b.dataset.ruleDel); if (!(await confirmDelete("Remove this line from the script?", g ? `"${g.text}"` : "The line leaves the script.", "Remove line"))) return; groundCall("DELETE", `/api/reviews/ground?id=${encodeURIComponent(b.dataset.ruleDel)}`); return; }
    if (b.id === "reviewDraft") return askDraft(t);
    if (b.id === "reviewDraftDrop") { if (!(await confirmDelete("Dismiss Claude's draft?", "The lines you did not take are gone. The script stays as it is.", "Dismiss draft"))) return; delete drafts[t.id]; return paintScript(t); }
    if (b.dataset.draftAdd) { const x = draftLines(drafts[t.id])[Number(b.dataset.draftAdd)]; if (x) await addLine(t, x); return doneDraft(t); }
    if (b.id === "reviewDraftAll") { for (const x of draftLines(drafts[t.id])) if (!RV.ground.some((g) => same(g.setup, t.name) && same(g.text, x.text))) await addLine(t, x); return doneDraft(t); }
    if (b.id === "reviewDraftAnswer") { openTalk(); const box = $("reviewAsk"), d = drafts[t.id]; if (box && d && d.ask) { box.value = `You asked: ${d.ask}\n`; compose[t.id] = box.value; fit(box); box.scrollIntoView({ block: "center" }); box.focus(); } return; }
    if (b.id === "reviewCheck") { hint("Claude is checking this trade against the script. About a minute."); await send("Check this trade against the script, step by step, with the time of each step. Then say which step is weakest on this trade.", true); if (current() === byId(t.id)) hint("Checked: each step says how it held on this trade."); return; }
    if (b.id === "reviewStart") return send("Tell me the story of this trade as you see it on the chart, then ask me what you need to know.");
    if (b.dataset.moment) { // a moment of the story: the replay goes there
      const at = Number(b.dataset.moment);
      if (ChartView.gotoMoment(at)) { nowAt[t.id] = at; paintMoments(t); hint(`The replay is at ${hhmm.format(new Date(at))}.`); }
      return;
    }
    if (b.dataset.lessonDel) {
      const d = lessonsOfTrade(t).find((x) => x.id === b.dataset.lessonDel); if (!d) return;
      const p = { side: d.tool === "long" ? 1 : -1, entry: d.points[0].p, stop: d.points[1].p, target: d.points[2].p };
      if (await confirmDelete("Delete this lesson?", `The position you drew: ${lessonText(p)}.`, "Delete lesson")) ChartView.dropLesson(d.id);
      return;
    }
    if (b.dataset.phrase) return askPhrase(b.dataset.phrase);
    if (b.dataset.drop) { delete phrasing[b.dataset.drop]; return paintPhrase(b.dataset.drop); }
    if (b.dataset.use) { const box = b.dataset.use, p = phrasing[box]; if (!p || !p.text) return; $(box).value = p.text; compose[t.id] = p.text; delete phrasing[box]; paintPhrase(box); fit($(box)); return; }
    if (b.dataset.msgEdit) { const m = t.dialog.find((x) => x.id === b.dataset.msgEdit); RV.editing = { id: m.id, text: m.text }; paintDetail(); const box = $("reviewEditBox"); if (box) { box.focus(); fit(box); } return; }
    if (b.dataset.msgCancel !== undefined) { RV.editing = null; return paintDetail(); }
    if (b.dataset.msgSave) {
      const text = (RV.editing && RV.editing.text || "").trim(); if (!text) { hint("A message cannot be empty; delete it instead."); return; }
      const dialog = t.dialog.map((m) => (m.id === b.dataset.msgSave ? Object.assign({}, m, { text, edited: true }) : m)); RV.editing = null;
      return saveDialog(dialog, "Saved. Claude reads the conversation as it is now.");
    }
    if (b.dataset.msgDel) {
      const i = t.dialog.findIndex((m) => m.id === b.dataset.msgDel); if (i < 0) return;
      if (!(await confirmDelete("Delete this message?", `${t.dialog[i].from === "claude" ? "Claude's" : "Your"} message leaves the talk. Claude reads the talk without it from now on.`, "Delete message"))) return;
      RV.undoMsg = { trade: t.id, at: i, m: t.dialog[i] };
      await saveDialog(t.dialog.filter((_, k) => k !== i));
      const h = hintBox(); if (h) h.innerHTML = 'Message deleted. <button type="button" class="review-link" id="reviewUndoMsg">Undo</button>';
    }
  });
  function undoDelete() {
    const t = RV.undoMsg && byId(RV.undoMsg.trade); if (!t || RV.cur !== t.id) return;
    const dialog = t.dialog.slice(); dialog.splice(RV.undoMsg.at, 0, RV.undoMsg.m); RV.undoMsg = null;
    saveDialog(dialog, "Brought back.");
  }
  $("reviewTalk").addEventListener("click", (e) => { if (e.target.closest("#reviewUndoMsg")) undoDelete(); });
  $("reviewTalkBack").addEventListener("click", () => closeTalk());
  // ---- the width of the trade's page (the trader, 2026-10-06: "sidebar shall be adjustable in width where i can drag but chart
  // should have a min width"): a grip on the line between the page and the chart, by the mouse or the arrow keys, kept in
  // this browser. The chart always keeps PANEL.chart; a double click puts the width back.
  const PANEL = { min: 340, std: 400, chart: 720, list: 280 }; // chart: the room the chart keeps (its replay bar and the Nexus table fit in it)
  RV.panelW = Number(stored("nexusLabPanel", PANEL.std)) || PANEL.std;
  function setPanel(w, keep) {
    const review = document.querySelector(".review"), grip = $("reviewResize"); if (!review) return;
    const room = review.clientWidth - (RV.listHidden ? 0 : PANEL.list) - PANEL.chart, most = Math.max(PANEL.min, room);
    const shown = Math.round(Math.min(most, Math.max(PANEL.min, w)));
    review.style.setProperty("--review-panel", `${shown}px`);
    if (grip) { grip.setAttribute("aria-valuenow", String(shown)); grip.setAttribute("aria-valuemax", String(most)); }
    if (keep) { RV.panelW = shown; store("nexusLabPanel", shown); }
  }
  (function () {
    const grip = $("reviewResize"); if (!grip) return;
    let from = null;
    grip.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; e.preventDefault(); from = { x: e.clientX, w: $("reviewDetail").parentElement.getBoundingClientRect().width }; grip.setPointerCapture(e.pointerId); grip.classList.add("on"); document.body.classList.add("review-resizing"); });
    grip.addEventListener("pointermove", (e) => { if (from) setPanel(from.w + e.clientX - from.x, true); });
    const end = () => { if (!from) return; from = null; grip.classList.remove("on"); document.body.classList.remove("review-resizing"); };
    grip.addEventListener("pointerup", end); grip.addEventListener("pointercancel", end);
    grip.addEventListener("dblclick", () => setPanel(PANEL.std, true));
    grip.addEventListener("keydown", (e) => { const d = e.key === "ArrowRight" ? 16 : e.key === "ArrowLeft" ? -16 : 0; if (!d) return; e.preventDefault(); setPanel($("reviewDetail").parentElement.getBoundingClientRect().width + d, true); });
    window.addEventListener("resize", () => setPanel(RV.panelW)); // a smaller window: the page gives way, the trader's width is kept for when there is room again
  })();
  applyList();
  $("reviewBar").addEventListener("click", (e) => {
    if (!e.target.closest("#reviewListToggle")) return;
    RV.listHidden = !RV.listHidden; store("nexusLabList", !RV.listHidden); applyList(); paintBar();
    const b = $("reviewListToggle"); if (b) b.focus();
  });
  $("reviewBar").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled) return;
    if (b.id === "reviewPrev") step(-1);
    else if (b.id === "reviewNext") step(1);
    else if (b.id === "reviewSubmit") change({ submitted: true });
    else if (b.id === "reviewUndoMsg") undoDelete();
  });
  window.addEventListener("resize", fitAll);
  Object.assign(RV, { openNew, startNew, source, setSource, setPanel });
})(ReviewsParts);
