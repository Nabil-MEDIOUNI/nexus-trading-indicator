// The Simulator (docs/simulator.md, The path): he trades real past days played blind, and the system learns how he finds
// his trades. Each simulation follows the same path: four levels, each opened by evidence and never by a count of days,
// then it graduates into a system whose Backtest, Forward and Live pages carry on. Its addresses:
//   /simulator                          his simulations (the onboarding while he has none)
//   /simulator/new                      the onboarding of a new one
//   /simulator/<id>                     a simulation's path
//   /simulator/<id>/levels/<n>          a level's page
//   /simulator/<id>/days/<day>          a day, in the Reviews page's frame (simulator-day.js)
// An address of before leads to the list. The pieces are the platform's own: .rp-head, .rp-card, .btn, .review-dlg, the
// Reviews frame, emptyState.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ic = (name, cls) => `<svg class="ic${cls ? " " + cls : ""}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
  const API = () => root.SimulatorApi;
  const EMPTY = {
    offline: { icon: "sim", title: "The server does not answer", text: "Check that the Cockpit is running, then reload.", action: null },
    noSim: { icon: "sim", title: "Simulation not found", text: "There is no simulation at this address.", action: { label: "Your simulations", href: "/simulator" } },
    noDay: { icon: "sim", title: "Day not found", text: "This simulation has no day at this address.", action: { label: "Back", href: "/simulator" } },
  };
  // how a simulation works, said in the onboarding
  const STEPS = [
    ["Trade past days", "A real day of one of your markets, with the coin and the date hidden. Replay it and draw as you always do. A long or a short you draw is your trade."],
    ["Explain each trade", "Claude asks what you saw, why there, and what would have made you pass. You keep your reasons in your own words."],
    ["Turn them into setups", "Your reasons become setups you write. They are checked on new days, measured in R and played as the Kraken account. A simulation that graduates becomes a system."],
  ];
  const steps = () => `<ol class="sim-steps">${STEPS.map(([h, t]) => `<li><b>${h}</b><span>${t}</span></li>`).join("")}</ol>`;
  const STYLES = [["scalp", "Scalping", "Trades of minutes. A day opens on the 5m chart."], ["day", "Day trading", "In and out the same day. A day opens on the 15m chart."], ["swing", "Swing trading", "Trades that run for days. A day opens on the 1H chart."]];
  const SESSIONS = [["london", "London", "08:00 to 11:00"], ["after_london", "After London", "11:00 to 15:30"], ["ny_am", "NY AM", "15:30 to 17:00"], ["ny_midday", "NY midday", "17:00 to 19:30"], ["ny_pm", "NY PM", "19:30 to 22:00"]];
  // the path (docs/simulator.md): the four levels, then the system's own pages
  const LEVELS = [
    ["Trade and explain", "Trade past days as you always do. After each trade, Claude asks what you saw and why you took it, and you keep your reasons in your own words."],
    ["Write your setups", "Claude groups your trades by your reasons. You name each group and write it in your words: the market around it, where you look, the entry, the stop, the target and when you pass."],
    ["Trade by your setups", "Keep trading new days. Name the setup of each trade before you place it, and Claude checks it against what you wrote."],
    ["Measure", "Each setup you keep is measured in R on new days and played on a Kraken account. The account passes at +10 percent and ends at -6 percent, or on a day that loses 3 percent."],
  ];
  const AFTER = [
    ["rules", "Your rules", "Each setup written as code with Claude, said back in plain words, checked against your own trades, kept on your word."],
    ["backtest", "Backtest", "Your rules tested on every past day before the newest 12 months: all years, and the last 5 years alone."],
    ["forward", "Forward test", "Your kept rules on new days as they happen, once you start Live. Each trade that ends is the forward test."],
    ["live", "Live", "Your system on the market, paused until you start it. A fading setup goes back to the Simulator on your word."],
  ];
  const PARTS = [["context", "The market around it"], ["where", "Where and when you look"], ["entry", "What makes you enter"], ["stop", "Where the stop goes"], ["target", "What draws the target"], ["pass", "When you pass"]];
  const crumbs = (list) => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${list.map(([label, href], i) => (i === list.length - 1 ? `<li aria-current="page">${esc(label)}</li>` : `<li><a href="${href}">${esc(label)}</a></li>`)).join("")}</ol></nav>`;
  const fmtR = (v) => { const x = Math.round(v * 10) / 10; return `${x > 0 ? "+" : ""}${(x === 0 ? 0 : x).toFixed(1)}R`; };
  const sk = (w) => `<span class="skel-bar" style="width:${w}"></span>`;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const clock = (ms) => (root.NexusKillzones ? NexusKillzones.berlinTime(ms) : "");
  const weekday = (ms, long) => new Date(ms).toLocaleString("en-GB", { timeZone: "Europe/Berlin", weekday: long ? "long" : "short" });
  const pct = (x) => Math.round(Math.max(0, Math.min(1, x || 0)) * 100);

  let shown = false, lastPath = "", token = 0, busy = false;
  let list = null, sim = null, days = [], path = null, rules = null, bt = null; // his simulations, the one on screen with its days, its path and, once a system, its rules
  const frame = (on) => document.documentElement.classList.toggle("review-on", on); // the Reviews page's full width layout, for a day
  const body = () => $("simulatorBody");
  const home = () => `/simulator/${sim.id}`;

  async function loadList() {
    const r = await API().list();
    if (!r.ok) return false;
    list = r.data.courses.filter((x) => x.status !== "archived");
    return true;
  }
  // one simulation, its days and its path: true, false when the server does not answer, null when there is none
  async function loadSim(cid, fresh) {
    if (!fresh && sim && sim.id === cid && path) return true;
    const [g, l, p] = await Promise.all([API().get(cid), API().rounds(cid), API().path(cid)]);
    if (!g.ok) return g.status === 404 ? null : false;
    if (!sim || sim.id !== cid) drafts = []; // Claude's drafts belong to the simulation they were made for
    sim = g.data; days = l.ok ? l.data.rounds : []; path = p.ok ? p.data : null; rules = null;
    bt = null;
    if (path && path.graduated) {
      const [r, b] = await Promise.all([API().rules(cid), API().backtest(cid)]);
      rules = r.ok ? r.data.rules : []; bt = b.ok ? b.data : null;
    }
    return !!path;
  }
  async function refreshPath() { if (!sim) return null; const p = await API().path(sim.id); if (p.ok) path = p.data; return path; }

  // a trade by its key (its day and its place in it): the day, the position and a short line about it
  function tradeOf(key) {
    const [rid, i] = String(key).split("#"), d = days.find((x) => x.id === rid), p = d && (d.positions || [])[Number(i)];
    if (!p) return null;
    const res = p.result && Number.isFinite(p.result.R) && p.result.exit !== "no trade" ? fmtR(p.result.R) : p.result ? "no fill" : "open";
    return { day: d, pos: p, res, short: `${weekday(p.at)} ${clock(p.at)} ${p.side}`, line: `${weekday(p.at)} ${clock(p.at)}, ${p.side}, ${res}` };
  }
  function dayLine(d) {
    const ps = d.positions || [], done = ps.filter((p) => p.result && Number.isFinite(p.result.R) && p.result.exit !== "no trade");
    return d.moment < d.end ? "Open" : done.length ? `${plural(ps.length, "trade", "trades")}, ${fmtR(done.reduce((a, p) => a + p.result.R, 0))}` : ps.length ? plural(ps.length, "trade", "trades") : "No trade";
  }

  // ---- the onboarding: four short steps, one question each, then the first day
  const draft = { step: 0, style: "day", sessions: ["london", "ny_am", "ny_pm"], name: "", err: "", key: null };
  const STEP_NAMES = ["Your trading", "Your sessions", "How it works", "Its name"];
  function onboarding(again, focus) {
    frame(false); token++;
    const k = draft.step, last = k === STEP_NAMES.length - 1;
    const choice = (name, value, label, text, type, on) => `<label class="sim-choice"><input type="${type}" name="${name}" value="${value}"${on ? " checked" : ""}><span><b>${label}</b><span>${text}</span></span></label>`;
    const parts = [
      `<fieldset class="sim-field"><legend>How do you trade?</legend><div class="sim-choices">${STYLES.map(([v, l, t]) => choice("simStyle", v, l, t, "radio", draft.style === v)).join("")}</div></fieldset>`,
      `<fieldset class="sim-field" aria-describedby="simSessHint"><legend>Which sessions do you trade?</legend><p class="k" id="simSessHint">The replay's menu jumps to each one you pick. You can still go anywhere in a day.</p><div class="sim-choices">${SESSIONS.map(([v, l, t]) => choice("simSess", v, l, t, "checkbox", draft.sessions.includes(v))).join("")}</div></fieldset>`,
      `<div class="sim-field"><p class="sim-legend">How it works</p>${steps()}</div>`,
      `<div class="sim-field"><label for="simNewName">Name this simulation</label><input type="text" id="simNewName" maxlength="28" autocomplete="off" spellcheck="false" required aria-describedby="simNewName-hint simNewName-err"${draft.err ? ' aria-invalid="true"' : ""} value="${esc(draft.name)}"><p class="k" id="simNewName-hint">For example: London day trades. Up to 28 characters.</p></div>`,
    ];
    body().innerHTML = (again ? crumbs([["Simulator", "/simulator"], ["New simulation"]]) : "")
      + `<form class="rp-card sim-new" id="simNewForm" novalidate aria-labelledby="simNewH"><div class="sim-new-top"><h2 id="simNewH">${again ? "A new simulation" : "Teach the system how you trade"}</h2><p class="k">Step ${k + 1} of ${STEP_NAMES.length}: ${STEP_NAMES[k]}</p>`
      + `<div class="sim-progress" role="progressbar" aria-label="Your answers" aria-valuemin="1" aria-valuemax="${STEP_NAMES.length}" aria-valuenow="${k + 1}"><span style="width:${((k + 1) / STEP_NAMES.length) * 100}%"></span></div></div>`
      + parts[k] + `<p class="sim-err" id="simNewName-err" role="alert">${esc(draft.err)}</p>`
      + `<div class="sim-actions">${k ? '<button type="button" class="btn" id="simNewBack">Back</button>' : again ? '<a class="btn" href="/simulator">Cancel</a>' : ""}<button type="submit" class="btn primary" id="simNewGo">${last ? "Start the first day" : "Continue"}</button></div></form>`;
    const first = focus && body().querySelector("input:checked, input[type=text]"); if (first) first.focus();
    if (root.setTitle) setTitle(again ? "New simulation" : "Simulator", again ? "Simulator" : "");
  }
  function readStep() {
    const f = $("simNewForm"); if (!f) return;
    if (draft.step === 0) draft.style = (f.querySelector("input[name=simStyle]:checked") || {}).value || "day";
    if (draft.step === 1) draft.sessions = [...f.querySelectorAll("input[name=simSess]:checked")].map((x) => x.value);
    if (draft.step === 3) draft.name = $("simNewName").value.trim();
  }
  async function submitStep() {
    if (busy) return;
    const again = location.pathname === "/simulator/new";
    readStep(); draft.err = "";
    if (draft.step === 1 && !draft.sessions.length) { draft.err = "Pick one session at least."; return onboarding(again, true); }
    if (draft.step < STEP_NAMES.length - 1) { draft.step++; return onboarding(again, true); }
    if (!draft.name) { draft.err = "Give this simulation a name."; return onboarding(again, true); }
    busy = true;
    const btn = $("simNewGo"); btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const key = draft.key || (draft.key = API().newKey()); // a double click or a retry: the same key, one simulation
    const r = await API().create({ name: draft.name, style: draft.style, sessions: draft.sessions }, key);
    if (r.ok) {
      const d = await API().deal(r.data.id, `${key}|first`); // its first day, under its own key: one first day
      busy = false;
      Object.assign(draft, { step: 0, name: "", err: "", key: null });
      list = null; sim = null;
      go(d.ok ? `/simulator/${r.data.id}/days/${d.data.id}` : `/simulator/${r.data.id}`);
      if (!d.ok && root.toast) toast(d.problem.detail || d.problem.title, true);
      return;
    }
    busy = false; draft.key = null;
    const k = API().kind(r.problem), onName = ((r.problem.errors || [])[0] || {}).pointer === "/name";
    draft.err = k === "name-taken" ? "Another simulation has this name. Pick another." : k === "invalid" && onName ? "Use 1 to 28 characters: letters, digits and spaces." : r.problem.detail || r.problem.title;
    onboarding(again, true);
  }

  // ---- what each level says of itself, from the server's numbers (simulator_path.py)
  function levelState(i) {
    const p = path, R = p.rules, done = p.done[i], now = !done && (i === 0 || p.done[i - 1]);
    const keep = p.setups.filter((s) => !s.retired);
    let line = "", prog = done ? 1 : 0;
    if (i === 0) {
      prog = done ? 1 : (Math.min(1, p.explained / R.min_trades) + Math.min(1, p.quiet / R.quiet)) / 2;
      line = done ? "Done: your reasons stopped growing." : p.explained ? `${plural(p.explained, "trade", "trades")} explained. ${p.quiet ? `The last ${plural(p.quiet, "trade", "trades")} brought no new reason.` : "Your last trade brought a new reason."} It ends after ${R.min_trades} trades, once ${R.quiet} in a row bring nothing new.` : "Starts with your first trade.";
    } else if (i === 1) {
      prog = done ? 1 : p.explained ? (p.explained - p.loose.length) / p.explained : 0;
      line = done ? "Done: every trade you explained before your last setup is in a setup." : now ? (keep.length ? `${plural(keep.length, "setup", "setups")}. ${plural(p.loose.length, "trade is", "trades are")} in no setup yet.` : "No setup written yet.") : "Opens when your reasons stop growing.";
    } else if (i === 2) {
      prog = done ? 1 : Math.min(1, p.checks.follows / R.follow) * Math.min(1, p.checks.last / R.checks);
      line = done ? "Done: you trade by your setups." : now ? `${p.checks.follows} of your last ${p.checks.last} checked trades followed their setup. It needs ${R.follow} of ${R.checks}.` : "Opens when every trade is in a setup.";
    } else {
      const fewest = keep.length ? Math.min(...keep.map((s) => (s.measure ? s.measure.trades : 0))) : 0;
      prog = done ? 1 : Math.min(1, fewest / R.setup_trades) * 0.8 + (p.account.passed ? 0.2 : 0);
      line = done ? "Done: ready to graduate." : now ? `Your setup with the fewest trades has ${fewest} of ${R.setup_trades}. Each needs an average above 0 R. Accounts passed: ${p.account.passed}.` : "Opens when you trade by your setups.";
    }
    return { state: done ? "done" : now ? "now" : "locked", line, prog: pct(prog) };
  }
  // the one next thing to do: the system takes him forward
  function nextStep() {
    const open = days.find((d) => d.moment < d.end);
    const bare = path.graduated && (rules || []).find((r) => r.state !== "live");
    if (bare) return { h: (rules || []).some((r) => r.state === "live") ? `Write the rule for ${bare.name}` : "Write your rules", t: "Claude writes each setup as code. You read it in plain words, see how many of your trades it finds, and keep it.", label: "Open your rules", href: `${home()}/rules` };
    const newest = Math.max(0, ...(rules || []).map((r) => r.kept_at || 0)), stale = bt && bt.state === "done" && (bt.started || 0) < newest;
    if (path.graduated && stale) return { h: "Run the backtest again", t: "A rule changed since the last backtest, so its results tested other code.", label: "Run the backtest", act: "backtest" };
    if (path.graduated && (!bt || bt.state === "none" || bt.state === "failed")) return { h: bt && bt.state === "failed" ? "The backtest stopped" : "Run the backtest", t: bt && bt.state === "failed" ? `${bt.error || "It stopped."} Run it again.` : "Every rule you kept runs on every past day before the sealed months, one market at a time. It takes a while, and you can leave this page.", label: "Run the backtest", act: "backtest" };
    if (path.graduated && bt.state === "running") return { h: "The backtest is running", t: bt.of ? `${bt.done} of ${bt.of} done, each one rule on one market. This card follows it.` : "It is starting.", label: "Open its Backtest", href: `/systems/${sim.id}/backtest` };
    const fading = path.graduated && (rules || []).find((r) => r.forward && r.forward.fading);
    if (fading) return { h: `${fading.name} is fading`, t: "Its last 30 forward trades average 0 R or less. Send it back to the Simulator, or keep it running.", label: "Open your rules", href: `${home()}/rules` };
    // a backtest that is not whole never leads on to Live: what is missing is said, and the rule is written again
    if (path.graduated && bt && bt.state === "done" && bt.lookahead) return { h: "A rule reads after its moment", t: "The backtest found a rule whose trades change when the history is cut at their moment. Let Claude write it again, then run the backtest again.", label: "Open your rules", href: `${home()}/rules` };
    if (path.graduated && bt && bt.state === "done" && (bt.error_markets || []).length) return { h: "The backtest is not whole", t: `${plural(bt.error_markets.length, "market", "markets")} stopped with an error, so their trades are missing: ${(bt.errors || [])[0] || "no reason given"}. If the rule caused it, let Claude write it again, then run the backtest again.`, label: "Open your rules", href: `${home()}/rules` };
    if (path.graduated && !(rules || []).some((r) => r.forward && r.forward.n)) return { h: "The backtest is done", t: `${btLine() || "Its trades are on the Backtest page."} Next, the forward test: Live starts paused, start it there.`, label: "Open Live", href: `/systems/${sim.id}/live` };
    if (path.graduated) return { h: "Your system runs", t: btLine() || "Its trades are on the Backtest page.", label: "Open Live", href: `/systems/${sim.id}/live` };
    const loose = path.to_explain.map(tradeOf).filter(Boolean)[0];
    const rw = path.rework && path.setups.find((x) => x.id === path.rework);
    if (rw) return { h: `Rework ${rw.name}`, t: "It came back to the Simulator. Change its words on level 2, then trade it again: it is measured afresh from your new words.", label: "Change its words", href: `${home()}/levels/2` };
    if (loose) return { h: "Explain your trade", t: `Your ${loose.short} has its result: ${loose.res}. Tell Claude why you took it, then keep your reasons.`, label: "Explain it", href: `${home()}/days/${loose.day.id}` };
    if (path.done[0] && !path.done[1]) return { h: "Write your setups", t: "Your reasons stopped growing. Group your trades into setups in your words.", label: "Write your setups", href: `${home()}/levels/2` };
    if (path.can_graduate) return { h: "Ready to graduate", t: "Every setup is measured and the account passed. It becomes a system, with its own Backtest.", label: "Graduate", act: "graduate" };
    // the level's new task comes before the open day: the system takes him forward
    if (open) return { h: "Your day is open", t: "Pick up where you stopped.", label: "Continue your day", href: `${home()}/days/${open.id}` };
    return { h: days.length ? "Your next day" : "Your first day", t: "A random past day you have never seen.", label: "Trade a new day", act: "deal" };
  }
  // each setup's backtest in one line: all readable years, then the last 5 years alone (the two bars, docs/simulator.md)
  function btLine() {
    const one = (x) => (x && x.n ? `${plural(x.n, "trade", "trades")}, ${fmtR(x.avg_R)} on average, ${Math.round(x.win * 100)} percent at the target` : "no trade");
    const cut = bt && bt.listed != null && bt.listed < bt.trades ? ` The Backtest page lists the latest ${bt.listed} of ${bt.trades} trades.` : "";
    return Object.entries((bt && bt.setups) || {}).map(([name, v]) => `${name}: ${one(v.all)}. The last 5 years: ${one(v.last5)}.`).join(" ") + cut;
  }
  function side() {
    const n = nextStep();
    const btn = n.href ? `<a class="btn primary sim-go" href="${n.href}">${n.label}</a>` : `<button type="button" class="btn primary sim-go" id="simNext" data-act="${n.act}">${n.label}</button>`;
    return `<aside class="sim-aside" aria-label="What to do next">`
      + `<section class="rp-card sim-card" aria-labelledby="simGoH"><h3 id="simGoH">${n.h}</h3><p class="k">${esc(n.t)}</p>${btn}</section>`
      + (days.length ? `<details class="rp-card sim-card sim-days"><summary>Your days <span class="k">${days.length}</span></summary><ol>${days.map((d) => `<li><a href="${home()}/days/${esc(d.id)}">${esc(weekday(d.end, true))}</a><span class="k">${esc(dayLine(d))}</span></li>`).reverse().join("")}</ol></details>` : "")
      + `</aside>`;
  }
  async function ready(my, cid) { // the simulation, its days and its path: true when all are in and still wanted
    const ok = await loadSim(cid, true);
    if (my !== token) return false;
    if (ok === null) { body().innerHTML = crumbs([["Simulator", "/simulator"], ["Not found"]]) + emptyState(EMPTY.noSim); return false; }
    if (!ok) { body().innerHTML = emptyState(EMPTY.offline); return false; }
    return true;
  }
  const waiting = (title) => `<div class="rp-head sim-head"><h2>${esc(title)}</h2></div><div class="sim-home"><div class="sim-levels">${sk("100%")}</div></div>`;

  // /simulator: his simulations, each a card with where it stands
  async function listPage() {
    frame(false);
    const my = ++token;
    if (!list) body().innerHTML = waiting("Simulator");
    const ok = await loadList();
    if (my !== token) return;
    if (!ok) { body().innerHTML = emptyState(EMPTY.offline); return; }
    if (!list.length) return onboarding(false);
    const card = (x) => {
      const p = x.path || null, n = p ? p.level : 1;
      const where = x.status === "graduated" ? "Graduated: a system" : `Level ${n}: ${LEVELS[n - 1][0]}`;
      return `<li><a class="sim-level-in sim-sim" href="/simulator/${esc(x.id)}"><span class="sim-level-n">${esc(where)}</span><span class="sim-level-name">${esc(x.name)}</span><span class="sim-level-s">${p ? `${plural(p.trades, "trade", "trades")}, ${plural(p.reasons, "reason", "reasons")}, ${plural(p.setups, "setup", "setups")}` : ""}</span></a></li>`;
    };
    body().innerHTML = `<div class="rp-head sim-head"><h2>Simulator</h2><a class="btn" href="/simulator/new">${ic("plus", "sm")}<span>New simulation</span></a></div>`
      + `<p class="rp-says sim-says">Each simulation learns one way you trade, on past days, until it becomes a system.</p>`
      + `<ol class="sim-levels sim-sims">${list.map(card).join("")}</ol>`;
    if (root.setTitle) setTitle("Simulator");
  }
  // /simulator/<id>: the path, the levels then the system's pages, each a card
  async function simPage(cid) {
    frame(false);
    const my = ++token;
    if (!sim || sim.id !== cid) body().innerHTML = waiting("Simulator");
    if (!(await ready(my, cid))) return;
    if (sim.status === "archived") { body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name]]) + emptyState({ icon: "sim", title: "Archived", text: "This simulation is archived and kept as it was.", action: { label: "Your simulations", href: "/simulator" } }); return; }
    const card = ([name, text], i) => {
      const s = levelState(i);
      const inner = `<span class="sim-level-n">${s.state === "locked" ? ic("lock", "sm") : ""}Level ${i + 1}</span>${s.state === "now" ? '<span class="sim-here">You are here</span>' : ""}<span class="sim-level-name">${name}</span><span class="sim-level-t">${text}</span>`
        + (s.state === "locked" ? "" : `<span class="sim-progress" role="progressbar" aria-label="Level ${i + 1}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.prog}"><span style="width:${s.prog}%"></span></span>`)
        + `<span class="sim-level-s">${esc(s.line)}</span>`;
      return `<li class="sim-level" data-state="${s.state}">${s.state === "locked" ? `<div class="sim-level-in" aria-disabled="true">${inner}</div>` : `<a class="sim-level-in" href="${home()}/levels/${i + 1}">${inner}</a>`}</li>`;
    };
    const after = ([k, name, text]) => {
      const inner = `<span class="sim-level-name sim-level-icon">${path.graduated ? "" : ic("lock", "sm")}${name}</span><span class="sim-level-t">${text}</span>`;
      const href = k === "rules" ? `${home()}/rules` : `/systems/${esc(sim.id)}/${k}`;
      return `<li class="sim-level" data-state="${path.graduated ? "done" : "locked"}">${path.graduated ? `<a class="sim-level-in" href="${href}">${inner}</a>` : `<div class="sim-level-in" aria-disabled="true">${inner}</div>`}</li>`;
    };
    body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name]])
      + `<div class="rp-head sim-head"><h2>${esc(sim.name)}</h2></div>`
      + `<div class="sim-home"><section class="sim-main" aria-labelledby="simLevelsH"><h3 class="sr" id="simLevelsH">The path</h3><ol class="sim-levels">${LEVELS.map(card).join("")}</ol>`
      + `<h3 class="sim-group-h">${path.graduated ? "Its system" : "Once it graduates"}</h3><ol class="sim-levels">${AFTER.map(after).join("")}</ol></section>${side()}</div>`;
    if (root.setTitle) setTitle(sim.name, "Simulator");
    if (bt && bt.state === "running") setTimeout(() => { if (my === token) simPage(cid); }, 15000); // the card follows the run
  }

  // /simulator/<id>/levels/<n>: what the level holds so far, and the one way on beside it
  function reasonsPart() {
    const rs = path.reasons, todo = path.to_explain.map(tradeOf).filter(Boolean);
    return `<section class="rp-card sim-card" aria-labelledby="simRsH"><h3 id="simRsH">Your reasons</h3>`
      + (rs.length ? `<ol class="sim-rows">${rs.map((x) => `<li><span>${esc(x.words)}</span><span class="k">${plural(x.trades, "trade", "trades")}</span></li>`).join("")}</ol>` : `<p class="k">No reason kept yet. Trade a day, then tell Claude why you took each trade.</p>`)
      + `</section>`
      + (todo.length ? `<section class="rp-card sim-card" aria-labelledby="simTodoH"><h3 id="simTodoH">Trades to explain</h3><ol class="sim-rows">${todo.map((t) => `<li><a href="${home()}/days/${esc(t.day.id)}">${esc(t.line)}</a></li>`).join("")}</ol></section>` : "");
  }
  let drafts = []; // Claude's draft of his setups, shown until he keeps or leaves each
  function setupCard(s, draftIndex) {
    const parts = PARTS.filter(([k]) => s.parts[k]).map(([k, label]) => `<div><dt>${label}</dt><dd>${esc(s.parts[k])}</dd></div>`).join("");
    const m = s.measure;
    const btns = draftIndex != null
      ? `<button type="button" class="btn primary" data-keep="${draftIndex}">Keep it</button><button type="button" class="btn ghost" data-leave="${draftIndex}">Leave it</button>`
      : s.retired || path.graduated ? "" : `<button type="button" class="btn" data-edit="${esc(s.id)}">Edit</button><button type="button" class="btn ghost" data-retire="${esc(s.id)}">Retire</button>`;
    return `<article class="rp-card sim-card sim-setup"><div class="sim-setup-h"><h4>${esc(s.name)}</h4><span class="k">${plural(s.trades.length, "trade", "trades")}${m && m.trades ? `, ${m.trades} measured, ${fmtR(m.total_R)} in total` : ""}</span></div>`
      + (parts ? `<dl class="sim-parts">${parts}</dl>` : "") + (btns ? `<div class="review-btns">${btns}</div>` : "") + `</article>`;
  }
  function setupsPart() {
    const keep = path.setups.filter((s) => !s.retired), gone = path.setups.filter((s) => s.retired), loose = path.loose.map(tradeOf).filter(Boolean);
    return `<section class="sim-group" aria-labelledby="simSetH"><div class="sim-setup-h"><h3 class="sim-group-h" id="simSetH">Your setups</h3>${path.graduated ? "" : `<span class="review-btns">${path.explained ? `<button type="button" class="btn" id="simDraft">Draft them with Claude</button>` : ""}<button type="button" class="btn" id="simWrite">${ic("plus", "sm")}<span>Write a setup</span></button></span>`}</div>`
      + (path.graduated ? `<p class="k">Its setups are fixed now. To change one, send it back to the Simulator from Your rules.</p>` : "")
      + `<div id="simDrafts">${drafts.map((d, i) => setupCard(d, i)).join("")}</div>`
      + (keep.length ? keep.map((s) => setupCard(s)).join("") : drafts.length ? "" : `<p class="k">No setup yet. Let Claude draft them from your reasons, or write one yourself.</p>`)
      + (gone.length ? `<details class="sim-retired"><summary>Retired <span class="k">${gone.length}</span></summary>${gone.map((s) => setupCard(s)).join("")}</details>` : "")
      + `</section>`
      + (loose.length ? `<section class="rp-card sim-card" aria-labelledby="simLooseH"><h3 id="simLooseH">Trades in no setup</h3><ol class="sim-rows">${loose.map((t) => `<li><a href="${home()}/days/${esc(t.day.id)}">${esc(t.line)}</a></li>`).join("")}</ol></section>` : "");
  }
  function checksPart() {
    const names = Object.fromEntries(path.setups.map((s) => [s.id, s.name]));
    const rows = days.flatMap((d) => (d.positions || []).map((p) => ({ d, p }))).filter((x) => x.p.check && (x.p.check.follows != null || x.p.result)).slice(-path.rules.checks).reverse();
    return `<section class="rp-card sim-card" aria-labelledby="simChkH"><h3 id="simChkH">Your last checked trades</h3>`
      + (rows.length ? `<ol class="sim-rows">${rows.map(({ d, p }) => `<li><a href="${home()}/days/${esc(d.id)}">${esc(weekday(p.at))} ${esc(clock(p.at))}, ${esc(p.side)}</a><span class="k">${p.check.setup && p.check.follows == null ? `${esc(names[p.check.setup] || "A setup")}: not checked, counts as not following` : p.check.setup ? `${p.check.follows ? "Follows" : "Does not follow"} ${esc(names[p.check.setup] || "a setup")}` : "No setup"}</span></li>`).join("")}</ol>` : `<p class="k">No trade checked yet. On a day, name the setup of each trade before you place it.</p>`)
      + `</section>`;
  }
  function measurePart() {
    const keep = path.setups.filter((s) => !s.retired), a = path.account;
    return `<section class="rp-card sim-card" aria-labelledby="simMeasH"><h3 id="simMeasH">Each setup, measured since level 3 or since you last changed its words</h3>`
      + `<div class="sim-table-wrap" tabindex="0" role="region" aria-label="Each setup, measured"><table class="sim-table"><thead><tr><th scope="col">Setup</th><th scope="col">Trades</th><th scope="col">Average</th><th scope="col">Total</th><th scope="col">At target</th></tr></thead><tbody>`
      + keep.map((s) => { const m = s.measure || { trades: 0, total_R: 0, average_R: null, at_target: 0 }; return `<tr><th scope="row">${esc(s.name)}</th><td>${m.trades} of ${path.rules.setup_trades}</td><td>${m.average_R == null ? "" : fmtR(m.average_R)}</td><td>${fmtR(m.total_R)}</td><td>${m.at_target}</td></tr>`; }).join("")
      + `</tbody></table></div><p class="k">The Kraken account over these trades: ${plural(a.passed, "account", "accounts")} passed, ${a.failed} ended. The account in play stands at ${a.equity_pct > 0 ? "+" : ""}${a.equity_pct.toFixed(1)} percent.</p></section>`;
  }
  async function levelPage(cid, n) {
    frame(false);
    const my = ++token;
    if (!sim || sim.id !== cid) body().innerHTML = waiting("Simulator");
    if (!(await ready(my, cid))) return;
    const i = n - 1;
    if (!(i >= 0 && i < LEVELS.length) || levelState(i).state === "locked") { history.replaceState(history.state, "", home()); return simPage(cid); } // a level not open yet: the path
    const s = levelState(i), part = [reasonsPart, setupsPart, checksPart, measurePart][i]();
    body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name, home()], [`Level ${n}`]])
      + `<div class="rp-head sim-head"><h2>Level ${n}: ${LEVELS[i][0]}</h2></div><p class="rp-says sim-says">${LEVELS[i][1]}</p>`
      + `<div class="sim-home"><section class="sim-main" aria-label="Level ${n}"><div class="rp-card sim-card"><div class="sim-progress" role="progressbar" aria-label="Level ${n}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${s.prog}"><span style="width:${s.prog}%"></span></div><p class="k">${esc(s.line)}</p></div>${part}</section>${side()}</div>`
      + setupDialog();
    if (root.setTitle) setTitle(LEVELS[i][0], sim.name);
  }

  // ---- /simulator/<id>/rules: each setup as code, said back in his words, checked against his trades, kept on his word
  const writing = new Map(); // a setup's id -> the Claude call writing its rule
  const ruleNotes = {}; // a setup's id -> his unsent words on its draft, or the last refusal
  function checkLine(k) {
    if (!k) return "";
    if (k.lookahead) return `<p class="sim-err">This draft reads candles after its moment, so it cannot be kept. Let Claude write it again.</p>`;
    if ((k.errors || []).length) return `<p class="sim-err">This draft stops with an error on your days, so it cannot be kept. Let Claude write it again.</p>`;
    const of = k.of ? `It finds ${k.found} of your ${plural(k.of, "trade", "trades")} of this setup, and ${k.extra} more on those days.` : "You have no trade of this setup yet to check it against.";
    return `<p class="k">${esc(of)}</p>`;
  }
  function ruleCard(r) {
    const busyNow = writing.has(r.setup), d = r.draft, says = (x) => `<ol class="sim-says-list">${x.map((w) => `<li>${esc(w)}</li>`).join("")}</ol>`;
    const parts = PARTS.filter(([k]) => r.parts[k]).map(([k, label]) => `<div><dt>${label}</dt><dd>${esc(r.parts[k])}</dd></div>`).join("");
    const f = r.forward || {}, fwd = f.n ? `Forward test: ${plural(f.n, "trade", "trades")} of this version, the last ${Math.min(f.n, 30)} at ${fmtR(f.avg_R)} on average.` : "Forward test: no trade of this version has ended yet.";
    const liveBlock = r.state === "live" || r.version ? `<p class="sd-sub">The rule your system runs, version ${r.version}</p>${says(r.says)}${checkLine(r.check)}<p class="k">${esc(fwd)}</p>`
      + (f.fading ? `<p class="sim-err">It is fading: its last 30 forward trades average ${fmtR(f.avg_R)}. Rework it in the Simulator rather than change it here.</p>` : "") : "";
    const reworkBtn = r.version ? `<button type="button" class="btn${f.fading ? " primary" : " ghost"}" data-rule-rework="${esc(r.setup)}">Rework it in the Simulator</button>` : "";
    let inner = "";
    if (busyNow) inner = `<div class="review-msg claude thinking"><span class="who">Claude</span><div class="txt">Writing your setup as a rule.</div><button type="button" class="btn ghost sm review-stop" data-rule-stop="${esc(r.setup)}">Stop</button></div>`;
    else if (d) inner = (liveBlock ? `${liveBlock}<hr class="sim-rule-hr">` : "") + `<p class="sd-sub">Claude's draft, in plain words</p>${says(d.says)}${checkLine(d.check)}`
      + `<form class="sim-rule-form" data-rule="${esc(r.setup)}" novalidate><label class="sd-sub" for="simRule-${esc(r.setup)}">Your words on this draft</label><textarea id="simRule-${esc(r.setup)}" rows="2" maxlength="2000" placeholder="What it got wrong, in your words">${esc(ruleNotes[r.setup] || "")}</textarea>`
      + `<div class="review-btns">${d.check && (d.check.lookahead || (d.check.errors || []).length) ? "" : `<button type="button" class="btn primary" data-rule-keep="${esc(r.setup)}">Keep this rule</button>`}<button type="submit" class="btn">Write it again</button><button type="button" class="btn ghost" data-rule-discard="${esc(r.setup)}">Drop this draft</button></div></form>`;
    else if (r.state === "live") inner = liveBlock + `<div class="review-btns">${f.fading ? "" : `<button type="button" class="btn" data-rule-write="${esc(r.setup)}">Change it</button>`}${reworkBtn}</div>`;
    else inner = `<p class="k">No rule yet. Claude writes it from your words and says each condition back.</p><div class="review-btns"><button type="button" class="btn primary" data-rule-write="${esc(r.setup)}">Let Claude write it</button></div>`;
    return `<article class="rp-card sim-card sim-setup" data-setup="${esc(r.setup)}"><div class="sim-setup-h"><h4>${esc(r.name)}</h4><span class="k">${r.state === "live" && d ? "Kept, with a new draft" : r.state === "live" ? "Kept" : d ? "A draft" : "No rule yet"}</span></div>`
      + (parts ? `<details class="sim-retired"><summary>Your words</summary><dl class="sim-parts">${parts}</dl></details>` : "") + inner
      + `<p class="sim-err" role="alert">${esc(ruleNotes[`err${r.setup}`] || "")}</p></article>`;
  }
  async function rulesPage(cid) {
    frame(false);
    const my = ++token;
    if (!sim || sim.id !== cid) body().innerHTML = waiting("Simulator");
    if (!(await ready(my, cid))) return;
    if (!path.graduated) { history.replaceState(history.state, "", home()); return simPage(cid); } // rules come once it is a system
    paintRules();
    if (root.setTitle) setTitle("Your rules", sim.name);
    if (bt && bt.state === "running") setTimeout(() => { if (my === token) rulesPage(cid); }, 15000); // its side card follows the run
  }
  function paintRules() {
    const keep = rules || [];
    body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name, home()], ["Your rules"]])
      + `<div class="rp-head sim-head"><h2>Your rules</h2></div><p class="rp-says sim-says">Each setup written as code for your system's detector and backtest. Claude says every condition back in plain words, and checks it against your own trades of the setup. Nothing runs until you keep it.</p>`
      + `<div class="sim-home"><section class="sim-main" aria-label="Your rules">${keep.length ? keep.map(ruleCard).join("") : emptyState({ icon: "sim", title: "No setup to write", text: "This system keeps no setup.", action: null })}</section>${side()}</div>`;
  }
  async function writeRule(sid, note) {
    if (writing.has(sid)) return;
    const ctrl = new AbortController(), call = `rw${Date.now().toString(36)}`, my = token;
    writing.set(sid, { ctrl, call }); delete ruleNotes[`err${sid}`]; paintRules();
    const r = await API().draftRule(sim.id, sid, note, call, ctrl.signal);
    writing.delete(sid);
    if (my !== token) { // he moved while Claude wrote: back on this page, the rules are read again
      if (sim && location.pathname === `${home()}/rules`) { const again = await API().rules(sim.id); if (again.ok) rules = again.data.rules; paintRules(); }
      return;
    }
    if (r.ok) { rules = r.data.rules; delete ruleNotes[sid]; } else ruleNotes[`err${sid}`] = ctrl.signal.aborted ? "Stopped. Nothing was written." : r.problem.detail || r.problem.title;
    paintRules();
  }
  async function keepRule(sid, btn) {
    if (busy) return;
    busy = true; btn.setAttribute("aria-disabled", "true");
    const r = await API().keepRule(sim.id, sid);
    busy = false;
    if (r.ok) { rules = r.data.rules; delete ruleNotes[`err${sid}`]; } else ruleNotes[`err${sid}`] = r.problem.detail || r.problem.title;
    paintRules();
  }
  async function discardRule(sid) {
    const r = await API().discardRule(sim.id, sid);
    if (r.ok) { rules = r.data.rules; delete ruleNotes[sid]; delete ruleNotes[`err${sid}`]; }
    paintRules();
  }

  // ---- a setup written in his words: one dialog for a new one, an edit and a draft kept
  function setupDialog() {
    return `<dialog class="review-dlg sim-set-dlg" id="simSetDlg" aria-labelledby="simSetDlgH"><form id="simSetForm" novalidate><h3 id="simSetDlgH">Your setup</h3>`
      + `<div class="sim-set-fields"><label for="simSetName">Its name</label><input type="text" id="simSetName" maxlength="40" autocomplete="off" required>`
      + PARTS.map(([k, label]) => `<label for="simSet-${k}">${label}</label><textarea id="simSet-${k}" rows="2" maxlength="500"></textarea>`).join("")
      + `<fieldset class="sim-set-trades"><legend>Its trades</legend><div id="simSetTrades"></div></fieldset></div>`
      + `<p class="sim-err" id="simSetErr" role="alert"></p><div class="review-dlg-btns"><button type="button" class="btn" id="simSetCancel">Cancel</button><button type="submit" class="btn primary">Keep the setup</button></div></form></dialog>`;
  }
  let editing = null; // { id?, draft?, key } of the setup in the dialog: one key for each opening, so a double click saves once
  function openSetup(s, how) {
    const dlg = $("simSetDlg"); if (!dlg) return;
    editing = { ...how, key: API().newKey() }; $("simSetErr").textContent = "";
    $("simSetName").value = s ? s.name : "";
    for (const [k] of PARTS) $(`simSet-${k}`).value = s ? s.parts[k] || "" : "";
    const mine = new Set(s ? s.trades : []), explained = days.flatMap((d) => (d.positions || []).map((p, i) => ({ key: `${d.id}#${i}`, p }))).filter((x) => x.p.reasons && x.p.reasons.length);
    $("simSetTrades").innerHTML = explained.length ? explained.map((x) => { const t = tradeOf(x.key); return `<label class="sim-tick"><input type="checkbox" value="${esc(x.key)}"${mine.has(x.key) ? " checked" : ""}><span>${esc(t.line)}</span><span class="k">${esc(x.p.reasons.map((r) => r.words).join(", "))}</span></label>`; }).join("") : `<p class="k">No trade with its reasons yet.</p>`;
    dlg.showModal(); $("simSetName").focus();
  }
  async function saveSetup() {
    const name = $("simSetName").value.trim(), parts = Object.fromEntries(PARTS.map(([k]) => [k, $(`simSet-${k}`).value.trim()]));
    const trades = [...$("simSetTrades").querySelectorAll("input:checked")].map((x) => x.value);
    if (!name) { $("simSetErr").textContent = "Give the setup a name."; return; }
    if (!Object.values(parts).some(Boolean)) { $("simSetErr").textContent = "Write one part at least, in your words."; return; }
    if (busy || !editing) return;
    busy = true;
    const r = await API().setup(sim.id, { ...(editing.id ? { id: editing.id } : {}), name, parts, trades }, editing.key);
    busy = false;
    if (!r.ok) { $("simSetErr").textContent = r.problem.detail || r.problem.title; if (API().kind(r.problem) === "idempotency-key-reused") editing.key = API().newKey(); return; }
    if (editing && editing.draft != null) drafts.splice(editing.draft, 1);
    path = r.data; $("simSetDlg").close(); editing = null; route();
  }
  let draftCall = null;
  async function draftSetups(btn) {
    if (draftCall) return;
    const ctrl = new AbortController(); draftCall = ctrl;
    btn.setAttribute("aria-disabled", "true"); btn.classList.add("busy");
    const box = $("simDrafts"); if (box) box.innerHTML = `<div class="review-msg claude thinking"><span class="who">Claude</span><div class="txt">Grouping your trades by your reasons.</div></div>`;
    const r = await API().draftSetups(sim.id, `sd${Date.now().toString(36)}`, ctrl.signal);
    draftCall = null;
    if (!r.ok) { if (box) box.innerHTML = `<p class="k" role="status">${esc(r.problem.detail || r.problem.title)}</p>`; btn.removeAttribute("aria-disabled"); btn.classList.remove("busy"); return; }
    drafts = r.data.setups.map((d) => ({ ...d, retired: false }));
    if (!drafts.length && root.toast) toast("Claude found no group in your trades yet.");
    route();
  }

  async function act(what, btn) {
    if (busy || !sim) return;
    busy = true; if (btn) btn.setAttribute("aria-disabled", "true");
    if (what === "backtest") {
      const b = await API().runBacktest(sim.id);
      busy = false; if (btn) btn.removeAttribute("aria-disabled");
      if (!b.ok) { if (root.toast) toast(b.problem.detail || b.problem.title, true); return; }
      bt = b.data; return route();
    }
    if (what === "graduate" && window.NexusConfirm && !(await NexusConfirm("Graduate this simulation?", "Its setups are fixed from now on. Claude writes each one as a rule. To change a setup later, you send it back to the Simulator.", "Graduate", "Not yet"))) { busy = false; if (btn) btn.removeAttribute("aria-disabled"); return; }
    const r = what === "graduate" ? await API().graduate(sim.id, API().newKey()) : await API().deal(sim.id, API().newKey());
    busy = false; if (btn) btn.removeAttribute("aria-disabled");
    if (!r.ok) { if (root.toast) toast(r.problem.detail || r.problem.title, true); return; }
    if (what === "graduate") { sim = null; list = null; return go(`/simulator/${r.data.id}`); }
    days = days.concat([r.data]);
    go(`${home()}/days/${r.data.id}`);
  }

  // ---- /simulator/<id>/days/<day>: the Reviews page's frame with one sidebar: the day's panel and the chart
  async function dayPage(cid, rid) {
    frame(true);
    const my = ++token;
    const ok = await loadSim(cid, false);
    if (my !== token) return;
    if (ok === null) { frame(false); body().innerHTML = crumbs([["Simulator", "/simulator"], ["Not found"]]) + emptyState(EMPTY.noSim); return; }
    if (!ok) { frame(false); body().innerHTML = emptyState(EMPTY.offline); return; }
    let d = days.find((x) => x.id === rid);
    if (!d) { await loadSim(cid, true); if (my !== token) return; d = days.find((x) => x.id === rid); }
    if (!d) { frame(false); body().innerHTML = crumbs([["Simulator", "/simulator"], [sim.name, home()], ["Not found"]]) + emptyState({ ...EMPTY.noDay, action: { label: `Back to ${sim.name}`, href: home() } }); return; }
    if (!$("simFrame")) {
      body().innerHTML = `<div class="sim-crumbs" id="simCrumbs"></div><div class="review sim-review" id="simFrame">`
        + `<section class="review-panel" aria-labelledby="simDayH"><h2 class="sr" id="simDayH">The day</h2><div class="review-detail" id="simDetail"></div></section><div class="review-chart" id="simChart"></div></div>`;
    }
    const name = weekday(d.end, true);
    $("simCrumbs").innerHTML = crumbs([["Simulator", "/simulator"], [sim.name, home()], [name]]);
    const lvl = path.graduated ? 4 : path.level;
    root.SimulatorDay.show(sim, rid, {
      title: name, kicker: path.graduated ? "Graduated: read only" : `Level ${lvl}: ${LEVELS[lvl - 1][0]}`, home: home(), homeName: sim.name, readOnly: !!path.graduated || sim.status === "archived",
      path: () => path, refresh: refreshPath,
      changed: (x) => { const k = days.findIndex((y) => y.id === x.id); if (k >= 0) days[k] = x; },
      next: () => act("deal"),
    });
    if (root.setTitle) setTitle(name, sim.name);
  }

  // ---- the addresses
  function route() {
    lastPath = location.pathname;
    const p = (location.pathname.startsWith("/simulator") ? location.pathname : "/simulator").replace(/\/+$/, "") || "/simulator";
    let m;
    const ID = "(c_[a-z0-9]{6,24})";
    if (!new RegExp(`^/simulator/${ID}/days/`).test(p)) root.SimulatorDay.hide();
    if ((m = p.match(new RegExp(`^/simulator/${ID}/days/(r[0-9]{1,9})$`)))) return dayPage(m[1], m[2]);
    if ((m = p.match(new RegExp(`^/simulator/${ID}/levels/([0-9]{1,2})$`)))) return levelPage(m[1], Number(m[2]));
    if ((m = p.match(new RegExp(`^/simulator/${ID}/rules$`)))) return rulesPage(m[1]);
    if ((m = p.match(new RegExp(`^/simulator/${ID}$`)))) return simPage(m[1]);
    if (p === "/simulator/new" || p === "/simulator/start") { if (p !== "/simulator/new") history.replaceState(history.state, "", "/simulator/new"); return onboarding(true); }
    if (p !== "/simulator") history.replaceState(history.state, "", "/simulator"); // an address of before, or of nothing: the list
    return listPage();
  }
  function go(to) { history.pushState({ nx: 1 }, "", to); route(); }

  document.addEventListener("click", async (e) => {
    if (!shown) return;
    const t = e.target.closest && e.target.closest("#simulatorBody button"); // its links are the desk's own (main.js)
    if (!t || t.getAttribute("aria-disabled") === "true") return;
    if (t.id === "simNext") return act(t.dataset.act, t);
    if (t.id === "simNewBack") { readStep(); draft.err = ""; draft.step = Math.max(0, draft.step - 1); return onboarding(location.pathname === "/simulator/new", true); }
    if (t.id === "simDraft") return draftSetups(t);
    if (t.dataset.ruleWrite) return writeRule(t.dataset.ruleWrite, null);
    if (t.dataset.ruleKeep) return keepRule(t.dataset.ruleKeep, t);
    if (t.dataset.ruleDiscard) return discardRule(t.dataset.ruleDiscard);
    if (t.dataset.ruleRework) {
      const r = (rules || []).find((x) => x.setup === t.dataset.ruleRework);
      if (window.NexusConfirm && !(await NexusConfirm("Rework this setup in the Simulator?", `${r ? r.name : "It"} stops running live, and its code is kept. The whole system goes back to the Simulator: change its words on level 2, then trade it again until it has 30 new trades. Then it graduates again, with a new rule and a new backtest.`, "Rework it", "Keep it running"))) return;
      const g = await API().reworkRule(sim.id, t.dataset.ruleRework);
      if (!g.ok) { if (root.toast) toast(g.problem.detail || g.problem.title, true); return; }
      sim = null; list = null; return go(`/simulator/${g.data.id}`);
    }
    if (t.dataset.ruleStop) { const w = writing.get(t.dataset.ruleStop); if (w) { w.ctrl.abort(); fetch("/api/reviews/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ call: w.call }), cache: "no-store" }).catch(() => {}); } return; }
    if (t.id === "simWrite") return openSetup(null, {});
    if (t.id === "simSetCancel") { $("simSetDlg").close(); editing = null; return; }
    if (t.dataset.keep != null) return openSetup(drafts[Number(t.dataset.keep)], { draft: Number(t.dataset.keep) });
    if (t.dataset.leave != null) { drafts.splice(Number(t.dataset.leave), 1); return route(); }
    if (t.dataset.edit) return openSetup(path.setups.find((s) => s.id === t.dataset.edit), { id: t.dataset.edit });
    if (t.dataset.retire) {
      const s = path.setups.find((x) => x.id === t.dataset.retire);
      if (window.NexusConfirm && !(await NexusConfirm("Retire this setup?", `${s ? s.name : "It"} stays in the list as retired. Its trades are in no setup again, so level 2 opens again. Levels 3 and 4 wait until those trades are in a setup.`, "Retire", "Keep it"))) return;
      const r = await API().retire(sim.id, t.dataset.retire, API().newKey());
      if (!r.ok) { if (root.toast) toast(r.problem.detail || r.problem.title, true); return; }
      path = r.data; return route();
    }
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id === "simNewForm") { e.preventDefault(); return submitStep(); }
    if (e.target.id === "simSetForm") { e.preventDefault(); return saveSetup(); }
    if (e.target.dataset && e.target.dataset.rule) { e.preventDefault(); const sid = e.target.dataset.rule, note = e.target.querySelector("textarea").value.trim(); ruleNotes[sid] = note; return writeRule(sid, note || null); }
  });

  root.SimulatorView = {
    route,
    show() { if (shown && lastPath === location.pathname) return; shown = true; route(); },
    hide() { shown = false; lastPath = ""; token++; frame(false); root.SimulatorDay.hide(); },
  };
})(window);
