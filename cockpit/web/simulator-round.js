// The round's screen (docs/simulator-level1-plan.md step 3): a blind day of a locked game, on the Chart's own chart
// (NexusChart, blind: no date on its axis or its crosshair). Its candles come from the round's route (CandleClient sends a
// "round:<game>:<round>" market there), which sends nothing after the round's moment. The moment moves forward only: to the
// end of the candle on screen, or to the next checkpoint, each a request the server keeps, so a reload comes back where he
// was. At /simulator/<game>/rounds/<round>.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(root.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const API = () => root.SimulatorApi;
  const MIN = 60000;
  const TF_MS = { "1m": MIN, "5m": 5 * MIN, "15m": 15 * MIN, "1h": 60 * MIN, "4h": 240 * MIN, "1d": 1440 * MIN, "1w": 10080 * MIN };
  const TF_NAME = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "1H", "4h": "4H", "1d": "D", "1w": "W" };
  // the game's checkpoints on the sessions' clock (web/killzones.js: per date, the US and European clock changes included)
  const CHECKS = { london: "London", after_london: "Out1", ny_am: "NYAM", ny_midday: "Out2", ny_pm: "NYPM" };
  const NOT_FOUND = { icon: "sim", title: "No such day", text: "This game dealt no day at this address.", action: { label: "Open the Simulator", href: "/simulator" } };
  const OFFLINE = { icon: "sim", title: "The day could not be read", text: "Check that the Cockpit is running, then reload.", action: { label: "Open the Simulator", href: "/simulator" } };
  let chart = null, game = null, round = null, tf = "15m", busy = false, shown = false, token = 0;

  const clock = (ms) => (root.NexusKillzones ? NexusKillzones.berlinTime(ms) : "");
  const market = () => `round:${game.id}:${round.id}`;
  function checkpoints() {
    const day = root.NexusKillzones ? NexusKillzones.day(round.moment) : [];
    return game.config.windows.checkpoints
      .map((k) => day.find((w) => w.sess === CHECKS[k]))
      .filter((w) => w && w.start <= round.end)
      .map((w) => ({ name: w.name, at: w.start }));
  }
  const nextStop = () => checkpoints().find((c) => c.at > round.moment) || { at: round.end, name: "The day's end" };

  // the buttons say they wait with aria-disabled, never disabled: a disabled button drops the keyboard's focus to the page
  function paintState() {
    const t = $("simRoundTime"); if (t) t.textContent = clock(round.moment);
    const done = round.moment >= round.end, next = nextStop();
    const wait = waiting();
    for (const id of ["simRoundStep", "simRoundNext"]) { const b = $(id); if (b) b.setAttribute("aria-disabled", String(done || busy || wait)); }
    const n = $("simRoundNextName"); if (n) n.textContent = done ? "The day is over" : wait ? "Your read first" : `To ${next.name}, ${clock(next.at)}`;
    const list = $("simRoundChecks");
    if (list) list.innerHTML = checkpoints().map((c) => `<li${c.at <= round.moment ? ' class="is-past"' : ""}${c.at === next.at && !done ? ' aria-current="step"' : ""}><div><b>${esc(c.name)}</b><span class="k">${esc(clock(c.at))}</span></div></li>`).join("");
  }

  // a load of the chart that failed: the server's own words, and a way on (2026-11-21, a fresh review: an empty chart said nothing)
  function onStatus(s) {
    const box = $("simRoundNote"); if (!box) return;
    if (!s || !s.error) { if (!s || s.loading === false) box.hidden = true; return; }
    const words = String(s.title || s.text || "").replace(/^round:\S+\s+\S+:\s*/, "") || "The day's candles did not load.";
    const noPrice = /no price at 07:00|no candle in the day before 07:00/i.test(words);
    box.innerHTML = `<p>${esc(words)}</p><div class="sim-actions"><button type="button" class="btn" id="simRoundRetry">Try again</button>${noPrice ? '<button type="button" class="btn primary" id="simRoundAnother">Deal another day</button>' : ""}</div>`;
    box.hidden = false;
    box._retry = s.retry;
  }

  function paint() {
    const body = $("simulatorBody"); if (!body) return;
    const tfs = game.config.chart.timeframes;
    if (!tfs.includes(tf)) tf = tfs.includes("15m") ? "15m" : tfs[0];
    body.innerHTML = `<div class="rp-head sim-head"><h2>A blind day</h2><span class="pill" id="simRoundTime" role="status" aria-live="polite"></span></div>`
      + `<div class="sim-round"><div class="sim-round-bar">`
      + `<div class="review-seg" role="group" aria-label="Timeframe">${tfs.map((x) => `<button type="button" data-tf="${esc(x)}" aria-pressed="${x === tf}">${esc(TF_NAME[x] || x)}</button>`).join("")}</div>`
      + `<button type="button" class="btn" id="simRoundStep">Close this candle</button>`
      + `<button type="button" class="btn primary" id="simRoundNext"><span id="simRoundNextName"></span></button>`
      + `</div><div class="sim-round-note" id="simRoundNote" role="alert" hidden></div>`
      + `<div class="sim-round-chart" id="simRoundChart" role="img" aria-label="The day's chart, up to its moment"></div>`
      + `<ol class="sim-round-checks" id="simRoundChecks" aria-label="The day's checkpoints"></ol>`
      + `<section class="rp-card sim-read" id="simRead" aria-labelledby="simReadH" hidden></section>`
      + `<section class="rp-card sim-tools" id="simTools" aria-labelledby="simToolsH"></section></div>`;
    paintState();
    if (chart) chart.destroy();
    chart = root.NexusChart.create($("simRoundChart"), { blind: true, onStatus });
    chart.load(market(), tf, { until: round.moment });
    watchViews();
    paintRead();
    paintTools();
  }

  // ---- level 2, reading (docs/simulator-level2-plan.md step 1): at 07:00 and at each checkpoint a level 2 day waits for his
  // read, the side he leans to, how sure he is and his words. A read is kept as given. The tools show after it, never before:
  // the chart's facts first would lead his read
  const SIDE_NAME = { up: "Up", down: "Down", neither: "Neither" };
  const SURE_NAMES = { 2: ["Unsure", "Sure"], 3: ["Unsure", "Fairly sure", "Sure"], 5: ["Guessing", "Unsure", "Fairly sure", "Sure", "Certain"] };
  const sureName = (n) => (SURE_NAMES[game.config.mastery.confidence_steps] || [])[n - 1] || String(n);
  const reading = () => (round.level || 1) >= 2;
  const leanAt = (at) => (round.leans || []).find((x) => x.at === at);
  function waiting() { return !!round && reading() && round.moment < round.end && (round.stops || []).includes(round.moment) && !leanAt(round.moment); }
  let leaning = false, draft = { at: null, side: "", sure: 0, words: "" }; // what he has picked so far at this stop
  function paintRead() {
    const box = $("simRead"); if (!box) return;
    if (!reading()) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    const at = round.moment, first = (round.stops || [])[0] === at;
    if (draft.at !== at) draft = { at, side: "", sure: 0, words: "" };
    if (waiting()) {
      const steps = game.config.mastery.confidence_steps, seg = (name, items, key, on) => `<div class="review-seg" role="group" aria-label="${esc(name)}">${items.map(([v, label]) => `<button type="button" data-${key}="${esc(v)}" aria-pressed="${String(on === v)}">${esc(label)}</button>`).join("")}</div>`;
      box.innerHTML = `<div class="rp-card-h"><h3 id="simReadH" tabindex="-1">${first ? "Your plan for the day" : `Your read at ${esc(clock(at))}`}</h3><p class="k">${first ? "The story from the weekly down, the side you lean to and why. It is kept as you give it." : "Has the story changed? The side you lean to now, and what you are waiting for. It is kept as you give it."}</p></div>`
        + `<form class="sim-form sim-read-form" id="simReadForm" aria-describedby="simReadErr" novalidate>`
        + `<fieldset class="sim-field" id="simReadSide"><legend>The side you lean to</legend>${seg("The side you lean to", Object.entries(SIDE_NAME), "side", draft.side)}</fieldset>`
        + `<fieldset class="sim-field" id="simReadSure"><legend>How sure you are</legend>${seg("How sure you are", Array.from({ length: steps }, (_, i) => [i + 1, sureName(i + 1)]), "sure", draft.sure)}</fieldset>`
        + `<div class="sim-field"><label for="simReadWords">${first ? "The story and why you lean that way" : "What you are waiting for (you may leave it empty)"}</label><textarea id="simReadWords" rows="3" maxlength="1000" aria-describedby="simReadErr"${first ? " required" : ""}>${esc(draft.words)}</textarea></div>`
        + `<p class="sim-err" id="simReadErr" role="alert"></p>`
        + `<div class="sim-actions"><button type="submit" class="btn primary" id="simReadGive">Give my read</button></div></form>`;
      return;
    }
    const given = round.leans || [];
    box.innerHTML = `<div class="rp-card-h"><h3 id="simReadH" tabindex="-1">Your reads today</h3><p class="k">${given.length ? "Kept as you gave them." : "Your read is asked at 07:00 and at each checkpoint."}</p></div>`
      + (given.length ? `<ol class="sim-read-list">${given.map((x) => `<li><b>${esc(clock(x.at))}</b> <span>${esc(SIDE_NAME[x.side] || x.side)}, ${esc(sureName(x.sure).toLowerCase())}</span>${x.words ? `<p>${esc(x.words)}</p>` : ""}${mirrorLine(x)}</li>`).join("")}</ol>` : "");
  }
  // what the mirror read at this stop before his read, written then and shown only now (docs/simulator-level2-plan.md step 2)
  function mirrorLine(x) {
    const m = (round.predictions || []).find((y) => y.at === x.at);
    if (!m) return "";
    const pct = Math.round((m.p[m.side] || 0) * 100), same = m.side === x.side, near = m.near && m.near[0], reads = Number(m.reads) || 0;
    const so = reads === 1 ? "your one read so far" : `your ${reads} reads so far`;
    const why = m.basis === "neighbours" && near ? `It weighed your read at ${clock(near[1])} ${near[0] === round.id ? "earlier today" : "on another day"} most.`
      : !reads ? "You had no reads yet, so every side was even."
      : m.basis === "no facts" ? `The chart's facts could not be read here, so it went by the sides of ${so}.`
      : `It went by the sides of ${so}.`;
    return `<p class="k sim-mirror" data-same="${same}">The mirror read ${esc((SIDE_NAME[m.side] || m.side).toLowerCase())} before you, ${pct} percent. ${same ? "The same as yours." : "Not the same as yours."} ${esc(why)}</p>`;
  }

  function readError(text, focusId) {
    const e = $("simReadErr"); if (e) e.textContent = text;
    const f = focusId && $(focusId);
    if (f) { f.setAttribute("aria-invalid", "true"); const first = f.querySelector("button, textarea") || f; first.focus(); }
  }
  async function giveRead() {
    if (leaning || !waiting()) return;
    const at = round.moment, first = round.stops[0] === at, w = $("simReadWords"), words = w ? w.value.trim() : "";
    if (!draft.side) return readError("Pick the side you lean to.", "simReadSide");
    if (!draft.sure) return readError("Say how sure you are.", "simReadSure");
    if (first && !words) return readError("Write the story and why you lean that way.", "simReadWords");
    const my = token, give = $("simReadGive");
    leaning = true;
    if (give) give.setAttribute("aria-disabled", "true");
    const r = await API().lean(game.id, round.id, { side: draft.side, sure: draft.sure, words, at }, API().newKey());
    leaning = false;
    if (my !== token) return;
    if (!r.ok) {
      if (give) give.removeAttribute("aria-disabled");
      const kind = API().kind(r.problem);
      if (kind === "moment-moved" || kind === "already-leaned") { if (root.toast) toast(r.problem.detail || r.problem.title, true); return reread(my); }
      readError(r.problem.detail || r.problem.title, null);
      if (give) give.focus();
      return;
    }
    round.leans = [...(round.leans || []), { at, side: draft.side, sure: draft.sure, words }];
    if (r.data && r.data.prediction) round.predictions = [...(round.predictions || []).filter((y) => y.at !== at), r.data.prediction];
    paintState(); paintRead(); paintTools();
    const h = $("simReadH"); if (h) h.focus();
  }

  // ---- level 1, the tools (docs/simulator-level1-plan.md step 4): at each checkpoint, what each unit reads on the timeframe on
  // screen, from the entry read (engine/entry-state.js) on the round's own candles, closed by the moment only. He marks it,
  // once a unit, timeframe and moment, and the mark carries the moment it was read at (the server refuses another).
  const R = () => root.SimulatorReads;
  const atCheckpoint = () => checkpoints().some((c) => c.at === round.moment);
  const priceWords = () => (game.config.blindness.prices_as_percent ? R().percent : (p) => String(Number(p.toPrecision(6))));
  const READ_CANDLES = 1000; // the chart's own window: structure depends on where its series starts
  let readings = {}, readAt = null; // unit -> the sentence shown, and the moment it was read at
  const inFlight = new Set(); // the units whose mark is on its way: one click, one mark
  const head = (moment, onTf) => `<div class="rp-card-h"><h3 id="simToolsH">The tools at ${esc(clock(moment))}, on ${esc(TF_NAME[onTf] || onTf)}</h3><p class="k">What each one reads now. Mark it right, or say what you read.</p></div>`;
  async function paintTools() {
    const box = $("simTools"); if (!box || !R()) return;
    const my = token, moment = round.moment, onTf = tf;
    readings = {}; readAt = null;
    if (round.moment >= round.end) { // the day is over: no more reading, the way back to the path
      box.innerHTML = `<div class="rp-card-h"><h3 id="simToolsH">The day is over</h3><p class="k">Its marks are kept. Your path says what comes next.</p></div><div class="sim-actions"><a class="btn primary" href="/simulator/${esc(game.id)}">Back to your path</a></div>`;
      return;
    }
    if (!atCheckpoint()) {
      box.innerHTML = `<div class="rp-card-h"><h3 id="simToolsH">The tools</h3><p class="k">They are read at each checkpoint. Run to the next one to read them.</p></div>`;
      return;
    }
    if (waiting()) { // the chart's facts never lead his read
      box.innerHTML = `<div class="rp-card-h"><h3 id="simToolsH">The tools</h3><p class="k">They show once your read is given.</p></div>`;
      return;
    }
    box.innerHTML = head(moment, onTf) + '<p class="k" aria-busy="true">Reading the chart.</p>';
    let frame = null, price = null, failed = "";
    try {
      const ms = TF_MS[onTf];
      const got = await CandleClient.get(market(), onTf, moment - READ_CANDLES * ms, moment, true, true);
      price = got.bars.length ? got.bars[got.bars.length - 1].close : null;
      frame = root.NexusEntryState.stateAt({ [onTf]: got.bars }, moment, price)[onTf] || null;
    } catch (e) { failed = e.message || "The candles did not load."; }
    if (my !== token || moment !== round.moment || onTf !== tf) return; // the day moved on, or another timeframe: not this one
    if (failed) { // a failed read is never shown as a fact, and never marked (a fresh review, 2026-11-21)
      box.innerHTML = head(moment, onTf) + `<p role="alert">${esc(failed)}</p><div class="sim-actions"><button type="button" class="btn" id="simToolsRetry">Read again</button></div>`;
      return;
    }
    readAt = moment;
    const at = priceWords(), marked = new Set(round.marked || []);
    box.innerHTML = head(moment, onTf) + `<ul class="sim-tools-list">${R().UNITS.map((u) => {
      const w = (readings[u] = R().words(u, frame, TF_NAME[onTf] || onTf, at, price));
      const name = R().NAMES[u];
      const done = marked.has(`${u}@${onTf}`), nothing = !R().isReading(u, frame);
      return `<li data-unit="${u}"><div class="sim-tool"><b>${esc(name)}</b><p>${esc(w)}</p>`
        + (nothing ? '<p class="k">Nothing to mark here yet.</p>' : done ? '<p class="k sim-tool-done">Marked.</p>'
          : `<div class="sim-actions"><button type="button" class="btn" data-mark="right" aria-label="${esc(name)}: right">Right</button><button type="button" class="btn" data-mark="wrong" aria-label="${esc(name)}: wrong" aria-expanded="false" aria-controls="simWhyBox-${u}">Wrong</button></div>`
          + `<form class="sim-tool-why" id="simWhyBox-${u}" data-unit="${u}" hidden novalidate><label class="sim-label" for="simWhy-${u}">What you read</label><input type="text" id="simWhy-${u}" maxlength="280" autocomplete="off" required><button type="submit" class="btn primary" aria-label="${esc(name)}: save what you read">Save</button></form>`)
        + "</div></li>";
    }).join("")}</ul>`;
  }
  async function mark(unit, verdict, note) {
    if (inFlight.has(unit) || readAt == null || !readings[unit]) return;
    if (verdict === "wrong" && !note) { const i = $(`simWhy-${unit}`); if (i) { i.setAttribute("aria-invalid", "true"); i.focus(); } return; }
    const my = token, moment = readAt, onTf = tf, li = document.querySelector(`#simTools li[data-unit="${unit}"] .sim-tool`);
    inFlight.add(unit);
    if (li) li.querySelectorAll("button").forEach((b) => b.setAttribute("aria-disabled", "true"));
    const r = await API().read(game.id, round.id, { unit, tf: onTf, shown: readings[unit], verdict, note: note || "", at: moment }, API().newKey());
    inFlight.delete(unit);
    if (my !== token) return;
    if (!r.ok) {
      if (root.toast) toast(r.problem.detail || r.problem.title, true);
      const kind = API().kind(r.problem);
      if (kind === "moment-moved" || kind === "already-marked") return reread(my); // the page held an old picture: read the round again
      if (li) li.querySelectorAll("button").forEach((b) => b.removeAttribute("aria-disabled"));
      return;
    }
    if (moment === round.moment) round.marked = [...new Set([...(round.marked || []), `${unit}@${onTf}`])];
    if (li) { li.querySelectorAll(".sim-actions, .sim-tool-why").forEach((x) => x.remove()); li.insertAdjacentHTML("beforeend", '<p class="k sim-tool-done" tabindex="-1">Marked.</p>'); li.querySelector(".sim-tool-done").focus(); }
  }

  // what is on his screen on 1H or lower becomes seen (docs/simulator.md, Seen): the stretch the chart shows is sent a second
  // after he stops scrolling, never past the moment (a review, 2026-11-21: only the dealt date was seen)
  const VIEW_TFS = new Set(["1m", "5m", "15m", "1h"]);
  let viewTimer = 0, lastView = "";
  function watchViews() {
    if (!chart || !chart.chart) return;
    chart.chart.timeScale().subscribeVisibleTimeRangeChange((range) => {
      clearTimeout(viewTimer);
      const onTf = tf; // the timeframe this stretch belongs to, kept now: a switch in the second after never relabels it
      if (!range || !VIEW_TFS.has(onTf)) return;
      viewTimer = setTimeout(() => {
        if (onTf !== tf) return; // another timeframe since: its own stretch comes with its own change
        if (!chart || !round) return;
        const to = Math.min(Math.round(range.to * 1000), round.moment), from = Math.max(Math.round(range.from * 1000), to - 59 * 86400000);
        const key = `${round.id}|${onTf}|${from}|${to}`;
        if (from > to || key === lastView) return;
        lastView = key;
        API().view(game.id, round.id, { tf: onTf, from, to }, API().newKey());
      }, 1000);
    });
  }

  // read the round again from the server: after a move that failed, the page may hold an old moment
  async function reread(my) {
    const r = await API().round(game.id, round.id);
    if (my !== token || !r.ok) return;
    round = r.data; paintState();
    if (chart) chart.load(market(), tf, { until: round.moment, keepView: true });
    paintRead();
    paintTools();
  }

  async function move(to) {
    if (busy || to <= round.moment || round.moment >= round.end) return;
    const my = token;
    busy = true; paintState();
    const r = await API().move(game.id, round.id, Math.min(to, round.end), API().newKey());
    if (my !== token) return; // another day is on screen now: this answer is not its
    busy = false;
    if (!r.ok) { if (root.toast) toast(r.problem.detail || r.problem.title, true); paintState(); return reread(my); }
    round = r.data;
    paintState();
    if (chart) chart.load(market(), tf, { until: round.moment, keepView: true });
    paintRead();
    paintTools();
    if (waiting()) { const h = $("simReadH"); if (h) h.focus(); } // the buttons now wait: the keyboard goes to what they wait for
  }

  // this day ends here (its moment to 23:59) and the next is dealt: the way on from a day with no price at its open
  async function another() {
    const my = token, gid = game.id;
    await move(round.end);
    if (my !== token) return;
    const rid = await root.SimulatorRound.open(gid);
    if (rid && root.SimulatorView) { history.pushState({ nx: 1 }, "", `/simulator/${gid}/rounds/${rid}`); SimulatorView.route(); }
  }

  document.addEventListener("click", (e) => {
    if (!shown || !round) return;
    const t = e.target.closest && e.target.closest("#simulatorBody button");
    if (!t) return;
    if (t.getAttribute("aria-disabled") === "true") return;
    if (t.dataset.tf) {
      tf = t.dataset.tf;
      try { sessionStorage.setItem(`nexusRoundTf:${round.id}`, tf); } catch (err) { /* storage blocked: kept for this page */ }
      for (const b of t.parentElement.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === t));
      if (chart) chart.load(market(), tf, { until: round.moment, keepView: true });
      paintTools();
      return;
    }
    if (t.id === "simToolsRetry") return paintTools();
    if (t.dataset.side || t.dataset.sure) {
      if (t.dataset.side) draft.side = t.dataset.side; else draft.sure = Number(t.dataset.sure);
      for (const b of t.parentElement.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === t));
      const f = t.closest("fieldset"); if (f) f.removeAttribute("aria-invalid");
      const e = $("simReadErr"); if (e) e.textContent = "";
      return;
    }
    if (t.dataset.mark) {
      const li = t.closest("li[data-unit]"), unit = li && li.dataset.unit;
      if (!unit) return;
      if (t.dataset.mark === "right") return mark(unit, "right");
      if (t.dataset.mark === "wrong") { const why = li.querySelector(".sim-tool-why"), open = why.hidden; why.hidden = !open; t.setAttribute("aria-expanded", String(open)); if (open) why.querySelector("input").focus(); return; }
    }
    // the candle on screen closes: the moment goes to its end (from mid candle after a checkpoint, never a whole candle more)
    if (t.id === "simRoundStep") { const ms = TF_MS[tf]; return move(Math.min(Math.floor(round.moment / ms) * ms + ms, nextStop().at)); } // never past the next checkpoint (a review, 2026-11-21)
    if (t.id === "simRoundNext") return move(nextStop().at);
    if (t.id === "simRoundRetry") { const b = $("simRoundNote"); if (b && b._retry) b._retry(); return; }
    if (t.id === "simRoundAnother") return another();
  });

  // a line being typed is no longer the empty one the page flagged
  document.addEventListener("input", (e) => {
    if (e.target.matches && e.target.matches("#simTools .sim-tool-why input") && e.target.value.trim()) e.target.removeAttribute("aria-invalid");
    if (e.target.id === "simReadWords") { draft.words = e.target.value; if (e.target.value.trim()) e.target.removeAttribute("aria-invalid"); }
  });
  // a wrong mark's line, saved with its button or with Enter
  document.addEventListener("submit", (e) => {
    if (e.target.id === "simReadForm") { e.preventDefault(); return giveRead(); }
    const f = e.target.closest && e.target.closest("#simTools form.sim-tool-why");
    if (!f) return;
    e.preventDefault();
    mark(f.dataset.unit, "wrong", f.querySelector("input").value.trim());
  });

  root.SimulatorRound = {
    async show(gid, rid) {
      shown = true;
      const my = ++token;
      busy = false;
      const body = $("simulatorBody");
      if (body) body.innerHTML = '<div aria-busy="true" class="sim-loading"><span class="skel-bar" style="width:30%;height:22px"></span><span class="skel-bar" style="width:100%;height:360px"></span></div>';
      const [g, r] = await Promise.all([API().get(gid), API().round(gid, rid)]);
      if (!shown || my !== token) return; // left, or another day opened meanwhile
      if (!g.ok || !r.ok) { if (body) body.innerHTML = emptyState(g.status === 404 || r.status === 404 ? NOT_FOUND : OFFLINE); return; }
      game = g.data; round = r.data;
      // the timeframe he was reading on comes back after a reload (his marks are kept per timeframe)
      try { const kept = sessionStorage.getItem(`nexusRoundTf:${round.id}`); if (kept && game.config.chart.timeframes.includes(kept)) tf = kept; } catch (err) { /* storage blocked */ }
      paint();
    },
    hide() { shown = false; token++; if (chart) { chart.destroy(); chart = null; } },
    get chart() { return chart; }, // the tests read the chart's time labels from it
    // the game's open day, or a new one dealt: the path's Continue. A failed read deals nothing (a dealt date is seen for good)
    async open(gid) {
      const list = await API().rounds(gid);
      if (!list.ok) { if (root.toast) toast(list.problem.detail || list.problem.title, true); return ""; }
      const open = (list.data.rounds || []).filter((x) => x.moment < x.end).pop();
      if (open) return open.id;
      const d = await API().deal(gid, API().newKey());
      if (!d.ok) { if (root.toast) toast(d.problem.detail || d.problem.title, true); return ""; }
      return d.data.id;
    },
  };
})(window);
