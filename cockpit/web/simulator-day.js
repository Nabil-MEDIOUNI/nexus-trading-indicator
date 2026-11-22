// A day of a teach game (docs/simulator-teach-plan.md): the trader teaches freely, on the platform's own parts. The chart
// area is the Chart page's (cv-wrap: its drawing toolbar, the chart, its replay bar at the foot), on a blind chart of the day
// (no date, no coin). The sidebar is the Reviews talk (review-conv, review-msg): each position he draws and places has its own
// conversation, Claude opening it, and the day has one too. No form: a long or a short drawn on the chart is the position.
// The server's moment is the day's: nothing after it is ever sent, and it moves forward only.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const plain = (s) => (root.NexusText ? NexusText.plainText(s) : s == null ? "" : String(s));
  const esc = (s) => plain(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const API = () => root.SimulatorApi;
  const MIN = 60000;
  const TF_MS = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN, "1w": 10080 * MIN };
  const TF_NAME = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "1H", "4h": "4H", "1d": "D", "1w": "W" };
  const JUMPS = ["London", "NYAM", "NYPM"]; // the sessions he goes to: the gaps between them are no place to go
  const SPEEDS = [1, 2, 4];
  const T = {
    notFound: { icon: "sim", title: "No such day", text: "This game has no day at this address.", action: { label: "Open the Simulator", href: "/simulator" } },
    offline: { icon: "sim", title: "The day could not be read", text: "Check that the Cockpit is running, then reload.", action: { label: "Open the Simulator", href: "/simulator" } },
    drawIt: "Draw a long or a short on the chart to take a position.",
    over: "The day is over. An open position plays on until its stop or target.",
    dayHint: "Tell Claude what you see, or let it start.",
    answering: "Claude is answering.",
    stopped: "Stopped. Your words are kept, Claude's answer was not.",
  };
  let chart = null, tools = null, game = null, round = null, tf = "15m", token = 0, shown = false, busy = false;
  let playing = false, speed = 1, saveTimer = null, pending = null;
  const talks = new Map(); // a talk's key ("day" or a position's moment) -> { ctrl, call } while Claude answers
  const talkNote = {}, drafts = {}; // a talk's last error, and his unsent words: kept through every repaint
  const near = (a, b) => Math.abs(a - b) <= Math.abs(b) * 1e-9 + 1e-12;
  // a drawn long or short already placed is never offered again, after a reload too: the day's positions say so
  const placed = (d) => (round.positions || []).some((p) => p.side === d.tool && near(p.stop, d.points[1].p) && near(p.target, d.points[2].p));
  // an answer of the server replaces the day only when it is not older than the one on screen (a move and a talk cross)
  function take(data) {
    if (data.moment < round.moment || (data.positions || []).length < (round.positions || []).length) return false;
    round = { ...data, drawings: round.drawings }; // his drawings as on screen: a save may be on its way
    return true;
  }

  const clock = (ms) => (root.NexusKillzones ? NexusKillzones.berlinTime(ms) : "");
  const market = () => `round:${game.id}:${round.id}`;
  const over = () => round.moment >= round.end;
  const openPos = () => (round.positions || []).find((p) => !p.result);
  const fmt = (v) => (v == null ? "" : String(Math.round(v * 100) / 100));
  const fmtR = (v) => { const x = Math.round(v * 10) / 10; return (x === 0 ? 0 : x).toFixed(1); };
  const priceNow = () => { const b = (chart && chart.state && chart.state.bars) || []; return b.length ? b[b.length - 1].close : null; };
  function sessionNow() {
    const w = root.NexusKillzones ? NexusKillzones.day(round.moment).find((x) => !x.gap && x.start <= round.moment && round.moment < x.end) : null;
    return w ? w.name : "";
  }
  function jumps() {
    const day = root.NexusKillzones ? NexusKillzones.day(round.moment) : [];
    return day.filter((w) => JUMPS.includes(w.sess) && w.start > round.moment && w.start < round.end).map((w) => ({ at: w.start, label: `${w.name}, ${clock(w.start)}` }))
      .concat([{ at: round.end, label: `Day's end, ${clock(round.end)}` }]);
  }

  // ---- the layout, whole from the first paint: the Chart page's chart area and the Reviews talk beside it
  function shell() {
    const icon = (id) => { const b = $(id); return b ? b.innerHTML : ""; };
    return `<div class="sd" aria-busy="true"><div class="sd-main">`
      + `<div class="cv-wrap sd-wrap"><div class="dt-bar" id="sdTools" role="toolbar" aria-label="Drawing tools" aria-orientation="vertical"></div>`
      + `<div class="cv-chart" id="sdChart" role="img" aria-label="The day's chart, up to its moment"><span class="skel-bar sd-skel-chart"></span></div><div class="dt-menu" id="sdMenu" hidden></div>`
      + `<div class="rp-bar sd-rp" role="toolbar" aria-label="Replay">`
      + `<button type="button" id="sdPlay" aria-label="Play" aria-pressed="false" data-tip="Play">${icon("rpPlay")}</button>`
      + `<button type="button" id="sdStep" aria-label="Forward one candle (Shift+Right)" data-tip="Forward (Shift+→)">${icon("rpStep")}</button>`
      + `<label class="sr" for="sdSpeed">Speed</label><select id="sdSpeed" data-tip="Candles a second">${SPEEDS.map((s) => `<option value="${s}">${s} candle${s > 1 ? "s" : ""}/s</option>`).join("")}</select>`
      + `<span class="rp-time" id="sdClock" role="status" aria-live="polite"></span>`
      + `<div class="review-seg sd-tf" role="group" aria-label="Timeframe" id="sdTf"></div>`
      + `<label class="sr" for="sdJump">Go to</label><select id="sdJump"></select></div></div>`
      + `<aside class="sd-side" aria-labelledby="sdTitle"><header class="sd-side-head"><h2 id="sdTitle"><span class="skel-bar" style="width:60%"></span></h2><p class="k" id="sdSession">&nbsp;</p></header>`
      + `<section class="sd-block" id="sdPos" aria-labelledby="sdPosH"><h3 id="sdPosH">Positions</h3><span class="skel-bar sd-skel-line"></span></section>`
      + `<section class="sd-block" id="sdDay" aria-labelledby="sdDayH"><h3 id="sdDayH">The day</h3><span class="skel-bar sd-skel-line"></span></section>`
      + `</aside></div></div>`;
  }
  function paintHead() {
    const c = $("sdClock"); if (c) c.textContent = clock(round.moment);
    const s = $("sdSession"); if (s) s.textContent = over() ? "Day over" : `${clock(round.moment)}${sessionNow() ? `, ${sessionNow()}` : ""}`;
    for (const id of ["sdPlay", "sdStep", "sdJump"]) { const b = $(id); if (b) b.setAttribute("aria-disabled", String(over() || (busy && !playing))); }
    const p = $("sdPlay"); if (p) { p.setAttribute("aria-pressed", String(playing)); p.setAttribute("aria-label", playing ? "Pause" : "Play"); p.dataset.tip = playing ? "Pause" : "Play"; }
    const j = $("sdJump"); if (j) j.innerHTML = `<option value="">Go to</option>${over() ? "" : jumps().map((x) => `<option value="${x.at}">${esc(x.label)}</option>`).join("")}`;
    const t = $("sdTf"); if (t && !t.childElementCount) t.innerHTML = game.config.chart.timeframes.map((x) => `<button type="button" data-tf="${x}" aria-pressed="${x === tf}">${TF_NAME[x] || x}</button>`).join("");
  }

  // ---- the chart and his drawings, kept with the day
  function makeChart() {
    if (chart) chart.destroy();
    const el = $("sdChart"); if (!el) return;
    el.innerHTML = "";
    let shownPrice = null; // the sidebar judges a drawn position against the price now: painted again once the candles land
    chart = root.NexusChart.create(el, { blind: true, onStatus: () => {}, onRender: () => { const p = priceNow(); if (p !== shownPrice) { shownPrice = p; paintPos(); } } });
    const bar = $("sdTools"), src = $("dtBar");
    if (bar && src && !bar.childElementCount) bar.innerHTML = src.innerHTML; // the Chart page's own tools, one set of buttons
    // draw-tools.js declares a top level const: a global, never a property of window
    if (typeof DrawTools !== "undefined" && bar) {
      tools = DrawTools.attach(chart, { toolbar: bar, menu: $("sdMenu"), memory: { load: () => round.drawings || [], onChange: saveDrawings } });
      tools.setCoin(market());
    }
    chart.load(market(), tf, { until: round.moment });
  }
  function saveDrawings(list) {
    round.drawings = list;
    pending = { gid: game.id, rid: round.id, list, my: token };
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => flush(false), 700);
    paintPos(); // a position drawn: it waits in the sidebar
  }
  async function flush(leaving) { // the last drawings sent now: at the 700 ms pause, or at once when he leaves
    clearTimeout(saveTimer);
    const p = pending; pending = null;
    if (!p) return;
    const r = await API().drawings(p.gid, p.rid, p.list, API().newKey(), leaving);
    if (!leaving && p.my === token && !r.ok && root.toast) toast(`Your drawings were not saved: ${r.problem.detail || r.problem.title}`, true);
  }
  window.addEventListener("beforeunload", () => flush(true));
  window.addEventListener("pagehide", () => flush(true));

  // ---- the replay: forward a candle, or to a session, each a move the server keeps
  async function moveTo(to) {
    if (busy || over() || to <= round.moment) return false;
    const my = token;
    busy = true; paintHead();
    const r = await API().move(game.id, round.id, Math.min(to, round.end), API().newKey());
    if (my !== token) return false;
    busy = false;
    if (!r.ok) { playing = false; paintHead(); if (root.toast) toast(r.problem.detail || r.problem.title, true); return false; }
    take(r.data);
    paintHead();
    if (chart) chart.load(market(), tf, { until: round.moment, keepView: true });
    paintPos();
    return true;
  }
  const nextCandle = () => { const ms = TF_MS[tf]; return Math.floor(round.moment / ms) * ms + ms; };
  async function play() {
    playing = !playing; paintHead();
    const my = token;
    while (playing && my === token && !over()) {
      const t0 = Date.now();
      if (!(await moveTo(nextCandle()))) break;
      await new Promise((res) => setTimeout(res, Math.max(0, 1000 / speed - (Date.now() - t0))));
    }
    if (my === token) { playing = false; paintHead(); }
  }

  // ---- the sidebar: a drawn position waiting, the open one, the closed ones, each with its talk (the Reviews talk's look)
  const drawn = () => (round.drawings || []).filter((d) => d.tool === "long" || d.tool === "short").pop();
  function resultWords(x) {
    if (x.exit === "target") return `Target, ${fmtR(x.R)} R`;
    if (x.exit === "stop") return `Stop, ${fmtR(x.R)} R`;
    if (x.exit === "no trade") return "No trade: the first price was already past the stop or the target";
    return "Still open after the weeks played";
  }
  function talkHtml(key, lesson) {
    const said = ((lesson && lesson.said) || []).map((x) => `<div class="review-msg ${x.by === "claude" ? "claude" : "trader"}"><span class="who">${x.by === "claude" ? "Claude" : "You"}</span><div class="txt">${esc(x.words)}</div></div>`).join("");
    const busyNow = talks.has(key);
    return `<div class="review-conv" aria-live="polite">${said}${busyNow ? `<div class="review-msg claude thinking"><span class="who">Claude</span><div class="txt">${T.answering}</div><button type="button" class="btn ghost sm review-stop" data-talk-stop="${key}">Stop</button></div>` : ""}</div>`
      + (talkNote[key] ? `<p class="k sd-note" role="status">${esc(talkNote[key])}</p>` : "")
      + `<form class="sd-talk-form" data-talk="${key}" novalidate><label class="sr" for="sdTalk-${key}">Your message to Claude</label><textarea id="sdTalk-${key}" rows="2" maxlength="8000" placeholder="${key === "day" ? esc(T.dayHint) : "Answer Claude or ask it."}"${busyNow ? " disabled" : ""}>${esc(drafts[key] || "")}</textarea>`
      + `<div class="review-compose">${key === "day" && !said && !busyNow ? '<button type="button" class="btn ghost" data-talk-start="day">Let Claude start</button>' : ""}<span class="sp"></span><button type="submit" class="btn"${busyNow ? " disabled" : ""}>Send</button></div></form>`;
  }
  function paintPos() {
    const box = $("sdPos"); if (!box || !round) return;
    const o = openPos(), done = (round.positions || []).filter((p) => p.result), d = !o && !over() ? drawn() : null;
    let html = `<h3 id="sdPosH">Positions</h3>`;
    if (d && !placed(d)) {
      const p = priceNow(), k = d.tool === "long" ? 1 : -1, st = d.points[1].p, tg = d.points[2].p, ok = p && k * (p - st) > 0 && k * (tg - p) > 0;
      html += `<article class="sd-card is-draft"><p class="sd-line"><b>${d.tool === "long" ? "Long" : "Short"}</b>, stop ${fmt(st)}, target ${fmt(tg)}</p>`
        + (ok ? `<p class="k">It enters at the price now, ${fmt(p)}: ${fmtR(Math.abs(tg - p) / Math.abs(p - st))} R.</p><button type="button" class="btn primary" id="sdPlace">Place it</button>`
          : `<p class="k">${d.tool === "long" ? "A long's stop goes under the price now and its target above it." : "A short's stop goes above the price now and its target under it."} Drag them, then place it.</p>`)
        + `<p class="sim-err" id="sdPlaceErr" role="alert"></p></article>`;
    }
    if (o) {
      html += `<article class="sd-card is-open"><p class="sd-line"><b>${o.side === "long" ? "Long" : "Short"}</b> from ${fmt(o.entry)}, stop ${fmt(o.stop)}, target ${fmt(o.target)}, ${fmtR(o.target_r)} R</p>`
        + `<p class="k">Placed at ${esc(clock(o.at))}. Its result shows at its stop or target.</p>${talkHtml(String(o.at), o.lesson)}</article>`;
      if (chart && chart.setLevels) chart.setLevels([{ price: o.entry, kind: "entry", title: "Entry" }, { price: o.stop, kind: "stop", title: "Stop" }, { price: o.target, kind: "target", title: "Target" }]);
    } else if (chart && chart.setLevels) chart.setLevels([]);
    if (!o && !d && !over()) html += `<p class="k">${esc(T.drawIt)}</p>`;
    if (over() && !o && !done.length) html += `<p class="k">${esc(T.over)}</p>`;
    html += done.map((p) => `<details class="sd-card"><summary><b>${p.side === "long" ? "Long" : "Short"}</b> at ${esc(clock(p.at))}: ${esc(resultWords(p.result))}</summary>${talkHtml(String(p.at), p.lesson)}</details>`).join("");
    if (over()) html += `<button type="button" class="btn primary sd-next" id="sdNext">Next day</button>`;
    const keep = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : null;
    box.innerHTML = html;
    if (keep && $(keep)) $(keep).focus();
  }
  function paintDay() { const box = $("sdDay"); if (box && round) box.innerHTML = `<h3 id="sdDayH">The day</h3>${talkHtml("day", round.talk)}`; }
  function paintTalks() { paintPos(); paintDay(); }
  async function place() {
    const d = drawn(); if (!d) return;
    playing = false; // the replay stops for a placement, and a move on its way lands first
    for (let i = 0; busy && i < 100; i++) await new Promise((res) => setTimeout(res, 50));
    if (busy) return;
    const my = token, r = await API().position(game.id, round.id, { side: d.tool, stop: d.points[1].p, target: d.points[2].p, at: round.moment }, API().newKey());
    if (my !== token) return;
    if (!r.ok) { const e = $("sdPlaceErr"); if (e) e.textContent = r.problem.detail || r.problem.title; return; }
    take(r.data);
    paintHead(); paintPos();
    talk(String(round.moment), null, true); // Claude opens the position's talk
  }
  async function talk(key, words, start) {
    if (talks.has(key)) return;
    const my = token, call = `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, ctrl = new AbortController();
    talks.set(key, { ctrl, call }); delete talkNote[key];
    paintTalks();
    const body = { ...(key === "day" ? {} : { at: Number(key) }), ...(start ? { start: true } : { words }) };
    const r = await API().talk(game.id, round.id, body, API().newKey(), call, ctrl.signal);
    talks.delete(key);
    if (my !== token) return;
    if (r.ok) { take(r.data); if (!start) delete drafts[key]; }
    else {
      talkNote[key] = ctrl.signal.aborted || API().kind(r.problem) === "stopped" ? T.stopped : (r.problem.detail || r.problem.title);
      const again = await API().round(game.id, round.id); if (again.ok && my === token) take(again.data); // his words are kept
    }
    paintTalks();
  }
  function stopTalk(key) {
    const c = talks.get(key); if (!c) return;
    c.ctrl.abort();
    fetch("/api/reviews/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ call: c.call }), cache: "no-store" }).catch(() => {});
  }

  // ---- the events
  document.addEventListener("click", async (e) => {
    if (!shown || !round) return;
    const t = e.target.closest && e.target.closest("#simulatorBody .sd button");
    if (!t || t.getAttribute("aria-disabled") === "true") return;
    if (t.id === "sdPlay") return play();
    if (t.id === "sdStep") return moveTo(nextCandle());
    if (t.id === "sdPlace") return place();
    if (t.id === "sdNext") { const rid = await root.SimulatorRound.open(game.id); if (rid && root.SimulatorView) { history.pushState({ nx: 1 }, "", `/simulator/${game.id}/rounds/${rid}`); SimulatorView.route(); } return; }
    if (t.dataset.tf) { tf = t.dataset.tf; for (const b of t.parentElement.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === t)); if (chart) chart.load(market(), tf, { until: round.moment }); return; }
    if (t.dataset.talkStop) return stopTalk(t.dataset.talkStop);
    if (t.dataset.talkStart) return talk(t.dataset.talkStart, null, true);
  });
  document.addEventListener("change", (e) => {
    if (!shown || !round) return;
    if (e.target.id === "sdSpeed") speed = Number(e.target.value) || 1;
    if (e.target.id === "sdJump" && e.target.value) { const to = Number(e.target.value); e.target.value = ""; moveTo(to); }
  });
  document.addEventListener("input", (e) => { // his unsent words, kept through the repaints of every candle
    const f = e.target.closest && e.target.closest("#simulatorBody .sd-talk-form");
    if (f) drafts[f.dataset.talk] = e.target.value;
  });
  document.addEventListener("submit", (e) => {
    if (!shown || !round || !e.target.dataset || !e.target.dataset.talk) return;
    e.preventDefault();
    const key = e.target.dataset.talk, box = $(`sdTalk-${key}`), words = box ? box.value.trim() : "";
    if (words) talk(key, words, false);
  });
  document.addEventListener("keydown", (e) => { // Shift+Right a candle, as on the Chart page, never while typing
    if (!shown || !round || !document.querySelector("#simulatorBody .sd") || e.target.closest("input, textarea, select")) return;
    if (e.shiftKey && e.key === "ArrowRight") { e.preventDefault(); moveTo(nextCandle()); }
  });

  root.SimulatorDay = {
    async show(gid, rid) {
      flush(false);
      shown = true; playing = false; busy = false;
      talks.clear(); for (const k of Object.keys(talkNote)) delete talkNote[k]; for (const k of Object.keys(drafts)) delete drafts[k];
      const my = ++token, body = $("simulatorBody");
      if (body) body.innerHTML = shell();
      const [g, r] = await Promise.all([API().get(gid), API().round(gid, rid)]);
      if (my !== token) return;
      if (!g.ok || !r.ok) { if (body) body.innerHTML = emptyState(g.status === 404 || r.status === 404 ? T.notFound : T.offline); return; }
      game = g.data; round = r.data;
      const tfs = game.config.chart.timeframes; if (!tfs.includes(tf)) tf = tfs.includes("15m") ? "15m" : tfs[0];
      const sel = $("sdSpeed"); if (sel) sel.value = String(speed);
      const t = $("sdTitle"); if (t) t.textContent = `${game.config.goal.name}, day ${game.rounds}`;
      paintHead(); makeChart(); paintPos(); paintDay();
      const d = document.querySelector("#simulatorBody .sd"); if (d) d.removeAttribute("aria-busy");
      if (root.setTitle) setTitle(`${game.config.goal.name}, day ${game.rounds}`, "Simulator");
    },
    hide() { flush(false); shown = false; playing = false; token++; talks.clear(); if (chart) { chart.destroy(); chart = null; } },
    get chart() { return chart; },
  };
})(typeof window !== "undefined" ? window : globalThis);
