"""An idea's own desk: one Cockpit server of the idea's folder, on its own port, with its own data. The trader's desk (port
1111, cockpit/data) is never touched. The server runs with no history keeper and no detector (NEXUS_WARM=0), so it only
reads the shared 1m history. Its journal, findings, accounts and logs live in
%LOCALAPPDATA%/nexus-trading-indicator/<idea>/desk.

    python cockpit/research/ideas/lib/idea_desk.py on play-london-asia-sweep 1112
    python cockpit/research/ideas/lib/idea_desk.py status play-london-asia-sweep
    python cockpit/research/ideas/lib/idea_desk.py off play-london-asia-sweep
"""

import json
import os
import subprocess
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, os.path.join(REPO, "cockpit", "server"))
from data_home import data_home  # noqa: E402


def desk(idea):
    return data_home(idea, "desk")


def state(idea):
    try:
        with open(os.path.join(desk(idea), "desk.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def alive(port):
    try:
        with urllib.request.urlopen(
            f"http://localhost:{port}/api/version", timeout=3
        ) as r:
            return r.status == 200
    except OSError:
        return False


def on(idea, port):
    if port == 1111:
        raise SystemExit("1111 is the trader's desk")
    if alive(port):
        raise SystemExit(f"something already answers on {port}")
    home = desk(idea)
    os.makedirs(home, exist_ok=True)
    env = dict(
        os.environ,
        NEXUS_JOURNAL_DIR=home,
        NEXUS_WARM="0",
        NEXUS_TRAY="0",
        NEXUS_KEEP_AWAKE="0",
    )
    log = open(os.path.join(home, "desk.log"), "ab")
    flags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0) | getattr(
        subprocess, "DETACHED_PROCESS", 0
    )
    p = subprocess.Popen(
        [
            sys.executable,
            os.path.join(REPO, "cockpit", "server", "server.py"),
            str(port),
        ],
        cwd=REPO,
        env=env,
        stdout=log,
        stderr=log,
        stdin=subprocess.DEVNULL,
        creationflags=flags,
    )
    with open(os.path.join(home, "desk.json"), "w", encoding="utf-8") as f:
        json.dump({"idea": idea, "port": port, "pid": p.pid, "repo": REPO}, f)
    print(f"{idea}: http://localhost:{port} (pid {p.pid}), data in {home}")


def off(idea):
    s = state(idea)
    if not s:
        raise SystemExit(f"{idea}: no desk was started")
    # the server may have started a child of its own: stop the whole tree
    subprocess.run(
        ["taskkill", "/PID", str(s["pid"]), "/T", "/F"],
        capture_output=True,
        check=False,
    )
    os.remove(os.path.join(desk(idea), "desk.json"))
    print(f"{idea}: stopped (pid {s['pid']}), still answering: {alive(s['port'])}")


def status(idea):
    s = state(idea)
    print(
        f"{idea}: "
        + (
            f"port {s['port']}, pid {s['pid']}, answering: {alive(s['port'])}"
            if s
            else "no desk"
        )
    )


if __name__ == "__main__":
    cmd, idea = sys.argv[1], sys.argv[2]
    if cmd == "on":
        on(idea, int(sys.argv[3]))
    elif cmd == "off":
        off(idea)
    else:
        status(idea)
