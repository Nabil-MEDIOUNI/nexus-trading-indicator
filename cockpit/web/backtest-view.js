// Backtest tab: your setups on past Binance candles, through the same engine and rules as the live scan (one trade per coin,
// in R, the settings you approved). All 15 coins or long periods run on the server (cockpit/tools/backtest.js and
// its candle cache, the same run the nightly study uses); one coin also runs in the browser when the server cannot.
// Results are hypothetical. The trades open in the same trade window as live ones.

const btBars = {};           // `${coin}|${tf}` -> candles of the last browser run (the chart of those trades uses them)
const btCache = new Map();   // `${coin}|${tf}|${days}` -> candles, so a second run of the same coin is instant
let btRows = [], btMeta = null;
const btSort = { id: "time", dir: -1 };
window.__stats.backtestMs = null;

for (const k of Object.keys(KRAKEN_PAIRS)) {
  const opt = document.createElement("option");
  opt.value = k; opt.textContent = k + "/USD";
  $("symbol").appendChild(opt);
}
// the setups to test start as the ones that are live (the settings you approved)
const btStyleBoxes = () => [...document.querySelectorAll('input[name="btStyle"]')];
// The live provisional candidates (research/frozen-candidates.json, /api/candidates): one rule per killzone, run on the server with the same
// code as the forward recorder. They are listed next to the killzone system so all three killzones can be backtested.
let btCandidates = [];
try { btCandidates = (JSON.parse(localStorage.getItem("nexusBtSetups") || "[]") || []).filter((c) => c.cand).map((c) => ({ specId: c.id, livePattern: c.name })); } catch (e) { /* storage blocked: the list arrives from the server */ } // the candidates of the last visit, until the server answers
const btCandIds = () => new Set(btCandidates.map((c) => c.specId));
function btDefaultStyles() {
  const liveStyles = NexusDetector.liveStyles(), live = liveStyles.map((s) => s.id).concat(btCandidates.map((c) => c.specId));
  // a style you approved as live (Evidence page, Valid) is listed here too, so what runs live can be backtested
  const first = btStyleBoxes()[0], host = first && first.closest("label") && first.closest("label").parentElement;
  if (host) for (const st of liveStyles) if (!btStyleBoxes().some((b) => b.value === st.id)) {
    const lab = document.createElement("label"); lab.className = "check-inline";
    const input = document.createElement("input"); input.type = "checkbox"; input.name = "btStyle"; input.value = st.id;
    lab.appendChild(input); lab.appendChild(document.createTextNode(st.name)); first.closest("label").after(lab);
  }
  for (const c of btCandidates) if (host && !btStyleBoxes().some((b) => b.value === c.specId)) {
    const lab = document.createElement("label"); lab.className = "check-inline";
    const input = document.createElement("input"); input.type = "checkbox"; input.name = "btStyle"; input.value = c.specId;
    lab.appendChild(input); lab.appendChild(document.createTextNode(btCandName(c))); btStyleBoxes().pop().closest("label").after(lab);
  }
  // A row from an earlier visit's cached nexusBtSetups (or an earlier candidate fetch this same visit) whose id is no longer a
  // live detector style or a current candidate is a retired spec: drop its checkbox rather than leave it stuck showing "not
  // live" forever. A style you once approved and later un-approved is not orphaned this way, only a row that came from the
  // cache or a stale candidate id, so this never removes the killzone system's own checkbox.
  const liveIds = new Set(liveStyles.map((s) => s.id)), candSpecIds = btCandIds();
  for (const b of btStyleBoxes()) if (!liveIds.has(b.value) && !candSpecIds.has(b.value)) b.closest("label").remove();
  const candIds = btCandIds();
  btStyleBoxes().forEach((b) => {
    b.checked = live.includes(b.value);
    // a small tag says which setups the Cockpit trades today
    const lab = b.closest("label"); let tag = lab.querySelector(".live-tag");
    if (!tag) { tag = document.createElement("span"); tag.className = "live-tag"; lab.appendChild(tag); }
    tag.textContent = candIds.has(b.value) ? "provisional" : live.includes(b.value) ? "live" : "not live"; tag.classList.toggle("on", live.includes(b.value));
  });
  // When the approved settings make none of the listed setups live, start with all of them ticked: a form with nothing to run is never the default.
  if (!btStyleBoxes().some((b) => b.checked)) btStyleBoxes().forEach((b) => { b.checked = true; });
  rememberSetups();
}
const btCandName = (c) => String(c.livePattern || c.label).replace(/ \(provisional\)$/, "");
// the boxes are kept on this computer so the next visit draws the same form before the first paint (index.html) and the page does not change size
function rememberSetups() {
  try {
    const ids = btCandIds();
    localStorage.setItem("nexusBtSetups", JSON.stringify(btStyleBoxes().map((b) => { const lab = b.closest("label"), tag = lab.querySelector(".live-tag"); return { id: b.value, name: [...lab.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(""), tag: tag ? tag.textContent : "", on: !!tag && tag.classList.contains("on"), checked: b.checked, cand: ids.has(b.value) }; })));
  } catch (e) { /* storage blocked */ }
}
btDefaultStyles();
fetch("/api/candidates", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && Array.isArray(d.candidates) && d.candidates.length) { btCandidates = d.candidates; btDefaultStyles(); } }).catch(() => { /* the killzone system alone */ });

