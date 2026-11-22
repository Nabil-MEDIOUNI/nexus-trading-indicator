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
    const wait = waiting(), ask = !!toAnswer();
    for (const id of ["simRoundStep", "simRoundNext"]) { const b = $(id); if (b) b.setAttribute("aria-disabled", String(done || busy || wait || ask)); }
    const n = $("simRoundNextName"); if (n) n.textContent = done ? "The day is over" : wait ? "Your read first" : ask ? "Your answers first" : `To ${next.name}, ${clock(next.at)}`;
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
      + `<section class="rp-card sim-pos" id="simPos" aria-labelledby="simPosH" hidden></section>`
      + `<section class="rp-card sim-tools" id="simTools" aria-labelledby="simToolsH"></section></div>`;
    paintState();
    if (chart) chart.destroy();
    chart = root.NexusChart.create($("simRoundChart"), { blind: true, onStatus });
    placingOn = null;
    watchPlacing();
    chart.load(market(), tf, { until: round.moment });
    watchViews();
    paintRead();
    paintPos();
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
    return `<p class="k sim-mirror" data-same="${same}">The mirror read ${esc((SIDE_NAME[m.side] || m.side).toLowerCase())} before you, ${pct}%. ${same ? "The same as yours." : "Not the same as yours."} ${esc(why)}</p>`;
  }

  // ---- level 3, deciding (docs/simulator-level3-plan.md step 5): on a day dealt on level 3 he places a position at the price
  // of the moment. With the mouse on the chart: a side, then a click for the stop and one for the target, their lines dragged
  // to move them. With the keyboard or a phone: the same three values in the form. Both are the same draft. Its lines stay on
  // the chart while it is open, and its result shows once the day has passed its exit (the server never sends it sooner)
  const positioned = () => !!round && (round.level || 1) >= 3;
  const openPos = () => (round.positions || []).find((p) => !p.result);
  let posDraft = { key: "", side: "", stop: "", target: "", tools: [], why: "", sure: 0 }, posPrice = null, posBusy = false, posPaint = 0, posNote = null;
  let dragging = null, grab = false, placingOn = null;
  // a price as the chart shows it: 2 decimals on the percent scale, about 5 figures of a real price, so a coin under one cent
  // keeps its stop (a review, B3: 0.0815 was cut to 0.08, a PEPE price to 0). Never the 1e-7 form
  function priceText(v, percent) {
    if (!(v > 0) || !isFinite(v)) return "0";
    const d = percent ? 2 : Math.min(12, Math.max(2, 4 - Math.floor(Math.log10(v))));
    return v.toFixed(d).replace(/\.?0+$/, "");
  }
  const fmt = (v) => priceText(v, !!game.config.blindness.prices_as_percent);
  const fmtR = (v) => { const x = Math.round(v * 10) / 10; return (x === 0 ? 0 : x).toFixed(1); }; // never "-0.0"
  const sideName = (s) => (s === "long" ? "Long" : "Short");
  const draftKey = () => `${round.id}|${round.moment}`; // a draft belongs to its day and its moment (a review, N5)
  function resultWords(x) {
    const gap = x.gap ? " (played over a gap in the prices: left out of your results)" : ""; // a review, N7
    if (x.exit === "target") return `Target, ${fmtR(x.R)} R${gap}`;
    if (x.exit === "stop") return `Stop, ${fmtR(x.R)} R${gap}`;
    if (x.exit === "no trade") return `No trade: the first price was already beyond the ${x.why === "fill beyond the target" ? "target" : "stop"}`;
    return "Still open after the weeks played, no R";
  }
  // the close of the game's finest timeframe at the moment: its candle still forming is built from the minutes before the
  // moment, so its close is the last minute's close, the price the server enters at (a game need not have the 1 minute chart)
  async function priceNow() {
    const my = token, moment = round.moment;
    try {
      const fine = game.config.chart.timeframes.slice().sort((x, y) => (TF_MS[x] || 9e15) - (TF_MS[y] || 9e15))[0];
      const got = await CandleClient.get(market(), fine, moment - 30 * (TF_MS[fine] || 60000), moment, true, true);
      const b = (got && got.bars) || [];
      return my === token && moment === round.moment && b.length ? b[b.length - 1].close : null;
    } catch (e) { return null; }
  }
  // the draft's lines while he chooses: the price now, his stop, his target
  function drawDraft() {
    if (!chart || !chart.setLevels || !positioned() || openPos() || !$("simPosForm")) return;
    const l = [];
    if (posDraft.side && posPrice) l.push({ price: posPrice, kind: "entry", title: "Now" });
    if (Number(posDraft.stop)) l.push({ price: Number(posDraft.stop), kind: "stop", title: "Stop" });
    if (Number(posDraft.target)) l.push({ price: Number(posDraft.target), kind: "target", title: "Target" });
    chart.setLevels(l);
  }
  function setDraft(kind, price) {
    if (!(price > 0)) return;
    posDraft[kind] = fmt(price);
    const i = $(kind === "stop" ? "simPosStop" : "simPosTarget");
    if (i) { i.value = posDraft[kind]; i.removeAttribute("aria-invalid"); }
    planLine(); drawDraft();
  }
  // the chart takes the draft. A click (a press released where it started) sets the stop, the next the target, a line near the
  // pointer is dragged. Only with the mouse or a pen, inside the price pane, while the form is up and a side is picked: a
  // drag still pans, a finger still scrolls and its values go in the form, the price axis and a lower pane keep their own
  // use (a review, N1). Listened to before the chart's own handlers
  function watchPlacing() {
    const el = $("simRoundChart");
    if (!el || placingOn === el) return;
    placingOn = el;
    // measured inside the box's border, where the chart's own coordinates start (a review: every click landed 1 px low)
    const yOf = (e) => e.clientY - el.getBoundingClientRect().top - el.clientTop;
    const inPane = (e) => {
      const r = el.getBoundingClientRect(), x = e.clientX - r.left - el.clientLeft, y = e.clientY - r.top - el.clientTop;
      const axis = chart && chart.priceScaleWidth ? chart.priceScaleWidth() : 0, high = chart && chart.mainPaneHeight ? chart.mainPaneHeight() : r.height;
      return x >= 0 && x < el.clientWidth - axis && y >= 0 && y < high;
    };
    const near = (y) => ["target", "stop"].find((k) => { const v = Number(posDraft[k]), ly = v && chart ? chart.yOfPrice(v) : null; return ly != null && Math.abs(ly - y) <= 8; }) || null;
    const ready = () => !!chart && positioned() && !openPos() && !!$("simPosForm") && !!posDraft.side && !posBusy && !posWaiting() && posPrice != null;
    const end = () => { dragging = null; grab = false; };
    let press = null;
    el.addEventListener("pointerdown", (e) => {
      press = null;
      if (e.button !== 0 || e.pointerType === "touch" || !ready() || !inPane(e)) return;
      const hit = near(yOf(e));
      if (hit) {
        dragging = hit; grab = true;
        e.stopPropagation(); e.preventDefault();
        if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
        return;
      }
      press = { x: e.clientX, y: e.clientY }; // set on its release, if it did not move: a drag is the chart's pan
    }, true);
    el.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      e.stopPropagation(); e.preventDefault();
      const high = chart.mainPaneHeight ? chart.mainPaneHeight() : el.clientHeight; // held inside the price pane while dragged
      setDraft(dragging, chart.priceOf(Math.min(Math.max(yOf(e), 0), high - 1)));
    }, true);
    el.addEventListener("pointerup", (e) => {
      if (dragging) return end();
      const at = press; press = null;
      if (!at || !ready() || !inPane(e) || Math.hypot(e.clientX - at.x, e.clientY - at.y) > 4) return;
      const price = chart.priceOf(yOf(e));
      if (!Number(posDraft.stop)) setDraft("stop", price);
      else if (!Number(posDraft.target)) setDraft("target", price);
    }, true);
    el.addEventListener("pointercancel", () => { press = null; end(); }, true);
    el.addEventListener("lostpointercapture", end, true); // released outside the chart: never a grab left on (a review, N2)
    for (const ev of ["mousedown", "mousemove", "touchstart", "touchmove"]) el.addEventListener(ev, (e) => { if (grab) e.stopPropagation(); }, true);
  }
  async function paintPos() {
    const box = $("simPos"); if (!box) return;
    const mine = ++posPaint; // a slower paint of an earlier moment never writes over a newer one (a review, N3)
    if (!positioned()) { box.hidden = true; box.innerHTML = ""; box.removeAttribute("aria-busy"); box.inert = false; if (chart && chart.setLevels) chart.setLevels([]); return; }
    if (posDraft.key !== draftKey()) posDraft = { key: draftKey(), side: "", stop: "", target: "", tools: [], why: "", sure: 0 };
    // from the move until this moment's own price is in, the panel is busy: no price of the moment before, no Place, no
    // click on the chart (the 07:30 price was still up, Place live, while 07:45 was asked: found by the browser test)
    box.setAttribute("aria-busy", "true");
    delete box.dataset.price;
    posPrice = null;
    const was = $("simPosPlace"); if (was) was.setAttribute("aria-disabled", "true");
    // nothing of the moment before stays readable or usable: no price, plan, R so far or line on the chart, no key or click
    // into the panel, the skip included, until this moment's content is in (a review, B1 and B2)
    box.inert = true;
    const said = $("simPosPrice"); if (said) said.textContent = `Reading the price at ${clock(round.moment)}.`;
    for (const id of ["simPosPlan", "simPosSoFar"]) { const x = $(id); if (x) x.textContent = ""; }
    if (chart && chart.setLevels) chart.setLevels([]);
    const o = openPos(), done = (round.positions || []).filter((p) => p.result);
    const head = '<div class="rp-card-h"><h3 id="simPosH" tabindex="-1">Your position</h3><p class="k">One at a time, at the price of the moment. Locked once placed.</p></div>';
    const lines = done.map((p) => [p.at, `${esc(clock(p.at))} ${sideName(p.side)}: ${esc(resultWords(p.result))}${answered(p)}${talkHtml(p, p.answers != null)}`])
      .concat((round.skips || []).map((x) => [x.at, `${esc(clock(x.at))} Skipped: ${esc(x.words)}${answered(x)}${talkHtml(x, x.answers != null && round.moment >= round.end)}`])) // his skips too, as the day's review (N10), each with his answers (a review of level 4 step 2, N4)
      .sort((a, b) => a[0] - b[0]);
    const list = lines.length ? `<ol class="sim-pos-done">${lines.map((x) => `<li>${x[1]}</li>`).join("")}</ol>` : "";
    let html, form = false;
    const asked = toAnswer();
    if (asked) {
      // the questions about his decision (level 4 step 2): answered before the day moves on or its result shows
      const d = asked.dec, what = asked.kind === "position" ? `your ${sideName(d.side).toLowerCase()}` : "your skip";
      if (askDraft.key !== `${round.id}|${d.at}`) askDraft = { key: `${round.id}|${d.at}`, list: askKept(d) };
      html = head + `<form class="sim-form sim-ask-form" id="simAskForm" novalidate>`
        + `<p class="k" id="simAskLead">About ${what} at ${esc(clock(d.at))}. Your answers are kept as you write them, and the day moves on once they are in.</p>`
        + d.questions.map((q, i) => `<div class="sim-field"><label for="simAsk${i}">${esc(q)}</label><textarea id="simAsk${i}" rows="2" maxlength="2000" aria-describedby="simAskErr">${esc(askDraft.list[i])}</textarea></div>`).join("")
        + '<p class="sim-err" id="simAskErr" role="alert"></p><div class="sim-actions"><button type="submit" class="btn primary" id="simAskGive">Give your answers</button></div></form>'
        + list;
      if (chart && chart.setLevels) chart.setLevels(o ? [{ price: o.entry, kind: "entry", title: "Entry" }, { price: o.stop, kind: "stop", title: "Stop" }, { price: o.target, kind: "target", title: "Target" }] : []);
    } else if (o) {
      const now = await priceNow();
      if (mine !== posPaint) return;
      const k = o.side === "long" ? 1 : -1, so = now == null ? "" : ` ${fmtR((k * (now - o.entry)) / Math.abs(o.entry - o.stop))} R so far.`;
      html = head + `<p id="simPosNow">${sideName(o.side)} from ${fmt(o.entry)}, stop ${fmt(o.stop)}, target ${fmt(o.target)} (${fmtR(o.target_r)} R).<span id="simPosSoFar">${so}</span> The R is measured from the fill, the first minute's open: it can differ a little from the price you saw.</p>`
        + (o.why ? `<p class="k" id="simPosWhyNow">Your why: ${esc(o.why.words)}</p>` : "")
        + answered(o) + list; // his record, kept as given
      if (chart && chart.setLevels) chart.setLevels([{ price: o.entry, kind: "entry", title: "Entry" }, { price: o.stop, kind: "stop", title: "Stop" }, { price: o.target, kind: "target", title: "Target" }]);
    } else if (round.moment >= round.end || waiting()) {
      html = head + (list || `<p class="k">${round.moment >= round.end ? "The day is over." : "Your read first, then your position."}</p>`);
      if (chart && chart.setLevels) chart.setLevels([]);
    } else if ((posNote && posNote.key === draftKey()) || skippedHere() || dayStopped()) { // no form that could only be refused
      // a skip and a day stopped by its loss are in the round itself, so a reload says them too (a review of the level, N2)
      const said = posNote && posNote.key === draftKey() ? posNote.text : skippedHere() ? SKIPPED : DAY_STOPPED;
      html = head + `<p id="simPosNote">${esc(said)}</p>` + list;
      if (chart && chart.setLevels) chart.setLevels([]);
    } else {
      const price = await priceNow();
      if (mine !== posPaint) return;
      posPrice = price;
      form = true;
      const atStop = (round.stops || []).includes(round.moment) && !(round.skips || []).some((x) => x.at === round.moment);
      html = head + '<form class="sim-form sim-pos-form" id="simPosForm" novalidate>'
        + `<p class="k" id="simPosPrice">${posPrice == null ? "No price at this moment yet." : `The price now: ${fmt(posPrice)}. Pick a side, then click the chart for your stop and again for your target, and drag a line to move it. Or type them here.`}</p>`
        + (posPrice == null ? '<div class="sim-actions"><button type="button" class="btn" id="simPosRetry">Read the price again</button></div>' : "")
        + `<fieldset class="sim-field" id="simPosSide"><legend>Side</legend><div class="review-seg" role="group" aria-label="Side"><button type="button" data-pos-side="long" aria-pressed="${posDraft.side === "long"}">Long</button><button type="button" data-pos-side="short" aria-pressed="${posDraft.side === "short"}">Short</button></div></fieldset>`
        + whyFields()
        + `<div class="sim-field"><label for="simPosStop">Stop</label><input type="number" id="simPosStop" step="any" inputmode="decimal" aria-describedby="simPosErr" value="${esc(posDraft.stop)}"></div>`
        + `<div class="sim-field"><label for="simPosTarget">Target</label><input type="number" id="simPosTarget" step="any" inputmode="decimal" aria-describedby="simPosErr" value="${esc(posDraft.target)}"></div>`
        + '<p class="k" id="simPosPlan" aria-live="polite"></p><p class="sim-err" id="simPosErr" role="alert"></p>'
        + `<div class="sim-actions"><button type="submit" class="btn primary" id="simPosPlace"${posPrice == null ? ' aria-disabled="true"' : ""}>Place</button></div></form>`
        + (atStop ? '<form class="sim-form sim-skip-form" id="simSkipForm" novalidate><div class="sim-field"><label for="simSkipWords">Or skip this checkpoint: ${asking() ? "what is missing, kept as your why with the tools and how sure" : "what is missing"}</label><input type="text" id="simSkipWords" maxlength="${asking() ? 2000 : 1000}" autocomplete="off" aria-describedby="simPosErr"></div><div class="sim-actions"><button type="submit" class="btn" id="simSkipGive">Skip</button></div></form>' : "")
        + list;
    }
    box.innerHTML = html;
    box.dataset.price = form && posPrice != null ? fmt(posPrice) : "";
    box.dataset.moment = String(round.moment); // whose content this is, as #cvTable's data-for
    box.removeAttribute("aria-busy");
    box.inert = false;
    box.hidden = false; // shown once its content is in: never an empty card that then grows (a review, N4)
    if (form) { planLine(); drawDraft(); }
  }
  // the risk and the target said in R before Place, from the price now: never a money amount
  function planLine() {
    const el = $("simPosPlan"); if (!el) return;
    const st = Number(posDraft.stop), tg = Number(posDraft.target), p = posPrice;
    if (!posDraft.side || !p || !st || !tg) { el.textContent = ""; return; }
    const k = posDraft.side === "long" ? 1 : -1, risk = k * (p - st), reward = k * (tg - p);
    el.textContent = risk > 0 && reward > 0 ? `Risk ${((100 * risk) / p).toFixed(2)}% of the price. Target ${(reward / risk).toFixed(1)} R.`
      : k === 1 ? "A long's stop is under the price and its target above it." : "A short's stop is above the price and its target under it.";
  }
  const FIELD = { "/side": "simPosSide", "/stop": "simPosStop", "/target": "simPosTarget", "/words": "simSkipWords", "/why": "simPosTools", "/why/tools": "simPosTools", "/why/words": "simPosWhy", "/why/sure": "simPosSure" };
  // his why on a level 4 day (docs/simulator-level4-plan.md step 1): the tools he used, his words, how sure he is. Kept
  // with the decision and never changed. The same tools and sureness go with a skip, its words being the skip's
  const asking = () => (round.level || 1) >= 4;
  // the decision still waiting for his answers: {kind, dec}, or null
  function toAnswer() {
    if (!round) return null;
    for (const p of round.positions || []) if ((p.questions || []).length && p.answers == null) return { kind: "position", dec: p };
    for (const x of round.skips || []) if ((x.questions || []).length && x.answers == null) return { kind: "skip", dec: x };
    return null;
  }
  let askDraft = { key: "", list: [] }, askBusy = false;
  // half written answers kept through a reload, in this tab only (a review of level 4 step 2, N5): a convenience, never the
  // record, so a blocked storage only loses the draft
  const askStore = (d) => `nexusAsk:${game.id}|${round.id}|${d.at}`;
  function askKept(d) {
    try { const v = JSON.parse(sessionStorage.getItem(askStore(d)) || "null"); if (Array.isArray(v) && v.length === d.questions.length) return v.map(String); } catch (e) { /* none kept */ }
    return d.questions.map(() => "");
  }
  function askSave() { const a = toAnswer(); if (!a) return; try { sessionStorage.setItem(askStore(a.dec), JSON.stringify(askDraft.list)); } catch (e) { /* kept in memory only */ } }
  function askForget(d) { try { sessionStorage.removeItem(askStore(d)); } catch (e) { /* nothing kept */ } }
  // ---- the lesson talk (docs/simulator-level4-plan.md step 3): under a decision whose result is shown, his words and Claude's
  // replies, kept apart from the record and never changed. A better understanding is a new version. Claude can be stopped,
  // and when it cannot answer his words stay and the line says why
  const talks = new Map(); // a decision's moment -> { ctrl, call } while Claude answers
  let talkNote = {}; // a decision's moment -> the last line about its talk (why Claude did not answer)
  function talkHtml(d, open) {
    if (!open || (round.level || 1) < 4) return "";
    const at = d.at, l = d.lesson || { version: 1, versions: [], said: [] }, busy = talks.has(at);
    const said = l.said.map((x) => `<li class="sim-talk-${x.by === "claude" ? "claude" : "him"}"><b>${x.by === "claude" ? "Claude" : "You"}</b><span>${esc(x.words)}</span></li>`).join("");
    const versions = (l.versions || []).map((v) => `<li class="sim-talk-version">Version ${v.n}, replacing version ${v.replaces}: ${esc(v.reason)}</li>`).join("");
    return `<section class="sim-talk" aria-label="The lesson talk about ${esc(clock(at))}"><h4>The lesson talk</h4>`
      + (said || versions ? `<ol class="sim-talk-list">${versions}${said}</ol>` : `<p class="k">Talk this decision through with Claude: what you saw, what you would do again.</p>`)
      + `<form class="sim-form sim-talk-form" data-talk-at="${at}" novalidate><div class="sim-field"><label for="simTalk${at}">Your words</label><textarea id="simTalk${at}" rows="2" maxlength="8000"${busy ? " disabled" : ""}></textarea></div>`
      + `<div class="sim-actions">${busy ? `<button type="button" class="btn" data-talk-stop="${at}">Stop</button>` : `<button type="submit" class="btn primary">Send</button>`}</div>`
      + `<p class="k" role="status" data-talk-status="${at}">${busy ? "Claude is answering." : esc(talkNote[at] || "")}</p></form>`
      + (l.said.length ? `<details class="sim-talk-new"><summary>Start a new version</summary><form class="sim-form" data-talk-version="${at}" novalidate><div class="sim-field"><label for="simTalkWhy${at}">Why a new version</label><input type="text" id="simTalkWhy${at}" maxlength="1000" autocomplete="off"></div><div class="sim-actions"><button type="submit" class="btn">Start it</button></div></form></details>` : "")
      + `</section>`;
  }
  async function sendTalk(at) {
    const t = $(`simTalk${at}`), words = t ? t.value.trim() : "";
    if (!words || talks.has(at)) { if (t && !words) { t.setAttribute("aria-invalid", "true"); t.focus(); } return; }
    const my = token, call = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, ctrl = new AbortController();
    talks.set(at, { ctrl, call }); delete talkNote[at];
    await paintPos();
    const r = await API().talk(game.id, round.id, { at, words }, API().newKey(), call, ctrl.signal);
    talks.delete(at);
    if (my !== token) return;
    if (r.ok) round = r.data;
    else if (ctrl.signal.aborted || API().kind(r.problem) === "stopped") talkNote[at] = "Stopped. Your words are kept, Claude's answer was not.";
    else { talkNote[at] = r.problem.detail || r.problem.title; const g2 = await API().round(game.id, round.id); if (g2.ok && my === token) round = g2.data; } // his words are kept: shown
    await paintPos(); // the status line (role=status) says how it went
  }
  function stopTalk(at) {
    const c = talks.get(at); if (!c) return;
    c.ctrl.abort();
    fetch("/api/reviews/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ call: c.call }), cache: "no-store" }).catch(() => {});
  }
  async function newVersion(at) {
    const w = $(`simTalkWhy${at}`), reason = w ? w.value.trim() : "";
    if (!reason) { if (w) { w.setAttribute("aria-invalid", "true"); w.focus(); } return; }
    const my = token, r = await API().talkVersion(game.id, round.id, { at, reason }, API().newKey());
    if (my !== token) return;
    if (r.ok) { round = r.data; delete talkNote[at]; } else talkNote[at] = r.problem.detail || r.problem.title;
    await paintPos();
  }
  const answered = (d) => (d.answers && d.answers.length ? `<dl class="sim-answers">${d.questions.map((q, i) => `<dt>${esc(q)}</dt><dd>${esc(d.answers[i])}</dd>`).join("")}</dl>` : "");
  async function giveAnswers() {
    const asked = toAnswer(); if (!asked || askBusy) return;
    const empty = askDraft.list.findIndex((a) => !a.trim());
    if (empty >= 0) {
      const e = $("simAskErr"); if (e) e.textContent = "Answer each question, in a few words at least.";
      const f = $(`simAsk${empty}`); if (f) { f.setAttribute("aria-invalid", "true"); f.focus(); }
      return;
    }
    const my = token, b = $("simAskGive");
    askBusy = true;
    if (b) b.setAttribute("aria-disabled", "true");
    const r = await API().answers(game.id, round.id, { at: asked.dec.at, answers: askDraft.list.map((a) => a.trim()) }, API().newKey());
    askBusy = false;
    if (my !== token) return;
    if (!r.ok) {
      if (b) b.removeAttribute("aria-disabled");
      if (API().kind(r.problem) === "already-answered") { // given in another tab: said, then those answers shown
        askForget(asked.dec);
        if (root.toast) toast("These questions were answered in another tab. Those answers are kept.", true);
        return reread(my);
      }
      const e = $("simAskErr"); if (e) e.textContent = r.problem.detail || r.problem.title;
      return;
    }
    askForget(asked.dec);
    round = r.data;
    askDraft = { key: "", list: [] };
    paintState();
    await paintPos();
    const h = $("simPosH"); if (h) h.focus();
  }
  const WHY_SURE = [[1, "Unsure"], [2, "Fairly sure"], [3, "Sure"]];
  function whyFields() {
    if (!asking()) return "";
    const R2 = root.SimulatorReads, names = (R2 && R2.NAMES) || {}, units = (R2 && R2.UNITS) || Object.keys(names);
    return `<fieldset class="sim-field" id="simPosTools"><legend>Tools you used</legend><div class="review-seg sim-tools-seg" role="group" aria-label="Tools you used">${units.map((u) => `<button type="button" data-pos-tool="${esc(u)}" aria-pressed="${posDraft.tools.includes(u)}">${esc(names[u] || u)}</button>`).join("")}</div></fieldset>`
      + `<div class="sim-field"><label for="simPosWhy">Why, in your words</label><textarea id="simPosWhy" rows="3" maxlength="2000" aria-describedby="simPosErr">${esc(posDraft.why)}</textarea></div>`
      + `<fieldset class="sim-field" id="simPosSure"><legend>How sure</legend><div class="review-seg" role="group" aria-label="How sure">${WHY_SURE.map(([n, w]) => `<button type="button" data-pos-sure="${n}" aria-pressed="${posDraft.sure === n}">${w}</button>`).join("")}</div></fieldset>`;
  }
  // the tools and the sureness, needed by a position and a skip alike: the first one missing, said on its field
  function whyMissing() {
    if (!posDraft.tools.length) return ["Pick the tools you used.", "simPosTools"];
    if (!posDraft.sure) return ["Say how sure you are.", "simPosSure"];
    return null;
  }
  function posError(text, focusId) {
    const e = $("simPosErr"); if (e) e.textContent = text;
    const f = focusId && $(focusId);
    if (f) { f.setAttribute("aria-invalid", "true"); (f.querySelector("button") || f).focus(); }
  }
  // a refusal said in the server's own words, on the field it names (a review, N2)
  function refused(r, my) {
    const kind = API().kind(r.problem), pointer = (r.problem.errors && r.problem.errors[0] && r.problem.errors[0].pointer) || "";
    // the panel is drawn again in each: the focus goes to its heading, never to the page (a review, N3)
    if (kind === "moment-moved" || kind === "position-open") return reread(my).then(() => { focusPos(); posError(r.problem.detail || r.problem.title, null); }); // drawn again, and said why
    if (kind === "day-loss") stoppedDays.add(stopKey());
    if (kind === "day-loss" || kind === "skipped-here") { posNote = { key: draftKey(), text: r.problem.detail || r.problem.title }; return paintPos().then(focusPos); }
    return posError(r.problem.detail || r.problem.title, FIELD[pointer] || null);
  }
  const SKIPPED = "Skipped here. Move the day on to take a position.";
  const DAY_STOPPED = "This day lost the account's daily limit, so the account ended. No new position today.";
  // a day that lost its limit stays stopped: kept by round, since only the round's own answer says it (a move's does not)
  const stoppedDays = new Set();
  // keyed by the game too: every game numbers its rounds from its own log, so two games can both have an r57 (a review, F1)
  const stopKey = () => `${game.id}|${round.id}`;
  const dayStopped = () => { if (round.day_stopped) stoppedDays.add(stopKey()); return stoppedDays.has(stopKey()); };
  const skippedHere = () => (round.skips || []).some((x) => x.at === round.moment);
  const focusPos = () => { const h = $("simPosH"); if (h) h.focus(); };
  const posWaiting = () => { const b = $("simPos"); return !b || b.getAttribute("aria-busy") === "true"; };
  async function place() {
    if (posBusy || posWaiting()) return;
    const st = Number(posDraft.stop), tg = Number(posDraft.target);
    if (posPrice == null) return posError("No price at this moment yet. Read it again first.", null); // never placed blind (N4)
    if (!posDraft.side) return posError("Pick a side.", "simPosSide");
    if (!st) return posError("Give the stop.", "simPosStop");
    if (!tg) return posError("Give the target.", "simPosTarget");
    if (asking()) {
      const miss = whyMissing() || (!posDraft.why.trim() ? ["Write your why.", "simPosWhy"] : null);
      if (miss) return posError(miss[0], miss[1]);
    }
    const my = token, b = $("simPosPlace");
    posBusy = true;
    if (b) b.setAttribute("aria-disabled", "true");
    const body = { side: posDraft.side, stop: st, target: tg, at: round.moment };
    if (asking()) body.why = { tools: posDraft.tools.slice(), words: posDraft.why.trim(), sure: posDraft.sure };
    const r = await API().position(game.id, round.id, body, API().newKey());
    posBusy = false;
    if (my !== token) return;
    if (!r.ok) { if (b) b.removeAttribute("aria-disabled"); return refused(r, my); }
    round = r.data;
    posDraft = { key: "", side: "", stop: "", target: "", tools: [], why: "", sure: 0 };
    paintState();
    await paintPos();
    const h = $("simPosH"); if (h) h.focus();
  }
  async function skipHere() {
    if (posBusy || posWaiting()) return; // never sent at a moment whose panel is not in yet (a review, B2)
    const w = $("simSkipWords"), words = w ? w.value.trim() : "";
    if (!words) return posError("Say what is missing.", "simSkipWords");
    if (asking()) { const miss = whyMissing(); if (miss) return posError(miss[0], miss[1]); }
    const my = token;
    posBusy = true;
    const r = await API().skip(game.id, round.id, asking() ? { why: { tools: posDraft.tools.slice(), words, sure: posDraft.sure }, at: round.moment } : { words, at: round.moment }, API().newKey());
    posBusy = false;
    if (my !== token) return;
    if (!r.ok) return refused(r, my);
    round = r.data;
    posNote = { key: draftKey(), text: SKIPPED }; // no form left to fail (N1)
    await paintPos();
    const h = $("simPosH"); if (h) h.focus(); // the keyboard never drops to the page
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
    paintState(); paintRead(); paintPos(); paintTools();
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
    const pos = paintPos();
    paintTools();
    await pos; // the position panel in before anything focuses into it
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
    paintPos();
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
    if (t.id === "simPosRetry") return paintPos();
    if (t.dataset.talkStop) return stopTalk(Number(t.dataset.talkStop));
    if (t.dataset.posTool) { // more than one: each one on or off
      const u = t.dataset.posTool, on = !posDraft.tools.includes(u);
      posDraft.tools = on ? [...posDraft.tools, u] : posDraft.tools.filter((x) => x !== u);
      t.setAttribute("aria-pressed", String(on));
      const f = t.closest("fieldset"); if (f) f.removeAttribute("aria-invalid");
      return;
    }
    if (t.dataset.posSure) {
      posDraft.sure = Number(t.dataset.posSure);
      for (const b of t.parentElement.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === t));
      const f = t.closest("fieldset"); if (f) f.removeAttribute("aria-invalid");
      return;
    }
    if (t.dataset.posSide) {
      posDraft.side = t.dataset.posSide;
      drawDraft();
      for (const b of t.parentElement.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === t));
      const f = t.closest("fieldset"); if (f) f.removeAttribute("aria-invalid");
      const e = $("simPosErr"); if (e) e.textContent = "";
      planLine();
      return;
    }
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
    const ask = /^simAsk(\d+)$/.exec(e.target.id || "");
    if (ask) { askDraft.list[Number(ask[1])] = e.target.value; askSave(); if (e.target.value.trim()) e.target.removeAttribute("aria-invalid"); }
    if (e.target.id === "simPosWhy") { posDraft.why = e.target.value; if (e.target.value.trim()) e.target.removeAttribute("aria-invalid"); }
    if (e.target.id === "simPosStop" || e.target.id === "simPosTarget") {
      posDraft[e.target.id === "simPosStop" ? "stop" : "target"] = e.target.value;
      drawDraft();
      e.target.removeAttribute("aria-invalid");
      planLine();
    }
    if (e.target.id === "simReadWords") { draft.words = e.target.value; if (e.target.value.trim()) e.target.removeAttribute("aria-invalid"); }
  });
  // a wrong mark's line, saved with its button or with Enter
  document.addEventListener("submit", (e) => {
    if (e.target.id === "simReadForm") { e.preventDefault(); return giveRead(); }
    if (e.target.id === "simPosForm") { e.preventDefault(); return place(); }
    if (e.target.id === "simAskForm") { e.preventDefault(); return giveAnswers(); }
    if (e.target.dataset && e.target.dataset.talkAt) { e.preventDefault(); return sendTalk(Number(e.target.dataset.talkAt)); }
    if (e.target.dataset && e.target.dataset.talkVersion) { e.preventDefault(); return newVersion(Number(e.target.dataset.talkVersion)); }
    if (e.target.id === "simSkipForm") { e.preventDefault(); return skipHere(); }
    const f = e.target.closest && e.target.closest("#simTools form.sim-tool-why");
    if (!f) return;
    e.preventDefault();
    mark(f.dataset.unit, "wrong", f.querySelector("input").value.trim());
  });

  root.SimulatorRound = {
    priceText,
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
