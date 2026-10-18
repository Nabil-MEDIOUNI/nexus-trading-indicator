// Reports (D92, docs/cockpit.md 0.11 E): what the trader's own trades with a result say, in R. The evaluation meter, the equity
// curve with the drawdown under it, the spread of results, each setup's record and the trades themselves (the table view of
// every chart). Every part says how many trades it rests on; under 30 it says that is too few to judge. The numbers come from
// engine/reports.js; the charts are plain SVG, one blue for the curve and blue and red for wins and losses (validated pair).
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); // D105
  const NS = "http://www.w3.org/2000/svg";
  const C = { line: "#0b5cad", win: "#2a78d6", loss: "#d03b3b", grid: "#e9ecf0", axis: "#5b6474", zero: "#c5cad3", surface: "#ffffff" };
  const KEY = "nexusReportsSource";
  let all = [], source = "review", loaded = false;
  try { source = localStorage.getItem(KEY) === "journal" ? "journal" : "review"; } catch (e) { /* storage blocked */ }
  const Rs = (x, plus = true) => (x == null ? "" : `${plus && x > 0 ? "+" : ""}${Math.round(x * 100) / 100}R`);
  const pct = (x) => (x == null ? "" : `${Math.round(x * 100)}%`);
  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const when = (ms) => (ms ? berlin.format(new Date(ms)) : "");

  function sampleNote(n) {
    const M = NexusReports.SAMPLE_MIN;
    return n >= M ? `${n} trades` : `${n} trade${n === 1 ? "" : "s"}: too few to judge (${M} at least)`;
  }
  function tile(label, value, sub, extra) { return `<div class="rp-tile"><p class="rp-k">${label}</p><p class="rp-v">${value}</p>${sub ? `<p class="rp-sub">${sub}</p>` : ""}${extra || ""}</div>`; }

  function niceStep(span) { const raw = span / 4, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; }
  function el(tag, attrs, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function text(parent, x, y, s, attrs) { const t = el("text", Object.assign({ x, y, fill: C.axis, "font-size": 11 }, attrs || {}), parent); t.textContent = s; return t; }

  // the equity curve in R by trade number, and under it how far each point stands below its peak
  function drawEquity(box, eq) {
    box.textContent = "";
    const W = Math.max(280, box.clientWidth), Hh = 200, Hd = 64, padL = 44, padR = 12, padT = 10, gap = 18;
    const svg = el("svg", { width: W, height: Hh + gap + Hd + 22, role: "img", "aria-label": `The equity curve in R over ${eq.length} trades, and the drawdown under it` }, box);
    const xs = (n) => padL + (eq.length <= 1 ? (W - padL - padR) / 2 : ((n - 1) / (eq.length - 1)) * (W - padL - padR));
    const lo = Math.min(0, ...eq.map((x) => x.cum)), hi = Math.max(0, ...eq.map((x) => x.cum)), st = niceStep(hi - lo || 1);
    const yMin = Math.floor(lo / st) * st, yMax = Math.ceil(hi / st) * st || st;
    const ys = (v) => padT + (1 - (v - yMin) / (yMax - yMin)) * (Hh - padT);
    for (let v = yMin; v <= yMax + 1e-9; v += st) { el("line", { x1: padL, x2: W - padR, y1: ys(v), y2: ys(v), stroke: v === 0 ? C.zero : C.grid, "stroke-width": 1 }, svg); text(svg, padL - 6, ys(v) + 4, `${Math.round(v * 100) / 100}R`, { "text-anchor": "end" }); }
    if (eq.length > 1) el("polyline", { points: eq.map((x) => `${xs(x.n)},${ys(x.cum)}`).join(" "), fill: "none", stroke: C.line, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
    if (eq.length <= 80) for (const x of eq) el("circle", { cx: xs(x.n), cy: ys(x.cum), r: 4, fill: C.line, stroke: C.surface, "stroke-width": 2 }, svg);
    // the drawdown, its own small chart on the same trades
    const dMin = Math.min(-0.5, NexusReports.maxDrawdown(eq)), y0 = Hh + gap, yd = (v) => y0 + (v / dMin) * Hd;
    el("line", { x1: padL, x2: W - padR, y1: y0, y2: y0, stroke: C.zero }, svg);
    text(svg, padL - 6, y0 + 4, "0R", { "text-anchor": "end" }); text(svg, padL - 6, y0 + Hd + 4, `${Math.round(dMin * 100) / 100}R`, { "text-anchor": "end" });
    if (eq.length > 1) el("polygon", { points: [`${xs(1)},${y0}`, ...eq.map((x) => `${xs(x.n)},${yd(x.dd)}`), `${xs(eq.length)},${y0}`].join(" "), fill: "rgba(208,59,59,0.18)", stroke: C.loss, "stroke-width": 1.5 }, svg);
    text(svg, padL, y0 - 5, "Drawdown from the peak", { "font-size": 11 });
    const step = eq.length > 20 ? Math.ceil(eq.length / 10) : 1;
    for (const x of eq) if ((x.n - 1) % step === 0 || x.n === eq.length) text(svg, xs(x.n), Hh + gap + Hd + 16, String(x.n), { "text-anchor": "middle" });
    // the crosshair: the nearest trade, its numbers in the readout
    const hair = el("line", { y1: padT, y2: Hh + gap + Hd, stroke: C.axis, "stroke-width": 1, "stroke-dasharray": "3 3", visibility: "hidden" }, svg);
    const tip = $("rpTip");
    svg.addEventListener("pointermove", (e) => {
      const r = svg.getBoundingClientRect(), px = e.clientX - r.left;
      let best = eq[0]; for (const x of eq) if (Math.abs(xs(x.n) - px) < Math.abs(xs(best.n) - px)) best = x;
      hair.setAttribute("x1", xs(best.n)); hair.setAttribute("x2", xs(best.n)); hair.setAttribute("visibility", "visible");
      show(tip, e, [["Trade " + best.n, best.name || "No name"], [Rs(best.R), "this trade"], [Rs(best.cum), "in total"], [Rs(best.dd, false), "below the peak"], [when(best.exitAt), "closed"]]);
    });
    svg.addEventListener("pointerleave", () => { hair.setAttribute("visibility", "hidden"); tip.hidden = true; });
  }

  // the spread of results in R: bars from one baseline, red where the trade lost, blue where it won
  function drawHistogram(box, bins) {
    box.textContent = "";
    const W = Math.max(260, box.clientWidth), H = 170, padL = 28, padB = 34, padT = 14, max = Math.max(1, ...bins.map((b) => b.n));
    const svg = el("svg", { width: W, height: H, role: "img", "aria-label": "The spread of results in R, in steps of 0.5R" }, box);
    const slot = (W - padL - 8) / bins.length, bw = Math.min(24, slot - 4), ys = (n) => H - padB - (n / max) * (H - padB - padT);
    el("line", { x1: padL, x2: W - 8, y1: H - padB, y2: H - padB, stroke: C.zero }, svg);
    text(svg, padL - 6, ys(max) + 4, String(max), { "text-anchor": "end" }); text(svg, padL - 6, H - padB + 4, "0", { "text-anchor": "end" });
    const tip = $("rpTip");
    bins.forEach((b, k) => {
      const x = padL + k * slot + (slot - bw) / 2, h = (b.n / max) * (H - padB - padT), col = b.hi <= 0 ? C.loss : C.win;
      if (b.n) {
        const y = H - padB - h, r = Math.min(4, h / 2);
        el("path", { d: `M${x},${H - padB} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${H - padB} Z`, fill: col }, svg);
        text(svg, x + bw / 2, y - 4, String(b.n), { "text-anchor": "middle", fill: "#14171f" });
      }
      if (k % 2 === 0 || k === bins.length - 1) text(svg, x + bw / 2, H - padB + 14, `${b.lo}`, { "text-anchor": "middle" });
      const hit = el("rect", { x: padL + k * slot, y: padT, width: slot, height: H - padB - padT, fill: "transparent", tabindex: 0, role: "img", "aria-label": `${b.label}: ${b.n} trade${b.n === 1 ? "" : "s"}` }, svg);
      const on = (e) => show(tip, e, [[String(b.n), b.n === 1 ? "trade" : "trades"], [b.label, ""]]);
      hit.addEventListener("pointermove", on); hit.addEventListener("focus", (e) => on({ clientX: hit.getBoundingClientRect().left, clientY: hit.getBoundingClientRect().top }));
      hit.addEventListener("pointerleave", () => { tip.hidden = true; }); hit.addEventListener("blur", () => { tip.hidden = true; });
    });
    text(svg, W - 8, H - 6, "R per trade", { "text-anchor": "end" });
  }

  function show(tip, e, rows) { // the readout: values lead, labels follow; built with textContent
    tip.textContent = "";
    for (const [v, l] of rows) { const p = document.createElement("p"); const b = document.createElement("b"); b.textContent = v; p.appendChild(b); if (l) p.appendChild(document.createTextNode(" " + l)); tip.appendChild(p); }
    tip.hidden = false;
    const W = tip.offsetWidth, x = Math.min(window.innerWidth - W - 12, e.clientX + 14);
    tip.style.left = `${x}px`; tip.style.top = `${e.clientY + 14}px`;
  }

  function render() {
    const body = $("reportsBody"); if (!body) return;
    const trades = all.filter((t) => t.source === source);
    const s = NexusReports.summary(trades), ev = NexusReports.evaluation(trades), eq = NexusReports.equity(trades);
    const seg = `<div class="seg rp-src" role="group" aria-label="Which trades">${[["review", "Reviewed trades"], ["journal", "Journal"]].map(([k, t]) => `<button type="button" data-src="${k}" aria-pressed="${k === source}">${t}</button>`).join("")}</div>`;
    const head = `<div class="rp-head"><h2>Statistics</h2>${seg}<p class="rp-n${s.enough ? "" : " few"}" id="rpN">${loaded ? sampleNote(s.n) : "Reading your trades"}</p></div>`;
    if (!loaded) { body.innerHTML = head; return; }
    if (!s.n) {
      body.innerHTML = head + `<div class="rp-empty"><p>No ${source === "review" ? "reviewed" : "journal"} trade with a result yet.</p><p class="k">${source === "review" ? "A reviewed trade gets its result when you lock its position in the Review." : "A journal trade gets its result when it closes at its stop or target."}</p></div>` + nextHtml();
      return;
    }
    const bar = `<div class="rp-gauge" role="img" aria-label="${Math.round(ev.progress * 100)} percent of the way to +10R"><span style="width:${Math.round(ev.progress * 100)}%"></span></div>`;
    body.innerHTML = head
      + `<div class="rp-tiles">`
      + tile("Evaluation", `${Rs(ev.totalR)} <span class="rp-of">of +10R</span>`, ev.passed ? "The target is reached" : `${Rs(ev.toPass, false)} to go`, bar)
      + tile("Above the floor", `${Rs(ev.aboveFloor, false)}`, ev.failed ? "Below the static -6R floor" : "The static floor is -6R from the start")
      + tile("Today", `${Rs(ev.todayR)}`, ev.dayStopped ? "The day's 1R stop is reached: no new trade today" : `${Rs(ev.todayLeft, false)} left of the 1R daily stop`)
      + tile("Record", `${pct(s.winRate)} <span class="rp-of">won</span>`, `${Rs(s.expectancy)} a trade on average, ${s.n} trade${s.n === 1 ? "" : "s"}`)
      + `</div>`
      + `<div class="rp-grid">`
      + `<section class="rp-card rp-wide"><div class="rp-card-h"><h3>The equity curve in R</h3><p class="k">${sampleNote(s.n)}. By trade, in the order they closed. Deepest drawdown ${Rs(NexusReports.maxDrawdown(eq), false)}.</p></div><div class="rp-chart" id="rpEquity"></div></section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>The spread of results</h3><p class="k">Losses at -1R mean the stop held. Below it is an execution break.</p></div><div class="rp-chart" id="rpHist"></div></section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>By setup, beside its backtest</h3><p class="k">Each setup's record, and under it what the same setup did in Found (the research's trades, replayed on the candles). Under 30 trades a number says little.</p></div>${setupTable(trades)}</section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>By killzone</h3><p class="k">The session the trade was entered in, New York clock.</p></div>${keyTable(NexusReports.byKillzone(trades), "Killzone")}</section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>By coin</h3></div>${keyTable(NexusReports.byCoin(trades), "Coin")}</section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>By timeframe</h3></div>${keyTable(NexusReports.byTimeframe(trades), "Timeframe")}</section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>By weekday</h3><p class="k">The Berlin day the trade was entered.</p></div>${keyTable(NexusReports.byWeekday(trades), "Day")}</section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>After a loss</h3><p class="k">How the trade right after a losing one went. A record worse than the whole says the loss changed the way you traded.</p></div>${afterLossHtml(trades, s)}</section>`
      + (source === "journal" ? `<section class="rp-card"><div class="rp-card-h"><h3>What each mistake cost</h3><p class="k">The Journal's mistakes tags, the trades that carry each, their R.</p></div>${keyTable(NexusReports.byMistake(trades), "Mistake", "No mistake tagged yet. Tag them in Add trade or when you edit a trade.")}</section>` : "")
      + `</div>`
      + tradesTable(eq) + nextHtml();
    drawEquity($("rpEquity"), eq); drawHistogram($("rpHist"), NexusReports.histogram(trades));
  }
  // D143: the setups' records in Found (the backtest), read once, beside the live ones
  let found = null;
  async function loadFound() { try { found = ((await (await fetch("/api/lab/setups", { cache: "no-store" })).json()).setups || []); } catch (e) { found = []; } }
  const stem = (s) => String(s || "").toLowerCase().replace(/,\s*target.*$/, "");
  function foundOf(name) { if (!found) return null; const low = String(name || "").toLowerCase(); return found.find((x) => x.name.toLowerCase() === low && x.found.n) || found.find((x) => stem(x.name) === stem(name) && x.found.n) || null; }
  function setupTable(trades) {
    const rows = NexusReports.bySetup(trades).map((x) => {
      const f = foundOf(x.name);
      return `<tr><th scope="row">${esc(x.name)}${x.enough ? "" : ' <span class="rp-few">few</span>'}</th><td class="num">${x.n}</td><td class="num">${pct(x.winRate)}</td><td class="num">${Rs(x.avgR)}</td><td class="num">${Rs(x.totalR)}</td></tr>`
        + (f ? `<tr class="rp-back"><th scope="row"><span class="k">In Found: ${esc(f.name)}</span></th><td class="num">${f.found.n}</td><td class="num">${f.found.n ? pct(f.found.won / f.found.n) : ""}</td><td class="num">${Rs(f.found.avgR)}</td><td class="num">${Rs(f.found.totalR)}</td></tr>` : "");
    }).join("");
    return `<table class="rp-table"><thead><tr><th scope="col">Setup</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Won</th><th scope="col" class="num">Average</th><th scope="col" class="num">Total</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  function keyTable(list, label, empty) {
    if (!list.length) return `<p class="k">${esc(empty || "Nothing yet.")}</p>`;
    const rows = list.map((x) => `<tr><th scope="row">${esc(x.name)}${x.enough ? "" : ' <span class="rp-few">few</span>'}</th><td class="num">${x.n}</td><td class="num">${pct(x.winRate)}</td><td class="num">${Rs(x.avgR)}</td><td class="num">${Rs(x.totalR)}</td></tr>`).join("");
    return `<table class="rp-table"><thead><tr><th scope="col">${esc(label)}</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Won</th><th scope="col" class="num">Average</th><th scope="col" class="num">Total</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  function afterLossHtml(trades, whole) {
    const a = NexusReports.afterLoss(trades);
    if (!a.n) return '<p class="k">No trade after a loss yet.</p>';
    return `<table class="rp-table"><thead><tr><th scope="col"></th><th scope="col" class="num">Trades</th><th scope="col" class="num">Won</th><th scope="col" class="num">Average</th></tr></thead><tbody><tr><th scope="row">After a loss</th><td class="num">${a.n}</td><td class="num">${pct(a.winRate)}</td><td class="num">${Rs(a.expectancy)}</td></tr><tr><th scope="row">All trades</th><td class="num">${whole.n}</td><td class="num">${pct(whole.winRate)}</td><td class="num">${Rs(whole.expectancy)}</td></tr></tbody></table>`;
  }
  function tradesTable(eq) {
    const rows = [...eq].reverse().map((x) => `<tr><td class="num">${x.n}</td><td>${esc(when(x.exitAt))}</td><td>${esc(x.name || "No name")}</td><td class="num ${x.R > 0 ? "up" : x.R < 0 ? "down" : ""}">${Rs(x.R)}</td><td class="num">${Rs(x.cum)}</td></tr>`).join("");
    return `<section class="rp-card rp-trades"><div class="rp-card-h"><h3>The trades</h3><p class="k">The numbers of every chart above, newest first.</p></div><table class="rp-table"><thead><tr><th scope="col" class="num">#</th><th scope="col">Closed</th><th scope="col">Setup</th><th scope="col" class="num">R</th><th scope="col" class="num">Total</th></tr></thead><tbody>${rows}</tbody></table></section>`;
  }
  function nextHtml() {
    return `<section class="rp-next"><h3>Coming next</h3><ul><li>Rule adherence over time, from each trade's checklist</li><li>A calendar of days in R</li><li>How far each trade went for and against you before it closed</li></ul></section>`;
  }
  async function load() {
    await loadFound();
    try { const r = await fetch("/api/reports/trades", { cache: "no-store" }); all = (await r.json()).trades || []; } catch (e) { all = []; }
    loaded = true; render();
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest(".rp-src [data-src]"); if (!b) return;
    source = b.dataset.src; try { localStorage.setItem(KEY, source); } catch (err) { /* storage blocked */ } render();
  });
  let resizeT = 0;
  window.addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(() => { const t = $("reportsTab"); if (t && !t.hidden && loaded) render(); }, 150); });
  root.ReportsView = { show() { render(); load(); } };
})(window);
