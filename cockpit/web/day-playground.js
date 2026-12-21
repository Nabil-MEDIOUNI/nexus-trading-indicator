// The day playground on the Chart page (server/day_playground.py, the trader, 21 Dec 2026): a random day of his 7 markets,
// 00:00 to 23:59 Berlin, on a near full screen chart. He plays it forward and back as he wishes (the replay's own buttons and
// Shift+arrows), Reset takes him back to 01:00, Previous and Next go to the same market's neighbouring days, Random day deals
// another. The date stays hidden until he asks for it, so memory of the day never steers his eye. When he sees a pattern he
// knows, he marks the moment with a note: the start of an idea, never a trade.
// It runs only with ?play=1 in a chart address. The focused layout is the lab's bridge (index.html sets html.lab-bridge).
(function (root) {
  "use strict";
  const q = new URLSearchParams(location.search);
  if (q.get("play") !== "1" || !/^\/chart\//.test(location.pathname)) return;
  const $ = (id) => document.getElementById(id);
  const coin = (/^\/chart\/([A-Za-z0-9]+)\//.exec(location.pathname) || [])[1] || "";
  const FROM = q.get("from") || "", dayStart = Date.parse(FROM), HOUR = 3600000;
  root.NexusPlay = { coin, from: FROM };
  const ic = (id) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "long" });
  const fullDate = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const say = (s) => (root.NexusText ? NexusText.plainText(s) : s);
  const EMPTY = { marks: "No mark on this day yet" };
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
  let shown = false, marks = [];

  const moment = () => { const c = typeof ChartView !== "undefined" && ChartView.chart; const s = c && c.replay && c.replay.on ? c.replay.state() : null; return s && Number.isFinite(s.moment) ? s.moment : null; };
  const resetHref = () => { const u = new URL(location.href); u.searchParams.set("at", iso(dayStart + HOUR)); return u.pathname + u.search.replace(/%3A/g, ":"); };

  function paint(box) {
    const when = Number.isFinite(dayStart) ? (shown ? fullDate.format(new Date(dayStart)).replace(",", "") : `a ${weekday.format(new Date(dayStart))}`) : "";
    box.innerHTML = `
      <div class="cv-panel-head"><h3 id="playTitle" tabindex="-1">${esc(say(`${coin}, ${when}`))}</h3></div>
      <p class="lab-facts">${esc(say(`${shown ? "" : "The date is hidden. "}The day runs from 00:00 to 23:59 Berlin. Step with Shift+Left and Shift+Right, or play it.`))}</p>
      <div class="lab-bar play-bar">
        <a class="btn" id="playReset" href="${esc(resetHref())}">${ic("i-reset")}Reset to 01:00</a>
        <button type="button" class="btn" data-play-go="prev">${ic("i-back")}Previous day</button>
        <button type="button" class="btn" data-play-go="next">${ic("i-play")}Next day</button>
        <button type="button" class="btn" data-play-go="random">${ic("i-zap")}Random day</button>
        ${shown ? "" : `<button type="button" class="btn" id="playShow">${ic("i-clock")}Show the date</button>`}
        <a class="btn" id="playLeave" href="/trials">${ic("i-x")}Leave</a>
      </div>
      <label class="lab-why-label" for="playNote">What you see, in your words</label>
      <textarea id="playNote" rows="4" spellcheck="true" maxlength="2000"></textarea>
      <div class="lab-bar"><button type="button" class="btn primary" id="playMark">${ic("i-check")}Mark this moment</button></div>
      <p class="lab-said" id="playSaid" role="status" aria-live="polite"></p>
      <h3 class="lab-list-title">Your marks of this day</h3>
      ${marks.length ? `<ol class="lab-list" id="playMarks">${marks.map((m) => `<li><span class="mono">${esc(clock.format(new Date(m.moment)))}</span><span class="k">${esc(say(m.note || "No note"))}</span></li>`).join("")}</ol>` : emptyLine(EMPTY.marks)}`;
  }
  async function go(how, box) {
    const said = $("playSaid"); said.textContent = "Finding the day";
    box.querySelectorAll("[data-play-go]").forEach((b) => { b.disabled = true; });
    try {
      const r = await fetch(`/api/playground/day?go=${how}&coin=${encodeURIComponent(coin)}&from=${encodeURIComponent(FROM)}`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.message || j.error || "No day was found.");
      location.assign(j.href);
    } catch (err) {
      said.textContent = say(err.message);
      box.querySelectorAll("[data-play-go]").forEach((b) => { b.disabled = false; });
    }
  }
  async function mark(box) {
    const t = moment(), note = $("playNote").value.trim(), said = $("playSaid");
    if (t == null) { said.textContent = "Start the replay first: the mark is the moment on the chart."; return; }
    $("playMark").disabled = true;
    try {
      const r = await fetch("/api/playground/marks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ coin, from: FROM, moment: t, tf: (ChartView.view || {}).tf, note }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.message || j.error || "The mark was not saved.");
      marks.push(j.mark); paint(box); $("playSaid").textContent = say(`Marked at ${clock.format(new Date(t))}.`);
    } catch (err) { $("playMark").disabled = false; said.textContent = say(err.message); }
  }
  async function start() {
    const side = $("cvSide"); if (!side) return;
    const box = document.createElement("div");
    box.className = "cv-panel lab-panel play-panel"; box.id = "cvPanelPlay"; box.setAttribute("role", "region"); box.setAttribute("aria-labelledby", "playTitle");
    side.appendChild(box);
    try { const r = await fetch(`/api/playground/marks?coin=${encodeURIComponent(coin)}&from=${encodeURIComponent(FROM)}`, { cache: "no-store" }); marks = r.ok ? (await r.json()).marks || [] : []; } catch (e) { marks = []; }
    paint(box);
    box.addEventListener("click", (e) => {
      const b = e.target.closest("[data-play-go]"); if (b) { go(b.dataset.playGo, box); return; }
      if (e.target.closest("#playShow")) { shown = true; if (ChartView.setBlindClock) ChartView.setBlindClock(false); paint(box); $("playTitle").focus(); return; }
      if (e.target.closest("#playMark")) mark(box);
      const reset = e.target.closest("#playReset, #playLeave"); // a page of its own: the layout is read again
      if (reset && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); location.assign(reset.getAttribute("href")); }
    });
    // the date hidden on the chart too: its axis and its replay clock by weekday and time only, once the chart is there
    let tries = 0; const timer = setInterval(() => { if (shown) { clearInterval(timer); return; } if (typeof ChartView !== "undefined" && ChartView.chart) { ChartView.setBlindClock(true); clearInterval(timer); } else if (++tries > 80) clearInterval(timer); }, 250);
    if (typeof ChartView !== "undefined" && ChartView.setBlindClock) ChartView.setBlindClock(true);
    if (root.ChartDesk) ChartDesk.showPanel("play");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(window);
