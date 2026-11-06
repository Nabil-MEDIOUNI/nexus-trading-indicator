// The Backtest's families: one page per family with its chain, its years and its setups in one table, from the setups file of the
// research folder (research/autopsy/04_setups/setups.json, the families' order from setups.md), so a change there changes the
// page. "Every trade of this setup in Found" opens the Backtest's trade list filtered by the family. Address: /backtest/setups,
// the family in ?s=. The numbers are the setups' own, recounted to today on the fixed engine, never rounded up to a claim.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  let setups = null, variants = null, retired = []; // variants: the autopsy program's setups file (D145), for the diagrams (D151)
  async function api(url) { const r = await fetch(url, { cache: "no-store" }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; }
  // the setups: title, where it comes from, the markdown of its rules and numbers
  async function load() {
    const out = [];
    // D145: the autopsy program's setups first, the ones in Found and in the detector (60 percent in each of the last 4 years)
    // the families' notes are written with the first setup: with no setup there is no file to ask for (no 404 on an empty repo)
    if (!(variants || []).length) return out;
    try {
      const t = (await api("/api/research/file?path=setups/setups.md")).text;
      for (const part of t.split(/^## /m).slice(1)) { const [head, ...rest] = part.split("\n"); if (/together/i.test(head)) continue; const title = head.replace(/^\d+\.\s*/, "").trim(); out.push({ key: "a|" + title, title, group: "The families the detector runs", md: rest.join("\n") }); }
    } catch (e) { /* the file is optional */ }
    // D157, the trader: "setups that still say mine ... I don't want to separate mine from the other setups": the Review's trade names
    // are no setup group of their own any more
    return out;
  }
  const curKey = () => new URLSearchParams(location.search).get("s");
  async function render() {
    const el = $("setupsBody"); if (!el) return;
    if (!setups) el.innerHTML = '<div aria-busy="true">' + '<span class="skel-bar" style="width:80%;height:14px;margin:14px 0"></span>'.repeat(6) + '</div>';
    if (!variants) { try { variants = (await api("/api/backtest/setups")).setups || []; } catch (e) { variants = []; } }
    if (!setups) { try { setups = await load(); } catch (e) { setups = []; } }
    const key = curKey(), s = setups.find((x) => x.key === key) || null;
    try { retired = (await api("/api/settings")).settings.retired || []; } catch (e) { /* the last known */ }
    const groups = [...new Set(setups.map((x) => x.group))];
    // D148: the Backtest's menu: the families, then Found and Research as pages of their own
    const top = `<a href="/backtest/setups"${!key ? ' aria-current="page"' : ""} data-setup="">The road of the program</a><a href="/backtest/found">Found: every backtested trade</a><a href="/backtest/research">Research: the record</a>`;
    const nav = top + groups.map((g) => `<h3 class="rs-shelf">${esc(g)}</h3>${setups.filter((x) => x.group === g).map((x) => `<a href="/backtest/setups?s=${encodeURIComponent(x.key)}" data-setup="${esc(x.key)}"${x.key === key ? ' aria-current="page"' : ""}>${esc(x.title)}</a>`).join("")}`).join("");
    // D151: a family's page opens with its chain and its years drawn from the setups' numbers; the home draws the road
    const vs = s && s.key.startsWith("a|") ? (variants || []).filter((v) => v.family === s.title) : [];
    const pic = vs.length && root.NexusDiagrams ? (() => {
      const v0 = vs[0], r = v0.rule || {}, rev = v0.base === "C" ? true : r.kind === 1;
      const m = /^(.*?): (.*?) (high or low|high|low) (reversal|break)$/.exec(s.title) || /^(.*?): 5m structure break$/.exec(s.title) || [];
      return `<figure class="dg-fig">${NexusDiagrams.chain({ kind: rev ? "rev" : "cont", first: m[3] === "high" ? 1 : m[3] === "low" ? -1 : 0, ref: m[2] || "", window: m[1] || "", entry: r.conf === 2 ? "15m" : "5m", target: r.target === 0 ? "the next level" : `${r.target || 1.5}R` })}<figcaption>The chain of every setup of this family. The conditions of each setup are in the table below.</figcaption></figure>
        <figure class="dg-fig">${NexusDiagrams.years(vs, ["2022 to 2023", "2023 to 2024", "2024 to 2025", "2025 to today"])}<figcaption>${vs.length} setup${vs.length === 1 ? "" : "s"}, their win rate by year, recounted to today on the fixed engine.</figcaption></figure>`;
    })() : "";
    // the family's setups in one table: the conditions in plain words, the entry, the stop, the target and the record
    const pct = (v) => `${Math.round(100 * v)}%`, signR = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}R`;
    const setupTable = () => {
      const rows = vs.slice().sort((a, b) => b.n - a.n).map((v) => { const r = v.rule || {}; return `<tr><td>${esc(v.key)}</td><td>${esc((r.words || []).join(", ") || "none")}</td><td>${r.conf === 2 ? "15m" : "5m"} ${r.entry === "mid" ? "middle of the turn" : "close"}</td><td>past the ${esc(r.stopKind || "sweep")}</td><td>${r.target === 0 ? "the next level" : `${r.target || 1.5}R`}</td><td>${v.n}</td><td>${pct(v.win)}</td><td>${signR(v.avgR)}</td></tr>`; }).join("");
      const n = vs.reduce((a, v) => a + v.n, 0), won = vs.reduce((a, v) => a + v.n * v.win, 0), R = vs.reduce((a, v) => a + v.n * v.avgR, 0);
      return rows ? `<table class="dg-table"><thead><tr><th>Setup</th><th>Conditions</th><th>Entry</th><th>Stop</th><th>Target</th><th>Trades</th><th>Won</th><th>R a trade</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td>The family</td><td colspan="4">${vs.length} setup${vs.length === 1 ? "" : "s"}</td><td>${n}</td><td>${pct(won / n)}</td><td>${signR(R / n)}</td></tr></tfoot></table>` : "";
    };
    const homeTable = () => {
      const fams = {};
      for (const v of variants || []) { const f = (fams[v.family] ||= { n: 0, won: 0, R: 0, k: 0 }); f.n += v.n; f.won += v.n * v.win; f.R += v.n * v.avgR; f.k++; }
      const rows = Object.entries(fams).sort((a, b) => b[1].n - a[1].n).map(([name, f]) => `<tr><td><a href="/backtest/setups?s=${encodeURIComponent("a|" + name)}" data-setup="${esc("a|" + name)}">${esc(name)}</a></td><td>${f.k}</td><td>${f.n}</td><td>${Math.round((100 * f.won) / f.n)}%</td><td>${(f.R / f.n >= 0 ? "+" : "") + (f.R / f.n).toFixed(2)}R</td></tr>`).join("");
      const n = Object.values(fams).reduce((a, f) => a + f.n, 0), won = Object.values(fams).reduce((a, f) => a + f.won, 0), at60 = (variants || []).filter((v) => v.win >= 0.6).length;
      return rows ? `<table class="dg-table"><thead><tr><th>Family</th><th>Setups</th><th>Trades, each setup counted</th><th>Won</th><th>R a trade</th></tr></thead><tbody>${rows}</tbody></table><p class="k">${(variants || []).length} setups, ${n.toLocaleString("en-US")} trades, ${Math.round((100 * won) / n)} percent won, ${at60} setups at 60 percent or more on their own trades. Recounted on the fixed engine over the last four years to today.</p>` : "";
    };
    const nFam = new Set((variants || []).map((v) => v.family)).size;
    const body = s
      ? `<h2>${esc(s.title)}</h2><p class="set-lead">${esc(s.group)}.</p>${s.key.startsWith("a|") ? retireHtml(s.title) : ""}${`<p class="lab-btns"><a class="btn" href="/backtest/found?setup=${encodeURIComponent(s.title)}">Every trade of this setup in Found</a></p>`}${pic}${vs.length ? setupTable() : `<div class="md">${NexusMarkdown.render(s.md)}</div>`}`
      : !nFam
        ? `<h2>Backtest</h2><p class="set-lead">No setup runs at the moment.</p><p class="dg-empty">The first family that passes the judge of the research is listed here and run by the detector.</p>`
        : `<h2>Backtest</h2><p class="set-lead">The families the detector runs and every trade they found, recounted to today.</p><h3>The ${nFam} families</h3><p class="k">A family is one window, one reference level and one kind of trade. Its setups are the condition sets the search kept on the four years to 25 April 2026, each judged on its own. Live offers their trades in the book's order from the day the detector is started, and the forward record is their exam.</p>${homeTable()}`;
    el.innerHTML = `<div class="set-wrap rs-wrap"><nav class="set-nav rs-nav" aria-label="Setups">${nav}</nav><article class="set-body rs-body">${body}</article></div>`;
    document.title = `${s ? s.title : "Setups"} | Nexus Cockpit`;
  }
  // D157, the trader: "remove the losing setups from detection": a family can be retired and brought back. Retired, the live
  // detector's new trades of it stay out and it never alerts; its trades so far keep their place in Forward and Backtest.
  function retireHtml(name) {
    const off = retired.includes(name);
    return `<div class="set-retire${off ? " off" : ""}" role="group" aria-label="Live detection"><span class="k">${icon(off ? "i-stop" : "i-live")}${off ? "Retired: no new trades, no alerts" : "Detected live"}</span><button type="button" class="btn sm" id="setRetire" data-family="${esc(name)}" aria-pressed="${off}">${off ? "Detect it again" : "Retire"}</button></div>`;
  }
  const icon = (id) => `<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  document.addEventListener("click", async (e) => {
    const b = e.target.closest && e.target.closest("#setRetire"); if (!b) return;
    const name = b.dataset.family, next = retired.includes(name) ? retired.filter((x) => x !== name) : retired.concat([name]);
    b.disabled = true;
    try {
      const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ retired: next }) }), j = await r.json();
      if (!r.ok) throw new Error(j.message || j.error || "Not saved");
      retired = j.settings.retired || []; document.dispatchEvent(new CustomEvent("nexus-settings", { detail: { settings: j.settings } }));
      if (typeof toast === "function") toast(retired.includes(name) ? "Retired. It raises no new trade." : "Detected live again.", false);
      await render(); const nb = $("setRetire"); if (nb) nb.focus();
    } catch (err) { if (typeof toast === "function") toast("Not saved: " + err.message, true); b.disabled = false; }
  });
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest(".rs-nav a[data-setup]"); if (!a) return;
    e.preventDefault(); history.pushState({ nx: 1 }, "", a.getAttribute("href")); render();
  });
  root.PlaybookView = { show: render, reload: () => { setups = null; variants = null; return render(); } };
})(window);
