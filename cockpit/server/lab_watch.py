"""The lab's watch on live candles (research/lab/watch.js, LAB.md board line 3.5), started and kept by the trader's desk.

The desk starts it with its background work and checks it each minute: a watch that is gone, or that has not beaten for
three minutes, is started again. It runs with no window, reads the history read only and writes to the lab folder only.
Only on the trader's own desk (port 1111, its own data, the same rule as the tray icon) and only where the lab is in the
checkout: a probe or test server never starts one. NEXUS_LAB_WATCH=0 turns it off. The watch ends by itself once the
desk has not answered for ten minutes, so a desk stopped for good leaves nothing running."""

import json
import logging
import os
import subprocess
import threading

import node_path
import shared
from data_home import data_home

log = logging.getLogger("nexus")

EVERY_S = 60  # the keeper's check
STALE_MS = 180000  # a watch silent this long is started again (the watch's own lock takes it over then)
SCRIPT = os.path.join(
    os.path.dirname(shared.COCKPIT_DIR), "research", "lab", "watch.js"
)
_keeper = None


def lock_file():
    return data_home("lab", "watch", "runner.lock")


def enabled():
    return (
        os.environ.get("NEXUS_LAB_WATCH") != "0"
        and os.environ.get("NEXUS_WARM", "1") != "0"
        and not os.environ.get("NEXUS_JOURNAL_DIR")
        and int(shared.PORT) == int(os.environ.get("NEXUS_PORT") or 1111)
        and os.path.isfile(SCRIPT)
    )


def pid_alive(pid):
    if not pid:
        return False
    if os.name == "nt":
        import ctypes

        h = ctypes.windll.kernel32.OpenProcess(
            0x1000, False, int(pid)
        )  # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            return False
        code = ctypes.c_ulong()
        ctypes.windll.kernel32.GetExitCodeProcess(h, ctypes.byref(code))
        ctypes.windll.kernel32.CloseHandle(h)
        return code.value == 259  # STILL_ACTIVE
    try:
        os.kill(int(pid), 0)
        return True
    except OSError:
        return False


def running(now_ms, path=None, alive=pid_alive):
    """A watch is running: its lock names a live process that beat less than three minutes ago."""
    try:
        with open(path or lock_file(), encoding="utf-8") as f:
            lock = json.load(f)
    except (OSError, ValueError):
        return False
    return alive(lock.get("pid")) and now_ms - (lock.get("beat") or 0) < STALE_MS


def launch():
    try:
        subprocess.Popen(
            [node_path.node(), SCRIPT],
            cwd=os.path.dirname(shared.COCKPIT_DIR),
            env={**os.environ, "NEXUS_PORT": str(shared.PORT)},
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return True
    except OSError as e:
        log.warning("the lab's watch on live candles could not start: %s", e)
        return False


def keep_once(now_ms, is_running=running, start=launch):
    """One check: a watch that is not running is started. Returns whether it started one."""
    if is_running(now_ms):
        return False
    return start()


class Keeper(threading.Thread):
    def __init__(self, every=EVERY_S, clock=None, **kw):
        super().__init__(daemon=True, name="lab-watch-keeper")
        self.every, self.kw = every, kw
        self.clock = clock
        self.halt = threading.Event()

    def run(self):
        import clock

        now = self.clock or clock.now_ms
        while True:
            try:
                if keep_once(now(), **self.kw):
                    log.debug("the lab's watch on live candles started")
            except Exception as e:  # noqa: BLE001 - the keeper never ends the server
                log.debug("the lab's watch keeper: %s", e)
            if self.halt.wait(self.every):
                return


def start():
    """Started with the desk's background work. False when this desk does not run the watch."""
    global _keeper
    if not enabled():
        return False
    if _keeper is None:
        _keeper = Keeper()
        _keeper.start()
    return True
