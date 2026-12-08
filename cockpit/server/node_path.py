"""Where `node` is (block K). Windows starts the background server at logon with the logon's own PATH, which may not be
the one of a terminal. So the server looks node up once, when it starts, keeps its full path, and runs every tool with it:
the detector, the market map, the entry read and the first load's map builds.

The status reads it here (the tools row of /api/status): status() gives the path, the version and, when node is not
found, the fix. stopped() is the reason the desk is stopped, or None: the route hands it to desk_status.headline as
its "stopped" fact, so the page and the icon say "Stopped: node is not found..." with the fix."""

import os
import shutil
import subprocess
import threading

FIX = "node is not found. Install Node 22.13 or newer from nodejs.org, then start the server again"

_lock = threading.Lock()
_path = None
_looked = False
_version = None


def places(env=None):
    """Where node stands when it is not on the PATH: the installer's folder of every user and of this one, and the folder
    nvm for Windows links (NVM_SYMLINK)."""
    env = os.environ if env is None else env
    out = []
    for key, tail in (
        ("NVM_SYMLINK", ""),
        ("ProgramFiles", "nodejs"),
        ("LOCALAPPDATA", os.path.join("Programs", "nodejs")),
    ):
        base = env.get(key)
        if base:
            out.append(os.path.join(base, tail, "node.exe"))
    return out


def find(which=shutil.which, isfile=os.path.isfile, env=None):
    """The full path of node, or None: the PATH first, then the usual places."""
    got = which("node")
    if got:
        return os.path.abspath(got)
    for p in places(env):
        if isfile(p):
            return p
    return None


def look(force=False, **kw):
    """Looked up once: the server calls it when it starts. Returns the path, or None."""
    global _path, _looked, _version
    with _lock:
        if force or not _looked:
            _path, _looked, _version = find(**kw), True, None
        return _path


def node():
    """The first word of every node command: the full path once found, else "node" (the tool then fails as before, and
    the status says the fix)."""
    return look() or "node"


def version(run=subprocess.run):
    """node --version, read once (None when node is not found or does not answer)."""
    global _version
    p = look()
    if not p:
        return None
    if _version is None:
        try:
            r = run(
                [p, "--version"],
                capture_output=True,
                text=True,
                timeout=10,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            _version = (r.stdout or "").strip() or None
        except (OSError, subprocess.SubprocessError):
            _version = None
    return _version


def status():
    """The tools row's facts: {"path": str | None, "version": str | None, "fix": str | None}."""
    p = look()
    return {"path": p, "version": version() if p else None, "fix": None if p else FIX}


def stopped():
    """The reason the desk is stopped for node, or None when node was found."""
    return None if look() else FIX
