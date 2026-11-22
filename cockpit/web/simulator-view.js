// The Simulator's home (docs/simulator.md, The platform around it; docs/simulator-plan.md, steps 1 and 5): the trader's
// games from the server (/api/v1/games, simulator-api.js), the chosen game's path of nine levels and the career, practice,
// the five measures and the system's stage. A draft shows what is left to set up, a locked game its open level. The top
// bar names the game he is in (#simWhere). Its own addresses: /simulator, /simulator/<game>, and the setup's
// (/simulator/new, /simulator/<game>/setup/<part>, simulator-setup.js). The pieces are the page's own (.sim-*) around the
// shared controls (.btn, .pill, select, .rp-card, .review-dlg, emptyState).
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ic = (name) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
  const API = () => window.SimulatorApi;
  // the page's empty states, written once (ui-kit.js emptyState draws them)
  const EMPTY = {
    none: { icon: "sim", title: "No game yet", text: "A game turns the way you trade into a system. You set it up once, then play real days blind.", action: { label: "New game", href: "/simulator/new" } },
    notFound: { icon: "sim", title: "Game not found", text: "This address leads to no game. Your games are on the Simulator's home.", action: { label: "Simulator home", href: "/simulator" } },
    page: { icon: "sim", title: "Page not found", text: "This address is not a page of the Simulator.", action: { label: "Simulator home", href: "/simulator" } },
    offline: { icon: "sim", title: "The server does not answer", text: "Check that the Cockpit is running, then reload.", action: null },
  };
  const KEY = "nexusSimGame"; // the game he last chose, in this browser
  const remember = (id) => { try { localStorage.setItem(KEY, id); } catch (e) { /* storage blocked: the first game */ } };
  const recalled = () => { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } };

  // the nine levels and the career, each with what it asks and what opens the next (docs/simulator.md, The levels,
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
  const MEASURES = [
    ["reading", "Reading", "Your reads hold"],
    ["consistency", "Consistency", "The same day twice, the same decision"],
    ["discipline", "Discipline", "You follow what you wrote"],
    ["calibration", "Calibration", "Sure is right more often than unsure"],
    ["results", "Results", "Your blind days in R pass Kraken's accounts"],
  ];
  const STAGES = [["Co-pilot", "Level 6"], ["Proven", "Level 8"], ["Live ready", "Level 9"]];

  let shown = false, games = null, gameId = "", busy = false, lastPath = "";

  // a count from a game, as a number only: never markup
  const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);
  // a game as the home draws it: the server's, with what later levels bring (units, measures, days) empty until then
  const full = (g) => ({ units: [], measures: {}, days: 0, weak: 0, ...g });

  const unitIcon = { done: "check", now: "play", next: "", practice: "reset", exam: "review" };
  function unitChip([state, name]) {
    const i = unitIcon[state] ? ic(unitIcon[state]) : '<span class="sim-dot" aria-hidden="true"></span>'; // an unknown state draws as one to come
    const word = { done: "done", now: "now", next: "to come", practice: "practice stop", exam: "the exam" }[state];
    return `<li class="sim-unit" data-state="${esc(state)}">${i}<span>${esc(name)}</span>${word ? `<span class="sr">, ${word}</span>` : ""}</li>`;
  }
  // the level he is on: its progress and its units when it has any, Continue
  function current(n, g) {
    const done = g.units.filter((u) => u[0] === "done").length, all = g.units.filter((u) => u[0] !== "practice").length;
    const bar = all ? `<div class="sim-progress" role="progressbar" aria-label="Level ${n} progress" aria-valuemin="0" aria-valuemax="${all}" aria-valuenow="${done}"><span style="width:${Math.round((100 * done) / all)}%"></span></div><p class="sim-level-state">${done} of ${all} units</p><ol class="sim-units">${g.units.map(unitChip).join("")}</ol>` : "";
    return bar + '<div class="sim-level-act"><button type="button" class="btn primary" data-sim="continue">Continue</button></div>';
  }
  function level(l, g, draft) {
    const state = draft ? "locked" : l.n < g.level ? "done" : l.n === g.level ? "current" : "locked";
    const node = state === "done" ? ic("check") : state === "locked" ? ic("lock") : `<span>${l.n}</span>`;
    let body = `<p class="sim-level-text">${esc(l.text)}</p>`;
    if (state === "done") body += '<span class="pill sim-gold">Mastered</span>';
    // a unit of this level that comes back after the level was mastered: named here, the one place that holds it (a review)
    const back = state === "done" && l.n === 1 ? (g.comeBack || []) : [];
    if (back.length) body += `<ul class="sim-units" aria-label="Units of level 1 that come back">${back.map(unitChip).join("")}</ul>`;
    if (state === "current") body += current(l.n, g);
    if (state === "locked") {
      const why = draft && l.n === 1 ? "the game is set up and locked" : (LEVELS[l.n - 2] || { exit: "the game is set up and locked" }).exit;
      body += `<p class="sim-level-state sim-opens">${ic("lock")}<span>Opens when: ${esc(why.charAt(0).toLowerCase() + why.slice(1))}</span></p>`;
    }
    return `<li class="sim-level" data-state="${state}"><span class="sim-node" aria-hidden="true">${node}</span>`
      + `<div class="sim-level-card"><h3>Level ${l.n}. ${esc(l.name)}<span class="sr">, ${state === "done" ? "mastered" : state === "current" ? "the level you are on" : "locked"}</span></h3>${body}</div></li>`;
  }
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
      + `<section class="rp-card"><div class="rp-card-h"><h3>Your five measures</h3><p class="k">Measured on days you had never seen, and consistency on days that came back. You graduate when all five hold.</p></div><ul class="sim-measures">${rows}</ul></section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>The system</h3><p class="k">Its three stages. A setup leaves the Simulator only after the last.</p></div><ul class="sim-stages">${stages}</ul></section>`
      + `</aside>`;
  }
  function head(list, g) {
    const active = list.filter((x) => x.status !== "archived");
    const pick = g && active.length > 1 ? `<label class="sim-pick"><span class="sr">Game</span><select id="simGame">${active.map((x) => `<option value="${esc(x.id)}"${x.id === g.id ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : "";
    const add = g ? `<a class="btn" href="/simulator/new">${ic("plus")}<span>New game</span></a>` : ""; // with no game the empty state holds the one New game
    return `<div class="rp-head sim-head"><h2>Simulator</h2>${pick}${add}</div>`;
  }
  // the games that graduated: each a system, its pages under /systems/<id>/ (docs/simulator-plan.md step 6). The rail shows a
  // system's pages only while one is on screen, so this card is the way into each
  function systems(list) {
    const out = list.filter((x) => x.status === "graduated");
    if (!out.length) return "";
    return `<section class="rp-card sim-systems" aria-labelledby="simSystemsH"><div class="rp-card-h"><h3 id="simSystemsH">Your systems</h3><p class="k">Games that graduated. Each one trades on its own pages: Live, Reviews, Backtest, Forward, Accounts, Statistics and Improve.</p></div><ul class="sim-systems-list">${out.map((x) => `<li><span><b>${esc(x.name)}</b><span class="k">Graduated ${esc((x.graduated_at || "").slice(0, 10))}</span></span><a class="btn" href="/systems/${esc(x.id)}/live">${ic("live")}<span>Open ${esc(x.name)}</span></a></li>`).join("")}</ul></section>`;
  }
  function archived(list) {
    const old = list.filter((x) => x.status === "archived");
    if (!old.length) return "";
    return `<details class="sim-archived"><summary>Archived games, ${old.length}</summary><ul>${old.map((x) => `<li><span>${esc(x.name)}</span><span class="k">Archived ${esc((x.archived_at || "").slice(0, 10))}</span></li>`).join("")}</ul></details>`;
  }

  // level 1's units as the path draws them: [state, words], a passed one done, the first still open now, the others to come
  const unitsOf = {};
  async function readUnits(gid, list, id) {
    unitsOf[gid] = null;
    const r = await API().units(gid);
    if (!r.ok) { delete unitsOf[gid]; return; } // asked again at the next draw of the home
    if (!shown) return;
    let first = true;
    unitsOf[gid] = r.data.units.map((u) => {
      const name = (root.SimulatorReads && SimulatorReads.NAMES[u.unit]) || u.unit;
      // a unit that passed and whose marks miss comes back: named with the timeframe it misses most (a review, 2026-11-21)
      const holds = u.holds !== false, open = !u.passed || !holds;
      const state = !open ? "done" : first ? "now" : "next";
      if (open) first = false;
      const counts = `${u.readings} marks from ${u.days} of ${u.days_needed} days, ${u.right} right`;
      const bar = u.bar >= 100 ? "every one right" : `${u.bar}% of them right`;
      return [state, !open ? name : u.weak ? `${name} comes back: ${counts}${u.weak_tf ? `, missed most on ${u.weak_tf}` : ""}` : `${name}: ${counts}. It passes with ${u.needed} marks from ${u.days_needed} days, ${bar}`];
    });
    if (gameId === gid || !gameId) draw(list, id); // the path again, with the units
  }

  // level 2's one unit, reading (docs/simulator-level2-plan.md step 4): [state, words], and the two measures it feeds
  const readingOf = {};
  const MISSING = {
    reads: (m) => `${m.needed.reads - m.reads} more checkpoints read`,
    days: (m) => `${m.needed.days - m.days} more days played`,
    repeat_reads: (m) => `${m.needed.repeat_reads - m.repeat_reads} more checkpoints on days that come back`,
    repeat_days: (m) => `${m.needed.repeat_days - m.repeat_days} more days that come back (a day comes back at the earliest 30 days after you played it)`,
    close: (m) => `the mirror within ${m.needed.within} points of how often you match yourself`,
    above: (m) => `the mirror ${m.needed.above} points above your most common side`,
  };
  function readingWords(m) {
    const counts = `${m.reads} of ${m.needed.reads} checkpoints read, from ${m.days} of ${m.needed.days} days`;
    const repeats = m.repeat_reads ? `On days that came back you gave the same side ${m.self}% of the time.` : "No day has come back yet.";
    const mirror = m.reads ? `The mirror read you right ${m.mirror}% of the time. Always guessing your most common side would be right ${m.base}%.` : "";
    if (m.repeats_possible === false) { // a review of step 4, B2: never promise a day that cannot come
      return `Reading: ${counts}. ${mirror} This game never deals a day that comes back: its share of them is 0, or it shows the market, the date or the prices. So how often you match yourself is never measured, and level 2 cannot end in this game. A new game with days that come back, and all three hidden, can end it.`.replace(/\s+/g, " ").trim();
    }
    const still = m.missing.length ? ` Still missing: ${m.missing.map((p) => MISSING[p](m)).join(", ")}.` : "";
    return `Reading: ${counts}. ${mirror} ${repeats}${still}`.replace(/\s+/g, " ").trim();
  }
  function readingMeasures(m) {
    const out = {};
    if (m.repeat_reads) out.consistency = [m.self / 100, `${m.self}% of ${m.repeat_reads} checkpoints on days that came back`];
    const held = m.held || [], hi = held[held.length - 1], lo = held[0];
    if (hi && lo && hi.sure !== lo.sure && hi.reads && lo.reads) {
      const pct = (x) => Math.round((100 * x.held) / x.reads);
      const ahead = pct(hi) > pct(lo);
      out.calibration = [hi.held / hi.reads, `${pct(hi)}% held when you were most sure (${hi.reads}), ${pct(lo)}% when least sure (${lo.reads})${ahead ? "" : ", not yet more often"}`];
    }
    return out;
  }
  // level 3's one unit, deciding (docs/simulator-level3-plan.md step 5): his days and trades against the bar, his results
  // in R beside the random entry's on the same days, and the measures it feeds (results, consistency)
  const decidingOf = {};
  const signed = (v, d) => { const x = Number(v.toFixed(d)); return (x === 0 ? 0 : x).toFixed(d); }; // never "-0.0"
  const r1 = (v) => (v == null ? "none yet" : `${signed(v, 2)} R`);
  function decidingWords(m) {
    const counts = `${m.days} of ${m.needed.days} days played, ${m.trades} of ${m.needed.trades} trades with a result`;
    const mine = m.trades ? `Your trades: ${signed(m.total_r, 1)} R in all, ${r1(m.expectancy)} a trade, ${m.win_rate}% won.` : "";
    const rand = m.random && m.random.trades ? `A random entry on the same days, with your stop and target: ${signed(m.random.total_r, 1)} R in all, ${r1(m.random.expectancy)} a trade.` : "";
    const miss = { days: `${m.needed.days - m.days} more days played`, trades: `${m.needed.trades - m.trades} more trades with a result` };
    const still = m.missing.length ? ` Still missing: ${m.missing.map((k) => miss[k]).join(", ")}.` : "";
    return `Deciding: ${counts}. ${mine} ${rand}${still}`.replace(/\s+/g, " ").trim();
  }
  function decidingMeasures(m) {
    const out = {}, accounts = (m.accounts || []).filter((a) => a.result);
    if (accounts.length) {
      const passed = accounts.filter((a) => a.result === "passed").length;
      out.results = [passed / accounts.length, `${passed} passed, ${accounts.length - passed} failed`];
    }
    const c = m.consistency || {};
    if (c.stops) out.consistency = [c.same / c.stops, `the same take or skip at ${c.same} of ${c.stops} checkpoints on days that came back`];
    return out;
  }
  async function readDeciding(gid, list, id) {
    decidingOf[gid] = null;
    const r = await API().deciding(gid);
    if (!r.ok) { delete decidingOf[gid]; return; } // asked again at the next draw of the home
    if (!shown) return;
    decidingOf[gid] = { unit: [r.data.opens ? "done" : "now", decidingWords(r.data)], measures: decidingMeasures(r.data) };
    if (gameId === gid || !gameId) draw(list, id);
  }

  async function readReading(gid, list, id) {
    readingOf[gid] = null;
    const r = await API().reading(gid);
    if (!r.ok) { delete readingOf[gid]; return; } // asked again at the next draw of the home
    if (!shown) return;
    readingOf[gid] = { unit: [r.data.opens ? "done" : "now", readingWords(r.data)], measures: readingMeasures(r.data) };
    if (gameId === gid || !gameId) draw(list, id);
  }

  // the screen from a list of games: the server's, or a test's (render)
  function draw(list, id) {
    const body = $("simulatorBody"); if (!body) return;
    const active = list.filter((x) => x.status !== "archived");
    if (!active.length) { body.innerHTML = head(list, null) + emptyState(EMPTY.none) + archived(list); where(null); return; } // a graduated game is active: never this
    const found = active.find((x) => x.id === id) || active.find((x) => x.id === recalled()) || active[0];
    const real = unitsOf[found.id]; // a playing game's level 1 units, read from the server (docs/simulator-level1-plan.md step 5)
    const rd = readingOf[found.id]; // level 2's unit, read from the server
    const g = full(real && !found.units ? { ...found, units: Number(found.level) === 1 ? real : [], comeBack: real.filter((u) => u[0] !== "done"), days: found.rounds || 0 } : found);
    if (rd && !found.units && Number(found.level) >= 2) Object.assign(g, { measures: { ...g.measures, ...rd.measures }, days: found.rounds || 0 }); // they stay from level 3 on
    if (rd && !found.units && Number(found.level) === 2) g.units = [rd.unit];
    const dc = decidingOf[found.id]; // level 3's unit: its measures stay from level 4 on, as level 2's
    if (dc && !found.units && Number(found.level) >= 3) g.measures = { ...g.measures, ...dc.measures };
    if (dc && !found.units && Number(found.level) === 3) g.units = [dc.unit];
    if (!(found.id in decidingOf) && !found.units && found.status === "locked" && Number(found.level) >= 3) readDeciding(found.id, list, id);
    if (!(found.id in readingOf) && !found.units && found.status === "locked" && Number(found.level) >= 2) readReading(found.id, list, id);
    if (!(found.id in unitsOf) && !found.units && found.status === "locked" && (Number(found.level) === 1 || found.weak > 0)) readUnits(found.id, list, id); // once a game: null while asked
    gameId = g.id;
    const draft = g.status === "draft", lvl = Math.max(1, num(g.level)), days = num(g.days); // a game is on level 1 at least
    const inCareer = !draft && (lvl > LEVELS.length || g.status === "graduated"); // a system has mastered every level
    const career = `<li class="sim-level" data-state="${inCareer ? "current" : "locked"}"><span class="sim-node" aria-hidden="true">${inCareer ? ic("sim") : ic("lock")}</span><div class="sim-level-card"><h3>${esc(CAREER.name)}<span class="sr">, ${inCareer ? "where you are" : "locked"}</span></h3><p class="sim-level-text">${esc(CAREER.text)}</p>`
      + (inCareer ? current(LEVELS.length + 1, g) : `<p class="sim-level-state sim-opens">${ic("lock")}<span>Opens when: the live record matches the backtest</span></p>`) + "</div></li>";
    const path = LEVELS.map((l) => level(l, { ...g, level: lvl }, draft)).join("") + career;
    const said = draft ? `${g.name}: a draft. Set it up, then lock it to start.` : `${g.name}: ${inCareer ? "every level mastered" : `level ${lvl} of ${LEVELS.length}`}, ${days === 1 ? "1 day played" : days ? `${days} days played` : "no day played yet"}.`;
    const setup = draft ? `<section class="rp-card sim-draft" aria-labelledby="simDraftH"><div class="rp-card-h"><h3 id="simDraftH">Finish setting up ${esc(g.name)}</h3><p class="k">Its levels open once it is locked. Every part is saved as you go.</p></div><div class="sim-actions"><button type="button" class="btn" data-sim="archive">Archive</button><a class="btn primary" href="/simulator/${esc(g.id)}/setup/goal">Continue setup</a></div></section>` : "";
    const keep = !draft ? `<div class="sim-actions sim-keep"><button type="button" class="btn" data-sim="archive">Archive this game</button></div>` : "";
    body.innerHTML = head(list, g) + `<p class="rp-says">${esc(said)}</p>` + systems(list) + setup
      + `<div class="sim-grid"><section aria-label="The path"><ol class="sim-path">${path}</ol>${keep}</section>${side(g)}</div>` + archived(list)
      + `<dialog class="review-dlg" id="simArchiveDlg" aria-labelledby="simArchiveH"><h3 id="simArchiveH">Archive ${esc(g.name)}?</h3><p class="k">It leaves your games and is kept as it was, never changed. Its name is free again.</p><div class="review-dlg-btns"><button type="button" class="btn" id="simArchiveNo">Keep it</button><button type="button" class="btn danger" id="simArchiveYes">Archive</button></div></dialog>`;
    where(g, lvl, draft);
  }
  // the top bar: the game he is in, on the Simulator's pages
  function where(g, lvl, draft) {
    const el = $("simWhere"); if (!el) return;
    if (!g || !shown) { el.hidden = true; return; }
    el.hidden = false;
    el.href = `/simulator/${g.id}`;
    el.textContent = draft ? `${g.name}, draft` : `${g.name}, level ${lvl}`;
    el.setAttribute("aria-label", `You are in ${el.textContent}. Open its path`);
  }

  async function load(id) {
    for (const k of Object.keys(unitsOf)) delete unitsOf[k]; // the home read again: each game's units read fresh
    for (const k of Object.keys(readingOf)) delete readingOf[k];
    for (const k of Object.keys(decidingOf)) delete decidingOf[k];
    const body = $("simulatorBody");
    if (!games && body) body.innerHTML = '<div aria-busy="true" class="sim-loading"><span class="skel-bar" style="width:30%;height:22px"></span><span class="skel-bar" style="width:60%;height:14px"></span></div>';
    const r = await API().list();
    if (!shown) return;
    if (!r.ok) { if (body) body.innerHTML = emptyState(EMPTY.offline); where(null); return; }
    games = r.data.games;
    if (id && !games.some((x) => x.id === id && x.status !== "archived")) { if (body) body.innerHTML = emptyState(EMPTY.notFound); where(null); return; }
    if (id) remember(id);
    draw(games, id);
  }

  // the Simulator's own addresses
  function route() {
    lastPath = location.pathname;
    const own = location.pathname.startsWith("/simulator") ? location.pathname : "/simulator"; // another page's address: the home
    const path = own.replace(/\/+$/, "") || "/simulator";
    if (!/\/setup(\/|$)|^\/simulator\/new$/.test(path) && window.SimulatorSetup) SimulatorSetup.leave(); // what a setup left waiting is sent
    if (!/\/rounds\//.test(path) && window.SimulatorRound) SimulatorRound.hide(); // a day left: its chart is let go
    if (!/\/rounds\//.test(path) && window.SimulatorDay) SimulatorDay.hide();
    let m;
    if (path === "/simulator") return load("");
    if (path === "/simulator/new") { where(null); return SimulatorSetup.show("new"); }
    if ((m = path.match(/^\/simulator\/(g_[a-z0-9]{6,24})\/setup(?:\/([a-z]+))?$/))) { games = null; return SimulatorSetup.show("setup", m[1], m[2] || "goal"); }
    if ((m = path.match(/^\/simulator\/(g_[a-z0-9]{6,24})$/))) return load(m[1]);
    if ((m = path.match(/^\/simulator\/(g_[a-z0-9]{6,24})\/rounds\/(r[0-9]{1,9})$/))) { where(null); return openDay(m[1], m[2]); }
    const body = $("simulatorBody"); if (body) body.innerHTML = emptyState(EMPTY.page);
    where(null);
  }
  // a day of a teach game opens on the teach screen (simulator-day.js), a day of a levels game on the round screen
  async function openDay(gid, rid) {
    const g = await API().get(gid);
    if (g.ok && g.data.mode === "teach" && window.SimulatorDay) { if (window.SimulatorRound) SimulatorRound.hide(); return SimulatorDay.show(gid, rid); }
    if (window.SimulatorDay) SimulatorDay.hide();
    return SimulatorRound.show(gid, rid);
  }
  function go(path) { history.pushState({ nx: 1 }, "", path); lastPath = path; route(); }

  // what is not built yet says so, in the shared toast (read out by the app's one announcer)
  const SOON = { "practice-day": "Practice comes with level 1.", "practice-trade": "Practice comes with level 1." };
  document.addEventListener("click", async (e) => {
    const t = e.target.closest && e.target.closest("#simulatorBody [data-sim], #simArchiveNo, #simArchiveYes");
    if (!t) return;
    if (t.dataset.sim === "archive") { $("simArchiveDlg").showModal(); $("simArchiveNo").focus(); return; }
    if (t.dataset.sim === "continue") { // the game's open day, or a new blind day dealt (docs/simulator-level1-plan.md step 3)
      if (busy || !gameId) return;
      busy = true; t.setAttribute("aria-disabled", "true"); // aria-disabled: a disabled button drops the keyboard's focus
      const rid = await SimulatorRound.open(gameId);
      busy = false; t.removeAttribute("aria-disabled");
      if (rid) go(`/simulator/${gameId}/rounds/${rid}`);
      return;
    }
    if (t.id === "simArchiveNo") { $("simArchiveDlg").close(); return; }
    if (t.id === "simArchiveYes") {
      if (busy) return;
      const g = (games || []).find((x) => x.id === gameId); if (!g) return;
      busy = true; t.disabled = true;
      const key = t.dataset.key || (t.dataset.key = API().newKey()); // a double click: one archive
      const r = await API().archive(g.id, g.version, key);
      busy = false; t.disabled = false;
      $("simArchiveDlg").close();
      if (r.ok || API().kind(r.problem) === "game-archived") { if (window.SimulatorSetup) SimulatorSetup.forget(g.id); toast(`${g.name} is archived.`); try { localStorage.removeItem(KEY); } catch (err) { /* blocked */ } go("/simulator"); return; }
      if (API().kind(r.problem) === "version-changed") { toast("This game changed in another tab. The newest is shown."); load(g.id); return; }
      toast(r.problem.detail || r.problem.title, true);
      return;
    }
    const msg = SOON[t.dataset.sim];
    if (msg && typeof toast === "function") toast(msg);
  });
  document.addEventListener("change", (e) => {
    if (!e.target || e.target.id !== "simGame") return;
    remember(e.target.value);
    history.pushState({ nx: 1 }, "", `/simulator/${e.target.value}`);
    draw(games || [], e.target.value);
    const sel = $("simGame"); if (sel) sel.focus();
  });

  root.SimulatorView = {
    route,
    // a second show for the address already on screen draws nothing again (the app's start called it twice: the setup then
    // read its game twice, the second time after another tab's change)
    show() { if (shown && lastPath === location.pathname) return; shown = true; lastPath = location.pathname; route(); },
    hide() { shown = false; lastPath = ""; where(null); if (window.SimulatorRound) SimulatorRound.hide(); if (window.SimulatorDay) SimulatorDay.hide(); /* a playing day stops when he leaves the page */ if (window.SimulatorSetup) SimulatorSetup.leave(); },
    // the setup's game in the top bar
    whereFor(g) { where(g, Math.max(1, num(g.level)), g.status === "draft"); },
    // draws a list of games without asking the server: the edge cases of the drawing (tests)
    render(list, id) { shown = true; games = list; draw(list, id || (list[0] && list[0].id)); },
  };
})(window);
