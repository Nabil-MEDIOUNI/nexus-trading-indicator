"""The tray icon: the command that starts cockpit/tools/tray.ps1 for this server, and its keeper. Block I: if the icon dies,
the server starts it again within a minute, unless Nabil closed it from its menu. Then it stays closed until the server
next starts."""

import logging
import os
import subprocess
import sys
import threading

import shared

log = logging.getLogger("nexus")


TRAY_SCRIPT = os.path.join(shared.COCKPIT_DIR, "tools", "tray.ps1")
EVERY_S = 30  # the keeper's check: a dead icon is back within a minute
_keeper = None


def mutex_name(port=None):
    """The icon's own mutex (tray.ps1): a second copy sees it and ends, and the keeper sees the icon alive by it."""
    return f"Local\\NexusCockpitTray-{int(port or shared.PORT)}"


def closed_flag(port=None):
    """The file the icon writes when Nabil closes it from its menu. The server removes it when it starts."""
    return os.path.join(
        shared.JOURNAL_DIR, f"tray-closed-{int(port or shared.PORT)}.flag"
    )


# CREATE_NO_WINDOW and a process group of its own: the icon's PowerShell has no console at all. Start-Process with
# -WindowStyle Hidden is not enough on Windows 11: with Windows Terminal as the default terminal (the system's own choice
# when none is set) a console program gets a visible Terminal window, blank for as long as it runs, the icon's forever
# (2026-12-09, the trader: "a powershell opens and stays blank out of nowhere")
NO_WINDOW = 0x08000000 | 0x00000200
LAUNCHER = (
    "import subprocess, sys; "
    f"subprocess.Popen(sys.argv[1:], creationflags={NO_WINDOW}, close_fds=True, "
    "stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)"
)


def tray_command(port=None, python=None, closed=None):
    """The command that starts the icon beside the Windows clock (tools/tray.ps1). A short lived Python starts it with no
    console window and ends, so the icon is not in the server's process tree: it outlives a restart or a stop and turns
    red then."""
    port = int(port or shared.PORT)
    python = python or sys.executable
    closed = closed or closed_flag(port)
    icon = [
        "powershell.exe", "-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden",
        "-File", TRAY_SCRIPT, "-Port", str(port), "-Python", python, "-ClosedFlag", closed,
    ]  # fmt: skip
    return [python, "-c", LAUNCHER] + icon


def tray_alive(port=None):
    """Whether an icon runs for this port: its mutex exists. Windows only (False elsewhere)."""
    if os.name != "nt":
        return False
    import ctypes

    k32 = ctypes.windll.kernel32
    k32.OpenMutexW.restype = ctypes.c_void_p
    h = k32.OpenMutexW(0x00100000, False, mutex_name(port))  # SYNCHRONIZE
    if not h:
        return False
    k32.CloseHandle(ctypes.c_void_p(h))
    return True


def enabled():
    """The icon is the trader's desk's only: its port (NEXUS_PORT, 1111 by default, as tools/background.py starts it) and its
    own data. A probe server (another port, a copy of the data in NEXUS_JOURNAL_DIR) never starts one, so its stop never
    shows "The server stopped" (2026-12-09)."""
    return (
        os.name == "nt"
        and os.environ.get("NEXUS_TRAY") != "0"
        and not os.environ.get("NEXUS_JOURNAL_DIR")
        and int(shared.PORT) == int(os.environ.get("NEXUS_PORT") or 1111)
        and os.path.isfile(TRAY_SCRIPT)
    )


def launch():
    try:
        subprocess.Popen(
            tray_command(),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return True
    except OSError as e:
        log.warning("the tray icon could not start: %s", e)
        return False


def keep_once(alive=tray_alive, start=launch, flag=None):
    """One check of the keeper: an icon that is gone is started again, unless Nabil closed it. Returns whether it started
    one."""
    if alive() or os.path.exists(flag or closed_flag()):
        return False
    log.info("the tray icon was gone: started it again")
    return start()


class Keeper(threading.Thread):
    def __init__(self, every=EVERY_S, **kw):
        super().__init__(daemon=True, name="tray-keeper")
        self.every, self.kw = every, kw
        self.halt = threading.Event()

    def run(self):
        while not self.halt.wait(self.every):
            try:
                keep_once(**self.kw)
            except Exception as e:  # noqa: BLE001 - the keeper never ends the server
                log.debug("the tray keeper: %s", e)


def start_tray():
    """2026-11-06: the server's icon, by the server that does the work. A second icon sees the first one's mutex and ends.
    Windows only, never for a test or probe server (NEXUS_WARM=0), NEXUS_TRAY=0 turns it off. A start of the server
    forgets that Nabil closed the icon, and keeps it alive from then on."""
    global _keeper
    if not enabled():
        return False
    try:
        os.remove(closed_flag())
    except OSError:
        pass
    ok = launch()
    if _keeper is None:
        _keeper = Keeper()
        _keeper.start()
    return ok
