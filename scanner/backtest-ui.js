// Backtest tab: one coin from Binance through the same engine, fee included. Results are hypothetical.
// Uses the same table, detail drawer and chart as the live tab.

const btBars = {};           // `${coin}|${tf}` -> candles of the last run
const btCache = new Map();   // `${coin}|${tf}|${days}` -> candles, so a second run of the same coin is instant
let btRows = [];
const btSort = { id: "time", dir: -1 };
window.__stats.backtestMs = null;

for (const k of Object.keys(KRAKEN_PAIRS)) {
  const opt = document.createElement("option");
  opt.value = k; opt.textContent = k + "/USD"; if (k === "BTC") opt.selected = true;
  $("symbol").appendChild(opt);
}

// The form values are remembered on this computer, so a reload or a visit to another tab finds the run the way you left it.
const BT_KEY = "nexusBacktest", BT_FIELDS = ["symbol", "daysBack", "btAccountSize", "btRiskPctA", "btRiskPctAPlus"];
try {
  const saved = JSON.parse(localStorage.getItem(BT_KEY) || "{}");
  for (const id of BT_FIELDS) if (saved[id] != null && (id !== "symbol" || KRAKEN_PAIRS[saved[id]])) $(id).value = saved[id];
} catch (e) { /* storage blocked */ }
BT_FIELDS.forEach((id) => $(id).addEventListener("input", () => {
  try { localStorage.setItem(BT_KEY, JSON.stringify(Object.fromEntries(BT_FIELDS.map((k) => [k, $(k).value])))); } catch (e) { /* storage blocked */ }
}));

const btGroup = dayGroups("bt", () => renderBtTable());
const btTable = makeTable($("btTable"), tradeColumns(), {
  caption: "Backtest trades",
  group: btGroup,
  onSort: (id) => { const c = tradeColumns().find((x) => x.id === id); if (!c || !c.sort) return; Object.assign(btSort, btSort.id === id ? { dir: -btSort.dir } : { id, dir: id === "coin" ? 1 : -1 }); renderBtTable(); },
  onRow: (k) => { const r = btRows.find((x) => x.key === k); if (r) openDetail(r); },
  onAction: (a, k, el) => {
    const r = btRows.find((x) => x.key === k); if (!r) return;
    if (a === "copytrade") copyText(tradeText(r), "the trade").then((ok) => { if (ok && el) flashDone(el); });
    else if (a === "tv") drawOnTradingView(r, el);
  },
});
function renderBtTable() {
  const grouped = btSort.id === "time" && btRows.length > 0;
  btTable.render(btRows, { sort: btSort, empty: "Run a backtest to see trades here.", now: Date.now(), selectedKey: detailRow && detailRow.key, dim: (r) => r.skipped, grouped, groupStats: grouped ? dayStats(btRows, btGroup) : null });
}

// One A+ loss ends the day and the 1% daily cap ends it too, per New York day. Later setups that day are marked skipped.
function applyDailyRiskGate(rows, accountSize) {
  const cap = accountSize * 0.01, sorted = rows.slice().sort((a, b) => a.time - b.time), day = {};
  for (const r of sorted) {
    const d = nyDayOf(r.time), st = day[d] || (day[d] = { loss: 0, stopped: false, why: "" });
    if (st.stopped) { r.skipped = true; r.skipReason = st.why; continue; }
    r.skipped = false;
    if (r.outcome === "loss") {
      st.loss += Math.abs(r.dollarResult);
      if (r.grade === "A+") { st.stopped = true; st.why = "an A+ loss ends the day"; }
      else if (st.loss >= cap) { st.stopped = true; st.why = "1% daily loss cap reached"; }
    }
  }
  return sorted;
}

async function btSeries(coin, tf, days, onStep) {
  const key = `${coin}|${tf}|${days}`;
  if (btCache.has(key)) { onStep(); return btCache.get(key); }
  const bars = (await fetchSeries("binance", coin, tf, days)).slice(0, -1); // the newest candle is still forming
  btCache.set(key, bars);
  onStep();
  return bars;
}