// The form values are remembered on this computer, so a reload or a visit to another tab finds the run the way you left it.
const BT_KEY = "nexusBacktest3", BT_FIELDS = ["symbol", "daysBack"]; // the killzone system, 0.33% a trade
try {
  const saved = JSON.parse(localStorage.getItem(BT_KEY) || "{}");
  for (const id of BT_FIELDS) if (saved[id] != null && (id !== "symbol" || saved[id] === "ALL" || KRAKEN_PAIRS[saved[id]])) $(id).value = saved[id];
} catch (e) { /* storage blocked */ }
const saveBtForm = () => { try { localStorage.setItem(BT_KEY, JSON.stringify(Object.fromEntries(BT_FIELDS.map((k) => [k, $(k).value])))); } catch (e) { /* storage blocked */ } };
BT_FIELDS.forEach((id) => $(id).addEventListener("input", () => { saveBtForm(); paintPeriod(); }));
function paintPeriod() { document.querySelectorAll("#periodSeg button").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.days === +$("daysBack").value))); }
document.querySelectorAll("#periodSeg button").forEach((b) => b.addEventListener("click", () => { $("daysBack").value = b.dataset.days; saveBtForm(); paintPeriod(); }));
paintPeriod();

const btGroup = dayGroups("bt", () => renderBtTable());
const BT_COLS = columnsFor("backtest");
const btTable = makeTable($("btTable"), BT_COLS, {
  caption: "Backtest trades",
  group: btGroup,
  menu: (key) => { const r = btRows.find((x) => x.key === key); return r ? [{ id: "copytrade", label: "Copy trade", icon: "copy" }, { id: "tv", label: "Draw on TradingView", icon: "chart" }] : []; },
  onSort: (id) => { const c = BT_COLS.find((x) => x.id === id); if (!c || !c.sort) return; Object.assign(btSort, btSort.id === id ? { dir: -btSort.dir } : { id, dir: id === "coin" ? 1 : -1 }); renderBtTable(); },
  onRow: (k) => { const r = btRows.find((x) => x.key === k); if (r) openDetail(r); },
  onAction: (a, k, el) => {
    const r = btRows.find((x) => x.key === k); if (!r) return;
    if (a === "copytrade") copyText(tradeText(r), "the trade").then((ok) => { if (ok && el) flashDone(el); });
    else if (a === "tv") drawOnTradingView(r, el);
  },
});
// 100 trades at a time: a four year run holds thousands, the page stays quick
let btShown = 100;
function btSorted() {
  const c = BT_COLS.find((x) => x.id === btSort.id);
  return !c || !c.sort ? btRows : btRows.slice().sort((a, b) => { const x = c.sort(a), y = c.sort(b); return btSort.dir * (typeof x === "string" ? x.localeCompare(y) : (x > y) - (x < y)); });
}
function renderBtTable() {
  const grouped = btSort.id === "time" && btRows.length > 0, shown = btRows.length > btShown ? btSorted().slice(0, btShown) : btRows;
  let more = $("btMore");
  if (!more) { $("btTable").closest(".tbl-wrap").insertAdjacentHTML("afterend", '<div class="more" id="btMore" hidden><span id="btMoreNote"></span><button class="btn" id="btMoreBtn" type="button">Show more</button></div>'); more = $("btMore"); $("btMoreBtn").addEventListener("click", () => { btShown += 200; renderBtTable(); }); }
  more.hidden = btRows.length <= btShown; setText($("btMoreNote"), `${shown.length} of ${btRows.length} trades`);
  btTable.render(shown, { sort: btSort, empty: "Run a backtest to see trades here.", now: Date.now(), selectedKey: detailRow && detailRow.key, dim: (r) => r.skipped, grouped, groupStats: grouped ? dayStats(btRows, btGroup) : null });
}

