// The Chart tab: one coin and timeframe on the Lightweight Charts chart (web/nexus-chart.js), the Nexus layers and the Nexus table.
// The coin and timeframe you chose are remembered on this computer. The chart is created the first time the tab is shown.
// Reviews (reviews-view.js) borrows this chart for one trade at a time: openTrade(trade, on) moves it into Reviews and replays the
// trade's day from its entry; closeTrade() gives it back to the Chart tab as it was ().
const ChartView = (function () {
  const KEY = "nexusChartView", TFS = ["1m", "5m", "15m", "1h", "4h", "1d", "1w", "1M"];
  let view = { coin: "BTC", tf: "15m" }, chartObj = null, tools = null, toolsCoin = null, tableTimer = 0;
  try { view = Object.assign(view, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* storage blocked */ }
  if (!WATCHLIST.includes(view.coin)) view.coin = "BTC";
  if (!TFS.includes(view.tf)) view.tf = "15m";
  // review: the trade on the chart, or null. { t: { id, coin, tf, side, entryTime, entry, stop, target, rules, fixed, exitTime, drawings },
  // on: { ready(), position(p), newPosition(p), remove() -> Promise<boolean>, drawings(list) }, drawings, placed, end }
  let review = null, userView = null;
  // sim: a Simulator day on this chart (openDay): blind, its replay stopped at the day's moment on the server. Back is free,
  // Forward past that moment moves the day on the server first (on.forward), then the next candle comes
  let sim = null;
  // a day nobody can name (the trader, 23 Dec 2026: "no date and no market name for both machine and human"): a day of the
  // playground and an example of a trial open as the market BLIND, their candles in shown times and prices from the server
  // (server/blind_days.py). Like a Simulator day, nothing on such a chart says a market or a date
  const nameless = () => !!sim || view.coin === "BLIND";
  let blindClock = false; // a lab deck day (lab-playground.js): its replay clock by weekday and time only, as a Simulator day
  // the trader: "the chart page is not smart in its path: it should show the coin, the timeframe ... and a replay link I
  // can open in a new browser at the exact moment". The address is /chart/<coin>/<timeframe>, with ?at=<UTC minute> while a
  // replay runs; opening it opens that coin, that timeframe and, with at, the replay at that moment.
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
  function fromAddress() {
    const m = /^\/chart\/([A-Za-z0-9]+)\/([0-9]+[a-zA-Z])\/?$/.exec(location.pathname), q = new URLSearchParams(location.search), at = Date.parse(q.get("at") || "");
    if (!m) return null;
    const coin = m[1].toUpperCase(), tf = TFS.find((x) => x === m[2]) || TFS.find((x) => x.toLowerCase() === m[2].toLowerCase()); // 1M is the month, 1m the minute
    // cut=1: the chart stops at that moment and can never be played past it (a backtest trade marked mine or not mine:
    // its result is never shown, docs/simulator-design.md, The measures, 2)
    // cut=<UTC minute>: the chart stops at that moment, and the replay starts at at, before it (the lab's bridge: the
    // morning played forward from the Asia open up to the example's moment)
    const c = q.get("cut"), cutAt = c === "1" ? (Number.isFinite(at) ? at : null) : Number.isFinite(Date.parse(c || "")) ? Date.parse(c) : null;
    // from=<UTC minute>: the first moment the replay may go back to (the lab's bridge: the day's 00:00)
    const from = Date.parse(q.get("from") || "");
    // end=<UTC minute>: the day's last minute, marked by a line the replay may play past up to the cut (a lab batch day: the
    // trader, 2026-12-14, "a trade can take longer than the same day ... have a marker on the chart like a vertical line")
    const end = Date.parse(q.get("end") || "");
    const inReplay = (t) => t; // a replay has its month chart, counted by the calendar (nexus-chart.js closeOf)
    // play=1: a day of the day playground (day-playground.js). The replay never ends and has no edge: back and forward as far as
    // the history goes, to the present (the trader, 21 Dec 2026: "positions can go beyond the day shown ... it may be a swing
    // trade"). A cut with no moment: no way out of the replay, the present its only edge
    // Its address names no date (a blind day never says it): d, the day's Berlin 00:00 in minutes, base 36, and t, the
    // replay's minute from that 00:00 (negative before it)
    if (q.get("play") === "1") { const d = playDay(), t = Number(q.get("t")); return tf && d != null && Number.isFinite(t) ? { coin, tf: inReplay(tf), at: d + t * 60000, cut: true, cutAt: Infinity, from: null, end: null } : null; }
    return tf ? { coin, tf: Number.isFinite(at) || cutAt != null ? inReplay(tf) : tf, at: Number.isFinite(at) ? (cutAt != null ? Math.min(at, cutAt) : at) : cutAt, cut: cutAt != null, cutAt, from: Number.isFinite(from) ? from : null, end: Number.isFinite(end) && cutAt != null ? Math.min(end, cutAt) : null } : null;
  }
  function playDay() { const q = new URLSearchParams(location.search), d = parseInt(q.get("d") || "", 36); return q.get("play") === "1" && Number.isFinite(d) ? d * 60000 : null; }
  function addressOf(at) {
    const q = new URLSearchParams(location.search); q.delete("at"); q.delete("draw"); // a link's drawing: once, when it opens
    const day = playDay();
    if (day != null) { if (Number.isFinite(at)) q.set("t", String(Math.round((at - day) / 60000))); }
    else if (Number.isFinite(at)) q.set("at", iso(at));
    const qs = q.toString().replace(/%3A/g, ":");
    return `/chart/${view.coin}/${view.tf}${qs ? "?" + qs : ""}`;
  }
  // a moment in words, Berlin time. Where the date is hidden (a day of the playground, a lab day, a Simulator day) the weekday
  // and the time only, everywhere on the chart: the replay's clock, a drawing's settings, a copied link, a picture
  const berlinOf = (t) => new Date(t).toLocaleString("en-GB", { timeZone: "Europe/Berlin", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const blindClockOf = (t) => new Date(t).toLocaleString("en-GB", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit" }).replace(",", "");
  const dateHidden = () => !!(nameless() || blindClock), momentWords = (t) => (dateHidden() ? blindClockOf(t) : berlinOf(t));
  // a moment of a stretch of candles, its first at `from`. With the date hidden a stretch of six days or more counts its days:
  // "day 1" and "day 36", as the weekday alone names many days (23 Dec 2026: 36 daily candles went from Thu 01:00 to Thu 01:00)
  const dayOf = (t) => Date.parse(new Date(t).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" })) / 86400000;
  const whenIn = (t, from, to) => (dateHidden() && to - from >= 6 * 86400000 ? `day ${dayOf(t) - dayOf(from) + 1} (${blindClockOf(t)})` : momentWords(t));
  // the chart he is on, by name: a coin's, a review's, a day's, an example's. What belongs to one chart is kept under it (the
  // letters of its runs of candles, what Claude draws on it)
  function chartKey() {
    const q = new URLSearchParams(location.search);
    if (review) return `review:${review.t.id}`; if (sim) return `sim:${location.pathname}`;
    if (window.NexusPlay) return `day:${NexusPlay.id}`; if (window.NexusTrial) return `trial:${NexusTrial.id}:${q.get("trade") || q.get("n") || ""}`;
    if (window.NexusLab) { for (const k of ["at", "draw", "asof"]) q.delete(k); return `lab:${view.coin}:${q}`; }
    return `coin:${view.coin}`;
  }
  const berlinStamp = (d) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}-${p.hour}-${p.minute}`; }; // a picture's name, in Berlin time as everywhere
  // while the replay plays, once a second: the browser asks for the tab's icon again at every address and slows a page down that
  // writes too many (23 Dec 2026: 30 a second). A pause and a step write it at once
  let addressTimer = 0, addressAt = 0;
  function writeAddress() {
    clearTimeout(addressTimer); addressTimer = 0;
    if (review || sim || !/^\/chart(\/|$)/.test(location.pathname)) return;
    const s = chartObj && chartObj.replay.on ? chartObj.replay.state() : null, wait = s && (s.playing || s.backward) ? addressAt + 1000 - Date.now() : 0;
    if (wait > 0) { addressTimer = setTimeout(writeAddress, wait); return; }
    addressAt = Date.now(); const url = addressOf(s ? s.moment : null);
    if (location.pathname + location.search !== url) history.replaceState(history.state, "", url);
  }
  // ---- a link to one drawing (the trader, 22 Dec 2026: "copy link to a drawing in a chart"): the page's own address with
  // draw=<its id>. The page opens as always, then the drawing is brought into view and selected (wantDrawing). A chart in a
  // replay keeps the replay's moment in the link, always, so no candle after that moment shows. A review keeps it as at=. A
  // Simulator day opens at its own moment
  const pathNow = () => { try { return decodeURIComponent(location.pathname); } catch (e) { return location.pathname; } };
  function readAsked() { const q = new URLSearchParams(location.search), id = q.get("draw"); return id ? { id, at: Date.parse(q.get("at") || ""), path: pathNow() } : null; }
  let asked = readAsked(), wanted = null, wantTimer = 0, settling = false; // asked: from the address, before any page rewrites it. settling: the replay of the address is on its way
  function drawingAddress(d) {
    const r = chartObj.replay.on ? chartObj.replay.state().moment : null; let url;
    if (review || sim) {
      const q = new URLSearchParams(location.search); q.delete("draw"); q.delete("at");
      if (review && Number.isFinite(r)) q.set("at", iso(r));
      const qs = q.toString().replace(/%3A/g, ":"); url = location.pathname + (qs ? "?" + qs : "");
    } else url = addressOf(window.NexusLab && cut != null && replayFrom == null ? cut : r); // a lab day with no first moment is named by its at (lab-view.js)
    url = url.replace(/([?&])asof=\d+&?/, "$1").replace(/[?&]$/, "");
    return `${location.origin}${url}${url.includes("?") ? "&" : "?"}draw=${encodeURIComponent(d.id)}`;
  }
  // a page that keeps no drawings of his (a found trade), or a new trade not saved yet, has no link to one
  const linkable = (d) => !!d && !(review && (review.t.id === "new" || (review.on.keeps === false && d.id !== POS && !(review.t.drawings || []).some((x) => x.id === d.id))));
  function copyLink(url, said, ask) {
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject(new Error("no clipboard"))).then(() => toast(said, false), () => { window.prompt(ask, url); });
    window.__copiedLink = url; // the tests read it
  }
  const inBrowser = () => !!(window.NexusLab || window.NexusTrial); // their drawings live in this browser alone
  const drawingName = (d) => DrawTools.NAMES[d.tool].toLowerCase();
  function copyDrawingLink(d) { copyLink(drawingAddress(d), `Drawing link copied: ${nameless() ? "" : `${view.coin} ${view.tf}, `}${drawingName(d)}${inBrowser() ? ". It opens in this browser only" : ""}`, "Copy the drawing link"); }
  // mine(path): the address asked for is the page that opens now
  function wantDrawing(mine) {
    const now = readAsked();
    if (now) {
      asked = now;
      const q = new URLSearchParams(location.search); q.delete("draw"); if (!/^\/chart\//.test(location.pathname)) q.delete("at");
      const qs = q.toString().replace(/%3A/g, ":"); history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    }
    if (!asked || !mine(asked.path)) return;
    wanted = { ...asked, coin: view.coin, review: review && review.t.id, from: Date.now() }; asked = null;
    clearInterval(wantTimer); wantTimer = setInterval(lookForWanted, 100);
  }
  function lookForWanted() {
    const w = wanted, stop = () => { clearInterval(wantTimer); wanted = null; };
    if (!w || view.coin !== w.coin || (review && review.t.id) !== w.review || Date.now() - w.from > 60000) return stop(); // he went elsewhere, or nothing came
    if (!chartObj || chartObj.state.ready !== `${view.coin}|${view.tf}` || toolsCoin !== view.coin || settling || pendingAt != null) return;
    if (review ? !review.placed || !chartObj.replay.on : cut != null && !chartObj.replay.on) return;
    if (review && Number.isFinite(w.at)) { // the moment it was copied at, so a drawing made after the entry has its candles
      const to = Math.min(w.at, review.end);
      if (!w.sent) { w.sent = Date.now(); gotoMoment(to); return; }
      if (chartObj.moment() !== to && Date.now() - w.sent < 5000) return;
    }
    const d = tools.list.find((x) => x.id === w.id);
    if (!d) {
      if (!(window.NexusPlay ? NexusPlay.loaded : tools.loaded)) return;
      if (!w.gone) w.gone = Date.now();
      if (Date.now() - w.gone < 700) return; // the list comes in a moment after it is read
      stop(); toast(inBrowser() ? "That drawing is not here. It is kept in the browser it was drawn in." : "That drawing is not on this chart anymore.", true); return;
    }
    stop(); showDrawing(d.id);
  }
  const FAR = 60000; // the most candles fetched back for one drawing. Further back it opens on a timeframe that reaches it
  async function showDrawing(id) {
    const find = () => tools.list.find((x) => x.id === id), d = find(), coin = view.coin, now0 = tools.known(d, true) || d, ts = now0.points.map((q) => q.t), from = Math.min(...ts), to = Math.max(...ts, isPos(d) ? tools.lookOf(d).end : 0);
    if (!tools.reached(d) || !tools.known(d, true)) { toast("That drawing shows once the replay reaches it.", true); return; }
    if (!tools.shownNow(d)) { toast(d.hidden ? "That drawing is hidden. A right click on the chart can show hidden drawings." : `That drawing is not shown on ${view.tf}. Its settings say where it shows.`, true); return; }
    if (d.pane === "rsi" && !chartObj.rsiSeries()) { toast("That drawing is on the RSI pane. Switch the RSI on in the Indicators menu to see it.", true); return; }
    tools.pick(d);
    const first = chartObj.bars[0].time, end = chartObj.bars[chartObj.bars.length - 1].time;
    if ((first - from) / chartObj.tfMs() > FAR && !review && !sim) {
      const tf = tfsNow().slice(tfsNow().indexOf(view.tf)).find((x) => (end - from) / CandleClient.TF_MS[x] < 4000);
      if (tf && tf !== view.tf) { toast(`Shown on ${tf}: the drawing is too far back for ${view.tf}.`); view.tf = tf; save(); paintTfs(); await load(false, null, end - from); }
    } else if (from < first) await chartObj.reach(from);
    if (view.coin !== coin || !chartObj.bars.length) return;
    chartObj.showSpan(from, to);
    // the price scale fits the candles now in view first, two frames later
    requestAnimationFrame(() => requestAnimationFrame(() => { const now = find(); if (!now || view.coin !== coin) return; if (now.pane !== "rsi") chartObj.showPrices((tools.known(now, true) || now).points.map((q) => q.p)); /* in a replay no later price frames the view */ if (!tools.selected) tools.pick(now); }));
  }
  let pendingAt = null, cut = null, replayFrom = null, dayEnd = null; // cut: the moment a chart may never be played past. replayFrom: the first it may go back to. dayEnd: the day's last minute, marked
  { const a = fromAddress(); if (a) { view.coin = a.coin; view.tf = a.tf; pendingAt = a.at; if (a.cut) { cut = a.cutAt; if (Number.isFinite(a.cutAt)) window.NexusCut = a.cutAt; replayFrom = a.from; dayEnd = a.end; } } } // every candle asked from now on stands as it was at the cut
  const save = () => { if (review || sim) return; try { if (!/[?&](lab|trial|play)=/.test(location.search)) localStorage.setItem(KEY, JSON.stringify(view)); } catch (e) { /* storage blocked */ } writeAddress(); if (typeof paintTitle === "function") paintTitle(); };

  $("cvCoin").innerHTML = WATCHLIST.map((c) => `<option value="${c}">${c}USD</option>`).join("");
  $("cvCoin").value = view.coin;
  // The month is no timeframe of a replay (22 Dec 2026: its open candle held days after the replay's moment and a step could
  // break the chart): from the pick of the first candle to the end of the replay its control does not show, no key and no
  // address reaches it, and a chart on it goes to the daily one. A replay on its way across a timeframe switch counts
  let pickingStart = false, monthOff = null;
  const noMonth = nameless; // a day with no name has no month: a month would name itself. Every other replay has it, by the calendar
  const tfsNow = () => (noMonth() ? TFS.filter((x) => x !== "1M") : TFS);
  function paintTfs() { monthOff = noMonth(); document.querySelectorAll("#cvTfs .tf").forEach((b) => { const on = b.dataset.tf === view.tf; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; if (b.dataset.tf === "1M") b.hidden = monthOff; }); }
  paintTfs();

  // a chart with no candle at all (a market the first load has not reached, Kraken out of reach) is never a blank page: the
  // shared empty state says why, and goes when the candles come (2026-12-09, the trader: "not have blank charts")
  const EMPTY = { title: (c, t) => `No ${t} candles for ${c} yet`, text: "They come with the history, or from Kraken once it answers. The chart fills by itself." };
  // the candles did not come: the same place says so, with the button that asks again (23 Dec 2026: a blank area with a small
  // line in the bar). The bar's line stays for a screen reader alone. A Simulator day never names its market
  const FAILED = { title: (c, t) => (nameless() ? "The candles did not load" : `The ${t} candles of ${c} did not load`), text: "The desk did not answer with them." };
  function paintFailed(retry) {
    const box = $("cvEmpty"), on = !!(box && retry); $("cvStatus").classList.toggle("sr", on); if (!box || !on) return;
    box.innerHTML = emptyState({ icon: "alert", title: FAILED.title(view.coin, view.tf), text: FAILED.text, action: { label: "Try again", attr: 'data-act="cv-retry"' } });
    box.querySelector("button").addEventListener("click", (e) => { e.currentTarget.disabled = true; retry(); }); box.hidden = false;
  }
  function paintEmpty(on) {
    const box = $("cvEmpty"); if (!box) return;
    if (on) { const html = emptyState({ icon: "chart", title: EMPTY.title(view.coin, view.tf), text: EMPTY.text }); if (box.innerHTML !== html) box.innerHTML = html; }
    box.hidden = !on;
  }
  let feedTimer = 0;
  function status(s) {
    const el = $("cvStatus");
    if (s.text !== undefined) { el.textContent = nameless() ? String(s.text).replace(/round:c_[a-z0-9]+:r[0-9]+|\bBLIND\b/g, "the day") : s.text; el.classList.toggle("err", !!s.error); el.title = nameless() ? "" : s.title || ""; } // a Simulator day: its market is never named
    if (s.text !== undefined || s.loading === false) paintEmpty(!nameless() && !s.error && /^No \S+ candles for /.test(s.text || "")); // a Simulator day's empty state would name its market
    if (s.text !== undefined || s.retry) paintFailed(s.retry);
    if (s.error) $("cvUpstream").hidden = true; // the chart says what did not load: the Kraken note would only repeat it
    // the browser's own line to Kraken (the live candle): said once it is down 5 seconds, gone when it is back
    if (s.feed !== undefined) {
      clearTimeout(feedTimer); const el = $("cvFeed");
      if (s.feed === "reconnecting" || s.feed === "polling") feedTimer = setTimeout(() => { el.textContent = "The live price stopped: the line to Kraken dropped. Reconnecting."; el.hidden = false; }, 5000);
      else el.hidden = true;
    }
  }
  // Kraken unreachable: the newest candles may be missing; said in the header until a full answer comes (candle-client.js)
  window.addEventListener("nexus:upstream", (e) => {
    const el = $("cvUpstream");
    if (e.detail) { el.textContent = "Kraken could not be reached: the newest candles may be missing. Retrying."; el.title = e.detail.message; el.hidden = $("cvStatus").classList.contains("err"); }
    else el.hidden = true;
  });
  // a detected trade shown on the Chart (the Now panel's Show on chart): its coin, its timeframe and its position lines,
  // until the trader picks another coin; a review keeps its own chart
  // the trader: "live trades in the chart page ... draw the position conditionally based on the selected trade and not
  // affect the real chart when I go out of live trades view": the coin and timeframe before the first pick are kept, and
  // clearPosition (leaving the panel, or the picked trade clicked again) takes the position off and puts them back
  let preview = null, before = null;
  function showPosition(p) {
    if (review || !p) return false;
    if (!before) before = { coin: view.coin, tf: view.tf };
    preview = p.entry > 0 ? p : null;
    ensure();
    view.coin = p.coin; if (TFS.includes(p.tf)) view.tf = p.tf;
    $("cvCoin").value = p.coin; save(); paintTfs(); paintSym();
    if (!preview) chartObj.setTrade(null);
    load(true);
    return true;
  }
  // a trade's own drawings set again in place (their starts read to the minute), the chart and the position untouched
  function setReviewDrawings(id, draw) {
    if (!review || review.t.id !== id) return false;
    const pos = review.drawings.filter((d) => d.id === POS), keep = draw.filter((d) => d.id !== POS);
    review.t.drawings = keep; review.drawings = pos.concat(keep); review.notesSeen = JSON.stringify(keep);
    if (tools && toolsCoin === view.coin) tools.sync(review.drawings); // what he holds in his hand stays there
    return true;
  }
  // a Simulator day's drawings as the desk holds them now (another page of the day changed them)
  function setDayDrawings(l) { if (!sim) return; sim.drawings = l; tools.sync(l); }
  function clearPosition() {
    const b = before;
    before = null;
    if (review) return;
    if (preview) { preview = null; if (chartObj) chartObj.setTrade(null); }
    if (b && (b.coin !== view.coin || b.tf !== view.tf)) { view.coin = b.coin; view.tf = b.tf; $("cvCoin").value = b.coin; save(); paintTfs(); paintSym(); load(true); }
  }
  const headPrice = (now) => { if (typeof WatchList !== "undefined" && WatchList.replay) WatchList.replay(now); };
  function ensure() {
    if (chartObj) return chartObj;
    chartObj = NexusChart.create($("cvChart"), { blind: nameless(), onStatus: status, onNoReplay: (c) => { headPrice(null); toast(`${c === "BLIND" ? "This market" : c} had no candles yet at that moment. Its live chart is shown.`); }, onRender: () => Legend.paint(), onReplay: (s) => { Replay.paint(s); if (window.NexusLab && window.NexusLab.onReplay) window.NexusLab.onReplay(s); if (window.NexusPlay && window.NexusPlay.onReplay) window.NexusPlay.onReplay(s); }, onReady: () => { const lb = review; if (!review && preview && preview.coin === view.coin) { chartObj.setTrade({ time: preview.entryTime, dir: preview.side, entry: preview.entry, stop: preview.stop, target: preview.target }); if (!preview.framed) { preview.framed = true; const ms = (CandleClient.TF_MS || {})[view.tf] || 900000; chartObj.showLast(Math.max(Date.now() - preview.entryTime + 20 * ms, 80 * ms)); } } if (review && review.on.candles) review.on.candles(); if (!review && pendingAt != null) { const t = pendingAt; pendingAt = null; settling = true; const settled = () => { settling = false; }; if (cut != null) Promise.resolve(chartObj.replay.setLimit(cut)).then(() => { chartObj.replay.setStart(replayFrom); chartObj.replay.setFrame(replayFrom != null && !window.NexusPlay ? replayFrom : null, replayFrom != null && !window.NexusPlay ? (dayEnd != null ? dayEnd : cut) + 60000 : null); /* the day playground keeps the chart's own zoom: the day is not squeezed into one screen (day-playground.js) */ if (dayEnd != null) chartObj.setMarker(dayEnd + 60000, "End of the day, 23:59"); return chartObj.replay.moved ? null : chartObj.replay.startAt(t); /* steps made while the page was still loading stay (22 Dec 2026: they went back to 01:00) */ }).then(() => requestAnimationFrame(() => { chartObj.replay.reframe(); chartObj.replay.setFrame(null); settled(); }), settled); /* the lab's bridge: zoomed on the day once, when it opens. Then the zoom is the trader's, as on any chart (2026-12-13) */ else chartObj.replay.startAt(t).then(settled, settled); } paintTable(true).then(() => { if (review && review === lb) reviewReady(); }); } }); // candles: the moment the candles are in, before the table (a new trade can be drawn then) // a Reviews trade is ready with its table: the chart at the entry is stored whole
    // a drawing is deleted only after a yes (a lesson of the Review asks its own question when it goes)
    const confirmRemove = (d) => {
      if (!window.NexusConfirm || (review && lessonsOf([d]).length)) return true;
      // the trader, 2026-11-12: on the Chart page a drawing goes without a question (Undo brings it back). Only alerts ask
      if (!review) return true;
      const pos = d.id === "trade-position";
      if (pos && review) { const is = Object.assign({ locked: !!review.t.fixed, submitted: !!review.t.submitted }, review.on.state ? review.on.state() : null); if (is.locked || is.submitted) return true; } // refused anyway: the page says why at once
      return NexusConfirm(pos ? "Delete the position?" : "Delete this drawing?", pos ? "The trade's position leaves the chart, and its review with it: the talk and the lock. Draw a new one to start fresh." : "It leaves the chart. Undo brings it back.", pos ? "Delete position" : "Delete drawing");
    };
    tools = DrawTools.attach(chartObj, { toolbar: $("dtBar"), menu: $("dtMenu"), link: copyDrawingLink, canLink: linkable, key: chartKey, whenIn, templates: openTemplates, confirmRemove, when: momentWords, locked: (d) => { if (review && review.on.note && d.id === POS) review.on.note("The position is locked: unlock it to move or remove it."); else toast("This drawing is locked. Unlock it to delete it.", true); }, onTool: (t) => rail.onTool(t), erasable: (d) => !(review && isPos(d)), risk: () => { const p = review ? tradePosition() : null; return p && p.entry !== p.stop ? Math.abs(p.entry - p.stop) : null; } });
    chartObj.light = ChartLight.attach(chartObj, $("cvChart"), { view: () => ({ drawings: tools.list, nameOf: tools.nameOf }) }); // the flashlight: what is talked about, lit on any chart
    // a chart of the lab (lab-view.js) keeps its drawings with the lab, one set per day it shows: never in the coin's saved drawings
    if (window.NexusLab && window.NexusLab.memory) { toolsCoin = view.coin; tools.setMemory(window.NexusLab.memory, view.coin); }
    // a day of the playground keeps its drawings with the day (day-playground.js): never in the coin's saved drawings
    // an example or a trade of a trial keeps its own too (trial-chart.js)
    else if (window.NexusTrial && window.NexusTrial.memory) { toolsCoin = view.coin; tools.setMemory(window.NexusTrial.memory, view.coin); }
    else if (window.NexusPlay && window.NexusPlay.memory) { toolsCoin = view.coin; tools.setMemory(window.NexusPlay.memory, view.coin); }
    return chartObj;
  }
  // the chart is visible where it is now (the Chart tab or Reviews): keys and the replay act only then
  // (its boxes and not its offsetParent: in fullscreen it has none, and every key of the chart was dead there, 22 Dec 2026)
  const visible = () => $("cvRoot").getClientRects().length > 0;

  // ---- Reviews' trade on the chart
  const POS = "trade-position"; // the trade's own position among its drawings
  const isPos = (d) => d.tool === "long" || d.tool === "short";
  function positionDrawing(t) {
    const ms = CandleClient.TF_MS[t.tf] || CandleClient.TF_MS[view.tf];
    const style = DrawTools.defaultOf(t.side === 1 ? "long" : "short"); // the trade's position wears the tool's own style
    // market: a rules setup is in at its entry moment (the trigger's close), a drawn position waits for its price (draw-tools.js)
    return { id: POS, market: !!t.rules, tool: t.side === 1 ? "long" : "short", points: [{ t: t.entryTime, p: t.entry }, { t: t.entryTime, p: t.stop }, { t: t.entryTime, p: t.target }, { t: Number.isFinite(t.exitTime) ? Math.max(t.exitTime, t.entryTime + ms) : t.entryTime + 12 * ms, p: t.entry }], style, template: null, locked: !!t.fixed }; // a locked trade of the trader's own: fixed on the chart
  }
  const posOf = (d) => (d ? { side: d.tool === "long" ? 1 : -1, entryTime: d.points[0].t, entry: d.points[0].p, stop: d.points[1].p, target: d.points[2].p } : null);
  const tradePosition = () => (review ? posOf(review.drawings.find((d) => d.id === POS)) : null);
  // every change of the trade's drawings: the position moved, a new position drawn (a new trade), the position removed (the
  // trade deleted, after the trader confirms), notes drawn or changed
  // Every change of the trade's drawings (the trader, 2026-10-04: "the position I drew shouldn't override, it shall be a lesson to
  // that review"):
  //   a rules setup's position stays where the rules put it: moved, it springs back and the trader's version stays where it was
  //     dropped, as a lesson; it is never deleted from the chart (Delete trade in the panel does that, with a yes)
  //   on a setup, every other long or short is a lesson of it (never a new trade); deleting one asks first
  //   on the trader's own trade, another long or short is not kept: its position is the trade (2026-10-05)
  //   the trader's own trade's position is the trade: moved, the trade follows; removed, the trade goes to the bin after a yes
  //   New trade (no position yet): the first long or short drawn becomes the trade
  const lessonsOf = (l) => l.filter((d) => isPos(d) && d.id !== POS && !d.free); // free: a position drawn beside a locked trade's
  const keepPositions = () => chartObj.keepInView(review ? review.drawings.filter(isPos).flatMap((d) => d.points.slice(0, 3).map((q) => q.p)) : []); // every position stays on the price scale
  function settle(l) {
    review.drawings = l; keepPositions(); clearTable();
    const now = l.find((d) => d.id === POS), pos = now ? JSON.stringify(now.points) : "", notes = l.filter((d) => d.id !== POS), notesNow = JSON.stringify(notes);
    if (now && pos !== review.posSeen && !review.t.rules && review.on.position) review.on.position(posOf(now), false);
    if (notesNow !== review.notesSeen && review.on.drawings) review.on.drawings(notes);
    review.posSeen = pos; review.notesSeen = notesNow; // copies: the tools change a drawing's points in place
    reviewResult();
  }
  // a lesson deleted from Reviews' panel (after the trader's yes there)
  function dropLesson(id) { if (!review) return; const keep = review.drawings.filter((d) => d.id !== id); tools.setList(keep); settle(keep); }
  function reviewChanged(l) {
    if (!review) return;
    const prev = review.drawings, before = prev.find((d) => d.id === POS), now = l.find((d) => d.id === POS);
    if (!before && review.t.id === "new") {
      const first = lessonsOf(l).pop();
      if (first) { first.id = POS; review.drawings = l; keepPositions(); tools.setList(l); review.posSeen = JSON.stringify(first.points); if (review.on.position) review.on.position(posOf(first), true); reviewResult(); }
      return;
    }
    // The trader's own trade lost its position and a long or a short is drawn (or the removal is undone): that is the
    // trade's position again.
    if (!before && review.t.off && !review.t.rules) {
      const back = now || lessonsOf(l).pop(); if (!back) { settle(l); return; }
      back.id = POS; review.t.off = false; review.drawings = l; keepPositions(); tools.setList(l);
      review.posSeen = JSON.stringify(back.points); review.notesSeen = JSON.stringify(l.filter((d) => d.id !== POS));
      chartObj.setTrade({ time: back.points[0].t, dir: back.tool === "long" ? 1 : -1, entry: back.points[0].p, stop: back.points[1].p, target: back.points[2].p, markOnly: true });
      if (review.on.position) review.on.position(posOf(back), false);
      reviewResult(); return;
    }
    // The trade's own position removed (the Delete key, the drawing's bin, Remove drawings). It never takes the trade with
    // it (the trader, 2026-10-06: "the position can be deleted if isn't locked yet and not cause the full trade to get deleted
    // by it ... so we don't cause trades deletion for no proper cause"): a rules setup's, a locked one and a submitted review's
    // stay on the chart and the page says why; the trader's own open trade keeps its review and has no position until a new
    // one is drawn. Whatever else was removed with it (Remove drawings) is removed. The trade goes only by Delete this trade.
    if (before && !now) {
      const is = Object.assign({ locked: !!review.t.fixed, submitted: !!review.t.submitted }, review.on.state ? review.on.state() : null); // as the trade stands now (it may have been submitted since the chart got it)
      const stays = review.t.rules ? "The setup's position stays: it is what the rules did. Delete this trade (below the review) removes the whole setup."
        : is.locked ? "The position is locked: unlock it to move or remove it."
        : is.submitted ? "This review is submitted: its position stays. Delete this trade (below the review) removes the whole trade." : null;
      if (stays) { const back = [before].concat(l); tools.setList(back); settle(back); if (review.on.note) review.on.note(stays); return; }
      review.t.off = true; review.drawings = l; review.posSeen = ""; chartObj.setTrade(null); keepPositions(); clearTable();
      const notes = JSON.stringify(l); if (notes !== review.notesSeen && review.on.drawings) review.on.drawings(l); review.notesSeen = notes;
      if (review.on.positionOff) review.on.positionOff();
      reviewResult(); return;
    }
    const gone = lessonsOf(prev).filter((d) => !l.some((x) => x.id === d.id));
    if (gone.length) { // a lesson removed: never without a yes
      tools.setList(prev);
      const d = gone[0];
      Promise.resolve(review.on.removeLesson ? review.on.removeLesson(posOf(d)) : true).then((yes) => { if (yes && review) { const keep = review.drawings.filter((x) => x.id !== d.id); tools.setList(keep); settle(keep); } });
      return;
    }
    const seen = new Set(JSON.parse(review.notesSeen || "[]").map((d) => d.id)), added = lessonsOf(l).filter((d) => !seen.has(d.id));
    if (!review.t.rules && added.length && review.t.fixed) { // a locked trade: a new long or short is a drawing beside it, to compare (      // "i can't draw new positions when there's a locked position"); never the trade, never a lesson
      for (const d of added) d.free = true;
      settle(l); return;
    }
    if (!review.t.rules && added.length) { // the trader's own trade: its position is the trade, no lessons (the list is changed in place)
      const keep = l.filter((d) => !added.includes(d));
      review.drawings = keep; tools.setList(keep);
      if (review.on.note) review.on.note(`Your trade already has its position: ${review.t.fixed ? "unlock it, then move it" : "move it"} to change the trade.`);
      return;
    }
    if (now && review.t.rules && JSON.stringify(now.points) !== review.posSeen) { // the rules' position moved: a lesson, the original back
      const lesson = Object.assign(JSON.parse(JSON.stringify(now)), { id: DrawTools.newId("lesson"), locked: false, market: false, style: DrawTools.defaultOf(now.tool) });
      const back = l.map((d) => (d === now ? positionDrawing(review.t) : d)).concat([lesson]);
      tools.setList(back); settle(back);
      if (review.on.note) review.on.note("Your version is a lesson on this setup. The rules' position stays as it was.");
      return;
    }
    settle(l);
  }
  // The chart changes hands between the Chart tab and a review: each side's chart is left as a picture and a view, and found
  // again as it was (nexus-chart.js cover). A review is found at the timeframe, the moment and the zoom the trader left it at.
  let chartLeft = null, reviewLeft = null; // { key, view, pic } and { id, tf, moment, view, pic }
  // ---- a Simulator day (docs/simulator.md): d = { market, moment, tf, drawings }, on = { forward(to) -> the day's
  // new moment or null, drawn(list), moments() -> the sessions, over() -> the day has ended, replay(state) }
  const EXIT_HTML = $("rpExit").innerHTML, EXIT_LABEL = $("rpExit").getAttribute("aria-label");
  function openDay(d, on) {
    ensure();
    if (review) closeTrade();
    if (!sim) userView = { coin: view.coin, tf: view.tf };
    sim = { on, edge: d.moment, drawings: d.drawings || [], busy: null, momentList: [] };
    document.body.classList.add("sim-mode"); $("rpEntry").hidden = true; $("rpMoments").hidden = false; $("rpResult").hidden = true;
    $("rpExit").innerHTML = '<span class="lg">Back to the latest candle</span><span class="sh" aria-hidden="true">Latest</span>'; $("rpExit").setAttribute("aria-label", "Back to the day's latest candle");
    // the layers the simulation was made with are the day's: fixed, as a Backtest trade's are (d.layers, the chart's own names)
    chartObj.fixLayers(Array.isArray(d.layers) ? d.layers : null); document.body.classList.toggle("review-fixed-ind", Array.isArray(d.layers));
    chartObj.setBlind(true); chartObj.setTrade(null); chartObj.cover(null);
    view.coin = d.market; view.tf = TFS.includes(d.tf) ? d.tf : view.tf; paintTfs();
    toolsCoin = view.coin;
    tools.setMemory({ load: () => sim.drawings, onChange: (l) => { if (!sim) return; sim.drawings = l; sim.on.drawn(l); } }, view.coin);
    CandleClient.forget(view.coin);
    chartObj.replay.stop(); Replay.setOrigin(null); // the Chart page's own replay, if one ran: the day starts from its own moment
    chartObj.replay.setLimit(d.moment);
    load(true);
    wantDrawing((p) => /^\/simulator\//.test(p));
  }
  function closeDay() {
    if (!sim) return;
    // the replay stops while the day is still set: its last paint never writes the day's market into the address (a review,
    // 2026-11-22: browser Back to a /chart address wrote /chart/round:.../15m over it)
    chartObj.replay.pause(); chartObj.replay.setLimit(null); chartObj.setBlind(false); chartObj.replay.stop(); Replay.setOrigin(null);
    chartObj.fixLayers(null); document.body.classList.remove("review-fixed-ind");
    sim = null;
    document.body.classList.remove("sim-mode"); $("rpMoments").hidden = true; closeMoments();
    $("rpExit").innerHTML = EXIT_HTML; $("rpExit").setAttribute("aria-label", EXIT_LABEL); $("rpExit").hidden = false;
    if (userView) Object.assign(view, userView);
    paintTfs(); paintSym(); chartObj.cover(null);
    toolsCoin = view.coin; tools.setMemory(null, view.coin);
    load(true);
  }
  const nextCandle = () => { const ms = chartObj.tfMs(); return Math.floor(sim.edge / ms) * ms + ms; };
  // the day moved on the server to `to` (or as far as it goes): the edge follows, the new candles are fetched
  function dayForward(to) {
    if (!sim || sim.busy) return sim ? sim.busy : Promise.resolve(false);
    const s = sim;
    s.busy = (async () => {
      const m = await s.on.forward(to);
      if (sim !== s || !Number.isFinite(m) || m <= s.edge) { if (sim === s && chartObj.replay.state().playing) chartObj.replay.pause(); return false; }
      s.edge = m; CandleClient.forget(view.coin);
      await chartObj.replay.setLimit(m);
      return sim === s;
    })().finally(() => { s.busy = null; });
    return s.busy;
  }
  // Forward one candle: inside what the day has shown, at once; at its edge, the day moves first
  async function dayStep() {
    if (!sim || !chartObj.replay.on) return;
    if (!chartObj.replay.state().atEnd) { chartObj.replay.step(1); return; }
    if (sim.on.over()) return;
    if (await dayForward(nextCandle())) chartObj.replay.step(1);
  }
  // a moment of the day: back or up to the edge is free, past it the day moves there first
  async function dayGo(t) {
    if (!sim || !Number.isFinite(t)) return;
    chartObj.replay.pause();
    if (t > sim.edge && !(await dayForward(t))) return;
    if (sim) chartObj.replay.startAt(Math.min(t, sim.edge));
  }
  function openTrade(t, on) {
    ensure();
    const from = !review, back = from && reviewLeft && reviewLeft.id === t.id ? reviewLeft : null;
    if (from && chartObj.state.ready === `${view.coin}|${view.tf}` && !chartObj.replay.on) chartLeft = { key: `${view.coin}|${view.tf}`, view: chartObj.viewNow(), pic: chartObj.shot() };
    else if (from) chartLeft = null;
    reviewLeft = null;
    if (!review) userView = { coin: view.coin, tf: view.tf };
    const draw = (t.drawings || []).filter((d) => d.id !== POS);
    review = { t, on: on || {}, drawings: Number.isFinite(t.entry) && !t.off ? [positionDrawing(t)].concat(draw) : draw, placed: false, end: Math.min(Date.now(), t.end || t.entryTime + 24 * 3600000) };
    const p0 = review.drawings.find((d) => d.id === POS); review.posSeen = p0 ? JSON.stringify(p0.points) : ""; review.notesSeen = JSON.stringify(draw);
    document.body.classList.add("review-mode"); $("rpEntry").hidden = false; $("rpMoments").hidden = false; pickHome();
    // the trader, 2026-11-12: a Backtest trade shows only the indicators its rules used, fixed: no adding, removing or hiding
    const fix = Array.isArray(t.uses) ? t.uses : null;
    chartObj.fixLayers(fix); document.body.classList.toggle("review-fixed-ind", !!fix); $("cvLayersPanel").hidden = true; $("cvLayersBtn").setAttribute("aria-expanded", "false");
    view.coin = t.coin; view.tf = back ? back.tf : TFS.includes(t.tf) ? t.tf : view.tf; paintTfs(); paintSym();
    review.resume = back; keepPositions();
    // from the Chart tab: the review's own picture (or a plain surface); from another trade: the chart as it is now stays up
    // until the new trade's candles are placed (never the old candles with the new trade's lines)
    chartObj.cover(from ? (back ? back.pic : null) : chartObj.shot());
    chartObj.setTrade(Number.isFinite(t.entry) && !t.off ? { time: t.entryTime, dir: t.side, entry: t.entry, stop: t.stop, target: t.target, markOnly: true } : null);
    toolsCoin = view.coin;
    tools.setMemory({ load: () => review.drawings, onChange: reviewChanged }, view.coin);
    load(true);
    wantDrawing((p) => p.includes(`/${t.id}`));
  }
  // the coin picker lives in the market strip on the Chart tab and in the toolbar in a review (no strip there)
  function pickHome() { const pick = $("cvSymBtn").closest(".sym-pick"), strip = $("cvStrip"); if (pick && strip) (review ? document.querySelector(".chart-bar") : strip).prepend(pick); }
  function closeTrade() {
    if (!review) return;
    reviewLeft = review.placed && chartObj.replay.on && chartObj.state.ready === `${view.coin}|${view.tf}` ? { id: review.t.id, tf: view.tf, moment: chartObj.moment(), view: chartObj.replayView(), pic: chartObj.shot() } : null;
    review = null;
    chartObj.fixLayers(null); document.body.classList.remove("review-fixed-ind");
    follow(false); document.body.classList.remove("review-mode"); $("rpEntry").hidden = true; $("rpMoments").hidden = true; closeMoments(); pickHome();
    if (userView) Object.assign(view, userView);
    const back = chartLeft && chartLeft.key === `${view.coin}|${view.tf}` ? chartLeft : null;
    chartLeft = null;
    paintTfs(); paintSym();
    chartObj.cover(back ? back.pic : null);
    chartObj.setTrade(null); keepPositions(); chartObj.clearTop(0);
    toolsCoin = view.coin;
    tools.setMemory(null, view.coin);
    load(true, back && back.view);
  }
  // A position that reaches under the Nexus table (it ran for hours, or the trader scrolled it there): the price scale leaves
  // the table's height free at the top, so the position's top edge sits below the table. Else the scale uses all its height.
  function clearTable() {
    if (!chartObj) return;
    const table = $("cvTable").getBoundingClientRect(), host = $("cvChart").getBoundingClientRect();
    const under = review && table.width > 0 && review.drawings.filter(isPos).some((d) => { const x1 = chartObj.xOf(d.points[0].t), x2 = chartObj.xOf(tools.lookOf(d).end); return x1 != null && x2 != null && host.left + Math.max(x1, x2) >= table.left - 8 && host.left + Math.min(x1, x2) <= table.right; });
    chartObj.clearTop(under ? table.bottom - host.top + 10 : 0);
  }
  function reviewReady() {
    clearTable();
    if (!review || review.placed) return;
    review.placed = true; // a timeframe switch later keeps the replay where the trader is (nexus-chart.js)
    // a trade still running (Live) opens at the present on the live price, following it
    if (Number.isFinite(review.t.openAt) && !Number.isFinite(review.t.exitTime)) follow(true);
    if (review.on.ready) review.on.ready();
    reviewResult();
  }
  // a stroke says where it runs: its earliest moment at its lowest price, its latest at its highest. Never its 200 points
  const endsOf = (d) => { const T = d.points.map((q) => q.t), P = d.points.map((q) => q.p); return [{ t: Math.min(...T), p: Math.min(...P) }, { t: Math.max(...T), p: Math.max(...P) }]; };
  // the chart as the trader sees it now, as data: what Claude reads (reviews_claude.py)
  function context() {
    if (!chartObj) return null;
    const iso = (t) => new Date(t).toISOString().slice(0, 16) + "Z";
    // in a replay nothing here is later than its moment (draw-tools.js known). The trade's own position is his plan, so before its
    // entry it is said too, with his prices
    const list = review ? review.drawings : tools.list, m = chartObj.moment(), plan = (d) => (d.id === POS && d.points.some((q) => q.t > m) ? { ...d, points: d.points.map((q) => ({ ...q, t: Math.min(q.t, m) })) } : null);
    const known = list.map((d) => tools.known(d) || (m == null ? d : plan(d))).filter(Boolean), later = list.length - known.length;
    const drawings = known.map((d) => ({ tool: d.id === POS ? `the trade's position (${d.tool})` : isPos(d) ? `the trader's own position, a lesson (${d.tool})` : d.tool, points: (/^(brush|highlight)$/.test(d.tool) ? endsOf(d) : d.points).map((q) => ({ time: iso(q.t), price: +(+q.p).toPrecision(6) })), run: d.tool === "select" && d.run ? { timeframe: d.tf, candles: d.run.n, open: d.run.o, close: d.run.c } : undefined, text: d.text || (d.style && d.style.text) || undefined, template: d.template || undefined, levels: d.tool === "fib" && d.style && d.style.levels ? d.style.levels.map((L) => L.coeff) : undefined, by: d.by || undefined, pane: d.pane === "rsi" ? "the RSI pane (its values are RSI, not prices)" : undefined })); // by: "claude" for what Claude offered to draw
    return Object.assign({}, chartObj.snapshot(), { nexusTable: lastTable && lastTable.key === tableKey(view.coin, chartObj.moment()) ? lastTable.table : null, drawings }, later ? { drawingsAfterMoment: later } : {});
  }
  // the same, once the Nexus table of the chart's own moment is read: the chart at the entry and what Claude sees carry the
  // table of that minute (Go took the table painted for the moment before, which the table's own paint had not caught up with)
  async function contextAt() {
    if (!chartObj) return null;
    const coin = view.coin, moment = chartObj.moment(), now = context();
    if (now.nexusTable) return now;
    const table = await tableAt(coin, moment);
    return coin === view.coin && moment === chartObj.moment() ? Object.assign(now, { nexusTable: table }) : context();
  }
  // the entry is when the order was set, or where the position starts now (it went back to the start the trade was
  // opened with, though the trader had moved the position since)
  function entryMoment() { if (!review) return null; const p = tradePosition(); return Number.isFinite(review.t.orderAt) ? review.t.orderAt : p ? p.entryTime : review.t.entryTime; }
  function backToEntry() { if (!review || !chartObj) return; follow(false); jumpTo(entryMoment()); }
  // the trader: "the forming trades, when I open them in the chart, the replay doesn't have a jump to real time option":
  // a trade's chart is a replay (only what was known then is drawn), so Real time there goes to the present minute and follows
  // it, a minute at a time as the minutes close, the trade's position and the review staying. Outside a trade it ends the replay.
  let following = false, followTimer = 0;
  function follow(on) {
    following = !!on; clearInterval(followTimer); followTimer = 0;
    $("rpExit").setAttribute("aria-pressed", String(following));
    if (chartObj && chartObj.replay.setLive) chartObj.replay.setLive(following); // the live price while following
    if (!following) return;
    followTimer = setInterval(() => {
      if (!following || !review || !chartObj || !chartObj.replay.on) { follow(false); return; }
      const s = chartObj.replay.state(); if (!s.playing && !s.atEnd) chartObj.replay.step(1);
    }, 5000);
  }
  function toNow() { if (!review || !chartObj) return; jumpTo(Date.now()); follow(true); }
  // the trade's moments beside Entry: each one goes there; the order is set at the replay's moment, or back to the start
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  function closeMoments() { const m = $("rpMomentsMenu"); try { m.hidePopover(); } catch (e) { m.removeAttribute("data-open"); } $("rpMoments").setAttribute("aria-expanded", "false"); }
  function openMoments() {
    const src = review || sim;
    if (!src || !chartObj) return;
    const m = $("rpMomentsMenu"), list = ((src.on.moments ? src.on.moments() : []) || []).slice().sort((a, b) => a.time - b.time), now = chartObj.replay.state().moment, at = Number.isFinite(now) ? now - (now % 60000) : null;
    const tip = (s) => String(window.NexusText ? NexusText.plainText(s) : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const item = (x, k) => `<button type="button" class="menu-item" role="menuitem" data-moment="${k}"${x.current ? ' aria-current="true"' : ""}${x.tip ? ` data-tip="${tip(x.tip)}"` : ""}><span>${x.label}</span><span class="clock">${hm.format(new Date(x.time))}</span></button>`;
    const own = review && review.on.setOrder && !review.t.rules;
    m.innerHTML = list.map(item).join("")
      + (own ? `<div class="menu-sep" role="separator"></div><button type="button" class="menu-item" role="menuitem" data-order-here${at == null ? " disabled" : ""}><span>Set the order here</span><span class="clock">${at == null ? "" : hm.format(new Date(at))}</span></button>`
        + (Number.isFinite(review.t.orderAt) ? `<button type="button" class="menu-item" role="menuitem" data-order-reset><span>Order at the position's start</span></button>` : "")
        + `<p class="menu-note">The line and Claude read the trade to when the order was set.</p>` : "");
    src.momentList = list;
    const r = $("rpMoments").getBoundingClientRect();
    try { m.showPopover(); } catch (e) { m.setAttribute("data-open", ""); }
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`; m.style.top = `${Math.max(8, Math.min(r.top, $("cvReplayBar").getBoundingClientRect().top) - h - 6)}px`; // above the replay bar, never on it
    $("rpMoments").setAttribute("aria-expanded", "true");
    const first = m.querySelector(".menu-item:not(:disabled)"); if (first) first.focus();
  }
  // ---- what Claude offers to do on the chart, when the trader clicks it (reviews-view.js)
  // the chart as the trader sees it now, as a picture: Claude looks at it (candles, the Nexus layers, the drawings, the position)
  // with the top layer: every drawing is on it, and a picture without it left them all out (22 Dec 2026)
  // bare: the chart alone, for a caller that places the Nexus table itself. Else the table stands over the chart, at its right:
  // on the page it covers candles, in a picture none (23 Dec 2026). What a replay does not know yet is on neither
  function pictureCanvas(bare) {
    if (!chartObj || !chartObj.bars.length) return null;
    const mine = tools && !tools.inPicture; let c; // the screenshot paints at once, so the page itself never shows this
    if (mine) tools.pictured(true);
    try { c = chartObj.chart.takeScreenshot(true); } finally { if (mine) tools.pictured(false); }
    const k = c.width / ($("cvChart").clientWidth || c.width), table = bare ? null : tablePicture(k); if (!table) return c;
    const out = document.createElement("canvas"), x = out.getContext("2d"), top = table.height + Math.round(16 * k); out.width = c.width; out.height = c.height + top;
    x.fillStyle = "#ffffff"; x.fillRect(0, 0, out.width, out.height); x.drawImage(c, 0, top); x.drawImage(table, out.width - table.width - Math.round(8 * k), Math.round(8 * k)); return out;
  }
  // The Nexus table is no part of the chart's canvas: it is painted apart, cell by cell, in its own colours and letters
  // (22 Dec 2026: the picture left it out). null when it does not show
  function tablePicture(k) {
    const box = $("cvTable"), t = box.querySelector("table"); if (!t || !t.getClientRects().length || getComputedStyle(box).visibility === "hidden") return null;
    const host = box.getBoundingClientRect(), c = document.createElement("canvas"); c.width = Math.ceil(host.width * k); c.height = Math.ceil(host.height * k); const x = c.getContext("2d");
    const seen = (c) => c && c !== "transparent" && !/, 0\)$/.test(c), at = (r) => [r.left - host.left, r.top - host.top, r.width, r.height];
    const fill = (el) => { const s = getComputedStyle(el), r = at(el.getBoundingClientRect()); if (seen(s.backgroundColor)) { x.fillStyle = s.backgroundColor; x.fillRect(...r); } for (const [side, a] of [["Top", [r[0], r[1], r[2], 0]], ["Bottom", [r[0], r[1] + r[3], r[2], 0]], ["Left", [r[0], r[1], 0, r[3]]], ["Right", [r[0] + r[2], r[1], 0, r[3]]]]) { const w = parseFloat(s[`border${side}Width`]) || 0; if (!w || !seen(s[`border${side}Color`])) continue; x.fillStyle = s[`border${side}Color`]; x.fillRect(a[0] - (side === "Right" ? w : 0), a[1] - (side === "Bottom" ? w : 0), a[2] || w, a[3] || w); } };
    x.save(); x.setTransform(k, 0, 0, k, 0, 0);
    for (const el of [box, t, ...t.querySelectorAll("tr, th, td")]) fill(el);
    x.textBaseline = "middle"; x.textAlign = "left";
    const walk = document.createTreeWalker(t, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.data.trim()) continue;
      range.selectNodeContents(n); const [l, top, w, h] = at(range.getBoundingClientRect()), s = getComputedStyle(n.parentElement);
      x.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; x.fillStyle = s.color; x.fillText(n.data, l, top + h / 2, w + 1);
    }
    x.restore(); return c;
  }
  function picture() { try { const c = pictureCanvas(); const url = c ? c.toDataURL("image/png") : null; return url && url.length < 5 * 1024 * 1024 ? url : null; } catch (e) { return null; } }
  // what the saved picture says above the candles (chart-desk.js): the market and the timeframe, and the moment it shows
  function pictureTitle() {
    const tf = { "1w": "Weekly", "1d": "Daily", "4h": "4H", "1h": "1H", "1M": "Monthly" }[view.tf] || view.tf, m = chartObj && chartObj.replay.on ? chartObj.replay.state().moment : null;
    return { name: nameless() ? tf : `${view.coin} / U.S. Dollar, ${tf}, Kraken`, when: Number.isFinite(m) ? `Replay, ${momentWords(m)} Berlin` : `${berlinOf(Date.now())} Berlin` };
  }
  const CLAUDE_COLOR = "rgba(126, 87, 194, 1)";
  // a level Claude names: a labelled line from that moment on, in its own colour, kept with the trade like any drawing
  function mark(a) {
    if (!review || !chartObj) return false;
    // a zone or a leg ("claude can draw with me so i can correct it"): a rectangle or a line between two points in
    // Claude's colour, kept with the trade; the trader moves it like any drawing, and Claude is told where it stands
    if (a.do === "box" || a.do === "leg" || a.do === "fib") {
      const ms0 = chartObj.tfMs(), at = (t) => Math.floor(t / 60000) * 60000, label = String(a.label || "").slice(0, 60); // the minute Claude named, never the open candle's time: on a higher timeframe a leg of minutes would be stored upright for good
      if (!Number.isFinite(a.time)) return false;
      const t2 = Number.isFinite(a.until) && a.until > a.time ? a.until : a.time + 12 * ms0;
      let d;
      if (a.do === "box") {
        if (!Number.isFinite(a.top) || !Number.isFinite(a.bottom)) return false;
        d = { tool: "rect", points: [{ t: at(a.time), p: a.top }, { t: at(t2), p: a.bottom }], style: Object.assign({}, DrawTools.DEFAULTS.rect, { fill: "rgba(126, 87, 194, 0.12)", border: CLAUDE_COLOR, color: CLAUDE_COLOR, textColor: CLAUDE_COLOR, dash: 2, text: label }) };
      } else if (a.do === "fib") { // the trader's Fib tool with the trader's levels, its leg in Claude's colour
        if (!Number.isFinite(a.price) || !Number.isFinite(a.price2) || !Number.isFinite(a.until)) return false;
        d = { tool: "fib", points: [{ t: at(a.time), p: a.price }, { t: at(a.until), p: a.price2 }], style: Object.assign({}, DrawTools.DEFAULTS.fib, { trend: { color: CLAUDE_COLOR, width: 2, dash: 2 }, text: label }) };
      } else {
        if (!Number.isFinite(a.price) || !Number.isFinite(a.price2)) return false;
        d = { tool: "path", points: [{ t: at(a.time), p: a.price }, { t: at(t2), p: a.price2 }], style: Object.assign({}, DrawTools.DEFAULTS.path, { color: CLAUDE_COLOR, textColor: CLAUDE_COLOR, dash: 2, text: label }) };
      }
      Object.assign(d, { id: DrawTools.newId("claude"), by: "claude" });
      const l = review.drawings.filter((x) => !(x.by === "claude" && x.tool === d.tool && x.style && x.style.text === label)).concat([d]); // offered again: one drawing
      tools.setList(l); settle(l);
      return true;
    }
    if (!Number.isFinite(a.price)) { if (Number.isFinite(a.time)) gotoMoment(a.time); return Number.isFinite(a.time); }
    const ms = chartObj.tfMs(), from = Number.isFinite(a.time) ? a.time : review.t.entryTime - 30 * ms, bar = chartObj.barAt(from);
    const d = { id: DrawTools.newId("claude"), by: "claude", tool: "horzray", points: [{ t: bar ? bar.time : from, p: a.price }], style: Object.assign({}, DrawTools.DEFAULTS.horzray, { color: CLAUDE_COLOR, textColor: CLAUDE_COLOR, dash: 2, text: String(a.label || "").slice(0, 60), showPrice: true }) };
    const l = review.drawings.filter((x) => !(x.by === "claude" && x.tool === "horzray" && x.points[0].p === a.price)).concat([d]); // the same level twice is one line
    tools.setList(l); settle(l);
    return true;
  }
  function gotoMoment(t) { if (!review || !chartObj || !Number.isFinite(t)) return false; follow(false); jumpTo(Math.min(t, review.end)); return true; }
  // the trader: "make sure the replay ... is working correctly ... everywhere": a trade's chart holds the candles from before
  // its entry to a day past its end, and the replay moves only inside what it holds. A moment past them (Real time on a trade of
  // last year) or before them (back to the entry after that) loads the chart there first, as a trade opens: until that moment,
  // the replay at it. Asking the forming candle across months failed (a 1m range of 5000 candles at most).
  function jumpTo(t) {
    if (!review || !chartObj || !Number.isFinite(t)) return;
    chartObj.replay.pause();
    const r = chartObj.replay.range(), ms = chartObj.tfMs();
    if (r && t >= r.from - ms && t <= r.to + 2 * ms) { chartObj.replay.startAt(t); return; }
    review.until = Math.max(t, review.end); // where the chart now ends (Real time: the present)
    chartObj.load(view.coin, view.tf, { keepView: false, fresh: true, centre: true, until: review.until, replayAt: t });
  }
  // a position Claude suggests (another stop, another target): beside the trade's own, as a lesson, so its result can be compared
  // a position beside the trade's, as a lesson: Claude's other stop (a talk's "try"), or a system trade's lesson (its
  // entry, stop and target, each the trade's own where the lesson keeps it; drawn once by its id)
  function tryPosition(a) {
    const p = review && tradePosition(); if (!p) return false;
    if (a.id && review.drawings.some((d) => d.id === a.id)) return true;
    const entry = Number.isFinite(a.entry) ? a.entry : p.entry, stop = Number.isFinite(a.stop) ? a.stop : a.lesson ? p.stop : NaN;
    if (!Number.isFinite(stop) || (stop - entry) * p.side >= 0) return false;
    const rr = Math.abs(p.target - p.entry) / Math.abs(p.entry - p.stop), target = Number.isFinite(a.target) && (a.target - entry) * p.side > 0 ? a.target : a.lesson && (p.target - entry) * p.side > 0 ? p.target : entry + p.side * rr * Math.abs(entry - stop);
    const base = positionDrawing(Object.assign({}, review.t, { rules: false, fixed: false }));
    const d = Object.assign(base, { id: a.id || DrawTools.newId("lesson"), by: "claude", market: entry === p.entry && !!review.t.rules, locked: false, points: [{ t: base.points[0].t, p: entry }, { t: base.points[1].t, p: stop }, { t: base.points[2].t, p: target }, base.points[3]] });
    const l = review.drawings.concat([d]); tools.setList(l); settle(l);
    return true;
  }
  // the chart moves into Reviews and back (one chart: Reviews never loads a second page)
  function mount(el) { const root = $("cvRoot"); if (root.parentElement !== el) el.appendChild(root); }
  function unmount() { const root = $("cvRoot"), home = $("chartTab"); if (root.parentElement !== home) home.appendChild(root); }

  // the result at a glance (the trader, 2026-10-04): the position on the chart played through the 1m candles from its entry to the
  // replay moment (the same on every chart timeframe). Open until price touches the stop or the target; one candle touching
  // both counts the stop (the rules). The 1m candles are asked once per entry and window.
  let resultCache = null; // { key, promise }
  function minuteBars(from, to) {
    const key = `${view.coin}|${from}|${to}`;
    // in pieces of 4000 minutes (the store answers 5000 at most), so a trade that runs for days is read to the moment
    const piece = 4000 * 60000, parts = [];
    // 2026-10-31: with the minutes the server has no candle for (holes), so a missing minute is never read as a quiet market.
    // A piece that could not be read at all is one hole.
    for (let a = from; a <= to; a += piece) {
      const z = Math.min(to, a + piece - 60000);
      parts.push(CandleClient.get(view.coin, "1m", a, z, false).then((r) => ({ bars: r.bars, holes: r.holes || [] }), () => ({ bars: [], holes: [[a, z]] })));
    }
    if (!resultCache || resultCache.key !== key) resultCache = { key, promise: Promise.all(parts).then((l) => ({ bars: l.flatMap((x) => x.bars), holes: l.flatMap((x) => x.holes) })) };
    return resultCache.promise;
  }
  let resultSeq = 0;
  const dayHm = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  async function reviewResult() {
    const el = $("rpResult"), p = review && chartObj && chartObj.replay.on ? tradePosition() : null, m = chartObj && chartObj.moment(), seq = ++resultSeq;
    if (!p || m == null) { el.hidden = true; return; }
    // a forming setup's plan is no trade (no order stands): never scored as a win or a loss
    if (review.t.plan) { el.hidden = false; el.className = "rp-result"; el.textContent = "Plan only, no order"; return; }
    const rr = Math.abs(p.target - p.entry) / Math.abs(p.entry - p.stop);
    let res = null;
    if (m > p.entryTime) {
      const to = Math.min(Math.max(m, review.end) + 24 * 3600000, p.entryTime + 30 * 86400000), got = await minuteBars(p.entryTime, to - (to % 3600000)); // at most 30 days, 11 reads
      if (seq !== resultSeq) return; // a newer moment or position came first
      // played as the server plays it (engine/position-play.js, the same cases as position_result.py): a rules setup is in at its
      // entry moment, the trader's own position once a minute trades through its entry price, up to the replay moment
      const bars = got.bars.filter((b) => b.time + 60000 <= m), holes = got.holes.filter(([a]) => a + 60000 <= m).map(([a, b]) => [a, Math.min(b, m - 60000)]);
      res = NexusPositionPlay.play(bars, { side: p.side, entryTime: p.entryTime, entry: p.entry, stop: p.stop, target: p.target, market: !!review.t.rules }, holes);
    }
    const out = res && res.exit === "target" ? "win" : res && res.exit === "stop" ? "loss" : null;
    el.hidden = false;
    el.className = "rp-result" + (out ? " " + out : "");
    if (res && res.exit === "unknown") el.dataset.tip = `The 1m candles from ${dayHm.format(new Date(res.from))} are not in the history yet`; else delete el.dataset.tip;
    el.textContent = out === "win" ? `Target hit +${rr.toFixed(1)}R` : out === "loss" ? "Stop hit -1R"
      : res && res.exit === "unknown" ? "1m candles missing" // the whole sentence is its tooltip: the bar holds every word at every width
      : res && res.exit === "not triggered" ? "Entry price not reached" : m > p.entryTime ? "Open" : "At the entry";
  }

  // fresh: a trade opened or closed (nothing of the replay before is kept); else a timeframe switch keeps the moment in view.
  // A Reviews trade opens at its entry (everything that had happened by then, drawn once). The table follows when ready (onReady).
  // left: the view the trader left the Chart tab's chart with (closeTrade); a review left and found again: review.resume
  function load(fresh, left, span) { // span: a range asked for, its candles come and fill the view (showRange)
    if (menu) menu.close(); // another coin, timeframe or page: the menu spoke of the chart before
    ensure();
    if (view.tf === "1M" && noMonth()) view.tf = "1d";
    paintTfs();
    const res = review && review.resume; if (review) review.resume = null;
    const s0 = sim && chartObj.replay.state();
    const o = sim ? { keepView: !fresh, fresh: !!fresh, centre: true, until: sim.edge, replayAt: s0 && s0.on && Number.isFinite(s0.moment) ? Math.min(s0.moment, sim.edge) : sim.edge } : review ? { keepView: !fresh, fresh: !!fresh, centre: true, until: Math.max(review.end, review.until || 0), replayAt: res ? res.moment : review.placed && !fresh ? undefined : Number.isFinite(review.t.openAt) ? Math.min(review.t.openAt, review.end) : entryMoment(), /* a trade may open where it stands (openAt) */ view: res ? res.view : undefined } : cut != null ? { keepView: !fresh, fresh: !!fresh, centre: true, until: cut, replayAt: Number.isFinite(pendingAt) ? pendingAt : cut } /* a chart cut at a moment (?cut=1) opens on that moment, never on the present it may not show */ : { keepView: !fresh, fresh: !!fresh, view: left || undefined };
    if (res) review.placed = true; // found again where it was left: its chart at the entry is stored already
    const liveTable = !review && cut == null && pendingAt == null /* a chart opening at a moment has its table there, never today's */ && !(chartObj.replay.on && chartObj.coin === view.coin) && chartObj.shown().table;
    if (span) o.span = span;
    const loading = chartObj.load(view.coin, view.tf, o);
    // 2026-11-18: the Chart tab's live table asks for its candles right after the chart's own (those go first: the browser holds
    // six requests at a time), instead of after the chart is in. Stored answers first (2026-11-18: the full ones wait on Kraken
    // for seconds, and held the browser's six while the next coin's candles queued behind them): the full ones follow in
    // paintTable
    if (liveTable) for (const tf of TABLE_TFS) CandleClient.recent(view.coin, tf, true).catch(() => {});
    if (toolsCoin !== view.coin) { toolsCoin = view.coin; tools.setCoin(view.coin); } // drawings belong to the coin, not the timeframe
    return loading;
  }
  // The bottom bar's ranges. The range asked is the one shown (22 Dec 2026: 6M on 1H showed ten weeks): on the timeframe in
  // use when it can show it, else on the nearest one that can, as TradingView does. Its older candles are loaded first
  const RANGE_FEW = 24, RANGE_PX = 0.6; // at least so many candles of it, and no candle narrower than so many pixels
  function rangeTf(ms) {
    const most = chartObj.chart.timeScale().width() / RANGE_PX, l = tfsNow(), n = (tf) => ms / CandleClient.TF_MS[tf], i = l.indexOf(view.tf);
    if (n(view.tf) > most) return l.slice(i).find((tf) => n(tf) <= most) || l[l.length - 1];
    if (n(view.tf) < RANGE_FEW) return l.slice(0, i).reverse().find((tf) => n(tf) >= RANGE_FEW && n(tf) <= most) || view.tf;
    return view.tf;
  }
  // the end of the range on the chart: the replay's moment, else now
  const rangeEnd = () => (chartObj.replay.on ? chartObj.replay.state().moment : Date.now());
  // key: days, "ytd" (from the 1st of January, Berlin time) or "all" (from the coin's first candle). Answers how long it is,
  // or null when another pick came first
  async function showRange(key) {
    if (!chartObj || !chartObj.bars.length || review || sim) return null;
    const coin = view.coin, end = rangeEnd(), year = new Date(new Date(end).toLocaleString("en-US", { timeZone: "Europe/Berlin" })).getFullYear();
    const first = key === "all" ? await chartObj.firstTime(coin).catch(() => null) : null;
    if (coin !== view.coin || (key === "all" && first == null)) return null;
    const ms = Math.max(3600000, key === "all" ? end - first : key === "ytd" ? end - (Date.UTC(year, 0, 1) - 3600000) : +key * 86400000), tf = rangeTf(ms);
    chartObj.chart.priceScale("right").applyOptions({ autoScale: true });
    if (tf === view.tf && chartObj.state.ready === `${coin}|${tf}` && (chartObj.bars[0].time <= end - ms || chartObj.state.done)) chartObj.showLast(ms);
    else { view.tf = tf; save(); paintTfs(); await load(false, null, ms); }
    return coin === view.coin && tf === view.tf && chartObj.state.ready === `${coin}|${tf}` ? ms : null;
  }

  // The Nexus table: per timeframe the internal structure, the swing structure and the EMA state, computed like TradingView's
  // table with "Live Table Updates" on: the candles of each timeframe INCLUDING the one still forming (checked
  // against TradingView's table on JTO on 2026-10-03, 21 of 21 cells equal). The map's history stays closed candles only.
  const TABLE_TFS = ["1w", "1d", "4h", "1h", "15m", "5m", "1m"]; // each row reads CandleClient.recent: 1000 candles, more than the swing (400) and EMA (300) warm-ups
  // moment: a replay's moment or a past chart's end: each timeframe's candles closed by then and the one forming then
  // (CandleClient.at, the same for every chart timeframe: 2026-10-04 the table read today's candles at load and the chart's own
  // candles in a replay, so one moment showed different rows on 5m and 1h). null: the live chart.
  // stale (optional): true once a newer table was asked, so a row nobody will see is not computed (held step keys)
  // stored: the live row from the stored candles only (the first paint, never waiting on Kraken)
  async function liveRow(coin, tf, moment, stale, stored) {
    try {
      const { bars } = moment != null ? await CandleClient.at(coin, tf, moment) : await CandleClient.recent(coin, tf, stored); // the same window the chart's higher timeframes use: asked once
      if (moment == null && !stored && !(stale && stale())) liveBars.set(tf, { coin, bars, at: Date.now() });
      if (stale && stale()) return { tf, internal: null, swing: null, ema: null };
      const live = moment == null && !stored && chartObj.moment() == null && chartObj.state.ready === `${coin}|${view.tf}`; // with the price on the chart in it, as between two reads (followPrice)
      return rowOf(tf, live ? folded(tf, liveBars.get(tf), Date.now()) : bars);
    } catch (e) { return { tf, internal: null, swing: null, ema: null }; }
  }
  function rowOf(tf, bars) {
    try {
      if (bars.length < 3) return { tf, internal: null, swing: null, ema: null };
      const m = NexusMapEvents.mapAt(NexusMapEvents.events(bars, tf, ["swing", "internal"]), NexusMapEvents.series(bars, tf), Infinity);
      return { tf, internal: m.internal, swing: m.swingBias, ema: m.ema };
    } catch (e) { return { tf, internal: null, swing: null, ema: null }; }
  }
  // Between two full reads the live table follows the price on the chart (22 Dec 2026: its arrows stood still for up to half a
  // minute while the price moved): the chart's own candles since the last read are folded into each timeframe's candles in
  // memory and the rows worked out again, with no request at all. liveBars: the candles of the last full read, by timeframe
  const liveBars = new Map();
  const TABLE_LIVE_MS = 2500;
  function folded(tf, got, now) {
    const src = chartObj.bars, own = chartObj.tfMs(), ms = CandleClient.TF_MS[tf], open = (t) => (tf === "1w" ? Math.floor((t - 4 * 86400000) / ms) * ms + 4 * 86400000 : Math.floor(t / ms) * ms);
    const out = got.bars.slice(), put = (t, b) => {
      const l = out[out.length - 1];
      if (l && t < l.time) return; // closed already in the last read
      if (l && t === l.time) out[out.length - 1] = Object.assign({}, l, { high: Math.max(l.high, b.high), low: Math.min(l.low, b.low), close: b.close });
      else out.push({ time: t, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume || 0 });
    };
    const last = src[src.length - 1]; if (!last || !out.length) return out;
    if (own <= ms && view.tf !== "1M") { let i = src.length - 1; while (i > 0 && src[i].time > got.at - own) i--; for (; i < src.length; i++) put(open(src[i].time), src[i]); } // every candle the last read did not hold whole
    else put(open(now), { open: out[out.length - 1].close, high: last.close, low: last.close, close: last.close }); // a shorter timeframe than the chart's: the price now is all the chart knows of it
    return out;
  }
  let livePrice = "";
  function followPrice() {
    const el = $("cvTable"), coin = view.coin;
    if (!chartObj || review || sim || document.hidden || !visible() || !chartObj.shown().table || chartObj.state.ready !== `${coin}|${view.tf}` || chartObj.moment() != null || !chartObj.bars.length) return;
    if (tableOnWay || el.dataset.stage !== "full" || !lastTable || lastTable.key !== tableKey(coin, null) || !TABLE_TFS.every((tf) => liveBars.has(tf) && liveBars.get(tf).coin === coin)) return; // a full read is on its way
    const b = chartObj.bars[chartObj.bars.length - 1], price = `${coin}|${view.tf}|${b.time}|${b.high}|${b.low}|${b.close}`;
    if (price === livePrice) return;
    livePrice = price;
    const now = Date.now(), rows = TABLE_TFS.map((tf) => rowOf(tf, folded(tf, liveBars.get(tf), now))), kzName = kzAt(null);
    lastTable = { key: lastTable.key, table: tableOf(rows, kzName), rows };
    const html = tableHtml(rows, kzName); if (el.innerHTML !== html) el.innerHTML = html;
    el.dataset.at = String(now);
  }
  setInterval(followPrice, TABLE_LIVE_MS);
  const arrow = (v) => (v === 1 ? '<span class="up">▲</span>' : v === -1 ? '<span class="down">▼</span>' : v === 0 ? '<span class="flat">◆</span>' : '<span class="none">-</span>');
  const NAME = { "1w": "Weekly", "1d": "Daily", "4h": "4H", "1h": "1H", "15m": "15m", "5m": "5m", "1m": "1m" };
  const tableHtml = (rows, kzName) => `<table><thead><tr><th scope="col">TF</th><th scope="col">Internal</th><th scope="col">Swing</th><th scope="col">EMA</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="tf">${NAME[r.tf]}</td><td>${arrow(r.internal)}</td><td>${arrow(r.swing)}</td><td>${arrow(r.ema)}</td></tr>`).join("")}<tr><td class="tf">KZ</td><td class="nx-kz" colspan="3">${kzName}</td></tr></tbody></table>`;
  // the rows appear as each timeframe's candles arrive (a slow one never holds the others back); "Int" like TradingView's "Internal"
  let tableSeq = 0, tableOnWay = null, lastTable = null; // lastTable: { key: the coin and moment it was read at, table, rows: the full rows of it }
  const dir = (v) => (v === 1 ? "up" : v === -1 ? "down" : v === 0 ? "flat" : null);
  const tableKey = (coin, moment) => `${coin}|${moment == null ? "live" : moment}`;
  const kzAt = (moment) => NexusOverlay.SETTINGS.sessions.filter((x) => NexusOverlay.inSession(moment != null ? moment : Date.now(), x)).map((x) => x.name).join(" / ") || "-";
  const tableOf = (rows, kzName) => ({ rows: rows.map((x) => ({ tf: NAME[x.tf], internal: dir(x.internal), swing: dir(x.swing), ema: dir(x.ema) })), killzone: kzName });
  async function tableAt(coin, moment) {
    if (lastTable && lastTable.key === tableKey(coin, moment)) return lastTable.table;
    return tableOf(await Promise.all(TABLE_TFS.map((tf) => liveRow(coin, tf, moment))), kzAt(moment));
  }
  // ready: asked by the chart's onReady, which comes again once the higher timeframes are in
  async function paintTable(ready) {
    clearTimeout(tableTimer);
    paintAlerts();
    // the chart's second onReady leaves the same table on its way alone (2026-11-18: it started the table again, the stored rows
    // came back over the full ones and the 1m row waited on Kraken a second time). Any other ask paints again (a setting changed)
    const want = chartObj && chartObj.shown().table && chartObj.state.ready === `${view.coin}|${view.tf}` ? `${view.coin}|${view.tf}|${chartObj.moment() == null ? "live" : chartObj.moment()}` : null;
    if (ready === true && !review && want && tableOnWay === want && $("cvTable").dataset.for === want) return;
    const el = $("cvTable"), seq = ++tableSeq;
    tableOnWay = want;
    if (!chartObj || !chartObj.shown().table) { el.replaceChildren(); delete el.dataset.for; el.removeAttribute("aria-busy"); return; } // off: no table, and it names no coin
    if (chartObj.state.ready !== `${view.coin}|${view.tf}`) return; // loading: the moment is not known yet (painted when ready)
    const coin = view.coin, moment = chartObj.moment(), rows = TABLE_TFS.map((tf) => ({ tf, internal: null, swing: null, ema: null }));
    // KZ like the indicator: every session running at the moment, by name, joined with " / " (nexus.pine mdt_session_join), "-" when none
    const kzName = kzAt(moment);
    // data-for and aria-busy: whose table this is (the coin, the chart's timeframe it was asked for and the moment) and whether
    // its rows are still coming. Screen readers and the speed tests read them (cockpit/e2e/chart-speed.spec.js)
    // data-stage: "stored" while a live table shows the rows of the stored candles (at once), "full" once the newest minutes
    // from Kraken are in (2026-11-18: every live row waited on Kraken, 1.4 to 9 s on the trader's desk)
    el.dataset.for = `${coin}|${view.tf}|${moment == null ? "live" : moment}`; el.dataset.at = String(Date.now()); el.setAttribute("aria-busy", "true"); delete el.dataset.stage;
    const draw = () => {
      if (seq !== tableSeq || coin !== view.coin) return;
      el.innerHTML = tableHtml(rows, kzName);
    };
    if (!el.querySelector("table")) draw(); // the first time: the empty table at once
    const stale = () => seq !== tableSeq;
    // the stored rows first only for a coin whose full table is not on screen yet: a timeframe switch and the refresh every 30 s
    // keep the full rows until the new full ones are in (the rows are the coin's, whatever the chart's timeframe)
    if (moment == null && lastTable && lastTable.key === tableKey(coin, null)) { lastTable.rows.forEach((r, k) => { rows[k] = r; }); draw(); el.dataset.stage = "full"; } // the coin's full rows stay
    else if (moment == null) {
      const first = await Promise.all(TABLE_TFS.map((tf) => liveRow(coin, tf, null, stale, true)));
      if (stale()) return;
      first.forEach((r, k) => { rows[k] = r; });
      draw(); el.dataset.stage = "stored";
    }
    const got = await Promise.all(TABLE_TFS.map((tf) => liveRow(coin, tf, moment, stale)));
    if (stale()) return;
    got.forEach((r, k) => { rows[k] = r; });
    lastTable = { key: tableKey(coin, moment), table: tableOf(rows, kzName), rows: rows.slice() };
    draw();
    el.dataset.stage = "full"; el.setAttribute("aria-busy", "false"); tableOnWay = null;
    if (seq === tableSeq) tableTimer = setTimeout(paintTable, 30000);
  }

  $("cvCoin").addEventListener("change", () => { view.coin = $("cvCoin").value; before = null; if (preview && preview.coin !== view.coin) { preview = null; if (chartObj && !review) chartObj.setTrade(null); } save(); load(!(chartObj && chartObj.replay.on && !review && !sim)); paintSym(); }); // a replay stays on the other coin, at its moment. Else another coin: a chart just opened (as after Reset chart view)

  // The coin picker, like TradingView's symbol search: the symbol on a button, a list with the exchange, a filter as you type,
  // arrow keys and Enter. It sets the hidden select above, which stays the one source of the choice.
  const symPop = $("cvSymPop"), symList = $("cvSymList"), symFilter = $("cvSymFilter");
  let symActive = 0;
  function paintSym() { $("cvSymText").textContent = nameless() ? "Hidden market" : view.coin + "USD"; }
  function symItems() { const q = symFilter.value.trim().toUpperCase(); return WATCHLIST.filter((c) => !q || (c + "USD").includes(q)); }
  function paintSymList() {
    const items = symItems(); symActive = Math.min(symActive, Math.max(0, items.length - 1));
    symList.innerHTML = items.map((c, i) => `<li role="option" id="sym-${c}" data-coin="${c}" aria-selected="${c === view.coin}" class="${i === symActive ? "active" : ""}"><span class="sym-c">${c}USD</span><span class="sym-n">${c} / U.S. Dollar</span><span class="sym-x">Kraken</span></li>`).join("") || emptyLine("No coin matches", "li");
    const act = items[symActive]; symFilter.setAttribute("aria-activedescendant", act ? "sym-" + act : "");
  }
  function openSym(open) {
    if (review && open) return; // a Reviews trade is one coin: fixed (the trader, 2026-10-04)
    symPop.hidden = !open; $("cvSymBtn").setAttribute("aria-expanded", String(open));
    if (open) { symFilter.value = ""; symActive = Math.max(0, WATCHLIST.indexOf(view.coin)); paintSymList(); symFilter.focus(); const a = symList.querySelector(".active"); if (a) a.scrollIntoView({ block: "nearest" }); }
  }
  function pickSym(c) { openSym(false); $("cvSymBtn").focus(); if (c && c !== view.coin) { $("cvCoin").value = c; $("cvCoin").dispatchEvent(new Event("change")); } }
  $("cvSymBtn").addEventListener("click", () => openSym(symPop.hidden));
  pickHome();
  symFilter.addEventListener("input", () => { symActive = 0; paintSymList(); });
  symFilter.addEventListener("keydown", (e) => {
    const items = symItems();
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); symActive = (symActive + (e.key === "ArrowDown" ? 1 : -1) + items.length) % Math.max(1, items.length); paintSymList(); const a = symList.querySelector(".active"); if (a) a.scrollIntoView({ block: "nearest" }); }
    else if (e.key === "Enter") { e.preventDefault(); pickSym(items[symActive]); }
    else if (e.key === "Escape") { e.preventDefault(); pickSym(null); }
  });
  symList.addEventListener("click", (e) => { const li = e.target.closest("li[data-coin]"); if (li) pickSym(li.dataset.coin); });
  symList.addEventListener("mousemove", (e) => { const li = e.target.closest("li[data-coin]"); if (!li) return; const i = symItems().indexOf(li.dataset.coin); if (i !== symActive) { symActive = i; paintSymList(); } });
  document.addEventListener("pointerdown", (e) => { if (!symPop.hidden && !e.target.closest(".sym-pick")) openSym(false); });
  paintSym();
  $("cvTfs").addEventListener("click", (e) => { const b = e.target.closest(".tf"); if (!b || !tfsNow().includes(b.dataset.tf)) return; view.tf = b.dataset.tf; save(); paintTfs(); load(); });
  $("cvTfs").addEventListener("keydown", (e) => {
    if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return; // Shift+arrows step the replay, wherever the focus is (2026-12-21: a timeframe clicked, then Shift+Right changed the timeframe)
    const l = tfsNow(), i = l.indexOf(view.tf), n = e.key === "ArrowRight" ? (i + 1) % l.length : e.key === "ArrowLeft" ? (i + l.length - 1) % l.length : -1;
    if (n < 0) return;
    e.preventDefault(); view.tf = l[n]; save(); paintTfs(); load(); document.querySelector(`#cvTfs [data-tf="${view.tf}"]`).focus();
  });
  // The Indicators menu, like TradingView's: every indicator the Cockpit has, a check on the ones on the chart; a click adds or
  // removes it (removing keeps its settings for when it comes back)
  function paintIndMenu() {
    const q = (indQuery || "").trim().toLowerCase(), items = Object.entries(Indicators.DEFS).filter(([, d]) => !q || d.name.toLowerCase().includes(q) || d.short.toLowerCase().includes(q));
    const list = items.map(([k, d]) => { const on = Indicators.has(k); return `<li role="none"><button type="button" role="menuitemcheckbox" data-ind="${k}" aria-checked="${on}"><span class="ind-name">${d.name}</span><span class="ind-state${on ? " on" : ""}">${on ? "On chart" : "Add"}</span></button></li>`; }).join("") || emptyLine("No indicator matches", "li");
    const box = $("cvLayersPanel");
    if (!box.querySelector("#indSearch")) box.innerHTML = '<div class="ind-search"><label class="sr" for="indSearch">Search indicators</label><input id="indSearch" type="search" placeholder="Search" autocomplete="off" spellcheck="false"></div><ul class="ind-list" role="menu" aria-label="Indicators"></ul>';
    box.querySelector(".ind-list").innerHTML = list;
  }
  let indQuery = "";
  $("cvLayersPanel").addEventListener("input", (e) => { if (e.target.id === "indSearch") { indQuery = e.target.value; paintIndMenu(); } });
  $("cvLayersPanel").addEventListener("keydown", (e) => { if (e.key === "Escape") { setMenu(false); $("cvLayersBtn").focus(); } });
  $("cvLayersPanel").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-ind]"); if (!b) return;
    const k = b.dataset.ind;
    if (Indicators.has(k)) Indicators.remove(k); else { Indicators.add(k); if (chartObj) chartObj.setLayers({ [k]: true }); }
    paintIndMenu();
  });
  const setMenu = (open) => { if (open) { indQuery = ""; $("cvLayersPanel").innerHTML = ""; paintIndMenu(); } $("cvLayersPanel").hidden = !open; $("cvLayersBtn").setAttribute("aria-expanded", String(open)); if (open) $("indSearch").focus(); };
  // Escape shuts it wherever the focus is (a click in it draws it again and the focus is gone from it), and does nothing more
  document.addEventListener("keydown", (e) => { if (e.key !== "Escape" || $("cvLayersPanel").hidden || !visible() || document.querySelector("dialog[open]")) return; e.preventDefault(); e.stopImmediatePropagation(); setMenu(false); $("cvLayersBtn").focus(); }, true);
  $("cvLayersBtn").addEventListener("click", () => setMenu($("cvLayersPanel").hidden));
  document.addEventListener("pointerdown", (e) => { if (!$("cvLayersPanel").hidden && !e.target.closest("#cvRoot .layers-menu")) setMenu(false); });
  // fullscreen, for when the trader needs the room (Escape or the button leaves it)
  const full = () => document.fullscreenElement === $("cvRoot");
  $("cvFull").addEventListener("click", () => { if (full()) document.exitFullscreen(); else $("cvRoot").requestFullscreen().catch(() => {}); });
  document.addEventListener("fullscreenchange", () => { $("cvFull").setAttribute("aria-pressed", String(full())); $("cvFull").dataset.tip = full() ? "Exit fullscreen" : "Fullscreen"; });

  // The right-click menu of the chart, like TradingView's quick actions. A drawing tool in use takes the right click first
  // (it ends the tool); with the cursor the menu opens.
  const ctxDrawing = () => (tools && ctxId ? tools.list.find((d) => d.id === ctxId) || null : null); // the drawing under the right click, as the list holds it now
  let ctxPrice = null, ctxPos = null, ctxAt = null, ctxClientX = null, ctxId = null;
  // a drawing's own group: its template, its link, and what its floating bar does. What acts on the whole chart stays in the
  // menu of the empty chart
  function drawingItems(d) {
    const t = tools.templatesOf(d), on = t.list.find((x) => x.worn);
    const claude = tools.byClaude(d), written = d.tool === "text" || d.tool === "note";
    return [
      ...(d.tool === "select" ? [["sel", "Selected candles", esc(d.style.text || ""), false, "candles", { side: () => selectionItems(ctxDrawing() || d) }], null] : []),
      ...(claude ? [["dmine", "Make this drawing mine", "", false, "check"], ["dclaude", "Clear Claude's drawings", "", false, "trash"], null] : []),
      ...(written && !claude ? [["dwrite", "Edit text", "Enter", !!d.locked, "pencil"]] : []),
      ["tpl", "Template", on ? esc(on.name) : t.plain ? "Default" : "", false, "brush", { side: () => templateItems(ctxDrawing() || d) }],
      null,
      ["dlink", d.tool === "select" ? "Copy link to these candles" : "Copy link to this drawing", linkable(d) ? "" : "not kept", !linkable(d), "link"], ["dpic", "Copy as picture", d.tool === "select" ? "Alt+S" : "", false, "camera"],
      ["dlock", d.locked ? "Unlock" : "Lock", "", false, "lock"],
      ["dhide", "Hide", "", false, "eye-off"],
      ["dremove", "Remove this drawing", d.locked ? "locked" : "Del", !!d.locked, "eraser"],
    ];
  }
  // what he does with the candles he selected (the trader, 22 Dec 2026: "copy their link or copy as photo").
  // The link and the picture stand in the first list, as for every drawing (23 Dec 2026: he did not find them a list deeper)
  function selectionItems(d) {
    return [
      ["dtext", "Copy as text", "", false, "copy"],
      null,
      ["dzone", "Make a zone", "", false, "draw-rect"],
      ["dname", "Rename", "", !!d.locked, "pencil", { field: { label: "Name of these candles", most: DrawShapes.LABEL_MOST, say: `Up to ${DrawShapes.LABEL_MOST} characters`, value: d.style.text || "", save: (name) => { const now = ctxDrawing(); return Promise.resolve(now ? tools.rename(now, name) : "That drawing is not on this chart anymore."); } } }],
      ["dremove", "Remove", d.locked ? "locked" : "Del", !!d.locked, "eraser"],
    ];
  }
  // the Template row's side list: his tool's templates, the one worn marked, a bin beside each (never beside Default), and the
  // field that saves this drawing's look at its foot
  function templateItems(d) {
    const t = tools.templatesOf(d), one = (name, words, worn, more) => ["wear", words, "", false, worn ? "check" : "", { worn, name, ...more }];
    return [one("__default", "Default", t.plain), ...t.list.map((x) => one(x.name, esc(x.name), x.worn, { bin: `Delete the template ${x.name}` })), null,
      ["tplsave", "Save as template", "", false, "plus", { field: { label: "Template name", most: 40, save: (name) => { const now = ctxDrawing(); return now ? tools.saveTemplate(now, name) : Promise.resolve("That drawing is not on this chart anymore."); } } }],
      ...(t.hidden ? [["tplrestore", "Bring back built in ones", "", false, "reset"]] : [])];
  }
  // the same list from the floating bar's Template select, under the bar. naming: the field is open at once
  function openTemplates(d, naming) {
    const b = $("dtMenu").getBoundingClientRect(), r = $("cvWrap").getBoundingClientRect(); ctxId = d.id;
    menu.open(() => { const now = ctxDrawing(); return now ? templateItems(now) : []; }, b.left - r.left, b.bottom - r.top + 8); if (naming) menu.field("tplsave");
  }
  function openCtx(x, y, clientY) {
    // a right click on a drawing selects it, as in TradingView: the menu names no drawing, the handles show which one it is
    const box0 = $("cvChart").getBoundingClientRect(), under = tools && ctxClientX != null && clientY != null ? tools.at(ctxClientX, clientY) : null;
    ctxId = under ? under.id : null; if (under) tools.pick(under);
    const n = tools ? tools.list.length : 0, L = chartObj.layers, anyOn = Indicators.added().some((k) => L[k] !== false);
    // the price under the pointer (an alert set where the trader clicked) and the position under it (Add to Review)
    const box = box0, p = clientY != null && chartObj.priceOf ? chartObj.priceOf(clientY - box.top) : null;
    ctxPrice = Number.isFinite(p) && p > 0 ? p : null;
    // the replay link: the candle under the pointer, replayed with it the last one closed (in a replay: the replay's moment)
    const t = chartObj.timeOf && ctxClientX != null ? chartObj.timeOf(ctxClientX - box.left) : null, b = t != null ? chartObj.barAt(t + chartObj.tfMs() / 2) : null;
    ctxAt = chartObj.replay.on ? chartObj.replay.state().moment : b ? b.time + chartObj.tfMs() : null;
    const hov = under; ctxPos = hov && (hov.tool === "long" || hov.tool === "short") ? hov : null;
    // the trader, 2026-11-12: like TradingView's menu: an icon, the words, a small helper (the shortcut or a hint), groups
    // apart by a line. [action, words, helper, off, icon]
    const armedHere = window.NexusAlerts && !nameless() ? NexusAlerts.armed(view.coin).length : 0;
    const prices = [
      ["copy", ctxPrice != null ? `Copy price ${fmtP(ctxPrice)}` : "Copy price", "", ctxPrice == null, "copy"],
      ...(sim ? [] : [["link", "Copy replay link", ctxAt == null ? "" : "this candle", ctxAt == null, "replay"]]), // a day has no address of its own: a link would name its date
    ];
    const alertItem = ["alert", ctxPrice != null ? `Add alert on ${view.coin} at ${fmtP(ctxPrice)}` : "Add alert", "Alt+A", ctxPrice == null || !window.NexusAlerts, "bell"], reviewItem = ["review", ctxPos ? `Add this ${ctxPos.tool} to Review` : "Add a position to Review", "", !ctxPos, "review"];
    if (under) { menu.open(() => [...drawingItems(ctxDrawing() || under), null, ...prices, ...(nameless() ? [] : [alertItem, ...(ctxPos ? [reviewItem] : [])])], x, y); return; }
    const items = [
      ["reset", "Reset chart view", "Alt+R", false, "reset"],
      null,
      ["select", "Select candles", "Alt+Shift+S", !tools, "candles"],
      ["pic", "Copy picture", "Alt+S", false, "camera"],
      ...(tools && tools.list.some((d) => tools.byClaude(d)) ? [["claude", "Clear Claude's drawings", "", false, "trash"]] : []),
      null,
      ...prices,
      null,
      ...(nameless() ? [] : [alertItem,
      ["alerts", "Price alerts", armedHere ? `${armedHere} on ${view.coin}` : "", false, "list"],
      reviewItem,
      null]),
      ["clear", n ? `Remove ${n} drawing${n === 1 ? "" : "s"}` : "Remove drawings", "", !n, "eraser"],
      ["unhide", tools && tools.hiddenCount ? `Show ${tools.hiddenCount} hidden drawing${tools.hiddenCount === 1 ? "" : "s"}` : "Show hidden drawings", "", !(tools && tools.hiddenCount), "pencil"],
      ["indicators", anyOn ? "Hide all indicators" : "Show all indicators", "", false, "chart"],
      null,
      ["full", full() ? "Exit fullscreen" : "Fullscreen", "", false, "max"],
    ];
    // a Backtest trade's indicators are fixed: no "hide all" there
    if (chartObj.fixedLayers()) { const k = items.findIndex((it) => it && it[0] === "indicators"); if (k >= 0) items.splice(k, 1); }
    menu.open(() => items, x, y);
  }
  $("cvWrap").addEventListener("contextmenu", (e) => {
    if (!chartObj || e.target.closest(".cv-ctx, .dt-bar, .dt-menu, .cv-legend")) return;
    e.preventDefault();
    const r = $("cvWrap").getBoundingClientRect(); ctxClientX = e.clientX; openCtx(e.clientX - r.left, e.clientY - r.top, e.clientY);
  });
  const fmtP = (p) => (window.NexusAlerts ? NexusAlerts.fmtPrice(p) : String(p));
  // a position drawn on the chart becomes a trade of the trader's in the Review, waiting for Go: the coin, the timeframe,
  // the side and the three prices from the drawing, its entry time the drawing's first point
  async function addToReview(d) {
    const p = { coin: view.coin, tf: view.tf, side: d.tool === "long" ? 1 : -1, entryTime: d.points[0].t, entry: d.points[0].p, stop: d.points[1].p, target: d.points[2].p };
    try {
      const r = await fetch("/api/reviews/trades", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(p) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText);
      toast(`Added to Review: ${view.coin} ${d.tool} at ${fmtP(p.entry)}`, false);
      location.assign(SystemPath.withPrefix("/trade/" + encodeURIComponent(j.trade.id))); // in the system on screen or the last one (system-path.js)
    } catch (e) { toast("Not added: " + e.message, true); }
  }
  // the chart's alert lines follow the list
  function paintAlerts() { if (chartObj && chartObj.setAlerts && window.NexusAlerts) chartObj.setAlerts(NexusAlerts.armed(view.coin)); AlertTags.paint(); }
  // The alert rows, like TradingView's (the trader, 2026-11-12): each armed alert of the open coin has a row on its line, the
  // line's whole width: a bell at the right says an alert is there, and a hover shows its box in the middle of the line (its
  // words and a bin). Drag the line or the box up or down to move the alert, the bin deletes it. Both ask first (the page's
  // confirm): a no puts the line back. On the Chart page only (a review's chart shows the lines alone).
  const AlertTags = (function () {
    const host = $("cvAlertTags");
    let drag = null, raf = 0;
    const words = (a, price) => `${a.name ? a.name : a.coin + " crossing"} ${NexusAlerts.fmtPrice(price)}`;
    function paint() {
      if (!host) return;
      const on = !!chartObj && !review && !!window.NexusAlerts, list = on ? NexusAlerts.armed(view.coin) : [];
      host.hidden = !list.length;
      const want = list.map((a) => a.id).join(",");
      if (host.dataset.ids !== want) {
        host.dataset.ids = want;
        host.innerHTML = list.map((a) => `<div class="cv-alert-row" data-alert="${a.id}"><div class="cv-alert-tag" role="group" aria-label="Alert ${words(a, a.price)}"><span class="cv-alert-grip"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-bell"/></svg><span class="cv-alert-words"></span></span><span class="cv-alert-sep" aria-hidden="true"></span><button type="button" class="cv-alert-bin" data-alert-del="${a.id}" aria-label="Delete the alert" data-tip="Delete the alert"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-trash"/></svg></button></div><span class="cv-alert-mark" aria-hidden="true"><svg class="ic sm" focusable="false"><use href="#i-bell"/></svg></span></div>`).join("");
      }
      for (const a of list) {
        const el = host.querySelector(`[data-alert="${a.id}"]`); if (!el) continue;
        const price = drag && drag.id === a.id ? drag.price : a.price, y = chartObj.yOfPrice(price);
        el.hidden = y == null; if (y == null) continue;
        el.style.transform = `translateY(${Math.round(y)}px) translateY(-50%)`;
        el.style.width = `calc(100% - ${chartObj.priceScaleWidth()}px)`;
        const w = el.querySelector(".cv-alert-words"), text = words(a, price); if (w.textContent !== text) w.textContent = text;
      }
    }
    // the tags follow the price scale (a scroll, a zoom, a new candle): one check a frame while the Chart page shows
    // (2026-11-18: with no tag shown and no alert armed on the coin the frame asks nothing of the page: reading offsetParent every
    // frame made the browser lay the page out again, 77 ms of 3 s of timeframe switches)
    const loop = () => { raf = requestAnimationFrame(loop); if (!chartObj || (host.hidden && !(window.NexusAlerts && NexusAlerts.armed(view.coin).length))) return; if (visible()) paint(); };
    raf = requestAnimationFrame(loop);
    host.addEventListener("pointerdown", (e) => {
      const tag = e.target.closest(".cv-alert-row"); if (!tag || e.target.closest(".cv-alert-bin") || e.button !== 0) return;
      const a = NexusAlerts.armed(view.coin).find((x) => x.id === tag.dataset.alert); if (!a) return;
      e.preventDefault(); tag.setPointerCapture(e.pointerId); tag.classList.add("dragging");
      drag = { id: a.id, from: a.price, price: a.price, startY: e.clientY, y0: chartObj.yOfPrice(a.price), moved: false, name: a.name };
    });
    host.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const p = chartObj.priceOf(drag.y0 + (e.clientY - drag.startY));
      if (!(p > 0)) return;
      if (Math.abs(e.clientY - drag.startY) > 2) drag.moved = true;
      drag.price = p; chartObj.moveAlertLine(drag.id, p); paint();
    });
    const drop = async (e) => {
      if (!drag) return;
      const d = drag, tag = host.querySelector(`[data-alert="${d.id}"]`); if (tag) tag.classList.remove("dragging");
      const back = () => { drag = null; chartObj.moveAlertLine(d.id, d.from); paint(); };
      if (e.type === "pointercancel" || !d.moved) return back();
      const fmt = NexusAlerts.fmtPrice;
      const yes = await NexusConfirm("Move the alert?", `${d.name ? d.name : view.coin + " crossing"}: from ${fmt(d.from)} to ${fmt(d.price)}.`, "Move alert", "Leave it");
      if (!yes) return back();
      try { await NexusAlerts.update(d.id, { price: d.price }); drag = null; toast(`Alert moved to ${fmt(d.price)}`, false); } catch (err) { back(); toast("Not moved: " + err.message, true); }
    };
    host.addEventListener("pointerup", drop); host.addEventListener("pointercancel", drop);
    host.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-alert-del]"); if (!b) return;
      const a = NexusAlerts.armed(view.coin).find((x) => x.id === b.dataset.alertDel); if (!a) return;
      const yes = await NexusConfirm("Delete the alert?", `${words(a, a.price)}. It will not fire.`, "Delete alert", "Keep it");
      if (!yes) return;
      try { await NexusAlerts.remove(a.id); toast("Alert deleted", false); } catch (err) { toast("Not deleted: " + err.message, true); }
    });
    return { paint };
  })();
  document.addEventListener("nexus-alerts", paintAlerts);
  function runCtx(act, name) {
    const d = ctxDrawing();
    if (/^(tplrestore|bin|wear|d(link|lock|hide|remove|pic|text|show|zone|mine|write))$/.test(act)) { // on the drawing the menu was opened on, and no other
      if (!d) toast("That drawing is not on this chart anymore.", true);
      else if (act === "wear") tools.wear(d, name);
      else if (act === "bin") tools.deleteTemplate(d, name).then((gone) => { if (gone) menu.refresh(); }); // the list stays, without it
      else if (act === "tplrestore") tools.restoreTemplates(d);
      else if (act === "dlink") copyDrawingLink(d);
      else if (act === "dpic") ChartShare.copy(d);
      else if (act === "dtext") copyWords(ChartShare.textOf(d));
      else if (act === "dzone") { if (!tools.zone(d)) toast("The replay has not reached those candles.", true); }
      else if (act === "dmine") { tools.keepAsMine(d); toast("It is your drawing now."); }
      else if (act === "dwrite") tools.write(d);
      else if (act === "dlock") tools.lock(d);
      else if (act === "dhide") tools.hide(d);
      else tools.askRemove(d);
    }
    else if (act === "reset") chartObj.reset();
    else if (act === "select") tools.select("select");
    else if (act === "pic") ChartShare.copy(null);
    else if (act === "claude" || act === "dclaude") tools.clearClaude();
    else if (act === "copy" && ctxPrice != null) { const text = fmtP(ctxPrice).replace(/,/g, ""); (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error("no clipboard"))).then(() => toast(`Price copied: ${fmtP(ctxPrice)}`, false), () => { window.prompt("Copy the price", text); }); window.__copiedPrice = text; /* the tests read it */ }
    else if (act === "alert" && window.NexusAlerts) NexusAlerts.openDialog({ coin: view.coin, price: ctxPrice });
    else if (act === "alerts" && window.NexusAlerts) NexusAlerts.openDialog({ coin: view.coin });
    else if (act === "review" && ctxPos) addToReview(ctxPos);
    else if (act === "link" && ctxAt != null) {
      const url = location.origin + addressOf(ctxAt).replace(/([?&])asof=\d+&?/, "$1").replace(/[?&]$/, "");
      copyLink(url, `Replay link copied: ${nameless() ? "" : `${view.coin} `}${view.tf} at ${dateHidden() ? blindClockOf(ctxAt) : new Date(ctxAt).toLocaleString("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`, "Copy the replay link");
    }
    else if (act === "clear" && tools) tools.clear();
    else if (act === "unhide" && tools) tools.showAll();
    else if (act === "indicators") { const on = !Indicators.added().some((k) => chartObj.layers[k] !== false); chartObj.setLayers(Object.fromEntries(Indicators.added().map((k) => [k, on]))); paintTable(); Legend.paint(); }
    else if (act === "full") $("cvFull").click();
  }
  function copyWords(text) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject(new Error("no clipboard"))).then(() => toast("Copied as text."), () => { window.prompt("Copy the candles", text); }); window.__copiedText = text; /* the tests read it */ }
  const rail = ToolRail.attach({ bar: $("dtBar"), wrap: $("cvWrap"), el: $("dtFly"), home: $("cvChart"), pick: (t) => tools && tools.select(t) });
  // Alt+S copies a picture: of the candles he has selected, else of the chart
  document.addEventListener("keydown", (e) => {
    if (e.code !== "KeyS" || e.shiftKey || !e.altKey || e.ctrlKey || e.metaKey || !chartObj || !visible() || !tools) return;
    if (e.repeat || document.querySelector("dialog[open]") || (e.target.closest && e.target.closest("input, textarea, select, [role=menu]"))) return;
    e.preventDefault(); ChartShare.copy(tools.selected && tools.selected.tool === "select" ? tools.selected : null);
  });
  const menu = ChartMenu.attach({ wrap: $("cvWrap"), el: $("cvCtx"), run: runCtx, home: $("cvChart") });
  document.addEventListener("keydown", (e) => { if (e.altKey && !e.shiftKey && e.key.toLowerCase() === "r" && chartObj && visible()) { e.preventDefault(); chartObj.reset(); } });
  // The chart's own keys, as the shortcut list names them (index.html, #shortcutsDialog): the arrows pan, + and - zoom the time
  // and with Shift the price, 0 resets the view, f fits the price, Home and End go to the first candle loaded and to the newest.
  // They act while the chart holds the keys (a click on it gives them to it), a control of the chart was used last, or, on the
  // Chart page, nothing holds them. A selected drawing takes the arrows first (draw-tools.js), Shift and an arrow is the replay's
  $("cvChart").addEventListener("pointerdown", (e) => { if (e.button === 0 && !$("cvChart").contains(document.activeElement)) $("cvChart").focus({ preventScroll: true }); }, true);
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !chartObj || !chartObj.bars.length || !visible() || document.querySelector("dialog[open]")) return;
    const t = e.target, nobody = t === document.body && document.documentElement.dataset.tab === "chart";
    if (!nobody && !(t.closest && t.closest("#cvRoot") && !t.closest("input, select, textarea, [contenteditable=true], [role=menu], .layers-panel, .sym-pick"))) return;
    const arrow = /^Arrow/.test(e.key); if (arrow && (e.shiftKey || (t.closest && t.closest("[role=tablist]")))) return; // the timeframes have their own arrows
    const ts = chartObj.chart.timeScale(), ps = chartObj.chart.priceScale("right"), r = ts.getVisibleLogicalRange(); if (!r) return;
    const w = r.to - r.from, show = (from, to) => ts.setVisibleLogicalRange({ from, to });
    const price = (fn) => { const p = ps.getVisibleRange(); if (p) { const [from, to] = fn(p.from, p.to, p.to - p.from); if (to > from) ps.setVisibleRange({ from, to }); } };
    // the keyboards differ: with Shift a German + gives * and - gives _, and an American + is Shift and =
    const more = e.key === "+" || (e.key === "=" && !e.shiftKey) || (e.key === "*" && e.shiftKey && e.code === "BracketRight"), less = e.key === "-" || (e.key === "_" && e.shiftKey);
    const b = chartObj.bars, first = ts.timeToIndex(Math.floor(b[0].time / 1000), false) || 0, last = first + b.length - 1;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { const d = Math.max(1, Math.round(w * 0.05)) * (e.key === "ArrowLeft" ? -1 : 1); show(r.from + d, r.to + d); }
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") price((lo, hi, h) => { const d = h * 0.05 * (e.key === "ArrowUp" ? 1 : -1); return [lo + d, hi + d]; });
    else if ((more || less) && e.shiftKey) price((lo, hi, h) => { const d = h * (more ? -0.05 : 0.0556); return [lo - d, hi + d]; });
    else if (more || less) show(r.to - Math.max(5, w * (more ? 0.9 : 1 / 0.9)), r.to); // the right side stays
    else if (e.key === "0" && !e.shiftKey) chartObj.reset();
    else if (e.key === "f" && !e.shiftKey) ps.applyOptions({ autoScale: true });
    else if (e.key === "Home") show(first - 0.5, first - 0.5 + w);
    else if (e.key === "End") { const room = Math.min(10, w / 4); show(last + room - w, last + room); }
    else return;
    e.preventDefault();
  });
  // Space is the replay's, whatever was clicked last: the browser would press that button again (22 Dec 2026: a click on Forward,
  // then Space, stepped once more). Reached with the Tab key, a button keeps its Space
  let tabbed = false;
  document.addEventListener("keydown", (e) => { if (e.key === "Tab") tabbed = true; }, true);
  document.addEventListener("pointerdown", () => { tabbed = false; }, true);
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    if (e.key !== " " || tabbed || e.ctrlKey || e.metaKey || e.altKey || !visible() || !t.closest || !t.closest("#cvRoot, #cvSide, #cvRail") || !t.closest("button, a, summary, [role=button], #rpSpeed") || t.closest("#cvCtx, #rpMomentsMenu") || document.querySelector("dialog[open]")) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat && chartObj && chartObj.replay.on) $(e.shiftKey ? "rpRewind" : "rpPlay").click();
  }, true);
  // Alt+A: a new alert at the last price of the open coin (the menu's "Add alert" does it at the pointer)
  document.addEventListener("keydown", (e) => { if (e.altKey && !e.shiftKey && e.key.toLowerCase() === "a" && chartObj && visible() && !review && !nameless() && window.NexusAlerts && chartObj.bars.length) { e.preventDefault(); NexusAlerts.openDialog({ coin: view.coin, price: chartObj.bars[chartObj.bars.length - 1].close }); } });

  // The legend at the top left, like TradingView's: "JTO / U.S. Dollar · 15 · Kraken", the open, high, low, close and change of
  // the candle under the crosshair (the newest one otherwise), then one row per indicator with an eye to hide or show it and,
  // for Nexus, the settings (which Nexus parts are drawn). A hidden indicator stays listed in grey, like on TradingView.
  const Legend = (function () {
    const el = $("cvLegend"), TFN = { "1m": "1", "5m": "5", "15m": "15", "1h": "1h", "4h": "4h", "1d": "1D", "1w": "1W", "1M": "1M" };
    const EYE = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M1.5 9S4.5 3.8 9 3.8 16.5 9 16.5 9 13.5 14.2 9 14.2 1.5 9 1.5 9z" fill="none" stroke="currentColor"/><circle cx="9" cy="9" r="2.3" fill="none" stroke="currentColor"/></svg>';
    const EYE_OFF = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M1.5 9S4.5 3.8 9 3.8 16.5 9 16.5 9 13.5 14.2 9 14.2 1.5 9 1.5 9z" fill="none" stroke="currentColor"/><path d="M3 15L15 3" stroke="currentColor"/></svg>';
    const GEAR = '<svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="2.4" fill="none" stroke="currentColor"/><path d="M9 1.8v2.1M9 14.1v2.1M1.8 9h2.1M14.1 9h2.1M3.9 3.9l1.5 1.5M12.6 12.6l1.5 1.5M3.9 14.1l1.5-1.5M12.6 5.4l1.5-1.5" stroke="currentColor"/></svg>';
    let hover = null, built = false, rows = 0;
    // the chart keeps the height of these words free: measured when a row comes or goes, and when the words wrap on a narrow chart
    const clearWords = () => { if (chartObj && el.childElementCount) chartObj.clearWords(el.getBoundingClientRect().bottom - $("cvChart").getBoundingClientRect().top); };
    if (window.ResizeObserver) new ResizeObserver(clearWords).observe(el);
    function paint() { write(); if (el.childElementCount !== rows) { rows = el.childElementCount; clearWords(); } }
    const fmt = (v, d) => (v == null ? "" : Number(v).toFixed(d));
    const vfmt = (v) => (v >= 1e9 ? (v / 1e9).toFixed(2) + " B" : v >= 1e6 ? (v / 1e6).toFixed(2) + " M" : v >= 1e3 ? (v / 1e3).toFixed(2) + " K" : (v || 0).toFixed(2));
    const CROSS = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4.5 4.5l9 9M13.5 4.5l-9 9" stroke="currentColor" stroke-width="1.3"/></svg>';
    const PART_NAMES = { swings: "Market structure", breaks: "CHoCH / BOS", ema: "EMA channel", sessions: "Sessions", levels: "Previous-period levels", equal: "Equal highs / lows", table: "Market direction table", fvg: "Fair value gaps", liquidity: "Liquidity Swings", srchannel: "S/R channels", rsi: "RSI pane", volume: "Volume" };
    const NAMES = { nexus: () => "NEXUS", volume: () => (nameless() ? "Vol" : `Vol · ${chartObj ? chartObj.onChart.coin : view.coin}`) }; // a Simulator day names no market
    function write() {
      const c = chartObj; if (!c || !c.bars.length) { el.innerHTML = ""; return; }
      const b = c.bars, bar = (hover && c.barAt(hover)) || b[b.length - 1], i = b.indexOf(bar), prev = i > 0 ? b[i - 1] : null;
      const d = nameless() ? 2 : Math.max(0, String(bar.close).split(".")[1] ? String(bar.close).split(".")[1].length : 0, 2); // a Simulator day: prices on the scale of its open, two decimals
      const ch = prev ? bar.close - prev.close : 0, cls = bar.close >= bar.open ? "up" : "down";
      const L = c.layers, fixed = c.fixedLayers();
      const sym = `<div class="lg-sym"><b>${nameless() ? NAME[c.onChart.tf] || c.onChart.tf : `${c.onChart.coin} / U.S. Dollar · ${TFN[c.onChart.tf] || c.onChart.tf} · Kraken`}</b><span class="lg-ohlc ${cls}"><span>O${fmt(bar.open, d)}</span><span>H${fmt(bar.high, d)}</span><span>L${fmt(bar.low, d)}</span><span>C${fmt(bar.close, d)}</span><span>${ch >= 0 ? "+" : "−"}${fmt(Math.abs(ch), d)} (${ch >= 0 ? "+" : "−"}${prev ? fmt(Math.abs(ch / prev.close) * 100, 2) : "0.00"}%)</span></span></div>`;
      // a Backtest trade: the indicators its rules used, as one row with no buttons (they are fixed)
      if (fixed && sim) { el.innerHTML = sym; return; } // a Simulator day: its layers are the simulation's own, chosen when it was made. Nothing to list or switch
      if (fixed) { const names = fixed.concat((fixed.includes("swings") || fixed.includes("breaks")) && !fixed.includes("table") ? ["table"] : []); el.innerHTML = sym + `<div class="lg-row lg-fixed"><span class="lg-name">${names.length ? "This trade's indicators: " + names.map((k) => PART_NAMES[k] || k).join(", ") : "This trade used no indicator"}</span></div>`; return; }
      el.innerHTML = sym +
        Indicators.added().map((k) => {
          const on = L[k] !== false, name = NAMES[k](), val = k === "volume" && on ? vfmt(bar.volume) : "";
          return `<div class="lg-row${on ? "" : " off"}${k === stay ? " stay" : ""}" data-lg="${k}" title="Drag to reorder"><span class="lg-name">${name}</span>${val ? `<span class="lg-val ${cls}">${val}</span>` : ""}` +
            `<span class="lg-btns"><button type="button" class="lg-eye" data-lg-act="eye" aria-pressed="${on}" aria-label="${on ? "Hide" : "Show"} ${name}" data-tip="${on ? "Hide" : "Show"}">${on ? EYE : EYE_OFF}</button>` +
            `<button type="button" data-lg-act="gear" aria-label="${name} settings" data-tip="Settings">${GEAR}</button>` +
            `<button type="button" data-lg-act="remove" aria-label="Remove ${name}" data-tip="Remove">${CROSS}</button></span></div>`;
        }).join("");
    }
    el.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-lg-act]"); if (!btn || !chartObj || chartObj.fixedLayers()) return;
      const key = btn.closest(".lg-row").dataset.lg, act = btn.dataset.lgAct;
      if (act === "eye") { chartObj.setLayers({ [key]: chartObj.layers[key] === false }); if (key === "nexus") paintTable(); paint(); }
      else if (act === "gear") Settings.open(key);
      else if (act === "remove") Indicators.remove(key);
    });
    // a double click on a row opens its settings, like TradingView
    el.addEventListener("dblclick", (e) => { if (sim) return; /* a Simulator day: the indicators stay as they are */ const row = e.target.closest(".lg-row"); if (row && row.dataset.lg && !e.target.closest("button")) Settings.open(row.dataset.lg); });
    // the buttons stay a moment after the pointer leaves the row (reaching the settings button is easy, nothing closes under it)
    let stay = null, stayTimer = 0;
    el.addEventListener("pointerover", (e) => { const row = e.target.closest(".lg-row"); if (!row) return; clearTimeout(stayTimer); if (stay !== row.dataset.lg) { stay = row.dataset.lg; el.querySelectorAll(".lg-row").forEach((r) => r.classList.toggle("stay", r === row)); } });
    el.addEventListener("pointerleave", () => { clearTimeout(stayTimer); stayTimer = setTimeout(() => { stay = null; el.querySelectorAll(".lg-row.stay").forEach((r) => r.classList.remove("stay")); }, 600); });
    // drag a row up or down to reorder the indicators (saved): pointer events, the row lifts after a 4 px move
    let drag = null;
    el.addEventListener("pointerdown", (e) => { const row = e.target.closest(".lg-row"); if (!row || e.button !== 0 || e.target.closest("button")) return; drag = { key: row.dataset.lg, y: e.clientY, on: false }; });
    document.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (!drag.on && Math.abs(e.clientY - drag.y) < 4) return;
      drag.on = true;
      const over = document.elementFromPoint(e.clientX, e.clientY), row = over && over.closest && over.closest("#cvLegend .lg-row");
      el.querySelectorAll(".lg-row").forEach((r) => { r.classList.toggle("dragging", r.dataset.lg === drag.key); r.classList.toggle("drop", !!row && r === row && r.dataset.lg !== drag.key); });
      drag.target = row && row.dataset.lg !== drag.key ? { key: row.dataset.lg, after: e.clientY > row.getBoundingClientRect().top + row.getBoundingClientRect().height / 2 } : null;
    });
    document.addEventListener("pointerup", () => {
      if (!drag) return;
      const d = drag; drag = null;
      el.querySelectorAll(".lg-row").forEach((r) => r.classList.remove("dragging", "drop"));
      if (d.on && d.target) { const keys = Indicators.added(), i = keys.indexOf(d.target.key); Indicators.move(d.key, d.target.after ? keys[i + 1] : d.target.key); }
    });
    function hook() {
      if (built || !chartObj) return; built = true;
      chartObj.chart.subscribeCrosshairMove((p) => { const t = p && p.time != null ? p.time * 1000 : null; if (t !== hover) { hover = t; paint(); } });
    }
    return { paint() { hook(); paint(); } };
  })();

  // Replay, like TradingView's Bar Replay: pick a candle, then step or play forward; Shift+Right steps one candle
  const Replay = (function () {
    let picking = false, lastTableT = 0, tableLater = 0, tableFrame = 0;
    // where this replay began ({ coin, t }), for Start over (the trader, 2026-12-14: "where's the start from the beginning of
    // the replay feature?"): the first moment it showed, kept across a timeframe switch, forgotten when it ends or the coin
    // changes. A lab day sets it to its Asia open (setOrigin)
    let origin = null;
    // a timeframe or a coin switched in the replay holds the candles around its moment only: the live chart is loaded again
    // (22 Dec 2026: Jump to real time after a switch stood days back, and no live price came)
    const endReplay = () => { chartObj.replay.stop(); origin = null; if (chartObj.state.live === false && !review && !sim && cut == null) load(true); }; // after: the stop's pause still says the replay is on
    function pick(on) { picking = pickingStart = on; paintTfs(); $("cvReplayPick").hidden = !on; $("cvChart").classList.toggle("rp-picking", on); if (!on) $("cvReplayCut").hidden = true; $("cvReplay").setAttribute("aria-pressed", String(on || (chartObj && chartObj.replay.on))); }
    // the cut line follows the pointer, on the candle it would start from; everything after it is shaded (what replay hides)
    $("cvChart").addEventListener("pointermove", (e) => {
      if (!picking || !chartObj) return;
      const r = $("cvChart").getBoundingClientRect(), t = chartObj.timeOf(e.clientX - r.left), b = t != null ? chartObj.barAt(t + chartObj.tfMs() / 2) : null;
      const x = b ? chartObj.xOf(b.time) : null, cut = $("cvReplayCut");
      if (x == null) { cut.hidden = true; return; }
      cut.hidden = false; cut.style.left = (r.left - $("cvWrap").getBoundingClientRect().left + x) + "px";
      cut.querySelector(".rp-shade").style.width = Math.max(0, chartObj.chart.timeScale().width() - x) + "px"; // up to the price scale
    });
    $("cvChart").addEventListener("pointerleave", () => { $("cvReplayCut").hidden = true; });
    $("cvReplay").addEventListener("click", () => { if (cut != null) return; if (chartObj && chartObj.replay.on) endReplay(); else pick(!picking); }); // a cut chart has no way out of its replay
    $("cvReplayPickCancel").addEventListener("click", () => pick(false));
    $("cvChart").addEventListener("click", (e) => {
      if (!picking || !chartObj) return;
      const r = $("cvChart").getBoundingClientRect(), t = chartObj.timeOf(e.clientX - r.left), b = t != null ? chartObj.barAt(t + chartObj.tfMs() / 2) : null;
      pick(false); if (b) { origin = null; chartObj.replay.start(b.time); }
    });
    $("rpPlay").addEventListener("click", () => {
      follow(false); const s = chartObj.replay.state();
      if (!s.playing) { if (sim) sim.played = false; chartObj.replay.play(+$("rpSpeed").value); return; }
      chartObj.replay.pause();
      if (sim && sim.played) { sim.played = false; dayGo(sim.edge); } // a play that moved the day pauses at its edge, never behind it
    });
    $("rpStep").addEventListener("click", () => (sim ? dayStep() : chartObj.replay.step(1)));
    // the play backward (the trader, 2026-12-14): the same speeds as Play, pressed again it pauses
    $("rpRewind").addEventListener("click", () => {
      follow(false); const s = chartObj.replay.state();
      if (s.backward) chartObj.replay.pause(); else chartObj.replay.playBack(+$("rpSpeed").value);
    });
    $("rpBack").addEventListener("click", () => { follow(false); chartObj.replay.back(1); });
    $("rpSpeed").addEventListener("change", () => { const s = chartObj.replay.state(); if (s.playing) chartObj.replay.play(+$("rpSpeed").value); else if (s.backward) chartObj.replay.playBack(+$("rpSpeed").value); });
    $("rpExit").addEventListener("click", () => (sim ? dayGo(sim.edge) : review ? toNow() : cut != null ? chartObj.replay.startAt(cut) : endReplay()));
    $("rpRestart").addEventListener("click", () => {
      if (!origin || origin.coin !== view.coin) return;
      follow(false); chartObj.replay.pause();
      if (sim) { dayGo(origin.t); return; }
      // the first moment far from the candles the replay holds (the day opened from an address days away): the chart is loaded
      // there again, as when the address opens it (2026-12-21: Start over showed 01:00 on the clock over another week's candles)
      const r = chartObj.replay.range();
      if (cut != null && r && (origin.t < r.from || origin.t > r.to)) { pendingAt = origin.t; load(true); return; }
      chartObj.replay.startAt(origin.t);
    });
    // Reviews: the replay back to the trade's entry (the review, the position and the conversation stay)
    $("rpEntry").addEventListener("click", backToEntry);
    $("rpMoments").addEventListener("click", () => ($("rpMoments").getAttribute("aria-expanded") === "true" ? closeMoments() : openMoments()));
    $("rpMomentsMenu").addEventListener("click", (e) => {
      const b = e.target.closest(".menu-item"); if (!b || b.disabled || !(review || sim)) return;
      closeMoments();
      if (sim && b.dataset.moment != null) { const x = (sim.momentList || [])[Number(b.dataset.moment)]; if (x) dayGo(x.time); return; }
      if (b.dataset.moment != null) { const x = (review.momentList || [])[Number(b.dataset.moment)]; if (x) { follow(false); jumpTo(x.time); } }
      else if (b.hasAttribute("data-order-here")) { const now = chartObj.replay.state().moment; if (Number.isFinite(now)) review.on.setOrder(now - (now % 60000)); }
      else if (b.hasAttribute("data-order-reset")) review.on.setOrder(null);
    });
    $("rpMomentsMenu").addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); closeMoments(); $("rpMoments").focus(); } });
    document.addEventListener("pointerdown", (e) => { if ($("rpMoments").getAttribute("aria-expanded") === "true" && !e.target.closest("#rpMomentsMenu, #rpMoments")) closeMoments(); });
    document.addEventListener("keydown", (e) => { if (picking && e.key === "Escape") { e.preventDefault(); pick(false); } });
    document.addEventListener("keydown", (e) => {
      // the speed picked, the focus stays on it: Shift+arrows still step the replay, never change the speed (2026-12-21)
      const onSpeed = e.target && e.target.id === "rpSpeed" && e.shiftKey && (e.key === "ArrowRight" || e.key === "ArrowLeft");
      if (!chartObj || !chartObj.replay.on || !visible() || (!onSpeed && e.target.closest && e.target.closest("input, select, textarea"))) return;
      if (e.shiftKey && e.key === "ArrowRight") { e.preventDefault(); if (sim) dayStep(); else chartObj.replay.step(1); }
      else if (e.shiftKey && e.key === "ArrowLeft") { e.preventDefault(); chartObj.replay.back(1); }
      else if (e.key === "Escape" && !review && !sim && cut == null && !document.querySelector("dialog[open]")) endReplay();
      else if (e.key === " " && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target.closest && e.target.closest("button, a, summary, [role=button]")) && !document.querySelector("dialog[open]")) { e.preventDefault(); $("rpRewind").click(); } // backward, on every replay (a review's Space is its own, Shift+Space is this one)
      else if (e.key === " " && !review && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target.closest && e.target.closest("button, a, summary, [role=button]")) && !document.querySelector("dialog[open]")) { e.preventDefault(); $("rpPlay").click(); } // a review has its own (reviews-events.js)
    });
    let wasAtEnd = false;
    let menuAt = null; // the replay's moment at the last look
    function paint(s) {
      if (s.moment !== menuAt) { menuAt = s.moment; if (menu && !s.playing && !s.backward && !following) menu.close(); } // a step he makes closes the menu. A replay that plays, or follows the live price, leaves it to him
      writeAddress();
      reviewResult();
      // the header shows the replay's price, never today's. A replay on its way across a switch keeps it
      if (s.on || !chartObj.state.pendingWas) headPrice(s.on && !review && !sim && chartObj.bars.length ? { coin: chartObj.coin, close: chartObj.bars[chartObj.bars.length - 1].close } : null);
      // the trader: "the replay reaches the latest possible candle it should enable the live price again by default"
      if (review && s.on && s.atEnd && !wasAtEnd && !following) { if (s.playing) chartObj.replay.pause(); follow(true); }
      else if (!review && !sim && cut == null && s.on && s.atEnd && !wasAtEnd && s.playing) { wasAtEnd = false; endReplay(); return; } // the Chart: played to the present, the live chart again (a Simulator day plays on: its edge moves)
      wasAtEnd = !!(s.on && s.atEnd);
      if (monthOff !== noMonth()) paintTfs();
      $("cvReplayBar").hidden = !s.on; $("cvReplay").setAttribute("aria-pressed", String(s.on));
      // the icon only when playing changes (2026-10-04: rewritten on every step, a click held across a step was lost: Pause did nothing)
      if ($("rpPlay").dataset.playing !== String(s.playing)) {
        $("rpPlay").dataset.playing = String(s.playing);
        $("rpPlay").setAttribute("aria-label", s.playing ? "Pause" : "Play"); $("rpPlay").dataset.tip = s.playing ? "Pause" : "Play";
        $("rpPlay").innerHTML = s.playing ? '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="4" width="3.5" height="12" fill="currentColor"/><rect x="11.5" y="4" width="3.5" height="12" fill="currentColor"/></svg>' : '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4l10 6-10 6z" fill="currentColor"/></svg>';
      }
      if ($("rpRewind").dataset.playing !== String(!!s.backward)) {
        const b = !!s.backward; $("rpRewind").dataset.playing = String(b);
        $("rpRewind").setAttribute("aria-label", b ? "Pause (Shift+Space)" : "Play backward (Shift+Space)"); $("rpRewind").dataset.tip = b ? "Pause (Shift+Space)" : "Play backward (Shift+Space)";
        $("rpRewind").innerHTML = b ? '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5" y="4" width="3.5" height="12" fill="currentColor"/><rect x="11.5" y="4" width="3.5" height="12" fill="currentColor"/></svg>' : '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M14 4L4 10l10 6z" fill="currentColor"/></svg>';
      }
      $("rpRewind").disabled = !!s.atStart && !s.backward;
      $("rpStep").disabled = !!s.atEnd && !(sim && !sim.on.over());
      if (s.on && Number.isFinite(s.moment) && (!origin || origin.coin !== view.coin)) origin = { coin: view.coin, t: s.moment };
      $("rpRestart").hidden = !!review; // a review has Back to the entry
      $("rpRestart").disabled = !origin || origin.coin !== view.coin || s.moment === origin.t;
      $("rpBack").disabled = !!s.atStart; // a replay with a first moment (the lab's bridge: the day's 00:00) goes back no further
      if (cut != null && !sim && !review && s.playing && s.atEnd) chartObj.replay.pause(); // a cut chart played to its edge stops there
      if (sim) $("rpExit").hidden = !s.on || !!s.atEnd; // a day: the way back to its latest candle shows only while he looks back
      $("rpTime").textContent = s.on && s.moment ? momentWords(s.moment) : "";
      if (sim) {
        // Play goes on past the edge: the day moves half a second of play ahead, in one request, so the play keeps its speed
        if (s.playing && s.atEnd && sim.on.over()) chartObj.replay.pause();
        else if (s.playing) { // the next move starts while half a second of play is still ahead: the play never waits on it
          const ms = chartObj.tfMs(), ahead = Math.max(1, Math.ceil(+$("rpSpeed").value / 2));
          if (sim.edge - s.moment <= ahead * ms) { sim.played = true; dayForward(Math.floor(sim.edge / ms) * ms + ahead * ms); }
        }
        sim.on.replay(s);
      }
      // the table follows the replay moment (at most every half second while playing, and the last moment always)
      // 2026-11-18: a step by hand paints it at once (it waited up to half a second before), the play keeps the half second.
      // A moment whose table is on screen already is not read again (the replay says its state again when it fetches ahead)
      clearTimeout(tableLater); cancelAnimationFrame(tableFrame);
      const el = $("cvTable"), same = s.on && el.dataset.for === `${view.coin}|${view.tf}|${s.moment}` && el.getAttribute("aria-busy") === "false" && el.querySelector("table");
      if (same && !s.playing && !s.backward) return;
      // steps by hand (a held key repeats about 30 a second): one paint a frame, the last moment of the frame
      if (s.on && !s.playing && !s.backward) tableFrame = requestAnimationFrame(() => { lastTableT = Date.now(); paintTable(); });
      else if (!s.on || Date.now() - lastTableT > 500) { lastTableT = Date.now(); paintTable(); } else tableLater = setTimeout(() => { lastTableT = Date.now(); paintTable(); }, 500);
    }
    // setOrigin(t): where Start over goes (a lab day: its Asia open, whatever moment its address opened at)
    function setOrigin(t) { origin = Number.isFinite(t) ? { coin: view.coin, t } : null; if (origin && chartObj && chartObj.replay.on) paint(chartObj.replay.state()); }
    return { paint, setOrigin, get origin() { return origin; } };
  })();

  const Settings = (function () {
    const dlg = $("indDlg");
    let key = null, before = null;
    const esc = (t) => String(window.NexusText ? NexusText.plainText(t) : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    function field(inp, v) {
      const id = `ind-${inp.id}`;
      if (inp.type === "bool") return `<label class="ind-f ind-bool" for="${id}"><input type="checkbox" id="${id}" data-in="${inp.id}"${v ? " checked" : ""}><span>${esc(inp.label)}</span></label>`;
      const ctl = inp.type === "select" ? `<select id="${id}" data-in="${inp.id}">${inp.options.map((o) => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`
        : inp.type === "color" ? `<input type="color" id="${id}" data-in="${inp.id}" value="${v}">`
        : `<input type="number" id="${id}" data-in="${inp.id}" value="${v}" min="${inp.min}" max="${inp.max}" step="${inp.step || 1}" inputmode="decimal">`;
      return `<div class="ind-f"><label for="${id}">${esc(inp.label)}</label>${ctl}</div>`;
    }
    let page = null;
    function paint() {
      const d = Indicators.DEFS[key], v = Indicators.values(key), groups = [];
      for (const inp of d.inputs) { let g = groups.find((x) => x.name === inp.group); if (!g) groups.push((g = { name: inp.group, items: [] })); g.items.push(inp); }
      $("indDlgTitle").textContent = d.name;
      // one page per module, the modules listed on the left (like TradingView's sections), each with its own Show switch first
      if (!groups.some((g) => g.name === page)) page = groups[0].name;
      const many = groups.length > 2, cur = many ? groups.filter((g) => g.name === page) : groups;
      const nav = many ? `<nav class="ind-nav" aria-label="Modules">${groups.map((g) => { const sw = g.items.find((x) => x.show); return `<button type="button" data-page="${esc(g.name)}" aria-current="${g.name === page}">${esc(g.name)}${sw && v[sw.id] === false ? '<span class="ind-off">off</span>' : ""}</button>`; }).join("")}</nav>` : "";
      $("indDlgBody").classList.toggle("paged", many);
      $("indDlgBody").innerHTML = nav + `<div class="ind-page">${cur.map((g) => `<fieldset class="ind-g"><legend>${esc(g.name)}</legend>${g.items.map((inp) => field(inp, v[inp.id])).join("")}</fieldset>`).join("")}</div>`;
      fadeNav();
    }
    // a phone: the modules are one row over the page that scrolls sideways (style.css), the open one in view
    function fadeNav() { const n = $("indDlgBody").querySelector(".ind-nav"); if (n && dlg.open) scrollFade(n, n.querySelector('[aria-current="true"]')); }
    $("indDlgBody").addEventListener("click", (e) => { const b = e.target.closest("[data-page]"); if (b) { page = b.dataset.page; paint(); } });
    function open(k) { key = k; page = null; before = Indicators.values(k); paint(); if (!dlg.open) dlg.showModal(); $("indDlgTitle").focus(); fadeNav(); }
    $("indDlgBody").addEventListener("change", (e) => {
      const t = e.target.closest("[data-in]"); if (!t) return;
      Indicators.set(key, { [t.dataset.in]: t.type === "checkbox" ? t.checked : t.value });
      if (key === "nexus") paintTable();
      if (t.type === "checkbox" && Indicators.DEFS[key].inputs.some((x) => x.id === t.dataset.in && x.show)) paint(); // the "off" mark in the list
    });
    $("indDlgOk").addEventListener("click", () => dlg.close());
    for (const id of ["indDlgCancel", "indDlgClose"]) $(id).addEventListener("click", () => { Indicators.set(key, before); if (key === "nexus") paintTable(); dlg.close(); });
    $("indDlgDefaults").addEventListener("click", () => { Indicators.reset(key); paint(); if (key === "nexus") paintTable(); });
    dlg.addEventListener("cancel", () => { Indicators.set(key, before); }); // Escape is Cancel
    return { open };
  })();
  // 2026-11-18: Nexus added again from the Indicators menu, or its table switched on or off another way than the settings
  // dialog: the table comes or goes at once (it waited for the next switch or its 30 s timer)
  Indicators.onChange(() => { Legend.paint(); const on = !!(chartObj && chartObj.shown().table), has = !!$("cvTable").querySelector("table"); if (on !== has) paintTable(); });

  return { get settled() { return !settling && pendingAt == null; }, /* the replay the address asks for stands */ setReplayOrigin: (t) => Replay.setOrigin(t), setBlindClock(on) { blindClock = !!on; if (chartObj) { chartObj.setBlind(!!on); if (chartObj.replay.on) Replay.paint(chartObj.replay.state()); } }, get replayOrigin() { return Replay.origin; }, show() { const a = fromAddress(); if (a && (a.coin !== view.coin || a.tf !== view.tf || a.at != null)) { view.coin = a.coin; view.tf = a.tf; pendingAt = a.at; if (chartObj) { $("cvCoin").value = view.coin; paintTfs(); paintSym(); load(true); } } if (!chartObj) load(); else writeAddress(); wantDrawing((p) => /^\/chart\//.test(p)); }, showPosition, clearPosition, setReviewDrawings, setDayDrawings, get preview() { return preview; }, openTrade, closeTrade, showRange, context, contextAt, backToEntry, picture, pictureTitle, momentWords, dateHidden, get coinShown() { return nameless() ? "" : view.coin; }, get nameless() { return nameless(); }, get canReach() { return !review && !sim; }, berlinStamp, mark, gotoMoment, tryPosition, dropLesson, reviewTradeId(id) { if (review) review.t.id = id; }, reviewTrade(t) { if (review && review.t.id === t.id) review.t = Object.assign(review.t, { fixed: t.fixed, submitted: t.submitted, off: t.off, orderAt: t.orderAt }); }, entryMoment, mount, unmount, pictureCanvas, tablePicture, whenIn, chartKey, openDay, closeDay, dayGo, get day() { return sim ? { edge: sim.edge, drawings: sim.drawings } : null; }, get review() { return review; }, get chart() { return chartObj; }, get tools() { return tools; }, get view() { return view; } };
})();
