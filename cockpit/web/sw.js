// The service worker of the Nexus Cockpit: it makes the app installable and shows a small offline page.
// Network first for everything: every page, script and answer comes from the server while the server is reachable, so the
// app never runs stale code. Nothing under /api is ever kept. It keeps a copy of the offline page and what that page needs
// (OFFLINE below), refreshed each time the server sends them, and shows that page when a page cannot be loaded.
// A new VERSION drops the copies of before (activate). npm run build writes the bundled stylesheet's name and its own version.
const VERSION = "nexus-offline-v1";
const OFFLINE_PAGE = "/offline.html";
const OFFLINE = [OFFLINE_PAGE, "/style.css", "/icon.svg", "/fonts/geist-latin.woff2"];
const path = (url) => new URL(url, self.location.origin).pathname;

self.addEventListener("install", (event) => {
  // each file on its own: one that fails (a font that moved) never stops the worker from installing
  event.waitUntil(caches.open(VERSION).then((c) => Promise.all(OFFLINE.map((u) => c.add(new Request(u, { cache: "no-store" })).catch(() => null)))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {}); // the page's request starts while the worker wakes up
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return; // the server's answers and other sites: the browser alone
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const early = await event.preloadResponse;
        return early || (await fetch(req));
      } catch (e) {
        return (await caches.match(OFFLINE_PAGE)) || new Response("Nexus Cockpit is offline. The server cannot be reached.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      }
    })());
    return;
  }
  if (!OFFLINE.includes(url.pathname)) return; // every other file: straight from the server, as without a worker
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && !url.search) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(path(req.url), copy)).catch(() => {}); }
      return res;
    } catch (e) {
      const kept = await caches.match(url.pathname);
      if (kept) return kept;
      throw e;
    }
  })());
});
