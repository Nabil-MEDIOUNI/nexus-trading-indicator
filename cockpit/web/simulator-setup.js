// Setting up a game (docs/simulator.md, A game: configured before Start, then locked; docs/simulator-plan.md step 4).
// /simulator/new names a game and makes it. /simulator/<id>/setup sets its eleven parts, one at a time, each saved as it
// changes (the server checks every value and keeps the version, simulator-api.js), then a summary and the lock, asked once.
// The controls are the app's own: .set-switch, .set-chip, .review-seg, input, select, .btn (CLAUDE.md, one look).
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ic = (name) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
  const API = () => window.SimulatorApi;

  const STYLES = [["day", "Day trading"], ["scalp", "Scalping"], ["swing", "Swing trading"]];
  const WINDOWS = [["london", "London, 08:00 to 11:00"], ["after_london", "After London, 11:00 to 15:30"], ["ny_am", "NY AM, 15:30 to 17:00"], ["ny_midday", "NY midday, 17:00 to 19:30"], ["ny_pm", "NY PM, 19:30 to 22:00"]];
  const TFS = [["1m", "1m"], ["5m", "5m"], ["15m", "15m"], ["1h", "1H"], ["4h", "4H"], ["1d", "D"], ["1w", "W"]];
  const INDICATORS = [["structure", "Market structure"], ["choch_bos", "CHoCH and BOS"], ["ema", "EMA channel"], ["sessions", "Sessions"], ["previous_levels", "Previous period levels"], ["equal_levels", "Equal highs and lows"], ["direction_table", "Market direction table"], ["fvg", "Fair value gaps"], ["liquidity_swings", "Liquidity swings"], ["volume", "Volume"], ["sr_channels", "S/R channels"], ["rsi", "RSI"]];
  const DRAWING = [["ray", "Horizontal ray"], ["path", "Path"], ["rectangle", "Rectangle"], ["fib", "Fib retracement"], ["position", "Long and short position"], ["measure", "Measure"]];
  const coins = () => (window.NexusMarkets && NexusMarkets.COINS ? NexusMarkets.COINS.slice() : []);

  // the eleven parts, in the order he sets them, each with one line on what it decides
  const PARTS = [
    ["goal", "Goal", "The system this game builds."],
    ["markets", "Markets", "The markets you learn on, and the ones kept untouched for the test."],
    ["days", "Days", "Which days can be dealt to you."],
    ["windows", "Windows", "Where a day stops for your read."],
    ["chart", "Chart", "The timeframes, the indicators and the drawing tools you play with."],
    ["blindness", "Blindness", "What is hidden on a dealt day."],
    ["account", "Account", "Kraken's plan the game plays your trades through."],
    ["orders", "Orders", "How a trade is entered."],
    ["claude", "Claude", "How Claude talks with you during a day."],
    ["mastery", "Mastery", "When a lesson counts as learned."],
    ["graduation", "Graduation", "When an account counts as passed."],
  ];
  const EMPTY = {
    notFound: { icon: "sim", title: "Game not found", text: "This address leads to no game. Your games are on the Simulator's home.", action: { label: "Simulator home", href: "/simulator" } },
    offline: { icon: "sim", title: "The server does not answer", text: "Check that the Cockpit is running, then reload.", action: null },
  };

  let game = null, part = "goal", saving = 0, savedAt = "", errors = {}, mode = "", busy = false;

  // ---- one field each, written once
  const fieldId = (p, f) => `simf-${p}-${f}`;
  const errLine = (p, f) => `<p class="sim-err" id="${fieldId(p, f)}-err" role="alert">${esc(errors[`/${f}`] || "")}</p>`;
  const invalid = (f) => (errors[`/${f}`] ? ' aria-invalid="true"' : "");
  function number(p, f, label, hint, v, min, max, step, unit) {
    const id = fieldId(p, f);
    return `<div class="sim-field"><label for="${id}">${esc(label)}</label><div class="sim-num"><input type="number" id="${id}" data-f="${f}" value="${esc(v)}" min="${min}" max="${max}" step="${step}" inputmode="decimal" aria-describedby="${id}-hint ${id}-err"${invalid(f)}>${unit ? `<span>${esc(unit)}</span>` : ""}</div><p class="k" id="${id}-hint">${esc(hint)}</p>${errLine(p, f)}</div>`;
  }
  function toggle(p, f, label, hint, v) {
    const id = fieldId(p, f);
    return `<label class="set-toggle" for="${id}"><span><b>${esc(label)}</b><span class="k">${esc(hint)}</span></span><input type="checkbox" role="switch" class="set-switch" id="${id}" data-f="${f}"${v ? " checked" : ""}></label>`;
  }
  function chips(p, f, label, hint, all, chosen, disabled = new Set()) {
    const id = fieldId(p, f);
    const items = all.map(([v, name]) => `<label class="set-chip"><input type="checkbox" data-f="${f}" value="${esc(v)}"${chosen.includes(v) ? " checked" : ""}${disabled.has(v) ? " disabled" : ""}${invalid(f)}><span>${esc(name)}</span></label>`).join("");
    return `<fieldset class="sim-field" aria-describedby="${id}-hint ${id}-err"><legend>${esc(label)}</legend><p class="k" id="${id}-hint">${esc(hint)}</p><div class="set-chips">${items}</div>${errLine(p, f)}</fieldset>`;
  }
  function seg(p, f, label, hint, all, v) {
    const id = fieldId(p, f);
    return `<div class="sim-field"><span class="sim-label" id="${id}-l">${esc(label)}</span><div class="review-seg" role="group" aria-labelledby="${id}-l" aria-describedby="${id}-hint">${all.map(([val, name]) => `<button type="button" data-f="${f}" data-v="${esc(JSON.stringify(val))}" aria-pressed="${val === v}">${esc(name)}</button>`).join("")}</div><p class="k" id="${id}-hint">${esc(hint)}</p>${errLine(p, f)}</div>`;
  }
  function select(p, f, label, hint, all, v) {
    const id = fieldId(p, f);
    return `<div class="sim-field"><label for="${id}">${esc(label)}</label><select id="${id}" data-f="${f}" aria-describedby="${id}-hint ${id}-err">${all.map(([val, name]) => `<option value="${esc(JSON.stringify(val))}"${val === v ? " selected" : ""}>${esc(name)}</option>`).join("")}</select><p class="k" id="${id}-hint">${esc(hint)}</p>${errLine(p, f)}</div>`;
  }

  // ---- each part's form, from the game's stored values
  function form(p, c) {
    if (p === "goal") {
      const id = fieldId(p, "name");
      return `<div class="sim-field"><label for="${id}">Name</label><input type="text" id="${id}" data-f="name" value="${esc(c.name)}" maxlength="28" autocomplete="off" spellcheck="false" aria-describedby="${id}-hint ${id}-err"${invalid("name")}><p class="k" id="${id}-hint">Up to 28 characters, so it fits on a phone.</p>${errLine(p, "name")}</div>`
        + seg(p, "style", "Style", "The kind of trading the system learns. It is a label of the game.", STYLES, c.style);
    }
    if (p === "markets") {
      const all = coins().map((x) => [x, x]);
      return chips(p, "learning", "Learning markets", "The days dealt to you come from these.", all, c.learning)
        + chips(p, "test", "Test markets", "Never dealt. They wait untouched until a setup is tested on them. A learning market cannot be one.", all, c.test, new Set(c.learning));
    }
    if (p === "days") {
      const id = fieldId(p, "watched_live_from");
      return number(p, "readable_pct", "Readable day", "A day is dealt only when this share of its 5 minute candles exists.", c.readable_pct, 50, 100, 1, "%")
        + number(p, "sealed_months", "Sealed months", "The newest months, kept for the proof and never dealt.", c.sealed_months, 6, 24, 1, "months")
        + `<div class="sim-field"><label for="${id}">Watched live from</label><div class="sim-num"><input type="date" id="${id}" data-f="watched_live_from" value="${esc(c.watched_live_from || "")}" aria-describedby="${id}-hint ${id}-err"${invalid("watched_live_from")}><button type="button" class="btn" data-clear="watched_live_from"${c.watched_live_from ? "" : " disabled"}>Clear</button></div><p class="k" id="${id}-hint">The days from this date on you may remember, so they are dealt only as practice.</p>${errLine(p, "watched_live_from")}</div>`
        + toggle(p, "weekends", "Deal weekends", "Every market trades on weekends on the prop desk.", c.weekends);
    }
    if (p === "windows") {
      return chips(p, "checkpoints", "Checkpoints", "A dealt day stops at each one's open for your read. Berlin time.", WINDOWS, c.checkpoints)
        + chips(p, "context", "Context", "Shown, never a stop.", [["asia", "Asia"]], c.context);
    }
    if (p === "chart") {
      return chips(p, "timeframes", "Timeframes", "The ones you can switch to on a dealt day.", TFS, c.timeframes)
        + chips(p, "indicators", "Indicators", "What the chart draws for you.", INDICATORS, c.indicators)
        + chips(p, "drawing", "Drawing tools", "What you can draw.", DRAWING, c.drawing);
    }
    if (p === "blindness") {
      return toggle(p, "coin_hidden", "Hide the market", "You never know which coin a day is.", c.coin_hidden)
        + toggle(p, "date_hidden", "Hide the date", "You never know when a day was.", c.date_hidden)
        + toggle(p, "prices_as_percent", "Prices as percent", "Prices read as percent from the day's open, so the level gives nothing away.", c.prices_as_percent)
        + number(p, "repeat_pct", "Days that come back", "The share of days dealt again later, unannounced, to measure how consistent you are.", c.repeat_pct, 0, 30, 1, "%");
    }
    if (p === "account") {
      return select(p, "size", "Account size", "In US dollars.", [5000, 10000, 25000, 50000, 100000].map((x) => [x, x.toLocaleString("en-US")]), c.size)
        + number(p, "pass_pct", "Passes at", "The gain that passes the account.", c.pass_pct, 1, 20, 0.5, "%")
        + number(p, "floor_pct", "Ends at its floor", "The loss from the start that ends the account.", c.floor_pct, 1, 20, 0.5, "%")
        + number(p, "day_loss_pct", "Ends on a day losing", "Of the balance the day started with.", c.day_loss_pct, 0.5, 10, 0.5, "%")
        + number(p, "risk_pct", "Risk a trade", "The share of the account one trade risks.", c.risk_pct, 0.1, 5, 0.1, "%");
    }
    if (p === "orders") {
      return '<ul class="sim-facts"><li>A trade enters the moment you place it, at the price of that moment.</li><li>One position at a time. A new trade comes after the last one closed.</li><li>A position is locked once placed. A loss stands.</li></ul>';
    }
    if (p === "claude") {
      return seg(p, "questions_before_reveal", "Questions before the result", "At each decision, before you see what happened.", [[0, "None"], [1, "1"], [2, "2"], [3, "3"]], c.questions_before_reveal)
        + seg(p, "talk", "The lesson talk", "After each result.", [["short", "Short"], ["full", "Full"]], c.talk)
        + select(p, "proposals_from_level", "Proposals from", "The level from which the system draws and reads for you to correct.", Array.from({ length: 9 }, (_, i) => [i + 1, `Level ${i + 1}`]), c.proposals_from_level);
    }
    if (p === "mastery") {
      return number(p, "facts_pct", "Facts", "A unit of facts passes its exam at this share right.", c.facts_pct, 90, 100, 1, "%")
        + number(p, "lesson_evidence_days", "Days to confirm a lesson", "A lesson becomes a fact with your word and this many days of evidence.", c.lesson_evidence_days, 10, 50, 1, "days")
        + number(p, "setup_min_trades", "Trades to judge a setup", "Below this, a setup's numbers are only a first look.", c.setup_min_trades, 20, 100, 1, "trades")
        + seg(p, "confidence_steps", "How sure you are", "The steps you pick from at each decision.", [[2, "2 steps"], [3, "3 steps"], [5, "5 steps"]], c.confidence_steps);
    }
    if (p === "graduation") {
      return number(p, "pass_within_days", "An account passes within", "Slower than this does not count as passed.", c.pass_within_days, 7, 60, 1, "days");
    }
    return "";
  }

  // ---- the part's value, read back from its form
  function readForm(p) {
    const box = $("simForm"), c = JSON.parse(JSON.stringify(game.config[p]));
    if (!box) return c;
    const groups = new Set([...box.querySelectorAll('input[type=checkbox]:not([role=switch])')].map((el) => el.dataset.f));
    for (const f of groups) c[f] = [...box.querySelectorAll(`input[type=checkbox][data-f="${f}"]:not([role=switch])`)].filter((x) => x.checked && !x.disabled).map((x) => x.value);
    for (const el of box.querySelectorAll("input[data-f], select[data-f]")) {
      const f = el.dataset.f;
      if (el.type === "checkbox" && el.getAttribute("role") === "switch") c[f] = el.checked;
      else if (el.type === "checkbox") continue;
      else if (el.tagName === "SELECT") c[f] = JSON.parse(el.value);
      else if (el.type === "number") c[f] = el.value === "" ? null : Number(el.value);
      else if (el.type === "date") c[f] = el.value || null;
      else c[f] = el.value;
    }
    for (const b of box.querySelectorAll('.review-seg button[aria-pressed="true"]')) c[b.dataset.f] = JSON.parse(b.dataset.v);
    if (p === "markets") c.test = c.test.filter((x) => !c.learning.includes(x));
    return c;
  }

  // ---- what each part holds, in a few words, for the list and the summary
  const names = (all, chosen) => all.filter(([v]) => chosen.includes(v)).map(([, n]) => n);
  function sums(p, c) {
    if (p === "goal") return `${c.name}, ${STYLES.find(([v]) => v === c.style)[1].toLowerCase()}`;
    if (p === "markets") return `${c.learning.length} to learn on, ${c.test.length} to test`;
    if (p === "days") return `${c.readable_pct}% readable, ${c.sealed_months} months sealed, ${c.weekends ? "weekends too" : "weekdays"}`;
    if (p === "windows") return `${c.checkpoints.length} checkpoints`;
    if (p === "chart") return `${c.timeframes.length} timeframes, ${c.indicators.length} indicators`;
    if (p === "blindness") return `${c.coin_hidden ? "Market hidden" : "Market shown"}, ${c.date_hidden ? "date hidden" : "date shown"}`;
    if (p === "account") return `${c.size.toLocaleString("en-US")} USD, +${c.pass_pct}%, -${c.floor_pct}%`;
    if (p === "orders") return "At placement, one at a time";
    if (p === "claude") return `${c.questions_before_reveal} questions, ${c.talk} talk`;
    if (p === "mastery") return `${c.lesson_evidence_days} days a lesson, ${c.setup_min_trades} trades a setup`;
    if (p === "graduation") return `Within ${c.pass_within_days} days`;
    return "";
  }
  function summaryList(c) {
    return `<dl class="sim-summary">${PARTS.map(([p, label]) => {
      const v = c[p];
      const lines = { // each part's lines, made only for its own part
        goal: () => [`${v.name}`, STYLES.find(([x]) => x === v.style)[1]],
        markets: () => [`Learning: ${v.learning.join(", ")}`, `Test: ${v.test.length} markets`],
        days: () => [`Readable at ${v.readable_pct}%`, `${v.sealed_months} months sealed`, v.watched_live_from ? `Watched live from ${v.watched_live_from}` : "No date watched live", v.weekends ? "Weekends dealt" : "Weekdays only"],
        windows: () => [names(WINDOWS, v.checkpoints).join(", "), v.context.length ? "Asia as context" : "No context window"],
        chart: () => [`Timeframes: ${names(TFS, v.timeframes).join(", ")}`, `Indicators: ${names(INDICATORS, v.indicators).join(", ") || "none"}`, `Drawing: ${names(DRAWING, v.drawing).join(", ") || "none"}`],
        blindness: () => [v.coin_hidden ? "Market hidden" : "Market shown", v.date_hidden ? "Date hidden" : "Date shown", v.prices_as_percent ? "Prices as percent" : "Prices as they were", `${v.repeat_pct}% of days come back`].concat(v.repeat_pct > 0 && v.coin_hidden && v.date_hidden && v.prices_as_percent ? [] : ["No day can come back, so level 2 cannot end in this game"]),
        account: () => [`${v.size.toLocaleString("en-US")} USD`, `Passes at +${v.pass_pct}%`, `Floor at -${v.floor_pct}%`, `A day ends at -${v.day_loss_pct}%`, `${v.risk_pct}% risk a trade`],
        orders: () => ["At the moment placed", "One position at a time"],
        claude: () => [`${v.questions_before_reveal} questions before the result`, `${v.talk === "full" ? "Full" : "Short"} lesson talk`, `Proposals from level ${v.proposals_from_level}`],
        mastery: () => [`Facts at ${v.facts_pct}%`, `${v.lesson_evidence_days} days to confirm a lesson`, `${v.setup_min_trades} trades to judge a setup`, `${v.confidence_steps} steps of how sure`],
        graduation: () => [`An account passes within ${v.pass_within_days} days`],
      }[p]();
      return `<div><dt>${esc(label)}</dt><dd>${lines.map((l) => `<span>${esc(l)}</span>`).join("")}</dd></div>`;
    }).join("")}</dl>`;
  }

  // ---- the screens
  function status() {
    if (saving) return "Saving";
    if (savedAt) return `Saved at ${savedAt}`;
    return "Every change is saved as you make it.";
  }
  function paintStatus() { const el = $("simSaveState"); if (el) el.textContent = status(); }
  // a redraw: the field that had the focus fires its change while it is taken away, with the value it held (2026-11-21: after
  // another tab's change the newest was drawn, and the old field's change sent the stale value again). Not a change of his.
  let painting = false;
  function page(body) { const el = $("simulatorBody"); if (!el) return; painting = true; try { el.innerHTML = body; } finally { painting = false; } }

  function paintNew(err) {
    const id = "simNewName";
    page(`<div class="rp-head sim-head"><h2>New game</h2></div><p class="rp-says">A game turns the way you trade into a system. You set it up once, then play.</p>`
      + `<form class="rp-card sim-new" id="simNewForm" novalidate><div class="sim-field"><label for="${id}">Name</label><input type="text" id="${id}" maxlength="28" autocomplete="off" spellcheck="false" required aria-describedby="${id}-hint ${id}-err"${err ? ' aria-invalid="true"' : ""} value="${esc(($(id) || {}).value || "")}"><p class="k" id="${id}-hint">For example: Day trading v1. Up to 28 characters.</p><p class="sim-err" id="${id}-err" role="alert">${esc(err || "")}</p></div>`
      + `<div class="sim-actions"><a class="btn" href="/simulator">Cancel</a><button type="submit" class="btn primary" id="simNewGo">Make the game</button></div></form>`);
    const input = $(id); if (input) { input.focus(); const n = input.value.length; input.setSelectionRange(n, n); }
  }

  function paintSetup() {
    if (!game) return;
    const c = newest(), cur = PARTS.find(([p]) => p === part);
    const list = PARTS.map(([p, label], i) => `<li><a href="/simulator/${esc(game.id)}/setup/${p}" class="sim-part${p === part ? " is-on" : ""}"${p === part ? ' aria-current="step"' : ""}><span class="sim-part-n">${i + 1}</span><span class="sim-part-t"><b>${esc(label)}</b><span>${esc(sums(p, c[p]))}</span></span></a></li>`).join("")
      + `<li><a href="/simulator/${esc(game.id)}/setup/summary" class="sim-part sim-part-last${part === "summary" ? " is-on" : ""}"${part === "summary" ? ' aria-current="step"' : ""}><span class="sim-part-n">${ic("lock")}</span><span class="sim-part-t"><b>Summary and lock</b><span>Read it all once, then start</span></span></a></li>`;
    const main = part === "summary"
      ? `<section class="rp-card sim-editor" aria-labelledby="simPartH"><div class="rp-card-h"><h3 id="simPartH">Summary</h3><p class="k">This is the game you start. After the lock, nothing here changes again: a new game is the way to play with other settings.</p></div>${summaryList(c)}<div class="sim-actions"><a class="btn" href="/simulator/${esc(game.id)}/setup/graduation">Back</a><button type="button" class="btn primary" id="simLock">${ic("lock")}<span>Lock and start</span></button></div></section>`
      : `<section class="rp-card sim-editor" aria-labelledby="simPartH"><div class="rp-card-h"><h3 id="simPartH">${esc(cur[1])}</h3><p class="k">${esc(cur[2])}</p></div><div class="sim-form" id="simForm">${form(part, c[part])}</div>`
        + `<div class="sim-actions">${PARTS.findIndex(([p]) => p === part) > 0 ? `<a class="btn" href="/simulator/${esc(game.id)}/setup/${PARTS[PARTS.findIndex(([p]) => p === part) - 1][0]}">Back</a>` : ""}<a class="btn primary" href="/simulator/${esc(game.id)}/setup/${PARTS[PARTS.findIndex(([p]) => p === part) + 1] ? PARTS[PARTS.findIndex(([p]) => p === part) + 1][0] : "summary"}">Next</a></div></section>`;
    page(`<div class="rp-head sim-head"><h2 id="simSetupH">Set up ${esc(game.name)}</h2><span class="pill">Draft</span><p class="sim-saved" id="simSaveState" role="status">${esc(status())}</p></div>`
      + `<div class="sim-setup"><nav class="sim-parts-nav" id="simPartsNav" aria-label="The parts of the game"><button type="button" class="btn sim-parts-all" id="simPartsAll" aria-expanded="false" aria-controls="simParts">All parts</button><ol class="sim-parts" id="simParts">${list}</ol></nav>${main}</div>`
      + `<dialog class="review-dlg" id="simLockDlg" aria-labelledby="simLockH"><h3 id="simLockH">Lock ${esc(game.name)}?</h3><p class="k">Its settings never change after this. The game starts at level 1.</p><div class="review-dlg-btns"><button type="button" class="btn" id="simLockNo">Keep setting it up</button><button type="button" class="btn primary" id="simLockYes">Lock and start</button></div></dialog>`);
  }

  // ---- saving: a change is taken from the form at once (its game, its part, its value), and the saves go one after
  // another, each with the version the one before it got back (2026-11-21, a fresh review: a second quick change was
  // refused against the page's own first save, and a change typed just before leaving was lost or written to the next part)
  let timer = null, waiting = null, chain = Promise.resolve(), queued = [], onWay = null, fails = 0;
  // a save that did not land: the summary on screen is drawn again from what the server holds (2026-11-21, a third fresh
  // review: it still showed the refused value, and the lock sealed the other one)
  function refused(w) {
    fails++;
    if (onWay === w) onWay = null;
    if (mode === "setup" && part === "summary" && game && game.id === w.gid) paintSetup();
  }
  // the lock waits for every save, and stops when one of them did not land: the trader reads the summary again first
  async function settled() {
    const before = fails;
    await flush(false);
    if (fails === before) return true;
    toast("A change was not saved. Read the summary again, then lock.", true);
    return false;
  }
  // the game's settings as the trader last chose them: what the server holds, then each save not landed yet, in order
  function newest() {
    const c = { ...game.config };
    for (const q of [onWay, ...queued, waiting]) if (q && q.gid === game.id) c[q.p] = q.value;
    return c;
  }
  function take(delay) {
    if (painting) return;
    if (!game || part === "summary" || part === "orders" || !$("simForm")) return;
    waiting = { gid: game.id, p: part, value: readForm(part) };
    clearTimeout(timer);
    timer = setTimeout(() => flush(false), delay);
  }
  // send what waits now: on leaving a part, the page or the tab (keepalive: the browser finishes it after the tab is gone)
  function flush(keepalive) {
    clearTimeout(timer);
    const w = waiting;
    waiting = null;
    if (keepalive) {
      // the page is going: every save not started yet starts now, in this very turn, or never. With one still on its way its
      // version is unknown here, so they go without one: they are this page's own newest values.
      for (const q of [...queued, ...(w ? [w] : [])]) (q.sent = true), API().setPart(q.gid, q.p, q.value, saving ? null : game && game.version, API().newKey(), true);
      queued = [];
      return chain;
    }
    if (w) { queued.push(w); chain = chain.then(() => saveOne(w)).catch(() => {}); }
    return chain;
  }
  async function saveOne(w) {
    queued = queued.filter((q) => q !== w);
    if (w.sent) return;
    onWay = w;
    try { await saveSent(w); } finally { if (onWay === w) onWay = null; }
  }
  async function saveSent(w) {
    if (!game || game.id !== w.gid || game.status !== "draft") return;
    if (JSON.stringify(w.value) === JSON.stringify(game.config[w.p])) return;
    saving++; paintStatus();
    let r;
    try { r = await API().setPart(w.gid, w.p, w.value, game.version, API().newKey(), true); } // keepalive: it lands even if the page leaves
    catch (err) { r = { ok: false, status: 0, problem: { type: "network", title: "The server does not answer", detail: "Check that the Cockpit is running, then try again." } }; }
    finally { saving--; }
    const here = mode === "setup" && game && game.id === w.gid && part === w.p; // its form still on screen
    if (r.ok) {
      game = r.data; errors = {};
      savedAt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date());
      if (here) {
        for (const el of document.querySelectorAll("#simForm .sim-err")) el.textContent = "";
        for (const el of document.querySelectorAll("#simForm [aria-invalid]")) el.removeAttribute("aria-invalid");
      }
      paintList(); paintStatus(); paintName();
      const sum = mode === "setup" && part === "summary" && document.querySelector(".sim-summary");
      if (onWay === w) onWay = null; // landed: from here the server's answer is what shows
      if (sum) sum.outerHTML = summaryList(newest()); // the summary says what the server kept
      return;
    }
    const k = API().kind(r.problem);
    if (k !== "version-changed") refused(w);
    if (k === "invalid") {
      errors = {};
      for (const e of r.problem.errors || []) errors[`/${(e.pointer || "").split("/")[1] || ""}`] = e.detail;
      if (here) {
        for (const [ptr, msg] of Object.entries(errors)) {
          const f = ptr.slice(1), err = $(`${fieldId(w.p, f)}-err`);
          if (err) err.textContent = `Not saved: ${msg}.`;
          const el = $(fieldId(w.p, f));
          for (const x of el ? [el] : document.querySelectorAll(`#simForm input[data-f="${CSS.escape(f)}"]`)) x.setAttribute("aria-invalid", "true");
        }
      } else toast(`Not saved, in ${PARTS.find(([x]) => x === w.p)[1]}: ${Object.values(errors)[0] || r.problem.detail}.`, true);
      paintStatus();
      return;
    }
    if (k === "version-changed") {
      // the other tab wins: this save and those behind it are dropped, never laid over the newest it shows
      for (const q of [...queued, waiting]) if (q && q.gid === w.gid) q.sent = true;
      queued = queued.filter((q) => q.gid !== w.gid); if (waiting && waiting.gid === w.gid) { clearTimeout(timer); waiting = null; }
      onWay = null; fails++;
      toast("This game changed in another tab. The newest is shown."); if (mode === "setup") await load(w.gid); return;
    }
    if (k === "game-locked" || k === "game-archived") { if (mode === "setup") swap(`/simulator/${w.gid}`); return; }
    toast(r.problem.detail || r.problem.title, true);
    paintStatus();
  }
  function paintList() {
    for (const a of document.querySelectorAll(".sim-parts .sim-part")) {
      const p = a.getAttribute("href").split("/").pop(), i = PARTS.findIndex(([x]) => x === p);
      if (i >= 0) a.querySelector(".sim-part-t span").textContent = sums(p, game.config[p]);
    }
  }
  // the game's name wherever the screen shows it, after a rename
  function paintName() {
    if (!game) return;
    const h = $("simSetupH"); if (h) h.textContent = `Set up ${game.name}`;
    const d = $("simLockH"); if (d) d.textContent = `Lock ${game.name}?`;
    if (root.SimulatorView && SimulatorView.whereFor) SimulatorView.whereFor(game);
  }

  async function load(id) {
    const r = await API().get(id);
    if (mode !== "setup") return false;
    if (!r.ok) { game = null; page(emptyState(r.status === 404 ? EMPTY.notFound : EMPTY.offline)); return false; }
    game = r.data;
    if (game.status !== "draft") { swap(`/simulator/${game.id}`); return false; }
    paintSetup(); paintName();
    return true;
  }

  function go(path) { history.pushState({ nx: 1 }, "", path); root.SimulatorView && SimulatorView.route(); }
  // a setup that is no longer a draft gives way to its game in place (2026-11-21, a second fresh review: a push here added an
  // entry on every Back, and Back never left the game)
  function swap(path) { history.replaceState({ nx: 1 }, "", path); root.SimulatorView && SimulatorView.route(); }

  // ---- the events of these screens (one listener each, on the document, bound once)
  document.addEventListener("input", (e) => {
    if (!e.target.closest || !e.target.closest("#simForm")) return;
    take(e.target.type === "text" || e.target.type === "number" ? 500 : 0);
  });
  document.addEventListener("change", (e) => {
    if (!e.target.closest || !e.target.closest("#simForm")) return;
    if (e.target.closest("[data-f=learning]")) { // a learning market is no test market: its test chip follows at once
      const t = document.querySelector(`#simForm input[data-f=test][value="${CSS.escape(e.target.value)}"]`);
      if (t) { t.disabled = e.target.checked; if (e.target.checked) t.checked = false; }
    }
    if (e.target.type === "date") { const b = document.querySelector("#simForm [data-clear]"); if (b) b.disabled = !e.target.value; }
    take(0);
  });
  // a reload or a closed tab: what waits is still sent, first at beforeunload (the page still whole, the request has time to
  // start), again at pagehide for what came after (2026-11-21: at pagehide alone a reload lost it now and then)
  window.addEventListener("beforeunload", () => flush(true));
  window.addEventListener("pagehide", () => flush(true));
  // Escape on the lock dialog while its lock is on the way: the dialog stays, what it said is what happens
  document.addEventListener("cancel", (e) => { if (busy && e.target && e.target.id === "simLockDlg") e.preventDefault(); }, true);
  window.addEventListener("pageshow", (e) => { if (e.persisted && mode === "setup" && game) load(game.id); }); // back from the browser's cache: what was sent on leaving is on the server
  document.addEventListener("click", async (e) => {
    const t = e.target.closest && e.target.closest("#simulatorBody button, #simulatorBody a[href]");
    if (!t || !document.getElementById("simulatorBody").contains(t)) return;
    if (t.matches("#simForm .review-seg button")) {
      for (const b of t.parentElement.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === t));
      take(0);
      return;
    }
    if (t.matches("[data-clear]")) { const d = $(fieldId(part, t.dataset.clear)); if (d) d.value = ""; t.disabled = true; take(0); return; }
    if (t.id === "simPartsAll") { const nav = $("simPartsNav"), open = !nav.classList.contains("is-open"); nav.classList.toggle("is-open", open); t.setAttribute("aria-expanded", String(open)); t.textContent = open ? "Fewer parts" : "All parts"; return; }
    // the lock is asked only over the summary it seals
    if (t.id === "simLock") { e.preventDefault(); if (!(await settled())) return; if (mode !== "setup" || part !== "summary" || !game || game.status !== "draft" || !$("simLockDlg")) return; $("simLockDlg").showModal(); $("simLockNo").focus(); return; }
    if (t.id === "simLockNo") { if (busy) return; $("simLockDlg").close(); $("simLock").focus(); return; } // after Lock and start, the dialog stays until the lock is done
    if (t.id === "simLockYes") {
      if (busy) return;
      busy = true; t.disabled = true;
      // every save on its way lands first, and the lock sends the version they ended on. One that did not land stops it.
      let r;
      try {
        if (!(await settled())) { const d = $("simLockDlg"); if (d && d.open) d.close(); return; }
        if (!t.isConnected || !$("simLockDlg").open) return; // the screen changed under it: nothing is sealed
        const key = t.dataset.key || (t.dataset.key = API().newKey()); // a double click sends the same key: one lock
        r = await API().lock(game.id, game.version, key);
      } finally { busy = false; t.disabled = false; }
      if (r.ok) { game = r.data; $("simLockDlg").close(); toast(`${game.name} is locked. Level 1 is open.`); go(`/simulator/${game.id}`); return; }
      $("simLockDlg").close();
      const k = API().kind(r.problem);
      if (k !== "network") delete t.dataset.key; // only a dropped request is sent again with its key, a refusal is answered
      if (k === "version-changed") { toast("This game changed in another tab. Read the newest, then lock."); await load(game.id); return; }
      if (k === "game-locked" || k === "game-archived") { swap(`/simulator/${game.id}`); return; }
      toast(r.problem.detail || r.problem.title, true);
    }
  });
  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "simNewForm") return;
    e.preventDefault();
    if (busy) return;
    const input = $("simNewName"), name = input.value.trim(), btn = $("simNewGo");
    if (!name) { paintNew("Give the game a name."); return; }
    busy = true; btn.disabled = true; btn.classList.add("busy");
    const key = btn.dataset.key || (btn.dataset.key = API().newKey()); // a double click or a retry: the same key, one game
    const r = await API().create(name, "day", key);
    busy = false;
    if (r.ok) { go(`/simulator/${r.data.id}/setup/goal`); return; }
    const k = API().kind(r.problem);
    delete btn.dataset.key;
    paintNew(k === "name-taken" ? "Another game has this name. Pick another." : k === "invalid" ? "Use 1 to 28 characters, letters, digits and spaces." : r.problem.detail || r.problem.title);
  });

  root.SimulatorSetup = {
    // mode "new", or "setup" with the game's id and the part in the address. What waits is sent before the screen changes.
    async show(m, id, p) {
      flush(false);
      mode = m; errors = {};
      if (m === "new") { game = null; paintNew(""); return; }
      part = PARTS.some(([x]) => x === p) || p === "summary" ? p : "goal";
      if (game && game.id === id) {
        // the game in memory: never a setup of a locked or archived one (Back after the lock), and checked again with the
        // server once the saves on their way have landed
        if (game.status !== "draft") { swap(`/simulator/${game.id}`); return; }
        paintSetup(); paintName();
        await chain;
        if (mode === "setup" && game && game.id === id) {
          const r = await API().get(id);
          if (r.ok && r.data.status !== "draft") { game = r.data; swap(`/simulator/${id}`); return; }
          if (r.ok && r.data.version !== game.version && !waiting && !saving && !queued.length && !onWay) { game = r.data; paintSetup(); paintName(); }
        }
        return;
      }
      savedAt = "";
      page('<div aria-busy="true" class="sim-loading"><span class="skel-bar" style="width:40%;height:22px"></span><span class="skel-bar" style="width:70%;height:14px"></span></div>');
      await chain;
      await load(id);
    },
    // the screen is left (another page of the app, the Simulator's home): what waits is sent
    leave() { if (mode) flush(false); mode = ""; },
    // a game archived or locked elsewhere in the page: never drawn again from memory as a draft
    forget(id) { if (game && game.id === id) game = null; },
    PARTS: PARTS.map(([p]) => p),
  };
})(window);
