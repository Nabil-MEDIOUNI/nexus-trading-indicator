// The Research page (D143, 10.10, docs/cockpit.md 0.11 I): the research folder's record in readable form: the edge program's
// summary, the judge's ranked edges, the definitions, the trader's profile, each track's results, the setups, the second round
// and the first studies, the bugs fixed and the changelog, each rendered from its markdown (markdown.js) through the server's
// read only file API. A question the trader asks goes to `research/edge/questions.md` for the next research session.
// Address: /research, the file in ?f=.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // the shelves, in reading order; a file not named here is listed under Everything else
  const SHELVES = [
    ["The autopsy program (D145 to D147)", [["research/autopsy/03_judge/ranked.md", "The judge's list: real against chance, the curve, the setups"], ["research/autopsy/04_setups/setups.md", "The setups and their rules"], ["research/autopsy/00_rules.md", "The rules, written before the runs"], ["research/autopsy/01_autopsy/results.md", "The autopsy of the losers"]]],
    ["The edge program (D142 to D144)", [["research/edge/summary.md", "Summary, Part 1"], ["research/edge/03_judge/ranked_edges.md", "The judge: ranked edges"], ["research/edge/01_definitions.md", "Definitions"], ["research/edge/my_trading_profile.md", "My trading profile"], ["research/edge/00_master_dataset/data_dictionary.md", "The master dataset"], ["research/edge/02_agents/A_killzones/results.md", "Track A, killzone behaviour"], ["research/edge/02_agents/B_ict/results.md", "Track B, ICT"], ["research/edge/02_agents/C_smc/results.md", "Track C, SMC"], ["research/edge/02_agents/D_indicators/results.md", "Track D, indicators"], ["research/edge/02_agents/E_time/results.md", "Track E, time"], ["research/edge/02_agents/F_multitf/results.md", "Track F, multi timeframe"], ["research/edge/02_agents/G_crosscoin/results.md", "Track G, cross coin"], ["research/edge/04_setups/my_trades_match.md", "My trades against the setups"], ["research/edge/bugs_fixed.md", "Bugs fixed"], ["research/edge/questions.md", "Research questions"]]],
    ["The session edge, second round (D139 to D141)", [["research/session-edge2/summary.md", "Summary"], ["research/session-edge2/iterations.md", "The iterations"], ["research/session-edge2/v2/i3/setups.md", "The nine setups"]]],
    ["The session edge, first round (D137)", [["research/session-edge/summary.md", "Summary"], ["research/session-edge/01_session_behavior_study/definitions.md", "Definitions"], ["research/session-edge/01_session_behavior_study/summary.md", "Phase 1, what each killzone does"]]],
    ["The first studies and the rules", [["docs/cockpit.md#0.5", "Concept findings (0.5)"], ["docs/cockpit.md#0.6", "The research program (0.6)"], ["docs/trading-rules.md", "The trading rules"]]],
    ["The changelog", [["CHANGELOG.md", "Changelog"]]],
  ];
  let files = null;
  const fileParam = () => new URLSearchParams(location.search).get("f") || "research/edge/summary.md";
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
