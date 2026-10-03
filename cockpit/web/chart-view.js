// The Chart tab: one coin and timeframe on the Lightweight Charts chart (web/nexus-chart.js), the Nexus layers and the Nexus table.
// The coin and timeframe you chose are remembered on this computer. The chart is created the first time the tab is shown.
const ChartView = (function () {
  const KEY = "nexusChartView", TFS = ["1m", "5m", "15m", "1h", "4h", "1d", "1w", "1M"];
  let view = { coin: "BTC", tf: "15m" }, chartObj = null, tools = null, toolsCoin = null, tableTimer = 0;
  try { view = Object.assign(view, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* storage blocked */ }
  if (!WATCHLIST.includes(view.coin)) view.coin = "BTC";
  if (!TFS.includes(view.tf)) view.tf = "15m";
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(view)); } catch (e) { /* storage blocked */ } };

  $("cvCoin").innerHTML = WATCHLIST.map((c) => `<option value="${c}">${c}USD</option>`).join("");
  $("cvCoin").value = view.coin;
  function paintTfs() { document.querySelectorAll("#cvTfs .tf").forEach((b) => { const on = b.dataset.tf === view.tf; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; }); }
  paintTfs();

  function status(s) {
    const el = $("cvStatus");
    if (s.text !== undefined) { el.textContent = s.text; el.classList.toggle("err", !!s.error); }
  }
  function ensure() {
    if (chartObj) return chartObj;
    chartObj = NexusChart.create($("cvWrap"), { onStatus: status });
    tools = DrawTools.attach(chartObj, { toolbar: $("dtBar"), menu: $("dtMenu") });
    document.querySelectorAll("[data-cvlayer]").forEach((b) => b.setAttribute("aria-pressed", String(!!chartObj.layers[b.dataset.cvlayer])));
    return chartObj;
  }
  function load() {
    ensure().load(view.coin, view.tf); paintTable();
    if (toolsCoin !== view.coin) { toolsCoin = view.coin; tools.setCoin(view.coin); } // drawings belong to the coin, not the timeframe
  }

  // The Nexus table: per timeframe the internal structure, the swing structure and the EMA state, as the map knew them now.
  const arrow = (v) => (v === 1 ? '<span class="up">▲</span>' : v === -1 ? '<span class="down">▼</span>' : v === 0 ? '<span class="flat">◆</span>' : '<span class="flat">-</span>');
  const NAME = { "1w": "Weekly", "1d": "Daily", "4h": "4H", "1h": "1H", "15m": "15m", "5m": "5m", "1m": "1m" };
  async function paintTable() {
    clearTimeout(tableTimer);
    const el = $("cvTable");
    if (!chartObj || !chartObj.layers.table) { el.innerHTML = ""; return; }
    try {
      const d = await (await fetch(`/api/map/state?coin=${view.coin}`, { cache: "no-store" })).json();
      if (!d.available) { el.innerHTML = ""; return; }
      const kz = NexusMarket.sessionOf(Date.now()), kzName = { London: "London", NYAM: "New York AM", NYPM: "New York PM", NYLunch: "New York Lunch", Asia: "Asia" }[kz] || "-";
      el.innerHTML = `<table><thead><tr><th scope="col">TF</th><th scope="col">Int</th><th scope="col">Swing</th><th scope="col">EMA</th></tr></thead><tbody>${d.rows.map((r) => `<tr><td class="tf">${NAME[r.tf]}</td><td>${arrow(r.internal)}</td><td>${arrow(r.swing)}</td><td>${arrow(r.ema)}</td></tr>`).join("")}<tr><td class="tf">KZ</td><td colspan="3">${kzName}</td></tr></tbody></table>`;
    } catch (e) { el.innerHTML = ""; }
    tableTimer = setTimeout(paintTable, 30000);
  }

  $("cvCoin").addEventListener("change", () => { view.coin = $("cvCoin").value; save(); load(); });
  $("cvTfs").addEventListener("click", (e) => { const b = e.target.closest(".tf"); if (!b) return; view.tf = b.dataset.tf; save(); paintTfs(); load(); });
  $("cvTfs").addEventListener("keydown", (e) => {
    const i = TFS.indexOf(view.tf), n = e.key === "ArrowRight" ? (i + 1) % TFS.length : e.key === "ArrowLeft" ? (i + TFS.length - 1) % TFS.length : -1;
    if (n < 0) return;
    e.preventDefault(); view.tf = TFS[n]; save(); paintTfs(); load(); document.querySelector(`#cvTfs [data-tf="${view.tf}"]`).focus();
  });
  document.querySelectorAll("[data-cvlayer]").forEach((b) => b.addEventListener("click", () => {
    const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(on));
    ensure().setLayers({ [b.dataset.cvlayer]: on }); if (b.dataset.cvlayer === "table") paintTable();
  }));
  const setMenu = (open) => { $("cvLayersPanel").hidden = !open; $("cvLayersBtn").setAttribute("aria-expanded", String(open)); };
  $("cvLayersBtn").addEventListener("click", () => setMenu($("cvLayersPanel").hidden));
  document.addEventListener("pointerdown", (e) => { if (!$("cvLayersPanel").hidden && !e.target.closest("#chartTab .layers-menu")) setMenu(false); });
  $("cvFit").addEventListener("click", () => chartObj && chartObj.fit());
  $("cvReset").addEventListener("click", () => chartObj && chartObj.reset());

  return { show() { if (!chartObj) load(); }, get chart() { return chartObj; }, get tools() { return tools; }, get view() { return view; } };
})();
