// The Chart in TradingView's anatomy: what the new controls of the top bar, the right rail and the bottom bar do.
// The top bar: Alert (the alerts dialog at the chart's last price), the layout's name, Screenshot (a picture of the chart saved).
// The right rail: one panel at a time beside the chart, Watchlist, Alerts (the list, a plus to add one), Now (the detector's rows,
// this coin first), Plan (the day's plan). The plus at the price scale follows the crosshair, as on TradingView: a click sets an
// alert at that price. The bottom bar: the ranges and the Berlin clock. Everything else is chart-view.js.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const chart = () => (typeof ChartView !== "undefined" && ChartView.chart) || null; // ChartView is a script const, not a window property
  const coinNow = () => { const t = $("cvSymText"); return t ? t.textContent.replace(/USD$/, "").trim() : "BTC"; };
  const lastPrice = () => { const c = chart(); const b = c && c.state && c.state.bars; return b && b.length ? b[b.length - 1].close : null; };

  // ---- the top bar
  const alertBtn = $("cvAlert");
  if (alertBtn) alertBtn.addEventListener("click", () => { if (root.NexusAlerts) NexusAlerts.openDialog({ coin: coinNow(), price: lastPrice() }); });
  // the picture: the chart with its top layer (the drawings are on it) and the Nexus table (chart-view.js pictureCanvas), under a line of its own that says the coin, the
  // timeframe and the moment, so nothing is written over a candle (22 Dec 2026: no drawing and no name was on it)
  function pictureOf(c) {
    if (!c || !c.chart || !c.state || !c.state.bars.length) return null;
    const pic = ChartView.pictureCanvas(), k = pic.width / ($("cvChart").clientWidth || pic.width), t = ChartView.pictureTitle(), out = document.createElement("canvas"), x = out.getContext("2d");
    const font = (bold) => { x.font = `${bold ? "600 14" : "400 13"}px -apple-system, "Segoe UI", sans-serif`; }, wide = pic.width / k;
    font(true); const name = x.measureText(t.name).width; font(false); const two = 12 + name + 16 + x.measureText(t.when).width + 12 > wide, band = two ? 60 : 36;
    out.width = pic.width; out.height = pic.height + Math.round(band * k);
    x.fillStyle = "#ffffff"; x.fillRect(0, 0, out.width, out.height);
    x.drawImage(pic, 0, Math.round(band * k));
    x.scale(k, k); x.textBaseline = "middle";
    font(true); x.fillStyle = "#131722"; x.fillText(t.name, 12, 18);
    font(false); x.fillStyle = "#6a6d78"; x.textAlign = two ? "left" : "right"; x.fillText(t.when, two ? 12 : wide - 12, two ? 42 : 18);
    x.fillStyle = "#e0e3eb"; x.fillRect(0, band - 1, wide, 1);
    return out;
  }
  const berlinStamp = (d) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}-${p.hour}-${p.minute}`; }; // Berlin time, as everywhere
  const shotBtn = $("cvShot");
  if (shotBtn) shotBtn.addEventListener("click", () => {
    const canvas = pictureOf(chart()); if (!canvas) { if (typeof toast === "function") toast("No chart to picture yet."); return; }
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `nexus-${coinNow()}-${ChartView.view.tf}-${berlinStamp(new Date())}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    if (typeof toast === "function") toast("The picture is in your downloads.");
  });

  // ---- the right rail and its panels
  const side = $("cvSide"), tab = $("chartTab"), rail = $("cvRail");
  const PANELS = { alerts: "cvPanelAlerts", now: "cvPanelNow", plan: "cvPanelPlan", lab: "cvPanelLab", trial: "cvPanelTrial" }; // lab: the lab's panel, only with ?lab= in the address (lab-view.js)
  let panel = "watchlist";
  // the Live trades panel's empty states, each written once (ui-kit.js emptyState draws them, the Alerts panel's is NexusAlerts.EMPTY)
  const EMPTY = {
    now: { icon: "live", title: "No live trade now", text: "Each trade the detector is setting up or holding shows here, of every coin." },
    nowFiltered: { icon: "filter", title: "No live trade at this step", text: "Any step shows every live trade." },
  };
  let nowRows = [], nowFams = new Map(), nowTimer = 0, nowLoaded = false; // before the first showPanel (a narrow window calls it at once)
  function paintRail() { if (rail) rail.querySelectorAll("button[data-panel]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.panel === panel))); }
  const sysPanel = (n) => n === "now" || n === "plan"; // Live trades and Plan of the day read a system
  const inSystem = () => document.documentElement.classList.contains("in-system");
  function showPanel(name) {
    if (!side || !tab) return;
    if (name === panel) name = null; // the pressed panel again closes the side: the chart takes the width
    if (sysPanel(name) && !inSystem()) name = "watchlist"; // a system's panel with no system on screen: the watchlist
    if (panel === "now" && name !== "now" && typeof ChartView !== "undefined" && ChartView.clearPosition) ChartView.clearPosition(); // out of Live trades, the chart is yours again
    panel = name;
    tab.classList.toggle("no-side", !name);
    const wl = name === "watchlist";
    for (const el of [$("wlScroll"), document.querySelector("#cvSide .wl-head")]) if (el) el.hidden = !wl;
    for (const [k, id] of Object.entries(PANELS)) { const el = $(id); if (el) el.hidden = k !== name; }
    if (name === "now") loadNow(); else clearInterval(nowTimer);
    if (name === "alerts") paintAlerts();
    if (root.PlanView) { if (name === "plan") PlanView.show(); else PlanView.hide(); }
    if (root.WatchList) { if (wl) WatchList.show(); else WatchList.hide(); }
    paintRail();
    window.dispatchEvent(new Event("resize")); // the chart takes the new width
  }
  if (rail) rail.addEventListener("click", (e) => { const b = e.target.closest("button[data-panel]"); if (b) showPanel(b.dataset.panel); });
  document.addEventListener("nexus-context", () => { if (sysPanel(panel) && !inSystem()) showPanel("watchlist"); }); // home again: the system's panel gives way
  // a narrow window opens the chart with the side closed, as TradingView does; the rail opens a panel
  if (window.innerWidth < 1280 && !root.NexusLab && !root.NexusTrial && !root.NexusPlay) showPanel("watchlist");
  // a phone (2026-11-08, round 2): the panel is a sheet over the chart. Its close button, a coin picked in the watchlist or a
  // trade shown on the chart, and a tap outside the sheet close it, so the chart is in view again
  const phone = window.matchMedia("(max-width: 767px)");
  const closePanel = () => { if (panel) showPanel(panel); };
  const closeBtn = $("cvSideClose");
  if (closeBtn) closeBtn.addEventListener("click", closePanel);
  if (side) side.addEventListener("click", (e) => { if (phone.matches && e.target.closest(".wl-coin, [data-now-show]")) setTimeout(closePanel, 0); });
  document.addEventListener("pointerdown", (e) => {
    if (!phone.matches || !panel || document.documentElement.dataset.tab !== "chart") return;
    const t = e.target; if (!t.closest || t.closest("#cvSide, #cvRail, dialog, .tip-layer, #tipLayer")) return;
    closePanel();
  });
  // the drawing tools behind one button on a phone: it opens and shuts the strip of tools over the chart's left edge
  const drawBtn = $("cvDrawBtn"), wrap = $("cvWrap");
  if (drawBtn && wrap) drawBtn.addEventListener("click", () => { const open = !wrap.classList.contains("dt-open"); wrap.classList.toggle("dt-open", open); drawBtn.setAttribute("aria-expanded", String(open)); });
  // the legend on a phone shows the coin's line only: a tap on it shows the indicators' lines and the Nexus table, another hides them
  const legend = $("cvLegend");
  if (legend) legend.addEventListener("click", (e) => { if (e.target.closest(".lg-sym")) legend.classList.toggle("lg-open"); });
  // the Now panel follows the coin
  const sym = $("cvSymText");
  if (sym) new MutationObserver(() => { if (panel === "now") paintNow(); }).observe(sym, { childList: true, characterData: true, subtree: true });

  // ---- the Live trades panel: the detector's open trades of the known setups, this coin or every coin, by step; the
  // furthest step first, then the family's rank. Show on chart opens the trade's coin and timeframe with its position drawn,
  // Review opens its page. The data is Live's (the trades and the families' record), read every 30 seconds while open.
  const NSTEP = { expired: ["expired", "Window ended", 0, "i-x"], forming: ["forming", "Setting up", 1, "i-hourglass"], entry: ["order", "Waiting for entry", 2, "i-clock"], active: ["intrade", "In trade", 3, "i-pulse"] };
  const fam = (x) => String(x || "").replace(/ \(forming\)$/, "").split(", ")[0];
  const pxs = (p) => (Number.isFinite(p) ? String(+(+p).toPrecision(6)) : "");
  async function loadNow() {
    clearInterval(nowTimer); nowTimer = setInterval(() => { if (!document.hidden && panel === "now") loadNow(); }, 30000);
    try {
      const [a, b] = await Promise.all([fetch("/api/backtest/trades?live=1&brief=1", { cache: "no-store" }).then((r) => r.json()), nowFams.size ? null : fetch("/api/setups/records", { cache: "no-store" }).then((r) => r.json()).catch(() => null)]);
      if (b && b.families) nowFams = new Map(b.families.map((x) => [x.family, x]));
      const seen = new Set();
      nowRows = (a.trades || []).filter((f) => f.source === "live" && !(f.result && Number.isFinite(f.result.R)) && f.live && f.live.state !== "closed" && f.live.state !== "expired" && (!nowFams.size || nowFams.has(fam(f.setup))))
        .filter((f) => { const k = `${fam(f.setup)}|${f.coin}|${f.side}|${f.orderAt}|${f.entry}`; if (seen.has(k)) return false; seen.add(k); return true; });
      nowLoaded = true;
    } catch (e) { /* the last list stays */ }
    paintNow();
  }
  function paintNow() {
    const ul = $("cvNowList"); if (!ul) return;
    const coin = coinNow(), step = ($("cvNowStep") || {}).value || "";
    const opt = document.querySelector('#cvNowStep option[value="order"]'); if (opt) opt.hidden = step !== "order" && !nowRows.some((f) => f.live && f.live.state === "entry"); // only while a trade waits
    const stepOf = (f) => NSTEP[f.live && f.live.state] || NSTEP.forming;
    if (!nowLoaded) { ul.innerHTML = `<li class="cv-now-item" aria-hidden="true"><span class="skel-bar" style="width:40%"></span><span class="skel-bar" style="width:80%"></span><span class="skel-bar" style="width:60%"></span></li>`.repeat(3); return; }
    // every coin (the trader, "just have the list of all coins, clicking one opens the chart in that coin"); this coin's first
    const list = nowRows.filter((f) => !step || stepOf(f)[0] === step)
      .sort((a, b) => (b.coin === coin) - (a.coin === coin) || stepOf(b)[2] - stepOf(a)[2] || ((nowFams.get(fam(a.setup)) || {}).rank || 1e9) - ((nowFams.get(fam(b.setup)) || {}).rank || 1e9) || b.orderAt - a.orderAt);
    const shown = typeof ChartView !== "undefined" && ChartView.preview ? ChartView.preview.id : null;
    ul.innerHTML = list.map((f) => {
      const [cls, word, , icon] = stepOf(f);
      const pos = f.entry > 0 ? `<dl class="cv-now-pos"><div><dt>Entry</dt><dd>${pxs(f.entry)}</dd></div><div><dt>Stop</dt><dd>${pxs(f.stop)}</dd></div><div><dt>Target</dt><dd>${pxs(f.target)}</dd></div></dl>` : `<p class="cv-now-wait">No position yet. It waits for the turn.</p>`;
      return `<li class="cv-now-item${f.id === shown ? " on" : ""}" data-id="${esc(f.id)}"><button type="button" class="cv-now-open" data-now-show="${esc(f.id)}" aria-label="Show ${esc(f.coin)} ${f.side === 1 ? "long" : "short"} on the chart"></button><div class="r1"><b>${esc(f.coin)}</b><span class="side ${f.side === 1 ? "buy" : "sell"}"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-arr-${f.side === 1 ? "up" : "down"}"/></svg>${f.side === 1 ? "Long" : "Short"}</span><span class="tf">${esc(f.tf)}</span><span class="day-st day-${cls}"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#${icon}"/></svg>${word}</span></div>
        <p class="r2" title="${esc(f.setup)}">${esc(fam(f.setup))}</p>${pos}
        <div class="acts"><a class="btn sm plain" href="/live/trade/${encodeURIComponent(f.id)}"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-review"/></svg>Review</a></div></li>`;
    }).join("") || `<li>${emptyState(EMPTY[nowRows.length ? "nowFiltered" : "now"])}</li>`;
  }
  const stepEl = $("cvNowStep");
  if (stepEl) stepEl.addEventListener("change", paintNow);
  const nowUl = $("cvNowList");
  if (nowUl) nowUl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-now-show]"); if (!b) return;
    const f = nowRows.find((x) => x.id === b.dataset.nowShow); if (!f || typeof ChartView === "undefined" || !ChartView.showPosition) return;
    if (ChartView.preview && ChartView.preview.id === f.id) { ChartView.clearPosition(); paintNow(); return; } // the picked trade again: off
    const pl = !(f.entry > 0) && f.plan && f.plan.entry > 0 ? f.plan : null, now = Date.now(); // a forming trade shows its plan
    ChartView.showPosition(pl ? { id: f.id, coin: f.coin, tf: f.tf, side: f.side, entryTime: now - (now % ((CandleClient.TF_MS || {})[f.tf] || 300000)) + ((CandleClient.TF_MS || {})[f.tf] || 300000), entry: pl.entry, stop: pl.stop, target: pl.target } : { id: f.id, coin: f.coin, tf: f.tf, side: f.side, entryTime: f.orderAt, entry: f.entry, stop: f.stop, target: f.target }); // a forming one opens its coin, without a position
    paintNow();
  });

  // ---- the bottom bar
  // a range is lit only while the chart shows it: a zoom, a scroll, another timeframe or coin puts its light out
  const ranges = $("cvRanges");
  let lit = null, litFrame = 0, watched = null, asked = 0;
  const paintRange = () => ranges.querySelectorAll("button").forEach((x) => x.setAttribute("aria-selected", String(!!lit && x.dataset.range === lit.key)));
  function lookRange() {
    litFrame = 0; const c = chart(); if (!lit || !c) return;
    const s = c.viewSpan(), want = s && Math.max(s.last - lit.ms, s.first), close = Math.max(1.5 * c.tfMs(), lit.ms * 0.02);
    if (!s || !s.end || c.coin !== lit.coin || Math.abs(s.from - want) > close) { lit = null; paintRange(); }
  }
  if (ranges) ranges.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-range]"), c = chart(); if (!b || !c) return;
    if (watched !== c) { watched = c; c.chart.timeScale().subscribeVisibleLogicalRangeChange(() => { if (lit && !litFrame) litFrame = requestAnimationFrame(lookRange); }); }
    const n = ++asked; lit = null; paintRange();
    const ms = await ChartView.showRange(b.dataset.range); if (ms == null || n !== asked) return;
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); if (n !== asked) return; // the library shows a new range a frame later
    lit = { key: b.dataset.range, ms, coin: c.coin }; paintRange(); lookRange();
  });
  const clock = $("cvClock");
  if (clock) {
    const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const tick = () => { const now = new Date(); clock.innerHTML = `${fmt.format(now)}<span class="cv-clock-z"> Berlin</span>`; clock.dateTime = now.toISOString(); };
    tick(); setInterval(tick, 1000);
  }
  // ---- the Alerts panel: every alert, this coin first, the armed before the fired; empty, it says so (the plus is in its head)
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function paintAlerts() {
    const ul = $("cvAlertList"); if (!ul || !root.NexusAlerts) return;
    const coin = coinNow(), fmt = NexusAlerts.fmtPrice;
    const list = NexusAlerts.list.slice().sort((a, b) => (!!a.firedAt - !!b.firedAt) || ((b.coin === coin) - (a.coin === coin)) || a.coin.localeCompare(b.coin) || a.price - b.price);
    ul.innerHTML = list.length ? list.map((a) => `<li class="cv-alert${a.firedAt ? " fired" : ""}" data-id="${esc(a.id)}"><button type="button" class="cv-alert-go" data-alert-open="${esc(a.id)}" aria-label="Edit the alert ${esc(a.coin)} at ${esc(fmt(a.price))}"><b>${esc(a.coin)}</b><span class="px">${esc(fmt(a.price))}</span><span class="nm">${esc(a.name || "")}</span><span class="st">${a.firedAt ? "Fired" : ""}</span></button><button type="button" class="icon-btn sm" data-alert-drop="${esc(a.id)}" aria-label="Delete the alert ${esc(a.coin)} at ${esc(fmt(a.price))}" data-tip="Delete" data-tip-align="left"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-trash"/></svg></button></li>`).join("")
      : `<li>${emptyState(NexusAlerts.EMPTY.alerts)}</li>`;
  }
  document.addEventListener("nexus-alerts", () => { if (panel === "alerts") paintAlerts(); });
  const addBtn = $("cvAlertAdd");
  if (addBtn) addBtn.addEventListener("click", () => { if (root.NexusAlerts) NexusAlerts.openDialog({ coin: coinNow(), price: lastPrice() }); });
  const alertUl = $("cvAlertList");
  if (alertUl) alertUl.addEventListener("click", async (e) => {
    const op = e.target.closest("[data-alert-open]"), dr = e.target.closest("[data-alert-drop]");
    if (!root.NexusAlerts) return;
    if (dr) { try { await NexusAlerts.remove(dr.dataset.alertDrop); } catch (err) { if (typeof toast === "function") toast("Not deleted: " + err.message, true); } }
    else if (op) { const a = NexusAlerts.list.find((x) => x.id === op.dataset.alertOpen); if (a) NexusAlerts.openDialog({ id: a.id, coin: a.coin, price: a.price, name: a.name }); }
  });

  // ---- the plus at the price scale (TradingView's): it rides the crosshair's price on the main pane, a click sets the alert there
  const plus = $("cvPlus"), cvChart = $("cvChart");
  let plusPrice = null, plusTime = null, crossBound = null;
  // the crosshair's time, so the plus can hold the crosshair where it was while the pointer sits on it
  function bindCross() {
    const c = chart(); if (!c || !c.chart || crossBound === c.chart) return;
    crossBound = c.chart;
    c.chart.subscribeCrosshairMove((p) => { if (p && p.time != null) plusTime = p.time; });
  }
  function placePlus(clientY) {
    const c = chart(); if (!plus || !cvChart || !c || !c.priceOf || document.documentElement.classList.contains("review-on")) { if (plus) plus.hidden = true; return; }
    bindCross();
    const box = cvChart.getBoundingClientRect(), y = clientY - box.top;
    let paneH = box.height, scaleW = 0;
    try { const ps = c.chart.panes ? c.chart.panes() : null; if (ps && ps[0]) paneH = ps[0].getHeight(); scaleW = c.chart.priceScale("right").width(); } catch (e) { /* the defaults */ }
    const p = c.priceOf(y);
    const inHand = ChartView.tools && ChartView.tools.tool !== "cursor"; // a drawing tool in hand: the chart's last pixels are its own, a click there draws
    if (inHand || !(y >= 8 && y <= paneH - 8) || !Number.isFinite(p) || p <= 0 || !scaleW) { plus.hidden = true; return; }
    plusPrice = p;
    plus.style.left = `${cvChart.offsetLeft + box.width - scaleW - 22}px`;
    plus.style.top = `${cvChart.offsetTop + y - 10}px`;
    plus.hidden = false;
  }
  // on the price scale the library drops its crosshair: as on TradingView, the price line and its label follow the pointer
  // there and the time line rests (the trader, 2026-12-09: "on the price axe the price no longer appears")
  let onScale = false, scaleTimer = 0;
  function timeLine(show) {
    const c = chart(); try { if (c && c.chart) c.chart.applyOptions({ crosshair: { vertLine: { visible: show, labelVisible: show } } }); } catch (err) { /* an older library */ }
  }
  function holdScale() {
    const c = chart(); if (!onScale || !c || !c.chart || !c.series || plusPrice == null) return;
    let t = plusTime;
    if (t == null) { try { const ts = c.chart.timeScale(); t = ts.coordinateToTime(ts.width() - 1); } catch (err) { t = null; } }
    if (t == null) return;
    try { c.chart.setCrosshairPosition(plusPrice, t, c.series); } catch (err) { /* an older library */ }
  }
  function followScale(e) {
    const c = chart(); let scaleW = 0;
    try { scaleW = c && c.chart ? c.chart.priceScale("right").width() : 0; } catch (err) { scaleW = 0; }
    const box = cvChart.getBoundingClientRect();
    const on = !!scaleW && !plus.hidden && e.clientX - box.left >= box.width - scaleW;
    if (on !== onScale) { onScale = on; timeLine(!on); clearInterval(scaleTimer); if (on) scaleTimer = setInterval(holdScale, 50); }
    if (on) { holdScale(); requestAnimationFrame(holdScale); }
  }
  function leaveScale() { if (onScale) { onScale = false; clearInterval(scaleTimer); timeLine(true); } }
  if (plus && cvChart) {
    cvChart.addEventListener("mousemove", (e) => { placePlus(e.clientY); followScale(e); });
    cvChart.addEventListener("mouseleave", (e) => { if (e.relatedTarget !== plus && !plus.contains(e.relatedTarget)) { plus.hidden = true; leaveScale(); } });
    plus.addEventListener("mouseleave", (e) => { if (!cvChart.contains(e.relatedTarget)) { plus.hidden = true; const c = chart(); try { if (c && c.chart) c.chart.clearCrosshairPosition(); } catch (err) { /* an older library */ } } });
    // on the plus the crosshair stays where it was: the line and the price label still say which price the alert takes
    // the library clears its crosshair a frame after the pointer leaves its pane: the hold is set again on the next frames
    const hold = () => { const c = chart(); try { if (!plus.hidden && plus.matches(":hover") && c && c.chart && c.series && plusPrice != null && plusTime != null) c.chart.setCrosshairPosition(plusPrice, plusTime, c.series); } catch (err) { /* an older library */ } };
    // the trader, 2026-10-19: "while hovering up and down on the plus the cursor flips from crosshair to pointer ... the crosshair
    // should follow exactly where I am": the chart sends no move while the pointer is on the plus, so the plus followed nothing,
    // the pointer slid off it, the chart put it back under the pointer, and so on. On the plus it follows the pointer too, and the
    // crosshair is held at the pointer's own price.
    plus.addEventListener("mousemove", (e) => { placePlus(e.clientY); hold(); });
    let holdTimer = 0;
    plus.addEventListener("mouseenter", () => { hold(); requestAnimationFrame(hold); clearInterval(holdTimer); holdTimer = setInterval(hold, 50); });
    plus.addEventListener("mouseleave", () => clearInterval(holdTimer));
    // the price is the crosshair's: only the name is asked
    plus.addEventListener("click", () => { if (root.NexusAlerts && plusPrice != null) NexusAlerts.openDialog({ coin: coinNow(), price: +plusPrice.toPrecision(6), focus: "name" }); });
  }
  root.ChartDesk = { showPanel, get panel() { return panel; } };
})(window);
