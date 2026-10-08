// Hot reload for local development. The server tells the page when an app file changes.
// css: swap the stylesheet in place. Anything else: reload the page (the address bar and the server keep the state).
// Only runs on localhost, and stays silent when the server has hot reload turned off.
(function () {
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || typeof EventSource === "undefined") return;
  let source = null, retry = 1000, stopped = false, wasOpen = false;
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
    // the stream is back after a drop: the server restarted itself (a change under cockpit/server, D85), so the page is
    // loaded again to run against the new code
    source.onopen = () => { retry = 1000; if (wasOpen) { stopped = true; source.close(); location.reload(); return; } wasOpen = true; };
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
  connect();
})();
