// A day of a simulation (docs/simulator-design.md, A day), in the Reviews page's frame: the day in the panel, the Chart page's own
// chart in the chart column (ChartView.openDay: blind, its toolbar, its drawing tools and its replay bar, whose moments menu
// holds his windows). The replay is free both ways: forward past the day's moment moves the day on the server first, so no
// candle after that moment ever reaches the page.
// A long or a short he draws is his plan: its entry where he drew it when the price has to come back to it, else the price
// now. Go commits it. Each trade has its own talk, and is submitted before the next one is offered. The day is ended by
// him, or passed with its reason. The panel's pieces are the Reviews page's (review-top, review-sec, review-nopos,
// review-conv, review-msg, review-compose, review-seg). Every label is from the design's list, The words.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const plain = (s) => (root.NexusText ? NexusText.plainText(s) : s == null ? "" : String(s));
  const esc = (s) => plain(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const API = () => root.SimulatorApi;
  const T = {
    offline: { icon: "sim", title: "The day could not be read", text: "Check that the Cockpit is running, then reload.", action: null },
    blind: "A blind day, 00:00 to 23:59 Berlin. The market and the date stay hidden until the day is done.",
    drawIt: "Draw a long or a short on the chart where you would take it: its entry, its stop and its target.",
    back: (t) => `You are looking back at ${t}. A plan is placed at the latest candle you have seen.`,
    go: "Go commits the position. Move it as you like until then. After Go the stop and the target never move.",
    answering: "Claude is reading the chart and your drawings.",
    stopped: "Stopped. Your words are kept, Claude's answer was not.",
    moved: "Another tab moved this day on.",
  };
  const fmt = (v) => (v == null ? "" : String(Math.round(v * 1e4) / 1e4));
  const fmtR = (v) => { const x = Math.round(v * 10) / 10; return `${x > 0 ? "+" : ""}${(x === 0 ? 0 : x).toFixed(1)}R`; };
  const clock = (ms) => (root.NexusKillzones ? NexusKillzones.berlinTime(ms) : "");
  const weekday = (ms) => new Date(ms).toLocaleString("en-GB", { timeZone: "Europe/Berlin", weekday: "short" });
  const dateName = (d) => { const [y, m, day] = String(d).split("-").map(Number); return new Date(Date.UTC(y, m - 1, day, 12)).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }).replace(",", ""); }; // "Mon 8 Jan 2024"
  const near = (a, b) => Math.abs(a - b) <= Math.abs(b) * 1e-9 + 1e-12;
  const IC = { chev: '<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-down"/></svg>' };
  const TF_OF = { scalp: "5m", day: "15m", swing: "1h" }; // the chart a day opens on, by how he trades
  const SESS_OF = { asia: "Asia", london: "London", after_london: "Out1", ny_am: "NYAM", ny_midday: "Out2", ny_pm: "NYPM", after_ny_pm: "Out3" }; // his windows, as the clock names them
  // the simulation's chart layers, as the chart names its parts
  const LAYER_OF = { structure: "swings", choch_bos: "breaks", ema: "ema", sessions: "sessions", previous_levels: "levels", equal_levels: "equal", direction_table: "table", fvg: "fvg", liquidity_swings: "liquidity", volume: "volume", sr_channels: "srchannel", rsi: "rsi" };
  const SIDE = { long: "Buy", short: "Sell" };
  const MIN = 60000;

  let course = null, round = null, on = {}, token = 0, shown = false, mounted = false;
  let replay = { moment: null, atEnd: true }, box = null; // box: his drawings of the day (draw-tools.js), each change saved by its id
  let why = ""; // his why not sent yet, kept through the repaints of every candle (PLAN.md Chapter 5)
  // Claude switched off in Settings: no talk, and his claims picked from lists, each written as a sentence the claims
  // reader knows, so the same route checks them (PLAN.md Chapter 5: "With AI switched off I can still walk the whole cycle")
  let aiOn = true, picks = [], pickType = "bias";
  const TFS_ = [["5m", "5m"], ["15m", "15m"], ["1H", "1H"], ["4H", "4H"], ["Daily", "Daily"]];
  const LEVELS_ = ["previous day high", "previous day low", "Asia high", "Asia low", "London high", "London low", "previous week high", "previous week low"].map((x) => [x, x]);
  const PICK = {
    bias: { label: "A bias", fields: [["tf", "Timeframe", TFS_], ["kind", "Structure", [["swing", "swing"], ["internal", "internal"], ["EMA", "EMA"]]], ["dir", "Direction", [["bullish", "bullish"], ["bearish", "bearish"]]]], say: (v) => `${v.tf} ${v.kind} is ${v.dir}.` },
    trigger: { label: "A break", fields: [["tf", "Timeframe", TFS_], ["event", "Break", [["CHoCH", "CHoCH"], ["BOS", "BOS"]]], ["dir", "Direction", [["up", "up"], ["down", "down"]]]], say: (v) => `${v.tf} ${v.event} ${v.dir}.` },
    sweep: { label: "A sweep", fields: [["level", "Level", LEVELS_]], say: (v) => `${v.level[0].toUpperCase()}${v.level.slice(1)} swept.` },
    level: { label: "A level", fields: [["level", "Level", LEVELS_]], say: (v) => `${v.level[0].toUpperCase()}${v.level.slice(1)} is close.` },
    zone: { label: "A zone", fields: [["tf", "Timeframe", TFS_], ["zone", "Zone", [["FVG", "fair value gap"], ["order block", "order block"], ["supply zone", "supply zone"], ["demand zone", "demand zone"]]]], say: (v) => `Into the ${v.tf} ${v.zone}.` },
    tool: { label: "A fib level", fields: [["ratio", "Ratio", [["0.5", "0.5"], ["0.62", "0.62"], ["0.705", "0.705"], ["0.79", "0.79"]]]], say: (v) => `Entry at the ${v.ratio}.` },
    stop: { label: "Your stop", fields: [["side", "Side", [["above", "above"], ["below", "below"]]], ["level", "Level", LEVELS_]], say: (v) => `Stop ${v.side} the ${v.level}.` },
    target: { label: "Your target", fields: [["R", "Reward", [["1R", "1R"], ["1.5R", "1.5R"], ["2R", "2R"], ["3R", "3R"]]]], say: (v) => `Target ${v.R}.` },
  };
  function pickerHtml() {
    const t = PICK[pickType];
    return `<fieldset class="sd-pick"><legend>Your claims</legend><p class="k">Claude is off. Pick what you see, one claim at a time.</p>`
      + (picks.length ? `<ul class="sd-notes sd-claims">${picks.map((p, i) => `<li><div class="sd-claim"><p>${esc(p)}</p><div class="review-btns"><button type="button" class="btn" data-unpick="${i}">Remove</button></div></div></li>`).join("")}</ul>` : "")
      + `<div class="sd-pick-row"><label>Claim<select id="sdPickType">${Object.entries(PICK).map(([k, x]) => `<option value="${k}"${k === pickType ? " selected" : ""}>${x.label}</option>`).join("")}</select></label>`
      + t.fields.map(([n, label, opts]) => `<label>${label}<select data-pick="${n}">${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("")}</select></label>`).join("")
      + `<button type="button" class="btn" id="sdPickAdd">Add the claim</button></div></fieldset>`;
  }
  const talks = new Map(); // a talk's key ("day" or a trade's id) -> { ctrl, call } while Claude answers
  const notes = {}, drafts = {}, folds = {}; // a talk's last refusal, his unsent words, the sections he folded
  let ask = null, grade = null, err = "", errAt = ""; // the small form open in the panel, his grade for the plan, the last refusal and the place it belongs to
  const asked_ = {}; // the small forms' unsent values, kept through every repaint as the talk's are (a form: its words, the change: its three numbers)
  let keptFix = null; const keptDraft = {}; // the trade whose six parts he is fixing, and his unsaved words for them
  const opened = new Set(); // the trades he unfolded: they stay open through the repaints
  const PARTS = [["context", "Context"], ["point of interest", "Point of interest"], ["entry", "Entry"], ["stop", "Stop"], ["target", "Target"], ["invalidation", "Invalidation"]];
  let moving = null; // a move of the day on its way to the server: Go waits for it, so it places at the day's real moment
  const market = () => `round:${course.id}:${round.id}`;
  const ended = () => !!round.status && round.status !== "open"; // he ended it or set it aside
  const over = () => round.moment >= round.end || ended(); // at its last minute, ended or set aside: nothing new is placed
  const openPos = () => (round.positions || []).find((p) => !p.result);
  const drawn = () => ((ChartView.day && ChartView.day.drawings) || round.drawings || []).filter((d) => (d.tool === "long" || d.tool === "short") && !d.locked).pop();
  // a drawing already placed is locked on the chart, and the day's positions say so after a reload too
  const placed = (d) => (round.positions || []).some((p) => p.side === d.tool && near(p.stop, d.points[1].p) && near(p.target, d.points[2].p));
  const priceNow = () => { const bars = ChartView.chart && ChartView.chart.state.bars; return replay.atEnd && bars && bars.length ? bars[bars.length - 1].close : null; };
  function session(ms) {
    const w = root.NexusKillzones ? NexusKillzones.day(ms).find((x) => !x.gap && x.start <= ms && ms < x.end) : null;
    return w ? w.name : "";
  }
  // the replay's moments menu: the day's windows by name and hour, and its end (one past the day's moment moves the day)
  function moments() {
    if (!round) return [];
    const at = replay.moment || round.moment, start = round.start; // the day's first moment, as the server says it
    const mine = new Set(((course.config.windows || {}).checkpoints || Object.keys(SESS_OF)).map((k) => SESS_OF[k]));
    const day = root.NexusKillzones ? NexusKillzones.day(round.end - MIN) : [];
    return day.filter((w) => mine.has(w.sess) && w.start > start && w.start < round.end).map((w) => ({ time: w.start, label: w.name, current: w.start <= at && at < w.end }))
      .concat([{ time: round.end, label: "The day's end" }]);
  }
  // the server's answer replaces the day only when it is not older than the one on screen (a move and a talk cross)
  function take(data) {
    if (!round || !data || data.id !== round.id) return false;
    // two answers that cross: the one written after the other wins (the simulation's last event, v), never the moment
    if (data.v != null && round.v != null ? data.v < round.v : data.moment < round.moment || (data.positions || []).length < (round.positions || []).length) return false;
    round = { ...data, drawings: round.drawings };
    if (on.changed) on.changed(round);
    return true;
  }
  // a refusal said in the panel, at the place it came from. A day another tab moved on offers its reload
  const SAID = {
    "entry-beyond-price": "Too close to the price to wait. Move the entry further away, or onto the price to enter now.",
    "plan-filled": "The plan filled meanwhile. From the fill the stop and the target never move.",
    "plan-changed": "The plan changed in another tab. It shows here as it is now.",
  };
  // a refusal that says the day changed elsewhere: the day is read again, so the panel offers what is true now
  const STALE = ["plan-filled", "plan-changed", "plan-over", "trade-submitted", "position-open", "trade-not-submitted", "day-over"];
  async function refused(problem, at) {
    const k = API().kind(problem);
    err = k === "moment-moved" ? "moved" : SAID[k] || problem.detail || problem.title;
    errAt = at || ask || "next";
    if (STALE.includes(k)) {
      const my = token, again = await API().round(course.id, round.id);
      if (my !== token) return;
      if (again.ok) { take(again.data); ask = null; errAt = openPos() ? "open" : "next"; }
    }
    paintAll();
    const e = $("sdErr"); if (e && e.scrollIntoView) e.scrollIntoView({ block: "nearest" });
  }
  const errLine = (at) => (err && errAt === at ? `<p class="sim-err" id="sdErr" role="alert">${errHtml()}</p>` : "");
  const errHtml = () => (err === "moved" ? `${T.moved} <button type="button" class="btn sm" id="sdReload">Reload the day</button>` : esc(err));

  // ---- the chart: the Chart page's own, in the chart column
  function openChart() {
    ChartView.mount($("simChart")); mounted = true;
    const layers = (((course.config || {}).chart || {}).indicators || []).map((k) => LAYER_OF[k]).filter(Boolean);
    ChartView.openDay({ market: market(), moment: round.moment, tf: TF_OF[(course.config.goal || {}).style] || "15m", drawings: round.drawings || [], layers }, {
      forward: forward,
      drawn: saveDrawings,
      moments,
      over: () => !round || over(),
      replay: (s) => { replay = { moment: s.moment, atEnd: !!s.atEnd }; paintWhen(); paintPos(); },
    });
  }
  async function forward(to) {
    if (!round || over() || on.readOnly) return null;
    err = ""; errAt = "";
    const my = token, call = API().move(course.id, round.id, Math.min(to, round.end), API().newKey());
    moving = call;
    const r = await call;
    if (moving === call) moving = null;
    if (my !== token) return null;
    if (!r.ok) { if (root.toast) toast(r.problem.detail || r.problem.title, true); return null; }
    take(r.data); paintAll();
    return round.moment;
  }
  function saveDrawings(list) {
    if (!round || on.readOnly || ended()) return; // a day still loading, read only or ended: nothing is saved
    // a new drawing keeps the timeframe it was drawn on and the day's moment then: what the system reads it against
    const tf = ChartView.view && ChartView.view.tf;
    const had = new Map((round.drawings || []).map((d) => [d.id, d])); // one saved before keeps its own moment: the chart's copy has none
    list = list.map((d) => { if (Number.isFinite(d.at)) return d; const h = had.get(d.id); return h && Number.isFinite(h.at) ? { ...d, at: h.at, ...(h.tf ? { tf: h.tf } : {}) } : { ...d, at: round.moment, ...(tf ? { tf } : {}) }; });
    round.drawings = list;
    if (errAt === "draft") { err = ""; errAt = ""; } // a plan moved on the chart: its last refusal no longer fits it
    box.set(list);
    paintPos(); paintDay(); // a long or a short drawn waits in the panel, and the day's talk opens with the first drawing
  }
  // what the desk keeps of a drawing (server/simulator_rounds.py drawings_of): the rest never counts as a change
  const keeps = (d) => ({ id: d.id, tool: d.tool, points: d.points.map((q) => ({ t: q.t, p: q.p })), style: d.style || {}, ...(typeof d.template === "string" ? { template: d.template } : {}), ...(d.locked === true ? { locked: true } : {}), ...(d.hidden === true ? { hidden: true } : {}), ...(d.pane === "rsi" ? { pane: "rsi" } : {}), ...(d.vis ? { vis: d.vis } : {}), ...(d.tf ? { tf: d.tf } : {}), ...(Number.isFinite(d.at) ? { at: d.at } : {}), ...(Number.isFinite(d.seen) ? { seen: d.seen } : {}), ...(d.run ? { run: { n: d.run.n, last: d.run.last, o: d.run.o, c: d.run.c } } : {}) });
  function boxOf(cid, rid, my) {
    const here = () => my === token && !!round;
    return DrawTools.box(`round:${cid}:${rid}`, {
      ms: 700, shape: keeps, say: (s, bad) => { if (root.toast) toast(s, bad); },
      changed(l) { if (here()) { round.drawings = l; if (ChartView.setDayDrawings) ChartView.setDayDrawings(l); paintPos(); paintDay(); } },
      async send(body, leaving) {
        const r = await API().drawings(cid, rid, body, API().newKey(), leaving);
        if (!r.ok) return r.status === 0 || r.status >= 500 ? { away: true } : { why: r.problem.detail || r.problem.title };
        if (!leaving && here()) take(r.data);
        return { drawings: r.data.drawings || [] };
      },
    });
  }
  window.addEventListener("beforeunload", () => box && box.leave());
  window.addEventListener("pagehide", () => box && box.leave());
  // the timeframes he opens, in order: kept with the day, never a reason
  let lookedTf = null;
  function looked() {
    const tf = ChartView.view && ChartView.view.tf;
    if (!round || !tf || tf === lookedTf || on.readOnly || ended()) return;
    lookedTf = tf;
    if (tf === "1M") return; // the month is not one of the day's timeframes
    API().look(course.id, round.id, { tf, at: round.moment }, API().newKey()).then((r) => { if (r.ok) take(r.data); });
  }

  // ---- the panel
  const sec = (part, title, inner, side) => `<h4 class="review-sec-h"><button type="button" class="review-fold" data-fold="${part}" aria-expanded="${!folds[part]}">${IC.chev}<span>${title}</span></button>${side ? `<span class="k sd-side">${esc(side)}</span>` : ""}</h4><div class="review-body"${folds[part] ? " hidden" : ""}>${inner}</div>`;
  function talkHtml(key, lesson, hint) {
    const said = (lesson && lesson.said) || [], busyNow = talks.has(key) || late.has(key);
    const conv = said.map((x) => `<div class="review-msg ${x.by === "claude" ? "claude" : "trader"}"><span class="who">${x.by === "claude" ? "Claude" : "You"}</span><div class="txt">${esc(x.words)}</div></div>`).join("")
      + (busyNow ? `<div class="review-msg claude thinking"><span class="who">Claude</span><div class="txt">${T.answering}</div>${talks.has(key) ? `<button type="button" class="btn ghost sm review-stop" data-talk-stop="${esc(key)}">Stop</button>` : ""}</div>` : "");
    if (on.readOnly) return said.length ? `<div class="review-conv">${conv}</div>` : ""; // read only: what was said, nothing to send
    if (!aiOn) return (said.length ? `<div class="review-conv">${conv}</div>` : "") + `<p class="k">Claude is off in Settings.</p>`;
    return `<div class="review-conv" aria-live="polite">${conv}</div>${notes[key] ? `<p class="k sd-note" role="status">${esc(notes[key])}</p>` : ""}`
      + `<form class="sd-talk" data-talk="${esc(key)}" novalidate><label class="sr" for="sdTalk-${esc(key)}">Write to Claude</label><textarea id="sdTalk-${esc(key)}" rows="2" maxlength="8000" placeholder="${esc(said.length ? "Write to Claude" : hint)}"${busyNow ? " disabled" : ""}>${esc(drafts[key] || "")}</textarea>`
      + `<div class="review-compose">${!said.length && !busyNow ? `<button type="button" class="btn ghost" data-talk-start="${esc(key)}">Let Claude start</button>` : ""}<span class="sp"></span><button type="submit" class="btn"${busyNow ? " disabled" : ""}>Send</button></div></form>`;
  }
  function paintWhen() {
    const el = $("sdWhen"); if (!el || !round) return;
    const at = replay.moment || round.moment;
    el.textContent = ended() && replay.atEnd ? (round.status === "done" ? "Day done" : "Set aside") : `${weekday(at)} ${clock(at)}${session(at) ? `, ${session(at)}` : ""}${replay.atEnd ? "" : ", looking back"}`;
    const k = $("sdKicker"); if (k) k.textContent = round.coin ? `${round.coin}, ${dateName(round.date)}` : on.readOnly ? "Read only" : "Hidden market";
    const b = $("sdBlind"); if (b) b.hidden = !!round.coin || ended(); // said while the day is blind, not after
  }
  // the numbers of a plan, one row
  const nums = (rows) => `<div class="review-nums sd-nums">${rows.map(([k, v]) => `<div><span class="k">${k}</span><b>${esc(v)}</b></div>`).join("")}</div>`; // the Reviews page's own row of numbers
  const reward = (e, s, t) => fmtR(Math.abs(t - e) / Math.abs(e - s)).replace("+", "");
  function outcome(p) {
    const x = p.result;
    return x.exit === "target" || x.exit === "stop" ? fmtR(x.R) : x.exit === "no trade" ? "no trade" : x.exit === "not triggered" ? "never reached the entry" : x.exit === "void" ? "void" : x.exit === "cancelled" ? "cancelled before the fill" : "still open";
  }
  function outcomeLine(p) {
    const x = p.result;
    return x.exit === "target" ? `It reached its target at ${clock(x.closed_at)}.` : x.exit === "stop" ? `It reached its stop at ${clock(x.closed_at)}.`
      : x.exit === "no trade" ? "The price was already past the stop or the target."
      : x.exit === "not triggered" ? `The price never traded through the entry before the day's end.${x.touched ? " It touched it once." : ""}`
      : x.exit === "void" ? "The price reached the target before the entry, so the plan never became a trade."
      : x.exit === "cancelled" ? `What broke it: ${x.why || ""}` : "Still open after the weeks played.";
  }
  // the small forms of the panel: one at a time
  const small = (id, label, hint, button, value) => `<form class="sd-ask" data-ask="${id}" novalidate><label for="sdAsk">${label}</label><textarea id="sdAsk" rows="2" maxlength="2000" placeholder="${esc(hint)}">${esc(asked_[id] != null ? asked_[id] : value || "")}</textarea>${errLine(id)}<div class="review-btns"><button type="submit" class="btn primary">${button}</button><button type="button" class="btn" data-ask-off>Back to the chart</button></div></form>`;
  // the one way on that fits the day now: End the day once a plan was made, else No trade today and I know this day
  function nextRow(all, last, unsubmitted) {
    if (all.length) return `<div class="review-btns"><button type="button" class="btn${last ? " primary" : ""}" id="sdEnd"${unsubmitted ? ' aria-disabled="true" aria-describedby="sdEndWhy"' : ""}>End the day</button></div>${unsubmitted ? '<p class="k" id="sdEndWhy">Submit each trade first.</p>' : ""}`;
    return `<div class="review-btns"><button type="button" class="btn${last ? " primary" : ""}" data-ask="pass">No trade today</button>${last ? "" : '<button type="button" class="btn ghost" id="sdKnown">I know this day</button>'}</div>`;
  }

  // his whys as claims, each beside the engine's value at its minute. A claim the engine disagrees with waits for one of
  // three answers (PLAN.md Chapter 5), and the day ends once each has one
  const CLAIM = { bias: "a bias", trigger: "a trigger", level: "a level", zone: "a zone", tool: "a tool", stop: "a stop", target: "a target", skip: "a skip" };
  const OUTCOME = { misread: "I misread", engine: "The engine is wrong", meaning: "We mean different things" };
  function whysHtml() {
    return `<div class="sd-pos sd-whys">` + (round.whys || []).map((w, n) => `<h5 class="sd-sub">Your why at ${esc(clock(w.at))}</h5><ul class="sd-notes sd-claims">${w.claims.map((x, i) => {
      const said = w.outcomes[String(i)], key = `meaning:${n}:${i}`;
      const verdict = x.agree === true ? "The chart agrees" : x.agree === false ? "The chart differs" : "The chart cannot check this";
      const engine = x.engine ? `: ${esc(x.engine)}` : "";
      const settle = x.agree === false && !said && !on.readOnly
        ? (ask === key ? small(key, "What do you mean by it?", "The word as you use it, so the chart can learn it", "Save the meaning")
          : `<div class="review-btns">${Object.entries(OUTCOME).map(([k, v]) => `<button type="button" class="btn" data-outcome="${k}" data-why="${n}" data-claim="${i}">${v}</button>`).join("")}</div>`)
        : said ? `<p class="k">You said: ${esc(OUTCOME[said.outcome] || said.outcome)}${said.words ? `, ${esc(said.words)}` : ""}.</p>` : "";
      return `<li><div class="sd-claim"><p>${esc(x.words)}</p><p class="k">Read as ${CLAIM[x.type] || esc(x.type)}. ${verdict}${engine}.</p>${settle}</div></li>`;
    }).join("")}${w.candidates.map((s) => `<li><div class="sd-claim"><p>${esc(s)}</p><p class="k">Not read as a claim.</p></div></li>`).join("")}</ul>`).join("") + errLine("outcome") + `</div>`;
  }

  function draftHtml(d) {
    const price = priceNow(), k = d.tool === "long" ? 1 : -1, en = d.points[0].p, st = d.points[1].p, tg = d.points[2].p;
    const head = `<p class="sd-line"><b>${SIDE[d.tool]}</b><span class="k">not placed yet</span></p>`;
    if (!replay.atEnd) return `<div class="sd-pos is-draft">${head}<p class="k">${esc(T.back(clock(replay.moment)))}</p><div class="review-btns"><button type="button" class="btn" id="sdNow">Back to the latest candle</button></div></div>`;
    // an entry the price has to come back to is a plan. One at the price, or beyond it, enters at the price now
    const plan = price != null && k * (price - en) > Math.abs(price) * 1e-4, entry = plan ? en : price;
    const ok = entry != null && k * (entry - st) > 0 && k * (tg - entry) > 0;
    const says = price == null ? "" : plan ? `The price is at ${fmt(price)}. The entry waits for it to come ${k > 0 ? "down" : "up"} to ${fmt(en)}.` : `It enters at the price now, ${fmt(price)}.`;
    return `<div class="sd-pos is-draft" data-plan="${plan ? "1" : ""}">${head}`
      + (ok ? nums([["Entry", fmt(entry)], ["Stop", fmt(st)], ["Target", fmt(tg)], ["Reward", reward(entry, st, tg)]]) + `<p class="k">${esc(says)}</p>`
        + `<fieldset class="sd-grade" aria-describedby="sdGradeHint"><legend>Your grade</legend><p class="k" id="sdGradeHint">Given before the result, A, B or C.</p><div class="review-seg" role="group">${["A", "B", "C"].map((g) => `<button type="button" data-grade="${g}" aria-pressed="${grade === g}">${g}</button>`).join("")}</div></fieldset>`
        + (aiOn ? `<div class="sd-ask"><label for="sdWhy">Your why</label><textarea id="sdWhy" rows="3" maxlength="2000" placeholder="What you see, in your words. Each sentence is checked against the chart.">${esc(why)}</textarea></div>` : pickerHtml())
        + `<div class="review-btns"><button type="button" class="btn primary" id="sdGo">Go</button></div><p class="k">${esc(T.go)}</p>`
        : `<p class="k">${d.tool === "long" ? "A buy has its stop under the entry and its target above it." : "A sell has its stop above the entry and its target under it."} Drag them on the chart.</p>`)
      + `${errLine("draft")}</div>`;
  }
  // the change form's three numbers: what he typed for this plan, else the plan's own
  function changeFields(o) {
    const typed = (n) => (asked_.change && asked_.change.id === o.id ? asked_.change[n] : null);
    return [["Entry", "entry", o.entry], ["Stop", "stop", o.stop], ["Target", "target", o.target]]
      .map(([l, n, v]) => `<label for="sdCh-${n}">${l}<input type="number" step="any" id="sdCh-${n}" name="${n}" value="${esc(typed(n) != null ? typed(n) : fmt(v))}" inputmode="decimal"></label>`).join("");
  }
  function openHtml(o) {
    const waits = o.plan && o.fill == null, price = priceNow();
    const side = waits ? `Order placed ${clock(o.from)}` : `Order ${clock(o.at)}, filled ${clock(o.filled_at != null ? o.filled_at : o.at)}`;
    const change = !waits || on.readOnly ? "" : ask === "cancel" ? small("cancel", "What broke it?", "What you saw that made you withdraw the plan", "Cancel the plan")
      : ask === "change" ? `<form class="sd-ask sd-change" data-ask="change" novalidate>${changeFields(o)}${errLine("change")}<div class="review-btns"><button type="submit" class="btn primary">Change the plan</button><button type="button" class="btn" data-ask-off>Back to the chart</button></div></form>`
      : `<div class="review-btns"><button type="button" class="btn" data-ask="change">Change the plan</button><button type="button" class="btn" data-ask="cancel">Cancel the plan</button></div>`;
    return `<div class="sd-pos is-open"><p class="sd-line"><b>${SIDE[o.side]}</b><span class="k">${esc(side)}</span></p>`
      + nums([["Entry", fmt(o.fill != null ? o.fill : o.entry)], ["Stop", fmt(o.stop)], ["Target", fmt(o.target)], o.grade ? ["Your grade", o.grade] : ["Reward", reward(o.entry, o.stop, o.target)]])
      + `<p class="k">${on.readOnly ? "It has no outcome." : waits ? (price == null ? "The plan waits for the price to trade through its entry." : `The price is at ${fmt(price)}. The entry waits for it to come ${o.side === "long" ? "down" : "up"} to ${fmt(o.entry)}.`) : "Filled. Its result shows when the day reaches its stop or its target."}</p>`
      + (o.earlier && o.earlier.length ? `<p class="k">${o.earlier.length === 1 ? "An earlier one" : `${o.earlier.length} earlier ones`}: entry ${o.earlier.map((x) => fmt(x.entry)).join(", ")}.</p>` : "")
      + change + errLine("open")
      + `<h5 class="sd-sub">The story</h5>${talkHtml(o.id, o.lesson, "Tell the story in your words: what did you see before the entry?")}</div>`;
  }
  // the small form open must fit the day as it is now: a plan that filled has no cancel, a day with a plan has no pass
  function fixAsk() {
    if (!round || !ask || ask.startsWith("meaning:")) return; // a meaning is asked while its claim waits
    const all = round.positions || [], o = openPos();
    const fits = { pass: !all.length && !ended() && !on.readOnly, cancel: !!(o && o.plan && o.fill == null), change: !!(o && o.plan && o.fill == null), note: !on.readOnly && !ended() && all.length > 0, edit: round.status === "done" && !on.readOnly };
    if (!fits[ask]) { if (errAt === ask) { err = ""; errAt = ""; } delete asked_[ask]; ask = null; }
  }
  // Kept from this day: a submitted trade's story read by Claude into six parts, which he fixes. Claude reads once he asks,
  // and never over the parts he fixed (server/simulator_how.py)
  function keptHtml(p) {
    const story = ((p.lesson && p.lesson.said) || []).some((x) => x.by === "him"), k = p.kept;
    if (!k && (!story || on.readOnly)) return "";
    let inner;
    if (!k) inner = `<p class="k">Claude reads your story into its six parts. You fix any of them after.</p><div class="review-btns"><button type="button" class="btn" data-read="${esc(p.id)}">Read the trade</button></div>`;
    else if (keptFix === p.id) inner = `<form class="sd-kept-fix" data-kept="${esc(p.id)}">${PARTS.map(([key, label]) => `<label>${label}<input name="${key}" maxlength="300" required autocomplete="off" value="${esc(keptDraft[key] != null ? keptDraft[key] : k.parts[key])}"></label>`).join("")}<div class="review-btns"><button type="submit" class="btn primary">Save</button><button type="button" class="btn" data-kept-off="${esc(p.id)}">Cancel</button></div></form>`;
    else {
      const was = (e) => PARTS.filter(([key]) => e.parts[key] !== k.parts[key]).map(([key, label]) => `${label}: ${e.parts[key]}`).join(". ");
      inner = `<dl class="sd-kept-parts">${PARTS.map(([key, label]) => `<dt>${label}</dt><dd>${esc(k.parts[key])}</dd>`).join("")}</dl>`
        + (on.readOnly ? "" : `<div class="review-btns"><button type="button" class="btn" data-kept-fix="${esc(p.id)}">Fix this</button></div>`)
        + (k.earlier.length ? `<details class="sd-earlier"><summary><b>Earlier ones</b></summary><ul>${k.earlier.map((e) => `<li>${esc(was(e) || "The same six parts")} <span class="k">until ${esc(String(e.until).slice(0, 10))}</span></li>`).join("")}</ul></details>` : "");
    }
    return `<h5 class="sd-sub">Kept from this day</h5><div class="sd-kept">${inner}${errLine("kept:" + p.id)}</div>`;
  }
  function paintPos() {
    const box = $("sdPos"); if (!box || !round) return;
    fixAsk();
    const all = round.positions || [], o = openPos(), done = all.filter((p) => p.result), d = !o && !over() ? drawn() : null, list = [];
    const unsubmitted = done.some((p) => !p.submitted), free = !o && !over() && !on.readOnly && !unsubmitted; // a trade is finished before the next one is offered
    const last = !on.readOnly && !ended() && round.moment >= round.end && !o;
    if ((on.readOnly || ended()) && !all.length) list.push(emptyLine("Nothing was placed on this day."));
    if (d && !placed(d) && free) list.push(draftHtml(d));
    if (o) list.push(openHtml(o));
    if (done.length) {
      list.push(`<ol class="sd-trades">${done.map((p) => {
        const k = all.indexOf(p) + 1, open = !p.submitted && !on.readOnly;
        const earlier = all.slice(0, k - 1).filter((q) => q.result);
        return `<li><details class="sd-pos"${open || opened.has(p.id) ? " open" : ""} data-trade="${esc(p.id)}"><summary><span class="sd-n">${k}</span><b>${SIDE[p.side]}</b><span>${esc(p.fill != null ? clock(p.filled_at != null ? p.filled_at : p.at) : `order ${clock(p.from != null ? p.from : p.at)}`)}</span><span class="sd-out">${esc(outcome(p))}</span></summary>`
          + nums([["Entry", fmt(p.fill != null ? p.fill : p.entry)], ["Stop", fmt(p.stop)], ["Target", fmt(p.target)], p.grade ? ["Your grade", p.grade] : ["Reward", reward(p.entry, p.stop, p.target)]])
          + `<p class="k">${esc(outcomeLine(p))}</p>`
          + (earlier.length && !on.readOnly ? `<p class="k">Earlier today, Claude has these: ${esc(earlier.map((q) => `${all.indexOf(q) + 1} ${SIDE[q.side]}, ${outcome(q)}`).join(". "))}.</p>` : "")
          + `<h5 class="sd-sub">The story</h5>${talkHtml(p.id, p.lesson, "Tell the story in your words: what did you see before the entry?")}`
          + (p.review && p.review.length ? `<h5 class="sd-sub">Said later</h5><ul class="sd-notes">${p.review.map((x) => `<li>${esc(x.words)}</li>`).join("")}</ul>` : "")
          + (p.submitted ? keptHtml(p) : "")
          + (open ? `<div class="review-btns"><button type="button" class="btn primary" data-submit="${esc(p.id)}">Submit the trade</button></div><p class="k">${round.moment >= round.end ? "Then end the day." : "Then another trade this day, or end the day."}</p>${errLine("submit:" + p.id)}` : "")
          + `</details></li>`;
      }).join("")}</ol>`);
    }
    if ((round.whys || []).length) list.push(whysHtml());
    // what comes next: a first plan, another trade, or the end of the day. Beside a draft only the way to end the day
    const passForm = () => `<div class="review-nopos"><h5 class="sd-sub">No trade today</h5>${small("pass", "Why not?", "What the day lacked for a trade of yours", "Submit the pass")}</div>`;
    if (free && ask === "pass") list.push(passForm());
    else if (free && d && !placed(d)) list.push(`<div class="review-nopos sd-next">${nextRow(all, false, false)}${errLine("next")}</div>`);
    else if (free) {
      list.push(`<div class="review-nopos"><p>${all.length ? `<b>Another trade this day.</b> A new trade starts at ${esc(clock(round.moment))} or later, the latest candle you have seen today. ` : ""}${esc(T.drawIt)}</p>`
        + `<div class="review-btns"><button type="button" class="btn" data-tool="long">Draw a long</button><button type="button" class="btn" data-tool="short">Draw a short</button></div>`
        + `${nextRow(all, false, false)}${errLine("next")}</div>`);
    } else if (last && ask === "pass") list.push(passForm());
    else if (last) {
      // the day's last minute: nothing new is placed. Each trade is submitted, then the day is ended, or passed with its reason
      list.push(`<div class="review-nopos"><p>The day has reached its last minute.</p>${nextRow(all, true, unsubmitted)}${errLine("next")}</div>`);
    }
    const had = document.activeElement && box.contains(document.activeElement), keep = had ? document.activeElement.id : null;
    const openNow = [...box.querySelectorAll("details[open]")].map((s) => s.dataset.trade), shut = [...box.querySelectorAll("details:not([open])")].map((s) => s.dataset.trade);
    box.innerHTML = sec("positions", "This day's trades", list.join(""), all.length ? `${all.length} ${all.length === 1 ? "plan" : "plans"} so far` : ""); // a trade is a plan that filled: each item is a plan
    for (const s of box.querySelectorAll("details")) { if (openNow.includes(s.dataset.trade)) s.open = true; else if (shut.includes(s.dataset.trade) && !s.querySelector("[data-submit]")) s.open = false; }
    if (keep && $(keep)) $(keep).focus();
    else if (had) { const f = box.querySelector(".review-fold"); if (f) f.focus(); } // its form went: the section's heading
  }
  function paintDay() {
    const box = $("sdDay"), hind = $("sdHind"); if (!box || !round) return;
    fixAsk();
    const any = ((ChartView.day && ChartView.day.drawings) || round.drawings || []).length || (round.positions || []).length || (round.talk && round.talk.said.length);
    box.hidden = on.readOnly || ended() || !aiOn ? !(round.talk && round.talk.said.length) : !any; // the talk starts once he has drawn something. A day that is done shows it only when something was said
    if (!box.hidden) box.innerHTML = sec("day", "The talk", on.readOnly || ended() ? talkHtml("day", round.talk, "").replace(/<form[\s\S]*<\/form>/, "") : talkHtml("day", round.talk, "Tell Claude what you see on the day."));
    // trades he noticed afterwards: kept, never counted
    const ns = round.notes || [], can = !on.readOnly && !ended() && (round.positions || []).length > 0;
    hind.hidden = !ns.length && !can;
    if (!hind.hidden) hind.innerHTML = sec("hind", "Seen in hindsight, not counted", (ns.length ? `<ul class="sd-notes">${ns.map((n) => `<li><span class="k">${esc(clock(n.at))}</span> ${esc(n.words)}</li>`).join("")}</ul>` : "")
      + (!can ? "" : ask === "note" ? small("note", "Seen in hindsight, not counted", "What you saw, and when", "Keep it") : `<div class="review-btns"><button type="button" class="btn ghost" data-ask="note">Add one</button></div>`));
  }
  // the day once he ended it: what happened, its market and date, and the way on
  function paintDone() {
    const el = $("sdDone"); if (!el || !round) return;
    fixAsk();
    el.hidden = !ended();
    if (el.hidden) return;
    if (round.status === "set aside") { el.innerHTML = `<h4 class="sd-done-h">I know this day</h4><p class="k">You set this day aside. It is counted nowhere.</p><div class="review-btns">${on.readOnly ? "" : `<button type="button" class="btn primary" id="sdNext">${esc(nextLabel())}</button>`}<a class="btn" href="${esc(on.home || "/simulator")}">${esc(on.homeName || "Simulator")}</a></div>`; return; }
    const ps = round.positions || [], rs = ps.filter((p) => p.result && Number.isFinite(p.result.R)), R = rs.reduce((a, p) => a + p.result.R, 0);
    const was = (round.earlier || []).map((x) => x.why).filter(Boolean); // the day's words as they stood before he edited them
    el.innerHTML = `<h4 class="sd-done-h">${round.pass ? "No trade today" : "The day is done"}</h4>`
      + (round.pass ? "" : `<ul class="sd-figs"><li><b>${ps.length}</b><span>Plans</span></li><li><b>${rs.length}</b><span>Trades</span></li><li><b class="${R > 0 ? "pos" : R < 0 ? "neg" : ""}">${rs.length ? fmtR(R) : "0.0R"}</b><span>Result</span></li></ul>`)
      + (round.why ? `<p class="sd-reason">${esc(round.why)}</p>` : "")
      + (was.length ? `<p class="k">${was.length === 1 ? "An earlier one" : "Earlier ones"}: ${esc(was.join(" / "))}</p>` : "")
      + checkedHtml()
      + (ask === "edit" ? small("edit", "Edit the day", "Your words for this day", "Save the day", round.why || "") : "")
      + `<div class="review-btns">${on.readOnly ? "" : `<button type="button" class="btn primary" id="sdNext">${esc(nextLabel())}</button>`}${on.readOnly || ask === "edit" ? "" : '<button type="button" class="btn" data-ask="edit">Edit the day</button>'}<a class="btn" href="${esc(on.home || "/simulator")}">${esc(on.homeName || "Simulator")}</a></div>`;
  }
  // a finished day's sealed calls, a locked setup each: what the system called before he saw the day (server/simulator_check.py)
  const CALL_WORDS = { forming: "formed", entry: "filled", cancel: "called off" };
  function checkedHtml() {
    const xs = round.check || [];
    if (!xs.length) return "";
    const rows = xs.map((x) => {
      const said = x.events.filter((e) => !e.again).map((e) => `${CALL_WORDS[e.kind]} at ${clock(e.t)}`).join(", ");
      // his word is asked only where they differ: a plan of his it did not find, or a call he did not take (the server says)
      const right = x.right ? `<p class="k">You said the system is right on this day.</p>` : !on.readOnly && x.counted && x.differs ? `<div class="review-btns"><button type="button" class="btn" data-right="${esc(x.setup)}">The system is right</button></div>` : "";
      return `<li><b>${esc(x.name || "")}</b> <span class="k">version ${x.version}</span><p>${esc(said ? `It ${said}.` : "It made no call this day.")}</p>${right}${errLine("right:" + x.setup)}</li>`;
    }).join("");
    return `<h5 class="sd-sub">Checked against your days</h5><p class="k">Sealed before you saw the day.${xs.some((x) => !x.counted) ? " The day ended before its end, so it does not count." : ""}</p><ul class="sd-notes sd-calls">${rows}</ul>`;
  }
  function paintAll() { paintWhen(); paintPos(); paintDay(); paintDone(); }
  const nextLabel = () => (on.nextLabel ? on.nextLabel() : "Simulator"); // Trade day N, or Continue day N while another is open
  function frame() {
    return `<header class="review-top"><p class="sim-kicker" id="sdKicker">${on.readOnly ? "Read only" : "Hidden market"}</p><div class="review-id"><h3>${esc(on.title || "")}</h3></div><p class="review-sub" id="sdWhen">&nbsp;</p>${on.readOnly ? "" : `<p class="k sd-blind" id="sdBlind">${esc(T.blind)}</p>`}</header>`
      + `<section class="review-sec sd-done" id="sdDone" hidden></section>`
      + `<section class="review-sec" id="sdPos"><span class="skel-bar" style="width:70%"></span></section>`
      + `<section class="review-sec" id="sdHind" hidden></section>`
      + `<section class="review-sec review-conv-sec" id="sdDay" hidden></section>`;
  }

  // ---- what he does: Go, change, cancel, submit, the note, the pass, the end, a day he knows
  // one request of the day at a time: its answer replaces the day, its refusal is said in the panel
  let acting = false;
  async function act(call, then, at, next) {
    if (acting || !round) return;
    acting = true; err = ""; errAt = "";
    const was = ask, my = token, r = await call();
    acting = false;
    if (my !== token) return;
    if (!r.ok) return refused(r.problem, at || was || "next");
    if (was) delete asked_[was];
    ask = null; take(r.data);
    if (then) then(r.data);
    paintAll();
    // the focus goes to the next thing to do, never to the page's top (a form closed, a plan placed)
    const f = next && document.querySelector(next);
    if (f) f.focus({ preventScroll: false });
  }
  // the locked drawing of a position shows the position as it stands: its entry, its stop and its target
  function syncDrawing(old, now) {
    const list = ((ChartView.day && ChartView.day.drawings) || []).slice();
    const k = list.findIndex((x) => x.locked && x.tool === old.side && near(x.points[1].p, old.stop) && near(x.points[2].p, old.target));
    if (k < 0) return;
    const pts = list[k].points.map((pt, i) => ({ ...pt, p: [now.entry, now.stop, now.target][i] }));
    list[k] = { ...list[k], points: pts };
    if (ChartView.tools && ChartView.tools.setList) ChartView.tools.setList(list);
    saveDrawings(list);
  }
  async function go() {
    const d = drawn(), box = document.querySelector("#sdPos .is-draft"); if (!d || !box || !replay.atEnd) return;
    if (ChartView.chart) ChartView.chart.replay.pause();
    if (moving) await moving.catch(() => null); // his own Play moved the day: place at the moment it reached
    if (!round || !replay.atEnd) return;
    const body = { side: d.tool, stop: d.points[1].p, target: d.points[2].p, at: round.moment };
    if (box.dataset.plan) body.entry = d.points[0].p;
    if (grade) body.grade = grade;
    const words = (aiOn ? why : picks.join(" ")).trim();
    // the trade first, then his why checked against it: a refused Go saves nothing, and a second Go never saves the why
    // twice (the review of Chapter 5, M6). The trade never waits for the why's check of the chart either (L5)
    act(async () => {
      const placed = await API().position(course.id, round.id, body, API().newKey());
      if (!placed.ok || !words) return placed;
      const w = await API().why(course.id, round.id, { words }, API().newKey());
      if (!w.ok && root.toast) toast(`The trade is placed. Your why was not saved: ${w.problem.detail || w.problem.title}`, true);
      return w.ok ? w : placed;
    }, () => {
      grade = null; why = ""; picks = [];
      const mine = (round.positions || [])[(round.positions || []).length - 1];
      // placed: it stays as placed, at the entry the server took (the price now when it was not a plan)
      const list = ((ChartView.day && ChartView.day.drawings) || []).map((x) => (x.id === d.id ? { ...x, locked: true, points: mine ? x.points.map((pt, i) => (i === 0 ? { ...pt, p: mine.entry } : pt)) : x.points } : x));
      if (ChartView.tools && ChartView.tools.setList) ChartView.tools.setList(list);
      saveDrawings(list);
      if (mine && aiOn) talk(mine.id, null, true); // Claude opens the trade's talk, when he has Claude on
    }, "draft", "#sdPos .is-open [data-ask], #sdPos .is-open [data-talk-stop], #sdPos .is-open textarea:not([disabled]), #sdPos .review-fold");
  }
  async function submitTrade(pid) {
    const my = token, r = await API().submit(course.id, round.id, pid, API().newKey());
    if (my !== token) return;
    if (!r.ok) {
      if (API().kind(r.problem) === "trade-submitted") { const again = await API().round(course.id, round.id); if (again.ok && my === token) { take(again.data); paintAll(); } return; } // submitted in another tab
      return refused(r.problem, "submit:" + pid);
    }
    take(r.data); paintAll();
    const f = document.querySelector("#sdPos [data-tool], #sdEnd, #sdPos [data-ask=pass]"); if (f) f.focus(); // the next thing to do
  }
  function asked(form) {
    const kind = form.dataset.ask, words = ((form.querySelector("textarea") || {}).value || "").trim(), o = openPos();
    if (kind.startsWith("meaning:")) {
      const [, n, i] = kind.split(":").map(Number);
      return act(() => API().outcome(course.id, round.id, { why: n, claim: i, outcome: "meaning", words }, API().newKey()), () => { ask = null; }, kind, "#sdPos .sd-claims");
    }
    if (kind === "pass") return act(() => API().end(course.id, round.id, { why: words }, API().newKey()), null, "pass", "#sdNext");
    if (kind === "edit") return act(() => API().edit(course.id, round.id, { why: words }, API().newKey()), null, "edit", "#sdDone [data-ask=edit]");
    if (kind === "note") return act(() => API().note(course.id, round.id, { words, at: round.moment }, API().newKey()), null, "note", "#sdHind [data-ask=note]");
    if (kind === "cancel" && o) return act(() => API().cancel(course.id, round.id, o.id, { why: words, at: round.moment }, API().newKey()), null, "cancel", "#sdPos [data-submit]");
    if (kind === "change" && o) {
      const v = (n) => Number(form.querySelector(`[name=${n}]`).value);
      const old = { side: o.side, stop: o.stop, target: o.target };
      return act(() => API().change(course.id, round.id, o.id, { entry: v("entry"), stop: v("stop"), target: v("target"), at: round.moment, earlier: (o.earlier || []).length }, API().newKey()),
        (day) => { const now = (day.positions || []).find((p) => p.id === o.id); if (now) syncDrawing(old, now); }, "change", "#sdPos [data-ask=change]");
    }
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
      notes[key] = ctrl.signal.aborted || API().kind(r.problem) === "stopped" ? T.stopped : `${r.problem.detail || r.problem.title} You can submit the trade now and finish the talk later.`;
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

  // a whole window by the keys (PLAN.md Chapter 4): l or s takes a long or a short at the price now, a b c grades it,
  // Enter is Go, x is No trade today. Stepping is the replay's Shift and the arrows. Never while he types in a field,
  // with Ctrl, Alt or the Meta key held, or while a dialog is open
  document.addEventListener("keydown", (e) => {
    if (!shown || !round || on.readOnly || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const f = e.target;
    if (f && f.closest && f.closest("input, textarea, select, [contenteditable='true']")) return;
    if (document.querySelector("dialog[open]")) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const click = (sel) => { const b = document.querySelector(sel); if (!b || b.disabled || b.getAttribute("aria-disabled") === "true") return false; e.preventDefault(); b.click(); return true; };
    if ((k === "l" || k === "s") && !e.shiftKey && document.querySelector("#sdPos [data-tool], #sdPos .sd-pos.is-draft")) { // nothing open, or a draft not placed yet
      const bars = ChartView.chart && ChartView.chart.state.bars, last = bars && bars.length ? bars[bars.length - 1] : null;
      if (!replay.atEnd || !last) return click("#sdNow");
      e.preventDefault();
      const was = drawn();
      ChartView.tools.place(k === "l" ? "long" : "short", { t: last.time, p: last.close }, was && was.id);
      return;
    }
    if (["a", "b", "c"].includes(k) && !e.shiftKey) return click(`#sdPos .sd-grade [data-grade="${k.toUpperCase()}"]`);
    // Enter is Go only while nothing holds the focus, or the chart does: never from a summary, a row or a grip (review 4, L3)
    if (k === "Enter" && (!f || f === document.body || (f.closest && f.closest("#cvChart")))) return click("#sdGo");
    if (k === "x" && !e.shiftKey) return click('#sdPos [data-ask="pass"]');
  });

  document.addEventListener("click", (e) => {
    if (!shown || !round) return;
    if (e.target.closest && e.target.closest("#cvTfs .tf")) setTimeout(looked, 0); // a timeframe he opened
    const t = e.target.closest && e.target.closest("#simDetail button");
    if (!t || t.disabled || t.getAttribute("aria-disabled") === "true") return;
    if (t.id === "sdGo") return go();
    if (t.id === "sdPickAdd") {
      const v = Object.fromEntries([...document.querySelectorAll("#sdPos [data-pick]")].map((x) => [x.dataset.pick, x.value]));
      picks.push(PICK[pickType].say(v)); paintPos(); const b = $("sdPickAdd"); if (b) b.focus(); return;
    }
    if (t.dataset.unpick) { picks.splice(Number(t.dataset.unpick), 1); paintPos(); const b = $("sdPickAdd"); if (b) b.focus(); return; }
    if (t.dataset.outcome) {
      const n = Number(t.dataset.why), i = Number(t.dataset.claim);
      if (t.dataset.outcome === "meaning") { ask = `meaning:${n}:${i}`; err = ""; errAt = ""; paintPos(); const f = $("sdAsk"); if (f) f.focus(); return; }
      return act(() => API().outcome(course.id, round.id, { why: n, claim: i, outcome: t.dataset.outcome }, API().newKey()), null, "outcome", "#sdPos .sd-claims");
    }
    if (t.id === "sdReload") return location.reload();
    if (t.dataset.grade) { grade = grade === t.dataset.grade ? null : t.dataset.grade; return paintPos(); }
    if (t.dataset.submit) return submitTrade(t.dataset.submit);
    if (t.dataset.ask && t.type !== "submit") { const was = t.dataset.ask; ask = was; err = ""; errAt = ""; paintAll(); const f = $("sdAsk") || document.querySelector("#simDetail .sd-change input"); if (f) f.focus(); return; }
    if ("askOff" in t.dataset) { const was = ask; ask = null; err = ""; errAt = ""; paintAll(); const f = document.querySelector(`#simDetail [data-ask="${was}"]`) || document.querySelector("#sdPos [data-tool]"); if (f) f.focus(); return; }
    if (t.id === "sdEnd") return act(() => API().end(course.id, round.id, {}, API().newKey()), null, "next", "#sdNext");
    if (t.id === "sdKnown") return act(() => API().known(course.id, round.id, API().newKey()), null, "next", "#sdNext");
    if (t.id === "sdNext" && on.next) return on.next();
    if (t.id === "sdNow") return ChartView.dayGo(round.moment);
    if (t.dataset.tool) { ChartView.tools.select(t.dataset.tool); if (root.toast) toast(`Click on the chart where you enter: the ${t.dataset.tool} is drawn there.`); return; }
    if (t.dataset.fold) { folds[t.dataset.fold] = !folds[t.dataset.fold]; t.setAttribute("aria-expanded", String(!folds[t.dataset.fold])); t.closest(".review-sec-h").nextElementSibling.hidden = !!folds[t.dataset.fold]; return; }
    if (t.dataset.talkStop) return stopTalk(t.dataset.talkStop);
    if (t.dataset.talkStart) return talk(t.dataset.talkStart, null, true);
    if (t.dataset.right) {
      const sid = t.dataset.right;
      // his word is written on the setup, then the day is read again with it
      return act(async () => { const r = await API().howDo(course.id, "setups", sid, "right", { round: round.id }, API().newKey()); return r.ok ? API().round(course.id, round.id) : r; }, null, "right:" + sid, "#sdNext");
    }
    if (t.dataset.read) { const id = t.dataset.read; return act(() => API().readTrade(course.id, round.id, id, API().newKey()), null, "kept:" + id, `#simDetail [data-kept-fix="${id}"]`); }
    if (t.dataset.keptFix) { keptFix = t.dataset.keptFix; for (const k of Object.keys(keptDraft)) delete keptDraft[k]; paintPos(); const f = document.querySelector("#simDetail .sd-kept-fix input"); if (f) f.focus(); return; }
    if ("keptOff" in t.dataset) { const id = t.dataset.keptOff; keptFix = null; paintPos(); const f = document.querySelector(`#simDetail [data-kept-fix="${id}"]`); if (f) f.focus(); return; }
  });
  // the trades he unfolds by hand stay unfolded through the repaints. Read from his click on the summary, never from the
  // toggle a repaint fires itself
  document.addEventListener("click", (e) => {
    const sm = shown && e.target.closest && e.target.closest("#simDetail details.sd-pos > summary");
    if (!sm) return;
    const d = sm.parentElement;
    setTimeout(() => { if (d.open) opened.add(d.dataset.trade); else opened.delete(d.dataset.trade); }, 0);
  });
  document.addEventListener("change", (e) => {
    if (e.target.id !== "sdPickType" || !shown) return;
    pickType = e.target.value; paintPos(); const f = $("sdPickType"); if (f) f.focus();
  });
  document.addEventListener("input", (e) => { // his unsent words, kept through the repaints of every candle
    const f = e.target.closest && e.target.closest("#simDetail .sd-talk");
    if (f) drafts[f.dataset.talk] = e.target.value;
    const a = e.target.closest && e.target.closest("#simDetail .sd-ask");
    if (a && a.dataset.ask === "change") { const o = openPos(); asked_.change = { ...(asked_.change && o && asked_.change.id === o.id ? asked_.change : {}), id: o && o.id, [e.target.name]: e.target.value }; }
    else if (a) asked_[a.dataset.ask] = e.target.value;
    if (e.target.id === "sdWhy") why = e.target.value;
    if (e.target.closest && e.target.closest("#simDetail .sd-kept-fix")) keptDraft[e.target.name] = e.target.value;
  });
  document.addEventListener("submit", (e) => {
    const f = e.target; if (!shown || !round || !f.classList) return;
    if (f.classList.contains("sd-ask")) { e.preventDefault(); return asked(f); }
    if (f.classList.contains("sd-kept-fix")) {
      e.preventDefault();
      const id = f.dataset.kept, parts = Object.fromEntries([...f.querySelectorAll("input")].map((x) => [x.name, x.value]));
      return act(() => API().keepParts(course.id, round.id, id, parts, API().newKey()), () => { keptFix = null; for (const k of Object.keys(keptDraft)) delete keptDraft[k]; }, "kept:" + id, `#simDetail [data-kept-fix="${id}"]`);
    }
    if (!f.classList.contains("sd-talk")) return;
    e.preventDefault();
    const words = (drafts[f.dataset.talk] || "").trim();
    if (words) talk(f.dataset.talk, words, false);
  });

  root.SimulatorDay = {
    // c: the simulation, rid: the day, hooks: { title, home, homeName, readOnly, changed(day), next(), nextLabel() }
    async show(c, rid, hooks) {
      if (shown && course && course.id === c.id && round && round.id === rid) return;
      if (box) box.flush();
      const my = ++token;
      shown = true; course = c; on = hooks || {}; round = null; ask = null; grade = null; why = ""; picks = []; pickType = "bias";
      fetch("/api/settings", { cache: "no-store" }).then((r) => r.json()).then((j) => { const was = aiOn; aiOn = !(j.settings && j.settings.claude === false); if (was !== aiOn && round && my === token) paintAll(); }).catch(() => { /* Claude stays as it was */ }); err = ""; errAt = ""; lookedTf = null; moving = null; keptFix = null; opened.clear();
      for (const k of Object.keys(keptDraft)) delete keptDraft[k];
      for (const k of Object.keys(asked_)) delete asked_[k];
      talks.clear(); for (const o of [notes, drafts]) for (const k of Object.keys(o)) delete o[k];
      const el = $("simDetail"); if (el) el.innerHTML = frame();
      const r = await API().round(c.id, rid);
      if (my !== token) return;
      if (!r.ok) { if (el) el.innerHTML = emptyState(T.offline); return; }
      round = r.data; replay = { moment: round.moment, atEnd: true };
      box = boxOf(c.id, rid, my); round.drawings = on.readOnly || ended() ? round.drawings || [] : box.load(round.drawings || []); // what was kept while the desk was away goes in now
      watchPending();
      paintAll(); openChart(); looked(); // the timeframe the day opens on is the first he sees
    },
    hide() {
      if (!shown && !mounted) return;
      if (box) box.flush(); shown = false; token++; talks.clear(); round = null;
      if (mounted) { ChartView.closeDay(); ChartView.unmount(); mounted = false; }
    },
  };
})(window);
