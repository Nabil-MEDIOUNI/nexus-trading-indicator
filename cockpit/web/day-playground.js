// The day playground on the Chart page (server/day_playground.py, the trader, 21 Dec 2026): a random day of his 7 markets,
// its replay from 01:00 Berlin with no edge (back and forward past the day: a swing trade), the chart alone on the screen. Every control is in the chart's replay bar (his word: "i don't need a
// sidebar, i expect everything to be here"): Start over goes back to 01:00, then Previous day, Next day, Random day,
// and Leave. The day is blind for him and for Claude (23 Dec 2026): its address holds an id and shown times, the desk sends its
// candles in shown times and prices (server/blind_days.py), and nothing on the page can say its market or its date. No flag (his word, 21 Dec: it is not needed): he says "this one" to Claude, which reads
// where he is. He talks with Claude outside the platform. The page says where he
// is as he plays (/api/playground/where), keeps his own drawings with the day, and shows the skill's drawings
// (tools/playground.py), each once the replay reaches its moment, so nothing after the moment is ever shown.
// It runs only with ?play=1 in a chart address. The focused layout is the lab's bridge (index.html sets html.lab-bridge).
(function (root) {
  "use strict";
  const q = new URLSearchParams(location.search);
  if (q.get("play") !== "1" || !/^\/chart\//.test(location.pathname)) return;
  const $ = (id) => document.getElementById(id);
  const dayMs = parseInt(q.get("d") || "", 36) * 60000, ID = q.get("b") || "", HOUR = 3600000;
  const say = (s) => (root.NexusText ? NexusText.plainText(s) : s);
  const api = (path) => `/api/playground/${path}?id=${encodeURIComponent(ID)}`;
  const post = (path, body) => fetch(`/api/playground/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  let mine = [], skill = [], skillSeen = "", now = null, whereTimer = 0;
  let moving = false, want = null, reading = false; // the page on its way to what Claude showed last
  const json = (d) => JSON.stringify(d);
  const own = (list) => list.filter((d) => !String(d.id).startsWith("skill-")).map(({ at, ...d }) => d); // whole, with its pane (the RSI) and the timeframes it shows on
  // His drawings of the day (draw-tools.js, box): a save sends only what changed and the desk merges it, so two pages on one
  // day never write over each other (the stress of 21 Dec 2026), what the desk has not confirmed is kept in the browser and
  // comes back at the next load, and one deleted on another page never comes back
  const box = DrawTools.box(`day:${ID}`, {
    ms: 600, say: (s) => tell(s),
    changed(l) { mine = l; paintDrawings(true); },
    send: (body, leaving) => fetch("/api/playground/drawings", { method: "POST", headers: { "Content-Type": "application/json" }, body: json({ id: ID, ...body }), keepalive: leaving }).then(async (r) => {
      if (r.status >= 500) return { away: true };
      const j = await r.json(); return r.ok ? j : { why: j.message || j.error || `the desk answered ${r.status}` };
    }),
  });

  // the drawings on the chart: his own, and the skill's whose moment the replay has reached
  const visible = () => mine.concat(skill.filter((d) => now != null && Number.isFinite(d.at) && d.at <= now));
  const copies = () => visible().map((d) => JSON.parse(json(d))); // the chart's own copies
  const taken = new Map(); let sending = 0; // the skill's drawings he took off, for an undo, and the changes of them on their way
  // how each of Claude's drawings lies on the chart, so one he moves or restyles is known and kept (23 Dec 2026: it was lost)
  const laid = new Map(), isSkill = (d) => String(d.id).startsWith("skill-"), look = (d) => json([d.points, d.style, d.template || null, !!d.locked, !!d.hidden]);
  let painted = "", onChart = new Set(); // onChart: what the chart holds. A drawing it has not taken in yet was not deleted by him
  function paintDrawings(force, show = moving) {
    const tools = typeof ChartView !== "undefined" && ChartView.tools; if (!tools) return;
    const list = visible(), key = list.map((d) => d.id).join(",");
    if (!force && key === painted) return;
    painted = key; // never takes the drawing in his hand away
    if (tools.sync(copies(), show)) { onChart = new Set(list.map((d) => d.id)); laid.clear(); for (const d of tools.list) if (isSkill(d)) laid.set(d.id, look(d)); }
  }
  const memory = {
    load: () => { const l = copies(); onChart = new Set(l.map((d) => d.id)); return l; },
    // a change of his: his drawings kept with the day (never in the coin's saved drawings). One of the skill's he moves or
    // restyles is kept as he left it, one he makes his own or clears leaves the day, and an undo brings it back
    onChange(list) {
      const here = new Set(list.map((d) => d.id)), drop = skill.filter((d) => onChart.has(d.id) && !here.has(d.id)), back = [...taken.values()].filter((d) => here.has(d.id));
      const edit = list.filter((d) => isSkill(d) && laid.has(d.id) && laid.get(d.id) !== look(d)).map((d) => JSON.parse(json(d)));
      if (drop.length || back.length || edit.length) {
        for (const d of edit) { laid.set(d.id, look(d)); skill = skill.map((s) => (s.id === d.id ? { ...s, ...d } : s)); }
        for (const d of drop) { taken.set(d.id, d); onChart.delete(d.id); }
        for (const d of back) { taken.delete(d.id); onChart.add(d.id); }
        skill = skill.filter((d) => !taken.has(d.id)).concat(back); sending++;
        post("skill", { id: ID, put: back, drop: drop.map((d) => d.id), edit }).then((r) => { if (!r.ok) throw new Error(String(r.status)); }).catch(() => { tell("The desk did not take that. Claude's drawings are as they were."); for (const d of drop) taken.delete(d.id); }).finally(() => { sending--; skillSeen = ""; });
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
  let going = false; // on the way to a moment Claude named. A drawing that only comes in is no way: his own moment is still told to the desk
  function onReplay(s) {
    if (!s || !s.on || !Number.isFinite(s.moment)) return;
    if (!going && s.moment !== now) unsay();
    now = s.moment; paintDrawings();
    // every day ends 26 weeks after its start (server/blind_days.py RIGHT): the replay stops there, not at the present
    const rp = ChartView.chart && ChartView.chart.replay, end = dayMs + 26 * 7 * 86400000; if (rp && rp.limit !== end) rp.setLimit(end);
    if (whereTimer || going) return; // the one on its way says the moment of when it goes. On the way to Claude's moment the desk knows it already
    whereTimer = setTimeout(() => { whereTimer = 0; if (!going) post("where", { id: ID, moment: now, tf: (ChartView.view || {}).tf }).catch(() => { /* the next step says it */ }); }, 700);
  }
  root.NexusPlay = { id: ID, start: dayMs, memory, onReplay, get now() { return now; }, get loaded() { return box.loaded; }, get skill() { return skill.slice(); }, get mine() { return mine.slice(); }, get still() { return !moving && !want && !reading; } };

  // Claude moves the chart by a command (tools/playground.py go, fit), or a script does: the page goes to that day, timeframe and
  // moment, and shows the stretch asked. One asked before this page opened is not followed: he went where he is himself.
  // It is watched like a lesson on video (the trader, 24 Dec 2026: "the chart is lashing anf lagging ... the audience need to understand
  // what's going on"): the replay plays there, the view moves once, a timeframe fades over, the drawings come one by one, and one
  // line says what happens. Always the newest state is gone to, one after the other, so a fast row of commands never piles up
  let followed = Date.now();
  // a day this page went to for Claude still gets the stretch asked, once its chart is in (23 Dec 2026: the candles lay at the left)
  const GO = "nexusPlayGo"; try { const was = sessionStorage.getItem(GO); if (was) { sessionStorage.removeItem(GO); const [id, at] = was.split(" "); if (id === ID) followed = Number(at) - 1; } } catch (e) { /* no storage: the page's own view */ }
  const opened = followed; // what was said before is over
  const calm = root.matchMedia("(prefers-reduced-motion: reduce)"), pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  let hand = 0; // when he last touched the page: from then on it is his, and nothing of Claude's moves his view
  for (const type of ["pointerdown", "wheel", "keydown"]) document.addEventListener(type, (e) => { if (e.isTrusted) hand = performance.now(); }, { capture: true, passive: true });
  const BACK = 400, MS = { "1m": 6e4, "5m": 3e5, "15m": 9e5, "1h": 36e5, "4h": 144e5, "1d": 864e5, "1w": 6048e5, "1M": 2592e6 }; // candles back it may go without opening again
  const SOON = 3000; // candles: further on than that the page goes there at once
  // the time a play takes: a candle about 0.3 seconds, a day of 15m about 7, days of a trade 10 at the most
  const timeOf = (n) => (n <= 12 ? Math.max(1, n) * 300 : Math.min(10000, 3600 + (n - 12) * 40));

  // the one line of what happens and why, under the candles
  let words = null, wordsTimer = 0;
  function unsay() { clearTimeout(wordsTimer); if (words) words.classList.remove("on"); }
  // where a line would stand, before it is said: the light keeps what it points at clear of it
  function placeOf(text) {
    if (!text) return null;
    const e = document.createElement("div"); e.className = "play-say"; e.style.visibility = "hidden"; e.textContent = say(text); $("cvChart").appendChild(e);
    const r = e.getBoundingClientRect(); e.remove(); return r;
  }
  function room() {
    // the chart keeps two lines of words free under its candles from now on: their foot and their height, measured (26 Dec 2026: the second line lay on the lowest candles)
    // from the box's foot up, less what the chart has under its candles: a window that just grew has a chart of the old height for a moment, and
    // the room came out 55 px short and stayed so (26 Dec 2026, liquidity chart 48)
    if (ChartView.chart) ChartView.chart.clearFoot($("cvChart").getBoundingClientRect().bottom - placeOf("A\nA").top - ChartView.chart.underPane());
  }
  function sayIt(text) {
    if (!text) { unsay(); return; }
    if (!words) { words = document.createElement("div"); words.className = "play-say"; words.setAttribute("role", "status"); $("cvChart").appendChild(words); }
    room();
    if (words.classList.contains("on") && words.textContent === say(text)) return;
    const was = words.classList.contains("on"); words.classList.remove("on"); clearTimeout(wordsTimer);
    wordsTimer = setTimeout(() => { words.textContent = say(text); words.classList.add("on"); }, was && !calm.matches ? 180 : 20);
  }

  // the view asked: the last candles fill it, the newest at about 70 percent of the width, so the Nexus table hides none
  // (23 Dec 2026: a price scale he had moved kept the zones out of sight). A map: Claude's zones and paths near price stand in the view
  // too, the nearest first, as long as the candles keep about half of its height. A far zone waits out of sight until price comes nearer
  // (the trader, 23 Dec 2026, of candles pressed flat by a zone 25 percent away: "how aweful the chart would look like"). A double
  // click on the price scale fits the candles again
  function viewOf(c, go, list) {
    const v = c.lastView(go.fit, 0.4), end = c.bars.at(-1); if (!v || !go.zones) return { ...v, auto: true };
    const first = Math.max(end.time - go.fit, c.bars[Math.max(0, Math.ceil(v.from))].time); let lo = Infinity, hi = -Infinity; for (const b of c.bars) if (b.time >= first) { lo = Math.min(lo, b.low); hi = Math.max(hi, b.high); }
    const most = (hi - lo) * 1.7, tf = go.tf, held = (d) => (d.vis || {})[tf] !== false && ((d.zone || d.way) && !(d.at > go.moment) || (["long", "short"].includes(d.tool) && d.at <= go.moment && d.at > go.moment - go.fit));
    const grown = (d) => { const p = d.points.slice(0, 3).map((q) => q.p); return [Math.min(lo, ...p), Math.max(hi, ...p)]; };
    let left = list.filter(held);
    while (left.length) {
      left.sort((a, b) => { const [x, y] = grown(a), [u, w] = grown(b); return (y - x) - (w - u); });
      const [a, b] = grown(left.shift()); if (b - a > most) break; lo = a; hi = b;
    }
    const tall = hi - lo; return tall > 0 ? { ...v, lo: lo - tall * 0.09, hi: hi + tall * 0.05 } : { ...v, auto: true }; // the words stand under the candles
  }

  async function follow(go, list) {
    followed = go.at;
    // far back on the same day too: the chart holds the candles before where it stands, so it opens again there with its whole history (the
    // critic, 26 Dec 2026: 20 days back on 5m the chart stood on candles of after the moment). Once for each ask
    const was = typeof ChartView !== "undefined" && ChartView.chart ? ChartView.chart.moment() : 0, far = go.at !== opened + 1 && was - go.moment > BACK * MS[go.tf || ChartView.view.tf];
    if (go.id !== ID || far) { try { sessionStorage.setItem(GO, `${go.id} ${go.at}`); } catch (e) { /* the page's own view */ } box.leave(); location.assign(go.href.replace("/5m?", `/${go.tf || "5m"}?`).replace(/&t=-?\d+/, `&t=${Math.round((go.moment - parseInt((/[?&]d=([0-9a-z]+)/.exec(go.href) || [])[1] || "", 36) * 60000) / 60000)}`)); return; }
    if (ChartView.chart.light) ChartView.chart.light.off(); // the light goes out before the chart moves on
    const c = ChartView.chart, t0 = performance.now(), his = () => hand > t0, quick = calm.matches || document.hidden;
    const tf = go.tf && ChartView.view.tf !== go.tf && $("cvTfs").querySelector(`[data-tf="${go.tf}"]`), here = `${ChartView.view.coin}|${go.tf || ChartView.view.tf}`;
    if (c.replay.state().playing) c.replay.pause();
    const step = tf ? 0 : c.tfMs(), n = step ? (go.moment - c.moment()) / step : 0, plays = (k) => k > 0 && k <= SOON && !quick;
    let lift = null;
    if (!tf && plays(n) && c.light && c.light.back) await c.light.back; // the play begins in the view of before the light
    if (tf) {
      // the button first: he sees which timeframe comes, as a teacher's hand goes there
      if (!quick) { tf.classList.add("pointed"); setTimeout(() => tf.classList.remove("pointed"), 1400); await pause(420); }
      lift = c.curtain(); tf.click();
      const waits = () => c.state.ready !== here && c.state.failed !== here; // "Did not load.": the words go on at once (the critic, 26 Dec 2026: they came after 82 seconds)
      for (let i = 0; i < 160 && waits(); i++) await pause(50);
      // the candles are late: the chart says so itself. The view asked waits for them, until he or a newer ask takes over (26 Dec 2026: it was
      // dropped after 8 seconds, and the chart of 190 candles stayed as narrow as the close look before it)
      if (c.state.ready !== here) { lift(); lift = null; for (let i = 0; i < 1200 && waits() && !his() && !(want && want.go && want.go.at > go.at); i++) await pause(50); }
      if (c.state.ready !== here) return;
    }
    const ahead = (go.moment - c.moment()) / c.tfMs();
    if (go.moment !== c.moment() && !plays(tf ? ahead : n)) {
      if (!lift && !quick) lift = c.curtain();
      await c.replay.startAt(go.moment, go.fit ? undefined : c.replayView() || undefined);
    }
    if (lift) { if (go.fit) await c.camera.to(viewOf(c, { ...go, zones: go.zones && go.moment === c.moment() }, list), 0); lift(); }
    if (go.moment > c.moment()) {
      const there = await c.replay.glideTo(go.moment, timeOf(ahead));
      if (!there && !his()) await c.replay.startAt(go.moment, c.replayView() || undefined);
    }
    if (go.fit && !his()) await c.camera.to(viewOf(c, go, list), quick ? 0 : 450);
  }

  // what the desk holds now, shown: the way there first, then the drawings with their words, then the desk hears that it stands
  // a page opened again at the moment and timeframe Claude showed keeps that view, wide, its ways in it (24 Dec 2026: a reload cut A and B off)
  let fresh = true;
  async function sameView(go, list) {
    const c = typeof ChartView !== "undefined" && ChartView.chart; if (!c || !go || go.id !== ID || !go.fit || go.at > followed || go.tf !== ChartView.view.tf) return;
    for (let i = 0; i < 160 && (c.state.full !== `${ChartView.view.coin}|${go.tf}` || !c.replay.on || c.moment() !== c.bars.at(-1).time + c.tfMs() || !ChartView.settled); i++) await pause(50); // its replay stands and its history is in: before that the slots still move, and the page's own start puts its own view back (24 Dec 2026)
    if (hand === 0 && c.moment() === go.moment) await c.camera.to(viewOf(c, go, list), 0);
  }
  // the flashlight (chart-light.js) and its words come together. {1.price} in the words is what the chart says of the first thing lit, so
  // the words never say another number than the light stands on. The desk hears what was lit, and what this chart does not show
  let lighted = 0, lit = null;
  async function shine(step) {
    const light = ChartView.chart && ChartView.chart.light; if (!light) return null;
    for (let i = 0; i < 100 && ChartView.chart.state.full !== `${ChartView.view.coin}|${ChartView.view.tf}`; i++) await pause(50); // Nexus has drawn all it draws here
    const on = step.on || []; await light.ready(on); const got = on.map((g) => light.find(g)), word = (v) => (typeof v === "number" ? v.toFixed(2) : v == null ? "?" : String(v));
    if (got.some((g) => g.missing)) { light.off(); unsay(); return on.map((g, i) => (got[i].missing ? { on: g.on, missing: got[i].missing } : { on: g.on, name: got[i].name })); } // one thing is not on this chart: no words of it either
    const line = step.say == null ? null : String(step.say).replace(/\{(\d)\.(\w+)\}/g, (all, n, k) => word(got[n - 1] && got[n - 1].facts && got[n - 1].facts[k]));
    if (!on.length) { if (line != null) sayIt(line); light.off(); return []; }
    // the words wait until the chart has moved and the light sets off, the ones of before stay with their own light until then (26 Dec 2026:
    // they spoke of the next thing two seconds before it was lit)
    if (line) room();
    const told = await light.show({ ...step, clear: placeOf(line), sets: () => { if (line != null) sayIt(line); } }); if (told.some((g) => g.missing)) { light.off(); unsay(); } return told;
  }
  async function run() {
    if (moving) return;
    moving = true;
    try {
      while (want) {
        const j = want; want = null; const list = j.skill || [], seen = json(list);
        try {
          if (j.say && j.say.id === ID && !j.say.text) unsay(); // before the way there: the last chart's words stood under the next one while it came (25 Dec 2026)
          // the desk's empty words can be written over before this page looks (25 Dec 2026, chart 69 of the levels): words of before go too on the way to another chart, another timeframe or a view of its own, but the ones it says now
          if (j.go && j.go.id === ID && j.go.at > followed && typeof ChartView !== "undefined" && (j.go.tf !== ChartView.view.tf || j.go.fit) && !(j.say && j.say.id === ID && words && words.textContent === say(j.say.text))) unsay();
          if (j.go && j.go.at > followed && typeof ChartView !== "undefined" && ChartView.chart) { going = true; try { await follow(j.go, list); } finally { going = false; } }
          if (fresh) { fresh = false; await sameView(j.go, list); }
          if (!sending && seen !== skillSeen) { skillSeen = seen; skill = list; paintDrawings(true, true); }
          const lights = j.light && j.light.id === ID && j.light.at > opened ? j.light : null;
          if (j.say && j.say.id === ID && j.say.at > opened && !(lights && lights.at >= j.say.at)) sayIt(j.say.text);
          const tools = ChartView.tools; for (let i = 0; i < 80 && tools && tools.showing && !document.hidden; i++) await pause(50);
          if (lights && lights.at !== lighted) { lighted = lights.at; lit = await shine(lights); }
        } catch (e) { /* the next look goes on from what the chart shows */ }
        post("seen", { id: ID, at: j.stamp || 0, ...(lit ? { lit, light: lighted } : {}) }).catch(() => { /* the next one says it */ });
      }
    } finally {
      moving = false;
      const c = typeof ChartView !== "undefined" && ChartView.chart; if (c && c.replay.on) { const s = c.replay.state(); if (s.moment !== now) onReplay(s); else if (hand > 0) onReplay(s); }
    }
  }
  let last = "", stamped = 0, busyUntil = 0;
  async function readSkill() {
    if (sending || reading) return;
    reading = true;
    try {
      const r = await fetch(api("drawings") + (document.hidden ? "" : "&see=1"), { cache: "no-store" }); if (!r.ok || sending) return;
      const j = await r.json(), key = json([j.skill, j.go, j.say, j.light]);
      if (!box.loaded) { mine = box.load(j.mine || []); skillSeen = json(j.skill || []); skill = j.skill || []; paintDrawings(true, false); }
      else box.take(j.mine || []); // another page changed his drawings of this day: taken in when no change of this page is on its way
      if (key !== last || skillSeen === "") { last = key; stamped = j.stamp || 0; busyUntil = Date.now() + 60000; want = j; run(); }
      // drawn and taken away again between two looks: nothing to show, and the desk waited half a minute to hear so (26 Dec 2026)
      else if ((j.stamp || 0) !== stamped && !moving) { stamped = j.stamp || 0; post("seen", { id: ID, at: stamped }).catch(() => { stamped = 0; }); }
    } catch (e) { /* the next look tries again */ } finally { reading = false; }
  }
  // a look every second, three a second for a minute after Claude showed something
  function poll() { readSkill().finally(() => setTimeout(poll, Date.now() < busyUntil && !document.hidden ? 300 : 1000)); }

  // ---- the controls, in the replay bar after the clock
  const svg = (d) => `<svg viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
  const ICON = {
    prev: svg('<path d="M10 4l-6 6 6 6M16 4l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    next: svg('<path d="M4 4l6 6-6 6M10 4l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    random: svg('<rect x="3" y="3" width="14" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="7" cy="7" r="1.4" fill="currentColor"/><circle cx="13" cy="13" r="1.4" fill="currentColor"/><circle cx="10" cy="10" r="1.4" fill="currentColor"/>'),
    leave: svg('<path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'),
  };
  const btn = (id, label, icon, extra = "") => `<button type="button" id="${id}" aria-label="${label}" data-tip="${label}"${extra}>${icon}</button>`;
  function addControls() {
    const bar = $("cvReplayBar"), time = $("rpTime"); if (!bar || !time || $("playPrev")) return;
    const restart = $("rpRestart");
    if (restart) { restart.setAttribute("aria-label", "Back to 01:00"); restart.setAttribute("data-tip", "Back to 01:00"); }
    time.insertAdjacentHTML("afterend", `<span class="play-sep" aria-hidden="true"></span>` +
      btn("playPrev", "Previous day", ICON.prev, ' data-play-go="prev"') + btn("playNext", "Next day", ICON.next, ' data-play-go="next"') +
      btn("playRandom", "Random day", ICON.random, ' data-play-go="random"') + `<button type="button" class="btn" id="playLeave" aria-label="Leave the day, back to Trials" data-tip="Back to Trials and the menu">${ICON.leave}<span class="play-word">Leave</span></button>` +
      `<span class="sr" id="playSaid" role="status" aria-live="polite"></span>`);
    bar.addEventListener("click", (e) => {
      const go = e.target.closest("[data-play-go]"); if (go) { day(go.dataset.playGo); return; }
      if (e.target.closest("#playLeave")) location.assign("/trials");
    });
  }
  const tell = (s) => { const el = $("playSaid"); if (el) el.textContent = say(s); if (root.toast) toast(say(s)); };
  async function day(how) {
    document.querySelectorAll("[data-play-go]").forEach((b) => { b.disabled = true; });
    try {
      const r = await fetch(`/api/playground/day?go=${how}&id=${encodeURIComponent(ID)}`, { cache: "no-store" });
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
    // once the chart is in: the date hidden on its axis, Start over at 01:00, the day's drawings, then a look every second
    let tries = 0;
    const timer = setInterval(() => {
      const c = typeof ChartView !== "undefined" && ChartView.chart;
      if (c && c.replay && c.replay.on) {
        clearInterval(timer);
        ChartView.setBlindClock(true);
        ChartView.setReplayOrigin(dayMs + HOUR);
        onReplay(c.replay.state());
        poll();
      } else if (++tries > 120) clearInterval(timer);
    }, 250);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(window);