async function runBacktest() {
  const btn = $("runBtn"), status = $("status"), prog = $("btProgress");
  const coin = $("symbol").value, days = Math.min(365, Math.max(5, +$("daysBack").value || 200));
  const account = Math.max(1, +$("btAccountSize").value || 5000), riskA = Math.max(0, +$("btRiskPctA").value || 0.5) / 100, riskAP = Math.max(0, +$("btRiskPctAPlus").value || 1) / 100;
  const lbl = btn.querySelector(".lbl");
  btn.disabled = true; btn.classList.add("loading"); lbl.textContent = "Running..."; prog.hidden = false; $("btCaution").hidden = true;
  const t0 = performance.now();
  try {
    const htf = Math.max(days + 60, 120), plan = [["m5", "5m", days], ["m15", "15m", days], ["h1", "1h", htf], ["h4", "4h", htf], ["d", "1d", htf]];
    let step = 0; const raw = {};
    setText(status, `Loading ${coin} candles from Binance, 0 percent`);
    await Promise.all(plan.map(async ([k, label, d]) => {
      raw[k] = await btSeries(coin, label, d, () => { const pct = Math.round((++step / plan.length) * 100); prog.firstElementChild.style.width = pct + "%"; setText(status, `Loading ${coin} candles from Binance, ${pct} percent`); });
      btBars[`${coin}|${label}`] = raw[k];
    }));
    setText(status, `Running the engine on ${coin}, 100 percent`);
    await new Promise((r) => setTimeout(r, 0));
    const c = NexusSetups.prepare(raw, { fee: 0.0005 });
    const res = NexusSetups.scan(c, NexusSetups.STYLES);
    const rows = res.setups.map((s) => Object.assign(NexusLive.toUi(s, coin, { accountSize: account, riskPctA: riskA, riskPctAPlus: riskAP }), { backtest: true, key: "bt|" + coin + "|" + s.key }));
    btRows = applyDailyRiskGate(rows, account);
    if (detailRow && detailRow.backtest) closeDetail();
    renderBtSummary();
    renderBtTable();
    window.__stats.backtestMs = Math.round(performance.now() - t0);
    const spanDays = raw.m15.length ? Math.round((raw.m15[raw.m15.length - 1].time - raw.m15[0].time) / 86400000) : 0;
    setText(status, `Done in ${fmtNum(window.__stats.backtestMs / 1000, 1)} s. ${coin}, ${spanDays} days of candles (${days} asked), net of the 0.05% fee per side.`);
    $("btCaution").hidden = days >= 700;
  } catch (err) { console.error(err); setText(status, "Error: " + err.message); }
  finally { btn.disabled = false; btn.classList.remove("loading"); lbl.textContent = "Run backtest"; prog.hidden = true; prog.firstElementChild.style.width = "0"; }
}

function renderBtSummary() {
  const counted = btRows.filter((r) => !r.skipped), done = counted.filter((r) => r.outcome === "win" || r.outcome === "loss");
  const wins = done.filter((r) => r.outcome === "win"), losses = done.filter((r) => r.outcome === "loss");
  const exp = done.length ? done.reduce((a, r) => a + r.rMultiple, 0) / done.length : 0, net = done.reduce((a, r) => a + r.dollarResult, 0);
  const tone = (n) => (n > 0 ? " pos" : n < 0 ? " neg" : "");
  const tile = (k, v, cls) => `<div class="stat"><span class="k">${k}</span><b class="v${cls || ""}">${v}</b></div>`;
  const parts = [tile("setups", counted.length), tile("graded A+", counted.filter((r) => r.grade === "A+").length)];
  if (done.length) parts.push(tile("win rate", Math.round(100 * wins.length / done.length) + "%"), tile("average R after fees", fmtR(exp), tone(exp)), tile("net", fmtUsd(net), tone(net)), tile("losses", losses.length));
  if (counted.length - done.length) parts.push(tile("still open", counted.length - done.length));
  if (btRows.length - counted.length) parts.push(tile("skipped by the daily rules", btRows.length - counted.length));
  setHTML($("summary"), btRows.length ? parts.join("") : `<p class="bt-empty">No setups found in this period. Try more days or another coin.</p>`);
}

$("runBtn").addEventListener("click", runBacktest);
