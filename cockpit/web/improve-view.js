// Improve: every setup family the detector runs with its backtest and forward record, in the order of their rank. A setup
// is improved, retired or replaced only at the trader's word, never here: the page reads (GET /api/setups/records). The pieces are the page's own (.rp-card, .rp-table, .pill).
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const pct = (x) => (Number.isFinite(x) ? `${Math.round(100 * x)}%` : "-");
  // the page's empty state, written once (ui-kit.js emptyState draws it)
  const EMPTY = { none: { icon: "improve", title: "No setup runs yet", text: "Each setup's backtest and forward record shows here once the setup runs." } };
  let fams = null, error = "", shown = false;

  async function load() {
    try {
      const r = await fetch("/api/setups/records", { cache: "no-store" }), j = await r.json().catch(() => ({}));
      if (r.ok) { fams = j.families || []; error = ""; } else error = (j && j.error && (j.error.message || j.error)) || "The setups could not be read.";
    } catch (e) { error = "The server does not answer."; }
    paint();
  }
  const winOf = (x) => (x && x.n ? x.won / x.n : NaN);
  function row(f) {
    const b = f.backtest || {}, fw = f.forward || {};
    return `<tr><th scope="row">${esc(f.family)}</th><td class="num">${b.n || 0}</td><td class="num">${pct(winOf(b))}</td><td class="num">${fw.n || 0}</td><td class="num">${pct(winOf(fw))}</td></tr>`;
  }
  function paint() {
    const body = $("improveBody"); if (!body || !shown) return;
    const head = '<div class="rp-head"><h2>Improve</h2></div><p class="rp-says">Each setup’s backtest and forward record. Nothing here changes a setup: you decide.</p>';
    if (error) { body.innerHTML = head + `<p class="k" role="alert">${esc(error)}</p>`; return; }
    if (!fams) { body.innerHTML = head + '<div aria-busy="true"><span class="skel-bar" style="width:60%;height:14px;margin:12px 0"></span></div>'; return; }
    if (!fams.length) { body.innerHTML = head + emptyState(EMPTY.none); return; }
    const list = fams.slice().sort((a, z) => (a.rank || 1e9) - (z.rank || 1e9));
    body.innerHTML = head + `<section class="rp-card"><div class="tbl-wrap"><table class="rp-table improve-table"><thead><tr><th scope="col">Setup</th><th scope="col" class="num">Backtest</th><th scope="col" class="num">Won</th><th scope="col" class="num">Forward</th><th scope="col" class="num">Won</th></tr></thead><tbody>${list.map(row).join("")}</tbody></table></div></section>`;
  }
  root.ImproveView = { show() { shown = true; paint(); load(); }, hide() { shown = false; } };
})(window);
