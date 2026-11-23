// A day of a simulation (docs/simulator-design.md, A day), in the Reviews page's frame: the day in the panel, the Chart page's own
// chart in the chart column (ChartView.openDay: blind, its toolbar, its drawing tools and its replay bar, whose moments menu
// holds his sessions). The replay is free both ways: forward past the day's moment moves the day on the server first, so no
// candle after that moment ever reaches the page.
// A long or a short he draws is his position, placed in one click. Claude opens a talk on each position, and the day has
// its own talk once he has drawn something. The panel's pieces are the Reviews page's (review-top,
// review-sec, review-nopos, review-conv, review-msg, review-compose).
(function (root) {
  const $ = (id) => document.getElementById(id);
  const plain = (s) => (root.NexusText ? NexusText.plainText(s) : s == null ? "" : String(s));
  const esc = (s) => plain(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const API = () => root.SimulatorApi;
  const T = {
    offline: { icon: "sim", title: "The day could not be read", text: "Check that the Cockpit is running, then reload.", action: null },
    drawIt: "Draw a long or a short on the chart where you enter. It becomes your position.",
    back: (t) => `You are looking back at ${t}. Your position enters at the day's latest candle.`,
    answering: "Claude is reading the chart and your drawings.",
    stopped: "Stopped. Your words are kept, Claude's answer was not.",
  };
  const fmt = (v) => (v == null ? "" : String(Math.round(v * 1e4) / 1e4));
  const fmtR = (v) => { const x = Math.round(v * 10) / 10; return `${x > 0 ? "+" : ""}${(x === 0 ? 0 : x).toFixed(1)}R`; };
  const clock = (ms) => (root.NexusKillzones ? NexusKillzones.berlinTime(ms) : "");
  const weekday = (ms) => new Date(ms).toLocaleString("en-GB", { timeZone: "Europe/Berlin", weekday: "short" });
  const near = (a, b) => Math.abs(a - b) <= Math.abs(b) * 1e-9 + 1e-12;
  const IC = { chev: '<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-down"/></svg>' };
  const TF_OF = { scalp: "5m", day: "15m", swing: "1h" }; // the chart a day opens on, by how he trades
  const SESS_OF = { london: "London", after_london: "Out1", ny_am: "NYAM", ny_midday: "Out2", ny_pm: "NYPM" }; // his sessions, as the clock names them
  const MIN = 60000;
  const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;

  let course = null, round = null, on = {}, token = 0, shown = false, mounted = false;
  let replay = { moment: null, atEnd: true }, saveTimer = null, pending = null;
  const talks = new Map(); // a talk's key ("day" or a position's moment) -> { ctrl, call } while Claude answers
  const notes = {}, drafts = {}, folds = {}; // a talk's last refusal, his unsent words, the sections he folded
  const market = () => `round:${course.id}:${round.id}`;
  const over = () => round.moment >= round.end || (!!round.status && round.status !== "open"); // at its last minute, ended or set aside
  const openPos = () => (round.positions || []).find((p) => !p.result);
  const drawn = () => ((ChartView.day && ChartView.day.drawings) || round.drawings || []).filter((d) => (d.tool === "long" || d.tool === "short") && !d.locked).pop();
  // a drawing already placed is locked on the chart, and the day's positions say so after a reload too
  const placed = (d) => (round.positions || []).some((p) => p.side === d.tool && near(p.stop, d.points[1].p) && near(p.target, d.points[2].p));
  function session(ms) {
    const w = root.NexusKillzones ? NexusKillzones.day(ms).find((x) => !x.gap && x.start <= ms && ms < x.end) : null;
    return w ? w.name : "";
  }
  // the replay's moments menu: the day's sessions by name and hour, and its end (one past the day's moment moves the day)
  function moments() {
    if (!round) return [];
    const at = replay.moment || round.moment, start = round.start; // the day's first moment, as the server says it (00:00 Berlin, 07:00 on a simulation made before)
    const mine = new Set(((course.config.windows || {}).checkpoints || Object.keys(SESS_OF)).map((k) => SESS_OF[k]));
    const day = root.NexusKillzones ? NexusKillzones.day(round.end - MIN) : [];
    return day.filter((w) => mine.has(w.sess) && w.start > start && w.start < round.end).map((w) => ({ time: w.start, label: w.name, current: w.start <= at && at < w.end }))
      .concat([{ time: round.end, label: "The day's end" }]);
  }
  // the server's answer replaces the day only when it is not older than the one on screen (a move and a talk cross)
  function take(data) {
    if (!round || !data || data.id !== round.id || data.moment < round.moment || (data.positions || []).length < (round.positions || []).length) return false;
    round = { ...data, drawings: round.drawings };
    if (on.changed) on.changed(round);
    return true;
  }

  // ---- the chart: the Chart page's own, in the chart column
  function openChart() {
    ChartView.mount($("simChart")); mounted = true;
    ChartView.openDay({ market: market(), moment: round.moment, tf: TF_OF[(course.config.goal || {}).style] || "15m", drawings: round.drawings || [] }, {
      forward: forward,
      drawn: saveDrawings,
      moments,
      over: () => !round || over(),
      replay: (s) => { replay = { moment: s.moment, atEnd: !!s.atEnd }; paintWhen(); paintPos(); },
    });
  }
  async function forward(to) {
    if (!round || over() || on.readOnly) return null;
    const my = token, r = await API().move(course.id, round.id, Math.min(to, round.end), API().newKey());
    if (my !== token) return null;
    if (!r.ok) { if (root.toast) toast(r.problem.detail || r.problem.title, true); return null; }
    take(r.data); paintAll();
    if (over()) paintDone();
    return round.moment;
  }
  function saveDrawings(list) {
    if (!round || on.readOnly) return; // a day still loading, or read only: nothing is saved
    // a new drawing keeps the timeframe it was drawn on and the day's moment then: what the system reads it against
    const tf = ChartView.view && ChartView.view.tf;
    list = list.map((d) => (Number.isFinite(d.at) ? d : { ...d, at: round.moment, ...(tf ? { tf } : {}) }));
    round.drawings = list;
    pending = { cid: course.id, rid: round.id, list, my: token };
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => flush(false), 700);
    paintPos(); paintDay(); // a long or a short drawn waits in the panel, and the day's talk opens with the first drawing
  }
  async function flush(leaving) { // the last drawings sent now: at the pause, or at once when he leaves
    clearTimeout(saveTimer);
    const p = pending; pending = null;
    if (!p) return;
    const r = await API().drawings(p.cid, p.rid, p.list, API().newKey(), leaving);
    if (leaving || p.my !== token) return;
    if (!r.ok) { if (root.toast) toast(`Your drawings were not saved: ${r.problem.detail || r.problem.title}`, true); return; }
    if (!pending) take(r.data);
  }
  window.addEventListener("beforeunload", () => flush(true));
  window.addEventListener("pagehide", () => flush(true));

  // ---- the panel
  const sec = (part, title, inner) => `<h4 class="review-sec-h"><button type="button" class="review-fold" data-fold="${part}" aria-expanded="${!folds[part]}">${IC.chev}<span>${title}</span></button></h4><div class="review-body"${folds[part] ? " hidden" : ""}>${inner}</div>`;
  function talkHtml(key, lesson, ask) {
    const said = (lesson && lesson.said) || [], busyNow = talks.has(key) || late.has(key);
    const conv = said.map((x) => `<div class="review-msg ${x.by === "claude" ? "claude" : "trader"}"><span class="who">${x.by === "claude" ? "Claude" : "You"}</span><div class="txt">${esc(x.words)}</div></div>`).join("")
      + (busyNow ? `<div class="review-msg claude thinking"><span class="who">Claude</span><div class="txt">${T.answering}</div>${talks.has(key) ? `<button type="button" class="btn ghost sm review-stop" data-talk-stop="${key}">Stop</button>` : ""}</div>` : "");
    if (on.readOnly) return said.length ? `<div class="review-conv">${conv}</div>` : ""; // read only: what was said, nothing to send
    return `<div class="review-conv" aria-live="polite">${conv}</div>${notes[key] ? `<p class="k sd-note" role="status">${esc(notes[key])}</p>` : ""}`
      + `<form class="sd-talk" data-talk="${key}" novalidate><label class="sr" for="sdTalk-${key}">Your message to Claude</label><textarea id="sdTalk-${key}" rows="2" maxlength="8000" placeholder="${esc(said.length ? "Answer Claude or ask it." : ask)}"${busyNow ? " disabled" : ""}>${esc(drafts[key] || "")}</textarea>`
      + `<div class="review-compose">${!said.length && !busyNow ? `<button type="button" class="btn ghost" data-talk-start="${key}">Let Claude start</button>` : ""}<span class="sp"></span><button type="submit" class="btn"${busyNow ? " disabled" : ""}>Send</button></div></form>`;
  }
  function paintWhen() {
    const el = $("sdWhen"); if (!el || !round) return;
    const at = replay.moment || round.moment;
    el.textContent = over() && replay.atEnd ? "Day over" : `${weekday(at)} ${clock(at)}${session(at) ? `, ${session(at)}` : ""}${replay.atEnd ? "" : ", looking back"}`;
  }
  function paintPos() {
    const box = $("sdPos"); if (!box || !round) return;
    const o = openPos(), done = (round.positions || []).filter((p) => p.result), d = !o && !over() ? drawn() : null, list = [];
    if (d && !placed(d) && !on.readOnly) {
      const bars = ChartView.chart && ChartView.chart.state.bars, price = replay.atEnd && bars && bars.length ? bars[bars.length - 1].close : null;
      const k = d.tool === "long" ? 1 : -1, st = d.points[1].p, tg = d.points[2].p, ok = price != null && k * (price - st) > 0 && k * (tg - price) > 0;
      list.push(`<div class="sd-pos is-draft"><p class="sd-line"><b>${d.tool === "long" ? "Long" : "Short"}</b>, stop ${fmt(st)}, target ${fmt(tg)}</p>`
        + (!replay.atEnd ? `<p class="k">${esc(T.back(clock(replay.moment)))}</p><div class="review-btns"><button type="button" class="btn" id="sdNow">Back to now</button></div>`
          : ok ? `<p class="k">It enters at ${fmt(price)}, the price now: ${fmtR(Math.abs(tg - price) / Math.abs(price - st)).replace("+", "")} to the target.</p><div class="review-btns"><button type="button" class="btn primary" id="sdPlace">Place it</button></div>`
          : `<p class="k">${d.tool === "long" ? "A long's stop goes under the price now, its target above." : "A short's stop goes above the price now, its target under."} Drag them on the chart, then place it.</p>`)
        + `<p class="sim-err" id="sdPlaceErr" role="alert"></p></div>`);
    }
    if (o) list.push(`<div class="sd-pos is-open"><p class="sd-line"><b>${o.side === "long" ? "Long" : "Short"}</b> from ${fmt(o.entry)} at ${esc(clock(o.at))}, stop ${fmt(o.stop)}, target ${fmt(o.target)}</p>${o.fill != null ? `<p class="k">Filled at ${fmt(o.fill)}, the next minute's open: ${fmtR(o.filled_r).replace("+", "")} to the target.</p>` : ""}<p class="k">${on.readOnly ? "Open. It has no result." : "Open. Its result shows when the day reaches its stop or its target."}</p>${talkHtml(o.id, o.lesson, "Tell Claude why you took it.")}</div>`);
    const unsubmitted = done.some((p) => !p.submitted); // a trade is finished before the next one is offered
    if (!o && !d && !over() && !on.readOnly && !unsubmitted) list.push(`<div class="review-nopos"><p>${esc(T.drawIt)}</p><div class="review-btns"><button type="button" class="btn" data-tool="long">Draw a long</button><button type="button" class="btn" data-tool="short">Draw a short</button></div></div>`);
    for (const p of done.slice().reverse()) {
      const x = p.result, words = x.exit === "target" ? `target, ${fmtR(x.R)}` : x.exit === "stop" ? `stop, ${fmtR(x.R)}` : x.exit === "no trade" ? "no trade: the price was already past the stop or the target" : x.exit === "not triggered" ? `never reached the entry${x.touched ? ": the price touched it and did not trade through" : ""}` : x.exit === "void" ? "void: the price reached the target before the entry" : x.exit === "cancelled" ? `cancelled before the fill: ${x.why || ""}` : "still open after the weeks played";
      const open = !["no trade", "not triggered", "void", "cancelled"].includes(p.result.exit) && !((p.lesson || {}).said || []).some((x) => x.by === "him") || (!p.submitted && !on.readOnly); // a trade he has not talked about or not submitted yet stays open
      list.push(`<details class="sd-pos"${open ? " open" : ""}><summary><b>${p.side === "long" ? "Long" : "Short"}</b> at ${esc(clock(p.at))}: ${esc(words)}</summary>${talkHtml(p.id, p.lesson, "Tell Claude why you took it.")}${p.submitted || on.readOnly ? "" : `<div class="review-btns"><button type="button" class="btn" data-submit="${esc(p.id)}">Submit the trade</button></div><p class="sim-err" data-submit-err="${esc(p.id)}" role="alert"></p>`}</details>`);
    }
    const keep = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : null;
    const openNow = [...box.querySelectorAll("details[open] summary")].map((s) => s.textContent);
    box.innerHTML = sec("positions", "Positions", list.join(""));
    for (const s of box.querySelectorAll("details summary")) if (openNow.includes(s.textContent)) s.parentElement.open = true;
    if (keep && $(keep)) $(keep).focus();
  }
  function paintDay() {
    const box = $("sdDay"); if (!box || !round) return;
    const any = ((ChartView.day && ChartView.day.drawings) || round.drawings || []).length || (round.positions || []).length || (round.talk && round.talk.said.length);
    box.hidden = on.readOnly ? !(round.talk && round.talk.said.length) : !any; // the talk starts once he has drawn something. A read only day shows it only when something was said
    if (any) box.innerHTML = sec("day", "The day", talkHtml("day", round.talk, "Tell Claude what you see on the day."));
  }
  // the day's end: what happened
  function paintDone() {
    const el = $("sdDone"); if (!el || !round) return;
    el.hidden = !over();
    if (!over()) return;
    const ps = round.positions || [], done = ps.filter((p) => p.result && Number.isFinite(p.result.R) && p.result.exit !== "no trade");
    const R = done.reduce((a, p) => a + p.result.R, 0), hit = done.filter((p) => p.result.exit === "target").length;
    el.innerHTML = `<h4 class="sd-done-h">The day is over</h4><ul class="sd-figs"><li><b>${ps.length}</b><span>${ps.length === 1 ? "position" : "positions"}</span></li><li><b>${done.length ? `${hit} of ${done.length}` : "0"}</b><span>at the target</span></li><li><b class="${R > 0 ? "pos" : R < 0 ? "neg" : ""}">${done.length ? fmtR(R) : "0.0R"}</b><span>the day's result</span></li></ul>`
      + (ps.some((p) => !p.result) ? `<p class="k">${plural(ps.filter((p) => !p.result).length, "position plays", "positions play")} on to its stop or its target.</p>` : "")
      + `<div class="review-btns">${on.readOnly ? "" : '<button type="button" class="btn primary" id="sdNext">Next day</button>'}<a class="btn" href="${esc(on.home || "/simulator")}">Back to ${esc(on.homeName || "the simulation")}</a></div>`;
  }
  function paintAll() { paintWhen(); paintPos(); paintDay(); paintDone(); }
  function frame() {
    return `<header class="review-top"><p class="sim-kicker">${esc(on.kicker || "")}</p><div class="review-id"><h3>${esc(on.title || "")}</h3></div><p class="review-sub" id="sdWhen">&nbsp;</p></header>`
      + `<section class="review-sec sd-done" id="sdDone" hidden></section>`
      + `<section class="review-sec" id="sdPos"><span class="skel-bar" style="width:70%"></span></section>`
      + `<section class="review-sec review-conv-sec" id="sdDay" hidden></section>`;
  }

  // ---- placing, talking
  async function submitTrade(pid) {
    const my = token, r = await API().submit(course.id, round.id, pid, API().newKey());
    if (my !== token) return;
    if (!r.ok) {
      if (API().kind(r.problem) === "trade-submitted") { const again = await API().round(course.id, round.id); if (again.ok && my === token) { take(again.data); paintPos(); } return; } // submitted in another tab
      const e = document.querySelector(`[data-submit-err="${pid}"]`); if (e) e.textContent = r.problem.detail || r.problem.title; return;
    }
    take(r.data); paintPos();
  }
  async function place() {
    const d = drawn(); if (!d || !replay.atEnd) return;
    if (ChartView.chart) ChartView.chart.replay.pause();
    const my = token, r = await API().position(course.id, round.id, { side: d.tool, stop: d.points[1].p, target: d.points[2].p, at: round.moment }, API().newKey());
    if (my !== token) return;
    if (!r.ok) {
      const e = $("sdPlaceErr"), moved = API().kind(r.problem) === "moment-moved";
      if (e) e.innerHTML = moved ? `Another tab moved this day on. <button type="button" class="btn sm" id="sdReload">Reload the day</button>` : esc(r.problem.detail || r.problem.title);
      return;
    }
    take(r.data);
    const list = ((ChartView.day && ChartView.day.drawings) || []).map((x) => (x.id === d.id ? { ...x, locked: true } : x)); // placed: it stays as placed
    if (ChartView.tools && ChartView.tools.setList) ChartView.tools.setList(list);
    saveDrawings(list);
    const mine = (round.positions || [])[(round.positions || []).length - 1];
    if (mine) talk(mine.id, null, true); // Claude opens the position's talk
  }
  async function talk(key, words, start) {
    if (talks.has(key)) return;
    const my = token, call = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, ctrl = new AbortController();
    talks.set(key, { ctrl, call }); delete notes[key];
    paintPos(); paintDay();
    const body = { ...(key === "day" ? {} : { id: key }), ...(start ? { start: true } : { words }) };
    const r = await API().talk(course.id, round.id, body, API().newKey(), call, ctrl.signal);
    if (my !== token) return;
    talks.delete(key);
    if (r.ok) { take(r.data); if (!start) delete drafts[key]; }
    else {
      notes[key] = ctrl.signal.aborted || API().kind(r.problem) === "stopped" ? T.stopped : r.problem.detail || r.problem.title;
      const again = await API().round(course.id, round.id); if (again.ok && my === token) take(again.data); // his words are kept
    }
    paintPos(); paintDay();
  }
  // his words with no reply after them, said under 3 minutes ago: Claude may still be answering (a reload in the middle
  // of a call). The day is read again every 4 seconds until the reply is in or 3 minutes have passed
  const LATE = 180000;
  function pendingKeys() {
    if (!round) return [];
    const last = (t) => { const said = (t && t.said) || []; return said[said.length - 1]; };
    const out = [];
    const waiting = (x) => x && x.by === "him" && Date.now() - Date.parse(x.at) < LATE;
    if (waiting(last(round.talk))) out.push("day");
    for (const p of round.positions || []) if (waiting(last(p.lesson))) out.push(p.id);
    return out.filter((k) => !talks.has(k));
  }
  let pendingTimer = null;
  function watchPending() {
    clearTimeout(pendingTimer);
    const keys = pendingKeys();
    late.clear(); for (const k of keys) late.add(k);
    if (!keys.length) return;
    const my = token;
    pendingTimer = setTimeout(async () => {
      if (my !== token || !round) return;
      const r = await API().round(course.id, round.id);
      if (my !== token) return;
      if (r.ok) take(r.data);
      watchPending(); // first: a reply that came clears its waiting line before the panel paints
      paintPos(); paintDay();
    }, 4000);
  }
  const late = new Set(); // the talks whose reply is still coming after a reload

  function stopTalk(key) {
    const c = talks.get(key); if (!c) return;
    c.ctrl.abort();
    fetch("/api/reviews/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ call: c.call }), cache: "no-store" }).catch(() => {});
  }

  document.addEventListener("click", (e) => {
    if (!shown || !round) return;
    const t = e.target.closest && e.target.closest("#simDetail button");
    if (!t || t.disabled) return;
    if (t.id === "sdPlace") return place();
    if (t.id === "sdReload") return location.reload();
    if (t.dataset.submit) return submitTrade(t.dataset.submit);
    if (t.id === "sdNext" && on.next) return on.next();
    if (t.id === "sdNow") return ChartView.dayGo(round.moment);
    if (t.dataset.tool) { ChartView.tools.select(t.dataset.tool); if (root.toast) toast(`Click on the chart where you enter: the ${t.dataset.tool} is drawn there.`); return; }
    if (t.dataset.fold) { folds[t.dataset.fold] = !folds[t.dataset.fold]; t.setAttribute("aria-expanded", String(!folds[t.dataset.fold])); t.closest(".review-sec-h").nextElementSibling.hidden = !!folds[t.dataset.fold]; return; }
    if (t.dataset.talkStop) return stopTalk(t.dataset.talkStop);
    if (t.dataset.talkStart) return talk(t.dataset.talkStart, null, true);
  });
  document.addEventListener("input", (e) => { // his unsent words, kept through the repaints of every candle
    const f = e.target.closest && e.target.closest("#simDetail .sd-talk");
    if (f) drafts[f.dataset.talk] = e.target.value;
  });
  document.addEventListener("submit", (e) => {
    const f = e.target; if (!shown || !round || !f.classList || !f.classList.contains("sd-talk")) return;
    e.preventDefault();
    const words = (drafts[f.dataset.talk] || "").trim();
    if (words) talk(f.dataset.talk, words, false);
  });

  root.SimulatorDay = {
    // c: the simulation, rid: the day, hooks: { title, kicker, home, homeName, changed(day), next() }
    async show(c, rid, hooks) {
      if (shown && course && course.id === c.id && round && round.id === rid) return;
      flush(false);
      const my = ++token;
      shown = true; course = c; on = hooks || {}; round = null;
      talks.clear(); for (const o of [notes, drafts]) for (const k of Object.keys(o)) delete o[k];
      const el = $("simDetail"); if (el) el.innerHTML = frame();
      const r = await API().round(c.id, rid);
      if (my !== token) return;
      if (!r.ok) { if (el) el.innerHTML = emptyState(T.offline); return; }
      round = r.data; replay = { moment: round.moment, atEnd: true };
      watchPending();
      paintAll(); openChart();
    },
    hide() {
      if (!shown && !mounted) return;
      flush(false); shown = false; token++; talks.clear(); round = null;
      if (mounted) { ChartView.closeDay(); ChartView.unmount(); mounted = false; }
    },
  };
})(window);
