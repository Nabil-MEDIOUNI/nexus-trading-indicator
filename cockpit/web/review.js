// The temporary review page (docs/cockpit.md 0.10, D38): the trader checks the setups the backtest took and teaches the system
// how they really trade. One setup at a time: the chart at the entry (nothing after it, the Nexus table as it stood then, any
// timeframe; replay forward to watch the position play out), then the trader's call: take it or skip it, why, and the position
// dragged to where they would trade. Send to Claude: the local Claude answers what it understood and the rule it would change
// (/api/lab/teach); the conversation is kept with the setup. No result card: the position on the chart shows the result (the
// trader, 2026-10-04). "Start over" resets the call, the position and the chart; the conversation with Claude stays.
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
    const buy = s.side === 1, kz = KZ[s.kz] || s.kz, lvl = levelWords(s.level);
    const what = s.set === "break"
      ? `In the ${kz} killzone, a ${s.trigTf} candle closed ${buy ? "above" : "below"} ${lvl}: a <b>break</b>. The rules ${buy ? "buy" : "sell"} the break at that close.`
      : `In the ${kz} killzone, price wicked ${buy ? "below" : "above"} ${lvl} and closed back ${buy ? "above" : "below"} it: a <b>liquidity sweep</b>. Then the ${s.trigTf} chart turned ${buy ? "up" : "down"} (a <b>change of character</b>). The rules ${buy ? "buy" : "sell"} at that close.`;
    return `${what}<br><br><b>Entry</b> ${price(s.entry)}, <b>stop</b> ${price(s.stop)} (${pct(s.stop, s.entry)} away, ${s.set === "break" ? "beyond the break candle" : "beyond the sweep"}), <b>target</b> ${price(s.target)} at ${levelWords(s.targetName)}: <b>${s.plannedR.toFixed(1)} times the risk</b>.`;
  }

  // ---- the list
  // a setup counts as answered only with something in it (2026-10-04: an empty label, left by starting over, counted)
  const label = (s) => { const l = data.labels[s.id]; return l && (l.decision || l.reason || l.notes || l.position || (l.dialog || []).length) ? l : null; };
  // byDone false: the set, killzone and timeframe filters only (Previous and Next walk these in the sample's order, so the
  // numbers stay true: 2026-10-04 "Setup 2 of 144" said "This is the first one" because the answered one was filtered out)
  function filtered(byDone = true) {
    const set = $("rvSet").value, kz = $("rvKz").value, tf = $("rvTf").value, done = byDone ? $("rvDone").value : "";
    return data.setups.filter((s) => (!set || s.set === set) && (!kz || s.kz === kz) && (!tf || s.trigTf === tf) && (!done || (done === "done") === !!label(s)));
  }
  function paintList() {
    const list = filtered(), n = data.setups.length, done = data.setups.filter(label).length, taught = data.setups.filter((s) => label(s) && (label(s).dialog || []).length).length;
    $("rvCount").textContent = `${done} of ${n} answered, ${taught} taught · ${list.length} in this list`;
    $("rvList").innerHTML = list.map((s) => {
      const l = label(s), tag = l ? ((l.dialog || []).length ? '<span class="tag taught">taught</span>' : l.decision === "take" ? '<span class="tag mine">take</span>' : l.decision === "skip" ? '<span class="tag not">skip</span>' : '<span class="tag">answered</span>') : "";
      return `<li><button type="button" data-id="${esc(s.id)}" aria-current="${cur && cur.id === s.id}">${tag}<strong>${esc(s.coin)}</strong> ${s.side === 1 ? "buy" : "sell"} · ${esc(KZ[s.kz] || s.kz)} · ${esc(s.trigTf)}<br><span class="t">${esc(berlin.format(new Date(s.t)))}</span></button></li>`;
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
    const p = draft.position;
    if (!p) return '<p class="sub">The position appears on the chart in a moment.</p>';
    const r = Math.abs(p.target - p.entry) / Math.abs(p.entry - p.stop);
    return `<p class="rv-posline">${draft.positionChanged ? "<b>Your position</b>" : "The rules' position"}: ${p.side === 1 ? "buy" : "sell"} at <b>${price(p.entry)}</b> (${clock.format(new Date(p.entryTime))} Berlin), stop <b>${price(p.stop)}</b> (${pct(p.stop, p.entry)}), target <b>${price(p.target)}</b>, <b>${r.toFixed(1)}R</b></p>`;
  }
  function conversation() {
    const d = (label(cur) || {}).dialog || [];
    const msgs = d.map((m) => `<div class="rv-msg ${m.from}"><span class="who">${m.from === "claude" ? "Claude" : "You"}</span><div>${esc(m.text).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>")}</div></div>`).join("");
    return msgs + (thinking ? '<div class="rv-msg claude thinking"><span class="who">Claude</span><div>Reading the setup, your call, your position and your words. This takes about 20 seconds.</div></div>' : "");
  }
  function paintDetail() {
    const s = cur;
    if (!s) return;
    const l = draft, all = filtered(false), idx = all.indexOf(s) + 1;
    $("rvDetail").innerHTML = `
      <p class="rv-step">Setup ${idx || "-"} of ${all.length} · ${esc(s.set === "break" ? "Break and continue" : "Sweep then change of character")}</p>
      <h2>${esc(s.coin)} · ${s.side === 1 ? "Buy" : "Sell"} · ${esc(KZ[s.kz] || s.kz)}</h2>
      <p class="sub">${esc(berlin.format(new Date(s.t)))} Berlin · ${esc(s.trigTf)} chart</p>
      <div class="rv-story">${story(s)}</div>
      <p class="help">The chart stops at the entry and the Nexus table shows every timeframe as it stood then. Change the timeframe or open Indicators as on TradingView; step forward or press Play and the position shows how the trade goes.</p>

      <section class="rv-sec"><h3>Would you take it?</h3>
        <div class="rv-btns"><button type="button" data-dec="take" aria-pressed="${l.decision === "take"}">Take it</button><button type="button" data-dec="skip" aria-pressed="${l.decision === "skip"}">Skip it</button></div>
        <div class="rv-why" ${l.decision === "skip" ? "" : "hidden"}><p class="sub">What is wrong with it? Pick any.</p>
          <div class="rv-chips">${REASONS.map((r) => `<button type="button" data-reason="${esc(r)}" aria-pressed="${l.reasons.includes(r)}">${esc(r)}</button>`).join("")}</div></div>
        <label for="rvMsg" class="q">Why: what you see on the chart and how it feels</label>
        <textarea id="rvMsg" rows="3" placeholder="For example: the sweep is a minor swing, the real liquidity was the Asia low. I would enter after the 15m retest with the stop under the Asia low.">${esc(l.msg || "")}</textarea>
        <p class="help">Drag the position on the chart to where you would trade: the entry in time and price, the stop, the target.</p>
        <div id="rvPos">${positionLine()}</div>
        <div class="rv-btns"><button type="button" id="rvSend" class="primary" ${thinking ? "disabled" : ""}>Send to Claude</button></div>
        <div class="rv-conv" id="rvConv" aria-live="polite">${conversation()}</div></section>`;
    paintBar();
  }
  function paintBar() {
    $("rvBar").innerHTML = cur ? `<button type="button" id="rvPrev">Previous</button><button type="button" id="rvReset" title="Your call, your position and the chart go back to the start. The conversation with Claude stays.">Start over</button><button type="button" id="rvNext" class="primary">Next setup</button><span class="hint" id="rvHint" role="status"></span>` : "";
  }

  // ---- saving
  const body = () => ({ id: cur.id, mine: null, decision: draft.decision, reason: draft.reasons.join(" · "), notes: draft.msg || "", position: draft.positionChanged ? draft.position : undefined });
  async function save() {
    const res = await fetch("/api/lab/label", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body()) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { $("rvHint").textContent = "Not saved: " + (d.message || res.status); return false; }
    data.labels[cur.id] = d.label;
    paintList();
    return true;
  }
  async function send() {
    const msg = ($("rvMsg").value || "").trim();
    if (!msg) { $("rvHint").textContent = "Write why first."; $("rvMsg").focus(); return; }
    draft.msg = msg; thinking = true; paintDetail();
    try {
      const res = await fetch("/api/lab/teach", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign(body(), { message: msg })) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.message || `The server answered ${res.status}`);
      data.labels[cur.id] = Object.assign({}, data.labels[cur.id], { dialog: d.dialog });
      draft.msg = "";
    } catch (e) { thinking = false; paintDetail(); $("rvHint").textContent = String(e.message || e); return; }
    thinking = false; paintDetail(); paintList();
    const c = $("rvConv"); if (c) c.scrollIntoView({ block: "nearest" });
  }
  function select(id) {
    cur = data.setups.find((s) => s.id === id) || null;
    thinking = false;
    const l = cur && label(cur);
    draft = { decision: l ? l.decision : null, reasons: l && l.reason ? l.reason.split(" · ").filter((x) => REASONS.includes(x)) : [], position: null, positionChanged: !!(l && l.position), msg: l && l.notes && !(l.dialog || []).length ? l.notes : "" };
    paintList(); paintDetail();
    $("rvDetail").scrollTop = 0;
    if (cur) openChart(cur);
  }
  async function resetSetup() {
    Object.assign(draft, { decision: null, reasons: [], position: null, positionChanged: false, msg: "" });
    await save();
    toChart({ review: "restart" });
    paintDetail(); paintList();
    $("rvHint").textContent = "Started over. The conversation with Claude is kept.";
  }

  // the position the trader drags on the chart (draw-tools.js in review mode)
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.review !== "position" || !draft) return;
    const p = e.data.position, s = cur;
    draft.position = p;
    draft.positionChanged = !!p && !(p.side === s.side && Math.abs(p.entry - s.entry) < 1e-9 && Math.abs(p.stop - s.stop) < 1e-9 && Math.abs(p.target - s.target) < 1e-9 && Math.abs(p.entryTime - s.t) < 60000);
    const el = $("rvPos"); if (el) el.innerHTML = positionLine();
  });
  document.addEventListener("input", (e) => { if (e.target.id === "rvMsg" && draft) draft.msg = e.target.value; });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.id) return select(b.dataset.id);
    if (!cur) return;
    if (b.dataset.reason) { const r = b.dataset.reason; draft.reasons = draft.reasons.includes(r) ? draft.reasons.filter((x) => x !== r) : draft.reasons.concat([r]); b.setAttribute("aria-pressed", String(draft.reasons.includes(r))); return save(); }
    if (b.dataset.dec) {
      draft.decision = b.dataset.dec;
      // only the parts that change: the text being written and the chips keep their place
      for (const x of document.querySelectorAll("[data-dec]")) x.setAttribute("aria-pressed", String(x.dataset.dec === draft.decision));
      document.querySelector(".rv-why").hidden = draft.decision !== "skip";
      return save();
    }
    if (b.id === "rvSend") return send();
    if (b.id === "rvReset") return resetSetup();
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
