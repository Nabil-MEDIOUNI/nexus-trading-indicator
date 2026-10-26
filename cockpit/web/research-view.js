// The Research page: the record that stands (the rules, the families, the trading rules, how the system works, the level audit,
// the changelog), each rendered from its markdown (markdown.js) through the server's read only file API. A question the trader
// asks goes to `research/edge/questions.md` for the next research session.
// Address: /research, the file in ?f=.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // the shelves, in reading order; a file not named here is listed under Everything else
  const SHELVES = [
    ["The system", [["research/autopsy/00_rules.md", "The rules of the research, written before the runs"], ["research/autopsy/04_setups/setups.md", "The families and their setups"], ["docs/trading-rules.md", "The trading rules"], ["docs/system.md", "How the system works"]]],
    ["The deep research", [["research/autopsy/07_scenarios/deep.md", "The seven stages, one question at a time, with the hold out read once per round"], ["research/autopsy/08_deep/map.md", "The map of every level in every window"], ["research/autopsy/08_deep/winners_losers.md", "The winners and the losers of the families"], ["research/autopsy/08_deep/search.md", "The search on the pairs without a setup and the retracement entry"], ["research/autopsy/08_deep/changes.md", "The ten changes of round 1"], ["research/autopsy/08_deep/round1.md", "Round 1 on the hold out"], ["research/autopsy/08_deep/round2.md", "Round 2 on the hold out"]]],
    ["The scenario research", [["research/autopsy/07_scenarios/scenarios.md", "The seven scenarios, alone and combined"], ["research/autopsy/07_scenarios/lessons.md", "The loss autopsy loop"], ["research/autopsy/07_scenarios/search.md", "The full search and its exam"], ["research/autopsy/07_scenarios/accounts.md", "The account simulation"]]],
    ["The level audit (D183)", [["research/audit/04_morning_report.md", "The report"], ["research/audit/01_bug_report.md", "The bugs, with a real trade each"], ["research/audit/05_pick_review.md", "The review of the pick"]]],
    ["The questions", [["research/edge/questions.md", "Research questions"]]],
    ["The changelog", [["CHANGELOG.md", "Changelog"]]],
  ];
  let files = null;
  const fileParam = () => new URLSearchParams(location.search).get("f") || "research/autopsy/00_rules.md";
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
    document.title = "Research | Nexus Cockpit";
    const doc = $("rsDoc"), [path, section] = cur.split("#"), asking = path === "research/edge/questions.md";
    // the questions page always offers the form: the file is born with the first question
    const ask = asking ? `<form class="rs-ask" id="rsAsk"><label for="rsQ">A new research question, built on the saved data</label><textarea id="rsQ" rows="3" maxlength="2000" placeholder="For example: does the London reversal at the Asia level hold on the 15m with the stop behind the previous day's level?"></textarea><div class="lab-btns"><button type="submit" class="btn primary">Ask</button></div><p class="k">The next research session takes the first open question, writes its rules before the run, answers it in a file of its own and marks it answered here.</p></form>` : "";
    try {
      const j = await api(`/api/research/file?path=${encodeURIComponent(path)}${section ? `&section=${encodeURIComponent(section)}` : ""}`);
      doc.innerHTML = `${ask}${NexusMarkdown.render(j.text)}${path.endsWith(".csv") ? "" : `<p class="k rs-foot">${esc(path)}${section ? ", section " + esc(section) : ""}</p>`}`;
      if (path.endsWith(".csv")) doc.innerHTML = `<pre class="rs-csv">${esc(j.text.split("\n").slice(0, 400).join("\n"))}</pre><p class="k rs-foot">${esc(path)}, the first 400 lines</p>`;
    } catch (e) { doc.innerHTML = asking ? `${ask}<p class="k">No question asked yet.</p>` : `<p class="lab-empty">This file could not be read: ${esc(e.message)}</p>`; }
    const form = $("rsAsk");
    if (form) form.addEventListener("submit", async (e) => { e.preventDefault(); const q = $("rsQ").value.trim(); if (!q) return; try { await api("/api/research/question", { text: q }); $("rsQ").value = ""; render(); } catch (err) { toast("Not saved: " + err.message, true); } });
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest(".rs-nav a[data-file]"); if (!a) return;
    e.preventDefault();
    history.pushState({ nx: 1 }, "", a.getAttribute("href"));
    render(); const h = document.querySelector("#rsDoc h1, #rsDoc h2"); if (h) { h.tabIndex = -1; h.focus(); }
  });
  root.ResearchView = { show: render };
})(window);
