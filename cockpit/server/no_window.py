"""No window for any program a console-less process starts (2026-12-09, the trader: "a powershell opens and stays blank out
of nowhere"). The background desk and the first load run under pythonw: no console. A console program they start (node for
the detector and the market map, taskkill, PowerShell) then gets a console of its own, and on Windows 11 with no default
terminal set Windows Terminal shows it, a blank window for as long as the program runs. Closing it ends the program: the
first load's map step "failed" again and again that way.

install() makes every subprocess started from such a process take CREATE_NO_WINDOW, unless it asked for a console or for
no console at all itself. A process that has a console (a server started in a terminal) is left alone: its programs share
that console and their output shows there. Every server area imports shared, which installs it, and so does the first load."""

import os
import subprocess

CREATE_NO_WINDOW = 0x08000000
_OWN_CONSOLE = (
    0x00000010 | 0x00000008
)  # CREATE_NEW_CONSOLE, DETACHED_PROCESS: the caller decided
_installed = False


def has_console():
    if os.name != "nt":
        return True
    try:
        import ctypes

        return bool(ctypes.windll.kernel32.GetConsoleWindow())
    except (AttributeError, OSError):
        return True


def flags(creationflags, console=None):
    """The flags a program is started with: CREATE_NO_WINDOW added when this process has no console."""
    console = has_console() if console is None else console
    if os.name != "nt" or console or creationflags & _OWN_CONSOLE:
        return creationflags
    return creationflags | CREATE_NO_WINDOW


def install():
    global _installed
    if _installed or os.name != "nt":
        return
    _installed = True
    original = subprocess.Popen.__init__

    def __init__(self, *args, **kwargs):
        # creationflags is Popen's 13th parameter: given by position (no caller here does) it is left as it is
        if len(args) < 13:
            kwargs["creationflags"] = flags(kwargs.get("creationflags", 0) or 0)
        original(self, *args, **kwargs)

    subprocess.Popen.__init__ = __init__
