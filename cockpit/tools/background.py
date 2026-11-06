"""The Cockpit's server in the background (2026-11-06, the trader: "we can run it in the background, the server, so we don't have
to forcefully be running the browser to get, for example, live alerts"). No terminal and no browser: the server keeps the
history, runs the detector and sends the alerts by itself, and Windows starts it at every logon.

    python cockpit/tools/background.py on       start it now and at every logon (npm run background:on)
    python cockpit/tools/background.py off      stop it and no longer start it at logon (npm run background:off)
    python cockpit/tools/background.py status   whether it runs, its task, and the log's last lines (npm run background:status)
    python cockpit/tools/background.py log      follow the log file as it grows (npm run background:log)

How: a Task Scheduler task of the trader's own user (no admin rights needed) runs `pythonw.exe server.py 1111 --background`,
which opens no window. The task fires at logon and then every 5 minutes: while the server runs, the next start is skipped
(MultipleInstances IgnoreNew), and after a crash the next one starts it again. It runs on battery too and has no time limit.
Only one server holds port 1111: `npm run dev` says so and tells how to stop the background one first."""

import json
import os
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, "..", ".."))
SERVER = os.path.join(REPO, "cockpit", "server", "server.py")
sys.path.insert(0, os.path.join(REPO, "cockpit", "server"))
import console_log  # noqa: E402

TASK = "Nexus Cockpit"
PORT = int(os.environ.get("NEXUS_PORT", "1111"))
LOG = console_log.log_file()


def pythonw():
    """The windowless Python beside the one running this (pythonw.exe), else this one."""
    for name in ("pythonw.exe", "pythonw"):
        p = os.path.join(os.path.dirname(sys.executable), name)
        if os.path.isfile(p):
            return p
    return sys.executable


def ps_quote(s):
    return "'" + str(s).replace("'", "''") + "'"


def register_script(exe=None, server=SERVER, port=PORT, repo=REPO, task=TASK):
    """The PowerShell that registers the task (schtasks cannot set the repeat, the battery and the instance rules)."""
    exe = exe or pythonw()
    args = f'"{server}" {int(port)} --background'
    return "\n".join(
        [
            "$ErrorActionPreference = 'Stop'",
            f"$a = New-ScheduledTaskAction -Execute {ps_quote(exe)} -Argument {ps_quote(args)} -WorkingDirectory {ps_quote(repo)}",
            '$t = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\\$env:USERNAME"',
            "$t.Repetition = (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)).Repetition",
            "$s = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -AllowStartIfOnBatteries "
            "-DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew",
            f"Register-ScheduledTask -TaskName {ps_quote(task)} -Action $a -Trigger $t -Settings $s "
            "-Description 'The Nexus Cockpit server, in the background (cockpit/tools/background.py)' -Force | Out-Null",
        ]
    )


def ps(script, check=True):
    r = subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
        capture_output=True,
        text=True,
        timeout=120,
    )
    if check and r.returncode != 0:
        raise RuntimeError((r.stderr or r.stdout).strip()[-600:])
    return r.stdout.strip()


def answers(port=PORT):
    """The running server's /api/version, or None."""
    try:
        with urllib.request.urlopen(
            f"http://127.0.0.1:{port}/api/version", timeout=3
        ) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception:  # noqa: BLE001 - nothing answers
        return None


def holder_pids(port=PORT):
    out = ps(
        f"Get-NetTCPConnection -LocalPort {int(port)} -State Listen -ErrorAction SilentlyContinue | "
        "Select-Object -ExpandProperty OwningProcess -Unique",
        check=False,
    )
    return [int(x) for x in out.split() if x.isdigit()]


def task_state(task=TASK):
    out = ps(
        f"$t = Get-ScheduledTask -TaskName {ps_quote(task)} -ErrorAction SilentlyContinue; if ($t) {{ $t.State }}",
        check=False,
    )
    return out or None


