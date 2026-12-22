// The lab's panel on the Chart page (LAB.md, cockpit/lab): a quick page for one question of the lab, on the Cockpit's
// own chart, its indicators and its replay. It opens only with ?lab=<sheet> in the address, for example
// /chart/SOL/5m?at=2022-01-03T01:00Z&from=2022-01-02T23:00Z&cut=2022-01-03T22:59Z&lab=3.1-examples&n=21. The replay
// opens at the Asia open and moves forward and back inside the example's Berlin day only. The panel says what the example is (a clear case, a near miss, a hard
// case, in the plan's order) and what the map read. The panel asks the sheet's question, saves the trader's yes or no with his why (/api/lab/answers),
// and opens the next example. Without ?lab nothing here runs, and the chart is as it always is.
// A blind batch (LAB.md Step 5, a sheet named 5.1-batch1-<setup>) asks for his trade instead: he plays the day as live,
// draws it with the Long or Short tool, or says no trade, with his why. The answer keeps the replay's moment and the
// furthest moment he had played to, so the lab knows whether he said why before the result, and the day's drawings.
// The drawings of a lab chart stay with the lab, one set per day (chart-view.js reads NexusLab.memory): never in the coin's.
(function (root) {
  "use strict";
  const q = new URLSearchParams(location.search), SHEET = q.get("lab");
  if (!SHEET || !/^\/chart\//.test(location.pathname)) return;
  const N = Number(q.get("n")) || 1, BATCH = /^5\.1-batch/.test(SHEET);
  // a day of the playground's anonymous deck (cockpit/lab/PLAYGROUND.md, part 4): its market is DECK, its candles come
  // from the deck's route, and its panel is the playground's (lab-playground.js). Here: its drawings and Start over only
  const DECK = /^pg-deck-(early|london|late)$/.test(SHEET);
  let readyOf; const ready = new Promise((r) => { readyOf = r; });
  // what the page keeps for a day: under the sheet, the day's number and the day itself (its market and the start of its
  // window), so a sheet dealt again under the same name never hands one day's drawings or played moment to another
  // (2026-12-18: batch 1 dealt again, its day 3 showed the old day 3's "played to 25 Sep 2018"). A value kept before under
  // the sheet and number alone is taken over only when it lies inside this day's window.
  const DAY_TAG = `${decodeURIComponent((location.pathname.split("/")[2] || ""))}@${q.get("from") || q.get("at") || ""}`;
  const WIN = (() => { const a = Date.parse(q.get("from") || q.get("at") || ""), b = Date.parse(q.get("cut") || ""); return Number.isFinite(a) && Number.isFinite(b) ? [a, b + 60000] : null; })();
  const inDay = (t) => WIN != null && Number.isFinite(t) && t >= WIN[0] && t <= WIN[1];
  const fitsDay = (k, v) => k === "seen" ? inDay(v) : k === "drawings" ? Array.isArray(v) && v.every((d) => (d.points || []).every((p) => inDay(p.t))) : false;
  const kept = (k, v) => {
    const key = `nexusLab:${SHEET}:${N}:${DAY_TAG}:${k}`;
    try {
      if (v !== undefined) { localStorage.setItem(key, JSON.stringify(v)); return null; }
      const now = localStorage.getItem(key);
      if (now != null) return JSON.parse(now);
      const old = JSON.parse(localStorage.getItem(`nexusLab:${SHEET}:${N}:${k}`) || "null");
      return old != null && fitsDay(k, old) ? old : null;
    } catch (e) { /* storage blocked */ }
    return null;
  };
  const shelf = DrawTools.shelf(() => kept("drawings"), (l) => kept("drawings", l)); // each change by its id (draw-tools.js)
  let drawings = shelf.load();
  root.NexusLab = { sheet: SHEET, batch: BATCH, deck: DECK, ready, memory: { load: () => drawings, onChange: (l) => { drawings = l; shelf.onChange(l); if (BATCH) paintTrade(); } } };
  const $ = (id) => document.getElementById(id), MIN = 60000;
  const text = (s) => (typeof plainText === "function" ? plainText(s) : s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
  const day = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Berlin" });
  const KIND = { clear: "Clear case", "near miss": "Near miss", hard: "Hard case" };
  const kindOf = (e) => `${KIND[e.kind] || e.kind}${e.kindN ? ` ${e.kindN} of ${e.kindOf}` : ""}`;
  const EMPTY = { none: { icon: "chart", title: "This sheet is not made yet", text: "The lab makes it first. Reload this page once it says so." } };

  // the replay opens at the Asia open and moves freely inside the example's Berlin day, 00:00 to 23:59, forward and back
  // (2026-12-13, the trader: "block the replay not to go longer than the day itself, so start and end of it")
  // A blind batch day plays on past 23:59 for up to a week, the day's end a line on the chart (2026-12-14, the trader: "a
  // trade can take longer than the same day it was opened ... it's okay to play around to see more than that day"). What the
  // plan reads stays the day: the answer is saved as before, and the furthest moment he played is kept with it.
  const PAST = 7 * 24 * 60 * MIN;
  const addressOf = (e) => Number.isFinite(e.dayStart) && Number.isFinite(e.dayEnd)
    ? `/chart/${e.coin || "DECK"}/5m?at=${iso(Number.isFinite(e.asiaFrom) ? e.asiaFrom : e.dayStart)}&from=${iso(e.dayStart)}&cut=${iso(e.dayEnd - MIN + (BATCH ? PAST : 0))}${BATCH ? `&end=${iso(e.dayEnd - MIN)}` : ""}&lab=${encodeURIComponent(SHEET)}&n=${e.n}`
    : `/chart/${e.coin}/5m?at=${iso(e.cut - MIN)}&cut=${iso(e.cut - MIN)}&lab=${encodeURIComponent(SHEET)}&n=${e.n}`;
  let sheet = null, answers = {}, drafts = {}, cur = null, pick = null, seen = kept("seen") || 0;
  const hm = (ms) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Berlin" }).format(new Date(ms));
  const moment = () => { const c = typeof ChartView !== "undefined" && ChartView.chart; const st = c && c.replay.state(); return st && st.on && Number.isFinite(st.moment) ? st.moment : null; };
  // the trade he drew: the last Long or Short position of the day's drawings
  // which: "last" (his Save), or "first", a draft's choice when he drew a second position after the result
  const drawn = (which = "last") => { const all = drawings.filter((x) => x.tool === "long" || x.tool === "short"), d = which === "first" ? all[0] : all[all.length - 1]; return d ? { side: d.tool, entry: d.points[0].p, stop: d.points[1].p, target: d.points[2].p, time: d.points[0].t } : null; };
  const fmt = (p) => (Number.isFinite(p) ? (cur && cur.tick > 0 ? p.toFixed(Math.max(0, Math.min(10, Math.round(-Math.log10(cur.tick))))) : String(+p.toPrecision(6))) : "");
  const tradeLine = (t) => `${t.side === "long" ? "Long" : "Short"} at ${fmt(t.entry)}, stop ${fmt(t.stop)}, target ${fmt(t.target)}, ${(Math.abs(t.target - t.entry) / Math.abs(t.entry - t.stop)).toFixed(1)}R, from ${hm(t.time)}.`;
  function paintTrade() {
    const el = $("labTrade"); if (!el) return;
    const t = drawn();
    el.textContent = text(pick !== "trade" ? "" : t ? tradeLine(t) : "Draw it on the chart with the Long or the Short tool first.");
    const b = $("labSave"); if (b) b.disabled = !pick || (pick === "trade" && !t);
    autoSave();
  }
  // a draft Claude marked to be saved (the trader's word of 18 December 2026: "fill in, click trade, save my answer"): saved
  // once, as his Save would, with the day's own drawing, as soon as the day is open with its trade drawn. Never over an
  // answer already saved, never without the drawing a trade needs
  let autoDone = false;
  function autoSave() {
    if (!BATCH || autoDone || !cur || answers[cur.id]) return;
    const d = drafts[cur.id];
    if (!d || !d.save || !d.why || !(d.answer === "trade" || d.answer === "no trade")) return;
    if (d.answer === "trade" && !drawn(d.position)) return;
    const box = $("labWhy"); if (!box || !$("labSave")) return;
    autoDone = true; pick = d.answer; box.value = d.why;
    save({ position: d.position === "first" ? "first" : "last" });
  }
  // drafts written while the day is open reach it within seconds: the box takes a new draft only while it is empty or
  // still holds the draft before, so nothing he typed is replaced
  async function pollDrafts() {
    if (!BATCH || !cur || answers[cur.id]) return;
    try {
      const r = await fetch(`/api/lab/sheet?name=${encodeURIComponent(`${SHEET}-drafts`)}`);
      const next = r.ok ? (await r.json()).drafts || {} : {}, was = drafts[cur.id], now = next[cur.id];
      drafts = next;
      if (!now || (was && was.why === now.why && was.answer === now.answer && was.save === now.save)) return;
      const box = $("labWhy");
      if (box && box.value && (!was || box.value !== was.why)) return;
      if (now.answer === "trade" || now.answer === "no trade") pick = now.answer;
      paintBatch();
    } catch (e) { /* the next round tries again */ }
  }
  function paintPlayed() {
    const m = moment(); if (m != null && m > seen) { seen = m; kept("seen", seen); }
    // past the day's end the date is said too (a moment of the next days reads as their own)
    const past = cur && Number.isFinite(cur.dayEnd) && seen >= cur.dayEnd, day = (ms) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Berlin" }).format(new Date(ms));
    const el = $("labPlayed"); if (el && seen) el.textContent = text(past ? `Played past the day, to ${day(seen)} ${hm(seen)}.` : `Played to ${hm(seen)}.`);
  }

  const nextOf = () => sheet.examples.find((e) => e.n > cur.n && !answers[e.id]) || sheet.examples.find((e) => e.id !== cur.id && !answers[e.id]);
  function paintBatch() {
    const box = $("cvPanelLab"), list = sheet.examples, done = list.filter((e) => answers[e.id]).length, a = answers[cur.id], draft = drafts[cur.id] && drafts[cur.id].why ? drafts[cur.id] : null;
    const said = a ? `Saved at ${hm(a.moment || a.at)}: ${a.answer === "trade" && a.trade ? tradeLine(a.trade) : "no trade."} Play on to 23:59, the dashed line, to see how it went, and past it if the trade runs longer.` : "";
    box.innerHTML = `
      <div class="cv-panel-head"><h3 id="labTitle" tabindex="-1">Your trade on this day</h3><span class="k">${cur.n} of ${list.length}</span></div>
      <p class="lab-kind"><span class="pill">${esc(text(`${cur.setupName} day`))}</span></p>
      <p class="lab-facts">${esc(text(`${cur.coin}, ${day(cur.date)}.`))}</p>
      <p class="lab-facts lab-replay">${esc(text(`The replay opens at the Asia open, ${cur.asiaFromBerlin}, and the day ends at 23:59, Berlin time, the dashed line. Play it as live, and draw your levels as you go. Say why before you play on to the result. Past 23:59 it plays on for up to a week, for a trade that runs longer.`))}</p>
      <p class="lab-facts" id="labPlayed" role="status"></p>
      <div class="lab-answer" role="group" aria-label="Your answer">${[["trade", "Trade", "i-check"], ["no trade", "No trade", "i-x"]].map(([v, w, ic]) => `<button type="button" class="btn${pick === v ? " primary" : ""}" data-lab-answer="${v}" aria-pressed="${pick === v}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#${ic}"/></svg>${w}</button>`).join("")}</div>
      <p class="lab-facts lab-trade" id="labTrade"></p>
      <label class="lab-why-label" for="labWhy">Why, in your words: the confirmation, the stop and the target</label>
      <textarea id="labWhy" rows="4" spellcheck="true">${esc(a ? a.why : draft ? draft.why : "")}</textarea>
      ${!a && draft ? `<p class="lab-facts" id="labDraft">${esc(text("Written by Claude from what you told it. Read it, change anything, then save."))}</p>` : ""}
      <div class="lab-bar"><button type="button" class="btn primary" id="labSave" disabled><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-check"/></svg>${a ? "Save again" : "Save my answer"}</button>${a && nextOf() ? `<a class="btn" id="labNext" href="${esc(addressOf(nextOf()))}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-play"/></svg>Open the next day</a>` : ""}</div>
      <p class="lab-said" id="labSaid" role="status">${esc(text(said))}</p>
      <h3 class="lab-list-title">The days, ${done} of ${list.length} answered</h3>
      <ol class="lab-list">${list.map((e) => { const x = answers[e.id]; return `<li${e.id === cur.id ? ' aria-current="true"' : ""}><a href="${esc(addressOf(e))}">${esc(text(`${e.n}. ${e.coin}, ${day(e.date)}`))}</a><span class="k">${x ? esc(x.answer) : "not yet"}</span></li>`; }).join("")}</ol>`;
    paintTrade(); paintPlayed();
  }

  function paint() {
    const box = $("cvPanelLab"); if (!box) return;
    if (!sheet) { box.innerHTML = typeof emptyState === "function" ? emptyState(EMPTY.none) : esc(EMPTY.none.title); return; }
    if (BATCH) return paintBatch();
    const list = sheet.examples, done = list.filter((e) => answers[e.id]).length, a = answers[cur.id];
    const said = a ? `Saved: ${a.answer}.` : "";
    box.innerHTML = `
      <div class="cv-panel-head"><h3 id="labTitle" tabindex="-1">${esc(text(`Is this ${/^[AEIOU]/.test(cur.setupName) ? "an" : "a"} ${cur.setupName}?`))}</h3><span class="k">${cur.n} of ${list.length}</span></div>
      <p class="lab-kind"><span class="pill">${esc(text(kindOf(cur)))}</span></p>
      <p class="lab-facts">${esc(text(`${cur.coin}, ${day(cur.date)}.`))}</p>
      ${cur.reading ? `<p class="lab-reading">${esc(text(cur.reading))}</p>` : ""}
      <p class="lab-facts lab-replay">${esc(text(cur.asiaFromBerlin ? `The replay opens at the Asia open, ${cur.asiaFromBerlin}, and moves forward and back inside the day, 00:00 to 23:59, Berlin time.` : `The chart stops at ${cur.cutBerlin}, Berlin time.`))}</p>
      <div class="lab-answer" role="group" aria-label="Your answer">${[["yes", "Yes", "i-check"], ["no", "No", "i-x"]].map(([v, w, ic]) => `<button type="button" class="btn${pick === v ? " primary" : ""}" data-lab-answer="${v}" aria-pressed="${pick === v}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#${ic}"/></svg>${w}</button>`).join("")}</div>
      <label class="lab-why-label" for="labWhy">Why, in your words</label>
      <textarea id="labWhy" rows="4" spellcheck="true">${esc(a ? a.why : "")}</textarea>
      <div class="lab-bar"><button type="button" class="btn primary" id="labSave" ${pick ? "" : "disabled"}><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-check"/></svg>Save and open the next</button></div>
      <p class="lab-said" id="labSaid" role="status">${esc(text(said))}</p>
      <h3 class="lab-list-title">The examples, ${done} of ${list.length} answered</h3>
      <ol class="lab-list">${list.map((e) => { const x = answers[e.id]; return `<li${e.id === cur.id ? ' aria-current="true"' : ""}><a href="${esc(addressOf(e))}">${esc(text(`${e.n}. ${e.setupName}, ${kindOf(e)}, ${e.coin}`))}</a><span class="k">${x ? esc(x.answer) : "not yet"}</span></li>`; }).join("")}</ol>`;
  }

  // auto: a draft Claude saved, told after he played the day: its moment is how far he had played, never where a reload
  // put the replay back (2026-12-18, day 4 saved with the Asia open as its moment), and its trade the position it names
  async function save(auto = null) {
    const why = $("labWhy").value, btn = $("labSave");
    btn.disabled = true;
    paintPlayed();
    const m = moment(), body0 = { sheet: SHEET, id: cur.id, answer: pick, why };
    if (BATCH) Object.assign(body0, { moment: auto ? seen || m || undefined : m != null ? m : seen || undefined, seen: seen || undefined, trade: pick === "trade" ? drawn(auto ? auto.position : "last") : undefined, drawings });
    try {
      const r = await fetch("/api/lab/answers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body0) });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || "The answer was not saved.");
      answers = body.answers;
      const next = sheet.examples.find((e) => e.n > cur.n && !answers[e.id]) || sheet.examples.find((e) => !answers[e.id]);
      if (BATCH) { paint(); return; } // he plays on to 23:59 to see how it went, then opens the next from the list
      if (next) location.assign(addressOf(next));
      else { paint(); $("labSaid").textContent = text("Every example is answered. Thank you."); }
    } catch (err) {
      btn.disabled = false;
      $("labSaid").textContent = text(err.message || "The answer was not saved. Try again.");
    }
  }

  // the lab's side panel takes the width he drags it to, kept apart from the watchlist's width on the plain chart
  // (2026-12-16, the trader: "sidebar should be adjustable in width"). From 768 px wide only: below, the panel sits under
  // the chart at the page's width
  const SIDE = { key: "nexusLabSide", min: 280, std: 340, max: 720 };
  function sideGrip() {
    const side = $("cvSide"), tab = $("chartTab"); if (!side || !tab || $("labGrip")) return;
    const clamp = (w) => Math.round(Math.min(SIDE.max, Math.max(SIDE.min, w)));
    let w = clamp(Number(localStorage.getItem(SIDE.key)) || SIDE.std);
    const grip = document.createElement("div");
    Object.assign(grip, { className: "wl-grip lab-grip", id: "labGrip", tabIndex: 0, title: "Drag to resize, double click to reset" });
    for (const [k, v] of Object.entries({ role: "separator", "aria-orientation": "vertical", "aria-label": "Panel width", "aria-valuemin": SIDE.min, "aria-valuemax": SIDE.max })) grip.setAttribute(k, String(v));
    const set = (x, save) => { w = clamp(x); tab.style.setProperty("--lab-w", `${w}px`); grip.setAttribute("aria-valuenow", String(w)); if (save) try { localStorage.setItem(SIDE.key, String(w)); } catch (e) { /* storage blocked: kept for this visit */ } };
    set(w, false);
    let from = null;
    grip.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; e.preventDefault(); from = { x: e.clientX, w }; grip.setPointerCapture(e.pointerId); document.body.classList.add("review-resizing"); });
    grip.addEventListener("pointermove", (e) => { if (from) set(from.w - (e.clientX - from.x), false); }); // on the right: dragging left widens it
    const end = () => { if (!from) return; from = null; document.body.classList.remove("review-resizing"); set(w, true); window.dispatchEvent(new Event("resize")); };
    grip.addEventListener("pointerup", end); grip.addEventListener("pointercancel", end);
    grip.addEventListener("dblclick", () => { set(SIDE.std, true); window.dispatchEvent(new Event("resize")); });
    grip.addEventListener("keydown", (e) => { const d = e.key === "ArrowLeft" ? 16 : e.key === "ArrowRight" ? -16 : 0; if (d) { e.preventDefault(); set(w + d, true); window.dispatchEvent(new Event("resize")); } });
    side.prepend(grip);
  }

  async function start() {
    sideGrip();
    if (DECK) { // the playground paints the deck's panel: here only the day, its Start over and what the playground reads
      let deckSheet = null, deckAnswers = {};
      try { const s = await fetch(`/api/lab/sheet?name=${encodeURIComponent(SHEET)}`); deckSheet = s.ok ? await s.json() : null; } catch (e) { deckSheet = null; }
      const day = deckSheet ? deckSheet.examples.find((e) => e.n === N) || null : null;
      if (day && typeof ChartView !== "undefined" && ChartView.setReplayOrigin) ChartView.setReplayOrigin(day.asiaFrom);
      readyOf({ sheet: deckSheet, cur: day, answers: deckAnswers, addressOf });
      return;
    }
    const box = document.createElement("div");
    box.className = "cv-panel lab-panel"; box.id = "cvPanelLab"; box.setAttribute("role", "region"); box.setAttribute("aria-labelledby", "labTitle");
    const side = $("cvSide"); if (!side) return;
    side.appendChild(box);
    try {
      const [s, a] = await Promise.all([fetch(`/api/lab/sheet?name=${encodeURIComponent(SHEET)}`), fetch(`/api/lab/answers?sheet=${encodeURIComponent(SHEET)}`)]);
      sheet = s.ok ? await s.json() : null;
      answers = a.ok ? (await a.json()).answers : {};
    } catch (e) { sheet = null; }
    // a batch day's why, written by Claude from what he said in the session (2026-12-18, the trader: "from now on I'll be
    // talking to you here, and you fill the description"): a sheet of drafts beside the batch, put in an empty box only.
    // He reads it, changes it and saves it himself: nothing is saved for him
    if (BATCH && sheet) { try { const d = await fetch(`/api/lab/sheet?name=${encodeURIComponent(`${SHEET}-drafts`)}`); drafts = d.ok ? (await d.json()).drafts || {} : {}; } catch (e) { drafts = {}; } }
    if (sheet) {
      const n = Number(q.get("n")) || 1;
      cur = sheet.examples.find((e) => e.n === n) || sheet.examples[0];
      pick = answers[cur.id] ? answers[cur.id].answer : null;
      if (!pick && BATCH && drafts[cur.id] && (drafts[cur.id].answer === "trade" || drafts[cur.id].answer === "no trade")) pick = drafts[cur.id].answer;
      // a batch day opened at its address of before (cut at 23:59, no day's end): opened again at its address of now, on the
      // same timeframe and moment, so it plays past 23:59 (2026-12-14, the trader: "i still can't go beyond 23:59"). The
      // day's drawings and how far he played are kept in the browser under the sheet and the day, so nothing is lost
      if (BATCH && !q.get("end") && Number.isFinite(cur.dayEnd)) {
        const u = new URL(addressOf(cur), location.origin), tf = (/^\/chart\/[^/]+\/([^/?]+)/.exec(location.pathname) || [])[1];
        if (tf) u.pathname = u.pathname.replace(/\/[^/]+$/, `/${tf}`);
        if (q.get("at")) u.searchParams.set("at", q.get("at"));
        location.replace(u.pathname + "?" + u.searchParams.toString().replace(/%3A/g, ":"));
        return;
      }
    }
    paint();
    if (BATCH && sheet) setInterval(pollDrafts, 4000);
    readyOf({ sheet, cur, answers, addressOf, get answersNow() { return answers; } });
    box.addEventListener("click", (e) => {
      // an example of the list opens as a page of its own: the desk changes a page in place for its links (main.js), and the
      // chart's day and the panel would stay on the example before (2026-12-13, the trader: "the examples i submitted don't show")
      const link = e.target.closest(".lab-list a[href], #labNext");
      if (link && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); location.assign(link.href); return; }
      const b = e.target.closest("[data-lab-answer]");
      if (b) { pick = b.dataset.labAnswer; box.querySelectorAll("[data-lab-answer]").forEach((x) => { x.setAttribute("aria-pressed", String(x === b)); x.classList.toggle("primary", x === b); }); $("labSave").disabled = false; if (BATCH) paintTrade(); return; }
      if (e.target.closest("#labSave")) save();
    });
    // Start over goes to the day's Asia open, whatever moment the address opened at (a reload keeps the moment he was at)
    if (cur && typeof ChartView !== "undefined" && ChartView.setReplayOrigin) ChartView.setReplayOrigin(Number.isFinite(cur.asiaFrom) ? cur.asiaFrom : Number.isFinite(cur.dayStart) ? cur.dayStart : null);
    if (root.ChartDesk) ChartDesk.showPanel("lab");
    if (BATCH) { root.NexusLab.onReplay = paintPlayed; paintPlayed(); } // how far he has played: every step of the replay, the furthest kept for the day
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(window);
