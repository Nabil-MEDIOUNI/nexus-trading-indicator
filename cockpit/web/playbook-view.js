// The Playbook (D143, 10.10, docs/cockpit.md 0.11 F): one page per validated setup with its rules, its numbers and every trade that
// carries its name. The setups come from the research folder, so a change of a setup's rules or numbers there changes the page:
// the edge program's accepted setups (research/edge/04_setups/*.md), the second round's nine (research/session-edge2/v2/i3/setups.md)
// and the trader's own London setups (the names of the trades in the Review). "Every trade in Found" opens the Review's Found list
// filtered by the setup. Address: /playbook, the setup in ?s=.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  let setups = null, variants = null, retired = []; // variants: the autopsy program's setups file (D145), for the diagrams (D151)
  async function api(url) { const r = await fetch(url, { cache: "no-store" }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; }
  // the setups: title, where it comes from, the markdown of its rules and numbers
  async function load() {
    const out = [];
    // D145: the autopsy program's setups first, the ones in Found and in the detector (60 percent in each of the last 4 years)
    try {
      const t = (await api("/api/research/file?path=research/autopsy/04_setups/setups.md")).text;
      for (const part of t.split(/^## /m).slice(1)) { const [head, ...rest] = part.split("\n"); if (/together/i.test(head)) continue; const title = head.replace(/^\d+\.\s*/, "").trim(); out.push({ key: "a|" + title, title, group: "The setups in Found and in the detector: 60 percent in each of the last 4 years (D145)", md: rest.join("\n") }); }
    } catch (e) { /* the file is optional */ }
    const files = (await api("/api/research/list")).files.map((f) => f.path);
    for (const p of files.filter((x) => /^research\/edge\/04_setups\/\d\d_.*\.md$/.test(x)).sort()) {
      const t = (await api(`/api/research/file?path=${encodeURIComponent(p)}`)).text, title = (/^#\s+(.*)$/m.exec(t) || [, p])[1];
      out.push({ key: p, title, group: "The record of the edge program (D144): half won on ten years, kept as the record, not in Found", md: t.replace(/^#\s+.*$/m, "") });
    }
    try {
      const t = (await api("/api/research/file?path=research/session-edge2/v2/i3/setups.md")).text;
      for (const part of t.split(/^## /m).slice(1)) { const [head, ...rest] = part.split("\n"); if (/together/i.test(head)) continue; const title = head.replace(/^\d+\.\s*/, "").trim(); out.push({ key: "r2|" + title, title, group: "The record of the second round (D139): half won, kept as the record, not in Found", md: rest.join("\n") }); }
    } catch (e) { /* the file is optional */ }
    // D157, the trader: "setups that still say mine ... I don't want to separate mine from the other setups": the Review's trade names
    // are no setup group of their own any more
    return out;
  }
  const curKey = () => new URLSearchParams(location.search).get("s");
  async function render() {
    const el = $("setupsBody"); if (!el) return;
    if (!setups) { el.innerHTML = '<div aria-busy="true">' + '<span class="skel-bar" style="width:80%;height:14px;margin:14px 0"></span>'.repeat(6) + '</div>'; try { setups = await load(); } catch (e) { setups = []; } }
    if (!variants) { try { variants = (await api("/api/backtest/setups")).setups || []; } catch (e) { variants = []; } }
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
      return `<figure class="dg-fig">${NexusDiagrams.chain({ kind: rev ? "rev" : "cont", first: m[3] === "high" ? 1 : m[3] === "low" ? -1 : 0, ref: m[2] || "", window: m[1] || "", entry: r.conf === 2 ? "15m" : "5m", target: r.target === 0 ? "the next level" : `${r.target || 1.5}R` })}<figcaption>The chain of every variant of this family. The conditions of each variant are in the table below.</figcaption></figure>
        <figure class="dg-fig">${NexusDiagrams.years(vs, ["2022 to 2023", "2023 to 2024", "2024 to 2025", "2025 to 2026"])}<figcaption>${vs.length} variant${vs.length === 1 ? "" : "s"}, each at 60 percent or more in every one of the 4 years.</figcaption></figure>`;
    })() : "";
    const homeTable = () => {
      const fams = {};
      for (const v of variants || []) { const f = (fams[v.family] ||= { n: 0, won: 0, R: 0, k: 0 }); f.n += v.n; f.won += v.n * v.win; f.R += v.n * v.avgR; f.k++; }
      const rows = Object.entries(fams).sort((a, b) => b[1].n - a[1].n).map(([name, f]) => `<tr><td><a href="/backtest/setups?s=${encodeURIComponent("a|" + name)}" data-setup="${esc("a|" + name)}">${esc(name)}</a></td><td>${f.k}</td><td>${f.n}</td><td>${Math.round((100 * f.won) / f.n)}%</td><td>${(f.R / f.n >= 0 ? "+" : "") + (f.R / f.n).toFixed(2)}R</td></tr>`).join("");
      return rows ? `<table class="dg-table"><thead><tr><th>Family</th><th>Variants</th><th>Trades, each variant counted</th><th>Won</th><th>R a trade</th></tr></thead><tbody>${rows}</tbody></table>` : "";
    };
    const nFam = new Set((variants || []).map((v) => v.family)).size;
    const body = s
      ? `<h2>${esc(s.title)}</h2><p class="set-lead">${esc(s.group)}.</p>${s.key.startsWith("a|") ? retireHtml(s.title) : ""}${`<p class="lab-btns"><a class="btn" href="/backtest/found?setup=${encodeURIComponent(s.title)}">Every trade of this setup in Found</a></p>`}${pic}<div class="md">${NexusMarkdown.render(s.md)}</div>`
      : `<h2>Backtest</h2><p class="set-lead">The system's setups and every trade they found on the last 4 years.</p>${root.NexusDiagrams && variants ? `<figure class="dg-fig">${NexusDiagrams.road({ candidates: 1030481, rules: 392, shuffled: "about one in five as many", randomGap: 10, setups: variants.length, families: nFam, trades: 26385 })}<figcaption>How a setup gets here: every candidate of the 4 years, the conditions, the judge, then Found and the live detector.</figcaption></figure>` : ""}<h3>The ${nFam} families</h3><p class="k">A family is one window, one level and one kind of trade. Its variants are the condition sets the search kept, each judged on its own.</p>${homeTable()}`;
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
  root.PlaybookView = { show: render, reload: () => { setups = null; return render(); } };
})(window);
