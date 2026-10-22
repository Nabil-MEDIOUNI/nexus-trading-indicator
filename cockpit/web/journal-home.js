// The Journal as home (D148): the Today row (the R used today against the 1R day stop, the next killzone), the notes of the day
// (one text per day, saved as you type) and the Now block (what the detector sees on the live candles: forming, entry, running;
// Take makes the trade and opens its page, Skip leaves the row with a reason). Reads the journal's rows and prices from
// journal-view.js, the killzones from killzones.js and the settings from alerts.js.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" });
  const KZ = { London: "London", NYAM: "New York AM", NYPM: "New York PM", Out1: "After London", Out2: "New York midday", Out3: "After New York PM", Asia: "Asia" };
  const STATE = { forming: "Setting up", entry: "Entry", active: "Running" };
  const dayOf = (t) => dayFmt.format(new Date(t));
  const r2 = (x) => (x >= 0 ? "+" : "") + x.toFixed(2) + "R";
  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j;
  }

  // ---- Today: the R used today against the day stop, the next killzone
  function paintDay(rows, now) {
    const el = $("jrDay"); if (!el) return;
    const today = dayOf(now);
    const closed = rows.filter((r) => r.outcome !== "open" && Number.isFinite(r.rMultiple) && dayOf(r.resolvedTime || r.closedAtMs || confirmedAt(r)) === today);
    const open = rows.filter((r) => r.outcome === "open");
    const used = closed.reduce((a, r) => a + r.rMultiple, 0);
    const live = open.map((r) => pnlOf(r, now)).filter((v) => v && Number.isFinite(v.r)).reduce((a, v) => a + v.r, 0);
    const dayStop = (root.NexusAlerts && NexusAlerts.settings && NexusAlerts.settings.account && NexusAlerts.settings.account.dayStopR) || 1;
    const left = dayStop + Math.min(0, used);
    const board = root.NexusKillzones ? NexusKillzones.board(now) : [];
    const on = board.find((c) => c.status === "active"), next = board.find((c) => c.status !== "active" && c.start > now);
    const parts = [
      `<span><b>${r2(used)}</b> today on ${closed.length} closed trade${closed.length === 1 ? "" : "s"}</span>`,
      open.length ? `<span><b>${r2(live)}</b> running on ${open.length} open</span>` : "",
      `<span>${used <= -dayStop ? "<b>The day stop is reached.</b> No new trade today." : `<b>${left.toFixed(2)}R</b> left before the ${dayStop}R day stop`}</span>`,
      on ? `<span><b>${esc(on.name || on.sess)}</b> is on, ${esc(on.countdownText)}</span>` : next ? `<span>Next killzone <b>${esc(next.name || next.sess)}</b>, ${esc(next.countdownText)}</span>` : "",
    ].filter(Boolean);
    el.innerHTML = parts.join("");
  }

  // ---- the notes of the day
  // one note per day, shown in every field bound to it (the Journal's Today, the Chart's Notes panel)
  let notesDay = null, notesTimer = 0, notesText = "";
  const fields = []; // [{ ta, state }]
  const setState = (s) => fields.forEach((f) => { if (f.state) f.state.textContent = s; });
  const setAll = (text, from) => fields.forEach((f) => { if (f.ta !== from && f.ta.value !== text) f.ta.value = text; });
  async function loadNotes() {
    if (!fields.length) return;
    const day = dayOf(Date.now());
    if (notesDay === day) return;
    notesDay = day;
    try { const j = await api("GET", `/api/notes?day=${day}`); notesText = j.text || ""; setAll(notesText); setState(notesText ? "Saved" : ""); }
    catch (e) { setState("The notes could not be loaded: " + e.message); }
  }
  function bindNotes(ta, state) {
    if (!ta || fields.some((f) => f.ta === ta)) return;
    fields.push({ ta, state });
    ta.value = notesText;
    ta.addEventListener("input", () => {
      notesText = ta.value; setAll(notesText, ta); setState("Saving…");
      clearTimeout(notesTimer);
      notesTimer = setTimeout(async () => {
        try { await api("POST", "/api/notes", { day: notesDay || dayOf(Date.now()), text: notesText }); setState("Saved"); }
        catch (e) { setState("Not saved: " + e.message); }
      }, 600);
    });
  }
  function wireNotes() { bindNotes($("jrNotes"), $("jrNotesState")); }

  // ---- Now: the detector's rows
  let live = [], timer = 0, busyIds = new Set();
  async function loadNow() {
    try { live = (await api("GET", "/api/lab/findings?live=1")).findings || []; } catch (e) { live = []; }
    paintNow();
  }
  const familyOf = (f) => String(f.setup || "").replace(/ \(forming\)$/, "").split(", ")[0];
  const liveRows = () => live.filter((f) => f.live && f.live.state !== "closed" && f.status !== "taken").sort((a, b) => ({ forming: 0, entry: 1, active: 2 }[a.live.state] - { forming: 0, entry: 1, active: 2 }[b.live.state]) || b.orderAt - a.orderAt);
  // other places that show the same rows (the Chart's Now panel, D149): each a list and a hint, a coin first when given
  const targets = [{ list: "jrNowList", hint: "jrNowHint", coin: null }];
  function renderNowInto(listId, hintId, coin) { const t = targets.find((x) => x.list === listId); if (t) t.coin = coin; else targets.push({ list: listId, hint: hintId, coin }); paintNow(); }
  function paintNow() { for (const t of targets) paintNowList(t); }
  function paintNowList(t) {
    const ul = $(t.list); if (!ul) return;
    let rows = liveRows();
    if (t.coin) rows = rows.filter((f) => f.coin === t.coin).concat(rows.filter((f) => f.coin !== t.coin));
    const now = Date.now(), board = root.NexusKillzones ? NexusKillzones.board(now) : [], next = board.find((c) => c.status !== "active" && c.start > now);
    const hint = $(t.hint);
    if (hint) hint.textContent = rows.length ? (t.coin ? `${t.coin} first, then the other coins. Each is entered in the forward test by itself.` : "What the detector sees on the live candles, forming first. Each is entered in the forward test by itself.") : `Nothing forming right now. The detector reads the closed 5m candles every five minutes${next ? `, the next killzone is ${next.name || next.sess} ${next.countdownText}` : ""}.`;
    ul.innerHTML = rows.map((f) => {
      const st = f.live.state, fam = familyOf(f), conds = String(f.setup || "").split(", ").slice(1).join(", ");
      const px = (p) => (Number.isFinite(p) ? String(+(+p).toPrecision(6)) : "");
      const pos = st === "forming" ? "" : `<span class="k">entry ${px(f.entry)}, stop ${px(f.stop)}, target ${px(f.target)}</span>`;
      return `<li data-id="${esc(f.id)}">
        <span class="row1"><strong>${esc(f.coin)}</strong><span class="side ${f.side === 1 ? "buy" : "sell"}">${f.side === 1 ? "Buy" : "Sell"}</span><span class="lab-state${st === "entry" ? " done" : ""}" data-live="${esc(st)}">${STATE[st] || st}</span>${f.busy ? '<span class="lab-state" data-live="busy">Busy coin</span>' : ""}<span class="when">${esc(KZ[f.kz] || f.kz)}, since ${esc(berlin.format(new Date(f.live.since || f.orderAt)))}</span></span>
        <span class="nm"><b>${esc(fam)}</b>${conds ? ", " + esc(conds) : ""}</span>
        ${pos}
        <a class="btn sm plain" href="/forward/trade/${encodeURIComponent(f.id)}">Open the review</a>
      </li>`;
    }).join(""); // empty: the hint above says what it waits for
  }
  async function take(id) {
    const f = live.find((x) => x.id === id); if (!f || busyIds.has(id)) return;
    busyIds.add(id); paintNow();
    try {
      const got = await api("POST", "/api/lab/findings/take", { id });
      const t = got.trade;
      const journalId = "trade-" + Date.now();
      const risk = Math.abs(t.entry - t.stop), rewardR = risk ? +(Math.abs(t.target - t.entry) / risk).toFixed(2) : 1.5;
      const body = { id: journalId, coin: t.coin, tf: t.tf, time: t.entryTime, sess: (root.NexusMarket && NexusMarket.sessionOf(t.entryTime)) || "", dir: t.side, entry: t.entry, stop: t.stop, target: t.target, rewardR, source: "manual", status: "open", setup: t.name || "", reviewId: t.id, entryNote: "" };
      const j = await api("POST", "/api/journal", body);
      await api("POST", "/api/lab/trades/update", { id: t.id, changes: { journalId: j.entry.id } });
      if (typeof toast === "function") toast(`${t.coin} taken. Its page is open.`);
      if (typeof loadJournal === "function") loadJournal().then(() => renderAll());
      history.pushState({ nx: 1 }, "", "/trade/" + encodeURIComponent(t.id)); readHash();
    } catch (e) { if (typeof toast === "function") toast("Not taken: " + e.message); }
    finally { busyIds.delete(id); loadNow(); }
  }
  async function skip(id) {
    try { await api("POST", "/api/lab/findings/dismiss", { id, why: "Skipped from the Journal's Now list" }); live = live.filter((x) => x.id !== id); paintNow(); }
    catch (e) { if (typeof toast === "function") toast("Not skipped: " + e.message); }
  }
  function wireNow() {
    // every list of these rows on the page (the Journal's Now, the Chart's Now panel) takes the same buttons
    document.addEventListener("click", (e) => { const b = e.target.closest(".jr-now button[data-take], .jr-now button[data-skip]"); if (!b) return; if (b.dataset.take) take(b.dataset.take); else skip(b.dataset.skip); });
  }
  const shown = () => !document.hidden && (!$("journalTab").hidden || !$("chartTab").hidden);
  function tick() { if (shown()) { loadNow(); loadNotes(); } }
  wireNotes(); wireNow();
  tick(); timer = setInterval(tick, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  root.JournalHome = { paintDay, loadNow, loadNotes, take, skip, renderNowInto, bindNotes };
})(window);
