// Settings (D91, docs/cockpit.md 0.11 C): the trader's data (what is kept and where, export everything, delete everything on a
// typed word, clear this browser), privacy, terms, about and credits. Each part at its own address: /settings/data (the
// first), /settings/privacy, /settings/terms, /settings/about. Plain text: what is true of this app, nothing more.
(function (root) {
  const PARTS = [
    ["data", "Your data"],
    ["privacy", "Privacy"],
    ["terms", "Terms"],
    ["about", "About and credits"],
  ];
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]); // D105
  const partNow = () => { const m = location.pathname.match(/^\/settings\/([a-z]+)/); return m && PARTS.some(([k]) => k === m[1]) ? m[1] : "data"; };
  const ext = (href, text) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;

  const BODY = {
    data: () => `
      <h2>Your data</h2>
      <p class="set-lead">Everything stays on this computer. The Cockpit has no account, no server on the internet and no tracking.</p>
      <h3>What is kept, and where</h3>
      <table class="set-table">
        <thead><tr><th scope="col">What</th><th scope="col">Where</th></tr></thead>
        <tbody>
          <tr><td>Your trades logged by hand, with their screenshots</td><td><code>cockpit/data/journal.json</code>, <code>cockpit/data/screenshots</code></td></tr>
          <tr><td>Your reviews: the talks with Claude, what happened, the verdicts, their versions</td><td><code>cockpit/data/lab</code></td></tr>
          <tr><td>The setups' scripts and what the system missed</td><td><code>cockpit/data/lab</code></td></tr>
          <tr><td>Copies the Cockpit made of your journal and reviews</td><td><code>cockpit/data/backups</code></td></tr>
          <tr><td>Market data: Kraken's candles and the market map (public, the same for anyone)</td><td><code>cockpit/data/candles.sqlite</code> and the folder <code>nexus-cockpit</code> in your local app data</td></tr>
          <tr><td>This browser: your chart view, layers, indicator and drawing settings, panel widths, a cache of reads</td><td>This site's storage in this browser</td></tr>
        </tbody>
      </table>
      <div class="set-actions">
        <div class="set-action">
          <h3>Export everything</h3>
          <p>One file with your journal, your reviews with their talks and versions, the setups' scripts and what the system missed.</p>
          <a class="btn" href="/api/data/export" download="nexus-cockpit-data.json">Export everything</a>
        </div>
        <div class="set-action">
          <h3>Clear this browser</h3>
          <p>The chart view, layers, indicator and drawing settings and panel widths go back to their defaults. Your trades and reviews stay.</p>
          <button type="button" class="btn" id="setClearBrowser">Clear this browser</button>
        </div>
        <div class="set-action danger">
          <h3>Delete everything</h3>
          <p>Deletes your trades, screenshots, reviews, talks, scripts, notes and backups for good. It cannot be undone: export first if you may want them back. The market data stays: it is public.</p>
          <label for="setDeleteWord">Type DELETE to confirm</label>
          <div class="set-row"><input id="setDeleteWord" autocomplete="off" spellcheck="false" placeholder="DELETE"><button type="button" class="btn danger" id="setDelete" disabled>Delete everything</button></div>
        </div>
      </div>
      <p class="set-note" id="setNote" role="status" aria-live="polite"></p>`,
    privacy: () => `
      <h2>Privacy</h2>
      <p class="set-lead">The Cockpit is a tool you run on your own computer. It collects nothing about you for anyone.</p>
      <ul class="set-list">
        <li>No account, no sign in, no analytics, no ads, no cookies. The browser keeps only your settings (see Your data).</li>
        <li>Nothing is sold or shared. There is no server of the Cockpit on the internet.</li>
      </ul>
      <h3>The outside services it talks to, and what they get</h3>
      <ul class="set-list">
        <li><b>Kraken</b> (${ext("https://www.kraken.com", "kraken.com")}): the prices and candles of the coins you open, from its public API and price socket, and its public archive of past trades. Kraken gets which coin and timeframe were asked, as for anyone; no account, no key.</li>
        <li><b>Claude</b> (Anthropic): only when you press a Claude button. The Cockpit runs the Claude Code program on this computer with that trade's review and a picture of the chart. It reaches Anthropic under your own Claude account's terms.</li>
        <li><b>TradingView</b>: only through your own TradingView Desktop app, when you press Draw on TradingView or compare drawings.</li>
      </ul>`,
    terms: () => `
      <h2>Terms</h2>
      <ul class="set-list">
        <li>A personal tool for its owner. It is not financial advice, and nothing in it is a recommendation to buy or sell.</li>
        <li>No promise of results. Every number is history, not a forecast. The research so far found no concept that carries information on its own.</li>
        <li>Trading crypto, with or without leverage, can lose more than you plan. A prop firm's own rules decide your account.</li>
        <li>Provided as it is, without any warranty. You decide every trade.</li>
      </ul>`,
    about: () => `
      <h2>About and credits</h2>
      <p class="set-lead">The Nexus Cockpit: a chart, a journal and a review for one trader's prop evaluation. Made for and with Nabil Mediouni.</p>
      <p class="k" id="setVersion"></p>
      <h3>Credits</h3>
      <ul class="set-list">
        <li>Charts: TradingView Lightweight Charts, Copyright TradingView, Inc., Apache License 2.0. Charting by ${ext("https://www.tradingview.com", "TradingView")}.</li>
        <li>Fonts: Geist and Geist Mono by Vercel and Basement Studio, SIL Open Font License 1.1.</li>
        <li>Icons: ${ext("https://lucide.dev", "Lucide")}, ISC License.</li>
        <li>Market data: Kraken. The trader's indicators: Nexus, and LuxAlgo's Liquidity Swings (CC BY-NC-SA 4.0) as the trader uses them.</li>
        <li>AI: Claude by Anthropic, through Claude Code on this computer.</li>
      </ul>`,
  };

  function render() {
    const part = partNow(), el = $("settingsBody"); if (!el) return;
    el.innerHTML = `<div class="set-wrap"><nav class="set-nav" aria-label="Settings">${PARTS.map(([k, t]) => `<a href="/settings/${k}" data-part="${k}"${k === part ? ' aria-current="page"' : ""}>${esc(t)}</a>`).join("")}</nav><article class="set-body">${BODY[part]()}</article></div>`;
    document.title = `${PARTS.find(([k]) => k === part)[1]} | Nexus Cockpit`;
    if (part === "about") fetch("/api/version", { cache: "no-store" }).then((r) => r.json()).then((v) => { const n = $("setVersion"); if (n) n.textContent = `Running since ${new Date(v.started).toLocaleString("en-GB", { timeZone: "Europe/Berlin" })} Berlin time.`; }).catch(() => {});
    if (part === "data") wire();
  }
  function say(t) { const n = $("setNote"); if (n) n.textContent = t; }
  function wire() {
    const word = $("setDeleteWord"), del = $("setDelete");
    word.addEventListener("input", () => { del.disabled = word.value !== "DELETE"; });
    del.addEventListener("click", async () => {
      if (word.value !== "DELETE") return;
      del.disabled = true;
      try {
        const r = await fetch("/api/data/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "DELETE" }) });
        const b = await r.json();
        if (!r.ok) throw new Error(b.error || "Not deleted");
        word.value = ""; say(`Deleted: ${(b.deleted || []).join(", ") || "there was nothing to delete"}. Reload the page to start empty.`);
      } catch (e) { say("Not deleted: " + e.message); del.disabled = false; }
    });
    $("setClearBrowser").addEventListener("click", () => {
      try { Object.keys(localStorage).filter((k) => k.startsWith("nexus")).forEach((k) => localStorage.removeItem(k)); say("This browser's settings are back to their defaults. Reload the page to see it."); }
      catch (e) { say("This browser does not let the page clear its storage."); }
    });
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest(".set-nav a[data-part]"); if (!a) return;
    e.preventDefault();
    if (location.pathname !== a.getAttribute("href")) history.pushState({ nx: 1 }, "", a.getAttribute("href") + location.search);
    render(); const h = document.querySelector(".set-body h2"); if (h) { h.tabIndex = -1; h.focus(); }
  });
  root.SettingsView = { show: render };
})(window);
