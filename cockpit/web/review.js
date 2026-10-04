// The temporary review page (docs/cockpit.md 0.10, D38): the trader checks the setups the backtest took and teaches the system
// how they really trade. One setup at a time: the chart at the entry (nothing after it, the Nexus table as it stood then, any
// timeframe; replay forward to watch the position play out), then the trader's call: take it or skip it, why, and the position
// dragged to where they would trade. Send to Claude: the local Claude answers what it understood and the rule it would change
// (/api/lab/teach); the conversation is kept with the setup. No result card: the position on the chart shows the result (the
// trader, 2026-10-04). A setup is done only when the trader submits it (take or skip is needed); clicking the chosen answer
// again clears it, and any change after a submit asks for a new one. "Back to the entry" on the replay bar resets the replay.
(function () {
  const $ = (id) => document.getElementById(id);
  const REASONS = ["Not real liquidity", "Sweep too small", "CHoCH not clean", "Against the 4H and 1H story", "Not at a point of interest", "Stop in the wrong place", "Target not realistic", "Wrong time in the killzone", "No clear story", "Chasing, no retracement"];
  const KZ = { London: "London", NYAM: "New York AM", NYPM: "New York PM" };
  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const price = (x) => (Math.abs(x) >= 1000 ? x.toFixed(1) : Math.abs(x) >= 100 ? x.toFixed(2) : Math.abs(x) >= 1 ? x.toFixed(4) : x.toPrecision(4));
  const pct = (a, b) => ((Math.abs(a - b) / b) * 100).toFixed(2) + "%";
  let data = { setups: [], labels: {} }, cur = null, draft = null, thinking = false;

  // ---- plain words for the codes of the data set
  function levelWords(n) {
    if (!n) return "a level";
    const m = /^(PD|P4H|PW)([HL])$/.exec(n);
    if (m) return `the previous ${{ PD: "day's", P4H: "4-hour candle's", PW: "week's" }[m[1]]} ${m[2] === "H" ? "high" : "low"}`;
    let x = /^(\d+[mh]) (EQH|EQL)$/i.exec(n);
    if (x) return `the ${x[1].toUpperCase()} equal ${x[2].toUpperCase() === "EQH" ? "highs" : "lows"}`;
    x = /^(\d+[mh]) (HH|HL|LH|LL|High|Low)$/i.exec(n);
    if (x) return `the ${x[1].toUpperCase()} swing ${{ HH: "high (a higher high)", LH: "high (a lower high)", HL: "low (a higher low)", LL: "low (a lower low)", High: "high", Low: "low" }[x[2]]}`;
    x = /^(Asia|London|NYAM|NYLunch|NYPM) (high|low)$/.exec(n);
    if (x) return `the ${{ Asia: "Asia session", London: "London session", NYAM: "New York AM session", NYLunch: "New York lunch", NYPM: "New York PM session" }[x[1]]} ${x[2]}`;
    if (n === "1h FVG") return "the edge of a 1H fair value gap";
    if (n === "4H 0.5") return "the middle (0.5) of the 4H leg";
    if (n === "S/R") return "a 1H support or resistance channel";
    return n;
  }
  function story(s) {
    const buy = s.side === 1, lvl = levelWords(s.level);
    return s.set === "break"
      ? `A ${s.trigTf} candle closed ${buy ? "above" : "below"} ${lvl}: a <b>break</b>, ${buy ? "bought" : "sold"} at the close.`
      : `Price swept ${lvl}, then the ${s.trigTf} chart turned ${buy ? "up" : "down"} (<b>change of character</b>), ${buy ? "bought" : "sold"} at the close.`;
  }

  // ---- the list
  // a setup is done only when the trader submitted it (2026-10-04); anything saved before is a draft
  const saved = (s) => data.labels[s.id] || null;
  const label = (s) => { const l = saved(s); return l && l.submitted ? l : null; };
  // byDone false: the set, killzone and timeframe filters only (Previous and Next walk these in the sample's order, so the
  // numbers stay true: 2026-10-04 "Setup 2 of 144" said "This is the first one" because the answered one was filtered out)
  function filtered(byDone = true) {
    const set = $("rvSet").value, kz = $("rvKz").value, tf = $("rvTf").value, done = byDone ? $("rvDone").value : "";
    return data.setups.filter((s) => (!set || s.set === set) && (!kz || s.kz === kz) && (!tf || s.trigTf === tf) && (!done || (done === "done") === !!label(s)));
  }
  const result = (s) => { const R = s.outcome && s.outcome.R; return Number.isFinite(R) ? `<span class="res ${R > 0 ? "win" : "loss"}">${R > 0 ? "+" : ""}${R.toFixed(1)}R</span>` : ""; };
  function paintList() {
    const list = filtered(), n = data.setups.length, done = data.setups.filter(label).length, taught = data.setups.filter((s) => saved(s) && (saved(s).dialog || []).length).length;
    $("rvCount").textContent = `${done} of ${n} submitted, ${taught} taught · ${list.length} in this list`;
    $("rvList").innerHTML = list.map((s) => {
      const l = saved(s), tag = l && l.submitted ? (l.decision === "take" ? '<span class="tag mine">take</span>' : '<span class="tag not">skip</span>') : l && (l.dialog || []).length ? '<span class="tag taught">taught</span>' : l && (l.decision || l.reason || l.notes || l.position) ? '<span class="tag">draft</span>' : "";
      return `<li><button type="button" data-id="${esc(s.id)}" aria-current="${cur && cur.id === s.id}">${tag}<strong>${esc(s.coin)}</strong> ${s.side === 1 ? "buy" : "sell"} · ${esc(KZ[s.kz] || s.kz)} · ${esc(s.trigTf)}<span class="row2"><span class="t">${esc(berlin.format(new Date(s.t)))}</span>${result(s)}</span></button></li>`;
    }).join("") || '<li class="rv-empty">Nothing here with these filters.</li>';
  }

  // ---- the chart frame: one per setup; the chart replays freely, keeps its place across timeframes (nexus-chart.js)
  function endOf(s) { return s.t + Math.min(20 * 3600000, Math.max(4 * 3600000, (s.outcome.mins + 180) * 60000)); }
  function openChart(s) {
    const end = endOf(s);
    const q = new URLSearchParams({ asof: end, review: "1", coin: s.coin, tf: s.trigTf, at: s.t, end, side: s.side, entry: s.entry, stop: s.stop, target: s.target });
    $("rvFrame").src = `/?${q}#tab=chart`;
  }
  const toChart = (msg) => $("rvFrame").contentWindow.postMessage(msg, location.origin);

  // ---- the setup
  function positionLine() {
    const p = draft.position, s = cur;
    if (!p) return "";
    const r = Math.abs(p.target - p.entry) / Math.abs(p.entry - p.stop);
    const cell = (k, v, sub) => `<div><span class="k">${k}</span><b>${v}</b>${sub ? `<span class="k">${sub}</span>` : ""}</div>`;
    return `<div class="rv-card"><p class="rv-card-h">${draft.positionChanged ? "Your position" : "The rules' position"} · ${p.side === 1 ? "buy" : "sell"} ${clock.format(new Date(p.entryTime))}${draft.positionChanged ? "" : '<span class="k"> · drag it on the chart to change it</span>'}</p>
      <div class="rv-nums">${cell("Entry", price(p.entry))}${cell("Stop " + pct(p.stop, p.entry), price(p.stop))}${cell("Target", price(p.target))}${cell("Reward", r.toFixed(1) + "R")}</div>
      ${draft.positionChanged ? "" : `<p class="k">Target at ${esc(levelWords(s.targetName))}, stop ${s.set === "break" ? "beyond the break candle" : "beyond the sweep"}.</p>`}</div>`;
  }

  function conversation() {
    const d = (saved(cur) || {}).dialog || [];
    const msgs = d.map((m, i) => `<div class="rv-msg ${m.from}"><span class="who">${m.from === "claude" ? "Claude" : "You"}</span><div>${esc(m.text).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>")}</div>${m.from === "claude" ? `<button type="button" class="rv-link" data-agree="${i}">Agree on this</button>` : ""}</div>`).join("");
    return msgs + (thinking ? '<div class="rv-msg claude thinking"><span class="who">Claude</span><div>Reading the chart, your call and your words. About 20 seconds.</div></div>' : "");
  }
  // "Conclusion: ..." in Claude's answer when there is one, else the whole answer
  const conclusionOf = (text) => { const m = /(^|\n)\s*\**Conclusion:?\**:?\s*(.+)/i.exec(text); return (m ? m[2] : text).trim(); };
  function conclusionCard() {
    return draft.conclusion ? `<div class="rv-concl"><span class="k">Agreed conclusion</span><p>${esc(draft.conclusion)}</p><button type="button" class="rv-link" id="rvDropConcl">Remove</button></div>` : "";
  }

  // Claude phrases the trader's notes (/api/lab/phrase): a suggestion under the box, used only when the trader says so
  let phrasing = null; // null, "asking", or { text } for the current setup
  function phraseBox() {
    if (phrasing === "asking") return '<p class="k">Claude is phrasing your notes. About 20 seconds.</p>';
    if (phrasing && phrasing.text) return `<div class="rv-sugg"><p>${esc(phrasing.text).replace(/\n/g, "<br>")}</p><div class="rv-btns"><button type="button" id="rvUsePhrase">Use this</button><button type="button" id="rvDropPhrase">Keep mine</button></div></div>`;
    return '<button type="button" class="rv-link" id="rvAskPhrase">Help me phrase it</button>';
  }
  const paintPhrase = () => { const el = $("rvPhrase"); if (el) el.innerHTML = phraseBox(); };
  async function askPhrase() {
    const notes = ($("rvMsg").value || "").trim(), id = cur.id;
    if (!notes) { $("rvHint").textContent = "Write a few words first, Claude phrases them."; $("rvMsg").focus(); return; }
    phrasing = "asking"; paintPhrase();
    try {
      const res = await fetch("/api/lab/phrase", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, decision: draft.decision, notes }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.message || `The server answered ${res.status}`);
      if (cur && cur.id === id) { phrasing = { text: d.text }; paintPhrase(); }
    } catch (e) { phrasing = null; paintPhrase(); $("rvHint").textContent = String(e.message || e); }
  }
  function paintDetail() {
    const s = cur;
    if (!s) return;
    const l = draft, all = filtered(false), idx = all.indexOf(s) + 1;
    $("rvDetail").innerHTML = `
      <p class="rv-step">Setup ${idx || "-"} of ${all.length} · ${esc(s.set === "break" ? "Break and continue" : "Sweep then CHoCH")}</p>
      <h2>${esc(s.coin)} ${s.side === 1 ? "buy" : "sell"} · ${esc(KZ[s.kz] || s.kz)}</h2>
      <p class="sub">${esc(berlin.format(new Date(s.t)))} Berlin · ${esc(s.trigTf)}</p>
      <p class="rv-story">${story(s)}</p>
      <div id="rvPos">${positionLine()}</div>

      <section class="rv-sec"><h3>Would you take it?</h3>
        <div class="rv-btns"><button type="button" data-dec="take" aria-pressed="${l.decision === "take"}">Take it</button><button type="button" data-dec="skip" aria-pressed="${l.decision === "skip"}">Skip it</button></div>
        <div class="rv-why" ${l.decision === "skip" ? "" : "hidden"}><div class="rv-chips">${REASONS.map((r) => `<button type="button" data-reason="${esc(r)}" aria-pressed="${l.reasons.includes(r)}">${esc(r)}</button>`).join("")}</div></div>
        <label for="rvMsg" class="q">Why</label>
        <textarea id="rvMsg" rows="3" placeholder="What you see and how it feels">${esc(l.msg || "")}</textarea>
        <div class="rv-phrase" id="rvPhrase">${phraseBox()}</div>
        <div id="rvConcl">${conclusionCard()}</div>
        <div class="rv-btns"><button type="button" id="rvSubmit" class="primary" ${draft.submitted || !draft.decision ? "disabled" : ""}>${submitText()}</button></div></section>

      <section class="rv-sec"><h3>Talk it through with Claude</h3>
        <p class="k">Claude sees the chart as you see it now: your drawings and the position, the Nexus table, swings, breaks, levels, FVGs, liquidity, RSI and volume. Ask it, answer it, correct it; agree on a conclusion and it goes in with your review.</p>
        <div class="rv-conv" id="rvConv" aria-live="polite">${conversation()}</div>
        <label for="rvAsk" class="sr">Your message to Claude</label>
        <textarea id="rvAsk" rows="2" placeholder="Ask or answer Claude, for example: is there an FVG under my entry? (Ctrl+Enter sends)">${esc(l.ask || "")}</textarea>
        <div class="rv-btns"><button type="button" id="rvSend" ${thinking ? "disabled" : ""}>Send</button></div></section>`
    paintBar();
  }
  const submitText = () => (draft.submitted ? "Submitted" : "Submit review"); // disabled until take or skip is chosen
  function paintSubmit() {
    const b = $("rvSubmit"); if (!b) return;
    b.textContent = submitText(); b.disabled = draft.submitted || !draft.decision;
  }
  // a change after a submit: the setup is a draft again until it is submitted once more
  function changed() { if (draft.submitted) { draft.submitted = false; } paintSubmit(); }
  function paintBar() {
    $("rvBar").innerHTML = cur ? `<button type="button" id="rvPrev">Previous</button><button type="button" id="rvNext" class="primary">Next setup</button><span class="hint" id="rvHint" role="status"></span>` : "";
  }

  // ---- saving
  const body = () => ({ id: cur.id, mine: null, decision: draft.decision, reason: draft.reasons.join(" · "), notes: draft.msg || "", conclusion: draft.conclusion || "", submitted: !!draft.submitted, position: draft.positionChanged ? draft.position : undefined });
  async function save() {
    const res = await fetch("/api/lab/label", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body()) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { $("rvHint").textContent = "Not saved: " + (d.message || res.status); return false; }
    data.labels[cur.id] = d.label;
    paintList();
    return true;
  }
  // the chart as it is now, from the frame (chart-view.js answers { review: "context" }); null when it does not answer in time
  function chartNow() {
    return new Promise((resolve) => {
      const id = Math.random().toString(36).slice(2), done = (v) => { window.removeEventListener("message", on); clearTimeout(t); resolve(v); };
      const on = (e) => { if (e.origin === location.origin && e.data && e.data.review === "context" && e.data.id === id) done(e.data.chart || null); };
      const t = setTimeout(() => done(null), 2000);
      window.addEventListener("message", on);
      toChart({ review: "context", id });
    });
  }
  async function send() {
    const msg = ($("rvAsk").value || "").trim();
    if (!msg) { $("rvHint").textContent = "Write your message to Claude first."; $("rvAsk").focus(); return; }
    draft.msg = ($("rvMsg").value || "").trim(); draft.ask = msg;
    const chart = await chartNow();
    thinking = true; paintDetail();
    try {
      const res = await fetch("/api/lab/teach", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign(body(), { message: msg, chart })) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.message || `The server answered ${res.status}`);
      data.labels[cur.id] = Object.assign({}, data.labels[cur.id], { dialog: d.dialog });
      draft.ask = "";
    } catch (e) { thinking = false; paintDetail(); $("rvHint").textContent = String(e.message || e); return; }
    thinking = false; paintDetail(); paintList();
    const a = $("rvAsk"); if (a) a.scrollIntoView({ block: "nearest" });
  }

  function select(id) {
    cur = data.setups.find((s) => s.id === id) || null;
    thinking = false; phrasing = null;
    const l = cur && saved(cur);
    draft = { conclusion: (l && l.conclusion) || "", ask: "", submitted: !!(l && l.submitted), decision: l ? l.decision : null, reasons: l && l.reason ? l.reason.split(" · ").filter((x) => REASONS.includes(x)) : [], position: null, positionChanged: !!(l && l.position), msg: l && l.notes ? l.notes : "" };
    paintList(); paintDetail();
    $("rvDetail").scrollTop = 0;
    if (cur) openChart(cur);
  }

  // the position the trader drags on the chart (draw-tools.js in review mode)
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.review !== "position" || !draft) return;
    const p = e.data.position, s = cur;
    draft.position = p;
    draft.positionChanged = !!p && !(p.side === s.side && Math.abs(p.entry - s.entry) < 1e-9 && Math.abs(p.stop - s.stop) < 1e-9 && Math.abs(p.target - s.target) < 1e-9 && Math.abs(p.entryTime - s.t) < 60000);
    const el = $("rvPos"); if (el) el.innerHTML = positionLine();
    if (draft.submitted && draft.positionChanged) { changed(); save(); }
  });
  document.addEventListener("keydown", (e) => { if (e.target.id === "rvAsk" && e.key === "Enter" && (e.ctrlKey || e.metaKey) && !thinking) { e.preventDefault(); send(); } });
  document.addEventListener("input", (e) => { if (e.target.id === "rvAsk" && draft) draft.ask = e.target.value; });
  document.addEventListener("input", (e) => { if (e.target.id === "rvMsg" && draft) { draft.msg = e.target.value; if (draft.submitted) { changed(); save(); } } });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.id) return select(b.dataset.id);
    if (!cur) return;
    if (b.dataset.reason) { const r = b.dataset.reason; draft.reasons = draft.reasons.includes(r) ? draft.reasons.filter((x) => x !== r) : draft.reasons.concat([r]); b.setAttribute("aria-pressed", String(draft.reasons.includes(r))); changed(); return save(); }
    if (b.dataset.dec) {
      draft.decision = draft.decision === b.dataset.dec ? null : b.dataset.dec; // the chosen answer clicked again: cleared, the setup is open again
      changed();
      // only the parts that change: the text being written and the chips keep their place
      for (const x of document.querySelectorAll("[data-dec]")) x.setAttribute("aria-pressed", String(x.dataset.dec === draft.decision));
      document.querySelector(".rv-why").hidden = draft.decision !== "skip";
      return save();
    }
    if (b.id === "rvSend") return send();
    if (b.dataset.agree !== undefined) {
      const m = ((saved(cur) || {}).dialog || [])[+b.dataset.agree];
      if (m) { draft.conclusion = conclusionOf(m.text); $("rvConcl").innerHTML = conclusionCard(); changed(); return save(); }
    }
    if (b.id === "rvDropConcl") { draft.conclusion = ""; $("rvConcl").innerHTML = ""; changed(); return save(); }
    if (b.id === "rvAskPhrase") return askPhrase();
    if (b.id === "rvDropPhrase") { phrasing = null; return paintPhrase(); }
    if (b.id === "rvUsePhrase") { $("rvMsg").value = phrasing.text; draft.msg = phrasing.text; phrasing = null; paintPhrase(); changed(); return save(); }
    if (b.id === "rvSubmit") {
      if (!draft.decision) { $("rvHint").textContent = "Say take it or skip it first."; return; }
      draft.submitted = true; draft.msg = ($("rvMsg").value || "").trim();
      if (await save()) { paintSubmit(); $("rvHint").textContent = "Submitted."; } else draft.submitted = false;
      return;
    }
    if (b.id === "rvNext" || b.id === "rvPrev") {
      if (draft.positionChanged || draft.msg) await save();
      const list = filtered(false).length ? filtered(false) : data.setups, i = list.findIndex((s) => s.id === cur.id);
      const nx = b.id === "rvNext" ? list[i + 1] : list[i - 1];
      if (nx) select(nx.id); else $("rvHint").textContent = b.id === "rvNext" ? "That was the last one in this list." : "This is the first one.";
    }
  });
  for (const id of ["rvSet", "rvKz", "rvTf", "rvDone"]) $(id).addEventListener("change", paintList);

  fetch("/api/lab/review", { cache: "no-store" }).then((r) => r.json()).then((d) => {
    data = d;
    if (!data.setups.length) { $("rvCount").textContent = "No setups to review yet."; return; }
    paintList();
    const first = filtered()[0] || data.setups[0];
    if (first) select(first.id);
  }).catch(() => { $("rvCount").textContent = "The review data could not be loaded."; });
})();
