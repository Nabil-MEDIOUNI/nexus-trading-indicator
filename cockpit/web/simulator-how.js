// How you trade, on a simulation's page (docs/simulator-design.md, How you trade, How a setup and a family are made). Four
// cards under the simulation's head: his lines with what each rests on, his setups and families, the trades that fit no
// setup, and what is on his chart and was never one of his reasons. Claude proposes, he answers: every answer of the
// server is the whole view (server/simulator_how.py view), so each click repaints from it and nothing is merged here.
// Every label is from the design's list, The words (e2e/simulator-words.spec.js).
(function (root) {
  const esc = (s) => String(window.NexusText ? NexusText.plainText(s) : s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const API = () => root.SimulatorApi;
  // his own words as a field's value: escaped only, never changed, so a correction saves what he wrote
  const val = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const SIDE = { long: "Buy", short: "Sell", both: "Buy and Sell" };
  const PARTS = ["context", "point of interest", "entry", "stop", "target", "invalidation"];
  const SHOWN = ["context", "point of interest", "stop"]; // what a proposal's trades are laid side by side by
  const OPEN = { side: "the side", window: "the window", timeframe: "the timeframe" };
  const BERLIN = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const day = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : ""; };

  let sim = null, v = null, el = null, token = 0, reading = false, alert = "", fixing = null, writing = false;
  let mode = "summary", daysHtml = "", acct = null; // acct: the account on history, on its page // which page: the simulation's own (its summary), its lines ("how"), or one setup's ({ setup })
  let asking = null, pending = "", poll = null; // the condition he says is not what he means, what Claude is working on, the count's re-read
  const drafts = {}; // his unsent words, through the repaints
  const PART_NAMES = { context: "context", "point of interest": "point of interest", entry: "entry", stop: "stop", target: "target" };
  const listWords = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  // a condition, said back by the system: its words or the gap, the way to keep it and to say what is wrong, the earlier ones
  function condHtml(kind, id, k) {
    const at = `${kind}:${id}`;
    if (!k) return can() ? `<div class="review-btns"><button type="button" class="btn" data-how="${at}:condition">Turn it into a condition</button></div>` : "";
    const head = k.gap
      ? `<p class="sim-cond"><b>What the system cannot check yet</b> ${esc(k.gap)}</p>`
      : `<p class="sim-cond">${esc(k.words)} <span class="pill">${k.status === "kept" ? "Kept" : "Proposed"}</span></p>`;
    let btns = "";
    if (can() && asking === at) {
      btns = `<form class="sim-correct" data-cond="${at}"><label>What is wrong with it?<input name="words" maxlength="300" required autocomplete="off" value="${val(drafts[at] || "")}"></label><div class="review-btns"><button type="submit" class="btn primary">Send</button><button type="button" class="btn" data-asking="">Cancel</button></div></form>`;
    } else if (can()) {
      btns = `<div class="review-btns">${k.status === "proposed" && !k.gap ? `<button type="button" class="btn" data-how="${at}:condition/keep">Keep it</button>` : ""}<button type="button" class="btn" data-asking="${at}">Not what I mean</button></div>`;
    }
    const earlier = (k.earlier || []).length ? `<details class="sd-earlier"><summary><b>Earlier ones</b></summary><ul>${k.earlier.map((y) => `<li>${esc(y.gap || y.words)} <span class="k">until ${esc(day(y.until))}</span></li>`).join("")}</ul></details>` : "";
    return `<div class="sim-cond-box">${head}${btns}${earlier}</div>`;
  }
  // a named setup's check: what its lines give, its open value, your bar, its count, its locks
  function checkHtml(s) {
    const k = s.check;
    if (!k) return "";
    const kept = k.lines.filter((l) => l.status === "kept" && !l.gap).length, sid = esc(s.id), out = [];
    out.push(`<p class="k">${plural(k.lines.length, "line", "lines")}, ${kept} with a kept condition${k.gaps ? `, ${k.gaps} the system cannot check yet` : ""}${k.missing.length ? `. It has no kept ${listWords(k.missing.map((m) => PART_NAMES[m] || m))} yet` : ""}.</p>`);
    if (s.family && can()) out.push(`<form class="sim-naming" data-fill="${sid}"><label>Its open value<input name="value" maxlength="20" required autocomplete="off" value="${val(k.fill || "")}"></label><div class="review-btns"><button type="submit" class="btn">Save</button></div></form>`);
    const barForm = can() ? `<form class="sim-bar" data-bar="${sid}"><label>Fewest a year<input name="low" type="number" min="0" step="any" required value="${k.bar ? k.bar.low : ""}"></label><label>Most a year<input name="high" type="number" min="0" step="any" required value="${k.bar ? k.bar.high : ""}"></label><div class="review-btns"><button type="submit" class="btn">Save</button></div></form>` : "";
    if (!k.bar) out.push(`<p class="k">Your bar comes before its count: how often a year a market it should appear.</p>${barForm}`);
    else {
      const was = k.bars_earlier.length ? `<ul class="sd-notes">${k.bars_earlier.map((b) => `<li>${b.low} to ${b.high} <span class="k">until ${esc(day(b.at))}</span></li>`).join("")}</ul>` : "";
      out.push(`<details class="sim-more"><summary><b>Your bar</b></summary><p>${k.bar.low} to ${k.bar.high} times a year a market, written ${esc(day(k.bar.at))}.</p>${was}${barForm}</details>`);
    }
    const running = k.job && k.job.state === "running";
    if (running) out.push(`<p class="k" role="status">Counting, market ${k.job.done} of ${k.job.of}.</p>`);
    if (k.job && k.job.state === "failed") out.push(`<p class="sim-err" role="alert">${esc(k.job.detail)}</p>`);
    if (k.count) out.push(`<p>Would have appeared ${k.count.rate} times a year a market, on ${plural(k.count.markets, "market", "markets")} <span class="pill">${k.count.exploring ? "Exploring" : `Version ${k.count.version}`}</span></p><p class="k">${plural(k.tries, "try", "tries")}, counted ${esc(day(k.count.at))}.</p>`);
    const btns = [];
    if (can() && k.bar && k.ready && !running) btns.push(`<button type="button" class="btn" data-how="setups:${sid}:count">Count it</button>`);
    if (can() && k.ready && s.settled && !k.locked_now) btns.push(`<button type="button" class="btn" data-how="setups:${sid}:lock">Lock</button>`);
    if (btns.length) out.push(`<div class="review-btns">${btns.join("")}</div>`);
    if (k.locks.length) out.push(k.locks.map((x) => `<details class="sim-more"><summary><b>Version ${x.version}</b></summary><p class="k">Locked ${esc(day(x.at))}.</p><p>${esc(x.words)}</p></details>`).join(""));
    return `<h5 class="sd-sub">Its check</h5><div class="sim-check">${out.join("")}</div>${agreementHtml(s)}`;
  }
  // a locked setup checked against his days: the sealed numbers by version, each with its range, the run again apart
  const range = (r) => (r ? `, ${r[0]} to ${r[1]} percent` : "");
  function rowsOf(m) {
    const rows = [
      m.trades.of ? `Trades you took: ${m.trades.found} of ${m.trades.of} found${range(m.trades.range)}.` : "Trades you took: none yet.",
      m.passes.of ? `Days you passed: ${m.passes.alone} of ${m.passes.of} left alone${range(m.passes.range)}.` : "Days you passed: none yet.",
      m.forming.of ? `The forming: ${m.forming.same} of ${m.forming.of} ended as yours did, called off or not${range(m.forming.range)}.` : "The forming: no trade of yours it found yet.",
    ];
    const more = [];
    if (m.beyond_chance != null) more.push(`Beyond chance, by day: ${m.beyond_chance}`);
    if (m.apart) more.push(`${plural(m.apart, "call", "calls")} while your position was open, counted apart`);
    if (m.extra) more.push(`${plural(m.extra, "trade", "trades")} it found that you did not take`);
    if (m.gaps.n) more.push(`your gaps: ${m.gaps.median} minutes in the middle, ${m.gaps.most} at most`);
    return `<ul class="sd-notes">${rows.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p class="k">${esc(plural(m.days, "day", "days"))}${more.length ? `. ${esc(more.join(". "))}` : ""}.</p>`;
  }
  function agreementHtml(s) {
    const a = s.agreement;
    if (!a) return "";
    const sid = esc(s.id), out = [];
    const barForm = can() ? `<form class="sim-bar" data-abar="${sid}"><label>Of your trades it finds<input name="trades" type="number" min="0" max="100" step="any" required value="${a.bar ? a.bar.trades : ""}"></label><label>Of your passes it leaves alone<input name="passes" type="number" min="0" max="100" step="any" required value="${a.bar ? a.bar.passes : ""}"></label><label>The gap allowed<input name="gap" type="number" min="1" max="720" step="1" required value="${a.bar ? a.bar.gap : 30}"></label><div class="review-btns"><button type="submit" class="btn">Save</button></div></form>` : "";
    if (!a.bar) {
      out.push(`<p class="k">Your bar comes before its first number: the share of your trades it should find and of your passes it should leave alone, in percent, and how far apart in minutes your order and its call may be.</p>${barForm}`);
    } else {
      const was = a.bars_earlier.length ? `<ul class="sd-notes">${a.bars_earlier.map((b) => `<li>${b.trades} and ${b.passes} percent, within ${b.gap} minutes <span class="k">until ${esc(day(b.at))}</span></li>`).join("")}</ul>` : "";
      out.push(`<details class="sim-more"><summary><b>Your bar</b></summary><p>${a.bar.trades} percent of your trades found, ${a.bar.passes} percent of your passes left alone, within ${a.bar.gap} minutes, written ${esc(day(a.bar.at))}.</p>${was}${barForm}</details>`);
      const versions = Object.keys(a.sealed || {}).map(Number).sort((x, y) => y - x);
      if (!versions.length) out.push(`<p class="k">No sealed day yet. Each new day you trade from now on is sealed first.</p>`);
      for (const ver of versions) {
        const body = `<p class="k">Sealed before you saw each day.</p>${rowsOf(a.sealed[ver])}`;
        out.push(ver === a.latest ? `<div class="sim-h"><b>Version ${ver}</b><span class="pill">Sealed</span></div>${body}` : `<details class="sim-more"><summary><b>Version ${ver}</b></summary>${body}</details>`);
      }
      if (a.rerun) out.push(`<div class="sim-h"><b>Run again</b><span class="pill">Version ${a.rerun.version}</span></div><p class="k">The conditions of now on days it already learned from, never mixed with the sealed numbers. ${esc(day(a.rerun.at))}.</p>${rowsOf(a.rerun)}`);
      const running = a.job && a.job.state === "running";
      if (running) out.push(`<p class="k" role="status">Running again on your days.</p>`);
      if (a.job && a.job.state === "failed") out.push(`<p class="sim-err" role="alert">${esc(a.job.detail)}</p>`);
      if (can() && !running) out.push(`<div class="review-btns"><button type="button" class="btn" data-how="setups:${sid}:rerun">Run again</button></div>`);
    }
    return `<h5 class="sd-sub">Checked against your days</h5><div class="sim-check">${out.join("")}</div>${backtestHtml(s)}`;
  }
  // a locked setup on history: its bar first, the run, the report by year, market and window, against chance, his days apart
  const WIN = { Asia: "Asia", London: "London", Out1: "After London", NYAM: "NY AM", Out2: "NY midday", NYPM: "NY PM", Out3: "After NY PM" }; // the page's names
  const cell = (m, k, fmt) => (m.too_few ? "Too few" : esc(fmt(m[k])));
  const pct = (x) => (x == null ? "" : `${x}%`);
  const rng = (r) => (r ? ` (${r[0]} to ${r[1]})` : "");
  function tableOf(head, rows) {
    return `<div class="tbl-wrap" tabindex="0" role="region" aria-label="${esc(head)}"><table class="rp-table sim-bt"><thead><tr><th scope="col">${esc(head)}</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Win rate</th><th scope="col" class="num">Average R</th><th scope="col" class="num">A year</th><th scope="col" class="num">Losses in a row</th></tr></thead><tbody>`
      + rows.map(([name, m]) => `<tr><th scope="row">${esc(name)}</th><td class="num">${m.n}</td><td class="num">${cell(m, "win_rate", pct)}</td><td class="num">${m.too_few ? "Too few" : esc(`${m.avg_r}${rng(m.avg_range)}`)}</td><td class="num">${cell(m, "a_year", (x) => x)}</td><td class="num">${cell(m, "losses_in_a_row", (x) => x)}</td></tr>`).join("")
      + `</tbody></table></div>`;
  }
  function backtestHtml(s) {
    const b = s.backtest;
    if (!b) return "";
    const sid = esc(s.id), out = [];
    const barForm = can() ? `<form class="sim-bar" data-bbar="${sid}"><label>Average R at least<input name="avg_r" type="number" min="-10" max="10" step="any" required value="${b.bar ? b.bar.avg_r : ""}"></label><label>Win rate at least<input name="win_rate" type="number" min="0" max="100" step="any" required value="${b.bar ? b.bar.win_rate : ""}"></label><div class="review-btns"><button type="submit" class="btn">Save</button></div></form>` : "";
    if (!b.bar) {
      out.push(`<p class="k">Your bar comes before it runs: the average R and the win rate it must show on history.</p>${barForm}`);
      return `<h5 class="sd-sub">Backtest</h5><div class="sim-check">${out.join("")}</div>`;
    }
    const r = b.run, running = r && r.state === "running";
    // a new bar is for a new run: once a run is there it shows the bar it ran under, and the form waits for the next run
    const next = !r || r.out_of_date || r.state === "failed";
    out.push(`<details class="sim-more"><summary><b>Your bar</b></summary><p>An average of ${b.bar.avg_r}R and a win rate of ${b.bar.win_rate} percent, written ${esc(day(b.bar.at))}.</p>${next ? barForm : ""}</details>`);
    if (r) {
      out.push(`<div class="sim-h"><b>Version ${r.version}</b>${r.out_of_date ? '<span class="pill">Out of date</span>' : ""}</div><p class="k">Every day of its markets before ${esc(r.exam_from)}, the exam's months kept back.${r.bar ? ` Run under your bar of ${r.bar.avg_r}R and ${r.bar.win_rate} percent.` : ""}${r.out_of_date ? ` The setup is at version ${b.latest} now.` : ""}</p>`);
      if (running) out.push(`<p class="k" role="status">Market ${r.done} of ${r.of}.</p>`);
      if (r.state === "stopped") out.push(`<p class="k">Stopped at market ${r.done} of ${r.of}.</p>`);
      if (r.state === "failed") out.push(`<p class="sim-err" role="alert">${esc(r.detail || "It failed.")}</p>`);
      const rep = r.report;
      if (rep) {
        const w = rep.whole;
        out.push(w.too_few ? `<p>${plural(w.n, "trade", "trades")} on ${plural(rep.markets, "market", "markets")}: too few for a number.</p>`
          : `<p>${plural(w.n, "trade", "trades")} on ${plural(rep.markets, "market", "markets")}: a win rate of ${w.win_rate} percent${rng(w.win_range)}, ${w.avg_r}R a trade${rng(w.avg_range)}, ${w.a_year} a year, at most ${w.losses_in_a_row} losses in a row.</p>`);
        if (rep.chance && rep.chance.share != null) out.push(`<p class="k">Against chance: random entries of the same side, markets, years and windows did as well in ${rep.chance.share} percent of ${rep.chance.sets} sets.</p>`);
        const h = rep.his_days;
        out.push(`<p class="k">Your own days in it: ${h.too_few ? `${plural(h.n, "trade", "trades")}, too few for a number` : `${h.n} trades, ${h.win_rate} percent won, ${h.avg_r}R a trade`}.</p>`);
        if (rep.lost.length) out.push(`<p class="sim-err">Lost to an error: ${esc(rep.lost.map((x) => x.market).join(", "))}.</p>`);
        // PLAN.md Chapter 2: thin windows and young markets are shown and left out of the numbers. A swing simulation is
        // warned when purging dropped more than 1 window in 5
        if (rep.thin) out.push(`<p class="k">${plural(rep.thin, "thin window", "thin windows")} left out of the numbers: under 95 percent of their minutes traded, or an exchange silence inside.</p>`);
        if (rep.young && rep.young.length) out.push(`<p class="k">Left out of the numbers, under 12 months of history before the Exam: ${esc(rep.young.join(", "))}.</p>`);
        const pg = rep.purged;
        if (pg && pg.share > 0.2 && sim && (sim.config || {}).goal && sim.config.goal.style === "swing") out.push(`<p class="sim-err" role="status">${Math.round(pg.share * 100)} percent of its windows were dropped: their hold would have crossed into a week of another part. Its numbers rest on fewer trades than it found.</p>`);
        out.push(tableOf("Year", Object.entries(rep.by_year)), tableOf("Window", Object.entries(rep.by_window).map(([k, m]) => [WIN[k] || k, m])), tableOf("Market", Object.entries(rep.by_market)));
        if (rep.newest.length) {
          out.push(`<details class="sim-more"><summary><b>Newest trades</b></summary><p class="k">The latest ${rep.newest.length} of ${rep.trades}. The numbers count every one.</p><ul class="sd-notes">${rep.newest.map((t) => `<li>${esc(t.market)}, ${esc(new Date(t.formed).toISOString().slice(0, 10))}, ${esc(WIN[t.window] || t.window)}: ${esc(t.exit)}, ${t.R}R</li>`).join("")}</ul></details>`);
        }
      }
    }
    if (can()) {
      const btn = running ? `<button type="button" class="btn" data-how="setups:${sid}:backtest/stop">Stop the backtest</button>`
        : r && r.state === "stopped" ? `<button type="button" class="btn primary" data-how="setups:${sid}:backtest">Pick it up</button>`
        : !r || r.out_of_date || r.state === "failed" ? `<button type="button" class="btn primary" data-how="setups:${sid}:backtest">Run the backtest</button>` : "";
      if (btn) out.push(`<div class="review-btns">${btn}</div>`);
    }
    return `<h5 class="sd-sub">Backtest</h5><div class="sim-check">${out.join("")}</div>${variantsHtml(s)}${examHtml(s)}${mineHtml(s)}`;
  }
  // against small changes: each number moved a step, each variant backtested, beside the setup's own numbers
  function variantsHtml(s) {
    const b = s.backtest, x = s.variants, sid = esc(s.id);
    const ready = b && b.run && b.run.state === "done" && !b.run.out_of_date;
    const tries = s.tries ? `<p class="k">${plural(s.tries.setup, "try", "tries")} for this setup${s.tries.family != null ? `, ${s.tries.family} for its family` : ""}: every number counted, never only the best.</p>` : "";
    if (!x) return ready && can() ? `<h5 class="sd-sub">Against small changes</h5><div class="sim-check">${tries}<div class="review-btns"><button type="button" class="btn" data-how="setups:${sid}:variants">Move each number a step</button></div></div>` : tries ? `<div class="sim-check">${tries}</div>` : "";
    const head = x.state === "running" ? `<p class="k" role="status">Variant ${x.done} of ${x.of}.</p>` : x.state === "failed" ? `<p class="sim-err" role="alert">${esc(x.detail || "It failed.")}</p>` : "";
    const cellOf = (w) => (!w ? "" : w.too_few ? "Too few" : null);
    const rows = x.rows.map((r) => `<tr><th scope="row">${esc(r.what)}</th><td class="num">${esc(r.from)}</td><td class="num">${esc(r.to)}</td><td class="num">${r.whole ? r.whole.n : ""}</td><td class="num">${cellOf(r.whole) ?? esc(pct(r.whole.win_rate))}</td><td class="num">${cellOf(r.whole) ?? esc(String(r.whole.avg_r))}</td></tr>`).join("");
    // asked again: for a newer locked version, or after a run that failed or was cut off
    const again = can() && ready && x.state !== "running" && (x.out_of_date || x.state === "failed" || x.state === "stopped") ? `<div class="review-btns"><button type="button" class="btn" data-how="setups:${sid}:variants">Move each number a step</button></div>` : "";
    const stopped = x.state === "stopped" ? `<p class="k">It stopped before every variant ended. Run it again.</p>` : "";
    return `<h5 class="sd-sub">Against small changes</h5><div class="sim-check">${tries}${head}${stopped}${again}<p class="k">Version ${x.version}, each number one step up and one step down. An edge that lives on one exact value is luck.</p><div class="tbl-wrap" tabindex="0" role="region" aria-label="Its variants"><table class="rp-table sim-bt"><thead><tr><th scope="col">What moved</th><th scope="col" class="num">From</th><th scope="col" class="num">To</th><th scope="col" class="num">Trades</th><th scope="col" class="num">Win rate</th><th scope="col" class="num">Average R</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  // the exam: its months written at the lock, taken once, against his bar
  function examHtml(s) {
    const x = s.exam, b = s.backtest;
    if (!x) return "";
    const sid = esc(s.id), out = [`<p class="k">Its months: ${esc(day(x.from))} to ${esc(day(x.to))}, from the day it was locked. They are taken once.</p>`];
    if (x.state === "running") out.push(`<p class="k" role="status">Taking the exam.</p>`);
    else if (x.state === "failed") out.push(`<p class="sim-err" role="alert">${esc(x.detail || "It failed.")}</p>`);
    else if (x.result) {
      const r = x.result;
      out.push(r.n ? `<p>Version ${x.version}: ${plural(r.n, "trade", "trades")}, ${r.win_rate} percent won, ${r.avg_r}R a trade. ${r.passed ? "It passed the exam" : "It did not pass the exam"}, against your bar of ${r.bar.avg_r}R and ${r.bar.win_rate} percent.</p>` : `<p>Version ${x.version}: no trade in its months.</p>`);
    }
    for (const e of x.earlier || []) out.push(`<p class="k">Version ${e.version}, ${esc(day(e.from))} to ${esc(day(e.to))}: ${e.result.n ? `${plural(e.result.n, "trade", "trades")}, ${e.result.avg_r}R a trade, ${e.result.passed ? "passed" : "not passed"}` : "no trade"}.</p>`);
    if (x.refused && !x.result) out.push(`<p class="k">${esc(x.refused)} Its next honest test is new days.</p>`);
    const ready = b && b.run && b.run.state === "done" && !b.run.out_of_date;
    if (x.state === "stopped") out.push(`<p class="k">It stopped before its result. It runs again on the same months, nothing new is spent.</p>`);
    if (can() && x.state === "stopped" && ready) out.push(`<div class="review-btns"><button type="button" class="btn" data-how="setups:${sid}:exam">Take the exam</button></div>`);
    if (can() && x.state === "open" && !x.refused && ready) out.push(`<div class="review-btns"><button type="button" class="btn" data-how="setups:${sid}:exam">Take the exam</button></div>`);
    return `<h5 class="sd-sub">The exam</h5><div class="sim-check">${out.join("")}</div>`;
  }
  // mine or not mine: the backtest's sample without results, each chart stopped at its order, the totals once all are marked
  // mine or not mine on a setup's page: where it stands, and the way to its own page
  function mineHtml(s) {
    const m = s.mine;
    if (!m || !m.items.length) return "";
    const t = m.totals, href = `${setupHref(s.id)}/mine`;
    const said = t ? `<p>Mine: ${plural(t.mine.n, "trade", "trades")}, ${t.mine.R}R in all. Not mine: ${plural(t["not-mine"].n, "trade", "trades")}, ${t["not-mine"].R}R in all.</p>` : `<p class="k">${m.marked} of ${m.items.length} marked. The totals show once every trade is marked.</p>`;
    return `<h5 class="sd-sub">Mine or not mine</h5><div class="sim-check"><p class="k">Trades it took on days you never saw, picked at random from its backtest. You say whether you would have taken them, before any result.</p>${said}<div class="review-btns"><a class="btn${t ? "" : " primary"}" href="${href}">${t ? "See your marks" : m.marked ? "Mark the next one" : "Start marking"}</a></div></div>`;
  }
  // a mark made on its own page: the page goes on to the next trade not marked yet
  function onward(sid) {
    if (!mode || !mode.mine) return;
    mode.n = null;
    history.replaceState(history.state, "", `${setupHref(sid)}/mine`);
  }
  // ---- mine or not mine, its own page: one trade at a time, its result hidden, its chart stopped at the order
  function minePage(sid, n) {
    const x = v.setups.find((y) => y.id === sid), m = x && x.mine;
    const crumbs_ = `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/simulator">Simulator</a></li><li><a href="${home()}">${esc(sim.name)}</a></li><li><a href="${setupHref(sid)}">${esc(x ? x.name : "Setup")}</a></li><li aria-current="page">Mine or not mine</li></ol></nav>`;
    if (!m || !m.items.length) return crumbs_ + emptyState({ icon: "sim", title: "No sample yet", text: "The sample is drawn once its backtest is done.", action: { label: "Back to the setup", href: setupHref(sid) } });
    const items = m.items, open = items.find((y) => !y.mark);
    const cur = (n && items.find((y) => y.n === n)) || open || items[0];
    const when = BERLIN.format(new Date(cur.formed)), side = cur.side === "long" ? "Buy" : "Sell";
    const lines = (x.lines || []).length ? `<ul class="sim-rests">${x.lines.map((l) => `<li><span>${esc(l.words)}</span></li>`).join("")}</ul>` : `<p class="k">Its lines are on the setup's page.</p>`;
    const mark = cur.mark ? `<p>${cur.mark === "mine" ? "Mine." : `Not mine: ${esc(cur.why)}`}</p><p class="k">A mark is for good.</p>`
      : can() ? `<form class="sim-correct" data-mine="${esc(sid)}:${cur.item}"><label>If not, what did you see that it did not?<input name="why" maxlength="1000" autocomplete="off" value="${val(drafts[`mine:${cur.item}`] || "")}"></label><div class="review-btns"><button type="button" class="btn primary" data-mark="${esc(sid)}:${cur.item}:mine">Mine</button><button type="submit" class="btn">Not mine</button></div></form>` : "";
    const step = (d) => items.find((y) => y.n === cur.n + d);
    const nav = `<div class="review-btns">${step(-1) ? `<a class="btn" href="${setupHref(sid)}/mine/${cur.n - 1}">Trade ${cur.n - 1}</a>` : ""}${step(1) ? `<a class="btn" href="${setupHref(sid)}/mine/${cur.n + 1}">Trade ${cur.n + 1}</a>` : ""}</div>`;
    const t = m.totals;
    const totals = t ? `<section class="sim-sec"><div class="sim-sh"><h3>Your marks</h3><span class="k">All ${items.length} marked</span></div><p>Mine: ${plural(t.mine.n, "trade", "trades")}, ${t.mine.R}R in all. Not mine: ${plural(t["not-mine"].n, "trade", "trades")}, ${t["not-mine"].R}R in all.</p></section>` : "";
    return crumbs_ + `<div class="rp-head sim-head"><div class="sim-head-t"><h2>Mine or not mine</h2><p class="k">Trade ${cur.n} of ${items.length}, picked at random from the backtest. ${m.marked} marked</p></div></div>`
      + `<p class="sim-err" role="alert">${esc(alert)}</p><div class="rp-card sim-surface sim-mine-page" data-item="${cur.item}">`
      + `<section class="sim-sec"><div class="sim-sh"><h3>${side} <span class="k">${esc(x.name)}</span></h3><span class="k">${esc(when)}</span></div><p class="k">Its result stays hidden until you mark it, and its chart stops at the order.</p><div class="review-btns"><a class="btn" href="${esc(cur.chart)}">Open its chart</a></div></section>`
      + `<section class="sim-sec"><h3>Why the system took it</h3>${lines}</section>`
      + `<section class="sim-sec">${mark}${nav}</section>${totals}</div>`;
  }

  const can = () => sim && sim.status === "locked";
  const tradeLink = (t) => `<a href="/simulator/${esc(sim.id)}/days/${esc(t.round)}">Day ${t.day}, ${SIDE[t.side]}</a>`;
  const nameForm = (kind, id, no) => `<form class="sim-naming" data-name="${kind}:${esc(id)}"><label>Name<input name="name" maxlength="40" required autocomplete="off" value="${val(drafts[`name:${kind}:${id}`] || "")}"></label><div class="review-btns"><button type="submit" class="btn primary">Name it</button><button type="button" class="btn" data-how="${kind}:${esc(id)}:decline">${no}</button></div></form>`;

  function lineHtml(x) {
    const ev = `Rests on ${plural(x.trades, "trade", "trades")}, ${plural(x.passes, "pass", "passes")}`;
    const drawn = x.drawn ? `. Drawn on ${x.drawn} of them` : "";
    const earlier = x.earlier.length ? `<details class="sd-earlier"><summary><b>Earlier ones</b></summary><ul>${x.earlier.map((y) => `<li>${esc(y.words)} <span class="k">until ${esc(day(y.until))}</span></li>`).join("")}</ul></details>` : "";
    let btns = "";
    if (can() && x.status === "proposed") btns = `<div class="review-btns"><button type="button" class="btn" data-how="lines:${esc(x.id)}:keep">Keep it</button><button type="button" class="btn" data-how="lines:${esc(x.id)}:drop">Drop it</button></div>`;
    else if (can() && fixing === x.id) btns = `<form class="sim-correct" data-line="${esc(x.id)}"><label>Line<input name="words" maxlength="300" required value="${val(x.words)}" autocomplete="off"></label><div class="review-btns"><button type="submit" class="btn primary">Save</button><button type="button" class="btn" data-fix="">Cancel</button></div></form>`;
    else if (can()) btns = `<div class="review-btns"><button type="button" class="btn" data-fix="${esc(x.id)}">Correct it</button></div>`;
    const cond = x.status === "kept" ? condHtml("lines", x.id, x.condition) : "";
    return `<li class="sim-line" data-line-id="${esc(x.id)}"><p class="sim-line-w">${esc(x.words)} <span class="pill">${x.status === "kept" ? "Kept" : "Proposed"}</span></p><p class="k">${esc(ev + drawn)}. Changed ${esc(day(x.changed))}</p>${btns}${earlier}${cond}</li>`;
  }

  function howCard() {
    const lines = v.lines.filter((x) => x.status !== "dropped");
    const list = lines.length ? `<ol class="sim-lines">${lines.map(lineHtml).join("")}</ol>` : `<p class="k">Claude reads the stories of your submitted trades and the reasons of your passes into lines, once you ask. Each line is yours once you keep it.</p>`;
    const read = !can() ? "" : v.readable ? `<div class="review-btns"><button type="button" class="btn${lines.length ? "" : " primary"}" id="simRead"${reading ? ' aria-disabled="true"' : ""}>Read my days</button></div>` : lines.length ? "" : `<p class="k">First, submit a trade on a day and read it into its six parts with Read the trade, or pass a day with its reason.</p>`; // offered only when there is something to read
    return `<section class="rp-card sim-card" id="simHow" aria-labelledby="simHowH"><div class="rp-card-h"><h3 id="simHowH">How you trade</h3><p class="k">Lines in your words, each with what it rests on</p></div>`
      + read + `<p class="k" role="status">${reading ? "Claude is reading your days." : pending}</p><p class="sim-err" role="alert">${esc(alert)}</p>` + list + `</section>`;
  }

  function neverCard() {
    if (!v.never.length || !v.lines.length) return "";
    return `<section class="rp-card sim-card" id="simNever" aria-labelledby="simNeverH"><h3 id="simNeverH">Never one of your reasons</h3><p class="k">On your chart, and never in what you said or kept.</p><ul class="sim-never">${v.never.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></section>`;
  }

  function setupHtml(s, named) {
    const trades = `<ul class="sim-how-setup-trades">${s.list.map((t) => `<li>${tradeLink(t)}${t.parts ? `<dl>${SHOWN.map((k) => `<dt>${esc(k[0].toUpperCase() + k.slice(1))}</dt><dd>${esc(t.parts[k])}</dd>`).join("")}</dl>` : ""}</li>`).join("")}</ul>`;
    const varies = s.varies.length ? `<p class="k">Varies: ${esc(s.varies.join(", "))}</p>` : "";
    if (s.status === "proposed") {
      return `<article class="sim-how-setup" data-setup="${esc(s.id)}"><h4>Proposed <span class="k">${plural(s.count, "trade", "trades")} alike, ${esc(SIDE[s.side] || "")}</span></h4>${trades}${varies}${can() ? nameForm("setups", s.id, "Not a setup") : ""}</article>`;
    }
    const lines = s.lines.length ? `<ul class="sim-how-setup-lines">${s.lines.map((x) => `<li>${esc(x.words)}</li>`).join("")}</ul>` : `<p class="k">No kept line holds for all its trades yet.</p>`;
    const others = named.filter((o) => o.id !== s.id);
    const more = can() ? `<details class="sim-more"><summary><b>Rename</b></summary><form class="sim-naming" data-rename="${esc(s.id)}"><label>Name<input name="name" maxlength="40" required value="${val(s.name)}" autocomplete="off"></label><div class="review-btns"><button type="submit" class="btn">Rename</button></div></form></details>`
      + (others.length ? `<details class="sim-more"><summary><b>Merge into</b></summary><div class="review-btns"><select aria-label="The setup it goes into" data-merge-to="${esc(s.id)}">${others.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join("")}</select><button type="button" class="btn" data-how="setups:${esc(s.id)}:merge">Merge into</button></div></details>` : "") : "";
    const settle = can() && s.settle ? `<div class="review-btns"><button type="button" class="btn" data-how="setups:${esc(s.id)}:settle">Its lines settle</button></div>` : "";
    const earlier = s.earlier.length ? `<details class="sd-earlier"><summary><b>Earlier ones</b></summary><ul>${s.earlier.map((y) => `<li>${esc(y.name)} <span class="k">until ${esc(day(y.until))}</span></li>`).join("")}</ul></details>` : "";
    return `<article class="sim-how-setup" data-setup="${esc(s.id)}"><div class="sim-h"><h4>${esc(s.name)} <span class="k">${plural(s.count, "trade", "trades")}</span></h4>${s.settled ? '<span class="pill">Settled</span>' : ""}</div>${lines}${varies}<details class="sim-more"><summary><b>Its trades</b></summary>${trades}</details>${settle}${checkHtml(s)}${more}${earlier}</article>`;
  }

  function setupsCard() {
    const named = v.setups.filter((s) => s.status === "named"), props = v.setups.filter((s) => s.status === "proposed");
    const fams = v.families.filter((f) => f.status !== "declined");
    if (!named.length && !props.length && !fams.length) return "";
    const byId = Object.fromEntries(v.setups.map((s) => [s.id, s]));
    const famHtml = fams.map((f) => {
      if (f.status === "proposed") return `<article class="sim-family" data-family="${esc(f.id)}"><div class="sim-h"><h4>Family</h4><span class="pill">Proposed</span></div><p>${esc(f.line)}</p><p class="k">Open: ${esc(OPEN[f.open])}. ${esc(f.setups.map((id) => (byId[id] || {}).name).filter(Boolean).join(", "))}</p>${can() ? nameForm("families", f.id, "Not a family") : ""}</article>`;
      const own = named.filter((s) => s.family === f.id);
      return `<article class="sim-family" data-family="${esc(f.id)}"><h4>${esc(f.name)}</h4><p>${esc(f.line)}</p><p class="k">Open: ${esc(OPEN[f.open])}</p>${condHtml("families", f.id, f.condition)}${own.map((s) => setupHtml(s, named)).join("")}</article>`;
    }).join("");
    const alone = named.filter((s) => !s.family || !fams.some((f) => f.id === s.family && f.status === "named"));
    return `<section class="rp-card sim-card" id="simSetups" aria-labelledby="simSetupsH"><div class="rp-card-h"><h3 id="simSetupsH">Your setups</h3><p class="k">${plural(named.length, "setup", "setups")} named by you</p></div>`
      + props.map((s) => setupHtml(s, named)).join("") + famHtml + alone.map((s) => setupHtml(s, named)).join("") + `</section>`;
  }

  function unfitCard() {
    const named = v.setups.filter((s) => s.status === "named");
    if (!v.setups.length && !v.new.length) return "";
    if (!v.unfit.length && !v.new.length) return "";
    const pick = named.length ? `<select aria-label="Its setup" data-point-to="1">${named.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</select>` : "";
    // a trade that fits none, or one waiting for a new setup: the three things he can do with it, the one it is at left out
    const row = (t, waits) => `<li data-trade="${esc(t.id)}" data-round="${esc(t.round)}">${tradeLink(t)}${t.parts ? `<p class="k">${esc(t.parts.context)}</p>` : ""}${can() ? `<div class="review-btns">${pick}${named.length ? `<button type="button" class="btn" data-point="setup">Point it to a setup</button>` : ""}${waits ? "" : `<button type="button" class="btn" data-point="new">A new setup</button>`}<button type="button" class="btn" data-point="not-mine">Not my way</button></div>` : ""}</li>`;
    const waiting = v.new_list.length ? `<h4>Waiting for a new setup</h4><ul class="sim-unfit">${v.new_list.map((t) => row(t, true)).join("")}</ul>` : "";
    return `<section class="rp-card sim-card" id="simUnfit" aria-labelledby="simUnfitH"><h3 id="simUnfitH">Trades that fit no setup</h3>`
      + (v.unfit_list.length ? `<ul class="sim-unfit">${v.unfit_list.map((t) => row(t, false)).join("")}</ul>` : "") + waiting + `</section>`;
  }

  // where the focus was: the control, the item it belongs to and the card, so a repaint puts it back near
  function spot() {
    const f = document.activeElement;
    if (!el || !f || !el.contains(f)) return null;
    const item = f.closest("[data-line-id], [data-setup], [data-family], [data-trade]");
    const attr = ["id", "data-how", "data-fix", "data-point", "data-name", "data-rename", "data-line"].find((a) => f.hasAttribute(a) && (a !== "id" || f.id));
    return {
      self: attr ? `[${attr}="${CSS.escape(f.getAttribute(attr))}"]` : null,
      item: item ? ["data-line-id", "data-setup", "data-family", "data-trade"].map((a) => (item.hasAttribute(a) ? `[${a}="${CSS.escape(item.getAttribute(a))}"]` : "")).find(Boolean) : null,
      card: f.closest(".sim-card") ? `#${f.closest(".sim-card").id}` : null,
    };
  }
  function refocus(at) {
    if (!at || !el) return;
    const item = at.item && el.querySelector(at.item);
    const self = at.self && (item || el).querySelector(at.self);
    const near = item && item.querySelector("button, input, select, a");
    const card = at.card && el.querySelector(at.card);
    const head = card && card.querySelector("h3");
    if (head) head.setAttribute("tabindex", "-1");
    const to = self || near || head;
    if (to) to.focus({ preventScroll: false });
  }
  // ---- the simulation's own page, as its wireframe: one surface, its sections split by hairlines
  const home = () => `/simulator/${esc(sim.id)}`;
  const setupHref = (id) => `${home()}/setups/${esc(id)}`;
  const named = () => v.setups.filter((x) => x.status === "named");
  function stepsHtml() {
    const ns = named(), kept = v.lines.filter((x) => x.status === "kept");
    const locked = ns.filter((x) => x.check && x.check.locks.length);
    const sealed = ns.some((x) => x.agreement && Object.keys(x.agreement.sealed || {}).length);
    const runs = ns.map((x) => x.backtest && x.backtest.run).filter(Boolean);
    const ran = runs.filter((r) => r.state === "done"), running = runs.some((r) => r.state === "running");
    const sys = sim.status === "graduated";
    const steps = [
      ["How you trade, written", kept.length ? "done" : "now", kept.length ? `${plural(kept.length, "line", "lines")} kept, kept current each day` : v.lines.length ? "Lines proposed, each waiting for your word" : "Written from your words once Claude reads your days"],
      ["Checked against your days", sealed ? "done" : locked.length ? "now" : "next", sealed ? "Run again after every day" : locked.length ? "Each new day is sealed before you see it" : "Starts once a setup is locked"],
      ["Backtest", ran.length ? "done" : running ? "now" : "next", ran.length ? `Run ${day(ran[ran.length - 1].at)}` : running ? "Running on history" : "Runs once a locked setup has its bar"],
      ["System", sys ? "done" : ran.length ? "now" : "next", sys ? "Live paused until you start it" : ran.length ? "Yours to start" : "Yours to start, after the backtest"],
    ];
    return `<ol class="sim-steps" aria-label="What the system does">${steps.map(([t, st, sm]) => `<li class="${st}"${st === "now" ? ' aria-current="step"' : ""}><b>${t}</b><small>${esc(sm)}</small></li>`).join("")}</ol>`;
  }
  function howSummary() {
    const lines = v.lines.filter((x) => x.status !== "dropped"), wait = lines.filter((x) => x.status === "proposed").length;
    const rests = (x) => (x.status === "proposed" ? "Proposed" : `${plural(x.trades, "trade", "trades")}${x.passes ? `, ${plural(x.passes, "pass", "passes")}` : ""}${x.drawn ? `, drawn on ${x.drawn}` : ""}`);
    const list = lines.length ? `<ul class="sim-rests">${lines.map((x) => `<li><span>${esc(x.words)}</span>${x.status === "proposed" ? '<span class="pill sm">Proposed</span>' : `<small>${esc(rests(x))}</small>`}</li>`).join("")}</ul>`
      : `<p class="k">Claude reads the stories of your submitted trades and the reasons of your passes into lines, once you ask. Each line is yours once you keep it.</p>`;
    const read = !can() ? "" : v.readable ? `<div class="review-btns"><button type="button" class="btn${lines.length ? "" : " primary"}" id="simRead"${reading ? ' aria-disabled="true"' : ""}>Read my days</button></div>` : lines.length ? "" : `<p class="k">First, submit a trade on a day and read it into its six parts with Read the trade, or pass a day with its reason.</p>`; // offered only when there is something to read
    const never = v.never.length && lines.length ? `<p class="k">On your chart but never one of your reasons so far: ${esc(listWords(v.never))}.</p>` : "";
    return `<div class="sim-col" id="simHow"><div class="sim-sh"><h3 id="simHowH">How you trade</h3>${lines.length ? `<a class="link" href="${home()}/how">${wait ? `Correct it, ${wait} waiting` : "Correct it"}</a>` : ""}</div>`
      + list + never + read + `<p class="k" role="status">${reading ? "Claude is reading your days." : pending}</p><p class="sim-err" role="alert">${esc(alert)}</p></div>`;
  }
  function setupRow(x) {
    const ag = x.agreement, ver = ag && Object.keys(ag.sealed || {}).map(Number).sort((a, b) => b - a)[0], t = ver ? ag.sealed[ver].trades : null;
    const found = t && t.of ? `${t.found} of ${t.of}` : "none yet";
    const k = x.check, appeared = k && k.count ? `${k.count.rate} a year a market` : "none yet";
    const run = x.backtest && x.backtest.run, whole = run && run.state === "done" && run.report && run.report.whole;
    const bt = whole ? (whole.too_few ? "too few" : `${whole.avg_r > 0 ? "+" : ""}${whole.avg_r}R`) : run && run.state === "running" ? "running" : "none yet";
    const ex = x.exam, exam = !ex ? "none yet" : ex.state === "running" ? "running" : ex.result ? `${ex.result.passed ? "Passed" : "Not passed"}, version ${ex.version}` : "Not taken yet";
    const locks = k ? k.locks.length : 0;
    const word = { watch: "On watch", earned: "Earned" }[(x.state || {}).now];
    const state = x.status === "proposed" ? "Proposed" : word ? `${word}, version ${locks}` : locks ? `Version ${locks} locked` : "Learning";
    const name = x.status === "proposed" ? `Proposed, ${plural(x.count, "trade", "trades")} alike` : x.name;
    const mute = (v_) => (v_ === "none yet" ? ' class="num k"' : ' class="num"');
    return `<tr class="sim-row" data-open="${setupHref(x.id)}"><th scope="row"><a class="sim-name" href="${setupHref(x.id)}">${esc(name)}</a></th><td class="num" data-label="Your trades">${x.count}</td><td${mute(found)} data-label="Found by the system">${esc(found)}</td><td${mute(appeared)} data-label="Would have appeared">${esc(appeared)}</td><td${mute(bt)} data-label="Backtest, a trade">${esc(bt)}</td><td${ex && ex.result ? "" : ' class="k"'} data-label="Sealed 12 months">${esc(exam)}</td><td data-label="State">${esc(state)}</td><td class="num sim-act"><a class="link" href="${setupHref(x.id)}">Open</a></td></tr>`;
  }
  function setupsSummary() {
    const rows = v.setups.filter((x) => x.status === "named" || x.status === "proposed");
    const fams = v.families.filter((f) => f.status !== "declined"), byId = Object.fromEntries(v.setups.map((x) => [x.id, x]));
    if (!rows.length && !fams.length) return "";
    const table = rows.length ? `<div class="tbl-wrap" tabindex="0" role="region" aria-label="Your setups"><table class="rp-table sim-cards" id="simSetupList"><caption class="sr">Your setups</caption><thead><tr><th scope="col">Setup</th><th scope="col" class="num">Your trades</th><th scope="col" class="num">Found by the system</th><th scope="col" class="num">Would have appeared</th><th scope="col" class="num">Backtest, a trade</th><th scope="col">Sealed 12 months</th><th scope="col">State</th><th scope="col"><span class="sr">Its page</span></th></tr></thead><tbody>${rows.map(setupRow).join("")}</tbody></table></div>` : "";
    const famLines = fams.map((f) => {
      const names = f.setups.map((id) => (byId[id] || {}).name).filter(Boolean);
      if (f.status === "proposed") return `<article class="sim-family" data-family="${esc(f.id)}"><p><b>A family, proposed:</b> ${esc(f.line)} <span class="k">Open: ${esc(OPEN[f.open])}. ${esc(names.join(", "))}</span></p>${can() ? nameForm("families", f.id, "Not a family") : ""}</article>`;
      return `<p class="k">${esc(listWords(names))} ${names.length === 1 ? "is" : "are"} one family, ${esc(f.name)}: ${esc(f.line)}</p>`;
    }).join("");
    return `<section class="sim-sec" id="simSetups" aria-labelledby="simSetupsH"><div class="sim-sh"><h3 id="simSetupsH">Your setups</h3><span class="k">The names are yours</span></div>${table}${famLines}</section>`;
  }
  function unfitSummary() {
    if (!v.unfit_list.length && !v.new_list.length) return "";
    const ns = named();
    const pick = ns.length ? `<select aria-label="Its setup" data-point-to="1">${ns.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select>` : "";
    const row = (t, waits) => `<tr class="sim-row" data-open="${home()}/days/${esc(t.round)}" data-trade="${esc(t.id)}" data-round="${esc(t.round)}"><th scope="row">${tradeLink(t)}</th><td class="wrapc">${t.parts ? esc(t.parts.context) : ""}</td><td class="sim-act">${can() ? `<span class="sim-acts">${pick}${ns.length ? `<button type="button" class="btn sm" data-point="setup">Point it to a setup</button>` : ""}${waits ? "" : `<button type="button" class="btn sm" data-point="new">A new setup</button>`}<button type="button" class="btn sm" data-point="not-mine">Not my way</button></span>` : ""}</td></tr>`;
    const all = v.unfit_list.map((t) => row(t, false)).concat(v.new_list.map((t) => row(t, true)));
    return `<section class="sim-sec" id="simUnfit" aria-labelledby="simUnfitH"><div class="sim-sh"><h3 id="simUnfitH">Trades that fit no setup</h3><span class="k">${plural(all.length, "trade", "trades")}</span></div><div class="tbl-wrap" tabindex="0" role="region" aria-label="Trades that fit no setup"><table class="rp-table sim-bt sim-cards"><caption class="sr">Trades that fit no setup</caption><tbody>${all.join("")}</tbody></table></div>${v.new_list.length ? `<p class="k">${plural(v.new_list.length, "trade waits", "trades wait")} for a new setup. A setup is proposed at 3 trades alike.</p>` : ""}</section>`;
  }
  function gapsSummary() {
    const gaps = v.lines.filter((x) => x.status === "kept" && x.condition && x.condition.gap);
    if (!gaps.length) return "";
    return `<section class="sim-sec" id="simGaps" aria-labelledby="simGapsH"><div class="sim-sh"><h3 id="simGapsH">What the system cannot check yet</h3><span class="k">Counted as a gap in the agreement</span></div><ul class="sim-rests">${gaps.map((x) => `<li><span>${esc(x.words)}</span><small>${plural(x.trades, "trade", "trades")}</small></li>`).join("")}</ul><p class="k">The engine has no fact for these. They stay in your words until the platform can measure them.</p></section>`;
  }
  function summary() {
    return `<div class="rp-card sim-surface"><section class="sim-sec">${stepsHtml()}</section><section class="sim-sec"><div class="sim-cols">${howSummary()}<div class="sim-col">${daysHtml}</div></div></section>${setupsSummary()}${unfitSummary()}${gapsSummary()}</div>`;
  }
  // ---- one setup's own page: its lines, its trades, its check, its backtest and what follows
  function setupPage(sid) {
    const x = v.setups.find((y) => y.id === sid);
    const crumbs_ = (last) => `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/simulator">Simulator</a></li><li><a href="${home()}">${esc(sim.name)}</a></li><li aria-current="page">${esc(last)}</li></ol></nav>`;
    if (!x || (x.status !== "named" && x.status !== "proposed")) return crumbs_("Setup not found") + emptyState({ icon: "sim", title: "Setup not found", text: "This simulation has no setup at this address.", action: { label: "Back to the simulation", href: home() } });
    const ns = named(), fam = x.family && v.families.find((f) => f.id === x.family && f.status === "named");
    const title = x.status === "proposed" ? "Proposed setup" : x.name;
    const locks = x.check ? x.check.locks.length : 0;
    const note = x.status === "proposed" ? `${plural(x.count, "trade", "trades")} alike, ${SIDE[x.side] || ""}. Name it to make it yours` : `${SIDE[x.side] || ""}, ${plural(x.count, "trade", "trades")}${locks ? `. Version ${locks} locked` : ". Learning"}`;
    const famBox = fam ? `<section class="sim-sec"><div class="sim-sh"><h3>Its family, ${esc(fam.name)}</h3><span class="k">Open: ${esc(OPEN[fam.open])}</span></div><p>${esc(fam.line)}</p>${condHtml("families", fam.id, fam.condition)}</section>` : "";
    return crumbs_(title) + `<div class="rp-head sim-head"><div class="sim-head-t"><h2>${esc(title)}</h2><p class="k">${esc(note)}</p></div></div>`
      + `<p class="sim-err" role="alert">${esc(alert)}</p><div class="rp-card sim-surface sim-one-setup">${stateBox(x)}${famBox}<section class="sim-sec">${setupHtml(x, ns)}</section></div>`;
  }
  // ---- the account, the bodyguard's own page (the wireframe "The account"): only earned setups, one trade at a time
  const pctOf = (n, of) => (of ? `${Math.round((100 * n) / of)}%` : "none");
  const median = (xs) => { if (!xs || !xs.length) return null; const s = xs.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  function accountPage() {
    const crumbs_ = `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/simulator">Simulator</a></li><li><a href="${home()}">${esc(sim.name)}</a></li><li aria-current="page">The account</li></ol></nav>`;
    const head = `<div class="rp-head sim-head"><div class="sim-head-t"><h2>The account</h2><p class="k">One trade at a time, ${esc(sim.name)}'s earned setups only, against Kraken's three limits</p></div></div>`;
    if (!acct) return crumbs_ + head + `<section class="rp-card">${'<span class="skel-bar" style="width:70%"></span>'}</section>`;
    if (!acct.ready) return crumbs_ + head + emptyState({ icon: "sim", title: "No setup has earned its place", text: "A setup earns its place on your word once it passed its exam. Then the account plays its trades here.", action: { label: "Back to the simulation", href: home() } });
    const a = acct.accounts, ended = a.passed + a.floor + a.day_loss, f = acct.free;
    const fig = (label, value) => `<div><small>${label}</small><b>${esc(value)}</b></div>`;
    const stats = `<div class="sim-stats">${fig("Started", a.started.toLocaleString("en-US"))}${fig("Passed", pctOf(a.passed, ended))}${fig("Ended at the floor", pctOf(a.floor, ended))}${fig("Ended on a day's loss", pctOf(a.day_loss, ended))}${fig("Trades to pass", median(a.trades_to_pass) == null ? "none" : String(median(a.trades_to_pass)))}${fig("Days to pass", median(a.days_to_pass) == null ? "none" : String(Math.round(median(a.days_to_pass))))}</div>`;
    const row = (name, x, n) => { const e = x.passed + x.floor + x.day_loss; return `<tr><th scope="row">${name}</th><td class="num">${pctOf(x.passed, e)}</td><td class="num">${median(x.days_to_pass) == null ? "none" : Math.round(median(x.days_to_pass))}</td><td class="num">${n}</td></tr>`; };
    const choosing = `<div class="tbl-wrap" tabindex="0" role="region" aria-label="Is choosing worth it?"><table class="rp-table sim-bt"><thead><tr><th scope="col">The account takes</th><th scope="col" class="num">Passed</th><th scope="col" class="num">Days to pass</th><th scope="col" class="num">Trades taken</th></tr></thead><tbody>${row("Only earned setups", a, acct.taken)}${row("Whatever the scout finds next when free", f.accounts, "")}</tbody></table></div>`;
    const left = `<div class="tbl-wrap" tabindex="0" role="region" aria-label="What it left out"><table class="rp-table sim-bt"><thead><tr><th scope="col">Why</th><th scope="col" class="num">Trades</th><th scope="col" class="num">What they did, a trade</th></tr></thead><tbody>${acct.left.map((r) => `<tr><th scope="row">${esc(r.words)}</th><td class="num">${r.n}</td><td class="num${r.avg_r == null ? " k" : ""}">${r.avg_r == null ? "none" : `${r.avg_r > 0 ? "+" : ""}${r.avg_r}R`}</td></tr>`).join("")}</tbody></table></div>`;
    const luck = `<ul class="sim-rests"><li><span>The same trades in shuffled orders</span><small>${acct.shuffled ? `${acct.shuffled[0]} to ${acct.shuffled[1]} percent passed` : "too few to say"}</small></li><li><span>Set on the older years, tested on the later ones</span><small>${acct.later && acct.later.rate != null ? `${acct.later.rate} percent passed, from ${acct.later.from_year}` : "too few years"}</small></li></ul>`;
    return crumbs_ + head + `<div class="rp-card sim-surface">`
      + `<section class="sim-sec"><div class="sim-sh"><h3>Accounts</h3><span class="k">One started on every day of the backtest, on the years it was chosen from</span></div>${stats}</section>`
      + `<section class="sim-sec"><div class="sim-sh"><h3>Is choosing worth it?</h3><span class="k">The same accounts, two ways</span></div>${choosing}</section>`
      + `<section class="sim-sec"><div class="sim-sh"><h3>What it left out</h3><span class="k">Every trade the scout found and the account did not take</span></div>${left}</section>`
      + `<section class="sim-sec"><h3>Was it luck?</h3>${luck}</section>`
      + (can() ? `<section class="sim-sec"><div class="sim-sh"><h3>Make it a system</h3><span class="k">On your word</span></div><p class="k">Its earned setups, each at its locked version, become a system with its own pages. Live starts paused, you start it.</p><div class="review-btns"><button type="button" class="btn primary" id="simGraduate">Make it a system</button></div></section>` : "")
      + `</div>`;
  }
  // his word on a setup's state: learning, on watch once its backtest ran, earned once it passed its exam
  function stateBox(x) {
    const st = x.state;
    if (!st || x.status !== "named") return "";
    const now = { learning: "Learning", watch: "On watch", earned: "Earned" }[st.now];
    const say = { learning: "The scout does not match you on it yet. Nobody trades it.", watch: "The scout finds it reliably. It has not earned its place, so the account leaves it.", earned: "It earned its place. The account may take its trades, one at a time." }[st.now];
    const btn = (to, label, ok, why) => (ok ? `<button type="button" class="btn" data-how="setups:${esc(x.id)}:state" data-state="${to}">${label}</button>` : `<button type="button" class="btn" aria-disabled="true" title="${esc(why)}">${label}</button>`);
    const btns = !can() ? "" : `<div class="review-btns">${st.now !== "watch" ? btn("watch", "Put it on watch", st.can_watch, "Once its backtest ran") : ""}${st.now !== "earned" ? btn("earned", "It earned its place", st.can_earn, "Once it passed its exam") : ""}${st.now !== "learning" ? btn("learning", "Back to learning", true, "") : ""}</div>`;
    return `<section class="sim-sec"><div class="sim-sh"><h3>State</h3><span class="pill">${now}</span></div><p class="k">${say}</p>${btns}${st.now === "earned" ? `<a class="link" href="${home()}/account">The account</a>` : ""}</section>`;
  }
  function howPage() {
    return `<nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="/simulator">Simulator</a></li><li><a href="${home()}">${esc(sim.name)}</a></li><li aria-current="page">How you trade</li></ol></nav><div class="rp-head sim-head"><div class="sim-head-t"><h2>${esc(sim.name)}</h2><p class="k">Your lines, the setups to name and the trades to point</p></div></div>` + howCard() + setupsCard() + unfitCard() + neverCard(); // where he works: his lines, the proposals to name, the trades to point
  }

  function paint() {
    if (!el || !v) return;
    const at = spot();
    el.innerHTML = mode === "account" ? accountPage() : mode === "how" ? howPage() : mode && mode.mine ? minePage(mode.setup, mode.n) : mode && mode.setup ? setupPage(mode.setup) : summary();
    refocus(at);
    // a count runs on the server: read again until it ends
    clearTimeout(poll);
    if (v.setups.some((s) => (s.check && s.check.job && s.check.job.state === "running") || (s.agreement && s.agreement.job && s.agreement.job.state === "running") || (s.backtest && s.backtest.run && s.backtest.run.state === "running") || (s.exam && s.exam.state === "running") || (s.variants && s.variants.state === "running"))) {
      const my = token;
      const tick = async () => {
        const r = await API().how(sim.id);
        if (my !== token) return;
        if (r.ok && !writing) { v = r.data; paint(); } else poll = setTimeout(tick, 4000); // a failed read is tried again
      };
      poll = setTimeout(tick, 2000);
    }
  }

  async function answer(call, my, note = "") {
    if (writing) return false;
    writing = true; pending = note;
    if (note) paint();
    const r = await call().finally(() => { writing = false; pending = ""; });
    if (my !== token) return false;
    if (!r.ok) { alert = r.problem.detail || r.problem.title; paint(); if (root.toast) toast(alert, true); return false; }
    alert = ""; v = r.data; paint();
    return true;
  }

  async function readDays() {
    if (reading) return;
    reading = true; alert = ""; paint();
    const my = token, r = await API().readDays(sim.id, API().newKey());
    reading = false;
    if (my !== token) return;
    if (!r.ok) { alert = r.problem.detail || r.problem.title; paint(); return; }
    v = r.data; paint();
  }

  document.addEventListener("click", (e) => {
    const t = e.target.closest && e.target.closest("#simHowBox button");
    if (!t || !el || t.getAttribute("aria-disabled") === "true" || (writing && !("fix" in t.dataset))) return;
    if (t.id === "simRead") return readDays();
    if ("fix" in t.dataset) { fixing = t.dataset.fix || null; paint(); const f = el.querySelector(".sim-correct input") || el.querySelector(`[data-fix="${CSS.escape(t.closest("[data-line-id]") ? t.closest("[data-line-id]").dataset.lineId : "")}"]`); if (f) f.focus(); return; }
    if (t.dataset.mark) {
      const [sid, item] = t.dataset.mark.split(":");
      onward(sid);
      return answer(() => API().howDo(sim.id, "setups", sid, "mine", { item: Number(item), mark: "mine" }, API().newKey()), token);
    }
    if ("asking" in t.dataset) { asking = t.dataset.asking || null; paint(); const f = el.querySelector(".sim-correct[data-cond] input"); if (f) f.focus(); return; }
    if (t.dataset.how) {
      const [kind, id, what] = t.dataset.how.split(":");
      const body = what === "merge" ? { into: el.querySelector(`[data-merge-to="${CSS.escape(id)}"]`).value } : what === "state" ? { state: t.dataset.state } : {};
      const note = what === "condition" ? "Claude is writing the condition." : "";
      return answer(() => API().howDo(sim.id, kind, id, what, body, API().newKey()), token, note);
    }
    if (t.id === "simGraduate") {
      return (async () => {
        if (!(await root.NexusConfirm("Make it a system?", `${sim.name}: its earned setups at their locked versions become a system with its own pages. Its days stay as they are. Live starts paused.`, "Make it a system", "Not yet"))) return;
        const r = await API().graduate(sim.id, API().newKey()); // its answer is the simulation, not this page's view
        if (!r.ok) { alert = r.problem.detail || r.problem.title; paint(); if (root.toast) toast(alert, true); return; }
        location.assign(home());
      })();
    }
    if (t.dataset.point) {
      const li = t.closest("[data-trade]"); // a row of the summary or an item of the lines page
      const to = t.dataset.point === "setup" ? li.querySelector("[data-point-to]").value : t.dataset.point;
      return answer(() => API().point(sim.id, li.dataset.round, li.dataset.trade, to, API().newKey()), token);
    }
  });
  document.addEventListener("input", (e) => { // his unsent words, kept through the repaints of a count or an answer
    const n = e.target.closest && e.target.closest("#simHowBox .sim-naming[data-name]");
    if (n) drafts[`name:${n.dataset.name}`] = e.target.value;
    const f = e.target.closest && e.target.closest("#simHowBox .sim-correct[data-cond]");
    if (f) drafts[f.dataset.cond] = e.target.value;
    const g = e.target.closest && e.target.closest("#simHowBox .sim-correct[data-mine]");
    if (g) drafts[`mine:${g.dataset.mine.split(":")[1]}`] = e.target.value;
  });
  document.addEventListener("submit", (e) => {
    const f = e.target;
    if (!el || !el.contains(f)) return;
    e.preventDefault();
    if (f.dataset.name) {
      const at = f.dataset.name, [kind, id] = at.split(":");
      return answer(() => API().howDo(sim.id, kind, id, "name", { name: f.name.value }, API().newKey()), token).then((ok) => { if (ok) delete drafts[`name:${at}`]; });
    }
    if (f.dataset.rename) return answer(() => API().howDo(sim.id, "setups", f.dataset.rename, null, { name: f.name.value }, API().newKey()), token);
    if (f.dataset.cond) {
      const at = f.dataset.cond, [kind, id] = at.split(":");
      return answer(() => API().howDo(sim.id, kind, id, "condition/correct", { words: f.words.value }, API().newKey()), token, "Claude is writing the condition again.").then((ok) => { if (ok) { asking = null; delete drafts[at]; paint(); } });
    }
    if (f.dataset.mine) {
      const [sid, item] = f.dataset.mine.split(":");
      onward(sid);
      return answer(() => API().howDo(sim.id, "setups", sid, "mine", { item: Number(item), mark: "not-mine", why: f.why.value }, API().newKey()), token).then((ok) => { if (ok) delete drafts[`mine:${item}`]; });
    }
    if (f.dataset.bbar) return answer(() => API().howDo(sim.id, "setups", f.dataset.bbar, "backtest/bar", { avg_r: Number(f.avg_r.value), win_rate: Number(f.win_rate.value) }, API().newKey()), token);
    if (f.dataset.abar) return answer(() => API().howDo(sim.id, "setups", f.dataset.abar, "agreement", { trades: Number(f.trades.value), passes: Number(f.passes.value), gap: Number(f.gap.value) }, API().newKey()), token);
    if (f.dataset.bar) return answer(() => API().howDo(sim.id, "setups", f.dataset.bar, "bar", { low: Number(f.low.value), high: Number(f.high.value) }, API().newKey()), token);
    if (f.dataset.fill) return answer(() => API().howDo(sim.id, "setups", f.dataset.fill, "fill", { value: f.value.value }, API().newKey()), token);
    if (f.dataset.line) {
      const id = f.dataset.line;
      return answer(() => API().howDo(sim.id, "lines", id, null, { words: f.words.value }, API().newKey()), token).then((ok) => { if (ok) { fixing = null; paint(); } });
    }
  });

  root.SimulatorHow = {
    // the cards of a simulation into box: nothing while the simulation has no trade with a story and no line
    // opts.mode: "summary" (the simulation's page, its days table in opts.days), "how" (its lines), { setup } (one setup)
    async show(c, box, opts = {}) {
      const my = ++token;
      sim = c; el = box; reading = false; alert = ""; fixing = null; asking = null; pending = ""; clearTimeout(poll);
      mode = opts.mode || "summary"; daysHtml = opts.days || "";
      const r = await API().how(c.id);
      if (my !== token) return;
      if (!r.ok) { if (mode === "summary") { v = { lines: [], setups: [], families: [], unfit: [], new: [], unfit_list: [], new_list: [], never: [], passes: 0 }; paint(); } return; }
      v = r.data;
      acct = null;
      paint();
      if (mode === "account") { const a = await API().account(c.id); if (my !== token) return; acct = a.ok ? a.data : { ready: false }; paint(); }
      if (mode !== "summary" && root.setTitle) setTitle(mode === "account" ? "The account" : mode === "how" ? "How you trade" : (v.setups.find((x) => x.id === mode.setup) || {}).name || "Setup", sim.name);
    },
    hide() { token++; el = null; clearTimeout(poll); },
    repaint: paint, // the stress test times one paint
  };
})(window);
