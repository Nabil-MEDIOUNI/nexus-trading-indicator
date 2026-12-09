// Hot reload for local development. The server tells the page when an app file changes.
// css: swap the stylesheet in place. Anything else: reload the page (the address bar and the server keep the state).
// Only runs on localhost, and stays silent when the server has hot reload turned off.
(function () {
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || typeof EventSource === "undefined") return;
  let source = null, retry = 1000, stopped = false, wasOpen = false, born = null;
  // when the server started: the page reloads only for a server that is not the one it loaded from. A stream that drops and
  // comes back on the same server (the network changed, the computer woke up) reloads nothing (2026-11-12).
  const startedAt = () => fetch("/api/version", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((v) => (v && v.started) || null).catch(() => null);
  function swapCss() {
    document.querySelectorAll('link[rel="stylesheet"]').forEach((l) => {
      const href = l.getAttribute("href");
      if (!href || /^https?:/.test(href)) return;
      const next = l.cloneNode();
      next.href = href.replace(/([?&])hr=\d+&?/, "$1").replace(/[?&]$/, "") + (href.includes("?") ? "&" : "?") + "hr=" + Date.now();
      next.onload = () => requestAnimationFrame(() => l.remove()); // the old sheet stays until the new one is painted, so nothing flashes
      next.onerror = () => next.remove();
      l.after(next);
    });
  }
  function connect() {
    if (stopped) return;
    source = new EventSource("/api/dev/reload");
    window.__devReloadSource = source; // the tests cut the stream through it
    // the stream is back after a drop: the page is loaded again only when the server restarted itself (a change under
    // cockpit/server), so it runs against the new code. The same server: the page stays as it is.
    source.onopen = () => {
      retry = 1000;
      if (!wasOpen) { wasOpen = true; startedAt().then((t) => { born = t; }); return; }
      startedAt().then((t) => { if (stopped) return; if (t && born && t === born) return; if (!t) return; stopped = true; source.close(); location.reload(); });
    };
    source.addEventListener("css", swapCss);
    source.addEventListener("reload", () => location.reload());
    source.onerror = () => {
      source.close();
      // A 404 means hot reload is off, a dropped connection means the server restarted. Ask once more to tell them apart.
      fetch("/api/dev/reload", { method: "HEAD" }).catch(() => null).then((res) => {
        if (res && res.status === 404) { stopped = true; return; }
        setTimeout(connect, retry = Math.min(retry * 2, 10000));
      });
    };
  }
  window.addEventListener("beforeunload", () => { stopped = true; if (source) source.close(); });
  // a server with hot reload off says so: no stream is asked, so no 404 lands in the console (2026-12-09)
  fetch("/api/version", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((v) => {
    if (v && v.devReload === false) { stopped = true; return; }
    connect();
  });
})();
