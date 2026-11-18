"""The tray icon: the command that starts cockpit/tools/tray.ps1 for this server."""

import logging
import os
import subprocess
import sys

import shared

log = logging.getLogger("nexus")


TRAY_SCRIPT = os.path.join(shared.COCKPIT_DIR, "tools", "tray.ps1")


def tray_command(port=None, python=None):
    """The command that starts the icon beside the Windows clock (tools/tray.ps1). A short lived PowerShell starts it with
    Start-Process, so the icon is not in the server's process tree: it outlives a restart or a stop and turns red then."""
    port = int(port or shared.PORT)
    python = python or sys.executable
    inner = (
        f'-NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File "{TRAY_SCRIPT}" '
        f'-Port {port} -Python "{python}"'
    )
    launch = (
        "Start-Process -FilePath powershell.exe -WindowStyle Hidden -ArgumentList '"
        + inner.replace("'", "''")
        + "'"
    )
    return ["powershell", "-NoProfile", "-NonInteractive", "-Command", launch]


def start_tray():
    """2026-11-06: the server's icon, by the server that does the work. A second icon sees the first one's mutex and ends.
    Windows only, never for a test or probe server (NEXUS_WARM=0), NEXUS_TRAY=0 turns it off."""
    if (
        os.name != "nt"
        or os.environ.get("NEXUS_TRAY") == "0"
        or not os.path.isfile(TRAY_SCRIPT)
    ):
        return False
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
