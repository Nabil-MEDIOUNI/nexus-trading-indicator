// The lab's panel on the Chart page (LAB.md, research/lab): a quick page for one question of the lab, on the Cockpit's
// own chart, its indicators and its replay. It opens only with ?lab=<sheet> in the address, for example
// /chart/SOL/5m?at=2022-01-03T01:00Z&from=2022-01-02T23:00Z&cut=2022-01-03T22:59Z&lab=3.1-examples&n=21. The replay
// opens at the Asia open and moves forward and back inside the example's Berlin day only. The panel says what the example is (a clear case, a near miss, a hard
// case, in the plan's order) and what the map read. The panel asks the sheet's question, saves the trader's yes or no with his why (/api/lab/answers),
// and opens the next example. Without ?lab nothing here runs, and the chart is as it always is.
(function (root) {
  "use strict";
  const q = new URLSearchParams(location.search), SHEET = q.get("lab");
  if (!SHEET || !/^\/chart\//.test(location.pathname)) return;
  root.NexusLab = { sheet: SHEET };
  const $ = (id) => document.getElementById(id), MIN = 60000;
  const text = (s) => (typeof plainText === "function" ? plainText(s) : s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + "Z";
  const day = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Berlin" });
  const KIND = { clear: "Clear case", "near miss": "Near miss", hard: "Hard case" };
  const kindOf = (e) => `${KIND[e.kind] || e.kind}${e.kindN ? ` ${e.kindN} of ${e.kindOf}` : ""}`;
  const EMPTY = { none: { icon: "chart", title: "This sheet is not made yet", text: "The lab makes it first. Reload this page once it says so." } };

  // the replay opens at the Asia open and moves freely inside the example's Berlin day, 00:00 to 23:59, forward and back
  // (2026-12-13, the trader: "block the replay not to go longer than the day itself, so start and end of it")
  const addressOf = (e) => Number.isFinite(e.dayStart) && Number.isFinite(e.dayEnd)
    ? `/chart/${e.coin}/5m?at=${iso(Number.isFinite(e.asiaFrom) ? e.asiaFrom : e.dayStart)}&from=${iso(e.dayStart)}&cut=${iso(e.dayEnd - MIN)}&lab=${encodeURIComponent(SHEET)}&n=${e.n}`
    : `/chart/${e.coin}/5m?at=${iso(e.cut - MIN)}&cut=${iso(e.cut - MIN)}&lab=${encodeURIComponent(SHEET)}&n=${e.n}`;
  let sheet = null, answers = {}, cur = null, pick = null;

  function paint() {
    const box = $("cvPanelLab"); if (!box) return;
    if (!sheet) { box.innerHTML = typeof emptyState === "function" ? emptyState(EMPTY.none) : esc(EMPTY.none.title); return; }
    const list = sheet.examples, done = list.filter((e) => answers[e.id]).length, a = answers[cur.id];
    const said = a ? `Saved: ${a.answer}.` : "";
    box.innerHTML = `
      <div class="cv-panel-head"><h3 id="labTitle" tabindex="-1">${esc(text(`Is this ${/^[AEIOU]/.test(cur.setupName) ? "an" : "a"} ${cur.setupName}?`))}</h3><span class="k">${cur.n} of ${list.length}</span></div>
      <p class="lab-kind"><span class="pill">${esc(text(kindOf(cur)))}</span></p>
      <p class="lab-facts">${esc(text(`${cur.coin}, ${day(cur.date)}.`))}</p>
      ${cur.reading ? `<p class="lab-reading">${esc(text(cur.reading))}</p>` : ""}
      <p class="lab-facts lab-replay">${esc(text(cur.asiaFromBerlin ? `The replay opens at the Asia open, ${cur.asiaFromBerlin}, and moves forward and back inside the day, 00:00 to 23:59, Berlin time.` : `The chart stops at ${cur.cutBerlin}, Berlin time.`))}</p>
      <div class="lab-answer" role="group" aria-label="Your answer">${[["yes", "Yes", "i-check"], ["no", "No", "i-x"]].map(([v, w, ic]) => `<button type="button" class="btn${pick === v ? " primary" : ""}" data-lab-answer="${v}" aria-pressed="${pick === v}"><svg class="ic" aria-hidden="true" focusable="false"><use href="#${ic}"/></svg>${w}</button>`).join("")}</div>
      <label class="lab-why-label" for="labWhy">Why, in your words</label>
      <textarea id="labWhy" rows="4" spellcheck="true">${esc(a ? a.why : "")}</textarea>
      <div class="lab-bar"><button type="button" class="btn primary" id="labSave" ${pick ? "" : "disabled"}><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-check"/></svg>Save and open the next</button></div>
      <p class="lab-said" id="labSaid" role="status">${esc(text(said))}</p>
      <h3 class="lab-list-title">The examples, ${done} of ${list.length} answered</h3>
      <ol class="lab-list">${list.map((e) => { const x = answers[e.id]; return `<li${e.id === cur.id ? ' aria-current="true"' : ""}><a href="${esc(addressOf(e))}">${esc(text(`${e.n}. ${e.setupName}, ${kindOf(e)}, ${e.coin}`))}</a><span class="k">${x ? esc(x.answer) : "not yet"}</span></li>`; }).join("")}</ol>`;
  }

  async function save() {
    const why = $("labWhy").value, btn = $("labSave");
    btn.disabled = true;
    try {
      const r = await fetch("/api/lab/answers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sheet: SHEET, id: cur.id, answer: pick, why }) });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error || "The answer was not saved.");
      answers = body.answers;
      const next = sheet.examples.find((e) => e.n > cur.n && !answers[e.id]) || sheet.examples.find((e) => !answers[e.id]);
      if (next) location.assign(addressOf(next));
      else { paint(); $("labSaid").textContent = text("Every example is answered. Thank you."); }
    } catch (err) {
      btn.disabled = false;
      $("labSaid").textContent = text(err.message || "The answer was not saved. Try again.");
    }
  }

  async function start() {
    const box = document.createElement("div");
    box.className = "cv-panel lab-panel"; box.id = "cvPanelLab"; box.setAttribute("role", "region"); box.setAttribute("aria-labelledby", "labTitle");
    const side = $("cvSide"); if (!side) return;
    side.appendChild(box);
    try {
      const [s, a] = await Promise.all([fetch(`/api/lab/sheet?name=${encodeURIComponent(SHEET)}`), fetch(`/api/lab/answers?sheet=${encodeURIComponent(SHEET)}`)]);
      sheet = s.ok ? await s.json() : null;
      answers = a.ok ? (await a.json()).answers : {};
    } catch (e) { sheet = null; }
    if (sheet) {
      const n = Number(q.get("n")) || 1;
      cur = sheet.examples.find((e) => e.n === n) || sheet.examples[0];
      pick = answers[cur.id] ? answers[cur.id].answer : null;
    }
    paint();
    box.addEventListener("click", (e) => {
      // an example of the list opens as a page of its own: the desk changes a page in place for its links (main.js), and the
      // chart's day and the panel would stay on the example before (2026-12-13, the trader: "the examples i submitted don't show")
      const link = e.target.closest(".lab-list a[href]");
      if (link && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) { e.preventDefault(); location.assign(link.href); return; }
      const b = e.target.closest("[data-lab-answer]");
      if (b) { pick = b.dataset.labAnswer; box.querySelectorAll("[data-lab-answer]").forEach((x) => { x.setAttribute("aria-pressed", String(x === b)); x.classList.toggle("primary", x === b); }); $("labSave").disabled = false; return; }
      if (e.target.closest("#labSave")) save();
    });
    if (root.ChartDesk) ChartDesk.showPanel("lab");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(window);
