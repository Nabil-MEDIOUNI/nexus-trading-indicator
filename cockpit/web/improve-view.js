// D168, the trader (2026-10-20): "I wanna be responsible on making this system better ... a path of buttons I should click,
// and to only have an expected result. I don't want to be surprised". D171, the trader (2026-10-21): "the improve page is so
// awfully long and not comprehensive at all": the three steps side by side, each with its time and its state in one word, and
// one result at a time in tabs below (the backtest beside the system that runs, the losses one line per setup, the check, the
// history). GET /api/improve, POST /api/improve/run {job}. The pieces are the page's own (.rp-card, .btn, .pill, .tabs, .rp-table).
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const pct = (x) => (Number.isFinite(x) ? `${Math.round(1000 * x) / 10}%` : "-");
  const num = (x) => (Number.isFinite(x) ? x.toLocaleString("en-US") : "-");
  const when = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", year: "numeric" });
  const STEP_SAY = { losses: "Reading the losses and judging the proposals", tables: "Rebuilding the market tables since 2017", rebuild: "Rebuilding the four years from the candles", judge: "Judging every setup again", candidates: "Picking the setups that meet the criteria", build: "Building their trades", gate: "Keeping the setups the whole system carries", compare: "Setting it beside the setups that run now", apply: "Switching the detector and the Backtest list", records: "Writing each family's four years and the system's trades", import: "Loading the Backtest list" };
  const BAR = 0.6, DAYS = 4 * 365.25;
  let st = null, timer = 0, shown = false, error = "", tab = "", allHist = false;

  // D180: the server says an error as {error: "words", code}; the words are shown as they are, and a reading of the page never
  // wipes the reason a button was refused (it stays until the next button)
  const said = (j, fallback) => (j && typeof j.error === "string" ? j.error : (j && j.error && j.error.message) || (j && j.message) || fallback);
  let loadErr = "";
  async function load() {
    try {
      const r = await fetch("/api/improve", { cache: "no-store" }), j = await r.json().catch(() => ({}));
      if (r.ok) { st = j; loadErr = ""; } else loadErr = said(j, "The Improve page could not be read.");
    } catch (e) { loadErr = "The server does not answer."; }
    paint();
    clearTimeout(timer);
    if (shown) timer = setTimeout(load, st && st.running ? 4000 : 30000);
  }
  async function run(job) {
    tab = job === "use" ? "backtest" : job;
    try {
      const r = await fetch("/api/improve/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ job }) });
      const j = await r.json();
      error = r.ok ? "" : said(j, "It could not start.");
    } catch (e) { error = "The server does not answer."; }
    load();
  }

  const minutes = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? "under a minute" : m === 1 ? "1 minute" : `${m} minutes`; };
  function running(job) {
    if (!job || !st || !st.running || st.running !== job) return "";
    const plan = st.plan || [], done = st.done || [], now = st.step;
    const steps = plan.length ? `<ol class="im-steps">${plan.map((s) => `<li class="${done.includes(s) ? "done" : s === now ? "now" : ""}">${esc(STEP_SAY[s] || s)}</li>`).join("")}</ol>` : "";
    return `<div class="im-run" role="status"><p><b>Running</b> for ${minutes(Date.now() - (st.startedAt || Date.now()))}. You can leave this page, it goes on.</p>${steps}</div>`;
  }
  // each step's state in a word or two, the pill on its card
  function state(job) {
    if (st.running === job) return ["run", "Running"];
    if (job === "backtest") {
      const c = st.candidate;
      if (!c) return ["", "Not run yet"];
      if (c.used) return ["win", "Used"];
      return c.usable ? ["win", "Ready to use"] : ["warn", "Not used"];
    }
    if (job === "losses") {
      const v = st.losses;
      if (!v) return ["", "Not run yet"];
      if (!(v.setups || []).length) return (v.held || []).length ? ["", "None drifts"] : ["win", "No forward loss"];
      return v.usable ? ["win", `${v.usable} fix${v.usable === 1 ? "" : "es"} to use`] : ["", "No fix holds"];
    }
    const v = st.check;
    if (!v) return ["", "Not run yet"];
    return v.ok ? ["win", "Passed"] : ["loss", "Failed"];
  }
  const ago = (t) => (t ? when.format(new Date(t)) : "");
  const STEPS = [
    { job: "backtest", title: "Run the backtest", what: "Tests every setup on the last four years. The ones that hold earn a place in shadow, the forward record decides live (docs/the-bar.md).", time: "About 2 hours", at: () => st.candidate && st.candidate.at },
    { job: "losses", title: "Improve from the losses", what: "For a setup whose last 30 forward trades sit clearly under its backtest, looks for a change that removes losses and keeps the winners.", time: "About 5 minutes", at: () => st.losses && st.losses.at },
    { job: "check", title: "Check the system", what: "Sets yesterday and today as Live showed them beside the same days replayed, and checks every forward entry and exit on the candles.", time: "About 2 minutes", at: () => st.check && (st.check.endedAt || st.check.startedAt) },
  ];
  function card(s, i) {
    const busy = st.running, [cls, say] = state(s.job), at = s.at();
    return `<section class="rp-card im-card" aria-labelledby="im-${s.job}">
      <h3 id="im-${s.job}"><span class="im-n">${i + 1}</span>${esc(s.title)}</h3>
      <p class="k im-what">${esc(s.what)}</p>
      <p class="k im-time">${esc(s.time)}, no Claude.</p>
      <p class="im-state"><span class="pill sm ${cls}">${esc(say)}</span>${at ? `<span class="k">${esc(ago(at))}</span>` : ""}</p>
      <p class="im-act"><button type="button" class="btn primary" data-im-run="${s.job}"${busy ? " disabled" : ""}>${esc(s.title)}</button></p>
      ${busy && busy !== s.job ? `<p class="k im-wait">Another job is running: wait until it ends.</p>` : ""}${running(s.job)}
    </section>`;
  }

  // the backtest's result: the system that runs beside this run, the verdict, Use it
  function sysBox(title, x, setups) {
    const yrs = (x.years || []).map((y) => `<span class="pill sm ${y >= BAR ? "win" : "loss"}">${pct(y)}</span>`).join("");
    return `<div class="im-sys"><h4>${esc(title)}</h4>
      <p class="im-big">${pct(x.win)} <span class="k">won</span></p>
      <dl class="im-dl"><div><dt>Setups</dt><dd>${num(setups)}</dd></div><div><dt>Trades in 4 years</dt><dd>${num(x.n)}</dd></div><div><dt>A day, on average</dt><dd>${Number.isFinite(x.n) ? (x.n / DAYS).toFixed(1) : "-"}</dd></div></dl>
      <p class="im-yrs" aria-label="Won in each year, oldest first">${yrs}</p>
      <p class="${x.ok ? "im-ok" : "im-no"}">${x.ok ? "Meets your rules" : "Under 60% in a year"}</p></div>`;
  }
  function backtestPane(c) {
    if (!c) return `<p class="k">No backtest run yet. Press Run the backtest above.</p>`;
    const n = c.now || {}, w = c.new || {}, fwd = c.forward || { winners: [], losers: [] };
    const list = (xs) => (xs.length ? `<ul class="im-list">${xs.map((x) => `<li>${esc(x.name || x.key)}</li>`).join("")}</ul>` : '<p class="k">None.</p>');
    const verdict = c.used
      ? `<p class="im-ok">Used${c.usedAt ? ` on ${esc(when.format(new Date(c.usedAt)))}` : ""}. The detector and the Backtest list run it.</p>`
      : c.usable
        ? `<p class="im-act"><button type="button" class="btn primary" data-im-run="use"${st.running ? " disabled" : ""}>Use it</button><span class="k">About 2 minutes, no Claude. The forward trades of the setups that leave are archived, never deleted.</span></p>`
        : `<p class="im-no"><b>Not used.</b> ${esc((c.why || []).join(". "))}. The setups that run now stay.</p>`;
    // D176, the trader: "the improved page is a bit confusing. There's this run and the running run": before Use it, the system
    // that runs beside the new candidate; once used, the run is the system that runs, one box, and what it replaced in a line
    const was = Number.isFinite(n.n) ? `It replaced ${num(n.setups)} setups, ${num(n.n)} trades at ${pct(n.win)} won.` : "";
    const boxes = c.used
      ? `<div class="im-vs im-vs-one">${sysBox(`Running now, used on ${c.usedAt ? when.format(new Date(c.usedAt)) : "its day"}`, w, w.setups)}</div><p class="k">${esc(was)} The detector and the Backtest list run the one above.</p>`
      : `<div class="im-vs">${sysBox("Running now", n, n.setups)}${sysBox("The new candidate", w, w.setups)}</div>${verdict}`;
    return `<p class="k">Run on ${esc(when.format(new Date(c.at)))}, the four years ending ${esc(day.format(new Date(c.end + "T12:00:00Z")))}. Every trade wins 1.5R or loses 1R.</p>
      ${boxes}
      <details class="im-more"><summary>${(c.added || []).length} setups ${c.used ? "joined" : "would join"}, ${(c.dropped || []).length} ${c.used ? "left" : "would leave"}</summary><div class="im-cols"><div><h4>Join</h4>${list(c.added || [])}</div><div><h4>Leave</h4>${list(c.dropped || [])}</div></div></details>
      ${fwd.winners.length || fwd.losers.length ? `<details class="im-more"><summary>Forward trades of the setups that would leave: ${fwd.winners.length} won, ${fwd.losers.length} lost</summary><ul class="im-list">${[...fwd.winners.map((t) => ["won", t]), ...fwd.losers.map((t) => ["lost", t])].map(([k, t]) => `<li>${esc(t.coin)}, ${k}, ${esc(when.format(new Date(t.orderAt)))}, ${esc(t.setup)}</li>`).join("")}</ul></details>` : ""}`;
  }

  // D169: Improve from the losses, one line per setup with forward losses: open it for why each loss stood apart and the best
  // proposals (the usable first), how many were tried
  const KIND_SAY = { condition: "One condition more", swap: "A condition swapped", exits: "Other exits", "other way": "A new setup" };
  function lossesPane(v) {
    if (!v) return `<p class="k">Not run yet. Run the backtest first, so the forward days are in the data, then press Improve from the losses.</p>`;
    const list = v.setups || [], held = v.held || [];
    // D179, the safe improvement rule: only a setup whose last 30 forward trades sit clearly under its backtest is reviewed; one
    // bad week is not a reason, and the others are said here, untouched
    const heldHtml = held.length ? `<details class="im-more"><summary>${held.length} setup${held.length === 1 ? "" : "s"} with forward losses left as they are</summary><ul class="im-list">${held.map((h) => `<li><b>${esc(h.key)}</b> ${esc(h.name || "")}: ${esc(h.why)} (${h.forward} forward trade${h.forward === 1 ? "" : "s"})</li>`).join("")}</ul></details>` : "";
    if (!list.length) return `<p class="k">Read on ${esc(when.format(new Date(v.at)))}: ${held.length ? "no setup drifts clearly under its backtest over its last 30 forward trades. Nothing to review: one bad week is not a reason." : "no setup that runs has a forward loss. Nothing to improve."}</p>${heldHtml}`;
    const fwd = (x) => { if (!x) return "adds trades, takes none away"; const w = x.winnersKept + x.winnersLost.length, l = x.losersGone + x.losersWon + x.losersStill.length; return `${w ? `${x.winnersKept} of ${w} winners stay` : "no winner"}, ${l ? `${x.losersGone + x.losersWon} of ${l} losses go or win` : "no loss"}`; };
    const one = (r) => {
      const a = r.asItStands || {}, props = (r.proposals || []).map((p, i) => ({ ...p, i }));
      props.sort((x, y) => (y.usable - x.usable) || (y.ok - x.ok) || (y.win - x.win));
      const top = props.slice(0, 3), usable = props.filter((p) => p.usable).length;
      const pill = r.note ? `<span class="pill sm warn">Run the backtest first</span>` : usable ? `<span class="pill sm win">${usable} fix${usable === 1 ? "" : "es"} to use</span>` : `<span class="pill sm">No fix holds</span>`;
      const loss = (r.autopsy || []).map((l) => `<li><b>${esc(l.coin)}</b> ${esc(when.format(new Date(l.orderAt)))}: ${l.facts.length ? esc(l.facts.slice(0, 2).map((f) => f.say).join(". ")) : "nothing at its entry stands apart from the setup's winners"}</li>`).join("");
      const rows = top.map((pr) => `<tr><th scope="row">${esc(KIND_SAY[pr.kind] || pr.kind)}<span class="k">${esc(pr.change)}</span></th><td class="num">${pr.n}</td><td class="num">${pct(pr.win)}</td><td>${esc(fwd(pr.forwardRule))}</td><td>${pr.usable ? `<button type="button" class="btn sm primary" data-im-prop="${esc(r.key)}|${pr.i}"${st.running ? " disabled" : ""}>Use it</button>` : `<span class="k">${!pr.ok ? "fails the criteria" : !pr.better ? "not better" : "loses forward trades"}</span>`}</td></tr>`).join("");
      return `<details class="im-setup"><summary><span class="im-key">${esc(r.key)}</span><span class="im-fam">${esc(r.family)}</span><span class="k im-cnt">${r.forward.losses} of ${r.forward.trades} lost</span>${pill}</summary>
        <div class="im-in">
        <p class="k">As it stands: ${a.n} trades, ${pct(a.win)} won on the four years.${r.note ? ` ${esc(r.note)}` : ""}</p>
        ${loss ? `<h4>What stood apart at each loss</h4><ul class="im-list">${loss}</ul>` : ""}
        ${rows ? `<h4>The best proposals</h4><div class="tbl-wrap"><table class="rp-table im-props"><thead><tr><th scope="col">Proposal</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Won</th><th scope="col">Forward</th><th scope="col"><span class="sr">Use</span></th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}
        ${r.note ? "" : `<p class="k">${r.tried} tried${rows ? "" : ", none passes your criteria and the forward rule. The setup stays as it is"}. The more tried, the more one passes by chance.</p>`}
        </div></details>`;
    };
    return `<p class="k">Read on ${esc(when.format(new Date(v.at)))}: ${list.length} setup${list.length === 1 ? "" : "s"} with forward losses, ${v.usable} proposal${v.usable === 1 ? "" : "s"} you can use. Open a setup to see why.</p>
      <div class="im-setups">${list.map(one).join("")}</div>${heldHtml}
      <p class="k">One change by hand: on a forward loss's page, under its verdict. <a class="lab-link" href="/forward">Open the forward test</a></p>`;
  }
  function checkPane(v) {
    if (!v) return `<p class="k">No check yet. Press Check the system above.</p>`;
    const r = v.replay || {}, e = v.entries || {}, b = v.backtest || {};
    const line = (ok, text) => `<li class="${ok ? "ok" : "no"}">${text}</li>`;
    // D173: the days as Live showed them beside the days replayed; the 24 hour replay only in a deep check
    const days = (v.days || []).map((d) => line(!d.missed && !d.extra && !d.moved && !d.late && !d.errors, `${esc(day.format(new Date(d.day + "T12:00:00Z")))}: ${d.same} trade${d.same === 1 ? "" : "s"} as the replay takes them, ${d.missed} missed, ${d.extra} extra, ${d.moved} moved, ${d.late} shown late`)).join("");
    return `<p class="k">Checked on ${esc(when.format(new Date(v.endedAt || v.startedAt)))}${r.span ? `: ${esc(r.span)}` : ""}.</p>
      <p class="${v.ok ? "im-ok" : "im-no"}"><b>${v.ok ? "Passed." : "Failed."}</b>${v.ok ? "" : ` ${esc((v.problems || []).join(". "))}.`}</p>
      <ul class="im-checks">
        ${days}
        ${v.replay ? line(!r.gone, `No row left a check and came back (${r.gone || 0})`) : ""}
        ${v.replay ? line(!r.moved, `No trade changed its entry, stop or target once shown (${r.moved || 0})`) : ""}
        ${v.replay ? line(!r.silent, `Every forming setup that ended said why (${r.silent || 0} without)`) : ""}
        ${line(!e.entryWrong, `Every forward entry is its candle's close (${e.trades || 0} trades, ${e.entryWrong || 0} wrong)`)}
        ${line(!e.exitWrong, `Every forward exit agrees with the 1m candles (${e.exitWrong || 0} wrong)`)}
        ${b.same != null ? line(!b.differ && !b.missing, `The Backtest list holds the forward trades of its days (${b.same} the same, ${b.differ || 0} ended otherwise, ${b.missing || 0} missing, ${b.after || 0} newer than the backtest)`) : ""}
      </ul>`;
  }
  const JOB_SAY = { backtest: "Backtest run", use: "Backtest used", check: "System check", losses: "Improve from the losses", "proposal-use": "Proposal used", "change-test": "Change tested", "change-apply": "Change used" };
  function historyPane(h) {
    if (!h || !h.length) return `<p class="k">Nothing yet. Every run you start is written here.</p>`;
    const res = (x) => {
      if (!x.ok) return `<span class="im-no">Failed: ${esc(x.error || "")}</span>`;
      const r = x.result || {};
      if (x.job === "backtest") return r.usable ? `Usable: ${pct(r.now && r.now.win)} now, ${pct(r.new && r.new.win)} the run` : `Not usable: ${esc((r.why || []).join(". "))}`;
      if (x.job === "use") return `Used: the detector and the Backtest list switched${r.traderChoice ? ", your choice over the forward rule" : ""}`;
      if (x.job === "check") return r.ok ? "Passed" : `<span class="im-no">Failed: ${esc((r.problems || []).join(". "))}</span>`;
      if (x.job === "losses") return `${r.setups || 0} setups read, ${r.usable || 0} proposals you can use, ${r.tried || 0} tried`;
      if (x.job === "proposal-use") return `${esc(r.from || x.key)} became ${esc(r.key)}${r.kind === "other way" ? " (a new setup beside it)" : ""}`;
      if (x.job === "change-test") return `${esc(x.key)}, ${esc(x.change)}: ${r.usable ? "a change can be used" : "no change can be used"}`;
      if (x.job === "change-apply") return `${esc(r.from || x.key)} became ${esc(r.key)}`;
      return "";
    };
    const rows = allHist ? h : h.slice(0, 6);
    return `<table class="rp-table im-hist"><thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col">Result</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${esc(when.format(new Date(x.endedAt || x.startedAt)))}</td><td>${esc(JOB_SAY[x.job] || x.job)}</td><td>${res(x)}</td></tr>`).join("")}</tbody></table>
      ${h.length > rows.length ? `<p><button type="button" class="btn sm plain" data-im-hist>Show all ${h.length}</button></p>` : ""}`;
  }
  const TABS = [["backtest", "Backtest result"], ["losses", "Losses"], ["check", "Check"], ["history", "History"]];
  function paint() {
    const body = $("improveBody"); if (!body || !shown) return;
    if (!st) { body.innerHTML = `<div class="rp-head"><h2>Improve</h2></div><p class="k"${loadErr || error ? ' role="alert"' : ""}>${esc(loadErr || error || "Loading.")}</p>`; return; }
    if (!st.on) { body.innerHTML = `<div class="rp-head"><h2>Improve</h2></div><p class="k">This server does not keep the data, so it cannot run the backtest. Open the Cockpit on the server that does.</p>`; return; }
    if (!tab) tab = st.running && st.running !== "use" ? st.running : "backtest";
    const pane = tab === "losses" ? lossesPane(st.losses) : tab === "check" ? checkPane(st.check) : tab === "history" ? historyPane(st.history) : backtestPane(st.candidate);
    body.innerHTML = `<div class="rp-head"><h2>Improve</h2></div>
      <p class="rp-says">Three buttons, pressed in order. Nothing here runs by itself and none of them uses Claude. The detector and the trades' ends always run.</p>
      ${error || loadErr ? `<p class="im-no" role="alert">${esc(error || `${loadErr} What you see is from the last reading.`)}</p>` : ""}
      <div class="im-grid">${STEPS.map(card).join("")}</div>
      <div class="tabs-row im-tabs"><div class="tabs" role="tablist" aria-label="Results">${TABS.map(([k, t]) => `<button type="button" role="tab" id="imTab-${k}" aria-controls="imPane" aria-selected="${k === tab}" data-im-tab="${k}">${t}${k === "history" && st.history && st.history.length ? ` <span class="count">${st.history.length}</span>` : ""}</button>`).join("")}</div></div>
      <section class="rp-card im-pane" id="imPane" role="tabpanel" aria-labelledby="imTab-${tab}">${pane}</section>`;
  }
  document.addEventListener("click", async (e) => {
    const t = e.target.closest && e.target.closest("[data-im-tab]");
    if (t) { tab = t.dataset.imTab; paint(); return; }
    if (e.target.closest && e.target.closest("[data-im-hist]")) { allHist = true; paint(); return; }
    const pb = e.target.closest && e.target.closest("[data-im-prop]");
    if (pb && !pb.disabled) {
      const [key, i] = pb.dataset.imProp.split("|");
      pb.disabled = true; error = ""; pb.textContent = "Using it, a few minutes";
      try {
        const r = await fetch("/api/improve/proposal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key, index: +i }) });
        const j = await r.json();
        error = r.ok ? "" : said(j, "It could not be used.");
      } catch (err) { error = "The server does not answer."; }
      load(); return;
    }
    const b = e.target.closest && e.target.closest("[data-im-run]"); if (!b || b.disabled) return;
    run(b.dataset.imRun);
  });
  root.ImproveView = { show() { shown = true; paint(); load(); }, hide() { shown = false; clearTimeout(timer); } };
})(window);
