// The shell's helpers (D93): one tooltip layer above the page and the killzone now in the top bar.
(function () {
  const $ = (id) => document.getElementById(id);

  // ---- one tooltip layer: a [data-tip] element's words, placed inside the window (below its element, above when there is no
  // room, to the right for the drawing toolbar), never cut by a panel that hides its overflow (the CSS tooltips were)
  const layer = $("tipLayer");
  let cur = null, timer = 0, leave = 0;
  function hide() { clearTimeout(timer); if (layer) layer.hidden = true; }
  function place(el) {
    const text = el && el.isConnected && el.getAttribute("data-tip");
    if (!layer || !text) { hide(); return; }
    layer.textContent = text; layer.hidden = false; layer.style.left = "0px"; layer.style.top = "0px";
    layer.classList.toggle("held", el.classList.contains("info-i")); // an info tip can be hovered and read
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
    if (layer && layer.contains(e.target)) { clearTimeout(leave); return; } // D156: on the tip itself it stays
    const el = e.target.closest ? e.target.closest("[data-tip]") : null;
    if (el === cur) { clearTimeout(leave); return; } // back on its element: it stays
    if (!el) return; // off the element: the leave timer decides (a second for an info tip), so the pointer can reach the tip
    clearTimeout(leave); cur = el; hide();
    timer = setTimeout(() => place(el), 300);
  });
  // D156: a tooltip stays long enough to read: it waits 250 ms before it goes, and an info tip (.info-i) stays while the pointer
  // is on the tip itself, so a longer text can be read in peace
  document.addEventListener("pointerout", (e) => {
    if (!cur || (e.relatedTarget && (cur.contains(e.relatedTarget) || (layer && layer.contains(e.relatedTarget))))) return;
    const was = cur; clearTimeout(leave);
    leave = setTimeout(() => { if (cur === was && !(layer && layer.matches(":hover"))) { cur = null; hide(); } }, was.classList.contains("info-i") ? 1000 : 250); // an info tip stays a second
  });
  if (layer) layer.addEventListener("pointerleave", () => { cur = null; hide(); });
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

// D154: the top bar's real height (it wraps to two lines on a phone) for every layout that sits under it: the rail, Live's card
(function () {
  const bar = document.querySelector(".topbar"); if (!bar) return;
  const set = () => document.documentElement.style.setProperty("--topbar-h", Math.round(bar.getBoundingClientRect().height) + "px");
  set();
  if (window.ResizeObserver) new ResizeObserver(set).observe(bar); else window.addEventListener("resize", set);
})();

// D157, the trader: "something says prices idle, I don't know what that means, nor the dot". The chip says whether the prices
// on screen are live from Kraken, in plain words; with no live price on screen it is not shown at all.
(function () {
  const SAY = { live: ["on", "Live prices", "Prices come live from Kraken"], polling: ["warn", "Prices every 5 s", "Kraken's live feed is down: prices are asked every 5 seconds"], reconnecting: ["warn", "Reconnecting", "The live feed from Kraken dropped: reconnecting"], connecting: ["busy", "Connecting", "Connecting to Kraken's live prices"] };
  function paint(state) {
    const chip = document.getElementById("liveChip"); if (!chip) return;
    const s = SAY[state];
    chip.hidden = !s; if (!s) return;
    document.getElementById("liveDot").className = "dot " + s[0] + (s[0] === "busy" ? " pulse" : "");
    document.getElementById("liveStatus").textContent = s[1];
    chip.dataset.tip = s[2];
  }
  window.addEventListener("nexus:feeds", (e) => paint(e.detail && e.detail.state));
  const first = () => paint(typeof KrakenFeed !== "undefined" ? KrakenFeed.state : "off");
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", first); else first();
})();

