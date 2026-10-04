// The temporary review page (docs/cockpit.md 0.10, D38): the trader checks backtested setups on the chart at their moment and teaches
// the rules. Blind first: the chart's replay stops at the setup's candle and the result stays hidden until the trader has answered;
// Forward and Play in the chart walk through the trade; "Show what happened" replays to the end of the trade in the same chart and
// marks where it ended. Every answer is saved on the server (/api/lab/label).
(function () {
  const $ = (id) => document.getElementById(id);
  const REASONS = ["Not real liquidity", "Sweep too small", "CHoCH not clean", "Against the 4H / 1H story", "Not at a point of interest", "Stop in the wrong place", "Target not realistic", "Wrong time in the killzone", "No clear story", "Chasing, no retracement"];
  const KZ = { London: "London", NYAM: "New York AM", NYPM: "New York PM" };
  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const price = (x) => (Math.abs(x) >= 1000 ? x.toFixed(1) : Math.abs(x) >= 100 ? x.toFixed(2) : Math.abs(x) >= 1 ? x.toFixed(4) : x.toPrecision(4));
  const pct = (a, b) => ((Math.abs(a - b) / b) * 100).toFixed(2) + "%";
  const mins = (m) => (m < 90 ? `${Math.round(m)} minutes` : `${(m / 60).toFixed(1)} hours`);
  let data = { setups: [], labels: {} }, cur = null, revealed = false, draft = null;

  // ---- plain words for the codes of the data set
  // a level's name as the data set writes it ("Asia high", "PDH", "P4HL", "1h HL", "15m EQH", "4h LH", "London high", "1h FVG", "4H 0.5")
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
    if (/high$/.test(n) && /^(London|NYAM|NYPM)/.test(n)) return "the previous killzone's high";
    if (n === "1h FVG") return "the edge of a 1H fair value gap";
    if (n === "4H 0.5") return "the middle (0.5) of the 4H leg";
    if (n === "S/R") return "a 1H support / resistance channel";
    return n;
  }
  const trend = (rel, side) => (rel === "with" ? (side === 1 ? "▲ up" : "▼ down") : rel === "against" ? (side === 1 ? "▼ down" : "▲ up") : "◆ no trend");
  const agrees = (rel) => (rel === "with" ? '<span class="ok">agrees</span>' : rel === "against" ? '<span class="bad">against</span>' : '<span class="mid">neutral</span>');

  function story(s) {
    const buy = s.side === 1, kz = KZ[s.kz] || s.kz, lvl = levelWords(s.level);
    const what = s.set === "break"
      ? `In the ${kz} killzone, a ${s.trigTf} candle closed ${buy ? "above" : "below"} ${lvl}: a <b>break</b>. The rules ${buy ? "buy" : "sell"} the break at that close.`
      : `In the ${kz} killzone, price wicked ${buy ? "below" : "above"} ${lvl} and closed back ${buy ? "above" : "below"} it: a <b>liquidity sweep</b>. Then the ${s.trigTf} chart turned ${buy ? "up" : "down"} (a <b>change of character</b>). The rules ${buy ? "buy" : "sell"} at that close.`;
    return `${what}<br><br><b>Entry</b> ${price(s.entry)} · <b>stop</b> ${price(s.stop)} (${pct(s.stop, s.entry)} away, ${s.set === "break" ? "beyond the break candle" : "beyond the sweep"}) · <b>target</b> ${price(s.target)} at ${levelWords(s.targetName)}, <b>${s.plannedR.toFixed(1)} times the risk</b>.`;
  }
  function context(s) {
    const c = s.ctx, side = s.side;
    const row = (name, val, note) => `<tr><th>${name}</th><td>${val}</td><td>${note || ""}</td></tr>`;
    const zone = c.zone4h === "discount" ? `on the trade's good side (${side === 1 ? "lower" : "upper"} half)` : c.zone4h === "premium" ? `on the expensive side (${side === 1 ? "upper" : "lower"} half)` : "unknown";
    const poi = c.poi === "none" ? "no" : `yes, inside a ${c.poi.toUpperCase()} order block or FVG`;
    const prev = c.prevKz === "with" ? "moved the same way" : c.prevKz === "against" ? "moved the other way" : "went sideways";
    const hour = c.hourBefore === "with" ? "moved the same way" : c.hourBefore === "against" ? "moved the other way" : "was flat";
    return `<table class="rv-ctx">
      <tr class="grp"><td colspan="3">Trend at the killzone's open (swing structure)</td></tr>
      ${row("Weekly", trend(c.w, side), agrees(c.w))}${row("Daily", trend(c.d, side), agrees(c.d))}${row("4H", trend(c.h4, side), agrees(c.h4))}${row("1H", trend(c.h1, side), agrees(c.h1))}
      <tr class="grp"><td colspan="3">Short-term structure (internal)</td></tr>
      ${row("4H", trend(c.i4, side), agrees(c.i4))}${row("1H", trend(c.i1, side), agrees(c.i1))}${row("EMA 1H / 15m", `${c.ema1h} / ${c.ema15}`.replace(/with/g, "with the trade").replace(/against/g, "against").replace(/none/g, "flat"))}
      <tr class="grp"><td colspan="3">Where and when</td></tr>
      ${row("Price in the 4H leg", zone)}${row("At a point of interest", poi)}${row("The killzone before", prev)}${row("The hour before", hour)}${row("First liquidity taken", esc(c.firstTaken.replace("prevKZ", "previous killzone").replace("PD", "previous day").replace("P4H", "previous 4H").replace("EQ", "equal").replace("none", "none yet")))}
    </table>`;
  }

  // ---- the list
  const label = (s) => data.labels[s.id] || null;
  function filtered() {
    const set = $("rvSet").value, kz = $("rvKz").value, tf = $("rvTf").value, done = $("rvDone").value;
    return data.setups.filter((s) => (!set || s.set === set) && (!kz || s.kz === kz) && (!tf || s.trigTf === tf) && (!done || (done === "done") === !!label(s)));
  }
  function paintList() {
    const list = filtered(), n = data.setups.length, done = data.setups.filter(label).length;
    $("rvCount").textContent = `${done} of ${n} answered · ${list.length} in this list`;
    $("rvList").innerHTML = list.map((s) => {
      const l = label(s), tag = l ? (l.mine ? '<span class="tag mine">my setup</span>' : l.mine === false ? '<span class="tag not">not mine</span>' : '<span class="tag">answered</span>') : "";
      return `<li><button type="button" data-id="${esc(s.id)}" aria-current="${cur && cur.id === s.id}">${tag}<strong>${esc(s.coin)}</strong> ${s.side === 1 ? "buy" : "sell"} · ${esc(KZ[s.kz] || s.kz)} · ${esc(s.trigTf)}<br><span class="t">${esc(berlin.format(new Date(s.t)))}</span></button></li>`;
    }).join("") || '<li class="rv-empty">Nothing here with these filters.</li>';
  }

  // ---- the chart: one frame per setup, the whole day loaded, the replay at the setup's candle
  function endOf(s) { return s.t + Math.min(20 * 3600000, Math.max(4 * 3600000, (s.outcome.mins + 180) * 60000)); }
  function openChart(s) {
    const end = endOf(s);
    const q = new URLSearchParams({ asof: end, review: "1", coin: s.coin, tf: s.trigTf, at: s.t, end, side: s.side, entry: s.entry, stop: s.stop, target: s.target });
    $("rvFrame").src = `/?${q}#tab=chart`;
  }
  function showOnChart(s) {
    const exitTime = s.t + s.outcome.mins * 60000;
    const exit = { exitTime, exitKind: s.outcome.exit, exitText: s.outcome.exit === "target" ? "Target hit" : s.outcome.exit === "stop" ? "Stop hit" : "Closed at the day's end" };
    $("rvFrame").contentWindow.postMessage({ review: "show", until: Math.min(endOf(s), exitTime + 3600000), exit }, location.origin);
  }

  // ---- the setup
  function paintDetail() {
    const s = cur;
    if (!s) return;
    const l = draft;
    const idx = data.setups.indexOf(s) + 1;
    const out = s.outcome, win = out.R > 0;
    $("rvDetail").innerHTML = `
      <p class="rv-step">Setup ${idx} of ${data.setups.length} · ${esc(s.set === "break" ? "Break and continue" : "Sweep then change of character")}</p>
      <h2>${esc(s.coin)} · ${s.side === 1 ? "Buy" : "Sell"} · ${esc(KZ[s.kz] || s.kz)}</h2>
      <p class="sub">${esc(berlin.format(new Date(s.t)))} Berlin · ${esc(s.trigTf)} chart</p>
      <div class="rv-story">${story(s)}</div>
      ${revealed ? `<div class="rv-result ${win ? "win" : "loss"}" role="status"><span class="badge">${out.exit === "time" ? (win ? "SMALL WIN" : "SMALL LOSS") : win ? "WIN" : "LOSS"} ${out.R >= 0 ? "+" : ""}${out.R.toFixed(2)}R</span>
        <span>${out.exit === "target" ? `Price reached the target ${mins(out.mins)} after the entry (${clock.format(new Date(s.t + out.mins * 60000))} Berlin).` : out.exit === "stop" ? `Price hit the stop ${mins(out.mins)} after the entry (${clock.format(new Date(s.t + out.mins * 60000))} Berlin).` : `Neither stop nor target by the end of the day: closed at the day's end, ${mins(out.mins)} after the entry.`} Fees included.</span>
        ${l.decision ? `<span class="call">Your call: <b>${l.decision === "take" ? "Take" : "Skip"}</b>, ${(l.decision === "take") === win ? "a good call by the result." : l.decision === "take" ? "this one lost; judge the process, not one result." : "you skipped a winner; was it really outside your rules?"}</span>` : ""}</div>` : ""}
      <div class="rv-pos" id="rvPos">${positionCard()}</div>
      <details class="rv-more"><summary>What Nexus showed at the killzone's open</summary>${context(s)}</details>
      <div class="rv-q">
        <p class="q"><span class="n">1</span> Is this the setup you trade?</p>
        <div class="rv-btns"><button type="button" data-mine="1" aria-pressed="${l.mine === true}">Yes, my setup</button><button type="button" data-mine="0" aria-pressed="${l.mine === false}">No, not my setup</button></div>
        <div class="rv-why" ${l.mine === false ? "" : "hidden"}>
          <p class="sub">What is wrong with it? (pick any, add your own words)</p>
          <div class="rv-chips">${REASONS.map((r) => `<button type="button" data-reason="${esc(r)}" aria-pressed="${l.reasons.includes(r)}">${esc(r)}</button>`).join("")}</div>
        </div>
        <label for="rvReason" class="sub">${l.mine === false ? "In your words: what would make it right" : "In your words (optional): what you see"}</label>
        <textarea id="rvReason" rows="2">${esc(l.text)}</textarea>
        <p class="q"><span class="n">2</span> Would you take this trade? Decide before you look.</p>
        <div class="rv-btns"><button type="button" data-dec="take" aria-pressed="${l.decision === "take"}">Take it</button><button type="button" data-dec="skip" aria-pressed="${l.decision === "skip"}">Skip it</button></div>
      </div>`;
    paintBar();
  }
  // the position the trader drags on the chart (draw-tools.js in review mode): where the trade should have been
  function positionCard() {
    const p = draft && draft.position, s = cur;
    if (!p) return '<p class="sub">Loading the position on the chart…</p>';
    const same = p.side === s.side && Math.abs(p.entry - s.entry) < 1e-9 && Math.abs(p.stop - s.stop) < 1e-9 && Math.abs(p.target - s.target) < 1e-9 && Math.abs(p.entryTime - s.t) < 60000;
    const r = Math.abs(p.target - p.entry) / Math.abs(p.entry - p.stop);
    return `<p class="q"><span class="n">✎</span> Where should the trade have been?</p>
      <p class="sub">Drag the position on the chart: the entry (move it in time and price), the stop and the target. ${same ? "It is still the rules' position." : "<b>You changed it.</b>"}</p>
      <p class="rv-posline">${p.side === 1 ? "Buy" : "Sell"} at <b>${price(p.entry)}</b> · ${clock.format(new Date(p.entryTime))} Berlin · stop <b>${price(p.stop)}</b> (${pct(p.stop, p.entry)}) · target <b>${price(p.target)}</b> · <b>${r.toFixed(1)}R</b></p>
      <div class="rv-btns"><button type="button" id="rvSubmitPos" class="${draft.submitted ? "" : "primary-soft"}">${draft.submitted ? "✓ Your position is saved" : "Submit my position"}</button><button type="button" id="rvResetPos">Reset to the rules' position</button></div>`;
  }
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.review !== "position" || !draft) return;
    draft.position = e.data.position;
    if (draft.savedPosition && JSON.stringify(draft.savedPosition) !== JSON.stringify(draft.position)) draft.submitted = false;
    const el = $("rvPos"); if (el) el.innerHTML = positionCard();
  });

  // the action bar: always on screen
  function paintBar() {
    const l = draft, can = !!(cur && l && l.decision);
    $("rvBar").innerHTML = cur ? `
      <button type="button" id="rvReveal" class="primary" ${can && !revealed ? "" : "disabled"}>${revealed ? "Result shown" : "3 · Show what happened"}</button>
      <button type="button" id="rvNext">Next setup →</button>
      <span class="hint" id="rvHint" role="status">${!can ? "Answer 2 (take or skip) to see the result. In the chart, ▶ plays the trade candle by candle." : revealed ? "Saved. The chart shows the trade to its end." : "Your answers are saved when you show the result or go on."}</span>` : "";
  }

  async function save() {
    const l = draft, body = { id: cur.id, mine: l.mine, decision: l.decision, reason: l.reasons.concat(l.text ? [l.text] : []).join(" · "), notes: "" };
    if (l.submitted && l.position) body.position = l.position;
    const res = await fetch("/api/lab/label", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { $("rvHint").textContent = "Not saved: " + (d.message || res.status); return false; }
    data.labels[cur.id] = d.label;
    paintList();
    return true;
  }
  function select(id) {
    cur = data.setups.find((s) => s.id === id) || null;
    revealed = false;
    const l = cur && label(cur);
    const parts = l && l.reason ? l.reason.split(" · ") : [];
    draft = { mine: l ? l.mine : null, decision: l ? l.decision : null, reasons: parts.filter((x) => REASONS.includes(x)), text: parts.filter((x) => !REASONS.includes(x)).join(" · "), position: null, submitted: !!(l && l.position), savedPosition: l && l.position ? l.position : null };
    paintList(); paintDetail();
    $("rvDetail").scrollTop = 0;
    if (cur) openChart(cur);
  }

  document.addEventListener("input", (e) => { if (e.target.id === "rvReason" && draft) draft.text = e.target.value.trim(); });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.id) return select(b.dataset.id);
    if (!cur) return;
    if (b.dataset.mine !== undefined) { draft.mine = b.dataset.mine === "1"; return paintDetail(); }
    if (b.dataset.reason) { const r = b.dataset.reason; draft.reasons = draft.reasons.includes(r) ? draft.reasons.filter((x) => x !== r) : draft.reasons.concat([r]); b.setAttribute("aria-pressed", String(draft.reasons.includes(r))); return; }
    if (b.dataset.dec) { draft.decision = b.dataset.dec; return paintDetail(); }
    if (b.id === "rvSubmitPos") { if (!draft.position) return; draft.submitted = true; if (await save()) { draft.savedPosition = draft.position; $("rvPos").innerHTML = positionCard(); } return; }
    if (b.id === "rvResetPos") { $("rvFrame").contentWindow.postMessage({ review: "reset" }, location.origin); return; }
    if (b.id === "rvBacktest") return backtestMine();
    if (b.id === "rvReveal") { if (await save()) { revealed = true; paintDetail(); showOnChart(cur); } return; }
    if (b.id === "rvNext") {
      if (draft.mine !== null || draft.decision || draft.text || draft.reasons.length) await save();
      const list = filtered(), i = list.findIndex((s) => s.id === cur.id), nx = list[i + 1] || list.find((s) => s.id !== cur.id && !label(s));
      if (nx) select(nx.id); else $("rvHint").textContent = "That was the last one in this list.";
    }
  });
  for (const id of ["rvSet", "rvKz", "rvTf", "rvDone"]) $(id).addEventListener("change", paintList);

  // the backtest of every position the trader submitted, against the rules' trades of the same setups
  async function backtestMine() {
    const out = $("rvBt");
    out.hidden = false; out.textContent = "Running your positions on the Kraken history…";
    const res = await fetch("/api/lab/backtest-positions", { method: "POST" }), d = await res.json().catch(() => ({}));
    if (!res.ok) { out.textContent = d.message || "The backtest did not run."; return; }
    const s = d.summary || {}, f = (x, k = 2) => (x === null || x === undefined ? "-" : (x >= 0 ? "+" : "") + x.toFixed(k));
    if (!s.positions) { out.textContent = "No submitted positions yet: drag the position on a setup's chart and press Submit my position."; return; }
    out.innerHTML = `<b>Your ${s.positions} position${s.positions === 1 ? "" : "s"} against the rules' trades on the same setups</b><br>
      Average result: the rules <b>${f(s.avgR.rules)}R</b>, yours <b>${f(s.avgR.mine)}R</b> · winners: the rules ${s.wins.rules}, yours ${s.wins.mine}${s.notFilled ? ` · ${s.notFilled} of yours never filled` : ""}${s.sideFlipped ? ` · ${s.sideFlipped} the other way` : ""}<br>
      What you change: entry ${f(s.avgEntryMinutes, 0)} minutes ${s.avgEntryMinutes >= 0 ? "later" : "earlier"} on average · stop ${s.avgStopPct.rules.toFixed(2)}% → ${s.avgStopPct.mine.toFixed(2)}% of price · target ${s.avgTargetR.rules.toFixed(1)}R → ${s.avgTargetR.mine.toFixed(1)}R`;
  }

  fetch("/api/lab/review", { cache: "no-store" }).then((r) => r.json()).then((d) => {
    data = d;
    if (!data.setups.length) { $("rvCount").textContent = "No setups to review yet."; return; }
    paintList();
    const first = filtered()[0] || data.setups[0];
    if (first) select(first.id);
  }).catch(() => { $("rvCount").textContent = "The review data could not be loaded."; });
})();
