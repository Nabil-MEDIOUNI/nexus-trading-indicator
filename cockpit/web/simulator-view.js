// The Simulator (docs/simulator-levels-proposal.md): he teaches the system his own way of reading and trading, on real past
// days played blind. It is one path, like a Duolingo course: its home is the path, the first visit is a short onboarding.
// A level opens when the system knows everything of the one before, never after a count of days. Its addresses:
//   /simulator              the path (the onboarding while nothing is started)
//   /simulator/start        the onboarding, to start over (Settings)
//   /simulator/days/<day>   a day, in the Reviews page's frame: its panel and the chart (simulator-day.js)
// An address of before (/simulator/<an old id>, /simulator/new) leads to the path. The pieces are the platform's own: .rp-head,
// .rp-card, .btn, the Reviews frame (.review, .review-panel, .review-chart), emptyState.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ic = (name, cls) => `<svg class="ic${cls ? " " + cls : ""}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
  const API = () => root.SimulatorApi;
  const EMPTY = {
    offline: { icon: "sim", title: "The server does not answer", text: "Check that the Cockpit is running, then reload.", action: null },
    noDay: { icon: "sim", title: "Day not found", text: "Your path has no day at this address.", action: { label: "Back to your path", href: "/simulator" } },
  };
  // how a day works, said in the onboarding
  const STEPS = [
    ["Open a past day", "A real day of one of your markets. The coin and the date stay hidden, and the day starts at 07:00."],
    ["Replay it and draw", "Go back and forward as you like. Draw your read. A long or a short drawn on the chart is your position."],
    ["Teach it", "Claude asks about what you drew and why. What it learns stays, and the next level opens once it knows everything of this one."],
  ];
  const steps = () => `<ol class="sim-steps">${STEPS.map(([h, t]) => `<li><b>${h}</b><span>${t}</span></li>`).join("")}</ol>`;
  const STYLES = [["scalp", "Scalping", "Trades of minutes. A day opens on the 5m chart."], ["day", "Day trading", "In and out the same day. A day opens on the 15m chart."], ["swing", "Swing trading", "Trades that run for days. A day opens on the 1H chart."]];
  const SESSIONS = [["london", "London", "08:00 to 11:00"], ["after_london", "After London", "11:00 to 15:30"], ["ny_am", "NY AM", "15:30 to 17:00"], ["ny_midday", "NY midday", "17:00 to 19:30"], ["ny_pm", "NY PM", "19:30 to 22:00"]];
  // the levels (docs/simulator-levels-proposal.md): what each one teaches the system
  const LEVELS = [
    ["How you read", "Every tool you use, in every situation it meets, and the system marking what you would mark."],
    ["When you act", "When you take a trade and when you pass, and where your stop and target go."],
    ["Your setups", "Your reasons grouped into setups you name, each finding your own trades again."],
    ["Unseen days", "The same on days neither of you has seen, and on days that come back."],
    ["The account", "Played as the Kraken account: +10 percent passes, -6 percent ends it."],
  ];
  const crumbs = (list) => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${list.map(([label, href], i) => (i === list.length - 1 ? `<li aria-current="page">${esc(label)}</li>` : `<li><a href="${href}">${esc(label)}</a></li>`)).join("")}</ol></nav>`;
  const fmtR = (v) => { const x = Math.round(v * 10) / 10; return `${x > 0 ? "+" : ""}${(x === 0 ? 0 : x).toFixed(1)}R`; };
  const sk = (w) => `<span class="skel-bar" style="width:${w}"></span>`;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  function figures(list) {
    const ps = list.flatMap((d) => d.positions || []), done = ps.filter((p) => p.result && Number.isFinite(p.result.R) && p.result.exit !== "no trade");
    return { positions: ps.length, closed: done.length, hit: done.filter((p) => p.result.exit === "target").length, R: done.reduce((a, p) => a + p.result.R, 0) };
  }

  let shown = false, lastPath = "", token = 0, busy = false;
  let course = null, days = null; // his path on the server and its days, as last answered
  const frame = (on) => document.documentElement.classList.toggle("review-on", on); // the Reviews page's full width layout, for a day
  const body = () => $("simulatorBody");

  // his path and its days: true, or 0 when the server does not answer. course is null while nothing is started
  async function load(fresh) {
    if (!fresh && days) return true;
    const r = await API().list();
    if (!r.ok) return 0;
    const cur = r.data.courses.find((x) => x.status === "locked");
    course = null; days = [];
    if (cur) { // the path in full (its answers: the day's chart and sessions read them), and its days
      const [g, l] = await Promise.all([API().get(cur.id), API().rounds(cur.id)]);
      if (!g.ok) return 0;
      course = g.data; days = l.ok ? l.data.rounds : [];
    }
    return true;
  }

  // ---- the onboarding: four short steps, each one question, then the first day (Duolingo's onboarding: a few questions,
  // then straight into the first lesson). Every answer is used: the style sets the day's chart, the sessions the replay's stops
  const draft = { step: 0, style: "day", sessions: ["london", "ny_am", "ny_pm"], name: "", err: "", key: null };
  const STEP_NAMES = ["Your trading", "Your sessions", "How it works", "Its name"];
  // focus: a step changed by his hand (Continue, Back): its first field takes the focus. Never on arrival (the rail keeps it)
  function onboarding(again, focus) {
    frame(false); token++;
    const k = draft.step, last = k === STEP_NAMES.length - 1;
    const choice = (name, value, label, text, type, on) => `<label class="sim-choice"><input type="${type}" name="${name}" value="${value}"${on ? " checked" : ""}><span><b>${label}</b><span>${text}</span></span></label>`;
    const parts = [
      `<fieldset class="sim-field"><legend>How do you trade?</legend><div class="sim-choices">${STYLES.map(([v, l, t]) => choice("simStyle", v, l, t, "radio", draft.style === v)).join("")}</div></fieldset>`,
      `<fieldset class="sim-field" aria-describedby="simSessHint"><legend>Which sessions do you trade?</legend><p class="k" id="simSessHint">The replay's menu goes to each one you pick. You can still go anywhere in a day.</p><div class="sim-choices">${SESSIONS.map(([v, l, t]) => choice("simSess", v, l, t, "checkbox", draft.sessions.includes(v))).join("")}</div></fieldset>`,
      `<div class="sim-field"><p class="sim-legend">How it works</p>${steps()}</div>`,
      `<div class="sim-field"><label for="simNewName">Name your path</label><input type="text" id="simNewName" maxlength="28" autocomplete="off" spellcheck="false" required aria-describedby="simNewName-hint simNewName-err"${draft.err ? ' aria-invalid="true"' : ""} value="${esc(draft.name)}"><p class="k" id="simNewName-hint">For example: My day trading. Up to 28 characters.</p></div>`,
    ];
    body().innerHTML = (again ? crumbs([["Simulator", "/simulator"], ["Start over"]]) : "")
      + `<form class="rp-card sim-new" id="simNewForm" novalidate aria-labelledby="simNewH"><div class="sim-new-top"><h2 id="simNewH">${again ? "Start over" : "Teach the system how you trade"}</h2><p class="k">Step ${k + 1} of ${STEP_NAMES.length}: ${STEP_NAMES[k]}</p>`
      + `<div class="sim-progress" role="progressbar" aria-label="Your answers" aria-valuemin="1" aria-valuemax="${STEP_NAMES.length}" aria-valuenow="${k + 1}"><span style="width:${((k + 1) / STEP_NAMES.length) * 100}%"></span></div></div>`
      + parts[k] + `<p class="sim-err" id="simNewName-err" role="alert">${esc(draft.err)}</p>`
      + `<div class="sim-actions">${k ? '<button type="button" class="btn" id="simNewBack">Back</button>' : again ? '<a class="btn" href="/simulator">Cancel</a>' : ""}<button type="submit" class="btn primary" id="simNewGo">${last ? "Start the first day" : "Continue"}</button></div></form>`;
    const first = focus && body().querySelector("input:checked, input[type=text]"); if (first) first.focus();
    if (root.setTitle) setTitle(again ? "Start over" : "Simulator", again ? "Simulator" : "");
  }
  function readStep() {
    const f = $("simNewForm"); if (!f) return;
    if (draft.step === 0) draft.style = (f.querySelector("input[name=simStyle]:checked") || {}).value || "day";
    if (draft.step === 1) draft.sessions = [...f.querySelectorAll("input[name=simSess]:checked")].map((x) => x.value);
    if (draft.step === 3) draft.name = $("simNewName").value.trim();
  }
  async function submitStep() {
    if (busy) return;
    const again = location.pathname.startsWith("/simulator/start");
    readStep(); draft.err = "";
    if (draft.step === 1 && !draft.sessions.length) { draft.err = "Pick one session at least."; return onboarding(again, true); }
    if (draft.step < STEP_NAMES.length - 1) { draft.step++; return onboarding(again, true); }
    if (!draft.name) { draft.err = "Give your path a name."; return onboarding(again, true); }
    busy = true;
    const btn = $("simNewGo"); btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const key = draft.key || (draft.key = API().newKey()); // a double click or a retry: the same key, one path
    if (again && course) { const a = await API().archive(course.id, course.version, `${key}|before`); if (!a.ok && API().kind(a.problem) !== "course-archived") { busy = false; draft.err = a.problem.detail || a.problem.title; return onboarding(again, true); } }
    const r = await API().create({ name: draft.name, style: draft.style, sessions: draft.sessions }, key);
    if (r.ok) {
      const d = await API().deal(r.data.id, `${key}|first`); // its first day, under the path's own key: one first day
      busy = false;
      Object.assign(draft, { step: 0, name: "", err: "", key: null });
      days = null;
      go(d.ok ? `/simulator/days/${d.data.id}` : "/simulator");
      if (!d.ok && root.toast) toast(d.problem.detail || d.problem.title, true);
      return;
    }
    busy = false; draft.key = null;
    const k = API().kind(r.problem), onName = ((r.problem.errors || [])[0] || {}).pointer === "/name";
    draft.err = k === "name-taken" ? "This name is taken by a path of before. Pick another." : k === "invalid" && onName ? "Use 1 to 28 characters, letters, digits and spaces." : r.problem.detail || r.problem.title;
    onboarding(again, true);
  }

  // ---- /simulator: the path, like Duolingo's: the level's skills in a winding column, each ringed by how well the system
  // knows it, the checkpoint at the end that opens the next level. Beside it: the level's progress, one way on, the gaps
  // in words, his days. The numbers are the server's knowledge map (simulator_knowledge.py), never the page's guess
  const TOOLS = [["structure", "Market structure", "chart"], ["choch_bos", "CHoCH and BOS", "zap"], ["ema", "EMA channel", "pulse"], ["fvg", "Fair value gaps", "vertical"], ["liquidity", "Liquidity", "arr-down"], ["sessions", "Sessions", "clock"], ["volume", "Volume", "volume"]];
  const ICON = Object.fromEntries(TOOLS.map(([k, , i]) => [k, i]));
  const pct = (x) => Math.round(Math.max(0, Math.min(1, x || 0)) * 100);
  let know = null; // the knowledge map, as last answered
  const ring = (p) => `<svg class="sim-ring-svg" viewBox="0 0 84 84" aria-hidden="true" focusable="false"><circle class="sim-ring-track" cx="42" cy="42" r="38" pathLength="100"/><circle class="sim-ring-fill" cx="42" cy="42" r="38" pathLength="100" stroke-dasharray="${p} 100"/></svg>`; // the fill is the server's confidence
  function itemsOf(k) {
    const by = new Map(((k && k.items) || []).map((x) => [x.key, x]));
    const out = TOOLS.map(([key, name]) => by.get(key) || { key, name, observations: 0, coverage: 0, confidence: 0, known: false, gaps: [] });
    for (const x of (k && k.items) || []) if (!ICON[x.key]) out.push(x); // the concepts he named
    return out;
  }
  function skill(x, i) {
    const state = x.known ? "known" : x.observations ? "learning" : "new", p = pct(Math.min(x.coverage || 0, (x.confidence || 0) / ((know && know.bar) || 0.8)));
    return `<li class="sim-skill" data-state="${state}"><button type="button" class="sim-skill-in" data-skill="${esc(x.key)}" aria-label="${esc(x.name)}, ${x.known ? "known" : `${p} percent known`}${(x.gaps || []).length ? `, ${plural(x.gaps.length, "gap", "gaps")}` : ""}" aria-haspopup="dialog">`
      + `<span class="sim-ring" aria-hidden="true">${ring(p)}<span class="sim-ring-in">${ic(ICON[x.key] || "note")}</span></span><span class="sim-skill-t">${esc(x.name)}</span></button></li>`;
  }
  async function pathPage() {
    frame(false);
    const my = ++token;
    if (!days) body().innerHTML = `<div class="rp-head sim-head"><h2>Simulator</h2></div><div class="sim-home">${sk("100%")}</div>`;
    const ok = await load(true);
    if (my !== token) return;
    if (ok !== true) { body().innerHTML = emptyState(EMPTY.offline); return; }
    if (!course) return onboarding(false);
    const k = await API().knowledge(course.id);
    if (my !== token) return;
    know = k.ok ? k.data : null;
    const items = itemsOf(know), level = Math.max(0, ((know && know.level) || 1) - 1), used = items.filter((x) => x.observations), known = items.filter((x) => x.known);
    const open = days.find((d) => d.moment < d.end), f = figures(days);
    const gaps = items.flatMap((x) => (x.gaps || []).map((g) => [x.name, g])).slice(0, 4);
    const rv = (know && know.review) || { due: false, answered_since: 0, every: 5, last: null };
    const bookState = rv.due ? "due" : rv.last ? "known" : "locked";
    const book = `<li class="sim-skill sim-book" data-state="${bookState}"><button type="button" class="sim-skill-in" id="simReview" aria-label="Review: ${rv.due ? "Claude's recap is ready to write" : rv.last ? "read the last recap" : `opens after ${rv.every - rv.answered_since} more answers`}"${!rv.due && !rv.last ? ' aria-disabled="true"' : ""}><span class="sim-ring" aria-hidden="true">${ring(Math.round((Math.min(rv.answered_since, rv.every) / rv.every) * 100))}<span class="sim-ring-in">${ic("book")}</span></span><span class="sim-skill-t">Review</span></button></li>`;
    const chest = `<li class="sim-skill sim-chest" data-state="${know && know.next_open ? "known" : "locked"}"><span class="sim-skill-in" role="img" aria-label="Checkpoint: ${know && know.next_open ? "open" : "opens when every skill you use is known"}"><span class="sim-ring" aria-hidden="true">${ring(know && know.next_open ? 100 : 0)}<span class="sim-ring-in">${ic(know && know.next_open ? "review" : "lock")}</span></span><span class="sim-skill-t">Checkpoint</span></span></li>`;
    const side = `<aside class="sim-aside" aria-label="Where you are">`
      + `<section class="rp-card sim-card" aria-labelledby="simProgH"><h3 id="simProgH">Your progress</h3>`
      + `<div class="sim-progress" role="progressbar" aria-label="Skills known" aria-valuemin="0" aria-valuemax="${Math.max(1, used.length)}" aria-valuenow="${known.length}"><span style="width:${used.length ? (known.length / used.length) * 100 : 0}%"></span></div>`
      + `<p class="k">${used.length ? `${known.length} of ${used.length} skills you use are known.` : "No skill shown yet. Your first day starts it."} The next level opens when all of them are.</p>`
      + `<button type="button" class="btn primary sim-go" id="simStart">${open ? "Continue your day" : days.length ? "Start a day" : "Start your first day"}</button></section>`
      + `<section class="rp-card sim-card" aria-labelledby="simGapsH"><h3 id="simGapsH">What it still misses</h3>${gaps.length ? `<ul class="sim-gaps">${gaps.map(([n, g]) => `<li><b>${esc(n)}</b><span>${esc(g)}</span></li>`).join("")}</ul>` : `<p class="k">${used.length ? "No gap in the skills you have shown." : "Its gaps show here once you have drawn."}</p>`}<p class="k">The next day is picked to show it what it misses.</p></section>`
      + (days.length ? `<details class="rp-card sim-card sim-days"><summary>Your days <span class="k">${days.filter((d) => d.moment >= d.end).length} played${open ? ", 1 open" : ""}${f.closed ? `, ${fmtR(f.R)}` : ""}</span></summary><ol>${days.map((d, i) => { const g = figures([d]); return `<li><a href="/simulator/days/${esc(d.id)}">Day ${i + 1}</a><span class="k">${d.moment < d.end ? "Open" : g.closed ? fmtR(g.R) : g.positions ? plural(g.positions, "position", "positions") : "Read"}</span></li>`; }).reverse().join("")}</ol></details>` : "")
      + `</aside>`;
    body().innerHTML = `<div class="rp-head sim-head"><h2>${esc(course.name)}</h2></div><div class="sim-home"><div class="sim-main">`
      + `<section class="sim-unit" aria-labelledby="simLevelH"><header class="sim-unit-h"><p class="sim-kicker">Level ${level + 1} of ${LEVELS.length}</p><h3 id="simLevelH">${LEVELS[level][0]}</h3><p class="k">${LEVELS[level][1]}</p></header><ol class="sim-skills">${items.map(skill).join("")}${book}${chest}</ol></section>`
      + LEVELS.slice(level + 1).map(([n, t], i) => `<section class="sim-unit sim-locked" aria-labelledby="simLevel${i}"><header class="sim-unit-h"><p class="sim-kicker">${ic("lock", "sm")}Level ${level + i + 2}</p><h3 id="simLevel${i}">${n}</h3><p class="k">${t}</p></header></section>`).join("")
      + `</div>${side}</div><div class="sim-pop" id="simPop" popover></div>`
      + `<dialog class="review-dlg sim-rv-dlg" id="simRvDlg" aria-labelledby="simRvH"><h3 id="simRvH">What it learned</h3><div id="simRvBody"></div><div class="review-dlg-btns"><button type="button" class="btn" id="simRvClose">Close</button></div></dialog>`;
    if (root.setTitle) setTitle("Simulator");
  }
  // the review: Claude's recap of what it learned, item by item, and his word where it is wrong
  let rvCall = null;
  const rvItem = (rv, x) => `<section class="sim-rv-item"><h4>${esc(x.name)}</h4><p>${esc(x.says)}</p>${x.asks ? `<p class="k">${esc(x.asks)}</p>` : ""}`
    + (x.correction ? `<p class="sim-rv-his"><b>You said</b> ${esc(x.correction.words)}</p>` : `<form class="sim-rv-fix" data-rv="${esc(rv.id)}" data-item="${esc(x.item)}" novalidate><label class="sr" for="rv-${esc(x.item)}">What it got wrong, in your words</label><input type="text" id="rv-${esc(x.item)}" maxlength="500" autocomplete="off" placeholder="That's not it: in your words"><button type="submit" class="btn">Send</button></form>`)
    + `</section>`;
  function paintReview(rv) { const b = $("simRvBody"); if (b) b.innerHTML = rv && rv.items.length ? rv.items.map((x) => rvItem(rv, x)).join("") : `<p class="k">No recap yet.</p>`; }
  async function openReview() {
    const dlg = $("simRvDlg"); if (!dlg || !course) return;
    const due = know && know.review && know.review.due;
    dlg.showModal();
    if (!due) { $("simRvBody").innerHTML = sk("100%"); const r = await API().reviews(course.id); paintReview(r.ok ? r.data.reviews[0] : null); return; }
    const ctrl = new AbortController(), call = `rv${Date.now().toString(36)}`;
    rvCall = { ctrl, call };
    $("simRvBody").innerHTML = `<div class="review-msg claude thinking"><span class="who">Claude</span><div class="txt">Writing what it learned from your answers.</div><button type="button" class="btn ghost sm review-stop" id="simRvStop">Stop</button></div>`;
    const r = await API().review(course.id, API().newKey(), call, ctrl.signal);
    rvCall = null;
    if (!r.ok) { $("simRvBody").innerHTML = `<p class="k" role="status">${esc(ctrl.signal.aborted ? "Stopped. Nothing was written." : r.problem.detail || r.problem.title)}</p>`; return; }
    paintReview(r.data);
    const k = await API().knowledge(course.id); if (k.ok) know = k.data;
  }
  // a skill pressed: what the system knows of it and what it misses, and the way to practise it
  function showSkill(btn) {
    const x = itemsOf(know).find((i) => i.key === btn.dataset.skill), pop = $("simPop"); if (!x || !pop) return;
    const p = pct(Math.min(x.coverage || 0, (x.confidence || 0) / ((know && know.bar) || 0.8)));
    pop.innerHTML = `<h3>${esc(x.name)}</h3><p class="k">${x.known ? "Known: the system marks it as you do, in every situation you met." : x.observations ? `${p} percent known, from ${plural(x.observations, "time", "times")} you showed it.` : "Not shown yet."}</p>`
      + ((x.gaps || []).length ? `<ul class="sim-gaps">${x.gaps.slice(0, 3).map((g) => `<li><span>${esc(g)}</span></li>`).join("")}</ul>` : "")
      + `<button type="button" class="btn primary" id="simPractice">${days.find((d) => d.moment < d.end) ? "Continue your day" : "Practise it"}</button>`;
    try { pop.showPopover(); } catch (e) { pop.setAttribute("data-open", ""); }
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth;
    pop.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`; pop.style.top = `${r.bottom + 8}px`;
    const go = $("simPractice"); if (go) go.focus();
  }
  async function startDay() {
    const open = days && days.find((d) => d.moment < d.end);
    if (open) { go(`/simulator/days/${open.id}`); return; } // the open day first: one day at a time
    if (busy || !course) return;
    busy = true;
    const b = $("simStart"); if (b) b.setAttribute("aria-disabled", "true");
    const r = await API().deal(course.id, API().newKey());
    busy = false; if (b) b.removeAttribute("aria-disabled");
    if (!r.ok) { if (root.toast) toast(r.problem.detail || r.problem.title, true); return; }
    days = days.concat([r.data]);
    go(`/simulator/days/${r.data.id}`);
  }

  // ---- /simulator/days/<day>: the Reviews page's frame with one sidebar: the day's panel and the chart (simulator-day.js)
  async function dayPage(rid) {
    frame(true);
    const my = ++token;
    const ok = await load(false);
    if (my !== token) return;
    if (ok !== true) { frame(false); body().innerHTML = emptyState(EMPTY.offline); return; }
    if (!course) { frame(false); history.replaceState(history.state, "", "/simulator"); return pathPage(); }
    const i = days.findIndex((d) => d.id === rid);
    if (i < 0) { frame(false); body().innerHTML = crumbs([["Simulator", "/simulator"], ["Not found"]]) + emptyState(EMPTY.noDay); return; }
    if (!$("simFrame")) {
      body().innerHTML = `<div class="sim-crumbs" id="simCrumbs"></div><div class="review sim-review" id="simFrame">`
        + `<section class="review-panel" aria-labelledby="simDayH"><h2 class="sr" id="simDayH">The day</h2><div class="review-detail" id="simDetail"></div></section><div class="review-chart" id="simChart"></div></div>`;
    }
    $("simCrumbs").innerHTML = crumbs([["Simulator", "/simulator"], [`Day ${i + 1}`]]);
    root.SimulatorDay.show(course, rid, i + 1, { level: LEVELS[0][0], changed: (d) => { const k = (days || []).findIndex((x) => x.id === d.id); if (k >= 0) days[k] = d; }, next: startDay });
    if (root.setTitle) setTitle(`Day ${i + 1}`, "Simulator");
  }

  // ---- the addresses
  function route() {
    lastPath = location.pathname;
    const path = (location.pathname.startsWith("/simulator") ? location.pathname : "/simulator").replace(/\/+$/, "") || "/simulator";
    let m;
    if (!/^\/simulator\/days\//.test(path)) root.SimulatorDay.hide();
    if ((m = path.match(/^\/simulator\/days\/(r[0-9]{1,9})$/))) return dayPage(m[1]);
    if (path === "/simulator/start") return load(false).then(() => onboarding(true));
    if (path !== "/simulator") history.replaceState(history.state, "", "/simulator"); // an address of before, or of nothing: the path
    return pathPage();
  }
  function go(path) { history.pushState({ nx: 1 }, "", path); route(); }

  document.addEventListener("click", (e) => {
    if (!shown) return;
    const t = e.target.closest && e.target.closest("#simulatorBody button"); // its links are the desk's own (main.js)
    if (!t) return;
    if ((t.id === "simStart" || t.id === "simPractice") && t.getAttribute("aria-disabled") !== "true") { const p = $("simPop"); if (p) { try { p.hidePopover(); } catch (err) { p.removeAttribute("data-open"); } } return startDay(); }
    if (t.dataset.skill) return showSkill(t);
    if (t.id === "simReview" && t.getAttribute("aria-disabled") !== "true") return openReview();
    if (t.id === "simRvClose") { $("simRvDlg").close(); if (!rvCall) pathPage(); return; }
    if (t.id === "simRvStop" && rvCall) { rvCall.ctrl.abort(); fetch("/api/reviews/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ call: rvCall.call }), cache: "no-store" }).catch(() => {}); return; }
    if (t.id === "simNewBack") { readStep(); draft.err = ""; draft.step = Math.max(0, draft.step - 1); return onboarding(location.pathname.startsWith("/simulator/start"), true); }
  });
  document.addEventListener("submit", (e) => { if (e.target.id !== "simNewForm") return; e.preventDefault(); submitStep(); });
  document.addEventListener("submit", async (e) => { // his word on a recap that got it wrong
    const f = e.target; if (!f.classList || !f.classList.contains("sim-rv-fix") || !course) return;
    e.preventDefault();
    const words = f.querySelector("input").value.trim(); if (!words) return;
    const r = await API().correct(course.id, f.dataset.rv, { item: f.dataset.item, words }, API().newKey());
    if (r.ok) paintReview(r.data); else if (root.toast) toast(r.problem.detail || r.problem.title, true);
  });

  root.SimulatorView = {
    route,
    show() { if (shown && lastPath === location.pathname) return; shown = true; route(); },
    hide() { shown = false; lastPath = ""; token++; frame(false); root.SimulatorDay.hide(); },
  };
})(window);
