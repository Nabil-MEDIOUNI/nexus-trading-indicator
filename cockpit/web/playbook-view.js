// The Playbook (D143, 10.10, docs/cockpit.md 0.11 F): one page per validated setup with its rules, its numbers and every trade that
// carries its name. The setups come from the research folder, so a change of a setup's rules or numbers there changes the page:
// the edge program's accepted setups (research/edge/04_setups/*.md), the second round's nine (research/session-edge2/v2/i3/setups.md)
// and the trader's own London setups (the names of the trades in the Review). "Every trade in Found" opens the Review's Found list
// filtered by the setup. Address: /playbook, the setup in ?s=.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  let setups = null;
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
    try {
      const trades = (await api("/api/lab/trades")).trades.filter((x) => !x.deletedAt && x.source === "mine" && x.name);
      const by = {}; for (const x of trades) (by[x.name] ||= []).push(x);
      for (const [name, list] of Object.entries(by)) {
        const done = list.filter((x) => x.result && x.result.exit), won = done.filter((x) => x.result.R > 0).length;
        out.push({ key: "mine|" + name, title: name, group: "Your own setups (the Review's trades)", md: `${list.length} trade${list.length === 1 ? "" : "s"} of yours carry this name${done.length ? `, ${won} of ${done.length} ended won` : ""}. The script of each is in the Script part of its review.\n\n${list.map((x) => `- [${x.coin} ${x.side === 1 ? "buy" : "sell"}, ${new Date(x.entryTime).toLocaleString("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}${x.grade ? ", " + x.grade : ""}](/review/${encodeURIComponent(x.id)})`).join("\n")}`, mine: true });
      }
    } catch (e) { /* no trades */ }
    return out;
  }
  const curKey = () => new URLSearchParams(location.search).get("s");
  async function render() {
    const el = $("setupsBody"); if (!el) return;
    if (!setups) { el.innerHTML = '<p class="k">Loading the setups…</p>'; try { setups = await load(); } catch (e) { setups = []; } }
    const key = curKey(), s = setups.find((x) => x.key === key) || null;
    const groups = [...new Set(setups.map((x) => x.group))];
    const nav = groups.map((g) => `<h3 class="rs-shelf">${esc(g)}</h3>${setups.filter((x) => x.group === g).map((x) => `<a href="/setups?s=${encodeURIComponent(x.key)}" data-setup="${esc(x.key)}"${x.key === key ? ' aria-current="page"' : ""}>${esc(x.title)}</a>`).join("")}`).join("");
    const body = s
      ? `<h2>${esc(s.title)}</h2><p class="set-lead">${esc(s.group)}.</p>${s.mine ? "" : `<p class="lab-btns"><a class="btn" href="/setups/found?setup=${encodeURIComponent(s.title)}">Every trade of this setup in Found</a></p>`}<div class="md">${NexusMarkdown.render(s.md)}</div>`
      : `<h2>Setups</h2><p class="set-lead">One page per setup: its rules, its numbers, and every trade that carries its name. ${setups.length} setups.</p><p class="k">Pick one on the left. A setup here is one the research kept: its rules were written before the run and it held on data it was not chosen on (D142). Your own setups are the names of your reviewed trades.</p>`;
    el.innerHTML = `<div class="set-wrap rs-wrap"><nav class="set-nav rs-nav" aria-label="Setups">${nav}</nav><article class="set-body rs-body">${body}</article></div>`;
    document.title = `${s ? s.title : "Setups"} | Nexus Cockpit`;
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest(".rs-nav a[data-setup]"); if (!a) return;
    e.preventDefault(); history.pushState({ nx: 1 }, "", a.getAttribute("href")); render();
  });
  root.PlaybookView = { show: render, reload: () => { setups = null; return render(); } };
})(window);
