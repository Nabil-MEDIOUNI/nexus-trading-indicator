// Reviews, the flags of Claude's: the link, the dialog, its filters and its actions.
// One part of Reviews (reviews-view.js names every part). The parts share the object ReviewsParts (RV here): the page's
// state lives on it, and each part puts on it what the other parts use.
(function (RV) {
  const { berlin, esc, api, current, paintDetail, hint, select } = RV;
  // ---- the flags of Claude's as a loop: by check, fixed with proof, checked again by Claude, their status in the talk
  let flagList = [];
  const FLAG_SAY = { open: "open", fixed: "fixed, not checked yet", confirmed: "fixed, Claude confirmed", "still there": "still there", "not a bug": "not a bug", withdrawn: "withdrawn" };
  const FLAG_PILL = { open: "warn", fixed: "run", confirmed: "win", "still there": "loss", "not a bug": "", withdrawn: "" };
  const flagOf = (tradeId, text) => flagList.find((f) => f.trade === tradeId && f.text === text);
  // what each state means, on hover (the trader, 2026-10-13: "what's fixed, Claude agrees vs fixed, to check?")
  const FLAG_WHY = { open: "Nobody has fixed it yet.", fixed: "The code was changed and a test proves the change. Claude has not read this trade again yet: press Check again.", confirmed: "Claude read this trade again with the new code and the flag is gone.", "still there": "Claude read this trade again with the new code and the flag still holds. It is fed to Claude again as a known miss.", "not a bug": "You said the system read it right.", withdrawn: "The message that raised it was deleted." };
  const flagBadge = (f) => f ? ` <span class="pill sm ${FLAG_PILL[f.status] || ""}" data-flag-status="${esc(f.status)}" data-tip="${esc(FLAG_WHY[f.status] || "")}">${esc(FLAG_SAY[f.status] || f.status)}</span>` : "";
  function loadFlags() {
    return api("GET", "/api/reviews/flags").then((d) => { flagList = d.flags || []; paintFlagsLink(); if (current()) { const sc = $("reviewDetail").scrollTop; paintDetail(); $("reviewDetail").scrollTop = sc; } }, () => { /* an older server: no flags yet */ });
  }
  function paintFlagsLink() {
    const open = flagList.filter((f) => f.status === "open" || f.status === "still there").length; // a fixed one waits for its check, it is not open
    $("reviewFlagsLink").textContent = `System fixes${open ? ` (${open} open)` : ""}`;
  }
  // the dialog's own state: the filters and the page, kept while the page is open
  const flagView = { state: "open", group: "", coin: "", q: "", page: 0 };
  const FLAG_PAGE = 8;
  const FLAG_ORDER = { open: 0, "still there": 1, fixed: 2, confirmed: 3, "not a bug": 4 };
  const FLAG_IN = { open: ["open", "still there"], fixed: ["fixed"], done: ["confirmed", "not a bug"] };
  const groupSay = (g) => (g === "fvg" ? "FVG" : g[0].toUpperCase() + g.slice(1));
  function shownFlags() {
    const q = flagView.q.trim().toLowerCase();
    return flagList
      .filter((f) => f.status !== "withdrawn")
      .filter((f) => !flagView.state || FLAG_IN[flagView.state].includes(f.status))
      .filter((f) => !flagView.group || f.group === flagView.group)
      .filter((f) => !flagView.coin || f.coin === flagView.coin)
      .filter((f) => !q || [f.text, f.fix, f.checked, f.reason, f.coin].some((x) => x && String(x).toLowerCase().includes(q)))
      .sort((a, b) => (FLAG_ORDER[a.status] ?? 9) - (FLAG_ORDER[b.status] ?? 9) || String(b.at).localeCompare(String(a.at)));
  }
  function flagItem(f) {
    const trade = f.gone ? `<span class="k">a deleted trade</span>` : `<button type="button" class="review-link" data-flag-trade="${esc(f.trade)}">${esc(f.coin || "")} ${f.side === 1 ? "buy" : "sell"}, ${f.entryTime ? berlin.format(new Date(f.entryTime)) : ""}</button>`;
    const said = f.checked ? `<p class="k">Claude: ${esc(f.checked)}</p>` : f.reason ? `<p class="k">Why not a bug: ${esc(f.reason)}</p>` : f.fix ? `<p class="k">Fix: ${esc(f.fix)}</p>` : "";
    const acts = f.gone ? "" : f.status === "not a bug" || f.status === "confirmed" ? `<button type="button" class="btn ghost sm" data-flag-reopen="${esc(f.id)}">Open again</button>`
      : `<button type="button" class="btn ghost sm" data-flag-check="${esc(f.id)}">Check again</button><button type="button" class="btn ghost sm" data-flag-nobug="${esc(f.id)}">Not a bug</button>`;
    return `<li data-flag="${esc(f.id)}"><div class="review-flag-head"><span class="review-flag-group">${esc(groupSay(f.group))}</span>${trade} <span class="clock">${esc(String(f.clock || "").slice(-5))}</span>${flagBadge(f)}</div><p>${esc(f.text)}</p>${said}<div class="review-flag-acts">${acts}</div></li>`;
  }
  function paintFlags() {
    const live = flagList.filter((f) => f.status !== "withdrawn");
    const n = (k) => live.filter((f) => FLAG_IN[k].includes(f.status)).length;
    $("reviewFlagsSum").textContent = `${n("open")} open, ${n("fixed")} to check, ${n("done")} done`;
    for (const b of $("reviewFlagsState").querySelectorAll("button")) {
      const k = b.dataset.fstate;
      b.setAttribute("aria-pressed", String(k === flagView.state));
      b.textContent = `${{ open: "Open", fixed: "To check", done: "Done", "": "All" }[k]} ${k ? n(k) : live.length}`;
    }
    const opts = (el, all, values, say) => { const now = el.value; el.innerHTML = `<option value="">${all}</option>` + values.map((v) => `<option value="${esc(v)}">${esc(say(v))}</option>`).join(""); el.value = values.includes(now) ? now : ""; };
    opts($("reviewFlagsGroup"), "Every check", [...new Set(live.map((f) => f.group))].sort(), groupSay);
    opts($("reviewFlagsCoin"), "Every coin", [...new Set(live.map((f) => f.coin).filter(Boolean))].sort(), (v) => v);
    flagView.group = $("reviewFlagsGroup").value; flagView.coin = $("reviewFlagsCoin").value;
    const list = shownFlags(), pages = Math.max(1, Math.ceil(list.length / FLAG_PAGE));
    flagView.page = Math.min(flagView.page, pages - 1);
    const from = flagView.page * FLAG_PAGE, page = list.slice(from, from + FLAG_PAGE);
    $("reviewFlagsBody").innerHTML = page.length ? `<ul class="review-flaglist">${page.map(flagItem).join("")}</ul>`
      : `<p class="k review-flags-none">${live.length ? "No flag matches these filters." : "No flags. Claude has not found the system reading a trade wrong."}</p>`;
    $("reviewFlagsShown").textContent = list.length ? `${from + 1} to ${from + page.length} of ${list.length}` : "";
    $("reviewFlagsPages").innerHTML = pages < 2 ? "" : `<button type="button" class="btn" data-fpage="${flagView.page - 1}" ${flagView.page ? "" : "disabled"} aria-label="Previous page">Previous</button>`
      + Array.from({ length: pages }, (_, k) => `<button type="button" class="btn" data-fpage="${k}" ${k === flagView.page ? 'aria-current="page"' : ""} aria-label="Page ${k + 1}">${k + 1}</button>`).join("")
      + `<button type="button" class="btn" data-fpage="${flagView.page + 1}" ${flagView.page < pages - 1 ? "" : "disabled"} aria-label="Next page">Next</button>`;
  }
  $("reviewFlagsState").addEventListener("click", (e) => { const b = e.target.closest("[data-fstate]"); if (!b) return; flagView.state = b.dataset.fstate; flagView.page = 0; paintFlags(); });
  $("reviewFlagsGroup").addEventListener("change", () => { flagView.group = $("reviewFlagsGroup").value; flagView.page = 0; paintFlags(); });
  $("reviewFlagsCoin").addEventListener("change", () => { flagView.coin = $("reviewFlagsCoin").value; flagView.page = 0; paintFlags(); });
  $("reviewFlagsSearch").addEventListener("input", () => { flagView.q = $("reviewFlagsSearch").value; flagView.page = 0; paintFlags(); });
  $("reviewFlagsPages").addEventListener("click", (e) => { const b = e.target.closest("[data-fpage]"); if (!b || b.disabled) return; flagView.page = Number(b.dataset.fpage); paintFlags(); $("reviewFlagsBody").scrollTop = 0; });
  async function flagAction(path, body, busy) {
    if (busy) { busy.disabled = true; busy.textContent = path.endsWith("check") ? "Claude is reading the trade" : "Saving"; }
    try { await api("POST", path, body); } catch (e) { hint(e.message); }
    await loadFlags(); paintFlags();
  }
  $("reviewFlagsLink").addEventListener("click", async () => { await loadFlags(); paintFlags(); if (!flagList.some((f) => FLAG_IN.open.includes(f.status)) && flagView.state === "open") { flagView.state = ""; paintFlags(); } // nothing open: all of them
    $("reviewFlags").showModal(); $("reviewFlagsClose").focus({ preventScroll: true }); $("reviewFlagsBody").scrollTop = 0; });
  $("reviewFlagsClose").addEventListener("click", () => $("reviewFlags").close());
  $("reviewFlagsBody").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.flagTrade) { $("reviewFlags").close(); select(b.dataset.flagTrade); }
    else if (b.dataset.flagCheck) flagAction("/api/reviews/flags/check", { id: b.dataset.flagCheck }, b);
    else if (b.dataset.flagReopen) flagAction("/api/reviews/flags/open", { ids: [b.dataset.flagReopen] }, b);
    else if (b.dataset.flagNobug) {
      const li = b.closest("li"); if (li.querySelector(".review-flag-why")) return;
      li.querySelector(".review-flag-acts").insertAdjacentHTML("afterend", `<div class="review-flag-why"><label for="reviewFlagWhy">Why is it not a bug?</label><input id="reviewFlagWhy" type="text" maxlength="300"><button type="button" class="btn sm danger" data-flag-nobug-yes="${esc(b.dataset.flagNobug)}">Not a bug</button><button type="button" class="btn ghost sm" data-flag-nobug-no>Keep it open</button></div>`);
      $("reviewFlagWhy").focus();
    } else if (b.dataset.flagNobugYes) {
      const why = $("reviewFlagWhy").value.trim(); if (!why) { $("reviewFlagWhy").focus(); hint("Say why it is not a bug."); return; }
      flagAction("/api/reviews/flags/not-a-bug", { ids: [b.dataset.flagNobugYes], reason: why }, b);
    } else if (b.hasAttribute("data-flag-nobug-no")) b.closest(".review-flag-why").remove();
  });
  Object.assign(RV, { flagOf, flagBadge, loadFlags });
})(ReviewsParts);
