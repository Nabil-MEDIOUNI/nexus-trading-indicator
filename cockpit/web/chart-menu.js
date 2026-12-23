// The chart's right click menu as one shared piece (the trader, 22 Dec 2026: "leverage tree in the modal selection instead of
// opening new modal ... we can just hover over the list and it opens at the side"). chart-view.js says what is in it and what
// each row does. Here: how it is drawn, where it stands, its side lists, its keys, and when it goes.
//   const menu = ChartMenu.attach({ wrap, el, run(act, name) -> true keeps it open, home })
//   menu.open(items, x, y)   items: a function that gives the rows, so a change shows at once. x, y: the place inside wrap
//   menu.refresh()           the rows again, with the focus where it was
//   menu.close(), menu.isOpen, menu.field(act) opens the name field of a row
// A row is [act, words, helper, off, icon, more], null is a line between two groups. more, all of it optional:
//   side: () => rows         the row opens a list at its side: on hover, Right arrow, Enter, a click or a tap
//   worn: true or false      one of a choice, marked when it is the one in use. name: which one, given to run
//   bin: words               a small bin beside the row, its words said aloud. A click runs "bin" with the row's name
//   field: { label, most, value, say (a line under it), save(text) -> "" when done, a line that says why not, or null to go on typing }
//                            a click turns the row into a field in its place. Enter saves
// Escape and the Left arrow close one level at a time. A click outside, the wheel over the chart, a new size of the window and
// another page close all of it. chart-view.js closes it on a step of the replay and on another coin or timeframe.
const ChartMenu = (function () {
  const ENOUGH = 200; // px: a list this tall is worth opening under its row
  const GAP = 4, OPEN_MS = 120, LEAVE_MS = 350; // px between a menu and its list, the wait before a hover opens, the time to cross other rows on the way to an open list
  const icon = (id, cls) => `<svg class="ic ${cls}" aria-hidden="true" focusable="false">${id ? `<use href="#i-${id}"/>` : ""}</svg>`;
  function rowHtml([act, words, key, off, ic, more]) {
    const m = more || {}, radio = "worn" in m;
    const row = `<button type="button" class="cx-row" role="${radio ? "menuitemradio" : "menuitem"}"${radio ? ` aria-checked="${m.worn}"` : ""}${m.side ? ' aria-haspopup="menu" aria-expanded="false"' : ""} data-ctx="${act}"${m.name != null ? ` data-name="${escRaw(m.name)}"` : ""}${off ? " disabled" : ""}>${icon(ic, "cx-ic")}<span class="cx-words">${words}</span>${key ? `<span class="cx-key">${key}</span>` : ""}${m.side ? icon("back", "cx-go") : ""}</button>`;
    return m.bin ? `<div class="cx-line" role="none">${row}<button type="button" class="cx-bin" role="menuitem" tabindex="-1" data-ctx="bin" data-name="${escRaw(m.name)}" aria-label="${escRaw(m.bin)}">${icon("trash", "sm")}</button></div>` : row;
  }
  function attach({ wrap, el, run, home }) {
    const side = document.createElement("div");
    side.className = "cv-ctx cv-ctx-side"; side.id = el.id + "Side"; side.hidden = true; side.setAttribute("role", "menu"); el.after(side);
    let give = null, rows = [], sideRows = [], from = null, xy = [0, 0], timer = 0, naming = null; // from: the act of the row whose list is open. naming: the field in hand
    const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
    const rowOf = (act) => el.querySelector(`.cx-row[data-ctx="${act}"]`), specOf = (act, name) => (side.hidden ? rows : [...rows, ...sideRows]).find((r) => r && r[0] === act && (name == null || (r[5] && r[5].name === name)));
    // a menu longer than its room scrolls: an arrow on a fade at the cut edge says that more is there (23 Dec 2026)
    const edge = (way) => `<div class="cx-more cx-${way}" aria-hidden="true">${icon("down", "sm")}</div>`;
    const cut = (box) => { const more = box.scrollHeight - box.clientHeight > 1; box.classList.toggle("more-up", more && box.scrollTop > 1); box.classList.toggle("more-down", more && box.scrollTop < box.scrollHeight - box.clientHeight - 1); };
    const fill = (box, list) => { box.innerHTML = edge("up") + list.map((r) => (r ? rowHtml(r) : '<hr role="separator">')).join("") + edge("down"); cut(box); };
    for (const box of [el, side]) { box.addEventListener("scroll", () => cut(box), { passive: true }); new ResizeObserver(() => cut(box)).observe(box); }
    const clamp = (v, size, room) => Math.max(GAP, Math.min(v, room - size - GAP));
    const focusFirst = (box) => { const b = box.querySelector('[aria-checked="true"]') || box.querySelector(".cx-row:not(:disabled)"); if (b) b.focus(); };
    function place() { stand(); cut(el); cut(side); }
    function stand() {
      const W = wrap.clientWidth, H = wrap.clientHeight;
      el.style.left = clamp(xy[0], el.offsetWidth, W) + "px"; el.style.top = clamp(xy[1], el.offsetHeight, H) + "px";
      if (side.hidden) return;
      const row = rowOf(from), R = wrap.getBoundingClientRect(), r = row.getBoundingClientRect(), m = el.getBoundingClientRect();
      side.style.maxHeight = ""; const w = side.offsetWidth, h = side.offsetHeight, left = m.left - R.left, right = m.right - R.left, top = r.top - R.top, foot = r.bottom - R.top;
      const beside = right + GAP + w + GAP <= W ? right + GAP : left - GAP - w >= GAP ? left - GAP - w : null;
      if (beside != null) { side.style.left = beside + "px"; side.style.top = clamp(top - 7, h, H) + "px"; return; } // its first row on the line of the row it belongs to
      // no room at either side (a phone): under the row, with its own scroll, and over it only when the row is too near the foot
      const under = H - foot - 2 * GAP, over = top - 2 * GAP, down = h <= under || under >= ENOUGH || under >= over, tall = Math.min(h, down ? under : over);
      side.style.maxHeight = tall + "px"; side.style.left = clamp(left + 24, w, W) + "px"; side.style.top = (down ? foot + GAP : top - GAP - tall) + "px";
    }
    function closeSide(focus) {
      clearTimeout(timer); if (side.hidden) return;
      const row = rowOf(from); side.hidden = true; side.innerHTML = ""; sideRows = []; naming = null; from = null;
      if (row) { row.setAttribute("aria-expanded", "false"); if (focus) row.focus(); }
    }
    function openSide(act, focus) {
      clearTimeout(timer);
      if (from !== act) {
        const spec = rows.find((r) => r && r[0] === act), row = rowOf(act); if (!spec || !row || row.disabled) return;
        closeSide(); from = act; sideRows = spec[5].side(); fill(side, sideRows);
        side.setAttribute("aria-label", row.querySelector(".cx-words").textContent); side.hidden = false; side.scrollTop = 0; row.setAttribute("aria-expanded", "true"); place();
      }
      if (focus) focusFirst(side);
    }
    function close() {
      clearTimeout(timer); if (el.hidden) return;
      closeSide(); naming = null; el.hidden = true; el.innerHTML = ""; rows = []; give = null;
    }
    function open(items, x, y) {
      close(); give = items; rows = items(); xy = [x, y]; fill(el, rows); el.hidden = false; el.scrollTop = 0; place();
      const first = el.querySelector(".cx-row:not(:disabled)"); if (first) first.focus();
    }
    function refresh() {
      if (el.hidden) return;
      const a = document.activeElement, box = side.contains(a) || (!side.hidden && !el.contains(a)) ? side : el, at = a && a.dataset ? [a.dataset.ctx, a.dataset.name] : [], was = from, tops = [el.scrollTop, side.scrollTop], k = [...box.querySelectorAll(".cx-row")].findIndex((b) => b.dataset.name === at[1]);
      closeSide(); naming = null; rows = give(); fill(el, rows); place(); if (was) openSide(was);
      el.scrollTop = tops[0]; side.scrollTop = tops[1];
      const bs = [...box.querySelectorAll(".cx-row:not(:disabled)")], same = bs.find((b) => b.dataset.ctx === at[0] && b.dataset.name === at[1]); // the row in hand, or the one that took its place
      const to = same || bs[Math.max(0, Math.min(k, bs.length - 1))]; if (to) to.focus();
    }

    // ---- the field of a row
    function field(act) {
      const spec = specOf(act), box = sideRows.includes(spec) ? side : el, row = box.querySelector(`.cx-row[data-ctx="${act}"]`); if (!spec || !row) return;
      const f = spec[5].field, form = document.createElement("div"); form.className = "cx-field";
      form.innerHTML = `<div class="cx-line"><input type="text" id="cxName" maxlength="${f.most}" autocomplete="off" spellcheck="false" aria-label="${escRaw(f.label)}" placeholder="${escRaw(f.label)}" aria-describedby="${f.say ? "cxSay " : ""}cxWhy"><button type="button" class="cx-bin cx-ok" data-ctx="fieldok" aria-label="${escRaw(spec[1])}">${icon("check", "sm")}</button></div>${f.say ? `<p class="cx-say" id="cxSay">${f.say}</p>` : ""}<p class="cx-why" id="cxWhy" role="alert"></p>`;
      row.replaceWith(form); naming = { act, box, save: f.save, form }; const input = form.querySelector("input"); input.value = f.value || ""; place(); input.focus({ preventScroll: true }); input.select(); form.scrollIntoView({ block: "nearest" });
    }
    function endField() { // back to the row it was
      const { act, box } = naming; naming = null; fill(box, box === side ? sideRows : rows);
      place(); const b = box.querySelector(`.cx-row[data-ctx="${act}"]`); if (b) b.focus();
    }
    async function saveField() {
      const now = naming; if (!now || now.busy) return;
      const input = now.form.querySelector("input"), why = now.form.querySelector(".cx-why"); now.busy = true;
      const said = await now.save(input.value.trim()); now.busy = false;
      if (naming !== now) return; // closed meanwhile
      if (said === "") { close(); if (home) home.focus({ preventScroll: true }); return; }
      why.textContent = said || ""; input.setAttribute("aria-invalid", String(!!said)); place(); now.form.scrollIntoView({ block: "nearest" }); input.focus();
    }

    // ---- the pointer
    async function click(e) {
      const b = e.target.closest("button[data-ctx]"); if (!b || b.disabled) return;
      const act = b.dataset.ctx, name = b.dataset.name, spec = specOf(act, name), more = (spec && spec[5]) || {};
      if (act === "fieldok") { saveField(); return; }
      if (more.side) { openSide(act, true); return; }
      if (more.field) { field(act); return; }
      if (act !== "bin") close();
      run(act, name);
    }
    for (const box of [el, side]) box.addEventListener("click", click);
    const typing = () => !!naming && naming.form.querySelector("input").value.trim() !== ""; // a name half typed is never lost to a passing pointer
    el.addEventListener("pointerover", (e) => {
      if (e.pointerType === "touch") return; // a tap is a click
      const b = e.target.closest(".cx-row"); if (!b) return;
      const spec = specOf(b.dataset.ctx, b.dataset.name), has = spec && spec[5] && spec[5].side;
      if (b.dataset.ctx === from) { clearTimeout(timer); return; }
      if (typing()) return;
      if (has && !b.disabled) later(() => openSide(b.dataset.ctx), side.hidden ? OPEN_MS : LEAVE_MS); else if (!side.hidden) later(() => closeSide(side.contains(document.activeElement)), LEAVE_MS); else clearTimeout(timer);
    });
    el.addEventListener("pointerleave", () => clearTimeout(timer)); // over the gap, or away: nothing opens or closes
    side.addEventListener("pointerenter", () => clearTimeout(timer));
    el.addEventListener("scroll", () => { if (!side.hidden && !typing()) closeSide(side.contains(document.activeElement)); });

    // ---- the keys
    function key(e) {
      const box = side.contains(e.target) ? side : el, input = e.target.closest("input"), b = document.activeElement;
      if (input) { if (e.key === "Enter") { e.preventDefault(); saveField(); } return; }
      if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
      const bs = [...box.querySelectorAll(".cx-row:not(:disabled)")], bin = b.classList.contains("cx-bin"), at = bs.indexOf(bin ? b.previousElementSibling : b), take = (n) => { e.preventDefault(); if (n) n.focus(); };
      if (e.key === "ArrowDown" || e.key === "ArrowUp") take(bs[(at + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length]);
      else if (e.key === "Home" || e.key === "End") take(e.key === "Home" ? bs[0] : bs[bs.length - 1]);
      else if (e.key === "ArrowRight") { if (b.getAttribute("aria-haspopup")) { e.preventDefault(); openSide(b.dataset.ctx, true); } else take(!bin && b.nextElementSibling && b.nextElementSibling.classList.contains("cx-bin") ? b.nextElementSibling : null); }
      else if (e.key === "ArrowLeft") { if (bin) take(b.previousElementSibling); else { e.preventDefault(); if (box === side) closeSide(true); } }
      else if (e.key === "Tab") { e.preventDefault(); take(bs[(at + 1) % bs.length]); } // the focus never leaves an open menu
    }
    for (const box of [el, side]) box.addEventListener("keydown", key);
    // Escape shuts one level wherever the focus is, and does nothing more (22 Dec 2026: the same press ended the replay)
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || el.hidden || document.querySelector("dialog[open]")) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (naming) endField(); else if (!side.hidden) closeSide(true); else { close(); if (home) home.focus({ preventScroll: true }); }
    }, true);

    // ---- what closes all of it. A question asked over the menu (delete, replace) is not outside
    const outside = (e) => !el.hidden && !(e.target.closest && e.target.closest(".cv-ctx, dialog"));
    document.addEventListener("pointerdown", (e) => { if (outside(e)) close(); }, true);
    document.addEventListener("wheel", (e) => { if (outside(e)) close(); }, { capture: true, passive: true });
    window.addEventListener("resize", close); window.addEventListener("popstate", close);
    new ResizeObserver(() => { if (!wrap.getClientRects().length) close(); }).observe(wrap); // its page went
    return { open, close, refresh, field, get isOpen() { return !el.hidden; } };
  }
  return { attach };
})();