def on():
    if os.name != "nt":
        print("The background mode is for Windows (Task Scheduler).")
        return 1
    v = answers()
    if v and not v.get("background"):
        print(
            f"A server already runs on port {PORT} in a terminal. Stop it there (Ctrl+C), then run this again: the "
            "background one takes over the same port."
        )
        return 1
    ps(register_script())
    if not v:
        ps(f"Start-ScheduledTask -TaskName {ps_quote(TASK)}")
        for _ in range(40):
            time.sleep(0.5)
            if answers():
                break
    ok = answers()
    print(
        f"The Cockpit runs in the background{' now' if ok else ''} and starts at every logon: http://localhost:{PORT}\n"
        f"  the log:  {LOG}\n"
        "  stop it:  npm run background:off"
    )
    if not ok:
        print(
            "It has not answered yet. npm run background:status shows the log's last lines."
        )
    return 0


def close_tray():
    """The icon beside the clock (tools/tray.ps1) closes with the background server."""
    ps(
        "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*tray.ps1*' } | "
        "ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
        check=False,
    )


def off():
    if os.name != "nt":
        return 0
    had = task_state()
    if had:
        ps(f"Unregister-ScheduledTask -TaskName {ps_quote(TASK)} -Confirm:$false")
    v = answers()
    stopped = False
    if v and v.get("background"):
        for pid in holder_pids():
            ps(
                f"Stop-Process -Id {pid} -Force -ErrorAction SilentlyContinue",
                check=False,
            )
            stopped = True
    elif v:
        print(
            f"The server on port {PORT} runs in a terminal, not in the background: it is left running."
        )
    if stopped:
        close_tray()
    print(
        (
            "The background server is stopped"
            if stopped
            else "No background server was running"
        )
        + (" and no longer starts at logon." if had else ".")
    )
    return 0


def last_lines(n=12):
    try:
        with open(LOG, encoding="utf-8") as f:
            rows = f.readlines()[-n:]
    except OSError:
        return []
    out = []
    for r in rows:
        try:
            j = json.loads(r)
            out.append(
                f"{j['ts'][11:19]}  {j['level'].ljust(5)}  {j['job'].ljust(9)} {j['msg']}"
            )
        except (ValueError, KeyError):
            out.append(r.rstrip())
    return out


def status():
    v = answers()
    state = task_state() if os.name == "nt" else None
    if v:
        how = "in the background" if v.get("background") else "in a terminal"
        up = round((time.time() * 1000 - v.get("started", time.time() * 1000)) / 60000)
        print(f"Running {how} on http://localhost:{PORT}, for {up} min.")
    else:
        print(f"Not running on port {PORT}.")
    print(f"Start at logon: {'on (task ' + state + ')' if state else 'off'}")
    print(f"Log file: {LOG}")
    lines = last_lines()
    if lines:
        print("Last lines:")
        for x in lines:
            print("  " + x)
    return 0


def follow():
    """The log as it grows, in the terminal's format (Ctrl+C to stop)."""
    print(f"Following {LOG} (Ctrl+C to stop)")
    for x in last_lines(20):
        print(x)
    try:
        with open(LOG, encoding="utf-8") as f:
            f.seek(0, os.SEEK_END)
            while True:
                r = f.readline()
                if not r:
                    time.sleep(1)
                    continue
                try:
                    j = json.loads(r)
                    print(
                        f"{j['ts'][11:19]}  {j['level'].ljust(5)}  {j['job'].ljust(9)} {j['msg']}",
                        flush=True,
                    )
                except (ValueError, KeyError):
                    print(r.rstrip(), flush=True)
    except KeyboardInterrupt:
        return 0
    except OSError as e:
        print(f"No log file yet: {e}")
        return 1


def main(argv=None):
    cmd = (argv or sys.argv[1:] or ["status"])[0]
    acts = {"on": on, "off": off, "status": status, "log": follow}
    if cmd not in acts:
        print(__doc__)
        return 2
    return acts[cmd]()


if __name__ == "__main__":
    sys.exit(main())
