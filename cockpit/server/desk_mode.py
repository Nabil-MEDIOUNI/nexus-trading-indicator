"""The desk without the Simulator (the trader, 21 Dec 2026): the Simulator and Search are hidden, and every page of a system
(Live, Reviews, Backtest, Forward, Accounts, Statistics, Improve) opens in one built in system, empty until a setup is
added. One switch in Settings (`simulator`, off by default) brings the Simulator back. A test server keeps the Simulator
by default (NEXUS_SIMULATOR=1, e2e/fixtures.js).

The desk system is a frame, not a simulation: it has no course, no days and no log. The system pages read the desk's own
data as they always did."""

import json

import settings_store

# its id has the shape of a course's id, so every page that reads /systems/<id>/ takes it as it is
DESK_ID = "c_nexusdesk"
DESK_NAME = "Nexus"
HOME = "/systems/" + DESK_ID + "/live"


def on():
    """True while the Simulator is hidden: the desk system is the frame of every page."""
    try:
        return not settings_store.load_settings().get("simulator")
    except Exception:  # noqa: BLE001 a settings file that cannot be read: the default, the Simulator hidden
        return True


def entry():
    """The desk system as /api/v1/systems lists it."""
    return {"id": DESK_ID, "name": DESK_NAME, "status": "graduated", "desk": True}


def script():
    """The first script of the page (index.html loads it before its first paint): the mode, so the rail never shifts."""
    if not on():
        return "window.NEXUS_DESK = '';\n"
    return (
        "window.NEXUS_DESK = %s;\ndocument.documentElement.classList.add('desk-mode');\n"
        % json.dumps(DESK_ID)
    )


def home_of(path):
    """Where an address of the Simulator leads while it is hidden: the desk's Live, or None when the address stays."""
    if not on():
        return None
    p = path.rstrip("/") or "/"
    if p in ("/", "/simulator", "/search", "/systems") or path.startswith(
        "/simulator/"
    ):
        return HOME
    return None
