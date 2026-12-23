// Statistics: what the trades with a result say, in R: the forward test (the detector's closed trades) or the
// trader's reviews, and each setup family's forward record beside its backtest (/api/setups/records), the most trusted first. The evaluation meter, the equity
// curve with the drawdown under it, the spread of results and the record by year, killzone, coin, timeframe and weekday (the
// setups are the records table, the trades are on Forward and Backtest). Every part says how many trades it rests on; under 30 it says that is too few to judge. The numbers come from
// engine/statistics.js; the charts are plain SVG, one blue for the curve and blue and red for wins and losses (validated pair).
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const NS = "http://www.w3.org/2000/svg";
  const C = { line: "#0b5cad", win: "#2a78d6", loss: "#d03b3b", grid: "#e9ecf0", axis: "#5b6474", zero: "#c5cad3", surface: "#ffffff" };
  const KEY = "nexusReportsSource";
  let all = [], source = "system", loaded = false, fams = [];
  try { const k = localStorage.getItem(KEY); source = ["forward", "backtest", "system"].includes(k) ? k : "system"; } catch (e) { /* storage blocked */ }
  const Rs = (x, plus = true) => (x == null ? "" : `${plus && x > 0 ? "+" : ""}${Math.round(x * 100) / 100}R`);
  // in a table every result has two decimals, so the points of a column stand under each other
  const Rt = (x) => { if (x == null) return ""; const v = Math.round(x * 100) / 100; return `${v > 0 ? "+" : ""}${(v || 0).toFixed(2)}R`; };
  const pct = (x) => (x == null ? "" : `${Math.round(x * 100)}%`);
  const berlin = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const when = (ms) => (ms ? berlin.format(new Date(ms)) : "");

  function sampleNote(n) {
    const M = NexusStatistics.SAMPLE_MIN;
    return n >= M ? `${n} trades` : `${n} trade${n === 1 ? "" : "s"}: too few to judge (${M} at least)`;
  }
  function tile(label, value, sub, extra) { return `<div class="rp-tile"><p class="rp-k">${label}</p><p class="rp-v">${value}</p>${sub ? `<p class="rp-sub">${sub}</p>` : ""}${extra || ""}</div>`; }

  function niceStep(span) { const raw = span / 4, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; }
  function el(tag, attrs, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function text(parent, x, y, s, attrs) { const t = el("text", Object.assign({ x, y, fill: C.axis, "font-size": 11 }, attrs || {}), parent); t.textContent = s; return t; }

  // the equity curve in R by trade number, and under it how far each point stands below its peak
  function drawEquity(box, eq) {
    box.textContent = "";
    const W = Math.max(280, box.clientWidth), Hh = 200, Hd = 64, padL = 50, padR = 12, padT = 10, gap = 34; // the curve's lowest label clear of the drawdown's
    const svg = el("svg", { width: W, height: Hh + gap + Hd + 22, role: "img", "aria-label": `The equity curve in R over ${eq.length} trades, and the drawdown under it` }, box);
    const xs = (n) => padL + (eq.length <= 1 ? (W - padL - padR) / 2 : ((n - 1) / (eq.length - 1)) * (W - padL - padR));
    const lo = Math.min(0, ...eq.map((x) => x.cum)), hi = Math.max(0, ...eq.map((x) => x.cum)), st = niceStep(hi - lo || 1);
    const yMin = Math.floor(lo / st) * st, yMax = Math.ceil(hi / st) * st || st;
    const ys = (v) => padT + (1 - (v - yMin) / (yMax - yMin)) * (Hh - padT);
    for (let v = yMin; v <= yMax + 1e-9; v += st) { el("line", { x1: padL, x2: W - padR, y1: ys(v), y2: ys(v), stroke: v === 0 ? C.zero : C.grid, "stroke-width": 1 }, svg); text(svg, padL - 6, ys(v) + 4, `${Math.round(v * 100) / 100}R`, { "text-anchor": "end" }); }
    if (eq.length > 1) el("polyline", { points: eq.map((x) => `${xs(x.n)},${ys(x.cum)}`).join(" "), fill: "none", stroke: C.line, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
    if (eq.length <= 80) for (const x of eq) el("circle", { cx: xs(x.n), cy: ys(x.cum), r: 4, fill: C.line, stroke: C.surface, "stroke-width": 2 }, svg);
    // the drawdown, its own small chart on the same trades
    const dMin = Math.min(-0.5, NexusStatistics.maxDrawdown(eq)), y0 = Hh + gap, yd = (v) => y0 + (v / dMin) * Hd;
    el("line", { x1: padL, x2: W - padR, y1: y0, y2: y0, stroke: C.zero }, svg);
    text(svg, padL - 6, y0 + 4, "0R", { "text-anchor": "end" }); text(svg, padL - 6, y0 + Hd + 4, `${Math.round(dMin * 100) / 100}R`, { "text-anchor": "end" });
    if (eq.length > 1) el("polygon", { points: [`${xs(1)},${y0}`, ...eq.map((x) => `${xs(x.n)},${yd(x.dd)}`), `${xs(eq.length)},${y0}`].join(" "), fill: "rgba(208,59,59,0.18)", stroke: C.loss, "stroke-width": 1.5 }, svg);
    text(svg, padL, y0 - 5, "Drawdown from the peak", { "font-size": 11 });
    // ten labels at most, and one every 56px at least: on a phone ten ran into each other (2026-11-08)
    const room = Math.max(2, Math.floor((W - padL - padR) / 56)), step = eq.length > Math.min(20, room) ? Math.ceil(eq.length / Math.min(10, room)) : 1;
    // the last label ends at the chart's edge (centred, half of it was cut), a regular one too near it is left out
    for (const x of eq) {
      const last = x.n === eq.length;
      if (!last && ((x.n - 1) % step !== 0 || (eq.length > 1 && xs(eq.length) - xs(x.n) < 48))) continue;
      text(svg, xs(x.n), Hh + gap + Hd + 16, String(x.n), { "text-anchor": last && eq.length > 1 ? "end" : "middle" });
    }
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
    const max = Math.max(1, ...bins.map((b) => b.n)), W = Math.max(260, box.clientWidth), H = 170, padL = 14 + 7 * String(max).length, padB = 34, padT = 14; // room for the biggest count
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

  // three sources: the forward test (the live system's closed trades), the backtest (the program's trades) and the System
  // (both together, by the time they closed). The trader's reviews are judged in the review, not here.
  // the trader: "System first, then forward test, then backtest ... I'm not sure what statistics is doing, I don't want
  // confusion": the order, and one line that says which trades are counted
  const SOURCES = [["system", "System"], ["forward", "Forward test"], ["backtest", "Backtest"]];
  // the page's empty texts, each written once: a view with no trade as the one empty state (ui-kit.js emptyState), a card
  // with nothing in it as a short line (ui-kit.js emptyLine)
  const EMPTY = {
    failed: { icon: "alert", title: "The trades did not load", text: "The server gave no answer. Nothing is lost, the trades are kept on this computer.", action: { label: "Try again", attr: "data-statistics-retry" } },
    system: { icon: "stats", title: "No trade yet", text: "The backtest's trades and the forward test's closed trades are measured here." },
    forward: { icon: "stats", title: "No forward trade has closed yet", text: "Each trade the detector closes live is measured here." },
    backtest: { icon: "stats", title: "No backtest trade yet", text: "The backtest's trades are measured here once they come in." },
    style: { icon: "filter", title: "No trade of this style", text: "Any style shows every trade of this view." },
    card: "No trade yet",
    afterLoss: "No trade after a loss yet",
  };
  const SAYS = { system: "Every trade the system took: the backtest until the forward test began, then the live forward test.", forward: "The trades the system took live since the detector started.", backtest: "The trades the setups found on the last 4 years of candles." };
  // the backtest's four years reach the forward test's days, the same trades of one engine: the System view takes the
  // backtest before the forward test's first trade and the forward test from it, so no day is counted twice
  // the style filter: the trades of one style label (engine/holding-style.js: how long a trade was held), or every trade
  let style = "";
  const styleOf = (t) => NexusHoldingStyle.of(t.entryTime, t.exitAt);
  const mine = () => (style ? all.filter((t) => styleOf(t) === style) : all), famsMine = () => fams;
  const forwardFrom = (list) => list.reduce((m, t) => (t.source === "forward" && Number.isFinite(t.entryTime) && t.entryTime < m ? t.entryTime : m), Infinity);
  const pick = () => {
    const list = mine();
    if (source !== "system") return list.filter((t) => t.source === source);
    const from = forwardFrom(list);
    return list.filter((t) => t.source === "forward" || (t.source === "backtest" && !(t.entryTime >= from)));
  };
  function skeleton(head) {
    const bar = (w, h = 10) => `<span class="skel-bar" style="width:${w}%;height:${h}px"></span>`;
    // the trader: "make sure all skeletons apply to what the page layout has": the tiles' own labels (known before the data,
    // so a label of two lines wraps as it will), grey where the numbers come, each line as tall as its text
    const inl = (w) => `<span class="skel-bar skel-in" style="width:${w}%"></span>`, labels = ["Total", "Won", "Average", "Profit factor", "Drawdown", "Losing run", "Quality"];
    // the System view's tiles hold the backtest and the forward value side by side: its skeleton has the same two columns
    const two = source === "system", side = (w) => `<span><i>${w}</i><span>${inl(60)}</span></span>`; // each bar on a line of its own, as tall as the text
    const val = (i) => (two ? `<span class="rp-vs">${side("Backtest")}${side("Forward")}</span>` : inl(55));
    const sub = (i) => (two ? null : i === 6 ? `${inl(90)}<br>${inl(60)}` : inl(60));
    return head + `<div class="rp-tiles${two ? " rp-tiles-vs" : ""}" aria-busy="true">${labels.map((l, i) => tile(l + (i > 2 ? '<span class="info-i skel-i" aria-hidden="true"></span>' : ""), val(i), sub(i))).join("")}</div>`
      + `<section class="rp-card rp-records"><div class="rp-card-h">${bar(30, 14)}</div>${Array.from({ length: 6 }, () => `<div style="padding:10px 0">${bar(100)}</div>`).join("")}</section>`;
  }
  function render() {
    const body = $("statisticsBody"); if (!body) return;
    const trades = pick();
    const s = NexusStatistics.summary(trades), eq = NexusStatistics.equity(trades);
    const noAnswer = !!failed && !all.length; // nothing was ever read: never "no trade yet"
    const seg = `<div class="seg rp-src" role="group" aria-label="Which trades">${SOURCES.map(([k, t]) => `<button type="button" data-src="${k}" aria-pressed="${k === source}">${t}</button>`).join("")}</div><select id="rpStyle" class="rp-style" aria-label="Style" data-tip="By how long a trade was held"><option value="">Any style</option>${NexusHoldingStyle.KEYS.map((k) => `<option value="${k}"${k === style ? " selected" : ""}>${NexusHoldingStyle.name(k)}</option>`).join("")}</select>`;
    // the trader: "I'm not sure on how many years you are backtesting, it should be visible": the period the trades span
    const ts = trades.map((t) => t.entryTime || t.entryAt || t.exitAt).filter(Number.isFinite), d0 = ts.length ? Math.min(...ts) : null, d1 = ts.length ? Math.max(...ts) : null;
    const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", year: "numeric" });
    const yrs = d0 != null ? (d1 - d0) / (365.25 * 864e5) : 0;
    const span = d0 != null ? ` <span class="rp-span" id="rpSpan">${yrs >= 1 ? `${yrs.toFixed(1)} years` : ((n) => `${n} day${n === 1 ? "" : "s"}`)(Math.max(1, Math.round((d1 - d0) / 864e5)))}: ${dayFmt.format(new Date(d0))} to ${dayFmt.format(new Date(d1))}</span>` : "";
    const head = pageHead("Statistics", `<span id="rpSays">${SAYS[source]}${loaded ? span : ' <span class="rp-span"><span class="skel-bar skel-in" style="width:250px"></span></span>'}</span>`)
      + `<div class="rp-ctl">${seg}<p class="rp-n${s.enough ? "" : " few"}" id="rpN">${noAnswer ? "" : loaded ? sampleNote(s.n) : '<span class="skel-bar skel-in" style="width:80px"></span>'}</p></div>`;
    if (!loaded) { body.innerHTML = skeleton(head); return; }
    if (noAnswer) { body.innerHTML = head + emptyState(EMPTY.failed); return; }
    if (!s.n) {
      body.innerHTML = head + emptyState(EMPTY[style ? "style" : source] || EMPTY.system) + edgeHtml();
      return;
    }
    // the System view sets the backtest and the forward test side by side in every tile, so the two can be compared
    const bt = trades.filter((t) => t.source === "backtest"), fw = trades.filter((t) => t.source === "forward"), two = source === "system";
    const M = (ts) => { const x = NexusStatistics.summary(ts), e = NexusStatistics.equity(ts); return { x, pf: NexusStatistics.profitFactor(ts), q: NexusStatistics.sqn(ts), dd: NexusStatistics.maxDrawdown(e), run: NexusStatistics.longestLosingRun(ts) }; };
    const mall = M(trades), mb = two ? M(bt) : null, mf = two ? M(fw) : null;
    const vs = (f) => `<span class="rp-vs"><span><i>Backtest</i>${bt.length ? f(mb) : "-"}</span><span><i>Forward</i>${fw.length ? f(mf) : "-"}</span></span>`;
    const V = (f, sub) => (two ? [vs(f), null] : [f(mall), sub ? sub(mall) : null]);
    const T = (label, [v, sub]) => tile(label, v, sub);
    const tilesHtml = T("Total", V((m) => Rs(m.x.totalR), (m) => `${m.x.n} trade${m.x.n === 1 ? "" : "s"}`))
      + T("Won", V((m) => `${pct(m.x.winRate)}`, (m) => `${m.x.wins} of ${m.x.n}`))
      + T("Average", V((m) => Rs(m.x.expectancy), () => "a trade"))
      + T(`Profit factor<button type="button" class="info-i" data-tip="The R won divided by the R lost. Above 1 the trades won more R than they lost." aria-label="The R won divided by the R lost. Above 1 the trades won more R than they lost."><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button>`, V((m) => (m.pf == null ? "No loss" : m.pf.toFixed(2)), () => "won R over lost R"))
      + T(`Drawdown<button type="button" class="info-i" data-tip="The largest fall of the equity curve from a peak to a later low, in R." aria-label="The largest fall of the equity curve from a peak to a later low, in R."><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button>`, V((m) => Rs(m.dd, false), () => "from a peak"))
      + T(`Losing run<button type="button" class="info-i" data-tip="The most losses in a row." aria-label="The most losses in a row."><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button>`, V((m) => `${m.run}`, () => "losses in a row"))
      + T(`Quality<button type="button" class="info-i" data-tip="Van Tharp's System Quality Number: the average R over its spread, times the square root of the number of trades (up to 100)." aria-label="Van Tharp's System Quality Number: the average R over its spread, times the square root of the number of trades (up to 100)."><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button>`, V((m) => (m.q ? `${m.q.value.toFixed(2)}` : two ? "-" : "None yet"), (m) => (m.q ? "SQN" : "Two trades at least")));
    body.innerHTML = head
      + `<div class="rp-tiles${two ? " rp-tiles-vs" : ""}">`
      + tilesHtml
      + `</div>`
      + edgeHtml()
      // the trader: "I don't like big tables with a big gap ... the cards are too big": the curve and the spread side by side,
      // the short tables three to a row and never stretched to their neighbour's height. The setups are the records table above
      // (By setup said it again) and the trades are on Forward and Backtest (the list of 200 here said them again).
      // the trader: "Text is overlapping, cards are small, tables are so big. There's so much space in between": the curve
      // the full width, the spread and the short tables in columns, each card its own height (no row stretches it)
      + `<div class="rp-grid rp-grid-1">`
      + `<section class="rp-card"><div class="rp-card-h"><h3>The equity curve in R</h3><p class="k">${source === "system" ? "By the time each trade closed" : "In the order the trades closed"}</p></div><div class="rp-chart" id="rpEquity"></div></section>`
      + `</div><div class="rp-flow">`
      + `<section class="rp-card"><div class="rp-card-h"><h3>The spread of results</h3></div><div class="rp-chart" id="rpHist"></div></section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>By year</h3></div>${keyTable(NexusStatistics.byYear(trades), "Year")}</section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>By timeframe</h3></div>${keyTable(NexusStatistics.byTimeframe(trades), "Timeframe")}</section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>After a loss</h3><p class="k">The trade after each loss</p></div>${afterLossHtml(trades, s)}</section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>By killzone</h3></div>${keyTable(NexusStatistics.byKillzone(trades), "Killzone")}</section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>By weekday</h3></div>${keyTable(NexusStatistics.byWeekday(trades), "Day")}</section>`
      + `<section class="rp-card"><div class="rp-card-h"><h3>By coin</h3></div>${keyTable(NexusStatistics.byCoin(trades), "Coin")}</section>`
      + `</div>`;
    drawEquity($("rpEquity"), eq); drawHistogram($("rpHist"), NexusStatistics.histogram(trades));
  }
  function keyTable(list, label, empty) {
    if (!list.length) return emptyLine(empty || EMPTY.card);
    const rows = list.map((x) => `<tr><th scope="row">${esc(x.name)}${x.enough ? "" : ' <span class="rp-few">few</span>'}</th><td class="num">${x.n}</td><td class="num">${pct(x.winRate)}</td><td class="num">${Rt(x.avgR)}</td><td class="num">${Rt(x.totalR)}</td></tr>`).join("");
    return `<table class="rp-table rp-key"><thead><tr><th scope="col">${esc(label)}</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Won</th><th scope="col" class="num">Average</th><th scope="col" class="num">Total</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  function afterLossHtml(trades, whole) {
    const a = NexusStatistics.afterLoss(trades);
    if (!a.n) return emptyLine(EMPTY.afterLoss);
    return `<table class="rp-table rp-key rp-key3"><thead><tr><th scope="col"><span class="sr">Which trades</span></th><th scope="col" class="num">Trades</th><th scope="col" class="num">Won</th><th scope="col" class="num">Average</th></tr></thead><tbody><tr><th scope="row">After a loss</th><td class="num">${a.n}</td><td class="num">${pct(a.winRate)}</td><td class="num">${Rt(a.expectancy)}</td></tr><tr><th scope="row">All trades</th><td class="num">${whole.n}</td><td class="num">${pct(whole.winRate)}</td><td class="num">${Rt(whole.expectancy)}</td></tr></tbody></table>`;
  }
  // each family, its forward record beside its backtest, the most trusted first: does the edge hold live?
  // grouped under Backtest and Forward, the order is the rank (the trusted first), a hyphen where there is no trade, the
  // first ten and a button for all (the trader: "the content feels like it's pushed from the side ... taking so much space")
  let recordsAll = false;
  function edgeHtml() {
    const fams = famsMine();
    if (!fams.length) return "";
    const nil = (c) => `<td class="num k${c}">-</td>`;
    const cell = (p) => (p.n ? `<td class="num grp">${p.n}</td><td class="num">${pct(p.win)}</td><td class="num">${Rt(p.R / p.n)}</td>` : nil(" grp") + nil("") + nil(""));
    const gap = (f) => { if (!f.forward.n || !f.backtest.n) return nil(" grp"); const d = Math.round(100 * (f.forward.win - f.backtest.win)); return `<td class="num grp ${d >= 0 ? "up" : "down"}">${d > 0 ? "+" : ""}${d}</td>`; };
    const shown = recordsAll ? fams : fams.slice(0, 10);
    const rows = shown.map((f) => `<tr><th scope="row">${esc(f.family)}</th>${cell(f.backtest)}${cell(f.forward)}${gap(f)}</tr>`).join("");
    const sub = `<th scope="col" class="num grp">Trades</th><th scope="col" class="num">Won</th><th scope="col" class="num">Average</th>`;
    const more = fams.length > 10 ? `<div class="rp-more"><button type="button" class="btn plain sm" data-records-all>${recordsAll ? "Show the first 10" : `Show all ${fams.length} families`}</button></div>` : "";
    return `<section class="rp-card rp-records"><div class="rp-card-h"><h3>Each family, backtest and forward</h3><p class="k">The most trusted first. Difference: the forward win rate minus the backtest's, in points.</p></div><div class="tbl-wrap"><table class="rp-table rp-records-t"><thead><tr class="rp-groups"><th scope="col" rowspan="2">Setup family</th><th scope="colgroup" colspan="3" class="grp">Backtest</th><th scope="colgroup" colspan="3" class="grp">Forward</th><th scope="col" rowspan="2" class="num grp">Difference<button type="button" class="info-i" data-tip="The forward win rate minus the backtest win rate, in points." aria-label="The forward win rate minus the backtest win rate, in points."><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-info"/></svg></button></th></tr><tr>${sub}${sub}</tr></thead><tbody>${rows}</tbody></table></div>${more}</section>`;
  }
  // a failed answer keeps what was shown and says so (it used to show an empty page of no trades)
  let failed = "";
  async function load() {
    failed = "";
    try { const r = await fetch("/api/statistics/trades", { cache: "no-store" }); if (!r.ok) throw new Error(`the server answered ${r.status}`); all = (await r.json()).trades || []; } catch (e) { failed = `The trades could not be loaded (${e.message}). What is shown is the last answer.`; }
    try { const r = await fetch("/api/setups/records", { cache: "no-store" }); if (!r.ok) throw new Error(`the server answered ${r.status}`); fams = (await r.json()).families || []; } catch (e) { failed = failed || `The families could not be loaded (${e.message}).`; }
    loaded = true; render();
    const body = $("statisticsBody");
    if (failed && body && all.length) body.insertAdjacentHTML("afterbegin", `<p class="load-fail" role="alert">${esc(failed)} <button type="button" class="btn sm" data-statistics-retry>Try again</button></p>`);
  }
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest("[data-statistics-retry]")) load(); });
  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest("[data-records-all]")) { recordsAll = !recordsAll; render(); return; }
    const b = e.target.closest && e.target.closest(".rp-src [data-src]"); if (!b) return;
    source = b.dataset.src; try { localStorage.setItem(KEY, source); } catch (err) { /* storage blocked */ } render();
  });
  document.addEventListener("change", (e) => { if (e.target && e.target.id === "rpStyle") { style = e.target.value; render(); const s = $("rpStyle"); if (s) s.focus(); } });
  let resizeT = 0;
  window.addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(() => { const t = $("statisticsTab"); if (t && !t.hidden && loaded) render(); }, 150); });
  root.StatisticsView = { show() { render(); load(); } };
})(window);
