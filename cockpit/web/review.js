// The temporary review page (docs/cockpit.md 0.10): the trader opens backtested setups on the chart at their moment and teaches the
// rules. Blind first: the chart stops at the setup's candle and the result stays hidden until the trader has decided take or skip;
// then "Show what happened" replays the rest of the day. Every answer is saved on the server (/api/lab/label).
(function () {
  const $ = (id) => document.getElementById(id);
  const REASONS = ["Not real liquidity", "Sweep too small", "CHoCH not clean", "Against the 4H / 1H story", "Price not at a point of interest", "Stop in the wrong place", "Target not realistic", "Wrong killzone timing", "No clear story", "Chasing, no retracement"];
  const TF_MS = { "5m": 300000, "15m": 900000 };
  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const fmt = (x) => (Math.abs(x) >= 100 ? x.toFixed(2) : Math.abs(x) >= 1 ? x.toFixed(4) : x.toPrecision(5));
  let data = { setups: [], labels: {} }, cur = null, revealed = false;

  const label = (s) => data.labels[s.id] || null;
  function filtered() {
    const set = $("rvSet").value, kz = $("rvKz").value, tf = $("rvTf").value, done = $("rvDone").value;
    return data.setups.filter((s) => (!set || s.set === set) && (!kz || s.kz === kz) && (!tf || s.trigTf === tf) && (!done || (done === "done") === !!label(s)));
  }
  function paintList() {
    const list = filtered(), n = data.setups.length, done = data.setups.filter(label).length;
    $("rvCount").textContent = `${done} of ${n} labelled · ${list.length} shown`;
    $("rvList").innerHTML = list.map((s) => {
      const l = label(s), tag = l ? (l.mine ? '<span class="tag mine">mine</span>' : l.mine === false ? '<span class="tag not">not mine</span>' : '<span class="tag">noted</span>') : "";
      return `<li><button type="button" data-id="${esc(s.id)}" aria-current="${cur && cur.id === s.id}">${tag}<strong>${esc(s.coin)}</strong> ${s.side === 1 ? "long" : "short"} · ${esc(s.kz)} ${esc(s.trigTf)}<br><span class="t">${esc(berlin.format(new Date(s.t)))}</span></button></li>`;
    }).join("") || '<li class="rv-empty">Nothing here with these filters.</li>';
  }

  // the chart frame: blind at the setup's close, or the rest of the day when revealed
  function openChart(s, reveal) {
    const asof = reveal ? s.t + Math.max(4 * 3600000, (s.outcome.mins + 120) * 60000) : s.t;
    const q = new URLSearchParams({ asof, review: "1", coin: s.coin, tf: s.trigTf, at: s.t, side: s.side, entry: s.entry, stop: s.stop, target: s.target, reveal: reveal ? "1" : "0" });
    $("rvFrame").src = `/?${q}#tab=chart`;
  }

  const CTX = [["w", "Weekly swing"], ["d", "Daily swing"], ["h4", "4H swing"], ["h1", "1H swing"], ["i4", "4H internal"], ["i1", "1H internal"], ["align", "4H and 1H with the trade"], ["ema1h", "1H EMA"], ["ema15", "15m EMA"], ["zone4h", "4H leg (premium or discount)"], ["poi", "In a point of interest"], ["prevKz", "Killzone before it"], ["hourBefore", "The hour before"], ["firstTaken", "Liquidity taken first"], ["stopPct", "Stop size (% of price)"]];
  function paintDetail() {
    const s = cur;
    if (!s) return;
    const l = label(s) || { mine: null, decision: null, reason: "", notes: "" };
    const chosen = new Set((l.reason || "").split(" · ").filter((x) => REASONS.includes(x)));
    const free = (l.reason || "").split(" · ").filter((x) => x && !REASONS.includes(x)).join(" · ");
    const out = s.outcome, showOut = revealed || l.decision;
    $("rvDetail").innerHTML = `
      <h2>${esc(s.coin)} ${s.side === 1 ? "long" : "short"} · ${esc(s.kz)} · ${esc(s.trigTf)} trigger</h2>
      <p class="sub">${esc(berlin.format(new Date(s.t)))} (Berlin) · ${esc(s.setTitle)}</p>
      <table>
        <tr><th>${s.set === "break" ? "Level broken" : "Liquidity swept"}</th><td>${esc(s.level)} (${esc(s.levelKind)})</td></tr>
        <tr><th>Entry</th><td>${fmt(s.entry)} at the ${esc(s.trigTf)} close</td></tr>
        <tr><th>Stop</th><td>${fmt(s.stop)}</td></tr>
        <tr><th>Target</th><td>${fmt(s.target)} (${esc(s.targetName)}, ${s.plannedR.toFixed(2)}R)</td></tr>
      </table>
      <h3>What Nexus knew at the killzone's open (relative to this trade)</h3>
      <table>${CTX.map(([k, n]) => `<tr><th>${n}</th><td>${esc(s.ctx[k] === undefined ? "-" : s.ctx[k])}</td></tr>`).join("")}</table>
      <h3>1. Is this the setup you mean?</h3>
      <div class="rv-btns"><button type="button" data-mine="1" aria-pressed="${l.mine === true}">Yes, my setup</button><button type="button" data-mine="0" aria-pressed="${l.mine === false}">No, not my setup</button></div>
      <div class="rv-chips" aria-label="Why not">${REASONS.map((r) => `<button type="button" data-reason="${esc(r)}" aria-pressed="${chosen.has(r)}">${esc(r)}</button>`).join("")}</div>
      <label for="rvReason" class="sub">In your words: what is wrong, or what would make it right</label>
      <textarea id="rvReason">${esc(free)}</textarea>
      <h3>2. Would you take it? (decide before you look)</h3>
      <div class="rv-btns"><button type="button" data-dec="take" aria-pressed="${l.decision === "take"}">Take</button><button type="button" data-dec="skip" aria-pressed="${l.decision === "skip"}">Skip</button></div>
      <label for="rvNotes" class="sub">Notes (what you see on the chart, what you would do differently)</label>
      <textarea id="rvNotes">${esc(l.notes || "")}</textarea>
      <div class="rv-btns" style="margin-top:10px"><button type="button" id="rvSave">Save</button><button type="button" id="rvReveal" ${showOut ? "" : 'disabled title="Decide take or skip first"'}>Show what happened</button><button type="button" id="rvNext">Next setup</button><span class="rv-saved" id="rvSaved" role="status"></span></div>
      ${showOut && revealed ? `<div class="rv-out">Result by the rules: <strong class="${out.R > 0 ? "pos" : "neg"}">${out.R >= 0 ? "+" : ""}${out.R.toFixed(2)}R</strong> after fees, ${out.exit === "time" ? "closed at the end of the day" : `the ${out.exit} was hit`} after ${Math.round(out.mins)} minutes.</div>` : ""}`;
  }

  function current() {
    const chosen = [...document.querySelectorAll("[data-reason][aria-pressed='true']")].map((b) => b.dataset.reason);
    const free = $("rvReason").value.trim(), mineBtn = document.querySelector("[data-mine][aria-pressed='true']"), decBtn = document.querySelector("[data-dec][aria-pressed='true']");
    return { id: cur.id, mine: mineBtn ? mineBtn.dataset.mine === "1" : null, decision: decBtn ? decBtn.dataset.dec : null, reason: chosen.concat(free ? [free] : []).join(" · "), notes: $("rvNotes").value.trim() };
  }
  async function save() {
    const body = current();
    const res = await fetch("/api/lab/label", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) { $("rvSaved").textContent = "Not saved: " + (d.message || res.status); return false; }
    data.labels[cur.id] = d.label;
    $("rvSaved").textContent = "Saved";
    paintList();
    return true;
  }
  function select(id) {
    cur = data.setups.find((s) => s.id === id) || null;
    revealed = false;
    paintList(); paintDetail();
    if (cur) openChart(cur, false);
  }

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.id) return select(b.dataset.id);
    if (!cur) return;
    if (b.dataset.mine !== undefined) { document.querySelectorAll("[data-mine]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); return; }
    if (b.dataset.reason) { b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")); return; }
    if (b.dataset.dec) { document.querySelectorAll("[data-dec]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); $("rvReveal").disabled = false; $("rvReveal").removeAttribute("title"); return; }
    if (b.id === "rvSave") return save();
    if (b.id === "rvReveal") { if (await save()) { revealed = true; paintDetail(); openChart(cur, true); } return; }
    if (b.id === "rvNext") { await save(); const list = filtered(), i = list.findIndex((s) => s.id === cur.id); const nx = list[i + 1] || list.find((s) => !label(s)); if (nx) select(nx.id); }
  });
  for (const id of ["rvSet", "rvKz", "rvTf", "rvDone"]) $(id).addEventListener("change", paintList);

  fetch("/api/lab/review", { cache: "no-store" }).then((r) => r.json()).then((d) => {
    data = d;
    if (!data.setups.length) { $("rvCount").textContent = "No sample yet: run node cockpit/tools/review-sample.js"; return; }
    paintList();
    const first = filtered()[0];
    if (first) select(first.id);
  }).catch(() => { $("rvCount").textContent = "The review data could not be loaded."; });
})();
