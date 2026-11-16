// The Research page: the trader's docs (the trading rules, the concepts, the ideas), each rendered from its markdown
// (markdown.js) through the server's read only file API. Address: /backtest/research, the file in ?f=.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // the shelves, in reading order; a file not named here is listed under Everything else
  const SHELVES = [
    ["The system", [["docs/trading-rules.md", "The trading rules"], ["docs/concepts/README.md", "The concepts"], ["docs/ideas/README.md", "The ideas"]]],
  ];
  let files = null;
  const fileParam = () => new URLSearchParams(location.search).get("f") || "docs/trading-rules.md";
  async function api(url, body) {
    const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || r.statusText);
    return j;
  }
  function navHtml(cur) {
    const known = new Set(SHELVES.flatMap(([, l]) => l.map(([p]) => p.split("#")[0])));
    const extra = (files || []).filter((f) => !known.has(f.path) && /\.md$/.test(f.path)).map((f) => [f.path, f.path.replace(/^research\//, "")]);
    const shelf = (title, list) => `<h3 class="rs-shelf">${esc(title)}</h3>${list.map(([p, t]) => `<a href="/backtest/research?f=${encodeURIComponent(p)}" data-file="${esc(p)}"${p === cur ? ' aria-current="page"' : ""}>${esc(t)}</a>`).join("")}`;
    return SHELVES.map(([t, l]) => shelf(t, l)).join("") + (extra.length ? shelf("Everything else", extra) : "");
  }
  async function render() {
    const el = $("researchBody"); if (!el) return;
    const cur = fileParam();
    if (!files) { try { files = (await api("/api/research/list")).files; } catch (e) { files = []; } }
    el.innerHTML = `<div class="set-wrap rs-wrap"><nav class="set-nav rs-nav" aria-label="Research">${navHtml(cur)}</nav><article class="set-body rs-body md" id="rsDoc"><div aria-busy="true"><span class="skel-bar" style="width:40%;height:18px;margin:4px 0 16px"></span><span class="skel-bar" style="width:100%;margin:10px 0"></span><span class="skel-bar" style="width:92%;margin:10px 0"></span><span class="skel-bar" style="width:96%;margin:10px 0"></span><span class="skel-bar" style="width:70%;margin:10px 0"></span></div></article></div>`;
    setTitle("Research", "Backtest");
    const doc = $("rsDoc"), [path, section] = cur.split("#");
    try {
      const j = await api(`/api/research/file?path=${encodeURIComponent(path)}${section ? `&section=${encodeURIComponent(section)}` : ""}`);
      doc.innerHTML = `${NexusMarkdown.render(j.text)}${path.endsWith(".csv") ? "" : `<p class="k rs-foot">${esc(path)}${section ? ", section " + esc(section) : ""}</p>`}`;
      if (path.endsWith(".csv")) doc.innerHTML = `<pre class="rs-csv">${esc(j.text.split("\n").slice(0, 400).join("\n"))}</pre><p class="k rs-foot">${esc(path)}, the first 400 lines</p>`;
    } catch (e) { doc.innerHTML = `<p class="lab-empty">This file could not be read: ${esc(e.message)}</p>`; }
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest(".rs-nav a[data-file]"); if (!a) return;
    e.preventDefault();
    history.pushState({ nx: 1 }, "", a.getAttribute("href"));
    render(); const h = document.querySelector("#rsDoc h1, #rsDoc h2"); if (h) { h.tabIndex = -1; h.focus(); }
  });
  root.ResearchView = { show: render };
})(window);
