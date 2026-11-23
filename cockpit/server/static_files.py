"""The page's files: where they are served from, the hot reload that tells the browser a file changed, and whether
the server's code on disk is newer than the code running."""

import os
import sys
import threading
import time

import clock

import http_utils
import shared


# Hot reload: the browser listens on /api/dev/reload and is told when a page or engine file changes.
# Set NEXUS_DEV_RELOAD=0 to turn it off (the test servers do). WATCH_DIRS can be changed by tests.
WATCH_DIRS = [shared.WEB_DIR, shared.ENGINE_DIR]
WATCH_EXT = (".html", ".css", ".js")
WATCH_SKIP = {"fonts", "node_modules"}


def static_root():
    """The folder the page is served from: the built bundle in production, the sources otherwise."""
    if shared.prod_enabled() and os.path.isfile(
        os.path.join(shared.DIST_DIR, "index.html")
    ):
        return shared.DIST_DIR
    return shared.WEB_DIR


def dev_reload_enabled():
    return os.environ.get("NEXUS_DEV_RELOAD", "1") != "0" and not shared.prod_enabled()


_snap_cache = {"dir": None, "at": 0.0, "snap": {}}
_snap_lock = threading.Lock()


def shared_snapshot():
    """watch_snapshot, but at most twice a second however many browser tabs are listening."""
    with _snap_lock:
        now = time.monotonic()
        key = tuple(WATCH_DIRS)
        if _snap_cache["dir"] != key or now - _snap_cache["at"] > 0.4:
            _snap_cache.update(dir=key, at=now, snap=watch_snapshot())
        return _snap_cache["snap"]


def watch_snapshot():
    """Modification time of every page and engine file, keyed by path."""
    snap = {}
    for base in WATCH_DIRS:
        for root, dirs, files in os.walk(base):
            dirs[:] = [d for d in dirs if d not in WATCH_SKIP and not d.startswith(".")]
            for name in files:
                if name.endswith(WATCH_EXT):
                    full = os.path.join(root, name)
                    try:
                        snap[full] = os.stat(full).st_mtime_ns
                    except OSError:
                        pass  # the file was replaced while saving
    return snap


def changed_kind(old, new):
    """'css' when only stylesheets changed, 'reload' when anything else did, None when nothing did."""
    diff = [k for k in set(old) | set(new) if old.get(k) != new.get(k)]
    if not diff:
        return None
    return "css" if all(k.endswith(".css") for k in diff) else "reload"


def code_version():
    """Whether the server's code on disk is newer than the code running: a change of cockpit/server needs a restart, and the
    page says so instead of quietly showing old behaviour (2026-10-06)."""
    here = os.path.dirname(os.path.abspath(__file__))
    changed = max(
        os.path.getmtime(os.path.join(here, f))
        for f in os.listdir(here)
        if f.endswith(".py")
    )
    return {
        "started": int(shared.STARTED * 1000),
        "changed": int(changed * 1000),
        "stale": changed > shared.STARTED + 1,
        "background": "--background"
        in sys.argv,  # npm run background:status tells the two apart
        # the page connects to the hot reload stream only when it is on: a stream asked of a server without it is a 404
        # in the console of every page (2026-12-09)
        "devReload": dev_reload_enabled(),
    }


class StaticRoutes:
    """The handler's file answers: a file with its cache headers, the page's files, the hot reload stream.
    server.AppHandler inherits it."""

    # ---- files

    def _send_file(self, full, cache=None):
        status, headers, body = http_utils.file_response(
            full, self.headers, self.command, cache
        )
        self._send(status, headers, body)

    def serve_static(self, url_path):
        root = static_root()
        if root == shared.WEB_DIR and url_path.startswith("/engine/"):
            root, url_path = shared.ENGINE_DIR, url_path[len("/engine") :]
        full = http_utils.resolve_static(root, url_path)
        if full is None:
            # an address of nothing that reads as a page (no file's extension in its last part): the app at that
            # address, answered 404, and the app says so with the way home (docs/simulator-design.md, decision 57). A
            # missing file stays a short 404
            if "." not in url_path.rsplit("/", 1)[-1] and self.serve_not_found_page():
                return
            self._json(404, {"error": "not found", "code": "not_found"})
            return
        self._send_file(full)

    def serve_not_found_page(self):
        """The app, answered 404: it says the address leads nowhere, with the way home. False when it cannot be read."""
        page = http_utils.resolve_static(static_root(), "/index.html")
        if not page:
            return False
        status, headers, body = http_utils.file_response(page, {}, self.command, None)
        if status != 200:
            return False
        self._send(404, {**headers, "Cache-Control": "no-store"}, body)
        return True

    def serve_dev_reload(self):
        """Server-sent events: one 'reload' or 'css' event whenever an app file changes. Ends when the browser leaves."""
        if not dev_reload_enabled():
            self._json(404, {"error": "hot reload is off", "code": "not_found"})
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        seen, quiet = watch_snapshot(), 0
        try:
            self.wfile.write(b": connected\n\n")
            self.wfile.flush()
            while True:
                time.sleep(0.5)
                now = shared_snapshot()
                kind = changed_kind(seen, now)
                if kind:
                    seen, quiet = now, 0
                    self.wfile.write(
                        f"event: {kind}\ndata: {clock.now_ms()}\n\n".encode()
                    )
                    self.wfile.flush()
                else:
                    quiet += 1
                    if (
                        quiet % 30 == 0
                    ):  # a comment every 15 seconds keeps the connection alive
                        self.wfile.write(b": ping\n\n")
                        self.wfile.flush()
        except OSError:
            pass  # the browser closed the page