async function btSeries(coin, tf, days, onStep) {
  const key = `${coin}|${tf}|${days}`;
  if (btCache.has(key)) { onStep(); return btCache.get(key); }
  const bars = (await fetchSeries("binance", coin, tf, days)).slice(0, -1); // the newest candle is still forming
  btCache.set(key, bars);
  onStep();
  return bars;
}
// One coin in the browser: the candles from Binance, the engine here.
async function browserRun(coin, days, styles, status, prog) {
  const htf = Math.max(days + 60, 120), plan = [["m5", "5m", days], ["m15", "15m", days], ["h1", "1h", htf], ["h4", "4h", htf], ["d", "1d", htf]];
  let step = 0; const raw = {};
  setText(status, `Loading ${coin} candles from Binance, 0 percent`);
  await Promise.all(plan.map(async ([k, label, d]) => {
    raw[k] = await btSeries(coin, label, d, () => { const pct = Math.round((++step / plan.length) * 100); prog.firstElementChild.style.width = pct + "%"; setText(status, `Loading ${coin} candles from Binance, ${pct} percent`); });
    btBars[`${coin}|${label}`] = raw[k];
  }));
  setText(status, `Running the engine on ${coin}`);
  await new Promise((r) => setTimeout(r, 0));
  const c = NexusDetector.prepare(raw, { fee: 0.0005 });
  const res = NexusDetector.scan(c, NexusDetector.STYLES_ALL.filter((s) => styles.includes(s.id)));
  res.setups.forEach((s) => { s.coin = coin; });
  return NexusJournalRules.keepOnePerCoin(res.setups, NexusDetector.TF_MS).kept;
}
// All coins, or long periods: the server runs the same engine on its candle cache.
async function serverRun(coins, days, styles) {
  const res = await fetch("/api/backtest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ coins, days, styles }, btIdea ? { set: btIdea.set } : {})) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || data.error || `the server answered ${res.status}`), { status: res.status });
  return data.trades;
}

// An idea from a nightly run, tried here on top of the live settings (it changes nothing live).
let btIdea = null;
function useBacktestIdea(idea) {
  btIdea = idea;
  let el = $("btIdea");
  if (!el) { $("btRun").insertAdjacentHTML("beforebegin", '<div class="bt-idea" id="btIdea" role="status"></div>'); el = $("btIdea"); }
  el.hidden = !idea;
  if (!idea) return;
  setHTML(el, `<span><b>Trying an idea:</b> ${esc(idea.name)}. It is not live; the result shows what it would have done.</span><button type="button" class="btn" id="btIdeaClear">Stop trying it</button>`);
  $("btIdeaClear").addEventListener("click", () => useBacktestIdea(null));
  $("symbol").value = "ALL";
}
async function runBacktest() {
  const btn = $("runBtn"), status = $("status"), prog = $("btProgress");
  const coin = $("symbol").value, days = Math.min(365, Math.max(5, +$("daysBack").value || 365)); // at most one year: the market of the last year is the one that counts
  const styles = btStyleBoxes().filter((b) => b.checked).map((b) => b.value);
  if (!styles.length) { setText(status, "Choose at least one setup."); return; }
  const account = 5000, risk = 0.0033;
  const lbl = btn.querySelector(".lbl");
  btn.disabled = true; btn.classList.add("loading"); lbl.textContent = "Running..."; prog.hidden = false;
  const t0 = performance.now();
  try {
    let setups, where = "server", skippedCands = false;
    if (coin === "ALL") { setText(status, `Running all 15 coins over ${days} days on the server...`); setups = await serverRun("all", days, styles); }
    else {
      try { setText(status, `Running ${coin} over ${days} days on the server...`); setups = await serverRun(coin, days, styles); }
      catch (e) {
        if ((e.status !== 503 && e.status !== 404) || btIdea) throw e;
        // the browser runs the killzone system only: the provisional candidates need the server's candle history
        const detOnly = styles.filter((id) => !btCandIds().has(id));
        if (!detOnly.length) throw Object.assign(new Error("The provisional candidates run on the server, and it cannot run a backtest here."), { status: e.status });
        skippedCands = detOnly.length < styles.length;
        where = "browser"; setups = await browserRun(coin, days, detOnly, status, prog);
      }
    }
    // Every trade gets the trust the live ranking would have given it (the ranking learned from these same years, so this is a
    // look at the tiers, not proof: the nightly ranking check tests it on trades it never saw).
    const rows = setups.filter((s) => s.outcome !== "unfilled").map((s) => {
      const row = Object.assign(NexusScan.toUi(s, s.coin, { accountSize: account, riskPct: risk }), { backtest: true, key: "bt|" + s.coin + "|" + s.key });
      return NexusRanking.rankSetups([row], rankingModel)[0];
    });
    // Do not gate or skip setups by account size, daily loss or A/A+ risk. Those values are optional display decoration.
    btRows = rows.map((r) => Object.assign(r, { skipped: false, skipReason: null })); btShown = 100;
    btMeta = { coin, days, styles, where, idea: btIdea };
    if (detailRow && detailRow.backtest) closeDetail();
    renderBtSummary();
    renderBtTable();
    window.__stats.backtestMs = Math.round(performance.now() - t0);
    setText(status, `Done in ${fmtNum(window.__stats.backtestMs / 1000, 1)} s. ${coin === "ALL" ? "All 15 coins" : coin}, ${days} days.${skippedCands ? " The provisional candidates were left out: they need the server." : ""}${btIdea ? " With the idea you are trying." : ""}`);
  } catch (err) { console.error(err); setText(status, "Error: " + err.message); }
  finally { btn.disabled = false; btn.classList.remove("loading"); lbl.textContent = "Run backtest"; prog.hidden = true; prog.firstElementChild.style.width = "0"; }
}

// ---- the results: the headline numbers, the curve, and where the result comes from
const STYLE_NAMES = { "killzone-system": "Killzone system", "killzone-sweep": "Killzone sweep", "killzone-level-retest": "Broken level retest", continuation: "Continuation", "poi-reversal": "4H POI reversal" };
function statsOf(list) {
  const n = list.length, wins = list.filter((r) => r.outcome === "win").length, sum = list.reduce((a, r) => a + r.rMultiple, 0);
  let eq = 0, peak = 0, dd = 0, streak = 0, worst = 0;
  for (const r of list) { eq += r.rMultiple; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); streak = r.rMultiple <= 0 ? streak + 1 : 0; worst = Math.max(worst, streak); }
  return { n, winRate: n ? wins / n : 0, exp: n ? sum / n : 0, sum, dd, worst };
}
function curveSvg(list) {
  if (list.length < 2) return "";
  let s = 0; const pts = list.map((r) => ({ t: r.time, v: (s += r.rMultiple) }));
  const W = 960, H = 200, L = 64, R = 12, T = 10, B = 24, t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1;
  const lo = Math.min(0, ...pts.map((p) => p.v)), hi = Math.max(0, ...pts.map((p) => p.v)), span = hi - lo || 1;
  const x = (t) => L + ((t - t0) / Math.max(1, t1 - t0)) * (W - L - R), y = (v) => T + ((hi - v) / span) * (H - T - B);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const day = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit", timeZone: "Europe/Berlin" });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative result in R over the period, ending at ${fmtR(pts[pts.length - 1].v)}">
    <line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" class="c-zero"/><path d="${d}" class="c-line"/>
    <text x="${L - 6}" y="${y(hi) + 4}" class="c-axis" text-anchor="end">${fmtR(hi)}</text><text x="${L - 6}" y="${y(lo) + 4}" class="c-axis" text-anchor="end">${fmtR(lo)}</text>
    <text x="${L}" y="${H - 6}" class="c-axis">${day(t0)}</text><text x="${W - R}" y="${H - 6}" class="c-axis" text-anchor="end">${day(t1)}</text></svg>`;
}
function breakTable(title, list, keyOf, nameOf) {
  const groups = new Map();
  for (const r of list) { const k = keyOf(r); if (k == null) continue; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  if (groups.size < 2 && title !== "By setup") return "";
  const tone = (n) => (n > 0 ? " pos" : n < 0 ? " neg" : "");
  const rows = [...groups.entries()].map(([k, l]) => [k, statsOf(l)]).sort((a, b) => b[1].exp - a[1].exp)
    .map(([k, s]) => `<tr><th scope="row">${esc(nameOf ? nameOf(k) : k)}</th><td class="num">${s.n}</td><td class="num">${Math.round(s.winRate * 100)}%</td><td class="num${tone(s.exp)}">${fmtR(s.exp)}</td><td class="num${tone(s.sum)}">${fmtR(s.sum)}</td></tr>`).join("");
  return `<div class="bt-break" role="region" aria-label="${esc(title)}"><table class="bt-tiers"><caption>${esc(title)}</caption><thead><tr><th scope="col">${esc(title.replace(/^By /, "").replace(/^./, (c) => c.toUpperCase()))}</th><th scope="col" class="num">Trades</th><th scope="col" class="num" title="Win rate">Win</th><th scope="col" class="num" title="R per trade">R/trade</th><th scope="col" class="num">Total</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
// The win rate at which these trades break even: the average loss against the average win plus the average loss.
function breakEven(list) {
  const mean = (l) => l.reduce((a, t) => a + Math.abs(t.rMultiple), 0) / Math.max(1, l.length);
  const w = mean(list.filter((t) => t.rMultiple > 0)), l = mean(list.filter((t) => t.rMultiple <= 0));
  return w + l > 0 ? l / (w + l) : 0;
}
function renderBtSummary() {
  const counted = btRows.filter((r) => !r.skipped), done = counted.filter((r) => r.outcome === "win" || r.outcome === "loss").sort((a, b) => a.time - b.time);
  if (!btRows.length) { setHTML($("summary"), `<p class="bt-empty">No setups found in this period. Try more days, another coin or more setups.</p>`); return; }
  const s = statsOf(done), tone = (n) => (n > 0 ? " pos" : n < 0 ? " neg" : "");
  const tile = (k, v, cls, sub) => `<div class="stat"><span class="k">${k}</span><b class="v${cls || ""}">${v}</b>${sub ? `<span class="s">${sub}</span>` : ""}</div>`;
  const tiles = [
    tile("Trades", String(s.n), "", btMeta ? `${(s.n / btMeta.days).toFixed(1)} a day${btMeta.coin === "ALL" ? " across the 15 coins" : ""}` : ""),
    tile("Win rate", s.n ? Math.round(s.winRate * 100) + "%" : "-", "", s.n ? `these targets need about ${Math.round(breakEven(done) * 100)}% to break even` : ""),
    tile("R per trade", s.n ? fmtR(s.exp) : "-", tone(s.exp), ""),
    tile("Total", s.n ? fmtR(s.sum) : "-", tone(s.sum), ""),
    tile("Deepest drawdown", s.n ? fmtR(-s.dd) : "-", "", `longest losing run: ${s.worst} trades`),
  ].join("");
  const perDay = btMeta ? (s.n / btMeta.days).toFixed(1) : "";
  const mixed = done.some((r) => r.grossR) ? " Provisional candidates are counted before costs, like their research; the killzone system after costs." : "";
  const read = s.n ? `${s.n} trades in ${btMeta ? btMeta.days : "?"} days (${perDay} a day${btMeta && btMeta.coin === "ALL" ? " across the 15 coins" : ""}). ${s.exp > 0 ? "It made R in this period." : "It lost R in this period."} A short period on one coin swings a lot; the Evidence page shows what the nightly study found on all 15 coins.${mixed}` : "";
  const breaks = [
    breakTable("By setup", done, (r) => r.setupName || r.styleId, (k) => STYLE_NAMES[k] || k),
    breakTable("By evidence", done, (r) => { const ev = evidenceFor(r); return ev ? ev.state : null; }, (k) => EVIDENCE[k] || k),
    breakTable("By killzone", done, (r) => r.sess, (k) => SESS_NAME[k] || k),
    btMeta && btMeta.coin === "ALL" ? breakTable("By coin", done, (r) => r.coin) : "",
  ].join("");
  setHTML($("summary"), `<div class="bt-stats">${tiles}</div>${read ? `<p class="bt-read">${esc(read)}</p>` : ""}${done.length > 1 ? `<div class="bt-curve"><h3>Result over time (R)</h3>${curveSvg(done)}</div>` : ""}<div class="bt-breaks">${breaks}</div>`);
}

$("runBtn").addEventListener("click", runBacktest);
