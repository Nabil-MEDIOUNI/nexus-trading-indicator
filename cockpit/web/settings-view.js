// Settings: his simulations, the trader's data (what is kept and where, export everything, delete everything on a typed
// word, clear this browser), privacy, terms, about and credits, and inside a system its own Trading part first. Each part
// at its own address: /settings/simulator (the first at home), /settings/trading (the first inside a system),
// /settings/data, /settings/privacy, /settings/terms, /settings/about. Plain text: what is true of this app, nothing more.
(function (root) {
  // what every simulation shares, and the part of the system he is in (docs/simulator-design.md, decision 57). The
  // system's part is shown only from inside it: its alerts, Pause, the account, the coins it watches, its retired setups
  const HOME_PARTS = [
    ["simulator", "Simulator"],
    ["data", "Your data"],
    ["privacy", "Privacy"],
    ["terms", "Terms"],
    ["about", "About and credits"],
  ];
  const SYS_PARTS = [["trading", "Trading"]];
  const sysNow = () => (window.SystemPath ? SystemPath.inside() : "");
  // the desk without the Simulator (server/desk_mode.py, 21 Dec 2026): no Simulator part while it is hidden
  const homeParts = () => HOME_PARTS.filter(([k]) => !(window.NEXUS_DESK && k === "simulator"));
  const partsNow = () => (sysNow() ? SYS_PARTS.concat(homeParts()) : homeParts());
  // the one switch that shows or hides the Simulator and Search. A change opens the desk again, in its new frame
  const simCard = (on) => `<section class="set-card" aria-labelledby="stSimH">
          <div class="set-card-h"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-sim"/></svg><div><h3 id="stSimH">Simulator</h3><p>Hidden until a full system exists. Your simulations are kept.</p></div></div>
          <label class="set-toggle" for="stSim"><span><b>Show the Simulator and Search</b><span class="k">On, they come back to the rail and the Simulator is home. Off, home is Live.</span></span><input type="checkbox" role="switch" class="set-switch" id="stSim"${on ? " checked" : ""}></label>
          <p class="set-sum" id="stSimNote" role="status" aria-live="polite"></p>
        </section>`;
  function wireSimSwitch() {
    const box = $("stSim"); if (!box) return;
    box.addEventListener("change", async (e) => {
      e.stopPropagation();
      $("stSimNote").textContent = "Saving";
      try {
        const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ simulator: box.checked }) });
        const j = await r.json(); if (!r.ok) throw new Error(j.message || j.error || "Not saved");
        location.assign(box.checked ? "/simulator" : "/settings/trading");
      } catch (err) { box.checked = !box.checked; $("stSimNote").textContent = "Not saved: " + (window.NexusText ? NexusText.plainText(err.message) : err.message); }
    });
  }
  const NAV_IC = { simulator: "i-sim", trading: "i-zap", data: "i-download", privacy: "i-book", terms: "i-note", about: "i-info" }; // the menu with icons
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const partNow = () => { const m = location.pathname.match(/^\/settings\/([a-z]+)\/?$/); return m && partsNow().some(([k]) => k === m[1]) ? m[1] : partsNow()[0][0]; };
  const ext = (href, text) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;

  // the trader's settings, one file on the server (`/api/settings`), read by every page
  let settings = null;
  const COINS = () => (typeof WATCHLIST !== "undefined" ? WATCHLIST : []);
  // the page's empty state, written once (ui-kit.js emptyState draws it)
  const EMPTY = { retired: { icon: "eye-off", title: "No retired setup", text: "A setup retired on its page in Backtest shows here, with a button to detect it again.", action: { label: "Open Backtest", href: "/backtest" } } };
  // the bodyguard's rules (server/live_guard.py): his own, so none is applied until he saves them. While none is saved the
  // card offers the numbers of his plan (rule 6 of his word, 19 and 20 Dec 2026, his widest stop and the size check as the
  // lab plays them), to change before he saves. An empty number is a rule off
  const GUARD_OFFER = { oneAtATime: true, dayStopR: 1, maxDay: 5, maxSide: 3, halfAtPct: -3, hours: { from: "08:00", to: "22:00" }, maxStopPct: 3, sizeFit: true, fitLimits: true };
  const guardOf = (g) => (g ? Object.assign({ fitLimits: true, sizeFit: true }, g) : GUARD_OFFER);
  function guardCard(saved, num, clock) {
    const g = guardOf(saved), val = (v) => (v == null ? "" : v);
    const sw = (id, title, text, on) => `<label class="set-toggle" for="${id}"><span><b>${title}</b><span class="k">${text}</span></span><input type="checkbox" role="switch" class="set-switch" id="${id}"${on ? " checked" : ""}></label>`;
    const ic = (id) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
    return `<form class="set-card set-guard" id="setGuard" novalidate aria-labelledby="gdH">
        <div class="set-card-h">${ic("i-lock")}<div><h3 id="gdH">Your bodyguard rules</h3><p>Live proposes only the trades these rules allow, and says why it leaves one out. Nothing changes until you save. An empty number is no limit.</p></div></div>
        ${sw("gdOne", "One trade at a time", "A new trade only once the one before has closed.", g.oneAtATime)}
        <div class="set-grid set-alert-grid">
          ${num("gdDayStop", "Day stop", "R", val(g.dayStopR), 0.1, 100, 0.1, "Stop for the day when one more loss would pass this")}
          ${num("gdMaxDay", "Trades a day", "", val(g.maxDay), 1, 100, 1, "Counted on the Berlin day of the order")}
          ${num("gdMaxSide", "On one side", "", val(g.maxSide), 1, 100, 1, "Trades a day on one side")}
          ${num("gdHalf", "Halve the risk at", "%", g.halfAtPct == null ? "" : -g.halfAtPct, 0.1, 99, 0.5, "A loss of the account this deep halves the risk")}
          ${num("gdStop", "Widest stop", "%", val(g.maxStopPct), 0.1, 100, 0.1, "A stop further from the entry is no trade")}
        </div>
        ${sw("gdHoursOn", "Trading hours", "Only an order inside these Berlin hours is proposed.", !!g.hours)}
        <div class="set-grid set-alert-grid">
          ${clock("gdFrom", "From", g.hours ? g.hours.from : "08:00", "Berlin time", !g.hours)}
          ${clock("gdTo", "To", g.hours ? g.hours.to : "22:00", "Berlin time, the end not inside", !g.hours)}
        </div>
        ${sw("gdSize", "The size must fit", "No trade when its size needs more leverage than Kraken allows on the market.", g.sizeFit !== false)}
        ${sw("gdFit", "The stop must fit the firm's limits", "No trade when its stop would reach the floor or pass the day's loss line.", g.fitLimits !== false)}
        <p class="set-sum" id="gdNote" role="status" aria-live="polite">${saved ? "Saved. Live proposes only what these rules allow." : "Not saved yet. These are the numbers of your plan. Until you save, Live proposes every trade."}</p>
        <div class="set-guard-acts">
          <button type="submit" class="btn" id="gdSave"${saved ? " hidden" : ""}>${ic("i-check")}<span>Save my rules</span></button>
          <button type="button" class="btn" id="gdOff"${saved ? "" : " hidden"}>${ic("i-x")}<span>Turn my rules off</span></button>
        </div>
      </form>`;
  }
  const BODY = {
    // the trader: "the settings look awful, do better on the layout and the content". Four cards, each with what it changes
    // in one line: the sound, the account (with what its numbers mean in USD), the coins watched (chips), the setups retired.
    // Every change saves by itself: a switch or a chip at once, a number when its field is left.
    trading: () => {
      const s = settings, acc = (s && s.account) || {};
      const watched = (c) => (s && (!s.coins || !s.coins.length || s.coins.includes(c)) ? " checked" : "");
      const ic = (id) => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
      const num = (id, label, unit, v, min, max, step, tip, off) => `<div class="field set-num"><label for="${id}">${label}</label><div class="set-unit"><input id="${id}" data-unit="${unit === "ATR" ? "atr" : "min"}" type="number" inputmode="decimal" min="${min}" max="${max}" step="${step}" value="${esc(v)}" aria-describedby="${id}H"${off ? " disabled" : ""}><span aria-hidden="true">${unit}</span></div><p class="set-help" id="${id}H">${tip}</p></div>`;
      // a Berlin time of the alert hours: the shared menu, every half hour on the 24 hour clock (the browser's own time
      // field would show AM and PM), and a time saved off the half hours kept as one of its choices
      const HALVES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
      const clock = (id, label, v, tip, off) => `<div class="field set-num"><label for="${id}">${label}</label><div class="set-unit"><select id="${id}" aria-describedby="${id}H"${off ? " disabled" : ""}>${[...new Set(HALVES.concat(v))].sort().map((t) => `<option${t === v ? " selected" : ""}>${t}</option>`).join("")}</select></div><p class="set-help" id="${id}H">${tip}</p></div>`;
      // the near warning and the alert hours (autolab/questioner/forming.md): his settings, read by the server and by the
      // node tools (tools/trader-settings.js). A near saved in ATR of the 5m shows its own number and unit,
      // and is saved in that unit
      const near = s ? s.near : null, nearAtr = !!(near && Number.isFinite(near.atr)), nearMin = nearAtr ? near.atr : near && Number.isFinite(near.min) ? near.min : 5, hours = s ? s.alertHours : null;
      const retired = (s && s.retired) || [];
      return `
      <div class="set-headrow"><h2>Trading</h2><span class="set-saved" id="stNote" role="status" aria-live="polite">Changes save by themselves</span></div>
      ${s ? `<form id="setTrading" class="set-form set-cards" novalidate>
        <div class="set-col">
        <section class="set-card" aria-labelledby="stAlertsH">
          <div class="set-card-h">${ic("i-bell")}<div><h3 id="stAlertsH">Alerts</h3><p>Your trades say so in the bell and with a toast. Every other detection stays silent.</p></div></div>
          <label class="set-toggle" for="stSounds"><span><b>Sound</b><span class="k">Only the account's trades speak: one setting up, entered and closed.</span></span><input type="checkbox" role="switch" class="set-switch" id="stSounds"${s.sounds ? " checked" : ""}></label>
          <label class="set-toggle" for="stNear"><span><b>Warn before an entry</b><span class="k">A second alert when the price comes near a plan's limit, so you have time to set the order.</span></span><input type="checkbox" role="switch" class="set-switch" id="stNear"${near ? " checked" : ""}></label>
          <div class="set-grid set-alert-grid">
            ${nearAtr
              ? num("stNearMin", "Warn this early", "ATR", nearMin, 0.1, 10, 0.1, "Times the 5 minute ATR before the price reaches the limit", !near)
              : num("stNearMin", "Warn this early", "min", nearMin, 1, 120, 1, "Minutes of travel before the price reaches the limit", !near)}
          </div>
          <label class="set-toggle" for="stHoursOn"><span><b>Alert hours</b><span class="k">Outside these Berlin hours your phone and this page stay quiet. The bell keeps every alert.</span></span><input type="checkbox" role="switch" class="set-switch" id="stHoursOn"${hours ? " checked" : ""}></label>
          <div class="set-grid set-alert-grid">
            ${clock("stHoursFrom", "From", hours ? hours.from : "08:00", "Berlin time", !hours)}
            ${clock("stHoursTo", "To", hours ? hours.to : "22:00", "Berlin time, the end not inside", !hours)}
          </div>
          <label class="set-toggle" for="stPaused"><span><b>Pause the system</b><span class="k">The detector looks for nothing new until you resume. Open trades still close by themselves.</span></span><input type="checkbox" role="switch" class="set-switch" id="stPaused"${s.paused ? " checked" : ""}></label>
        </section>
        <section class="set-card" aria-labelledby="stClaudeH">
          <div class="set-card-h">${ic("i-zap")}<div><h3 id="stClaudeH">Claude</h3><p>Claude talks a trade through with you and reads your trades. Off, everything else works without it.</p></div></div>
          <label class="set-toggle" for="stClaude"><span><b>Ask Claude</b><span class="k">Off: no talk, and you pick your claims from lists instead of writing your why.</span></span><input type="checkbox" role="switch" class="set-switch" id="stClaude"${s.claude !== false ? " checked" : ""}></label>
        </section>
        ${simCard(!!s.simulator)}
        </div>
        <div class="set-col">
        <section class="set-card" aria-labelledby="stAccH">
          <div class="set-card-h">${ic("i-stats")}<div><h3 id="stAccH">Prop account</h3><p>The firm's numbers. A system's Accounts page plays every trade against them.</p></div></div>
          <div class="set-grid">
            ${num("stSize", "Size", "USD", acc.size, 100, 10000000, 100, "The account's nominal capital")}
            ${num("stRisk", "Risk a trade", "%", s.riskPct, 0.1, 5, 0.1, "1R, the loss when a stop is hit")}
            ${num("stPass", "Target", "%", acc.passPct, 1, 100, 0.5, "The gain that passes the evaluation")}
            ${num("stFloor", "Floor", "%", acc.floorPct, 1, 100, 0.5, "The loss that ends it")}
            ${num("stDayLoss", "Daily loss limit", "%", acc.dayLossPct == null ? 3 : acc.dayLossPct, 0.1, 100, 0.5, "A day that loses this much ends it. The firm's day starts at 01:30 Berlin, 02:30 in summer")}
            ${num("stCount", "Accounts at once", "", acc.count || 1, 1, 20, 1, "Each new trade goes to one free account, never to two")}
            <div class="field set-num set-wide"><label for="stStart">Evaluation started</label><div class="set-unit"><input id="stStart" type="date" value="${esc(acc.startAt ? new Date(acc.startAt).toISOString().slice(0, 10) : "")}" aria-describedby="stStartH"></div><p class="set-help" id="stStartH">Your account on Live counts from this day</p></div>
          </div>
          <p class="set-sum" id="stSum"></p>
        </section>
        <section class="set-card" aria-labelledby="stRetH">
          <div class="set-card-h">${ic("i-eye-off")}<div><h3 id="stRetH">Retired setups</h3><p>No new trades and no alerts. Their trades so far stay in Forward and Backtest.</p></div></div>
          ${retired.length ? `<ul class="set-retired">${retired.map((r) => `<li><span>${esc(r)}</span><button type="button" class="btn sm" data-unretire="${esc(r)}">Detect again</button></li>`).join("")}</ul>` : emptyState(EMPTY.retired)}
        </section>
        </div>
        <section class="set-card set-full" aria-labelledby="stCoinsH">
          <div class="set-card-h">${ic("i-chart")}<div><h3 id="stCoinsH">Coins watched</h3><p>Live, the alerts and the Chart's list show these coins. <span id="stCoinsN"></span></p></div><button type="button" class="btn sm" id="stAll">All</button></div>
          <div class="set-chips" id="stCoins">${COINS().map((c) => `<label class="set-chip"><input type="checkbox" name="coin" value="${esc(c)}"${watched(c)}><span>${esc(c)}</span></label>`).join("")}</div>
        </section>
        <button type="submit" id="stSave" hidden>Save</button>
      </form>
      ${guardCard(s.guard, num, clock)}
      <div class="set-cards set-cards-2 set-fresh">
        <section class="set-card set-action-card set-full danger" id="setFreshCard">
          <div class="set-card-h"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-replay"/></svg><div><h3>Start fresh</h3><p>The forward test, every review, the bin and your accounts go for good. A new account starts now. The setups, families and backtest stay. A copy is kept in backups first.</p></div></div>
          <label class="set-confirm-l" for="setFreshWord">Type START FRESH to confirm</label>
          <div class="set-confirm"><input id="setFreshWord" autocomplete="off" spellcheck="false" placeholder="START FRESH"><button type="button" class="btn danger" id="setFresh" disabled>Start fresh</button></div>
          <p class="set-note" id="setFreshNote" role="status" aria-live="polite"></p>
        </section>
      </div>` : '<div aria-busy="true">' + '<span class="skel-bar" style="width:60%;height:14px;margin:12px 0"></span>'.repeat(5) + '</div>'}`;
    },
    // Your data in three cards (export, clear this browser, delete everything), each one line; where each thing is kept
    // folds under them
    data: () => `
      <div class="set-headrow"><h2>Your data</h2></div>
      <p class="set-lead">Everything stays on this computer: no account, no server on the internet, no tracking.</p>
      <section class="set-card set-backup-card" aria-labelledby="setBackupH">
        <div class="set-card-h"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-copy"/></svg><div><h3 id="setBackupH">Backups</h3><p id="setBackupLead">The desk saves the history, the market map, your data and your setups in one set, every file checked. A new computer starts from it in minutes.</p></div><button type="button" class="btn sm" id="setBackupNow" hidden><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-download"/></svg><span>Make a backup now</span></button></div>
        <div class="set-backup-groups" id="setBackupFacts" aria-busy="true"></div>
        <div class="set-copy-edit" id="setCopyEdit" hidden>
          <label class="set-confirm-l" for="setCopyTo">The folder for the extra copy</label>
          <div class="set-confirm"><input id="setCopyTo" autocomplete="off" spellcheck="false" placeholder="G:\\My Drive\\Nexus backups" aria-describedby="setCopyToH"><button type="button" class="btn" id="setCopySave" disabled><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-check"/></svg><span>Use this folder</span></button><button type="button" class="btn" id="setCopyCancel">Cancel</button></div>
          <p class="set-help" id="setCopyToH">Your Google Drive folder, an outside drive or a shared folder. The backup above stays where it is: each new one is also copied here and checked file by file.</p>
        </div>
        <p class="set-copy-note" id="setCopyNote" role="status" aria-live="polite" hidden></p>
      </section>
      <div class="set-cards set-cards-2">
        <section class="set-card set-action-card">
          <div class="set-card-h"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-download"/></svg><div><h3>Export everything</h3><p><span class="sim-only">One file with your simulations and their days, and every system's trades, reviews and talks.</span><span class="desk-only">One file with your trades, reviews and talks.</span></p></div></div>
          <a class="btn" href="/api/data/export" download="nexus-cockpit-data.json">Export</a>
        </section>
        <section class="set-card set-action-card">
          <div class="set-card-h"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-eraser"/></svg><div><h3>Clear this browser</h3><p>The chart view and panel sizes go back to their defaults. Your trades stay.</p></div></div>
          <button type="button" class="btn" id="setClearBrowser">Clear this browser</button>
        </section>
        <section class="set-card set-action-card set-full danger">
          <div class="set-card-h"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-trash"/></svg><div><h3>Delete everything</h3><p>Every system's trades and reviews, and the backups, for good. The market data stays<span class="sim-only">, and so do your simulations: archive one from the Simulator part of Settings</span>.</p></div></div>
          <label class="set-confirm-l" for="setDeleteWord">Type DELETE to confirm</label>
          <div class="set-confirm"><input id="setDeleteWord" autocomplete="off" spellcheck="false" placeholder="DELETE"><button type="button" class="btn danger" id="setDelete" disabled>Delete</button></div>
        </section>
      </div>
      <p class="set-note" id="setNote" role="status" aria-live="polite"></p>
      <details class="set-where"><summary>Where each thing is kept</summary>
      <table class="set-table">
        <thead><tr><th scope="col">What</th><th scope="col">Where</th></tr></thead>
        <tbody>
          <tr><td>Your simulations, a log of events each</td><td><code>cockpit/data/simulator</code></td></tr>
          <tr><td>Reviews and talks</td><td><code>cockpit/data/reviews</code></td></tr>
          <tr><td>The Cockpit's copies of them</td><td><code>cockpit/data/backups</code></td></tr>
          <tr><td>Kraken's candles and the market map</td><td><code>cockpit/data/candles.sqlite</code>, the 1m history <code>nexus-cockpit/kraken-history.sqlite</code> and everything built from it in <code>nexus-trading-indicator</code>, both in your local app data</td></tr>
          <tr><td>Your chart view and panel sizes</td><td>This browser's storage</td></tr>
        </tbody>
      </table></details>`,
    // the Simulator: his simulations, what he answered when each started, and a new one
    simulator: () => `
      <h2>Simulator</h2>
      <p class="set-lead">Your simulations and what you told each one when it started.</p>
      <div class="set-cards set-sim-show">${simCard(true)}</div>
      <div id="setSim" aria-busy="true"><p class="k">Reading your simulations.</p></div>`,
    privacy: () => `
      <h2>Privacy</h2>
      <p class="set-lead">The Cockpit is a tool you run on your own computer. It collects nothing about you for anyone.</p>
      <section class="set-card set-prose">
      <ul class="set-list">
        <li>No account, no sign in, no analytics, no ads, no cookies. The browser keeps only your settings (see Your data).</li>
        <li>Nothing is sold or shared. There is no server of the Cockpit on the internet.</li>
      </ul>
      <h3>The outside services it talks to, and what they get</h3>
      <ul class="set-list">
        <li><b>Kraken</b> (${ext("https://www.kraken.com", "kraken.com")}): the prices and candles of the coins you open, from its public API and price socket, and its public archive of past trades. Kraken gets which coin and timeframe were asked, as for anyone. No account, no key.</li>
        <li><b>Claude</b> (Anthropic): only when you press a Claude button. The Cockpit runs the Claude Code program on this computer with that trade's review and a picture of the chart. It reaches Anthropic under your own Claude account's terms.</li>
        <li><b>TradingView</b>: only through your own TradingView Desktop app, when a tool compares the chart with it.</li>
      </ul></section>`,
    terms: () => `
      <h2>Terms</h2>
      <section class="set-card set-prose">
      <ul class="set-list">
        <li>A personal tool for its owner. It is not financial advice, and nothing in it is a recommendation to buy or sell.</li>
        <li>No promise of results. Every number is history, not a forecast.</li>
        <li>Trading crypto, with or without leverage, can lose more than you plan. A prop firm's own rules decide your account.</li>
        <li>Provided as it is, without any warranty. You decide every trade.</li>
      </ul></section>`,
    about: () => `
      <h2>About and credits</h2>
      <p class="set-lead">The Nexus Cockpit: a chart, the trades and their reviews for one trader's prop evaluation. Made for and with Nabil Mediouni.</p>
      <section class="set-card set-prose">
      <p class="k" id="setVersion"></p>
      <h3>Credits</h3>
      <ul class="set-list">
        <li>Charts: TradingView Lightweight Charts, Copyright TradingView, Inc., Apache License 2.0. Charting by ${ext("https://www.tradingview.com", "TradingView")}.</li>
        <li>Fonts: Geist and Geist Mono by Vercel and Basement Studio, SIL Open Font License 1.1.</li>
        <li>Icons: ${ext("https://lucide.dev", "Lucide")}, ISC License.</li>
        <li>Market data: Kraken. The trader's indicators: Nexus, and LuxAlgo's Liquidity Swings (CC BY-NC-SA 4.0) as the trader uses them.</li>
        <li>AI: Claude by Anthropic, through Claude Code on this computer.</li>
      </ul></section>`,
  };

  function render() {
    const el = $("settingsBody"); if (!el) return;
    // an address of a part that is not here (a system's part at home, a part of nothing): Settings' first part
    const asked = (location.pathname.match(/^\/settings\/([^/]+)\/?$/) || [])[1];
    if (asked && !partsNow().some(([k]) => k === asked)) history.replaceState(history.state, "", "/settings" + location.search);
    const part = partNow(), sys = sysNow();
    const link = ([k, t]) => `<a href="/settings/${k}" data-part="${k}"${k === part ? ' aria-current="page"' : ""}><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#${NAV_IC[k]}"/></svg>${t}</a>`;
    const sysName = sys ? (window.SystemPath && SystemPath.name(sys)) || "This system" : "";
    const navHtml = sys ? `<h2 class="rs-shelf">${esc(sysName)}</h2>${SYS_PARTS.map(link).join("")}<h2 class="rs-shelf">Everywhere</h2>${homeParts().map(link).join("")}` : homeParts().map(link).join("");
    if (sys && !(window.SystemPath && SystemPath.name(sys)) && window.SystemPath) SystemPath.ready().then(() => { if (SystemPath.name(sys) && el.isConnected && !$("settingsTab").hidden) render(); });
    el.innerHTML = `<div class="set-wrap"><nav class="set-nav" aria-label="Settings">${navHtml}</nav><article class="set-body">${BODY[part]()}</article></div>`;
    setTitle(partsNow().find(([k]) => k === part)[1], "Settings");
    const nav = el.querySelector(".set-nav"); scrollFade(nav, nav.querySelector('[aria-current="page"]')); // a phone: one row that scrolls sideways
    if (part === "about") fetch("/api/version", { cache: "no-store" }).then((r) => r.json()).then((v) => { const n = $("setVersion"); if (n) n.textContent = `Running since ${new Date(v.started).toLocaleString("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })} Berlin time.`; }).catch(() => {});
    if (part === "data") wire();
    if (part === "trading") { wireTrading(); wireFresh(); wireGuard(); }
    if (part === "simulator") { wireSim(); wireSimSwitch(); }
  }
  const STYLE_NAME = { scalp: "Scalping", day: "Day trading", swing: "Swing trading" };
  const SESSION_NAME = { asia: "Asia", london: "London", after_london: "After London", ny_am: "NY AM", ny_midday: "NY midday", ny_pm: "NY PM", after_ny_pm: "After NY PM" };
  // where a simulation stands, in the first page's words (simulator-view.js)
  const stands = (x) => (x.status === "before" ? "From an earlier build" : x.status === "graduated" ? "A system" : x.open ? `Day ${x.open.n} is open${x.open.placed ? ", its position placed" : ""}` : "Learning how you trade");
  // the archived and the deleted ones, under the cards: each taken back with one click (nothing he made is ever lost)
  async function addBackTo(box, r) {
    const [del] = await Promise.all([SimulatorApi.deleted()]);
    if (!box.isConnected) return;
    const archived = (r.data.courses || []).filter((x) => x.status === "archived"), deleted = del.ok ? del.data.courses : [];
    const back = (title, xs, what, label) => (xs.length ? `<section class="set-card sim-set-back" aria-labelledby="setSimBack-${what}"><h3 id="setSimBack-${what}">${title}</h3><ul class="sim-back-list">${xs.map((x) => `<li><span class="sim-back-name"><b>${esc(x.name)}</b><span class="k">${esc(STYLE_NAME[x.style] || "")}, ${x.days || 0} ${x.days === 1 ? "day" : "days"}</span></span><button type="button" class="btn ghost sm" data-sim-back="${what}" data-id="${esc(x.id)}">${label}</button></li>`).join("")}</ul></section>` : "");
    // inside the grid that spaces the cards, a whole row each: never a card beside the grid with no gap of its own
    const grid = box.querySelector(".sim-set") || box;
    grid.insertAdjacentHTML("beforeend", back("Retired", archived, "unarchive", "Bring back") + back("Deleted simulations", deleted, "restore", "Restore"));
    box.querySelectorAll("[data-sim-back]").forEach((b) => b.addEventListener("click", async () => {
      const r2 = await SimulatorApi.life(b.dataset.id, b.dataset.simBack, {}, SimulatorApi.newKey());
      if (!r2.ok) { if (window.toast) toast(r2.problem.detail || r2.problem.title, true); return; }
      if (window.toast) toast(b.dataset.simBack === "restore" ? "Restored." : "Taken out of the archive.");
      wireSim();
    }));
  }
  async function wireSim() {
    const box = $("setSim"); if (!box || !window.SimulatorApi) return;
    const r = await SimulatorApi.list();
    if (!box.isConnected) return;
    box.removeAttribute("aria-busy");
    if (!r.ok) { box.innerHTML = `<p class="load-fail" role="alert">Your simulations could not be read. ${esc((r.problem && r.problem.detail) || "")}</p>`; return; }
    const list = (r.data.courses || []).filter((x) => x.status !== "archived");
    const addBack = () => addBackTo(box, r);
    if (!list.length) { box.innerHTML = emptyState({ icon: "sim", title: "No simulation yet", text: "A new simulation asks for its name, its style, its windows and what is on the chart. Then your first day opens.", action: { label: "New simulation", href: "/simulator/new" } }); await addBack(); return; }
    const full = await Promise.all(list.map((x) => SimulatorApi.get(x.id)));
    if (!box.isConnected) return;
    // one card for each simulation, spaced as every card of Settings is (the trader, 2026-11-22: two cards touched)
    box.innerHTML = `<div class="sim-set">${list.map((cur, i) => {
      const c = full[i].ok ? full[i].data.config : null, rows = [["Style", c ? STYLE_NAME[c.goal.style] || c.goal.style : ""], ["Windows", c ? c.windows.checkpoints.map((k) => SESSION_NAME[k] || k).join(", ") : ""], ["Days", String(cur.days || 0)], ["The system is", stands(cur)]];
      return `<section class="set-card" aria-labelledby="setSim-${esc(cur.id)}"><div class="sim-set-h"><h3 id="setSim-${esc(cur.id)}">${esc(cur.name)}</h3>${`<span class="sim-acts"><button type="button" class="btn ghost" data-sim-rename="${esc(cur.id)}" data-name="${esc(cur.name)}">Rename</button><button type="button" class="btn ghost" data-archive="${esc(cur.id)}" data-version="${esc(cur.version)}">Archive</button></span>`}</div><table class="set-table"><caption class="sr">${esc(cur.name)}</caption><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table></section>`;
    }).join("")}<section class="set-card set-action-card"><div class="set-card-h"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-plus"/></svg><div><h3>New simulation</h3><p>Your simulations stay as they are. A new one has its own name, style, windows and chart.</p></div></div><a class="btn" href="/simulator/new">New simulation</a></section></div>`;
    await addBack();
    box.querySelectorAll("[data-sim-rename]").forEach((b) => b.addEventListener("click", async () => {
      const name = window.SimulatorView && SimulatorView.askName ? await SimulatorView.askName(b.dataset.name) : null;
      if (name == null) return;
      const r2 = await SimulatorApi.life(b.dataset.simRename, "rename", { name }, SimulatorApi.newKey());
      if (!r2.ok) { if (window.toast) toast(r2.problem.detail || r2.problem.title, true); return; }
      wireSim();
    }));
    box.querySelectorAll("[data-archive]").forEach((b) => b.addEventListener("click", async () => {
      if (window.NexusConfirm && !(await NexusConfirm("Archive this simulation?", "It leaves your list and is kept as it was. If it is a system, its rules stop running live. Its name is free again.", "Archive", "Keep it"))) return;
      const r2 = await SimulatorApi.archive(b.dataset.archive, Number(b.dataset.version), SimulatorApi.newKey());
      if (!r2.ok && SimulatorApi.kind(r2.problem) !== "course-archived") { if (window.toast) toast(r2.problem.detail || r2.problem.title, true); return; }
      // the system he is in, archived: home again at once, its part of Settings goes
      if (window.SystemPath) { SystemPath.forget(b.dataset.archive); SystemPath.refresh(); }
      wireSim();
    }));
  }
  async function wireTrading() {
    if (!settings) {
      // settings that could not be read are never shown as the defaults (the page saves by itself: the defaults would
      // replace the real ones, Pause and the retired setups with them); it says so and offers to try again
      let s = null, why = "";
      try { const r = await fetch("/api/settings", { cache: "no-store" }); const j = await r.json().catch(() => ({})); if (!r.ok || !j.settings) throw new Error(j.error || "The server did not answer."); s = j.settings; } catch (e) { why = e.message; }
      if (!s) {
        const form = $("setTrading"); if (!form || partNow() !== "trading") return;
        form.innerHTML = `<p class="load-fail" role="alert">Your settings could not be read: ${esc(why)} Nothing is shown, so nothing is saved over them.</p><p><button type="button" class="btn" id="stRetry">Try again</button></p>`;
        $("stRetry").addEventListener("click", () => wireTrading());
        return;
      }
      settings = s;
      if (partNow() === "trading") render(); return;
    }
    const form = $("setTrading"); if (!form) return;
    const usd = (x) => Math.round(x).toLocaleString("en-US");
    const sum = () => { const z = +$("stSize").value, r = +$("stRisk").value, p = +$("stPass").value, f = +$("stFloor").value, d = +$("stDayLoss").value; $("stSum").textContent = z > 0 ? `1R is ${usd((z * r) / 100)} USD. The evaluation passes at ${usd(z * (1 + p / 100))} USD. It ends at ${usd(z * (1 - f / 100))} USD, or on a day that loses ${usd((z * d) / 100)} USD.` : ""; };
    const count = () => { const n = form.querySelectorAll('input[name="coin"]:checked').length; $("stCoinsN").textContent = `${n} of ${COINS().length}.`; };
    sum(); count();
    let seq = 0;
    const touched = { near: false, hours: false };
    // a switch off greys its fields: they keep their value for the day it is turned on again
    const greys = () => { $("stNearMin").disabled = !$("stNear").checked; $("stHoursFrom").disabled = $("stHoursTo").disabled = !$("stHoursOn").checked; };
    async function save() {
      const my = ++seq;
      const body = {
        sounds: $("stSounds").checked, paused: $("stPaused").checked, claude: $("stClaude").checked, riskPct: +$("stRisk").value,
        account: { size: +$("stSize").value, passPct: +$("stPass").value, floorPct: +$("stFloor").value, dayLossPct: +$("stDayLoss").value, count: +$("stCount").value, ...($("stStart").value ? { startAt: $("stStart").value } : {}) }, // the firm's numbers and the account's first day
        coins: [...form.querySelectorAll('input[name="coin"]:checked')].map((i) => i.value),
      };
      // the near warning and the alert hours go only once touched: a near in ATR of the 5m from the file stays as it is
      if (touched.near) {
        const m = +$("stNearMin").value, atr = $("stNearMin").dataset.unit === "atr";
        if ($("stNear").checked && !(atr ? m >= 0.1 && m <= 10 : m >= 1 && m <= 120)) { $("stNote").textContent = atr ? "Warn this early: from 0.1 to 10 ATR." : "Warn this early: from 1 to 120 minutes."; return; }
        body.near = $("stNear").checked ? (atr ? { atr: m } : { min: m }) : null;
      }
      if (touched.hours) {
        const a = $("stHoursFrom").value, z = $("stHoursTo").value;
        if ($("stHoursOn").checked && (!a || !z || a === z)) { $("stNote").textContent = "Alert hours: two different Berlin times."; return; }
        body.alertHours = $("stHoursOn").checked ? { from: a, to: z } : null;
      }
      if (!body.coins.length) { $("stNote").textContent = "Pick one coin at least."; return; }
      if (body.coins.length === COINS().length) body.coins = []; // all of them: saved as every coin, new coins included
      $("stNote").textContent = "Saving";
      try {
        const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const j = await r.json(); if (!r.ok) throw new Error(j.message || j.error || "Not saved");
        if (my !== seq) return;
        settings = j.settings; $("stNote").textContent = "Saved.";
        document.dispatchEvent(new CustomEvent("nexus-settings", { detail: { settings } }));
      } catch (err) { if (my === seq) $("stNote").textContent = "Not saved: " + (window.NexusText ? NexusText.plainText(err.message) : err.message); }
    }
    form.addEventListener("submit", (e) => { e.preventDefault(); save(); });
    wireSimSwitch(); // its own save, never with the trading form's
    form.addEventListener("change", (e) => {
      if (e.target.id === "stSim") return;
      if (e.target.name === "coin") count();
      if (e.target.id === "stNear" || e.target.id === "stNearMin") touched.near = true;
      if (/^stHours/.test(e.target.id)) touched.hours = true;
      greys(); save();
    }); // a switch or a chip at once, a number when its field is left
    form.addEventListener("input", (e) => { if (e.target.type === "number") sum(); });
    form.addEventListener("click", async (e) => {
      if (e.target.closest("#stAll")) { form.querySelectorAll('input[name="coin"]').forEach((i) => { i.checked = true; }); count(); save(); return; }
      const u = e.target.closest("[data-unretire]"); if (!u) return;
      const next = (settings.retired || []).filter((x) => x !== u.dataset.unretire);
      try { const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ retired: next }) }), j = await r.json(); if (!r.ok) throw new Error(j.message || "Not saved"); settings = j.settings; document.dispatchEvent(new CustomEvent("nexus-settings", { detail: { settings } })); render(); } catch (err) { $("stNote").textContent = "Not saved: " + err.message; }
    });
  }
  // the bodyguard's card saves only on its button (the rest of the page saves by itself): nothing reaches his settings until
  // he says so
  function wireGuard() {
    const f = $("setGuard"); if (!f || f.dataset.wired) return; f.dataset.wired = "1";
    const note = $("gdNote"), save = $("gdSave"), off = $("gdOff");
    const tell = (t) => { note.textContent = window.NexusText ? NexusText.plainText(t) : t; };
    const greys = () => { $("gdFrom").disabled = $("gdTo").disabled = !$("gdHoursOn").checked; };
    const numOf = (id) => { const v = $(id).value.trim(); return v === "" ? null : Number(v); };
    const body = () => {
      const half = numOf("gdHalf");
      return Object.assign({}, settings && settings.guard && settings.guard.earned ? { earned: settings.guard.earned } : {}, {
        oneAtATime: $("gdOne").checked, dayStopR: numOf("gdDayStop"), maxDay: numOf("gdMaxDay"), maxSide: numOf("gdMaxSide"),
        halfAtPct: half == null ? null : -half, maxStopPct: numOf("gdStop"),
        hours: $("gdHoursOn").checked ? { from: $("gdFrom").value, to: $("gdTo").value } : null,
        sizeFit: $("gdSize").checked, fitLimits: $("gdFit").checked,
      });
    };
    async function send(guard) {
      tell("Saving");
      try {
        const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ guard }) });
        const j = await r.json(); if (!r.ok) throw new Error(j.message || j.error || "Not saved");
        settings = j.settings;
        document.dispatchEvent(new CustomEvent("nexus-settings", { detail: { settings } }));
        render();
        const n = $("gdNote"); if (n) n.textContent = guard ? "Saved. Live proposes only what these rules allow." : "Your rules are off. Live proposes every trade. The numbers of your plan are offered again.";
      } catch (err) { tell("Not saved: " + err.message); }
    }
    f.addEventListener("input", () => { save.hidden = false; tell("Changed. Save to use these rules."); });
    f.addEventListener("change", () => { greys(); save.hidden = false; tell("Changed. Save to use these rules."); });
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const g = body();
      if (g.hours && g.hours.from === g.hours.to) { tell("Trading hours: two different Berlin times."); return; }
      for (const k of ["dayStopR", "maxDay", "maxSide", "halfAtPct", "maxStopPct"]) if (g[k] != null && !Number.isFinite(g[k])) { tell("A number is not a number. Fix it or leave it empty."); return; }
      send(g);
    });
    off.addEventListener("click", () => send(null));
  }
  function say(t) { const n = $("setNote"); if (n) n.textContent = t; }
  // the Backups card: the Backup row of the status (one fact, read from the server), and the folder of the copy
  // the Backups card: its facts one a line (GET /api/status/backup), the extra copy's folder chosen, changed or stopped on
  // that line (2026-12-09, the trader: one long sentence and an open field were not a design)
  async function wireBackup() {
    const facts = $("setBackupFacts"), edit = $("setCopyEdit"), input = $("setCopyTo"), use = $("setCopySave"), note = $("setCopyNote"); if (!facts) return;
    const plain = (t) => (window.NexusText ? NexusText.plainText(t) : t);
    const tell = (t, bad) => { note.hidden = !t; note.textContent = t ? plain(t) : ""; note.dataset.bad = bad ? "1" : ""; };
    let copyTo = null;
    // The card in two groups (2026-12-11, the trader: "the button is for the main backup or both?"): On this computer, then
    // the Extra copy. Make a backup now sits in the card's head because it does both: a backup here, then its copy. At the
    // click it turns busy and says which of the two steps runs, until the copy is checked. While busy the card reads its
    // facts every 2 seconds, else every 15
    const now = $("setBackupNow"), lead = $("setBackupLead");
    let asked = 0, phase = null; // phase: "make", "copy" or null
    const btn = (id, ic, words) => `<button type="button" class="btn sm" id="${id}"><svg class="ic sm" aria-hidden="true" focusable="false"><use href="#i-${ic}"/></svg><span>${words}</span></button>`;
    function setNow(show, busyWords) {
      now.hidden = !show;
      now.disabled = !!busyWords; now.classList.toggle("busy", !!busyWords);
      if (busyWords) now.setAttribute("aria-busy", "true"); else now.removeAttribute("aria-busy");
      now.querySelector("use").setAttribute("href", busyWords ? "#i-loader" : "#i-download");
      now.querySelector("span").textContent = busyWords || "Make a backup now";
    }
    const row = (name, dd, level, acts, key) => `<div class="set-fact" data-key="${key}" data-level="${level || "current"}"><dt>${esc(name)}</dt><dd>${dd}</dd>${acts ? `<div class="set-fact-acts">${acts}</div>` : ""}</div>`;
    const code = (t) => `<code class="set-fact-path">${esc(t)}</code>`;
    function paint(got) {
      copyTo = got.copyTo || null;
      if (!got.makes) { setNow(false); facts.innerHTML = `<dl class="set-facts">${row("Saved sets", esc(plain(got.text || "")), "", "", "none")}</dl>`; facts.removeAttribute("aria-busy"); return; }
      const by = Object.fromEntries((got.rows || []).map((r) => [r.key, r]));
      const making = !!(by.last && by.last.level === "working");
      const copying = !!(by.copy && by.copy.level === "working" && /copying/i.test(by.copy.text));
      const copyDue = !!(copyTo && by.copy && /copied there next/.test(by.copy.text));
      if (making || copying) asked = 0; // the keeper took it: the steps it says lead from here
      // busy from the click until the copy is checked: a made backup with its copy still due is the gap between the two steps
      phase = making ? "make" : copying ? "copy" : (asked || phase) && copyDue ? "copy" : asked && Date.now() - asked < 60000 ? "make" : null;
      if (!phase) asked = 0;
      const steps = copyTo ? 2 : 1;
      setNow(phase || got.canMake, phase === "make" ? (steps === 2 ? "Making the backup (1 of 2)" : "Making the backup") : phase === "copy" ? "Copying it (2 of 2)" : "");
      lead.textContent = copyTo
        ? "Each week a backup is made here, then copied to your extra folder."
        : "Each week a backup is made here.";
      const copyState = by.copy ? by.copy.text.startsWith(copyTo || "\u0000") ? by.copy.text.slice(copyTo.length).replace(/^[.:]\s*/, "") : by.copy.text : "";
      const here = [
        by.last && row("Last backup", esc(plain(by.last.text)), by.last.level, "", "last"),
        by.next && row("Next backup", esc(plain(by.next.text)), by.next.level, "", "next"),
        by.where && row("Folder", code(by.where.text), "", "", "where"),
      ].filter(Boolean).join("");
      const acts = edit.hidden ? (copyTo ? btn("setCopyChange", "pencil", "Change") + btn("setCopyStop", "x", "Stop") : btn("setCopyChoose", "plus", "Choose a folder")) : "";
      const extra = copyTo
        ? row("Folder", code(copyTo), "", acts, "copy") + row("Last copy", esc(plain(phase === "make" ? "Waits for the new backup." : copyState.charAt(0).toUpperCase() + copyState.slice(1))), phase ? "working" : by.copy.level, "", "copystate")
        : row("Folder", esc(plain(copyState)), "", acts, "copy");
      facts.innerHTML = `<h4 class="set-facts-h">On this computer</h4><dl class="set-facts">${here}</dl><h4 class="set-facts-h">Extra copy</h4><dl class="set-facts">${extra}</dl>`;
      facts.removeAttribute("aria-busy");
      schedule(phase ? 2000 : 15000);
    }
    let timer = 0;
    function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => { if (!facts.isConnected) return; if (edit.hidden) read(); else schedule(ms); }, ms); }
    async function read() {
      try { const r = await fetch("/api/status/backup", { cache: "no-store" }); paint(await r.json()); }
      catch (e) { facts.innerHTML = `<div class="set-fact"><dt>Saved sets</dt><dd>The server did not answer.</dd></div>`; }
    }
    function open(on) {
      edit.hidden = !on; input.value = ""; use.disabled = true;
      if (on) { tell(""); input.focus(); }
      read();
    }
    async function choose(folder) {
      const r = await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ backupCopyTo: folder }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || j.error || `The server answered ${r.status}.`);
      return j.settings.backupCopyTo;
    }
    now.addEventListener("click", async () => {
      asked = Date.now(); phase = "make"; tell("");
      setNow(true, copyTo ? "Making the backup (1 of 2)" : "Making the backup"); // busy at once, before the server answers
      try {
        const r = await fetch("/api/status/backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.message || j.error || `The server answered ${r.status}.`);
      } catch (err) { asked = 0; phase = null; tell(`No backup was started: ${err.message}`, true); }
      read();
    });
    facts.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.id === "setCopyChoose" || b.id === "setCopyChange") open(true);
      if (b.id === "setCopyStop") {
        const was = copyTo; b.disabled = true;
        try { await choose(null); tell(`No extra copy from now on. What is already in ${was} stays there.`); }
        catch (err) { tell(`The extra copy goes on: ${err.message}`, true); }
        read();
      }
    });
    input.addEventListener("input", () => { use.disabled = !input.value.trim(); tell(""); });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); use.click(); } if (e.key === "Escape") { e.preventDefault(); open(false); } });
    $("setCopyCancel").addEventListener("click", () => { tell(""); open(false); });
    use.addEventListener("click", async () => {
      const folder = input.value.trim(); if (!folder) return;
      use.disabled = true;
      try { await choose(folder); tell(""); open(false); }
      catch (err) { tell(`This folder cannot be used: ${err.message.replace(/^Backup copy: /, "")}`, true); use.disabled = false; }
    });
    read();
  }
  function wire() {
    wireBackup();
    const word = $("setDeleteWord"), del = $("setDelete");
    word.addEventListener("input", () => { del.disabled = word.value !== "DELETE"; });
    del.addEventListener("click", async () => {
      if (word.value !== "DELETE") return;
      del.disabled = true;
      try {
        const r = await fetch("/api/data/delete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "DELETE" }) });
        const b = await r.json();
        if (!r.ok) throw new Error(b.error || "Not deleted");
        word.value = ""; say(`Deleted: ${(b.deleted || []).join(", ") || "there was nothing to delete"}.${b.kept && b.kept.length ? ` Not deleted, another program holds them: ${b.kept.join(", ")}. Close it and delete again.` : " Reload the page to start empty."}`);
      } catch (e) { say("Not deleted: " + e.message); del.disabled = false; }
    });
    $("setClearBrowser").addEventListener("click", () => {
      try { Object.keys(localStorage).filter((k) => k.startsWith("nexus")).forEach((k) => localStorage.removeItem(k)); say("This browser's settings are back to their defaults. Reload the page to see it."); }
      catch (e) { say("This browser does not let the page clear its storage."); }
    });
  }
  // Start fresh, in a system's part of Settings: its forward test, reviews and accounts go, a copy is kept first
  function wireFresh() {
    const fw = $("setFreshWord"), fb = $("setFresh"); if (!fw || !fb || fb.dataset.wired) return;
    fb.dataset.wired = "1";
    const say = (t) => { const n = $("setFreshNote"); if (n) n.textContent = plainText(t); };
    fw.addEventListener("input", () => { fb.disabled = fw.value.trim().toUpperCase() !== "START FRESH"; });
    fb.addEventListener("click", async () => {
      if (fw.value.trim().toUpperCase() !== "START FRESH") return;
      fb.disabled = true;
      try {
        const r = await fetch("/api/data/fresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "START FRESH" }) });
        const b = await r.json();
        if (!r.ok) throw new Error(b.message || b.error || "Not done");
        fw.value = ""; say(`Started fresh: ${b.forward} forward rows and ${b.reviews} reviews removed, a new account from now. The copy is in ${b.backup}.`);
        settings = null;
        document.dispatchEvent(new CustomEvent("nexus-fresh", { detail: b }));
      } catch (e) { say("Not done: " + e.message); fb.disabled = false; }
    });
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest(".set-nav a[data-part]"); if (!a) return;
    e.preventDefault();
    if (location.pathname !== a.getAttribute("href")) history.pushState({ nx: 1 }, "", a.getAttribute("href") + location.search);
    render(); const h = document.querySelector(".set-body h2"); if (h) { h.tabIndex = -1; h.focus(); }
  });
  root.SettingsView = { show: render };
  // home or a system while Settings is on screen (a tool keeps the system it was opened from): its parts look again
  document.addEventListener("nexus-context", () => { const t = $("settingsTab"); if (t && !t.hidden) render(); });
})(window);
