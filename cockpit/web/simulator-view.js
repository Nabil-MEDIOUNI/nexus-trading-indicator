// The Simulator's home (docs/simulator.md, The platform around it; docs/simulator-plan.md, step 1): the game picker, the path
// of the seven levels and the career, the practice corner, the trader's five measures and the system's stage. Step 1 is a
// preview to look at: the games below are made up and nothing is stored. The pieces are the page's own (.sim-*) around the
// shared controls (.btn, .pill, .review-seg, select, .rp-card, emptyState).
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ic = (name) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
  // the page's empty state, written once (ui-kit.js emptyState draws it)
  const EMPTY = { none: { icon: "sim", title: "No game yet", text: "A game turns the way you trade into a system. You set it up once, then play real days blind.", action: { label: "New game", attr: 'data-sim="new"' } } };

  // the nine levels and the career, each with what it asks and what unlocks the next (docs/simulator.md, The levels,
  // decision 41: the rules and the backtest are levels of their own)
  const LEVELS = [
    { n: 1, name: "The tools", text: "The system learns each tool as a fact. You check it sees each one right.", exit: "Its reading of the tools matches yours on unseen days" },
    { n: 2, name: "Reading", text: "At each checkpoint you give your read. No trades yet.", exit: "It predicts your read before you give it, often enough" },
    { n: 3, name: "Deciding", text: "Blind days: you take, skip and lock your positions.", exit: "Enough days played, your results counted in R" },
    { n: 4, name: "Concepts", text: "Your lessons become confirmed concepts.", exit: "Each concept held across its days" },
    { n: 5, name: "The rules", text: "Your confirmed concepts become families and setups, in your words.", exit: "Every trade you took belongs to one setup, and each setup finds your trades again" },
    { n: 6, name: "The co-pilot", text: "Before you decide, the system predicts your take or skip and your levels.", exit: "It matches you on days neither of you has seen" },
    { n: 7, name: "The backtest", text: "The setups run on every readable day you have not seen, year by year.", exit: "All the years and the last five years both pass, above a random entry" },
    { n: 8, name: "The proof", text: "The sealed newest year, then the untouched markets, through Kraken's rules.", exit: "The accounts pass more than they fail, at your pace" },
    { n: 9, name: "Going live", text: "Live alerts, you take or skip for real, each live day is also a round.", exit: "The live record matches the backtest" },
  ];
  const CAREER = { name: "Career", text: "Funded accounts, payouts, old concepts kept sharp. It never ends." };

  // made up games, so the home can be looked at (step 1 stores nothing). A game's name is 28 characters at most, so the
  // picker never cuts it on a phone (step 3's server holds it to that). Level 10 is the career.
  const SAMPLE = [
    {
      id: "g1", name: "Day trading v1", level: 2, days: 18,
      units: [
        ["done", "The 07:00 preparation"], ["done", "London's open"], ["done", "After London"], ["now", "NY AM"],
        ["next", "NY midday"], ["practice", "Practice"], ["next", "NY PM"], ["exam", "Exam: your reads on unseen days"],
      ],
      measures: { reading: [0.62, "on 18 days"] },
      weak: 2,
    },
    { id: "g2", name: "Scalping v1", level: 1, days: 0, units: [["now", "Market structure"], ["next", "CHoCH and BOS"], ["next", "The EMA channel"], ["next", "Sessions"], ["practice", "Practice"], ["exam", "Exam: the tools on unseen days"]], measures: {}, weak: 0 },
  ];
  const MEASURES = [
    ["reading", "Reading", "Your reads hold"],
    ["consistency", "Consistency", "The same day twice, the same decision"],
    ["discipline", "Discipline", "You follow what you wrote"],
    ["calibration", "Calibration", "Sure is right more often than unsure"],
    ["results", "Results", "Your blind days in R pass Kraken's accounts"],
  ];
  const STAGES = [["Co-pilot", "Level 6"], ["Proven", "Level 8"], ["Live ready", "Level 9"]];

  let shown = false, preview = "games", games = SAMPLE, gameId = SAMPLE[0].id;

  const unitIcon = { done: "check", now: "play", next: "", practice: "reset", exam: "review" };
  function unitChip([state, name]) {
    const i = unitIcon[state] ? ic(unitIcon[state]) : '<span class="sim-dot" aria-hidden="true"></span>'; // an unknown state draws as one to come
    const word = { done: "done", now: "now", next: "to come", practice: "practice stop", exam: "the exam" }[state];
    return `<li class="sim-unit" data-state="${esc(state)}">${i}<span>${esc(name)}</span>${word ? `<span class="sr">, ${word}</span>` : ""}</li>`;
  }
  function level(l, g) {
    const state = l.n < g.level ? "done" : l.n === g.level ? "current" : "locked";
    const node = state === "done" ? ic("check") : state === "locked" ? ic("lock") : `<span>${l.n}</span>`;
    let body = `<p class="sim-level-text">${esc(l.text)}</p>`;
    if (state === "done") body += '<span class="pill sim-gold">Mastered</span>';
    if (state === "current") body += current(l.n, g);
    if (state === "locked") {
      const before = LEVELS[l.n - 2];
      body += `<p class="sim-level-state sim-unlock">${ic("lock")}<span>Unlocks when: ${esc(before.exit.charAt(0).toLowerCase() + before.exit.slice(1))}</span></p>`;
    }
    return `<li class="sim-level" data-state="${state}"><span class="sim-node" aria-hidden="true">${node}</span>`
      + `<div class="sim-level-card"><h3>Level ${l.n}. ${esc(l.name)}<span class="sr">, ${state === "done" ? "mastered" : state === "current" ? "the level you are on" : "locked"}</span></h3>${body}</div></li>`;
  }
  // the level he is on: its progress, its units, Continue
  function current(n, g) {
    const done = g.units.filter((u) => u[0] === "done").length, all = g.units.filter((u) => u[0] !== "practice").length;
    const bar = all ? `<div class="sim-progress" role="progressbar" aria-label="Level ${n} progress" aria-valuemin="0" aria-valuemax="${all}" aria-valuenow="${done}"><span style="width:${Math.round((100 * done) / all)}%"></span></div><p class="sim-level-state">${done} of ${all} units</p><ol class="sim-units">${g.units.map(unitChip).join("")}</ol>` : "";
    return bar + '<div class="sim-level-act"><button type="button" class="btn primary" data-sim="continue">Continue</button></div>';
  }
  // a count from a game, as a number only (step 5's games come from the server): never markup
  const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);
  function side(g) {
    const weak = num(g.weak);
    const rows = MEASURES.map(([k, name, what]) => {
      const m = g.measures[k];
      const val = m ? `<span class="sim-m-val">${Math.round(m[0] * 100)}%</span>` : '<span class="sim-m-val k">Not yet</span>';
      const bar = m ? `<div class="sim-progress sm" role="progressbar" aria-label="${esc(name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(m[0] * 100)}"><span style="width:${Math.round(m[0] * 100)}%"></span></div>` : "";
      return `<li><div class="sim-m-row"><span>${esc(name)}</span>${val}</div><p class="k">${esc(m ? `${what}, ${m[1]}` : what)}</p>${bar}</li>`;
    }).join("");
    const stages = STAGES.map(([name, at]) => `<li>${ic("lock")}<span>${esc(name)}</span><span class="k">${esc(at)}</span></li>`).join("");
    return `<aside class="sim-side" aria-label="Your progress">`
      + `<section class="rp-card"><div class="rp-card-h"><h3>Practice</h3><p class="k">Days and trades you pick yourself. They teach, they never count for your edge.</p></div>`
      + `<div class="sim-practice"><button type="button" class="btn" data-sim="practice-day">Pick a day</button><button type="button" class="btn" data-sim="practice-trade">Pick a trade</button></div>`
      + (weak ? `<p class="k sim-weak">${weak === 1 ? "1 unit needs" : `${weak} units need`} work. ${weak === 1 ? "It comes" : "They come"} back on your path.</p>` : "")
      + `</section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>Your five measures</h3><p class="k">Measured on days you have never seen. You graduate when all five hold.</p></div><ul class="sim-measures">${rows}</ul></section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>The system</h3><p class="k">Its three stages. A setup leaves the Simulator only after the last.</p></div><ul class="sim-stages">${stages}</ul></section>`
      + `</aside>`;
  }
  function head(g) {
    const pick = g ? `<label class="sim-pick"><span class="sr">Game</span><select id="simGame">${games.map((x) => `<option value="${esc(x.id)}"${x.id === g.id ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : "";
    // with no game the empty state holds the one New game button
    const add = g ? `<button type="button" class="btn" data-sim="new">${ic("plus")}<span>New game</span></button>` : "";
    return `<div class="rp-head sim-head"><h2>Simulator</h2>${pick}${add}</div>`;
  }
  function paint() {
    const body = $("simulatorBody"); if (!body || !shown) return;
    const note = `<div class="sim-preview" role="note"><span><b>Preview.</b> Made up games to look at. Nothing is stored yet.</span>`
      + `<div class="review-seg" role="group" aria-label="Preview"><button type="button" data-preview="games" aria-pressed="${preview === "games"}">With games</button><button type="button" data-preview="none" aria-pressed="${preview === "none"}">No game yet</button></div></div>`;
    if (preview === "none") { body.innerHTML = note + head(null) + emptyState(EMPTY.none); return; }
    const g = games.find((x) => x.id === gameId) || games[0];
    const lvl = Math.max(1, num(g.level)), days = num(g.days); // a game is on level 1 at least
    const inCareer = lvl > LEVELS.length;
    const career = `<li class="sim-level" data-state="${inCareer ? "current" : "locked"}"><span class="sim-node" aria-hidden="true">${inCareer ? ic("sim") : ic("lock")}</span><div class="sim-level-card"><h3>${esc(CAREER.name)}<span class="sr">, ${inCareer ? "where you are" : "locked"}</span></h3><p class="sim-level-text">${esc(CAREER.text)}</p>`
      + (inCareer ? current(LEVELS.length + 1, g) : `<p class="sim-level-state sim-unlock">${ic("lock")}<span>Unlocks when: the live record matches the backtest</span></p>`) + "</div></li>";
    const path = LEVELS.map((l) => level(l, { ...g, level: lvl })).join("") + career;
    const where = inCareer ? "every level mastered" : `level ${lvl} of ${LEVELS.length}`;
    body.innerHTML = note + head(g)
      + `<p class="rp-says">${esc(g.name)}: ${where}, ${days === 1 ? "1 day played" : days ? `${days} days played` : "no day played yet"}.</p>`
      + `<div class="sim-grid"><section aria-label="The path"><ol class="sim-path">${path}</ol></section>${side(g)}</div>`;
  }
  // step 1 builds no action: a button says so in the shared toast, which the app's one announcer reads out (ui-kit.js)
  const SOON = { continue: "Playing a day comes with level 1.", new: "Setting up a game comes next.", "practice-day": "Practice comes with level 1.", "practice-trade": "Practice comes with level 1." };
  document.addEventListener("click", (e) => {
    const t = e.target.closest && e.target.closest("#simulatorBody [data-preview], #simulatorBody [data-sim]");
    if (!t) return;
    if (t.dataset.preview) { preview = t.dataset.preview; paint(); $(`simulatorBody`).querySelector(`[data-preview="${preview}"]`).focus(); return; }
    const msg = SOON[t.dataset.sim] || ""; paint();
    const back = $("simulatorBody").querySelector(`[data-sim="${t.dataset.sim}"]`); if (back) back.focus();
    if (msg && typeof toast === "function") toast(msg);
  });
  document.addEventListener("change", (e) => { if (e.target && e.target.id === "simGame") { gameId = e.target.value; paint(); $("simGame").focus(); } });
  root.SimulatorView = {
    show() { shown = true; paint(); },
    hide() { shown = false; },
    // the games to draw: the preview's made up ones today, the server's in step 5. Tests feed games at their edges here.
    preview(list) { games = list && list.length ? list : SAMPLE; gameId = games[0].id; preview = "games"; paint(); },
  };
})(window);
