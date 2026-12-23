// The Trials page (/trials and /trials/<id>): the playground of the Blind Trial skill (.claude/skills/blind-trial). Each
// trial is one idea of his, judged on days it never saw, step by step by tools/trial.js. The page reads what the runner
// wrote (server/trials_api.py): his words and the card read back, the bar with its hash and time, the eight steps as one
// row, the examples (each opens on the Chart cut at its moment, where he answers yes or no: trial-chart.js), the numbers
// beside the random entries, the trades in date order (never by result, the Check's only once the Check ran), the
// accounts drawn as the Accounts page draws a book, and the proof that his rules held. Read only, but for his answers.
(function (root) {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", year: "numeric" });
  const dt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const Rs = (x) => (x == null ? "" : `${x > 0 ? "+" : ""}${(+x).toFixed(2)}R`);
  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const tone = (x) => (x > 0 ? "up" : x < 0 ? "down" : "");
  const ic = (id) => `<svg class="ic sm" aria-hidden="true" focusable="false"><use href="#${id}"/></svg>`;
  const NIL = '<span class="nil" aria-label="none">-</span>';
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
  const MIN = 60000;
  // the page's empty states, each written once (ui-kit.js emptyState draws them)
  const EMPTY = {
    none: { icon: "scale", title: "No trial yet", text: "Watch random days. A pattern you know, marked and put in words, becomes a trial here." },
    missing: { icon: "scale", title: "There is no trial of that name", text: "It may have another name. All trials are listed on the Trials page.", action: { href: "/trials", label: "All trials" } },
    failed: { icon: "alert", title: "The trial could not be read", text: "The server did not answer. Reload the page to try again." },
    bar: { icon: "lock", title: "The bar is not frozen yet", text: "It is written before any result, then never moved." },
    examples: { icon: "chart", title: "No examples yet", text: "The examples are dealt once the bar is frozen." },
    noExamples: { icon: "chart", title: "No example was found", text: "The Study weeks hold no window of this card." },
    count: { icon: "stats", title: "Not counted yet", text: "The count runs once you have answered every example." },
    study: { icon: "stats", title: "No Study backtest yet", text: "The Study backtest runs once the count reached the bar." },
    check: { icon: "stats", title: "The Check weeks are not run yet", text: "They run once, after the Study passed." },
    exam: { icon: "lock", title: "The exam year is closed", text: "It opens once, on your word, after the accounts passed." },
    noTrades: { icon: "list", title: "No trade in this part", text: "The card found no trade that ended in these weeks." },
    accounts: { icon: "wallet", title: "No accounts yet", text: "The accounts are played once the Check weeks have passed." },
  };
  const STEP = { card: "The card", bar: "The bar", examples: "Examples", count: "The count", study: "Study", check: "Check", accounts: "Accounts", exam: "The exam" };
  const STATE = { passed: ["Passed", "pos"], failed: ["Failed", "neg"], "too rare": ["Too rare", ""], waiting: ["Waiting for you", ""], "not run": ["Not run", ""] };
  const KIND = { clear: "Clear case", near: "Near miss", hard: "Hard case" };
  const RULE = { oneAtATime: (v) => (v ? "One trade at a time" : null), dayStopR: (v) => `Day stop at -${v}R`, maxDay: (v) => `${v} trades a day`, maxSide: (v) => `${v} a side`, hours: (v) => `Entries ${v.from} to ${v.to} Berlin`, halfAtPct: (v) => `Risk halved from ${v} percent`, maxStopPct: (v) => `Widest stop ${v} percent` };
  let shown = false, id = null, data = null, list = null, failed = false, part = "study";

  const pill = (state) => { const [w, c] = STATE[state] || [state, ""]; return `<span class="pill sm ${c}">${esc(w)}</span>`; };
  const idOf = () => { const m = /^\/trials\/([a-z0-9-]{1,48})\/?$/.exec(location.pathname); return m ? m[1] : null; };
  // an example opens on the Chart cut at its moment: three hours before it to play forward, never a minute after
  const exampleHref = (e) => `/chart/${e.coin}/5m?at=${iso(e.t - 3 * 3600000)}&from=${iso(e.t - 12 * 3600000)}&cut=${iso(e.t - MIN)}&trial=${encodeURIComponent(id)}&n=${e.n}`;
  // a trade opens on the Chart at its end, its entry, stop and target drawn
  const tradeHref = (p, k, t) => `/chart/${t.coin}/5m?at=${iso((t.at || t.filled || t.formed) + 2 * 3600000)}&trial=${encodeURIComponent(id)}&trade=${p}:${k}`;

  function tile(label, value, sub, cls) { return `<div class="rp-tile"><p class="rp-k">${esc(label)}</p><p class="rp-v ${cls || ""}">${value}</p>${sub ? `<p class="rp-sub">${esc(sub)}</p>` : ""}</div>`; }
  function card(title, note, body, attrs = "") { return `<section class="rp-card"${attrs}><div class="rp-card-h"><h3>${esc(title)}</h3>${note ? `<p class="k">${esc(note)}</p>` : ""}</div>${body}</section>`; }

  function paintList(el) {
    // the day playground (day-playground.js): random days to watch, where an idea starts
    // with no trial yet the button is the empty state's, the one next step of the page
    const play = { id: "trPlay", href: "/play", icon: "play", label: "Watch a random day" }, none = !!list && !list.length && !failed;
    const head = pageHead("Trials", esc("Each idea judged on days it never saw, against random entries, then as Kraken accounts under your rules."),
      none ? "" : `<a class="btn" id="${play.id}" href="${play.href}">${ic("i-play")}${play.label}</a>`);
    if (failed) { el.innerHTML = head + emptyState(EMPTY.failed); return; }
    if (!list) { el.innerHTML = head + `<div class="tr-wait" aria-busy="true"><span class="skel-bar" style="width:240px"></span></div>`; return; }
    if (none) { el.innerHTML = head + emptyState({ ...EMPTY.none, action: play }); return; }
    const rows = list.map((t) => `<tr class="tr-row" data-href="/trials/${esc(t.id)}" tabindex="0"><td><span class="tr-name"><b>${esc(t.name || t.id)}</b><span class="k">${esc(t.said)}</span></span></td><td class="num" data-l="Version">${t.version}</td><td data-l="Step">${esc(STEP[t.step] || t.step)}</td><td data-l="State">${pill(t.state)}</td><td class="mono hide-narrow" data-l="Started">${t.createdAt ? esc(day.format(new Date(t.createdAt))) : NIL}</td></tr>`).join("");
    el.innerHTML = head + card("Every trial", "Newest first. Open one to see its steps.", `<div class="tbl-wrap"><table class="rp-table tr-table"><thead><tr><th scope="col">Idea</th><th scope="col" class="num">Version</th><th scope="col">Last step</th><th scope="col">State</th><th scope="col" class="hide-narrow">Started</th></tr></thead><tbody>${rows}</tbody></table></div>`);
  }

  function road(steps) {
    return `<ol class="tr-road" aria-label="The eight steps">${steps.map((s, i) => `<li class="tr-step" data-step="${s.step}" data-state="${esc(s.state)}"><span class="tr-step-n">${i + 1}</span><span class="tr-step-b"><span class="tr-step-name">${esc(STEP[s.step])}</span>${pill(s.state)}</span></li>`).join("")}</ol>`;
  }
  function reasons(f) { return f && f.reasons && f.reasons.length ? `<ul class="tr-reasons">${f.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : ""; }
  function numbers(name, f, note) {
    if (!f) return "";
    if (f.windows != null && f.trades == null) {
      const young = Object.values(f.young || {}).map((y) => `<li>${esc(y.note)}</li>`).join("");
      return card(name, note, `<div class="rp-tiles">${tile("Windows", String(f.windows), `${f.marketDays} market days`)}</div>${reasons(f)}${young ? `<ul class="tr-reasons">${young}</ul>` : ""}`, ` data-part="${name}"`);
    }
    const r = f.random, a = f.apart || {};
    const tiles = [
      tile("Trades", String(f.trades), `on ${many(f.days, "day", "days")}, won ${f.won}`),
      tile("R a trade", Rs(f.R), f.winRate != null ? `won ${Math.round(100 * f.winRate)} percent` : "", tone(f.R)),
      r ? tile("Random entries", Rs(r.R), `beaten in ${r.beat} of ${r.sets} sets`) : "",
      r ? tile("Better than chance", Rs(r.diff), `t ${r.tDays} by whole days`, tone(r.diff)) : "",
      f.range ? tile(`Its ${f.range.of} in 100 range`, `${Rs(f.range.low)} to ${Rs(f.range.high)}`, "of R a trade, by days") : "",
      f.deflatedSharpe ? tile("Deflated Sharpe", String(f.deflatedSharpe.value), `for ${f.deflatedSharpe.tries} ${f.deflatedSharpe.tries === 1 ? "try" : "tries"}, printed, it decides nothing`) : "",
    ].join("");
    const apart = `<p class="k tr-apart">${esc(`Counted apart: ${a.thin || 0} with missing minutes, ${a.open || 0} still open at the end (valued ${a.openValuedR || 0}R at their last close), ${a.purged || 0} purged at a part's edge, ${a.under1R || 0} with a target under 1R.`)}</p>`;
    const young = Object.values(f.young || {}).map((y) => `<li>${esc(y.note)}</li>`).join("");
    return card(name, note, `<div class="rp-tiles">${tiles}</div>${apart}${reasons(f)}${young ? `<ul class="tr-reasons">${young}</ul>` : ""}`, ` data-part="${name}"`);
  }
  function examples(d) {
    const ex = d.examples || [];
    const st = d.steps.find((s) => s.step === "examples");
    if (st.state === "not run") return "";
    if (!ex.length) return card("Does the code see what you see?", "", emptyState(EMPTY.noExamples), ' id="trExamples"');
    const rows = ex.map((e) => {
      const a = e.answer ? `<span class="pill sm ${e.answer === "yes" ? "pos" : "neg"}">${e.answer === "yes" ? "Yes" : "No"}</span>` : `<span class="pill sm">Not answered</span>`;
      return `<li class="tr-ex" data-n="${e.n}"><span class="tr-ex-n">${e.n}</span><span class="tr-ex-b"><span class="tr-ex-kind">${esc(KIND[e.kind] || e.kind)}${e.failed != null ? `<span class="k">, it fails ${esc(e.failed)}</span>` : ""}</span>${e.why ? `<span class="k tr-ex-why">${esc(e.why)}</span>` : ""}</span>${a}<a class="btn sm" href="${esc(exampleHref(e))}">${ic("i-chart")}${e.answer ? "Look again" : "Open and answer"}</a></li>`;
    }).join("");
    return card("Does the code see what you see?", "Each example opens on the chart, cut at its moment. Say yes or no, with your why.", `<ol class="tr-exs">${rows}</ol>`, ' id="trExamples"');
  }
  function trades(d) {
    const T = d.trades || {}, has = { study: !!d.study, check: "check" in T };
    if (!has.check && part === "check") part = "study";
    const seg = `<div class="review-seg" role="group" aria-label="Which weeks">${["study", "check"].filter((p) => p === "study" || has.check).map((p) => `<button type="button" class="${p === part ? "on" : ""}" aria-pressed="${p === part}" data-part-pick="${p}">${p === "study" ? "Study weeks" : "Check weeks"}</button>`).join("")}</div>`;
    const rows = (T[part] || []);
    if (!has.study) return "";
    if (!rows.length) return card("The trades", "In date order, never by result.", seg + emptyState(EMPTY.noTrades), ' id="trTrades"');
    const body = rows.map((t, k) => `<tr class="tr-trade" data-href="${esc(tradeHref(part, k, t))}" tabindex="0"><td><b>${esc(t.coin)}</b></td><td><span class="side ${t.side === "long" ? "buy" : "sell"}">${ic(t.side === "long" ? "i-arr-up" : "i-arr-down")}${t.side === "long" ? "Long" : "Short"}</span></td><td class="mono" data-l="Entered">${t.filled ? esc(dt.format(new Date(t.filled))) : NIL}</td><td class="hide-narrow" data-l="Ended">${esc(t.exit === "target" ? "Target" : t.exit === "stop" ? "Stop" : t.exit === "open" ? "Still open" : "Not filled")}${t.thin ? ' <span class="pill sm">Missing minutes</span>' : ""}</td><td class="num ${tone(t.R)}">${t.R != null ? Rs(t.R) : t.valuedR != null ? `${Rs(t.valuedR)} so far` : NIL}</td></tr>`).join("");
    return card("The trades", `In date order, never by result. ${many(rows.length, "trade", "trades")}. Open one to see it on the chart.`, `${seg}<div class="tbl-wrap tr-trades-wrap"><table class="rp-table tr-trades"><thead><tr><th scope="col">Market</th><th scope="col">Side</th><th scope="col">Entered</th><th scope="col" class="hide-narrow">Ended</th><th scope="col" class="num">Result</th></tr></thead><tbody>${body}</tbody></table></div>`, ' id="trTrades"');
  }
  function accounts(d) {
    const a = d.accounts;
    if (!a) return "";
    const m = a.shuffled || {}, r = a.real || {}, p = m.daysToPass;
    const tiles = [
      tile("Passed", String(m.passed), `over ${m.runs} orders`, "up"),
      tile("Failed", String(m.failed), `${m.unfinished || 0} still running at the end`, m.failed ? "down" : ""),
      tile("Payouts", String(m.payouts), "funded accounts that reached the target"),
      tile("Days to pass", p ? `${p.p10} to ${p.p90}` : "none passed", p ? `the 10th to the 90th, middle ${p.p50}` : ""),
      tile("Worst drawdown", `${m.worstPct}%`, "the lowest balance of any account"),
    ].join("");
    const first = (r.accounts || [])[0];
    const chart = first ? `<div class="ac-chart" id="trAcChart"></div><p class="k">${esc(`In the real order: ${r.passed} passed, ${r.failed} failed, ${r.unfinished || 0} still running at the end, ${r.payouts} payouts. The first account's path is drawn.`)}</p>` : "";
    return card("The accounts", "The Check trades as Kraken accounts under your rules, in their own order and in shuffled orders.", `<div class="rp-tiles">${tiles}</div>${chart}${reasons(a)}`, ' id="trAccounts"');
  }
  function proof(d) {
    const a = d.accounts;
    if (!a || !a.proof) return "";
    const pr = a.proof, f = pr.refused || {};
    const rows = [["Day stops hit", pr.dayStops], ["Refused outside your hours", f.hours || 0], ["Refused while a trade was open", f.open || 0], ["Refused past your trades a day", f.maxDay || 0], ["Refused past your trades a side", f.maxSide || 0], ["Refused by your day stop", f.dayStop || 0]];
    const facts = `<dl class="dash-kv tr-proof">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
    const drawn = (pr.drawn || []).map((t, k) => `<li><a href="${esc(`/chart/${t.coin}/5m?at=${iso((t.at || t.orderAt) + 2 * 3600000)}&trial=${encodeURIComponent(id)}&trade=drawn:${k}`)}"><b>${esc(t.coin)}</b> ${t.side === 1 ? "long" : "short"}, ${esc(dt.format(new Date(t.orderAt)))}</a></li>`).join("");
    return card("Your rules held", "Counted from the trades played in their real order. Five trades drawn by a seed, never by result.", facts + (drawn ? `<ul class="tr-drawn">${drawn}</ul>` : ""), ' id="trProof"');
  }
  function paintTrial(el) {
    const back = `<a class="btn sm tr-back" href="/trials">${ic("i-back")}All trials</a>`;
    if (failed) { el.innerHTML = back + emptyState(EMPTY.failed); return; }
    if (data === "missing") { el.innerHTML = `<h2 class="sr">Trial not found</h2>${emptyState(EMPTY.missing)}`; return; } // its button leads back
    if (!data) { el.innerHTML = back + `<div class="tr-wait" aria-busy="true"><span class="skel-bar" style="width:240px"></span></div>`; return; }
    const d = data, c = d.card || {}, b = d.bar, t = d.trial || {};
    const head = `<div class="rp-head tr-head">${back}<h2>${esc(c.name || d.id)}</h2><span class="k">${esc(`Version ${t.version}, ${t.tries} ${t.tries === 1 ? "try" : "tries"} counted${t.parent ? `, after ${t.parent}: ${t.why}` : ""}.`)}</span></div>`;
    const cardBody = `<dl class="tr-card"><div><dt>In your words</dt><dd class="tr-said">${esc(c.said)}</dd></div><div><dt>Why it should work</dt><dd>${esc(c.why)}</dd></div><div><dt>Read back</dt><dd>${esc(d.readBack)}</dd></div><div><dt>Markets</dt><dd>${esc((c.markets || []).join(", "))}</dd></div></dl>`;
    const rules = b ? Object.entries(b.rules || {}).map(([k, v]) => (RULE[k] ? RULE[k](v) : null)).filter(Boolean).join(", ") : "";
    const barBody = b
      ? `<dl class="tr-card"><div><dt>Frozen</dt><dd>${esc(dt.format(new Date(b.frozenAt)))}</dd></div><div><dt>Its hash</dt><dd class="mono tr-hash">${esc(b.hash)}</dd></div><div><dt>Enough</dt><dd>${esc(`${b.enough.trades} trades on ${b.enough.days} days of the Study weeks`)}</dd></div><div><dt>Better than chance</dt><dd>${esc(`beats random entries in ${b.chance.beatIn} of ${b.chance.sets} sets, t of ${b.chance.tDays} by whole days`)}</dd></div><div><dt>No lucky stretch</dt><dd>${esc(`no month above ${Math.round(100 * b.luck.monthShareMax)} percent of the profit, most years positive`)}</dd></div><div><dt>Unseen days</dt><dd>${esc(`R a trade above 0, its ${b.unseen.range} in 100 range clear of 0, at least ${Math.round(100 * b.unseen.studyShare)} percent of the Study`)}</dd></div><div><dt>Your rules</dt><dd>${esc(`${rules || "none"}. From ${b.rulesFrom === "settings" ? "your settings" : "the bar"}. Risk ${b.account.riskPct} percent a trade.`)}</dd></div></dl>`
      : "";
    // one empty state on the page: the next step, while the trial goes on (a failed or too rare step ends it)
    const ended = d.steps.some((s) => s.state === "failed" || s.state === "too rare");
    const next = ended ? null : d.steps.find((s) => s.state === "not run");
    const nextBox = next && EMPTY[next.step] ? `<section class="rp-card tr-next" id="trNext" data-step="${next.step}">${emptyState(EMPTY[next.step])}</section>` : "";
    el.innerHTML = head + road(d.steps)
      + `<div class="tr-grid${b ? "" : " tr-grid-one"}">${card("The card", "", cardBody, ' id="trCard"')}${b ? card("The bar", "", barBody, ' id="trBar"') : ""}</div>`
      + examples(d)
      + numbers("The count", d.count, "The windows of the Study weeks on your markets.")
      + numbers("Study", d.study, "The scout on the Study weeks, beside random entries of the same market, window and side.")
      + numbers("Check", d.check, "The same frozen card on the Check weeks, run once.")
      + trades(d) + accounts(d) + proof(d)
      + numbers("The exam", d.exam, "The exam year, opened once on your word.")
      + nextBox;
    const first = d.accounts && d.accounts.real && d.accounts.real.accounts && d.accounts.real.accounts[0];
    if (first && window.NexusAccountChart) {
      const pts = first.trades.filter((x) => Number.isFinite(x.pnlPct) && x.exitAt).map((x) => [x.exitAt, x.pnlPct]);
      NexusAccountChart.draw($("trAcChart"), { start: first.start, now: first.end || (pts.length ? pts[pts.length - 1][0] : first.start), points: pts, floorPct: b && b.account ? b.account.floorPct : -6, targetPct: b && b.account ? b.account.targetPct : 10, height: 180, endLabel: first.end ? "end" : "last trade" });
    }
  }
  function paint() {
    const el = $("trialsBody"); if (!el || !shown) return;
    if (id) paintTrial(el); else paintList(el);
    el.setAttribute("aria-busy", String(id ? !data && !failed : !list && !failed));
  }
  async function load() {
    const want = id;
    try {
      const r = await fetch(want ? `/api/trials/${encodeURIComponent(want)}` : "/api/trials", { cache: "no-store" });
      if (want !== id) return;
      if (r.status === 404 && want) { data = "missing"; failed = false; }
      else if (!r.ok) throw new Error(String(r.status));
      else if (want) { data = await r.json(); failed = false; }
      else { list = (await r.json()).trials; failed = false; }
    } catch (e) { if (want === id) failed = true; }
    paint();
    if (typeof paintTitle === "function") paintTitle(); // the trial's name in the browser's title (main.js)
  }
  document.addEventListener("click", (e) => {
    if (!shown) return;
    const row = e.target.closest && e.target.closest("#trialsBody tr[data-href]");
    if (row) { history.pushState({ nx: 1 }, "", row.dataset.href); dispatchEvent(new PopStateEvent("popstate", { state: { nx: 1 } })); return; }
    const b = e.target.closest && e.target.closest("#trialsBody [data-part-pick]");
    if (b) { part = b.dataset.partPick; paint(); const n = document.querySelector(`#trialsBody [data-part-pick="${part}"]`); if (n) n.focus(); }
  });
  document.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#trialsBody tr[data-href]")) { e.preventDefault(); e.target.click(); } });
  function show() {
    const now = idOf();
    if (!shown || now !== id) { id = now; data = null; failed = false; if (!now) list = null; }
    shown = true; paint(); load();
  }
  function hide() { shown = false; }
  root.TrialsView = { show, hide, get id() { return id; }, get titlePart() { return id && data && data !== "missing" ? (data.card && data.card.name) || id : id || ""; } };
})(window);
