// A day of a simulation (docs/simulator.md, The path), in the Reviews page's frame: the day in the panel, the Chart page's own
// chart in the chart column (ChartView.openDay: blind, its toolbar, its drawing tools and its replay bar, whose moments menu
// holds his sessions). The replay is free both ways: forward past the day's moment moves the day on the server first, so no
// candle after that moment ever reaches the page.
// A long or a short he draws is his position, placed in one click. Claude opens a talk on each position, and the day has
// its own talk once he has drawn something. Under each trade: his reasons, read by Claude from his words and kept on his
// word, and from level 3 the setup it is checked against. The panel's pieces are the Reviews page's (review-top,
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
  const MIN = 60000, DAY_LONG = 17 * 3600000 - MIN; // a day: 07:00 to 23:59
  const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;

  let course = null, round = null, on = {}, token = 0, shown = false, mounted = false;
  let replay = { moment: null, atEnd: true }, saveTimer = null, pending = null;
  const talks = new Map(); // a talk's key ("day" or a position's moment) -> { ctrl, call } while Claude answers
  const notes = {}, drafts = {}, folds = {}; // a talk's last refusal, his unsent words, the sections he folded
  const why = {}; // a trade's reasons being edited (its moment -> [{ id, words, was }]), and its Claude call while it reads
  const busyKey = new Map(); // a trade's moment -> the Claude call reading its reasons or checking it
  const market = () => `round:${course.id}:${round.id}`;
  const over = () => round.moment >= round.end;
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
    const at = replay.moment || round.moment, start = round.end - DAY_LONG;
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
          : ok ? `<p class="k">It enters at ${fmt(price)}, the price now: ${fmtR(Math.abs(tg - price) / Math.abs(price - st)).replace("+", "")} to the target.</p>${namePick()}<div class="review-btns"><button type="button" class="btn primary" id="sdPlace">Place it</button></div>`
          : `<p class="k">${d.tool === "long" ? "A long's stop goes under the price now, its target above." : "A short's stop goes above the price now, its target under."} Drag them on the chart, then place it.</p>`)
        + `<p class="sim-err" id="sdPlaceErr" role="alert"></p></div>`);
    }
    if (o) list.push(`<div class="sd-pos is-open"><p class="sd-line"><b>${o.side === "long" ? "Long" : "Short"}</b> from ${fmt(o.entry)} at ${esc(clock(o.at))}, stop ${fmt(o.stop)}, target ${fmt(o.target)}</p>${o.fill != null ? `<p class="k">Filled at ${fmt(o.fill)}, the next minute's open: ${fmtR(o.filled_r).replace("+", "")} to the target.</p>` : ""}<p class="k">Open. Its result shows when the day reaches its stop or its target.</p>${on.readOnly ? "" : `${talkHtml(String(o.at), o.lesson, "Tell Claude why you took it.")}${reasonsHtml(o)}${checkHtml(o)}`}</div>`);
    if (!o && !d && !over() && !on.readOnly) list.push(`<div class="review-nopos"><p>${esc(T.drawIt)}</p><div class="review-btns"><button type="button" class="btn" data-tool="long">Draw a long</button><button type="button" class="btn" data-tool="short">Draw a short</button></div></div>`);
    for (const p of done.slice().reverse()) {
      const x = p.result, words = x.exit === "target" ? `target, ${fmtR(x.R)}` : x.exit === "stop" ? `stop, ${fmtR(x.R)}` : x.exit === "no trade" ? "no trade: the price was already past the stop or the target" : "still open after the weeks played";
      const open = p.result.exit !== "no trade" && !(p.reasons || []).length; // a trade still to explain stays open
      list.push(`<details class="sd-pos"${open ? " open" : ""}><summary><b>${p.side === "long" ? "Long" : "Short"}</b> at ${esc(clock(p.at))}: ${esc(words)}</summary>${on.readOnly ? "" : `${talkHtml(String(p.at), p.lesson, "Tell Claude why you took it.")}${reasonsHtml(p)}${checkHtml(p)}`}</details>`);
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
    box.hidden = !any || !!on.readOnly; // the talk starts once he has drawn something, never on a read only day
    if (any) box.innerHTML = sec("day", "The day", talkHtml("day", round.talk, "Tell Claude what you see on the day."));
  }
  // the day's end: what happened, before the path
  function paintDone() {
    const el = $("sdDone"); if (!el || !round) return;
    el.hidden = !over();
    if (!over()) return;
    const ps = round.positions || [], done = ps.filter((p) => p.result && Number.isFinite(p.result.R) && p.result.exit !== "no trade");
    const R = done.reduce((a, p) => a + p.result.R, 0), hit = done.filter((p) => p.result.exit === "target").length;
    el.innerHTML = `<h4 class="sd-done-h">The day is over</h4><ul class="sd-figs"><li><b>${ps.length}</b><span>${ps.length === 1 ? "position" : "positions"}</span></li><li><b>${done.length ? `${hit} of ${done.length}` : "0"}</b><span>at the target</span></li><li><b class="${R > 0 ? "pos" : R < 0 ? "neg" : ""}">${done.length ? fmtR(R) : "0.0R"}</b><span>the day's result</span></li></ul>`
      + (ps.some((p) => !p.result) ? `<p class="k">${plural(ps.filter((p) => !p.result).length, "position plays", "positions play")} on to its stop or its target.</p>` : "")
      + (ps.some((p) => p.result && p.result.exit !== "no trade" && !(p.reasons || []).length) ? `<p class="k">Keep your reasons for each trade below, so the system learns them.</p>` : "")
      + `<div class="review-btns">${on.readOnly ? "" : '<button type="button" class="btn primary" id="sdNext">Next day</button>'}<a class="btn" href="${esc(on.home || "/simulator")}">Back to ${esc(on.homeName || "the simulation")}</a></div>`;
  }
  // his reasons for a trade: kept ones, or Claude's reading of his words to edit, or what to do first
  function reasonsHtml(p) {
    const key = String(p.at), kept = p.reasons || [], ed = why[key], said = ((p.lesson || {}).said || []).some((x) => x.by === "him");
    if (busyKey.get(key) === "read") return `<div class="sd-why"><div class="review-msg claude thinking"><span class="who">Claude</span><div class="txt">Reading your reasons from your words.</div></div></div>`;
    if (ed) {
      return `<form class="sd-why sd-why-form" data-why="${key}" novalidate><p class="sd-sub">Your reasons, in your words</p><ol class="sd-why-list">${ed.map((x, i) => `<li><label class="sr" for="sdWhy-${key}-${i}">Reason ${i + 1}</label><textarea id="sdWhy-${key}-${i}" data-why-i="${i}" rows="2" maxlength="300">${esc(x.words)}</textarea><button type="button" class="btn ghost sm sd-why-del" data-why-del="${key}:${i}" aria-label="Remove reason ${i + 1}" data-tip="Remove"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-x"/></svg></button></li>`).join("")}</ol>`
        + `<button type="button" class="btn ghost sd-why-add" data-why-add="${key}"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-plus"/></svg><span>Add a reason</span></button><div class="review-btns"><button type="submit" class="btn primary">Keep them</button><button type="button" class="btn ghost" data-why-cancel="${key}">Cancel</button></div><p class="sim-err" role="alert">${esc(notes[`why${key}`] || "")}</p></form>`;
    }
    if (kept.length) return `<div class="sd-why"><p class="sd-sub">Your reasons</p><ul class="sd-why-kept">${kept.map((x) => `<li>${esc(x.words)}</li>`).join("")}</ul><div class="review-btns"><button type="button" class="btn ghost sm" data-why-edit="${key}">Edit</button></div></div>`;
    if (!p.result) return ""; // an open trade is explained once it has its result, so its reasons are never read by it
    return `<div class="sd-why">${said ? `<p class="k">Keep the reasons you gave, so the system learns them.</p><div class="review-btns"><button type="button" class="btn primary" data-why-read="${key}">List my reasons with Claude</button><button type="button" class="btn ghost" data-why-write="${key}">Write them myself</button></div>` : `<p class="k">Tell Claude why you took it. Your reasons are kept from your own words.</p>`}<p class="sim-err" role="alert">${esc(notes[`why${key}`] || "")}</p></div>`;
  }
  // from level 3: which of his setups the trade is, and whether it follows it
  // from level 3 the setup is named with the trade, before it is placed: never after any result can be seen
  function namePick() {
    const path = on.path && on.path();
    const keep = path ? path.setups.filter((s) => !s.retired) : [];
    if (!path || !path.done[0] || !keep.length) return "";
    const pick = picks.draft != null ? picks.draft : ""; // nothing picked for him: a careless click never names a setup
    return `<label class="sd-sub" for="sdName">Which setup is it?</label><select id="sdName" data-pick="draft"><option value=""${pick === "" ? " selected" : ""}>Pick one</option>${keep.map((s) => `<option value="${esc(s.id)}"${s.id === pick ? " selected" : ""}>${esc(s.name)}</option>`).join("")}<option value="-"${pick === "-" ? " selected" : ""}>None of them</option></select>`;
  }
  // from level 3: which of his setups the trade is, named while it is open (never after its result, so a loser is
  // never left out of the measure), and whether it follows it, which he may change later
  const picks = {}; // a trade's moment -> the setup picked in its menu, kept through every repaint
  function checkHtml(p) {
    const path = on.path && on.path(), key = String(p.at);
    if (!path || !path.done[1]) return "";
    const keep = path.setups.filter((s) => !s.retired), find = (id) => path.setups.find((s) => s.id === id), name = (id) => (find(id) || {}).name || "a setup";
    if (busyKey.get(key) === "check") return `<div class="sd-why"><div class="review-msg claude thinking"><span class="who">Claude</span><div class="txt">Checking it against your setup.</div></div></div>`;
    const c = p.check, err = `<p class="sim-err" role="alert">${esc(notes[`chk${key}`] || "")}</p>`;
    if (c && c.setup && c.follows == null && (find(c.setup) || {}).retired) return `<div class="sd-why"><p class="sd-sub">Its setup</p><p class="sd-line">${esc(name(c.setup))}, retired before it was checked. It counts as not following.</p></div>`;
    if (c && c.setup && c.follows == null) return `<div class="sd-why"><p class="sd-sub">Its setup</p><p class="sd-line">${esc(name(c.setup))}, not checked yet.</p><div class="review-btns"><button type="button" class="btn" data-chk-run="${key}">Check it</button></div>${err}</div>`;
    if (c && !(why[`chk${key}`] && !p.result)) {
      const line = !c.setup ? "None of your setups." : c.follows ? `Follows ${name(c.setup)}.` : `Does not follow ${name(c.setup)}.`;
      const kept = c.setup && !(find(c.setup) || {}).retired;
      return `<div class="sd-why"><p class="sd-sub">Its setup</p><p class="sd-line">${esc(line)}</p>${c.note && c.setup ? `<p class="k">${esc(c.note)}</p>` : ""}`
        + `<div class="review-btns">${kept ? `<button type="button" class="btn ghost sm" data-chk-flip="${key}">${c.follows ? "Mark as not following" : "Mark as following"}</button>` : ""}</div>${err}</div>`;
    }
    if (p.result || round.moment > p.at) return `<div class="sd-why"><p class="sd-sub">Its setup</p><p class="k">No setup was named when it was placed, so it stays out of the measure.</p></div>`;
    if (!keep.length) return "";
    const pick = picks[key] != null ? picks[key] : "?";
    return `<form class="sd-why sd-chk" data-chk="${key}" novalidate><label class="sd-sub" for="sdChk-${key}">Which setup is it? Name it before its result.</label><select id="sdChk-${key}" data-pick="${key}"><option value="?"${pick === "?" ? " selected" : ""}>Pick one</option>${keep.map((s) => `<option value="${esc(s.id)}"${s.id === pick ? " selected" : ""}>${esc(s.name)}</option>`).join("")}<option value=""${pick === "" ? " selected" : ""}>None of them</option></select>`
      + `<div class="review-btns"><button type="submit" class="btn">Name it</button></div>${err}</form>`;
  }
  async function readWhy(key) {
    const my = token, call = `w${Date.now().toString(36)}`;
    busyKey.set(key, "read"); delete notes[`why${key}`]; paintPos();
    const r = await API().readReasons(course.id, round.id, Number(key), call);
    if (my !== token) return;
    busyKey.delete(key);
    if (!r.ok) notes[`why${key}`] = r.problem.detail || r.problem.title;
    else why[key] = (r.data.reasons.length ? r.data.reasons : [{ id: null, words: "" }]).map((x) => ({ id: x.id, words: x.words, was: x.words }));
    paintPos();
  }
  function whyInputs(key) { // his edits so far, read from the form
    const f = document.querySelector(`[data-why="${CSS.escape(key)}"]`), ed = why[key];
    if (f && ed) for (const inp of f.querySelectorAll("textarea[data-why-i]")) ed[Number(inp.dataset.whyI)].words = inp.value;
  }
  async function keepWhy(key) {
    if (busyKey.get(key)) return; // a double click keeps them once
    whyInputs(key);
    const list = why[key].map((x) => ({ words: x.words.trim(), ...(x.id && x.words.trim() === x.was ? { id: x.id } : {}) })).filter((x) => x.words);
    if (!list.length) { notes[`why${key}`] = "Write one reason at least."; return paintPos(); }
    busyKey.set(key, "keep");
    const my = token, r = await API().reasons(course.id, round.id, Number(key), list, API().newKey());
    busyKey.delete(key);
    if (my !== token) return;
    if (!r.ok) { notes[`why${key}`] = r.problem.detail || r.problem.title; return paintPos(); }
    delete why[key]; delete notes[`why${key}`];
    take(r.data, true); if (on.refresh) await on.refresh();
    paintPos();
  }
  async function checkIt(key, setup, follows) {
    if (busyKey.get(key)) return;
    const my = token, call = `k${Date.now().toString(36)}`;
    busyKey.set(key, "check"); delete notes[`chk${key}`]; delete why[`chk${key}`]; paintPos();
    const r = await API().check(course.id, round.id, { at: Number(key), setup, ...(follows == null ? {} : { follows }) }, API().newKey(), call);
    if (my !== token) return;
    busyKey.delete(key);
    if (!r.ok) notes[`chk${key}`] = r.problem.detail || r.problem.title;
    else { take(r.data, true); if (on.refresh) await on.refresh(); }
    paintPos();
  }
  function paintAll() { paintWhen(); paintPos(); paintDay(); paintDone(); }
  function frame() {
    return `<header class="review-top"><p class="sim-kicker">${esc(on.kicker || "")}</p><div class="review-id"><h3>${esc(on.title || "")}</h3></div><p class="review-sub" id="sdWhen">&nbsp;</p></header>`
      + `<section class="review-sec sd-done" id="sdDone" hidden></section>`
      + `<section class="review-sec" id="sdPos"><span class="skel-bar" style="width:70%"></span></section>`
      + `<section class="review-sec review-conv-sec" id="sdDay" hidden></section>`;
  }

  // ---- placing, talking
  async function place() {
    const d = drawn(); if (!d || !replay.atEnd) return;
    if (ChartView.chart) ChartView.chart.replay.pause();
    const naming = !!document.getElementById("sdName"), chosen = naming ? document.getElementById("sdName").value : "";
    if (naming && !chosen) { const e = document.getElementById("sdPlaceErr"); if (e) e.textContent = "Pick its setup first, or None of them."; return; }
    const named = chosen === "-" ? null : chosen;
    const my = token, r = await API().position(course.id, round.id, { side: d.tool, stop: d.points[1].p, target: d.points[2].p, at: round.moment, ...(naming ? { setup: named } : {}) }, API().newKey());
    if (my !== token) return;
    if (!r.ok) {
      const e = $("sdPlaceErr"), moved = API().kind(r.problem) === "moment-moved";
      if (API().kind(r.problem) === "setup-needed" && on.refresh) { await on.refresh(); paintPos(); const e2 = $("sdPlaceErr"); if (e2) e2.textContent = "Pick its setup first, or None of them."; return; }
      if (e) e.innerHTML = moved ? `Another tab moved this day on. <button type="button" class="btn sm" id="sdReload">Reload the day</button>` : esc(r.problem.detail || r.problem.title);
      return;
    }
    take(r.data);
    const list = ((ChartView.day && ChartView.day.drawings) || []).map((x) => (x.id === d.id ? { ...x, locked: true } : x)); // placed: it stays as placed
    if (ChartView.tools && ChartView.tools.setList) ChartView.tools.setList(list);
    saveDrawings(list);
    talk(String(round.moment), null, true); // Claude opens the position's talk
  }
  async function talk(key, words, start) {
    if (talks.has(key)) return;
    const my = token, call = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, ctrl = new AbortController();
    talks.set(key, { ctrl, call }); delete notes[key];
    paintPos(); paintDay();
    const body = { ...(key === "day" ? {} : { at: Number(key) }), ...(start ? { start: true } : { words }) };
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
    for (const p of round.positions || []) if (waiting(last(p.lesson))) out.push(String(p.at));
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
    if (t.dataset.whyRead) return readWhy(t.dataset.whyRead);
    if (t.dataset.whyWrite) { why[t.dataset.whyWrite] = [{ id: null, words: "", was: "" }]; paintPos(); return; }
    if (t.dataset.whyEdit) { const p = (round.positions || []).find((x) => String(x.at) === t.dataset.whyEdit); why[t.dataset.whyEdit] = (p.reasons || []).map((x) => ({ id: x.id, words: x.words, was: x.words })); paintPos(); return; }
    if (t.dataset.whyAdd) { whyInputs(t.dataset.whyAdd); why[t.dataset.whyAdd].push({ id: null, words: "", was: "" }); paintPos(); const l = document.querySelectorAll(`[data-why="${CSS.escape(t.dataset.whyAdd)}"] textarea`); if (l.length) l[l.length - 1].focus(); return; }
    if (t.dataset.whyDel) { const [k, i] = t.dataset.whyDel.split(":"); whyInputs(k); why[k].splice(Number(i), 1); if (!why[k].length) why[k].push({ id: null, words: "", was: "" }); paintPos(); return; }
    if (t.dataset.whyCancel) { delete why[t.dataset.whyCancel]; paintPos(); return; }
    if (t.dataset.chkFlip) { const p = (round.positions || []).find((x) => String(x.at) === t.dataset.chkFlip); return checkIt(t.dataset.chkFlip, p.check.setup, !p.check.follows); }
    if (t.dataset.chkRun) { const p = (round.positions || []).find((x) => String(x.at) === t.dataset.chkRun); return checkIt(t.dataset.chkRun, p.check.setup); }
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
    if (e.target.dataset && e.target.dataset.pick) picks[e.target.dataset.pick] = e.target.value;
    const w = e.target.closest && e.target.closest("#simDetail .sd-why-form");
    if (w && e.target.dataset.whyI != null && why[w.dataset.why]) why[w.dataset.why][Number(e.target.dataset.whyI)].words = e.target.value;
  });
  document.addEventListener("submit", (e) => { // his reasons kept, a trade checked against a setup
    const f = e.target; if (!shown || !round || !f.dataset) return;
    if (f.dataset.why) { e.preventDefault(); return keepWhy(f.dataset.why); }
    if (f.dataset.chk) { e.preventDefault(); const v = f.querySelector("select").value; if (v === "?") { notes[`chk${f.dataset.chk}`] = "Pick its setup first, or None of them."; paintPos(); return; } return checkIt(f.dataset.chk, v || null); }
  });
  document.addEventListener("submit", (e) => {
    const f = e.target; if (!shown || !round || !f.classList || !f.classList.contains("sd-talk")) return;
    e.preventDefault();
    const words = (drafts[f.dataset.talk] || "").trim();
    if (words) talk(f.dataset.talk, words, false);
  });

  root.SimulatorDay = {
    // c: the simulation, rid: the day, hooks: { title, kicker, home, homeName, path(), refresh(), changed(day), next() }
    async show(c, rid, hooks) {
      if (shown && course && course.id === c.id && round && round.id === rid) return;
      flush(false);
      const my = ++token;
      shown = true; course = c; on = hooks || {}; round = null;
      talks.clear(); busyKey.clear(); for (const o of [notes, drafts, why, picks]) for (const k of Object.keys(o)) delete o[k];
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
