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
    for (const id of ["simRoundStep", "simRoundNext"]) { const b = $(id); if (b) b.setAttribute("aria-disabled", String(done || busy)); }
    const n = $("simRoundNextName"); if (n) n.textContent = done ? "The day is over" : `To ${next.name}, ${clock(next.at)}`;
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
      + `<ol class="sim-round-checks" id="simRoundChecks" aria-label="The day's checkpoints"></ol></div>`;
    paintState();
    if (chart) chart.destroy();
    chart = root.NexusChart.create($("simRoundChart"), { blind: true, onStatus });
    chart.load(market(), tf, { until: round.moment });
  }

  // read the round again from the server: after a move that failed, the page may hold an old moment
  async function reread(my) {
    const r = await API().round(game.id, round.id);
    if (my !== token || !r.ok) return;
    round = r.data; paintState();
    if (chart) chart.load(market(), tf, { until: round.moment, keepView: true });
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
      for (const b of t.parentElement.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b === t));
      if (chart) chart.load(market(), tf, { until: round.moment, keepView: true });
      return;
    }
    // the candle on screen closes: the moment goes to its end (from mid candle after a checkpoint, never a whole candle more)
    if (t.id === "simRoundStep") { const ms = TF_MS[tf]; return move(Math.floor(round.moment / ms) * ms + ms); }
    if (t.id === "simRoundNext") return move(nextStop().at);
    if (t.id === "simRoundRetry") { const b = $("simRoundNote"); if (b && b._retry) b._retry(); return; }
    if (t.id === "simRoundAnother") return another();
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
