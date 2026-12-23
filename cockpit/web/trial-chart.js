// A Blind Trial on the Chart page (the Trials page's playground, trials-view.js). It runs only with ?trial=<id> in a chart
// address, and does one of two things:
// - &n=<k>: example k of the trial, the chart cut at its moment so what came next is hidden. The panel asks "Is this the
//   card?" with Yes and No and his why, saved through /api/trials/<id>/answer (tools/trial.js answer). Once saved, the
//   paths show: what past Study cases of the card did from the same moment beside random moments, only of dates before
//   the example's, never with a date. Then the next example opens.
// - &trade=<part>:<k>: one trade of the trial drawn on the chart (its entry, stop and target), study, check or drawn (the
//   proof's five). The panel says what it was.
// The focused layout is the lab's bridge (index.html sets html.lab-bridge before the first paint).
(function (root) {
  "use strict";
  const q = new URLSearchParams(location.search), ID = q.get("trial");
  if (!ID || !/^[a-z0-9-]{1,48}$/.test(ID) || !/^\/chart\//.test(location.pathname)) return;
  const N = Number(q.get("n")) || null, TRADE = /^(study|check|drawn):(\d{1,6})$/.exec(q.get("trade") || "");
  // its drawings stay with this example or trade, on this computer: never in the coin's saved ones. The coin's own were shown
  // here before, so a line he drew later stood on an example that must be blind (22 Dec 2026)
  const DRAWN = `nexusTrial:${ID}:${TRADE ? TRADE[0] : `n${N}`}:drawings`;
  const memory = DrawTools.shelf(
    () => { try { return JSON.parse(localStorage.getItem(DRAWN) || "[]"); } catch (e) { return []; } },
    (l) => { try { localStorage.setItem(DRAWN, JSON.stringify(l)); } catch (e) { /* storage blocked */ } },
  );
  root.NexusTrial = { id: ID, memory };
  const $ = (id) => document.getElementById(id);
  const when = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const KIND = { clear: "Clear case", near: "Near miss", hard: "Hard case" };
  const ic = (id) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const EMPTY = {
    missing: { icon: "book", title: "This trial is not there", text: "Open it again from the Trials page.", action: { href: "/trials", label: "All trials" } },
    example: { icon: "chart", title: "No example of that number", text: "Open the examples from the trial's page.", action: { href: `/trials/${ID}`, label: "The trial" } },
    trade: { icon: "list", title: "No trade of that number", text: "Open the trades from the trial's page.", action: { href: `/trials/${ID}`, label: "The trial" } },
    paths: { icon: "stats", title: "No paths yet", text: "The paths show once the count has run." },
    fewPaths: { icon: "stats", title: "Too few cases before this day", text: "A fan needs 30 cases or more of dates before the example's." },
  };
  // an example is blind (the trader, 23 Dec 2026): the desk gives its day an id and its address, never its market or date
  const exampleHref = (e) => e.href || `/trials/${encodeURIComponent(ID)}`;
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  let trial = null, cur = null, pick = null, fan = null;

  // the fan of paths: the middle half and the 10 to 90 band of each, the card's against random moments, in yardsticks
  // from the moment on. Minutes from the moment on the x axis, never a date
  function fanSvg(p) {
    const lines = [["mine", "The card's cases", "var(--accent, #2962ff)"], ["random", "Random moments", "var(--muted, #8a8f98)"]].filter(([k]) => p[k] && p[k].fan && p[k].fan.length);
    if (!lines.length) return emptyState(EMPTY.fewPaths);
    const W = 280, H = 140, all = lines.flatMap(([k]) => p[k].fan), len = Math.max(...all.map((x) => x.i)) + 1;
    const lo = Math.min(0, ...all.map((x) => x.p10)), hi = Math.max(0, ...all.map((x) => x.p90)), sx = (i) => (i / Math.max(1, len - 1)) * W, sy = (v) => H - ((v - lo) / (hi - lo || 1)) * H;
    const band = (f, a, b) => `${f.map((x) => `${sx(x.i).toFixed(1)},${sy(x[a]).toFixed(1)}`).join(" ")} ${f.slice().reverse().map((x) => `${sx(x.i).toFixed(1)},${sy(x[b]).toFixed(1)}`).join(" ")}`;
    const svg = lines.map(([k, , c]) => { const f = p[k].fan; return `<polygon points="${band(f, "p10", "p90")}" fill="${c}" opacity="0.10"/><polygon points="${band(f, "p25", "p75")}" fill="${c}" opacity="0.18"/><polyline points="${f.map((x) => `${sx(x.i).toFixed(1)},${sy(x.p50).toFixed(1)}`).join(" ")}" fill="none" stroke="${c}" stroke-width="2"/>`; }).join("");
    const legend = lines.map(([k, w, c]) => `<li><span class="tr-key" style="background:${c}"></span>${esc(`${w}: ${p[k].cases} cases on ${p[k].days} days`)}</li>`).join("");
    return `<svg class="tr-fan" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc("The middle path of each, with the middle half and the 10 to 90 band around it")}"><line x1="0" x2="${W}" y1="${sy(0).toFixed(1)}" y2="${sy(0).toFixed(1)}" stroke="currentColor" opacity="0.3"/>${svg}</svg><ul class="tr-legend">${legend}</ul><p class="k">${esc(`Each path runs ${len} minutes from the moment, in ${p.yardstick ? `the ${p.yardstick} known then` : "the range known then"}, up in your trade's direction.`)}</p>`;
  }
  async function paintPaths() {
    const el = $("trialPaths"); if (!el) return;
    try {
      const r = await fetch(`/api/trials/${encodeURIComponent(ID)}/paths?n=${cur.n}`);
      fan = r.ok ? await r.json() : null;
    } catch (e) { fan = null; }
    el.innerHTML = !fan || !fan.ready ? emptyState(EMPTY.paths) : fanSvg(fan);
  }
  const nextOf = () => trial.examples.find((e) => e.n > cur.n && !e.answer) || trial.examples.find((e) => e.n !== cur.n && !e.answer);
  function paintExample(box) {
    const list = trial.examples, done = list.filter((e) => e.answer).length, a = cur.answer, next = nextOf();
    const name = (trial.card && trial.card.name) || ID;
    box.innerHTML = `
      <div class="cv-panel-head"><h3 id="trialTitle" tabindex="-1">${esc(`Is this ${name}?`)}</h3><span class="k">${cur.n} of ${list.length}</span></div>
      <p class="lab-kind"><span class="pill">${esc(KIND[cur.kind] || cur.kind)}</span></p>
      <p class="lab-facts">${esc(cur.t ? `${clock.format(new Date(cur.t))}, Berlin time. The chart stops just before this minute. Its market and its date stay hidden.` : "Its candles are not here yet.")}</p>
      <p class="lab-reading">${esc(trial.readBack || "")}</p>
      <div class="lab-answer" role="group" aria-label="Your answer">${[["yes", "Yes", "i-check"], ["no", "No", "i-x"]].map(([v, w, i]) => `<button type="button" class="btn${pick === v ? " primary" : ""}" data-trial-answer="${v}" aria-pressed="${pick === v}">${ic(i)}${w}</button>`).join("")}</div>
      <label class="lab-why-label" for="trialWhy">Why, in your words</label>
      <textarea id="trialWhy" rows="4" spellcheck="true" maxlength="2000">${esc(a ? cur.why || "" : "")}</textarea>
      <div class="lab-bar"><button type="button" class="btn primary" id="trialSave" ${pick && !a ? "" : "disabled"}>${ic("i-check")}Save my answer</button>${a && next ? `<a class="btn" id="trialNext" href="${esc(exampleHref(next))}">${ic("i-play")}Open the next</a>` : ""}<a class="btn" href="/trials/${esc(ID)}">${ic("i-back")}The trial</a></div>
      <p class="lab-said" id="trialSaid" role="status">${esc(a ? `Saved: ${a === "yes" ? "yes" : "no"}.${next ? "" : " Every example is answered."}` : "")}</p>
      ${a ? `<h3 class="lab-list-title">What came next, from the same moment</h3><div id="trialPaths" aria-busy="true"></div>` : ""}
      <h3 class="lab-list-title">The examples, ${done} of ${list.length} answered</h3>
      <ol class="lab-list">${list.map((e) => `<li${e.n === cur.n ? ' aria-current="true"' : ""}><a href="${esc(exampleHref(e))}">${esc(`${e.n}. ${KIND[e.kind] || e.kind}`)}</a><span class="k">${e.answer ? esc(e.answer) : "not yet"}</span></li>`).join("")}</ol>`;
    if (a) paintPaths();
  }
  function tradeOf() {
    const [, part, k] = TRADE;
    if (part === "drawn") { const d = trial.accounts && trial.accounts.proof && trial.accounts.proof.drawn[+k]; return d ? { ...d, side: d.side === 1 ? "long" : "short", filled: d.orderAt, exit: d.R > 0 ? "target" : "stop" } : null; }
    return ((trial.trades || {})[part] || [])[+k] || null;
  }
  function paintTrade(box) {
    const t = cur, R = t.R != null ? `${t.R > 0 ? "+" : ""}${t.R.toFixed(2)}R` : "still open";
    const part = TRADE[1] === "check" ? "Check weeks" : TRADE[1] === "drawn" ? "drawn for the proof of your rules" : "Study weeks";
    box.innerHTML = `
      <div class="cv-panel-head"><h3 id="trialTitle" tabindex="-1">${esc(`${t.coin} ${t.side === "long" ? "long" : "short"}, ${R}`)}</h3></div>
      <p class="lab-facts">${esc(`A trade of ${(trial.card && trial.card.name) || ID}, ${part}.`)}</p>
      <dl class="dash-kv tr-trade-kv"><div><dt>Entered</dt><dd>${esc(when.format(new Date(t.filled)))}</dd></div><div><dt>Entry</dt><dd>${esc(String(t.entry))}</dd></div><div><dt>Stop</dt><dd>${esc(String(t.stop))}</dd></div><div><dt>Target</dt><dd>${esc(String(t.target))}</dd></div><div><dt>Ended</dt><dd>${esc(t.exit === "target" ? "at the target" : t.exit === "stop" ? "at the stop" : "still open")}${t.at ? esc(`, ${when.format(new Date(t.at))}`) : ""}</dd></div></dl>
      <div class="lab-bar"><a class="btn" href="/trials/${esc(ID)}">${ic("i-back")}The trial</a></div>`;
    // the position drawn once the candles are in, as the Backtest page draws a trade
    const draw = () => { const c = typeof ChartView !== "undefined" && ChartView.chart; if (!c || !c.setTrade) return false; c.setTrade({ time: t.filled, dir: t.side, entry: t.entry, stop: t.stop, target: t.target }); return true; };
    let tries = 0; const timer = setInterval(() => { if (draw() || ++tries > 40) clearInterval(timer); }, 250);
  }
  async function save() {
    const why = $("trialWhy").value, btn = $("trialSave");
    btn.disabled = true;
    try {
      const r = await fetch(`/api/trials/${encodeURIComponent(ID)}/answer`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ n: cur.n, answer: pick, why }) });
      const body = await r.json();
      if (!r.ok) throw new Error(body.message || body.error || "The answer was not saved.");
      cur.answer = pick; cur.why = why;
      paintExample($("cvPanelTrial"));
    } catch (err) {
      btn.disabled = false;
      $("trialSaid").textContent = plainText(err.message || "The answer was not saved. Try again.");
    }
  }
  async function start() {
    const side = $("cvSide"); if (!side) return;
    const box = document.createElement("div");
    box.className = "cv-panel lab-panel trial-panel"; box.id = "cvPanelTrial"; box.setAttribute("role", "region"); box.setAttribute("aria-labelledby", "trialTitle");
    side.appendChild(box);
    try { const r = await fetch(`/api/trials/${encodeURIComponent(ID)}`); trial = r.ok ? await r.json() : null; } catch (e) { trial = null; }
    if (!trial) box.innerHTML = emptyState(EMPTY.missing);
    else if (TRADE) { cur = tradeOf(); if (cur) paintTrade(box); else box.innerHTML = emptyState(EMPTY.trade); }
    else { cur = trial.examples.find((e) => e.n === N) || null; if (cur) { pick = cur.answer || null; paintExample(box); } else box.innerHTML = emptyState(EMPTY.example); }
    box.addEventListener("click", (e) => {
      // an example opens as a page of its own: the chart and the panel are the example's (as the lab's panel does)
      const link = e.target.closest(".lab-list a[href], #trialNext");
      if (link && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); location.assign(link.href); return; }
      const b = e.target.closest("[data-trial-answer]");
      if (b && !cur.answer) { pick = b.dataset.trialAnswer; box.querySelectorAll("[data-trial-answer]").forEach((x) => { x.setAttribute("aria-pressed", String(x === b)); x.classList.toggle("primary", x === b); }); $("trialSave").disabled = false; return; }
      if (e.target.closest("#trialSave")) save();
    });
    if (root.ChartDesk) ChartDesk.showPanel("trial");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(window);
