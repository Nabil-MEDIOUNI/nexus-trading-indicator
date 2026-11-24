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
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const day = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : ""; };

  let sim = null, v = null, el = null, token = 0, reading = false, alert = "", fixing = null, writing = false;
  const can = () => sim && sim.status === "locked";
  const tradeLink = (t) => `<a href="/simulator/${esc(sim.id)}/days/${esc(t.round)}">Day ${t.day}, ${SIDE[t.side]}</a>`;
  const nameForm = (kind, id, no) => `<form class="sim-naming" data-name="${kind}:${esc(id)}"><label>Name<input name="name" maxlength="40" required autocomplete="off"></label><div class="review-btns"><button type="submit" class="btn primary">Name it</button><button type="button" class="btn" data-how="${kind}:${esc(id)}:decline">${no}</button></div></form>`;

  function lineHtml(x) {
    const ev = `Rests on ${plural(x.trades, "trade", "trades")}, ${plural(x.passes, "pass", "passes")}`;
    const drawn = x.drawn ? `. Drawn on ${x.drawn} of them` : "";
    const earlier = x.earlier.length ? `<details class="sd-earlier"><summary><b>Earlier ones</b></summary><ul>${x.earlier.map((y) => `<li>${esc(y.words)} <span class="k">until ${esc(day(y.until))}</span></li>`).join("")}</ul></details>` : "";
    let btns = "";
    if (can() && x.status === "proposed") btns = `<div class="review-btns"><button type="button" class="btn" data-how="lines:${esc(x.id)}:keep">Keep it</button><button type="button" class="btn" data-how="lines:${esc(x.id)}:drop">Drop it</button></div>`;
    else if (can() && fixing === x.id) btns = `<form class="sim-correct" data-line="${esc(x.id)}"><label>Line<input name="words" maxlength="300" required value="${val(x.words)}" autocomplete="off"></label><div class="review-btns"><button type="submit" class="btn primary">Save</button><button type="button" class="btn" data-fix="">Cancel</button></div></form>`;
    else if (can()) btns = `<div class="review-btns"><button type="button" class="btn" data-fix="${esc(x.id)}">Correct it</button></div>`;
    return `<li class="sim-line" data-line-id="${esc(x.id)}"><p class="sim-line-w">${esc(x.words)} <span class="pill">${x.status === "kept" ? "Kept" : "Proposed"}</span></p><p class="k">${esc(ev + drawn)}. Changed ${esc(day(x.changed))}</p>${btns}${earlier}</li>`;
  }

  function howCard() {
    const lines = v.lines.filter((x) => x.status !== "dropped");
    const list = lines.length ? `<ol class="sim-lines">${lines.map(lineHtml).join("")}</ol>` : `<p class="k">Claude reads the stories of your submitted trades and the reasons of your passes into lines, once you ask. Each line is yours once you keep it.</p>`;
    const read = can() ? `<div class="review-btns"><button type="button" class="btn${lines.length ? "" : " primary"}" id="simRead"${reading ? ' aria-disabled="true"' : ""}>Read my days</button></div>` : "";
    return `<section class="rp-card sim-card" id="simHow" aria-labelledby="simHowH"><div class="rp-card-h"><h3 id="simHowH">How you trade</h3><p class="k">Lines in your words, each with what it rests on</p></div>`
      + read + `<p class="k" role="status">${reading ? "Claude is reading your days." : ""}</p><p class="sim-err" role="alert">${esc(alert)}</p>` + list + `</section>`;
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
    return `<article class="sim-how-setup" data-setup="${esc(s.id)}"><div class="sim-h"><h4>${esc(s.name)} <span class="k">${plural(s.count, "trade", "trades")}</span></h4>${s.settled ? '<span class="pill">Settled</span>' : ""}</div>${lines}${varies}<details class="sim-more"><summary><b>Its trades</b></summary>${trades}</details>${settle}${more}${earlier}</article>`;
  }

  function setupsCard() {
    const named = v.setups.filter((s) => s.status === "named"), props = v.setups.filter((s) => s.status === "proposed");
    const fams = v.families.filter((f) => f.status !== "declined");
    if (!named.length && !props.length && !fams.length) return "";
    const byId = Object.fromEntries(v.setups.map((s) => [s.id, s]));
    const famHtml = fams.map((f) => {
      if (f.status === "proposed") return `<article class="sim-family" data-family="${esc(f.id)}"><div class="sim-h"><h4>Family</h4><span class="pill">Proposed</span></div><p>${esc(f.line)}</p><p class="k">Open: ${esc(OPEN[f.open])}. ${esc(f.setups.map((id) => (byId[id] || {}).name).filter(Boolean).join(", "))}</p>${can() ? nameForm("families", f.id, "Not a family") : ""}</article>`;
      const own = named.filter((s) => s.family === f.id);
      return `<article class="sim-family" data-family="${esc(f.id)}"><h4>${esc(f.name)}</h4><p>${esc(f.line)}</p><p class="k">Open: ${esc(OPEN[f.open])}</p>${own.map((s) => setupHtml(s, named)).join("")}</article>`;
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
    const item = f.closest("[data-line-id], [data-setup], [data-family], li[data-trade]");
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
  function paint() {
    if (!el || !v) return;
    const at = spot();
    el.innerHTML = howCard() + setupsCard() + unfitCard() + neverCard();
    refocus(at);
  }

  async function answer(call, my) {
    if (writing) return false;
    writing = true;
    const r = await call().finally(() => { writing = false; });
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
    if (t.dataset.how) {
      const [kind, id, what] = t.dataset.how.split(":");
      const body = what === "merge" ? { into: el.querySelector(`[data-merge-to="${CSS.escape(id)}"]`).value } : {};
      return answer(() => API().howDo(sim.id, kind, id, what, body, API().newKey()), token);
    }
    if (t.dataset.point) {
      const li = t.closest("li[data-trade]");
      const to = t.dataset.point === "setup" ? li.querySelector("[data-point-to]").value : t.dataset.point;
      return answer(() => API().point(sim.id, li.dataset.round, li.dataset.trade, to, API().newKey()), token);
    }
  });
  document.addEventListener("submit", (e) => {
    const f = e.target;
    if (!el || !el.contains(f)) return;
    e.preventDefault();
    if (f.dataset.name) { const [kind, id] = f.dataset.name.split(":"); return answer(() => API().howDo(sim.id, kind, id, "name", { name: f.name.value }, API().newKey()), token); }
    if (f.dataset.rename) return answer(() => API().howDo(sim.id, "setups", f.dataset.rename, null, { name: f.name.value }, API().newKey()), token);
    if (f.dataset.line) {
      const id = f.dataset.line;
      return answer(() => API().howDo(sim.id, "lines", id, null, { words: f.words.value }, API().newKey()), token).then((ok) => { if (ok) { fixing = null; paint(); } });
    }
  });

  root.SimulatorHow = {
    // the cards of a simulation into box: nothing while the simulation has no trade with a story and no line
    async show(c, box) {
      const my = ++token;
      sim = c; el = box; reading = false; alert = ""; fixing = null;
      const r = await API().how(c.id);
      if (my !== token || !r.ok) return;
      v = r.data;
      const any = v.lines.length || v.setups.length || v.unfit.length || v.new.length || v.passes;
      if (!any) { el.innerHTML = ""; return; }
      paint();
    },
    hide() { token++; el = null; },
    repaint: paint, // the stress test times one paint
  };
})(window);
