// The shell's helpers (D93): one tooltip layer above the page and the killzone now in the top bar.
(function () {
  const $ = (id) => document.getElementById(id);

  // ---- one tooltip layer: a [data-tip] element's words, placed inside the window (below its element, above when there is no
  // room, to the right for the drawing toolbar), never cut by a panel that hides its overflow (the CSS tooltips were)
  const layer = $("tipLayer");
  let cur = null, timer = 0;
  function hide() { clearTimeout(timer); if (layer) layer.hidden = true; }
  function place(el) {
    const text = el && el.isConnected && el.getAttribute("data-tip");
    if (!layer || !text) { hide(); return; }
    layer.textContent = text; layer.hidden = false; layer.style.left = "0px"; layer.style.top = "0px";
    const r = el.getBoundingClientRect(), t = layer.getBoundingClientRect(), m = 8, vw = window.innerWidth, vh = window.innerHeight;
    let x, y;
    if (el.getAttribute("data-tip-align") === "right") {
      x = r.right + 8; y = r.top + r.height / 2 - t.height / 2;
      if (x + t.width > vw - m) x = r.left - 8 - t.width;
    } else {
      x = r.left + r.width / 2 - t.width / 2; y = r.bottom + 6;
      if (el.classList.contains("tip-up") || y + t.height > vh - m) y = r.top - 6 - t.height;
      if (y < m) y = r.bottom + 6;
    }
    layer.style.left = `${Math.round(Math.max(m, Math.min(vw - m - t.width, x)))}px`;
    layer.style.top = `${Math.round(Math.max(m, Math.min(vh - m - t.height, y)))}px`;
  }
  document.addEventListener("pointerover", (e) => {
    const el = e.target.closest ? e.target.closest("[data-tip]") : null;
    if (el === cur) return;
    cur = el; hide();
    if (el) timer = setTimeout(() => place(el), 300);
  });
  document.addEventListener("pointerout", (e) => { if (cur && !(e.relatedTarget && cur.contains(e.relatedTarget))) { cur = null; hide(); } });
  document.addEventListener("focusin", (e) => { const el = e.target.closest ? e.target.closest("[data-tip]") : null; if (el && el.matches(":focus-visible")) { cur = el; place(el); } });
  document.addEventListener("focusout", () => { cur = null; hide(); });
  document.addEventListener("pointerdown", hide, true);
  window.addEventListener("scroll", hide, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
  window.NexusTip = { place, hide };

  // ---- the killzone now: the one running and its time left, or the next one and when it starts (the trader trades by session)
  const pill = $("kzPill");
  function tick() {
    if (!pill || !window.NexusKillzones) return;
    const now = Date.now(), b = NexusKillzones.board(now), a = b.find((w) => w.status === "active"), n = b.find((w) => w.status === "upcoming");
    const t = a || n;
    pill.textContent = t ? `${t.name} ${t.countdownText}` : `London tomorrow ${NexusKillzones.board(now + 86400000)[0].startText}`;
    pill.classList.toggle("on", !!a);
    pill.setAttribute("aria-label", a ? `Killzone ${a.name} now, it ${a.countdownText}` : `No killzone now. ${pill.textContent}`);
  }
  tick(); setInterval(tick, 20000);
})();
