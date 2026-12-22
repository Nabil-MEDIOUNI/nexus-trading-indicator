// The day playground on the Chart page (server/day_playground.py, the trader, 21 Dec 2026): a random day of his 7 markets,
// its replay from 01:00 Berlin with no edge (back and forward past the day: a swing trade), the chart alone on the screen. Every control is in the chart's replay bar (his word: "i don't need a
// sidebar, i expect everything to be here"): Start over goes back to 01:00, then Previous day, Next day, Random day, the
// date shown or hidden, and Leave. No flag (his word, 21 Dec: it is not needed): he says "this one" to Claude, which reads
// where he is. He talks with Claude outside the platform. The page says where he
// is as he plays (/api/playground/where), keeps his own drawings with the day, and shows the skill's drawings
// (tools/playground.py), each once the replay reaches its moment, so nothing after the moment is ever shown.
// It runs only with ?play=1 in a chart address. The focused layout is the lab's bridge (index.html sets html.lab-bridge).
(function (root) {
  "use strict";
  const q = new URLSearchParams(location.search);
  if (q.get("play") !== "1" || !/^\/chart\//.test(location.pathname)) return;
  const $ = (id) => document.getElementById(id);
  const coin = ((/^\/chart\/([A-Za-z0-9]+)\//.exec(location.pathname) || [])[1] || "").toUpperCase();
  const dayMs = parseInt(q.get("d") || "", 36) * 60000, FROM = Number.isFinite(dayMs) ? new Date(dayMs).toISOString().slice(0, 16) + "Z" : "", dayStart = Date.parse(FROM), HOUR = 3600000;
  const say = (s) => (root.NexusText ? NexusText.plainText(s) : s);
  const api = (path) => `/api/playground/${path}?coin=${encodeURIComponent(coin)}&from=${encodeURIComponent(FROM)}`;
  const post = (path, body) => fetch(`/api/playground/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let shown = false, mine = [], skill = [], skillSeen = "", now = null, whereTimer = 0;
  const json = (d) => JSON.stringify(d);
  const own = (list) => list.filter((d) => !String(d.id).startsWith("skill-")).map(({ at, ...d }) => d); // whole, with its pane (the RSI) and the timeframes it shows on
  // His drawings of the day (draw-tools.js, box): a save sends only what changed and the desk merges it, so two pages on one
  // day never write over each other (the stress of 21 Dec 2026), what the desk has not confirmed is kept in the browser and
  // comes back at the next load, and one deleted on another page never comes back
  const box = DrawTools.box(`day:${coin}:${FROM}`, {
    ms: 600, say: (s) => tell(s),
    changed(l) { mine = l; paintDrawings(true); },
    send: (body, leaving) => fetch("/api/playground/drawings", { method: "POST", headers: { "Content-Type": "application/json" }, body: json({ coin, from: FROM, ...body }), keepalive: leaving }).then(async (r) => {
      if (r.status >= 500) return { away: true };
      const j = await r.json(); return r.ok ? j : { why: j.message || j.error || `the desk answered ${r.status}` };
    }),
  });

  // the drawings on the chart: his own, and the skill's whose moment the replay has reached
  const visible = () => mine.concat(skill.filter((d) => now != null && Number.isFinite(d.at) && d.at <= now));
  const copies = () => visible().map((d) => JSON.parse(json(d))); // the chart's own copies
  const taken = new Map(); let sending = 0; // the skill's drawings he took off, for an undo, and the changes of them on their way
  let painted = "", onChart = new Set(); // onChart: what the chart holds. A drawing it has not taken in yet was not deleted by him
  function paintDrawings(force) {
    const tools = typeof ChartView !== "undefined" && ChartView.tools; if (!tools) return;
    const list = visible(), key = list.map((d) => d.id).join(",");
    if (!force && key === painted) return;
    painted = key; if (tools.sync(copies())) onChart = new Set(list.map((d) => d.id)); // never takes the drawing in his hand away
  }
  const memory = {
    load: () => { const l = copies(); onChart = new Set(l.map((d) => d.id)); return l; },
    // a change of his: his drawings kept with the day (never in the coin's saved drawings), the skill's never changed. One of
    // the skill's he keeps as his own or clears leaves the day, and an undo brings it back
    onChange(list) {
      const here = new Set(list.map((d) => d.id)), drop = skill.filter((d) => onChart.has(d.id) && !here.has(d.id)), back = [...taken.values()].filter((d) => here.has(d.id));
      if (drop.length || back.length) {
        for (const d of drop) { taken.set(d.id, d); onChart.delete(d.id); }
        for (const d of back) { taken.delete(d.id); onChart.add(d.id); }
        skill = skill.filter((d) => !taken.has(d.id)).concat(back); sending++;
        post("skill", { coin, from: FROM, put: back, drop: drop.map((d) => d.id) }).then((r) => { if (!r.ok) throw new Error(String(r.status)); }).catch(() => { tell("The desk did not take that. Claude's drawings are as they were."); for (const d of drop) taken.delete(d.id); }).finally(() => { sending--; skillSeen = ""; });
      }
      const l = own(list), ids = new Set(l.map((d) => d.id));
      mine = l.concat(mine.filter((d) => !onChart.has(d.id) && !ids.has(d.id))).map((d) => JSON.parse(json(d)));
      for (const id of ids) onChart.add(id);
      box.set(mine); // before his drawings of the day are read, nothing is written over them
    },
  };
  // the page closes, or another day opens, before a change was sent: it goes now (22 Dec 2026: a drawing made just before was lost)
  root.addEventListener("beforeunload", box.leave); root.addEventListener("pagehide", box.leave); // at pagehide alone a change is lost now and then (draw-tools.js)
  // where he is, said within a second, while the day plays too (the skill reads it: tools/playground.py where). It waited for
  // the replay to rest before: a day played and left was never known
  function onReplay(s) {
    if (!s || !s.on || !Number.isFinite(s.moment)) return;
    now = s.moment; paintDrawings();
    if (whereTimer) return; // the one on its way says the moment of when it goes
    whereTimer = setTimeout(() => { whereTimer = 0; post("where", { coin, from: FROM, moment: now, tf: (ChartView.view || {}).tf }).catch(() => { /* the next step says it */ }); }, 700);
  }
  root.NexusPlay = { coin, from: FROM, memory, onReplay, get now() { return now; }, get loaded() { return box.loaded; }, get skill() { return skill.slice(); }, get mine() { return mine.slice(); } };

  async function readSkill() {
    try {
      if (sending) return;
      const r = await fetch(api("drawings"), { cache: "no-store" }); if (!r.ok || sending) return;
      const j = await r.json(), seen = JSON.stringify(j.skill || []);
      if (!box.loaded) { mine = box.load(j.mine || []); skillSeen = seen; skill = j.skill || []; paintDrawings(true); return; }
      if (seen !== skillSeen) { skillSeen = seen; skill = j.skill || []; paintDrawings(true); }
      box.take(j.mine || []); // another page changed his drawings of this day: taken in when no change of this page is on its way
    } catch (e) { /* the next look tries again */ }
  }

  // ---- the controls, in the replay bar after the clock
  const svg = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
  const ICON = {
    prev: svg('<path d="M10 4l-6 6 6 6M16 4l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    next: svg('<path d="M4 4l6 6-6 6M10 4l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    random: svg('<rect x="3" y="3" width="14" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="7" cy="7" r="1.4" fill="currentColor"/><circle cx="13" cy="13" r="1.4" fill="currentColor"/><circle cx="10" cy="10" r="1.4" fill="currentColor"/>'),
    date: svg('<rect x="3" y="4.5" width="14" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 8.5h14M7 2.5v4M13 2.5v4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'),
    leave: svg('<path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  };
  const btn = (id, label, icon, extra = "") => `<button type="button" id="${id}" aria-label="${label}" data-tip="${label}"${extra}>${icon}</button>`;
  function paintDate() {
    const b = $("playDate"); if (!b) return;
    const label = shown ? "Hide the date" : "Show the date";
    b.setAttribute("aria-label", label); b.setAttribute("data-tip", label); b.setAttribute("aria-pressed", String(shown)); // shown, the replay's clock says the date
  }
  function addControls() {
    const bar = $("cvReplayBar"), time = $("rpTime"); if (!bar || !time || $("playPrev")) return;
    const restart = $("rpRestart");
    if (restart) { restart.setAttribute("aria-label", "Back to 01:00"); restart.setAttribute("data-tip", "Back to 01:00"); }
    time.insertAdjacentHTML("afterend", `<span class="play-sep" aria-hidden="true"></span>` +
      btn("playPrev", "Previous day", ICON.prev, ' data-play-go="prev"') + btn("playNext", "Next day", ICON.next, ' data-play-go="next"') +
      btn("playRandom", "Random day", ICON.random, ' data-play-go="random"') + btn("playDate", "Show the date", ICON.date, ' aria-pressed="false"') + `<button type="button" class="btn" id="playLeave" aria-label="Leave the day, back to Trials" data-tip="Back to Trials and the menu">${ICON.leave}<span class="play-word">Leave</span></button>` +
      `<span class="sr" id="playSaid" role="status" aria-live="polite"></span>`);
    bar.addEventListener("click", (e) => {
      const go = e.target.closest("[data-play-go]"); if (go) { day(go.dataset.playGo); return; }
      if (e.target.closest("#playDate")) { shown = !shown; if (ChartView.setBlindClock) ChartView.setBlindClock(!shown); paintDate(); return; }
      if (e.target.closest("#playLeave")) location.assign("/trials");
    });
    paintDate();
  }
  const tell = (s) => { const el = $("playSaid"); if (el) el.textContent = say(s); if (root.toast) toast(say(s)); };
  async function day(how) {
    document.querySelectorAll("[data-play-go]").forEach((b) => { b.disabled = true; });
    try {
      const r = await fetch(`/api/playground/day?go=${how}&coin=${encodeURIComponent(coin)}&from=${encodeURIComponent(FROM)}`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || j.message || "No day was found.");
      location.assign(j.href);
    } catch (err) {
      tell(err.message);
      document.querySelectorAll("[data-play-go]").forEach((b) => { b.disabled = false; });
    }
  }
  function start() {
    addControls();
    if (typeof ChartView !== "undefined" && ChartView.setBlindClock) ChartView.setBlindClock(true);
    // once the chart is in: the date hidden on its axis, Start over at 01:00, the day's drawings, then a look every 3 s
    let tries = 0;
    const timer = setInterval(() => {
      const c = typeof ChartView !== "undefined" && ChartView.chart;
      if (c && c.replay && c.replay.on) {
        clearInterval(timer);
        if (!shown) ChartView.setBlindClock(true);
        ChartView.setReplayOrigin(dayStart + HOUR);
        onReplay(c.replay.state());
        readSkill(); setInterval(readSkill, 3000);
      } else if (++tries > 120) clearInterval(timer);
    }, 250);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(window);
